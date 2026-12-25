---
title: Chapter 4 · Azure Databricks and Apache Spark internals
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: How Spark really runs your code on Azure Databricks (driver and executors, jobs, stages and tasks, lazy evaluation, narrow and wide transformations, the shuffle, Catalyst, Tungsten, Photon and Adaptive Query Execution), what changed in Spark 4.x, and how to find and fix the four Spark killers (skew, spill, OOM and small files) using the Spark UI, with PySpark fixes, broadcast thresholds and the choice between job, all-purpose and serverless compute.
---

Double the machines, and a job should need half the time. Some jobs need exactly as long as before, and only the bill is new. No machine is broken, and the code has no bug. After this page, you can open the Spark UI, find what such a job is waiting for, and fix that instead of buying more machines.

## Learning objectives

After reading this page, you'll be able to:

- Explain how the driver, executors, jobs, stages and tasks fit together.
- Explain what a shuffle is and why it costs time.
- Find skew, spill, memory errors and small files.
- Choose the right compute for a production job.

## In short

Spark is a tool that processes very large data by splitting the work across many machines. Think of a **restaurant kitchen team**.

- The **driver** is the head chef. It reads your order (your code), plans the menu, splits the work into small jobs and hands them out.
- The **executors** are cooks. Each has a workplace and works on one part of the food.

Most of the time the team is very fast. But problems happen:

- One cook gets all the orders for table 12.
- The fridge fills up and food ends up on the floor.
- Someone asks the head chef to carry all the food alone.

In Spark these are called skew (uneven data), spill (memory too full, so data goes to disk) and OOM (out of memory). They are why one task out of a hundred can run for 45 minutes and fail.

This chapter teaches you to see what the team is doing:

- **How Spark runs code.**
  - There is a driver and there are executors.
  - An action (a request for a result) starts a **job**. The job splits into **stages** at every **shuffle** (moving data between machines).
  - Each stage runs one **task** per partition (one part of the data).
  - Transformations (steps that change data) are **lazy**: they wait until an action.
  - **Narrow** transformations stay on one partition. **Wide** ones move data across the network.
- **How Spark makes it faster.**
  - **Catalyst** turns your DataFrame code into a plan, improves it and picks how to run it.
  - **Tungsten** and **whole-stage code generation** make the plan run very close to the speed of the hardware.
  - On Databricks, **Photon** replaces part of the engine with a faster C++ engine that works on many rows at once.
  - **Adaptive Query Execution (AQE)** changes the plan while it runs. It joins small partitions together, splits uneven ones and changes how joins are done.
- **What changed in Spark 4.x.** The latest Spark is **4.3.0**. **ANSI SQL mode (stricter SQL rules) is on by default** since 4.0. So bad type changes and number overflows now fail, and do not silently become empty values (nulls). **VARIANT** is a built-in type for semi-structured data (such as JSON).
- **The four Spark killers.** Each has its own sign in the Spark UI (its web screen) and its own PySpark (Spark in Python) fix:
  - **skew**: fix with salting (splitting a big key) and AQE skew join;
  - **spill**: fix with partition size and memory;
  - **OOM**: fix collect, broadcast and executor size;
  - **small files**: fix with optimised writes, OPTIMIZE and auto compaction (joining small files).
- **Where to run it.** Job compute (machines for one job), all-purpose compute (shared machines) or serverless (no machines to manage).

Key facts to remember:

- `spark.sql.autoBroadcastJoinThreshold` is **10 MB** by default. AQE's skew join calls a partition skewed when it is more than **5 times the median (the middle value) and over 256 MB**. AQE joins small partitions to aim at **64 MB** by default.
- AQE's skew fix works on **joins**. It does not split a skewed **window function** (a calculation over a group of rows) or an aggregation that cannot be computed in parts.
- For new tables, Databricks advises **liquid clustering** (a flexible way to group data) instead of partitioning and ZORDER. **Predictive optimization** (automatic table upkeep) is on by default for Unity Catalog managed tables.

> 🔗 **Deep dive:** the 5 TB of orders arrive in bronze (the raw layer) through the CDC (change data capture) path built in [Chapter 2](#de-oltp-ingestion). The loading is run as described in [Chapter 3](#de-adf-orchestration). Delta Lake's transaction log and liquid clustering are covered in detail in [Chapter 5](#de-delta-streaming).

## Words you need

| Word | Simple meaning |
|---|---|
| Driver | The one process that plans the work and hands it out |
| Executor | A process on a worker machine that does the work |
| Core (slot) | A place that can run one task at a time |
| Partition | One part of the data. One task works on one partition |
| Job / stage / task | A request for a result / a part of it between shuffles / the smallest unit of work |
| Shuffle | Moving rows between machines so rows with the same key meet |
| Join | Combining rows from two tables that share a key |
| Broadcast | Sending a full copy of a small table to every executor |
| Skew | One partition is much bigger than the others |
| Spill | Data does not fit in memory, so Spark writes it to disk |
| OOM | Out of memory. The process fails |
| GC | Garbage collection: freeing memory that is no longer used |
| AQE | Spark changing its plan while the job runs |
| Delta table | A table stored as files plus a log of changes |

## The 6:00 AM pipeline failure

A job that worked well for two years stops on a Wednesday. The board meets at nine.

### Month 3, Wednesday 03:10: task 87 of 100

It is 07:04 on a Wednesday. Your phone lights up on the kitchen table. Anita has sent a screenshot of the dashboard for senior managers.

The date in its corner says **yesterday**. Under it are four words: "Is this real? Board's at nine." You open the job page on your phone while eating toast.

There is a red run that started before three and failed at 06:20. This is what happened while you slept.

By month 3, loading is calm. The metadata-driven framework from Chapter 3 loads every table on time. The order history in `omni.bronze.orders_raw` has grown to **5 TB** of Delta.

The job that turns it into `gold.fact_sales` is `daily_orders_enrichment`, a PySpark notebook. **Rahul** moved it from the old reporting scripts. It worked well for two years, when the data was a tenth of the size.

At 03:10 on Wednesday, the job's main stage starts 100 tasks. **Ninety-nine finish in about two minutes.** One, task 87, keeps running. At 03:40 it is still running. At 03:55 the executor running it dies:

```text
ExecutorLostFailure (executor 14 exited caused by one
of the running tasks)
Reason: Remote RPC client disassociated. Likely due to
containers exceeding thresholds, or network issues.
Check driver logs for WARN messages.
...
java.lang.OutOfMemoryError: Java heap space
```

Spark tries the task again on another executor. It runs for another 40 minutes and dies the same way. After the fourth try, the job fails at 06:20. At 07:00, **Anita**'s dashboard shows yesterday's sales.

### 07:30: what the Spark UI showed

You open the Spark UI for the failed run with **Nisha**, the platform lead. In the Stages tab, you look at stage 14, which joins orders to stores.

"The median looks healthy," you say. "Under two minutes."

"The median always looks healthy," says Nisha. "Read the last column."

| Metric | Min | 25th percentile | Median | 75th percentile | Max |
|---|---|---|---|---|---|
| Duration | 1.6 min | 1.8 min | 1.9 min | 2.1 min | **45 min (failed)** |
| Shuffle read size | 3.4 GB | 3.7 GB | 3.9 GB | 4.1 GB | **243 GB** |
| Spill (memory) | 2.1 GB | 2.4 GB | 2.6 GB | 2.9 GB | **611 GB** |
| Spill (disk) | 0.9 GB | 1.0 GB | 1.1 GB | 1.2 GB | **198 GB** |
| GC time | 2 s | 3 s | 3 s | 4 s | **19 min** |

*Illustrative numbers. What matters is the pattern: the middle task is fine, the largest task is sixty times bigger.*

The largest task read **243 GB** of shuffle data. The median task read 3.9 GB.

- That is **skew**: one partition holds far more rows than the others.
- Every task also had **spill**: partitions too big for the memory each task has.
- The big task spilled hundreds of gigabytes. It spent most of its effort on garbage collection, and finally failed with **OOM**.

One query finds the hot key (the value with far too many rows):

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

`ONL-001` is the online shop channel. Years ago, someone recorded every online order under one pretend "store", so that reports by store would include web sales. Online grew to 38% of all order lines. So one store became a giant store. Every row with that key goes to the same shuffle partition.

```mermaid
pie title Order lines by store_id, month 3, illustrative
  "ONL-001, the online channel" : 38
  "Top 10 physical mega-stores" : 6
  "Remaining 590 stores" : 56
```

*Hash partitioning (using a number made from the key) sends every row with the same key to the same partition. A key with 38% of the rows puts 38% of the data in one partition.*

### Why AQE didn't save it

Spark 3.2 and later turn on **Adaptive Query Execution** by default. AQE has a skew-join feature built for exactly this problem. Two things stopped it:

1. **AQE was off.** The notebook began with `spark.conf.set("spark.sql.adaptive.enabled", "false")`. Someone copied this years ago from a forum answer about an old Spark 2 problem. Nobody remembered why it was there.
2. **The number of shuffle partitions was fixed at 100.** This also came from the old notebook. It was chosen for a table a tenth of today's size.

`silver.dim_store` is the store table that keeps history (SCD2). It is about 40 MB because it holds map shapes of the stores and the history of opening hours. That is over the 10 MB broadcast limit.

So Spark chose a **sort-merge join** (sort both sides, then match them). It shuffled 5 TB of orders by `store_id` and sent 38% of them to task 87.

### Thursday: the other two killers

Fixing the join does not end the week. Two more problems appear:

- **2 million small files.** `omni.bronze.orders_raw` holds about 2.1 million Parquet files (column format files), each only a few megabytes. The table was split into folders by `store_id` and `order_date`, and the CDC stream adds data every few minutes. About 600 stores, times hundreds of days, times many small writes, makes millions of tiny files. Just **listing and opening** them takes the job's first 25 minutes, and the driver spends that time planning.
- **Spill everywhere.** Even the "healthy" tasks spill 2 to 3 GB each. Why: 100 shuffle partitions for about 630 GB of shuffle data give about 4 GB per task, even without the hot key. On the cluster's workers, each task gets much less than that in working memory.

**Seema**, the FinOps (cloud cost) analyst, also has a question. Why does this job run on an **all-purpose cluster** that six people also use for notebooks? And why did four failed retries keep 40 workers busy for three hours?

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
    16.00 : Seema asks why jobs run on all-purpose compute
  section Friday
    11.00 : Review and the four-killers plan
```

*Skew caused the failure. Spill made it slow. OOM made it fatal. Small files made every try start late.*

> **Mini-challenge:** at 07:35 someone suggests a quick fix: "Double the workers to 80 and run it again before the board meeting." Will the rerun finish?

<details><summary>Answer</summary>

Almost certainly not. Task 87 is **one task on one core**. With 80 workers, the other 99 tasks get more room.

But task 87 still has to sort 243 GB with the same memory per task, and dies the same way. You would pay for a double-size cluster and get the same failure. The fast, safe fix that morning is the one the review found: cut columns from `dim_store` so it can be broadcast, or turn AQE back on. Then rerun.

</details>

### What the review found

At Friday's blameless review (find the cause, do not blame a person), you start with the clear point. "Rahul's job was right for the data it was written for. The data grew 10 times. The platform let a 2019 setting stay until 2026. Nothing told us that one key held 38% of the rows. We fix the system." The findings:

1. **No standard settings.** Notebooks could turn off AQE, fix the number of shuffle partitions and run on any cluster. Nobody reviewed Spark settings.
2. **Skew could not be seen.** Nobody measured how keys were spread. So a slowly growing hot key was not noticed for years.
3. **The wrong join.** A 40 MB dimension (lookup) table could have been broadcast after removing two unused columns. Instead it forced a 5 TB shuffle.
4. **A table layout made for another time.** Splitting folders by a key with many values, plus frequent writes, made millions of small files.
5. **The wrong compute.** A scheduled production job ran on shared, interactive, all-purpose machines.
6. **Retries that repeat the same failure.** An OOM that happens every time was retried four times. That costs four times more and gives no extra chance of success.

The rest of this chapter explains how each finding works, then fixes them one by one.

## Under the hood

This section follows your code from a plan to tasks on machines. It explains where time and memory go.

> [!CAUTION]
> `collect` and `toPandas` bring data into the driver's memory. A large result can crash the driver.

### Driver and executors: the head chef and the line cooks

**In plain English:** one process plans the work, and many processes do it. If you know which is which, you know whose memory each line of code uses.

When `daily_orders_enrichment` runs on Azure Databricks, there are three kinds of process:

- **The driver** runs your notebook or script. There is one driver per application. It:
  - holds the `SparkSession` (your connection to Spark);
  - turns DataFrame code into plans;
  - splits each plan into stages and tasks;
  - gives tasks to executors and tracks them;
  - collects any results you ask for.
- **Executors** are Java processes (JVMs) on the worker machines. Each has a number of **cores** (task slots) and some memory. An executor runs tasks, keeps shuffle files and cached (saved for reuse) data, and reports to the driver.
- **The cluster manager** (Databricks' own, on Azure VMs, virtual machines) starts and stops the machines. On **serverless** compute, Databricks manages all of this and you do not see the machines at all.

Remember one important point about the head chef example: **the head chef also has hands**. Anything that pulls data *to the driver* (`collect()`, `toPandas()`, building a broadcast table) uses the driver's memory. For example, you want to see five order lines and call `toPandas()` on the whole table. Then all the lines travel to the driver first. If the driver runs out of memory, the whole application dies, not only one task.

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

*The driver plans and gives out work. Executors read, compute, shuffle and write. Data does not pass through the driver unless you ask for it.*

#### A worked example: counting the brigade

OmniRetail's job cluster for `daily_orders_enrichment` has 40 workers with 16 cores each (illustrative, and the numbers used later in this chapter):

| Piece | How many | What that means |
|---|---|---|
| Driver | 1 | Plans every stage. Holds any broadcast table while building it |
| Executors | 40, one per worker | Each runs up to 16 tasks at once |
| Task slots | 40 × 16 = 640 | At most 640 partitions processed at the same moment |
| Stage 14's tasks | 100 | Only 100 of 640 slots busy; 540 idle from the start |

The last row shows a second problem, one nobody noticed. With 100 shuffle partitions, five-sixths of the cluster had nothing to do, even before task 87 went wrong.

> **Limit check:** more executors give more parallel work only up to the number of partitions in a stage. They do nothing for a task that is already too big. The driver cannot be spread out: there is exactly one. So anything that sends data to it has a hard limit.

**Edge cases and exceptions:**

- **The driver can be the slow point without OOM.** It may be planning a query over 2.1 million files, or managing 200,000 tiny tasks. That keeps the driver busy while executors wait. Executors may be idle while the driver's CPU is at full load. Then look at the number of files and tasks.
- **A lost executor loses its shuffle files.** When an executor dies, earlier stages may need to run again to remake its shuffle files. So one OOM can cost more than one task.

### Jobs, stages and tasks

**In plain English:** Spark breaks your work into a tree. Each request for a result is a job. Each job splits where data must be shuffled. Each piece is cut into one small task for each chunk of data.

**The everyday example:** a wedding dinner. The booking is the job. Each course is a stage: all the starters must leave the kitchen before the main dishes are plated, because they need the same counters.

Each plate is a task, and every plate in a course goes through the same steps. Where the example is wrong: a kitchen can start the main dishes while the last starter is served. A Spark stage normally waits for every task of the stage before it.

Spark breaks work into three levels. The Spark UI is organised the same way.

- Each **action** creates a **job**: `write`, `count`, `collect`, `show`, `saveAsTable`. One notebook cell can create several jobs.
- A job is split into **stages** at every **shuffle boundary**. Inside a stage, data passes through a chain of steps without leaving the executor.
- A stage runs one **task per partition** of its data. A task is the unit of scheduling: one core, one partition, one try. Stage 14 had 100 tasks because the shuffle made 100 partitions.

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

*Two scan (reading) stages write shuffle files, and the join stage reads them. Every arrow between stages uses network and disk. Every arrow inside a stage uses memory.*

The number of tasks in a stage comes from different places:

| Stage reads from | Number of tasks decided by |
|---|---|
| Files (Delta, Parquet) | The size of the input pieces and the file layout (`spark.sql.files.maxPartitionBytes`, file sizes) |
| A shuffle | `spark.sql.shuffle.partitions`, or AQE's joining of small partitions and splitting of skewed ones if AQE is on |
| JDBC | `numPartitions` with `partitionColumn`, `lowerBound` and `upperBound`. **One task** if you do not set them |

The last row is a second way to get "one task runs for ever". A JDBC (database connection) read from Azure SQL with no split settings is one task that reads the whole table through one connection. OmniRetail does not use JDBC for big reads at all. CDC loads bronze ([Chapter 2](#de-oltp-ingestion)).

> **Limit check:** "one task per partition" is the rule behind everything else in this chapter. It is why a stage cannot finish before its biggest partition does, and why more cores never help one huge task.

> **Mini-challenge:** a notebook cell does `df = orders.join(dim_store, "store_id")`, then `print(df.count())`, then `df.write.saveAsTable("omni.gold.tmp")`. How many jobs run, and how many times is the join computed?

<details><summary>Answer</summary>

At least two jobs, one for each action. Spark may add small extra jobs, for example to build a broadcast or sample data. The join runs **twice**, once for `count()` and once for the write, because nothing was cached or saved in between.

On 5 TB that is a very expensive print line. Write once, then count the table.

</details>

### Lazy transformations and actions

**In plain English:** writing a transformation is like writing a recipe, not cooking it. Spark cooks only when you ask for a result. Then it can reorganise the whole recipe first.

Transformations (`filter`, `select`, `join`, `groupBy`, `withColumn`) do nothing when you call them. They add a step to a **plan**. Only an **action** makes Spark run the plan.

This is **lazy evaluation**. It lets Catalyst improve the whole chain of steps at once. For example, it can move a filter written at the end of your code down to the file reading at the start.

Think of a restaurant order. A waiter who ran to the kitchen after every word ("steak", "medium", "no, chips instead") would waste everyone's time. Spark waits until you say "that's all" (the action), then plans the whole meal.

Where the example is wrong: a waiter writes the order down once. Spark reads the whole recipe again from the top for every action. So a DataFrame used twice is computed twice.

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

*Nothing touches the data until the action. Then the whole plan is improved together.*

This surprises people in two ways:

- **Errors appear late.** A bad type change written in cell 3 fails when the write in cell 9 runs. Under ANSI mode (below), more of these are real failures and not silent nulls.
- **Work is done again.** If two actions use the same DataFrame, Spark computes it twice unless you `cache()` it. Caching a 5 TB DataFrame is rarely the answer. Writing a middle Delta table usually is.

#### A worked example: the filter written last, applied first

Rahul's first notebook read all of `orders_raw`, joined, added columns, and only in its last cell filtered to the last three days. Nothing runs until the write. So Catalyst sees the whole plan at once and moves that filter to the file reading:

| | What the code says | What actually runs |
|---|---|---|
| Step 1 | Read `orders_raw` (5 TB) | Read only files whose statistics (stored min and max values) can hold the last three days |
| Step 2 | Join to `dim_store` | Join the small slice |
| Step 3 | Filter `order_date >= today - 3` | Already applied at step 1 |

The filter "moved" because laziness let the optimiser see it. It moves only when it is on a column that the file reading can use. A filter on a column made by a Python UDF (your own function) stays where you wrote it.

**Edge cases and exceptions:**

- **Hidden actions.** `display()`, guessing the column types of JSON or CSV, and some `describe()` calls run jobs. If a "planning only" cell takes minutes, it is not only planning.
- **`cache()` is lazy too.** It saves data on the next action, and only the partitions that action touches. A `cache()` followed by `limit(10).show()` saves almost nothing.

### Narrow vs wide transformations, and the shuffle

**In plain English:** some steps can be done where the data already is. Others need rows from everywhere brought together. The second kind is the shuffle. It is where most of a job's time and most of its failures happen.

A **narrow** transformation builds each output partition from **one** input partition: `filter`, `select`, `withColumn`, `map`. No data moves between executors. For example, a filter on yesterday's date: each task goes through its own rows and drops the rest. It needs nobody. Spark chains these steps inside one stage.

A **wide** transformation needs rows from **many** input partitions to build one output partition: `groupBy`, `join` (unless broadcast), `distinct`, `orderBy`, `repartition`, window functions with `partitionBy`. For example, for the revenue of `LDN-OXF`, all rows of that store must meet, and they sit in many files. So Spark must **shuffle**. Every task writes its rows into buckets (groups) by the hash of the key, on local disk.

Then every task in the next stage collects its bucket from every executor.

The shuffle is like the post room of a large office. Every desk sorts its letters into boxes by department. Then every department collects its letters from every desk.

It works, but it is the slowest thing in the building. It writes to disk, crosses the network and starts a new stage.

"Then we hire more people for the post," says Vikram.

"They'd go home early," says Nisha. "One department gets 38% of all the letters, and one person has to open them. The new people can only watch."

"Can't they share the pile?" asks Vikram. That is the right question. Salting and the AQE skew join, both below, are two ways to do it.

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

*Narrow steps stay in place. Wide steps send every row with the same key to the same task. This is how one key becomes one huge task.*

> 🔗 **Deep dive:** hot keys are not only a Spark problem. The System Design track covers the same problem for split databases in [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem) and [Hot-key fixes](#sd-replication-sharding/h-hot-key-fixes). There, salting a key is one of the standard answers.

> **Key idea:** skew is not a Spark bug. The shuffle is doing exactly what it promises: **all rows with the same key meet in the same place**. This promise is what makes joins and totals correct. So the fix is one of these: avoid the shuffle (broadcast), split the hot key on purpose (salting, AQE skew join), or change the key.

#### A worked example: what stage 14's shuffle really moved

Before the fix, stage 12 wrote every needed orders column into 100 buckets, using the hash of `store_id` (illustrative sizes, matching the Spark UI table above):

| Bucket | Share of rows | Shuffle data |
|---|---|---|
| The bucket that `ONL-001` went to | about 38% | 243 GB |
| Each of the other 99 | about 0.6% each | about 3.9 GB each |
| **Total** | 100% | about **630 GB** |

Broadcasting `dim_store` removes this shuffle completely: no order data crosses the network for the join. When you cannot avoid a shuffle, removing unused columns first makes every row smaller.

> **Limit check:** you cannot remove every shuffle. Totals, distinct counts and joins of two big tables need one. You can control three things:
>
> - **how much** data crosses (remove columns and filter first);
> - **how many** buckets it goes into;
> - whether one key can fill a bucket.

**Edge cases and exceptions:**

- **Null is also a key.** Every row with a `NULL` join key goes to the same bucket. Filter them out before an inner join. For a left join, handle them separately (see the first war story).
- **`coalesce()` is narrow, `repartition()` is wide.** `coalesce(10)` merges partitions without a shuffle, but can leave a few tasks doing all the work. `repartition(10)` shuffles everything to balance it.
- **Two hot keys can meet.** Two large stores can land in the same bucket by chance. So skew can come from the hash, not only from one key.

### Catalyst: from your code to a physical plan

**In plain English:** Catalyst reads what you asked for, rewrites it into the cheapest equal version it can find, and chooses how each step will run.

**The everyday example:** a car navigation system. You say where you want to go. It checks that the road names exist (analysis), removes useless detours (logical improvement), then picks the motorway or small roads using what it knows about traffic (physical planning).

Where the example is wrong: a navigator with last year's traffic data picks last year's best route. Catalyst with old table statistics does the same.

Every DataFrame or SQL query goes through **Catalyst**, Spark's optimiser (the part that finds a fast way to run it), in four steps:

1. **Analysis.** The first plan ("a table called `orders`, a column called `store_id`") is checked against the catalog, the list of tables (Unity Catalog on Databricks). Names, types and functions are matched. A spelling mistake fails here.
2. **Logical optimisation.** Rewrites by fixed rules that are always good:
   - **predicate pushdown** (filter early);
   - **column pruning** (read only the columns used);
   - constant folding (work out fixed values once);
   - simplifying expressions;
   - changing the join order, if statistics allow.
3. **Physical planning.** Catalyst makes one or more real run plans and picks one using estimated cost and statistics. Here the **join strategy** is chosen (broadcast hash, shuffle hash or sort-merge), and the **exchanges** (shuffles) are placed.
4. **Code generation.** The chosen plan is turned into Java code by whole-stage code generation (next section).

With AQE on, there is a fifth step while the job runs. After each shuffle stage finishes, AQE **improves the rest of the plan again**, using the real sizes it has just measured.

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

*Catalyst plans using estimates. AQE fixes the plan using real numbers as each stage finishes.*

You can read every step with `df.explain(mode="extended")`, and statistics with `mode="cost"`. Look for:

- `Exchange hashpartitioning(store_id, 100)` (a shuffle into 100 partitions);
- `SortMergeJoin` or `BroadcastHashJoin`;
- `PushedFilters` on the scan.

#### A worked example: reading the plan for the join

Before the fix, the formatted plan for the join showed this, in short form:

```text
SortMergeJoin [store_id], [store_id], LeftOuter
:- Sort [store_id]
:  +- Exchange hashpartitioning(store_id, 100)
:     +- Scan orders_raw
+- Sort [store_id]
   +- Exchange hashpartitioning(store_id, 100)
      +- Scan dim_store  (all 14 columns)
```

There are three things to read in it:

- `SortMergeJoin` (not broadcast);
- `hashpartitioning(store_id, 100)` (the fixed 100 partitions);
- "all 14 columns" on the dimension table (the 40 MB that was over the limit).

After removing columns, the same query shows `BroadcastHashJoin`, and no `Exchange` above the orders scan.

> **Limit check:** Catalyst can only improve what it can see. A Python UDF is a closed box: no filter can move through it and no statistic describes its output. Its cost-based choices are only as good as the statistics. Predictive optimisation keeps them fresh for Unity Catalog managed tables. Other tables may not have this.

### Tungsten and whole-stage code generation

**In plain English:** once the plan is chosen, Tungsten makes it cheap to run. Rows are packed as raw bytes, Spark manages memory itself, and several steps are compiled into one tight loop.

Catalyst decides *what* to run. **Tungsten** is the set of changes that make it run fast on a JVM (Java's runtime):

- **Binary row format.** Rows are stored as compact bytes (`UnsafeRow`), not as Java objects. This saves memory and garbage collection.
- **Its own memory management.** Spark takes and frees its own memory blocks for sorts, hash tables (fast lookup tables) and totals, partly outside the Java heap.
- **Algorithms that use the CPU cache well.** Sorts and hash tables are arranged to suit the processor's fast memory.

**Whole-stage code generation** joins the steps of one stage (scan, filter, project, aggregate) into one generated Java function with a tight loop. Without it, each step would be called separately for every row. In `explain()` output, steps inside a joined stage are marked with `*(n)`.

It is like a cook who prepares a dish in one smooth movement at one place, instead of passing the plate between five cooks.

Two things break code generation and send rows back to slower paths:

- **Python UDFs** (rows are sent to a Python process and back);
- very wide expressions that are bigger than the limit for generated code.

Replacing a Python UDF with built-in functions is often the biggest single speed gain in an old notebook.

> **Limit check:** Tungsten makes the work on each row faster. It does not change the shape of the job. Skew, spill and small files are problems of how data is spread. A faster inner loop only reaches them sooner.

> **Mini-challenge:** an old stage uses a Python UDF `clean_sku(s)` that makes SKU (product) codes upper case and removes spaces at the ends. The plan shows `BatchEvalPython` and no `*(n)` mark around it. What would you change, and what result do you expect?

<details><summary>Answer</summary>

Replace it with built-in functions: `F.upper(F.trim(F.col("sku")))`. The stage goes back into code generation (and into Photon where it is on). Rows stop travelling to a Python process and back. Catalyst can now push filters on `sku` through it. A UDF that only calls text functions is pure extra cost.

</details>

### Photon

**In plain English:** Photon is a faster engine that Databricks puts underneath Spark. Same plans, same results, a different engine.

**The everyday example:** putting a more powerful engine in a delivery van. Every route gets faster. But a van waiting for one huge parcel to be unloaded by hand still waits. The engine just runs better while it waits.

**Photon** is Databricks' own query engine, written in C++. It is vectorised (works on a batch of values at once). Catalyst still plans the query. Photon **runs** the plan steps it supports, processing columns in batches with special CPU instructions. For anything it does not support, normal Spark runs it.

What an architect should know:

- Photon is **always on** for serverless compute, SQL warehouses and serverless pipelines. On classic compute it is on by default on screen. Through the API you must set `runtime_engine = PHOTON` yourself.
- It does not run UDFs, the RDD or Dataset APIs (older Spark interfaces) or stateful streaming (streaming that remembers earlier data). It gives no gain on queries under about two seconds.
- Some features need it: predictive I/O and dynamic file pruning (skipping files during the run) in `MERGE`, `UPDATE` and `DELETE`.
- In the Spark UI, Photon steps have names like `Photon...`. If a plan keeps leaving Photon around a UDF, remove that UDF.

Seema has read about Photon too. "If it's so fast, does it repair task 87?"

"It makes skew faster, not fixed," says Nisha. "A task holding 38% of the data is still one task on one core, however fast that core is."

Fabric has a similar idea, the **Native Execution Engine** (Apache Gluten with Velox). It is available in Fabric Runtime 1.3 and 2.0, and you switch it with `spark.native.enabled`.

**Edge cases and exceptions:**

- **Part plans.** A plan can run partly in Photon and partly in classic Spark. Each switch costs a data conversion. So one UDF in the middle of a joined stage can make Photon slower than you expect. Look for switches in the plan.
- **Short queries.** Queries under about two seconds get no gain. So Photon on a cluster that mostly runs tiny queries costs money with no speed gain.

### Adaptive Query Execution

**In plain English:** Catalyst plans before it has seen the data. AQE lets Spark change its mind in the middle, once it knows how big each piece really is.

**The everyday example:** a car navigator that changes the route. You start on the planned motorway. At the first exit it sees the traffic jam ahead and sends you around it.

Where the example is wrong: AQE only gets an exit at each shuffle boundary. Between them, it must stay on the road it is on. This is why it cannot save a broadcast that was too big from the start.

AQE has been **on by default since Spark 3.2** (`spark.sql.adaptive.enabled = true`). At every shuffle boundary it plans again, using the real size of each shuffle partition. Three of its features matter here.

**1. Joining small partitions after a shuffle (coalescing).** Say you set 2,000 shuffle partitions and most are tiny. AQE merges neighbours until each is near `spark.sql.adaptive.advisoryPartitionSizeInBytes` (default **64 MB**). So you can set a high partition count without paying for thousands of tiny tasks.

**2. Changing the join method while running.** A join side may turn out, after filtering, to be smaller than the broadcast limit. Then AQE changes a planned sort-merge join into a broadcast hash join. (Or into a shuffled hash join under `spark.sql.adaptive.maxShuffledHashJoinLocalMapThreshold`.) `spark.sql.adaptive.localShuffleReader.enabled` avoids shuffling again the side that was already shuffled.

**3. Skew join handling.** This is set by `spark.sql.adaptive.skewJoin.enabled` (default **true**). A shuffle partition counts as skewed when both of these are true:

- it is larger than **5 times the median** (`skewedPartitionFactor`);
- **and** it is larger than **256 MB** (`skewedPartitionThresholdInBytes`).

AQE splits that partition into several smaller tasks. It **copies the matching partition of the other side** to each of them. Task 87's 243 GB would have become dozens of tasks of a few gigabytes each.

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

*AQE decides after the data is shuffled and measured. So it is more accurate than any estimate made before the job started.*

AQE's limits are as important as its features:

- **Skew handling works on joins.** It does not split a skewed partition that feeds a **window function** (`row_number() over (partition by store_id ...)`). It also does not split one for an aggregate that cannot be computed in parts, such as `collect_list`. Nor for a `repartition` on the hot key.
- **It cannot split one key below one row group** (a block of rows inside a file). If one key is truly huge, how the data is laid out limits the split.
- **It only acts at shuffle boundaries.** A broadcast that is too big is planned before AQE ever sees a size.
- **It only works if it is on.** Task 87 showed this.

In the Spark UI's SQL / DataFrame tab, an AQE plan shows `AdaptiveSparkPlan isFinalPlan=true`. It also shows `AQEShuffleRead` steps marked `coalesced` or `skewed`, with counts. This is your proof that it did something.

#### A worked example: stage 14 with AQE switched back on

Take the Spark UI numbers from the crisis and use AQE's skew rule on them:

| Check | Arithmetic | Result |
|---|---|---|
| Median partition | From the stage summary | 3.9 GB |
| Factor test | 5 × 3.9 GB = 19.5 GB; is 243 GB bigger? | Yes |
| Size test | Is 243 GB bigger than 256 MB? | Yes |
| Verdict | Both tests pass | **Skewed**: split it |
| Split size | About the size of a normal partition, about 3.9 GB | About **62** tasks of about 3.9 GB |

Each of those 62 tasks gets a copy of the `dim_store` rows for `ONL-001`, which are tiny. The stage now has about 161 tasks of similar size, not 99 small ones and one giant. Each task still spills, because 3.9 GB is too much per task (that is the spill fix, killer two). But no task holds 243 GB.

> **Limit check:** AQE splits **skewed join partitions**, merges small partitions and changes join methods. It does not fix skew in window functions or in aggregates that cannot be computed in parts. It cannot help before the first shuffle. It can only split as finely as the data's layout allows. It is a safety net. You still need to know your keys.

**Edge cases and exceptions:**

- **Both sides skewed on the same key.** AQE can split one side and copy the other. But when both are huge for the same key, the copying itself costs a lot. Salt the key, or design the join differently.
- **Coalescing changes your partition count.** 4,000 partitions with AQE on does not mean 4,000 tasks. AQE merges towards the advised size. Read `AQEShuffleRead` to see what really ran.
- **Serverless chooses for you.** On serverless, many AQE settings are managed for you, and `spark.conf.set` may be ignored. Design jobs that do not need these settings.

> **Mini-challenge:** with AQE on, a later stage computes `row_number() over (partition by store_id order by order_ts)` across all orders. Does AQE split the window partition of `ONL-001`?

<details><summary>Answer</summary>

No. Skew handling applies only to joins. A window needs every row of one partition key in one place, in order.

So the 38% for `ONL-001` lands in one task again. Change the window key (partition by `order_line_id` to remove duplicates), or first total the rows to one per store per day, as the code section shows.

</details>

> **Try this yourself:** on a small dev cluster:
>
> 1. Build a skewed table with `big = spark.range(50_000_000).withColumn("k", F.when(F.col("id") % 10 < 4, F.lit(0)).otherwise(F.col("id") % 1000))`.
> 2. Build a second table with `other = spark.range(5_000_000).withColumn("k", F.col("id") % 1000)`.
> 3. Set `spark.sql.autoBroadcastJoinThreshold` to `-1`, so Spark cannot avoid the shuffle.
> 4. Run `big.join(other, "k").count()` with AQE off, and again with AQE on.
> 5. Compare the largest and median task times of the join stage, and find the `skewed` count on the `AQEShuffleRead` step.

### Executor memory: why tasks spill

**In plain English:** each task gets a share of its executor's memory for sorting and joining. When its piece of data does not fit, the extra goes to disk (spill). When even that cannot work, it crashes (OOM).

**The everyday example:** sixteen cooks sharing one long counter. Each has a small space to chop on. Give one cook half a cow, and they put it on the floor and fetch pieces back (spill).

Give them one piece too big to lift, and their work stops (OOM). Where the example is wrong: on a counter, a cook can borrow a neighbour's space. In Spark the share is set by how many tasks run at once, and an idle neighbour does not help much.

Every executor's JVM heap (main memory area) is divided into parts:

- A small amount is reserved first.
- A share of the rest (`spark.memory.fraction`, 0.6 by default in the Spark docs) becomes **unified memory**.
- Unified memory is shared by **execution** (shuffles, joins, sorts, aggregations) and **storage** (cache).
- Execution can borrow from storage and remove cached blocks. `spark.memory.storageFraction` protects part of storage from removal.
- Outside the heap, **memory overhead** covers the JVM itself, extra buffers and Python processes.

On Databricks, the platform sets these from the node (machine) type. Check the current docs before you change them.

The number that matters is **execution memory per running task**. It is about the execution pool divided by the number of tasks running at once on that executor. With 16 cores, 16 tasks share it.

When a task's sort or hash table does not fit, Spark **spills**. It writes part of the data to local disk and merges it back later. The Spark UI shows two numbers:

- **Spill (memory)**: the size in memory of what was spilled;
- **Spill (disk)**: its smaller, compressed size on disk.

"So spill is an error?" asks Rahul.

"No, a little is normal and harmless," says Nisha. "But gigabytes per task mean that the partitions are too big for each task's memory. Then your job isn't calculating. It's waiting for the disk."

Sometimes even spilling is not enough. This happens when one key's rows, a huge list or the build side of a hash table cannot be split. Then the task throws **OutOfMemoryError** and the executor dies. Spark tries the task again somewhere else, where it fails the same way.

#### A worked example: memory per task on the month-3 cluster

Assume each worker gives its executor a heap of about 48 GB (illustrative. Databricks sets this from the node type):

| Step | Arithmetic | Result |
|---|---|---|
| Unified memory | (48 GB minus about 0.3 GB reserved) × 0.6 | about 28.6 GB |
| Tasks running at once | 16 cores | 16 tasks |
| Execution memory per task, at best | 28.6 GB ÷ 16 | about **1.8 GB** |
| A "healthy" partition in stage 14 | From the stage summary | 3.9 GB of shuffle data |

A 3.9 GB partition goes into a 1.8 GB space, so every task spills. This is exactly what Thursday's numbers showed. With 128 MB per partition, the same 1.8 GB holds it many times over.

> **Limit check:** spill is a speed problem, not a correctness problem. The answer is still right, only slow. OOM is different. It happens when something cannot be split, and no amount of spilling helps. Examples are one key's rows in a sort-merge, a huge list, or the build side of a hash table.

**Edge cases and exceptions:**

- **Python memory is outside the heap.** Pandas UDFs and Python processes use memory overhead, not the JVM heap. A job that uses a lot of Python can be killed by the container's limit while the heap looks fine.
- **Caching leaves less memory for work.** Cached blocks share the unified pool. Execution can remove them, but only down to the protected storage share.
- **Fewer cores, more memory per task.** With 8 tasks per executor instead of 16, each task gets double the share. This is a fair option for a job with heavy shuffles, but less work runs in parallel.

> **Watch out!** Bigger workers make skew failures slower, not rarer. Task 87 would run out of memory on any worker that could not hold 243 GB of sort data. And double memory doubles the bill for every healthy task too. Fix how the data is spread first. Then choose the worker size.

### Spark 4.x: what changed that matters here

**In plain English:** Spark 4 is stricter about bad data and better with messy data. Both changes show problems that used to be hidden.

**The everyday example:** a new auditor who will not round numbers. The old one accepted "about right". The new one sends back every line that does not add up. The first week is painful, and every problem was already there.

Apache Spark is at **4.3.0** (released 2026-10-30). The project now releases new features every three months. Databricks Runtime 18 runs on Spark 4.1, and Fabric Runtime 2.0 runs Spark 4.1 with Delta 4.2. Azure Synapse stays on Spark 3.5, with no Spark 4 runtime. Two changes matter most for moving Rahul's job.

**ANSI SQL mode is on by default** (since 4.0; `spark.sql.ansi.enabled = true`). With the old, non-ANSI behaviour, Spark accepted things in ways that hid data problems:

| Expression | Non-ANSI (old default) | ANSI (Spark 4 default) |
|---|---|---|
| `CAST('12A' AS INT)` | `NULL` | Error: invalid cast |
| `int_col + 1` when it overflows | Wraps around silently | Error: arithmetic overflow |
| `x / 0` | `NULL` | Error: division by zero |
| Invalid date string to `DATE` | `NULL` | Error |

OmniRetail moved the job to DBR (Databricks Runtime) 18. On day one it failed with a type change error. 0.2% of SKU codes in the ERP feed had letters in them. For years they had been silently turned into nulls and left out of the margin (profit) report.

ANSI mode found a data quality bug that had been costing real money.

The right answer is not to turn ANSI off. Instead:

- use `try_cast`, `try_divide` and similar functions **where you have decided that null is the correct answer**;
- send the bad rows to a quarantine table (a holding area) with a named owner ([Chapter 8](#de-quality-governance)).

#### A worked example: the SKU cast, before and after

The ERP feed sends `sku_code` as text, and the margin job changes it to a number for a lookup:

| `sku_code` | Spark 3.5 (non-ANSI) | Spark 4, `CAST` | Spark 4, `try_cast` plus quarantine |
|---|---|---|---|
| `"104233"` | 104233 | 104233 | 104233 |
| `"10A233"` | `NULL`, row silently removed by the join | **Job fails** | `NULL`; row copied to quarantine with the reason |
| `""` | `NULL` | **Job fails** | `NULL`; quarantined |

0.2% of rows looks small until you count it over years of margin reports. The third column is the design: the job keeps running, and a named person sees every bad code.

**Edge cases and exceptions:**

- **Turning ANSI off to "unblock" a move.** It works, and it hides the bug again. If you must, limit it to one job with a ticket and an end date. Never do it in a cluster policy (rules for all clusters).
- **Overflow in old totals.** An `int` sum that went wrong silently under the old behaviour now fails. Change to `bigint` or `decimal` before you add up money or counts.

> **Mini-challenge:** after the move to DBR 18, a job fails on `x / 0` in a margin calculation. `x` is revenue and the number you divide by is units sold. Should you use `try_divide`?

<details><summary>Answer</summary>

Only if "no margin per unit" is the right business answer for zero units. It usually is: a product with no units sold has no margin per unit. Then `try_divide` returning `NULL` is a decision, and you write it down.

If zero units should never happen (for example, on a sales line), the error shows a data quality problem. Put the row in quarantine and find out why.

</details>

**VARIANT** is a built-in type for semi-structured data. It was added in Spark 4.0. It became GA (generally available) in 4.1, with shredding on by default. Spark 4.3 adds functions to change VARIANT values, and `JSON_TABLE`.

VARIANT stores JSON-like data in a compact binary form. "Shredding" stores often used fields as real columns behind the scenes, so queries on them are fast.

OmniRetail's online orders have an `order_attributes` JSON field (gift wrap, delivery time, discount codes). Its fields change every few months. There are three ways to keep it:

- as a `STRING` column: every query must read the text again;
- as fixed columns: it breaks on every change;
- as VARIANT: the middle way.

On the Delta side, VARIANT arrived in Delta 4.0. Delta 4.2 stops Spark 4.0 clients from writing to variant tables. So keep reader and writer versions matched.

Other new things in Spark 4.x that you will meet:

- SQL scripting (GA and on by default since 4.1);
- the SQL pipe syntax `|>`;
- string collations (rules for comparing text);
- the Python Data Source API;
- **Spark Declarative Pipelines** (the open-source engine behind Lakeflow pipelines, from 4.1);
- real-time mode for Structured Streaming ([Chapter 5](#de-delta-streaming)).

Spark Connect is still **not** the default (`spark.api.mode = classic`).

### How serverless jobs reach your private systems

**Serverless** means the provider runs the machines for you. In Azure Databricks, serverless compute runs in the provider's own network, not inside yours. So it can't reach a database in your office just because your classic clusters can.

Think of a hired cleaner who works from another building. They need a door and a pass before they can enter.

You need a designed path. A common one has these parts:

```mermaid
flowchart LR
  Job["Serverless job"] --> PE["Private endpoint"]
  PE --> PLS["Private Link service"]
  PLS --> LB["Internal load balancer"]
  LB --> Fwd["Forwarding machines"]
  Fwd --> DB["On-premises SQL Server"]
```

An account administrator creates a **network connectivity configuration** (NCC) in Databricks and attaches it to the workspace. A rule in it asks for a private endpoint. Your network team approves it. From your network, traffic goes on over your private link to the office, such as ExpressRoute or VPN. This needs the Premium plan; check the current docs.

Before you build, ask these questions:

1. Which names and ports must the job reach?
2. Who runs and patches the forwarding machines?
3. What happens if one machine stops?
4. How will you test name lookup and the firewall?

The other way is to run that job on classic compute inside your network. It can be simpler if only one small job needs access.

The mistake is to open wide public address ranges in the firewall. Many other customers may share those addresses, and they change. Prefer the private path and allow only the ports you need.

## Boundaries, trade-offs and anti-patterns

Spark isn't the answer to every data problem. This section shows when to use it and when to use something else.

### When to use it

Spark on Azure Databricks is the right tool when:

- **The data is so big that you need many machines.** Terabytes of orders, joins between large tables, rebuilding all of history, backfills (loading past data). For example, finance changes the rule for returns, and every old order must be calculated again.
- **The work is more than SQL.** Preparing data for ML in Python, reading semi-structured data, complex history logic (SCD2), your own data quality checks.
- **You want one engine for batch and streaming** over the same Delta tables, with Structured Streaming and Lakeflow pipelines.
- **You need open table formats and governance (control) together**: Delta (and managed Iceberg) under Unity Catalog, which other engines can also read.

### When NOT to use it

Anita has a table with the sales targets, 2 GB in all. "Put it on the big cluster," she says. "I want it fast."

"The cluster needs minutes to start," says Rahul. "A SQL warehouse would be finished by then." It is the first point of this list:

- **Small data.** A 2 GB table does not need a cluster. A SQL warehouse, DuckDB or a one-machine job starts faster and costs less. Spark 4.3 has optional fast paths for small data. They help, but a cluster is still not free.
- **Very fast single lookups.** Spark answers analysis queries in seconds, not single-row lookups in milliseconds. Use Lakebase (managed Postgres, with tables synced from Unity Catalog), Azure SQL or Cosmos DB for that.
- **Only reporting SQL.** Dashboards over gold tables belong on a SQL warehouse (Databricks SQL, Fabric Warehouse or Snowflake; [Chapter 6](#de-warehouse-showdown)). There Photon is always on, and the handling of many users is managed for you.
- **Row-by-row business logic.** Calling an API for each row from a UDF turns a large parallel engine into a slow HTTP client that keeps retrying. For example, one web call per order line to ask for an exchange rate, although the rate is the same all day.

### Hard boundaries and costs

| Boundary | What happens | What to do |
|---|---|---|
| One partition is processed by one task on one core | Adding machines cannot split a hot key | Broadcast, salt, AQE skew join, or change the key |
| Driver memory is limited | `collect()`, `toPandas()` or a large broadcast kills the whole application | Write results to tables; limit broadcasts |
| Broadcast tables are built on the driver and copied to every executor | A "small" table that is really 2 GB uses many times more memory across the cluster | Keep broadcasts to tens or low hundreds of MB, and measure |
| Shuffles use local disk and the network | Wide transformations take most of the run time | Avoid wide steps you do not need; remove columns before shuffling |
| AQE acts only at shuffle boundaries, and skew join only for joins | Skewed windows and aggregates stay skewed | Change window keys, aggregate in two steps |
| The number of files sets planning and listing time | Millions of small files make jobs start late | Optimised writes, auto compaction, OPTIMIZE, liquid clustering |
| Python UDFs leave the JVM and Photon | Slow stages with a lot of data conversion | Built-in functions, or Arrow-optimised UDFs (faster data passing) where you must |
| Serverless limits Spark settings | Many `spark.conf.set` calls are ignored or rejected | Design jobs that do not depend on settings; check which ones serverless supports |

**What you pay for (no prices).** Databricks bills in DBUs (Databricks units) per hour, by compute type. With classic compute you also pay for the Azure VMs. Serverless includes both. **All-purpose compute is billed at a higher rate than jobs compute** for the same work (check the pricing page for your region and plan).

The four killers also cost money:

- a skewed stage keeps the whole cluster while one core works;
- spill turns CPU time into disk time;
- a retried OOM pays for the same failure again.

Seema reads the first point twice. "Forty workers, and 39 of them had nothing to do?"

"For most of three hours," you say. "And we paid for all forty."

Her month-5 bill ([Chapter 6](#de-warehouse-showdown)) starts here. There are general Azure ways to cut cost, such as Spot VMs for job clusters that can be stopped. Spot VMs are cheap machines that can be taken back. See [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero).

### Anti-patterns OmniRetail retired

| Anti-pattern | Symptom | Replacement |
|---|---|---|
| `spark.sql.adaptive.enabled = false` "because of an old bug" | Skew and tiny partitions are not handled | AQE on, forced by cluster policy |
| Fixed `spark.sql.shuffle.partitions = 100` for every job | Spill on big jobs, wasted effort on small ones | A high starting number plus AQE coalescing |
| Splitting folders by a key with very many values | Millions of small files | No partitions under 1 TB; liquid clustering |
| `df.collect()` to "check the data" in production | Driver runs out of memory | `display(df.limit(...))` in development; write to a table in jobs |
| Python UDF to clean text | Stage leaves Photon and code generation | Built-in functions |
| Scheduled jobs on all-purpose clusters | Shared with noisy users, higher rate, not isolated | Jobs compute or serverless jobs |
| Retrying OOM four times | Four times the cost, same result | Fix the cause; limit retries for failures that happen every time |
| Bigger workers to "fix" skew | Bill doubles, task still fails | Fix how data is spread first |

## Tool and architecture showdown

These tables compare the four common slow-job causes, join methods and compute types.

### The four Spark killers at a glance

| Killer | Signature in the Spark UI | Root cause | First fix | Second fix |
|---|---|---|---|---|
| **Skew** | Stage summary: largest task time and shuffle read are many times the median. One task still running long after the rest | One key (or a few) holds a large share of rows after a shuffle | Broadcast the small side, or let AQE skew join split it | Salt the hot key; change window keys; aggregate in two steps |
| **Spill** | Spill (memory) and Spill (disk) on many tasks; long tasks with heavy disk use | Shuffle partitions too big for each task's memory | More shuffle partitions with AQE coalescing; aim for 100 to 200 MB per partition | Workers with more memory, or fewer cores per executor |
| **OOM** | `OutOfMemoryError`, `ExecutorLostFailure`, container killed; or the driver dies | Executor: skew or rows that cannot be split. Driver: collect, toPandas, broadcast | Remove the cause (skew, collect, too big a broadcast) | Size executors and driver for the real need that is left |
| **Small files** | The scan step shows a huge "number of files read"; the job starts late; the driver is busy listing; `DESCRIBE DETAIL` shows millions of files | Many small writes, too many partitions, too many writing tasks | Optimised writes and auto compaction | `OPTIMIZE`, liquid clustering, predictive optimisation |

> **Interview tip:** when you hear "one task out of a hundred", say **skew**. Then prove it before you fix it:
>
> - the stage summary's largest value against the median;
> - the hot key from a `groupBy().count()`;
> - the join type in the plan.
>
> Interviewers want the evidence as much as the fix.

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

*Start from the sign in the Spark UI, then follow the branch. Most slow jobs are one of these ends.*

### Join strategies and broadcast thresholds

Spark has three main ways to do a join on equal keys. The choice decides whether skew can hurt you at all. For example, with the first method, the 38% of `ONL-001` would have hurt nobody.

| Strategy | How it works | Shuffles the big side? | Skew risk | When Spark picks it |
|---|---|---|---|---|
| **Broadcast hash join** | The small side is collected to the driver, built into a hash table and sent to every executor. Each task joins its own part of the big side | **No** | None from the join key | Small side under `spark.sql.autoBroadcastJoinThreshold` (default **10 MB**), or a `broadcast()` hint |
| **Shuffle hash join** | Both sides are shuffled by key. The smaller side of each partition is built into a hash table | Yes | High: a hot key's hash table must fit in memory | AQE prefers it under its local-map limit, or you give a hint |
| **Sort-merge join** | Both sides are shuffled and sorted by key, then merged | Yes | High: one task sorts and merges the hot key's partition. It spills and does not fail, until it cannot | The default for joins of two large tables |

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

*A broadcast join never shuffles the 5 TB side. So the rows of ONL-001 stay spread across the files they came from. Skew in the join key no longer matters.*

The limits, as documented:

- `spark.sql.autoBroadcastJoinThreshold`: **10485760 bytes (10 MB)** by default. Set it to `-1` to turn automatic broadcasting off.
- `spark.sql.adaptive.autoBroadcastJoinThreshold`: used only by AQE while the job runs. If it has no value of its own, it uses the setting above.
- A `broadcast()` hint overrides the limit. That is both its strength and its danger: a hint on a growing table will one day broadcast gigabytes. Spark also has a fixed maximum broadcast size and a broadcast time limit. Check the current docs for both, and stay far below them.
- Databricks Runtime may tune broadcasting beyond the open-source defaults. Check the docs for your runtime.

> 🔗 **Deep dive:** one database engine uses the same three join methods. There the trade-off is memory grants (memory given to a query), not shuffles. See [Joins: nested loops, hash match and merge](#db-execution-plans/h-joins-nested-loops-hash-match-and-merge) in the Databases in Depth track.

OmniRetail's simple rule: **broadcast on purpose up to about 100 to 200 MB of size in memory, measured, on workers with enough memory. Above that, do not broadcast. Fix skew another way.** The 40 MB `dim_store` was over the 10 MB default only because it carried two columns the job never used.

Selecting six columns made it 6 MB, and Spark broadcast it without being told.

Suresh likes this and wants more of it. "Then set the limit to 2 GB, and we never shuffle again."

> **Limit check:** a broadcast saves a shuffle but uses driver and executor memory. It is the best join while the small side stays small. "Every executor holds a full copy," Nisha answers. "Your 2 GB on 40 executors are 80 GB of memory, before any work starts."

### When a join on history multiplies your rows

A **Type 2 dimension** keeps every version of a record. So one customer can have many rows, and the customer number is no longer unique. A join that uses only that number matches each sale with every version. This is called **fan-out**: the join creates rows that don't exist.

Suppose each OmniRetail customer has 5 versions on average (for illustration). A join of 10 million sales then returns about 50 million rows. Join the same table a second time, perhaps for the gift receiver, and it becomes 250 million. In the Spark UI you see shuffle and spill grow far faster than the input. A bigger cluster only moves the extra rows faster. Sums are wrong as well.

The fix is to choose **one** version for each fact row. Use the current row when you want today's attributes, or the dated row for the attributes at the time of the sale:

```sql
SELECT s.sale_id, s.amount, c.loyalty_tier
FROM fact_sales s
LEFT JOIN dim_customer c
  ON  c.customer_id = s.customer_id
  AND s.sold_at >= c.valid_from
  AND (s.sold_at < c.valid_to OR c.valid_to IS NULL);
```

For today's view, replace the two date lines with `AND c.is_current`. Keep the filter in the `ON` clause, so a left join still keeps sales with no match. Better still, store the dimension's surrogate key (the key of one version) on the fact row when you load it.

**How to see that it works.** Count the rows before and after the join; they must be equal. Test that each customer has at most one current row, and that date ranges don't overlap. In the query plan, check the rows coming out of each join.

### Job compute vs all-purpose compute vs serverless

| | All-purpose compute | Jobs compute (job clusters) | Serverless (jobs and notebooks) |
|---|---|---|---|
| Created | By a person; runs until stopped, or stops itself when idle | By the job run; stopped when the run ends | By Databricks when needed; no cluster to manage |
| Meant for | Trying things out while developing, shared notebooks | Scheduled production jobs | Production jobs and notebooks that do not need their own cluster settings |
| Isolation | Shared by users and jobs: they slow each other down | One run, one cluster (or shared by the tasks of one job) | Managed by Databricks |
| Start time | Already running (you pay while idle) | Minutes to start VMs, less with pools | Fast start |
| Settings | Full control | Full control, set in the job | Limited Spark settings; Photon always on; environment versions |
| Rate | Higher rate per DBU than jobs compute | Lower rate | Serverless rate, VMs included |
| Retries | Whatever you configure | Whatever you configure | Auto-optimised retries by default |
| Watch for | Production jobs moving onto it quietly | You must size the cluster; start-up delay | Some work is not supported (for example real-time mode in serverless jobs); settings you need may be ignored |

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

*Work that repeats belongs on the right. Whether it needs a cluster you set up decides top or bottom.*

#### A worked example: what Wednesday cost, in machine-hours

Seema's question has a number behind it. Using the figures from the story:

| | Wednesday, month 3 | After the fixes |
|---|---|---|
| Compute | All-purpose cluster, 40 workers, shared | Serverless jobs |
| Run time | About 3 hours, four failed attempts | About 16 minutes (the "after" timeline above) |
| Worker-hours | 40 × 3 = **120**, at the higher all-purpose rate | A small fraction of that, at the jobs rate |
| Output | Nothing; yesterday's dashboard | `gold.fact_sales` by 03:30 |

"So serverless saved us the money," says Seema.

"Not first," says Rahul. "The broken job would have failed there too." The saving did not come first from a lower rate. It came from fixing the job so it finishes, then running it on machines that exist only while it runs.

> **Limit check:** serverless removes cluster management, not data problems. A skewed join on serverless is still one huge task. You just cannot see or tune the cluster under it.

OmniRetail's rules after month 3:

- **All-purpose compute** is for people. It stops itself when idle, and a **cluster policy** forbids running scheduled jobs on it.
- **Production jobs use serverless jobs** compute by default. `daily_orders_enrichment` moved there once it no longer depended on special settings, which was the point of fixing it properly.
- **Jobs compute** with a policy is the exception. It is for jobs that need Spark settings, libraries or networking that serverless does not support. The policy forces AQE on and Photon on, sets auto-scaling limits, and requires tags to charge costs to teams.

> **Mini-challenge:** a streaming job keeps its own state (memory of earlier data) and needs a special Spark setting for its state store. Seema wants everything on serverless jobs. Where does this job go?

<details><summary>Answer</summary>

Jobs compute with a cluster policy, the documented exception. Serverless limits Spark settings. So a job that depends on a setting that serverless ignores would behave differently there, or not work.

This is why the chart puts it at the top right. Write down why it is an exception, and check again when serverless supports what it needs.

</details>

### Spark platforms on Azure in late 2026

| | Azure Databricks | Fabric Spark | Azure Synapse Spark |
|---|---|---|---|
| Spark version | DBR 18 on Spark 4.1 (one DBR 18 version line with dated updates) | Runtime 2.0: Spark 4.1, Delta 4.2, Python 3.13 (GA, default) | Stays on Spark 3.5; no Spark 4 runtime |
| Native engine | Photon | Native Execution Engine (Gluten and Velox) | None |
| Table layout | Liquid clustering, `CLUSTER BY AUTO`, predictive optimisation | V-Order by default; liquid clustering advised for silver and gold | Partitioning and ZORDER-era practices |
| Governance | Unity Catalog | OneLake catalog and OneLake security | Purview (governance retiring 2027-11-12) |
| Status | Main choice for OmniRetail's lakehouse | A main product for Microsoft | Supported, but not getting new features; Microsoft calls Fabric strategic |

"Do my people have to learn Spark three times?" asks Vikram. No. Everything in this chapter about how Spark works applies to all three. A hot key is a hot key everywhere. They differ in the fast engine, the automatic table upkeep and the governance layer.

## Production code and pipeline blueprints

Each example here finds or fixes one problem. Start with the diagnosis notebook.

> [!IMPORTANT]
> Measure before you change a setting. Otherwise you can't tell if the change helped.

All code is PySpark or Spark SQL on Databricks Runtime 18, using Unity Catalog tables in the catalog `omni`. Where a property or API is newer or only on one platform, it is marked **shape only — check the current docs**.

### 0. A diagnosis notebook you run first

Measure before you change anything. These four checks find most problems in under five minutes.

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

A `Window.partitionBy()` with no columns puts all rows in one partition. That is fine here because its input is the small result of a `groupBy`, never the raw table.

In the Spark UI, look in this order:

1. **Jobs tab**: which job is slow or failed.
2. **Stages tab**, then the **summary metrics** of the slow stage. Compare the largest value with the median for duration, shuffle read and spill. A largest value many times the median means skew. High spill everywhere means partition size. Sort the task table by duration.
3. **SQL / DataFrame tab**: the physical plan with real row counts for each step. Find the `Exchange`, the join type and any `AQEShuffleRead` steps.
4. **Executors tab**: garbage collection time, failed tasks and lost executors.
5. **Environment tab**: the real Spark settings. This is where `spark.sql.adaptive.enabled = false` hides.

On serverless compute you use the **query profile** and run details, not the classic Spark UI (check the current docs for what each shows).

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

*Before, the stage took as long as its slowest task. After, there is no giant task, because the big side is never shuffled by store.*

### 1. Killer one: skew

There are two main ways to fix the task-87 problem in PySpark, and a third when neither works. A full interview version of this question, with follow-ups, is in [Tier 2 of the interview bank](#de-interview-tier2).

**Fix A: avoid the shuffle with a broadcast join.** If you can make the other side small, the skewed key never goes through a shuffle.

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

The `broadcast()` hint is clear to see, so a reviewer can check the decision. A data test in the job checks that the dimension table stays under an agreed size. Then the hint cannot start broadcasting gigabytes without anyone noticing as the table grows:

```python
dim_bytes = (spark.sql("DESCRIBE DETAIL omni.silver.dim_store").first()["sizeInBytes"])
assert dim_bytes < 200 * 1024 * 1024, f"dim_store is {dim_bytes} bytes; review the broadcast before it hurts"
```

The size of a Delta table on disk is smaller than its size in memory, because compressed Parquet grows several times in memory. So the limit is set well below what the workers could hold.

**Fix B: let AQE split the skewed partition.** When both sides are large, keep the sort-merge join and let AQE do the splitting. This needs AQE on (it is the default; the fix is deleting the line that turned it off) and sensible limits:

```python
# These are the documented defaults except where noted; setting them explicitly documents intent.
spark.conf.set("spark.sql.adaptive.enabled", "true")
spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")
spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionFactor", "5")
spark.conf.set("spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes", "256MB")
spark.conf.set("spark.sql.adaptive.advisoryPartitionSizeInBytes", "128MB")    # raised from 64 MB for this job
spark.conf.set("spark.sql.adaptive.coalescePartitions.initialPartitionNum", "4000")  # start fine-grained, let AQE merge
```

Check the plan after a run. The SQL tab should show `AQEShuffleRead` with more than zero **skewed partitions** split. If it shows none, then the partition was not over both limits, the step is not a join, or AQE is off.

**Fix C: salt the hot key.** Use this when the other side is too big to broadcast and AQE cannot help. Examples are a skewed window or total, or a key so hot that AQE's pieces are still too big.

You split the hot key on purpose. Add a **salt** column (a small extra number) to the big side, for hot keys only. Then copy the matching rows on the small side once for each salt value.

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

*Salting turns one hot key into N normal keys. Only hot keys are salted. So the other side grows by N rows for each hot key, not N times in total.*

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

Choosing `SALT_BUCKETS`: divide the hot key's shuffle size by the partition size you want. 243 GB at about 8 GB per task suggests 32. At 128 MB per task it would suggest about 2,000, and then copying the small side would make no sense.

Salting gives even task sizes, but the small side gets bigger and there are more tasks. You adjust the number; it is not just on or off.

**Edge cases and exceptions for salting:**

- **Both sides must use the same number of buckets.** If you change `SALT_BUCKETS` on one side only, some salted rows find no partner. With a left join they come back with empty store details and no error. Keep the number in one place.
- **The list of hot keys gets old.** A new giant store or a marketing campaign makes a new hot key. Read `hot_keys` from the weekly check, not from a fixed value in code.
- **Salting a total needs two steps.** Total by key and salt first, then by key only. One step with a salt column gives you N part answers for each key.

**Skewed windows and totals.** AQE does not split these. So change the key, or change how you calculate:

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

Most totals do not need any of this. `sum`, `count`, `min` and `max` are partly combined before the shuffle. So a hot key sends one part row for each input partition, not millions of rows.

Skew hurts totals only when they cannot be combined like this: `collect_list`, exact counts of different values, percentiles. Often the cheapest fix is `approx_count_distinct`, if the business accepts an answer that is close but not exact.

> **Mini-challenge:** after you broadcast `dim_store`, task 87 is gone from stage 14. Two days later a different stage, the one that writes `gold.fact_sales`, has one task running for 20 minutes. The write uses `.repartition("store_id")` "so each store's rows are together". What is happening, and what is the fix?
>
> <details><summary>Answer</summary>
>
> The skew moved. `repartition("store_id")` is a wide transformation that hashes by store. So the 38% of rows for ONL-001 land in one writing task again, and AQE's skew join handling does not apply.
>
> Remove the repartition. Let optimised writes choose file sizes. Let liquid clustering on `gold.fact_sales` (for example `CLUSTER BY (order_date, store_id)` or `CLUSTER BY AUTO`) keep a store's rows close together for queries. How data is laid out is the table's job, not the job of the code that writes.
>
> </details>

### 2. Killer two: spill

Spill means partitions are bigger than the working memory each task gets. The fix is simple maths.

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

The other half is memory per task. On a worker with 16 cores and a large heap, 16 tasks share the execution pool. If tasks still spill after you fix partition sizes:

- **Use memory-optimised workers** (more GB for each core) for jobs with heavy shuffles.
- **Remove columns before you shuffle.** Every column you carry through a shuffle uses memory and disk. The `select` before the join in Fix A cut the shuffle by more than half.
- **Filter before you shuffle.** The first job processed 5 TB of history again every day. The fixed job processes a three-day window of changed rows and merges them into gold ([Chapter 5](#de-delta-streaming) covers `MERGE` and Change Data Feed, the list of changed rows).

A little spill (megabytes per task) is fine. Gigabytes per task means you are paying for disk use that your own design caused.

### 3. Killer three: OOM

Find out **who** ran out of memory before you change anything.

| Where | Typical message | Usual causes | Fix |
|---|---|---|---|
| **Executor** | `ExecutorLostFailure`, `OutOfMemoryError: Java heap space`, container killed for using too much memory | A skewed partition; a giant row or list (`collect_list` per key); a hash join build side that is too big; Python processes using memory outside the heap | Fix the skew; avoid collecting lists per key; let sort-merge replace shuffle hash; raise memory overhead for jobs heavy in Python |
| **Driver** | Driver restarts, "the spark driver has stopped unexpectedly", `OutOfMemoryError` in the driver log | `collect()`, `toPandas()`, a large broadcast, planning over millions of files, huge results in `display()` | Write to tables, not to the driver; limit broadcasts; fix small files |

These are the bad driver patterns, and what to write instead:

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

> 🔗 **Deep dive:** a dying executor is often a container that hit its memory limit. The operating system enforces it the same way it does for Kubernetes. [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees) in the Kubernetes and AKS track explains exit code 137, and why heap settings alone do not stop it.

`spark.driver.maxResultSize` limits how much one action can return to the driver. It fails the job cleanly and the driver does not die. Keep it set, and do not raise it to "unlimited" (check the current docs for the default).

**Choosing executor size, an example.** Size for how the data is spread *after* you fix skew, not for the skew.

| Question | Daily orders job after the fix |
|---|---|
| Shuffle read for the biggest stage | About 630 GB, evenly spread |
| Target per task | 128 MB, so about 5,000 tasks |
| Cores in the cluster | 40 workers x 16 cores = 640 task slots, so about 8 waves of tasks |
| Memory per core | Memory-optimised workers; no spill at 128 MB per task |
| Driver | Small. It plans and schedules, and holds a 6 MB broadcast |

Worker counts and VM sizes above are illustrative. On serverless, you do not choose worker sizes. You fix how data is spread and let the platform grow.

### 4. Killer four: small files

**Finding it.** `DESCRIBE DETAIL` shows `numFiles` and `sizeInBytes`. A healthy table has files from a few hundred megabytes to a gigabyte. `omni.bronze.orders_raw` had about 2.1 million files of a few megabytes each.

The reason is that it was split by `store_id` and `order_date` and got many small writes. In the Spark UI, three signs show this. They are the "number of files read" and "metadata time" on the scan step. The third is a long wait before the first task starts.

Databricks' advice on partitioning is very direct:

- **do not partition tables under 1 TB**;
- use **liquid clustering** from 1 TB to 100 TB;
- try liquid clustering first even above 100 TB;
- if you do partition, keep at least 1 GB per partition.

`orders_raw`, at 5 TB with tiny partitions, broke both rules that applied to it.

**Fix the writing first, then fix the table.**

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

What each tool does, from the Databricks docs:

| Lever | When it acts | Target file size |
|---|---|---|
| **Optimised writes** | During the write: moves data so each writing task makes fewer, larger files | 128 MB with `true` |
| **Auto compaction** | Straight after a write, before it finishes: joins small files in the changed area | 128 MB with `true`; adjusted with `auto` |
| **OPTIMIZE** | When you (or predictive optimisation) run it: packs files together or groups the data again | Set automatically by table size (256 MB under 2.56 TB, rising to 1 GB at 10 TB), or `delta.targetFileSize` |
| **Predictive optimisation** | Automatically, for UC (Unity Catalog) managed tables, on serverless compute: runs `OPTIMIZE`, `VACUUM` (deletes old files) and `ANALYZE` (refreshes statistics), and picks keys for `CLUSTER BY AUTO` | As above |

Unity Catalog managed tables set file sizes automatically, and predictive optimisation is **on by default** for them. It does not run ZORDER and ignores Z-ordered files. Teach ZORDER as an old method, and move its columns to clustering keys.

> **Limit check:** compaction (joining files) treats the problem after it happens. Optimised writes and a sensible trigger prevent it. `OPTIMIZE` also rewrites data. So it costs compute and leaves old files that `VACUUM` later removes. Old versions can be read only until then ([Chapter 5](#de-delta-streaming) covers how long they are kept).

Sometimes you control the writer directly, for example a Structured Streaming job that adds data every few seconds. Use a sensible trigger interval (how often it runs) and let optimised writes and auto compaction do the rest.

Do not call `coalesce(1)` on every micro-batch (small group of new data). That turns a parallel write into a one-task write.

> 🔗 **Deep dive:** [Chapter 5](#de-delta-streaming) explains how the Delta transaction log records these files. It also explains why `VACUUM` deletes the ones that `OPTIMIZE` replaced, and how liquid clustering lays out data.

### 5. Reading from Azure SQL without one giant task

The daily job reads bronze Delta, not Azure SQL. But sometimes you must read a large table over JDBC (a one-time backfill, for example). Then split the read, or it is one task through one connection:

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

`numPartitions` is also the number of queries running at once on Suresh's database. Pick a split column whose values are spread evenly. Splitting by `store_id` would create the same skew inside the read.

### 6. The job definition: serverless by default

The fixed job is written as code in a **Declarative Automation Bundle** (formerly Databricks Asset Bundles). It starts when bronze orders change, not at a clock time. Shape only — check the current docs for field names.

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
        owner: nisha

targets:
  prod:
    mode: production
    workspace:
      host: https://adb-0000000000000000.0.azuredatabricks.net
```

A few jobs need their own Spark settings. Their task uses a job cluster instead, controlled by a cluster policy:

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

The cluster policy is where the platform's standard settings live. It fixes `spark.sql.adaptive.enabled` to `true`, forbids running jobs on all-purpose clusters, requires tags to charge costs to teams ([Chapter 8](#de-quality-governance)), and limits autoscaling.

### Production checklist

"The first line alone would have saved our Wednesday," says Rahul. So the list belongs to every code review now, not to one person's memory.

- [ ] AQE is on and a notebook cannot turn it off (cluster policy or serverless).
- [ ] You have read the plan of every big join. Use broadcast where one side is small after removing columns. Check the size for any `broadcast()` hint.
- [ ] You have measured how join and window keys are spread, and a hot key check runs every week.
- [ ] Windows are split by business keys with many values, never by a skewed column.
- [ ] The number of shuffle partitions is set from measured shuffle bytes (100 to 200 MB per task), with AQE coalescing.
- [ ] No `collect()` or unlimited `toPandas()` in production jobs; `spark.driver.maxResultSize` is left in place.
- [ ] Jobs process changed data, not all history, unless you mean to rebuild.
- [ ] No partitioning under 1 TB; liquid clustering (or `CLUSTER BY AUTO`) on new tables; ZORDER retired.
- [ ] Optimised writes and auto compaction are on for tables that get many appends; predictive optimisation is on for UC managed tables.
- [ ] Python UDFs are replaced by built-in functions, so stages stay in Photon and code generation.
- [ ] Spark 4 ANSI errors are handled with `try_*` functions only where null is the wanted answer; bad rows go to quarantine.
- [ ] Production jobs run on serverless or jobs compute, never all-purpose; retries are limited for failures that happen every time.
- [ ] Jobs are defined in bundles in Git, with tags for owner and cost centre.

## War stories

In none of these three stories was a machine broken. Try to guess the cause before you reach the **Lesson**.

> **War story:** *The guest who bought everything.* A shop company had a job that worked out how much each customer is worth over time. It joined orders to customers with a left join, so that no order was lost. One night it started failing with a single task that ran for an hour. The hot key was not a person. It was `NULL`. A change to checkout had stopped adding customer IDs to guest orders. Millions of rows with a null key all went to the same partition. Broadcasting did not help (the customer table was large), and salting nulls did not feel right. **Lesson:** a row with a null join key can never match. In an inner join you don't need those rows, so filter them out first. For a left join, handle them on a separate path and add them back with a union. Count nulls in join keys when you check for skew.

> **War story:** *The hint that grew up.* A team added `broadcast()` to a join with a 30 MB product table and got a big speed gain. Eighteen months later the product table held image embeddings (number lists that describe images) and was 4 GB in memory. Jobs started to die with driver OOM, and later with broadcast timeouts, in code nobody had changed. **Lesson:** a broadcast hint is a promise about how big a table will be in the future. Put a size check next to every hint, or let AQE decide during the run from real sizes.

> **War story:** *The faster cluster that cost more.* A team "fixed" a slow nightly job by moving it to workers with double the memory and Photon. It got 30% faster, and the bill for that job nearly doubled. The real problem was a skewed stage. One task ran for most of the job while every other core did nothing, now on more expensive machines. One day of checking found a 40-column table being shuffled to join on a key with one very common value. Removing columns and broadcasting the small side made the job five times faster on the old, smaller cluster. **Lesson:** read the stage summary numbers before you buy bigger machines. Skew is a problem of how data is spread, and money does not spread rows.

## Interview corner

Practise these questions to explain performance problems step by step.

**Q1. A Spark job joining 5 TB of orders: 99 tasks finish in two minutes and one runs for 45 minutes, then fails with OutOfMemoryError. What's the root cause and how do you fix it?**

It is data skew on the shuffle key. A shuffle sends every row with the same key to the same partition. One key (here a pretend "online" store with 38% of order lines) makes one partition many times bigger than the median.

I would confirm it in the Spark UI. The stage summary shows the largest shuffle read and duration far above the median, with huge spill and garbage collection time on that task. A `groupBy(key).count()` names the hot key.

- **Fix one:** avoid the shuffle. Broadcast the small side, after removing columns so it is under the limit, with a size check on the hint.
- **Fix two:** if both sides are big, make sure AQE is on, so it splits partitions over 5 times the median and 256 MB.
- **Or salt the hot key.** Add a repeatable salt to the hot key rows on the big side. Copy those keys' rows on the other side once per salt value. Then join on key plus salt.

I would also check that the job had not turned off AQE or fixed the number of shuffle partitions. I would not "fix" it with bigger workers.

**Q2. What's the difference between a job, a stage and a task, and what creates a stage boundary?**

An action creates a job. The job is split into stages at every shuffle. A shuffle happens for wide transformations: joins (unless broadcast), `groupBy`, `distinct`, `orderBy`, `repartition` and windows with a partition clause.

Inside a stage, narrow transformations (filter, select, withColumn) run as one chain. Whole-stage code generation often joins them into one function. Each stage runs one task per partition, each task on one core.

So for scan stages, the number of tasks comes from how the input files are split. For stages after a shuffle, it comes from shuffle partitions (changed by AQE). At a stage boundary, data goes to disk and network. So having fewer boundaries is the biggest way to gain speed.

**Q3. Explain Catalyst, Tungsten, Photon and AQE in one answer.**

- **Catalyst** is the optimiser. It checks the query against the catalog. It applies fixed rewrite rules, such as predicate pushdown and column pruning. Then it uses statistics to choose a physical plan, including the join methods.
- **Tungsten** is the part that makes that plan fast on the JVM. It has a compact binary row format and memory managed by Spark. It also has whole-stage code generation that joins steps into tight loops.
- **Photon** is Databricks' vectorised C++ engine. It runs the plan steps it supports instead of the JVM, and hands back things like UDFs. It is always on for serverless and SQL warehouses.
- **AQE** improves the plan while the job runs, at each shuffle boundary, using real partition sizes. It joins small partitions, splits skewed join partitions, and changes to a broadcast join when a side turns out small.

Catalyst plans with estimates. AQE corrects with real facts.

**Q4. A Delta table has two million small files. Why does it matter, and how do you fix it?**

Every file costs a list entry, a read of its details and an open. Millions of files make planning slow, keep the driver busy and turn reading into many small disk reads. The usual causes are many small appends, too many partitions on columns with many values, and too many writing tasks.

1. First stop making new ones: optimised writes and auto compaction on the table, a sensible streaming trigger, and no `repartition` by a key with many values before writing.
2. Then remove the partitioning (Databricks advises none under 1 TB) and change to liquid clustering, or `CLUSTER BY AUTO` on Unity Catalog managed tables.
3. Then run `OPTIMIZE` to join the files you already have, and let predictive optimisation keep running `OPTIMIZE` and `VACUUM`.

ZORDER is the old method, and predictive optimisation does not run it.

**Q5. All-purpose, jobs or serverless compute for a production pipeline?**

Not all-purpose. It is for work done by people, it is billed at a higher rate than jobs compute, and it mixes production with people's notebooks.

My default is serverless jobs compute. It starts fast, Photon is always on, there is no cluster to size, and the platform tunes retries. But Spark settings are limited and some work is not supported.

When a job needs settings, libraries or networking that serverless does not support, I use jobs compute with a cluster policy. The policy forces AQE and Photon, sets autoscaling limits and requires cost tags. In both cases, the job is defined in a bundle in Git.

## Check your understanding

**1. A stage has 200 tasks. 199 finish in a minute and one runs for 40. What do you check first, and where?**

<details><summary>Answer</summary>

Skew. In the Stages tab, compare the largest value of the slow stage with its median, for shuffle read and duration. Then run a `groupBy(key).count()` on the join or window key, and check for nulls. Then read the plan to see the join type.

</details>

**2. Why can't a bigger cluster rescue task 87?**

<details><summary>Answer</summary>

One partition is one task on one core. More workers give room for other tasks. They do not split the 243 GB of task 87 or give it much more memory. Bigger workers only make the same failure cost more.

</details>

**3. AQE is on. A 300 GB partition feeds a sort-merge join; the median is 2 GB. Is it treated as skewed?**

<details><summary>Answer</summary>

Yes. It is more than 5 times the median (10 GB) and more than 256 MB. So AQE splits it into several tasks and copies the matching rows from the other side to each.

</details>

**4. A notebook calls `toPandas()` on a 50 GB DataFrame. Which process dies, and what happens to the job?**

<details><summary>Answer</summary>

The driver, because every row is pulled to it. When the driver fails, the whole application ends, not only one task. So no other executor retries it. Write to a table instead, or total the data first so the result is small on purpose.

</details>

**5. `orders_raw` is 5 TB, partitioned by `store_id` and `order_date`, with appends every few minutes. Which two changes stop the small files?**

<details><summary>Answer</summary>

Turn on optimised writes and auto compaction on the table, so appends write fewer, larger files. And replace the partitioning with liquid clustering, because Databricks advises no partitioning under 1 TB and at least 1 GB per partition. Then run `OPTIMIZE` once to join the files already there.

</details>

**6. Under ANSI mode, `CAST('12A' AS INT)` fails a job. When is `try_cast` the right fix?**

<details><summary>Answer</summary>

When you have decided that `NULL` is the correct answer for that value, and you send the bad rows to a place where a person will see them. Using `try_cast` everywhere just to remove errors brings back the silent nulls that ANSI mode was there to catch.

</details>

## Key takeaways

1. **The driver plans, executors work.** Anything you `collect`, `toPandas` or broadcast goes through the driver's memory.
2. **Actions create jobs, shuffles create stages, partitions create tasks.** Read the Spark UI in that order: job, stage, summary numbers, plan.
3. **Skew comes from the shuffle keeping its promise.** Broadcast the small side and let AQE split skewed joins. Salt hot keys in a repeatable way. Change keys for windows and totals that cannot be combined in parts.
4. **Spill is simple maths.** Set shuffle partitions from measured bytes (100 to 200 MB per task) and let AQE join small ones. Remove columns and filter before you shuffle.
5. **Find who ran out of memory.** Executor OOM is usually skew. Driver OOM is usually something you pulled to the driver.
6. **Small files are first a writing problem.** Use optimised writes, auto compaction, liquid clustering and predictive optimisation. No partitioning under 1 TB. ZORDER is the old method.
7. **Spark 4 is stricter.** ANSI mode turns silent nulls into errors. Handle them on purpose with `try_*` functions and quarantine. Use VARIANT for semi-structured data.
8. **Production jobs do not run on all-purpose compute.** Use serverless jobs by default, and jobs compute with a policy when you need control. Fix the data before you buy bigger machines.

## Next steps

- [Chapter 5: Delta Lake, Unity Catalog and streaming pipelines](#de-delta-streaming)
- [Interview bank, Tier 2](#de-interview-tier2)
- [Data orchestration and platform cheat sheet](#de-cheatsheet)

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
- Microsoft Learn: [Private connectivity from serverless compute to resources in your VNet](https://learn.microsoft.com/azure/databricks/security/network/serverless-network-security/pl-to-internal-network)
