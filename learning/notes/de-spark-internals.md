---
title: Chapter 4 · Azure Databricks and Apache Spark internals
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: How Spark really runs your code on Azure Databricks (driver and executors, jobs, stages and tasks, lazy evaluation, narrow and wide transformations, the shuffle, Catalyst, Tungsten, Photon and Adaptive Query Execution), what changed in Spark 4.x, and how to diagnose and fix the four Spark killers (skew, spill, OOM and small files) from the Spark UI, with PySpark fixes, broadcast thresholds and the choice between job, all-purpose and serverless compute.
---

## In short

Spark is a **kitchen brigade**. The **driver** is the head chef: it reads your order (your code), plans the menu, splits the work into tickets and hands them out. The **executors** are line cooks at their own stations, each working on a slice of the ingredients. Most of the time the brigade is astonishingly fast. Then one cook gets handed every order for table 12, the walk-in freezer fills up and food goes on the floor, or someone asks the head chef to carry the whole buffet back to the pass. Those are skew, spill and OOM, and they're why one task out of a hundred can run for 45 minutes and die.

This chapter teaches you to see what the brigade is doing:

- **How Spark runs code.** Driver vs executors. An action triggers a **job**; the job splits into **stages** at every **shuffle**; each stage runs one **task** per partition. Transformations are **lazy** until an action. **Narrow** transformations stay on one partition; **wide** ones move data across the network.
- **How Spark optimises it.** **Catalyst** turns your DataFrame code into a logical plan, optimises it and picks a physical plan. **Tungsten** and **whole-stage code generation** make the plan run close to the metal. On Databricks, **Photon** swaps in a vectorised C++ engine. **Adaptive Query Execution (AQE)** re-plans at runtime: it coalesces small partitions, splits skewed ones and switches join strategies.
- **What changed in Spark 4.x.** Spark is at **4.3.0**. **ANSI SQL mode is on by default** since 4.0, so bad casts and overflows now fail instead of quietly becoming nulls. **VARIANT** is a first-class type for semi-structured data.
- **The four Spark killers**, each with its signature in the Spark UI and its PySpark fix: **skew** (salting and AQE skew join), **spill** (partition sizing and memory), **OOM** (collect, broadcast and executor sizing) and **small files** (optimised writes, OPTIMIZE and auto compaction).
- **Where to run it.** Job compute vs all-purpose compute vs serverless.

Key facts to anchor on:

- `spark.sql.autoBroadcastJoinThreshold` defaults to **10 MB**. AQE's skew join treats a partition as skewed when it's more than **5 times the median and over 256 MB**. AQE's coalescing aims at **64 MB** partitions by default.
- AQE's skew handling works on **joins**. It doesn't split a skewed **window function** or a non-combinable aggregation.
- Databricks recommends **liquid clustering** instead of partitioning and ZORDER for new tables, and **predictive optimization** is on by default for Unity Catalog managed tables.

> 🔗 **Deep dive:** the 5 TB of orders arrive in bronze through the CDC path built in [Chapter 2](#de-oltp-ingestion), and the ingestion that lands them is orchestrated as in [Chapter 3](#de-adf-orchestration). Delta Lake's transaction log and liquid clustering are covered in depth in [Chapter 5](#de-delta-streaming).

## The 6:00 AM pipeline failure

### Month 3, Wednesday 03:10: task 87 of 100

07:04 on a Wednesday. Your phone lights up on the kitchen table: a message from Shubhangi Nerurkar with a screenshot of the executive dashboard. The date in its corner says **yesterday**. Under it, four words: "Is this real? Board's at nine." You open the job page on your phone, toast in hand, and see a red run that started before three and failed at 06:20. Here's what happened while you slept.

By month 3, ingestion is quiet. The metadata-driven framework from Chapter 3 lands every table on time, and the orders history in `omni.bronze.orders_raw` has grown to **5 TB** of Delta. The job that turns it into `gold.fact_sales` is `daily_orders_enrichment`, a PySpark notebook that **Dinesh Lokhande** ported from the old reporting scripts. It worked well for two years at a tenth of the size.

At 03:10 on Wednesday, the job's main stage starts 100 tasks. **Ninety-nine finish in about two minutes.** One, task 87, keeps running. At 03:40 it's still running. At 03:55 the executor running it dies:

```text
ExecutorLostFailure (executor 14 exited caused by one
of the running tasks)
Reason: Remote RPC client disassociated. Likely due to
containers exceeding thresholds, or network issues.
Check driver logs for WARN messages.
...
java.lang.OutOfMemoryError: Java heap space
```

Spark retries the task on another executor. It runs for another 40 minutes and dies the same way. After the fourth attempt, the job fails at 06:20. At 07:00, **Shubhangi Nerurkar**'s dashboard shows yesterday's sales.

### 07:30: what the Spark UI showed

You open the Spark UI for the failed run with **Vrushali Dandekar**, the platform lead. The Stages tab tells the story in one table. These are the summary metrics for stage 14, the join of orders to stores:

| Metric | Min | 25th percentile | Median | 75th percentile | Max |
|---|---|---|---|---|---|
| Duration | 1.6 min | 1.8 min | 1.9 min | 2.1 min | **45 min (failed)** |
| Shuffle read size | 3.4 GB | 3.7 GB | 3.9 GB | 4.1 GB | **243 GB** |
| Spill (memory) | 2.1 GB | 2.4 GB | 2.6 GB | 2.9 GB | **611 GB** |
| Spill (disk) | 0.9 GB | 1.0 GB | 1.1 GB | 1.2 GB | **198 GB** |
| GC time | 2 s | 3 s | 3 s | 4 s | **19 min** |

*Illustrative numbers. The shape is what matters: the median task is fine, the maximum task is sixty times bigger.*

The max task read **243 GB** of shuffle data when the median read 3.9 GB. That's **skew**: one partition holds far more rows than the others. Every task also spilled, which is **spill**: partitions too big for the memory each task has. And the big one spilled hundreds of gigabytes, thrashed the garbage collector and finally threw **OOM**.

The hot key takes one query to find:

```python
(spark.table("omni.bronze.orders_raw")
      .groupBy("store_id").count()
      .orderBy("count", ascending=False)
      .show(5))
# store_id   count
# ONL-001    ~38% of all order lines
# LDN-OXF    ~0.4%
# NYC-HSQ    ~0.4%
# ...
```

`ONL-001` is the e-commerce channel. Years ago, someone recorded every online order against one virtual "store" so that store-level reports would include web sales. As online grew to 38% of all order lines, one store became a mega-store, and every row with that key hashes to the same shuffle partition.

```mermaid
pie title Order lines by store_id, month 3, illustrative
  "ONL-001, the online channel" : 38
  "Top 10 physical mega-stores" : 6
  "Remaining 590 stores" : 56
```

*Hash partitioning sends every row with the same key to the same partition. A key that holds 38% of the rows makes one partition hold 38% of the data.*

### Why AQE didn't save it

Spark 3.2 and later turn on **Adaptive Query Execution** by default, and AQE has a skew-join feature built for exactly this. Two things stopped it:

1. **AQE was off.** The notebook started with `spark.conf.set("spark.sql.adaptive.enabled", "false")`, copied years ago from a forum answer about an old Spark 2 problem. Nobody remembered why it was there.
2. **The shuffle partitions were fixed at 100**, also from the old notebook, sized for a table a tenth of today's.

`silver.dim_store`, the SCD2 store dimension, is about 40 MB because it carries store polygons and opening-hours history. That's over the 10 MB broadcast threshold, so Spark chose a **sort-merge join**, shuffled 5 TB of orders by `store_id`, and sent 38% of them to task 87.

### Thursday: the other two killers

Fixing the join is not the end of the week. Two more problems surface:

- **2 million small files.** `omni.bronze.orders_raw` holds about 2.1 million Parquet files averaging a few megabytes. The table was partitioned by `store_id` and `order_date`, and the CDC stream appends every few minutes. About 600 stores times hundreds of days times many small appends equals millions of tiny files. Just **listing and opening** them takes the job's first 25 minutes, and the driver spends that time planning.
- **Spill everywhere.** Even the "healthy" tasks spill 2 to 3 GB each, because 100 shuffle partitions for roughly 630 GB of shuffle data leave about 4 GB per task even without the hot key. On the cluster's workers, each task gets well under that in execution memory.

And **Swati Mhatre**, the FinOps analyst, has a question of her own: why does this job run on an **all-purpose cluster** that also hosts six people's notebooks, and why did four failed retries keep 40 workers busy for three hours?

```mermaid
timeline
  title Month 3, the week of task 87
  section Wednesday
    03.10 : Stage 14 starts 100 tasks
    03.12 : 99 tasks finish in about two minutes
    03.55 : Task 87 dies with OutOfMemoryError
    06.20 : Fourth attempt fails and the job fails
    07.00 : Executive dashboard shows yesterday
    07.30 : Spark UI shows 243 GB in one task
  section Thursday
    10.00 : Small files found, 2.1 million in bronze orders
    14.00 : Spill measured on every task
    16.00 : Swati asks why jobs run on all-purpose compute
  section Friday
    11.00 : Review and the four-killers plan
```

*Skew made the failure, spill made it slow, OOM made it fatal, and small files made every attempt start late.*

> **Mini-challenge:** At 07:35 someone suggests the quick fix: "Double the workers to 80 and rerun before the board meeting." Will the rerun finish?

<details><summary>Answer</summary>

Almost certainly not. Task 87 is **one task on one core**; 80 workers give the other 99 tasks more room, but task 87 still has to sort 243 GB with the same per-task memory and dies the same way. You'd pay for twice the cluster for the same failure. The fast, safe fix that morning is the one the review found: prune `dim_store` so it broadcasts, or turn AQE back on, and rerun.

</details>

### What the review found

At Friday's blameless review, you start with the obvious: "Dinesh's job was right for the data it was written for. The data grew 10 times, the platform let a 2019 setting ride along into 2026, and nothing told us one key held 38% of the rows. We fix the system." The findings:

1. **No platform defaults.** Notebooks could turn off AQE, fix shuffle partitions and run on any cluster. There's no review of Spark settings.
2. **No skew visibility.** Nobody measured key distribution, so a slowly growing hot key went unnoticed for years.
3. **The wrong join.** A 40 MB dimension that could have been broadcast after dropping two unused columns forced a 5 TB shuffle.
4. **A table layout designed for a different decade.** Partitioning by a high-cardinality key plus frequent appends created millions of small files.
5. **The wrong compute.** A scheduled production job on shared, interactive, all-purpose compute.
6. **Retries that repeat the same failure.** A deterministic OOM retried four times is four times the cost and no extra chance of success.

The rest of this chapter explains the machinery behind each finding, then fixes them one by one.

## Under the hood

### Driver and executors: the head chef and the line cooks

**In plain English:** one process plans the work and many processes do it. If you understand which is which, you know whose memory you're using with every line of code.

When `daily_orders_enrichment` runs on Azure Databricks, three kinds of process are involved:

- **The driver** runs your notebook or script. It holds the `SparkSession`, turns DataFrame code into plans, splits each plan into stages and tasks, schedules tasks onto executors, tracks their progress and collects any results you ask for. There's one driver per application.
- **Executors** are JVM processes on the worker nodes. Each has a number of **cores** (task slots) and a slice of memory. An executor runs tasks, keeps shuffle files and cached data, and reports back to the driver.
- **The cluster manager** (Databricks' own, on Azure VMs) starts and stops the machines. On **serverless** compute, Databricks manages all of this and you don't see the machines at all.

The head-chef analogy has one sharp edge worth remembering: **the head chef also has hands**. Anything that pulls data *to the driver* (`collect()`, `toPandas()`, building a broadcast table) uses the driver's memory, and a driver that runs out of memory kills the whole application, not one task.

```mermaid
flowchart LR
  NB["Notebook or job task"] --> DRV["Driver<br/>SparkSession, planner, scheduler"]
  DRV --> CM["Databricks cluster manager"]
  CM --> W1["Worker 1<br/>executor, 16 task slots"]
  CM --> W2["Worker 2<br/>executor, 16 task slots"]
  CM --> W3["Worker n<br/>executor, 16 task slots"]
  DRV -->|"tasks"| W1
  DRV -->|"tasks"| W2
  DRV -->|"tasks"| W3
  W1 <-->|"shuffle blocks"| W2
  W2 <-->|"shuffle blocks"| W3
  W1 --> LAKE["Azure Data Lake Storage<br/>stomnilakeprod"]
  W2 --> LAKE
  W3 --> LAKE
  UC["Unity Catalog<br/>omni.bronze, silver, gold"] --> DRV
```

*The driver plans and schedules; executors read, compute, shuffle and write. Data never flows through the driver unless you ask it to.*

#### A worked example: counting the brigade

OmniRetail's job cluster for `daily_orders_enrichment` has 40 workers with 16 cores each (illustrative, and the numbers used later in this chapter):

| Piece | How many | What that means |
|---|---|---|
| Driver | 1 | Plans every stage; holds any broadcast table while building it |
| Executors | 40, one per worker | Each runs up to 16 tasks at once |
| Task slots | 40 × 16 = 640 | At most 640 partitions processed at the same moment |
| Stage 14's tasks | 100 | Only 100 of 640 slots busy; 540 idle from the start |

That last row is a quiet second finding: with 100 shuffle partitions, five-sixths of the cluster had nothing to do even before task 87 went wrong.

> **Boundary check:** more executors add parallelism only up to the number of partitions in a stage, and do nothing for a task that's already too big. The driver doesn't scale out at all: there's exactly one, so anything that funnels data to it has a hard ceiling.

**Edge cases and exceptions:**

- **The driver as a bottleneck without OOM.** Planning a query over 2.1 million files, or scheduling 200,000 tiny tasks, keeps the driver busy while executors wait. If executors are idle and the driver's CPU is pegged, look at files and task counts.
- **Lost executors lose shuffle files.** When an executor dies, the shuffle files it wrote may have to be recomputed by re-running earlier stages. One OOM can therefore cost more than one task.

### Jobs, stages and tasks

**In plain English:** Spark breaks your work into a tree. Each request for a result is a job, each job splits wherever data must be reshuffled, and each piece is cut into one small task per chunk of data.

**The everyday analogy:** a wedding banquet. The booking is the job. Each course is a stage: all the starters must leave the kitchen before the mains are plated, because the same counters are needed. Each plate is a task, and every plate in a course goes through the same steps. Where the analogy breaks: a kitchen can start the mains while the last starter is served; a Spark stage normally waits for every task of the stage before it.

Spark breaks work into three levels, and the Spark UI is organised the same way.

- A **job** is created by each **action**: `write`, `count`, `collect`, `show`, `saveAsTable`. One notebook cell can create several jobs.
- A job is split into **stages** at every **shuffle boundary**. Inside a stage, data flows through a pipeline of operations without leaving the executor.
- A stage runs one **task per partition** of its data. A task is the unit of scheduling: one core, one partition, one attempt. Stage 14 had 100 tasks because the shuffle produced 100 partitions.

```mermaid
flowchart LR
  subgraph s1["Stage 12: scan orders"]
    A1["Read Delta files<br/>filter, project"] --> A2["Shuffle write<br/>hash by store_id"]
  end
  subgraph s2["Stage 13: scan dim_store"]
    B1["Read dim_store<br/>filter current rows"] --> B2["Shuffle write<br/>hash by store_id"]
  end
  subgraph s3["Stage 14: join, 100 tasks"]
    C1["Shuffle read<br/>one partition per task"] --> C2["Sort-merge join"]
    C2 --> C3["Project and aggregate"]
  end
  A2 --> C1
  B2 --> C1
  C3 --> D1["Stage 15: write<br/>gold.fact_sales"]
```

*Two scan stages write shuffle files, the join stage reads them. Every arrow between stages is network and disk; every arrow inside a stage is memory.*

The number of tasks in a stage comes from different places:

| Stage reads from | Number of tasks decided by |
|---|---|
| Files (Delta, Parquet) | Input split size and file layout (`spark.sql.files.maxPartitionBytes`, file sizes) |
| A shuffle | `spark.sql.shuffle.partitions`, or AQE's coalescing and skew splitting if AQE is on |
| JDBC | `numPartitions` with `partitionColumn`, `lowerBound` and `upperBound`; **one task** if you don't set them |

That last row is a second way to get "one task runs forever": a JDBC read from Azure SQL with no partitioning options is a single task reading the whole table through one connection. OmniRetail avoids JDBC for big reads entirely; bronze is fed by CDC ([Chapter 2](#de-oltp-ingestion)).

> **Boundary check:** "one task per partition" is the rule that makes everything else in this chapter true. It's why a stage can never finish before its biggest partition does, and why adding cores never helps a single huge task.

> **Mini-challenge:** A notebook cell does `df = orders.join(dim_store, "store_id")`, then `print(df.count())`, then `df.write.saveAsTable("omni.gold.tmp")`. How many jobs run, and how many times is the join computed?

<details><summary>Answer</summary>

At least two jobs, one per action (Spark may add small extra jobs, for example to compute a broadcast or sample data). The join runs **twice**, once for `count()` and once for the write, because nothing was cached or saved in between. On 5 TB that's an expensive print statement. Write once, then count the table.

</details>

### Lazy transformations and actions

**In plain English:** writing a transformation is writing a recipe, not cooking it. Spark cooks only when you ask for a result, and then it can reorganise the whole recipe first.

Transformations (`filter`, `select`, `join`, `groupBy`, `withColumn`) don't do anything when you call them. They add a step to a **plan**. Only an **action** makes Spark run the plan. That's **lazy evaluation**, and it's what lets Catalyst optimise the whole pipeline at once: it can push a filter written at the end of your code down into the file scan at the start.

The analogy is a restaurant order. A waiter who ran to the kitchen after every word ("steak", "medium", "no, chips instead") would waste everyone's time. Spark waits until you say "that's all" (the action), then plans the whole meal. Where the analogy breaks: a waiter writes the order down once. Spark re-reads the whole recipe from the top for every action, which is why a DataFrame used twice is computed twice.

```mermaid
sequenceDiagram
  participant N as Notebook
  participant D as Driver
  participant C as Catalyst
  participant S as DAG scheduler
  participant E as Executors
  N->>D: orders = spark.table, then filter, then join
  D-->>N: returns instantly, a plan only
  N->>D: write.saveAsTable gold.fact_sales
  D->>C: analyse and optimise the logical plan
  C-->>D: physical plan with exchanges
  D->>S: submit job
  S->>S: split into stages at each exchange
  S->>E: launch tasks for stage 12 and stage 13
  E-->>S: shuffle files written
  S->>E: launch 100 tasks for stage 14
  E-->>D: task results and metrics
  D-->>N: job complete
```

*Nothing touches the data until the action. Then the whole plan is optimised together.*

Two consequences catch people out:

- **Errors appear late.** A bad cast written in cell 3 fails when the write in cell 9 runs. Under ANSI mode (below), more of those errors are real failures rather than silent nulls.
- **Recomputation.** If two actions use the same DataFrame, Spark computes it twice unless you `cache()` it. Caching a 5 TB DataFrame is rarely the answer; writing an intermediate Delta table usually is.

#### A worked example: the filter written last, applied first

Dinesh's original notebook read all of `orders_raw`, joined, added columns, and only in its final cell filtered to the last three days. Because nothing runs until the write, Catalyst sees the whole plan at once and moves that filter to the scan:

| | What the code says | What actually runs |
|---|---|---|
| Step 1 | Read `orders_raw` (5 TB) | Read only files whose statistics can hold the last three days |
| Step 2 | Join to `dim_store` | Join the small slice |
| Step 3 | Filter `order_date >= today - 3` | Already applied at step 1 |

The filter "moved" because laziness let the optimiser see it. It moves only when it's on a column the scan can use. A filter on a column computed by a Python UDF stays where you wrote it.

**Edge cases and exceptions:**

- **Hidden actions.** `display()`, schema inference on JSON or CSV, and some `describe()` calls run jobs. If a "planning-only" cell takes minutes, it isn't planning only.
- **`cache()` is lazy too.** It caches on the next action, and only the partitions that action touches. A `cache()` followed by `limit(10).show()` caches almost nothing.

### Narrow vs wide transformations, and the shuffle

**In plain English:** some steps can be done where the data already sits; others need rows from everywhere brought together. The second kind is the shuffle, and it's where most of a job's time and most of its failures live.

A **narrow** transformation produces each output partition from **one** input partition: `filter`, `select`, `withColumn`, `map`. No data moves between executors; Spark chains them inside one stage.

A **wide** transformation needs rows from **many** input partitions to produce one output partition: `groupBy`, `join` (unless broadcast), `distinct`, `orderBy`, `repartition`, window functions with `partitionBy`. Spark has to **shuffle**: every task writes its rows into buckets by the hash of the key, on local disk, and every task in the next stage fetches its bucket from every executor.

The shuffle is the post room of a large office. Every desk sorts its outgoing letters into pigeonholes by department, then every department collects its letters from every desk. It works, but it's the slowest thing in the building: it writes to disk, crosses the network, and creates a stage boundary. And if one department receives 38% of all the post, one person spends all night opening letters.

```mermaid
flowchart LR
  subgraph narrow["Narrow: no movement"]
    P1["Partition 1"] --> F1["filter and select"]
    P2["Partition 2"] --> F2["filter and select"]
  end
  subgraph wide["Wide: shuffle by store_id"]
    Q1["Partition 1"] --> H1["Hash buckets"]
    Q2["Partition 2"] --> H2["Hash buckets"]
    H1 --> R1["Reducer: stores A to M"]
    H2 --> R1
    H1 --> R2["Reducer: ONL-001 only"]
    H2 --> R2
  end
```

*Narrow steps stay in place. Wide steps send every row with the same key to the same reducer, which is how one key becomes one enormous task.*

> 🔗 **Deep dive:** hot keys aren't unique to Spark. The System Design track covers the same problem for sharded databases in [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem) and [Hot-key fixes](#sd-replication-sharding/h-hot-key-fixes), where salting a key is one of the standard answers.

> **Aha!** Skew is not a Spark bug. It's the shuffle doing exactly what it promises: **all rows with the same key meet in the same place**. That guarantee is what makes joins and aggregations correct. The fix is either to avoid the shuffle (broadcast), split the hot key on purpose (salting, AQE skew join), or change the key.

#### A worked example: what stage 14's shuffle really moved

Before the fix, stage 12 wrote every needed orders column, hashed by `store_id`, into 100 buckets (illustrative sizes, consistent with the Spark UI table above):

| Bucket | Share of rows | Shuffle data |
|---|---|---|
| The bucket `ONL-001` hashed to | about 38% | 243 GB |
| Each of the other 99 | about 0.6% each | about 3.9 GB each |
| **Total** | 100% | about **630 GB** |

Broadcasting `dim_store` removes this shuffle entirely: zero bytes of orders cross the network for the join. Pruning columns before a shuffle you can't avoid shrinks every row in it.

> **Boundary check:** you can't eliminate every shuffle: aggregations, distinct counts and big-to-big joins need one. What you control is **how much** data crosses (prune and filter first), **how many** buckets it lands in, and whether one key can dominate a bucket.

**Edge cases and exceptions:**

- **Null keys are a key.** Every row with a `NULL` join key hashes to the same bucket. Filter them before an inner join; route them separately for a left join (see the first war story).
- **`coalesce()` is narrow, `repartition()` is wide.** `coalesce(10)` merges partitions without a shuffle but can leave a few tasks doing all the work; `repartition(10)` shuffles everything to balance it.
- **Two hot keys can collide.** Two large stores can hash to the same bucket by chance. Skew can come from the hash, not only from one key.

### Catalyst: from your code to a physical plan

**In plain English:** Catalyst reads what you asked for, rewrites it into the cheapest equivalent it can find, and chooses how each step will run.

**The everyday analogy:** a satnav. You say where you want to go; it checks the road names exist (analysis), drops pointless detours (logical optimisation), then picks motorway or back roads from what it knows about traffic (physical planning). Where the analogy breaks: a satnav with last year's traffic data picks last year's best route. Catalyst with stale table statistics does the same.

Every DataFrame or SQL query goes through **Catalyst**, Spark's optimiser, in four phases:

1. **Analysis.** The unresolved plan ("a table called `orders`, a column called `store_id`") is checked against the catalog (Unity Catalog on Databricks). Names, types and functions are resolved. A typo fails here.
2. **Logical optimisation.** Rule-based rewrites that are always good: **predicate pushdown** (filter early), **column pruning** (read only the columns used), constant folding, simplifying expressions, and join reordering if statistics allow.
3. **Physical planning.** Catalyst generates one or more physical plans and picks one using a cost model and statistics. This is where the **join strategy** is chosen (broadcast hash, shuffle hash or sort-merge) and where **exchanges** (shuffles) are placed.
4. **Code generation.** The chosen plan is compiled into Java bytecode by whole-stage code generation (next section).

With AQE on, there's a fifth step at runtime: after each shuffle stage finishes, AQE **re-optimises the rest of the plan** using the real sizes it just measured.

```mermaid
flowchart LR
  Q["DataFrame or SQL"] --> U["Unresolved<br/>logical plan"]
  U -->|"analysis, Unity Catalog"| L["Resolved<br/>logical plan"]
  L -->|"rules: pushdown, pruning"| O["Optimised<br/>logical plan"]
  O -->|"cost model, statistics"| P["Physical plan<br/>join strategy, exchanges"]
  P -->|"whole-stage codegen"| B["Generated code<br/>or Photon operators"]
  B --> X["Execution"]
  X -->|"stage finished, real sizes"| AQE["AQE re-optimises<br/>remaining stages"]
  AQE --> P
```

*Catalyst plans with estimates; AQE corrects the plan with facts as each stage completes.*

You can read every phase with `df.explain(mode="extended")`, and statistics with `mode="cost"`. Look for `Exchange hashpartitioning(store_id, 100)` (a shuffle into 100 partitions), `SortMergeJoin` vs `BroadcastHashJoin`, and `PushedFilters` on the scan.

#### A worked example: reading the plan for the join

Before the fix, the formatted plan for the join showed, in shortened form:

```text
SortMergeJoin [store_id], [store_id], LeftOuter
:- Sort [store_id]
:  +- Exchange hashpartitioning(store_id, 100)
:     +- Scan orders_raw
+- Sort [store_id]
   +- Exchange hashpartitioning(store_id, 100)
      +- Scan dim_store  (all 14 columns)
```

Three things to read in it: `SortMergeJoin` (not broadcast), `hashpartitioning(store_id, 100)` (the fixed 100 partitions) and "all 14 columns" on the dimension (the 40 MB that missed the threshold). After pruning, the same query shows `BroadcastHashJoin`, and no `Exchange` above the orders scan.

> **Boundary check:** Catalyst can only optimise what it can see. A Python UDF is a black box: no filter pushes through it and no statistic describes its output. Its cost-based choices are only as good as the statistics; Unity Catalog managed tables keep them fresh through predictive optimisation, other tables may not.

### Tungsten and whole-stage code generation

**In plain English:** once the plan is chosen, Tungsten makes it cheap to run: rows packed as raw bytes, memory managed by Spark itself, and several steps compiled into one tight loop.

Catalyst decides *what* to run. **Tungsten** is the set of changes that make it run fast on a JVM:

- **Binary row format.** Rows are stored as compact bytes (`UnsafeRow`) rather than Java objects, which cuts memory and garbage collection.
- **Explicit memory management.** Spark allocates and frees its own memory pages for sorts, hash tables and aggregation buffers, partly off-heap.
- **Cache-aware algorithms.** Sorts and hash tables are laid out to use CPU caches well.

**Whole-stage code generation** fuses the operators in one stage (scan, filter, project, aggregate) into a single generated Java function with a tight loop, instead of calling each operator's `next()` method per row. In `explain()` output, operators inside a fused stage are marked with `*(n)`. The analogy is a kitchen that preps a dish in one smooth motion at one station, instead of passing the plate between five cooks for each ingredient.

Two things break codegen and send rows back through slower paths: **Python UDFs** (rows are shipped to a Python worker and back) and very wide expressions that exceed generated-code size limits. Replacing a Python UDF with built-in functions is often the single biggest speed-up in a legacy notebook.

> **Boundary check:** Tungsten speeds up each row's processing, not the shape of the job. Skew, spill and small files are distribution problems; a faster inner loop just reaches them sooner.

> **Mini-challenge:** A legacy stage applies a Python UDF `clean_sku(s)` that upper-cases and trims SKU codes. The plan shows `BatchEvalPython` and no `*(n)` marker around it. What would you change, and what do you expect?

<details><summary>Answer</summary>

Replace it with built-ins: `F.upper(F.trim(F.col("sku")))`. The stage goes back into code generation (and into Photon where it's on), rows stop travelling to a Python worker and back, and Catalyst can now push filters on `sku` through it. A UDF that only calls string functions is pure overhead.

</details>

### Photon

**In plain English:** Photon is a faster engine that Databricks slots in underneath Spark. Same plans, same results, different motor.

**The everyday analogy:** fitting a more powerful engine to a delivery van. Every route gets quicker. A van stuck behind one enormous parcel that must be unloaded by hand still waits, just with the engine running more efficiently.

**Photon** is Databricks' native, vectorised query engine written in C++. Catalyst still plans the query; Photon **executes** the physical operators it supports, processing columns in batches with CPU vector instructions, and falls back to regular Spark for anything it doesn't support.

What to know as an architect:

- Photon is **always on** for serverless compute, SQL warehouses and serverless pipelines. On classic compute it's on by default in the UI, but through the API you must set `runtime_engine = PHOTON` yourself.
- It doesn't run UDFs, the RDD or Dataset APIs, or stateful streaming, and it gives no gain on queries under about two seconds.
- Some features need it: predictive I/O and dynamic file pruning in `MERGE`, `UPDATE` and `DELETE`.
- In the Spark UI, Photon operators are named `Photon...`. A plan that keeps dropping out of Photon around a UDF is a plan with a UDF to remove.

Photon makes skew **faster**, not **fixed**. A task holding 38% of the data is still one task on one core, however quick that core is.

Fabric has a comparable idea, the **Native Execution Engine** (Apache Gluten with Velox), available in Fabric Runtime 1.3 and 2.0 and toggled with `spark.native.enabled`.

**Edge cases and exceptions:**

- **Partial plans.** A plan can run partly in Photon and partly in classic Spark. Each switch costs a conversion, so a single UDF in the middle of a fused stage can make Photon slower than expected; look for transitions in the plan.
- **Short queries.** Queries under about two seconds see no gain, so Photon on a cluster that runs mostly tiny queries is cost with no speed-up.

### Adaptive Query Execution

**In plain English:** Catalyst plans before it has seen the data. AQE lets Spark change its mind halfway through, once it knows how big each piece really is.

**The everyday analogy:** a satnav that re-routes. You set off on the planned motorway; at the first junction it sees the jam ahead and sends you round it. Where the analogy breaks: AQE only gets a junction at each shuffle boundary. Between them, it's committed to the road it's on, which is why it can't rescue a broadcast that was too big from the start.

AQE has been **on by default since Spark 3.2** (`spark.sql.adaptive.enabled = true`). It re-plans at every shuffle boundary using the actual size of each shuffle partition. It has three features that matter here.

**1. Coalescing post-shuffle partitions.** If you set 2,000 shuffle partitions and most are tiny, AQE merges neighbours until each is near `spark.sql.adaptive.advisoryPartitionSizeInBytes` (default **64 MB**). That lets you set a generous partition count without paying for thousands of tiny tasks.

**2. Switching join strategy at runtime.** If a join side turns out, after filtering, to be smaller than the broadcast threshold, AQE turns a planned sort-merge join into a broadcast hash join (or a shuffled hash join under `spark.sql.adaptive.maxShuffledHashJoinLocalMapThreshold`), and `spark.sql.adaptive.localShuffleReader.enabled` avoids re-shuffling the side that was already shuffled.

**3. Skew join handling.** With `spark.sql.adaptive.skewJoin.enabled` (default **true**), a shuffle partition counts as skewed when it's larger than **5 times the median** (`skewedPartitionFactor`) **and** larger than **256 MB** (`skewedPartitionThresholdInBytes`). AQE splits that partition into several smaller tasks and **replicates the matching partition of the other side** to each of them. Task 87's 243 GB would have become dozens of tasks of a few gigabytes each.

```mermaid
stateDiagram-v2
  [*] --> Planned: Catalyst picks sort-merge join
  Planned --> MapStageDone: shuffle map stages finish
  MapStageDone --> Measure: read real partition sizes
  Measure --> Broadcast: one side under threshold
  Measure --> SplitSkew: partition over 5x median and 256 MB
  Measure --> Coalesce: many small partitions
  Measure --> KeepPlan: nothing to change
  Broadcast --> Execute
  SplitSkew --> Execute
  Coalesce --> Execute
  KeepPlan --> Execute
  Execute --> [*]
```

*AQE's decisions happen after the data is shuffled and measured, which is why they're more accurate than any estimate made before the job started.*

AQE's limits are as important as its features:

- **Skew join handling covers joins.** It doesn't split a skewed partition feeding a **window function** (`row_number() over (partition by store_id ...)`), a non-combinable aggregate like `collect_list`, or a `repartition` on the hot key.
- **It can't split a single key below one row group.** If one key is truly enormous, the split is limited by how the data is laid out.
- **It only acts at shuffle boundaries.** A broadcast that's too big is planned before AQE ever sees a size.
- **It only works if it's on.** As task 87 learned.

In the Spark UI's SQL / DataFrame tab, an AQE plan shows `AdaptiveSparkPlan isFinalPlan=true` and `AQEShuffleRead` nodes labelled `coalesced` or `skewed`, with counts. That's your proof it did something.

#### A worked example: stage 14 with AQE switched back on

Take the Spark UI numbers from the crisis and apply AQE's skew rule to them:

| Check | Arithmetic | Result |
|---|---|---|
| Median partition | From the stage summary | 3.9 GB |
| Factor test | 5 × 3.9 GB = 19.5 GB; is 243 GB bigger? | Yes |
| Size test | Is 243 GB bigger than 256 MB? | Yes |
| Verdict | Both tests pass | **Skewed**: split it |
| Split size | Roughly the size of a normal partition, about 3.9 GB | About **62** tasks of about 3.9 GB |

Each of those 62 tasks gets a copy of the `dim_store` rows for `ONL-001`, which is tiny. The stage now has about 161 tasks of similar size instead of 99 small ones and a monster. Each still spills, because 3.9 GB is too much per task (that's the spill fix, killer two), but none of them holds 243 GB.

> **Boundary check:** AQE splits **skewed join partitions**, merges small partitions and switches join strategies. It doesn't fix skew in windows or non-combinable aggregates, it can't help before the first shuffle, and it can only split as finely as the data's layout allows. It's a safety net, not a substitute for knowing your keys.

**Edge cases and exceptions:**

- **Both sides skewed on the same key.** AQE can split one side and replicate the other, but when both are huge for the same key, the replication itself gets expensive. Salt, or rethink the join.
- **Coalescing undoes your partition count.** Setting 4,000 partitions with AQE on doesn't mean 4,000 tasks; AQE merges toward the advisory size. Read `AQEShuffleRead` to see what actually ran.
- **Serverless chooses for you.** On serverless, many AQE settings are managed and `spark.conf.set` may be ignored. Design jobs that don't need the knobs.

> **Mini-challenge:** With AQE on, a later stage computes `row_number() over (partition by store_id order by order_ts)` across all orders. Does AQE split `ONL-001`'s window partition?

<details><summary>Answer</summary>

No. Skew-join handling applies only to joins. A window needs every row of a partition key in one place, in order, so `ONL-001`'s 38% lands in one task again. Re-key the window (partition by `order_line_id` for deduplication) or aggregate to store-day rows first, as the code section shows.

</details>

> **Try this yourself:** On a small dev cluster, build a skewed table with `big = spark.range(50_000_000).withColumn("k", F.when(F.col("id") % 10 < 4, F.lit(0)).otherwise(F.col("id") % 1000))` and a second one with `other = spark.range(5_000_000).withColumn("k", F.col("id") % 1000)`. Set `spark.sql.autoBroadcastJoinThreshold` to `-1` so Spark can't dodge the shuffle, then run `big.join(other, "k").count()` with AQE off and again with AQE on. Compare the join stage's max and median task times, and find the `skewed` count on the `AQEShuffleRead` node.

### Executor memory: why tasks spill

**In plain English:** each task gets a share of its executor's memory to sort and join in. When its slice of data doesn't fit, it overflows to disk (spill), and when even that can't work, it crashes (OOM).

**The everyday analogy:** sixteen cooks sharing one long counter. Each has a bit of space to chop on. Give one cook a whole side of beef and they pile it on the floor and fetch pieces back (spill). Give them a single cut too big to lift and the station shuts down (OOM). Where the analogy breaks: on a counter, a cook can borrow a neighbour's space; in Spark the share is set by how many tasks run at once, and an idle neighbour doesn't help much.

Every executor's JVM heap is divided up. After a small reserved amount, a fraction (`spark.memory.fraction`, 0.6 by default in the Spark docs) becomes **unified memory**, shared by **execution** (shuffles, joins, sorts, aggregations) and **storage** (cache). Execution can borrow from storage and evict cached blocks; `spark.memory.storageFraction` protects part of storage from eviction. Outside the heap, **memory overhead** covers the JVM itself, off-heap buffers and Python worker processes. On Databricks the platform sets these from the node type; check the current docs before changing them.

The number that matters is **execution memory per running task**: roughly the execution pool divided by the number of tasks running at once on that executor. With 16 cores, 16 tasks share it.

When a task's sort or hash table doesn't fit, Spark **spills**: it serialises part of the data to local disk and merges it back later. The Spark UI shows two numbers: **Spill (memory)**, the deserialised size of what was spilled, and **Spill (disk)**, its compressed size on disk. A little spill is normal and harmless. Spill measured in gigabytes per task means the partitions are too big for the memory each task gets, and the job is now disk-bound.

When even spilling isn't enough, because a single key's rows, a huge array or a hash-table build side can't be split, the task throws **OutOfMemoryError**, the executor dies, and Spark retries the task elsewhere, where it fails the same way.

#### A worked example: memory per task on the month-3 cluster

Assume each worker gives its executor a heap of about 48 GB (illustrative; Databricks sets this from the node type):

| Step | Arithmetic | Result |
|---|---|---|
| Unified memory | (48 GB minus about 0.3 GB reserved) × 0.6 | about 28.6 GB |
| Tasks running at once | 16 cores | 16 tasks |
| Execution memory per task, at best | 28.6 GB ÷ 16 | about **1.8 GB** |
| A "healthy" partition in stage 14 | From the stage summary | 3.9 GB of shuffle data |

A 3.9 GB partition into a 1.8 GB space: every task spills, exactly as Thursday's measurements showed. At 128 MB per partition, the same 1.8 GB holds it many times over.

> **Boundary check:** spill is a performance problem, not a correctness one; the answer is still right, just slow. OOM is different: it happens when something can't be split (one key's rows in a sort-merge, a huge array, a hash table's build side) and no amount of spilling helps.

**Edge cases and exceptions:**

- **Python lives outside the heap.** Pandas UDFs and Python workers use memory overhead, not the JVM heap. A Python-heavy job can be killed by the container limit while the heap looks fine.
- **Caching shrinks execution memory.** Cached blocks share the unified pool. Execution can evict them, but only down to the protected storage fraction.
- **Fewer cores, more memory per task.** Running 8 tasks per executor instead of 16 doubles each task's share. It's a valid lever for a shuffle-heavy job, at the cost of parallelism.

> **Watch out!** Bigger workers make skew failures slower, not rarer. Task 87 would OOM on any worker size that couldn't hold 243 GB of sort buffers, and doubling memory doubles the bill for every healthy task too. Fix the distribution first, then size the workers.

### Spark 4.x: what changed that matters here

**In plain English:** Spark 4 is stricter about bad data and better at messy data. Both changes surface problems that used to hide.

**The everyday analogy:** a new auditor who refuses to round. The old one let "about right" through; the new one sends back every line that doesn't add up. The first week is painful, and every finding was already there.

Apache Spark is at **4.3.0** (released 2026-10-30), and the project has moved to a quarterly feature-release cadence. Databricks Runtime 18 runs on Spark 4.1, and Fabric Runtime 2.0 runs Spark 4.1 with Delta 4.2. Azure Synapse is frozen at Spark 3.5, with no Spark 4 runtime. Two changes matter most to a migration like Dinesh's.

**ANSI SQL mode is on by default** (since 4.0; `spark.sql.ansi.enabled = true`). Under the old, non-ANSI behaviour, Spark was forgiving in ways that hid data problems:

| Expression | Non-ANSI (old default) | ANSI (Spark 4 default) |
|---|---|---|
| `CAST('12A' AS INT)` | `NULL` | Error: invalid cast |
| `int_col + 1` when it overflows | Wraps around silently | Error: arithmetic overflow |
| `x / 0` | `NULL` | Error: division by zero |
| Invalid date string to `DATE` | `NULL` | Error |

When OmniRetail moved the job to DBR 18, it failed on day one with a cast error: 0.2% of SKU codes in the ERP feed contained letters, and for years they'd been silently turned into nulls and dropped from the margin report. ANSI mode found a data quality bug that had been costing real money. The right response is not to turn ANSI off; it's to use `try_cast`, `try_divide` and friends **where you've decided a null is the correct answer**, and to route the bad rows to a quarantine table where someone owns them ([Chapter 8](#de-quality-governance)).

#### A worked example: the SKU cast, before and after

The ERP feed sends `sku_code` as a string, and the margin job casts it to a number for a lookup:

| `sku_code` | Spark 3.5 (non-ANSI) | Spark 4, `CAST` | Spark 4, `try_cast` plus quarantine |
|---|---|---|---|
| `"104233"` | 104233 | 104233 | 104233 |
| `"10A233"` | `NULL`, row quietly dropped by the join | **Job fails** | `NULL`; row copied to quarantine with the reason |
| `""` | `NULL` | **Job fails** | `NULL`; quarantined |

0.2% of rows looks small until you multiply it by years of margin reports. The third column is the design: the job keeps running, and a named person sees every bad code.

**Edge cases and exceptions:**

- **Turning ANSI off to "unblock" a migration.** It works, and it re-hides the bug. If you must, scope it to one job with a ticket and a date, never a cluster policy.
- **Overflow in old aggregations.** An `int` sum that silently wrapped under the old behaviour now fails. Cast to `bigint` or `decimal` before summing money or counts.

> **Mini-challenge:** After the move to DBR 18, a job fails on `x / 0` in a margin calculation where `x` is revenue and the divisor is units sold. Should you use `try_divide`?

<details><summary>Answer</summary>

Only if "no margin per unit" is the right business answer for zero units, which it usually is: a product with no units sold has no per-unit margin. Then `try_divide` returning `NULL` is a decision, written down. If zero units should never happen (say, on a sales line), the error is a data quality finding: quarantine the row and find out why.

</details>

**VARIANT** is a native type for semi-structured data, added in Spark 4.0 and GA with shredding, enabled by default, in 4.1. Spark 4.3 adds functions for transforming VARIANT values and `JSON_TABLE`. It stores JSON-like data in an efficient binary encoding, and "shredding" stores frequently used fields as real columns behind the scenes so queries on them are fast. OmniRetail's e-commerce orders carry an `order_attributes` JSON blob (gift wrap, delivery slot, promo codes) whose fields change every few months. Parsing it into a `STRING` column means re-parsing on every query; exploding it into a fixed schema means breaking on every change. VARIANT is the middle ground. On the Delta side, VARIANT arrived in Delta 4.0, and Delta 4.2 blocks Spark 4.0 clients from writing to variant tables, so keep reader and writer versions aligned.

Other Spark 4.x additions you'll meet: SQL scripting (GA and on by default since 4.1), the SQL pipe syntax `|>`, string collations, the Python Data Source API, **Spark Declarative Pipelines** (the open-source engine behind Lakeflow pipelines, from 4.1), and real-time mode for Structured Streaming ([Chapter 5](#de-delta-streaming)). Spark Connect is still **not** the default (`spark.api.mode = classic`).

## Boundaries, trade-offs and anti-patterns

### When to use it

Spark on Azure Databricks is the right engine when:

- **Data is big enough to need many machines.** Terabytes of orders, joins between large tables, full rebuilds of history, backfills.
- **The work is more than SQL.** Python feature engineering, ML preparation, parsing semi-structured data, complex SCD2 logic, custom data quality checks.
- **You want one engine for batch and streaming** over the same Delta tables, with Structured Streaming and Lakeflow pipelines.
- **You need open table formats and governance together**: Delta (and managed Iceberg) under Unity Catalog, readable by other engines.

### When NOT to use it

- **Small data.** A 2 GB table doesn't need a cluster. A SQL warehouse, DuckDB, or a single-node job is faster to start and cheaper. Spark 4.3's opt-in fast paths for small data help, but don't make a cluster free.
- **Low-latency serving.** Spark answers analytical queries in seconds, not point lookups in milliseconds. Serve from Lakebase (managed Postgres, with synced tables from Unity Catalog), Azure SQL or Cosmos DB.
- **Pure BI SQL.** Dashboards over gold tables belong on a SQL warehouse (Databricks SQL, Fabric Warehouse or Snowflake; [Chapter 6](#de-warehouse-showdown)), where Photon is always on and concurrency is managed for you.
- **Row-by-row operational logic.** Calling an API per row from a UDF turns a distributed engine into a slow, retrying HTTP client.

### Hard boundaries and costs

| Boundary | What happens | What to do |
|---|---|---|
| One partition is processed by one task on one core | A hot key can't be parallelised by adding machines | Broadcast, salt, AQE skew join, or change the key |
| Driver memory is finite | `collect()`, `toPandas()` or a large broadcast kills the whole application | Write results to tables; cap broadcasts |
| Broadcast tables are built on the driver and copied to every executor | A "small" table that's really 2 GB multiplies memory use across the cluster | Keep broadcasts to tens or low hundreds of MB; measure |
| Shuffles go to local disk and the network | Wide transformations dominate run time | Avoid unnecessary wide steps; prune columns before shuffling |
| AQE acts only at shuffle boundaries, and skew join only for joins | Skewed windows and aggregates stay skewed | Re-key windows, two-phase aggregates |
| File count drives planning and listing time | Millions of small files make jobs start late | Optimised writes, auto compaction, OPTIMIZE, liquid clustering |
| Python UDFs leave the JVM and Photon | Slow, serialisation-heavy stages | Built-in functions, or Arrow-optimised UDFs where unavoidable |
| Serverless restricts Spark configuration | Many `spark.conf.set` calls are ignored or rejected | Design jobs that don't depend on tuning knobs; check which configs serverless supports |

**Cost shape (no prices).** Databricks bills in DBUs per hour by compute type, on top of the Azure VMs for classic compute; serverless bundles both. **All-purpose compute is billed at a higher rate than jobs compute** for the same work (check the pricing page for your region and plan). The four killers are also cost killers: a skewed stage keeps the whole cluster allocated while one core works, spill turns CPU time into disk time, and a retried OOM pays for the same failure again. Swati's month-5 bill ([Chapter 6](#de-warehouse-showdown)) starts here; the general Azure levers, such as Spot VMs for interruptible job clusters, are in [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero).

### Anti-patterns OmniRetail retired

| Anti-pattern | Symptom | Replacement |
|---|---|---|
| `spark.sql.adaptive.enabled = false` "because of an old bug" | Skew and tiny partitions untouched | AQE on, enforced by cluster policy |
| Fixed `spark.sql.shuffle.partitions = 100` for every job | Spill on big jobs, overhead on small ones | Generous initial partitions plus AQE coalescing |
| Partitioning by a high-cardinality key | Millions of small files | No partitions under 1 TB; liquid clustering |
| `df.collect()` to "check the data" in production | Driver OOM | `display(df.limit(...))` in development; write to a table in jobs |
| Python UDF for string cleanup | Stage leaves Photon and codegen | Built-in functions |
| Scheduled jobs on all-purpose clusters | Shared noisy neighbours, higher rate, no isolation | Jobs compute or serverless jobs |
| Retrying OOM four times | Four times the cost, same result | Fix the cause; limit retries for deterministic failures |
| Bigger workers to "fix" skew | Bill doubles, task still fails | Fix distribution first |

## Tool and architecture showdown

### The four Spark killers at a glance

| Killer | Signature in the Spark UI | Root cause | First fix | Second fix |
|---|---|---|---|---|
| **Skew** | Stage summary: max task duration and shuffle read many times the median; one task still running long after the rest | One key (or a few) holds a large share of rows after a shuffle | Broadcast the small side, or let AQE skew join split it | Salt the hot key; re-key windows; two-phase aggregation |
| **Spill** | Spill (memory) and Spill (disk) on many tasks; long task durations with high disk I/O | Shuffle partitions too big for per-task execution memory | More shuffle partitions with AQE coalescing; target 100 to 200 MB per partition | Memory-optimised workers or fewer cores per executor |
| **OOM** | `OutOfMemoryError`, `ExecutorLostFailure`, container killed; or the driver dies | Executor: skew or unsplittable rows. Driver: collect, toPandas, broadcast | Remove the cause (skew, collect, oversize broadcast) | Size executors and driver for the remaining real need |
| **Small files** | Scan node shows huge "number of files read"; long job start; driver busy listing; `DESCRIBE DETAIL` shows millions of files | Frequent small appends, over-partitioning, too many writer tasks | Optimised writes and auto compaction | `OPTIMIZE`, liquid clustering, predictive optimisation |

> **Interview tip:** when you hear "one task out of a hundred", say **skew**, then prove it before fixing it: the stage summary's max against median, the hot key from a `groupBy().count()`, and the join type in the plan. Interviewers listen for the evidence as much as the fix.

```mermaid
mindmap
  root((A slow or failing Spark job))
    One task much slower
      Skew
      Single-task JDBC read
      Python UDF in one stage
    Every task slow
      Spill
      Too few partitions
      Too many small files
    Executors dying
      Skewed OOM
      Huge rows or arrays
      Memory overhead from Python
    Driver dying
      collect or toPandas
      Broadcast too large
      Millions of files to plan
    Slow before any task starts
      Small files listing
      Cluster start time
```

*Start from the symptom in the Spark UI, then follow the branch. Most slow jobs are one of these leaves.*

### Join strategies and broadcast thresholds

Spark has three main join strategies for equi-joins, and the choice decides whether skew can hurt you at all.

| Strategy | How it works | Shuffles the big side? | Skew risk | When Spark picks it |
|---|---|---|---|---|
| **Broadcast hash join** | The small side is collected to the driver, built into a hash table and sent to every executor; each task joins its partition of the big side locally | **No** | None from the join key | Small side under `spark.sql.autoBroadcastJoinThreshold` (default **10 MB**), or a `broadcast()` hint |
| **Shuffle hash join** | Both sides shuffled by key; the smaller side of each partition is built into a hash table | Yes | High: a hot key's hash table must fit in memory | Preferred by AQE under its local-map threshold, or by hint |
| **Sort-merge join** | Both sides shuffled and sorted by key, then merged | Yes | High: hot key's partition sorted and merged by one task; spills rather than fails, until it can't | The default for large-to-large joins |

```mermaid
sequenceDiagram
  participant D as Driver
  participant E1 as Executor 1
  participant E2 as Executor 2
  participant L as ADLS
  D->>L: read silver.dim_store, slim columns, about 6 MB
  L-->>D: rows
  D->>D: build hash table, check size against threshold
  D->>E1: broadcast hash table
  D->>E2: broadcast hash table
  E1->>L: read its orders partitions
  E2->>L: read its orders partitions
  E1->>E1: probe hash table per row, no shuffle
  E2->>E2: probe hash table per row, no shuffle
  E1->>L: write joined rows
  E2->>L: write joined rows
```

*A broadcast join never shuffles the 5 TB side, so ONL-001's rows stay spread across whatever files they came from. Skew in the join key stops mattering.*

The thresholds, as documented:

- `spark.sql.autoBroadcastJoinThreshold`: **10485760 bytes (10 MB)** by default. Set to `-1` to disable automatic broadcasting.
- `spark.sql.adaptive.autoBroadcastJoinThreshold`: used only by AQE at runtime; with no value of its own it falls back to the setting above.
- A `broadcast()` hint overrides the threshold. That's both its power and its danger: a hint on a table that grows will one day broadcast gigabytes. Spark also has a hard upper limit on broadcast size and a broadcast timeout; check the current docs for both, and stay well below them.
- Databricks Runtime may tune broadcast behaviour beyond open-source defaults; check the docs for your runtime.

> 🔗 **Deep dive:** the same three algorithms run inside a single database engine, where the trade-offs are memory grants rather than shuffles. See [Joins: nested loops, hash match and merge](#db-execution-plans/h-joins-nested-loops-hash-match-and-merge) in the Databases in Depth track.

OmniRetail's rule of thumb: **broadcast deliberately up to about 100 to 200 MB of in-memory size, measured, on memory-sized workers; above that, don't broadcast, fix skew another way.** The 40 MB `dim_store` was over the 10 MB default only because it dragged along two columns the job never used. Selecting six columns made it 6 MB, and Spark broadcast it on its own.

> **Boundary check:** a broadcast trades a shuffle for driver and executor memory. It's the best join there is while the small side stays small, and a time bomb once it doesn't: every executor holds a full copy, so a 2 GB table on 40 executors is 80 GB of cluster memory before any work starts.

### Job compute vs all-purpose compute vs serverless

| | All-purpose compute | Jobs compute (job clusters) | Serverless (jobs and notebooks) |
|---|---|---|---|
| Created | By a person, runs until terminated or auto-terminated | By the job run, terminated when the run ends | On demand by Databricks, no cluster to manage |
| Meant for | Interactive development, exploration, shared notebooks | Scheduled production jobs | Production jobs and notebooks that don't need custom cluster config |
| Isolation | Shared by users and jobs: noisy neighbours | One run, one cluster (or shared across tasks in one job) | Managed by Databricks |
| Start time | Already running (you pay while idle) | Minutes to start VMs, less with pools | Fast start |
| Configuration | Full control | Full control, defined in the job | Limited Spark configuration; Photon always on; environment versions |
| Rate | Higher rate per DBU than jobs compute | Lower rate | Serverless rate, VMs included |
| Retries | Whatever you configure | Whatever you configure | Auto-optimised retries by default |
| Watch for | Production jobs sneaking onto it | Cluster sizing is yours; start-up latency | Unsupported workloads (for example real-time mode in serverless jobs); config you rely on being ignored |

```mermaid
quadrantChart
  title Compute choice by control needed and run pattern
  x-axis Ad hoc and interactive --> Scheduled and repeatable
  y-axis Little custom config --> Heavy custom config
  quadrant-1 Jobs compute with a policy
  quadrant-2 All-purpose for tuning sessions
  quadrant-3 Serverless notebooks
  quadrant-4 Serverless jobs
  Daily orders enrichment: [0.85, 0.30]
  Skew investigation: [0.15, 0.75]
  Analyst exploration: [0.10, 0.15]
  Streaming with custom state store: [0.80, 0.85]
  Nightly OPTIMIZE: [0.90, 0.10]
```

*Repeatable work belongs on the right. Whether it needs a cluster you configure decides top or bottom.*

#### A worked example: what Wednesday cost, in machine-hours

Swati's question has a number behind it. Using the story's figures:

| | Wednesday, month 3 | After the fixes |
|---|---|---|
| Compute | All-purpose cluster, 40 workers, shared | Serverless jobs |
| Run time | About 3 hours, four failed attempts | About 16 minutes (the "after" timeline above) |
| Worker-hours | 40 × 3 = **120**, at the higher all-purpose rate | A small fraction of that, at the jobs rate |
| Output | Nothing; yesterday's dashboard | `gold.fact_sales` by 03:30 |

The saving didn't come from a cheaper rate first. It came from fixing the job so it finishes, then running it on compute that exists only while it runs.

> **Boundary check:** serverless removes cluster management, not data problems. A skewed join on serverless is still one huge task; you just can't see or tune the cluster underneath it.

OmniRetail's policy after month 3:

- **All-purpose compute** is for people, with auto-termination and a **cluster policy** that forbids attaching scheduled jobs.
- **Production jobs default to serverless jobs** compute. `daily_orders_enrichment` moved there once it no longer depended on tuning knobs, which was the point of fixing it properly.
- **Jobs compute** with a policy is the exception for jobs that need specific Spark configuration, libraries or networking that serverless doesn't support. The policy enforces AQE on, Photon on, auto-scaling limits and tags for chargeback.

> **Mini-challenge:** A streaming job keeps custom state and needs a specific Spark setting for its state store. Swati wants everything on serverless jobs. Where does this job go?

<details><summary>Answer</summary>

Jobs compute with a cluster policy, the documented exception. Serverless limits Spark configuration, so a job that depends on a setting serverless ignores would run differently there, or not at all. The quadrant chart puts it top right for that reason. Record why it's an exception, and revisit when serverless supports what it needs.

</details>

### Spark platforms on Azure in late 2026

| | Azure Databricks | Fabric Spark | Azure Synapse Spark |
|---|---|---|---|
| Spark version | DBR 18 on Spark 4.1 (a single unified DBR 18 line with dated updates) | Runtime 2.0: Spark 4.1, Delta 4.2, Python 3.13 (GA, default) | Frozen at Spark 3.5; no Spark 4 runtime |
| Native engine | Photon | Native Execution Engine (Gluten and Velox) | None |
| Table layout | Liquid clustering, `CLUSTER BY AUTO`, predictive optimisation | V-Order by default; liquid clustering advised for silver and gold | Partitioning and ZORDER-era practices |
| Governance | Unity Catalog | OneLake catalog and OneLake security | Purview (governance retiring 2027-11-12) |
| Status | Strategic for OmniRetail's lakehouse | Strategic for Microsoft | Supported, not evolving; Microsoft calls Fabric strategic |

Everything in this chapter about Spark internals applies to all three; the differences are the native engine, the table-maintenance automation and the governance layer.

## Production code and pipeline blueprints

All code is PySpark or Spark SQL on Databricks Runtime 18 against Unity Catalog tables in catalog `omni`. Where a property or API is newer or platform-specific, it's marked **shape only — check the current docs**.

### 0. A diagnosis notebook you run first

Before you change anything, measure. These four checks find most problems in under five minutes.

```python
from pyspark.sql import Window, functions as F

orders = spark.table("omni.bronze.orders_raw")

# 1. Key distribution: is one key a large share of rows? (Sample for speed on 5 TB.)
(orders.sample(fraction=0.01, seed=7)
       .groupBy("store_id").count()
       .withColumn("share_pct", F.round(F.col("count") * 100 / F.sum("count").over(Window.partitionBy()), 2))
       .orderBy(F.desc("count"))
       .show(10, truncate=False))

# 2. Null keys: nulls all hash to the same partition too.
orders.select(F.sum(F.col("customer_id").isNull().cast("long")).alias("null_customer_ids")).show()

# 3. File layout: how many files, how big?
spark.sql("DESCRIBE DETAIL omni.bronze.orders_raw") \
     .select("numFiles", "sizeInBytes", "partitionColumns", "clusteringColumns") \
     .withColumn("avg_file_mb", F.round(F.col("sizeInBytes") / F.col("numFiles") / 1024 / 1024, 1)) \
     .show(truncate=False)

# 4. The plan: which join, how many shuffle partitions, which filters pushed down?
dim_store = spark.table("omni.silver.dim_store").where("is_current = true")
orders.join(dim_store, "store_id").explain(mode="formatted")
```

A `Window.partitionBy()` with no columns puts all rows in one partition. That's fine here because its input is the small result of a `groupBy`, never the raw table.

In the Spark UI, go in this order:

1. **Jobs tab**: which job is slow or failed.
2. **Stages tab**, then the slow stage's **summary metrics**: compare max with median for duration, shuffle read and spill. A max many times the median is skew. High spill everywhere is partition sizing. Sort the task table by duration.
3. **SQL / DataFrame tab**: the physical plan with real row counts per operator. Find the `Exchange`, the join type, and any `AQEShuffleRead` nodes.
4. **Executors tab**: GC time, failed tasks and lost executors.
5. **Environment tab**: the actual Spark configuration, where settings like `spark.sql.adaptive.enabled = false` hide.

On serverless compute you use the **query profile** and run details instead of the classic Spark UI (check the current docs for what each shows).

```mermaid
gantt
  title Stage 14 task timeline, before and after, illustrative
  dateFormat HH:mm
  axisFormat %H:%M
  section Before, AQE off, 100 partitions
  99 tasks at about 2 min each :b1, 03:10, 2m
  Task 87, ONL-001, 243 GB :crit, b2, 03:10, 45m
  OOM, retried on another executor :milestone, b3, 03:55, 0m
  section After, broadcast plus AQE
  Broadcast dim_store, about 6 MB :a0, 03:10, 1m
  Join tasks, no shuffle of orders :a1, 03:11, 9m
  Write gold.fact_sales :a2, 03:20, 6m
```

*Before, the stage lasted as long as its worst task. After, there's no worst task, because the big side never shuffles by store.*

### 1. Killer one: skew

There are two broad ways to fix the task-87 problem in PySpark, plus a third when neither applies. A full interview version of this question, with follow-ups, is in [Tier 2 of the interview bank](#de-interview-tier2).

**Fix A: avoid the shuffle with a broadcast join.** If the other side can be made small, the skewed key never meets a shuffle.

```python
from pyspark.sql import functions as F

orders = (spark.table("omni.bronze.orders_raw")
               .where(F.col("order_date") >= F.date_sub(F.current_date(), 3))   # incremental window, not 5 TB every day
               .select("order_line_id", "order_id", "store_id", "sku", "customer_id",
                       "order_ts", "quantity", "net_amount"))

# Prune the dimension to the columns the job uses: 40 MB becomes about 6 MB.
dim_store_slim = (spark.table("omni.silver.dim_store")
                       .select("store_sk", "store_id", "region", "store_format",
                               "valid_from", "valid_to"))

join_cond = [
    orders.store_id == dim_store_slim.store_id,
    orders.order_ts >= dim_store_slim.valid_from,
    orders.order_ts <  dim_store_slim.valid_to,      # SCD2 point-in-time match
]

enriched = (orders.join(F.broadcast(dim_store_slim), join_cond, "left")
                  .drop(dim_store_slim.store_id))
```

The `broadcast()` hint is explicit, so a reviewer can see the decision. A data test in the job asserts the dimension stays under an agreed size, so the hint can't silently start broadcasting gigabytes as the table grows:

```python
dim_bytes = (spark.sql("DESCRIBE DETAIL omni.silver.dim_store").first()["sizeInBytes"])
assert dim_bytes < 200 * 1024 * 1024, f"dim_store is {dim_bytes} bytes; review the broadcast before it hurts"
```

On-disk Delta size understates in-memory size (compressed Parquet expands several times in memory), which is why the guard is set well below what the workers could hold.

**Fix B: let AQE split the skewed partition.** When both sides are large, keep the sort-merge join and let AQE do the splitting. This needs AQE on (it's the default; the fix is deleting the line that turned it off) and sensible thresholds:

```python
# These are the documented defaults except where noted; setting them explicitly documents intent.
spark.conf.set("spark.sql.adaptive.enabled", "true")
spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")
spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionFactor", "5")
spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes", "256MB")
spark.conf.set("spark.sql.adaptive.advisoryPartitionSizeInBytes", "128MB")    # raised from 64 MB for this job
spark.conf.set("spark.sql.adaptive.coalescePartitions.initialPartitionNum", "4000")  # start fine-grained, let AQE merge
```

Check the plan after a run: the SQL tab should show `AQEShuffleRead` with a non-zero number of **skewed partitions** split. If it shows none, the partition wasn't over both thresholds, the operator isn't a join, or AQE is off.

**Fix C: salt the hot key.** When the other side is too big to broadcast and AQE can't help (a skewed window or aggregate, or a key so hot that AQE's splits are still too big), spread the hot key on purpose. Add a **salt** column to the big side for hot keys only, and replicate the matching rows on the small side once per salt value.

```mermaid
flowchart LR
  subgraph big["orders, big side"]
    O1["ONL-001 rows"] --> S1["salt = hash of order_line_id<br/>mod 32, values 0 to 31"]
    O2["Other stores"] --> S2["salt = 0"]
  end
  subgraph small["dim_store, other side"]
    D1["ONL-001 row"] --> R1["Replicate 32 times<br/>salt 0 to 31"]
    D2["Other stores"] --> R2["salt = 0"]
  end
  S1 --> J["Join on store_id and salt"]
  S2 --> J
  R1 --> J
  R2 --> J
  J --> P["ONL-001 now spread<br/>over 32 partitions"]
```

*Salting turns one hot key into N lukewarm keys. Only the hot keys are salted, so the other side grows by N rows per hot key, not N times overall.*

```python
from pyspark.sql import functions as F

SALT_BUCKETS = 32
hot_keys = ["ONL-001"]          # from the diagnosis step; in production, read from a small config table

# Big side: deterministic salt for hot keys only. A hash of a stable column, not rand(),
# so a retried task produces exactly the same salt and the same output.
orders_salted = orders.withColumn(
    "salt",
    F.when(F.col("store_id").isin(hot_keys),
           F.pmod(F.xxhash64("order_line_id"), F.lit(SALT_BUCKETS)).cast("int"))
     .otherwise(F.lit(0)),
)

# Other side: replicate hot-key rows once per salt value.
salt_values = F.when(F.col("store_id").isin(hot_keys),
                     F.sequence(F.lit(0), F.lit(SALT_BUCKETS - 1))) \
               .otherwise(F.array(F.lit(0)))

dim_salted = dim_store_slim.withColumn("salt", F.explode(salt_values))

enriched = (orders_salted.alias("o")
            .join(dim_salted.alias("d"),
                  (F.col("o.store_id") == F.col("d.store_id")) &
                  (F.col("o.salt") == F.col("d.salt")) &
                  (F.col("o.order_ts") >= F.col("d.valid_from")) &
                  (F.col("o.order_ts") <  F.col("d.valid_to")),
                  "left")
            .select("o.*", "d.store_sk", "d.region", "d.store_format")
            .drop("salt"))
```

Choosing `SALT_BUCKETS`: divide the hot key's shuffle size by the partition size you want. 243 GB at about 8 GB per task suggests 32; at 128 MB per task it would suggest about 2,000, which would make the small side's replication silly. Salting trades a bigger small side and more tasks for even task sizes; it's a dial, not a switch.

**Edge cases and exceptions for salting:**

- **Both sides must agree on the bucket count.** Change `SALT_BUCKETS` on one side only and some salted rows find no partner; with a left join they come back with null store attributes and no error. Keep the number in one place.
- **The hot-key list goes stale.** A new mega-store or a marketing campaign creates a new hot key. Read `hot_keys` from the weekly diagnosis, not from a constant.
- **Salting an aggregate needs two steps.** Aggregate by key and salt first, then by key alone. One step with a salt column gives you N partial answers per key.

**Skewed windows and aggregates.** AQE doesn't split these, so change the key or the shape of the computation:

```python
from pyspark.sql import Window, functions as F

# Dedupe re-sent order lines: partition by the key that defines a duplicate,
# which is high-cardinality and evenly spread. Never by store.
w_dedupe = Window.partitionBy("order_line_id").orderBy(F.desc("ingested_at"))
deduped = (orders.withColumn("rn", F.row_number().over(w_dedupe))
                 .where("rn = 1")
                 .drop("rn"))

# Before: a running revenue total per store over all history.
# Window.partitionBy("store_id").orderBy("order_ts") puts every ONL-001 row in one task.
# After: aggregate to one row per store per day first (combinable, no skew),
# then run the window over about 600 stores x days of rows, which is tiny.
daily = (deduped.groupBy("store_id", "order_date")
                .agg(F.sum("net_amount").alias("day_revenue")))
w_running = (Window.partitionBy("store_id").orderBy("order_date")
                   .rowsBetween(Window.unboundedPreceding, Window.currentRow))
running = daily.withColumn("revenue_to_date", F.sum("day_revenue").over(w_running))

# Exact distinct customers per store, rewritten as two combinable steps.
# distinct() shuffles by (store_id, customer_id), which spreads ONL-001 across many partitions;
# count() then aggregates partially on the map side before its shuffle.
distinct_customers = (deduped.select("store_id", "customer_id").distinct()
                             .groupBy("store_id").count())
```

Most aggregates don't need any of this. `sum`, `count`, `min` and `max` combine partially on the map side before the shuffle, so a hot key sends one partial row per input partition, not millions of rows. Skew bites aggregates only when they can't combine: `collect_list`, exact distinct counts, percentiles. Often the cheapest fix is `approx_count_distinct`, if the business accepts an approximate answer.

> **Mini-challenge:** After broadcasting `dim_store`, task 87 disappears from stage 14. Two days later a different stage, the one that writes `gold.fact_sales`, has one task running for 20 minutes. The write uses `.repartition("store_id")` "so each store's rows are together". What's happening, and what's the fix?
>
> <details><summary>Answer</summary>
>
> The skew moved. `repartition("store_id")` is a wide transformation that hashes by store, so ONL-001's 38% of rows land in one write task again, and AQE's skew-join handling doesn't apply to it. Remove the repartition: let optimised writes size the files, and let liquid clustering on `gold.fact_sales` (for example `CLUSTER BY (order_date, store_id)` or `CLUSTER BY AUTO`) co-locate a store's rows for queries. Physical layout is the table's job, not the writer's.
>
> </details>

### 2. Killer two: spill

Spill means partitions are bigger than the execution memory each task gets. The fix is arithmetic.

```python
import math

# Measured from the Spark UI: total shuffle read for the stage (bytes), after the skew fix.
shuffle_bytes   = 630 * 1024**3
target_bytes    = 128 * 1024**2          # 100 to 200 MB of shuffle data per task is a good working range
partitions      = math.ceil(shuffle_bytes / target_bytes)
print(partitions)                        # about 5,000

# Option 1: set it directly for this job.
spark.conf.set("spark.sql.shuffle.partitions", str(partitions))

# Option 2 (preferred): start high and let AQE coalesce small ones toward the advisory size.
spark.conf.set("spark.sql.adaptive.coalescePartitions.initialPartitionNum", str(partitions))
spark.conf.set("spark.sql.adaptive.advisoryPartitionSizeInBytes", "128MB")
```

The other half is memory per task. On a worker with 16 cores and a large heap, 16 tasks share the execution pool. If tasks still spill after right-sizing partitions:

- **Use memory-optimised workers** (more GB per core) for shuffle-heavy jobs.
- **Prune before you shuffle.** Every column you carry through a shuffle costs memory and disk. The `select` before the join in Fix A cut the shuffle by more than half.
- **Filter before you shuffle.** The original job re-processed 5 TB of history every day; the fixed job processes a three-day window of changed rows and merges into gold ([Chapter 5](#de-delta-streaming) covers `MERGE` and Change Data Feed).

A little spill (megabytes per task) is fine. Gigabytes per task means you're paying for disk I/O you designed in.

### 3. Killer three: OOM

Find out **who** ran out of memory before you change anything.

| Where | Typical message | Usual causes | Fix |
|---|---|---|---|
| **Executor** | `ExecutorLostFailure`, `OutOfMemoryError: Java heap space`, container killed for exceeding memory | A skewed partition; a giant row or array (`collect_list` per key); a hash-join build side that's too big; Python workers using memory outside the heap | Fix the skew; avoid per-key collections; let sort-merge replace shuffle hash; raise memory overhead for Python-heavy jobs |
| **Driver** | Driver restarts, "the spark driver has stopped unexpectedly", `OutOfMemoryError` in the driver log | `collect()`, `toPandas()`, a large broadcast, planning over millions of files, huge result sets in `display()` | Write to tables, not to the driver; cap broadcasts; fix small files |

The driver anti-patterns, and what to write instead:

```python
# Driver killers.
rows = big_df.collect()                       # every row to the driver
pdf  = big_df.toPandas()                      # every row to the driver, then into pandas
lookup = {r.sku: r.price for r in prices_df.collect()}       # a "small" table that grew
result = orders.join(F.broadcast(customers_df), "customer_id")  # 3 GB broadcast built on the driver

# Instead.
big_df.write.mode("overwrite").saveAsTable("omni.silver.orders_enriched_tmp")   # keep data distributed
sample_pdf = big_df.limit(10_000).toPandas()                                     # bounded, for inspection
result = orders.join(prices_df, "sku")                                           # let Spark choose the join
# If you must bring a result to Python, aggregate first so the result is small by construction.
daily = (orders.groupBy("order_date").agg(F.sum("net_amount").alias("revenue"))).toPandas()
```

> 🔗 **Deep dive:** a dying executor is often a container hitting its memory limit, which the operating system enforces with the same mechanism Kubernetes uses. [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees) in the Kubernetes and AKS track explains exit code 137 and why heap settings alone don't prevent it.

`spark.driver.maxResultSize` limits how much a single action can return to the driver and fails the job cleanly instead of letting the driver die; keep it set rather than raising it to "unlimited" (check the current docs for the default).

**Executor sizing, illustrated.** Size for the distribution you have *after* fixing skew, not for the skew.

| Question | Daily orders job after the fix |
|---|---|
| Shuffle read for the biggest stage | About 630 GB, evenly spread |
| Target per task | 128 MB, so about 5,000 tasks |
| Cores in the cluster | 40 workers x 16 cores = 640 task slots, so about 8 waves of tasks |
| Memory per core | Memory-optimised workers; no spill at 128 MB per task |
| Driver | Modest; it plans and schedules, and holds a 6 MB broadcast |

Worker counts and VM sizes above are illustrative. On serverless, you don't size workers; you fix the data distribution and let the platform scale.

### 4. Killer four: small files

**Diagnosis.** `DESCRIBE DETAIL` shows `numFiles` and `sizeInBytes`. A healthy table has files in the hundreds of megabytes to a gigabyte. `omni.bronze.orders_raw` had about 2.1 million files averaging a few megabytes, because it was partitioned by `store_id` and `order_date` and received frequent small appends. In the Spark UI, the scan node's "number of files read" and "metadata time", and a long gap before the first task starts, give it away.

Databricks' partitioning guidance is blunt: **don't partition tables under 1 TB**, use **liquid clustering** from 1 TB to 100 TB, try liquid clustering first even above 100 TB, and keep at least 1 GB per partition if you do partition. `orders_raw`, at 5 TB with tiny partitions, broke both rules that applied.

**Fix the writes, then fix the table.**

```sql
-- 1. Stop making small files: optimised writes and auto compaction on the table.
--    On Databricks these are always on for MERGE, UPDATE and DELETE; set them for appends too.
--    Shape only: check the current docs for property names on your runtime.
ALTER TABLE omni.bronze.orders_raw SET TBLPROPERTIES (
  'delta.autoOptimize.optimizeWrite' = 'true',
  'delta.autoOptimize.autoCompact'   = 'auto'
);

-- 2. Replace partitioning with liquid clustering. DBR 18.1 and later can convert in place;
--    on earlier runtimes, CREATE TABLE ... CLUSTER BY ... AS SELECT and swap names.
--    Shape only: check the current docs for the exact syntax.
ALTER TABLE omni.bronze.orders_raw REPLACE PARTITIONED BY WITH CLUSTER BY (order_date, store_id);

-- 3. Compact what's already there. OPTIMIZE is incremental and idempotent.
OPTIMIZE omni.bronze.orders_raw;

-- 4. For tables where you don't want to choose keys, let predictive optimisation pick them
--    (Unity Catalog managed tables, DBR 15.4 and later).
ALTER TABLE omni.gold.fact_sales CLUSTER BY AUTO;

-- 5. Check.
DESCRIBE DETAIL omni.bronze.orders_raw;
```

What each lever does, from the Databricks docs:

| Lever | When it acts | Target file size |
|---|---|---|
| **Optimised writes** | During the write: shuffles data so each writer produces fewer, larger files | 128 MB with `true` |
| **Auto compaction** | Synchronously after a write: compacts small files in the affected area | 128 MB with `true`; tuned with `auto` |
| **OPTIMIZE** | When you (or predictive optimisation) run it: bin-packs or reclusters | Autotuned by table size (256 MB under 2.56 TB, rising to 1 GB at 10 TB), or `delta.targetFileSize` |
| **Predictive optimisation** | Automatically, for UC managed tables, on serverless compute: runs `OPTIMIZE`, `VACUUM` and `ANALYZE`, picks keys for `CLUSTER BY AUTO` | As above |

Unity Catalog managed tables tune file sizes automatically, and predictive optimisation is **on by default** for them. It doesn't run ZORDER and ignores Z-ordered files; teach ZORDER as legacy and migrate its columns to clustering keys.

> **Boundary check:** compaction treats the symptom after the fact; optimised writes and a sensible trigger prevent it. `OPTIMIZE` also rewrites data, so it costs compute and creates files that `VACUUM` later removes, and old versions stay readable only until then ([Chapter 5](#de-delta-streaming) covers retention).

For writers you control directly (a Structured Streaming job appending every few seconds), use a sensible trigger interval and let optimised writes and auto compaction do the rest, rather than calling `coalesce(1)` on every micro-batch, which turns a parallel write into a single-task write.

> 🔗 **Deep dive:** how the Delta transaction log records these files, why `VACUUM` deletes the ones `OPTIMIZE` replaced, and how liquid clustering lays data out, are the subject of [Chapter 5](#de-delta-streaming).

### 5. Reading from Azure SQL without one giant task

The daily job reads bronze Delta, not Azure SQL. But when you must read a large table over JDBC (a one-off backfill, say), partition the read, or it's one task through one connection:

```python
# Shape only: authentication through a Unity Catalog connection or service credential is
# platform-specific; check the current docs. Never put a password in the notebook.
orders_jdbc = (spark.read.format("sqlserver")
    .option("host", "sql-omni-orders.database.windows.net")
    .option("database", "orders")
    .option("dbtable", "(SELECT order_line_id, order_id, store_id, sku, order_ts, net_amount FROM dbo.OrderLines WHERE order_ts < '2026-01-01') AS src")
    .option("partitionColumn", "order_line_id")   # numeric, indexed, evenly spread
    .option("lowerBound", "1")
    .option("upperBound", "9000000000")
    .option("numPartitions", "64")                # 64 parallel queries: agree this with the DBA
    .option("fetchsize", "10000")
    .load())
```

`numPartitions` is also the number of concurrent queries against Umesh's database. Pick a partition column that's evenly distributed: partitioning by `store_id` would recreate the skew inside the read.

### 6. The job definition: serverless by default

The fixed job is defined as code in a **Declarative Automation Bundle** (formerly Databricks Asset Bundles), triggered when bronze orders change rather than by the clock. Shape only — check the current docs for field names.

```yaml
# databricks.yml (abbreviated)
bundle:
  name: omni-orders

resources:
  jobs:
    daily_orders_enrichment:
      name: daily-orders-enrichment
      trigger:
        table_update:
          table_names: [ omni.bronze.orders_raw ]
      max_concurrent_runs: 1
      tasks:
        - task_key: enrich
          notebook_task:
            notebook_path: ../src/enrich_orders.py
          environment_key: default          # serverless jobs compute
          max_retries: 1                    # a deterministic failure won't pass on retry 4
      environments:
        - environment_key: default
          spec:
            client: "4"                     # serverless environment version, check the docs
      tags:
        cost_centre: data-platform
        owner: vrushali.dandekar

targets:
  prod:
    mode: production
    workspace:
      host: https://adb-0000000000000000.0.azuredatabricks.net
```

For the minority of jobs that need custom Spark configuration, the task uses a job cluster instead, governed by a cluster policy:

```yaml
      job_clusters:
        - job_cluster_key: tuned
          new_cluster:
            spark_version: "18.0.x-scala2.13"      # shape only: pick the current LTS from the docs
            node_type_id: Standard_E16ds_v5        # memory-optimised, illustrative
            autoscale: { min_workers: 8, max_workers: 40 }
            runtime_engine: PHOTON                 # must be explicit through the API
            policy_id: ${var.jobs_policy_id}
            spark_conf:
              spark.sql.adaptive.enabled: "true"
              spark.sql.adaptive.coalescePartitions.initialPartitionNum: "4000"
```

The cluster policy is where platform defaults live: it fixes `spark.sql.adaptive.enabled` to `true`, forbids attaching jobs to all-purpose clusters, requires tags for chargeback ([Chapter 8](#de-quality-governance)), and caps autoscaling.

### Production checklist

- [ ] AQE is on and can't be turned off by a notebook (cluster policy or serverless).
- [ ] Every big join's plan has been read: broadcast where one side is small after pruning, with a size guard on any `broadcast()` hint.
- [ ] Key distribution of join and window keys is measured, and a hot-key check runs weekly.
- [ ] Windows are partitioned by high-cardinality business keys, never by a skewed attribute.
- [ ] Shuffle partitions are sized from measured shuffle bytes (100 to 200 MB per task), with AQE coalescing.
- [ ] No `collect()` or unbounded `toPandas()` in production jobs; `spark.driver.maxResultSize` left in place.
- [ ] Jobs process changed data, not full history, unless a rebuild is the point.
- [ ] No partitioning under 1 TB; liquid clustering (or `CLUSTER BY AUTO`) on new tables; ZORDER retired.
- [ ] Optimised writes and auto compaction on for append-heavy tables; predictive optimisation on for UC managed tables.
- [ ] Python UDFs replaced by built-in functions, so stages stay in Photon and codegen.
- [ ] Spark 4 ANSI errors handled with `try_*` functions only where null is the intended answer; bad rows quarantined.
- [ ] Production jobs on serverless or jobs compute, never all-purpose; retries limited for deterministic failures.
- [ ] Jobs defined in bundles in Git, with tags for owner and cost centre.

## War stories

> **War story:** *The guest who bought everything.* A retailer's customer-lifetime-value job joined orders to customers and started failing one night with a single hour-long task. The hot key wasn't a person: it was `NULL`. A checkout change had stopped attaching customer IDs to guest orders, and millions of rows with a null key all hashed to the same partition. Broadcasting didn't help (customers was large), and salting nulls felt wrong. **Lesson:** rows with a null join key can never match in an inner join, so filter them out before the join, or handle them on a separate path and union them back for a left join. Check null counts on join keys as part of the skew diagnosis.

> **War story:** *The hint that grew up.* A team added `broadcast()` to a join with a 30 MB product table and got a big speed-up. Eighteen months later the product table carried image embeddings and was 4 GB in memory. Jobs started dying with driver OOM, and later with broadcast timeouts, on a code path nobody had touched. **Lesson:** a broadcast hint is a promise about the future size of a table. Put a size assertion next to every hint, or let AQE decide at runtime from real sizes.

> **War story:** *The faster cluster that cost more.* A slow nightly job was "fixed" by moving it to workers with twice the memory and Photon. It got 30% faster, and the bill for that job nearly doubled, because the real problem was a skewed stage: one task ran for most of the job while every other core idled, now on more expensive machines. A day of diagnosis found a 40-column table being shuffled to join on a key with one dominant value. Pruning columns and broadcasting the small side made the job five times faster on the original, smaller cluster. **Lesson:** read the stage summary metrics before you buy hardware. Skew is a distribution problem, and money doesn't redistribute rows.

## Interview corner

**Q1. A Spark job joining 5 TB of orders: 99 tasks finish in two minutes and one runs for 45 minutes, then fails with OutOfMemoryError. What's the root cause and how do you fix it?**

It's data skew on the shuffle key. A shuffle sends every row with the same key to the same partition, and one key (here a virtual "online" store holding 38% of order lines) makes one partition many times bigger than the median. I'd confirm it in the Spark UI: the stage summary shows max shuffle read and duration far above the median, with huge spill and GC time on that task; a `groupBy(key).count()` names the hot key. Fix one: avoid the shuffle by broadcasting the small side, after pruning columns so it's under the threshold, with a size guard on the hint. Fix two: if both sides are big, make sure AQE is on so its skew-join handling splits partitions over 5 times the median and 256 MB, or salt the hot key: add a deterministic salt on the big side for hot keys, replicate those keys' rows on the other side once per salt value, and join on key plus salt. I'd also check the job hadn't disabled AQE or pinned shuffle partitions, and I wouldn't "fix" it with bigger workers.

**Q2. What's the difference between a job, a stage and a task, and what creates a stage boundary?**

An action creates a job. The job is split into stages at every shuffle, which happens for wide transformations like joins (unless broadcast), `groupBy`, `distinct`, `orderBy`, `repartition` and windows with a partition clause. Within a stage, narrow transformations (filter, select, withColumn) are pipelined together, often fused by whole-stage code generation into one function. Each stage runs one task per partition, each task on one core. So the number of tasks comes from input file splits for scan stages, and from shuffle partitions (adjusted by AQE) for post-shuffle stages. Stage boundaries are where data hits disk and network, which is why reducing them is the biggest performance lever.

**Q3. Explain Catalyst, Tungsten, Photon and AQE in one answer.**

Catalyst is the optimiser: it analyses the query against the catalog, applies rule-based logical optimisations like predicate pushdown and column pruning, then chooses a physical plan, including join strategies, using statistics. Tungsten is the execution layer that makes that plan efficient on the JVM: a compact binary row format, Spark-managed memory, and whole-stage code generation that fuses operators into tight loops. Photon is Databricks' vectorised C++ engine that executes the physical operators it supports instead of the JVM, falling back for things like UDFs; it's always on for serverless and SQL warehouses. AQE re-optimises at runtime, at each shuffle boundary, using real partition sizes: it coalesces small partitions, splits skewed join partitions and switches to broadcast joins when a side turns out small. Catalyst plans with estimates; AQE corrects with facts.

**Q4. A Delta table has two million small files. Why does it matter, and how do you fix it?**

Every file costs a listing entry, a metadata read and an open; millions of them make planning slow, keep the driver busy and turn reads into lots of small I/O. The usual causes are frequent small appends, over-partitioning on high-cardinality columns, and too many writer tasks. I'd stop creating them first: optimised writes and auto compaction on the table, a sensible streaming trigger, no `repartition` by a high-cardinality key before writing. Then remove the partitioning (Databricks advises none under 1 TB) and switch to liquid clustering, or `CLUSTER BY AUTO` on Unity Catalog managed tables. Then `OPTIMIZE` to compact existing files, and let predictive optimisation keep running `OPTIMIZE` and `VACUUM`. ZORDER is legacy and isn't run by predictive optimisation.

**Q5. All-purpose, jobs or serverless compute for a production pipeline?**

Not all-purpose: it's for interactive work, it's billed at a higher rate than jobs compute, and it mixes production with people's notebooks. My default is serverless jobs compute: fast start, Photon always on, no cluster to size, and automatic retries tuned by the platform, but limited Spark configuration and some unsupported workloads. Where a job needs custom configuration, libraries or networking that serverless doesn't support, I use jobs compute with a cluster policy that enforces AQE, Photon, autoscaling limits and cost tags. Either way, the job is defined in a bundle in Git.

## Check your understanding

**1. A stage has 200 tasks. 199 finish in a minute and one runs for 40. What do you check first, and where?**

<details><summary>Answer</summary>

Skew. In the Stages tab, compare the slow stage's max with its median for shuffle read and duration; then run a `groupBy(key).count()` on the join or window key, and check the nulls. Then read the plan for the join type.

</details>

**2. Why can't a bigger cluster rescue task 87?**

<details><summary>Answer</summary>

One partition is one task on one core. More workers add slots for other tasks; they don't split task 87's 243 GB or give it meaningfully more memory. Bigger workers just make the same failure more expensive.

</details>

**3. AQE is on. A 300 GB partition feeds a sort-merge join; the median is 2 GB. Is it treated as skewed?**

<details><summary>Answer</summary>

Yes. It's more than 5 times the median (10 GB) and more than 256 MB, so AQE splits it into several tasks and replicates the matching rows from the other side.

</details>

**4. A notebook calls `toPandas()` on a 50 GB DataFrame. Which process dies, and what happens to the job?**

<details><summary>Answer</summary>

The driver, because every row is pulled to it. A driver failure ends the whole application, not one task, so there's no retry on another executor. Write to a table instead, or aggregate first so the result is small by design.

</details>

**5. `orders_raw` is 5 TB, partitioned by `store_id` and `order_date`, with appends every few minutes. Which two changes stop the small files?**

<details><summary>Answer</summary>

Optimised writes and auto compaction on the table, so appends write fewer, larger files; and replacing the partitioning with liquid clustering, since Databricks advises no partitioning under 1 TB and at least 1 GB per partition. Then run `OPTIMIZE` once to compact what's there.

</details>

**6. Under ANSI mode, `CAST('12A' AS INT)` fails a job. When is `try_cast` the right fix?**

<details><summary>Answer</summary>

When you've decided a `NULL` is the correct answer for that value, and you route the bad rows somewhere a person will see them. Using `try_cast` everywhere just to make errors go away brings back the silent nulls ANSI mode was there to catch.

</details>

## Key takeaways

1. **The driver plans, executors work.** Anything you `collect`, `toPandas` or broadcast passes through the driver's memory.
2. **Actions create jobs, shuffles create stages, partitions create tasks.** Read the Spark UI in that order: job, stage, summary metrics, plan.
3. **Skew is the shuffle keeping its promise.** Broadcast the small side, let AQE split skewed joins, salt hot keys deterministically, and re-key windows and non-combinable aggregates.
4. **Spill is arithmetic.** Size shuffle partitions from measured bytes (100 to 200 MB per task) and let AQE coalesce; prune and filter before you shuffle.
5. **Find who ran out of memory.** Executor OOM is usually skew; driver OOM is usually something you pulled to the driver.
6. **Small files are a write problem first.** Optimised writes, auto compaction, liquid clustering and predictive optimisation; no partitioning under 1 TB; ZORDER is legacy.
7. **Spark 4 is stricter.** ANSI mode turns silent nulls into errors; handle them deliberately with `try_*` functions and quarantine. Use VARIANT for semi-structured data.
8. **Production jobs don't run on all-purpose compute.** Serverless jobs by default, jobs compute with a policy when you need control, and fix the data before buying bigger machines.

## Sources

- Apache Spark: [Cluster mode overview](https://spark.apache.org/docs/latest/cluster-overview.html), [RDD programming guide: shuffle operations](https://spark.apache.org/docs/latest/rdd-programming-guide.html#shuffle-operations) and [Tuning: memory management overview](https://spark.apache.org/docs/latest/tuning.html#memory-management-overview)
- Apache Spark: [Performance tuning, including Adaptive Query Execution and join strategy hints](https://spark.apache.org/docs/latest/sql-performance-tuning.html) and [Configuration](https://spark.apache.org/docs/latest/configuration.html)
- Apache Spark: [ANSI compliance](https://spark.apache.org/docs/latest/sql-ref-ansi-compliance.html), [Spark 4.0.0 release notes](https://spark.apache.org/releases/spark-release-4-0-0.html), [Spark 4.1.0 release notes](https://spark.apache.org/releases/spark-release-4.1.0.html) and [Spark 4.3.0 release notes](https://spark.apache.org/releases/spark-release-4-3-0.html)
- Apache Spark: [Web UI](https://spark.apache.org/docs/latest/web-ui.html)
- Armbrust et al., "Spark SQL: Relational Data Processing in Spark", SIGMOD 2015 (the Catalyst paper)
- Microsoft Learn: [What is Photon?](https://learn.microsoft.com/azure/databricks/compute/photon)
- Microsoft Learn: [Use liquid clustering for tables](https://learn.microsoft.com/azure/databricks/tables/clustering), [When to partition tables on Azure Databricks](https://learn.microsoft.com/azure/databricks/tables/partitions) and [Configure Delta Lake to control data file size](https://learn.microsoft.com/azure/databricks/tables/tune-file-size)
- Microsoft Learn: [Optimize data file layout](https://learn.microsoft.com/azure/databricks/tables/operations/optimize) and [Predictive optimization for Unity Catalog managed tables](https://learn.microsoft.com/azure/databricks/optimizations/predictive-optimization)
- Microsoft Learn: [Lakeflow Jobs](https://learn.microsoft.com/azure/databricks/jobs/), [Configure job tasks](https://learn.microsoft.com/azure/databricks/jobs/configure-task) and [Declarative Automation Bundles](https://learn.microsoft.com/azure/databricks/dev-tools/bundles/)
- Microsoft Learn: [Azure Databricks release notes, January 2026](https://learn.microsoft.com/azure/databricks/release-notes/product/2026/january) and [May 2026](https://learn.microsoft.com/azure/databricks/release-notes/product/2026/may)
- Microsoft Learn: [Apache Spark runtime in Fabric](https://learn.microsoft.com/fabric/data-engineering/runtime) and [Azure Synapse runtimes for Apache Spark](https://learn.microsoft.com/azure/synapse-analytics/spark/apache-spark-version-support)
- Delta Lake: [Release notes](https://github.com/delta-io/delta/releases) and [Optimizations](https://docs.delta.io/latest/optimizations-oss.html)
