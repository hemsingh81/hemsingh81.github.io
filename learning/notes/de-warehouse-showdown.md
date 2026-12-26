---
title: Chapter 6 · Snowflake, Databricks SQL and Fabric: warehouse architecture and tuning
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: Why a $60K/month compute bill came from six ordinary habits, how shared-disk, shared-nothing and Snowflake's multi-cluster shared-data designs differ, how micro-partitions, pruning, clustering keys, zero-copy clones, Time Travel, Snowpipe and dynamic tables work, how to size and suspend Snowflake warehouses and Databricks SQL warehouses with Photon, when to use a Fabric Warehouse or a Lakehouse and how F SKU smoothing and throttling behave, and how to choose between Databricks, Snowflake and Fabric or run them together over Iceberg with one catalog and FinOps for each platform.
---

It was a quiet month. Nothing was launched, nothing was attacked, nothing broke. Then the bill for the data platform comes, almost three times as high as four months before. After this page, you can take such a bill apart line by line. You can also set the first cost controls on Snowflake, Databricks SQL and Microsoft Fabric, and say which platform suits which team.

## Learning objectives

After reading this page, you'll be able to:

- Compare shared-disk, shared-nothing and shared-data designs.
- Explain how pruning makes queries cheaper.
- Choose when to scale up, scale out or suspend.
- Find the first cost controls on each platform.
- Run more than one platform on one copy of the data.

## In short

A cloud warehouse bill is not a hardware bill. It is a meter. It runs whenever compute (processing power) is switched on, multiplied by how much compute you switched on.

- The most useful three words in data engineering are **"suspend when idle"**.
- The most expensive query is the one that reads every file because it could not skip any.

All three platforms in this chapter keep **storage** (cheap, shared, in cloud file storage) separate from **compute** (expensive, can grow and shrink, billed while running):

- **Snowflake** stores tables as **micro-partitions** (small blocks of data, stored by column, that never change) with lowest and highest values recorded for each.
  - Queries run on **virtual warehouses** (compute clusters) that you size and suspend.
  - A **cloud services** layer coordinates everything.
  - Pruning (skipping blocks), clustering keys, zero-copy clones, Time Travel, Snowpipe and dynamic tables are all built on this design.
  - Snowflake details are hedged in this chapter, except its Iceberg, catalog, dynamic table and Snowpipe Streaming dates. Check the current Snowflake docs.
- **Databricks SQL warehouses** run SQL over Delta tables in Unity Catalog with **Photon**, a fast C++ engine that is always on for SQL warehouses. Serverless warehouses start fast and stop when idle. They skip data using Delta file statistics and liquid clustering.
- **Microsoft Fabric** runs a **Warehouse** (full T-SQL, the SQL language of SQL Server, with multi-table transactions) and a **Lakehouse** (Spark first, with a read-only SQL endpoint). Both use the same SQL engine over Delta in OneLake.
  - Fabric bills a shared **F SKU capacity** (a fixed size of compute you buy, F2 to F8192).
  - It **smooths** (spreads) short peaks over time.
  - It **throttles** (rejects or slows work) when you have borrowed too much from the future.

None of them is always "the cheapest". Each is cheap when used the way it was designed, and very expensive when it is not.

In 2026 you do not have to pick only one. Several engines can read one copy of the data through:

- **Iceberg** (an open table format, through UniForm or managed Iceberg in Unity Catalog);
- Snowflake's **catalog-linked databases** and **Horizon** Iceberg REST catalog;
- Fabric **mirroring** (a live copy) and **shortcuts** (links to data elsewhere).

> 🔗 **Deep dive:** For how Delta tables, liquid clustering and UniForm work, see [Chapter 5](#de-delta-streaming). FinOps is cloud cost management. It uses showback (showing teams their cost), chargeback (charging them) and cost per unit. See [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars) in the Enterprise Architecture track. This chapter applies it to warehouse compute only.

## Words you need

| Word | Simple meaning |
|---|---|
| Warehouse | A system, or a compute cluster, for large analysis queries |
| Compute | The processing power that runs queries. You pay while it is on |
| Storage | Where the data files are kept. It is much cheaper than compute |
| Suspend / auto-stop | Turn compute off when it is idle |
| Micro-partition | A small block of a Snowflake table |
| Pruning | Skipping blocks or files that cannot match the query |
| Clustering key | Columns used to keep similar rows close together |
| Spill | Data does not fit in memory, so it is written to disk |
| Clone | A new table made quickly from an existing one |
| Capacity (F SKU) | A fixed size of Fabric compute that you buy |
| Throttling | The platform slows or rejects work because you used too much |
| Credit / DBU | A unit of compute use that you are billed for |
| Catalog | The list of tables, their places and who may use them |
| FinOps | Managing and sharing out cloud costs |

## The 6:00 AM pipeline failure

In this story, no job fails and nobody breaks a rule. One chart is enough to fill the room.

### Month 5, Monday 07:45: the $60K email

It is 07:45 on the first Monday of month 5. The office is still half dark and the coffee machine is warming up. Your laptop makes a sound before you sit down.

Seema, the FinOps analyst, sends one chart to Vikram, Nisha and you. Monthly data platform compute has grown from about $22K to **$60K** in four months (the figures in this story are illustrative). The subject line is "Is this the plan?"

The chart is one line: flat for three months, then rising steeply. Under it Seema has written one sentence: "Nothing failed, nothing was attacked, and I can't tell you who owns half of this." Vikram replies four minutes later: "09:30, my office. Bring the breakdown."

It is not the plan. OmniRetail ended up with three platforms by accident:

- **Azure Databricks**, the lakehouse (lake plus warehouse) that the data engineering team built in months 2 to 4.
- **Snowflake on Azure**, which came with a UK online shop that OmniRetail bought two years ago. The UK finance team runs its month-end close (final accounts) on it and likes it very much.
- **Microsoft Fabric**, bought as an F64 capacity. With it, Anita's reporting (BI) team could publish Power BI reports to the whole company without a licence for each user.

### 09:30: three platforms, three bills, one meeting

You spend the morning with Seema splitting up the $60K. Nothing in it is fraud, and nothing is an outage. Next to the useful work, it is five ordinary defaults and habits. Each one was sensible on the day it was set.

```mermaid
pie title Month 5 compute, about $60K, illustrative
    "Snowflake X-Large warehouse, auto-suspend off" : 14
    "Databricks all-purpose clusters running scheduled jobs" : 17
    "Full scans on fact_sales, pruning fails" : 9
    "Fabric scaled F64 to F128 after throttling" : 8
    "Idle dev SQL warehouses, no auto-stop" : 5
    "Planned, useful work" : 7
```

*Only about $7K of the $60K, about one dollar in nine, was work anyone meant to do. The rest was compute left on, the wrong kind of compute, or compute reading data it did not need.*

### What the review found

**The X-Large that never slept.** In month 3 a UK finance analyst made the month-end warehouse X-Large to finish the close overnight. The analyst also turned auto-suspend off, because "the first query of the morning was slow".

The close finished. The warehouse kept running, 24 hours a day, for two months, mostly idle. Nobody had a resource monitor (a spending limit alarm) on it.

**Interactive clusters doing batch work.** Thirty-one scheduled Databricks jobs ran on **all-purpose** clusters. That is how the notebooks were developed, and "Run as job" picked the existing cluster. All-purpose compute is meant for people working by hand, and usually costs more than jobs compute (check your price list).

Several of those clusters also had auto-termination (stop when idle) set to two hours, so they sat idle between runs.

**The query that could not skip.** The most expensive dashboard query in Databricks SQL filtered `gold.fact_sales` like this:

```sql
WHERE date_format(order_date, 'yyyy-MM') = '2026-10'
```

Putting the column inside a function hides it from the file statistics. So every file in the table was read to answer a question about one month. The same report in Snowflake had a similar problem: a `TO_CHAR(order_date, 'YYYY-MM')` filter that stopped micro-partition pruning.

It refreshed thirty times a day, and each time it read everything.

**Fabric throttling, "fixed" by buying bigger.** On the last working day of month 4, Anita's 7:00 AM dashboard failed with `CapacityLimitExceeded`. Fabric counts overnight Warehouse loads as **background** work and spreads their cost over 24 hours.

These loads had used up so much future capacity that new **interactive** requests (from people) were rejected. The quick fix was to change F64 to F128. It worked, and nobody changed it back.

**Idle development warehouses.** Five Databricks SQL warehouses for development had auto-stop set to the maximum. Two classic (not serverless) warehouses stayed running all weekend.

### Why nobody did anything wrong

You say this before anyone starts to defend themselves.

- The analyst wanted a fast close.
- The engineers used the cluster their notebooks were on.
- The report author wrote the filter that reads most naturally.
- Anita fixed an outage at 07:05 on a month-end morning.

"But I pressed the button for the F128," says Anita.

"You repaired an outage," you say. "And what told you later to change it back?"

She thinks about it. "Nothing did."

That is the finding. Each decision was sensible on its own. **The platforms let each of them build up a bill for weeks without any warning.** There was no budget alert, no policy and no owner for each compute resource.

```mermaid
timeline
    title Month 5, from bill to decision
    section Week 1
        Monday 07.45 : Seema sends the $60K chart
        Monday 09.30 : Bill broken into six parts
        Friday : Quick wins, auto-suspend, job compute, filters fixed
    section Week 2
        Policies : Resource monitors, cluster policies, warehouse auto-stop limits
        Fabric : Capacity back to F64, load windows moved, surge plan
    section Week 3
        Bake-off : Same 40 queries on Databricks SQL, Snowflake and Fabric
    section Week 4
        Decision : One lakehouse, Iceberg for Snowflake, Fabric for BI
```

*The first week cut the monthly cost by more than half, without changing any platform. The decision came later.*

#### The week-1 arithmetic

This is how the quick wins add up, part by part, with the same illustrative figures as the pie chart (thousands of dollars a month):

| Slice | Month 5 | After week 1 | What changed |
|---|---|---|---|
| X-Large that never slept | 14 | 2 | Medium, 60-second auto-suspend, resource monitor |
| All-purpose clusters running jobs | 17 | 8 | Job clusters and serverless jobs compute. The shared clusters had run at the same times, so the cost halved and did not disappear |
| Full scans on `fact_sales` | 9 | 1 | Range filters on the raw column |
| Fabric F128 | 8 | 8 | Not changed until week 2: the loads had to move before scaling back |
| Idle dev SQL warehouses | 5 | 1 | Auto-stop at 10 minutes, classic warehouses moved to serverless |
| Planned, useful work | 7 | 7 | Nothing, which is the point |
| **Total** | **60** | **27** | |

Look at the planned work row: the useful work did not change at all.

### The real question: one platform, two or three?

By Friday of week 1 the quick wins have brought the monthly cost down to about $27K (still illustrative). Then Vikram asks the harder question: "Do we need three warehouses?"

Everyone has a view:

- The Snowflake account manager suggests moving everything to Snowflake.
- The Databricks team suggests closing Snowflake.
- Microsoft suggests Fabric for everything.
- Anita wants T-SQL and Power BI to stay fast.
- The UK finance team does not want to rebuild a close process that works.
- Suresh, the DBA (database administrator), just wants nobody to query his production Azure SQL database ever again.

You have a job for the rest of month 5. Understand how each platform really works. Measure them on OmniRetail's own queries. Then make a decision that still looks right when the next bill arrives.

## Under the hood

Ask two questions about each platform: where does the data lie, and which computers are awake to read it? The second answer is most of the bill.

> [!IMPORTANT]
> Set auto-suspend, auto-stop or pausing first. Compute that is left on costs money without doing work.

### Three ways to build a warehouse: shared-disk, shared-nothing, shared-data

**In plain English:** every warehouse must answer two questions: where does the data live, and which computers read it? Shared-disk, shared-nothing and shared-data are three answers. Each decides what is easy, what is hard, and what you pay for while nobody is watching.

Think of a restaurant company and its kitchens.

- **Shared-disk** is one big food store with many cooks. Every cook can reach every ingredient. But they all wait at the same door, and someone must stop two cooks taking the last tomato at once. More cooks make the queue longer. Old clustered databases work like this: many compute nodes (machines), one shared storage system and a lot of coordination.
- **Shared-nothing** gives each cook a private store with part of the ingredients. Cooks never queue, and more cooks mean more speed, if the work divides evenly. But adding a cook means **dividing all the stores again**. A dish that needs food from two stores means carrying it across the kitchen (a data shuffle). Older MPP (massively parallel processing) warehouses work like this, including Synapse dedicated SQL pools, which spread table rows by a hash of a key.
- **Shared-data** (Snowflake calls its version **multi-cluster shared data**) has one central store of ingredients, cheap and huge. It has as many separate kitchens as you like, each with its own fridge for what it used recently. A new kitchen opens in seconds and does not touch anyone else's ingredients. A head office handles menus, orders and accounts for all of them.

Where the example is wrong: real kitchens do not bill by the second. A shared-data kitchen that nobody closes keeps its gas on all night. It explains the pipes, not the meter.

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

*Shared-nothing ties where data sits to the compute. Shared-data separates them. So compute can appear, grow and disappear without moving data.*

What this means in practice:

| | Shared-disk | Shared-nothing MPP | Shared-data (Snowflake, and lakehouse SQL engines) |
|---|---|---|---|
| Grow compute | Add nodes, more competition for the same things | Add nodes, spread data again | Start another cluster in seconds; no data moves |
| Keep kinds of work apart | Hard | Hard; one cluster serves all | Easy: one warehouse for each kind of work |
| Pay when idle | Yes | Yes, unless paused | No, if suspended |
| Main tuning tool | Locking, caching | Distribution keys, skew (uneven spread) | Pruning, warehouse size, suspend rule |
| Main way it fails | Contention (waiting for each other) | Uneven spread, shuffles | **Compute left running**, reading everything |

That last row is month 5. The shared-data design removes the old problems and adds a new one. Compute is so easy to start that it is also easy to forget.

#### Worked example: three nights of month-end, three ways

The UK close needs about four times its normal compute for three nights a month. This is what that takes in each design (sizes and times are illustrative):

| | Shared-disk | Shared-nothing MPP | Shared-data |
|---|---|---|---|
| Add compute | Add nodes to the cluster | Grow from 4 to 16 nodes | Resume a bigger warehouse for the close |
| What moves | Nothing, but every node now competes for the same storage and locks | Every hash-distributed table is spread again, which can take hours, and again when you shrink | Nothing |
| Other users | Slower, because of contention | Interrupted while data is spread again | Not affected: they are on their own warehouses |
| After the close | Nodes sit idle unless removed | Usually left at 16, because shrinking means spreading data again | Suspends itself, if you let it |

Shared-data wins on every row except the one that hurt OmniRetail: "suspends itself, if you let it".

> **Limit check:** shared-data keeps **compute** apart, not **cost** or **cold reads** (first reads from slow storage). Two warehouses reading the same table do not slow each other down, but both are billed. The first read of a block not yet in cache still comes from cloud storage, which is slower than a local SSD disk. For one steady job that runs at full load all day, elastic (growing and shrinking) compute gives you little. It pays off when the load has sharp peaks.

**Edge cases and exceptions:**

- **Writers still have to coordinate.** Two warehouses may change data (DML) in the same table. The transaction manager puts them in order, so they can wait or clash. Give each table one loading pipeline.
- **Single-row lookups.** A warehouse is built to read large amounts, not to fetch one customer row in 5 milliseconds a thousand times a second. That is a job for an OLTP (transaction) database or a cache, not a bigger warehouse.

Databricks SQL warehouses and the Fabric Warehouse also keep storage and compute apart. Data sits in ADLS or OneLake as Delta, and compute clusters come and go. The rest of this section starts with Snowflake. Its design shows the idea most clearly, and most readers compare with it.

### Snowflake's three layers

> **Watch out!** This track has checked only some facts about Snowflake. These are its availability on Azure, Iceberg tables, Open Catalog and Horizon, catalog-linked databases, Dynamic Tables release dates and Snowpipe Streaming. Everything else about Snowflake below follows Snowflake's public documentation as it is usually described. This includes micro-partition sizes, Time Travel limits, warehouse sizes, scaling rules and edition requirements. It has **not been checked again for this chapter. Check the current Snowflake docs** before you quote any of it.

**In plain English:** Snowflake splits the work into three parts that grow separately. One keeps the data. One is the computers that read it. The third is an always-on brain that knows where everything is and who may see it.

**The everyday example:** a large hotel.

- The basement store rooms are storage.
- The kitchens are warehouses: each can open, close and be any size.
- The front desk is cloud services. It knows every booking, checks every guest's key and tells each kitchen which store room to visit.

The front desk never closes, even when every kitchen is dark. Where the example is wrong: the front desk is not quite free. Snowflake documents that cloud services use is billed only when it is more than a share of daily warehouse use (documented as 10%; check the current docs).

So thousands of tiny metadata (data about data) queries can appear on the bill. For example, a tool that asks for the list of tables every second needs no kitchen, but it keeps the front desk busy.

Snowflake describes its design as three layers:

1. **Database storage.** Tables are stored in Snowflake's own column format in cloud file storage, on Azure for an Azure account. You do not see or manage the files. (Iceberg tables are the exception: their Parquet files and metadata can be in your own storage or, since 2026-06-01, in Snowflake storage.)
2. **Query processing: virtual warehouses.** A warehouse is a cluster of compute nodes that runs queries. Each has a size, its own local cache and its own bill. Warehouses do not share compute, so the ELT (load and change) warehouse cannot slow down the reporting warehouse.
3. **Cloud services.** The always-on brain. It handles login and permissions, the metadata store, the query optimiser, transactions and infrastructure. It knows the lowest and highest value of every column in every micro-partition. This is what makes skipping possible without touching the data.

When a query arrives:

1. cloud services reads it and checks permissions;
2. it uses metadata to work out which micro-partitions can match;
3. it gives that list to a warehouse;
4. the warehouse reads only those blocks, from its local cache when it can.

Follow one real query through the layers. At 07:00 a UK finance analyst runs `SELECT SUM(net_amount_usd) FROM fact_sales WHERE order_date = '2026-11-30'` (counts are illustrative):

1. **Cloud services** checks who the analyst is, confirms the role may read `fact_sales`, and checks the saved results (result cache). There is no match, because the data changed overnight.
2. **Cloud services** reads the metadata: 72,000 micro-partitions in the table, and 60 whose `order_date` range includes 30 November.
3. **The warehouse** (started again automatically if it was suspended) reads those 60, some from its SSD cache and the rest from storage, and adds up one column.
4. **Cloud services** saves the result. So the same query on unchanged data gets the answer without the warehouse.

> **Limit check:** work is kept apart **between** warehouses, not inside one. Forty analysts sharing one warehouse still wait behind each other. Snowflake runs cloud services: you cannot size it, tune it or move it.

**Edge cases and exceptions:**

- **Answers from metadata only.** Snowflake documents that some queries, such as `COUNT(*)` or `MIN` and `MAX` on a column, can be answered from metadata without a warehouse. Do not treat that speed as warehouse speed in a speed test.

### Micro-partitions and pruning

**In plain English:** Snowflake cuts every table into thousands of small, sealed blocks. It writes the lowest and highest value of every column on the outside of each block. A query that can read these labels can skip most blocks without opening them.

Snowflake splits every table into **micro-partitions**: blocks that never change, stored by column, each with a modest amount of data. Snowflake documents about 50 to 500 MB uncompressed (check the current docs). You never define them.

Snowflake creates them in the order data arrives. For each one, it records statistics for each column, including the lowest and highest values.

Think of a filing cabinet where every drawer has a label: "Orders dated 3 Oct to 5 Oct, store IDs 12 to 340". To find orders from 4 October, you open only the drawers whose labels include that date. That is **pruning**. The query profile shows it as "partitions scanned" out of "partitions total".

Where the example is wrong: a person chooses what to write on a real drawer label. Snowflake's labels are the exact lowest and highest values. So one unusual row (a January refund with an old date, loaded in October) makes the whole drawer's label much wider.

```mermaid
flowchart LR
    Q["WHERE order_date = 2026-10-04"] --> CS["Cloud services<br/>reads partition metadata"]
    CS --> P1["MP 1<br/>dates 01 to 03 Oct<br/>skipped"]
    CS --> P2["MP 2<br/>dates 03 to 05 Oct<br/>scanned"]
    CS --> P3["MP 3<br/>dates 04 to 06 Oct<br/>scanned"]
    CS --> P4["MP 4<br/>dates 07 to 09 Oct<br/>skipped"]
    CS --> P5["MP 5<br/>dates 01 Jan to 31 Oct<br/>scanned, badly clustered"]
```

*Pruning works only when a block's range from lowest to highest is narrow. MP 5 holds a wide range, so it cannot be skipped for any date.*

This is the same idea as Delta's file statistics and data skipping in [Chapter 5](#de-delta-streaming). Storing by column also explains why a columnstore index is better than a rowstore for analysis ([Columnstore indexes for analytics](#db-indexing/h-columnstore-indexes-for-analytics) in the Databases track). Pruning fails for the same reasons:

- **A function is put around the filtered column.** `TO_CHAR(order_date, 'YYYY-MM') = '2026-10'` cannot be compared with the lowest and highest `order_date`, so nothing is skipped. Write `order_date >= '2026-10-01' AND order_date < '2026-11-01'` instead. It is the warehouse version of a non-SARGable condition (one that cannot use an index), described in [Non-SARGable predicates](#db-execution-plans/h-non-sargable-predicates) in the Databases track.
- **The data is not in the order of the filter column.** Say `fact_sales` was loaded in random order (for example, loaded again from a hash-partitioned extract). Then every block has every date, every range is wide, and nothing is skipped.
- **The filter is on a column that does not follow load order**, such as `customer_id` on a table loaded by date.
- **Joins with no narrow filter** on the big table. Snowflake can do some filtering during the run, using the small side of a join. But do not depend on it for a fact table filtered only through a dimension (lookup) table.

In month 5, fixing the `TO_CHAR` filter cut the data that report read from every block to about 1 in 36. No new hardware, one line of SQL.

#### Worked example: the 1-in-36 scan

`fact_sales` holds 36 months of orders, loaded day by day. So each month sits in its own group of micro-partitions. Say the table has 72,000 blocks, about 2,000 per month (illustrative).

| | Filter | Partitions scanned | Per day, at 30 refreshes |
|---|---|---|---|
| Before | `TO_CHAR(order_date, 'YYYY-MM') = '2026-10'` | 72,000 of 72,000 | 2,160,000 |
| After | `order_date >= '2026-10-01' AND order_date < '2026-11-01'` | about 2,000 of 72,000 | about 60,000 |

The query's time went into reading, so its credits (billing units) fell about as much as the reading did: to about one thirty-sixth. Same warehouse, same data, same answer.

> **Limit check:** pruning only **skips**. It never **puts data in a new order**. If the data was loaded in the wrong order, no filter, however clever, makes the labels narrower. That needs clustering or a reload. And pruning speeds up reading, not a join that creates huge numbers of rows or a total that spills to disk.

**Edge cases and exceptions:**

- **Late rows.** Returns with old dates, loaded every day, go into today's blocks and make their date ranges wider. A few do no harm. A daily batch slowly weakens pruning for recent months. Load corrections separately, or let clustering tidy them.
- **Wildcards at the start.** `LIKE 'UK-%'` can use the lowest and highest values; `LIKE '%-UK'` cannot.
- **Type mismatches.** Comparing a timestamp column with a date, or a number with text, can force a conversion on the column side. Compare the same types, and check the profile.
- **`OR` across columns.** `order_date = X OR store_id = Y` skips far less than either half alone. Split it into a `UNION ALL` if both halves are narrow.

> **Mini-challenge:** after the fix, the October report reads about 2,000 blocks in the first week of November. By the end of November it reads about 3,800, and nobody has changed the SQL or the warehouse. What changed?
>
> <details><summary>Answer</summary>
>
> November's daily loads included October returns with old dates. Every November block that holds one now has a lowest `order_date` in October. So its label overlaps the October filter and it cannot be skipped. The data, not the query, weakened pruning.
>
> Fixes: load returns into their own table (or their own load run), or set a clustering key on `order_date` so automatic clustering makes the ranges narrow again. Keep watching `partitions_scanned` in the query history.
>
> </details>

### Clustering keys and automatic clustering

**In plain English:** a clustering key tells Snowflake "keep rows with similar values of these columns together". Then the labels on each block stay narrow for the filters people really use.

**The everyday example:** a library where returned books go on the nearest free shelf. For a month it is fine. After a year, every shelf holds every subject.

A clustering key is like hiring a librarian to keep sorting the shelves by subject in the background. Finding books is fast again, and the librarian is paid every day that returns keep coming. Where the example is wrong: the librarian only moves what is out of place.

So a table that rarely changes costs almost nothing to keep tidy once it is clustered.

Natural load order gives good pruning on the date you load by. For other columns you can define a **clustering key**: `ALTER TABLE fact_sales CLUSTER BY (order_date, store_id)`. Snowflake's **automatic clustering** service then reorganises micro-partitions in the background. Rows with similar key values end up together, so the ranges for those columns become narrow.

Three things to know:

- **It costs compute.** Automatic clustering runs on compute that Snowflake manages, and is billed separately. On a table that changes all the time it can keep clustering all the time. Measure before and after.
- **It suits large tables only.** Snowflake advises clustering keys for tables of several terabytes. This is when queries filter on columns that do not follow load order. Small tables prune well enough already.
- **Measure clustering quality** with `SYSTEM$CLUSTERING_INFORMATION`. It reports the average **clustering depth**: how many micro-partitions overlap for one value. Lower is better.

**Worked example.** Store managers run "my store, last month" reports on `fact_sales`. The table is loaded by date, so every block holds all 600 or so stores. A one-store, one-month query can skip by date but not by store: about 2,000 blocks for a month.

With `CLUSTER BY (order_date, store_id)`, blocks inside each month hold only a band of stores, and the same query reads a small part of them. The steps, with illustrative numbers:

1. Before: `SYSTEM$CLUSTERING_INFORMATION` on `(order_date, store_id)` reports an average depth of about 180. The store report reads about 2,000 blocks.
2. Turn on the key and let automatic clustering run for a few days.
3. After: depth about 6. The report reads a couple of hundred.
4. Compare the query credits you save with the clustering credits you spend. (Snowflake reports them in an account usage view for automatic clustering; check the docs.) Keep the key only if the first number is bigger.

> **Limit check:** clustering is worth it only when three things are true together. It's a large table, queries filter on the key, and the table does not change so fast that clustering never catches up. If one is missing, you are paying a librarian to tidy shelves that nobody visits.

**Edge cases and exceptions:**

- **Very many different values.** Clustering on `order_ts` to the millisecond, or on `order_id`, costs a lot to keep up for little gain. Cluster on an expression such as `TO_DATE(order_ts)` instead. Filters on `order_ts` still skip blocks, because its ranges become narrow too.
- **Key order.** For keys with several columns, Snowflake advises ordering from fewer different values to more (check the current docs). So put date before store, not the other way round.
- **Big backfills.** Loading three years of history again can cause a large burst of clustering. Snowflake lets you pause and restart clustering per table. Do the backfill in key order and restart afterwards.

Compare this with Databricks. **Liquid clustering** with `CLUSTER BY AUTO` does the same job on Delta and Iceberg tables. It picks keys from the query history, and predictive optimization keeps it up.

The idea is the same: keep similar rows together, so that file or block statistics are narrow. Neither is free. Both pay for themselves only when queries filter on the keys.

### Zero-copy clone

**In plain English:** a clone is a new name for the same data. It costs nothing until someone changes something. Then only the changed blocks are stored twice.

**The everyday example:** you do not photocopy a 600-page recipe book for a second cook. You give them the same book and a pad of sticky notes. Their changes go on their notes, and the first cook never sees them.

Where the example is wrong: if the first cook throws the book away, the pages the second cook still uses are not destroyed. They stay, and keep costing storage, for as long as any clone needs them.

`CREATE TABLE fact_sales_test CLONE fact_sales` (or `CREATE DATABASE omni_dev CLONE omni_prod`) creates a new object that **points at the same micro-partitions** as the original. No data is copied. So it finishes quickly at any size, and adds no storage until one side changes.

When either side updates rows, new micro-partitions are written for that side only.

"A full copy of production, every morning?" asks Rahul. "And Seema agreed to that?"

"It isn't a copy," says Seema. "I only pay for what you change in it."

This is Snowflake's best feature for engineering work. Every morning the UK team clones production into a test database, runs the month-end close on real data, and deletes the clone. With Time Travel, you can also clone a table **as it was** an hour ago: `CLONE fact_sales AT (OFFSET => -3600)`.

The Delta versions are `SHALLOW CLONE` (copies only metadata, but VACUUM on the source can break it) and `DEEP CLONE` (copies the data). Snowflake's clone is safer than a shallow clone, because Snowflake decides when shared micro-partitions can be deleted, not you.

**Worked example.** At 06:00 the UK team clones a 2 TB production database (illustrative). Extra storage: zero. The test close rewrites November's general ledger rows, about 40 GB of micro-partitions.

Extra storage: 40 GB. At 18:00 they drop the clone. Those 40 GB then stay until the clone's Time Travel retention period ends.

This is why the test database is created with a short retention.

> **Limit check:** a clone copies data and structure. It does not make anything safe. Permissions, pipes, stages and streams each have their own clone rules (see Snowflake's page on cloning in Sources). A clone of production also takes production's personal data into a test environment. Check that masking and row access rules come with it before anyone with test access queries it.

**Edge cases and exceptions:**

- **Old clones grow apart.** After a month of updates on both sides, the "free" clone holds much of the table twice. Make test clones new every day. Do not keep one for three months.
- **Cloning a past time** works only inside the Time Travel retention period. If you ask for an older time, the statement fails.

### Time Travel and Fail-safe

**In plain English:** Time Travel lets you see, copy or restore a table as it was a short time ago. Fail-safe is a further, last-chance period that only Snowflake can use.

**The everyday example:** your rubbish bin and the city waste store. For a few days you can take anything back from your own bin (Time Travel). After that it goes to a locked store for a week. Only city staff can get it out, if you ask, with no promise (Fail-safe). Then it is gone.

Snowflake keeps old micro-partitions for a **retention period** after they are replaced or deleted. It is set by `DATA_RETENTION_TIME_IN_DAYS` at account, database, schema or table level. During that time you can:

- query a past state: `SELECT … FROM fact_sales AT (TIMESTAMP => '…')` or `BEFORE (STATEMENT => '<query id>')`;
- clone a past state;
- `UNDROP` (bring back) a dropped table, schema or database.

Snowflake documents a default of 1 day and a maximum of 90 days on higher editions. After that comes a **Fail-safe** period (documented as 7 days for permanent tables), when only Snowflake support can recover data.

Transient and temporary (short-lived) tables have shorter or no retention and no Fail-safe. Check the current docs for your edition.

The trade-off is the same as Delta's two clocks. Rekha would like the 90 days everywhere. "For example, somebody deletes rows on Friday evening, and we see it on Monday. With one day, that's too late."

"True for the ledger," says Seema. "But longer retention keeps every replaced micro-partition. A table that is updated a lot pays for its history in storage." So they decide it table by table.

The lesson from Chapter 5's audit also applies: **Time Travel is an undo button**. For a quarter close copy that can be audited, clone the table at period end and keep the clone.

**Worked example: the Tuesday drop.** At 16:10 a UK finance analyst runs a clean-up script on the wrong database and drops `CORE.JOURNAL_ADJUSTMENTS`. Production has 7 days of retention (illustrative). At 16:25 `UNDROP TABLE` brings it back with every row and its history. Two things decide whether that works:

- it must still be inside retention;
- nobody may have created a new, empty table with the same name in the meantime. Snowflake documents that `UNDROP` fails if the name is taken (rename the new one first).

> **Limit check:** Time Travel lives in the same account, under the same administrators, and it ends. It is an undo button for honest mistakes. It is not a backup against a region-wide failure or a stolen administrator account. Replication (copying) to another account and period-end clones do those jobs.

**Edge cases and exceptions:**

- **Lowering retention** on a table removes history older than the new period from Time Travel at once. You cannot get it back yourself. Change retention on purpose, never as a quick storage saving on a busy day.
- **Transient and temporary tables** have little or no retention and no Fail-safe. They are good for staging (temporary work areas), never for the general ledger.

> **Mini-challenge:** choose Time Travel, a clone or Fail-safe for each case. (a) An analyst deleted November's rows 20 minutes ago. (b) An auditor will ask, 18 months from now, for the ledger as it was at 31 December. (c) A table with 1-day retention was dropped 10 days ago.
>
> <details><summary>Answer</summary>
>
> (a) Time Travel: add the rows back from `BEFORE (STATEMENT => …)`, or clone the table as it was. (b) A clone taken at period end and kept, because 18 months is longer than any retention. (c) Nothing you can do yourself, and probably nothing at all. Time Travel ended after day 1, and the 7-day Fail-safe after it ended around day 8. Day 10 is past both. This is why retention is set for each table, on purpose.
>
> </details>

### Snowpipe: continuous loading from Azure Blob through Event Grid

**In plain English:** Snowpipe is a loader that wakes up when a file arrives, loads it and goes back to sleep. So you do not keep a warehouse running just to watch a folder.

**The everyday example:** a post room with a doorbell. A clerk does not check the post box every hour. The box rings when a letter arrives.

A temporary worker comes, files it and leaves. You pay for the worker's time, not for a clerk who sits and waits. Where the example is wrong: the worker keeps a list of letters already filed.

So a letter sent again with the same name is ignored, even if its contents changed.

Batch `COPY INTO` needs a running warehouse and a schedule. **Snowpipe** loads files as they arrive, on serverless compute that Snowflake manages, billed separately from your warehouses. On Azure it is started by storage events:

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

*Started by events, with no warehouse running and no schedule. The storage queue keeps Azure and Snowflake independent.*

The parts, in outline (check the current docs for exact parameters):

- An **Event Grid** subscription on the storage account sends `BlobCreated` events (a new file arrived) for the export container to an **Azure Storage queue**.
- A Snowflake **notification integration** (a connection setting) of type queue points at that queue. When you give consent, it creates a Snowflake service principal (app identity) in your Entra tenant (your company's directory). You give it the **Storage Queue Data Contributor** role on the queue. No keys, the same idea as [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings).
- A Snowflake **storage integration** does the same for reading the files (**Storage Blob Data Reader** on the container). An external **stage** (a pointer to a file location) reaches the container through it.
- A **pipe** with `AUTO_INGEST = TRUE` holds a `COPY INTO` statement.

Snowpipe records what it has loaded, so the same file is not loaded twice. It does not promise the order of files.

> **Why a Storage queue, and not Service Bus?** The message says only "a new file is here". It's far below the 64 KB limit of a Storage queue, and a repeat does no harm, because Snowpipe remembers its files. Service Bus adds sessions, topics and an automatic dead-letter queue, and nobody needs them here. **I'd change when** a lost or doubled message costs money, or the order of messages matters. [Duel in detail](#why-messaging/h-service-bus-or-storage-queues)

For loading row by row, **Snowpipe Streaming** writes rows through an SDK (code library) or REST API without files. Its high-performance design became GA (generally available) on Azure on 2025-11-05. Snowflake documents up to 10 GB/s per table, and data usually ready to query in under 10 seconds.

It needs the new SDKs or REST API and a PIPE object.

**Worked example.** The first UK export wrote one 2 MB Parquet file for each store every 15 minutes. That is about 120 files per run and 11,520 a day. Putting each run into one file of about 240 MB gives 96 files a day for the same data.

That is 120 times fewer events, notifications and file opens, with the same 15-minute freshness (illustrative figures). Snowflake advises files of roughly 100 to 250 MB compressed (check the current docs). Also check how Snowpipe is billed now, because many small files have in the past cost more per byte.

> **Limit check:** Snowpipe is near real time, not real time, and it keeps no order across files. If rows must be queryable within seconds, or in strict order, use Snowpipe Streaming. Or put a sequence number in the data and sort it in silver.

**Edge cases and exceptions:**

- **Files that arrived before the pipe existed**, or while the Event Grid subscription was broken, never sent an event that the pipe saw. `ALTER PIPE … REFRESH` can queue files added recently (Snowflake documents a 7-day limit; check the docs).
- **A new file with an old name** is skipped as "already loaded". Give files unique names with a time or sequence number.
- **The load record expires** (documented as 14 days for Snowpipe; check the docs). So a file sent again after that can load twice. Remove duplicate rows in silver anyway: the same row can arrive in two different files.

### Snowpipe, streams and tasks that fail quietly

Continuous loading can lose data or fall behind while every screen looks green. Each part needs its own check.

**Missed files.** Snowpipe only loads files that it hears about. A file must raise the right storage event, pass the Event Grid filters and match the pipe's path. A renamed file or folder raises no new-file event, and a filtered file leaves no error in load history. So once a day, compare the files in the container with the files that were loaded, and alert on the difference. Set up dead-lettering (saving events that couldn't be delivered) too.

**Offsets in Snowpipe Streaming.** For data that must arrive within seconds, send rows directly instead of building files. Each channel can store an **offset token**, your own note of how far you got. Snowflake keeps it but doesn't remove duplicates for you. After a restart, read the token and start the source from there, not only from an older checkpoint. Keep the partition and position in each row, so duplicates can be found. Measure the delay from event to query yourself.

**Stream position and staleness.** A stream stores a read position, not data. The position moves when a transaction that changes data using the stream commits. So two separate inserts from one stream don't see the same rows: the second finds almost nothing. Put both in one explicit transaction, or use one multi-table insert. A stream left unread for longer than the kept history becomes **stale** and must be recreated. Watch `stale_after` in `SHOW STREAMS`.

**Task graphs.** Tasks linked in order run as one unit. By default, a new run doesn't start while the last is still busy, so a slow step causes skipped runs. Add `WHEN SYSTEM$STREAM_HAS_DATA('...')` to avoid starting a warehouse for nothing. Split slow branches into their own graph, and check `TASK_HISTORY` for skips and late starts.

### Dynamic tables

**In plain English:** you write the `SELECT` and say how old the answer may be. Snowflake decides when and how to refresh it.

**The everyday example:** a bakery promises that bread on the shelf is never more than an hour old. The baker decides when to bake. If the recipe allows, they bake a few loaves to top up (incremental).

If not, they bake the whole shelf again (full refresh). If they promise "never more than a minute old", the oven never cools.

A **dynamic table** is a table defined by a query plus a **target lag** (how far behind it may be). For example: "keep `daily_store_sales` no more than 15 minutes behind its sources". Snowflake works out which dynamic tables depend on each other.

It schedules refreshes on the warehouse you name. It refreshes only the changes when the query allows, or everything when it does not.

Dynamic tables became GA on 2024-04-29. In 2026 Snowflake added GA features, including **adaptive refresh mode** (2026-07-30) and **custom incremental** dynamic tables (2026-07-27).

They do the same job as Databricks **materialized views and streaming tables** in Lakeflow pipelines, and Fabric **materialized lake views**. You declare the result and how fresh it must be, and the engine handles refreshing.

The cost trap is the same too. A query that cannot refresh only the changes computes everything again at every interval. A 1-minute target lag on a full-refresh dynamic table over a large fact table is a warehouse that never suspends.

**Worked example.** `FINANCE.DAILY_STORE_SALES` (blueprint 5) has a 30-minute target lag on `WH_TRANSFORM`, which suspends after 60 idle seconds.

- That is at least 48 refreshes a day.
- Each incremental refresh might take 5 seconds.
- But each restart is billed for at least a minute, plus the idle minute before it suspends.
- So each refresh uses about 2 minutes of warehouse. That is about 96 minutes a day for 4 minutes of work (illustrative).

At a 1-minute lag the gaps are shorter than the auto-suspend time, and the warehouse runs all day.

> **Limit check:** target lag is an aim, not a promise. If a refresh takes longer than the lag, or waits behind other work on the warehouse, the table falls behind. Snowflake reports this and does not stop. Dynamic tables in one chain refresh in step. Two unrelated ones with different lags can disagree for a while.

**Edge cases and exceptions:**

- **Full refresh with no warning.** With `REFRESH_MODE = AUTO`, a query that cannot refresh only the changes refreshes everything, and says nothing. Set `INCREMENTAL` on big tables. Then you see the problem when you create the table, not on the bill.
- **Middle tables** can use a target lag of `DOWNSTREAM`. They then refresh only when a table that depends on them needs it.
- **Share the warehouse.** Several dynamic tables on one transform warehouse let their refreshes share each paid start-up minute.

### Warehouse sizing, auto-suspend and multi-cluster policies

**In plain English:** three settings decide what a warehouse costs. These are how big it is, how many copies of it may run at once, and how quickly it switches off when idle.

**The everyday example:** size is the size of the bus. Multi-cluster is the number of buses. Auto-suspend is parking the bus when there is nobody to carry.

A very large bus moves one big school group in one trip. But forty passengers at forty stops need more buses, not a bigger one. Where the example is wrong: a parked warehouse also forgets its cache.

So the first passenger after parking waits for a cold engine.

A Snowflake **virtual warehouse** has a size like clothing. Snowflake documents that each step up (X-Small, Small, Medium, Large, X-Large and above) roughly doubles the compute and the credits used per hour. Billing is per second, with a minimum of one minute each time a warehouse starts.

Check the current docs for the exact list of sizes and billing rules.

Three controls decide most of the bill:

- **Size** (scale **up**, a bigger machine group) helps one large or complex query: bigger joins, less spill. The query profile shows spill to local or remote storage when a warehouse is too small. If a warehouse is not spilling and queries are not waiting, doubling its size mostly doubles the bill.
- **Multi-cluster** (scale **out**, more clusters) helps many users at once, for example at 9:00 AM. It has a minimum and a maximum number of clusters and adds clusters when queries start to wait. Snowflake documents two **scaling policies**: **Standard**, which starts clusters quickly to avoid waiting, and **Economy**, which waits until there is enough work to keep a new cluster busy. Multi-cluster warehouses need a higher Snowflake edition; check yours.
- **Auto-suspend and auto-resume.** A warehouse stops after a set idle time and starts again at the next query. Stopping clears the local cache, so the next query is slower. For reporting warehouses a short time (around a minute) is usually right. For ELT warehouses, suspend right after the batch.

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

*Billing runs in every state except Suspended. Month 5's X-Large stayed in Running for two months, because the way back to Suspended had been removed.*

**Resource monitors** set a limit of credits for a warehouse or the account, with actions at set points: notify at 80 %, suspend at 100 %. This is the Snowflake safety rail that was missing in month 5.

**Worked example: what "auto-suspend off" cost.**

- If X-Small is 1 credit an hour and each size doubles (as documented; check the docs), X-Large is 16 credits an hour.
- The close itself needed about 4 hours on 5 nights a month: 16 × 4 × 5 = 320 credits.
- Running all month: 16 × 24 × 30 = 11,520 credits.

So about 97% of the credits paid for an idle warehouse (task hours are illustrative).

> **Limit check:** a bigger size helps only while the work splits evenly across more nodes. A skewed join or one huge partition stops gaining long before X-Large. Extra clusters help only **waiting** queries. One slow query is not faster because a second cluster exists.

**Edge cases and exceptions:**

- **Changing size during a problem.** Snowflake documents that queries already running finish at the old size. Only new and waiting queries use the new size. A resize does not save the slow query that is already running.
- **The one-minute minimum.** A warehouse restarted 500 times a day for one-second queries is billed for at least 500 minutes. Group the work, or let the result cache answer.
- **Minimum clusters equal to maximum** runs every cluster all the time. That is right for a fixed, known peak, and wasteful otherwise.

> **Mini-challenge:** at 09:00 the reporting warehouse shows 40 queries waiting, and each query, once it starts, runs in 3 seconds with no spill. At 02:00 the ELT warehouse runs one 90-minute transformation that spills heavily to remote storage. What do you change on each warehouse?
>
> <details><summary>Answer</summary>
>
> The reporting warehouse has a problem of **many users**, not size: queries are fast once they run. Scale **out** (raise the maximum number of clusters, keep the size). Extra clusters take the 09:00 peak and then disappear.
>
> The ELT warehouse has a **size** problem. One big query that spills does not have enough memory. Scale **up** for that job only, and suspend straight after it.
>
> Doubling the reporting warehouse's size, or adding clusters to the ELT warehouse, would mostly double the bill.
>
> </details>


> **Key idea:** "Scale up for complex queries, scale out for many users, suspend for everything else" works on all three platforms. In Databricks SQL the settings are warehouse size, minimum and maximum clusters, and auto-stop. In Fabric the setting is capacity size. Its version of "suspend" is pausing the capacity, or keeping background work away from the busy time for people.

### Which Snowflake costs your limits don't stop

A safety setting protects you only from the thing it measures. OmniRetail can have a monitor on every warehouse and still get a surprising bill.

**Serverless features.** Resource monitors watch warehouses only. Automatic clustering, Snowpipe, search optimisation, serverless tasks and materialized view upkeep run on compute that Snowflake manages. They bill separately, and their cost grows with how much the data changes. Use budgets and the metering history views to watch them, and review each feature that is switched on for a busy table.

**Runaway queries.** A monitor that only notifies stops nothing. `SUSPEND` lets running queries finish, while `SUSPEND_IMMEDIATE` cancels them. The stronger guard against one bad join is `STATEMENT_TIMEOUT_IN_SECONDS`. Its default is 172,800 seconds (2 days), so set it far lower on analyst warehouses. Allow a longer value only on the warehouse that runs known long loads. Test it with a query that runs past the limit.

**Acceleration or separation.** Two different problems look alike. If rare huge scans push short dashboard queries into a queue, give the scans their own warehouse. If one scan is simply slow, the query acceleration service can lend serverless compute to it. It suits large scans with selective filters or summaries, and large inserts. It doesn't speed up the joins or sorts that follow. Check which queries are eligible before you pay for it, then compare run time and credits.

**Churn storage.** A micro-partition is never edited. Changing one row writes the whole block again, and the old block stays in Time Travel and Fail-safe, which you pay for. So count the blocks touched, not the rows. A frequent `MERGE` that changes a few scattered rows can rewrite most of a large balance table every time. Merge less often, keep changing columns in a small narrow table, or keep shorter retention where recovery allows. A transient table avoids Fail-safe, but gives up that protection. Watch the storage metrics of the table for retained bytes.

### Databricks SQL warehouses and Photon

**In plain English:** a SQL warehouse is a place to run SQL that switches itself off. Photon is the engine inside it that works on columns in batches, not row by row.

**The everyday example:** Photon is a better engine in the same delivery van. On the motorway (big reads and joins) the van is much quicker. On a trip around the corner (a one-second query) the engine hardly matters.

And if the van must stop at every house in the street (no pruning), a better engine only lets you stop at each house a bit faster.

A **Databricks SQL warehouse** is a compute resource only for SQL: reporting tools, dashboards, dbt models (a SQL transformation tool) and one-off queries over Unity Catalog tables. It does the same job as a Snowflake virtual warehouse.

The difference: the data stays in your own ADLS account as Delta (or Iceberg), not in the vendor's own format.

The controls match almost one to one:

| Concern | Snowflake warehouse | Databricks SQL warehouse |
|---|---|---|
| Size of one cluster | T-shirt size | T-shirt size, up to 5X-Large (512 workers, Public Preview since 2026-04-28) |
| Many users | Multi-cluster, min and max, scaling policy | Min and max clusters, grown when queries wait |
| Idle cost | Auto-suspend | Auto-stop |
| Queries that run away | Statement timeout (time limit), resource monitors | Warehouse-level statement timeouts (GA 2026-11-20), budget policies |
| Pruning | Micro-partition metadata, clustering keys | Delta file statistics, liquid clustering, `CLUSTER BY AUTO` |
| Engine | Snowflake's engine | **Photon**, always on |

Databricks offers serverless, pro and classic warehouse types.

- **Serverless** warehouses run in Databricks' account, start quickly and are the advised default.
- **Pro** and **classic** run in your subscription and take longer to start. So teams leave them running. For example, a developer doesn't want to wait on Monday and lets the warehouse run on Friday evening. This is how month 5's development warehouses stayed on all weekend.

(Check the current docs for which types are available in your region.) Since 2026-01-30, **serverless workspaces** are GA, already set up with serverless compute and default storage.

**Photon** is Databricks' own engine written in C++. It is vectorized (works on a batch of values at once). Catalyst, Spark's optimiser, still plans the query. Photon runs the steps it supports, processing columns in batches that suit modern CPUs, and hands anything it cannot run back to the normal Spark engine. Facts to know:

- Photon is **always on** for SQL warehouses, serverless compute and serverless pipelines. On classic compute it is on by default on screen. Through the API you must set `runtime_engine = PHOTON` yourself. This is how job clusters made by script run without it, unnoticed.
- It does not speed up **UDFs** (your own functions), the **RDD** or **Dataset** APIs (older Spark interfaces), or **stateful streaming** (streaming that remembers earlier data).
- It gives no gain for queries that run in under about **2 seconds**. The gain is on large reads, joins and totals.
- **Predictive I/O** and **dynamic file pruning** (skipping files during the run) in MERGE, UPDATE and DELETE need Photon.

"Then we switch on the fast engine, and the dashboard gets cheap," says Vikram.

"It was on the whole time," says Nisha. "It read every file, only faster." Photon does not fix the `date_format(order_date, 'yyyy-MM')` filter. Fix pruning first, then the engine.

In numbers: each of the 30 daily refreshes read all 3 TB of `fact_sales`, about 90 TB a day. After the range filter each one read about 80 GB. Photon made those 80 GB faster.

It could never have made 3 TB cheap. (How Photon fits into Spark's work is covered in [Chapter 4's Photon section](#de-spark-internals/h-photon).)

> **Limit check:** Photon speeds up the processing. It does not remove reading you did not need, or speed up code it cannot run. A pipeline with a Python UDF in its busiest part falls back to the Spark engine for that step and keeps most of its old speed. On classic compute, Photon is usually billed at a different DBU rate. Check your price list before you turn it on everywhere.

**Edge cases and exceptions:**

- **Waiting, not slowness.** If query history shows long waiting times, raise the maximum number of clusters. Do not make the size bigger.
- **Queries that run away.** Use a warehouse-level statement timeout (GA 2026-11-20). It stops an accidental cross join (every row with every row) at, say, 30 minutes (illustrative), not when the bill arrives.
- **Partly Photon.** The query profile shows which steps ran in Photon. A step without Photon in the middle of a busy query is the place to look.

This is how a dashboard query really runs on a serverless SQL warehouse, step by step:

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

*Permissions, skipping data and running are three separate steps. Month 5's expensive dashboard failed at the second.*

### Caches: why the second query is cheaper

**In plain English:** a cache is a copy kept close, so you do not fetch or compute it again. Warehouses keep two kinds: answers they have already given, and data they have read recently.

**The everyday example:** a restaurant kitchen. Table 7 orders exactly what table 3 had, and nothing in the food store has changed. So the kitchen sends the same plate again without cooking (result cache).

Chopped onions within reach are the local data cache. When the kitchen closes for the night, they are thrown away. Where the example is wrong: Snowflake keeps the "same plate" at head office, not in the kitchen. So it survives the kitchen closing.

All three platforms cache at more than one level, and caching changes what "idle" costs you.

- **Result caches.** Snowflake and Databricks SQL can return the result of the same query without running it again, if the data has not changed. Snowflake documents its result cache as part of the cloud services layer, so it can answer even when the warehouse is suspended. Check the current docs for how long each platform keeps results.
- **Local data caches.** A Snowflake warehouse keeps recently read micro-partitions on local SSD. A Databricks SQL warehouse keeps recently read Parquet data on local disk. Both are lost when the warehouse suspends or stops. This is the real trade-off of auto-suspend. A 60-second suspend saves money but makes the next query slower. A 30-minute suspend keeps the cache warm and you pay for it.
- **Fabric** caches in its SQL engine and in Power BI's Direct Lake. Direct Lake loads column data into memory when needed, and keeps it while the semantic model (the reporting data model) stays warm.

The month 5 UK analyst turned auto-suspend off because "the first query of the morning was slow". The cause was the empty cache, not the warehouse size. A warm-up query at 06:55, on a warehouse that suspends at 08:00, would have cost a few minutes, not two months.

Why did the result cache not save the dashboard that ran 30 times a day? Because gold is refreshed every hour. So most refreshes saw changed data and had to run again. Result caches help repeated questions over unchanged data. Pruning helps everything else.

> **Limit check:** some things make a new query. These are any change to the table, a different fixed value in the `WHERE` clause, or a function that changes its answer each time. Data caches help only while the warehouse is on. That is exactly the time you are paying for.

**Edge cases and exceptions:**

- **Speed tests mislead when the cache is warm.** Repeated runs come back from the result cache in milliseconds. Turn it off for timing runs (Snowflake's `USE_CACHED_RESULT` session setting; Databricks SQL has a similar setting; check the docs).
- **The morning rush.** The first query after the 05:00 load pays for everyone. Schedule a refresh at 06:50 that warms both caches before people arrive at 07:00. The general theory is in [System Design · Ch 6 · Distributed caching — Invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part).


### All-purpose compute vs jobs compute

**In plain English:** Databricks sells one kind of compute for people who are exploring, and another for machines that run on a schedule. If you use the wrong one, you pay the people rate for machine work.

**The everyday example:** an all-purpose cluster is a rented car kept at home all week in case anyone needs it. Jobs compute is a taxi booked for each trip. For the nightly 02:00 airport trip, the taxi wins, and nobody forgets to give it back.

Where the example is wrong: a classic job cluster takes minutes to arrive. For many tiny jobs the waiting adds up. Serverless jobs compute makes the wait shorter.

The largest part of month 5 was not a warehouse at all. It was **all-purpose clusters** running scheduled jobs.

| | All-purpose compute | Jobs compute (classic or serverless) |
|---|---|---|
| Meant for | Interactive notebooks, exploring | Scheduled and triggered production jobs |
| Lifetime | Until stopped, or stopped when idle | Created for the run, gone after it |
| Sharing | Many users and notebooks | One job run |
| Pricing | Usually priced above jobs compute; check your price list | The production default |

The fix was simple. Every Lakeflow job gets a **job cluster** or **serverless jobs compute**. A **cluster policy** stops anyone attaching a scheduled job to an all-purpose cluster. Chapter 4 covered sizing and tuning that compute. This chapter only says "use the right kind".

**Worked example.** A 20-minute nightly job runs on an all-purpose cluster that stops after 2 idle hours. You are billed for 20 minutes of work plus up to 120 minutes of idling, at the higher rate.

On a job cluster you pay for the 20 minutes plus start-up. Several jobs shared each all-purpose cluster, so their idle periods overlapped. This is why the cost halved and did not fall seven times (illustrative).

> **Limit check:** jobs compute is not automatically cheap. A job cluster sized for the biggest night of the month runs at that size every night. Very frequent short jobs may cost more in start-up than in work.

**Edge cases and exceptions:**

- **Jobs with many tasks** can share one job cluster across tasks. Then ten tasks do not pay for ten start-ups.
- **Old jobs that already break the rule.** A policy applies when clusters are created. It does not move jobs already attached to all-purpose clusters. Find them with the billing query in blueprint 7.

> 🔗 **Deep dive:** how Spark itself uses that compute (executors, shuffles, skew, spill) is in [Chapter 4](#de-spark-internals). The Azure-wide ways to save (commitments, scale-to-zero, Spot) are in [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero) in the Azure Infrastructure track.

### Fabric Warehouse vs Fabric Lakehouse

**In plain English:** both items keep the same kind of files in the same lake. You write the Lakehouse with Spark and read it with SQL. You write and read the Warehouse with T-SQL, and it can change several tables in one all-or-nothing step.

**The everyday example:** two rooms in one building. The Lakehouse is the workshop, with power tools (Spark) and a viewing window (the read-only SQL endpoint). The Warehouse is the accounts office. There, clerks can update three account books together, and either every entry is kept or none is.

Fabric gives you two SQL-style items over OneLake. Both store **Delta** in OneLake and use the **same SQL engine**.

"Same files, same engine," says Anita. "Then why do I have to choose?"

"Because of what you may do with them," says Nisha. "Do your people write with T-SQL, or do they only read with it?" Look at the row "SQL access" first.

| | Fabric Lakehouse | Fabric Warehouse |
|---|---|---|
| Primary language | Spark (Python, Scala, Spark SQL, R) | T-SQL |
| Writes | Spark, pipelines, dataflows, shortcuts | Full T-SQL data changes (DML) and table definitions (DDL), `COPY INTO`, CTAS (create table from a query), pipelines, dataflows |
| SQL access | **SQL analytics endpoint: read-only** (queries only, DQL, plus views and table functions) | Full query, change and definition (DQL, DML, DDL) |
| Transactions | Per table, through Delta | **ACID (all or nothing) transactions across many tables** |
| Unstructured files (images, documents) | Yes | No |
| Microsoft's rule | Spark developers, unstructured data, or unsure | T-SQL developers, multi-table transactions |

Fabric Spark writes **V-Order** Parquet by default. This is a way of writing files that makes reading faster in every Fabric engine. It includes Power BI's **Direct Lake** mode, which reads Delta from OneLake directly without importing it (Direct Lake on OneLake became GA in March 2026).

The Fabric Warehouse has no indexes to tune and uses Entra login only. For moving from Synapse dedicated pools, Microsoft's **Migration Assistant for Fabric Data Warehouse** moves schema and code. Synapse itself is not retired, but stays on Spark 3.5.

For OmniRetail the split is simple. Gold data is built in Databricks. Anita's team builds finance and product sales marts (small reporting data sets) in a **Fabric Warehouse** with T-SQL. They know T-SQL, and the marts need transactions across many tables when loading. Power BI reads them with Direct Lake.

**Worked example.** Blueprint 9 deletes November from the mart, adds the new November rows and updates the load log, all in one transaction. If the insert fails halfway, everything is undone, and Power BI never sees an empty November.

In a Lakehouse each table commits on its own. So there is a moment when the mart is new but the log still shows the old state.

> **Limit check:** transactions across tables cover the tables of that Warehouse. Do not assume they reach other items or engines (check the current docs for rules across items). And remember that the Warehouse runs T-SQL only.

**Edge cases and exceptions:**

- **The endpoint can be behind.** After Spark writes to a Lakehouse, the SQL analytics endpoint's metadata can take a while to catch up. Microsoft documents a delay (check the docs). Do not let a query that depends on the data run the moment the Spark job ends.
- **Write conflicts.** Transactions running at the same time on one Warehouse table can clash, and one fails. Run the loads for each table one after another.

> **Mini-challenge:** a data scientist wants to bring in raw JSON and clean it in Python. Finance wants to post corrections to three mart tables so that they all appear together. Which item for each?
>
> <details><summary>Answer</summary>
>
> The JSON and Python work goes to a **Lakehouse**: files of any shape and Spark are its job. The corrections go to a **Warehouse**: one T-SQL transaction across three tables. Both live in OneLake, so the Warehouse can still read the cleaned Lakehouse tables.
>
> </details>

### Fabric capacity: F SKUs, bursting, smoothing and throttling

**In plain English:** a Fabric capacity is a fixed amount of compute rented by the second. Fabric lets you go over it for a while, and pays back the extra from your quiet times. If you stay over too long, it starts to refuse work.

Fabric does not bill per warehouse. You buy a **capacity**, called an F SKU. Every kind of work in the workspaces on it (Spark, Warehouse, pipelines, Power BI, Real-Time Intelligence) uses **capacity units (CUs)** from it.

- F SKUs are F2, F4, F8 and so on, doubling up to **F8192**. The number is the count of CUs. A trial capacity is an F4 or an F64. From F64 upwards, users with a free licence can view Power BI content. Below that, viewers need Pro or PPU (paid user licences).
- F SKUs are bought through Azure, billed per second with a minimum of one minute, and can be **paused**. Reservations (paying ahead for a lower price) are optional.

Think of the capacity as the electricity supply to a house, with a smart meter that lets you borrow.

- Running the oven, the washing machine and the heater together can use more than your supply for a while (**bursting**).
- The meter then spreads that extra use over the next hours (**smoothing**). So a ten-minute peak does not cut the power.
- If you keep borrowing, the future fills up with debt.
- In the end the meter refuses to start new machines (**throttling**) until quiet times have paid off the debt (**burndown**).

Where the example is wrong: the debt is paid back with quiet time, not money. The exceptions: you pause the capacity (which bills the debt at once) or you turn on overage (paying extra).

The rules that matter:

- **Interactive** work, such as Power BI queries, is smoothed over at least 5 and up to 64 minutes.
- **Background** work, such as Warehouse loads, Spark jobs, pipelines and refreshes, is smoothed over **24 hours**. Almost all Warehouse work counts as background.
- Use is measured in periods of 30 seconds (timepoints), 2,880 a day.

Throttling depends on how much **future** capacity you have already used:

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

*Jobs already running are never slowed or stopped. The 07:00 dashboard failed because it was a new interactive request in the third stage.*

A few more facts from Microsoft Learn:

- Real-Time Intelligence skips the 20-second delay stage. Eventstreams get fewer CUs and are not rejected.
- You have three ways to end throttling sooner. You can **scale up** the SKU (buy a bigger size). You can **pause and resume** the capacity, which bills the built-up debt at once. Or you can turn on **capacity overage**, billed at a higher rate. The error that users see is `CapacityLimitExceeded`.
- **New in 2026:**
  - **on-demand billing** (preview) charges for use by category (Data Warehouse, Data Factory, OneLake and others). It works on a mixed capacity of F2 or larger. Spend limits are checked over a moving 24 hours;
  - an **F0** capacity with nothing reserved bills everything on demand;
  - on-demand use is not smoothed;
  - with on-demand (autoscale) billing for Spark, bursting and smoothing do not apply to Spark.

So month 4's month-end failure had a clear cause. The Warehouse's overnight loads, smoothed over 24 hours, pushed the capacity past 60 minutes of future use. So Power BI's interactive queries were rejected at 07:00.

Changing to F128 paid off the debt faster. The cheaper, lasting fixes were:

- move the heaviest loads to a separate capacity for data engineering;
- keep reporting on its own F64;
- watch the **Capacity Metrics app** for carried-over debt before month-end.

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

Here is the night in the chart as arithmetic, in a simple model. It assumes flat demand. Real smoothing spreads each job over the 24 hours after it runs, and the Capacity Metrics app gives the true figures.

An F64 has 64 CUs. So one minute of the whole capacity is 64 × 60 = 3,840 CU-seconds. "Minutes of future used" is the carried-over extra divided by that number.

| Time | Smoothed demand | Excess per minute | Future used at end |
|---|---|---|---|
| 01:00 to 02:00 | about 117% | about 0.17 minutes | 10 minutes: delay stage begins |
| 02:00 to 05:00, Spark joins | about 128% | about 0.28 minutes | 60 minutes: interactive rejected |
| 05:00 to 07:00 | about 128% | about 0.28 minutes | about 93 minutes: the 07:00 dashboard is refused |

Now change to F128 at 07:05, as Anita did:

- The same demand is about 64% of the bigger capacity, so the debt stops growing.
- The existing debt is about 93 × 3,840 ≈ 357,000 CU-seconds.
- On an F128 that is only about 46 minutes (357,000 ÷ 7,680).
- 46 is below 60, so interactive requests are accepted again at once.

This is why buying bigger "worked" immediately, and why it hid the real problem: background demand above 100% of an F64 every night.

> **Limit check:** smoothing protects you from short peaks, not from a capacity that is simply too small. If smoothed demand stays above 100% day after day, the debt is never paid off. The only fixes are less work, a bigger SKU or a second capacity.

**Edge cases and exceptions:**

- **Pausing to clear throttling** bills the whole carried-over debt at once. Check its size in the metrics app first.
- **One busy workspace** slows every workspace on the capacity. This is the strongest reason to separate engineering from reporting.

> **Mini-challenge:** someone suggests moving the nightly Warehouse loads from 00:00 to 18:00, "so they finish before anyone leaves". Does this alone fix the 07:00 dashboard?
>
> <details><summary>Answer</summary>
>
> Hardly. Background work is smoothed over the 24 hours after it runs. So a load that runs every evening still counts in every timepoint until the next evening, 07:00 included. For a load that repeats every day, moving it changes when the debt starts to build, not how big it is. The fix is less background work (incremental loads) or a separate engineering capacity. This is why week 2 both moved the load times and moved the heaviest loads off the reporting capacity.
>
> </details>

### Workload groups in a dedicated SQL pool

Some firms still run a Synapse **dedicated SQL pool**, a warehouse with a fixed amount of compute. All queries share it. Each query takes a part of the memory and a few limited places, called concurrency slots. When the slots are full, the next query waits.

The older control is a **resource class**, which gives each user's queries a fixed share. A loader in a large class can hold most of the slots at once. Then dashboard users queue, although their queries are small. Making the whole pool bigger costs more and leaves the same rule in place.

**Workload groups** reserve and cap shares by percentage. A **classifier** sends each login to a group. In this example, Power BI keeps a reserved share even while the load runs:

```sql
CREATE WORKLOAD GROUP wg_reports WITH (
  MIN_PERCENTAGE_RESOURCE = 50,
  CAP_PERCENTAGE_RESOURCE = 100,
  REQUEST_MIN_RESOURCE_GRANT_PERCENT = 5);

CREATE WORKLOAD CLASSIFIER cl_powerbi WITH (
  WORKLOAD_GROUP = 'wg_reports',
  MEMBERNAME = 'powerbi_user',
  IMPORTANCE = HIGH);
```

Shape only: check the current docs. Give the loader its own group with a cap, so it can't take everything. A bigger grant per query means faster queries but fewer at once, so tune both numbers together. The reserved share is held for that group, even when it is idle.

**How to see that it works.** At the busy hour, look at `sys.dm_pdw_exec_requests` for suspended requests and the group each one landed in. Compare report waiting time and load finish time before and after. A login in the wrong group usually means a classifier is missing.

### Running platforms together: Iceberg, UniForm and catalogs

**In plain English:** keep one copy of each important table in open files. Let one system own the changes to it. Let the others read it through a catalog that tells them which version is current.

**The everyday example:** a family recipe book kept in one kitchen. Any house can read it through a copy of the index that shows which page is current. Only one person writes in it.

If two people edit two indexes, the family ends up with two different Christmas cake recipes. Where the example is wrong: the readers' copies of the index update at their own times. So for a few minutes after a change, houses can disagree.

In 2024, "three platforms" meant three copies of the data and three pipelines to keep them the same. In 2026 open table formats and their catalogs allow a different design: **one copy of gold data, several engines, one catalog that owns each table**.

These are the parts, with what is confirmed:

- **Databricks side.** Unity Catalog serves **UniForm** Delta tables and **managed Iceberg** tables (GA 2026-05-21) through its **Iceberg REST Catalog**, with short-lived credentials. Outside engines can read UniForm tables. They can read and write managed Iceberg tables.
- **Snowflake side.**
  - Snowflake **Iceberg tables** have been GA since 2024-06-10, on Azure too.
  - **Catalog-linked databases**, which sync automatically from an outside Iceberg REST catalog, and writes to Iceberg tables managed outside, became GA on 2025-10-17.
  - **Iceberg v3** became GA on 2026-05-07.
  - Snowflake's **Horizon Catalog** offers its own Iceberg REST API. Since 2026-10-29, outside engines can read and write externally managed Iceberg tables through it.
  - Since 2026-05-26, outside engines can also read and write Snowflake-managed v2 and v3 tables through Horizon. Exceptions include no CTAS, no equality deletes (deletes by column value) and no rollback from the outside engine.
- **Snowflake Open Catalog** (managed Apache Polaris) is **closed to first-time customers**. Snowflake sends new customers to Horizon. **Apache Polaris** itself became a top-level Apache project in February 2026 and is at version 1.9.1.
- **Fabric side.** Mirroring of **Azure Databricks** (metadata mirroring) and of **Snowflake** (database and metadata mirroring) is GA, and so is OneLake–Snowflake working together. Mirroring and shortcuts show those tables in OneLake without a copy pipeline. Unity Catalog can also use OneLake as an external location (Public Preview, November 2026), and can publish a catalog to Fabric as a read-only mirrored catalog (Beta).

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

**Worked example: one gold commit, three readers.** At 05:10 the nightly job commits a new version of `gold.fact_sales`. Each reader catches up at its own time (timings are illustrative; check how each product refreshes):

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

The fix for that gap is not faster syncing. It is a **data-ready signal** that readers wait for. Do not assume every engine sees the commit at once.

> **Limit check:** one copy removes copy pipelines and duplicate storage. It does not remove each reader's compute bill. It does not remove the cost of moving data between regions if an engine runs elsewhere. And every engine must understand the table's features (Iceberg version, deletion vectors). Test every Delta feature change against every reader before you turn it on.

**Edge cases and exceptions:**

- **Rules do not travel with files.** Row filters and column masks defined in one catalog are generally not enforced by another engine that reads the files. Share only tables that are safe to read in full, and check each vendor's docs.
- **The owner controls history.** A Snowflake query on an old snapshot fails once Databricks has vacuumed those files. The writer sets retention: see [Time travel and the two retention clocks](#de-delta-streaming/h-time-travel-and-the-two-retention-clocks).
- **Schema changes** in gold break readers' views without warning. Treat gold schemas as contracts (agreed shapes), as [Chapter 8](#de-quality-governance) does.

> **Mini-challenge:** the UK finance team asks for write access to `gold.fact_sales` from Snowflake, to post currency corrections. What do you suggest?
>
> <details><summary>Answer</summary>
>
> Not direct writes: one writer per table. They write corrections to their own Snowflake table (or a corrections table that Databricks can read). The gold pipeline applies them, with an owner, a test and a record for audit. Two catalogs writing to one table is the two writers problem again.
>
> </details>

> **Watch out!** "One copy, many engines" still needs **one writer per table**. Decide which catalog owns each table's commits (here, Unity Catalog for gold), and treat every other engine as a reader. Two engines writing the same Iceberg table through two different catalogs is the Parquet folder problem from Chapter 5 again, one level higher.

Which catalog for what:

| Catalog | Owns | Good for | Watch for |
|---|---|---|---|
| **Unity Catalog** | Delta and Iceberg managed tables, volumes, models | Platforms built around Databricks; Iceberg REST for others | Settings on the Snowflake side: outline only, check the docs |
| **Snowflake Horizon** | Snowflake tables and Iceberg tables | Platforms built around Snowflake; Iceberg REST for others | Outside writes to Snowflake-managed v3 tables not yet supported |
| **Snowflake Open Catalog** | Iceberg tables | Existing customers only | Closed to first-time customers |
| **Apache Polaris** | Iceberg tables | Self-run Iceberg REST that is tied to no vendor | You run it |
| **OneLake catalog** | Fabric items | Finding data and governance inside Fabric; takes over from Purview's governance | Iceberg write and catalog federation (linking catalogs) reported as preview; check the current docs |

> **Interview tip:** you are asked "Databricks or Snowflake?". The 2026 answer starts with "for which tables, and who writes them?" Open table formats changed a fight between platforms into a question: **which catalog owns which table**, and which engines read it.

### Releasing and sharing Snowflake data safely

Releasing and sharing data both depend on one idea: names, permissions and network paths are separate things.

**Swaps move names.** `ALTER TABLE ... SWAP WITH`, or a schema swap, exchanges names. A swap also makes any stream on a swapped table **stale** (unreadable), so recreate the stream as part of the release. Grants also stay with objects, and `CREATE OR REPLACE` without `COPY GRANTS` drops them. A new stream that shows all existing rows can load everything twice. So script grants and streams as part of the release, and compare them before and after in a test.

**How to share.** A direct share works only for accounts in the same region. Customers in another region or cloud need a listing that copies the data there, or replication that you run. Customers without Snowflake need a reader account, which you pay for, or files. Count your customers by account, region and wish (SQL or files) first. Those counts decide the cost and the design.

**Controls as provider.** You decide what enters a share, not which user in the other account reads it. Rules based on your role names don't work there. So share a secure view that returns only the permitted columns and rows, never the base table. A rule based on `CURRENT_ACCOUNT()` still works. Test it by setting `SIMULATED_DATA_SHARING_CONSUMER` to the partner's account.

**Storage behind a firewall.** Signing in isn't the same as having a network route. Snowflake can hold the right storage role and still get a 403 error, because the firewall blocks its network. Virtual network rules for Snowflake's subnets need public access set to selected networks. With public access disabled, you need a private endpoint route instead, so check what your Snowflake edition and region support. Read the storage logs to tell a network block from a missing role.

### Putting a serving layer in front of the warehouse

A warehouse is good at a few large questions over much data. An app often sends thousands of tiny questions at once, such as "show the top ten". These are different kinds of work.

Think of a wholesale store. It is great for pallets and poor for a queue of people buying one egg.

When too many small queries arrive, some wait in a queue. A bigger warehouse or more clusters can help, but you pay for that capacity and it takes time to start.

Instead, prepare the answer once and serve it many times.

```mermaid
flowchart LR
  WH["Warehouse"] -->|"refresh every minute"| Store["Serving store or cache"]
  API["App API"] --> Store
  Users["Many users"] --> API
```

Choose the serving store by the question:

| Need | Possible store |
|---|---|
| The same result for everyone | A cache such as Redis |
| Lookups by key with filters | An operational database |
| A file that changes rarely | Storage behind a CDN |

Ask how old the answer may be. If one minute is fine, compute it once a minute, not once per user. If it must include each new event at once, keep a running total in the serving store.

Handle an empty or expired cache with care. Let one request refresh it, while others get the old value. Show the time of the last refresh.

The mistake is to test with ten users. Test with the sudden peak you expect, such as the start of an event.

### Moving a warehouse: definitions, data and the switch

A migration tool can translate table definitions and code. It can't promise that every feature works the same in the new place. Treat the move as three separate pieces of work.

Think of moving house. You measure the rooms, carry the boxes and then change your address.

1. **Definitions.** Run the tool, such as Fabric's Migration Assistant for Fabric Data Warehouse. Read its report of failed or changed objects. Test functions, identity columns, security rules and workload settings yourself.
2. **Data.** Copy the history first, then the daily changes. Check row counts and sums for each month.
3. **The switch.** Move loads, then reports and users, to the new target.

This table shows what to prove before the switch.

| Check | Pass when |
|---|---|
| Numbers | Key reports match for a full close |
| Speed | The busiest hour finishes in time |
| Access | Each role sees only its own rows |
| Return | You know how to go back and keep new data |

Run old and new side by side for a set time. Give one system the right to be correct, so people don't argue about two answers. Set an end date, because two platforms cost twice.

Don't copy old habits without thought. An index or distribution setting may have no match, and the new design may not need it.

The mistake is to measure progress by converted objects. A converted object that returns a wrong total is not finished.

### Explaining lake, warehouse and lakehouse without jargon

A finance director doesn't need product names. They need to know where the numbers live, whether to trust them and what it costs.

Use one picture, such as a company's paper records:

- A **data lake** is a large, cheap storeroom. Everything goes in as it arrives: scans, lists and exports. It is easy to add to and hard to find things in.
- A **data warehouse** is a tidy filing room. Papers are checked, sorted and labelled, so reports are quick and agree with each other. Preparing them takes work.
- A **lakehouse** aims for both in one building. The cheap storeroom gets an index, rules about who may change what, and a tidy section for reports.

The table links each idea to a finance worry.

| Idea | Main benefit | Main risk |
|---|---|---|
| Lake | Keeps everything cheaply | Nobody knows which file is right |
| Warehouse | Trusted monthly figures | Slower to add new kinds of data |
| Lakehouse | Fewer copies and one set of rules | Still needs owners and checks |

Then give one example from their own work. "Today sales and finance each keep a copy, so their totals differ. With one checked copy, both read the same figure."

Be honest about limits. A tool doesn't create order. People must agree what "revenue" means, who owns each list and who fixes errors.

End with a question, such as which two reports disagree most often. Start there. The mistake is to explain the technology when the director asked about trust and money.

## Boundaries, trade-offs and anti-patterns

Three vendors have each given Vikram a clear answer: theirs. This section is slower, and it starts with the people who do the work.

### When to use it

"So which one is the best?" asks Vikram.

"For whom?" you ask back. The UK finance team and the data engineers would give you two different answers, and both are right.

- **Snowflake** when a team wants a fully managed SQL warehouse that needs almost no tuning. It keeps each warehouse's work well apart and offers zero-copy clones for test data. It suits users who work in SQL first. OmniRetail's UK finance close is a perfect example.
- **Databricks SQL** when the data is already Delta or Iceberg in Unity Catalog. Engineering and reporting share one governance model. You also want reports on the same tables that the pipelines write, with no copy.
- **Fabric Warehouse** when the team works in T-SQL and Power BI, needs transactions across tables in marts, and gains from one capacity for reporting, pipelines and storage.
- **Several together** when each serves a clear, stable group of users and they share data through Iceberg and catalogs, not copies.

### When NOT to use it

- **Do not run a second warehouse platform to fix a pruning problem.** Fix the filter or the clustering first. Month 5's biggest scan was one line of SQL.
- **Do not copy gold into each platform** "for speed". First measure reading it where it is, through Iceberg, mirroring or shortcuts. For example, one night the copy job fails, and in the morning there are two revenue numbers.
- **Do not choose a Fabric capacity size from the worst morning.** Separate heavy background engineering from interactive reporting, then size each one.
- **Do not treat serverless as free.** Serverless removes the cost of idle *machines*, not the cost of queries that read everything. For example, a report that reads all 3 TB still reads 3 TB there, at every refresh.

### Hard boundaries and costs

| Platform | Boundary or cost to plan for |
|---|---|
| Snowflake | Compute is billed while warehouses run. Clustering, Snowpipe and some services are billed separately on Snowflake-managed compute. Time Travel and Fail-safe add storage for changed data. Some features depend on your edition. Check the current docs. |
| Snowflake | Open Catalog is closed to new customers. Writes by outside engines to Snowflake-managed Iceberg tables exclude CTAS, equality deletes and rollback. |
| Databricks SQL | All-purpose, jobs and SQL compute are priced differently. Classic and pro warehouses start slowly. Photon gains nothing under about 2 seconds and does not run UDFs. |
| Databricks SQL | Skipping data depends on Delta statistics and clustering. A filter wrapped in a function stops it. |
| Fabric | All work on a capacity shares it. Background work, smoothed over 24 hours, can slow tomorrow morning's interactive users. |
| Fabric | The Lakehouse SQL endpoint is read-only. The Warehouse has no SQL login with password, no indexes, and does not support some T-SQL features (external tables, multi-statement TVFs or table functions). |
| All | Reading across platforms through Iceberg needs one owning catalog per table and matching Iceberg versions (v2 or v3, deletion vectors). |

## Tool and architecture showdown

The team expected a winner. What they got is a table, and a decision about who owns what.

### The decision matrix

In week 3 the team ran the same 40 queries on all three platforms against the same gold data. These were the top dashboards, the month-end close queries and the heaviest dbt models. Speed was so close that other rows decided it.

| Criterion | Databricks (SQL warehouses plus lakehouse) | Snowflake | Fabric (Warehouse, Lakehouse, Power BI) |
|---|---|---|---|
| Storage | Delta or Iceberg in **your** ADLS | Managed by Snowflake, or Iceberg in your storage or Snowflake's | Delta in OneLake (built on ADLS Gen2) |
| Compute model | Clusters and SQL warehouses, serverless or classic | Virtual warehouses, multi-cluster | One shared F SKU capacity |
| Billing unit | DBUs, per compute type | Credits per warehouse size, plus serverless services | Capacity units, smoothed; on demand in preview |
| Engineering (Spark, streaming, ML) | Strongest | Snowpark and SQL; less for heavy Spark | Spark Runtime 2.0 (Spark 4.1), notebooks |
| SQL and reporting ease | Good, Photon always on | Strongest with no setup | Strong for T-SQL and Power BI, Direct Lake |
| Governance | Unity Catalog: ABAC, lineage, Iceberg REST | Horizon: access, lineage, Iceberg REST | OneLake catalog, OneLake security, Purview protection |
| Keeping work apart | Per warehouse or cluster | Per warehouse, excellent | Per capacity; separate by splitting capacities |
| Test data | Shallow or deep clone | Zero-copy clone, Time Travel | Shortcuts, warehouse snapshots and clones (check the docs) |
| Open formats | Delta native, UniForm, managed Iceberg | Iceberg tables, catalog-linked databases | Delta native, Iceberg shortcuts, mirroring |
| Cost trap | All-purpose clusters, idle classic warehouses | Warehouses not suspending, warehouses too big | Background work slowing interactive work; buying bigger instead of splitting |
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

*No single platform is best in every corner of the chart. So the decision was about who owns what, not about replacing platforms.*

**The decision record.**

- Databricks owns loading, engineering and every gold table in Unity Catalog, written once as Delta with UniForm.
- Fabric owns company-wide reporting. A mirrored Azure Databricks catalog feeds a Fabric Warehouse of T-SQL marts and Power BI in Direct Lake. It runs on an F64 used only for reporting, with engineering loads moved off it.
- Snowflake keeps the UK finance close for at least 12 months. It reads gold through a catalog-linked database, not a nightly copy.
- No new work goes to Snowflake. The decision is reviewed at month 17 against the cost of rebuilding the close.
- Every compute resource has an owner tag and a budget.

> **Mini-challenge:** it is the month-17 review. Snowflake has released a feature that the UK close would love. The UK team has lost the two people who built the close. Which way does this push the decision?
>
> <details><summary>Answer</summary>
>
> Towards moving the close, not keeping it. The record kept Snowflake because rebuilding the close was the expensive, risky part. Now its builders are gone. Keeping it means running a very important process that nobody fully understands, and a new feature does not change that. The review should compare the price of a rebuild on the lakehouse or Fabric with hiring people with Snowflake skills. This is exactly why the record had a date on it.
>
> </details>

### How the bake-off was run

A vendor's own speed tests answer the vendor's question. You ran OmniRetail's own test. You wrote the rules before anyone saw a result, so nobody could argue about them later:

1. **Same data, same shape.** One gold snapshot (about 3 TB of `fact_sales` plus dimension tables), written once as Delta with UniForm. Databricks SQL read it directly. Snowflake read it through Iceberg and also as its own tables. Fabric read it through mirroring and also as Warehouse tables. So each platform got both its "own format" and its "open format" path.
2. **Real queries, counted by use.** The 25 most used dashboard queries, 10 month-end close queries from the UK team and the 5 heaviest dbt models. Each was weighted by how often it runs in a month.
3. **Cold and warm.** Every query was timed on a warehouse just started, and again with full caches, because Monday 07:00 is cold and Monday 11:00 is warm.
4. **Many users, not only speed.** A replay of 09:00 with 60 pretend users, measuring waiting time as well as run time.
5. **Cost in units, converted once.** DBUs, credits and CU-seconds were recorded for each query. Then they were converted with OmniRetail's own contract rates in a spreadsheet that Seema owned. (This chapter gives no prices, and your report for other teams should not either.)
6. **People cost.** Hours spent tuning each platform to get its result. A platform that needs an expert for every slow query is not cheap.

The results were not exciting, which was good. Each platform was fastest at something. Once pruning was fixed, all three were within a factor of two on most queries.

"And who won?" asks Vikram.

"The filters," you say. On every platform, the biggest single gain came from the filter rewrites in week 1. So the decision depended on ownership, skills and the cost of change, which is what the table above records.

> **Watch out!** Do not compare a tuned platform with an untuned one. In the first trial, the platform the testers knew best won every query, until the other two got the same week of tuning. Give each the same number of expert hours.

> **Limit check:** a test like this answers "which is better for these queries, this year, with this team". Add a big streaming or AI workload, or lose the people who tuned one platform, and the answer can change. This is why the decision record has a review date.

**Edge cases and exceptions:**

- **Caches.** Turn off result caches when you time, or the second run of every query looks free.
- **Unfair layout.** Data clustered for one engine's usual filters makes that engine look good. Use the same layout logic everywhere, or tune each one fairly.


### FinOps per platform, without prices

**In plain English:** FinOps for warehouses means every unit of compute has an owner, a reason and a number that someone looks at every month. For example: this warehouse belongs to UK finance, it runs the close, and the close needs 320 credits a month.

**The everyday example:** a block of flats with one electricity meter argues for ever. A meter for each flat ends the argument, because each flat sees its own bill. Tags, a warehouse for each team and a capacity for each area are those meters.

| | Databricks | Snowflake | Fabric |
|---|---|---|---|
| Where you see cost | `system.billing.usage` and the jobs and compute system tables; budget policies | `SNOWFLAKE.ACCOUNT_USAGE` views such as warehouse metering and query history (check the docs) | Capacity Metrics app; Azure Cost Management for the capacity resource |
| Biggest ways to save | Jobs or serverless compute for jobs; auto-stop; cluster policies; pruning; predictive optimization | Auto-suspend; right size; Economy scaling for work that can wait; resource monitors; pruning and clustering only where they pay | Split capacities by kind of work; run background work away from busy times; pause dev capacities; reservations for the steady base |
| Safety rails | Cluster policies, warehouse auto-stop limits, statement timeouts, tags | Resource monitors, statement timeouts, warehouse ownership | Capacity admins, surge protection (check status), spend limits with on-demand billing |
| Unit for charging teams | Tags on clusters, jobs and warehouses | Warehouse for each team, or query tags | Capacity for each area, or workspace use from the metrics app |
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

*Seema's chargeback model: every DBU, credit and CU leads back to a compute resource, an owner group and a cost centre. Each data product reports a cost per unit, such as cost per thousand orders processed.*

**Worked example.** After week 1 the bill fell 55% and the number of orders stayed the same. So cost per thousand orders also fell 55%. If that number rises while order volume falls, it is time to ask questions, whatever the total bill does.

> **Limit check:** tags can only share out costs for things that can be tagged. Shared services (a capacity used by three teams, cloud services, serverless features) need an agreed rule for splitting. Snowflake resource monitors watch warehouses, not every serverless feature (check the docs).

**Edge cases and exceptions:**

- **No tags by default.** Resources created before the tagging rule have no tags. Check every month, and give "unallocated" cost a named owner: Seema.
- **Fights about charges.** If you charge teams before they can see and change their costs, you start the chargeback wars described in the Enterprise Architecture track. Show them their costs first.

> 🔗 **Deep dive:** why cost per unit ends budget arguments is explained in [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments). [Chapter 8](#de-quality-governance) builds the full data FinOps chargeback on this model.

### Dashboards that refresh when nobody looks

A dashboard with a timer runs its queries again and again, even at night and even if its last reader left the company. On platforms where you pay for running time, it also keeps the warehouse awake.

Think of a shop that bakes fresh bread every fifteen minutes, all night, for a shelf in an empty street.

Do the sum for one dashboard. For illustration, it has 20 tiles and refreshes every 15 minutes. That's 96 refreshes a day and 1,920 queries. Four people open it, once each morning.

Work in this order:

1. **List refreshes and views side by side.** The query history shows what ran. The BI tool's usage log shows who looked.
2. **Name an owner** for each dashboard, and show them the cost for each view.
3. **Set the refresh by the decision it serves.** A daily meeting needs one refresh before the meeting.
4. **Refresh on demand or after new data arrives**, not by the clock. A refresh between two loads can't show anything new.
5. **Archive what nobody opened** for, say, 60 days. Tell the owner first, and keep a way back.
6. **Reuse results.** Several tiles can read one small prepared table, and a repeated query can often come from a result cache.

The last check is the warehouse itself. If something small runs every few minutes, the automatic pause never comes.

Some boards do need a short timer, such as a screen that people watch during a sale. Then limit it to those hours.

**The mistake:** you buy a larger warehouse because "the platform is busy", and never ask who reads the answers.

## Production code and pipeline blueprints

Each example fixes one cost or speed problem on one platform.

> [!NOTE]
> The Snowflake examples show the shape only. Check the current Snowflake docs for exact syntax.

Everything about Snowflake below is **shape only: check the current Snowflake docs** for exact syntax and view names.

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

The Azure side, in Bicep (API versions shape only). The Snowflake service principals get queue and blob roles after you give consent to the integrations in your tenant.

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

SQL warehouse definition for the REST API or Terraform (an infrastructure-as-code tool). Field names are shape only:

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

A cluster policy that makes scheduled work use job compute, with Photon and a cost tag (shape only):

```json
{
  "cluster_type": { "type": "fixed", "value": "job" },
  "runtime_engine": { "type": "fixed", "value": "PHOTON" },
  "custom_tags.cost_centre": { "type": "unlimited", "isOptional": false },
  "num_workers": { "type": "range", "maxValue": 40 }
}
```

Where the DBUs went (column names are shape only):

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

"Which line would have found the X-Large?" asks Seema. The second one, in the first week and not after two months. Now find the line for each of the other causes.

- [ ] Every warehouse, cluster and capacity has an owner group and a cost centre tag.
- [ ] Snowflake: auto-suspend and a resource monitor on every warehouse, and statement timeouts set.
- [ ] Databricks: no scheduled job on all-purpose compute (a policy enforces this). SQL warehouses are serverless where possible, with auto-stop.
- [ ] Fabric: interactive reporting and background engineering on separate capacities. Capacity Metrics checked before month-end. Dev capacities paused outside working hours.
- [ ] The 20 most expensive queries on each platform are reviewed every month for how much they read. No filters wrapped in functions on large tables.
- [ ] Clustering (liquid or Snowflake keys) only on large tables where the filters justify it, measured before and after.
- [ ] One owning catalog for each shared table. Other engines read through Iceberg REST, mirroring or shortcuts.
- [ ] The Iceberg compatibility level (v2 or v3, deletion vectors) is agreed with every engine that reads.
- [ ] Snapshots by clone at period end on every platform that holds data that may be audited.
- [ ] Budgets and alerts for unusual spending on each platform, with Seema on the alert list.

## War stories

In each of these stories, somebody looked at a setting and was happy with it.

> **War story:** *The dashboard that restarted the warehouse every 55 seconds.* A reporting tool refreshed one dashboard tile every minute against a Snowflake warehouse with a 60-second auto-suspend. The warehouse never suspended. The team saw "auto-suspend: 60" and thought it was cheap. **Lesson:** auto-suspend protects you from idle time, not from repeated checking. See what is querying, and cache the result or refresh less often.

> **War story:** *The capacity that slowed itself down on Sunday.* A team scheduled a full reload of every Fabric Warehouse table for Sunday night "when nobody's using it". Background smoothing spread the load over 24 hours. By Monday 08:00 the capacity was in the stage that rejects interactive work. **Lesson:** in Fabric, the question is not "is anyone using it now?". It is "how much of tomorrow am I borrowing?".

> **War story:** *The faster engine that did not help.* A team made a classic SQL warehouse two sizes bigger to fix a slow report. Then they turned on Photon for the jobs that fed it. The report got a little faster and much more expensive. The query had a `CAST(order_ts AS DATE) = …` filter and read the whole table. **Lesson:** pruning first, engine second, size last.

## Interview corner

Practise explaining cost and architecture choices with these questions.

**Q1. Explain Snowflake's architecture and why it changes how you think about cost.**

Snowflake has three layers:

- storage in cloud file storage, as micro-partitions that are stored by column and never change;
- virtual warehouses, which are separate compute clusters with their own caches;
- cloud services, for metadata, query planning, security and transactions.

Compute is separate from data. So you can run many separate warehouses and suspend them when idle. Cost then follows running time multiplied by size. The main risks change from contention and skew to compute left running and queries that cannot skip data.

The controls are auto-suspend, the right size, multi-cluster for many users, resource monitors, and filters that allow pruning. (I would confirm current sizes and limits in Snowflake's docs.)

**Q2. A dashboard query scans every partition of a 20 TB fact table. How do you fix it on Snowflake and on Databricks?**

1. First check the filter. A function on the column, like `TO_CHAR(order_date, 'YYYY-MM')` or `date_format`, stops the lowest and highest values from being used. Rewrite it as a range on the plain column.
2. Then check the layout. The table's load order may not match the filter. On Snowflake, consider a clustering key and check clustering depth with `SYSTEM$CLUSTERING_INFORMATION`. On Databricks, use liquid clustering, best with `CLUSTER BY AUTO`.
3. Then confirm in the query profile that fewer partitions or files were read.
4. Only then think about warehouse size or Photon.

**Q3. Your Fabric Power BI reports fail at 7 AM with `CapacityLimitExceeded`. What's happening?**

The capacity has borrowed too much from the future. Background work, including almost all Warehouse and Spark work, is smoothed over 24 hours. Heavy loads at night can push the capacity past 60 minutes of future use.

Then new interactive requests are rejected. (10 to 60 minutes means a 20-second delay. Over 24 hours rejects everything.) Running jobs are never stopped or slowed.

- **Short term:** scale up, pause and resume (which bills the built-up debt), or overage.
- **Long term:** put background engineering and interactive reporting on different capacities, move loads away from busy times, and watch carried-over debt in the Capacity Metrics app.

**Q4. Databricks, Snowflake or Fabric for a new retailer platform?**

I would ask which users and which tables, not which vendor.

- If the core is data engineering, streaming and AI on open formats, Databricks with Unity Catalog should own the data.
- If the users are analysts who work in SQL and want no tuning and good separation, Snowflake is excellent.
- If the company lives in Power BI and T-SQL, Fabric gives one capacity for reporting and marts.

In 2026 they can share one copy of data through Iceberg, UniForm, catalog-linked databases and mirroring. So the real decision is one owning catalog for each table, with clear cost rules on each platform. I would prove it with a test on our own top queries.

**Q5. Compare Snowflake zero-copy clone with Delta's shallow and deep clones. Which would you use for an audit snapshot?**

- A **Snowflake clone** copies only metadata. It points at the same micro-partitions and costs no storage until either side changes. Snowflake decides when shared blocks can be deleted, so the clone stays valid.
- A **Delta shallow clone** also copies only metadata. But it points at the source's files, so a VACUUM on the source can delete files the clone needs.
- A **Delta deep clone** copies the data and has its own history.

For an audit snapshot I would use a Snowflake clone taken at period end, or a Delta deep clone. Never a shallow clone. And I would not depend on Time Travel on either platform, because retention ends.


## Check your understanding

1. A Snowflake query filters `WHERE TO_CHAR(order_date, 'YYYY-MM') = '2026-10'`. Why does it read every micro-partition?

<details><summary>Answer</summary>

The function hides `order_date` from the lowest and highest values, so nothing can be skipped. Rewrite it as a range on the plain column.

</details>

2. At 09:00 forty dashboard queries are waiting. Each runs in 3 seconds once started. Scale up or out?

<details><summary>Answer</summary>

Out. The problem is many users at once: raise the maximum number of clusters and keep the size.

</details>

3. What happens if a dynamic table that cannot refresh only the changes gets a 1-minute target lag?

<details><summary>Answer</summary>

It computes everything again every minute, and its warehouse never suspends. Set `REFRESH_MODE = INCREMENTAL` so you see the problem when you create the table. Choose a lag that the business really needs.

</details>

4. A Fabric capacity is 93 minutes into its future at 07:00. What do new Power BI queries see, and what do running jobs see?

<details><summary>Answer</summary>

New interactive queries are rejected with `CapacityLimitExceeded` (from 60 minutes to 24 hours is the stage that rejects interactive work). Running jobs continue: they are never slowed or stopped.

</details>

5. Snowflake zero-copy clone or Delta shallow clone for an audit snapshot?

<details><summary>Answer</summary>

The Snowflake clone (or a Delta deep clone). A shallow clone breaks when VACUUM on the source removes files it still points at.

</details>

6. Two engines want to write the same Iceberg table through two catalogs. What do you do?

<details><summary>Answer</summary>

Say no. Choose one owning catalog and one writer for each table. Everyone else reads, and sends changes through the owner's pipeline.

</details>

## Key takeaways

1. **Separating storage from compute moves the risk to compute left on.** Auto-suspend, auto-stop and pausing are the first cost controls on every platform.
2. **Pruning is better than more power.** Micro-partitions and Delta file statistics help only when filters use plain columns and data is grouped by them.
3. **Scale up for complex queries, out for many users, and suspend for everything else.**
4. **Use the right kind of compute.** Jobs compute for jobs, SQL warehouses for SQL, all-purpose only for people.
5. **Fabric capacity is a shared budget with a memory.** Background work is smoothed over 24 hours and can slow tomorrow's interactive users. Split capacities by kind of work.
6. **Snowflake's clones, Time Travel, Snowpipe and dynamic tables are strong tools.** But check every Snowflake detail in the current docs.
7. **Run platforms together through one copy and one owning catalog for each table.** Use UniForm or managed Iceberg in Unity Catalog. Use catalog-linked databases and Horizon in Snowflake. Use mirroring and shortcuts in Fabric.
8. **Every compute resource needs an owner, a tag and a budget.** This would have caught month 5 in week 1.

## Next steps

- [Chapter 7: Production vector data pipelines](#de-vector-pipelines)
- [Interview bank, Tier 3](#de-interview-tier3)
- [Data orchestration and platform cheat sheet](#de-cheatsheet)

## Sources

- Snowflake docs: [Key concepts and architecture](https://docs.snowflake.com/en/user-guide/intro-key-concepts), [Micro-partitions and data clustering](https://docs.snowflake.com/en/user-guide/tables-clustering-micropartitions), [Clustering keys](https://docs.snowflake.com/en/user-guide/tables-clustering-keys), [Cloning considerations](https://docs.snowflake.com/en/user-guide/object-clone) and [Time Travel](https://docs.snowflake.com/en/user-guide/data-time-travel)
- Snowflake docs: [Warehouse considerations](https://docs.snowflake.com/en/user-guide/warehouses-considerations), [Multi-cluster warehouses](https://docs.snowflake.com/en/user-guide/warehouses-multicluster), [Resource monitors](https://docs.snowflake.com/en/user-guide/resource-monitors), [Automating Snowpipe for Azure Blob Storage](https://docs.snowflake.com/en/user-guide/data-load-snowpipe-auto-azure) and [Dynamic tables](https://docs.snowflake.com/en/user-guide/dynamic-tables-about)
- Snowflake release notes: [Iceberg tables GA](https://docs.snowflake.com/en/release-notes/2024/other/2024-06-10-iceberg-tables). [Iceberg v3 GA](https://docs.snowflake.com/en/release-notes/2026/other/2026-05-07-iceberg-v3-ga). [Catalog-linked databases and external writes GA](https://docs.snowflake.com/en/release-notes/2025/other/2025-10-17-iceberg-external-writes-cld-ga). [Horizon Iceberg REST for externally managed tables GA](https://docs.snowflake.com/en/release-notes/2026/other/2026-10-29-externally-managed-iceberg-tables-horizon-irc-ga). [Snowpipe Streaming on Azure GA](https://docs.snowflake.com/en/release-notes/2025/other/2025-11-05-snowpipe-streaming-azure-ga). [Open Catalog overview](https://docs.snowflake.com/en/user-guide/opencatalog/overview)
- Apache Polaris: [graduation announcement](https://polaris.apache.org/blog/2026/02/19/apache-polaris-graduates-to-top-level-project/)
- Microsoft Learn (Azure Databricks): [Photon](https://learn.microsoft.com/azure/databricks/compute/photon), [SQL warehouses](https://learn.microsoft.com/azure/databricks/compute/sql-warehouse/), [Compute policies](https://learn.microsoft.com/azure/databricks/admin/clusters/policies), [Billable usage system table](https://learn.microsoft.com/azure/databricks/admin/system-tables/billing) and [Liquid clustering](https://learn.microsoft.com/azure/databricks/tables/clustering)
- Microsoft Learn: Azure Databricks release notes for [January](https://learn.microsoft.com/azure/databricks/release-notes/product/2026/january), [April](https://learn.microsoft.com/azure/databricks/release-notes/product/2026/april) and [May 2026](https://learn.microsoft.com/azure/databricks/release-notes/product/2026/may)
- Microsoft Learn (Fabric): [Lakehouse or Warehouse decision guide](https://learn.microsoft.com/fabric/fundamentals/decision-guide-lakehouse-warehouse), [Fabric licences and SKUs](https://learn.microsoft.com/fabric/enterprise/licenses), [Throttling and smoothing](https://learn.microsoft.com/fabric/enterprise/throttling), [On-demand billing](https://learn.microsoft.com/fabric/enterprise/on-demand-billing) and [Runtime 2.0](https://learn.microsoft.com/fabric/data-engineering/runtime)
- Microsoft Learn (Fabric): [Mirroring overview](https://learn.microsoft.com/fabric/mirroring/overview), [OneLake shortcuts](https://learn.microsoft.com/fabric/onelake/onelake-shortcuts) and [Migration Assistant for Fabric Data Warehouse](https://learn.microsoft.com/fabric/data-warehouse/migration-assistant)
- Microsoft Azure blog: [FabCon and SQLCon 2026 (March)](https://azure.microsoft.com/en-us/blog/fabcon-and-sqlcon-2026-unifying-databases-and-fabric-on-a-single-data-platform/)
- Apache Iceberg: [Table spec](https://iceberg.apache.org/spec/)
- FinOps Foundation: [FinOps Framework](https://www.finops.org/framework/)
- Ralph Kimball and Margy Ross, *The Data Warehouse Toolkit*, 3rd edition (Wiley, 2013), for general ideas on dimensional marts
- Snowflake docs: [CREATE TABLE](https://docs.snowflake.com/en/sql-reference/sql/create-table) (what a swap does to streams)
