---
title: Interview bank · Tier 3, multi-region observability, chaos and live outage forensics
track: Observability and SRE
date: 2026-12-02
summary: Eighteen SRE scenarios at principal (very senior) level (Q39 to Q56). They cover workspace layout across regions, joining traces across regions, monitoring the monitoring, data residency, chaos programmes, failover drills, SLOs for dependencies, resilience scorecards, five rounds of finding the cause of live outages (including a hidden p99 bottleneck) and building an SRE team. Each answer has PulsePay diagrams, KQL, red flags and hard follow-up questions.
---

A riddle. The processors, the memory and the database are all under 30%. There isn't one error. And still, people wait at the checkout. What are they waiting for?

That's Q47, one of eighteen scenarios for the last round of an interview. Practise them, and you can say where you look first, what you don't build, and how you'd notice that you're wrong.

## Learning objectives

After reading this page, you'll be able to:

- Design observability for several regions with data residency rules
- Plan chaos experiments and a region failover drill
- Find the cause of a live outage step by step
- Set SLOs across dependencies and many services
- Explain how you would build an SRE function and keep on-call healthy

## In short

[Tier 1](#sre-interview-tier1) checked that you know what a span, an SLI and a `summarize` are. [Tier 2](#sre-interview-tier2) checked that you can choose a sampling method, write a burn-rate alert and run an incident. Tier 3 checks something harder: **can you be trusted with the reliability of a whole platform**, across regions, teams and budgets?

And can you stay calm and fast when the dashboards give you a wrong picture?

These 18 questions (Q39 to Q56) are what a principal SRE, a staff observability engineer or an SRE manager gets in a final round. Some are design questions. Some are live fault finding, where the interviewer acts as the system and gives you symptoms.

Some are about people and money. There is rarely one right answer, but some answers are clearly better than others. The difference is almost always **judgement**.

Every answer uses **PulsePay**, the UK and EU payments platform from this track. It has about 40 microservices on AKS and Azure Container Apps, Service Bus and Event Hubs, Azure SQL, Cosmos DB and Azure Managed Redis.

Its checkout SLO is 99.9% availability per 30 days with p99 under 800 ms. It has a year of incidents behind it, from the week-1 blackout to the month-8 rewrite of the postmortem.

The questions are in four parts:

- **Part A**, multi-region observability (Q39 to Q42)
- **Part B**, chaos and resilience (Q43 to Q46)
- **Part C**, live outage forensics (Q47 to Q51)
- **Part D**, organisation and ways of working (Q52 to Q56)

For this page, PulsePay has grown. UK merchants are served from **UK South** (with **UK West** for disaster recovery, DR). EU merchants are served from **West Europe** (with **North Europe** for disaster recovery). Card authorisation is still only in UK South. The production Log Analytics workspace `law-pulsepay-prod` is in UK South.

## How principal-level SRE answers differ

A senior SRE knows how to build the dashboard, write the alert and run the query. A principal knows **which signals matter for this business, what they cost, how they fail, and who has to change their behaviour for any of it to work**.

Vikram, PulsePay's CTO, interviews every principal candidate himself, and says it like this:

> **Vikram:** "I don't need someone who can recite the burn-rate table. I need someone who can tell me where to look, in the first five minutes of a bad night. The same person must tell the board next morning why it won't happen again."

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Signals** | Adds more dashboards | Starts from the user journey and the SLO, and removes signals nobody acts on |
| **Forensics** | Checks CPU, memory and errors | Knows that "everything is green" is a clue, decomposes latency into where time went, and reaches the answer in minutes |
| **Scale** | Designs for one region | Designs telemetry that survives the loss of a region and respects data residency (where data may be kept) |
| **Cost** | "Turn on everything, we'll tune later" | Prices every signal, picks sampling and table plans on purpose, and knows the bill's top five lines |
| **Failure** | Prevents failure | Expects failure, including failure of the observability pipeline itself, and tests recovery with chaos (planned faults) |
| **People** | Fixes it alone | Designs on-call, postmortems and incentives so the whole organisation gets more reliable |
| **Trade-offs** | "Reliability first" | Balances reliability against speed of delivery with error budgets, in the language of product and finance |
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

> **Aha!** Step 5 is what most separates principals from seniors in observability interviews. Every design you propose (a Collector layer, a workspace layout, an alert pipeline) is itself a system that can fail silently. It is a strong sign if you say how you would notice that failure before the interviewer asks.

### How these answers are scored

Interviewers at this level usually look for four things:

1. **Speed to the signal:** this is for fault-finding questions. Do you split up latency, check for full queues and look at recent changes in the first two minutes? Or do you wander through dashboards?
2. **Detail when asked:** when pushed, can you write the KQL or name the Collector processor? Can you explain why waiting on a lock does not show in DTU (database load units)?
3. **Cost and risk:** do you put a price on telemetry, chaos and spare systems, and say what you would choose not to do?
4. **Effect on the organisation:** do your answers change how teams behave, or only how one dashboard looks?

Each question below has a **Short answer**, a **Full answer** with PulsePay diagrams, **What great candidates add**, **Red flags**, and two or three **Interviewer follow-up** questions with answers. The KQL runs on the workspace-based Application Insights tables (`AppRequests`, `AppDependencies`, `AppTraces`, `AppExceptions`) in Log Analytics.

---

## Part A · Multi-region observability

### Q39. PulsePay is launching an EU stack in West Europe. Today all telemetry goes to one workspace in UK South. Design the observability topology for two regions, two DR regions and two data-residency zones.

"UK South is gone," says Vikram. "How do you find out?"

"I get an alert," says the candidate.

"And where does the alert live?"

It's quiet for a moment. "In UK South."

> **The idea:** Where data is stored and where you look at it are separate choices. Keep raw data in its own zone and join the views on top.

**Short answer:** Separate **where data is kept** from **where you view it**.

- Keep raw telemetry (logs, traces, Prometheus metrics) in the residency zone where it is created. Use one Log Analytics workspace and one Azure Monitor workspace per zone, with workspace-based Application Insights per zone and environment.
- Build the single view on top with queries across workspaces. Use one Grafana instance with a data source for each workspace. Add a small set of **summarised SLO metrics without personal data** that may be sent to one central place.
- Run alerts close to the data, in each zone.
- Design for losing a region: telemetry for UK South must not depend only on UK South.

**Full answer:**

Start with the limits, ordered by how strict they are:

1. **Residency.** Data about EU merchants and shoppers should stay in the EU unless the data protection officer (DPO) agrees otherwise. Telemetry holds more personal data than people expect: IP addresses, email addresses in URLs, merchant names in log messages.
2. **Survival.** The point of a DR region is that UK South can be lost. If every alert, dashboard and log lives only in UK South, losing UK South leaves you unable to see at the moment you most need to.
3. **Ease of use.** On-call engineers need one place to start, not six portals.
4. **Cost.** Copying everything everywhere doubles the bill. [Chapter 6](#sre-azure-monitor) covers table plans and DCR filtering; this design must not undo that work.

The options:

| Option | Residency | Survives region loss | One pane of glass | Cost |
|---|---|---|---|---|
| **One central workspace** (today) | Fails for EU data | No | Yes | Lowest |
| **One workspace per region** (four) | Yes | Partly; the DR region's workspace is cold until failover | Needs cross-workspace queries | Medium |
| **One workspace per residency zone**, in the main region of each zone, plus a plan for resilience | Yes | With replication, or sending key signals to two places | Queries across workspaces, Grafana | Medium |
| **Send everything twice**, to two regions per zone | Yes | Yes | Yes | About double the ingestion |

The advice is the third option, plus sending a few key signals to two places:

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

Main design choices:

- **Collector gateways in each region.** Every region has its own OTel Collector gateway layer, so the services of one region never depend on another region's Collector. Each gateway sends to the workspace of its zone. The DR region's gateway runs ready at small size, so it can take over when traffic moves.
- **Application Insights per zone and environment**, workspace-based (the classic resources are retired). So `checkout-api` in the UK and `checkout-api` in the EU are separate components, with `cloud.region` set as a resource attribute. Use the same `service.name` in both, so queries and dashboards are the same.
- **Views across workspaces.** On-call engineers start in Grafana (`amg-pulsepay`, Standard tier; Essential is deprecated) with one data source per workspace. Or they start in a workbook that combines both workspaces:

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

  Cross-workspace queries send results to the person who queries; they do not copy data between workspaces. Whether a UK engineer may see EU data is a question for the DPO, not for Azure. Usually it is allowed for operational work, with access controls and an audit record, but ask.

- **Alerts run in each zone.** Burn-rate alerts for EU checkout query the EU workspace; UK alerts query the UK workspace. An alert across zones exists only for global SLOs, built on summarised metrics.
- **Survival.** For the UK zone, PulsePay protects three things against the loss of UK South:
  1. **Alerts on user-facing SLIs**, from synthetic (test) checks that run outside Azure's UK South region and from Front Door metrics, which are global.
  2. **The ability to see UK West's telemetry**, because UK West's gateway writes to a workspace that can still be reached.
  3. **Recent logs** for the incident. Log Analytics has a workspace replication (copy) feature for this. Check the current docs for its status, which tables and regions it supports, and how ingestion and queries switch over. Where it does not fit, send only the small, critical signals (SLO metrics, error logs) to a second workspace in the DR region as well.

> **Watch out!** The classic mistake is to build a great DR plan for the application and forget something. The Collector gateway, the workspace, Grafana and the alert rules are all in the main region.
> Your first region drill should ask: "what can we still see?"

**What great candidates add:**
- They treat the **residency boundary** as the unit, not the region, and explain why the DR region in a zone can write to that zone's workspace.
- They keep **alert checks close to the data** and explain that alert queries across workspaces are slower, cost more and create a link between zones.
- They mention that managed Prometheus stores data in the region of the Azure Monitor workspace, so the EU needs its own, and that Grafana can query several.
- They work out the cost. A workspace per zone adds a small fixed cost. Sending only SLO metrics and error logs twice adds perhaps a few percent of ingestion (illustrative), not 100%.

**Red flags:**
- "One central workspace, it's simpler." It is, until the DPO or the regulator asks.
- "One workspace per microservice." That is 80 workspaces, queries across services that do not work, and very hard management.
- No answer for "UK South is down; what can you see?"

**Interviewer follow-up:** *Why not just send everything from both zones to one workspace in the EU? The EU is stricter, so UK data there is fine.*

**Answer:** By law, it might be allowed to keep UK data in the EU. The UK and the EU have an adequacy arrangement. It treats each other's data protection as good enough. But check with the DPO, because such decisions can change.

Technically, it makes UK operations depend on one EU region. It adds delay between regions and network charges for every UK span. A West Europe outage would blind both zones at once. Residency is one reason to separate; limiting the effect of failures is the other.

I would keep the zones separate and combine only the view.

**Interviewer follow-up:** *How do you stop the two zones' dashboards and alerts drifting apart?*

**Answer:** Everything is code. Dashboards are Grafana JSON in Git, alert rules are Bicep with the workspace as an input value, and the same module is released to both zones. CI builds both and compares them.

Any difference that is not an input value (workspace, region, limits scaled to traffic) fails the build. I also run a weekly query that lists alert rules by name in both zones and marks any rule that exists in only one.

---

### Q40. An EU shopper's checkout crosses Front Door, `checkout-api` in West Europe, `payments-svc` in UK South and then a payout through Service Bus. The trace arrives in two workspaces and is broken in the middle. How do you stitch cross-region traces?

> **The idea:** A trace stays whole only if one trace ID and one sampling decision travel across every step, in every region.

**Short answer:** Make sure one **trace ID** survives every step:

- W3C `traceparent` over HTTP;
- the message's application properties over Service Bus;
- span links where one message leads to several.

Make sure the **sampling decision** is the same across regions. Use parent-based sampling everywhere, so a later region follows the earlier decision. Then **query by trace ID across workspaces**.
A break in the middle is usually one of three things. A step does not pass on context, a region samples on its own, or a tail-sampling layer saw only half the trace.

**Full answer:**

Here is the path, with the places where context can be lost:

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

The telemetry of each region goes to the workspace of its own zone. So the spans for one checkout are in `law-pulsepay-eu-prod` (the `checkout-api` spans) and `law-pulsepay-prod` (the `payments-svc` and `payout-worker` spans). That is correct by design. Joining them ("stitching") is a query problem, as long as the IDs match:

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

The end-to-end transaction view in Application Insights can also show telemetry from several Application Insights resources if you can read all of them. Check the current docs for how it finds items in other resources.

When the trace is broken, find out what kind of break it is:

1. **Context break.** One step starts a new trace ID. Sign: the later spans exist, with a different `OperationId`, and their first span has no parent. Common causes: a client library without instrumentation, an SDK version that does not write context into Service Bus application properties, or a proxy that removes headers. Front Door passes request headers on, but check any custom rules or an API gateway in the path. Passing context through queues is covered in [Chapter 3](#sre-async-tracing).
2. **Sampling break.** The IDs match, but the spans of one region are missing. Sign: `checkout-api` spans exist for 5% of traces; `payments-svc` spans exist for a different 5%. For example, if each side keeps 5% by its own luck, only 1 checkout in 400 is complete. Cause: each region uses its own **ratio** sampler and ignores the parent's decision, or uses a different ratio. Fix: **parent-based** samplers everywhere, so only the first service decides, and the decision travels in the `traceparent` flags.
3. **Tail-sampling break.** Both regions run tail sampling in their own Collector gateways. The EU gateway sees the `checkout-api` half of a trace, the UK gateway sees the `payments-svc` half, and each decides alone. A trace that is slow because of `payments-svc` is kept in the UK and dropped in the EU.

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

Tail sampling needs all spans of a trace in one place. Inside a region, you get that with a load-balancing exporter that sends by trace ID to the same tail-sampling Collector. **Across regions, you cannot**, unless you send every span to another region before deciding. That breaks residency and costs a lot.

PulsePay's answer mixes both:

- **Head sampling at the first service**, parent-based everywhere, at 10% for checkout. This gives complete, consistent traces for a known share.
- **Tail sampling inside each region** to keep *extra* local spans for errors and slow requests, accepting that these may be partial traces. Mark them with an attribute (`sampling.reason = "tail-local"`) so nobody expects a complete trace.
- **Pass a "keep" hint onwards** for interesting requests. When `checkout-api` sees a risky pattern (for example, a retry), it can set the sampled flag before it calls the next service. Then the rest of the path is kept. This is head sampling with a smarter first decision, and it works across regions.

**What great candidates add:**
- They separate **keeping the same ID** (context passing) from **keeping all the data** (sampling), and find which one broke before they fix anything.
- They know tail sampling works per Collector, and explain the load-balancing exporter for consistency inside one region.
- They put `cloud.region` and `deployment.environment` on the **resource**, not on each span, to keep cost down and queries simple.
- They mention **span links** for fan-out (one message leading to many) and batch processing, where the processing of one message relates to many traces.

**Red flags:**
- "Send all spans to one central Collector to do tail sampling." Residency, cost, delay and a single point of failure in one sentence.
- "Raise sampling to 100% so we stop losing traces." That's the week-3 bill.
- Not knowing that a different trace ID downstream means propagation, not sampling.

**Interviewer follow-up:** *The Service Bus hop shows the payout-worker span with a different trace ID roughly half the time. What's going on?*

**Answer:** "Half the time" suggests there are two groups of senders or receivers. Likely causes:

- two versions of the sending code (old `payments-svc` replicas still running, or two code paths, one using an older Service Bus SDK that writes only `Diagnostic-Id`);
- two kinds of receivers (a processor that reads the context and a batch receiver that does not).

I would split the data by `AppRoleInstance` and by SDK version, which are in the resource attributes, and compare. For batch receive, the correct model is one span link per message, not a parent. So "a different trace ID with a link" may be correct, and the query should follow links.

**Interviewer follow-up:** *Your EU DPO says trace IDs crossing into the UK workspace is a personal data transfer. Is it?*

**Answer:** A random 128-bit trace ID alone is not personal data. It can be linked to a person if the spans of the same trace hold personal data in either zone. The design keeps personal data out of span attributes (Q42), so the UK spans hold only a trace ID, service names, durations and status.

I would write down this analysis for the DPO instead of just stating it. I would also check whether any UK span carries values copied from the EU request, such as an email address in a URL. That is the real risk.

---

### Q41. How do you know your observability pipeline is working? Design the monitoring for the monitoring.

> **The idea:** If your monitoring fails, silence can look like health. So the telemetry pipeline needs its own checks that don't depend on itself.

**Short answer:** Treat the telemetry pipeline as a production service with its own SLOs:

- **freshness** (how old the newest data is);
- **completeness** (how much of what was sent arrived);
- **alert path works** (would a page really reach a person).

Measure each with **independent** signals. Use the Collector's own metrics and the arrival delay from `ingestion_time()`. Use a **synthetic canary trace** (a test request) whose arrival you check. Use a **dead man's switch**: an alert that always fires as a heartbeat, watched by something outside the pipeline.

**Full answer:**

The observability pipeline is the one system whose failure looks like success. A broken exporter creates no errors on your dashboards; it creates **no data**. "No errors" and "no data" look the same on a success-rate panel that divides zero by zero.

PulsePay learned this in week 1, when a Grafana panel that timed out was read as "no problems".

Where things fail, and what catches each failure:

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
| Collector dropping data | Memory limiter refusing, send queue full | Collector's own metrics: refused, dropped and failed-to-send counts, queue size |
| Ingestion delay | Platform ingestion latency | `ingestion_time() - TimeGenerated` percentiles |
| Ingestion stopped by a rule | Daily cap reached; a table moved to Auxiliary / Lake (its alerts stop) | `_LogOperation` and the `Operation` table; a weekly check of table plans against alert rules |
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

Remember that the canary only tests a service if the canary request passes through it. Its traces must not be sampled away (a tail-sampling rule on `canary.id`, like the tagging of experiments in [Chapter 9](#sre-postmortems-chaos)).

For example, there are 1,440 canaries a day. When one of them is late, that's bad luck. When 300 are late, somebody has stopped sending.

**Testing the alert path** with a dead man's switch:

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

"How do you know that the night guard is awake?" asks Kiran.

"The guard rings me every hour," says the candidate. "The night without a call is the night when I get up."

The query of the watchdog rule always returns a row (for example, a count of `Heartbeat` or `AppRequests` records greater than zero). If the workspace, the alert engine, the action group or the webhook breaks, the heartbeats stop.

An **independent** service (a different company, or at least a different region and subscription) then pages someone. Prometheus has the same pattern: an always-firing "Watchdog" alert sent to an external dead man's switch.

Collector self-monitoring: the Collector offers its own metrics (accepted, refused and dropped items for each receiver and processor, send failures and queue size of each exporter). Metric names have changed between Collector versions, so check the names your version creates before you write alerts.

Manoj scrapes them into `amw-pulsepay` and alerts on (a) any lasting refused or dropped items, and (b) an exporter queue more than 80% full for 5 minutes.

**What great candidates add:**
- They state the pipeline's SLOs: for example, 99% of spans can be queried within 3 minutes, and 99.9% of spans that pass sampling arrive.
- They insist that the dead man's switch lives somewhere that fails separately (a **different failure domain**).
- They remember the Auxiliary / Lake trap: moving a table to that plan stops its alerts, so a check must compare alert rules with table plans.
- In every SLI query they separate "no data" from "zero errors": they return null (and alert) when the request count is zero.

**Red flags:**
- Monitoring the Collector with the Collector, and nothing else.
- No test of the paging path since it was set up.
- "Azure Monitor is a managed service, it doesn't fail." Managed services have incidents too, and your setup of them certainly does.

**Interviewer follow-up:** *Your canary completeness drops to 80% but the SLIs that customers feel look normal. What do you do?*

**Answer:** Treat it as a weakened observability system, not a customer incident. First check which service is missing from the incomplete canaries. If it is always the same one, it is that service's sending path (connection string, SDK, node agent).

If it is random, it is the Collector or ingestion (refused items, full queue, ingestion delay). The customer SLIs that "look normal" may be wrong in the same way. So I would compare them with an independent source, such as Front Door metrics or the card processor's success counts.

I would also tell the on-call engineer that alerts may not be reliable until it is fixed.

**Interviewer follow-up:** *What's the cost of all this meta-monitoring?*

**Answer:** Small. One canary per minute per user journey is a few thousand traces a day. The watchdog is one alert rule.

The Collector's metrics are a few hundred series. Compared with the cost of one unseen blind spot during an incident, it is almost nothing. The real cost is attention: these alerts must go to the platform team, not to the general on-call rota, or they become noise.

---

### Q42. EU and UK regulators, and your own DPO, care about personal data in telemetry. Design for data residency and privacy in PulsePay's observability.

> **The idea:** Personal data you never collect can't leak. Add more filters further along as a safety net.

**Short answer:** The cheapest personal data to protect is data you never collect.

- **Allow only listed fields** into telemetry, in the SDK.
- Remove and hash values at the **Collector**.
- Use **DCR transformations** as the last defence.
- Keep raw telemetry in its residency zone, and let only summarised metrics without personal data leave it.
- Control access by table and resource, and keep data as short a time as you need.

Deleting a person's data from logs (erasure requests) is painful, so design so that you rarely need to.

**Full answer:**

Personal data gets into telemetry in ordinary ways. Examples: a URL with an email address in the query part, or an exception message that includes a cardholder name. Also a log line that writes a whole request body, a `user.id` attribute that is really an email, or a client IP address.

Payments adds card data rules: full card numbers must never appear in logs at all.

PulsePay has layers of control from source to storage:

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

**1. In the service.** OpenTelemetry HTTP instrumentation can record the full URL. Set it to drop or hide query strings, and never record request or response bodies by default.

Use stand-in identifiers (a merchant ID, a random shopper token) instead of emails. Put the allowed list in a shared library, so 40 services do not each make their own.

**2. At the Collector.** A safety net for the mistakes that will still happen:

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

The redaction processor in the Collector contrib distribution is another way to allow only listed attributes. Check the current docs for processor names and OTTL functions in your Collector version.

**3. At ingestion.** A DCR transformation is the last chance before data is stored. It is a KQL statement that runs on each incoming record:

```kusto
source
| extend Message = replace_regex(Message, @"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", "[email]")
| project-away ClientIP
```

DCR transformations support only part of KQL, and multi-stage transformations are in preview. Check the docs for which tables and operators are supported.

**4. In storage.** Use a workspace for each residency zone (Q39). Give access by role. Most engineers get access to the data of their own services. Only a small group can query the raw `AppTraces` table where log text is kept.

How long data is kept is set per table: detailed logs for a short time, SLO metrics for a long time.

**Erasure requests.** Log Analytics has a purge API to remove data about a person. But it is slow, heavy and meant for exceptional cases. Check the current docs for its limits. If your design depends on purging telemetry often, the design has failed.

Stand-in IDs help: the link from the token to the person is in the application's database, where deleting is normal. Once the link is gone, the telemetry no longer identifies anyone.

The wider system design for residency and sovereignty (which laws apply to data) is in the System Design track's [data residency and sovereignty section](#sd-multi-region/h-data-residency-and-sovereignty).

**What great candidates add:**
- They say **"collect less"** before "clean more", and know the order of defences: SDK, Collector, DCR.
- They treat card data as a separate, stricter class: card numbers must never be logged at all, so masking is a safety net, not a plan.
- They mention that **exceptions** and **log text** are the biggest leak, not span attributes.
- They mention cost as an extra benefit: dropping bodies and query strings also makes ingestion smaller.

**Red flags:**
- "We'll purge personal data when someone asks." At large scale, that does not work.
- "Encrypt the workspace and it's fine." Encrypting stored data does not stop engineers from reading names in logs.
- Relying only on DCR transformations. By then the data has crossed the network and may already be stored in other places.

**Interviewer follow-up:** *An engineer needs a merchant's raw logs to debug a production issue, and the merchant is in the EU. The engineer is in the UK. What's the process?*

**Answer:** The merchant's support case may allow an investigation. Then the engineer asks for time-limited access to the EU workspace through privileged access management (controlled special access). The case number is the reason.
Access is to the data of that workspace through the query tool. So the data stays stored in the EU.

Queries are recorded. If the investigation needs data copied out, that is a separate, approved step. Most of the time, the cleaned telemetry with stand-in IDs is enough, and nobody needs raw access.

**Interviewer follow-up:** *How do you stop a new service from logging card numbers?*

**Answer:** Use four layers.

1. A shared logging library with typed fields, so there is no natural place to put a card number.
2. A code analysis rule and a unit test helper that fails when a test's log output matches a card pattern.
3. The Collector's masking as a safety net.
4. A scheduled KQL query in each workspace. It searches recent logs for card number patterns that pass a Luhn check (the check digit test for card numbers). It pages security if it finds one.

The last one detects, it does not prevent. But it turns a silent leak into an incident with an owner.

---

## Part B · Chaos and resilience

### Q43. PulsePay has run one GameDay. Design a chaos engineering programme for 40 services, from here to continuous experiments in production.

> **The idea:** Trust in chaos testing is earned in stages. Start small and in staging, and add safety controls before you go wider.

**Short answer:** Grow it in stages, where each stage earns trust for the next:

1. GameDays (practice failures) in staging;
2. GameDays in production with a very small blast radius (affected area);
3. automated experiments on a schedule, as regression tests;
4. continuous experiments that stop when the error budget is low.

Fill the list of experiments from **postmortems, the dependency map and resilience claims that nobody has tested**. Build safety into the platform (lists of allowed targets, identities with few permissions, automatic stop, error budget checks).

Measure the programme by **weaknesses found and fixed**, not by experiments run. Keep the definitions as code, because the model of Azure Chaos Studio itself is changing.

**Full answer:**

The trap in chaos programmes is starting with the tool. Teams install Chaos Studio, kill a pod, see nothing happen, say they succeeded and stop. The programme needs three things before the tool matters: a reason (risks), a safety net (SLOs, alerts, a way to stop) and an owner.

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

**Where experiments come from.** A good list has three sources:

1. **Postmortems.** Every SEV1 or SEV2 postmortem asks: "what experiment would have found this first, and what experiment proves our fix?" Anjali found the stopped payout worker in month 8. It became an experiment within a week.
2. **The dependency map.** For each tier-1 (most important) service, list every dependency it waits for and ask "what happens when it is slow? down? returning errors?" This is in fact a failure mode and effects analysis (FMEA).
3. **Untested claims.** Architecture documents are full of them: "zone-redundant", "retries with backoff", "falls back to cache". Each one is a hypothesis (an idea to test).

**Who does what.**

| Role | Responsibility |
|---|---|
| **SRE team** (Kiran) | Owns the programme, the platform, the safety controls and facilitation; trains teams |
| **Platform team** (Manoj) | Chaos Mesh, Chaos Studio targets (classic) and Workspace scopes, experiment identities, abort automation |
| **Service teams** | Own their experiments, hypotheses and fixes; sign off target onboarding for their services |
| **Incident commander on duty** | Can veto or abort any experiment, any time |
| **Head of Product** (Divya) | Agrees how much error budget chaos may use, as part of the error budget policy: at most 10% of a service's monthly budget |

**Safety built into the platform**, not a checklist for each experiment:

- Chaos Mesh is limited to namespaces marked for it.
- Chaos Studio targets (classic), Workspace scopes and identity roles (Workspaces) change only through IaC with approval from the service owner.
- There is one experiment identity per environment, with few permissions.
- SLO alerts stop experiments automatically.
- A pipeline check refuses to start an experiment on a service whose budget is more than half used.
- Every dashboard shows when experiments ran.

**Tools and their status.** Azure Chaos Studio handles faults on Azure resources and drives Chaos Mesh for AKS. It is not being retired. Its Workspaces and Scenarios model is now generally available (Learn, November 2026), and classic experiments get only critical fixes.

So PulsePay keeps experiment definitions as Bicep and JSON in Git, starts and stops them through stable ARM REST calls, and plans its move to Workspaces. Azure Container Apps has no Chaos Studio target of its own at the time of writing (check the current docs).

There, faults are added at dependencies and inside the app behind feature flags.

**Measuring the programme.** Count what matters:

- Hypotheses that **failed**, and the share of those fixed within the postmortem action SLOs (P0 95% within 14 days, P1 90% within 30, P2 75% within 90).
- Tier-1 services with a passing experiment for each critical dependency in the last 90 days.
- Incidents in the last quarter whose way of failing **had** been tested (and so should have been limited), compared with those that had not.
- Time from the stop condition to the fault being removed, measured in every run.

"Experiments run" alone is a number that only looks good.

"500 pod kills in a month, and every test was green," says Pankaj. "Isn't that wonderful?"

"Then you've tested 500 times what was already safe," says the candidate. "Show me one that surprised you."

**What great candidates add:**
- They link chaos to the **error budget policy**: chaos uses budget on purpose, and stops when the budget is low.
- They treat a failed hypothesis exactly like an incident: postmortem, actions, a time limit to close them.
- They also plan chaos for **people**: a GameDay where the on-call engineer's runbook link is broken, or the incident commander is not available.
- They mention that customer support and Kavya's status page team must know the GameDay schedule, so nobody panics.

**Red flags:**
- Starting with random chaos in production ("Chaos Monkey from day one") with no SLOs or way to stop.
- A programme owned only by the SRE team, where service teams only watch.
- No mention of how to stop an experiment.

**Interviewer follow-up:** *A service team refuses to take part: "We're too busy shipping." What do you do?*

**Answer:** First, make it cheap: the SRE team writes the first experiment with them and runs it in staging, and the cost to the team is one hour. Second, make it useful: choose the experiment from their own last incident or their own resilience claim.

Third, make it part of the rules for being ready for production. A tier-1 service must have passing experiments for its critical dependencies, in the same way it must have an SLO.
If they still refuse, their director can decide to accept the risk. It is written down with the risk named. It is not a fight between SRE and the team.

**Interviewer follow-up:** *How do you stop chaos experiments from becoming the cause of incidents?*

**Answer:** Use a small blast radius, short runs, and an automatic stop tested before use. Check the error budget. Run no experiments at busy times or during incidents. The incident commander has the right to stop them. And be honest: sometimes an experiment will affect customers.

Then it gets a postmortem like any other incident, and the question is whether the safety controls worked. If the stop fired in 90 seconds and 200 checkouts failed, that is a cheap lesson. If it did not fire, that is the most important finding of the quarter.

---

### Q44. Run a region failover drill for PulsePay's UK checkout, UK South to UK West. How do you plan it, what do you watch, and how do you know it worked?

> **The idea:** A failover drill is a planned change that you rehearse. Agree the order, the checks and how you'll measure success before you start.

**Short answer:** A region drill is a practised runbook, not a fault injection. Plan it like a change:

- checks first (error budget, replication delay, DR capacity, no active incidents);
- a communication plan and incident command roles;
- a strict order: prepare the DR region, move the data with planned failovers (no data loss), move traffic at Front Door, then messaging.

Watch the SLIs that users feel from **both** regions and from outside Azure. Also watch replication and telemetry. Measure success as the achieved RTO (recovery time) and RPO (data loss) against targets. Also check whether the runbook was correct, and whether you could still see everything during the move.

Then move back (fail back), which is its own drill.

**Full answer:**

The Azure track's [BCDR chapter](#az-bcdr) covers the application design (active-passive with a ready standby, SQL failover groups, Cosmos DB in several regions, Front Door origin groups).
So does the System Design track's [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days).

The SRE questions are: is it safe to run, can you see it, and did it meet the targets?

**Checks before the start (go or no-go, 24 hours before and again at the start):**

- More than 50% of the month's checkout error budget left.
- No active SEV1 or SEV2, and no major deploy in the last 24 hours.
- SQL failover group replication lag and Cosmos DB replication lag inside the RPO target.
- UK West capacity: AKS node pools large enough for all UK traffic, or proof that the autoscaler has enough room to grow.
- UK West Collector gateway, alert rules and dashboards working (Q39).
- Status page message drafted by Kavya; customer support briefed; card network partners notified if the drill could change source IPs.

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

Why this order:

- **Data first**, with a **planned** failover, which waits for replication to catch up, so no data is lost. When traffic arrives in UK West, its local databases are already the main copy.
- **Traffic second**, so the delay of writes from UK South apps to a UK West database lasts minutes, not longer.
- **Messaging last**, because the Service Bus geo-DR alias copies only metadata (the setup), not messages. First finish or accept the messages still in UK South. Newer Service Bus geo-replication options copy messages too; check their current status and trade-offs.

**What you watch, on one drill dashboard:**

| Signal | Source | Why |
|---|---|---|
| Checkout success and p99, by region | `AppRequests` in `law-pulsepay-prod`, split by `cloud.region` | The user-facing truth |
| Checkout success from outside | Synthetic probes from another cloud region or provider, and Front Door metrics | Independent of the region you're moving |
| Front Door origin health and traffic split | Front Door metrics | Did traffic actually move? |
| SQL and Cosmos DB replication state | Azure Monitor metrics for each | Is it safe to proceed to the next step? |
| Service Bus active and dead-letter counts in both namespaces | Service Bus metrics | Stuck or lost payouts |
| Telemetry freshness per region | `ingestion_time()` lag query from Q41 | Can we still see? |

A KQL view of the switch, by region:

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

In OpenTelemetry, the region is a resource attribute. Where it appears in the Application Insights tables depends on your distro and setup (sometimes a custom dimension, sometimes a role or instance field). So check where yours appears before the drill.

**How you know it worked.** Write four measurements in the drill report:

1. **Achieved RTO:** from the first failed checkout to the first sustained minute at 99.9% success in UK West. Target: under 30 minutes (illustrative).
2. **Achieved RPO:** reconciliation of the last transactions committed in UK South against UK West. For a planned failover, the target is zero.
3. **Runbook correctness:** every step that failed, was missing, was in the wrong order or needed someone who was not there.
4. **Unbroken view:** any time when the drill team could not see checkout SLIs.

For example, the first checkout fails at 06:22, and the first good minute that lasts is at 06:40. The RTO is 18 minutes, so the target is met.

The drill report is a postmortem, with the same template and action time limits.

**What great candidates add:**
- They do the first drill at low traffic, then **at normal traffic**. A drill at 06:00 on Sunday does not prove that UK West can handle Friday evening.
- They separate two kinds of failover. **Planned** failover has no data loss and needs both regions working. **Forced** failover is the real disaster, with data loss possible. They practise the forced one on a copy that is not production.
- They measure **failback** separately; many teams can fail over and then struggle for days to get back.
- They check hidden dependencies on one region: Key Vault, container registry, DNS zones, identity and the CI/CD system.

**Red flags:**
- "We failed over in a test environment once." A different environment proves a different system.
- Moving traffic before data, so that apps in the new region write across regions or, worse, to an old copy.
- No outside view: watching a UK South outage from dashboards hosted in UK South.

**Interviewer follow-up:** *Halfway through, UK West checkout p99 is 1.4 s and climbing. Abort or continue?*

**Answer:** The stop conditions were written before the drill, so I would follow them. Say the rule is "p99 above 2 s for 2 minutes, or success below 99.5%". Then 1.4 s and rising means watch closely and get ready to roll back, not stop yet.

I would look for the reason. UK West pods may still be scaling up (empty caches, Redis warming up, a slow autoscaler). Or apps may still be calling a dependency in UK South. If it is warming up, it should level out in minutes.

If it is a dependency in another region, that is a finding, and I would fail back rather than leave customers on a slow path. In both cases, the scribe records it.

**Interviewer follow-up:** *Leadership asks why you'd risk a drill at all. "If it breaks, we've caused an outage."*

**Answer:** Because the outage will come anyway. It can happen at 06:00 on a Sunday with everyone ready and a rollback plan. Or it can happen at 18:00 on a Friday during a real regional incident when nobody has done it before.

An untested DR plan has an unknown RTO. The regulator and the board will ask for proof that it works, and a drill report is that proof. I would also show the risk: at Sunday traffic, the worst case is a few minutes of failed checkouts, well inside the month's error budget.

---

### Q45. `checkout-api` depends on `fraud-svc`, `payments-svc`, Azure SQL, Redis and two external card networks. How do you set SLOs that account for dependency failures?

> **The idea:** A service can't promise more than its required dependencies allow. First check the maths, then change the design so fewer failures matter.

**Short answer:** First do the **composite availability maths** to see whether your target is even possible when every dependency is required; usually it is not. Then change the design:

- make dependencies that are not critical **soft** (fallbacks, caches, background work);
- have spare paths where they are critical (two card networks);
- give each internal dependency its own SLO, measured from the **caller's side**, stricter than the caller's;
- write **degraded-mode SLOs** ("when `fraud-svc` is down, 99% of checkouts still finish within 1.2 s using the fallback score");
- record which dependency used the error budget, so you know where to invest.

**Full answer:**

Dependencies in series multiply. If checkout needs all five dependencies to succeed, and they fail independently, checkout's availability is at most the product of theirs. Here are illustrative internal SLOs (PulsePay's own targets, not Azure SLAs):

| Component | Illustrative availability |
|---|---|
| `checkout-api` itself | 99.95% |
| `fraud-svc` | 99.9% |
| `payments-svc` | 99.95% |
| Card network A | 99.9% |
| Azure SQL (as experienced by the app) | 99.99% |

All in series: 0.9995 × 0.999 × 0.9995 × 0.999 × 0.9999 ≈ **99.69%**. That is below the 99.9% checkout SLO before anything else goes wrong. With this design, the SLO is impossible.

Now change the design:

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

- `fraud-svc` becomes **soft**: a total time limit of 300 ms and a fallback score from rules only. It leaves the chain (its failure now costs fraud accuracy, not availability).
- Redis becomes soft: cache-aside (try the cache first), with reads going to SQL if it fails.
- Card networks become **redundant** (spare): if A fails, send to B. If they fail independently, the availability of the pair is 1 − (0.001 × 0.001) ≈ 99.9999%.

New chain: 0.9995 × 0.9995 × 0.999999 × 0.9999 ≈ **99.89%**. It is closer, but still short, because `checkout-api` and `payments-svc` each use half the budget. So their own targets must rise towards 99.97% or better, through zone redundancy, safer releases and config protections like those from PM-2026-001.

The maths tells you where the work is. (Assuming independent failures is optimistic: two card networks can share a cause of failure, such as your own outgoing network. The maths is in the Azure track's [composite SLA section](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand).)

**Dependency SLOs, measured from the caller.** `fraud-svc` can report 99.99% success for its own requests while `checkout-api` sees timeouts. The time is lost in the network, in DNS or in a connection pool.

"Their dashboard says 99.99%, mine says timeouts," says Anjali. "Who's wrong?"

"Nobody," says the candidate. "They start the clock when your question arrives. You start it when you ask."

So every internal dependency SLO is measured on `AppDependencies` from the caller's side. It is stricter than the caller's own SLO.

**Degraded-mode SLOs.** For soft dependencies, the question is not "is `fraud-svc` up?" but "does checkout behave well when it is not?". PulsePay writes:

- When `fraud-svc` is unavailable or slower than 300 ms, 99% of checkouts complete within 1.2 s using the fallback score.
- When Redis is unavailable, checkout p99 stays under 1.5 s.

Chaos experiments (Q43) and real dependency failures test these.

**Recording who used the budget.** When checkout uses budget, which dependency caused it? Give each failed checkout to the first failed dependency in its trace:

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

That table, reviewed every month, decides where reliability money and time go.

**What great candidates add:**
- They state the assumption of independent failures and its limits (shared networks, shared identity, shared release pipelines).
- They separate **hard** dependencies (no checkout without them) from **soft** ones. Making hard dependencies soft is the main tool.
- They mention that the SLAs of **outside** dependencies are contracts about refunds (credits), not engineering guarantees; you measure the real behaviour yourself.
- They use a dependency's error budget to negotiate between teams: `payments-svc` cannot use all of checkout's budget.

**Red flags:**
- Setting a 99.99% checkout SLO on top of 99.9% serial dependencies.
- Measuring dependency health only from the dependency's own dashboards.
- Excluding all dependency failures from the SLO ("not our fault"). Merchants don't care whose fault it is.

**Interviewer follow-up:** *Should card-network outages count against PulsePay's checkout SLO?*

**Answer:** They count against the SLO that **users** feel, because merchants see them as PulsePay failures, and PulsePay can improve the design (a second acquirer, retries, clear messages). But I would report them separately, with the cause named, so a card network outage does not freeze releases for teams that had nothing to do with it.

The error budget policy can say: budget used by a named outside cause leads to work on acquirer routing, not a release freeze.

**Interviewer follow-up:** *Two dependencies both claim 99.99%. Checkout still misses its SLO. Where do you look?*

**Answer:** At the gap between what the dependencies report and what checkout sees. Look for timeouts on the caller side, waiting for a connection pool, DNS and retries that multiply the delay. Also a dependency that returns success with a wrong or late answer.

The query that assigns budget, run on client-side spans, usually shows it. I would also check whether checkout's SLI counts something that the dependencies do not, such as requests rejected at the edge.

---

### Q46. Design a resilience scorecard for PulsePay's 40 services. What goes on it, how is it measured, and how do you stop people gaming it?

> **The idea:** A scorecard is only useful if it rests on evidence. Measure results too, so that ticking boxes isn't enough.

**Short answer:** A small set of criteria **backed by evidence** for each service, in four groups: observe, protect, recover and prove.

- Score them automatically from real systems (Resource Graph, Git, Azure Monitor, the postmortem tracker), not by self-assessment.
- Weight them by how **critical** the service is.
- Publish the trend, not a ranking of teams.

To stop cheating, measure results as well as practices (SLO met, repeat incidents, failed hypotheses fixed). Require evidence for every tick. Never link the score to a person's performance review.

**Full answer:**

PulsePay's scorecard criteria, each with how it is measured:

| Group | Criterion | Evidence (automated where possible) |
|---|---|---|
| **Observe** | SLOs defined for the service's user journeys | SLO definitions in Git |
| | Multi-window burn-rate alerts with runbook links | Alert rules via Resource Graph; runbook URL present |
| | Structured logs and traces with context passed on | Share of spans with a parent in the expected service (Q40) |
| **Protect** | Timeouts and limits on retries for every outgoing call | Checks of resilience settings in CI |
| | Zone-redundant deployment, PDB and topology spread | AKS manifests and Resource Graph zone checks |
| | Gradual releases for code **and** config | Pipeline definitions |
| **Recover** | Runbook for each page, tested in the last 6 months | Runbook repo metadata |
| | DR region tested (tier 1 only) | Last drill report date |
| **Prove** | Chaos experiments for each critical dependency passed in last 90 days | `ChaosRuns_CL` |
| | Postmortem actions closed within SLO | `PostmortemActions_CL` |
| **Outcome** | SLO attained in 2 of the last 3 months | SLO reports |
| | No repeat incidents in last 2 quarters | Postmortem factor codes |

Scoring: each criterion is met or not met, with evidence. The levels are **Bronze** (observe), **Silver** (observe and protect) and **Gold** (all groups). Tier-1 services (checkout, payments, payouts) must be Gold; tier-3 internal tools need Bronze. Requiring Gold everywhere wastes effort on services that nobody gets paged for.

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

The four-box chart (quadrant) is the real result of the scorecard. It tells Vikram where the next quarter's reliability work goes. That is `payout-worker` and `merchant-api` in the top left. Maybe less work goes on `reporting-svc`, which is better protected than it needs to be.

"40 ticks for 40 runbooks," says Vikram. "Good work, everybody."

The candidate opens the first runbook. It has one line: "To do."

**Cheating, and how to stop it.** Goodhart's law applies: when a measure becomes a target, it stops being a good measure.
Other tricks: a chaos experiment that kills one pod of a service with 40 replicas and is called "dependency tested". An SLO so easy that it is always met. The answers:

- **Proof, not claims.** Every tick links to the real item. The SRE team reviews a sample of ticks each quarter.
- **Result criteria** sit next to practice criteria. A service that ticks every practice box and still misses its SLO becomes visible.
- **SLO review.** Targets are agreed with product and reviewed. An SLO met at 100% for six months is probably too easy to be useful.
- **No effect on individuals.** The scorecard guides investment and discussion, never performance ratings. As soon as it affects ratings, the quality of the evidence falls apart, like postmortems in a culture of blame.

**What great candidates add:**
- They weight by how critical a service is and accept that some services should stay Bronze.
- They collect data automatically from day one; scorecards filled in by hand die after two quarters.
- They include a **result** row, so the scorecard cannot move away from reality.
- They show trends (is this service getting better?) rather than ranking teams.

**Red flags:**
- A spreadsheet of 60 items that teams score themselves.
- Ranking teams publicly by score.
- Practices only, no outcomes.

**Interviewer follow-up:** *A team is at Gold but had two SEV2s last quarter. What does that tell you?*

**Answer:** Either the criteria miss the way of failing that hurt them, or the evidence behind some ticks is weak. I would read both postmortems and match their contributing factors to the scorecard. If neither incident relates to any criterion, the scorecard has a blind spot (for example, no criterion about data migrations).

If they relate to ticked criteria, the evidence needs checking. And the result row ("no repeat incidents") will move them below Gold anyway if the incidents repeat.

**Interviewer follow-up:** *How do you get 40 teams to care?*

**Answer:** Make it useful to the teams before it is useful to leaders. Each team gets its own view. It shows the next two actions that would improve its score the most. These link to templates and examples (an SLO file, an alert module, an experiment card).

The platform makes the common criteria cheap. The Helm chart includes a PDB and topology spread by default. The alert module creates burn-rate alerts from the SLO file. When a criterion costs one pull request and not a project, teams do it.

---

## Part C · Live outage forensics

In these rounds, the interviewer plays the system. They describe symptoms, you say what you would look at, and they tell you what you see. Speed and order matter as much as the final answer.

Talk out loud, say what each step rules out, and reduce the harm as soon as you can, before you have fully explained the cause.

### Q47. Your p99 latency SLO is suddenly breaching, yet CPU, memory, and database DTUs are all below 30%, and error rate is 0%. Using OpenTelemetry traces and KQL, how do you find the hidden bottleneck in under 5 minutes?

> **The idea:** Low resource use with high latency means requests are waiting. So look for where the time goes, not for what is busy.

**Short answer:** Low CPU, low DTU and no errors with high latency means requests are **waiting, not working**. Waiting uses no CPU or DTU, and it does not fail until a timeout fires. So stop looking at how busy things are, and look at **where the time goes** inside slow traces. In five minutes:

1. Narrow it down (which operation, which instances).
2. Follow the slow traces down to the service where the time builds up.
3. Do a **gap analysis** (time in a span that its child spans do not explain).
4. Compare the durations seen by the client and by the server.
5. Match the pattern to the usual causes: **waiting for a connection pool, a lock, thread pool starvation (no free threads), DNS, or a hidden call inside a span**.

Then confirm with one targeted metric and reduce the harm.

**Full answer:**

**Why the dashboards are green.** Brendan Gregg's **USE method** checks three things for every resource: **utilisation** (how busy), **saturation** (how much is waiting) and **errors**. CPU, memory and DTU are utilisation. The slow point here is a resource whose **saturation** you are not charting: a pool, a lock, a queue.

A request blocked on a row lock in Azure SQL is a sleeping session; it uses no CPU and very little DTU. A thread waiting for a pooled connection does nothing. Even a thread pool with no free threads shows **low** CPU, because work is waiting, not running.

**Little's law** tells you what is happening: requests in progress = requests per second × time per request. If the rate is flat and latency has jumped, the number of requests **in progress** has jumped too. They are all waiting somewhere. Your job is to find the queue.

"As many people as always walk into a shop," says Kiran. "But ten times as many stand in it. What happened?"

"Each of them stays ten times longer," says the candidate. "I don't ask who's busy. I ask where they're standing."

**The preparation that makes "5 minutes" possible.** You can only be this fast if, before the incident, you already have:

- tail sampling that keeps slow traces (so the slow ones are not sampled away);
- the queries below saved in a "latency breakdown" workbook;
- span instrumentation for database connections, HTTP clients and internal work.

Say this in the interview; it shows you know the answer depends on work done yesterday.

**Minute 0 to 1: narrow it down.** Is it one operation or all? One pod or all? One region?

```kusto
AppRequests
| where TimeGenerated > ago(30m)
| where AppRoleName == "checkout-api"
| summarize Requests = sum(ItemCount), P50 = percentile(DurationMs, 50), P99 = percentile(DurationMs, 99)
    by Name, AppRoleInstance, bin(TimeGenerated, 5m)
| where Requests > 50
| order by P99 desc
```

- One pod only: suspect that pod (thread pool, a neighbour using too many resources, CPU throttling from limits, a bad node). Reduce the harm by removing it.
- All pods, one operation: something on the path of that operation.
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

In PulsePay's month-9 case, `payments-svc` `POST /payments` was at 1.9 s p95 inside slow checkouts, while `fraud-svc` and `merchant-api` were normal. Now look inside `payments-svc`.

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

Warnings to say out loud:

- Children that run at the same time make `ChildMs` larger than the real covered time (so a negative gap means they ran in parallel).
- Internal spans appear as in-process dependencies, so do the same analysis one level down if needed.
- `TimeGenerated` is the start time for request and dependency telemetry.

Then compare the duration of each dependency in slow traces with fast ones:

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

**Minute 3 to 4: match the pattern.**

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
| **Waiting for a connection pool** | A gap **before** the SQL (or HTTP) span; the spans themselves are normal; the gap grows as more requests run at once | A span or histogram around opening a connection; for HTTP in .NET 8 or later, `http.client.request.time_in_queue`; pool size compared with requests in progress |
| **Lock or blocking** | The SQL span seen by the client is long, but Query Store shows normal CPU and logical reads for that statement; mostly one statement or one key (a very busy merchant) | `sys.dm_exec_requests` with `blocking_session_id` and `LCK_M_*` wait types; lock waits in Query Store wait statistics |
| **Thread pool starvation** | Random gaps everywhere, even before the first line of the handler; every endpoint on the pod is slower; latency rises in steps as the pool slowly adds threads | Runtime metrics such as `dotnet.thread_pool.queue.length` and thread count (names as in .NET 9 runtime metrics; check yours); look for `.Result`, `.Wait()` and blocking I/O |
| **DNS** | Slow HTTP dependency spans grouped near 5 s or 10 s (the resolver's timeout plus a retry), only on new connections | `dns.lookup.duration` in .NET 8 or later; CoreDNS metrics; the pod's `ndots` setting and search domains |
| **Hidden downstream call** | A gap of the same size at the same point in every slow trace, or a long internal span with no children | Read the code at that point; add an `ActivitySource` span; network flow data if you cannot change the code |

**Minute 4 to 5: confirm and reduce the harm.**

PulsePay's month-9 incident had a mix of causes, which is common. The gap analysis showed two things at once:

1. Slow traces had a gap of 300 to 700 ms **before** the first SQL span: requests waiting for a pooled connection.
2. The `UPDATE MerchantBalance` SQL span was 900 ms in slow traces and 3 ms in fast ones, while Query Store showed tiny CPU for it: a lock wait.

And one span that looked healthy explained both. A new "risk hold" feature in `payments-svc` opened a transaction, updated the merchant's balance row, then **called `fraud-svc` over HTTP inside the transaction**, then committed. The HTTP call had instrumentation, so it appeared as a normal 300 ms span next to the others.

The trace did not show that it ran inside an open transaction, holding a row lock and a pooled connection the whole time. During a big merchant's flash sale, every checkout for that merchant waited for the same row lock, and every request waited for a connection.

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

One query against Azure SQL confirmed it:

```sql
SELECT r.session_id, r.blocking_session_id, r.wait_type, r.wait_time, t.text
FROM sys.dm_exec_requests AS r
CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) AS t
WHERE r.blocking_session_id <> 0;
```

It returned dozens of sessions waiting on `LCK_M_U` behind sessions whose last statement was the balance update.

- **Mitigation:** turn off the risk-hold feature flag (seconds).
- **Fix:** call `fraud-svc` **before** opening the transaction, keep transactions short, and move the busy balance row to a ledger where rows are only added.

The Databases track's [concurrency chapter](#db-concurrency) covers locking and hot rows in depth.

**Make the invisible visible.** The pool wait showed as a gap because opening a connection had no instrumentation. PulsePay now wraps it. This also finally closed action A10 of PM-2026-001: usage and waiting-time metrics for every connection pool.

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

The metric name is PulsePay's own. OpenTelemetry's database naming rules (semantic conventions) define connection pool metrics too, so check the current conventions and the built-in metrics of your SqlClient version before you invent names.

Also the runtime and HTTP client metrics, if your distro sends them to `AppMetrics` (check which metrics your distro collects by default):

```kusto
AppMetrics
| where TimeGenerated > ago(30m) and AppRoleName == "payments-svc"
| where Name in ("dotnet.thread_pool.queue.length", "http.client.request.time_in_queue", "dns.lookup.duration", "db.client.connection.wait_time")
| summarize AvgValue = sum(Sum) / sum(ItemCount), MaxValue = max(Max) by Name, bin(TimeGenerated, 1m)
| order by Name asc, TimeGenerated asc
```

**What great candidates add:**
- They say "waiting, not working" in the first sentence, and mention **Little's law** and **USE** (how busy compared with how much is waiting).
- They reduce the harm before they finish diagnosing: remove the bad pod, turn off the feature flag, roll back the last change. They check the **recent changes** panel first, because most incidents come after a change.
- They know a 0% error rate often means **long timeouts**: a 30-second timeout hides a 10-second wait.
- They name the trap in trace views. A span can look healthy while it holds a resource (a lock, a connection, a semaphore) that makes **other** requests slow. The slow trace is not always the guilty one.
- They know Azure SQL DTU does not show lock waits, and use DMVs (the database's live status views) or Query Store wait statistics.

**Red flags:**
- "Scale out." More pods mean more requests at once competing for the same lock. They also mean more connections to the same database. It can make a lock or pool problem worse.
- Spending the five minutes on CPU, memory and garbage collection (GC) dashboards.
- Only looking at average latency, or at a single slow trace without comparing it with fast ones.
- Not knowing what's in a span: "the trace shows the SQL call is slow, so the database is slow."

**Interviewer follow-up:** *There is no gap and no slow child. The server span of `payments-svc` itself is slow, but the client span in `checkout-api` that calls it is 600 ms slower still. Where is the time?*

**Answer:** The time is between the end of the client span in `checkout-api` and the start of the server span in `payments-svc`. This covers the network, setting up the connection, a proxy, or the server's own queue before the handler runs. Possible causes:

- the client's HTTP connection pool (time waiting for a free connection);
- DNS on new connections;
- TLS handshakes after many connections were closed and reopened;
- a queue in a sidecar or ingress;
- Kestrel's request queue on a server with no free threads (thread pool again).

I would check `http.client.request.time_in_queue` and `dns.lookup.duration` on the client, the number of connections, and ingress latency metrics. Differences between machine clocks can also mislead, so I would compare durations, not start times, across machines.

**Interviewer follow-up:** *Traces are sampled at 5%. Is that enough to do this?*

**Answer:** At PulsePay's checkout volume (about 140 requests a second at peak), 5% is still several hundred traces a minute. That is enough for percentiles over a few minutes, if slow traces are not dropped more often than others.

With head sampling, they are dropped at the same rate as fast ones, which is fine for statistics. With tail sampling, I would make sure a latency rule keeps slow traces at a higher rate, and remember to weight by `ItemCount` when counting.

The gap analysis uses ratios inside each trace, so sampling does not distort it.

**Interviewer follow-up:** *How would you catch this kind of problem before it breaks the SLO?*

**Answer:** Measure waiting, not only how busy things are. Measure pool wait time, thread pool queue length, lock waits from Query Store and HTTP client queue time. Give each an alert on lasting growth. Add a code review rule and an automatic check against calls to other services inside database transactions.

And add a chaos experiment that adds delay to `fraud-svc` while a load test sends heavy traffic for one merchant. That would have reproduced this exact incident in staging.

---

### Q48. The slow leak: for three days, 2% of some checkouts failed, and nobody noticed. How could that happen with burn-rate alerting, and how do you find the slice?

> **The idea:** A small group of users can fail badly while the overall number looks fine. You need to look at slices, not only the total.

**Short answer:** It happens when the failures are all in one **slice** (part of the traffic) that is small compared with the total. Two percent errors in a slice with 5% of checkouts is 0.1% overall, exactly the allowed rate of the 99.9% SLO: a burn rate of 1.

That never fires the fast paging windows (14.4 and 6). Only the 3-day ticket alert catches it, if it exists and someone reads tickets.

To find slow leaks:

- alert on each **critical slice**, not only overall;
- run anomaly (unusual value) detection across different dimensions;
- use KQL's pattern-finding plugins (`diffpatterns`, `autocluster`) to find which combination of attributes the failures share.

**Full answer:**

Do the maths first. This is what the interviewer is testing:

- Overall failure ratio = slice share × slice failure ratio = 0.05 × 0.02 = **0.001**. For example, of 10,000 checkouts, 500 are in the slice and 10 of them fail. The other 9,500 hide them.
- Burn rate = observed failure ratio ÷ budget ratio = 0.001 ÷ 0.001 = **1**.
- From the multi-window table for a 99.9% SLO: page at burn rate 14.4 (1 h and 5 m) or 6 (6 h and 30 m). Ticket at burn rate 1 (3 d and 6 h). So the leak uses about 10% of the monthly budget in 3 days and creates one ticket.
  PulsePay's own leak in month 3 was twenty times bigger: 2% of all checkouts, so a burn rate of 20. It stayed hidden because no burn-rate alert existed yet. The smaller leak in this question hides even from a good alert.

```mermaid
flowchart LR
  A["All checkouts<br/>100%"] --> B["Card scheme X,<br/>one acquirer<br/>5% of traffic"]
  B --> C["2% of those fail"]
  C --> D["0.1% overall<br/>burn rate 1"]
  D --> E["No page<br/>one ticket after<br/>about 3 days"]
```

**Finding the slice.** Start with what the failures have in common that the successes do not. `diffpatterns` compares two sets and returns the combinations of attributes that differ most:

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

Then confirm with a time series for each slice and anomaly detection, using the documented form of `series_decompose_anomalies` (series, threshold, seasonality, trend):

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

In PulsePay's case, the pattern was one card scheme through one acquirer. The acquirer had changed a certificate, and an intermediate certificate in PulsePay's list of trusted certificates was out of date on some pods. The `ResultCode` was a general 502 from `payments-svc`, so nobody noticed a new type of error.

**The design fix.** Have SLIs for the slices that matter to the business. These are each card scheme, each acquirer, each region, and the top merchants (by tier, not by single ID, to keep cardinality limited). Each gets a burn-rate alert with **its own** budget.

Then 2% failure in a 5% slice is a burn rate of 20 for that slice: a page within minutes. Keep the number of slices small (about a dozen, not thousands), or you are back to 400 alerts a night.

**What great candidates add:**
- They do the dilution maths (how a small slice disappears in the total) out loud.
- They separate **finding that something is wrong** (SLOs for slices, anomaly detection) from **finding why** (pattern search).
- They say that "ticket" alerts need an owner and a time limit for first review, or they are in effect silent.
- They link each slice to a promise to merchants, so the extra alerts are justified.

**Red flags:**
- "Lower the overall alert limit." You will page on noise and still miss the slice.
- Per-merchant alerting for 48,000 merchants.
- Not knowing what burn rate the leak represents.

**Interviewer follow-up:** *Same question, but the slow leak is memory: `fraud-svc` pods are restarted by OOM kills every 26 hours. Nobody noticed. How do you find and prove it?*

**Answer:** Restarts hide leaks, because every restart resets the chart. I would look at the number of container restarts with reason `OOMKilled` for each deployment. I would also look at the memory in use (working set) of each pod over a week.

A pattern like saw teeth, rising and then dropping at each restart, is the sign. `series_decompose_anomalies` with the `linefit` trend, or `series_fit_line` on each pod's memory between restarts, gives the leak speed in MB per hour.

Then a memory dump, or the runtime's memory allocation metrics, on one pod near the top of a tooth shows what is growing. How OOM kills and container limits work is in the Kubernetes track's [pod lifecycle chapter](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees).

**Interviewer follow-up:** *Why not just alert on every new error message?*

**Answer:** New error types are worth knowing about, and a daily "new exception types" report is cheap and useful. As an alert, it is noisy: releases bring new messages all the time, and many are harmless.

I would use it as a ticket or a report, and keep pages for SLO burn, overall and per critical slice.

---

### Q49. A deploy adds a high-cardinality label and takes down your Prometheus pipeline. Walk me through the live response and the permanent fix.

> **The idea:** Stop the damage first, then fix the cause. Remember that metric alerts may be blind while the system is failing.

**Short answer:** First confirm it is cardinality (the number of series and ingestion limits jump, agent pods restart, dashboards and metric alerts go blank). **Find the metric and label** that cause it. Then stop the damage at the nearest point: drop the label at the scraper or Collector, or roll back the release.

Tell the on-call engineer that metric-based alerts could not see during that time, and use log-based SLO alerts meanwhile.

The lasting fix:

- a cardinality budget for each service;
- OTel views that allow only listed attributes;
- CI checks;
- an alert on series counts before you reach the limit.

**Full answer:**

Cardinality is multiplication. Every different combination of label values is a separate time series:

```mermaid
flowchart LR
  M["payments_requests_total"] --> R["x 30 routes"]
  R --> S["x 8 status codes"]
  S --> P["x 12 pods"]
  P --> N["= 2,880 series"]
  N --> X["x 48,000 merchant IDs"]
  X --> Y["= up to 138 million<br/>series, from one label"]
```

PulsePay's `MerchantId` label in week 1 was exactly this. It gave about 3.8 million active series instead of 54,000. A checkout panel's queries timed out and showed "No data" for two weeks.
In a Prometheus you host yourself, it can also appear as memory growth. The server is then OOM-killed and restarts into a long replay of its write-ahead log (WAL).

With **Azure Monitor managed service for Prometheus** (`amw-pulsepay`), the managed back end does not crash. But it has ingestion limits per Azure Monitor workspace (active time series and events per minute; check the current docs for default limits and how to raise them).

Above those, samples are slowed or dropped. Meanwhile, the metrics agent pods in the cluster (`ama-metrics`) hold more series in memory and may be OOM-killed. In both cases: there are gaps in dashboards, and recording rules and **metric alerts silently stop working on fresh data**.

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

Finding the cause. On a self-hosted Prometheus, the TSDB status endpoint (`/api/v1/status/tsdb`) cheaply lists the metrics and labels with the most series. On managed Prometheus, query a narrow selector, not every series at once (a `count by (__name__)` over everything is itself expensive):

```promql
# Series per metric for one job, top 10.
topk(10, count by (__name__) ({job="payments-svc"}))

# Which label exploded on the suspect metric?
count(count by (merchant_id) (payments_requests_total))
```

Stop the damage at the scraper. In AKS with managed Prometheus, custom scrape settings are in the `ama-metrics-prometheus-config` ConfigMap (check the current docs for names and keys), and `metric_relabel_configs` drops the label before ingestion:

```yaml
scrape_configs:
  - job_name: payments-svc
    kubernetes_sd_configs:
      - role: pod
    metric_relabel_configs:
      - action: labeldrop
        regex: merchant_id
```

Or, if the metrics go through the OTel Collector, delete the attribute there:

```yaml
processors:
  attributes/drop-merchant:
    actions:
      - key: merchant_id
        action: delete
```

Dropping a label can merge series that then become identical (same remaining labels), which breaks counters on some back ends. In an emergency, dropping the whole metric (`action: drop` with `__name__`) is cleaner; then fix the code properly.

The lasting fix is at the source, with an **OTel view** that lists which attributes a metric may carry. In .NET:

```csharp
builder.Services.AddOpenTelemetry().WithMetrics(metrics => metrics
    .AddMeter("PulsePay.Payments")
    .AddView("payments.requests", new MetricStreamConfiguration
    {
        TagKeys = new[] { "http.route", "http.response.status_code", "payment.card_scheme" }
    }));
```

Also:

- a cardinality budget for each service (for example, 20,000 active series for a tier-1 service, illustrative);
- a CI check that reads the service's metrics endpoint in a test and fails on unknown labels or label values that look like IDs;
- an alert at 70% of the workspace's series limit, so you find out before data is slowed or dropped.

Questions about single merchants go to logs and traces, or to exemplars that link a metric bucket to a trace.

**What great candidates add:**
- They tell the incident commander that **metric-based alerting is weakened**, and switch to log-based SLO alerts during that time.
- They know the difference between a crash of a self-hosted Prometheus and limits in a managed service.
- They warn that dropping a label can make series merge.
- They know the need for per-merchant data is real, and point to logs, traces and exemplars as the right tools.

**Red flags:**
- "Raise the limit." You will pay for millions of extra series and the dashboards will still be unusable.
- Running a query over every series during the incident and making it worse.
- Fixing only the scrape config and leaving the label in the code.

**Interviewer follow-up:** *Product genuinely needs per-merchant success rates for the top 500 merchants. How do you give it to them?*

**Answer:** Keep cardinality limited. Put a `merchant_tier` label on the metric, with 4 values: enterprise, large, standard, trial.
Add a **recording** job that calculates success for each of the top 500 merchants from logs. It summarises `AppRequests` by merchant every 5 minutes, into a small custom table or a Grafana panel that uses KQL.

That is 500 rows per period, not 500 × routes × status × pods series. If they need it in Prometheus, a separate metric with only `merchant_id` and `outcome` labels for a fixed list of 500 merchants is acceptable: about 1,000 series.

**Interviewer follow-up:** *How do you know the next one is coming before it hits the limit?*

**Answer:** Alert on how fast the active series of each job change, not only on the total. A job whose series count doubles in an hour is suspicious, whatever the number. And the CI check catches most cases before release.

---

### Q50. The missing traces mystery: a third of checkout traces have no `payments-svc` spans, and some have no root at all. Find out why.

> **The idea:** Spans can go missing for different reasons. Work out which kind of loss you have before you try a fix.

**Short answer:** Sort the loss by type before you fix it:

- **never created** (no instrumentation, or a sampler said no);
- **context lost** (spans exist under a different trace ID);
- **dropped in the pipeline** (SDK send failures, Collector refusing or dropping, ingestion caps);
- **stored somewhere else** (a different Application Insights resource or workspace).

Each has its own sign in KQL and in Collector metrics. A known synthetic canary (test) trace (Q41) tells you in minutes where the chain breaks.

**Full answer:**

Every span passes through a chain of steps where it can disappear:

```mermaid
flowchart LR
  A["Instrumented code<br/>span created?"] --> B["Sampler<br/>recorded?"]
  B --> C["SDK exporter<br/>sent?"]
  C --> D["Node agent and<br/>Collector gateway<br/>accepted and exported?"]
  D --> E["Azure Monitor<br/>ingestion accepted?"]
  E --> F["Stored in the<br/>expected resource?"]
  F --> G["Visible to your query<br/>time range and filters?"]
```

The signs:

| Where it broke | Signature | Check |
|---|---|---|
| **Sampler** | Child spans missing in a share that matches a sampling rate; first spans present | Does every service use a **parent-based** sampler? Mixed ratio samplers choose child spans independently |
| **Context lost** | `payments-svc` spans exist, but with different `OperationId` values, and their first spans have no parent | Propagators (the context format) on both sides (W3C or B3), proxies removing headers, background steps (Chapter 3) |
| **SDK export** | Gaps for single pods, often after restarts or at peak | The SDK's own diagnostic logs; exporter timeout and queue settings |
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

If the effective sampling percentage differs between `checkout-api` and `payments-svc`, the samplers are not parent-based (or something later samples again). If there are many orphan spans (no parent), the problem is context passing. If both are fine, look at Collector metrics for refused and dropped spans at the times of the gaps.

PulsePay's case had two causes at once, which is typical.

1. `payments-svc` had moved to a new distro version whose default sampler was a ratio sampler that ignored the parent's decision. So it kept a different third of traces from `checkout-api`.
2. At Friday's peak, the memory limiter of the Collector gateway refused data, because its batch processor had a large batch size and the gateway had too little memory.

The first caused missing child spans; the second caused missing first (root) spans.

**What great candidates add:**
- They use a canary trace to cut the pipeline in halves and find the fault, instead of guessing.
- They know the `ItemCount` column in Application Insights stands for sampling, and that counts must use `sum(ItemCount)`.
- They check the **memory limiter** and **batch** settings in the Collector before they add replicas.
- They look for **two** causes, because "a third" is a suspiciously neat number that may be the sum of two smaller losses.

**Red flags:**
- "Turn sampling off." You will take in everything, still lose spans at the Collector, and get the bill of week 3.
- Assuming the back end lost the data without checking the pipeline.
- No knowledge of parent-based sampling.

**Interviewer follow-up:** *The Collector gateway shows no refused or dropped spans, but spans still go missing at peak. What else?*

**Answer:** The loss may be before the gateway. The SDK's send queue in each pod may be full (spans dropped inside the program, logged only in SDK diagnostics). Node agents may drop data before passing it on. There may be network policy or DNS problems between pods and the gateway.

I would compare the spans created (an SDK counter if there is one) with the spans received by the gateway for each pod. I would also check the queue size and timeout settings of the SDK exporter.

**Interviewer follow-up:** *How do you prevent sampler drift across 40 services?*

**Answer:** Sampling settings come from one place: environment variables set by the platform (`OTEL_TRACES_SAMPLER=parentbased_traceidratio` and its argument), not from the code of each service. A test in CI checks that a service follows an incoming sampled flag. And the canary completeness SLO from Q41 catches differences in production within minutes.

---

### Q51. During a real card-network outage, 300 alerts fire in 10 minutes across 25 services. The incident channel is unreadable and the on-call engineer can't see whether anything new is breaking. What do you do now, and what do you change afterwards?

> **The idea:** In a storm of alerts, reduce noise without hiding new problems. Afterwards, fix why one cause produced so many pages.

**Short answer:**

- **Now:** the incident commander gives someone the job of **alert clean-up**. That person adds a time-limited block (suppression) for alerts that are known symptoms of the declared cause (limited by dependency and service, not "everything"). **SLO burn alerts and anything unrelated** keep coming, and the noise moves out of the incident channel.
- **Afterwards:** page only on **symptoms** (SLO burn for each user journey) and group alerts by incident. Add **inhibition** so a "dependency is down" alert blocks its later symptoms. Set an alert budget for each team.

**Full answer:**

PulsePay lived through this in month 6: a SEV1 slowdown at a card network, a chaotic war room and no status page update for 50 minutes. The incident itself is the subject of [Chapter 8](#sre-incident-command). Here is the alert side:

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

"It's one known problem," says Anjali. "Can't I mute all 300?"

"You can," says the candidate, "if you know that none of them is a different problem. Have you read all 300?"

**During the incident.** Three rules:

1. **Do not mute everything.** If you mute all, you miss a second, unrelated failure. Block only alerts whose cause is known: here, timeout and retry alerts for scheme B authorisations through acquirer 1.
2. **Set a time limit.** The block ends by itself; someone must renew it on purpose.
3. **Keep the important symptoms.** SLO burn alerts for checkout keep coming, because they tell you when customers recover or when it gets worse.

In Azure Monitor, an **alert processing rule** can block notifications (remove action groups) for a scope and filter, with a schedule. Shape only; check the current CLI options:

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

Alerts are still recorded; only the notifications are blocked, so the timeline for the postmortem is complete.

**Afterwards: design so that the flood cannot happen.**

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

In Azure Monitor alerts, you get the same result by combining fewer alert rules based on symptoms, alert processing rules, and grouping in the incident tool. Whatever the tool, the principle is the same: **page on symptoms, ticket on causes**, and let a known root problem silence its results. [Chapter 5](#sre-burn-rate) covers burn-rate alerts based on symptoms.

**What great candidates add:**
- They make alert clean-up a named **incident role**, so the commander does not do it.
- They insist that a block is limited in scope and time, and recorded in the incident timeline.
- They measure the flood afterwards: alerts per incident, and the share that needed action. PulsePay's target is one page per incident and fewer than five alerts in the channel.
- They notice that retry storms are often **caused** by the clients of the alerting service itself, and link the alert design to retry budgets.

**Red flags:**
- "Mute the channel until it's over."
- Building more and more clever grouping on top of 400 noisy alert rules instead of deleting most of them.
- Paging on every cause alert "just in case".

**Interviewer follow-up:** *The block hid a real second failure: Redis went down at 18:30 and nobody noticed until 19:00. What went wrong?*

**Answer:** There are two likely reasons. The block may be too wide (it matched Redis alerts because of a loose name filter). Or the Redis failure appeared only as cause alerts while the checkout SLO was already burning because of scheme B. So the burn alert did not look "new". Fixes:

- limit blocks by dependency label, not by name pattern;
- review what is blocked every 30 minutes during the incident;
- have the alert clean-up person watch for alerts outside the blocked set.

A view of budget use per dependency (Q45) helps too: the share of failures caused by Redis would have jumped.

**Interviewer follow-up:** *Would an AIOps correlation tool solve this?*

**Answer:** It can help group alerts that share a time and a place in the system, and it can write a draft summary. It cannot fix alerts that should not exist. I would fix the alert design first, then test grouping on the alerts that remain.

I would measure whether it reduces pages per incident without hiding real ones (Q55).

---

## Part D · Organisation and practice

### Q52. Vikram asks you to build PulsePay's SRE function from two people (you and Kiran). What do you build in the first year, and what do you refuse to become?

"An SRE team, at last!" says Pankaj. "When do you take over the night shifts?"

"For which service?" asks the candidate.

"For all 40."

"Then you don't get an SRE team. You get your old team, with a new name on the door."

> **The idea:** An SRE team should raise the standard for other teams, not take over running their services.

**Short answer:** A small central SRE team that owns **reliability as a product**. It owns the SLO framework, standards for the observability platform, the incident and postmortem process, and the checks for being ready for production. It works by a mix of **advising** and short periods **inside** service teams. It also has a network of supporters ("champions") in teams.

Teams keep running their own services ("you build it, you run it"); SRE raises the lowest standard and handles the hardest problems.

What you refuse to become: an operations team with a new name that takes everyone's pager and toil. Protect this with a clear limit on operations work (the Google SRE books suggest at most 50%) and a production readiness standard before SRE shares any pager.

**Full answer:**

Common ways for SRE to work with teams, roughly as the Google SRE books and industry practice describe them:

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

1. **Months 1 to 3: stop the worst problems.** Set SLOs for the main user journeys (checkout, payouts). Add burn-rate alerts to replace the noise of 400 a night. Set up incident command roles and the postmortem process. These are the chapters of this track, and PulsePay's story spent its first months on them.
2. **Months 3 to 6: the platform.** OpenTelemetry standards and the Collector tier with Manoj's platform team, Log Analytics cost controls with Seema, dashboards as code, deployment annotations.
3. **Months 6 to 9: raise the lowest standard.** Production readiness reviews for tier-1 services, the resilience scorecard (Q46), time limits for postmortem actions, the first GameDays.
4. **Months 9 to 12: grow through others.** A champions network, SREs spending periods inside teams, chaos experiments run by service teams, SLOs for all tier-1 and tier-2 services.

**Hiring.** Add two more SREs in year 1. Mix two skills. One is deep software engineering (people who can read `payments-svc` code and fix a sync-over-async bug, where code blocks while waiting for async work). The other is deep operations (people who have carried a pager for systems spread over many machines).

Hire for curiosity and calm under pressure; both show in a fault-finding interview like Q47.

**The charter (the team's agreement), in one page.**

- What SRE owns: the SLO framework, the incident process, observability standards, the readiness standard.
- What service teams own: their services, SLOs, on-call and fixes.
- How teams work with SRE: office hours, readiness reviews, periods with SREs inside the team.
- The **limit on operations work**: if SRE's time on tickets, toil and pages goes above 50% for a month, the extra goes back to the owning teams.

That last rule is what stops SRE becoming the operations team again.

**How you measure the function.** Not by tickets closed. Use the share of tier-1 and tier-2 journeys with SLOs, and whether SLOs are met. Use pages per on-call shift and toil percentage (measured by sampling, not guessed). Also check whether postmortem actions are completed, and the trend in repeat incidents.

**What great candidates add:**
- They name what they will **not** do, and how that is enforced.
- They order the work by pain: the first result is fewer, better pages, because that wins the support of on-call engineers.
- They make Product a partner from day one through the error budget policy (Q56).
- They plan for their own team to last: the SRE team's on-call load counts too.

**Red flags:**
- "SRE will take over on-call for all 40 services."
- A plan that starts with tools ("first we buy an observability platform").
- No answer for how SRE can grow its effect beyond its number of people.

**Interviewer follow-up:** *Pankaj's operations team has eight people. What happens to them?*

**Answer:** Most of their work is real and needed, and many of them know production better than anyone. Some move into the SRE team if they want to build software engineering skills, with training and working in pairs.

Some become the incident management and network operations centre (NOC) function, which still exists. Some join platform engineering. What changes is that repeated manual work is measured as toil and removed by engineering, instead of given more people.

I would design this with Pankaj, not without him: he became a strong owner of the postmortem process in month 8.

**Interviewer follow-up:** *When does SRE take a service's pager?*

**Answer:** Only after a production readiness review. It needs SLOs and burn-rate alerts, a runbook for every page, dashboards and tested rollback. It needs a passing chaos experiment for each critical dependency, and an operations load below the agreed limit for a month.

And it can be undone: if the operations load of the service stays above the limit, the pager goes back to the development team until it is fixed. That is Google's "hand back the pager" principle, and it keeps everyone's interests aligned.

---

### Q53. PulsePay has about 40 services. How do you roll out SLOs across all of them without drowning in dashboards and alerts?

"40 services, two targets each," says Divya. "So I get 80 charts?"

"Which one would you open first?" asks the candidate.

"The one for the checkout."

"Then we build that one."

> **The idea:** Start from what users do, not from your list of services. A few journey SLOs are more useful than hundreds of charts.

**Short answer:** Do not start with 40 services; start with **user journeys**.

- About six journeys (checkout, payment links, payouts, refunds, merchant onboarding, the merchant dashboard) get user-facing SLOs that page.
- Tier-1 internal services get **dependency SLOs** measured by their callers, which create tickets, not pages.
- Everything else gets a basic health SLI and no SLO until someone needs one.

Define SLOs **as code**, create alerts, dashboards and reports from that one definition, and attach an error budget policy.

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

**The tier decides the effort:**

| Tier | What | SLO | Alerting |
|---|---|---|---|
| **Journey** | What merchants and shoppers experience | Availability and latency, per journey | Multi-window burn-rate pages |
| **Tier 1** | Services on a journey's critical path | Dependency SLO, caller-measured, tighter than the journey | Burn-rate tickets; page only if the journey also burns |
| **Tier 2** | Important but not on a synchronous critical path | Optional, often one availability SLO | Tickets |
| **Tier 3** | Internal tools, batch reports | None; basic health checks | Business-hours tickets |

**SLO as code.** PulsePay uses one YAML file for each SLO in the repository of each service, in its own simple format. (Open specifications such as OpenSLO, and generators such as Sloth for Prometheus, also exist; check their current state before you use them.)
A generator turns each file into Bicep alert rules for Log Analytics or Prometheus rules for `amw-pulsepay`. It also makes a Grafana dashboard and a row in the monthly report. Shape only:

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

The burn-rate pairs are the values the Google SRE Workbook advises for a 99.9% SLO, covered in [Chapter 5](#sre-burn-rate).

**Order of rollout:** checkout and payouts first (already done by month 3), then the other journeys, then dependency SLOs for tier 1, then tier 2 when asked. A team starts using an SLO by merging a file, not by building dashboards.

**What great candidates add:**
- They know SLOs are a **product decision**: Divya and the teams that deal with merchants agree the targets, and SRE advises on what is possible (Q45).
- They review SLOs quarterly and expect to change them.
- They keep the number of SLOs that page small enough that each page matters.
- They write SLIs from the caller's or user's point of view, never from inside the service alone.

**Red flags:**
- "Every service gets availability and latency SLOs at 99.99%."
- Hand-built dashboards and alerts per SLO.
- SLOs set by SRE alone.

**Interviewer follow-up:** *A team insists that its internal batch service needs a 99.99% SLO. What do you say?*

**Answer:** I would ask what happens to a user when it fails, and how quickly they would notice. If a nightly batch can be run again in the morning with no effect on merchants, 99.99% is the wrong kind of target.

A target for freshness or completion fits better ("reports complete by 07:00 on 99% of days"). For example, that still allows three late mornings a year. Then I would show the cost of 99.99%: about 4.3 minutes of downtime a month. That needs several zones, fast rollback and on-call readiness for a service that nobody uses at night.

**Interviewer follow-up:** *How do you stop SLO definitions drifting from the real code paths?*

**Answer:** The SLI queries use route names and role names, so a renamed endpoint makes the SLI's total fall towards zero. I alert on that: an SLO whose total number of events falls by more than half compared with last week creates a ticket for the owning team.

Contract tests in CI also check that the routes named in SLO files exist in the service.

---

### Q54. Anjali is burnt out. Talk to me about the economics of on-call.

> **The idea:** On-call costs people sleep and focus, and you can measure it. Treat it like a budget with targets.

**Short answer:** On-call has real costs that can be measured. They are interrupted work, lost sleep and slower work the next day. The biggest cost of all is people leaving. Manage it like any budget:

- measure pages per shift, pages outside working hours, time to confirm (acknowledge) and the share of pages that needed action;
- set targets (the Google SRE book suggests at most two incidents per 12-hour shift);
- make rotas big enough that each person is on call for a share of time they can keep up;
- pay fairly;
- spend engineering time to remove the causes of pages.

Every page that needs no action is a tax on your best people.

**Full answer:**

The costs, with illustrative numbers. In month 3, PulsePay's alert channel got about 400 alerts a night. Say 20 of those reached a phone, and each page costs an engineer about 30 minutes, including going back to sleep or back to concentration.

That is 10 hours a night of broken time, for perhaps one incident that needed action. Over a year, even before the human cost, that is thousands of engineer hours spent on noise.

"Ten hours every night," says Seema. "Nobody ever sent me a bill for that."

"You pay it the next day," says the candidate. "Somebody who slept for three hours changes your payment service."

The bigger costs are not in that sum. A tired engineer makes more mistakes the next day, and the same people then release changes to `payments-svc`. An engineer who leaves takes months of production knowledge with them. Anjali missing the real page in month 3 is the safety cost.

```mermaid
pie showData
  title Month 3 pages by outcome, one week, illustrative
  "Non-actionable, auto-resolved" : 61
  "Duplicate of another page" : 22
  "Actionable, cause alert" : 9
  "Actionable, user impact" : 3
```

**Targets PulsePay chose** (based on the Google SRE book's advice and adapted):

| Measure | Target |
|---|---|
| Pages per 12-hour shift | At most 2 incidents on average; anything above triggers review |
| Share of pages that were actionable | Above 80% |
| Out-of-hours pages per person per month | Tracked and trended; reviewed monthly |
| Rotation size | At least 6 to 8 engineers per rotation, so each person is on call one week in six or more |
| Time on call | At most 25% of an engineer's time; total operational work at most 50% |
| Compensation | An on-call allowance plus time off after any night with a page (PulsePay policy; follow local law and contracts) |

**Making rotas possible to keep up.** PulsePay is in the UK and EU, mostly in one time zone. So "follow the sun" (passing on-call between time zones) is not possible. The options:

- have a first and a second on-call person, so the second is rarely woken;
- split by journey (checkout and payouts) once each has enough people;
- move alerts that are not urgent to working hours.

The biggest help is still the alert design: once alerts paged only on SLO burn (Chapter 5), Anjali's weeks went from dozens of pages to two or three.

**Spending the budget.** Treat reducing pages as engineering work that pays back. A team whose service caused more than its share of pages gets reliability work first in its next sprint, under the error budget policy.

Toil that comes back is automated. Every page has a runbook, and every page without a runbook gets a near-miss review.

**What great candidates add:**
- They put numbers on it, even rough ones, and talk about people leaving as a cost.
- They know the safety argument: too many alerts cause real pages to be missed.
- They treat the health of on-call staff as an early warning of incidents.
- They mention pay and local employment rules without pretending to be HR.

**Red flags:**
- "On-call is part of the job." True, but it does not tell you whether it can be kept up.
- Solving burnout only with a bigger rota, without reducing noise.
- No measure of how many pages needed action.

**Interviewer follow-up:** *Leadership says the on-call allowance is too expensive. How do you respond?*

**Answer:** With a comparison. Compare the allowance with the cost of replacing one experienced engineer (hiring, months to learn the job, lost production knowledge). Also compare it with the incident cost of a missed page like Anjali's in month 3.

Then I would offer to reduce the cost the right way: fewer pages means fewer days off to give. If the allowance is cut while pages stay high, the cost comes back as people leaving.

**Interviewer follow-up:** *One engineer gets paged far more than the others. Why, and what do you do?*

**Answer:** Possible causes:

- their rota covers a noisier service or time (end of month, batch runs);
- they confirm alerts first and become the person everyone escalates to;
- people pull them in informally because they know a system best.

I would look at the data (pages by person, by service, by hour) and fix the system. Balance the cover again. Write down the knowledge they have so others can respond. Make sure escalation goes through the rota, not to their personal phone.

---

### Q55. Should PulsePay use AIOps or the Azure SRE Agent? What are the trade-offs?

> **The idea:** AI help is safest where you can check the answer easily. Anything that changes production needs a person to approve it.

**Short answer:** Use AI help where the result is cheap to check and slow for a person to do. Examples: summarising an incident, gathering information, and writing and running read-only KQL. Also linking alerts with recent changes and suggesting runbook steps.

Be careful where it acts: anything that changes production should need a person's approval, run under an identity with narrow permissions and be fully recorded. The **Azure SRE Agent** is generally available (announced March 2026, billed in Azure Agent Units, with a 30-day trial).

Test it by replaying past incidents and measuring the time to the correct diagnosis and the rate of wrong suggestions, not with a demo.

**Full answer:**

What AI help can do well in operations today:

- **Gathering information:** put the alert, the recent releases, the related dashboards and the last similar postmortem into one summary.
- **Query writing:** draft KQL for a question ("which dependency slowed down in slow checkout traces?") and run it read-only.
- **Linking:** group alerts by time and place in the system, and point out a change that came before the symptoms.
- **Communication drafts:** a status page update or an incident summary for Kavya to edit.
- **Toil:** routine diagnostics that follow a runbook.

What it can get wrong: causes that sound right but are wrong (especially when telemetry is incomplete, as in Q50). Also confident summaries that miss the second failure (Q51). And actions whose range of damage the model does not understand.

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

The **Azure SRE Agent** is Microsoft's managed agent for this. Microsoft announced its general availability in March 2026. It is billed in Azure Agent Units, and a 30-day trial was added in August 2026.

Some Learn pages still call it preview, which seems to be out of date. Its exact features, supported data sources, action modes and permission model change quickly, so check the current docs before you design around any one feature.

How PulsePay would introduce it (or a similar tool) safely:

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

Safety rules:

1. **Read-only by default.** The agent's identity has Log Analytics Reader and similar roles. Write actions need a separate, scoped identity and explicit human approval per action.
2. **Evidence, not only conclusions.** Every suggestion links to the queries and traces it is based on, so a person can check it quickly.
3. **Testing before trust.** Replay 20 past PulsePay incidents (the blackout, the month-6 SEV1, the month-9 lock) and score them. Did it find the right cause, how fast, and how often was it confidently wrong?
4. **Cost and data.** Agent units cost money for each use; watch it like any other bill with Seema. Also check where the agent processes data, against the residency design (Q42).
5. **Skills.** Keep people practised. Some GameDays still run without the agent, so the team can find faults when it is unavailable or wrong.

**What great candidates add:**
- They separate **help with diagnosis** from **acting on its own**. They allow it to act alone only for actions that are easy to check and can harm little.
- They suggest a real test (replay past incidents) and a measure (time to correct diagnosis, rate of wrong leads).
- They say that AI makes telemetry quality **more** important, not less: an agent reasoning over broken traces will be confidently wrong.
- They are careful about product features and say what they would check.

**Red flags:**
- "AIOps will replace on-call."
- Giving an agent Contributor (change rights) on the production subscription.
- Rejecting it completely without testing. Used with care, it can save minutes in every incident.

**Interviewer follow-up:** *The agent suggested the wrong root cause during a SEV1 and the on-call engineer followed it for 20 minutes. Whose fault is that?*

**Answer:** It is a problem of the system, and the postmortem should treat it that way. Why was the suggestion convincing: did it link evidence, or only state things? Did the engineer have the time and tools to check it?

Did the incident commander's process include "check the idea before you act"? Actions might be: require evidence links in every suggestion, and add the incident to the agent's test set. Also train responders to treat what the agent says as an idea to test.

It is the same principle as Amit's config change: the question is what made the wrong action seem reasonable at the time.

**Interviewer follow-up:** *Would you let it auto-remediate anything?*

**Answer:** Yes, for a short list of actions that are low-risk, can be undone and are already automated in runbooks. Examples: restarting one stuck pod, adding replicas to a queue consumer within limits, saving a memory dump.

Each with a rate limit, an audit log and an off switch. Not rollbacks of shared services, not failovers, not changes to alert rules.

---

### Q56. Divya wants daily releases. Pankaj wants a deploy freeze. You're in the room. How do you negotiate reliability against velocity?

> **The idea:** Agree the rule before the next incident, so that data decides instead of the loudest voice.

**Short answer:** Turn the argument into an agreement made **before** the next incident: an **error budget policy**. The SLO says how much unreliability is acceptable. While budget remains, teams release as fast as they like.

As the budget runs low, risky changes need more care. When it is used up, the team moves to reliability work until it recovers.

Then show both of them that the real conflict is smaller than it looks. The habits that make releases safer (small changes, canaries for code **and** config, fast rollback) also make them faster. The DORA research (a long study of software delivery) has found for years that speed and stability tend to improve together.

**Full answer:**

"So who's right?" asks Vikram. "Divya or Pankaj?"

"Yes," says the candidate.

The month-2 war, which the story covers: Divya ("ship faster, competitors release daily") against Pankaj ("freeze deploys, every release breaks something"). Both are partly right. Divya is right that slow, big releases are risky and expensive.

Pankaj is right that PulsePay's releases in week 1 were unsafe. Neither of their solutions fixes the real cause: changes were released without gradual rollout, and were measured by the wrong signals.

**The error budget policy** (agreed by Vikram, Divya, Pankaj and the service owners, and published):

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
| **Restricted** (0 to 25% left) | Only low-risk changes and reliability fixes, plus features with Kiran's sign-off |
| **Frozen** (budget used up) | Only reliability fixes, security patches and changes required by law for the affected service; postmortem actions go to the front of the queue |
| **Recovering** | As Restricted, until 7 days of burn rate under 1 |
| **Exception** | Divya may override a freeze twice a quarter for a business-critical release, in writing, with Vikram's agreement and extra safeguards |

What makes this work:

- **It is agreed in calm times.** Nobody argues about the policy during an incident; they apply it.
- **It's per service or journey,** so `payout-worker` burning its budget doesn't freeze `merchant-api`.
- **Attribution matters** (Q45): budget burned by a card-network outage triggers acquirer work, not a freeze on PulsePay's own teams.
- **It gives Divya speed** while there is budget, which is most of the time. It gives Pankaj a **firm, measured signal** to slow down instead of a feeling.

**The deeper argument: safety makes speed possible.** Show the before and after with PulsePay's own numbers (illustrative). Config changes moved to gradual rollout with automatic rollback based on burn rate (PM-2026-001, actions A4 and A6).

After that, releases rose from about twice a week to several times a day. The share of changes that failed fell, and the time to restore service fell from tens of minutes to a few.

```mermaid
flowchart LR
  A["Smaller changes"] --> B["Canary for code<br/>and config"]
  B --> C["Fast automatic<br/>rollback"]
  C --> D["Less budget burned<br/>per bad change"]
  D --> E["More budget left<br/>for shipping"]
  E --> F["More frequent,<br/>smaller releases"]
  F --> A
```

That is the pattern the DORA research has reported across thousands of organisations: the best performers release more often **and** fail less.

**How you run the meeting:**

1. Start from what each wants for the business: merchants get features (Divya), merchants do not lose sales (Pankaj).
2. Put the SLO and the budget on screen. "Here's how much unreliability merchants will tolerate. Here's how much we've used."
3. Propose the policy, and let them argue about the limits, not the principle.
4. Name the investments that make the trade-off smaller (gradual rollout, feature flags, faster rollback), and ask Divya to pay for one of them, because it gives her speed.
5. Agree to review the policy after one quarter with data.

**What great candidates add:**
- They present the error budget as **permission to take risk**, not only as a brake.
- They talk about money: what a minute of checkout downtime costs merchants, and what a late feature costs.
- They know the DORA metrics and use them as the shared score. These are how often you release, time from change to release, share of changes that fail, and time to restore.
- They make sure the policy has a way to make exceptions, so people do not go around it informally.

**Red flags:**
- Taking a side: "SRE says freeze" or "SRE says ship".
- A policy nobody with authority has signed.
- Freezes started by feelings or one bad day instead of budget data.

**Interviewer follow-up:** *The checkout budget is used up, and Divya has a launch next week for a large merchant that a contract requires. What happens?*

**Answer:** That is exactly what the exception path is for. Vikram decides, with the data: how far over budget you are, what is causing the burn, and how risky the launch change is.
Often the answer is "release it behind a feature flag for that merchant only, with a canary and a clear rollback plan. Meanwhile, the team keeps working on the reliability fixes".

The policy keeps the decision visible and owned, instead of an informal "just this once" that becomes normal.

**Interviewer follow-up:** *Pankaj says: "Error budgets mean we're planning to fail." How do you answer?*

**Answer:** We are planning for failures that will happen anyway, and deciding in advance how much we will accept. 100% is not possible, and trying to reach it costs speed and money for improvements that merchants cannot notice.

A 99.9% target says "43 minutes a month is the most we'll accept". That is stricter and clearer than "never fail", which nobody can measure or achieve. The budget also protects his team: when it runs out, reliability work wins by policy, not by argument.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| High latency, low CPU, low DTU, no errors: first thought? | Requests are waiting, not working; find the queue |
| Little's law? | Requests in progress = requests per second × time per request |
| USE method? | For each resource: utilisation (how busy), saturation (how much waits), errors |
| Why can't you tail-sample across regions? | Tail sampling needs every span of a trace in one Collector |
| Burn rate of 2% errors in a 5% slice, 99.9% SLO? | 1, so only the 3-day ticket alert sees it |
| Fast-burn page thresholds for 99.9%? | 14.4 over 1 h and 5 m; 6 over 6 h and 30 m |
| What does moving a table to Auxiliary / Lake do to its alerts? | Stops them |
| Dead man's switch? | An always-firing alert watched by something outside the pipeline |
| Where should personal data be removed from telemetry first? | In the SDK, before it's ever exported |
| Serial availability of 99.95% × 99.9%? | About 99.85% |
| Chaos Studio status? | Not retiring; Workspaces and Scenarios generally available (November 2026); classic gets critical fixes only |
| Service-direct vs agent-based fault? | Through Azure's management layer vs an agent inside the VM |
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

## Summary

- Keep raw telemetry where residency rules require, and join views on top.
- Monitor the monitoring with signals that don't depend on it.
- Low resource use and high latency means work is waiting.
- Watch important slices of traffic, not only the total.
- Error budgets and on-call targets turn arguments into agreed rules.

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
