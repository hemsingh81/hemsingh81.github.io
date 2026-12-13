---
title: Interview bank · Tier 2, parameter sniffing, MVCC, partition keys and RU tuning
track: Databases in Depth
date: 2026-12-02
summary: Twenty-two applied database questions, from parameter sniffing, PSP optimization, OPPO, Query Store hints and implicit conversions through the covering-index write trade-off, RCSI, optimized locking and lock escalation to PostgreSQL bloat, autovacuum, wraparound, HOT updates, GIN and BRIN, EXPLAIN (ANALYZE, BUFFERS), PgBouncer and partitioning, and Cosmos DB hot partitions, hierarchical keys, cross-partition queries, indexing policy, the change feed, Session tokens and 429 handling, each with a ShopScale answer and interviewer follow-ups.
---

## In short

This is part 2 of the Databases in Depth interview bank: **Q17–Q38**. [Tier 1](#db-interview-tier1) asked "do you know what the engine does?" Tier 2 asks the harder question: **have you fixed it in production, at 3 a.m., without making something else worse?** These are the questions where senior engineers show they've read a plan under pressure, tuned vacuum on a live ledger and redesigned a partition key with real money on the line.

The questions cover:

- SQL Server and Azure SQL plans: parameter sniffing, PSP optimization and OPPO, Query Store plan forcing and hints, implicit conversions, and the read-vs-write cost of a covering index;
- SQL Server concurrency: RCSI vs snapshot isolation, optimized locking, and lock escalation;
- PostgreSQL: bloat, autovacuum, transaction ID wraparound, HOT updates, GIN, BRIN and partial indexes, `EXPLAIN (ANALYZE, BUFFERS)`, PgBouncer and partitioning;
- Cosmos DB: hot partitions, synthetic and hierarchical keys, cross-partition queries, indexing policy write costs, the change feed, Session tokens, and 429 handling with retry-after.

> **Aha!** In Tier 2, every good answer names **a trade-off and a measurement**. The trade-off is what your fix makes worse: writes, memory, log, RUs, latency or operational risk. The measurement is how you'd prove both the gain and the cost. "Add an index" scores little. "Checkout reads drop from 41,000 to 6 logical reads, the new index adds one random insert and about 120 bytes of log per order, and `sys.dm_db_index_usage_stats` will tell us in a week whether that's a good trade" scores very well.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Diagnosis before cure** | You say which DMV, view, metric or plan property proves the cause before you change anything. |
| **Second-order effects** | You predict what the fix makes worse: write amplification, log, version store, RU, lock memory. |
| **Version and platform fluency** | You know what's on by default in Azure SQL Database, what needs compatibility level 160, and what changed in PostgreSQL 18 and 19, and you hedge what changes often. |
| **Cross-engine thinking** | You map the same problem across Azure SQL, PostgreSQL and Cosmos DB. |
| **Guardrails** | You end with the alert, the default or the review gate that stops it recurring. |

### The answer framework

Same five beats as [Tier 1](#db-interview-tier1), with a cost on every fix:

```mermaid
flowchart TB
  S["1 · Symptom<br/>The pager, the user, the bill"]
  M["2 · Mechanism<br/>Plan cache, versions, vacuum, partitions"]
  E["3 · Evidence<br/>Query Store, pg_stat views, RU metrics"]
  F["4 · Fix and its cost<br/>What gets better and what gets worse"]
  G["5 · Guardrail<br/>Default, alert or review gate"]
  S --> M --> E --> F --> G
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#db-interview-tier1) | Q1–Q16 | Storage, indexing, plans, isolation, WAL, modelling and NoSQL basics |
| **Tier 2 (this page)** | Q17–Q38 | Parameter sniffing, MVCC, partition keys and RU tuning |
| [Tier 3](#db-interview-tier3) | Q39–Q56 | Billion-row scale, deadlock forensics and zero-downtime migrations |

```mermaid
quadrantChart
  title ShopScale's Tier 2 incidents by blast radius and time to diagnose
  x-axis Quick to diagnose --> Slow to diagnose
  y-axis Small blast radius --> Large blast radius
  quadrant-1 Hard and dangerous
  quadrant-2 Obvious and dangerous
  quadrant-3 Routine
  quadrant-4 Subtle nuisances
  Parameter sniffing on 40017: [0.70, 0.90]
  Implicit conversion: [0.75, 0.60]
  Lock escalation on Black Friday: [0.40, 0.80]
  Ledger bloat and xmin: [0.80, 0.75]
  Too many clients: [0.20, 0.85]
  Hot merchant partition: [0.60, 0.88]
  Index everything write RUs: [0.65, 0.45]
  Cart not visible in region 2: [0.85, 0.40]
```

For the story behind every answer, start with [the ShopScale story](#db-story), and keep the [cheat sheet](#db-cheatsheet) open.

> **Try this yourself:** answer the interviewer follow-ups first, before you read the full answer. If you can handle the follow-ups, you own the topic. If you can't, the full answer tells you which mechanism you were missing.

---

## Plans, parameters and index trade-offs

### Q17. What is parameter sniffing, and how do PSP optimization and OPPO change the fixes?

**Short answer:** SQL Server compiles a parameterised query **once**, using the parameter values of the first call (it "sniffs" them) to estimate row counts, and then **reuses that plan** for every later value. When the data is skewed, a plan that's perfect for a small value is terrible for a huge one, or the reverse. Classic fixes are `OPTION (RECOMPILE)`, `OPTIMIZE FOR`, separate code paths, or plan forcing. **Parameter Sensitive Plan (PSP) optimization**, available at **compatibility level 160 or higher**, lets the engine cache **several plan variants** for one statement and dispatch each call to the variant that fits the value's estimated cardinality. **Optional parameter plan optimization (OPPO)**, new in SQL Server 2025, targets the "optional filter" pattern `(@p IS NULL OR col = @p)` with the same multi-plan idea. Neither fixes every case.

**Full answer:**

The analogy: a satnav that plans tonight's route from the first trip of the day. If the first trip was a quiet 6 a.m. drive, it sends you down the side streets at rush hour too.

**ShopScale, month 2.** Vasant's checkout search ran through the ORM as a parameterised statement:

```sql
SELECT o.OrderId, o.CreatedAt, o.TotalAmount, o.Status
FROM dbo.Orders AS o
WHERE o.MerchantId = @MerchantId
  AND o.Status = 'Open'
  AND o.CreatedAt >= @Since
ORDER BY o.CreatedAt DESC;
```

At 02:00 a statistics update invalidated the cached plan, and the first call to recompile it was merchant `40017`'s nightly reconciliation, with about 600,000 open orders out of the 41 million it owns. The optimizer chose a parallel scan and hash joins: right for the giant. From 07:00, 4,000 searches a minute from small merchants, such as a florist with 14 open orders, reused that plan, and CPU hit 100%. Automatic plan correction then forced the previous small-merchant plan, an index seek on `IX_Orders_MerchantId_Status_CreatedAt` plus key lookups and nested loops, so merchant 40017's flash promotion at 11:00 ran 600,000 key lookups: **30-second checkout queries**. Nothing in Vasant's code was wrong; the ORM and the defaults made the trap easy to fall into.

```mermaid
sequenceDiagram
  participant Big as Call for merchant 40017
  participant Cache as Plan cache
  participant Small as Call for a small merchant
  Big->>Cache: 02.00, no plan yet, compile with MerchantId 40017
  Cache-->>Big: Parallel scan and hash join plan
  Small->>Cache: 07.00, plan exists, reuse it
  Cache-->>Small: Same scan plan to find 14 rows
  Note over Small: 4,000 scans a minute, CPU 100 percent
  Note over Big: 11.00, small plan forced, 600,000 key lookups, 30 seconds
```

**The fix toolbox, with costs:**

| Fix | What it does | Cost |
|---|---|---|
| `OPTION (RECOMPILE)` | Compile a fresh plan per call | CPU per call; fine for rare, expensive queries, bad at thousands per second |
| `OPTIMIZE FOR (@MerchantId UNKNOWN)` | Plan for the average density | Average plan may be mediocre for everyone |
| `OPTIMIZE FOR (@MerchantId = 40017)` | Plan for a chosen value | Hard-codes today's giant |
| Separate code paths | Route known giants to their own query or procedure | Code complexity; the list of giants changes |
| Covering index | Make the plan good for both shapes | Write cost; see [Q20](#db-interview-tier2/h-q20-an-index-fixes-a-read-and-slows-the-writes-how-do-you-balance-read-and-write-trade-offs) |
| Query Store plan forcing or hints | Pin the plan or add a hint without code changes | Needs review when data changes; see [Q18](#db-interview-tier2/h-q18-how-do-query-store-plan-forcing-query-store-hints-and-automatic-plan-correction-differ) |
| PSP optimization | Several cached variants by cardinality bucket | Only eligible predicates; more plans to monitor |

**How PSP works.** At compatibility level 160 or higher, when the optimizer sees an eligible predicate on a column with a skewed histogram, it compiles a **dispatcher** plan. At run time the dispatcher looks at the parameter value, estimates its cardinality from the statistics, and picks one of a small number of **query variants**, each with its own plan, so the small merchant and merchant `40017` get different plans. In Query Store the variants appear as separate queries linked to a parent; check `sys.query_store_query_variant`. The docs list which predicates are eligible (equality predicates on skewed columns, not ranges, at the time of writing); check the current docs before relying on it.

**How OPPO works.** Search screens love "optional filters":

```sql
WHERE (@MerchantId IS NULL OR o.MerchantId = @MerchantId)
  AND (@Status IS NULL OR o.Status = @Status)
```

One cached plan can't be good both when `@MerchantId` is supplied (seek) and when it's `NULL` (scan). OPPO, new in SQL Server 2025, uses the same multi-plan infrastructure to keep separate variants for "parameter supplied" and "parameter is null". Check the current docs for the compatibility level it needs and its status in Azure SQL Database.

ShopScale's final fix combined three things: the right covering index, PSP at compatibility level 160 for the merchant search, and a Query Store hint on one leftover statement. The full walk-through is in [Chapter 3](#db-execution-plans).

**What great candidates add:**
- Sniffing isn't a bug; it's why plan caching is cheap. The problem is **skew** plus reuse.
- Plans are evicted by statistics updates, schema changes, memory pressure and failovers, so "it was fine yesterday" often means "the first caller today was different".
- PostgreSQL has a cousin: prepared statements switch to a **generic plan** after five executions if it looks no worse; `plan_cache_mode = force_custom_plan` changes that.

**Red flags:**
- "Add `OPTION (RECOMPILE)` to every query."
- "Clear the plan cache with `DBCC FREEPROCCACHE` in production" as the fix rather than an emergency lever.
- Not mentioning data skew.

**Interviewer follow-up:** *How do you prove it was parameter sniffing and not a missing index?*

**Answer:** In Query Store, find the query and look at its **plans over time** and runtime per plan: one query, several plans, with a sudden duration jump when the plan changed. Compare the **compiled parameter values** in the plan XML (`ParameterCompiledValue`) with the values in a slow execution (`ParameterRuntimeValue`). If the plan's estimate fits the compiled value and the slow run used a very different one, it's sniffing. Re-running the slow value with `OPTION (RECOMPILE)` and getting a fast, different plan confirms it.

**Interviewer follow-up:** *PSP is on but merchant `40017` is still slow. Why might that be?*

**Answer:** The predicate may not be eligible (a range, a function, an `OR`), the histogram may not show enough skew for PSP to trigger, or the statistics are stale so the dispatcher puts the giant in the wrong bucket. Check whether a dispatcher and variants exist in Query Store. If not, fall back to a covering index that makes one plan good for everyone, or a Query Store hint.

---

### Q18. How do Query Store plan forcing, Query Store hints and automatic plan correction differ?

**Short answer:** **Query Store** records queries, their plans and runtime statistics over time, inside the database. **Plan forcing** (`sp_query_store_force_plan`) tells the optimizer to use a specific plan it produced before. **Query Store hints** (`sp_query_store_set_hints`) attach query hints such as `RECOMPILE`, `MAXDOP` or a compatibility-level hint to a query **without changing its code**, and are available in Azure SQL Database and Managed Instance. **Automatic plan correction** watches for plan-change regressions and forces the last good plan by itself; in Azure, `FORCE_LAST_GOOD_PLAN` is **on by default**. Forcing pins a plan; hints change how plans are made; automatic correction is forcing on autopilot.

**Full answer:**

The analogy: Query Store is the flight recorder. Plan forcing is telling the pilot "fly yesterday's route". A hint is telling them "whatever route you choose, stay under 10,000 feet". Automatic correction is the autopilot noticing a worse route and switching back on its own.

```mermaid
flowchart TB
  QS["Query Store<br/>queries, plans, runtime stats"]
  R{"Regression after<br/>a plan change?"}
  APC["Automatic plan correction<br/>force last good plan"]
  F["Manual plan forcing<br/>a known good plan id"]
  H["Query Store hint<br/>RECOMPILE, MAXDOP, compat level"]
  QS --> R
  R -->|"yes, a good plan exists"| APC
  R -->|"yes, you choose"| F
  R -->|"no single good plan"| H
```

**ShopScale's use of each:**

```sql
-- 1. Find the regressed query and its plans
SELECT q.query_id, p.plan_id, rs.avg_duration, rs.count_executions, p.is_forced_plan
FROM sys.query_store_query AS q
JOIN sys.query_store_plan AS p ON p.query_id = q.query_id
JOIN sys.query_store_runtime_stats AS rs ON rs.plan_id = p.plan_id
WHERE q.query_id = 48213
ORDER BY rs.avg_duration DESC;

-- 2. Force the good plan
EXEC sys.sp_query_store_force_plan @query_id = 48213, @plan_id = 911;

-- 3. Or attach a hint without touching the ORM code
EXEC sys.sp_query_store_set_hints
     @query_id = 48213,
     @query_hints = N'OPTION (RECOMPILE)';

-- 4. Check automatic tuning state
SELECT name, desired_state_desc, actual_state_desc, reason_desc
FROM sys.database_automatic_tuning_options;
```

**Forcing** is what automatic plan correction did to the checkout search (query_id 48213) at 08:05, and it fixed the small merchants while leaving merchant 40017 on a 30-second plan. At 12:10 Gangadhar attached a **hint** (`RECOMPILE`) to the same query_id instead, because Vasant's team couldn't redeploy that day, and removed it once compatibility level 160 and PSP were verified. He left **automatic plan correction** on as the safety net. A newer option, `FORCE_LAST_GOOD_PLAN_EXTENDED_CHECK`, adds a regression check over about five minutes before deciding; check the current docs for its availability.

| | Plan forcing | Query Store hints | Automatic plan correction |
|---|---|---|---|
| Changes code? | No | No | No |
| Fixes | One plan regression | Behaviour the optimizer needs a nudge on | Plan regressions it detects |
| Survives data change? | The forced plan may become wrong | Hints adapt per compile | Re-evaluates; unforces if worse |
| Risk | Forcing fails if an index it needs is dropped | Wrong hint applies to every call | Forces a plan that's only better on average |
| Default in Azure SQL Database | Manual | Manual | `FORCE_LAST_GOOD_PLAN` on |

**What great candidates add:**
- **Forced plans can fail**: if the plan references an index that no longer exists, compilation falls back and Query Store records a forcing failure. Check `force_failure_count` and `last_force_failure_reason_desc`.
- Query Store hints **take precedence** over hints in code and plan guides, which makes them the cleanest replacement for plan guides. Check the current docs for the hints supported.
- Every forced plan and hint is **technical debt with a review date**. Keep a list.

**Red flags:**
- "We force plans for everything."
- Not knowing that automatic correction is on by default in Azure.
- Using plan guides for new work when Query Store hints are available.

**Interviewer follow-up:** *Automatic plan correction forced a plan, but checkout is still slow for merchant `40017`. Why?*

**Answer:** Automatic correction compares plans **on average across executions**. If the last good plan is better for the many small merchants but terrible for the one giant, forcing it can help the average and keep hurting the outlier. That's a skew problem, not a regression problem: the fix is PSP, a covering index or a separate path for the giant, then unforcing.

**Interviewer follow-up:** *When would you choose a hint over forcing?*

**Answer:** When no single plan is right over time, for example a query whose best plan changes as the data grows, or one that needs `RECOMPILE` for skew, `MAXDOP 1` to stop parallelism from hurting OLTP, or an older compatibility-level behaviour after an upgrade. Forcing freezes a plan; a hint shapes how each new plan is made.

---

### Q19. What is an implicit conversion, and why can it turn a seek into a scan?

**Short answer:** When two sides of a comparison have different data types, SQL Server converts one to match the other using **data type precedence**. If the **column** is converted, as when a `varchar` column is compared with an `nvarchar` parameter, the predicate is no longer SARGable for most collations: the engine has to convert every row's value, so an index seek becomes a scan, and estimates become guesses. The plan shows `CONVERT_IMPLICIT` on the column and a warning. The fix is to **match the parameter type to the column type**, usually in the ORM mapping.

**Full answer:**

The analogy: a filing cabinet sorted by English spellings, and someone asks for names written in a different alphabet. You can't use the sort order until you've transliterated every folder label.

**ShopScale, month 2, part two.** `dbo.Orders.OrderRef` was `varchar(20)`, created by an old script before the team used EF Core migrations. .NET strings map to `nvarchar` by default, so the payment callback lookup sent `@OrderRef` as `nvarchar(20)`. Because `nvarchar` has higher precedence than `varchar`, SQL Server converted the column:

```sql
-- What the ORM sent, simplified
EXEC sp_executesql
  N'SELECT OrderId, Status, TotalAmount FROM dbo.Orders WHERE OrderRef = @p0',
  N'@p0 nvarchar(20)', @p0 = N'SSX-20260214-7781';
-- Plan predicate: CONVERT_IMPLICIT(nvarchar(20), [o].[OrderRef], 0) = [@p0]
```

The plan scanned all 180 million rows of `IX_Orders_OrderRef` instead of seeking, and the estimate fell back to a guess. Next to the sniffed plan in [Q17](#db-interview-tier2/h-q17-what-is-parameter-sniffing-and-how-do-psp-optimization-and-oppo-change-the-fixes), it was the second-biggest consumer in the month-2 CPU spike, about a fifth of the CPU.

```mermaid
flowchart LR
  P["Parameter<br/>nvarchar"]
  C["Column<br/>varchar, indexed"]
  X["CONVERT_IMPLICIT<br/>applied to every row"]
  S["Index scan<br/>and a guessed estimate"]
  P --> X
  C --> X
  X --> S
```

**The fixes:**

```csharp
// EF Core: tell the model the column is non-Unicode with a length
modelBuilder.Entity<Order>()
    .Property(o => o.OrderRef)
    .IsUnicode(false)
    .HasMaxLength(20);

// Raw ADO.NET or Dapper: declare the parameter type explicitly
cmd.Parameters.Add(new SqlParameter("@OrderRef", SqlDbType.VarChar, 20) { Value = orderRef });
```

Matching the length also matters: parameters with varying lengths can produce **many cached plans** for the same statement.

**Finding them across the workload:**

```sql
SELECT TOP (50) qs.total_worker_time, st.text, qp.query_plan
FROM sys.dm_exec_query_stats AS qs
CROSS APPLY sys.dm_exec_sql_text(qs.sql_handle) AS st
CROSS APPLY sys.dm_exec_query_plan(qs.plan_handle) AS qp
WHERE CAST(qp.query_plan AS nvarchar(max)) LIKE N'%CONVERT_IMPLICIT%'
ORDER BY qs.total_worker_time DESC;
```

Treat that as a shortlist: not every `CONVERT_IMPLICIT` is harmful. The harmful ones are on the **column side** of a seekable predicate, and the plan warns "Type conversion in expression may affect CardinalityEstimate" or "SeekPlan".

**Other engines.** PostgreSQL has its own version: comparing an indexed `bigint` column with a `numeric` value, or a `text` column through a function, can stop index use; `EXPLAIN` shows the cast. In Cosmos DB, types matter for the index too: `"40017"` and `40017` are different values, so a query with the wrong type quietly returns nothing.

**What great candidates add:**
- Joins between columns of different types (an `int` key joined to a `varchar` copy of it) cause the same problem and are worse, because they hit every row of both sides.
- The deeper fix is a **typed boundary**: a shared mapping convention in the ORM for every string column, reviewed in pull requests.

**Red flags:**
- "Just make every column `nvarchar`" without counting the storage and index cost.
- Not knowing what data type precedence is.
- Blaming the index when the plan says `CONVERT_IMPLICIT`.

**Interviewer follow-up:** *Why does the conversion hit the column rather than the parameter?*

**Answer:** Because SQL Server converts the lower-precedence type to the higher one. `nvarchar` outranks `varchar`, so the `varchar` column is converted. If the column were `nvarchar` and the parameter `varchar`, the parameter would be converted once and the seek would survive. Precedence decides which side pays.

**Interviewer follow-up:** *How would you stop this class of bug coming back?*

**Answer:** Three guardrails. An ORM convention that maps every `varchar` column explicitly. A CI check that runs key queries against a test database and fails if their plans contain `CONVERT_IMPLICIT` on an indexed column. And a weekly Query Store review of top-CPU queries for conversion warnings. Gangadhar added all three after month 2.

---

### Q20. An index fixes a read and slows the writes. How do you balance read and write trade-offs?

**The interviewer's exact follow-up:** *"You add a new non-clustered covering index to fix a slow checkout query, and checkout latency drops from 4 seconds to 15ms—but batch order inserts suddenly slow down by 40% and transaction log growth spikes. Why did that happen, and how do you balance read vs. write trade-offs?"*

**Short answer:** Every non-clustered index is a **second, sorted copy** of some columns that must be maintained on **every insert, every delete and every update of its columns**, inside the same transaction, and every change is **logged**. A wide covering index with many `INCLUDE` columns makes each insert write more bytes. If its **leading key isn't ever-increasing** (for example `(MerchantId, Status, CreatedAt)`), batch inserts land on random leaf pages, causing **page splits**, which are fully logged, plus more dirty pages and latch contention. So inserts did more I/O and more log per row: slower batches and log growth. You balance it by **measuring both sides** (reads saved vs writes added), **narrowing** the index, choosing a key order that inserts well, **consolidating** overlapping indexes, using **filtered** indexes, and moving read-heavy work to replicas or read models where possible.

**Full answer:**

The analogy: you add a second, alphabetical copy of the order book at the front desk so staff can find orders instantly. Now every new order has to be written twice, and the second copy is alphabetical, so each new entry goes in the middle, and when a page is full you have to rewrite it onto two pages.

**ShopScale's version.** In month 1, after the "My orders" fix in [Chapter 2](#db-indexing), several teams added indexes for their own pages. One of them fixed the checkout status lookup:

```sql
CREATE INDEX IX_Orders_MerchantId_Status_CreatedAt
ON dbo.Orders (MerchantId, Status, CreatedAt)
INCLUDE (CustomerId, Total, Currency, ItemCount, ShippingMethod, PaymentRef)
WITH (ONLINE = ON);
```

Checkout dropped from **4 seconds to 15 ms**. By week 3 `dbo.Orders` carried **eleven** non-clustered indexes, and the nightly marketplace import, which inserts orders from partner channels in batches of 10,000, ran **40% slower**, with the log generation rate during the import doubled.

```mermaid
flowchart TB
  I["One batch INSERT of 10,000 orders"]
  CI["Clustered index<br/>append at the end, OrderSeq ascending"]
  N1["Existing narrow indexes<br/>mostly appends"]
  NEW["New covering index<br/>MerchantId first, random positions"]
  PS["Page splits<br/>half a page moved, fully logged"]
  LOG["Transaction log<br/>more bytes per row"]
  I --> CI
  I --> N1
  I --> NEW
  NEW --> PS
  CI --> LOG
  N1 --> LOG
  NEW --> LOG
  PS --> LOG
```

**Why, in four mechanisms:**

1. **One more structure per row.** Each insert now writes to the clustered index plus every non-clustered index: twelve structures by week 3. One more isn't a small fraction of extra work if the new one is the most expensive.
2. **Width.** Six included columns made each index row large, so each insert logged far more bytes for that index than for the narrow ones.
3. **Insert position.** The clustered index appends (`OrderSeq` ascending). The new index is ordered by `MerchantId`, so a batch spanning thousands of merchants touches thousands of different leaf pages, many of them full: **page splits**, each one logged and each one dirtying extra pages.
4. **Updates too.** `Status` is a **key** column. Every status change (paid, packed, shipped) now **moves** the row within the new index: a delete and an insert, both logged.

**How to prove it before arguing about it:**

```sql
-- Reads vs writes per index since the last restart
SELECT i.name, s.user_seeks, s.user_scans, s.user_lookups, s.user_updates
FROM sys.dm_db_index_usage_stats AS s
JOIN sys.indexes AS i ON i.object_id = s.object_id AND i.index_id = s.index_id
WHERE s.database_id = DB_ID() AND s.object_id = OBJECT_ID('dbo.Orders');

-- Page splits and latch waits per index
SELECT i.name, os.leaf_allocation_count, os.page_latch_wait_count, os.page_latch_wait_in_ms
FROM sys.dm_db_index_operational_stats(DB_ID(), OBJECT_ID('dbo.Orders'), NULL, NULL) AS os
JOIN sys.indexes AS i ON i.object_id = os.object_id AND i.index_id = os.index_id;
```

A high `leaf_allocation_count` on the new index during the batch window confirms the splits. Log bytes per batch, from `sys.dm_db_resource_stats` (`avg_log_write_percent`) or log backup sizes, quantify the log side.

**How you balance it:**

| Lever | Effect on reads | Effect on writes |
|---|---|---|
| Narrow the `INCLUDE` list to what checkout really returns | Same seek; maybe a few lookups | Fewer bytes logged per row |
| Take `Status` out of the key (or into `INCLUDE`) if the query only filters it lightly | Slightly more rows read in the range | No row movement on status changes |
| **Filtered index** on open orders only (`WHERE Status IN ('Pending','Paid')`) | Smaller, hotter index for checkout | Historic orders no longer maintained |
| Consolidate with an existing `(MerchantId, ...)` index | One index serves both | One fewer structure |
| Fill factor on this index only | Slightly more pages to read | Fewer splits between rebuilds |
| Sort the batch by the index key before inserting | None | Fewer random pages touched |
| Serve the read elsewhere: a named replica, or the `orders-view` read model | Off the primary | No index on the primary at all |

ShopScale kept the read win and recovered the write cost in the week-3 index audit: `sys.dm_db_index_usage_stats` showed which indexes earned their writes, eleven non-clustered indexes became **six**, a **filtered** index replaced the old status index, and the batch import was sorted by `MerchantId`. The import returned to its old speed.

**The general rule.** An index is worth it when **(reads it saves × their frequency × their business value)** beats **(writes it adds × their frequency)**. Checkout reads are on the revenue path at thousands per minute; the batch is nightly. A 15% slower batch might be fine; 40% plus log pressure that threatens the RPO isn't. Say the trade-off as numbers and a business decision, not a preference.

**Cross-engine echo.** In PostgreSQL, every extra index also **kills HOT updates** for any update touching its columns ([Q27](#db-interview-tier2/h-q27-what-is-a-hot-update-and-how-do-you-get-more-of-them)). In Cosmos DB, indexing every path roughly doubled ShopScale's **write RUs** ([Q35](#db-interview-tier2/h-q35-how-does-the-indexing-policy-affect-write-cost-in-cosmos-db-and-how-do-you-tune-it)). Same law, three currencies. The background is in System Design's [indexes: the price of fast reads](#sd-storage-engines/h-10-indexes-the-price-of-fast-reads), and [Chapter 2](#db-indexing) has the full ShopScale index review.

**What great candidates add:**
- **Log growth affects more than disk**: it slows log backups, increases replication and geo-replication lag, and lengthens recovery. In Hyperscale it's throughput through the log service.
- `sys.dm_db_index_usage_stats` resets on restart and failover, so collect it over time before dropping anything.
- For very large one-off loads, disabling and rebuilding a non-clustered index can be cheaper than maintaining it row by row, but never on a live OLTP table that checkout reads.

**Red flags:**
- "Indexes only cost disk space."
- Proposing to drop the index without measuring how many reads it serves.
- Not mentioning page splits or key order.

**Interviewer follow-up:** *Why did the log grow more than the data?*

**Answer:** Because the log records every change, including the internal ones. A page split logs the new page allocation and every row moved; a key update logs a delete and an insert in the index; and the log keeps all of it until a log backup (and any replica) has it. The data file only grows by the net new rows, while the log carries all the churn in between.

**Interviewer follow-up:** *Checkout and the batch both matter. How do you decide, as a principal, who gets the index?*

**Answer:** Put both on the same scale: checkout's SLO (p99 under 300 ms, as Prakash wants) and its revenue per minute against the batch's completion window and the RPO the log growth threatens. Then look for the design that satisfies both, which is almost always a narrower or filtered index plus a change to the batch, rather than a winner and a loser. Write the decision as an ADR with the numbers, and set a review when the order volume doubles.

---
## SQL Server concurrency

### Q21. RCSI vs snapshot isolation: what's the difference, and which would you use where?

**Short answer:** Both use **row versioning**, so readers don't take shared locks and don't block writers. **RCSI** (read committed snapshot isolation) is a database setting that changes the meaning of read committed: **each statement** sees data as of the moment **that statement** started. **Snapshot isolation** is a separate level a session must opt into: **the whole transaction** sees data as of its first read, and if it tries to update a row someone else changed after that, it fails with an **update conflict** (error 3960). RCSI is the low-friction default for OLTP readers (and is on by default in Azure SQL Database); snapshot is for multi-statement reads that must be consistent with each other, such as a report or a reconciliation, with retry logic for writes.

**Full answer:**

The analogy: RCSI is taking a fresh photo of the whiteboard every time you glance at it. Snapshot isolation is taking one photo at the start of the meeting and working from that all meeting; if you then try to rub out something on the real board that changed since your photo, you're told to start again.

```mermaid
sequenceDiagram
  participant T1 as Report transaction
  participant DB as dbo.Orders
  participant T2 as Checkout
  T1->>DB: Statement 1, SUM of Total
  DB-->>T1: 1,000,000 dollars
  T2->>DB: INSERT order of 500 dollars and COMMIT
  T1->>DB: Statement 2, SUM of Total again
  Note over T1,DB: RCSI returns 1,000,500, a new snapshot per statement
  Note over T1,DB: Snapshot returns 1,000,000, one snapshot per transaction
```

| | RCSI | Snapshot isolation |
|---|---|---|
| How you turn it on | `ALTER DATABASE ... SET READ_COMMITTED_SNAPSHOT ON` | `ALLOW_SNAPSHOT_ISOLATION ON`, then `SET TRANSACTION ISOLATION LEVEL SNAPSHOT` per session |
| Snapshot taken at | Start of each statement | First data access in the transaction |
| Consistent across statements? | No | Yes |
| Write-write conflict | Waits for the lock, then updates the latest version | Error 3960, transaction rolled back |
| Code changes needed | Usually none | Opt-in plus retry logic |
| Default in Azure SQL Database | On | Allowed, but not used unless a session asks |

**ShopScale, month 3.** The on-premises order warehouse, `OrderWarehouse`, ran plain locking read committed. A 20-minute finance reconciliation report took shared locks and held up checkout writes replicated into the warehouse; checkout writes in turn blocked the next report. Gangadhar turned on **RCSI** for the warehouse and switched the settlement report to **snapshot isolation**, because finance needed its three statements (totals, refunds, fees) to agree with each other. The report never writes, so update conflicts can't happen.

**Where the versions go.** In SQL Server, versions live in **tempdb**, or in the **persistent version store** in the user database when accelerated database recovery is on (as it is in Azure SQL Database). A long-running snapshot transaction keeps old versions alive, so the version store grows; watch `sys.dm_tran_active_snapshot_database_transactions` and `sys.dm_tran_persistent_version_store_stats`.

**What great candidates add:**
- RCSI can **change results** of code that relied on blocking: a "check, then insert" that used to wait for the other writer now reads the last committed value and goes ahead. Use `UPDLOCK` or a unique constraint for such logic.
- PostgreSQL's read committed **is** effectively RCSI (snapshot per statement), and its repeatable read is snapshot isolation, raising a serialization failure on write-write conflict. The concept transfers; the error codes don't.
- The lock-side improvement that pairs with RCSI in Azure SQL is optimized locking ([Q22](#db-interview-tier2/h-q22-what-is-optimized-locking-and-what-do-tid-locking-and-lock-after-qualification-change)).

**Red flags:**
- "RCSI and snapshot are the same thing."
- Turning on snapshot isolation for writers without retry logic.
- Not knowing where versions are stored.

**Interviewer follow-up:** *After moving to Azure SQL Database, an overselling bug appears in inventory reservation that never happened on premises. Why?*

**Answer:** On premises, under locking read committed, the reservation code read the stock level with a shared lock and could be forced to wait for a concurrent writer. In Azure SQL Database, RCSI is on, so the read returns the last committed value without waiting, and two sessions both see "1 left". The code relied on blocking it didn't ask for. Fix it with an atomic conditional update (`UPDATE ... SET Qty = Qty - 1 WHERE Sku = @Sku AND Qty >= 1`) or an explicit `UPDLOCK` read, not by turning RCSI off.

**Interviewer follow-up:** *Can you turn on RCSI without downtime?*

**Answer:** `READ_COMMITTED_SNAPSHOT ON` needs no other active connections in the database at the moment it switches, so on a busy server you either add `WITH ROLLBACK IMMEDIATE` in a quiet window (killing open transactions) or wait. Test the version-store load first. In Azure SQL Database it's already on, so the question doesn't arise.

---

### Q22. What is optimized locking, and what do TID locking and lock after qualification change?

**Short answer:** **Optimized locking** is a SQL Server Database Engine feature, **always on in Azure SQL Database** and part of SQL Server 2025, that cuts how many locks writers hold and for how long. It has two parts. **Transaction ID (TID) locking**: a modifying transaction holds one lock on its own transaction ID instead of keeping row and page locks on everything it changed until commit; row locks are released as soon as each row is modified. **Lock after qualification (LAQ)**: with **RCSI**, an `UPDATE` or `DELETE` evaluates its `WHERE` clause against the latest committed version **without taking update locks**, and only locks the rows that qualify. The result is less lock memory, far fewer **lock escalations** and fewer blocking chains between writers. It builds on accelerated database recovery.

**Full answer:**

The analogy: in a busy library, the old rule was that a borrower kept a reservation tag on every book they touched until they left the building. With TID locking, the borrower wears one badge saying "transaction 812 at work", and anyone who meets a book that transaction 812 changed waits on the badge, not on a tag per book. LAQ is browsing the shelves without putting your hand on every book: you only grab the ones you actually want.

```mermaid
flowchart LR
  subgraph Before["Classic locking"]
    B1["UPDATE scans 50,000 rows"] --> B2["U lock on each row checked"]
    B2 --> B3["X lock held on 5,000 changed rows<br/>until commit"]
    B3 --> B4["Escalation to a table lock"]
  end
  subgraph After["Optimized locking"]
    A1["UPDATE reads committed versions<br/>no U locks"] --> A2["Lock only qualifying rows,<br/>briefly"]
    A2 --> A3["One TID lock held to commit"]
  end
```

**Check whether it's on:**

```sql
SELECT name, is_read_committed_snapshot_on, is_accelerated_database_recovery_on, is_optimized_locking_on
FROM sys.databases
WHERE name = DB_NAME();
```

(Column names: shape only, check the current docs; `DATABASEPROPERTYEX` also exposes it.)

**ShopScale, month 3.** On Black Friday, the reservation expiry job ran one `UPDATE` on `dbo.Inventory`, joined to `dbo.InventoryReservations`, that touched 6,200 rows at 00:40. It ran inside a .NET `TransactionScope`, which defaults to SERIALIZABLE, so even on Azure SQL Database it held every row and key-range lock until commit and escalated to a table lock past about 5,000 locks ([Q23](#db-interview-tier2/h-q23-what-is-lock-escalation-and-how-do-you-stop-a-5-000-row-update-from-locking-the-whole-table)), which then blocked checkout. Optimized locking only releases locks early at READ COMMITTED and RCSI. Once the service set `IsolationLevel.ReadCommitted` (RCSI in Azure SQL Database), the same job held one TID lock plus short-lived row locks, never escalated, and checkout kept flowing. The isolation level, not the platform, decided whether optimized locking could help; [Chapter 4](#db-concurrency) has the full timeline.

**What it doesn't do:**

- Two transactions updating the **same row** still conflict; one waits.
- Deadlocks are rarer but still possible, especially across tables in different orders.
- LAQ needs RCSI; without it you get TID locking only.
- On Azure SQL Managed Instance, availability depends on the update policy; sources differ, so check the current docs.

**What great candidates add:**
- With LAQ, if a qualifying row changes between evaluation and locking, the engine **re-evaluates** the predicate on the newest version; under heavy contention on the same rows that re-evaluation costs work.
- Monitoring changes: blocking now shows waits on `XACT` (transaction) resources rather than only `KEY` or `PAGE` locks, so update your blocking queries and runbooks.

**Red flags:**
- "Optimized locking means no blocking."
- Not connecting LAQ to RCSI.
- Not knowing it's on by default in Azure SQL Database.

**Interviewer follow-up:** *Your blocking dashboard stopped showing row-lock waits after the move to Azure SQL. Did blocking disappear?*

**Answer:** Not necessarily. With TID locking, a session that wants a row changed by an uncommitted transaction waits on that transaction's **TID lock**, which surfaces as an `XACT` resource in `sys.dm_tran_locks` and in blocked-process reports. Dashboards that filter on `KEY` and `PAGE` resources miss it. Update the queries, then compare blocking time before and after.

**Interviewer follow-up:** *Why does LAQ reduce deadlocks between two updates on the same table?*

**Answer:** Classic updates take **update locks on every row they read** while qualifying, so two updates scanning overlapping ranges in different orders can grab locks the other needs. With LAQ, qualification reads committed versions without locks, so each update only locks the rows it will actually change. Fewer locks held, in fewer places, means fewer cycles.

---

### Q23. What is lock escalation, and how do you stop a 5,000-row update from locking the whole table?

**Short answer:** SQL Server tracks locks in memory. When a single statement acquires **about 5,000 locks on one object** (one table or index, or one partition), or lock memory runs short, the engine tries to **escalate**: replace the many row or page locks with **one table (or partition) lock**. That saves memory but blocks everyone else who needs that table. You avoid it by **batching** changes below the threshold, by giving the statement a good index so it locks fewer rows, by using partition-level escalation (`LOCK_ESCALATION = AUTO`) on partitioned tables, and, on Azure SQL Database, by relying on **optimized locking**, which keeps far fewer locks. Disabling escalation is a last resort.

**Full answer:**

The analogy: a hotel giving out room keys. Handing out 5,000 individual keys to one tour group is a lot of paperwork, so the manager gives them a master key for the whole floor. Efficient for the hotel; useless for every other guest who wanted a room on that floor.

```mermaid
stateDiagram-v2
  [*] --> RowLocks: UPDATE starts
  RowLocks --> RowLocks: Each changed row takes an X lock
  RowLocks --> TryEscalate: About 5,000 locks on one object
  TryEscalate --> TableLock: No conflicting locks held by others
  TryEscalate --> RowLocks: Conflict, retry after more locks
  TableLock --> [*]: COMMIT releases it
  RowLocks --> [*]: COMMIT releases them
```

**ShopScale, month 3.** At 00:40 on Black Friday, the reservation expiry job released abandoned reservations in `dbo.Inventory` in one statement. It touched **6,200 rows** at SERIALIZABLE, crossed the 5,000-lock threshold, escalated to a table lock, and checkout's reservations queued behind it for 40 seconds. Part of the fix was batching, at most 2,000 rows per transaction. The same pattern fixes the nightly price sync, which updates a merchant's whole catalogue snapshot in `dbo.Inventory`:

```sql
DECLARE @rows int = 1;
WHILE @rows > 0
BEGIN
    UPDATE TOP (2000) i
    SET i.ListPrice = s.NewPrice, i.PriceSyncedAt = SYSUTCDATETIME()
    FROM dbo.Inventory AS i
    JOIN staging.PriceSync AS s ON s.Sku = i.Sku AND s.WarehouseId = i.WarehouseId
    WHERE i.PriceSyncedAt < s.BatchStartedAt;

    SET @rows = @@ROWCOUNT;
END;
```

Each batch commits quickly, holds under 5,000 locks, and lets checkout in between. The predicate must make progress (here, `PriceSyncedAt`) and be **indexed**, or each batch scans the table again.

**Your options, in order:**

| Option | Effect | Cost |
|---|---|---|
| Batch the change | Each statement stays under the threshold | More round trips; not atomic as a whole |
| Index the `WHERE` clause | Fewer rows read and locked | Write cost of the index |
| `LOCK_ESCALATION = AUTO` on a partitioned table | Escalates to the partition, not the table | Only helps if other work is on other partitions |
| Optimized locking (Azure SQL Database) | Far fewer locks held | Platform-dependent |
| RCSI | Readers stop caring about writers' locks | Doesn't help writer-vs-writer |
| `LOCK_ESCALATION = DISABLE` or trace flags | No escalation | Lock memory can grow until the instance suffers |

**Seeing it happen:**

```sql
-- Escalation attempts and successes per index
SELECT OBJECT_NAME(os.object_id) AS table_name, i.name AS index_name,
       os.index_lock_promotion_attempt_count, os.index_lock_promotion_count
FROM sys.dm_db_index_operational_stats(DB_ID(), NULL, NULL, NULL) AS os
JOIN sys.indexes AS i ON i.object_id = os.object_id AND i.index_id = os.index_id
WHERE os.index_lock_promotion_count > 0;
```

The `lock_escalation` Extended Events event shows each escalation with its statement.

**What great candidates add:**
- The threshold counts locks **per statement per object reference**, and escalation goes **straight to the table or partition**, never from row to page.
- Escalation **fails silently and retries** if another session holds an incompatible lock; that's why "attempts" and "successes" differ.
- PostgreSQL **never escalates** row locks: row locks are stored in the tuple header, not in a lock table, so there's no memory reason to. It has other problems (multixacts, `FOR UPDATE` contention) instead.

**Red flags:**
- "Turn on trace flag 1211 to disable escalation" as the first answer.
- Batching without an index on the batching predicate.
- Thinking escalation goes row to page to table.

**Interviewer follow-up:** *You batched the update, but checkout still waits. What next?*

**Answer:** Check what it waits on. If each batch still scans the table, it holds locks on rows it reads under locking read committed and takes time: add the index. If checkout touches the same rows, the conflict is real and you need a different schedule or a smaller batch. If it's a different table, look for a trigger or foreign-key check that touches more than you think. The blocked-process report or `sys.dm_exec_requests` with `blocking_session_id` tells you which.

**Interviewer follow-up:** *Why not just wrap the whole price sync in one transaction for atomicity?*

**Answer:** Because one transaction of 200,000 rows holds every lock until commit, escalates, grows the log and can't be truncated until it ends. If atomicity matters (prices must flip together), load into a **staging table** and switch with a short, quick operation (a partition `SWITCH`, a synonym flip, or a version column the readers filter on), so the long work happens outside the hot table.

---

## PostgreSQL MVCC, indexes and operations

### Q24. Why is a 60 GB table taking 400 GB on disk? Explain bloat and the xmin horizon.

**Short answer:** In PostgreSQL, an `UPDATE` writes a **new tuple** and marks the old one **dead**; a `DELETE` just marks it dead. Space is only reusable after **vacuum** removes dead tuples that **no running transaction can still see**. The oldest snapshot still in use sets the **xmin horizon**: dead tuples newer than it can't be removed. A long-running transaction, an abandoned replication slot, a forgotten prepared transaction or a replica with `hot_standby_feedback` can hold that horizon back for hours, so every update in that time leaves garbage behind. The table and its indexes **bloat**: more pages to scan, worse cache hit ratio, slower everything. Plain vacuum makes the space reusable but rarely returns it to the operating system; you need a rewrite (`VACUUM FULL`, `pg_repack`, or PostgreSQL 19's `REPACK (CONCURRENTLY)`) to shrink the files.

**Full answer:**

The analogy: an office where nobody may shred an old version of a document while anyone might still be reading it. One person who opened a document on Monday and never closed it means nothing printed since Monday can be shredded. By Friday the office is full of paper.

**ShopScale, month 4.** Kamala's `ledger.entries` table held **60 GB of live data in 400 GB on disk**. Every payment updates a status column several times (authorised, captured, settled), so the table produces dead tuples at a steady rate. A finance reporting tool had opened a `REPEATABLE READ` transaction for a month-end reconciliation **eleven days** earlier, and the session sat **idle in transaction** after the analyst closed the laptop. An orphaned logical replication slot, `cdc_trial`, was pinning 41 GB of WAL as well.

```mermaid
sequenceDiagram
  participant BI as Finance reporting session
  participant PG as PostgreSQL
  participant AV as Autovacuum
  participant Pay as Payment service
  BI->>PG: BEGIN REPEATABLE READ and SELECT, snapshot at xid 1000
  Note over BI: Idle in transaction for 11 days
  Pay->>PG: Millions of UPDATEs, xids 1001 onwards
  AV->>PG: Vacuum ledger.entries
  PG-->>AV: Dead tuples newer than xmin 1000 must stay
  Note over PG: Table and indexes keep growing
```

**Find the horizon holder:**

```sql
-- Sessions holding old snapshots
SELECT pid, usename, state, xact_start, backend_xmin, left(query, 60) AS query
FROM pg_stat_activity
WHERE backend_xmin IS NOT NULL
ORDER BY age(backend_xmin) DESC
LIMIT 5;

-- Replication slots holding it
SELECT slot_name, active, xmin, catalog_xmin, restart_lsn
FROM pg_replication_slots;

-- Forgotten prepared transactions
SELECT gid, prepared, owner FROM pg_prepared_xacts;

-- Dead tuples and last vacuum per table
SELECT relname, n_live_tup, n_dead_tup, last_autovacuum
FROM pg_stat_user_tables
ORDER BY n_dead_tup DESC
LIMIT 10;
```

**The fix, in order:**

1. **End the holder**: `SELECT pg_terminate_backend(pid)` for the idle transaction (after telling its owner), drop an abandoned slot.
2. **Let vacuum catch up**: run `VACUUM (VERBOSE) ledger.entries;` and watch `n_dead_tup` fall.
3. **Reclaim the space** if you need it back: `pg_repack` (an extension; check availability on your platform) or, on PostgreSQL 19, `REPACK (CONCURRENTLY)`, both of which rewrite without a long exclusive lock. `VACUUM FULL` also works but locks the table for the duration.
4. **Guard against recurrence**: set `idle_in_transaction_session_timeout` for application and BI roles, alert on transaction age and slot lag, and tune autovacuum for the table ([Q25](#db-interview-tier2/h-q25-how-do-you-tune-autovacuum-for-a-hot-table-like-a-payments-ledger)).

```sql
ALTER ROLE finance_reporting SET idle_in_transaction_session_timeout = '15min';
```

The deep dive is [Chapter 5](#db-postgres-mvcc).

**What great candidates add:**
- **Index bloat** often matters more than heap bloat: B-tree pages emptied by deletes are only partly recycled, and `REINDEX CONCURRENTLY` rebuilds them online.
- A read replica with `hot_standby_feedback = on` reports its oldest query's xmin to the primary, so a long query **on the replica** bloats the **primary**.
- Not every update creates bloat that needs vacuum: **HOT updates** can be cleaned up page by page ([Q27](#db-interview-tier2/h-q27-what-is-a-hot-update-and-how-do-you-get-more-of-them)).

**Red flags:**
- "Run `VACUUM FULL` nightly."
- Not knowing that updates create new tuples.
- Tuning autovacuum harder while the xmin horizon is still held back.

**Interviewer follow-up:** *Autovacuum runs every minute on that table, yet `n_dead_tup` keeps rising. What's going on?*

**Answer:** Vacuum is running but can't remove anything, because the dead tuples are newer than the xmin horizon. `VACUUM (VERBOSE)` says so: it reports dead tuples that are "not yet removable" and the oldest xmin. More workers or a lower threshold won't help. Find and end what's holding the horizon.

**Interviewer follow-up:** *Why doesn't plain `VACUUM` give the 340 GB back to the disk?*

**Answer:** Plain vacuum marks space as free **inside** the table's pages (recorded in the free space map) for future inserts and updates; it only truncates empty pages at the very **end** of the file. Live tuples are spread through the file, so the end is rarely empty. To return space you must rewrite the table compactly, which is what `VACUUM FULL`, `pg_repack` and `REPACK (CONCURRENTLY)` do.

---
### Q25. How do you tune autovacuum for a hot table like a payments ledger?

**Short answer:** Autovacuum triggers on a table when its dead tuples exceed **`autovacuum_vacuum_threshold` + `autovacuum_vacuum_scale_factor` × live rows** (defaults 50 and 0.2, so 20% of the table). On a big, hot table, 20% is far too late: on ShopScale's 310-million-row ledger that's about 62 million dead tuples before vacuum even starts. Tune **per table**: lower the scale factor (or set it to 0 and use a fixed threshold), raise the **cost limit** so each run does more work before it pauses, and make sure there are enough **workers** and **memory** for the indexes. Then measure: dead tuples, time since last autovacuum, and how long runs take. And none of it works while the xmin horizon is held back ([Q24](#db-interview-tier2/h-q24-why-is-a-60-gb-table-taking-400-gb-on-disk-explain-bloat-and-the-xmin-horizon)).

**Full answer:**

The analogy: an office cleaner who only comes when a fifth of the bins are full. In a small office that's fine. In a building with a thousand bins, by the time 200 overflow, the corridors are already blocked. You want the cleaner to come per floor, more often, and to work faster when they come.

**The knobs that matter:**

| Setting | Default | What it controls | Ledger setting at ShopScale |
|---|---|---|---|
| `autovacuum_vacuum_scale_factor` | 0.2 | Fraction of live rows that must be dead | 0.01 on `ledger.entries` |
| `autovacuum_vacuum_threshold` | 50 | Fixed number added to the above | 10,000 |
| `autovacuum_vacuum_insert_scale_factor` | 0.2 | Vacuum after inserts, for freezing and the visibility map | 0.01 on `ledger.entries` |
| `autovacuum_vacuum_cost_limit` | -1 (uses `vacuum_cost_limit`, 200) | Work done before each pause | 2,000 on the ledger |
| `autovacuum_vacuum_cost_delay` | 2 ms | Pause length | 1 ms on the ledger |
| `autovacuum_max_workers` | 3 | Parallel workers across all tables | 6 (needs a restart; shared cost budget) |
| `autovacuum_work_mem` / `maintenance_work_mem` | -1 / 64 MB | Memory for dead tuple ids per pass | 1 GB, so one pass covers all indexes |

Defaults are from recent PostgreSQL versions; check your version's documentation, as some defaults and new limits have changed between releases.

```sql
ALTER TABLE ledger.entries SET (
  autovacuum_vacuum_scale_factor = 0.01,
  autovacuum_vacuum_threshold = 10000,
  autovacuum_vacuum_insert_scale_factor = 0.01,
  autovacuum_vacuum_cost_limit = 2000,
  autovacuum_vacuum_cost_delay = 1,
  autovacuum_analyze_scale_factor = 0.005
);
```

On flexible server, server-wide settings such as `autovacuum_max_workers` are **server parameters** (portal, CLI or Bicep); per-table settings use `ALTER TABLE` as above.

**ShopScale, month 4.** Once the idle finance session was gone, Kamala tuned the ledger as in the table. Autovacuum went from one multi-hour run a day to many short runs each hour, dead tuples stayed under 1% of the table, and the cache hit ratio for ledger reads climbed back. She also added an alert on `n_dead_tup / n_live_tup > 0.05` and on autovacuum not having run on the ledger for 6 hours.

```mermaid
flowchart LR
  U["Updates create<br/>dead tuples"]
  T{"Dead tuples over<br/>threshold plus scale x rows?"}
  W["Worker free?"]
  V["Vacuum the table<br/>heap, then each index"]
  C["Cost limit reached,<br/>sleep for cost delay"]
  U --> T
  T -->|"yes"| W
  W -->|"yes"| V
  V --> C
  C --> V
```

**What great candidates add:**
- The **cost limit is shared** across all active workers, so adding workers without raising the limit makes each one slower.
- Vacuum processes **every index** on the table; if `autovacuum_work_mem` is too small to hold all the dead tuple ids, it scans the indexes several times. Recent versions store dead tuple ids far more compactly, which helps.
- **Analyze matters too**: tuning `autovacuum_analyze_scale_factor` keeps planner statistics fresh on the same hot tables.

**Red flags:**
- "Turn autovacuum off and run a nightly `VACUUM`."
- Only changing global settings for one hot table.
- Raising `autovacuum_max_workers` without raising the cost limit.

**Interviewer follow-up:** *How do you know autovacuum is keeping up, as a single metric?*

**Answer:** Dead tuple ratio over time per hot table (`n_dead_tup / n_live_tup` from `pg_stat_user_tables`), with the age of the last autovacuum beside it. If the ratio climbs steadily between runs and never comes back down, vacuum is losing. Pair it with the oldest transaction age, so you can tell "vacuum is too slow" from "vacuum is blocked".

**Interviewer follow-up:** *Why do append-only tables need vacuum at all?*

**Answer:** They don't create dead tuples, but vacuum also **sets the visibility map** (so index-only scans can skip heap fetches) and **freezes** old tuples, which prevents wraparound. Without insert-triggered autovacuum, a huge append-only table like `events.page_views` would only be visited by a heavy anti-wraparound vacuum, all at once.

---

### Q26. What is transaction ID wraparound, and what do you do when you see the warning?

**Short answer:** PostgreSQL stamps each tuple with the **32-bit transaction ID** that created it. Comparisons are circular: about **2 billion** IDs are "in the past" and 2 billion "in the future". If old tuples aren't **frozen** (marked as visible to everyone, regardless of ID) before the counter advances about 2 billion transactions past them, they would suddenly appear to be in the future and **vanish**. To prevent that, autovacuum runs an **aggressive anti-wraparound vacuum** once a table's oldest unfrozen ID is older than `autovacuum_freeze_max_age` (default **200 million**), and if things still fall behind, PostgreSQL warns, then **stops assigning new transaction IDs** to protect the data. The response: find what's blocking freezing (usually the same xmin holders as bloat), remove it, and vacuum the oldest tables first.

**Full answer:**

The analogy: a clock with only 12 hours. "3 o'clock" is unambiguous if you know it's within six hours either side of now. Leave a note stamped "3" for more than six hours and nobody can tell whether it's from this morning or this afternoon. **Freezing** is replacing the time on old notes with "long ago".

```mermaid
stateDiagram-v2
  [*] --> Normal: age of datfrozenxid low
  Normal --> AntiWraparound: oldest unfrozen xid older than 200 million
  AntiWraparound --> Normal: freeze completes
  AntiWraparound --> Warning: freezing blocked or too slow
  Warning --> Normal: blocker removed, vacuum completes
  Warning --> Protective: too few xids left
  Protective --> Normal: manual VACUUM in single-user or admin action
```

**ShopScale, month 4, the second alarm.** The same 11-day idle transaction that bloated the ledger also stopped freezing everywhere in the database. The alert Kamala had set on `age(datfrozenxid)` at 1 billion fired at 1.23 billion, about 57% of the way to wraparound. At about 110 million transaction IDs a day, the log would have started printing wraparound warnings within about eight days. Kamala's runbook:

```sql
-- 1. How close is each database?
SELECT datname, age(datfrozenxid) AS xid_age
FROM pg_database ORDER BY xid_age DESC;

-- 2. Which tables are oldest?
SELECT c.oid::regclass AS table_name, age(c.relfrozenxid) AS xid_age,
       pg_size_pretty(pg_total_relation_size(c.oid)) AS size
FROM pg_class c
WHERE c.relkind IN ('r', 'm', 't')
ORDER BY age(c.relfrozenxid) DESC
LIMIT 10;

-- 3. Remove the blocker (idle transaction, slot, prepared transaction), then
VACUUM (FREEZE, VERBOSE) ledger.entries;
```

She vacuumed the oldest tables first, with a higher cost limit, while checkout kept running. The age fell back under 200 million within three days.

**Guardrails:**

| Guardrail | Why |
|---|---|
| Alert on `age(datfrozenxid)` at, say, 500 million and 1 billion | Long before PostgreSQL's own warnings |
| Alert on oldest transaction age and replication slot lag | The usual blockers |
| `idle_in_transaction_session_timeout` for app and BI roles | Removes the commonest blocker |
| Insert-triggered autovacuum on append-only tables | Freezes as it goes |
| Watch **multixact** age too (`mxid_age(datminmxid)`) | Row locks shared by several transactions use a separate counter that can also wrap |

**What great candidates add:**
- Anti-wraparound autovacuum **can't be cancelled** by lock conflicts the way normal autovacuum yields, so it can block DDL; that's often the first time teams notice it.
- Freezing writes to every old page, so it causes a **burst of I/O and WAL**. Regular insert-triggered vacuums spread that cost out.
- The exact warning and stop thresholds have changed across versions; quote the mechanism and check your version's docs for the numbers.

**Red flags:**
- "Restart the server to reset transaction IDs."
- Not knowing that freezing is the fix.
- No monitoring of `datfrozenxid` age.

**Interviewer follow-up:** *Why is wraparound more dangerous on a quiet database with one huge table than on a busy one?*

**Answer:** Busy small tables get vacuumed often, so they freeze as they go. A huge, rarely-updated table may never cross the dead-tuple threshold, so the first vacuum it gets is the anti-wraparound one, which has to read and freeze the whole table at once. That can take hours and a lot of I/O. Insert-triggered vacuum and a lower `autovacuum_freeze_max_age` on that table spread the work.

**Interviewer follow-up:** *Can a read replica cause wraparound pressure on the primary?*

**Answer:** Yes, through `hot_standby_feedback = on` (the replica's oldest query holds back the primary's xmin) or through a logical replication slot whose consumer has stopped (the slot holds `catalog_xmin`). Both stop freezing on the primary. Alert on slot lag and long replica queries, and drop slots that have no consumer.

---

### Q27. What is a HOT update, and how do you get more of them?

**Short answer:** A **heap-only tuple (HOT) update** happens when an `UPDATE` changes **no indexed column** and the **new tuple fits on the same page** as the old one. PostgreSQL then writes the new version on that page and chains it from the old one, **without inserting new entries into any index**. Indexes keep pointing at the old tuple's slot and follow the chain. HOT updates are much cheaper (no index writes, less WAL), and their dead versions can be pruned page by page during normal reads, without waiting for vacuum. You get more of them by **leaving free space on pages** with a lower `fillfactor`, and by **not indexing columns that change often**.

**Full answer:**

The analogy: correcting a typo on a page in a binder by writing the corrected line just below it, with an arrow. The binder's index still points to the same page; nobody has to update it. If the page is full, you must move the line to a new page and update every index that points to it.

```mermaid
flowchart TB
  subgraph HOT["HOT update, same page"]
    I1["Index entry<br/>points to slot 3"] --> T1["Slot 3<br/>old tuple, now dead"]
    T1 -->|"HOT chain"| T2["Slot 7<br/>new tuple, same page"]
  end
  subgraph NonHOT["Non-HOT update"]
    I2["Index entry, old"] --> T3["Old tuple on page 10"]
    I3["New index entry<br/>in every index"] --> T4["New tuple on page 52"]
  end
```

**ShopScale, month 4.** The ledger's `status` and `updated_at` columns change on every state transition. The settlement job looked rows up by `status`, so `status` was in an index, and that meant **every** status update was non-HOT and wrote to all six indexes on the table. Kamala checked:

```sql
SELECT relname, n_tup_upd, n_tup_hot_upd,
       round(100.0 * n_tup_hot_upd / nullif(n_tup_upd, 0), 1) AS hot_pct
FROM pg_stat_user_tables
WHERE schemaname = 'ledger'
ORDER BY n_tup_upd DESC;
```

The HOT percentage was 3%. She replaced the settlement job's `status` index with an index on `settlement_batch_id` plus a small **queue table** of entries awaiting settlement, so `status` left every index (`updated_at` had never been indexed). She set `fillfactor = 85` on the table, and rewrote it once with `pg_repack` so the new fill factor applied to existing pages. HOT updates rose above 80%, WAL volume fell, and index bloat stopped growing.

```sql
ALTER TABLE ledger.entries SET (fillfactor = 85);
DROP INDEX CONCURRENTLY ledger.ix_entries_status;
CREATE INDEX CONCURRENTLY ix_entries_settlement_batch
  ON ledger.entries (settlement_batch_id);
```

Note the trap she avoided: a partial index such as `WHERE status = 'failed'` looks harmless, but a column used in a partial index's **predicate** also blocks HOT, so `status` must stay out of predicates too. Measure after the change, as Kamala did, rather than assuming.

**What great candidates add:**
- `fillfactor` only affects **new** pages; existing pages need a rewrite to gain the free space.
- Since PostgreSQL 16, updates that only change columns covered by **summarizing indexes such as BRIN** can still be HOT; check the docs for details.
- **SQL Server has no direct equivalent**: an update of a non-key column there is an in-place update on the clustered index, and non-clustered indexes are only touched if they contain the column. The shared lesson is "don't index volatile columns casually" ([Q20](#db-interview-tier2/h-q20-an-index-fixes-a-read-and-slows-the-writes-how-do-you-balance-read-and-write-trade-offs)).

**Red flags:**
- Indexing `updated_at` on a high-update table "for the dashboard" without counting the cost.
- Setting `fillfactor` to 50 everywhere.
- Never having looked at `n_tup_hot_upd`.

**Interviewer follow-up:** *HOT percentage is low but no indexed columns change. Why?*

**Answer:** The pages are full, so the new version doesn't fit on the same page. That's common on tables loaded densely and then updated. Lower the `fillfactor` and rewrite the table once, and check row width: a growing `jsonb` column can push the new version off the page even with free space.

**Interviewer follow-up:** *What does a low HOT ratio cost you in practice?*

**Answer:** Every update inserts a new entry into every index: more WAL, more index bloat, more vacuum work, more replication traffic and lower cache efficiency. On the ledger that was the difference between six index writes per status change and none.

---

### Q28. When would you use GIN, BRIN and partial indexes in PostgreSQL?

**Short answer:** **GIN** (generalised inverted index) indexes the **elements inside** a value: keys and values in `jsonb`, members of arrays, words in `tsvector`, trigrams with `pg_trgm`. Use it for containment and search (`@>`, `?`, full-text, `LIKE '%term%'`). It's fast to query, slower and larger to maintain. **BRIN** (block range index) stores only the **minimum and maximum** of a column for each range of pages; it's tiny and only useful when the column's values **follow the physical order** of the table, like timestamps on an append-only events table. **Partial indexes** index only rows matching a `WHERE` predicate: smaller, cheaper and sharper for queries that always target that subset.

**Full answer:**

The analogies: **GIN** is a book's subject index, listing every page that mentions each term. **BRIN** is a filing cabinet with labels on each drawer saying "January 1–7": useless if papers are filed randomly, perfect if they're filed by date. A **partial index** is a separate list of "unpaid invoices only".

| Index | Best for | Size | Write cost | ShopScale use |
|---|---|---|---|---|
| B-tree | Equality, ranges, sorting | Medium | Medium | Primary and foreign keys |
| **GIN** | `jsonb` containment, arrays, full-text, trigrams | Large | High (mitigated by the pending list) | Fraud search on `ledger.entries.metadata` |
| **BRIN** | Huge tables with naturally ordered columns | Tiny | Very low | `events.page_views.viewed_at` |
| **Partial** | Queries on a small, fixed subset | Small | Low | Unsettled ledger entries, failed payments |

**ShopScale, month 5.** Two problems at once. The risk team's new fraud search filtered ledger entries by attributes in the `metadata` `jsonb` column and did **parallel sequential scans** of the whole ledger:

```sql
CREATE INDEX CONCURRENTLY ix_entries_metadata_gin
  ON ledger.entries USING gin (metadata jsonb_path_ops);

-- Uses the index: containment
SELECT entry_id FROM ledger.entries WHERE metadata @> '{"acquirer": "acq-eu-2"}';
```

`jsonb_path_ops` is smaller and faster for `@>` but supports fewer operators than the default `jsonb_ops`; pick by the queries you run. And `events.page_views`, **2 billion rows** (410 GB) appended in time order, needed range queries by time without its 61 GB B-tree:

```sql
CREATE INDEX ix_page_views_viewed_brin
  ON events.page_views USING brin (viewed_at) WITH (pages_per_range = 64);
```

The BRIN index was a few megabytes. A query for one hour of events skipped every page range whose min and max didn't overlap that hour.

```mermaid
flowchart LR
  Q["WHERE viewed_at between<br/>10:00 and 11:00"]
  R1["Range 1<br/>min 08:00, max 09:02<br/>skip"]
  R2["Range 2<br/>min 09:02, max 10:31<br/>read"]
  R3["Range 3<br/>min 10:31, max 11:58<br/>read"]
  R4["Range 4<br/>min 11:58, max 13:10<br/>skip"]
  Q --> R1
  Q --> R2
  Q --> R3
  Q --> R4
```

**What great candidates add:**
- BRIN is **lossy**: the plan shows a `Bitmap Heap Scan` with `Rows Removed by Index Recheck`. If the data isn't physically ordered (updates, out-of-order loads), BRIN reads most of the table.
- GIN's **fastupdate pending list** batches inserts for speed but makes some queries scan the list; large pending lists after bulk loads are cleared by vacuum or `gin_clean_pending_list()`.
- A **trigram GIN** index (`pg_trgm`) is the answer to "`LIKE '%term%'` is slow".
- PostgreSQL 18 added **B-tree skip scan**, which can use a multi-column B-tree even when the query doesn't filter on the leading column, if that column has few distinct values. It narrows the cases where you need an extra index.

**Red flags:**
- "GIN on every `jsonb` column."
- BRIN on a randomly ordered column.
- Not knowing partial indexes exist.

**Interviewer follow-up:** *The BRIN index on `viewed_at` stopped helping after a backfill of last year's events. Why?*

**Answer:** The backfill appended old timestamps at the **end** of the table, so the newest page ranges now contain both last year and today. Their min and max span the whole year, so almost every query has to read them. Fix it by loading backfills into their own **partition** ([Q31](#db-interview-tier2/h-q31-how-and-when-do-you-partition-a-2-billion-row-table)), so each partition stays physically ordered, and run `brin_summarize_new_values` or re-create the index after big loads.

**Interviewer follow-up:** *What does a partial index buy you over a full B-tree for unsettled entries?*

**Answer:** Size and write cost: only the 0.5% of unsettled rows are indexed, so it fits in memory and isn't touched by updates to settled rows. Its statistics describe only the subset. The catch is that queries must include a predicate the planner can prove matches the index's `WHERE` clause.

---

### Q29. Walk me through reading `EXPLAIN (ANALYZE, BUFFERS)` output.

**Short answer:** `EXPLAIN` shows the planner's chosen plan with **estimated** costs and rows. `ANALYZE` **runs** the query and adds **actual** time, rows and **loops** per node. `BUFFERS` adds page counts per node: **shared hit** (found in shared buffers), **read** (fetched from the OS or disk), **dirtied** and **written**. Read it from the most indented node outwards, and look for three things: where actual rows differ wildly from estimated rows (a statistics or predicate problem), which node has most of the time and buffers (the real bottleneck), and tell-tale lines like `Rows Removed by Filter`, `Heap Fetches`, `Sort Method: external merge` or hash `Batches` greater than 1.

**Full answer:**

The analogy: an `EXPLAIN` is the itinerary; `ANALYZE` is the trip log with real timings; `BUFFERS` is the fuel receipts.

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT merchant_id, sum(amount)
FROM ledger.entries
WHERE created_at >= now() - interval '1 day'
  AND entry_type = 'capture'
GROUP BY merchant_id;
```

Illustrative output, trimmed:

```text
HashAggregate  (cost=912345.10..912845.10 rows=50000 width=16) (actual time=18234.1..18301.7 rows=48211 loops=1)
  Group Key: merchant_id
  Buffers: shared hit=1204 read=4120933
  ->  Seq Scan on entries  (cost=0.00..905000.00 rows=1450000 width=16) (actual time=0.5..17020.3 rows=1398210 loops=1)
        Filter: ((entry_type = 'capture') AND (created_at >= (now() - '1 day'::interval)))
        Rows Removed by Filter: 308601790
        Buffers: shared hit=1204 read=4120933
Planning Time: 0.4 ms
Execution Time: 18310.2 ms
```

**How Kamala read it:**

1. **Estimates vs actuals**: 1,450,000 estimated vs 1,398,210 actual. Close, so statistics are fine.
2. **Where the work is**: the `Seq Scan`, with **4.1 million pages read** (about 31 GB at 8 kB) and **309 million rows removed by filter**. That's every live row of the ledger, about 310 million, read to find one day's captures.
3. **Fix**: an index on `(entry_type, created_at)` including `merchant_id` and `amount`. After both, the same query read about 9,000 buffers and ran in 140 ms.

**Lines worth knowing:**

| Line | Meaning | Usual action |
|---|---|---|
| `rows=1` estimated, `rows=500000` actual | Bad estimate | `ANALYZE`, extended statistics, rewrite predicate |
| `loops=50000` on an inner node | Nested loop ran it 50,000 times; multiply time by loops | Index on the inner side, or a hash join |
| `Rows Removed by Filter` large | Reading far more than returning | Index or partial index |
| `Heap Fetches: 900000` on an index-only scan | Visibility map not set | Vacuum the table |
| `Sort Method: external merge Disk` | Sort spilled | More `work_mem` for that query, or an index for the order |
| `Batches: 16` on a hash | Hash spilled | More `work_mem`, or a better estimate |
| `shared read` high, `hit` low | Cold cache or table larger than memory | Smaller working set: indexes, partitions, fewer dead tuples |

**What great candidates add:**
- `ANALYZE` **executes** the statement. For `INSERT`, `UPDATE` or `DELETE`, wrap it in `BEGIN; ... ROLLBACK;`.
- Since PostgreSQL 18, `EXPLAIN ANALYZE` includes buffer counts by default; check your version, and add `BUFFERS` explicitly anyway so the habit is portable.
- `auto_explain` logs plans of slow queries automatically in production, and `pg_stat_statements` tells you **which** queries to explain in the first place. Both are available on Azure Database for PostgreSQL flexible server; check the docs for how to enable them.

**Red flags:**
- Reading only the top node's cost.
- Running `EXPLAIN ANALYZE` on a production `DELETE` without a transaction.
- Confusing planner cost units with milliseconds.

**Interviewer follow-up:** *The estimate is accurate but the query is still slow. Where do you look?*

**Answer:** At buffers and the access path. An accurate estimate of a huge row count means the plan may be right for the question asked, and the fix is to read less: a better index, a partial index, partition pruning, removing bloat, or changing the question (pre-aggregate in a summary table). Also check `shared read` vs `hit`: a plan that reads from disk will be slow even when it's the right plan.

**Interviewer follow-up:** *How is this different from reading a SQL Server actual plan?*

**Answer:** Same ideas, different names: SQL Server shows estimated vs actual rows, number of executions (PostgreSQL's loops), and logical reads via `SET STATISTICS IO` (PostgreSQL's buffers). SQL Server plans also carry warnings (spills, implicit conversions, missing indexes) and memory grant information inline. In both, the first thing to look for is the biggest gap between estimated and actual rows.

---

### Q30. What are PgBouncer's pooling modes, and what breaks in transaction mode?

**Short answer:** PostgreSQL uses a **process per connection**, so thousands of connections cost memory and context switches, and `max_connections` is a hard limit. **PgBouncer** sits in front and multiplexes many client connections onto a few server connections. **Session mode** gives a client a server connection for its whole session (safe, little gain). **Transaction mode** gives a server connection only for the duration of each transaction (big gain, the usual choice). **Statement mode** returns it after every statement (multi-statement transactions aren't allowed). In transaction mode, anything that relies on **session state** breaks or misbehaves: session-level `SET`, session advisory locks, `LISTEN`/`NOTIFY`, temporary tables kept across transactions, and, depending on the PgBouncer version and settings, prepared statements. Azure Database for PostgreSQL flexible server has a **built-in PgBouncer** on **port 6432**, defaulting to **transaction mode**, on the General Purpose and Memory Optimized tiers.

**Full answer:**

The analogy: a restaurant with 40 tables and 2,000 people who each want to sit for a minute. Session mode gives each customer a table until they leave. Transaction mode seats them only while they're actually eating a course. Statement mode moves them after every mouthful.

**ShopScale, month 5.** The ledger API and the events ingest service ran on Kubernetes with an autoscaler, each scaling from 12 to 60 pods. Every pod used Npgsql's default client-side pool of up to 100 connections: a potential **12,000 connections** against a server with `max_connections` set to 1,000. On a campaign evening the error was "sorry, too many clients already", and payments failed.

```mermaid
flowchart LR
  subgraph Pods["Ledger API and events ingest, up to 120 pods"]
    P1["Pod pool<br/>Max Pool Size 15"]
    P2["Pod pool<br/>Max Pool Size 15"]
    P3["... up to 118 more pods"]
  end
  B["Built-in PgBouncer<br/>port 6432, transaction mode"]
  PG["Azure Database for PostgreSQL<br/>40 server connections per pool"]
  P1 --> B
  P2 --> B
  P3 --> B
  B --> PG
```

The fix: point the service at **port 6432**, keep transaction mode, size the server-side pool to what the database can do in parallel (roughly a small multiple of its vCores), and cut each pod's client pool to `Max Pool Size=15`. The autoscaler can now add pods without adding database processes. Autoscaling itself is covered in the Kubernetes track's [autoscaling chapter](#k8s-autoscaling).

```bash
az postgres flexible-server parameter set --resource-group rg-shopscale-data \
  --server-name psql-shopscale-ledger --name pgbouncer.enabled --value true
az postgres flexible-server parameter set --resource-group rg-shopscale-data \
  --server-name psql-shopscale-ledger --name pgbouncer.default_pool_size --value 40
```

(Parameter names: shape only, check the current docs.)

**What breaks in transaction mode, and the fix:**

| Feature | Why it breaks | Fix |
|---|---|---|
| `SET search_path` or `SET timezone` per session | Next transaction may get another server connection | `SET LOCAL` inside the transaction, or role or database defaults |
| Session advisory locks | Lock stays with a server connection another client may get | Transaction-level advisory locks (`pg_advisory_xact_lock`) |
| `LISTEN` / `NOTIFY` listeners | Need a long-lived session | A direct connection for listeners |
| Temp tables across transactions | Belong to a server session | Create and drop within one transaction |
| Prepared statements | Prepared on one server connection, executed on another | Newer PgBouncer versions track protocol-level prepared statements (`max_prepared_statements`); check the version, or disable server-side prepares in the driver |

**What great candidates add:**
- **Pool size isn't "as big as possible"**: more active connections than the server can run in parallel only adds contention. Little's Law sizing (concurrency = throughput × latency) gives a sensible number; see [System Design: Little's Law](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week).
- Migrations and admin tasks that need session features should connect **directly** on port 5432, not through the pooler.
- Long transactions defeat pooling: a client that holds a transaction open holds a server connection, which is one more reason for `idle_in_transaction_session_timeout`.

**Red flags:**
- "Raise `max_connections` to 10,000."
- Using transaction mode with session-level `SET` and not knowing why settings leak.
- No idea that flexible server has a built-in pooler.

**Interviewer follow-up:** *After moving to transaction mode, some requests use the wrong `search_path`. Why?*

**Answer:** A client ran `SET search_path` at session level, which changed the **server** connection; transaction mode then handed that server connection to a different client. Use `SET LOCAL` inside the transaction, or set it on the role (`ALTER ROLE ... SET search_path`), so every connection starts the same. PgBouncer's `server_reset_query` is only applied in session mode by default, so don't rely on it.

**Interviewer follow-up:** *How do you size the client pool per pod?*

**Answer:** From the work, not the pod count: measure the peak concurrent transactions one pod really runs (often far fewer than its thread count), add headroom, and cap it so that pods × pool stays well under what PgBouncer accepts. The server-side pool is sized to the database's parallel capacity. The two numbers are set separately on purpose.

---

### Q31. How and when do you partition a 2-billion-row table?

**Short answer:** **Partitioning** splits one logical table into many physical ones by a **partition key**, usually a time range. Its main wins are **operational**: drop or archive old data by detaching a partition instead of a huge `DELETE`, vacuum and index smaller pieces, and keep each partition physically ordered. Queries get faster only when they filter on the partition key so the planner can **prune** partitions. In PostgreSQL use **declarative partitioning** (`RANGE`, `LIST` or `HASH`); in SQL Server use a **partition function and scheme** with **aligned** indexes and `SWITCH`. Partition when a table's size makes maintenance, retention or vacuum painful, not because it has "a lot of rows".

**Full answer:**

The analogy: one enormous ledger book vs a shelf of monthly books. Finding last week's entries is quicker if you know which book to open, and throwing away records from 2019 means removing a book, not tearing out pages.

**ShopScale, month 5.** `events.page_views` held **2 billion rows** (410 GB) and grew by about 170 million rows a month, between 5 and 6 million a day. Retention was 13 months, so a nightly `DELETE` of old rows generated huge WAL, bloat and vacuum work. Kamala moved it to monthly range partitions:

```sql
CREATE TABLE events.page_views_p (
  view_id      bigint      GENERATED ALWAYS AS IDENTITY,
  viewed_at    timestamptz NOT NULL,
  merchant_id  bigint      NOT NULL,
  page_path    text        NOT NULL,
  session_id   uuid,
  props        jsonb,
  PRIMARY KEY (view_id, viewed_at)
) PARTITION BY RANGE (viewed_at);

CREATE TABLE events.page_views_2026_11 PARTITION OF events.page_views_p
  FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');

CREATE INDEX ON events.page_views_p USING brin (viewed_at);

-- Retention: detach and drop, instead of DELETE
ALTER TABLE events.page_views_p DETACH PARTITION events.page_views_2025_10 CONCURRENTLY;
DROP TABLE events.page_views_2025_10;
```

An identity column, or `uuidv7()` (new in PostgreSQL 18), gives ever-increasing ids, which keeps inserts at the right-hand edge of the B-tree.

```mermaid
gantt
  title events.page_views partitions and retention
  dateFormat YYYY-MM-DD
  axisFormat %b %Y
  section Kept
  Oldest kept month   :k1, 2025-11-01, 2025-12-01
  Middle months       :k2, 2025-12-01, 2026-11-01
  Current month       :active, k3, 2026-11-01, 2026-12-01
  section Created ahead
  Next month          :n1, 2026-12-01, 2027-01-01
  section Detached and dropped
  Month 13 ago        :crit, d1, 2025-10-01, 2025-11-01
```

**Rules that bite:**

| Rule | Why |
|---|---|
| Primary keys and unique constraints must **include the partition key** | Uniqueness is only enforced within each partition |
| Queries must filter on the partition key to prune | Otherwise every partition is scanned |
| Create partitions **ahead of time** | An insert with no matching partition fails (or goes to a default partition, which then makes adding partitions slower) |
| Thousands of tiny partitions hurt planning | Keep partitions sizeable: days or months, not minutes |
| In SQL Server, align indexes to the partition scheme | Non-aligned indexes block `SWITCH` |

**SQL Server and Azure SQL** do the same with `CREATE PARTITION FUNCTION`, `CREATE PARTITION SCHEME` and `ALTER TABLE ... SWITCH PARTITION`, which moves a whole partition in or out as a metadata operation. With `LOCK_ESCALATION = AUTO`, escalation stops at the partition ([Q23](#db-interview-tier2/h-q23-what-is-lock-escalation-and-how-do-you-stop-a-5-000-row-update-from-locking-the-whole-table)). **Cosmos DB** partitions automatically by partition key, which is a different thing: horizontal scale-out, not retention. When one server isn't enough for PostgreSQL, **elastic clusters** on flexible server (managed Citus) shard tables across nodes; that's the scale-out answer, covered in [Chapter 6](#db-postgres-scale), and the general pattern is in [Design Patterns: sharding](#dp-sharding-index-static/h-pattern-sharding).

**What great candidates add:**
- Partitioning is not sharding: all partitions still live on **one server** and share its CPU, memory and I/O.
- Automate partition creation and retention (an extension like `pg_partman` where available, or a scheduled job); check what your platform supports.
- Migrating a live 2-billion-row table to a partitioned one is itself a zero-downtime migration: create the partitioned table, dual-write or attach the old table as one partition, backfill and switch. That's a [Tier 3](#db-interview-tier3) question.

**Red flags:**
- "Partition every table over 10 million rows."
- A partition key that queries never filter on.
- Thinking partitioning spreads load across servers.

**Interviewer follow-up:** *Queries got slower after partitioning. Why?*

**Answer:** Most likely the queries don't filter on `viewed_at`, so every partition's index is searched and the results combined, which is more work than one big index. Other causes: too many small partitions slowing planning, or a parameterised query where pruning happens only at execution time and the plan looks worse. Check `EXPLAIN` for how many partitions were scanned and whether "Subplans Removed" appears.

**Interviewer follow-up:** *Range by time or hash by tenant?*

**Answer:** Range by time when retention and time-window queries dominate, as for page views. Hash by tenant when you need to spread one huge tenant-keyed table evenly and queries always include the tenant, though in that case sharding across nodes (elastic clusters) is often the real need. You can sub-partition (time, then hash), but each level multiplies the partition count, so do it only with evidence.

---
## Cosmos DB partition keys and RU tuning

### Q32. Total RU usage is low, but you're getting 429s. How do you find and fix a hot partition?

**Short answer:** Provisioned throughput is split **evenly across physical partitions**, and each physical partition serves at most about **10,000 RU/s**; a single **logical partition** also tops out at about 10,000 RU/s. If one partition key value takes most of the traffic, its physical partition runs out of **its** share and returns **429 Too Many Requests** while the others idle, so the container-wide average looks low. Prove it with **Normalized RU Consumption split by partition key range** (one range near 100%) and the diagnostic logs that show RU per partition key. Fix the **key**: a higher-cardinality, synthetic or hierarchical key that spreads the hot tenant. Burst capacity, per-partition autoscale and priority-based execution soften the symptoms; they don't change the distribution.

**Full answer:**

The analogy: a supermarket with ten tills and one queue. Total checkout capacity is plenty, but if every customer insists on till 3, till 3's queue is out of the door while nine cashiers chat.

**ShopScale, month 6.** Jyoti's containers used `/merchantId`. Merchant `40017` alone produced a large share of cart and session writes during its promotions. The `carts` container had 60,000 RU/s across six physical partitions (about 10,000 each). Average consumption was 18%, yet carts for that merchant hit 429s during its flash sale. Narendra, looking at the **$25,000/month** bill, asked the obvious question: "We're paying for 60,000 and using about 11,000. Why are customers seeing errors?"

```mermaid
pie title RU consumed by partition key range at 20:00, illustrative
  "Range 1, merchant 40017" : 58
  "Range 2" : 9
  "Range 3" : 8
  "Range 4" : 9
  "Range 5" : 8
  "Range 6" : 8
```

**The evidence, in order:**

1. **Azure Monitor metric**: Normalized RU Consumption, split by `PartitionKeyRangeId`. One range at 100%, the rest at 20–30%, is the signature.
2. **Insights → Throughput → Top logical partition keys**, or the diagnostic logs, to name the key value.
3. **429 count by partition** in the logs.

```kusto
// Resource-specific diagnostic tables. Shape only: check the current docs for table and column names.
CDBPartitionKeyRUConsumption
| where TimeGenerated > ago(1d)
| where DatabaseName == "shop" and CollectionName == "carts"
| summarize TotalRU = sum(todouble(RequestCharge)) by PartitionKey, PartitionKeyRangeId
| top 10 by TotalRU desc

CDBDataPlaneRequests
| where TimeGenerated > ago(1d) and StatusCode == 429
| summarize Throttled = count() by bin(TimeGenerated, 5m), CollectionName
| render timechart
```

**The fixes, ranked:**

| Fix | What it changes | Limits |
|---|---|---|
| **New partition key** (synthetic or hierarchical, [Q33](#db-interview-tier2/h-q33-when-do-you-use-a-synthetic-partition-key-and-when-a-hierarchical-one)) | Spreads the hot tenant over many partitions | A data migration; changing partition keys is GA but still moves data |
| Per-partition autoscale (dynamic scaling) | Each partition scales on its own load, so idle ones cost less | Doesn't raise one logical partition above its ceiling |
| Burst capacity | Lets an idle partition use saved-up throughput briefly | Short bursts only; not guaranteed |
| Priority-based execution | Background jobs are throttled first | Protects checkout; doesn't add capacity |
| More RU/s overall | Raises every partition's share | Pays for six partitions to help one |

ShopScale moved carts to the hierarchical key `/tenantId` then `/userId`. Merchant `40017`'s carts now spread across many partitions, the 429s stopped, and with the 12-container model collapsed into `catalog`, `carts` and `orders-view`, the bill fell from $25,000 to roughly $7,000 to $9,000 a month (illustrative). The full redesign is in [Chapter 7](#db-cosmos-partitioning); the general hot-key theory is in [System Design: hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem).

**What great candidates add:**
- Hot partitions can be **storage** hot too: a logical partition approaching **20 GB** is a time bomb, because writes to that key fail once it's full.
- Raising RU/s can **split** physical partitions, which doesn't help if the hot load is one **logical** partition: a logical partition can't be split.
- Not every 429 is a hot partition: a whole container at 100% is under-provisioned; a short spike may be a batch job that should run at low priority.

**Red flags:**
- "Double the RU/s."
- Not knowing throughput is divided per physical partition.
- Looking only at the container-level average.

**Interviewer follow-up:** *Doubling RU/s didn't stop the 429s. Why?*

**Answer:** Because the hot load is one **logical** partition (merchant `40017`), which lives on one physical partition and can't be split. Doubling RU/s raised every partition's share, or split physical partitions, but the single logical partition is still capped at about 10,000 RU/s. You paid for capacity the hot key can't use. Only a key that spreads that merchant's items across many logical partitions helps.

**Interviewer follow-up:** *How would you have spotted this before production?*

**Answer:** A load test with a **realistic skew**: replay a promotion day where one merchant has 30–50% of traffic, not a uniform random spread. Watch normalized RU per partition key range during the test. Add a design-review question to every new container: "what's the busiest single value of this key, and how many RU/s and GB will it need at peak?"

---

### Q33. When do you use a synthetic partition key, and when a hierarchical one?

**Short answer:** Use a **synthetic key** when no single property has the right cardinality and spread: you build one by **concatenating** properties (`merchantId-2026-11-14`) or adding a **suffix** (`40017-7`, chosen at random or from a hash of the item id). Use a **hierarchical partition key** (up to **three levels**, set **when the container is created**) when your data has a natural hierarchy, like tenant then user, and your queries usually filter by the top level: Cosmos DB can then route a tenant-level query to only the partitions that hold that tenant, while one large tenant still spreads across many partitions and can grow beyond the 20 GB limit of a single logical partition.

**Full answer:**

The analogy: a synthetic key is giving each of the giant merchant's parcels one of ten different postcodes on purpose, so they're spread across ten sorting offices; you then have to check all ten to find them. A hierarchical key is a postal address with country, city and street: the post office can send "everything in this city" to the right few depots without visiting every depot in the country.

| | Synthetic key | Hierarchical key |
|---|---|---|
| How | You compute a string property | Container defined with up to 3 key paths |
| When set | Any time you write the item (but changing it means moving items) | At container creation |
| Query by top level | Fan-out across all suffixes, or across all partitions | Routed to the subset of partitions holding that prefix |
| Big tenant over 20 GB | Only if the suffix spreads it | Yes, the 20 GB limit applies to the full key path |
| Transactions | Within one synthetic value | Within one full key value |
| Typical use | Write-heavy time series, sensor or event data | Multi-tenant SaaS: tenant, then user or entity |

**ShopScale's choices.** Carts went hierarchical:

```csharp
var props = new ContainerProperties(
    id: "carts",
    partitionKeyPaths: new List<string> { "/tenantId", "/userId" });
await database.CreateContainerIfNotExistsAsync(props, ThroughputProperties.CreateAutoscaleThroughput(40000));

// Point read needs the full key
var key = new PartitionKeyBuilder().Add("store-40017").Add("u-88412").Build();
var cart = await carts.ReadItemAsync<Cart>("cart-7f3a", key);

// Query for one tenant: routed to that tenant's partitions only
var q = carts.GetItemQueryIterator<Cart>(
    new QueryDefinition("SELECT * FROM c WHERE c.tenantId = @t AND c.updatedAt < @cutoff")
        .WithParameter("@t", "store-40017").WithParameter("@cutoff", cutoff));
```

A write-heavy price-change audit log, with no natural hierarchy and a few very busy merchants, used a **synthetic key with a hash suffix**: `partitionKey = $"{merchantId}-{hash(itemId) % 20}"`. Writes spread across 20 values per merchant, and a read for one item recomputes the suffix from its id; a "whole merchant" read fans out over 20 known values in parallel.

```mermaid
flowchart TB
  subgraph H["Hierarchical: tenantId then userId"]
    T["Query tenantId store-40017"] --> PA["Physical partition 2"]
    T --> PB["Physical partition 5"]
    T -.->|"not visited"| PC["Physical partitions 1, 3, 4, 6"]
  end
  subgraph S["Synthetic: merchantId plus suffix 0 to 19"]
    W["Write item, suffix from hash of id"] --> SV["One of 20 values<br/>40017-0 to 40017-19"]
  end
```

**What great candidates add:**
- With hierarchical keys, a **first level of very low cardinality** (such as `/country`) can still create hot spots at query time; pick levels where the first narrows usefully and the last spreads well.
- A third level such as `/id` is a common way to guarantee no logical partition ever approaches 20 GB, at the cost of narrower transactions.
- Changing partition keys is now GA, but it still copies data to a new container; plan it like a migration with a rollback.

**Red flags:**
- Random suffixes with no way to find items again except fan-out.
- Choosing hierarchical keys for a container that's only ever read by `id`.
- Not knowing hierarchical keys must be set at creation.

**Interviewer follow-up:** *Why not just use `/userId` for carts and forget the tenant?*

**Answer:** It spreads well, but every tenant-level operation (merchant analytics, abandoned-cart jobs for one merchant, deleting a merchant's data) becomes a fan-out across every partition. And tenant isolation (for example, per-tenant throughput or data residency later) is harder. The hierarchy keeps tenant queries targeted while `userId` provides the spread.

**Interviewer follow-up:** *What's the risk of a random suffix compared with a hash-based one?*

**Answer:** With a random suffix you can't recompute where an item lives, so even a single-item read becomes a fan-out over all suffixes. With a suffix derived from a stable property (a hash of the item id), point reads stay point reads. Use random suffixes only for write-only or bulk-read data.

---

### Q34. What does a cross-partition query cost, and how do you design them away?

**Short answer:** A query without an equality filter on the partition key is sent to **every physical partition** (or every one that might match). Each partition runs it against its own index and charges RUs, so the cost is roughly the **sum across partitions**, with some minimum per partition even when it returns nothing, and the latency is that of the **slowest** partition. `ORDER BY`, `TOP` and aggregates are merged by the SDK. The cost grows as the container grows, because more data and RU/s mean more physical partitions. You design them away by making frequent queries **include the partition key**, and by building **a second container keyed for the other access pattern**, kept in step by the change feed.

**Full answer:**

The analogy: asking one branch librarian for a book vs phoning every branch in the country. Each phone call costs something even when the answer is "not here", and you wait for the slowest branch to call back.

```mermaid
sequenceDiagram
  participant App as Storefront API
  participant SDK as Cosmos DB SDK
  participant P1 as Partition 1
  participant P2 as Partition 2
  participant P3 as Partition 3
  App->>SDK: SELECT orders WHERE userId equals u-88412
  SDK->>P1: Run query
  SDK->>P2: Run query
  SDK->>P3: Run query
  P1-->>SDK: 0 items, small RU charge
  P2-->>SDK: 14 items, RU charge
  P3-->>SDK: 0 items, small RU charge
  SDK-->>App: 14 items, total RU is the sum
```

**ShopScale, month 7.** A nightly job mirrored orders into `ordersMirror`, partitioned by `/merchantId` for the seller dashboards, but the busiest query was the **shopper's** "My orders" page, filtered by `userId`, which fanned out to every partition and then fetched lines, shipments and payments from three more mirror containers: about 600 RUs and 2.4 seconds per view. The fix was the `orders-view` container with a synthetic key, `/pk`: `u:<userId>` for a shopper's orders and `m:<merchantId>:<day>` for a merchant's day, fed from the change feed, so the shopper query became a single-partition query:

```csharp
var it = ordersView.GetItemQueryIterator<OrderSummary>(
    new QueryDefinition("SELECT * FROM c WHERE c.pk = @pk AND c.type = 'userOrder' ORDER BY c.placedAt DESC")
        .WithParameter("@pk", $"u:{userId}"),
    requestOptions: new QueryRequestOptions
    {
        PartitionKey = new PartitionKey($"u:{userId}"),
        MaxItemCount = 20
    });
```

That's the **index table** pattern from Design Patterns ([index table](#dp-sharding-index-static/h-pattern-index-table)), and the CQRS read-model idea from Services ([querying across services](#services-data/h-querying-across-services-three-patterns)).

**When cross-partition queries are fine:**

- rare admin or support queries;
- small containers with one or two physical partitions;
- background jobs running at **low priority**, paginated with continuation tokens.

**Tuning knobs when you must fan out:**

| Knob | Effect |
|---|---|
| `MaxConcurrency` | Query partitions in parallel: lower latency, same RUs |
| `MaxItemCount` and continuation tokens | Smaller pages, steadier RU use |
| Composite indexes for `ORDER BY` | Cheaper sorted results per partition |
| Project only needed fields | Smaller responses, slightly fewer RUs |

**What great candidates add:**
- Cosmos DB documents **global secondary indexes** as an option for alternative access patterns; check the current docs for their status before designing around them.
- Log the **RU charge and partition count** per query (the query metrics in the SDK diagnostics) so you see fan-out growing over time.

**Red flags:**
- "Queries are cheap; we'll just add RU/s."
- Not knowing that fan-out cost grows with partition count.
- Building a second container without a plan for keeping it in step.

**Interviewer follow-up:** *Why did the "My orders" query get slower and more expensive although each user's order count barely changed?*

**Answer:** Because the number of **physical partitions** grew with total data and throughput, and a fan-out query pays something on each one. The work per user stayed the same; the number of places to look grew. Single-partition queries don't have that problem, which is why the key must match the hot query.

**Interviewer follow-up:** *How do you keep `orders-view` consistent with the source?*

**Answer:** Treat it as a projection: an idempotent consumer of order events (or of the change feed) that upserts by `id`, checks a version or timestamp so an old event never overwrites a newer one, and can be rebuilt from the source. Monitor its lag. Users see their order within seconds; the ledger and Azure SQL stay the source of truth.

---

### Q35. How does the indexing policy affect write cost in Cosmos DB, and how do you tune it?

**Short answer:** By default Cosmos DB indexes **every property path** of every item, consistently, on every write. That makes any query possible, but every write pays RUs to update an index entry for every path, so large items with many properties cost much more to write. Tune the **indexing policy**: exclude everything (`/*`) and include only the paths you filter or sort on, or the reverse, exclude big paths you never query (descriptions, blobs, nested arrays). Add **composite indexes** for `ORDER BY` on several properties and for filter-plus-sort queries. Fewer indexed paths means cheaper writes; missing paths mean expensive or failing queries, so tune from the real query list.

**Full answer:**

The analogy: a book whose index lists every word, including "the" and "and". It's thorough, and every new page takes ages to index. A good index lists only the terms people look up.

**ShopScale, month 7.** The `catalog` container stored products with a free-form `attributes` bag of up to 80 properties, a long marketing `description` and an embedded `variants` array. With the default policy, Jyoti measured a price patch on a typical 6 KB product at about **28 RUs**, against about **13** with an opt-in policy: **more than double**. The nightly re-pricing job patches about two million products, and Cosmos DB spend was up 30% month on month. The tuned policy:

```json
{
  "indexingMode": "consistent",
  "automatic": true,
  "includedPaths": [
    { "path": "/type/?" },
    { "path": "/merchantId/?" },
    { "path": "/categoryId/?" },
    { "path": "/brand/?" },
    { "path": "/price/amount/?" },
    { "path": "/stockBand/?" },
    { "path": "/status/?" },
    { "path": "/createdAt/?" },
    { "path": "/rating/average/?" }
  ],
  "excludedPaths": [
    { "path": "/*" }
  ],
  "compositeIndexes": [
    [ { "path": "/type", "order": "ascending" }, { "path": "/createdAt", "order": "descending" } ],
    [ { "path": "/merchantId", "order": "ascending" }, { "path": "/status", "order": "ascending" }, { "path": "/createdAt", "order": "descending" } ]
  ]
}
```

(Shape only: check the current docs for exact syntax and for vector, spatial and full-text index options.)

```mermaid
flowchart LR
  W["Product write"]
  D["Default policy<br/>every path indexed"]
  T["Opt-in policy<br/>9 paths plus 2 composites"]
  RD["About 28 RUs per price patch"]
  RT["About 13 RUs per price patch"]
  W --> D --> RD
  W --> T --> RT
```

**How to tune safely:**

1. List the real queries from the application and the diagnostic logs (`CDBQueryRuntimeStatistics`, shape only) with their filters and sorts.
2. Include only those paths, plus composite indexes for multi-property `ORDER BY`.
3. Measure the write RU charge (`RequestCharge` on a sample upsert) and each query's RU before and after, in a test container with production-like items.
4. Apply the change. It's an **online index transformation** that uses spare throughput; watch its progress, and expect queries on newly added paths to be incomplete or slower until it finishes (check the current docs for the behaviour).

**What great candidates add:**
- A query filtering on an **excluded** path does a full scan within the partition (or fails, depending on settings and query); that's the trap of over-pruning.
- Point reads by `id` and partition key **never** need the index, so a pure key-value container can use `"indexingMode": "none"`.
- The same law as SQL Server's covering index ([Q20](#db-interview-tier2/h-q20-an-index-fixes-a-read-and-slows-the-writes-how-do-you-balance-read-and-write-trade-offs)): reads get cheaper, writes get dearer.

**Red flags:**
- "Cosmos DB is schemaless, so there's nothing to tune."
- Excluding paths that queries still filter on.
- Not knowing composite indexes exist.

**Interviewer follow-up:** *After the policy change, a seller search by `colour` suddenly costs 40 times more RU. What happened?*

**Answer:** `colour` wasn't in the included paths, so the query can no longer use the index for that filter and has to scan within the partition. Either add `/attributes/colour/?` to the policy (and accept its write cost), or move attribute search to a service built for it, such as a search index fed from the change feed. The fix is to decide per query, from the list.

**Interviewer follow-up:** *Why might a query with `ORDER BY c.categoryId, c.price` fail without a composite index?*

**Answer:** Sorting on more than one property needs a matching **composite index** (with matching sort orders, or exactly reversed). Without it, the query is rejected or can't be served efficiently. Single-property `ORDER BY` uses the normal range index.

---

### Q36. How does the change feed work, and what are its two modes?

**Short answer:** The **change feed** is a persistent, ordered record of changes to items in a container, readable **per partition key range**, in order of modification within each logical partition. In **latest version mode** (the default) you get the **current version** of each created or updated item; intermediate updates may be collapsed, and **deletes don't appear**, so you use soft deletes with TTL. In **all versions and deletes mode** (GA for NoSQL since June 2026) you get **every change, including deletes** and intermediate versions, but it requires **continuous backup**, and changes are readable only within the backup retention window. You consume it with the **change feed processor** (which spreads partitions across instances and checkpoints in a **lease container**), the pull model, or an Azure Functions trigger. Delivery is **at least once**, so consumers must be idempotent.

**Full answer:**

The analogy: latest version mode is a noticeboard showing each document's current version, re-pinned whenever it changes; if it changed three times since you last looked, you see only the latest, and if it was shredded, the notice simply disappears. All versions and deletes is the full post-room log, every delivery and every shredding, kept for as long as the archive is kept.

```mermaid
flowchart LR
  C["carts container"]
  CF["Change feed<br/>per partition key range"]
  subgraph Proc["Change feed processor, 3 instances"]
    I1["Instance 1<br/>ranges 1 and 2"]
    I2["Instance 2<br/>ranges 3 and 4"]
    I3["Instance 3<br/>ranges 5 and 6"]
  end
  L["Lease container<br/>checkpoints"]
  A["Abandoned cart service"]
  S["Search and analytics"]
  C --> CF
  CF --> I1
  CF --> I2
  CF --> I3
  I1 --> L
  I2 --> L
  I3 --> L
  I1 --> A
  I2 --> S
```

**ShopScale's uses:**

- `carts` → the abandoned-cart service (send a reminder after 24 hours with no update) and analytics;
- `catalog` → the search index and storefront cache invalidation;
- order events → `orders-view`, the read model from [Q34](#db-interview-tier2/h-q34-what-does-a-cross-partition-query-cost-and-how-do-you-design-them-away).

```csharp
var processor = carts
    .GetChangeFeedProcessorBuilder<Cart>("abandoned-carts", HandleChangesAsync)
    .WithInstanceName(Environment.MachineName)
    .WithLeaseContainer(leases)
    .WithStartTime(DateTime.UtcNow.AddHours(-1))
    .Build();
await processor.StartAsync();

static async Task HandleChangesAsync(
    ChangeFeedProcessorContext ctx, IReadOnlyCollection<Cart> changes, CancellationToken ct)
{
    foreach (var cart in changes)
        await ReminderScheduler.UpsertAsync(cart.Id, cart.UpdatedAt, ct); // idempotent by cart id
}
```

**Deletes.** In latest version mode, a deleted cart never shows up, so the reminder service would happily email about a cart the shopper had emptied. ShopScale marks carts `"deleted": true` with a short **TTL** instead of deleting them; the change feed sees the soft delete, and TTL removes the item later. With **all versions and deletes** mode, the delete appears directly; it needs continuous backup on the account and a recent SDK (.NET 3.60.0 or later for the pull model, per the GA announcement).

| | Latest version (default) | All versions and deletes |
|---|---|---|
| Creates and updates | Latest version only | Every version |
| Deletes | Not shown | Shown |
| Start from | Beginning, a point in time, or now | Within the continuous backup window |
| Prerequisite | None | Continuous backup |
| Good for | Projections, caches, search sync | Audit, exact replication, delete propagation |

The change feed as an outbox relay is covered in [the messaging track](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay).

**What great candidates add:**
- Ordering is guaranteed **within a logical partition**, not across the container.
- The processor's **estimator** reports lag per lease; alert on it like queue depth.
- Reading the change feed **costs RUs** on the monitored container; size throughput for it, and consider low priority for catch-up runs.

**Red flags:**
- "The change feed gives us deletes" in latest version mode.
- Non-idempotent consumers (sending the email twice on a retry).
- Not knowing about the lease container.

**Interviewer follow-up:** *A cart is updated five times in a second. How many events does the abandoned-cart service see?*

**Answer:** In latest version mode, between one and five, depending on when the processor reads: it may see only the latest version. That's fine for this service, which only cares about the latest `updatedAt`. If you need every intermediate change (an audit trail), use all versions and deletes mode, with continuous backup.

**Interviewer follow-up:** *The processor fell 3 hours behind during a promotion. What do you do?*

**Answer:** Check the estimator: is the lag spread across all leases (scale out the processor instances, up to the number of leases) or concentrated on one (a hot partition, which more instances won't fix)? Check whether the handler is slow (downstream calls) or throttled (429s reading the feed or writing the target). Then batch downstream writes, raise throughput on the target, or fix the hot key.

---

### Q37. A user doesn't see their own cart update. How do Session tokens work across stateless servers?

**Short answer:** With **Session** consistency, the default, every write returns a **session token** (`x-ms-session-token`) that marks the progress of that partition. A read that presents the token is served only by a replica that has caught up to it, which gives **read-your-own-writes**. The SDK stores tokens **inside one client instance**. If a user's next request lands on **another API instance** (another pod, or another region), that instance's client doesn't have the token, so the read may hit a replica that hasn't applied the write yet. The fix is to **carry the token with the user**: return it from the write, store it in a cookie or header, and pass it on the next read with `SessionToken` in the request options. Moving to Strong consistency is rarely the right answer.

**Full answer:**

The analogy: a cloakroom ticket. Your ticket proves which coat is yours and that it's been hung up. If you lose the ticket and go to a different cloakroom desk, the attendant there can't tell whether your coat has arrived yet.

```mermaid
sequenceDiagram
  participant U as Shopper
  participant A as API instance A
  participant B as API instance B
  participant C as Cosmos DB replicas
  U->>A: Add item to cart
  A->>C: Upsert cart
  C-->>A: OK, session token 2:5003
  A-->>U: 200, token in a cookie
  U->>B: View cart, cookie carries token 2:5003
  B->>C: Read cart with SessionToken 2:5003
  C-->>B: Served by a replica at 5003 or later
  B-->>U: Cart includes the new item
```

**ShopScale, month 7.** ShopScale had just added **Southeast Asia** as a read region next to its write region, **Central India**. Without the token, the second request went to pod B in Southeast Asia, which had no token for that partition and read from the local replica while replication from Central India was still in flight: the cart looked unchanged and the shopper added the item again. The team argued about switching the account to **Strong**. That would have added cross-region latency to every cart write, and if ShopScale ever enabled multi-region writes, Strong wouldn't be available at all ([Tier 1 Q15](#db-interview-tier1/h-q15-name-cosmos-db-s-five-consistency-levels-and-what-each-one-promises)). ShopScale stayed single-write and passed the token in a cookie, and between services in the `x-shopscale-cosmos-session` header:

```csharp
// After the write
var resp = await carts.UpsertItemAsync(cart, pk);
httpContext.Response.Cookies.Append("ss_cart_session", resp.Headers.Session,
    new CookieOptions { HttpOnly = true, Secure = true, SameSite = SameSiteMode.Lax });
httpContext.Response.Headers["x-shopscale-cosmos-session"] = resp.Headers.Session;

// On the next read, possibly on another pod or in another region
var token = httpContext.Request.Headers["x-shopscale-cosmos-session"].FirstOrDefault()
            ?? httpContext.Request.Cookies["ss_cart_session"];
var read = await carts.ReadItemAsync<Cart>(cartId, pk,
    new ItemRequestOptions { SessionToken = token });
```

**Cross-region.** If the token refers to a write the local region hasn't received yet, the SDK sees a "session not available" response and retries, including against another region where configured; the read succeeds, just more slowly. Check the current docs for the SDK's cross-region retry options.

**What great candidates add:**
- A session token is effectively **per partition key range**, so store the token from the write that matters to the next read; a merged token string is fine for one user's data.
- **Use one `CosmosClient` per process** (a singleton). A new client per request throws away every session token, and also its connections and metadata cache.
- The same pattern exists elsewhere: read-your-writes with read replicas in Azure SQL or PostgreSQL (PostgreSQL 19's `WAIT FOR LSN` gives standbys a way to wait for a known commit). The general theory is in [System Design: session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers).

**Red flags:**
- "Switch to Strong."
- Creating a `CosmosClient` per request.
- Not knowing where the session token lives.

**Interviewer follow-up:** *Why didn't this happen in development?*

**Answer:** In development there was one API instance and one region, so the same client handled the write and the read and already held the token. The bug only appears with several stateless instances behind a load balancer, or several regions, which is exactly what production has.

**Interviewer follow-up:** *Could sticky sessions fix it instead?*

**Answer:** Partly: routing a user to the same instance means the same client has the token. But stickiness breaks on scale-in, deployments and regional failover, and it unbalances load. Passing the token is explicit and survives all of those. Use stickiness, if at all, as an optimisation, not as the guarantee.

---

### Q38. How should a client handle 429s, and what does retry-after tell it?

**Short answer:** A **429** means the partition (or container) has used its RU/s for the current second. The response carries **`x-ms-retry-after-ms`**: how long to wait before retrying. The Cosmos DB SDKs **retry 429s automatically**, honouring that header, up to a configured number of attempts and total wait (in .NET, `MaxRetryAttemptsOnRateLimitedRequests` and `MaxRetryWaitTimeOnRateLimitedRequests`; check the current docs for defaults). Only when those are exhausted does your code see the exception. Don't wrap it in an aggressive outer retry loop; that multiplies load. Instead: let the SDK retry, set **timeouts** that match the user's patience, mark background work **low priority**, use **bulk mode** for batches, level the load with a queue, and fix the hot partition or provisioning that causes them. A small, steady rate of 429s on a batch job can be healthy; 429s on checkout are not.

**Full answer:**

The analogy: a busy bakery hands you a ticket saying "come back in 200 milliseconds". The polite customer waits 200 ms. The rude one re-joins the queue immediately and keeps shouting, which makes everyone slower, including themselves.

```mermaid
sequenceDiagram
  participant App as Cart API
  participant SDK as Cosmos DB SDK
  participant P as Hot partition
  App->>SDK: UpsertItemAsync
  SDK->>P: Write
  P-->>SDK: 429, retry after 180 ms
  SDK->>SDK: Wait 180 ms
  SDK->>P: Write again
  P-->>SDK: 200 OK
  SDK-->>App: Success, diagnostics show 1 throttle retry
```

**ShopScale, month 6.** Jyoti's cart team had added a Polly retry policy around every Cosmos DB call: five immediate retries. Combined with the SDK's own retries, one throttled write could become dozens of requests in a second, all hitting the hot partition. The fix:

```csharp
var client = new CosmosClient(endpoint, credential, new CosmosClientOptions
{
    ApplicationName = "shopscale-carts",
    MaxRetryAttemptsOnRateLimitedRequests = 9,
    MaxRetryWaitTimeOnRateLimitedRequests = TimeSpan.FromSeconds(5), // checkout can't wait 30 s
    AllowBulkExecution = false // true only in the nightly import process
});

// Background reprice job: low priority, throttled first under pressure
var opts = new ItemRequestOptions { PriorityLevel = PriorityLevel.Low };
await catalog.UpsertItemAsync(product, pk, opts);
```

(Property names: shape only, check the current SDK docs.) The outer Polly policy was removed for 429s and kept only for transient network failures with jittered backoff. The general rules about retries are in [System Design Q31](#sd-interview-tier2/h-q31-how-should-retries-work-and-how-do-retries-cause-outages).

**A decision table for 429s:**

| Signal | Likely cause | Action |
|---|---|---|
| 429s on one partition key range | Hot partition | Fix the key ([Q32](#db-interview-tier2/h-q32-total-ru-usage-is-low-but-you-re-getting-429s-how-do-you-find-and-fix-a-hot-partition)) |
| 429s across all ranges at peak | Under-provisioned | Autoscale max, or more RU/s |
| 429s only during batch jobs | Batch competing with traffic | Low priority, bulk mode, schedule, queue |
| 429s on queries, not writes | Expensive fan-out or unindexed query | Fix the query or the indexing policy |
| Short spikes on idle partitions | Bursty traffic | Burst capacity may absorb it |

**Alerting.** Alert on the **rate** of 429s by operation and container (Azure Monitor "Total Requests" split by status code, or the diagnostic logs), and on **user-facing latency**, not on any single 429. The [Observability and SRE track](#sre-story) covers SLO-based alerting in depth.

**What great candidates add:**
- The SDK's **diagnostics string** on a slow request shows the retries and the waits; log it for requests over your latency threshold.
- **Serverless** accounts throttle differently and don't support priority-based execution or burst capacity.
- For write bursts you control (imports), a **queue in front of Cosmos DB** turns spikes into a steady rate the container can absorb ([Services: queue-based load levelling](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail)).

**Red flags:**
- Retrying immediately in a loop.
- Treating any 429 as an outage.
- Raising RU/s without knowing which partition or operation is throttled.

**Interviewer follow-up:** *Your checkout endpoint has a 2-second budget. How do you set the SDK's retry settings?*

**Answer:** Cap the total 429 wait well inside the budget (say 1 second for the write, leaving room for the rest of the request), and set a request timeout to match. If the SDK gives up, return a clear, retryable error to the client with an idempotency key, so a user retry can't double-add. The long default waits suit background jobs, not a user waiting on a button.

**Interviewer follow-up:** *Is a 1% 429 rate a problem?*

**Answer:** It depends where. On a nightly bulk import running at low priority, a small 429 rate means you're using the throughput you pay for; the SDK retries absorb it. On checkout writes, it's user-facing latency and a sign of a hot key or too little headroom. Judge 429s by the workload's SLO, not by a single global threshold.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Parameter sniffing in one line? | A plan compiled for the first value is reused for very different values. |
| PSP optimization needs? | Compatibility level 160 or higher. |
| OPPO targets? | `(@p IS NULL OR col = @p)` optional-parameter patterns; new in SQL Server 2025. |
| Force a plan? | `sys.sp_query_store_force_plan`. |
| Hint without code changes? | `sys.sp_query_store_set_hints`. |
| Azure default for automatic plan correction? | `FORCE_LAST_GOOD_PLAN = ON`. |
| `varchar` column, `nvarchar` parameter? | Column converted: `CONVERT_IMPLICIT`, scan. |
| Why does a covering index slow inserts? | Another sorted copy to maintain, random insert positions, page splits, more log. |
| RCSI snapshot per? | Statement. |
| Snapshot isolation snapshot per? | Transaction; write-write conflict is error 3960. |
| Optimized locking parts? | TID locking and lock after qualification (LAQ needs RCSI). |
| Optimized locking in Azure SQL Database? | Always on. |
| Lock escalation threshold? | About 5,000 locks on one object in one statement. |
| PostgreSQL update creates? | A new tuple; the old one is dead until vacuum. |
| What blocks vacuum? | The xmin horizon: long transactions, slots, prepared transactions, standby feedback. |
| Autovacuum default scale factor? | 0.2 (20% of rows). |
| Anti-wraparound trigger default? | `autovacuum_freeze_max_age` = 200 million. |
| HOT update needs? | No indexed column changed, and room on the same page. |
| BRIN for? | Huge tables with physically ordered columns, like event time. |
| GIN for? | `jsonb` containment, arrays, full-text, trigrams. |
| `EXPLAIN ANALYZE` on a DELETE? | Wrap in `BEGIN` and `ROLLBACK`. |
| Flexible server built-in PgBouncer? | Port 6432, transaction mode by default. |
| Transaction mode breaks? | Session `SET`, session advisory locks, `LISTEN`, cross-transaction temp tables. |
| Partition key must be in? | Every primary key and unique constraint (PostgreSQL). |
| Logical partition limits? | 20 GB, about 10,000 RU/s. |
| Physical partition limits? | 50 GB, 10,000 RU/s. |
| Hierarchical key levels? | Up to 3, set at container creation. |
| Change partition key? | GA since June 2026; still a data move. |
| Change feed default mode? | Latest version: no deletes. |
| All versions and deletes needs? | Continuous backup. |
| Session token header? | `x-ms-session-token`. |
| 429 wait header? | `x-ms-retry-after-ms`. |
| Background Cosmos DB work? | Low priority with priority-based execution. |

## Where to go next

- [Tier 1](#db-interview-tier1): pages, B+ trees, clustered and covering indexes, SARGability, joins, statistics, ACID, isolation, MVCC, WAL, modelling, RUs, consistency levels and DTU vs vCore.
- [Tier 3](#db-interview-tier3): billion-row scale, deadlock forensics and zero-downtime migrations.
- [The ShopScale story](#db-story) and the [cheat sheet](#db-cheatsheet).
- Chapters: [indexing](#db-indexing), [execution plans](#db-execution-plans), [concurrency](#db-concurrency), [PostgreSQL MVCC](#db-postgres-mvcc), [PostgreSQL scale](#db-postgres-scale), [Cosmos DB partitioning](#db-cosmos-partitioning), [Cosmos DB modelling](#db-cosmos-modeling), [schema migrations](#db-schema-migrations), [cloud migrations](#db-cloud-migrations).
- Related tracks: [System Design: consistency](#sd-consistency), [System Design: replication and sharding](#sd-replication-sharding), [Design Patterns: sharding and index table](#dp-sharding-index-static), [Messaging: the transactional outbox](#messaging-outbox), [Services: data](#services-data), [Services: scale](#services-scale), [Azure: BCDR](#az-bcdr), [Kubernetes: autoscaling](#k8s-autoscaling).

## Sources

- Microsoft Learn, parameter-sensitive plan optimization: https://learn.microsoft.com/sql/relational-databases/performance/parameter-sensitive-plan-optimization
- Microsoft Learn, what's new in SQL Server 2025 (OPPO, optimized locking): https://learn.microsoft.com/sql/sql-server/what-s-new-in-sql-server-2025
- Microsoft Learn, Query Store hints: https://learn.microsoft.com/sql/relational-databases/performance/query-store-hints
- Microsoft Learn, automatic tuning: https://learn.microsoft.com/sql/relational-databases/automatic-tuning
- Microsoft Tech Community, additional controls for automatic plan correction (2026): https://techcommunity.microsoft.com/blog/sqlserver/two-additional-controls-with-automatic-plan-correction-enabled/4539771
- Microsoft Learn, data type precedence: https://learn.microsoft.com/sql/t-sql/data-types/data-type-precedence-transact-sql
- Microsoft Learn, transaction locking and row versioning guide: https://learn.microsoft.com/sql/relational-databases/sql-server-transaction-locking-and-row-versioning-guide
- Microsoft Learn, optimized locking: https://learn.microsoft.com/sql/relational-databases/performance/optimized-locking
- Microsoft Learn, index usage and operational stats DMVs: https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-views/sys-dm-db-index-usage-stats-transact-sql
- PostgreSQL documentation, routine vacuuming and wraparound: https://www.postgresql.org/docs/current/routine-vacuuming.html
- PostgreSQL documentation, heap-only tuples: https://www.postgresql.org/docs/current/storage-hot.html
- PostgreSQL documentation, index types (GIN, BRIN): https://www.postgresql.org/docs/current/indexes-types.html
- PostgreSQL documentation, using EXPLAIN: https://www.postgresql.org/docs/current/using-explain.html
- PostgreSQL documentation, table partitioning: https://www.postgresql.org/docs/current/ddl-partitioning.html
- PostgreSQL 19 release announcement: https://www.postgresql.org/about/news/postgresql-19-released-3449/
- PostgreSQL 18 release announcement: https://www.postgresql.org/about/news/postgresql-18-released-3142/
- Azure Database for PostgreSQL, built-in PgBouncer: https://learn.microsoft.com/azure/postgresql/connectivity/concepts-pgbouncer
- Azure Database for PostgreSQL, elastic clusters: https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-elastic-clusters
- PgBouncer documentation, pooling modes and features: https://www.pgbouncer.org/features.html
- Azure Cosmos DB, partitioning overview: https://learn.microsoft.com/azure/cosmos-db/partitioning-overview
- Azure Cosmos DB, hierarchical partition keys GA: https://azure.microsoft.com/updates/generally-available-azure-cosmos-db-hierarchical-partition-keys/
- Azure Cosmos DB, change partition keys GA: https://devblogs.microsoft.com/cosmosdb/change-partition-keys-in-azure-cosmos-db-is-now-generally-available/
- Azure Cosmos DB, burst capacity GA: https://azure.microsoft.com/updates/generally-available-azure-cosmos-db-burst-capacity/
- Azure Cosmos DB, priority-based execution GA: https://devblogs.microsoft.com/cosmosdb/general-availability-priority-based-execution-in-azure-cosmos-db/
- Azure Cosmos DB, dynamic scaling GA: https://devblogs.microsoft.com/cosmosdb/announcing-the-ga-of-dynamic-scaling-per-region-and-per-partition-autoscale/
- Azure Cosmos DB, all versions and deletes change feed GA: https://devblogs.microsoft.com/cosmosdb/azure-cosmos-db-all-versions-and-deletes-change-feed-mode-is-now-generally-available/
- Azure Cosmos DB, consistency levels: https://learn.microsoft.com/azure/cosmos-db/consistency-levels
- Azure Cosmos DB, indexing policies: https://learn.microsoft.com/azure/cosmos-db/index-policy
- Azure Cosmos DB, diagnosing 429 errors: https://learn.microsoft.com/azure/cosmos-db/nosql/troubleshoot-request-rate-too-large
- Alex Petrov, *Database Internals* (O'Reilly, 2019)
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017)
- Brent Ozar and Erik Darling, blog posts on parameter sniffing, implicit conversions and index write costs (general reference)
