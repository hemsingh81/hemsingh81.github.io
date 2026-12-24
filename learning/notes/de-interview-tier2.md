---
title: Interview bank · Tier 2, metadata-driven ADF, Spark skew, liquid clustering and warehouses
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: Twenty-two practical data engineering questions. They cover metadata-driven ADF and tumbling window backfills, Spark shuffle, skew and salting, AQE, spill, OOM, small files, broadcast joins, Catalyst, the Delta log, liquid clustering, VACUUM, streaming watermarks, Auto Loader, Lakeflow pipelines, Unity Catalog, Snowflake micro-partitions, Snowpipe, warehouse sizing, Fabric capacity and dbt incremental models. Each has an OmniRetail answer, PySpark code and follow-up questions.
---

"The job was slow, and then we bought a bigger cluster." The candidate stops there, and the interviewer waits for the rest of the story. What did you see, and what changed? After this page, you can tell such a story to its end for 22 questions: the evidence, the cause, the fix and what it costs.

## Learning objectives

After reading this page, you'll be able to:

- Design a metadata-driven pipeline and run large backfills safely.
- Diagnose skew, spill, memory errors and small files in Spark.
- Explain the Delta log, clustering, VACUUM and streaming watermarks.
- Describe what Unity Catalog, Lakeflow pipelines and Auto Loader give you.
- Control warehouse and capacity costs.

## In short

This is part 2 of the Data Engineering and Data Platforms interview bank: **Q17–Q38**. Tier 1 asked "do you know how a pipeline loads data correctly?" Tier 2 asks a harder question: **can you run a data platform at large scale, and fix it when it is slow, costly or wrong?** Some senior engineers have read a Spark UI at 3 a.m. Others have only read about Spark. These questions show the difference.

The questions cover:

- orchestration at scale: metadata-driven ADF with one control table, not 500 pipelines, and tumbling window backfills that do not overload the source;
- Spark speed: shuffle, **skew and salting**, AQE, spill, OOM (out of memory), small files, broadcast joins and Catalyst;
- Delta Lake and streaming: the transaction log and concurrency, **liquid clustering vs ZORDER**, VACUUM and time travel, streaming watermarks, Auto Loader, and Lakeflow pipelines with expectations;
- governance: Unity Catalog, ABAC and lineage now that Purview data governance is retiring;
- warehouses and transformation: Snowflake micro-partitions and Snowpipe, warehouse size, Fabric capacity, and dbt incremental models.

> **Aha!** In Tier 2, every good answer names **evidence** and **a lever** (the thing you change). Evidence is what you saw: the Spark UI task summary, the query profile, the capacity numbers, `DESCRIBE HISTORY`. The lever is the exact setting or rewrite that changes it. "Spark is slow, so we added nodes" scores little. Here is an answer that scores well. "The stage's largest task read 243 GB of shuffle while the middle task read 3.9 GB. So it was skew on one key, and we salted that key."

## How to use this tier

### How answers are scored

Say what you saw before you say what you did. For example, "the warehouse was too small" is a guess. "The profile showed spill to remote storage" is evidence.

| What they score | What it sounds like when you get it right |
|---|---|
| **Evidence first** | You say which screen, metric or system table you would read before you change anything. |
| **Mechanism** | You can explain what Spark, Delta or the warehouse does inside: shuffle files, log commits, micro-partition pruning, capacity smoothing. |
| **Two fixes, ranked** | You give a quick fix and a lasting fix, and say which you would do first. |
| **Currency** | You know what changed: Spark 4.3, liquid clustering replacing ZORDER, Lakeflow pipelines, Airflow 2 end of life, Purview governance retiring. |
| **Cost awareness** | You can say what each fix costs in compute, storage or engineering time. |

### The answer framework

The same five steps as [Tier 1](#de-interview-tier1), with evidence and a lever at every step:

```mermaid
flowchart TB
  S["1 · Symptom<br/>What the user or the alert actually saw"]
  E["2 · Evidence<br/>Spark UI, query profile, history, metrics"]
  R["3 · Root cause<br/>The mechanism that produced the symptom"]
  F["4 · Two fixes<br/>Quick mitigation, then the structural fix"]
  G["5 · Guardrail<br/>The setting, test or alert that stops a repeat"]
  S --> E --> R --> F --> G
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#de-interview-tier1) | Q1–Q16 | ELT, medallion, idempotency, MERGE, SCD, star schemas, watermarks, CDC basics, ADF basics, Parquet vs Delta, partitioning, data quality |
| **Tier 2 (this page)** | Q17–Q38 | Metadata-driven ADF, Spark skew and tuning, Delta internals, streaming, Unity Catalog, Snowflake, Fabric capacity, dbt |
| [Tier 3](#de-interview-tier3) | Q39–Q56 | CDC at scale, platform trade-offs, vector sync and data FinOps |

```mermaid
quadrantChart
  title Where OmniRetail's Tier 2 problems sat in months 2 to 5
  x-axis Rare in practice --> Common in practice
  y-axis Low impact --> High impact
  quadrant-1 Fix first
  quadrant-2 Design out
  quadrant-3 Monitor
  quadrant-4 Hygiene
  Skew on one store: [0.70, 0.90]
  XL warehouse left running: [0.75, 0.85]
  500 hard-coded pipelines: [0.80, 0.60]
  Backfill storm: [0.35, 0.80]
  VACUUM broke an audit: [0.25, 0.75]
  Two million small files: [0.85, 0.55]
  Late streaming events: [0.60, 0.50]
  Unclear table owners: [0.65, 0.45]
```

Keep the [cheat sheet](#de-cheatsheet) open, especially the four Spark killers and the Delta commands. For the story behind every answer, start with [the OmniRetail Data story](#de-story).

> **Try this yourself:** for each question, answer the interviewer's follow-ups first, before you read the full answer. If you can answer them, you know the topic. If you cannot, the full answer shows you what you were missing.

---

## Orchestration at scale

### Q17. OmniRetail has 500 hard-coded ADF pipelines, one per source table. How would you redesign this as a metadata-driven framework?

> **The idea:** When many pipelines differ only in names, put the names in a table. One pipeline reads the table and does the work for each row.

**Short answer:** Replace 500 copies of the same logic with **one pipeline with parameters, driven by a control table**. `etl.ingestion_control` has one row per source table. It holds the source name and object, and the load pattern (`full`, `watermark`, `change_tracking`, `cdc` or `logical_replication`). It holds key and watermark columns, target table and integration runtime. It also holds batch group, priority, owner and an `enabled` flag. A main pipeline then:

1. **looks up** the rows,
2. uses a **ForEach** to run them in parallel, with a limit,
3. uses a **Switch** on the load pattern to call a general **child pipeline**,
4. writes a **run log** for every run.

Adding a table becomes a reviewed `INSERT`, not a new pipeline. The same pattern works in Fabric Data Factory.

**Full answer:**

**OmniRetail's month-2 crisis:** over the years, every new source table got its own ADF pipeline, copied from the last one and changed by hand. By month 2 there were 500. A change to the bronze folder layout meant editing 500 pipelines.

A security review found 37 different ways of connecting to the same Azure SQL database. Nobody could answer "which tables load every hour?" without opening every pipeline. The authors did nothing wrong. There had simply never been a framework to follow.

The comparison: instead of writing 500 letters by hand, you write one letter template and a list of addresses. Change the letter and all 500 change. Adding a new person is one new row on the list.

```mermaid
flowchart TB
  TR["Schedule or tumbling window trigger<br/>per batch group"] --> P["pl_ingest_master<br/>parameter: batch_group"]
  P --> LK["Lookup<br/>enabled rows from etl.ingestion_control"]
  LK --> FE["ForEach<br/>parallel, batch count limited"]
  FE --> SW{"Switch on load_pattern"}
  SW -->|"full or watermark"| F1["pl_ingest_table<br/>copy table or window,<br/>update etl.watermarks"]
  SW -->|"change_tracking"| F2["pl_ingest_table_ct<br/>Change Tracking versions"]
  SW -->|"cdc"| F3["pl_ingest_table_cdc<br/>CDC changes by LSN range"]
  F1 --> LOG["Write etl.run_log"]
  F2 --> LOG
  F3 --> LOG
  LOG --> DBX["Azure Databricks job<br/>bronze to silver"]
  LOG -.->|"failed rows"| AL["pl_alert<br/>message to the owner"]
```

The `logical_replication` rows (the PostgreSQL loyalty tables) are listed in the control table. But Debezium streams them into Event Hubs; ADF does not copy them.

The control table is in Azure SQL (shortened; [Chapter 3](#de-adf-orchestration) has the full definition with its check rules):

```sql
CREATE TABLE etl.ingestion_control (
  source_table_id     int IDENTITY PRIMARY KEY,
  source_name         varchar(200)  NOT NULL UNIQUE,   -- 'orders.dbo.OrderLines'
  source_system       varchar(50)   NOT NULL,          -- 'orders', 'inventory', 'erp', 'loyalty'
  source_object       varchar(257)  NOT NULL,          -- 'dbo.OrderLines'
  column_list         nvarchar(max) NOT NULL,          -- explicit columns, never '*'
  load_pattern        varchar(30)   NOT NULL CHECK (load_pattern IN
                        ('full', 'watermark', 'change_tracking', 'cdc', 'logical_replication')),
  key_columns         varchar(500)  NULL,              -- business key for the silver MERGE
  watermark_column    varchar(128)  NULL,
  partition_column    varchar(128)  NULL,              -- for parallel source reads
  target_table        varchar(300)  NOT NULL,          -- 'omni.bronze.orders_order_lines'
  integration_runtime varchar(64)   NOT NULL,          -- 'ir-managed-vnet' or 'shir-dc-columbus'
  batch_group         varchar(30)   NOT NULL,          -- 'hourly-core', 'nightly-erp', 'nightly-loyalty'
  priority            int           NOT NULL DEFAULT 100,
  enabled             bit           NOT NULL DEFAULT 1,
  sla_minutes         int           NULL,
  owner               varchar(320)  NOT NULL,
  contract_version    varchar(20)   NULL);
```

**Protecting the sources.** A ForEach with a batch count of 20 could send 20 copy jobs to Suresh's Azure SQL database at once. So the main pipeline runs one `batch_group` at a time and orders rows by priority.

On ADF, the simplest way to enforce this is one trigger and ForEach per batch group, each with a batch count agreed with the DBA. Linked services take the source system as a **parameter** and sign in with the factory's managed identity. So 37 ways of connecting become one per system.

> 🔗 **Deep dive:** [Chapter 3 · Azure Data Factory deep dive and choosing an orchestrator](#de-adf-orchestration) builds the full framework, its CI/CD and its Fabric version.

**What great candidates add:**
- The control table is **settings stored as data**, so treat it like code. Changes go through a pull request that adds or changes rows with a migration script, with a reviewer. No quick edits in production.
- A **run log** (`etl.run_log`: run ID, source name, window, rows read, rows written, status, error) is how you can watch 500 loads. Alert on "no successful run in N hours" for each table, not only on failures.
- Data contracts fit in easily. A `contract_version` column links each source table to its agreed schema, so a schema check can run before the copy.

**Red flags:**
- A metadata framework with no run log, so failures disappear into one general pipeline.
- Putting SQL statements or business logic into the control table as free text.
- `isSequential: false` with no batch count, hitting every source at once.

**Interviewer follow-up:** *Does a metadata-driven framework not just hide the difficulty in a table that nobody sees?*

**Answer:** It can, if built badly. Built well, it moves the difficulty from 500 places to one place you can test. The protections:

- the control table lives in Git as migration scripts,
- the general pipeline has tests against a test source for each load type,
- every run logs which control row it used,
- the framework stays small: five load patterns, not thirty.

When a source truly needs special logic, it gets its own pipeline and an `enabled = 0` row that explains why. That list of exceptions should be short and visible.

**Interviewer follow-up:** *A team asks to add a table. Explain the change step by step.*

**Answer:**

1. They open a pull request with one `INSERT` into `etl.ingestion_control` (owner, load pattern, key and watermark columns, batch group) and, if needed, a data contract file.
2. CI checks the row against rules. Watermark loads need a watermark column. Any load that is not full needs key columns. The target table name must follow the naming standard.
3. CI does a test copy of the first 1,000 rows in the test environment.
4. After approval, the release runs the migration in production.

No ADF JSON changes, no new pipeline, no new linked service.

---

### Q18. A new tumbling window trigger caused a "backfill storm". What happened, and how do you run large backfills safely?

> **The idea:** A tumbling window trigger with an old start time creates a run for every past window. Backfills need their own limits, so they don't crowd out normal loads.

**Short answer:** A tumbling window trigger with a **start time in the past** creates one window for each interval since then. It starts running them when published, up to **`maxConcurrency`** at a time. Six months of hourly windows is about 4,300 runs per trigger.

With high concurrency on many triggers, thousands of copies hit production at once, and normal loads wait behind them. Run backfills **carefully**: a separate pipeline with low concurrency and an end time, **larger windows**, reading **from bronze or a copy, not production**, at quiet times.

And alert on failed and missing runs, so a 2 a.m. failure is never first seen at 7 a.m.

**Full answer:**

**OmniRetail's month-2 incident:** the loyalty team asked to reload six months of points history. A contractor did what the template allowed. Each of the 64 loyalty pipelines had an hourly tumbling window trigger with `maxConcurrency` set to 50 "for speed". The contractor moved each start time back 180 days.

- Each trigger now had about 4,300 hourly windows to run.
- 64 triggers times 50 meant up to **3,200 runs at once**.
- Each one opened a connection to the loyalty database on Azure Database for PostgreSQL flexible server.
- Connections ran out, the CPU was at 100%, and paying with points in shops timed out at 10:35.
- Suresh turned off all 64 triggers at 10:52.

A second failure happened the day before. At 02:14, Windows Update restarted both nodes of `shir-dc-columbus`. Nineteen ERP copies failed. But each pipeline's "log on failure" step succeeded, so ADF showed the runs as Succeeded. No alert fired, and Anita's 7:00 AM dashboard loaded with day-old numbers.

The system allowed all this. A past start time is a normal feature, the template set `maxConcurrency` to 50, nobody reviewed trigger changes, and the error step turned failures into successes. So the fix was to the system, not the contractor.

```mermaid
gantt
  title Month 2, the morning of the backfill storm
  dateFormat HH:mm
  axisFormat %H:%M
  section Backfill
  64 triggers restarted 180 days back :crit, b1, 10:05, 15m
  Up to 3200 concurrent runs on PostgreSQL :crit, b2, 10:20, 32m
  section Impact
  Connections exhausted, CPU pinned :crit, n1, 10:20, 15m
  In-store loyalty redemption times out :crit, n2, 10:35, 17m
  section People
  Suresh disables all 64 triggers :milestone, m1, 10:52, 0m
```

**The safe backfill design:**

| Decision | Bad version | Safe version |
|---|---|---|
| Where to read | Production Azure SQL or PostgreSQL | bronze history, a readable secondary, or a one-off export |
| Window size | Hourly, like the live load | Daily or weekly for history, hourly only for recent days |
| Concurrency | High, "to be fast" | 2 to 4, agreed with the DBA, outside trading hours |
| Order | Any | Self-dependency if later windows depend on earlier ones (SCD, running totals) |
| Separation | Same trigger as the live load | A separate backfill pipeline and trigger, so live loads keep priority |
| Visibility | Find out in the morning | A backlog count and an alert on failed or missing windows |

> 🔗 **Deep dive:** [Chapter 3](#de-adf-orchestration) covers triggers, backfills and monitoring. It compares ADF with Airflow 3, whose backfills now run inside the scheduler and can be started and watched from the UI or API.

**What great candidates add:**
- A backfill is a **separate workload** with its own capacity limit. On Databricks, backfills run on job compute or serverless with their own budget policy, so they never compete with the live clusters.
- Prefer to rebuild **later layers from bronze**. If bronze already has the history, rebuilding silver and gold is a lakehouse job, and production is not touched.


**Red flags:**
- "We set `maxConcurrency` to the maximum to finish faster."
- Monitoring that depends on someone reading email.

**Interviewer follow-up:** *Half the backfill windows failed overnight. How do you re-run only those?*

**Answer:** Tumbling window runs are tracked per window. So in the monitoring view (or through the REST API or PowerShell) you can re-run only the failed windows. Each run gets its own window parameters and the load replaces that day's slice, so re-running is safe.

If many failed for one reason, I fix that first, then re-run in small groups at the same low concurrency. I would not delete and create the trigger again, because that loses the record of which windows succeeded.

**Interviewer follow-up:** *Suresh says, "No backfills on my database, ever." Can you still backfill a year of orders?*

**Answer:** Yes. The options, easiest for him first:

- If bronze already has the raw history, rebuild silver and gold only in the lake.
- If not, use a one-time copy and backfill from it. Take it from a readable secondary, or restore the database to a point in time on a separate server.
- For the on-premises ERP, restore a database backup to a staging server for the same purpose.

The rule: history comes from a copy, live changes come from CDC, and production only serves the CDC reader.

---
## Spark performance: the four killers and their friends

### Q19. What is a shuffle in Spark, and why is it usually the most expensive part of a job?

> **The idea:** A shuffle moves rows between machines so matching keys end up together. That movement uses disk and network, which is slow.

**Short answer:** A **shuffle** moves rows around the cluster so that all rows with the same key are in the same partition. Joins (except broadcast joins), `groupBy`, `distinct`, windows and `repartition` need one. First, tasks sort rows by a hash of the key and **write shuffle files to local disk**.

Then the next tasks **fetch their share over the network** from every first task. This costs converting data, disk, network and a **stage boundary**. It is where skew, spill and many OOMs start. In a plan, a shuffle is an **Exchange** step.

**Full answer:**

The comparison: a post office sorting room. Every collection van (a first-stage task) puts its letters into boxes by postcode (hashing by key). Then each delivery round (a second-stage task) collects its postcode's letters from all the boxes. If one postcode gets half the country's mail, one delivery round takes all night. That is skew.

```mermaid
flowchart LR
  subgraph S1 ["Stage 1: map side"]
    T1["Task 1<br/>reads files, hashes by store_id"]
    T2["Task 2<br/>reads files, hashes by store_id"]
    T3["Task 3<br/>reads files, hashes by store_id"]
  end
  subgraph SH ["Shuffle files on local disk"]
    F["one block per downstream partition<br/>from every map task"]
  end
  subgraph S2 ["Stage 2: reduce side"]
    R1["Task A<br/>fetches partition 0 from all"]
    R2["Task B<br/>fetches partition 1 from all"]
  end
  T1 --> F
  T2 --> F
  T3 --> F
  F --> R1
  F --> R2
```

**Narrow vs wide:** `filter`, `select` and `withColumn` are narrow. Each output partition depends on one input partition, so they run together in one stage with no data movement. Wide operations need a shuffle.

How to see and count shuffles:

```python
from pyspark.sql import functions as F

daily = (spark.table("omni.silver.orders")
         .groupBy("store_id", "order_date")
         .agg(F.sum("net_amount").alias("net_sales")))

daily.explain(mode="formatted")
# Look for "Exchange hashpartitioning(store_id, order_date, ...)" in the physical plan.
# In the Spark UI, the SQL / DataFrame tab shows each Exchange with
# "shuffle bytes written" and the stage page shows "Shuffle Read Size / Records" per task.
```

`spark.sql.shuffle.partitions` sets the number of partitions after a shuffle (200 by default in open-source Spark). AQE (Adaptive Query Execution: Spark changes the plan while running) then **joins** small ones towards `spark.sql.adaptive.advisoryPartitionSizeInBytes` (64 MB by default).

So too many partitions mostly fixes itself. **Too few** does not: 5 TB over 200 partitions is 25 GB per task, which spills to disk or fails. For very large shuffles, start with a higher number and let AQE join them.

> 🔗 **Deep dive:** [Chapter 4 · Azure Databricks and Apache Spark internals](#de-spark-internals) walks the job, stage and task model and the Spark UI screen by screen.

**What great candidates add:**
- Shuffle files are on the workers' local disks. If a worker is lost, its shuffle output is lost, and earlier tasks must run again. So losing a spot machine hurts shuffle-heavy jobs most.
- Photon and Fabric's Native Execution Engine make shuffles cheaper (they process columns in batches). But they do not make **skewed** shuffles fair.


**Red flags:**
- "Spark moves data around automatically, so I don't worry about it."
- Calling `repartition()` before every write "to be safe", adding a shuffle for nothing.
- Never having opened the stage page of the Spark UI.

**Interviewer follow-up:** *Your job has five Exchange nodes. How do you decide which one to attack first?*

**Answer:** By data size and time, not by number. In the SQL tab, each Exchange shows shuffle bytes written. In the stages tab, each stage shows time and how shuffle reading is spread over tasks.

I start with the Exchange with the most bytes, or the stage where the longest task is far above the middle one. Often the biggest gain is removing an Exchange completely: broadcast a small dimension, or total the data before a join.

**Interviewer follow-up:** *Why might lowering `spark.sql.shuffle.partitions` from 2,000 to 200 make a job slower?*

**Answer:** With a big shuffle, 200 partitions means each task handles ten times as much data. If that is more than the memory for the work, tasks spill to disk or fail. And only 200 tasks run at once, even on a cluster with 800 cores.

AQE can join small partitions afterwards, but it cannot split large ones (except for skewed joins). So for large shuffles, choose a high number and let AQE join them.

---

### Q20. One task out of 100 hangs for 45 minutes and dies with OutOfMemory. Diagnose it and fix it in PySpark.

> **The idea:** One key has far more rows than the others, so one task gets most of the work. More machines don't help, because hashing can't split one key.

This is the question as it is asked in interviews for staff-level data engineers, word for word:

> *"Your Databricks job processes 5TB of daily orders from Azure SQL into Delta Lake. Then 99 out of 100 Spark tasks finish in 2 minutes. But 1 single task hangs for 45 minutes and crashes with OutOfMemory. Diagnose the exact root cause and walk through two ways to fix it in PySpark."*

**Short answer:** The exact root cause is **data skew on a shuffle key** (one key has far more rows than others). Hash partitioning sends **every row with the same key to the same partition**. At OmniRetail, one key, **`ONL-001`** (the virtual store that records every **online** order, the "mega-store"), has about 38% of order lines.

One task gets 243 GB of shuffle data while the middle task gets 3.9 GB. It spills to disk for most of the 45 minutes. It dies when something that must stay in memory (a window partition, a distinct-count store, a join buffer for that key) grows bigger than the heap.

More machines do not help, because **hashing cannot split one key**.

Prove it with the Spark UI (largest vs middle shuffle read, spill on one task) and a count per key. Fix it with:

1. **salting** (adding a random part to) the hot key, plus totalling in two stages, and
2. **separating the hot key and broadcasting** its join, so it needs no shuffle.

AQE's skew handling helps joins only, not totals or windows.

**Full answer:**

**OmniRetail's month-3 crisis.** The daily orders job, `daily_orders_enrichment`, read 5 TB of order lines from `omni.bronze.orders_raw` (loaded there from Azure SQL). It added fulfilment and store data, worked out running totals per store for the restocking model, and wrote `omni.silver.order_lines_enriched` and `omni.gold.fact_sales` to Delta.

It worked for two years at one tenth of this size. Meanwhile online orders, all recorded against the one virtual store `ONL-001`, grew to 38% of all order lines.

Then 99 tasks finished in about 2 minutes, but task 87 ran for 45 minutes and failed with `java.lang.OutOfMemoryError`. The retries failed too. After the fourth try, the job failed at 06:20, so the 7:00 AM dashboard showed yesterday's sales.

Nisha first doubled the cluster, as many teams do. If you tell this in an interview, the next questions come quickly:

> **Interviewer:** "Twice the machines. What got faster?"
>
> **Candidate:** "The 99 tasks that were already fast."
>
> **Interviewer:** "And the last one?"
>
> **Candidate:** "It didn't change. All its rows have the same key, so they all go to the same place."

The comparison: a supermarket with 100 tills and a rule that customers queue by the first letter of their surname. 99 tills clear their queues in two minutes. Then a busload arrives, all with the same surname. Opening more tills does not help, because the rule sends them all to the same one.

#### Step 1: diagnose with evidence, not guesses

```mermaid
flowchart TB
  A["Job slow, one task OOM"] --> B["Spark UI, stage page<br/>task summary metrics"]
  B --> C{"Max task shuffle read far above<br/>median, for example 243 GB vs 3.9 GB?"}
  C -->|"yes"| D["Skew on the shuffle key"]
  C -->|"no, all tasks large"| E["Too few partitions or wide rows<br/>raise partitions, see Q22"]
  D --> F["SQL tab: which operator?<br/>join, aggregate or window"]
  F --> G["Count rows per key<br/>find the hot keys"]
  B --> H{"Is the slow stage the<br/>JDBC read itself?"}
  H -->|"yes"| I["Skewed read partitions<br/>fix partitionColumn bounds"]
```

What you look at, in order:

1. **Stage page, task summary.** The quantiles row shows it: middle (median) duration about 2 minutes, maximum 45 minutes. Median shuffle read 3.9 GB, maximum 243 GB. Spill (memory and disk) is hundreds of gigabytes on one task and a few on the others. This shape means skew. If *every* task were large, the problem would be too few partitions, not skew.
2. **SQL tab.** Find the Exchange that feeds that stage and the step after it: a `SortMergeJoin` on `store_id`, a `Window` partitioned by `store_id`, or a `HashAggregate`. That tells you which fix applies.
3. **Key distribution.** Check with a cheap count on the input:

```python
from pyspark.sql import functions as F

lines = spark.table("omni.bronze.orders_raw").where("order_date = DATE'2026-12-01'")
(lines.groupBy("store_id").count()
      .orderBy(F.desc("count"))
      .limit(10)
      .show())
# store_id ONL-001 (the online channel): about 38% of rows. Next largest store: about 0.4%.
```

4. **Check it is not the read.** If the slow stage is the **JDBC scan** itself, the cause is uneven read partitions. `spark.read.jdbc` with `partitionColumn="store_id"` divides the *range* of IDs evenly, not the *rows*, so one range holds the mega-store. That needs a different fix. Partition on `order_id`, or better, do not pull 5 TB over JDBC every day (see the notes on great candidates).

The **exact root cause**, said clearly: *a shuffle on `store_id` (the join to fulfilment data and the window per store) puts all rows of `ONL-001` into one partition. That task must sort and hold about 38% of the shuffle data on one executor.

It spills for most of its run. It fails with OutOfMemory when the memory stores for the window partition and the distinct-customer count for that one key grow bigger than the executor heap. AQE can split a skewed join partition, but not a window or a total, which is where the task died.*

Here is a simple version of the job that fails:

```python
from pyspark.sql import functions as F, Window

lines  = spark.table("omni.bronze.orders_raw").where("order_date = DATE'2026-12-01'")
nodes  = spark.table("omni.silver.fulfilment_events")          # large: many events per store
stores = spark.table("omni.silver.dim_store")                  # about 600 rows, but about 40 MB

enriched = (lines
    .join(nodes, ["store_id", "order_id"], "left")             # shuffle on store_id, order_id is fine
    .join(stores, "store_id"))                                 # big shuffle on store_id: skewed

w = Window.partitionBy("store_id").orderBy("order_ts")         # one window partition per store: skewed
result = enriched.withColumn("running_net", F.sum("net_amount").over(w))
result.write.mode("overwrite").option("replaceWhere", "order_date = DATE'2026-12-01'") \
      .saveAsTable("omni.silver.order_lines_enriched")
```

Three things are skewed here:

- the **join to `dim_store` on `store_id`**. Spark planned a sort-merge join because the dimension (about 40 MB, with store map shapes and opening-hours history) is bigger than the 10 MB broadcast limit,
- the **window partitioned by `store_id`**,
- a **distinct count of customers per store per day** later in the job.

The fixes deal with all three.

```python
# Later in the same job: distinct customers per store per day, for the loyalty team
daily_customers = (enriched.groupBy("store_id", "order_date")
                   .agg(F.countDistinct("customer_id").alias("distinct_customers")))
```

#### Baseline: make sure AQE skew handling is on, and know its limits

AQE is on by default (since Spark 3.2), including skew join handling (`spark.sql.adaptive.skewJoin.enabled`). A partition counts as skewed when it is more than 5 times the median **and** larger than 256 MB. Then AQE splits it into several tasks and copies the matching partition from the other side.

Check this first. At OmniRetail someone had turned it off, with a `spark.sql.adaptive.enabled = false` line copied years ago from a forum answer. But it is **not** a full answer, for three reasons:

1. It handles only **sort-merge and shuffled hash joins**, not `groupBy` totals or window functions.
2. For outer joins, it can only split the side whose rows are all kept.
3. It needs real sizes from a finished shuffle stage, so it cannot help a skewed JDBC read.

In our job, the window on `store_id` would still put 38% of the data into one task.

#### Fix 1: salting the hot key

Salting adds a number (the **salt**) to the key on the big side. So one hot key becomes N keys that go to N different partitions. For a join, the salt can be random.

The small side is **exploded** (copied) N times, one copy per salt value, so every salted row still finds its match. For totals, you first total on `(key, salt)`, then combine the part results on `key`. This is a **two-stage aggregation**.

One detail separates good answers from great ones. A simple `SUM` or `COUNT` already gets a **partial total on the map side** (before the shuffle). So the hot key reaches the shuffle as one part row per first-stage task and rarely hurts.

Skew hurts totals that cannot shrink early: **distinct counts**, `collect_list`, percentiles and windows. For a distinct count, the salt must be **deterministic** (the same every time): a hash of the counted column. Then each customer is in exactly one salt group.

A random salt would count the same customer in several groups.

```mermaid
flowchart LR
  H["ONL-001<br/>about 1.9 billion rows, one key"] --> S["Add salt 0 to 31<br/>key becomes ONL-001 plus salt"]
  S --> P["32 partitions<br/>about 58 million rows each"]
  D["dim_store row for ONL-001"] --> X["Explode to 32 copies<br/>one per salt value"]
  P --> J["Join on store_id and salt"]
  X --> J
  J --> A["Partial results per salt"]
  A --> M["Combine on store_id"]
```

```python
from pyspark.sql import functions as F, Window

SALT_BUCKETS = 32
HOT_STORES = [r.store_id for r in (lines.groupBy("store_id").count()
                                  .where(F.col("count") > 50_000_000)   # threshold from the key count
                                  .select("store_id").collect())]        # a handful of keys: safe to collect

# 1. Salt only the hot keys on the big side; everything else gets salt 0
salted_lines = lines.withColumn(
    "salt",
    F.when(F.col("store_id").isin(HOT_STORES),
           (F.rand(seed=42) * SALT_BUCKETS).cast("int"))
     .otherwise(F.lit(0)))

# 2. Explode the small side: hot stores get every salt value, others only salt 0
salt_values = spark.range(SALT_BUCKETS).withColumnRenamed("id", "salt")
salted_stores = (stores.crossJoin(salt_values)
                 .where(F.col("store_id").isin(HOT_STORES) | (F.col("salt") == 0)))

# 3. Join on (store_id, salt): the hot store's rows now spread over 32 partitions
enriched = salted_lines.join(salted_stores, ["store_id", "salt"])

# 4. Two-stage distinct count. The salt is a HASH of customer_id, not random,
#    so each customer falls into exactly one bucket and is counted once.
by_customer = enriched.withColumn("cust_salt", F.pmod(F.xxhash64("customer_id"), F.lit(SALT_BUCKETS)))
partial = (by_customer.groupBy("store_id", "order_date", "cust_salt")
           .agg(F.countDistinct("customer_id").alias("distinct_part")))
daily_customers = (partial.groupBy("store_id", "order_date")
                   .agg(F.sum("distinct_part").alias("distinct_customers")))
```

**The running total needs a different trick**, because a window must see a store's rows in order. Salting would break the order. So change how you calculate it.

Work out running totals inside each `(store_id, order_hour)` group, then add the total of all earlier hours. The heavy window then runs over a few hundred rows per store, not billions.

```python
# Per-hour totals: small table, about 600 stores x 24 hours
hourly = (enriched.withColumn("order_hour", F.date_trunc("hour", "order_ts"))
          .groupBy("store_id", "order_hour")
          .agg(F.sum("net_amount").alias("hour_net")))

# Cumulative total of all earlier hours per store: a window over 24 rows per store
w_hours = Window.partitionBy("store_id").orderBy("order_hour") \
                .rowsBetween(Window.unboundedPreceding, -1)
offsets = hourly.withColumn("net_before_hour", F.coalesce(F.sum("hour_net").over(w_hours), F.lit(0)))

# Within-hour running total: partition by (store_id, order_hour), so ONL-001 splits 24 ways.
# Salting cannot apply here (order matters), but a finer key can. If one hour of
# ONL-001 is still too big, use 15-minute buckets: same idea, smaller partitions.
w_in_hour = Window.partitionBy("store_id", "order_hour").orderBy("order_ts", "order_line_id")
result = (enriched.withColumn("order_hour", F.date_trunc("hour", "order_ts"))
          .withColumn("net_in_hour", F.sum("net_amount").over(w_in_hour))
          .join(offsets.select("store_id", "order_hour", "net_before_hour"),
                ["store_id", "order_hour"])
          .withColumn("running_net", F.col("net_before_hour") + F.col("net_in_hour")))
```

#### Fix 2: isolate the hot key and broadcast it

The second way treats the hot key as a special case. Split the data into **hot rows** and **the rest**. The rest uses the normal plan, which is now balanced.

The hot rows use a **broadcast join**, which sends the small side to every executor and needs **no shuffle**. So the hot key's rows stay spread over the input partitions they came from. Then union (stack together) the two results.

```python
from pyspark.sql import functions as F

hot  = lines.where(F.col("store_id").isin(HOT_STORES))
rest = lines.where(~F.col("store_id").isin(HOT_STORES))

# Rest: normal plan; AQE handles any mild skew that remains
rest_enriched = rest.join(stores, "store_id")

# Hot: broadcast the matching dimension rows, no shuffle of 1.9 billion rows
hot_stores = stores.where(F.col("store_id").isin(HOT_STORES))
hot_enriched = hot.join(F.broadcast(hot_stores), "store_id")

enriched = rest_enriched.unionByName(hot_enriched)
```

In this job, `dim_store` has only about 600 rows. But its store map shapes and opening-hours history make it about 40 MB, over the 10 MB `spark.sql.autoBroadcastJoinThreshold`. That is why Spark chose a sort-merge join.

If you select only the columns the job uses (about 6 MB), the simplest version is to **broadcast it for everyone**: `lines.join(F.broadcast(stores), "store_id")`. With no shuffle on `store_id`, there is nothing to skew. The clear hint shows the decision, and keeps it working when statistics are missing or wrong after a long chain of steps.

The split-and-union form matters when the other side is **too big to broadcast as a whole**. An example is a stock snapshot per store with millions of rows. But the rows for the hot keys are small enough.

For the window, Fix 2 goes with the same "finer key plus offsets" rewrite. Or you run the hot store's running total as a separate job over its own partitions.

At OmniRetail, the fix that shipped was:

- broadcast `dim_store` (Fix 2, very easy),
- salt the distinct-customer count with a hashed salt (Fix 1),
- rewrite the running total with hourly offsets.

The stage went from failing after 45 minutes to about 6 minutes. The job now finishes by about 04:10 on the original cluster size. The bigger cluster Nisha had asked for was returned the same week, and Seema noticed it on the next bill.

> 🔗 **Deep dive:** [Chapter 4 · Azure Databricks and Apache Spark internals](#de-spark-internals) tells the full story of this incident, with the Spark UI screens.

**What great candidates add:**
- **Question the input.** Pulling 5 TB from Azure SQL every day over JDBC is itself a warning sign. The orders table should arrive in bronze as changes, through CDC or mirroring, and the daily job should read bronze in the lake. If JDBC cannot be avoided, partition the read on an evenly spread column such as `order_id`, with clear `lowerBound`, `upperBound` and `numPartitions`. Read from a replica, and never use a skewed column such as `store_id` as the `partitionColumn`.
- **Skew also hides in nulls.** In left joins where millions of rows have a null key (unmatched online orders, guest customers), all nulls go to one partition. Remove nulls before the join, process them separately, and union.
- **Photon and serverless** do not cure skew. They make the 99 tasks faster. The one task still carries 38% of the data.

**Red flags:**
- "Increase executor memory" or "add more nodes" as the main fix.
- "Repartition to 2,000 partitions." The hot key still goes to one of them.
- Salting the window function, which silently breaks the running totals.

**Interviewer follow-up:** *How do you choose the number of salt buckets?*

**Answer:** From the data, not by habit. Divide the hot key's size by the partition size you want. `ONL-001` had about 243 GB of shuffle data.

At about 128 MB per task, that means about 2,000 salt groups. That is too many to copy the small side cheaply. So in practice you combine steps. Select only the needed columns first (often 5x to 10x smaller) and filter early. Pick a modest number of groups, and accept bigger tasks.

OmniRetail chose 32, about 8 GB per task. Its high-memory executors handle that without OOM once spill is under control. Then check the new task spread in the Spark UI and adjust.

More groups mean more copies of the small side. Fewer mean bigger tasks.

**Interviewer follow-up:** *AQE skew join is on by default. Why didn't it fix this job by itself?*

**Answer:** At OmniRetail, the first reason was simple: the notebook had turned AQE off. But even with it on, there are three reasons, and any one is enough.

1. The worst problem was a **window function** partitioned by `store_id`. AQE's skew handling works only on joins.
2. The distinct-customer count is a total, so the same applies.
3. For outer joins, AQE can only split the side whose rows are all kept. In an earlier version of the job, the hot key was on the other side of a left outer join, where AQE cannot help.

Also, when it does split a join partition, each part needs a full copy of the matching rows on the other side. So a hot key that is large on **both** sides stays costly. AQE is a safety net. It does not replace knowing your keys.

---

### Q21. What does Adaptive Query Execution do, and what can't it do?

> **The idea:** Adaptive Query Execution changes the plan while the job runs, using real sizes. It can fix several problems, but not every kind of skew.

**Short answer:** AQE improves a query plan **while it runs**. It uses real sizes measured at the end of each shuffle stage, not guesses made before the run. It has been on by default since Spark 3.2. It:

- **joins** small partitions after a shuffle (towards 64 MB by default),
- **changes join type** (a sort-merge join becomes a broadcast join when one side turns out small),
- **splits skewed join partitions**.

It cannot fix skew in totals or windows, cannot help before the first shuffle, and cannot fix a bad data model.

**Full answer:**

The comparison: a car navigation system that plans again at every junction using live traffic. It does not choose the whole route at home from yesterday's averages.

```mermaid
sequenceDiagram
  participant Q as Query
  participant P as Planner
  participant S1 as Stage 1 scan and shuffle
  participant S2 as Stage 2
  Q->>P: Initial plan from estimates, sort merge join
  P->>S1: Run first query stage
  S1-->>P: Real sizes, small side is 6 MB after filter
  P->>P: Re-plan, switch to broadcast hash join
  P->>P: Coalesce 2000 tiny partitions into 140
  P->>S2: Run the re-planned stage
  S2-->>Q: Result
```

| AQE feature | Setting (default) | What it fixes | What it does not fix |
|---|---|---|---|
| Coalesce partitions | `spark.sql.adaptive.coalescePartitions.enabled` (true), target `advisoryPartitionSizeInBytes` (64 MB) | Too many tiny shuffle partitions and output files | Too few, too large partitions |
| Switch join strategy | Uses `spark.sql.adaptive.autoBroadcastJoinThreshold`, which falls back to `spark.sql.autoBroadcastJoinThreshold` (10 MB) | Sort-merge joins where one side turned out small | Joins where neither side is small |
| Skew join | `spark.sql.adaptive.skewJoin.enabled` (true), factor 5, threshold 256 MB | Skewed partitions in sort-merge and shuffled hash joins | Skewed aggregations and windows; skew before the first shuffle |

```python
# Seeing AQE at work: the final plan differs from the initial one
df = spark.sql("""
  SELECT s.region, SUM(f.net_amount) AS net
  FROM omni.gold.fact_sales f JOIN omni.gold.dim_store s ON f.store_key = s.store_key
  WHERE f.order_date = DATE'2026-12-01'
  GROUP BY s.region""")
df.collect()
df.explain(mode="formatted")   # look for "AdaptiveSparkPlan isFinalPlan=true",
                               # "AQEShuffleRead coalesced" and "BroadcastHashJoin"
```

> **Interview tip:** when you say "AQE", say which of the three features you mean. "AQE joined the 2,000 shuffle partitions into 140" sounds like an engineer. "AQE optimises things" sounds like an advertisement.

**What great candidates add:**
- AQE plans again at **stage boundaries**, so it needs a shuffle or broadcast step to act. A plan without one gets nothing from AQE.
- A broadcast chosen during the run must still fit in memory. A table that is "small" after a filter on test data may not be small in production. This is one cause of driver OOM (Q23).


**Red flags:**
- Turning AQE off "because it makes plans hard to predict".
- Believing AQE makes `spark.sql.shuffle.partitions` irrelevant in both directions.
- Not knowing it is already on by default.

**Interviewer follow-up:** *A job got slower after an upgrade, and the plan now shows a broadcast join where it used to show a sort-merge join. What happened, and what do you do?*

**Answer:** AQE saw a small side during the run and changed to a broadcast. That usually helps. But the "small" side may be close to the limit. Then sending it to every executor can cost more than the shuffle it saved. It can also strain driver and executor memory.

I would compare the stage times of both plans. Then I would lower the AQE broadcast limit, add a `MERGE` or `SHUFFLE_HASH` join hint on that join, or fix wrong statistics. I would not turn AQE off everywhere because of one join.

**Interviewer follow-up:** *Can AQE reduce the number of tasks reading the source files?*

**Answer:** No. The number of read tasks comes from how files are split (`spark.sql.files.maxPartitionBytes`, 128 MB by default) and from the files themselves. AQE works on shuffle output.

If a scan has too many tiny tasks, compact the table (Q24). If it has too few huge tasks (for example a large gzip CSV that cannot be split), change the file format.

---

### Q22. What is spill, how do you spot it, and how do you get rid of it?

> **The idea:** Spill means a task ran short of memory and used disk instead. The job may finish, but slowly.

**Short answer:** **Spill** happens when a task's **execution memory** (for sorts, totals, joins and shuffle) cannot hold its data. So Spark writes part of it to local disk and reads it back. This avoids OOM but is slow.

The Spark UI shows **Spill (Memory)** and **Spill (Disk)** per stage and per task. Causes: partitions that are **too large**, **skew**, **wide rows** (many columns) or `explode`, and too little memory per core. Fixes: more and smaller partitions, fix skew, select fewer columns, and use machines with more memory per core.

**Full answer:**

The comparison: a desk too small for the job. You can still sort a 10,000-page report on it, but only by putting piles on the floor and moving them back and forth. It works, slowly. Spill is the floor.

```mermaid
flowchart LR
  T["Task receives<br/>12 GB of shuffle data"] --> M{"Fits in execution<br/>memory?"}
  M -->|"yes"| F["Sort or aggregate in memory<br/>fast"]
  M -->|"no"| S["Spill sorted runs<br/>to local disk"]
  S --> R["Read back and merge<br/>several passes"]
  R --> O["Output, minutes later"]
  S --> X{"Something must<br/>stay in memory?"}
  X -->|"too large"| OOM["OutOfMemory"]
```

**Spark's memory model, in short.** Each executor's memory (heap), minus a reserved part, is split. `spark.memory.fraction` (0.6 by default) sets one shared area for **execution** (sorts, joins, totals) and **storage** (cached data). The rest is for user data and internal details.

Execution can push out cached data to grow. When it cannot get enough, operations that support it spill. Each running task gets a share, so **more cores per executor means less memory per task**.

**OmniRetail's month-3 numbers:** even the healthy tasks in stage 14 spilled, on average (median) 2.6 GB to memory and 1.1 GB to disk. The notebook had fixed shuffle partitions at 100. So about 630 GB of shuffle data meant about 4 GB per task even without the hot key, more than each task's share of execution memory.

Starting with 4,000 shuffle partitions and letting AQE join them towards 128 MB brought tasks to about 150 MB, and spill to almost zero.

```python
# Per-job overrides for a large daily shuffle (classic compute; serverless manages much of this for you)
spark.conf.set("spark.sql.shuffle.partitions", "4000")
spark.conf.set("spark.sql.adaptive.advisoryPartitionSizeInBytes", "128MB")

slim = (spark.table("omni.bronze.orders_raw")
        .where("order_date = DATE'2026-12-01'")
        .select("order_line_id", "order_id", "store_id", "sku", "quantity", "net_amount", "order_ts"))
# Selecting 7 columns instead of 60 cut the shuffle by about 6x before any tuning.
```

**What great candidates add:**
- Some spill is normal and harmless. Look at spill when it is **large compared with the stage's shuffle size**, or when it appears on the slow tasks.
- **Photon** stores data by column outside Java, which is more compact than Java rows. So the same data often spills less. But the maths of partition size stays the same.

**Red flags:**
- "Spill means we need more nodes." More nodes do not change the size of each partition unless the number of partitions changes too.
- Caching every DataFrame "to make it faster".
- Reading only the job's total duration and never the per-task spill columns.

**Interviewer follow-up:** *Spill (Memory) shows 400 GB but Spill (Disk) only 60 GB. Why the difference?*

**Answer:** Spill (Memory) is the size of the data as it was in memory when spilled. Spill (Disk) is the same data after it is converted and compressed on disk. Java objects in memory are much larger than their compressed bytes, so a ratio of 5x to 10x is normal.

Both point to the same problem. The memory number shows how far over the limit the task was.

**Interviewer follow-up:** *Would caching the input DataFrame reduce spill?*

**Answer:** Usually the opposite. Cached data uses storage memory. Execution can push it out, but only up to a point.

Caching a large DataFrame that is used once takes memory from sorts and joins and can increase spill. Cache only data that is used several times and is small enough to fit, and release it (unpersist) when done.

For Delta tables on Databricks, the disk cache (which keeps remote files on the local SSD) is better than `df.cache()` for reading again and again.

---
### Q23. Driver OOM vs executor OOM: how do you tell them apart, and what causes each?

> **The idea:** First ask who ran out of memory. The driver plans the work, and executors do it, so their failures have different causes.

**Short answer:** A **driver OOM** kills the process that coordinates everything, usually the whole application. Causes: `collect()` or `toPandas()` on large results, **broadcasting a table that is too big** (the driver builds it), huge plans from loops, and listing millions of files.

An **executor OOM** kills a worker, and its task is retried. Causes: **skew**, partitions too large, `explode` or `collect_list` on huge groups, and **Python or pandas UDF memory outside the Java heap**. The last one shows as a container killed for going over its limit, not as a Java OutOfMemoryError. Read where it failed before you change memory settings.

**Full answer:**

The comparison: the driver is the head chef who reads orders and gives out tickets. Executors are the cooks. If the head chef tries to taste every dish (`collect()`), the chef collapses and the kitchen stops.

If one cook gets an order for 200 portions at a one-portion station (skew), that cook collapses and the order goes to another cook, again and again.

```mermaid
flowchart TB
  E["OutOfMemory or container killed"] --> W{"Where?"}
  W -->|"driver log, app dies"| D["Driver OOM"]
  W -->|"executor lost, task retried"| X["Executor OOM"]
  D --> D1["collect or toPandas on big data"]
  D --> D2["Broadcast too large"]
  D --> D3["Huge plan from loops,<br/>millions of files listed"]
  X --> X1["Skew or oversized partitions"]
  X --> X2["explode, collect_list, wide rows"]
  X --> X3["Python or pandas UDF memory<br/>outside the JVM heap"]
```

**OmniRetail's month-3 near-miss:** a notebook for the daily store report called `toPandas()` on one day of `fact_sales` "to make a chart". On a normal day it held about 4 million rows. On Black Friday it held three times that.

The driver died and took down an interactive cluster shared by eight analysts. The fix was as much about habits as code: total the data in Spark, use `toPandas()` only on small results, and use job clusters for scheduled work.

```python
# Wrong: pulls 12 million rows to the driver
pdf = spark.table("omni.gold.fact_sales").where("order_date = DATE'2026-11-27'").toPandas()

# Right: aggregate in Spark, bring back about 600 rows
pdf = (spark.table("omni.gold.fact_sales")
       .where("order_date = DATE'2026-11-27'")
       .groupBy("store_key").agg(F.sum("net_amount").alias("net"))
       .toPandas())

# pandas UDF memory: cap Arrow batch size so each Python worker holds less at once
spark.conf.set("spark.sql.execution.arrow.maxRecordsPerBatch", "5000")
```

**What great candidates add:**
- Python memory is **not** part of the Java heap. A pandas UDF that loads a large group into memory sits in the Python worker. The executor's container limit, not the heap, kills it. So a bigger `spark.executor.memory` does not help there.
- Serverless compute hides executor sizes. When serverless jobs reach memory limits, you change the code (skew, fewer columns, no collects) and, if offered, choose a larger performance or memory setting. Check the current docs.


**Red flags:**
- Raising every memory setting at once without reading the error.
- `collect()` inside a loop.
- "OOM means the cluster is too small."

**Interviewer follow-up:** *The driver OOMs during a simple join between a 2 TB fact and a 3 GB table. Why?*

**Answer:** Something made Spark broadcast the 3 GB side. It could be a `broadcast()` hint or a raised `autoBroadcastJoinThreshold`. Or statistics were old, so AQE saw a wrong small size after a filter. To broadcast, the driver collects the table and builds the copy. So a few gigabytes can use up its memory.

Remove the hint or lower the limit for that query, and update the table statistics. If the join must be fast, filter the 3 GB side first or cluster both tables on the join key.

**Interviewer follow-up:** *An executor keeps dying with "container killed", but the heap usage in the metrics looks fine. What do you suspect?*

**Answer:** Memory outside the Java heap: Python worker processes (pandas UDFs, `applyInPandas`), Arrow buffers, or native libraries. The heap looks fine because that memory is outside it. I would check if the stage runs Python code, make the Arrow batch size smaller, and replace the UDF with built-in functions where possible.

If needed, raise the executor memory overhead setting (on classic compute), so the container has room for the Python side.

---

### Q24. The daily job wrote 2 million small files. Why is that a problem, and how do you fix it and keep it fixed?

> **The idea:** Every file has a fixed cost to list and open. Millions of tiny files make that cost bigger than the real work.

**Short answer:** Every file costs a listing call, a log entry, an open and a footer read, and often a task. About 2.1 million files of a few megabytes mean slow listings, a huge Delta log, thousands of tiny tasks and poor compression.

Causes: **too much partitioning**, **many writers times many partitions**, and **very frequent small streaming batches**. Fixes on Databricks:

- **optimized writes** and **auto compaction** (merging small files; always on for MERGE, UPDATE and DELETE),
- **`OPTIMIZE`** or **predictive optimization** (on by default for Unity Catalog managed tables),
- **liquid clustering** instead of partitions,
- longer streaming triggers.

**Full answer:**

The comparison: moving house with two million envelopes, not fifty boxes. Each envelope must be labelled, carried and opened. The contents weigh the same, but the handling costs a thousand times more.

**OmniRetail's month-3 crisis:** `omni.bronze.orders_raw` was partitioned by `store_id` and `order_date`, and the CDC stream added to it every few minutes. Each write touched hundreds of store partitions. So about 600 stores, hundreds of days and many small writes left:

- about **2.1 million files** of a few megabytes each on average,
- a `_delta_log` checkpoint of hundreds of megabytes,
- a daily job that spent its first 25 minutes listing and opening files before reading any data.

The fix, in the order it was done:

```sql
-- 1. Stop the bleeding: compact what exists (incremental, safe to re-run)
OPTIMIZE omni.bronze.orders_raw;

-- 2. Remove the cause: replace the store and date partitions with liquid clustering.
--    (From DBR 18.1, ALTER TABLE ... REPLACE PARTITIONED BY WITH CLUSTER BY converts in place;
--     on earlier runtimes, rebuild with CTAS.)
CREATE OR REPLACE TABLE omni.bronze.orders_raw_v2
CLUSTER BY (order_date, store_id)
AS SELECT * FROM omni.bronze.orders_raw;

-- 3. Keep it fixed: managed tables get predictive optimization by default; check it ran
SELECT operation_type, start_time, end_time, operation_status, operation_metrics
FROM system.storage.predictive_optimization_operations_history
WHERE table_name = 'orders_raw_v2'
ORDER BY start_time DESC;
```

```python
# For streams: fewer, larger commits. Trigger every 5 minutes instead of every few seconds,
# unless the use case really needs seconds.
(stream_df.writeStream
   .option("checkpointLocation", ckpt)
   .trigger(processingTime="5 minutes")
   .toTable("omni.bronze.pos_events"))
```

> 🔗 **Deep dive:** [Chapter 4](#de-spark-internals) tells the 2-million-file story; [Chapter 5](#de-delta-streaming) covers OPTIMIZE, VACUUM and predictive optimization.

**What great candidates add:**
- Compaction rewrites data, so it creates **new versions**. Old files stay until VACUUM. Expect storage to go up for a short time after a large `OPTIMIZE`.
- The **opposite problem** also exists. A few 20 GB files limit parallel reading and make MERGE rewrite huge files. The automatic file sizes exist because after a point, bigger is not better.


**Red flags:**
- `coalesce(1)` before every write "to avoid small files". (One huge file, written by one task.)
- Running `OPTIMIZE` every five minutes on a streaming table, competing with the stream for the same files.
- Never checking the file count of a table.

**Interviewer follow-up:** *How do you find the tables with the worst small-file problems across the platform?*

**Answer:** `DESCRIBE DETAIL` on a table returns `numFiles` and `sizeInBytes`, so the average file size is one division. A scheduled job can collect this for every table in `omni` and flag tables with an average under, say, 32 MB and more than 10,000 files.

For UC managed tables, the predictive optimization history system table shows what was compacted and when. Then fix the programs that write the worst tables, not only their files.

**Interviewer follow-up:** *Auto compaction is on, yet a streaming bronze table still has tiny files. Why?*

**Answer:** Each micro-batch commits a small amount of data. Auto compaction runs after writes, but only compacts when enough small files have built up in the affected area. So a very frequent trigger can still leave many small files between compactions.

Make the trigger interval longer if the delay allows. Let predictive optimization (or a scheduled `OPTIMIZE`) compact in the background. And make sure readers use Delta's statistics, not folder listings.

---

### Q25. How does a broadcast join work, when does Spark choose it, and when is it dangerous?

> **The idea:** A broadcast join copies the small table to every worker, so the big table stays put. It's only safe when the small side is truly small.

**Short answer:** In a **broadcast hash join**, Spark sends a full copy of the **small** side to every executor. So the **large side is never shuffled**, which removes the shuffle cost and any skew on the join key.

Spark chooses it when a side's estimated size is under `spark.sql.autoBroadcastJoinThreshold` (**10 MB** by default), and AQE can change to it during the run. You can force it with `broadcast()`. It is dangerous when the small side is not small: the **driver** builds it and **every executor** holds a copy.

In outer joins, you can only broadcast the side whose rows are not all kept.

**Full answer:**

The comparison: you could send every customer to one central desk to find their store's details (a shuffle). Or you can photocopy the store list and give one copy to every cashier. This works very well when the list is ten pages.

It is a disaster when the list is a phone book and you have a thousand cashiers.

```mermaid
flowchart LR
  DS["dim_store<br/>about 600 rows"] --> DR["Driver builds<br/>the broadcast"]
  DR --> E1["Executor 1<br/>hash table copy"]
  DR --> E2["Executor 2<br/>hash table copy"]
  DR --> E3["Executor 3<br/>hash table copy"]
  F1["fact rows, partition 1"] --> E1
  F2["fact rows, partition 2"] --> E2
  F3["fact rows, partition 3"] --> E3
```

```python
from pyspark.sql import functions as F

facts  = spark.table("omni.gold.fact_sales").where("order_date >= DATE'2026-11-01'")
stores = spark.table("omni.gold.dim_store")

joined = facts.join(F.broadcast(stores), "store_key")     # explicit hint
joined.explain()                                          # expect BroadcastHashJoin, no Exchange on facts
```

**What great candidates add:**
- The size Spark compares with the limit is an **estimate** from statistics. After filters, UDFs or complex expressions, estimates can be very wrong, too high or too low. `ANALYZE TABLE ... COMPUTE STATISTICS` and fresh Delta statistics help.
- Spark has a fixed maximum broadcast size (several gigabytes; check the current docs). But the real limit is far lower: much less than the memory each executor can spare.
- Broadcasting is the cheapest skew fix: no shuffle and no hot partition (Q20, Fix 2).

**Red flags:**
- Raising `autoBroadcastJoinThreshold` to gigabytes for everything.
- "Broadcast joins are always faster."
- Not knowing that the driver builds the broadcast.

**Interviewer follow-up:** *A broadcast join times out with "Could not execute broadcast in 300 secs". What do you check?*

**Answer:** Whether the broadcast side is really small, and how long it takes to *calculate*, not only to send. Often the small side is the result of a costly query that takes minutes. The time limit (`spark.sql.broadcastTimeout`, 300 seconds by default) ends while the driver waits.

There are three fixes. Save the small side into a table first, so the broadcast is only a read. Or make it smaller with filters. Or, if it is not really small, remove the hint and let Spark use a shuffle join.

**Interviewer follow-up:** *Would you broadcast `silver.dim_customer`, with 40 million rows?*

**Answer:** Probably not. 40 million rows with a dozen columns is several gigabytes in memory, built by the driver and copied to every executor. Better options:

- join on the surrogate key with both sides clustered on it,
- first keep only the customers that appear in the batch (a semi-join),
- use only the columns you need, so the shuffle is small.

If the batch is small (a few thousand changed orders), broadcast the **batch** instead. Then look up customers with a join where the dimension side stays in place.

---

### Q26. Walk me through what the Catalyst optimizer does to a DataFrame query.

> **The idea:** Catalyst is Spark's planner. It takes what you asked for and rewrites it into a cheaper way to run it.

**Short answer:** Catalyst (Spark's query optimizer) turns a DataFrame or SQL query into a physical plan in four steps.

1. **Analysis** finds names and types in the catalog.
2. **Logical optimisation** rewrites the plan, for example predicate pushdown (filter early, at the file scan), column pruning (read only needed columns) and constant folding (calculate fixed values once).
3. **Physical planning** picks operations and join types using statistics.
4. **Code generation** turns stages into Java bytecode (whole-stage codegen).

During the run, AQE plans again at stage boundaries, and Photon can run the plan in its own native engine. Catalyst cannot see inside Python UDFs, which is why built-in functions are faster.

**Full answer:**

The comparison: you tell a travel agent "I want to be in Edinburgh on Friday". The agent checks the places exist (analysis), removes useless side trips (logical optimisation), chooses train or plane with today's prices (physical planning), and books the tickets (code generation).

AQE is the agent booking again at the change station when the first train is late.

```mermaid
flowchart LR
  Q["DataFrame or SQL"] --> U["Unresolved<br/>logical plan"]
  U --> A["Analysis<br/>catalog, names, types"]
  A --> O["Logical optimisation<br/>pushdown, pruning, folding"]
  O --> P["Physical planning<br/>join strategy by statistics"]
  P --> C["Code generation<br/>whole-stage codegen"]
  C --> R["Execution<br/>AQE re-plans at stages"]
```

```python
q = (spark.table("omni.silver.orders")
     .where("channel = 'ONLINE' AND order_date = DATE'2026-12-01'")
     .select("store_id", "net_amount")
     .groupBy("store_id").sum("net_amount"))

q.explain(mode="extended")
# == Parsed Logical Plan ==     what you wrote
# == Analyzed Logical Plan ==   names and types resolved
# == Optimized Logical Plan ==  Filter pushed into the scan, only 4 columns read
# == Physical Plan ==           PushedFilters: [EqualTo(channel,ONLINE), ...], HashAggregate, Exchange
```

**What the optimised plan shows at OmniRetail:**

- the filter on `channel` and `order_date` is **pushed down** to the Delta scan, which uses file statistics (and liquid clustering) to skip files,
- only `store_id`, `net_amount`, `channel` and `order_date` are read (**column pruning** on Parquet),
- the total is split into a part total before the Exchange and a final total after it.

**Where Catalyst cannot see:**

```python
from pyspark.sql.functions import udf

@udf("string")
def normalise_channel(c):            # Catalyst can't see inside this
    return c.strip().upper() if c else None

slow = spark.table("omni.bronze.orders_raw").where(normalise_channel("channel") == "ONLINE")
fast = spark.table("omni.bronze.orders_raw").where(F.upper(F.trim("channel")) == "ONLINE")
# 'fast' can push simpler predicates and run in codegen or Photon; 'slow' ships rows to Python.
```

**What great candidates add:**
- Spark 4's **ANSI mode** changes how queries are checked and run. Bad type changes and overflows raise errors, not nulls. So query results can differ after an upgrade from Spark 3.
- Cost-based choices depend on **statistics**. Delta collects the min, max and null counts for the first columns of a table (32 by default) automatically. Put often-filtered columns early, or set the statistics columns yourself.

**Red flags:**
- "Catalyst caches data."
- Writing Python UDFs for simple string or date logic.
- Not knowing how to read `explain()`.

**Interviewer follow-up:** *Your filter is in the query, but the physical plan shows no `PushedFilters` for it. Why?*

**Answer:** The filter cannot be turned into a filter at the source. Common reasons:

- it calls a UDF,
- it puts a function on the column that the source cannot work out,
- it compares the column with a value of a different type, which forces a type change on the column,
- it comes after a step that blocks pushdown, such as a window.

Rewrite it with built-in functions on the raw column (`order_ts >= '2026-12-01' AND order_ts < '2026-12-02'`, not `to_date(order_ts) = '2026-12-01'`), and check the plan again.

**Interviewer follow-up:** *What is whole-stage code generation, in one sentence, and when does it switch off?*

**Answer:** It joins a chain of steps in one stage (scan, filter, select, part total) into one generated Java function. That function processes rows in a fast loop without extra calls between steps. It is turned off for steps that do not support codegen. It is also off for very wide tables or generated methods that are too big for internal limits. And it is off for parts of plans that call Python UDFs.

The plan marks codegen stages with a star and a stage number.

---

## Delta Lake, streaming and governance

### Q27. How does the Delta transaction log give you ACID and concurrency control? What happens when two jobs write at once?

> **The idea:** The log is the list of which files make up the table. A writer only succeeds if it can add the next entry in that list.

**Short answer:** A Delta table is Parquet files plus `_delta_log/`, an **ordered list of commits**. Each JSON commit lists **actions** (files added and removed, changes to table details). Regular **checkpoints** summarise the state. Readers read exactly the files that a version lists, so they never see a half-written commit. Writers use **optimistic concurrency**:

1. Read version N.
2. Write files.
3. Try to create commit N+1.
4. If another writer got there first, check if its changes **conflict** with what you read.
5. No conflict: commit as N+2. Conflict: fail and retry.

Row-level concurrency, turned on with liquid clustering, gives fewer conflicts.

**Full answer:**

The comparison: a shared account book with numbered pages. To make a change, you prepare your entries on scrap paper. Then you try to write them on the next empty page.

If someone just filled that page, you read what they wrote. If it does not touch the accounts you worked on, you write on the following page. If it does, you start again.

```mermaid
sequenceDiagram
  participant A as Job A, nightly MERGE
  participant L as _delta_log
  participant B as Job B, hourly append
  A->>L: Read latest version, 41
  B->>L: Read latest version, 41
  A->>A: Write new data files
  B->>B: Write new data files
  B->>L: Create 00042.json, add 3 files
  L-->>B: Committed as version 42
  A->>L: Try to create 00042.json
  L-->>A: Already exists
  A->>L: Read commit 42 and check for conflicts
  Note over A,L: B only appended files A did not read, so no conflict
  A->>L: Create 00043.json
  L-->>A: Committed as version 43
```

**What counts as a conflict** depends on the operations and the isolation level. Under the default **WriteSerializable** level, simple appends that read nothing rarely conflict. MERGE, UPDATE and DELETE conflict when another commit **added or removed files they read**.

Examples: two MERGEs on the same partition, or a compaction rewriting files that a MERGE read. The error names say which case it is (`ConcurrentAppendException`, `ConcurrentDeleteReadException`, `ConcurrentDeleteDeleteException` and others).

```sql
DESCRIBE HISTORY omni.silver.orders LIMIT 5;
-- version | timestamp | operation | operationParameters | isolationLevel | isBlindAppend | operationMetrics
```

> 🔗 **Deep dive:** [Chapter 5 · Delta Lake, Unity Catalog and streaming pipelines](#de-delta-streaming) opens the log files and explains checkpoints, protocol versions and table features.

**What great candidates add:**
- The log is the **source of truth**, not the folder. Files that no commit mentions cannot be seen (and VACUUM removes them later). That is why you never copy or delete files in a Delta folder by hand.
- Safe commits need the storage to support "create only if it does not exist" for the commit file. ADLS Gen2 does. Some object stores used to need an extra service for this. With **catalog-managed tables**, the catalog is the source of truth for commits, and access by file path is not supported.
- **Protocol versions and table features** decide which readers and writers can use a table. For example, turning on liquid clustering needs writer v7 and reader v3, so older engines may lose access. Check who reads the table before you turn features on.


**Red flags:**
- "Delta locks the table while writing."
- "Two writers will damage the table." (That was the Parquet problem.)
- Deleting files from `_delta_log` to "clean up".

**Interviewer follow-up:** *A nightly `OPTIMIZE` keeps failing because of concurrent MERGEs. What do you do?*

**Answer:** Several options:

- Run them at different times.
- Limit `OPTIMIZE` with a `WHERE` to older data that the MERGEs do not touch (on clustered tables, `OPTIMIZE ... FULL WHERE` for partial reclustering is available from DBR 18.1).
- Use predictive optimization, which runs compaction as a managed background job.
- Turn on row-level concurrency through deletion vectors and row tracking, which reduces conflicts between compaction and row writes.

Then add retries to both.

**Interviewer follow-up:** *Can a reader see a table "in the middle" of a MERGE?*

**Answer:** No. Until the MERGE's commit file exists, readers see the previous version. After it exists, they see all of the MERGE's changes.

There is no version in between. A long query keeps reading the version it started with, even if new commits arrive, as long as VACUUM has not removed the old files. This is one reason VACUUM keeps files for a set time.

---

### Q28. Liquid clustering vs partitioning and ZORDER: what changed, and how would you migrate?

> **The idea:** Both methods try to place similar rows together so queries read less. Liquid clustering lets you change the keys without rewriting the table.

**Short answer:** **ZORDER** put similar values together in files inside Hive-style partitions. But it rewrote data each time, had to run again as data arrived, and could not change when queries changed. **Liquid clustering** replaces **both partitioning and ZORDER** on Databricks:

- up to **four keys** with `CLUSTER BY`,
- **incremental** `OPTIMIZE` (only new data),
- keys you can **change without a rewrite**,
- `CLUSTER BY AUTO` to let predictive optimization choose them (UC managed tables, DBR 15.4+).

It is GA on DBR 15.4 LTS and recommended for all new tables. ZORDER is old. To migrate, use the old partition and ZORDER columns as the clustering keys.

**Full answer:**

The comparison: partitioning is a library with fixed rooms per subject, built when the library opened. If readers start searching by author, the rooms do not help. ZORDER is a weekend team that reorders all the shelves in a clever mixed order, every weekend, from the start.

Liquid clustering is a librarian who tidies shelves as new books arrive. You can tell them "readers now search by author" without rebuilding the building.

| | Hive-style partitioning | Partitioning + ZORDER | Liquid clustering |
|---|---|---|---|
| Layout | Folders per value | Folders, plus interleaved files inside | No folders; clustered files tracked in the log |
| Change the keys | Rewrite the table | Rewrite, and re-ZORDER | `ALTER TABLE ... CLUSTER BY (...)`, no rewrite of existing data |
| New data | Lands in partitions | Unclustered until the next ZORDER (full rewrite of affected partitions) | Incremental `OPTIMIZE` clusters it |
| High-cardinality keys | Small-file explosion | Possible via ZORDER | Designed for it |
| Concurrency | Partition-level | Partition-level | Row-level (enables deletion vectors and row tracking) |
| Automatic key choice | No | No | `CLUSTER BY AUTO` with predictive optimization |
| Status on Databricks | Supported; not recommended under 1 TB | ZORDER is legacy; predictive optimization ignores Z-ordered files | Recommended for all new tables |

```sql
-- New table, explicit keys
CREATE TABLE omni.gold.fact_sales (
  order_line_id BIGINT, order_date DATE, store_key INT, product_sk BIGINT,
  customer_sk BIGINT, channel_key INT, quantity INT, net_amount DECIMAL(18, 2))
CLUSTER BY (order_date, store_key);

-- Let Databricks choose and evolve keys from the query history (UC managed tables)
ALTER TABLE omni.gold.fact_sales CLUSTER BY AUTO;

-- Migrating an existing partitioned + ZORDERed table
-- Old: PARTITIONED BY (order_date), OPTIMIZE ... ZORDER BY (store_key, product_sk)
-- From DBR 18.1, convert in place:
ALTER TABLE omni.gold.fact_sales_old REPLACE PARTITIONED BY WITH CLUSTER BY (order_date, store_key, product_sk);
-- On earlier runtimes, rebuild:
CREATE OR REPLACE TABLE omni.gold.fact_sales CLUSTER BY (order_date, store_key, product_sk)
AS SELECT * FROM omni.gold.fact_sales_old;

OPTIMIZE omni.gold.fact_sales;          -- incremental clustering
OPTIMIZE omni.gold.fact_sales FULL;     -- force a full recluster, for example after changing keys
```

**OmniRetail's month-4 debate:** a nightly `OPTIMIZE … ZORDER BY (store_id, customer_id)` on the 4 TB `silver.orders` table ran for six hours. ZORDER rewrote every file in each partition it touched. So one late refund in an old partition rewrote that whole partition.

And when analysts started filtering by `channel`, changing the columns meant rewriting the whole table. Nisha said: "ZORDER is a sort we pay for again every night. Liquid clustering is a sort we pay for once, a little at a time." With `CLUSTER BY AUTO`, predictive optimization chose `store_id` and `order_date`.

A month later it added `customer_id`, as the chatbot did more lookups.

**What great candidates add:**
- Clustering is about **files and data skipping**, not about shuffles. It makes `WHERE store_key = 9001` read few files. It does not stop a join on `store_key` from shuffling or skewing.
- A few well-chosen keys are better than four weak ones. In practice the first key matters most. Hierarchical clustering keys (for keys with a natural order of levels) arrived in DBR 17.1. Check the current docs.

**Red flags:**
- "Partition by date and ZORDER by everything else" as the default design in 2026.
- Clustering by a unique ID that nobody filters on.
- Expecting clustering to fix shuffle skew.

**Interviewer follow-up:** *You changed the clustering keys. Is the old data reorganised?*

**Answer:** Not at once. Existing files keep their old layout. New writes and incremental `OPTIMIZE` runs cluster by the new keys.

To reorganise everything at once, run `OPTIMIZE ... FULL`. It rewrites the whole table, so plan its time and budget.

On very large tables, recluster in slices with `OPTIMIZE ... FULL WHERE` (DBR 18.1+) to spread the cost.

**Interviewer follow-up:** *When would you still partition a table?*

**Answer:** Rarely. Databricks' guidance: do not partition under 1 TB, use liquid clustering from 1 TB to 100 TB, and try clustering first even above that. One case remains: a very large table where whole partitions are dropped or replaced as a unit, and every partition holds much more than 1 GB.

An example is an event table of many hundreds of terabytes managed by day, or an external table read by an engine that only understands Hive-style partitions. I would want a measured reason before I chose it.

---

### Q29. A VACUUM broke time travel during an audit. Explain how VACUUM and time travel interact, and how you would design for audit history.

> **The idea:** Time travel needs old files. VACUUM deletes old files, so a short retention setting can erase history you still need.

**Short answer:** Time travel reads an **older version** of the log and the **files it listed**. Updates and deletes mark old files "removed" but keep them in storage. **VACUUM** deletes files that are no longer listed and are older than `delta.deletedFileRetentionDuration` (**7 days** by default).

The log is kept for `delta.logRetentionDuration` (**30 days** by default). Once VACUUM removes a version's files, you cannot read it. A VACUUM with a short time limit destroys history and can break readers that are running.

**Time travel is not an archive**: for audits, create snapshot or history tables with their own keeping time.

**Full answer:**

**OmniRetail's month-4 crisis:** the ZORDER rewrites had doubled the storage of `silver.orders`. A well-meant clean-up script, written to reduce it, turned off Delta's retention safety check and ran `VACUUM … RETAIN 24 HOURS`. The next week, the external auditor asked for the orders table "exactly as it stood at quarter close", 24 days earlier.

`DESCRIBE HISTORY` still listed that version, but `TIMESTAMP AS OF` failed. Every nightly MERGE had replaced the files it touched, and the first clean-up deleted the quarter-close files.

> **Interviewer:** "The history still lists the version. So why can't you read it?"
>
> **Candidate:** "It's like a library catalogue. The card is still there, but the book is gone."

Even with the default of 7 days, a 24-day-old version of a table rewritten every night would have been gone. Time travel was never a tool for audits; the script only made this clear. The team rebuilt the figure from bronze over three days, and the auditor accepted it with a written finding.

```mermaid
timeline
  title Version 120 of silver.orders over time
  Day 0 : MERGE writes version 120 with files A and B
  Day 1 : Version 121 replaces file A with file C, A is marked removed
  Day 8 : Retention passes, VACUUM may delete file A
  Day 9 : Reading version 120 now fails, file A is gone
  Day 30 : Log entries older than log retention can be cleaned at a checkpoint
```

```sql
-- Retention by table class, stated explicitly: two weeks of undo for silver
ALTER TABLE omni.silver.orders SET TBLPROPERTIES (
  'delta.deletedFileRetentionDuration' = 'interval 14 days',
  'delta.logRetentionDuration'         = 'interval 30 days');

-- Preview before deleting anything
VACUUM omni.silver.orders DRY RUN;

-- The dangerous version (requires spark.databricks.delta.retentionDurationCheck.enabled = false):
-- VACUUM omni.silver.orders RETAIN 24 HOURS;   -- destroys time travel and can break running readers

-- Audit history designed on purpose: a quarter-close deep clone with its own files and history
CREATE TABLE omni.audit.orders_2026q4_close DEEP CLONE omni.silver.orders;
```

**Design for audits; do not just hope:**

| Need | Design |
|---|---|
| "Undo last night's bad load" | Time travel within the retention window; `RESTORE TABLE ... TO VERSION AS OF` |
| "The table as it was at each quarter end, for 7 years" | Explicit snapshot tables, or deep clones per period, with their own retention |
| "Every change to every order" | An SCD2 table or a CDC history table in silver; or Change Data Feed exported to an append-only table |
| "Prove what the dashboard showed on a date" | Snapshot the gold aggregate at publish time |

**What great candidates add:**
- How long to keep files is a **policy decision** with three groups: FinOps (storage cost), governance (deadlines to erase data) and audit (history). Rekha and Seema should agree it for each type of data. It should not be each engineer's choice.
- The 7-day safety check exists because a reader or writer running at the same time might still need the "removed" files. Turning it off is almost never right in production.
- Bronze is your longest history if you keep it. A rebuild from bronze is the last protection. So bronze retention for financial data must match what audits need.


**Red flags:**
- "We keep seven years of history with time travel."
- Turning off `retentionDurationCheck` in the settings of a shared cluster.
- Not knowing that deletion vectors delay physical deletion.

**Interviewer follow-up:** *Rekha needs a customer's data erased within 30 days. How do VACUUM and time travel affect this?*

**Answer:** The erasure is not complete while any old file with the customer's rows still exists. So:

1. Delete the rows (in silver, gold and any bronze that holds them).
2. Remove deletion vectors with `REORG TABLE ... APPLY (PURGE)` on the affected tables.
3. Make sure VACUUM runs after `deletedFileRetentionDuration` has passed.

With 7 days of retention, the files are gone after about a week. With 30 days, the 30-day erasure promise is already used up. So tables with personal data need a shorter retention than audit tables, or personal data must be kept out of long-retention tables. The erasure process must also cover snapshots and clones.

**Interviewer follow-up:** *Can you recover the auditor's quarter-end view after VACUUM has run?*

**Answer:** Not from that table. You can rebuild it from an earlier source that still has history. Examples are bronze raw data with load times, CDC history, or the source system's own backups or temporal (history) tables.

Then compare it with finance's records. This is slow and needs approval. That is exactly why audit history should be a table you design, not a side effect of time travel.

---
### Q30. What is a watermark in Structured Streaming, and how do you handle late-arriving events?

> **The idea:** Events can arrive late. A watermark is the limit on how long Spark waits before it closes a time window.

**Short answer:** A **watermark** says how late data may arrive, measured in **event time** (when it happened). `withWatermark("event_ts", "30 minutes")` sets it to the latest event time seen, minus 30 minutes. Records inside the limit are always processed.

Later records **may or may not** be dropped. The watermark lets Spark **close** time window totals and **delete old state** (stored memory). In append mode, a window is written once the watermark passes its end.

With several streams, the shared watermark uses the **minimum** by default. For very late events, still load them into bronze and fix the totals with a batch job.

**Full answer:**

The comparison is a post office counting letters by postmark date. It cannot close Monday's count at midnight, because Monday's letters keep arriving on Tuesday. So it sets a rule. "We wait 30 minutes after the latest postmark we have seen, then close the count for anything before that." A Monday letter that arrives on Thursday is either added silently or put aside. You cannot rely on which.

**OmniRetail's month-4 problem:** shop tills send sales events through Azure Event Hubs to the "store pulse" dashboard, which shows sales per store per 15 minutes. One Saturday, 14 shops in the north of England lost their network for three hours.

The tills kept selling and saved the events. At 14:10, three hours of events arrived at once. The total used a 30-minute watermark and had already closed the windows from 11:00 to 13:30.

So Spark dropped the late events, and those shops showed almost no sales all morning. The events were not lost: the bronze stream saves everything with no watermark.

```mermaid
sequenceDiagram
  participant T as Store till
  participant EH as Azure Event Hubs
  participant SS as Streaming query
  participant D as gold.sales_15min
  T->>EH: Sale at 10:02, sent 10:02
  EH->>SS: Max event time 10:02, watermark 09:32
  T->>EH: Sale at 10:20, sent 10:20
  EH->>SS: Max event time 10:20, watermark 09:50
  Note over SS: Window 09:30 to 09:45 is now final
  SS->>D: Emit window 09:30 to 09:45
  T->>EH: Reconnected store flushes a sale from 09:40 at 10:55
  EH->>SS: Event older than the watermark 10:25
  Note over SS: May be dropped from the live aggregate
```

```python
from pyspark.sql import functions as F

events = (spark.readStream.format("kafka")
          .option("kafka.bootstrap.servers", "omni-ehns.servicebus.windows.net:9093")
          .option("subscribe", "pos-sales")
          # SASL OAUTHBEARER with Microsoft Entra: options are shape only, check the current docs
          .load()
          .select(F.from_json(F.col("value").cast("string"), "store_id INT, sale_id STRING, event_ts TIMESTAMP, net_amount DECIMAL(18,2)").alias("e"))
          .select("e.*"))

sales_15 = (events
            .withWatermark("event_ts", "30 minutes")
            .dropDuplicatesWithinWatermark(["sale_id"])          # tills resend on reconnect
            .groupBy(F.window("event_ts", "15 minutes"), "store_id")
            .agg(F.sum("net_amount").alias("net_sales")))

(sales_15.writeStream
   .outputMode("append")                                      # emit each window once, when final
   .option("checkpointLocation", "abfss://gold@stomnilakeprod.dfs.core.windows.net/_checkpoints/sales_15")
   .toTable("omni.gold.sales_15min"))

# Separately, every raw event goes to bronze with no watermark, so nothing is ever lost.
```

OmniRetail measured how late events are, using bronze (event time against load time). On a normal day, 99.9% arrive within 22 minutes (p99.9). The team kept 30 minutes for the live dashboard, because an outage is not a normal day.

It also added an hourly job that calculates the last 48 hours of windows again from bronze. So late sales from an outage appear within the hour, and the 7:00 AM numbers include every one.

> 🔗 **Deep dive:** [Chapter 5](#de-delta-streaming) covers output modes, state stores and `transformWithState`; the System Design track shows a first version in [Databricks structured streaming with a watermark](#sd-data-pipelines/h-databricks-structured-streaming-with-a-watermark).

**What great candidates add:**
- Watermarks only matter for operations that **keep state**: window totals, stream-to-stream joins, de-duplication and custom state. A simple filter-and-write stream does not need one.
- **Event Hubs can deliver an event more than once.** So remove duplicates by event ID within the watermark (`dropDuplicatesWithinWatermark`, DBR 13.3 LTS and later). Do not keep every ID for ever.
- With **multiple streams**, the default rule (`min`) means the slowest stream holds the watermark back. `max` gives results sooner but drops data from the slow stream.

**Red flags:**
- "The watermark guarantees late data is dropped." (It doesn't guarantee either way.)
- A stateful aggregation with no watermark.
- Using processing time when the business asks about event time.

**Interviewer follow-up:** *What happens to a sale that arrives three hours late?*

**Answer:** In the live stream with a 30-minute watermark, it is most likely dropped from the 15-minute total, because that window is closed and its state is deleted. But it is not lost. The raw event goes into bronze, which has no watermark.

The hourly job calculates the last 48 hours of windows again from bronze and overwrites them with `replaceWhere`. The live dashboard is "fast and nearly right". The 7:00 AM dashboard is "complete".

**Interviewer follow-up:** *Why does append mode delay output, and what would update mode change?*

**Answer:** Append mode only writes rows that will never change. So a window is written once, after the watermark passes its end. Update mode writes a window's current value in every micro-batch while it can still change.

This gives faster numbers that may still change. Delta targets prefer append (each row written once). With update mode you usually write through `foreachBatch` with a MERGE on the window key, so later values safely replace earlier ones.

---

### Q31. What is Auto Loader, and how does it compare with a scheduled batch read of a folder?

> **The idea:** Auto Loader remembers which files it has already processed. You don't have to track that yourself.

**Short answer:** **Auto Loader** is Databricks' `cloudFiles` streaming source for files that arrive in cloud storage. It **finds new files as they come** and records each processed file in **RocksDB** (a small built-in database) **in the checkpoint**.

This gives **exactly-once** processing into Delta. It finds files by **listing the folder** (the default) or by **file notifications**, and Databricks now recommends **file events** for most work. It works out the schema and **changes it over time**, keeping unexpected values in a **rescued data column**.

It does not promise the order of files. Run it with `availableNow` on a schedule, or all the time.

**Full answer:**

The comparison: a scheduled folder read is a clerk who empties the whole in-tray every hour and tries to remember which letters were already filed. Auto Loader is a clerk with a record book: each letter is marked in the book when filed.

So nothing is filed twice and nothing is missed, however many letters arrive.

```mermaid
flowchart LR
  P["SaaS partner and ERP extracts"] --> L["Azure Data Lake Storage<br/>landing folder"]
  L --> EV["File events<br/>new file notifications"]
  EV --> AL["Auto Loader<br/>cloudFiles source"]
  L --> AL
  AL --> CK["Checkpoint<br/>RocksDB of processed files"]
  AL --> SC["Schema location<br/>inferred and evolved schema"]
  AL --> B["bronze Delta table<br/>with _rescued_data"]
```

```python
from pyspark.sql import functions as F

landing = "abfss://bronze@stomnilakeprod.dfs.core.windows.net/landing/partner_returns/"
ckpt    = "abfss://bronze@stomnilakeprod.dfs.core.windows.net/_checkpoints/partner_returns/"

returns = (spark.readStream.format("cloudFiles")
           .option("cloudFiles.format", "json")
           .option("cloudFiles.schemaLocation", ckpt + "schema")
           .option("cloudFiles.schemaEvolutionMode", "addNewColumns")    # new columns evolve the schema
           .option("cloudFiles.useManagedFileEvents", "true")            # file events; shape only, check the current docs
           .load(landing)
           .withColumn("_source_file", F.col("_metadata.file_path"))
           .withColumn("_ingest_ts", F.current_timestamp()))

(returns.writeStream
   .option("checkpointLocation", ckpt)
   .option("mergeSchema", "true")
   .trigger(availableNow=True)                                         # scheduled incremental load
   .toTable("omni.bronze.partner_returns"))
```

Compared with a scheduled batch read of the folder, you do not build file tracking yourself. Finding files does not get slower as the folder grows (with file events). Schema changes become events you can see, not silent nulls.

`COPY INTO` is in between. It also remembers loaded files and suits occasional bulk loads in SQL, but it is built for thousands of files, not millions.

**What great candidates add:**
- The **rescued data column** keeps values that do not fit the schema (wrong types, unexpected columns, different letter case) instead of silently turning them into nulls. So a schema surprise can be seen and fixed.
- Auto Loader handles files that **appear**. By default it does not process again a file that is **overwritten** with the same name. If partners overwrite files, agree on file names with timestamps, or read the current docs on the overwrite option and its limits on exactly-once.
- The list of files is in the **checkpoint**. So deleting the checkpoint means processing everything again. Treat checkpoints as production data.

**Red flags:**
- "Auto Loader processes files in arrival order." (It does not promise order.)
- Storing checkpoints in a temporary or per-user location.
- Using Auto Loader for a database table. (Use CDC or a connector.)

**Interviewer follow-up:** *Directory listing or file notifications: which would you use for the partner's folder, and why?*

**Answer:** For a folder that grows to hundreds of thousands of files, file notifications with file events. Listing the whole folder on each run gets slower as it grows, while notifications report only new files.

Databricks now recommends file events for most work. For a small folder with a few files a day, folder listing is simpler and good enough. The checkpoint gives exactly-once in both cases.

**Interviewer follow-up:** *A partner adds a new column. What happens with `addNewColumns`?*

**Answer:** When Auto Loader sees the new column, it updates the schema in the schema location and stops the stream with an error that says the schema changed. On restart (which a job's retry or a Lakeflow pipeline does automatically), the stream continues with the new column.

Rows from before the change have nulls in it. This planned stop is a good feature: you can see the schema change, and the data contract decides if silver takes the new column.

---

### Q32. What are Lakeflow pipelines and expectations, and when would you use them instead of notebooks in a job?

> **The idea:** With declarative pipelines, you say which tables you want. The platform works out the order, retries and checkpoints.

**Short answer:** **Lakeflow Spark Declarative Pipelines** (earlier called Delta Live Tables, also "Lakeflow pipelines") let you **declare** tables and their queries. The platform works out the order, processing of only new data, checkpoints, retries and compute.

In Python, you write `from pyspark import pipelines as dp`, with `@dp.table` for **streaming tables** and `@dp.materialized_view`. **Expectations** are quality rules: `dp.expect` (keep and count), `dp.expect_or_drop` and `dp.expect_or_fail`, plus `expect_all` forms. Results go to the event log.

Use pipelines for medallion flows. Use jobs with notebooks when you need step-by-step control.

**Full answer:**

The comparison: a notebook job is a recipe you follow step by step: "chop, then fry, then serve". A declarative pipeline is a menu: "I want these dishes, made from these ingredients". The kitchen decides the order, remembers what is already cooked, and will not serve a dish that fails its taste test.

```mermaid
flowchart LR
  B["bronze_orders<br/>streaming table, Auto Loader"] --> S["silver_orders<br/>streaming table<br/>expectations"]
  B --> Q["quarantine_orders<br/>rows that failed"]
  C["bronze_customer_cdc<br/>streaming table"] --> D["silver_dim_customer<br/>AUTO CDC, SCD Type 2"]
  S --> G["gold_daily_sales<br/>materialized view"]
  D --> G
```

```python
from pyspark import pipelines as dp
from pyspark.sql import functions as F

@dp.table(name="bronze_orders", comment="Raw orders as landed")
def bronze_orders():
    return (spark.readStream.format("cloudFiles")
            .option("cloudFiles.format", "parquet")
            .load("abfss://bronze@stomnilakeprod.dfs.core.windows.net/landing/orders/"))

rules = {
    "order_id_present":  "order_id IS NOT NULL",
    "amount_non_negative": "net_amount >= 0",
    "known_channel":     "channel IN ('STORE', 'ONLINE', 'APP')",
}

@dp.table(name="silver_orders")
@dp.expect_all_or_drop(rules)                         # bad rows are dropped and counted
@dp.expect_or_fail("no_future_orders", "order_ts <= current_timestamp() + INTERVAL 1 HOUR")
def silver_orders():
    return spark.readStream.table("bronze_orders").select(
        "order_id", "store_id", F.upper("channel").alias("channel"), "order_ts", "net_amount")

@dp.table(name="quarantine_orders")                   # keep the evidence instead of losing it
def quarantine_orders():
    cond = " AND ".join(f"({r})" for r in rules.values())
    return spark.readStream.table("bronze_orders").where(f"NOT ({cond})")

@dp.materialized_view(name="gold_daily_sales")
def gold_daily_sales():
    return (spark.read.table("silver_orders")
            .groupBy(F.to_date("order_ts").alias("order_date"), "store_id")
            .agg(F.sum("net_amount").alias("net_sales")))
```

For CDC sources, the AUTO CDC flow applies inserts, updates and deletes in order, and can keep SCD Type 1 or Type 2 targets (earlier called `apply_changes`). The Python names changed with the new product name.

So treat any code example as the shape only, and check the current docs. Old `import dlt` code still runs.

**What great candidates add:**
- Expectation **numbers** (rows passed, dropped, failed per rule) are in the pipeline **event log**, which you can query. Build the quality dashboard from it, not from text logs.
- The difference between a **streaming table** and a **materialized view** matters. A streaming table processes each new input row once. A materialized view keeps a query's result up to date, recalculating only what is needed where it can. A streaming table does not process old rows again if you change its logic; a full refresh does.


**Red flags:**
- Calling it only "DLT" without knowing its new name.
- `expect_or_fail` on every rule, so one bad row stops the business.
- Dropping rows with no quarantine and nobody reviewing the numbers.

**Interviewer follow-up:** *Which expectation action would you use for "order_id is not null", "channel is known" and "totals reconcile with the source"?*

**Answer:**

- **Null `order_id`:** drop (or quarantine). A row with no key cannot be merged, but the rest of the batch is fine.
- **Unknown channel:** warn with `expect`. A new channel is more likely a business change than bad data, and the numbers will show it.
- **Totals match the source:** this is a check on the whole batch, not on a row. So it belongs in a gate before gold is published, which fails the update or blocks publishing. It is not a row expectation.

**Interviewer follow-up:** *You changed the logic of a streaming table. Why don't old rows reflect the change?*

**Answer:** A streaming table processes each input row once. Changing the query affects only rows processed from now on. To apply the new logic to history, run a **full refresh** of that table.

This processes all input from the source again, so the source must still have it. Or backfill certain ranges with a one-time flow. Materialized views behave differently: they recalculate to match the current definition.

---

### Q33. What does Unity Catalog give you, and how does it change governance now that Purview data governance is retiring?

> **The idea:** Governance answers who owns data, who can read it and where it goes. Unity Catalog keeps those answers in one place.

**Short answer:** **Unity Catalog** gives:

- one naming system (`catalog.schema.object`) across workspaces,
- access control with `GRANT`,
- **ABAC** (access rules based on tags) with governed tags, row filters and column masks (GA 2026-04-28). It has a breaking change: policies on views now run as the **session user**,
- **managed tables** with predictive optimization,
- storage access through **storage credentials** backed by managed identities,
- automatic **column-level lineage**,
- audit and lineage **system tables**,
- access for other engines with credential vending (short-lived keys).

**Purview's Unified Catalog and Data Map are retiring** (end of support 2027-11-12). The long-term answers are UC lineage, the Fabric **OneLake catalog** and **OpenLineage**.

**Full answer:**

**OmniRetail's month-4 crisis:** the old Hive metastore held about 1,400 tables. Rekha asked three questions for the privacy register: which tables hold customer email addresses, who can read them, and which dashboards and models use them?

Nobody could answer within a week. The owner of each table was whatever service account had created it. Access was given on the storage account, so "who can read" meant 63 people and 11 service accounts. Lineage existed only in people's heads.

```mermaid
flowchart TB
  M["Unity Catalog metastore<br/>one per region"] --> C["Catalog omni"]
  C --> S1["Schema bronze"]
  C --> S2["Schema silver"]
  C --> S3["Schema gold"]
  S3 --> T["fact_sales<br/>owner: sales-data team"]
  S2 --> V["Volume landing files"]
  M --> EL["External location<br/>stomnilakeprod"]
  EL --> SC["Storage credential<br/>access connector managed identity"]
  M --> ST["System tables<br/>lineage, audit, billing"]
```

What you set up, in SQL:

```sql
-- Groups, not people. Owners are groups too.
ALTER TABLE omni.gold.fact_sales OWNER TO `sales-data-owners`;
GRANT USE CATALOG ON CATALOG omni TO `analysts`;
GRANT USE SCHEMA, SELECT ON SCHEMA omni.gold TO `analysts`;
GRANT SELECT ON TABLE omni.silver.products TO `chatbot-pipeline-sp`;

-- Tag sensitive columns, then let one ABAC policy protect every tagged column
ALTER TABLE omni.silver.products ALTER COLUMN cost_price SET TAGS ('sensitivity' = 'commercial');
-- Who reads silver.products? Column-level lineage, from the system tables (rolling 395 days)
SELECT DISTINCT target_table_full_name, entity_type, created_by
FROM system.access.table_lineage
WHERE source_table_full_name = 'omni.silver.products'
  AND event_date >= current_date() - INTERVAL 30 DAYS;
```

**Where governance lives after the Purview change:**

| Need | Before | Long-term answer |
|---|---|---|
| Lineage inside Databricks | Purview scans | Unity Catalog lineage (automatic, column level) |
| Governance of Fabric items | Purview Unified Catalog | Fabric **OneLake catalog** (domains, endorsement, governance insights) |
| Lineage across other tools (Airflow, dbt, custom jobs) | Purview push lineage | **OpenLineage** events; UC external lineage (Public Preview) for outside systems |
| Classification, labels, DLP, audit | Purview | Purview **security and compliance**, which is not retiring |

So Rekha's plan was:

- Unity Catalog is the main record for the lakehouse,
- the OneLake catalog for Fabric items,
- OpenLineage for orchestrators and dbt,
- no new work in Purview Data Map, which new customers cannot use anyway.

> 🔗 **Deep dive:** [Chapter 8](#de-quality-governance) covers the governance migration; the Enterprise Architecture track explains why governance matters in [classification and lineage](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree).

**What great candidates add:**
- **Managed tables** are the default and recommended type: Databricks manages layout, predictive optimization and file cleanup, and external engines get access through credential vending, not path access. External tables remain for data other systems must write directly.
- The ABAC breaking change matters when you move views. Before, a view could show data because its **owner** was allowed to see it. Now it checks the rules for the **user who runs the query**. Test dashboards built on views before and after.

**Red flags:**
- Granting to individual users instead of groups.
- "Unity Catalog is just a Hive metastore."
- Planning a new Purview Data Map rollout in 2027.

**Interviewer follow-up:** *An analyst can see `cost_price` through a view, even though the column is masked on the table. How?*

**Answer:** Before ABAC became GA, access through a view could be checked as the view owner. So a view made by someone with access showed the data to all its readers. With ABAC GA (2026-04-28), policies on views over ABAC-protected tables run as the session user, which closes that gap.

But column masks set on tables in older ways, or views built on unprotected copies, can still leak. I would check:

1. Is the mask an ABAC policy or an old column mask?
2. Does the view read the protected table or a copy?
3. Where is every copy of the column? (Use lineage to find them.)

**Interviewer follow-up:** *How do you find out who owns a table and what breaks if you change it?*

**Answer:** The owner is a property in Unity Catalog (and should be a group). Tags and comments hold the business owner and the contract. To see what would break, use lineage.

The lineage screen, or `system.access.table_lineage` and `column_lineage`, lists the tables, notebooks, jobs and dashboards that read it in the stored time window. Impact analysis (Beta) summarises this. For readers outside Databricks (a Fabric report, a SaaS export), OpenLineage events or the external lineage API fill the gap.

So a change review can list every user of the data before anyone changes a column.

---
## Warehouses and transformation

### Q34. How do Snowflake micro-partitions and pruning work, and how do they compare with Delta's data skipping?

> **The idea:** Both systems keep small statistics about each block or file. A query skips blocks that can't contain what it needs.

**Short answer:** Snowflake stores tables as **micro-partitions**. These are small column-based blocks that never change, created **automatically** in the order data is loaded. The docs say each is roughly 50 MB to 500 MB before compression; check the current docs.

For each block, Snowflake keeps the **min and max** of each column, plus counts of distinct values and nulls. The optimiser **prunes** (skips) blocks whose ranges cannot match the filter. This works well when data is **naturally ordered** by the filter column.

It fails when values are spread everywhere. Then a **clustering key** helps, kept up by the **Automatic Clustering** service, which you pay for. The Delta equivalent is file statistics plus liquid clustering.

**Full answer:**

The comparison: a warehouse of numbered boxes. Each box has a label with the lowest and highest order date inside. To find December orders, you read the labels and open only boxes whose range includes December. If boxes were packed randomly, every label says "January to December", and you open them all.

**OmniRetail's month-5 crisis, part one:** the UK finance team had a Snowflake account. It came two years earlier with a UK online retailer the company bought. It held a copy of `fact_sales`, loaded from a nightly export sorted by `order_id`.

Its busiest report filtered with `TO_CHAR(order_date, 'YYYY-MM') = '2026-10'`. This hid the column from the micro-partition statistics. Queries filtering on `store_key` also scanned almost every micro-partition, because of the load order.

So thirty refreshes a day were thirty full scans. People answered the "slow dashboard" with a bigger warehouse, and that is how spending starts to climb.

```mermaid
flowchart LR
  Q["WHERE order_date = 2026-12-01<br/>AND store_key = 9001"] --> MD["Metadata service<br/>min and max per column<br/>per micro-partition"]
  MD --> P1["MP 1, dates Nov 28 to Nov 30<br/>pruned"]
  MD --> P2["MP 2, dates Dec 1 to Dec 1<br/>scanned"]
  MD --> P3["MP 3, dates Dec 1 to Dec 2<br/>scanned"]
  MD --> P4["MP 4, dates Dec 3 to Dec 4<br/>pruned"]
```

```sql
-- Snowflake SQL, shape only: check syntax and costs in the current Snowflake docs
-- How well is the table clustered on the columns we filter by?
SELECT SYSTEM$CLUSTERING_INFORMATION('OMNI.GOLD.FACT_SALES', '(ORDER_DATE, STORE_KEY)');

-- Define a clustering key; Automatic Clustering maintains it in the background (billed)
ALTER TABLE OMNI.GOLD.FACT_SALES CLUSTER BY (ORDER_DATE, STORE_KEY);

-- Pruning is visible in the query profile: "Partitions scanned" vs "Partitions total"
```

| Concept | Snowflake | Delta on Databricks |
|---|---|---|
| Storage unit | Micro-partition, created automatically | Parquet file, sized by writes, optimized writes and OPTIMIZE |
| Statistics | Per column per micro-partition, in the metadata service | Per column per file, in the Delta log (first 32 columns by default) |
| Skipping | Pruning at compile time | Data skipping at planning time |
| Improving layout | Clustering key + Automatic Clustering (serverless, billed) | Liquid clustering + OPTIMIZE or predictive optimization |
| Point lookups | Search optimization service (edition-dependent; check the docs) | Bloom filter indexes are legacy; clustering on the key is the usual answer |

> 🔗 **Deep dive:** [Chapter 6 · Snowflake, Databricks SQL and Fabric: warehouse architecture and tuning](#de-warehouse-showdown) compares the three engines' storage and pruning in detail.

**What great candidates add:**
- Clustering is a **cost against benefit decision** on both platforms. Automatic Clustering and OPTIMIZE both use paid compute. Cluster tables that are large, often queried with narrow filters, and not naturally ordered.
- Snowflake has Iceberg tables (GA since 2024-06-10, with Iceberg v3 GA on 2026-05-07) and Horizon has an Iceberg REST catalog. So choosing Snowflake or Databricks no longer forces one storage format.


**Red flags:**
- "Snowflake has no indexes, so you can't tune it."
- "Add a clustering key to every table."
- Fixing slow queries only by resizing the warehouse.

**Interviewer follow-up:** *A query scans 98% of partitions despite a date filter. What do you check first?*

**Answer:**

1. The query profile: "partitions scanned" against "total" confirms the scan.
2. The filter: is the date column inside a function, or compared with a text value?
3. The data: `SYSTEM$CLUSTERING_INFORMATION` on the date column shows how much the blocks overlap. If the table was loaded out of date order (backfills, a sort by `order_id`), every micro-partition covers many dates.

Fix the filter first. If the layout is the problem, sort it once by date (an ordered `INSERT OVERWRITE` or CTAS). Add a clustering key only if new loads will keep mixing it up.

**Interviewer follow-up:** *What is the Delta equivalent of "Partitions scanned vs total"?*

**Answer:** In the Databricks query profile, the scan step shows files and bytes read against files skipped. `EXPLAIN` shows the filters pushed down. For a whole table, `DESCRIBE DETAIL` gives the file count.

Comparing bytes read with table size for each query shows how well skipping works. The fix is also similar: liquid clustering on the filter columns instead of a Snowflake clustering key.

---

### Q35. How does Snowpipe ingest data, and how does it compare with Snowpipe Streaming, COPY INTO and Auto Loader?

> **The idea:** These tools all move new data into tables. They differ in whether they load files or rows, and when they run.

**Short answer:** **Snowpipe** is Snowflake's **serverless, continuous file loading**. A `PIPE` wraps a `COPY INTO`. An **event notification** (on Azure, Event Grid and a storage queue) tells it when files arrive, so they load within about a minute.

It records each loaded file, which stops double loading within a certain history period. **Snowpipe Streaming** loads **rows** through an SDK or REST API. Its high-performance design became GA on Azure on 2025-11-05, with up to 10 GB/s per table and usually under 10 seconds before you can query.

**`COPY INTO`** is the batch version. The Databricks equivalents are **Auto Loader** and Structured Streaming.

**Full answer:**

The comparison: with `COPY INTO`, you drive to the depot to collect a batch of parcels when you choose. Snowpipe is a delivery driver who gets a phone call each time a parcel arrives at the depot, and then brings it. Snowpipe Streaming is an air tube: single letters, no parcels, almost instant.

```mermaid
sequenceDiagram
  participant P as Partner extract
  participant ST as Azure Blob or ADLS stage
  participant EG as Azure Event Grid
  participant SP as Snowpipe
  participant T as RAW.PARTNER_RETURNS
  P->>ST: Write returns_2026-12-01.json
  ST->>EG: BlobCreated event
  EG->>SP: Notification through the storage queue
  SP->>ST: Read the new file
  SP->>T: COPY INTO, serverless compute
  Note over SP,T: Load metadata remembers the file to skip duplicates
```

```sql
-- Snowflake SQL, shape only. The pipe needs a notification integration for Azure
-- Event Grid and a storage queue; check names, parameters and privileges in the current docs.
CREATE PIPE raw.partner_returns_pipe
  AUTO_INGEST = TRUE
  INTEGRATION = 'OMNI_AZURE_EVENTS'
AS
COPY INTO raw.partner_returns
FROM @raw.partner_landing/returns/
FILE_FORMAT = (TYPE = JSON);
```

| | `COPY INTO` (batch) | Snowpipe | Snowpipe Streaming | Auto Loader (Databricks) |
|---|---|---|---|---|
| Unit | Files | Files | Rows | Files |
| Compute | Your warehouse | Serverless | Serverless | Your job or serverless compute |
| Trigger | You run it | Event notification or REST call | Client SDK or REST API | Listing or file events |
| Typical latency | Per schedule | About a minute | Seconds | Per trigger, seconds to minutes |
| Dedup | Load metadata per file | Load metadata per file | Offset tokens per channel | Checkpoint of processed files |
| Good for | Bulk and backfills | Steady file drops | Event and IoT streams | Steady file drops into Delta |

**What great candidates add:**
- File size matters for the cost of Snowpipe, as for Auto Loader. Thousands of tiny files cost more extra work than fewer files of tens to hundreds of megabytes. Check Snowflake's current sizing advice.
- Snowpipe remembers loaded files only for a limited time. Loading a file with the same name after that can create duplicate data. So make later models safe to run again anyway.

**Red flags:**
- "Snowpipe is real-time streaming."
- Running `COPY INTO` every minute on an always-on warehouse to imitate Snowpipe.
- No duplicate handling because "Snowpipe deduplicates".

**Interviewer follow-up:** *Files arrive but nothing loads. Where do you look?*

**Answer:** Check each step in the chain:

1. Did the storage account send the event? (Check the Event Grid subscription and its filters.)
2. Did the message reach the storage queue?
3. Does the notification integration have permission to read the queue? (The consent and role for Snowflake's service principal.)
4. Is the pipe running? (`SYSTEM$PIPE_STATUS`)
5. Did the `COPY` itself fail on file format? The copy history shows this.

Most failures are permissions or event filters, not Snowpipe.

**Interviewer follow-up:** *When would you choose Snowpipe Streaming over Snowpipe?*

**Answer:** When data starts as **events**, not files: till sales, website clicks, IoT sensors. Writing events to files only to load them adds delay and many small files. Snowpipe Streaming takes rows directly from an SDK or a Kafka connector and makes them ready to query within seconds. If the sender only writes files, Snowpipe is simpler.

---

### Q36. An XL warehouse was left running and the compute bill hit $60K a month. How do you size, scale and control warehouses?

> **The idea:** Size, cluster count and idle time are three separate controls. A warehouse that keeps running with no work still costs money.

**Short answer:** Choose size for **how hard the queries are**. Add more clusters for **many users at once**. And **stop paying when idle**.

- A bigger Snowflake warehouse helps big joins and queries that **spill to remote storage** (run out of memory and use slow storage). Each size roughly doubles compute and credit rate (check the docs). **Multi-cluster** warehouses handle queues.
- Databricks SQL warehouses (always Photon) have a size and a minimum and maximum **cluster count**. **Serverless** is recommended.
- To control cost, use **short auto-suspend**, **statement timeouts**, **budgets or resource monitors**, **separate tagged warehouses per type of work**, and **query tuning first**. A query that skips data on a Small warehouse beats a full scan on an XL.

**Full answer:**

**OmniRetail's month-5 crisis:** Seema, the FinOps analyst, showed that monthly compute had grown from about $22K to about **$60K** (the story's illustrative figures), with six causes. The three biggest:

- 31 scheduled Databricks jobs ran on **all-purpose clusters**, which cost more per unit than job compute, because "that's the cluster the notebook was attached to" ($17K).
- A UK finance analyst had made a Snowflake warehouse **X-Large** for the month-end close and left auto-suspend off. It ran mostly idle for two months ($14K).
- Dashboards ran full scans because skipping failed ($9K, Q34).

The rest: Fabric scaled from F64 to F128 after throttling ($8K, Q37), idle development SQL warehouses ($5K) and $7K of planned work. The quick fixes in the first week brought the monthly rate to about $27K.

> **Interviewer:** "The X-Large warehouse was mostly idle. Would a Small one solve it?"
>
> **Candidate:** "It would do nothing for less money. I want to pay nothing when it does nothing, so I start with auto-suspend."

**Scale up or scale out?**

```mermaid
flowchart TB
  S["Slow queries or queueing?"] --> Q{"What does the profile show?"}
  Q -->|"one query slow, spills,<br/>huge join or sort"| U["Scale up one size<br/>after tuning the query"]
  Q -->|"queries wait in a queue,<br/>each is fast once started"| O["Scale out:<br/>more clusters, min 1, max N"]
  Q -->|"full scans, little pruning"| T["Fix the query and layout<br/>before any resize"]
  Q -->|"idle most of the day"| A["Shorter auto-stop<br/>or serverless"]
```

```sql
-- Snowflake, shape only: check parameters and edition requirements in the current docs
ALTER WAREHOUSE BI_WH SET
  WAREHOUSE_SIZE = 'SMALL'
  AUTO_SUSPEND = 60                 -- seconds idle before suspending
  AUTO_RESUME = TRUE
  MIN_CLUSTER_COUNT = 1
  MAX_CLUSTER_COUNT = 3             -- multi-cluster for the 9 AM dashboard rush
  STATEMENT_TIMEOUT_IN_SECONDS = 900;

CREATE RESOURCE MONITOR bi_monthly WITH CREDIT_QUOTA = 1000
  TRIGGERS ON 80 PERCENT DO NOTIFY ON 100 PERCENT DO SUSPEND;
ALTER WAREHOUSE BI_WH SET RESOURCE_MONITOR = bi_monthly;
```

**What Seema and you changed:**

| Change | Effect |
|---|---|
| Auto-stop of 10 minutes on every warehouse; policy blocks disabling it | Idle cost gone |
| Separate warehouses for BI, data science and ad hoc, each tagged | Chargeback per team |
| Jobs moved to job compute or serverless jobs, enforced by cluster policies | Lower unit cost for scheduled work |
| Pruning fixes and liquid clustering on the dashboard tables | Smaller warehouses became enough |
| Budgets and alerts on the billing system tables | Overspend seen in days, not at month end |

> 🔗 **Deep dive:** [Chapter 6](#de-warehouse-showdown) tells the $60K story in full, and the cost "why" is in [Azure cost optimisation architecture](#az-cost) and [FinOps and cloud economics](#ea-finops).

**What great candidates add:**
- **Bigger can be cheaper.** Say an XL finishes a heavy job in a quarter of the time a Medium takes. Then it costs about the same and is free sooner. Measure cost per query, not size.
- **Spill to remote storage** in Snowflake's profile is the usual sign that a query needs a larger size (or a better query). A queue is the sign that it needs more clusters.

**Red flags:**
- "Scale up until it's fast."
- One shared warehouse for everyone, with no way to see who spends what.
- Turning off auto-suspend "because the first query of the day is slow".

**Interviewer follow-up:** *Anita complains that the first dashboard load at 7:00 AM is slow after auto-stop. What do you do?*

**Answer:** Use serverless SQL warehouses. They start in seconds, so auto-stop adds almost no delay. If serverless is not available, run a small warm-up query a few minutes before 7:00 AM.

Or keep a minimum running only during the morning, on a schedule. Also check that the dashboard uses cached results or ready-made gold totals, so the first load is cheap. Keeping a warehouse running all night to save a few seconds is the most expensive fix possible.

**Interviewer follow-up:** *How do you stop someone from creating another always-on XL warehouse?*

**Answer:** Use automatic limits, not emails asking people to be careful. Limit who can create warehouses. Use policies that set a maximum size and a maximum auto-stop.

Require cost tags. Send an alert for any warehouse that runs longer than N hours with no queries. Use the billing and query history system tables, or Snowflake's resource monitors and account usage views. Then make the right way easy. Offer a self-service request that creates a correctly set up warehouse in minutes.

---

### Q37. How does Microsoft Fabric capacity work: CUs, bursting, smoothing and throttling?

> **The idea:** Everyone shares one pool of compute. Heavy use is averaged over time, and too much of it leads to delays or refusals.

**Short answer:** Fabric compute is a **capacity** (a fixed amount of compute you buy), from F2 to **F8192**. The number is the **capacity units (CUs)**. All workspaces on it share it. Work can **burst** (use more than the size for a short time). Fabric then **smooths** the usage (spreads it over time):

- **interactive** work (a user is waiting) over 5 to 64 minutes,
- **background** work (Spark, pipelines, almost all Warehouse operations) over **24 hours**.

Extra use is carried forward. **Throttling** (slowing or refusing work) has stages:

- up to 10 minutes of future use: protected,
- 10–60 minutes: **new interactive jobs are delayed by 20 seconds**,
- 60 minutes to 24 hours: **new interactive jobs are rejected**,
- beyond 24 hours: **everything new is rejected**.

Jobs already running are never throttled.

**Full answer:**

The comparison: a mobile phone plan with a data limit that is averaged over time. You can stream a film all at once (bursting). The use is spread over the next day (smoothing). If you use far more than the limit, the network first slows you down, then refuses new streams, until your limit recovers.

**OmniRetail's month-5 review:** on the last working day of month 4, Anita's 7:00 AM dashboard on the F64 capacity failed with `CapacityLimitExceeded`. The overnight Warehouse loads did not fail. Fabric counts them as background work and spreads them over 24 hours.

But they used so much future capacity that new interactive Power BI requests were first delayed, then rejected.

The quick fix was to scale up to F128, and nobody scaled it back: $8K of the $60K bill. Nothing was "broken". One type of work had simply used up the capacity at the cost of another. For example, a load that ended long before breakfast can still be the reason why a dashboard doesn't open at 7:00.

The Chapter 6 decision put BI back on F64 (`fcomnibiprod`) and moved background loads out of the dashboard time.

```mermaid
stateDiagram-v2
  [*] --> Healthy
  Healthy --> OverageProtected: future use up to 10 min
  OverageProtected --> InteractiveDelay: 10 to 60 min used
  InteractiveDelay --> InteractiveRejected: 60 min to 24 h used
  InteractiveRejected --> AllRejected: over 24 h used
  AllRejected --> InteractiveRejected: burndown in idle time
  InteractiveRejected --> InteractiveDelay: burndown
  InteractiveDelay --> Healthy: burndown
  OverageProtected --> Healthy: burndown
```

| Lever | What it does | Trade-off |
|---|---|---|
| Separate capacities for BI and engineering | Spark can't starve reports | Two capacities to size and pay for |
| Schedule heavy background work at night | Smoothed usage lands in idle hours | Later data |
| Scale up the SKU temporarily | Ends throttling sooner | Higher cost while scaled |
| Pause and resume | Clears carryforward, but **bills** the accumulated usage | A spike in the bill |
| Capacity overage | Lets work continue, billed at a premium rate | Cost; check current availability |
| On-demand Billing for Spark (Autoscale Billing for Spark) | Spark is billed per use and **not** smoothed into the capacity | Separate spend to watch |
| Surge protection | Limits background work to protect interactive use | Background jobs may be rejected; check the current status |

**What great candidates add:**
- The **Fabric Capacity Metrics app** gives the proof. It shows CU use by item and operation, smoothing, carried-forward use and throttling events. Read it before you change any size.
- **F64** is also a licence limit. From F64 up, users with a free licence can view Power BI content. Below it, viewers need Pro or PPU. So choosing capacity size is partly a licence decision.

**Red flags:**
- "Fabric throttling means a job failed." (Running jobs are never throttled.)
- Sizing a capacity from peak minute usage, ignoring smoothing.
- Putting the CEO's reports and the data science team's Spark tests on one small capacity.

**Interviewer follow-up:** *Why were the overnight loads not throttled, while the reports were?*

**Answer:** Two reasons. First, jobs already running are never throttled, so the loads kept going. Second, the early throttling stages affect **new interactive** requests (delays, then rejections).

Background requests are only rejected in the last stage, after 24 hours of future capacity is used. Smoothing spread the loads' background use across the next 24 hours. This used up the spare capacity that the reports needed at 7:00 AM.

**Interviewer follow-up:** *Seema asks whether pausing the capacity overnight saves money. Does it?*

**Answer:** Pausing stops billing for the capacity while it is paused. So for a capacity that is idle at night, it can save money. But pausing charges all carried-forward use at once.

And while paused, nothing runs: no refreshes, no pipelines, and mirroring copying stops. It suits dev and test capacities on a schedule. For production, it is usually better to choose the right size and run background work in quiet hours.

---

### Q38. How do dbt incremental models work, and what goes wrong with them?

> **The idea:** An incremental model only processes new or changed rows. Its bugs usually come from deciding wrongly what is new.

**Short answer:** An **incremental model** builds the full table once. Later runs process **only new or changed rows**. To set it up:

- set `materialized='incremental'`,
- filter inside `{% if is_incremental() %}`,
- set a **`unique_key`** for upserts (update or insert),
- choose an **`incremental_strategy`** that your adapter supports (`append`, `merge`, `delete+insert`, `insert_overwrite`, `microbatch`).

`on_schema_change` handles new columns, and `--full-refresh` rebuilds everything. These are the usual bugs. A strict `>` filter misses **late data**. The batch has **duplicate keys**. There is **schema drift** (columns changing over time). Or logic changes affect only new rows.

**Full answer:**

The comparison: a diary you add to each evening instead of writing it again from page one. It works until someone tells you about something that happened last Tuesday. If you only write after the last entry, last Tuesday is never corrected.

```sql
-- models/gold/fct_daily_store_sales.sql
{{
  config(
    materialized = 'incremental',
    incremental_strategy = 'merge',
    unique_key = ['order_date', 'store_key'],
    on_schema_change = 'append_new_columns',
    liquid_clustered_by = ['order_date']        -- dbt-databricks option; shape only, check the adapter docs
  )
}}

with lines as (
  select * from {{ ref('silver_order_lines') }}
  {% if is_incremental() %}
    -- 3-day lookback: late lines and corrections for recent days are re-aggregated
    where order_date >= (select dateadd(day, -3, max(order_date)) from {{ this }})
  {% endif %}
)

select order_date,
       store_key,
       sum(net_amount)  as net_sales,
       count(*)         as order_lines,
       current_timestamp() as _dbt_updated_at
from lines
group by order_date, store_key
```

| Strategy | Use when | Watch out |
|---|---|---|
| `append` | Immutable events, no late updates | Duplicates on re-runs unless the source is exactly-once |
| `merge` | Rows can change; you have a reliable key | Duplicate keys in the batch; MERGE cost on huge targets |
| `delete+insert` | Replace all rows for the keys or dates in the batch | Two statements; check atomicity on your platform |
| `insert_overwrite` | Replace whole partitions or date slices | Needs a partition or slice concept on the target |
| `microbatch` | Large time-series with late data; batches retried independently | Needs an event-time column and a supported adapter and version |

**The dbt tools in 2026, briefly:**
- **dbt v2** became GA on 2026-09-16. It is the Rust engine earlier called Fusion. It comes as **"dbt"** (free, proprietary licence, so not open source) and **"dbt OSS"** (Apache 2.0). **dbt Core 1.12.8** is still maintained. Fivetran and dbt Labs completed their merger on 2026-06-01.
- The v2 adapter list includes Databricks and Snowflake but **not Microsoft Fabric**. For Fabric, you use dbt Core with the Microsoft-maintained **`dbt-fabric`** (a v1 adapter, Fabric Data Warehouse only) or **`dbt-fabricspark`** (Lakehouse). The **Fabric dbt job** (GA September 2026) runs dbt Core 1.11. Note that `dbt-fabric` supports Entra service principals but not managed identity. This matters for OmniRetail's no-secrets rule.
- Model **contracts** (since 1.5) check column names and types before the build. **Unit tests** (since 1.8) test SQL logic and should run in dev and CI, not production.

> 🔗 **Deep dive:** [Chapter 3](#de-adf-orchestration) covers running dbt from Lakeflow Jobs, Airflow and Fabric; [Chapter 8](#de-quality-governance) covers contracts and tests.

**What great candidates add:**
- **Lookback windows** are the cheap answer to late data. Process the last N days again on every run with `merge` or `insert_overwrite`, so corrections arrive automatically. Choose N from how late data really is.
- An incremental model is only correct if its **source is complete** for the window. If silver loads late, the gold run must wait for silver's freshness check, not only for the clock time.
- A logic change to an incremental model affects only rows processed after the change. Plan a `--full-refresh` (or a targeted backfill) as part of the change. Know how long it takes on the full history.

**Red flags:**
- `where updated_at > (select max(updated_at) from {{ this }})` with no lookback and no thought about late rows.
- `append` on data that can be corrected.
- Never running a full refresh in CI against a sample. Then the first full rebuild in production is also its first test.

**Interviewer follow-up:** *Finance corrects a store's sales for last week. Your incremental model has a 3-day lookback. What happens?*

**Answer:** The correction arrives in silver with an `order_date` eight days ago. That is outside the lookback, so the gold model never reads it again. Gold then disagrees with silver, and nobody is told. Options:

- filter on an **updated timestamp** (when the row changed) instead of the business date, and total again every date touched by changed rows,
- or run a longer lookback from time to time (for example 35 days, weekly),
- or start a targeted backfill for the affected dates when a correction event arrives.

If all else fails, the matching check before gold publish (Tier 1, Q16) finds the gap.

**Interviewer follow-up:** *Would you move OmniRetail to dbt v2 now?*

**Answer:** For the Databricks projects, it is a sensible plan. First upgrade to dbt Core 1.12. Then run the v2 parser in CI to find problems, use the autofix tool, and then switch.

For anything on Fabric Data Warehouse, not yet: v2's adapter list does not include Fabric. So those projects stay on dbt Core 1.x with `dbt-fabric`. I would also choose carefully between "dbt" (proprietary, more features) and "dbt OSS" (Apache 2.0).

They cannot share a Python environment, and the licence matters to the buying team.

---

## Rapid-fire round

Give the short answer, then add the reason without being asked. For example, after "scale out" the next question is nearly always "and why not up?"

| Question | One-line answer |
|---|---|
| 500 near-identical ADF pipelines? | One generic pipeline driven by `etl.ingestion_control`. |
| ForEach safety setting? | A bounded `batchCount`, one batch group at a time. |
| Tumbling window started in the past? | A backfill of every window; cap `maxConcurrency` and set an `endTime`. |
| Default shuffle partitions? | 200; AQE can coalesce down but not split up (except skewed joins). |
| One task out of 100 runs 20x longer? | Skew on the shuffle key; prove it with task metrics and a key count. |
| Two PySpark skew fixes? | Salting with a two-stage aggregation; isolate the hot key and broadcast. |
| Salt for a distinct count? | A hash of the counted column, not a random number. |
| AQE skew join helps with windows? | No: joins only. |
| Broadcast threshold? | 10 MB by default; -1 disables. |
| Small-file fixes on Databricks? | Optimized writes, auto compaction, OPTIMIZE or predictive optimization, liquid clustering. |
| Delta concurrency model? | Optimistic: commit N+1 or check conflicts and retry. |
| ZORDER status? | Legacy on Databricks; liquid clustering replaces it and partitioning. |
| Let Databricks choose keys? | `CLUSTER BY AUTO` on UC managed tables, DBR 15.4+. |
| Default VACUUM retention? | 7 days of files; 30 days of log. |
| Time travel as an audit archive? | No: design snapshot or history tables. |
| Watermark guarantees late data is dropped? | No: within the threshold is kept; later may or may not be dropped. |
| Auto Loader remembers files where? | RocksDB in the checkpoint; exactly-once into Delta. |
| DLT is now called? | Lakeflow Spark Declarative Pipelines; `from pyspark import pipelines as dp`. |
| ABAC breaking change? | Policies on views evaluate as the session user. |
| Purview data governance end of support? | 2027-11-12; move to UC lineage, the OneLake catalog and OpenLineage. |
| Snowpipe Streaming high-performance on Azure? | GA 2025-11-05, up to 10 GB/s per table. |
| Queueing or spilling: scale out or up? | Queueing: out. Spilling: up, after tuning. |
| Fabric SKUs? | F2 to F8192. |
| Background smoothing window in Fabric? | 24 hours. |
| dbt v2 adapters include Fabric? | No; use dbt Core with `dbt-fabric` or `dbt-fabricspark`. |
| Incremental model and late data? | A lookback window with `merge` or `insert_overwrite`. |

## Where to go next

- [Tier 1](#de-interview-tier1) covers ETL vs ELT, batch vs streaming, medallion, idempotency and MERGE. It covers SCD, star schemas, watermark loads, CDC basics and ADF components. It also covers integration runtimes, triggers, Parquet vs Delta, partitioning and data quality.
- [Tier 3](#de-interview-tier3): CDC at scale, platform trade-offs, vector sync and data FinOps.
- [The OmniRetail Data story](#de-story) and the [cheat sheet](#de-cheatsheet).
- Chapters: [ELT and medallion](#de-elt-medallion), [connecting operational databases](#de-oltp-ingestion), [ADF and orchestration](#de-adf-orchestration), [Spark internals](#de-spark-internals), [Delta and streaming](#de-delta-streaming), [warehouses](#de-warehouse-showdown), [vector pipelines](#de-vector-pipelines), [quality, governance and FinOps](#de-quality-governance).
- Related tracks: [System Design: data pipelines](#sd-data-pipelines). [Messaging: Kafka and Event Hubs](#messaging-kafka). [Messaging: delivery and idempotency](#messaging-delivery). [Databases: execution plans](#db-execution-plans). [Enterprise Architecture: data and AI governance](#ea-data-ai). [Enterprise Architecture: FinOps](#ea-finops). [Azure: cost optimisation](#az-cost). [Security: managed identities](#sec-managed-identity).

## Summary

- Use one pipeline and a control table instead of hundreds of copies.
- Skew happens because every row with the same key goes to the same partition.
- Time travel isn't an archive. VACUUM removes the old files it needs.
- A streaming watermark says how late data may arrive.
- Control cost by sizing for the query, adding clusters for users and stopping idle compute.

## Sources

- Apache Spark news and release notes (4.0.0 to 4.3.0): https://spark.apache.org/news/index.html
- Apache Spark, performance tuning and AQE: https://spark.apache.org/docs/latest/sql-performance-tuning.html
- Apache Spark, configuration: https://spark.apache.org/docs/latest/configuration.html
- Apache Spark, Structured Streaming programming guide: https://spark.apache.org/docs/latest/streaming/
- Delta Lake releases: https://github.com/delta-io/delta/releases
- Delta Lake protocol: https://github.com/delta-io/delta/blob/master/PROTOCOL.md
- Azure Databricks, liquid clustering: https://learn.microsoft.com/en-us/azure/databricks/tables/clustering
- Azure Databricks, predictive optimization: https://learn.microsoft.com/en-us/azure/databricks/optimizations/predictive-optimization
- Azure Databricks, OPTIMIZE: https://learn.microsoft.com/en-us/azure/databricks/tables/operations/optimize
- Azure Databricks, VACUUM: https://learn.microsoft.com/en-us/azure/databricks/tables/operations/vacuum
- Azure Databricks, file size tuning: https://learn.microsoft.com/en-us/azure/databricks/tables/tune-file-size
- Azure Databricks, deletion vectors: https://learn.microsoft.com/en-us/azure/databricks/tables/features/deletion-vectors
- Azure Databricks, Photon: https://learn.microsoft.com/en-us/azure/databricks/compute/photon
- Azure Databricks, Auto Loader: https://learn.microsoft.com/en-us/azure/databricks/ingestion/cloud-object-storage/auto-loader/
- Azure Databricks, Lakeflow pipelines: https://learn.microsoft.com/en-us/azure/databricks/ldp/
- Databricks, pipeline expectations: https://docs.databricks.com/aws/en/ldp/expectations
- Databricks, watermarks: https://docs.databricks.com/aws/en/structured-streaming/watermarks
- Databricks, Structured Streaming with Delta: https://docs.databricks.com/aws/en/structured-streaming/delta-lake
- Azure Databricks, Unity Catalog lineage: https://learn.microsoft.com/en-us/azure/databricks/data-governance/unity-catalog/data-lineage
- Azure Databricks, ABAC: https://learn.microsoft.com/en-us/azure/databricks/data-governance/unity-catalog/abac/
- Azure Databricks, release notes April 2026 (ABAC GA): https://learn.microsoft.com/en-us/azure/databricks/release-notes/product/2026/april
- Azure Databricks, managed tables: https://learn.microsoft.com/en-us/azure/databricks/tables/managed
- Azure Data Factory introduction: https://learn.microsoft.com/en-us/azure/data-factory/introduction
- Fabric Data Factory compared with Azure Data Factory: https://learn.microsoft.com/en-us/fabric/data-factory/compare-fabric-data-factory-and-azure-data-factory
- Fabric, licences and SKUs: https://learn.microsoft.com/en-us/fabric/enterprise/licenses
- Fabric, throttling: https://learn.microsoft.com/en-us/fabric/enterprise/throttling
- Fabric, on-demand billing: https://learn.microsoft.com/en-us/fabric/enterprise/on-demand-billing
- Microsoft Purview data governance retirement announcement: https://learn.microsoft.com/en-us/partner-center/announcements/2026-november
- Fabric OneLake catalog, govern: https://learn.microsoft.com/en-us/fabric/governance/onelake-catalog-govern
- OpenLineage: https://openlineage.io/docs/
- Airflow supported versions: https://airflow.apache.org/docs/apache-airflow/stable/installation/supported-versions.html
- Snowflake, Iceberg tables: https://docs.snowflake.com/en/user-guide/tables-iceberg
- Snowflake, Snowpipe Streaming high-performance architecture on Azure: https://docs.snowflake.com/en/release-notes/2025/other/2025-11-05-snowpipe-streaming-azure-ga
- Snowflake, Dynamic Tables: https://docs.snowflake.com/en/release-notes/2024/other/2024-04-29-dynamic-tables
- Snowflake documentation for micro-partitions, clustering, Snowpipe and virtual warehouses: https://docs.snowflake.com/
- dbt v2 GA: https://docs.getdbt.com/blog/dbt-v2-is-ga
- dbt supported data platforms: https://docs.getdbt.com/docs/supported-data-platforms
- dbt model contracts: https://docs.getdbt.com/docs/mesh/govern/model-contracts
- dbt unit tests: https://docs.getdbt.com/docs/build/unit-tests
- Fabric dbt job: https://learn.microsoft.com/en-us/fabric/data-factory/dbt-job-overview
- dbt-fabric on PyPI: https://pypi.org/project/dbt-fabric/
