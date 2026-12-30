---
title: Chapter 8 · Data platforms and analytics
track: Azure Services Field Guide
date: 2026-12-30
summary: TODO
---

TODO

## The business problem

TODO

## Bring the data in

TODO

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

> 🔗 **Deep dive:** for how ADF works inside, see [Azure Data Factory and choosing an orchestrator](#de-adf-orchestration). This covers the framework driven by configuration data, triggers and floods of backfill runs. Read especially [ADF's status in 2026, and the Fabric path](#de-adf-orchestration/h-adf-s-status-in-2026-and-the-fabric-path) and [Integration runtimes: Azure, Self-Hosted and Managed VNet](#de-adf-orchestration/h-integration-runtimes-azure-self-hosted-and-managed-vnet). Fabric is covered in [Chapter 8](#azs-data).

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

- The work is **joining business processes**, with approvals and events from online services. That is Logic Apps.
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

> **Boundary check:** ADF runs steps and copies data. It is not the right tool for every data change. Heavy data changes are better in Spark, SQL or dbt, with ADF calling them. It does not make your pipelines safe to rerun for you. And Microsoft does not add new features to it. New work should start in Fabric Data Factory, unless one of the listed gaps applies.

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

Friday's nightly ERP export is new work. So, following Microsoft's advice and Ritu's new standard, it is built as a Fabric **Copy job** in incremental mode (only new data). It runs through an **on-premises data gateway** next to the ERP. [Chapter 8](#azs-data) describes this design.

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

> **Mini-challenge:** an ADF pipeline replaces Finance's laptop script. Every night it copies the ERP's `invoices` table into the data lake with a simple insert into a folder named by date. One night the copy fails at 70%, and the operator runs it again. What do the analysts find the next morning, and how should the pipeline have been built?
>
> <details><summary>Answer</summary>
>
> They find 170% of that night's invoices: the 70% from the failed run plus the full second run, all in the same dated folder. So every total for that day is too high.
>
> Build each run to own its output. Either write to a temporary path and switch it in only on success, or delete the night's folder before the copy starts. Then a rerun replaces data instead of adding it.
>
> That is what "pipelines must be idempotent" means in the production checklist. For this new work, the same rule applies to the Fabric Copy job that replaces it.
>
> </details>

## One platform or two

TODO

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
- **Mirroring.** Copies business databases into OneLake as Delta almost in real time, without pipelines. GA sources include Azure SQL Database, PostgreSQL, Azure Databricks (metadata mirroring), Snowflake, BigQuery, Oracle, SAP Datasphere and SQL Server. Cosmos DB and SQL Managed Instance are still marked as preview on Microsoft Learn (December 2026).
- **Shortcuts.** Links to data in other lakehouses, ADLS, S3, GCS and more, with no copy.
- **Runtime 2.0** (Spark 4.1, Delta 4.2, Python 3.13) is GA and the default for new workspaces. **Materialized lake views** (saved query results) are GA.
- **OneLake security**: workspace roles to manage things, and OneLake security roles for tables, folders and schemas, with row-level and column-level security.
- **Fabric Data Factory** is what Microsoft recommends for **new** data integration work. Azure Data Factory is still supported, and there are tools to move.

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

**The nightly ERP extract.** [Chapter 5](#azs-integration) gave this platform one job. The finance team's nightly ERP extract (a data copy from the business system) must be in the lake by 06:00. It used to be a script on a laptop.

It is new work, so it is built in **Fabric Data Factory** as a **Copy job** in **incremental** mode. Each night it copies only the rows that changed since the last run's watermark (a saved point).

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

> 🔗 **Deep dive:** Fabric compared with Databricks SQL and Snowflake is in [Snowflake, Databricks SQL and Fabric](#de-warehouse-showdown) and the [platform chooser](#de-cheatsheet/h-platform-chooser-databricks-vs-snowflake-vs-fabric). Medallion design (bronze, silver and gold data layers) is in [ETL vs ELT and the medallion architecture](#de-elt-medallion). Loading data and mirroring are in [Ingesting from operational databases](#de-oltp-ingestion). ADF vs Fabric Data Factory is in [Azure Data Factory and choosing an orchestrator](#de-adf-orchestration).

### Azure Databricks

#### What it is and the problem it solves

**In plain English:** Databricks is a platform for teams that write code against large data. They run Spark jobs, streaming and machine learning, all managed by one catalogue. It gives you more control than Fabric, but you have more to run.

**Azure Databricks** is the Databricks data and AI platform, run as an official Azure service. It is built on **Apache Spark** with the **Photon** engine (a faster way to run queries). It stores tables as **Delta Lake** (and now managed **Iceberg**, another table format) in your storage.

**Unity Catalog** manages permissions and the list of data. It covers data engineering, SQL analytics, streaming, machine learning and, since March 2026, **Lakebase**, a managed Postgres database. For example, one rule can hide learner emails from an analyst, whether they open a report or a notebook.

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
- **Working with Fabric:** Fabric can mirror an Azure Databricks catalog (metadata mirroring, GA). Unity Catalog can publish a catalog to Fabric as a read-only mirrored catalog (Beta). Unity Catalog can use OneLake as an external location (preview).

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

Databricks gold tables (the final, clean data) reach Fabric through **metadata mirroring**. So there is one copy of the data, with two engines reading it. The team reviews this decision every six months against cost and team skills.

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

## Decision matrix for this chapter

TODO

## Sources

TODO
