---
title: Chapter 6 · Azure Monitor architecture and cost
track: Observability and SRE
date: 2026-12-02
summary: How PulsePay's Log Analytics bill tripled and a critical alert went silent after a table moved to Auxiliary, and how to fix both by understanding Azure Monitor's moving parts (workspaces, the Azure Monitor workspace for Prometheus, workspace-based Application Insights, data collection rules and the Azure Monitor Agent), choosing table plans and retention deliberately, trimming data with DCR transformations, sampling in the right place, investigating cost with the Usage table, and putting guardrails around all of it.
---

## In short

Azure Monitor is not one product. It's a family of stores, collectors and rules that share a portal. Most cost surprises and most silent failures come from not knowing which part does what.

- **Log Analytics workspaces** store logs, and Application Insights data, in **tables**. You pay mainly for what you **ingest**, and for how long you **retain** it beyond what's included.
- The **Azure Monitor workspace** is a separate store for **Prometheus metrics**, with 18-month retention, billed on ingestion and query.
- **Application Insights** is now always **workspace-based**: its data lands in `App*` tables in a Log Analytics workspace. Classic resources were retired on 29 February 2024.
- **Data collection rules (DCRs)** describe what to collect, where to send it and how to **transform** it with KQL *before* it's stored. The **Azure Monitor Agent** reads them. Dropping data in a DCR is the cheapest byte you'll ever store.
- **Table plans** decide what a table costs and what you can do with it. **Analytics** is full-featured. **Basic** has 30 days of interactive retention and charges you when you query. **Auxiliary / Lake** is the cheapest to ingest, but **moving a table to Auxiliary stops its alerts**. You can switch a table's plan **once a week**.
- **Sampling** cuts trace volume, either in the SDK or in the OpenTelemetry Collector. Each has a cost and an accuracy trade-off.
- **Cost investigation** starts with the `Usage` table and the `_BilledSize` column, and ends with a guardrail so the same surprise can't happen twice.

The rule of thumb this chapter builds: **decide the value of every table before you decide its plan, and never change a plan without checking what reads it.**

> 🔗 **Deep dive:** the operations-baseline view of Azure Monitor (one agent, one rule, one destination) and workspace design for a whole estate are in the Azure Infrastructure track's [Azure Monitor: one agent, one rule, one destination](#az-ops-hybrid/h-azure-monitor-one-agent-one-rule-one-destination) and [Log Analytics workspace design: central vs per team](#az-ops-hybrid/h-log-analytics-workspace-design-central-vs-per-team). The FinOps practice behind the bill is in [FinOps and cloud economics on Azure](#ea-finops). This chapter is the SRE's view: what the telemetry stack costs, what breaks when you cut it, and how to cut safely.

## The 3:00 AM outage

### Month 4, Monday 08:05: one chart

**Aparna Deo** is PulsePay's FinOps analyst, and she owns the Log Analytics bill. On Monday morning she sends you a message with one chart and one sentence: "Log Analytics for month 3 is **3.1 times** month 1. Can we talk before Sharad sees this?"

You open the chart on your phone in the lift. The line is flat, then it bends, then it climbs like a ski jump. Traffic over the same three months grew by a few percent. Somewhere in PulsePay, telemetry has started growing on its own, and nobody has noticed except the person who pays for it.

The chart is daily ingestion into `law-pulsepay-prod`. It's flat for month 1, rises gently through month 2 as services adopt OpenTelemetry, then climbs steeply in month 3, exactly when everyone was debugging alerts and the 2% leak from [Chapter 5](#sre-burn-rate). (All numbers in this chapter are illustrative and relative. Prices change and depend on region and agreement, so check the Azure Monitor pricing page for real figures.)

### Monday 11:00: where the gigabytes came from

You, Aparna, **Ninad Sapre** (platform) and **Sayali Jog** (SRE lead) spend an hour with one KQL query against the `Usage` table, which records billable ingestion per table per hour. The answer is uncomfortable but clear:

```mermaid
pie title Billable ingestion by table, last week of month 3
  "ContainerLogV2 at debug level" : 41
  "AppTraces from the OTel log bridge" : 19
  "AppDependencies" : 11
  "AzureDiagnostics from SQL and Service Bus" : 9
  "PayoutAudit_CL" : 8
  "AppRequests incl. health probes" : 6
  "Everything else" : 6
```

*Percentages of billable volume. Two of the top three tables hold the same log lines twice.*

What the hour uncovers:

- **Debug logging left on.** During the month-3 investigations, five teams switched their services to `Debug` "for a day". Nobody switched back. Debug lines from `checkout-api`, `payments-svc` and `fraud-svc` now make up most of `ContainerLogV2`.
- **Every log line stored twice.** When teams adopted the OpenTelemetry log bridge in month 2, logs started flowing to Application Insights as `AppTraces`. But the services also still wrote to stdout, which Container insights collects into `ContainerLogV2`. Same lines, two tables, two bills.
- **Health probes as requests.** Kubernetes liveness and readiness probes hit every pod every few seconds. Each one became a row in `AppRequests`.
- **Diagnostics with every category on.** Azure SQL and Service Bus diagnostic settings were created with "all logs" during the blackout investigation in month 1. Some categories are verbose and nobody queries them.
- **No transformations anywhere.** Not one DCR dropped or trimmed a single row before storage.

### Friday 17:30: the quick fix

The meeting ends with a sensible plan: turn off debug logging, remove the duplicate path, filter health probes, add DCR transformations. That's a week of careful work across several teams.

On Friday afternoon, under pressure to show something before the month-end report, Ninad looks for a faster win. `PayoutAudit_CL`, a custom table fed by `payout-worker` through the Logs Ingestion API, holds a row for every state change of every payout. It's high volume, and almost nobody queries it by hand. The portal offers the **Auxiliary / Lake** plan for custom tables, with much lower ingestion cost. Ninad switches the table to Auxiliary at 17:30, notes it in the platform channel, and goes home pleased.

Nothing in his path warns him that a log search alert reads that table.

### Tuesday 03:00: the alert that didn't fire

The alert is called `payouts-bank-ack-missing`. It was written by the payments team in month 1 and it's one of the few cause alerts that survived the [Chapter 5](#sre-burn-rate) clean-up, because it watches something the payouts SLO can't see. `payout-worker` marks a payout "completed" when it hands the payment file to the bank. The bank then sends an acknowledgement. The alert fires if payouts sent to a bank have no acknowledgement within two hours.

At 01:10 on Tuesday a partner bank's file gateway rejects PulsePay's overnight batch because of an expired signing certificate on the bank's side. **312 payouts** sit unacknowledged. The payouts SLO is green, because from `payout-worker`'s point of view everything completed in seconds. The one alert designed for this failure reads `PayoutAudit_CL`. Since Friday, that table has been on the Auxiliary plan, and **Auxiliary tables don't support alerts**.

At 03:00 nobody is paged. At 07:40, merchants start emailing **Ashwini Kher**'s team asking where their money is. At 08:15 **Anjali Wagh**, on call, finds the rejected batch in the bank's portal. The payouts reach merchants on Tuesday afternoon, a day late.

```mermaid
timeline
  title Month 4, the bill and the silent alert
  section Week 1
    Monday 08.05 : Aparna reports the bill at 3.1 times month 1
    Monday 11.00 : Usage query finds debug logs and duplicate paths
    Friday 17.30 : PayoutAudit_CL moved to Auxiliary for a quick saving
  section Week 2
    Tuesday 01.10 : Bank rejects the overnight payout batch
    Tuesday 03.00 : payouts-bank-ack-missing does not fire
    Tuesday 07.40 : Merchants ask where their payouts are
    Tuesday 08.15 : Anjali finds the rejected batch
    Tuesday 16.00 : 312 payouts resubmitted and acknowledged
  section Week 2 and 3
    Friday 17.30 : Earliest moment the plan can switch back
    Week 3 : DCR split, guardrails and cleanup cut ingestion by about 60 percent
```

*The cost problem and the reliability problem turn out to be the same problem: nobody knew what each table was for.*

### Why it couldn't simply be undone

On Tuesday morning the obvious fix is "switch it back". Ninad tries. A table's plan can be switched **once a week**, and he used that switch on Friday. The table stays on Auxiliary until Friday evening.

The team needs a workaround for four days, and finds one in the DCR. The data collection rule behind `PayoutAudit_CL` is edited so the same incoming stream is sent to **two** tables: every row still goes to `PayoutAudit_CL` on Auxiliary, and a KQL transformation copies only the bank-submission and bank-acknowledgement events, a few percent of the volume, into a new small table, `PayoutBankEvents_CL`, on the Analytics plan. The alert is repointed to the new table by lunchtime. It's such a good design that it becomes the permanent one, and `PayoutAudit_CL` stays on Auxiliary on purpose.

### What the review found

Sayali runs the review blameless, and opens with the line that matters: "Ninad did exactly what the portal invited him to do, to solve a problem we asked him to solve. Nothing told him what depended on that table." Ninad, who had already written a long apology in the channel, is asked to delete it and co-author the fix instead.

The findings:

1. **No table had a declared purpose.** Nobody could say which tables fed alerts, which fed dashboards, which were kept for audit, and which were simply noise.
2. **Plan changes had no guardrail.** The plan change was an ordinary write in the Activity log. No alert watched for it, and no check compared it with alert rules.
3. **Cost controls were all after the fact.** The only cost signal was the monthly bill. No budget, no anomaly alert on ingestion, no daily review.
4. **Data was cut at the wrong layer.** Teams reduced cost by changing plans after storage instead of by dropping and trimming data before storage.
5. **Debug logging had no expiry.** "For a day" meant forever.

**Sharad Gharpure**'s ask is short: "Halve the bill without losing anything we use. And make sure no saving ever silences an alert again." Aparna adds the FinOps version: "And give me a daily number, not a monthly surprise."

### The design goal for month 4

> **Every table has an owner, a purpose and a plan chosen from that purpose. Data that nobody uses is dropped before storage. Data that feeds alerts stays on Analytics. Every plan change is checked against the alert rules that read the table. Ingestion is watched daily.**

## How it works under the hood

### The big picture: a sorting office

Think of Azure Monitor as a postal sorting office. Letters (telemetry) arrive from many senders: pods, VMs, Azure services, your application code. **Collectors** pick them up: the Azure Monitor Agent, Container insights, the OpenTelemetry SDKs and Collector. At the sorting desk, **data collection rules** read each letter's label, throw away junk mail, black out anything private, and decide which shelf it goes on. The **shelves** are the stores: tables in a Log Analytics workspace for logs and traces, and an Azure Monitor workspace for Prometheus metrics. **Readers** come to the shelves: KQL queries, alert rules, workbooks and Grafana.

Every cost decision is about one of three things: how many letters you accept, which shelf they go on, and how long they stay there.

**In plain English:** Azure Monitor collects telemetry from many places, can filter and reshape it on the way in, stores it in one of two kinds of store, and lets queries, alerts and dashboards read it back. You pay for what's stored, for how long, and sometimes for each read.

Where the analogy breaks: a sorting office returns undeliverable letters to the sender. A DCR that drops a record tells nobody, and the record is gone for good.

```mermaid
flowchart LR
  subgraph src["Sources"]
    Aks["Azure Kubernetes Service"]
    Code["App code with<br/>OpenTelemetry"]
    Paas["Azure SQL Database<br/>and Service Bus"]
  end
  subgraph col["Collection"]
    Ama["Azure Monitor Agent<br/>and Container insights"]
    Otel["OTel Collector"]
    Diag["Diagnostic settings"]
  end
  Dcr["Data collection rules<br/>with KQL transformations"]
  Law["Log Analytics<br/>law-pulsepay-prod"]
  Amw["Azure Monitor workspace<br/>amw-pulsepay"]
  Appi["Application Insights<br/>appi-pulsepay"]
  Amg["Azure Managed Grafana<br/>amg-pulsepay"]
  Aks --> Ama
  Code --> Otel
  Paas --> Diag
  Ama --> Dcr
  Otel --> Appi
  Otel --> Amw
  Diag --> Dcr
  Dcr --> Law
  Appi --> Law
  Ama --> Amw
  Law --> Amg
  Amw --> Amg
```

*Two stores, one lens, one routing layer. Application Insights is a view over tables in the Log Analytics workspace, not a separate store.*

**A worked example: one log line's journey.** `payments-svc` logs `Payout po_8KQ2 queued` at `Information` level in month 3:

1. The OpenTelemetry log bridge sends it through the Collector to `appi-pulsepay`, which writes a row to `AppTraces`. **Bill 1.**
2. The same line also goes to stdout. Container insights picks it up and, through its DCR, writes a row to `ContainerLogV2`. **Bill 2.**
3. Neither path has a transformation, so both rows keep every column.
4. A dashboard in `amg-pulsepay` queries `AppTraces`. Nobody queries the `ContainerLogV2` copy.

One line, two stored copies, one reader. Multiply by every line from 40 services, and you have the second-biggest slice of Aparna's pie chart.

> **Boundary check:** this picture covers telemetry PulsePay sends. Azure's platform metrics (CPU on a VM, Service Bus message counts) are collected and kept for a limited period without you configuring anything; you pay only when you route them somewhere else, alert on them or query them at scale. Check the current docs for platform-metric retention before you rely on it for long-range trends.

**Edge cases and exceptions:**

- **Data with no DCR.** Some diagnostic settings data reaches the workspace without a standard DCR. Only the workspace transformation DCR can touch it; anything it doesn't cover is stored as sent.
- **Two routes to one table.** If both the Azure Monitor Agent and a diagnostic setting send the same data, you get duplicate rows. Check the `_ResourceId` and source columns before assuming a service is unusually chatty.

### Log Analytics workspaces: one or many

A **Log Analytics workspace** is a container for tables, with its own region, access model, retention defaults and billing. The general guidance, covered fully in the Azure Infrastructure track's [workspace design section](#az-ops-hybrid/h-log-analytics-workspace-design-central-vs-per-team), is **as few workspaces as you can**, splitting only for data residency, a separate security operations team, or a genuinely different cost or retention profile. Access control on its own is not a reason, because **resource-context access** and **table-level RBAC** let one workspace serve many teams.

PulsePay's decision, recorded as an ADR in month 4:

- **`law-pulsepay-prod`** in UK South holds all production logs and Application Insights data. PulsePay's data protection lead accepted one region for operational logs on the condition that DCR transformations remove card data and personal identifiers before storage (PulsePay's decision, for illustration; your own residency rules may differ).
- **`law-pulsepay-nonprod`** holds dev and test. It has shorter retention and a **daily cap**, so a runaway test can't produce a surprise bill.
- Security event data goes to the security team's own workspace, with longer retention and SOC-only access.
- No per-team workspaces. Teams query their own resources through resource-context access.

A single production workspace matters for SRE work in a way that's easy to miss: **cross-service KQL forensics** (joining `AppRequests` from `checkout-api` with `AppDependencies` from `payments-svc` and `AzureDiagnostics` from Azure SQL) is a simple query in one workspace and a slow, awkward one across several. [Chapter 7](#sre-kql) depends on it.

**In plain English:** a workspace is the box your log tables live in. Fewer boxes make investigation easy and commitments cheaper; you only split when a law, a separate security team or a very different budget forces you to.

**The everyday analogy:** one central library versus a reading room in every department. The central library has one catalogue, so a researcher can follow a story across every subject in an afternoon. Departmental rooms feel convenient until the story crosses departments, and it always does. Where the analogy breaks: in Azure, the "reading room" convenience (each team seeing only its own data) is available inside one workspace, through resource-context access.

**A worked example: one question, two estates.** "Show me checkout requests that failed while `payments-svc` waited more than a second on Azure SQL."

| | One workspace | One workspace per team |
|---|---|---|
| Tables involved | `AppRequests`, `AppDependencies`, `AzureDiagnostics` | The same three, in three workspaces |
| The query | A plain join | `workspace("...")` references for each, with each workspace's own retention and permissions |
| Who can run it | Anyone with read access to the three resources | Only someone granted all three workspaces |
| At 03:00 | Two minutes | Twenty minutes and a permissions request |

> **Boundary check:** one workspace is a default, not a rule. Data residency, a SOC that needs separate access and retention, and a non-production estate with a daily cap are real reasons to split. And a single workspace concentrates risk: a bad workspace-level change (a retention default, a transformation, a cap) hits everything at once, which is why PulsePay manages its settings in Bicep.

**Edge cases and exceptions:**

- **Cross-region resources.** Resources in one region can send to a workspace in another, but you may pay for data transfer and accept a residency trade-off. Record that in the ADR.
- **Table-level RBAC** restricts which tables a role can read, but a user with resource-context access to a resource sees all of that resource's rows. Test the combination before promising a team "they can't see payments data".

### The Azure Monitor workspace: a separate home for Prometheus

Prometheus metrics don't go into Log Analytics. **Azure Monitor managed service for Prometheus** stores them in an **Azure Monitor workspace**, a different kind of resource that just happens to share the word "workspace". PulsePay's is `amw-pulsepay`.

What you need to know as an SRE:

- It's a time-series store queried with **PromQL**, not KQL.
- Data is kept for **18 months**.
- It's billed on **samples ingested and samples queried**, not on gigabytes. The cost driver is **cardinality**: the number of unique label combinations, multiplied by how often you scrape. A `merchant_id` label on a metric (the month-1 mistake from [Chapter 1](#sre-pillars)) multiplies samples by the number of merchants.
- Sources are the AKS and Arc-enabled Kubernetes add-ons, plus **remote-write** from any Prometheus-compatible sender.
- Rule groups (recording and alert rules) are evaluated by Azure, as you saw in [Chapter 5](#sre-burn-rate).

The cost levers here are the scrape interval, dropping unused metrics at scrape time, and controlling labels. They're cheaper and safer than anything you can do after the data has landed.

**In plain English:** Prometheus metrics live in their own store, the Azure Monitor workspace. You pay by the number of data points stored and read, so the question is never "how many gigabytes?" but "how many different series, how often?".

**The everyday analogy:** a fleet of electricity meters read every 30 seconds. One meter per house is fine. Add a separate meter for every appliance in every house and the meter reader's round becomes a career, even though each reading is tiny. Labels are the appliances.

**A worked example: the cost of one label** (illustrative). `http_server_request_duration_seconds` is a histogram; with 12 buckets plus a sum and a count, each label combination is 14 series.

| Labels | Combinations | Series | Samples a day at a 30-second scrape |
|---|---|---|---|
| service (40) × route (10 on average) × status class (5) | up to 2,000 | up to 28,000 | about 80 million |
| Add `merchant_id` with 5,000 active merchants | up to 10 million | up to 140 million | about 400 billion |

Not every combination occurs, so real numbers are lower, but the multiplication is the point: one careless label can turn a rounding error into the largest line on the bill.

> **Boundary check:** the Azure Monitor workspace is a metrics store, not a log store. You can't put a merchant's payout story in it, and its PromQL can't join to KQL tables directly. Use it for fast, cheap aggregates and alerting, and keep high-cardinality detail in traces and logs.

**Edge cases and exceptions:**

- **Series churn.** A label that changes on every deploy (a pod name, a version hash) creates new series each time while the old ones go stale. The store bills the new samples, and queries over long ranges touch many dead series.
- **Recording rules cost samples too.** They save query time, but each one writes new series. Record what dashboards and alerts actually use.

### Application Insights is a lens on a workspace

Every Application Insights resource today is **workspace-based**. Classic, standalone resources were retired on 29 February 2024. `appi-pulsepay` is linked to `law-pulsepay-prod`, and everything it collects lands in Log Analytics tables:

| Telemetry | Table in the workspace | Typical cost share at PulsePay |
|---|---|---|
| Incoming requests (server spans) | `AppRequests` | Medium; inflated by health probes |
| Outgoing calls (client spans) | `AppDependencies` | High; every SQL, Redis and HTTP call |
| Logs through the OpenTelemetry log bridge | `AppTraces` | High; driven by log level |
| Exceptions | `AppExceptions` | Low, unless something is very wrong |
| Custom events | `AppEvents` | Low to medium |
| Availability tests | `AppAvailabilityResults` | Low |

The Application Insights resource itself is the **lens**: the application map, transaction search, failures and performance views read those tables. So Application Insights cost *is* Log Analytics cost, governed by the same table plans, retention and transformations.

On the SDK side, two things changed recently, and both matter for cost because they decide *what* is sent:

- Microsoft now steers new .NET, Node.js and Python apps to the **Microsoft OpenTelemetry Distro** (packages `Microsoft.OpenTelemetry`, `@microsoft/opentelemetry` and `microsoft-opentelemetry`). Its GA status isn't confirmed on the page, so check the current docs. Teams already on the **Azure Monitor OpenTelemetry Distro** need no action, and Java stays on the Azure Monitor distro's agent (3.7.9 at the time of writing).
- The **Application Insights .NET SDK 3.x** is now OpenTelemetry-based, OpenCensus is retired, and **direct OTLP ingestion** into Azure Monitor is GA (check the current docs for the date and the endpoint details). An OpenTelemetry Collector can therefore send straight to Azure Monitor over OTLP.

[Chapter 2](#sre-otel) walks through the distros and the Collector. Here, just remember that the SDK and Collector settings are your first and cheapest cost control.

**In plain English:** Application Insights doesn't keep its own copy of anything. It's a set of screens that read `App*` tables in your workspace, so its cost is simply those tables' cost.

**The everyday analogy:** a pair of reading glasses. The glasses make the page easier to read, but the words are in the book. Buying a cheaper pair doesn't make the book shorter.

**A worked example: what one checkout writes.** One unsampled `POST /checkout` (illustrative) writes 1 row to `AppRequests` (the server span), about 6 rows to `AppDependencies` (fraud scoring, Redis, SQL and the call to `payments-svc`), 4 rows to `AppTraces` at `Information` level, and 0 rows to `AppExceptions` if all goes well. Dependencies and log lines, not requests, are where the volume is, which matches the cost-share column above.

> **Boundary check:** the lens is only as good as the tables behind it. Move `AppDependencies` to a plan with reduced KQL or short retention and the application map and transaction views can thin out or break for older data. Check what the portal experiences need before changing plans on `App*` tables.

**Edge cases and exceptions:**

- **Two Application Insights resources, one workspace.** Both write to the same `App*` tables, told apart by `_ResourceId`. Queries in the workspace see both; queries in each resource see only their own.
- **Local authentication.** Disable instrumentation-key-only ingestion and use Entra ID authentication where your SDK supports it (check the current docs), so a leaked connection string can't be used to flood your tables.

### Data collection rules and the Azure Monitor Agent

A **data collection rule (DCR)** is a small, declarative ETL definition. It says:

1. **What** to collect (streams: performance counters, Syslog, container logs, a custom stream from the Logs Ingestion API).
2. **How to transform** it, with a KQL query that runs on each incoming record *before* storage.
3. **Where** to send it (destinations: a Log Analytics workspace, an Azure Monitor workspace).
4. **Which table** each transformed stream lands in (data flows).

The **Azure Monitor Agent (AMA)** on VMs and the Container insights agent on AKS read their DCRs and send data accordingly. Applications and pipelines can push their own data through the **Logs Ingestion API**, which also goes through a DCR.

```mermaid
sequenceDiagram
  participant W as payout-worker
  participant I as Logs Ingestion API
  participant D as DCR transformation
  participant A as PayoutBankEvents_CL on Analytics
  participant X as PayoutAudit_CL on Auxiliary
  participant R as Log search alert
  W->>I: POST batch of payout audit events
  I->>D: Custom stream Custom-PayoutAudit
  D->>X: Flow 1, every row, PII columns removed
  D->>A: Flow 2, only bank submit and ack events
  R->>A: Every 5 minutes, unacknowledged after 2 hours
  Note over X: Cheap bulk storage, no alerts
  Note over A: Small, alertable, interactive
```

*One incoming stream, two data flows, two tables, two plans. The month-4 workaround became the design.*

There are two kinds of DCR to know:

- **Standard DCRs**, used by the Azure Monitor Agent, Container insights, the Logs Ingestion API and others.
- The **workspace transformation DCR**, one per workspace, which applies a transformation to supported tables for data that arrives *without* its own DCR, such as some diagnostic settings data. Check the current docs for which tables support it.

**Multi-stage transformations** (chaining transformation steps) are in preview at the time of writing.

**In plain English:** a DCR is a small recipe attached to a data source: collect this, reshape it like so, and put the result in that table. Agents and the Logs Ingestion API follow the recipe.

**The everyday analogy:** a standing order at a print shop. "Every Monday: take our files, black out the phone numbers, print the summary in colour for the board and the full copy in greyscale for the archive." Nobody has to remember the instructions; they come with the order. Where the analogy breaks: change the standing order and every future job changes silently, with no proof copy to approve first.

> **Boundary check:** a DCR shapes data on the way in; it can't reach back. Rows stored before a DCR change keep their old shape and their old table, so after the month-4 split, `PayoutBankEvents_CL` started empty: the repointed alert couldn't see anything submitted before the split, and needed two hours of new data before it could fire at all.

**Edge cases and exceptions:**

- **Schema drift.** If `payout-worker` starts sending a column the stream declaration doesn't list, the extra field is ignored. Add the column to the DCR first, then ship the sender.
- **One DCR, many agents.** A DCR associated with every VM in a subscription changes all of them at once. Stage DCR changes on a small association first, as you would a canary.

### Transformations: the cheapest byte is the one you never store

A transformation is a KQL query whose input is a virtual table called `source`, one incoming record at a time. Whatever the query outputs is stored; whatever it filters out is never ingested and never billed as ingestion. You can:

- **Drop rows**: debug-level logs, health-probe requests, known noise.
- **Drop columns**: large payloads, duplicated fields, columns nobody queries.
- **Mask or hash** personal data before it's stored.
- **Parse and reshape**: extract fields from a JSON message into typed columns.
- **Route**: send different subsets of the same stream to different tables (and therefore different plans).

```kusto
// ContainerLogV2 transformation: drop debug and trace lines, drop probe noise,
// and remove a bulky column nobody queries. (Check that your schema has LogLevel.)
source
| where LogLevel !in ("debug", "trace")
| where not(LogMessage has "GET /health" or LogMessage has "GET /ready")
| project-away LogSource
```

The KQL inside a transformation is a **subset** of full KQL: row-by-row operations such as `where`, `extend`, `project`, `parse` and a limited set of functions. No joins across tables, no aggregation over many rows. Check the current docs for the supported operators.

> **Watch out!** A dropped row is gone forever. There's no "undo" for a transformation that was too aggressive, and no error when you filter out the very events an alert depends on. Treat DCR transformations like production code: in a repository, reviewed by the owners of every alert and dashboard that reads the table, and tested against a sample of real data first.

**In plain English:** a transformation is a filter and an editor at the door. Whatever it removes is never stored and never billed as ingestion.

**The everyday analogy:** a hotel doorman. He turns away people with no business inside, asks guests to leave their dripping umbrellas at the door, and directs wedding guests to one ballroom and conference delegates to another. What he turns away never reaches the lifts. Where the analogy breaks: a doorman can call a guest back; a dropped row can't be recalled.

**A worked example: the `ContainerLogV2` transformation, in numbers** (illustrative, relative to month 1 = 100 for the whole workspace). In month 3 the table contributed about 127 of the 310: 41% of the bill. The steps:

| Step | Effect on `ContainerLogV2` |
|---|---|
| Debug off at the source, plus the debug and trace filter | Most of the volume gone |
| Namespaces with the log bridge excluded | The duplicates gone |
| Probe lines dropped, `LogSource` column removed | A few percent more |
| Result | A small remainder from pods without the log bridge, on Basic |

> **Boundary check:** a transformation adds processing to ingestion, and filtering a large share of rows can carry its own charge; check the current pricing for "data processed" by transformations. Dropping at the source (log level, SDK filter) is still cheaper than dropping at the door.

**Edge cases and exceptions:**

- **Text filters catch real failures.** `has "timeout"` drops genuine timeout errors too (see the war story). Filter on structured fields such as level, category and source.
- **Masking isn't encryption.** Hashing an IBAN with a plain hash still allows a lookup by anyone who can hash candidate IBANs. Drop the column unless someone genuinely needs to match on it.

> **Mini-challenge:** the payments team asks for a transformation on `AppTraces` that drops every line below `Warning` for `payout-worker`. The `payouts-stuck` alert counts `Information` lines saying `payout state changed to Queued`. What do you say?
>
> <details><summary>Answer</summary>
>
> Not as written: the alert would go quiet, exactly like month 4. Either change the alert to use a metric or the payout events table first, or exempt those state-change lines from the filter by a structured property (an event name), not by message text. Then run the alert's query against a sample with the transformation applied before shipping it.
>
> </details>

### Table plans: three shelves in the warehouse

Every table has a **plan**. The plan sets the ingestion price, how you can query the table, what it costs to query, and what features work on it. The plans today are **Analytics** (the default, available for all tables), **Basic**, and **Auxiliary / Lake** (labelled "Auxiliary / Lake" in the portal, with the REST value `Auxiliary`). All DCR-based custom tables support all three plans; built-in tables vary, so check the docs for each.

Think of a warehouse. **Analytics** is the shop floor: everything on display, staff on hand, fully searchable, and the most expensive rent. **Basic** is the back room: cheaper rent, you can still go and look, but every visit costs you a fee. **Auxiliary / Lake** is the off-site store: very cheap per box, slower to search, and nothing there can set off the shop's alarms.

| | Analytics | Basic | Auxiliary / Lake |
|---|---|---|---|
| Intended for | Data you query often, alert on and visualise | High-volume data you query occasionally to debug | Very high-volume data kept for audit, compliance or rare investigations |
| Ingestion cost | Highest | Lower | Lowest |
| Query cost | Included | **Charged per query** (data scanned) | **Charged per query** (data scanned) |
| Interactive retention | Configurable | **30 days** | Check the current docs |
| KQL | Full | Reduced; check the docs | Reduced; check the docs |
| Log search alerts | Yes | Check the current docs | **No: moving a table here stops its alerts** |
| Commitment tier discount | Yes | Check the current docs | Check the current docs |
| Typical PulsePay tables | `AppRequests`, `AppExceptions`, `PayoutBankEvents_CL`, `AzureDiagnostics` for SQL | `ContainerLogV2`, `AppDependencies` from non-critical services | `PayoutAudit_CL` |

The billing model for the cheaper plans is the key idea: **you pay less to ingest, and more to look**. That's a great deal for data you rarely read, and a terrible one for data a dashboard queries every minute. A Grafana panel that refreshes every 30 seconds over a Basic table can cost more in query charges than the ingestion saving.

```mermaid
quadrantChart
  title Choosing a table plan by volume and how often it is read
  x-axis Low volume --> High volume
  y-axis Rarely read --> Read constantly or alerted on
  quadrant-1 Analytics, then cut volume in the DCR
  quadrant-2 Analytics
  quadrant-3 Analytics, it is cheap anyway
  quadrant-4 Basic or Auxiliary
  AppRequests: [0.55, 0.92]
  AppExceptions: [0.15, 0.85]
  PayoutBankEvents_CL: [0.1, 0.95]
  ContainerLogV2 after cleanup: [0.7, 0.3]
  AppDependencies: [0.75, 0.55]
  PayoutAudit_CL: [0.9, 0.08]
  AzureDiagnostics Service Bus: [0.35, 0.2]
```

*High volume and constantly read is the expensive quadrant. The answer there isn't a cheaper plan; it's less data, through transformations and sampling.*

**In plain English:** each table sits on a plan. Cheaper plans charge less to store data and charge you each time you read it, and they give up features, including (on Auxiliary) alerts.

**A worked example: three tables, three plans.**

| Table | Read how? | Plan | Why |
|---|---|---|---|
| `PayoutBankEvents_CL` | An alert every 5 minutes | Analytics | Alerts need it; the table is tiny |
| `ContainerLogV2` after clean-up | Engineers, a few times a week | Basic | Large, read rarely, never alerted on |
| `PayoutAudit_CL` | An auditor, a few times a year | Auxiliary | Huge, almost never read, no alerts by design |

> **Boundary check:** the plan changes what reading costs and what features work, not the data's value. A table that's cheap to keep but needed in an incident at 03:00 must be on a plan whose query speed and features you've tested at 03:00 volumes. "Reduced KQL" on Basic and Auxiliary means some queries you rely on may not run there.

**Edge cases and exceptions:**

- **Mixed readers.** A table with one alert and terabytes of noise doesn't need a compromise plan. Split the stream, as PulsePay did, and put each part on its own plan.
- **Queries that cross plans.** Basic and Auxiliary tables support only a subset of KQL, and some cross-table operations may be restricted. Check the docs before building an investigation query that joins them to Analytics tables.

### The once-a-week switch

A table's plan can be changed **once per week**. That constraint turns a plan change from a toggle into a decision, as Ninad found out.

```mermaid
stateDiagram-v2
  [*] --> Analytics
  Analytics --> Auxiliary: plan switched
  Auxiliary --> Locked: switch used this week
  Locked --> Analytics: after 7 days, if switched back
  Analytics --> Basic: plan switched
  Basic --> Analytics: plan switched, once per week
  note right of Locked
    Alerts on this table stay silent
    until it is back on Analytics
  end note
```

*Shown as a simplified model of the weekly limit. Check the current docs for the exact rules on which tables can move between which plans.*

Practical consequences:

- **Plan changes are change requests**, not experiments. Check what reads the table first.
- **Never switch a table on a Friday** that feeds anything you'd need over a weekend.
- If you need part of a table to stay alertable, **split the stream in the DCR** rather than toggling plans.

**In plain English:** once you've changed a table's plan, the next change has to wait a week. A mistake therefore lasts at least seven days.

**The everyday analogy:** a fixed-rate mortgage switch. You can move to the cheaper deal, but you can't move back the next morning when you notice the small print. Where the analogy breaks: a mortgage costs you money for the lock-in; here, the lock-in can cost you your alerts.

**A worked example: the month-4 week.** Friday 17:30: switch to Auxiliary. Tuesday 01:10: the bank rejects the batch; the alert reading the table stays silent. Tuesday morning: the switch back is refused. Earliest switch back: Friday 17:30. The DCR split bridged the gap by Tuesday lunchtime, without touching the table's plan at all.

> **Boundary check:** the weekly limit applies per table, not per workspace, and Bicep can't bypass it. A pipeline that redeploys a plan flip fails on the second attempt, which is a feature: it forces the decision back to a person.

### Retention: interactive and long-term

Retention has two layers:

- **Interactive retention** is the period during which you can query the data normally, with the table's plan rules. Analytics tables include a default interactive period at no extra charge (check the current docs for the default, which differs for some tables, such as Application Insights ones); you can extend it per table at a cost. Basic tables have 30 days.
- **Long-term retention** (previously called "archive") keeps data at a lower cost after the interactive period ends, up to a total retention period set per table. You can't query it directly. You get it back with a **search job** (which copies matching rows into a new table) or a **restore** (which makes a time range interactive again). Both take time and are charged. Check the current docs for the limits.

```mermaid
gantt
  title Retention per table at PulsePay, days after ingestion
  dateFormat YYYY-MM-DD
  axisFormat %b
  section AppRequests
  Interactive, Analytics          :a1, 2026-01-01, 90d
  Long-term                       :a2, after a1, 275d
  section ContainerLogV2
  Interactive, Basic              :b1, 2026-01-01, 30d
  section PayoutAudit_CL
  Auxiliary                       :c1, 2026-01-01, 365d
  Long-term for audit             :c2, after c1, 365d
  section PayoutBankEvents_CL
  Interactive, Analytics          :d1, 2026-01-01, 30d
```

*Retention follows purpose. Debug logs die young; audit records live long and cheaply; alert inputs need only enough history to cover the alert windows and an investigation. (Illustrative periods.)*

Rules PulsePay uses:

- Keep interactive retention as long as **investigations** need (30 to 90 days), not as long as **auditors** need. Audit needs go to long-term retention.
- Don't keep debug logs in long-term retention. If you didn't look at them in 30 days, you won't look at them in a year.
- Remember that long-term data is billed for the whole period. A seven-year total retention set by default "just in case" is a seven-year bill.

**In plain English:** data is first kept where you can query it freely, then (optionally) kept cheaply where you can only get it back by asking for it.

**The everyday analogy:** your desk drawer and the company's off-site archive. The drawer is quick and limited; the archive holds years of boxes, but retrieving one takes a request form and a day's wait.

**A worked example: an auditor's request.** In month 11 an auditor asks for every `AppRequests` row for one merchant's payouts from 200 days earlier. With 90 days interactive and a year in total, those rows are in long-term retention. Sayali runs a search job scoped to that merchant and a two-day window; the matching rows land in a new results table on Analytics, and the auditor has them the same day. Without long-term retention, the answer would have been "deleted".

> **Boundary check:** long-term retention keeps rows, not context. It can't bring back a table you dropped columns from, or rows a transformation filtered out. Retention only stretches what you chose to store.

**Edge cases and exceptions:**

- **Shortening retention deletes data.** Rows older than the new period are removed, possibly after a grace period (check the current docs). Treat a reduction as a deletion and review it as one.
- **Restores have limits** on size and duration and are billed while active (check the current docs). Delete a restore when the investigation ends.

### Sampling: in the SDK or in the Collector

Traces are the biggest variable in the Application Insights bill, and **sampling** is the main control. [Chapter 2](#sre-otel) covers how head and tail sampling work. Here is the cost and accuracy view:

- **Head sampling in the SDK** (fixed percentage, or rate-limited to a number of traces per second, depending on the distro version; check the current docs). The decision is made when the trace starts, so whole traces are kept or dropped together. It's cheap and simple, but it can't know in advance which traces will turn out to be errors or slow.
- **Tail sampling in the OpenTelemetry Collector.** The Collector buffers spans until a trace is complete, then decides: keep all errors, keep all slow traces, keep 5% of the rest. It keeps the interesting traces and drops the boring ones, at the price of Collector memory and a load-balancing tier so all spans of a trace reach the same Collector instance.
- **Ingestion sampling** on the Application Insights resource is an older, last-resort option that applies when the SDK doesn't sample. Check the current docs for whether it applies to your ingestion path.

```mermaid
flowchart LR
  App["checkout-api<br/>OTel SDK"] --> Q1{"Sample in<br/>the SDK?"}
  Q1 -->|"head, fixed rate"| Sdk["Keep 10 percent<br/>of traces at start"]
  Q1 -->|"no, send all"| Lb["Load-balancing<br/>Collector tier"]
  Lb --> Tail["Tail sampling Collector<br/>buffer complete traces"]
  Tail --> P1["Keep all errors"]
  Tail --> P2["Keep all over 800 ms"]
  Tail --> P3["Keep 1 percent of the rest"]
  Sdk --> Out["Application Insights<br/>appi-pulsepay"]
  P1 --> Out
  P2 --> Out
  P3 --> Out
```

*PulsePay's choice: tail sampling for checkout and payments, where every error trace matters, and simple head sampling for internal services.*

Sampling has a side effect on every KQL query that counts things. Application Insights records a sampling weight on each kept item in the **`ItemCount`** column, so `sum(ItemCount)` estimates the real count while `count()` gives the sampled one. That works when the sampler reports its rate in a way Azure Monitor understands. For Collector-side tail sampling, check the current docs on how the sample rate is carried; if it isn't, request counts from `AppRequests` will under-report, which is one more reason [Chapter 5](#sre-burn-rate) computes SLIs from unsampled **metrics**.

**In plain English:** sampling keeps some traces and drops the rest, and gives each kept trace a weight so totals can still be estimated.

**The everyday analogy:** an exit poll. Interview one voter in ten, multiply by ten, and you get a good estimate for the big parties. Small parties, a few votes each, may not appear in the sample at all. Where the analogy breaks: tail sampling is a pollster who waits until each voter has left and then interviews every one who voted for a small party.

**A worked example: `ItemCount` at 10% head sampling.** `notification-worker` handles 1,000 requests a minute, 3 of which fail (0.3%).

| | `count()` | `sum(ItemCount)` |
|---|---|---|
| All requests | about 100 | about 1,000 |
| Failed requests | usually 0, sometimes 1 | usually 0, sometimes 10 |

The total is fine. The error estimate jumps between 0% and 1% from minute to minute. That's why internal services can use head sampling for diagnosis, while checkout keeps every error with tail sampling and computes its SLI from metrics.

> **Boundary check:** sampling reduces trace volume, not log volume. `AppTraces` from the log bridge is sampled only where log records are tied to sampled spans and your distro drops them accordingly (check the current behaviour); a debug log flood isn't solved by a sampling rate.

**Edge cases and exceptions:**

- **Mixed weights.** With tail sampling, kept errors carry weight 1 and kept successes weight 100 (at 1%). `sum(ItemCount)` still estimates totals correctly, but only if the weight reaches the table.
- **Sampled-away evidence.** A merchant's one failed request may not be in the traces at all. Logs and metrics, not traces, answer "did this specific thing happen?".

### Commitment tiers

Analytics ingestion is billed either **pay-as-you-go** (per GB) or through **commitment tiers**: you commit to a fixed daily ingestion volume, get a discount compared with pay-as-you-go, and pay for the commitment every day whether you use it or not. Volume above the tier is billed at the tier's effective rate. Tiers can usually be raised at any time and lowered only after a minimum commitment period. Check the current pricing page for tier sizes, discounts and the commitment period, which this chapter deliberately doesn't quote. The FinOps mechanics of committing are the same as for reservations; see [Commitment-based discounts](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans).

The SRE's rule: **clean up first, commit second.** Aparna had a quote for a commitment tier sized to month 3's inflated volume. Had she bought it, PulsePay would have locked in paying for the debug logs it was about to delete. After the clean-up, daily volume settled at about 40% of the month-3 peak, and the tier was sized to that new baseline, with a margin.

**In plain English:** a commitment tier is a discount for promising to ingest at least a set amount every day. Promise too much and you pay for air.

**The everyday analogy:** a mobile data bundle. A big monthly bundle is cheaper per gigabyte, until the month you use a fraction of it and still pay for all of it.

**A worked example: the tier Aparna didn't buy** (relative units, month 1 = 100 a day, an illustrative 20% discount). A tier sized to month 3's 310 a day would bill about 248 a day. After the clean-up, ingestion fell to 124, which pay-as-you-go would bill at 124. The commitment would have cost twice as much as having no commitment at all, every day, until it could be lowered.

> **Boundary check:** a tier discounts Analytics ingestion; it doesn't make Basic or Auxiliary cheaper, and it doesn't reduce query charges. Size it on the Analytics volume after the clean-up, not on the total.

### Managed Grafana tiers

Azure Managed Grafana is the dashboard layer over both stores. Two facts matter for planning:

- **Standard** is the recommended tier, with instance sizes **X1** and **X2**. **Grafana 12** can be selected for new instances, and existing ones can be upgraded.
- **Essential** is **deprecated**: no new Essential workspaces can be created, and it's fully deprecated by **31 March 2027**. If you have one, plan the move to Standard now; check the current docs for the migration path and the feature differences.

`amg-pulsepay` runs on Standard X1 with Grafana 12. Its own cost is modest next to the data stores, but **its queries aren't free**: every panel refresh is a query against Log Analytics or the Azure Monitor workspace. A dashboard of 30 panels refreshing every 10 seconds, left open on an office TV, is a steady stream of queries, and against Basic or Auxiliary tables each one is billed.

**A worked example: the office TV in numbers.** 30 panels every 10 seconds is 3 queries a second: 259,200 queries a day, from one screen nobody is watching at 03:00. At a 5-minute refresh it's 8,640, a thirtieth of the load, and the wall display tells the same story.

> **Boundary check:** Grafana's own price is the small part. Its queries land on the stores, so a dashboard's cost depends on which tables and plans its panels read and how often. Review dashboards by refresh rate and data source, not by count.

### Where the money actually goes

Put together, the cost model looks like this:

```mermaid
erDiagram
  LOG_ANALYTICS_WORKSPACE ||--o{ TABLE : contains
  TABLE }o--|| TABLE_PLAN : "is on"
  TABLE ||--o{ ALERT_RULE : "is read by"
  DATA_COLLECTION_RULE }o--o{ TABLE : "writes to"
  COMMITMENT_TIER |o--|| LOG_ANALYTICS_WORKSPACE : "discounts"
  AZURE_MONITOR_WORKSPACE ||--o{ PROMETHEUS_SERIES : stores
  GRAFANA_INSTANCE }o--o{ TABLE : queries
  GRAFANA_INSTANCE }o--o{ PROMETHEUS_SERIES : queries
  TABLE {
    string name
    string plan
    int interactiveDays
    int totalRetentionDays
    string owner
  }
  TABLE_PLAN {
    string name
    string ingestionCost
    string queryCost
    bool alertsSupported
  }
```

*The bill is driven by four things: what reaches each table, which plan it's on, how long it stays, and, for the cheaper plans and for Prometheus, how often it's read.*

> **Mini-challenge:** a team proposes moving `AppDependencies` to Basic to save money. It's large, it feeds the application map, and one Grafana panel queries it every minute. What do you check, and what might you do instead?
>
> <details><summary>Answer</summary>
>
> Check every reader: the application map and transaction views need it, one dashboard polls it every minute (a query charge on every refresh on Basic), and any alert rule that reads it. Then look at volume instead of plan: tail sampling on critical paths, sampling Redis spans at 1% (as the table register does), and 30 days of interactive retention. That cuts the bill without making every read more expensive.
>
> </details>

## Boundaries, trade-offs and anti-patterns

### When to use it

- **One production Log Analytics workspace** for application and platform telemetry, unless residency, a separate SOC or a very different retention profile forces a split.
- **The Azure Monitor workspace** for Prometheus metrics from AKS and anything that speaks remote-write, with PromQL alerting and Grafana on top.
- **DCR transformations** on every high-volume stream, from day one: drop noise, trim columns, mask personal data.
- **Basic** for high-volume debugging data you query a few times a week and never alert on. **Auxiliary / Lake** for very high-volume audit and compliance data that nobody alerts on.
- **Tail sampling in the Collector** for the critical paths where every error trace matters; head sampling everywhere else.
- **Commitment tiers** once volume is clean and stable, sized to the new baseline.

### When NOT to use it

- **Don't move a table to Auxiliary, or any cheaper plan, without checking what reads it.** Alerts on Auxiliary tables stop. Dashboards on Basic and Auxiliary tables cost money on every refresh.
- **Don't use a daily cap as a cost strategy in production.** When a cap is reached, collection stops until the next day, which means you go blind, usually during the incident that caused the spike. Use it only on non-production workspaces, and alert well before it's reached.
- **Don't keep 100% of traces "to be safe".** It inflates `AppDependencies` and `AppRequests` and adds nothing for the 99% of healthy requests. Keep all errors and slow traces, sample the rest.
- **Don't create a workspace per team or per microservice.** Forty workspaces turn every cross-service investigation into a cross-workspace query, multiply the configuration you must keep consistent, and make commitment tiers harder to use.
- **Don't push high-cardinality labels into Prometheus.** Merchant, user, order or session IDs belong in traces and logs, not in metric labels.
- **Don't build vanity dashboards on expensive data.** A wall of panels nobody reads, refreshing every ten seconds, is a cost with no benefit.
- **Don't buy a commitment tier before the clean-up.** You'll lock in paying for waste.

### Hard boundaries and costs

- **Moving a table to Auxiliary / Lake stops its alerts.** This is the hard boundary of the chapter.
- **One plan switch per table per week.** A wrong switch can't be undone for seven days.
- **Basic tables: 30 days of interactive retention, billed per query.** KQL support is reduced on Basic and Auxiliary tables; check the current docs for which operators work.
- **Not every built-in table supports every plan.** All DCR-based custom tables support all plans; check the docs for built-in tables.
- **DCR transformations use a subset of KQL** and run per record. Dropped data can't be recovered. Multi-stage transformations are in preview.
- **Long-term retention isn't directly queryable.** Search jobs and restores take time and cost money; check the current docs for limits.
- **Prometheus data is billed on samples ingested and queried**, with 18-month retention. Cardinality, not bytes, is the cost driver.
- **Sampling changes counts.** Use `sum(ItemCount)` in KQL, and compute SLIs from metrics when sampling happens in the Collector.
- **Query charges come from everywhere.** Grafana panels, workbooks, alert rules and ad hoc queries against Basic or Auxiliary tables all count.
- **Grafana Essential is deprecated** and fully retired by 31 March 2027.

> **Mini-challenge:** after the month-4 bill, someone on the finance side proposes a daily cap on `law-pulsepay-prod` "so this can never happen again". What do you say?
>
> <details><summary>Answer</summary>
>
> No for production. A cap stops collection when it's reached, and the most likely day to reach it is the day something is failing loudly, which is the day you most need logs (the first war story below). Offer the guardrails instead: transformations at the source, a daily ingestion anomaly ticket, and a budget with forecast alerts. Keep the cap on `law-pulsepay-nonprod`, with an alert at 80%.
>
> </details>

## Templates, formulas and queries

### The table register

The first fix from the review: every table in `law-pulsepay-prod` gets one row. No row, no table. The register lives in the observability repository next to the DCR and Bicep files, and the "Read by" column is checked by a pipeline (see the guardrails below).

| Table | Owner | Purpose | Read by | Plan | Interactive / total retention | Volume control |
|---|---|---|---|---|---|---|
| `AppRequests` | team-checkout | SLIs, investigations | 6 alerts, 4 dashboards | Analytics | 90 d / 1 y | Health probes dropped in SDK; tail sampling |
| `AppExceptions` | each service team | Investigations | 2 alerts, 3 dashboards | Analytics | 90 d / 1 y | None needed |
| `AppDependencies` | platform | Investigations, application map | 1 dashboard | Analytics | 30 d / 90 d | Tail sampling; Redis spans sampled at 1% |
| `AppTraces` | each service team | Investigations | 1 alert | Analytics | 30 d / 30 d | Information and above only; transformation drops verbose |
| `ContainerLogV2` | platform | Crash and startup debugging only | none | Basic | 30 d / 30 d | Only pods without the OTel log bridge; debug dropped |
| `AzureDiagnostics` (SQL) | team-payments | Query performance, deadlocks | 1 alert, 1 dashboard | Analytics | 30 d / 1 y | Only the categories in use |
| `PayoutBankEvents_CL` | team-payments | Bank acknowledgement alert | 1 page alert | Analytics | 30 d / 1 y | DCR split from the audit stream |
| `PayoutAudit_CL` | team-payments | Regulatory audit trail | none | Auxiliary | per plan / 7 y | DCR removes personal data |

**In plain English:** one row per table, saying who owns it, why it exists, what reads it and how it's kept cheap. It's the document Ninad didn't have on that Friday.

> **Boundary check:** the register is only as honest as its "Read by" column. Alert rules can be found automatically through Resource Graph; workbooks, Grafana panels and someone's saved query on a laptop can't, so the pipeline check catches alerts and the owners must still declare the rest.

### The cost formulas

All values illustrative; plug in prices from the current pricing page.

> **Monthly Analytics cost** ≈ daily GB × 30 × ingestion price (pay-as-you-go or the commitment tier's effective rate) + extra interactive retention + long-term retention
>
> **Monthly Basic or Auxiliary cost** ≈ daily GB × 30 × that plan's ingestion price + GB scanned by queries × query price + retention
>
> **Break-even for a cheaper plan**: a table is cheaper on Basic only while (GB scanned by queries per month × query price) is less than (monthly GB ingested × the difference in ingestion price)

A worked example with relative prices. Say Analytics ingestion costs 1 unit per GB, Basic ingestion 0.2 units per GB, and a Basic query costs *q* units per GB scanned. `ContainerLogV2` after clean-up ingests 300 GB a month, so Basic saves 300 × 0.8 = **240 units** a month in ingestion.

- Engineers scan the last day (about 10 GB) twenty times a month: 200 GB scanned. Basic wins unless *q* is above 1.2 units per GB, which it won't be.
- A Grafana panel scans the last hour (about 0.4 GB) every 30 seconds: 2,880 refreshes a day, about 34,500 GB scanned a month. Basic now wins only if *q* is below 0.007 units per GB, which it almost certainly isn't.

**The plan decision depends on how the table is read, not just how big it is.**

> **Boundary check:** these formulas are for comparing options, not forecasting the invoice. They ignore data-processing charges for heavy transformations, commitment-tier effects and the cost of the time engineers lose to slower or restricted queries on cheaper plans.

> **Mini-challenge:** a non-critical service's dependency table ingests 150 GB a month. Using the same relative prices (Analytics 1, Basic 0.2 per GB) and a Basic query price of 0.5 units per GB scanned, is Basic cheaper if engineers scan about 100 GB a month? And if a dashboard also scans 0.2 GB every 5 minutes?
>
> <details><summary>Answer</summary>
>
> The ingestion saving is 150 × 0.8 = **120 units**. Engineers alone: 100 × 0.5 = 50 units of query charges, so Basic saves about 70. With the dashboard: 288 refreshes a day × 0.2 GB × 30 days is about 1,730 GB a month, or about 865 units of query charges, on top of the 50. Basic now costs far more than it saves. Keep the table on Analytics, or point the dashboard at a metric instead.
>
> </details>

### The cost-investigation workflow

When the bill jumps, Aparna and the SRE on duty follow the same six steps. Each step has a query.

```mermaid
flowchart TB
  S1["1. Which tables grew?<br/>Usage by DataType"] --> S2["2. When did it start?<br/>Daily trend per table"]
  S2 --> S3["3. Who sends it?<br/>_BilledSize by source"]
  S3 --> S4["4. What is in it?<br/>by level, category, message"]
  S4 --> Q1{"Is anyone<br/>reading it?"}
  Q1 -->|"no"| Drop["Drop in the DCR<br/>or at the source"]
  Q1 -->|"yes, rarely"| Plan["Consider Basic or Auxiliary<br/>after checking alerts"]
  Q1 -->|"yes, often"| Trim["Trim columns,<br/>sample, keep Analytics"]
  Drop --> Guard["5. Add a guardrail<br/>so it cannot recur"]
  Plan --> Guard
  Trim --> Guard
  Guard --> Verify["6. Verify next day<br/>with the same query"]
```

*Find the table, the time, the sender and the content, decide by readership, then make the fix permanent.*

**Step 1. Which tables grew?** The `Usage` table records billable volume per table, in megabytes, in hourly records.

```kusto
// Billable GB per table, last 30 days vs the 30 days before
Usage
| where TimeGenerated > ago(60d)
| where IsBillable == true
| extend Period = iff(TimeGenerated > ago(30d), "Last30d", "Prev30d")
| summarize GB = sum(Quantity) / 1000.0 by DataType, Period
| evaluate pivot(Period, sum(GB))
| extend Growth = round(Last30d / Prev30d, 2)
| order by Last30d desc
| take 15
```

**Step 2. When did it start?** A daily trend makes the step change obvious, and `series_decompose_anomalies` flags it automatically.

```kusto
// Daily billable MB per table, with anomaly flags (weekly seasonality, linear trend)
Usage
| where TimeGenerated > ago(60d)
| where IsBillable == true
| make-series MB = sum(Quantity) default = 0
    on TimeGenerated from startofday(ago(60d)) to startofday(now()) step 1d
    by DataType
| extend (Flag, Score, Baseline) = series_decompose_anomalies(MB, 1.5, 7, 'linefit')
| mv-expand TimeGenerated to typeof(datetime), MB to typeof(double),
            Flag to typeof(int), Score to typeof(double), Baseline to typeof(double)
| where Flag == 1 and TimeGenerated > ago(14d)
| project TimeGenerated, DataType, GB = round(MB / 1000.0, 1),
          ExpectedGB = round(Baseline / 1000.0, 1), Score
| order by TimeGenerated desc
```

The arguments follow the documented signature: series, threshold 1.5, seasonality 7 (one week of daily points), trend `'linefit'`. The function returns a flag (+1, −1 or 0), a score and a baseline.

**Step 3. Who sends it?** Every record carries `_BilledSize` (bytes) and `_IsBillable`. Group by whatever identifies the sender in that table.

```kusto
// AppTraces: which service and which severity drive the volume? (last 7 days)
AppTraces
| where TimeGenerated > ago(7d)
| where _IsBillable == true
| summarize GB = sum(_BilledSize) / 1e9 by AppRoleName, SeverityLevel
| order by GB desc
```

```kusto
// ContainerLogV2: which namespace and container? (last 7 days)
ContainerLogV2
| where TimeGenerated > ago(7d)
| summarize GB = sum(_BilledSize) / 1e9, Lines = count()
    by PodNamespace, ContainerName
| order by GB desc
| take 20
```

```kusto
// AzureDiagnostics: which resource type and category?
AzureDiagnostics
| where TimeGenerated > ago(7d)
| summarize GB = sum(_BilledSize) / 1e9 by ResourceProvider, Category
| order by GB desc
```

**Step 4. What is in it?** Find the repeated messages. Normalising digits groups lines that differ only by IDs and timestamps.

```kusto
// The 20 most expensive message shapes in AppTraces for one service
AppTraces
| where TimeGenerated > ago(1d)
| where AppRoleName == "checkout-api"
| extend Shape = replace_regex(Message, @"[0-9a-fA-F-]{8,}|\d+", "#")
| summarize GB = sum(_BilledSize) / 1e9, Lines = count() by Shape, SeverityLevel
| order by GB desc
| take 20
```

```kusto
// Health probes recorded as requests: how much do they cost?
AppRequests
| where TimeGenerated > ago(1d)
| summarize GB = sum(_BilledSize) / 1e9, Rows = count()
    by IsProbe = Name has_any ("/health", "/ready", "/live")
```

**Step 5. Is anyone reading it?** Before changing a plan, find every alert rule that reads the table. Azure Resource Graph lists scheduled query rules and their queries:

```kusto
// Azure Resource Graph: log search alert rules that read a given table
resources
| where type =~ "microsoft.insights/scheduledqueryrules"
| mv-expand c = properties.criteria.allOf
| where tostring(c.query) has "PayoutAudit_CL"
| project name, resourceGroup, enabled = properties.enabled,
          severity = properties.severity
```

Workbooks and Grafana dashboards need the same check; the table register's "Read by" column is where the answers are kept. The workspace's own query audit (if you enable it) shows ad hoc readers too; check the current docs for the `LAQueryLogs` table.

**Step 6. Verify.** Re-run step 1 the next day. A fix that isn't visible in `Usage` didn't happen.

> **Boundary check:** `Usage` reports billable volume per table per hour; it doesn't tell you who reads a table or what a query cost. Step 5 and the query audit cover readers. For query charges on Basic and Auxiliary tables, use the cost views in Cost Management, and check the current docs for how scanned data is reported.

> **Try this yourself:** run the step 1 and step 3 queries against your own workspace. Most teams find that two or three tables make up most of the bill, and that one of those is a debug or verbose log nobody remembers enabling.

### The guardrail checklist

These are the guardrails PulsePay adds in month 4. Each one prevents a specific failure from the story.

| Guardrail | Prevents | How it's enforced |
|---|---|---|
| Table register with owner, purpose and readers | Nobody knowing what a table is for | Pipeline fails if a table in the workspace has no register row |
| Pre-change check before any plan change | Silencing an alert by moving its table | Script queries Resource Graph for rules reading the table; change blocked if any exist on Auxiliary |
| Activity log alert on table writes | Unreviewed plan or retention changes | Alert on `Microsoft.OperationalInsights/workspaces/tables/write` to the platform channel and a ticket |
| Daily ingestion anomaly alert | A month of surprise | Log search alert on the step 2 query, routed to Aparna and the platform backlog |
| Azure budget on the observability resource group | Cost drift | Budget with forecast alerts at 80% and 100% |
| DCR transformations reviewed like code | Dropping alert inputs by accident | DCRs in Bicep; pull request needs approval from the owners in the register |
| Debug logging with an expiry | "For a day" meaning forever | Log level set by a feature flag with an expiry date; reverts automatically |
| One log path per service | Duplicate ingestion | Services with the OTel log bridge set stdout to warnings only; Container insights excludes their namespaces from `ContainerLogV2` |
| Diagnostic settings by policy, not by hand | "All categories" left on | Azure Policy deploys only the agreed categories per resource type |
| Daily cap on non-production only | Runaway test volume | Cap on `law-pulsepay-nonprod`, alert at 80% of the cap |
| Grafana refresh limits | Query costs from always-open dashboards | Dashboards default to 1 to 5 minute refresh; no panels over Basic or Auxiliary tables without approval |
| Commitment tier review each quarter | Paying for an outdated commitment | FinOps review compares tier to the 30-day average |

> **Boundary check:** every guardrail here is a detector or a gate, and each has a blind spot. The pre-change check finds alert rules that name the table directly, but not a rule that reads it through a saved function or a cross-workspace query. Search function bodies too, and keep the Activity log alert as the net behind the gate.

## Azure and code implementation

Everything below lives in PulsePay's `observability` repository and deploys through the same pipeline as the services. Resource property names and API versions are **shape only — check the current docs** before you copy them; Azure Monitor's resource providers change often.

### 1. Bicep: the workspace, its tables and their plans

Table plans and retention are properties of the **table**, not the workspace. Declaring them in Bicep means a plan change is a pull request, reviewed against the table register, rather than a click.

```bicep
// workspace.bicep (shape only - check the current docs for API versions)
param location string = 'uksouth'

resource law 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: 'law-pulsepay-prod'
  location: location
  properties: {
    sku: { name: 'PerGB2018' }      // pay-as-you-go; a commitment tier uses a different sku and level
    retentionInDays: 30             // workspace default interactive retention
    features: {
      enableLogAccessUsingOnlyResourcePermissions: true   // resource-context access
    }
  }
  tags: { owner: 'platform', costCentre: 'observability' }
}

// Alert input: stays on Analytics, short interactive, a year in total
resource bankEvents 'Microsoft.OperationalInsights/workspaces/tables@2023-09-01' = {
  parent: law
  name: 'PayoutBankEvents_CL'
  properties: {
    plan: 'Analytics'
    retentionInDays: 30
    totalRetentionInDays: 365
    schema: {
      name: 'PayoutBankEvents_CL'
      columns: [
        { name: 'TimeGenerated', type: 'datetime' }
        { name: 'PayoutId', type: 'string' }
        { name: 'BatchId', type: 'string' }
        { name: 'BankId', type: 'string' }
        { name: 'EventType', type: 'string' }
      ]
    }
  }
}

// Audit trail: cheapest ingestion, long total retention, no alerts by design
resource payoutAudit 'Microsoft.OperationalInsights/workspaces/tables@2023-09-01' = {
  parent: law
  name: 'PayoutAudit_CL'
  properties: {
    plan: 'Auxiliary'
    totalRetentionInDays: 2556      // about 7 years; check plan limits
    schema: {
      name: 'PayoutAudit_CL'
      columns: [
        { name: 'TimeGenerated', type: 'datetime' }
        { name: 'PayoutId', type: 'string' }
        { name: 'MerchantId', type: 'string' }
        { name: 'EventType', type: 'string' }
        { name: 'AmountMinor', type: 'long' }
        { name: 'Currency', type: 'string' }
        { name: 'BankId', type: 'string' }
      ]
    }
  }
}

// Debug-only container logs: Basic, 30 days, gone after that
resource containerLogs 'Microsoft.OperationalInsights/workspaces/tables@2023-09-01' = {
  parent: law
  name: 'ContainerLogV2'
  properties: {
    plan: 'Basic'
    totalRetentionInDays: 30
  }
}

// Investigation data: Analytics, 30 days interactive, 90 in total
resource deps 'Microsoft.OperationalInsights/workspaces/tables@2023-09-01' = {
  parent: law
  name: 'AppDependencies'
  properties: {
    plan: 'Analytics'
    retentionInDays: 30
    totalRetentionInDays: 90
  }
}
```

Two cautions. Because a plan can change only once a week, a Bicep deployment that flips a plan back and forth (for example, between two branches) will fail on the second attempt; keep one source of truth. And a plan change in Bicep is still a plan change: the pre-change check in step 5 runs in the pipeline before deployment.

### 2. Bicep: the DCR that splits the payout audit stream

This is the design that came out of the incident. One custom stream arrives through the Logs Ingestion API. Two data flows send it to two tables on two plans, each with its own transformation.

```bicep
// dcr-payout-audit.bicep (shape only - check the current docs)
param location string = 'uksouth'
param lawId string
param dceId string   // data collection endpoint, if your ingestion path needs one

resource dcr 'Microsoft.Insights/dataCollectionRules@2023-03-11' = {
  name: 'dcr-payout-audit'
  location: location
  properties: {
    dataCollectionEndpointId: dceId
    streamDeclarations: {
      'Custom-PayoutAudit': {
        columns: [
          { name: 'TimeGenerated', type: 'datetime' }
          { name: 'PayoutId', type: 'string' }
          { name: 'BatchId', type: 'string' }
          { name: 'MerchantId', type: 'string' }
          { name: 'EventType', type: 'string' }
          { name: 'AmountMinor', type: 'long' }
          { name: 'Currency', type: 'string' }
          { name: 'BankId', type: 'string' }
          { name: 'AccountHolderName', type: 'string' }
          { name: 'Iban', type: 'string' }
        ]
      }
    }
    destinations: {
      logAnalytics: [
        { name: 'law', workspaceResourceId: lawId }
      ]
    }
    dataFlows: [
      {
        // Flow 1: everything, minus personal data, to the Auxiliary audit table
        streams: [ 'Custom-PayoutAudit' ]
        destinations: [ 'law' ]
        transformKql: 'source | project-away AccountHolderName, Iban, BatchId'
        outputStream: 'Custom-PayoutAudit_CL'
      }
      {
        // Flow 2: only bank events, a few percent of rows, to the alertable Analytics table
        streams: [ 'Custom-PayoutAudit' ]
        destinations: [ 'law' ]
        transformKql: 'source | where EventType in ("BankSubmitted", "BankAcknowledged", "BankRejected") | project TimeGenerated, PayoutId, BatchId, BankId, EventType'
        outputStream: 'Custom-PayoutBankEvents_CL'
      }
    ]
  }
}
```

And the alert that reads the small table, now with its table under its own name:

```kusto
// payouts-bank-ack-missing: submitted to a bank over 2 hours ago, no ack or rejection since
let submitted = PayoutBankEvents_CL
    | where TimeGenerated between (ago(6h) .. ago(2h))
    | where EventType == "BankSubmitted"
    | project PayoutId, BankId, SubmittedAt = TimeGenerated;
let answered = PayoutBankEvents_CL
    | where TimeGenerated > ago(6h)
    | where EventType in ("BankAcknowledged", "BankRejected")
    | distinct PayoutId;
submitted
| join kind=leftanti answered on PayoutId
| summarize Unacknowledged = count(), Oldest = min(SubmittedAt) by BankId
| where Unacknowledged > 0
```

The query looks at submissions between six and two hours old, and at answers from the whole last six hours, so a payout acknowledged at any point after submission counts as answered. A rejected batch counts as answered too, because `BankRejected` is a different problem with its own alert.

> **Mini-challenge:** spot the bugs. A teammate "simplifies" the alert to: `PayoutBankEvents_CL | where EventType == "BankSubmitted" and TimeGenerated < ago(2h) | join kind=leftanti (PayoutBankEvents_CL | where EventType == "BankAcknowledged") on PayoutId`. What goes wrong?
>
> <details><summary>Answer</summary>
>
> Two things. There's no lower time bound, so every run scans the table's whole interactive retention, and any old payout that never got an acknowledgement (one the bank rejected, for example) stays "unacknowledged" for ever, so the alert fires on every run and soon gets muted. And `BankRejected` isn't counted as an answer, so rejected payouts, which are already handled elsewhere, page the payments team a second time. Bound both sides in time, as the original does, and treat a rejection as an answer.
>
> </details>

### 3. Transformations for built-in tables

For data that comes through Container insights, the transformation goes in the Container insights DCR. For data that arrives without its own DCR, such as some diagnostic settings data, it goes in the **workspace transformation DCR**. Check the current docs for which tables each one supports.

```bicep
// Workspace transformation DCR (one per workspace). Shape only.
param lawId string

resource wsTransforms 'Microsoft.Insights/dataCollectionRules@2023-03-11' = {
  name: 'dcr-law-pulsepay-prod-workspace-transforms'
  location: 'uksouth'
  kind: 'WorkspaceTransforms'
  properties: {
    destinations: {
      logAnalytics: [ { name: 'law', workspaceResourceId: lawId } ]
    }
    dataFlows: [
      {
        // Service Bus diagnostics: keep only the categories anyone reads
        streams: [ 'Microsoft-Table-AzureDiagnostics' ]
        destinations: [ 'law' ]
        transformKql: 'source | where not(ResourceProvider == "MICROSOFT.SERVICEBUS" and Category == "VNetAndIPFilteringLogs")'
      }
    ]
  }
}
```

The month-4 clean-up applied transformations in this order, measured with the `Usage` queries after each step:

1. **Debug logs off at the source** (feature flag with expiry), then debug and trace lines dropped in the Container insights DCR as a safety net.
2. **One log path per service.** Services with the OpenTelemetry log bridge send logs to `AppTraces` only; their namespaces are excluded from `ContainerLogV2` collection.
3. **Health probes** filtered in the SDK (below), so they never become `AppRequests` rows.
4. **Diagnostic categories** reduced by Azure Policy to the ones in the table register, with the workspace transformation as a backstop.

### 4. Sampling and filtering in code and in the Collector

Filtering health probes in .NET is one line on the ASP.NET Core instrumentation options. It works with either distro, because it configures the underlying OpenTelemetry instrumentation.

```csharp
// Program.cs: never record probe requests as spans
builder.Services.Configure<AspNetCoreTraceInstrumentationOptions>(o =>
{
    o.Filter = ctx => !(ctx.Request.Path.StartsWithSegments("/health")
                     || ctx.Request.Path.StartsWithSegments("/ready")
                     || ctx.Request.Path.StartsWithSegments("/live"));
});
```

Head sampling in the distros is set through environment variables. The sampler names below are the Azure Monitor distro's; check the current docs for the Microsoft OpenTelemetry Distro and your version.

```bash
# Internal services: fixed 10% head sampling (shape only - check the current docs)
OTEL_TRACES_SAMPLER=microsoft.fixed_percentage
OTEL_TRACES_SAMPLER_ARG=0.1

# Or cap at a number of traces per second, if your distro version supports it
# OTEL_TRACES_SAMPLER=microsoft.rate_limited
# OTEL_TRACES_SAMPLER_ARG=20
```

For `checkout-api` and `payments-svc`, the SDK sends everything to a two-tier Collector, and the second tier tail-samples. The first tier routes by trace ID so every span of a trace reaches the same tail-sampling instance. [Chapter 2](#sre-otel) explains the Collector topology; this is the cost-relevant part.

```yaml
# Tier 1: otel-gateway (routes spans by trace ID)
exporters:
  loadbalancing:
    routing_key: traceID
    protocol:
      otlp:
        tls: { insecure: true }
    resolver:
      k8s:
        service: otel-sampler.observability

# Tier 2: otel-sampler (keeps errors and slow traces, samples the rest)
processors:
  tail_sampling:
    decision_wait: 10s
    num_traces: 30000
    policies:
      - name: keep-errors
        type: status_code
        status_code: { status_codes: [ERROR] }
      - name: keep-slow-checkout
        type: latency
        latency: { threshold_ms: 800 }
      - name: sample-the-rest
        type: probabilistic
        probabilistic: { sampling_percentage: 1 }
exporters:
  azuremonitor:
    connection_string: ${env:APPLICATIONINSIGHTS_CONNECTION_STRING}
service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, tail_sampling, batch]
      exporters: [azuremonitor]
```

The exporter could equally be OTLP to Azure Monitor's direct OTLP ingestion endpoint; check the current docs for endpoint and authentication details. Either way, watch the Collector's own memory: `num_traces` × average spans per trace × span size must fit, with headroom, in the pod's memory limit.

### 5. The `az` CLI: plans, retention and the pre-change check

```bash
# See every table's plan and retention
az monitor log-analytics workspace table list \
  --resource-group rg-pulsepay-observability \
  --workspace-name law-pulsepay-prod \
  --query "[].{table:name, plan:plan, interactive:retentionInDays, total:totalRetentionInDays}" \
  -o table

# Shorten AppDependencies: 30 days interactive, 90 in total
az monitor log-analytics workspace table update \
  --resource-group rg-pulsepay-observability \
  --workspace-name law-pulsepay-prod \
  --name AppDependencies \
  --retention-time 30 --total-retention-time 90

# Change a plan (only after the pre-change check passes)
az monitor log-analytics workspace table update \
  --resource-group rg-pulsepay-observability \
  --workspace-name law-pulsepay-prod \
  --name ContainerLogV2 \
  --plan Basic
```

The pre-change check that would have saved month 4. It runs in the pipeline whenever a table's `plan` changes in Bicep, and anyone can run it by hand. It needs the `resource-graph` CLI extension.

```bash
#!/usr/bin/env bash
# check-plan-change.sh <table> <new-plan>   e.g. check-plan-change.sh PayoutAudit_CL Auxiliary
set -euo pipefail
TABLE="$1"; NEW_PLAN="$2"

RULES=$(az graph query -q "
  resources
  | where type =~ 'microsoft.insights/scheduledqueryrules'
  | mv-expand c = properties.criteria.allOf
  | where tostring(c.query) has '${TABLE}'
  | project name, resourceGroup" \
  --query "data[].name" -o tsv)

if [[ -n "${RULES}" ]]; then
  echo "Alert rules that read ${TABLE}:"
  echo "${RULES}"
  if [[ "${NEW_PLAN}" == "Auxiliary" ]]; then
    echo "BLOCKED: alerts don't run on Auxiliary tables. Split the stream in the DCR instead."
    exit 1
  fi
  echo "WARNING: confirm these rules still work on the ${NEW_PLAN} plan (check the current docs)."
fi

echo "Reminder: the plan can change only once a week. Don't do this on a Friday."
```

### 6. Guardrails as code: watch the watchers

An Activity log alert catches any table write, whether from Bicep, the CLI or the portal. Shape only.

```bicep
param platformTicketActionGroupId string

resource tableChange 'Microsoft.Insights/activityLogAlerts@2020-10-01' = {
  name: 'law-table-plan-or-retention-changed'
  location: 'global'
  properties: {
    enabled: true
    scopes: [ resourceGroup().id ]
    condition: {
      allOf: [
        { field: 'category', equals: 'Administrative' }
        { field: 'operationName', equals: 'Microsoft.OperationalInsights/workspaces/tables/write' }
      ]
    }
    actions: {
      actionGroups: [ { actionGroupId: platformTicketActionGroupId } ]
    }
    description: 'A table plan or retention changed. Check the table register and the alert rules that read it.'
  }
}
```

The **daily ingestion anomaly** alert is a log search alert that runs the step 2 query from the cost-investigation workflow once a day and fires if any table is flagged. It routes to a ticket for Aparna and the platform team, not a page: a cost spike is urgent by the next morning, not at 3 AM. Add an **Azure budget** on the observability resource group, with forecast alerts, so the finance view and the telemetry view agree. The budget and anomaly practice in general is in [Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts).

### 7. Bicep: the Azure Monitor workspace and Managed Grafana

```bicep
// metrics-and-grafana.bicep (shape only - check the current docs)
param location string = 'uksouth'

resource amw 'Microsoft.Monitor/accounts@2023-04-03' = {
  name: 'amw-pulsepay'
  location: location
}

resource amg 'Microsoft.Dashboard/grafana@2024-10-01' = {
  name: 'amg-pulsepay'
  location: location
  sku: { name: 'Standard' }          // Essential is deprecated: no new instances, retired by 2027-03-31
  identity: { type: 'SystemAssigned' }
  properties: {
    grafanaMajorVersion: '12'
    zoneRedundancy: 'Enabled'
    grafanaIntegrations: {
      azureMonitorWorkspaceIntegrations: [
        { azureMonitorWorkspaceResourceId: amw.id }
      ]
    }
  }
}
```

The Grafana instance's managed identity then needs read roles on the data it queries: a monitoring reader role on the subscriptions or resource groups for Log Analytics and Azure Monitor metrics, and a data reader role on `amw-pulsepay` for PromQL. Grant them in the same Bicep, with the narrowest scope that works. The X1 or X2 instance size is chosen separately from the tier; check the current docs for how it's set.

### 8. The results: month 3 to month 5

Sayali and Aparna present the before and after at the month-5 operations review. All numbers are illustrative and relative to month 1.

| Measure | Month 3 | Month 5 |
|---|---|---|
| Daily billable ingestion, month 1 = 100 | 310 | **124** |
| Monthly Log Analytics cost, month 1 = 100 | 310 | **about 105**, including a commitment tier sized after the clean-up |
| Share of ingestion from debug logs | about 40% | under 2% |
| Log lines stored twice | most services | none |
| Health-probe rows in `AppRequests` | millions a day | none |
| Tables with an owner and purpose | 0 | all |
| Alerts silenced by a plan change | 1, unnoticed for 4 days | 0; the pre-change check blocked 2 attempts |
| Time to notice an ingestion spike | a month (the bill) | **a day** (the anomaly ticket) |
| Telemetry coverage | partial | full OpenTelemetry on all 40 services |

Coverage went up while cost came down by about two thirds, because nothing PulsePay actually used was removed. The bytes that went were bytes nobody read.

### Production checklist

- [ ] One production Log Analytics workspace (plus non-prod and security), decided in an ADR with the reasons for any split.
- [ ] All Application Insights resources are workspace-based and linked to the production workspace.
- [ ] Prometheus metrics go to the Azure Monitor workspace; no high-cardinality labels; unused metrics dropped at scrape.
- [ ] Every table has a row in the table register: owner, purpose, readers, plan, retention, volume control.
- [ ] Tables read by alert rules are on the Analytics plan; nothing alertable lives on Auxiliary.
- [ ] Plan changes go through Bicep and the pre-change check; an Activity log alert catches any table write.
- [ ] DCR transformations drop debug lines, probe noise, unused columns and personal data before storage; DCRs are reviewed like code.
- [ ] One log path per service: OpenTelemetry log bridge or stdout collection, not both.
- [ ] Diagnostic settings deploy only agreed categories through Azure Policy.
- [ ] Sampling: tail sampling on critical paths, head sampling elsewhere; KQL counts use `sum(ItemCount)`; SLIs come from metrics.
- [ ] Interactive retention matches investigation needs; long-term retention matches audit needs; no long-term debug logs.
- [ ] Daily ingestion anomaly alert and an Azure budget on the observability resource group.
- [ ] Daily cap only on non-production, with an alert before it's reached.
- [ ] Commitment tier sized to the cleaned-up baseline and reviewed quarterly.
- [ ] Managed Grafana on the Standard tier; any Essential instance has a migration date before 31 March 2027.
- [ ] Dashboards refresh at sensible intervals and don't query Basic or Auxiliary tables on a timer.

## War stories

> **War story:** *Blind at the worst moment.* A company set a daily cap on its production workspace to keep the bill predictable. One afternoon a dependency failure made every service log a stack trace per request. Ingestion soared, the cap was reached at 14:10, and collection stopped until the next day. The on-call team spent the rest of the incident without new logs or traces, on the one day they needed them most. **Lesson:** a daily cap in production trades a cost surprise for an outage of your eyes. Use transformations and anomaly alerts to control cost, and keep caps for non-production.

> **War story:** *The transformation that ate the errors.* A team added a DCR transformation to drop noisy retry warnings: `where not(Message has "timeout")`. It worked; ingestion fell. Three weeks later a downstream outage produced thousands of genuine timeout errors, and the alert on timeout errors never fired, because the transformation had quietly dropped every one of them before storage. **Lesson:** before a transformation ships, run every alert query that reads the table against a sample with the transformation applied. Filter by severity and source, not by words that also appear in real failures.

> **War story:** *The dashboard on the office TV.* To save money, a team moved a busy log table to a cheaper, query-billed plan. Nobody remembered the operations dashboard on the office TV, whose panels queried that table every ten seconds, around the clock. The next month the query charges were larger than the ingestion saving. **Lesson:** a cheaper ingestion plan is a bet that the table is rarely read. Check every reader, including the ones on the wall.

## Interview corner

**Q1. The Log Analytics bill has tripled. Walk me through the investigation.**

Start with the `Usage` table: billable volume per `DataType` for the last 30 days against the previous 30, to find the two or three tables that grew. Then a daily trend, with `series_decompose_anomalies` if it helps, to find when it started and match it to a change. Then `_BilledSize` grouped by the sender in each table (`AppRoleName`, `PodNamespace`, `ResourceProvider` and `Category`) and by severity, and finally the most expensive message shapes. Typical culprits are debug logging left on, duplicate log paths, health probes, verbose diagnostic categories and unsampled traces. Fix at the source or in a DCR transformation, then add a guardrail (an expiry on debug logging, an ingestion anomaly alert) and verify in `Usage` the next day.

**Q2. How do you choose between the Analytics, Basic and Auxiliary plans?**

By how the table is read, not only by its size. Analytics for anything that's alerted on, on dashboards or queried often. Basic for high-volume debugging data read occasionally, remembering it has 30 days of interactive retention and charges per query. Auxiliary / Lake for very high-volume audit data almost nobody reads. The traps: moving a table to Auxiliary stops its alerts, a plan can change only once a week, and a dashboard on a query-billed table can cost more than the ingestion saved. If part of a table must stay alertable, split the stream in the DCR into a small Analytics table and a bulk cheap one.

**Q3. Where should you cut telemetry volume: SDK, Collector, DCR or table plan?**

As early as possible, but no earlier than you can make a good decision. In the SDK: log levels, probe filtering and head sampling are the cheapest, because the data never leaves the process. In the Collector: tail sampling, because only there do you see whole traces. In the DCR: dropping and trimming rows and columns, and masking personal data, for sources you don't control. Table plans and retention come last, because they don't reduce what you store, only what it costs to keep and read.

**Q4. What changes about your KQL when sampling is on?**

Counts. Each kept item carries a weight in `ItemCount`, so request totals and error counts must use `sum(ItemCount)` rather than `count()`. Percentages computed from both sides of the same sampled data are usually fine, but rare events can vanish entirely. With Collector tail sampling, check that the sample rate reaches Azure Monitor in a form it understands; if not, counts under-report. That's why I compute SLIs and burn-rate alerts from unsampled metrics, and use traces for diagnosis.

**Q5. One Log Analytics workspace or many?**

As few as possible. Split for data residency, for a security team that needs separate access and retention, or for a genuinely different cost profile such as non-production with a daily cap. Don't split for access control, because resource-context access and table-level RBAC handle that, and don't split per team, because cross-service investigations become cross-workspace queries and commitment tiers become harder to use.

## Check your understanding

1. Where does Application Insights data actually live, and what does that mean for its cost?

<details><summary>Answer</summary>

In `App*` tables in the linked Log Analytics workspace. Its cost is those tables' cost, governed by the same plans, retention and transformations.

</details>

2. What happens to a log search alert when its table moves to Auxiliary, and how long can you be stuck?

<details><summary>Answer</summary>

It stops working, because Auxiliary tables don't support alerts. A table's plan can change only once a week, so you can be stuck for up to seven days unless you split the stream in the DCR into a small Analytics table.

</details>

3. Why is a cheaper plan sometimes more expensive?

<details><summary>Answer</summary>

Basic and Auxiliary charge per query for data scanned. A dashboard or a frequent query can cost more in query charges than the plan saves on ingestion.

</details>

4. What drives cost in the Azure Monitor workspace, and what's the usual mistake?

<details><summary>Answer</summary>

Samples ingested and queried, which grow with cardinality and scrape frequency. The usual mistake is a high-cardinality label such as a merchant or user ID.

</details>

5. Your bill jumped. Which table and column do you start with?

<details><summary>Answer</summary>

The `Usage` table, grouped by `DataType`, to find which tables grew; then `_BilledSize` within those tables to find the sender and content.

</details>

6. Where should you cut volume first: the SDK, the Collector, a DCR or the table plan?

<details><summary>Answer</summary>

As early as you can make a good decision: log levels, probe filters and head sampling in the SDK; tail sampling in the Collector; drops, trims and masking in the DCR. Plans and retention come last, because they change what stored data costs, not how much you store.

</details>

## Key takeaways

1. **Azure Monitor is several stores behind one portal**: Log Analytics workspaces for logs and Application Insights, the Azure Monitor workspace for Prometheus, Grafana on top, DCRs in front.
2. **Application Insights cost is Log Analytics cost.** Workspace-based is the only model; the same plans, retention and transformations apply.
3. **Cut data before you store it**: log levels and probe filters in the SDK, tail sampling in the Collector, transformations in DCRs.
4. **Choose plans by how tables are read.** Analytics for anything alerted on; Basic for occasional debugging (30 days, billed per query); Auxiliary / Lake for audit. **Moving a table to Auxiliary stops its alerts**, and you can switch only once a week.
5. **Investigate with `Usage` and `_BilledSize`**, then make every fix permanent with a guardrail.
6. **Watch the watchers**: a table register, a pre-change check, an Activity log alert on table writes, a daily ingestion anomaly alert and a budget.
7. **Clean up first, commit second**, and move any Essential Grafana instance to Standard before 31 March 2027.

## Sources

- Microsoft Learn: [Log Analytics table plans](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/logs-table-plans)
- Microsoft Learn: [Data collection transformations in Azure Monitor](https://learn.microsoft.com/en-us/azure/azure-monitor/essentials/data-collection-transformations)
- Microsoft Learn: [Azure Monitor managed service for Prometheus](https://learn.microsoft.com/azure/azure-monitor/metrics/prometheus-metrics-overview)
- Microsoft Learn: [Azure Managed Grafana overview](https://learn.microsoft.com/azure/managed-grafana/overview) and the [Azure Managed Grafana 12 announcement](https://techcommunity.microsoft.com/blog/azureobservabilityblog/introducing-azure-managed-grafana-12/4500673)
- Microsoft Learn: [Enable Azure Monitor OpenTelemetry](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable) and [Migrate to OpenTelemetry](https://learn.microsoft.com/azure/azure-monitor/app/migrate-to-opentelemetry)
- Microsoft Learn: [OpenTelemetry Protocol ingestion in Azure Monitor](https://learn.microsoft.com/en-us/azure/azure-monitor/fundamentals/opentelemetry-protocol-ingestion)
- Azure Updates: [Retirement of classic Application Insights, 29 February 2024](https://azure.microsoft.com/updates/we-re-retiring-classic-application-insights-on-29-february-2024)
- Microsoft: [Azure Monitor pricing](https://azure.microsoft.com/pricing/details/monitor/) (commitment tiers and plan prices; none are quoted in this chapter)
- Microsoft Learn: [Analyse usage in a Log Analytics workspace](https://learn.microsoft.com/azure/azure-monitor/logs/analyze-usage), [Azure Monitor Logs cost calculations](https://learn.microsoft.com/azure/azure-monitor/logs/cost-logs) and [the Usage table reference](https://learn.microsoft.com/azure/azure-monitor/reference/tables/usage)
- Microsoft Learn: [Manage data retention in a Log Analytics workspace](https://learn.microsoft.com/azure/azure-monitor/logs/data-retention-configure)
- Microsoft Learn: [Kusto `series_decompose_anomalies`](https://learn.microsoft.com/en-us/kusto/query/series-decompose-anomalies-function) and [`make-series`](https://learn.microsoft.com/en-us/kusto/query/make-series-operator)
- OpenTelemetry: [Collector documentation](https://opentelemetry.io/docs/collector/) and the contrib [tail sampling processor](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/processor/tailsamplingprocessor)
- Google: *Site Reliability Engineering* and *The Site Reliability Workbook* (general guidance on monitoring cost, signal value and alerting), at [sre.google](https://sre.google/books/)
