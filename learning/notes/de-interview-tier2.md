---
title: Interview bank · Tier 2, metadata-driven ADF, Spark skew, liquid clustering and warehouses
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: Twenty-two applied data engineering questions, from metadata-driven ADF and tumbling window backfills to Spark shuffle, skew and salting, AQE, spill, OOM, small files, broadcast joins, Catalyst, the Delta log, liquid clustering, VACUUM, streaming watermarks, Auto Loader, Lakeflow pipelines, Unity Catalog, Snowflake micro-partitions, Snowpipe, warehouse sizing, Fabric capacity and dbt incremental models, each with an OmniRetail answer, PySpark code and interviewer follow-ups.
---

## In short

This is part 2 of the Data Engineering and Data Platforms interview bank: **Q17–Q38**. Tier 1 asked "do you know how a pipeline loads data correctly?" Tier 2 asks the harder question: **can you run a data platform at scale, and fix it when it is slow, expensive or wrong?** These are the questions where senior engineers either show they have read a Spark UI at 3 a.m. or reveal that they have only read about Spark.

The questions cover:

- orchestration at scale: metadata-driven ADF with one control table instead of 500 pipelines, and tumbling window backfills that don't flatten the source;
- Spark performance: shuffle, **skew and salting**, AQE, spill, OOM, small files, broadcast joins and Catalyst;
- Delta Lake and streaming: the transaction log and concurrency, **liquid clustering vs ZORDER**, VACUUM and time travel, streaming watermarks, Auto Loader, and Lakeflow pipelines with expectations;
- governance: Unity Catalog, ABAC and lineage now that Purview data governance is retiring;
- warehouses and transformation: Snowflake micro-partitions and Snowpipe, warehouse sizing, Fabric capacity, and dbt incremental models.

> **Aha!** In Tier 2, every good answer names **evidence** and **a lever**. The evidence is what you saw: the Spark UI task summary, the query profile, the capacity metrics, `DESCRIBE HISTORY`. The lever is the specific setting or rewrite that changes it. "Spark is slow, so we added nodes" scores little. "The stage's max task read 243 GB of shuffle while the median read 3.9 GB, so it was skew on one key, and we salted that key" scores well.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Evidence first** | You say which screen, metric or system table you would read before you change anything. |
| **Mechanism** | You can explain what Spark, Delta or the warehouse does underneath: shuffle files, log commits, micro-partition pruning, capacity smoothing. |
| **Two fixes, ranked** | You give a quick mitigation and a structural fix, and say which you would ship first. |
| **Currency** | You know what changed: Spark 4.3, liquid clustering replacing ZORDER, Lakeflow pipelines, Airflow 2 end of life, Purview governance retiring. |
| **Cost awareness** | You can say what each fix costs in compute, storage or engineering time. |

### The answer framework

Same five beats as [Tier 1](#de-interview-tier1), with evidence and a lever on every step:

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

> **Try this yourself:** for each question, answer the interviewer follow-ups first, before reading the full answer. If you can handle the follow-ups, you own the topic. If you can't, the full answer tells you which mechanism you were missing.

---

## Orchestration at scale

### Q17. OmniRetail has 500 hard-coded ADF pipelines, one per source table. How would you redesign this as a metadata-driven framework?

**Short answer:** Replace 500 copies of the same logic with **one parameterised pipeline driven by a control table**. `etl.ingestion_control` holds one row per source table: source name and object, load pattern (`full`, `watermark`, `change_tracking`, `cdc` or `logical_replication`), key and watermark columns, target table, integration runtime, batch group, priority, owner and an `enabled` flag. A master pipeline **looks up** the rows, a **ForEach** fans out with a bounded batch count, a **Switch** on the load pattern calls a generic **child pipeline**, and every run writes a **run log**. Adding a table becomes a reviewed `INSERT`, not a new pipeline. The same pattern works in Fabric Data Factory.

**Full answer:**

**OmniRetail's month-2 crisis:** over the years, every new source table got its own ADF pipeline, copied from the last one and edited by hand. By month 2 there were 500 of them. A change to the bronze folder layout meant editing 500 pipelines; a security review found 37 different ways of connecting to the same Azure SQL database; and nobody could answer "which tables load hourly?" without opening every pipeline. None of the authors had done anything wrong; there had simply never been a framework to follow.

The analogy: instead of 500 hand-written letters, you write one letter template and a mailing list. Changing the letter changes all 500; adding a recipient is one new row on the list.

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

`logical_replication` rows (the PostgreSQL loyalty tables) are listed in the control table but streamed by Debezium into Event Hubs, not copied by ADF.

The control table, in Azure SQL (trimmed; [Chapter 3](#de-adf-orchestration) has the full definition with its check constraints):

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

**Protecting the sources.** A ForEach with a batch count of 20 could send 20 parallel copies to Umesh's Azure SQL database at once. The master therefore runs one `batch_group` at a time and orders rows by priority; on ADF, the simplest enforcement is one trigger and ForEach per batch group, each with a batch count agreed with the DBA. Linked services are **parameterised** by source system and authenticate with the factory's managed identity, so 37 connection styles become one per system.

> 🔗 **Deep dive:** [Chapter 3 · Azure Data Factory deep dive and choosing an orchestrator](#de-adf-orchestration) builds the full framework, its CI/CD and its Fabric version.

**What great candidates add:**
- The control table is **configuration as data**, so it needs the same discipline as code: changes go through a pull request that inserts or updates rows via a migration script, with a reviewer, not ad hoc edits in production.
- A **run log** (`etl.run_log`: run ID, source name, window, rows read, rows written, status, error) is what makes 500 loads observable. Alert on "no successful run in N hours" per table, not just on failures.
- Data contracts plug in naturally: a `contract_version` column links each source table to its agreed schema, so a schema check can run before the copy.

**Red flags:**
- A metadata framework with no run log, so failures disappear into one generic pipeline.
- Putting SQL statements or business logic into the control table as free text.
- `isSequential: false` with no batch count, hammering every source at once.

**Interviewer follow-up:** *Isn't a metadata-driven framework just hiding complexity in a table where nobody can see it?*

**Answer:** It can be, if it is built badly. Done well, it moves complexity from 500 places to one place you can test. The guard rails: the control table lives in Git as migration scripts; the generic pipeline has unit-style tests against a test source for each load type; every run logs which control row it used; and the framework stays small, five load patterns, not thirty. When a source truly needs special logic, it gets its own pipeline and an `enabled = 0` row explaining why. That exception list should be short and visible.

**Interviewer follow-up:** *A team asks to add a table. Walk me through the change.*

**Answer:** They open a pull request with one `INSERT` into `etl.ingestion_control` (with owner, load pattern, key and watermark columns, and batch group) and, if needed, a data contract file. CI validates the row against rules (watermark column present for watermark loads, key columns present for anything but full loads, target table follows the naming standard) and runs a dry-run copy of the first 1,000 rows in the test environment. After approval, the deployment runs the migration in production. No ADF JSON changes, no new pipeline, no new linked service.

---

### Q18. A new tumbling window trigger caused a "backfill storm". What happened, and how do you run large backfills safely?

**Short answer:** A tumbling window trigger with a **start time in the past** creates one window per interval since then and starts running them on publish, up to **`maxConcurrency`** at a time. Six months of hourly windows is about 4,300 runs per trigger; with high concurrency on many triggers, thousands of copies hit production at once and normal loads queue behind them. Run backfills **deliberately**: a separate pipeline with low concurrency and an end time, **larger windows**, reading **from bronze or a copy, not production**, in quiet hours. And alert on failed and missing runs, so a 2 a.m. failure is never found at 7 a.m.

**Full answer:**

**OmniRetail's month-2 incident:** the loyalty team asked for six months of points history to be reloaded. A contractor did what the template allowed. Each of the 64 loyalty pipelines had an hourly tumbling window trigger with `maxConcurrency` set to 50 "for speed", and the contractor moved each start time back 180 days. Each trigger now owed about 4,300 hourly windows, and 64 triggers times 50 meant up to **3,200 concurrent runs**, every one opening a connection to the loyalty database on Azure Database for PostgreSQL flexible server. Connections ran out, CPU pinned, in-store loyalty redemption timed out at 10:35, and Umesh disabled all 64 triggers at 10:52. The day before, at 02:14, Windows Update had restarted both nodes of `shir-dc-columbus`; nineteen ERP copies failed, but each pipeline's "log on failure" step succeeded, so ADF reported the runs as Succeeded, no alert fired, and Shubhangi's dashboard loaded at 7:00 AM with day-old numbers.

The system allowed this: a past start time is a legitimate feature, the template set `maxConcurrency` to 50, nobody reviewed trigger changes, and the error-handling step turned failures into successes. The fix was to the system, not the contractor.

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
  Umesh disables all 64 triggers :milestone, m1, 10:52, 0m
```

**The safe backfill design:**

| Decision | Bad version | Safe version |
|---|---|---|
| Where to read | Production Azure SQL or PostgreSQL | bronze history, a readable secondary, or a one-off export |
| Window size | Hourly, like the live load | Daily or weekly for history, hourly only for recent days |
| Concurrency | High, "to be fast" | 2 to 4, agreed with the DBA, outside trading hours |
| Order | Any | Self-dependency if later windows depend on earlier ones (SCD, running totals) |
| Separation | Same trigger as the live load | A separate backfill pipeline and trigger, so live loads keep priority |
| Visibility | Discover it in the morning | A backlog metric and an alert on failed or missing windows |

> 🔗 **Deep dive:** [Chapter 3](#de-adf-orchestration) covers triggers, backfills and monitoring, and compares ADF with Airflow 3, whose backfills now run inside the scheduler and can be started and watched from the UI or API.

**What great candidates add:**
- A backfill is a **separate workload** with its own capacity budget. On Databricks, backfills run on job compute or serverless with their own budget policy, so they never compete with the live clusters.
- Prefer backfilling **downstream layers from bronze**. If bronze already holds the history, rebuilding silver and gold is a lakehouse job, and production is never touched.


**Red flags:**
- "We set `maxConcurrency` to the maximum to finish faster."
- Backfilling hourly windows directly from production during the day.
- Monitoring that depends on someone reading email.

**Interviewer follow-up:** *Half the backfill windows failed overnight. How do you re-run only those?*

**Answer:** Tumbling window runs are tracked per window, so in the monitoring view (or through the REST API or PowerShell) you can re-run the failed windows individually, and because each run receives its own window parameters and the load replaces that day's slice, re-running is idempotent. If many failed for one cause, I fix the cause first, then re-run in batches at the same low concurrency. I would not delete and recreate the trigger, which would lose the record of which windows succeeded.

**Interviewer follow-up:** *Umesh says, "No backfills on my database, ever." Can you still backfill a year of orders?*

**Answer:** Yes. Options, cheapest for him first: if bronze already holds the raw history, backfill silver and gold entirely in the lake. If not, take a one-off copy from a readable secondary or a point-in-time restore of the database into a separate server, and backfill from that copy. For the on-premises ERP, a database backup restored to a staging server serves the same purpose. The principle: history comes from a copy, live changes come from CDC, and production only ever serves the CDC reader.

---
## Spark performance: the four killers and their friends

### Q19. What is a shuffle in Spark, and why is it usually the most expensive part of a job?

**Short answer:** A **shuffle** redistributes rows across the cluster so that all rows with the same key land in the same partition. Joins (other than broadcast joins), `groupBy`, `distinct`, windows and `repartition` need one. Upstream tasks hash their rows and **write shuffle files to local disk**; downstream tasks **fetch their slice over the network** from every upstream task. That costs serialisation, disk, network and a **stage boundary**, and it is where skew, spill and many OOMs are born. In a plan, a shuffle is an **Exchange** node.

**Full answer:**

The analogy: a post office sorting room. Every collection van (an upstream task) drops its letters into pigeonholes by postcode (hashing by key). Then each delivery round (a downstream task) collects its postcode's letters from every van's pigeonholes. If one postcode gets half the country's mail, one delivery round takes all night: that is skew.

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

**Narrow vs wide:** `filter`, `select` and `withColumn` are narrow: each output partition depends on one input partition, so they pipeline inside one stage with no data movement. Wide transformations need a shuffle.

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

The number of reduce-side partitions comes from `spark.sql.shuffle.partitions` (200 by default in open-source Spark). AQE then **coalesces** small post-shuffle partitions towards `spark.sql.adaptive.advisoryPartitionSizeInBytes` (64 MB by default), so too many partitions is mostly self-correcting. **Too few** is not: 5 TB across 200 partitions is 25 GB per task, which spills or fails. For very large shuffles, start with a higher partition count and let AQE coalesce down.

> 🔗 **Deep dive:** [Chapter 4 · Azure Databricks and Apache Spark internals](#de-spark-internals) walks the job, stage and task model and the Spark UI screen by screen.

**What great candidates add:**
- Shuffle files live on executor local disks. Losing an executor loses its shuffle output, which forces upstream tasks to re-run; that is why spot instance loss hurts shuffle-heavy jobs most.
- Photon and Fabric's Native Execution Engine make shuffles cheaper (vectorised, columnar), but they don't make **skewed** shuffles fair.


**Red flags:**
- "Spark moves data around automatically, so I don't worry about it."
- Calling `repartition()` before every write "to be safe", adding a shuffle for nothing.
- Never having opened the stage page of the Spark UI.

**Interviewer follow-up:** *Your job has five Exchange nodes. How do you decide which one to attack first?*

**Answer:** By bytes and time, not by count. In the SQL tab, each Exchange shows shuffle bytes written; in the stages tab, each stage shows duration and the distribution of shuffle read per task. I attack the Exchange with the most bytes, or the stage whose maximum task time is far above its median. Often the biggest win is removing an Exchange entirely: broadcasting a small dimension, or aggregating before a join.

**Interviewer follow-up:** *Why might lowering `spark.sql.shuffle.partitions` from 2,000 to 200 make a job slower?*

**Answer:** With a big shuffle, 200 partitions means each task handles ten times as much data. If that exceeds execution memory, tasks spill to disk or fail, and parallelism drops to 200 tasks even on a cluster with 800 cores. AQE can merge small partitions after the fact, but it cannot split large ones (except for skewed joins). So for large shuffles, err high and let AQE coalesce.

---

### Q20. One task out of 100 hangs for 45 minutes and dies with OutOfMemory. Diagnose it and fix it in PySpark.

This is the question as it is asked in staff-level data engineering loops, word for word:

> *"Your Databricks job processes 5TB of daily orders from Azure SQL into Delta Lake, and 99 out of 100 Spark tasks finish in 2 minutes while 1 single task hangs for 45 minutes and crashes with OutOfMemory. Diagnose the exact root cause and walk through two ways to fix it in PySpark."*

**Short answer:** The exact root cause is **data skew on a shuffle key**. Hash partitioning sends **every row with the same key to the same partition**, and at OmniRetail one key, **`ONL-001`**, the virtual store that records every order from the **online channel** (the "mega-store"), holds about 38% of order lines. One task receives 243 GB of shuffle data while the median task receives 3.9 GB; it spills for most of the 45 minutes and dies when a structure that must stay in memory (a window partition, a distinct-count buffer, a join buffer for that key) outgrows the heap. More nodes don't help: **one key can't be split by hashing**. Prove it with the Spark UI (max vs median shuffle read, spill on one task) and a key count. Fix it with **(1) salting** the hot key plus a two-stage aggregation, and **(2) isolating the hot key and broadcasting** its join so it needs no shuffle. AQE's skew handling helps joins only, not aggregations or windows.

**Full answer:**

**OmniRetail's month-3 crisis.** The daily orders job, `daily_orders_enrichment`, read 5 TB of order lines from `omni.bronze.orders_raw`, landed there from Azure SQL, enriched them with fulfilment and store data, computed per-store running totals for the replenishment model, and wrote `omni.silver.order_lines_enriched` and `omni.gold.fact_sales` to Delta. It worked for two years at a tenth of the size, while online orders, all recorded against the one virtual store `ONL-001`, grew to 38% of all order lines. Then 99 tasks finished in about 2 minutes, task 87 ran for 45 minutes and failed with `java.lang.OutOfMemoryError`, the retries failed too, and after the fourth attempt the job failed at 06:20, so the 7:00 AM dashboard showed yesterday's sales. Vrushali Dandekar's first instinct, doubling the cluster, changed nothing: the 99 tasks got faster, and the one task did not.

The analogy: a supermarket with 100 checkouts and a rule that customers queue by the first letter of their surname. 99 tills clear their queues in two minutes. Then a coach party arrives, all with the same surname. Opening more tills does not help, because the rule sends them all to the same one.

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

1. **Stage page, task summary.** The quantiles row tells the story: median duration about 2 minutes, max 45 minutes; median shuffle read 3.9 GB, max 243 GB; spill (memory and disk) hundreds of gigabytes on one task and a few on the rest. That shape is skew. If *every* task were large, the problem would be too few partitions, not skew.
2. **SQL tab.** Find the Exchange feeding that stage and the operator after it: a `SortMergeJoin` on `store_id`, a `Window` partitioned by `store_id`, or a `HashAggregate`. That tells you which fix applies.
3. **Key distribution.** Confirm with a cheap count on the input:

```python
from pyspark.sql import functions as F

lines = spark.table("omni.bronze.orders_raw").where("order_date = DATE'2026-12-01'")
(lines.groupBy("store_id").count()
      .orderBy(F.desc("count"))
      .limit(10)
      .show())
# store_id ONL-001 (the online channel): about 38% of rows. Next largest store: about 0.4%.
```

4. **Rule out the read.** If the hanging stage is the **JDBC scan** itself, the cause is skewed read partitions: `spark.read.jdbc` with `partitionColumn="store_id"` splits the *range* of IDs evenly, not the *rows*, so one stride contains the mega-store. That is a different fix (partition on `order_id`, or better, do not pull 5 TB over JDBC daily; see the great-candidate notes).

The **exact root cause**, said precisely: *a shuffle on `store_id` (the join to fulfilment data and the per-store window) hash-partitions all rows of `ONL-001` into one partition; that task must sort and buffer about 38% of the shuffle data on one executor; it spills for most of its run and fails with OutOfMemory when the window partition and the distinct-customer aggregation buffers for that one key exceed the executor heap. AQE can split a skewed join partition, but not a window or an aggregation, which is where the task died.*

Here is a simplified version of the job that fails:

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

Three things are skewed here: the **join to `dim_store` on `store_id`** (Spark planned a sort-merge join because the dimension, about 40 MB with its store polygons and opening-hours history, is over the 10 MB broadcast threshold), the **window partitioned by `store_id`**, and a **distinct count of customers per store per day** further down the job. The fixes deal with all three.

```python
# Later in the same job: distinct customers per store per day, for the loyalty team
daily_customers = (enriched.groupBy("store_id", "order_date")
                   .agg(F.countDistinct("customer_id").alias("distinct_customers")))
```

#### Baseline: make sure AQE skew handling is on, and know its limits

AQE is on by default (since Spark 3.2), including skew join handling (`spark.sql.adaptive.skewJoin.enabled`). A partition counts as skewed when it is more than 5 times the median **and** larger than 256 MB. When it is, AQE splits the skewed partition into several tasks and duplicates the matching partition from the other side.

That is worth checking first: at OmniRetail someone had turned it off, with a `spark.sql.adaptive.enabled = false` line copied years ago from a forum answer. But it is **not** a complete answer, for three reasons. It only handles **sort-merge and shuffled hash joins**, not `groupBy` aggregations or window functions. For outer joins it can only split the side whose rows are preserved. And it needs runtime statistics from a completed shuffle stage, so it cannot help a skewed JDBC read. In our job the window on `store_id` would still put 38% of the data in one task.

#### Fix 1: salting the hot key

Salting adds a number (the **salt**) to the key on the big side, so one hot key becomes N keys that hash to N different partitions. For a join, the salt can be random, and the small side is **exploded** to N copies, one per salt value, so every salted row still finds its match. For aggregations, you aggregate on `(key, salt)` first, then combine the partial results on `key`: a **two-stage aggregation**.

One subtlety separates good answers from great ones. A plain `SUM` or `COUNT` already gets a **partial aggregation on the map side**, so the hot key reaches the shuffle as one partial row per map task and rarely hurts. Skew bites on aggregations that cannot shrink early: **distinct counts**, `collect_list`, percentiles, and windows. And for a distinct count the salt must be **deterministic**, a hash of the counted column, so that each customer lands in exactly one salt bucket; a random salt would count the same customer in several buckets.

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

**The running total needs a different trick**, because a window must see a store's rows in order. Salting would break the order. Instead, change the shape of the computation: compute running totals per `(store_id, order_hour)` bucket, then add the cumulative total of earlier buckets. The heavy window runs over a few hundred rows per store instead of billions.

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

The second approach treats the hot key as a special case. Split the data into **hot rows** and **the rest**. The rest goes through the normal plan, which is now balanced. The hot rows are joined with a **broadcast join**, which sends the small side to every executor and needs **no shuffle**, so the hot key's rows stay spread across however many input partitions they came from. Then union the two results.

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

In this job, `dim_store` has only about 600 rows, but its store polygons and opening-hours history make it about 40 MB, over the 10 MB `spark.sql.autoBroadcastJoinThreshold`, which is why Spark chose a sort-merge join. Select only the columns the job uses (about 6 MB) and the simplest version is to **broadcast it for everyone**: `lines.join(F.broadcast(stores), "store_id")`. With no shuffle on `store_id`, there is nothing to skew. The explicit hint makes the decision visible and keeps it reliable when statistics are missing or wrong after a long chain of transformations. The split-and-union form matters when the other side is **too big to broadcast as a whole**, such as a per-store inventory snapshot with millions of rows, but the rows matching the hot keys are small enough.

For the window, Fix 2 pairs with the same "finer key plus offsets" rewrite, or runs the hot store's running total as a separate, dedicated computation over its own partitions.

At OmniRetail, the shipped fix was: broadcast `dim_store` (Fix 2, trivial), salt the distinct-customer count with a hashed salt (Fix 1), and rewrite the running total with hourly offsets. The stage went from failing after 45 minutes to about 6 minutes, the job now finishes by about 04:10 on the original cluster size, and the bigger cluster Vrushali had requested was returned the same week, which Swati Mhatre noticed on the next bill.

> 🔗 **Deep dive:** [Chapter 4 · Azure Databricks and Apache Spark internals](#de-spark-internals) tells the full story of this incident, with the Spark UI screens.

**What great candidates add:**
- **Question the input.** Pulling 5 TB from Azure SQL every day over JDBC is itself a design smell. The orders table should arrive incrementally through CDC or mirroring into bronze, and the daily job should read bronze in the lake. If JDBC is unavoidable, partition the read on a uniformly distributed column such as `order_id` with explicit `lowerBound`, `upperBound` and `numPartitions`, read from a replica, and never use a skewed column such as `store_id` as the `partitionColumn`.
- **Skew also hides in nulls.** Left joins where the key is null for millions of rows (unmatched online orders, guest customers) send all nulls to one partition. Filter nulls out before the join, process them separately, and union.
- **Photon and serverless** do not cure skew. They make the 99 tasks faster; the one task still carries 38% of the data.

**Red flags:**
- "Increase executor memory" or "add more nodes" as the main fix.
- "Repartition to 2,000 partitions." The hot key still hashes to one of them.
- Salting the window function and silently breaking the running totals.

**Interviewer follow-up:** *How do you choose the number of salt buckets?*

**Answer:** From the data, not by habit. Divide the hot key's size by the partition size you want. `ONL-001` held about 243 GB of shuffle data; at about 128 MB per task that suggests about 2,000 buckets, which is too many to duplicate the small side cheaply. So in practice you combine: project only the needed columns first (often a 5x to 10x reduction), filter early, pick a modest bucket count, and accept bigger tasks. OmniRetail chose 32, about 8 GB per task, which its memory-optimised executors handle without OOM once spill is under control. Then measure the new task distribution in the Spark UI and adjust. More buckets mean more duplication of the small side; fewer mean bigger tasks.

**Interviewer follow-up:** *AQE skew join is on by default. Why didn't it fix this job by itself?*

**Answer:** At OmniRetail the first reason was simpler: the notebook had switched AQE off. But even with it on, three reasons, any of which is enough. The worst offender was a **window function** partitioned by `store_id`, and AQE's skew handling applies only to joins. The distinct-customer count is an aggregation, so the same applies. For outer joins, AQE can only split the side whose rows are preserved; in an earlier version of the job the hot key sat on the other side of a left outer join, where it cannot help. And even when it does split a join partition, each split must be paired with a full copy of the other side's matching rows, so a hot key that is large on **both** sides stays expensive. AQE is a safety net, not a substitute for understanding your keys.

---

### Q21. What does Adaptive Query Execution do, and what can't it do?

**Short answer:** AQE re-optimises a query **while it runs**, using real sizes measured at the end of each shuffle stage instead of pre-run estimates. It has been on by default since Spark 3.2. It **coalesces** small post-shuffle partitions (towards 64 MB by default), **switches join strategies** (a sort-merge join becomes a broadcast join when a side turns out small), and **splits skewed join partitions**. It can't fix skew in aggregations or windows, can't help before the first shuffle, and can't undo a bad data model.

**Full answer:**

The analogy: a satnav that re-plans at every junction using live traffic, rather than committing to a route at home from yesterday's averages.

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

> **Interview tip:** when you say "AQE", say which of the three features you mean. "AQE coalesced the 2,000 shuffle partitions to 140" is an engineer talking. "AQE optimises things" is a brochure.

**What great candidates add:**
- AQE re-plans at **stage boundaries**, so it needs a shuffle or broadcast exchange to act. A plan with no exchange gets nothing from it.
- A broadcast chosen at runtime still has to fit in memory. A table that is "small" after a filter on test data may not be in production; that is one cause of driver OOM (Q23).


**Red flags:**
- Turning AQE off "because it makes plans unpredictable".
- Believing AQE makes `spark.sql.shuffle.partitions` irrelevant in both directions.
- Not knowing it is already on by default.

**Interviewer follow-up:** *A job got slower after an upgrade, and the plan now shows a broadcast join where it used to show a sort-merge join. What happened, and what do you do?*

**Answer:** AQE saw a small side at runtime and switched to a broadcast. That usually helps, but if the "small" side is near the threshold, broadcasting it to every executor can cost more than the shuffle it saved, or put pressure on driver and executor memory. I would compare both plans' stage times, then either lower the AQE broadcast threshold, add a `MERGE` or `SHUFFLE_HASH` join hint on that join, or fix the statistics if they were wrong. I would not turn AQE off globally for one join.

**Interviewer follow-up:** *Can AQE reduce the number of tasks reading the source files?*

**Answer:** No. Scan parallelism is set by file splitting (`spark.sql.files.maxPartitionBytes`, 128 MB by default) and the files themselves. AQE acts on shuffle outputs. If a scan has too many tiny tasks, the fix is compaction of the table (Q24); if it has too few huge tasks (for example a large non-splittable gzip CSV), the fix is the file format.

---

### Q22. What is spill, how do you spot it, and how do you get rid of it?

**Short answer:** **Spill** happens when a task's **execution memory** (for sorts, aggregations, joins and shuffle buffers) can't hold the data it is processing, so Spark writes intermediate data to local disk and reads it back. It prevents OOM but is slow. The Spark UI shows **Spill (Memory)** and **Spill (Disk)** per stage and per task. Causes: partitions that are **too large**, **skew**, **wide rows** or `explode`, and too little memory per core. Fixes: more and smaller partitions, fix skew, select fewer columns, and choose nodes with more memory per core.

**Full answer:**

The analogy: a desk too small for the job. You can still sort a 10,000-page report on it, but only by stacking piles on the floor and shuffling them back and forth. It works, slowly. Spill is the floor.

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

**Spark's unified memory model, in one paragraph.** Each executor's heap, minus a reserved slice, is split by `spark.memory.fraction` (0.6 by default) into a unified region shared by **execution** (sorts, joins, aggregations) and **storage** (cached data), with the rest left for user data structures and internal metadata. Execution can evict cached data to grow; when it cannot get enough, operators that support it spill. Each concurrently running task gets a share, so **more cores per executor means less memory per task**.

**OmniRetail's month-3 numbers:** even the healthy tasks in stage 14 spilled, 2.6 GB to memory and 1.1 GB to disk at the median. The notebook had fixed shuffle partitions at 100, so roughly 630 GB of shuffle data left about 4 GB per task even without the hot key, more than each task's share of execution memory. Starting at 4,000 shuffle partitions and letting AQE coalesce toward 128 MB brought tasks to about 150 MB and spill to almost zero.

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
- Some spill is normal and harmless. Chase spill when it is **large relative to the stage's shuffle size** or when it correlates with the slow tasks.
- **Photon** uses a columnar, native memory layout that is more compact than JVM rows, so the same data often spills less, but it does not change the partition-size arithmetic.

**Red flags:**
- "Spill means we need more nodes." More nodes don't change per-task partition size unless partitions also change.
- Caching every DataFrame "to make it faster".
- Reading only the job's total duration and never the per-task spill columns.

**Interviewer follow-up:** *Spill (Memory) shows 400 GB but Spill (Disk) only 60 GB. Why the difference?*

**Answer:** Spill (Memory) is the size of the data as it was held in memory in deserialised form at the moment it was spilled; Spill (Disk) is the same data after serialisation and compression on disk. Deserialised JVM objects are much larger than their compressed bytes, so a ratio of 5x to 10x is normal. Both point at the same problem; the memory figure tells you how far over budget the task was.

**Interviewer follow-up:** *Would caching the input DataFrame reduce spill?*

**Answer:** Usually the opposite. Cached data uses storage memory, and in the unified model execution can evict it, but only so far. Caching a large DataFrame that is used once takes memory away from sorts and joins and can increase spill. Cache only data that is reused several times, small enough to fit, and unpersist it as soon as you are done. For Delta tables on Databricks, the disk cache (which caches remote files on local SSD) is a better fit than `df.cache()` for repeated reads.

---
### Q23. Driver OOM vs executor OOM: how do you tell them apart, and what causes each?

**Short answer:** A **driver OOM** kills the coordinating process, usually the whole application. Causes: `collect()` or `toPandas()` on large results, **broadcasting a table that is too big** (the driver builds it), huge plans from loops, and listing millions of files. An **executor OOM** kills a worker and its task is retried. Causes: **skew**, oversized partitions, `explode` or `collect_list` on huge groups, and **Python or pandas UDF memory outside the JVM heap**, which shows up as a container killed for exceeding its limit rather than a Java OutOfMemoryError. Read where it failed before touching memory settings.

**Full answer:**

The analogy: the driver is the head chef reading orders and handing out tickets; executors are the line cooks. If the head chef tries to taste every dish personally (`collect()`), the head chef collapses and the kitchen stops. If one cook gets a 200-portion order on a one-portion station (skew), that cook collapses and the order is reassigned, again and again.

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

**OmniRetail's month-3 near-miss:** a notebook that built the daily store report called `toPandas()` on `fact_sales` for one day "to make a chart". On a normal day it held about 4 million rows; on Black Friday it held three times that, and the driver died, taking down an interactive cluster shared by eight analysts. The fix was cultural as much as technical: aggregate in Spark, `toPandas()` only on small results, and job clusters for scheduled work.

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
- Python memory is **not** part of the JVM heap. A pandas UDF that materialises a large group sits in the Python worker, and the executor's container limit, not the heap, kills it. Increasing `spark.executor.memory` doesn't help that case.
- Serverless compute hides executor sizing. When serverless jobs hit memory limits, the levers are the code (skew, projection, no collects) and, where offered, a larger performance or memory setting; check the current docs.


**Red flags:**
- Raising every memory setting at once without reading the error.
- `collect()` inside a loop.
- "OOM means the cluster is too small."

**Interviewer follow-up:** *The driver OOMs during a simple join between a 2 TB fact and a 3 GB table. Why?*

**Answer:** Something made Spark broadcast the 3 GB side: an explicit `broadcast()` hint, a raised `autoBroadcastJoinThreshold`, or AQE seeing a small size after a filter that was wrong because of stale statistics. To broadcast, the driver collects the table and builds the broadcast relation, so a few gigabytes can exhaust it. Remove the hint or lower the threshold for that query, refresh table statistics, and if the join needs to be fast, pre-filter the 3 GB side or cluster both tables on the join key.

**Interviewer follow-up:** *An executor keeps dying with "container killed", but the heap usage in the metrics looks fine. What do you suspect?*

**Answer:** Off-heap memory: Python worker processes (pandas UDFs, `applyInPandas`), Arrow buffers, or native libraries. The heap looks fine because the memory is outside it. I would check whether the stage runs Python code, shrink the Arrow batch size, replace the UDF with built-in functions where possible, and if needed raise the executor memory overhead setting (on classic compute) so the container has room for the Python side.

---

### Q24. The daily job wrote 2 million small files. Why is that a problem, and how do you fix it and keep it fixed?

**Short answer:** Every file costs a listing call, a log entry, an open and footer read, and often a task. About 2.1 million files of a few megabytes mean slow listings, a huge Delta log, thousands of tiny tasks and poor compression. Causes: **over-partitioning**, **many writers times many partitions**, and **frequent small streaming batches**. Fixes on Databricks: **optimized writes** and **auto compaction** (always on for MERGE, UPDATE and DELETE), **`OPTIMIZE`** or **predictive optimization** (on by default for Unity Catalog managed tables), **liquid clustering** instead of partitions, and longer streaming triggers.

**Full answer:**

The analogy: moving house with two million envelopes instead of fifty boxes. Each envelope must be labelled, carried and opened. The contents weigh the same; the handling cost is a thousand times higher.

**OmniRetail's month-3 crisis:** `omni.bronze.orders_raw` was partitioned by `store_id` and `order_date`, and the CDC stream appended to it every few minutes. Each append touched hundreds of store partitions, so about 600 stores times hundreds of days times many small appends left about **2.1 million files** averaging a few megabytes, a `_delta_log` checkpoint of hundreds of megabytes, and a daily job that spent its first 25 minutes listing and opening files before reading any data.

The fix, in the order it was shipped:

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
- Compaction rewrites data, so it creates **new versions** and old files remain until VACUUM. Expect storage to rise briefly after a big `OPTIMIZE`.
- The **opposite problem** exists too: a handful of 20 GB files limit read parallelism and make MERGE rewrite huge files. The autotuned sizes exist because "bigger is better" stops being true.


**Red flags:**
- `coalesce(1)` before every write "to avoid small files". (One giant file, written by one task.)
- Running `OPTIMIZE` every five minutes on a streaming table, competing with the stream for the same files.
- Never checking the file count of a table.

**Interviewer follow-up:** *How do you find the tables with the worst small-file problems across the platform?*

**Answer:** `DESCRIBE DETAIL` on each table returns `numFiles` and `sizeInBytes`, so average file size is one division; a scheduled job can collect that for every table in `omni` and flag tables with an average under, say, 32 MB and more than 10,000 files. For UC managed tables, the predictive optimization history system table shows what has been compacted and when. Then fix the writers of the worst tables, not just their files.

**Interviewer follow-up:** *Auto compaction is on, yet a streaming bronze table still has tiny files. Why?*

**Answer:** Each micro-batch commits a small amount of data, and auto compaction runs after writes but only compacts when enough small files have accumulated in the affected scope, so a very frequent trigger can still leave many small files between compactions. Lengthen the trigger interval if the latency need allows, let predictive optimization (or a scheduled `OPTIMIZE`) compact in the background, and make sure readers downstream use Delta's statistics rather than listing directories.

---

### Q25. How does a broadcast join work, when does Spark choose it, and when is it dangerous?

**Short answer:** In a **broadcast hash join**, Spark sends a full copy of the **small** side to every executor, so the **large side is never shuffled**, which removes the shuffle cost and any skew on the join key. Spark chooses it when a side's estimated size is under `spark.sql.autoBroadcastJoinThreshold` (**10 MB** by default), and AQE can switch to it at runtime. You can force it with `broadcast()`. It is dangerous when the small side isn't small: the **driver** builds it and **every executor** holds a copy. In outer joins, only the non-preserved side can be broadcast.

**Full answer:**

The analogy: instead of sending every customer to a central desk to look up their store's details (a shuffle), you photocopy the store directory and hand one copy to every cashier. It works brilliantly when the directory is ten pages. It is a disaster when the directory is a phone book and you have a thousand cashiers.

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
- The size Spark compares to the threshold is an **estimate** from statistics. After filters, UDFs or complex expressions, estimates can be wildly wrong in either direction; `ANALYZE TABLE ... COMPUTE STATISTICS` and fresh Delta statistics help.
- Spark has a hard upper limit on broadcast size (several gigabytes; check the current docs), but the practical limit is far lower: well under the memory each executor can spare.
- Broadcasting is the cheapest skew fix there is: no shuffle, no hot partition (Q20, Fix 2).

**Red flags:**
- Raising `autoBroadcastJoinThreshold` to gigabytes globally.
- "Broadcast joins are always faster."
- Not knowing that the driver builds the broadcast.

**Interviewer follow-up:** *A broadcast join times out with "Could not execute broadcast in 300 secs". What do you check?*

**Answer:** Whether the broadcast side is genuinely small, and how long it takes to *compute*, not just to send. Often the small side is the result of an expensive upstream query that takes minutes, and the timeout (`spark.sql.broadcastTimeout`, 300 seconds by default) expires while the driver waits. Fixes: materialise the small side into a table first, so the broadcast is just a read; reduce it with filters; or, if it's not really small, remove the hint and let Spark use a shuffle join.

**Interviewer follow-up:** *Would you broadcast `silver.dim_customer`, with 40 million rows?*

**Answer:** Probably not. 40 million rows with a dozen columns is several gigabytes in memory, copied to every executor and built by the driver. Better options: join on the surrogate key with both sides clustered on it, filter the dimension to the customers present in the batch first (a semi-join), or use only the columns needed so the shuffle is narrow. If the batch is small (a few thousand changed orders), broadcast the **batch** instead and look up customers with a join where the dimension side is the streamed side.

---

### Q26. Walk me through what the Catalyst optimizer does to a DataFrame query.

**Short answer:** Catalyst turns a DataFrame or SQL query into a physical plan in four phases. **Analysis** resolves names and types against the catalog. **Logical optimisation** applies rewrites such as predicate pushdown, column pruning and constant folding. **Physical planning** picks operators and join strategies using statistics. **Code generation** compiles stages into JVM bytecode (whole-stage codegen). At runtime AQE re-plans at stage boundaries, and Photon can execute the plan natively. Python UDFs are opaque to Catalyst, which is why built-in functions are faster.

**Full answer:**

The analogy: you tell a travel agent "I want to be in Edinburgh on Friday". The agent checks the places exist (analysis), removes pointless detours (logical optimisation), chooses between train and plane using today's prices (physical planning), and books the tickets (code generation). AQE is the agent re-booking at the connecting station when the first train arrives late.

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

**What the optimised plan shows at OmniRetail:** the filter on `channel` and `order_date` is **pushed down** to the Delta scan, which uses file statistics (and liquid clustering) to skip files; only `store_id`, `net_amount`, `channel` and `order_date` are read (**column pruning** on Parquet); and the aggregation is split into a partial aggregate before the Exchange and a final one after it.

**Where Catalyst is blind:**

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
- Spark 4's **ANSI mode** changes analysis and runtime behaviour: invalid casts and overflows raise errors instead of returning nulls, so query results can differ after an upgrade from Spark 3.
- Cost-based decisions depend on **statistics**. Delta collects min, max and null counts for the first columns of a table (32 by default) automatically; put frequently filtered columns early, or set the stats columns explicitly.

**Red flags:**
- "Catalyst caches data."
- Writing Python UDFs for simple string or date logic.
- Not knowing how to read `explain()`.

**Interviewer follow-up:** *Your filter is in the query, but the physical plan shows no `PushedFilters` for it. Why?*

**Answer:** The filter can't be translated into a source predicate. Common reasons: it calls a UDF; it applies a function to the column that the source can't evaluate; it compares the column with an expression of a different type, forcing a cast on the column side; or it sits after an operation that blocks pushdown, such as a window. Rewrite it with built-in functions on the raw column (`order_ts >= '2026-12-01' AND order_ts < '2026-12-02'` instead of `to_date(order_ts) = '2026-12-01'`), and check the plan again.

**Interviewer follow-up:** *What is whole-stage code generation, in one sentence, and when does it switch off?*

**Answer:** It fuses a chain of operators within a stage (scan, filter, project, partial aggregate) into one generated Java function that processes rows in a tight loop without virtual calls between operators. It switches off for operators that don't support codegen, for very wide schemas or very large generated methods beyond internal limits, and for parts of plans that call Python UDFs; the plan marks codegen stages with an asterisk and a stage number.

---

## Delta Lake, streaming and governance

### Q27. How does the Delta transaction log give you ACID and concurrency control? What happens when two jobs write at once?

**Short answer:** A Delta table is Parquet files plus `_delta_log/`, an **ordered list of commits**. Each JSON commit lists **actions** (files added and removed, metadata changes), and periodic **checkpoints** summarise the state. Readers read exactly the files a version lists, so they never see a half-written commit. Writers use **optimistic concurrency**: read version N, write files, try to create commit N+1; if another writer got there first, check whether its changes **conflict** with what you read. No conflict: commit as N+2. Conflict: fail and retry. Row-level concurrency, enabled with liquid clustering, reduces conflicts.

**Full answer:**

The analogy: a shared ledger with numbered pages. To make a change, you prepare your entries on scrap paper, then try to write them on the next blank page. If someone else has just filled that page, you read what they wrote: if it doesn't touch the accounts you worked on, you write on the next page; if it does, you start again.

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

**What counts as a conflict** depends on the operations and the isolation level. Under the default **WriteSerializable** level, blind appends rarely conflict with anything. MERGE, UPDATE and DELETE conflict when another commit **added or removed files they read**: for example, two MERGEs touching the same partition, or a compaction rewriting files a MERGE read. The exceptions name the case (`ConcurrentAppendException`, `ConcurrentDeleteReadException`, `ConcurrentDeleteDeleteException` and others).

```sql
DESCRIBE HISTORY omni.silver.orders LIMIT 5;
-- version | timestamp | operation | operationParameters | isolationLevel | isBlindAppend | operationMetrics
```

> 🔗 **Deep dive:** [Chapter 5 · Delta Lake, Unity Catalog and streaming pipelines](#de-delta-streaming) opens the log files and explains checkpoints, protocol versions and table features.

**What great candidates add:**
- The log is the **source of truth**, not the folder. Files in the folder that no commit references are invisible (and removed by VACUUM later). That is why you never copy or delete files in a Delta folder by hand.
- Commit atomicity depends on the storage giving "create if not exists" semantics for the commit file. ADLS Gen2 does; some object stores historically needed an extra coordination service. With **catalog-managed tables**, the catalog becomes the source of truth for commits, and path-based access is not supported.
- **Protocol versions and table features** gate which readers and writers can use a table. Enabling liquid clustering, for example, requires writer v7 and reader v3, so older engines may lose access. Check consumers before enabling features.


**Red flags:**
- "Delta locks the table while writing."
- "Two writers will corrupt the table." (That was the Parquet problem.)
- Deleting files from `_delta_log` to "clean up".

**Interviewer follow-up:** *A nightly `OPTIMIZE` keeps failing because of concurrent MERGEs. What do you do?*

**Answer:** Several options. Schedule them apart. Scope `OPTIMIZE` with a `WHERE` on older data the MERGEs don't touch (on clustered tables, `OPTIMIZE ... FULL WHERE` is available from DBR 18.1 for partial reclustering). Rely on predictive optimization, which runs compaction as a managed background operation. And enable row-level concurrency through deletion vectors and row tracking, which reduces conflicts between compaction and row-level writes. Then add retries around both.

**Interviewer follow-up:** *Can a reader see a table "in the middle" of a MERGE?*

**Answer:** No. Until the MERGE's commit file exists, readers see the previous version; after it exists, they see all of the MERGE's changes. There is no in-between version. A long-running query keeps reading the version it started with, even if new commits arrive during the query, as long as the old files have not been VACUUMed away, which is one reason VACUUM keeps a retention window.

---

### Q28. Liquid clustering vs partitioning and ZORDER: what changed, and how would you migrate?

**Short answer:** **ZORDER** co-located values across files inside Hive-style partitions, but rewrote data each time, had to be rerun as data arrived, and couldn't adapt when queries changed. **Liquid clustering** replaces **both partitioning and ZORDER** on Databricks: up to **four keys** with `CLUSTER BY`, **incremental** `OPTIMIZE`, keys **changeable without a rewrite**, and `CLUSTER BY AUTO` to let predictive optimization choose them (UC managed tables, DBR 15.4+). It is GA on DBR 15.4 LTS and recommended for all new tables; ZORDER is legacy. Migrate by making the old partition and ZORDER columns the clustering keys.

**Full answer:**

The analogy: partitioning is a library with fixed rooms per subject, built when the library opened; if readers start searching by author, the rooms don't help. ZORDER is a weekend team that re-shelves the whole library in a clever interleaved order, every weekend, from scratch. Liquid clustering is a librarian who keeps shelves tidy incrementally as books arrive, and can be told "readers now search by author" without rebuilding the building.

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

**OmniRetail's month-4 debate:** a nightly `OPTIMIZE … ZORDER BY (store_id, customer_id)` on the 140 TB `silver.orders` table ran for six hours. ZORDER rewrote every file in each partition it touched, so one late refund in an old partition rewrote that whole partition, and when analysts started filtering by `channel`, changing the columns meant rewriting the whole table. Vrushali's verdict: "ZORDER is a sort we pay for again every night. Liquid clustering is a sort we pay for once, incrementally." With `CLUSTER BY AUTO`, predictive optimization chose `store_id` and `order_date`, then added `customer_id` a month later as the chatbot's look-ups grew.

**What great candidates add:**
- Clustering is about **files and data skipping**, not about shuffles. It makes `WHERE store_key = 9001` read few files; it does not make a join on `store_key` stop shuffling or stop skewing.
- Fewer, well-chosen keys beat four mediocre ones; the first key matters most in practice. Hierarchical clustering keys arrived in DBR 17.1 for keys with a natural hierarchy; check the current docs.

**Red flags:**
- "Partition by date and ZORDER by everything else" as the default design in 2026.
- Clustering by a unique ID that nobody filters on.
- Expecting clustering to fix shuffle skew.

**Interviewer follow-up:** *You changed the clustering keys. Is the old data reorganised?*

**Answer:** Not immediately. Existing files keep their old layout; new writes and incremental `OPTIMIZE` runs cluster by the new keys. To reorganise everything at once, run `OPTIMIZE ... FULL`, which rewrites the whole table, so schedule it and budget for it. On very large tables, recluster in slices with `OPTIMIZE ... FULL WHERE` (DBR 18.1+) to spread the cost.

**Interviewer follow-up:** *When would you still partition a table?*

**Answer:** Rarely. Databricks' guidance is: don't partition under 1 TB, use liquid clustering from 1 TB to 100 TB, and try clustering first even above that. A remaining case is a very large table where whole partitions are dropped or replaced as a unit and every partition holds well over 1 GB, such as a multi-hundred-terabyte event table managed by day, or an external table read by an engine that only understands Hive-style partitions. I would want a measured reason before choosing it.

---

### Q29. A VACUUM broke time travel during an audit. Explain how VACUUM and time travel interact, and how you would design for audit history.

**Short answer:** Time travel reads an **older version** of the log and the **files it referenced**. Updates and deletes mark old files "removed" but leave them in storage. **VACUUM** deletes unreferenced files older than `delta.deletedFileRetentionDuration` (**7 days** by default); the log is kept for `delta.logRetentionDuration` (**30 days** by default). Once a version's files are vacuumed, it can't be read. A short-retention VACUUM destroys history and can break running readers. **Time travel is not an archive**: for audit, design snapshot or history tables with their own retention.

**Full answer:**

**OmniRetail's month-4 crisis:** the ZORDER rewrites had doubled the storage of `silver.orders`, and a well-meaning clean-up script, written to bring it back down, ran `VACUUM … RETAIN 24 HOURS` after switching off Delta's retention safety check. The next week, the external auditor asked for the orders table "exactly as it stood at quarter close", 24 days earlier. `DESCRIBE HISTORY` still listed the version, but `TIMESTAMP AS OF` failed: every nightly MERGE had replaced the files it touched, and the quarter-close files went in the first clean-up. Even with the 7-day default, a version 24 days old on a table rewritten nightly would have been out of reach. Time travel had never been an audit mechanism; the script only made that obvious. The team rebuilt the figure from bronze over three days, and the auditor accepted it with a written finding.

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

**Designing for audit, not hoping for it:**

| Need | Design |
|---|---|
| "Undo last night's bad load" | Time travel within the retention window; `RESTORE TABLE ... TO VERSION AS OF` |
| "The table as it was at each quarter end, for 7 years" | Explicit snapshot tables, or deep clones per period, with their own retention |
| "Every change to every order" | An SCD2 table or a CDC history table in silver; or Change Data Feed exported to an append-only table |
| "Prove what the dashboard showed on a date" | Snapshot the gold aggregate at publish time |

**What great candidates add:**
- Retention is a **policy decision** with three stakeholders: FinOps (storage cost), governance (erasure deadlines) and audit (history). Kalpana and Swati should agree it per data class, not per engineer.
- The 7-day safety check exists because a concurrent reader or writer might still need "removed" files. Disabling it is almost never right in production.
- Bronze is your deepest history if you keep it: a rebuild from bronze is the last line of defence, which is why bronze retention must match audit needs for financial data.


**Red flags:**
- "We keep seven years of history with time travel."
- Disabling `retentionDurationCheck` in a shared cluster's configuration.
- Not knowing that deletion vectors delay physical deletion.

**Interviewer follow-up:** *Kalpana needs a customer's data erased within 30 days. How do VACUUM and time travel affect that?*

**Answer:** The erasure is not complete while any old file containing the customer's rows exists. So: delete the rows (in silver, gold and any bronze that holds them), purge deletion vectors with `REORG TABLE ... APPLY (PURGE)` on affected tables, then make sure VACUUM runs after `deletedFileRetentionDuration` has passed. With 7 days of retention, the files go after about a week; with 30 days, the 30-day erasure SLA is already used up, so tables holding personal data need a shorter retention than audit tables, or personal data must be kept out of tables with long retention. Snapshots and clones must be included in the erasure process too.

**Interviewer follow-up:** *Can you recover the auditor's quarter-end view after VACUUM has run?*

**Answer:** Not from that table. You can rebuild it from an upstream source that still has history: bronze raw data with ingest timestamps, CDC history, or the source system's own backups or temporal tables, then reconcile it with finance's records. That is slow and needs sign-off, which is exactly why audit history should be a designed table, not a side effect of time travel.

---
### Q30. What is a watermark in Structured Streaming, and how do you handle late-arriving events?

**Short answer:** A **watermark** says how late, in **event time**, data may arrive: `withWatermark("event_ts", "30 minutes")` sets it to the maximum event time seen minus 30 minutes. Records within the threshold are always processed; later records **may or may not** be dropped. The watermark lets Spark **finalise** windowed aggregations and **drop old state**. In append mode a window is emitted once the watermark passes its end. With several streams, the global watermark defaults to the **minimum**. For very late events, land them in bronze anyway and correct aggregates with a batch job.

**Full answer:**

The analogy: a post office counting letters by postmark date. It cannot close Monday's count at midnight, because Monday's letters keep arriving on Tuesday. So it says, "We'll wait 30 minutes past the latest postmark we've seen, then close the count for any day before that." A Monday letter that turns up on Thursday is either quietly added or set aside; you can't rely on which.

**OmniRetail's month-4 problem:** store tills send sales events through Azure Event Hubs to the "store pulse" dashboard: sales per store per 15 minutes. One Saturday, 14 stores in the north of England lost their network link for three hours. The tills kept selling and buffered the events, and at 14:10 three hours of events arrived at once. The aggregation used a 30-minute watermark and had already closed the windows from 11:00 to 13:30, so Spark dropped the late events, and those stores showed near-zero sales all morning. The events weren't lost: the bronze stream appends everything with no watermark.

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

OmniRetail measured the lateness distribution from bronze (event time against ingest time): on a normal day the p99.9 lateness is 22 minutes. The team kept 30 minutes for the live dashboard, because an outage is not a normal day, and added an hourly restatement job that recomputes the last 48 hours of windows from bronze, so an outage's late sales appear within the hour and the 7:00 AM numbers include every one.

> 🔗 **Deep dive:** [Chapter 5](#de-delta-streaming) covers output modes, state stores and `transformWithState`; the System Design track shows a first version in [Databricks structured streaming with a watermark](#sd-data-pipelines/h-databricks-structured-streaming-with-a-watermark).

**What great candidates add:**
- Watermarks only matter for **stateful** operations: windowed aggregations, stream-stream joins, deduplication and arbitrary state. A stateless filter-and-write stream doesn't need one.
- **Event Hubs delivers at least once**, so deduplicate on an event ID within the watermark (`dropDuplicatesWithinWatermark`, DBR 13.3 LTS and later) rather than keeping every ID forever.
- With **multiple streams**, the default policy (`min`) means the slowest stream holds the watermark back; `max` lowers latency but drops data from the slow stream.

**Red flags:**
- "The watermark guarantees late data is dropped." (It doesn't guarantee either way.)
- A stateful aggregation with no watermark.
- Using processing time when the business asks about event time.

**Interviewer follow-up:** *What happens to a sale that arrives three hours late?*

**Answer:** In the live stream with a 30-minute watermark, it is most likely dropped from the 15-minute aggregate, because that window's state has been finalised and cleaned up. But it is not lost: the raw event lands in bronze, which has no watermark, and the hourly restatement job recomputes the last 48 hours of windows from bronze and overwrites them with `replaceWhere`. The live dashboard is "fast and nearly right"; the 7:00 AM dashboard is "complete".

**Interviewer follow-up:** *Why does append mode delay output, and what would update mode change?*

**Answer:** Append mode only emits rows that will never change, so a window is written once, after the watermark passes its end. Update mode emits a window's current value every micro-batch while it can still change, which gives faster but provisional numbers. Delta sinks prefer append (each row written once); with update mode you typically write through `foreachBatch` with a MERGE on the window key so later updates replace earlier ones idempotently.

---

### Q31. What is Auto Loader, and how does it compare with a scheduled batch read of a folder?

**Short answer:** **Auto Loader** is Databricks' `cloudFiles` streaming source for files landing in cloud storage. It **discovers new files incrementally** and records each processed file in **RocksDB in the checkpoint**, which gives **exactly-once** processing into Delta. It finds files by **directory listing** (the default) or **file notifications**, and Databricks now recommends **file events** for most workloads. It infers and **evolves schemas**, keeping surprises in a **rescued data column**, and does not guarantee file order. Run it with `availableNow` on a schedule, or continuously.

**Full answer:**

The analogy: a scheduled folder read is a clerk who empties the whole in-tray every hour and tries to remember which letters were already filed. Auto Loader is a clerk with a ledger: every letter is stamped in the ledger when filed, so nothing is filed twice and nothing is missed, however many letters arrive.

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

Compared with a scheduled batch read of the folder, you don't build file tracking yourself, discovery doesn't slow down as the folder grows (with file events), and schema changes become visible events instead of silent nulls. `COPY INTO` sits in between: it also remembers loaded files and suits occasional bulk loads in SQL, but it is built for thousands of files, not millions.

**What great candidates add:**
- The **rescued data column** keeps values that don't fit the schema (type mismatches, unexpected columns, case differences) instead of silently nulling them, so a schema surprise is visible and recoverable.
- Auto Loader handles files that **appear**; by default it doesn't reprocess a file that is **overwritten** in place with the same name. If partners overwrite files, agree a naming convention with timestamps, or read the current docs on the overwrite option and its exactly-once caveats.
- Because the file list lives in the **checkpoint**, deleting the checkpoint means reprocessing everything; treat checkpoints as production state.

**Red flags:**
- "Auto Loader processes files in arrival order." (It doesn't guarantee order.)
- Storing checkpoints in a temporary or per-user location.
- Using Auto Loader for a database table. (Use CDC or a connector.)

**Interviewer follow-up:** *Directory listing or file notifications: which would you use for the partner's folder, and why?*

**Answer:** For a folder that grows to hundreds of thousands of files, file notifications with file events, because listing the whole directory on every trigger gets slower as the folder grows, while notifications only report new files. Databricks now recommends file events for most workloads. For a small folder with a few files a day, directory listing is simpler and perfectly adequate. The checkpoint gives exactly-once in both modes.

**Interviewer follow-up:** *A partner adds a new column. What happens with `addNewColumns`?*

**Answer:** When Auto Loader sees the new column, it updates the schema in the schema location and stops the stream with an error that says the schema changed. On restart (which a job's retry or a Lakeflow pipeline does automatically), the stream continues with the new column included. Rows from before the change have nulls in it. That deliberate stop is a feature: it makes schema change an event you can see, and the data contract decides whether silver accepts the new column.

---

### Q32. What are Lakeflow pipelines and expectations, and when would you use them instead of notebooks in a job?

**Short answer:** **Lakeflow Spark Declarative Pipelines** (formerly Delta Live Tables, also "Lakeflow pipelines") let you **declare** tables and their queries; the platform works out dependencies, incremental processing, checkpoints, retries and compute. In Python, `from pyspark import pipelines as dp`, with `@dp.table` for **streaming tables** and `@dp.materialized_view`. **Expectations** are quality rules: `dp.expect` (keep and count), `dp.expect_or_drop` and `dp.expect_or_fail`, plus `expect_all` forms, with results in the event log. Use pipelines for medallion flows; use jobs with notebooks when you need imperative control.

**Full answer:**

The analogy: a notebook job is a recipe you follow step by step: "chop, then fry, then plate". A declarative pipeline is a menu: "I want these dishes, made from these ingredients". The kitchen decides the order, keeps track of what is already cooked, and refuses to serve a dish that fails its taste test.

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

For CDC sources, the AUTO CDC flow applies inserts, updates and deletes in sequence order and can maintain SCD Type 1 or Type 2 targets (formerly `apply_changes`). The Python call names changed with the rename, so treat any snippet as shape only and check the current docs. Old `import dlt` code still runs.

**What great candidates add:**
- Expectations **metrics** (rows passed, dropped, failed per rule) are in the pipeline **event log**, which you can query; build the quality dashboard from it rather than from logs.
- The difference between a **streaming table** (processes each new input row once, incrementally) and a **materialized view** (keeps a query's result up to date, recomputing incrementally where it can) matters: a streaming table won't reprocess old rows if you change its logic; a full refresh does.


**Red flags:**
- Calling it only "DLT" with no awareness of the rename, or not knowing what it is now called.
- `expect_or_fail` on every rule, so one bad row stops the business.
- Dropping rows with no quarantine and no metrics review.

**Interviewer follow-up:** *Which expectation action would you use for "order_id is not null", "channel is known" and "totals reconcile with the source"?*

**Answer:** Null `order_id`: drop (or quarantine), because a row with no key can't be merged, but the rest of the batch is fine. Unknown channel: warn with `expect`, because a new channel is more likely a business change than bad data, and metrics will show it. Totals reconcile: that is a batch-level check, not a row rule, so it belongs in a gate before gold is published, failing the update or blocking the publish, not as a row expectation.

**Interviewer follow-up:** *You changed the logic of a streaming table. Why don't old rows reflect the change?*

**Answer:** Because a streaming table processes each input row once; changing the query affects only rows processed from now on. To apply the new logic to history, run a **full refresh** of that table, which reprocesses all input from the source (so the source must still hold it), or backfill specific ranges with a one-off flow. Materialized views behave differently: they recompute to match the current definition.

---

### Q33. What does Unity Catalog give you, and how does it change governance now that Purview data governance is retiring?

**Short answer:** **Unity Catalog** gives one namespace (`catalog.schema.object`) across workspaces; `GRANT`-based access control; **ABAC** with governed tags, row filters and column masks (GA 2026-04-28, with a breaking change: policies on views now evaluate as the **session user**); **managed tables** with predictive optimization; storage access through **storage credentials** backed by managed identities; automatic **column-level lineage**; audit and lineage **system tables**; and open access for other engines with credential vending. With **Purview's Unified Catalog and Data Map retiring** (end of support 2027-11-12), the long-term answers are UC lineage, the Fabric **OneLake catalog** and **OpenLineage**.

**Full answer:**

**OmniRetail's month-4 crisis:** the legacy Hive metastore held about 1,400 tables. Kalpana Bhonsle asked three questions for the privacy register: which tables contain customer email addresses, who can read them, and which dashboards and models they feed. Nobody could answer within a week. Owners were whichever service principal had created each table, access was granted on the storage account, so "who can read" meant 63 people and 11 service principals, and lineage lived in people's heads.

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

Kalpana Bhonsle's plan was therefore: Unity Catalog as the system of record for the lakehouse, the OneLake catalog for Fabric items, OpenLineage for orchestrators and dbt, and no new investment in Purview Data Map, which can't be adopted by new customers anyway.

> 🔗 **Deep dive:** [Chapter 8](#de-quality-governance) covers the governance migration; the Enterprise Architecture track explains why governance matters in [classification and lineage](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree).

**What great candidates add:**
- **Managed tables** are the default and recommended type: Databricks manages layout, predictive optimization and file cleanup, and external engines get access through credential vending, not path access. External tables remain for data other systems must write directly.
- The ABAC breaking change matters for anyone migrating views: a view that used to reveal data because its **owner** could see it now evaluates policies as the **querying user**. Test dashboards built on views before and after.

**Red flags:**
- Granting to individual users instead of groups.
- "Unity Catalog is just a Hive metastore."
- Planning a new Purview Data Map rollout in 2027.

**Interviewer follow-up:** *An analyst can see `cost_price` through a view, even though the column is masked on the table. How?*

**Answer:** Before ABAC's GA behaviour, view-based access could evaluate as the view owner, so a view created by someone with access exposed data to its readers. With ABAC GA (2026-04-28), policies on views over ABAC-protected tables evaluate as the session user, which closes that gap, but table-level column masks defined with older mechanisms, or views created over unprotected copies, can still leak. I would check whether the mask is an ABAC policy or a legacy column mask, check whether the view reads the protected table or a copy, and use lineage to find every copy of the column.

**Interviewer follow-up:** *How do you find out who owns a table and what breaks if you change it?*

**Answer:** Ownership is a property in Unity Catalog (and should be a group); tags and comments carry the business owner and contract. Impact comes from lineage: the lineage UI or `system.access.table_lineage` and `column_lineage` list downstream tables, notebooks, jobs and dashboards that read it in the retention window, and impact analysis (Beta) summarises it. For readers outside Databricks (a Fabric report, a SaaS export), OpenLineage events or the external lineage API fill the gap, so a change review can list every consumer before anyone alters a column.

---
## Warehouses and transformation

### Q34. How do Snowflake micro-partitions and pruning work, and how do they compare with Delta's data skipping?

**Short answer:** Snowflake stores tables as **micro-partitions**: immutable, compressed, columnar units created **automatically** in load order (the docs describe each as roughly 50 MB to 500 MB uncompressed; check the current docs). The metadata service keeps per-column **min and max**, distinct and null counts for each one, and the optimiser **prunes** micro-partitions whose ranges can't match the filters. Pruning works when data is **naturally ordered** by the filter column and fails when values are scattered; then a **clustering key**, maintained by the billed **Automatic Clustering** service, helps. Delta's equivalent is file statistics plus liquid clustering.

**Full answer:**

The analogy: a warehouse of numbered boxes, each with a label listing the lowest and highest order date inside. To find December orders, you read labels and open only boxes whose range overlaps December. If boxes were packed randomly, every label says "January to December" and you open them all.

**OmniRetail's month-5 crisis, part one:** the UK finance team's Snowflake account, inherited two years earlier with an acquired UK online retailer, held a copy of `fact_sales` loaded from a nightly export sorted by `order_id`. Its busiest report filtered with `TO_CHAR(order_date, 'YYYY-MM') = '2026-10'`, which hid the column from the micro-partition metadata, and queries filtering on `store_key` scanned almost every micro-partition anyway because of the load order. Thirty refreshes a day were thirty full scans, and the "slow dashboard" had been answered with a bigger warehouse, which is how a burn rate starts.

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
- Clustering is a **cost-benefit decision** on both platforms: Automatic Clustering and OPTIMIZE both burn compute. Cluster tables that are large, frequently queried with selective filters, and not naturally ordered.
- Snowflake's Iceberg tables (GA since 2024-06-10, with Iceberg v3 GA on 2026-05-07) and Horizon's Iceberg REST catalog mean a Snowflake-vs-Databricks choice no longer forces one storage format.


**Red flags:**
- "Snowflake has no indexes, so you can't tune it."
- "Add a clustering key to every table."
- Fixing slow queries only by resizing the warehouse.

**Interviewer follow-up:** *A query scans 98% of partitions despite a date filter. What do you check first?*

**Answer:** The query profile: partitions scanned vs total confirms the scan. Then the predicate: is the date column wrapped in a function or compared with a string? Then the data: `SYSTEM$CLUSTERING_INFORMATION` on the date column shows overlap depth; if the table was loaded out of date order (backfills, a sort by `order_id`), every micro-partition spans many dates. Fix the predicate first; if the layout is the problem, recluster once by date (an ordered `INSERT OVERWRITE` or CTAS), and add a clustering key only if new loads will keep scattering it.

**Interviewer follow-up:** *What is the Delta equivalent of "Partitions scanned vs total"?*

**Answer:** In the Databricks query profile, the scan node shows files and bytes read versus files pruned, and `EXPLAIN` shows the pushed filters. For a table-level view, `DESCRIBE DETAIL` gives the file count, and comparing bytes read with table size per query tells you how well skipping works. The fix is also parallel: liquid clustering on the filter columns instead of a Snowflake clustering key.

---

### Q35. How does Snowpipe ingest data, and how does it compare with Snowpipe Streaming, COPY INTO and Auto Loader?

**Short answer:** **Snowpipe** is Snowflake's **serverless, continuous file ingestion**: a `PIPE` wraps a `COPY INTO`, and an **event notification** (on Azure, Event Grid and a storage queue) tells it when files land, so they load within about a minute. Load metadata per file prevents duplicate loads within a history window. **Snowpipe Streaming** ingests **rows** through an SDK or REST API; its high-performance architecture went GA on Azure on 2025-11-05, with up to 10 GB/s per table and typically under 10 seconds to query. **`COPY INTO`** is the batch version. Databricks' equivalents are **Auto Loader** and Structured Streaming.

**Full answer:**

The analogy: `COPY INTO` is you driving to the depot to collect a batch of parcels when you choose. Snowpipe is a courier who is phoned automatically each time a parcel arrives at the depot, and delivers it. Snowpipe Streaming is a pneumatic tube: individual letters, no parcels, near-instant.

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
- File size matters for Snowpipe economics as for Auto Loader: thousands of tiny files cost more overhead than fewer files of tens to hundreds of megabytes; check Snowflake's current sizing guidance.
- Snowpipe's load metadata only remembers files for a limited period; reloading a file with the same name after that can duplicate data. Make downstream models idempotent anyway.

**Red flags:**
- "Snowpipe is real-time streaming."
- Running `COPY INTO` every minute on an always-on warehouse to imitate Snowpipe.
- No duplicate handling because "Snowpipe deduplicates".

**Interviewer follow-up:** *Files arrive but nothing loads. Where do you look?*

**Answer:** Along the chain: did the storage account emit the event (Event Grid subscription and its filters)? Did the message reach the storage queue? Does the notification integration have permission to read the queue (the consent and role assignment for Snowflake's service principal)? Is the pipe running (`SYSTEM$PIPE_STATUS`)? And did the `COPY` itself fail on file format, which shows in the copy history? Most failures are permissions or event filters, not Snowpipe.

**Interviewer follow-up:** *When would you choose Snowpipe Streaming over Snowpipe?*

**Answer:** When data is born as **events**, not files: till transactions, clickstream, IoT. Writing events to files just to load them adds latency and many small files. Snowpipe Streaming takes rows directly from an SDK or a Kafka connector and makes them queryable within seconds. If the producer only writes files, Snowpipe is simpler.

---

### Q36. An XL warehouse was left running and the compute bill hit $60K a month. How do you size, scale and control warehouses?

**Short answer:** Size for **query complexity**, scale out for **concurrency**, and **stop paying when idle**. A bigger Snowflake warehouse (each size roughly doubles compute and credit rate; check the docs) helps big joins and queries that **spill to remote storage**; **multi-cluster** warehouses absorb queueing. Databricks SQL warehouses (always Photon) have a size and a minimum and maximum **cluster count**, with **serverless** recommended. Control cost with **short auto-suspend**, **statement timeouts**, **budgets or resource monitors**, **separate tagged warehouses per workload**, and **query tuning first**: a pruned query on a Small beats a full scan on an XL.

**Full answer:**

**OmniRetail's month-5 crisis:** Swati Mhatre, the FinOps analyst, showed that monthly compute had climbed from about $22K to about **$60K** (the story's illustrative figures), with six causes. The three biggest: 31 scheduled Databricks jobs running on **all-purpose clusters**, which cost more per unit than job compute, because "that's the cluster the notebook was attached to" ($17K); a Snowflake **X-Large** warehouse that a UK finance analyst had resized for the month-end close and left with auto-suspend off, running mostly idle for two months ($14K); and dashboards running full scans because pruning failed ($9K, Q34). The rest: Fabric scaled from F64 to F128 after throttling ($8K, Q37), idle development SQL warehouses ($5K) and $7K of planned work. The first week's quick wins brought the run rate to about $27K.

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

**What Swati and you changed:**

| Change | Effect |
|---|---|
| Auto-stop of 10 minutes on every warehouse; policy blocks disabling it | Idle cost gone |
| Separate warehouses for BI, data science and ad hoc, each tagged | Chargeback per team |
| Jobs moved to job compute or serverless jobs, enforced by cluster policies | Lower unit cost for scheduled work |
| Pruning fixes and liquid clustering on the dashboard tables | Smaller warehouses became enough |
| Budgets and alerts on the billing system tables | Overspend seen in days, not at month end |

> 🔗 **Deep dive:** [Chapter 6](#de-warehouse-showdown) tells the $60K story in full, and the cost "why" is in [Azure cost optimisation architecture](#az-cost) and [FinOps and cloud economics](#ea-finops).

**What great candidates add:**
- **Bigger can be cheaper**: if an XL finishes a heavy job in a quarter of the time a Medium takes, it costs about the same and frees the warehouse sooner. Measure cost per query, not size.
- **Spill to remote storage** in Snowflake's profile is the classic sign that a query needs a larger size (or a better query); queueing is the sign it needs more clusters.

**Red flags:**
- "Scale up until it's fast."
- One shared warehouse for everyone, with no way to see who spends what.
- Disabling auto-suspend "because the first query of the day is slow".

**Interviewer follow-up:** *Shubhangi complains that the first dashboard load at 7:00 AM is slow after auto-stop. What do you do?*

**Answer:** Use serverless SQL warehouses, which start in seconds, so auto-stop costs almost nothing in latency. If that isn't available, schedule a light warm-up query a few minutes before 7:00 AM, or set a short schedule-based minimum during the morning window only. Also check that the dashboard uses cached results or pre-aggregated gold tables, so the first load is cheap. Keeping a warehouse running all night to save a few seconds is the most expensive possible fix.

**Interviewer follow-up:** *How do you stop someone from creating another always-on XL warehouse?*

**Answer:** Guard rails, not memos. Restrict who can create warehouses; use policies that enforce a maximum size and a maximum auto-stop; require cost tags; and alert on any warehouse running longer than N hours with no queries, using the billing and query history system tables (or Snowflake's resource monitors and account usage views). Then make the paved road easy: a self-service request that creates a correctly configured warehouse in minutes.

---

### Q37. How does Microsoft Fabric capacity work: CUs, bursting, smoothing and throttling?

**Short answer:** Fabric compute is a **capacity** (F2 to **F8192**, the number being **capacity units, CUs**) shared by every workspace on it. Operations can **burst** above the SKU; Fabric then **smooths** their usage: **interactive** work over 5 to 64 minutes, **background** work (Spark, pipelines, almost all Warehouse operations) over **24 hours**. Overuse becomes carryforward. **Throttling** stages: up to 10 minutes of future use is protected; 10–60 minutes **delays new interactive jobs by 20 seconds**; 60 minutes to 24 hours **rejects new interactive jobs**; beyond 24 hours **rejects everything new**. Running jobs are never throttled.

**Full answer:**

The analogy: a mobile phone contract with a data allowance that is averaged over time. You can stream a film in one go (bursting); the usage is spread over the next day (smoothing). Use far more than the allowance and the network first slows you down, then refuses new streams, until your allowance recovers.

**OmniRetail's month-5 review:** on the last working day of month 4, Shubhangi's 7:00 AM dashboard on the F64 capacity failed with `CapacityLimitExceeded`. Overnight Warehouse loads, which Fabric counts as background work and smooths over 24 hours, didn't fail; but they used up so much future capacity that new interactive Power BI requests were first delayed and then rejected. The quick fix was to scale to F128, and nobody scaled it back: $8K of the $60K bill. Nothing was "broken"; the capacity was simply overdrawn by one workload at the expense of another. The Chapter 6 decision put BI back on F64 (`fcomnibiprod`), with background loads moved out of the dashboard window.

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
- The **Fabric Capacity Metrics app** is the evidence: it shows CU use by item and operation, smoothing, carryforward and throttling events. Read it before resizing anything.
- **F64** is a licensing threshold too: from F64 up, users with a free licence can view Power BI content; below it, viewers need Pro or PPU. Capacity sizing is partly a licensing decision.

**Red flags:**
- "Fabric throttling means a job failed." (Running jobs are never throttled.)
- Sizing a capacity from peak minute usage, ignoring smoothing.
- Putting the CEO's reports and the data science team's Spark experiments on one small capacity.

**Interviewer follow-up:** *Why were the overnight loads not throttled, while the reports were?*

**Answer:** Two reasons. Jobs already running are never throttled, so the loads kept going. And throttling stages apply first to **new interactive** requests (delays, then rejections), while background requests are only rejected in the last stage, after 24 hours of future capacity is used. Smoothing spread the loads' background usage across the next 24 hours, which used up the headroom the interactive reports needed at 7:00 AM.

**Interviewer follow-up:** *Swati asks whether pausing the capacity overnight saves money. Does it?*

**Answer:** Pausing stops billing for the capacity while paused, so for a capacity idle at night it can save money. But pausing settles any accumulated carryforward immediately as a charge, and while paused, nothing runs: no refreshes, no pipelines, and mirroring replication stops. It suits dev and test capacities on a schedule; for production, it is usually better to right-size and schedule background work into quiet hours.

---

### Q38. How do dbt incremental models work, and what goes wrong with them?

**Short answer:** An **incremental model** builds the full table once, then processes **only new or changed rows** on later runs. You set `materialized='incremental'`, filter inside `{% if is_incremental() %}`, set a **`unique_key`** for upserts, and choose an **`incremental_strategy`** your adapter supports (`append`, `merge`, `delete+insert`, `insert_overwrite`, `microbatch`). `on_schema_change` handles new columns and `--full-refresh` rebuilds. The classic bugs are **late data** missed by a strict `>` filter, **duplicate keys** in the batch, **schema drift**, and logic changes that only affect new rows.

**Full answer:**

The analogy: a diary you add to each evening instead of rewriting from page one. It works until someone tells you about something that happened last Tuesday; if you only ever write after the last entry, last Tuesday is never corrected.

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

**The dbt landscape in 2026, briefly:**
- **dbt v2** went GA on 2026-09-16, the Rust engine formerly called Fusion, shipped as **"dbt"** (free, proprietary licence) and **"dbt OSS"** (Apache 2.0). **dbt Core 1.12.8** is still maintained. Fivetran and dbt Labs completed their merger on 2026-06-01.
- The v2 adapter list includes Databricks and Snowflake but **not Microsoft Fabric**. For Fabric, the Microsoft-maintained **`dbt-fabric`** (a v1 adapter, Fabric Data Warehouse only) and **`dbt-fabricspark`** (Lakehouse) run on dbt Core, and the **Fabric dbt job** (GA September 2026) runs dbt Core 1.11. Note that `dbt-fabric` supports Entra service principals but not managed identity, which matters for OmniRetail's no-secrets rule.
- Model **contracts** (since 1.5) enforce column names and types before the build; **unit tests** (since 1.8) test SQL logic and should run in dev and CI, not production.

> 🔗 **Deep dive:** [Chapter 3](#de-adf-orchestration) covers running dbt from Lakeflow Jobs, Airflow and Fabric; [Chapter 8](#de-quality-governance) covers contracts and tests.

**What great candidates add:**
- **Lookback windows** are the cheap answer to late data: re-process the last N days on every run with `merge` or `insert_overwrite`, so corrections land automatically; size N from the measured lateness.
- An incremental model's correctness depends on its **source being complete** for the window. If silver itself is loaded late, the gold incremental run must depend on silver's freshness check, not just on the clock.
- A logic change to an incremental model affects only rows processed after the change. Plan a `--full-refresh` (or a targeted backfill) as part of the change, and know how long it takes on the full history.

**Red flags:**
- `where updated_at > (select max(updated_at) from {{ this }})` with no lookback and no thought about late rows.
- `append` on data that can be corrected.
- Never running a full refresh in CI against a sample, so the first full rebuild in production is also the first test of it.

**Interviewer follow-up:** *Finance corrects a store's sales for last week. Your incremental model has a 3-day lookback. What happens?*

**Answer:** The correction lands in silver with an `order_date` eight days ago, outside the lookback, so the gold model never re-reads it and gold silently disagrees with silver. Options: filter on an **updated timestamp** (when the row changed) rather than the business date, and re-aggregate every date touched by changed rows; or run a periodic wider lookback (for example 35 days, weekly); or trigger a targeted backfill for the affected dates from a correction event. The reconciliation check before gold publish (Tier 1, Q16) is what catches the gap if all else fails.

**Interviewer follow-up:** *Would you move OmniRetail to dbt v2 now?*

**Answer:** For the Databricks projects, it is a reasonable plan: upgrade to dbt Core 1.12 first, run the v2 parser in CI to find incompatibilities, use the autofix tool, then switch. For anything targeting Fabric Data Warehouse, not yet: v2's adapter list doesn't include Fabric, so those projects stay on dbt Core 1.x with `dbt-fabric`. I would also decide deliberately between "dbt" (proprietary, more features) and "dbt OSS" (Apache 2.0), because they can't share a Python environment and the licence matters to procurement.

---

## Rapid-fire round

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

- [Tier 1](#de-interview-tier1): ETL vs ELT, batch vs streaming, medallion, idempotency, MERGE, SCD, star schemas, watermark loads, CDC basics, ADF components, integration runtimes, triggers, Parquet vs Delta, partitioning and data quality.
- [Tier 3](#de-interview-tier3): CDC at scale, platform trade-offs, vector sync and data FinOps.
- [The OmniRetail Data story](#de-story) and the [cheat sheet](#de-cheatsheet).
- Chapters: [ELT and medallion](#de-elt-medallion), [connecting operational databases](#de-oltp-ingestion), [ADF and orchestration](#de-adf-orchestration), [Spark internals](#de-spark-internals), [Delta and streaming](#de-delta-streaming), [warehouses](#de-warehouse-showdown), [vector pipelines](#de-vector-pipelines), [quality, governance and FinOps](#de-quality-governance).
- Related tracks: [System Design: data pipelines](#sd-data-pipelines), [Messaging: Kafka and Event Hubs](#messaging-kafka), [Messaging: delivery and idempotency](#messaging-delivery), [Databases: execution plans](#db-execution-plans), [Enterprise Architecture: data and AI governance](#ea-data-ai), [Enterprise Architecture: FinOps](#ea-finops), [Azure: cost optimisation](#az-cost), [Security: managed identities](#sec-managed-identity).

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
