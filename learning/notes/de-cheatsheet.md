---
title: Data orchestration and platform cheat sheet
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: One page to keep open in design reviews, incidents and interviews, with choosers for ETL vs ELT, ingestion, ADF activities and triggers, orchestrators and platforms, the four Spark killers, Delta commands, streaming guarantees, vector sync, data contracts, quality checks, FinOps levers, the 2026 names table and rules of thumb.
---

It's late, your dinner is getting cold, and a message arrives: "The load broke in the middle. Can I just run it again?" You know that you've read the answer somewhere. It's here. With this page open, you can choose quickly and go back to your dinner.

## Learning objectives

After reading this page, you'll be able to:

- Choose a load pattern and a safe way to run it again.
- Pick a method for reading only changed data.
- Choose an orchestrator and a platform.
- Find the cause of a slow Spark job.

## In short

This is the page that OmniRetail Data's engineers keep open. It does not teach. The chapters do that. This page helps you **decide**:

- which load pattern and which way to copy data;
- which trigger and which orchestrator (the tool that runs jobs in order);
- which fix for a slow Spark stage;
- which Delta command and which platform.

Every section links to the chapter that explains why.

Four things on this page end most arguments:

1. **The idempotency table.** Idempotent means safe to run again. If a load is not in the table, it is not safe to run again.
2. **Watermark vs CDC vs Change Tracking.** Most bugs in data copying come from using a watermark where deletes matter.
3. **The four Spark killers.** Skew, spill, OOM and small files explain almost every slow job that OmniRetail had.
4. **The rules of thumb.** About thirty short rules that the team now repeats to each other in reviews.

Versions and statuses here were checked in early December 2026:

- Apache Spark 4.3.0
- Delta Lake 4.4.1
- Apache Iceberg 1.12.0, with a final v3 spec
- Airflow 3.4.0, and Airflow 2 is past end of life
- dbt v2 GA (generally available)
- Fabric Runtime 2.0 GA

These change every month. Use every number here as a starting point only. Check the current docs before you build.

## How to use this page

| You're asking | Go to |
|---|---|
| "Should we transform before or after loading?" | [ETL vs ELT](#de-cheatsheet/h-etl-vs-elt) |
| "What's allowed in bronze, silver and gold?" | [Medallion layer rules](#de-cheatsheet/h-medallion-layer-rules) |
| "Is it safe to re-run this?" | [Idempotency patterns](#de-cheatsheet/h-idempotency-patterns) |
| "How do we read changes from Azure SQL or PostgreSQL?" | [Watermark vs CDC vs Change Tracking](#de-cheatsheet/h-watermark-vs-cdc-vs-change-tracking) |
| "Which ADF activity or trigger?" | [ADF activity and trigger chooser](#de-cheatsheet/h-adf-activity-and-trigger-chooser) |
| "ADF, Fabric, Lakeflow Jobs, Airflow or Dagster?" | [Orchestrator chooser](#de-cheatsheet/h-orchestrator-chooser) |
| "Why is one Spark task taking 45 minutes?" | [The four Spark killers](#de-cheatsheet/h-the-four-spark-killers) |
| "OPTIMIZE, VACUUM, clustering, time travel?" | [Delta commands](#de-cheatsheet/h-delta-commands) |
| "Exactly-once or at-least-once?" | [Streaming semantics](#de-cheatsheet/h-streaming-semantics) |
| "Databricks, Snowflake or Fabric?" | [Platform chooser](#de-cheatsheet/h-platform-chooser-databricks-vs-snowflake-vs-fabric) |
| "How do we keep the vector index fresh?" | [Vector sync patterns](#de-cheatsheet/h-vector-sync-patterns) |
| "What goes in a data contract?" | [Data contract fields](#de-cheatsheet/h-data-contract-fields-odcs) |
| "Which quality checks, and where?" | [Quality check types](#de-cheatsheet/h-quality-check-types) |
| "How do we cut the compute bill?" | [FinOps levers](#de-cheatsheet/h-finops-levers) |
| "What's this called now?" | [Current names](#de-cheatsheet/h-current-names-old-name-to-new-name) |

## ETL vs ELT

### The difference in one table

**ETL** (extract, transform, load) changes the data on the way in. A separate engine transforms it, and then you load the finished result. **ELT** (extract, load, transform) saves the data first and transforms it inside the platform.

On a lakehouse, ELT is the normal choice:

- storage is cheap;
- compute (servers) can grow and shrink;
- you keep the raw copy, so you can fix every mistake.

For example, a discount was calculated wrongly for a month. With ELT, you correct the code and build silver again from bronze. With ETL, you first ask the source if it still has last month.

| Question | ETL | ELT |
|---|---|---|
| Where does transformation run? | In a separate engine before the target: SSIS, ADF Mapping Data Flows, a Python script | Inside the platform: Spark, SQL warehouse, dbt, Lakeflow pipelines |
| Is the raw data kept? | Usually not | Yes, in bronze |
| A bug in the transform last month? | Get the data from the source again, if it still has it | Rebuild silver and gold from bronze |
| The source changes its schema (data shape) | The transform fails before the load. Worse, it may load wrong data without any sign | The data lands in bronze; schema checks catch it before silver |
| Load on the source system | Often higher: the transform logic may query the source many times | One copy, best if it takes only the changes |
| Choose it when | Personal data must be hidden or removed before it is saved anywhere; the target cannot transform; the input must have a strict file format | Almost everything else on Databricks, Fabric or Snowflake |

```mermaid
flowchart LR
  subgraph etl["ETL"]
    e1["Source"] --> e2["Transform engine<br/>outside the target"] --> e3["Target holds<br/>finished tables only"]
  end
  subgraph elt["ELT"]
    l1["Source"] --> l2["Bronze<br/>raw copy"] --> l3["Silver and gold<br/>transformed in place"]
    l2 -.->|"rebuild any time"| l3
  end
```

> **Aha!** ELT does not mean "no change before saving". For the loyalty feed, OmniRetail still hashes (scrambles) a few personal-data columns while the data is moving. Rekha does not allow plain email addresses in bronze. ELT is the normal choice. ETL is the exception, and you need a reason for it ([Chapter 1](#de-elt-medallion)).

### Batch or streaming

Ask what somebody does with the fresher number. For example, finance reads yesterday's sales once, in the morning. One run at night is enough.

| Question | Batch | Micro-batch streaming | Real-time streaming |
|---|---|---|---|
| Typical latency | Hours | Seconds to minutes | Milliseconds |
| Spark trigger | `availableNow=True` on a schedule | `processingTime="1 minute"` or default | `realTime="5 minutes"` on Databricks (the value is how often progress is saved, not the delay) |
| Cost | Pay only while it runs | Servers always on, unless you use `availableNow` | Always on, sized for the busiest time |
| Good for at OmniRetail | `gold.fact_sales`, finance, most dashboards | Stock levels, order status, product changes for the chatbot | Fraud warning signs and personal offers, if there is a business reason |

A rule that OmniRetail adopted: **write the pipeline as a stream, schedule it as a batch.** A Structured Streaming query with `availableNow=True` processes everything new and then stops. Later you can move to a continuous trigger. You change one line. You do not rewrite the job.

> 🔗 **Deep dive:** The general choice between batch and streaming is in [System Design Ch 10 · Part C: batch versus stream processing](#sd-data-pipelines/h-part-c-batch-versus-stream-processing). This page adds the Spark triggers and their costs.

## Medallion layer rules

Follow one order line. Bronze keeps it exactly as it arrived. Silver keeps one clean copy. Gold counts it in the sales of its day.

| Rule | Bronze | Silver | Gold |
|---|---|---|---|
| **Purpose** | Save exactly what arrived | Clean, correct types, no copies, matching formats | Shaped for the business, for a known set of questions |
| **Write pattern** | Only add rows | `MERGE` (update or insert) on business keys; SCD2 to keep history | Rebuild one slice or `MERGE`; materialised views (saved query results) |
| **Schema** | The source schema plus metadata (extra information) columns; unknown fields kept in a rescued-data column | Enforced and typed; a change must be reviewed | Set by a contract; a change that breaks users needs a new version |
| **Metadata columns** | `_run_id`, `_ingested_at`, `_source_file` or offset | `_run_id` of the last update, `_valid_from`, `_valid_to` for SCD2 | Owner, contract version, certification |
| **Bad data** | Kept as it is | Moved to a side table with the reason, never dropped without telling anyone | Stopped by a quality check before publishing |
| **Who reads it** | Data engineers | Engineers, data scientists, analysts building new products | Dashboards, semantic layer, AI, finance |
| **Personal data** | Limited access; hide or hash while moving, where the policy says so | Hidden by policy (ABAC or views) | Only what the reader is allowed to see |
| **OmniRetail names** | Container `bronze`, schema `omni.bronze` | Container `silver`, schema `omni.silver`, for example `silver.dim_customer` | Container `gold`, schema `omni.gold`, for example `gold.fact_sales` |

The life of a row through the layers, including the paths that people forget:

```mermaid
stateDiagram-v2
  [*] --> Landed: append to bronze
  Landed --> Validated: types and schema pass
  Landed --> Rescued: unknown column found
  Rescued --> Validated: schema change reviewed
  Validated --> Quarantined: rule fails
  Quarantined --> Validated: fixed upstream and replayed
  Validated --> Conformed: MERGE into silver
  Conformed --> Published: gold rebuild passes gates
  Published --> Superseded: newer version arrives
  Superseded --> Conformed: SCD2 keeps history
  Published --> [*]
```

> **Watch out!** "Gold" is not a prize for an important table. A table is gold when it has an owner, a contract and quality checks that stop a bad publish. Until then it is only silver with a better name.

## Idempotency patterns

A load is **idempotent** when running it twice gives the same result as running it once. For example, Sunday's load breaks halfway. The second run replaces Sunday; it doesn't add Sunday again. Every OmniRetail load uses at least one of these:

| Pattern | How it works | Use it for | The risk |
|---|---|---|---|
| **Slice overwrite** | Replace exactly the rows of one clear slice, such as one `order_date`, in one atomic (all or nothing) commit: Delta `replaceWhere`, or partition switch in SQL Server | Daily fact tables rebuilt from silver | The slice condition must match what you wrote. If not, you delete rows that you did not reload |
| **MERGE on a business key** | Update if the key exists, insert if not; first remove copies from the source | Silver tables fed by CDC or by copying changes only | Delta `MERGE` fails when several source rows match one target row. First keep only the latest change for each key |
| **Run ledger** | Save each `run_id` and its slice in a control table; skip or replace if already done | Any job that an orchestrator might retry | Write the ledger entry in the same commit as the data, or after it, never before |
| **Stage and swap** | Load into a staging (holding) table, check it, then swap names or switch partitions in one step | Warehouse tables that dashboards read during the load | A swap over two transactions is not atomic; readers can see neither table or both |
| **File-level exactly-once** | The loading engine records which files it loaded: Auto Loader's checkpoint (saved progress), or the load history of `COPY INTO` | Loading files into bronze | A fixed file uploaded again with the same name may be skipped; use a new name, or force a reload on purpose |
| **Transactional streaming writes** | In `foreachBatch`, pass `txnAppId` and `txnVersion` (the batch id) so that Delta ignores a repeated batch | Streaming upserts (update or insert) into Delta | If you start from a new checkpoint, you need a new `txnAppId`, or every batch is skipped |
| **Deterministic keys and values** | Make keys from a hash of business keys, so they are always the same; no `current_timestamp()` or random values in data | Dimensions and facts rebuilt from nothing | Identity (auto-number) columns give different keys on every rebuild |
| **Watermark after commit** | Move `etl.watermarks` forward only after the target commit succeeds | Every job that copies only changes | If you move it first and the load fails, rows are lost for ever |

A nightly load that is safe to retry, as OmniRetail runs it after Chapter 1:

```mermaid
sequenceDiagram
  autonumber
  participant O as Orchestrator
  participant L as Run ledger
  participant S as Silver orders
  participant G as Gold fact_sales
  participant W as etl.watermarks
  O->>L: Start run 2207 for yesterday's order_date slice
  L-->>O: Slice not yet published
  O->>S: MERGE changes above the last watermark
  O->>G: replaceWhere order_date equals the slice
  O->>L: Mark run 2207 published
  O->>W: Advance watermark to the max value loaded
  Note over O,W: A crash at any step is followed by a full retry of the same run, which rewrites the same slice and moves nothing twice
```

These three code samples cover most cases (PySpark and Spark SQL on Delta; table and column names from the story):

```python
# 1. Slice overwrite: rebuild one day of gold.fact_sales atomically
(daily_df.write.format("delta")
   .mode("overwrite")
   .option("replaceWhere", f"order_date = '{run_date}'")
   .saveAsTable("omni.gold.fact_sales"))
```

```sql
-- 2. MERGE on a business key, deduplicating CDC rows first
MERGE INTO omni.silver.orders AS t
USING (
  SELECT * FROM (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY order_line_id ORDER BY _commit_lsn DESC) AS rn
    FROM omni.bronze.orders_changes
    WHERE _run_id = :run_id
  ) WHERE rn = 1
) AS s
ON t.order_line_id = s.order_line_id
WHEN MATCHED AND s._op = 'D' THEN DELETE
WHEN MATCHED THEN UPDATE SET *
WHEN NOT MATCHED AND s._op <> 'D' THEN INSERT *;
```

```python
# 3. Idempotent streaming upsert: Delta skips a repeated (txnAppId, txnVersion)
def upsert(batch_df, batch_id):
    (batch_df.write.format("delta")
       .option("txnAppId", "silver_orders_stream_v1")
       .option("txnVersion", batch_id)
       .mode("append")
       .saveAsTable("omni.silver.orders_events"))
```

`UPDATE SET *` and `INSERT *` expect the columns to match. When the metadata columns are different, list the columns by name.

> 🔗 **Deep dive:** For idempotency keys in APIs and message readers, see [Services Ch 5 · How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works). Also see [Messaging Ch 2 · Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless). The batch patterns above use the same idea on tables.

> **Mini-challenge:** OmniRetail's loyalty load adds yesterday's transactions to `silver.loyalty_txn`. Then it moves the watermark forward. The add succeeds. The watermark update fails because of a short network problem. The orchestrator retries the whole pipeline. What happens? What is the smallest change that fixes it?

<details><summary>Answer</summary>

The retry reads from the old watermark and adds the same transactions again. So the day is counted twice.

The smallest fix is to make the write itself idempotent. Replace the plain add with a `MERGE` on `transaction_id`, or a `replaceWhere` on the slice for that transaction date.

Then the watermark only saves work. Correct results no longer depend on it. A retry does no harm, whichever step failed.

</details>

## Watermark vs CDC vs Change Tracking

There are three ways to read only what changed in an operational (live app) database. The most important difference: **a watermark cannot see a row that is gone.** For example, the shop deletes a cancelled order. The query asks for newer rows, and a deleted row can't answer.

| Question | High-watermark query | Change Tracking (Azure SQL, SQL Server) | CDC (Azure SQL and SQL Server CDC, PostgreSQL logical replication) |
|---|---|---|---|
| **How it works** | `WHERE modified_at > @last` on an indexed column | The engine records the keys of changed rows and a version number; you join back to the table to get current values | A log reader turns saved transaction-log records into change rows with old and new values |
| **Sees deletes?** | No, unless the app soft-deletes (only marks rows as deleted) | Yes, as the key plus operation `D` | Yes, with the values of the deleted row |
| **Sees every change in between?** | No, only the latest state when you read | No, only that a row changed | Yes, every insert and update, in commit order |
| **Load on the source** | One range query for each run; slow without the right index | A small extra cost on every write | The log is read later, in the background; needs storage for change tables or kept WAL (write-ahead log) |
| **Setup** | A reliable `modified_at` or `rowversion` column, plus an index | Enable on the database and each table, with a retention period | Enable CDC per table on SQL; on PostgreSQL set `wal_level = logical`, then a publication and a replication slot |
| **Fails when** | Clocks or long transactions save rows with times older than the watermark | The reader is slower than the retention period (how long changes are kept); check the minimum valid version and reload everything | The reader of a PostgreSQL slot stops, so WAL grows until the disk is full; SQL CDC clean-up removes changes that you had not read |
| **Choose it for** | Tables that mostly add rows and never really delete them, such as clickstream or audit logs | Tables with a medium amount of change, where you need deletes but not history | Tables that change a lot, where deletes or history matter, or systems that react to events |

Details that people often get wrong:

- **`rowversion` is better than `datetime`.** On Azure SQL a `rowversion` column goes up on every change. It does not depend on application clocks. A `modified_at` set by the app can be wrong, late or missing.
- **SQL CDC retention.** By default, the clean-up job keeps changes for about three days. If copying is down for longer, changes are gone. Check the current default. Set it to cover your longest possible failure.
- **Azure SQL Database runs CDC without SQL Agent.** It uses a built-in scheduler. There are rules about service tier and scaling. Check the current docs before you turn it on for a small database.
- **PostgreSQL slots keep WAL for ever** if nobody reads them. Set an alert on the WAL kept for each slot. Delete slots that no longer have a reader. On flexible server, `wal_level` is a server setting that needs a restart.

> 🔗 **Deep dive:** To learn why the WAL is the true record, read [Databases Ch 5 · The write-ahead log: write the diary first](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first). To learn why a stuck slot or a long transaction hurts the whole server, read [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back). [Messaging Ch 3 · Change data capture options on Azure](#messaging-outbox/h-change-data-capture-options-on-azure) compares the CDC options on Azure. This includes Debezium into Event Hubs.

### The ingestion chooser

```mermaid
flowchart TD
  a{"Do hard deletes<br/>matter downstream?"}
  b{"Is there a change column<br/>you can trust?"}
  c{"Do you need every<br/>change in between?"}
  d{"Is the source<br/>SQL Server family?"}
  wm["High-watermark query<br/>on rowversion or modified_at"]
  full["Full snapshot with hash compare<br/>small tables only"]
  ct["Change Tracking<br/>keys plus operation"]
  cdcsql["SQL CDC<br/>change tables"]
  cdcpg["Logical replication<br/>pgoutput and a slot"]
  mir["Or let the platform do it<br/>Fabric mirroring, Copy job CDC,<br/>Lakeflow Connect"]
  a -->|"no"| b
  b -->|"yes"| wm
  b -->|"no"| full
  a -->|"yes"| c
  c -->|"no"| d
  d -->|"yes"| ct
  c -->|"yes"| d2{"Which engine<br/>is it?"}
  d2 -->|"SQL Server family"| cdcsql
  d2 -->|"Postgres"| cdcpg
  d -->|"no, Postgres"| cdcpg
  ct -.-> mir
  cdcsql -.-> mir
```

Managed options (run for you by a vendor), with their status in December 2026. Check before you design around them:

| Option | What it does | Status you should know |
|---|---|---|
| **Fabric mirroring** | Keeps a copy of a source as Delta in OneLake, as often as every 15 seconds, with a SQL analytics endpoint (a place to query it) | GA for Azure SQL Database, SQL Managed Instance, SQL Server, Azure Database for PostgreSQL, Cosmos DB, Snowflake, Oracle, BigQuery and others; copying stops if the capacity is paused |
| **Fabric Copy job** | Copies without a pipeline: full, only new rows by watermark, or CDC. It can append, overwrite, merge or write SCD Type 2 | CDC, SCD Type 2 and audit columns went GA in September 2026; runs behind an on-premises or VNet gateway |
| **Lakeflow Connect** | Managed connectors into Databricks | Query-based connectors (they follow a column, with no CDC) for SQL Server, PostgreSQL, Oracle and others are GA since May 2026; a PostgreSQL integrated CDC pipeline is in Beta |
| **Debezium** | Free open-source CDC into Kafka, Event Hubs (through Debezium Server) or other targets | 3.7.x is current; set `plugin.name=pgoutput` yourself for managed PostgreSQL |

### Watermark rules that prevent lost rows

1. **Read with an overlap.** Use `>=` on the last value, or go back a small safety period. Then remove copies later with `MERGE`. A strict `>` loses rows that have the same value as the boundary.
2. **Set an upper limit.** At the start, save `@to = MAX(rowversion)` or the current time. Read `> @from AND <= @to`, and store `@to`. If not, rows saved during the read are skipped next time.
3. **Move forward after commit.** Update `etl.watermarks` only after the target write is committed. See the [idempotency patterns](#de-cheatsheet/h-idempotency-patterns).
4. **Index the column.** Without an index on the watermark column, every read of changes is a full scan (reads the whole table). Then Suresh is right to say no.

> 🔗 **Deep dive:** Why did the hourly `SELECT *` block checkout? What does RCSI solve, and what does it not solve? Read [Databases Ch 4 · RCSI and snapshot isolation: reading old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions). [Chapter 2](#de-oltp-ingestion) turns it into a design for copying data.

## ADF activity and trigger chooser

Azure Data Factory (ADF) is still supported and documented. Microsoft recommends **Fabric Data Factory** for new work and offers ways to upgrade existing factories. OmniRetail runs ADF today. So this section covers ADF first and the Fabric versions last.

### Activities

| You need to | Use | Watch out for |
|---|---|---|
| Move data from A to B | **Copy** | Choose the integration runtime (the compute that moves data) with care; some targets need a staged copy (through temporary storage) |
| Read settings rows, such as `etl.ingestion_control` | **Lookup** | Lookup returns only a limited number of rows and bytes; check the current limit, and read larger control tables in pages |
| Loop over sources | **ForEach** | Runs in parallel by default, with a limit on the batch count; ForEach cannot contain another ForEach, so put the inner loop in a child pipeline |
| Call a child pipeline | **Execute Pipeline** | Set "wait on completion" when the parent must know the result |
| Choose a path | **If Condition**, **Switch** | Keep expressions short; move hard logic into a stored procedure or notebook |
| Wait for a file or condition | **Validation**, **Until**, **Get Metadata** | Always set a time limit, or a missing file makes it wait for days |
| Run SQL | **Stored Procedure**, **Script** | Use them to move watermarks forward and write the run ledger |
| Run Spark | **Databricks Notebook**, **Python** or **Jar** activity | Use job clusters or serverless, not a general cluster that is always on |
| Transform without code | **Mapping Data Flow** | Runs on Spark; Memory Optimized compute retires on 2027-04-01, so use General Purpose |
| Stop with a clear message | **Fail** | Use it in error paths so that alerts say what failed, not only that something failed |

### Triggers

Read the last column first. For example, a storage event can fire while the ERP export is still half uploaded.

| Trigger | Fires | Backfill? | Use it for | Trap |
|---|---|---|---|---|
| **Schedule** | At set clock times | No | Most nightly and hourly jobs | Runs overlap if one run takes longer than the gap between runs |
| **Tumbling window** | For fixed time slices that do not overlap, past and future | Yes, from the start time | Loads by time slice that must cover every window exactly once, where windows depend on each other | A start time months in the past, plus high concurrency (many runs at once), starts hundreds of windows together: the backfill storm |
| **Storage event** | When a blob (file) is created or deleted, through Event Grid | No | Files that arrive at any time, such as the ERP export | Half-uploaded files; trigger on a "finished" marker file, not the data file |
| **Custom event** | When an Event Grid custom topic receives an event | No | Source systems that announce "data ready" | The event's shape becomes a contract; give it versions |
| **Manual or API** | When called | n/a | Reruns and backfills that you control | Nobody remembers who ran it; log the caller |

> **Watch out!** A tumbling window trigger with a start time far in the past and high concurrency puts every missing window in the queue at once. That is OmniRetail's backfill storm in month 2, told in [Chapter 3](#de-adf-orchestration). Use a sensible start time and low concurrency. Use a separate backfill pipeline with a speed limit.

### The metadata-driven pattern

One pipeline with parameters replaces hundreds of hand-built ones. The control table says what to load. The pipeline says how.

```mermaid
flowchart LR
  trg["Schedule or tumbling<br/>window trigger"]
  lk["Lookup<br/>enabled rows in<br/>etl.ingestion_control"]
  fe["ForEach source<br/>batch-limited"]
  child["Execute Pipeline<br/>one source"]
  wm["Lookup<br/>etl.watermarks"]
  cp["Copy<br/>changes only, to bronze"]
  sp["Stored Procedure<br/>advance watermark,<br/>write run ledger"]
  nb["Azure Databricks<br/>notebook or job:<br/>bronze to silver MERGE"]
  fail["Fail activity<br/>plus alert"]
  trg --> lk --> fe --> child
  child --> wm --> cp --> nb --> sp
  cp -.->|"on failure"| fail
  nb -.->|"on failure"| fail
```

[Chapter 3](#de-adf-orchestration) has the full control-table DDL and the pipeline JSON.

### ADF to Fabric Data Factory

| In ADF | In Fabric Data Factory | Note |
|---|---|---|
| Pipelines with a publish step | Pipelines with no publish step and no datasets | Microsoft says about 90% of ADF activities are available |
| Linked services | Connections | |
| Azure IR, auto-resolve IR | Not needed | |
| Self-hosted IR | On-premises data gateway | Windows only, no containers, up to 10 nodes |
| Managed VNet | VNet data gateway in your VNet | Managed VNets and private endpoints in Fabric Data Factory are "to be determined" (not decided yet) |
| Mapping Data Flows | Dataflow Gen2 "MDF transforms" on Spark | Upgraded automatically where eligible |
| ADF CDC items | Copy job | |
| Global parameters | Variable libraries | |
| Managed Airflow (Workflow Orchestration Manager) | Apache Airflow job | No new ADF Managed Airflow instances since 2026-01-01; the Fabric job documentation lists Airflow 2.10.5, so check Airflow 3 support before migrating |
| SSIS integration runtime | No equivalent yet | Keep SSIS packages on ADF until there is one |

## Orchestrator chooser

Start with the row "Weak at". For example, Lakeflow Jobs is at home inside Databricks. A chain of steps in five other systems isn't its job.

| | **ADF** | **Fabric Data Factory** | **Databricks Lakeflow Jobs** | **Airflow 3** | **Dagster** |
|---|---|---|---|---|---|
| **Model** | Low-code pipelines and activities | Low-code pipelines, Copy job, Dataflow Gen2, dbt job, Airflow job | Jobs of tasks inside Databricks | Python DAGs of tasks, with Assets for data-aware scheduling | Software-defined assets with built-in lineage |
| **Best at** | Moving data from many sources, including on-premises (your own servers) through a self-hosted IR | The same, inside Fabric capacity and OneLake | Running notebooks, pipelines, SQL and dbt in order on Databricks, starting when a table changes or a file arrives | Work that crosses many systems, written in code, with a very large set of connectors | Platforms built around data assets (tables), where the main question is "is this table fresh?" |
| **Weak at** | Hard logic inside expressions; reviewing JSON code | Network options for new setups are still not complete; SSIS | Running things outside Databricks | You run it yourself, or pay for a managed service; needs Python skills | Fewer add-ons; a different way of thinking to learn |
| **2026 status** | Supported; Fabric recommended for new work | Strategic for Microsoft; dbt job GA September 2026 | Renamed from Workflows; up to 1,000 tasks per job | 3.4.0 current; Airflow 2 end of life since 2026-04-22 | 1.13.x current |
| **Choose it when** | You already run it, or need SSIS or a self-hosted IR today | New work on Fabric for a team that uses Microsoft | Most of the work is already on Databricks | Many systems, a team that likes code, and someone to own the platform | New projects where the team thinks in tables, not tasks |

How they compare to each other (the positions are an opinion, not a measurement):

```mermaid
quadrantChart
  title Orchestrators by style and reach, illustrative
  x-axis Low-code --> Code-first
  y-axis One platform --> Many systems
  quadrant-1 Code-first, cross-system
  quadrant-2 Low-code, cross-system
  quadrant-3 Low-code, in-platform
  quadrant-4 Code-first, in-platform
  ADF: [0.2, 0.7]
  Fabric Data Factory: [0.25, 0.55]
  Lakeflow Jobs: [0.6, 0.25]
  Airflow 3: [0.88, 0.88]
  Dagster: [0.82, 0.72]
  Prefect 3: [0.9, 0.65]
```

> **Interview tip:** "Which orchestrator is best?" has no answer. "Which one for *this* team and *these* systems?" has an answer. Name the systems it must connect to, the team's skills, and who gets the alert at 2 a.m. Then choose, and say that Airflow 2 is past end of life.

## The four Spark killers

Almost every slow Spark job at OmniRetail had one of four causes. Learn what each one looks like in the Spark UI (the Spark monitoring pages).

| Killer | What you see in the Spark UI | Root cause | Fixes, in the order to try them |
|---|---|---|---|
| **Skew** (uneven data) | One task in a stage runs much longer than the middle task, and reads far more shuffle data; often ends in OutOfMemory | One join or group-by key has most of the rows: the online channel `ONL-001` (about 38% of order lines), one very big store, or `NULL` keys | Check that AQE skew-join handling is on and the big partition is over its limits; broadcast the small side; filter or separate `NULL` keys; salt the busy key; process the busy key in its own branch |
| **Spill** (writing to disk) | "Spill (memory)" and "Spill (disk)" columns are not zero on a stage; long GC (memory clean-up) times | A task's data does not fit in its share of executor memory | More and smaller shuffle partitions (AQE advisory size); remove unused columns and filter rows before the shuffle; a node type with more memory; fix skew first, because skew causes most spill |
| **OOM** (out of memory) | `OutOfMemoryError`, `ExecutorLostFailure`, container killed; or the driver dies | Executor (worker): skew, or rows that cannot be split, such as a huge `collect_list` for one key. Driver (the main process): `collect()`, `toPandas()`, a broadcast that is too big, planning over millions of files | First find out who ran out of memory; remove the cause (fix skew, write to tables instead of the driver, limit broadcasts); then size the executors and driver for the real need |
| **Small files** | Thousands of tasks for little data; a long time listing files before the first task; very small average file size in `DESCRIBE DETAIL` | Writes split into too many partitions, many small appends, streaming with short triggers | Optimized writes and auto compaction (joining small files); liquid clustering instead of partitioning; scheduled `OPTIMIZE` where predictive optimization does not run |

AQE (Spark re-plans the query while it runs) settings you should know. They come from the Apache Spark 4.3 docs. AQE is on by default since Spark 3.2:

| Setting | Default | What it does |
|---|---|---|
| `spark.sql.adaptive.enabled` | `true` | Turns on re-planning while the query runs |
| `spark.sql.adaptive.advisoryPartitionSizeInBytes` | 64 MB | The size to aim for when joining or splitting shuffle partitions |
| `spark.sql.adaptive.skewJoin.enabled` | `true` | Splits skewed partitions in sort-merge joins |
| `spark.sql.adaptive.skewJoin.skewedPartitionFactor` | 5 | A partition is skewed if it's more than 5 times the median... |
| `spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes` | 256 MB | ...**and** larger than this |
| `spark.sql.autoBroadcastJoinThreshold` | 10 MB | Tables below this size are broadcast; `-1` turns it off |

### Diagnosing from the Spark UI

```mermaid
flowchart TD
  s["Slow or failed stage"]
  q1{"One task much slower<br/>than the median?"}
  q2{"Spill columns<br/>non-zero?"}
  q3{"OutOfMemoryError or<br/>ExecutorLostFailure?"}
  q4{"Thousands of tiny tasks<br/>or long listing?"}
  sk["Skew<br/>find the hot key"]
  sp["Spill<br/>resize partitions and memory"]
  sh["OOM<br/>executor or driver, then the cause"]
  sf["Small files<br/>compact and cluster"]
  other["Look somewhere else<br/>joins that multiply rows, Python UDFs,<br/>source throttling"]
  s --> q1
  q1 -->|"yes"| sk
  q1 -->|"no"| q2
  q2 -->|"yes"| sp
  q2 -->|"no"| q3
  q3 -->|"yes"| sh
  q3 -->|"no"| q4
  q4 -->|"yes"| sf
  q4 -->|"no"| other
```

> **Aha!** Skew and spill usually come together. The skewed task gets far more data than the others. So it is the one that spills and the one that runs out of memory. More memory on every executor treats the sign of the problem on 100 tasks to help one. Fix how the data is spread instead. [Chapter 4](#de-spark-internals) goes through OmniRetail's 45-minute task from start to end.

### Fixes in PySpark

```python
from pyspark.sql import functions as F

# 1. Broadcast the small side: dim_store has about 600 rows
sales = orders.join(F.broadcast(dim_store), "store_id")

# 2. Salt a hot key: spread the "online" store across 32 tasks
SALT = 32
orders_salted = orders.withColumn("salt", (F.rand(seed=7) * SALT).cast("int"))
salts = spark.range(SALT).select(F.col("id").cast("int").alias("salt"))
promos_salted = store_daily_promos.crossJoin(salts)  # too big to broadcast
joined = orders_salted.join(promos_salted, ["store_id", "salt"]).drop("salt")

# 3. Let AQE split skewed partitions (on by default; shown for clarity)
spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")
```

Salting (adding a random number to the key) multiplies the other side by the salt count. So use it only when that side is not too big, and only on the busy keys if you can find them.

For a total instead of a join: add the salt, make partial totals, then total again without the salt.

## Delta commands

These are the commands that OmniRetail runs. Read the column "Don't" before you paste anything. The syntax is Databricks SQL on Unity Catalog managed tables. Open-source Delta supports most of it. The differences are noted.

| Command | What it does | Use it when | Don't |
|---|---|---|---|
| `CREATE TABLE ... CLUSTER BY (order_date, store_id)` | Liquid clustering (keeps related rows together) on up to four keys | Every new table that you filter or join on known columns | Combine it with `PARTITIONED BY` or `ZORDER`; you cannot |
| `ALTER TABLE ... CLUSTER BY AUTO` | Predictive optimization chooses and changes the keys, based on past queries | UC managed tables on DBR 15.4 or later, where the way people query changes | Expect it on external tables |
| `ALTER TABLE ... CLUSTER BY (new_keys)` | Changes keys without rewriting existing data | Query patterns changed | Expect old files to be clustered again before `OPTIMIZE` runs |
| `OPTIMIZE t` | Joins small files into bigger ones; for clustered tables, clusters new data only | Tables without predictive optimization, after big loads | Run it every few minutes on a streaming table |
| `OPTIMIZE t FULL` | Forces the whole table to be clustered again | After changing clustering keys (DBR 16.0 or later) | Schedule it every night on large tables |
| `OPTIMIZE t ZORDER BY (col)` | Old way to lay out data by several columns | Older tables that you have not moved yet | Use it on new tables: liquid clustering replaces it |
| `VACUUM t` | Deletes data files that the table no longer uses, if older than the retention period (default 7 days) | Regularly, if predictive optimization is not doing it | Set retention shorter than time travel and readers need |
| `DESCRIBE HISTORY t` | Lists versions, operations, users and metrics | Every incident review | Rely on it for versions older than log retention (default 30 days) |
| `SELECT ... VERSION AS OF 412` | Time travel (read an old version) | Finding bugs, rebuilding a report, audits | Promise it for longer than both retention settings allow |
| `RESTORE TABLE t TO VERSION AS OF 412` | Rolls the table back with a new commit | A bad load reached silver or gold | Expect it to work if VACUUM has removed the files |
| `REORG TABLE t APPLY (PURGE)` | Rewrites files to really remove rows that deletion vectors only marked as deleted | Privacy deletes where the data must really be gone, followed by VACUUM | Forget the VACUUM afterwards |
| `ALTER TABLE ... SET TBLPROPERTIES ('delta.enableChangeDataFeed' = 'true')` | Records changes to each row for later readers | Silver tables that feed gold with changes only, materialized lake views or the vector pipeline | Use it as an audit log; retention applies to it too |

```sql
-- OmniRetail's gold fact, created the 2026 way
CREATE TABLE omni.gold.fact_sales (
  order_line_id BIGINT NOT NULL,
  order_date    DATE   NOT NULL,
  store_sk      INT,
  product_sk    INT,
  customer_sk   INT,
  net_amount    DECIMAL(18,2),
  tax_amount    DECIMAL(18,2)
)
CLUSTER BY AUTO;

-- Retention by table class: two weeks of undo for gold
ALTER TABLE omni.gold.fact_sales SET TBLPROPERTIES (
  'delta.deletedFileRetentionDuration' = 'interval 14 days',
  'delta.logRetentionDuration'         = 'interval 30 days'
);

-- The quarter-close record for the auditor is a deep clone, not time travel
CREATE TABLE omni.gold.fact_sales_2026q4_close DEEP CLONE omni.gold.fact_sales;
```

Longer retention costs more storage, and it is still not an archive. A deep clone (a full separate copy) keeps its own files and history. It does not depend on any retention time ([Chapter 5](#de-delta-streaming)).

### Retention, time travel and VACUUM

Time travel needs two things:

- the **log entry** for the version;
- the **data files** that the entry points to.

They have separate retention settings, and VACUUM deletes the files. So time travel works only for the shorter of the two periods. For example, with the default settings, an auditor who comes after 20 days finds the version in the log, but no files.

```mermaid
gantt
  title Default retention on a Delta table, days after a version is replaced
  dateFormat YYYY-MM-DD
  axisFormat Day %d
  section Transaction log
  Log entry kept, logRetentionDuration 30 days :l1, 2001-01-01, 30d
  section Data files
  Old files kept, deletedFileRetentionDuration 7 days :d1, 2001-01-01, 7d
  Files removed by the next VACUUM :crit, d2, after d1, 23d
  section What works
  Time travel to this version works :t1, 2001-01-01, 7d
  History visible but time travel fails :t2, after t1, 23d
  section The auditor
  Asks to see the table as it was :milestone, a1, 2001-01-20, 0d
```

> **Watch out!** VACUUM with less than 7 days is stopped by a safety check. To run it, you must switch off `spark.databricks.delta.retentionDurationCheck.enabled = false`. If someone on your team did that, find out why. A short retention can break long-running readers and streaming queries, not only time travel.

> **War story:** In month 4, a clean-up script was meant to save storage. It ran `VACUUM … RETAIN 24 HOURS` with the safety check switched off. Later the external auditor asked to see the orders table as it was at the end of the quarter, 24 days earlier. `DESCRIBE HISTORY` still listed that version. But its files were gone. [Chapter 5](#de-delta-streaming) covers what OmniRetail changed:
>
> - retention set by type of table;
> - predictive optimization instead of one-off scripts;
> - a `DEEP CLONE` at the end of each quarter.

## Streaming semantics

A delivery promise applies to one hop (one step between two systems), not to the whole pipeline. A pipeline is only as strong as its weakest hop, unless you make that hop idempotent. For example, Event Hubs may deliver the same order twice. So the next step must recognise its id.

| Hop | Guarantee | What you do about it |
|---|---|---|
| Azure Event Hubs, including the Kafka endpoint | At-least-once (may arrive twice) | Idempotent senders help; readers must handle copies |
| Fabric Eventstreams | At-least-once | Remove copies later, using an event id |
| Auto Loader files into Delta | Exactly-once, through the checkpoint and the Delta log | Keep the checkpoint; never share one between queries |
| Structured Streaming into a Delta sink | Exactly-once | Same: the checkpoint plus the transaction log |
| `foreachBatch` with `MERGE` | Only as idempotent as your `MERGE` | Make the `MERGE` deterministic, or use `txnAppId` and `txnVersion` |
| Kafka sink from Spark | At-least-once | Deduplicate in the consumer |
| Spark real-time mode with a Kafka sink | At-least-once | Same |

Triggers and modes:

| Setting | Behaviour | Note |
|---|---|---|
| Default trigger | Next micro-batch as soon as the previous one finishes | Always-on compute |
| `processingTime="1 minute"` | A micro-batch every minute | Predictable cost and latency |
| `availableNow=True` | Process everything available now, in batches, then stop | Replaces `Trigger.Once`, which is deprecated on Databricks |
| `realTime="5 minutes"` | Real-time mode: processes without stopping, with a delay of milliseconds; the value is how often progress is saved | GA on Databricks since 2026-03-19 (DBR 16.4 or later); Kafka, Event Hubs through the Kafka connector and Kinesis; Delta is not a source or target; output mode must be update; not on serverless |
| Continuous trigger | Experimental in open-source Spark | Not supported on Databricks; use real-time mode |
| Output modes | Append, update, complete | Append with aggregations needs a watermark |
| `withWatermark("event_time", "30 minutes")` | Events up to 30 minutes late are counted; older saved state is removed | Later events may or may not be dropped; neither is promised |
| `dropDuplicatesWithinWatermark` | Removes copies by key within the watermark | DBR 13.3 LTS or later |

How a small batch is committed, and why a crash does not create copies in Delta:

```mermaid
sequenceDiagram
  autonumber
  participant SRC as Event Hubs
  participant Q as Streaming query
  participant CK as Checkpoint
  participant DL as Delta log
  Q->>CK: Write planned offsets for batch 57
  Q->>SRC: Read events in that offset range
  Q->>Q: Transform and aggregate with watermark state
  Q->>DL: Commit batch 57 as one Delta transaction
  Q->>CK: Mark batch 57 committed
  Note over Q,CK: Crash before the last step means a restart replans batch 57 with the same offsets
  Q->>DL: Commit for batch 57 already recorded, so the sink skips it
```

> 🔗 **Deep dive:** Exactly-once depends on the whole path, not on the message broker. See why in [Messaging Ch 2 · Exactly-once: the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version). A first streaming job with a watermark is in [System Design Ch 10](#sd-data-pipelines/h-databricks-structured-streaming-with-a-watermark).

## Platform chooser: Databricks vs Snowflake vs Fabric

All three can run OmniRetail's warehouse. They differ in where the data lives, how you buy compute and who the platform is built for. For example, a team that writes only SQL looks at Snowflake first. A team that trains models on the same data looks at Databricks first. The Snowflake details below are general and may not be exact: check the current Snowflake docs.

| Question | Azure Databricks | Snowflake on Azure | Microsoft Fabric |
|---|---|---|---|
| **Where the data lives** | Delta or Iceberg files in your ADLS account, governed by Unity Catalog | Snowflake-managed storage in micro-partitions; Iceberg tables GA since 2024, including Snowflake-managed storage for Iceberg since 2026 | Delta in OneLake, one per tenant; shortcuts and mirroring bring other data in without copying |
| **How compute is bought** | Clusters, serverless compute and SQL warehouses, billed for what you use; Photon is always on in SQL warehouses | Virtual warehouses (compute groups), each sized and paused on its own (check auto-suspend and sizing in the current docs) | Capacity: F2 to F8192 SKUs (sizes) in capacity units, with bursting (short extra use), smoothing (spreading the load) and throttling (slowing); pay-as-you-go billing in preview |
| **SQL serving** | Databricks SQL warehouses | Virtual warehouses | Warehouse (full T-SQL, multi-table transactions) and the read-only SQL analytics endpoint of a Lakehouse |
| **Spark and Python** | Built in and the strongest: DBR on Spark 4.x, Lakeflow pipelines, notebooks | Snowpark and other options; not built on Spark | Fabric Spark: Runtime 2.0 on Spark 4.1 and Delta 4.2, V-Order by default |
| **Streaming** | Structured Streaming, real-time mode, Lakeflow pipelines | Snowpipe Streaming (high-performance architecture GA on Azure since 2025-11-05), Dynamic Tables | Eventstreams and Eventhouse (Real-Time Intelligence) |
| **Governance** | Unity Catalog: ABAC GA, lineage to column level, OpenSharing | Horizon Catalog; Open Catalog is closed to first-time customers | OneLake catalog and OneLake security; Purview keeps security and compliance |
| **Best for** | Teams with strong engineering, large Spark workloads, ML and AI on the same data | Teams who work mainly in SQL and want a managed warehouse with little tuning | Organisations that use Microsoft and want BI, data and real-time on one capacity |
| **Watch out for** | General clusters running scheduled jobs; too many clusters | Warehouses left running; credits used by forgotten schedules | Everyone shares one capacity: a heavy job can slow down the CEO's dashboard |

```mermaid
flowchart TD
  q1{"Is most of the work<br/>Spark, Python or ML?"}
  q2{"Is the organisation<br/>standardising on<br/>Power BI and Microsoft 365?"}
  q3{"Does the team want<br/>SQL only, with<br/>very little tuning?"}
  q4{"Must one capacity<br/>serve BI and engineering?"}
  dbx["Databricks for engineering,<br/>serve gold where users are"]
  fab["Fabric, with workspace<br/>capacity isolation"]
  snow["Snowflake, with Iceberg<br/>for open access"]
  mix["Lakehouse on Databricks,<br/>Fabric for BI via<br/>mirroring or shortcuts"]
  q1 -->|"yes"| dbx
  q1 -->|"no"| q2
  q2 -->|"yes"| q4
  q2 -->|"no"| q3
  q3 -->|"yes"| snow
  q3 -->|"no"| dbx
  q4 -->|"yes"| fab
  q4 -->|"no, isolate them"| mix
```

> **Interview tip:** The best answer is rarely "one platform". Say these things:
>
> - where the data lives (open formats in storage you own);
> - what each engine is best at;
> - how you avoid lock-in (being stuck with one vendor). Use Delta or Iceberg and a catalogue that outside engines can read. Hide no business logic in one vendor's own features.
>
> [Chapter 6](#de-warehouse-showdown) is OmniRetail's decision, with Seema's numbers.

## Vector sync patterns

Nikhil's chatbot used `products-v1` in Azure AI Search. Since month 6 it uses `products-v2`. The index is a table fed by a pipeline, like any other. It needs the same care: loads of changes only, deletes and versions.

| Pattern | How it works | Good for | Breaks when |
|---|---|---|---|
| **Nightly full re-embed** | Embed every product again (turn its text into numbers), and rebuild the index | Test versions and very small catalogues | Cost grows with the catalogue; 429 throttling (too many requests); prices can be up to a day old; deleted products stay until the rebuild |
| **Incremental by watermark** | Embed again only the rows changed since the last run | Content that mostly gets new items | Deletes cannot be seen, exactly as in data copying |
| **CDC with a content hash** | Read changes from silver (Change Data Feed); hash (fingerprint) the text you embed; embed again only when the hash changes; send changes to other fields without embedding; send deletes as delete actions | Real product catalogues where price and stock change often | You embed fields that change often, such as price, so every change forces a new embedding |
| **Pull indexer with integrated vectorization** | Azure AI Search indexer reads the source and calls an embedding skill | Simpler setups with supported sources | You need custom change logic or complex deletes; check the current change- and deletion-detection options |
| **Blue-green index versions** | Build `products-v2` next to `products-v1`, check it, switch the app, remove v1 | Changing the embedding model, dimensions, chunking (text cutting) or analysers | You try to upgrade the old index: you cannot upgrade between embedding models, so every vector must be made again |

The rule that fixed the old prices: **price is not meaning.** Do not put fast-changing facts, such as price and stock, into the text you embed. Store them as fields that you can filter and read, and update them with a merge. Then a price change costs one small index update, not an embedding call. For example, a tent is on offer this weekend. One field changes, and its description stays as it is.

```mermaid
flowchart TD
  ev["Change from silver.products<br/>Change Data Feed"]
  del{"Delete or<br/>discontinued?"}
  hash{"Hash of embeddable<br/>text changed?"}
  rm["Delete action<br/>on products-v2"]
  emb["Embed in batches,<br/>honour Retry-After on 429"]
  up["mergeOrUpload<br/>vector plus fields"]
  meta["merge<br/>price, stock, flags only"]
  log["Record hash, version<br/>and run_id"]
  ev --> del
  del -->|"yes"| rm --> log
  del -->|"no"| hash
  hash -->|"yes"| emb --> up --> log
  hash -->|"no"| meta --> log
```

> 🔗 **Deep dive:** The RAG track teaches how to chunk and embed well, and which index and search settings to choose. See its [chunking](#rag-chunking), [embeddings and indexes](#rag-embeddings-indexes) and [memory and security](#rag-memory-security) chapters, and [Azure AI Playbook Ch 3 · Step 13: freshness and operations](#azure-rag-search/h-step-13-freshness-and-operations). [Chapter 7](#de-vector-pipelines) covers the pipeline.

## Data contract fields (ODCS)

A data contract is an agreement, with versions, between the team that produces a dataset and the teams that use it. OmniRetail writes contracts in the **Open Data Contract Standard (ODCS)**. It comes from the Bitol project, a Linux Foundation AI and Data project. v3.2.0 is current.

The field names below only show the shape. Check the ODCS v3.2.0 schema before you validate against it.

| Section | Key fields | What OmniRetail puts there |
|---|---|---|
| **Fundamentals** | `apiVersion`, `kind`, `id`, `name`, `version`, `status` | `DataContract`, a stable id, semantic version, `active` |
| **Ownership** | `domain`, `dataProduct`, `team`, `roles` | Sales domain, the `fact_sales` product, Anita's team as owner |
| **Description** | `description.purpose`, `usage`, `limitations` | What revenue means here, and what it doesn't include |
| **Schema** | `schema[].name`, `physicalName`, `properties[]` with `name`, `logicalType`, `physicalType`, `required`, `unique`, `primaryKey`, `classification`, `description` | Every column, its type, unit and sensitivity: `price` is USD, decimal, not cents |
| **Quality** | `quality[]` rules at dataset or column level | Row-count bounds, null limits, value ranges, uniqueness |
| **Service levels** | `slaProperties[]` such as freshness, latency, retention | "`fact_sales` checked by 06:30 on 99% of days" |
| **Infrastructure** | `servers[]` | Catalog `omni`, schema `gold`, the platform |
| **Support and lifecycle** | `support`, `price`, `tags`, `customProperties`, `contractCreatedTs` | Channel for questions, deprecation dates |

```yaml
# Shape only: check field names against the ODCS v3.2.0 schema
apiVersion: v3.2.0
kind: DataContract
id: omni-silver-orders
name: silver.orders
version: 2.1.0
status: active
domain: sales
description:
  purpose: One row per order line, latest state, from Azure SQL CDC
  limitations: Excludes test orders and staff purchases
schema:
  - name: orders
    physicalName: omni.silver.orders
    properties:
      - name: order_line_id
        logicalType: integer
        required: true
        unique: true
        primaryKey: true
      - name: unit_price
        logicalType: number
        physicalType: DECIMAL(18,2)
        required: true
        description: Unit price in US dollars, not cents
        quality:
          - type: sql
            description: Prices are plausible dollar amounts
            query: SELECT COUNT(*) FROM omni.silver.orders WHERE unit_price <= 0 OR unit_price > 10000
            mustBe: 0
slaProperties:
  - property: freshness
    value: 30
    unit: minutes
```

> 🔗 **Deep dive:** To learn why contracts exist, and how teams agree on one, read [EA Ch 8 · Data contracts: an API for data](#ea-data-ai/h-data-contracts-an-api-for-data). [Chapter 8](#de-quality-governance) enforces them in the pipeline.

## Quality check types

One check is never enough. For example, all rows can be there, with good keys, and every price can still be wrong.

| Check | Question it answers | Example at OmniRetail | Where it runs |
|---|---|---|---|
| **Schema** | Did the shape change? | A new column in the middle of the orders export | Bronze landing; contract validation in CI |
| **Freshness** | Is it recent enough? | Orders for yesterday complete by 05:30 | Before gold publish; anomaly detection on tables |
| **Volume** | Is the row count believable? | Yesterday's orders are within the expected range for that weekday | Bronze and silver |
| **Completeness** | Are required values present? | `store_id` never null | Silver |
| **Uniqueness** | Is the key unique? | One row per `order_line_id` | Silver and gold |
| **Validity and range** | Are values believable? | `unit_price` between 0 and 10,000 dollars | Silver |
| **Referential** | Do keys match a dimension (lookup table)? | Every `product_sk` exists in `dim_product` | Gold |
| **Distribution** | Did the spread of values change? | The average price became 100 times bigger overnight: dollars became cents | Silver, with anomaly detection (finding unusual values) |
| **Reconciliation** | Does it agree with the source? | Daily revenue in gold is within 0.1% of the source system's own total | Gold, before publish |
| **Business rule** | Do the numbers add up? | `net_amount + tax_amount = gross_amount` | Gold |

What you do on failure is as important as the check:

- **Warn** while you are still tuning a new check.
- **Drop or quarantine** (set aside) bad rows in silver.
- **Fail** the update when the contract is broken or totals do not agree in gold.

How each tool writes them:

| Tool | Syntax |
|---|---|
| Lakeflow pipelines | `@dp.expect`, `@dp.expect_or_drop`, `@dp.expect_or_fail`; in SQL, `CONSTRAINT ... EXPECT (...) ON VIOLATION DROP ROW` or `FAIL UPDATE` |
| Fabric materialized lake views | `CONSTRAINT name CHECK (expr) ON MISMATCH DROP` or `FAIL` |
| dbt | Data tests in YAML, model contracts for column names and types, unit tests in CI |
| Great Expectations (GX Core 1.25) | Expectation suites in Python |
| Soda Core v4 | YAML contracts checked with `soda contract verify`; note the v4 licence is Elastic License 2.0 |
| Databricks data quality monitoring | Anomaly detection for freshness and completeness; data profiling per table |

```mermaid
flowchart LR
  src["Source change"]
  g1["Gate 1 · bronze<br/>schema and volume"]
  g2["Gate 2 · silver<br/>validity, uniqueness,<br/>distribution"]
  q["Quarantine table<br/>with reason"]
  g3["Gate 3 · gold<br/>reconciliation and<br/>business rules"]
  pub["Publish gold<br/>and refresh dashboard"]
  stop["Stop and alert<br/>owner from the contract"]
  src --> g1 --> g2 --> g3 --> pub
  g1 -.->|"schema break"| stop
  g2 -.->|"bad rows"| q
  g2 -.->|"distribution shift"| stop
  g3 -.->|"totals disagree"| stop
```

> **War story:** In month 7 the pricing team changed the price field from dollars to cents. They meant no harm. Every row was valid: a positive number, not null, the right type. Only a distribution check would have seen that the average price was now a hundred times bigger. OmniRetail did not have one yet. [Chapter 8](#de-quality-governance) shows the contract change that would have caught it in the source team's pull request (code review).

## FinOps levers

These are the actions that reduced OmniRetail's **$60K/month** bill, roughly from least work to most. Start at the top: a warehouse that nobody uses is the easiest thing to switch off. Savings depend completely on your workload. So this table does not promise any percentage.

| Lever | What to do | Platform notes |
|---|---|---|
| **Stop idle compute** | Auto-stop clusters and SQL warehouses; auto-suspend Snowflake warehouses; pause development Fabric capacities | A common finding: a Snowflake X-Large warehouse left running for two months with auto-suspend off |
| **Job compute for jobs** | Run scheduled work on job compute or serverless, never on general (all-purpose) clusters | General compute is for people who are exploring data, not for pipelines |
| **Right-size** | Start small; make it bigger only when query history shows the need | Bigger is not always faster when the real problem is skew |
| **Prune** (skip unneeded files) | Liquid clustering, statistics, filters on clustered columns | If full scans happen because pruning fails, fix the data layout, not the size |
| **Fix file sizes** | Optimized writes, auto compaction, predictive optimization | 2.1 million small files in `bronze.orders_raw` cost compute on every read |
| **Process only changes** | Change Data Feed, incremental materialised views, MLV incremental refresh | The most common waste is rebuilding all history every night |
| **Stop very long queries** | Time limits on warehouse statements; budgets for each job | Databricks time limits at warehouse level are GA |
| **Separate workloads** | Separate warehouses or capacities for BI, engineering and one-off queries | On Fabric, all workspaces on one capacity share its smoothing and throttling |
| **Commit when stable** | Buy reservations or commitments (discount for a promise to use) after you know the normal use | Commit after the clean-up, not before |
| **Make cost visible** | Tags on every job and warehouse; cost for each data product from the billing system tables | Show teams their cost first; bill them when they trust the numbers |

```mermaid
mindmap
  root((Data FinOps))
    Stop paying for idle
      Auto-stop and auto-suspend
      Pause dev capacity
      Serverless for spiky work
    Do less work
      Incremental processing
      Pruning with clustering
      Compact small files
    Pay the right rate
      Job compute not all-purpose
      Right-size from history
      Commitments when stable
    Make it visible
      Tags per data product
      Cost per gold table
      Budgets and anomaly alerts
```

> 🔗 **Deep dive:** The FinOps practice itself, including unit economics (cost per unit) and showback vs chargeback, is in [EA Ch 6 · Showback vs chargeback](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars). Azure budgets, anomaly alerts and tag policy are in [Azure Infrastructure Ch 8 · Budgets, anomaly alerts and tagging](#az-cost/h-budgets-anomaly-alerts-and-tagging-making-cost-visible).

## Current names: old name to new name

| Old name | Current name | Since, or status | Note |
|---|---|---|---|
| Delta Live Tables (DLT) | Lakeflow Spark Declarative Pipelines (Lakeflow pipelines) | 2025, renamed again since | `from pyspark import pipelines as dp`; `@dp.table`, `@dp.materialized_view`; old `import dlt` still runs |
| Databricks Workflows or Jobs | Lakeflow Jobs | Current | Under "Jobs & Pipelines" |
| Databricks Asset Bundles | Declarative Automation Bundles | Current | Still `databricks.yml` and the Databricks CLI |
| Delta Sharing | OpenSharing | 2026-06-10 | Non-breaking; legacy open-recipient tokens issued before 2026-02-25 expire on 2027-02-25 |
| Lakehouse Monitoring | Data quality monitoring | Current | Anomaly detection plus data profiling |
| Pipelines on Databricks SQL | Standalone pipelines | GA 2026-11-11 | |
| Partitioning plus ZORDER | Liquid clustering, `CLUSTER BY AUTO` | GA on DBR 15.4 LTS | Teach ZORDER as legacy |
| `Trigger.Once` | `availableNow=True` | Deprecated on DBR 11.3 LTS and later | |
| Airflow Datasets | Airflow Assets | Airflow 3.0 | |
| Airflow SLAs | Deadline Alerts | Airflow 3.0 | |
| Airflow SubDAGs | TaskGroups and Assets | Removed in Airflow 3.0 | |
| ADF Managed Airflow (Workflow Orchestration Manager) | Apache Airflow job in Fabric | No new ADF instances since 2026-01-01 | Fabric job docs list Airflow 2.10.5; check Airflow 3 support |
| ADF self-hosted IR | On-premises data gateway (in Fabric) | Current | |
| ADF linked services | Fabric connections | Current | |
| ADF global parameters | Fabric variable libraries | Current | |
| ADF Mapping Data Flows | Dataflow Gen2 MDF transforms (in Fabric) | GA | ADF data flows themselves aren't retired |
| ADF CDC items | Fabric Copy job | Copy job CDC GA September 2026 | |
| Azure Synapse Link | Fabric mirroring | Current | |
| Synapse Data Explorer | Fabric Eventhouse | Retired 2025-10-07 | |
| Synapse Spark | Fabric Spark (Runtime 2.0) | Synapse frozen at Spark 3.5, not retired | |
| Power BI Premium P SKUs | Fabric F SKUs | P SKUs retiring | F2 to F8192 |
| Purview Unified Catalog and Data Map governance | OneLake catalog (Fabric) and Unity Catalog | Announced 2026-11-12, end of support 2027-11-12 | Purview security and compliance stay |
| dbt Fusion engine | dbt | GA 2026-09-16 | Free, proprietary licence |
| dbt Core v2 | dbt OSS | GA 2026-09-16 | Apache 2.0; dbt Core 1.x still maintained at 1.12.8 |
| dbt Cloud | dbt platform | 2025 | Explorer became Catalog |
| Polaris Catalog | Snowflake Open Catalog, now closed to new customers in favour of Horizon Catalog | Check current status | Apache Polaris is a top-level Apache project |

## Rules of thumb

**Loads and layers**

1. If a load is not safe to run twice, it is not finished.
2. Move a watermark forward only after the data it describes is committed.
3. Save raw data first. Bronze lets you undo mistakes.
4. Silver merges on business keys and sets bad rows aside. It never drops them without telling anyone.
5. Gold is a promise: an owner, a contract, quality checks and a written definition.
6. Decide the grain (what one row means) of every fact table before you write any SQL.
7. If you ever rebuild, make keys from hashes of business keys, not from identity (auto-number) columns.
8. Read columns by name, never by position.

**Ingestion**

9. Never run `SELECT *` on production for reports.
10. A watermark cannot see a delete. If deletes matter, use Change Tracking or CDC.
11. Use `rowversion` rather than a time column that the application updates.
12. Every PostgreSQL replication slot needs a reader and an alert on kept WAL.
13. Keep CDC data longer than your longest possible failure.

**Orchestration**

14. One pipeline with parameters and a control table is better than 500 copies.
15. Every pipeline has a time limit, a retry rule and an alert that a person will see.
16. Run backfills slowly and on purpose, never because a trigger's start date was in the past.
17. Do not start anything new on Airflow 2 or on ADF Managed Airflow.
18. Run your orchestration on the platform where most work happens, unless you really work across many systems.

**Spark and Delta**

19. If one task is much slower than the rest, think of skew first.
20. Fix how the data is spread before you add memory.
21. Broadcast small dimension tables. Use salting only when you cannot broadcast.
22. New Delta tables use liquid clustering. Partitioning and ZORDER are old methods on Databricks.
23. Do not partition tables under 1 TB.
24. Run `VACUUM DRY RUN` before the first real VACUUM. Never shorten retention without asking who needs time travel.

**Streaming**

25. Exactly-once belongs to a whole path, not to one product. Check every hop.
26. One checkpoint for each query. Never share it, and do not delete it without thought.
27. Write it as a stream and schedule it with `availableNow`. Pay for always-on only when the fast result is worth it.
28. A watermark says how late is too late. Choose it from real data, not from a guess.

**Platforms, AI and trust**

29. Keep data in open formats in storage you own, whatever engine reads it.
30. Price is not meaning: do not embed fields that change every day.
31. Deletes must reach the vector index, or the chatbot will suggest products you no longer sell.
32. A new embedding model needs a new index version. You cannot upgrade the old one.
33. The most useful quality check is often a distribution check. A broken contract can produce rows that look completely correct.
34. Every job and warehouse has an owner tag, or it gets switched off.
35. All-purpose clusters are for people. Jobs run on job compute or serverless.

## Next steps

- [The OmniRetail Data story and cross-link map](#de-story)
- [Chapter 1: ETL vs ELT and the medallion architecture](#de-elt-medallion)
- [Interview bank, Tier 1](#de-interview-tier1)

## Sources

- Microsoft Learn: Azure Data Factory introduction, activities, triggers, integration runtimes and Mapping Data Flow compute retirement (learn.microsoft.com/azure/data-factory).
- Microsoft Learn: Fabric Data Factory compared with Azure Data Factory, Copy job, Apache Airflow job and dbt job (learn.microsoft.com/fabric/data-factory).
- Microsoft Learn: Fabric mirroring, OneLake shortcuts, Lakehouse vs Warehouse decision guide, Spark runtimes, materialized lake views, capacity throttling and licences (learn.microsoft.com/fabric).
- Microsoft Learn (learn.microsoft.com/azure/databricks): Azure Databricks liquid clustering, predictive optimization, VACUUM, deletion vectors and file sizing. Also Lakeflow pipelines and expectations, and Lakeflow Jobs. Also Unity Catalog lineage and ABAC, OpenSharing and release notes.
- Microsoft Learn: Azure AI Search vector indexes and document actions; Azure OpenAI embedding models (learn.microsoft.com/azure/search, learn.microsoft.com/azure/foundry).
- Microsoft Partner Center announcements, November 2026: Microsoft Purview data governance retirement.
- Databricks documentation: Structured Streaming triggers, real-time mode, watermarks and Delta Lake streaming (docs.databricks.com).
- Apache Spark 4.3.0 documentation: SQL performance tuning and AQE configuration (spark.apache.org/docs/latest).
- Delta Lake release notes 4.0 to 4.4.1 (github.com/delta-io/delta/releases).
- Apache Iceberg table specification (iceberg.apache.org/spec).
- Apache Airflow: supported versions and "Upgrading to Airflow 3" (airflow.apache.org/docs).
- dbt Labs: "dbt v2 is GA", model contracts and supported data platforms (docs.getdbt.com).
- Snowflake documentation: Iceberg tables, Open Catalog, Dynamic Tables and Snowpipe Streaming (docs.snowflake.com).
- Debezium 3.7 documentation, PostgreSQL connector (debezium.io).
- Bitol, Open Data Contract Standard v3.2.0 (github.com/bitol-io/open-data-contract-standard).
- The Kimball Group, dimensional modelling techniques (kimballgroup.com).
