---
title: Interview bank · Tier 3, multi-region observability, chaos and live outage forensics
track: Observability and SRE
date: 2026-12-02
summary: Eighteen principal-level SRE scenarios (Q39 to Q56) on multi-region workspace topology, cross-region trace stitching, monitoring the monitoring, data residency, chaos programmes, failover drills, dependency SLOs, resilience scorecards, five live outage forensics rounds including the hidden p99 bottleneck, and building an SRE function, each answered with PulsePay diagrams, KQL, red flags and hard follow-ups.
---

## In short

[Tier 1](#sre-interview-tier1) checked that you know what a span, an SLI and a `summarize` are. [Tier 2](#sre-interview-tier2) checked that you can pick a sampling strategy, write a burn-rate alert and run an incident. Tier 3 checks something harder: **can you be trusted with the reliability of a whole platform**, across regions, teams and budgets, and can you stay calm and fast when the dashboards are lying to you?

These 18 questions (Q39 to Q56) are the ones a principal SRE, a staff observability engineer or an SRE manager gets in a final round. Some are design questions. Some are live forensics, where the interviewer plays the system and feeds you symptoms. Some are about people and money. There's rarely one right answer, but there are clearly better and worse ones, and the difference is almost always **judgement**: what you look at first, what you choose not to build, and how you'd know you were wrong.

Every answer uses **PulsePay**, the UK and EU payments platform from this track: about 40 microservices on AKS and Azure Container Apps, Service Bus and Event Hubs, Azure SQL, Cosmos DB and Azure Managed Redis, a checkout SLO of 99.9% availability per 30 days with p99 under 800 ms, and a year of incidents behind it, from the week-1 blackout to the month-8 postmortem rewrite.

The questions are grouped into four parts:

- **Part A**, multi-region observability (Q39 to Q42)
- **Part B**, chaos and resilience (Q43 to Q46)
- **Part C**, live outage forensics (Q47 to Q51)
- **Part D**, organisation and practice (Q52 to Q56)

For this page, assume PulsePay has grown: UK merchants are served from **UK South** (with **UK West** for disaster recovery), and EU merchants from **West Europe** (with **North Europe** for disaster recovery). Card authorisation is still centralised in UK South. The production Log Analytics workspace `law-pulsepay-prod` lives in UK South.

## How principal-level SRE answers differ

A senior SRE knows how to build the dashboard, write the alert and run the query. A principal knows **which signals matter for this business, what they cost, how they fail, and who has to change their behaviour for any of it to work**. Sharad Gharpure, PulsePay's CTO, interviews every principal hire himself, and puts it like this:

> **Sharad:** "I don't need someone who can recite the burn-rate table. I need someone who can tell me, in the first five minutes of a bad night, where to look, and who can tell the board next morning why it won't happen again."

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Signals** | Adds more dashboards | Starts from the user journey and the SLO, and removes signals nobody acts on |
| **Forensics** | Checks CPU, memory and errors | Knows that "everything is green" is a clue, decomposes latency into where time went, and reaches the answer in minutes |
| **Scale** | Designs for one region | Designs telemetry that survives a region loss and respects data residency |
| **Cost** | "Turn on everything, we'll tune later" | Prices every signal, picks sampling and table plans on purpose, and knows the bill's top five lines |
| **Failure** | Prevents failure | Assumes failure, including failure of the observability pipeline itself, and tests recovery with chaos |
| **People** | Fixes it alone | Designs on-call, postmortems and incentives so the whole organisation gets more reliable |
| **Trade-offs** | "Reliability first" | Negotiates reliability against velocity with error budgets, in the language of product and finance |
| **Tools** | Names products | Says what a tool can't do, what is preview or unconfirmed, and what they'd check before relying on it |

### The answer shape that works

```mermaid
flowchart TB
  A["1 · Clarify<br/>users, SLOs, regions, constraints"] --> B["2 · Name the failure modes<br/>what breaks, how often, how badly"]
  B --> C["3 · Options<br/>with cost and trade-offs at PulsePay's scale"]
  C --> D["4 · Recommend<br/>pick one, say why, say what's deferred"]
  D --> E["5 · Observe the design itself<br/>how you'd know it's working or failing"]
  E --> F["6 · Prove it<br/>chaos, drills, game days"]
  F --> G["7 · People and process<br/>owners, on-call, budgets"]
```

> **Aha!** Step 5 is the one that separates principals from seniors in observability interviews. Every design you propose (a Collector tier, a workspace topology, an alerting pipeline) is itself a system that can fail silently. Saying how you'd notice that failure, before the interviewer asks, is a strong signal.

### How these answers are scored

Interviewers at this level usually look for four things:

1. **Speed to signal:** in forensics questions, do you go to latency decomposition, saturation and recent changes in the first two minutes, or do you wander through dashboards?
2. **Depth on demand:** when pushed, can you write the KQL, name the Collector processor, or explain why a lock wait doesn't show up as DTU?
3. **Cost and risk awareness:** do you price telemetry, chaos and redundancy, and say what you'd deliberately not do?
4. **Organisational leverage:** do your answers change how teams behave, or only how one dashboard looks?

Each question below has a **Short answer**, a **Full answer** with PulsePay diagrams, **What great candidates add**, **Red flags**, and two or three **Interviewer follow-up** questions with answers. KQL runs against the workspace-based Application Insights tables (`AppRequests`, `AppDependencies`, `AppTraces`, `AppExceptions`) in Log Analytics.

---

## Part A · Multi-region observability

### Q39. PulsePay is launching an EU stack in West Europe. Today all telemetry goes to one workspace in UK South. Design the observability topology for two regions, two DR regions and two data-residency zones.

**Short answer:** Separate the **data plane** from the **view**. Keep raw telemetry (logs, traces, Prometheus metrics) in the residency zone where it's produced: one Log Analytics workspace and one Azure Monitor workspace per zone, with workspace-based Application Insights per zone and environment. Build the single pane of glass on top with cross-workspace queries, one Grafana instance with a data source per workspace, and a small set of **aggregated, non-personal** SLO metrics that may flow centrally. Evaluate alerts close to the data, in each zone. Then design for region loss: the telemetry for UK South must not depend only on UK South.

**Full answer:**

Start with the constraints, in order of how hard they are:

1. **Residency.** EU merchant and shopper data should stay in the EU unless the data protection officer agrees otherwise. Telemetry contains more personal data than people expect: IP addresses, email addresses in URLs, merchant names in log messages.
2. **Survivability.** The point of a DR region is that UK South can be lost. If every alert, dashboard and log lives only in UK South, losing UK South blinds you at the moment you most need to see.
3. **Operability.** On-call engineers need one place to start, not six portals.
4. **Cost.** Duplicating everything everywhere doubles the bill. [Chapter 6](#sre-azure-monitor) covers table plans and DCR filtering; this design must not undo that work.

The options:

| Option | Residency | Survives region loss | One pane of glass | Cost |
|---|---|---|---|---|
| **One central workspace** (today) | Fails for EU data | No | Yes | Lowest |
| **One workspace per region** (four) | Yes | Partly; the DR region's workspace is cold until failover | Needs cross-workspace queries | Medium |
| **One workspace per residency zone**, in the primary region of each zone, plus a resilience plan | Yes | With replication or dual-homing of critical signals | Cross-workspace queries, Grafana | Medium |
| **Full dual-write of everything** to two regions per zone | Yes | Yes | Yes | Roughly double ingestion |

The recommendation is the third option, with targeted dual-homing:

```mermaid
flowchart TB
  subgraph uk["UK residency zone"]
    UKS["UK South workloads<br/>AKS and Container Apps"] --> GUK["OTel Collector gateway<br/>UK South"]
    UKW["UK West DR workloads"] --> GUK2["OTel Collector gateway<br/>UK West"]
    GUK --> LUK["Log Analytics<br/>law-pulsepay-prod"]
    GUK2 --> LUK
    GUK --> AUK["Azure Monitor workspace<br/>amw-pulsepay"]
  end
  subgraph eu["EU residency zone"]
    WEU["West Europe workloads"] --> GEU["OTel Collector gateway<br/>West Europe"]
    NEU["North Europe DR workloads"] --> GEU2["OTel Collector gateway<br/>North Europe"]
    GEU --> LEU["Log Analytics<br/>law-pulsepay-eu-prod"]
    GEU2 --> LEU
    GEU --> AEU["Azure Monitor workspace<br/>amw-pulsepay-eu"]
  end
  LUK --> GRAF["Azure Managed Grafana<br/>amg-pulsepay"]
  LEU --> GRAF
  AUK --> GRAF
  AEU --> GRAF
```

Key design decisions:

- **Collector gateways per region.** Every region has its own OTel Collector gateway tier, so a region's workloads never depend on another region's Collector. Each gateway exports to its zone's workspace. The DR region's gateway runs warm, at low scale, so it's ready when traffic moves.
- **Application Insights per zone and environment**, workspace-based (classic resources are retired), so `checkout-api` in the UK and `checkout-api` in the EU are separate components with `cloud.region` set as a resource attribute. Use the same `service.name` in both, so queries and dashboards are identical.
- **Cross-workspace views.** On-call starts in Grafana (`amg-pulsepay`, Standard tier; Essential is deprecated) with one data source per workspace, or in a workbook that unions both workspaces:

```kusto
union
  (workspace("law-pulsepay-prod").AppRequests | extend Zone = "UK"),
  (workspace("law-pulsepay-eu-prod").AppRequests | extend Zone = "EU")
| where TimeGenerated > ago(15m) and AppRoleName == "checkout-api"
| summarize
    Requests = sum(ItemCount),
    SuccessPct = round(100.0 * sumif(ItemCount, Success) / sum(ItemCount), 3),
    P99 = percentile(DurationMs, 99)
    by Zone, bin(TimeGenerated, 1m)
```

  Cross-workspace queries return results to the person querying; they don't copy data between workspaces. Whether showing EU data to a UK-based engineer is acceptable is a question for the DPO, not for Azure. Usually it is, for operational purposes, with access controls and audit, but ask.

- **Alerts evaluated per zone.** Burn-rate alerts for EU checkout query the EU workspace; UK alerts query the UK workspace. A cross-zone alert only for global SLOs, built on aggregated metrics.
- **Survivability.** For the UK zone, PulsePay protects three things against the loss of UK South: (1) **alerting on user-facing SLIs**, from synthetic probes that run outside Azure's UK South region and from Front Door metrics, which are global; (2) **the ability to see UK West's telemetry**, because UK West's gateway writes to a workspace that's still reachable; and (3) **recent logs** for the incident. Log Analytics has a workspace replication feature for this purpose; check the current docs for its status, which tables and regions it supports, and how failover of ingestion and queries works. Where it doesn't fit, dual-home only the critical, small signals (SLO metrics, error logs) to a secondary workspace in the DR region.

> **Watch out!** The classic mistake is to build a beautiful DR plan for the application and forget that the Collector gateway, the workspace, Grafana and the alert rules all live in the primary region. Your first region drill should include the question: "what can we still see?"

**What great candidates add:**
- They name the **residency boundary** as the unit, not the region, and explain why the DR region inside a zone can write to the zone's workspace.
- They keep **alert evaluation close to the data** and explain that cross-workspace alert queries are slower, costlier and create a cross-zone dependency.
- They mention that managed Prometheus stores data in the Azure Monitor workspace's region, so the EU needs its own, and that Grafana can query several.
- They budget: per-zone workspaces add a small fixed overhead, and dual-homing only SLO metrics and error logs adds perhaps a few percent of ingestion (illustrative), not 100%.

**Red flags:**
- "One central workspace, it's simpler." It is, until the DPO or the regulator asks.
- "One workspace per microservice." That's 80 workspaces, impossible cross-service queries and a governance nightmare.
- No answer for "UK South is down; what can you see?"

**Interviewer follow-up:** *Why not just send everything from both zones to one workspace in the EU? The EU is stricter, so UK data there is fine.*

**Answer:** Legally it might be acceptable for UK data to be stored in the EU (the UK has an adequacy arrangement with the EU and vice versa, but check with the DPO; adequacy decisions can change). Technically, it puts UK operations at the mercy of one EU region, adds cross-region latency and egress for every UK span, and it means a West Europe outage blinds both zones at once. Residency is one reason to separate; failure isolation is the other. I'd keep the zones separate and federate the view.

**Interviewer follow-up:** *How do you stop the two zones' dashboards and alerts drifting apart?*

**Answer:** Everything is code. Dashboards are Grafana JSON in Git, alert rules are Bicep with the workspace as a parameter, and the same module deploys to both zones. CI renders both and diffs them; any difference that isn't a parameter (workspace, region, thresholds scaled to traffic) fails the build. I also run a weekly query that lists alert rules by name in both zones and flags any rule that exists in only one.

---

### Q40. An EU shopper's checkout crosses Front Door, `checkout-api` in West Europe, `payments-svc` in UK South and then a payout through Service Bus. The trace arrives in two workspaces and is broken in the middle. How do you stitch cross-region traces?

**Short answer:** Make sure one **trace ID** survives every hop (W3C `traceparent` over HTTP, the message's application properties over Service Bus, span links where a message fans out), make sure the **sampling decision** is consistent across regions (parent-based sampling everywhere, so a downstream region honours the upstream decision), and **query by trace ID across workspaces**. The breakage in the middle is usually one of three things: a hop that doesn't propagate context, a region that samples independently, or a tail-sampling tier that only saw half the trace.

**Full answer:**

Here's the path, with where context can be lost:

```mermaid
sequenceDiagram
  autonumber
  participant Shop as Shopper browser
  participant AFD as Azure Front Door
  participant CO as checkout-api West Europe
  participant PAY as payments-svc UK South
  participant SB as Service Bus payouts
  participant PW as payout-worker UK South
  Shop->>AFD: POST /checkout
  AFD->>CO: Forwards request, traceparent passed through if present
  Note over CO: Root span starts here if the browser sent none
  CO->>PAY: HTTP with traceparent 00-trace-A-span-1-01
  PAY->>SB: Send message, Diagnostic-Id and traceparent in application properties
  Note over PAY,SB: Context lost here if the SDK version does not propagate
  SB->>PW: Receive, later
  PW->>PW: New span, parent or link to trace-A
```

Each region's telemetry goes to its own zone's workspace, so the spans for one checkout live in `law-pulsepay-eu-prod` (the `checkout-api` spans) and `law-pulsepay-prod` (the `payments-svc` and `payout-worker` spans). That's correct by design. "Stitching" is a query problem, as long as the IDs match:

```kusto
let trace = "4bf92f3577b34da6a3ce929d0e0e4736";
union
  (workspace("law-pulsepay-eu-prod").AppRequests | extend Kind = "request"),
  (workspace("law-pulsepay-eu-prod").AppDependencies | extend Kind = "dependency"),
  (workspace("law-pulsepay-prod").AppRequests | extend Kind = "request"),
  (workspace("law-pulsepay-prod").AppDependencies | extend Kind = "dependency")
| where OperationId == trace
| project TimeGenerated, Kind, AppRoleName, Name, Id, ParentId, DurationMs, Success,
          Region = tostring(Properties["cloud.region"])
| order by TimeGenerated asc
```

The Application Insights end-to-end transaction view can also show telemetry from several Application Insights resources if you have read access to all of them; check the current docs for how it discovers cross-resource items.

When the trace is broken, find out which kind of break it is:

1. **Propagation break.** A hop starts a new trace ID. Signature: the downstream spans exist, with a different `OperationId`, and their root has no parent. Common causes: a client library that isn't instrumented, an SDK version that doesn't write context into Service Bus application properties, or a proxy that strips headers. Front Door passes request headers through, but check any custom rules or an API gateway in the path. Async context through queues is covered in [Chapter 3](#sre-async-tracing).
2. **Sampling break.** The IDs match, but one region's spans are missing. Signature: `checkout-api` spans exist for 5% of traces; `payments-svc` spans exist for a different 5%. Cause: each region uses its own **ratio** sampler without respecting the parent's decision, or uses different ratios. Fix: **parent-based** samplers everywhere, so only the root decides, and the decision travels in the `traceparent` flags.
3. **Tail-sampling break.** Both regions run tail sampling in their own Collector gateways. The EU gateway sees the `checkout-api` half of a trace, the UK gateway sees the `payments-svc` half, and each decides independently. A trace that's slow because of `payments-svc` is kept in the UK and dropped in the EU.

```mermaid
flowchart LR
  subgraph euz["EU gateway, tail sampling"]
    E1["Sees checkout-api spans<br/>fast, no error"] --> E2["Decision: drop"]
  end
  subgraph ukz["UK gateway, tail sampling"]
    U1["Sees payments-svc spans<br/>slow, 2.1 s"] --> U2["Decision: keep"]
  end
  E2 --> R["Result: half a trace<br/>root missing"]
  U2 --> R
```

Tail sampling needs all spans of a trace in one place. Inside a region, you get that with a load-balancing exporter that routes by trace ID to the same tail-sampling Collector. **Across regions, you can't**, without shipping every span cross-region before deciding, which defeats residency and costs a fortune.

PulsePay's answer is a hybrid:

- **Head sampling at the root**, parent-based everywhere, at 10% for checkout. That gives complete, consistent traces for a known fraction.
- **Tail sampling within each region** to keep *additional* local spans for errors and slow requests, accepting that these may be partial traces. Mark them with an attribute (`sampling.reason = "tail-local"`) so nobody expects a complete trace.
- **Propagate a "keep" hint downstream** for interesting requests: when `checkout-api` sees a risky pattern (for example, a retry), it can set the sampled flag before calling downstream, so the whole remaining path is kept. This is head sampling with a smarter root, and it works across regions.

**What great candidates add:**
- They separate **ID continuity** (propagation) from **data completeness** (sampling), and diagnose which one broke before fixing anything.
- They know tail sampling is per-Collector and explain the load-balancing exporter for intra-region consistency.
- They put `cloud.region` and `deployment.environment` on the **resource**, not on each span, to keep cost down and queries simple.
- They mention **span links** for fan-out and batch processing, where one message's processing relates to many traces.

**Red flags:**
- "Send all spans to one central Collector to do tail sampling." Residency, cost, latency and a single point of failure in one sentence.
- "Raise sampling to 100% so we stop losing traces." That's the week-3 bill.
- Not knowing that a different trace ID downstream means propagation, not sampling.

**Interviewer follow-up:** *The Service Bus hop shows the payout-worker span with a different trace ID roughly half the time. What's going on?*

**Answer:** "Half the time" suggests two populations of senders or receivers. Likely candidates: two versions of the sending code (an old `payments-svc` replica set still running, or two code paths, one using an older Service Bus SDK that writes only `Diagnostic-Id`), or two kinds of receivers (a processor that extracts context and a batch receiver that doesn't). I'd split by `AppRoleInstance` and by SDK version, which the resource attributes carry, and compare. For batch receive, the correct model is a span link per message rather than a parent, so a "different trace ID with a link" may be correct behaviour, and the query should follow links.

**Interviewer follow-up:** *Your EU DPO says trace IDs crossing into the UK workspace is a personal data transfer. Is it?*

**Answer:** A random 128-bit trace ID on its own isn't personal data. It becomes linkable to a person if the same trace's spans contain personal data in either zone. The design keeps personal data out of span attributes (Q42), so the UK spans contain only a trace ID, service names, durations and status. I'd document that analysis for the DPO rather than assert it, and I'd check whether any UK span carries attributes copied from the EU request, such as an email address in a URL. That's the real risk.

---

### Q41. How do you know your observability pipeline is working? Design the monitoring for the monitoring.

**Short answer:** Treat the telemetry pipeline as a production service with its own SLOs: **freshness** (how old is the newest data), **completeness** (how much of what was emitted arrived) and **alert-path liveness** (would a page actually reach a human). Measure each with **independent** signals: Collector self-metrics, ingestion latency from `ingestion_time()`, a **synthetic canary trace** whose arrival you check, and a **dead man's switch**, an always-firing heartbeat alert watched by something outside the pipeline.

**Full answer:**

The observability pipeline is the one system whose failure looks like success. A broken exporter produces no errors on your dashboards; it produces **no data**, and "no errors" and "no data" look the same on a success-rate panel that divides zero by zero. PulsePay learnt this in week 1, when a timed-out Grafana panel was read as "no problems".

Where things fail, and what catches each:

```mermaid
flowchart LR
  APP["Service SDKs"] --> AG["Node agents<br/>Collector daemonset"]
  AG --> GW["Collector gateway"]
  GW --> ING["Azure Monitor<br/>ingestion"]
  ING --> LA["Log Analytics<br/>law-pulsepay-prod"]
  LA --> AL["Alert rules"]
  AL --> AGR["Action groups"]
  AGR --> PAGE["Pager and Teams"]
  CAN["Synthetic canary<br/>every minute"] -.-> APP
  HB["External heartbeat<br/>monitor"] -.-> PAGE
```

| Failure | Example | Detector |
|---|---|---|
| SDK not exporting | Wrong connection string after a deploy | Per-service "spans received" rate; alert when a service that normally sends goes to zero |
| Collector dropping data | Memory limiter refusing, exporter queue full | Collector self-metrics: refused, dropped and failed-to-send counters, queue size |
| Ingestion delay | Platform ingestion latency | `ingestion_time() - TimeGenerated` percentiles |
| Ingestion stopped by policy | Daily cap reached; a table moved to Auxiliary / Lake (its alerts stop) | `_LogOperation` and the `Operation` table; a weekly audit of table plans against alert rules |
| Alert rule broken | Query error after a schema change; rule disabled | Alert rule health in the activity log; a test alert fired weekly |
| Notification path broken | Action group webhook expired; on-call phone number wrong | Dead man's switch and a weekly test page |

**Freshness**, by table, for the last hour:

```kusto
union withsource = Table AppRequests, AppDependencies, AppTraces, AppExceptions
| where TimeGenerated > ago(1h)
| extend LagSec = datetime_diff("second", ingestion_time(), TimeGenerated)
| summarize P50 = percentile(LagSec, 50), P95 = percentile(LagSec, 95), P99 = percentile(LagSec, 99) by Table
```

**Completeness** with a synthetic canary. Once a minute, a small job sends a known request through `checkout-api` in a test merchant account, with a known `canary.id` attribute. A second query checks that the full trace (every expected service) arrived within 5 minutes:

```kusto
let expected = dynamic(["checkout-api", "fraud-svc", "payments-svc"]);
AppRequests
| where TimeGenerated between (ago(20m) .. ago(5m))
| where tostring(Properties["canary.id"]) startswith "canary-"
| summarize Services = make_set(AppRoleName) by OperationId
| extend Missing = set_difference(expected, Services)
| summarize Canaries = count(), Incomplete = countif(array_length(Missing) > 0)
| extend CompletenessPct = round(100.0 * (Canaries - Incomplete) / Canaries, 1)
```

Remember the canary only reaches services if the canary request passes through them, and its traces must be exempt from sampling (a tail-sampling policy on `canary.id`, like the experiment tagging in [Chapter 9](#sre-postmortems-chaos)).

**Alert-path liveness** with a dead man's switch:

```mermaid
sequenceDiagram
  autonumber
  participant AR as Watchdog alert rule
  participant AG as Action group
  participant EXT as External heartbeat service
  participant OC as On-call engineer
  loop Every 5 minutes
    AR->>AG: Fires, always true
    AG->>EXT: Webhook heartbeat
  end
  Note over EXT: No heartbeat for 15 minutes
  EXT->>OC: Page through a separate channel
```

The watchdog rule's query always returns a row (for example, a count of `Heartbeat` or `AppRequests` records greater than zero). If the workspace, the alert engine, the action group or the webhook breaks, heartbeats stop, and an **independent** service (a different vendor, or at least a different region and subscription) pages someone. The same pattern exists in Prometheus as an always-firing "Watchdog" alert routed to an external dead man's switch.

Collector self-monitoring: the Collector exposes its own metrics (accepted, refused and dropped items per receiver and processor, exporter send failures and queue size). Metric names have changed across Collector versions, so check the names your version emits before you write alerts. Ninad scrapes them into `amw-pulsepay` and alerts on (a) any sustained refused or dropped items, and (b) exporter queue above 80% of capacity for 5 minutes.

**What great candidates add:**
- They make the pipeline's SLOs explicit: for example, 99% of spans queryable within 3 minutes, 99.9% of emitted spans that pass sampling arrive.
- They insist the dead man's switch lives in a **different failure domain**.
- They remember the Auxiliary / Lake trap: moving a table to that plan stops its alerts, so an audit must compare alert rules with table plans.
- They distinguish "no data" from "zero errors" in every SLI query, returning null (and alerting) when the request count is zero.

**Red flags:**
- Monitoring the Collector with the Collector, and nothing else.
- No test of the paging path since it was set up.
- "Azure Monitor is a managed service, it doesn't fail." Managed services have incidents too, and your configuration of them certainly does.

**Interviewer follow-up:** *Your canary completeness drops to 80% but customer-facing SLIs look normal. What do you do?*

**Answer:** Treat it as a degraded observability incident, not a customer incident. First check which service is missing from the incomplete canaries: if it's always the same one, it's that service's export path (connection string, SDK, node agent). If it's random, it's the Collector or ingestion (refused items, queue full, ingestion lag). The customer SLIs "looking normal" may be wrong in the same way, so I'd cross-check them against an independent source, such as Front Door metrics or the card processor's success counts. I'd also tell the on-call engineer that alerts may be unreliable until it's fixed.

**Interviewer follow-up:** *What's the cost of all this meta-monitoring?*

**Answer:** Small. One canary per minute per journey is a few thousand traces a day. The watchdog is one alert rule. Collector self-metrics are a few hundred series. Compared with the cost of one undetected blind spot during an incident, it's negligible. The real cost is attention: these alerts must route to the platform team, not to the general on-call rotation, or they become noise.

---

### Q42. EU and UK regulators, and your own DPO, care about personal data in telemetry. Design for data residency and privacy in PulsePay's observability.

**Short answer:** The cheapest personal data to protect is the data you never collect. **Allowlist** what goes into telemetry, at the SDK; scrub and hash at the **Collector**; use **DCR transformations** as a last line of defence; keep raw telemetry in the residency zone; let only aggregated, non-personal metrics leave it; control access by table and resource; and set retention to the minimum you need. Erasure requests against logs are painful, so design so you rarely need them.

**Full answer:**

Personal data gets into telemetry in boring ways: a URL with an email address in the query string, an exception message that includes a cardholder name, a log line that dumps a request body, a `user.id` attribute that's actually an email, a client IP address. Payments adds card data rules on top: full card numbers must never appear in logs at all.

PulsePay layers its controls from source to storage:

```mermaid
flowchart LR
  subgraph app["1 · In the service"]
    A1["Attribute allowlist<br/>no bodies, no query strings"]
    A2["Pseudonymous IDs<br/>merchant and shopper"]
  end
  subgraph col["2 · Collector gateway in the zone"]
    C1["Redaction and transform<br/>drop or hash attributes"]
    C2["Card number pattern<br/>mask as a backstop"]
  end
  subgraph dcr["3 · Ingestion"]
    D1["DCR transformation<br/>project-away, mask"]
  end
  subgraph store["4 · Storage in the zone"]
    S1["Workspace in zone<br/>RBAC per table"]
    S2["Retention by table<br/>short for verbose logs"]
  end
  app --> col
  col --> dcr
  dcr --> store
```

**1. In the service.** OpenTelemetry HTTP instrumentation can capture the full URL; configure it to drop or redact query strings, and never record request or response bodies by default. Use pseudonymous identifiers (a merchant ID, an opaque shopper token) instead of emails. Make the allowlist a shared library so 40 services don't each invent one.

**2. At the Collector.** A backstop for the mistakes that will still happen:

```yaml
processors:
  attributes/strip-pii:
    actions:
      - key: enduser.id
        action: hash
      - key: client.address
        action: delete
      - key: http.request.header.authorization
        action: delete
  transform/redact:
    error_mode: ignore
    trace_statements:
      - context: span
        statements:
          # Drop query strings from full URLs.
          - replace_pattern(attributes["url.full"], "\\?.*$", "")
    log_statements:
      - context: log
        statements:
          # Mask anything that looks like a 13 to 19 digit card number.
          - replace_pattern(body, "\\b\\d{13,19}\\b", "****")
```

The redaction processor in the Collector contrib distribution is another option for allowlisting attributes. Check the current docs for processor names and OTTL functions in your Collector version.

**3. At ingestion.** A DCR transformation is the last chance before data is stored. It's a KQL statement applied to each incoming record:

```kusto
source
| extend Message = replace_regex(Message, @"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", "[email]")
| project-away ClientIP
```

DCR transformations support a subset of KQL, and multi-stage transformations are in preview; check the docs for which tables and operators are supported.

**4. In storage.** Workspaces per residency zone (Q39). Access by role: most engineers get resource-context access to their services' data; only a small group can query the raw `AppTraces` table where log bodies live. Retention by table: verbose logs short, SLO metrics long.

**Erasure requests.** Log Analytics has a purge API for removing data about a subject, but it's slow, heavy and meant for exceptional cases; check the current docs for its limits. If your design depends on purging telemetry routinely, the design has failed. Pseudonymous IDs help: the mapping from token to person lives in the application's database, where erasure is normal, and the telemetry becomes non-identifying once the mapping is gone.

The broader system design for residency and sovereignty is in the System Design track's [data residency and sovereignty section](#sd-multi-region/h-data-residency-and-sovereignty).

**What great candidates add:**
- They say **"collect less"** before "scrub more", and know the order of defences: SDK, Collector, DCR.
- They treat card data as a separate, stricter class: card numbers must never be logged at all, so masking is a backstop, not a strategy.
- They mention that **exceptions** and **log bodies** are the biggest leak, not span attributes.
- They mention cost as a bonus: dropping bodies and query strings also shrinks ingestion.

**Red flags:**
- "We'll purge personal data when someone asks." At scale, that's not workable.
- "Encrypt the workspace and it's fine." Encryption at rest doesn't stop engineers reading names in logs.
- Relying only on DCR transformations. By then the data has crossed the network and may already be in other sinks.

**Interviewer follow-up:** *An engineer needs a merchant's raw logs to debug a production issue, and the merchant is in the EU. The engineer is in the UK. What's the process?*

**Answer:** If the merchant's support case authorises investigation, the engineer requests time-limited access to the EU workspace through privileged access management, with the case number as justification. Access is to that workspace's data through the query interface, so the data stays stored in the EU. Queries are audited. If the investigation needs data exported, that's a separate, approved step. Most of the time, the pseudonymous, scrubbed telemetry is enough, and nobody needs raw access.

**Interviewer follow-up:** *How do you stop a new service from logging card numbers?*

**Answer:** Four layers. A shared logging library with typed fields, so a card number has nowhere natural to go. A static analysis rule and a unit test helper that fails when a test's log output matches a card pattern. The Collector's masking backstop. And a scheduled KQL query in each workspace that searches recent logs for card-number patterns that pass a Luhn check and pages security if it finds one. The last one is detection, not prevention, but it turns a silent leak into an incident with an owner.

---

## Part B · Chaos and resilience

### Q43. PulsePay has run one GameDay. Design a chaos engineering programme for 40 services, from here to continuous experiments in production.

**Short answer:** Grow it in stages, each one earning the trust for the next: GameDays in staging, then GameDays in production with tiny blast radius, then scheduled automated experiments as regression tests, then continuous experiments gated by error budgets. Feed the experiment backlog from **postmortems, the dependency map and resilience claims nobody has tested**. Put safety in the platform (target allowlists, least-privilege identities, automatic abort, error-budget gates), measure the programme by **weaknesses found and fixed**, not experiments run, and keep definitions as code because Azure Chaos Studio's own model is changing.

**Full answer:**

The trap with chaos programmes is starting with the tool. Teams install Chaos Studio, run a pod kill, watch nothing happen, declare victory and stop. The programme needs three things before the tool matters: a reason (risks), a safety net (SLOs, alerts, abort) and an owner.

PulsePay's four stages:

```mermaid
timeline
  title PulsePay chaos programme
  section Stage 1, months 8 to 9
    GameDays in staging : One per month, tier-1 services only : Hypotheses from postmortems
  section Stage 2, months 9 to 11
    Production GameDays : Small blast radius, working hours : Automatic abort tested first
  section Stage 3, months 11 to 14
    Scheduled experiments : Weekly pod kill and latency per tier-1 service : Failures open tickets automatically
  section Stage 4, month 15 onwards
    Continuous and gated : Run only when error budget allows : Zone drills quarterly, region drills twice a year
```

**Where experiments come from.** A good backlog has three sources:

1. **Postmortems.** Every SEV1 or SEV2 postmortem asks: "what experiment would have found this first, and what experiment proves our fix?" Anjali's month-8 payout-worker stall became an experiment within a week.
2. **The dependency map.** For each tier-1 service, list every synchronous dependency and ask "what happens when it's slow? down? returning errors?" That's a failure mode and effects analysis (FMEA) in all but name.
3. **Untested claims.** Architecture documents are full of them: "zone-redundant", "retries with backoff", "falls back to cache". Each one is a hypothesis.

**Who does what.**

| Role | Responsibility |
|---|---|
| **SRE team** (Sayali) | Owns the programme, the platform, the safety controls and facilitation; trains teams |
| **Platform team** (Ninad) | Chaos Mesh, Chaos Studio targets (classic) and Workspace scopes, experiment identities, abort automation |
| **Service teams** | Own their experiments, hypotheses and fixes; sign off target onboarding for their services |
| **Incident commander on duty** | Can veto or abort any experiment, any time |
| **Head of Product** (Vidya) | Agrees the error-budget allowance for chaos as part of the error budget policy: at most 10% of a service's monthly budget |

**Safety as a platform feature**, not a per-experiment checklist: Chaos Mesh limited to annotated namespaces; Chaos Studio targets (classic) and Workspace scopes and identity roles (Workspaces) changed only through IaC with service-owner approval; one experiment identity per environment with least privilege; automatic abort from SLO alerts; an error-budget gate in the pipeline that refuses to start an experiment on a service whose budget is more than half spent; and annotations on every dashboard.

**Tooling and its status.** Azure Chaos Studio handles Azure resource faults and drives Chaos Mesh for AKS. It's not retiring; its Workspaces and Scenarios model is now generally available (Learn, November 2026), and classic experiments get critical fixes only. So PulsePay keeps experiment definitions as Bicep and JSON in Git, starts and cancels them through stable ARM REST calls, and plans its migration to Workspaces. For Azure Container Apps, which has no Chaos Studio target of its own at the time of writing (check the current docs), faults are injected at dependencies and in-app behind feature flags.

**Measuring the programme.** Count what matters:

- Hypotheses that **failed**, and the share of those fixed within the postmortem action SLOs (P0 95% within 14 days, P1 90% within 30, P2 75% within 90).
- Tier-1 services with a passing experiment for each critical dependency in the last 90 days.
- Incidents in the last quarter whose failure mode **had** been tested (and so should have been contained) versus not.
- Time from abort condition to fault removed, measured in every run.

"Experiments run" alone is a vanity metric; a programme that runs 500 pod kills a month and never fails a hypothesis is testing things that were already safe.

**What great candidates add:**
- They link chaos to the **error budget policy**: chaos spends budget on purpose, and stops when the budget is low.
- They treat a failed hypothesis exactly like an incident: postmortem, actions, SLO on closure.
- They plan for **people** chaos too: a GameDay where the on-call engineer's runbook link is broken, or the incident commander is unavailable.
- They mention the need to tell customer support and Ashwini's status-page team the GameDay schedule, so nobody panics.

**Red flags:**
- Starting with random production chaos ("Chaos Monkey from day one") with no SLOs or abort.
- A programme owned only by the SRE team, where service teams are spectators.
- No mention of how to stop an experiment.

**Interviewer follow-up:** *A service team refuses to take part: "We're too busy shipping." What do you do?*

**Answer:** First, make it cheap: the SRE team writes the first experiment with them, runs it in staging, and the team's cost is one hour. Second, make it relevant: pick the experiment from their own last incident or their own resilience claim. Third, make it part of the production readiness bar: a tier-1 service must have passing experiments for its critical dependencies, the same way it must have an SLO. If they still refuse, that's a risk acceptance decision for their director, written down with the risk named, not a fight between SRE and the team.

**Interviewer follow-up:** *How do you stop chaos experiments from becoming the cause of incidents?*

**Answer:** Small blast radius, short durations, abort automation tested before use, error-budget gating, no experiments during peaks or active incidents, and the incident commander's veto. And honesty: occasionally an experiment will cause customer impact. When it does, it gets a postmortem like any other incident, and the question is whether our safety controls worked. If the abort fired in 90 seconds and 200 checkouts failed, that's a cheap lesson. If the abort didn't fire, that's the most important finding of the quarter.

---

### Q44. Run a region failover drill for PulsePay's UK checkout, UK South to UK West. How do you plan it, what do you watch, and how do you know it worked?

**Short answer:** A region drill is a rehearsed runbook, not a fault injection. Plan it like a change: pre-checks (error budget, replication lag, DR capacity, no active incidents), a communication plan, roles from incident command, and a strict order: warm the DR region, fail over data with planned (no-data-loss) failovers, move traffic at Front Door, then messaging. Watch user-facing SLIs from **both** regions and from outside Azure, plus replication and telemetry continuity. Success is measured as achieved RTO and RPO against targets, runbook accuracy, and whether you could still see everything during the move. Then fail back, which is its own drill.

**Full answer:**

The application-level design (active-passive with a warm standby, SQL failover groups, Cosmos DB multi-region, Front Door origin groups) is the subject of the Azure track's [BCDR chapter](#az-bcdr) and the System Design track's [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days). The SRE questions are: is it safe to run, can you see it, and did it meet the targets?

**Pre-checks (go or no-go, 24 hours before and again at start):**

- Checkout error budget above 50% for the month.
- No active SEV1 or SEV2, and no major deploy in the last 24 hours.
- SQL failover group replication lag and Cosmos DB replication lag inside the RPO target.
- UK West capacity: AKS node pools scaled to handle full UK traffic, or the autoscaler's headroom proven.
- UK West Collector gateway, alert rules and dashboards working (Q39).
- Status page message drafted by Ashwini; customer support briefed; card network partners notified if the drill could change source IPs.

**The drill timeline** (illustrative):

```mermaid
gantt
  title Region failover drill, Sunday early morning, low traffic
  dateFormat HH:mm
  axisFormat %H:%M
  section Prepare
    Go or no-go and roles               :p1, 05:30, 20m
    Scale up UK West                    :p2, after p1, 20m
  section Fail over
    SQL planned failover                :f1, 06:10, 10m
    Cosmos DB write region change       :f2, after f1, 10m
    Front Door shifts traffic           :f3, after f2, 10m
    Service Bus and workers             :f4, after f3, 15m
  section Verify
    Steady state in UK West             :v1, 06:55, 45m
  section Fail back
    Reverse order                       :b1, 07:40, 50m
    Debrief                             :b2, after b1, 30m
```

```mermaid
sequenceDiagram
  autonumber
  participant IC as Drill lead
  participant SQL as SQL failover group
  participant COS as Cosmos DB
  participant AFD as Front Door
  participant SB as Service Bus
  participant OBS as Drill dashboard
  IC->>OBS: Confirm steady state and replication lag inside RPO
  IC->>SQL: Planned failover to UK West
  SQL-->>IC: UK West primary, no data loss
  IC->>COS: Make UK West the write region
  IC->>AFD: Disable UK South origin
  AFD-->>OBS: Traffic now 100 percent UK West
  IC->>SB: Drain UK South payouts, switch workers
  OBS-->>IC: Checkout at 99.9 percent in UK West for 30 minutes
```

Why this order: data first (with a **planned** failover, which waits for replication to catch up, so no data is lost), so that when traffic arrives in UK West, its local databases are already primary. Traffic second, so the cross-region write latency from UK South apps to a UK West database lasts minutes, not longer. Messaging last, because the Service Bus geo-DR alias replicates metadata only, not messages; drain or accept the in-flight messages in UK South first. Newer Service Bus geo-replication options replicate messages too; check their current status and trade-offs.

**What you watch, on one drill dashboard:**

| Signal | Source | Why |
|---|---|---|
| Checkout success and p99, by region | `AppRequests` in `law-pulsepay-prod`, split by `cloud.region` | The user-facing truth |
| Checkout success from outside | Synthetic probes from another cloud region or provider, and Front Door metrics | Independent of the region you're moving |
| Front Door origin health and traffic split | Front Door metrics | Did traffic actually move? |
| SQL and Cosmos DB replication state | Azure Monitor metrics for each | Is it safe to proceed to the next step? |
| Service Bus active and dead-letter counts in both namespaces | Service Bus metrics | Stuck or lost payouts |
| Telemetry freshness per region | `ingestion_time()` lag query from Q41 | Can we still see? |

A KQL view of the cut-over, by region:

```kusto
AppRequests
| where TimeGenerated between (datetime(2026-10-11 05:50) .. datetime(2026-10-11 08:40))
| where AppRoleName == "checkout-api" and Name == "POST /checkout"
| extend Region = tostring(Properties["cloud.region"])
| summarize
    Requests = sum(ItemCount),
    SuccessPct = round(100.0 * sumif(ItemCount, Success) / sum(ItemCount), 2),
    P99 = percentile(DurationMs, 99)
    by Region, bin(TimeGenerated, 1m)
| order by TimeGenerated asc
```

The region is a resource attribute in OpenTelemetry. Where it lands in the Application Insights schema depends on your distro and configuration (sometimes a custom dimension, sometimes a role or instance field), so check where yours appears before the drill.

**How you know it worked.** Four measurements, written into the drill report:

1. **Achieved RTO:** from the first failed checkout to the first sustained minute at 99.9% success in UK West. Target: under 30 minutes (illustrative).
2. **Achieved RPO:** reconciliation of the last transactions committed in UK South against UK West. For a planned failover, the target is zero.
3. **Runbook accuracy:** every step that failed, was missing, was out of order or needed someone who wasn't present.
4. **Observability continuity:** any period when the drill team couldn't see checkout SLIs.

The drill report is a postmortem, with the same template and action SLOs.

**What great candidates add:**
- They do the drill at low traffic first, then **at normal traffic**, because a drill at 06:00 on Sunday doesn't prove UK West can take Friday evening.
- They distinguish **planned** failover (no data loss, needs both regions up) from **forced** failover (the real disaster case, possible data loss), and drill the forced path in a non-production copy.
- They measure **failback** separately; many teams can fail over and then struggle for days to come back.
- They check the hidden regional dependencies: Key Vault, container registry, DNS zones, identity and the CI/CD system.

**Red flags:**
- "We failed over in a test environment once." A different environment proves a different system.
- Moving traffic before data, leaving the new region's apps writing across regions or, worse, to a stale replica.
- No external vantage point: watching a UK South outage from dashboards hosted in UK South.

**Interviewer follow-up:** *Halfway through, UK West checkout p99 is 1.4 s and climbing. Abort or continue?*

**Answer:** The abort conditions were written before the drill, so I'd follow them: if p99 above 2 s for 2 minutes or success below 99.5% is the rule, 1.4 s and climbing means watch closely and prepare to roll back, not abort yet. I'd look at why: UK West pods may still be scaling (cold caches, Redis warming, autoscaler lag), or apps may still be calling a UK South dependency across regions. If it's warming, it should flatten in minutes. If it's a cross-region dependency, that's a finding, and I'd fail back rather than leave customers on a degraded path. Either way, the scribe records it.

**Interviewer follow-up:** *Leadership asks why you'd risk a drill at all. "If it breaks, we've caused an outage."*

**Answer:** Because the outage is coming either way, and the question is whether it happens at 06:00 on a Sunday with everyone ready and a rollback plan, or at 18:00 on a Friday during a real regional incident when nobody has done it before. An untested DR plan has an unknown RTO; the regulator and the board will ask for evidence that it works, and a drill report is that evidence. I'd also show the risk budget: the drill's worst case at Sunday traffic is a few minutes of failed checkouts, well inside the month's error budget.

---

### Q45. `checkout-api` depends on `fraud-svc`, `payments-svc`, Azure SQL, Redis and two external card networks. How do you set SLOs that account for dependency failures?

**Short answer:** Do the **composite availability maths** to see whether your target is even possible with serial dependencies; it usually isn't. Then change the architecture so non-critical dependencies are **soft** (fallbacks, caches, async), and redundant where they're critical (two card networks). Give each internal dependency its own SLO, measured from the **caller's side**, that's tighter than the caller's. Write **degraded-mode SLOs** ("when `fraud-svc` is down, 99% of checkouts still complete within 1.2 s using the fallback score"). And attribute error budget burn to the dependency that caused it, so you know where to invest.

**Full answer:**

Serial dependencies multiply. If checkout needs every one of five dependencies to succeed, and they fail independently, checkout's availability is at most the product of theirs. With illustrative internal SLOs (these are PulsePay's own targets, not Azure SLAs):

| Component | Illustrative availability |
|---|---|
| `checkout-api` itself | 99.95% |
| `fraud-svc` | 99.9% |
| `payments-svc` | 99.95% |
| Card network A | 99.9% |
| Azure SQL (as experienced by the app) | 99.99% |

All serial: 0.9995 × 0.999 × 0.9995 × 0.999 × 0.9999 ≈ **99.69%**. That's below the 99.9% checkout SLO before anything else goes wrong. The SLO is impossible with this architecture.

Now change the architecture:

```mermaid
flowchart LR
  CO["checkout-api<br/>99.95%"] --> PAY["payments-svc<br/>99.95%"]
  CO -.->|"soft, 300 ms budget<br/>fallback rules score"| FR["fraud-svc<br/>99.9%"]
  CO -.->|"soft, cache-aside"| RED["Azure Managed Redis"]
  PAY --> SQL["Azure SQL Database<br/>99.99%"]
  PAY --> RT{"Acquirer routing"}
  RT -->|"primary"| CNA["Card network A<br/>99.9%"]
  RT -->|"failover"| CNB["Card network B<br/>99.9%"]
```

- `fraud-svc` becomes **soft**: a 300 ms total budget and a rules-only fallback score. It drops out of the serial chain (its failure now costs fraud accuracy, not availability).
- Redis becomes soft: cache-aside, with reads falling through to SQL.
- Card networks become **redundant**: if A fails, route to B. If they fail independently, the pair's availability is 1 − (0.001 × 0.001) ≈ 99.9999%.

New chain: 0.9995 × 0.9995 × 0.999999 × 0.9999 ≈ **99.89%**. Closer, but still short, because `checkout-api` and `payments-svc` each spend half the budget. So their own targets must tighten towards 99.97% or better, through zone redundancy, safer deployments and the kind of config guardrails PM-2026-001 introduced. The maths tells you where the work is. (The independence assumption is optimistic: two card networks can share a failure cause, such as your own outbound network. The composite maths is in the Azure track's [composite SLA section](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand).)

**Dependency SLOs, measured from the caller.** `fraud-svc` can report 99.99% success on its own requests while `checkout-api` sees timeouts, because the time is lost in the network, in DNS or in a connection pool. So every internal dependency SLO is measured on `AppDependencies` from the caller's side, and it's tighter than the caller's own SLO.

**Degraded-mode SLOs.** For soft dependencies, the question isn't "is `fraud-svc` up?" but "does checkout behave well when it isn't?". PulsePay writes:

- When `fraud-svc` is unavailable or slower than 300 ms, 99% of checkouts complete within 1.2 s using the fallback score.
- When Redis is unavailable, checkout p99 stays under 1.5 s.

These are verified by chaos experiments (Q43) and by real dependency failures.

**Budget attribution.** When checkout burns budget, which dependency burned it? Attribute each failed checkout to the first failed dependency in its trace:

```kusto
let window = 30d;
let failed = AppRequests
  | where TimeGenerated > ago(window)
  | where AppRoleName == "checkout-api" and Name == "POST /checkout" and Success == false
  | project OperationId;
let firstFailedDep = AppDependencies
  | where TimeGenerated > ago(window) and Success == false
  | where OperationId in (failed)
  | summarize arg_min(TimeGenerated, Target, DependencyType) by OperationId
  | project OperationId, Cause = strcat(DependencyType, " ", Target);
failed
| join kind=leftouter firstFailedDep on OperationId
| extend Cause = iff(isempty(Cause), "checkout-api itself", Cause)
| summarize Failures = count() by Cause
| extend SharePct = round(100.0 * Failures / toscalar(failed | count), 1)
| order by Failures desc
```

That table, reviewed monthly, decides where reliability investment goes.

**What great candidates add:**
- They state the independence assumption and its limits (shared networks, shared identity, shared deploy pipelines).
- They distinguish **hard** dependencies (no checkout without them) from **soft** ones, and push dependencies from hard to soft as the main lever.
- They mention **external** dependencies' SLAs are contracts about credits, not engineering guarantees; you measure the real behaviour yourself.
- They use a dependency's error budget as a negotiation tool between teams: `payments-svc` can't spend all of checkout's budget.

**Red flags:**
- Setting a 99.99% checkout SLO on top of 99.9% serial dependencies.
- Measuring dependency health only from the dependency's own dashboards.
- Excluding all dependency failures from the SLO ("not our fault"). Merchants don't care whose fault it is.

**Interviewer follow-up:** *Should card-network outages count against PulsePay's checkout SLO?*

**Answer:** They count against the **user-facing** SLO, because merchants experience them as PulsePay failures, and the architecture (second acquirer, retries, graceful messaging) is PulsePay's to improve. But I'd report them separately, with attribution, so a card-network outage doesn't trigger a deploy freeze on teams that had nothing to do with it. The error budget policy can say: budget burned by an attributed external cause triggers acquirer-routing work, not a release freeze.

**Interviewer follow-up:** *Two dependencies both claim 99.99%. Checkout still misses its SLO. Where do you look?*

**Answer:** At the gap between what dependencies report and what checkout experiences: timeouts on the caller side, connection-pool waits, DNS, retries that multiply latency, and the case where a dependency returns success with a wrong or late answer. The budget attribution query, run on client-side spans, usually shows it. I'd also check whether checkout's SLI counts something the dependencies don't, such as requests rejected at the edge.

---

### Q46. Design a resilience scorecard for PulsePay's 40 services. What goes on it, how is it measured, and how do you stop people gaming it?

**Short answer:** A small set of **evidence-based** criteria per service, grouped into observe, protect, recover and prove, scored automatically from real systems (Resource Graph, Git, Azure Monitor, the postmortem tracker) rather than self-assessment, weighted by the service's **criticality tier**, and published as a trend, not a league table. Stop gaming by measuring outcomes alongside practices (SLO attainment, repeat incidents, failed hypotheses fixed), by requiring evidence for every tick, and by never tying the score to individual performance reviews.

**Full answer:**

PulsePay's scorecard criteria, each with how it's measured:

| Group | Criterion | Evidence (automated where possible) |
|---|---|---|
| **Observe** | SLOs defined for the service's user journeys | SLO definitions in Git |
| | Multi-window burn-rate alerts with runbook links | Alert rules via Resource Graph; runbook URL present |
| | Structured logs and traces with context propagation | Share of spans with a parent in the expected service (Q40) |
| **Protect** | Timeouts and retry budgets on every outbound call | Resilience configuration checks in CI |
| | Zone-redundant deployment, PDB and topology spread | AKS manifests and Resource Graph zone checks |
| | Progressive delivery for code **and** config | Pipeline definitions |
| **Recover** | Runbook for each page, tested in the last 6 months | Runbook repo metadata |
| | DR region tested (tier 1 only) | Last drill report date |
| **Prove** | Chaos experiments for each critical dependency passed in last 90 days | `ChaosRuns_CL` |
| | Postmortem actions closed within SLO | `PostmortemActions_CL` |
| **Outcome** | SLO attained in 2 of the last 3 months | SLO reports |
| | No repeat incidents in last 2 quarters | Postmortem factor codes |

Scoring: each criterion is met or not, with evidence; levels are **Bronze** (observe), **Silver** (observe and protect), **Gold** (all groups). Tier-1 services (checkout, payments, payouts) must be Gold; tier-3 internal tools need Bronze. Requiring Gold everywhere wastes effort on services nobody pages for.

```mermaid
quadrantChart
  title Where to invest next
  x-axis Low resilience score --> High resilience score
  y-axis Low business criticality --> High business criticality
  quadrant-1 Maintain and prove
  quadrant-2 Invest now
  quadrant-3 Leave for later
  quadrant-4 Possibly over-engineered
  checkout-api: [0.75, 0.95]
  payments-svc: [0.6, 0.95]
  payout-worker: [0.45, 0.85]
  fraud-svc: [0.55, 0.7]
  merchant-api: [0.35, 0.6]
  notification-worker: [0.5, 0.3]
  reporting-svc: [0.8, 0.15]
```

The quadrant is the scorecard's real output. It tells Sharad where the next quarter's reliability work goes: `payout-worker` and `merchant-api` in the top-left, and maybe less effort on `reporting-svc`, which is better protected than it needs to be.

**Gaming, and how to stop it.** Goodhart's law applies: when a measure becomes a target, it stops being a good measure. Typical games: a runbook that's a one-line placeholder; a chaos experiment that kills one pod of a 40-replica service and is labelled "dependency tested"; an SLO set so loose it's always met. Counter-measures:

- **Evidence, not assertions.** Every tick links to the artefact. A sample of ticks is reviewed by the SRE team each quarter.
- **Outcome criteria** sit alongside practice criteria. A service that ticks every practice box and still misses its SLO shows up.
- **SLO review.** Targets are agreed with product and reviewed; an SLO attained at 100% for six months is probably too loose to be useful.
- **No individual consequences.** The scorecard drives investment and conversations, never performance ratings. The moment it does, the evidence quality collapses, like postmortems in a blame culture.

**What great candidates add:**
- They weight by criticality and accept that some services should stay Bronze.
- They automate collection on day one; manual scorecards die after two quarters.
- They include an **outcome** row so the scorecard can't drift away from reality.
- They show trends (is this service getting better?) rather than ranking teams.

**Red flags:**
- A 60-item self-assessment spreadsheet.
- Ranking teams publicly by score.
- Practices only, no outcomes.

**Interviewer follow-up:** *A team is at Gold but had two SEV2s last quarter. What does that tell you?*

**Answer:** Either the criteria miss the failure mode that hurt them, or the evidence behind some ticks is weak. I'd read both postmortems and map their contributing factors to the scorecard: if neither incident relates to any criterion, the scorecard has a blind spot (for example, no criterion about data migrations). If they relate to ticked criteria, the evidence needs checking. And the outcome row ("no repeat incidents") will drop them below Gold anyway if the incidents repeat.

**Interviewer follow-up:** *How do you get 40 teams to care?*

**Answer:** Make it useful to them before it's useful to leadership. Each team gets its own view with the next two actions that would most improve its score, linked to templates and examples (an SLO file, an alert module, an experiment card). The platform makes the common criteria cheap: the Helm chart includes PDB and topology spread by default; the alert module generates burn-rate alerts from the SLO file. When a criterion costs a pull request rather than a project, teams do it.

---

## Part C · Live outage forensics

In these rounds the interviewer plays the system. They describe symptoms, you say what you'd look at, and they tell you what you see. Speed and order matter as much as the final answer. Talk out loud, say what each step rules out, and mitigate as soon as you can, before you've fully explained the cause.

### Q47. Your p99 latency SLO is suddenly breaching, yet CPU, memory, and database DTUs are all below 30%, and error rate is 0%. Using OpenTelemetry traces and KQL, how do you find the hidden bottleneck in under 5 minutes?

**Short answer:** Low CPU, low DTU and zero errors with high latency means requests are **waiting, not working**. Waiting doesn't burn CPU or DTU, and it doesn't fail until a timeout fires. So stop looking at utilisation and look at **where the time goes** inside slow traces. In five minutes: scope it (which operation, which instances), walk the slow traces down to the service where time accumulates, run a **gap analysis** (time in a span not explained by its children), compare client-side and server-side durations, and match the signature to the usual suspects: **connection pool waits, a lock, thread-pool starvation, DNS, or a downstream call hidden inside a span**. Then confirm with one targeted metric and mitigate.

**Full answer:**

**Why the dashboards are green.** Brendan Gregg's **USE method** checks three things for every resource: **utilisation**, **saturation** and **errors**. CPU, memory and DTU are utilisation. The bottleneck here is a resource whose **saturation** you aren't graphing: a pool, a lock, a queue. A request blocked on a row lock in Azure SQL is a sleeping session; it uses no CPU and very little DTU. A thread waiting for a pooled connection is idle. Even a starved thread pool shows **low** CPU, because work is queued, not running.

**Little's law** tells you what's happening: concurrency = throughput × latency. If throughput is flat and latency has jumped, the number of requests **in flight** has jumped too. They're all queued somewhere. Your job is to find the queue.

**The preparation that makes "5 minutes" possible.** You can only do this quickly if, before the incident, you have: tail sampling that keeps slow traces (so the slow ones aren't sampled away), the queries below saved in a "latency decomposition" workbook, and span-level instrumentation for database connections, HTTP clients and internal work. Say that in the interview; it shows you know the answer depends on yesterday's work.

**Minute 0 to 1: scope it.** Is it one operation or all? One pod or all? One region?

```kusto
AppRequests
| where TimeGenerated > ago(30m)
| where AppRoleName == "checkout-api"
| summarize Requests = sum(ItemCount), P50 = percentile(DurationMs, 50), P99 = percentile(DurationMs, 99)
    by Name, AppRoleInstance, bin(TimeGenerated, 5m)
| where Requests > 50
| order by P99 desc
```

- One pod only: suspect that pod (thread pool, noisy neighbour, CPU throttling from limits, a bad node). Mitigate by removing it.
- All pods, one operation: something on that operation's path.
- All operations, all pods: shared infrastructure (DNS, network, a shared dependency).

**Minute 1 to 2: find the service where the time is.** Take the slow checkout traces and see which service's server spans are slow inside them:

```kusto
let slowOps = AppRequests
  | where TimeGenerated > ago(15m)
  | where AppRoleName == "checkout-api" and Name == "POST /checkout" and DurationMs > 800
  | distinct OperationId;
AppRequests
| where TimeGenerated > ago(15m) and OperationId in (slowOps)
| summarize Spans = count(), P50Ms = percentile(DurationMs, 50), P95Ms = percentile(DurationMs, 95)
    by AppRoleName, Name
| order by P95Ms desc
```

In PulsePay's month-9 case, `payments-svc` `POST /payments` was at 1.9 s p95 inside slow checkouts, while `fraud-svc` and `merchant-api` were normal. Now go into `payments-svc`.

**Minute 2 to 3: gap analysis.** For each request, compare its duration with the time covered by its child spans, and note when the first child starts:

```kusto
let window = 15m;
let reqs = AppRequests
  | where TimeGenerated > ago(window)
  | where AppRoleName == "payments-svc" and Name == "POST /payments"
  | project OperationId, ReqId = Id, ReqStart = TimeGenerated, ReqMs = DurationMs;
reqs
| join kind=leftouter (
    AppDependencies
    | where TimeGenerated > ago(window) and AppRoleName == "payments-svc"
    | project OperationId, ParentId, DepStart = TimeGenerated, DepMs = DurationMs
  ) on OperationId
| where ParentId == ReqId or isempty(ParentId)
| summarize
    ChildMs = sum(DepMs),
    FirstChildAtMs = min(datetime_diff("millisecond", DepStart, ReqStart)),
    ReqMs = any(ReqMs)
    by OperationId
| extend GapMs = ReqMs - ChildMs, Cohort = iff(ReqMs > 800, "slow", "fast")
| summarize Traces = count(),
    P50GapMs = percentile(GapMs, 50), P95GapMs = percentile(GapMs, 95),
    P50FirstChildMs = percentile(FirstChildAtMs, 50), P95FirstChildMs = percentile(FirstChildAtMs, 95)
    by Cohort
```

Caveats to say out loud: parallel children make `ChildMs` larger than the real covered time (so a negative gap means parallelism); internal spans appear as in-process dependencies, so run the same analysis one level down if needed; and `TimeGenerated` is the start time for request and dependency telemetry.

Then compare each dependency's duration in slow versus fast traces:

```kusto
let window = 15m;
let cohorts = AppRequests
  | where TimeGenerated > ago(window)
  | where AppRoleName == "payments-svc" and Name == "POST /payments"
  | project OperationId, Cohort = iff(DurationMs > 800, "slow", "fast");
AppDependencies
| where TimeGenerated > ago(window) and AppRoleName == "payments-svc"
| join kind=inner cohorts on OperationId
| summarize Calls = count(), P50Ms = percentile(DurationMs, 50), P95Ms = percentile(DurationMs, 95)
    by Cohort, DependencyType, Target, Name
| order by Name asc, Cohort asc
```

**Minute 3 to 4: match the signature.**

```mermaid
flowchart TB
  S["Slow traces, low CPU,<br/>low DTU, no errors"] --> Q1{"Where is the<br/>extra time?"}
  Q1 -->|"Gap before first child,<br/>children normal"| P["Connection pool wait<br/>SQL or HTTP"]
  Q1 -->|"One SQL span long,<br/>server CPU and reads normal"| L["Lock or blocking<br/>hot row or key"]
  Q1 -->|"Gaps everywhere, all endpoints,<br/>whole pod slower"| T["Thread-pool starvation<br/>sync over async"]
  Q1 -->|"HTTP spans near 5 s or 10 s,<br/>new connections only"| D["DNS resolution<br/>resolver timeout and retry"]
  Q1 -->|"Same gap at same point,<br/>or a long span with no children"| H["Hidden downstream call<br/>uninstrumented client"]
```

| Suspect | Trace signature | Confirm with |
|---|---|---|
| **Connection pool wait** | Gap **before** the SQL (or HTTP) span; the spans themselves are normal; the gap grows with concurrency | A span or histogram around connection open; for HTTP in .NET 8 or later, `http.client.request.time_in_queue`; pool size versus in-flight requests |
| **Lock or blocking** | The client-side SQL span is long, but Query Store shows normal CPU and logical reads for that statement; concentrated on one statement or one key (a hot merchant) | `sys.dm_exec_requests` with `blocking_session_id` and `LCK_M_*` wait types; Query Store wait statistics in the lock category |
| **Thread-pool starvation** | Random gaps everywhere, even before the handler's first line; every endpoint on the pod is slower; latency rises in steps as the pool slowly injects threads | Runtime metrics such as `dotnet.thread_pool.queue.length` and thread count (names as in .NET 9 runtime metrics; check yours); look for `.Result`, `.Wait()` and sync I/O |
| **DNS** | Slow HTTP dependency spans clustered near 5 s or 10 s (resolver timeout plus retry), only on new connections | `dns.lookup.duration` in .NET 8 or later; CoreDNS metrics; the pod's `ndots` setting and search domains |
| **Hidden downstream call** | A consistent gap at the same point in every slow trace, or a long internal span with no children | Read the code at that point; add an `ActivitySource` span; network flow data if you can't change code |

**Minute 4 to 5: confirm and mitigate.**

PulsePay's month-9 incident was a mixture, which is common. The gap analysis showed two things at once:

1. Slow traces had a gap of 300 to 700 ms **before** the first SQL span: requests waiting for a pooled connection.
2. The `UPDATE MerchantBalance` SQL span was 900 ms in slow traces and 3 ms in fast ones, while Query Store showed tiny CPU for it: a lock wait.

And one healthy-looking span explained both. A new "risk hold" feature in `payments-svc` opened a transaction, updated the merchant's balance row, then **called `fraud-svc` over HTTP inside the transaction**, then committed. The HTTP call was instrumented, so it appeared as a normal 300 ms sibling span. What the trace didn't show was that it sat inside an open transaction, holding a row lock and a pooled connection for its whole duration. During a big merchant's flash sale, every checkout for that merchant queued on the same row lock, and every request queued for a connection.

```mermaid
gantt
  title payments-svc POST /payments, slow trace, illustrative
  dateFormat x
  axisFormat %S.%L
  section Request A, holds the lock
  Wait for pooled connection :a0, 0, 20ms
  BEGIN and UPDATE MerchantBalance :a1, after a0, 5ms
  HTTP POST fraud-svc inside the transaction :a2, after a1, 320ms
  COMMIT :a3, after a2, 3ms
  section Request B, same merchant
  Wait for pooled connection, gap in trace :b0, 0, 410ms
  UPDATE MerchantBalance, blocked on lock :b1, after b0, 900ms
  COMMIT :b2, after b1, 3ms
```

Confirmation took one query against Azure SQL:

```sql
SELECT r.session_id, r.blocking_session_id, r.wait_type, r.wait_time, t.text
FROM sys.dm_exec_requests AS r
CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) AS t
WHERE r.blocking_session_id <> 0;
```

It returned dozens of sessions waiting on `LCK_M_U` behind sessions whose last statement was the balance update. Mitigation: turn off the risk-hold feature flag (seconds). Fix: call `fraud-svc` **before** opening the transaction, keep transactions short, and move the hot balance row to an append-only ledger pattern. The Databases track's [concurrency chapter](#db-concurrency) covers locking and hot rows in depth.

**Make the invisible visible.** The pool wait was a gap because opening a connection wasn't instrumented. PulsePay now wraps it (and PM-2026-001's action A10, utilisation and wait-time metrics for every connection pool, finally closed):

```csharp
private static readonly ActivitySource Source = new("PulsePay.Payments");
private static readonly Histogram<double> PoolWait =
    new Meter("PulsePay.Payments").CreateHistogram<double>("db.client.connection.wait_time", "ms");

public async Task<SqlConnection> OpenAsync(CancellationToken ct)
{
    using var activity = Source.StartActivity("db.connection.open", ActivityKind.Internal);
    var started = Stopwatch.GetTimestamp();
    var conn = new SqlConnection(_connectionString);
    await conn.OpenAsync(ct);
    PoolWait.Record(Stopwatch.GetElapsedTime(started).TotalMilliseconds);
    return conn;
}
```

The metric name is PulsePay's own; OpenTelemetry's database semantic conventions define connection pool metrics too, so check the current conventions and your SqlClient version's built-in metrics before inventing names.

And the runtime and HTTP client metrics, if your distro exports them to `AppMetrics` (check which metrics your distro collects by default):

```kusto
AppMetrics
| where TimeGenerated > ago(30m) and AppRoleName == "payments-svc"
| where Name in ("dotnet.thread_pool.queue.length", "http.client.request.time_in_queue", "dns.lookup.duration", "db.client.connection.wait_time")
| summarize AvgValue = sum(Sum) / sum(ItemCount), MaxValue = max(Max) by Name, bin(TimeGenerated, 1m)
| order by Name asc, TimeGenerated asc
```

**What great candidates add:**
- They say "waiting, not working" in the first sentence, and mention **Little's law** and **USE** (utilisation versus saturation).
- They mitigate before they finish diagnosing: drain the bad pod, flip the feature flag, roll back the last change. They check the **recent changes** panel first, because most incidents follow a change.
- They know a 0% error rate often means **generous timeouts**: a 30-second timeout hides a 10-second wait.
- They name the trap in trace views: a span can look healthy while holding a resource (a lock, a connection, a semaphore) that makes **other** requests slow. The slow trace isn't always the guilty one.
- They know Azure SQL DTU won't show lock waits, and go to DMVs or Query Store wait statistics.

**Red flags:**
- "Scale out." More pods mean more concurrent requests competing for the same lock and more connections against the same database; it can make a lock or pool problem worse.
- Spending the five minutes on CPU, memory and GC dashboards.
- Only looking at average latency, or at a single slow trace without comparing it with fast ones.
- Not knowing what's in a span: "the trace shows the SQL call is slow, so the database is slow."

**Interviewer follow-up:** *There's no gap and no slow child. The server span for `payments-svc` itself is slow, but `checkout-api`'s client span to it is even slower by 600 ms. Where's the time?*

**Answer:** Between the client span ending in `checkout-api` and the server span starting in `payments-svc`: the network, connection setup, a proxy or the server's own queue before the handler runs. Candidates: the client's HTTP connection pool (time in queue before a connection is available), DNS on new connections, TLS handshakes after connection churn, a sidecar or ingress queue, or Kestrel's request queue on a starved server (thread pool again). I'd check `http.client.request.time_in_queue` and `dns.lookup.duration` on the client, connection counts, and ingress latency metrics. Clock skew between nodes can also distort this, so I'd compare durations, not start timestamps, across machines.

**Interviewer follow-up:** *Traces are sampled at 5%. Is that enough to do this?*

**Answer:** At PulsePay's checkout volume (about 140 requests a second at peak), 5% is still several hundred traces a minute, which is plenty for percentiles over a few minutes, provided slow traces aren't systematically dropped. With head sampling they're dropped at the same rate as fast ones, which is fine statistically. With tail sampling, I'd make sure a latency policy keeps slow traces at a higher rate, and remember to weight by `ItemCount` when counting. The gap analysis uses ratios within each trace, so sampling doesn't bias it.

**Interviewer follow-up:** *How would you catch this class of problem before it reaches the SLO?*

**Answer:** Instrument saturation, not just utilisation: pool wait time, thread-pool queue length, lock waits from Query Store, HTTP client queue time, each with an alert on sustained growth. Add a code-review and static check for outbound calls inside database transactions. And add a chaos experiment that injects latency into `fraud-svc` while a load test hammers one merchant, which would have reproduced this exact incident in staging.

---

### Q48. The slow leak: for three days, 2% of some checkouts failed, and nobody noticed. How could that happen with burn-rate alerting, and how do you find the slice?

**Short answer:** It happens when the failures are concentrated in a **slice** that's small relative to total traffic. Two percent errors in a slice carrying 5% of checkouts is 0.1% overall, exactly the 99.9% SLO's budget rate: a burn rate of 1. That never trips the fast paging windows (14.4 and 6), and only the 3-day ticket alert catches it, if it exists and someone reads tickets. To find slow leaks, alert per **critical slice** as well as overall, run anomaly detection across dimensions, and use KQL's pattern-mining plugins (`diffpatterns`, `autocluster`) to find which combination of attributes the failures share.

**Full answer:**

Do the maths first. It's what the interviewer is testing:

- Overall failure ratio = slice share × slice failure ratio = 0.05 × 0.02 = **0.001**.
- Burn rate = observed failure ratio ÷ budget ratio = 0.001 ÷ 0.001 = **1**.
- From the multi-window table for a 99.9% SLO: page at burn rate 14.4 (1 h and 5 m) or 6 (6 h and 30 m); ticket at burn rate 1 (3 d and 6 h). So the leak consumes about 10% of the monthly budget in 3 days and generates one ticket. That's what happened to PulsePay in month 3: the ticket landed in a queue during Anjali's alert-fatigue weeks.

```mermaid
flowchart LR
  A["All checkouts<br/>100%"] --> B["Card scheme X,<br/>one acquirer<br/>5% of traffic"]
  B --> C["2% of those fail"]
  C --> D["0.1% overall<br/>burn rate 1"]
  D --> E["No page<br/>one ticket after<br/>about 3 days"]
```

**Finding the slice.** Start with what failures have in common that successes don't. `diffpatterns` compares two sets and returns the attribute combinations that differ most:

```kusto
AppRequests
| where TimeGenerated > ago(3d)
| where AppRoleName == "checkout-api" and Name == "POST /checkout"
| extend
    Outcome = iff(Success, "ok", "failed"),
    Scheme = tostring(Properties["payment.card_scheme"]),
    Acquirer = tostring(Properties["payment.acquirer"]),
    Region = tostring(Properties["cloud.region"]),
    AppVersion = tostring(Properties["service.version"])
| project Outcome, Scheme, Acquirer, Region, AppVersion, ResultCode
| evaluate diffpatterns(Outcome, "failed", "ok")
```

Then confirm with a time series per slice and anomaly detection, using the documented `series_decompose_anomalies` signature (series, threshold, seasonality, trend):

```kusto
AppRequests
| where TimeGenerated > ago(7d)
| where AppRoleName == "checkout-api" and Name == "POST /checkout"
| extend Scheme = tostring(Properties["payment.card_scheme"])
| make-series Failed = sumif(ItemCount, Success == false) default = 0,
              Total = sum(ItemCount) default = 0
    on TimeGenerated from ago(7d) to now() step 1h by Scheme
| extend FailRatio = series_divide(Failed, Total)
| extend (Flag, Score, Baseline) = series_decompose_anomalies(FailRatio, 1.5, -1, "linefit")
| mv-expand TimeGenerated to typeof(datetime), FailRatio to typeof(double), Flag to typeof(int)
| where Flag == 1
| project TimeGenerated, Scheme, FailRatio
```

In PulsePay's case, the pattern was one card scheme through one acquirer, after the acquirer rotated a certificate and an intermediate certificate in PulsePay's trust store was outdated on a subset of pods. The `ResultCode` was a generic 502 from `payments-svc`, which is why nobody noticed a new error type.

**The design fix.** Slice-level SLIs for the slices that matter commercially: per card scheme, per acquirer, per region, and for the top merchants (by tier, not by individual ID, to keep cardinality bounded). Each gets a burn-rate alert with **its own** budget, so 2% failure in a 5% slice is a burn rate of 20 for that slice: a page within minutes. Keep the number of slices small (a dozen, not thousands) or you're back to 400 alerts a night.

**What great candidates add:**
- They do the dilution arithmetic out loud.
- They separate **detection** (slice SLOs, anomaly detection) from **diagnosis** (pattern mining).
- They mention that "ticket" alerts need an owner and an SLO for triage, or they're silent.
- They tie each slice back to a merchant promise, so the extra alerts are justified.

**Red flags:**
- "Lower the overall alert threshold." You'll page on noise and miss the slice anyway.
- Per-merchant alerting for 40,000 merchants.
- Not knowing what burn rate the leak represents.

**Interviewer follow-up:** *Same question, but the slow leak is memory: `fraud-svc` pods are restarted by OOM kills every 26 hours. Nobody noticed. How do you find and prove it?*

**Answer:** Restarts hide leaks, because every restart resets the graph. I'd look at container restart counts with reason `OOMKilled` per deployment, and at the working set per pod over a week: a sawtooth that climbs then drops at each restart is the signature. `series_decompose_anomalies` with the `linefit` trend, or `series_fit_line` on each pod's memory between restarts, gives the leak rate in MB per hour. Then a memory dump or the runtime's allocation metrics on one pod near the top of the sawtooth shows what's growing. The OOM mechanics and container limits are in the Kubernetes track's [pod lifecycle chapter](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees).

**Interviewer follow-up:** *Why not just alert on every new error message?*

**Answer:** New error types are worth knowing about, and a daily "new exception types" report is cheap and useful. As an alert, it's noisy: deploys introduce new messages constantly, and many are harmless. I'd use it as a ticket or a report, and keep pages for SLO burn, overall and per critical slice.

---

### Q49. A deploy adds a high-cardinality label and takes down your Prometheus pipeline. Walk me through the live response and the permanent fix.

**Short answer:** Confirm it's cardinality (series count and ingestion limits spiking, agent pods restarting, dashboards and metric alerts going blank), **find the metric and label** responsible, then stop the bleeding at the closest point: drop the label at the scraper or Collector, or roll back the deploy. Tell on-call that metric-based alerts were blind during the window, and lean on log-based SLO alerts meanwhile. Permanent fix: cardinality budgets per service, OTel views that allowlist attributes, CI checks, and a usage alert on series counts before you hit the limit.

**Full answer:**

Cardinality is multiplication. Every unique combination of label values is a separate time series:

```mermaid
flowchart LR
  M["payments_requests_total"] --> R["x 30 routes"]
  R --> S["x 8 status codes"]
  S --> P["x 12 pods"]
  P --> N["= 2,880 series"]
  N --> X["x 48,000 merchant IDs"]
  X --> Y["= about 138 million<br/>series, from one label"]
```

PulsePay's `MerchantId` label in week 1 was exactly this: about 3.8 million active series instead of 54,000, and a checkout panel whose queries timed out and showed "No data" for two weeks. In a self-hosted Prometheus, it can also show up as memory growth until the server is OOM-killed and restarts into a long WAL replay. With **Azure Monitor managed service for Prometheus** (`amw-pulsepay`), the managed back end doesn't crash, but it enforces ingestion limits per Azure Monitor workspace (active time series and events per minute; check the current docs for default limits and how to raise them). Above those, samples are throttled or dropped. Meanwhile, the in-cluster metrics agent pods (`ama-metrics`) hold more series in memory and may be OOM-killed. Either way: gaps in dashboards, recording rules and **metric alerts silently stop evaluating on fresh data**.

The live response:

```mermaid
sequenceDiagram
  autonumber
  participant OC as On-call
  participant AMW as amw-pulsepay
  participant AG as ama-metrics agents
  participant GIT as GitOps repo
  participant IC as Incident commander
  OC->>AMW: Check workspace ingestion and throttling metrics
  OC->>AG: Check agent pod restarts and memory
  OC->>AMW: Count series by metric name for the suspect job
  AMW-->>OC: payments_requests_total jumped 4000x
  OC->>GIT: Add labeldrop for merchant_id to scrape config
  OC->>IC: Metric alerts unreliable since 14.05, log SLO alerts still valid
  GIT->>AG: Config applied, series fall
  OC->>GIT: Revert the instrumentation change in payments-svc
```

Finding the offender. On a self-hosted Prometheus, the TSDB status endpoint (`/api/v1/status/tsdb`) lists the metrics and labels with most series cheaply. On managed Prometheus, query a scoped selector rather than every series at once (an unscoped `count by (__name__)` over everything is itself expensive):

```promql
# Series per metric for one job, top 10.
topk(10, count by (__name__) ({job="payments-svc"}))

# Which label exploded on the suspect metric?
count(count by (merchant_id) (payments_requests_total))
```

Stop the bleeding at the scraper. In AKS with managed Prometheus, custom scrape configuration lives in the `ama-metrics-prometheus-config` ConfigMap (check the current docs for names and keys), and `metric_relabel_configs` drops the label before ingestion:

```yaml
scrape_configs:
  - job_name: payments-svc
    kubernetes_sd_configs:
      - role: pod
    metric_relabel_configs:
      - action: labeldrop
        regex: merchant_id
```

Or, if metrics flow through the OTel Collector, delete the attribute there:

```yaml
processors:
  attributes/drop-merchant:
    actions:
      - key: merchant_id
        action: delete
```

Dropping a label can merge series that now collide (same remaining labels), which breaks counters on some back ends; for an emergency, dropping the whole metric (`action: drop` with `__name__`) is cleaner, then fix the code properly.

The permanent fix is at the source, with an **OTel view** that allowlists which attributes a metric may carry. In .NET:

```csharp
builder.Services.AddOpenTelemetry().WithMetrics(metrics => metrics
    .AddMeter("PulsePay.Payments")
    .AddView("payments.requests", new MetricStreamConfiguration
    {
        TagKeys = new[] { "http.route", "http.response.status_code", "payment.card_scheme" }
    }));
```

Plus: a cardinality budget per service (for example, 20,000 active series for a tier-1 service, illustrative), a CI check that runs the service's metrics endpoint in a test and fails on unknown labels or label values that look like IDs, and an alert at 70% of the workspace's series limit so you find out before throttling. Per-merchant questions go to logs and traces, or to exemplars that link a metric bucket to a trace.

**What great candidates add:**
- They tell the incident commander that **metric-based alerting is impaired**, and switch to log-based SLO alerts for the duration.
- They know the difference between a self-hosted Prometheus crash and managed-service throttling.
- They warn that dropping a label can make series collide.
- They know the per-merchant need is real and point to logs, traces and exemplars as the right tool.

**Red flags:**
- "Raise the limit." You'll pay for 138 million series and still have unusable dashboards.
- Running an unscoped query over every series during the incident and making it worse.
- Fixing only the scrape config and leaving the label in the code.

**Interviewer follow-up:** *Product genuinely needs per-merchant success rates for the top 500 merchants. How do you give it to them?*

**Answer:** Bounded cardinality: a `merchant_tier` label (4 values: enterprise, large, standard, trial) on the metric, plus a **recording** job that computes per-merchant success for the top 500 from logs (`AppRequests` summarised by merchant every 5 minutes into a small custom table or a Grafana panel backed by KQL). That's 500 rows per interval, not 500 × routes × status × pods series. If they need it in Prometheus, a separate metric with only `merchant_id` and `outcome` labels for an explicit allowlist of 500 merchants is acceptable: about 1,000 series.

**Interviewer follow-up:** *How do you know the next one is coming before it hits the limit?*

**Answer:** Alert on the rate of change of active series per job, not just the total: a job whose series count doubles in an hour is suspicious whatever the absolute number. And the CI check catches most cases before deploy.

---

### Q50. The missing traces mystery: a third of checkout traces have no `payments-svc` spans, and some have no root at all. Find out why.

**Short answer:** Classify the loss before fixing it: **never created** (no instrumentation, a sampler said no), **context lost** (spans exist under a different trace ID), **dropped in the pipeline** (SDK export failures, Collector refusing or dropping, ingestion caps), or **stored somewhere else** (a different Application Insights resource or workspace). Each has a distinct signature in KQL and in Collector metrics. A known synthetic canary trace (Q41) tells you in minutes where the chain breaks.

**Full answer:**

Every span passes through a chain where it can disappear:

```mermaid
flowchart LR
  A["Instrumented code<br/>span created?"] --> B["Sampler<br/>recorded?"]
  B --> C["SDK exporter<br/>sent?"]
  C --> D["Node agent and<br/>Collector gateway<br/>accepted and exported?"]
  D --> E["Azure Monitor<br/>ingestion accepted?"]
  E --> F["Stored in the<br/>expected resource?"]
  F --> G["Visible to your query<br/>time range and filters?"]
```

The signatures:

| Where it broke | Signature | Check |
|---|---|---|
| **Sampler** | Child spans missing in a ratio that matches a sampling rate; roots present | Is every service using a **parent-based** sampler? Mixed ratio samplers sample children independently |
| **Context lost** | `payments-svc` spans exist, but with different `OperationId`s, and their roots have no parent | Propagators on both sides (W3C vs B3), proxies stripping headers, async hops (Chapter 3) |
| **SDK export** | Gaps per pod, often after restarts or at peak | SDK self-diagnostics logs; exporter timeout and queue settings |
| **Collector** | Gaps across services at peak; refused or dropped counts rising | Collector self-metrics; memory limiter refusing; exporter queue full; batch too large |
| **Ingestion** | Gaps across everything for a period | Daily cap, ingestion throttling, `_LogOperation` |
| **Wrong destination** | A service's spans missing entirely since a deploy | Connection string per environment; a migration to a new distro or SDK that reads a different setting |
| **Query** | Spans "missing" from a view | Time range, `cloud_RoleName` filters, sampling `ItemCount` not used |

Queries that separate the cases:

```kusto
// 1. Are payments-svc spans present but orphaned (context lost)?
AppRequests
| where TimeGenerated > ago(1h) and AppRoleName == "payments-svc"
| summarize Total = count(),
            NoParent = countif(isempty(ParentId) or ParentId == OperationId)
| extend OrphanPct = round(100.0 * NoParent / Total, 1)
```

```kusto
// 2. Is sampling consistent? Compare effective sampling per service.
union AppRequests, AppDependencies
| where TimeGenerated > ago(1h)
| summarize Stored = count(), Represented = sum(ItemCount) by AppRoleName, Type
| extend EffectiveSamplingPct = round(100.0 * Stored / Represented, 1)
```

```kusto
// 3. Did ingestion itself complain?
_LogOperation
| where TimeGenerated > ago(1d)
| where Level in ("Warning", "Error")
| project TimeGenerated, Category, Operation, Detail
| order by TimeGenerated desc
```

If the effective sampling percentage differs between `checkout-api` and `payments-svc`, the samplers aren't parent-based (or something downstream re-samples). If orphans are high, it's propagation. If both are fine, look at Collector metrics for refused and dropped spans at the times of the gaps.

PulsePay's case had two causes at once, which is typical. `payments-svc` had been migrated to a new distro version whose default sampler was a ratio sampler, ignoring the parent's decision, so it kept a different third of traces from `checkout-api`. And at Friday peak the Collector gateway's memory limiter refused data, because its batch processor was configured with a large batch size and the gateway had too little memory. The first produced missing child spans; the second produced missing roots.

**What great candidates add:**
- They use a canary trace to bisect the pipeline instead of guessing.
- They know the Application Insights `ItemCount` column represents sampling, and that counts must use `sum(ItemCount)`.
- They check the **memory limiter** and **batch** settings in the Collector before adding replicas.
- They look for **two** causes, because "a third" is a suspiciously round number that may be the sum of two smaller losses.

**Red flags:**
- "Turn sampling off." You'll ingest everything, still lose spans at the Collector, and get the week-3 bill.
- Assuming the back end lost the data without checking the pipeline.
- No knowledge of parent-based sampling.

**Interviewer follow-up:** *The Collector gateway shows no refused or dropped spans, but spans still go missing at peak. What else?*

**Answer:** The loss may be upstream of the gateway: the SDK's export queue in each pod overflowing (spans dropped in-process, logged only in SDK diagnostics), node agents dropping before forwarding, or network policy or DNS issues between pods and the gateway. I'd compare spans created (an SDK-side counter if available) with spans received by the gateway per pod, and check SDK exporter queue size and timeout settings.

**Interviewer follow-up:** *How do you prevent sampler drift across 40 services?*

**Answer:** Sampling configuration comes from one place: environment variables set by the platform (`OTEL_TRACES_SAMPLER=parentbased_traceidratio` and its argument), not by each service's code. A conformance test in CI checks that a service honours an incoming sampled flag. And the canary completeness SLO from Q41 catches drift in production within minutes.

---

### Q51. During a real card-network outage, 300 alerts fire in 10 minutes across 25 services. The incident channel is unreadable and the on-call engineer can't see whether anything new is breaking. What do you do now, and what do you change afterwards?

**Short answer:** Now: the incident commander assigns someone to **alert hygiene**. They apply a time-boxed suppression for alerts that are known symptoms of the declared cause (scoped by dependency and service, not "everything"), keep **SLO burn alerts and anything unrelated** flowing, and move the noise out of the incident channel. Afterwards: page only on **symptoms** (SLO burn per journey), group alerts by incident key, add **inhibition** so a dependency-down alert suppresses its downstream symptoms, and set an alert budget per team.

**Full answer:**

PulsePay lived this in month 6: a SEV1 card-network degradation, a chaotic war room and no status page update for 50 minutes. The incident itself is the subject of [Chapter 8](#sre-incident-command). Here's the alerting side:

```mermaid
timeline
  title Payday card-network degradation, alert storm
  section First 10 minutes after the page
    17.48 : Acquirer 1 to card scheme B slows down
    17.52 : Checkout fast-burn page, the one that matters
    17.53 : payments-svc timeout alerts, 12 pods
    17.55 : Retry storm alerts, queue depth, pod restarts
    18.02 : 300 alerts in the channel
  section Response, replayed with an IC
    18.04 : IC assigns alert hygiene
    18.06 : Suppression rule for scheme B symptoms, 2 hours
    18.10 : Channel readable, unrelated alerts still visible
```

**In the moment.** Three rules:

1. **Don't mute everything.** A blanket mute is how you miss the second, unrelated failure. Suppress only alerts whose cause is known: here, timeout and retry alerts for scheme B authorisations through acquirer 1.
2. **Time-box it.** The suppression expires; it must be renewed deliberately.
3. **Keep the symptoms that matter.** SLO burn alerts for checkout keep flowing, because they're how you'll know when customers recover or when it gets worse.

In Azure Monitor, an **alert processing rule** can suppress notifications (remove action groups) for a scope and filter, with a schedule. Shape only; check the current CLI flags:

```bash
az monitor alert-processing-rule create \
  --name suppress-acq1-schemeb-symptoms \
  --resource-group rg-pulsepay-monitoring \
  --scopes "/subscriptions/<sub-id>/resourceGroups/rg-pulsepay-prod" \
  --rule-type RemoveAllActionGroups \
  --filter-alert-rule-name Contains "acq1-schemeb" \
  --schedule-start-datetime "2026-06-12 18:06:00" \
  --schedule-end-datetime "2026-06-12 20:06:00" \
  --description "SEV1 INC-2026-0612: scheme B on acquirer 1 symptoms, IC approved"
```

Alerts are still recorded; only notifications are suppressed, so the timeline is intact for the postmortem.

**Afterwards: design so the storm can't happen.**

```mermaid
flowchart LR
  subgraph sources["Signals"]
    S1["SLO burn alerts<br/>per journey"]
    S2["Dependency health<br/>acquirer 1 degraded for scheme B"]
    S3["Cause alerts<br/>timeouts, queue depth,<br/>restarts"]
  end
  S2 --> INH{"Inhibit downstream<br/>symptoms of a<br/>known dependency?"}
  S3 --> INH
  INH -->|"inhibited"| LOG["Recorded, not paged"]
  INH -->|"not inhibited"| GRP["Group by incident key<br/>service and dependency"]
  S1 --> GRP
  GRP --> PAGE["One page per incident<br/>with linked context"]
  GRP --> TIX["Tickets for causes<br/>reviewed next day"]
```

With Prometheus alerting through Alertmanager, inhibition is a rule:

```yaml
inhibit_rules:
  - source_matchers:
      - alertname = "AcquirerRouteDegraded"
    target_matchers:
      - dependency = "acquirer-1"
      - severity =~ "warning|ticket"
    equal: ["region"]
route:
  group_by: ["incident_key", "region"]
  group_wait: 30s
  group_interval: 5m
```

In Azure Monitor alerts, the equivalent is a combination of fewer, symptom-based alert rules, alert processing rules, and grouping in the incident tool. Whatever the tool, the principles are the same: **page on symptoms, ticket on causes**, and let a known root symptom silence its consequences. [Chapter 5](#sre-burn-rate) covers symptom-based burn-rate alerting.

**What great candidates add:**
- They make alert hygiene an explicit **incident role**, so the commander isn't doing it.
- They insist suppression is scoped, time-boxed and recorded in the incident timeline.
- They measure the storm afterwards: alerts per incident, and the share that were actionable. PulsePay's target is one page per incident and under five alerts in the channel.
- They notice that retry storms are often **caused** by the alerting service's own clients, and link the alert design to retry budgets.

**Red flags:**
- "Mute the channel until it's over."
- Building ever more clever correlation on top of 400 noisy alert rules instead of deleting most of them.
- Paging on every cause alert "just in case".

**Interviewer follow-up:** *The suppression hid a real second failure: Redis went down at 18:30 and nobody noticed until 19:00. What went wrong?*

**Answer:** Either the suppression was too broad (it matched Redis alerts because of a loose name filter), or the Redis failure only showed up as cause alerts while the checkout SLO was already burning because of scheme B, so the burn alert didn't look "new". Fixes: scope suppressions by dependency label, not by name pattern; review what's suppressed every 30 minutes during the incident; and have the alert-hygiene role watch for alerts outside the suppressed set. A per-dependency attribution view (Q45) helps too: the share of failures attributed to Redis would have jumped.

**Interviewer follow-up:** *Would an AIOps correlation tool solve this?*

**Answer:** It can help group alerts that share time and topology, and it can draft a summary. It can't fix alerts that shouldn't exist. I'd fix the alert design first, then evaluate correlation on the remaining signals, measured by whether it reduces pages per incident without hiding real ones (Q55).

---

## Part D · Organisation and practice

### Q52. Sharad asks you to build PulsePay's SRE function from two people (you and Sayali). What do you build in the first year, and what do you refuse to become?

**Short answer:** A small central SRE team that owns **reliability as a product**: the SLO framework, observability platform standards, incident and postmortem process, and production readiness. It works through a mix of **consulting** and short **embedded** engagements with service teams, plus a champions network. Teams keep running their own services ("you build it, you run it"); SRE raises the floor and handles the hardest problems. What you refuse to become: a renamed operations team that takes everyone's pager and toil. Protect that with an explicit cap on operational work (the Google SRE books suggest at most 50%) and a production readiness bar before SRE shares any pager.

**Full answer:**

Common SRE engagement models, roughly as the Google SRE books and industry practice describe them:

```mermaid
flowchart TB
  subgraph models["Engagement models"]
    K["Kitchen sink<br/>SRE owns everything"]
    I["Infrastructure SRE<br/>platform and shared systems"]
    E["Embedded SRE<br/>inside a product team for a period"]
    C["Consulting SRE<br/>reviews, coaching, standards"]
    T["Tools SRE<br/>builds reliability tooling"]
  end
  subgraph pulse["PulsePay year 1 choice"]
    P1["Central team of 4 to 6<br/>tools plus consulting"]
    P2["Embedded rotations<br/>tier-1 services, 6 to 8 weeks"]
    P3["Champions in every team<br/>one per service group"]
  end
  C --> P1
  T --> P1
  E --> P2
  I --> P1
  K -.->|"refused"| X["Renamed ops team"]
```

**Year 1, in order:**

1. **Months 1 to 3: stop the bleeding.** SLOs for the top user journeys (checkout, payouts), burn-rate alerts replacing the 400-a-night noise, incident command roles and the postmortem process. These are the chapters of this track, and they're where PulsePay's story spent its first months.
2. **Months 3 to 6: the platform.** OpenTelemetry standards and the Collector tier with Ninad's platform team, Log Analytics cost controls with Aparna, dashboards as code, deployment annotations.
3. **Months 6 to 9: raise the floor.** Production readiness reviews for tier-1 services, the resilience scorecard (Q46), postmortem action SLOs, the first GameDays.
4. **Months 9 to 12: scale through others.** Champions network, embedded rotations, chaos experiments run by service teams, SLOs for all tier-1 and tier-2 services.

**Hiring.** Two more SREs in year 1, mixing software engineering depth (people who can read `payments-svc` code and fix a sync-over-async bug) with operations depth (people who've carried a pager for distributed systems). Hire for curiosity and calm under pressure; both show up in a forensics interview like Q47.

**The charter, in one page.** What SRE owns (the SLO framework, incident process, observability standards, readiness bar), what service teams own (their services, SLOs, on-call and fixes), how teams engage SRE (office hours, readiness reviews, embedded rotations), and the **operational work cap**: if SRE's time on tickets, toil and pages goes above 50% for a month, the excess goes back to the owning teams. That rule is what stops SRE becoming the ops team again.

**How you measure the function.** Not tickets closed. Use: SLO coverage of tier-1 and tier-2 journeys; SLO attainment; pages per on-call shift; toil percentage (measured by sampling, not guessed); postmortem action follow-through; and the trend in repeat incidents.

**What great candidates add:**
- They name what they'll **not** do, and the mechanism that enforces it.
- They sequence by pain: the first deliverable is fewer, better pages, because that wins the on-call engineers.
- They make Product a partner from day one through the error budget policy (Q56).
- They plan the team's own sustainability: the SRE team's on-call load counts too.

**Red flags:**
- "SRE will take over on-call for all 40 services."
- A tooling-first plan ("first we buy an observability platform").
- No answer for how SRE scales beyond its headcount.

**Interviewer follow-up:** *Chandrakant's operations team has eight people. What happens to them?*

**Answer:** Most of the work they do is real and needed, and many of them know production better than anyone. Some move into the SRE team if they want to grow software engineering skills, with training and pairing. Some become the incident management and NOC function, which still exists. Some join platform engineering. What changes is that repetitive manual work is measured as toil and engineered away, rather than staffed. I'd design this with Chandrakant, not around him: he became a strong owner of the postmortem process in month 8.

**Interviewer follow-up:** *When does SRE take a service's pager?*

**Answer:** Only after a production readiness review: SLOs and burn-rate alerts, runbooks for every page, dashboards, tested rollback, a passing chaos experiment for each critical dependency, and an operational load under the agreed threshold for a month. And the arrangement is reversible: if the service's operational load stays above the threshold, the pager hands back to the development team until it's fixed. That's the Google "hand back the pager" principle, and it keeps incentives aligned.

---

### Q53. PulsePay has about 40 services. How do you roll out SLOs across all of them without drowning in dashboards and alerts?

**Short answer:** Don't start with 40 services; start with **user journeys**. Six or so journeys (checkout, payment links, payouts, refunds, merchant onboarding, the merchant dashboard) get user-facing SLOs that page. Tier-1 internal services get **dependency SLOs** measured from their callers, which ticket rather than page. Everything else gets a basic health SLI and no SLO until someone needs it. Define SLOs **as code**, generate alerts, dashboards and reports from that one definition, and attach an error budget policy.

**Full answer:**

```mermaid
flowchart LR
  subgraph journeys["User journeys, page"]
    J1["Checkout"]
    J2["Payouts"]
    J3["Payment links"]
    J4["Refunds"]
  end
  subgraph tier1["Tier-1 services, ticket"]
    S1["payments-svc"]
    S2["fraud-svc"]
    S3["merchant-api"]
  end
  subgraph code["SLO as code"]
    Y["slo.yaml per journey<br/>and per tier-1 service"]
  end
  Y --> G1["Burn-rate alerts"]
  Y --> G2["Grafana dashboards"]
  Y --> G3["Monthly reports"]
  journeys --> Y
  tier1 --> Y
```

**Tiering decides effort:**

| Tier | What | SLO | Alerting |
|---|---|---|---|
| **Journey** | What merchants and shoppers experience | Availability and latency, per journey | Multi-window burn-rate pages |
| **Tier 1** | Services on a journey's critical path | Dependency SLO, caller-measured, tighter than the journey | Burn-rate tickets; page only if the journey also burns |
| **Tier 2** | Important but not on a synchronous critical path | Optional, often one availability SLO | Tickets |
| **Tier 3** | Internal tools, batch reports | None; basic health checks | Business-hours tickets |

**SLO as code.** PulsePay uses one YAML file per SLO in each service's repository, in its own simple format (open specifications such as OpenSLO, and generators such as Sloth for Prometheus, exist too; check their current state before adopting). A generator turns each file into Bicep alert rules for Log Analytics or Prometheus rules for `amw-pulsepay`, a Grafana dashboard and a row in the monthly report. Shape only:

```yaml
slo:
  name: checkout-availability
  journey: checkout
  owner: team-checkout
  tier: journey
  objective: 99.9
  window: 30d
  sli:
    source: law-pulsepay-prod
    good: AppRequests | where AppRoleName == "checkout-api" and Name == "POST /checkout" and Success == true
    total: AppRequests | where AppRoleName == "checkout-api" and Name == "POST /checkout"
  alerting:
    page:
      - { long: 1h, short: 5m, burn: 14.4 }
      - { long: 6h, short: 30m, burn: 6 }
    ticket:
      - { long: 3d, short: 6h, burn: 1 }
  runbook: https://wiki.pulsepay.example/runbooks/checkout-availability
```

The burn-rate pairs are the Google SRE Workbook's recommended values for a 99.9% SLO, covered in [Chapter 5](#sre-burn-rate).

**Rollout order:** checkout and payouts first (already done by month 3), then the other journeys, then tier-1 dependency SLOs, then tier 2 on request. A team adopts an SLO by merging a file, not by building dashboards.

**What great candidates add:**
- They know SLOs are a **product decision**: Vidya and the merchant-facing teams agree the targets, SRE advises on feasibility (Q45).
- They review SLOs quarterly and expect to change them.
- They keep the number of paging SLOs small enough that each page is meaningful.
- They write SLIs from the caller's or user's point of view, never from inside the service alone.

**Red flags:**
- "Every service gets availability and latency SLOs at 99.99%."
- Hand-built dashboards and alerts per SLO.
- SLOs set by SRE alone.

**Interviewer follow-up:** *A team insists its internal batch service needs a 99.99% SLO. What do you say?*

**Answer:** I'd ask what happens to a user when it fails, and how quickly they'd notice. If a nightly batch can be rerun within the morning with no merchant impact, 99.99% is the wrong shape entirely: a freshness or completion SLO ("reports complete by 07:00 on 99% of days") fits better. Then I'd show the cost of 99.99%: about 4.3 minutes of downtime a month, which means multi-zone, fast rollback and on-call readiness for a service nobody uses at night. Usually the team picks a sensible target once they see it.

**Interviewer follow-up:** *How do you stop SLO definitions drifting from the real code paths?*

**Answer:** The SLI queries reference route names and role names, so a renamed endpoint makes the SLI's total drop towards zero. I alert on that: an SLO whose total event count falls by more than half compared with last week raises a ticket for the owning team. Contract tests in CI also check that the routes named in SLO files exist in the service.

---

### Q54. Anjali is burnt out. Talk to me about the economics of on-call.

**Short answer:** On-call has real, measurable costs: interrupted work, lost sleep, slower delivery the next day, and attrition, which is the most expensive of all. Manage it like any budget: measure pages per shift, out-of-hours pages, time to acknowledge and the share of pages that were actionable; set targets (the Google SRE book suggests at most two incidents per 12-hour shift); size rotations so each person is on call a sustainable fraction of the time; compensate fairly; and spend engineering effort to remove the causes of pages. Every non-actionable page is a tax on your best people.

**Full answer:**

The economics, with illustrative numbers. In month 3, PulsePay's alert channel took about 400 alerts a night. Say 20 of those reached a phone, and each page costs an engineer about 30 minutes including getting back to sleep or back into focus. That's 10 hours a night of interrupted time, for perhaps one actionable incident. Over a year, even before the human cost, that's thousands of engineer-hours spent on noise.

The bigger costs don't show up in that sum: a tired engineer makes more mistakes the next day (the same people who then ship changes to `payments-svc`), and an engineer who leaves takes months of production knowledge with them. Anjali missing the real page in month 3 is the safety cost.

```mermaid
pie showData
  title Month 3 pages by outcome, one week, illustrative
  "Non-actionable, auto-resolved" : 61
  "Duplicate of another page" : 22
  "Actionable, cause alert" : 9
  "Actionable, user impact" : 3
```

**Targets PulsePay adopted** (based on the Google SRE book's guidance and adapted):

| Measure | Target |
|---|---|
| Pages per 12-hour shift | At most 2 incidents on average; anything above triggers review |
| Share of pages that were actionable | Above 80% |
| Out-of-hours pages per person per month | Tracked and trended; reviewed monthly |
| Rotation size | At least 6 to 8 engineers per rotation, so each person is on call one week in six or more |
| Time on call | At most 25% of an engineer's time; total operational work at most 50% |
| Compensation | An on-call allowance plus time off after any night with a page (PulsePay policy; follow local law and contracts) |

**Making rotations sustainable.** PulsePay is UK and EU, mostly in one time zone, so "follow the sun" isn't available. Options: split primary and secondary on-call so the secondary rarely gets woken; split by journey (checkout versus payouts) once each has enough people; and push non-urgent alerts to business hours. The biggest lever is still the alert design: once alerts paged only on SLO burn (Chapter 5), Anjali's weeks went from dozens of pages to two or three.

**Spending the budget.** Treat page reduction as engineering work with a return: a team whose service caused more than its share of pages gets reliability work prioritised in its next sprint, by the error budget policy. Toil that recurs is automated. Every page has a runbook, and every runbook-less page triggers a near-miss review.

**What great candidates add:**
- They quantify it, even roughly, and talk about attrition as a cost.
- They know the safety argument: alert fatigue causes missed real pages.
- They treat on-call health as a leading indicator of incidents.
- They mention compensation and local employment rules without pretending to be HR.

**Red flags:**
- "On-call is part of the job." True, and irrelevant to whether it's sustainable.
- Solving burnout with a bigger rotation alone, without reducing noise.
- No measurement of actionability.

**Interviewer follow-up:** *Leadership says the on-call allowance is too expensive. How do you respond?*

**Answer:** With the comparison: the allowance against the cost of replacing one experienced engineer (recruitment, months of ramp-up, lost production knowledge), and against the incident cost of a missed page like Anjali's in month 3. Then I'd offer to reduce the cost the right way: fewer pages means fewer time-off days. If the allowance is cut while pages stay high, the cost reappears as attrition.

**Interviewer follow-up:** *One engineer gets paged far more than the others. Why, and what do you do?*

**Answer:** Possible causes: their rotation covers a noisier service or time slot (end of month, batch windows), they're the one who acknowledges first and becomes everyone's escalation point, or they're being pulled in informally because they know a system best. I'd look at the data (pages by person, by service, by hour) and fix the system: rebalance coverage, document the knowledge they hold so others can respond, and make sure escalation goes through the rotation, not to their personal phone.

---

### Q55. Should PulsePay use AIOps or the Azure SRE Agent? What are the trade-offs?

**Short answer:** Use AI assistance where it's cheap to verify and expensive for a human to do quickly: summarising an incident, gathering context, writing and running read-only KQL, correlating alerts with recent changes and suggesting runbook steps. Be careful where it acts: anything that changes production should need human approval, run under a narrowly scoped identity and be fully audited. The **Azure SRE Agent** is generally available (announced March 2026, billed in Azure Agent Units, with a 30-day trial); evaluate it by replaying past incidents and measuring time to correct diagnosis and the rate of wrong suggestions, not by a demo.

**Full answer:**

What AI assistance can do well in operations, today:

- **Context gathering:** pull the alert, the recent deployments, the relevant dashboards and the last similar postmortem into one summary.
- **Query writing:** draft KQL for a question ("which dependency slowed down in slow checkout traces?") and run it read-only.
- **Correlation:** group alerts by time and topology, and point out a change that preceded the symptoms.
- **Communication drafts:** a status page update or an incident summary for Ashwini to edit.
- **Toil:** routine diagnostics that follow a runbook.

What it can get wrong: plausible but incorrect causes (especially when telemetry is incomplete, as in Q50), confident summaries that miss the second failure (Q51), and actions with a blast radius the model doesn't understand.

```mermaid
quadrantChart
  title Where to let an AI agent act
  x-axis Low blast radius --> High blast radius
  y-axis Hard to verify --> Easy to verify
  quadrant-1 Suggest, human approves
  quadrant-2 Let it act
  quadrant-3 Suggest with evidence
  quadrant-4 Keep humans in charge
  Summarise incident: [0.1, 0.85]
  Run read-only KQL: [0.15, 0.75]
  Restart one pod: [0.35, 0.7]
  Roll back a deploy: [0.6, 0.65]
  Root cause statement: [0.3, 0.2]
  Region failover: [0.95, 0.4]
  Change alert rules: [0.7, 0.3]
```

The **Azure SRE Agent** is Microsoft's managed agent for this. Its general availability was announced in March 2026; it's billed in Azure Agent Units and a 30-day trial was added in August 2026. Some Learn pages still describe it as preview, which appears stale. Its exact capabilities, supported data sources, action modes and permission model change quickly, so check the current docs before designing around any specific feature.

How PulsePay would adopt it (or any similar tool), safely:

```mermaid
sequenceDiagram
  autonumber
  participant AL as Burn-rate alert
  participant AGT as SRE agent
  participant LA as law-pulsepay-prod
  participant OC as On-call engineer
  participant AKS as AKS and pipelines
  AL->>AGT: Checkout p99 burn, 14.4x
  AGT->>LA: Read-only queries, latency decomposition, recent changes
  LA-->>AGT: payments-svc gap before SQL spans, deploy at 11.02
  AGT->>OC: Summary, evidence links, suggested rollback
  OC->>OC: Check the evidence
  OC->>AGT: Approve rollback of payments-svc
  AGT->>AKS: Roll back using a scoped identity
  AGT->>LA: Log every query and action
```

Guardrails:

1. **Read-only by default.** The agent's identity has Log Analytics Reader and similar roles. Write actions need a separate, scoped identity and explicit human approval per action.
2. **Evidence, not conclusions.** Every suggestion links the queries and traces it's based on, so the human can verify quickly.
3. **Evaluation before trust.** Replay 20 past PulsePay incidents (the blackout, the month-6 SEV1, the month-9 lock) and score: did it find the right cause, how fast, and how often was it confidently wrong?
4. **Cost and data.** Agent units cost money per use; watch it like any other bill with Aparna. And check where the agent processes data, against the residency design (Q42).
5. **Skills.** Keep humans practised. GameDays still run without the agent sometimes, so the team can diagnose when it's unavailable or wrong.

**What great candidates add:**
- They separate **diagnosis assistance** from **autonomous action**, and allow autonomy only for low-blast-radius, easily verified actions.
- They propose a concrete evaluation (replay past incidents) and a metric (time to correct diagnosis, false-lead rate).
- They mention that AI makes telemetry quality **more** important, not less: an agent reasoning over broken traces will be confidently wrong.
- They hedge product capabilities and say what they'd verify.

**Red flags:**
- "AIOps will replace on-call."
- Giving an agent Contributor on the production subscription.
- Rejecting it outright without evaluation. Used carefully, it can cut minutes from every incident.

**Interviewer follow-up:** *The agent suggested the wrong root cause during a SEV1 and the on-call engineer followed it for 20 minutes. Whose fault is that?*

**Answer:** It's a system problem, and the postmortem should treat it that way. Why was the suggestion persuasive: did it link evidence, or just assert? Did the engineer have the time and the tools to verify it? Did the incident commander's process include "verify the hypothesis before acting"? Actions might be: require evidence links in every suggestion, add the incident to the agent's evaluation set, and train responders to treat agent output as a hypothesis. Same principle as Mandar's config change: the question is what made the wrong action reasonable at the time.

**Interviewer follow-up:** *Would you let it auto-remediate anything?*

**Answer:** Yes, for a short list of actions that are low-risk, reversible and already automated in runbooks: restarting a single stuck pod, scaling out a queue consumer within limits, capturing a memory dump. Each with a rate limit, an audit log and a kill switch. Not rollbacks of shared services, not failovers, not alert rule changes.

---

### Q56. Vidya wants daily releases. Chandrakant wants a deploy freeze. You're in the room. How do you negotiate reliability against velocity?

**Short answer:** Turn the argument into an agreement made **before** the next incident: an **error budget policy**. The SLO defines how much unreliability is acceptable; while budget remains, teams ship as fast as they like; as budget runs low, risky changes need more care; when it's exhausted, the team shifts to reliability work until it recovers. Then show both of them that the real conflict is smaller than it looks: the practices that make releases safer (small changes, canaries for code **and** config, fast rollback) also make them faster. The DORA research has found for years that speed and stability tend to improve together.

**Full answer:**

The month-2 war, which the story covers: Vidya ("ship faster, competitors release daily") versus Chandrakant ("freeze deploys, every release breaks something"). Both are right about something. Vidya is right that slow, big releases are risky and expensive. Chandrakant is right that PulsePay's releases, in week 1, were unsafe. Neither of their solutions addresses the actual cause: changes were shipped without progressive delivery, measured against the wrong signals.

**The error budget policy** (agreed by Sharad, Vidya, Chandrakant and the service owners, and published):

```mermaid
stateDiagram-v2
  [*] --> Healthy
  Healthy --> Caution: under 50 percent of budget left
  Caution --> Healthy: budget recovers above 50 percent
  Caution --> Restricted: under 25 percent left
  Restricted --> Caution: back above 25 percent
  Restricted --> Frozen: budget spent
  Frozen --> Recovering: budget positive, fixes landed
  Recovering --> Healthy: 7 days with burn rate under 1
```

| State | What it means for releases |
|---|---|
| **Healthy** (more than 50% left) | Ship daily through the normal pipeline, with canaries and automatic rollback |
| **Caution** (25 to 50% left) | Changes to payment logic need a second reviewer and a longer canary; one reliability item per sprint |
| **Restricted** (0 to 25% left) | Only low-risk changes and reliability fixes, plus features with Sayali's sign-off |
| **Frozen** (budget spent) | Only reliability fixes, security patches and legally required changes for the affected service; postmortem actions jump the queue |
| **Recovering** | As Restricted, until 7 days of burn rate under 1 |
| **Exception** | Vidya may override a freeze twice a quarter for a business-critical release, in writing, with Sharad's agreement and extra safeguards |

What makes this work:

- **It's agreed in calm times.** Nobody argues the policy during an incident; they apply it.
- **It's per service or journey,** so `payout-worker` burning its budget doesn't freeze `merchant-api`.
- **Attribution matters** (Q45): budget burned by a card-network outage triggers acquirer work, not a freeze on PulsePay's own teams.
- **It gives Vidya speed** while there's budget, which is most of the time, and gives Chandrakant a **hard, objective trigger** for slowing down instead of a feeling.

**The deeper argument: safety enables speed.** Show the before and after with PulsePay's own numbers (illustrative): after config changes moved to progressive delivery and burn-rate-based automatic rollback (PM-2026-001, actions A4 and A6), deployment frequency rose from about twice a week to several times a day, while change-failure rate fell and time to restore dropped from tens of minutes to a few.

```mermaid
flowchart LR
  A["Smaller changes"] --> B["Canary for code<br/>and config"]
  B --> C["Fast automatic<br/>rollback"]
  C --> D["Less budget burned<br/>per bad change"]
  D --> E["More budget left<br/>for shipping"]
  E --> F["More frequent,<br/>smaller releases"]
  F --> A
```

That's the pattern the DORA research has reported across thousands of organisations: elite performers deploy more often **and** fail less.

**How you run the meeting:**

1. Start from what each wants for the business: merchants getting features (Vidya), merchants not losing sales (Chandrakant).
2. Put the SLO and the budget on screen. "Here's how much unreliability merchants will tolerate. Here's how much we've used."
3. Propose the policy, and let them argue the thresholds, not the principle.
4. Name the investments that reduce the trade-off (progressive delivery, feature flags, faster rollback), and ask Vidya to sponsor one of them, since it buys her speed.
5. Agree to review the policy after one quarter with data.

**What great candidates add:**
- They frame the error budget as **permission to take risk**, not only a brake.
- They talk money: what a minute of checkout downtime costs merchants, and what a delayed feature costs.
- They know the DORA metrics (deployment frequency, lead time, change-failure rate, time to restore) and use them as the shared scoreboard.
- They make sure the policy has an exception path, so it doesn't get bypassed informally.

**Red flags:**
- Taking a side: "SRE says freeze" or "SRE says ship".
- A policy nobody with authority has signed.
- Freezes triggered by feelings or by a single bad day rather than budget data.

**Interviewer follow-up:** *Budget is exhausted on checkout, and Vidya has a contractual launch for a large merchant next week. What happens?*

**Answer:** That's exactly what the exception path is for. Sharad decides, with the data: how much budget is overspent, what's causing the burn, and how risky the launch change is. Often the answer is "ship the launch behind a feature flag for that merchant only, with a canary and an explicit rollback plan, while the team keeps working on the reliability fixes". The policy keeps the decision visible and owned, instead of an informal "just this once" that becomes the norm.

**Interviewer follow-up:** *Chandrakant says: "Error budgets mean we're planning to fail." How do you answer?*

**Answer:** We're planning for the failures that will happen anyway, and deciding in advance how much we'll accept. 100% isn't achievable, and chasing it costs speed and money for improvements merchants can't notice. A 99.9% target says "43 minutes a month is the most we'll accept", which is stricter and clearer than "never fail", which nobody can measure or meet. The budget also protects his team: when it runs out, reliability work wins by policy, not by argument.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| High latency, low CPU, low DTU, no errors: first thought? | Requests are waiting, not working; find the queue |
| Little's law? | In-flight requests = throughput × latency |
| USE method? | For each resource: utilisation, saturation, errors |
| Why can't you tail-sample across regions? | Tail sampling needs every span of a trace in one Collector |
| Burn rate of 2% errors in a 5% slice, 99.9% SLO? | 1, so only the 3-day ticket alert sees it |
| Fast-burn page thresholds for 99.9%? | 14.4 over 1 h and 5 m; 6 over 6 h and 30 m |
| What does moving a table to Auxiliary / Lake do to its alerts? | Stops them |
| Dead man's switch? | An always-firing alert watched by something outside the pipeline |
| Where should personal data be removed from telemetry first? | In the SDK, before it's ever exported |
| Serial availability of 99.95% × 99.9%? | About 99.85% |
| Chaos Studio status? | Not retiring; Workspaces and Scenarios generally available (November 2026); classic gets critical fixes only |
| Service-direct vs agent-based fault? | Control plane vs an agent inside the VM |
| What must every chaos hypothesis include? | A "because" naming the mechanism under test |
| Error-budget fraction at risk for a 20-minute experiment on 10% of traffic, 99.9%? | About 4.6% |
| Google's on-call ceiling? | About two incidents per 12-hour shift; at most 25% of time on call |
| Azure SRE Agent status? | GA since March 2026, billed in Azure Agent Units; verify features in the docs |
| What does an error budget policy decide? | What happens to releases as the budget runs down |

## Where to go next

- Start with [the PulsePay story](#sre-story) for the cast and crisis map, and keep [the cheat sheet](#sre-cheatsheet) open for burn-rate and KQL snippets.
- For Q40 and Q50, read [Chapter 2, OpenTelemetry end to end](#sre-otel) and [Chapter 3, tracing across async boundaries](#sre-async-tracing).
- For Q45, Q53 and Q56, read [Chapter 4, SLIs, SLOs and error budgets](#sre-slos) and [Chapter 5, burn-rate alerting](#sre-burn-rate).
- For Q39, Q41 and Q42, read [Chapter 6, Azure Monitor architecture and cost](#sre-azure-monitor).
- For Q47 and Q48, practise every query in [Chapter 7, KQL for production forensics](#sre-kql) against a real workspace, with a timer.
- For Q51, Q52 and Q54, read [Chapter 8, incident command and on-call](#sre-incident-command).
- For Q43, Q44 and Q46, read [Chapter 9, blameless postmortems and chaos engineering](#sre-postmortems-chaos).
- Outside this track: the Azure track's [BCDR chapter](#az-bcdr), the System Design track's [multi-region chapter](#sd-multi-region), the Kubernetes track's [pod lifecycle chapter](#k8s-pod-lifecycle), and the Databases track's [concurrency chapter](#db-concurrency).
- Then do [Tier 1](#sre-interview-tier1) and [Tier 2](#sre-interview-tier2) as rapid-fire practice, one minute per answer, and run Q47 as a live mock with a friend playing the system.

## Sources

- Google, *Site Reliability Engineering* (O'Reilly, 2016), especially "Being On-Call", "Eliminating Toil", "Managing Incidents" and "Postmortem Culture": https://sre.google/sre-book/table-of-contents/
- Google, *The Site Reliability Workbook* (O'Reilly, 2018), "Alerting on SLOs" (multi-window, multi-burn-rate table) and "SRE Engagement Model": https://sre.google/workbook/alerting-on-slos/
- OpenTelemetry specification status and sampling: https://opentelemetry.io/docs/specs/status/ and https://opentelemetry.io/docs/concepts/sampling/
- OpenTelemetry Collector contrib processors (tail sampling, attributes, transform, redaction): https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/processor
- W3C Trace Context: https://www.w3.org/TR/trace-context/
- Microsoft Learn, Enable Azure Monitor OpenTelemetry (Microsoft OpenTelemetry Distro and Azure Monitor Distro): https://learn.microsoft.com/azure/azure-monitor/app/opentelemetry-enable
- Microsoft Learn, Log Analytics table plans: https://learn.microsoft.com/azure/azure-monitor/logs/logs-table-plans
- Microsoft Learn, Data collection transformations: https://learn.microsoft.com/azure/azure-monitor/essentials/data-collection-transformations
- Microsoft Learn, Query across workspaces and resources: https://learn.microsoft.com/azure/azure-monitor/logs/cross-workspace-query
- Microsoft Learn, Azure Monitor managed service for Prometheus: https://learn.microsoft.com/azure/azure-monitor/metrics/prometheus-metrics-overview
- Microsoft Learn, Azure Managed Grafana overview: https://learn.microsoft.com/azure/managed-grafana/overview
- Microsoft Learn, Alert processing rules: https://learn.microsoft.com/azure/azure-monitor/alerts/alerts-processing-rules
- Kusto docs, `series_decompose_anomalies`, `make-series` and `diffpatterns`: https://learn.microsoft.com/kusto/query/series-decompose-anomalies-function, https://learn.microsoft.com/kusto/query/make-series-operator and https://learn.microsoft.com/kusto/query/diffpatterns-plugin
- Microsoft Learn, What is Azure Chaos Studio?: https://learn.microsoft.com/azure/chaos-studio/chaos-studio-overview
- Chaos Studio Workspaces and Scenarios preview (AZ567184) and `az chaos` CLI preview (AZ567225): https://mc.merill.net/message/AZ567184
- Azure SRE Agent general availability announcement (March 2026): https://techcommunity.microsoft.com/blog/appsonazureblog/announcing-general-availability-for-the-azure-sre-agent/4500682
- Microsoft Learn, .NET built-in metrics (System.Net and runtime): https://learn.microsoft.com/dotnet/core/diagnostics/built-in-metrics
- Microsoft Learn, `sys.dm_exec_requests`: https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-views/sys-dm-exec-requests-transact-sql
- Prometheus documentation, relabelling and Alertmanager inhibition: https://prometheus.io/docs/prometheus/latest/configuration/configuration/ and https://prometheus.io/docs/alerting/latest/configuration/
- Brendan Gregg, the USE method: https://www.brendangregg.com/usemethod.html
- DORA research programme: https://dora.dev/
- Principles of Chaos Engineering: https://principlesofchaos.org/
