---
title: Chapter 6 · Azure Monitor architecture and cost
track: Observability and SRE
date: 2026-12-02
summary: How PulsePay's Log Analytics bill tripled and a critical alert went silent after a table moved to Auxiliary, and how to fix both by understanding Azure Monitor's moving parts (workspaces, the Azure Monitor workspace for Prometheus, workspace-based Application Insights, data collection rules and the Azure Monitor Agent), choosing table plans and retention deliberately, trimming data with DCR transformations, sampling in the right place, investigating cost with the Usage table, and putting guardrails around all of it.
---

On a Friday at 17:30, Manoj does PulsePay a favour. A few clicks, and one huge table costs much less to fill. He goes home pleased, and he has every reason to be. The real price comes later, and it isn't on any bill. After this page, you can find out what makes a monitoring bill grow, and cut it without losing anything that somebody needs.

## Learning objectives

After reading this page, you'll be able to:

- Explain what each part of Azure Monitor does
- Choose a table plan and retention for each table
- Cut data before you store it with filtering, sampling and transformations
- Find which tables make the bill grow
- Add guardrails so that a cost change can't silence an alert

## In short

Azure Monitor is not one product. It is a group of stores, collectors and rules that share one web portal. Most cost surprises and most silent failures happen because people do not know which part does what.

- **Log Analytics workspaces** store logs, and Application Insights data, in **tables**. You mainly pay for what you **ingest** (take in), and for how long you **retain** (keep) it beyond the free period.
- The **Azure Monitor workspace** is a separate store for **Prometheus metrics** (numbers over time). It keeps them for 18 months, and bills you for data taken in and for queries.
- **Application Insights** is now always **workspace-based**: its data goes into `App*` tables in a Log Analytics workspace. The old classic resources were retired on 29 February 2024.
- **Data collection rules (DCRs)** say what to collect, where to send it, and how to **transform** (change) it with KQL *before* it is stored. The **Azure Monitor Agent** reads them. Data that you drop in a DCR costs you nothing to store.
- **Table plans** decide what a table costs and what you can do with it:
  - **Analytics** has all features.
  - **Basic** gives 30 days of fast (interactive) access and charges you when you query.
  - **Auxiliary / Lake** is the cheapest to take in, but **moving a table to Auxiliary stops its alerts**.
  - You can change a table's plan **once a week**.
- **Sampling** (keeping only some traces) reduces trace volume. You can do it in the SDK or in the OpenTelemetry Collector. Each has a cost and an accuracy trade-off.
- **Finding cost** starts with the `Usage` table and the `_BilledSize` column. It ends with a guardrail (safety check), so the same surprise cannot happen twice.

This chapter's main rule: **decide how much each table is worth before you choose its plan, and never change a plan without checking what reads it.**

> 🔗 **Deep dive:** the Azure Infrastructure track covers the operations view of Azure Monitor and workspace design for a whole company. See [Azure Monitor: one agent, one rule, one destination](#az-ops-hybrid/h-azure-monitor-one-agent-one-rule-one-destination) and [Log Analytics workspace design: central vs per team](#az-ops-hybrid/h-log-analytics-workspace-design-central-vs-per-team). The FinOps (managing cloud cost) practice behind the bill is in [FinOps and cloud economics on Azure](#ea-finops). This chapter is the SRE's view: what the telemetry (monitoring data) costs, what breaks when you cut it, and how to cut it safely.

## Words you need

| Word | Simple meaning |
|---|---|
| Telemetry | Data that systems send about themselves |
| Ingest | Take data into the store. You pay for this. |
| Retention | How long data is kept |
| Workspace | A container that holds log tables |
| Table plan | The price and feature level of one table |
| DCR | A rule that says what to collect and how to change it |
| Transformation | A KQL step that changes data before it is stored |
| Agent | A small program that collects data on a machine |
| Sampling | Keeping only some of the data |
| Cardinality | The number of different label combinations |
| KQL | The query language for logs |
| Diagnostic settings | The switch that sends an Azure service's logs somewhere |
| FinOps | The practice of managing cloud cost |
| Guardrail | A check that stops a known mistake |

## The 3:00 AM outage

This story starts with one line on a chart. Everybody in it wants to help.

### Month 4, Monday 08:05: one chart

**Seema** is PulsePay's FinOps analyst, and she owns the Log Analytics bill. On Monday morning she sends you a message with one chart and one sentence: "Log Analytics for month 3 is **3.1 times** month 1. Can we talk before Vikram sees this?"

You open the chart on your phone in the lift. The line is flat, then it bends, then it goes up very steeply. Traffic in the same three months grew by only a few percent. Somewhere in PulsePay, monitoring data has started to grow by itself. Only the person who pays for it has noticed.

The line is the data that goes into `law-pulsepay-prod` each day.

- It is flat in month 1.
- It rises slowly in month 2, as services start to use OpenTelemetry.
- It climbs steeply in month 3. This is exactly when everyone was debugging alerts and the 2% leak from [Chapter 5](#sre-burn-rate).

(All numbers in this chapter are illustrative and relative. Prices change and depend on region and agreement, so check the Azure Monitor pricing page for real figures.)

### Monday 11:00: where the gigabytes came from

You, Seema, **Manoj** (platform) and **Kiran** (SRE lead) spend an hour with one KQL query on the `Usage` table. This table records billable data per table per hour. The answer is uncomfortable but clear:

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

*These are percentages of the billed volume. Two of the three biggest tables hold the same log lines twice.*

What the hour shows:

- **Debug logging was left on.** During the month-3 investigations, five teams set their services to `Debug` "for a day". Nobody set them back. Debug lines from `checkout-api`, `payments-svc` and `fraud-svc` are now most of `ContainerLogV2`.
- **Every log line is stored twice.** In month 2, teams added the OpenTelemetry log bridge, so logs started to go to Application Insights as `AppTraces`. But the services also still wrote to stdout (standard output), and Container insights collects that into `ContainerLogV2`. Same lines, two tables, two bills.
- **Health probes counted as requests.** Kubernetes liveness and readiness probes (health checks) call every pod every few seconds. Each call became a row in `AppRequests`.
- **All diagnostic categories on.** In month 1, during the blackout investigation, diagnostic settings for Azure SQL and Service Bus were created with "all logs". Some categories write a lot, and nobody queries them.
- **No transformations anywhere.** No DCR dropped or shortened even one row before it was stored.

"Who reads the second copy?" Seema asks.

"Nobody," Manoj says after a while. "We pay twice, so that nobody can read it twice."

### Friday 17:30: the quick fix

The meeting ends with a sensible plan: turn off debug logging, remove the second path, filter out health probes, add DCR transformations. That is a week of careful work across several teams.

On Friday afternoon, Manoj feels pressure to show something before the month-end report. He looks for a faster win. "One big table, and nobody opens it," he says to himself. "That's the one."

- `PayoutAudit_CL` is a custom table. `payout-worker` fills it through the Logs Ingestion API (a way to send your own data).
- It has one row for every state change of every payout.
- It is large, and almost nobody queries it by hand.
- The portal offers the **Auxiliary / Lake** plan for custom tables, which is much cheaper to take data into.

At 17:30, Manoj moves the table to Auxiliary, writes a note in the platform channel, and goes home pleased.

Nothing he sees warns him that a log search alert reads that table.

### Tuesday 03:00: the alert that didn't fire

The alert is called `payouts-bank-ack-missing`. The payments team wrote it in month 1. It is one of the few cause alerts that stayed after the [Chapter 5](#sre-burn-rate) clean-up, because it watches something that the payouts SLO cannot see.

- `payout-worker` marks a payout "completed" when it gives the payment file to the bank.
- The bank then sends an acknowledgement (a "received" reply).
- The alert fires if payouts sent to a bank have no acknowledgement within two hours.

At 01:10 on Tuesday, a partner bank's file gateway rejects PulsePay's night batch, because a signing certificate on the bank's side has expired. **312 payouts** wait with no acknowledgement. The payouts SLO is green, because for `payout-worker` everything finished in seconds.

The one alert made for this failure reads `PayoutAudit_CL`. Since Friday, that table has been on the Auxiliary plan, and **Auxiliary tables do not support alerts**.

- At 03:00 nobody is paged.
- At 07:40, merchants start to email **Kavya**'s team and ask where their money is.
- At 08:15 **Anjali**, who is on call, finds the rejected batch in the bank's portal.

"Your system says *completed*," one merchant writes. "My bank account doesn't."

The payouts reach merchants on Tuesday afternoon, one day late.

```mermaid
timeline
  title Month 4, the bill and the silent alert
  section Week 1
    Monday 08.05 : Seema reports the bill at 3.1 times month 1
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

*The cost problem and the reliability problem are really the same problem: nobody knew what each table was for.*

### Why it couldn't simply be undone

On Tuesday morning the simple fix is "change it back". Manoj tries. A table's plan can be changed **once a week**, and he used that change on Friday. The table stays on Auxiliary until Friday evening.

The team needs another way for four days, and finds it in the DCR. They change the data collection rule behind `PayoutAudit_CL`, so the same incoming data goes to **two** tables:

- every row still goes to `PayoutAudit_CL` on Auxiliary;
- a KQL transformation copies only the bank-submission and bank-acknowledgement events (a few percent of the volume) into a new small table. It is `PayoutBankEvents_CL`, on the Analytics plan.

By lunchtime, the alert reads the new table. The design is so good that it becomes permanent, and `PayoutAudit_CL` stays on Auxiliary on purpose.

### What the review found

Kiran runs a blameless review and starts with the line that matters. "Manoj did exactly what the portal invited him to do, to solve a problem we asked him to solve. Nothing told him what depended on that table." Manoj had already written a long apology in the channel.

She asks him to delete it and to write the fix with her instead.

What they found:

1. **No table had a stated purpose.** Nobody could say which tables fed alerts, which fed dashboards, which were kept for audit, and which were just noise.
2. **Plan changes had no guardrail.** The plan change was an ordinary write in the Activity log. No alert watched for it, and nothing compared it with the alert rules.
3. **Cost controls only worked afterwards.** The only cost signal was the monthly bill. There was no budget, no alert on unusual data volume and no daily check.
4. **Data was cut in the wrong place.** Teams cut cost by changing plans after storage, instead of dropping and shortening data before storage.
5. **Debug logging had no end date.** "For a day" meant for ever.

**Vikram** asks for something short: "Halve the bill without losing anything we use. And make sure no saving ever silences an alert again." Seema adds the FinOps version: "And give me a daily number, not a monthly surprise."

### The design goal for month 4

> **Every table has an owner, a purpose and a plan chosen from that purpose. Data that nobody uses is dropped before storage. Data that feeds alerts stays on Analytics. Every plan change is checked against the alert rules that read the table. Ingestion is watched daily.**

## How it works under the hood

Azure Monitor has three kinds of parts: stores, collectors and rules. Once you know which part does what, the costs and failures make sense.

> [!IMPORTANT]
> Choose a table's plan by how the table is read. A table that has alerts on it needs the Analytics plan.

### The big picture: a sorting office

Think of Azure Monitor as a post office that sorts mail.

- Letters (telemetry) arrive from many senders: pods, VMs, Azure services, your application code.
- **Collectors** pick them up: the Azure Monitor Agent, Container insights, the OpenTelemetry SDKs and Collector.
- At the sorting desk, **data collection rules** read each label. They throw away junk mail, cover private parts, and choose a shelf.
- The **shelves** are the stores: tables in a Log Analytics workspace for logs and traces, and an Azure Monitor workspace for Prometheus metrics.
- **Readers** come to the shelves: KQL queries, alert rules, workbooks (report pages) and Grafana.

Every cost decision is about one of three things: how many letters you accept, which shelf they go on, and how long they stay there.

**In plain English:** Azure Monitor collects data from many places. It can filter and reshape the data on the way in. It stores it in one of two kinds of store. Then queries, alerts and dashboards read it back. You pay for what is stored, for how long, and sometimes for each read.

"So the junk mail goes back to the sender?" Seema asks.

"No, that's the difference," Manoj says. "A post office returns letters. A DCR that drops a record tells nobody, and the record is gone for ever."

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

*Two stores, one way to view them, one routing layer. Application Insights is a view over tables in the Log Analytics workspace, not a separate store.*

**A worked example: the journey of one log line.** In month 3, `payments-svc` logs `Payout po_8KQ2 queued` at `Information` level:

1. The OpenTelemetry log bridge sends it through the Collector to `appi-pulsepay`, which writes a row to `AppTraces`. **Bill 1.**
2. The same line also goes to stdout. Container insights picks it up and, through its DCR, writes a row to `ContainerLogV2`. **Bill 2.**
3. Neither path has a transformation, so both rows keep every column.
4. A dashboard in `amg-pulsepay` queries `AppTraces`. Nobody queries the `ContainerLogV2` copy.

One line, two stored copies, one reader. Now do this for every line from 40 services. You get the second-biggest slice of Seema's pie chart.

> **Boundary check:** this picture covers data that PulsePay sends. Azure's platform metrics (VM CPU, Service Bus message counts) are collected and kept for a limited time without any set-up. You pay only when you send them somewhere else, alert on them or query them in large amounts. Check the current docs for how long platform metrics are kept, before you use them for long-term trends.

**Edge cases and exceptions:**

- **Data with no DCR.** Some diagnostic settings data reaches the workspace without a standard DCR. Only the workspace transformation DCR can change it. Anything it does not cover is stored as it was sent.
- **Two routes to one table.** If both the Azure Monitor Agent and a diagnostic setting send the same data, you get the same rows twice. Check the `_ResourceId` and source columns before you decide that a service is very noisy.

### Log Analytics workspaces: one or many

A **Log Analytics workspace** is a container for tables. It has its own region, access rules, retention defaults and bill. The Azure Infrastructure track covers the full advice in its [workspace design section](#az-ops-hybrid/h-log-analytics-workspace-design-central-vs-per-team): use **as few workspaces as you can**. Split only for:

- data residency (rules about where data must be stored);
- a separate security operations team;
- a really different cost or retention need.

Access control alone is not a reason. **Resource-context access** and **table-level RBAC** (role-based access for each table) let one workspace serve many teams. For example, the payments team and the fraud team share `law-pulsepay-prod`, and each still sees only its own services.

PulsePay's decision, written as an ADR (decision record) in month 4:

- **`law-pulsepay-prod`** in UK South holds all production logs and Application Insights data. PulsePay's data protection lead accepted one region for operational logs, on one condition: DCR transformations remove card data and personal IDs before storage. (This is PulsePay's decision, for illustration. Your own residency rules may differ.)
- **`law-pulsepay-nonprod`** holds dev and test. It has shorter retention and a **daily cap** (a limit per day), so a test that goes wrong cannot make a surprise bill.
- Security event data goes to the security team's own workspace, with longer retention and access only for the SOC (security operations centre).
- No workspace for each team. Teams query their own resources through resource-context access.

For SRE work, one production workspace matters in a way that is easy to miss. **KQL investigation across services** is a simple query in one workspace. An example is joining `AppRequests` from `checkout-api` with `AppDependencies` from `payments-svc` and `AzureDiagnostics` from Azure SQL. Across several workspaces it is slow and awkward. [Chapter 7](#sre-kql) depends on this.

**In plain English:** a workspace is the box that your log tables live in. Fewer boxes make investigation easy and volume discounts bigger. Split only when a law, a separate security team or a very different budget forces you.

**The everyday analogy:** one central library, or a reading room in every department. The central library has one catalogue, so a researcher can follow a story across all subjects in an afternoon. Department rooms feel handy until the story crosses departments, and it always does. In Azure, you don't have to choose. Each team sees only its own data, as in a reading room, but everything is in one workspace. That's what resource-context access does.

**A worked example: one question, two set-ups.** "Show me checkout requests that failed while `payments-svc` waited more than a second on Azure SQL."

| | One workspace | One workspace per team |
|---|---|---|
| Tables involved | `AppRequests`, `AppDependencies`, `AzureDiagnostics` | The same three, in three workspaces |
| The query | A plain join | `workspace("...")` references for each, with each workspace's own retention and permissions |
| Who can run it | Anyone with read access to the three resources | Only someone granted all three workspaces |
| At 03:00 | Two minutes | Twenty minutes and a permissions request |

> **Boundary check:** one workspace is a default, not a rule. Real reasons to split are data residency, a SOC that needs separate access and retention, and a non-production system with a daily cap. Also, one workspace puts all the risk in one place. A bad change at workspace level (a retention default, a transformation, a cap) hits everything at once. That is why PulsePay manages its settings in Bicep.

**Edge cases and exceptions:**

- **Resources in other regions.** A resource in one region can send to a workspace in another. You may pay for moving the data, and you accept a residency trade-off. Write it in the ADR.
- **Table-level RBAC** limits which tables a role can read. But a user with resource-context access to a resource sees all of that resource's rows. Test the two together before you promise a team "they cannot see payments data".

### The Azure Monitor workspace: a separate home for Prometheus

Prometheus metrics do not go into Log Analytics. **Azure Monitor managed service for Prometheus** stores them in an **Azure Monitor workspace**. This is a different kind of resource that just happens to use the word "workspace". PulsePay's is `amw-pulsepay`.

What an SRE needs to know:

- It is a time-series store (values over time). You query it with **PromQL**, not KQL.
- Data is kept for **18 months**.
- You pay for **samples (data points) taken in and samples queried**, not for gigabytes. The main cost driver is **cardinality**: the number of different label combinations, multiplied by how often you collect. A `merchant_id` label on a metric (the month-1 mistake from [Chapter 1](#sre-pillars)) multiplies samples by the number of merchants.
- Data comes from the AKS and Arc-enabled Kubernetes add-ons, and from **remote-write** (sending data in) from any sender that speaks Prometheus.
- Azure runs the rule groups (recording and alert rules), as you saw in [Chapter 5](#sre-burn-rate).

To control cost here, you can change the scrape interval (how often data is collected), drop unused metrics when they are collected, and control labels. These are cheaper and safer than anything you can do after the data has arrived.

**In plain English:** Prometheus metrics live in their own store, the Azure Monitor workspace. You pay for the number of data points stored and read. So the question is never "how many gigabytes?". It is "how many different series, how often?".

**The everyday analogy:** many electricity meters, read every 30 seconds. One meter per house is fine. Add a meter for every machine in every house and reading them becomes a full career, even though each reading is tiny. Labels are like the machines.

**A worked example: the cost of one label** (illustrative). `http_server_request_duration_seconds` is a histogram. With 12 buckets plus a sum and a count, each label combination is 14 series.

| Labels | Combinations | Series | Samples a day at a 30-second scrape |
|---|---|---|---|
| service (40) × route (10 on average) × status class (5) | up to 2,000 | up to 28,000 | about 80 million |
| Add `merchant_id` with 5,000 active merchants | up to 10 million | up to 140 million | about 400 billion |

Not every combination happens, so real numbers are lower. But the multiplication is the point. One careless label can turn a tiny cost into the biggest line on the bill.

> **Boundary check:** the Azure Monitor workspace stores metrics, not logs. You cannot put a merchant's payout story in it, and its PromQL cannot join to KQL tables directly. Use it for fast, cheap totals and alerts. Keep detail with many values in traces and logs.

**Edge cases and exceptions:**

- **Series churn (series that keep changing).** Some labels change on every deploy (a pod name, a version hash). Each change creates new series, and the old ones stop. The store bills the new samples, and long-range queries touch many dead series.
- **Recording rules cost samples too.** They save query time, but each one writes new series. Record only what dashboards and alerts really use.

### Application Insights is a lens on a workspace

Every Application Insights resource today is **workspace-based**. Classic, separate resources were retired on 29 February 2024. `appi-pulsepay` is linked to `law-pulsepay-prod`, and everything it collects goes into Log Analytics tables:

| Telemetry | Table in the workspace | Typical cost share at PulsePay |
|---|---|---|
| Incoming requests (server spans) | `AppRequests` | Medium; inflated by health probes |
| Outgoing calls (client spans) | `AppDependencies` | High; every SQL, Redis and HTTP call |
| Logs through the OpenTelemetry log bridge | `AppTraces` | High; driven by log level |
| Exceptions | `AppExceptions` | Low, unless something is very wrong |
| Custom events | `AppEvents` | Low to medium |
| Availability tests | `AppAvailabilityResults` | Low |

The Application Insights resource itself is only a **lens** (a way to look). The application map, transaction search, failures and performance screens read those tables. The same table plans, retention and transformations control what they cost.

Seema looks for Application Insights on the bill. "I can't find it," she says. "Is it free?"

"It's in the line that you're already angry about," Kiran says. "The screens read the `App*` tables, and the tables are Log Analytics."

On the SDK side, two things changed recently. Both matter for cost, because they decide *what* is sent:

- Microsoft now points new .NET, Node.js and Python apps to the **Microsoft OpenTelemetry Distro**. The packages are `Microsoft.OpenTelemetry`, `@microsoft/opentelemetry` and `microsoft-opentelemetry`. The page does not confirm its GA (generally available) status, so check the current docs.
  Teams already on the **Azure Monitor OpenTelemetry Distro** do not need to do anything. Java stays on the Azure Monitor distro's agent (3.7.9 at the time of writing).
- The **Application Insights .NET SDK 3.x** is now based on OpenTelemetry, and OpenCensus is retired. **Direct OTLP ingestion** (sending OpenTelemetry data straight in) into Azure Monitor is GA (check the current docs for the date and endpoint details). So an OpenTelemetry Collector can send straight to Azure Monitor over OTLP.

[Chapter 2](#sre-otel) explains the distros and the Collector. Here, just remember that the SDK and Collector settings are your first and cheapest way to control cost.

**In plain English:** Application Insights does not keep its own copy of anything. It is a set of screens that read `App*` tables in your workspace. So its cost is just the cost of those tables.

**The everyday analogy:** reading glasses. The glasses make the page easier to read, but the words are in the book. Cheaper glasses do not make the book shorter.

**A worked example: what one checkout writes.** One unsampled `POST /checkout` (illustrative) writes:

- 1 row to `AppRequests` (the server span);
- about 6 rows to `AppDependencies` (fraud scoring, Redis, SQL and the call to `payments-svc`);
- 4 rows to `AppTraces` at `Information` level;
- 0 rows to `AppExceptions`, if all goes well.

The volume comes from dependencies and log lines, not from requests. This matches the cost-share column above.

> **Boundary check:** the lens is only as good as the tables behind it. If you move `AppDependencies` to a plan with less KQL or short retention, be careful. The application map and transaction views can become thin, or break for older data. Check what the portal screens need before you change plans on `App*` tables.

**Edge cases and exceptions:**

- **Two Application Insights resources, one workspace.** Both write to the same `App*` tables, and `_ResourceId` tells them apart. A query in the workspace sees both. A query in one resource sees only its own.
- **Local authentication.** Turn off sending with only an instrumentation key, and use Entra ID sign-in where your SDK supports it (check the current docs). Then a leaked connection string cannot be used to flood your tables.

### Telemetry across regions and data residency zones

Data residency means rules about where data may be stored. Logs and traces can hold personal data, so they're covered too. Where you store telemetry and where you look at it are two separate choices.

Suppose PulsePay runs in a UK zone and an EU zone, each with a backup region. Keep each zone's raw logs, traces and metrics in workspaces inside that zone. Don't copy everything into one central workspace.

```mermaid
flowchart LR
  UK["UK apps"] --> UKW["UK workspaces"]
  EU["EU apps"] --> EUW["EU workspaces"]
  UKW --> G["Shared dashboards"]
  EUW --> G
```

The drawing shows that data stays in its zone, and only queries bring views together. Remember that query results also leave the zone when someone views them. Ask the data protection officer what may be shown centrally. Summary counts without personal data are usually easier to share.

Plan for losing a region. Alerts and dashboards mustn't live only in the region they watch. Keep the alert rules as code, so you can deploy them elsewhere. Add an outside check that notices when a region goes silent.

Test it by blocking one region in a drill. You should still get a page, and still see the other zone.

### Data collection rules and the Azure Monitor Agent

A **data collection rule (DCR)** is a small, written rule for moving and changing data (ETL). It says:

1. **What** to collect (streams: performance counters, Syslog, container logs, a custom stream from the Logs Ingestion API).
2. **How to change** it, with a KQL query that runs on each incoming record *before* storage.
3. **Where** to send it (destinations: a Log Analytics workspace, an Azure Monitor workspace).
4. **Which table** each changed stream goes into (data flows).

The **Azure Monitor Agent (AMA)** on VMs and the Container insights agent on AKS read their DCRs and send data as told. Applications and pipelines can send their own data through the **Logs Ingestion API**, which also uses a DCR.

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

*One incoming stream, two data flows, two tables, two plans. The month-4 quick fix became the design.*

There are two kinds of DCR:

- **Standard DCRs**, used by the Azure Monitor Agent, Container insights, the Logs Ingestion API and others.
- The **workspace transformation DCR**, one per workspace. It applies a transformation to supported tables for data that arrives *without* its own DCR, such as some diagnostic settings data. Check the current docs for which tables support it.

**Multi-stage transformations** (several transformation steps in a chain) are in preview at the time of writing.

**In plain English:** a DCR is a small recipe joined to a data source: collect this, reshape it like this, and put the result in that table. Agents and the Logs Ingestion API follow the recipe.

**The everyday analogy:** a standing order at a print shop. "Every Monday: take our files and cover the phone numbers. Print the summary in colour for the board and the full copy in grey for the archive."
Nobody has to remember the instructions, because they come with the order. But if you change the standing order, every future job changes silently, with no test copy to approve first.

> **Boundary check:** a DCR shapes data on the way in; it cannot go back in time. Rows stored before a DCR change keep their old shape and their old table. So after the month-4 split, `PayoutBankEvents_CL` started empty. The moved alert could not see anything sent before the split. It needed two hours of new data before it could fire at all.

**Edge cases and exceptions:**

- **Schema drift (the data shape changes).** If `payout-worker` starts to send a column that the stream declaration does not list, the extra field is ignored. Add the column to the DCR first, then release the sender.
- **One DCR, many agents.** A DCR linked to every VM in a subscription changes all of them at once. Test DCR changes on a few machines first, as you would with a canary.

### Transformations: the cheapest byte is the one you never store

A transformation is a KQL query. Its input is a virtual table called `source`, one incoming record at a time. Whatever the query returns is stored. Whatever it filters out is never taken in, and you do not pay to ingest it. You can:

- **Drop rows**: debug-level logs, health-probe requests, known noise.
- **Drop columns**: large contents, repeated fields, columns that nobody queries.
- **Hide or hash** (scramble) personal data before it is stored.
- **Parse and reshape**: take fields out of a JSON message into typed columns.
- **Route**: send different parts of the same stream to different tables (and so to different plans).

```kusto
// ContainerLogV2 transformation: drop debug and trace lines, drop probe noise,
// and remove a bulky column nobody queries. (Check that your schema has LogLevel.)
source
| where LogLevel !in ("debug", "trace")
| where not(LogMessage has "GET /health" or LogMessage has "GET /ready")
| project-away LogSource
```

The KQL in a transformation is only a **part** of full KQL. It allows row-by-row steps such as `where`, `extend`, `project`, `parse` and a limited set of functions. You cannot join tables or add up over many rows. For example, it can drop a line because it's a debug line. It can't keep "only the first 100 lines of each hour", because that needs counting. Check the current docs for the supported operators.

> **Watch out!** A dropped row is gone for ever. You cannot undo a transformation that dropped too much. There is no error when you filter out the very events that an alert needs. Treat DCR transformations like production code: keep them in a repository. Have the owners of every alert and dashboard on that table review them. Test them on a sample of real data first.

**In plain English:** a transformation is a filter and an editor at the door. What it removes is never stored, and you never pay to ingest it.

**The everyday analogy:** a doorman at a hotel. He turns away people who have no business inside. He asks guests to leave wet umbrellas at the door. He sends wedding guests to one hall and conference visitors to another. People he turns away never reach the lifts. But a doorman can call a guest back. A dropped row cannot be brought back.

**A worked example: the `ContainerLogV2` transformation, in numbers** (illustrative, compared with month 1 = 100 for the whole workspace). In month 3, this table added about 127 of the 310. That is 41% of the bill. The steps:

| Step | Effect on `ContainerLogV2` |
|---|---|
| Debug off at the source, plus the debug and trace filter | Most of the volume gone |
| Namespaces with the log bridge excluded | The duplicates gone |
| Probe lines dropped, `LogSource` column removed | A few percent more |
| Result | A small remainder from pods without the log bridge, on Basic |

> **Boundary check:** a transformation adds work during ingestion. Filtering a large share of rows can have its own charge; check the current price for "data processed" by transformations. Dropping at the source (log level, SDK filter) is still cheaper than dropping at the door.

**Edge cases and exceptions:**

- **Text filters catch real failures.** `has "timeout"` also drops real timeout errors (see the war story). Filter on set fields such as level, category and source.
- **Hiding is not encryption (locking with a key).** If you hash an IBAN with a plain hash, anyone who can hash possible IBANs can still find it. Drop the column unless someone really needs to match on it.

> **Mini-challenge:** the payments team asks for a transformation on `AppTraces` that drops every line below `Warning` for `payout-worker`. The `payouts-stuck` alert counts `Information` lines that say `payout state changed to Queued`. What do you say?
>
> <details><summary>Answer</summary>
>
> Not as written: the alert would go quiet, just like in month 4. First change the alert to use a metric or the payout events table. Or keep those state-change lines by filtering on a structured property (an event name), not on the message text. Then run the alert's query on a sample with the transformation applied, before you release it.
>
> </details>

### Table plans: three shelves in the warehouse

Every table has a **plan**. The plan sets the price to ingest, how you can query the table, what a query costs, and which features work. Today there are three plans:

- **Analytics** (the default, available for all tables);
- **Basic**;
- **Auxiliary / Lake** (shown as "Auxiliary / Lake" in the portal, with the REST value `Auxiliary`).

All DCR-based custom tables support all three plans. Built-in tables differ, so check the docs for each one.

Think of a warehouse.

- **Analytics** is the shop floor: everything is on display, staff are there, you can search everything, and the rent is highest.
- **Basic** is the back room: the rent is cheaper and you can still look, but each visit costs a fee.
- **Auxiliary / Lake** is a store far away: each box is very cheap, searching is slower, and nothing there can set off the shop's alarms.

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

The key idea of the cheaper plans: **you pay less to ingest, and more to look**. This is a great deal for data you rarely read. It is a terrible deal for data that a dashboard queries every minute. For example, an auditor opens `PayoutAudit_CL` a few times a year, so each look may cost something.

A Grafana panel that refreshes every 30 seconds on a Basic table can cost more in query charges than you save on ingestion.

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

*The expensive case is large and often read. The answer there is not a cheaper plan. It is less data, through transformations and sampling.*

**In plain English:** each table sits on a plan. Cheaper plans charge less to store data and charge you each time you read it. They also give up features, including (on Auxiliary) alerts.

**A worked example: three tables, three plans.**

| Table | Read how? | Plan | Why |
|---|---|---|---|
| `PayoutBankEvents_CL` | An alert every 5 minutes | Analytics | Alerts need it; the table is tiny |
| `ContainerLogV2` after clean-up | Engineers, a few times a week | Basic | Large, read rarely, never alerted on |
| `PayoutAudit_CL` | An auditor, a few times a year | Auxiliary | Huge, almost never read, no alerts by design |

> **Boundary check:** the plan changes the price of reading and which features work, not the value of the data. A table may be cheap to keep but needed during an incident at 03:00. Then it must be on a plan whose query speed and features you have tested with 03:00 amounts of data. "Reduced KQL" on Basic and Auxiliary means some queries you depend on may not run there.

**Edge cases and exceptions:**

- **Mixed readers.** A table with one alert and terabytes of noise does not need a middle plan. Split the stream, as PulsePay did, and put each part on its own plan.
- **Queries across plans.** Basic and Auxiliary tables support only part of KQL, and some operations across tables may be limited. Check the docs before you build an investigation query that joins them to Analytics tables.

### The once-a-week switch

You can change a table's plan **once per week**. This limit turns a plan change from a simple switch into a decision.

"I'll just move it back," Manoj says on Tuesday morning. The change is refused.

"When will it let you?" you ask.

"Friday," he says. "At 17:30."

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

*This is a simple picture of the weekly limit. Check the current docs for the exact rules on which tables can move between which plans.*

What this means in practice:

- **Plan changes are change requests**, not experiments. Check what reads the table first.
- **Never change a table on a Friday** if it feeds anything you might need over the weekend.
- If part of a table must still allow alerts, **split the stream in the DCR** instead of changing plans.

**In plain English:** after you change a table's plan, the next change must wait a week. So a mistake lasts at least seven days.

**The everyday analogy:** moving to a fixed home loan deal. You can move to the cheaper deal, but you cannot move back the next morning when you notice the small print. But a home loan lock-in only costs money. Here it can cost you your alerts.

**A worked example: the month-4 week.**

- Friday 17:30: the table moves to Auxiliary.
- Tuesday 01:10: the bank rejects the batch. The alert that reads the table stays silent.
- Tuesday morning: moving back is refused.
- Earliest time to move back: Friday 17:30.

The DCR split fixed the gap by Tuesday lunchtime, without touching the table's plan at all.

> **Boundary check:** the weekly limit is per table, not per workspace, and Bicep cannot get around it. A pipeline that releases a plan change again fails the second time. That is useful: it forces a person to decide.

### Retention: interactive and long-term

Retention has two levels:

- **Interactive retention** is the time when you can query the data normally, under the table plan's rules. Analytics tables include a default interactive period at no extra cost. Check the current docs for the default; it differs for some tables, such as the Application Insights ones.
  You can make it longer per table, at a cost. Basic tables have 30 days.
- **Long-term retention** (once called "archive") keeps data at a lower cost after the interactive period ends. It can keep it up to a total period set for each table. You cannot query it directly. You get it back in one of two ways. A **search job** copies matching rows into a new table. A **restore** makes a time range interactive again. Both take time and cost money. Check the current docs for the limits.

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

*How long you keep data depends on its purpose. Debug logs are removed early. Audit records live long and cheaply. Alert data only needs enough history for the alert windows and an investigation. (Illustrative periods.)*

PulsePay's rules:

- Keep interactive retention as long as **investigations** need (30 to 90 days), not as long as **auditors** need. Audit needs go to long-term retention.
- Do not keep debug logs in long-term retention. If you did not look at them in 30 days, you will not look at them in a year.
- Remember that you pay for long-term data for the whole period. A seven-year total retention set by default "just in case" is a seven-year bill.

**In plain English:** first, data is kept where you can query it freely. Then (if you choose) it is kept cheaply, where you only get it back by asking.

**The everyday analogy:** your desk drawer and the company's store in another building. The drawer is fast and small. The store holds years of boxes, but getting one needs a request form and a day's wait.

**A worked example: a request from an auditor.** In month 8, an auditor asks for every `AppRequests` row for one merchant's payouts from 200 days earlier.

- With 90 days interactive and one year in total, those rows are in long-term retention.
- Kiran runs a search job for that merchant and a two-day window.
- The matching rows go into a new results table on Analytics, and the auditor has them the same day.

Without long-term retention, the answer would be "deleted".

> **Boundary check:** long-term retention keeps rows, not the full picture. It cannot bring back a column you dropped, or rows that a transformation filtered out. Retention only keeps longer what you chose to store.

**Edge cases and exceptions:**

- **Making retention shorter deletes data.** Rows older than the new period are removed, maybe after a waiting period (check the current docs). Treat a shorter period as a deletion and review it as one.
- **Restores have limits** on size and time, and you pay while they are active (check the current docs). Delete a restore when the investigation ends.

### Sampling: in the SDK or in the Collector

Traces are the part of the Application Insights bill that changes the most, and **sampling** is the main way to control it. [Chapter 2](#sre-otel) explains how head and tail sampling work. Here is the view for cost and accuracy:

- **Head sampling in the SDK.** This is a fixed percentage, or a limit on traces per second, depending on the distro version (check the current docs). The choice is made when the trace starts, so a whole trace is kept or dropped together. It is cheap and simple. But it cannot know ahead which traces will turn out to have errors or be slow.
- **Tail sampling in the OpenTelemetry Collector.** The Collector holds spans until a trace is complete, and then decides. It keeps all errors, all slow traces and 5% of the rest. So it keeps the interesting traces and drops the boring ones.
  The price is Collector memory, plus a load-balancing level so that all spans of a trace reach the same Collector.
- **Ingestion sampling** on the Application Insights resource is an older, last choice, used when the SDK does not sample. Check the current docs to see if it applies to your data path.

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

Sampling affects every KQL query that counts things. Application Insights stores a sampling weight on each kept item in the **`ItemCount`** column. So `sum(ItemCount)` estimates the real count, while `count()` gives the sampled count.

This works when the sampler reports its rate in a way Azure Monitor understands. For tail sampling in the Collector, check the current docs on how the sample rate is sent. If it is not sent, request counts from `AppRequests` will be too low. For example, 10 kept requests at 1% stand for about 1,000. Without the rate, you count 10.

That is one more reason why [Chapter 5](#sre-burn-rate) calculates SLIs from unsampled **metrics**.

**In plain English:** sampling keeps some traces and drops the rest. It gives each kept trace a weight, so you can still estimate totals.

**The everyday analogy:** an exit poll after an election. You ask one voter in ten and multiply by ten. You get a good estimate for the big parties. Small parties with few votes may not appear in the sample at all. Tail sampling works differently. It's like a poll taker who waits until each voter leaves, and then asks every person who voted for a small party.

**A worked example: `ItemCount` with 10% head sampling.** `notification-worker` handles 1,000 requests a minute, and 3 of them fail (0.3%).

| | `count()` | `sum(ItemCount)` |
|---|---|---|
| All requests | about 100 | about 1,000 |
| Failed requests | usually 0, sometimes 1 | usually 0, sometimes 10 |

The total is fine. But the error estimate jumps between 0% and 1% from minute to minute. So internal services can use head sampling for finding problems. Checkout keeps every error with tail sampling and calculates its SLI from metrics.

> **Boundary check:** sampling cuts trace volume, not log volume. `AppTraces` from the log bridge is sampled only where log records are tied to sampled spans and your distro drops them (check the current behaviour). A sampling rate does not fix a flood of debug logs.

**Edge cases and exceptions:**

- **Mixed weights.** With tail sampling, kept errors have weight 1 and kept successes have weight 100 (at 1%). `sum(ItemCount)` still estimates totals correctly, but only if the weight reaches the table.
- **Missing evidence.** A merchant's one failed request may not be in the traces at all. Logs and metrics, not traces, answer "did this exact thing happen?".

### Commitment tiers

Analytics ingestion is billed in one of two ways:

- **pay-as-you-go** (per GB);
- **commitment tiers**: you promise a fixed amount per day and get a discount. You pay for that amount every day, even if you do not use it. For example, a quiet Sunday then costs as much as a busy Monday.

Volume above the tier is billed at the tier's effective rate. You can usually raise a tier at any time, but lower it only after a minimum commitment period. Check the current pricing page for tier sizes, discounts and the commitment period; this chapter does not quote them on purpose. Committing works like reservations; see [Commitment-based discounts](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans).

The SRE's rule: **clean up first, commit second.** Seema has a price offer on her desk, for a tier sized for month 3's inflated volume.

"It's a good discount," she says. "Why do we wait?"

"Because more than half of that volume is rubbish," Kiran says. "We'd promise to pay every day for debug logs that we're about to delete."

After the clean-up, daily volume settled at about 40% of the month-3 peak. The tier was then sized for that new level, with some extra.

**In plain English:** a commitment tier is a discount for promising to ingest at least a set amount every day. If you promise too much, you pay for nothing.

**The everyday analogy:** a mobile data package. A big monthly package is cheaper per gigabyte, until a month when you use only a small part of it. You still pay for all of it.

**A worked example: the tier Seema did not buy** (relative units, month 1 = 100 a day, an illustrative 20% discount).

- A tier sized for month 3's 310 a day would bill about 248 a day.
- After the clean-up, ingestion fell to 124. Pay-as-you-go would bill that at 124.

So the commitment would have cost twice as much as no commitment, every day, until it could be lowered.

> **Boundary check:** a tier gives a discount on Analytics ingestion. It does not make Basic or Auxiliary cheaper, and it does not reduce query charges. Size it on the Analytics volume after the clean-up, not on the total.

### Managed Grafana tiers

Azure Managed Grafana is the dashboard layer over both stores. Two facts matter for planning:

- **Standard** is the recommended tier, with instance sizes **X1** and **X2**. You can choose **Grafana 12** for new instances, and upgrade existing ones.
- **Essential** is **deprecated** (being removed). No new Essential workspaces can be created, and it is fully deprecated by **31 March 2027**. If you have one, plan the move to Standard now. Check the current docs for how to move and what differs.

`amg-pulsepay` runs on Standard X1 with Grafana 12. Its own cost is small next to the data stores. But **its queries are not free**.

Every panel refresh is a query on Log Analytics or the Azure Monitor workspace. A dashboard of 30 panels that refreshes every 10 seconds, left open on an office screen, sends a constant stream of queries. On Basic or Auxiliary tables, each one is billed.

**A worked example: the office screen in numbers.**

- 30 panels every 10 seconds is 3 queries a second.
- That is 259,200 queries a day, from one screen that nobody watches at 03:00.
- With a 5-minute refresh it is 8,640, a thirtieth of the load.

"Who looks at it at 03:00?" Vikram asks.

"The plant next to it," Seema says. "And the plant is happy with 5 minutes."

> **Boundary check:** Grafana's own price is the small part. Its queries hit the stores. So a dashboard's cost depends on which tables and plans its panels read, and how often. Review dashboards by refresh rate and data source, not by how many there are.

### Where the money actually goes

Follow one gigabyte through the picture. It can cost you money at every stop.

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

*Four things drive the bill: what reaches each table, which plan it is on, and how long it stays. For the cheaper plans and Prometheus, how often it is read also counts.*

> **Mini-challenge:** a team wants to move `AppDependencies` to Basic to save money. It is large, it feeds the application map, and one Grafana panel queries it every minute. What do you check, and what might you do instead?
>
> <details><summary>Answer</summary>
>
> Check every reader:
>
> - the application map and transaction views need it;
> - one dashboard asks it every minute (on Basic, each refresh costs a query charge);
> - any alert rule that reads it.
>
> Then look at volume instead of plan. Use tail sampling on critical paths. Sample Redis spans at 1% (as the table register does). Keep 30 days of interactive retention. That cuts the bill without making every read more expensive.
>
> </details>

## Boundaries, trade-offs and anti-patterns

Every way to save money has a place where it hurts. The last list holds the hard limits that you can't work around.

### When to use it

- **One production Log Analytics workspace** for application and platform data, unless residency, a separate SOC or a very different retention need forces a split.
- **The Azure Monitor workspace** for Prometheus metrics from AKS and anything that uses remote-write, with PromQL alerts and Grafana on top.
- **DCR transformations** on every high-volume stream, from the first day: drop noise, remove extra columns, hide personal data.
- **Basic** for large debugging data that you query a few times a week and never alert on. **Auxiliary / Lake** for very large audit and compliance data that nobody alerts on.
- **Tail sampling in the Collector** for critical paths where every error trace matters. Head sampling everywhere else.
- **Commitment tiers** once the volume is clean and steady, sized for the new level.

### When NOT to use it

- **Do not move a table to Auxiliary, or any cheaper plan, without checking what reads it.** Alerts on Auxiliary tables stop. Dashboards on Basic and Auxiliary tables cost money at every refresh.
- **Do not use a daily cap to save money in production.** When the cap is reached, collection stops until the next day. You become blind, usually during the incident that caused the jump. Use it only on non-production workspaces, and alert well before it is reached.
- **Do not keep 100% of traces "to be safe".** It makes `AppDependencies` and `AppRequests` much bigger and adds nothing for the 99% of healthy requests. Keep all errors and slow traces, and sample the rest.
- **Do not create a workspace for each team or each microservice.** Forty workspaces turn every cross-service investigation into a cross-workspace query. You have many more settings to keep the same, and commitment tiers are harder to use.
- **Do not put labels with many values into Prometheus.** Merchant, user, order or session IDs belong in traces and logs, not in metric labels.
- **Do not build show-off dashboards on expensive data.** A wall of panels that nobody reads, refreshing every ten seconds, is cost with no benefit.
- **Do not buy a commitment tier before the clean-up.** You would promise to pay for waste.

Anjali doesn't like the third point. "And if I need exactly the trace that we dropped?"

"Errors and slow ones are always kept," Kiran says. "What you lose is one more checkout where everything went well."

### Hard boundaries and costs

- **Moving a table to Auxiliary / Lake stops its alerts.** This is the most important limit of the chapter.
- **One plan change per table per week.** A wrong change cannot be undone for seven days.
- **Basic tables: 30 days of interactive retention, billed per query.** KQL support is reduced on Basic and Auxiliary tables. Check the current docs for which operators work.
- **Not every built-in table supports every plan.** All DCR-based custom tables support all plans. Check the docs for built-in tables.
- **DCR transformations use only part of KQL** and run on one record at a time. Dropped data cannot be recovered. Multi-stage transformations are in preview.
- **You cannot query long-term retention directly.** Search jobs and restores take time and cost money. Check the current docs for limits.
- **Prometheus data is billed on samples taken in and queried**, with 18-month retention. Cardinality, not bytes, drives the cost.
- **Sampling changes counts.** Use `sum(ItemCount)` in KQL, and calculate SLIs from metrics when the Collector does the sampling.
- **Query charges come from everywhere.** Grafana panels, workbooks, alert rules and one-off queries on Basic or Auxiliary tables all count.
- **Grafana Essential is deprecated** and fully retired by 31 March 2027.

> **Mini-challenge:** after the month-4 bill, someone in finance wants a daily cap on `law-pulsepay-prod` "so this can never happen again". What do you say?
>
> <details><summary>Answer</summary>
>
> No, not for production. A cap stops collection when it is reached. The day you most likely reach it is the day something is failing badly. That is the day you most need logs (the first war story below).
>
> Offer these guardrails instead:
>
> - transformations at the source;
> - a ticket when daily ingestion is unusual;
> - a budget with alerts on the forecast.
>
> Keep the cap on `law-pulsepay-nonprod`, with an alert at 80%.
>
> </details>

## Templates, formulas and queries

These are tools you can copy: a table register, cost formulas, a way to investigate cost and a checklist. A **guardrail** is a check that stops a harmful change.

### The table register

The first fix from the review: every table in `law-pulsepay-prod` gets one row. No row, no table. The register (list) is kept in the observability repository next to the DCR and Bicep files. A pipeline checks the "Read by" column (see the guardrails below).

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

**In plain English:** one row per table. It says who owns it, why it exists, what reads it and how it is kept cheap. Manoj did not have this document on that Friday.

"What do I write if nobody reads my table?" an engineer asks.

"Write *none*," Kiran says. "That's the most useful word in the whole register. It shows us where we can save."

> **Boundary check:** the register is only as honest as its "Read by" column. Alert rules can be found automatically through Resource Graph. Workbooks, Grafana panels and a saved query on someone's laptop cannot. So the pipeline check finds alerts, and owners must still list the rest.

### The cost formulas

All values are illustrative. Put in prices from the current pricing page.

> **Monthly Analytics cost** ≈ daily GB × 30 × ingestion price (pay-as-you-go or the commitment tier's effective rate) + extra interactive retention + long-term retention
>
> **Monthly Basic or Auxiliary cost** ≈ daily GB × 30 × that plan's ingestion price + GB scanned by queries × query price + retention
>
> **Break-even for a cheaper plan**: compare two costs. A table is cheaper on Basic only while (GB scanned by queries per month × query price) is less than (monthly GB ingested × the difference in ingestion price)

A worked example with relative prices. Say Analytics ingestion costs 1 unit per GB and Basic ingestion 0.2 units per GB. A Basic query costs *q* units per GB scanned. After the clean-up, `ContainerLogV2` ingests 300 GB a month. So in ingestion Basic saves each month:

- 300 × 0.8 = **240 units**.

- Engineers scan the last day (about 10 GB) twenty times a month: 200 GB scanned. Basic is cheaper unless *q* is above 1.2 units per GB, which it will not be.
- A Grafana panel scans the last hour (about 0.4 GB) every 30 seconds. That is 2,880 refreshes a day, about 34,500 GB scanned a month. Now Basic is cheaper only if *q* is below 0.007 units per GB, which it almost certainly is not.

**The plan decision depends on how the table is read, not only on how big it is.**

> **Boundary check:** use these formulas to compare choices, not to predict the bill. They ignore data-processing charges for heavy transformations, the effects of commitment tiers, and the time engineers lose with slower or limited queries on cheaper plans.

> **Mini-challenge:** the dependency table of a service that is not critical ingests 150 GB a month. Use the same relative prices (Analytics 1, Basic 0.2 per GB) and a Basic query price of 0.5 units per GB scanned. Is Basic cheaper if engineers scan about 100 GB a month? And if a dashboard also scans 0.2 GB every 5 minutes?
>
> <details><summary>Answer</summary>
>
> The ingestion saving is 150 × 0.8 = **120 units**.
>
> - Engineers only: 100 × 0.5 = 50 units of query charges, so Basic saves about 70.
> - With the dashboard: 288 refreshes a day × 0.2 GB × 30 days is about 1,730 GB a month. That is about 865 units of query charges, plus the 50.
>
> Now Basic costs far more than it saves. Keep the table on Analytics, or point the dashboard at a metric.
>
> </details>

### The cost-investigation workflow

When the bill jumps, Seema and the on-duty SRE follow the same six steps. Each step has a query.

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

*Find the table, the time, the sender and the content. Decide by who reads it. Then make the fix permanent.*

**Step 1. Which tables grew?** The `Usage` table records billed volume per table, in megabytes, in records for each hour.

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

**Step 2. When did it start?** A daily trend makes the jump easy to see, and `series_decompose_anomalies` (a function that finds unusual points) marks it automatically.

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

The values follow the documented order: series, threshold 1.5, seasonality 7 (one week of daily points), trend `'linefit'`. The function returns a flag (+1, −1 or 0), a score and a normal level (baseline).

**Step 3. Who sends it?** Every record has `_BilledSize` (bytes) and `_IsBillable`. Group by whatever shows the sender in that table. In `ContainerLogV2`, for example, that's the namespace and the container.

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

**Step 4. What is in it?** Find the repeated messages. If you replace the digits, lines that differ only in IDs and times group together.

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

**Step 5. Is anyone reading it?** Before you change a plan, find every alert rule that reads the table. Azure Resource Graph lists scheduled query rules and their queries:

```kusto
// Azure Resource Graph: log search alert rules that read a given table
resources
| where type =~ "microsoft.insights/scheduledqueryrules"
| mv-expand c = properties.criteria.allOf
| where tostring(c.query) has "PayoutAudit_CL"
| project name, resourceGroup, enabled = properties.enabled,
          severity = properties.severity
```

Check workbooks and Grafana dashboards too; the answers are kept in the table register's "Read by" column. The workspace's own query audit (if you turn it on) also shows one-off readers. Check the current docs for the `LAQueryLogs` table.

**Step 6. Check the result.** Run step 1 again the next day. A fix that does not show in `Usage` did not happen.

"Debug is off in our service," a fraud-team engineer says.

Seema has just run step 1. "Then why is the table as big as yesterday?"

The change was approved, but nobody had released it yet.

> **Boundary check:** `Usage` shows billed volume per table per hour. It does not say who reads a table or what a query cost. Step 5 and the query audit cover readers. For query charges on Basic and Auxiliary tables, use the cost views in Cost Management. Also check the current docs for how scanned data is reported.

> **Try this yourself:** run the step 1 and step 3 queries on your own workspace. Most teams find that two or three tables make most of the bill. Often one of them is a debug or very detailed log that nobody remembers turning on.

### The guardrail checklist

PulsePay adds these guardrails in month 4. Each one prevents one failure from the story. For example, an expiry date on debug logging turns "for a day" into one day.

| Guardrail | Prevents | How it's enforced |
|---|---|---|
| Table register with owner, purpose and readers | Nobody knowing what a table is for | Pipeline fails if a table in the workspace has no register row |
| Pre-change check before any plan change | Silencing an alert by moving its table | Script queries Resource Graph for rules reading the table; change blocked if any exist on Auxiliary |
| Activity log alert on table writes | Unreviewed plan or retention changes | Alert on `Microsoft.OperationalInsights/workspaces/tables/write` to the platform channel and a ticket |
| Daily ingestion anomaly alert | A month of surprise | Log search alert on the step 2 query, routed to Seema and the platform backlog |
| Azure budget on the observability resource group | Cost drift | Budget with forecast alerts at 80% and 100% |
| DCR transformations reviewed like code | Dropping alert inputs by accident | DCRs in Bicep; pull request needs approval from the owners in the register |
| Debug logging with an expiry | "For a day" meaning forever | Log level set by a feature flag with an expiry date; reverts automatically |
| One log path per service | Duplicate ingestion | Services with the OTel log bridge set stdout to warnings only; Container insights excludes their namespaces from `ContainerLogV2` |
| Diagnostic settings by policy, not by hand | "All categories" left on | Azure Policy deploys only the agreed categories per resource type |
| Daily cap on non-production only | Runaway test volume | Cap on `law-pulsepay-nonprod`, alert at 80% of the cap |
| Grafana refresh limits | Query costs from always-open dashboards | Dashboards default to 1 to 5 minute refresh; no panels over Basic or Auxiliary tables without approval |
| Commitment tier review each quarter | Paying for an outdated commitment | FinOps review compares tier to the 30-day average |

> **Boundary check:** every guardrail here detects or blocks something, and each has a blind spot. The pre-change check finds alert rules that name the table directly. It misses a rule that reads it through a saved function or a cross-workspace query. Search the function bodies too, and keep the Activity log alert as a safety net behind the check.

## Azure and code implementation

Now the design becomes something that a pipeline can release. **Bicep** is a language for describing Azure resources in files.

> [!CAUTION]
> Resource property names and API versions change often. Check the current docs before you copy them.

Everything below is stored in PulsePay's `observability` repository and released by the same pipeline as the services. The code shows the **shape only**.

### 1. Bicep: the workspace, its tables and their plans

Table plans and retention are settings of the **table**, not of the workspace. If you write them in Bicep, a plan change is a pull request, reviewed against the table register, and not a click.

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

Two warnings. A plan can change only once a week. So a Bicep release that changes a plan back and forth (for example, between two branches) fails the second time.

Keep one source of truth. Also, a plan change in Bicep is still a plan change: the pre-change check in step 5 runs in the pipeline before release.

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

This alert reads the small table, which now has its own name:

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

The query looks at submissions from six to two hours ago, and at replies from the whole last six hours. So a payout that was acknowledged at any time after it was sent counts as answered. A rejected batch also counts as answered, because `BankRejected` is a different problem with its own alert.

> **Mini-challenge:** find the bugs. A teammate "simplifies" the alert to: `PayoutBankEvents_CL | where EventType == "BankSubmitted" and TimeGenerated < ago(2h) | join kind=leftanti (PayoutBankEvents_CL | where EventType == "BankAcknowledged") on PayoutId`. What goes wrong?
>
> <details><summary>Answer</summary>
>
> There are two problems.
>
> - There is no lower time limit. So every run scans the whole interactive retention of the table. Any old payout with no acknowledgement (for example, one the bank rejected) stays "unacknowledged" for ever. The alert fires on every run and soon gets muted.
> - `BankRejected` does not count as an answer. So rejected payouts, which are already handled elsewhere, page the payments team a second time.
>
> Limit the time on both sides, as the original does, and treat a rejection as an answer.
>
> </details>

### 3. Transformations for built-in tables

For data that comes through Container insights, put the transformation in the Container insights DCR. For data that arrives without its own DCR, such as some diagnostic settings data, put it in the **workspace transformation DCR**. Check the current docs for which tables each one supports.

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

The month-4 clean-up applied transformations in this order, and measured with the `Usage` queries after each step:

1. **Debug logs off at the source** (a feature flag with an end date). Then debug and trace lines are also dropped in the Container insights DCR, as a safety net.
2. **One log path per service.** Services with the OpenTelemetry log bridge send logs only to `AppTraces`. Their namespaces are left out of `ContainerLogV2` collection.
3. **Health probes** are filtered in the SDK (below), so they never become `AppRequests` rows.
4. **Diagnostic categories** are cut by Azure Policy to the ones in the table register. The workspace transformation is the backup.

### 4. Sampling and filtering in code and in the Collector

Filtering health probes in .NET is one line in the ASP.NET Core instrumentation options. It works with both distros, because it configures the OpenTelemetry instrumentation underneath.

```csharp
// Program.cs: never record probe requests as spans
builder.Services.Configure<AspNetCoreTraceInstrumentationOptions>(o =>
{
    o.Filter = ctx => !(ctx.Request.Path.StartsWithSegments("/health")
                     || ctx.Request.Path.StartsWithSegments("/ready")
                     || ctx.Request.Path.StartsWithSegments("/live"));
});
```

Head sampling in the distros is set with environment variables. The sampler names below are from the Azure Monitor distro. Check the current docs for the Microsoft OpenTelemetry Distro and your version.

```bash
# Internal services: fixed 10% head sampling (shape only - check the current docs)
OTEL_TRACES_SAMPLER=microsoft.fixed_percentage
OTEL_TRACES_SAMPLER_ARG=0.1

# Or cap at a number of traces per second, if your distro version supports it
# OTEL_TRACES_SAMPLER=microsoft.rate_limited
# OTEL_TRACES_SAMPLER_ARG=20
```

For `checkout-api` and `payments-svc`, the SDK sends everything to a two-level Collector, and the second level does tail sampling. The first level routes by trace ID, so every span of a trace reaches the same tail-sampling instance. [Chapter 2](#sre-otel) explains the Collector layout. This is the part that matters for cost.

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

The exporter could also be OTLP to Azure Monitor's direct OTLP endpoint; check the current docs for the endpoint and sign-in details. In both cases, watch the Collector's own memory. `num_traces` × average spans per trace × span size must fit in the pod's memory limit, with room to spare.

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

This is the pre-change check that would have saved month 4. It runs in the pipeline each time a table's `plan` changes in Bicep, and anyone can run it by hand. It needs the `resource-graph` CLI extension.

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

An Activity log alert catches any change to a table, from Bicep, the CLI or the portal. Shape only.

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

The **daily ingestion anomaly** alert is a log search alert. It runs the step 2 query from the cost-investigation steps once a day and fires if any table is marked. It makes a ticket for Seema and the platform team, not a page: a cost jump is urgent the next morning, not at 3 AM.

Also add an **Azure budget** on the observability resource group, with forecast alerts, so the finance view and the data view agree. The general practice for budgets and anomalies is in [Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts).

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

The Grafana instance's managed identity (a sign-in without a password) then needs read roles on the data it queries. It needs a monitoring reader role on the subscriptions or resource groups, for Log Analytics and Azure Monitor metrics.

It also needs a data reader role on `amw-pulsepay`, for PromQL. Give these in the same Bicep, with the smallest scope that works. The X1 or X2 instance size is chosen separately from the tier; check the current docs for how to set it.

### 8. The results: month 3 to month 5

Kiran and Seema show the before and after at the month-5 operations review. All numbers are illustrative and compared with month 1.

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

Coverage went up while cost went down by about two thirds.

Vikram looks for the catch. "And what can't we see any more?"

"Nothing that anybody ever opened," Seema says.

### Production checklist

"Fifteen lines and more," Manoj says. "Which one do I do first?"

"The table register," Kiran says. "Nearly every other line asks it a question."

- [ ] One production Log Analytics workspace (plus non-prod and security), decided in an ADR with the reasons for any split.
- [ ] All Application Insights resources are workspace-based and linked to the production workspace.
- [ ] Prometheus metrics go to the Azure Monitor workspace. No labels with very many values. Unused metrics are dropped when collected.
- [ ] Every table has a row in the table register: owner, purpose, readers, plan, retention, volume control.
- [ ] Tables read by alert rules are on the Analytics plan. Nothing that needs alerts is on Auxiliary.
- [ ] Plan changes go through Bicep and the pre-change check. An Activity log alert catches any table write.
- [ ] DCR transformations drop debug lines, probe noise, unused columns and personal data before storage. DCRs are reviewed like code.
- [ ] One log path per service: the OpenTelemetry log bridge or stdout collection, not both.
- [ ] Diagnostic settings deploy only agreed categories through Azure Policy.
- [ ] Sampling: tail sampling on critical paths, head sampling elsewhere. KQL counts use `sum(ItemCount)`. SLIs come from metrics.
- [ ] Interactive retention matches investigation needs. Long-term retention matches audit needs. No long-term debug logs.
- [ ] Daily ingestion anomaly alert and an Azure budget on the observability resource group.
- [ ] A daily cap only on non-production, with an alert before it is reached.
- [ ] The commitment tier fits the cleaned-up level and is reviewed every quarter.
- [ ] Managed Grafana on the Standard tier. Any Essential instance has a date to move before 31 March 2027.
- [ ] Dashboards refresh at sensible times and do not query Basic or Auxiliary tables on a timer.

## War stories

Three teams, and each of them had a good reason. Read each lesson before you set limits or move tables.

> **War story:** *Blind at the worst moment.* A company set a daily cap on its production workspace to keep the bill predictable. One afternoon a dependency failed, and every service logged a full error trace for every request. Ingestion shot up, the cap was reached at 14:10, and collection stopped until the next day. The on-call team handled the rest of the incident with no new logs or traces, on the one day they needed them most. **Lesson:** a daily cap in production exchanges a cost surprise for losing your sight. Control cost with transformations and anomaly alerts, and keep caps for non-production.

> **War story:** *The transformation that ate the errors.* A team added a DCR transformation to drop noisy retry warnings: `where not(Message has "timeout")`. It worked, and ingestion fell. Three weeks later, a service further along failed and produced thousands of real timeout errors. The alert on timeout errors never fired, because the transformation had silently dropped all of them before storage. **Lesson:** before you release a transformation, run every alert query that reads the table on a sample with the transformation applied. Filter by severity and source, not by words that also appear in real failures.

> **War story:** *The dashboard on the office screen.* To save money, a team moved a busy log table to a cheaper plan that bills for queries. Nobody remembered the operations dashboard on the office screen, whose panels queried that table every ten seconds, day and night. The next month, the query charges were bigger than the ingestion saving. **Lesson:** a cheaper ingestion plan is a bet that the table is rarely read. Check every reader, including the ones on the wall.

## Interview corner

"I'd move the biggest tables to the cheapest plan," a candidate says to Q1, very quickly.

"And who reads them?" the interviewer asks. Then it's quiet.

Say your own answer aloud before you read the model answer.

**Q1. The Log Analytics bill has tripled. Walk me through the investigation.**

Start with the `Usage` table: billed volume per `DataType` for the last 30 days against the 30 days before. This finds the two or three tables that grew.

Then look at a daily trend (`series_decompose_anomalies` can help) to find when it started, and match that to a change.

Then group `_BilledSize` by the sender in each table (`AppRoleName`, `PodNamespace`, `ResourceProvider` and `Category`) and by severity. Last, find the most expensive message patterns.

Usual causes are debug logging left on, two log paths, health probes, very detailed diagnostic categories and unsampled traces. Fix at the source or in a DCR transformation. Then add a guardrail (an end date on debug logging, an ingestion anomaly alert) and check `Usage` the next day.

**Q2. How do you choose between the Analytics, Basic and Auxiliary plans?**

By how the table is read, not only by its size.

- **Analytics** for anything with alerts, on dashboards or queried often.
- **Basic** for large debugging data that is read sometimes. Remember it has 30 days of interactive retention and charges per query.
- **Auxiliary / Lake** for very large audit data that almost nobody reads.

The traps: moving a table to Auxiliary stops its alerts, and a plan can change only once a week. Also, a dashboard on a table billed per query can cost more than the ingestion saving.

If part of a table must still allow alerts, split the stream in the DCR into a small Analytics table and a large cheap one.

**Q3. Where should you cut telemetry volume: SDK, Collector, DCR or table plan?**

As early as possible, but no earlier than you can make a good decision.

- **SDK:** log levels, probe filtering and head sampling are cheapest, because the data never leaves the process.
- **Collector:** tail sampling, because only there do you see whole traces.
- **DCR:** drop and shorten rows and columns, and hide personal data, for sources you do not control.
- **Table plans and retention** come last. They do not reduce what you store, only what it costs to keep and read.

**Q4. What changes about your KQL when sampling is on?**

Counts. Each kept item has a weight in `ItemCount`. So request totals and error counts must use `sum(ItemCount)` and not `count()`.

Percentages that use both sides of the same sampled data are usually fine, but rare events can disappear completely. With Collector tail sampling, check that the sample rate reaches Azure Monitor in a form it understands.

If not, counts are too low. That is why I calculate SLIs and burn-rate alerts from unsampled metrics, and use traces to find problems.

**Q5. One Log Analytics workspace or many?**

As few as possible.

- Split for data residency, or for a security team that needs separate access and retention. Also split for a really different cost profile, such as non-production with a daily cap.
- Do not split for access control: resource-context access and table-level RBAC handle that.
- Do not split per team: cross-service investigations become cross-workspace queries, and commitment tiers are harder to use.

## Check your understanding

1. Where is Application Insights data really stored, and what does that mean for its cost?

<details><summary>Answer</summary>

In `App*` tables in the linked Log Analytics workspace. Its cost is the cost of those tables, controlled by the same plans, retention and transformations.

</details>

2. What happens to a log search alert when its table moves to Auxiliary, and how long can you be stuck?

<details><summary>Answer</summary>

It stops working, because Auxiliary tables do not support alerts. A table's plan can change only once a week. So you can be stuck for up to seven days, unless you split the stream in the DCR into a small Analytics table.

</details>

3. Why is a cheaper plan sometimes more expensive?

<details><summary>Answer</summary>

Basic and Auxiliary charge for each query by the data scanned. A dashboard or a frequent query can cost more in query charges than the plan saves on ingestion.

</details>

4. What drives cost in the Azure Monitor workspace, and what is the usual mistake?

<details><summary>Answer</summary>

Samples taken in and queried. They grow with cardinality and with how often you collect. The usual mistake is a label with very many values, such as a merchant or user ID.

</details>

5. Your bill jumped. Which table and column do you start with?

<details><summary>Answer</summary>

The `Usage` table, grouped by `DataType`, to find which tables grew. Then `_BilledSize` inside those tables, to find the sender and content.

</details>

6. Where should you cut volume first: the SDK, the Collector, a DCR or the table plan?

<details><summary>Answer</summary>

Act as early as you can make a good decision. Set log levels, probe filters and head sampling in the SDK. Do tail sampling in the Collector. Drop, shorten and hide data in the DCR.
Plans and retention come last. They change what stored data costs, not how much you store.

</details>

## Key takeaways

1. **Azure Monitor is several stores behind one portal:** Log Analytics workspaces for logs and Application Insights, the Azure Monitor workspace for Prometheus, Grafana on top, DCRs in front.
2. **Application Insights cost is Log Analytics cost.** Workspace-based is the only model, and the same plans, retention and transformations apply.
3. **Cut data before you store it:** log levels and probe filters in the SDK, tail sampling in the Collector, transformations in DCRs.
4. **Choose plans by how tables are read.** Analytics for anything with alerts. Basic for occasional debugging (30 days, billed per query). Auxiliary / Lake for audit. **Moving a table to Auxiliary stops its alerts**, and you can change plan only once a week.
5. **Investigate with `Usage` and `_BilledSize`**, then make every fix permanent with a guardrail.
6. **Watch the things that watch:** a table register, a pre-change check, an Activity log alert on table writes, a daily ingestion anomaly alert and a budget.
7. **Clean up first, commit second.** Move any Essential Grafana instance to Standard before 31 March 2027.

## Next steps

- [Chapter 5 · Multi-window, multi-burn-rate alerting](#sre-burn-rate)
- [Chapter 7 · KQL for production forensics](#sre-kql)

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
