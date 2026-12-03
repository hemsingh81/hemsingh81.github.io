---
title: Data orchestration and platform cheat sheet
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: One page to keep open in design reviews, incidents and interviews, with choosers for ETL vs ELT, ingestion, ADF activities and triggers, orchestrators and platforms, the four Spark killers, Delta commands, streaming guarantees, vector sync, data contracts, quality checks, FinOps levers, the 2026 names table and rules of thumb.
---

## In short

This is the page OmniRetail Data's engineers keep pinned. It doesn't teach. The chapters do that. It **decides**: which load pattern, which ingestion method, which trigger, which orchestrator, which fix for a slow Spark stage, which Delta command, which platform. Every section links to the chapter that explains why.

Four things on this page settle most arguments:

1. **The idempotency table.** If a load isn't on it, it isn't safe to re-run.
2. **Watermark vs CDC vs Change Tracking.** Most ingestion bugs are a watermark used where deletes matter.
3. **The four Spark killers.** Skew, spill, OOM and small files explain almost every slow job OmniRetail had.
4. **The rules of thumb.** Thirty-odd sentences the team now quotes back at each other in reviews.

Versions and statuses here were checked in early December 2026: Apache Spark 4.3.0, Delta Lake 4.4.1, Apache Iceberg 1.12.0 with a final v3 spec, Airflow 3.4.0 with Airflow 2 past end of life, dbt v2 GA, Fabric Runtime 2.0 GA. These move monthly. Treat every number here as a starting point and check the current docs before you build.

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

**ETL** reshapes data on the way in: extract, transform in a separate engine, load the finished result. **ELT** lands the data first and transforms it inside the platform. On a lakehouse, ELT is the default, because storage is cheap, compute is elastic and keeping the raw copy makes every mistake recoverable.

| Question | ETL | ELT |
|---|---|---|
| Where does transformation run? | In a separate engine before the target: SSIS, ADF Mapping Data Flows, a Python script | Inside the platform: Spark, SQL warehouse, dbt, Lakeflow pipelines |
| Is the raw data kept? | Usually not | Yes, in bronze |
| A bug in the transform last month? | Re-extract from the source, if it still has the data | Rebuild silver and gold from bronze |
| Upstream schema change | Breaks the transform before load, or worse, loads wrong data silently | Lands in bronze; caught by schema checks before silver |
| Load on the source system | Often higher: transform logic may query the source repeatedly | One extract, ideally of changes only |
| Choose it when | Personal data must be masked or dropped before it lands anywhere; the target can't transform; a strict file format is required on the way in | Almost everything else on Databricks, Fabric or Snowflake |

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

> **Aha!** ELT doesn't mean "no transformation before landing". OmniRetail still hashes a few personal-data columns in flight for the loyalty feed, because Kalpana won't allow raw email addresses in bronze. ELT is the default; ETL is the exception you choose for a reason ([Chapter 1](#de-elt-medallion)).

### Batch or streaming

| Question | Batch | Micro-batch streaming | Real-time streaming |
|---|---|---|---|
| Typical latency | Hours | Seconds to minutes | Milliseconds |
| Spark trigger | `availableNow=True` on a schedule | `processingTime="1 minute"` or default | `realTime="5 minutes"` on Databricks (the value is a checkpoint interval, not a latency) |
| Cost profile | Pay only while it runs | Always-on compute unless you use `availableNow` | Always-on, sized for peak |
| Good for at OmniRetail | `gold.fact_sales`, finance, most dashboards | Stock levels, order status, product changes for the chatbot | Fraud signals and personalisation, if a business case appears |

A rule OmniRetail adopted: **write the pipeline as a stream, schedule it as a batch.** A Structured Streaming query with `availableNow=True` processes everything new and stops. Move to a continuous trigger later by changing one line, not rewriting the job.

> 🔗 **Deep dive:** The general batch-versus-stream decision is in [System Design Ch 10 · Part C: batch versus stream processing](#sd-data-pipelines/h-part-c-batch-versus-stream-processing). This page adds the Spark triggers and their costs.

## Medallion layer rules

| Rule | Bronze | Silver | Gold |
|---|---|---|---|
| **Purpose** | Land exactly what arrived | Clean, typed, deduplicated, conformed | Business-shaped for a known set of questions |
| **Write pattern** | Append only | `MERGE` on business keys; SCD2 for history | Slice rebuild or `MERGE`; materialised views |
| **Schema** | Source schema plus metadata columns; unknown fields kept in a rescued-data column | Enforced and typed; evolution is a reviewed change | Contracted; breaking changes need a new version |
| **Metadata columns** | `_run_id`, `_ingested_at`, `_source_file` or offset | `_run_id` of the last update, `_valid_from`, `_valid_to` for SCD2 | Owner, contract version, certification |
| **Bad data** | Kept as is | Quarantined to a side table with the reason, never silently dropped | Blocked by a quality gate before publish |
| **Who reads it** | Data engineers | Engineers, data scientists, analysts building new products | Dashboards, semantic layer, AI, finance |
| **Personal data** | Restricted access; mask or hash in flight where policy says so | Masked by policy (ABAC or views) | Only what the consumer is entitled to |
| **OmniRetail names** | Container `bronze`, schema `omni.bronze` | Container `silver`, schema `omni.silver`, for example `silver.dim_customer` | Container `gold`, schema `omni.gold`, for example `gold.fact_sales` |

A row's life through the layers, including the paths people forget:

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

> **Watch out!** "Gold" isn't a quality badge you award a table because it's important. A table is gold when it has an owner, a contract and quality gates that block a bad publish. Until then it's silver with a nicer name.

## Idempotency patterns

A load is **idempotent** when running it twice leaves the same result as running it once. Every OmniRetail load uses at least one of these:

| Pattern | How it works | Use it for | The trap |
|---|---|---|---|
| **Slice overwrite** | Replace exactly the rows for one well-defined slice, such as one `order_date`, in one atomic commit: Delta `replaceWhere`, partition switch in SQL Server | Daily facts rebuilt from silver | The slice predicate must match what you wrote, or you delete rows you didn't reload |
| **MERGE on a business key** | Update if the key exists, insert if not; deduplicate the source first | Silver tables fed by CDC or incremental extracts | Delta `MERGE` fails when several source rows match one target row; deduplicate by key and latest change first |
| **Run ledger** | Record each `run_id` and its slice in a control table; skip or replace if already done | Any job an orchestrator might retry | Write the ledger entry in the same commit as the data, or after it, never before |
| **Stage and swap** | Load into a staging table, validate, then swap names or switch partitions atomically | Warehouse tables read by dashboards during the load | A swap across two transactions isn't atomic; readers can see neither or both |
| **File-level exactly-once** | The ingestion engine records which files it loaded: Auto Loader's checkpoint, `COPY INTO`'s load history | Landing files into bronze | Re-uploading a fixed file under the same name may be skipped; use a new name or force a reload deliberately |
| **Transactional streaming writes** | In `foreachBatch`, pass `txnAppId` and `txnVersion` (the batch id) so Delta ignores a repeated batch | Streaming upserts into Delta | Starting from a new checkpoint needs a new `txnAppId`, or every batch is skipped |
| **Deterministic keys and values** | Surrogate keys from a hash of business keys; no `current_timestamp()` or random values in data | Dimensions and facts rebuilt from scratch | Identity columns give different keys on every rebuild |
| **Watermark after commit** | Advance `etl.watermarks` only after the target commit succeeds | Every incremental extract | Advancing first loses rows forever when the load fails |

A retry-safe nightly load, as OmniRetail runs it after Chapter 1:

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

The three snippets that cover most cases (PySpark and Spark SQL on Delta; table and column names from the story):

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

`UPDATE SET *` and `INSERT *` assume matching columns; list them explicitly once metadata columns differ.

> 🔗 **Deep dive:** Idempotency keys for APIs and message consumers are in [Services Ch 5 · How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) and [Messaging Ch 2 · Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless). The batch patterns above are the same idea applied to tables.

> **Mini-challenge:** OmniRetail's loyalty load appends yesterday's transactions to `silver.loyalty_txn` and then advances the watermark. The append succeeds; the watermark update fails on a network blip. The orchestrator retries the whole pipeline. What happens, and what's the smallest change that fixes it?

<details><summary>Answer</summary>

The retry reads from the old watermark and appends the same transactions again, so the day is doubled. The smallest fix is to make the write itself idempotent: replace the append with a `MERGE` on `transaction_id`, or a `replaceWhere` on the transaction date slice. Then the watermark becomes an optimisation, not a correctness guarantee, and a retry is harmless whichever step failed.

</details>

## Watermark vs CDC vs Change Tracking

Three ways to read only what changed in an operational database. The difference that matters most: **a watermark can't see a row that's gone.**

| Question | High-watermark query | Change Tracking (Azure SQL, SQL Server) | CDC (Azure SQL and SQL Server CDC, PostgreSQL logical replication) |
|---|---|---|---|
| **How it works** | `WHERE modified_at > @last` on an indexed column | The engine records the keys of changed rows and a version number; you join back to the table for current values | A log reader turns committed transaction-log records into change rows with before and after values |
| **Sees deletes?** | No, unless the app soft-deletes | Yes, as key plus operation `D` | Yes, with the deleted row's values |
| **Sees every intermediate change?** | No, only the latest state at read time | No, only that a row changed | Yes, every insert and update, in commit order |
| **Load on the source** | One range query per run; heavy without the right index | Small synchronous overhead on every write | Asynchronous log reading; storage for change tables or retained WAL |
| **Setup** | A reliable `modified_at` or `rowversion` column, plus an index | Enable on the database and each table, with a retention period | Enable CDC per table on SQL; on PostgreSQL set `wal_level = logical`, then a publication and a replication slot |
| **Falls over when** | Clocks or long transactions commit rows with older timestamps than the watermark | The reader falls behind retention; check the minimum valid version and fully reload | A PostgreSQL slot's consumer stops, so WAL piles up until the disk fills; SQL CDC cleanup removes changes you hadn't read |
| **Choose it for** | Append-mostly tables with no hard deletes, such as clickstream or audit logs | Medium-change tables where you need deletes but not history | High-change tables, deletes that matter, history, or event-driven consumers |

Mechanism details that are easy to get wrong:

- **`rowversion` beats `datetime`.** On Azure SQL a `rowversion` column increases on every change and doesn't depend on application clocks. A `modified_at` set by the app can be wrong, late or missing.
- **SQL CDC retention.** The cleanup job's default retention is about three days. If ingestion is down longer, changes are gone. Check the current default and set it to cover your worst outage.
- **Azure SQL Database runs CDC without SQL Agent**, on a built-in scheduler. Tier and scaling requirements apply; check the current docs before enabling it on a small database.
- **PostgreSQL slots hold WAL forever** if nobody reads them. Alert on retained WAL per slot, and drop slots that no longer have a consumer. On flexible server, `wal_level` is a server parameter that needs a restart.

> 🔗 **Deep dive:** Why the WAL is the source of truth, and why a stalled slot or long transaction hurts the whole server, is in [Databases Ch 5 · The write-ahead log: write the diary first](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first) and [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back). CDC options on Azure, including Debezium into Event Hubs, are compared in [Messaging Ch 3 · Change data capture options on Azure](#messaging-outbox/h-change-data-capture-options-on-azure).

### The ingestion chooser

```mermaid
flowchart TD
  a{"Do hard deletes<br/>matter downstream?"}
  b{"Is there a reliable<br/>change column?"}
  c{"Do you need every<br/>intermediate change?"}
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

Managed options, December 2026 status (check before you design around them):

| Option | What it does | Status worth knowing |
|---|---|---|
| **Fabric mirroring** | Replicates a source into Delta in OneLake, as fast as every 15 seconds, with a SQL analytics endpoint | GA for Azure SQL Database, SQL Managed Instance, SQL Server, Azure Database for PostgreSQL, Cosmos DB, Snowflake, Oracle, BigQuery and others; replication stops if the capacity is paused |
| **Fabric Copy job** | Copies without a pipeline: full, watermark-incremental or CDC, writing append, overwrite, merge or SCD Type 2 | CDC, SCD Type 2 and audit columns went GA in September 2026; runs behind an on-premises or VNet gateway |
| **Lakeflow Connect** | Managed connectors into Databricks | Query-based connectors (cursor column, no CDC) for SQL Server, PostgreSQL, Oracle and others GA since May 2026; a PostgreSQL integrated CDC pipeline is Beta |
| **Debezium** | Open-source CDC into Kafka, Event Hubs (through Debezium Server) or other sinks | 3.7.x is current; set `plugin.name=pgoutput` explicitly for managed PostgreSQL |

### Watermark rules that prevent lost rows

1. **Read with an overlap.** Use `>=` on the last value, or subtract a small safety window, and deduplicate downstream with `MERGE`. A strict `>` loses rows that share the boundary value.
2. **Bound the upper end.** Capture `@to = MAX(rowversion)` or the current time at the start, read `> @from AND <= @to`, and store `@to`. Otherwise rows committed during the read are skipped next time.
3. **Advance after commit.** Update `etl.watermarks` only after the target write commits. See the [idempotency patterns](#de-cheatsheet/h-idempotency-patterns).
4. **Index the column.** Without an index on the watermark column, every incremental read is a full scan, and Umesh is right to say no.

> 🔗 **Deep dive:** Why the hourly `SELECT *` blocked checkout, and what RCSI does and doesn't solve, is in [Databases Ch 4 · RCSI and snapshot isolation: reading old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions). [Chapter 2](#de-oltp-ingestion) turns it into an ingestion design.

## ADF activity and trigger chooser

Azure Data Factory is still supported and documented. Microsoft recommends **Fabric Data Factory** for new work and offers upgrade paths for existing factories. OmniRetail runs ADF today, so this section covers ADF first and the Fabric equivalent last.

### Activities

| You need to | Use | Watch out for |
|---|---|---|
| Move data from A to B | **Copy** | Pick the integration runtime deliberately; use a staged copy for some sink types |
| Read config rows, such as `etl.ingestion_control` | **Lookup** | Lookup returns a limited number of rows and bytes; check the current limit and page through larger control tables |
| Loop over sources | **ForEach** | Parallel by default with a batch-count limit; ForEach can't contain another ForEach, so put the inner loop in a child pipeline |
| Call a child pipeline | **Execute Pipeline** | Set "wait on completion" when the parent must know the result |
| Branch | **If Condition**, **Switch** | Keep expressions short; move complex logic into a stored procedure or notebook |
| Wait for a file or condition | **Validation**, **Until**, **Get Metadata** | Always set a timeout, or a missing file waits for days |
| Run SQL | **Stored Procedure**, **Script** | Use them to advance watermarks and write the run ledger |
| Run Spark | **Databricks Notebook**, **Python** or **Jar** activity | Use job clusters or serverless, not an always-on all-purpose cluster |
| Transform without code | **Mapping Data Flow** | Runs on Spark; Memory Optimized compute retires on 2027-04-01, so use General Purpose |
| Stop with a clear message | **Fail** | Use it in error paths so alerts say what failed, not just that something did |

### Triggers

| Trigger | Fires | Backfill? | Use it for | Trap |
|---|---|---|---|---|
| **Schedule** | On a wall-clock schedule | No | Most nightly and hourly jobs | Overlapping runs if a run takes longer than the interval |
| **Tumbling window** | For fixed, non-overlapping time slices, past and future | Yes, from the start time | Slice-based loads that must cover every window exactly once, with dependencies between windows | A start time months in the past plus high concurrency launches hundreds of windows at once: the backfill storm |
| **Storage event** | When a blob is created or deleted, through Event Grid | No | Files that arrive unpredictably, such as the ERP export | Partial uploads; trigger on a completion marker file, not the data file |
| **Custom event** | When an Event Grid custom topic receives an event | No | Upstream systems announcing "data ready" | Event schema becomes a contract; version it |
| **Manual or API** | When called | n/a | Reruns and backfills under control | Nobody remembers who ran it; log the caller |

> **Watch out!** A tumbling window trigger with a start time far in the past and high concurrency queues every missing window at once. That's OmniRetail's month-2 backfill storm, told in [Chapter 3](#de-adf-orchestration). Use a realistic start time, low concurrency, and a separate, throttled backfill pipeline.

### The metadata-driven pattern

One parameterised pipeline replaces hundreds of hand-built ones. The control table says what to load; the pipeline says how.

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
| Pipelines with a publish step | Pipelines with no publish step and no datasets | About 90% of ADF activities are available, per Microsoft |
| Linked services | Connections | |
| Azure IR, auto-resolve IR | Not needed | |
| Self-hosted IR | On-premises data gateway | Windows only, no containers, up to 10 nodes |
| Managed VNet | VNet data gateway in your VNet | Managed VNets and private endpoints in Fabric Data Factory are "to be determined" |
| Mapping Data Flows | Dataflow Gen2 "MDF transforms" on Spark | Upgraded automatically where eligible |
| ADF CDC items | Copy job | |
| Global parameters | Variable libraries | |
| Managed Airflow (Workflow Orchestration Manager) | Apache Airflow job | No new ADF Managed Airflow instances since 2026-01-01; the Fabric job documentation lists Airflow 2.10.5, so check Airflow 3 support before migrating |
| SSIS integration runtime | No equivalent yet | Keep SSIS packages on ADF until there is one |

## Orchestrator chooser

| | **ADF** | **Fabric Data Factory** | **Databricks Lakeflow Jobs** | **Airflow 3** | **Dagster** |
|---|---|---|---|---|---|
| **Model** | Low-code pipelines and activities | Low-code pipelines, Copy job, Dataflow Gen2, dbt job, Airflow job | Jobs of tasks inside Databricks | Python DAGs of tasks, with Assets for data-aware scheduling | Software-defined assets with built-in lineage |
| **Best at** | Moving data from many sources, including on-premises through a self-hosted IR | The same, inside Fabric capacity and OneLake | Orchestrating notebooks, pipelines, SQL and dbt on Databricks, with table-update and file-arrival triggers | Cross-system workflows in code, with a huge provider ecosystem | Asset-centric platforms where "is this table fresh?" is the main question |
| **Weak at** | Complex logic in expressions; code review of JSON | New-instance networking options still maturing; SSIS | Orchestrating things outside Databricks | You run it, or pay a managed service; Python skills needed | Smaller ecosystem; a different mental model to learn |
| **2026 status** | Supported; Fabric recommended for new work | Strategic for Microsoft; dbt job GA September 2026 | Renamed from Workflows; up to 1,000 tasks per job | 3.4.0 current; Airflow 2 end of life since 2026-04-22 | 1.13.x current |
| **Choose it when** | You already run it, or need SSIS or a self-hosted IR today | New Microsoft-centric work on Fabric | Most of the work is already on Databricks | Many systems, a code-first team, and someone to own the platform | Greenfield teams who think in tables, not tasks |

How they sit relative to each other (positions are a judgement, not a measurement):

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

> **Interview tip:** "Which orchestrator is best?" has no answer. "Which one for *this* team and *these* systems?" does. Name the systems it must reach, the team's skills, and who gets paged at 2 a.m. Then pick, and mention that Airflow 2 is past end of life.

## The four Spark killers

Almost every slow Spark job at OmniRetail came down to one of four things. Learn their fingerprints in the Spark UI.

| Killer | Fingerprint in the Spark UI | Root cause | Fixes, in the order to try them |
|---|---|---|---|
| **Skew** | One task in a stage runs far longer than the median, with far more shuffle-read bytes; often ends in OutOfMemory | One join or group-by key has most of the rows: the online channel `ONL-001` (about 38% of order lines), one mega-store, or `NULL` keys | Check AQE skew-join handling is on and the hot partition crosses its thresholds; broadcast the small side; filter or separate `NULL` keys; salt the hot key; process the hot key in its own branch |
| **Spill** | "Spill (memory)" and "Spill (disk)" columns non-zero on a stage; long GC times | A task's data doesn't fit in its share of executor memory | More, smaller shuffle partitions (AQE advisory size); prune columns and filter rows before the shuffle; a memory-heavier node type; fix skew first, because skew causes most spill |
| **OOM** | `OutOfMemoryError`, `ExecutorLostFailure`, container killed; or the driver dies | Executor: skew or rows that can't be split, such as a huge `collect_list` per key. Driver: `collect()`, `toPandas()`, an oversize broadcast, planning over millions of files | Find out who ran out of memory first; remove the cause (fix skew, write to tables instead of the driver, cap broadcasts); then size executors and driver for the real need |
| **Small files** | Thousands of tasks for little data; long listing time before the first task; tiny average file size in `DESCRIBE DETAIL` | Over-partitioned writes, frequent small appends, streaming with short triggers | Optimized writes and auto compaction; liquid clustering instead of partitioning; scheduled `OPTIMIZE` where predictive optimization doesn't run |

AQE settings worth knowing (Apache Spark 4.3 docs; AQE has been on by default since Spark 3.2):

| Setting | Default | What it does |
|---|---|---|
| `spark.sql.adaptive.enabled` | `true` | Turns on runtime re-planning |
| `spark.sql.adaptive.advisoryPartitionSizeInBytes` | 64 MB | Target size when coalescing or splitting shuffle partitions |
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
  other["Look elsewhere<br/>exploding joins, Python UDFs,<br/>source throttling"]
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

> **Aha!** Skew and spill usually arrive together. The skewed task gets far more data than the others, so it's the one that spills and the one that runs out of memory. Adding memory to every executor treats the symptom on 100 tasks to help one. Fix the distribution instead. [Chapter 4](#de-spark-internals) walks through OmniRetail's 45-minute task end to end.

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

Salting multiplies the other side by the salt count, so use it only when that side is modest, and only on the hot keys if you can identify them. For an aggregation rather than a join, salt, aggregate partially, then aggregate again without the salt.

## Delta commands

The commands OmniRetail runs, what they do and when not to run them. Syntax is Databricks SQL on Unity Catalog managed tables; open-source Delta supports most of it, with the differences noted.

| Command | What it does | Use it when | Don't |
|---|---|---|---|
| `CREATE TABLE ... CLUSTER BY (order_date, store_id)` | Liquid clustering on up to four keys | Every new table that's filtered or joined on known columns | Combine it with `PARTITIONED BY` or `ZORDER`; you can't |
| `ALTER TABLE ... CLUSTER BY AUTO` | Predictive optimization picks and changes the keys from query history | UC managed tables on DBR 15.4 or later where access patterns shift | Expect it on external tables |
| `ALTER TABLE ... CLUSTER BY (new_keys)` | Changes keys without rewriting existing data | Query patterns changed | Expect existing files to be reclustered before `OPTIMIZE` runs |
| `OPTIMIZE t` | Compacts small files; for clustered tables, clusters incrementally | Tables without predictive optimization, after big loads | Run it every few minutes on a streaming table |
| `OPTIMIZE t FULL` | Forces a full recluster | After changing clustering keys (DBR 16.0 or later) | Schedule it nightly on large tables |
| `OPTIMIZE t ZORDER BY (col)` | Legacy multi-column layout | Older tables you haven't migrated yet | Use it on new tables: liquid clustering replaces it |
| `VACUUM t` | Deletes unreferenced data files older than the retention period (default 7 days) | Regularly, if predictive optimization isn't doing it | Lower retention below what time travel and readers need |
| `DESCRIBE HISTORY t` | Lists versions, operations, users and metrics | Every incident review | Rely on it for versions older than log retention (default 30 days) |
| `SELECT ... VERSION AS OF 412` | Time travel to a version | Debugging, reproducing a report, auditing | Promise it for longer than both retention settings allow |
| `RESTORE TABLE t TO VERSION AS OF 412` | Rolls the table back with a new commit | A bad load reached silver or gold | Expect it to work if VACUUM has removed the files |
| `REORG TABLE t APPLY (PURGE)` | Rewrites files to physically remove rows soft-deleted by deletion vectors | Privacy deletions that must be physically gone, followed by VACUUM | Forget the VACUUM afterwards |
| `ALTER TABLE ... SET TBLPROPERTIES ('delta.enableChangeDataFeed' = 'true')` | Records row-level changes for downstream readers | Silver tables that feed incremental gold, materialized lake views or the vector pipeline | Treat it as an audit log; it follows retention too |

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

Longer retention costs storage and still isn't an archive. A deep clone keeps its own files and history and depends on no retention clock ([Chapter 5](#de-delta-streaming)).

### Retention, time travel and VACUUM

Time travel needs two things: the **log entry** for the version, and the **data files** it points to. They have separate retention settings, and VACUUM deletes the files. The effective time-travel window is the shorter of the two.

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

> **Watch out!** VACUUM below 7 days trips a safety check that you must switch off with `spark.databricks.delta.retentionDurationCheck.enabled = false`. If someone on your team has done that, find out why. A short retention can break long-running readers and streaming queries, not just time travel.

> **War story:** In month 4, a well-meaning clean-up script ran `VACUUM … RETAIN 24 HOURS` with the safety check switched off, to cut storage. Later the external auditor asked to see the orders table as it was at quarter close, 24 days earlier. `DESCRIBE HISTORY` still listed the version. The files it pointed to were gone. [Chapter 5](#de-delta-streaming) covers what OmniRetail changed: retention by table class, predictive optimization instead of ad hoc scripts, and a quarter-close `DEEP CLONE`.

## Streaming semantics

Delivery guarantees are per hop, not per pipeline. A pipeline is only as strong as its weakest hop, unless you make the weak hop idempotent.

| Hop | Guarantee | What you do about it |
|---|---|---|
| Azure Event Hubs, including the Kafka endpoint | At-least-once | Idempotent producers help; consumers must tolerate duplicates |
| Fabric Eventstreams | At-least-once | Deduplicate downstream on an event id |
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
| `realTime="5 minutes"` | Real-time mode: continuous processing, latency in milliseconds; the value is the checkpoint interval | GA on Databricks since 2026-03-19 (DBR 16.4 or later); Kafka, Event Hubs through the Kafka connector and Kinesis; Delta isn't a source or sink; output mode must be update; not on serverless |
| Continuous trigger | Experimental in open-source Spark | Not supported on Databricks; use real-time mode |
| Output modes | Append, update, complete | Append with aggregations needs a watermark |
| `withWatermark("event_time", "30 minutes")` | Events up to 30 minutes late are counted; state older than that is dropped | Later events may or may not be dropped; it's not a guarantee either way |
| `dropDuplicatesWithinWatermark` | Deduplicates by key within the watermark | DBR 13.3 LTS or later |

How a micro-batch commits, and why a crash doesn't duplicate data in Delta:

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

> 🔗 **Deep dive:** Why exactly-once is a property of the whole path, not the broker, is in [Messaging Ch 2 · Exactly-once: the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version). A first streaming job with a watermark is in [System Design Ch 10](#sd-data-pipelines/h-databricks-structured-streaming-with-a-watermark).

## Platform chooser: Databricks vs Snowflake vs Fabric

All three can run OmniRetail's warehouse. They differ in where the data lives, how compute is bought and who the platform is built for. Snowflake details below are general and hedged: check the current Snowflake docs.

| Question | Azure Databricks | Snowflake on Azure | Microsoft Fabric |
|---|---|---|---|
| **Where the data lives** | Delta or Iceberg files in your ADLS account, governed by Unity Catalog | Snowflake-managed storage in micro-partitions; Iceberg tables GA since 2024, including Snowflake-managed storage for Iceberg since 2026 | Delta in OneLake, one per tenant; shortcuts and mirroring bring other data in without copying |
| **How compute is bought** | Clusters, serverless compute and SQL warehouses, billed per use; Photon always on in SQL warehouses | Virtual warehouses sized and suspended independently (check auto-suspend and sizing in the current docs) | Capacity: F2 to F8192 SKUs in capacity units, with bursting, smoothing and throttling; on-demand billing in preview |
| **SQL serving** | Databricks SQL warehouses | Virtual warehouses | Warehouse (full T-SQL, multi-table transactions) and the read-only SQL analytics endpoint of a Lakehouse |
| **Spark and Python** | Native and strongest: DBR on Spark 4.x, Lakeflow pipelines, notebooks | Snowpark and other options; not Spark-native | Fabric Spark: Runtime 2.0 on Spark 4.1 and Delta 4.2, V-Order by default |
| **Streaming** | Structured Streaming, real-time mode, Lakeflow pipelines | Snowpipe Streaming (high-performance architecture GA on Azure since 2025-11-05), Dynamic Tables | Eventstreams and Eventhouse (Real-Time Intelligence) |
| **Governance** | Unity Catalog: ABAC GA, lineage to column level, OpenSharing | Horizon Catalog; Open Catalog is closed to first-time customers | OneLake catalog and OneLake security; Purview keeps security and compliance |
| **Best for** | Engineering-heavy teams, large Spark workloads, ML and AI on the same data | SQL-first teams who want a managed warehouse with little tuning | Microsoft-centric organisations consolidating BI, data and real-time on one capacity |
| **Watch out for** | All-purpose clusters running jobs; cluster sprawl | Warehouses left running; credits used by forgotten schedules | One capacity shared by everyone: a heavy job can throttle the CEO's dashboard |

```mermaid
flowchart TD
  q1{"Is most of the work<br/>Spark, Python or ML?"}
  q2{"Is the organisation<br/>standardising on<br/>Power BI and Microsoft 365?"}
  q3{"Does the team want<br/>SQL only, with<br/>minimal tuning?"}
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

> **Interview tip:** The strongest answer is rarely "one platform". Say where the data lives (open formats in storage you own), what each engine is best at, and how you stop the choice becoming a lock-in: Delta or Iceberg, a catalogue that external engines can read, and no business logic hidden in one vendor's proprietary features. [Chapter 6](#de-warehouse-showdown) is OmniRetail's decision, with Swati's numbers.

## Vector sync patterns

Abhay's chatbot answered from `products-v1` in Azure AI Search; since month 6 it answers from `products-v2`. The index is a downstream table like any other, and it needs the same discipline: incremental loads, deletes and versioning.

| Pattern | How it works | Good for | Breaks when |
|---|---|---|---|
| **Nightly full re-embed** | Re-embed every product, rebuild the index | Prototypes and tiny catalogues | Cost grows with the catalogue; 429 throttling; prices stale for up to a day; deleted products linger until the rebuild |
| **Incremental by watermark** | Re-embed rows changed since the last run | Append-mostly content | Deletes are invisible, exactly as in ingestion |
| **CDC with a content hash** | Read changes from silver (Change Data Feed); hash the text you embed; re-embed only when the hash changes; push metadata-only changes without embedding; send deletes as delete actions | Production catalogues with frequent price and stock changes | You embed fields that change often, such as price, so every change forces a re-embed |
| **Pull indexer with integrated vectorization** | Azure AI Search indexer reads the source and calls an embedding skill | Simpler setups with supported sources | You need custom change logic or complex deletes; check the current change- and deletion-detection options |
| **Blue-green index versions** | Build `products-v2` alongside `products-v1`, validate, switch the app, retire v1 | Changing the embedding model, dimensions, chunking or analysers | You try to upgrade in place: there's no upgrade path between embedding models, so every vector must be regenerated |

The rule that fixed the stale prices: **price isn't meaning.** Don't put fast-changing facts such as price and stock into the text you embed. Store them as filterable, retrievable fields and update them with a merge. A price change then costs one small index update, not an embedding call.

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

> 🔗 **Deep dive:** How to chunk and embed well, and which index and search settings to choose, is the RAG track's job: see its [chunking](#rag-chunking), [embeddings and indexes](#rag-embeddings-indexes) and [memory and security](#rag-memory-security) chapters, and [Azure AI Playbook Ch 3 · Step 13: freshness and operations](#azure-rag-search/h-step-13-freshness-and-operations). [Chapter 7](#de-vector-pipelines) owns the pipeline.

## Data contract fields (ODCS)

A data contract is a versioned agreement between the team that produces a dataset and the teams that use it. OmniRetail writes contracts in the **Open Data Contract Standard (ODCS)** from the Bitol project, a Linux Foundation AI and Data project. v3.2.0 is current. Field names below are shape only: check the ODCS v3.2.0 schema before you validate against it.

| Section | Key fields | What OmniRetail puts there |
|---|---|---|
| **Fundamentals** | `apiVersion`, `kind`, `id`, `name`, `version`, `status` | `DataContract`, a stable id, semantic version, `active` |
| **Ownership** | `domain`, `dataProduct`, `team`, `roles` | Sales domain, the `fact_sales` product, Shubhangi's team as owner |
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

> 🔗 **Deep dive:** Why contracts exist, and the organisational side of agreeing one, is in [EA Ch 8 · Data contracts: an API for data](#ea-data-ai/h-data-contracts-an-api-for-data). [Chapter 8](#de-quality-governance) enforces them in the pipeline.

## Quality check types

| Check | Question it answers | Example at OmniRetail | Where it runs |
|---|---|---|---|
| **Schema** | Did the shape change? | A new column in the middle of the orders export | Bronze landing; contract validation in CI |
| **Freshness** | Is it recent enough? | Orders for yesterday complete by 05:30 | Before gold publish; anomaly detection on tables |
| **Volume** | Is the row count plausible? | Yesterday's orders within an expected band for the weekday | Bronze and silver |
| **Completeness** | Are required values present? | `store_id` never null | Silver |
| **Uniqueness** | Is the key unique? | One row per `order_line_id` | Silver and gold |
| **Validity and range** | Are values plausible? | `unit_price` between 0 and 10,000 dollars | Silver |
| **Referential** | Do keys match a dimension? | Every `product_sk` exists in `dim_product` | Gold |
| **Distribution** | Did the values shift? | Mean price jumped 100 times overnight: dollars became cents | Silver, with anomaly detection |
| **Reconciliation** | Does it agree with the source? | Daily revenue in gold within 0.1% of the source system's own total | Gold, before publish |
| **Business rule** | Do the numbers add up? | `net_amount + tax_amount = gross_amount` | Gold |

What happens on failure matters as much as the check. **Warn** while you calibrate a new check, **drop or quarantine** row-level problems in silver, and **fail** the update on contract breaks and reconciliation failures in gold.

Where each tool expresses them:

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

> **War story:** In month 7 the e-commerce team changed the price field from dollars to cents, in good faith. Every row was valid: a positive number, not null, the right type. Only a distribution check would have noticed that the average price had jumped a hundredfold. OmniRetail didn't have one yet. [Chapter 8](#de-quality-governance) shows the contract change that would have caught it at the source team's pull request.

## FinOps levers

The levers that moved OmniRetail's **$60K/month** bill, roughly in order of effort. Savings depend entirely on your workload, so this table doesn't promise percentages.

| Lever | What to do | Platform notes |
|---|---|---|
| **Stop idle compute** | Auto-stop clusters and SQL warehouses; auto-suspend Snowflake warehouses; pause dev Fabric capacities | The Snowflake X-Large warehouse left running for two months with auto-suspend off is the classic finding |
| **Job compute for jobs** | Run scheduled work on job compute or serverless, never on all-purpose clusters | All-purpose compute is for humans exploring, not for pipelines |
| **Right-size** | Start small, scale on evidence from query history | Bigger isn't always faster when the bottleneck is skew |
| **Prune** | Liquid clustering, statistics, filters on clustered columns | Full scans because pruning fails are a layout problem, not a size problem |
| **Fix file sizes** | Optimized writes, auto compaction, predictive optimization | 2.1 million small files in `bronze.orders_raw` cost compute on every read |
| **Process incrementally** | Change Data Feed, incremental materialised views, MLV incremental refresh | Rebuilding all history nightly is the most common waste |
| **Time out runaway queries** | Statement timeouts on warehouses; budgets per job | Databricks warehouse-level statement timeouts are GA |
| **Isolate workloads** | Separate warehouses or capacities for BI, engineering and ad hoc | On Fabric, one capacity's smoothing and throttling are shared by every workspace on it |
| **Commit when stable** | Reservations or commitments once the baseline is known | Commit after the clean-up, not before |
| **Make cost visible** | Tags on every job and warehouse; cost per data product from billing system tables | Showback first, chargeback when the numbers are trusted |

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

> 🔗 **Deep dive:** The FinOps practice itself, including unit economics and showback vs chargeback, is in [EA Ch 6 · Showback vs chargeback](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars). Azure budgets, anomaly alerts and tag policy are in [Azure Infrastructure Ch 8 · Budgets, anomaly alerts and tagging](#az-cost/h-budgets-anomaly-alerts-and-tagging-making-cost-visible).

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

1. If a load isn't safe to run twice, it isn't finished.
2. Advance a watermark only after the data it describes has committed.
3. Land raw first. Bronze is your undo button.
4. Silver merges on business keys and quarantines bad rows; it never drops them silently.
5. Gold is a promise: an owner, a contract, quality gates and a written definition.
6. Declare the grain of every fact table before you write a line of SQL.
7. Surrogate keys from hashes of business keys, not identity columns, if you ever rebuild.
8. Read columns by name, never by position.

**Ingestion**

9. Never `SELECT *` from production for analytics.
10. A watermark can't see a delete. If deletes matter, use Change Tracking or CDC.
11. Prefer `rowversion` to an application-maintained timestamp.
12. Every PostgreSQL replication slot needs a consumer and an alert on retained WAL.
13. Set CDC retention longer than your worst plausible outage.

**Orchestration**

14. One parameterised pipeline and a control table beat 500 copies.
15. Every pipeline has a timeout, a retry policy and an alert a human will see.
16. Backfills run throttled and on purpose, never because a trigger's start date was in the past.
17. Don't start anything new on Airflow 2 or on ADF Managed Airflow.
18. Orchestrate in the platform where most of the work runs, unless you genuinely span many systems.

**Spark and Delta**

19. One task much slower than the rest is skew until proven otherwise.
20. Fix the distribution before you add memory.
21. Broadcast small dimensions; salt only when you can't.
22. New Delta tables use liquid clustering. Partitioning and ZORDER are legacy on Databricks.
23. Don't partition tables under 1 TB.
24. Run `VACUUM DRY RUN` before the first real VACUUM, and never lower retention without asking who needs time travel.

**Streaming**

25. Exactly-once is a property of a path, not a product. Check every hop.
26. One checkpoint per query, never shared, never deleted casually.
27. Write it as a stream, schedule it with `availableNow`, and pay for always-on only when the latency is worth it.
28. A watermark says how late is too late. Pick it from data, not from hope.

**Platforms, AI and trust**

29. Keep data in open formats in storage you own, whatever engine reads it.
30. Price isn't meaning: don't embed fields that change daily.
31. Deletes must reach the vector index, or the chatbot will recommend products you no longer sell.
32. A new embedding model means a new index version. There's no in-place upgrade.
33. The most valuable quality check is often a distribution check, because a contract break can produce perfectly valid-looking rows.
34. Every job and warehouse carries an owner tag, or it gets turned off.
35. All-purpose clusters are for people. Jobs run on job compute or serverless.

## Sources

- Microsoft Learn: Azure Data Factory introduction, activities, triggers, integration runtimes and Mapping Data Flow compute retirement (learn.microsoft.com/azure/data-factory).
- Microsoft Learn: Fabric Data Factory compared with Azure Data Factory, Copy job, Apache Airflow job and dbt job (learn.microsoft.com/fabric/data-factory).
- Microsoft Learn: Fabric mirroring, OneLake shortcuts, Lakehouse vs Warehouse decision guide, Spark runtimes, materialized lake views, capacity throttling and licences (learn.microsoft.com/fabric).
- Microsoft Learn: Azure Databricks liquid clustering, predictive optimization, VACUUM, deletion vectors, file sizing, Lakeflow pipelines and expectations, Lakeflow Jobs, Unity Catalog lineage and ABAC, OpenSharing and release notes (learn.microsoft.com/azure/databricks).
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
