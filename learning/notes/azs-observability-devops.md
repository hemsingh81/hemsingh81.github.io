---
title: Chapter 7 · Observability, DevOps and developer platform services
track: Azure Services Field Guide
date: 2026-12-02
summary: How HorizonCloud chooses and sets up Azure Monitor, Log Analytics, Application Insights, Managed Grafana, managed Prometheus, Chaos Studio, App Configuration, Azure DevOps and GitHub Actions. It gives production checklists, reference designs and Bicep for each one.
---

Eleven people sit on one call, and they have one question. They get four different answers, and each person has a log to prove theirs. After this chapter, you can follow one request through every service. You can choose which logs to pay for, and release a change that you can take back.

## Learning objectives

After reading this page, you'll be able to:

- Explain logs, metrics and traces, and where each goes on Azure.
- Control the cost of log data.
- Use chaos testing and central configuration safely.
- Release with Azure DevOps or GitHub Actions without stored secrets.

## In short

Every service you have met so far in this track does work. The services in this chapter **watch the work, change the work safely and release the work**. There are three groups:

- **Telemetry services.** (Telemetry is data your systems send about their health.) **Azure Monitor** is the overall family, and **Log Analytics** is its log store. **Application Insights** shows traces (the path of one request), requests and dependencies (other services you call), on top of a Log Analytics workspace. **Azure Monitor managed service for Prometheus** stores metrics (numbers over time). **Azure Managed Grafana** draws dashboards from all of them.
- **Resilience and configuration services.** **Azure Chaos Studio** breaks things on purpose, in a controlled way. **Azure App Configuration** holds settings and feature flags (on/off switches for features), and points to Key Vault for secrets.
- **Release platform services.** **Azure DevOps** and **GitHub Actions** build, test and deploy. In 2026, the right way to connect either one to Azure is **workload identity federation (OIDC)**, a sign-in without stored passwords. Put **environments and approvals** in front of production.

These facts changed recently, and interviewers now expect you to know them:

1. Log Analytics tables have **three plans**: Analytics, Basic and **Auxiliary / Lake** (the new portal name for Auxiliary). **Data Collection Rules (DCRs)** decide what is collected. They can also change the data before you pay to store it.
2. Application Insights is **workspace-based only**. The old classic resources retired on 2024-02-29. For new .NET, Node.js and Python apps, Microsoft now recommends the **Microsoft OpenTelemetry Distro** (a ready-made package). Java stays on the **Azure Monitor OpenTelemetry Distro**.
3. The **Essential** tier of Azure Managed Grafana is **deprecated** (being retired). You cannot create new Essential workspaces, and it is fully deprecated by 2027-03-31. Use **Standard**.
4. Chaos Studio is **not** retiring. Its newer **workspaces and scenarios** model was a preview in July 2026. It is now generally available (Learn, November 2026). Classic experiments only get critical fixes.
5. App Configuration has four tiers. Only **Standard and Premium** have **Private Link, customer-managed keys, soft delete and geo-replication** (copies in other regions).

> **Aha!** Only the bill for observability (seeing what your system does) grows when things go *wrong*. An incident doubles your log volume just when nobody is watching the cost. So this chapter treats **cost controls as part of the production setup**, not as a later FinOps (cloud cost) job.

## Words you need

| Word | Simple meaning |
|---|---|
| Telemetry | Data a system sends about what it is doing |
| Log | A written record of one event |
| Metric | A number measured over time, such as CPU use |
| Trace | The path of one request through all your services |
| Workspace | A store where logs or metrics are kept |
| KQL | The query language for searching logs |
| Ingestion | Sending data into the store |
| Retention | How long data is kept |
| Alert | A warning sent when something is wrong |
| Pipeline | Automatic steps that build, test and release code |
| Deployment | Putting a new version into an environment |
| Feature flag | A switch that turns a feature on or off |
| OIDC federation | Sign-in by trust, with no stored password |
| Chaos experiment | Breaking something on purpose to test the system |

## The business problem

Thursday, 21:40, in the Manchester office. The load test (a test with a lot of fake traffic) graph on the big screen shows checkout at 6.1 seconds and still rising. Vikram has eleven people on a call.

"Which service is slow?" he asks. Four people answer, and they name four different services. Nobody is exactly wrong.

Each one is reading a different log in a different portal page, and no log mentions the others.

It is month 9 at HorizonCloud. Horizon Shop takes real money in the UK and the EU. Horizon Learn streams video courses. Horizon Insights has just released its first AI assistant. Then three things happen in two weeks.

**The Black Friday practice.** Vikram, the CTO, runs a load test on Horizon Shop. Checkout latency (waiting time) rises from about 400 ms to 6 seconds, and nobody can say why. The API on Azure Container Apps writes many logs, but the logs have no trace IDs (an ID that links one request's records).

The payment call, the stock call and the Service Bus step each have their own logs, and nobody can join them. After four hours the team finds the cause by guessing: a limit on the number of open database connections in the stock service.

**The log bill.** A few days later, Ashok, the FinOps analyst, points to the monitoring line on the bill. The monthly log cost (illustrative) has risen from about £900 to about £7,400. The cause is well-meant work.

In month 4, the team had an incident and no logs to explain it. So Amit turned on **every diagnostic setting on every resource**. He sent everything to one workspace on the Analytics plan, and turned on detailed container logs "so we never miss anything". There were no standards yet.

Amit did exactly what the portal suggested, and the platform allowed it.

**The Friday release.** On a Friday two weeks before Black Friday, a release changes the Horizon Shop basket service. A bug in the new discount code breaks checkout for 7% of users. Rolling back (returning to the old version) takes 40 minutes, because the only way to turn off the code is to deploy again.

The deploy pipeline signs in with a **service principal secret** (a password for an app identity), stored in three places. One copy had expired, so the first rollback attempt failed.

Sunita, the CEO, asks you one question: "Can we see what's happening, change it safely and ship it safely, before the real Black Friday?" Ritu, the cloud platform lead, gives you two weeks and one rule.

**Every service in this chapter goes in through the landing zone standards, with private networking, managed identity and a cost guard** (a limit that stops surprise costs).

This is the design you agree on:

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

*HorizonCloud runs no AKS in year one (see [Chapter 1](#azs-compute)). The workloads are Container Apps, App Service and the transcoding (video converting) scale set. Managed Prometheus is set up now as the standard for the first AKS cluster in year two. Then that cluster reports from its first day.*

> **Watch out!** The names are confusing. A **Log Analytics workspace** stores logs, and you search it with KQL. An **Azure Monitor workspace** stores Prometheus metrics, and you search it with PromQL. They are different resources with different networking and different bills. In every design review, say which one you mean.

## Telemetry services

Four services, and one question: what is happening inside the system? They differ in what they keep and what it costs.

> [!WARNING]
> Log alerts don't work on Auxiliary / Lake tables. Keep any table that needs alerts on the Analytics plan.

### Azure Monitor and Log Analytics

#### What it is and the problem it solves

**In plain English:** Azure Monitor is where Azure's health data goes. Log Analytics is the log database inside it that you can search. You choose what to send, how long to keep it and how often you will read it. These three choices decide both what you can see and what you pay. For example, on the Analytics plan, a health check that nobody reads costs as much per gigabyte as the error that wakes Ritu.

**Azure Monitor** is not one product. It is the family name for everything Azure uses to collect, store, study and act on telemetry. This includes platform metrics, activity logs, resource logs, alerts, action groups (who gets told), workbooks, and the agents and pipelines that feed them.

Most teams use **Log Analytics** every day. A **Log Analytics workspace** is a log database. You search every table in it with **KQL**, the Kusto Query Language.

**An everyday comparison:** think of Azure Monitor as a city's water system.

- **Platform metrics** are meters already fitted to every house. They are free, automatic and kept for a while.
- **Logs** are water you choose to pipe somewhere. You pay for every litre that arrives.
- A **Data Collection Rule (DCR)** is the valve and filter on each pipe. It decides which water flows, cleans it on the way and sends it to the right tank.
- The **table plan** is the tank you choose: a kitchen tap (Analytics), a garden tank (Basic) or a large lake outside town (Auxiliary / Lake).

But water you do not use can go back down the drain for free. Log data on the Analytics plan is charged as soon as it arrives. So the cheapest litre is the one the DCR stops at the valve.

The problem it solves is simple. Without one central place for logs and metrics, every incident means searching across many portal pages. Nothing can alert on two signals together. The problem it *creates* is cost. HorizonCloud's £7,400 bill is the usual first-year mistake.

Three ideas matter most:

- **Table plans.** Every table has a plan.
  - **Analytics** is the default for all tables. It supports full KQL, alerts and dashboards.
  - **Basic** keeps 30 days of interactive retention (ready to search) and charges you when you query.
  - **Auxiliary / Lake**, the newer portal name for Auxiliary, is for large amounts of data you rarely query. Moving a table to it **stops its alerts**.
  - You can change a table's plan **once per table per week**. The REST API value is still `Auxiliary`.
- **Data Collection Rules.** A DCR says which data to collect and what shape (schema) it has. It can run a **KQL transformation** (a change to the data) **before storage**. There are standard DCRs, used by the Azure Monitor Agent, the Logs Ingestion API and others. There is also one **workspace transformation DCR** per workspace, for sources that cannot use a standard DCR. Transformations in several steps are in preview. Every custom table that uses a DCR supports every plan.
- **Ingestion paths** (how data gets in). Resource logs come through **diagnostic settings**. VM and Arc server logs come through the **Azure Monitor Agent** (a small program on the server) plus a DCR. Your own logs can come through the **Logs Ingestion API**. Direct **OTLP ingestion** (OpenTelemetry format) into Azure Monitor is now GA (generally available), announced around May 2026. Check the current docs for the exact date and regions.

#### When to use it and when not

Use Log Analytics when:

- you need to **join** signals, such as a failed request with the pod log and the Key Vault audit entry from the same minute;
- you need **alerts based on logs**, workbooks or Microsoft Sentinel on top;
- you need an **audit trail** and you control how long it is kept, for example activity logs kept for a year for an auditor.

Do not use it, or do not use the Analytics plan, when:

- there is **a lot of data that is rarely read**, such as detailed debug logs, firewall flow logs or raw CDN access logs. Put these on Basic or Auxiliary / Lake, or remove them in the DCR so they never arrive.
- the data is **metrics**. Platform metrics are already collected without a workspace. Prometheus metrics belong in an Azure Monitor workspace, not in a Log Analytics table.
- you need to **study business events over years**. That is a data platform job, covered with Fabric and Databricks in [Chapter 8](#azs-ai-data).

"So sending everything was wrong?" Amit asks.

"Not for every table," Ritu says. "Who read the health checks of the old staging app last month?"

"Nobody. I'd forgotten that the app was still running."

How it compares with related services:

| Need | Use | Why not Log Analytics |
|---|---|---|
| Time series (numbers over time) for Kubernetes and apps | Azure Monitor managed service for Prometheus | Cheaper per data point, uses PromQL, keeps 18 months |
| Dashboards across several sources | Azure Managed Grafana | Workbooks are fine for Azure-only views. Use Grafana for mixed sources and SRE (site reliability) teams. |
| Security analysis | Microsoft Sentinel on the workspace | Sentinel *uses* Log Analytics. It does not replace it. |
| Sending a stream of events to other tools | Event Hubs via diagnostic settings | Log Analytics stores data. It does not pass it on like a message broker. |

One newer related tool is worth knowing by name. The **Azure SRE Agent** went GA in March 2026. It is an AI helper that investigates alerts and resources for you.

It reads the same Azure Monitor and Log Analytics data that your engineers search. You pay for it in **Azure Agent Units**, and a 30-day trial was added in August 2026. Some Learn FAQ pages still call it a preview, but that text is out of date.

It does not replace a good workspace design. An AI that searches badly planned tables is still searching badly planned tables.

> **Interview tip:** Someone says "we'll send everything to Log Analytics". Ask two questions: "Which plan is each table on?" and "Where is the DCR transformation that drops what we don't need?" The answers predict the bill better than any price calculator.

> **Know the limit:** Log Analytics is for searching operations data. It is not an archive or a data warehouse. A daily cap protects the budget by making you blind: when you hit it, paid data stops coming in until the next day. A DCR changes data on the way in. It cannot fix data that has already arrived and been charged.

**Special cases:**

- **Logs arrive minutes later, not at once.** So a log alert is never your fastest signal. To wake someone within a minute or two, alert on metrics. Check the current docs for the usual log delay.
- **A plan change you cannot undo this week.** You move a table to Basic on Monday. On Tuesday you find that an alert needed it. Now you must wait for next week. Before any change, search your alert rules for the table name.
- **Two paths, one log.** A VM may still have a diagnostic setting *and* the Azure Monitor Agent with a DCR. Then it sends the same lines twice, and you pay twice. Give each source exactly one path.
- **Developers who cannot see their own logs.** Resource-context access lets a team read the logs of the Container App it owns, without rights on the whole workspace. This works only if the workspace's access control mode allows resource permissions. Set the mode on purpose.

#### Production configuration checklist

| Area | HorizonCloud standard |
|---|---|
| Workspace design | One central workspace for each region and environment, for example `log-horizon-prod-uks` and `log-horizon-prod-weu`. Use a separate workspace only when you must keep data apart: where data must stay, a different law on how long to keep it, or a team that must not see it. The security workspace `log-horizon-sec-prod-uks` ([Chapter 6](#azs-security)) is that last case. |
| Tier / pricing | Start with pay-as-you-go. When daily Analytics data is steady, consider a **commitment tier** (you promise a daily amount for a lower price). Check the current pricing page for tier sizes. Dev/test workspaces get a **daily cap**. Production gets an alert on data volume, not a cap, so you never go blind during an incident. |
| Table plans | Analytics for anything you alert on or search during an incident. Basic for detailed app and container logs you search sometimes. Auxiliary / Lake for large audit-style data kept for compliance. Review plans every quarter, and remember the once-a-week change limit. |
| DCRs | Every Azure Monitor Agent source and custom table uses a DCR with a `transformKql` that removes noise (health checks, debug levels) and hides personal data. Use the workspace transformation DCR for diagnostic-settings tables that support it. |
| Diagnostic settings | Applied by **Azure Policy** (DeployIfNotExists), never by hand. Where the service supports it, use **resource-specific** tables, not the old shared `AzureDiagnostics` table. Choose log categories for each service. "All logs" is not the default. |
| Networking | An **Azure Monitor Private Link Scope (AMPLS)** with a Private Endpoint in the hub. When every source uses the private path, turn off public network access for sending and searching on the workspace. Watch the private DNS zones: AMPLS changes DNS for the whole VNet (virtual network). |
| Identity | Turn off local (key-based) sending where possible. Agents and apps send with managed identity. People get **Log Analytics Reader**, or RBAC on single tables or resources, not Contributor on the workspace. |
| Retention | Interactive retention for each table, plus total (long-term) retention for audit tables. Check the current docs for the maximum values. |
| HA and DR (high availability and disaster recovery) | A workspace lives in one region. For DR, either send critical sources to a second workspace in West Europe too, or accept that logs for a failed region are lost during the outage. Write the choice down. |
| Cost traps | Detailed container output on Analytics. Diagnostic settings with "all categories". The same log collected twice, through a diagnostic setting and an agent. Dashboards that query Basic tables again and again (Basic charges per query). A team changes a table to Auxiliary / Lake and loses its alerts without noticing. |

> **Watch out!** AMPLS affects everything that shares the same DNS. If one VNet uses AMPLS and finds the Azure Monitor addresses privately, *every* resource in that VNet now reaches Azure Monitor through that scope. A workspace that is not in the scope cannot be reached from that VNet. Design AMPLS centrally in the hub, as you designed private DNS in [Chapter 2](#azs-networking).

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

The flow is simple on purpose. Every source goes through a diagnostic setting or a DCR. Both go through the private endpoint. Everything lands in one workspace per region. Each table has the plan that matches how often you read it.

The second diagram is the one you draw when someone asks "which plan?":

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

Ashok runs the `Usage` query from the "Try this yourself" box below on production. Ritu takes each of the top five tables through the "which plan?" chart. The volumes are illustrative, but most first-year workspaces look like this:

| Table | GB per day before | Alerted on? | Searched weekly? | Decision | GB per day after |
|---|---|---|---|---|---|
| `ContainerAppConsoleLogs` | 40 | No | Yes | The DCR drops `Debug` and health checks. The rest moves to Basic. | 9, on Basic |
| `AzureDiagnostics` (SQL) | 18 | Only blocks and timeouts | Rarely | Diagnostic setting reduced to errors, timeouts and blocks | 2 |
| `AppServiceHTTPLogs` (old staging app) | 9 | No | No | Delete the diagnostic setting | 0 |
| `AppRequests` | 3 | Yes | Daily | Stays on Analytics | 3 |
| Entra audit and sign-in tables | 1 | Yes, two alerts | Monthly | Stays on Analytics. Tables with alerts never move to Auxiliary / Lake. | 1 |

Daily data falls from about 71 GB to about 15, and only 6 of those 15 are on the Analytics plan. That is how the illustrative bill fell from about £7,400 to about £1,600. One decision needed a second look: the audit tables.

By volume they fit Auxiliary / Lake perfectly. But Shweta has alerts on two of them, so they stay where alerts work.

#### Configure it

Create the workspace, move a noisy table to Basic, and create a DCR from a file:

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

The same in Bicep. This shows the **shape only, so check the current API version** for each resource type:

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

> **Try this yourself:** In a dev workspace, run `Usage | where TimeGenerated > ago(30d) | summarize GB = sum(Quantity) / 1024 by DataType | top 10 by GB`. The top three tables usually explain most of the bill. For each one, make a choice. Keep it on Analytics, move it to Basic, move it to Auxiliary / Lake, or drop it in a DCR.

#### Field notes

**War story.** HorizonCloud's £7,400 month came from three tables.

- `ContainerAppConsoleLogs` held detailed debug output from every Container App.
- `AzureDiagnostics` held "all categories" from every SQL database, including query details that nobody read.
- `AppServiceHTTPLogs` from an old staging app held every health check request.

Ritu's fix took one afternoon. A DCR on container logs drops `Debug` and health checks. Container logs moved to Basic.

SQL log categories were reduced to errors, timeouts and blocks. A Policy applies these choices to every new resource. The illustrative bill fell to about £1,600.

Nobody blamed Amit. The standard did not exist when he made the choice, and now it does.

> **Interview check:** A team moves its noisiest table to the Auxiliary / Lake plan to save money. A week later, nobody notices an outage. What happened? **Answer:** Tables on Auxiliary / Lake do not support alerts, so the log alert on that table stopped working without any warning. Keep tables with alerts on Analytics, or change the alert to a metric alert.

> **Mini-challenge:** Amit never wants to see a £7,400 month again. He suggests a 20 GB daily cap on the production workspace. On Black Friday at 14:00, an incident triples the log volume. What happens, and what should the standard say instead?
>
> <details><summary>Answer</summary>
>
> At some time that afternoon, the cap is hit. Paid data stops coming in until the daily reset. The incident's logs, and every log alert built on them, disappear just when the on-call engineer needs them.
>
> That is why the HorizonCloud standard uses caps for dev and test only. Production gets a **data volume alert** instead. For example, it fires when the daily volume is 50% above the 7-day average (an illustrative limit). Add DCR filters and careful table plans. You control cost through the design, not by cutting data off. [The once-a-week switch](#sre-azure-monitor/h-the-once-a-week-switch) explains the change limit.
>
> </details>

> 🔗 **Deep dive:** [Azure Monitor architecture and cost](#sre-azure-monitor) in the Observability and SRE track explains how Azure Monitor takes in, stores and charges for telemetry. [KQL for production forensics](#sre-kql) teaches the KQL you need during incidents. [Operations baseline and Azure Arc](#az-ops-hybrid) shows the landing-zone view of the basic operations setup.

### Application Insights

#### What it is and the problem it solves

**In plain English:** Application Insights watches your code from the inside. It records every request that comes in, every call your code makes out, and every error. It joins them with one ID. Then you can follow one shopper's click across all the services it touched.

**Application Insights** is the application performance monitoring (APM) part of Azure Monitor. It records:

- **requests**;
- **dependencies** (calls your code makes to SQL, HTTP APIs, Service Bus and so on);
- **exceptions** (errors);
- **traces** (log lines);
- **custom events and metrics**.

It joins them with one shared **operation ID**, so you can follow one user's checkout through six services. For example, Raju's order carries the same ID in the basket, the stock check and the payment call. From this data it gives you the application map, transaction search, failure and performance views, availability tests and live metrics.

**An everyday comparison:** a parcel tracking system. Every parcel (a request) gets a tracking number (the trace ID). Every depot (a service) scans it in and out (spans, the timed steps of a trace).

A customer says "my parcel is late". You do not phone every depot. You type the tracking number and see the whole journey, with the slow depot in red.

In the Black Friday practice, HorizonCloud hunted for four hours because it was like a parcel company with no tracking numbers.

But a courier scans every parcel, and Application Insights usually **samples** (keeps only some journeys, each one whole or not at all). So "No trace found" can mean "not sampled", not "it never happened".

Two facts shape every design today:

- **Application Insights is workspace-based only.** The old classic resources stored data in their own private store. They retired on 2024-02-29. Every Application Insights resource now writes into a **Log Analytics workspace**, into tables such as `AppRequests`, `AppDependencies` and `AppTraces`. So the table plans, retention, networking and RBAC from the last section apply to your APM data too.
- **OpenTelemetry is how you add monitoring to code.** (OpenTelemetry is an open standard for telemetry.) Newer SDKs built on it are replacing the old classic SDKs. Microsoft now offers two distros (ready-made packages), and this confuses people.

| Distro | Packages | Languages | Exports to | Status note |
|---|---|---|---|---|
| **Microsoft OpenTelemetry Distro** (new) | `Microsoft.OpenTelemetry` (.NET), `@microsoft/opentelemetry` (Node.js 22 or later), `microsoft-opentelemetry` (Python 3.10 or later) | .NET, Node.js, Python | Azure Monitor, **any OTLP endpoint**, or Microsoft Agent 365 | Microsoft's recommended choice for **new** .NET, Node.js and Python apps. The Learn page shows no preview notice. Check the current docs for its official GA status. |
| **Azure Monitor OpenTelemetry Distro** | `Azure.Monitor.OpenTelemetry.AspNetCore`, `@azure/monitor-opentelemetry`, `azure-monitor-opentelemetry`, and the Java agent | .NET, Node.js, Python, **Java** | Azure Monitor | Current users need **no action**. **Java stays here**, on agent 3.7.9. |

Also learn how to move off the classic SDKs:

- **.NET SDK 2.x:** upgrade to **Application Insights .NET SDK 3.x**, announced in February 2026. It uses OpenTelemetry inside and keeps `TelemetryClient`, so your existing custom telemetry code still works. **Do not mix it with a distro** in the same app. Some other blogs give a retirement date for 2.x. Check the current docs before you repeat one.
- **Node.js 2.x:** upgrade to SDK 3.x, or install the Microsoft distro fresh.
- **Python:** OpenCensus (an older library) is retired. Move to the Microsoft distro.
- **Java 2.x:** retired on 2025-09-30. Use the Java agent.

> **Aha!** "Which distro?" mostly asks *where you want the data to go*. If it only goes to Azure Monitor, both distros work. Do you also want to send the same telemetry to another OTLP tool, or to Microsoft Agent 365 to watch AI agents? The Microsoft OpenTelemetry Distro does that without a separate Collector (a program that receives and forwards telemetry).

#### When to use it and when not

Use Application Insights when:

- you run **HTTP APIs, web apps, Functions or workers** on Azure and want request, dependency and error data with the least work;
- you want **distributed tracing** (following a request across services) through services and Service Bus, with an application map;
- you want **availability tests** (automatic test calls from several regions) and alerts on failure rates and response times;
- you build on **Foundry**. Foundry's tracing uses OpenTelemetry and stores traces in Application Insights ([Chapter 8](#azs-ai-data)).

Think twice when:

- you already run another company's APM tool, or an **OpenTelemetry Collector** that sends to another tool. You can still use Application Insights. But choose one **main system** for traces. If not, you pay twice and argue about which dashboard is right.
- the "application" is really **infrastructure**: Kubernetes node health, ingress controllers (traffic entry points) or databases. These belong in Prometheus metrics, Container insights and resource logs.
- you want to **log full request and response bodies**. That is a privacy and cost problem, not a monitoring feature. Log IDs and sizes, never content.

Application Insights compared with related tools:

| Question | Application Insights | Managed Prometheus | Log Analytics alone |
|---|---|---|---|
| "Why was this one checkout slow?" | Best: shows the whole transaction from start to end | Cannot answer: it has no data per request | Possible if you join by hand |
| "What's p99 latency per route over 30 days?" (the time that 99% of requests beat) | Good, but sampling makes it less exact | Best, if you send histograms (value counts in ranges) | Expensive with large volumes |
| "Is the node pool out of memory?" | Wrong tool | Best | Container insights tables |

Vikram likes what he sees. "Can I also use it to count today's orders?"

"No," you say. "It keeps only some journeys, so it would count only some orders. Ask the orders database."

> **Know the limit:** Application Insights only sees what code with monitoring saw. A step that loses the trace ID, or an outside API you cannot add monitoring to, shows as one dependency step with no details. Sampled data only answers "how often?" roughly. Never use it to count bills or as audit proof.

**Special cases:**

- **Different sampling rates in different services.** Suppose basket-api keeps 100% and stock-api keeps 10%. Then nine in ten checkout traces have no stock part. Use one rate, or parent-based sampling, where each service follows the caller's choice.
- **Gaps are clues.** A 5.9-second request contains one 40 ms SQL call. So the time went somewhere with no monitoring: waiting for a connection, a lock or a `Thread.Sleep`. Do not read the gap as "fast".
- **Clocks differ between servers.** A child span (a step inside another step) can seem to start before its parent. Trust the length of a span more than start times from different machines.
- **Health checks flood the requests table.** Each copy of the app is checked every few seconds. These can outnumber real traffic. Filter them in the distro, or drop them in a workspace transformation.

#### Production configuration checklist

| Area | HorizonCloud standard |
|---|---|
| Resource layout | One Application Insights resource **per product and environment** (`appi-horizon-shop-prod-uks`), all pointing at the regional central workspace. Services in one product share a resource, so the application map shows the whole product. |
| SDK / distro | New .NET, Node.js and Python services use the Microsoft OpenTelemetry Distro. Leave existing services on the Azure Monitor distro. Java uses the Azure Monitor Java agent. Upgrade .NET services on classic 2.x to SDK 3.x. Never two SDKs in one process. |
| Configuration | Use a connection string, not an instrumentation key. Load it from App Configuration or an app setting. Set `service.name` (the cloud role name) on every service, so the application map is easy to read. |
| Sampling | Use the distro's sampling and keep it the same across services, so each trace is kept whole or dropped whole. Keep 100% of failed requests if your distro supports it. Check the current docs. |
| Networking | Send and search data through **AMPLS** and the hub Private Endpoint, the same as Log Analytics. Availability tests of private endpoints need the standard test run from inside your network. Check the current docs for private availability testing. |
| Identity | **Turn off local authentication**, so sending data needs Entra ID. Give the app's managed identity the **Monitoring Metrics Publisher** role on the Application Insights resource. |
| Data protection | Do not record request bodies, prompts or personal data in custom fields. Hide them in code, or drop them in a workspace transformation where the table supports it. |
| Retention and plans | Data lives in the workspace, so it follows the workspace's table plans and retention. Very noisy `AppTraces` from some services can be filtered in a DCR. |
| HA | It lives in one region, like its workspace. For a failover copy of the system in West Europe, deploy a second resource with it. |
| Cost traps | Detailed `ILogger` output at `Information` level from every library. Tracking very frequent cache calls. 100% sampling on a busy API. Availability tests every minute from many regions on dozens of URLs. |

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

Follow the ID, not the arrows. It even survives the message queue:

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

The team runs the practice again a week later, with monitoring in all three services. A shopper's `POST /checkout` takes 6.2 seconds. The on-call engineer pastes its operation ID into transaction search. She reads the waterfall (the timed list of steps) from top to bottom. The timings are illustrative:

| Span | Service | Duration | What it tells you |
|---|---|---|---|
| `POST /checkout` request | basket-api | 6.2 s | The whole wait that the shopper felt |
| `GET /stock` dependency | basket-api | 5.9 s | Almost all of it is waiting for stock-api |
| `GET /stock` request | stock-api | 5.9 s | stock-api agrees: the time is spent inside it |
| SQL dependency | stock-api | 40 ms | The database is fast. So the 5.8 s before this call is the clue. |
| Service Bus send | basket-api | 15 ms | The message step is not the problem |

The gap before the SQL call is the connection pool (a set of reusable database connections). Requests wait in line for a connection, because the stock service allows too few. In month 9 it took four hours of guessing.

Now it takes about ten minutes of reading. The fix is a bigger pool and a shorter command timeout. You still need a load test to prove it works.

#### Configure it

Create a workspace-based resource with local sign-in turned off. Then give the app's identity the role that lets it send data:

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

Now add the telemetry in code. The starting methods of the Azure Monitor distro are well known. The starting methods of the new Microsoft distro are **shape only, so check the current docs** for the exact names:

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

> **Watch out!** The .NET SDK 3.x and the distros both set up OpenTelemetry. Put both in one process and you get every span twice, double data volume and confusing maps. Choose one for each service. Add a build check that fails if both packages are used.

#### Field notes

**War story.** After the practice, Amit added monitoring to basket-api, stock-api and order-worker in one afternoon. The application map still showed three separate parts with no links.

The cause was the message step. order-worker started a new trace for every Service Bus message. The team's own helper library lost the `Diagnostic-Id` property when it rebuilt messages. When the library passed the property through, the map joined up.

The next load test pointed straight at the stock service's connection pool. The lesson: tracing breaks at the joins you built yourself, not at the ones Azure built.

> **Interview check:** A team uses the classic .NET Application Insights SDK 2.x. They ask if they must rewrite all their `TelemetryClient` calls. What do you tell them? **Answer:** No. Upgrade to SDK 3.x, which uses OpenTelemetry and keeps `TelemetryClient`. Do not add a distro next to it.

> **Mini-challenge:** To save money, Amit sets basket-api's sampling to 100% and stock-api's to 10%. Then a customer reports a slow checkout. What does transaction search show, and what is the fix?
>
> <details><summary>Answer</summary>
>
> Most of the time (about nine in ten), the trace shows basket-api's request and its `GET /stock` call. There are no stock-api spans under it, because stock-api dropped its half. The waterfall points at stock-api but cannot say what happened inside it.
>
> The fix is one sampling rate for every service in the product, or parent-based sampling. Then a trace is kept or dropped **whole**. If cost was the reason, lower the rate everywhere and keep failed requests. [Head sampling vs tail sampling](#sre-otel/h-head-sampling-vs-tail-sampling) explains the trade-off.
>
> </details>

> 🔗 **Deep dive:** [OpenTelemetry end to end](#sre-otel) teaches the OpenTelemetry SDKs, the Collector and sampling. [The pillars chapter](#sre-pillars) covers the three pillars (logs, metrics, traces). For microservices, including passing the trace ID through Service Bus, see [Step 4: propagate context through Service Bus](#services-observability/h-step-4-propagate-context-through-service-bus).

### Azure Managed Grafana

#### What it is and the problem it solves

**In plain English:** Managed Grafana is a dashboard website that Microsoft runs for you. It reads your metrics and logs using its own Azure identity. So every team sees the same screens, with no server to run and no password to store.

**Azure Managed Grafana** is Grafana, the open-source dashboard tool, run for you by Microsoft. You get a Grafana instance with:

- **Microsoft Entra ID sign-in**;
- a **managed identity** that can read Azure Monitor, Log Analytics and Azure Monitor workspaces without stored passwords;
- updates and upgrades done for you.

Since March 2026 you can choose **Grafana 12** for a new instance, or upgrade an old one.

**An everyday comparison:** a shared operations room with one wall of screens. Before, each team had its own dashboards. The platform team used Azure Monitor workbooks.

The Shop API team ran its own Grafana on a VM. Horizon Insights used a notebook. In the Black Friday practice, they compared screenshots on a call.

Managed Grafana is the shared wall. Every screen reads from the real data sources, and everyone sees the same numbers.

But these screens store nothing. Every panel is a live query against Log Analytics or an Azure Monitor workspace. So a wall of busy screens sends many queries, which can cost money.

It solves two problems at once:

- **One view over many sources.** One dashboard shows PromQL from managed Prometheus, KQL from Log Analytics and Application Insights, Azure Monitor metrics, and other sources through plugins.
- **No Grafana to run.** You have no VM to update and no plugin upgrades to plan. You have no database to back up. You also have no service principal secret to change for the Azure data sources.

**Tiers.** This fact has changed:

| Tier | Status | Use it for |
|---|---|---|
| **Standard** | Current and **recommended**. Has **X1 and X2** sizes. | Everything: dev/test on X1, and production on the size your dashboard load needs. |
| **Essential** | **Deprecated.** You cannot create new Essential workspaces, and it is fully deprecated by **2027-03-31**. | Nothing new. Plan now to move any existing Essential instance to Standard. |

> **Watch out!** Old blog posts and Bicep samples still show `sku: { name: 'Essential' }`, because it was the cheap way to try Grafana. A pipeline built from such a sample will now fail to create the instance. Fix the template. Do not fight the error.

#### When to use it and when not

Use Managed Grafana when:

- you use **managed Prometheus**. Grafana is the natural screen for PromQL, and the AKS integration can connect it for you;
- several teams need **shared dashboards over several sources**, including non-Azure ones;
- your SRE team already works with Grafana and you want to keep that skill without running Grafana yourself.

Use **Azure Monitor workbooks** instead when:

- your users work in Azure and all the data is in Azure Monitor and Log Analytics. Workbooks need no extra resource;
- you want interactive troubleshooting guides with input choices, stored next to the resources in the portal.

Use **Power BI or Fabric** when the readers are business people. A board report about weekly orders is not an operations dashboard.

Sunita sees the shared wall and wants one too. "But with the weekly orders, please."

"Then you want Power BI," Ritu says. "Your number changes once a week. This wall asks again every 30 seconds."

> **Interview tip:** A strong answer separates **operations** dashboards from **business** dashboards. Operations dashboards use Grafana or workbooks, update in seconds to minutes and are for engineers. Business dashboards use Power BI, update in hours to days and are for managers. If you mix them, you get slow operations dashboards or expensive business ones.

> **Know the limit:** Grafana is a window. It does not store data, and it is not the main alerting system. If Grafana is down, Azure Monitor alerts must still wake someone. It does not make slow queries fast either. A 30-day KQL panel still runs a 30-day KQL query on every refresh.

**Special cases:**

- **Missing permissions look like empty panels.** Suppose the managed identity has Monitoring Reader on the Shop subscription only. Then Learn's panels may be empty, with no clear error. Give the role at management-group level, or test every data source after setup.
- **Private data sources.** If a workspace has public query turned off, Grafana cannot reach it at first. You must create a managed private endpoint from Grafana *and* approve it on the target. You need both steps.
- **Dashboards edited in the browser differ from Git.** The next pipeline release overwrites the hand edit without warning. Make production folders read-only for editors, and change dashboards in the dev instance.
- **Time zones.** From late March to late October, UK time is one hour ahead of UTC. A dashboard in browser time and an alert in UTC differ by one hour in every incident timeline. Set the organisation default to UTC.

#### Production configuration checklist

| Area | HorizonCloud standard |
|---|---|
| Tier and size | **Standard** only. X1 for dev/test. X2 for production if the dashboard and alert load needs it. Start on X1 and measure. Grafana 12 for new instances. |
| Layout | One production instance per region (`amg-horizon-prod-uks`), shared by all products, with Grafana folders and teams for each product. A separate dev instance for building dashboards. |
| Networking | Private Endpoint for users, and **public network access turned off**. For private Azure data sources, use the service's managed private endpoints. Check the current docs for which data sources support them. |
| Identity | **System-assigned managed identity** with **Monitoring Reader** on the subscriptions it should read, and **Log Analytics Reader** on the workspaces. Give people the Azure roles **Grafana Viewer**, **Grafana Editor** or **Grafana Admin** through Entra groups, never one by one. |
| Automation | Dashboards as code: JSON files in Git, released by the pipeline through a Grafana service account or the Grafana API. Turn off long-lived API keys. Check the current docs for the service-account option names. |
| HA | Turn on **zone redundancy** (copies in separate data centres) for production where the region supports it. Check the current docs for the setting and limits. Dashboards are just settings, so the real DR plan is "deploy again from Git". |
| Cost traps | One instance per team instead of one shared instance. Dashboards with 30 panels that each run an expensive KQL query every 30 seconds on Basic-plan tables, which charge per query. Keeping an Essential instance after it is deprecated. |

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

Ritu designs one board for the real Black Friday. Before anyone builds it, she counts the queries it will run. The numbers are illustrative:

| Panel | Source | Query | Refresh |
|---|---|---|---|
| Checkout p95 and error rate | Application Insights (`AppRequests`) | KQL, last hour | 1 minute |
| Service Bus active messages | Azure Monitor platform metrics | Metrics API | 30 seconds |
| Container Apps replicas and CPU | Azure Monitor platform metrics | Metrics API | 30 seconds |
| Payment partner dependency failures | Application Insights (`AppDependencies`) | KQL, last hour | 1 minute |
| Data freshness | Application Insights (`AppRequests`) | KQL: minutes since the newest row | 1 minute |

Twenty engineers open the board at once. Three KQL panels refresh every minute.

- 20 × 3 = 60 workspace queries a minute.
- That is 3,600 an hour, from one board.

Assume each open browser runs its own queries, unless you have checked that query caching (reusing results) is on. This is fine on Analytics-plan tables. It would be expensive on Basic-plan tables, which charge per query. So every panel on this board reads an Analytics table or a metric, never a Basic table.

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

**War story.** In month 4, Amit set up HorizonCloud's first Grafana as a self-hosted container. Its Azure Monitor data source used a service principal secret. During a real incident, the secret expired. Every dashboard showed "No data". For 20 minutes, the on-call engineer believed traffic had dropped to zero.

Moving to Managed Grafana with a managed identity removed the secret completely. Ritu added one more rule: every production dashboard has a "data freshness" panel (how old the newest data is). Then "no data" and "no traffic" can never look the same again.

> **Interview check:** A team wants the cheapest Managed Grafana tier for a new proof of concept (a small test). Which tier do you give them? **Answer:** Standard, size X1. Essential is deprecated, and you cannot create new Essential workspaces.

> **Mini-challenge:** During the practice run, the "Checkout p95" panel drops to a flat zero for ten minutes. The "Data freshness" panel says the newest `AppRequests` row is eleven minutes old. Has checkout gone quiet?
>
> <details><summary>Answer</summary>
>
> Almost certainly not. A flat zero with old data means **telemetry** stopped arriving, not that traffic stopped. Check a signal that takes a different path. Front Door request counts or Service Bus incoming messages are platform metrics. They do not depend on your app sending data.
>
> Then check how data is sent: an AMPLS or DNS change, an identity that lost Monitoring Metrics Publisher, or a data sender that broke after a release. This same confusion cost 20 minutes in the war story. The freshness panel is the cure.
>
> </details>

> 🔗 **Deep dive:** [The SLO chapter](#sre-slos) covers dashboard design for SLOs (service level objectives, your reliability targets) and error budgets (how much failure you can afford). The Azure Monitor data behind the panels is in [Azure Monitor architecture and cost](#sre-azure-monitor).

### Azure Monitor managed service for Prometheus

#### What it is and the problem it solves

**In plain English:** Prometheus records numbers over time, such as requests, errors, memory and queue length. It takes a reading every few seconds. The managed service keeps the Prometheus way of collecting and searching. Azure stores the numbers for 18 months, so you do not have to.

**Prometheus** is the open-source standard for metrics in the Kubernetes world. Services publish counters (totals that only go up), gauges (values that go up and down) and histograms (counts in ranges). For example, orders placed are a counter, and baskets open right now are a gauge. A scraper (collector) reads them every few seconds. You search them with **PromQL**.

Running Prometheus yourself at large scale is hard. Storage fills up. High availability needs extra tools. Keeping data for a long time needs another system.

**Azure Monitor managed service for Prometheus** keeps the Prometheus model, but you do not run it. A managed collector in your cluster scrapes (reads) the targets. The samples go into an **Azure Monitor workspace**.

This is a store built for Prometheus metrics that keeps data for **18 months**. You pay for **data sent in and queries**. It went GA on 2023-05-23.

**An everyday comparison:** running Prometheus yourself is like keeping weather records in notebooks on a shelf. It works until the shelf is full, a fire destroys the books, or you want to compare this December with last December.

The managed service is a national weather archive. You take readings the same way. The archive keeps them safe for longer, and answers questions in the same language.

But this archive charges for every reading it stores. Adding a new label (a tag on a metric) is like adding new weather stations. You pay for every one, whether anyone looks or not.

Where the data comes from:

- **AKS** clusters, through the managed Prometheus add-on;
- **Azure Arc-enabled Kubernetes** clusters, so clusters on your own servers or other clouds report to the same place;
- **remote-write** (sending data on) from an existing Prometheus server, which helps during a move.

> **Aha!** The Azure Monitor workspace stores *metrics*. The Log Analytics workspace stores *logs*. Prometheus metrics in Log Analytics (the old Container insights way) cost much more per sample, and you cannot search them with PromQL. If a design sends Prometheus metrics to Log Analytics, ask why.

#### When to use it and when not

Use it when:

- you run **AKS or Arc-enabled Kubernetes** and want metrics for the cluster, nodes, pods and apps;
- your apps or libraries already offer **Prometheus endpoints**, as most cloud software does;
- you want **alerts written in PromQL** with recording rules (saved, pre-calculated queries), managed by Azure.

Do not use it when:

- you need detail for each request. That is tracing, so use Application Insights;
- you need **labels with very many values** (high cardinality), such as user IDs or order IDs. Every unique set of labels is a new time series, and the bill follows the number of series. Put IDs in traces and logs, not in metric labels;
- your workloads are **PaaS only** (platform services such as App Service, Functions, SQL). Their platform metrics already exist in Azure Monitor without a collector.

How it fits with what you already have:

| Option | When it wins |
|---|---|
| Managed Prometheus plus Managed Grafana | HorizonCloud's standard for AKS. There is no AKS in year one, so it is ready for the first cluster in year two. |
| Self-hosted Prometheus in the cluster | Clusters with no internet connection, or a team that needs unusual data collectors and only short retention |
| Container insights logs in Log Analytics | Container output and Kubernetes events. These are *logs* and belong there. |
| Application Insights metrics | Request metrics for your app when you do not run Prometheus at all |

"We have no cluster," Ashok says. "So why is this on my list?"

"You pay for data sent in and for queries," Ritu says. "Today there is neither. But when the first cluster comes, nobody has to invent the standard on a Friday evening."

> **Know the limit:** Prometheus answers "how many, how fast, how full?" across many requests. It cannot answer "which user?" or "which order?", and a counter never tells you *why*. `rate()` (change per second) also needs at least two readings in its time window. So a 1-minute rate on a 60-second scrape is mostly noise. The usual rule is a window of four scrape intervals or more.

**Special cases:**

- **Counters reset when a pod restarts.** `rate()` and `increase()` handle this. A graph of the raw counter shows a zig-zag that looks like a crash. Always graph rates.
- **No series is not zero.** Suppose an alert watches an error ratio, and the collector stops reading the target. There is no series left to compare, so the alert says nothing. Add an `absent()` rule for every critical job.
- **A renamed label breaks things without warning.** Recording rules and dashboards keep running and return nothing. Treat metric names and labels like an API. Change them only after a warning period.
- **Histogram buckets (ranges) limit accuracy.** Suppose your largest bucket is 1 second and the SLO limit is 2 seconds. Then p99 cannot be estimated above 1 second. Put bucket edges around the limits you alert on.

#### Production configuration checklist

| Area | HorizonCloud standard |
|---|---|
| Workspace layout | One Azure Monitor workspace per region and environment (`amw-horizon-prod-uks`). Clusters in that region send to it. |
| Collection | Turn on the add-on on every AKS cluster through IaC. Start with the default targets. Then add pod annotations or custom scrape settings for apps. Remove unused metrics with relabelling rules at the collector. |
| Cardinality (number of unique series) | Review the largest series by metric name every month. In code review, ban user, session and order IDs as labels. |
| Rules and alerts | **Prometheus rule groups** for recording rules and alerts, deployed as code. Turn on the recommended AKS alert rules. Then add burn-rate rules (how fast you use the error budget) for your SLOs. |
| Networking | The collector sends through a data collection endpoint. For private clusters, link that endpoint to **AMPLS**. For private queries, add a Private Endpoint on the Azure Monitor workspace. Check the current docs for exactly which private links you need. |
| Identity | The add-on uses a managed identity created for it. Grafana reads with **Monitoring Data Reader** on the Azure Monitor workspace. |
| Retention and DR | 18 months is built in. The workspace lives in one region. A West Europe copy of the system gets its own workspace, and Grafana queries both. |
| Cost traps | Labels with very many values. Scraping every pod every 10 seconds when 30 or 60 seconds is enough. Dashboards that run heavy PromQL over 30 days on every refresh. Also leaving Container insights *metrics* on in Log Analytics, so you pay twice. |

#### Reference architecture

HorizonCloud runs no AKS in year one. So this is the design Ritu approved for the first cluster, `aks-horizon-prod-uks`, in year two. The Arc-enabled box shows where a cluster on your own servers would connect. Milton Keynes has none today.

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

This is the month-14 incident in numbers, all illustrative. Learn's `video_play_seconds` is a histogram with 10 buckets. So each set of labels creates 12 series: one for each bucket, plus `_sum` and `_count`.

| Labels | Combinations | Series | Samples a day at a 30 s scrape |
|---|---|---|---|
| `course` (200) × `quality` (4) × `region` (2) | 1,600 | 19,200 | about 55 million |
| The same, plus `user_id` (5,000 viewers a day, one course each) | about 40,000 and rising | about 480,000 | about 1.4 billion |

The `user_id` label made 25 times more series. You pay per sample, so the cost grew by the same amount. It kept growing, because every new viewer is a new series.

The other thing you control is the scrape interval (time between readings). The first row at a 10-second scrape gives 165 million samples a day. That is three times more, for detail nobody reads on a dashboard that refreshes every minute.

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

A recording rule and an alert written as code. This shows the **shape only, so check the current API version**:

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

**War story.** In month 14, one month after the first AKS cluster arrived, Prometheus data volume grew five times in a week. Ashok found the cause: a new metric in the Horizon Learn video service, `video_play_seconds`, with a `user_id` label. Every viewer created a new time series.

The fix was to remove the label at the source and keep per-user detail in traces. The team also added a monthly "top series" review to the platform checklist. The developer had copied a pattern from a tutorial that used ten users, not ten thousand.

> **Interview check:** Where do Azure Monitor managed Prometheus metrics live, and how long are they kept? **Answer:** In an Azure Monitor workspace, not a Log Analytics workspace. They are kept for 18 months, and you pay for data sent in and queries.

> **Mini-challenge:** In year two the first AKS cluster goes live. A developer adds `order_id` as a label to the checkout latency histogram, "just for launch week". The Shop gets about 20,000 orders a day (illustrative). What happens, and how should they get latency for each order instead?
>
> <details><summary>Answer</summary>
>
> Every order creates a new set of series: one per bucket, plus `_sum` and `_count`. So the cluster adds hundreds of thousands of short-lived series a day. The data cost jumps. PromQL over the week gets slow, because queries touch every series. Removing the label later stops new series, but you have already paid for launch week.
>
> Latency for each order belongs in **traces**. Put the order ID on the span in Application Insights. Keep metric labels to a small fixed set of values (route, status code, region).
>
> </details>

> 🔗 **Deep dive:** [Multi-window, multi-burn-rate alerting](#sre-burn-rate) builds on these recording rules. It alerts using several time windows and error budget speeds. [Autoscaling pods, nodes and events](#k8s-autoscaling) covers Kubernetes autoscaling on these metrics.

## Resilience and configuration services

One of these services breaks things on purpose. The other one turns a broken thing off in seconds.

### Azure Chaos Studio

#### What it is and the problem it solves

**In plain English:** Chaos Studio lets you break your own system on purpose, a little at a time, with a stop button. You learn how it fails on a quiet Tuesday, not on Black Friday.

**Azure Chaos Studio** is a managed service for **chaos engineering**. You add faults to your own systems on purpose, in a controlled way, to prove they behave as you think. You can:

- shut down VMs or kill pods;
- add network delay or block access to a dependency;
- fail over a Cosmos DB account (switch it to another region) or load the CPU heavily.

Then you watch whether your retries, health checks, autoscalers and alerts really do their jobs. For example, you stop a third of the video servers and look whether any job is lost.

**An everyday comparison:** a fire drill. You do not wait for a real fire to find out that the fire door is stuck and nobody knows where to meet. You pick a quiet Tuesday, tell everyone it is a drill, ring the alarm and time how long it takes to leave.

Chaos Studio is the alarm button. Its rule is that the drill stops as soon as anything goes worse than expected.

But a fire drill uses a pretend fire, and Chaos Studio starts a real one. A VM you shut down really shuts down, and a Cosmos DB failover really happens. So the stop rule and the identity's RBAC scope (what it may touch) really matter.

In the classic model, the service has three parts:

- **Targets and capabilities.** You register a resource, such as an AKS cluster or a VM scale set, as a **target**. You turn on only the **capabilities** (faults) you allow on it. Nothing can be attacked unless you registered it first.
- **Faults.** **Service-direct** faults act through the Azure control plane, for example shutting down a VM or failing over Cosmos DB. **Agent-based** faults run inside a VM through the Chaos agent (a small program), for example loading the CPU or killing a process. AKS faults use **Chaos Mesh** in the cluster.
- **Experiments.** An experiment is a list of **steps** and parallel **branches** of faults, each with a duration. The experiment's **managed identity** runs it. That identity needs RBAC on each target. So permissions limit the possible damage, not just good intentions.

This is what is new and what is not, as of late 2026:

| Item | Status |
|---|---|
| Chaos Studio as a service | **Not retiring.** |
| **Workspaces and scenarios** | **Generally available** (preview from July 2026; GA per Learn, November 2026). The Chaos Studio extension for AKS is still in preview. This is a newer way to organise chaos work. Scenarios bundle fault steps, and workspaces group them with their targets. Shape only, so check the current docs for the resource model. |
| `az chaos` CLI | **Preview** (July 2026). |
| Classic **experiments** | Still work, but only get **critical fixes**. |
| GA of workspaces and scenarios | Learn shows GA since November 2026. Check the current docs for your region. |

> **Watch out!** "Critical fixes only" is a warning sign, not a deadline. If only classic experiments are GA in your region, build your first game days (planned failure practice) on them. Keep them as code. Then you can move them to workspaces and scenarios when your region has them, without building them again by hand.

#### When to use it and when not

Use Chaos Studio when:

- you have designed for resilience (zones, retries, circuit breakers, failover) and need **proof** that it works, for yourself or an auditor;
- you hold regular **game days** and want to repeat them from code;
- you want to **test alerts and runbooks**. Does the right person get a call within five minutes when a zone loses its servers?

Do not use it when:

- you have **no steady-state metric** (a number for normal behaviour). If you cannot say in numbers what "healthy" looks like, you cannot tell if the experiment caused harm. Build the SLOs first;
- you have **no stop condition**. Every experiment needs a stop rule and a person watching it;
- the system has a **single point of failure by design** (one part whose failure stops everything). Chaos will only confirm what you know. Fix the design first.

"You want to switch off our own servers?" Sunita asks. "On purpose?"

"In staging, on a quiet Tuesday," Ritu says. "With a stop rule, and with a person watching."

"And if something breaks?"

"Then we found it before Black Friday did."

Chaos Studio compared with other options:

| Option | When it fits |
|---|---|
| Chaos Studio | Azure-native faults, with damage limited by RBAC, and experiments stored as Azure resources |
| Chaos Mesh or LitmusChaos alone | Teams that only use Kubernetes and want everything inside the cluster. Chaos Studio uses Chaos Mesh for AKS anyway. |
| Load testing (Azure Load Testing) | Proves capacity, not how you handle failure. Run it *together with* chaos for the best game days. |
| Manual "unplug it" drills | Fine for a first session. You cannot repeat them exactly or audit them. |

> **Know the limit:** an experiment only proves behaviour for the faults Chaos Studio can create, on targets it supports, at that load, on that day. It cannot fault what is not in its list, such as Container Apps today. A staging environment smaller than production can pass while production fails. So a pass is evidence, not a promise.

**Special cases:**

- **Autoscale hides the result.** The scale set may replace the lost zone's servers within minutes. So "no impact" could mean the zones are independent, or that autoscale was fast. Write down what autoscale did, and decide which of the two you are testing.
- **Muted alerts during the drill.** A rule that mutes alerts during a maintenance window also mutes them on game day. Do not run experiments inside those windows. Testing that the alert call arrives is part of the test.
- **Cancel before you remove access.** Cancelling an experiment ends the fault through the service. Removing the identity's role is the last-resort brake. It can leave resources broken for you to fix by hand. Check the current docs for how each fault cleans up.
- **Shared staging.** Another team's load test at the same time makes your clean result unclear. Book game days on a shared calendar.

#### Production configuration checklist

| Area | HorizonCloud standard |
|---|---|
| Where to run | Always staging first. Production only with a written hypothesis (what you expect), a stop condition, a named person watching and a change record. |
| Targets | Register only the resources in scope, and turn on only the capabilities you plan to use. No "enable all faults" on production clusters. |
| Identity | One **user-assigned managed identity for each group of experiments**, with the smallest role on each target. Removing that role is the emergency brake. |
| Networking | AKS faults on private clusters need network access to the cluster API. Check the current docs for VNet injection (running inside your network). Agent-based faults need the agent to reach the Chaos Studio addresses. |
| Observability | Mark the experiment's start and stop times on dashboards. Check that alerts fire during the experiment. If they do not, you have found a real gap. |
| Experiments as code | Experiments written in Bicep in the platform repo. The pipeline starts them for staging, and a person starts them for production. |
| Cost traps | Little direct cost. But faults that cause **autoscale** or **failover** cost money and data transfer. So do long stress faults on large pools. |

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

HorizonCloud runs this loop every month. One of the two ways out of Observe is the stop button:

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

Hypothesis: "Losing zone 1 slows the queue but loses no jobs." Stop rule: any job that fails without a retry, or a queue age above 45 minutes. Normal state: fewer than 50 waiting jobs and a p95 transcode time of about 12 minutes. All numbers are illustrative.

| Time | What happens | What the team watches |
|---|---|---|
| 14:00 | Normal state confirmed for 15 minutes | 38 jobs in the queue, no failed jobs |
| 14:15 | Experiment starts: zone 1 servers shut down cleanly | A third of the servers disappear |
| 14:17 | Queue grows to 140 jobs | Jobs from zone 1 return to the queue from their checkpoints (saved progress) |
| 14:19 | Autoscale adds servers in zones 2 and 3 | Capacity is coming back |
| 14:24 | The "Transcode queue age above 20 minutes" alert fires | The call goes out, but to the Shop on-call team, not Learn's |
| 14:25 | The fault ends and zone 1 restarts | Scale-in (removing servers) follows a few minutes later |
| 14:40 | Queue back to normal | Zero jobs lost |

The hypothesis was right. The finding was the alert. It fired nine minutes after the fault started, and it called the wrong team. This is a typical game-day result. The design was fine. The setup around the people was not.

#### Configure it

HorizonCloud's year-one targets are only what it really runs: the transcoding scale set, Cosmos DB and Key Vault. At the time of writing, Chaos Studio has **no Container Apps target** in its fault list. So on game day, the Shop's Container Apps are tested by restarting copies from a script (see the war story).

Check the current fault list before you assume this is still true.

Register the staging scale set as a target, turn on one capability, and give the experiment identity access. This shows the **shape only, so check the current API version and capability names**:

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

The hypothesis for this one: losing a third of the servers slows the transcode queue but loses no jobs. That is because work is saved at checkpoints and the scale set refills the other two zones.

In year two, when the first cluster arrives, the same pattern extends to AKS through the Chaos Mesh target. Then the experiment itself can stop `stock-api` copies.

#### Field notes

**War story.** HorizonCloud's first game day was in staging. A script restarted one stock-api copy every two minutes for ten minutes, because Chaos Studio had no Container Apps fault for this. The hypothesis was "no visible errors, because there are three copies behind a readiness probe (a check that a copy can take traffic)".

The result was a 4% error rate for the whole ten minutes. The probe only checked that the program was running, not that its database connections were ready. So new copies got traffic before they could handle it.

The fix was one line in the probe. Finding it in staging on a Tuesday cost nothing. Finding it on Black Friday would have cost real orders.

> **Interview check:** What limits the damage a Chaos Studio experiment can do? **Answer:** You must register targets and capabilities yourself. The experiment's managed identity can only fault resources it has RBAC on. Removing that role is the emergency brake.

> **Mini-challenge:** Amit suggests running the zone-down experiment in production at 09:00 on Black Friday, "because that's when it matters". Ritu says no. Vikram asks you to decide. What do you recommend?
>
> <details><summary>Answer</summary>
>
> Not on the busiest day. On Black Friday you need all your spare capacity, and a failed experiment costs real orders.
>
> The right order is: pass in staging, then run once in production on a quiet weekday morning with little traffic. Have a written hypothesis, a stop rule, the on-call engineer watching and a change record. Then **stop all experiments** for the busy week.
>
> Amit's idea is still right: you need proof that the zones hold *under heavy load*. To get it safely, run the staging experiment together with an Azure Load Testing run at Black Friday volume.
>
> </details>

> 🔗 **Deep dive:** [Blameless postmortems and chaos engineering](#sre-postmortems-chaos) covers hypotheses, stop conditions and the game-day template. (A blameless postmortem is an incident review that blames no person.) Zone and region failover design is in [Zones, BCDR and composite SLAs](#az-bcdr).

### Azure App Configuration

#### What it is and the problem it solves

**In plain English:** App Configuration is one central list of settings and on/off switches that all your services read. Change a value there, and the apps see it within seconds, without a new deploy.

**Azure App Configuration** is a managed store for **application settings and feature flags**. Without it, settings are built into each container image or spread over many app settings pages. With it, every service reads from one place.

It filters by **key prefix** (the start of the name) and **label** (HorizonCloud uses labels for environments: `dev`, `stg`, `prod`). For example, the prefix `Shop:` with the label `prod` gives you only the live settings of the shop. It adds four things that plain app settings do not have:

- **Feature flags.** They have filters for a percentage rollout, time windows and chosen users or groups. Apps read them with the Microsoft Feature Management libraries.
- **Key Vault references.** A setting can hold a *pointer* to a Key Vault secret, not the secret itself. The app follows the pointer with **its own identity**. App Configuration never sees the secret value.
- **Dynamic refresh.** Apps can pick up changes without a restart. They either check one "sentinel key" (a signal value) regularly, or react to change events through Event Grid.
- **Snapshots.** These freeze a chosen set of settings as a named version that cannot change. You can release it and roll back to it.

**An everyday comparison:** a building's central control panel. Before, each room (service) had its own heating control, light switches and door codes on a sticky note (settings built into the image). App Configuration is the panel in the building office.

It is one place to change the temperature, with a main switch for each floor (feature flags). Next to it is a locked key cabinet (Key Vault) that the panel can point to but never opens itself.

But a building panel switches the lights off at once, and an app only notices at its next refresh. So "off" really means "off within one refresh interval, one app copy at a time".

This service would have saved HorizonCloud's Friday release. With the new discount code behind a feature flag, the fix is to turn one flag off. That takes seconds, with no new deploy and no pipeline password.

**Tiers:**

| Tier | SLA | What it includes | Use it for |
|---|---|---|---|
| **Free** | None | Feature flags and snapshots, small limits | Personal experiments |
| **Developer** | None | Feature flags and snapshots, more room than Free | Dev and test stores |
| **Standard** | Yes | Adds **Private Link, customer-managed keys, soft delete and geo-replication** | The default for production |
| **Premium** | Yes | Everything in Standard, at larger scale. Check the current docs for the extra features and limits. | Busy production systems |

Check the current docs for request and storage limits in each tier. They matter for apps that call often.

> **Aha!** A security review asks for exactly these four production features: Private Link, CMK, soft delete and geo-replication. So the tier choice is easy. Production means Standard or Premium. Free and Developer have no SLA (uptime promise) at all.

#### When to use it and when not

Use App Configuration when:

- several services share settings, and you are tired of changing the same value in six places;
- you want **feature flags** for safe releases, kill switches (turn a feature off at once) or gradual rollouts by percentage or group;
- you want **one place with a record** of who changed which setting and when;
- you need to change settings **without a new deploy**.

Do not use it for:

- **secrets.** Keep secrets in Key Vault and put a Key Vault *reference* in App Configuration;
- **large data**, such as product catalogues or ML (machine learning) models. It stores key-value pairs for settings. It is not a database;
- **lookups on every request** in busy code without caching. The providers (client libraries) save values and refresh them for you. Do not call the REST API on every request;
- **infrastructure settings** that only your IaC reads, like server sizes. Those belong in Bicep parameter files or deployment stacks.

App Configuration compared with related options:

| Need | Best fit |
|---|---|
| Secrets, keys and certificates | **Key Vault** ([Chapter 6](#azs-security)) |
| Settings and flags shared by services | **App Configuration** |
| Settings for only one app | App Service or Container Apps app settings, with Key Vault references |
| Experiments that measure each version | App Configuration **variant feature flags** with Application Insights data. Check the current docs for the status of the experiment feature. |

> **Know the limit:** a flag changes which code runs. It cannot undo the orders the bad code already saved. It only protects code written behind it. App Configuration is not a secret store or a database. Free and Developer have no SLA, so production must never depend on them.

**Special cases:**

- **Idle workers never refresh.** In ASP.NET Core, incoming requests start the refresh. A background worker with no HTTP requests must call `IConfigurationRefresher.TryRefreshAsync` on a timer.
- **The label you did not select.** `.Select("Shop:*", "prod")` loads only keys labelled `prod`. A key with no label is silently ignored. Select the no-label set first, then `prod` to override. A later select wins.
- **Targeting needs a fixed ID.** Guest shoppers may have no stable ID. Then a 10% rollout can show the new discount on one request and the old one on the next. Use a basket or session ID as the targeting user.
- **The store cannot be reached at startup.** Decide whether the app should stop with an error or start with safe default values. Set up the provider to match. A West Europe copy only helps if the provider is set to use it.

#### Production configuration checklist

| Area | HorizonCloud standard |
|---|---|
| Tier | **Standard** for production (`appcs-horizon-prod-uks`). Developer for dev and staging stores. |
| Layout | One store per environment, not per service. Key prefixes for each product (`Shop:`, `Learn:`, `Insights:`), and labels for settings that differ by region. |
| Networking | **Private Endpoint** in the hub, with public network access **off**. Pipelines that write settings run on private runners or agents (build machines). |
| Identity | **Turn off access keys** (local auth). Apps get **App Configuration Data Reader** through managed identity. Only the pipeline identity gets **App Configuration Data Owner**. Apps also need **Key Vault Secrets User** on the vaults their references point to. |
| Encryption | A customer-managed key from Key Vault where policy requires it (Standard and Premium only). |
| Protection | **Soft delete** with **purge protection** (no permanent delete before the wait ends) on production stores. |
| HA and DR | **Geo-replication**: a copy in West Europe (`appcs-horizon-prod-uks` with a `weu` replica). Providers can switch to copies automatically. Check the current docs for your language's provider. |
| Releases | Setting changes go through Git and the pipeline. For a release, create a **snapshot** and point the app at it. To roll back, point at the previous snapshot. |
| Feature flags | Every risky change is released behind a flag. Every flag has an owner and a removal date. Kill switches for payment, discount and AI features. |
| Cost traps | Apps that check every second, instead of using a sentinel key and a sensible refresh time. One store per microservice. Premium for a store used by three apps. |

"Why does an on/off switch need a removal date?" Ashok asks.

"Because in a year, nobody will know what it turns off," Amit says. "And nobody will dare to try."

> **Watch out!** A broken Key Vault reference fails *in the app*, at startup or refresh, not in App Configuration. If the app's identity has no access to the vault, App Configuration still returns the reference. Then the provider throws an error when it tries to follow it. Test this path in staging with the real identity.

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

The engineer does one thing, at the very top. The shopper at the bottom notices nothing:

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

The same discount bug, released two ways. The times are illustrative:

| Step | Month 9: code with no flag | After: code behind `Checkout.NewDiscount` |
|---|---|---|
| Who gets the new code | Every shopper at once | 10% of shoppers, chosen by the targeting filter |
| Error alert fires | 16:02 | 16:02, with a tenth as many affected shoppers |
| Decision | Deploy the old release again | Turn the flag off |
| Sign-in needed | The pipeline's service principal secret, with one copy expired | The on-call engineer's own Entra sign-in, with Data Owner on the store |
| Shoppers back on the old code | About 16:42 | About 16:05. Each app copy sees the change at its next refresh, within 30 seconds. |
| Code changes needed to recover | A new deploy | None |

The bug still needed a proper fix on Monday. But the time shoppers could hit it fell from 40 minutes to about three. The share of shoppers who got the new code fell from everyone to a tenth.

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

This is how .NET reads it, with Key Vault references and feature flags. The method names follow the current provider, so **check the current docs** for your provider version:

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

**War story.** In the first week of using Key Vault references, basket-api crashed at startup in production but not in staging. In staging, the app ran with an identity set up by a developer, with wide access to the vault. In production, its managed identity had **App Configuration Data Reader** but nothing on Key Vault.

App Configuration returned the reference. The provider tried to follow it, and Key Vault said 403 (access denied). Shweta, the security engineer, added a deployment check. For every Key Vault reference in a store, the app that reads it must have **Key Vault Secrets User** on that vault.

> **Interview check:** When App Configuration holds a Key Vault reference, who reads the secret? **Answer:** The application, with its own identity. App Configuration stores only the secret's address (URI) and never sees the value.

> **Mini-challenge:** Shweta asks to move the payment partner's API key from a Container Apps secret into App Configuration, "so everything's in one place". Amit runs `az appconfig kv set --key Shop:Payments:PartnerApiKey --value <the key>`. What is wrong, and what should he have run?
>
> <details><summary>Answer</summary>
>
> He stored the secret **value** in App Configuration. Now anyone with App Configuration Data Reader can read it, and it is in the store's change history too.
>
> The right command is `az appconfig kv set-keyvault` with the Key Vault secret's URI, as in the setup above. The app's identity also needs **Key Vault Secrets User** on that vault. The value has been exposed, so change the key with the payment partner. Deleting the entry is not enough.
>
> </details>

> 🔗 **Deep dive:** Read [Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code). It explains feature flags as a way to release. It also explains why a deploy is not the same as a release. Key Vault itself is covered in [Chapter 6](#azs-security). For more detail, see [Managed identities and Key Vault](#sec-managed-identity).

## Delivery platform services

Both tools carry a change from a laptop to production. On a bad Friday, they must also carry it back.

### Azure DevOps vs GitHub Actions

#### What it is and the problem it solves

**In plain English:** both are robots that take code from a pull request (a request to merge a change) to production. The robot is not the hard part. The hard part is what the robot may touch, and how it proves to Azure who it is.

Both are **release platforms**. They hold your code, build it, test it and deploy it to Azure. They do many of the same things. Most interview questions really ask "which one, and how do you connect it to Azure safely?"

- **Azure DevOps** is a set of tools. **Boards** tracks work. **Repos** holds Git code. **Pipelines** does CI/CD (automatic build and release), written as YAML stages or the classic way. **Artifacts** stores packages. **Test Plans** is for manual and exploratory testing. Pipelines deploy through **service connections** (saved links to Azure). They protect production with **environments** that have **approvals and checks**.
- **GitHub** is a developer platform: code repositories, pull requests, **GitHub Actions** for CI/CD, **GitHub Advanced Security** (scans code and finds secrets), packages and Copilot. Actions deploy to Azure through **OIDC federation**. They protect production with **environments** that have **required reviewers**, wait timers, branch rules and custom rules.

Both solve the same problem: moving a change from a laptop to production **in the same way every time, with proof**. If you set them up carelessly, both cause the same problem too. A pipeline is a robot with many rights. HorizonCloud's expired secret, stored in three places, is the usual failure.

The modern answer is **workload identity federation**, which both platforms support.

**An everyday comparison:** a hotel key card. The old way was to copy the master key (a client secret) and leave copies in drawers (pipeline variables, `.env` files). It never expires on a schedule of its own, or it expires at the worst moment. Anyone who finds a copy can walk in.

The new way works like this:

- Each time the pipeline arrives, it shows its booking. This is a short-lived **OIDC token** signed by GitHub or Azure DevOps. It names the exact repository, branch or environment.
- Entra ID checks the booking against a **federated identity credential** (the trust rule).
- It gives a key card (an Entra access token) that works for an hour.

There is nothing to steal and nothing to change regularly.

But a hotel desk only looks quickly at your booking, and Entra compares the exact words. So a booking for a branch instead of an environment is refused, even when everything else is right.

These facts about federation are confirmed for 2026:

- **Federated identity credentials** work on **app registrations** and on **user-assigned managed identities**.
- Using a **managed identity as a federated credential** went GA on 2025-05-08. It works in one tenant or across tenants, without secrets.
- **Flexible federated identity credentials** allow pattern matching on claims for GitHub, GitLab and Terraform Cloud. They are in preview. An early Entra blog post called them GA. But the Learn page (updated September 2026) and Microsoft's February 2025 summary both list them as preview.

#### When to use it and when not

Neither choice is wrong. Only the reasons can be wrong. These are the signals HorizonCloud used:

| Signal | Leans to |
|---|---|
| Code is already on GitHub. Developers want PR checks, Copilot and Advanced Security in one place. | **GitHub Actions** |
| You use **Azure Boards** and **Test Plans** a lot, with regulated sign-off steps already set up there | **Azure DevOps** |
| You need many ready-made deployment **checks** (business hours, an Azure Monitor alert query, a call to a REST API or Azure Function, required templates) without writing your own | **Azure DevOps** environments |
| Open-source or inner-source (open inside the company) work across many teams and organisations | **GitHub** |
| A mix of both | Both can exist together: Azure Boards links to GitHub commits and PRs. But pick **one main deployment system** for each workload. |

"So which one is better?" Vikram asks.

"Where does our code live?" you ask back.

"On GitHub."

"Then start there. The security works the same way in both."

Microsoft still invests in both. Most new developer features appear in GitHub first. Azure DevOps is still supported. Check the current roadmaps before you bet ten years on either one.

Bad habits, whichever you choose:

- **Client secrets** in pipeline variables or repository secrets for Azure access. Use OIDC.
- **One identity for every environment.** If a dev workflow can deploy to production, one typing mistake can cause a breach.
- **Contributor on the whole subscription** for the deploy identity. Limit it to the resource groups it deploys.
- **Public runners (shared build machines) deploying to private resources** by opening firewalls for a while. Use private runners or agents instead.
- **Third-party actions without a fixed version** (`uses: some/action@main`). Pin them to a full commit SHA (the exact version ID).

> **Interview tip:** Someone asks "Azure DevOps or GitHub?". Do not pick a side in your first sentence. Say: "Both support OIDC federation, environments and approvals, so the security model is the same. I choose based on where the code and the planning already live, and I keep one main deployment system for each workload." Then give the signals.

> **Know the limit:** federation removes the stored secret, not the rights. A hacked workflow that passes the environment gate still gets a token with every right its identity has, for about an hour. Federation also does not check the code being deployed. Reviews, required checks and pinned actions do that.

**Special cases:**

- **Pull requests from forks** (copies of your repository). By default, their workflows do not get write rights such as `id-token: write`. This protects you. Do not get around it with `pull_request_target`.
- **Renaming or moving the repository.** The subject contains the owner and repository name, so the federated credential stops matching. Update the credential in the same change.
- **Approvals during an incident.** If reviewers cannot approve their own runs, one on-call engineer alone cannot release the rollback at 02:00. Always have two people on the rota who can approve production.
- **Long jobs outlast the token.** The Entra access token lasts about an hour. A longer deploy can fail part of the way. Split the job, or sign in again before the long step. Check the current `azure/login` docs.

#### Production configuration checklist

| Area | GitHub Actions | Azure Pipelines |
|---|---|---|
| Azure sign-in | `azure/login` with **OIDC** (`permissions: id-token: write`). No `AZURE_CREDENTIALS` secret. | **Service connection** using **workload identity federation**. No service connections that use secrets. |
| Identity design | One **user-assigned managed identity** for each repo and environment (`id-horizon-shop-deploy-prod`). Its federated credential subject names the **environment**, for example `repo:horizoncloud/horizon-shop:environment:production`. | One service connection per environment, each with its own identity. Limit which pipelines may use it. |
| RBAC | The smallest role at **resource-group** level. Add data-plane roles (Key Vault, App Configuration) only where the pipeline really writes to them. | Same. |
| Production gate | **Environment** `production` with **required reviewers**, deploys from branch `main` only, and an optional wait timer. | **Environment** `production` with **approvals**, branch control, business-hours and required-template checks. Put approvals on the service connection too. |
| Runners / agents | GitHub-hosted runners for builds. Self-hosted runners, or runners on a private network, for deploys to private endpoints. Check the current docs for Azure private networking with hosted runners. | Microsoft-hosted agents for builds. Self-hosted agents or Managed DevOps Pools in your VNet for deploys. Check the current docs for Managed DevOps Pools status. |
| Supply chain (the outside code you use) | Pin actions by SHA. Give each job the fewest `GITHUB_TOKEN` rights. Use Dependabot and secret scanning. Use artifact attestations when you need proof of where a build came from. | Pin task major versions. Use YAML templates with `extends` and a required-template check. |
| Secrets in pipelines | None for Azure. Anything else comes from Key Vault at run time. | Same. Variable groups linked to Key Vault if needed. |
| Cost traps | Large runners left as the default. Matrix builds that start 40 jobs for each PR. Build files kept for the maximum time. | Parallel jobs bought to fit the busiest time. Self-hosted agent VMs running all night. |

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

These are the steps in the OIDC token swap:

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

Suppose the discount bug had been released without a flag. This is the rollback before and after the move to federation. The times are illustrative:

| Step | Month 9: secret-based service principal | After: OIDC and a `production` environment |
|---|---|---|
| Start the rollback | Run the release for the previous build again | Run the deploy job again with the previous image tag, which is the Git SHA |
| Sign in to Azure | Secret copy 1 has expired, so it fails. Find copy 2, update it and try again. | The job asks for an OIDC token, and Entra matches the `environment:production` subject |
| Approval | None. Anyone with pipeline rights could deploy. | A second on-call reviewer approves in GitHub |
| Deploy | Container Apps revision updated | Container Apps revision updated |
| Total | About 40 minutes | About 8 minutes |

Federation did more than remove a secret. It removed the step that failed under pressure. It also added an approval that leaves proof for the next audit.

#### Configure it

Create the deploy identity and its federated credential for the GitHub `production` environment. Then limit its role:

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

This is the GitHub Actions deploy job. The client, tenant and subscription IDs are **not secrets**. They are stored as environment variables:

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

The Azure Pipelines version uses a service connection with workload identity federation and an environment with approvals. When you create the service connection, Azure DevOps generates the issuer and subject it will send. They look like `https://vstoken.dev.azure.com/<organisation-id>` and `sc://<organisation>/<project>/<service-connection>`. **Shape only, so check the current docs**:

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

> **Watch out!** The federated credential's **subject must match exactly**. A job without `environment: production` sends a subject that ends in `ref:refs/heads/main`, not `environment:production`. Entra rejects it with a "no matching federated identity record" error. This means the system works: only jobs that passed the production gate can get production tokens.

#### Field notes

**War story.** After moving to OIDC, HorizonCloud's first production deploy failed with exactly that subject mismatch. Amit had created the federated credential for `ref:refs/heads/main`. That would have let *any* workflow on main deploy to production, approved or not. The failure showed the gap.

Ritu's standard now says: production federated credentials name the **environment**, never the branch, and the environment has the required reviewers. The expired-secret rollback problem at the start of this chapter is gone, because there is no secret left to expire.

> **Interview check:** Why should a production federated credential's subject name the GitHub environment and not the main branch? **Answer:** Because only jobs in the `production` environment have passed its required reviewers. So an unapproved workflow on main cannot get the token.

> **Mini-challenge:** Find the bug. A new deploy job has `environment: production` and a `permissions:` block on the job with only `contents: read`. It fails at the `azure/login` step with an error about the OIDC token. The federated credential is correct. What is missing?
>
> <details><summary>Answer</summary>
>
> `id-token: write`. A `permissions` block on a job replaces the default rights. So the job may no longer ask GitHub for an OIDC token. Add `id-token: write` next to `contents: read`, as in the deploy job above. Change nothing else. Do not add a client secret "to get it working".
>
> </details>

> 🔗 **Deep dive:** [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation) builds CI/CD without secrets from start to end. A full plan-approve-apply workflow is in [GitHub Actions: Terraform with OIDC, plan, approval, apply](#az-iac/h-github-actions-terraform-with-oidc-plan-approval-apply). Deployment strategies and DORA metrics (four measures of release performance) are in [CI/CD: the conveyor belt](#services-deployments/h-ci-cd-the-conveyor-belt). Quality gates for AI releases are in [CI/CD eval gates and safe rollouts](#llmops-cicd-gates). Pipeline security is in [Secure SDLC and incident response](#sec-devsecops).

## Decision matrix for this chapter

You rarely have to pick only one of these services. The skill is to know which question each one answers, and where each signal or change belongs. For example, a trace tells you where checkout is slow, and a flag turns the new code off.

| Question you're asking | First choice | Runner-up | Why |
|---|---|---|---|
| "Why was *this* request slow?" | Application Insights | Log Analytics joins | Shows the whole transaction with one trace ID |
| "What's the p99 latency trend per route?" | Managed Prometheus (histograms) | Application Insights metrics | Cheap time series, PromQL, kept 18 months |
| "Is the AKS node pool healthy?" | Managed Prometheus plus Container insights logs | Self-hosted Prometheus | Metrics in the Azure Monitor workspace; events and container output in Log Analytics |
| "Show ops and platform teams one view" | Azure Managed Grafana (Standard) | Azure Monitor workbooks | Mixed sources, shared folders, dashboards as code |
| "Keep audit logs for a year cheaply" | Log Analytics, Auxiliary / Lake plan | Storage Account via diagnostic settings | You can search it when needed. No alerts on that table. |
| "Cut verbose logs before we pay for them" | DCR transformation | Basic plan | You never pay for data you drop. Basic still charges for incoming data. |
| "Prove failover really works" | Azure Chaos Studio | Manual drills | You can repeat it, RBAC limits it, and it is kept as code |
| "Turn a broken feature off in seconds" | App Configuration feature flag | Redeploy | No pipeline, no passwords, with a record |
| "Share settings across 12 services" | App Configuration with labels | App settings per service | One place for the truth, with dynamic refresh |
| "Give a setting a secret value" | Key Vault reference in App Configuration | Secret in app settings | The app reads it with its own identity |
| "Deploy to Azure without stored secrets" | OIDC federation (either platform) | Secret-based service principal | Short-lived tokens, nothing to change regularly |
| "Gate production deploys" | GitHub environment with required reviewers, or Azure DevOps environment with approvals and checks | Manual process | It leaves proof, and the federated subject links tokens to the gate |

Ask what kind of signal it is before you ask where to send it:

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

Is a blog post older than one of these dates? Then check it before you copy it:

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

> **Mini-challenge:** Horizon Learn wants to keep every video player error log for 13 months, for handling disputes. It wants an alert when the error rate goes over 2%, and the bill must not grow. Design this with the services in this chapter.

<details><summary>Answer</summary>

Send a player error **counter** as an OpenTelemetry metric through Application Insights. Alert on the rate with an Azure Monitor metric alert. Metrics can alert, and they are cheap. (In year two, when managed Prometheus runs, a Prometheus rule group does the same job, with 18 months of storage built in.)

Send the raw error **log lines** to a Log Analytics table on the **Auxiliary / Lake** plan, with long-term retention for disputes. The alert does not use that table, so it does not matter that the plan cannot alert.

Use a DCR to drop debug-level player logs completely. Write down that the error-rate alert is on the metric. Then nobody later "fixes" the plan and breaks the alert.

</details>

### Production checklist

A one-page summary of everything above, in the order Ritu's platform review checks it.

"Do I need a tick in every box?" Amit asks.

"A tick or a reason," Ritu says. "An empty box with a reason is a decision. An empty box without one is a surprise."

**Telemetry**

- [ ] One Log Analytics workspace per region and environment. Separate workspaces only for real boundaries.
- [ ] Every table has a plan chosen on purpose: Analytics (has alerts or is needed in incidents), Basic (searched sometimes), Auxiliary / Lake (audit, no alerts).
- [ ] DCR transformations remove noise and hide personal data before storage.
- [ ] Azure Policy applies diagnostic settings, to resource-specific tables, with chosen categories.
- [ ] AMPLS with a hub Private Endpoint. Public sending and searching turned off once all sources are private.
- [ ] Application Insights is workspace-based, one resource per product and environment, local auth off, data sent with managed identity.
- [ ] Use one telemetry SDK per process. Use Microsoft OpenTelemetry Distro for new .NET, Node.js and Python. Use Azure Monitor distro for Java and current users. Use .NET SDK 3.x for upgrades from classic 2.x.
- [ ] Managed Prometheus on every AKS and Arc cluster, sending to a regional Azure Monitor workspace. Check the number of series every month.
- [ ] Managed Grafana on **Standard**, private, with a managed identity and roles given to Entra groups. No Essential instances left.

**Resilience and configuration**

- [ ] Chaos experiments kept as code, staging first, with a hypothesis, a stop rule and an identity limited to the targets.
- [ ] Classic experiments listed for moving to workspaces and scenarios once those reach GA.
- [ ] App Configuration on Standard or Premium for production: Private Endpoint, keys off, purge protection, a copy in another region.
- [ ] Every risky change is behind a feature flag, with an owner and a removal date.
- [ ] Every Key Vault reference has a matching Key Vault Secrets User role for the app that reads it.

**Delivery**

- [ ] No client secrets for Azure access in any pipeline. Only OIDC or workload identity federation.
- [ ] One deploy identity per repo and environment. Production subjects name the environment, not the branch.
- [ ] Production environments have required reviewers or approvals and checks.
- [ ] Deploys to private resources run on private runners or agents.
- [ ] Third-party actions pinned by SHA. Fewest token rights for each job.

## Check your understanding

1. A team moves its biggest table to the Auxiliary / Lake plan. Name the one thing that stops working without any warning.

<details><summary>Answer</summary>

Log alerts on that table. Auxiliary / Lake tables do not support alerts. Keep tables with alerts on Analytics, or move the alert to a metric.

</details>

2. What happens if the production workspace reaches its daily cap in the middle of an incident?

<details><summary>Answer</summary>

Paid data stops coming in until the daily reset. So the incident's logs, and the log alerts built on them, disappear. Use caps in dev and test. In production, use a data volume alert.

</details>

3. Why is a `user_id` label on a Prometheus metric a cost problem, and where does per-user detail belong?

<details><summary>Answer</summary>

Every different label value creates new series. You pay per sample, so the bill grows with the number of users. Per-user detail belongs in traces and logs.

</details>

4. The discount bug is live. Do you turn off the flag or roll back the release first, and what can neither one undo?

<details><summary>Answer</summary>

Turn off the flag. It takes seconds and needs no pipeline. Then calmly fix it with a new release or roll back. Neither one undoes orders the bad code already saved. Those need a data fix.

</details>

5. A chaos experiment passes in staging. Can you tell the insurer that production survives losing a zone?

<details><summary>Answer</summary>

Not from that alone. It is proof for that fault at staging's size and load. Run it once in production with little traffic, together with a load test, before you claim it.

</details>

6. Why does HorizonCloud's production federated credential name the GitHub environment and not the `main` branch?

<details><summary>Answer</summary>

Only jobs in the `production` environment have passed its required reviewers. A branch subject would let any workflow on `main` get a production token, approved or not.

</details>

## Key takeaways

1. **Azure Monitor is a family, and Log Analytics is the log store.** The **table plan** and the **DCR** decide most of the bill. Auxiliary / Lake tables cannot alert.
2. **Application Insights is workspace-based only.** New .NET, Node.js and Python apps use the **Microsoft OpenTelemetry Distro**. Java and current users stay on the **Azure Monitor OpenTelemetry Distro**. Classic .NET 2.x moves to **SDK 3.x**. Never run two SDKs in one process.
3. **Metrics go to an Azure Monitor workspace** through managed Prometheus, and are kept for 18 months. Labels that contain IDs create far too many series.
4. **Managed Grafana Essential is deprecated.** For new work, only use Standard (X1 or X2).
5. **Chaos Studio is still alive.** Workspaces and scenarios are now generally available, and classic experiments get critical fixes only. Registering targets and RBAC limit the damage.
6. **App Configuration** holds settings and flags and **points to** Key Vault for secrets. You need **Standard or Premium** for Private Link, CMK, soft delete and geo-replication.
7. **Azure DevOps vs GitHub Actions** depends on where code and planning live. The security model is the same: **OIDC federation, environments and approvals**, with one identity per environment.

## Next steps

- [Chapter 8: AI and data analytics services](#azs-ai-data)
- [Which Azure service should I pick?](#azs-chooser)
- [Interview bank, Tier 3](#azs-interview-tier3)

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
