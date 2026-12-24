---
title: SRE and KQL cheat sheet
track: Observability and SRE
date: 2026-12-02
summary: One page to keep open on call and in interviews. It has choosers for signals and sampling, cardinality rules, the OpenTelemetry Collector pipeline, SLO and burn-rate tables, a Log Analytics plan chooser, more than thirty KQL queries by task, incident roles, a postmortem outline, a list of chaos faults and quick rules.
---

How many minutes a month may a service fail, if it promises 99.9 percent? Everybody in the meeting uses the number, and nobody can say the minutes at once. Keep this page open for that moment, and for the one at 3:00 AM. You'll find the number, the rule or the query quickly, and a link to the chapter that explains it.

## Learning objectives

After reading this page, you'll be able to:

- Choose the right signal and sampling method for a question
- Look up SLO, error budget and burn-rate numbers
- Pick a Log Analytics table plan
- Copy a KQL query for the task you have
- Find the incident roles, postmortem outline and chaos faults

## In short

PulsePay's on-call engineers keep this page open all the time. It does not teach; the chapters do that. It **helps you decide and gives answers**: which signal, which label, which sampling rule, which SLO target, which burn rate, which table plan, which query. Every section links to the chapter that explains why.

Four things on this page end most arguments:

1. **The error-budget table.** (An error budget is how much failure you are allowed.) 99.9% over 30 days is 43.2 minutes. When people see that 99.99% is 4.3 minutes, the talk about the target changes.
2. **The burn-rate table.** (Burn rate is how fast you use the budget.) Two page rules and one ticket rule per SLO replace hundreds of fixed limits.
3. **The KQL queries.** More than thirty, grouped by the question you ask at 3:00 AM. All of them join on the operation ID.
4. **The quick rules.** Short sentences that people at PulsePay now repeat in design reviews and incident reviews.

Platforms change. As of late 2026:

- OpenTelemetry tracing and logs are stable.
- Metrics have a stable API, but the SDKs are at different levels of readiness.
- Profiles are in public Alpha (early test release).
- Microsoft guides new .NET, Node.js and Python apps to the Microsoft OpenTelemetry Distro.
- The Log Analytics Auxiliary plan shows as "Auxiliary / Lake".

Column names, limits and plan features change. So use everything here as a starting point, and check the current docs before you build.

## How to use this page

| Your question | Go to |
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

PulsePay's fixed names, used in every query:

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
| **Metrics** | Numbers added up over time: counters, gauges, histograms | "How much, how fast, how often, right now and over months?" | Cheap per data point; cost grows with the number of **series** | **Low.** Every combination of label values is a new series. | API stable; SDKs "mixed" by language |
| **Logs** | Records of events with their time, best stored as named fields | "What exactly happened in this one event?" | Cost grows with **volume** (bytes sent in and kept) | High, as fields | Stable, through the Logs Bridge API |
| **Traces** | The path of one request across services, as a tree of spans (timed steps) | "Where did this request spend its time, and which step failed?" | Cost grows with **requests × spans**; sampling (keeping only some) controls it | High, as span attributes | Stable |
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

> **Aha!** On the night of the outage, **saturation** (something is full, and work must wait) was the missing golden signal. The connection pool was 100% used, with a queue of waiting callers, while CPU was at 18%. Measuring how full the *right* resource was would have named the problem in a minute. [Chapter 1](#sre-pillars) builds the dashboard that shows it.

## Cardinality rules

### The multiplication

A metric's series count is found by **multiplying** together the number of different values of every label on it:

> series = values(label 1) × values(label 2) × … × values(label n)

PulsePay's mistake in week 1, as a sum:

| Label on `checkout_requests_total` | Distinct values |
|---|---|
| `route` | 6 |
| `status_code` | 8 |
| `pod` | 40 |
| **Without `merchant_id`** | 6 × 8 × 40 = **1,920 series** |
| `merchant_id` | about 48,000 active (and growing) |
| **With `merchant_id`** | 1,920 × 48,000 = **about 92 million possible series**. Counting the latency histogram too, about 3.8 million were active, up from 54,000 ([Chapter 1](#sre-pillars)) |

A histogram multiplies the number again by its bucket count (value ranges). A latency histogram with 12 buckets turns 1,920 series into 23,040, which is fine. With `merchant_id`, it is a disaster.

"But it's one more label," Divya says. "So it's one more series?"

"No, it multiplies," Manoj says. "Each of our 1,920 series could now exist 48,000 times."

"Then how do I find my one merchant?"

"In the traces and the logs. There, an ID is only one more field."

### Where high-cardinality data belongs

| Field | Metric label? | Span attribute? | Log field? | Why |
|---|---|---|---|---|
| Service name, route template, method | Yes | Yes | Yes | Few values, do not change |
| Status code class (`2xx`, `5xx`) | Yes | Yes | Yes | Few values |
| Region, zone, environment | Yes | Yes (as resource) | Yes | Few values |
| Card scheme, payment method | Yes, if fewer than about 20 | Yes | Yes | A limited set |
| Pod or instance name | Careful: changes on every deploy | Yes (as resource) | Yes | No limit over time |
| Merchant ID | **No** | **Yes** | Yes | Tens of thousands of values |
| User ID, email, card token | **No** | Hashed or left out | Hashed or left out | No limit, and personal data |
| Order ID, payout ID, trace ID | **No** | Yes | Yes | One value per event |
| Full URL with IDs in the path | **No**; use the route template | Template, plus the ID as its own attribute | Yes | Every URL is unique |
| Exception message text | **No** | As an event | Yes | No limit |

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

> **Watch out!** A cardinality explosion (far too many series) does not fail loudly. The metrics back end gets slower and costs more, and queries time out. In managed Prometheus, you may reach ingestion or series limits. Track the active series count for each metric name as its own metric. Alert when it doubles in a day. The PromQL is in [snippet P3](#sre-cheatsheet/h-promql-for-managed-prometheus).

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

The two levels do different jobs:

- The agent (`otel-agent`) runs close to the pods. It adds Kubernetes details, limits memory use and sends data on.
- The sampler level (`otel-sampler`, four copies at PulsePay) makes decisions that need the whole trace. One example is tail sampling (deciding after the trace ends), with a 10-second wait before deciding. So every span of a trace must reach the **same** sampler copy.
- The `otel-gateway` level makes that happen. Its load-balancing exporter routes by trace ID.

### Processor order

Read the last column first: every place in the order has a reason. For example, a debug log is thrown away in step 5, before anybody pays for it.

| Order | Processor | Level | Why it is here |
|---|---|---|---|
| 1 | `memory_limiter` | Both | First, so the Collector refuses data before it runs out of memory |
| 2 | `k8sattributes` | Agent | Adds pod, namespace and node as resource attributes while the pod IP is still known |
| 3 | `resource` | Both | Sets `deployment.environment` and other fixed resource attributes |
| 4 | `transform` or `attributes` | Both | Drops high-cardinality metric attributes; hides personal data in spans and logs |
| 5 | `filter` | Both | Drops debug logs and health-check spans before you pay anything for them |
| 6 | `tail_sampling` | Gateway only | Keeps errors, slow traces and a random share of the rest |
| 7 | `batch` | Both | Last before export, so data is sent efficiently |

### A gateway configuration

This shows the shape only. Check the current Collector and contrib component docs for the exact field names in your version.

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

Direct OTLP ingestion (sending data straight in) into Azure Monitor is generally available. So an `otlphttp` exporter pointed at Azure Monitor can replace the contrib `azuremonitor` exporter. The endpoint and login setup shown here are shape only, so check the current docs.

Metrics for `amw-pulsepay` usually arrive in one of two ways. The managed Prometheus add-on reads them from the pods, or Prometheus remote-write sends them. Remote-write needs its own login setup.

### Which SDK or distro

| Language | New service | Existing service on the Azure Monitor Distro | Existing service on a classic SDK |
|---|---|---|---|
| **.NET** | Microsoft OpenTelemetry Distro, package `Microsoft.OpenTelemetry` | No action needed | Upgrade from 2.x to Application Insights .NET SDK 3.x, which is OpenTelemetry-based and keeps `TelemetryClient`. Don't mix it with a distro. |
| **Node.js** | Microsoft OpenTelemetry Distro, package `@microsoft/opentelemetry` (Node 22 or later) | No action needed | Upgrade from 2.x to SDK 3.x, or do a clean install of the Microsoft distro |
| **Python** | Microsoft OpenTelemetry Distro, package `microsoft-opentelemetry` (Python 3.10 or later) | No action needed | OpenCensus is retired; move to the Microsoft distro |
| **Java** | Azure Monitor OpenTelemetry Distro (Java agent 3.7.9 at the time of writing) | No action needed | The Java 2.x SDK retired on 30 September 2025; move to the agent |

The Microsoft OpenTelemetry Distro can send data to Azure Monitor, to any OTLP endpoint, or to Microsoft Agent 365. Its GA (general availability) status was not confirmed at the time of writing. The Learn page shows no preview banner, but check the current docs.

Classic (non-workspace) Application Insights resources were retired on 29 February 2024. So every Application Insights resource writes to a Log Analytics workspace.

> 🔗 **Deep dive:** The LLMOps track compares the two distros for AI workloads in [LLMOps Ch 7 · The Microsoft OpenTelemetry Distro vs the Azure Monitor Distro](#llmops-telemetry/h-the-microsoft-opentelemetry-distro-vs-the-azure-monitor-distro). [Chapter 2](#sre-otel) covers every language and the migration paths.

## The sampling chooser

"We keep ten percent of the traces and pay about ten percent of the bill," Seema says. "What's the problem?"

"The failed payment that we need," Kiran says. "The SDK decides at the start, before it knows the end. So about nine of ten errors are gone too."

"And tail sampling?"

"It waits for the end, and then keeps every error. You pay with memory in the gateway."

| Strategy | Where it runs | Decides | Keeps every error? | Cost control | Use it when |
|---|---|---|---|---|---|
| **Always on (100%)** | SDK | Nothing | Yes | None | Services with little traffic, or development |
| **Parent-based ratio (head)** | SDK | At the first span, before the result is known | **No**, a 10% ratio keeps about 10% of errors | Easy to predict | Busy services where errors happen often enough to appear in the sample |
| **Rate-limited (head)** | SDK or distro | At the first span, with a limit of N traces per second | No | A known maximum | Traffic with sudden peaks, where you want a fixed budget (check your distro's options) |
| **Tail sampling** | Collector gateway | After the trace finishes | **Yes**, by policy | Needs gateway memory and routing by trace ID | Payments, checkout: anywhere the rare slow or failed trace is the one you need |
| **Head plus tail** | Both | The SDK sends a large share; the gateway keeps what matters | Yes, from the share sent | Best balance | PulsePay's default for busy paths |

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

> **Watch out!** Calculate SLIs from **metrics**, or from request data that records its sampling in `ItemCount`. Tail-sampled traces keep more errors on purpose; that is their job. So an error rate calculated from them will look very bad.
>
> PulsePay's week-3 trace bill came from 100% sampling. That then reached the workspace's daily cap (limit) at 22:41. No traces at all were left on the night they were needed. [Chapter 2](#sre-otel) has the story.

## SLO maths and the error-budget table

### The formulas

| Quantity | Formula | Checkout example |
|---|---|---|
| **SLI** | good events ÷ valid events | Checkout requests that did not fail with a 5xx ÷ all checkout requests, health checks not counted |
| **Error budget (fraction)** | 1 − SLO | 1 − 0.999 = 0.001 |
| **Error budget (time)** | (1 − SLO) × window length | 0.001 × 43,200 minutes = **43.2 minutes** |
| **Error budget (events)** | (1 − SLO) × valid events in the window | 0.001 × 30 million = **30,000 failed checkouts** |
| **Budget remaining** | 1 − (bad events ÷ allowed bad events) | 1 − (10,500 ÷ 30,000) = 65% left |
| **Burn rate** | observed error rate ÷ (1 − SLO) | 0.5% errors ÷ 0.1% = burn rate 5 |
| **Budget consumed in a window** | burn rate × window ÷ SLO period | 14.4 × 1 h ÷ 720 h = 2% |
| **Time to exhaustion** | SLO period ÷ burn rate | 720 h ÷ 14.4 = 50 hours |

A 30-day window has 43,200 minutes (720 hours). The event-based rows use PulsePay's checkout volume, an illustrative 30 million checkout requests per 30 days, about 1 million a day.

### The error-budget table

| SLO | Error budget | Per 30 days | Per 7 days | Per day | Per 365 days | Failed checkouts allowed per 30 days at 30 million |
|---|---|---|---|---|---|---|
| **99%** | 1% | 432 min (7 h 12 min) | 100.8 min | 14.4 min | 87.6 h | 300,000 |
| **99.5%** | 0.5% | 216 min (3 h 36 min) | 50.4 min | 7.2 min | 43.8 h | 150,000 |
| **99.9%** | 0.1% | **43.2 min** | 10.1 min | 1.44 min (86 s) | 8.76 h | 30,000 |
| **99.95%** | 0.05% | 21.6 min | 5.04 min | 43 s | 4.38 h | 15,000 |
| **99.99%** | 0.01% | **4.32 min** (4 min 19 s) | 1.01 min | 8.6 s | 52.6 min | 3,000 |

"Let's promise 99.99," the sales director says. "It's only one more nine."

Kiran puts a finger on the last row. "4 minutes 19 seconds. For the whole month."

"And how long do you need to roll back a release?"

"Longer than that."

> **Aha!** Each extra nine divides the budget by ten, and usually multiplies the cost by much more. If you cannot find and undo one bad deploy within the budget, the target is not real. [Chapter 4](#sre-slos) does this maths in front of the sales director.

### Latency and freshness SLOs as budgets

A latency (speed) SLO turns into a budget in the same way, when you write it as a share:

| SLO as written | As an SLI share | Budget |
|---|---|---|
| Checkout p99 under 800 ms over 30 days | At least 99% of checkout requests complete in under 800 ms | 1% of requests may be slower: about 300,000 in 30 days |
| Payouts: 99.5% completed within 15 minutes | Payouts completed within 15 minutes of request ÷ payouts requested | 0.5%: at about 400,000 payouts per 30 days, about 2,000 late payouts, or about 67 a day on average |

It is better to write latency as "share of requests under a limit" than as "p99 under a limit", for two reasons:

- You can add the counts across services, regions and time windows. You cannot do that with percentiles. For example, 3 slow requests in one region and 5 in another are 8 slow requests. Two p99 values don't add up to anything.
- It gives you a burn rate, so the same alerting rules work.

### SLI recipes by journey type

| Journey type | Good event | Valid event | PulsePay example |
|---|---|---|---|
| **Request and response** | Response not 5xx, and faster than the threshold | Every request except health checks and requests rejected for bad input | Checkout: not 5xx, under 800 ms |
| **Asynchronous pipeline** | Item finished within the freshness limit | Every item old enough to judge | Payouts: completed within 15 minutes of request |
| **Batch or scheduled job** | Run finished on time with correct output | Every scheduled run | Nightly settlement file delivered by 06:00 |
| **Data freshness** | Data newer than the agreed age when read | Every read, or every minute of the day | Merchant dashboard balances less than 5 minutes old |
| **Synthetic journey** | Scripted check passed | Every scheduled run from every location | A test card checkout every minute from three regions |

Measure as close to the merchant as you can afford. The edge (Front Door logs) is better than the service, and the service is better than the database. On the night of the outage, the 504s at the edge were the only honest signal.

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
| Is the SLI you measure today already below the target you want? | Start the SLO at what you reach now, then raise it. An SLO that you miss on day one teaches people to ignore it. |
| Do the things you depend on (card network, cloud services) offer less than your target? | You cannot do better than your main request path allows, unless you add spare copies. Do the combined maths in [Azure Infrastructure Ch 7 · Composite SLAs](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand). |
| Is there an external SLA? | Set the SLO stricter than the SLA, so you get a warning before you must pay credits (money back). |
| Is it an internal or batch journey? | Use a freshness SLO ("within 15 minutes") instead of availability. |
| Would anyone notice the difference between this target and the next nine? | If not, do not pay for the next nine. |

## Burn-rate alerting

### The multi-window, multi-burn-rate table (99.9% SLO, 30 days)

From *The Site Reliability Workbook*, chapter 5, Table 5-8:

| Response | Long window | Short window | Burn rate | Error budget consumed | Error rate that triggers it at 99.9% |
|---|---|---|---|---|---|
| **Page** | 1 h | 5 m | 14.4 | 2% | 1.44% |
| **Page** | 6 h | 30 m | 6 | 5% | 0.6% |
| **Ticket** | 3 d | 6 h | 1 | 10% | 0.1% |

An alert fires only when **both** windows are above the burn rate. The long window proves the problem is big enough to matter. The short window proves it is still happening, so the alert stops soon after recovery. For example, a jump of two minutes may fill the 5-minute window. But the 1-hour window can stay low, and nobody wakes up.

### The same thresholds for other targets

The burn rates stay the same. The error rate that sets them off changes with the budget.

| SLO | Page at 14.4 (1 h and 5 m) | Page at 6 (6 h and 30 m) | Ticket at 1 (3 d and 6 h) |
|---|---|---|---|
| 99% | 14.4% errors | 6% | 1% |
| 99.5% | 7.2% | 3% | 0.5% |
| 99.9% | 1.44% | 0.6% | 0.1% |
| 99.95% | 0.72% | 0.3% | 0.05% |
| 99.99% | 0.144% | 0.06% | 0.01% |

### How long until the budget is gone

| Burn rate | 30-day budget used up in | What it usually is |
|---|---|---|
| 1 | 30 days | Exactly on budget |
| 2 | 15 days | Things slowly getting worse; a ticket |
| 6 | 5 days | A real partial failure; a page |
| 14.4 | 50 hours | A large outage; a page |
| 20 | 36 hours | PulsePay's month-3 leak: 2% of checkouts failing |
| 100 | 7.2 hours | A very serious outage |
| 1,000 | 43.2 minutes | Everything failing |

> **Mini-challenge:** In month 3, about 2% of checkouts fail from Monday 09:20 to Thursday 11:40. PulsePay's only alert is a fixed rule, "error rate above 5% for 10 minutes". What is the burn rate? How much budget did the leak use? How soon would the first page rule have fired?

<details><summary>Answer</summary>

The burn rate is 2% ÷ 0.1% = **20**.

- Over 74 hours, it uses 20 × 74 ÷ 720 ≈ **2.06** budgets.
- That is about 206% of a 30-day budget.
- The month's budget was gone after 36 hours, and the fixed 5% limit never fired.

With the burn-rate rules:

- The 5-minute window goes above 14.4 almost at once.
- The 1-hour window crosses 14.4 after the leak has run for 14.4 ÷ 20 × 60 ≈ 43.2 minutes.

So the first page would have arrived at about 10:03 on Monday, not three days later. [Chapter 5](#sre-burn-rate) tells the story.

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
| Alert on **symptoms** (the SLI), not causes (CPU, restarts) | Causes change; the harm to merchants does not. Put causes on dashboards and in runbooks. |
| Every page links a **runbook** (steps to follow) and a **query** | A page at 03:00 should already answer "where do I look first?" |
| Every page is reviewed weekly: did a human need to act? | If not, change the rule or delete it |
| Do not page for SLOs with very little traffic | A few failures can change the share a lot. Use a minimum request count, test requests, or a longer window. |
| A 3-day window may be longer than one log search alert can look back | Check the current lookback limits. Other choices: a Prometheus rule in `amw-pulsepay`, a summary table, or a scheduled job that writes the burn rate as a metric. |
| Test alerts by causing failures on purpose | If nobody has seen a burn-rate rule fire, you only hope it works. [Chapter 9](#sre-postmortems-chaos) fires them on purpose. |

## The Log Analytics plan chooser

### The three plans

| | **Analytics** | **Basic** | **Auxiliary / Lake** |
|---|---|---|---|
| **Use it for** | Data that drives alerts, dashboards and frequent investigation | Large amounts of data you search during incidents but rarely alert on | Audit, legal and archive data that you query now and then |
| **Alerts** | Yes | Limited; check the current docs before you depend on it | **No. Moving a table here stops its alerts.** |
| **Interactive retention** (time kept for quick queries) | Default 30 days for most tables, more for some; you can change it | 30 days | Long-term, with slower queries; check the current docs |
| **Query** | Full KQL, included in the ingestion price | KQL with some limits, **billed per query** (data scanned) | KQL with more limits, slower, billed per query |
| **Ingestion price** (to send data in) | Highest | Lower | Lowest |
| **Switching** | A table's plan can change **once per week** | Same | Same; the REST API value is `Auxiliary` |
| **Which tables** | All tables | Many Azure tables and all DCR-based custom tables; check the list for yours | DCR-based custom tables; check the current list |

No prices are shown here, because plan prices differ by region and change. Compare them as higher and lower, and use your own bill.

"Auxiliary is the cheapest," Seema says. "Why don't we move everything there?"

"Because no alert can read it," Manoj says. "I moved one table there in month 4, and an alert went silent. Nothing warned me."

"And if we don't like it, we move it back?"

"After a week. So first we look for the alerts, then we move."

Now follow one table from top to bottom. For example, no alert reads `ContainerLogV2`, but people search it during incidents. So it ends at Basic.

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
| `AppRequests`, `AppDependencies`, `AppExceptions` | Analytics | SLI queries, alerts and the leaders' dashboard read these |
| `AppTraces` at Information and above | Analytics | The Collector and a DCR transformation drop debug-level logs before they are stored |
| `ContainerLogV2` | Basic | Searched in incidents, rarely alerted on; check that your alerts do not read it first |
| `AzureActivity` | Analytics | Linking changes to problems in every incident |
| `PayoutBankEvents_CL`, fed by the split DCR | Analytics | The `payouts-bank-ack-missing` alert reads it |
| `PayoutAudit_CL` | Auxiliary / Lake | Kept for audit, on purpose. Moving it there in month 4 silently stopped `payouts-bank-ack-missing`. The split DCR now sends the alert's rows to `PayoutBankEvents_CL`. |
| `Usage` | Analytics | Seema's cost queries |

> **Watch out!** Before you move any table to Auxiliary, search for every alert rule that reads it. The Resource Graph query is [snippet 35](#sre-cheatsheet/h-f-cost-and-ingestion). Moving a table to Auxiliary stops its alerts, and you can only change the plan back after a week.

### A workspace transformation that drops debug logs

A DCR (data collection rule) transformation runs KQL on new data **before** it is stored and billed. This shows the shape only. Check the current docs for which tables support transformations and for the exact DCR schema.

```kusto
// transformKql for AppTraces in the workspace transformation DCR
source
| where SeverityLevel >= 1                       // drop Verbose (0)
| where Message !startswith "Health check"
| extend Properties = bag_remove_keys(Properties, dynamic(["card.token", "email"]))
```

Multi-stage transformations are in preview at the time of writing. Keep a transformation simple: a filter and a choice of columns. Put heavy text processing in the Collector, or do it at query time.

## KQL snippets by task

### Before you paste: the tables and three conventions

In workspace mode, Application Insights writes to these Log Analytics tables. Everything in one request shares the **operation ID**. This is the OpenTelemetry trace ID.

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
| **`AppRoleName` is the service.** OpenTelemetry's `service.name` goes there. `AppVersion` comes from `service.version`. | Set both resource attributes in every service, or half of these queries return empty values |
| **Count with `sum(ItemCount)`, not `count()`.** | When the SDK samples, each stored row stands for `ItemCount` real ones. Use `percentilew(DurationMs, ItemCount, 99)` if you need weighted percentiles. |
| **Always filter by time first.** | `where TimeGenerated > ago(…)` as the first line keeps queries fast and cheap. This matters most on Basic and Auxiliary tables, which charge per query. |

The column names here follow the workspace-based schema. In the Application Insights query view, the classic names (`requests`, `duration`, `cloud_RoleName`, `operation_Id`) also work. Custom attribute keys such as `pulsepay.merchant.id` are PulsePay's own. Check your schema with `getschema` before you depend on a column.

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

Scanning 30 days of request data is heavy work. For dashboards, add it up in advance. Use a metric, or a scheduled job or summary rule that writes hourly counts to a small table (check the current docs for summary rules).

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

You must keep every one of these business events, with no sampling. At about 400,000 payouts per 30 days (about 13,000 a day), that is cheap.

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

Sometimes most of a slow request's time is outside its child spans. Then the time is spent **inside the process**: waiting for a thread, a lock, a connection, or garbage collection (memory clean-up). This is the usual pattern when CPU, memory and database DTUs are all low and the error rate is zero.

Two warnings. Calls that run at the same time make `dependencyMs` too high. Calls placed under internal spans will not match `ParentId`. So use the result as a clue, not as an exact measure. The Tier 3 interview bank works through this in full.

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

> 🔗 **Deep dive:** [Design Patterns Ch 9 · Double retries: the multiplication audit](#dp-resilience/h-double-retries-the-multiplication-audit) explains why retries multiply across layers, and how to limit them. This query is how you find it in the live system.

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

A configuration change that does not change the image will not change `AppVersion`. So PulsePay sends a `DeployCompleted` custom event with the config hash on every rollout. This way, changes to config only also show up.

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

`diffpatterns` finds the groups of values that are much more common in failures than in successes: one card scheme, one pod, one version. It is the fastest way to turn "some checkouts fail" into "card scheme B checkouts on version 4.2 fail".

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

Deploys into AKS through GitOps or a pipeline do not appear in `AzureActivity`. Use this together with snippet 17 and your deploy events.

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

This works when the consumer continues the producer's trace. If it starts a new trace with a span link, join on a message ID or payout ID attribute instead. The names of dependency types differ between SDK versions, so run `AppDependencies | distinct DependencyType` first. [Chapter 3](#sre-async-tracing) explains both shapes.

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

PulsePay keeps 100% of payout traces. So a missing row means a missing payout, not a gap caused by sampling.

**23 · Is context flowing? Worker requests that start their own trace**

```kusto
AppRequests
| where TimeGenerated > ago(1h)
| where AppRoleName == "payout-worker"
| extend isRoot = isempty(ParentId) or ParentId == OperationId
| summarize total = count(), roots = countif(isRoot)
| extend brokenPct = round(100.0 * roots / total, 1)   // near 0 once context flows
```

SDKs store a root span's `ParentId` in different ways, so check one known root first. If you use span links for batches on purpose, expect a high share of roots. Look for the links instead.

**24 · Active and dead-lettered messages over time**

```kusto
AzureMetrics
| where TimeGenerated > ago(6h)
| where ResourceProvider == "MICROSOFT.SERVICEBUS"
| where MetricName in ("ActiveMessages", "DeadletteredMessages")
| summarize value = max(Maximum) by MetricName, bin(TimeGenerated, 5m)
| render timechart
```

This needs a diagnostic setting that sends metrics to `law-pulsepay-prod`. Also, `AzureMetrics` does not keep the value for each queue. For alerts per queue, use the Azure Monitor metric with its entity-name dimension directly. The Messaging track's [backlog monitor with age of oldest message](#messaging-operations/h-3-a-service-bus-backlog-monitor-with-age-of-oldest-message) is the better SLI.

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

The call is `series_decompose_anomalies(Series, Threshold = 1.5, Seasonality = -1 for auto-detect, Trend = 'avg' or 'linefit' or 'none', Test_points = 0, AD_method = 'ctukey' or 'tukey', Seasonality_threshold = 0.6)`. It returns the anomaly flag (+1, −1 or 0), a score and the baseline.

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

A positive slope with a high R-squared (a close fit) means a steady climb. A burn-rate ticket rule finds the same thing with less maths. Use this query for the review afterwards.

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

`make-series` fills empty time bins with 0 by default. For latency, use `default = double(null)` and a `series_fill_*` function. If you do not, every quiet bin looks like a 0 ms miracle. A series holds at most 2^20 values.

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

If your logging library records the message template as a property, group by that instead of the first part of the text. Check the property name your SDK uses.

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

Run it every week. Any dimension with thousands of values will be the next `MerchantId` problem.

**33 · Who queries this table, before you change its plan**

```kusto
LAQueryLogs
| where TimeGenerated > ago(30d)
| where QueryText has "ContainerLogV2"
| summarize queries = count(), lastRun = max(TimeGenerated) by AADEmail, RequestClientApp
| order by queries desc
```

This needs query auditing (recording who runs queries), turned on through a diagnostic setting on the workspace. Check the current column names.

**34 · Telemetry volume per thousand checkouts, Seema's unit metric**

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

Multiply by your own price per GB from the bill. If this number grows faster than traffic, someone has turned up logging.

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

Run it before any plan change. Moving a table to Auxiliary / Lake stops the alerts that read it, and you cannot switch back for a week.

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

If `ContainerLogV2` is on the Basic plan, you pay for this query by the amount of data scanned. Keep the time range short. The [Kubernetes track's pod lifecycle chapter](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees) explains pod lifecycle, probes and OOM (out of memory) kills.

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

This is where the merchant ID belongs: on the span, searched with KQL, not on a metric label. With sampling, `dcount` counts too few merchants when a merchant had only a few failures. Say "at least" in the status update.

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

Vikram's leaders' board has six tiles ([Chapter 7](#sre-kql/h-the-exec-board-six-tiles-one-question)):

- checkout availability over 30 days, and the error budget left (snippet 4);
- payouts on time (snippet 7);
- technical success by card scheme;
- incidents this month by severity;
- changes this week.

A traffic comparison like this one sits behind the tiles, for more detail. Nothing about CPU.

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

You query metrics in `amw-pulsepay` with PromQL in Managed Grafana. Label names depend on how the metrics arrive (OTLP conversion or scraping), so check yours. Here, `job` stands for the service.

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

This is the metric that would have found the outage cause in a minute: requests waiting for a connection to the card acquirer. Check the exact metric name for your .NET version.

**P5 · CPU throttling per pod**

```promql
sum by (pod) (rate(container_cpu_cfs_throttled_periods_total{namespace="payments"}[5m]))
/
sum by (pod) (rate(container_cpu_cfs_periods_total{namespace="payments"}[5m]))
```

High throttling (the CPU limit holding a process back) with low average CPU is a hidden bottleneck. The [Kubernetes track explains why a CPU limit hurts on an idle node](#k8s-pod-lifecycle/h-cfs-throttling-why-a-cpu-limit-hurts-when-the-node-is-idle).

## Incident roles and severity matrix

### Roles

| Role | Does | Does not | PulsePay default |
|---|---|---|---|
| **Incident commander (IC)** | Owns the incident: sets severity, gives out roles, decides, watches the time, announces the next update | Debug. When the IC opens a terminal, nobody is running the incident. | The on-call engineer until someone takes over; then the IC rota (Kiran on payday, or you) |
| **Tech lead** (ops lead) | Leads the technical investigation and the fix; directs the experts; the only route for changes to the live system | Talk to merchants or senior leaders | The senior engineer of the owning team: Amit on payday in month 6 |
| **Communications lead** | Writes and posts status-page updates, and informs support and senior leaders at fixed times | Guess causes in public | Kavya, or her trained deputy |
| **Scribe** | Keeps the timeline: decisions, actions, times, links to queries and graphs | Leave out things that seem unimportant | Often the on-call engineer who opened the incident (Anjali on payday); an AI assistant can write a draft, but a human owns it |
| **Subject-matter experts** | Investigate the part they know, report to the tech lead | Start their own separate chat | The tech lead brings them in, and releases them when done |
| **Executive liaison** | Keeps senior leaders' questions away from the room; brings decisions that need their authority | Join the technical call and ask for updates | Pankaj for SEV1 |

> 🔗 **Deep dive:** Security incidents use the same roles, but the first hour is different: keep the evidence, stop the spread, then tell people. See [Security Ch 9 · Security incident response: the lifecycle](#sec-devsecops/h-security-incident-response-the-lifecycle) and [Template 4: incident severity and response matrix](#sec-devsecops/h-template-4-incident-severity-and-response-matrix).

### Severity matrix

| Severity | PulsePay definition | Examples | Who's called | Status page | Update cadence | Postmortem |
|---|---|---|---|---|---|---|
| **SEV1** | Merchants cannot take money, or money is at risk, across many merchants | Checkout failing above the 14.4 burn rate; double charges; payouts stopped for everyone | IC, tech lead, comms lead, scribe; exec liaison for long SEV1s; Vikram told | **First update within 10 minutes** | Every 30 minutes, even if nothing changed | Required, within 5 working days |
| **SEV2** | A large part of the product works badly | One card scheme failing; p99 burning at 6; payouts late for more than 1% of merchants | IC, tech lead; comms lead if merchants can see it | Within 15 minutes if merchants can see it | Every 60 minutes | Required |
| **SEV3** | Small or limited effect, with a way around it | One merchant's webhook failing; the ticket burn-rate rule firing | Owning team, in working hours | Usually not | As needed | Optional, a short review |
| **SEV4** | No effect on merchants yet | A failing internal tool; a near miss (a problem that almost happened) | Owning team | No | No | Optional; near misses are often the best lessons |

"Is this a SEV1 or a SEV2?" Anjali asks. "I'm not sure."

"Then it's a SEV1," Kiran says. "We can lower it in ten minutes."

Declare a high severity, and lower it later. A SEV1 that turns out to be a SEV2 costs a few people an hour. A SEV2 that was really a SEV1 costs merchants' trust.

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

**Reduce the harm first, find the cause second.** Roll back, fail over, reduce load or turn off a feature flag. Any of these stops the budget loss. For example, roll back the new release now, and read its code tomorrow. Understanding why can wait until merchants can take payments again.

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
| 0–2 | On call | Accept the page. Read the SLI: what is failing, how badly, since when. Snippets 1, 5 and 39. |
| 2–4 | On call | Declare a severity using the table, open the incident channel and page the IC rota for SEV1 or SEV2. |
| 4–6 | IC | Say "I'm the IC". Name the tech lead, comms lead and scribe. Say the goal and how often updates will happen. |
| 6–10 | Comms lead | First status-page post within 10 minutes of declaring a SEV1, even with no cause yet. First post in the leaders' channel. |
| 6–12 | Tech lead | Ask "what changed?": deploys, config, Azure changes, the status pages of the services you depend on. Snippets 17 and 20. |
| 10–15 | IC | Choose the safest available way to reduce the harm: roll back, fail over, turn the feature off. Check the severity again. Say the next update time out loud. |

### On-call health and handover

| Measure | Healthy at PulsePay | Act when |
|---|---|---|
| Pages per on-call week | Under 10, aiming for under 5; about 4 on average since the month-3 clean-up | Ten or more in a week, or above five twice in a row |
| Pages that needed a human | Above 90% | Below 75%: fix or delete the rules |
| Pages outside working hours | Rare, and followed by time off to make up for it | Anyone paged on three nights in one week |
| Toil (repeated manual work) as a share of the SRE team's time | Under half, checked monthly | Above half for two months: stop new work and automate |
| Handover | A written note at every shift change: open incidents, silenced alerts, risky deploys | A handover happens without a note |

> 🔗 **Deep dive:** see [Agentic SDLC Ch 7 · Part 3: the on-call SRE agent](#agentic-deploy-sre/h-part-3-the-on-call-sre-agent).
> It explains how an AI agent can take the first look at a page. It also compares this with Azure SRE Agent.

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
| "Amit pushed a bad config." | "A configuration change reached every pod at once; the push script had no canary stage." | Names the safety check that was missing |
| "Anjali missed the page." | "The real page arrived among about 400 nightly alerts that the team had learnt to ignore." | Names the system that taught people to act this way |
| "Human error." | "The tool let a test value be deployed to production without a check." | "Human error" is where an investigation stops, not a finding |
| "Should have known better." | "The information needed was in a dashboard nobody was watching." | Asks why people did not have the knowledge |
| "We'll be more careful." | "We'll add an SLO-gated canary stage, owned by the platform team, by month 3." | An action someone can test |

## The chaos fault catalogue

Azure Chaos Studio is not being retired. Its newer "Workspaces and Scenarios" experience is now generally available (Learn, November 2026). Classic experiments get critical fixes only.

The Chaos Studio extension for AKS is still in preview, and you should check the current status of the `az chaos` CLI. Fault names and supported targets change. So use this table for the shape only, and check the current fault library.

| Fault | How in Azure | Target at PulsePay | Hypothesis (what you expect) | Stop when |
|---|---|---|---|---|
| **Kill pods** | AKS Chaos Mesh pod fault, service-direct | 30% of `payments-svc` pods | Checkout SLI stays above 99.9%; HPA and PDB keep capacity | 5-minute burn rate above 14.4 |
| **Add network latency** | AKS Chaos Mesh network delay, or agent-based latency on VMs | 600 ms on calls from `checkout-api` to `fraud-svc` | Timeouts and fallbacks keep p99 under 800 ms | p99 above 2 s for 2 minutes |
| **Drop packets** | AKS Chaos Mesh network loss | 10% loss to Azure Managed Redis | Cache misses fall through to the database without errors | Error rate above 1% |
| **Break DNS** | AKS Chaos Mesh DNS fault | Looking up the card acquirer's host name | Saved connections keep working; alerts name the dependency | Any checkout failure above budget |
| **Inject HTTP errors** | AKS Chaos Mesh HTTP fault | 5% of responses from `fraud-svc` | Checkout fails open to the rules engine, as designed | Fraud decisions skipped above an agreed level |
| **CPU or memory pressure** | AKS Chaos Mesh stress, or agent-based pressure | One `checkout-api` node | Saturation shows on the dashboard before the SLI moves | p99 above 800 ms for 5 minutes |
| **Zone down** | Virtual machine scale set shutdown with zones, service-direct | AKS node pool instances in one zone (scale set node pools only; Learn says the Workspaces zone-down approach does not cover pools created by node auto-provisioning) | Services spread across zones keep the SLO; nothing depends on only one zone | Availability below 99.5% for 5 minutes |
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
| Start in a test environment with traffic like production | You learn the tools without using the real budget |
| Move to production only with budget left and stop conditions connected | A chaos test uses error budget on purpose; PulsePay allows at most 10% of the monthly budget |
| Tell support and the comms lead before a production GameDay | A real incident during a GameDay must not be mistaken for the test |
| Fire your alerts on purpose | If the burn-rate page did not fire during a planned failure, it will not fire during a real one |
| One fault at a time, until the team is experienced | Several faults together are for experienced teams with good observability |

> 🔗 **Deep dive:** these faults test the resilience patterns. To see how to build them, read [Design Patterns Ch 9 · Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio).
> Also read [System Design Ch 11 · DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days).

## Rules of thumb

**Signals and cardinality**

1. Measure what merchants feel first. CPU is a clue, not the main number.
2. People forget saturation, one of the golden signals. Graph the waiting, not only the working.
3. A metric is for alerts and trends. A trace shows "where". A log shows "what exactly". A profile shows "which function".
4. Series count is all the label value counts multiplied together. Do the maths before you add a label.
5. IDs belong on spans and in logs, never on metric labels.
6. Use route templates, not raw URLs, as span names and labels.
7. Use structured logs with the trace ID attached, or do not bother logging.
8. Profiles are in Alpha. Try them, but do not build important alerts on them yet.

**OpenTelemetry and sampling**

9. One API everywhere: OpenTelemetry. Distros are a way of packaging it, not a different standard.
10. New .NET, Node.js and Python services start on the Microsoft OpenTelemetry Distro. Java uses the Azure Monitor Distro. Existing distro users need to do nothing.
11. Never mix the Application Insights .NET SDK 3.x with a distro in one service.
12. Set `service.name` and `service.version` on every service, or your queries cannot tell services apart.
13. Put a Collector between your services and your back end. It is where you hide private data, filter, sample and change vendors.
14. `memory_limiter` first, `batch` last.
15. 100% sampling is a choice about money, not a default. Tail-sample the busy paths; keep every error and every slow trace.
16. Tail sampling needs every span of a trace at one sampler copy: route by trace ID.
17. Never calculate an SLI from tail-sampled traces.
18. Context must cross every queue. A trace that stops at Service Bus tells only half of the story, twice.

**SLOs and alerting**

19. An SLI is good events divided by valid events. Decide what "valid" leaves out before you argue about the target.
20. 99.9% over 30 days is 43.2 minutes. Know the table from memory.
21. Start the SLO where you are now, then raise it. People ignore a target that is missed from day one.
22. The SLO is stricter than the SLA, always.
23. Each extra nine divides the budget by ten. If you cannot detect and roll back within the budget, the target is not real.
24. Use percentiles, not averages. An average of 120 ms can hide a p99 of 4 seconds.
25. Error budgets settle release arguments. While budget is left, release. When it is used up, fix.
26. Page on burn rate, not fixed limits: 14.4 over 1 hour and 5 minutes, 6 over 6 hours and 30 minutes. Open a ticket on 1 over 3 days and 6 hours.
27. Every page has a runbook link, a query and an owner. Fix or delete every page that did not need a human.
28. If a page has not fired in a test, you do not know that it works.

**Azure Monitor and cost**

29. Analytics for what alerts read, Basic for what people search, Auxiliary / Lake for what auditors need. Throw away the rest.
30. Moving a table to Auxiliary stops its alerts. Search for the rules first.
31. A table's plan can change once a week. Plan the change; do not experiment.
32. Drop debug logs before ingestion, in the Collector or a DCR transformation. If you filter at query time, you still pay for the data.
33. Track monitoring cost per thousand transactions. It should grow with traffic, not because people add more logs.
34. Managed Prometheus keeps metrics for 18 months. Use it for trends instead of keeping logs that long.
35. New Managed Grafana instances go on the Standard tier; Essential is deprecated (being removed).

**KQL**

36. Time filter first, always.
37. `sum(ItemCount)`, not `count()`, when sampling is on.
38. Join everything on `OperationId`.
39. `make-series` puts 0 in empty bins by default. For latency, use `double(null)` and fill the gaps.
40. Use `diffpatterns` before guessing: let the data tell you what the failures have in common.

**Incidents, postmortems and chaos**

41. The IC does not debug.
42. Reduce the harm first, find the cause second.
43. First status-page update within 10 minutes for SEV1, then every 30 minutes, even with no news.
44. Declare high, lower later.
45. Write contributing factors, not a root cause, and never a name.
46. Every action item has a type, an owner, a ticket and a due date, or it is only a wish. PulsePay's targets for closing them: P0 95% within 14 days, P1 90% within 30 days, P2 75% within 90 days.
47. Track toil. If more than half of on-call work is interruptions, the system needs engineering, not more heroes.
48. A chaos test without a hypothesis and a stop condition is only an outage that you scheduled.
49. Start chaos small, in a test environment. Use production budget on purpose: at most 10% of a service's monthly budget, and none when half of it is used.
50. AI assistants such as Azure SRE Agent can investigate and write drafts. A human still commands, decides and signs the postmortem.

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
