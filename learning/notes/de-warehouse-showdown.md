---
title: Chapter 6 · Snowflake, Databricks SQL and Fabric: warehouse architecture and tuning
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: Why a $60K/month compute bill came from six ordinary habits, how shared-disk, shared-nothing and Snowflake's multi-cluster shared-data architectures differ, how micro-partitions, pruning, clustering keys, zero-copy clones, Time Travel, Snowpipe and dynamic tables work, how to size and suspend Snowflake warehouses and Databricks SQL warehouses with Photon, when to use a Fabric Warehouse or a Lakehouse and how F SKU smoothing and throttling behave, and how to choose between Databricks, Snowflake and Fabric or run them together over Iceberg with one catalog and per-platform FinOps.
---

## In short

A cloud warehouse bill is not a hardware bill. It's a meter that runs whenever compute is switched on, multiplied by how much compute you switched on. The three cheapest words in data engineering are **"suspend when idle"**, and the most expensive query is the one that reads every file because it couldn't skip any.

All three platforms in this chapter separate **storage** (cheap, shared, in object storage) from **compute** (expensive, elastic, billed while running):

- **Snowflake** stores tables as immutable, columnar **micro-partitions** with min/max metadata, runs queries on **virtual warehouses** you size and suspend, and coordinates everything in a **cloud services** layer. Pruning, clustering keys, zero-copy clones, Time Travel, Snowpipe and dynamic tables all build on that design. (Snowflake details beyond its Iceberg, catalog, dynamic-table and Snowpipe Streaming milestones are hedged in this chapter: check the current Snowflake docs.)
- **Databricks SQL warehouses** run SQL over Delta tables in Unity Catalog with **Photon**, a vectorized C++ engine that is always on for SQL warehouses. Serverless warehouses start fast and stop when idle; pruning comes from Delta file statistics and liquid clustering.
- **Microsoft Fabric** runs a **Warehouse** (full T-SQL, multi-table transactions) and a **Lakehouse** (Spark first, read-only SQL endpoint) on the same SQL engine over Delta in OneLake, and bills a shared **F SKU capacity** (F2 to F8192) that **smooths** bursts over time and **throttles** when you've borrowed too much from the future.

None of them is "the cheapest". Each is cheap when used the way it was designed and ruinous when it isn't. And in 2026 you don't have to pick only one: **Iceberg** (via UniForm or managed Iceberg in Unity Catalog), Snowflake's **catalog-linked databases** and **Horizon** Iceberg REST catalog, and Fabric **mirroring** and **shortcuts** let several engines read one copy of the data.

> 🔗 **Deep dive:** how Delta tables, liquid clustering and UniForm work underneath is in [Chapter 5](#de-delta-streaming). The FinOps operating model (showback, chargeback, unit economics) is in [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars) in the Enterprise Architecture track; this chapter applies it to warehouse compute only.

## The 6:00 AM pipeline failure

### Month 5, Monday 07:45: the $60K email

It's 07:45 on the first Monday of month 5. The office is still half dark, the coffee machine is warming up, and your laptop pings before you've sat down.

Swati Mhatre, the FinOps analyst, sends one chart to Bharat Ketkar, Vrushali Dandekar and you. Monthly data platform compute has climbed from about $22K to **$60K** in four months (figures in this story are illustrative). The subject line is "Is this the plan?"

The chart is one line: flat for a quarter, then bending upwards like a ski jump. Under it Swati has written a single sentence: "Nothing failed, nothing was attacked, and I can't tell you who owns half of this." Bharat replies four minutes later: "09:30, my office. Bring the breakdown."

It isn't. OmniRetail ended up with three platforms by accident:

- **Azure Databricks**, the lakehouse the data engineering team built in months 2 to 4.
- **Snowflake on Azure**, inherited two years ago with a UK online retailer that OmniRetail bought. The UK finance team runs month-end close on it and loves it.
- **Microsoft Fabric**, bought on an F64 capacity so Shubhangi Nerurkar's BI team could publish Power BI reports to the whole company without per-user licences.

### 09:30: three platforms, three bills, one meeting

You spend the morning with Swati breaking the $60K down. Nothing in it is fraud, and nothing is an outage. It's six ordinary defaults and habits, each one reasonable on the day it was set.

```mermaid
pie title Month 5 compute, about $60K, illustrative
    "Snowflake X-Large warehouse, auto-suspend off" : 14
    "Databricks all-purpose clusters running scheduled jobs" : 17
    "Full scans on fact_sales, pruning fails" : 9
    "Fabric scaled F64 to F128 after throttling" : 8
    "Idle dev SQL warehouses, no auto-stop" : 5
    "Planned, useful work" : 7
```

*Only about $7K of the $60K, roughly one dollar in nine, was work anyone intended. The rest was compute left on, compute of the wrong kind, or compute reading data it didn't need.*

### What the review found

**The X-Large that never slept.** In month 3 a UK finance analyst resized the month-end warehouse to X-Large to get the close done overnight, and turned auto-suspend off because "the first query of the morning was slow". The close finished. The warehouse kept running, 24 hours a day, for two months, mostly idle. Nobody had a resource monitor on it.

**Interactive clusters doing batch work.** Thirty-one scheduled Databricks jobs ran on **all-purpose** clusters, because that's how the notebooks were developed and "Run as job" picked the existing cluster. All-purpose compute is meant for interactive work and is typically priced above jobs compute (check your rate card); several of those clusters also had auto-termination set to two hours, so they idled between runs.

**The query that couldn't skip.** The most expensive dashboard query in Databricks SQL filtered `gold.fact_sales` like this:

```sql
WHERE date_format(order_date, 'yyyy-MM') = '2026-10'
```

Wrapping the column in a function hides it from file statistics, so every one of the table's files was read for a one-month answer. The same report in Snowflake had a twin problem: a `TO_CHAR(order_date, 'YYYY-MM')` filter that defeated micro-partition pruning. Thirty refreshes a day, each one a full scan.

**Fabric throttling, "fixed" by scaling up.** On the last working day of month 4, Shubhangi's 7:00 AM dashboard failed with `CapacityLimitExceeded`. Overnight Warehouse loads, which Fabric counts as **background** work and smooths over 24 hours, had used up so much future capacity that new **interactive** requests were rejected. The quick fix was to scale F64 to F128. It worked, and nobody scaled it back.

**Idle development warehouses.** Five Databricks SQL warehouses for development had auto-stop set to the maximum, and two classic (non-serverless) warehouses sat warm all weekend.

### Why nobody did anything wrong

You say it before anyone starts defending themselves. The analyst wanted a fast close. The engineers used the cluster their notebooks were on. The report author wrote the filter that reads most naturally. Shubhangi fixed an outage at 07:05 on a month-end morning. Every one of these decisions was locally sensible, and **the platforms let each of them run up a bill silently for weeks**. No budget alert, no policy, no owner per compute resource.

```mermaid
timeline
    title Month 5, from bill to decision
    section Week 1
        Monday 07.45 : Swati sends the $60K chart
        Monday 09.30 : Bill broken into six causes
        Friday : Quick wins, auto-suspend, job compute, filters fixed
    section Week 2
        Policies : Resource monitors, cluster policies, warehouse auto-stop limits
        Fabric : Capacity back to F64, load windows moved, surge plan
    section Week 3
        Bake-off : Same 40 queries on Databricks SQL, Snowflake and Fabric
    section Week 4
        Decision : One lakehouse, Iceberg for Snowflake, Fabric for BI
```

*The first week cut the run rate by more than half without changing a single platform. The decision came after.*

#### The week-1 arithmetic

Here is how the quick wins add up, slice by slice, using the same illustrative figures as the pie chart (thousands of dollars a month):

| Slice | Month 5 | After week 1 | What changed |
|---|---|---|---|
| X-Large that never slept | 14 | 2 | Medium, 60-second auto-suspend, resource monitor |
| All-purpose clusters running jobs | 17 | 8 | Job clusters and serverless jobs compute; shared clusters had overlapped, so it halved rather than vanished |
| Full scans on `fact_sales` | 9 | 1 | Range filters on the raw column |
| Fabric F128 | 8 | 8 | Untouched until week 2: scaling back first needed the loads moved |
| Idle dev SQL warehouses | 5 | 1 | Auto-stop at 10 minutes, classic warehouses moved to serverless |
| Planned, useful work | 7 | 7 | Nothing, which is the point |
| **Total** | **60** | **27** | |

Note the last row: the useful work didn't change at all.

### The real question: one platform, two or three?

By Friday of week 1 the quick wins have brought the run rate down to about $27K (still illustrative). Then Bharat asks the harder question: "Do we need three warehouses?"

The Snowflake account manager suggests moving everything to Snowflake. The Databricks team suggests retiring Snowflake. Microsoft suggests Fabric for everything. Shubhangi wants T-SQL and Power BI to stay fast. The UK finance team doesn't want to rebuild a close process that works. Umesh Bendre, the DBA, just wants nobody to query his production Azure SQL database ever again.

Your job for the rest of month 5 is to understand how each platform really works, measure them on OmniRetail's own queries, and make a decision that holds up when the next bill arrives.

## Under the hood

### Three ways to build a warehouse: shared-disk, shared-nothing, shared-data

**In plain English:** every warehouse has to answer two questions: where does the data live, and which computers read it? Shared-disk, shared-nothing and shared-data are three answers. Each one decides what's easy, what's hard, and what you pay for while nobody's looking.

Think of a restaurant group and its kitchens.

- **Shared-disk** is one big pantry with many cooks. Every cook can reach every ingredient, but they all queue at the same pantry door, and someone has to stop two cooks grabbing the last tomato at once. Adding cooks makes the queue longer. Classic clustered databases work like this: many compute nodes, one shared storage system, lots of coordination.
- **Shared-nothing** gives each cook a private pantry with a slice of the ingredients. Cooks never queue, and adding cooks adds speed, as long as the work divides evenly. But adding a cook means **re-dividing every pantry**, and a dish that needs ingredients from two pantries means carrying them across the kitchen (a data shuffle). Classic MPP warehouses work like this, including Synapse dedicated SQL pools with their hash-distributed tables.
- **Shared-data** (Snowflake calls its version **multi-cluster shared data**) has one central warehouse of ingredients, cheap and enormous, and as many independent kitchens as you like, each with its own fridge for what it used recently. A new kitchen opens in seconds and doesn't touch anyone else's ingredients. A head office handles menus, orders and accounting for all of them.

Where the analogy breaks: real kitchens don't bill by the second. A shared-data kitchen that nobody closes keeps its gas on all night, and the analogy explains the plumbing, not the meter.

```mermaid
flowchart TB
    subgraph sd["Shared-disk"]
        SD1["Node 1"] --> SDS["One shared storage system<br/>locks and cache coherence"]
        SD2["Node 2"] --> SDS
        SD3["Node 3"] --> SDS
    end
    subgraph sn["Shared-nothing MPP"]
        SN1["Node 1 with slice A"]
        SN2["Node 2 with slice B"]
        SN3["Node 3 with slice C"]
        SN1 <--> SN2
        SN2 <--> SN3
    end
    subgraph sh["Multi-cluster shared data"]
        CS["Cloud services<br/>metadata, optimiser, security"]
        W1["Warehouse for ELT<br/>local SSD cache"]
        W2["Warehouse for BI<br/>local SSD cache"]
        OBJ["Object storage<br/>all table data"]
        CS --> W1
        CS --> W2
        W1 --> OBJ
        W2 --> OBJ
    end
```

*Shared-nothing couples data placement to compute; shared-data decouples them, so compute can appear, grow and vanish without moving data.*

The practical consequences:

| | Shared-disk | Shared-nothing MPP | Shared-data (Snowflake, and lakehouse SQL engines) |
|---|---|---|---|
| Scale compute | Add nodes, more contention | Add nodes, redistribute data | Start another cluster in seconds; no data moves |
| Isolate workloads | Hard | Hard; one cluster serves all | Easy: one warehouse per workload |
| Pay when idle | Yes | Yes, unless paused | No, if suspended |
| Main tuning lever | Locking, caching | Distribution keys, skew | Pruning, warehouse size, suspend policy |
| Main failure mode | Contention | Skewed distribution, shuffles | **Compute left running**, full scans |

That last row is month 5. The shared-data design removes the old failure modes and adds a new one: because compute is so easy to start, it's just as easy to forget.

#### Worked example: three nights of month-end, three ways

The UK close needs about four times its normal compute for three nights a month. Here's what that takes in each design (sizes and times illustrative):

| | Shared-disk | Shared-nothing MPP | Shared-data |
|---|---|---|---|
| Add compute | Add nodes to the cluster | Grow from 4 to 16 nodes | Resume a bigger warehouse for the close |
| What moves | Nothing, but every node now competes for the same storage and locks | Every hash-distributed table is redistributed, which can take hours, and again when you shrink | Nothing |
| Other users | Slower, because of contention | Disrupted during redistribution | Unaffected: they're on their own warehouses |
| After the close | Nodes sit idle unless removed | Usually left at 16, because shrinking is another redistribution | Suspends itself, if you let it |

Shared-data wins on every row except the one that bit OmniRetail: "suspends itself, if you let it".

> **Boundary check:** shared-data isolates **compute**, not **cost** or **cold reads**. Two warehouses reading the same table don't slow each other down, but both bill, and the first read of a cold micro-partition still comes from object storage, which is slower than local SSD. For one steady workload that runs flat out all day, elastic compute buys you little; elasticity pays when the load is spiky.

**Edge cases and exceptions:**

- **Writes still coordinate.** Two warehouses running DML against the same table serialise through the transaction manager, so they can queue or conflict. Give each table one loading pipeline.
- **Point lookups.** A warehouse is built to scan, not to fetch one customer row in 5 milliseconds a thousand times a second. That's a job for an OLTP database or a cache, not a bigger warehouse.

Databricks SQL warehouses and the Fabric Warehouse are also storage-compute separated: data sits in ADLS or OneLake as Delta, and compute clusters come and go. The rest of this section starts with Snowflake, because its design is the cleanest illustration and the comparison point most readers bring.

### Snowflake's three layers

> **Watch out!** This track's verified fact base for Snowflake covers its Azure availability, Iceberg tables, Open Catalog and Horizon, catalog-linked databases, Dynamic Tables milestones and Snowpipe Streaming. Everything else about Snowflake below (micro-partition sizes, Time Travel limits, warehouse sizes and scaling policies, edition requirements) follows Snowflake's public documentation as generally described, **not re-verified for this chapter. Check the current Snowflake docs** before quoting any of it.

**In plain English:** Snowflake splits the job into three parts that scale separately: somewhere to keep the data, computers that read it, and an always-on brain that knows where everything is and who may see it.

**The everyday analogy:** a large hotel. The basement store rooms are storage. The kitchens are warehouses: each can open, close and be any size. The front desk is cloud services: it knows every booking, checks every guest's key and tells each kitchen which store room to visit. The front desk never closes, even when every kitchen is dark. Where the analogy breaks: the front desk isn't quite free. Snowflake documents that cloud services usage is billed only where it exceeds a share of daily warehouse usage (documented as 10%; check the current docs), so thousands of tiny metadata queries can surface on the bill.

Snowflake describes its architecture as three layers:

1. **Database storage.** Tables are stored in Snowflake's internal columnar format in cloud object storage, on Azure for an Azure-hosted account. You don't see or manage the files. (Iceberg tables are the exception: their Parquet files and metadata can live in your own storage or, since 2026-06-01, in Snowflake storage.)
2. **Query processing: virtual warehouses.** A warehouse is a cluster of compute nodes that runs queries. Each has a size, its own local cache, and its own bill. Warehouses don't share compute with each other, so the ELT warehouse can't slow down the BI warehouse.
3. **Cloud services.** The always-on brain: authentication and access control, the metadata store, the query optimiser, transaction management, and infrastructure management. It knows the min/max values of every column in every micro-partition, which is what makes pruning possible without touching the data.

When a query arrives, cloud services parses it, checks permissions, uses metadata to work out which micro-partitions can possibly match, and hands that list to a warehouse. The warehouse reads only those partitions, using its local cache when it can.

Follow one real query through the layers. At 07:00 a UK finance analyst runs `SELECT SUM(net_amount_usd) FROM fact_sales WHERE order_date = '2026-11-30'` (counts illustrative):

1. **Cloud services** authenticates the analyst, confirms the role may read `fact_sales`, and checks the result cache. No match: the data changed overnight.
2. **Cloud services** reads the metadata: 72,000 micro-partitions in the table, 60 whose `order_date` range includes 30 November.
3. **The warehouse** (resumed automatically if it was suspended) reads those 60, some from its SSD cache, the rest from storage, and sums one column.
4. **Cloud services** stores the result, so an identical query on unchanged data returns without the warehouse.

> **Boundary check:** isolation is **between** warehouses, not inside one. Forty analysts sharing one warehouse still queue behind each other, and cloud services is Snowflake's to run: you can't size it, tune it or move it.

**Edge cases and exceptions:**

- **Metadata-only answers.** Snowflake documents that some queries, such as `COUNT(*)` or `MIN` and `MAX` on a column, can be answered from metadata without a warehouse. Don't mistake that speed for warehouse speed in a benchmark.

### Micro-partitions and pruning

**In plain English:** Snowflake chops every table into thousands of small, sealed blocks and writes the lowest and highest value of every column on the outside of each block. A query that can read the labels can skip most blocks without opening them.

Snowflake splits every table into **micro-partitions**: contiguous, immutable, columnar units, each holding a modest amount of data (Snowflake documents a range of roughly 50 to 500 MB uncompressed; check the current docs). You never define them. Snowflake creates them in the order data arrives. For each one, the metadata layer records per-column statistics, including the minimum and maximum values.

Think of a filing cabinet where every drawer has a label: "Orders dated 3 Oct to 5 Oct, store IDs 12 to 340". To find orders from 4 October, you open only the drawers whose labels include that date. That's **pruning**. The query profile shows it as "partitions scanned" out of "partitions total".

Where the analogy breaks: a real drawer label is a summary somebody chose. Snowflake's labels are exact minimums and maximums, so one stray row (a back-dated January refund loaded in October) stretches the label of the whole drawer.

```mermaid
flowchart LR
    Q["WHERE order_date = 2026-10-04"] --> CS["Cloud services<br/>reads partition metadata"]
    CS --> P1["MP 1<br/>dates 01 to 03 Oct<br/>skipped"]
    CS --> P2["MP 2<br/>dates 03 to 05 Oct<br/>scanned"]
    CS --> P3["MP 3<br/>dates 04 to 06 Oct<br/>scanned"]
    CS --> P4["MP 4<br/>dates 07 to 09 Oct<br/>skipped"]
    CS --> P5["MP 5<br/>dates 01 Jan to 31 Oct<br/>scanned, badly clustered"]
```

*Pruning only works when a partition's min/max range is narrow. MP 5 holds a wide range, so it can't be skipped for any date.*

This is the same idea as Delta's file-level statistics and data skipping from [Chapter 5](#de-delta-streaming), and the columnar layout is the same reason a columnstore index beats a rowstore for analytics ([Columnstore indexes for analytics](#db-indexing/h-columnstore-indexes-for-analytics) in the Databases track). It fails for the same reasons:

- **A function wraps the filtered column.** `TO_CHAR(order_date, 'YYYY-MM') = '2026-10'` can't be checked against min/max of `order_date`, so nothing is skipped. Write `order_date >= '2026-10-01' AND order_date < '2026-11-01'` instead. It's the warehouse version of a non-SARGable predicate, described in [Non-SARGable predicates](#db-execution-plans/h-non-sargable-predicates) in the Databases track.
- **The data isn't ordered by the filter column.** If `fact_sales` was loaded in random order (say, re-loaded from a hash-partitioned extract), every micro-partition contains every date, every min/max range is wide, and nothing prunes.
- **The filter is on a column that doesn't correlate with load order**, such as `customer_id` on a table loaded by date.
- **Joins without selective filters** on the big table. Snowflake can apply some runtime filtering from the small side of a join, but don't rely on it for a fact table filtered only through a dimension.

In month 5, fixing the `TO_CHAR` filter cut that report's scan from every partition to about 1 in 36. No new hardware, one line of SQL.

#### Worked example: the 1-in-36 scan

`fact_sales` holds 36 months of orders, loaded day by day, so each month lives in its own run of micro-partitions. Say the table has 72,000 partitions, about 2,000 per month (illustrative).

| | Filter | Partitions scanned | Per day, at 30 refreshes |
|---|---|---|---|
| Before | `TO_CHAR(order_date, 'YYYY-MM') = '2026-10'` | 72,000 of 72,000 | 2,160,000 |
| After | `order_date >= '2026-10-01' AND order_date < '2026-11-01'` | about 2,000 of 72,000 | about 60,000 |

The query was scan-bound, so its credits fell roughly in line with the scan: about one thirty-sixth. Same warehouse, same data, same answer.

> **Boundary check:** pruning only **skips**; it never **re-orders**. If the data was loaded in the wrong order, no filter, however clever, narrows the labels: that takes clustering or a reload. And pruning speeds up scans, not a join that explodes or an aggregation that spills.

**Edge cases and exceptions:**

- **Late-arriving rows.** Back-dated returns loaded every day land in today's partitions and widen their date ranges. A handful is harmless; a daily batch quietly erodes pruning for the recent months. Load corrections separately, or let clustering tidy them.
- **Leading wildcards.** `LIKE 'UK-%'` can use min and max; `LIKE '%-UK'` can't.
- **Type mismatches.** Comparing a timestamp column with a date, or a number with a string, can force a conversion on the column side. Compare like with like, and check the profile.
- **`OR` across columns.** `order_date = X OR store_id = Y` prunes far less than either half alone. Split into a `UNION ALL` if both halves are selective.

> **Mini-challenge:** after the fix, the October report scans about 2,000 partitions in the first week of November. By the end of November it scans about 3,800, and nobody has touched the SQL or the warehouse. What changed?
>
> <details><summary>Answer</summary>
>
> November's daily loads carried back-dated October returns. Every November partition that holds one now has a minimum `order_date` in October, so its label overlaps the October filter and it can't be skipped. The data, not the query, eroded pruning. Fixes: load returns into their own table (or their own load run), or set a clustering key on `order_date` so automatic clustering narrows the ranges again, and keep watching `partitions_scanned` in query history.
>
> </details>

### Clustering keys and automatic clustering

**In plain English:** a clustering key tells Snowflake "keep rows with similar values of these columns together", so the labels on each block stay narrow for the filters people actually use.

**The everyday analogy:** a library where returned books go on the nearest free shelf. For a month it's fine; after a year, every shelf holds every subject. A clustering key hires a librarian to keep re-shelving by subject in the background. Finding books gets fast again, and the librarian draws a wage every day the returns keep coming. Where the analogy breaks: the librarian only re-shelves what's out of place, so a table that rarely changes costs almost nothing to keep tidy once it's clustered.

Natural load order gives good pruning on the date you load by. For other columns you can define a **clustering key**: `ALTER TABLE fact_sales CLUSTER BY (order_date, store_id)`. Snowflake's **automatic clustering** service then re-organises micro-partitions in the background so that rows with similar key values sit together, narrowing min/max ranges for those columns.

Three things to know:

- **It costs compute.** Automatic clustering runs on Snowflake-managed compute and is billed separately. On a table that changes constantly it can re-cluster constantly. Measure before and after.
- **It suits large tables only.** Snowflake's guidance is that clustering keys matter for multi-terabyte tables where queries filter on columns that don't follow load order. Small tables prune well enough already.
- **Measure clustering quality** with `SYSTEM$CLUSTERING_INFORMATION`, which reports the average **clustering depth**: how many micro-partitions overlap for a given value. Lower is better.

**Worked example.** Store managers run "my store, last month" reports against `fact_sales`. Loaded by date, every partition holds all 340 stores, so a one-store, one-month query prunes by date but not by store: about 2,000 partitions for a month. With `CLUSTER BY (order_date, store_id)`, partitions inside each month narrow to bands of stores, and the same query reads a small fraction of them. The steps, with illustrative numbers:

1. Before: `SYSTEM$CLUSTERING_INFORMATION` on `(order_date, store_id)` reports an average depth around 180; the store report scans about 2,000 partitions.
2. Turn on the key and let automatic clustering run for a few days.
3. After: depth around 6; the report scans a couple of hundred.
4. Compare the query credits saved with the clustering credits spent (Snowflake reports them in an account usage view for automatic clustering; check the docs). Keep the key only if the first number is bigger.

> **Boundary check:** clustering pays only when three things are true at once: the table is large, queries filter on the key, and the table doesn't churn so fast that re-clustering never finishes. Miss any one and you're paying a librarian to tidy shelves nobody visits.

**Edge cases and exceptions:**

- **Very high cardinality.** Clustering on `order_ts` to the millisecond, or on `order_id`, is expensive to maintain for little gain. Cluster on an expression such as `TO_DATE(order_ts)` instead; filters on `order_ts` still prune, because its ranges narrow too.
- **Key order.** Snowflake's guidance is to order multi-column keys from lower to higher cardinality (check the current docs): date before store, not the other way round.
- **Big backfills.** Reloading three years of history can trigger a large burst of re-clustering. Snowflake lets you suspend and resume reclustering per table; do the backfill in key order and resume afterwards.

Compare with Databricks: **liquid clustering** with `CLUSTER BY AUTO` does the same job on Delta and Iceberg tables, picks the keys from the query history, and is maintained by predictive optimization. The principle is identical: keep similar rows together so file or partition statistics are narrow. Neither is free; both pay for themselves only when queries filter on the keys.

### Zero-copy clone

**In plain English:** a clone is a new name for the same data. It costs nothing until someone changes something, and then only the changed blocks are stored twice.

**The everyday analogy:** instead of photocopying a 600-page recipe book for a second cook, you hand them the same book and a pad of sticky notes. Their changes go on their notes; the first cook never sees them. Where the analogy breaks: if the first cook throws the book away, the pages the second cook still uses aren't destroyed. They stay, and keep costing storage, for as long as any clone needs them.

`CREATE TABLE fact_sales_test CLONE fact_sales` (or `CREATE DATABASE omni_dev CLONE omni_prod`) creates a new object that **points at the same micro-partitions** as the original. No data is copied, so it completes quickly whatever the size, and it adds no storage until one side changes. When either side updates rows, new micro-partitions are written for that side only.

This is Snowflake's best feature for engineering workflows. The UK team clones production every morning into a test database, runs the month-end close against real data, and drops the clone. Combined with Time Travel, you can clone a table **as it was** an hour ago: `CLONE fact_sales AT (OFFSET => -3600)`.

The Delta equivalents are `SHALLOW CLONE` (metadata only, but VACUUM on the source can break it) and `DEEP CLONE` (copies data). Snowflake's clone is safer than a shallow clone because Snowflake, not you, decides when shared micro-partitions can be deleted.

**Worked example.** At 06:00 the UK team clones a 2 TB production database (illustrative): extra storage, zero. The test close rewrites November's general-ledger rows, about 40 GB of micro-partitions: extra storage, 40 GB. At 18:00 they drop the clone, and those 40 GB then sit out the clone's Time Travel retention, which is why the test database is created with a short retention.

> **Boundary check:** a clone copies data and structure, not a clean bill of health. Privileges, pipes, stages and streams each have their own clone rules (see Snowflake's cloning considerations page in Sources), and a clone of production carries production's personal data into a test environment. Check that masking and row access policies come with it before anyone with test access queries it.

**Edge cases and exceptions:**

- **Long-lived clones drift.** After a month of updates on both sides, the "free" clone holds much of the table twice. Recreate test clones daily rather than keeping one for a quarter.
- **Clone at a past time** works only inside the Time Travel retention period. Ask for a point older than that and the statement fails.

### Time Travel and Fail-safe

**In plain English:** Time Travel lets you see, copy or restore a table as it was a short while ago. Fail-safe is a further, last-resort window that only Snowflake can use.

**The everyday analogy:** your recycle bin and the council depot. For a few days you can pull anything back out of your own bin (Time Travel). After that it goes to a sealed depot for a week, where only council staff can dig it out, on request, with no promises (Fail-safe). Then it's gone.

Snowflake keeps old micro-partitions for a **retention period** after they're replaced or deleted, controlled by `DATA_RETENTION_TIME_IN_DAYS` at account, database, schema or table level. Within it you can:

- query a past state: `SELECT … FROM fact_sales AT (TIMESTAMP => '…')` or `BEFORE (STATEMENT => '<query id>')`;
- clone a past state;
- `UNDROP` a dropped table, schema or database.

Snowflake documents a default of 1 day and a maximum of 90 days on higher editions, followed by a **Fail-safe** period (documented as 7 days for permanent tables) during which only Snowflake support can recover data. Transient and temporary tables have shorter or no retention and no Fail-safe. Check the current docs for your edition.

The trade-off is the same as Delta's two clocks: longer retention keeps every replaced micro-partition, so a table that is heavily updated pays for its history in storage. And the lesson of Chapter 5's audit applies here too: **Time Travel is an undo button**. For an auditable quarter-close copy, clone the table at period end and keep the clone.

**Worked example: the Tuesday drop.** At 16:10 a UK finance analyst runs a clean-up script against the wrong database and drops `CORE.JOURNAL_ADJUSTMENTS`. Production has a 7-day retention (illustrative). At 16:25 `UNDROP TABLE` brings it back with every row and its history. Two details decide whether that works: it must be inside retention, and nobody may have created a new, empty table with the same name in the meantime (Snowflake documents that `UNDROP` fails on a name clash; rename the new one first).

> **Boundary check:** Time Travel lives in the same account, under the same administrators, and it ends. It's an undo button for honest mistakes, not a backup against a region-wide incident or a compromised admin account. Replication to another account and period-end clones do those jobs.

**Edge cases and exceptions:**

- **Lowering retention** on a table takes history older than the new period out of Time Travel at once. You can't get it back yourself. Change retention deliberately, never as a storage quick win on a busy day.
- **Transient and temporary tables** have little or no retention and no Fail-safe. Good for staging; never for the general ledger.

> **Mini-challenge:** pick Time Travel, a clone or Fail-safe for each. (a) An analyst deleted November's rows 20 minutes ago. (b) An auditor will ask, 18 months from now, for the ledger as it stood at 31 December. (c) A table with 1-day retention was dropped 10 days ago.
>
> <details><summary>Answer</summary>
>
> (a) Time Travel: insert the rows back from `BEFORE (STATEMENT => …)`, or clone the table as it was. (b) A clone taken at period end and kept, because 18 months is beyond any retention. (c) Nothing you can do yourself, and probably nothing at all: Time Travel ended after day 1, and a 7-day Fail-safe after that ended around day 8. Day 10 is past both. That's why retention is set per table, on purpose.
>
> </details>

### Snowpipe: continuous loading from Azure Blob through Event Grid

**In plain English:** Snowpipe is a loader that wakes up when a file arrives, loads it and goes back to sleep, so you don't keep a warehouse running just to watch a folder.

**The everyday analogy:** a post room with a doorbell. Instead of a clerk checking the post box every hour, the box rings when a letter lands; a temp arrives, files it and leaves. You pay for the temp's time, not for a clerk who sits waiting. Where the analogy breaks: the temp keeps a list of letters already filed, so a letter re-sent under the same name is ignored even if its contents changed.

Batch `COPY INTO` needs a running warehouse and a schedule. **Snowpipe** loads files as they land, on Snowflake-managed serverless compute, billed separately from your warehouses. On Azure it's driven by storage events:

```mermaid
sequenceDiagram
    participant ADF as Azure Data Factory export
    participant Blob as Storage Account container
    participant EG as Event Grid system topic
    participant SQ as Storage queue
    participant NI as Snowflake notification integration
    participant Pipe as Snowpipe, AUTO_INGEST
    participant T as RAW.ORDERS table
    ADF->>Blob: write orders_2026-11-30_0007.parquet
    Blob->>EG: BlobCreated event
    EG->>SQ: enqueue event message
    NI->>SQ: poll the queue
    NI->>Pipe: new file path
    Pipe->>Blob: read the file through the storage integration
    Pipe->>T: COPY INTO, serverless compute
    Note over Pipe,T: Load metadata remembers loaded files, so a duplicate event does not load the file twice
```

*Event-driven, no warehouse running, no schedule. The storage queue decouples Azure from Snowflake.*

The pieces, at the shape level (check the current docs for exact parameters):

- An **Event Grid** subscription on the storage account sends `BlobCreated` events for the export container to an **Azure Storage queue**.
- A Snowflake **notification integration** of type queue points at that queue. Consenting to it creates a Snowflake service principal in your Entra tenant, which you grant **Storage Queue Data Contributor** on the queue. No keys, the same principle as [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings).
- A Snowflake **storage integration** does the same for reading the files (**Storage Blob Data Reader** on the container), and an external **stage** points at the container through it.
- A **pipe** with `AUTO_INGEST = TRUE` wraps a `COPY INTO` statement.

Snowpipe keeps load metadata so the same file isn't loaded twice, but it doesn't guarantee load order across files. For row-level streaming, **Snowpipe Streaming** writes rows through an SDK or REST API without files. Its high-performance architecture went GA on Azure on 2025-11-05, with Snowflake documenting up to 10 GB/s per table and ingest-to-query typically under 10 seconds; it needs the new SDKs or REST API and a PIPE object.

**Worked example.** The first UK export wrote one 2 MB Parquet file per store every 15 minutes: about 120 files per run, 11,520 a day. Batching each run into one file of about 240 MB gives 96 files a day for the same bytes, 120 times fewer events, notifications and file opens, with the same 15-minute freshness (figures illustrative). Snowflake recommends files in roughly the 100 to 250 MB compressed range; check the current docs, and check how Snowpipe currently bills, because many small files have historically cost more per byte.

> **Boundary check:** Snowpipe is near-real-time, not real-time, and it has no ordering across files. If rows must be queryable within seconds, or in strict order, use Snowpipe Streaming, or put a sequence column in the data and order in silver.

**Edge cases and exceptions:**

- **Files that landed before the pipe existed**, or while the Event Grid subscription was broken, never raised an event the pipe saw. `ALTER PIPE … REFRESH` can queue recently staged files (Snowflake documents a 7-day limit; check the docs).
- **Overwriting a file with the same name** is skipped as "already loaded". Write unique names with a timestamp or sequence number.
- **Load metadata expires** (documented as 14 days for Snowpipe; check the docs), so a file re-sent after that can load twice. Dedupe rows in silver anyway: the same row can arrive in two different files.

### Dynamic tables

**In plain English:** you write the `SELECT` and say how stale the answer may be. Snowflake decides when and how to refresh it.

**The everyday analogy:** a bakery's promise that bread on the shelf is never more than an hour old. The baker decides when to bake. If the recipe allows topping up, they bake a few loaves at a time (incremental); if not, they bake the whole shelf again (full refresh). Promise "never more than a minute old" and the oven never cools.

A **dynamic table** is a table defined by a query plus a **target lag**: "keep `daily_store_sales` no more than 15 minutes behind its sources". Snowflake works out the dependency graph between dynamic tables, schedules refreshes on the warehouse you name, and refreshes incrementally when the query allows, or fully when it doesn't.

Dynamic tables went GA on 2024-04-29. In 2026 Snowflake added GA features including **adaptive refresh mode** (2026-07-30) and **custom incremental** dynamic tables (2026-07-27).

They fill the same role as Databricks **materialized views and streaming tables** in Lakeflow pipelines and Fabric **materialized lake views**: declare the result and its freshness, let the engine manage refresh. The cost trap is identical too: a query that can't refresh incrementally recomputes in full at every lag interval. A 1-minute target lag on a full-refresh dynamic table over a large fact table is a warehouse that never suspends.

**Worked example.** `FINANCE.DAILY_STORE_SALES` (blueprint 5) has a 30-minute target lag on `WH_TRANSFORM` with a 60-second auto-suspend. That's at least 48 refreshes a day. Each incremental refresh might take 5 seconds, but each resume bills at least a minute, plus the idle minute before suspending: roughly 2 minutes of warehouse per refresh, about 96 minutes a day for 4 minutes of work (illustrative). At a 1-minute lag the gaps are shorter than the auto-suspend, and the warehouse runs all day.

> **Boundary check:** target lag is a goal, not a guarantee. If a refresh takes longer than the lag, or queues behind other work on the warehouse, the table falls behind and Snowflake reports it rather than stopping. Dynamic tables in one chain refresh consistently; two unrelated ones with different lags can disagree for a while.

**Edge cases and exceptions:**

- **Silent full refresh.** With `REFRESH_MODE = AUTO`, a query that can't refresh incrementally quietly refreshes in full. Set `INCREMENTAL` explicitly on big tables so the problem shows up when you create the table, not on the bill.
- **Intermediate tables** can use a target lag of `DOWNSTREAM`, refreshing only when a table that depends on them needs it.
- **Share the warehouse.** Running several dynamic tables on one transform warehouse lets their refreshes share each resume minute.

### Warehouse sizing, auto-suspend and multi-cluster policies

**In plain English:** three dials decide what a warehouse costs: how big it is, how many copies of it may run at once, and how quickly it switches off when idle.

**The everyday analogy:** size is the bus; multi-cluster is the number of buses; auto-suspend is parking the bus when the route is empty. A double-decker moves one big school party in one trip, but forty passengers at forty stops need more buses, not a bigger one. Where the analogy breaks: a parked warehouse also forgets its cache, so the first passenger after parking waits for a cold engine.

A Snowflake **virtual warehouse** has a T-shirt size. Snowflake documents that each step up (X-Small, Small, Medium, Large, X-Large and beyond) roughly doubles the compute and the credits consumed per hour, and that billing is per second after a one-minute minimum each time a warehouse starts. Check the current docs for the exact size list and billing rules.

Three controls decide most of the bill:

- **Size** (scale **up**) helps a single large or complex query: bigger joins, less spilling. The query profile shows spilling to local or remote storage when a warehouse is too small. Doubling the size of a warehouse that isn't spilling and isn't queuing mostly doubles the bill.
- **Multi-cluster** (scale **out**) helps concurrency: many users at 9:00 AM. A multi-cluster warehouse has a minimum and maximum cluster count and adds clusters when queries start to queue. Snowflake documents two **scaling policies**: **Standard**, which starts clusters quickly to avoid queuing, and **Economy**, which waits until there's enough work to keep a new cluster busy. Multi-cluster warehouses need a higher Snowflake edition; check yours.
- **Auto-suspend and auto-resume.** A warehouse suspends after a set idle time and resumes on the next query. Suspension drops the local cache, so the next query is colder. For BI warehouses a short suspend (around a minute) is usually right; for ELT warehouses suspend right after the batch.

```mermaid
stateDiagram-v2
    [*] --> Suspended
    Suspended --> Resuming: query arrives, auto-resume
    Resuming --> Running: cluster provisioned
    Running --> Running: queries within capacity
    Running --> ScalingOut: queries queue, below max clusters
    ScalingOut --> Running: extra cluster added
    Running --> ScalingIn: load drops, policy allows
    ScalingIn --> Running: extra cluster removed
    Running --> Suspended: idle longer than AUTO_SUSPEND
    Running --> Suspended: resource monitor quota reached
```

*Billing runs in every state except Suspended. Month 5's X-Large lived in Running for two months because the arrow back to Suspended had been removed.*

**Resource monitors** put a credit quota on a warehouse or the account, with actions at thresholds: notify at 80 %, suspend at 100 %. They're the Snowflake guardrail that was missing in month 5.

**Worked example: what "auto-suspend off" cost.** If X-Small is 1 credit an hour and each size doubles (as documented; check the docs), X-Large is 16 credits an hour. The close itself needed about 4 hours on 5 nights a month: 16 × 4 × 5 = 320 credits. Running all month: 16 × 24 × 30 = 11,520 credits. About 97% of the credits bought an idle warehouse (task hours illustrative).

> **Boundary check:** a bigger size helps only while the work splits evenly across more nodes. A skewed join or one huge partition stops benefiting long before X-Large. Extra clusters help only **queued** queries: one slow query isn't faster because a second cluster exists.

**Edge cases and exceptions:**

- **Resizing mid-incident.** Snowflake documents that queries already running finish at the old size; only new and queued queries use the new size. Resizing doesn't rescue the slow query in flight.
- **The one-minute minimum.** A warehouse resumed 500 times a day for one-second queries bills at least 500 minutes. Batch the work or let the result cache answer.
- **Min clusters equal to max** runs every cluster all the time. That's right for a fixed, known peak and wasteful otherwise.

> **Mini-challenge:** At 09:00 the BI warehouse shows 40 queries queued and each query, once it starts, runs in 3 seconds with no spilling. At 02:00 the ELT warehouse runs one 90-minute transformation that spills heavily to remote storage. What change do you make to each warehouse?
>
> <details><summary>Answer</summary>
>
> The BI warehouse has a **concurrency** problem, not a size problem: queries are fast once they run. Scale **out** (raise the maximum cluster count, keep the size) so extra clusters absorb the 09:00 peak and disappear afterwards. The ELT warehouse has a **size** problem: one big query spilling means it doesn't have enough memory. Scale **up** for that job only, and suspend straight after it. Doubling the BI warehouse's size, or adding clusters to the ELT warehouse, would mostly double the bill.
>
> </details>


> **Aha!** "Scale up for complexity, scale out for concurrency, suspend for everything else" works on all three platforms. In Databricks SQL it's warehouse size, min and max clusters, and auto-stop. In Fabric it's the capacity size, and the equivalent of "suspend" is pausing the capacity or keeping background work off the interactive peak.

### Databricks SQL warehouses and Photon

**In plain English:** a SQL warehouse is a SQL endpoint that switches itself off, and Photon is the engine inside it that works on columns in batches instead of row by row.

**The everyday analogy:** Photon is a better engine in the same delivery van. On the motorway (big scans and joins) it's much quicker. On a trip round the corner (a one-second query) the engine hardly matters. And if the route makes the van stop at every house in the street (no pruning), a better engine only lets you stop at every house a bit faster.

A **Databricks SQL warehouse** is a compute resource dedicated to SQL: BI tools, dashboards, dbt models and ad-hoc queries over Unity Catalog tables. It plays the same role as a Snowflake virtual warehouse, with the data in your own ADLS account as Delta (or Iceberg) rather than in a vendor-managed format.

The controls map almost one to one:

| Concern | Snowflake warehouse | Databricks SQL warehouse |
|---|---|---|
| Size of one cluster | T-shirt size | T-shirt size, up to 5X-Large (512 workers, Public Preview since 2026-04-28) |
| Concurrency | Multi-cluster, min and max, scaling policy | Min and max clusters, scaled on queuing |
| Idle cost | Auto-suspend | Auto-stop |
| Runaway queries | Statement timeout, resource monitors | Warehouse-level statement timeouts (GA 2026-11-20), budget policies |
| Pruning | Micro-partition metadata, clustering keys | Delta file statistics, liquid clustering, `CLUSTER BY AUTO` |
| Engine | Snowflake's engine | **Photon**, always on |

Databricks offers serverless, pro and classic warehouse types. **Serverless** warehouses run in Databricks' account, start quickly and are the default recommendation; pro and classic run in your subscription and take longer to start, which is why teams leave them warm, which is how month 5's development warehouses stayed on all weekend. (Check the current docs for type availability in your region.) Since 2026-01-30, **serverless workspaces** are GA, preconfigured with serverless compute and default storage.

**Photon** is Databricks' native, vectorized engine written in C++. Catalyst, Spark's optimiser, still plans the query; Photon executes the operators it supports, processing columns in batches that suit modern CPUs, and hands anything it can't run back to the regular Spark engine. Facts to know:

- Photon is **always on** for SQL warehouses, serverless compute and serverless pipelines. On classic compute it's on by default in the UI, but through the API you must set `runtime_engine = PHOTON` yourself, which is how scripted job clusters quietly run without it.
- It doesn't accelerate **UDFs**, **RDD** or **Dataset** APIs, or **stateful streaming**.
- It brings no gain for queries that run in under about **2 seconds**; the win is on large scans, joins and aggregations.
- **Predictive I/O** and **dynamic file pruning** in MERGE, UPDATE and DELETE require Photon.

Photon doesn't fix the `date_format(order_date, 'yyyy-MM')` filter. A faster engine reading every file is still reading every file. Pruning first, engine second.

In numbers: each of the 30 daily refreshes read all 18 TB of `fact_sales`, about 540 TB a day. After the range filter each read about 0.5 TB. Photon made those 0.5 TB faster; it could never have made 18 TB cheap. (How Photon fits into Spark's execution is covered in [Chapter 4's Photon section](#de-spark-internals/h-photon).)

> **Boundary check:** Photon speeds up execution, not I/O you didn't need, and not code it can't run. A pipeline with a Python UDF in its hot path falls back to the Spark engine for that step and keeps most of its old speed. On classic compute, Photon is typically billed at a different DBU rate; check your rate card before switching it on everywhere.

**Edge cases and exceptions:**

- **Queuing, not slowness.** If query history shows long queue times, raise max clusters; don't size up.
- **Runaway queries.** A warehouse-level statement timeout (GA 2026-11-20) stops an accidental cross join at, say, 30 minutes (illustrative) instead of at the bill.
- **Partial Photon.** The query profile shows which operators ran in Photon. A non-Photon node in the middle of a hot query is where to look.

How a dashboard query actually runs on a serverless SQL warehouse, step by step:

```mermaid
sequenceDiagram
    participant PBI as Power BI report
    participant WH as Serverless SQL warehouse
    participant UC as Unity Catalog
    participant LOG as Delta log for fact_sales
    participant ADLS as Azure Data Lake Storage
    PBI->>WH: SQL with a filter on order_date and store_id
    WH->>UC: may this user read omni.gold.fact_sales
    UC-->>WH: yes, with row filter and masks, plus a short-lived storage credential
    WH->>LOG: read the snapshot, file list and per-file statistics
    WH->>WH: prune files whose min and max miss the filter
    WH->>ADLS: read only the remaining files, using the local disk cache first
    WH->>WH: Photon scans, joins and aggregates in columnar batches
    WH-->>PBI: result, also kept in the result cache
    Note over WH,ADLS: A filter wrapped in a function skips the prune step, and every file is read
```

*Governance, pruning and execution are three separate steps. Month 5's expensive dashboard failed at the second one.*

### Caches: why the second query is cheaper

**In plain English:** a cache is a copy kept close so you don't fetch or compute it again. Warehouses keep two kinds: answers they've already given, and data they've recently read.

**The everyday analogy:** a restaurant kitchen. If table 7 orders exactly what table 3 had and nothing in the pantry has changed, the kitchen sends the same plate again without cooking (result cache). Chopped onions within reach are the local data cache; close for the night and they go in the bin. Where the analogy breaks: Snowflake's "same plate" is kept at head office, not in the kitchen, so it survives the kitchen closing.

All three platforms cache at more than one level, and caching changes what "idle" costs you.

- **Result caches.** Snowflake and Databricks SQL can return the result of an identical query without running it again, as long as the underlying data hasn't changed. Snowflake documents its result cache as living in the cloud services layer, so it can serve results even when the warehouse is suspended; check the current docs for the retention rules on each platform.
- **Local data caches.** A Snowflake warehouse keeps recently read micro-partitions on local SSD, and a Databricks SQL warehouse keeps recently read Parquet data on local disk. Both are lost when the warehouse suspends or stops. That's the real trade-off behind auto-suspend: a 60-second suspend saves money but makes the next query colder; a 30-minute suspend keeps the cache warm and bills for it.
- **Fabric** caches in its SQL engine and in Power BI's Direct Lake, which loads column data into memory on demand and keeps it while the semantic model stays warm.

The month 5 UK analyst turned auto-suspend off because "the first query of the morning was slow". That was the cache, not the warehouse size. A warm-up query at 06:55 on a warehouse that suspends at 08:00 would have cost a few minutes, not two months.

Why didn't the result cache save the 30-a-day dashboard? Because gold is refreshed every hour, so most refreshes saw changed data and had to run again. Result caches help repeated questions over unchanged data; pruning helps everything else.

> **Boundary check:** any change to the underlying table, a different literal in the `WHERE` clause, or a non-deterministic function makes a fresh query. Data caches help only while the warehouse is up, which is exactly the time you're paying for.

**Edge cases and exceptions:**

- **Benchmarks lie warm.** Repeated runs come back from the result cache in milliseconds. Turn it off for timing runs (Snowflake's `USE_CACHED_RESULT` session parameter; Databricks SQL has an equivalent setting; check the docs).
- **Morning stampede.** The first query after the 05:00 load pays for everyone. Schedule a refresh at 06:50 that warms both caches before the 07:00 crowd. The general theory is in [System Design · Ch 6 · Distributed caching — Invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part).


### All-purpose compute vs jobs compute

**In plain English:** Databricks sells different kinds of compute for people exploring and for machines running schedules. Use the wrong kind and you pay the people rate for machine work.

**The everyday analogy:** an all-purpose cluster is a hire car kept in the drive all week in case anyone needs it. Jobs compute is a taxi booked for each trip. For the nightly 02:00 airport run, the taxi wins, and nobody forgets to give it back. Where the analogy breaks: a classic job cluster takes minutes to arrive, so for many tiny jobs the waiting adds up; serverless jobs compute shortens that.

The largest slice of month 5 wasn't a warehouse at all. It was **all-purpose clusters** running scheduled jobs.

| | All-purpose compute | Jobs compute (classic or serverless) |
|---|---|---|
| Meant for | Interactive notebooks, exploration | Scheduled and triggered production jobs |
| Lifetime | Until terminated or auto-terminated | Created for the run, gone after it |
| Sharing | Many users and notebooks | One job run |
| Pricing | Typically priced above jobs compute; check your rate card | The production default |

The fix was mechanical: every Lakeflow job gets a **job cluster** or **serverless jobs compute**, and a **cluster policy** stops anyone attaching a scheduled job to an all-purpose cluster. Chapter 4 covered sizing and tuning that compute; this chapter only says "use the right kind".

**Worked example.** A 20-minute nightly job on an all-purpose cluster with a 2-hour auto-termination bills 20 minutes of work plus up to 120 minutes of idling, at the higher rate. On a job cluster it bills the 20 minutes plus start-up. Because several jobs shared each all-purpose cluster, their idle tails overlapped, which is why the slice halved rather than shrinking seven-fold (illustrative).

> **Boundary check:** jobs compute isn't automatically cheap. A job cluster sized for the biggest night of the month runs at that size every night, and very frequent short jobs may cost more in start-up than in work.

**Edge cases and exceptions:**

- **Multi-task jobs** can share one job cluster across tasks, so ten tasks don't pay ten start-ups.
- **Existing offenders.** A policy applies when clusters are created; it doesn't move jobs already attached to all-purpose clusters. Sweep them with the billing query in blueprint 7.

> 🔗 **Deep dive:** how Spark itself uses that compute (executors, shuffles, skew, spill) is in [Chapter 4](#de-spark-internals). The Azure-wide levers (commitments, scale-to-zero, Spot) are in [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero) in the Azure Infrastructure track.

### Fabric Warehouse vs Fabric Lakehouse

**In plain English:** both items keep the same kind of files in the same lake. The Lakehouse is written with Spark and read with SQL; the Warehouse is written and read with T-SQL and can change several tables in one all-or-nothing step.

**The everyday analogy:** two rooms in one building. The Lakehouse is the workshop, with power tools (Spark) and a viewing window (the read-only SQL endpoint). The Warehouse is the accounts office, where clerks can update three ledgers together and either every entry sticks or none does.

Fabric gives you two SQL-shaped items over OneLake. Both store **Delta** in OneLake and share the **same SQL engine**, so the difference is in what you can do, not where the data lives.

| | Fabric Lakehouse | Fabric Warehouse |
|---|---|---|
| Primary language | Spark (Python, Scala, Spark SQL, R) | T-SQL |
| Writes | Spark, pipelines, dataflows, shortcuts | Full T-SQL DML and DDL, `COPY INTO`, CTAS, pipelines, dataflows |
| SQL access | **SQL analytics endpoint: read-only** (DQL, views and table-valued functions only) | Full DQL, DML, DDL |
| Transactions | Per table, through Delta | **Multi-table ACID transactions** |
| Unstructured files | Yes | No |
| Microsoft's rule | Spark developers, unstructured data, or unsure | T-SQL developers, multi-table transactions |

Fabric Spark writes **V-Order** Parquet by default, a write-time optimisation that speeds reads in every Fabric engine, including Power BI's **Direct Lake** mode, which reads Delta from OneLake directly without importing it (Direct Lake on OneLake went GA in March 2026). The Fabric Warehouse has no indexes to tune and uses Entra authentication only; for Synapse dedicated pool migrations, Microsoft's **Migration Assistant for Fabric Data Warehouse** handles schema and code, and Synapse itself is not retired but is frozen at Spark 3.5.

For OmniRetail the split is simple. Gold data is built in Databricks. Shubhangi's team builds finance and merchandising marts in a **Fabric Warehouse** in T-SQL, because they know T-SQL and the marts need multi-table transactions at load time. Power BI reads them with Direct Lake.

**Worked example.** Blueprint 9 deletes November from the mart, inserts the new November rows and updates the load log, in one transaction. If the insert fails halfway, everything rolls back and Power BI never sees an empty November. In a Lakehouse each table commits on its own, so there's a moment when the mart is new but the log still says old.

> **Boundary check:** multi-table transactions cover the tables of that Warehouse. Don't assume they extend to other items or engines (check the current docs for cross-item rules), and remember the Warehouse runs T-SQL only.

**Edge cases and exceptions:**

- **Endpoint sync lag.** After Spark writes to a Lakehouse, the SQL analytics endpoint's metadata can take a while to catch up (Microsoft documents a sync delay; check the docs). Don't let a dependent query run the instant the Spark job ends.
- **Write conflicts.** Concurrent transactions on the same Warehouse table can conflict and one fails. Serialise loads per table.

> **Mini-challenge:** a data scientist wants to land raw JSON and clean it in Python. Finance wants to post adjustments to three mart tables so they all appear at once. Which item for each?
>
> <details><summary>Answer</summary>
>
> The JSON and Python work goes to a **Lakehouse**: unstructured files and Spark are its job. The adjustments go to a **Warehouse**: one T-SQL transaction across three tables. Both live in OneLake, so the Warehouse can still read the cleaned Lakehouse tables.
>
> </details>

### Fabric capacity: F SKUs, bursting, smoothing and throttling

**In plain English:** a Fabric capacity is a fixed amount of compute rented by the second. Fabric lets you go over it for a while and pays the excess back out of your quiet periods; stay over too long and it starts saying no.

Fabric doesn't bill per warehouse. You buy a **capacity**, an F SKU, and every workload in the workspaces assigned to it (Spark, Warehouse, pipelines, Power BI, Real-Time Intelligence) draws **capacity units (CUs)** from it.

- F SKUs run F2, F4, F8 and so on, doubling up to **F8192**. The number is the count of CUs. A trial capacity equals F64. From F64 upwards, users with a free licence can view Power BI content; below it, viewers need Pro or PPU.
- F SKUs are bought through Azure, billed per second with a one-minute minimum, and can be **paused**. Reservations are optional.

Think of the capacity as a household's electricity supply with a smart meter that lets you borrow. Running the oven, the washing machine and the heater at once can exceed your supply for a while (**bursting**). The meter then spreads that extra usage over the coming hours (**smoothing**), so a ten-minute spike doesn't trip the fuse. But if you keep borrowing, the future fills up with debt, and eventually the meter starts refusing new appliances (**throttling**) until the debt is paid off by quiet periods (**burndown**).

Where the analogy breaks: the debt is repaid in quiet time, not money, unless you pause the capacity (which bills it at once) or turn on overage.

The rules that matter:

- **Interactive** operations, such as Power BI queries, are smoothed over at least 5 and up to 64 minutes.
- **Background** operations, such as Warehouse loads, Spark jobs, pipelines and refreshes, are smoothed over **24 hours**. Almost all Warehouse operations count as background.
- Usage is measured in 30-second timepoints, 2,880 per day.

Throttling depends on how much **future** capacity you've already used:

```mermaid
stateDiagram-v2
    [*] --> Normal
    Normal --> OverageProtection: future use up to 10 minutes
    OverageProtection --> InteractiveDelay: 10 to 60 minutes of future used
    InteractiveDelay --> InteractiveRejected: 60 minutes to 24 hours used
    InteractiveRejected --> AllRejected: more than 24 hours used
    AllRejected --> InteractiveRejected: burndown during idle time
    InteractiveRejected --> InteractiveDelay: burndown
    InteractiveDelay --> OverageProtection: burndown
    OverageProtection --> Normal: carryforward paid off
    note right of InteractiveDelay
        New interactive jobs wait 20 seconds
    end note
    note right of InteractiveRejected
        New interactive jobs rejected, background still accepted
    end note
```

*Jobs already running are never throttled. The 07:00 dashboard failed because it was a new interactive request in the third stage.*

A few more facts from Microsoft Learn:

- Real-Time Intelligence skips the 20-second delay stage, and Eventstreams get less CU rather than being rejected.
- To end throttling sooner you can **scale up** the SKU, **pause and resume** the capacity (which bills the accumulated carryforward immediately), or enable **capacity overage**, billed at a premium rate. The error users see is `CapacityLimitExceeded`.
- **New in 2026:** **on-demand billing** (preview) charges consumption per category (Data Warehouse, Data Factory, OneLake and others) on a hybrid F2-or-larger capacity, with spend limits evaluated over a rolling 24 hours, and an **F0** zero-provisioned capacity bills everything on demand. On-demand usage isn't smoothed. With on-demand (autoscale) billing for Spark, bursting and smoothing don't apply to Spark.

So month 4's month-end failure had a precise cause: the Warehouse's overnight loads, smoothed over 24 hours, pushed the capacity past 60 minutes of future use, and Power BI's interactive queries were rejected at 07:00. Scaling to F128 paid the debt faster. The cheaper, permanent fixes were to move the heaviest loads onto a separate capacity for data engineering, keep BI on its own F64, and watch the **Capacity Metrics app** for carryforward before month-end.

```mermaid
gantt
    title Month-end on one shared F64, illustrative
    dateFormat HH:mm
    axisFormat %H:%M
    section Background work
    Warehouse loads, smoothed over 24 hours   :b1, 00:00, 5h
    Spark notebook refresh                    :b2, 02:00, 3h
    section Capacity state
    Overage protection                        :s1, 01:00, 1h
    Interactive delay 20 seconds              :s2, 02:00, 3h
    Interactive rejected                      :crit, s3, 05:00, 4h
    section Interactive
    7 AM dashboard refresh rejected           :milestone, i1, 07:00, 0m
```

*The background work ran fine. The users who arrived at 07:00 paid for it.*

#### Worked example: how a quiet night becomes a 07:00 rejection

Here's the night in the chart as arithmetic, in a simplified model (flat demand; real smoothing spreads each operation over the 24 hours after it runs, and the Capacity Metrics app is the source of truth).

An F64 has 64 CUs, so one minute of the whole capacity is 64 × 60 = 3,840 CU-seconds. "Minutes of future used" is the carried-forward excess divided by that number.

| Time | Smoothed demand | Excess per minute | Future used at end |
|---|---|---|---|
| 01:00 to 02:00 | about 117% | about 0.17 minutes | 10 minutes: delay stage begins |
| 02:00 to 05:00, Spark joins | about 128% | about 0.28 minutes | 60 minutes: interactive rejected |
| 05:00 to 07:00 | about 128% | about 0.28 minutes | about 93 minutes: the 07:00 dashboard is refused |

Now scale to F128 at 07:05, as Shubhangi did. The same demand is about 64% of the bigger capacity, so the debt stops growing. And the existing debt, about 93 × 3,840 ≈ 357,000 CU-seconds, is only about 46 minutes of an F128 (357,000 ÷ 7,680). That's below 60, so interactive requests are accepted again at once. That's why scaling up "worked" instantly, and why it hid the real problem: background demand above 100% of an F64 every night.

> **Boundary check:** smoothing protects you from short spikes, not from a capacity that's simply too small. If smoothed demand stays above 100% day after day, the debt never burns down, and the only fixes are less work, a bigger SKU or a second capacity.

**Edge cases and exceptions:**

- **Pausing to clear throttling** bills the whole carryforward immediately. Check its size in the metrics app first.
- **One noisy workspace** throttles every workspace on the capacity. That's the strongest argument for splitting engineering from BI.

> **Mini-challenge:** someone proposes moving the nightly Warehouse loads from 00:00 to 18:00, "so they finish before anyone leaves". Does that fix the 07:00 dashboard on its own?
>
> <details><summary>Answer</summary>
>
> Barely. Background work is smoothed over the 24 hours after it runs, so a load that runs every evening still counts against every timepoint until the next evening, 07:00 included. For a load that repeats daily, moving it changes when the debt starts building, not how much there is. The fix is less background work (incremental loads) or a separate engineering capacity, which is why week 2 paired moved load windows with moving the heaviest loads off the BI capacity.
>
> </details>

### Running platforms together: Iceberg, UniForm and catalogs

**In plain English:** keep one copy of each important table in open files, let one system own changes to it, and let the others read it through a catalog that tells them which version is current.

**The everyday analogy:** a family recipe book kept in one kitchen. Any house can read it through a copy of the index that says which page is current. Only one keeper writes in it. Two people editing two indexes is how a family ends up with two Christmas puddings. Where the analogy breaks: readers' copies of the index refresh on their own schedule, so for a few minutes after a change, houses can disagree.

In 2024 "three platforms" meant three copies of the data and three pipelines to keep them in sync. In 2026 the open table formats and their catalogs make a different design possible: **one copy of gold data, several engines, one catalog that owns each table**.

The pieces, with what's confirmed:

- **Databricks side.** Unity Catalog serves **UniForm** Delta tables and **managed Iceberg** tables (GA 2026-05-21) through its **Iceberg REST Catalog** with credential vending. External engines read UniForm tables; they can read and write managed Iceberg tables.
- **Snowflake side.** Snowflake **Iceberg tables** have been GA since 2024-06-10, on Azure too. **Catalog-linked databases**, which sync automatically from an external Iceberg REST catalog, and writes to externally managed Iceberg tables went GA on 2025-10-17. **Iceberg v3** went GA on 2026-05-07. Snowflake's **Horizon Catalog** exposes its own Iceberg REST API, and since 2026-10-29 external engines can read and write externally managed Iceberg tables through it. Since 2026-05-26 external engines can also read and write Snowflake-managed v2 and v3 tables through Horizon, with exceptions such as no CTAS, no equality deletes and no rollback from the external engine.
- **Snowflake Open Catalog** (managed Apache Polaris) is **closed to first-time customers**; Snowflake points new customers to Horizon. **Apache Polaris** itself graduated to a top-level Apache project in February 2026 and is at 1.9.1.
- **Fabric side.** Mirroring of **Azure Databricks** (metadata mirroring) and of **Snowflake** (database and metadata mirroring) is GA, as is OneLake–Snowflake interop. Mirroring and shortcuts expose those tables in OneLake without a copy pipeline. Unity Catalog can also use OneLake as an external location (Public Preview, November 2026) and publish a catalog to Fabric as a read-only mirrored catalog (Beta).

```mermaid
flowchart LR
    subgraph dbx["Azure Databricks"]
        UC["Unity Catalog omni<br/>Iceberg REST Catalog"]
        GOLD["gold.fact_sales<br/>Delta with UniForm v3"]
    end
    ADLS["Azure Data Lake Storage<br/>stomnilakeprod, one copy"]
    subgraph sf["Snowflake on Azure"]
        CLD["Catalog-linked database<br/>omni_lake"]
        UKF["UK finance close<br/>native Snowflake tables"]
    end
    subgraph fab["Microsoft Fabric"]
        MIR["Mirrored Azure Databricks catalog<br/>metadata only"]
        WH["Fabric Warehouse<br/>finance marts in T-SQL"]
        PBI["Power BI<br/>Direct Lake"]
    end
    GOLD --> ADLS
    UC --> GOLD
    CLD -->|"Iceberg REST, read"| UC
    CLD --> ADLS
    MIR --> UC
    MIR --> ADLS
    WH --> MIR
    PBI --> WH
    UKF --> CLD
```

*Databricks writes gold once. Snowflake and Fabric read the same files through catalogs. Nobody runs a copy job.*

**Worked example: one gold commit, three readers.** At 05:10 the nightly job commits a new version of `gold.fact_sales`. The readers catch up on their own clocks (timings illustrative; check each product's refresh behaviour):

```mermaid
sequenceDiagram
    participant J as Databricks gold job
    participant UC as Unity Catalog
    participant SF as Snowflake catalog-linked database
    participant FB as Fabric mirrored catalog
    participant UK as UK finance close
    J->>UC: 05.10 commit new version, UniForm Iceberg metadata follows
    SF->>UC: 05.14 next sync, sees the new snapshot
    FB->>UC: 05.16 metadata sync, Direct Lake reframes
    J->>UK: 05.20 data-ready flag written to a control table
    UK->>SF: 06.00 close starts only after the flag
    Note over SF,FB: Between 05.10 and 05.16 the engines can show different versions
```

The fix for that window isn't faster sync. It's a **data-ready signal** that readers wait for, instead of assuming every engine sees the commit instantly.

> **Boundary check:** one copy removes copy pipelines and duplicate storage. It doesn't remove each reader's compute bill, cross-region data transfer if an engine runs in another region, or the need for every engine to understand the table's features (Iceberg version, deletion vectors). Test every Delta feature change against every reader before turning it on.

**Edge cases and exceptions:**

- **Policies don't travel with files.** Row filters and column masks defined in one catalog generally aren't enforced by another engine reading the files. Share only tables that are safe to read in full, and check each vendor's docs.
- **History is the owner's.** A Snowflake query against an old snapshot fails once Databricks has vacuumed those files. Retention is set by the writer: see [Time travel and the two retention clocks](#de-delta-streaming/h-time-travel-and-the-two-retention-clocks).
- **Schema changes** in gold break readers' views silently. Treat gold schemas as contracts, as [Chapter 8](#de-quality-governance) does.

> **Mini-challenge:** the UK finance team asks for write access to `gold.fact_sales` from Snowflake to post currency corrections. What do you propose?
>
> <details><summary>Answer</summary>
>
> Not direct writes: one writer per table. They write corrections to their own Snowflake table (or a corrections table exposed to Databricks), and the gold pipeline applies them with an owner, a test and an audit trail. Two catalogs committing to one table is the two-writers problem again.
>
> </details>

> **Watch out!** "One copy, many engines" still needs **one writer per table**. Decide which catalog owns each table's commits (here, Unity Catalog for gold) and treat every other engine as a reader. Two engines writing the same Iceberg table through two different catalogs is the Parquet-folder problem from Chapter 5 again, one level up.

Which catalog for what:

| Catalog | Owns | Good for | Watch for |
|---|---|---|---|
| **Unity Catalog** | Delta and Iceberg managed tables, volumes, models | Databricks-centred platforms; Iceberg REST for others | Snowflake-side configuration details: shape only, check the docs |
| **Snowflake Horizon** | Snowflake tables and Iceberg tables | Snowflake-centred platforms; Iceberg REST for others | External writes to Snowflake-managed v3 tables not yet supported |
| **Snowflake Open Catalog** | Iceberg tables | Existing customers only | Closed to first-time customers |
| **Apache Polaris** | Iceberg tables | Self-hosted, vendor-neutral Iceberg REST | You run it |
| **OneLake catalog** | Fabric items | Discovery and governance inside Fabric; Purview's governance successor | Iceberg write and catalog federation features reported as preview; check the current docs |

> **Interview tip:** when asked "Databricks or Snowflake?", the 2026 answer starts with "for which tables, and who writes them?" Open table formats turned a platform war into a question of **which catalog owns which table**, and which engines read it.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Snowflake** when a team wants a fully managed SQL warehouse with near-zero tuning, strong workload isolation per warehouse, zero-copy clones for test data, and SQL-first users. OmniRetail's UK finance close is the textbook case.
- **Databricks SQL** when the data is already Delta or Iceberg in Unity Catalog, engineering and BI share one governance model, and you want BI over the same tables the pipelines write, with no copy.
- **Fabric Warehouse** when the team works in T-SQL and Power BI, needs multi-table transactions in marts, and benefits from one capacity covering BI, pipelines and storage.
- **Several together** when each serves a distinct, stable user group and they share data through Iceberg and catalogs rather than copies.

### When NOT to use it

- **Don't run a second warehouse platform to fix a pruning problem.** Fix the filter or the clustering first; month 5's biggest scan was one line of SQL.
- **Don't copy gold into each platform** "for performance". Measure reading it in place through Iceberg, mirroring or shortcuts first.
- **Don't choose Fabric capacity size from the worst morning.** Separate background-heavy engineering from interactive BI, then size each.
- **Don't treat serverless as free.** Serverless removes idle *infrastructure* cost, not the cost of queries that read everything.

### Hard boundaries and costs

| Platform | Boundary or cost to plan for |
|---|---|
| Snowflake | Compute billed while warehouses run; clustering, Snowpipe and some services bill separately on Snowflake-managed compute; Time Travel and Fail-safe add storage for changed data; edition-dependent features. Check the current docs. |
| Snowflake | Open Catalog closed to new customers; external-engine writes to Snowflake-managed Iceberg tables exclude CTAS, equality deletes and rollback. |
| Databricks SQL | All-purpose vs jobs vs SQL compute priced differently; classic and pro warehouses start slowly; Photon has no gain under about 2 seconds and doesn't run UDFs. |
| Databricks SQL | Pruning depends on Delta statistics and clustering; function-wrapped filters defeat it. |
| Fabric | One capacity is shared by every workload on it; background work smoothed over 24 hours can throttle tomorrow morning's interactive users. |
| Fabric | Lakehouse SQL endpoint is read-only; Warehouse has no SQL authentication, no indexes, and some T-SQL features unsupported (external tables, multi-statement TVFs). |
| All | Cross-platform reads through Iceberg need one owning catalog per table and matching Iceberg versions (v2 vs v3, deletion vectors). |

## Tool and architecture showdown

### The decision matrix

In week 3 the team ran the same 40 queries (the top dashboards, the month-end close queries and the heaviest dbt models) on all three platforms against the same gold data. The results were close enough on speed that the decision came down to the other rows.

| Criterion | Databricks (SQL warehouses plus lakehouse) | Snowflake | Fabric (Warehouse, Lakehouse, Power BI) |
|---|---|---|---|
| Storage | Delta or Iceberg in **your** ADLS | Snowflake-managed, or Iceberg in your storage or Snowflake's | Delta in OneLake (built on ADLS Gen2) |
| Compute model | Clusters and SQL warehouses, serverless or classic | Virtual warehouses, multi-cluster | One shared F SKU capacity |
| Billing unit | DBUs, per compute type | Credits per warehouse size, plus serverless services | Capacity units, smoothed; on-demand in preview |
| Engineering (Spark, streaming, ML) | Strongest | Snowpark and SQL; less for heavy Spark | Spark Runtime 2.0 (Spark 4.1), notebooks |
| SQL and BI ease | Good, Photon always on | Strongest out of the box | Strong for T-SQL and Power BI, Direct Lake |
| Governance | Unity Catalog: ABAC, lineage, Iceberg REST | Horizon: access, lineage, Iceberg REST | OneLake catalog, OneLake security, Purview protection |
| Workload isolation | Per warehouse or cluster | Per warehouse, excellent | Per capacity; isolate by splitting capacities |
| Test data | Shallow or deep clone | Zero-copy clone, Time Travel | Shortcuts, warehouse snapshots and clones (check the docs) |
| Open formats | Delta native, UniForm, managed Iceberg | Iceberg tables, catalog-linked databases | Delta native, Iceberg shortcuts, mirroring |
| Cost trap | All-purpose clusters, idle classic warehouses | Warehouses not suspending, over-sized warehouses | Background work throttling interactive, scaling up instead of splitting |
| Who it suits at OmniRetail | Data engineering, AI, gold ownership | UK finance close | BI team, company-wide Power BI |

```mermaid
quadrantChart
    title Where each platform fits OmniRetail workloads
    x-axis SQL and BI centred --> Engineering and AI centred
    y-axis Single team scope --> Enterprise-wide scope
    quadrant-1 Lakehouse platform
    quadrant-2 Enterprise BI fabric
    quadrant-3 Departmental warehouse
    quadrant-4 Specialist engineering
    Databricks lakehouse: [0.8, 0.78]
    Databricks SQL dashboards: [0.45, 0.6]
    Fabric Power BI and marts: [0.22, 0.85]
    Snowflake UK finance close: [0.18, 0.25]
    Real-time stock signals: [0.88, 0.3]
```

*No single platform covers every quadrant equally well, which is why the decision was about ownership, not replacement.*

**The decision record, in one paragraph.** Databricks owns ingestion, engineering and every gold table in Unity Catalog, written once as Delta with UniForm. Fabric owns company-wide BI: a mirrored Azure Databricks catalog feeds a Fabric Warehouse of T-SQL marts and Power BI in Direct Lake, on a BI-only F64, with engineering loads moved off it. Snowflake keeps the UK finance close for at least 12 months, reading gold through a catalog-linked database instead of a nightly copy; no new workloads go to Snowflake, and the decision is reviewed at month 17 against the cost of rebuilding the close. Every compute resource has an owner tag and a budget.

> **Mini-challenge:** at the month-17 review, Snowflake has shipped a feature the UK close would love, and the UK team has lost the two people who built the close. Which way does that push the decision?
>
> <details><summary>Answer</summary>
>
> Towards moving the close, not keeping it. The record kept Snowflake because rebuilding the close was the expensive, risky part. With its builders gone, keeping it means running a critical process nobody fully understands, and a new feature doesn't change that. The review should price a rebuild on the lakehouse or Fabric against hiring Snowflake skills, which is exactly why the record had a date on it.
>
> </details>

### How the bake-off was run

Vendor benchmarks answer the vendor's question. You ran OmniRetail's own, and wrote the rules down before anyone saw a result, so nobody could argue about them afterwards:

1. **Same data, same shape.** One gold snapshot (about 18 TB of `fact_sales` plus dimensions), written once as Delta with UniForm and read by Databricks SQL directly, by Snowflake through Iceberg and as native tables, and by Fabric through mirroring and as Warehouse tables. Each platform got both its "native" and its "open format" path.
2. **Real queries, weighted by use.** The 25 most-run dashboard queries, 10 month-end close queries from the UK team and the 5 heaviest dbt models, each weighted by how often it runs in a month.
3. **Cold and warm.** Every query was timed on a freshly resumed warehouse and again with warm caches, because Monday 07:00 is cold and Monday 11:00 is warm.
4. **Concurrency, not just speed.** A 09:00 replay with 60 simulated users, measuring queue time as well as run time.
5. **Cost in units, converted once.** DBUs, credits and CU-seconds recorded per query, then converted with OmniRetail's own contract rates in a spreadsheet Swati owned. (This chapter quotes no prices; neither should your write-up for other teams.)
6. **People cost.** Hours spent tuning each platform to get its result. A platform that needs a specialist for every slow query isn't cheap.

The findings were undramatic, which was the point. Each platform was fastest somewhere, all three were within a factor of two on most queries once pruning was fixed, and the biggest single improvement on every platform came from the filter rewrites in week 1. The decision therefore turned on ownership, skills and the cost of change, which is what the matrix above records.

> **Watch out!** Don't compare a tuned platform against an untuned one. In the first trial run, the platform the testers knew best won every query, until the other two got the same week of tuning. Give each one the same budget of expert hours.

> **Boundary check:** a bake-off answers "which is better for these queries, this year, with this team". Add a big streaming or AI workload, or lose the people who tuned one platform, and the answer can change. That's why the decision record has a review date.

**Edge cases and exceptions:**

- **Caches.** Disable result caches for timing, or the second run of every query looks free.
- **Layout bias.** Data clustered for one engine's favourite filters flatters that engine. Use the same layout logic everywhere, or tune each fairly.


### FinOps per platform, without prices

**In plain English:** FinOps for warehouses means every unit of compute has an owner, a reason and a number someone looks at every month.

**The everyday analogy:** a block of flats with one electricity meter argues forever. Sub-meters per flat end the argument, because each flat sees its own bill. Tags, warehouses per team and capacities per domain are the sub-meters.

| | Databricks | Snowflake | Fabric |
|---|---|---|---|
| Where cost is visible | `system.billing.usage` and the jobs and compute system tables; budget policies | `SNOWFLAKE.ACCOUNT_USAGE` views such as warehouse metering and query history (check the docs) | Capacity Metrics app; Azure Cost Management for the capacity resource |
| Biggest levers | Jobs or serverless compute for jobs; auto-stop; cluster policies; pruning; predictive optimization | Auto-suspend; right-size; Economy scaling for non-urgent work; resource monitors; pruning and clustering only where they pay | Split capacities by workload; schedule background work away from peaks; pause dev capacities; reservations for steady base |
| Guardrails | Cluster policies, warehouse auto-stop limits, statement timeouts, tags | Resource monitors, statement timeouts, warehouse ownership | Capacity admins, surge protection (check status), spend limits with on-demand billing |
| Unit of chargeback | Tags on clusters, jobs and warehouses | Warehouse per team, or query tags | Capacity per domain, or workspace-level usage from the metrics app |
| Anti-pattern seen in month 5 | 31 jobs on all-purpose clusters | X-Large with auto-suspend off | Scaling F64 to F128 to fix one morning |

```mermaid
erDiagram
    COST_CENTRE ||--o{ DATA_PRODUCT : funds
    DATA_PRODUCT ||--o{ COMPUTE_RESOURCE : uses
    COMPUTE_RESOURCE ||--o{ USAGE_RECORD : emits
    COMPUTE_RESOURCE {
        string platform
        string resource_id
        string owner_group
        string cost_centre_tag
    }
    USAGE_RECORD {
        date usage_date
        string unit
        decimal quantity
    }
    DATA_PRODUCT ||--o{ UNIT_METRIC : "measured by"
    UNIT_METRIC {
        string name
        decimal value
    }
```

*Swati's chargeback model: every DBU, credit and CU traces to a compute resource, an owner group and a cost centre, and each data product reports a unit metric such as cost per thousand orders processed.*

**Worked example.** After week 1 the bill fell 55% while order volume stayed flat, so cost per thousand orders also fell 55%. The month that metric rises while volume falls is the month to ask questions, whatever the total does.

> **Boundary check:** tags only allocate what can be tagged. Shared services (a capacity used by three teams, cloud services, serverless features) need an agreed split rule, and Snowflake resource monitors track warehouses, not every serverless feature (check the docs).

**Edge cases and exceptions:**

- **Untagged by default.** Resources created before the tagging policy carry no tags. Sweep monthly and give "unallocated" a named owner: Swati.
- **Chargeback fights.** Charging teams before they can see and change their costs starts the chargeback wars covered in the Enterprise Architecture track. Show back first.

> 🔗 **Deep dive:** why unit metrics end budget arguments is in [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments). [Chapter 8](#de-quality-governance) builds the full data FinOps chargeback on this model.

## Production code and pipeline blueprints

Everything Snowflake below is **shape only: check the current Snowflake docs** for exact syntax and view names.

### 1. Snowflake: find and fix the warehouse that never sleeps

```sql
-- Credits by warehouse, last 30 days
SELECT warehouse_name, SUM(credits_used) AS credits_30d
FROM SNOWFLAKE.ACCOUNT_USAGE.WAREHOUSE_METERING_HISTORY
WHERE start_time >= DATEADD(day, -30, CURRENT_TIMESTAMP())
GROUP BY warehouse_name
ORDER BY credits_30d DESC;

-- Settings that explain it
SHOW WAREHOUSES;   -- look at size, auto_suspend, min/max cluster count, owner

-- The fix: right size, suspend after 60 seconds idle, resume on demand
ALTER WAREHOUSE WH_UK_FINANCE_CLOSE SET
  WAREHOUSE_SIZE = 'MEDIUM'
  AUTO_SUSPEND   = 60
  AUTO_RESUME    = TRUE
  STATEMENT_TIMEOUT_IN_SECONDS = 3600;

-- A guardrail: notify at 80 %, suspend at 100 % of a monthly quota (illustrative quota)
CREATE OR REPLACE RESOURCE MONITOR RM_UK_FINANCE
  WITH CREDIT_QUOTA = 400 FREQUENCY = MONTHLY START_TIMESTAMP = IMMEDIATELY
  TRIGGERS ON 80 PERCENT DO NOTIFY
           ON 100 PERCENT DO SUSPEND;
ALTER WAREHOUSE WH_UK_FINANCE_CLOSE SET RESOURCE_MONITOR = RM_UK_FINANCE;

-- BI warehouse: scale out for 9 AM concurrency, not up
ALTER WAREHOUSE WH_BI SET
  WAREHOUSE_SIZE = 'SMALL' MIN_CLUSTER_COUNT = 1 MAX_CLUSTER_COUNT = 3
  SCALING_POLICY = 'STANDARD' AUTO_SUSPEND = 60;
```

### 2. Snowflake: diagnose and fix pruning

```sql
-- Which queries scan most of their table?
SELECT query_id, warehouse_name, partitions_scanned, partitions_total,
       ROUND(partitions_scanned / NULLIF(partitions_total, 0), 2) AS scan_ratio,
       total_elapsed_time / 1000 AS seconds
FROM SNOWFLAKE.ACCOUNT_USAGE.QUERY_HISTORY
WHERE start_time >= DATEADD(day, -7, CURRENT_TIMESTAMP())
  AND partitions_total > 1000
ORDER BY partitions_scanned DESC
LIMIT 50;

-- Before: defeats pruning
-- WHERE TO_CHAR(order_date, 'YYYY-MM') = '2026-10'
-- After: a range on the raw column
SELECT store_id, SUM(net_amount_usd)
FROM GOLD.FACT_SALES
WHERE order_date >= '2026-10-01' AND order_date < '2026-11-01'
GROUP BY store_id;

-- Only for a multi-TB table filtered on columns that don't follow load order
SELECT SYSTEM$CLUSTERING_INFORMATION('GOLD.FACT_SALES', '(order_date, store_id)');
ALTER TABLE GOLD.FACT_SALES CLUSTER BY (order_date, store_id);
```

### 3. Snowflake: clones and Time Travel for the close

```sql
-- Morning test copy of production, no data copied
CREATE OR REPLACE DATABASE UK_FINANCE_TEST CLONE UK_FINANCE_PROD;

-- Period-end snapshot that outlives Time Travel
CREATE TABLE UK_FINANCE_PROD.AUDIT.GL_FEED_2026Q4_CLOSE
  CLONE UK_FINANCE_PROD.CORE.GL_FEED AT (TIMESTAMP => '2026-12-31 23:59:59'::TIMESTAMP_LTZ);

-- Undo a mistake within the retention period
UNDROP TABLE UK_FINANCE_PROD.CORE.JOURNAL_ADJUSTMENTS;
```

### 4. Snowpipe from Azure Blob via Event Grid

Azure side, in Bicep (API versions shape only). The Snowflake service principals are granted queue and blob roles after the integrations are consented in your tenant.

```bicep
param location string = resourceGroup().location
param snowflakeQueuePrincipalId string   // from DESC NOTIFICATION INTEGRATION, after consent
param snowflakeBlobPrincipalId string    // from DESC STORAGE INTEGRATION, after consent

resource sa 'Microsoft.Storage/storageAccounts@2023-05-01' existing = {
  name: 'stomnilakeprod'
}

resource queueSvc 'Microsoft.Storage/storageAccounts/queueServices@2023-05-01' = {
  parent: sa
  name: 'default'
}

resource q 'Microsoft.Storage/storageAccounts/queueServices/queues@2023-05-01' = {
  parent: queueSvc
  name: 'snowpipe-uk-exports'
}

resource topic 'Microsoft.EventGrid/systemTopics@2023-12-15-preview' = {
  name: 'egst-stomnilakeprod'
  location: location
  properties: {
    source: sa.id
    topicType: 'Microsoft.Storage.StorageAccounts'
  }
}

resource sub 'Microsoft.EventGrid/systemTopics/eventSubscriptions@2023-12-15-preview' = {
  parent: topic
  name: 'snowpipe-uk-exports'
  properties: {
    destination: {
      endpointType: 'StorageQueue'
      properties: { resourceId: sa.id, queueName: q.name }
    }
    filter: {
      includedEventTypes: [ 'Microsoft.Storage.BlobCreated' ]
      subjectBeginsWith: '/blobServices/default/containers/exports/blobs/uk/'
    }
  }
}

// Storage Queue Data Contributor for Snowflake's notification principal
resource queueRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(q.id, snowflakeQueuePrincipalId, 'queue-data-contributor')
  scope: q
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '974c5e8b-45b9-4653-ba55-5f855dd0fb88')
    principalId: snowflakeQueuePrincipalId
    principalType: 'ServicePrincipal'
  }
}

// The exports container already exists; reference it so the role can be scoped to it
resource blobSvc 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' existing = {
  parent: sa
  name: 'default'
}

resource exports 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' existing = {
  parent: blobSvc
  name: 'exports'
}

// Storage Blob Data Reader for Snowflake's storage integration principal,
// on the exports container only (least privilege), not the whole account
resource blobRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(exports.id, snowflakeBlobPrincipalId, 'blob-data-reader')
  scope: exports
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '2a2b9908-6ea1-4ae2-8e65-a410df84e7d1')
    principalId: snowflakeBlobPrincipalId
    principalType: 'ServicePrincipal'
  }
}
```

Snowflake side:

```sql
CREATE STORAGE INTEGRATION SI_OMNI_EXPORTS
  TYPE = EXTERNAL_STAGE STORAGE_PROVIDER = 'AZURE' ENABLED = TRUE
  AZURE_TENANT_ID = '<tenant-guid>'
  STORAGE_ALLOWED_LOCATIONS = ('azure://stomnilakeprod.blob.core.windows.net/exports/uk/');

CREATE NOTIFICATION INTEGRATION NI_OMNI_EXPORTS
  ENABLED = TRUE TYPE = QUEUE NOTIFICATION_PROVIDER = AZURE_STORAGE_QUEUE
  AZURE_STORAGE_QUEUE_PRIMARY_URI = 'https://stomnilakeprod.queue.core.windows.net/snowpipe-uk-exports'
  AZURE_TENANT_ID = '<tenant-guid>';

CREATE STAGE RAW.STG_UK_EXPORTS
  URL = 'azure://stomnilakeprod.blob.core.windows.net/exports/uk/'
  STORAGE_INTEGRATION = SI_OMNI_EXPORTS
  FILE_FORMAT = (TYPE = PARQUET);

CREATE PIPE RAW.P_UK_ORDERS
  AUTO_INGEST = TRUE
  INTEGRATION = 'NI_OMNI_EXPORTS'
AS
  COPY INTO RAW.UK_ORDERS
  FROM @RAW.STG_UK_EXPORTS
  MATCH_BY_COLUMN_NAME = CASE_INSENSITIVE;
```

### 5. Snowflake: a dynamic table instead of a scheduled rebuild

```sql
CREATE OR REPLACE DYNAMIC TABLE FINANCE.DAILY_STORE_SALES
  TARGET_LAG = '30 minutes'          -- not '1 minute' on a full-refresh query
  WAREHOUSE  = WH_TRANSFORM
  REFRESH_MODE = AUTO
AS
SELECT order_date, store_id, SUM(net_amount_usd) AS net_sales_usd
FROM RAW.UK_ORDERS
GROUP BY order_date, store_id;
```

### 6. Snowflake reading Databricks gold through Iceberg REST

```sql
-- Catalog integration pointing at Unity Catalog's Iceberg REST endpoint, then a catalog-linked database.
-- Parameter names and authentication options are shape only: check both vendors' current docs.
CREATE CATALOG INTEGRATION CI_OMNI_UNITY
  CATALOG_SOURCE = ICEBERG_REST
  TABLE_FORMAT = ICEBERG
  REST_CONFIG = (
    CATALOG_URI = 'https://<workspace-host>/api/2.1/unity-catalog/iceberg-rest'
    CATALOG_NAME = 'omni'
  )
  REST_AUTHENTICATION = ( TYPE = OAUTH /* service principal, scoped to SELECT on omni.gold */ )
  ENABLED = TRUE;

CREATE DATABASE OMNI_LAKE
  LINKED_CATALOG = ( CATALOG = 'CI_OMNI_UNITY', ALLOWED_NAMESPACES = ('gold') );

SELECT order_date, SUM(net_amount_usd)
FROM OMNI_LAKE."gold"."fact_sales"
WHERE order_date >= '2026-11-01'
GROUP BY order_date;
```

### 7. Databricks: a serverless SQL warehouse, a policy for jobs, and the cost query

SQL warehouse definition for the REST API or Terraform (field names shape only):

```json
{
  "name": "wh-bi-serverless",
  "cluster_size": "Small",
  "min_num_clusters": 1,
  "max_num_clusters": 4,
  "auto_stop_mins": 10,
  "enable_serverless_compute": true,
  "warehouse_type": "PRO",
  "tags": { "custom_tags": [ { "key": "cost_centre", "value": "bi" }, { "key": "owner", "value": "grp-bi-platform" } ] }
}
```

A cluster policy that makes scheduled work use job compute with Photon and a cost tag (shape only):

```json
{
  "cluster_type": { "type": "fixed", "value": "job" },
  "runtime_engine": { "type": "fixed", "value": "PHOTON" },
  "custom_tags.cost_centre": { "type": "unlimited", "isOptional": false },
  "num_workers": { "type": "range", "maxValue": 40 }
}
```

Where the DBUs went (column names shape only):

```sql
SELECT u.usage_date,
       u.sku_name,
       u.usage_metadata.job_id        AS job_id,
       u.usage_metadata.warehouse_id  AS warehouse_id,
       u.custom_tags['cost_centre']   AS cost_centre,
       SUM(u.usage_quantity)          AS dbus
FROM system.billing.usage u
WHERE u.usage_date >= current_date() - INTERVAL 30 DAYS
GROUP BY ALL
ORDER BY dbus DESC
LIMIT 100;

-- Scheduled jobs that ran on all-purpose compute
SELECT DISTINCT u.usage_metadata.job_id, u.usage_metadata.cluster_id
FROM system.billing.usage u
WHERE u.usage_date >= current_date() - INTERVAL 30 DAYS
  AND u.usage_metadata.job_id IS NOT NULL
  AND u.sku_name LIKE '%ALL_PURPOSE%';
```

### 8. Databricks: the pruning fix on `gold.fact_sales`

```sql
-- Before: reads every file
-- WHERE date_format(order_date, 'yyyy-MM') = '2026-10'
-- After: file statistics can skip
SELECT store_id, SUM(net_amount_usd) AS net_sales_usd
FROM omni.gold.fact_sales
WHERE order_date >= DATE'2026-10-01' AND order_date < DATE'2026-11-01'
GROUP BY store_id;

-- Let the platform pick and maintain the layout
ALTER TABLE omni.gold.fact_sales CLUSTER BY AUTO;

-- Check: files read vs files in the table, in the query profile or
EXPLAIN FORMATTED
SELECT COUNT(*) FROM omni.gold.fact_sales
WHERE order_date >= DATE'2026-10-01' AND order_date < DATE'2026-11-01';
```

### 9. Fabric: a BI-only capacity and a T-SQL mart

```bicep
// Fabric capacity (API version shape only). Pause dev capacities out of hours.
resource biCapacity 'Microsoft.Fabric/capacities@2023-11-01' = {
  name: 'fcomnibiprod'
  location: resourceGroup().location
  sku: { name: 'F64', tier: 'Fabric' }
  properties: {
    administration: { members: [ 'grp-fabric-capacity-admins@omniretail.example' ] }
  }
}
```

```sql
-- In the Fabric Warehouse: build a mart from the mirrored Databricks catalog in one transaction.
-- Three-part names across items in the same workspace; check the current docs for cross-item rules.
BEGIN TRANSACTION;

DELETE FROM dbo.mart_monthly_store_sales WHERE month_start = '2026-11-01';

INSERT INTO dbo.mart_monthly_store_sales (month_start, store_id, net_sales_usd)
SELECT DATEFROMPARTS(YEAR(order_date), MONTH(order_date), 1), store_id, SUM(net_amount_usd)
FROM omni_mirror.gold.fact_sales
WHERE order_date >= '2026-11-01' AND order_date < '2026-12-01'
GROUP BY DATEFROMPARTS(YEAR(order_date), MONTH(order_date), 1), store_id;

UPDATE dbo.mart_load_log SET loaded_at = SYSUTCDATETIME() WHERE mart = 'monthly_store_sales';

COMMIT TRANSACTION;
```

### Production checklist

- [ ] Every warehouse, cluster and capacity has an owner group and a cost-centre tag.
- [ ] Snowflake: auto-suspend on every warehouse, resource monitors on every warehouse, statement timeouts set.
- [ ] Databricks: no scheduled job on all-purpose compute (policy-enforced); SQL warehouses serverless where available, with auto-stop.
- [ ] Fabric: interactive BI and background engineering on separate capacities; Capacity Metrics reviewed before month-end; dev capacities paused out of hours.
- [ ] The 20 most expensive queries per platform reviewed monthly for scan ratio; no function-wrapped filters on large tables.
- [ ] Clustering (liquid or Snowflake keys) only on large tables where the filters justify it, measured before and after.
- [ ] One owning catalog per shared table; other engines read through Iceberg REST, mirroring or shortcuts.
- [ ] Iceberg compatibility (v2 or v3, deletion vectors) agreed with every reading engine.
- [ ] Period-end snapshots by clone on every platform that holds auditable data.
- [ ] Budgets and anomaly alerts on each platform's spend, with Swati on the alert list.

## War stories

> **War story:** *The dashboard that resumed the warehouse every 55 seconds.* A BI tool was set to refresh a tile every minute against a Snowflake warehouse with a 60-second auto-suspend. The warehouse never suspended; the team saw "auto-suspend: 60" and assumed it was cheap. **Lesson:** auto-suspend protects you from idleness, not from polling. Check what's querying, and cache or slow the refresh.

> **War story:** *The capacity that throttled itself on Sunday.* A team scheduled a full re-load of every Fabric Warehouse table for Sunday night "when nobody's using it". Background smoothing spread the load over 24 hours, and by Monday 08:00 the capacity was in the interactive-rejected stage. **Lesson:** in Fabric, "nobody's using it now" isn't the question; "how much of tomorrow am I borrowing?" is.

> **War story:** *The faster engine that didn't help.* A team upgraded a classic SQL warehouse two sizes to fix a slow report, then turned on Photon for the jobs that fed it. The report got slightly faster and much more expensive. The query had a `CAST(order_ts AS DATE) = …` filter and read the whole table. **Lesson:** pruning first, engine second, size last.

## Interview corner

**Q1. Explain Snowflake's architecture and why it changes how you think about cost.**

Snowflake has three layers: storage in cloud object storage as immutable, columnar micro-partitions; virtual warehouses, independent compute clusters with their own caches; and cloud services for metadata, optimisation, security and transactions. Because compute is decoupled from data, you can run many isolated warehouses and suspend them when idle, so cost follows running time times size. That moves the main risks from contention and skew to compute left running and queries that can't prune. The levers are auto-suspend, right-sizing, multi-cluster for concurrency, resource monitors, and filters that allow pruning. (I'd confirm current sizes and limits in Snowflake's docs.)

**Q2. A dashboard query scans every partition of a 20 TB fact table. How do you fix it on Snowflake and on Databricks?**

First check the filter: a function on the column, like `TO_CHAR(order_date, 'YYYY-MM')` or `date_format`, defeats min/max metadata, so rewrite it as a range on the raw column. Then check layout: if the table's load order doesn't match the filter, on Snowflake consider a clustering key and check clustering depth with `SYSTEM$CLUSTERING_INFORMATION`; on Databricks use liquid clustering, ideally `CLUSTER BY AUTO`. Then confirm in the query profile that partitions or files scanned dropped. Only after that consider warehouse size or Photon.

**Q3. Your Fabric Power BI reports fail at 7 AM with `CapacityLimitExceeded`. What's happening?**

The capacity has borrowed too much future capacity. Background operations, including almost all Warehouse and Spark work, are smoothed over 24 hours; heavy overnight loads can push the capacity past 60 minutes of future use, at which point new interactive requests are rejected (10 to 60 minutes means a 20-second delay; over 24 hours rejects everything). Running jobs are never throttled. Short term: scale up, pause and resume (which bills the carryforward), or overage. Long term: separate background engineering and interactive BI onto different capacities, move loads away from peaks, and monitor carryforward in the Capacity Metrics app.

**Q4. Databricks, Snowflake or Fabric for a new retailer platform?**

I'd ask which users and which tables, not which vendor. If the core is data engineering, streaming and AI over open formats, Databricks with Unity Catalog owns the data. If the users are SQL-first analysts who want zero tuning and strong isolation, Snowflake is excellent. If the company lives in Power BI and T-SQL, Fabric gives one capacity for BI and marts. In 2026 they can share one copy through Iceberg, UniForm, catalog-linked databases and mirroring, so the real decision is one owning catalog per table, with clear FinOps guardrails on each platform. I'd prove it with a bake-off on our own top queries.

**Q5. Compare Snowflake zero-copy clone with Delta's shallow and deep clones. Which would you use for an audit snapshot?**

A Snowflake clone is metadata-only: it points at the same micro-partitions, costs no storage until either side changes, and Snowflake decides when shared partitions can be deleted, so the clone stays valid. A Delta shallow clone also copies only metadata, but it references the source's files, so a VACUUM on the source can delete files the clone needs. A Delta deep clone copies the data and has its own history. For an audit snapshot I'd use a Snowflake clone taken at period end, or a Delta deep clone, never a shallow clone, and I wouldn't rely on Time Travel on either platform, because retention ends.


## Check your understanding

1. A Snowflake query filters `WHERE TO_CHAR(order_date, 'YYYY-MM') = '2026-10'`. Why does it scan every micro-partition?

<details><summary>Answer</summary>

The function hides `order_date` from the min/max metadata, so nothing can be skipped. Rewrite it as a range on the raw column.

</details>

2. At 09:00 forty dashboard queries queue, each runs in 3 seconds once started. Scale up or out?

<details><summary>Answer</summary>

Out. It's a concurrency problem: raise the maximum cluster count and keep the size.

</details>

3. What happens if a dynamic table that can't refresh incrementally gets a 1-minute target lag?

<details><summary>Answer</summary>

It recomputes in full every minute, and its warehouse never suspends. Set `REFRESH_MODE = INCREMENTAL` so the problem shows up at creation, and choose a lag the business really needs.

</details>

4. A Fabric capacity is 93 minutes into its future at 07:00. What do new Power BI queries see, and what do running jobs see?

<details><summary>Answer</summary>

New interactive queries are rejected with `CapacityLimitExceeded` (60 minutes to 24 hours is the interactive-rejected stage). Running jobs carry on: they're never throttled.

</details>

5. Snowflake zero-copy clone or Delta shallow clone for an audit snapshot?

<details><summary>Answer</summary>

The Snowflake clone (or a Delta deep clone). A shallow clone breaks when VACUUM on the source removes files it still points at.

</details>

6. Two engines want to write the same Iceberg table through two catalogs. What do you do?

<details><summary>Answer</summary>

Refuse. Pick one owning catalog and writer per table; everyone else reads, and sends changes through the owner's pipeline.

</details>

## Key takeaways

1. **Separating storage from compute moves the risk to compute left on.** Auto-suspend, auto-stop and pausing are the first FinOps controls on every platform.
2. **Pruning beats horsepower.** Micro-partitions and Delta file statistics only help when filters hit raw columns and data is clustered by them.
3. **Scale up for complex queries, out for concurrency, and suspend for everything else.**
4. **Use the right compute type.** Jobs compute for jobs, SQL warehouses for SQL, all-purpose only for people.
5. **Fabric capacity is a shared budget with a memory.** Background work is smoothed over 24 hours and can throttle tomorrow's interactive users; split capacities by workload.
6. **Snowflake's clones, Time Travel, Snowpipe and dynamic tables are strong tools**, but hedge every Snowflake detail to the current docs.
7. **Run platforms together through one copy and one owning catalog per table**: UniForm or managed Iceberg in Unity Catalog, catalog-linked databases and Horizon in Snowflake, mirroring and shortcuts in Fabric.
8. **Every compute resource needs an owner, a tag and a budget.** That's what would have caught month 5 in week 1.

## Sources

- Snowflake docs: [Key concepts and architecture](https://docs.snowflake.com/en/user-guide/intro-key-concepts), [Micro-partitions and data clustering](https://docs.snowflake.com/en/user-guide/tables-clustering-micropartitions), [Clustering keys](https://docs.snowflake.com/en/user-guide/tables-clustering-keys), [Cloning considerations](https://docs.snowflake.com/en/user-guide/object-clone) and [Time Travel](https://docs.snowflake.com/en/user-guide/data-time-travel)
- Snowflake docs: [Warehouse considerations](https://docs.snowflake.com/en/user-guide/warehouses-considerations), [Multi-cluster warehouses](https://docs.snowflake.com/en/user-guide/warehouses-multicluster), [Resource monitors](https://docs.snowflake.com/en/user-guide/resource-monitors), [Automating Snowpipe for Azure Blob Storage](https://docs.snowflake.com/en/user-guide/data-load-snowpipe-auto-azure) and [Dynamic tables](https://docs.snowflake.com/en/user-guide/dynamic-tables-about)
- Snowflake release notes: [Iceberg tables GA](https://docs.snowflake.com/en/release-notes/2024/other/2024-06-10-iceberg-tables), [Iceberg v3 GA](https://docs.snowflake.com/en/release-notes/2026/other/2026-05-07-iceberg-v3-ga), [Catalog-linked databases and external writes GA](https://docs.snowflake.com/en/release-notes/2025/other/2025-10-17-iceberg-external-writes-cld-ga), [Horizon Iceberg REST for externally managed tables GA](https://docs.snowflake.com/en/release-notes/2026/other/2026-10-29-externally-managed-iceberg-tables-horizon-irc-ga), [Snowpipe Streaming on Azure GA](https://docs.snowflake.com/en/release-notes/2025/other/2025-11-05-snowpipe-streaming-azure-ga) and [Open Catalog overview](https://docs.snowflake.com/en/user-guide/opencatalog/overview)
- Apache Polaris: [graduation announcement](https://polaris.apache.org/blog/2026/02/19/apache-polaris-graduates-to-top-level-project/)
- Microsoft Learn (Azure Databricks): [Photon](https://learn.microsoft.com/azure/databricks/compute/photon), [SQL warehouses](https://learn.microsoft.com/azure/databricks/compute/sql-warehouse/), [Compute policies](https://learn.microsoft.com/azure/databricks/admin/clusters/policies), [Billable usage system table](https://learn.microsoft.com/azure/databricks/admin/system-tables/billing) and [Liquid clustering](https://learn.microsoft.com/azure/databricks/tables/clustering)
- Microsoft Learn: Azure Databricks release notes for [January](https://learn.microsoft.com/azure/databricks/release-notes/product/2026/january), [April](https://learn.microsoft.com/azure/databricks/release-notes/product/2026/april) and [May 2026](https://learn.microsoft.com/azure/databricks/release-notes/product/2026/may)
- Microsoft Learn (Fabric): [Lakehouse or Warehouse decision guide](https://learn.microsoft.com/fabric/fundamentals/decision-guide-lakehouse-warehouse), [Fabric licences and SKUs](https://learn.microsoft.com/fabric/enterprise/licenses), [Throttling and smoothing](https://learn.microsoft.com/fabric/enterprise/throttling), [On-demand billing](https://learn.microsoft.com/fabric/enterprise/on-demand-billing) and [Runtime 2.0](https://learn.microsoft.com/fabric/data-engineering/runtime)
- Microsoft Learn (Fabric): [Mirroring overview](https://learn.microsoft.com/fabric/mirroring/overview), [OneLake shortcuts](https://learn.microsoft.com/fabric/onelake/onelake-shortcuts) and [Migration Assistant for Fabric Data Warehouse](https://learn.microsoft.com/fabric/data-warehouse/migration-assistant)
- Microsoft Azure blog: [FabCon and SQLCon 2026 (March)](https://azure.microsoft.com/en-us/blog/fabcon-and-sqlcon-2026-unifying-databases-and-fabric-on-a-single-data-platform/)
- Apache Iceberg: [Table spec](https://iceberg.apache.org/spec/)
- FinOps Foundation: [FinOps Framework](https://www.finops.org/framework/)
- Ralph Kimball and Margy Ross, *The Data Warehouse Toolkit*, 3rd edition (Wiley, 2013), for dimensional marts in general terms
