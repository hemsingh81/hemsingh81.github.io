---
title: SRE and KQL cheat sheet
track: Observability and SRE
date: 2026-12-02
summary: One page to keep open on call and in interviews, with the signal and sampling choosers, cardinality rules, the OpenTelemetry Collector pipeline, SLO and burn-rate tables, the Log Analytics plan chooser, more than thirty KQL snippets by task, incident roles, a postmortem skeleton, a chaos fault catalogue and rules of thumb.
---

## In short

This is the page PulsePay's on-call engineers keep pinned. It doesn't teach. The chapters do that. It **decides and answers**: which signal, which label, which sampling rule, which SLO target, which burn rate, which table plan, which query. Every section links to the chapter that explains why.

Four things on this page settle most arguments:

1. **The error-budget table.** 99.9% over 30 days is 43.2 minutes. Once people see that 99.99% is 4.3 minutes, the target conversation changes.
2. **The burn-rate table.** Two page rules and one ticket rule per SLO replace hundreds of static thresholds.
3. **The KQL snippets.** More than thirty queries, grouped by the question you're asking at 3:00 AM, all joined on the operation ID.
4. **The rules of thumb.** Short sentences PulsePay's design reviews and incident reviews now quote back at each other.

Platforms move. As of late 2026, OpenTelemetry tracing and logs are stable, metrics have a stable API with SDKs at mixed maturity, and profiles are in public Alpha. Microsoft steers new .NET, Node.js and Python apps to the Microsoft OpenTelemetry Distro. The Log Analytics Auxiliary plan shows as "Auxiliary / Lake". Column names, limits and plan features change, so treat everything here as a starting point and check the current docs before you build.

## How to use this page

| You're asking | Go to |
|---|---|
| "Should this be a log, a metric, a trace or a profile?" | [The signal chooser](#sre-cheatsheet/h-the-signal-chooser) |
| "Can I add this field as a metric label?" | [Cardinality rules](#sre-cheatsheet/h-cardinality-rules) |
| "What goes in the Collector, in what order?" | [The OpenTelemetry Collector pipeline](#sre-cheatsheet/h-the-opentelemetry-collector-pipeline) |
| "Which distro or SDK does this service use?" | [Which SDK or distro](#sre-cheatsheet/h-which-sdk-or-distro) |
| "Head or tail sampling? What percentage?" | [The sampling chooser](#sre-cheatsheet/h-the-sampling-chooser) |
| "How many minutes does this SLO allow?" | [SLO maths and the error-budget table](#sre-cheatsheet/h-slo-maths-and-the-error-budget-table) |
| "When should this page someone?" | [Burn-rate alerting](#sre-cheatsheet/h-burn-rate-alerting) |
| "Which table plan for this data?" | [The Log Analytics plan chooser](#sre-cheatsheet/h-the-log-analytics-plan-chooser) |
| "What's the query for…?" | [KQL snippets by task](#sre-cheatsheet/h-kql-snippets-by-task) |
| "Who does what in this incident, and how bad is it?" | [Incident roles and severity matrix](#sre-cheatsheet/h-incident-roles-and-severity-matrix) |
| "What goes in the postmortem?" | [The postmortem skeleton](#sre-cheatsheet/h-the-postmortem-skeleton) |
| "Which fault should the GameDay inject?" | [The chaos fault catalogue](#sre-cheatsheet/h-the-chaos-fault-catalogue) |
| "What's the one-line rule?" | [Rules of thumb](#sre-cheatsheet/h-rules-of-thumb) |

PulsePay's fixed names, used in every snippet:

| Thing | Name |
|---|---|
| Log Analytics workspace | `law-pulsepay-prod` |
| Application Insights | `appi-pulsepay` (workspace-based, writing to `law-pulsepay-prod`) |
| Azure Monitor workspace (managed Prometheus) | `amw-pulsepay` |
| Azure Managed Grafana | `amg-pulsepay` |
| Services | `checkout-api`, `payments-svc`, `payout-worker`, `fraud-svc`, `merchant-api`, `notification-worker` |
| Service Bus queue | `payouts` |
| Checkout SLO | 99.9% availability per 30 days (43.2 minutes of budget) and p99 latency under 800 ms |
| Payouts SLO | 99.5% of payouts completed within 15 minutes |

## The signal chooser

### The four signals at a glance

| Signal | What it is | Answers | Cost shape | Cardinality tolerance | OpenTelemetry status |
|---|---|---|---|---|---|
| **Metrics** | Numbers aggregated over time: counters, gauges, histograms | "How much, how fast, how often, right now and over months?" | Cheap per data point; cost grows with the number of **series** | **Low.** Every label value combination is a new series. | API stable; SDKs "mixed" by language |
| **Logs** | Timestamped event records, ideally structured as fields | "What exactly happened in this one event?" | Cost grows with **volume** (bytes ingested and retained) | High, as fields | Stable, through the Logs Bridge API |
| **Traces** | The path of one request across services, as a tree of spans | "Where did this request spend its time, and which hop failed?" | Cost grows with **requests × spans**; sampling controls it | High, as span attributes | Stable |
| **Profiles** | Where code spends CPU and memory, by function | "Which function is burning the CPU?" | Continuous, low overhead when sampled | n/a | **Public Alpha** (March 2026). Collector support from v0.148.0. Not for critical production yet. |

### Which signal answers which question

```mermaid
flowchart TD
  q{"What is the question?"}
  a{"Do you need to alert<br/>or chart a trend?"}
  b{"Is it about one request<br/>across several services?"}
  c{"Is it about which code<br/>uses the CPU or memory?"}
  m["Metric<br/>histogram or counter,<br/>low-cardinality labels"]
  t["Trace<br/>spans with rich attributes,<br/>sampled"]
  p["Profile<br/>Alpha, try it outside<br/>critical paths first"]
  l["Structured log<br/>fields, trace ID attached"]
  q --> a
  a -->|"yes"| m
  a -->|"no"| b
  b -->|"yes"| t
  b -->|"no"| c
  c -->|"yes"| p
  c -->|"no, one event in detail"| l
```

### Golden signals, RED and USE

| Method | For | The questions | PulsePay example |
|---|---|---|---|
| **Golden signals** | Any user-facing service | Latency, traffic, errors, saturation | `checkout-api`: p99, checkouts per second, 5xx share, connection-pool wait |
| **RED** | Request-driven services | Rate, errors, duration | `payments-svc` dashboards, one row per endpoint |
| **USE** | Resources: pools, queues, nodes, disks | Utilisation, saturation, errors | The acquirer connection pool: in use, waiting callers, timeouts |

> **Aha!** On blackout night, **saturation** was the missing golden signal. The pool was 100% utilised with a queue of waiting callers, while CPU sat at 18%. Utilisation of the *right* resource would have named the problem in a minute. [Chapter 1](#sre-pillars) builds the dashboard that shows it.

## Cardinality rules

### The multiplication

A metric's series count is the **product** of the distinct values of every label on it:

> series = values(label 1) × values(label 2) × … × values(label n)

PulsePay's week-1 mistake, as arithmetic:

| Label on `checkout_requests_total` | Distinct values |
|---|---|
| `route` | 6 |
| `status_code` | 8 |
| `pod` | 40 |
| **Without `merchant_id`** | 6 × 8 × 40 = **1,920 series** |
| `merchant_id` | about 48,000 active (and growing) |
| **With `merchant_id`** | 1,920 × 48,000 = **about 92 million possible series**. Counting the latency histogram too, about 3.8 million were active, up from 54,000 ([Chapter 1](#sre-pillars)) |

Histograms multiply again by their bucket count. A latency histogram with 12 buckets turns 1,920 series into 23,040, which is fine. With `merchant_id` it's catastrophic.

### Where high-cardinality data belongs

| Field | Metric label? | Span attribute? | Log field? | Why |
|---|---|---|---|---|
| Service name, route template, method | Yes | Yes | Yes | Few values, stable |
| Status code class (`2xx`, `5xx`) | Yes | Yes | Yes | Few values |
| Region, zone, environment | Yes | Yes (as resource) | Yes | Few values |
| Card scheme, payment method | Yes, if fewer than about 20 | Yes | Yes | Bounded |
| Pod or instance name | Careful: churns on every deploy | Yes (as resource) | Yes | Unbounded over time |
| Merchant ID | **No** | **Yes** | Yes | Tens of thousands of values |
| User ID, email, card token | **No** | Hashed or omitted | Hashed or omitted | Unbounded, and personal data |
| Order ID, payout ID, trace ID | **No** | Yes | Yes | One value per event |
| Full URL with IDs in the path | **No**; use the route template | Template, plus the ID as its own attribute | Yes | Every URL is unique |
| Exception message text | **No** | As an event | Yes | Unbounded |

```mermaid
flowchart TD
  f["A new field<br/>someone wants to record"]
  q1{"Fewer than about<br/>100 distinct values, ever?"}
  q2{"Will you alert on it<br/>or chart it per value?"}
  q3{"Is it personal or<br/>payment data?"}
  lab["Metric label<br/>and span attribute"]
  att["Span attribute and log field<br/>slice it in KQL, not PromQL"]
  hash["Hash it or drop it<br/>never a label"]
  f --> q3
  q3 -->|"yes"| hash
  q3 -->|"no"| q1
  q1 -->|"yes"| q2
  q1 -->|"no"| att
  q2 -->|"yes"| lab
  q2 -->|"no"| att
```

> **Watch out!** Cardinality explosions don't fail loudly. The metrics back end gets slower and dearer, queries time out, and in managed Prometheus you may hit ingestion or series limits. Watch the active-series count per metric name as its own metric, and alert when it doubles in a day. The PromQL is in [snippet P3](#sre-cheatsheet/h-promql-for-managed-prometheus).

## The OpenTelemetry Collector pipeline

### Agent and gateway tiers

```mermaid
flowchart LR
  subgraph node["Each AKS node"]
    app["Service pods<br/>SDK through a distro"]
    agent["otel-agent<br/>DaemonSet"]
  end
  subgraph gw["Gateway tiers"]
    lb["otel-gateway<br/>load-balancing exporter,<br/>routes by trace ID"]
    g1["otel-sampler replica 1<br/>tail sampling"]
    g2["otel-sampler replicas 2 to 4<br/>tail sampling"]
  end
  appi["Application Insights"]
  amw["Azure Monitor workspace"]
  app -->|"OTLP"| agent
  agent --> lb
  lb --> g1
  lb --> g2
  g1 -->|"traces and logs"| appi
  g2 -->|"traces and logs"| appi
  g1 -->|"metrics"| amw
  g2 -->|"metrics"| amw
```

The agent (`otel-agent`) sits close to the pods: it adds Kubernetes metadata, applies memory limits and forwards. The sampler tier (`otel-sampler`, four replicas at PulsePay) makes decisions that need the whole trace, such as tail sampling with a 10-second decision wait, so every span of a trace must reach the **same** sampler replica. That's what the `otel-gateway` tier's load-balancing exporter, routing by trace ID, is for.

### Processor order

| Order | Processor | Tier | Why it's here |
|---|---|---|---|
| 1 | `memory_limiter` | Both | First, so the Collector refuses data before it runs out of memory |
| 2 | `k8sattributes` | Agent | Adds pod, namespace and node as resource attributes while the pod IP is still known |
| 3 | `resource` | Both | Sets `deployment.environment` and other fixed resource attributes |
| 4 | `transform` or `attributes` | Both | Drops high-cardinality metric attributes; redacts personal data from spans and logs |
| 5 | `filter` | Both | Drops debug logs and health-check spans before they cost anything |
| 6 | `tail_sampling` | Gateway only | Keeps errors, slow traces and a probabilistic share of the rest |
| 7 | `batch` | Both | Last before export, so exports are efficient |

### A gateway configuration

Shape only — check the current Collector and contrib component docs for exact field names in your version.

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
  resource:
    attributes:
      - key: deployment.environment
        value: prod
        action: upsert
  transform/metrics_labels:
    metric_statements:
      - context: datapoint
        statements:
          - delete_key(attributes, "pulsepay.merchant.id")
          - delete_key(attributes, "user.id")
  filter/noise:
    error_mode: ignore
    logs:
      log_record:
        - severity_number < SEVERITY_NUMBER_INFO
    traces:
      span:
        - attributes["url.path"] == "/healthz"
  tail_sampling:
    decision_wait: 10s
    policies:
      - name: keep-errors
        type: status_code
        status_code: { status_codes: [ERROR] }
      - name: keep-slow
        type: latency
        latency: { threshold_ms: 800 }
      - name: keep-some-of-the-rest
        type: probabilistic
        probabilistic: { sampling_percentage: 1 }
  batch: {}

exporters:
  azuremonitor:
    connection_string: ${env:APPLICATIONINSIGHTS_CONNECTION_STRING}

service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, resource, filter/noise, tail_sampling, batch]
      exporters: [azuremonitor]
    logs:
      receivers: [otlp]
      processors: [memory_limiter, resource, filter/noise, batch]
      exporters: [azuremonitor]
    metrics:
      receivers: [otlp]
      processors: [memory_limiter, resource, transform/metrics_labels, batch]
      exporters: [azuremonitor]
```

Direct OTLP ingestion into Azure Monitor is generally available, so an `otlphttp` exporter pointed at Azure Monitor is an alternative to the contrib `azuremonitor` exporter. The endpoint and authentication setup are shape only — check the current docs. Metrics for `amw-pulsepay` usually arrive through the managed Prometheus add-on scraping the pods, or through Prometheus remote-write, which needs its own authentication setup.

### Which SDK or distro

| Language | New service | Existing service on the Azure Monitor Distro | Existing service on a classic SDK |
|---|---|---|---|
| **.NET** | Microsoft OpenTelemetry Distro, package `Microsoft.OpenTelemetry` | No action needed | Upgrade from 2.x to Application Insights .NET SDK 3.x, which is OpenTelemetry-based and keeps `TelemetryClient`. Don't mix it with a distro. |
| **Node.js** | Microsoft OpenTelemetry Distro, package `@microsoft/opentelemetry` (Node 22 or later) | No action needed | Upgrade from 2.x to SDK 3.x, or do a clean install of the Microsoft distro |
| **Python** | Microsoft OpenTelemetry Distro, package `microsoft-opentelemetry` (Python 3.10 or later) | No action needed | OpenCensus is retired; move to the Microsoft distro |
| **Java** | Azure Monitor OpenTelemetry Distro (Java agent 3.7.9 at the time of writing) | No action needed | The Java 2.x SDK retired on 30 September 2025; move to the agent |

The Microsoft OpenTelemetry Distro can export to Azure Monitor, to any OTLP endpoint, or to Microsoft Agent 365. Its GA status wasn't confirmed at the time of writing; the Learn page shows no preview banner, but check the current docs. Classic (non-workspace) Application Insights resources were retired on 29 February 2024, so every Application Insights resource writes to a Log Analytics workspace.

> 🔗 **Deep dive:** The LLMOps track compares the two distros for AI workloads in [LLMOps Ch 7 · The Microsoft OpenTelemetry Distro vs the Azure Monitor Distro](#llmops-telemetry/h-the-microsoft-opentelemetry-distro-vs-the-azure-monitor-distro). [Chapter 2](#sre-otel) covers every language and the migration paths.

## The sampling chooser

| Strategy | Where it runs | Decides | Keeps every error? | Cost control | Use it when |
|---|---|---|---|---|---|
| **Always on (100%)** | SDK | Nothing | Yes | None | Low-traffic services, or development |
| **Parent-based ratio (head)** | SDK | At the root span, before the outcome is known | **No**, a 10% ratio keeps about 10% of errors | Predictable | High-volume services where errors are frequent enough to appear in the sample |
| **Rate-limited (head)** | SDK or distro | At the root, capped at N traces per second | No | Predictable ceiling | Spiky traffic, where you want a fixed budget (check your distro's options) |
| **Tail sampling** | Collector gateway | After the trace finishes | **Yes**, by policy | Needs gateway memory and trace-ID routing | Payments, checkout: anything where the rare slow or failed trace is the one you need |
| **Head plus tail** | Both | The SDK sends a generous share; the gateway keeps what matters | Yes, from the share sent | Best balance | PulsePay's default for hot paths |

```mermaid
flowchart TD
  s{"Traffic above<br/>about 50 requests a second?"}
  e{"Are rare failures or slow<br/>requests the ones you need?"}
  c{"Can you run a Collector<br/>gateway tier?"}
  all["Keep 100 percent<br/>cheap at this volume"]
  head["Parent-based head sampling<br/>10 to 25 percent"]
  tail["Tail sampling in the gateway<br/>errors, slow, plus 1 to 10 percent"]
  both["Head at 50 to 100 percent,<br/>then tail in the gateway"]
  s -->|"no"| all
  s -->|"yes"| e
  e -->|"no"| head
  e -->|"yes"| c
  c -->|"no"| head
  c -->|"yes"| both
  both -.->|"same policies as"| tail
```

> **Watch out!** Compute SLIs from **metrics**, or from request telemetry whose sampling is recorded in `ItemCount`. Tail-sampled traces over-represent errors by design: that's their job. An error rate calculated from them will look terrible. PulsePay's week-3 trace bill came from 100% sampling, which then tripped the workspace's daily cap at 22:41 and left no traces at all on the night they were needed. [Chapter 2](#sre-otel) has the story.

## SLO maths and the error-budget table

### The formulas

| Quantity | Formula | Checkout example |
|---|---|---|
| **SLI** | good events ÷ valid events | Checkout requests that didn't fail with a 5xx ÷ all checkout requests, health checks excluded |
| **Error budget (fraction)** | 1 − SLO | 1 − 0.999 = 0.001 |
| **Error budget (time)** | (1 − SLO) × window length | 0.001 × 43,200 minutes = **43.2 minutes** |
| **Error budget (events)** | (1 − SLO) × valid events in the window | 0.001 × 30 million = **30,000 failed checkouts** |
| **Budget remaining** | 1 − (bad events ÷ allowed bad events) | 1 − (10,500 ÷ 30,000) = 65% left |
| **Burn rate** | observed error rate ÷ (1 − SLO) | 0.5% errors ÷ 0.1% = burn rate 5 |
| **Budget consumed in a window** | burn rate × window ÷ SLO period | 14.4 × 1 h ÷ 720 h = 2% |
| **Time to exhaustion** | SLO period ÷ burn rate | 720 h ÷ 14.4 = 50 hours |

A 30-day window has 43,200 minutes (720 hours). PulsePay's checkout volume, for the event-based rows, is an illustrative 30 million checkout requests per 30 days, about 1 million a day.

### The error-budget table

| SLO | Error budget | Per 30 days | Per 7 days | Per day | Per 365 days | Failed checkouts allowed per 30 days at 30 million |
|---|---|---|---|---|---|---|
| **99%** | 1% | 432 min (7 h 12 min) | 100.8 min | 14.4 min | 87.6 h | 300,000 |
| **99.5%** | 0.5% | 216 min (3 h 36 min) | 50.4 min | 7.2 min | 43.8 h | 150,000 |
| **99.9%** | 0.1% | **43.2 min** | 10.1 min | 1.44 min (86 s) | 8.76 h | 30,000 |
| **99.95%** | 0.05% | 21.6 min | 5.04 min | 43 s | 4.38 h | 15,000 |
| **99.99%** | 0.01% | **4.32 min** (4 min 19 s) | 1.01 min | 8.6 s | 52.6 min | 3,000 |

> **Aha!** Each extra nine divides the budget by ten, and usually multiplies the cost by much more. 99.99% gives you 4.3 minutes a month, which is shorter than PulsePay's rollback. If a single bad deploy can't be detected and reverted inside the budget, the target is fiction. [Chapter 4](#sre-slos) does this maths in front of the sales director.

### Latency and freshness SLOs as budgets

A latency SLO turns into a budget the same way, once you phrase it as a ratio:

| SLO as written | As an SLI ratio | Budget |
|---|---|---|
| Checkout p99 under 800 ms over 30 days | At least 99% of checkout requests complete in under 800 ms | 1% of requests may be slower: about 300,000 in 30 days |
| Payouts: 99.5% completed within 15 minutes | Payouts completed within 15 minutes of request ÷ payouts requested | 0.5%: at about 400,000 payouts per 30 days, about 2,000 late payouts, or about 67 a day on average |

Phrasing latency as "share of requests under a threshold" has two advantages over "p99 under a threshold". You can add the counts across services, regions and time windows, which you can't do with percentiles. And it gives you a burn rate, so the same alerting rules work.

### SLI recipes by journey type

| Journey type | Good event | Valid event | PulsePay example |
|---|---|---|---|
| **Request and response** | Response not 5xx, and faster than the threshold | Every request except health checks and requests rejected for bad input | Checkout: not 5xx, under 800 ms |
| **Asynchronous pipeline** | Item finished within the freshness limit | Every item old enough to judge | Payouts: completed within 15 minutes of request |
| **Batch or scheduled job** | Run finished on time with correct output | Every scheduled run | Nightly settlement file delivered by 06:00 |
| **Data freshness** | Data newer than the agreed age when read | Every read, or every minute of the day | Merchant dashboard balances less than 5 minutes old |
| **Synthetic journey** | Scripted check passed | Every scheduled run from every location | A test card checkout every minute from three regions |

Measure as close to the merchant as you can afford: the edge (Front Door logs) beats the service, and the service beats the database. On blackout night, the 504s at the edge were the only honest signal.

> 🔗 **Deep dive:** Freshness and correctness SLOs for data pipelines are in [Data Engineering Ch 8 · Freshness and correctness: SLAs, SLOs and error budgets](#de-quality-governance/h-freshness-and-correctness-slas-slos-and-error-budgets).

### Choosing a target

```mermaid
quadrantChart
  title Availability targets for PulsePay checkout, illustrative
  x-axis Low engineering cost --> High engineering cost
  y-axis Merchants barely notice --> Merchants clearly notice
  quadrant-1 Worth it for money paths
  quadrant-2 Cheap wins
  quadrant-3 Too loose for payments
  quadrant-4 Overkill
  Target 99 percent: [0.12, 0.22]
  Target 99.5 percent: [0.25, 0.45]
  Target 99.9 percent: [0.45, 0.8]
  Target 99.95 percent: [0.65, 0.84]
  Target 99.99 percent: [0.85, 0.86]
  Target 99.999 percent: [0.97, 0.87]
```

| Question | If yes |
|---|---|
| Is the current measured SLI already below the target you want? | Start the SLO at what you achieve now, then raise it. An SLO you breach on day one teaches people to ignore it. |
| Do your dependencies (card network, cloud services) offer less than your target? | You can't exceed what your critical path allows without redundancy. Do the composite maths in [Azure Infrastructure Ch 7 · Composite SLAs](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand). |
| Is there an external SLA? | Set the SLO tighter than the SLA, so you get warned before you owe credits. |
| Is it an internal or batch journey? | Use a freshness SLO ("within 15 minutes") rather than availability. |
| Would anyone notice the difference between this target and the next nine? | If not, don't pay for the next nine. |

## Burn-rate alerting

### The multi-window, multi-burn-rate table (99.9% SLO, 30 days)

From *The Site Reliability Workbook*, chapter 5, Table 5-8:

| Response | Long window | Short window | Burn rate | Error budget consumed | Error rate that triggers it at 99.9% |
|---|---|---|---|---|---|
| **Page** | 1 h | 5 m | 14.4 | 2% | 1.44% |
| **Page** | 6 h | 30 m | 6 | 5% | 0.6% |
| **Ticket** | 3 d | 6 h | 1 | 10% | 0.1% |

An alert fires only when **both** windows exceed the burn rate. The long window proves the problem is significant; the short window proves it's still happening, so the alert resets quickly after recovery.

### The same thresholds for other targets

The burn rates stay the same; the error rate that triggers them scales with the budget.

| SLO | Page at 14.4 (1 h and 5 m) | Page at 6 (6 h and 30 m) | Ticket at 1 (3 d and 6 h) |
|---|---|---|---|
| 99% | 14.4% errors | 6% | 1% |
| 99.5% | 7.2% | 3% | 0.5% |
| 99.9% | 1.44% | 0.6% | 0.1% |
| 99.95% | 0.72% | 0.3% | 0.05% |
| 99.99% | 0.144% | 0.06% | 0.01% |

### How long until the budget is gone

| Burn rate | 30-day budget exhausted in | What it usually is |
|---|---|---|
| 1 | 30 days | Exactly on budget |
| 2 | 15 days | A slow regression; a ticket |
| 6 | 5 days | A real partial failure; a page |
| 14.4 | 50 hours | A significant outage; a page |
| 20 | 36 hours | PulsePay's month-3 leak: 2% of checkouts failing |
| 100 | 7.2 hours | A severe outage |
| 1,000 | 43.2 minutes | Everything failing |

> **Mini-challenge:** In month 3, about 2% of checkouts fail from Monday 09:20 to Thursday 11:40, and PulsePay's only alert is a static "error rate above 5% for 10 minutes". What's the burn rate, how much budget did the leak use, and how soon would the first page rule have fired?

<details><summary>Answer</summary>

The burn rate is 2% ÷ 0.1% = **20**. Over 74 hours that consumes 20 × 74 ÷ 720 ≈ **2.06**, so about 206% of a 30-day budget: the month's budget was gone after 36 hours, and the static 5% threshold never fired. With the burn-rate rules, the 5-minute window exceeds 14.4 almost at once, and the 1-hour window crosses 14.4 once the leak has run for 14.4 ÷ 20 × 60 ≈ 43.2 minutes. So the first page would have arrived at about 10:03 on Monday, not three days later. [Chapter 5](#sre-burn-rate) tells the story.

</details>

### The alert logic

```mermaid
flowchart LR
  sli["Checkout SLI<br/>good and valid counts"]
  l1["1 h burn rate"]
  s1["5 m burn rate"]
  l2["6 h burn rate"]
  s2["30 m burn rate"]
  l3["3 d burn rate"]
  s3["6 h burn rate"]
  p1{"Both above 14.4?"}
  p2{"Both above 6?"}
  t1{"Both above 1?"}
  page["Page the on-call engineer<br/>runbook and query attached"]
  tick["Ticket for the owning team<br/>next working day"]
  sli --> l1 & s1 & l2 & s2 & l3 & s3
  l1 & s1 --> p1
  l2 & s2 --> p2
  l3 & s3 --> t1
  p1 -->|"yes"| page
  p2 -->|"yes"| page
  t1 -->|"yes"| tick
```

### Alert rules of the road

| Rule | Why |
|---|---|
| Alert on **symptoms** (the SLI), not causes (CPU, restarts) | Causes change; merchants' pain doesn't. Causes belong on dashboards and in runbooks. |
| Every page links a **runbook** and a **query** | A page at 03:00 should start with an answer to "where do I look first?" |
| Every page is reviewed weekly: did a human need to act? | If not, change the rule or delete it |
| Don't page for SLOs with very low traffic | A handful of failures can swing the ratio wildly. Use a minimum request count, or synthetic checks, or a longer window. |
| A 3-day window may exceed what one log search alert can look back over | Check the current lookback limits. Alternatives: a Prometheus rule in `amw-pulsepay`, a summary table, or a scheduled job that writes the burn rate as a metric. |
| Test alerts by injecting failures | A burn-rate rule nobody has seen fire is a hypothesis, not a control. [Chapter 9](#sre-postmortems-chaos) fires them on purpose. |

## The Log Analytics plan chooser

### The three plans

| | **Analytics** | **Basic** | **Auxiliary / Lake** |
|---|---|---|---|
| **Use it for** | Data that drives alerts, dashboards and frequent investigation | High-volume data you search during incidents but rarely alert on | Audit, compliance and archive-style data you query occasionally |
| **Alerts** | Yes | Limited; check the current docs before relying on it | **No. Moving a table here stops its alerts.** |
| **Interactive retention** | Default 30 days for most tables, more for some; configurable | 30 days | Long-term, with slower queries; check the current docs |
| **Query** | Full KQL, included in the ingestion price | KQL with some limits, **billed per query** (data scanned) | KQL with more limits, slower, billed per query |
| **Ingestion price** | Highest | Lower | Lowest |
| **Switching** | A table's plan can change **once per week** | Same | Same; the REST API value is `Auxiliary` |
| **Which tables** | All tables | Many Azure tables and all DCR-based custom tables; check the list for yours | DCR-based custom tables; check the current list |

No prices here: plan prices vary by region and change. Compare them as relative levels, and use your own bill.

```mermaid
flowchart TD
  t["A table in law-pulsepay-prod"]
  a{"Does an alert, SLO or<br/>dashboard read it?"}
  b{"Do people search it<br/>during incidents?"}
  c{"Must it be kept for<br/>audit or compliance?"}
  an["Analytics"]
  ba["Basic<br/>30 days interactive,<br/>pay per query"]
  au["Auxiliary / Lake<br/>cheapest, no alerts"]
  drop["Filter it out in a DCR<br/>or the Collector"]
  t --> a
  a -->|"yes"| an
  a -->|"no"| b
  b -->|"yes"| ba
  b -->|"no"| c
  c -->|"yes"| au
  c -->|"no"| drop
```

### PulsePay's table plan after month 4

| Table or data | Plan | Notes |
|---|---|---|
| `AppRequests`, `AppDependencies`, `AppExceptions` | Analytics | SLI queries, alerts and the exec dashboard read these |
| `AppTraces` at Information and above | Analytics | Debug-level logs are dropped by the Collector and a DCR transformation before ingestion |
| `ContainerLogV2` | Basic | Searched in incidents, rarely alerted on; check that your alerts don't read it first |
| `AzureActivity` | Analytics | Change correlation in every incident |
| `PayoutBankEvents_CL`, fed by the split DCR | Analytics | The `payouts-bank-ack-missing` alert reads it |
| `PayoutAudit_CL` | Auxiliary / Lake | Kept for audit, on purpose. Moving it there in month 4 silenced `payouts-bank-ack-missing`; the split DCR now sends the alert's rows to `PayoutBankEvents_CL` |
| `Usage` | Analytics | Aparna's cost queries |

> **Watch out!** Before you move any table to Auxiliary, search for every alert rule that reads it. The Resource Graph query is [snippet 35](#sre-cheatsheet/h-f-cost-and-ingestion). Moving a table to Auxiliary stops its alerts, and you can only change the plan back after a week.

### A workspace transformation that drops debug logs

A DCR transformation runs KQL on incoming data **before** it's stored and billed. Shape only — check the current docs for which tables support transformations and the exact DCR schema.

```kusto
// transformKql for AppTraces in the workspace transformation DCR
source
| where SeverityLevel >= 1                       // drop Verbose (0)
| where Message !startswith "Health check"
| extend Properties = bag_remove_keys(Properties, dynamic(["card.token", "email"]))
```

Multi-stage transformations are in preview at the time of writing. Keep a transformation simple: a filter and a projection. Heavy parsing belongs in the Collector or at query time.

## KQL snippets by task

### Before you paste: the tables and three conventions

Application Insights in workspace mode writes to these Log Analytics tables. Everything in one request shares the **operation ID**, which is the OpenTelemetry trace ID.

```mermaid
erDiagram
  AppRequests ||--o{ AppDependencies : "OperationId, ParentId"
  AppRequests ||--o{ AppTraces : "OperationId"
  AppRequests ||--o{ AppExceptions : "OperationId"
  AppRequests ||--o{ AppEvents : "OperationId"
  AppRequests {
    datetime TimeGenerated
    string OperationId
    string Id
    string AppRoleName
    real DurationMs
    bool Success
    string ResultCode
    int ItemCount
  }
  AppDependencies {
    string OperationId
    string ParentId
    string Target
    string DependencyType
    real DurationMs
    bool Success
  }
  AppTraces {
    string OperationId
    string Message
    int SeverityLevel
    dynamic Properties
  }
  AppExceptions {
    string OperationId
    string ProblemId
    string ExceptionType
    string OuterMessage
  }
```

| Convention | Why |
|---|---|
| **`AppRoleName` is the service.** OpenTelemetry's `service.name` lands there. `AppVersion` comes from `service.version`. | Set both resource attributes in every service, or half these queries return blanks |
| **Count with `sum(ItemCount)`, not `count()`.** | When the SDK samples, each stored row stands for `ItemCount` real ones. Use `percentilew(DurationMs, ItemCount, 99)` if you need weighted percentiles. |
| **Always filter time first.** | `where TimeGenerated > ago(…)` as the first line keeps queries fast and cheap, especially on Basic and Auxiliary tables, which bill per query |

Column names here follow the workspace-based schema. In the Application Insights query view, the classic names (`requests`, `duration`, `cloud_RoleName`, `operation_Id`) also work. Custom attribute keys such as `pulsepay.merchant.id` are PulsePay's own. Check your schema with `getschema` before you rely on a column.

### A. SLIs and error budgets

**1 · Golden signals per service, last hour**

```kusto
AppRequests
| where TimeGenerated > ago(1h)
| where Name !has "health"
| summarize requests = sum(ItemCount),
            failed = sumif(ItemCount, Success == false),
            p50 = percentile(DurationMs, 50),
            p95 = percentile(DurationMs, 95),
            p99 = percentile(DurationMs, 99)
    by AppRoleName
| extend errorPct = round(100.0 * failed / requests, 2),
         rps = round(requests / 3600.0, 1)
| order by errorPct desc
```

**2 · Checkout availability SLI over 30 days**

```kusto
AppRequests
| where TimeGenerated > ago(30d)
| where AppRoleName == "checkout-api" and Name !has "health"
| summarize valid = sum(ItemCount),
            bad = sumif(ItemCount, toint(ResultCode) >= 500)
| extend sliPct = round(100.0 * (1 - todouble(bad) / valid), 4)   // target 99.9
```

A 30-day scan of request telemetry is heavy. For dashboards, pre-aggregate: a metric, or a scheduled job or summary rule that writes hourly counts to a small table (check the current docs for summary rules).

**3 · Checkout latency SLI: share of requests under 800 ms**

```kusto
AppRequests
| where TimeGenerated > ago(1d)
| where AppRoleName == "checkout-api" and Name !has "health"
| where toint(ResultCode) < 500
| summarize valid = sum(ItemCount), fast = sumif(ItemCount, DurationMs < 800)
| extend latencySliPct = round(100.0 * fast / valid, 3)   // target: at least 99
```

**4 · Error budget used and left this window**

```kusto
let slo = 0.999;
AppRequests
| where TimeGenerated > ago(30d)
| where AppRoleName == "checkout-api" and Name !has "health"
| summarize valid = sum(ItemCount), bad = sumif(ItemCount, toint(ResultCode) >= 500)
| extend allowedBad = (1 - slo) * valid
| extend budgetUsedPct = round(100.0 * bad / allowedBad, 1)
| extend budgetLeftPct = 100.0 - budgetUsedPct
```

**5 · Multi-window burn rates for the two page rules**

```kusto
let slo = 0.999;
let burn = (lookback: timespan) {
    AppRequests
    | where TimeGenerated > ago(lookback)
    | where AppRoleName == "checkout-api" and Name !has "health"
    | summarize valid = sum(ItemCount), bad = sumif(ItemCount, toint(ResultCode) >= 500)
    | extend win = lookback, burnRate = (todouble(bad) / valid) / (1 - slo)
};
union burn(1h), burn(5m), burn(6h), burn(30m)
| summarize b1h = maxif(burnRate, win == 1h), b5m = maxif(burnRate, win == 5m),
            b6h = maxif(burnRate, win == 6h), b30m = maxif(burnRate, win == 30m)
| extend pageFast = b1h > 14.4 and b5m > 14.4,
         pageSlow = b6h > 6 and b30m > 6
```

**6 · Daily SLI against the target line**

```kusto
AppRequests
| where TimeGenerated > ago(30d)
| where AppRoleName == "checkout-api" and Name !has "health"
| summarize valid = sum(ItemCount), bad = sumif(ItemCount, toint(ResultCode) >= 500)
    by day = bin(TimeGenerated, 1d)
| extend sliPct = 100.0 * (1 - todouble(bad) / valid), targetPct = 99.9
| project day, sliPct, targetPct
| render timechart
```

**7 · Payouts freshness SLI: completed within 15 minutes**

```kusto
let requested = AppEvents
    | where TimeGenerated > ago(1d) and Name == "PayoutRequested"
    | project payoutId = tostring(Properties["pulsepay.business_key"]), requestedAt = TimeGenerated;
let completed = AppEvents
    | where TimeGenerated > ago(1d) and Name == "PayoutCompleted"
    | project payoutId = tostring(Properties["pulsepay.business_key"]), completedAt = TimeGenerated;
requested
| where requestedAt < ago(15m)              // only payouts old enough to judge
| join kind=leftouter completed on payoutId
| extend onTime = isnotnull(completedAt) and completedAt - requestedAt <= 15m
| summarize valid = count(), good = countif(onTime)
| extend payoutSliPct = round(100.0 * good / valid, 3)   // target: at least 99.5
```

Business events like these must be kept unsampled. At about 400,000 payouts per 30 days (about 13,000 a day), that's cheap.

### B. Latency and the hidden bottleneck

**8 · Checkout's slowest dependencies by p99**

```kusto
AppDependencies
| where TimeGenerated > ago(30m)
| where AppRoleName == "checkout-api"
| summarize calls = sum(ItemCount),
            failed = sumif(ItemCount, Success == false),
            p50 = percentile(DurationMs, 50),
            p99 = percentile(DurationMs, 99)
    by Target, DependencyType, Name
| top 10 by p99 desc
```

**9 · Which dependency got slower than this time yesterday?**

```kusto
let nowWin = AppDependencies
    | where TimeGenerated > ago(15m)
    | summarize p95Now = percentile(DurationMs, 95), callsNow = sum(ItemCount) by AppRoleName, Target;
let baseWin = AppDependencies
    | where TimeGenerated between (ago(1d + 15m) .. ago(1d))
    | summarize p95Base = percentile(DurationMs, 95) by AppRoleName, Target;
nowWin
| join kind=leftouter baseWin on AppRoleName, Target
| extend slowdown = round(p95Now / p95Base, 1)
| where callsNow > 50
| project AppRoleName, Target, callsNow, p95Base, p95Now, slowdown
| order by slowdown desc
```

**10 · Unexplained time: slow requests minus their child calls**

```kusto
let slow = AppRequests
    | where TimeGenerated > ago(30m)
    | where AppRoleName == "payments-svc" and DurationMs > 800
    | project OperationId, RequestId = Id, requestMs = DurationMs;
AppDependencies
| where TimeGenerated > ago(30m)
| where AppRoleName == "payments-svc"
| join kind=inner slow on OperationId
| where ParentId == RequestId                 // direct children of the slow request
| summarize dependencyMs = sum(DurationMs), calls = count() by OperationId, requestMs
| extend unexplainedMs = requestMs - dependencyMs
| summarize p50Unexplained = percentile(unexplainedMs, 50),
            p95Unexplained = percentile(unexplainedMs, 95),
            p50Dependency = percentile(dependencyMs, 50)
```

If most of a slow request's time sits outside its child spans, the time is being spent **inside the process**: waiting for a thread, a lock, a connection, or garbage collection. That's the classic shape when CPU, memory and database DTUs are all low and the error rate is zero. Parallel calls make `dependencyMs` overstate, and calls nested under internal spans won't match `ParentId`, so treat the result as a pointer, not a measurement. The Tier 3 interview bank works this through in full.

**11 · One bad instance: p99 by pod**

```kusto
AppRequests
| where TimeGenerated > ago(30m)
| where AppRoleName == "checkout-api"
| summarize requests = sum(ItemCount), p99 = percentile(DurationMs, 99),
            errors = sumif(ItemCount, Success == false)
    by AppRoleInstance
| extend errorPct = round(100.0 * errors / requests, 2)
| order by p99 desc
```

**12 · The 20 slowest checkouts right now, with their trace IDs**

```kusto
AppRequests
| where TimeGenerated > ago(15m)
| where AppRoleName == "checkout-api"
| top 20 by DurationMs desc
| project TimeGenerated, OperationId, Name, DurationMs, ResultCode, AppRoleInstance
```

**13 · Everything in one trace, in time order**

```kusto
let op = "4bf92f3577b34da6a3ce929d0e0e4736";   // paste the operation ID
union
    (AppRequests     | where TimeGenerated > ago(1d) and OperationId == op
                     | extend kind = "request", detail = Name),
    (AppDependencies | where TimeGenerated > ago(1d) and OperationId == op
                     | extend kind = "dependency", detail = strcat(Target, " ", Name)),
    (AppTraces       | where TimeGenerated > ago(1d) and OperationId == op
                     | extend kind = "log", detail = Message),
    (AppExceptions   | where TimeGenerated > ago(1d) and OperationId == op
                     | extend kind = "exception", detail = strcat(ExceptionType, ": ", OuterMessage))
| project TimeGenerated, AppRoleName, kind, detail, DurationMs, Success, Id, ParentId
| order by TimeGenerated asc
```

**14 · Retry storms: how many calls each request makes to one dependency**

```kusto
AppDependencies
| where TimeGenerated > ago(30m)
| where AppRoleName == "checkout-api"
| summarize callsPerRequest = count() by OperationId, Target, Name
| summarize avgCalls = avg(callsPerRequest),
            p99Calls = percentile(callsPerRequest, 99),
            maxCalls = max(callsPerRequest)
    by Target, Name
| where maxCalls > 3
| order by p99Calls desc
```

> 🔗 **Deep dive:** Why retries multiply across layers, and how to cap them, is in [Design Patterns Ch 9 · Double retries: the multiplication audit](#dp-resilience/h-double-retries-the-multiplication-audit). This query is how you spot it in production.

### C. Errors, exceptions and deploys

**15 · Error rate per service, 5-minute bins**

```kusto
AppRequests
| where TimeGenerated > ago(6h)
| summarize total = sum(ItemCount), failed = sumif(ItemCount, Success == false)
    by AppRoleName, bin(TimeGenerated, 5m)
| extend errorPct = 100.0 * failed / total
| project TimeGenerated, AppRoleName, errorPct
| render timechart
```

**16 · Exceptions that are new in the last hour**

```kusto
let recent = AppExceptions
    | where TimeGenerated > ago(1h)
    | summarize hits = sum(ItemCount), example = take_any(OuterMessage)
        by ProblemId, AppRoleName;
let known = AppExceptions
    | where TimeGenerated between (ago(7d) .. ago(1h))
    | distinct ProblemId;
recent
| join kind=leftanti known on ProblemId
| order by hits desc
```

**17 · Before and after a deploy, by version**

```kusto
AppRequests
| where TimeGenerated > ago(2h)
| where AppRoleName == "payments-svc"
| summarize requests = sum(ItemCount),
            p99 = percentile(DurationMs, 99),
            failed = sumif(ItemCount, Success == false),
            firstSeen = min(TimeGenerated)
    by AppVersion
| extend errorPct = round(100.0 * failed / requests, 2)
| order by firstSeen asc
```

A configuration change that doesn't change the image won't change `AppVersion`. PulsePay emits a `DeployCompleted` custom event with the config hash on every rollout, so config-only changes show up too.

**18 · What's different about the failures?**

```kusto
AppRequests
| where TimeGenerated > ago(1h)
| where AppRoleName == "checkout-api"
| extend outcome = iff(Success, "ok", "failed"),
         scheme = tostring(Properties["payment.card_scheme"])
| project outcome, Name, ResultCode, AppRoleInstance, AppVersion, scheme
| evaluate diffpatterns(outcome, "failed", "ok")
```

`diffpatterns` finds the combinations of values that are much more common in failures than in successes: one card scheme, one pod, one version. It's the fastest way to turn "some checkouts fail" into "card scheme B checkouts on version 4.2 fail".

**19 · Cluster noisy error messages into patterns**

```kusto
AppTraces
| where TimeGenerated > ago(1h)
| where SeverityLevel >= 3                    // Error and Critical
| reduce by Message with threshold = 0.5
| top 15 by Count desc
```

**20 · What changed in Azure in the last three hours?**

```kusto
AzureActivity
| where TimeGenerated > ago(3h)
| where OperationNameValue endswith "/WRITE" or OperationNameValue endswith "/DELETE"
| where ActivityStatusValue == "Success"
| project TimeGenerated, Caller, OperationNameValue, ResourceGroup, _ResourceId
| order by TimeGenerated desc
```

Deploys into AKS through GitOps or a pipeline don't appear in `AzureActivity`. Pair this with snippet 17 and your deploy events.

### D. Async and payouts

**21 · Queue delay: from send to processing start**

```kusto
let sends = AppDependencies
    | where TimeGenerated > ago(1h)
    | where DependencyType has "Service Bus" and (Name has "payouts" or Target has "payouts")
    | project OperationId, sentAt = TimeGenerated;
AppRequests
| where TimeGenerated > ago(1h)
| where AppRoleName == "payout-worker"
| project OperationId, startedAt = TimeGenerated, DurationMs, Success
| join kind=inner sends on OperationId
| extend queueDelaySec = datetime_diff("second", startedAt, sentAt)
| summarize p50 = percentile(queueDelaySec, 50),
            p95 = percentile(queueDelaySec, 95),
            p99 = percentile(queueDelaySec, 99),
            processed = count()
```

This works when the consumer continues the producer's trace. If it starts a new trace with a span link, join on a message or payout ID attribute instead. Dependency type strings vary by SDK version: run `AppDependencies | distinct DependencyType` first. [Chapter 3](#sre-async-tracing) explains both shapes.

**22 · Payouts sent but never processed**

```kusto
let sent = AppDependencies
    | where TimeGenerated between (ago(2h) .. ago(20m))
    | where DependencyType has "Service Bus" and (Name has "payouts" or Target has "payouts")
    | project OperationId, sentAt = TimeGenerated, payoutId = tostring(Properties["pulsepay.business_key"]);
let processed = AppRequests
    | where TimeGenerated > ago(2h)
    | where AppRoleName == "payout-worker"
    | distinct OperationId;
sent
| join kind=leftanti processed on OperationId
| order by sentAt asc
```

PulsePay keeps 100% of payout traces, so a missing row means a missing payout, not a sampling gap.

**23 · Is context flowing? Worker requests that start their own trace**

```kusto
AppRequests
| where TimeGenerated > ago(1h)
| where AppRoleName == "payout-worker"
| extend isRoot = isempty(ParentId) or ParentId == OperationId
| summarize total = count(), roots = countif(isRoot)
| extend brokenPct = round(100.0 * roots / total, 1)   // near 0 once context flows
```

How a root span's `ParentId` is stored differs between SDKs, so check one known root first. If you deliberately use span links for batches, a high root share is expected; look for the links instead.

**24 · Active and dead-lettered messages over time**

```kusto
AzureMetrics
| where TimeGenerated > ago(6h)
| where ResourceProvider == "MICROSOFT.SERVICEBUS"
| where MetricName in ("ActiveMessages", "DeadletteredMessages")
| summarize value = max(Maximum) by MetricName, bin(TimeGenerated, 5m)
| render timechart
```

This needs a diagnostic setting that sends metrics to `law-pulsepay-prod`, and `AzureMetrics` doesn't carry the per-queue dimension. For per-queue alerts, use the Azure Monitor metric with its entity-name dimension directly. The Messaging track's [backlog monitor with age of oldest message](#messaging-operations/h-3-a-service-bus-backlog-monitor-with-age-of-oldest-message) is the better SLI.

### E. Anomalies and trends

**25 · Anomalies in the hourly error rate over 14 days**

```kusto
AppRequests
| where TimeGenerated > ago(14d)
| where AppRoleName == "checkout-api"
| make-series total = sum(ItemCount) default = 0,
              failed = sumif(ItemCount, Success == false) default = 0
    on TimeGenerated from ago(14d) to now() step 1h
| extend errorRate = series_divide(failed, total)
| extend (flags, score, baseline) = series_decompose_anomalies(errorRate, 1.5, -1, "linefit")
| render anomalychart with (anomalycolumns = flags)
```

`series_decompose_anomalies(Series, Threshold = 1.5, Seasonality = -1 for auto-detect, Trend = 'avg' or 'linefit' or 'none', Test_points = 0, AD_method = 'ctukey' or 'tukey', Seasonality_threshold = 0.6)` returns the anomaly flag (+1, −1 or 0), a score and the baseline.

**26 · A slow leak: is the error rate climbing steadily?**

```kusto
AppRequests
| where TimeGenerated > ago(7d)
| where AppRoleName == "checkout-api"
| make-series total = sum(ItemCount) default = 0,
              failed = sumif(ItemCount, Success == false) default = 0
    on TimeGenerated from ago(7d) to now() step 1h
| extend errorRate = series_divide(failed, total)
| extend (rsquare, slope, variance, rvariance, interception, lineFit) = series_fit_line(errorRate)
| project slopePerHour = slope, rsquare
```

A positive slope with a high R-squared means a steady climb. A burn-rate ticket rule catches the same thing with less maths; this query is for the review afterwards.

**27 · Latency anomalies per service in the last day**

```kusto
AppRequests
| where TimeGenerated > ago(7d)
| make-series p95 = percentile(DurationMs, 95) default = double(null)
    on TimeGenerated from ago(7d) to now() step 30m by AppRoleName
| extend p95 = series_fill_linear(p95)
| extend (flags, score, baseline) = series_decompose_anomalies(p95, 2.5)
| mv-expand TimeGenerated to typeof(datetime), p95 to typeof(double), flags to typeof(int)
| where flags != 0 and TimeGenerated > ago(1d)
| project TimeGenerated, AppRoleName, p95, flags
```

`make-series` fills empty bins with 0 by default. Use `default = double(null)` and a `series_fill_*` function for latency, or every quiet bin looks like a 0 ms miracle. A series holds at most 2^20 values.

### F. Cost and ingestion

**28 · Billable GB by table, last 30 days**

```kusto
Usage
| where TimeGenerated > ago(30d)
| where IsBillable == true
| summarize billableGB = round(sum(Quantity) / 1024, 2) by DataType
| order by billableGB desc
```

**29 · Billed log volume by service and severity**

```kusto
AppTraces
| where TimeGenerated > ago(1d)
| summarize GB = round(sum(_BilledSize) / 1e9, 3), lines = count()
    by AppRoleName, SeverityLevel
| order by GB desc
```

**30 · Days when a table's ingestion jumped**

```kusto
Usage
| where TimeGenerated > ago(30d)
| where IsBillable == true
| make-series dailyMB = sum(Quantity) default = 0
    on TimeGenerated from startofday(ago(30d)) to startofday(now()) step 1d by DataType
| extend (flags, score, baseline) = series_decompose_anomalies(dailyMB, 2.0)
| mv-expand TimeGenerated to typeof(datetime), dailyMB to typeof(double), flags to typeof(int)
| where flags == 1
| project TimeGenerated, DataType, dailyMB
```

**31 · The most expensive log lines**

```kusto
AppTraces
| where TimeGenerated > ago(1d)
| extend template = substring(Message, 0, 60)
| summarize MB = round(sum(_BilledSize) / 1e6, 1), lines = count() by AppRoleName, template
| top 20 by MB desc
```

If your logging library records the message template as a property, group by that instead of a prefix. Check the property name your SDK uses.

**32 · Cardinality check on custom metric dimensions**

```kusto
AppMetrics
| where TimeGenerated > ago(1d)
| mv-expand kv = Properties
| extend dim = tostring(bag_keys(kv)[0])
| extend val = tostring(kv[dim])
| summarize distinctValues = dcount(val) by Name, dim
| where distinctValues > 100
| order by distinctValues desc
```

Run it weekly. Any dimension with thousands of values is the next `MerchantId`.

**33 · Who queries this table, before you change its plan**

```kusto
LAQueryLogs
| where TimeGenerated > ago(30d)
| where QueryText has "ContainerLogV2"
| summarize queries = count(), lastRun = max(TimeGenerated) by AADEmail, RequestClientApp
| order by queries desc
```

This needs query auditing turned on through a diagnostic setting on the workspace. Check the current column names.

**34 · Telemetry volume per thousand checkouts, Aparna's unit metric**

```kusto
let gb = toscalar(Usage
    | where TimeGenerated > ago(7d) and IsBillable == true
    | summarize sum(Quantity) / 1024);
let checkouts = toscalar(AppRequests
    | where TimeGenerated > ago(7d)
    | where AppRoleName == "checkout-api" and Name !has "health"
    | summarize sum(ItemCount));
print billableGB = round(gb, 1),
      checkouts = checkouts,
      mbPerThousandCheckouts = round(gb * 1024 / (checkouts / 1000.0), 2)
```

Multiply by your own per-GB price from the bill. If this number grows faster than traffic, someone has turned up logging.

**35 · Alert rules that read a table (Azure Resource Graph)**

```kusto
// Run in Azure Resource Graph Explorer, not in Log Analytics. Shape only.
resources
| where type =~ "microsoft.insights/scheduledqueryrules"
| mv-expand criterion = properties.criteria.allOf
| extend query = tostring(criterion.query)
| where query has "PayoutAudit_CL"
| project name, resourceGroup, enabled = tostring(properties.enabled), query
```

Run it before any plan change. Moving a table to Auxiliary / Lake stops the alerts that read it, and you can't switch back for a week.

### G. Kubernetes and platform

**36 · Restarted and OOMKilled containers**

```kusto
KubePodInventory
| where TimeGenerated > ago(1h)
| where Namespace == "payments"
| extend reason = tostring(parse_json(ContainerLastStatus).reason)
| summarize restarts = max(ContainerRestartCount), lastReason = take_anyif(reason, isnotempty(reason))
    by Name, ContainerName
| where restarts > 0
| order by restarts desc
```

**37 · Container error lines by pod**

```kusto
ContainerLogV2
| where TimeGenerated > ago(30m)
| where PodNamespace == "payments"
| where LogLevel in ("error", "critical") or tostring(LogMessage) has "exception"
| summarize lines = count() by PodName, ContainerName
| order by lines desc
```

If `ContainerLogV2` is on the Basic plan, this query is billed by data scanned. Keep the time range tight. Pod lifecycle, probes and OOM kills are explained in the [Kubernetes track's pod lifecycle chapter](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees).

### H. Incident and exec views

**38 · How many merchants did this incident touch?**

```kusto
let incidentStart = ago(90m);
let incidentEnd = now();
AppRequests
| where TimeGenerated between (incidentStart .. incidentEnd)
| where AppRoleName == "checkout-api" and toint(ResultCode) >= 500
| extend merchantId = tostring(Properties["pulsepay.merchant.id"])
| summarize failedCheckouts = sum(ItemCount), merchantsAffected = dcount(merchantId)
```

This is where the merchant ID belongs: on the span, queried in KQL. Not on a metric label. With sampling, `dcount` undercounts merchants with few failures; say "at least" in the status update.

**39 · The incident timeline in numbers**

```kusto
let thresholdPct = 1.44;   // the 14.4 burn rate at a 99.9% SLO
AppRequests
| where TimeGenerated > ago(3h)
| where AppRoleName == "checkout-api" and Name !has "health"
| summarize total = sum(ItemCount), bad = sumif(ItemCount, toint(ResultCode) >= 500)
    by minute = bin(TimeGenerated, 1m)
| extend errorPct = 100.0 * bad / total
| summarize firstBadMinute = minif(minute, errorPct > thresholdPct),
            lastBadMinute = maxif(minute, errorPct > thresholdPct),
            badMinutes = countif(errorPct > thresholdPct),
            peakErrorPct = max(errorPct)
```

Paste the output straight into the postmortem's impact section.

**40 · Exec tile: checkouts today against the same day last week**

```kusto
let checkoutSeries = (offset: timespan, label: string) {
    AppRequests
    | where TimeGenerated between (ago(1d) - offset .. now() - offset)
    | where AppRoleName == "checkout-api" and Name !has "health"
    | extend shifted = TimeGenerated + offset
    | summarize checkouts = sum(ItemCount) by bin(shifted, 15m)
    | extend period = label
};
union checkoutSeries(0d, "today"), checkoutSeries(7d, "same day last week")
| render timechart
```

Sharad's exec board has six tiles ([Chapter 7](#sre-kql/h-the-exec-board-six-tiles-one-question)): checkout availability over 30 days and the error budget left (snippet 4), payouts on time (snippet 7), technical success by card scheme, incidents this month by severity, and changes this week. A traffic comparison like this one sits behind the tiles for drill-down. Nothing about CPU.

**41 · Synthetic checks that failed, by location**

```kusto
AppAvailabilityResults
| where TimeGenerated > ago(1h)
| summarize runs = count(), failed = countif(Success == false),
            p95 = percentile(DurationMs, 95)
    by Name, Location
| where failed > 0
| order by failed desc
```

### PromQL for managed Prometheus

Metrics in `amw-pulsepay` are queried with PromQL in Managed Grafana. Label names depend on how the metrics arrive (OTLP conversion or scraping), so check yours; `job` here stands for the service.

**P1 · p99 server latency by service**

```promql
histogram_quantile(0.99,
  sum by (le, job) (rate(http_server_request_duration_seconds_bucket[5m])))
```

**P2 · Checkout burn rate over one hour (99.9% SLO)**

```promql
(
  sum(rate(http_server_request_duration_seconds_count{job="checkout-api", http_response_status_code=~"5.."}[1h]))
  /
  sum(rate(http_server_request_duration_seconds_count{job="checkout-api"}[1h]))
) / 0.001
```

**P3 · The ten metric names with the most active series**

```promql
topk(10, count by (__name__) ({__name__=~".+"}))
```

**P4 · Time spent waiting for an outbound connection (.NET HTTP client)**

```promql
histogram_quantile(0.99,
  sum by (le, server_address) (rate(http_client_request_time_in_queue_seconds_bucket{job="payments-svc"}[5m])))
```

This is the metric that would have named the blackout in a minute: requests waiting for a connection to the card acquirer. Check the exact metric name for your .NET version.

**P5 · CPU throttling per pod**

```promql
sum by (pod) (rate(container_cpu_cfs_throttled_periods_total{namespace="payments"}[5m]))
/
sum by (pod) (rate(container_cpu_cfs_periods_total{namespace="payments"}[5m]))
```

High throttling with low average CPU is a hidden bottleneck. The [Kubernetes track explains why a CPU limit hurts on an idle node](#k8s-pod-lifecycle/h-cfs-throttling-why-a-cpu-limit-hurts-when-the-node-is-idle).

## Incident roles and severity matrix

### Roles

| Role | Does | Doesn't | PulsePay default |
|---|---|---|---|
| **Incident commander (IC)** | Owns the incident: sets severity, assigns roles, decides, keeps time, calls the next update | Debug. The moment the IC opens a terminal, nobody is running the incident. | The on-call engineer until handed over; then the IC rota (Sayali on payday, or you) |
| **Tech lead** (ops lead) | Leads the technical investigation and mitigation; directs the subject-matter experts; the only route for changes to production | Talk to merchants or executives | The owning team's senior engineer: Mandar on payday in month 6 |
| **Communications lead** | Writes and posts status-page updates, briefs support and executives on a fixed cadence | Guess at root causes in public | Ashwini Kher, or her trained deputy |
| **Scribe** | Keeps the timeline: decisions, actions, times, links to queries and graphs | Filter what seems unimportant | Often the on-call engineer who opened the incident (Anjali on payday); an AI assistant can draft, a human owns it |
| **Subject-matter experts** | Investigate the part they know, report to the tech lead | Start their own side channel | Pulled in by the tech lead, released when done |
| **Executive liaison** | Shields the room from executive questions; carries decisions that need authority | Join the technical bridge and ask for updates | Chandrakant for SEV1 |

> 🔗 **Deep dive:** Security incidents use the same roles with a different first hour: preserve evidence, contain, then notify. See [Security Ch 9 · Security incident response: the lifecycle](#sec-devsecops/h-security-incident-response-the-lifecycle) and [Template 4: incident severity and response matrix](#sec-devsecops/h-template-4-incident-severity-and-response-matrix).

### Severity matrix

| Severity | PulsePay definition | Examples | Who's called | Status page | Update cadence | Postmortem |
|---|---|---|---|---|---|---|
| **SEV1** | Merchants can't take money, or money is at risk, across many merchants | Checkout failing above the 14.4 burn rate; double charges; payouts stopped for everyone | IC, tech lead, comms lead, scribe; exec liaison for long SEV1s; Sharad informed | **First update within 10 minutes** | Every 30 minutes, even if nothing changed | Required, within 5 working days |
| **SEV2** | A significant part of the product is degraded | One card scheme failing; p99 burning at 6; payouts late for more than 1% of merchants | IC, tech lead; comms lead if merchants can see it | Within 15 minutes if merchants can see it | Every 60 minutes | Required |
| **SEV3** | Minor or contained impact, with a workaround | One merchant's webhook failing; the ticket burn-rate rule firing | Owning team in hours | Usually not | As needed | Optional, a short review |
| **SEV4** | No merchant impact yet | A failing internal tool; a near miss | Owning team | No | No | Optional; near misses are often the best lessons |

Declare high and downgrade later. A SEV1 that turns out to be a SEV2 costs a few people an hour. A SEV2 that was really a SEV1 costs merchants' trust.

### The incident lifecycle

```mermaid
stateDiagram-v2
  [*] --> Detected
  Detected --> Declared: IC named, severity set
  Declared --> Mitigating: roles assigned
  Mitigating --> Mitigating: try the next safest action
  Mitigating --> Monitoring: SLI back above target
  Monitoring --> Mitigating: burn rate returns
  Monitoring --> Resolved: stable for the agreed period
  Resolved --> Reviewed: postmortem published
  Reviewed --> [*]
```

**Mitigate first, diagnose second.** Rolling back, failing over, shedding load or turning off a feature flag stops the budget burn. Understanding why can wait until merchants can pay again.

### The communication cadence

```mermaid
sequenceDiagram
  autonumber
  participant OC as On-call engineer
  participant IC as Incident commander
  participant CL as Comms lead
  participant SP as Status page
  participant EX as Executive liaison
  OC->>IC: Burn-rate page, checkout at 6 percent errors
  IC->>IC: Declare SEV1, open the incident channel
  IC->>CL: SEV1 declared, merchants cannot pay by card
  CL->>SP: Investigating, posted within 10 minutes
  IC->>EX: One-line brief, next update in 30 minutes
  Note over IC,CL: Every 30 minutes, even with no news
  CL->>SP: Identified, failing over card routing
  CL->>SP: Monitoring, success rate recovered
  CL->>SP: Resolved, postmortem to follow
```

### The first 15 minutes

| Minute | Who | Action |
|---|---|---|
| 0–2 | On call | Acknowledge the page. Read the SLI: what's failing, how badly, since when. Snippets 1, 5 and 39. |
| 2–4 | On call | Declare a severity against the matrix, open the incident channel and page the IC rota for SEV1 or SEV2. |
| 4–6 | IC | Say "I'm the IC". Name the tech lead, comms lead and scribe. State the objective and the update rhythm. |
| 6–10 | Comms lead | First status-page post within 10 minutes of declaring a SEV1, even with no cause. First exec-channel post. |
| 6–12 | Tech lead | Ask "what changed?": deploys, config, Azure changes, the dependency status pages. Snippets 17 and 20. |
| 10–15 | IC | Choose the safest mitigation available: roll back, fail over, disable the feature. Reassess severity. Set the next update time out loud. |

### On-call health and handover

| Measure | Healthy at PulsePay | Act when |
|---|---|---|
| Pages per on-call week | Under 10, with an ambition of under 5; about 4 on average since the month-3 clean-up | Ten or more in a week, or above five twice in a row |
| Pages that needed a human | Above 90% | Below 75%: fix or delete the rules |
| Pages out of hours | Rare, and followed by time off in lieu | Anyone paged on three nights in one week |
| Toil share of the SRE team's time | Under half, tracked monthly | Above half for two months: stop new work and automate |
| Handover | A written note at every shift change: open incidents, silenced alerts, risky deploys | A handover happens without a note |

> 🔗 **Deep dive:** How an AI agent can take the first look at a page, and how that compares with Azure SRE Agent, is in [Agentic SDLC Ch 7 · Part 3: the on-call SRE agent](#agentic-deploy-sre/h-part-3-the-on-call-sre-agent).

## The postmortem skeleton

```markdown
# Postmortem: <short title, no names>

Severity: SEV1 | Status: draft / reviewed / actions complete
Incident window: <start> to <end>, UTC | Authors: <roles> | Review date: <date>

## Summary
Three sentences: what merchants experienced, for how long, and how it ended.

## Impact
- Checkouts failed: <n> (snippet 39), merchants affected: at least <n> (snippet 38)
- Error budget consumed: <x>% of the 30-day checkout budget
- Payouts delayed: <n>; money at risk: <illustrative £ or none>
- Status page: first update at <time>, <n> updates

## Timeline
| Time (UTC) | Event | Source |
|---|---|---|
| hh:mm | Change deployed to payments-svc | Deploy event |
| hh:mm | Burn-rate page fired | Alert |
| hh:mm | SEV1 declared, IC named | Incident channel |
| hh:mm | Mitigation applied | Tech lead |
| hh:mm | SLI back above target | Snippet 39 |

## Detection
How did we find out? How long after impact began? What would have found it sooner?

## Response and recovery
What did we try, in what order, and why? What slowed us down?

## Contributing factors
Not "root cause". List the conditions that together allowed this:
- A config change reached 100% of pods with no canary stage.
- The readiness probe checked the process, not the dependency path.
- No alert measured checkout success; 400 nightly alerts hid the signal.

## What went well
## Where we got lucky

## Action items
| Action | Type: prevent / detect / mitigate | Owner (team) | Priority | Ticket | Due |
|---|---|---|---|---|---|

## Lessons and open questions

## Appendix
Queries, graphs, trace IDs, chat log export.
```

### Blameless language, sentence by sentence

| Instead of | Write | Why |
|---|---|---|
| "Mandar pushed a bad config." | "A configuration change reached every pod at once; the push script had no canary stage." | Names the control that was missing |
| "Anjali missed the page." | "The real page arrived among about 400 nightly alerts that the team had learnt to ignore." | Names the system that trained the behaviour |
| "Human error." | "The tool let a test value be deployed to production without a check." | "Human error" is where an investigation stops, not a finding |
| "Should have known better." | "The information needed was in a dashboard nobody was watching." | Asks why the knowledge wasn't available |
| "We'll be more careful." | "We'll add an SLO-gated canary stage, owned by the platform team, by month 3." | An action someone can test |

## The chaos fault catalogue

Azure Chaos Studio isn't retiring. Its newer "Workspaces and Scenarios" experience is now generally available (Learn, November 2026), and classic experiments get critical fixes only. The Chaos Studio extension for AKS is still in preview, and you should check the `az chaos` CLI's current status. Fault names and supported targets change, so treat this table as shape only and check the current fault library.

| Fault | How in Azure | Target at PulsePay | Hypothesis | Abort when |
|---|---|---|---|---|
| **Kill pods** | AKS Chaos Mesh pod fault, service-direct | 30% of `payments-svc` pods | Checkout SLI stays above 99.9%; HPA and PDB keep capacity | 5-minute burn rate above 14.4 |
| **Add network latency** | AKS Chaos Mesh network delay, or agent-based latency on VMs | 400 ms on calls from `checkout-api` to `fraud-svc` | Timeouts and fallbacks keep p99 under 800 ms | p99 above 1.5 s for 2 minutes |
| **Drop packets** | AKS Chaos Mesh network loss | 10% loss to Azure Managed Redis | Cache misses fall through to the database without errors | Error rate above 1% |
| **Break DNS** | AKS Chaos Mesh DNS fault | Resolution of the card acquirer's host name | Cached connections survive; alerts name the dependency | Any checkout failure above budget |
| **Inject HTTP errors** | AKS Chaos Mesh HTTP fault | 5% of responses from `fraud-svc` | Checkout fails open to the rules engine, as designed | Fraud decisions skipped above an agreed level |
| **CPU or memory pressure** | AKS Chaos Mesh stress, or agent-based pressure | One `checkout-api` node | Saturation shows on the dashboard before the SLI moves | p99 above 800 ms for 5 minutes |
| **Zone down** | Virtual machine scale set shutdown with zones, service-direct | AKS node pool instances in one zone (scale set node pools only; Learn says the Workspaces zone-down approach doesn't cover pools created by node auto-provisioning) | Zone-redundant services keep the SLO; nothing is pinned to one zone | Availability below 99.5% for 5 minutes |
| **Database failover** | Cosmos DB failover, service-direct | The merchant profile account | Clients reconnect within the RTO; no writes lost | Writes failing for more than 60 seconds |
| **Cache reboot** | Cache reboot fault (check support for Azure Managed Redis) | Session cache | Checkout survives a cold cache | Database DTU above an agreed limit |
| **Deny Key Vault** | Key Vault deny-access fault | `payout-worker` secrets access | Cached secrets keep the worker running; alert fires | Payouts SLI below 99.5% |
| **Disable a queue** | Service Bus change-state fault | The `payouts` queue | The outbox holds payouts; the freshness SLO alert fires within 15 minutes | Queue disabled longer than 10 minutes |
| **Block a subnet** | Network security group rule fault | Traffic from AKS to Azure SQL | Circuit breakers open fast; the runbook leads to the right team | Any data loss signal |

```mermaid
mindmap
  root((PulsePay fault catalogue))
    Compute
      Pod kill
      CPU pressure
      Memory pressure
      Zone down
    Network
      Latency
      Packet loss
      DNS failure
      Blocked subnet
    Dependencies
      HTTP errors
      Cache reboot
      Database failover
      Queue disabled
    Security plane
      Key Vault denied
```

### Running an experiment

```mermaid
flowchart LR
  h["Steady-state hypothesis<br/>checkout SLI above 99.9 percent"]
  s["Smallest blast radius<br/>one service, one zone, 10 minutes"]
  a["Abort conditions<br/>tied to the burn rate"]
  r["Run it<br/>with the on-call team watching"]
  o{"Did the hypothesis hold?"}
  w["Write it up<br/>raise the blast radius next time"]
  f["Fix the weakness<br/>postmortem-style actions"]
  h --> s --> a --> r --> o
  o -->|"yes"| w
  o -->|"no"| f
  f -.->|"re-run"| h
```

| Rule | Why |
|---|---|
| Start in a pre-production environment with production-like traffic | You learn the tooling without spending the real budget |
| Move to production only with budget left and abort conditions wired | A chaos experiment spends error budget on purpose; PulsePay allows at most 10% of the monthly budget |
| Tell support and the comms lead before a production GameDay | A real incident during a GameDay must not be mistaken for the experiment |
| Fire your alerts on purpose | If the burn-rate page didn't fire during a planned failure, it won't fire during a real one |
| One fault at a time, until the team is fluent | Combined faults are for mature teams with good observability |

> 🔗 **Deep dive:** How the resilience patterns these faults test are built is in [Design Patterns Ch 9 · Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio) and [System Design Ch 11 · DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days).

## Rules of thumb

**Signals and cardinality**

1. Measure what merchants feel first. CPU is a clue, not a headline.
2. Saturation is the golden signal people forget. Graph the waiting, not just the working.
3. A metric is for alerting and trends; a trace is for "where"; a log is for "what exactly"; a profile is for "which function".
4. Series count is the product of label values. Do the multiplication before you add a label.
5. IDs belong on spans and in logs, never on metric labels.
6. Use route templates, not raw URLs, as span names and labels.
7. Structured logs with the trace ID attached, or don't bother logging.
8. Profiles are in Alpha. Try them, but don't build critical alerting on them yet.

**OpenTelemetry and sampling**

9. One API everywhere: OpenTelemetry. Distros are packaging, not a different standard.
10. New .NET, Node.js and Python services start on the Microsoft OpenTelemetry Distro; Java uses the Azure Monitor Distro; existing distro users need no action.
11. Never mix the Application Insights .NET SDK 3.x with a distro in one service.
12. Set `service.name` and `service.version` on every service, or your queries go blind.
13. Put a Collector between your services and your back end. It's where you redact, filter, sample and switch vendors.
14. `memory_limiter` first, `batch` last.
15. 100% sampling is a budget decision, not a default. Tail-sample the hot paths; keep every error and every slow trace.
16. Tail sampling needs every span of a trace at one sampler replica: route by trace ID.
17. Never compute an SLI from tail-sampled traces.
18. Context must cross every queue. A trace that stops at Service Bus is two half-truths.

**SLOs and alerting**

19. An SLI is a ratio of good events to valid events. Decide what "valid" excludes before you argue about the target.
20. 99.9% over 30 days is 43.2 minutes. Know the table by heart.
21. Start the SLO where you are, then raise it. A target breached on day one is ignored on day two.
22. The SLO is tighter than the SLA, always.
23. Each extra nine divides the budget by ten. If you can't detect and roll back inside the budget, the target is fiction.
24. Use percentiles, not averages. An average of 120 ms can hide a p99 of 4 seconds.
25. Error budgets settle release arguments. While budget remains, ship; when it's spent, fix.
26. Page on burn rate, not thresholds: 14.4 over 1 hour and 5 minutes, 6 over 6 hours and 30 minutes; ticket on 1 over 3 days and 6 hours.
27. Every page has a runbook link, a query and an owner. Every page that didn't need a human gets fixed or deleted.
28. If a page hasn't fired in a test, you don't know that it works.

**Azure Monitor and cost**

29. Analytics for what alerts read, Basic for what people search, Auxiliary / Lake for what auditors need, and the bin for the rest.
30. Moving a table to Auxiliary stops its alerts. Search for the rules first.
31. A table's plan can change once a week. Plan the change; don't experiment.
32. Drop debug logs before ingestion, in the Collector or a DCR transformation. Filtering at query time still pays for the bytes.
33. Track telemetry cost per thousand transactions. It should grow with traffic, not with curiosity.
34. Managed Prometheus keeps metrics for 18 months; use it for trends instead of keeping logs that long.
35. New Managed Grafana instances go on the Standard tier; Essential is deprecated.

**KQL**

36. Time filter first, always.
37. `sum(ItemCount)`, not `count()`, when sampling is on.
38. Join everything on `OperationId`.
39. `make-series` defaults empty bins to 0; use `double(null)` and fill for latency.
40. `diffpatterns` before guesswork: let the data tell you what the failures have in common.

**Incidents, postmortems and chaos**

41. The IC doesn't debug.
42. Mitigate first, diagnose second.
43. First status-page update within 10 minutes for SEV1, then every 30 minutes, even with no news.
44. Declare high, downgrade later.
45. Write contributing factors, not a root cause, and never a name.
46. Every action item has a type, an owner, a ticket and a due date, or it's a wish. PulsePay's closure targets: P0 95% within 14 days, P1 90% within 30 days, P2 75% within 90 days.
47. Track toil. If on-call is more than half interrupts, the system needs engineering, not more heroes.
48. A chaos experiment without a hypothesis and an abort condition is just an outage you scheduled.
49. Start chaos small, in pre-production, and spend production budget on purpose: at most 10% of a service's monthly budget, and none once half of it is spent.
50. AI assistants such as Azure SRE Agent can investigate and draft; a human still commands, decides and signs the postmortem.

## Sources

- Google, *Site Reliability Engineering* and *The Site Reliability Workbook*: SLOs, alerting on SLOs, on-call, incident response, postmortem culture and eliminating toil (sre.google/books).
- Google, *The Site Reliability Workbook*, chapter 5 "Alerting on SLOs", Table 5-8 (sre.google/workbook/alerting-on-slos).
- OpenTelemetry: specification status, Collector documentation and the profiles Alpha announcement, March 2026 (opentelemetry.io).
- OpenTelemetry Collector contrib: tail sampling, transform, filter, load-balancing and Azure Monitor exporter components (github.com/open-telemetry/opentelemetry-collector-contrib).
- Microsoft Learn: enable OpenTelemetry for Application Insights, the Microsoft OpenTelemetry Distro and migration from classic SDKs (learn.microsoft.com/azure/azure-monitor/app).
- Microsoft Learn: OTLP ingestion into Azure Monitor (learn.microsoft.com/azure/azure-monitor/fundamentals/opentelemetry-protocol-ingestion).
- Microsoft Learn: Log Analytics table plans and data collection transformations (learn.microsoft.com/azure/azure-monitor/logs).
- Microsoft Learn: Azure Monitor managed service for Prometheus and Azure Managed Grafana (learn.microsoft.com/azure/azure-monitor, learn.microsoft.com/azure/managed-grafana).
- Microsoft Learn: Kusto Query Language reference, including `make-series`, `series_decompose_anomalies`, `series_fit_line`, `diffpatterns` and `reduce` (learn.microsoft.com/kusto/query).
- Microsoft Learn: Azure Chaos Studio fault library and documentation (learn.microsoft.com/azure/chaos-studio).
- Microsoft Tech Community: Azure SRE Agent general availability, March 2026 (techcommunity.microsoft.com).
- Prometheus documentation: PromQL and histograms (prometheus.io/docs).
- Alex Hidalgo, *Implementing Service Level Objectives* (O'Reilly, 2020).
