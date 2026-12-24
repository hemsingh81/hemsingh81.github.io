---
title: Interview bank · Tier 2, parameter sniffing, MVCC, partition keys and RU tuning
track: Databases in Depth
date: 2026-12-02
summary: Twenty-two practical database questions. They cover parameter sniffing, PSP optimization, OPPO, Query Store hints, implicit conversions, the write cost of covering indexes, RCSI, optimized locking, lock escalation, PostgreSQL bloat, autovacuum, wraparound, HOT updates, GIN and BRIN, EXPLAIN (ANALYZE, BUFFERS), PgBouncer, partitioning, and Cosmos DB hot partitions, hierarchical keys, cross-partition queries, indexing policy, change feed, Session tokens and 429 handling. Each has a ShopScale answer and follow-up questions.
---

"I'd add an index," you say. It's the right answer. The interviewer nods, says nothing, and waits.

After these 22 questions, you know what they're waiting for: how you found the cause, what your repair makes worse, and how you'd notice.

## Learning objectives

After reading this page, you'll be able to:

- Diagnose plan problems such as parameter sniffing
- Explain versioning, locking and escalation
- Tune PostgreSQL vacuum, indexes and pooling
- Find hot partitions and reduce RU cost
- Handle throttling and session consistency

## In short

This is part 2 of the Databases in Depth interview bank: **Q17–Q38**. [Tier 1](#db-interview-tier1) asked, "Do you know what the engine does?" Tier 2 asks a harder question: **have you fixed it in production, at 3 a.m., without making something else worse?** Here, senior engineers show three things.

They have read a plan under pressure. They have tuned vacuum on a live ledger. They have redesigned a partition key when real money was at risk.

The questions cover:

- SQL Server and Azure SQL plans: parameter sniffing, PSP optimization and OPPO, and forcing plans and hints with Query Store. Also implicit conversions, and the read and write cost of a covering index;
- SQL Server concurrency: RCSI vs snapshot isolation, optimized locking, and lock escalation;
- PostgreSQL: bloat, autovacuum, transaction ID wraparound, HOT updates, GIN, BRIN and partial indexes, `EXPLAIN (ANALYZE, BUFFERS)`, PgBouncer and partitioning;
- Cosmos DB: hot partitions, synthetic and hierarchical keys, cross-partition queries and the write cost of the indexing policy. Also the change feed, Session tokens, and handling 429 errors with retry-after.

> **Aha!** In Tier 2, every good answer names **a trade-off and a measurement**. The trade-off is what your fix makes worse: writes, memory, log, RUs, delay or running risk. The measurement is how you would prove both the gain and the cost. "Add an index" scores low. This scores very high: "Checkout reads drop from 41,000 to 6 logical reads. The new index adds one random insert and about 120 bytes of log for each order. `sys.dm_db_index_usage_stats` will show in a week if this is a good deal."

## How to use this tier

Here, a right answer is only the first half. The second half is the price: what gets slower or bigger, and who pays for it.

### How answers are scored

"I'd add an index," says the candidate.

"There is one," says Nisha.

"Oh."

"So what did you look at before you decided?"

Read the first row twice:

| What they score | What it sounds like when you get it right |
|---|---|
| **Diagnosis before cure** | You say which DMV, view, metric or plan property proves the cause, before you change anything. |
| **Second-order effects** (side effects) | You predict what the fix makes worse: extra writes, log, version store, RU, lock memory. |
| **Version and platform fluency** | You know what is on by default in Azure SQL Database, what needs compatibility level 160, and what changed in PostgreSQL 18 and 19. You add care about things that change often. |
| **Cross-engine thinking** | You show the same problem in Azure SQL, PostgreSQL and Cosmos DB. |
| **Guardrails** (protections) | You finish with the alert, the default or the review step that stops it happening again. |

### The answer framework

Use the same five steps as [Tier 1](#db-interview-tier1), and give a cost for every fix:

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

"I write checkout code," says Amit. "Which of these are mine?"

"Look to the right," says Rahul. "For example, an implicit conversion starts with the text type that your code sends. The query looks perfect."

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

For the story behind every answer, start with [the ShopScale story](#db-story). Keep the [cheat sheet](#db-cheatsheet) open.

> **Try this yourself:** answer the interviewer's follow-ups first, before you read the full answer. If you can't, the full answer shows which idea you were missing.

---

## Plans, parameters and index trade-offs

The query is the same as yesterday, and today it's slow. For example, a florist with 14 open orders and the giant merchant `40017` send the same SQL. A plan that is perfect for one of them is terrible for the other.

### Q17. What is parameter sniffing, and how do PSP optimization and OPPO change the fixes?

> **The idea:** The engine builds a plan from the first values it sees, then reuses it. That hurts when the data is very uneven.

**Short answer:**

- SQL Server builds a plan for a parameterised query **once**. It uses the values of the first call (it "sniffs" them) to estimate rows. Then it **reuses that plan** for all later values.
- When data is skewed (very uneven), a plan that is perfect for a small value is very bad for a huge one, or the reverse.
- Classic fixes: `OPTION (RECOMPILE)`, `OPTIMIZE FOR`, separate code paths, or forcing a plan.
- **Parameter Sensitive Plan (PSP) optimization**, at **compatibility level 160 or higher**, lets the engine keep **several plan versions** for one statement. Each call uses the version that fits the estimated row count of its value.
- **Optional parameter plan optimization (OPPO)**, new in SQL Server 2025, uses the same idea for optional filters: `(@p IS NULL OR col = @p)`.
- Neither fixes every case.

**Full answer:**

Imagine a car navigation system that plans tonight's route from the first trip of the day. If the first trip was a quiet 6 a.m. drive, it sends you down small streets in rush hour too.

**ShopScale, month 2.** Amit's checkout search ran through the ORM (a code library that writes SQL) as a parameterised statement:

```sql
SELECT o.OrderId, o.CreatedAt, o.TotalAmount, o.Status
FROM dbo.Orders AS o
WHERE o.MerchantId = @MerchantId
  AND o.Status = 'Open'
  AND o.CreatedAt >= @Since
ORDER BY o.CreatedAt DESC;
```

1. At 02:00 a statistics update removed the saved plan.
2. The first call to build a new one was the nightly check by merchant `40017`. That merchant had about 600,000 open orders out of 41 million.
3. The optimizer chose a parallel scan and hash joins. This was right for this huge merchant.
4. From 07:00, small merchants made 4,000 searches a minute. One was a florist with 14 open orders. They reused this plan, and CPU reached 100%.
5. Automatic plan correction then forced the older small-merchant plan: an index seek on `IX_Orders_MerchantId_Status_CreatedAt`, key lookups and nested loops.
6. At 11:00, merchant 40017 started a flash sale. It ran 600,000 key lookups: **30-second checkout queries**.

Nothing in Amit's code was wrong. The ORM and the default settings made this trap easy to fall into.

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
| `OPTION (RECOMPILE)` | Build a new plan on every call | CPU on each call. Fine for rare, expensive queries, bad at thousands per second |
| `OPTIMIZE FOR (@MerchantId UNKNOWN)` | Plan for the average data spread | The average plan may be only fair for everyone |
| `OPTIMIZE FOR (@MerchantId = 40017)` | Plan for a chosen value | Fixes today's huge merchant into the code |
| Separate code paths | Send known huge merchants to their own query or procedure | More complex code; the list of huge merchants changes |
| Covering index | Make the plan good for both sizes | Write cost; see [Q20](#db-interview-tier2/h-q20-an-index-fixes-a-read-and-slows-the-writes-how-do-you-balance-read-and-write-trade-offs) |
| Query Store plan forcing or hints | Fix the plan or add a hint without code changes | Must be checked again when data changes; see [Q18](#db-interview-tier2/h-q18-how-do-query-store-plan-forcing-query-store-hints-and-automatic-plan-correction-differ) |
| PSP optimization | Several saved versions, by row count group | Only for some conditions; more plans to watch |

**How PSP works.** It needs compatibility level 160 or higher.

1. The optimizer sees an allowed condition on a column with a skewed histogram.
2. It builds a **dispatcher** plan (a selector).
3. When the query runs, the dispatcher looks at the value and estimates its row count from statistics.
4. It picks one of a few **query variants**, each with its own plan. So the small merchant and merchant `40017` get different plans.

In Query Store, the variants appear as separate queries linked to a parent. Check `sys.query_store_query_variant`. The docs list which conditions are allowed (at the time of writing, equality on skewed columns, not ranges). Check the current docs before you depend on it.

**How OPPO works.** Search screens often use "optional filters":

```sql
WHERE (@MerchantId IS NULL OR o.MerchantId = @MerchantId)
  AND (@Status IS NULL OR o.Status = @Status)
```

One saved plan cannot be good both when `@MerchantId` is given (seek) and when it is `NULL` (scan). OPPO, new in SQL Server 2025, uses the same method to keep separate versions for "value given" and "value is null".

Check the current docs for the compatibility level it needs and its status in Azure SQL Database.

ShopScale's final fix had three parts: the right covering index, PSP at compatibility level 160 for the merchant search, and a Query Store hint on one remaining statement. The full explanation is in [Chapter 3](#db-execution-plans).

**What great candidates add:**
- Sniffing is not a bug. It is why saving plans is cheap. The problem is **skew** plus reuse.
- Plans are removed by statistics updates, schema changes, low memory and failovers. So "it was fine yesterday" often means "the first caller today was different".
- PostgreSQL has a similar feature. After five runs, a prepared statement switches to a **generic plan** if it looks no worse. `plan_cache_mode = force_custom_plan` changes this.

**Red flags:**
- "Add `OPTION (RECOMPILE)` to every query."
- Using "clear the plan cache with `DBCC FREEPROCCACHE` in production" as the fix, not only as an emergency action.
- Not mentioning uneven data.

**Interviewer follow-up:** *How do you prove it was parameter sniffing and not a missing index?*

**Answer:**

1. In Query Store, look at the query's **plans over time** and the run time of each plan. You see one query with several plans, and a sudden slowdown when the plan changed.
2. Compare the value the plan was built with (`ParameterCompiledValue`) with the value in a slow run (`ParameterRuntimeValue`) in the plan XML.
3. If the estimate fits the first value and the slow run used a very different one, it is sniffing.
4. Run the slow value again with `OPTION (RECOMPILE)`. If you get a fast, different plan, this confirms it.

**Interviewer follow-up:** *PSP is on, but merchant `40017` is still slow. Why might that be?*

**Answer:** There are three possible reasons. The condition is not allowed (a range, a function, an `OR`). The histogram does not show enough skew for PSP to start.

Or statistics are stale, so the dispatcher puts the huge merchant in the wrong group. Check in Query Store if a dispatcher and variants exist. If not, use a covering index that gives one good plan for everyone, or a Query Store hint.

---

### Q18. How do Query Store plan forcing, Query Store hints and automatic plan correction differ?

> **The idea:** Query Store remembers plans and how they ran. You can then pin a plan, add a hint or let the engine correct itself.

**Short answer:**

- **Query Store** records queries, their plans and run statistics over time, inside the database.
- **Plan forcing** (`sp_query_store_force_plan`) tells the optimizer to use one plan that it made before.
- **Query Store hints** (`sp_query_store_set_hints`) add hints such as `RECOMPILE`, `MAXDOP` or a compatibility level to a query **without changing its code**. Azure SQL Database and Managed Instance have them.
- **Automatic plan correction** watches for queries that got slower after a plan change. It forces the last good plan by itself. In Azure, `FORCE_LAST_GOOD_PLAN` is **on by default**.

Forcing fixes one plan. Hints change how plans are built. Automatic correction is automatic forcing.

**Full answer:**

Think of an aeroplane. Query Store is the flight recorder. Plan forcing tells the pilot, "Fly yesterday's route." A hint says, "Choose any route, but stay under 10,000 feet." Automatic correction is the autopilot. It sees a worse route and switches back on its own.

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

**How ShopScale used each:**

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

**What happened with each:**

1. At 08:05, automatic plan correction **forced** a plan for the checkout search (query_id 48213). It fixed the small merchants, but left merchant 40017 on a 30-second plan.
2. At 12:10, Rahul added a **hint** (`RECOMPILE`) to the same query_id instead, because Amit's team could not release code that day.
3. He removed the hint after compatibility level 160 and PSP were checked.
4. He left **automatic plan correction** on as a safety net.

A newer option, `FORCE_LAST_GOOD_PLAN_EXTENDED_CHECK`, checks for slowdown over about five minutes before it decides. Check the current docs to see if you have it.

| | Plan forcing | Query Store hints | Automatic plan correction |
|---|---|---|---|
| Changes code? | No | No | No |
| Fixes | One plan that got worse | A behaviour where the optimizer needs help | Plan slowdowns that it finds |
| Survives data change? | The forced plan may become wrong | Hints adjust on each new plan | Checks again; stops forcing if worse |
| Risk | Forcing fails if a needed index is dropped | A wrong hint affects every call | Forces a plan that is only better on average |
| Default in Azure SQL Database | Manual | Manual | `FORCE_LAST_GOOD_PLAN` on |

**What great candidates add:**
- **Forced plans can fail.** If the plan uses an index that no longer exists, SQL Server builds another plan and Query Store records a forcing failure. Check `force_failure_count` and `last_force_failure_reason_desc`.
- Query Store hints **win over** hints in code and plan guides, so they are the best replacement for plan guides. Check the current docs for the supported hints.
- Every forced plan and hint is **technical debt** (something to fix later) with a review date. Keep a list.

**Red flags:**
- "We force plans for everything."
- Not knowing that automatic correction is on by default in Azure.
- Using plan guides for new work when Query Store hints are available.

**Interviewer follow-up:** *Automatic plan correction forced a plan, but checkout is still slow for merchant `40017`. Why?*

**Answer:** Automatic correction compares plans **by the average of all runs**. The last good plan may be better for many small merchants but very bad for one huge merchant. Forcing it helps the average and keeps hurting that one.

This is a skew problem, not a plan-got-worse problem. The fix is PSP, a covering index or a separate path for the huge merchant, then stop forcing.

**Interviewer follow-up:** *When would you choose a hint instead of forcing?*

**Answer:** When no single plan stays right over time. For example, the best plan changes as data grows, or a query needs `RECOMPILE` for skew. Or `MAXDOP 1` stops parallel work from hurting OLTP. Or you need old compatibility-level behaviour after an upgrade. Forcing freezes one plan. A hint guides how each new plan is built.

---

### Q19. What is an implicit conversion, and why can it turn a seek into a scan?

> **The idea:** If the engine must convert the column to compare it, it cannot seek. It has to check every row.

**Short answer:**

- When two sides of a comparison have different data types, SQL Server converts one to match the other. It uses **data type precedence** (type ranking).
- If the **column** is converted, for example a `varchar` column compared with an `nvarchar` value, the condition is no longer SARGable for most collations.
- The engine must convert every row's value. So a seek becomes a scan, and estimates become guesses.
- The plan shows `CONVERT_IMPLICIT` on the column and a warning.
- The fix is to **make the parameter type the same as the column type**, usually in the ORM settings.

**Full answer:**

Think of a file cabinet sorted by English spelling, and someone asks for names written in another alphabet. You cannot use the sort order until you have rewritten every folder label.

**ShopScale, month 2, part two.** `dbo.Orders.OrderRef` was `varchar(20)`. An old script created it before the team used EF Core migrations. .NET text becomes `nvarchar` by default. So the payment callback search sent `@OrderRef` as `nvarchar(20)`. `nvarchar` ranks higher than `varchar`, so SQL Server converted the column:

```sql
-- What the ORM sent, simplified
EXEC sp_executesql
  N'SELECT OrderId, Status, TotalAmount FROM dbo.Orders WHERE OrderRef = @p0',
  N'@p0 nvarchar(20)', @p0 = N'SSX-20260214-7781';
-- Plan predicate: CONVERT_IMPLICIT(nvarchar(20), [o].[OrderRef], 0) = [@p0]
```

The plan read all 180 million rows of `IX_Orders_OrderRef` instead of seeking, and the estimate became a guess. After the sniffed plan in [Q17](#db-interview-tier2/h-q17-what-is-parameter-sniffing-and-how-do-psp-optimization-and-oppo-change-the-fixes), it was the second biggest user of CPU in the month-2 spike, about a fifth of the CPU.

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

Matching the length also matters. Parameters with different lengths can create **many saved plans** for the same statement.

**Finding them across all queries:**

```sql
SELECT TOP (50) qs.total_worker_time, st.text, qp.query_plan
FROM sys.dm_exec_query_stats AS qs
CROSS APPLY sys.dm_exec_sql_text(qs.sql_handle) AS st
CROSS APPLY sys.dm_exec_query_plan(qs.plan_handle) AS qp
WHERE CAST(qp.query_plan AS nvarchar(max)) LIKE N'%CONVERT_IMPLICIT%'
ORDER BY qs.total_worker_time DESC;
```

Treat the result as a short list. Not every `CONVERT_IMPLICIT` is harmful. The harmful ones are on the **column side** of a condition that could seek. The plan then warns "Type conversion in expression may affect CardinalityEstimate" or "SeekPlan".

**Other engines.** PostgreSQL has a similar problem. Comparing an indexed `bigint` column with a `numeric` value, or using a `text` column through a function, can stop index use. `EXPLAIN` shows the cast (type change).

In Cosmos DB, types also matter for the index. `"40017"` and `40017` are different values. A query with the wrong type returns nothing, with no error.

**What great candidates add:**
- Joining columns of different types causes the same problem. An example is an `int` key joined to a `varchar` copy of it. It is worse because it touches every row on both sides.
- The deeper fix is a **typed boundary**: one shared ORM rule for every text column, checked in pull requests.

**Red flags:**
- "Just make every column `nvarchar`", without counting the storage and index cost.
- Not knowing what data type precedence is.
- Blaming the index when the plan shows `CONVERT_IMPLICIT`.

**Interviewer follow-up:** *Why does the conversion hit the column rather than the parameter?*

**Answer:** SQL Server converts the lower-ranked type to the higher one. `nvarchar` ranks above `varchar`, so the `varchar` column is converted. If the column were `nvarchar` and the parameter `varchar`, only the parameter would be converted, once, and the seek would still work. The ranking decides which side pays.

**Interviewer follow-up:** *How would you stop this kind of bug from coming back?*

**Answer:** Three protections:

1. An ORM rule that maps every `varchar` column clearly.
2. An automatic CI check that runs key queries on a test database. It fails if a plan has `CONVERT_IMPLICIT` on an indexed column.
3. A weekly Query Store review of the queries using most CPU, looking for conversion warnings.

Rahul added all three after month 2.

---

### Q20. An index fixes a read and slows the writes. How do you balance read and write trade-offs?

> **The idea:** Each index is one more copy to keep up to date. A faster read can mean slower inserts.

**The interviewer's exact follow-up:** *"You add a new non-clustered covering index to fix a slow checkout query. Checkout latency drops from 4 seconds to 15ms—but batch order inserts suddenly slow down by 40% and transaction log growth spikes. Why did that happen, and how do you balance read vs. write trade-offs?"*

**Short answer:**

- Every non-clustered index is a **second, sorted copy** of some columns.
- It must be updated on **every insert, every delete and every change to its columns**, inside the same transaction. Every change is **written to the log**.
- A wide covering index with many `INCLUDE` columns makes each insert write more bytes.
- If its **first key column does not only go up** (for example `(MerchantId, Status, CreatedAt)`), batch inserts go to random leaf pages. This causes **page splits** (fully logged), more changed pages and more waiting on latches (short internal locks).
- So each row needed more I/O and more log: batches got slower and the log grew.

To balance it: **measure both sides** (reads saved and writes added). Make the index **narrower**. Choose a key order that suits inserts. **Combine** overlapping indexes. Use **filtered** indexes. Move heavy reads to replicas or read models where you can.

**Full answer:**

Imagine adding a second copy of the order book at the front desk, sorted by name, so staff find orders instantly. Now every new order must be written twice. The second copy is sorted by name, so each new entry goes in the middle.

When a page is full, you must rewrite it onto two pages.

**ShopScale's case.** In month 1, after the "My orders" fix in [Chapter 2](#db-indexing), several teams added indexes for their own pages. One of them fixed the checkout status search:

```sql
CREATE INDEX IX_Orders_MerchantId_Status_CreatedAt
ON dbo.Orders (MerchantId, Status, CreatedAt)
INCLUDE (CustomerId, Total, Currency, ItemCount, ShippingMethod, PaymentRef)
WITH (ONLINE = ON);
```

Checkout dropped from **4 seconds to 15 ms**. By week 3, `dbo.Orders` had **eleven** non-clustered indexes. A nightly import adds orders from partner sales channels in batches of 10,000. It now ran **40% slower**, and it created log twice as fast.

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

**Why, in four parts:**

1. **One more structure for each row.** Each insert now writes to the clustered index and every non-clustered index: twelve structures by week 3. One more is not a small share of extra work if the new one is the most costly.
2. **Width.** Six included columns made each index row large. So each insert logged many more bytes for this index than for narrow ones.
3. **Insert position.** The clustered index adds at the end (`OrderSeq` goes up). The new index is sorted by `MerchantId`. A batch from thousands of merchants touches thousands of different leaf pages, many of them full. This causes **page splits**, each one logged and each one changing extra pages.
4. **Updates too.** `Status` is a **key** column. Every status change (paid, packed, shipped) now **moves** the row inside the new index. That is a delete and an insert, both logged.

**How to prove it before you argue about it:**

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

A high `leaf_allocation_count` on the new index during the batch time confirms the splits. To measure the log side, use log bytes per batch, from `sys.dm_db_resource_stats` (`avg_log_write_percent`) or log backup sizes.

**How you balance it:**

| Lever | Effect on reads | Effect on writes |
|---|---|---|
| Keep only the `INCLUDE` columns that checkout really returns | Same seek; maybe a few lookups | Fewer bytes logged per row |
| Move `Status` out of the key (or into `INCLUDE`) if the query filters on it only a little | Slightly more rows read in the range | No row moves on status changes |
| **Filtered index** on open orders only (`WHERE Status IN ('Pending','Paid')`) | Smaller, busier index for checkout | Old orders are no longer maintained in it |
| Combine with an existing `(MerchantId, ...)` index | One index serves both | One structure fewer |
| Fill factor on this index only | Slightly more pages to read | Fewer splits between rebuilds |
| Sort the batch by the index key before inserting | None | Fewer random pages touched |
| Read from another place: a named replica, or the `orders-view` read model | Takes load off the primary | No index on the primary at all |

In the week-3 index review, ShopScale kept the fast reads and won back the write speed.

- `sys.dm_db_index_usage_stats` showed which indexes were worth their writes.
- Eleven non-clustered indexes became **six**.
- A **filtered** index replaced the old status index.
- The batch import was sorted by `MerchantId`.

The import returned to its old speed.

**The general rule.** An index is worth it when **(reads it saves × how often × business value)** is bigger than **(writes it adds × how often)**. Checkout reads earn money and happen thousands of times a minute.

The batch runs once a night. A 15% slower batch may be fine. 40% slower, with log pressure that puts the RPO (how much data you can lose) at risk, is not. Explain the trade-off with numbers and a business decision, not personal taste.

**The same in other engines.** In PostgreSQL, every extra index also **stops HOT updates** for any update that changes its columns ([Q27](#db-interview-tier2/h-q27-what-is-a-hot-update-and-how-do-you-get-more-of-them)). In Cosmos DB, indexing every property roughly doubled ShopScale's **write RUs** ([Q35](#db-interview-tier2/h-q35-how-does-the-indexing-policy-affect-write-cost-in-cosmos-db-and-how-do-you-tune-it)). The same rule, paid in three different ways.

Background is in System Design's [indexes: the price of fast reads](#sd-storage-engines/h-10-indexes-the-price-of-fast-reads). [Chapter 2](#db-indexing) has ShopScale's full index review.

**What great candidates add:**
- **Log growth affects more than disk space.** It slows log backups, increases replication and geo-replication delay, and makes recovery longer. In Hyperscale, it uses the speed of the log service.
- `sys.dm_db_index_usage_stats` resets on restart and failover. So collect it over time before you drop anything.
- For very large one-time loads, turning off and then rebuilding a non-clustered index can be cheaper than updating it row by row. Never do this on a live table that checkout reads.

**Red flags:**
- "Indexes only cost disk space."
- Suggesting to drop the index without measuring how many reads it serves.
- Not mentioning page splits or key order.

**Interviewer follow-up:** *Why did the log grow more than the data?*

**Answer:** The log records every change, including internal ones. A page split logs the new page and every row moved. A key change logs a delete and an insert in the index.

The log keeps all of this until a log backup (and any replica) has it. The data file grows only by the new rows. The log carries all the changes in between.

**Interviewer follow-up:** *Checkout and the batch both matter. As a principal engineer, how do you decide who gets the index?*

**Answer:** Put both on the same scale. One side: checkout's SLO (target: p99 under 300 ms, as Vikram wants) and its money per minute. Other side: the time window the batch must finish in, and the RPO that log growth puts at risk.

Then find a design that satisfies both. It is almost always a narrower or filtered index plus a change to the batch, not a winner and a loser. Write the decision as an ADR (decision record) with the numbers. Set a review for when order volume doubles.

---
## SQL Server concurrency

The processor has almost nothing to do, and the checkout stands still. Somebody is waiting for somebody else. For example, one clean-up job changes 6,200 rows, and shoppers wait 40 seconds.

### Q21. RCSI vs snapshot isolation: what's the difference, and which would you use where?

> **The idea:** Both keep old row versions so readers don't block. They differ in whether you see data as of one statement or one transaction.

**Short answer:**

- Both use **row versioning**, so readers take no shared locks and do not block writers.
- **RCSI** (read committed snapshot isolation) is a database setting that changes what read committed means. **Each statement** sees data as it was when **that statement** started.
- **Snapshot isolation** is a separate level that a session must choose. **The whole transaction** sees data as it was at its first read. If it tries to update a row someone else changed after that, it fails with an **update conflict** (error 3960).
- RCSI is the easy default for OLTP readers, and is on by default in Azure SQL Database.
- Snapshot is for several reads that must agree with each other, such as a report or a reconciliation (money check). Writes need retry code.

**Full answer:**

RCSI is like taking a new photo of a whiteboard every time you look. Snapshot isolation is taking one photo at the start of a meeting and using it all meeting. If you then try to erase something on the real board that changed after your photo, you are told to start again.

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
| How you turn it on | `ALTER DATABASE ... SET READ_COMMITTED_SNAPSHOT ON` | `ALLOW_SNAPSHOT_ISOLATION ON`, then `SET TRANSACTION ISOLATION LEVEL SNAPSHOT` in each session |
| Snapshot taken at | Start of each statement | First data access in the transaction |
| Consistent across statements? | No | Yes |
| Write-write conflict | Waits for the lock, then updates the latest version | Error 3960, transaction rolled back |
| Code changes needed | Usually none | You choose it, plus retry code |
| Default in Azure SQL Database | On | Allowed, but not used unless a session asks |

**ShopScale, month 3.** The on-premises `OrderWarehouse` used plain locking read committed. A 20-minute finance report took shared locks and held up the checkout writes copied into the warehouse. Those writes then blocked the next report.

Rahul turned on **RCSI** for the warehouse. He moved the settlement report to **snapshot isolation**, because its three statements (totals, refunds, fees) had to agree with each other. The report never writes, so update conflicts cannot happen.

**Where the versions go.** In SQL Server, versions live in **tempdb**. When accelerated database recovery is on (as in Azure SQL Database), they live in the **persistent version store** in the user database. A long snapshot transaction keeps old versions alive, so the version store grows. Watch `sys.dm_tran_active_snapshot_database_transactions` and `sys.dm_tran_persistent_version_store_stats`.

**What great candidates add:**
- RCSI can **change results** in code that depended on blocking. A "check, then insert" used to wait for the other writer. Now it reads the last committed value and continues. Use `UPDLOCK` or a unique constraint for such logic.
- PostgreSQL's read committed **works like** RCSI (a snapshot per statement). Its repeatable read is snapshot isolation, with a serialization failure on write conflicts. The idea is the same; the error codes are not.
- In Azure SQL, the locking improvement that works with RCSI is optimized locking ([Q22](#db-interview-tier2/h-q22-what-is-optimized-locking-and-what-do-tid-locking-and-lock-after-qualification-change)).

**Red flags:**
- "RCSI and snapshot are the same thing."
- Turning on snapshot isolation for writers without retry code.
- Not knowing where versions are stored.

**Interviewer follow-up:** *After moving to Azure SQL Database, stock is oversold in inventory reservation. This never happened on premises. Why?*

**Answer:** On premises, under locking read committed, the reservation code read the stock with a shared lock, and could be made to wait for another writer. In Azure SQL Database, RCSI is on. The read returns the last committed value without waiting, so two sessions both see "1 left".

The code depended on blocking that it never asked for. Fix it with one atomic update with a condition (`UPDATE ... SET Qty = Qty - 1 WHERE Sku = @Sku AND Qty >= 1`) or a read with `UPDLOCK`. Do not turn RCSI off.

**Interviewer follow-up:** *Can you turn on RCSI without downtime?*

**Answer:** `READ_COMMITTED_SNAPSHOT ON` needs no other active connections at the moment it switches. On a busy server, you either add `WITH ROLLBACK IMMEDIATE` in a quiet period (this kills open transactions) or wait. Test the version store load first. In Azure SQL Database it is already on, so the question does not come up.

---

### Q22. What is optimized locking, and what do TID locking and lock after qualification change?

> **The idea:** Optimized locking holds fewer locks for less time. That means less blocking and less escalation.

**Short answer:**

- **Optimized locking** is a SQL Server Database Engine feature. It is **always on in Azure SQL Database** and part of SQL Server 2025. It reduces how many locks writers hold, and for how long.
- **Transaction ID (TID) locking**: a writing transaction holds one lock on its own transaction ID. It does not keep row and page locks on everything it changed until commit. Each row lock is released as soon as the row is changed.
- **Lock after qualification (LAQ)**: with **RCSI**, an `UPDATE` or `DELETE` checks its `WHERE` condition against the latest committed version **without taking update locks**. It locks only the rows that match.
- The result: less lock memory, far fewer **lock escalations** (many small locks becoming one big one) and fewer chains of writers blocking each other.
- It is built on accelerated database recovery.

**Full answer:**

In a busy library, the old rule was: a reader put their own tag on every book they touched until they left. With TID locking, the reader wears one badge, "transaction 812 at work". Anyone who finds a book that 812 changed waits for the badge, not for a tag on each book.

LAQ is looking along the shelves without touching every book. You take only the ones you want.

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

**Check if it is on:**

```sql
SELECT name, is_read_committed_snapshot_on, is_accelerated_database_recovery_on, is_optimized_locking_on
FROM sys.databases
WHERE name = DB_NAME();
```

(Column names show the shape only; check the current docs. `DATABASEPROPERTYEX` also shows it.)

**ShopScale, month 3.** On Black Friday, the job that expires reservations ran one `UPDATE` on `dbo.Inventory`, joined to `dbo.InventoryReservations`. At 00:40 it touched 6,200 rows.

- It ran inside a .NET `TransactionScope`, which uses SERIALIZABLE by default.
- So even on Azure SQL Database, it held every row and key-range lock until commit.
- Past about 5,000 locks it escalated to a table lock ([Q23](#db-interview-tier2/h-q23-what-is-lock-escalation-and-how-do-you-stop-a-5-000-row-update-from-locking-the-whole-table)), which then blocked checkout.

Optimized locking releases locks early only at READ COMMITTED and RCSI. The service was changed to set `IsolationLevel.ReadCommitted` (RCSI in Azure SQL Database). The same job then held one TID lock plus short row locks, never escalated, and checkout kept working.

The isolation level, not the platform, decided if optimized locking could help. [Chapter 4](#db-concurrency) has the full timeline.

**What it does not do:**

- Two transactions updating the **same row** still clash, and one waits.
- Deadlocks happen less often but can still happen, especially when tables are used in different orders.
- LAQ needs RCSI. Without it you get only TID locking.
- On Azure SQL Managed Instance, whether you have it depends on the update policy. Sources differ, so check the current docs.

**What great candidates add:**
- With LAQ, a matching row may change between the check and the lock. The engine then **checks again** on the newest version. When many writers fight for the same rows, these extra checks cost work.
- Monitoring changes too. Blocking now shows waits on `XACT` (transaction) resources, not only `KEY` or `PAGE` locks. So update your blocking queries and runbooks.

**Red flags:**
- "Optimized locking means no blocking."
- Not linking LAQ to RCSI.
- Not knowing it is on by default in Azure SQL Database.

**Interviewer follow-up:** *After the move to Azure SQL, your blocking dashboard stopped showing row-lock waits. Did blocking go away?*

**Answer:** Not always. With TID locking, a session that wants a row changed by an uncommitted transaction waits on that transaction's **TID lock**. It appears as an `XACT` resource in `sys.dm_tran_locks` and in blocked-process reports. Dashboards that filter on `KEY` and `PAGE` miss it. Update the queries, then compare blocking time before and after.

**Interviewer follow-up:** *Why does LAQ reduce deadlocks between two updates on one table?*

**Answer:** Classic updates take **update locks on every row they read** while checking the condition. So two updates scanning the same ranges in different orders can each take locks the other needs. With LAQ, the check reads committed versions without locks.

Each update locks only the rows it will really change. Fewer locks in fewer places means fewer circles of waiting.

---

"Our database has optimized locking," says the candidate. "So this job can't block anybody."

"At which isolation level does the job run?" asks Rahul.

"The normal one. I think."

"It ran at SERIALIZABLE. The code around it chose that, and nobody saw it."

### Q23. What is lock escalation, and how do you stop a 5,000-row update from locking the whole table?

> **The idea:** Many small locks cost memory, so the engine may swap them for one big one. Smaller batches help avoid it.

**Short answer:**

- SQL Server keeps locks in memory.
- When one statement takes **about 5,000 locks on one object** (a table, index or partition), or lock memory is low, the engine tries to **escalate**. It replaces many row or page locks with **one table (or partition) lock**.
- This saves memory, but blocks everyone else who needs that table.
- To avoid it, make changes in **batches** below the limit. Add a good index so fewer rows are locked. Use partition-level escalation (`LOCK_ESCALATION = AUTO`) on partitioned tables. On Azure SQL Database, rely on **optimized locking**, which keeps far fewer locks.
- Turning escalation off is the last choice.

**Full answer:**

A hotel gives out room keys. Giving 5,000 separate keys to one tour group is a lot of work. So the manager gives them one master key for the whole floor. It is easy for the hotel, but bad for every other guest who wanted a room on that floor.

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

**ShopScale, month 3.** At 00:40 on Black Friday, the expiry job released abandoned reservations in `dbo.Inventory` in one statement. It touched **6,200 rows** at SERIALIZABLE. It passed the 5,000-lock limit and escalated to a table lock.

Checkout's reservations waited behind it for 40 seconds. Part of the fix was batching, at most 2,000 rows per transaction. The same method fixes the nightly price sync, which updates a merchant's whole product list in `dbo.Inventory`:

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

Each batch commits quickly, holds fewer than 5,000 locks and lets checkout run between batches. The condition must move forward (here, `PriceSyncedAt`) and be **indexed**. If not, each batch scans the table again.

**Your choices, in order:**

| Option | Effect | Cost |
|---|---|---|
| Batch the change | Each statement stays under the limit | More round trips; the whole change is not atomic |
| Index the `WHERE` clause | Fewer rows read and locked | Write cost of the index |
| `LOCK_ESCALATION = AUTO` on a partitioned table | Escalates to the partition, not the table | Only helps if other work is on other partitions |
| Optimized locking (Azure SQL Database) | Far fewer locks held | Platform-dependent |
| RCSI | Readers no longer care about writers' locks | Does not help writer against writer |
| `LOCK_ESCALATION = DISABLE` or trace flags | No escalation | Lock memory can grow until the instance suffers |

**Watching it happen:**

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
- The limit counts locks **for each statement, for each object reference**. Escalation goes **directly to the table or partition**, never from row to page.
- If another session holds a clashing lock, escalation **fails without an error and tries again later**. That is why "attempts" and "successes" differ.
- PostgreSQL **never escalates** row locks. Row locks are stored in the row header, not in a lock table, so there is no memory reason to. It has other problems instead (multixacts, waiting on `FOR UPDATE`).

**Red flags:**
- "Turn on trace flag 1211 to stop escalation" as the first answer.
- Batching without an index for the batch condition.
- Thinking escalation goes row to page to table.

**Interviewer follow-up:** *You batched the update, but checkout still waits. What next?*

**Answer:** Check what it is waiting for.

- If each batch still scans the table, it holds locks on rows it reads under locking read committed, and it is slow. Add the index.
- If checkout touches the same rows, the clash is real. You need a different time or a smaller batch.
- If it is a different table, look for a trigger or foreign-key check that touches more than you think.

The blocked-process report, or `sys.dm_exec_requests` with `blocking_session_id`, tells you which one.

**Interviewer follow-up:** *Why not put the whole price sync in one transaction, so it is atomic?*

**Answer:** One transaction of 200,000 rows holds every lock until commit. It escalates and grows the log, which cannot be cleared until it ends. All prices may have to change together. Then load them into a **staging table** (a temporary holding table) and switch quickly. Use a partition `SWITCH`, a synonym flip, or a version column that readers filter on.

Then the long work happens away from the busy table.

---

## PostgreSQL MVCC, indexes and operations

PostgreSQL keeps the old version of every row that you change. That's kind to readers, but somebody must clean up. For example, a payment that changes its status three times leaves three dead rows behind.

> [!IMPORTANT]
> When space keeps growing, find what holds back cleanup before you change settings.

### Q24. Why is a 60 GB table taking 400 GB on disk? Explain bloat and the xmin horizon.

> **The idea:** PostgreSQL keeps old row versions until cleanup can remove them. One old transaction can stop that cleanup.

**Short answer:**

- In PostgreSQL, an `UPDATE` writes a **new row version (tuple)** and marks the old one **dead**. A `DELETE` only marks it dead.
- The space can be used again only after **vacuum** removes dead rows that **no running transaction can still see**.
- The oldest snapshot still in use sets the **xmin horizon**. Dead rows newer than it cannot be removed.
- These can hold the horizon back for hours: a long transaction, an abandoned replication slot, a forgotten prepared transaction, or a replica with `hot_standby_feedback`.
- Then every update leaves waste behind. The table and indexes **bloat** (grow with empty space): more pages to scan, fewer cache hits, everything slower.
- Plain vacuum makes the space reusable but rarely gives it back to the operating system. To shrink files you must rewrite the table: `VACUUM FULL`, `pg_repack`, or `REPACK (CONCURRENTLY)` in PostgreSQL 19.

**Full answer:**

Imagine an office where nobody may shred an old version of a document while someone might still be reading it. One person opens a document on Monday and never closes it. So nothing printed since Monday can be shredded. By Friday the office is full of paper.

**ShopScale, month 4.** Nisha's `ledger.entries` table held **60 GB of live data but used 400 GB of disk**. Every payment updates a status column several times (authorised, captured, settled), so the table keeps making dead rows.

**Eleven days** earlier, a finance report tool had opened a `REPEATABLE READ` transaction for a month-end check. The analyst closed the laptop, and the session stayed **idle in transaction** (doing nothing, but still open). An unused logical replication slot, `cdc_trial`, was also holding 41 GB of WAL.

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

**Find what holds the horizon:**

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

1. **Stop the holder.** Tell its owner, then run `SELECT pg_terminate_backend(pid)` for the idle transaction. Delete an abandoned slot.
2. **Let vacuum catch up.** Run `VACUUM (VERBOSE) ledger.entries;` and watch `n_dead_tup` go down.
3. **Get the space back** if you need it. Use `pg_repack` (an extension; check your platform has it) or, on PostgreSQL 19, `REPACK (CONCURRENTLY)`. Both rewrite without a long exclusive lock. `VACUUM FULL` also works but locks the table the whole time.
4. **Stop it happening again.** Set `idle_in_transaction_session_timeout` for application and BI (report tool) roles. Alert on transaction age and slot lag. Tune autovacuum for the table ([Q25](#db-interview-tier2/h-q25-how-do-you-tune-autovacuum-for-a-hot-table-like-a-payments-ledger)).

```sql
ALTER ROLE finance_reporting SET idle_in_transaction_session_timeout = '15min';
```

The full detail is in [Chapter 5](#db-postgres-mvcc).

**What great candidates add:**
- **Index bloat** often matters more than table bloat. B-tree pages emptied by deletes are only partly reused. `REINDEX CONCURRENTLY` rebuilds them while the database stays online.
- A read replica with `hot_standby_feedback = on` tells the primary the xmin of its oldest query. So a long query **on the replica** bloats the **primary**.
- Not every update makes waste that needs vacuum. **HOT updates** can be cleaned page by page ([Q27](#db-interview-tier2/h-q27-what-is-a-hot-update-and-how-do-you-get-more-of-them)).

**Red flags:**
- "Run `VACUUM FULL` nightly."
- Not knowing that updates create new row versions.
- Tuning autovacuum harder while the xmin horizon is still held back.

**Interviewer follow-up:** *Autovacuum runs every minute on that table, but `n_dead_tup` keeps rising. What is happening?*

**Answer:** Vacuum runs but cannot remove anything, because the dead rows are newer than the xmin horizon. `VACUUM (VERBOSE)` says this: it reports dead rows that are "not yet removable", and the oldest xmin. More workers or a lower limit will not help. Find and stop whatever holds the horizon.

**Interviewer follow-up:** *Why does plain `VACUUM` not give the 340 GB back to the disk?*

**Answer:** Plain vacuum marks space as free **inside** the table's pages (in the free space map) for later inserts and updates. It only removes empty pages at the very **end** of the file. Live rows are spread through the file, so the end is rarely empty.

To return space, you must rewrite the table without gaps. `VACUUM FULL`, `pg_repack` and `REPACK (CONCURRENTLY)` do this.

---
"Can I just end that old session?" asks the candidate. "Then vacuum can clean again."

"Whose session is it?" asks Nisha.

"Finance, I believe."

"Then you phone finance first. And you set a timeout, so that nobody has to phone next time."

### Q25. How do you tune autovacuum for a hot table like a payments ledger?

> **The idea:** A percentage trigger works for small tables. On a huge, busy table it starts far too late.

**Short answer:**

- Autovacuum starts on a table when dead rows are more than **`autovacuum_vacuum_threshold` + `autovacuum_vacuum_scale_factor` × live rows**. The defaults are 50 and 0.2, so 20% of the table.
- On a big, busy table, 20% is far too late. On ShopScale's 310-million-row ledger that is about 62 million dead rows before vacuum starts.
- Tune **each table**. Lower the scale factor, or set it to 0 and use a fixed number. Raise the **cost limit** so each run does more work before it pauses. Give enough **workers** and **memory** for the indexes.
- Then measure: dead rows, time since the last autovacuum, and how long runs take.
- None of this works while the xmin horizon is held back ([Q24](#db-interview-tier2/h-q24-why-is-a-60-gb-table-taking-400-gb-on-disk-explain-bloat-and-the-xmin-horizon)).

**Full answer:**

Imagine an office cleaner who only comes when a fifth of the bins are full. In a small office that is fine. In a building with a thousand bins, by the time 200 overflow, the corridors are already blocked. You want the cleaner to come to each floor more often, and to work faster.

**The settings that matter:**

| Setting | Default | What it controls | Ledger setting at ShopScale |
|---|---|---|---|
| `autovacuum_vacuum_scale_factor` | 0.2 | Fraction of live rows that must be dead | 0.01 on `ledger.entries` |
| `autovacuum_vacuum_threshold` | 50 | Fixed number added to the above | 10,000 |
| `autovacuum_vacuum_insert_scale_factor` | 0.2 | Vacuum after inserts, for freezing and the visibility map | 0.01 on `ledger.entries` |
| `autovacuum_vacuum_cost_limit` | -1 (uses `vacuum_cost_limit`, 200) | Work done before each pause | 2,000 on the ledger |
| `autovacuum_vacuum_cost_delay` | 2 ms | Pause length | 1 ms on the ledger |
| `autovacuum_max_workers` | 3 | Parallel workers across all tables | 6 (needs a restart; shared cost budget) |
| `autovacuum_work_mem` / `maintenance_work_mem` | -1 / 64 MB | Memory for dead row ids in each pass | 1 GB, so one pass covers all indexes |

These defaults are from recent PostgreSQL versions. Check your version's documentation, because some defaults and limits have changed.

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

On flexible server, server-wide settings such as `autovacuum_max_workers` are **server parameters** (set in the portal, CLI or Bicep). Table settings use `ALTER TABLE` as above.

**ShopScale, month 4.** After the idle finance session was gone, Nisha tuned the ledger as in the table. Autovacuum changed from one run of many hours each day to many short runs each hour. Dead rows stayed under 1% of the table, and the cache hit ratio for ledger reads rose again.

She also added alerts on `n_dead_tup / n_live_tup > 0.05`, and on no autovacuum on the ledger for 6 hours.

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
- The **cost limit is shared** by all running workers. So adding workers without raising the limit makes each one slower.
- Vacuum works through **every index** on the table. If `autovacuum_work_mem` is too small for all the dead row ids, it scans the indexes several times. Recent versions store these ids in much less space, which helps.
- **Analyze matters too.** Tune `autovacuum_analyze_scale_factor` so planner statistics stay fresh on the same busy tables.

**Red flags:**
- "Turn autovacuum off and run a nightly `VACUUM`."
- Changing only global settings for one busy table.
- Raising `autovacuum_max_workers` without raising the cost limit.

**Interviewer follow-up:** *In one number, how do you know autovacuum is keeping up?*

**Answer:** The dead row share over time for each busy table (`n_dead_tup / n_live_tup` from `pg_stat_user_tables`), with the time since the last autovacuum next to it. If the share keeps rising between runs and never comes down, vacuum is losing.

Also watch the oldest transaction age, so you can tell "vacuum is too slow" from "vacuum is blocked".

**Interviewer follow-up:** *Why do tables that only get inserts need vacuum at all?*

**Answer:** They create no dead rows. But vacuum also **sets the visibility map** (so index-only scans can skip heap reads) and **freezes** old rows, which prevents wraparound. Without autovacuum that starts on inserts, a huge insert-only table like `events.page_views` would be visited only by a heavy anti-wraparound vacuum, all at once.

---

### Q26. What is transaction ID wraparound, and what do you do when you see the warning?

> **The idea:** Transaction IDs are a limited counter that goes round in a circle. Old rows must be frozen before it wraps.

**Short answer:**

- PostgreSQL marks each row with the **32-bit transaction ID** that created it.
- IDs are compared in a circle: about **2 billion** are "in the past" and 2 billion "in the future".
- Old rows must be **frozen** (marked visible to everyone, whatever their ID) before the counter moves about 2 billion past them. If not, they would suddenly look like future rows and **disappear**.
- To stop this, autovacuum runs a strong **anti-wraparound vacuum** when a table's oldest unfrozen ID is older than `autovacuum_freeze_max_age` (default **200 million**).
- If it still falls behind, PostgreSQL warns, then **stops giving out new transaction IDs** to protect the data.
- What to do: find what blocks freezing (usually the same xmin holders as with bloat), remove it, and vacuum the oldest tables first.

**Full answer:**

Think of a clock with only 12 hours. "3 o'clock" is clear if it is within six hours of now. A note marked "3" that is older than six hours could be from the morning or the afternoon. **Freezing** means replacing the time on old notes with "long ago".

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

**ShopScale, month 4, the second alarm.** The same 11-day idle transaction that bloated the ledger also stopped freezing in the whole database. Nisha had set an alert on `age(datfrozenxid)` at 1 billion. It fired at 1.23 billion, about 57% of the way to wraparound.

At about 110 million transaction IDs a day, the log would have started showing wraparound warnings in about eight days. Nisha's runbook:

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

She vacuumed the oldest tables first, with a higher cost limit, while checkout kept running. Within three days the age was back under 200 million.

**Protections:**

| Guardrail | Why |
|---|---|
| Alert on `age(datfrozenxid)` at, for example, 500 million and 1 billion | Long before PostgreSQL's own warnings |
| Alert on oldest transaction age and replication slot lag | The usual blockers |
| `idle_in_transaction_session_timeout` for app and BI roles | Removes the most common blocker |
| Insert-triggered autovacuum on insert-only tables | Freezes as it goes |
| Watch **multixact** age too (`mxid_age(datminmxid)`) | Row locks shared by several transactions use a separate counter that can also wrap |

**What great candidates add:**
- Normal autovacuum gives way when there is a lock clash. Anti-wraparound autovacuum **does not**, so it can block DDL (schema changes). Teams often notice it for the first time this way.
- Freezing writes to every old page, so it causes a **burst of I/O and WAL**. Regular insert-triggered vacuums spread this cost out.
- The exact warning and stop limits have changed between versions. Explain how it works, and check your version's docs for the numbers.

**Red flags:**
- "Restart the server to reset transaction IDs."
- Not knowing that freezing is the fix.
- No monitoring of `datfrozenxid` age.

**Interviewer follow-up:** *Why is wraparound more dangerous on a quiet database with one huge table than on a busy one?*

**Answer:** Busy small tables are vacuumed often, so they freeze as they go. A huge table that is rarely updated may never reach the dead-row limit. So its first vacuum is the anti-wraparound one, which must read and freeze the whole table at once.

That can take hours and much I/O. Insert-triggered vacuum and a lower `autovacuum_freeze_max_age` on that table spread the work.

**Interviewer follow-up:** *Can a read replica cause wraparound pressure on the primary?*

**Answer:** Yes, in two ways. With `hot_standby_feedback = on`, the replica's oldest query holds back the primary's xmin. A logical replication slot whose reader stopped holds `catalog_xmin`. Both stop freezing on the primary. Alert on slot lag and long replica queries, and delete slots that have no reader.

---

### Q27. What is a HOT update, and how do you get more of them?

> **The idea:** An update is cheap when no indexed column changes and the new version fits on the same page.

**Short answer:**

- A **heap-only tuple (HOT) update** happens when an `UPDATE` changes **no indexed column** and the **new row version fits on the same page** as the old one.
- PostgreSQL writes the new version on that page and links it from the old one, **without adding any new index entries**. Indexes still point to the old position and follow the link.
- HOT updates are much cheaper (no index writes, less WAL). Their dead versions can be cleaned page by page during normal reads, without waiting for vacuum.
- You get more by **leaving free space on pages** (a lower `fillfactor`), and by **not indexing columns that change often**.

**Full answer:**

Think of fixing a mistake on a page in a ring binder. You write the correct line just below, with an arrow. The binder's index still points to the same page, so nobody has to change it.

If the page is full, you must move the line to a new page and update every index that points to it.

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

**ShopScale, month 4.** The ledger's `status` and `updated_at` columns change at every step. The settlement job searched by `status`, so `status` was in an index. That meant **every** status update was not HOT and wrote to all six indexes on the table. Nisha checked:

```sql
SELECT relname, n_tup_upd, n_tup_hot_upd,
       round(100.0 * n_tup_hot_upd / nullif(n_tup_upd, 0), 1) AS hot_pct
FROM pg_stat_user_tables
WHERE schemaname = 'ledger'
ORDER BY n_tup_upd DESC;
```

Only 3% were HOT. She made these changes:

1. Replaced the settlement job's `status` index with an index on `settlement_batch_id`, plus a small **queue table** of entries waiting for settlement. So `status` was in no index (`updated_at` had never been indexed).
2. Set `fillfactor = 85` on the table.
3. Rewrote the table once with `pg_repack`, so the new fill factor applied to existing pages.

HOT updates rose above 80%, WAL size fell and index bloat stopped growing.

```sql
ALTER TABLE ledger.entries SET (fillfactor = 85);
DROP INDEX CONCURRENTLY ledger.ix_entries_status;
CREATE INDEX CONCURRENTLY ix_entries_settlement_batch
  ON ledger.entries (settlement_batch_id);
```

Note the trap she avoided. A partial index such as `WHERE status = 'failed'` looks harmless. But a column used in a partial index's **condition** also blocks HOT. So `status` must stay out of conditions too. Measure after the change, as Nisha did; do not just assume.

**What great candidates add:**
- `fillfactor` affects only **new** pages. Existing pages need a rewrite to get the free space.
- Since PostgreSQL 16, updates that change only columns in **summarising indexes such as BRIN** can still be HOT. Check the docs for details.
- **SQL Server has no direct equal.** There, updating a non-key column changes the clustered index in place, and non-clustered indexes change only if they contain the column. The shared lesson: "do not index often-changing columns without thought" ([Q20](#db-interview-tier2/h-q20-an-index-fixes-a-read-and-slows-the-writes-how-do-you-balance-read-and-write-trade-offs)).

**Red flags:**
- Indexing `updated_at` on a table with many updates "for the dashboard", without counting the cost.
- Setting `fillfactor` to 50 everywhere.
- Never having looked at `n_tup_hot_upd`.

**Interviewer follow-up:** *The HOT share is low, but no indexed columns change. Why?*

**Answer:** The pages are full, so the new version does not fit on the same page. This is common on tables loaded full and then updated. Lower the `fillfactor` and rewrite the table once. Also check row width: a growing `jsonb` column can push the new version off the page even with free space.

**Interviewer follow-up:** *What does a low HOT share cost you in practice?*

**Answer:** Every update adds a new entry to every index. That means more WAL, more index bloat, more vacuum work, more replication traffic and a less useful cache. On the ledger, it was the difference between six index writes for each status change and none.

---

### Q28. When would you use GIN, BRIN and partial indexes in PostgreSQL?

> **The idea:** Each index type answers a different question. Match the index to the way you search.

**Short answer:**

- **GIN** (generalised inverted index) indexes the **items inside** a value: keys and values in `jsonb`, members of arrays, words in `tsvector`, three-letter pieces with `pg_trgm`. Use it for "contains" and search (`@>`, `?`, full-text, `LIKE '%term%'`). It is fast to query, but slower and bigger to keep up to date.
- **BRIN** (block range index) stores only the **smallest and largest** value of a column for each group of pages. It is tiny. It helps only when the values **follow the order on disk**, like timestamps on an insert-only events table.
- **Partial indexes** include only rows that match a `WHERE` condition. They are smaller, cheaper and more exact for queries that always use that group.

**Full answer:**

**GIN** is a book's subject index: for each word, every page that mentions it. **BRIN** is a filing cabinet with a label on each drawer, such as "January 1–7". It is useless if papers are filed in random order, and perfect if filed by date.

A **partial index** is a separate list of "unpaid invoices only".

| Index | Best for | Size | Write cost | ShopScale use |
|---|---|---|---|---|
| B-tree | Equality, ranges, sorting | Medium | Medium | Primary and foreign keys |
| **GIN** | `jsonb` contains, arrays, full-text, trigrams | Large | High (reduced by the pending list) | Fraud search on `ledger.entries.metadata` |
| **BRIN** | Huge tables whose columns are naturally in order | Tiny | Very low | `events.page_views.viewed_at` |
| **Partial** | Queries on a small, fixed subset | Small | Low | Unsettled ledger entries, failed payments |

**ShopScale, month 5.** There were two problems at once. First, the risk team's new fraud search filtered ledger entries by details in the `metadata` `jsonb` column. It did **parallel sequential scans** of the whole ledger:

```sql
CREATE INDEX CONCURRENTLY ix_entries_metadata_gin
  ON ledger.entries USING gin (metadata jsonb_path_ops);

-- Uses the index: containment
SELECT entry_id FROM ledger.entries WHERE metadata @> '{"acquirer": "acq-eu-2"}';
```

`jsonb_path_ops` is smaller and faster for `@>` but supports fewer operators than the default `jsonb_ops`. Choose by the queries you run. Second, `events.page_views` had **2 billion rows** (410 GB), added in time order. It needed searches by time range without its 61 GB B-tree:

```sql
CREATE INDEX ix_page_views_viewed_brin
  ON events.page_views USING brin (viewed_at) WITH (pages_per_range = 64);
```

The BRIN index was only a few megabytes. A query for one hour of events skipped every page group whose smallest and largest values did not include that hour.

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
- BRIN is **lossy** (it gives only a rough match). The plan shows a `Bitmap Heap Scan` with `Rows Removed by Index Recheck`. If the data is not in order on disk (updates, late loads), BRIN reads most of the table.
- GIN's **fastupdate pending list** collects inserts to make them faster, but some queries must scan the list. After bulk loads, vacuum or `gin_clean_pending_list()` clears a large list.
- A **trigram GIN** index (`pg_trgm`) is the answer when `LIKE '%term%'` is slow.
- PostgreSQL 18 added **B-tree skip scan**. It can use a multi-column B-tree even when the query does not filter on the first column, if that column has few different values. So you need extra indexes less often.

**Red flags:**
- "GIN on every `jsonb` column."
- BRIN on a randomly ordered column.
- Not knowing partial indexes exist.

**Interviewer follow-up:** *The BRIN index on `viewed_at` stopped helping after old events from last year were loaded. Why?*

**Answer:** The load added old timestamps at the **end** of the table. So the newest page groups now contain both last year and today. Their smallest and largest values cover the whole year, so almost every query must read them.

The fix: load old data into its own **partition** ([Q31](#db-interview-tier2/h-q31-how-and-when-do-you-partition-a-2-billion-row-table)), so each partition stays in order. After big loads, run `brin_summarize_new_values` or rebuild the index.

**Interviewer follow-up:** *For unsettled entries, what does a partial index give you that a full B-tree does not?*

**Answer:** Smaller size and lower write cost. Only the 0.5% of unsettled rows are indexed, so it fits in memory and updates to settled rows do not touch it. Its statistics describe only that group. The catch: queries must include a condition that the planner can prove matches the index's `WHERE` clause.

---

"Where do you start to read a plan?" asks Nisha.

"At the top," says the candidate.

"The top is the end of the story. Start with the line that stands furthest to the right."

"There it reads 309 million rows and throws them away."

"And you've read only one line."

### Q29. Walk me through reading `EXPLAIN (ANALYZE, BUFFERS)` output.

> **The idea:** This command shows the plan and what really happened. Compare the guessed rows with the actual rows.

**Short answer:**

- `EXPLAIN` shows the planner's chosen plan with **estimated** costs and rows.
- `ANALYZE` **runs** the query and adds **actual** time, rows and **loops** for each node (step).
- `BUFFERS` adds page counts for each node: **shared hit** (found in shared buffers memory), **read** (fetched from the operating system or disk), **dirtied** and **written**.

Read from the most indented node outwards. Look for three things:

- where actual rows are very different from estimated rows (a statistics or condition problem);
- which node uses most time and buffers (the real limit);
- warning lines: `Rows Removed by Filter`, `Heap Fetches`, `Sort Method: external merge`, or hash `Batches` above 1.

**Full answer:**

An `EXPLAIN` is the travel plan. `ANALYZE` is the trip record with real times. `BUFFERS` is the fuel receipts.

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT merchant_id, sum(amount)
FROM ledger.entries
WHERE created_at >= now() - interval '1 day'
  AND entry_type = 'capture'
GROUP BY merchant_id;
```

Illustrative output, shortened:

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

**How Nisha read it:**

1. **Estimate vs actual**: 1,450,000 estimated and 1,398,210 actual. These are close, so statistics are fine.
2. **Where the work is**: the `Seq Scan` read **4.1 million pages** (about 31 GB at 8 kB) and **removed 309 million rows by filter**. That is every live row of the ledger (about 310 million), read to find one day's captures.
3. **Fix**: an index on `(entry_type, created_at)` that includes `merchant_id` and `amount`. After this, the same query read about 9,000 buffers and ran in 140 ms.

**Lines you should know:**

| Line | Meaning | Usual action |
|---|---|---|
| `rows=1` estimated, `rows=500000` actual | Bad estimate | `ANALYZE`, extended statistics, rewrite predicate |
| `loops=50000` on an inner node | A nested loop ran it 50,000 times. Multiply time by loops | An index on the inner side, or a hash join |
| `Rows Removed by Filter` large | Reading much more than returning | Index or partial index |
| `Heap Fetches: 900000` on an index-only scan | Visibility map not set | Vacuum the table |
| `Sort Method: external merge Disk` | The sort spilled to disk | More `work_mem` for that query, or an index that gives the order |
| `Batches: 16` on a hash | The hash spilled | More `work_mem`, or a better estimate |
| `shared read` high, `hit` low | Cold cache, or the table is bigger than memory | Read less data: indexes, partitions, fewer dead rows |

**What great candidates add:**
- `ANALYZE` **really runs** the statement. For `INSERT`, `UPDATE` or `DELETE`, put it inside `BEGIN; ... ROLLBACK;`.
- Since PostgreSQL 18, `EXPLAIN ANALYZE` includes buffer counts by default. Check your version, and still add `BUFFERS` so the habit works everywhere.
- `auto_explain` records the plans of slow queries automatically in production. `pg_stat_statements` shows **which** queries to explain first. Both are available on Azure Database for PostgreSQL flexible server; check the docs to enable them.

**Red flags:**
- Reading only the cost of the top node.
- Running `EXPLAIN ANALYZE` on a production `DELETE` without a transaction.
- Mixing up planner cost units with milliseconds.

**Interviewer follow-up:** *The estimate is accurate but the query is still slow. Where do you look?*

**Answer:** At buffers and how the data is reached. The estimate of a huge row count may be correct. Then the plan may be right for the question. So the fix is to read less. Use a better index, a partial index or partition pruning (skipping partitions). Or remove bloat, or change the question (pre-calculate totals in a summary table).

Also compare `shared read` with `hit`. A plan that reads from disk is slow even when it is the right plan.

**Interviewer follow-up:** *How is this different from reading a SQL Server actual plan?*

**Answer:** The same ideas with different names. SQL Server shows estimated and actual rows, number of executions (PostgreSQL calls them loops), and logical reads with `SET STATISTICS IO` (PostgreSQL's buffers). SQL Server plans also show warnings (spills, implicit conversions, missing indexes) and memory grant details.

In both, first look for the biggest gap between estimated and actual rows.

---

### Q30. What are PgBouncer's pooling modes, and what breaks in transaction mode?

> **The idea:** A pooler shares a few database connections among many clients. In transaction mode, nothing carries over between transactions.

**Short answer:**

- PostgreSQL uses **one process for each connection**. So thousands of connections cost memory and switching time, and `max_connections` is a hard limit.
- **PgBouncer** (a connection pooler) sits in front. It shares a few server connections among many clients.
- **Session mode**: a client keeps a server connection for its whole session (safe, little gain).
- **Transaction mode**: a client gets a server connection only during each transaction (big gain, the usual choice).
- **Statement mode**: the connection returns after every statement (no multi-statement transactions).
- In transaction mode, anything that needs **session state** breaks. This includes session-level `SET`, session advisory locks and `LISTEN`/`NOTIFY`. It includes temporary tables kept across transactions. Depending on the PgBouncer version and settings, it also includes prepared statements.
- Azure Database for PostgreSQL flexible server has a **built-in PgBouncer** on **port 6432**, in **transaction mode** by default, on the General Purpose and Memory Optimized tiers.

**Full answer:**

A restaurant has 40 tables and 2,000 people who each want to sit for a minute. Session mode gives each person a table until they leave. Transaction mode seats them only while they eat one course. Statement mode moves them after every mouthful.

**ShopScale, month 5.** The ledger API and the events service ran on Kubernetes with an autoscaler, and each grew from 12 to 60 pods (running copies). Every pod used Npgsql's default client pool of up to 100 connections.

That could be **12,000 connections** against a server with `max_connections` at 1,000. On a campaign evening, the error was "sorry, too many clients already", and payments failed.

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

The fix:

1. Point the service at **port 6432** and keep transaction mode.
2. Size the server-side pool to what the database can run at the same time (about a small multiple of its vCores).
3. Cut each pod's client pool to `Max Pool Size=15`.

Now the autoscaler can add pods without adding database processes. Autoscaling is covered in the Kubernetes track's [autoscaling chapter](#k8s-autoscaling).

```bash
az postgres flexible-server parameter set --resource-group rg-shopscale-data \
  --server-name psql-shopscale-ledger --name pgbouncer.enabled --value true
az postgres flexible-server parameter set --resource-group rg-shopscale-data \
  --server-name psql-shopscale-ledger --name pgbouncer.default_pool_size --value 40
```

(Parameter names show the shape only; check the current docs.)

**What breaks in transaction mode, and the fix:**

| Feature | Why it breaks | Fix |
|---|---|---|
| `SET search_path` or `SET timezone` in a session | The next transaction may get a different server connection | `SET LOCAL` inside the transaction, or defaults on the role or database |
| Session advisory locks | The lock stays on a server connection that another client may get | Transaction-level advisory locks (`pg_advisory_xact_lock`) |
| `LISTEN` / `NOTIFY` listeners | Need a session that stays open | A direct connection for listeners |
| Temp tables across transactions | Belong to a server session | Create and drop within one transaction |
| Prepared statements | Prepared on one server connection, executed on another | Newer PgBouncer versions track protocol-level prepared statements (`max_prepared_statements`); check the version, or disable server-side prepares in the driver |

**What great candidates add:**
- **A bigger pool is not better.** More active connections than the server can run at once only adds waiting. Use Little's Law (concurrency = throughput × latency) to find a sensible number; see [System Design: Little's Law](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week).
- Migrations and admin tasks that need session features should connect **directly** on port 5432, not through the pooler.
- Long transactions defeat pooling: an open transaction holds a server connection. This is one more reason for `idle_in_transaction_session_timeout`.

**Red flags:**
- "Raise `max_connections` to 10,000."
- Using transaction mode with session-level `SET` and not knowing why settings appear in other requests.
- Not knowing that flexible server has a built-in pooler.

**Interviewer follow-up:** *After moving to transaction mode, some requests use the wrong `search_path`. Why?*

**Answer:** A client ran `SET search_path` for the session, which changed the **server** connection. Transaction mode then gave that connection to a different client. Use `SET LOCAL` inside the transaction, or set it on the role (`ALTER ROLE ... SET search_path`), so every connection starts the same.

By default, PgBouncer's `server_reset_query` runs only in session mode, so do not depend on it.

**Interviewer follow-up:** *How do you size the client pool per pod?*

**Answer:** From the work, not the number of pods. Measure the most transactions one pod really runs at the same time (often far fewer than its thread count). Add some spare room.

Cap it so that pods × pool stays well below what PgBouncer accepts. Size the server-side pool to what the database can run in parallel. The two numbers are set separately on purpose.

---

### Q31. How and when do you partition a 2-billion-row table?

> **The idea:** Partitioning splits one big table into smaller parts. It mainly helps you maintain and remove data.

**Short answer:**

- **Partitioning** splits one logical table into many physical parts by a **partition key**, usually a time range.
- Its main gains are for **running the database**. You can remove or archive old data by detaching a partition instead of a huge `DELETE`. You can vacuum and index smaller pieces, and keep each part in order.
- Queries are faster only when they filter on the partition key, so the planner can **prune** (skip) partitions.
- PostgreSQL uses **declarative partitioning** (`RANGE`, `LIST` or `HASH`). SQL Server uses a **partition function and scheme** with **aligned** indexes and `SWITCH`.
- Partition when the table's size makes maintenance, data removal or vacuum painful, not just because it has "a lot of rows".

**Full answer:**

One giant account book compared with a shelf of monthly books. Finding last week's entries is faster if you know which book to open. To throw away records from 2019, you remove a book instead of tearing out pages.

**ShopScale, month 5.** `events.page_views` had **2 billion rows** (410 GB) and grew by about 170 million rows a month, between 5 and 6 million a day. Data was kept for 13 months. So a nightly `DELETE` of old rows made huge amounts of WAL, bloat and vacuum work. Nisha moved it to monthly range partitions:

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

An identity column, or `uuidv7()` (new in PostgreSQL 18), gives ids that only go up. So inserts stay at the right-hand end of the B-tree.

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

**Rules that catch people:**

| Rule | Why |
|---|---|
| Primary keys and unique constraints must **include the partition key** | Uniqueness is only checked inside each partition |
| Queries must filter on the partition key to prune | Otherwise every partition is scanned |
| Create partitions **ahead of time** | An insert with no matching partition fails (or goes to a default partition, which then makes adding partitions slower) |
| Thousands of tiny partitions make planning slow | Keep partitions a good size: days or months, not minutes |
| In SQL Server, align indexes to the partition scheme | Non-aligned indexes block `SWITCH` |

**SQL Server and Azure SQL** do the same with `CREATE PARTITION FUNCTION`, `CREATE PARTITION SCHEME` and `ALTER TABLE ... SWITCH PARTITION`. The switch moves a whole partition in or out as a change to metadata only. With `LOCK_ESCALATION = AUTO`, escalation stops at the partition ([Q23](#db-interview-tier2/h-q23-what-is-lock-escalation-and-how-do-you-stop-a-5-000-row-update-from-locking-the-whole-table)).

**Cosmos DB** partitions automatically by partition key. This is a different thing: spreading over more servers, not data retention. When one server is not enough for PostgreSQL, **elastic clusters** on flexible server (managed Citus) split tables across servers. That is covered in [Chapter 6](#db-postgres-scale), and the general pattern is in [Design Patterns: sharding](#dp-sharding-index-static/h-pattern-sharding).

**What great candidates add:**
- Partitioning is not sharding. All partitions still live on **one server** and share its CPU, memory and I/O.
- Automate creating and removing partitions (with an extension like `pg_partman` where available, or a scheduled job). Check what your platform supports.
- Moving a live 2-billion-row table to a partitioned one is itself a zero-downtime migration. Create the partitioned table. Then dual-write or attach the old table as one partition, copy old data and switch. That is a [Tier 3](#db-interview-tier3) question.

**Red flags:**
- "Partition every table over 10 million rows."
- A partition key that queries never filter on.
- Thinking partitioning spreads load across servers.

**Interviewer follow-up:** *Queries became slower after partitioning. Why?*

**Answer:** Most likely the queries do not filter on `viewed_at`. So every partition's index is searched and the results joined together, which is more work than one big index. Other causes: too many small partitions make planning slow, or a parameterised query skips partitions only when it runs, so the plan looks worse.

Check `EXPLAIN` for how many partitions were scanned and whether "Subplans Removed" appears.

**Interviewer follow-up:** *Range by time or hash by tenant?*

**Answer:** Use range by time when data removal and time-window queries matter most, as for page views. Use hash by tenant when you must spread one huge tenant table evenly and queries always include the tenant.

But then the real need is often splitting across servers (elastic clusters). You can partition twice (time, then hash), but each level multiplies the number of partitions. Do it only with proof.

---
## Cosmos DB partition keys and RU tuning

The average looks calm, and shoppers still get errors. For example, one partition is full, and five have almost nothing to do.

### Q32. Total RU usage is low, but you're getting 429s. How do you find and fix a hot partition?

> **The idea:** Capacity is split between physical partitions. One busy key can be throttled while the rest sit idle.

**Short answer:**

- Provisioned throughput is split **equally between physical partitions**. Each serves at most about **10,000 RU/s**. A single **logical partition** also stops at about 10,000 RU/s.
- One partition key value may take most of the traffic. Then its physical partition uses up **its** share and returns **429 Too Many Requests**. The others do nothing. So the average for the whole container looks low.
- To prove it: check **Normalized RU Consumption by partition key range** (one range near 100%) and the diagnostic logs that show RU per partition key.
- To fix it: change the **key** to one with more values, synthetic or hierarchical, so the busy tenant spreads out.
- Burst capacity, per-partition autoscale and priority-based execution reduce the pain, but do not change how data is spread.

**Full answer:**

A supermarket has ten tills. Total capacity is large. But if every customer insists on till 3, its queue goes out of the door while nine cashiers chat.

**ShopScale, month 6.** Vivek's containers used `/merchantId`. During its sales, merchant `40017` alone made a large share of cart and session writes. The `carts` container had 60,000 RU/s on six physical partitions (about 10,000 each).

Average use was 18%, but that merchant's carts got 429 errors during its flash sale. Ashok saw the **$25,000/month** bill and asked the clear question: "We're paying for 60,000 and using about 11,000. Why are customers seeing errors?"

```mermaid
pie title RU consumed by partition key range at 20:00, illustrative
  "Range 1, merchant 40017" : 58
  "Range 2" : 9
  "Range 3" : 8
  "Range 4" : 9
  "Range 5" : 8
  "Range 6" : 8
```

**The proof, in order:**

1. **Azure Monitor metric**: Normalized RU Consumption, split by `PartitionKeyRangeId`. One range at 100% and the rest at 20–30% is the sign.
2. **Insights → Throughput → Top logical partition keys**, or the diagnostic logs, to find the key value.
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

**The fixes, best first:**

| Fix | What it changes | Limits |
|---|---|---|
| **New partition key** (synthetic or hierarchical, [Q33](#db-interview-tier2/h-q33-when-do-you-use-a-synthetic-partition-key-and-when-a-hierarchical-one)) | Spreads the busy tenant over many partitions | A data migration. Changing partition keys is GA but still moves data |
| Per-partition autoscale (dynamic scaling) | Each partition scales by its own load, so quiet ones cost less | Does not raise one logical partition above its limit |
| Burst capacity | Lets a quiet partition use saved throughput for a short time | Short bursts only; not guaranteed |
| Priority-based execution | Background jobs are limited first | Protects checkout; does not add capacity |
| More RU/s overall | Raises every partition's share | Pays for six partitions to help one |

ShopScale moved carts to the hierarchical key `/tenantId` then `/userId`. Merchant `40017`'s carts now spread across many partitions, and the 429 errors stopped. The 12-container design also became `catalog`, `carts` and `orders-view`.

The bill fell from $25,000 to about $7,000 to $9,000 a month (illustrative). The full redesign is in [Chapter 7](#db-cosmos-partitioning). The general hot-key theory is in [System Design: hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem).

**What great candidates add:**
- A partition can also be hot for **storage**. A logical partition near **20 GB** will cause trouble later, because writes to that key fail when it is full.
- Raising RU/s can **split** physical partitions. That does not help if the load is on one **logical** partition, because a logical partition cannot be split.
- Not every 429 is a hot partition. A whole container at 100% has too little capacity. A short spike may be a batch job that should run at low priority.

**Red flags:**
- "Double the RU/s."
- Not knowing throughput is divided per physical partition.
- Looking only at the average for the whole container.

**Interviewer follow-up:** *Doubling RU/s didn't stop the 429s. Why?*

**Answer:** The load is on one **logical** partition (merchant `40017`). It lives on one physical partition and cannot be split. Doubling RU/s raised every partition's share, or split physical partitions.

But that one logical partition still stops at about 10,000 RU/s. You paid for capacity the busy key cannot use. Only a key that spreads that merchant's items over many logical partitions helps.

**Interviewer follow-up:** *How would you have spotted this before production?*

**Answer:** A load test with **realistic uneven traffic**: replay a sale day where one merchant has 30–50% of the traffic, not an even random spread. Watch normalized RU per partition key range during the test.

Add this question to the design review of every new container. "What is the busiest single value of this key, and how many RU/s and GB will it need at peak?"

---

"Can't we just buy more?" asks Ashok, head of finance.

"We can," says Vivek. "But one merchant's carts all sit behind one key. That key stops at the same limit."

"So I'd pay for more, and nothing changes?"

"The bill changes."

### Q33. When do you use a synthetic partition key, and when a hierarchical one?

> **The idea:** Both fix a poor key. One builds a new value, the other uses natural levels in your data.

**Short answer:**

- Use a **synthetic key** when no single property has enough different values and an even spread. You build it by **joining** properties (`merchantId-2026-11-14`) or adding a **suffix** (`40017-7`, chosen at random or from a hash of the item id).
- Use a **hierarchical partition key** when your data has natural levels, such as tenant then user, and queries usually filter by the top level. It has up to **three levels**, set **when the container is created**.
- Cosmos DB can then send a tenant query only to the partitions that hold that tenant. A large tenant still spreads across many partitions and can grow past the 20 GB limit of one logical partition.

**Full answer:**

A synthetic key is like giving each parcel of a huge merchant one of ten postcodes on purpose. They spread across ten sorting offices, but to find them you must check all ten. A hierarchical key is like an address with country, city and street.

The post office can send "everything in this city" to the few right depots without visiting every depot in the country.

| | Synthetic key | Hierarchical key |
|---|---|---|
| How | You calculate a text property | The container is defined with up to 3 key paths |
| When set | Any time you write the item (but changing it means moving items) | When the container is created |
| Query by top level | Goes to all suffixes, or all partitions | Sent only to the partitions that hold that first part |
| Big tenant over 20 GB | Only if the suffix spreads it | Yes, the 20 GB limit applies to the full key path |
| Transactions | Within one synthetic value | Within one full key value |
| Typical use | Time series, sensor or event data with many writes | Multi-tenant SaaS: tenant, then user or record |

**ShopScale's choices.** Carts used a hierarchical key:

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

A price-change history with many writes, no natural levels and a few very busy merchants used a **synthetic key with a hash suffix**: `partitionKey = $"{merchantId}-{hash(itemId) % 20}"`. Writes spread over 20 values for each merchant.

To read one item, you calculate the suffix again from its id. To read a whole merchant, you query 20 known values in parallel.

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
- With hierarchical keys, a **first level with very few values** (such as `/country`) can still make hot spots when you query. Choose a first level that narrows the search well and a last level that spreads well.
- Adding `/id` as a third level is a common way to make sure no logical partition gets near 20 GB. The cost: transactions cover less data.
- Changing partition keys is now GA, but it still copies data to a new container. Plan it like a migration with a rollback.

**Red flags:**
- Random suffixes, where the only way to find items again is to query all of them.
- Choosing hierarchical keys for a container that's only ever read by `id`.
- Not knowing hierarchical keys must be set at creation.

**Interviewer follow-up:** *Why not just use `/userId` for carts and forget the tenant?*

**Answer:** It spreads well. But every tenant-level task (merchant reports, abandoned-cart jobs for one merchant, deleting a merchant's data) must then query every partition. Keeping tenants separate later (for example, throughput or data location for each tenant) is also harder. The hierarchy keeps tenant queries targeted, and `userId` gives the spread.

**Interviewer follow-up:** *What is the risk of a random suffix compared with a hash-based one?*

**Answer:** With a random suffix, you cannot calculate where an item is. So even reading one item means querying all suffixes. With a suffix made from a fixed property (a hash of the item id), a point read stays a point read. Use random suffixes only for data you only write or read in bulk.

---

### Q34. What does a cross-partition query cost, and how do you design them away?

> **The idea:** A query without the partition key must ask every partition. You pay for each one.

**Short answer:**

- A query without an equals filter on the partition key goes to **every physical partition** (or every one that might match).
- Each partition runs it on its own index and charges RUs. So the cost is about the **total over all partitions**, with a minimum for each partition even if it returns nothing.
- The delay is that of the **slowest** partition. The SDK combines `ORDER BY`, `TOP` and totals.
- The cost grows with the container, because more data and RU/s mean more physical partitions.
- To avoid it, make common queries **include the partition key**. Also build **a second container keyed for the other way of reading**, kept up to date by the change feed.

**Full answer:**

It is like asking one librarian for a book, compared with phoning every library in the country. Each call costs something even when the answer is "not here", and you wait for the slowest one to call back.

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

**ShopScale, month 7.** A nightly job copied orders into `ordersMirror`, partitioned by `/merchantId` for seller dashboards. But the busiest query was the **shopper's** "My orders" page, filtered by `userId`. It went to every partition, then fetched lines, shipments and payments from three more copy containers: about 600 RUs and 2.4 seconds for each view.

The fix was the `orders-view` container, filled by the change feed, with a synthetic key `/pk`: `u:<userId>` for a shopper's orders and `m:<merchantId>:<day>` for a merchant's day. The shopper query now reads one partition only:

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

This is the **index table** pattern from Design Patterns ([index table](#dp-sharding-index-static/h-pattern-index-table)). It is also the CQRS read-model idea from Services ([querying across services](#services-data/h-querying-across-services-three-patterns)).

**When cross-partition queries are fine:**

- rare admin or support queries;
- small containers with one or two physical partitions;
- background jobs running at **low priority**, reading page by page with continuation tokens (bookmarks).

**Settings to tune when you must query many partitions:**

| Knob | Effect |
|---|---|
| `MaxConcurrency` | Query partitions in parallel: less delay, same RUs |
| `MaxItemCount` and continuation tokens | Smaller pages, steadier RU use |
| Composite indexes for `ORDER BY` | Cheaper sorted results per partition |
| Select only the fields you need | Smaller responses, slightly fewer RUs |

**What great candidates add:**
- Cosmos DB documents **global secondary indexes** as a choice for other ways of reading. Check the current docs for their status before you design with them.
- Log the **RU charge and partition count** for each query (in the SDK diagnostics), so you see the spread growing over time.

**Red flags:**
- "Queries are cheap; we will just add RU/s."
- Not knowing that the cost of querying all partitions grows with the number of partitions.
- Building a second container with no plan to keep it up to date.

**Interviewer follow-up:** *Why did the "My orders" query become slower and more expensive, when each user's order count hardly changed?*

**Answer:** The number of **physical partitions** grew with total data and throughput. A query that goes to all of them pays something on each one. The work for each user stayed the same, but there were more places to look.

Single-partition queries do not have this problem. That is why the key must match the busy query.

**Interviewer follow-up:** *How do you keep `orders-view` consistent with the source?*

**Answer:** Treat it as a projection (a copy built for reading). A consumer of order events (or of the change feed) that is safe to repeat upserts by `id`. It checks a version or timestamp, so an old event never writes over a newer one.

It can be rebuilt from the source. Watch its lag. Users see their order within seconds.

The ledger and Azure SQL stay the source of truth.

---

### Q35. How does the indexing policy affect write cost in Cosmos DB, and how do you tune it?

> **The idea:** Every indexed property adds cost to every write. Index only what you query.

**Short answer:**

- By default, Cosmos DB indexes **every property** of every item, on every write.
- This makes any query possible. But every write pays RUs to update the index for every property, so large items cost much more to write.
- Tune the **indexing policy**. Either exclude everything (`/*`) and include only the paths you filter or sort on. Or the reverse: exclude only big paths you never query (descriptions, blobs, nested lists).
- Add **composite indexes** (on several properties together) for `ORDER BY` on several properties and for filter-plus-sort queries.
- Fewer indexed paths means cheaper writes. A missing path means an expensive or failing query. So tune from the list of real queries.

**Full answer:**

Think of a book whose index lists every word, even "the" and "and". It is complete, but every new page takes a long time to index. A good index lists only the words people look up.

**ShopScale, month 7.** The `catalog` container stored products with a free-form `attributes` object of up to 80 properties, a long marketing `description` and a `variants` list inside. With the default policy, Vivek measured a price change on a normal 6 KB product at about **28 RUs**.

With a policy that includes only chosen paths, it was about **13**: the default cost **more than double**. The nightly price job changes about two million products, and Cosmos DB spending was up 30% month on month. The tuned policy:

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

(This shows the shape only. Check the current docs for exact syntax and for vector, spatial and full-text index options.)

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

1. List the real queries, with their filters and sorts, from the application and the diagnostic logs (`CDBQueryRuntimeStatistics`, shape only).
2. Include only those paths, plus composite indexes for `ORDER BY` on several properties.
3. In a test container with items like production, measure the write RU charge (`RequestCharge` on a sample upsert) and each query's RU, before and after.
4. Apply the change. It is an **online index change** that uses spare throughput. Watch its progress. Queries on new paths may be incomplete or slower until it finishes (check the current docs for the behaviour).

**What great candidates add:**
- A query that filters on an **excluded** path scans the whole partition (or fails, depending on settings and query). This is the trap of removing too much.
- Point reads by `id` and partition key **never** need the index. So a pure key-value container can use `"indexingMode": "none"`.
- The same rule as SQL Server's covering index ([Q20](#db-interview-tier2/h-q20-an-index-fixes-a-read-and-slows-the-writes-how-do-you-balance-read-and-write-trade-offs)): reads get cheaper and writes get more expensive.

**Red flags:**
- "Cosmos DB has no schema, so there is nothing to tune."
- Excluding paths that queries still filter on.
- Not knowing composite indexes exist.

**Interviewer follow-up:** *After the policy change, a seller search by `colour` suddenly costs 40 times more RU. What happened?*

**Answer:** `colour` was not in the included paths. So the query can no longer use the index for that filter and must scan inside the partition. You can add `/attributes/colour/?` to the policy (and accept the write cost). Or you can move attribute search to a service made for it, such as a search index filled by the change feed. Decide for each query, from the list.

**Interviewer follow-up:** *Why might a query with `ORDER BY c.categoryId, c.price` fail without a composite index?*

**Answer:** Sorting by more than one property needs a matching **composite index** (with the same sort directions, or all exactly reversed). Without it, the query is rejected or cannot be served well. `ORDER BY` on one property uses the normal range index.

---

### Q36. How does the change feed work, and what are its two modes?

> **The idea:** The change feed is an ordered record of item changes. Its two modes differ in whether you see every step.

**Short answer:**

- The **change feed** is a saved, ordered record of changes to items in a container. You read it **for each partition key range**, in change order inside each logical partition.
- **Latest version mode** (the default) gives the **current version** of each new or changed item. Updates in between may be merged, and **deletes do not appear**. So you use soft deletes (a "deleted" mark) with TTL (time to live).
- **All versions and deletes mode** (GA for NoSQL since June 2026) gives **every change, including deletes** and in-between versions. It needs **continuous backup**, and you can read changes only inside the backup period.
- You read it with the **change feed processor**, the pull model, or an Azure Functions trigger. The processor shares partitions between instances and saves its position in a **lease container**.
- Delivery is **at least once**, so readers must be safe to run twice (idempotent).

**Full answer:**

Latest version mode is a notice board that shows the current version of each document, pinned again when it changes. If it changed three times since you last looked, you see only the last one.

If it was destroyed, the notice just disappears. All versions and deletes is the full mail room log, every delivery and every destruction, kept as long as the archive is kept.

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

**How ShopScale uses it:**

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

**Deletes.** In latest version mode, a deleted cart never appears. So the reminder service would send email about a cart the shopper had emptied. ShopScale does not delete carts directly.

It marks them `"deleted": true` with a short **TTL**. The change feed sees this soft delete, and TTL removes the item later. With **all versions and deletes** mode, the delete appears directly.

It needs continuous backup on the account and a recent SDK (.NET 3.60.0 or later for the pull model, according to the GA announcement).

| | Latest version (default) | All versions and deletes |
|---|---|---|
| Creates and updates | Latest version only | Every version |
| Deletes | Not shown | Shown |
| Start from | Beginning, a point in time, or now | Within the continuous backup window |
| Prerequisite | None | Continuous backup |
| Good for | Read copies, caches, search updates | Audit, exact copying, passing on deletes |

Using the change feed to send outbox messages is covered in [the messaging track](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay).

**What great candidates add:**
- Order is promised **inside one logical partition**, not across the container.
- The processor's **estimator** reports lag for each lease. Alert on it, like queue length.
- Reading the change feed **costs RUs** on the watched container. Plan throughput for it, and consider low priority for catch-up runs.

**Red flags:**
- "The change feed gives us deletes" in latest version mode.
- Readers that are not idempotent (they send the email twice on a retry).
- Not knowing about the lease container.

**Interviewer follow-up:** *A cart is updated five times in a second. How many events does the abandoned-cart service see?*

**Answer:** In latest version mode, between one and five, depending on when the processor reads. It may see only the latest version. That is fine here, because this service only cares about the latest `updatedAt`. If you need every change (an audit history), use all versions and deletes mode, with continuous backup.

**Interviewer follow-up:** *The processor fell 3 hours behind during a sale. What do you do?*

**Answer:** Check the estimator.

- If lag is on all leases, add more processor instances, up to the number of leases.
- If lag is on one lease, it is a hot partition, and more instances will not help.

Check if the handler is slow (calls to other services) or limited (429s when reading the feed or writing the target). Then batch the writes downstream, raise target throughput, or fix the hot key.

---

### Q37. A user doesn't see their own cart update. How do Session tokens work across stateless servers?

> **The idea:** A session token tells a copy how up to date it must be. Without it, a user may not see their own write.

**Short answer:**

- With **Session** consistency (the default), every write returns a **session token** (`x-ms-session-token`). It marks how far that partition has got.
- A read that sends the token is answered only by a replica (copy) that has caught up to it. This gives **read-your-own-writes**.
- The SDK keeps tokens **inside one client instance**.
- If the user's next request goes to **another API instance** (another pod or region), that client has no token. So the read may reach a replica that does not have the write yet.
- The fix: **send the token with the user**. Return it from the write, keep it in a cookie or header, and pass it on the next read with `SessionToken` in the request options.
- Moving to Strong consistency is rarely the right answer.

**Full answer:**

It is like a cloakroom ticket (for leaving your coat). The ticket proves which coat is yours and that it was hung up. If you lose the ticket and go to another desk, the person there cannot tell if your coat has arrived.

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

**ShopScale, month 7.** ShopScale had just added **Southeast Asia** as a read region, next to its write region, **Central India**. Without the token, this happened:

1. The second request went to pod B in Southeast Asia.
2. Pod B had no token for that partition and read from the local copy.
3. The change from Central India had not arrived yet.
4. The cart looked unchanged, so the shopper added the item again.

The team argued about switching the account to **Strong**. That would add cross-region delay to every cart write. And if ShopScale ever turned on multi-region writes, Strong would not be possible at all ([Tier 1 Q15](#db-interview-tier1/h-q15-name-cosmos-db-s-five-consistency-levels-and-what-each-one-promises)). ShopScale kept one write region and passed the token in a cookie, and between services in the `x-shopscale-cosmos-session` header:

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

**Cross-region.** The token may refer to a write that the local region has not received yet. Then the SDK gets a "session not available" response and tries again, also against another region if you set that up. The read works, only more slowly. Check the current docs for the SDK's cross-region retry options.

**What great candidates add:**
- A session token is really **for one partition key range**. So keep the token from the write that matters for the next read. A combined token string is fine for one user's data.
- **Use one `CosmosClient` per process** (a singleton). A new client on each request loses every session token, plus its connections and saved metadata.
- Other databases have the same pattern: read-your-writes with read replicas in Azure SQL or PostgreSQL. PostgreSQL 19's `WAIT FOR LSN` lets standbys wait for a known commit. The general theory is in [System Design: session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers).

**Red flags:**
- "Switch to Strong."
- Creating a `CosmosClient` per request.
- Not knowing where the session token lives.

**Interviewer follow-up:** *Why didn't this happen in development?*

**Answer:** Development had one API instance and one region. So the same client did the write and the read and already had the token. The bug appears only with several stateless instances behind a load balancer, or several regions. Production has exactly this.

**Interviewer follow-up:** *Could sticky sessions fix it instead?*

**Answer:** Partly. Sending a user to the same instance means the same client has the token. But stickiness breaks when instances are removed, on deployments and on regional failover, and it spreads load unevenly.

Passing the token is clear and survives all of these. If you use stickiness, use it only to make things faster, not as the promise.

---

"We got a 429, so we try again at once," says the candidate.

"How often?" asks Kiran.

"Five times."

"And why is the partition so busy?"

"Because we ask... ah. Five times."

### Q38. How should a client handle 429s, and what does retry-after tell it?

> **The idea:** A 429 means you have used this second's budget. The service tells you how long to wait.

**Short answer:**

- A **429** means the partition (or container) has used its RU/s for this second.
- The response has **`x-ms-retry-after-ms`**: how long to wait before you try again.
- The Cosmos DB SDKs **retry 429s automatically** and obey that header. They do this up to a set number of tries and total wait time. In .NET, the settings are `MaxRetryAttemptsOnRateLimitedRequests` and `MaxRetryWaitTimeOnRateLimitedRequests` (check the current docs for defaults). Your code sees the error only after these run out.
- Do not add an aggressive retry loop outside, because it multiplies the load.
- Instead, let the SDK retry. Set **timeouts** that match how long the user will wait. Mark background work **low priority** and use **bulk mode** for batches. Smooth the load with a queue. Fix the hot partition or capacity that causes the errors.
- A small, steady rate of 429s on a batch job can be healthy. 429s on checkout are not.

**Full answer:**

A busy bakery gives you a ticket that says "come back in 200 milliseconds". The polite customer waits 200 ms. The rude one joins the queue again at once and keeps shouting, which makes everyone slower, including himself.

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

**ShopScale, month 6.** Vivek's cart team had added a Polly (a .NET retry library) policy around every Cosmos DB call: five retries with no wait. Together with the SDK's own retries, one limited write could become dozens of requests in a second, all to the hot partition. The fix:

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

(Property names show the shape only; check the current SDK docs.) The outer Polly policy was removed for 429s. It was kept only for short network failures, with random back-off delays. General rules about retries are in [System Design Q31](#sd-interview-tier2/h-q31-how-should-retries-work-and-how-do-retries-cause-outages).

**A decision table for 429s:**

| Signal | Likely cause | Action |
|---|---|---|
| 429s on one partition key range | Hot partition | Fix the key ([Q32](#db-interview-tier2/h-q32-total-ru-usage-is-low-but-you-re-getting-429s-how-do-you-find-and-fix-a-hot-partition)) |
| 429s across all ranges at peak | Too little capacity | Raise autoscale max, or more RU/s |
| 429s only during batch jobs | Batch competing with traffic | Low priority, bulk mode, schedule, queue |
| 429s on queries, not writes | Expensive fan-out or unindexed query | Fix the query or the indexing policy |
| Short spikes on quiet partitions | Uneven traffic | Burst capacity may absorb it |

**Alerts.** Alert on the **rate** of 429s for each operation and container. Use Azure Monitor "Total Requests" split by status code, or the diagnostic logs. Also alert on **delay that users feel**, not on one 429. The [Observability and SRE track](#sre-story) covers alerts based on SLOs (service targets).

**What great candidates add:**
- On a slow request, the SDK's **diagnostics string** shows the retries and waits. Log it for requests slower than your limit.
- **Serverless** accounts limit requests differently and do not support priority-based execution or burst capacity.
- For bursts of writes that you control (imports), put a **queue in front of Cosmos DB**. It turns spikes into a steady rate that the container can take ([Services: queue-based load levelling](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail)).

**Red flags:**
- Retrying immediately in a loop.
- Treating any 429 as an outage.
- Raising RU/s without knowing which partition or operation is limited.

**Interviewer follow-up:** *Your checkout endpoint has 2 seconds. How do you set the SDK's retry settings?*

**Answer:** Limit the total 429 wait well inside those 2 seconds. For example, allow 1 second for the write, which leaves time for the rest. Set a matching request timeout. If the SDK gives up, return a clear error that the client can retry. Use an idempotency key, so a user's retry cannot add the item twice.

The long default waits suit background jobs, not a user waiting at a button.

**Interviewer follow-up:** *Is a 1% 429 rate a problem?*

**Answer:** It depends where. On a nightly bulk import at low priority, a small 429 rate means you use the throughput you pay for, and SDK retries absorb it. On checkout writes, users feel the delay, and it is a sign of a hot key or too little spare capacity.

Judge 429s by the workload's target (SLO), not by one limit for everything.

---

## Rapid-fire round

Say the short answer, and add the price in your head. For example, a GIN index finds things fast, and every insert pays for it.

| Question | One-line answer |
|---|---|
| Parameter sniffing in one line? | A plan built for the first value is reused for very different values. |
| PSP optimization needs? | Compatibility level 160 or higher. |
| OPPO targets? | `(@p IS NULL OR col = @p)` optional-parameter patterns; new in SQL Server 2025. |
| Force a plan? | `sys.sp_query_store_force_plan`. |
| Hint without code changes? | `sys.sp_query_store_set_hints`. |
| Azure default for automatic plan correction? | `FORCE_LAST_GOOD_PLAN = ON`. |
| `varchar` column, `nvarchar` parameter? | Column converted: `CONVERT_IMPLICIT`, scan. |
| Why does a covering index slow inserts? | Another sorted copy to update, random insert positions, page splits, more log. |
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
| Transaction mode breaks? | Session `SET`, session advisory locks, `LISTEN`, temp tables kept across transactions. |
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
- Related tracks: [System Design: consistency](#sd-consistency). [System Design: replication and sharding](#sd-replication-sharding). [Design Patterns: sharding and index table](#dp-sharding-index-static). [Messaging: the transactional outbox](#messaging-outbox). [Services: data](#services-data). [Services: scale](#services-scale). [Azure: BCDR](#az-bcdr). [Kubernetes: autoscaling](#k8s-autoscaling).

## Summary

- Bad plans often come from reused plans, conversions or wrong estimates.
- Row versions and locks have different costs.
- In PostgreSQL, watch the xmin horizon and transaction ID age.
- A hot partition can throttle you while average use looks low.
- Every index or indexed property adds to write cost.

## Next steps

- [Interview bank · Tier 3, billion-row scale, deadlock forensics and zero-downtime migrations](#db-interview-tier3)
- [Interview bank · Tier 1, indexing, plans, isolation and NoSQL basics](#db-interview-tier1)
- [Chapter 3 · Reading execution plans and killing performance killers](#db-execution-plans)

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
