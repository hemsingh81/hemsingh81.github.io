---
title: Chapter 3 · Azure Data Factory deep dive and choosing an orchestrator
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: How Azure Data Factory really works (control flow vs data flow, linked services, datasets, the key activities, integration runtimes and triggers), how to replace 500 hard-coded pipelines with one metadata-driven framework driven by etl.ingestion_control, how to stop tumbling-window backfill storms and silent 2 a.m. failures, how to ship ADF through Git and ARM/Bicep, where Fabric Data Factory fits now that Microsoft recommends it for new work, and how to choose between ADF, Fabric Data Factory, Lakeflow Jobs, Airflow 3 and Dagster.
---

## In short

An orchestrator is the **conductor** of your data platform. It doesn't play an instrument. It decides who plays, in what order, when to start, what to do when a violinist faints, and who to phone when the concert overruns. Azure Data Factory (ADF) is Microsoft's managed conductor for Azure, and for a decade it has been the default way to move data from operational systems into a lake or warehouse.

This chapter does four things.

1. **It opens up ADF.** You'll learn the difference between **control flow** (pipelines and activities that decide *what happens next*) and **data flow** (the Copy activity and Mapping Data Flows that *move and reshape rows*). You'll meet linked services, datasets, the activities that matter (Lookup, ForEach, If Condition, Execute Pipeline, Web, Until, Copy and Script), and the three **integration runtimes** that decide *where* the work actually runs: Azure, Self-Hosted and Managed VNet.
2. **It replaces 500 hand-built pipelines with one framework.** A control table, `etl.ingestion_control` in Azure SQL, lists every source table and how to load it. One master pipeline reads it, fans out with ForEach, calls one parameterised child pipeline per table, moves the watermark only on success, and raises an alert that someone actually sees.
3. **It tames triggers.** Schedule, **tumbling window** (with dependencies, retries and the **backfill storm** that can flatten a production database) and **storage event** triggers each have a job. You'll learn how to throttle a backfill so it finishes overnight instead of finishing your DBA.
4. **It helps you choose.** ADF is still supported, but Microsoft now recommends **Fabric Data Factory** for new work and offers migration tools. **Airflow 2 reached end of life on 2026-04-22**, ADF's Managed Airflow has taken **no new instances since 2026-01-01**, and Fabric's Apache Airflow job still lists **Airflow 2.10.5**. You'll leave with a decision table for ADF, Fabric Data Factory, **Lakeflow Jobs** (formerly Databricks Jobs), **Airflow 3** and **Dagster**.

Key facts to anchor on:

- A pipeline whose "log the error" step succeeds on its failure path **reports success**. That's the documented try-catch behaviour, and it's how a 2 a.m. failure goes unnoticed.
- A **tumbling window trigger** creates one run per window from its start time onwards, including windows in the past.
- **Metadata-driven** doesn't mean clever. It means one pipeline, one control table and one place to change behaviour.

> 🔗 **Deep dive:** this chapter builds on [Chapter 2](#de-oltp-ingestion), which covers watermarks, CDC and why the Self-Hosted integration runtime exists. The System Design track explains batch vs stream processing at a higher level in [Part C: batch versus stream processing](#sd-data-pipelines/h-part-c-batch-versus-stream-processing).

## The 6:00 AM pipeline failure

### Month 2, Monday 02:14: the failure nobody saw

At 08:31 on Monday, Shubhangi stands at your desk holding her phone, the dashboard open on it, every tile a calm green. "It says we have 1,400 coffee machines in Columbus," she says. "We have 300. Every light on this screen is green. So which light was supposed to be red?" You open the ADF monitor. Five hundred rows, every one of them **Succeeded**. That's the question this chapter answers.

By month 2 the 6:00 AM crash from week 1 is gone. The nightly cron scripts that **Dinesh Lokhande** wrote years ago, and which carried OmniRetail's reporting for longer than anyone expected, have been replaced by Azure Data Factory. In month 1 the team fixed the locking `SELECT *` and put a Self-Hosted integration runtime in the distribution centre so ADF could reach the on-premises ERP ([Chapter 2](#de-oltp-ingestion)).

To move fast, a contractor generated the pipelines from a template: **one pipeline per source table**. Five hundred of them. Each one has its own source dataset, its own sink dataset, its own trigger, and, because the template said so, a tidy error-handling step: if the Copy activity fails, a Stored Procedure activity writes the error into a log table.

At **02:14** on Monday, Windows Update restarts **both** nodes of `shir-dc-columbus`, the Self-Hosted integration runtime (SHIR) in the distribution centre. Chapter 2 gave it two nodes for high availability; nobody noticed that both sat in the same patch group. Nineteen ERP pipelines are mid-copy. Their Copy activities fail with a connection error. Their error-handling steps run, write nineteen tidy rows into `adf_error_log`, and succeed.

Because the failure path succeeded, ADF marks all nineteen **pipeline runs as Succeeded**. The Azure Monitor alert on failed pipeline runs, which Dinesh had sensibly set up, never fires. Nobody looks at `adf_error_log` at 2 a.m., or at 6 a.m., or at all.

### 06:00 to 08:20: the dashboard is wrong, not broken

At 06:00 the gold refresh runs on time over Sunday's inventory, because Monday's never arrived. At 07:00 **Shubhangi Nerurkar**'s executive dashboard loads perfectly. No red tiles, no errors. Every number is a day old.

At 08:20 a regional manager calls: the dashboard says 1,400 units of a promoted coffee machine are in the distribution centre, and the warehouse floor says 300. Store managers have spent an hour placing replenishment orders against stock that shipped on Sunday. Shubhangi's question to you is short: "How did the platform know and not tell anyone?"

### Tuesday 10:05: the backfill storm

On Tuesday, the loyalty team asks for six months of points history to be reloaded after a fix to the points calculation. A contractor does what the template allows. The 64 loyalty pipelines each have a **tumbling window trigger**, hourly, with `maxConcurrency` set to 50 in the template "for speed". The contractor stops each trigger, moves its start time back 180 days, and starts it again.

ADF does exactly what it is told. Each trigger now owes about 4,300 hourly windows. Each starts 50 of them at once. Sixty-four triggers times fifty is up to **3,200 concurrent pipeline runs**, every one opening a connection to the loyalty database on Azure Database for PostgreSQL flexible server. ADF queues what it can't start, but enough runs start to exhaust the server's connections and pin its CPU.

At 10:35 the in-store checkout starts timing out on loyalty lookups. Customers can't redeem points. **Umesh Bendre**, the DBA who has been afraid of exactly this since week 1, kills sessions by hand and then disables all 64 triggers at 10:52. Thousands of windows sit in the trigger's queue, waiting for someone to decide what to do with them.

```mermaid
timeline
  title Month 2, the week the orchestrator went quiet and then very loud
  section Monday
    02.14 : Both SHIR nodes restart for Windows Update
          : 19 ERP Copy activities fail
    02.15 : Error-logging steps succeed so pipelines report Succeeded
    06.00 : Gold refresh runs over Sunday inventory
    07.00 : Executive dashboard loads with day-old numbers
    08.20 : Regional manager reports the stock mismatch
  section Tuesday
    10.05 : 64 loyalty triggers restarted with a start time 180 days back
    10.20 : PostgreSQL connections exhausted and CPU pinned
    10.35 : In-store loyalty redemption times out
    10.52 : Umesh disables every loyalty trigger
  section Wednesday
    09.00 : You count the pipelines, datasets and triggers
  section Thursday
    11.00 : The Airflow 2 environment is found to be end of life
```

*Two failures with one root cause: the platform had 500 copies of a behaviour instead of one place to change it.*

### Wednesday: counting what you own

On Wednesday you inventory the factory with **Vrushali Dandekar**, the data platform lead.

```mermaid
pie title The 500 hard-coded ADF pipelines in month 2, by source
  "Azure SQL orders and inventory" : 212
  "On-premises SQL Server ERP via SHIR" : 171
  "PostgreSQL loyalty" : 64
  "SaaS feeds landed as files" : 53
```

*Every slice is a copy-paste of the same five activities, with small, undocumented differences.*

What the inventory finds:

- **500 pipelines, 1,000 datasets, 500 triggers.** Each table has its own source and sink dataset. Changing the bronze folder layout means editing 500 JSON documents.
- **Six watermark implementations.** Some pipelines store the last-loaded timestamp in a table, some in a pipeline variable that resets every run (so they reload everything every time), and 31 have no watermark at all.
- **37 linked services** for what are really nine systems, because each template run created its own. Eleven use SQL authentication with passwords stored in the linked service rather than in Key Vault.
- **No ownership.** No pipeline names an owner, an SLA or a downstream consumer.
- **Error handling that hides errors.** All 500 pipelines carry the "log on failure" step that turns failures into successes.

### Thursday: the Airflow 2 problem

There's one more surprise. Before ADF, an earlier contractor set up 14 Airflow DAGs to run Databricks notebooks and a few SaaS API pulls. They live in **ADF's Workflow Orchestration Manager**, the Managed Airflow feature, on **Airflow 2.x**.

Three facts land at once: **Airflow 2 reached end of life on 2026-04-22**; **ADF's Managed Airflow has taken no new instances since 2026-01-01**, with Microsoft pointing users to Fabric's Apache Airflow job; and that job **still lists only Airflow 2.10.5**.

If that environment breaks, there's no button to make another one.

### What the review found

You run a blameless review on Friday with **Bharat Ketkar**, the Chief Data Officer, and open it: "The contractor did what the template taught. Dinesh set up the failure alert correctly. The system let one bad pattern be copied 500 times, and let a trigger owe the database 276,000 runs. We're fixing the system."

The findings become the design goals for this chapter:

1. **One framework, not 500 pipelines.** A control table drives one parameterised pipeline.
2. **Failures must fail loudly.** Error handling may log, but it must end by failing the run, and alerts must reach a named owner.
3. **Backfills are a planned operation,** on a separate, throttled path where the source database's limits set the speed.
4. **Watermarks move only on success,** in the same transaction as the run log.
5. **Everything is code.** Pipelines live in Git and deploy through ARM or Bicep, with identities instead of passwords.
6. **Choose the orchestrator deliberately,** knowing ADF's 2026 status and the Airflow 2 deadline.

```mermaid
flowchart LR
  A["500 copied pipelines"] --> B{"Is behaviour the same<br/>for every table?"}
  B -->|"yes, 480 of them"| C["One child pipeline<br/>driven by etl.ingestion_control"]
  B -->|"no, 20 special cases"| D["Flag in the control table<br/>or a separate pipeline with an owner"]
  C --> E["Master pipeline:<br/>Lookup, ForEach, Execute Pipeline"]
  D --> E
  E --> F["Run log and watermark<br/>updated together"]
  E --> G["Failure path ends in<br/>a Fail activity"]
  G --> H["Azure Monitor alert<br/>routed to the table owner"]
```

*The disposition: most pipelines collapse into one; the rest become documented exceptions. Every path ends in a log row and, on failure, an alert.*

## Under the hood

### ADF in one picture: a control plane that borrows muscles

**In plain English:** ADF is two things wearing one name. One part decides what should run and when, and keeps the records. The other part, which you choose and sometimes run yourself, actually connects to databases and moves the bytes. Most confusion about ADF comes from blaming one part for what the other part does.

**The everyday analogy:** think of ADF as an **air traffic control tower**. The tower doesn't fly planes. It holds the schedule, gives clearances, tracks every flight and raises the alarm when one goes missing. The planes are the **integration runtimes**: compute that actually connects to a source, reads bytes and writes them somewhere else.

That split explains most of ADF's behaviour:

- **The factory** (the control plane) stores pipeline definitions, evaluates triggers, runs the control-flow logic (If, ForEach, Until), records every run, and exposes monitoring. It's a regional Azure service you never patch.
- **The integration runtime** (the data plane) does anything that touches data: Copy, Lookup, Script, Stored Procedure, Mapping Data Flows, and dispatching work to external compute such as Azure Databricks.
- **External compute** does heavy transformation: a Databricks notebook, a Fabric notebook, a stored procedure in Azure SQL. ADF calls it and waits.

Where the analogy breaks: a control tower can talk to any plane in its airspace. ADF can only hand work to a runtime that is online and asking for work. If the plane never calls the tower, the tower just waits, and that is exactly what happened at 02:14.

```mermaid
flowchart LR
  subgraph cp["Control plane"]
    ADF["Azure Data Factory"]
    TRG["Triggers and<br/>run history"]
  end
  subgraph dp["Data plane: integration runtimes"]
    AIR["Azure IR<br/>auto-resolve"]
    MVN["Managed VNet IR<br/>with managed private endpoints"]
    SHIR["Self-Hosted IR<br/>in the distribution centre"]
  end
  SQL["Azure SQL Database"]
  PG["Azure Database for PostgreSQL"]
  ERP["On-premises SQL Server ERP"]
  LAKE["Azure Data Lake Storage"]
  DBX["Azure Databricks"]
  KV["Key Vault"]
  ADF --> TRG
  ADF --> AIR
  ADF --> MVN
  ADF --> SHIR
  MVN --> SQL
  MVN --> PG
  SHIR --> ERP
  MVN --> LAKE
  SHIR --> LAKE
  ADF --> DBX
  ADF --> KV
```

*The factory decides; the integration runtime moves bytes. Choosing the runtime is choosing the network path, and therefore the security review.*

**A real-life worked example: who did what at 02:14.** Follow one ERP table, `inv.stock_balance`, through Monday night:

| Time | Control plane (the factory) | Data plane (`shir-dc-columbus`) |
|---|---|---|
| 02:00 | Trigger fires; the pipeline run starts; the Copy task is queued | Node 1 polls, picks up the task, starts reading from the ERP |
| 02:14 | Still waiting for the Copy to report back | Windows Update restarts node 1, then node 2; the open connection dies |
| 02:14 | Copy reported as failed with a connection error | Nothing is running; both nodes are rebooting |
| 02:15 | Runs the failure path, logs the error, marks the run Succeeded | Back online, polling, with no work to do |

The tower behaved perfectly; the pipeline told it to file a crash as a landing. The fix belongs in the pipeline's logic (control plane) *and* the SHIR's patching (data plane): two separate review actions.

> **Boundary check:** the control plane is a managed regional service you don't patch, but it isn't your high-availability story. If the region has an outage, the factory's triggers stop too. And everything the data plane touches (SHIR nodes, the ERP's firewall, the private endpoints) is availability you own. "ADF is managed" covers roughly half the boxes in the picture.

**Edge cases and exceptions:**

- **External compute fails on its own clock.** If ADF starts remote work with a Web call and polls it with Until, cancelling the pipeline only stops the polling; the remote job carries on. Check that cancellation reaches the remote side.
- **The factory's region isn't the data's region.** The Azure IR can auto-resolve to a region near the sink, but metadata and run history stay in the factory's region. If data residency matters, pin the IR's region and check the current docs on where the factory stores metadata and run history.

### Control flow vs data flow

**In plain English:** some steps in a pipeline only make decisions ("what next?"); others actually move or change rows. ADF calls both kinds "flow", which is unhelpful. Keep the deciding and the doing apart, and each stays simple.

ADF uses the word "flow" for two very different things, and mixing them up causes real design mistakes.

**Control flow** is the *orchestration* graph: activities joined by dependency arrows, with branching, loops, variables and parameters. It answers "what happens next?" A Lookup reads a list. A ForEach loops over it. An If Condition branches. An Execute Pipeline calls another pipeline. None of these move meaningful volumes of data.

**Data flow** is where rows move or change shape:

- The **Copy activity** moves data from a source to a sink with optional column mapping and type conversion. It is the workhorse: fast, cheap, and deliberately dumb. It doesn't join, aggregate or deduplicate.
- **Mapping Data Flows** are visual Spark transformations (joins, aggregates, derived columns, SCD patterns) that ADF compiles and runs on a Spark cluster it manages for you. They are still supported, but the compute options are changing: Compute Optimized data flows retired on 31 August 2024, and Memory Optimized data flows retire on 1 April 2027 in favour of General Purpose.

**The everyday analogy:** a **kitchen ticket rail versus the stove**. The ticket rail (control flow) decides which dish is cooked next and what happens if the fish is off. The stove (data flow) does the cooking. You don't cook on the ticket rail, and you shouldn't make the stove decide the order of service.
Where the analogy breaks: a chef can glance at the rail and taste the pan in one movement. In ADF, every hand-off between control flow and data flow is a separate activity run with its own start-up time and its own line on the bill.

OmniRetail's rule, which you'll see in the framework below: **ADF does control flow and Copy. Transformations happen in Databricks** ([Chapter 4](#de-spark-internals)) or in SQL, where they can be version-controlled, unit-tested and reused. Mapping Data Flows are allowed only for small, self-contained jobs with a named owner.

**A real-life worked example: the duplicate loyalty rows.** In month 2 the loyalty team asks for duplicates to be removed "during the copy". A contractor proposes a ForEach over the 64 loyalty tables that runs a Lookup per table to find duplicate keys and a Script to delete them before the copy. That's control flow doing data work: 128 activity runs, each a query on the production loyalty database. The design that shipped instead: Copy lands the rows untouched in bronze, and the silver `MERGE` in Databricks keeps the latest row per key. One copy per table, no deletes on the source, and the deduplication rule lives in version-controlled code with a test.

> **Boundary check:** "ADF does control flow and Copy" is a house rule, not a law. A tiny lookup-table join for a SaaS feed with no Spark anywhere near it is cheaper in a Mapping Data Flow than in a new Databricks job. The rule's real point is ownership: whatever transforms the data must be testable, versioned and owned.

**Edge cases and exceptions:**

- **Copy does convert types.** It's "dumb" about rows, not about types. A `datetimeoffset` from SQL Server landing in Parquet, or a `numeric(38,10)` with values beyond what the sink type holds, can lose precision or fail. Check the type mapping page for your connector pair and test with edge values.
- **Column mapping by name is case-sensitive in places.** An upstream rename from `OrderID` to `OrderId` can turn a mapped column into a missing one. OmniRetail's explicit `column_list` makes the copy fail loudly instead.

> **Aha!** The Copy activity is fast *because* it doesn't transform. The moment you want to join or deduplicate during the copy, you've crossed from data movement into data transformation, and you want a proper engine and the ELT pattern from [Chapter 1](#de-elt-medallion): land raw, then transform.

### Linked services, datasets, activities and pipelines

**In plain English:** ADF splits "where is the system and how do I log in", "which data inside it", "what step do I take" and "in what order" into separate objects. Each can take parameters, so one object can serve hundreds of tables.

**The everyday analogy:** a postal system. The linked service is the street address and the door key. The dataset is "second shelf on the left". The activity is "collect the parcel". The pipeline is the round. Where the analogy breaks: a real postman can't be told a different street at every stop. A parameterised linked service can, which is the whole trick, and also how one bad parameter can point a pipeline at the wrong server.

ADF has a small object model. Learning it well is most of learning ADF.

| Object | What it is | Analogy | OmniRetail example |
|---|---|---|---|
| **Linked service** | A connection: where a system is and how to authenticate to it | The address and the key card | `ls_azuresql_generic`, `ls_adls_lake`, `ls_erp_sqlserver` |
| **Dataset** | A named shape of data inside a linked service: a table, a folder, a file pattern | The shelf in the warehouse | `ds_azuresql_table` with `schemaName` and `tableName` parameters |
| **Activity** | One step: copy, look up, loop, branch, call | One instruction in a recipe | `Copy_ToBronze`, `Lookup_ControlTable` |
| **Pipeline** | A graph of activities with parameters and variables | The recipe | `pl_ingest_master`, `pl_ingest_table` |
| **Trigger** | What starts a pipeline: a schedule, a window, an event | The kitchen timer | `tr_tw_hourly_core` |
| **Integration runtime** | The compute and network location where activities run | The van that makes the delivery | `ir-managed-vnet`, `shir-dc-columbus` |

Two properties turn this model from 500 pipelines into one:

- **Parameters everywhere.** Linked services, datasets and pipelines all accept parameters. A dataset with `schemaName` and `tableName` parameters can point at any table on any server the linked service can reach.
- **Expressions.** Any property marked as dynamic content can be an expression such as `@pipeline().parameters.tableName`, `@item().watermark_column` or `@trigger().outputs.windowStartTime`. The control plane evaluates them at run time. They're untyped, so keep them short and push logic into the control table or a stored procedure.

```mermaid
erDiagram
  FACTORY ||--o{ PIPELINE : contains
  FACTORY ||--o{ LINKED_SERVICE : contains
  FACTORY ||--o{ TRIGGER : contains
  FACTORY ||--o{ INTEGRATION_RUNTIME : contains
  PIPELINE ||--o{ ACTIVITY : "is a graph of"
  ACTIVITY }o--o| DATASET : "reads or writes"
  DATASET }o--|| LINKED_SERVICE : "lives in"
  LINKED_SERVICE }o--o| INTEGRATION_RUNTIME : "connects via"
  TRIGGER }o--o{ PIPELINE : starts
  ACTIVITY }o--o| PIPELINE : "Execute Pipeline calls"
```

*Every object can be parameterised. That's the whole trick behind a metadata-driven framework.*

**A real-life worked example: one ERP table resolved at run time.** The control row for `erp.inv.stock_balance` says `source_type = SqlServerOnPrem`, `database_name = ErpProd`, `integration_runtime = shir-dc-columbus`. At run time the child pipeline passes `ErpProd` to the dataset, the dataset passes it to `ls_erp_sqlserver`, the linked service fetches the password secret from Key Vault and routes through the SHIR, and the Copy activity sends its own query. Nothing is specific to this table.

> **Boundary check:** parameters remove copies, not differences. If two sources need genuinely different behaviour (a different authentication method, a different runtime), forcing them through one parameterised object with a tangle of `@if` expressions is worse than two plain objects. Parameterise across *instances* of the same kind of system, not across kinds.

**Edge cases and exceptions:**

- **Expressions are evaluated as strings until they aren't.** `"@item().priority"` passes a number, but `"@{item().priority}"` (string interpolation) passes text. A stored procedure expecting `int` then fails at run time, not at publish. Use the plain form for typed values.
- **Managed private endpoints are per target, not per parameter.** A parameterised Azure SQL linked service can be pointed at any server name, but the Managed VNet IR can only reach servers that have an approved private endpoint. A new server in the control table needs an endpoint request first.

### The key activities, one by one

**In plain English:** activities are the verbs of a pipeline: read a list, loop over it, branch, call another pipeline, call a web address, wait for something, copy, run SQL. Eight verbs are enough for almost any ingestion framework, and each has one habit that catches people out.

**The everyday analogy:** a recipe card. "For each guest, if they're vegetarian, use the other pan; keep stirring until it thickens." The card never touches food. Where the analogy breaks: a cook rereads the card for free. Every activity in ADF, including the loop's own bookkeeping, is a billed activity run.

You can build almost any ingestion framework with eight activities. Here is what each does, and the one thing about each that bites.

**Lookup.** Runs a query or reads a file and returns the result to the control flow, as `firstRow` or as a `value` array. It's how the master pipeline reads `etl.ingestion_control`. It's a reader for *metadata*, not data: the output is capped (documented as 5,000 rows and a few MB at the time of writing; check the current docs). If your control table ever grows past that, page it, or have the Lookup call a stored procedure that returns one batch group at a time.

**ForEach.** Loops over an array (`items`) and runs its inner activities once per element, available as `@item()`. Two settings matter:

- `isSequential`: `true` runs one item at a time, in order. Use it when order matters or the target can't take concurrency.
- `batchCount`: when not sequential, how many iterations run in parallel. The default is 20 and the maximum is 50 at the time of writing (check the current docs). It takes a literal number, not an expression, so you can't drive it from the control table. If you need different concurrency for different sources, use different ForEach activities or different child pipelines.

ForEach can't be nested directly inside another ForEach; put the inner loop in a child pipeline.

**If Condition.** Evaluates a boolean expression and runs one of two activity lists. Use it for load type (full vs incremental), for "were there any rows?", and for routing failures.

**Execute Pipeline.** Calls another pipeline with parameters. With `waitOnCompletion: true` the parent waits for the child and inherits its success or failure. It gives you modularity, reuse (the same child for a backfill and the nightly run) and isolation.

**Web.** Calls an HTTP endpoint: a Logic App that posts to Teams, the Databricks Jobs API, a SaaS API that needs a "start export" call. It can authenticate with the factory's managed identity to any Entra-protected endpoint. For long-running remote work, start it with Web and poll with Until, because Web has a response timeout (check the current docs).

**Until.** Loops until an expression is true, with a timeout. The classic use is polling: "call the SaaS export API every 60 seconds until the status is `ready`". Always set a timeout and a Wait inside the loop; an Until without a Wait is a tight loop that burns activity runs.

**Copy.** Moves data from source to sink through an integration runtime. The settings that matter at scale:

- **Source query.** Never `SELECT *` on production; an explicit column list and a bounded watermark range ([Chapter 2](#de-oltp-ingestion)).
- **Partitioned reads.** For big tables, the Copy activity can split the read by a range column or by physical partitions and read in parallel (`partitionOption`). That speeds the copy and multiplies the load on the source.
- **Data Integration Units (DIUs)** on the Azure and Managed VNet IR, and **parallel copies**: more throughput, more cost, more source pressure.
- **Fault tolerance**: skip incompatible rows and log them, or fail. For bronze, OmniRetail fails: a row that can't be read is a contract problem, not noise ([Chapter 8](#de-quality-governance)).
- **Output**: `rowsRead`, `rowsCopied`, `copyDuration`, throughput and errors, all available to later activities as `@activity('Copy_ToBronze').output`.

What sets a copy's speed, in order: the source query (an unindexed watermark column is slow at any DIU count), the integration runtime (on a SHIR, node CPU usually caps throughput because the node encodes Parquet itself), and the sink format.

**Script.** Runs one or more SQL statements against a database (Azure SQL, SQL Server, Snowflake, Oracle and others; check the connector list) and can return result sets. It replaces many uses of the older Stored Procedure activity and the Lookup-as-executor hack. OmniRetail uses it for small control operations; the watermark update stays in a stored procedure so the logic is versioned with the database.

Two more activities appear in the framework because they make failures honest:

- **Set Variable** stores values within a run, such as the new watermark.
- **Fail** ends the pipeline with a status of Failed, a message and an error code of your choice. It's the activity that the 500 generated pipelines were missing.

**A real-life worked example: counting one hourly run.** The `hourly-core` batch group holds the 212 Azure SQL tables. One master run makes 1 Lookup and 1 ForEach. Each child makes about 7 activity runs on the happy path: two Lookups, two Set Variables, a Delete, a Copy and a stored procedure. That's about 1,500 activity runs an hour, 36,000 a day, before any retry. The old estate made two or three per table (a Copy, sometimes a watermark step, and the log step only on failure), so the framework costs *more* activity runs per table. It pays for itself in the 497 pipelines nobody maintains, not on the bill. Counts are illustrative.

> **Boundary check:** activities are for orchestration-sized data: a list of tables, a status, a watermark. The moment an activity's output is a dataset (thousands of rows from a Lookup, a big JSON body from Web), you've hit output caps and made the control plane carry data it was never built to hold. Land it in storage with Copy and pass the *path* instead.

**Edge cases and exceptions:**

- **An empty ForEach succeeds.** If the Lookup returns no rows (every table disabled, or the wrong batch group name), the ForEach runs zero iterations and the master reports Succeeded. Add an If Condition on `@greater(length(activity('Lookup_ControlTable').output.value), 0)` that fails the run when a batch group is unexpectedly empty.
- **ForEach iterations don't run in order** when `isSequential` is false, even if the array is sorted by priority. Priority decides who *starts* first, not who finishes first.
- **Activity retries and trigger retries stack.** A Copy with `retry: 2` inside a window with a trigger `retryPolicy` of 2 can run up to nine times for one window. Pick one layer to own retries.

### Dependency conditions: how a pipeline decides it failed

**In plain English:** each arrow in a pipeline says *when* the next step may run: after success, after failure, after either, or when the previous step was skipped. The pipeline's final verdict is worked out from the steps at the very end of each branch, and that rule decides whether your alert fires.

**The everyday analogy:** a smoke alarm wired to a diary instead of a siren. When it detects smoke, it writes "smoke, 02:14" neatly in the diary and reports that it has done its job. It has. Nobody wakes up. Where the analogy breaks: a smoke alarm never has to decide whether the fire was handled. ADF does, and it decides by looking only at the last step on each branch.

Every arrow between activities carries a condition: **Succeeded**, **Failed**, **Completed** (either) or **Skipped**. Combined, they give you if-then-else and try-catch without code.

The rule that bit OmniRetail is documented under pipeline error handling: the pipeline's final status depends on its **leaf activities** (those with nothing after them). If an activity fails, but a failure path from it runs and *succeeds*, and that failure path is the leaf, the pipeline is marked **Succeeded**. This is the **try-catch** pattern, and it's a feature: sometimes you really have handled the error. But if your "handling" is only writing a log row, you've converted a failure into a success.

```mermaid
flowchart TB
  C["Copy_ToBronze"] -->|"Succeeded"| W["Update watermark<br/>and run log"]
  C -->|"Failed"| L["Log failure row"]
  L -->|"Completed"| F["Fail activity<br/>re-raise with the copy error"]
  W --> OK["Run status: Succeeded"]
  F --> BAD["Run status: Failed"]
  BAD --> AL["Azure Monitor alert<br/>on failed runs"]
  subgraph old["The generated template"]
    C2["Copy"] -->|"Failed"| L2["Log failure row"]
    L2 --> SURPRISE["Run status: Succeeded"]
  end
```

*The template's error handler was the leaf, and it succeeded, so the run succeeded. Adding a Fail activity after the log step restores the truth.*

The fixed pattern is "log, then re-raise": the failure path writes its log row, then a **Fail** activity ends the run as Failed with the original error message. Now the platform's alerts (which watch failed runs) see the failure, and the log table has the detail.

**A real-life worked example: Monday, replayed.** Here are the 19 ERP runs under the two designs:

| | Generated template | Fixed child pipeline |
|---|---|---|
| Copy at 02:14 | Failed | Failed |
| Failure path | Log row written, Succeeded (leaf) | Log row written, then Fail activity (leaf) |
| Success path | None | `Advance_Watermark` skipped |
| Run status | **Succeeded** | **Failed**, error code `INGEST_TABLE_FAILED` |
| Metric alert on failed runs | Silent | Fires once per master run |
| Watermark | Untouched | Untouched |
| What Shubhangi hears by 07:00 | Nothing; a green dashboard with day-old stock | That the ERP owner was alerted at about 02:20 and the reload is running |

The documented evaluation rule, in full: look at every leaf; if a leaf was **skipped**, look at its parent instead; the pipeline succeeds only if every activity evaluated that way succeeded. That rule has a consequence worth knowing. In the fixed pipeline the Copy has **both** a success path and a failure path ("do if else"), so when the Copy fails, the skipped `Advance_Watermark` leaf sends the rule back to the failed Copy, and the run would fail even without the Fail activity. The Fail activity still earns its place: it carries a clear message and error code, and it keeps the run honest if someone later deletes the success branch. Check the error-handling page for the exact wording of the rule.

> **Boundary check:** making a run fail tells monitoring that something is wrong; it doesn't tell anyone *what* or *whose*. A failed master run with 212 tables inside it is one alert. Pair the honest status with the run log and the owner column (step 8), or you've swapped silence for noise.

**Edge cases and exceptions:**

- **Two arrows into one activity are an AND.** An activity that depends on A *Succeeded* and B *Failed* runs only when both are true. To mean "if either fails", give each its own handler, or collect them under a Completed dependency and test the statuses.
- **"Completed" doesn't mean "succeeded".** A step joined with Completed runs after a failure too. That's right for "log, then fail", and wrong for "advance the watermark".

> **Watch out!** A ForEach marks itself Failed if any iteration fails, but only after *all* iterations finish. Your alert fires once per master run, not once per table, so the alert must link to the run log, where each failed table appears with its owner.

> **Mini-challenge:** Suppose the contractor's template had also had a success-path step after the Copy (a watermark update on Succeeded) as well as the log step on Failed. On Monday at 02:14, would the 19 runs still have reported Succeeded?
>
> <details><summary>Answer</summary>
>
> No. With both paths present, the failed Copy leaves the success-path step **skipped**. The documented rule evaluates a skipped leaf's parent instead, and the parent (the Copy) failed, so the run is marked Failed and Dinesh's alert fires. The template only had a failure path after the Copy, which made the log step the single leaf, and its success decided the run.
>
> </details>

### Integration runtimes: Azure, Self-Hosted and Managed VNet

**In plain English:** an integration runtime is the machine that actually opens the connection to a database and carries the rows. Which one you choose decides which network the data crosses, who patches the machine, and how fast the copy can go.

**The everyday analogy:** three kinds of courier. The **Azure IR** is a national courier's van on public roads: always available, can reach any public address. The **Managed VNet IR** is the same courier with a pass for private gated estates, issued one estate at a time. The **Self-Hosted IR** is your own van, kept inside your own warehouse, which can reach the back rooms nobody else can, and which you have to service, insure and refuel. Where the analogy breaks: your own van doesn't wait to be dispatched; it phones head office every few seconds asking for jobs, which is why nobody needs to open the warehouse gate.

The integration runtime (IR) is where most real-world ADF problems live, because it decides **which network the data travels through** and **whose CPU does the work**.

| | Azure IR | Managed VNet IR | Self-Hosted IR |
|---|---|---|---|
| Runs on | Microsoft-managed compute, public network | Microsoft-managed compute inside a VNet that ADF manages for you | Your Windows machines, on-premises or in your VNet |
| Reaches | Public endpoints of Azure services and the internet | Azure services through **managed private endpoints** that you approve on the target | Anything the machine can reach: on-premises databases, file shares, private-only VNets |
| Scaling | Automatic, DIUs per copy | Automatic, DIUs per copy, with a warm-up time unless you set a time-to-live | You add nodes (high availability and scale-out); you size the VM |
| Patching | Microsoft | Microsoft | You (and Windows Update, as Monday showed) |
| Good for | Public SaaS sources, public-endpoint storage in dev | Private Azure SQL, PostgreSQL, Storage and Key Vault with public access off | The on-premises ERP, sources behind a firewall, private networks you route to |
| Watch for | Data leaves through public endpoints | Start-up latency per activity; each private endpoint needs approval on the target | Single node is a single point of failure; node CPU and memory become your copy throughput |

There's also an **Azure-SSIS IR** for lifting SSIS packages; OmniRetail doesn't use it.

The Self-Hosted IR works by **outbound polling**, which is why network teams can accept it: the node calls out to the ADF service over HTTPS and asks for work, so nothing has to open an inbound port in the distribution centre's firewall.

```mermaid
sequenceDiagram
  participant ADF as Azure Data Factory
  participant Q as ADF job queue
  participant SHIR as SHIR node in the DC
  participant ERP as SQL Server ERP
  participant LAKE as ADLS stomnilakeprod
  ADF->>Q: enqueue copy task for ERP table inv.stock_balance
  SHIR->>Q: outbound HTTPS poll for work
  Q-->>SHIR: copy task with source query and sink details
  SHIR->>ERP: run bounded query over the LAN
  ERP-->>SHIR: rows streamed in batches
  SHIR->>SHIR: convert to Parquet in memory and temp disk
  SHIR->>LAKE: write file over HTTPS, private endpoint or ExpressRoute
  SHIR-->>ADF: report rowsRead, rowsCopied, duration
  Note over SHIR: no inbound firewall rule needed, only outbound HTTPS
```

*The SHIR pulls work rather than having it pushed. That's why it gets past the firewall review, and why a stopped node silently stops work.*

Month 2's fixes for the SHIR are simple and dull, which is the point:

- **Separate patch windows.** Two nodes in one logical SHIR give high availability only if they can't go down together. Monday proved that two nodes in one patch group are one node. Patch them on different nights.
- **Cap concurrency.** Each node has a concurrent jobs limit. Set it to what the ERP can take, not to what the node can take.
- **Private path to the lake.** The SHIR writes to `stomnilakeprod` through a private endpoint reached over the company's ExpressRoute, so ERP data never crosses the public internet.

**A real-life worked example: sizing the ERP path.** The nightly ERP batch group has 171 tables. Each SHIR node takes 8 concurrent jobs, so two healthy nodes give 16 slots, and the ERP master's ForEach `batchCount` of 6 uses six of them. With one node down for patching, 8 slots remain: still enough for the 6 copies, so the batch finishes late rather than failing. With both nodes in one patch group, there are 0 slots for as long as the restart takes, and every in-flight copy dies. Umesh's worst case: 6 ERP queries at once. All numbers are OmniRetail's settings from the throttling table below; the timings are illustrative.

> **Boundary check:** two SHIR nodes give high availability for *new* work, not for work in flight. A copy running on a node that dies fails and must be retried; it doesn't migrate. And the SHIR's throughput is bounded by its own CPU, memory and network link, so adding DIUs in the Copy settings does nothing for a SHIR copy.

**Edge cases and exceptions:**

- **Auto-update can restart the service.** The SHIR can update itself on a schedule you choose. Put that window outside the batch windows too, or you've rebuilt Monday's outage with a different cause.
- **Managed VNet IR cold starts.** Each activity can wait for compute unless a time-to-live keeps it warm. For a 212-table hourly batch that's fine; for a 30-second Lookup it can dominate the run time.
- **Private endpoint approval is a human step** on the target resource. A new Azure SQL server in the control table can't be reached until its owner approves the managed private endpoint, so add "endpoint approved" to the onboarding checklist.

> 🔗 **Deep dive:** the network side, private endpoints and the DNS that makes them work, is in [Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint), and the on-premises path is in [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) in the Azure Infrastructure track.

**Identity.** The factory has a **managed identity**. Azure SQL, PostgreSQL (with Entra authentication), ADLS Gen2 and Key Vault all accept it, so the linked services in the framework carry no passwords. The on-premises ERP can't accept an Entra token, so its read-only login's password lives in **Key Vault**, and the linked service references the secret by name. The SHIR fetches it at run time through the factory.

> 🔗 **Deep dive:** why managed identity beats connection strings, and how tokens reach the workload, is in [What a managed identity really is](#sec-managed-identity/h-what-a-managed-identity-really-is) in the Security and Identity track.

### Triggers: schedule, tumbling window and storage event

**In plain English:** a trigger is what starts a pipeline. A schedule trigger is a clock. A tumbling window trigger is a clock with a memory: it remembers every time slot and whether that slot's work succeeded. A storage event trigger is a doorbell that rings when a file arrives.

**The everyday analogy:** a deli counter. The schedule trigger is the shop opening at 08:00 whatever happens. The tumbling window trigger is the ticket machine: every ticket gets served exactly once, in order if you like, and a missed ticket can be called again. The storage event trigger is the bell on the door. Where the analogy breaks: the deli's ticket machine doesn't print tickets for last Tuesday. A tumbling window trigger with a past start time does, and calls them all.

A trigger decides **when** a pipeline runs and **what it's told** about why. There are three types worth knowing well.

**Schedule trigger.** A wall-clock recurrence: "every day at 05:00 UTC", "every 15 minutes". It's fire-and-forget. It doesn't remember missed runs, doesn't backfill, and two runs can overlap if one is slow. Good for jobs that always process "now" or "everything new since the watermark".

**Tumbling window trigger.** A series of fixed-size, non-overlapping, contiguous windows from a start time. Each window is a run with `windowStartTime` and `windowEndTime` passed in. It has state: the trigger knows which windows have succeeded, failed or are waiting. That gives you:

- **Backfill.** A start time in the past creates runs for every past window. This is the feature that hurt the loyalty database.
- **Retries per window.** `retryPolicy` with a count and an interval, applied to the window's run.
- **Concurrency.** `maxConcurrency` caps how many windows run at once (documented range 1 to 50; check the current docs).
- **Dependencies.** A window can wait for windows of another tumbling window trigger, with an offset and size, or for the previous window of **itself** (a self-dependency), which forces windows to complete in order.
- **Delay.** Wait a fixed time after the window closes before starting, to let late data land.
- **Rerun.** You can rerun a single failed window from the monitor, and only that window.

```mermaid
stateDiagram-v2
  [*] --> Waiting: window created from start time
  Waiting --> WaitingOnDependency: window closed plus delay
  WaitingOnDependency --> Queued: dependencies satisfied
  Queued --> Running: below maxConcurrency
  Running --> Succeeded: pipeline run succeeded
  Running --> Retrying: pipeline run failed
  Retrying --> Running: retry interval elapsed
  Retrying --> Failed: retry count exhausted
  Failed --> Running: manual rerun of this window
  Succeeded --> [*]
```

*Each window is a small state machine. A start time six months back puts thousands of windows into Queued at once, and only maxConcurrency stands between them and your database.*

> **Mini-challenge:** `tr_tw_hourly_core` uses a self-dependency. On Saturday the 03:00 window fails because a source server is down for planned maintenance, and the on-call engineer is told only on Monday morning. How many windows are waiting, and what's the right fix: rerun all of them, or something smaller?
>
> <details><summary>Answer</summary>
>
> From 04:00 Saturday to about 08:00 Monday is roughly 52 hourly windows, all waiting on the failed 03:00 window. Rerun **only** the 03:00 window from the monitor. When it succeeds, the dependency is satisfied and the queued windows run in order, at the trigger's `maxConcurrency`. Rerunning everything by hand would bypass that throttle.
>
> </details>

**Storage event trigger.** Fires when a blob is created (or deleted) in a storage account, filtered by path prefix and suffix. It uses Azure Event Grid, so the subscription needs the Event Grid resource provider registered, and the trigger passes `folderPath` and `fileName` to the pipeline. It's right for files that arrive at unpredictable times, like the SaaS partner feeds OmniRetail gets as CSV drops. Two cautions: events can arrive more than once, so the pipeline must be idempotent; and a partner that writes a file in several appends can trigger on a partial file, so agree on a "write to a temp name, then rename" convention or a `_SUCCESS` marker file.

> **Try this yourself:** In a dev factory, create a tumbling window trigger on a pipeline that only runs a Wait activity, with hourly windows, a start time 48 hours in the past and `maxConcurrency` 2. Start it and watch the monitor queue 48 windows and run them two at a time. Fail one window on purpose (make the Wait follow a Fail activity for one window), then rerun just that window from the monitor.

| Need | Trigger | Why |
|---|---|---|
| "Run at 05:00 every day, process whatever is new" | Schedule | Simple; watermark handles "new" |
| "Process each hour exactly once, in order, and let me rerun one hour" | Tumbling window with self-dependency | Window state, retries and targeted reruns |
| "Hourly sales cube waits for hourly orders and hourly inventory" | Tumbling window with dependencies on two other tumbling windows | Dependencies are first-class |
| "A partner drops a file whenever they like" | Storage event | Event-driven, no polling |
| "Reload six months" | Tumbling window **on a separate backfill path**, throttled | Planned operation, not a side effect |

**A real-life worked example: the 05:00 window.** `tr_tw_hourly_core` has hourly windows, a 15-minute delay and a self-dependency (illustrative settings). The window 05:00–06:00 closes at 06:00. At 06:15 the delay ends, and the trigger checks that the 04:00–05:00 window succeeded. It did, so the run starts with `windowStart = 05:00` and `windowEnd = 06:00`, and the child pipelines write into `ingest_window_end=…T06-00` folders. If the 04:00 window had failed, the 05:00 window would sit in WaitingOnDependency, and so would every window after it, until someone reruns 04:00.

> **Boundary check:** a tumbling window guarantees that each *window* runs once to success; it doesn't guarantee each *row* lands in the right window. Rows committed late, or with a modified-at time inside an already-processed window, are only caught because the watermark (not the window) bounds the query. Windows organise work; watermarks protect data.

**Edge cases and exceptions:**

- **Self-dependency turns one failure into a queue.** With self-dependency on, a single failed window blocks every later window. That's correct for ordered loads, and a nasty surprise at 03:00 if nobody is alerted. Alert on windows waiting longer than an hour, not only on failures.
- **Clock changes.** Schedule triggers can follow a time zone with daylight saving, so a "02:00 daily" run can happen twice, or not at all, on the changeover nights in some zones; check the docs for how your zone is handled. Tumbling windows are fixed-size intervals, so OmniRetail keeps them in UTC and converts for humans.
- **Some tumbling window properties are fixed once published.** The docs list properties, such as the frequency and interval, that can't be edited after publishing (check the current list), so a change can mean a new trigger with a new start time. Treat the trigger as versioned infrastructure, not a setting to tweak in the portal.

### The backfill storm, in numbers

**In plain English:** a backfill is reloading the past. The danger isn't the amount of work; it's doing all of it at once. Throttling means deciding, before you press start, how much load the source can take, and setting every layer so it can't exceed that.

**The everyday analogy:** a dam. Opening every sluice at once floods the village; opening four lets the same water through over a night and nobody notices. Where the analogy breaks: a dam has one set of gates. ADF has five, at the trigger, pipeline, loop, copy and runtime, and the flow through them multiplies rather than adds.

Here is what Tuesday looked like from the database's point of view, and what the same backfill looks like when it's throttled. The numbers are illustrative.

```mermaid
gantt
  title Loyalty backfill, storm vs throttled, illustrative
  dateFormat HH:mm
  axisFormat %H:%M
  section Storm on Tuesday
  64 triggers start up to 50 windows each :crit, s1, 10:05, 15m
  PostgreSQL connections exhausted :crit, s2, 10:20, 32m
  Triggers disabled :milestone, s3, 10:52, 0m
  section Throttled overnight run
  Backfill trigger, maxConcurrency 4 :t1, 20:00, 240m
  Child copies capped by ForEach batchCount 8 :t2, 20:00, 240m
  Nightly core loads keep priority :t3, 02:00, 60m
  Backfill pauses during core loads :milestone, t4, 02:00, 0m
  Backfill resumes and completes :t5, 03:00, 150m
```

*A throttled backfill takes longer on the clock and far less out of the source. The source database's headroom, not ADF's maximums, sets the speed.*

> **Mini-challenge:** Umesh says the loyalty replica can take 40 concurrent queries. Vrushali wants to speed the backfill up by raising the backfill trigger's `maxConcurrency` from 4 to 8, with ForEach `batchCount` 8 and two-way partitioned reads. Approve or reject?
>
> <details><summary>Answer</summary>
>
> Reject as proposed: 8 windows × 8 tables × 2 partitions = 128 concurrent queries, more than three times Umesh's limit. Options that fit under 40: `maxConcurrency` 4 with `batchCount` 5 and no partitioning (20), or `maxConcurrency` 2 with `batchCount` 8 and two-way reads (32). Better still, use daily windows: 24 times fewer runs, no extra load.
>
> </details>

Throttling works at **every layer**, because concurrency multiplies:

| Layer | Setting | OmniRetail value |
|---|---|---|
| Trigger | `maxConcurrency` on the tumbling window trigger | 1 to 2 for regular hourly triggers; 4 on the backfill trigger |
| Pipeline | Pipeline-level `concurrency` (extra runs queue) | 2 on `pl_ingest_master` |
| Loop | ForEach `batchCount` | 20 for Azure SQL, 8 for PostgreSQL, 6 for the ERP |
| Copy | DIUs and parallel copies; partitioned reads | Capped per source in the control table |
| Runtime | SHIR concurrent jobs per node | 8 per node |
| Source | Readable secondary, connection limits, resource governance | Loyalty reads go to a read replica |

Multiply the right-hand column and you get the true worst case: 4 windows × 8 tables × parallel reads per table. If that number is bigger than what Umesh says the source can take, change one of the factors before the backfill starts.

**A real-life worked example: Tuesday's arithmetic, checked.** 180 days × 24 hours = 4,320 windows per trigger, which is the "about 4,300" in the story. 64 triggers × 4,320 windows is 276,480 runs owed, the "276,000 runs" in the review. 64 triggers × `maxConcurrency` 50 = 3,200 runs allowed at once, each opening at least one connection. The throttled design has **one** backfill trigger for the whole loyalty batch group, not 64, so the worst case is 4 windows × 8 tables = 32 concurrent copies, or 64 if each copy splits its read in two. Umesh's read replica can take that comfortably (his estimate), so the backfill runs. A 100-fold cut in peak connections, for a few more hours on the clock.

> **Boundary check:** throttling caps the *rate*, not the *total*. 276,000 hourly windows is still 276,000 pipeline runs' worth of activity runs, whatever the concurrency. Where you can, backfill in bigger windows (daily, or one window per month) on the backfill trigger, which cuts the number of runs by 24 or more without touching the source any harder.

**Edge cases and exceptions:**

- **The smallest cap wins, and it can surprise you.** If the backfill trigger calls a master whose pipeline-level `concurrency` is 2, the trigger's `maxConcurrency` of 4 is irrelevant: two windows run and two queue. Work out the effective number from every layer, not the one you just changed.
- **Queued runs still count against limits.** Thousands of queued pipeline runs can hit per-factory limits and delay unrelated pipelines. Bound the backfill with an `endTime` so it can't queue the whole of history.

## Boundaries, trade-offs and anti-patterns

### When to use it

**In plain English:** ADF is at its best as a reliable mover of many similar tables from many places, especially places behind firewalls. It's at its worst when asked to be a transformation engine or a real-time system.

**The everyday analogy:** a fleet of removal vans. Superb for moving 500 households on a schedule, including from flats with awkward back entrances. Useless as a kitchen, and slow as an ambulance. Where the analogy breaks: removal firms charge by the job. ADF charges by activity runs and data movement, so a framework that does many small things per table costs more per table than you'd guess from the size of the data.

ADF, and the metadata-driven pattern on top of it, earns its place when:

- **You move data from many structured sources into a lake or warehouse.** Hundreds of tables with the same shape of load (full or incremental, Parquet into bronze) are what a control table was made for.
- **Sources sit behind firewalls or private endpoints,** where the Self-Hosted and Managed VNet runtimes solve connectivity without inbound firewall rules.
- **You need a broad no-code connector catalogue**: SaaS APIs, SFTP, Oracle, SAP, other clouds.
- **The team is Azure-first and wants a managed service** with monitoring, retries, alerts and RBAC built in, and Git and ARM deployment for free.

**A real-life worked example: three requests in one week.** In month 2, three requests land on your desk. (1) Load the 171 ERP tables nightly from behind the distribution centre's firewall: every bullet above applies, so it's ADF with the SHIR. (2) Show in-store stock to the website within 30 seconds of a sale: that's streaming, the first bullet below, so it goes to CDC and Structured Streaming in [Chapter 5](#de-delta-streaming). (3) Pull a new marketing SaaS feed into OneLake for analysts, with no private network: Fabric Copy job, because it's new work with nothing holding it back.

### When NOT to use it

- **Heavy transformation.** Big joins, SCD2 merges and deduplication belong in Spark or SQL. Use ADF to call them, not to be them.
- **Sub-minute or streaming latency.** ADF is a batch orchestrator. For seconds-level freshness use CDC into Event Hubs and Structured Streaming or Fabric Eventstreams ([Chapter 5](#de-delta-streaming)).
- **Greenfield work on Fabric.** Microsoft recommends Fabric Data Factory for new work. If OneLake is your lake and Fabric is your platform, start there (see the showdown below).
- **Code-first, heavily tested DAGs.** A Python-first team wanting local development and asset lineage will be happier with Airflow 3 or Dagster.
- **Pure Databricks pipelines.** If every step is a notebook, a SQL task or a Lakeflow pipeline, Lakeflow Jobs orchestrates them natively with table-update and file-arrival triggers, and adding ADF only adds a hop.

> **Boundary check:** "don't use ADF for heavy transformation" doesn't mean ADF can't *trigger* heavy transformation. Calling a Databricks job from ADF is fine when the job is one step in a wider flow that ADF already owns. The anti-pattern is the reverse: rewriting a Spark job's logic as ADF activities.

**Edge cases and exceptions:**

- **Near-real-time by stealth.** A schedule trigger every 5 minutes looks like streaming until each run takes 6 minutes. Runs overlap, watermarks race, and costs climb. If the freshness target is under about 15 minutes (an illustrative threshold), design for streaming.
- **Simple renames and casts are fine in Copy.** The line is crossed at joins, aggregates and deduplication.

### Hard boundaries and costs

Numbers here are documented limits at the time of writing. Check the current docs before you design to them.

| Boundary | What it means for design |
|---|---|
| Lookup output is capped (rows and size) | Keep the control table query to one batch group, or page it |
| ForEach `batchCount` default 20, maximum 50, literal only | Concurrency per source needs separate loops or child pipelines |
| Per-factory resource limits (pipelines, concurrent runs, activities per pipeline) | One factory for 500 copy-paste pipelines is close to awkward; one framework isn't |
| Tumbling window `maxConcurrency` 1 to 50 | Backfills must be throttled deliberately |
| Activity run billing | Every Lookup, Set Variable and Until iteration is an activity run; tight polling loops cost money |
| Managed VNet IR warm-up | Activities can wait minutes for compute unless a time-to-live keeps it warm, which you pay for |
| SHIR is your server | Patching, HA, sizing and certificates are your job |

**Cost shape (no prices).** ADF bills for activity runs, data movement (DIU-hours, or a smaller charge on the SHIR), Mapping Data Flow cluster time and inactive pipelines. The framework means fewer pipelines but more activity runs per table, so Swati Mhatre, the FinOps analyst, tracks cost per table loaded. The wider FinOps discipline is in [Chapter 8](#de-quality-governance) and in the Enterprise Architecture track's [FinOps chapter](#ea-finops).

> **Mini-challenge:** Swati notices an Until loop in one SaaS child pipeline that polls an export API with a 1-second Wait and a 2-hour timeout. The export usually takes 40 minutes. Roughly how many activity runs does one export cost, and what would you change?
>
> <details><summary>Answer</summary>
>
> Each iteration runs at least the Web call and the Wait, so about 2 activity runs per second for 2,400 seconds: around 4,800 activity runs for one export, every night, per feed. Change the Wait to 60 seconds (about 80 runs), or better, have the SaaS platform call back a webhook when the export is ready, if it supports one.
>
> </details>

### Anti-patterns OmniRetail retired

| Anti-pattern | Why it hurts | Replacement |
|---|---|---|
| One pipeline per table | 500 places to fix every bug | One child pipeline, one control table |
| "Log on failure" as the leaf | Failures report success; alerts never fire | Log, then a Fail activity |
| Watermark updated before the copy | A failed copy skips data forever | Update only on the Copy's success path, in the same transaction as the run log |
| Passwords in linked services | Secrets in ARM templates and the UI | Managed identity; Key Vault for the ERP login |
| SHIR nodes in one patch group | Windows Update becomes an outage | Two nodes, patched on different nights |

> **Mini-challenge:** Spot the anti-pattern. A new pipeline, `pl_ingest_promo_codes`, calls `etl.advance_watermark` on the **Completed** condition after the Copy, "so the watermark always stays current". What goes wrong, and when?
>
> <details><summary>Answer</summary>
>
> Completed fires after a failure too. The first time the Copy fails, the watermark moves past rows that never landed, and the next run starts after them: those promo-code rows are skipped forever, silently. It's the "watermark updated before the copy" anti-pattern wearing a different dependency arrow. The watermark step must hang off **Succeeded** only.
>
> </details>

> **Interview tip:** when asked "how would you load 500 tables with ADF?", the weak answer is "a pipeline per table, generated by a script". The strong answer starts with the control table's columns, explains where the watermark is stored and when it moves, names the concurrency limits at each layer, and ends with how a failed table reaches a human.

## Tool and architecture showdown

### ADF's status in 2026, and the Fabric path

**In plain English:** ADF isn't going away, but it's no longer where Microsoft wants new work to start. Fabric Data Factory is the successor, built into Fabric. The question for an existing estate is not "when must we leave?" but "what would make leaving cheap, and what still blocks it?"

**The everyday analogy:** a car model that's still made, serviced and sold, while the showroom puts the new model at the front door. Nobody forces you to trade in. But the new features go on the new model first, and one day the dealer stops stocking your parts.

ADF is a current, documented and supported Azure service. There is no retirement notice for ADF itself. What changed is Microsoft's recommendation: the ADF introduction page now describes **Fabric Data Factory as the next generation of Azure Data Factory**, says new users should start with Fabric, and says existing workloads can upgrade.

Fabric Data Factory isn't ADF in a new skin. It's a set of items inside a Fabric workspace, on Fabric capacity:

- **Pipelines**, close to ADF's, with **no publish step and no datasets**.
- **Dataflow Gen2**, Power Query-based, with Git support for every new item since April 2026.
- **Copy job**: full, watermark-incremental and CDC modes, with append, overwrite, merge and SCD Type 2 writes (CDC and SCD Type 2 GA since September 2026).
- **Apache Airflow job**, **dbt job** (GA since September 2026) and **mirroring** into OneLake.

How ADF concepts map across, from Microsoft's comparison page:

| ADF concept | In Fabric Data Factory | Notes |
|---|---|---|
| Linked service | Connection | Defined once, shared |
| Dataset | Not needed | Source and sink are configured on the activity |
| Publish | Not needed | Items save directly; Git and deployment pipelines handle promotion |
| Global parameters | Variable libraries | Per-stage values |
| Azure IR, auto-resolve IR | Not needed | Fabric runs it |
| Self-Hosted IR | On-premises data gateway | Windows only, no containers, up to 10 nodes |
| Managed VNet IR | Virtual network (VNet) data gateway, deployed in your VNet | Managed VNets and private endpoints in Fabric Data Factory are listed as "to be determined" |
| Mapping Data Flows | Dataflow Gen2 with "MDF transforms" (run on Spark, GA) | An upgrade tool converts eligible pipelines when you start it; check the upgrade guide |
| ADF Change Data Capture items | Copy job | CDC mode |
| Azure Synapse Link | Mirroring | |
| SSIS | No equivalent yet | "To be determined" |
| Activities | About 90% available | Check the comparison page for your list |

The **migration tools**, as documented:

1. **Mount an existing ADF in Fabric.** You can bring a factory into a Fabric workspace and see and run its pipelines from there, before converting anything.
2. **An assessment tool (preview)** that reports which pipelines and activities convert cleanly and which need work.
3. **A PowerShell migration module** that converts ADF pipelines into Fabric pipelines (shape only — check the current docs for the module name and commands).
4. **The migration assistant for ADF and Synapse**, public preview since FabCon in March 2026, covering pipelines, Spark pools and notebooks; "guided modernisation from ADF and Synapse" was announced in September 2026.
5. **Automatic upgrade of Mapping Data Flows** to Dataflow Gen2 MDF transforms for eligible pipelines.

```mermaid
flowchart LR
  A["Existing ADF factory"] --> B["Mount in a Fabric workspace<br/>run as is"]
  B --> C["Assessment tool, preview<br/>what converts cleanly"]
  C --> D{"Blockers found?"}
  D -->|"SSIS, managed private<br/>endpoints, gaps"| E["Stay on ADF for these<br/>review each quarter"]
  D -->|"none"| F["Convert with the migration<br/>assistant or PowerShell module"]
  F --> G["Connections, variable libraries,<br/>gateway replaces SHIR"]
  G --> H["Fabric Data Factory pipelines<br/>in Git with deployment pipelines"]
  E --> H
```

*Migration is a staircase, not a jump: mount, assess, convert what's clean, and keep a dated list of what holds you back.*

**OmniRetail's decision.** OmniRetail uses Fabric for Power BI and analyst work, but the ingestion framework needs managed private endpoints to Azure SQL and PostgreSQL, still "to be determined" in Fabric Data Factory. So:

- **Now:** rebuild ingestion as a metadata-driven framework **in ADF**, deliberately written so the control table, not the pipelines, holds the logic. That makes the later move a conversion of three pipelines, not 500.
- **Each quarter:** re-run the assessment tool and re-check the comparison page for network parity.
- **New SaaS and file feeds** with no private-network requirement go straight to **Fabric Copy jobs**.

> **Boundary check:** the comparison page's "about 90% of activities available" is a count, not a guarantee for *your* estate. The 10% you use most may be in the gap. Run the assessment tool on your factory before quoting any migration percentage to a steering group.

**Edge cases and exceptions:**

- **Mounting isn't migrating.** A mounted factory runs as ADF, billed as ADF, with ADF's features. It's a viewing window and a staging point, not a conversion.
- **Global parameters and ARM parameter files don't translate one-to-one.** They become variable libraries, which have their own per-stage model. Plan the parameter mapping as its own work item.

### The Airflow situation in late 2026

**In plain English:** Airflow 2 has stopped getting fixes, and the two Microsoft-managed ways to run Airflow on Azure are either closed to new users or still on Airflow 2. Anyone with Airflow 2 DAGs has to choose: move to Airflow 3, run on an end-of-life line, or move the work elsewhere.

Airflow is the most widely used open-source orchestrator, and in 2026 its versions matter more than usual.

- **Airflow 3.0** shipped on 22 April 2025, and the latest is **3.4.0** (6 November 2026). Airflow 3 brought **Assets** and event-driven scheduling, **DAG versioning**, the Task SDK (tasks no longer touch the metadata database), and **backfills run by the scheduler**. SLAs became Deadline Alerts, and `catchup_by_default` is now False.
- **Airflow 2 is end of life**: limited maintenance from 22 October 2025, EOL on 22 April 2026, last release 2.11.2.
- **ADF's Workflow Orchestration Manager** takes no new instances since 1 January 2026; Microsoft recommended moving to Fabric's Apache Airflow job by 31 December 2025.
- **Fabric's Apache Airflow job** lists only **Airflow 2.10.5** on its concepts page (June 2026), and it doesn't support private networks. Whether it supports Airflow 3 yet isn't confirmed in the sources for this chapter; check the current docs before you plan a move.

So the honest options for OmniRetail's 14 DAGs were: move to Fabric and stay on an end-of-life Airflow line for now; run Airflow 3 yourself (on AKS, or through a third-party managed service) and own the upgrade work; or stop using Airflow for these jobs. Nine of the 14 DAGs only ran Databricks notebooks in sequence; five pulled SaaS APIs. You'll see the choice below.

> **Boundary check:** migrating Airflow 2 DAGs to Airflow 3 isn't a version bump. Tasks no longer touch the metadata database directly, SLAs became Deadline Alerts, and `catchup_by_default` flipped to False, so a DAG that relied on catch-up silently stops backfilling. Review every DAG.

**Edge cases and exceptions:**

- **"It still runs" isn't a plan.** An end-of-life Airflow 2 environment can keep running for months. The risk is the day a security fix or a provider package needs a newer core, and there isn't one.
- **Provider packages move independently.** Pin their versions and test upgrades in a copy of the environment.

### Choosing an orchestrator

| | ADF | Fabric Data Factory | Lakeflow Jobs (formerly Databricks Jobs) | Airflow 3 | Dagster |
|---|---|---|---|---|---|
| **Status in late 2026** | Supported; not the recommended start for new work | Microsoft's recommended path for new work | Current; part of Databricks' Lakeflow | 3.4.0; Airflow 2 EOL | 1.13.x; Dagster+ hosted option |
| **Where it runs** | Azure PaaS plus your SHIRs | Fabric capacity plus gateways | Databricks workspace | Self-hosted or a managed service | Self-hosted, Dagster+ Hybrid or Serverless |
| **Authoring** | Visual designer, JSON in Git | Visual designer, items in Git | UI, YAML bundles, API | Python (and, from 3.4, Dags imported from TypeScript, Go, Java or YAML) | Python assets, YAML components |
| **Mental model** | Pipelines of activities | Pipelines, Copy jobs, dataflows | Jobs of tasks over Databricks assets | Dags of tasks, plus Assets | Software-defined assets and their lineage |
| **Triggers** | Schedule, tumbling window, storage and custom events | Schedules and events (check the current docs) | Scheduled, table update, file arrival, continuous, manual (GA); job completion and model update (Beta) | Cron, asset-driven, event-driven watchers | Schedules, sensors, asset-driven automation |
| **Backfill** | Tumbling windows; rerun per window | Check the current docs | Repair and rerun; parameters | Scheduler-run backfills from UI or API | Partitioned assets with backfills |
| **On-premises and private sources** | Strong: SHIR, Managed VNet | Gateway; managed private endpoints TBD | Via Lakeflow Connect, networking you configure | Anything your workers can reach | Anything your code can reach |
| **Connector breadth** | Very wide, no code | Wide, no code | Lakeflow Connect managed connectors | Provider packages, code | Integrations, code |
| **Testing and local dev** | Weak | Weak | Medium (bundles, notebooks) | Good | Very good |
| **Lineage** | Push to external catalogues | OneLake catalog | Unity Catalog lineage, automatic | OpenLineage provider | Native asset lineage |
| **Ops burden** | Low, plus SHIR | Low, plus gateway | Low | High self-hosted, medium managed | Medium; low on Dagster+ |
| **Best fit** | Azure ingestion at scale, hybrid sources, existing estates | Fabric-centric platforms, new work on OneLake | Everything that runs on Databricks | Cross-platform, code-first teams with many systems | Asset-centric, test-heavy data teams |

```mermaid
quadrantChart
  title Orchestrators by ops burden and code-first flexibility
  x-axis Low ops burden --> High ops burden
  y-axis Low-code --> Code-first
  quadrant-1 Powerful, you run it
  quadrant-2 Code-first, managed
  quadrant-3 Managed, low-code
  quadrant-4 Low-code, still work to run
  ADF: [0.30, 0.25]
  Fabric Data Factory: [0.20, 0.20]
  Lakeflow Jobs: [0.25, 0.55]
  Airflow 3 self-hosted: [0.85, 0.85]
  Airflow 3 managed service: [0.55, 0.80]
  Dagster plus: [0.35, 0.85]
  Dagster self-hosted: [0.75, 0.88]
```

*There's no free lunch at the top right. Code-first power costs either operations work or a vendor bill.*

A decision path that fits most Azure data teams:

```mermaid
flowchart TB
  S["New orchestration need"] --> Q1{"Do all steps run<br/>on Databricks?"}
  Q1 -->|"yes"| LJ["Lakeflow Jobs"]
  Q1 -->|"no"| Q2{"Is the platform<br/>Fabric and OneLake?"}
  Q2 -->|"yes"| Q3{"Need managed private<br/>endpoints or SSIS?"}
  Q3 -->|"no"| FDF["Fabric Data Factory"]
  Q3 -->|"yes"| ADF1["ADF for those flows,<br/>reviewed quarterly"]
  Q2 -->|"no"| Q4{"Many systems, code-first team,<br/>needs tested DAGs?"}
  Q4 -->|"yes, task-centric"| AF["Airflow 3"]
  Q4 -->|"yes, asset-centric"| DG["Dagster"]
  Q4 -->|"no, Azure ingestion"| ADF2["ADF, metadata-driven"]
```

*Start from where the work runs and who writes it, not from which tool you used last.*

**In plain English:** there is no best orchestrator, only the best fit for a layer. Ask where the work runs, who writes the pipelines, how private the sources are and who will be on call for the tool itself.

**A real-life worked example: the 14 DAGs through the decision path.** The nine notebook DAGs: "Do all steps run on Databricks?" Yes, so Lakeflow Jobs. The five SaaS pulls: not Databricks; the platform isn't Fabric-only for ingestion; not a code-first team with many systems; "Azure ingestion", so ADF child pipelines driven by the control table. Fourteen DAGs, two answers, zero Airflow.

> **Boundary check:** the decision path is a starting point for Azure-centred teams. A company running many clouds, many non-Microsoft systems and a strong Python testing culture may land on Airflow 3 or Dagster for everything, and be right. Write down *why* you chose.

**Edge cases and exceptions:**

- **Two orchestrators, one dependency.** When ADF lands a file and Lakeflow Jobs transforms it, neither tool sees the whole chain. Put the end-to-end freshness check (step 8's SLA query, extended to silver and gold) outside both tools.
- **Event triggers can fire twice** for one change, so every downstream job must be idempotent, as [Chapter 1](#de-elt-medallion) requires.

**What OmniRetail chose:**

- **Ingestion** of the 500 tables: ADF, metadata-driven, on Managed VNet and Self-Hosted IRs. Fabric Copy jobs for new SaaS feeds.
- **Transformation** (bronze to silver to gold): **Lakeflow Jobs** in Databricks, triggered by **file arrival** on the bronze landing folders or **table update** on bronze tables, so ADF and Databricks are coupled by data, not by a direct call ([Chapter 4](#de-spark-internals) and [Chapter 5](#de-delta-streaming)).
- **The 14 Airflow DAGs:** the nine notebook DAGs became Lakeflow Jobs; the five SaaS pulls became ADF child pipelines driven by the same control table. The Managed Airflow environment was decommissioned before it could fail. No Airflow 2 left anywhere.
- **Revisit** Airflow 3 or Dagster if the number of non-Azure systems grows, or if the team's Python testing culture outgrows what ADF and Jobs offer.

> **Watch out!** "Let's put everything in one orchestrator" sounds tidy and usually isn't. One orchestrator **per layer** with **data-based hand-offs** (a file lands, a table updates) beats one orchestrator that has to reach into every system with credentials and polling loops.

> **Mini-challenge:** Abhay's chatbot team needs a nightly job that reads the gold product table in Databricks, calls an embedding API, and writes to a vector index. Every step is a Databricks notebook. A colleague suggests adding it to ADF "so everything is in one monitor". Which orchestrator, and what single risk do you check?
>
> <details><summary>Answer</summary>
>
> Lakeflow Jobs: every step runs on Databricks, so ADF only adds a hop and a second place to look when it fails. Trigger it on a table update of the gold product table. The risk to check is the one in this section's edge cases: a table-update trigger can fire more than once, so the embedding step must be idempotent (content hashing, as [Chapter 7](#de-vector-pipelines) builds) or a duplicate fire re-embeds and re-bills everything.
>
> </details>

## Production code and pipeline blueprints

This is the framework OmniRetail runs from month 2. It has three pipelines (`pl_ingest_master`, `pl_ingest_table` and a small `pl_alert`), three control tables in Azure SQL, four linked services, three datasets, and a handful of triggers. It loads the 500 tables, and adding table 501 is an `INSERT`.

Property names and API shapes below follow the documented ADF JSON. Where a property is newer or easy to get wrong, it's marked **shape only — check the current docs**.

```mermaid
sequenceDiagram
  participant T as Tumbling window trigger
  participant M as pl_ingest_master
  participant C as etl.ingestion_control
  participant P as pl_ingest_table
  participant S as Source database
  participant L as ADLS bronze
  participant W as etl.watermarks and etl.run_log
  T->>M: start with batchGroup, windowStart, windowEnd
  M->>C: Lookup enabled tables for this batch group
  C-->>M: array of table rows, ordered by priority
  loop ForEach table, batchCount 20
    M->>P: Execute Pipeline with the table row
    P->>W: etl.start_load returns the old watermark
    P->>S: Lookup new high watermark, bounded
    P->>S: Copy rows where old less than col and col at most new
    S-->>L: Parquet into the window folder
    alt copy succeeded
      P->>W: etl.advance_watermark sets watermark and run log in one transaction
    else copy failed
      P->>W: etl.fail_load writes the error
      P-->>M: Fail activity re-raises
    end
  end
  M->>W: summarise the batch
  M-->>T: Succeeded, or Failed if any table failed
```

*One trigger, one master, one child. Every table follows the same path, and every path ends in the run log.*

### 1. The control tables (T-SQL, Azure SQL)

The control database is a small Azure SQL database, `sqldb-omni-etl`, owned by the data platform team. Only the deployment pipeline and the platform team's Entra group can write to it. [Chapter 1](#de-elt-medallion) created `etl.watermarks` and `etl.run_log` for a single source, and [Chapter 2](#de-oltp-ingestion) sketched `etl.ingestion_control` with its `load_pattern` column. Here are the full definitions the framework runs on.

```mermaid
erDiagram
  ingestion_control ||--o| watermarks : "bookmark for"
  ingestion_control ||--o{ run_log : "runs of"
  ingestion_control {
    int source_table_id PK
    varchar source_name UK
    varchar source_system
    varchar source_object
    nvarchar column_list
    varchar load_pattern
    varchar key_columns
    varchar watermark_column
    varchar target_table
    varchar integration_runtime
    varchar batch_group
    bit enabled
    varchar owner
  }
  watermarks {
    varchar source_name PK
    varchar watermark_column
    nvarchar last_value
    varchar last_run_id
    datetime2 last_window_end
  }
  run_log {
    varchar run_id PK
    varchar logical_key
    varchar status
    bigint rows_written
    bigint delta_version
    varchar source_name FK
    varchar master_run_id
    nvarchar error_message
  }
```

*Three tables: what to load, how far you've loaded, and what happened each time.*

```sql
CREATE SCHEMA etl AUTHORIZATION dbo;
GO

CREATE TABLE etl.ingestion_control
(
    source_table_id      int IDENTITY(1,1) NOT NULL CONSTRAINT pk_ingestion_control PRIMARY KEY,
    source_name          varchar(200)   NOT NULL CONSTRAINT uq_ic_source_name UNIQUE, -- 'orders.dbo.OrderLines'
    source_system        varchar(50)    NOT NULL,    -- 'orders', 'inventory', 'erp', 'loyalty', 'partner-x'
    source_type          varchar(30)    NOT NULL,    -- 'AzureSql', 'SqlServerOnPrem', 'PostgreSql'
    server_name          varchar(255)   NOT NULL,
    database_name        varchar(128)   NOT NULL,
    source_object        varchar(257)   NOT NULL,    -- 'dbo.OrderLines'
    column_list          nvarchar(max)  NOT NULL,    -- explicit columns, never '*'
    load_pattern         varchar(30)    NOT NULL,    -- see the check constraint
    key_columns          varchar(500)   NULL,        -- business key, used by the silver MERGE
    watermark_column     varchar(128)   NULL,
    target_container     varchar(63)    NOT NULL CONSTRAINT df_ic_container DEFAULT ('bronze'),
    target_path          varchar(500)   NOT NULL,    -- 'orders/dbo/OrderLines'
    target_table         varchar(300)   NOT NULL,    -- 'omni.bronze.orders_order_lines'
    integration_runtime  varchar(64)    NOT NULL,    -- 'ir-managed-vnet' or 'shir-dc-columbus'
    partition_option     varchar(30)    NOT NULL CONSTRAINT df_ic_partopt DEFAULT ('None'),
    partition_column     varchar(128)   NULL,
    batch_group          varchar(30)    NOT NULL,    -- 'hourly-core', 'nightly-erp', 'nightly-loyalty'
    priority             int            NOT NULL CONSTRAINT df_ic_priority DEFAULT (100),
    enabled              bit            NOT NULL CONSTRAINT df_ic_enabled DEFAULT (1),
    sla_minutes          int            NULL,        -- minutes after window end the data must land
    owner                varchar(320)   NOT NULL,    -- a person or team mailbox that someone reads
    downstream_consumers nvarchar(1000) NULL,        -- 'gold.fact_sales; executive dashboard'
    contract_version     varchar(20)    NULL,        -- links to the data contract (Chapter 8)
    created_utc          datetime2(3)   NOT NULL CONSTRAINT df_ic_created DEFAULT (sysutcdatetime()),
    updated_utc          datetime2(3)   NOT NULL CONSTRAINT df_ic_updated DEFAULT (sysutcdatetime()),
    CONSTRAINT ck_ic_pattern CHECK (load_pattern IN ('full', 'watermark', 'change_tracking', 'cdc', 'logical_replication')),
    CONSTRAINT ck_ic_wm CHECK (load_pattern <> 'watermark' OR watermark_column IS NOT NULL),
    CONSTRAINT ck_ic_keys CHECK (load_pattern = 'full' OR key_columns IS NOT NULL),
    CONSTRAINT ck_ic_source_type CHECK (source_type IN ('AzureSql', 'SqlServerOnPrem', 'PostgreSql')),
    CONSTRAINT ck_ic_ir CHECK (integration_runtime IN ('ir-managed-vnet', 'shir-dc-columbus')),
    CONSTRAINT ck_ic_column_list CHECK (column_list <> N'*' AND LEN(column_list) > 0),
    CONSTRAINT ck_ic_partopt CHECK (partition_option IN ('None', 'DynamicRange', 'PhysicalPartitionsOfTable'))
);
GO

CREATE INDEX ix_ingestion_control_batch
    ON etl.ingestion_control (batch_group, enabled, priority)
    INCLUDE (source_name, load_pattern);
GO

-- Chapter 1's table, with last_value widened to a string as in Chapter 2, so one column holds
-- an ISO 8601 timestamp, a Change Tracking version or a CDC LSN in hex.
CREATE TABLE etl.watermarks
(
    source_name      varchar(200)  NOT NULL CONSTRAINT pk_watermarks PRIMARY KEY
                     CONSTRAINT fk_wm_source REFERENCES etl.ingestion_control (source_name),
    watermark_column sysname       NOT NULL,
    last_value       nvarchar(64)  NOT NULL,
    last_run_id      varchar(64)   NOT NULL,
    last_window_end  datetime2(3)  NULL,       -- added by the framework: the forward-only guard
    updated_at       datetime2(3)  NOT NULL CONSTRAINT df_wm_updated DEFAULT (sysutcdatetime())
);
GO

-- Chapter 1's run ledger plus the columns the framework needs. On an existing database these
-- are ALTER TABLE ... ADD statements; they're shown as one definition for clarity.
CREATE TABLE etl.run_log
(
    run_id          varchar(64)    NOT NULL CONSTRAINT pk_run_log PRIMARY KEY,  -- the child pipeline's RunId
    logical_key     varchar(200)   NOT NULL,   -- 'orders.dbo.OrderLines|2026-03-02T05-00'
    status          varchar(20)    NOT NULL,   -- 'Running', 'Committed', 'Failed'
    rows_written    bigint         NULL,
    delta_version   bigint         NULL,       -- set later by the Databricks job that merges into silver
    started_at      datetime2(3)   NOT NULL CONSTRAINT df_rl_started DEFAULT (sysutcdatetime()),
    finished_at     datetime2(3)   NULL,
    source_name     varchar(200)   NULL CONSTRAINT fk_rl_source REFERENCES etl.ingestion_control (source_name),
    master_run_id   varchar(64)    NULL,
    window_end      datetime2(3)   NULL,
    old_value       nvarchar(64)   NULL,
    new_value       nvarchar(64)   NULL,
    rows_read       bigint         NULL,
    error_message   nvarchar(4000) NULL,
    CONSTRAINT ck_rl_status CHECK (status IN ('Running', 'Committed', 'Failed')),
    INDEX ix_run_log_logical (logical_key, status),
    INDEX ix_run_log_master (master_run_id, status)
);
GO
```

Notes on the design:

- `column_list` can't be `*`. That check constraint is the cheapest data contract you'll ever write: a new upstream column doesn't silently arrive, and a dropped one fails the copy loudly.
- `owner` is `NOT NULL`, and the alert in step 8 reads it. A table without an owner doesn't load.
- `load_pattern` uses Chapter 2's five values. ADF handles `full`, `watermark`, `change_tracking` and `cdc`; `logical_replication` rows (the loyalty tables) are streamed by Debezium into Event Hubs and are listed here only so the catalogue of sources is complete.
- `run_id` is the **child** pipeline's RunId, so each table load has its own ledger row, and `logical_key` identifies the *work* (source plus window) as Chapter 1 recommends.

### 2. Seeding the control table

The 500 rows were generated once from the source catalogues, then reviewed. For Azure SQL sources:

```sql
-- Run against each Azure SQL source; the output goes into a pull request, not straight into production.
SELECT
    'orders.' + s.name + '.' + t.name                AS source_name,
    'orders'                                         AS source_system,
    'AzureSql'                                       AS source_type,
    @@SERVERNAME + '.database.windows.net'           AS server_name,
    DB_NAME()                                        AS database_name,
    s.name + '.' + t.name                            AS source_object,
    STRING_AGG(CAST(QUOTENAME(c.name) AS nvarchar(max)), ', ')
        WITHIN GROUP (ORDER BY c.column_id)          AS column_list,
    CASE WHEN MAX(CASE WHEN c.name = 'ModifiedAt' THEN 1 END) = 1
         THEN 'watermark' ELSE 'full' END            AS load_pattern,
    CASE WHEN MAX(CASE WHEN c.name = 'ModifiedAt' THEN 1 END) = 1
         THEN 'ModifiedAt' END                       AS watermark_column,
    'orders/' + s.name + '/' + t.name                AS target_path,
    'omni.bronze.orders_' + LOWER(t.name)            AS target_table,
    'ir-managed-vnet'                                AS integration_runtime,
    'hourly-core'                                    AS batch_group
FROM sys.tables  AS t
JOIN sys.schemas AS s ON s.schema_id = t.schema_id
JOIN sys.columns AS c ON c.object_id = t.object_id
WHERE t.is_ms_shipped = 0
GROUP BY s.name, t.name;
```

In review, owners fill in `owner`, `key_columns`, `sla_minutes` and `downstream_consumers`, and the DBA confirms the load pattern. That review is where the 31 tables with no usable watermark column surfaced; they became `full` (small tables) or `change_tracking` and `cdc` ([Chapter 2](#de-oltp-ingestion)). The same pull request inserts each incremental source's starting row in `etl.watermarks`, so the framework never has to guess a floor for a first load.

### 3. Linked services with managed identity

One linked service per *kind* of system, parameterised by server and database. Shape only — the Azure SQL linked service has a newer version with `server`, `database` and `authenticationType` properties; check the current docs for the exact names.

```json
{
  "name": "ls_azuresql_generic",
  "properties": {
    "type": "AzureSqlDatabase",
    "parameters": {
      "serverName":   { "type": "String" },
      "databaseName": { "type": "String" }
    },
    "typeProperties": {
      "server": "@{linkedService().serverName}",
      "database": "@{linkedService().databaseName}",
      "encrypt": "mandatory",
      "trustServerCertificate": false,
      "authenticationType": "SystemAssignedManagedIdentity"
    },
    "connectVia": { "referenceName": "ir-managed-vnet", "type": "IntegrationRuntimeReference" }
  }
}
```

```json
{
  "name": "ls_adls_lake",
  "properties": {
    "type": "AzureBlobFS",
    "typeProperties": {
      "url": "https://stomnilakeprod.dfs.core.windows.net/"
    },
    "connectVia": { "referenceName": "ir-managed-vnet", "type": "IntegrationRuntimeReference" }
  }
}
```

With no credential properties, the ADLS Gen2 linked service authenticates as the factory's system-assigned managed identity, which holds **Storage Blob Data Contributor** on the `bronze` container only (see the Bicep in step 9).

The on-premises ERP can't take an Entra token, so its read-only login's password comes from Key Vault at run time:

```json
{
  "name": "ls_erp_sqlserver",
  "properties": {
    "type": "SqlServer",
    "parameters": {
      "databaseName": { "type": "String" }
    },
    "typeProperties": {
      "server": "erp-sql01.dc.omniretail.internal",
      "database": "@{linkedService().databaseName}",
      "authenticationType": "SQL",
      "userName": "svc_adf_erp_reader",
      "password": {
        "type": "AzureKeyVaultSecret",
        "store": { "referenceName": "ls_keyvault", "type": "LinkedServiceReference" },
        "secretName": "erp-sql-adf-reader"
      },
      "encrypt": "mandatory"
    },
    "connectVia": { "referenceName": "shir-dc-columbus", "type": "IntegrationRuntimeReference" }
  }
}
```

### 4. Parameterised datasets

Two source datasets (Azure SQL and SQL Server) and one sink dataset serve all 500 tables. The source table name is a parameter, but in practice the Copy activity uses a **query**, so the dataset only supplies the connection.

```json
{
  "name": "ds_azuresql_query",
  "properties": {
    "type": "AzureSqlTable",
    "linkedServiceName": {
      "referenceName": "ls_azuresql_generic",
      "type": "LinkedServiceReference",
      "parameters": {
        "serverName":   "@dataset().serverName",
        "databaseName": "@dataset().databaseName"
      }
    },
    "parameters": {
      "serverName":   { "type": "String" },
      "databaseName": { "type": "String" }
    },
    "typeProperties": {},
    "schema": []
  }
}
```

```json
{
  "name": "ds_lake_parquet",
  "properties": {
    "type": "Parquet",
    "linkedServiceName": { "referenceName": "ls_adls_lake", "type": "LinkedServiceReference" },
    "parameters": {
      "container":  { "type": "String" },
      "folderPath": { "type": "String" },
      "fileName":   { "type": "String" }
    },
    "typeProperties": {
      "location": {
        "type": "AzureBlobFSLocation",
        "fileSystem": "@dataset().container",
        "folderPath": "@dataset().folderPath",
        "fileName":   "@dataset().fileName"
      },
      "compressionCodec": "snappy"
    },
    "schema": []
  }
}
```

The bronze folder layout is fixed by the framework, so every table lands the same way:

```text
bronze/<target_path>/
  ingest_window_end=<yyyy-MM-ddTHH-mm>/
    part-<pipeline_run_id>.parquet
```

The window end in the path is what makes reruns **idempotent**: rerunning a window writes into the same folder, and the child pipeline deletes the folder's previous contents first (a Delete activity), so a retry replaces rather than duplicates. Downstream, Databricks reads each window folder once, as [Chapter 1](#de-elt-medallion) explains for the bronze layer.

> 🔗 **Deep dive:** why "safe to repeat" is the property that matters more than "exactly once" is covered in [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless) in the Messaging track.

### 5. The master pipeline

```json
{
  "name": "pl_ingest_master",
  "properties": {
    "parameters": {
      "batchGroup":  { "type": "String" },
      "windowStart": { "type": "String" },
      "windowEnd":   { "type": "String" }
    },
    "concurrency": 2,
    "activities": [
      {
        "name": "Lookup_ControlTable",
        "type": "Lookup",
        "policy": { "timeout": "0.00:05:00", "retry": 2, "retryIntervalInSeconds": 60 },
        "typeProperties": {
          "source": {
            "type": "AzureSqlSource",
            "sqlReaderStoredProcedureName": "etl.get_tables_for_batch",
            "storedProcedureParameters": {
              "batch_group": { "type": "String", "value": "@pipeline().parameters.batchGroup" }
            }
          },
          "dataset": {
            "referenceName": "ds_azuresql_query",
            "type": "DatasetReference",
            "parameters": { "serverName": "sql-omni-etl.database.windows.net", "databaseName": "sqldb-omni-etl" }
          },
          "firstRowOnly": false
        }
      },
      {
        "name": "ForEach_Table",
        "type": "ForEach",
        "dependsOn": [ { "activity": "Lookup_ControlTable", "dependencyConditions": [ "Succeeded" ] } ],
        "typeProperties": {
          "items": { "value": "@activity('Lookup_ControlTable').output.value", "type": "Expression" },
          "isSequential": false,
          "batchCount": 20,
          "activities": [
            {
              "name": "Execute_IngestTable",
              "type": "ExecutePipeline",
              "typeProperties": {
                "pipeline": { "referenceName": "pl_ingest_table", "type": "PipelineReference" },
                "waitOnCompletion": true,
                "parameters": {
                  "tableRow":     "@item()",
                  "windowStart":  "@pipeline().parameters.windowStart",
                  "windowEnd":    "@pipeline().parameters.windowEnd",
                  "masterRunId":  "@pipeline().RunId"
                }
              }
            }
          ]
        }
      },
      {
        "name": "Alert_BatchFailed",
        "type": "ExecutePipeline",
        "dependsOn": [ { "activity": "ForEach_Table", "dependencyConditions": [ "Failed" ] } ],
        "typeProperties": {
          "pipeline": { "referenceName": "pl_alert", "type": "PipelineReference" },
          "waitOnCompletion": true,
          "parameters": {
            "masterRunId": "@pipeline().RunId",
            "batchGroup":  "@pipeline().parameters.batchGroup"
          }
        }
      },
      {
        "name": "Fail_Batch",
        "type": "Fail",
        "dependsOn": [ { "activity": "Alert_BatchFailed", "dependencyConditions": [ "Completed" ] } ],
        "typeProperties": {
          "message": "@concat('Batch ', pipeline().parameters.batchGroup, ' had failed tables. See etl.run_log for master run ', pipeline().RunId)",
          "errorCode": "INGEST_BATCH_FAILED"
        }
      }
    ]
  }
}
```

Points to notice:

- `tableRow` passes the whole control row as an object to the child. Adding a control column doesn't change the master.
- The ForEach body is shown with one Execute Pipeline; in production it's a Switch on `load_pattern` (step 6).
- `batchCount: 20` is a literal. For the PostgreSQL and ERP batch groups, OmniRetail uses copies of this master with `batchCount` 8 and 6. That's three master pipelines in total, chosen by trigger, not 500.
- The failure path alerts **and then fails**. `Alert_BatchFailed` is connected with `Completed` to `Fail_Batch`, so even if the alert itself fails, the run is still marked Failed.
- `"concurrency": 2` at pipeline level means a third run of the same master queues rather than piling onto the sources.

### 6. The child pipeline: watermark, copy, advance, log

```json
{
  "name": "pl_ingest_table",
  "properties": {
    "parameters": {
      "tableRow":    { "type": "Object" },
      "windowStart": { "type": "String" },
      "windowEnd":   { "type": "String" },
      "masterRunId": { "type": "String" }
    },
    "variables": {
      "sourceQuery": { "type": "String" },
      "folderPath":  { "type": "String" }
    },
    "activities": [
      {
        "name": "Lookup_OldWatermark",
        "type": "Lookup",
        "typeProperties": {
          "source": {
            "type": "AzureSqlSource",
            "sqlReaderStoredProcedureName": "etl.start_load",
            "storedProcedureParameters": {
              "source_name":   { "type": "String", "value": "@pipeline().parameters.tableRow.source_name" },
              "run_id":        { "type": "String", "value": "@pipeline().RunId" },
              "master_run_id": { "type": "String", "value": "@pipeline().parameters.masterRunId" },
              "window_end":    { "type": "String", "value": "@pipeline().parameters.windowEnd" }
            }
          },
          "dataset": {
            "referenceName": "ds_azuresql_query",
            "type": "DatasetReference",
            "parameters": { "serverName": "sql-omni-etl.database.windows.net", "databaseName": "sqldb-omni-etl" }
          },
          "firstRowOnly": true
        }
      },
      {
        "name": "Lookup_NewWatermark",
        "type": "Lookup",
        "dependsOn": [ { "activity": "Lookup_OldWatermark", "dependencyConditions": [ "Succeeded" ] } ],
        "typeProperties": {
          "source": {
            "type": "AzureSqlSource",
            "sqlReaderQuery": {
              "value": "@if(equals(pipeline().parameters.tableRow.load_pattern, 'full'), 'SELECT CAST(NULL AS nvarchar(64)) AS new_value', concat('SELECT CONVERT(nvarchar(64), MAX(', pipeline().parameters.tableRow.watermark_column, '), 126) AS new_value FROM ', pipeline().parameters.tableRow.source_object))",
              "type": "Expression"
            }
          },
          "dataset": {
            "referenceName": "ds_azuresql_query",
            "type": "DatasetReference",
            "parameters": {
              "serverName":   "@pipeline().parameters.tableRow.server_name",
              "databaseName": "@pipeline().parameters.tableRow.database_name"
            }
          },
          "firstRowOnly": true
        }
      },
      {
        "name": "Set_SourceQuery",
        "type": "SetVariable",
        "dependsOn": [ { "activity": "Lookup_NewWatermark", "dependencyConditions": [ "Succeeded" ] } ],
        "typeProperties": {
          "variableName": "sourceQuery",
          "value": {
            "value": "@if(equals(pipeline().parameters.tableRow.load_pattern, 'full'), concat('SELECT ', pipeline().parameters.tableRow.column_list, ' FROM ', pipeline().parameters.tableRow.source_object), concat('SELECT ', pipeline().parameters.tableRow.column_list, ' FROM ', pipeline().parameters.tableRow.source_object, ' WHERE ', pipeline().parameters.tableRow.watermark_column, ' > ''', activity('Lookup_OldWatermark').output.firstRow.last_value, ''' AND ', pipeline().parameters.tableRow.watermark_column, ' <= ''', activity('Lookup_NewWatermark').output.firstRow.new_value, ''''))",
            "type": "Expression"
          }
        }
      },
      {
        "name": "Set_FolderPath",
        "type": "SetVariable",
        "dependsOn": [ { "activity": "Set_SourceQuery", "dependencyConditions": [ "Succeeded" ] } ],
        "typeProperties": {
          "variableName": "folderPath",
          "value": "@concat(pipeline().parameters.tableRow.target_path, '/ingest_window_end=', formatDateTime(pipeline().parameters.windowEnd, 'yyyy-MM-ddTHH-mm'))"
        }
      },
      {
        "name": "Delete_WindowFolder",
        "type": "Delete",
        "dependsOn": [ { "activity": "Set_FolderPath", "dependencyConditions": [ "Succeeded" ] } ],
        "typeProperties": {
          "dataset": {
            "referenceName": "ds_lake_parquet",
            "type": "DatasetReference",
            "parameters": {
              "container":  "@pipeline().parameters.tableRow.target_container",
              "folderPath": "@variables('folderPath')",
              "fileName":   ""
            }
          },
          "enableLogging": false,
          "storeSettings": { "type": "AzureBlobFSReadSettings", "recursive": true }
        }
      },
      {
        "name": "Copy_ToBronze",
        "type": "Copy",
        "dependsOn": [ { "activity": "Delete_WindowFolder", "dependencyConditions": [ "Succeeded" ] } ],
        "policy": { "timeout": "0.02:00:00", "retry": 2, "retryIntervalInSeconds": 120 },
        "typeProperties": {
          "source": {
            "type": "AzureSqlSource",
            "sqlReaderQuery": { "value": "@variables('sourceQuery')", "type": "Expression" },
            "queryTimeout": "01:30:00",
            "partitionOption": "@pipeline().parameters.tableRow.partition_option",
            "additionalColumns": [
              { "name": "_run_id",      "value": "@pipeline().RunId" },
              { "name": "_source_name", "value": "@pipeline().parameters.tableRow.source_name" },
              { "name": "_ingested_at", "value": "@utcNow()" }
            ]
          },
          "sink": {
            "type": "ParquetSink",
            "storeSettings": { "type": "AzureBlobFSWriteSettings" }
          },
          "enableStaging": false,
          "dataIntegrationUnits": 8
        },
        "inputs": [ {
          "referenceName": "ds_azuresql_query",
          "type": "DatasetReference",
          "parameters": {
            "serverName":   "@pipeline().parameters.tableRow.server_name",
            "databaseName": "@pipeline().parameters.tableRow.database_name"
          }
        } ],
        "outputs": [ {
          "referenceName": "ds_lake_parquet",
          "type": "DatasetReference",
          "parameters": {
            "container":  "@pipeline().parameters.tableRow.target_container",
            "folderPath": "@variables('folderPath')",
            "fileName":   "@concat('part-', pipeline().RunId, '.parquet')"
          }
        } ]
      },
      {
        "name": "Advance_Watermark",
        "type": "SqlServerStoredProcedure",
        "dependsOn": [ { "activity": "Copy_ToBronze", "dependencyConditions": [ "Succeeded" ] } ],
        "linkedServiceName": {
          "referenceName": "ls_azuresql_generic",
          "type": "LinkedServiceReference",
          "parameters": { "serverName": "sql-omni-etl.database.windows.net", "databaseName": "sqldb-omni-etl" }
        },
        "typeProperties": {
          "storedProcedureName": "etl.advance_watermark",
          "storedProcedureParameters": {
            "source_name":  { "type": "String", "value": "@pipeline().parameters.tableRow.source_name" },
            "run_id":       { "type": "String", "value": "@pipeline().RunId" },
            "new_value":    { "type": "String", "value": "@activity('Lookup_NewWatermark').output.firstRow.new_value" },
            "rows_read":    { "type": "Int64",  "value": "@activity('Copy_ToBronze').output.rowsRead" },
            "rows_written": { "type": "Int64",  "value": "@activity('Copy_ToBronze').output.rowsCopied" }
          }
        }
      },
      {
        "name": "Log_Failure",
        "type": "SqlServerStoredProcedure",
        "dependsOn": [ { "activity": "Copy_ToBronze", "dependencyConditions": [ "Failed" ] } ],
        "linkedServiceName": {
          "referenceName": "ls_azuresql_generic",
          "type": "LinkedServiceReference",
          "parameters": { "serverName": "sql-omni-etl.database.windows.net", "databaseName": "sqldb-omni-etl" }
        },
        "typeProperties": {
          "storedProcedureName": "etl.fail_load",
          "storedProcedureParameters": {
            "run_id":        { "type": "String", "value": "@pipeline().RunId" },
            "error_message": { "type": "String", "value": "@activity('Copy_ToBronze').error.message" }
          }
        }
      },
      {
        "name": "Fail_Table",
        "type": "Fail",
        "dependsOn": [ { "activity": "Log_Failure", "dependencyConditions": [ "Completed" ] } ],
        "typeProperties": {
          "message": "@concat(pipeline().parameters.tableRow.source_name, ' failed: ', activity('Copy_ToBronze').error.message)",
          "errorCode": "INGEST_TABLE_FAILED"
        }
      }
    ]
  }
}
```

This listing shows the `full` and `watermark` patterns on Azure SQL. In the real master, the ForEach body is a **Switch** on `@item().load_pattern` whose cases call this pipeline or its twins: `pl_ingest_table_ct` and `pl_ingest_table_cdc` run Chapter 2's Change Tracking and CDC extraction queries, bounded by version or LSN instead of a timestamp, and the ERP twins run through `shir-dc-columbus`. The twins are generated from one template in CI so they can't drift. Every Copy adds `_run_id`, `_source_name` and `_ingested_at`, the lineage columns [Chapter 1](#de-elt-medallion) requires on every bronze row.

> **Watch out!** The new high watermark is read **before** the copy, and the copy reads `> old AND <= new`. Reading `MAX()` after the copy, or copying with only `> old`, loses rows committed during the copy. [Chapter 2](#de-oltp-ingestion) explains why, and why long-running transactions can still commit rows "in the past" on some sources, which is when you need Change Tracking or CDC instead.

### 7. Watermark and run-log procedures (T-SQL)

The watermark moves **only** in `etl.advance_watermark`, and in the **same transaction** as the run-log update, as in Chapter 1. If the procedure fails, neither changes, and the next run reloads the same range into the same window folder, which is idempotent. This is Chapter 1's procedure, generalised: the value is a string, and the forward-only guard compares window ends.

```sql
CREATE OR ALTER PROCEDURE etl.get_tables_for_batch
    @batch_group varchar(30)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT source_table_id, source_name, source_system, source_type, server_name, database_name,
           source_object, column_list, load_pattern, key_columns, watermark_column,
           target_container, target_path, target_table, partition_option, partition_column, owner
    FROM etl.ingestion_control
    WHERE batch_group = @batch_group
      AND enabled = 1
      AND load_pattern <> 'logical_replication'      -- streamed by Debezium, not ADF
    ORDER BY priority, source_table_id;
END;
GO

CREATE OR ALTER PROCEDURE etl.start_load
    @source_name varchar(200), @run_id varchar(64), @master_run_id varchar(64), @window_end varchar(40)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @we datetime2(3) = TRY_CONVERT(datetime2(3), @window_end);
    DECLARE @last nvarchar(64) = (SELECT last_value FROM etl.watermarks WHERE source_name = @source_name);
    DECLARE @pattern varchar(30) = (SELECT load_pattern FROM etl.ingestion_control WHERE source_name = @source_name);

    IF @pattern <> 'full' AND @last IS NULL
        THROW 50010, 'No starting watermark for an incremental source. Seed etl.watermarks in the onboarding pull request.', 1;

    MERGE etl.run_log AS t
    USING (SELECT @run_id AS run_id) AS s ON t.run_id = s.run_id
    WHEN MATCHED THEN
        UPDATE SET status = 'Running', started_at = sysutcdatetime(), finished_at = NULL, error_message = NULL
    WHEN NOT MATCHED THEN
        INSERT (run_id, logical_key, status, source_name, master_run_id, window_end, old_value)
        VALUES (@run_id, @source_name + '|' + FORMAT(@we, 'yyyy-MM-ddTHH-mm'), 'Running',
                @source_name, @master_run_id, @we, @last);

    SELECT COALESCE(@last, N'') AS last_value;
END;
GO

CREATE OR ALTER PROCEDURE etl.advance_watermark
    @source_name varchar(200), @run_id varchar(64), @new_value nvarchar(64),
    @rows_read bigint, @rows_written bigint
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;

    DECLARE @we datetime2(3) =
        (SELECT window_end FROM etl.run_log WITH (UPDLOCK) WHERE run_id = @run_id);

    -- Forward only: a slow retry of an older window must never move the bookmark back.
    -- Full loads pass NULL and leave the bookmark alone. An empty window (MAX() returned
    -- NULL because the table is empty) also leaves it alone.
    UPDATE etl.watermarks
       SET last_value      = @new_value,
           last_run_id     = @run_id,
           last_window_end = @we,
           updated_at      = sysutcdatetime()
     WHERE source_name = @source_name
       AND @new_value IS NOT NULL
       AND (last_window_end IS NULL OR @we >= last_window_end);

    UPDATE etl.run_log
       SET status       = 'Committed',
           new_value    = @new_value,
           rows_read    = @rows_read,
           rows_written = @rows_written,
           finished_at  = sysutcdatetime()
     WHERE run_id = @run_id;

    COMMIT TRANSACTION;
END;
GO

CREATE OR ALTER PROCEDURE etl.fail_load
    @run_id varchar(64), @error_message nvarchar(4000)
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE etl.run_log
       SET status = 'Failed', error_message = LEFT(@error_message, 4000), finished_at = sysutcdatetime()
     WHERE run_id = @run_id;
    -- The watermark is deliberately untouched.
END;
GO
```

Chapter 1's guard compared timestamps (`last_value <= @new_value`). Once `last_value` is a string that can hold a timestamp, a CT version or an LSN, string comparison is unsafe, so the framework compares **window ends** instead. The value itself is only ever formatted by the source (style 126 for `datetime2`) and compared by the source in the next query.

> **Mini-challenge:** A table's copy succeeds, but `etl.advance_watermark` times out because the control database is under maintenance. The run is marked Failed. What happens on the next run, and is any data lost or duplicated in bronze?
>
> <details><summary>Answer</summary>
>
> The watermark didn't move, because the procedure's transaction never committed. A rerun of the same window reads the same `> old AND <= new` range, `Delete_WindowFolder` removes the earlier files first, and bronze ends up with one copy. If instead the next *later* window runs first, it reads from the old watermark up to its own new high, so it re-reads the earlier range into its own folder: those rows now exist in two window folders. That's why silver applies bronze with an idempotent `MERGE` on `key_columns` ([Chapter 1](#de-elt-medallion)). No data is lost; duplicates are possible across windows and are absorbed one layer up.
>
> </details>

### 8. Alerting that reaches a person

Three layers, because each catches what the others miss.

**Layer 1: the failure is real.** Every failure path ends in a Fail activity, so ADF's own metrics count it. An Azure Monitor metric alert on **failed pipeline runs** for the factory fires within minutes and goes to the on-call channel.

**Layer 2: the alert names an owner.** `pl_alert` reads the failed rows from `etl.run_log` for the master run, joins them to `owner`, and calls a Logic App with the factory's managed identity. The Logic App posts one message per owner, with the table names, errors and a link to the run.

```json
{
  "name": "pl_alert",
  "properties": {
    "parameters": {
      "masterRunId": { "type": "String" },
      "batchGroup":  { "type": "String" }
    },
    "activities": [
      {
        "name": "Lookup_FailedTables",
        "type": "Lookup",
        "typeProperties": {
          "source": {
            "type": "AzureSqlSource",
            "sqlReaderQuery": {
              "value": "@concat('SELECT c.owner, c.source_name, r.error_message, c.downstream_consumers FROM etl.run_log r JOIN etl.ingestion_control c ON c.source_name = r.source_name WHERE r.master_run_id = ''', pipeline().parameters.masterRunId, ''' AND r.status = ''Failed''')",
              "type": "Expression"
            }
          },
          "dataset": {
            "referenceName": "ds_azuresql_query",
            "type": "DatasetReference",
            "parameters": { "serverName": "sql-omni-etl.database.windows.net", "databaseName": "sqldb-omni-etl" }
          },
          "firstRowOnly": false
        }
      },
      {
        "name": "Web_NotifyOwners",
        "type": "WebActivity",
        "dependsOn": [ { "activity": "Lookup_FailedTables", "dependencyConditions": [ "Succeeded" ] } ],
        "policy": { "timeout": "0.00:02:00", "retry": 3, "retryIntervalInSeconds": 30 },
        "typeProperties": {
          "method": "POST",
          "url": "https://prod-00.westeurope.logic.azure.com/workflows/omni-data-alerts/triggers/manual/invoke",
          "authentication": { "type": "MSI", "resource": "https://logic.azure.com" },
          "body": {
            "value": "@json(concat('{\"batch\":\"', pipeline().parameters.batchGroup, '\",\"masterRunId\":\"', pipeline().parameters.masterRunId, '\",\"failures\":', string(activity('Lookup_FailedTables').output.value), '}'))",
            "type": "Expression"
          }
        }
      }
    ]
  }
}
```

Shape only — the Logic App URL and the MSI audience depend on how the Logic App's trigger is secured; check the current docs.

**Layer 3: freshness, not just failure.** A pipeline that never starts (a disabled trigger, a stuck SHIR) produces no failure. So a scheduled query checks the run log against each table's SLA, and Azure Monitor alerts on stale tables. ADF's diagnostic settings send pipeline, activity and trigger runs to Log Analytics, where the `ADFPipelineRun` and `ADFActivityRun` tables hold them.

```sql
-- Freshness check: tables past their SLA. Run every 15 minutes by an Azure Monitor scheduled query
-- or a small Lakeflow job; any row is an alert.
SELECT c.source_name, c.owner, c.sla_minutes,
       w.last_window_end, w.updated_at,
       DATEDIFF(minute, w.updated_at, sysutcdatetime()) AS minutes_since_success
FROM etl.ingestion_control AS c
LEFT JOIN etl.watermarks AS w ON w.source_name = c.source_name
WHERE c.enabled = 1
  AND c.load_pattern IN ('watermark', 'change_tracking', 'cdc')
  AND c.sla_minutes IS NOT NULL
  AND (w.updated_at IS NULL
       OR DATEDIFF(minute, w.updated_at, sysutcdatetime()) > c.sla_minutes);
```

```kusto
// Log Analytics: failed activities in the last day, by pipeline and error, resource-specific tables.
ADFActivityRun
| where TimeGenerated > ago(1d)
| where Status == "Failed"
| summarize failures = count(), sample_error = take_any(ErrorMessage) by PipelineName, ActivityName
| order by failures desc
```

> **Aha!** Monday's incident would have been caught by **any one** of the three layers. The first needed the Fail activity; the second needed an owner column; the third needed nothing but the SLA. Freshness alerts are the cheapest insurance in data engineering, because they catch the failures that don't fail.

The full observability story (SLOs for data, error budgets for pipelines) is covered in the [Observability and SRE track](#sre-story).

### 9. Triggers: hourly, nightly, backfill and file arrival

**Hourly core loads**, one window at a time, in order, with retries and a delay for late commits:

```json
{
  "name": "tr_tw_hourly_core",
  "properties": {
    "type": "TumblingWindowTrigger",
    "pipeline": {
      "pipelineReference": { "referenceName": "pl_ingest_master", "type": "PipelineReference" },
      "parameters": {
        "batchGroup":  "hourly-core",
        "windowStart": "@trigger().outputs.windowStartTime",
        "windowEnd":   "@trigger().outputs.windowEndTime"
      }
    },
    "typeProperties": {
      "frequency": "Hour",
      "interval": 1,
      "startTime": "2026-03-01T00:00:00Z",
      "delay": "00:10:00",
      "maxConcurrency": 1,
      "retryPolicy": { "count": 3, "intervalInSeconds": 600 },
      "dependsOn": [
        {
          "type": "SelfDependencyTumblingWindowTriggerReference",
          "offset": "-01:00:00",
          "size": "01:00:00"
        }
      ]
    }
  }
}
```

**The backfill path.** Backfills never edit a production trigger's start time. They use a separate trigger, pointed at a separate batch group (`backfill-loyalty`) whose control rows route reads to the PostgreSQL read replica, with low concurrency and a bounded end time:

```json
{
  "name": "tr_tw_backfill_loyalty",
  "properties": {
    "type": "TumblingWindowTrigger",
    "pipeline": {
      "pipelineReference": { "referenceName": "pl_ingest_master_pg", "type": "PipelineReference" },
      "parameters": {
        "batchGroup":  "backfill-loyalty",
        "windowStart": "@trigger().outputs.windowStartTime",
        "windowEnd":   "@trigger().outputs.windowEndTime"
      }
    },
    "typeProperties": {
      "frequency": "Hour",
      "interval": 24,
      "startTime": "2026-02-01T00:00:00Z",
      "endTime":   "2026-08-01T00:00:00Z",
      "maxConcurrency": 4,
      "retryPolicy": { "count": 2, "intervalInSeconds": 1800 }
    }
  }
}
```

Three choices tame the storm: **daily** windows (180 runs, not 4,320), **`maxConcurrency` 4**, and `batchCount` 8 against a **read replica**. Umesh signs off on the arithmetic first. If the replica lags, he stops the trigger; succeeded windows stay succeeded.

**Storage event** for the SaaS partner drops:

```json
{
  "name": "tr_blob_partner_feed",
  "properties": {
    "type": "BlobEventsTrigger",
    "typeProperties": {
      "blobPathBeginsWith": "/landing/blobs/partner-x/",
      "blobPathEndsWith": "_SUCCESS",
      "ignoreEmptyBlobs": false,
      "scope": "/subscriptions/<subscription-id>/resourceGroups/rg-omni-data-prod/providers/Microsoft.Storage/storageAccounts/stomnilakeprod",
      "events": [ "Microsoft.Storage.BlobCreated" ]
    },
    "pipelines": [
      {
        "pipelineReference": { "referenceName": "pl_ingest_partner_file", "type": "PipelineReference" },
        "parameters": {
          "folderPath": "@triggerBody().folderPath",
          "fileName":   "@triggerBody().fileName"
        }
      }
    ]
  }
}
```

Triggering on the `_SUCCESS` marker rather than on the data files means the pipeline starts once per drop, after the partner has finished writing. `ignoreEmptyBlobs` is false here because the marker file is empty by design.

### 10. CI/CD: Git, ARM export and Bicep

ADF's deployment model has one rule that surprises people: **only the development factory is connected to Git.** Test and production are deployed from an ARM template generated from the Git repository. Nobody edits production in the UI.

```mermaid
flowchart LR
  DEV["adf-omni-dev<br/>Git mode, feature branches"] --> PR["Pull request<br/>to main"]
  PR --> BUILD["Build: npm ADF utilities<br/>validate and export ARM"]
  BUILD --> ART["ARM template<br/>and parameter files"]
  ART --> TEST["Deploy to adf-omni-test<br/>stop triggers, deploy, start"]
  TEST --> GATE{"Approval and<br/>smoke test"}
  GATE -->|"approved"| PROD["Deploy to adf-omni-prod<br/>stop triggers, deploy, start"]
  INFRA["Bicep: factory, identity,<br/>IRs, role assignments"] --> TEST
  INFRA --> PROD
```

*Bicep owns the factory and its permissions; the ARM export owns the pipelines. Keeping them separate lets each change on its own cadence.*

**Infrastructure in Bicep.** The factory, its managed identity, its Managed VNet and integration runtime, and its role assignments. Git configuration only on the dev factory. Shape only — API versions and the managed VNet properties change; check the current docs.

```bicep
param location string = resourceGroup().location
param env string                        // 'dev', 'test', 'prod'
param lakeAccountName string = 'stomnilakeprod'

var isDev = env == 'dev'

resource adf 'Microsoft.DataFactory/factories@2018-06-01' = {
  name: 'adf-omni-${env}'
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {
    publicNetworkAccess: 'Disabled'
    repoConfiguration: isDev ? {
      type: 'FactoryGitHubConfiguration'
      accountName: 'omniretail-data'
      repositoryName: 'adf-ingestion'
      collaborationBranch: 'main'
      rootFolder: '/adf'
    } : null
  }
}

resource mvnet 'Microsoft.DataFactory/factories/managedVirtualNetworks@2018-06-01' = {
  parent: adf
  name: 'default'
  properties: {}
}

resource irManaged 'Microsoft.DataFactory/factories/integrationRuntimes@2018-06-01' = {
  parent: adf
  name: 'ir-managed-vnet'
  properties: {
    type: 'Managed'
    managedVirtualNetwork: { referenceName: 'default', type: 'ManagedVirtualNetworkReference' }
    typeProperties: {
      computeProperties: {
        location: 'AutoResolve'
        dataFlowProperties: { computeType: 'General', coreCount: 8, timeToLive: 10 }
      }
    }
  }
  dependsOn: [ mvnet ]
}

resource irShir 'Microsoft.DataFactory/factories/integrationRuntimes@2018-06-01' = {
  parent: adf
  name: 'shir-dc-columbus'
  properties: { type: 'SelfHosted', description: 'ERP in the Columbus distribution centre. Two nodes, separate patch windows.' }
}

resource bronze 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' existing = {
  name: '${lakeAccountName}/default/bronze'
}

// Storage Blob Data Contributor, scoped to the bronze container only.
var blobDataContributor = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', 'ba92f5b4-2d11-453d-a403-e96b0029c9fe')

resource adfToBronze 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(bronze.id, adf.id, blobDataContributor)
  scope: bronze
  properties: {
    roleDefinitionId: blobDataContributor
    principalId: adf.identity.principalId
    principalType: 'ServicePrincipal'
  }
}

output adfPrincipalId string = adf.identity.principalId
```

The managed private endpoints from the Managed VNet to Azure SQL, PostgreSQL, the lake and Key Vault are also declared in Bicep (`managedVirtualNetworks/managedPrivateEndpoints`), and each target owner approves its endpoint once.

**Build: validate and export.** Microsoft publishes an npm package, `@microsoft/azure-data-factory-utilities`, that validates the factory's JSON and exports the ARM template in CI, so nobody has to press "Publish" in the UI. Shape only — check the current docs for the package's command syntax.

```yaml
# azure-pipelines.yml (build stage, abbreviated)
trigger:
  branches: { include: [ main ] }
  paths: { include: [ adf/* ] }

pool: { vmImage: ubuntu-latest }

variables:
  factoryId: /subscriptions/$(devSubscriptionId)/resourceGroups/rg-omni-data-dev/providers/Microsoft.DataFactory/factories/adf-omni-dev

steps:
  - task: NodeTool@0
    inputs: { versionSpec: '20.x' }

  - script: npm ci
    workingDirectory: build              # package.json depends on @microsoft/azure-data-factory-utilities
    displayName: Install ADF utilities

  - script: npm run build validate $(Build.Repository.LocalPath)/adf $(factoryId)
    workingDirectory: build
    displayName: Validate factory resources

  - script: npm run build export $(Build.Repository.LocalPath)/adf $(factoryId) "ArmTemplate"
    workingDirectory: build
    displayName: Export ARM template

  - task: PublishPipelineArtifact@1
    inputs:
      targetPath: build/ArmTemplate
      artifact: adf-arm
```

**Release: stop triggers, deploy, start triggers.** Deploying a factory while its triggers run can leave a trigger pointing at a half-updated pipeline, so the release stops triggers first and starts them after. Microsoft supplies a pre- and post-deployment PowerShell script for this. The service connection uses **workload identity federation**, so the release holds no secret.

```yaml
# Release stage for production (abbreviated)
- stage: prod
  dependsOn: test
  jobs:
    - deployment: deploy_adf
      environment: data-prod            # approvals and checks live on the environment
      strategy:
        runOnce:
          deploy:
            steps:
              - task: AzurePowerShell@5
                displayName: Stop triggers
                inputs:
                  azureSubscription: sc-omni-data-prod-wif
                  ScriptPath: $(Pipeline.Workspace)/adf-arm/PrePostDeploymentScript.Ver2.ps1
                  ScriptArguments: >-
                    -armTemplate $(Pipeline.Workspace)/adf-arm/ARMTemplateForFactory.json
                    -ResourceGroupName rg-omni-data-prod -DataFactoryName adf-omni-prod
                    -predeployment $true -deleteDeployment $false
                  azurePowerShellVersion: LatestVersion

              - task: AzureResourceManagerTemplateDeployment@3
                displayName: Deploy factory resources
                inputs:
                  azureResourceManagerConnection: sc-omni-data-prod-wif
                  resourceGroupName: rg-omni-data-prod
                  location: West Europe
                  csmFile: $(Pipeline.Workspace)/adf-arm/ARMTemplateForFactory.json
                  csmParametersFile: $(Pipeline.Workspace)/adf-arm/ARMTemplateParametersForFactory.json
                  overrideParameters: >-
                    -factoryName adf-omni-prod
                    -ls_adls_lake_properties_typeProperties_url "https://stomnilakeprod.dfs.core.windows.net/"
                  deploymentMode: Incremental

              - task: AzurePowerShell@5
                displayName: Start triggers and clean up
                inputs:
                  azureSubscription: sc-omni-data-prod-wif
                  ScriptPath: $(Pipeline.Workspace)/adf-arm/PrePostDeploymentScript.Ver2.ps1
                  ScriptArguments: >-
                    -armTemplate $(Pipeline.Workspace)/adf-arm/ARMTemplateForFactory.json
                    -ResourceGroupName rg-omni-data-prod -DataFactoryName adf-omni-prod
                    -predeployment $false -deleteDeployment $true
                  azurePowerShellVersion: LatestVersion
```

Shape only — the script's file name and parameters, and the generated parameter names, depend on your factory; check the current docs. Which properties become ARM parameters (URLs, server names, Key Vault names) is controlled by a custom parameterisation file in the repository, `arm-template-parameters-definition.json`.

> 🔗 **Deep dive:** how ARM deployments, Bicep and deployment stacks work, and how to make pipelines secretless with federated credentials, are in [Bicep: a better pen for ARM](#az-iac/h-bicep-a-better-pen-for-arm) and [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation) in the Azure Infrastructure track.

### 11. The same framework on Fabric Data Factory

Because the logic lives in the control table and stored procedures, moving the framework to Fabric Data Factory changes the plumbing, not the design: datasets disappear, linked services become connections, ARM parameters become a variable library, the SHIR becomes an on-premises data gateway, and private Azure SQL access goes through a VNet data gateway once you've confirmed parity.

For code-first Fabric deployment, Microsoft's open-source `fabric-cicd` Python library publishes Git-format items to a workspace. Shape only — item type names and parameters may differ; check the current docs:

```python
# deploy_fabric.py: publish Fabric Data Factory items from Git to the production workspace.
from fabric_cicd import FabricWorkspace, publish_all_items, unpublish_all_orphan_items

workspace = FabricWorkspace(
    workspace_id="00000000-0000-0000-0000-000000000000",   # production workspace
    environment="PROD",                                    # selects values in parameter.yml
    repository_directory="./fabric",
    item_type_in_scope=["DataPipeline", "VariableLibrary", "Notebook"],
)
publish_all_items(workspace)
unpublish_all_orphan_items(workspace)   # remove items deleted from Git
```

### Production checklist

- [ ] Every source table is one row in `etl.ingestion_control`, with a load pattern, an explicit column list, an owner, an SLA and a batch group.
- [ ] One master pipeline per concurrency class, one child pipeline per source type, no per-table pipelines.
- [ ] Watermarks are read before the copy, bounded `> old AND <= new`, and moved only by `etl.advance_watermark` on success, in the same transaction as the run log.
- [ ] Bronze paths include the window end, and reruns delete and rewrite the window folder.
- [ ] Every failure path ends in a **Fail** activity. No "log only" leaves.
- [ ] Azure Monitor alerts on failed runs; owners notified by name; a freshness check against each table's SLA.
- [ ] Concurrency set deliberately at trigger, pipeline, ForEach, Copy and SHIR levels; the product of them agreed with the DBA.
- [ ] Backfills use a separate, bounded, throttled trigger and batch group, ideally against a replica.
- [ ] `shir-dc-columbus` has two nodes on separate patch windows, monitored for CPU and queue length.
- [ ] Linked services use the factory's managed identity; the only stored secret (the ERP login) is in Key Vault.
- [ ] Public network access is off; Azure sources are reached through managed private endpoints; diagnostics go to Log Analytics.
- [ ] Only the dev factory uses Git mode; test and prod deploy from ARM in CI with triggers stopped and restarted.
- [ ] No Airflow 2 anywhere; Managed Airflow environments are decommissioned or migrated.
- [ ] A quarterly review of the Fabric Data Factory comparison page and assessment tool output.

## War stories

> **War story:** *The pipeline that succeeded every night for a month.* A retailer's nightly supplier-invoice load had a try-catch that wrote failures to an error table "the ops team reads every morning". After a reorganisation, nobody did. The supplier's SFTP credentials expired, every run "succeeded" through the error path, and finance closed a month with no supplier invoices loaded. The gap surfaced when a supplier chased an unpaid bill. **Lesson:** handled errors must still fail the run unless the handler genuinely recovers, and alerts must be routed to an owner by name, not to a table or a shared mailbox.

> **War story:** *The trigger that remembered everything.* A team moved a tumbling window trigger's start time back by a year to "pick up a missing week", intending to stop it after a few windows. It was a Friday afternoon. With `maxConcurrency` at its maximum, the trigger ran thousands of hourly windows over the weekend against a production database, which had autoscaling turned on. The database scaled up and stayed up, and the Monday bill was the first anyone heard of it. **Lesson:** a backfill is a change with a blast radius. Give it its own trigger with an `endTime`, a low `maxConcurrency`, a replica as its source, and a person watching it.

## Interview corner

**Q1. What's the difference between control flow and data flow in ADF, and why does it matter?**

Control flow is the orchestration graph: Lookup, ForEach, If Condition, Until, Execute Pipeline, Web, Set Variable, Fail, and the dependency conditions between them. It decides what runs next and moves almost no data. Data flow is where rows move or change: the Copy activity, which moves data with type mapping but no joins, and Mapping Data Flows, which compile visual transformations to Spark on ADF-managed clusters. Mixing them (row-by-row loops in control flow, orchestration inside data flows) makes pipelines slow and untestable, so I keep ADF for orchestration and Copy, and transform in Spark or SQL.

**Q2. Design a metadata-driven framework to ingest 500 tables with ADF.**

A control table in Azure SQL with one row per source table: connection details, explicit column list, load type, watermark column and type, target path, batch group, priority, enabled flag, owner and SLA. A watermark table and a run-log table beside it. A master pipeline per concurrency class: a Lookup calls a stored procedure that returns the enabled rows for a batch group; a ForEach with a deliberate `batchCount` calls a child pipeline through Execute Pipeline, passing the whole row. The child reads the old watermark, reads the new high watermark from the source before copying, copies `> old AND <= new` into a window-stamped bronze folder after deleting that folder, then calls a stored procedure that moves the watermark and updates the run log in one transaction. The failure path logs and then uses a Fail activity. Alerts fire on failed runs and SLA breaches, routed by the owner column. Adding a table is a reviewed insert.

**Q3. A tumbling window trigger's start time was moved six months back and the source database fell over. Explain what happened and how you'd run the backfill properly.**

A tumbling window trigger creates one window per interval from its start time, including the past, and runs them up to `maxConcurrency` at a time. Six months of hourly windows is about 4,300 per trigger; with a high `maxConcurrency` and many triggers, each starting a ForEach of parallel copies, concurrency multiplies into thousands of queries. To run it properly: leave the production trigger alone; create a separate backfill trigger with an `endTime`, larger windows if possible, a low `maxConcurrency` and a replica as the source; cap `batchCount`, pipeline `concurrency` and SHIR jobs; agree the product with the DBA; and watch it. Windows are tracked individually, so stopping and resuming is safe.

**Q4. ADF, Fabric Data Factory, Lakeflow Jobs, Airflow 3 or Dagster: how do you choose in 2026?**

Start from where the work runs and who builds it. If every step runs on Databricks, Lakeflow Jobs, with table-update or file-arrival triggers, avoids an extra hop. If the platform is Fabric and OneLake, Microsoft recommends Fabric Data Factory for new work, but I'd check gaps that matter, for example managed private endpoints and SSIS, which the comparison page lists as to be determined. ADF remains supported and strong for hybrid, private-network ingestion at scale, and its migration tools (mount in Fabric, an assessment tool and a migration assistant in preview) give a path later. For many heterogeneous systems and a code-first team, Airflow 3 or Dagster; Dagster if the team thinks in assets and wants strong local testing. And Airflow 2 has been end of life since April 2026, while Fabric's Airflow job still lists 2.10.5, so "managed Airflow on Azure" needs checking.

## Check your understanding

1. **Recall.** Which part of ADF evaluates triggers and records run history, and which part opens the connection to the ERP?

<details><summary>Answer</summary>

The factory (control plane) evaluates triggers, runs control flow and records runs. The integration runtime (data plane), here `shir-dc-columbus`, connects to the ERP and moves the bytes.

</details>

2. **What happens if** a Copy activity fails, and its only follow-on step is a Stored Procedure on the Failed path that succeeds?

<details><summary>Answer</summary>

The log step is the only leaf and it succeeded, so the pipeline run is marked Succeeded and an alert on failed runs stays silent. That's Monday at 02:14. End the failure path with a Fail activity.

</details>

3. **What happens if** a tumbling window trigger with hourly windows and `maxConcurrency` 10 has its start time moved 30 days into the past?

<details><summary>Answer</summary>

It creates 720 past windows and runs up to 10 at a time, each starting its own pipeline run and its own copies. Multiply by the ForEach `batchCount` and any partitioned reads to get the real load on the source.

</details>

4. **Which would you choose?** A partner drops CSV files at unpredictable times, and each file must be loaded once.

<details><summary>Answer</summary>

A storage event trigger filtered on the `_SUCCESS` marker (or a renamed final file), with an idempotent load into a folder named after the file, so a duplicate event replaces rather than duplicates.

</details>

5. **Spot the bug.** `batchCount` is set to `@item().max_parallel` so each source can choose its own concurrency. Why won't this work?

<details><summary>Answer</summary>

`batchCount` takes a literal number, not an expression. Different concurrency per source needs separate ForEach activities or separate master pipelines, which is why OmniRetail has three masters with 20, 8 and 6.

</details>

6. **Which would you choose?** A new project on a Fabric-first platform, with no private-network or SSIS needs, or the existing ADF framework?

<details><summary>Answer</summary>

Fabric Data Factory: Microsoft recommends it for new work, and nothing on the gap list blocks it. Keep ADF where it's still needed (managed private endpoints for OmniRetail's ingestion), and review the gap list each quarter.

</details>

## Key takeaways

1. **ADF is a control plane.** Integration runtimes move the bytes, and choosing one is choosing a network path.
2. **Control flow orchestrates; Copy moves; transformations belong in Spark or SQL.**
3. **One control table, one child pipeline.** `etl.ingestion_control` turns 500 pipelines into three, and table 501 into an `INSERT`.
4. **Watermarks move only on success,** read before the copy, bounded on both sides, and updated with the run log in one transaction. Window-stamped folders make reruns idempotent.
5. **A handled failure is still a failure.** Log, then Fail. Alert on failed runs, route by owner, and check freshness against SLAs.
6. **Concurrency multiplies.** Throttle at trigger, pipeline, ForEach, Copy and SHIR levels, and run backfills on their own bounded, throttled path.
7. **Everything is code.** Git in dev, ARM export in CI, Bicep for the factory and its identity, no secrets in pipelines.
8. **ADF is supported; Fabric Data Factory is the recommended start for new work.** Use the migration tools, and choose orchestrators by layer, with no Airflow 2 left anywhere.

## Sources

- Microsoft Learn: [What is Azure Data Factory?](https://learn.microsoft.com/azure/data-factory/introduction)
- Microsoft Learn: [Pipelines and activities in Azure Data Factory](https://learn.microsoft.com/azure/data-factory/concepts-pipelines-activities) and [Pipeline failure and error handling](https://learn.microsoft.com/azure/data-factory/tutorial-pipeline-failure-error-handling)
- Microsoft Learn: [Lookup](https://learn.microsoft.com/azure/data-factory/control-flow-lookup-activity), [ForEach](https://learn.microsoft.com/azure/data-factory/control-flow-for-each-activity), [Until](https://learn.microsoft.com/azure/data-factory/control-flow-until-activity) and [Fail](https://learn.microsoft.com/azure/data-factory/control-flow-fail-activity) activities
- Microsoft Learn: [Integration runtime in Azure Data Factory](https://learn.microsoft.com/azure/data-factory/concepts-integration-runtime), [Create and configure a self-hosted integration runtime](https://learn.microsoft.com/azure/data-factory/create-self-hosted-integration-runtime) and [Managed virtual network and managed private endpoints](https://learn.microsoft.com/azure/data-factory/managed-virtual-network-private-endpoint)
- Microsoft Learn: [Pipeline execution and triggers](https://learn.microsoft.com/azure/data-factory/concepts-pipeline-execution-triggers), [Create a tumbling window trigger](https://learn.microsoft.com/azure/data-factory/how-to-create-tumbling-window-trigger), [Tumbling window trigger dependency](https://learn.microsoft.com/azure/data-factory/tumbling-window-trigger-dependency) and [Create a storage event trigger](https://learn.microsoft.com/azure/data-factory/how-to-create-event-trigger)
- Microsoft Learn: [Continuous integration and delivery in Azure Data Factory](https://learn.microsoft.com/azure/data-factory/continuous-integration-delivery), [Automated publishing for CI/CD](https://learn.microsoft.com/azure/data-factory/continuous-integration-delivery-improvements) and [Sample pre- and post-deployment script](https://learn.microsoft.com/azure/data-factory/continuous-integration-delivery-sample-script)
- Microsoft Learn: [Compute Optimized data flows retirement](https://learn.microsoft.com/azure/data-factory/compute-optimized-data-flow-retire)
- Microsoft Learn (archive): [What is Workflow Orchestration Manager?](https://learn.microsoft.com/previous-versions/azure/data-factory/concepts-workflow-orchestration-manager)
- Microsoft Learn: [Compare Fabric Data Factory and Azure Data Factory](https://learn.microsoft.com/fabric/data-factory/compare-fabric-data-factory-and-azure-data-factory) and [Upgrade paths from Azure Data Factory to Fabric](https://learn.microsoft.com/fabric/data-factory/upgrade-paths)
- Microsoft Learn: [What is Copy job in Fabric Data Factory?](https://learn.microsoft.com/fabric/data-factory/what-is-copy-job), [Apache Airflow job concepts](https://learn.microsoft.com/fabric/data-factory/apache-airflow-jobs-concepts) and [dbt job overview](https://learn.microsoft.com/fabric/data-factory/dbt-job-overview)
- Azure blog: [FabCon and SQLCon 2026, unifying databases and Fabric](https://azure.microsoft.com/en-us/blog/fabcon-and-sqlcon-2026-unifying-databases-and-fabric-on-a-single-data-platform/) (March 2026)
- fabric-cicd: [documentation](https://microsoft.github.io/fabric-cicd/latest/) and [PyPI](https://pypi.org/project/fabric-cicd/)
- Microsoft Learn: [Lakeflow Jobs](https://learn.microsoft.com/azure/databricks/jobs/) and [Job triggers](https://learn.microsoft.com/azure/databricks/jobs/triggers)
- Apache Airflow: [Supported versions](https://airflow.apache.org/docs/apache-airflow/stable/installation/supported-versions.html), [Airflow 3.0 is here](https://airflow.apache.org/blog/airflow-three-point-oh-is-here/), [Upgrading to Airflow 3](https://airflow.apache.org/docs/apache-airflow/stable/installation/upgrading_to_airflow3.html) and [Airflow 3.4.0](https://airflow.apache.org/blog/airflow-3.4.0/)
- Dagster: [Concepts](https://dagster.io/docs/getting-started/concepts) and [PyPI release history](https://pypi.org/project/dagster/)
- Ralph Kimball and Margy Ross, *The Data Warehouse Toolkit*, 3rd edition (Wiley, 2013), on ETL subsystems, auditing and process metadata in general terms
