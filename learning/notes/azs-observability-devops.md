---
title: Chapter 7 · Observability, DevOps and developer platform services
track: Azure Services Field Guide
date: 2026-12-02
summary: How HorizonCloud chooses and configures Azure Monitor, Log Analytics, Application Insights, Managed Grafana, managed Prometheus, Chaos Studio, App Configuration, Azure DevOps and GitHub Actions, with production checklists, reference architectures and Bicep for each.
---

## In short

Every service you have met so far in this track does work. The services in this chapter **watch the work, change the work safely and ship the work**. They fall into three groups:

- **Telemetry services.** **Azure Monitor** is the umbrella, and **Log Analytics** is its log store. **Application Insights** gives you application traces, requests and dependencies on top of a Log Analytics workspace. **Azure Monitor managed service for Prometheus** stores metrics, and **Azure Managed Grafana** draws dashboards over all of them.
- **Resilience and configuration services.** **Azure Chaos Studio** breaks things on purpose, under control. **Azure App Configuration** holds settings and feature flags, and points at Key Vault for secrets.
- **Delivery platform services.** **Azure DevOps** and **GitHub Actions** build, test and deploy. In 2026 the right way to connect either one to Azure is **workload identity federation (OIDC)**, with **environments and approvals** in front of production.

The facts that changed recently, and that interviewers now expect you to know:

1. Log Analytics tables have **three plans**: Analytics, Basic and **Auxiliary / Lake** (the portal's new label for Auxiliary). **Data Collection Rules (DCRs)** decide what is collected and can transform it before you pay to store it.
2. Application Insights is **workspace-based only**. Classic resources retired on 2024-02-29. For new .NET, Node.js and Python apps Microsoft now points to the **Microsoft OpenTelemetry Distro**. Java stays on the **Azure Monitor OpenTelemetry Distro**.
3. Azure Managed Grafana's **Essential** tier is **deprecated**: you can't create new Essential workspaces, and it is fully deprecated by 2027-03-31. Use **Standard**.
4. Chaos Studio is **not** retiring. Its newer **workspaces and scenarios** model, previewed in July 2026, is now generally available (Learn, November 2026), and classic experiments get critical fixes only.
5. App Configuration has four tiers. **Private Link, customer-managed keys, soft delete and geo-replication** exist only on **Standard and Premium**.

> **Aha!** Observability services are the only ones whose bill grows when things go *wrong*. An incident doubles your log volume at the exact moment nobody is watching the cost. That is why this chapter treats **cost controls as part of the production configuration**, not as a FinOps afterthought.

## The business problem

Thursday, 21:40, in the Manchester office. The load-test graph on the big screen shows checkout at 6.1 seconds and still climbing. Kaustubh has eleven people on a call. "Which service is slow?" he asks. Four people answer, and they name four different services. Nobody is wrong, exactly: each of them is reading a different log in a different portal blade, and none of the logs mention the others.

It is month 9 at HorizonCloud. Horizon Shop takes real money in the UK and the EU, Horizon Learn streams video courses, and Horizon Insights has just shipped its first AI assistant. Three things happen in one fortnight.

**The Black Friday rehearsal.** Kaustubh Dhavale, the CTO, runs a load test on Horizon Shop. Checkout latency climbs from about 400 ms to 6 seconds, and nobody can say why. The API on Azure Container Apps logs plenty, but the logs carry no trace IDs. The payment call, the stock call and the Service Bus hop each tell their own story, and nobody can join them up. After four hours the team finds the cause by guessing: a connection pool limit in the stock service.

**The log bill.** Two weeks later Jeevan Pawaskar, the FinOps analyst, flags the monitoring line on the invoice. The illustrative monthly log bill has gone from about £900 to about £7,400. The cause is kind, well-meant work. In month 3 Mangesh Ingle turned on **every diagnostic setting on every resource**, sent them all to one workspace on the Analytics plan, and enabled verbose container logs "so we never miss anything". There were no standards yet. Mangesh did exactly what the portal suggested, and the platform let him.

**The Friday release.** On the Friday before Black Friday, a release changes the Horizon Shop basket service. A bug in the new discount code breaks checkout for 7% of users. Rolling back takes 40 minutes, because the only way to turn the code off is to redeploy. The pipeline that does the redeploy authenticates with a **service principal secret**, stored in three places. One copy had expired, so the first rollback attempt failed.

Pushpa Hardikar, the CEO, asks you one question: "Can we see what's happening, change it safely and ship it safely, before the real Black Friday?" Rasika Patwardhan, the cloud platform lead, gives you a fortnight and one rule: **every service in this chapter goes in through the landing zone standards, with private networking, managed identity and a cost guard**.

This is the target you agree on:

```mermaid
flowchart LR
  subgraph apps["Horizon workloads"]
    ACA["Azure Container Apps"]
    APPS["App Service"]
    VMSS["Virtual Machine Scale Sets<br/>transcode farm"]
  end
  subgraph telemetry["Telemetry plane"]
    AI["Application Insights"]
    LAW["Log Analytics"]
    PROM["Azure Monitor workspace<br/>managed Prometheus, ready for AKS in year two"]
    GRAF["Azure Managed Grafana"]
    MON["Azure Monitor<br/>alerts and action groups"]
  end
  subgraph change["Change plane"]
    APPC["Azure App Configuration"]
    KV["Key Vault"]
    CHAOS["Azure Chaos Studio"]
  end
  GH["GitHub Actions<br/>OIDC, environments"]
  ACA -->|"OpenTelemetry"| AI
  APPS -->|"OpenTelemetry"| AI
  VMSS -->|"logs via DCR"| LAW
  AI --> LAW
  LAW --> GRAF
  PROM --> GRAF
  LAW --> MON
  ACA -->|"settings and flags"| APPC
  APPC -->|"Key Vault reference"| KV
  CHAOS -->|"controlled faults"| VMSS
  GH -->|"deploy"| ACA
```

*HorizonCloud runs no AKS in year one (see [Chapter 1](#azs-compute)). The workloads are Container Apps, App Service and the transcoding scale set. Managed Prometheus is set up now as the standard for the first AKS cluster in year two, so that cluster reports on day one.*

> **Watch out!** The words are confusing. A **Log Analytics workspace** stores logs and is queried in KQL. An **Azure Monitor workspace** stores Prometheus metrics and is queried in PromQL. They are different resources with different networking and different bills. Say which one you mean in every design review.

## Telemetry services

### Azure Monitor and Log Analytics

#### What it is and the problem it solves

**In plain English:** Azure Monitor is where Azure's health signals go, and Log Analytics is the searchable log database inside it. You choose what to send, how long to keep it and how often you'll read it. Those three choices set both your visibility and your bill.

**Azure Monitor** is not one product. It is the family name for everything Azure uses to collect, store, analyse and act on telemetry: platform metrics, activity logs, resource logs, alerts, action groups, workbooks and the agents and pipelines that feed them. **Log Analytics** is the part most teams touch every day. A **Log Analytics workspace** is a log database. Every table in it is queried with **KQL**, the Kusto Query Language.

**The everyday analogy:** think of Azure Monitor as a city's water system. Platform metrics are the meters already fitted to every house: free, automatic and kept for a while. Logs are the water you choose to pipe somewhere, and you pay for every litre that arrives. A **Data Collection Rule (DCR)** is the valve and filter on each pipe: it decides which water flows, cleans it on the way and sends it to the right tank. The **table plan** is the tank you pick: a tap in the kitchen (Analytics), a tank in the garden (Basic) or a reservoir out of town (Auxiliary / Lake).

Where the analogy breaks: water you don't use can go back down the drain for free. Log data on the Analytics plan is billed the moment it lands, so the cheapest litre is the one the DCR stops at the valve.

The problem it solves is simple to state. Without a central place to land logs and metrics, every incident becomes a hunt across portals, and nothing can alert on the combination of signals. The problem it *creates* is cost. HorizonCloud's £7,400 bill is the classic first-year failure.

Three ideas carry most of the weight:

- **Table plans.** Every table has a plan. **Analytics** is the default for all tables and supports full KQL, alerts and dashboards. **Basic** keeps 30 days of interactive retention and charges you when you query. **Auxiliary / Lake**, the portal's newer name for the Auxiliary plan, is for high-volume data you rarely query. Moving a table to Auxiliary / Lake **stops its alerts**. You can switch a table's plan **once per table per week**, and the REST value is still `Auxiliary`.
- **Data Collection Rules.** A DCR is an ETL-style definition: which data to collect, what schema it has, and a **KQL transformation** that runs **before storage**. There are standard DCRs, used by the Azure Monitor Agent, the Logs Ingestion API and others, and one **workspace transformation DCR** per workspace for sources that can't use a standard DCR. Multi-stage transformations are in preview. Every DCR-based custom table supports every plan.
- **Ingestion paths.** Resource logs come through **diagnostic settings**. VM and Arc server logs come through the **Azure Monitor Agent** plus a DCR. Your own logs can come through the **Logs Ingestion API**. Direct **OTLP ingestion** into Azure Monitor is now GA, announced around May 2026; check the current docs for the exact date and regions.

#### When to use it and when not

Use Log Analytics when:

- you need to **join** signals, such as a failed request with the pod log and the Key Vault audit entry from the same minute;
- you need **log-based alerts**, workbooks or Microsoft Sentinel on top;
- you need an **audit trail** with retention you control, for example activity logs kept for a year for an auditor.

Don't use it, or don't use the Analytics plan, when:

- the data is **high-volume and rarely read**, such as verbose debug logs, firewall flow logs or raw CDN access logs. Put those on Basic or Auxiliary / Lake, or filter them out in the DCR so they never arrive.
- the data is **metrics**. Platform metrics are already collected without a workspace. Prometheus metrics belong in an Azure Monitor workspace, not in a Log Analytics table.
- you need **long-term analytics** over years of business events. That is a data platform job, covered in [Chapter 8](#azs-ai-data) with Fabric and Databricks.

How it compares with its siblings:

| Need | Use | Why not Log Analytics |
|---|---|---|
| Time series for Kubernetes and apps | Azure Monitor managed service for Prometheus | Cheaper per sample, PromQL, 18-month retention |
| Dashboards across sources | Azure Managed Grafana | Workbooks are fine for Azure-native views; Grafana for mixed sources and SRE teams |
| Security analytics | Microsoft Sentinel on the workspace | Sentinel *uses* Log Analytics; it is not an alternative |
| Event streaming to other tools | Event Hubs via diagnostic settings | Log Analytics is a destination, not a broker |

One newer neighbour is worth knowing by name. The **Azure SRE Agent** went GA in March 2026. It is an AI operations agent that investigates alerts and resources for you, reading the same Azure Monitor and Log Analytics data your engineers query. It is billed in **Azure Agent Units**, and a 30-day trial was added in August 2026. Some Learn FAQ pages still call it preview; that text is stale. It doesn't replace a sound workspace design. An agent querying badly planned tables is still querying badly planned tables.

> **Interview tip:** When someone says "we'll send everything to Log Analytics", ask two questions: "Which plan is each table on?" and "Where is the DCR transformation that drops what we don't need?" Those two answers predict the bill better than any calculator.

> **Boundary check:** Log Analytics is an operational query engine, not an archive or a data warehouse. A daily cap protects the budget by going blind: once it's hit, billable ingestion stops until the reset. A DCR shapes data on the way in; it can't fix what has already landed and been billed.

**Edge cases and exceptions:**

- **Logs arrive minutes later, not instantly.** Ingestion takes time, so a log alert is never your fastest signal. Page on metrics for anything that must wake someone within a minute or two; check the current docs for typical ingestion latency.
- **The plan switch you can't undo this week.** Move a table to Basic on Monday, find on Tuesday that an alert depended on it, and you wait for the weekly window. Before any switch, search your alert rules for the table name.
- **Two paths, one log.** A VM still running a diagnostic setting *and* the Azure Monitor Agent with a DCR sends the same lines twice, and you pay twice. Give each source exactly one path.
- **Developers who can't see their own logs.** Resource-context access lets a team read the logs of the Container App they own without workspace rights, but only if the workspace's access control mode allows resource permissions. Set the mode deliberately.

#### Production configuration checklist

| Area | HorizonCloud standard |
|---|---|
| Workspace design | One central workspace per region and environment, for example `log-horizon-prod-uks` and `log-horizon-prod-weu`. A separate workspace only for a hard boundary: data residency, a different retention law, or a team that must not see the data. The security workspace `log-horizon-sec-prod-uks` ([Chapter 6](#azs-security)) is that last case. |
| Tier / pricing | Pay-as-you-go to start. Consider a **commitment tier** once daily Analytics ingestion is steady; check the current pricing page for tier sizes. Dev/test workspaces get a **daily cap**; production gets an alert on ingestion instead of a cap, so you never go blind mid-incident. |
| Table plans | Analytics for anything you alert on or query in an incident. Basic for verbose app and container logs you search occasionally. Auxiliary / Lake for audit-style, high-volume data kept for compliance. Review plans quarterly; remember the once-a-week switch limit. |
| DCRs | Every Azure Monitor Agent source and custom table uses a DCR with a `transformKql` that drops noise (health checks, debug levels) and masks personal data. Use the workspace transformation DCR for diagnostic-settings tables that support it. |
| Diagnostic settings | Applied by **Azure Policy** (DeployIfNotExists), never by hand. Use **resource-specific** destination tables rather than the legacy shared `AzureDiagnostics` table where the service supports it. Pick categories per service; "all logs" is not a default. |
| Networking | An **Azure Monitor Private Link Scope (AMPLS)** with a Private Endpoint in the hub. Set the workspace's public network access for ingestion and query to disabled once every source goes through the private path. Watch the private DNS zones: AMPLS changes DNS for the whole VNet. |
| Identity | Turn off local (key-based) ingestion where supported. Agents and apps send with managed identity. People get **Log Analytics Reader** or table-level and resource-context RBAC, not workspace Contributor. |
| Retention | Interactive retention per table, plus total (long-term) retention for audit tables. Check the current docs for the maximums. |
| HA and DR | A workspace is regional. For DR, either a second workspace in West Europe with dual-homed agents for critical sources, or accept that logs for the failed region are lost during the outage. Write the choice down. |
| Cost traps | Verbose container stdout on Analytics; "all categories" diagnostic settings; duplicate collection (the same log through both a diagnostic setting and an agent); Basic-plan tables queried in loops by a dashboard (Basic charges per query); a team that changes a table to Auxiliary / Lake and silently loses its alerts. |

> **Watch out!** AMPLS is all-or-nothing per DNS scope. If one VNet uses AMPLS and resolves the Azure Monitor endpoints privately, *every* resource in that VNet now reaches Azure Monitor through that scope. A workspace that isn't in the scope becomes unreachable from that VNet. Design AMPLS centrally in the hub, the same way you designed private DNS in [Chapter 2](#azs-networking).

#### Reference architecture

```mermaid
flowchart LR
  subgraph spoke["Horizon Shop spoke, UK South"]
    ACA["Azure Container Apps"]
    SQL["Azure SQL Database"]
    VM["Virtual Machine<br/>with Azure Monitor Agent"]
  end
  subgraph pipes["Collection"]
    DS["Diagnostic settings<br/>via Azure Policy"]
    DCR["Data Collection Rule<br/>transformKql"]
  end
  subgraph hub["Hub VNet"]
    PE["Private Endpoint<br/>AMPLS"]
  end
  LAW["Log Analytics<br/>log-horizon-prod-uks"]
  MON["Azure Monitor<br/>log alerts"]
  ARC["Auxiliary / Lake tables<br/>audit, 1 year"]
  SQL --> DS
  ACA --> DS
  VM --> DCR
  DS --> PE
  DCR --> PE
  PE --> LAW
  LAW --> MON
  LAW --> ARC
```

The flow is deliberately boring. Every source goes through either a diagnostic setting or a DCR. Both go through the private endpoint. Everything lands in one workspace per region, and the tables inside it carry the plan that matches how often you read them.

The second diagram is the one you draw on the whiteboard when someone asks "which plan?":

```mermaid
flowchart TD
  Q1{"Do you alert on it<br/>or query it in an incident?"}
  Q2{"Do you search it<br/>at least weekly?"}
  Q3{"Must you keep it<br/>for audit or compliance?"}
  A1["Analytics plan"]
  A2["Basic plan<br/>30 days interactive"]
  A3["Auxiliary / Lake plan<br/>no alerts"]
  A4["Drop it in the DCR"]
  Q1 -->|"yes"| A1
  Q1 -->|"no"| Q2
  Q2 -->|"yes"| A2
  Q2 -->|"no"| Q3
  Q3 -->|"yes"| A3
  Q3 -->|"no"| A4
```

#### Worked example: triaging the £7,400 month, table by table

Jeevan runs the `Usage` query from the "Try this yourself" box below against production. Rasika walks each of the top five tables through the "which plan?" flowchart. The volumes are illustrative, but their shape is what most first-year workspaces look like:

| Table | GB per day before | Alerted on? | Searched weekly? | Decision | GB per day after |
|---|---|---|---|---|---|
| `ContainerAppConsoleLogs` | 40 | No | Yes | DCR drops `Debug` and health checks, the rest moves to Basic | 9, on Basic |
| `AzureDiagnostics` (SQL) | 18 | Only blocks and timeouts | Rarely | Diagnostic setting cut to errors, timeouts and blocks | 2 |
| `AppServiceHTTPLogs` (old staging app) | 9 | No | No | Diagnostic setting deleted | 0 |
| `AppRequests` | 3 | Yes | Daily | Stays on Analytics | 3 |
| Entra audit and sign-in tables | 1 | Yes, two alerts | Monthly | Stays on Analytics: alerted tables never move to Auxiliary / Lake | 1 |

Ingestion falls from about 71 GB a day to about 15, and only 6 of those 15 sit on the Analytics plan. That's how the illustrative bill fell from about £7,400 to about £1,600. The one decision that needed a second look was the audit tables. They're perfect Auxiliary / Lake candidates by volume, but Sanika alerts on two of them, so they stay where alerts work.

#### Configure it

Create the workspace, move a noisy table to Basic and create a DCR from a file:

```bash
az monitor log-analytics workspace create \
  --resource-group rg-horizon-monitor-prod-uks \
  --workspace-name log-horizon-prod-uks \
  --location uksouth \
  --retention-time 30

# Move verbose Container Apps console logs to the Basic plan (one switch per table per week).
# Check that the table supports Basic in your workspace; ContainerLogV2, the AKS equivalent, does.
az monitor log-analytics workspace table update \
  --resource-group rg-horizon-monitor-prod-uks \
  --workspace-name log-horizon-prod-uks \
  --name ContainerAppConsoleLogs \
  --plan Basic

# Create a DCR whose transformation drops health-check noise
az monitor data-collection rule create \
  --resource-group rg-horizon-monitor-prod-uks \
  --name dcr-horizon-syslog-prod-uks \
  --location uksouth \
  --rule-file ./dcr-syslog.json
```

The same in Bicep. This is **shape only — check the current API version** for each resource type:

```bicep
resource law 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: 'log-horizon-prod-uks'
  location: 'uksouth'
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
    publicNetworkAccessForIngestion: 'Disabled'
    publicNetworkAccessForQuery: 'Disabled'
    features: { disableLocalAuth: true }
  }
}

// Verbose Container Apps console logs: cheap to keep, searched now and then
resource containerLogs 'Microsoft.OperationalInsights/workspaces/tables@2023-09-01' = {
  parent: law
  name: 'ContainerAppConsoleLogs'
  properties: {
    plan: 'Basic'
    totalRetentionInDays: 90
  }
}

resource dcr 'Microsoft.Insights/dataCollectionRules@2023-03-11' = {
  name: 'dcr-horizon-syslog-prod-uks'
  location: 'uksouth'
  properties: {
    dataSources: {
      syslog: [
        {
          name: 'syslogWarnUp'
          streams: [ 'Microsoft-Syslog' ]
          facilityNames: [ 'auth', 'daemon' ]
          logLevels: [ 'Warning', 'Error', 'Critical', 'Alert', 'Emergency' ]
        }
      ]
    }
    destinations: {
      logAnalytics: [ { name: 'central', workspaceResourceId: law.id } ]
    }
    dataFlows: [
      {
        streams: [ 'Microsoft-Syslog' ]
        destinations: [ 'central' ]
        transformKql: 'source | where SyslogMessage !has "healthcheck"'
      }
    ]
  }
}
```

> **Try this yourself:** In a dev workspace, run `Usage | where TimeGenerated > ago(30d) | summarize GB = sum(Quantity) / 1024 by DataType | top 10 by GB`. The top three tables usually explain most of the bill. For each one, decide: keep on Analytics, move to Basic, move to Auxiliary / Lake, or drop in a DCR.

#### Field notes

**War story.** HorizonCloud's £7,400 month came from three tables. `ContainerAppConsoleLogs` held verbose debug output from every Container App. `AzureDiagnostics` held "all categories" from every SQL database, including query-store detail nobody read. `AppServiceHTTPLogs` from an old staging app held every health-probe hit. Rasika's fix took one afternoon: a DCR on container logs that drops `Debug` and health checks, container logs moved to Basic, SQL diagnostic categories cut to errors, timeouts and blocks, and a Policy that applies those choices to every new resource. The illustrative bill fell to about £1,600. Nobody blamed Mangesh. The standard simply didn't exist when he made the choice, and now it does.

> **Interview check:** A team moves its noisiest table to the Auxiliary / Lake plan to save money, and a week later an outage goes unnoticed. What happened? **Answer:** Tables on Auxiliary / Lake don't support alerts, so the log alert on that table silently stopped firing; keep alerted tables on Analytics or move the alert to a metric.

> **Mini-challenge:** Mangesh, keen never to see a £7,400 month again, proposes a 20 GB daily cap on the production workspace. On Black Friday at 14:00 an incident triples log volume. What happens, and what should the standard say instead?
>
> <details><summary>Answer</summary>
>
> At some point that afternoon the cap is hit and billable ingestion stops until the daily reset. The incident's logs, and every log alert built on them, go dark exactly when the on-call engineer needs them. That's why the HorizonCloud standard keeps caps for dev and test only. Production gets an **ingestion alert** (for example, daily volume 50% above the 7-day average, an illustrative threshold), DCR filters and deliberate table plans. The cost is controlled by design, not by a guillotine. The once-a-week switch rule is explained in [The once-a-week switch](#sre-azure-monitor/h-the-once-a-week-switch).
>
> </details>

> 🔗 **Deep dive:** the Observability and SRE track explains how Azure Monitor ingests, stores and bills telemetry in [Azure Monitor architecture and cost](#sre-azure-monitor), and teaches incident-grade KQL in [KQL for production forensics](#sre-kql). The landing-zone view of the operations baseline is in [Operations baseline and Azure Arc](#az-ops-hybrid).

### Application Insights

#### What it is and the problem it solves

**In plain English:** Application Insights watches your code from the inside. It records every request that comes in, every call your code makes out, and every exception, and stitches them together with one ID. You can then follow one shopper's click across all the services it touched.

**Application Insights** is the application performance monitoring (APM) part of Azure Monitor. It records **requests**, **dependencies** (calls your code makes to SQL, HTTP APIs, Service Bus and so on), **exceptions**, **traces** (log lines) and **custom events and metrics**, and it joins them with a shared **operation ID** so you can follow one user's checkout through six services. On top of that data it gives you the application map, transaction search, failures and performance views, availability tests and live metrics.

**The everyday analogy:** a parcel tracking system. Every parcel (a request) gets a tracking number (the trace ID). Every depot it passes through (a service) scans it in and out (spans). When a customer says "my parcel is late", you don't phone each depot. You type the tracking number and see the whole journey, with the slow depot in red. HorizonCloud's four-hour Black Friday rehearsal hunt was a parcel company without tracking numbers.

Where the analogy breaks: a courier scans every parcel, but Application Insights usually **samples**, keeping some journeys whole and dropping others whole. "No trace found" can mean "sampled out", not "never happened".

Two facts frame every design today:

- **Application Insights is workspace-based only.** Classic resources, which stored data in their own private store, retired on 2024-02-29. Every Application Insights resource now writes into a **Log Analytics workspace**, into tables such as `AppRequests`, `AppDependencies` and `AppTraces`. That means the table plans, retention, networking and RBAC from the previous section all apply to your APM data too.
- **OpenTelemetry is the instrumentation path.** The old classic SDKs are being replaced by OpenTelemetry-based ones. Microsoft now offers two distros, which is where people get confused.

| Distro | Packages | Languages | Exports to | Status note |
|---|---|---|---|---|
| **Microsoft OpenTelemetry Distro** (new) | `Microsoft.OpenTelemetry` (.NET), `@microsoft/opentelemetry` (Node.js 22 or later), `microsoft-opentelemetry` (Python 3.10 or later) | .NET, Node.js, Python | Azure Monitor, **any OTLP endpoint**, or Microsoft Agent 365 | Microsoft's recommended path for **new** .NET, Node.js and Python apps. The Learn page shows no preview banner; check the current docs for its formal GA status. |
| **Azure Monitor OpenTelemetry Distro** | `Azure.Monitor.OpenTelemetry.AspNetCore`, `@azure/monitor-opentelemetry`, `azure-monitor-opentelemetry`, and the Java agent | .NET, Node.js, Python, **Java** | Azure Monitor | Existing users need **no action**. **Java stays here**, on agent 3.7.9. |

The migration paths from the classic SDKs are also worth memorising:

- **.NET SDK 2.x:** upgrade to **Application Insights .NET SDK 3.x**, announced in February 2026. It is OpenTelemetry-based underneath and keeps `TelemetryClient`, so existing custom telemetry code survives. **Don't mix it with a distro** in the same app. A retirement date for 2.x circulates on third-party blogs; check the current docs before quoting one.
- **Node.js 2.x:** upgrade to SDK 3.x, or do a clean install of the Microsoft distro.
- **Python:** OpenCensus is retired. Move to the Microsoft distro.
- **Java 2.x:** retired on 2025-09-30. Use the Java agent.

> **Aha!** "Which distro?" is mostly a question about *where you want the data to go*. If Azure Monitor is the only destination, both distros work. If you also want to send the same telemetry to another OTLP backend, or to Microsoft Agent 365 for agent observability, the Microsoft OpenTelemetry Distro does that without a separate Collector.

#### When to use it and when not

Use Application Insights when:

- you run **HTTP APIs, web apps, Functions or workers** on Azure and want request, dependency and exception telemetry with the least effort;
- you want **distributed tracing** across services and through Service Bus, with an application map;
- you want **availability tests** (synthetic pings from several regions) and alerting on failure rates and response times;
- you build on **Foundry**: Foundry's tracing is built on OpenTelemetry and stores traces in Application Insights ([Chapter 8](#azs-ai-data)).

Think twice when:

- you already run a vendor APM or an **OpenTelemetry Collector** feeding another backend. You can still use Application Insights, but decide on one **system of record** for traces, or you'll pay twice and argue about which dashboard is right.
- the "application" is really **infrastructure**: Kubernetes node health, ingress controllers, databases. Those belong in Prometheus metrics, Container insights and resource logs.
- you want to **log full request and response bodies**. That is a privacy and cost problem, not an APM feature. Log IDs and sizes, never content.

Application Insights vs its neighbours:

| Question | Application Insights | Managed Prometheus | Log Analytics alone |
|---|---|---|---|
| "Why was this one checkout slow?" | Best: end-to-end transaction view | Can't answer: no per-request data | Possible with manual joins |
| "What's p99 latency per route over 30 days?" | Good, with sampling caveats | Best, if you emit histograms | Expensive at volume |
| "Is the node pool out of memory?" | Wrong tool | Best | Container insights tables |

> **Boundary check:** Application Insights sees only what instrumented code saw. A hop that drops trace context, or a vendor API you can't instrument, shows up as one opaque dependency span. And sampled data answers "how often?" only approximately, so never use it for billing counts or audit evidence.

**Edge cases and exceptions:**

- **Different sampling rates in different services.** If basket-api keeps 100% and stock-api keeps 10%, nine in ten checkout traces arrive with the stock half missing. Use one rate, or parent-based sampling that honours the caller's decision.
- **Gaps are clues.** A 5.9-second request span containing one 40 ms SQL call means the time went somewhere uninstrumented: a pool wait, a lock or a `Thread.Sleep`. Don't read the gap as "fast".
- **Clock skew between hosts.** A child span can appear to start before its parent. Trust durations within a span more than start times across machines.
- **Health probes flood the requests table.** Readiness checks every few seconds per replica can outnumber real traffic. Filter them in the distro or drop them in a workspace transformation.

#### Production configuration checklist

| Area | HorizonCloud standard |
|---|---|
| Resource layout | One Application Insights resource **per product and environment** (`appi-horizon-shop-prod-uks`), all pointing at the regional central workspace. Services within one product share a resource so the application map shows the whole product. |
| SDK / distro | New .NET, Node.js and Python services: the Microsoft OpenTelemetry Distro. Existing services on the Azure Monitor distro: leave them. Java: the Azure Monitor Java agent. .NET services on classic 2.x: upgrade to SDK 3.x. Never two SDKs in one process. |
| Configuration | Connection string, not instrumentation key, injected from App Configuration or an app setting. Set `service.name` (the cloud role name) on every service so the application map is readable. |
| Sampling | Use the distro's sampling and keep it consistent across services, so a trace is either kept whole or dropped whole. Keep 100% of failed requests if your distro supports it; check the current docs. |
| Networking | Ingestion and query through **AMPLS** and the hub Private Endpoint, as for Log Analytics. Availability tests that must reach private endpoints need the standard test from inside your network; check the current docs for private availability testing. |
| Identity | **Disable local authentication** so ingestion requires Entra ID. Give the app's managed identity **Monitoring Metrics Publisher** on the Application Insights resource. |
| Data protection | Don't record request bodies, prompts or personal data in custom dimensions. Mask in code, or drop in a workspace transformation where the table supports it. |
| Retention and plans | Data lives in the workspace, so it follows the workspace's table plans and retention. `AppTraces` from chatty services is a candidate for a DCR filter. |
| HA | Regional, like its workspace. For a West Europe failover stamp, deploy a second resource with the stamp. |
| Cost traps | Verbose `ILogger` output at `Information` level from every library; dependency tracking on high-frequency cache calls; 100% sampling on a high-traffic API; availability tests at one-minute frequency from many regions on dozens of URLs. |

#### Reference architecture

```mermaid
flowchart LR
  USER["Shopper"] --> AFD["Azure Front Door"]
  AFD --> SHOP["Azure Container Apps<br/>basket-api"]
  SHOP -->|"HTTP, traceparent"| STOCK["Azure Container Apps<br/>stock-api"]
  SHOP -->|"message with trace context"| SB["Service Bus"]
  SB --> WORKER["Azure Container Apps<br/>order-worker"]
  WORKER --> SQL["Azure SQL Database"]
  subgraph otel["Microsoft OpenTelemetry Distro in each service"]
    SDK["traces, metrics, logs"]
  end
  SHOP -.-> SDK
  STOCK -.-> SDK
  WORKER -.-> SDK
  SDK -->|"Entra auth, private link"| APPI["Application Insights<br/>appi-horizon-shop-prod-uks"]
  APPI --> LAW["Log Analytics"]
```

How a single checkout trace is stitched together:

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as basket-api
  participant K as stock-api
  participant Q as Service Bus
  participant W as order-worker
  participant A as Application Insights
  B->>S: POST /checkout
  S->>K: GET /stock with traceparent header
  K-->>S: 200 in 40 ms
  S->>Q: send order message with Diagnostic-Id
  S-->>B: 202 Accepted
  Q->>W: deliver message, same trace ID
  W->>W: write order to SQL
  S->>A: request span plus 2 dependency spans
  K->>A: request span
  W->>A: process span linked to the same trace
```

#### Worked example: following one slow checkout

The rehearsal is re-run a week later with all three services instrumented. A shopper's `POST /checkout` takes 6.2 seconds. The on-call engineer pastes its operation ID into transaction search and reads the waterfall, top to bottom. The timings are illustrative:

| Span | Service | Duration | What it tells you |
|---|---|---|---|
| `POST /checkout` request | basket-api | 6.2 s | The whole wait the shopper felt |
| `GET /stock` dependency | basket-api | 5.9 s | Almost all of it is spent waiting for stock-api |
| `GET /stock` request | stock-api | 5.9 s | stock-api agrees: the time is inside it |
| SQL dependency | stock-api | 40 ms | The database is fast, so the 5.8 s before this call is the clue |
| Service Bus send | basket-api | 15 ms | The message hop is not the problem |

The gap before the SQL call is the connection pool: requests queue for a connection that the stock service caps too low. In month 9 that took four hours of guessing. Now it takes about ten minutes of reading. The fix itself, a larger pool and a shorter command timeout, still needs a load test to prove it.

#### Configure it

Create a workspace-based resource with local auth disabled, and grant the app's identity the publishing role:

```bash
az monitor app-insights component create \
  --app appi-horizon-shop-prod-uks \
  --resource-group rg-horizon-monitor-prod-uks \
  --location uksouth \
  --workspace /subscriptions/<sub-id>/resourceGroups/rg-horizon-monitor-prod-uks/providers/Microsoft.OperationalInsights/workspaces/log-horizon-prod-uks \
  --kind web

APPI_ID=$(az monitor app-insights component show \
  --app appi-horizon-shop-prod-uks \
  --resource-group rg-horizon-monitor-prod-uks --query id -o tsv)

az role assignment create \
  --assignee <basket-api-managed-identity-principal-id> \
  --role "Monitoring Metrics Publisher" \
  --scope "$APPI_ID"
```

```bicep
// Shape only — check the current API version
resource appi 'Microsoft.Insights/components@2020-02-02' = {
  name: 'appi-horizon-shop-prod-uks'
  location: 'uksouth'
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: law.id
    DisableLocalAuth: true
    publicNetworkAccessForIngestion: 'Disabled'
    publicNetworkAccessForQuery: 'Disabled'
  }
}
```

Wiring the telemetry in code. The Azure Monitor distro's entry points are well known; the new Microsoft distro's entry points are **shape only — check the current docs** for the exact method names:

```csharp
// Existing service on the Azure Monitor OpenTelemetry Distro (no action needed)
builder.Services.AddOpenTelemetry().UseAzureMonitor(o =>
{
    o.Credential = new DefaultAzureCredential(); // Entra auth, no keys
});

// New service on the Microsoft OpenTelemetry Distro
// Package: Microsoft.OpenTelemetry. Shape only — check the current docs
// for the registration method and the exporter options (Azure Monitor, OTLP, Agent 365).
```

```python
# Existing Python service on the Azure Monitor distro
from azure.monitor.opentelemetry import configure_azure_monitor
from azure.identity import ManagedIdentityCredential

configure_azure_monitor(credential=ManagedIdentityCredential())

# New Python service: pip install microsoft-opentelemetry (Python 3.10 or later).
# Shape only — check the current docs for its configure function and options.
```

> **Watch out!** The SDK 3.x for .NET and the distros both register OpenTelemetry providers. Put both in one process and you get duplicate spans, doubled ingestion and confusing maps. Pick one per service, and add a build check that fails if both packages are referenced.

#### Field notes

**War story.** After the rehearsal, Mangesh instrumented basket-api, stock-api and order-worker in one afternoon. The application map still showed three disconnected islands. The cause was the message hop: order-worker created a brand-new trace for every Service Bus message because the team's own wrapper library dropped the `Diagnostic-Id` property when it re-serialised messages. Once the wrapper passed the property through, the map joined up, and the next load test pointed straight at the stock service's connection pool. The lesson: tracing breaks at the seams you built yourself, not at the ones Azure built.

> **Interview check:** A team on the classic .NET Application Insights SDK 2.x asks whether they must rewrite all their `TelemetryClient` calls. What do you tell them? **Answer:** No: upgrade to SDK 3.x, which is OpenTelemetry-based and keeps `TelemetryClient`, and don't add a distro alongside it.

> **Mini-challenge:** To save money, Mangesh sets basket-api's sampling to 100% and stock-api's to 10%. The next slow checkout is reported by a customer. What does transaction search show, and what's the fix?
>
> <details><summary>Answer</summary>
>
> Most of the time, about nine in ten, the trace shows basket-api's request and its `GET /stock` dependency, but no stock-api spans underneath, because stock-api dropped its half. The waterfall points at stock-api but can't say what happened inside it. The fix is one sampling rate for every service in the product, or parent-based sampling, so a trace is kept or dropped **whole**. If the reason was cost, reduce the rate everywhere and keep failed requests. [Head sampling vs tail sampling](#sre-otel/h-head-sampling-vs-tail-sampling) explains the trade-off.
>
> </details>

> 🔗 **Deep dive:** OpenTelemetry SDKs, the Collector and sampling are taught end to end in [OpenTelemetry end to end](#sre-otel), and the three pillars in [the pillars chapter](#sre-pillars). The microservices view, including trace propagation through Service Bus, is in [Step 4: propagate context through Service Bus](#services-observability/h-step-4-propagate-context-through-service-bus).

### Azure Managed Grafana

#### What it is and the problem it solves

**In plain English:** Managed Grafana is a dashboard website that Microsoft runs for you. It reads your metrics and logs with its own Azure identity, so every team gets the same screens without running a server or storing a password.

**Azure Managed Grafana** is Grafana, the open-source dashboard tool, run for you by Microsoft. You get a Grafana instance with **Microsoft Entra ID sign-in**, a **managed identity** that can read Azure Monitor, Log Analytics and Azure Monitor workspaces without stored credentials, and patching and upgrades handled for you. Since March 2026 you can pick **Grafana 12** for a new instance or upgrade an existing one.

**The everyday analogy:** a shared operations room with one wall of screens. Each team used to have its own laptop dashboards: the platform team in Azure Monitor workbooks, the Shop API team in a self-hosted Grafana on a VM, Horizon Insights in a notebook. During the Black Friday rehearsal they were literally comparing screenshots on a call. Managed Grafana is the shared wall, where every screen reads from the real data sources and everyone sees the same numbers.

Where the analogy breaks: the screens store nothing. Every panel is a live query against Log Analytics or an Azure Monitor workspace, so a wall of busy screens is also a busy, and sometimes billable, stream of queries.

It solves two problems at once:

- **One pane across sources.** PromQL from managed Prometheus, KQL from Log Analytics and Application Insights, Azure Monitor metrics, and plugins for other sources, on one dashboard.
- **No Grafana to run.** No VM to patch, no plugin upgrades to schedule, no database behind it to back up, and no service principal secret to rotate for the Azure data sources.

**Tiers.** This is the fact that changed:

| Tier | Status | Use it for |
|---|---|---|
| **Standard** | Current and **recommended**. Comes in **X1 and X2** instance sizes. | Everything: dev/test on X1, production on the size your dashboard load needs. |
| **Essential** | **Deprecated.** No new Essential workspaces can be created, and it is fully deprecated by **2027-03-31**. | Nothing new. Plan the move of any existing Essential instance to Standard now. |

> **Watch out!** Old blog posts and Bicep samples still show `sku: { name: 'Essential' }` because it was the cheap way to try Grafana. A pipeline built from such a sample will now fail to create the instance. Fix the template, don't fight the error.

#### When to use it and when not

Use Managed Grafana when:

- you use **managed Prometheus**. Grafana is the natural PromQL front end, and the AKS integration can wire it up for you;
- several teams need **shared dashboards across several sources**, including non-Azure ones;
- your SRE team already thinks in Grafana and you want to keep that skill without running Grafana yourself.

Use **Azure Monitor workbooks** instead when:

- the audience is Azure-native and the data is all in Azure Monitor and Log Analytics. Workbooks need no extra resource;
- you want interactive, parameterised troubleshooting guides that live next to the resources in the portal.

Use **Power BI or Fabric** when the audience is the business. A board pack about weekly orders is not an operations dashboard.

> **Interview tip:** A strong answer separates **operational** dashboards (Grafana or workbooks, seconds-to-minutes freshness, engineers) from **business** dashboards (Power BI, hours-to-days freshness, managers). Mixing them leads to either slow ops dashboards or expensive business ones.

> **Boundary check:** Grafana is a window, not a store and not the alerting system of record. If Grafana is down, Azure Monitor alerts must still page someone. It doesn't make slow queries fast either: a 30-day KQL panel is still a 30-day KQL query, run every refresh.

**Edge cases and exceptions:**

- **Permission gaps look like quiet panels.** If the managed identity has Monitoring Reader on the Shop subscription only, Learn's panels may come back empty rather than shouting an error. Grant at management-group scope, or test every data source after setup.
- **Private data sources.** A workspace with public query disabled is unreachable until you create a managed private endpoint from Grafana *and* approve it on the target. Both halves are needed.
- **Dashboards edited in the browser drift from Git.** The next pipeline publish silently overwrites the hand edit. Make production folders read-only for editors and change dashboards in the dev instance.
- **Time zones.** From late March to late October, UK time is an hour ahead of UTC. A dashboard in browser time and an alert in UTC disagree by an hour in every incident timeline. Set the organisation default to UTC.

#### Production configuration checklist

| Area | HorizonCloud standard |
|---|---|
| Tier and size | **Standard** only. X1 for dev/test. X2 for production if dashboard and alert load needs it; start on X1 and measure. Grafana 12 for new instances. |
| Layout | One production instance per region (`amg-horizon-prod-uks`), shared by all products, with Grafana folders and teams per product. A separate dev instance for dashboard development. |
| Networking | Private Endpoint for user access, and **public network access disabled**. For Azure data sources that are themselves private, use the service's managed private endpoints; check the current docs for which data sources support them. |
| Identity | **System-assigned managed identity** with **Monitoring Reader** on the subscriptions it should read, and **Log Analytics Reader** on the workspaces. People get the Azure roles **Grafana Viewer**, **Grafana Editor** or **Grafana Admin** through Entra groups, never individually. |
| Automation | Dashboards as code: JSON in Git, deployed by the pipeline through a Grafana service account or the Grafana API. Disable long-lived API keys; check the current docs for the service-account option names. |
| HA | Turn on **zone redundancy** for production where the region supports it; check the current docs for the setting and any limits. Dashboards are config, so the real DR plan is "redeploy from Git". |
| Cost traps | One instance per team instead of one shared instance; dashboards with 30 panels that each run an expensive KQL query every 30 seconds against Basic-plan tables, which bill per query; leaving an Essential instance in place past its deprecation. |

#### Reference architecture

```mermaid
flowchart LR
  subgraph users["Engineers on the corporate network"]
    SRE["SRE and product teams<br/>Entra groups"]
  end
  subgraph hub["Hub VNet"]
    PE["Private Endpoint"]
  end
  GRAF["Azure Managed Grafana<br/>Standard, managed identity"]
  AMW["Azure Monitor workspace<br/>Prometheus metrics"]
  LAW["Log Analytics<br/>logs and traces"]
  MON["Azure Monitor<br/>platform metrics"]
  GIT["GitHub<br/>dashboards as code"]
  ENTRA["Microsoft Entra ID"]
  SRE --> PE
  PE --> GRAF
  ENTRA -->|"sign-in and roles"| GRAF
  GRAF -->|"PromQL"| AMW
  GRAF -->|"KQL"| LAW
  GRAF -->|"metrics API"| MON
  GIT -->|"pipeline publishes JSON"| GRAF
```

#### Worked example: the Black Friday war-room board

Rasika designs one board for the real Black Friday. Before anyone builds it, she counts the queries it will run. The numbers are illustrative:

| Panel | Source | Query | Refresh |
|---|---|---|---|
| Checkout p95 and error rate | Application Insights (`AppRequests`) | KQL, last hour | 1 minute |
| Service Bus active messages | Azure Monitor platform metrics | Metrics API | 30 seconds |
| Container Apps replicas and CPU | Azure Monitor platform metrics | Metrics API | 30 seconds |
| Payment partner dependency failures | Application Insights (`AppDependencies`) | KQL, last hour | 1 minute |
| Data freshness | Application Insights (`AppRequests`) | KQL: minutes since the newest row | 1 minute |

Twenty engineers open the board at once. Three KQL panels refreshing every minute means 20 × 3 = 60 workspace queries a minute, or 3,600 an hour, from one board. Assume each open browser runs its own queries unless you've confirmed query caching is on. That's fine on Analytics-plan tables. It would be expensive on Basic-plan tables, which bill per query. So every war-room panel reads an Analytics table or a metric, never a Basic table.

#### Configure it

```bash
# Shape only — the az grafana commands live in the amg extension; check the current docs
az extension add --name amg

az grafana create \
  --name amg-horizon-prod-uks \
  --resource-group rg-horizon-monitor-prod-uks \
  --location uksouth \
  --sku-tier Standard

# Let the instance's identity read monitoring data in the Shop subscription
GRAFANA_MI=$(az grafana show -n amg-horizon-prod-uks \
  -g rg-horizon-monitor-prod-uks --query identity.principalId -o tsv)

az role assignment create --assignee "$GRAFANA_MI" \
  --role "Monitoring Reader" \
  --scope /subscriptions/<shop-sub-id>
```

```bicep
// Shape only — check the current API version and property names
resource grafana 'Microsoft.Dashboard/grafana@2023-09-01' = {
  name: 'amg-horizon-prod-uks'
  location: 'uksouth'
  sku: { name: 'Standard' }        // never 'Essential': deprecated
  identity: { type: 'SystemAssigned' }
  properties: {
    publicNetworkAccess: 'Disabled'
    zoneRedundancy: 'Enabled'
    apiKey: 'Disabled'
    grafanaIntegrations: {
      azureMonitorWorkspaceIntegrations: [
        { azureMonitorWorkspaceResourceId: amw.id }
      ]
    }
  }
}
```

#### Field notes

**War story.** HorizonCloud's first Grafana was a self-hosted container that Mangesh stood up in month 4, with an Azure Monitor data source configured through a service principal secret. When the secret expired, every dashboard showed "No data" during a real incident, and the on-call engineer spent 20 minutes believing traffic had dropped to zero. Moving to Managed Grafana with a managed identity removed the secret entirely. Rasika added one more rule: every production dashboard has a "data freshness" panel, so "no data" and "no traffic" can never look the same again.

> **Interview check:** A team wants the cheapest Managed Grafana tier for a new proof of concept. Which tier do you give them? **Answer:** Standard on the X1 size, because Essential is deprecated and no new Essential workspaces can be created.

> **Mini-challenge:** During the rehearsal the "Checkout p95" panel drops to a flat zero for ten minutes. The "Data freshness" panel says the newest `AppRequests` row is eleven minutes old. Has checkout gone quiet?
>
> <details><summary>Answer</summary>
>
> Almost certainly not. A flat zero together with stale freshness means **telemetry** stopped arriving, not traffic. Confirm with a signal on a different path: Front Door request counts or Service Bus incoming messages are platform metrics and don't depend on the app's exporter. Then look at the pipeline: an AMPLS or DNS change, an identity that lost Monitoring Metrics Publisher, or an exporter failing after a release. This is exactly the confusion that cost 20 minutes in the war story, and the freshness panel is the cure.
>
> </details>

> 🔗 **Deep dive:** dashboard design for SLOs and error budgets is in [the SLO chapter](#sre-slos), and the Azure Monitor data behind the panels is in [Azure Monitor architecture and cost](#sre-azure-monitor).

### Azure Monitor managed service for Prometheus

#### What it is and the problem it solves

**In plain English:** Prometheus records numbers over time: requests, errors, memory, queue length, sampled every few seconds. The managed service keeps the Prometheus way of collecting and querying, and Azure stores the numbers for 18 months so you don't have to.

**Prometheus** is the open-source standard for metrics in the Kubernetes world: services expose counters, gauges and histograms, a scraper collects them every few seconds, and you query them with **PromQL**. Running Prometheus yourself at scale is hard. Storage fills up, high availability needs extra tools, and long retention needs yet another system.

**Azure Monitor managed service for Prometheus** keeps the Prometheus model and removes the running of it. A managed collector in your cluster scrapes the targets. The samples land in an **Azure Monitor workspace**, a store built for Prometheus metrics that keeps data for **18 months**. You pay for **ingestion and query**. It went GA on 2023-05-23.

**The everyday analogy:** self-hosted Prometheus is keeping your own weather station records in notebooks on a shelf. It works until the shelf is full, the notebooks are lost in a fire, or you need to compare this December with last December. The managed service is a national weather archive: you still take the readings the same way, but the archive keeps them safe, for longer, and answers questions in the same language.

Where the analogy breaks: this archive charges for every reading it files. Add a new label and you've added new weather stations, and you pay for every one of them whether anyone looks or not.

Where data comes from:

- **AKS** clusters, through the managed Prometheus add-on;
- **Azure Arc-enabled Kubernetes** clusters, so on-premises or other-cloud clusters report to the same place;
- **remote-write** from an existing Prometheus server, useful during migration.

> **Aha!** The Azure Monitor workspace is a *metrics* store and the Log Analytics workspace is a *logs* store. Prometheus metrics in Log Analytics (the old Container insights approach) cost far more per sample and can't be queried with PromQL. If a design shows Prometheus metrics flowing into Log Analytics, ask why.

#### When to use it and when not

Use it when:

- you run **AKS or Arc-enabled Kubernetes** and want cluster, node, pod and application metrics;
- your apps or libraries already expose **Prometheus endpoints**, as most cloud-native software does;
- you want **PromQL-based alerting** with recording rules, managed by Azure.

Don't use it when:

- you need per-request detail. That is tracing, so use Application Insights;
- you need **high-cardinality labels** such as user IDs or order IDs. Every unique label combination is a new time series, and the bill follows the series count. Put IDs in traces and logs, not in metric labels;
- your workloads are **PaaS only** (App Service, Functions, SQL). Their platform metrics already exist in Azure Monitor without a scraper.

How it fits with what you have:

| Option | When it wins |
|---|---|
| Managed Prometheus plus Managed Grafana | HorizonCloud's standard for AKS. There's no AKS in year one, so it's ready for the first cluster in year two |
| Self-hosted Prometheus in the cluster | Air-gapped clusters, or a team that needs exotic exporters and short retention only |
| Container insights logs in Log Analytics | Container stdout and Kubernetes events: these are *logs* and belong there |
| Application Insights metrics | Application-level request metrics when you don't run Prometheus at all |

> **Boundary check:** Prometheus answers "how many, how fast, how full?" across many requests. It can't answer "which user?" or "which order?", and a counter never tells you *why*. `rate()` also needs at least two samples in its window, so a 1-minute rate on a 60-second scrape is mostly noise. A window of four scrape intervals or more is the usual rule of thumb.

**Edge cases and exceptions:**

- **Counters reset when a pod restarts.** `rate()` and `increase()` handle resets; a graph of the raw counter shows a saw-tooth that looks like a crash. Always graph rates.
- **No series is not zero.** An alert on an error ratio says nothing if the target stops being scraped entirely, because there's no series left to compare. Add an `absent()` rule for every critical job.
- **A renamed label breaks things quietly.** Recording rules and dashboards keep running and return nothing. Treat metric names and labels as an API: change them with a deprecation period.
- **Histogram buckets cap accuracy.** If your largest bucket is 1 second and the SLO threshold is 2 seconds, p99 can't be estimated above 1 second. Put bucket boundaries around the thresholds you alert on.

#### Production configuration checklist

| Area | HorizonCloud standard |
|---|---|
| Workspace layout | One Azure Monitor workspace per region and environment (`amw-horizon-prod-uks`). Clusters in that region send to it. |
| Collection | Enable the add-on on every AKS cluster through IaC. Start with the default targets, then add pod annotations or custom scrape config for apps. Drop unused metrics with relabelling at the collector. |
| Cardinality | Review the top series by metric name monthly. Ban user, session and order IDs as labels in code review. |
| Rules and alerts | **Prometheus rule groups** for recording rules and alerts, deployed as code. Enable the recommended alert rules for AKS, then add burn-rate rules for your SLOs. |
| Networking | The collector sends through a data collection endpoint; for private clusters, link that endpoint to **AMPLS**. For private queries, add a Private Endpoint on the Azure Monitor workspace. Check the current docs for the exact set of private links needed. |
| Identity | The add-on uses a managed identity created for it. Grafana reads with **Monitoring Data Reader** on the Azure Monitor workspace. |
| Retention and DR | 18 months is built in. The workspace is regional; a West Europe stamp gets its own workspace, and Grafana queries both. |
| Cost traps | High-cardinality labels; scraping every pod every 10 seconds when 30 or 60 seconds would do; dashboards that run heavy PromQL over 30 days on every refresh; leaving Container insights *metrics* on in Log Analytics as well, so you pay twice. |

#### Reference architecture

HorizonCloud runs no AKS in year one, so this is the design Rasika approved for the first cluster, `aks-horizon-prod-uks`, in year two. The Arc-enabled box shows where an on-premises cluster would join; Milton Keynes has none today.

```mermaid
flowchart LR
  subgraph aks["Azure Kubernetes Service, aks-horizon-prod-uks"]
    APP["shop pods<br/>/metrics endpoint"]
    NODE["node and kubelet metrics"]
    COL["managed Prometheus collector"]
  end
  subgraph arc["On-premises warehouse cluster"]
    ARCK["Azure Arc-enabled Kubernetes"]
  end
  DCE["Data collection endpoint<br/>and DCR"]
  AMW["Azure Monitor workspace<br/>amw-horizon-prod-uks"]
  RULES["Prometheus rule groups<br/>recording rules and alerts"]
  AG["Azure Monitor<br/>action group"]
  GRAF["Azure Managed Grafana"]
  APP --> COL
  NODE --> COL
  COL --> DCE
  ARCK --> DCE
  DCE --> AMW
  AMW --> RULES
  RULES --> AG
  AMW --> GRAF
```

#### Worked example: counting series before they cost money

Here is the month-10 incident in numbers, all illustrative. Learn's `video_play_seconds` is a histogram with 10 buckets, so each label combination creates 12 series: one per bucket, plus `_sum` and `_count`.

| Labels | Combinations | Series | Samples a day at a 30 s scrape |
|---|---|---|---|
| `course` (200) × `quality` (4) × `region` (2) | 1,600 | 19,200 | about 55 million |
| The same, plus `user_id` (5,000 viewers a day, one course each) | about 40,000 and rising | about 480,000 | about 1.4 billion |

The `user_id` label multiplied the series by 25. Because ingestion is billed on samples, the cost multiplied with it. And it kept growing, because every new viewer is a new series. The scrape interval is the other lever: the first row at a 10-second scrape is 165 million samples a day, three times as many, for detail nobody reads on a dashboard refreshed every minute.

#### Configure it

```bash
# Create the Azure Monitor workspace
az monitor account create \
  --name amw-horizon-prod-uks \
  --resource-group rg-horizon-monitor-prod-uks \
  --location uksouth

AMW_ID=$(az monitor account show -n amw-horizon-prod-uks \
  -g rg-horizon-monitor-prod-uks --query id -o tsv)
GRAFANA_ID=$(az grafana show -n amg-horizon-prod-uks \
  -g rg-horizon-monitor-prod-uks --query id -o tsv)

# Year two: turn on managed Prometheus for the new AKS cluster and link Grafana
az aks update \
  --name aks-horizon-prod-uks \
  --resource-group rg-horizon-shop-prod-uks \
  --enable-azure-monitor-metrics \
  --azure-monitor-workspace-resource-id "$AMW_ID" \
  --grafana-resource-id "$GRAFANA_ID"
```

A recording rule and an alert as code. This is **shape only — check the current API version**:

```bicep
resource amw 'Microsoft.Monitor/accounts@2023-04-03' = {
  name: 'amw-horizon-prod-uks'
  location: 'uksouth'
}

resource shopRules 'Microsoft.AlertsManagement/prometheusRuleGroups@2023-03-01' = {
  name: 'prg-horizon-shop-prod-uks'
  location: 'uksouth'
  properties: {
    scopes: [ amw.id ]
    clusterName: 'aks-horizon-prod-uks'
    interval: 'PT1M'
    rules: [
      {
        record: 'shop:http_errors:ratio_rate5m'
        expression: 'sum(rate(http_server_requests_total{status=~"5.."}[5m])) / sum(rate(http_server_requests_total[5m]))'
      }
      {
        alert: 'ShopErrorRateHigh'
        expression: 'shop:http_errors:ratio_rate5m > 0.02'
        for: 'PT5M'
        severity: 2
        actions: [ { actionGroupId: actionGroup.id } ]
      }
    ]
  }
}
```

#### Field notes

**War story.** In month 14, a month after the first AKS cluster arrived, the Prometheus ingestion line jumped fivefold in a week. Jeevan traced it to a new metric in the Horizon Learn video service: `video_play_seconds` with a `user_id` label. Every viewer created a new time series. The fix was to drop the label at the source, keep per-user detail in traces, and add a monthly "top series" review to the platform checklist. The developer who added the label had copied a pattern from a tutorial that used ten users, not ten thousand.

> **Interview check:** Where do Azure Monitor managed Prometheus metrics live, and how long are they kept? **Answer:** In an Azure Monitor workspace, not a Log Analytics workspace, with 18 months of retention, billed on ingestion and query.

> **Mini-challenge:** In year two the first AKS cluster goes live. A developer adds `order_id` as a label to the checkout latency histogram, "just for launch week". The Shop takes about 20,000 orders a day (illustrative). What happens, and how should they get per-order latency instead?
>
> <details><summary>Answer</summary>
>
> Every order creates a fresh set of series, one per bucket plus `_sum` and `_count`, so the cluster adds hundreds of thousands of short-lived series a day. Ingestion cost jumps, and PromQL over the week slows down as queries touch every series. Removing the label later stops new series, but launch week's bill has already happened. Per-order latency belongs in **traces**: put the order ID on the span in Application Insights and keep metric labels bounded (route, status code, region).
>
> </details>

> 🔗 **Deep dive:** multi-window, multi-burn-rate alerting, which you'll build on these recording rules, is in [Multi-window, multi-burn-rate alerting](#sre-burn-rate). Kubernetes autoscaling on these metrics is in [Autoscaling pods, nodes and events](#k8s-autoscaling).

## Resilience and configuration services

### Azure Chaos Studio

#### What it is and the problem it solves

**In plain English:** Chaos Studio lets you break your own system on purpose, a bit at a time and with a stop button. You learn how it fails on a quiet Tuesday, not on Black Friday.

**Azure Chaos Studio** is a managed service for **chaos engineering**: injecting faults into your own systems on purpose, under control, to prove they behave the way you think. You can shut down VMs, kill pods, add network latency, block access to a dependency, fail over a Cosmos DB account or stress CPU, and watch whether your retries, health probes, autoscalers and alerts actually do their jobs.

**The everyday analogy:** a fire drill. You don't wait for a real fire to discover that the fire door is jammed and nobody knows the assembly point. You pick a quiet Tuesday, tell everyone it's a drill, set off the alarm and time the evacuation. Chaos Studio is the alarm button, with a rule that the drill stops the moment anything goes worse than expected.

Where the analogy breaks: a fire drill uses a pretend fire. Chaos Studio lights a real one. A shut-down VM really shuts down and a Cosmos DB failover really fails over, so the abort rule and the identity's RBAC scope are not paperwork.

The service has three building blocks in the classic model:

- **Targets and capabilities.** You onboard a resource, such as an AKS cluster or a VM scale set, as a **target**, and enable only the **capabilities** (faults) you allow on it. Nothing can be attacked unless it was onboarded first.
- **Faults.** **Service-direct** faults act through the Azure control plane, for example shutting down a VM or failing over Cosmos DB. **Agent-based** faults run inside a VM through the Chaos agent, for example CPU pressure or killing a process. AKS faults use **Chaos Mesh** in the cluster.
- **Experiments.** An experiment is a sequence of **steps** and parallel **branches** of faults with durations, run by the experiment's **managed identity**. That identity needs RBAC on each target, so the blast radius is limited by permissions, not just by good intentions.

What's new and what's not, as of late 2026:

| Item | Status |
|---|---|
| Chaos Studio as a service | **Not retiring.** |
| **Workspaces and scenarios** | **Generally available** (preview from July 2026; GA per Learn, November 2026). The Chaos Studio extension for AKS is still in preview. A newer way to organise chaos work: scenarios package fault sequences, and workspaces group them with their targets. Shape only — check the current docs for the resource model. |
| `az chaos` CLI | **Preview** (July 2026). |
| Classic **experiments** | Still work, but get **critical fixes only**. |
| GA of workspaces and scenarios | Reported for "late 2026" by secondary sources; unconfirmed, so check the current docs. |

> **Watch out!** "Critical fixes only" is a signal, not a deadline. Build your first game days on classic experiments if that's what's GA in your region, but keep them in code so you can move them to workspaces and scenarios when those reach GA, without rebuilding them by hand.

#### When to use it and when not

Use Chaos Studio when:

- you've designed for resilience (zones, retries, circuit breakers, failover) and need **evidence** that it works, for yourself or for an auditor;
- you run regular **game days** and want them repeatable and in code;
- you want to **validate alerts and runbooks**: does the right person get paged within five minutes when a zone loses its instances?

Don't use it when:

- you have **no steady-state metric**. If you can't say what "healthy" looks like in numbers, you can't tell whether the experiment hurt anything. Build the SLOs first;
- you have **no abort condition**. Every experiment needs a stop rule and a person watching it;
- the system is a **single point of failure by design**. Chaos will only confirm what you already know. Fix the design first.

Chaos Studio vs the alternatives:

| Option | When it fits |
|---|---|
| Chaos Studio | Azure-native faults with RBAC-limited blast radius, experiments as Azure resources |
| Chaos Mesh or LitmusChaos alone | Kubernetes-only teams that want everything in-cluster; Chaos Studio uses Chaos Mesh for AKS anyway |
| Load testing (Azure Load Testing) | Proves capacity, not failure handling. Run it *with* chaos for the best game days |
| Manual "unplug it" drills | Fine for a first session; not repeatable, not auditable |

> **Boundary check:** an experiment proves behaviour for the faults Chaos Studio can inject on the targets it supports, at that load, on that day. It can't fault what isn't in its library, such as Container Apps today. A staging environment smaller than production can pass while production fails, so a pass is evidence, not a guarantee.

**Edge cases and exceptions:**

- **Autoscale hides the result.** The scale set may replace the lost zone's capacity within minutes, so "no impact" could mean the zones are independent or that autoscale was fast. Record what autoscale did, and decide which of the two you're testing.
- **Alert suppression during the drill.** An alert processing rule that mutes alerts in a maintenance window also mutes them on game day. Don't run experiments inside suppression windows: whether the page arrives is part of the test.
- **Cancel before you yank.** Cancelling an experiment ends the fault through the service. Removing the identity's role is the last-resort brake, and it can leave resources in the faulted state for you to restore by hand. Check the current docs for each fault's clean-up behaviour.
- **Shared staging.** Another team's load test in the same hour turns your clean result into noise. Book game days on a shared calendar.

#### Production configuration checklist

| Area | HorizonCloud standard |
|---|---|
| Where to run | Staging first, always. Production only with a written hypothesis, an abort condition, a named person watching, and a change record. |
| Targets | Onboard only the resources in scope, and enable only the capabilities you intend to use. No "enable all faults" on production clusters. |
| Identity | One **user-assigned managed identity per experiment family**, with the narrowest role on each target. Removing that role assignment is the emergency brake. |
| Networking | AKS faults on private clusters need network access to the cluster API; check the current docs for VNet injection. Agent-based faults need the agent to reach the Chaos Studio endpoints. |
| Observability | Annotate dashboards with experiment start and stop times. Check that alerts fire during the experiment. If they don't, the experiment found a real gap. |
| Experiments as code | Experiments in Bicep in the platform repo; runs triggered from the pipeline for staging, manually for production. |
| Cost traps | Little direct cost, but faults that trigger **autoscale** or **failover** cost money and data transfer. Long-running stress faults on large pools. |

#### Reference architecture

```mermaid
flowchart LR
  ENG["SRE on game day<br/>hypothesis and abort rule"]
  subgraph chaos["Azure Chaos Studio"]
    EXP["Experiment<br/>zone shutdown then failover"]
    MI["Managed identity<br/>least privilege"]
  end
  subgraph target["Staging"]
    VMSS["Virtual Machine Scale Sets<br/>transcode farm"]
    COSMOS["Azure Cosmos DB"]
  end
  AI["Application Insights"]
  GRAF["Azure Managed Grafana<br/>steady-state SLIs"]
  ALERT["Azure Monitor<br/>alerts"]
  ENG -->|"start or cancel"| EXP
  EXP --> MI
  MI -->|"shut down zone 1"| VMSS
  MI -->|"failover fault"| COSMOS
  VMSS --> AI
  AI --> GRAF
  AI --> ALERT
  ALERT -->|"page"| ENG
```

The game-day loop that HorizonCloud runs every month:

```mermaid
stateDiagram-v2
  [*] --> Hypothesis
  Hypothesis --> SteadyState: define SLIs and abort rule
  SteadyState --> Inject: SLIs normal for 15 minutes
  Inject --> Observe: fault running
  Observe --> Abort: abort rule breached
  Observe --> Recover: fault duration ends
  Abort --> Recover: cancel experiment
  Recover --> Learn: compare to hypothesis
  Learn --> [*]
```

#### Worked example: the transcode zone-down game day, minute by minute

Hypothesis: "Losing zone 1 slows the queue but loses no jobs." Abort rule: any job that fails without being retried, or a queue age above 45 minutes. Steady state: fewer than 50 queued jobs and a p95 transcode time of about 12 minutes. All numbers are illustrative.

| Time | What happens | What the team watches |
|---|---|---|
| 14:00 | Steady state confirmed for 15 minutes | Queue depth 38, no failed jobs |
| 14:15 | Experiment starts: zone 1 instances shut down gracefully | A third of the farm disappears |
| 14:17 | Queue depth climbs to 140 | Jobs from zone 1 return to the queue from their checkpoints |
| 14:19 | Autoscale adds instances in zones 2 and 3 | Capacity recovering |
| 14:24 | "Transcode queue age above 20 minutes" alert fires | Pages arrive, but on the Shop rota, not Learn's |
| 14:25 | Fault duration ends, zone 1 restarts | Scale-in follows a few minutes later |
| 14:40 | Queue back to steady state | Zero jobs lost |

The hypothesis held. The finding was the alert: it fired nine minutes after the fault started and paged the wrong team. That's a typical game-day result. The architecture was fine; the human wiring around it wasn't.

#### Configure it

HorizonCloud's year-one targets are what it actually runs: the transcoding scale set, Cosmos DB and Key Vault. At the time of writing, Chaos Studio's fault library has **no Container Apps target**, so the Shop's Container Apps are tested on game day by restarting replicas from a script (see the war story). Check the current fault library before assuming that's still true.

Onboard the staging scale set as a target, enable one capability, and give the experiment identity access. This is **shape only — check the current API version and capability names**:

```bash
VMSS_ID=$(az vmss show -n vmss-horizon-transcode-stg-uks -g rg-horizon-learn-stg-uks --query id -o tsv)

# Onboard the scale set as a service-direct target, then enable the shutdown capability
az rest --method put \
  --url "https://management.azure.com${VMSS_ID}/providers/Microsoft.Chaos/targets/Microsoft-VirtualMachineScaleSet?api-version=2024-01-01" \
  --body '{"properties":{}}'

az rest --method put \
  --url "https://management.azure.com${VMSS_ID}/providers/Microsoft.Chaos/targets/Microsoft-VirtualMachineScaleSet/capabilities/Shutdown-2.0?api-version=2024-01-01" \
  --body '{"properties":{}}'

# The experiment's identity needs a role on the scale set, and nothing wider.
# Check the current docs for the role each fault requires.
az role assignment create \
  --assignee <chaos-identity-principal-id> \
  --role "Virtual Machine Contributor" \
  --scope "$VMSS_ID"
```

```bicep
// Classic experiment. Shape only — check the current API version, fault URN and filter syntax.
// Workspaces and scenarios (GA since November 2026) use a different resource model.
resource zoneDown 'Microsoft.Chaos/experiments@2024-01-01' = {
  name: 'exp-horizon-transcode-zonedown-stg'
  location: 'uksouth'
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${chaosIdentity.id}': {} }
  }
  properties: {
    selectors: [
      {
        type: 'List'
        id: 'transcodeZone1'
        targets: [
          {
            type: 'ChaosTarget'
            id: '${vmss.id}/providers/Microsoft.Chaos/targets/Microsoft-VirtualMachineScaleSet'
          }
        ]
        filter: {
          type: 'Simple'
          parameters: { zones: [ '1' ] }
        }
      }
    ]
    steps: [
      {
        name: 'Shut down zone 1 of the transcode farm'
        branches: [
          {
            name: 'zone-1'
            actions: [
              {
                type: 'continuous'
                name: 'urn:csci:microsoft:virtualMachineScaleSet:shutdown/2.0'
                duration: 'PT10M'
                selectorId: 'transcodeZone1'
                parameters: [
                  { key: 'abruptShutdown', value: 'false' }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
}
```

The hypothesis for this one: losing a third of the farm slows the transcode queue but loses no jobs, because work is checkpointed and the scale set refills the other two zones. When the first cluster arrives in year two, the same pattern extends to AKS through the Chaos Mesh target, and `stock-api` replicas can then be killed from the experiment itself.

#### Field notes

**War story.** HorizonCloud's first game day restarted one stock-api replica every two minutes for ten minutes in staging, from a script, because Chaos Studio had no Container Apps fault to do it. The hypothesis was "no visible errors, because there are three replicas behind a readiness probe". The result was a 4% error rate for the whole ten minutes. The readiness probe checked only that the process was up, not that its database connection pool was warm, so new replicas took traffic before they could serve it. The fix took one line in the probe. Finding it in staging on a Tuesday cost nothing; finding it on Black Friday would have cost real orders.

> **Interview check:** What limits the blast radius of a Chaos Studio experiment? **Answer:** Targets and capabilities must be onboarded explicitly, and the experiment's managed identity can only fault resources it has RBAC on; removing that role is the emergency brake.

> **Mini-challenge:** Mangesh proposes running the zone-down experiment in production at 09:00 on Black Friday, "because that's when it matters". Rasika says no. Kaustubh asks you to settle it. What do you recommend?
>
> <details><summary>Answer</summary>
>
> Not on the peak day. On Black Friday you need every bit of spare capacity, and a failed experiment costs real orders. The right sequence: pass in staging, then run once in production on a quiet weekday morning at low traffic, with a written hypothesis, an abort rule, the on-call engineer watching and a change record. Then **freeze** experiments for the peak week. Mangesh's instinct is right, though: you need evidence the zones hold *at scale*. Combine the staging experiment with an Azure Load Testing run at Black Friday volume to get it safely.
>
> </details>

> 🔗 **Deep dive:** hypotheses, abort conditions and the game-day template are in [Blameless postmortems and chaos engineering](#sre-postmortems-chaos). Zone and region failover design is in [Zones, BCDR and composite SLAs](#az-bcdr).

### Azure App Configuration

#### What it is and the problem it solves

**In plain English:** App Configuration is one central list of settings and on/off switches that all your services read. Change a value there, and the apps pick it up within seconds, without a redeploy.

**Azure App Configuration** is a managed store for **application settings and feature flags**. Instead of baking settings into each container image or scattering them across dozens of app settings blades, every service reads its configuration from one place, filtered by **key prefix** and **label** (HorizonCloud uses labels for environments: `dev`, `stg`, `prod`). It adds four things that plain app settings don't have:

- **Feature flags**, with filters for percentage rollout, time windows and targeting of specific users or groups, read through the Microsoft Feature Management libraries.
- **Key Vault references.** A setting can hold a *pointer* to a Key Vault secret instead of the secret itself. The application resolves the pointer with **its own identity**; App Configuration never sees the secret value.
- **Dynamic refresh.** Apps can pick up changes without a restart, either by polling a sentinel key or by reacting to change events through Event Grid.
- **Snapshots**, which freeze a filtered set of key-values into an immutable, named version you can release and roll back.

**The everyday analogy:** a building's central control panel. Each room (service) used to have its own thermostat, light switches and door codes written on a sticky note (environment variables in the image). App Configuration is the panel in the facilities office: one place to change the temperature, a master switch per floor (feature flags), and a locked key cabinet next door (Key Vault) that the panel can point to but never opens itself.

Where the analogy breaks: a building panel switches the lights off instantly. An app only notices on its next refresh, so "off" really means "off within one refresh interval, replica by replica".

This is the service that would have saved HorizonCloud's Friday release. With the new discount code behind a feature flag, the fix is to flip one flag off. That takes seconds and needs no redeploy and no pipeline credentials.

**Tiers:**

| Tier | SLA | What it includes | Use it for |
|---|---|---|---|
| **Free** | None | Feature flags and snapshots, small quotas | Personal experiments |
| **Developer** | None | Feature flags and snapshots, more headroom than Free | Dev and test stores |
| **Standard** | Yes | Adds **Private Link, customer-managed keys, soft delete and geo-replication** | Production default |
| **Premium** | Yes | Everything in Standard, with higher scale; check the current docs for the extra features and quotas | High-traffic production |

Check the current docs for request quotas and storage limits per tier; they matter for chatty apps.

> **Aha!** The four production features (Private Link, CMK, soft delete and geo-replication) are exactly the ones a security review asks for. That makes the tier choice easy: if it's production, it's Standard or Premium. Free and Developer have no SLA at all.

#### When to use it and when not

Use App Configuration when:

- several services share settings, and you're tired of changing the same value in six places;
- you want **feature flags** for safe releases, kill switches, or gradual rollouts by percentage or audience;
- you want **one audited place** to see who changed which setting and when;
- you need settings that change **without a redeploy**.

Don't use it for:

- **secrets.** Store secrets in Key Vault and put a Key Vault *reference* in App Configuration;
- **large blobs** of data, such as product catalogues or ML models. It's a key-value store for configuration, not a database;
- **per-request lookups** in a hot path without caching. The providers cache and refresh for you; don't call the REST API on every request;
- **infrastructure parameters** that only your IaC reads, like SKU sizes. Those belong in Bicep parameter files or deployment stacks.

App Configuration vs its siblings:

| Need | Best fit |
|---|---|
| Secrets, keys and certificates | **Key Vault** ([Chapter 6](#azs-security)) |
| Settings and flags shared across services | **App Configuration** |
| Per-app environment variables for a single app | App Service or Container Apps app settings, with Key Vault references |
| Experimentation with metrics per variant | App Configuration **variant feature flags** with Application Insights telemetry; check the current docs for the experimentation feature status |

> **Boundary check:** a flag switches code paths; it can't undo the orders the bad path already wrote, and it only protects code written behind it. App Configuration is not a secret store or a database. Free and Developer have no SLA, so production must never depend on them.

**Edge cases and exceptions:**

- **Idle workers never refresh.** In ASP.NET Core, refresh is triggered by request activity through the middleware. A background worker with no HTTP requests must call `IConfigurationRefresher.TryRefreshAsync` on a timer.
- **The label you didn't select.** `.Select("Shop:*", "prod")` loads only keys labelled `prod`. A key written with no label silently doesn't apply. Select the no-label set first, then `prod` for overrides: later selects win.
- **Targeting needs a stable identity.** If anonymous shoppers have no stable ID, a 10% rollout can show a shopper the new discount on one request and the old one on the next. Use a basket or session ID as the targeting user.
- **The store is unreachable at startup.** Decide whether the app fails fast or starts on safe defaults, and configure the provider to match. A West Europe replica helps only if the provider is set up to use it.

#### Production configuration checklist

| Area | HorizonCloud standard |
|---|---|
| Tier | **Standard** for production (`appcs-horizon-prod-uks`). Developer for dev and staging stores. |
| Layout | One store per environment, not per service. Key prefixes per product (`Shop:`, `Learn:`, `Insights:`) and labels for region-specific overrides. |
| Networking | **Private Endpoint** in the hub, public network access **disabled**. Pipelines that write settings run on private runners or agents. |
| Identity | **Disable access keys** (local auth). Apps get **App Configuration Data Reader** through managed identity. Only the pipeline identity gets **App Configuration Data Owner**. Apps also need **Key Vault Secrets User** on the vaults their references point to. |
| Encryption | Customer-managed key from Key Vault where policy requires it (Standard and Premium only). |
| Protection | **Soft delete** with **purge protection** on production stores. |
| HA and DR | **Geo-replication**: a replica in West Europe (`appcs-horizon-prod-uks` with a `weu` replica). Providers can fail over to replicas automatically; check the current docs for your language's provider. |
| Releases | Settings changes go through Git and the pipeline. For a release, create a **snapshot** and point the app at it; roll back by pointing at the previous snapshot. |
| Feature flags | Every risky change ships behind a flag. Every flag has an owner and a removal date. Kill switches for payment, discount and AI features. |
| Cost traps | Apps that poll every second instead of using a sentinel key and a sensible refresh interval; one store per microservice; Premium for a store that serves three apps. |

> **Watch out!** A Key Vault reference fails *in the app*, at startup or refresh, not in App Configuration. If the app's identity lacks access to the vault, App Configuration happily returns the reference and the provider throws when it tries to resolve it. Test the reference path in staging with the real identity.

#### Reference architecture

```mermaid
flowchart LR
  subgraph spoke["Horizon Shop spoke"]
    APP["Azure Container Apps<br/>basket-api, managed identity"]
  end
  subgraph hub["Hub VNet"]
    PE1["Private Endpoint<br/>App Configuration"]
    PE2["Private Endpoint<br/>Key Vault"]
  end
  APPC["Azure App Configuration<br/>Standard, keys disabled"]
  REPL["Replica<br/>West Europe"]
  KV["Key Vault<br/>kv-horizon-shop-prod-uks"]
  GH["GitHub Actions<br/>Data Owner role"]
  EG["Event Grid<br/>change events"]
  APP -->|"1. read settings and flags"| PE1
  PE1 --> APPC
  APPC -->|"returns Key Vault URI"| APP
  APP -->|"2. resolve secret with own identity"| PE2
  PE2 --> KV
  APPC --> REPL
  GH -->|"settings from Git"| APPC
  APPC --> EG
```

How a feature flag kill switch works in practice:

```mermaid
sequenceDiagram
  participant O as On-call engineer
  participant C as App Configuration
  participant P as Provider in basket-api
  participant U as Shopper
  O->>C: set Checkout.NewDiscount to off
  C-->>O: change recorded with who and when
  P->>C: refresh check on sentinel key
  C-->>P: flag changed
  P->>P: reload flags in memory
  U->>P: POST /basket/discount
  P-->>U: old discount path, no error
```

#### Worked example: the Friday bug, replayed with a kill switch

The same discount bug, shipped two ways. The times are illustrative:

| Step | Month 9: code with no flag | After: code behind `Checkout.NewDiscount` |
|---|---|---|
| Who gets the new code | Every shopper at once | 10% of shoppers, by the targeting filter |
| Error alert fires | 16:02 | 16:02, with a tenth of the affected shoppers |
| Decision | Redeploy the previous release | Flip the flag off |
| Credentials needed | The pipeline's service principal secret, one copy expired | The on-call engineer's own Entra sign-in, with Data Owner on the store |
| Shoppers back on the old path | About 16:42 | About 16:05: each replica picks up the change on its next refresh, inside 30 seconds |
| Code changes needed to recover | A redeploy | None |

The bug still needed a proper fix on Monday. But the window in which shoppers could hit it shrank from 40 minutes to about three, and the blast radius from everyone to a tenth.

#### Configure it

```bash
# Production store: Standard tier, keys disabled, purge protection on
az appconfig create \
  --name appcs-horizon-prod-uks \
  --resource-group rg-horizon-platform-prod-uks \
  --location uksouth \
  --sku Standard \
  --disable-local-auth true \
  --enable-purge-protection true

# A Key Vault reference: App Configuration stores only the secret's URI
az appconfig kv set-keyvault \
  --name appcs-horizon-prod-uks \
  --key Shop:Payments:PartnerApiKey \
  --label prod \
  --secret-identifier https://kv-horizon-shop-prod-uks.vault.azure.net/secrets/payments-partner-key \
  --auth-mode login

# A feature flag with a targeting filter for a 10% rollout
az appconfig feature set \
  --name appcs-horizon-prod-uks \
  --feature Checkout.NewDiscount \
  --label prod \
  --auth-mode login

az appconfig feature filter add \
  --name appcs-horizon-prod-uks \
  --feature Checkout.NewDiscount \
  --label prod \
  --filter-name Microsoft.Targeting \
  --filter-parameters Audience='{"DefaultRolloutPercentage":10}' \
  --auth-mode login
```

```bicep
// Shape only — check the current API version
resource appcs 'Microsoft.AppConfiguration/configurationStores@2024-05-01' = {
  name: 'appcs-horizon-prod-uks'
  location: 'uksouth'
  sku: { name: 'standard' }
  properties: {
    disableLocalAuth: true
    publicNetworkAccess: 'Disabled'
    enablePurgeProtection: true
    softDeleteRetentionInDays: 7
  }
}

resource weuReplica 'Microsoft.AppConfiguration/configurationStores/replicas@2024-05-01' = {
  parent: appcs
  name: 'weu'
  location: 'westeurope'
}
```

Reading it from .NET, with Key Vault references and feature flags. The method names follow the current provider; **check the current docs** for your provider version:

```csharp
var credential = new DefaultAzureCredential();

builder.Configuration.AddAzureAppConfiguration(options =>
{
    options.Connect(new Uri("https://appcs-horizon-prod-uks.azconfig.io"), credential)
           .Select("Shop:*", "prod")
           .ConfigureKeyVault(kv => kv.SetCredential(credential)) // the app resolves secrets itself
           .ConfigureRefresh(refresh => refresh
               .Register("Shop:Sentinel", "prod", refreshAll: true)
               .SetRefreshInterval(TimeSpan.FromSeconds(30)))
           .UseFeatureFlags(flags => flags.Select("Checkout.*", "prod"));
});

builder.Services.AddAzureAppConfiguration();
builder.Services.AddFeatureManagement();

var app = builder.Build();
app.UseAzureAppConfiguration(); // the refresh middleware: without it, flags never reload
```

#### Field notes

**War story.** The first week HorizonCloud used Key Vault references, basket-api crashed on start in production but not in staging. In staging the app ran with a developer-assigned identity that had broad vault access. In production its managed identity had **App Configuration Data Reader** but nothing on Key Vault. App Configuration returned the reference, the provider tried to resolve it, and Key Vault said 403. Sanika Barve, the security engineer, added a deployment check: for every Key Vault reference in a store, the consuming app's identity must hold **Key Vault Secrets User** on that vault.

> **Interview check:** When App Configuration holds a Key Vault reference, who reads the secret? **Answer:** The application, with its own identity; App Configuration stores only the secret's URI and never sees the value.

> **Mini-challenge:** Sanika asks for the payment partner's API key to move out of a Container Apps secret and into App Configuration, "so everything's in one place". Mangesh runs `az appconfig kv set --key Shop:Payments:PartnerApiKey --value <the key>`. What's wrong, and what should he have run?
>
> <details><summary>Answer</summary>
>
> He stored the secret **value** in App Configuration. Anyone with App Configuration Data Reader can now read it, and it's in the store's change history too. The right command is `az appconfig kv set-keyvault` with the Key Vault secret's URI, as in the configuration above, plus **Key Vault Secrets User** for the app's identity on that vault. And because the value has been exposed, rotate the key with the payment partner. Deleting the key-value isn't enough.
>
> </details>

> 🔗 **Deep dive:** feature flags as a release strategy, and why deploy is not release, are in [Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code). Key Vault itself is covered in [Chapter 6](#azs-security) and, in depth, in [Managed identities and Key Vault](#sec-managed-identity).

## Delivery platform services

### Azure DevOps vs GitHub Actions

#### What it is and the problem it solves

**In plain English:** both are robots that carry code from a pull request to production. The hard part isn't the robot. It's what the robot is allowed to touch, and how it proves to Azure who it is.

Both are **delivery platforms**: they hold your code, build it, test it and deploy it to Azure. They overlap heavily, and most interview questions are really "which one, and how do you connect it to Azure safely?"

- **Azure DevOps** is a suite: **Boards** (work tracking), **Repos** (Git), **Pipelines** (CI/CD, YAML multi-stage or classic), **Artifacts** (package feeds) and **Test Plans** (manual and exploratory testing). Pipelines deploy through **service connections** and gate production with **environments** that carry **approvals and checks**.
- **GitHub** is a developer platform: repositories, pull requests, **GitHub Actions** for CI/CD, **GitHub Advanced Security** for code and secret scanning, packages and Copilot. Actions deploy through **OIDC federation** to Azure and gate production with **environments** that carry **required reviewers**, wait timers, branch rules and custom protection rules.

The problem both solve is the same: getting a change from a laptop to production **repeatably, with evidence**. The problem they *cause*, if set up carelessly, is also the same: a pipeline is a very privileged robot. HorizonCloud's expired secret, stored in three places, is the classic failure.

The modern answer is **workload identity federation**, which both platforms support. **The everyday analogy:** a hotel key card. The old way was to copy the master key (a client secret) and leave copies in drawers (pipeline variables, `.env` files). It never expires on its own schedule, or it expires at the worst moment, and anyone who finds a copy can walk in. The new way is that each time the pipeline arrives, it shows its booking (a short-lived **OIDC token** signed by GitHub or Azure DevOps, naming the exact repository, branch or environment). Entra ID checks the booking against a **federated identity credential** and hands over a key card (an Entra access token) that works for an hour. There is nothing to steal and nothing to rotate.

Where the analogy breaks: a hotel desk glances at your booking. Entra compares its exact wording, so a booking made out to a branch instead of an environment is refused, even when everything else is right.

What the fact sheet confirms about federation in 2026:

- **Federated identity credentials** work on **app registrations** and on **user-assigned managed identities**.
- Using a **managed identity as a federated credential** went GA on 2025-05-08, for single-tenant and cross-tenant scenarios without secrets.
- **Flexible federated identity credentials**, which allow wildcard claim matching for GitHub, GitLab and Terraform Cloud, are in preview: an early Entra blog post described them as GA, but the Learn page (updated September 2026) and Microsoft's February 2025 roundup both list them as preview.

#### When to use it and when not

There is no wrong answer between the two, only wrong reasons. The decision triggers HorizonCloud used:

| Signal | Leans to |
|---|---|
| Code already lives on GitHub; developers want PR checks, Copilot and Advanced Security in one place | **GitHub Actions** |
| Heavy use of **Azure Boards** and **Test Plans**, with regulated sign-off workflows already modelled there | **Azure DevOps** |
| Need for rich deployment **checks** (business hours, Azure Monitor alert query, invoke a REST API or Azure Function, required templates) without writing your own | **Azure DevOps** environments |
| Open-source or inner-source collaboration across many teams and organisations | **GitHub** |
| A mixed estate | Both can coexist: Azure Boards links to GitHub commits and PRs. But pick **one deployment system of record** per workload |

Microsoft continues to invest in both. GitHub is where most new developer-experience features appear; Azure DevOps remains supported. Check the current roadmaps before making a ten-year bet either way.

Anti-patterns, whichever you choose:

- **Client secrets** in pipeline variables or repository secrets for Azure access. Use OIDC.
- **One identity for every environment.** A dev workflow that can deploy to production is a breach waiting for a typo.
- **Contributor at subscription scope** for the deploy identity. Scope it to the resource groups it deploys.
- **Public runners deploying to private resources** by temporarily opening firewalls. Use private runners or agents instead.
- **Unpinned third-party actions** (`uses: some/action@main`). Pin to a full commit SHA.

> **Interview tip:** If asked "Azure DevOps or GitHub?", don't pick a side in the first sentence. Say: "Both support OIDC federation, environments and approvals, so the security model is the same. I choose based on where the code and the planning already live, and I keep one deployment system of record per workload." Then give the triggers.

> **Boundary check:** federation removes the stored secret, not the privilege. A compromised workflow that gets through the environment gate still receives a token with every permission its identity holds, for about an hour. Federation doesn't vet the code being deployed, either. That's the job of reviews, required checks and pinned actions.

**Edge cases and exceptions:**

- **Pull requests from forks.** Workflows triggered by fork pull requests don't get write permissions such as `id-token: write` by default. That's protection; don't work around it with `pull_request_target`.
- **Renaming or transferring the repository.** The subject contains the owner and repository name, so the federated credential stops matching. Update the credential in the same change.
- **Approvals during an incident.** If reviewers can't approve their own runs, a lone on-call engineer can't ship the rollback at 02:00. Roster two people who can approve production.
- **Long jobs outlive the token.** The Entra access token lasts about an hour. A deploy that runs longer can fail partway through. Split the job, or log in again before the long step; check the current `azure/login` docs.

#### Production configuration checklist

| Area | GitHub Actions | Azure Pipelines |
|---|---|---|
| Azure authentication | `azure/login` with **OIDC** (`permissions: id-token: write`). No `AZURE_CREDENTIALS` secret. | **Service connection** using **workload identity federation**. No secret-based service connections. |
| Identity design | One **user-assigned managed identity** per repo and environment (`id-horizon-shop-deploy-prod`), with a federated credential whose subject names the **environment**, for example `repo:horizoncloud/horizon-shop:environment:production`. | One service connection per environment, backed by its own identity. Restrict which pipelines may use it. |
| RBAC | Narrowest role at **resource-group** scope. Role assignments for data planes (Key Vault, App Configuration) only where the pipeline really writes them. | Same. |
| Production gate | **Environment** `production` with **required reviewers**, deployment branch rule `main` only, and an optional wait timer. | **Environment** `production` with **approvals**, branch control, business-hours and required-template checks. Put approvals on the service connection too. |
| Runners / agents | GitHub-hosted runners for build. Self-hosted or private-networked runners for deploys to private endpoints; check the current docs for Azure private networking for hosted runners. | Microsoft-hosted agents for build. Self-hosted agents or Managed DevOps Pools in your VNet for deploys; check the current docs for Managed DevOps Pools status. |
| Supply chain | Pin actions by SHA. Minimal `GITHUB_TOKEN` permissions per job. Dependabot and secret scanning. Artifact attestations where you need provenance. | Pin task major versions. Use YAML templates with `extends` and a required-template check. |
| Secrets in pipelines | None for Azure. Anything else from Key Vault at runtime. | Same; variable groups linked to Key Vault if needed. |
| Cost traps | Large runners left as default; matrix builds that fan out 40 jobs per PR; artifact retention left at maximum. | Parallel job purchases sized for peak; self-hosted agent VMs running all night. |

#### Reference architecture

```mermaid
flowchart LR
  DEV["Developer<br/>pull request"]
  subgraph gh["GitHub"]
    REPO["horizon-shop repo<br/>rulesets, required checks"]
    CI["GitHub Actions<br/>build, test, scan"]
    ENV["Environment: production<br/>required reviewers"]
    RUN["Private runner<br/>in the spoke VNet"]
  end
  ENTRA["Microsoft Entra ID<br/>federated credential"]
  MI["User-assigned managed identity<br/>id-horizon-shop-deploy-prod"]
  ACR["Azure Container Registry"]
  ACA["Azure Container Apps"]
  APPC["Azure App Configuration"]
  DEV --> REPO
  REPO --> CI
  CI -->|"push image"| ACR
  CI --> ENV
  ENV -->|"approved"| RUN
  RUN -->|"OIDC token exchange"| ENTRA
  ENTRA --> MI
  MI -->|"deploy revision"| ACA
  MI -->|"publish settings"| APPC
```

What actually happens during the OIDC exchange:

```mermaid
sequenceDiagram
  participant J as Deploy job
  participant G as GitHub OIDC provider
  participant E as Microsoft Entra ID
  participant A as Azure Resource Manager
  J->>G: request ID token, audience api://AzureADTokenExchange
  G-->>J: signed JWT, sub = repo and environment
  J->>E: exchange JWT for access token, client ID of the identity
  E->>E: match issuer, subject and audience to the federated credential
  E-->>J: Entra access token, about 1 hour
  J->>A: deploy with bearer token
  A-->>J: 200 OK, scoped by RBAC
```

#### Worked example: the Friday rollback, replayed with OIDC

Suppose the discount bug had shipped without a flag. Here is the rollback, before and after the move to federation. The times are illustrative:

| Step | Month 9: secret-based service principal | After: OIDC and a `production` environment |
|---|---|---|
| Start the rollback | Re-run the release for the previous build | Re-run the deploy job with the previous image tag, the Git SHA |
| Authenticate to Azure | Secret copy 1 has expired: fail. Find copy 2, update it, retry | The job requests an OIDC token, and Entra matches the `environment:production` subject |
| Approval | None: anyone with pipeline rights could deploy | A second on-call reviewer approves in GitHub |
| Deploy | Container Apps revision updated | Container Apps revision updated |
| Total | About 40 minutes | About 8 minutes |

Federation didn't just remove a secret. It removed the step that failed under pressure, and it added an approval that leaves evidence for the next audit.

#### Configure it

Create the deploy identity and its federated credential for the GitHub `production` environment, then scope its role:

```bash
az identity create \
  --name id-horizon-shop-deploy-prod \
  --resource-group rg-horizon-platform-prod-uks \
  --location uksouth

az identity federated-credential create \
  --name gh-horizon-shop-production \
  --identity-name id-horizon-shop-deploy-prod \
  --resource-group rg-horizon-platform-prod-uks \
  --issuer https://token.actions.githubusercontent.com \
  --subject repo:horizoncloud/horizon-shop:environment:production \
  --audiences api://AzureADTokenExchange

PRINCIPAL_ID=$(az identity show -n id-horizon-shop-deploy-prod \
  -g rg-horizon-platform-prod-uks --query principalId -o tsv)

az role assignment create \
  --assignee-object-id "$PRINCIPAL_ID" \
  --assignee-principal-type ServicePrincipal \
  --role "Contributor" \
  --scope /subscriptions/<sub-id>/resourceGroups/rg-horizon-platform-prod-uks   # where basket-api lives
```

```bicep
// Shape only — check the current API version
resource deployId 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-horizon-shop-deploy-prod'
  location: 'uksouth'
}

resource ghProd 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: deployId
  name: 'gh-horizon-shop-production'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    subject: 'repo:horizoncloud/horizon-shop:environment:production'
    audiences: [ 'api://AzureADTokenExchange' ]
  }
}
```

The GitHub Actions deploy job. The client, tenant and subscription IDs are **not secrets**; they are stored as environment variables:

```yaml
jobs:
  deploy-prod:
    runs-on: [self-hosted, horizon-prod-uks]
    environment: production          # required reviewers gate this job
    permissions:
      id-token: write                # allow the OIDC token request
      contents: read
    steps:
      - uses: actions/checkout@<full-commit-sha>
      - uses: azure/login@<full-commit-sha>
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - run: |
          az containerapp update \
            --name basket-api \
            --resource-group rg-horizon-platform-prod-uks \
            --image crhorizonproduks.azurecr.io/shop/basket-api:${{ github.sha }}
```

The Azure Pipelines equivalent uses a workload-identity-federation service connection and an environment with approvals. The issuer and subject that Azure DevOps presents are generated when you create the service connection; they look like `https://vstoken.dev.azure.com/<organisation-id>` and `sc://<organisation>/<project>/<service-connection>`. **Shape only — check the current docs**:

```yaml
stages:
  - stage: Prod
    jobs:
      - deployment: DeployShop
        environment: horizon-shop-production   # approvals and checks live here
        pool: horizon-prod-uks-agents          # self-hosted or Managed DevOps Pool
        strategy:
          runOnce:
            deploy:
              steps:
                - task: AzureCLI@2
                  inputs:
                    azureSubscription: sc-horizon-shop-prod-wif   # federated, no secret
                    scriptType: bash
                    scriptLocation: inlineScript
                    inlineScript: |
                      az containerapp update -n basket-api \
                        -g rg-horizon-platform-prod-uks \
                        --image crhorizonproduks.azurecr.io/shop/basket-api:$(Build.SourceVersion)
```

> **Watch out!** The federated credential's **subject must match exactly**. A job without `environment: production` presents a subject ending in `ref:refs/heads/main`, not `environment:production`, and Entra rejects it with a "no matching federated identity record" error. That is the system working: only jobs that passed the production gate can get production tokens.

#### Field notes

**War story.** After moving to OIDC, HorizonCloud's first production deploy failed with exactly that subject mismatch. Mangesh had created the federated credential for `ref:refs/heads/main`, which would have let *any* workflow on main deploy to production, approved or not. The failure exposed the gap. Rasika's standard now says: production federated credentials name the **environment**, never the branch, and the environment carries the required reviewers. The expired-secret rollback problem from the business problem disappeared, because there was no secret left to expire.

> **Interview check:** Why should a production federated credential's subject name the GitHub environment rather than the main branch? **Answer:** Because only jobs that run in the `production` environment have passed its required reviewers, so the token can't be obtained by an unapproved workflow on main.

> **Mini-challenge:** Spot the bug. A new deploy job has `environment: production` and a job-level `permissions:` block containing only `contents: read`. It fails at the `azure/login` step with an error about the OIDC token. The federated credential is correct. What's missing?
>
> <details><summary>Answer</summary>
>
> `id-token: write`. A job-level `permissions` block replaces the defaults, so the job is no longer allowed to request an OIDC token from GitHub. Add `id-token: write` next to `contents: read`, as in the deploy job above. Nothing else should change: don't add a client secret "to get it working".
>
> </details>

> 🔗 **Deep dive:** secretless CI/CD with federated identities is built end to end in [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation), with a full plan-approve-apply workflow in [GitHub Actions: Terraform with OIDC, plan, approval, apply](#az-iac/h-github-actions-terraform-with-oidc-plan-approval-apply). Deployment strategies and DORA metrics are in [CI/CD: the conveyor belt](#services-deployments/h-ci-cd-the-conveyor-belt). Evaluation gates for AI releases are in [CI/CD eval gates and safe rollouts](#llmops-cicd-gates), and pipeline security in [Secure SDLC and incident response](#sec-devsecops).

## Decision matrix for this chapter

The services in this chapter are rarely "either/or". The skill is knowing which question each one answers and which signal or change belongs where.

| Question you're asking | First choice | Runner-up | Why |
|---|---|---|---|
| "Why was *this* request slow?" | Application Insights | Log Analytics joins | End-to-end transaction view with one trace ID |
| "What's the p99 latency trend per route?" | Managed Prometheus (histograms) | Application Insights metrics | Cheap time series, PromQL, 18-month retention |
| "Is the AKS node pool healthy?" | Managed Prometheus plus Container insights logs | Self-hosted Prometheus | Metrics in the Azure Monitor workspace, events and stdout in Log Analytics |
| "Show ops and platform teams one view" | Azure Managed Grafana (Standard) | Azure Monitor workbooks | Mixed sources, shared folders, dashboards as code |
| "Keep audit logs for a year cheaply" | Log Analytics, Auxiliary / Lake plan | Storage Account via diagnostic settings | Queryable when needed; no alerts on that table |
| "Cut verbose logs before we pay for them" | DCR transformation | Basic plan | Data you drop never bills; Basic still bills ingestion |
| "Prove failover really works" | Azure Chaos Studio | Manual drills | Repeatable, RBAC-limited, in code |
| "Turn a broken feature off in seconds" | App Configuration feature flag | Redeploy | No pipeline, no credentials, audited |
| "Share settings across 12 services" | App Configuration with labels | App settings per service | One source of truth, dynamic refresh |
| "Give a setting a secret value" | Key Vault reference in App Configuration | Secret in app settings | App resolves it with its own identity |
| "Deploy to Azure without stored secrets" | OIDC federation (either platform) | Secret-based service principal | Short-lived tokens, nothing to rotate |
| "Gate production deploys" | GitHub environment with required reviewers, or Azure DevOps environment with approvals and checks | Manual process | Evidence, and the federated subject ties tokens to the gate |

The signal map that keeps the bill sane:

```mermaid
flowchart TD
  S{"What kind of signal?"}
  T["Per-request traces<br/>and exceptions"]
  M["Numeric time series"]
  L["Log lines and events"]
  AUD["Audit and compliance logs"]
  APPI["Application Insights"]
  PROM["Azure Monitor workspace<br/>managed Prometheus"]
  LA1["Log Analytics<br/>Analytics or Basic plan"]
  LA2["Log Analytics<br/>Auxiliary / Lake plan"]
  DROP["Drop in the DCR"]
  S --> T
  S --> M
  S --> L
  S --> AUD
  T --> APPI
  M --> PROM
  L -->|"needed in incidents"| LA1
  L -->|"noise"| DROP
  AUD --> LA2
```

How the status of these services has moved, so you can date any blog post you read:

```mermaid
timeline
  title Observability and delivery service changes
  2023-05-23 : Managed Prometheus GA
  2024-02-29 : Classic Application Insights retired
  2025-05-08 : Managed identity as federated credential GA
  2025-09-30 : Application Insights Java 2.x retired
  2026-02 : Application Insights .NET SDK 3.x announced
  2026-03 : Grafana 12 available in Managed Grafana
  2026-07 : Chaos Studio workspaces and scenarios preview
  2026-09 : Microsoft OpenTelemetry Distro recommended for new apps
  2027-03-31 : Managed Grafana Essential fully deprecated
```

> **Mini-challenge:** Horizon Learn wants to keep every video-player error log for 13 months for a dispute process, alert when the error rate passes 2%, and keep the bill flat. Design it with the services in this chapter.

<details><summary>Answer</summary>

Emit a player error **counter** as an OpenTelemetry metric through Application Insights and alert on the rate with an Azure Monitor metric alert. Metrics can alert and they're cheap. (When managed Prometheus runs in year two, a Prometheus rule group does the same job, with 18 months of retention built in.) Send the raw error **log lines** to a Log Analytics table on the **Auxiliary / Lake** plan with long-term retention for the dispute process. The alert doesn't depend on that table, so the plan's lack of alerting doesn't matter. Use a DCR to drop debug-level player logs entirely. Document that the error-rate alert lives on the metric, so nobody later "fixes" the plan and breaks the alert.

</details>

### Production checklist

A one-page summary of everything above, in the order Rasika's platform review walks through it:

**Telemetry**

- [ ] One Log Analytics workspace per region and environment; separate workspaces only for real boundaries.
- [ ] Every table has a deliberate plan: Analytics (alerted or incident-critical), Basic (searched occasionally), Auxiliary / Lake (audit, no alerts).
- [ ] DCR transformations drop noise and mask personal data before storage.
- [ ] Diagnostic settings applied by Azure Policy, to resource-specific tables, with chosen categories.
- [ ] AMPLS with a hub Private Endpoint; public ingestion and query disabled once all sources are private.
- [ ] Application Insights is workspace-based, one resource per product and environment, local auth disabled, ingestion via managed identity.
- [ ] One telemetry SDK per process: Microsoft OpenTelemetry Distro for new .NET, Node.js and Python; Azure Monitor distro for Java and existing users; .NET SDK 3.x for classic 2.x upgrades.
- [ ] Managed Prometheus on every AKS and Arc cluster into a regional Azure Monitor workspace, with cardinality reviewed monthly.
- [ ] Managed Grafana on **Standard**, private, with a managed identity and Entra-group roles; no Essential instances left.

**Resilience and configuration**

- [ ] Chaos experiments in code, staging first, with hypothesis, abort rule and an identity scoped to the targets.
- [ ] Classic experiments tracked for migration to workspaces and scenarios once those reach GA.
- [ ] App Configuration on Standard or Premium for production: Private Endpoint, keys disabled, purge protection, geo-replica.
- [ ] Every risky change behind a feature flag, with an owner and a removal date.
- [ ] Every Key Vault reference has a matching Key Vault Secrets User assignment for the consuming app.

**Delivery**

- [ ] No client secrets for Azure access in any pipeline: OIDC or workload identity federation only.
- [ ] One deploy identity per repo and environment; production subjects name the environment, not the branch.
- [ ] Production environments carry required reviewers or approvals and checks.
- [ ] Deploys to private resources run on private runners or agents.
- [ ] Third-party actions pinned by SHA; minimal token permissions per job.

## Check your understanding

1. A team moves its biggest table to the Auxiliary / Lake plan. Name the one thing that silently stops working.

<details><summary>Answer</summary>

Log alerts on that table. Auxiliary / Lake tables don't support alerts. Keep alerted tables on Analytics, or move the alert to a metric.

</details>

2. What happens if the production workspace's daily cap is reached in the middle of an incident?

<details><summary>Answer</summary>

Billable ingestion stops until the daily reset, so the incident's logs and the log alerts built on them go dark. Use caps in dev and test; use an ingestion alert in production.

</details>

3. Why is a `user_id` label on a Prometheus metric a cost problem, and where does per-user detail belong?

<details><summary>Answer</summary>

Every distinct label value creates new series, and ingestion is billed on samples, so the bill grows with the user count. Per-user detail belongs in traces and logs.

</details>

4. The discount bug is live. Do you flip the flag or roll back the release first, and what can neither undo?

<details><summary>Answer</summary>

Flip the flag: seconds, no pipeline. Then fix forward or roll back calmly. Neither undoes orders the bad path already wrote; those need a data fix.

</details>

5. A chaos experiment passes in staging. Can you tell the insurer production is resilient to a zone loss?

<details><summary>Answer</summary>

Not on that alone. It's evidence for that fault at staging's size and load. Run it once in production at low traffic, and combine it with a load test, before you claim it.

</details>

6. Why does HorizonCloud's production federated credential name the GitHub environment rather than the `main` branch?

<details><summary>Answer</summary>

Only jobs in the `production` environment have passed its required reviewers. A branch subject would let any workflow on `main` obtain a production token, approved or not.

</details>

## Key takeaways

1. **Azure Monitor is a family, Log Analytics is the log store**, and the **table plan** plus the **DCR** decide most of the bill. Auxiliary / Lake tables can't alert.
2. **Application Insights is workspace-based only.** New .NET, Node.js and Python apps use the **Microsoft OpenTelemetry Distro**; Java and existing users stay on the **Azure Monitor OpenTelemetry Distro**; classic .NET 2.x moves to **SDK 3.x**. Never run two SDKs in one process.
3. **Metrics go to an Azure Monitor workspace** through managed Prometheus, with 18-month retention. Labels with IDs in them are the cardinality trap.
4. **Managed Grafana Essential is deprecated.** Standard (X1 or X2) is the only tier for new work.
5. **Chaos Studio is alive**: workspaces and scenarios are now generally available, classic experiments get critical fixes only. Blast radius is limited by onboarding and RBAC.
6. **App Configuration** holds settings and flags, **points at** Key Vault for secrets, and needs **Standard or Premium** for Private Link, CMK, soft delete and geo-replication.
7. **Azure DevOps vs GitHub Actions** is a question of where code and planning live. The security model is the same: **OIDC federation, environments and approvals**, one identity per environment.

## Sources

- Azure Monitor OpenTelemetry enablement (Microsoft OpenTelemetry Distro and Azure Monitor Distro): https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable
- Migrate from Application Insights classic SDKs to OpenTelemetry: https://learn.microsoft.com/azure/azure-monitor/app/migrate-to-opentelemetry
- Announcing Application Insights SDK 3.x for .NET: https://techcommunity.microsoft.com/blog/azureobservabilityblog/announcing-application-insights-sdk-3-x-for-net/4493988
- Classic Application Insights retirement: https://azure.microsoft.com/updates/we-re-retiring-classic-application-insights-on-29-february-2024
- OTLP ingestion into Azure Monitor: https://learn.microsoft.com/en-us/azure/azure-monitor/fundamentals/opentelemetry-protocol-ingestion
- Log Analytics table plans: https://learn.microsoft.com/en-us/azure/azure-monitor/logs/logs-table-plans
- Data collection transformations: https://learn.microsoft.com/en-us/azure/azure-monitor/essentials/data-collection-transformations
- Azure Monitor pricing: https://azure.microsoft.com/pricing/details/monitor/
- Azure Monitor managed service for Prometheus: https://learn.microsoft.com/azure/azure-monitor/metrics/prometheus-metrics-overview
- Azure Managed Grafana overview: https://learn.microsoft.com/azure/managed-grafana/overview
- Introducing Azure Managed Grafana 12: https://techcommunity.microsoft.com/blog/azureobservabilityblog/introducing-azure-managed-grafana-12/4500673
- Chaos Studio workspaces and scenarios (Message Center AZ567184): https://mc.merill.net/message/AZ567184
- Azure Workbooks overview: https://learn.microsoft.com/azure/azure-monitor/visualize/workbooks-overview
- Azure App Configuration FAQ (tiers and features): https://learn.microsoft.com/azure/azure-app-configuration/faq
- Workload identity federation across tenants without secrets (GA): https://devblogs.microsoft.com/identity/access-cloud-resources-across-tenants-without-secrets-ga/
- Flexible federated identity credentials: https://learn.microsoft.com/entra/workload-id/workload-identities-flexible-federated-identity-credentials
- Azure SRE Agent GA announcement: https://techcommunity.microsoft.com/blog/appsonazureblog/announcing-general-availability-for-the-azure-sre-agent/4500682
