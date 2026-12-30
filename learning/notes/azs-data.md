---
title: Chapter 8 · Data platforms and analytics
track: Azure Services Field Guide
date: 2026-12-30
summary: How HorizonCloud brings its data together with Azure Data Factory, Fabric Data Factory, Microsoft Fabric and Azure Databricks. It shows when each one is right, how one job can stop everybody's reports, and why rights don't travel from one platform to the other. With production checklists, reference designs, Bicep, and a table of the other data services you meet.
---

Monday, 09:00. The leaders open the sales dashboard, and a small circle turns. Nothing is broken. Somewhere in the same building, a notebook started its weekly work half an hour ago.

On Wednesday, somebody asks one short question, and gets two answers. After this chapter, you can choose where your data lives, bring it there every night, and say who may see it.

## Learning objectives

After reading this page, you'll be able to:

- Say when Azure Data Factory stays, and when new work starts in Fabric.
- Choose between Microsoft Fabric and Azure Databricks.
- Stop one job from slowing down everybody's reports.
- Explain why rights don't travel from one platform to the other.
- Recognise the other Azure data services, and know what to do if you inherit one.

## In short

A data platform is the place where a company's data comes together, so that people can ask questions about it. You can choose one with three questions:

1. **How does the data get in?** By copying it on a schedule, by keeping a copy in step, or by linking to it.
2. **Where do people work with it?** In reports, or in code?
3. **Who may see what?** And is it true in every tool?

These are the services of this chapter:

- **Azure Data Factory (ADF)** copies and changes data on a schedule. It's still supported. Microsoft recommends **Fabric Data Factory** for new work.
- **Microsoft Fabric** is an analytics platform that's ready to use online. Everything in it works on one shared data lake, **OneLake**. It fits teams that live in Power BI.
- **Azure Databricks** is a platform for teams that write code on large data. Its catalogue, **Unity Catalog**, holds the list of data and the rights. It fits data engineering and machine learning.

Fabric and Databricks work together more than they compete. Both store tables in the open **Delta** format, so one copy of the data can serve both.

Remember three facts through this chapter:

- **Capacity is a shared fuel tank.** In Fabric, everything on the same capacity shares its computing power. One heavy job can slow down all reports.
- **Rights don't travel.** Fabric can show the tables of Databricks without a copy. But the rules of Unity Catalog don't come with them. You set them again in Fabric.
- **Purview data governance is retiring.** Microsoft announced it on 2026-11-12, and support ends on 2027-11-12. New work goes in the **OneLake catalog** or in **Unity Catalog**.

> **Aha!** "Fabric or Databricks?" sounds like a question about products. It's really a question about people. Which team works there every day, and in which language? If two teams need two platforms, that's fine. Two copies of the data, and two answers to "who may see it?", are not.

## Words you need

| Word | Simple meaning |
|---|---|
| Data lake | One large store for data of any kind, kept as files |
| Lakehouse | Files in a data lake with database features |
| Warehouse | A database built for reports over many rows |
| Delta table | Files plus a log of changes, so they behave like one table |
| Pipeline | Steps that move or change data, in a fixed order |
| Spark | A program that shares big data work between many machines |
| Notebook | A page with code that you run piece by piece |
| Bronze, silver, gold | Raw data, cleaned data, data ready for reports |
| Capacity | A block of computing power that you rent in Fabric |
| Mirroring | Keeping a copy in step with its source, with no pipeline to build |
| Shortcut | A link to data in another place, with no copy |
| Gateway | A program inside your network that lets a cloud service reach your servers |
| Catalogue | The list of data, with owners and permissions |
| Row filter, column mask | Rules that hide some rows, or change what you see in a column |

## The business problem

It is month 11 at HorizonCloud, but the trouble starts a few weeks earlier.

**Monday, 09:00.** The leaders open the sales dashboard of Horizon Insights, and it doesn't load. It's the same every Monday. Nisha, the data and AI lead, finds the reason in the end: a notebook that starts at 08:30. The notebook and the dashboard use the same block of computing power. A second block solves it. But while she's looking, she finds more.

**Two data platforms by accident.** The BI (business reporting) analysts started in Microsoft Fabric, because they work in Power BI. Horizon Learn's recommendations team started in Azure Databricks, because they write Spark and train models. Both were good choices for the team. Nobody chose both for the company.

**A script on a laptop.** Finance needs its nightly ERP export in the data lake by 06:00. The ERP is the business system with the orders to suppliers and the accounts. In month 6 ([Chapter 5](#azs-integration)), you saw how it's done: somebody runs a small script on a laptop. Five months later, it's still the same laptop. It works, if nobody closes the lid.

**Two bills.** Ashok, the FinOps analyst, pays for both platforms. He'd like to stop one.

**Two answers.** On Wednesday, Shweta, the security engineer, asks one question: "Who can read our learners' email addresses?"

"In Databricks, nobody outside the support group," says Nisha. "The column is masked."

"And in Fabric?"

Nisha looks. A report needed that table in month 9. Databricks doesn't let Fabric mirror a table with such rules. So somebody made a copy by hand and put it into Fabric. The copy has all the addresses, and every analyst can open it.

For a moment, nobody says anything. Then Nisha does. "The rule was right. The copy just didn't know about it."

Nobody did anything forbidden, because there wasn't a standard for it yet. The copy is deleted before lunch. But the question stays on the whiteboard.

Sunita, the CEO, reads it there. "Do we need both platforms?" she asks. "And if we do, why do I get two answers?"

You write down what you've got. Next to each problem, you write the part of this chapter that solves it:

| The problem | What it really is | Where it's fixed |
|---|---|---|
| The dashboard stops on Mondays | Two kinds of work in one capacity | Microsoft Fabric: a capacity for each kind of work |
| The script on a laptop | A nightly copy that nobody watches | Bring the data in: a Copy job in Fabric Data Factory |
| Two data platforms, two bills | Two teams with different work | Fabric and Databricks: one rule each, one copy of the data |
| Two answers about the emails | Rights that don't travel | Who may see what in both platforms |

This is the design you are aiming for:

```mermaid
flowchart LR
  ERP["ERP on the company's<br/>own servers"]
  GW["On-premises<br/>data gateway"]
  OPS["Azure SQL Database<br/>and Cosmos DB"]
  SUP["Supplier price files"]
  ADF["Azure Data Factory<br/>existing pipelines"]
  subgraph fabric["Microsoft Fabric, for reports"]
    COPY["Copy job<br/>every night"]
    LAKE["Lakehouse in OneLake<br/>bronze, silver, gold"]
    PBI["Power BI<br/>dashboards"]
  end
  subgraph dbx["Azure Databricks, for machine learning"]
    UC["Unity Catalog<br/>gold tables"]
    ML["Model training"]
  end
  ENTRA["Microsoft Entra ID<br/>the same groups"]
  ERP --> GW
  GW --> COPY
  COPY --> LAKE
  OPS -->|"mirroring"| LAKE
  SUP --> ADF
  ADF -->|"bronze files, by shortcut"| LAKE
  UC -->|"metadata mirroring, no copy"| LAKE
  UC --> ML
  LAKE --> PBI
  ENTRA -.->|"rights"| fabric
  ENTRA -.->|"rights"| dbx
```

This chapter comes before AI for a reason. An assistant can only be as right, and as safe, as the data and the rights below it. So first the data, and then [Chapter 9, AI services](#azs-ai).

## Bring the data in

Data has to arrive before anybody can ask it a question. This part starts with the older service, because HorizonCloud already uses it. It also shows where new work starts.

### Azure Data Factory

#### What it is and the problem it solves

**In plain English:** Data Factory moves and changes large amounts of data on a schedule. It takes these tables or files from there and puts them here, every night, and tells you if it failed.

Azure Data Factory (ADF) is a managed **data integration and orchestration** service (it moves data and runs the steps in order). You define:

- **linked services** (connections);
- **datasets** (the shapes of data);
- **activities** (copy, data flow, stored procedure, notebook, web call);
- **pipelines** (activities in order, with dependencies).

**Triggers** start pipelines on a schedule, in fixed time windows (tumbling windows) or when a file arrives. **Integration runtimes (IRs)** are the machines that do the work:

- the **Azure IR** in Microsoft's cloud;
- a **self-hosted IR** on a machine inside your network;
- a **Managed VNet IR** that can reach private endpoints;
- the **Azure-SSIS IR** for moved SSIS packages.

**The everyday analogy:** the moving van. ADF does not live in your house or own your furniture. It arrives on schedule, loads from one address, maybe repacks on the way, unloads at another and leaves a delivery note. The self-hosted IR is a van parked inside your gated housing area, because the gate will not open for outside vans.

Where this comparison stops working: a moving van makes one trip. ADF makes the same trip every night. If last night's trip failed halfway, tonight's trip must not leave two sofas in the new house. So pipelines must be safe to run again.

##### Status in late 2026: supported, but not where new work starts

"Is Data Factory being switched off?" asks Vikram.

"No," you say. "But the new things are built in Fabric. So we keep the pipelines that work, and start new ones there."

- **ADF is still supported.** Microsoft has announced no end date for ADF itself.
- **Microsoft recommends Fabric Data Factory for new work.** The ADF introduction page now calls Fabric Data Factory "the next generation of Azure Data Factory". New users should start in Fabric. Existing work can be upgraded.
- **There are ways to upgrade.** You can **mount an existing ADF in Fabric** (show it inside Fabric). You can run an **assessment tool (preview)** and use a **PowerShell migration module**. **Global parameters become variable libraries** in Fabric. Suitable Mapping Data Flows upgrade to **MDF transforms** in Dataflow Gen2, which run on Spark and are GA.
- **Parts of ADF are being retired:**
  - **Workflow Orchestration Manager** (Managed Airflow in ADF) has accepted no new instances since 2026-01-01. It is replaced by the **Apache Airflow job** in Fabric.
  - **Memory Optimized data flows retire on 2027-04-01**; use General Purpose. Compute Optimized data flows retired in 2024.
- **Fabric does not yet do everything ADF does.**
  - About **90% of ADF activities** are available in Fabric.
  - **SSIS has no Fabric replacement** yet ("to be determined").
  - The **self-hosted IR** is replaced by the **on-premises data gateway** (Windows only, no containers, up to 10 nodes).
  - The closest match to the **Managed VNet IR** is the **VNet data gateway**, which you set up in your own VNet.
  - **Managed VNets and private endpoints in Fabric Data Factory** are listed as "to be determined".

```mermaid
flowchart TB
  START["New data movement need"] --> Q1{"Already on Fabric capacity,<br/>or planning to be?"}
  Q1 -->|"Yes"| FDF["Fabric Data Factory<br/>pipelines, Copy job, Dataflow Gen2"]
  Q1 -->|"No"| Q2{"Hard need Fabric cannot meet today?<br/>SSIS, managed private endpoints"}
  Q2 -->|"Yes"| ADF1["Azure Data Factory<br/>record the reason and a review date"]
  Q2 -->|"No"| FDF
  EXIST["Existing ADF factory"] --> Q3{"Works, and no driver to move?"}
  Q3 -->|"Yes"| KEEP["Keep on ADF, avoid retiring features,<br/>run the assessment tool yearly"]
  Q3 -->|"No"| MIG["Mount in Fabric, assess,<br/>migrate pipeline by pipeline"]
```

> 🔗 **Deep dive:** for how ADF works inside, see [Azure Data Factory and choosing an orchestrator](#de-adf-orchestration). This covers the framework driven by configuration data, triggers and floods of backfill runs. Read especially [ADF's status in 2026, and the Fabric path](#de-adf-orchestration/h-adf-s-status-in-2026-and-the-fabric-path) and [Integration runtimes: Azure, Self-Hosted and Managed VNet](#de-adf-orchestration/h-integration-runtimes-azure-self-hosted-and-managed-vnet). [Microsoft Fabric](#azs-data/h-microsoft-fabric) comes next in this chapter.

#### When to use it and when not

**Use ADF when:**

- You already run ADF pipelines that work, and nothing forces you to move. Keep them healthy and away from features being retired.
- You need to **move SSIS packages without changes**, through the Azure-SSIS IR.
- Your security rules **require managed private endpoints** from a Microsoft-run integration runtime, and Fabric does not yet offer this for your case.
- Your company has **no Fabric capacity** and no plan to buy it, and the work is normal scheduled copying and step control across Azure data services.

**Use Fabric Data Factory instead when:**

- The work is **new**, especially if the data goes into OneLake (Fabric's data lake), a Lakehouse or a Fabric Warehouse.
- You want one of these in the same platform. **Copy job** copies only new or changed data (incremental or CDC) without building a pipeline. **Mirroring** keeps a copy in step with no ETL (data loading code). You can also use **dbt jobs** or **Apache Airflow jobs**.

**Use neither when:**

- The work is **joining business processes**, with approvals and events from online services. That is Logic Apps ([Chapter 5](#azs-integration)).
- The work is **processing one event at a time** with delays of milliseconds. That is Functions or a streaming engine.
- The data is already in Databricks and you run the steps with Databricks tools. **Lakeflow Jobs** may be the simpler tool.

| Compared with | Choose ADF if | Choose the other if |
|---|---|---|
| Fabric Data Factory | You already use it, need SSIS, or have a strict private network rule | New work, data going to OneLake, Copy job, mirroring |
| Logic Apps | Moving large amounts of data on a schedule | Business events, approvals, linking online services |
| Databricks Lakeflow Jobs | Many different sources and targets across Azure | The pipeline is mostly notebooks and tables inside Databricks |
| Apache Airflow | Low-code steps that are native to Azure | Flows written as code (DAGs) that can move between clouds |

**Worked example: a safe backfill** (loading past data again). In month 8, the supplier prices pipeline must load a year of history again after a fix. It runs on a daily tumbling-window trigger, and each window takes about six minutes (illustrative).

| Setting | Without a limit | With max concurrency 4 |
|---|---|---|
| Windows to run | 365 | 365 |
| Runs at the same time | Up to 365 | 4 |
| Load on the SQL pricing database | Hundreds of connections in the first minute | Four steady copies |
| Time to finish | Fails partway because the database slows requests | About nine hours, overnight |

Each window writes with an upsert (update or insert) keyed on supplier, product and date. So a window that fails and runs again replaces its own rows and adds no duplicates.

> **Boundary check:** ADF runs steps and copies data. It is not the right tool for every data change. Heavy data changes are better in Spark, SQL or dbt, with ADF calling them. It does not make your pipelines safe to rerun for you. And Microsoft builds its next generation in Fabric. So new work should start in Fabric Data Factory, unless one of the listed gaps applies.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Factories | One shared factory | **One factory for each environment**. Git connected to the **dev factory only**. Test and production are deployed by pipeline from the published ARM templates or Bicep |
| Networking | Azure IR, public endpoints | **Managed VNet IR** with **managed private endpoints** to SQL, storage and Key Vault. **Public network access off** on the factory, with a Private Endpoint for editing (check the current docs for the factory's private link options). **Self-hosted IR** on at least two machines for on-premises sources |
| Identity | Keys in linked services | **System-assigned managed identity** for every Azure linked service. Secrets for outside sources in **Key Vault**, through a Key Vault linked service. Data roles on the target (for example **Storage Blob Data Contributor** on one container) |
| Encryption | Default | Your own key only where required |
| Data flows | Any compute | **General Purpose** compute; no Memory Optimized (retires 2027-04-01). Set a **time to live** on the data flow IR, so runs close together reuse a warm cluster |
| Triggers | Manual | Schedule or tumbling-window triggers with **max concurrency** (most runs at once) set, so a backfill does not start hundreds of runs together |
| Monitoring | Monitor tab | Diagnostics to Log Analytics (a table per resource type). Alerts on **failed pipeline runs** and **activities that run long**. Your own run log table |
| HA and DR | n/a | The factory definitions in Git are your disaster recovery; deploy again to the paired region. Self-hosted IR with several machines. Pipelines must be **safe to rerun** (idempotent) |
| Cost traps | n/a | Copy **DIUs** (units of copy power) left on Auto for tiny tables. **Data flow clusters** started for every run with no TTL. Managed VNet IR adds start time and cost per activity. Charges per activity when you use thousands of tiny Lookup and Set Variable runs. Pipelines that check again and again with Until loops |

**Edge cases and exceptions:**

- **Time zones and the 06:00 deadline.** A schedule trigger set in UTC runs at 07:00 UK time all summer. Set the trigger's time zone clearly, so British Summer Time does not move the finance deadline.
- **Self-hosted IR on one machine.** With one machine, every on-premises copy stops when it is patched or restarted. Run at least two, and patch them on different nights.
- **Insert after a partial failure.** A copy that inserts rows and fails at 80% leaves 80% of the rows. The next run inserts them again. Use upserts, staging (temporary) tables, or delete then load for each section.
- **Managed VNet start time.** The Managed VNet IR starts compute for each activity unless a time to live keeps it warm. So a pipeline with many tiny activities spends more time starting than copying.

#### Reference architecture

HorizonCloud's existing factory runs the supplier price feeds that Amit built in month 3. The platform team keeps them healthy while new work goes to Fabric:

```mermaid
flowchart LR
  subgraph onprem["Supplier SFTP and on-premises ERP"]
    SFTP["SFTP server"]
    SHIR["Self-hosted IR<br/>2 nodes"]
  end
  subgraph adf["adf-horizon-supply-prod-uks"]
    PIPE["Data Factory pipeline<br/>supplier-prices"]
    MVNET["Managed VNet IR"]
  end
  KV["Key Vault"]
  ADLS["Azure Data Lake Storage<br/>bronze/suppliers"]
  SQL["Azure SQL Database<br/>pricing"]
  LAW["Log Analytics"]
  SFTP --> SHIR
  SHIR --> PIPE
  PIPE --> MVNET
  MVNET -->|"managed private endpoint"| ADLS
  MVNET -->|"managed private endpoint"| SQL
  MVNET -->|"managed private endpoint"| KV
  adf -.->|"diagnostics"| LAW
```

Finance's nightly ERP export isn't in this drawing. It's new work, so it doesn't start here. Following Microsoft's advice and Ritu's new standard, it's built in Fabric. You find the design in [Microsoft Fabric](#azs-data/h-microsoft-fabric), below its reference architecture.

#### Configure it

This creates a factory with a managed identity and a Managed VNet IR (you need the `datafactory` CLI extension; the option names show the shape only):

```bash
RG=rg-horizon-supply-prod-uks
az extension add --name datafactory

az datafactory create \
  --resource-group $RG --name adf-horizon-supply-prod-uks --location uksouth \
  --public-network-access Disabled

az datafactory managed-virtual-network create \
  --resource-group $RG --factory-name adf-horizon-supply-prod-uks --name default

az datafactory integration-runtime managed create \
  --resource-group $RG --factory-name adf-horizon-supply-prod-uks \
  --name ir-managed-vnet --managed-virtual-network reference-name=default type=ManagedVirtualNetworkReference
```

The same in Bicep (shape only — check the current API version):

```bicep
resource adf 'Microsoft.DataFactory/factories@2018-06-01' = {
  name: 'adf-horizon-supply-prod-uks'
  location: 'uksouth'
  identity: { type: 'SystemAssigned' }
  properties: {
    publicNetworkAccess: 'Disabled'
  }
}

resource mvnet 'Microsoft.DataFactory/factories/managedVirtualNetworks@2018-06-01' = {
  parent: adf
  name: 'default'
  properties: {}
}

resource lakePe 'Microsoft.DataFactory/factories/managedVirtualNetworks/managedPrivateEndpoints@2018-06-01' = {
  parent: mvnet
  name: 'mpe-lake'
  properties: {
    privateLinkResourceId: lake.id
    groupId: 'dfs'
  }
}

resource ir 'Microsoft.DataFactory/factories/integrationRuntimes@2018-06-01' = {
  parent: adf
  name: 'ir-managed-vnet'
  properties: {
    type: 'Managed'
    managedVirtualNetwork: { referenceName: 'default', type: 'ManagedVirtualNetworkReference' }
    typeProperties: {
      computeProperties: { location: 'AutoResolve' }
    }
  }
  dependsOn: [ mvnet ]
}
```

The target resource must **approve** managed private endpoints (the storage account owner sees a waiting connection). Build that approval into the pipeline that deploys the factory. Otherwise the first run fails with a connection error.

This linked service uses the factory's managed identity instead of a key (shape only):

```json
{
  "name": "ls_lake",
  "properties": {
    "type": "AzureBlobFS",
    "typeProperties": { "url": "https://sthorizonlakeprod.dfs.core.windows.net" },
    "connectVia": { "referenceName": "ir-managed-vnet", "type": "IntegrationRuntimeReference" }
  }
}
```

With no credential in `typeProperties`, ADF uses its system-assigned managed identity. Give that identity **Storage Blob Data Contributor** on the target container.

#### Field notes

> **War story:** in month 7, the supplier feeds failed every night for a week with a general connection error. As part of Shweta's private-by-default work, the factory had moved to a Managed VNet IR. The managed private endpoint to the SQL pricing database was still waiting for approval. The deployment had created the endpoint, but nobody owned the approval step on the database side. Now the deployment pipeline approves the connection with the CLI, and fails clearly if the approval does not happen.

A second common failure is a flood of backfill runs. Someone sets a tumbling-window trigger's start date a year back with no limit on runs at once. ADF starts hundreds of runs together against the source database. Always set max concurrency on tumbling windows.

> 🔗 **Deep dive:** for the backfill flood in numbers, and the fix, see [The backfill storm, in numbers](#de-adf-orchestration/h-the-backfill-storm-in-numbers). For the same framework rebuilt on Fabric, see [The same framework on Fabric Data Factory](#de-adf-orchestration/h-11-the-same-framework-on-fabric-data-factory).

**Interview check:** *"Is ADF being retired?"* In one line: no. ADF is supported with no end date, but Microsoft recommends Fabric Data Factory for new work. Managed Airflow in ADF takes no new instances, and Memory Optimized data flows retire on 2027-04-01.

> **Mini-challenge:** imagine that HorizonCloud had replaced finance's laptop script with an ADF pipeline. Every night it copies the ERP's `invoices` table into the data lake with a simple insert into a folder named by date. One night the copy fails at 70%, and the operator runs it again. What do the analysts find the next morning, and how should the pipeline have been built?
>
> <details><summary>Answer</summary>
>
> They find 170% of that night's invoices: the 70% from the failed run plus the full second run, all in the same dated folder. So every total for that day is too high.
>
> Build each run to own its output. Either write to a temporary path and switch it in only on success, or delete the night's folder before the copy starts. Then a rerun replaces data instead of adding it.
>
> That is what "pipelines must be idempotent" means in the production checklist. The same rule applies to the Fabric Copy job that does this work in real life. It adds rows by default, so set it to **merge** on the invoice number.
>
> </details>

## One platform or two

Now the data arrives. The next question is where people work with it. Read both services first, and look at the worked examples. The answer for HorizonCloud comes at the end of the Databricks part.

### Microsoft Fabric

#### What it is and the problem it solves

**In plain English:** Fabric is analytics as one product. You buy a block of computing power (capacity). Every tool in it, from data pipelines to Power BI, reads and writes the same data lake. You give up detailed control and get far fewer parts to put together.

**Microsoft Fabric** is a **SaaS analytics platform** (ready-to-use online software). It is one product, bought as **capacity**, that covers data integration, data engineering, data warehousing, real-time analytics, data science and Power BI. Its base is **OneLake**: **one data lake per tenant**, built on ADLS Gen2.

It is organised as tenant → workspaces → items, and every workload stores its tables in **Delta** format (an open table format). For example, the sales table that a pipeline loads tonight can feed tomorrow's Power BI report, with no second copy.

Learn lists these workloads: Power BI, Databases, Data Factory, Industry Solutions, Real-Time Intelligence, Data Engineering, Data Science, Data Warehouse and **Fabric IQ**. The IQ workload is still in preview, although some parts of it, such as Fabric data agents, are GA.

**An everyday comparison:** a shopping centre or a street of separate shops.

- Before Fabric, analytics on Azure was a street. Data Factory was here, Synapse there, a storage account at the end and Power BI across the road. You walked between them carrying the data.
- Fabric is a shopping centre with one roof, one car park and one security desk. Every shop opens onto the same corridor (OneLake). You pay one service charge (capacity), not a separate rent for each shop.

But in a real shopping centre, one shop's queue does not slow the shop next door. In Fabric, workloads on the same capacity share one fuel tank, as the "Aha" box below explains.

These are the parts you set up most often:

- **Capacity (F SKUs).**
  - Sizes go from F2 to **F8192**. The number is the count of capacity units (CUs).
  - You buy it through Azure. It is billed per second, at least one minute, and you can **pause** it.
  - With **F64 or larger**, users with free licences can view Power BI content.
  - **Bursting** lets a job use more than the size for a short time. **Smoothing** then spreads that use over later 30-second time slots.
  - If you overuse for a long time, **throttling** (slowing down) gets worse step by step. First, new interactive jobs (ones a user waits for) get a 20-second delay. Then interactive jobs are refused. Then everything is refused.
  - **On-demand billing** and an **F0** capacity with nothing reserved are in preview.
- **Lakehouse or Warehouse.** Both store Delta in OneLake and share a SQL engine. Spark developers and unstructured data → **Lakehouse**. T-SQL developers and changes across several tables in one transaction → **Warehouse**. A Lakehouse's SQL analytics endpoint is read-only.
- **Mirroring.** Copies business databases into OneLake as Delta almost in real time, without pipelines. Sources include Azure SQL Database, SQL Managed Instance, Cosmos DB for NoSQL, PostgreSQL, Azure Databricks (metadata mirroring), Snowflake, BigQuery, Oracle, SAP Datasphere and SQL Server. In the list on Microsoft Learn, only MySQL and SharePoint lists are marked as preview (30 December 2026).
- **Shortcuts.** Links to data in other lakehouses, ADLS, S3, GCS and more, with no copy.
- **Runtime 2.0** (Spark 4.1, Delta 4.2, Python 3.13) is GA and the default for new workspaces. **Materialized lake views** (saved query results) are GA.
- **OneLake security**: workspace roles to manage things, and OneLake security roles for tables, folders and schemas, with row-level and column-level security.
- **Fabric Data Factory** brings the data in: pipelines, Copy job and Dataflow Gen2. [Azure Data Factory](#azs-data/h-azure-data-factory), above, shows how it compares with the older service.

**Governance is moving.** On 2026-11-12, Microsoft announced that **Purview data governance** will retire: Unified Catalog, Data Map and classic governance. Support ends on **2027-11-12**, and you cannot create new governance accounts. Governance and finding data move to the **Fabric OneLake catalog**. **Purview security and compliance** (information protection, DLP, audit, DSPM for AI) **stay**.

> **Aha!** The capacity model matters here. A runaway notebook (code that uses too much) in one workspace can slow Power BI reports in another workspace **on the same capacity**. Capacity is a shared fuel tank, not a budget for each workspace. Use separate tanks for workloads that must not block each other.

#### When to use it and when not

Use Fabric when:

- the company works in **Power BI** and wants analytics without putting together many Azure services;
- you want **mirroring** from Azure SQL, Cosmos DB or PostgreSQL into a lake without building CDC (change data capture) pipelines;
- a small data team needs one platform with one bill and one permission system;
- you need **real-time intelligence** (Eventstreams, Eventhouse, KQL) close to your reports.

Think twice when:

- the main work is **heavy machine learning and model training** with MLOps, or very large Spark systems where you need detailed cluster control. Azure Databricks is usually stronger there;
- you need **exactly-once streaming** (each event processed one time only). Fabric Eventstreams promise at-least-once;
- you need every compute node **in your own VNet with full network control**. Fabric is SaaS. Check the current docs for its private link and outbound protection options;
- the workload is **OLTP** (many small live transactions). Fabric SQL database exists for operational data in Fabric. But your main system of record still belongs in Azure SQL, PostgreSQL or Cosmos DB ([Chapter 4](#azs-databases)), mirrored into Fabric.

| Need | Fabric | Azure Databricks |
|---|---|---|
| Analytics led by reporting, Power BI Direct Lake | **Strong** | Possible, through SQL warehouses and mirroring |
| Mirroring business databases with no pipelines | **Strong** | Lakeflow Connect |
| Machine learning engineering, feature stores (reusable model inputs), model serving | Data Science workload | **Strong** |
| Detailed permissions across engines | OneLake security, OneLake catalog | **Unity Catalog** with ABAC (rules based on attributes) |
| Keeping compute isolated on the network | SaaS controls | **VNet injection, Private Link** |

Ashok has both bills in his hand. "Two platforms. Which one do I cancel?"

"Which team do you want to tell?" Nisha asks. "The analysts live in Power BI. The recommendations team trains models. Look at the bold words in the table, then at the people."

**A worked example: pausing the dev capacity (illustrative).** The Insights dev capacity is only used on weekdays, about 08:00 to 19:00.

| | Always on | Paused out of hours |
|---|---|---|
| Hours running per week | 168 | 55 (11 hours × 5 days) |
| Share of the always-on compute bill | 100% | About a third |

Capacity is billed per second, at least one minute, so the saving is almost in line with the hours. That is why the script in "Configure it" exists, and why "a dev capacity never paused" is in the cost traps.

> **Know the limit:** Fabric is SaaS. You get private links and outbound protection, but not full control over every compute node. It is also not where your system of record lives. Orders stay in Azure SQL and are mirrored in.

**Special cases:**

- **Pausing with a debt.** Smoothed usage that has not yet been counted is billed at once when you pause. Expect a higher bill on the day you pause, not a free reset.
- **At-least-once streams.** Eventstreams promise at-least-once, so the same event can arrive twice. Remove duplicates using a business key in the silver layer (the cleaned data layer).
- **The read-only SQL endpoint.** A Lakehouse's SQL analytics endpoint is read-only. A team that needs T-SQL writes and transactions across tables needs a Warehouse, not a workaround.

#### Production configuration checklist

| Area | HorizonCloud standard |
|---|---|
| Capacity | Production has its own capacity (`fchorizoninsightsprodweu`: capacity names do not allow hyphens, so the usual name pattern is squeezed together; check the current naming rules). Size it from the capacity metrics app after a month on a trial or a smaller F SKU. Use **F64 or larger** if users with free licences must view reports. A separate, smaller dev capacity is **paused** out of hours. |
| Workspaces | One per product and stage: `Horizon Insights [Dev]`, `[Test]`, `[Prod]`. Production workspaces only on the production capacity. |
| CI/CD | **Git integration** on dev workspaces. **Deployment pipelines** for Dev → Test → Prod. **Variable libraries** for settings per stage. `fabric-cicd` (1.4.0, open source) to deploy from code where needed. |
| Loading data | **Mirroring** for Azure SQL and Cosmos DB sources. **Fabric Data Factory** for everything else. Use shortcuts instead of copies where possible. |
| Security | OneLake security roles for access to tables, rows and columns. Workspace roles through Entra groups only. Purview information protection labels on sensitive items. |
| Networking | Private links for the tenant or workspace, and outbound access protection, where policy requires them. Check the current docs for which items support them. Fabric reaches a firewalled ADLS through trusted workspace access with a workspace identity. |
| Governance | New governance work goes in the **OneLake catalog**, not in Purview Unified Catalog or Data Map. Make a plan to move any existing Purview governance content before 2027-11-12. |
| Throttling | Alert on how full the capacity is and on carried-forward use. Keep heavy background jobs off the capacity that serves leadership dashboards. Know your options: a bigger size, pause and resume (which bills the saved-up usage) or capacity overage (paying extra). |
| Cost traps | A dev capacity never paused. One big capacity shared by everything, so one bad notebook slows reports. Copying data that could be a shortcut. Extended mirroring options turned on with no need. |

#### Reference architecture

```mermaid
flowchart LR
  subgraph ops["Operational stores"]
    SQL["Azure SQL Database<br/>Horizon Shop orders"]
    COSMOS["Azure Cosmos DB<br/>Insights activity and chat"]
    EH["Event Hubs<br/>clickstream"]
  end
  subgraph fabric["Microsoft Fabric, prod capacity"]
    MIR["Mirrored databases"]
    ES["Eventstream to Eventhouse"]
    LH["Lakehouse<br/>bronze, silver, gold"]
    WH["Warehouse<br/>finance marts"]
    PBI["Power BI<br/>Direct Lake"]
  end
  CAT["OneLake catalog<br/>governance"]
  DBX["Azure Databricks<br/>mirrored catalog"]
  SQL --> MIR
  COSMOS --> MIR
  EH --> ES
  MIR --> LH
  ES --> LH
  LH --> WH
  WH --> PBI
  LH --> PBI
  DBX -->|"metadata mirroring"| LH
  LH --> CAT
```

**The nightly ERP extract.** This is the job that takes over from the laptop. The finance team's nightly ERP extract (a data copy from the business system) must be in the lake by 06:00.

It is new work, so it is built in **Fabric Data Factory** as a **Copy job** in **incremental** mode. Each night it copies only the rows that changed since the last run's watermark (a saved point). It's set to **merge** on the key of each row, because a Copy job adds rows by default.

The ERP runs on the company's own servers. So the Copy job reaches it through an **on-premises data gateway** installed on Windows servers next to the ERP. The gateway runs on Windows only, has no container option and can have up to 10 nodes. HorizonCloud runs two so one can fail.

The rows arrive as Delta tables in the bronze layer (raw data) of the Insights lakehouse. A failed run alerts the data team well before the 06:00 deadline. Check the current docs for which sources support incremental copy in Copy job.

#### Configure it

Fabric capacity is the only Fabric resource you create in Azure. Workspaces and items live in the Fabric service. **Shape only, so check the current API version and CLI extension**:

```bash
az extension add --name microsoft-fabric

az fabric capacity create \
  --resource-group rg-horizon-data-prod-weu \
  --capacity-name fchorizoninsightsprodweu \
  --location westeurope \
  --sku "{name:F64,tier:Fabric}" \
  --administration "{members:[horizon-fabric-admins@horizoncloud.example]}"

# Pause the dev capacity out of hours (from an Automation runbook or pipeline)
az fabric capacity suspend \
  --resource-group rg-horizon-data-dev-weu \
  --capacity-name fchorizoninsightsdevweu
```

```bicep
// Shape only — check the current API version
resource fabricCapacity 'Microsoft.Fabric/capacities@2023-11-01' = {
  name: 'fchorizoninsightsprodweu'
  location: 'westeurope'
  sku: { name: 'F64', tier: 'Fabric' }
  properties: {
    administration: {
      members: [ 'horizon-fabric-admins@horizoncloud.example' ]
    }
  }
}
```

Deploy items stored in Git format from code with `fabric-cicd`:

```python
from fabric_cicd import FabricWorkspace, publish_all_items, unpublish_all_orphan_items

ws = FabricWorkspace(
    workspace_id="<prod-workspace-guid>",
    repository_directory="./fabric/horizon-insights",
    environment="PROD",                      # selects values from parameter.yml
    item_type_in_scope=["Lakehouse", "Notebook", "DataPipeline", "SemanticModel"],
)
publish_all_items(ws)
unpublish_all_orphan_items(ws)
```

#### Field notes

> **Mini-challenge:** to save money, Ashok suggests moving the production Insights capacity from F64 to F32. Forty internal users with free licences view the sales reports. What happens to them, and how do you compare the options?

<details><summary>Answer</summary>

Below F64, users with free licences cannot view Power BI content, so all forty lose their reports. Compare F64 with F32 *plus* forty Pro (or PPU) licences. Also check that F32's capacity units can do the work without throttling.

Often the bigger capacity wins when you count licences. Sometimes, with few viewers, the smaller one wins. Do the sum before you downgrade.

</details>

**War story.** In month 10, every Monday at 09:00, the leadership sales dashboard in Horizon Insights timed out. The cause was a data scientist's weekly notebook that prepares model inputs. It was set for 08:30 on the same F capacity.

Its background use was spread over 24 hours. The carried-forward use pushed the capacity into interactive delay, then refusal, just when the leaders opened their reports.

The fix was a second, smaller capacity for data science, and an alert on how full the capacity is. Ashok noted that two capacities of the right size cost less than the one larger capacity they had nearly bought.

> **Interview check:** Purview data governance is retiring. Where does governance go for Fabric, and what stays in Purview? **Answer:** Governance and finding data move to the Fabric OneLake catalog by 2027-11-12. Purview's security and compliance features, such as information protection, DLP, audit and DSPM for AI, stay.

> 🔗 **Deep dive:** Fabric compared with Databricks SQL and Snowflake is in [Snowflake, Databricks SQL and Fabric](#de-warehouse-showdown) and the [platform chooser](#de-cheatsheet/h-platform-chooser-databricks-vs-snowflake-vs-fabric). Medallion design (bronze, silver and gold data layers) is in [ETL vs ELT and the medallion architecture](#de-elt-medallion). Loading data and mirroring are in [Ingesting from operational databases](#de-oltp-ingestion).

### Azure Databricks

#### What it is and the problem it solves

**In plain English:** Databricks is a platform for teams that write code against large data. They run Spark jobs, streaming and machine learning, all managed by one catalogue. It gives you more control than Fabric, but you have more to run.

**Azure Databricks** is the Databricks data and AI platform, run as an official Azure service. It is built on **Apache Spark** with the **Photon** engine (a faster way to run queries). It stores tables as **Delta Lake** (and now managed **Iceberg**, another table format) in your storage.

**Unity Catalog** manages permissions and the list of data. It covers data engineering, SQL analytics, streaming, machine learning and, since March 2026, **Lakebase**, a managed Postgres database. For example, one rule can hide learner emails from an analyst, in a query, a dashboard or a notebook. This is true inside Databricks. [Who may see what in both platforms](#azs-data/h-who-may-see-what-in-both-platforms) shows what happens outside.

**An everyday comparison:** a professional workshop you rent by the hour, with your own locks on the doors. Fabric is the shopping centre where everything is ready. Databricks gives you the work benches, the power tools and the control panel for every machine.

You get more controls and more power, and you must set them yourself.

But a workshop's meter stops when you leave. A cluster left running keeps charging all night unless you set auto-termination (automatic shut down).

Many things were renamed, so here are the current names and features:

| Today's name | Was | Status |
|---|---|---|
| **Lakeflow Spark Declarative Pipelines** (Lakeflow pipelines) | Delta Live Tables (DLT) | Current. Needs the Premium plan. `from pyspark import pipelines as dp` |
| **Lakeflow Jobs** | Workflows / Jobs | Current |
| **Lakeflow Connect** | | Managed connectors; query-based database connectors GA 2026-05-29 |
| **Declarative Automation Bundles** | Databricks Asset Bundles | Current |
| **OpenSharing** | Delta Sharing | Renamed 2026-06-10. Nothing breaks. |
| **Serverless workspaces** | | GA 2026-01-30 |
| **Lakebase** (managed Postgres) | | GA on Azure 2026-03-02 |
| **Unity Catalog ABAC** | | GA 2026-04-28. Policies on views now check the **session user** (the person running the query). This is a breaking change. |
| **Catalog commits** (transactions across several tables) | | GA 2026-05-08 |
| **Managed Iceberg tables** and Iceberg v3 features | | GA 2026-05-21 |

"My tutorial says Delta Live Tables," Amit says. "Is that gone?"

"It only has a new name," Nisha says. "Learn both. You need the new one for the docs and the old one for the blog posts."

Other facts that shape production:

- **Unity Catalog managed tables** are the default and recommended table type. Other engines reach them through the Unity REST API or the Iceberg REST catalog, which gives them temporary access credentials.
- **Liquid clustering** (a newer way to group data for fast queries) replaces partitioning and ZORDER for new tables. `CLUSTER BY AUTO` lets the platform choose the keys.
- **Predictive optimization** is on by default for UC (Unity Catalog) managed tables (Premium). It runs OPTIMIZE, VACUUM and ANALYZE (table clean-up and statistics) for you.
- **Photon** is always on for serverless compute and SQL warehouses.
- **Working with Fabric:** Fabric can mirror an Azure Databricks catalog (metadata mirroring, GA). It leaves out tables that have row filters or column masks. Unity Catalog can publish a catalog to Fabric as a read-only mirrored catalog (Beta). Unity Catalog can use OneLake as an external location (preview).

#### When to use it and when not

Use Azure Databricks when:

- you run **large or complex Spark** work, or **streaming** that needs exactly-once (Auto Loader into Delta, Structured Streaming, real-time mode on supported runtimes);
- you do serious **machine learning engineering**: preparing features (model inputs), training, a model registry and serving;
- you need **detailed permissions across engines** with Unity Catalog, ABAC, lineage (where data came from) and system tables;
- you need to **isolate compute on the network**: VNet injection, no public IPs and Private Link.

Think twice when:

- the team is small, mostly does reporting and works in Power BI. Fabric needs less running;
- the work is just a few nightly copies. Fabric Data Factory or ADF is enough;
- nobody will own cluster policies, Unity Catalog and cost controls. Databricks rewards teams that manage it and punishes neglect.

**A worked example: the nightly recommendations job (illustrative).** Learn's feature job runs for 40 minutes each night.

| | On an all-purpose cluster left running | On job or serverless compute |
|---|---|---|
| Compute running per day | 24 hours | About 40 minutes |
| Share of hours billed | 100% | About 3% |
| Who notices | Ashok, at the end of the month | Nobody, which is the goal |

Two rules are worth more than any tuning of the job itself. A cluster policy bans jobs on all-purpose clusters. Auto-termination shuts down interactive clusters.

> **Know the limit:** Databricks gives you network isolation, permissions across engines and the full machine learning lifecycle. But someone must own every one of these settings. Without cluster policies, Unity Catalog grants and cost dashboards from system tables, it is the most expensive way to run a few nightly copies.

**Special cases:**

- **Serverless is not in your VNet.** Classic compute uses VNet injection. Serverless compute reaches your storage through network connectivity settings with private endpoints. If a workspace uses both, design both paths.
- **IP addresses for VNet injection.** The two subnets (host and container) take addresses from the spoke's range. Size them for the number of clusters you will have in two years. Changing the size means rebuilding the workspace's network.
- **OpenSharing tokens that expire.** Open-recipient tokens (for outside data users) issued before 2026-02-25 expire on 2027-02-25. Put this in a calendar, or a user's dashboard breaks that morning.

HorizonCloud's answer to Sunita's question "do we need both?": **yes, for now, with one rule each**.

- Fabric is the reporting and analytics platform for Horizon Insights.
- Databricks is the machine learning platform for Horizon Learn's recommendations team.

Databricks gold tables (the final, clean data) reach Fabric through **metadata mirroring**. So there is one copy of the data, with two engines reading it. Only the rights have to be set in both. The team reviews this decision every six months against cost and team skills.

```mermaid
quadrantChart
  title Platform fit by team profile
  x-axis BI and SQL first --> Code and ML first
  y-axis Small platform team --> Large platform team
  quadrant-1 Azure Databricks
  quadrant-2 Fabric plus Databricks
  quadrant-3 Microsoft Fabric
  quadrant-4 Databricks serverless
  Horizon Insights BI: [0.2, 0.3]
  Horizon Learn recommendations: [0.8, 0.35]
  Finance reporting: [0.1, 0.15]
  Future data platform team: [0.6, 0.75]
```

#### Production configuration checklist

| Area | HorizonCloud standard |
|---|---|
| Tier | **Premium**. Unity Catalog features, Lakeflow pipelines and predictive optimization need it. Check the current docs for the status of other tiers. |
| Workspaces | One workspace per environment (`dbw-horizon-learn-prod-weu`). Think about **serverless workspaces** for teams that do not need classic compute. |
| Networking | Classic compute: **VNet injection** with **secure cluster connectivity** (no public IPs), **Private Link** for user access and internal traffic, public network access off. Serverless compute: network connectivity settings with private endpoints to your storage (check the current docs). Outgoing traffic goes through the hub firewall. |
| Unity Catalog | One metastore (top-level catalogue store) per region. An **access connector** (managed identity) per workspace, with **Storage Blob Data Contributor** on the catalog storage. **Managed tables** by default. Catalogs for each environment and business area. |
| Access control | Entra groups synced to the account. Grants on catalogs and schemas. **ABAC** with governed tags for PII (personal data) columns. Test views again after the session-user change in ABAC GA. |
| Compute rules | **Cluster policies** for classic compute. Serverless where possible. Auto-termination on all interactive clusters. SQL warehouses sized small, with auto-stop. |
| Tables | Liquid clustering (`CLUSTER BY AUTO`) for new tables. Leave predictive optimization on. No new designs with partitioning or ZORDER. |
| CI/CD | **Declarative Automation Bundles** deployed from GitHub Actions with OIDC ([Chapter 7](#azs-observability-devops)). |
| Monitoring and cost | Query the **system tables** for billing, lineage and job runs into a cost dashboard. Tag every job and warehouse so costs can be shared out. |
| DR | Code and settings in Git. Data in zone-redundant or geo-redundant storage (copied to other zones or regions). A written plan to recreate the workspace and its metastore link in another region. |
| Cost traps | All-purpose clusters left running. Jobs on all-purpose clusters instead of job or serverless compute. SQL warehouses too large and without auto-stop. Open-recipient OpenSharing tokens issued before 2026-02-25, which expire on 2027-02-25 and break data users. |

#### Reference architecture

```mermaid
flowchart LR
  subgraph spoke["Learn spoke VNet, West Europe"]
    subgraph dbw["Azure Databricks workspace, Premium"]
      JOBS["Lakeflow Jobs<br/>and pipelines"]
      SQLW["SQL warehouse<br/>Photon"]
      ML["ML training<br/>and serving"]
    end
    PE["Private Endpoint<br/>front end and back end"]
  end
  UC["Unity Catalog metastore<br/>ABAC, lineage"]
  AC["Access connector<br/>managed identity"]
  ADLS["Storage Account<br/>ADLS Gen2, managed tables"]
  FW["Azure Firewall<br/>egress"]
  FAB["Microsoft Fabric<br/>mirrored catalog"]
  GH["GitHub Actions<br/>bundles via OIDC"]
  JOBS --> UC
  SQLW --> UC
  ML --> UC
  UC --> AC
  AC --> ADLS
  dbw --> FW
  PE --> dbw
  UC -->|"metadata mirroring"| FAB
  GH --> PE
```

#### Configure it

```bash
# Shape only — check the current CLI flags
# vnet-horizon-learn-prod-weu is 10.52.0.0/20 in the address plan (Chapter 2); snet-dbw-host and snet-dbw-container are carved from it
az databricks workspace create \
  --name dbw-horizon-learn-prod-weu \
  --resource-group rg-horizon-data-prod-weu \
  --location westeurope \
  --sku premium \
  --vnet /subscriptions/<sub-id>/resourceGroups/rg-horizon-learn-prod-weu/providers/Microsoft.Network/virtualNetworks/vnet-horizon-learn-prod-weu \
  --public-subnet snet-dbw-host \
  --private-subnet snet-dbw-container \
  --enable-no-public-ip \
  --public-network-access Disabled \
  --required-nsg-rules NoAzureDatabricksRules

# Access connector for Unity Catalog storage
az databricks access-connector create \
  --name dbac-horizon-learn-prod-weu \
  --resource-group rg-horizon-data-prod-weu \
  --location westeurope \
  --identity-type SystemAssigned
```

```bicep
// Shape only — check the current API version and parameter names
resource dbw 'Microsoft.Databricks/workspaces@2024-05-01' = {
  name: 'dbw-horizon-learn-prod-weu'
  location: 'westeurope'
  sku: { name: 'premium' }
  properties: {
    managedResourceGroupId: subscriptionResourceId('Microsoft.Resources/resourceGroups', 'rg-horizon-dbw-managed-prod-weu')
    publicNetworkAccess: 'Disabled'
    requiredNsgRules: 'NoAzureDatabricksRules'
    parameters: {
      customVirtualNetworkId: { value: learnVnetWeu.id }
      customPublicSubnetName: { value: 'snet-dbw-host' }
      customPrivateSubnetName: { value: 'snet-dbw-container' }
      enableNoPublicIp: { value: true }
    }
  }
}

resource accessConnector 'Microsoft.Databricks/accessConnectors@2024-05-01' = {
  name: 'dbac-horizon-learn-prod-weu'
  location: 'westeurope'
  identity: { type: 'SystemAssigned' }
}
```

A new table written the 2026 way. It is a Unity Catalog managed table, the platform chooses liquid clustering automatically, and a declarative pipeline replaces DLT:

```sql
CREATE TABLE learn_prod.gold.course_engagement (
  course_id STRING,
  learner_region STRING,
  week DATE,
  minutes_watched BIGINT
)
CLUSTER BY AUTO;
```

```python
from pyspark import pipelines as dp

@dp.table(comment="Raw player events landed by Auto Loader")
def player_events_bronze():
    return (spark.readStream.format("cloudFiles")
            .option("cloudFiles.format", "json")
            .load("abfss://landing@sthznlearnlakeprodweu.dfs.core.windows.net/player/"))
```

#### Field notes

**War story.** When Unity Catalog ABAC went GA, a Horizon Learn analyst's dashboard suddenly hid learner emails. The day before, it showed them in full. The view behind it had used the **view owner's** rights. At GA, ABAC rules on views started to check the **session user**. The analyst was not in the group allowed to see the full emails.

The platform was behaving correctly. The old behaviour had been showing too much without anyone noticing. The team tested every view over ABAC-protected tables again and added this change to its upgrade checklist.

> **Interview check:** A team wants to add ZORDER and date partitioning to a new Delta table on Databricks. What do you suggest instead? **Answer:** Liquid clustering, best with `CLUSTER BY AUTO` on a Unity Catalog managed table with predictive optimization. It replaces both partitioning and ZORDER for new tables.

> 🔗 **Deep dive:** how Spark runs and Photon are in [Spark internals on Azure Databricks](#de-spark-internals). Delta, Unity Catalog and streaming are in [Delta Lake, Unity Catalog and streaming](#de-delta-streaming). Data contracts (agreed data formats), quality and governance are in [Data contracts, quality, governance and FinOps](#de-quality-governance).

> **Mini-challenge:** finance wants card payment events from the clickstream (the record of user clicks) stored in the lake. They are for daily reconciliation (checking that the numbers match), with no payment counted twice. Fabric's Eventstreams promise at-least-once. Does that rule out Fabric, and must you use Databricks?

<details><summary>Answer</summary>

No to both. At-least-once means duplicates can happen, not that the result must be wrong.

- Save events in bronze as they arrive.
- Build silver with an idempotent `MERGE` (safe to repeat) keyed on the payment ID. A duplicate then updates the same row instead of adding one.

Databricks Structured Streaming can give exactly-once into Delta. But choosing a whole platform for one promise you can get from a business key is the wrong way round. Keep the stream where Insights' reporting already lives, and make the reconciliation safe to repeat.

</details>

## Other data services, and who may see what

Fabric and Databricks aren't alone. This part names the other services that you meet in real companies. Then it answers Shweta's question.

### Which other data services do you meet?

You join a team, and somebody says "we've got Synapse". Is that good, bad, or a project for next year? This table helps you with the first answer. The states were checked on 30 December 2026.

| Service | What it's for | Take it when | State in December 2026 | More |
|---|---|---|---|---|
| **Azure Synapse Analytics** | Warehouse, Spark and pipelines in one Azure workspace | You already have it, and it works | Supported, with no end date announced. New ideas go into Fabric | [Interview bank, Tier 3](#de-interview-tier3) |
| **Azure Stream Analytics** | Questions in SQL to events that are still arriving | Your events are in Event Hubs, and the team knows SQL but not Spark | Current | [Stream Analytics](#st-stream-analytics) |
| **Azure Data Explorer** | Very fast search in logs, telemetry and time series, with the language KQL | You need your own cluster in Azure and full control over it | Current | [Comparing the engines](#st-engines) |
| **Eventhouse in Fabric** | The same kind of work and the same language, inside Fabric | Your reports already live in Fabric | Current. It uses your Fabric capacity | [Comparing the engines](#st-engines) |
| **Azure Data Lake Storage** | Blob Storage with real folders, the ground under many data lakes | You want the files in your own storage account, for example for Databricks | Current. OneLake is built on it | [Chapter 3](#azs-storage/h-data-lake-storage-blobs-with-real-folders) |
| **Azure Event Hubs** | Taking in millions of events, such as clicks | Many devices or apps send small events all the time | Current | [Chapter 5](#azs-integration/h-azure-event-hubs) |
| **Power BI** | Reports and dashboards | People need to see numbers, not tables | Current, as a part of Fabric. Below F64, each viewer needs a Pro or PPU licence | [Power BI from Zero](#pbi-story) |
| **Microsoft Purview** | Labels, protection against data leaks, and audit | You need to know and protect what's sensitive | Security and compliance stay. Data governance ends on 2027-11-12 | [Chapter 6](#azs-security/h-microsoft-purview) |

**What to do if you inherit a Synapse:** don't start with a move. Do these things first:

1. Look at the Spark version. Synapse Runtime for Apache Spark 3.5 is the newest one. Support for 3.4 ended on 2026-03-31. Old pools need an update now, not some day.
2. Look for Synapse Data Explorer pools. Microsoft retired them on 2025-10-07.
3. Start new work in Fabric. That way, the old part doesn't grow.
4. Move the rest when you have a reason, piece by piece. Microsoft has a Migration Assistant for dedicated SQL pools, and guides for Spark and pipelines.

> **What decides it?** Ask what forces you. A pool on Spark 3.4 has a date, and the date is past. A Synapse that works and gets no new jobs has none. The first is a task for this week. The second is a line in next year's plan.

### Who may see what in both platforms

You have a rule in Databricks: only the support group sees learner emails. Now Fabric shows the same tables. Does the rule come too?

No. Fabric reads mirrored tables with the rights of one saved connection. So the rules of Unity Catalog don't say anything about the person who opens the report. And a table with a row filter or a column mask can't be mirrored at all.

**An everyday example:** a guest list at the front door doesn't help at the back door. The second door needs the same list.

So Shweta and Nisha write one rule: **the same groups, set in both places**.

1. People get rights only through Microsoft Entra groups, never one by one. Both platforms use the same groups.
2. Personal data stays in Databricks, behind its rules. For Fabric, the Learn team builds a gold table without it.
3. In Fabric, each group gets a OneLake role on the mirrored catalogue. The role `DefaultReader` is made smaller first, because it already lets every reader in.
4. Nobody copies a table by hand to get past a rule. If the table is missing in Fabric, they ask for one.
5. After each change, one test person per group opens the same table on both sides.

> **Know the limit:** OneLake roles don't hold back admins, members and contributors of the workspace. So people who only read get the role *Viewer*. And a change isn't there at once. Microsoft says about five minutes for a role, and about an hour for a group.

> 🔗 **Deep dive:** [Rights in the lake](#ds-exports/h-rights-in-the-lake) shows how OneLake roles work, and which six things surprise people.

## Decision matrix for this chapter

Read the last column first. It names the fact that decides.

| Scenario | First choice | Runner-up | The fact that decides |
|---|---|---|---|
| New data integration pipelines | **Fabric Data Factory** | Azure Data Factory | Microsoft recommends it for new work. ADF remains supported |
| ADF pipelines that already run well | **Stay on ADF** | Mount them in Fabric, and move later | Nothing forces you. Only some parts are retiring |
| Moving SSIS packages without changes | **ADF** with the Azure-SSIS IR | Write them again in Fabric | Fabric has no replacement for SSIS yet |
| A copy of an Azure SQL or Cosmos DB database for reports | **Mirroring** into Fabric | Copy job | There's no pipeline to build or repair |
| Rows from a server in your own building, every night | **Copy job** with an on-premises data gateway | ADF with a self-hosted IR | The gateway lets Fabric reach your network. ADF only if you've already got it |
| Analytics led by reporting with Power BI | **Microsoft Fabric** | Databricks SQL | The team lives in Power BI. OneLake, mirroring and Direct Lake are in one product |
| Machine learning engineering and large Spark systems | **Azure Databricks** (Premium) | Fabric Data Science | The team writes code, and needs control over the machines, the network and the models |
| Reports and heavy jobs in Fabric at the same time | **Two capacities** | One larger capacity | Throttling works per capacity, so a second one keeps the reports safe |
| Data governance and catalogue for new work | **Fabric OneLake catalog** or **Unity Catalog** | Purview Unified Catalog | Purview data governance retires on 2027-11-12 |
| Personal data that both platforms need | A **gold table without it** for Fabric, the full one in Databricks | The same rules, written a second time in Fabric | Rules in Unity Catalog don't travel to Fabric |

> **Know the limit:** a table can't see your company. If your team has used Databricks for five years and nobody knows Fabric, that's a deciding fact, too. Write it down next to your choice.

**Special cases:**

- **The runner-up becomes the answer.** Your security rule may ask for a managed private endpoint from a Microsoft-run machine. Fabric Data Factory doesn't have that yet. Then ADF is right for new work, too. Write the reason and a review date next to it.
- **Two rows for one company.** HorizonCloud uses the Fabric row and the Databricks row at the same time. That's fine, because each team has one rule, and there's one copy of the data.

Hold any blog post or interview answer about these services against these dates:

```mermaid
timeline
  title Data service changes, 2025 to 2027
  2025-10-07 : Synapse Data Explorer retired
  2026-01-01 : No new Managed Airflow in ADF
  2026-01-30 : Databricks serverless workspaces GA
  2026-03-02 : Lakebase GA on Azure Databricks
  2026-03-31 : Synapse Spark 3.4 support ended
  2026-04-28 : Unity Catalog ABAC GA
  2026-06-10 : Delta Sharing renamed OpenSharing
  2026-11-12 : Purview governance retirement announced
  2027-04-01 : ADF Memory Optimized data flows retire
  2027-11-12 : Purview governance end of support
```

One invoice passes through almost every part of this chapter before it's a number on Monday's dashboard:

```mermaid
sequenceDiagram
  participant E as ERP
  participant G as Data gateway
  participant C as Copy job
  participant L as Lakehouse
  participant P as Power BI
  participant S as Sales leader
  C->>G: 02.00, rows changed since last night
  G->>E: read them inside the network
  E-->>G: changed invoices
  G-->>C: only the changed rows
  C->>L: merge into bronze by invoice number
  L->>L: clean to silver, add up to gold
  S->>P: Monday 09.00, open the dashboard
  P->>L: Direct Lake reads gold
  L-->>P: rows this person's role allows
  P-->>S: the number
```

> **Mini-challenge:** a large UK insurer starts a pilot with Horizon Learn. Every Monday, its training manager wants a report: how many of our people have finished which course? The learning data is in Databricks. The manager must never see learners of other companies. Which services do you use, and where does each rule sit?

<details><summary>Answer</summary>

- The Learn team builds a **gold table in Databricks**: company, course, week, number of people who finished. It holds no names and no emails.
- Fabric sees this table through **metadata mirroring**. Nobody makes a copy.
- The report is built in **Power BI**, because a manager reads it. A rule for the rows shows only the manager's own company.
- The manager signs in as a guest and gets the right through a **group**, with the role *Viewer*.
- Two test people check it: one from the insurer, and one from another company.

The deciding fact is what's *not* in the table. A small group could still give a person away. If only one person of a company takes a course, the number 1 is almost a name. So the table leaves out groups that are too small.

</details>

### Production checklist

"Which line would you read first?" asks Sunita.

"The one about the hand-made copies," says Shweta. "The other lines keep our data moving. That one keeps it ours."

**Bringing data in**

- [ ] New pipelines start in Fabric Data Factory. A new one in ADF has a written reason and a review date.
- [ ] Every load is safe to run again. It merges on a key, or it replaces its own part.
- [ ] No production load runs on somebody's laptop. Every load has an owner and an alert that comes before the deadline.
- [ ] Two gateway machines or more, patched on different nights.
- [ ] No Memory Optimized data flows in ADF. They retire on 2027-04-01.

**Platforms**

- [ ] Separate Fabric capacities by how critical the work is, pause dev capacities, and turn on usage alerts.
- [ ] Databricks on Premium with VNet injection, no public IPs, Private Link, Unity Catalog managed tables, liquid clustering and predictive optimization.
- [ ] One copy of the data across Fabric and Databricks, connected by mirroring or shortcuts, not by copying.
- [ ] One sentence per platform says what it's for. The team reads both again every six months.

**Who may see what**

- [ ] The same Microsoft Entra groups in both platforms. No rights for single people.
- [ ] OneLake roles set again on every mirrored catalogue, and `DefaultReader` made smaller.
- [ ] No hand-made copies of tables with personal data. A gold table without it instead.
- [ ] One test person per group opens the same table on both sides after each change.
- [ ] New governance work goes in the OneLake catalog or Unity Catalog. Plan the move from Purview governance before 2027-11-12.

A few weeks later, it's Wednesday again, and Shweta asks the same question. "Who can read our learners' email addresses?"

Nisha doesn't look it up. "The support group. In both."

The laptop is only a laptop again. On Monday at 09:00, the leaders open the dashboard, and it's simply there. Nobody says a word about it. "That," says Ashok, "is the most expensive silence we've got. Let's keep it."

## Check your understanding

1. Your company has an ADF factory with 60 pipelines that work well. A colleague wants to move them all to Fabric this quarter. What do you say?

<details><summary>Answer</summary>

Ask what forces you. ADF is still supported, and Microsoft hasn't announced an end date. Keep what works, and check it for parts that retire, such as Memory Optimized data flows on 2027-04-01. Start **new** work in Fabric, and move old pipelines when there's a reason.

</details>

2. The analysts work in Power BI, and another team trains models in Spark. Fabric, Databricks or both?

<details><summary>Answer</summary>

Look at the people first. Fabric fits the analysts, and Databricks fits the team that writes code. Both can be right if each has one clear job. Then connect them with metadata mirroring, so that there's only one copy of the data.

</details>

3. Monday 09:00 dashboards time out because of a notebook set for 08:30 on the same Fabric capacity. What is the fix to the design?

<details><summary>Answer</summary>

Separate capacities for workloads that must not block each other, plus an alert on how full the capacity is. Capacity is a shared fuel tank, not a budget per workspace.

</details>

4. A column with emails is masked in Unity Catalog. Fabric mirrors the catalogue. What does an analyst see in Fabric?

<details><summary>Answer</summary>

Not this table. Fabric doesn't mirror tables with row filters or column masks. For the other tables, the rights of Unity Catalog don't come along, so you set OneLake roles. Build a gold table without the emails for Fabric, and don't copy the table by hand.

</details>

5. A nightly copy fails after 70% of the rows, and somebody starts it again. How do you build it so that no row is there twice?

<details><summary>Answer</summary>

Make it safe to run again. It can merge on a key, so a row that comes twice replaces itself. Or it replaces its own part, for example the folder of this night. A Copy job in Fabric adds rows by default, so choose merge yourself.

</details>

6. You inherit an Azure Synapse workspace. What do you check in the first week?

<details><summary>Answer</summary>

The Spark version, because support for 3.4 has ended and 3.5 is the newest. Then look for Data Explorer pools, because they're retired. A move to Fabric isn't urgent. Microsoft hasn't announced an end for Synapse, but new work belongs in Fabric.

</details>

## Key takeaways

1. **Data first, then AI.** Reports and assistants can only be as right and as safe as the data below them.
2. **ADF stays, and new work starts in Fabric.** Move old pipelines only for a reason, such as a part that retires.
3. **Fabric** is the SaaS platform on OneLake, led by reporting. **Databricks** is the engineering and machine learning platform on Unity Catalog. Choose by the team, not by the feature list.
4. **One copy, two engines.** Connect both platforms with mirroring or shortcuts. A copy made by hand doesn't know your rules.
5. **Capacity is a shared fuel tank.** Give reports and heavy jobs separate ones.
6. **Rights don't travel.** Use the same groups, set the rules in both platforms, and test with real people.
7. **Purview governance is retiring** in favour of the OneLake catalog. Support ends on 2027-11-12. If you inherit Synapse, check its Spark version first.

## Next steps

- [Chapter 9 · AI services](#azs-ai): the data is in place, so now the assistant gets its turn
- [Which Azure service should I pick?](#azs-chooser)
- [Interview bank, Tier 3](#azs-interview-tier3)
- [The HorizonCloud story and Azure service map](#azs-story)

## Sources

**Bringing data in**

- Azure Data Factory introduction: https://learn.microsoft.com/azure/data-factory/introduction
- Compare Fabric Data Factory and Azure Data Factory: https://learn.microsoft.com/fabric/data-factory/compare-fabric-data-factory-and-azure-data-factory
- Fabric Data Factory upgrade paths from ADF: https://learn.microsoft.com/fabric/data-factory/upgrade-paths
- Fabric Copy job: https://learn.microsoft.com/fabric/data-factory/what-is-copy-job
- ADF Workflow Orchestration Manager (archived): https://learn.microsoft.com/previous-versions/azure/data-factory/concepts-workflow-orchestration-manager

**Microsoft Fabric**

- Microsoft Fabric overview: https://learn.microsoft.com/en-us/fabric/fundamentals/microsoft-fabric-overview
- Fabric IQ overview: https://learn.microsoft.com/en-us/fabric/iq/overview
- Fabric licences and F SKUs: https://learn.microsoft.com/en-us/fabric/enterprise/licenses
- Fabric throttling: https://learn.microsoft.com/en-us/fabric/enterprise/throttling
- Fabric on-demand billing: https://learn.microsoft.com/en-us/fabric/enterprise/on-demand-billing
- Fabric mirroring: https://learn.microsoft.com/en-us/fabric/mirroring/overview
- Mirroring from Azure Cosmos DB: https://learn.microsoft.com/en-us/fabric/mirroring/azure-cosmos-db
- Mirroring from Azure SQL Managed Instance: https://learn.microsoft.com/en-us/fabric/mirroring/azure-sql-managed-instance
- Fabric lakehouse vs warehouse: https://learn.microsoft.com/en-us/fabric/fundamentals/decision-guide-lakehouse-warehouse
- Fabric runtime: https://learn.microsoft.com/en-us/fabric/data-engineering/runtime

**Azure Databricks**

- Azure Databricks release notes, 2026: https://learn.microsoft.com/azure/databricks/release-notes/product/2026/january
- Lakeflow Spark Declarative Pipelines: https://learn.microsoft.com/en-us/azure/databricks/ldp/
- Unity Catalog ABAC: https://learn.microsoft.com/en-us/azure/databricks/data-governance/unity-catalog/abac/
- Unity Catalog managed tables: https://learn.microsoft.com/en-us/azure/databricks/tables/managed
- Liquid clustering: https://learn.microsoft.com/en-us/azure/databricks/tables/clustering
- Predictive optimization: https://learn.microsoft.com/en-us/azure/databricks/optimizations/predictive-optimization
- Lakebase GA announcement: https://techcommunity.microsoft.com/blog/azure-databricks/azure-databricks-lakebase-is-now-generally-available/4498779
- OpenSharing (formerly Delta Sharing): https://learn.microsoft.com/en-us/azure/databricks/opensharing/

**Rights in both platforms**

- OneLake security: https://learn.microsoft.com/en-us/fabric/onelake/security/get-started-security
- OneLake security, how roles work: https://learn.microsoft.com/en-us/fabric/onelake/security/data-access-control-model
- Mirrored Azure Databricks catalog, security: https://learn.microsoft.com/en-us/fabric/mirroring/azure-databricks-security
- Mirrored Azure Databricks catalog, limits: https://learn.microsoft.com/en-us/fabric/mirroring/azure-databricks-limitations
- Purview governance retirement announcement: https://learn.microsoft.com/en-us/partner-center/announcements/2026-november

**Other data services**

- Synapse Spark versions and support dates: https://learn.microsoft.com/en-us/azure/synapse-analytics/spark/apache-spark-version-support
- Synapse Data Explorer (retired): https://learn.microsoft.com/en-us/previous-versions/azure/synapse-analytics/data-explorer/data-explorer-overview
- Moving to Fabric, overview: https://learn.microsoft.com/en-us/fabric/fundamentals/migration
- Azure Stream Analytics: https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-introduction
- Azure Data Explorer: https://learn.microsoft.com/en-us/azure/data-explorer/data-explorer-overview
- Azure and Fabric for real-time data, compared: https://learn.microsoft.com/en-us/fabric/real-time-intelligence/real-time-intelligence-compare
- Eventhouse: https://learn.microsoft.com/en-us/fabric/real-time-intelligence/eventhouse
- Azure Data Lake Storage: https://learn.microsoft.com/en-us/azure/storage/blobs/data-lake-storage-introduction
- Azure Event Hubs: https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-about
