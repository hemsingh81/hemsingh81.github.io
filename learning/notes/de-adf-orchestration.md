---
title: Chapter 3 · Azure Data Factory deep dive and choosing an orchestrator
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: How Azure Data Factory really works (control flow vs data flow, linked services, datasets, the key activities, integration runtimes and triggers), how to replace 500 hard-coded pipelines with one metadata-driven framework that reads etl.ingestion_control, how to stop tumbling-window backfill storms and silent 2 a.m. failures, how to release ADF through Git and ARM/Bicep, where Fabric Data Factory fits now that Microsoft recommends it for new work, and how to choose between ADF, Fabric Data Factory, Lakeflow Jobs, Airflow 3 and Dagster.
---

A green tick says: "It worked." One Monday morning, OmniRetail has 500 green ticks on one screen, and store managers order coffee machines that aren't there. After this chapter, you can start hundreds of jobs in the right order, and trust a green tick again.

## Learning objectives

After reading this page, you'll be able to:

- Explain the difference between the ADF control plane and integration runtimes.
- Compare control flow with data flow.
- Build one metadata-driven framework that loads many tables.
- Make sure a failed run reaches a person.
- Choose an orchestrator for new work.

## In short

An orchestrator is the tool that **runs your data jobs in the right order**. It does not do the data work itself.

It decides:

- which job runs, and in what order;
- when to start;
- what to do when a step fails;
- who to tell when the work takes too long.

Azure Data Factory (ADF) is Microsoft's managed orchestrator on Azure. "Managed" means Microsoft runs the servers. For ten years it has been the usual way to move data from business systems into a lake or warehouse.

This chapter does four things.

1. **It explains how ADF works.**
   - **Control flow** is the pipelines and activities that decide *what happens next*.
   - **Data flow** is the Copy activity and Mapping Data Flows that *move and reshape rows*.
   - You will meet linked services, datasets and the important activities: Lookup, ForEach, If Condition, Execute Pipeline, Web, Until, Copy and Script.
   - You will meet the three **integration runtimes** that decide *where* the work runs: Azure, Self-Hosted and Managed VNet.
2. **It replaces 500 hand-built pipelines with one framework.**
   - A control table in Azure SQL, `etl.ingestion_control`, lists every source table and how to load it.
   - One master pipeline reads the table. It uses ForEach to call one child pipeline per table. The child takes parameters (input values).
   - It moves the watermark (the "loaded up to here" mark) only after success.
   - It raises an alert that someone really sees.
3. **It controls triggers** (the things that start a pipeline).
   - There are three: schedule, **tumbling window** and **storage event**. Each has its own use.
   - A tumbling window trigger has dependencies and retries. It can also start a **backfill storm** (many old time periods loading at once) that can overload a production database.
   - You will learn how to slow a backfill, so it finishes overnight and does not break the database.
4. **It helps you choose a tool.**
   - ADF is still supported. But Microsoft now recommends **Fabric Data Factory** for new work, and offers tools to move across.
   - **Airflow 2 reached end of life on 2026-04-22** (no more support).
   - ADF's Managed Airflow has taken **no new instances since 2026-01-01**.
   - Fabric's Apache Airflow job still lists **Airflow 2.10.5**.
   - You get a decision table for ADF, Fabric Data Factory, **Lakeflow Jobs** (formerly Databricks Jobs), **Airflow 3** and **Dagster**.

Key facts to remember:

- Say a pipeline has a "log the error" step on its failure path, and that step succeeds. Then the pipeline **reports success**. This is the documented try-catch behaviour. It is how a 2 a.m. failure goes unnoticed.
- A **tumbling window trigger** creates one run per time window, from its start time onwards. This includes windows in the past.
- **Metadata-driven** does not mean clever. It means one pipeline, one control table and one place to change behaviour.

> 🔗 **Deep dive:** this chapter builds on [Chapter 2](#de-oltp-ingestion). That chapter covers watermarks, CDC (change data capture, reading only the changes) and why the Self-Hosted integration runtime exists. The System Design track explains batch and stream processing more simply in [Part C: batch versus stream processing](#sd-data-pipelines/h-part-c-batch-versus-stream-processing).

## Words you need

| Word | Simple meaning |
|---|---|
| Orchestrator | A tool that runs jobs in the right order, at the right time |
| Pipeline | A set of steps that run in order to do one job |
| Activity | One step inside a pipeline |
| Linked service | The connection details for a system: where it is and how to log in |
| Dataset | A description of the data to use, such as one table or one folder |
| Integration runtime (IR) | The machine that really connects to the data and moves it |
| SHIR | Self-Hosted integration runtime: an IR on a machine that you run yourself |
| Trigger | The thing that starts a pipeline |
| Watermark | A saved value that says "data is loaded up to here" |
| Backfill | Loading old data again, or for the first time |
| Idempotent | Safe to run again. The result is the same as running once |
| Metadata-driven | One general pipeline that reads a table to know what to do |
| DAG | A list of tasks plus the order they depend on. Airflow uses this word |
| CI/CD | Automatic testing and releasing of changes |

## The 6:00 AM pipeline failure

This week has two halves. On Monday the platform is much too quiet. On Tuesday it's much too loud.

### Month 2, Monday 02:14: the failure nobody saw

At 08:31 on Monday, Anita stands at your desk. She holds her phone with the dashboard open. Every tile is green.

"It says we have 1,400 coffee machines in Columbus," she says. "We have 300. Every light on this screen is green. So which light was supposed to be red?" You open the ADF monitor.

It shows five hundred rows, and every one says **Succeeded**. This chapter answers her question.

By month 2, the 6:00 AM crash from week 1 is fixed. **Rahul** wrote nightly cron scripts (jobs on a timer) years ago. They ran OmniRetail's reports for longer than anyone expected. Azure Data Factory has now replaced them.

In month 1 the team fixed the `SELECT *` query that locked the database. They also put a Self-Hosted integration runtime in the distribution centre. This lets ADF reach the on-premises ERP (the business system in the company's own building) ([Chapter 2](#de-oltp-ingestion)).

To move fast, a contractor made the pipelines from a template: **one pipeline per source table**. That gave five hundred pipelines. Each one has:

- its own source dataset and sink (target) dataset;
- its own trigger;
- an error-handling step, because the template said so.

The error step works like this: if the Copy activity fails, a Stored Procedure activity writes the error into a log table.

At **02:14** on Monday, Windows Update restarts **both** nodes (machines) of `shir-dc-columbus`. This is the Self-Hosted integration runtime (SHIR) in the distribution centre.

Chapter 2 gave it two nodes for high availability (so one can fail safely). Nobody noticed that both nodes were updated at the same time.

Nineteen ERP pipelines are in the middle of copying. Their Copy activities fail with a connection error. Their error steps run, write nineteen rows into `adf_error_log`, and succeed.

The failure path succeeded. So ADF marks all nineteen **pipeline runs as Succeeded**. Rahul had correctly set up an Azure Monitor alert for failed pipeline runs. It never fires. Nobody looks at `adf_error_log` at 2 a.m., or at 6 a.m., or ever.

### 06:00 to 08:20: the dashboard is wrong, not broken

At 06:00 the gold refresh (building the final report tables) runs on time. It uses Sunday's inventory, because Monday's never arrived. At 07:00 **Anita**'s dashboard for senior managers loads with no problem. No red tiles and no errors. But every number is one day old.

At 08:20 a regional manager calls. The dashboard says 1,400 units of a coffee machine on offer are in the distribution centre. The warehouse floor says 300.

Store managers have spent an hour ordering stock that had already shipped on Sunday. Anita asks you a short question: "How did the platform know and not tell anyone?"

### Tuesday 10:05: the backfill storm

On Tuesday the loyalty team fixes the points calculation. They ask to reload six months of points history. A contractor does what the template allows.

- There are 64 loyalty pipelines.
- Each has an hourly **tumbling window trigger**.
- The template set `maxConcurrency` (how many runs at once) to 50, "for speed".
- The contractor stops each trigger, moves its start time back 180 days, and starts it again.

ADF does exactly what it is told. Each trigger now has about 4,300 hourly windows to run. Each starts 50 of them at once. Sixty-four triggers times fifty is up to **3,200 pipeline runs at the same time**.

Every run opens a connection to the loyalty database on Azure Database for PostgreSQL flexible server. ADF puts the rest in a queue. But enough runs start to use up all the server's connections and keep its CPU at full load.

At 10:35 the tills in the shops start to time out when they look up loyalty points. Customers cannot use their points. **Suresh** is the DBA (database administrator).

"Who is asking my database all this?" he writes to the team.

"One setting," you answer. "It says 50, and we have it 64 times."

He has feared exactly this since week 1. He ends database sessions by hand, then turns off all 64 triggers at 10:52. Thousands of windows stay in the triggers' queue. Someone must decide what to do with them.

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
    10.52 : Suresh disables every loyalty trigger
  section Wednesday
    09.00 : You count the pipelines, datasets and triggers
  section Thursday
    11.00 : The Airflow 2 environment is found to be end of life
```

*Two failures with one root cause: the platform had 500 copies of one behaviour, not one place to change it.*

### Wednesday: counting what you own

On Wednesday you list everything in the factory with **Nisha**, the data platform lead.

```mermaid
pie title The 500 hard-coded ADF pipelines in month 2, by source
  "Azure SQL orders and inventory" : 212
  "On-premises SQL Server ERP via SHIR" : 171
  "PostgreSQL loyalty" : 64
  "SaaS feeds landed as files" : 53
```

*Every slice is a copy of the same five activities, with small differences that nobody wrote down.*

Nisha reads the list aloud, and after each line she gets a little quieter:

- **500 pipelines, 1,000 datasets, 500 triggers.** Each table has its own source and sink dataset. To change the bronze (raw data) folder layout, you must edit 500 JSON documents.
- **Six different watermark methods.** Some pipelines save the last loaded time in a table. Some save it in a pipeline variable that resets every run, so they reload everything every time. And 31 have no watermark at all.
- **37 linked services** for what are really nine systems, because each template run made its own. Eleven use SQL login and password, with the password stored in the linked service and not in Key Vault (Azure's safe store for secrets).
- **No owner.** No pipeline names an owner, an SLA (promised service level) or who uses its data next.
- **Error handling that hides errors.** All 500 pipelines have the "log on failure" step. It turns failures into successes.

### Thursday: the Airflow 2 problem

"Is that all?" asks Vikram. It isn't. Before ADF, an earlier contractor set up 14 Airflow DAGs (task graphs). They run Databricks notebooks and a few calls to SaaS APIs (online services). They live in **ADF's Workflow Orchestration Manager**, the Managed Airflow feature, on **Airflow 2.x**.

You learn three facts together:

- **Airflow 2 reached end of life on 2026-04-22.**
- **ADF's Managed Airflow has taken no new instances since 2026-01-01.** Microsoft tells users to go to Fabric's Apache Airflow job.
- That job **still lists only Airflow 2.10.5**.

"But it runs," says Nisha.

"Today. And if it breaks?"

"Then we just create a new ..." She stops. "No. We can't."

### What the review found

On Friday you hold a blameless review (find the cause, do not blame a person) with **Vikram**, the Chief Data Officer. You open it like this: "The contractor did what the template taught. Rahul set up the failure alert correctly. The system let one bad pattern be copied 500 times. It also let one trigger reload ask the database for 276,000 runs. We are fixing the system."

The findings become the design goals for this chapter:

1. **One framework, not 500 pipelines.** A control table drives one pipeline with parameters.
2. **Failures must be loud.** Error handling may write a log. But it must end by failing the run, and alerts must reach a named owner.
3. **Backfills are a planned job.** They run on a separate, slowed path. The limits of the source database set the speed.
4. **Watermarks move only on success,** in the same transaction as the run log.
5. **Everything is code.** Pipelines live in Git and are released through ARM or Bicep (Azure's ways to describe resources as code). They use identities, not passwords.
6. **Choose the orchestrator on purpose.** Know ADF's status in 2026 and the Airflow 2 deadline.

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

*The result: most pipelines become one. The rest are written down as exceptions. Every path ends in a log row and, on failure, an alert.*

## Under the hood

Who decides, who carries, and who rings when something goes wrong? Those are three different parts of Azure Data Factory.

> [!CAUTION]
> A pipeline that catches an error can still report success. Log the error, then make the run fail.

### ADF in one picture: a control plane that borrows muscles

**In plain English:** ADF is two different things with one name.

- One part decides what should run and when, and keeps the records.
- The other part connects to databases and moves the data. You choose it, and sometimes you run it yourself.

Most confusion about ADF comes from blaming one part for what the other part does.

**The everyday example:** think of ADF as an **air traffic control tower**. The tower does not fly planes. It keeps the schedule, gives permission, tracks every flight and raises the alarm when one goes missing.

The planes are the **integration runtimes**: the machines that really connect to a source, read data and write it somewhere else.

This split explains most of what ADF does:

- **The factory** (the control plane, the managing part) stores pipeline definitions. It checks triggers. It runs the decision logic (If, ForEach, Until). It records every run and shows monitoring. It is an Azure service in one region that you never patch.
- **The integration runtime** (the data plane, the working part) does anything that touches data. This means Copy, Lookup, Script, Stored Procedure and Mapping Data Flows. It also sends work to outside compute such as Azure Databricks.
- **External compute** (outside processing power) does the heavy data changes: a Databricks notebook, a Fabric notebook, a stored procedure in Azure SQL. ADF calls it and waits.

Where the example is wrong: a control tower can talk to any plane in its area. ADF can only give work to a runtime that is online and asking for work. If the plane never calls the tower, the tower just waits. That is exactly what happened at 02:14.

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

*The factory decides. The integration runtime moves the data. When you choose the runtime, you choose the network path, so you also choose what the security review covers.*

**A worked example: who did what at 02:14.** Follow one ERP table, `inv.stock_balance`, through Monday night:

| Time | Control plane (the factory) | Data plane (`shir-dc-columbus`) |
|---|---|---|
| 02:00 | Trigger fires. The pipeline run starts. The Copy task is put in a queue | Node 1 asks for work, takes the task, starts reading from the ERP |
| 02:14 | Still waiting for the Copy to report back | Windows Update restarts node 1, then node 2. The open connection is lost |
| 02:14 | Copy reported as failed with a connection error | Nothing is running. Both nodes are restarting |
| 02:15 | Runs the failure path, logs the error, marks the run Succeeded | Back online, asking for work, with no work to do |

The tower worked correctly. The pipeline told it to record a crash as a safe landing. So there are two separate actions after the review:

- fix the pipeline's logic (control plane);
- *and* fix the patching of the SHIR (data plane).

> **Limit check:** the control plane is a managed regional service that you do not patch. But it does not give you high availability by itself. If the region has an outage, the factory's triggers stop too. And you own the availability of everything the data plane touches: SHIR nodes, the ERP's firewall and the private endpoints (private network addresses). "ADF is managed" covers about half of the boxes in the picture.

**Edge cases and exceptions:**

- **External compute fails on its own.** Say ADF starts remote work with a Web call and checks it with Until. Cancelling the pipeline only stops the checking. The remote job keeps running. Check that the cancel also reaches the remote system.
- **The factory's region is not always the data's region.** The Azure IR can automatically pick a region near the sink. But metadata (data about your pipelines) and run history stay in the factory's region. If the law says where data must stay, fix the IR's region. Check the current docs on where the factory stores metadata and run history.

### Control flow vs data flow

**In plain English:** some pipeline steps only decide things ("what next?"). Others really move or change rows. ADF calls both kinds "flow", which does not help. Keep deciding and doing apart, and each one stays simple. For example, "is it Sunday?" is a decision. Carrying 40,000 orders to bronze is work.

ADF uses the word "flow" for two very different things. Mixing them up causes real design mistakes.

**Control flow** is the plan of *what runs next*. It is activities joined by arrows, with choices, loops, variables and parameters. A Lookup reads a list. A ForEach goes through the list. An If Condition chooses a path. An Execute Pipeline calls another pipeline. None of these move large amounts of data.

**Data flow** is where rows move or change shape:

- The **Copy activity** moves data from a source to a sink (target). It can map columns and convert types. It does most of the work: fast, cheap and very simple on purpose. It does not join, add up or remove duplicates.
- **Mapping Data Flows** are data changes that you draw on screen: joins, totals, new columns, SCD patterns (ways to keep history). ADF turns them into code and runs them on a Spark cluster (a group of machines) that it manages for you. They are still supported, but the machine options are changing:
  - Compute Optimized data flows retired on 31 August 2024.
  - Memory Optimized data flows retire on 1 April 2027. General Purpose replaces them.

**The everyday example:** in a kitchen, there is a **board of order tickets and there is the stove**. The board (control flow) decides which dish is cooked next, and what happens if the fish is bad. The stove (data flow) does the cooking. You do not cook on the board, and the stove should not decide the order of the dishes.
Where the example is wrong: a chef can look at the board and taste the food at the same time. In ADF, every step from control flow to data flow is a separate activity run. Each has its own start-up time and its own cost on the bill.

OmniRetail's rule, used in the framework below: **ADF does control flow and Copy. Data changes happen in Databricks** ([Chapter 4](#de-spark-internals)) or in SQL. There the code can be kept in Git, tested and reused. Mapping Data Flows are allowed only for small, separate jobs with a named owner.

**A worked example: the duplicate loyalty rows.** In month 2 the loyalty team asks to remove duplicates "during the copy".

A contractor suggests a ForEach over the 64 loyalty tables. For each table, a Lookup finds duplicate keys and a Script deletes them before the copy. That is control flow doing data work. It means 128 activity runs, and each one is a query on the production loyalty database.

The design they used instead:

- Copy puts the rows into bronze unchanged.
- A `MERGE` (update-or-insert) into silver (the clean layer) in Databricks keeps the newest row for each key.
- There is one copy per table and no deletes on the source.
- The rule for removing duplicates is in code, with version history and a test.

> **Limit check:** "ADF does control flow and Copy" is a team rule, not a law. Say a SaaS feed needs one small join to a lookup table, and you use no Spark for it. A Mapping Data Flow is then cheaper than a new Databricks job. The real point of the rule is ownership: whatever changes the data must be testable, versioned and owned.

**Edge cases and exceptions:**

- **Copy does convert types.** It does nothing clever with rows, but it does change types. A `datetimeoffset` from SQL Server written to Parquet (a column file format) can lose precision or fail. So can a `numeric(38,10)` with values too big for the sink type. Check the type mapping page for your two connectors, and test with extreme values.
- **Column mapping by name is case-sensitive in some places.** Say the source renames `OrderID` to `OrderId`. A mapped column can then become a missing one. OmniRetail's clear `column_list` makes the copy fail loudly instead.

> **Key idea:** the Copy activity is fast *because* it does not change data. If you want to join or remove duplicates during the copy, you are no longer just moving data. You are transforming it. For that you need a proper engine and the ELT pattern from [Chapter 1](#de-elt-medallion): load the raw data first, then transform it.

### Linked services, datasets, activities and pipelines

**In plain English:** ADF keeps four questions in separate objects:

- Where is the system, and how do I log in?
- Which data inside it?
- What step do I take?
- In what order?

Each object can take parameters. So one object can serve hundreds of tables. For example, the ERP moves to a new server. Then you change one address, and not 171 pipelines.

**The everyday example:** a postal delivery.

- The linked service is the street address and the door key.
- The dataset is "second shelf on the left".
- The activity is "collect the parcel".
- The pipeline is the whole delivery route.

Where the example is wrong: you cannot give a real postman a new street at every stop. A linked service with parameters can do this. That is the main trick. It is also how one bad parameter can send a pipeline to the wrong server.

ADF has a small set of object types. If you learn them well, you know most of ADF.

| Object | What it is | Analogy | OmniRetail example |
|---|---|---|---|
| **Linked service** | A connection: where a system is and how to log in to it | The address and the key card | `ls_azuresql_generic`, `ls_adls_lake`, `ls_erp_sqlserver` |
| **Dataset** | A named description of data inside a linked service: a table, a folder, a file name pattern | The shelf in the warehouse | `ds_azuresql_table` with `schemaName` and `tableName` parameters |
| **Activity** | One step: copy, look up, loop, choose, call | One instruction in a recipe | `Copy_ToBronze`, `Lookup_ControlTable` |
| **Pipeline** | A set of linked activities, with parameters and variables | The recipe | `pl_ingest_master`, `pl_ingest_table` |
| **Trigger** | What starts a pipeline: a schedule, a time window, an event | The kitchen timer | `tr_tw_hourly_core` |
| **Integration runtime** | The machine and network place where activities run | The van that makes the delivery | `ir-managed-vnet`, `shir-dc-columbus` |

Two features turn 500 pipelines into one:

- **Parameters everywhere.** Linked services, datasets and pipelines all accept parameters. A dataset with `schemaName` and `tableName` parameters can point at any table on any server that the linked service can reach.
- **Expressions** (small formulas). Any property marked as dynamic content can be an expression, such as `@pipeline().parameters.tableName`, `@item().watermark_column` or `@trigger().outputs.windowStartTime`. The control plane works them out while the pipeline runs. They have no fixed types. So keep them short, and put logic in the control table or a stored procedure.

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

*Every object can take parameters. This is what makes a metadata-driven framework possible.*

**A worked example: one ERP table during a run.** The control row for `erp.inv.stock_balance` says `source_type = SqlServerOnPrem`, `database_name = ErpProd`, `integration_runtime = shir-dc-columbus`. Then:

1. The child pipeline passes `ErpProd` to the dataset.
2. The dataset passes it to `ls_erp_sqlserver`.
3. The linked service gets the password from Key Vault and connects through the SHIR.
4. The Copy activity sends its own query.

Nothing here is special to this one table.

> **Limit check:** parameters remove copies, not real differences. Two sources may need truly different behaviour, such as a different login method or a different runtime. Do not force them into one object full of `@if` expressions. Two plain objects are better. Use parameters for many *instances* of the same kind of system, not for different kinds.

**Edge cases and exceptions:**

- **The form of an expression changes the type.** `"@item().priority"` passes a number. `"@{item().priority}"` (putting a value inside text) passes text. A stored procedure that expects `int` then fails during the run, not when you publish. Use the plain form for values with a type.
- **Managed private endpoints are set per target server, not per parameter.** A parameterised Azure SQL linked service can name any server. But the Managed VNet IR can only reach servers that have an approved private endpoint. So a new server in the control table needs an endpoint request first.

### The key activities, one by one

**In plain English:** activities are the actions of a pipeline. They can read a list, loop over it, choose a path or call another pipeline. They can call a web address, wait, copy or run SQL. Eight actions are enough for almost any loading framework. Each has one habit that surprises people.

**The everyday example:** a recipe card. "For each guest, if they are vegetarian, use the other pan. Keep stirring until it is thick." The card never touches food.

Where the example is wrong: a cook can read the card again for free. In ADF, every activity run costs money, including the steps that only run the loop.

You can build almost any loading framework with eight activities. Here is what each one does, and the one problem to watch for.

**Lookup.** It runs a query or reads a file. It gives the result back to the pipeline, as `firstRow` or as a `value` array (list). The master pipeline uses it to read `etl.ingestion_control`.

It is for reading *settings*, not data. The output has a limit: documented as 5,000 rows and a few MB at the time of writing (check the current docs). If your control table grows past that, read it in pages.

Or let the Lookup call a stored procedure that returns one batch group at a time.

**ForEach.** It loops over a list (`items`) and runs its inner activities once for each item, available as `@item()`. Two settings matter:

- `isSequential`: `true` runs one item at a time, in order. Use it when order matters, or when the target cannot take work in parallel (at the same time).
- `batchCount`: when not sequential, how many loop turns run in parallel. The default is 20 and the maximum is 50 at the time of writing (check the current docs). It takes a fixed number, not an expression, so the control table cannot set it. If sources need different levels, use different ForEach activities or different child pipelines.

You cannot put a ForEach directly inside another ForEach. Put the inner loop in a child pipeline.

**If Condition.** It checks a true-or-false expression and runs one of two lists of activities. Use it for load type (full or incremental, which means only new changes), for "were there any rows?", and for handling failures.

**Execute Pipeline.** It calls another pipeline with parameters. With `waitOnCompletion: true`, the parent waits for the child and gets the child's success or failure. This lets you split work into parts, reuse them (the same child for a backfill and the nightly run) and keep them apart.

**Web.** It calls an HTTP address. Examples: a Logic App that posts to Teams, the Databricks Jobs API, or a SaaS API that needs a "start export" call. It can log in with the factory's managed identity (an identity Azure manages, with no password) to any endpoint protected by Entra ID.

For long remote work, start it with Web and check it with Until, because Web has a time limit for the reply (check the current docs).

**Until.** It loops until an expression is true, with a time limit. The usual use is polling (asking again and again): "call the SaaS export API every 60 seconds until the status is `ready`". Always set a time limit, and put a Wait inside the loop.

An Until with no Wait loops very fast and uses up paid activity runs.

**Copy.** It moves data from source to sink through an integration runtime. These settings matter for large data:

- **Source query.** Never use `SELECT *` on production. Name the columns and set a start and end for the watermark ([Chapter 2](#de-oltp-ingestion)).
- **Partitioned reads.** For big tables, Copy can split the read into parts. It splits by a range column or by the table's partitions. It reads the parts in parallel (`partitionOption`). The copy is faster, but the source gets much more load.
- **Data Integration Units (DIUs)** (units of copy power) on the Azure and Managed VNet IR, and **parallel copies**: more speed, more cost, more load on the source.
- **Fault tolerance**: skip bad rows and log them, or fail. For bronze, OmniRetail chooses to fail. A row that cannot be read means the agreed data format is broken. It is not something to ignore ([Chapter 8](#de-quality-governance)).
- **Output**: `rowsRead`, `rowsCopied`, `copyDuration`, speed and errors. Later activities can read all of these as `@activity('Copy_ToBronze').output`.

Three things set the speed of a copy, in this order:

1. The source query. An unindexed watermark column is slow with any number of DIUs.
2. The integration runtime. On a SHIR, the node's CPU usually limits speed, because the node creates the Parquet files itself.
3. The sink format.

**Script.** It runs one or more SQL statements against a database (Azure SQL, SQL Server, Snowflake, Oracle and others; check the connector list). It can return result sets. It replaces many uses of the older Stored Procedure activity, and the trick of using Lookup to run commands.

OmniRetail uses it for small control jobs. The watermark update stays in a stored procedure, so the logic has version history with the database.

The framework also uses two more activities, because they make failures honest:

- **Set Variable** saves a value during a run, such as the new watermark.
- **Fail** ends the pipeline as Failed, with a message and an error code that you choose. The 500 generated pipelines did not have this activity, and they needed it.

**A worked example: counting one hourly run.** The `hourly-core` batch group holds the 212 Azure SQL tables.

- One master run makes 1 Lookup and 1 ForEach.
- Each child makes about 7 activity runs when all goes well: two Lookups, two Set Variables, a Delete, a Copy and a stored procedure.
- That is about 1,500 activity runs an hour, and 36,000 a day, before any retry.

The old setup made two or three runs per table: a Copy, sometimes a watermark step, and the log step only on failure. So the framework uses *more* activity runs per table. The benefit is that 497 pipelines no longer need anyone to look after them.

The benefit is not a smaller bill. Counts are illustrative.

> **Limit check:** activities are for small control data: a list of tables, a status, a watermark. Sometimes an activity's output is really a dataset (thousands of rows from a Lookup, a big JSON reply from Web). Then you hit output limits, and the control plane carries data it was never built to hold. Use Copy to put the data in storage, and pass the *path* instead.

**Edge cases and exceptions:**

- **A ForEach over an empty list succeeds.** The Lookup may return no rows, because every table is turned off or the batch group name is wrong. Then the ForEach does nothing and the master reports Succeeded. Add an If Condition on `@greater(length(activity('Lookup_ControlTable').output.value), 0)`. Make it fail the run when a batch group is empty and should not be.
- **ForEach turns do not run in order** when `isSequential` is false, even if the list is sorted by priority. Priority decides who *starts* first, not who finishes first.
- **Activity retries and trigger retries add up.** Take a Copy with `retry: 2` inside a window whose trigger `retryPolicy` is 2. It can run up to nine times for one window. Let only one layer do retries.

### Dependency conditions: how a pipeline decides it failed

**In plain English:** each arrow in a pipeline says *when* the next step may run: after success, after failure, after either, or when the earlier step was skipped. The pipeline's final result comes from the last step on each branch. That rule decides whether your alert fires. For example, the copy fails, and the last step writes a log row and succeeds. Then the whole run is green.

**The everyday example:** a smoke alarm that writes in a notebook and makes no sound. When it sees smoke, it writes "smoke, 02:14" in the notebook and reports that its job is done. It is done.

Nobody wakes up. Where the example is wrong: a smoke alarm never has to decide if the fire was dealt with. ADF does decide, and it looks only at the last step on each branch.

Every arrow between activities has a condition: **Succeeded**, **Failed**, **Completed** (either one) or **Skipped**. Together they give you if-then-else and try-catch (do this, and if it fails do that) without code.

This is the rule that hurt OmniRetail. The pipeline error handling docs describe it:

- The pipeline's final status depends on its **leaf activities** (the ones with nothing after them).
- Say an activity fails, but a failure path from it runs and *succeeds*.
- If that failure path is the leaf, the pipeline is marked **Succeeded**.

This is the **try-catch** pattern, and it is meant to work this way. Sometimes you really have handled the error. But if your "handling" only writes a log row, you have turned a failure into a success.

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

*The template's error step was the leaf, and it succeeded, so the run succeeded. A Fail activity after the log step makes the result true again.*

The fixed pattern is "log, then fail again". The failure path writes its log row. Then a **Fail** activity ends the run as Failed with the first error message. Now the platform's alerts (which watch failed runs) see the failure, and the log table has the details.

**A worked example: Monday again.** Here are the 19 ERP runs under the two designs:

| | Generated template | Fixed child pipeline |
|---|---|---|
| Copy at 02:14 | Failed | Failed |
| Failure path | Log row written, Succeeded (leaf) | Log row written, then Fail activity (leaf) |
| Success path | None | `Advance_Watermark` skipped |
| Run status | **Succeeded** | **Failed**, error code `INGEST_TABLE_FAILED` |
| Metric alert on failed runs | Silent | Fires once per master run |
| Watermark | Untouched | Untouched |
| What Anita hears by 07:00 | Nothing. A green dashboard with day-old stock | That the ERP owner got an alert at about 02:20 and the reload is running |

This is the full documented rule:

1. Look at every leaf.
2. If a leaf was **skipped**, look at its parent instead.
3. The pipeline succeeds only if every activity checked this way succeeded.

This rule has a result worth knowing. In the fixed pipeline, the Copy has **both** a success path and a failure path ("do if else"). So when the Copy fails, `Advance_Watermark` is skipped. The rule then checks the failed Copy, and the run would fail even without the Fail activity.

The Fail activity is still useful. It gives a clear message and error code. And it keeps the result correct if someone later deletes the success branch. Check the error-handling page for the exact words of the rule.

> **Limit check:** a failed run tells monitoring that something is wrong. It does not tell anyone *what* is wrong or *who* owns it. A failed master run with 212 tables inside is one alert. Add the run log and the owner column (step 8) to it. Without them, you have only swapped silence for noise.

**Edge cases and exceptions:**

- **Two arrows into one activity mean AND.** An activity that depends on A *Succeeded* and B *Failed* runs only when both are true. For "if either one fails", give each its own error step. Or join them with a Completed condition and then check the statuses.
- **"Completed" does not mean "succeeded".** A step joined with Completed also runs after a failure. That is right for "log, then fail". It is wrong for "move the watermark forward".

> **Watch out!** A ForEach marks itself Failed if any turn fails, but only after *all* turns finish. Your alert fires once per master run, not once per table. So the alert must link to the run log, where each failed table is listed with its owner.

> **Mini-challenge:** suppose the contractor's template also had a success step after the Copy (a watermark update on Succeeded), as well as the log step on Failed. On Monday at 02:14, would the 19 runs still report Succeeded?
>
> <details><summary>Answer</summary>
>
> No. With both paths, the failed Copy leaves the success step **skipped**. For a skipped leaf, the documented rule checks its parent. The parent (the Copy) failed, so the run is marked Failed and Rahul's alert fires. The template had only a failure path after the Copy. So the log step was the only leaf, and its success decided the run.
>
> </details>

### Integration runtimes: Azure, Self-Hosted and Managed VNet

**In plain English:** an integration runtime is the machine that really opens the connection to a database and carries the rows. Your choice decides which network the data crosses, who patches the machine, and how fast the copy can go.

**The everyday example:** three kinds of delivery service.

- The **Azure IR** is a delivery company's van on public roads. It is always there and can reach any public address.
- The **Managed VNet IR** is the same van with a pass for private, gated areas. You get one pass for each area.
- The **Self-Hosted IR** is your own van, kept inside your own warehouse. It can reach back rooms that others cannot. You must service it and pay for it.

Where the example is wrong: your own van does not wait to be sent. It phones head office every few seconds to ask for jobs. This is why nobody needs to open the warehouse gate.

The integration runtime (IR) is where most real ADF problems happen. It decides **which network the data travels through** and **whose CPU does the work**.

| | Azure IR | Managed VNet IR | Self-Hosted IR |
|---|---|---|---|
| Runs on | Microsoft-managed machines, public network | Microsoft-managed machines inside a VNet (private network) that ADF manages for you | Your Windows machines, in your own building or in your VNet |
| Reaches | Public addresses of Azure services and the internet | Azure services through **managed private endpoints** that you approve on the target | Anything the machine can reach: local databases, file shares, private-only VNets |
| Scaling | Automatic, DIUs per copy | Automatic, DIUs per copy, with a start-up wait unless you set a time-to-live | You add nodes (for high availability and more capacity). You choose the VM size |
| Patching | Microsoft | Microsoft | You (and Windows Update, as Monday showed) |
| Good for | Public SaaS sources, storage with public addresses in dev | Private Azure SQL, PostgreSQL, Storage and Key Vault with public access off | The on-premises ERP, sources behind a firewall, private networks you can route to |
| Watch for | Data leaves through public addresses | Start-up delay for each activity. Each private endpoint needs approval on the target | With one node, one failure stops everything. The node's CPU and memory set your copy speed |

There is also an **Azure-SSIS IR** for moving old SSIS (SQL Server Integration Services) packages to Azure. OmniRetail does not use it.

The Self-Hosted IR works by **polling outwards** (the node asks for work). This is why network teams can accept it. The node calls the ADF service over HTTPS and asks for work. So nobody has to open an incoming port in the distribution centre's firewall.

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

*The SHIR asks for work. Nothing pushes work to it. This is why it passes the firewall review. It is also why a stopped node stops work without any warning.*

Month 2's fixes for the SHIR are simple and a bit boring, which is good:

- **Separate patch times.** Two nodes in one logical SHIR give high availability only if they cannot go down together. Monday showed that two nodes patched together are really one node. Patch them on different nights.
- **Limit parallel jobs.** Each node has a limit on jobs at the same time. Set it to what the ERP can handle, not what the node can handle.
- **Private path to the lake.** The SHIR writes to `stomnilakeprod` through a private endpoint. It reaches it over the company's ExpressRoute (a private line to Azure), so ERP data never crosses the public internet.

**A worked example: sizing the ERP path.** The nightly ERP batch group has 171 tables.

- Each SHIR node takes 8 jobs at once, so two healthy nodes give 16 slots.
- The ERP master's ForEach `batchCount` of 6 uses six of them.
- With one node down for patching, 8 slots remain. That is still enough for the 6 copies, so the batch finishes late but does not fail.
- With both nodes patched together, there are 0 slots while they restart, and every running copy fails.

Suresh's worst case is 6 ERP queries at once. All numbers are OmniRetail's settings from the throttling table below. The timings are illustrative.

> **Limit check:** two SHIR nodes give high availability for *new* work, not for work already running. If a node dies during a copy, that copy fails and must be retried. It does not move to the other node. The SHIR's speed is also limited by its own CPU, memory and network. So adding DIUs in the Copy settings does nothing for a SHIR copy.

**Edge cases and exceptions:**

- **Auto-update can restart the service.** The SHIR can update itself on a schedule you choose. Put that time outside the batch times too. If not, you will have Monday's outage again with a different cause.
- **Managed VNet IR slow starts.** Each activity can wait for a machine unless a time-to-live keeps it ready. For a 212-table hourly batch this is fine. For a 30-second Lookup the wait can be most of the run time.
- **A person must approve a private endpoint** on the target resource. A new Azure SQL server in the control table cannot be reached until its owner approves the managed private endpoint. So add "endpoint approved" to the checklist for new sources.

> 🔗 **Deep dive:** for the network side, private endpoints and the DNS (name lookup) that makes them work, see [Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint). For the path to the company's building, see [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) in the Azure Infrastructure track.

**Identity.** The factory has a **managed identity**. Azure SQL, PostgreSQL (with Entra authentication), ADLS Gen2 and Key Vault all accept it. So the linked services in the framework store no passwords.

The on-premises ERP cannot accept an Entra token. So the password of its read-only login is kept in **Key Vault**, and the linked service points to the secret by name. The SHIR gets it through the factory during the run.

> 🔗 **Deep dive:** See [What a managed identity really is](#sec-managed-identity/h-what-a-managed-identity-really-is) in the Security and Identity track. It explains why a managed identity is better than a connection string. It also explains how tokens reach the service.

### Which region does your integration runtime use?

An integration runtime (IR) is the compute that does the work, and compute always sits in some region. This matters when a contract says that data must stay in one country. Storage in the right country isn't enough, because data passes through the compute that moves it.

**Auto-resolve doesn't promise a place.** With the region set to auto-resolve, Azure chooses for you. For a copy, the service tries to use the region of the destination. If it can't find that region, or has no IR there, it can use another one. That may be the closest region in the same geography, or the factory's own region. Lookup, GetMetadata, Delete and similar activities run in the factory's region. Data flows on auto-resolve run there too.

So OmniRetail's UK stores could be copied by compute outside the UK, with no error at all. The run succeeds, and only the run details show where it ran.

**What to do.** Create an Azure IR with a fixed region, and name it in every linked service that touches restricted data. Choose the factory's region with the same care, because some work always runs there, and so does the factory's metadata. In a managed virtual network, an auto-resolve IR runs in the factory's region. If "same geography" isn't strict enough for the contract, write the allowed regions down and check against that list.

**How to see that it works.** Open the output of an activity run and read which integration runtime and region it used. Better, collect the run logs and raise an alert for any region outside your list. Also use Azure Policy or a pipeline check to reject new linked services that still use auto-resolve.

### Triggers: schedule, tumbling window and storage event

**In plain English:** a trigger is what starts a pipeline.

- A schedule trigger is a clock.
- A tumbling window trigger is a clock with a memory. It remembers every time slot and whether the work for that slot succeeded. For example, it knows that 03:00 is still missing.
- A storage event trigger is a doorbell that rings when a file arrives.

**The everyday example:** a food counter in a shop.

- The schedule trigger is the shop opening at 08:00, whatever happens.
- The tumbling window trigger is the ticket machine. Every ticket is served exactly once, in order if you like. A missed ticket can be called again.
- The storage event trigger is the bell on the door.

Where the example is wrong: the shop's ticket machine does not print tickets for last Tuesday. A tumbling window trigger with a start time in the past does print them, and it calls them all.

A trigger decides **when** a pipeline runs and **what it is told** about why. There are three types worth knowing well.

**Schedule trigger.** It repeats by the clock: "every day at 05:00 UTC", "every 15 minutes". It starts the run and forgets about it. It does not remember missed runs and does not load the past.

Two runs can overlap if one is slow. It is good for jobs that always handle "now" or "everything new since the watermark".

**Tumbling window trigger.** It makes a series of time windows of the same size, one after another with no gaps and no overlap, from a start time. Each window is one run, and gets `windowStartTime` and `windowEndTime`. It has state (memory): the trigger knows which windows succeeded, failed or are waiting. That gives you:

- **Backfill.** A start time in the past creates runs for every past window. This is the feature that hurt the loyalty database.
- **Retries per window.** `retryPolicy` sets how many times and how far apart the window's run is retried.
- **Concurrency.** `maxConcurrency` limits how many windows run at once (documented range 1 to 50; check the current docs).
- **Dependencies.** A window can wait for windows of another tumbling window trigger, with an offset and size. Or it can wait for the previous window of **itself** (a self-dependency), so windows finish in order.
- **Delay.** Wait a fixed time after the window closes before starting, so late data can arrive.
- **Rerun.** You can run one failed window again from the monitor, and only that window.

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

*Each window moves between a few states. A start time six months back puts thousands of windows into Queued at once. Only maxConcurrency protects your database from them.*

> **Mini-challenge:** `tr_tw_hourly_core` uses a self-dependency. On Saturday the 03:00 window fails because a source server is down for planned work. The on-call engineer is told only on Monday morning. How many windows are waiting, and what is the right fix: run all of them again, or something smaller?
>
> <details><summary>Answer</summary>
>
> From 04:00 Saturday to about 08:00 Monday is about 52 hourly windows, all waiting for the failed 03:00 window. Rerun **only** the 03:00 window from the monitor. When it succeeds, the dependency is met and the waiting windows run in order, at the trigger's `maxConcurrency`. Running everything again by hand would skip that limit.
>
> </details>

**Storage event trigger.** It fires when a blob (file) is created or deleted in a storage account. You filter by the start and end of the path. It uses Azure Event Grid, so the subscription needs the Event Grid resource provider registered.

The trigger passes `folderPath` and `fileName` to the pipeline. It suits files that arrive at any time, like the CSV files that SaaS partners send to OmniRetail.

Two warnings:

- An event can arrive more than once, so the pipeline must be idempotent (safe to run again).
- A partner may write a file in several parts, and the trigger can then fire on a half file. Agree on "write to a temporary name, then rename", or on a `_SUCCESS` marker file.

> **Try this yourself:** in a dev factory, create a pipeline that only runs a Wait activity. Add a tumbling window trigger with hourly windows, a start time 48 hours in the past and `maxConcurrency` 2. Start it. In the monitor, watch 48 windows queue and run two at a time. Make one window fail on purpose (make the Wait follow a Fail activity for one window). Then rerun just that window from the monitor.

| Need | Trigger | Why |
|---|---|---|
| "Run at 05:00 every day, process whatever is new" | Schedule | Simple. The watermark handles "new" |
| "Process each hour exactly once, in order, and let me rerun one hour" | Tumbling window with self-dependency | Window memory, retries and reruns of one window |
| "Hourly sales cube waits for hourly orders and hourly inventory" | Tumbling window with dependencies on two other tumbling windows | Dependencies are built in |
| "A partner drops a file whenever they like" | Storage event | Starts on the event, no repeated checking |
| "Reload six months" | Tumbling window **on a separate backfill path**, slowed down | A planned job, not a surprise side result |

**A worked example: the 05:00 window.** `tr_tw_hourly_core` has hourly windows, a 15-minute delay and a self-dependency (illustrative settings).

1. The window 05:00–06:00 closes at 06:00.
2. At 06:15 the delay ends, and the trigger checks that the 04:00–05:00 window succeeded.
3. It did, so the run starts with `windowStart = 05:00` and `windowEnd = 06:00`.
4. The child pipelines write into `ingest_window_end=…T06-00` folders.

If the 04:00 window had failed, the 05:00 window would stay in WaitingOnDependency. So would every window after it, until someone reruns 04:00.

> **Limit check:** a tumbling window makes sure each *window* runs until it succeeds once. It does not make sure each *row* lands in the right window. Some rows are saved late, or have a changed-at time inside a window that already ran. They are caught only because the watermark (not the window) limits the query. Windows organise work. Watermarks protect data.

**Edge cases and exceptions:**

- **Self-dependency turns one failure into a queue.** With self-dependency on, one failed window blocks every later window. That is right for loads that must be in order. It is a bad surprise at 03:00 if nobody gets an alert. Alert on windows that have waited more than an hour, not only on failures.
- **Clock changes.** Schedule triggers can follow a time zone with daylight saving (clocks move by an hour). So a "02:00 daily" run can happen twice, or not at all, on the change nights in some zones. Check the docs for your zone. Tumbling windows have a fixed size, so OmniRetail keeps them in UTC and converts the time for people.
- **Some tumbling window settings cannot change after publishing.** The docs list settings, such as the frequency and interval, that you cannot edit later (check the current list). So a change can mean a new trigger with a new start time. Treat the trigger as infrastructure with versions, not a setting to change in the portal.

### The backfill storm, in numbers

**In plain English:** a backfill means loading past data again. The danger is not the amount of work. The danger is doing it all at once. Throttling (slowing on purpose) means that before you press start, you decide how much load the source can take. Then you set every layer so it cannot go over that.

"But 50 is a small number," says Rahul.

"Once, yes," says Suresh. "I got it from 64 triggers in the same minute."

**The everyday example:** a dam. If you open every gate at once, the village floods. If you open four, the same water passes over one night and nobody notices.

Where the example is wrong: a dam has one set of gates. ADF has five (trigger, pipeline, loop, copy and runtime), and their effects multiply. They do not just add up.

Here is Tuesday as the database saw it, and the same backfill with limits. The numbers are illustrative.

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

*A limited backfill takes more hours, but puts much less load on the source. The spare capacity of the source database sets the speed, not ADF's maximum values.*

> **Mini-challenge:** Suresh says the loyalty replica (read-only copy) can take 40 queries at once. Nisha wants a faster backfill. She suggests raising the backfill trigger's `maxConcurrency` from 4 to 8, with ForEach `batchCount` 8 and reads split two ways. Do you approve or reject?
>
> <details><summary>Answer</summary>
>
> Reject it as it is. 8 windows × 8 tables × 2 parts = 128 queries at once. That is more than three times Suresh's limit. Choices that stay under 40:
>
> - `maxConcurrency` 4 with `batchCount` 5 and no splitting (20 queries);
> - or `maxConcurrency` 2 with `batchCount` 8 and two-way reads (32 queries).
>
> Even better, use daily windows: 24 times fewer runs, with no extra load.
>
> </details>

You must limit **every layer**, because the parallel counts multiply:

| Layer | Setting | OmniRetail value |
|---|---|---|
| Trigger | `maxConcurrency` on the tumbling window trigger | 1 to 2 for normal hourly triggers; 4 on the backfill trigger |
| Pipeline | Pipeline-level `concurrency` (extra runs wait in a queue) | 2 on `pl_ingest_master` |
| Loop | ForEach `batchCount` | 20 for Azure SQL, 8 for PostgreSQL, 6 for the ERP |
| Copy | DIUs and parallel copies; partitioned reads | Limited per source in the control table |
| Runtime | SHIR concurrent jobs per node | 8 per node |
| Source | Read-only copy, connection limits, resource limits | Loyalty reads go to a read replica |

Multiply the values in the right-hand column to get the real worst case: 4 windows × 8 tables × parallel reads per table. If the result is more than Suresh says the source can take, change one of the numbers before the backfill starts.

**A worked example: checking Tuesday's numbers.**

- 180 days × 24 hours = 4,320 windows per trigger. This is the "about 4,300" in the story.
- 64 triggers × 4,320 windows = 276,480 runs to do. This is the "276,000 runs" in the review.
- 64 triggers × `maxConcurrency` 50 = 3,200 runs allowed at once, each opening at least one connection.

The limited design has **one** backfill trigger for the whole loyalty batch group, not 64. So the worst case is 4 windows × 8 tables = 32 copies at once, or 64 if each copy splits its read in two.

Suresh says his read replica can easily take this (his estimate), so the backfill runs. Peak connections fall 100 times, for a few more hours of running.

> **Limit check:** throttling limits the *speed*, not the *total*. 276,000 hourly windows are still 276,000 pipeline runs of activity runs, at any level of parallel work. Where you can, use bigger windows on the backfill trigger (daily, or one window per month). This cuts the number of runs by 24 times or more, and the source does not work harder.

**Edge cases and exceptions:**

- **The smallest limit wins, and this can surprise you.** Say the backfill trigger calls a master whose pipeline-level `concurrency` is 2. Then the trigger's `maxConcurrency` of 4 does not matter: two windows run and two wait. Work out the real number from every layer, not only the one you changed.
- **Waiting runs still count towards limits.** Thousands of queued pipeline runs can hit per-factory limits and delay other pipelines. Give the backfill an `endTime`, so it cannot queue all of history.

### The critical path of a nightly batch

The **critical path** is the longest chain of jobs that must run one after another. The batch can't finish sooner than this chain. A faster job that isn't on the chain changes nothing about the finish time.

Teams often miss it, because each team sees only its own jobs. The chain crosses pipelines, schedulers and owners. Waiting time hides in the gaps: a sensor that checks for a file every ten minutes, or a fixed start time with a safety margin.

**How to find it.** Collect the start time, end time and dependencies of every job from several weeks of run logs. Walk backwards from the last job, each time taking the parent that finished last. Use slow runs as well as typical ones, such as the time that 9 runs in 10 stay under. Averages hide the nights that miss the deadline.

**Split fixed time from growing time.** Suppose OmniRetail's load takes 2 hours on a normal night and 3 hours with twice the data (for illustration). Then about 1 hour grows with volume and 1 hour is fixed. A bigger cluster helps only the growing part.

The fix depends on what you find on the chain:

| On the chain | Fix |
|---|---|
| Steps that don't need each other | Run them side by side |
| Start by the clock | Start when the parent finishes |
| Reading all history every night | Process only what changed |
| Cluster start-up for every step | Reuse compute across steps |

**How to see that it works.** Measure the chain again after each change, because a different chain may now be the longest. Then watch the margin: the deadline minus the finish time, night by night. Raise an alert when the margin shrinks, not only when the deadline is missed.

### Many small data flows and the cluster start time

A Mapping Data Flow runs on a Spark cluster. By default, each data flow activity starts a new cluster, and a cold start takes a few minutes. For a small table, the start can be much longer than the work.

Think of starting a lorry to carry one letter, sixty times.

Here is a sum, with numbers for illustration. Sixty flows each need 4 minutes to start and 30 seconds of work. That is 270 minutes of cluster time for 30 minutes of work.

You have these choices:

| Choice | Fits when | Watch out |
|---|---|---|
| **Time to live** (TTL) keeps the cluster ready | Flows run one after another | You pay while it waits |
| One flow handles many tables | Tables follow the same rules | One failure affects more tables |
| Use Copy instead | No rows need to change shape | No joins or clean-up |
| A Databricks or SQL job | Logic belongs in code | Another job to run |

TTL needs your own Azure integration runtime, because the default auto-resolve runtime doesn't offer it. One warm cluster runs only one job at a time. If two flows start together, the second starts its own cluster. So TTL helps a chain much more than a wide parallel loop.

Measure before you change anything. Open the monitoring view and compare cluster start time with transform time. Then try TTL on a short chain, and check both the finish time and the bill.

The mistake is to buy a bigger cluster. It doesn't remove the start time.

## Boundaries, trade-offs and anti-patterns

The new framework works, so everybody now wants to use it for everything. That's the right moment to say no to some of it.

### When to use it

**In plain English:** ADF is very good at reliably moving many similar tables from many places, especially places behind firewalls. It is bad as a tool for heavy data changes or for real-time work.

"Can it also show the stock of each shop on the website?" asks Vikram. "Thirty seconds after a sale?"

"You have a very good moving van," you say. "It carries 500 homes a night, also from houses with a difficult back door. You're asking it to be an ambulance."

One thing is different from a real van. Moving companies charge per job. ADF charges per activity run and per amount of data moved. So a framework that does many small steps per table costs more per table than you would guess from the data size.

ADF with the metadata-driven pattern is worth using when:

- **You move data from many structured sources into a lake or warehouse.** A control table is made for hundreds of tables that load the same way. They load full or incremental, as Parquet into bronze.
- **Sources are behind firewalls or private endpoints.** The Self-Hosted and Managed VNet runtimes connect without incoming firewall rules.
- **You need a large set of ready-made connectors:** SaaS APIs, SFTP, Oracle, SAP, other clouds.
- **The team works mainly on Azure and wants a managed service.** Monitoring, retries, alerts and RBAC (access by role) are built in. Git and ARM deployment come free.

**A worked example: three requests in one week.** Vikram's question is one of three in month 2. Decide each one yourself before you read the answer.

1. Load the 171 ERP tables every night from behind the distribution centre's firewall. Every point above applies, so use ADF with the SHIR.
2. Show shop stock on the website within 30 seconds of a sale. That is streaming (the first point below). It goes to CDC and Structured Streaming in [Chapter 5](#de-delta-streaming).
3. Load a new marketing SaaS feed into OneLake for analysts, with no private network. Use a Fabric Copy job, because it is new work and nothing stops you.

> **Why Data Factory, and not Azure Functions?** 171 ERP tables load the same way every night, from behind a firewall. Data Factory brings the copy, the retries and the runtime inside the building. With Functions, you'd write each of these yourself. A long copy is also a risk there: during a platform update, a running function has only 10 minutes to finish. **I'd change when** the work is small and starts from an event. [Limits of Functions](#why-functions/h-functions-or-a-container-apps-job)

### When NOT to use it

- **Heavy transformation.** Big joins, SCD2 merges and deduplication belong in Spark or SQL. Use ADF to call them, not to be them.
- **Delays under a minute, or streaming.** ADF is a batch tool (it works in groups, on a schedule). For data only seconds old, use CDC into Event Hubs, then Structured Streaming or Fabric Eventstreams ([Chapter 5](#de-delta-streaming)).
- **New work on Fabric.** Microsoft recommends Fabric Data Factory for new work. If OneLake is your lake and Fabric is your platform, start there (see the comparison below).
- **DAGs written as code, with many tests.** A Python team that wants local development and asset lineage (where data came from) has other options. It will be happier with Airflow 3 or Dagster.
- **Pipelines that are all Databricks.** Say every step is a notebook, a SQL task or a Lakeflow pipeline. Lakeflow Jobs can run them directly, with table-update and file-arrival triggers. Adding ADF only adds one more step.

> **Limit check:** "do not use ADF for heavy data changes" does not mean ADF cannot *start* them. It is fine to call a Databricks job from ADF when it is one step in a longer flow that ADF already runs. The bad pattern is the opposite: rewriting a Spark job's logic as ADF activities.

**Edge cases and exceptions:**

- **Fake real-time.** A schedule trigger every 5 minutes looks like streaming until each run takes 6 minutes. Then runs overlap, watermarks race each other and costs rise. If data must be less than about 15 minutes old (an illustrative limit), design for streaming.
- **Simple renames and type changes are fine in Copy.** The line is crossed at joins, totals and removing duplicates.

### Hard boundaries and costs

The numbers here are documented limits at the time of writing. Check the current docs before you design around them. The last row is the one that people forget. For example, on Monday both SHIR nodes restarted together, and the plan for their updates was OmniRetail's own job.

| Boundary | What it means for design |
|---|---|
| Lookup output is limited (rows and size) | Keep the control table query to one batch group, or read it in pages |
| ForEach `batchCount` default 20, maximum 50, fixed number only | Different parallel levels per source need separate loops or child pipelines |
| Per-factory resource limits (pipelines, runs at once, activities per pipeline) | One factory with 500 copied pipelines is close to difficult. One framework is not |
| Tumbling window `maxConcurrency` 1 to 50 | You must slow backfills on purpose |
| Activity runs are billed | Every Lookup, Set Variable and Until turn is an activity run. Fast polling loops cost money |
| Managed VNet IR start-up wait | Activities can wait minutes for a machine unless a time-to-live keeps it ready, and you pay for that |
| SHIR is your server | Patching, high availability, sizing and certificates are your job |

**What you pay for (no prices).** ADF bills for:

- activity runs;
- data movement (DIU-hours, or a smaller charge on the SHIR);
- Mapping Data Flow cluster time;
- pipelines that are not in use.

"So even looking costs money?" asks Seema.

"Every look is an activity run," you say. "A loop that asks 'ready?' each second is an expensive way to be impatient."

The framework has fewer pipelines but more activity runs per table. So Seema, the FinOps analyst (FinOps means managing cloud cost), tracks the cost per table loaded. The wider FinOps topic is in [Chapter 8](#de-quality-governance) and in the [FinOps chapter](#ea-finops) of the Enterprise Architecture track.

> **Mini-challenge:** Seema sees an Until loop in one SaaS child pipeline. It checks an export API with a 1-second Wait and a 2-hour time limit. The export usually takes 40 minutes. About how many activity runs does one export use, and what would you change?
>
> <details><summary>Answer</summary>
>
> Each turn runs at least the Web call and the Wait. So that is about 2 activity runs per second for 2,400 seconds: about 4,800 activity runs for one export, every night, for each feed. Change the Wait to 60 seconds (about 80 runs). Even better, have the SaaS platform call you back with a webhook (an automatic HTTP message) when the export is ready, if it can.
>
> </details>

### Anti-patterns OmniRetail retired

| Anti-pattern | Why it hurts | Replacement |
|---|---|---|
| One pipeline per table | 500 places to fix every bug | One child pipeline, one control table |
| "Log on failure" as the leaf | Failures report success. Alerts never fire | Log, then a Fail activity |
| Watermark updated before the copy | A failed copy skips data for ever | Update only on the Copy's success path, in the same transaction as the run log |
| Passwords in linked services | Secrets sit in ARM templates and on screen | Managed identity. Key Vault for the ERP login |
| SHIR nodes in one patch group | Windows Update causes an outage | Two nodes, patched on different nights |

> **Mini-challenge:** find the bad pattern. A new pipeline, `pl_ingest_promo_codes`, calls `etl.advance_watermark` on the **Completed** condition after the Copy, "so the watermark always stays current". What goes wrong, and when?
>
> <details><summary>Answer</summary>
>
> Completed also fires after a failure. The first time the Copy fails, the watermark moves past rows that were never loaded. The next run starts after them. So those promo-code rows are skipped for ever, with no warning. This is "watermark updated before the copy" again, with a different arrow. The watermark step must follow **Succeeded** only.
>
> </details>

> **Interview tip:** the question is "how would you load 500 tables with ADF?" The weak answer is "a pipeline per table, made by a script". The strong answer:
>
> - starts with the control table's columns;
> - explains where the watermark is stored and when it moves;
> - names the parallel limits at each layer;
> - ends with how a failed table reaches a person.

## Tool and architecture showdown

Is ADF still the right tool? You'll hear "it's dead" and "it's fine". Neither is true.

### ADF's status in 2026, and the Fabric path

**In plain English:** ADF is not going away. But Microsoft no longer wants new work to start there. Fabric Data Factory, built into Fabric, comes after it. For a system you already have, the question is not "when must we leave?". It is "what would make leaving cheap, and what still stops us?"

**The everyday example:** a car model that is still made, repaired and sold, while the shop puts the new model at the front door. Nobody forces you to change cars. But new features come to the new model first. One day the dealer stops keeping your spare parts.

ADF is a current, documented and supported Azure service. Microsoft has not announced that ADF will be retired. What changed is Microsoft's advice. The ADF introduction page now calls **Fabric Data Factory the next generation of Azure Data Factory**. It says new users should start with Fabric, and that existing work can be upgraded.

Fabric Data Factory is not just ADF with a new look. It is a set of items inside a Fabric workspace, running on Fabric capacity (the computing power you buy for Fabric):

- **Pipelines**, much like ADF's, with **no publish step and no datasets**.
- **Dataflow Gen2**, built on Power Query (a data shaping tool). Every new item has had Git support since April 2026.
- **Copy job**: full, watermark-incremental and CDC modes. It can write by append, overwrite, merge or SCD Type 2 (keeps history). CDC and SCD Type 2 are GA (generally available, fully released) since September 2026.
- **Apache Airflow job**, **dbt job** (GA since September 2026) and **mirroring** (a live copy) into OneLake.

This is how ADF ideas match Fabric ideas, from Microsoft's comparison page:

| ADF concept | In Fabric Data Factory | Notes |
|---|---|---|
| Linked service | Connection | Set up once, shared |
| Dataset | Not needed | You set source and sink on the activity |
| Publish | Not needed | Items save directly. Git and deployment pipelines move them between stages |
| Global parameters | Variable libraries | One value per stage |
| Azure IR, auto-resolve IR | Not needed | Fabric runs it |
| Self-Hosted IR | On-premises data gateway | Windows only, no containers, up to 10 nodes |
| Managed VNet IR | Virtual network (VNet) data gateway, set up in your VNet | Managed VNets and private endpoints in Fabric Data Factory are listed as "to be determined" |
| Mapping Data Flows | Dataflow Gen2 with "MDF transforms" (run on Spark, GA) | An upgrade tool converts suitable pipelines when you start it. Check the upgrade guide |
| ADF Change Data Capture items | Copy job | CDC mode |
| Azure Synapse Link | Mirroring | |
| SSIS | No equivalent yet | "To be determined" |
| Activities | About 90% available | Check the comparison page for the ones you use |

The **migration tools** (tools to move across), as documented:

1. **Mount an existing ADF in Fabric.** You can bring a factory into a Fabric workspace, and see and run its pipelines from there, before you convert anything.
2. **A checking tool (preview)** that reports which pipelines and activities convert without problems and which need work.
3. **A PowerShell migration module** that converts ADF pipelines into Fabric pipelines (shape only — check the current docs for the module name and commands).
4. **The migration assistant for ADF and Synapse**, in public preview since FabCon in March 2026. It covers pipelines, Spark pools and notebooks. "Guided modernisation from ADF and Synapse" was announced in September 2026.
5. **Automatic upgrade of Mapping Data Flows** to Dataflow Gen2 MDF transforms, for suitable pipelines.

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

*Moving happens in steps, not one jump: mount, check, convert what is easy, and keep a dated list of what stops you.*

**OmniRetail's decision.** OmniRetail uses Fabric for Power BI and analysts' work. But the loading framework needs managed private endpoints to Azure SQL and PostgreSQL. These are still "to be determined" in Fabric Data Factory. So:

- **Now:** rebuild loading as a metadata-driven framework **in ADF**. Write it so that the logic is in the control table, not in the pipelines. Then a later move means converting three pipelines, not 500.
- **Each quarter:** run the checking tool again, and check the comparison page for network features.
- **New SaaS and file feeds** that need no private network go straight to **Fabric Copy jobs**.

> **Limit check:** "about 90% of activities available" on the comparison page is a count. It does not promise anything about *your* system. The 10% you use most may be in the missing part. Run the checking tool on your factory before you give any migration percentage to the senior group that decides.

**Edge cases and exceptions:**

- **Mounting is not moving.** A mounted factory still runs as ADF, is billed as ADF and has ADF's features. It lets you view it and get ready. It does not convert it.
- **Global parameters and ARM parameter files do not match one-to-one.** They become variable libraries, which handle stages in their own way. Plan the parameter mapping as a separate task.

### The Airflow situation in late 2026

**In plain English:** Airflow 2 no longer gets fixes. Microsoft has two managed ways to run Airflow on Azure. One is closed to new users, and the other is still on Airflow 2. So anyone with Airflow 2 DAGs must choose: move to Airflow 3, keep running a version with no support, or move the work somewhere else.

Airflow is the most widely used open-source orchestrator. In 2026 its version numbers matter more than usual.

- **Airflow 3.0** was released on 22 April 2025. The latest line is **3.4** (3.4.0 came out on 6 November 2026). Airflow 3 added:
  - **Assets** (named data outputs) and scheduling that reacts to events;
  - **DAG versioning**;
  - the Task SDK (tasks no longer touch the metadata database);
  - **backfills run by the scheduler**.

  SLAs became Deadline Alerts, and `catchup_by_default` is now False.
- **Airflow 2 is end of life**: limited maintenance from 22 October 2025, end of life (EOL) on 22 April 2026, last release 2.11.2.
- **ADF's Workflow Orchestration Manager** takes no new instances since 1 January 2026. Microsoft advised moving to Fabric's Apache Airflow job by 31 December 2025.
- **Fabric's Apache Airflow job** lists only **Airflow 2.10.5** on its concepts page (June 2026), and does not support private networks. The sources for this chapter do not confirm whether it supports Airflow 3 yet. Check the current docs before you plan a move.

So OmniRetail had these honest choices for its 14 DAGs:

- move to Fabric and stay on an end-of-life Airflow version for now;
- run Airflow 3 itself (on AKS, or through another company's managed service) and do the upgrade work;
- or stop using Airflow for these jobs.

Nine of the 14 DAGs only ran Databricks notebooks one after another. Five collected data from SaaS APIs. You will see the choice below.

> **Limit check:** moving Airflow 2 DAGs to Airflow 3 is not a simple version change.
>
> - Tasks no longer touch the metadata database directly.
> - SLAs became Deadline Alerts.
> - `catchup_by_default` changed to False. So a DAG that depended on catch-up stops loading missed runs, with no warning.
>
> Review every DAG.

**Edge cases and exceptions:**

- **"It still runs" is not a plan.** An end-of-life Airflow 2 environment can keep running for months. The risk is the day a security fix or a provider package (add-on) needs a newer core, and there is none.
- **Provider packages change on their own schedule.** Fix their versions and test upgrades in a copy of the environment.

### Choosing an orchestrator

"Airflow 3," says Nisha. "Everything is code, and we can test it."

"And who repairs it on Sunday morning?" asks Rahul. He knows that phone.

Both are right, and they look at different rows. Nisha reads "Testing and local development". Rahul reads "Running effort". Decide which row hurts your team more, and start there:

| | ADF | Fabric Data Factory | Lakeflow Jobs (formerly Databricks Jobs) | Airflow 3 | Dagster |
|---|---|---|---|---|---|
| **Status in late 2026** | Supported; not the recommended start for new work | Microsoft's recommended path for new work | Current; part of Databricks' Lakeflow | 3.4; Airflow 2 EOL | 1.13.x; Dagster+ hosted option |
| **Where it runs** | Azure managed service plus your SHIRs | Fabric capacity plus gateways | Databricks workspace | Run yourself or a managed service | Run yourself, Dagster+ Hybrid or Serverless |
| **How you write it** | Visual designer, JSON in Git | Visual designer, items in Git | Screen, YAML bundles, API | Python (and, from 3.4, Dags imported from TypeScript, Go, Java or YAML) | Python assets, YAML components |
| **How to think of it** | Pipelines of activities | Pipelines, Copy jobs, dataflows | Jobs of tasks over Databricks assets | Dags of tasks, plus Assets | Data assets described in code, and their lineage |
| **Triggers** | Schedule, tumbling window, storage and custom events | Schedules and events (check the current docs) | Scheduled, table update, file arrival, continuous, manual (GA); job completion and model update (Beta) | Cron, asset-driven, event watchers | Schedules, sensors, asset-driven automation |
| **Backfill** | Tumbling windows; rerun per window | Check the current docs | Repair and rerun; parameters | Backfills run by the scheduler, from screen or API | Partitioned assets with backfills |
| **Local and private sources** | Strong: SHIR, Managed VNet | Gateway; managed private endpoints TBD | Through Lakeflow Connect, with networking you set up | Anything your workers can reach | Anything your code can reach |
| **Range of connectors** | Very wide, no code | Wide, no code | Lakeflow Connect managed connectors | Provider packages, code | Integrations, code |
| **Testing and local development** | Weak | Weak | Medium (bundles, notebooks) | Good | Very good |
| **Lineage** | Send to outside catalogues | OneLake catalog | Unity Catalog lineage, automatic | OpenLineage provider | Built-in asset lineage |
| **Running effort** | Low, plus SHIR | Low, plus gateway | Low | High if you run it, medium if managed | Medium; low on Dagster+ |
| **Best for** | Azure loading at large scale, mixed cloud and local sources, existing systems | Platforms built around Fabric, new work on OneLake | Everything that runs on Databricks | Teams who write code and connect many systems on many platforms | Data teams who think in assets and test a lot |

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

*Nothing is free. The power of writing code costs you either operations work or a vendor bill.*

This decision path fits most Azure data teams:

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

*Start from where the work runs and who writes it, not from the tool you used last.*

**In plain English:** there is no best orchestrator, only the best one for each layer. Ask:

- Where does the work run?
- Who writes the pipelines?
- How private are the sources?
- Who will be on call for the tool itself?

**A worked example: the 14 DAGs through the decision path.**

- The nine notebook DAGs: "Do all steps run on Databricks?" Yes, so use Lakeflow Jobs.
- The five SaaS loads: they are not on Databricks. The platform does not load only through Fabric. The team is not a code-first team with many systems. The answer is "Azure ingestion", so use ADF child pipelines driven by the control table.

Fourteen DAGs, two answers, no Airflow.

> **Limit check:** the decision path is a starting point for teams that work mainly on Azure. A company with many clouds, many non-Microsoft systems and strong Python testing may choose Airflow 3 or Dagster for everything, and be right. Write down *why* you chose.

**Edge cases and exceptions:**

- **Two orchestrators, one chain.** ADF puts down a file and Lakeflow Jobs changes it. Neither tool sees the whole chain. So check freshness from end to end (step 8's SLA query, extended to silver and gold) outside both tools.
- **Event triggers can fire twice** for one change. So every later job must be idempotent, as [Chapter 1](#de-elt-medallion) requires.

**What OmniRetail chose:**

- **Loading** the 500 tables: ADF, metadata-driven, on Managed VNet and Self-Hosted IRs. Fabric Copy jobs for new SaaS feeds.
- **Changing the data** (bronze to silver to gold): **Lakeflow Jobs** in Databricks. They start on **file arrival** in the bronze folders or on a **table update** in bronze tables. So ADF and Databricks are linked by data, not by a direct call ([Chapter 4](#de-spark-internals) and [Chapter 5](#de-delta-streaming)).
- **The 14 Airflow DAGs:** the nine notebook DAGs became Lakeflow Jobs. The five SaaS loads became ADF child pipelines using the same control table. The Managed Airflow environment was removed before it could fail. No Airflow 2 is left anywhere.
- **Look again** at Airflow 3 or Dagster if the number of non-Azure systems grows, or if the team's Python testing needs more than ADF and Jobs offer.

> **Watch out!** "Let's put everything in one orchestrator" sounds neat but usually is not. Use one orchestrator **per layer**, with **hand-offs through data** (a file lands, a table updates). This is better than one orchestrator that must reach into every system with logins and polling loops.

> **Mini-challenge:** Nikhil's chatbot team needs a nightly job. It reads the gold product table in Databricks, calls an embedding API (turns text into numbers), and writes to a vector index (a search index over those numbers). Every step is a Databricks notebook. A colleague wants to add it to ADF "so everything is in one monitor". Which orchestrator do you use, and what one risk do you check?
>
> <details><summary>Answer</summary>
>
> Lakeflow Jobs. Every step runs on Databricks, so ADF only adds one more step and a second place to look when it fails. Start it on a table update of the gold product table. The risk to check is the one in this section's edge cases. A table-update trigger can fire more than once. So the embedding step must be idempotent (using content hashing, as [Chapter 7](#de-vector-pipelines) builds). If not, a second fire embeds everything again and bills you again.
>
> </details>

### Moving off a retiring compute type with parity tests

A **retirement** means that a service or size will stop working on a set date. For example, Memory Optimized data flow compute in Data Factory retires on 2027-04-01. The tempting plan is one rule for everything: move it all to the same new target. That fails when the workloads aren't alike.

Start with a list of every job that uses the old compute, with its size, run time, cost and owner. Then decide job by job. Many jobs copied a setting from a neighbour and never needed it, so the smallest standard target is fine. A few really do need the memory, for example for a large join. Those may need more cores, a changed query or a different engine. Check the limits of each target before you choose it.

A **parity test** proves that the new version gives the same result as the old one:

1. Freeze one input, so both versions read exactly the same data.
2. Run old and new into separate output tables.
3. Compare row counts, sums of the money columns and the keys that exist on one side only.
4. Compare the other columns, for example with a hash (fingerprint) for each row.
5. Compare run time and cost too.

Choose inputs that hurt: a month end, a day with late rows, and empty values. A quiet Tuesday proves very little.

**How to see that it works.** Move in small waves, the least risky jobs first. Keep the old setting ready until a job has passed a few real runs, but never past the retirement date. Track the count of jobs still on the old compute, and aim to reach zero weeks before that date.

## Production code and pipeline blueprints

Five hundred pipelines become three. While you read the code, look for one thing: where does a table's name stand? Not in the pipeline. It stands in a row.

> [!TIP]
> Add a new table with one row in the control table. You don't need a new pipeline.

This is the framework OmniRetail has run since month 2. It has:

- three pipelines (`pl_ingest_master`, `pl_ingest_table` and a small `pl_alert`);
- three control tables in Azure SQL;
- four linked services and three datasets;
- a few triggers.

It loads the 500 tables. Adding table 501 is one `INSERT`.

Property names and API shapes below follow the documented ADF JSON. Where a property is newer or easy to get wrong, it is marked **shape only — check the current docs**.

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

*One trigger, one master, one child. Every table takes the same path, and every path ends in the run log.*

### 1. The control tables (T-SQL, Azure SQL)

The control database is a small Azure SQL database, `sqldb-omni-etl`, owned by the data platform team. Only the deployment pipeline and the platform team's Entra group can write to it. [Chapter 1](#de-elt-medallion) created `etl.watermarks` and `etl.run_log` for a single source.

[Chapter 2](#de-oltp-ingestion) gave a first outline of `etl.ingestion_control` with its `load_pattern` column. These are the full definitions the framework runs on.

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

*Three tables: what to load, how far you have loaded, and what happened each time.*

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

- `column_list` cannot be `*`. That check rule is a very cheap data contract (an agreed data shape). A new source column does not arrive without notice. A removed column makes the copy fail loudly.
- `owner` is `NOT NULL`, and the alert in step 8 reads it. A table with no owner does not load.
- `load_pattern` uses Chapter 2's five values. ADF handles `full`, `watermark`, `change_tracking` and `cdc`. The `logical_replication` rows (the loyalty tables) are streamed by Debezium (a change-reading tool) into Event Hubs. They are listed here only so the list of sources is complete.
- `run_id` is the **child** pipeline's RunId, so each table load has its own log row. `logical_key` names the *work* (source plus window), as Chapter 1 advises.

### 2. Seeding the control table

The 500 rows were created once from the source catalogues (the databases' own table lists), then reviewed. For Azure SQL sources:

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

In the review, owners fill in `owner`, `key_columns`, `sla_minutes` and `downstream_consumers`. The DBA confirms the load pattern. This review found the 31 tables with no usable watermark column.

They became `full` (small tables) or `change_tracking` and `cdc` ([Chapter 2](#de-oltp-ingestion)). The same pull request adds the starting row in `etl.watermarks` for each incremental source. So the framework never has to guess where a first load starts.

### 3. Linked services with managed identity

There is one linked service for each *kind* of system, with the server and database as parameters. Shape only — the Azure SQL linked service has a newer version with `server`, `database` and `authenticationType` properties. Check the current docs for the exact names.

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

With no login properties, the ADLS Gen2 linked service logs in as the factory's system-assigned managed identity. That identity has the **Storage Blob Data Contributor** role on the `bronze` container only (see the Bicep in step 9).

The on-premises ERP cannot accept an Entra token. So the password of its read-only login comes from Key Vault during the run:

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

Two source datasets (Azure SQL and SQL Server) and one sink dataset serve all 500 tables. The source table name is a parameter. In practice the Copy activity uses a **query**, so the dataset only gives the connection.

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

The framework fixes the bronze folder layout, so every table lands the same way:

```text
bronze/<target_path>/
  ingest_window_end=<yyyy-MM-ddTHH-mm>/
    part-<pipeline_run_id>.parquet
```

The window end in the path makes reruns **idempotent**. A rerun of a window writes into the same folder. The child pipeline first deletes what is in the folder (a Delete activity), so a retry replaces files and does not duplicate them.

Later, Databricks reads each window folder once, as [Chapter 1](#de-elt-medallion) explains for the bronze layer.

> 🔗 **Deep dive:** why "safe to repeat" matters more than "exactly once" is covered in [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless) in the Messaging track.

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

- `tableRow` passes the whole control row to the child as one object. Adding a control column does not change the master.
- The ForEach body is shown with one Execute Pipeline. In production it is a Switch (a many-way choice) on `load_pattern` (step 6).
- `batchCount: 20` is a fixed number. For the PostgreSQL and ERP batch groups, OmniRetail uses copies of this master with `batchCount` 8 and 6. That is three master pipelines in total, chosen by trigger, not 500.
- The failure path sends an alert **and then fails**. `Alert_BatchFailed` is joined to `Fail_Batch` with `Completed`. So even if the alert itself fails, the run is still marked Failed.
- `"concurrency": 2` at pipeline level means a third run of the same master waits in a queue. It does not add more load on the sources.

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

This listing shows the `full` and `watermark` patterns on Azure SQL. In the real master, the ForEach body is a **Switch** on `@item().load_pattern`. Its cases call this pipeline or one of its twins:

- `pl_ingest_table_ct` and `pl_ingest_table_cdc` run Chapter 2's Change Tracking and CDC queries. They are limited by version or LSN (log position number) and not by time.
- The ERP twins run through `shir-dc-columbus`.

CI (automatic build) creates the twins from one template, so they cannot become different. Every Copy adds `_run_id`, `_source_name` and `_ingested_at`. These are the lineage columns that [Chapter 1](#de-elt-medallion) requires on every bronze row.

> **Watch out!** Read the new high watermark **before** the copy. The copy reads `> old AND <= new`. If you read `MAX()` after the copy, or copy with only `> old`, you lose rows saved during the copy. [Chapter 2](#de-oltp-ingestion) explains why. It also explains why long transactions can still save rows "in the past" on some sources. Then you need Change Tracking or CDC instead.

### 7. Watermark and run-log procedures (T-SQL)

The watermark moves **only** in `etl.advance_watermark`. It moves in the **same transaction** as the run-log update, as in Chapter 1. If the procedure fails, neither changes.

The next run then loads the same range into the same window folder, which is idempotent. This is Chapter 1's procedure made more general: the value is a string, and the check that only allows forward moves compares window ends.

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

Chapter 1's check compared times (`last_value <= @new_value`). Now `last_value` is text that can hold a time, a CT version or an LSN. Comparing it as text is not safe. So the framework compares **window ends** instead. The value itself is only formatted by the source (style 126 for `datetime2`) and only compared by the source in the next query.

> **Mini-challenge:** a table's copy succeeds, but `etl.advance_watermark` times out because the control database is under maintenance. The run is marked Failed. What happens on the next run? Is any data lost or duplicated in bronze?
>
> <details><summary>Answer</summary>
>
> The watermark did not move, because the procedure's transaction was never saved. A rerun of the same window reads the same `> old AND <= new` range. `Delete_WindowFolder` removes the earlier files first, so bronze ends with one copy.
>
> But the next *later* window may run first. It reads from the old watermark up to its own new high value. So it reads the earlier range again, into its own folder. Those rows are now in two window folders.
>
> This is why silver loads from bronze with an idempotent `MERGE` on `key_columns` ([Chapter 1](#de-elt-medallion)). No data is lost. Duplicates are possible across windows, and the next layer removes them.
>
> </details>

### 8. Alerting that reaches a person

"Why three alarms?" asks Anita. "Isn't one enough?"

"The first one hears a job that fails. The second one finds the right person. And the third one looks at how old the data is."

"Also when everything is green?"

"Then most of all."

**Layer 1: the failure is real.** Every failure path ends in a Fail activity, so ADF's own metrics count it. An Azure Monitor metric alert on **failed pipeline runs** for the factory fires within minutes. It goes to the on-call channel.

**Layer 2: the alert names an owner.** For the master run, `pl_alert` reads the failed rows from `etl.run_log` and matches them to `owner`. It then calls a Logic App (a low-code automation) with the factory's managed identity.

The Logic App posts one message to each owner, with the table names, errors and a link to the run.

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

Shape only — the Logic App URL and the MSI (managed identity) audience depend on how the Logic App's trigger is protected. Check the current docs.

**Layer 3: check how fresh the data is, not only failures.** A pipeline that never starts (a disabled trigger, a stuck SHIR) makes no failure. So a scheduled query compares the run log with each table's SLA.

Azure Monitor alerts on tables that are too old. ADF's diagnostic settings send pipeline, activity and trigger runs to Log Analytics (Azure's log store). The `ADFPipelineRun` and `ADFActivityRun` tables keep them there.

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

> **Key idea:** **any one** of the three layers would have caught Monday's problem. The first needed the Fail activity. The second needed an owner column. The third needed only the SLA. Freshness alerts are very cheap protection in data engineering, because they catch failures that never show as failures.

Observability means seeing what a system is doing. The full topic is in the [Observability and SRE track](#sre-story). It covers SLOs (service level objectives, targets) for data and error budgets for pipelines.

### 9. Triggers: hourly, nightly, backfill and file arrival

**Hourly core loads** run one window at a time, in order, with retries and a delay for late saves:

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

**The backfill path.** A backfill never changes the start time of a production trigger. It uses a separate trigger that points to a separate batch group (`backfill-loyalty`). The control rows of that group send reads to the PostgreSQL read replica. It has low parallel work and a fixed end time:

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

Three choices control the storm: **daily** windows (180 runs, not 4,320), **`maxConcurrency` 4**, and `batchCount` 8 against a **read replica**. Suresh approves the numbers first. If the replica falls behind, he stops the trigger. Windows that already succeeded stay succeeded.

**Storage event** for the SaaS partner files:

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

The trigger watches for the `_SUCCESS` marker file, not the data files. So the pipeline starts once per delivery, after the partner has finished writing. `ignoreEmptyBlobs` is false here because the marker file is empty on purpose.

### 10. CI/CD: Git, ARM export and Bicep

ADF's deployment has one rule that surprises people: **only the development factory is connected to Git.** Test and production are released from an ARM template made from the Git repository. Nobody edits production on screen.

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

*Bicep looks after the factory and its permissions. The ARM export looks after the pipelines. Keeping them apart lets each change at its own speed.*

**Infrastructure in Bicep.** Bicep describes the factory, its managed identity, its Managed VNet and integration runtime, and its role assignments. Git is set up only on the dev factory. Shape only — API versions and the managed VNet properties change. Check the current docs.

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

Bicep also declares the managed private endpoints from the Managed VNet to Azure SQL, PostgreSQL, the lake and Key Vault (`managedVirtualNetworks/managedPrivateEndpoints`). Each target owner approves their endpoint once.

**Build: check and export.** Microsoft publishes an npm package, `@microsoft/azure-data-factory-utilities`. In CI it checks the factory's JSON and exports the ARM template, so nobody has to press "Publish" on screen. Shape only — check the current docs for the package's command syntax.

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

**Release: stop triggers, deploy, start triggers.** If you deploy a factory while its triggers run, a trigger can point at a half-updated pipeline. So the release stops triggers first and starts them after. Microsoft gives a PowerShell script for before and after deployment.

The service connection uses **workload identity federation** (login by trust, with no stored password), so the release holds no secret.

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

Shape only — the script's file name and parameters, and the generated parameter names, depend on your factory. Check the current docs. A custom parameter file in the repository, `arm-template-parameters-definition.json`, controls which properties become ARM parameters (URLs, server names, Key Vault names).

> 🔗 **Deep dive:** For how ARM deployments, Bicep and deployment stacks work, see [Bicep: a better pen for ARM](#az-iac/h-bicep-a-better-pen-for-arm). To run pipelines with no secrets using federated credentials, see [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation). Both are in the Azure Infrastructure track.

### 11. The same framework on Fabric Data Factory

The logic is in the control table and stored procedures. So moving the framework to Fabric Data Factory changes the connections around it, not the design:

- datasets disappear;
- linked services become connections;
- ARM parameters become a variable library;
- the SHIR becomes an on-premises data gateway;
- private Azure SQL access goes through a VNet data gateway, after you confirm it has the same features.

To deploy to Fabric from code, use Microsoft's open-source `fabric-cicd` Python library. It publishes items in Git format to a workspace. Shape only — item type names and parameters may differ. Check the current docs:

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

- [ ] Every source table is one row in `etl.ingestion_control`, with a load pattern, a clear column list, an owner, an SLA and a batch group.
- [ ] One master pipeline for each parallel level, one child pipeline for each source type, no pipelines per table.
- [ ] Read watermarks before the copy, and limit them to `> old AND <= new`. Move them only with `etl.advance_watermark` on success, in the same transaction as the run log.
- [ ] Bronze paths include the window end, and reruns delete and rewrite the window folder.
- [ ] Every failure path ends in a **Fail** activity. No "log only" ends.
- [ ] Azure Monitor alerts on failed runs. Owners are told by name. A freshness check compares each table with its SLA.
- [ ] Parallel limits set on purpose at trigger, pipeline, ForEach, Copy and SHIR levels. The DBA agrees their product (all multiplied together).
- [ ] Backfills use a separate, limited, slowed trigger and batch group, best against a replica.
- [ ] `shir-dc-columbus` has two nodes patched at separate times, with CPU and queue length monitored.
- [ ] Linked services use the factory's managed identity. The only stored secret (the ERP login) is in Key Vault.
- [ ] Public network access is off. Azure sources are reached through managed private endpoints. Diagnostics go to Log Analytics.
- [ ] Only the dev factory uses Git mode. Test and prod are deployed from ARM in CI, with triggers stopped and started again.
- [ ] No Airflow 2 anywhere. Managed Airflow environments are removed or moved.
- [ ] Each quarter, review the Fabric Data Factory comparison page and the checking tool's output.

## War stories

Two other companies, and the same two surprises as here: a tick that was green, and a trigger with a long memory.

> **War story:** *The pipeline that succeeded every night for a month.* A shop company loaded supplier invoices every night. A try-catch wrote failures to an error table "the ops team reads every morning". After a team reorganisation, nobody read it. The supplier's SFTP (secure file transfer) password expired. Every run "succeeded" through the error path. Finance closed a month with no supplier invoices loaded. The gap was found when a supplier asked about an unpaid bill. **Lesson:** a handled error must still fail the run, unless the handler really fixes the problem. Send alerts to a named owner, not to a table or a shared mailbox.

> **War story:** *The trigger that remembered everything.* A team moved a tumbling window trigger's start time back by a year to "pick up a missing week". They planned to stop it after a few windows. It was a Friday afternoon. With `maxConcurrency` at its maximum, the trigger ran thousands of hourly windows over the weekend against a production database. The database had autoscaling on. It grew and stayed large. Nobody knew until Monday's bill. **Lesson:** a backfill is a change that can cause wide damage. Give it its own trigger with an `endTime`, a low `maxConcurrency`, a replica as its source, and a person who watches it.

## Interview corner

Practise explaining ADF and orchestration choices with these questions.

**Q1. What's the difference between control flow and data flow in ADF, and why does it matter?**

Control flow is the plan of what runs next: Lookup, ForEach, If Condition, Until, Execute Pipeline, Web, Set Variable, Fail, and the dependency conditions between them. It moves almost no data.

Data flow is where rows move or change. There is the Copy activity, which moves data and maps types but does not join. And there are Mapping Data Flows, which turn visual steps into Spark code on clusters that ADF manages.

Mixing them makes pipelines slow and hard to test. Examples are row-by-row loops in control flow, or control logic inside data flows. So I keep ADF for control and Copy, and change data in Spark or SQL.

**Q2. Design a metadata-driven framework to ingest 500 tables with ADF.**

A control table in Azure SQL has one row per source table. It holds connection details, column list, load type, watermark column and type, target path, batch group, priority, enabled flag, owner and SLA. A watermark table and a run-log table sit beside it.

There is one master pipeline for each parallel level:

1. A Lookup calls a stored procedure that returns the enabled rows for a batch group.
2. A ForEach, with a `batchCount` chosen on purpose, calls a child pipeline through Execute Pipeline and passes the whole row.

The child pipeline then:

1. reads the old watermark;
2. reads the new high watermark from the source before copying;
3. deletes the window folder in bronze;
4. copies `> old AND <= new` into that folder;
5. calls a stored procedure that moves the watermark and updates the run log in one transaction.

The failure path writes a log and then uses a Fail activity. Alerts fire on failed runs and missed SLAs, and go to the owner from the owner column. Adding a table is one reviewed insert.

**Q3. A tumbling window trigger's start time was moved six months back and the source database fell over. Explain what happened and how you'd run the backfill properly.**

A tumbling window trigger creates one window for each interval from its start time, including past ones. It runs up to `maxConcurrency` of them at a time. Six months of hourly windows is about 4,300 per trigger.

With a high `maxConcurrency`, many triggers, and a ForEach of parallel copies in each run, the load grows to thousands of queries at once.

To do it properly:

- leave the production trigger alone;
- create a separate backfill trigger with an `endTime`;
- use larger windows if possible, a low `maxConcurrency` and a replica as the source;
- limit `batchCount`, pipeline `concurrency` and SHIR jobs;
- agree the multiplied total with the DBA, and watch it run.

Each window is tracked on its own, so it is safe to stop and continue.

**Q4. ADF, Fabric Data Factory, Lakeflow Jobs, Airflow 3 or Dagster: how do you choose in 2026?**

Start from where the work runs and who builds it.

- **All steps run on Databricks:** use Lakeflow Jobs, with table-update or file-arrival triggers. This avoids an extra step.
- **The platform is Fabric and OneLake:** Microsoft recommends Fabric Data Factory for new work. But I would check the gaps that matter, such as managed private endpoints and SSIS. The comparison page lists them as to be determined.
- **Mixed cloud and local sources, private networks, large scale:** ADF is still supported and strong. Its migration tools give a way to move later: mount in Fabric, a checking tool and a migration assistant in preview.
- **Many different systems and a team who writes code:** Airflow 3 or Dagster. Choose Dagster if the team thinks in data assets and wants strong local testing.

Also, Airflow 2 has been end of life since April 2026, and Fabric's Airflow job still lists 2.10.5. So "managed Airflow on Azure" needs checking.

## Check your understanding

1. **Recall.** Which part of ADF checks triggers and records run history, and which part opens the connection to the ERP?

<details><summary>Answer</summary>

The factory (control plane) checks triggers, runs control flow and records runs. The integration runtime (data plane), here `shir-dc-columbus`, connects to the ERP and moves the data.

</details>

2. **What happens if** a Copy activity fails, and the only next step is a Stored Procedure on the Failed path that succeeds?

<details><summary>Answer</summary>

The log step is the only leaf and it succeeded. So the pipeline run is marked Succeeded, and the alert on failed runs does not fire. That is Monday at 02:14. End the failure path with a Fail activity.

</details>

3. **What happens if** a tumbling window trigger with hourly windows and `maxConcurrency` 10 has its start time moved 30 days into the past?

<details><summary>Answer</summary>

It creates 720 past windows and runs up to 10 at a time. Each one starts its own pipeline run and its own copies. To get the real load on the source, multiply by the ForEach `batchCount` and any split reads.

</details>

4. **Which would you choose?** A partner drops CSV files at unpredictable times, and each file must be loaded once.

<details><summary>Answer</summary>

A storage event trigger that watches for the `_SUCCESS` marker (or a renamed final file). The load must be idempotent, into a folder named after the file. Then a second event replaces the data and does not duplicate it.

</details>

5. **Spot the bug.** `batchCount` is set to `@item().max_parallel` so each source can choose its own concurrency. Why won't this work?

<details><summary>Answer</summary>

`batchCount` takes a fixed number, not an expression. Different parallel levels per source need separate ForEach activities or separate master pipelines. This is why OmniRetail has three masters with 20, 8 and 6.

</details>

6. **Which would you choose?** A new project on a Fabric-first platform that needs no private network or SSIS: Fabric, or the existing ADF framework?

<details><summary>Answer</summary>

Fabric Data Factory. Microsoft recommends it for new work, and nothing on the gap list blocks it. Keep ADF where you still need it (managed private endpoints for OmniRetail's loading), and check the gap list each quarter.

</details>

## Key takeaways

1. **ADF is a control plane.** Integration runtimes move the data. Choosing a runtime means choosing a network path.
2. **Control flow decides. Copy moves. Data changes belong in Spark or SQL.**
3. **One control table, one child pipeline.** `etl.ingestion_control` turns 500 pipelines into three, and table 501 into one `INSERT`.
4. **Watermarks move only on success.** Read them before the copy, limit both ends, and update them with the run log in one transaction. Folders named by window make reruns idempotent.
5. **A handled failure is still a failure.** Log, then Fail. Alert on failed runs, send to the owner, and check how fresh data is against SLAs.
6. **Parallel limits multiply.** Slow at trigger, pipeline, ForEach, Copy and SHIR levels. Run backfills on their own limited, slowed path.
7. **Everything is code.** Git in dev, ARM export in CI, Bicep for the factory and its identity, no secrets in pipelines.
8. **ADF is supported. Fabric Data Factory is the advised start for new work.** Use the migration tools. Choose orchestrators layer by layer, with no Airflow 2 left anywhere.

## Next steps

- [Chapter 4: Azure Databricks and Apache Spark internals](#de-spark-internals)
- [Interview bank, Tier 2](#de-interview-tier2)
- [Data orchestration and platform cheat sheet](#de-cheatsheet)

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
- Ralph Kimball and Margy Ross, *The Data Warehouse Toolkit*, 3rd edition (Wiley, 2013), for general ideas on ETL parts, auditing and data about processes
- Microsoft Learn: [Integration runtime performance](https://learn.microsoft.com/azure/data-factory/concepts-integration-runtime-performance)
