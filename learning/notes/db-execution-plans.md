---
title: Chapter 3 · Reading execution plans and killing performance killers
track: Databases in Depth
date: 2026-12-02
summary: How to read an actual execution plan step by step, why nested loops, hash match and merge joins are best in different cases, how parameter sniffing took ShopScale's checkout to 100% CPU and which fixes help most (PSP optimization, OPPO, Query Store hints, OPTIMIZE FOR and RECOMPILE, plan guides last), how implicit conversions, non-SARGable predicates and old statistics hide in plain sight, how Query Store and automatic plan correction work, and how PostgreSQL's EXPLAIN compares.
---

A train platform, a grey Tuesday, 07:12. A phone buzzes twice, and then it does not stop. A search that took 9 milliseconds yesterday now slows down the whole shop, and nobody has touched it. After this chapter, you can open the plan of a slow query, find the step where it goes wrong, and choose the right fix.

## Learning objectives

After reading this page, you'll be able to:

- Read an actual execution plan from right to left
- Compare estimated rows with actual rows
- Choose between nested loops, hash match and merge joins
- Find and fix parameter sniffing
- Avoid hidden type conversions and non-SARGable conditions

## In short

An **execution plan** is the recipe the database chose to answer your query. The SQL you write says *what* you want. The plan says *how* the engine will get it.

It covers which index to open, the order of tables, how to join them, whether to sort, and how much memory to ask for. Two queries with the same text can run with very different plans. The difference can be 15 milliseconds or 30 seconds.

Most production speed problems are not unusual. They come from a short list of **performance killers**, and you can see every one in the plan if you know where to look:

1. **Parameter sniffing.** The engine builds (compiles) a plan using the parameter values of the *first* call, and reuses it for every later call. Suppose the first caller was unusual (a merchant with 40 million orders). Then every normal caller gets a plan built for a giant.
2. **Implicit conversions.** The parameter's data type does not match the column's type. So the engine must convert every row before it compares. An index seek (jump to the rows) silently becomes a scan (read everything).
3. **Non-SARGable predicates.** A function around a column (`YEAR(OrderDate) = 2026`, `ISNULL(Status, 0) = 1`) stops the engine from seeking in the index.
4. **Old or rough statistics.** The optimiser guesses row counts from a histogram (a summary of column values). If the histogram is out of date or not detailed enough, the guesses are wrong. Then every later choice (join type, memory grant, parallelism) is wrong too.
5. **The wrong join for the row counts.** Nested loops are very good for 50 rows and very bad for 5 million. Hash joins are the opposite.

The tools that find them:

- The **actual** execution plan, read from right to left. Compare **estimated and actual rows** on every step.
- **Query Store**, a recorder that keeps every query's plans and run statistics over time.
- **Automatic plan correction**. In Azure SQL Database it is on by default (`FORCE_LAST_GOOD_PLAN = ON`). It goes back to the old plan when a new one is worse.
- For PostgreSQL, `EXPLAIN (ANALYZE, BUFFERS)` and `pg_stat_statements`.

The fixes for parameter sniffing, ranked by most help with least risk:

| Rank | Fix | Where | Why it ranks here |
|---|---|---|---|
| 1 | **PSP optimization** | Compatibility level 160 or higher | The engine keeps several plans for one query and picks one by parameter value. No code change. |
| 2 | **OPPO** | SQL Server 2025 (and Azure SQL, check the current docs) | Automatically fixes the "optional parameter" `(@p IS NULL OR col = @p)` pattern. |
| 3 | **Query Store hints** | Azure SQL Database, Azure SQL Managed Instance, SQL Server 2022 and later | Add `RECOMPILE`, `OPTIMIZE FOR` or `MAXDOP` to one query without releasing new code. |
| 4 | **`OPTIMIZE FOR` / `RECOMPILE` in code** | Everywhere | Exact, but you pay with compile CPU, or get a plan that is only average for everyone. |
| 5 | **Plan guides** | Everywhere | Easy to break: they must match the query text exactly. Use only when nothing else works. |

But the best fix removes the need for two plans: an index that works well for both the small merchant and the giant one.

> 🔗 **Deep dive:** this chapter expects you to know how B+ tree indexes are built and why a key lookup costs a random read. See [Chapter 2 · Indexing mastery](#db-indexing), and [Chapter 1](#db-storage-internals) for storage. If B-trees are new to you, start with [B-trees: the library card catalogue](#sd-storage-engines/h-7-b-trees-the-library-card-catalogue) in the System Design track.

## Words you need

| Word | Simple meaning |
|---|---|
| Execution plan | The steps the database will take to answer a query |
| Operator | One step in a plan |
| Optimiser | The part of the database that chooses the plan |
| Compile | Build a new plan |
| Plan cache | Memory where the database keeps plans to reuse |
| Parameter sniffing | Building a plan from the first caller's values |
| Cardinality | The number of rows |
| Statistics | Summaries of column values, used to guess row counts |
| Seek / Scan | Jump to the rows needed / read everything |
| Key lookup | An extra read of the table for missing columns |
| Memory grant | Working memory given to a query before it starts |
| Spill | Data moved to disk because memory ran out |
| Query hint | An instruction that tells the optimiser how to plan |
| Query Store | A saved history of queries, plans and timings |
| Skew | Data spread very unevenly |

## The production database crisis

A search that was fine yesterday is slow today, and nothing was deployed.

### Month 2, Tuesday 07:12: the page

07:12 on a grey Tuesday. **Kiran** is on a train platform with coffee in her hand. Her phone buzzes twice and then does not stop.

She reads the first alert and walks back home, because that is quicker than taking the train to the office. On the way she types one line into the incident channel: "Nothing deployed overnight. So what changed?"

Here is what the alert said. ShopScale's checkout p95 latency (95 of 100 requests are faster) has gone from 180 ms to 30 seconds. The Azure SQL Database that holds `dbo.Orders` and `dbo.OrderLines` is at **100% CPU**.

It has been since 07:00, when the morning shoppers arrived. Nothing was released overnight. No settings changed.

The application servers are waiting for the database and doing nothing else.

She opens the **Query Performance Insight** page in the Azure portal. One query uses most of the CPU: the **checkout search**, owned by **Amit**'s team. Every checkout calls it once.

It finds the merchant's open orders for the shopper, so it can add a returning shopper's waiting items and check reserved stock. It runs about 4,000 times a minute.

Amit joins the call at 07:20. "That query hasn't changed in three weeks," he says. "It was 9 milliseconds yesterday."

He is right. The text has not changed. The **plan** has.

### What happened at 02:00

The investigation later puts the whole day on one line. Look first at 02:00, when no shopper was awake:

```mermaid
timeline
  title Month 2, Tuesday, the checkout search incident
  section Overnight
    02.00 : Merchant 40017 nightly reconciliation calls the checkout search
    02.00 : Statistics on dbo.Orders auto-update and invalidate the cached plan
    02.00 : The plan recompiles with merchantId 40017 and gets cached
  section Morning
    07.00 : Shopping traffic arrives and 4,000 searches a minute reuse the giant plan
    07.12 : CPU at 100 percent and Kiran is paged
    08.05 : Automatic plan correction forces the previous plan and CPU drops
  section Late morning
    11.00 : Merchant 40017 starts a flash promotion
    11.02 : Its checkouts take 30 seconds on the forced small-merchant plan
    11.30 : Rahul reads the actual plans side by side
    12.10 : A Query Store hint stabilises both populations
  section Afternoon
    15.00 : An EF Core mapping fix removes an implicit conversion
    15.20 : CPU settles at 38 percent
```

*Nothing was released. One unusual caller at 02:00 decided how the whole morning would run.*

By month 2, ShopScale has about 180 million rows in `dbo.Orders` and about 900 million in `dbo.OrderLines`. This is mostly because several large merchants brought years of old orders when they joined in month 1.

The rows are not spread evenly. **Merchant 40017**, a large electronics shop, owns about 41 million of those orders, close to a quarter of the table. The middle (median) merchant has about 2,000.

At 02:00 every night, merchant 40017's reconciliation job (matching records) calls the same checkout search API for each of its warehouses. On Tuesday, the first call came seconds after SQL Server decided that the statistics on `dbo.Orders` were too old and must be updated.

New statistics cancel (invalidate) the saved plans that use them, so the next call must build a new plan. That next call was merchant 40017's.

The optimiser did exactly the right thing for merchant 40017. It estimated about 600,000 matching open orders. It decided that 600,000 seeks into an index would be slower than reading the whole thing.

So it chose a **parallel scan** (many CPU threads) of `dbo.Orders`, a **hash join** to `dbo.OrderLines` and a **hash aggregate**, with a large memory grant. For merchant 40017, that is a good plan.

Then it saved the plan. At 07:00, a florist with 14 open orders asked the same question. It got the plan built for a giant. That plan is a parallel scan across hundreds of millions of rows to find 14. This happened four thousand times a minute.

In the review, Kiran asks what everybody is thinking. "So the plan was broken?"

"No," says Rahul. "It was a very good plan. It just belonged to somebody else."

> **Aha!** Parameter sniffing is not a bug. It is what makes saving plans useful: build once with real values, reuse many times. It becomes a problem only when the data is **skewed** (very uneven), so different values need different plans. ShopScale's data is very skewed, because online marketplaces always are.

### 08:05: the fix that wasn't

At 08:05 CPU suddenly falls to 35%. Kiran did nothing. **Automatic plan correction** (on by default in Azure SQL Database) saw that the new plan used far more CPU per run than the old one. So it **forced** the old plan. That is the small-merchant plan, with an index seek, key lookups and nested loops.

Everyone relaxes. **Vikram**, the CTO, writes "nice work, team" in the incident channel.

At 11:00 merchant 40017 starts a flash promotion (a short, big discount). Its shoppers go to checkout, and every checkout search for 40017 now runs the forced small-merchant plan. That means an index seek returning 600,000 rows, then 600,000 **key lookups** into the clustered index, then 2.4 million nested-loop seeks into `dbo.OrderLines`.

Each search takes about 30 seconds. The application stops waiting after 30 seconds (command timeout), carts fail, and merchant 40017's account manager phones Vikram.

Now two groups are affected, and each plan is perfect for only one of them.

### 11:30: Rahul reads the plans

**Rahul**, the senior DBA (database administrator), joins the call with two **actual** execution plans, taken from Query Store and a light tracing session. One is for the florist, one for merchant 40017, and both run the forced plan.

He does not look at the cost percentages first. He looks at the thin and thick arrows, and at two numbers on every step: **estimated rows** and **actual rows**.

```mermaid
pie title Database CPU by query at 07.30, illustrative
  "Checkout search on the giant-merchant plan" : 61
  "Payment callback lookup by OrderRef" : 22
  "My order history" : 7
  "Everything else" : 10
```

*The second slice is a separate problem that the first one was hiding.*

What he finds:

1. **The checkout search is parameter-sensitive** (the best plan depends on the value). For the florist: estimated 9 rows, actual 14. For merchant 40017 on the same plan: estimated 9, actual 612,000. Every step after that seek is sized for 9 rows.
2. **The payment callback query has a yellow warning triangle.** The plan shows `CONVERT_IMPLICIT(nvarchar(20), [o].[OrderRef], 0)` on the **column**, and an **index scan** of `IX_Orders_OrderRef` instead of a seek. It reads all 180 million index rows to find one order. It had done this since Amit's team moved the callback code from hand-written SQL to EF Core a week earlier. At normal load it was a slow 400 ms query that nobody had noticed. At busy times it used 22% of the server.
3. **The statistics are rough.** The histogram on `IX_Orders_MerchantId_Status_CreatedAt` was built from a small sample. Every order created since the last update is beyond its last step. For merchant 40017's flash sale, the optimiser estimated about 9,000 recent rows when there were over 600,000. So even the giant plan asked for too little memory, and its hash join **spilled to tempdb** (used disk).

### Why it isn't Amit's fault

**You** run the incident review. You start it the way a good review starts: "Amit's query was correct. The default settings of the ORM and the database allowed every part of this."

- **EF Core turns a .NET `string` into `nvarchar` by default.** An old script had created the `OrderRef` column as `varchar(20)`, before the team used EF Core migrations. Nobody told the model, so the model sent the parameter as `nvarchar`. That is how a type mismatch gets into code written by careful people.
- **The database was still at compatibility level 150**, because it was imported from an older SQL Server and nobody raised the level. **PSP optimization**, which keeps separate plans for skewed values, needs level 160 or higher. So it was off, only because nobody turned it on.
- **Automatic plan correction did its job.** It saw a worse plan and went back. But it picks one plan per query, and this query needed two.
- **Nobody was responsible for the statistics.** Automatic update was on, with default sampling, and that was the whole plan.

The goals for the rest of month 2:

> **What Vikram wants written down:** checkout must take under 300 ms at p95 for every merchant, from the florist to merchant 40017. No plan change can break it. He also wants a way to see the next performance killer before it wakes Kiran at 07:12.

```mermaid
flowchart LR
  Sym["Symptom<br/>CPU 100 percent"] --> QS["Query Store<br/>top CPU queries"]
  QS --> Plans{"More than one plan<br/>for the same query?"}
  Plans -->|"yes"| Sniff["Parameter sensitivity<br/>compare actual plans"]
  Plans -->|"no"| Warn{"Plan warnings?"}
  Warn -->|"convert or spill"| Fix1["Fix types<br/>and statistics"]
  Warn -->|"none"| Est{"Estimated vs actual<br/>off by 10x or more?"}
  Est -->|"yes"| Stats["Statistics and<br/>SARGability"]
  Est -->|"no"| Idx["Index design<br/>Chapter 2"]
  Sniff --> Rank["Ranked fixes<br/>PSP, OPPO, hints"]
```

*The sorting path that Rahul followed, and that this chapter teaches.*

## Storage engine and core mechanics

First, follow one query from its text to its plan. Then the performance killers come one by one.

> [!TIP]
> Start with the step where estimated and actual rows differ the most. It is usually the main cause.

### From SQL text to a cached plan

**In plain English:** the database does not run your SQL directly. First it works out a step-by-step method to answer it (the plan). Then it keeps the plan, so it does not have to work it out again next time.

**The everyday analogy:** a query optimiser is a **satnav** (GPS map). You give it a destination (the result you want). It knows the roads (tables, indexes, statistics) and guesses the traffic on each road (row counts). It picks the route with the lowest estimated cost and saves it, so the next driver going there does not wait. The satnav is only as good as its traffic data. It does not change route when a road it thought was empty is full. But a satnav plans a new route from each driver's own street. A saved plan is given to every later driver, wherever they start.

In SQL Server and Azure SQL, a query goes through these steps:

```mermaid
flowchart LR
  Txt["Query text<br/>and parameters"] --> Parse["Parse<br/>syntax tree"]
  Parse --> Bind["Bind<br/>resolve names and types"]
  Bind --> Cache{"Plan already<br/>in the plan cache?"}
  Cache -->|"yes"| Exec["Execute<br/>reuse the plan"]
  Cache -->|"no"| Opt["Optimise<br/>cost-based search"]
  Stats["Statistics<br/>histograms and density"] --> Opt
  Opt --> Store["Store plan<br/>in the plan cache"]
  Store --> Exec
  Exec --> QStore["Query Store<br/>plan and runtime stats"]
  Exec --> Rows["Rows to the client"]
```

*The optimiser runs only when no saved plan exists (a cache miss). Everything about parameter sniffing comes from that one decision box.*

A few facts matter for everything that follows:

- **Cost-based.** The optimiser gives each possible plan a **cost**, built from estimated CPU and IO. That cost is a model, not a measurement.
- **Estimates decide everything.** The estimated rows coming out of each step (its **cardinality**) decide the join type, join order, parallelism and the **memory grant**. One wrong estimate damages every decision above it. For example, a guess of 9 rows chooses nested loops and asks for almost no memory. Then 612,000 rows arrive.
- **Plans are saved by query text and settings.** A query with parameters gets one plan, reused for every value. That is why 4,000 runs a minute are cheap.
- **Saved plans are thrown away** in these cases. The table design changes, or statistics they used are updated. Memory runs short, or a failover or restart happens. Or someone runs `DBCC FREEPROCCACHE` or `sp_recompile`. Each time, a different parameter value gets a new chance to be sniffed.

> **Aha!** ShopScale's incident started with a *good* event: statistics were updated. New statistics cancelled the plan, and the new build happened to see merchant 40017's value first. Updating statistics does not only change estimates. It also changes which caller gets to choose the plan.

#### One query's life, Monday to Tuesday

The checkout search, seen from the plan cache. Times before 02:00 are illustrative:

| When | What happens | Cache | Whose values built the plan |
|---|---|---|---|
| Monday 15:00 | Built after a normal statistics update | Miss, compile | A typical merchant's |
| Monday 15:00 to Tuesday 02:00 | Millions of runs reuse it | Hit | Nobody new |
| Monday night | Inserts push `dbo.Orders` past the point where statistics are too old | No change yet | The statistic is only *marked* old |
| Tuesday 02:00 | Merchant 40017's job needs the statistic, which updates and cancels the plan | Miss, compile | Merchant 40017's |
| Tuesday 07:00 | 4,000 calls a minute arrive | Hit | They all get 40017's plan |

Nothing in that table is a fault. In every row, the engine does what it was designed to do.

> **Boundary check:** the plan cache is in memory on one replica (copy). It is lost on a restart, a failover or an Azure SQL scale operation. Readable secondaries keep their own. Plans are saved by text **and** `SET` options. So the same statement from two clients with different `SET` options has two plans.

**Edge cases and exceptions:**

- **"Fast in SSMS, slow in the app."** SSMS (SQL Server Management Studio) turns `ARITHABORT` on by default and most drivers do not. So your test builds a new plan with your own value and looks fine. Read the app's plan from Query Store instead of running the query again.
- **Fixed values instead of parameters.** Each different value gets its own plan, and thousands of plans used once fill the cache. Use parameters in the app. The ad hoc workload settings only reduce the memory cost.
- **After a scale-up, the cache starts empty.** After Vikram's tier change, the first caller of every query decides the plan. Query Store remembers the old plans; the plan cache does not.

### Estimated plans, actual plans and live plans

**In plain English:** an estimated plan is what the engine *plans* to do. An actual plan is the same plan with a record of what really happened. A live plan is that record while it is still being written.

**The everyday analogy:** a builder's price estimate and the final bill. The estimate lists the jobs with guessed hours. The bill lists the same jobs with the real hours and any extra costs. But the totals on a bill are real. The cost percentages in an actual plan are still guesses.

There are three kinds of plan:

| Plan | What it contains | How you get it | Use it for |
|---|---|---|---|
| **Estimated** | The chosen steps with **estimated** rows and costs. Nothing has run. | "Display estimated execution plan", `SET SHOWPLAN_XML ON`, or the saved plan from `sys.dm_exec_query_plan` | Checking a plan safely before you run something expensive |
| **Actual** | The same plan plus **actual** rows, run counts, elapsed and CPU time per step, memory used, spills and warnings | "Include actual execution plan", `SET STATISTICS XML ON`, Extended Events, or the last actual plan (below) | Finding the problem. This is the one you read. |
| **Live** | Actual counts updating while the query runs | Live Query Statistics, `sys.dm_exec_query_profiles` | A query that never finishes |

The saved plan in `sys.dm_exec_query_plan` is an **estimated** plan, even though it is the one that ran. It shows what the optimiser *expected*, not what happened. Sometimes you cannot run a production query again but need its actual row counts.

Then use the **last actual plan**: turn on the `LAST_QUERY_PLAN_STATS` database-scoped configuration and query `sys.dm_exec_query_plan_stats`. It uses lightweight query profiling, which is on by default in modern versions. Measure the extra load before you leave it on everywhere, and check the current docs for your version.

> **Watch out!** The **cost percentages** in a plan ("Clustered Index Scan, 87%") are **estimated** costs, even in an actual plan. If the estimates are wrong, the percentages point to the wrong step. Rahul's first rule: ignore the percentages until the row counts make sense.

At 11:30 that rule mattered. The saved (estimated) plan for merchant 40017 said 9 rows on the seek and gave the key lookup a tiny share of cost. The actual plan showed 612,000 rows and 612,000 lookups. Only the actual plan told the truth, and only because Rahul compared rows before percentages.

> **Boundary check:** an actual plan means *running* the query, with all its effects. The actual plan of an `UPDATE` updates the rows. For a write you cannot repeat, use the last actual plan, or run it on a copy inside a transaction that you roll back.

**Edge cases and exceptions:**

- **The query never finishes.** There is no actual plan until it does. Use the live plan, or `sys.dm_exec_query_profiles`, and look for the step whose row count keeps rising.
- **The last actual plan belongs to the last caller.** If the florist ran last, you see 14 rows and think all is well. Capture a run by the problem group on purpose.
- **Full profiling uses CPU.** Collecting actual plans for every session on a busy server has a real cost. Capture only the queries you need, then turn it off.

### How to read an actual plan

**In plain English:** a plan is a tree of small steps. Rows start at the leaves, which read tables and indexes. They flow towards the root, which hands them to you. To read a plan, follow the rows and check at each step whether the engine guessed their number well.

**The everyday analogy:** a restaurant kitchen, drawn backwards from the serving counter. On the right are the store cupboards (index reads). In the middle are the stations that combine food (joins, totals). On the left is the counter where plates leave (`SELECT`). The arrow thickness shows how full the trolleys are. But under nested loops, the inner station runs again for every single plate, like a chef walking to the cupboard once per order.

Read a graphical plan **right to left, top to bottom**. Data starts at the steps on the far right (the ones that read tables and indexes). It flows left through joins, totals and sorts to the `SELECT` on the far left.

The **arrows** carry rows, and their thickness shows how many: a thick arrow means many rows.

This is the checkout search plan that the florist should get, read in the direction the data flows:

```mermaid
flowchart RL
  Seek["Index Seek<br/>IX_Orders_MerchantId_Status_CreatedAt<br/>est 9, actual 14"] --> NL1["Nested Loops<br/>inner join"]
  Look["Key Lookup<br/>PK_Orders clustered<br/>14 executions"] --> NL1
  NL1 --> NL2["Nested Loops<br/>inner join"]
  Seek2["Index Seek<br/>IX_OrderLines_OrderId<br/>14 executions"] --> NL2
  NL2 --> Agg["Stream Aggregate<br/>group by OrderId"]
  Agg --> Sel["SELECT<br/>14 rows"]
```

*The data flows from right to left. Each seek on the right runs once for each row that reaches its join.*

Now ask four questions about each step:

1. **Estimated or actual rows: do they match?** Point at the step. Or look at the "Actual Number of Rows for All Executions" and "Estimated Number of Rows Per Execution" properties. A difference of 10 times or more is a clue. A difference of 100 times or more is usually the main cause. Watch the words **per execution**. A seek on the inner side of nested loops estimates rows *per run*. So compare it with actual rows divided by **Number of Executions**.
2. **How many times did it run?** "Number of Executions" on the inner side of a nested loop equals the number of rows from the outer side. A key lookup that ran 612,000 times means 612,000 random page reads.
3. **Seek or scan, and with what condition?** Look at the **Seek Predicates**: the part of the filter the index can jump to. Then look at the **Predicate**: a leftover filter checked on every returned row. A seek with a weak seek predicate and a strong leftover predicate is really a scan.
4. **Any warnings?** Look for a yellow triangle or red exclamation mark on a step, or on the `SELECT` step. It means one of these. It can be an implicit conversion that affects row estimates or seeks, or a spill to tempdb. It can be a missing join condition, too much or too little memory grant, or no statistics.

#### Worked example: the four questions on the forced plan

Rahul's reading at 11:30 of the same forced plan for two callers:

| Question | Florist | Merchant 40017 |
|---|---|---|
| Estimated vs actual rows on the seek | 9 vs 14: fine | 9 vs 612,000: 68,000 times different |
| Number of key lookups | 14 | 612,000 random reads into `PK_Orders` |
| Seek or scan, which predicate? | Seek on `MerchantId` and `Status` | The same seek, returning a quarter of the table's open orders |
| Warnings | None | None |

The last row is the lesson. A plan can be a disaster with no warning triangle at all. The danger showed only in the row counts.

> **Boundary check:** a plan shows what the engine did, not why it waited. A query blocked by a lock for 20 seconds shows a normal plan with small row counts. The clue is elapsed time far above CPU time. The waits in Query Store, or `WaitStats` in the actual plan, give the answer.

**Edge cases and exceptions:**

- **Parallel plans add up the threads.** Actual rows are totals over all threads. Open the per-thread details, because one thread doing all the work is a skew (uneven) problem, not real parallel work.
- **Fixed guesses.** For a long time, multi-statement table-valued functions and table variables were estimated as a small fixed number of rows. Newer compatibility levels add interleaved execution and deferred compilation. Check the current docs, and do not trust an estimate of exactly 1 or 100.
- **Elapsed time per step.** Row-mode steps report time including their child steps. Batch-mode steps report only their own. Do not subtract without checking.

> **Mini-challenge:** look at a seek on the inner side. It shows *Estimated Number of Rows Per Execution* 1, *Number of Executions* 50,000 and *Actual Number of Rows for All Executions* 50,000. Is the estimate wrong?
>
> <details><summary>Answer</summary>
>
> No. One row per run times 50,000 runs is 50,000. The seek was estimated perfectly. Look one step to the right instead: did the optimiser expect 50,000 rows on the outer side? If it expected 9, the join choice was wrong, even though this seek was right.
>
> </details>

#### Seek vs scan

This pair is the most misunderstood in SQL Server.

- An **index seek** walks the B+ tree from the root to the first matching leaf page. Then it reads forward along the leaf pages until the range ends. It is like the index at the back of a book: go straight to "Parameter sniffing, page 212".
- An **index scan** reads the leaf level from one end to the other (maybe with a leftover filter). It is like reading the whole book.

Neither one is good or bad by itself. What matters is **rows read compared with rows returned**. For example, reading a whole list of 20 currencies to find 3 is fine. Compare **Actual Rows Read** with **Actual Number of Rows** in the actual plan. If a step read 180 million rows to return 1, you have found a performance killer.

> **Interview tip:** if someone asks "is a scan always bad?", answer with the ratio. "It depends on rows read compared with rows returned, and on the size of the table. A scan of a small table is fine. A seek that returns most of the table is worse than a scan. I look at Actual Rows Read." This answer shows that you have really read plans, not just blog titles.

#### The operators to watch

| Operator | What it does | When it is a warning sign |
|---|---|---|
| **Index Seek / Clustered Index Seek** | Walks the B+ tree to a range | A leftover filter removes most rows; it runs very many times under nested loops |
| **Index Scan / Clustered Index Scan / Table Scan** | Reads the whole leaf level or heap | Large table, few rows returned; often caused by an implicit conversion or a non-SARGable condition |
| **Key Lookup / RID Lookup** | Gets missing columns from the clustered index or heap, one row at a time | Runs thousands of times. Fix with a covering index ([Chapter 2](#db-indexing)) |
| **Nested Loops** | For each outer row, searches the inner input | Outer input much bigger than estimated |
| **Hash Match** (join or aggregate) | Builds a hash table (lookup table) in memory from one input, then checks the other against it | Spill warning; huge memory grant; used for tiny inputs because of a bad estimate |
| **Merge Join** | Walks through two inputs that are sorted on the join key | An extra **Sort** was added just for it; many-to-many merge with a work table |
| **Sort** | Puts rows in order; needs a memory grant | Spill warning; sorting millions of rows to return the top 50 |
| **Spool** (Table, Index, Row Count) | Saves middle results in tempdb to read them again | **Eager index spool**: the optimiser builds a temporary index because a real one is missing |
| **Parallelism** (Gather, Repartition, Distribute Streams) | Moves rows between threads | Parallel plan for a query that returns 14 rows; uneven threads in the actual plan |
| **Compute Scalar** with `CONVERT_IMPLICIT` | Changes a value's data type | The change is applied to a **column** in a condition |
| **Adaptive Join** | Chooses hash or nested loops while running, based on a row limit | Usually good; check which way really ran |
| **Filter** | Applies a condition after other steps | A late filter that removes most rows which were expensive to produce |

#### Memory grants and spills

Hash joins, hash totals and sorts need working memory. The engine reserves a **memory grant** before the query starts, sized from the **estimated** rows and row width. It cannot make the grant bigger while running.

If the estimate was too low, the step runs out of memory and **spills** the extra data to tempdb, which is many times slower than memory. If the estimate was too high, the query holds memory it never uses. For example, on Tuesday morning the florist's search held a giant's memory grant, for 14 rows.

Other queries then wait for their grants (the `RESOURCE_SEMAPHORE` wait type).

**Memory grant feedback** changes the grant on later runs, based on what the query really used. It started with batch mode and was later added to row mode. Newer compatibility levels add percentile-based and saved feedback, so it does not jump up and down or forget after a failover.

Check the current docs for which compatibility level turns on which part. Feedback helps a repeated query settle. It cannot help a query whose values jump between 14 rows and 612,000 rows, because each run teaches it the opposite lesson.

> **Try this yourself:** in a test database, run a query with a hash join twice. The first time, use an old statistic on purpose (load rows without updating statistics, and use `OPTION (RECOMPILE)` to force a new estimate). In the actual plan, find the **spill** warning on the Hash Match. Also find the **Granted Memory** and **Used Memory** values in the **MemoryGrantInfo** property of the `SELECT` step.

### Joins: nested loops, hash match and merge

**In plain English:** a join matches rows from two inputs. The engine has three ways to do it. The right one depends mostly on how many rows arrive and whether they are already sorted.

Three join methods answer the same question ("match these rows to those rows"), and each is best in a different case. **The everyday analogy:** think of three ways to find which of your 30 guests are on a list of 10,000 names with allergies:

- **Nested loops:** for each guest, look them up in the list's alphabetical index. Thirty quick searches. Very good for 30 guests, terrible for 3 million.
- **Hash match:** copy the guest list onto cards in boxes labelled by first letter (the **build** input). Then read the 10,000-name list once and check each name against its box (the **probe** input). It needs time to set up and table space, but the cost grows evenly with size.
- **Merge:** if both lists are already in alphabetical order, go down both at the same time with one finger on each. This is the cheapest, if someone already sorted them.

But you would count the guests before choosing a method. The optimiser chooses from a *guess* of the count, and never stops to check it.

```mermaid
flowchart TD
  Start{"How many rows<br/>on the outer side?"} -->|"few, up to thousands"| Inner{"Is the inner side<br/>indexed on the join key?"}
  Inner -->|"yes"| NL["Nested Loops<br/>seek per outer row"]
  Inner -->|"no"| HashS["Hash Match<br/>or add the index"]
  Start -->|"many"| Sorted{"Are both inputs already<br/>sorted on the join key?"}
  Sorted -->|"yes"| MJ["Merge Join<br/>stream both inputs"]
  Sorted -->|"no"| Mem{"Is there memory for<br/>the smaller input?"}
  Mem -->|"yes"| HM["Hash Match<br/>build small, probe large"]
  Mem -->|"no"| Spill["Hash Match with spill<br/>fix the estimate"]
  Start -->|"unknown at compile"| AJ["Adaptive Join<br/>decides at runtime"]
```

*A simple form of the optimiser's choice. It uses estimated rows, so a wrong estimate takes the wrong path.*

| | Nested loops | Hash match | Merge join |
|---|---|---|---|
| **Best when** | Small outer input, indexed inner input | Large, unsorted inputs; no useful index | Both inputs large and already sorted on the join key |
| **Cost grows with** | Outer rows × cost of one inner seek | Size of both inputs, read once each | Size of both inputs, read once each |
| **Memory** | Almost none | Grant for the build side; spills if too small | Little, unless a Sort is added or it is many-to-many |
| **Blocking?** | No; returns the first rows quickly | The build step waits until it has finished | No, rows flow |
| **Join types** | Any, including "greater or less than" joins | Equality joins only | Equality joins (at least one equality key) |
| **Typical failure** | Outer side estimated 9, actually 612,000 | Tiny inputs but big grant; spill because the estimate was too low | An expensive Sort added just for it |

The **Adaptive Join** step (batch mode only) decides while running. If the row count stays under a limit, it switches from hash to nested loops. For example, the florist's 14 rows go through nested loops, and merchant 40017's 612,000 stay with the hash join. So it partly fixes parameter sniffing on joins. Batch mode on normal row tables has rules about when it applies, so check the current docs.

#### Worked example: the crossover in page reads

The crossover is the point where one method becomes cheaper than the other. Illustrative figures, assuming about 4 page reads per seek and lookup, and that one merchant's open orders are stored next to each other:

| Merchant | Open orders | Nested loops (seek, lookup, inner seek) | Hash join (scan the ranges once) |
|---|---|---|---|
| Florist | 14 | About 170 reads, a millisecond or two | Tens of thousands of reads, plus a memory grant |
| Mid-sized shop | 30,000 | About 360,000 reads, mostly random | Similar order of magnitude, mostly sequential |
| Merchant 40017 | 612,000 | About 7 million random reads | Far fewer, sequential, parallel-friendly |

The cost of nested loops grows with the outer rows. The cost of a hash join grows with the size of the inputs. Somewhere in the middle the two cross, and the place depends on hardware, cache and indexes.

> **Boundary check:** do not fix a wrong join with a join hint. A hint in the `FROM` clause (`INNER LOOP JOIN`) also fixes the join order for the whole query. So it can repair one join and break three others. Fix the estimate that chose it.

**Edge cases and exceptions:**

- **Range joins** (`o.CreatedAt BETWEEN p.StartsAt AND p.EndsAt`) cannot use hash or merge. A big range join can only use nested loops, so index the inner side well.
- **The wrong build side.** A hash join builds its table from the input it *thinks* is smaller. If the estimate is backwards, it builds from the big input and spills.
- **Read-ahead helps nested loops.** Plans can read pages early for the inner side (look for the prefetch properties on the join). It helps when pages are not in memory, but 612,000 lookups are still 612,000 lookups.

> **Mini-challenge:** the florist's plan is seek, key lookup and nested loops into `OrderLines`. Merchant 40017's plan is a parallel scan with a hash join. For a merchant with 30,000 open orders, which plan is better, and why can one saved plan not know?
>
> <details><summary>Answer</summary>
>
> Probably neither is ideal. 30,000 key lookups plus 120,000 inner seeks is a lot of random IO. But a parallel scan of 180 million rows to find 30,000 is also wasteful. The best plan depends on where the crossover is for this hardware and these indexes. That choice *depends on the value*. A single saved plan was built for one value, so it can only be best near that value. That is exactly the gap PSP optimization fills, by keeping a few plans for different row count ranges. It is also why a covering index that makes the seek cheap for everyone is often the best fix.
>
> </details>

### Parameter sniffing, step by step

**In plain English:** the engine plans a query once, using the values in the call that started the build, and reuses that plan for everyone after. "Sniffing" is that first look at the values.

**The everyday analogy:** a wedding food company that plans every booking's menu from the first reply that arrives. If it says "party of 400", every later booking for a table of two also gets food for 400, delivered by lorry. But a real cook would notice the mismatch. The engine never checks whether later callers are like the first, unless PSP is on.

Here is how it worked, in the order it happened at ShopScale:

```mermaid
sequenceDiagram
  participant Job as Reconciliation job
  participant App as Checkout API
  participant Eng as SQL engine
  participant PC as Plan cache
  Job->>Eng: search with merchantId 40017
  Eng->>PC: lookup by query hash
  PC-->>Eng: miss, plan invalidated by statistics update
  Eng->>Eng: compile using 40017, estimate 600,000 rows
  Eng->>PC: store parallel scan and hash join plan
  Eng-->>Job: result in 4 seconds, fine for a batch job
  App->>Eng: search with merchantId 88213, a florist
  Eng->>PC: lookup by query hash
  PC-->>Eng: hit, giant-merchant plan
  Eng-->>App: 14 rows after a parallel scan, 2.5 seconds
  Note over App,Eng: repeated 4,000 times a minute, CPU 100 percent
```

*Sniffing means "build the plan using the values you can see". The problem is reusing it, not building it.*

Three facts make sniffing worse than it looks:

1. **Local variables are not sniffed.** The optimiser cannot see their values, so it plans for an "average merchant" using the density vector (the average). Copying parameters into local variables "fixes" sniffing by giving everyone a weak plan, and nobody notices this in code review.
2. **The plan changes at random times.** Every time a plan is thrown away (statistics update, failover, low memory, scaling), a random caller gets to decide the next one.
3. **Restarting fixes it, which teaches the wrong lesson.** A cache clear or failover builds a new plan. If the next caller is typical, the problem disappears until the next unlucky rebuild.

> **Boundary check:** sniffing happens with the parameters of parameterised statements, `sp_executesql` and stored procedures. It does not see local variables, except with `OPTION (RECOMPILE)`, which lets the optimiser use their current values. And sniffing only hurts when the data is skewed. On an evenly spread column, every caller should get the same plan anyway.

**Edge cases and exceptions:**

- **Branches in a procedure.** A stored procedure is built as a whole on its first call. This includes branches that call did not use, all with the sniffed values. A branch written for "no merchant given" gets planned with whatever merchant arrived first. Put such branches into separate procedures.
- **Primary and secondary disagree.** A readable secondary has its own plan cache. So the same query can be sniffed for the florist on one replica and for 40017 on the other. "Fast on the replica, slow on the primary" is often this.
- **ORMs sniff too.** EF Core sends captured variables as parameters, so its queries are sniffed like any others. Putting a value into the SQL text as a constant (EF Core 8 added `EF.Constant`) removes sniffing but gives one plan per value.

#### Worked example: the tally of one bad plan

From 07:00 to 08:05, the giant plan ran about 4,000 times a minute for 65 minutes: about 260,000 runs. At about 2.5 seconds each (the florist's time in the diagram above), that is about 180 hours of database time, to return only a few rows per call. The build at 02:00 that caused it took milliseconds.

#### How to prove it's sniffing

Rahul's checklist:

- **Query Store shows more than one plan** for the query, with very different average CPU or time per plan.
- **The values the saved plan was built with** differ from typical values. In the plan XML, the `ParameterList` element shows `ParameterCompiledValue` (the value it was built for) and, in an actual plan, `ParameterRuntimeValue`. On Tuesday the built value was `(40017)`.
- **Estimated vs actual rows** are close for one value and very wrong for another, *on the same plan*.
- **The column is skewed.** The statistics histogram shows a few values with huge `EQ_ROWS` (row counts) and most with tiny ones.

### Parameter sniffing fixes, ranked

**In plain English:** every fix tries to stop one caller's values from deciding the plan for everyone else. The best fixes let the engine keep more than one plan. The worst ones fix one plan by hand and hope.

**The everyday analogy:** back to the food company.
- PSP hires someone who reads each booking's party size and picks one of three set menus.
- OPPO adds a rule for "party size not given".
- A Query Store hint is a note pinned on the kitchen wall.
- A hint in code rewrites the booking form.
- A plan guide is a sticky note that falls off as soon as the form's font changes.

Extra set menus cost almost nothing, but every extra plan costs build time and cache memory.

The ranking below puts first the fixes that help most with the least risk and work. It assumes you already checked that a better index cannot make one plan good for everyone.

```mermaid
quadrantChart
  title Parameter sniffing fixes, benefit vs risk and effort
  x-axis Low risk and effort --> High risk and effort
  y-axis Narrow benefit --> Broad benefit
  quadrant-1 Powerful but costly
  quadrant-2 Do these first
  quadrant-3 Quick and local
  quadrant-4 Last resort
  PSP optimization: [0.15, 0.85]
  OPPO: [0.2, 0.7]
  Query Store hints: [0.3, 0.55]
  OPTIMIZE FOR value: [0.5, 0.4]
  RECOMPILE in code: [0.45, 0.5]
  OPTIMIZE FOR UNKNOWN: [0.4, 0.25]
  Plan guides: [0.85, 0.3]
  Covering index: [0.35, 0.9]
```

*The covering index is not a sniffing feature. But when it makes the seek cheap for every merchant, sniffing stops mattering.*

#### 1. PSP optimization (compatibility level 160 or higher)

**Parameter Sensitive Plan optimization** lets the engine keep **several active plans for one query with parameters**. When building, the optimiser looks at the statistics histogram for equality conditions on parameters. If it finds strong skew, it creates a **dispatcher plan** (a router) that holds the range limits, and **query variants** built for different row count ranges.

At run time the dispatcher compares the parameter value with the limits and runs the matching variant.

```mermaid
flowchart LR
  Call["Execution with<br/>merchantId value"] --> Disp{"Dispatcher plan<br/>which cardinality range?"}
  Disp -->|"low"| V1["Variant 1<br/>seek and nested loops"]
  Disp -->|"medium"| V2["Variant 2<br/>seek and hash join"]
  Disp -->|"high"| V3["Variant 3<br/>parallel scan and hash"]
  Hist["Histogram<br/>on MerchantId"] --> Disp
  V1 --> Res["Results"]
  V2 --> Res
  V3 --> Res
```

*One query, several saved plans. The florist and merchant 40017 no longer share a plan.*

What you need to know:

- It needs **database compatibility level 160 or higher**, and it is on by default at that level (the `PARAMETER_SENSITIVE_PLAN_OPTIMIZATION` database-scoped configuration). Raising the compatibility level also changes other optimiser behaviour, so test with Query Store recording before and after.
- It looks at **equality conditions** on parameters, and only when the histogram shows enough skew. It does not work for range conditions such as `CreatedAt >= @since`. The number of conditions it checks and the number of variants have documented limits, so check the current docs.
- You can see the variants in Query Store (`sys.query_store_query_variant` links variants to their parent query). So your monitoring must group by parent query. If not, the "one query" seems to disappear and several new ones appear.
- Each variant can still be sniffed *inside* its range. PSP reduces sniffing; it does not remove it.

At ShopScale, they raised the compatibility level to 160. This gave the checkout search two variants. One was for merchant 40017 and the few dozen other large merchants. The other was for everyone else.

#### 2. OPPO (SQL Server 2025)

**Optional parameter plan optimization** handles a different sniffing pattern: the "do-everything" search, where one query handles many optional filters.

```sql
-- The pattern OPPO targets
WHERE (@Status   IS NULL OR o.Status   = @Status)
  AND (@OrderRef IS NULL OR o.OrderRef = @OrderRef)
```

One plan cannot be good both when `@OrderRef` is given (seek one row) and when it is `NULL` (ignore the filter). The old fixes are `OPTION (RECOMPILE)` or dynamic SQL. OPPO uses the same several-plans system as PSP to build different plans, depending on whether the optional parameter is null.

ShopScale's merchant admin system uses exactly this pattern in `dbo.usp_OrderSearch`. OPPO is listed among the SQL Server 2025 database engine features. Check the current docs for the compatibility level it needs and whether Azure SQL Database has it, before you depend on it.

> **Watch out!** PSP and OPPO only help queries that reach the optimiser with parameters. Code that builds SQL strings with fixed values gets a separate plan per value (the plan cache fills up) and is a SQL injection (attack) risk. The fix is to use parameters, explained in [Injection: when data becomes code](#sec-owasp-web-api/h-4-injection-when-data-becomes-code).

#### 3. Query Store hints

**Query Store hints** let you add a query hint to a query **by its Query Store `query_id`**, without changing application code or the query text. You can use them in Azure SQL Database, Azure SQL Managed Instance and SQL Server 2022 and later.

```sql
-- Find the query_id, then attach a hint. No deployment needed.
EXEC sys.sp_query_store_set_hints
     @query_id    = 48213,
     @query_hints = N'OPTION (RECOMPILE)';
```

This is what Rahul did at 12:10. The hint stays after failovers and plan cache clears, because Query Store saves it. Common hints for sniffing are:
- `RECOMPILE`;
- `OPTIMIZE FOR (@p = value)` and `OPTIMIZE FOR UNKNOWN`;
- `MAXDOP 1`, for a query that should never run in parallel;
- `USE HINT ('DISABLE_PARAMETER_SNIFFING')`;
- memory grant limits (`MAX_GRANT_PERCENT`).

It ranks below PSP and OPPO because a person must find the query, choose the hint and remember to remove it.

#### 4. `OPTIMIZE FOR` and `RECOMPILE` in code

| Hint | What it does | Cost | Use it when |
|---|---|---|---|
| `OPTION (RECOMPILE)` | Builds a new plan on every run, using the real values (and puts them in as fixed values, which can allow better plans) | Compile CPU on every call; the plan is not reused, and older versions hid it from some DMVs | The query runs much longer than it takes to build, or runs rarely |
| `OPTIMIZE FOR (@p = 88213)` | Builds for a value you choose, ignoring the sniffed value | Bad for values unlike the one you chose; the "typical" value changes over time | You know which group is biggest, and it stays stable |
| `OPTIMIZE FOR UNKNOWN` | Uses the average, as if the value were unknown | A plan that is average for everyone and great for no one | Rarely; it is the local variable trick, written openly |
| `PARAMETER_SNIFFING = OFF` (database-scoped) | `OPTIMIZE FOR UNKNOWN` for the whole database | A rough tool that also removes sniffing where it helps | Almost never |

The maths for `RECOMPILE` at ShopScale: 4,000 runs a minute is about 67 a second. If one compile costs 5 ms of CPU, compiling uses about a third of one core. That is an acceptable price while the real fix is prepared. It is not a good permanent design for a busy transaction query.

#### 5. Plan guides, the last resort

A **plan guide** attaches hints or a fixed plan to a query that matches a given text exactly (or a template for forced parameterisation). Before Query Store, it was the only way without changing code.

It breaks easily. A change in spaces, a different ORM version or a new column in the `SELECT` list breaks the match **silently**, and the guide stops working with no error. Prefer Query Store hints or Query Store plan forcing.

Use a plan guide only on an old SQL Server without Query Store hints, with code you cannot change.

#### Worked example: what ShopScale did with each fix

| Fix | Decision | Why |
|---|---|---|
| Covering index | Built the week after | Made the seek cheap enough for mid-sized merchants too |
| PSP | Compatibility 160, after a Query Store before-and-after test | Two variants: the large merchants and everyone else |
| OPPO | Studied for `dbo.usp_OrderSearch` | Waiting until Azure SQL Database support is confirmed |
| Query Store hint | `RECOMPILE` at 12:10 Tuesday, removed once PSP was checked | No release needed during the incident |
| `OPTIMIZE FOR` | Rejected | The "typical" merchant changes as merchants grow |
| Plan guide | Not used | Query Store hints made it unnecessary |

> **Boundary check:** every fix here changes *which* plan runs. None changes how much work the best plan must do. If the best plan for merchant 40017 still has to read 612,000 rows, no hint makes that checkout fast. That needs a different design, such as paging or a table of open orders calculated in advance.

**Edge cases and exceptions:**

- **A hint that cannot apply fails quietly.** Suppose `OPTIMIZE FOR` names a parameter that the query does not have. This is recorded as a hint failure, not raised as an error. Check `last_query_hint_failure_reason_desc` in `sys.query_store_query_hints` after you set one.
- **`RECOMPILE` plans are not kept in the plan cache**, so dashboards built on the cache count them too low. Watch those queries in Query Store.
- **Forced plans and PSP affect each other.** If a query already has a forced plan, remove the forcing before you measure what PSP does for it. Check the current docs for how forcing works with variants.

> **Mini-challenge:** on Wednesday Ashok (head of finance) asks: "The `RECOMPILE` hint works. Why remove it?"
>
> <details><summary>Answer</summary>
>
> Because the cost grows with traffic. At 67 runs a second and about 5 ms per compile, it uses about a third of a core. On Black Friday, with ten times the traffic, that is more than three cores spent compiling one query again and again, on a database that is already busy. PSP gets most of the benefit and still reuses plans. Also, a hint that nobody owns often stays long after the reason for it has gone.
>
> </details>

> **Interview tip:** interviewers often ask "how do you fix parameter sniffing?" A weak answer lists hints. A strong answer goes in this order:
> 1. Diagnose: prove it is sniffing, using Query Store and the built values compared with run values.
> 2. Remove the cause: change the index or the query.
> 3. Use engine features: PSP at compatibility 160, OPPO for optional parameters.
> 4. Only then use hints. Prefer Query Store hints, because they need no release and stay after restarts.

### Implicit conversions: the seek that became a scan

**In plain English:** if the value you search with has a different type from the column, the engine must convert one of them. If it converts the column, it must convert every row before comparing. Then the order of the index is no use.

**The everyday analogy:** a phone book sorted by surname in English, and someone asks you to find a name written in another alphabet. You cannot open it at the right page. You must rewrite every entry and compare. But with a Windows collation (sorting rules), the engine can sometimes work out the range of possible matches. Then it is a slower seek, not a full read.

SQL Server can only compare two values of the same data type. When they differ, it converts one to the other, following **data type precedence** (a type priority list). The type with lower priority is converted to the higher one.

`nvarchar` has higher priority than `varchar`. So when a `varchar(20)` column is compared with an `nvarchar` parameter, SQL Server converts **the column**, on every row:

```sql
-- What EF Core sent for the payment callback (simplified)
-- @__orderRef_0 nvarchar(20)
SELECT o.OrderId, o.Status, o.TotalAmount
FROM dbo.Orders AS o
WHERE o.OrderRef = @__orderRef_0;

-- What the plan shows on the scan's predicate
-- CONVERT_IMPLICIT(nvarchar(20), [o].[OrderRef], 0) = [@__orderRef_0]
```

The index `IX_Orders_OrderRef` is sorted by `varchar` values using the column's collation (sorting rules). If each value must be converted before comparing, the engine cannot use the B+ tree order. With a **SQL collation** (such as `SQL_Latin1_General_CP1_CI_AS`, a common default), the result is a full **index scan**.

With a **Windows collation**, SQL Server can often still seek by working out a range, but it costs more and estimates get worse. In both cases, the `SELECT` step shows a warning: *"Type conversion in expression may affect CardinalityEstimate"* or *"may affect SeekPlan"*.

The other direction does no harm. When an `nvarchar` column is compared with a `varchar` parameter, only the **parameter** is converted, once, and the seek still works. Remember: **the conversion must never happen on the column side.**

Common sources of implicit conversions:

| Mismatch | How it happens | Fix |
|---|---|---|
| `varchar` column, `nvarchar` parameter | ORM default turns `string` into `nvarchar`; `AddWithValue` guesses `nvarchar` | Tell the ORM the column is not Unicode; set the parameter's `SqlDbType` yourself |
| `int` column compared with a string | A flexible filter passes everything as text | Pass typed parameters |
| `date` column, `datetime2` parameter or the reverse | Different defaults in code and database design | Make the types match; check the plan |
| `varchar` column joined to an `nvarchar` column in another table | Two teams, two habits | Make the database design match |

At ShopScale the fix was one line in the EF Core model, which told EF the truth about the column:

```csharp
modelBuilder.Entity<Order>()
    .Property(o => o.OrderRef)
    .IsUnicode(false)       // varchar, not nvarchar
    .HasMaxLength(20);      // varchar(20), so the parameter is typed to match
```

CPU for the payment callback fell from 22% of the server to under 1%, and its time from 400 ms to 2 ms.

| | Before the fix | After the fix |
|---|---|---|
| Parameter sent | `nvarchar(20)` | `varchar(20)` |
| Plan | Index scan of `IX_Orders_OrderRef` | Index seek |
| Rows read per callback | About 180 million | 1 |
| Time at normal load | 400 ms | 2 ms |
| Share of server CPU at busy times | 22% | Under 1% |

> **Aha!** Implicit conversion is a problem of **the agreement between the code and the database design**, not a SQL problem. Nobody writes `CONVERT_IMPLICIT`. It appears because two layers disagree about a type. The cheapest place to catch it is a CI test (automated build test) that captures plans for the top queries and fails on `PlanAffectingConvert` warnings.

> **Boundary check:** the priority rule protects seeks, but it does not make different types safe. Once the app sends `varchar`, any character outside the column's code page (character set) becomes `?` before it reaches the server. So a value can silently match the wrong row or no row.

**Edge cases and exceptions:**

- **Lengths matter as well as types.** `AddWithValue` sets a string parameter's size to the value's length. So `nvarchar(7)` and `nvarchar(8)` are different queries to the plan cache. Declare the column's length.
- **Joins convert too.** A `varchar` key joined to an `nvarchar` key converts the side with lower priority, which may be the 900-million-row table. Fix the database design, not the query.
- **The warning does not always show.** A conversion on the parameter side is harmless and often has no warning. A conversion on the column side inside a view or function can hide in a nested step. Search the plan XML, as script 4 does.

> **Mini-challenge:** a column is `CustomerEmail nvarchar(256)` and the app sends the parameter as `varchar(256)`. Seek or scan?
>
> <details><summary>Answer</summary>
>
> Seek. `nvarchar` has higher priority, so the **parameter** is converted once and the column stays unchanged. The opposite case, a `varchar` column with an `nvarchar` parameter, converts every row.
>
> </details>

### Non-SARGable predicates

**In plain English:** if you change a column before comparing it, the index cannot help you find it, because the index is sorted by the unchanged value.

**The everyday analogy:** a dictionary is sorted by word. To find "words beginning with RE", you open at R. To find "words whose third letter is R", you must read every page. But the engine has a few built-in exceptions. For example, it can still turn a cast of a `datetime` column to `date` into a range seek.

A predicate (filter condition) is **SARGable** (from "Search ARGument-able") when the engine can use it to seek in an index. Putting the column inside a function, a calculation or a conversion usually makes it non-SARGable. That is because the index is sorted by the column's raw value, not by the function's result.

| Non-SARGable | SARGable rewrite |
|---|---|
| `WHERE YEAR(OrderDate) = 2026` | `WHERE OrderDate >= '2026-01-01' AND OrderDate < '2027-01-01'` |
| `WHERE DATEADD(day, 30, CreatedAt) > SYSUTCDATETIME()` | `WHERE CreatedAt > DATEADD(day, -30, SYSUTCDATETIME())` |
| `WHERE ISNULL(Status, 0) = 1` | `WHERE Status = 1` (null never equals 1) |
| `WHERE LEFT(OrderRef, 3) = 'SSX'` | `WHERE OrderRef LIKE 'SSX%'` |
| `WHERE OrderRef LIKE '%7781'` | No rewrite fixes this: a `%` at the start cannot seek. Use a computed column with the text reversed, full-text search, or another way in |
| `WHERE TotalAmount * 1.2 > 100` | `WHERE TotalAmount > 100 / 1.2` |

The pattern: **move the calculation to the value side and leave the column alone.** In the plan, a non-SARGable condition appears under **Predicate**, not **Seek Predicates**. Also, `Actual Rows Read` is much bigger than `Actual Number of Rows`. If you cannot rewrite it, index a **persisted computed column** (a saved, calculated column) on the expression.

#### Worked example: SARGability is per key column

`IX_Orders_MerchantId_Status_CreatedAt` with `WHERE MerchantId = 40017 AND Status = 1 AND YEAR(CreatedAt) = 2026`:

- `MerchantId` and `Status` are plain, so they become the **Seek Predicates**. The engine still seeks to merchant 40017's open orders.
- `YEAR(CreatedAt)` becomes a leftover **Predicate**, checked on every one of those rows.
- Written as a range, `CreatedAt` joins the seek, and the engine reads only this year's rows. Take a merchant with years of history. `Actual Rows Read` falls by the share of orders that are older (illustratively, from all its open orders to a part of them).

A function does not always cause a full scan. It stops the seek at the first column that is inside a function.

> **Boundary check:** a SARGable condition *allows* a seek; it does not promise one. If the range covers most of the table, a scan is still the right plan, and the optimiser will choose it.

**Edge cases and exceptions:**

- **`OR` across columns** (`OrderRef = @r OR CustomerEmail = @e`) cannot use one index seek. The engine may combine two seeks or give up and scan. A `UNION` of two seekable queries is the reliable rewrite.
- **A `LIKE @p` with a parameter** is planned before the pattern is known. The plan seeks a flexible range, which becomes everything when a caller puts `%` at the start.
- **`COLLATE` on the column side** changes the sort order used to compare, so it blocks the seek just like a function.
- **Indexes on computed columns need deterministic expressions** (always the same result). Expressions using `GETDATE()` cannot be indexed. Keep the time on the parameter side.

> 🔗 **Deep dive:** [Chapter 2 · Indexing mastery](#db-indexing) has the full SARGability story, including composite column order and why `YEAR(OrderDate)` broke "My order history". This chapter shows how to find it in a plan.

### Statistics: the optimiser's traffic data

**In plain English:** the optimiser cannot count rows before every query. So it keeps a small summary of each column's values and guesses from that. Good summaries give good plans. Old or rough ones give confident guesses that are wrong.

**The everyday analogy:** a summary of a town census (population count). It cannot list every home, so it names the biggest streets and gives averages for the rest. But a census follows a calendar. Statistics update when a change counter passes a limit *and* a query needs them.

Every estimate comes from **statistics**. A statistics object is created automatically for every index and for columns used in conditions. It holds:

- a **header**: when it was last updated, how many rows the table had and how many were sampled;
- a **density vector**: for each set of first key columns, `1 / number of distinct values`. It answers "how many rows does an average value have?". The optimiser uses it for local variables and `OPTIMIZE FOR UNKNOWN`;
- a **histogram** (a summary of value ranges) on the first key column, with **at most 200 steps**. Each step records an upper limit value (`RANGE_HI_KEY`) and the rows equal to it (`EQ_ROWS`). It also records the rows between it and the step before (`RANGE_ROWS`). For that range, it keeps the number of different values and the average rows per value.

200 steps cannot describe 40,000 merchants one by one. The histogram chooses limits that catch the biggest values. So merchant 40017 gets its own step with a correct `EQ_ROWS`.

The florist falls inside a range and gets that range's **average** rows per value. That is fine until a mid-sized merchant grows fast. For example, a toy shop with 2,000 orders appears on television and soon has 60,000. Until the next update, the histogram still thinks it is average.

#### When does auto-update fire?

`AUTO_UPDATE_STATISTICS` is on by default. A statistic is then considered old when the number of changes to its first column since the last update passes a limit. At compatibility level 130 and higher, the limit is **dynamic**: the smaller of the old fixed rule and a square-root rule.

- Old rule: **500 + 20%** of the rows.
- Dynamic rule: **√(1,000 × rows)**.

| Rows in table | 500 + 20% | √(1,000 × rows) | Limit used |
|---|---|---|---|
| 10,000 | 2,500 | 3,162 | 2,500 |
| 1,000,000 | 200,500 | 31,623 | 31,623 |
| 180,000,000 | 36,000,500 | 424,264 | 424,264 |
| 50,000,000,000 | about 10 billion | about 7.07 million | about 7.07 million |

Two results that surprise people:

1. **An old statistic is not updated until something compiles.** Passing the limit only marks it as old. The update happens when a query that needs it is compiled. By default that unlucky query waits for the update; if `AUTO_UPDATE_STATISTICS_ASYNC` is on, it happens in the background. That is what happened at 02:00 on Tuesday.
2. **On huge tables, the default sample is small.** Auto-update reads only a sample of rows, and the share gets smaller as the table grows. A small sample of a skewed column can miss the skew completely. You can update with a larger sample and keep it with `PERSIST_SAMPLE_PERCENT = ON`, so later automatic updates use the same share.

#### Worked example: how often does `dbo.Orders` re-roll the dice?

"Re-roll the dice" means: choose the plan again by chance. At 180 million rows the dynamic limit is about 424,000 changes. At about 40 orders a second (week 1's normal rate, illustrative for month 2), that is 144,000 inserts an hour.

So the statistic becomes old about every three hours. Each update cancels the plans that used it. At ShopScale, choosing a new plan is not a rare accident.

It happens several times a day, and Tuesday's was just the first to hit merchant 40017.

#### The ascending key problem

`CreatedAt` only ever increases. So every row inserted since the last statistics update is **above the histogram's last step**. The old cardinality estimator (compatibility below 120) guessed about **one row** for such ranges.

The newer estimator expects that some rows exist there. That is better, but it still cannot see a flash sale. At 11:00 it estimated about 9,000 recent rows for merchant 40017 when there were 612,000.

So the memory grant was too small and the plan spilled. The fixes are:
- update statistics more often on busy, always-increasing columns;
- use filtered statistics for a busy part of the table;
- use a covering index that works even if the estimate is wrong.

> **Watch out!** Updating statistics **with FULLSCAN** (reading every row) on a 180-million-row table is heavy work that competes with live IO. On Azure SQL it uses your vCores like any other query. Plan the time, choose a sensible sample, and watch the log and tempdb while it runs. "Update all statistics with fullscan every hour" is a common over-reaction after an incident like this.

> **Boundary check:** statistics describe one column's values well, plus averages for groups of first columns. They do not know how columns or tables relate. So "merchant 40017 *and* status Open" is two separate guesses combined. The newer estimator reduces the error, but it is still a guess.

**Edge cases and exceptions:**

- **Filtered statistics become old slowly.** Their limit is counted against the whole table, not just the filtered rows. So a small busy part can change completely before they update. Update them on a schedule.
- **Async auto-update changes who waits, not who chooses.** The compiling query uses the old statistic and does not wait. The update then cancels the plan, and the *next* caller builds a new one.
- **Rebuild and reorganise are different.** An index rebuild updates that index's statistics with a full scan. A reorganise does not touch them.

> **Mini-challenge:** Rahul turns on `AUTO_UPDATE_STATISTICS_ASYNC`. Would 02:00 have gone differently?
>
> <details><summary>Answer</summary>
>
> Probably not. The first 40017 call would build with the old statistics instead of waiting. The background update would then cancel that plan. The next call is very likely another 40017 warehouse from the same job, so it would build again with 40017's value. Async protects the unlucky caller's response time. It does not change which group gets to choose the plan.
>
> </details>

### Query Store: the flight recorder

**In plain English:** Query Store is a history book inside the database. It records which queries ran, which plans they used, and how fast each plan was, hour by hour.

**The everyday analogy:** an aircraft's flight recorder (black box). It records all the time, travels inside the aircraft and survives the crash that destroys everything else. But a flight recorder keeps every reading. Query Store groups results into time periods, and in `AUTO` capture mode it skips tiny and rarely run queries.

**Query Store** records these, inside the user database itself:

- every query's **text** and **shape** (by query hash, a fingerprint);
- every **plan** it has used, with the plan XML;
- **run statistics** per plan per time period. These are number of runs, time, CPU, logical and physical reads, memory grant and row counts. They come with averages, minimums, maximums and standard deviations (spread);
- **wait statistics** per plan per period, grouped into types (CPU, lock, buffer IO, memory and so on);
- **hints**, **forced plans** and **query variants** for PSP.

It is on by default in Azure SQL Database, and for new databases in SQL Server 2022 and later. Check the current docs for your version and for databases restored from older versions. It is stored in the database, so it survives restarts and failovers. The plan cache does not.

```mermaid
erDiagram
  QUERY_TEXT ||--o{ QUERY : "has text"
  QUERY ||--o{ PLAN : "compiled into"
  PLAN ||--o{ RUNTIME_STATS : "measured in"
  RUNTIME_STATS_INTERVAL ||--o{ RUNTIME_STATS : "time bucket"
  PLAN ||--o{ WAIT_STATS : "waited on"
  QUERY ||--o{ QUERY_HINTS : "carries"
  QUERY ||--o{ QUERY_VARIANT : "parent of PSP variants"
  QUERY_TEXT {
    bigint query_text_id PK
    nvarchar query_sql_text
  }
  QUERY {
    bigint query_id PK
    bigint query_text_id FK
    binary query_hash
  }
  PLAN {
    bigint plan_id PK
    bigint query_id FK
    bit is_forced_plan
    nvarchar query_plan
  }
  RUNTIME_STATS {
    bigint plan_id FK
    bigint runtime_stats_interval_id FK
    bigint count_executions
    float avg_cpu_time
    float avg_duration
  }
```

*The `sys.query_store_*` system views shown as tables with links. Most diagnosis queries join these five.*

One query answers "what plan did this query use last Monday, and how fast was it?". You can also **force** a good plan with `sp_query_store_force_plan`. If that plan later becomes invalid, the engine records a forcing failure and builds a plan as normal.

Query Store also holds hints and the data used by automatic plan correction.

It has costs. It uses space in the database (set `MAX_STORAGE_SIZE_MB` and a cleanup policy). Capture mode `ALL` fills it with one-off queries, which is why `AUTO` is the default. When Query Store is full, it silently becomes **read-only**, so set an alert on `actual_state_desc`.

#### Worked example: Tuesday, as Query Store saw it

| Interval | `query_id` 48213 | What it tells you |
|---|---|---|
| Monday afternoon | Plan 1, seek and nested loops, low CPU per run | The normal level |
| 02:00 to 03:00 | Plan 2 appears: parallel scan and hash join | A new build; plan 2's XML says it was built for `(40017)` |
| 07:00 to 08:00 | Plan 2, 4,000 runs a minute, CPU far above plan 1 | Things got worse |
| 08:00 to 09:00 | Plan 1 marked forced | Automatic plan correction acted |
| 11:00 to 12:00 | Plan 1, two groups of run times: milliseconds and 30 seconds | Two groups of users, one plan |
| From 12:10 | A `RECOMPILE` hint on the query | The fix by a person |

You can read every row of the incident timeline from these views, days later, after any number of failovers.

> **Boundary check:** Query Store records what ran and how long it took. It does not record the parameter values of each run or who called. To link a slow period to merchant 40017, you need the built values in the plan, data from your application or an Extended Events session.

**Edge cases and exceptions:**

- **The database context decides where a query is recorded.** Suppose a query runs from another database against `orders.dbo.Orders`. It is recorded in that other database's Query Store, not this one.
- **A forced plan can fail to apply** after a table design change. Check `force_failure_count` and `last_force_failure_reason_desc` in `sys.query_store_plan`. The query builds a normal plan in the meantime.
- **Long periods hide short spikes.** Five bad minutes inside a one-hour period are averaged away. Use shorter periods on busy databases, and check the current docs for the default.

### Automatic plan correction

**In plain English:** the database watches for a query that suddenly got slower after its plan changed. Then it switches back to the plan that was fast.

**The everyday analogy:** a thermostat (heating control) with a memory. If the new heating setting leaves the house colder, it quietly goes back to yesterday's setting. But a house has one temperature. A parameter-sensitive query has two groups of residents who want opposite settings.

**Automatic tuning** in Azure SQL Database has three options. The Azure defaults are `FORCE_LAST_GOOD_PLAN = ON`, `CREATE_INDEX = OFF` and `DROP_INDEX = OFF`. Automatic plan correction is the first one, and it uses Query Store data:

```mermaid
stateDiagram-v2
  [*] --> Stable: plan A compiled and cached
  Stable --> Regressed: recompile produces plan B with much higher CPU
  Regressed --> Detected: enough executions to compare A and B
  Detected --> Forced: force last good plan A
  Forced --> Verifying: measure A against B after forcing
  Verifying --> Kept: A is better, keep forcing
  Verifying --> Reverted: A is not better, unforce
  Reverted --> Stable
  Kept --> Unforced: schema change or forcing fails
  Unforced --> Stable
```

*Automatic plan correction is a loop for one query: detect, force, check, and undo if it was wrong.*

In short, it decides like this:

1. It watches for a query whose new plan uses **much more** CPU than an earlier plan. Both plans need enough runs to compare them reliably.
2. It **forces** the last good plan. It records a recommendation in `sys.dm_db_tuning_recommendations` with the reason and the expected gain.
3. It **checks**: if the forced plan is not better, it removes the forcing.

A newer option, `FORCE_LAST_GOOD_PLAN_EXTENDED_CHECK`, adds a longer (5-minute) check before it acts. Check the current docs for where it is available and its default.

Why it could not save ShopScale: it assumes a query has **one best plan**. For a parameter-sensitive query it sees "plan B is worse than plan A on average" and forces A. But A is a disaster for merchant 40017.

Automatic plan correction is very good at **plan regressions** (an upgrade, a statistics update or a new index made a query worse for everyone). It is the wrong tool for **parameter sensitivity**, which is PSP's job.

> **Boundary check:** it works only from Query Store data, so it stops when Query Store is read-only or off. It judges plans by CPU across all runs, and it can only force a plan that Query Store has already seen. It never creates a better plan.

**Edge cases and exceptions:**

- **Too few runs, no action.** A query that runs a dozen times a day rarely gives enough proof. You must find those problems yourself.
- **The forced plan may stop working.** If you delete or rename an index that it uses, forcing fails. The query builds a plan as normal, and the recommendation records why.
- **It can undo your test.** You force a plan by hand, and automatic correction also manages the same query. Then it is hard to tell who changed what. Choose one owner for each query.

> **Mini-challenge:** Query Store shows a forced plan whose time chart has two lines, one at 3 ms and one at 30 seconds. Do you remove the forcing first?
>
> <details><summary>Answer</summary>
>
> Not first. Removing it lets whichever caller compiles next choose the plan, which is pure chance. First put in a fix for both groups (PSP at compatibility 160, a covering index or a Query Store hint). Check that both groups are fast, and *then* remove the forcing. That is the order ShopScale used.
>
> </details>

> **Interview tip:** "We have automatic plan correction on, so plan regressions are handled" is only half right. Say which half. It fixes cases where one plan is better for everyone. It can make a parameter-sensitive query worse for the smaller group. You will see that as a forced plan in Query Store with two groups of run times.

### PostgreSQL, for comparison

**In plain English:** PostgreSQL also plans queries from estimates, and has the same performance killers. The differences are where plans are saved (per connection, for prepared statements) and how you read them (a text tree with indents).

**The everyday analogy:** in SQL Server, the whole office shares one satnav and its saved routes. In PostgreSQL, every desk has its own satnav that remembers only the routes that desk has driven. But behind a connection pooler (which shares connections), "your desk" is whichever server connection you were given.

PostgreSQL's optimiser is also cost-based, and it has the same performance killers with different names. Its plans are text trees that you read **from the inside out**: the most indented steps run first and feed the steps above them.

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT e.entry_id, e.amount
FROM ledger.entries AS e
WHERE e.merchant_id = 40017
  AND e.created_at >= now() - interval '1 day';
```

```text
Index Scan using ix_entries_merchant_created on entries e
    (cost=0.57..18234.12 rows=9120 width=24)
    (actual time=0.041..412.880 rows=611870 loops=1)
  Index Cond: ((merchant_id = 40017) AND
    (created_at >= (now() - '1 day'::interval)))
  Buffers: shared hit=402118 read=61233
Planning Time: 0.214 ms
Execution Time: 448.302 ms
```

How to read it:

- `cost=0.57..18234.12` is **startup cost..total cost** in the planner's own units. `rows=9120` is the **estimate**.
- `actual time=0.041..412.880 rows=611870 loops=1` is **what really happened**. Actual rows are **per loop**, so multiply by `loops` on the inner side of a nested loop.
- `Buffers: shared hit` means pages found in PostgreSQL's shared buffers (its memory). `read` means pages fetched from the operating system (maybe its cache, maybe disk).
- The gap between `rows=9120` and `rows=611870` is 67 times. It is the same estimate problem as in SQL Server, with the same causes: old or rough statistics, related columns, skew.

PostgreSQL's step names match SQL Server's like this:

| PostgreSQL | SQL Server equivalent |
|---|---|
| `Seq Scan` | Table or clustered index scan |
| `Index Scan` | Index seek plus key lookup (PostgreSQL tables are heaps, so every index scan also reads the heap) |
| `Index Only Scan` | Seek on a covering index (needs an up-to-date visibility map, which vacuum does, see [Chapter 5](#db-postgres-mvcc)) |
| `Bitmap Index Scan` + `Bitmap Heap Scan` | No direct match: builds a map of matching pages, then reads them in disk order |
| `Nested Loop`, `Hash Join`, `Merge Join` | Nested Loops, Hash Match, Merge Join |
| `HashAggregate`, `GroupAggregate` | Hash Match aggregate, Stream Aggregate |
| `Memoize` | A cache on the inner side of a nested loop, most like a spool |

Parameter sniffing in PostgreSQL happens with **prepared statements**. For the first five runs, PostgreSQL plans each call with the real values (a **custom plan**). After that, it compares the average custom plan cost with a **generic plan** that ignores the values.

It switches to the generic plan if that plan is not much more expensive. Then a skewed value can get a generic plan built for an average merchant. The setting `plan_cache_mode` (`auto`, `force_custom_plan`, `force_generic_plan`) controls this, per session, per role or per database.

#### Worked example: the generic plan arrives on call six

Nisha's ledger API (the money records service) prepares `WHERE merchant_id = $1 AND created_at >= $2` on each connection. Illustrative:

| Call on one connection | Merchant | Plan | Result |
|---|---|---|---|
| 1 to 5 | Small merchants | Custom plan each time: index scan, a few rows | Fast |
| 6 | Small merchant | The generic plan's cost for an average merchant is close to the custom average, so PostgreSQL switches | Fast |
| 7 | Merchant 40017 | Generic plan, sized for an average merchant | Slow, with no plan change that you would notice anywhere |

Kiran points at call 7. "So in PostgreSQL, the sixth caller decides for everybody?"

"Nobody decides," says Nisha. "The generic plan does not look at any caller. It is made for an average merchant, and 40017 is not one."

> **Boundary check:** `plan_cache_mode` only affects prepared statements, including those a driver prepares for you. Queries sent with fixed values through the simple protocol are planned again every time, with no sniffing and no reuse.

**Edge cases and exceptions:**

- **Poolers and prepared statements.** With transaction pooling, a statement prepared on one server connection may not exist on the next one you get. Check your pooler's support for prepared statements ([transaction pooling pitfalls](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel)).
- **`EXPLAIN ANALYZE` really runs the statement.** For an `UPDATE` or `DELETE`, put it between `BEGIN` and `ROLLBACK`.
- **Generic plans and partitions.** A generic plan cannot skip (prune) partitions while planning. It skips them while running, shown as `Subplans Removed`. Skipping still happens, just later.

Also, PostgreSQL's autovacuum runs `ANALYZE` on a table after about **50 rows + 10%** of changes by default. For example, a table with 100 million rows waits for about 10 million changes. So huge tables need a lower setting for each table. **Extended statistics** (`CREATE STATISTICS`) fix estimates for related columns.

Community PostgreSQL has **no built-in hints** (teams use the `pg_hint_plan` extension). PostgreSQL 19 adds `pg_plan_advice` and `pg_stash_advice`, so check the current docs before you depend on them. PostgreSQL 18 added B-tree **skip scan**, and made `BUFFERS` part of `EXPLAIN ANALYZE` output by default.

Cosmos DB has no plans in this sense. Instead, you study a query from its **request charge** (RU, the cost unit) and from the query and index measures that the SDK returns ([Chapter 7](#db-cosmos-partitioning)).

> **Mini-challenge:** in a PostgreSQL plan, an inner `Index Scan` under a `Nested Loop` shows `actual ... rows=4 loops=612000`. How many rows did it return in total?
>
> <details><summary>Answer</summary>
>
> About 2.4 million: actual rows are per loop, so multiply by `loops`. It is the same trap as SQL Server's per-execution estimates, and the same pattern as merchant 40017's order lines.
>
> </details>

### Table variables and the wait for fresh statistics

Both traps come from what the optimiser knows about row counts.

**Table variables have no column statistics.** A table variable is a temporary table held in a variable. At compatibility levels below 150, SQL Server usually plans as if it holds one row. From 150, it waits until the first run and uses the real row count. It still doesn't know how the values are spread, and a cached plan can keep an old count. When the volume jumps, hash joins get too little memory and spill (write to disk). For large or changing sets, use a `#temp` table, which has statistics. `OPTION (RECOMPILE)` can help for a small change.

**A query can wait for statistics.** By default, updates are synchronous: the first query that needs a stale statistic updates it, then builds its plan. On a huge table, that unlucky call takes seconds, at random times. The plan may look the same afterwards. With `AUTO_UPDATE_STATISTICS_ASYNC ON`, queries use the old statistic while a background task refreshes it. You can also update big statistics in a quiet hour.

To check, compare estimated and actual rows in the plan, and look for spill warnings.

### One runaway query can fill the shared tempdb

`tempdb` is one database shared by everything on a server instance. Sorts, hash joins, temp tables and row versions all use it. So one mistake, such as a join with a missing condition between two large tables, can fill its files. Then other applications fail too.

Stopping the query may not end the trouble at once, because rolling back large work takes time. Find the guilty session with `sys.dm_db_task_space_usage`. Use `tempdb.sys.dm_db_file_space_usage` to see whether user objects, internal work or versions take the space.

Then set walls. **Resource Governor** puts sessions into groups, for example "reports" and "shop", and limits memory, CPU and parallel work for each group. From SQL Server 2025 it can also limit tempdb space for a group. Heavy reporting can also move to a readable copy. In Azure SQL Database you can't write your own rules, so separate workloads into separate databases. Alert on tempdb free space, and test the limit with a harmless large sort.

For example, ShopScale could give analysts their own group with a small memory share and a tempdb limit. A bad query then fails on its own, and checkout keeps running. Sort sessions by login or application name first, because a limit on the wrong group stops real work.

### Comparing then and now when a query slows

A query was quick, and now it is slow. The code may be the same, but something else changed. Don't guess. Compare the good time with the bad time.

Think of your drive to work taking twice as long. You ask whether you are stuck in a queue or taking a new road.

First ask whether the query is **working** or **waiting**.

| What you see | Meaning | Next step |
|---|---|---|
| Much elapsed time, little CPU, lock waits | It waits for another transaction | Find the head blocker |
| Much CPU and many reads | It does more work than before | Compare the plans |

If it works harder, open Query Store and compare the old and new **execution plan**, the database's list of steps. Look for a new scan, a different join, or a large gap between estimated and actual rows.

The common causes are these:

- Statistics, the database's notes about the data, are old.
- The data grew or changed its shape.
- The cached plan was built for an unusual parameter value.
- A new table or copy lacks an index that the old one had.
- A new table had its statistics built when it was almost empty.

So after a switch to a new table, compare the indexes of both tables one by one. Correct totals say nothing about speed.

Repair in two stages. First reduce the pain: force a known good plan, update statistics or create the missing index. Build the index online if your edition allows it. Then fix the real cause and add an alert on the query's duration and reads.

The mistake is to restart the server first. That clears the evidence, and the problem often returns.

### Splitting one query over threads has a price

A database can run one query on several processor threads at once. This is **parallelism**. One search may finish sooner, but the server has only so many processors.

Think of four cooks making one soup together. That soup is ready sooner. The other tables now wait longer, and the cooks spend time talking to each other.

Splitting adds extra work: sharing out the rows, joining the results and waiting for the slowest thread. So one query uses more processor time in total, even when you see less clock time.

This table shows the effect, with numbers for illustration.

| Threads for each query | Time of one query | Processor time used | Most queries a second on 8 processors |
|---|---|---|---|
| 1 | 40 ms | 40 ms | 200 |
| 4 | 14 ms | 56 ms | about 140 |

Choose by what your users need:

1. Split large reports that run alone or rarely.
2. Keep small, frequent queries on one thread.
3. Test with real traffic, and measure both delay and queries per second.
4. Watch the slowest requests, because queues for processors show there first.

In SQL Server and Azure SQL, the setting `MAXDOP` limits the threads for one query. Other databases and search engines have similar settings.

The mistake is to test with one query on a quiet server. That test shows only the good side.

## Boundaries, trade-offs and anti-patterns

Plans and hints have limits, and sometimes the best thing is to leave the optimiser alone.

### When to use it

- **Read the actual plan** for any query that is slow, changed speed without a code change, or is about to run very often. Read it before you add an index, not after.
- **Use Query Store** on every production database, with alerts on its state and on the biggest slow-downs. It is your only reliable history of plans.
- **Raise the compatibility level to 160 or higher** (after testing with Query Store recording) on any database with skewed data, so PSP optimization can work.
- **Use Query Store hints** for urgent fixes to one query in production, with a ticket to remove them later.
- **Leave automatic plan correction on** in Azure SQL Database. It catches real regressions faster than people do.
- **Own the statistics** of your largest and fastest-changing tables: a schedule, a sample rate and a named owner.

> **Why repair the plan, and not put Redis in front?** The checkout search runs about 4,000 times a minute. A cache would hide the slow plan, but each miss would still wait 30 seconds. After a restart, all misses come together. Open orders must also be fresh, and a copy gets old. **I'd change when** the query is already good and the same answer is read thousands of times. [Duel in detail](#why-redis/h-redis-or-a-better-query)

### When NOT to use it

Amit has a quick idea. "We clear the plan cache every morning at six. Then the giant's plan is gone before the shoppers come."

"And who calls first at six?" asks Rahul.

Amit thinks. "I have no idea."

"Nor do I. But that caller chooses the plan for the day."

- **Do not use `OPTION (RECOMPILE)` on every query** "to be safe". On a busy transaction query, it turns off plan reuse and spends CPU on compiling.
- **Do not turn off parameter sniffing for the whole database.** It removes what makes most queries fast, to protect a few.
- **Do not force a plan and forget it.** A forced plan lasts longer than the data pattern that justified it. Review forced plans every three months.
- **Do not fix sniffing by clearing the plan cache.** It moves the problem to a random caller and a random time.
- **Do not trust estimated plans to find problems.** They show what was intended, not what happened.
- **Do not add the missing index that the plan suggests without thinking.** The hint looks at one query only. It ignores write cost and existing indexes, and often suggests near-copies. It is a clue, not a design (see [Chapter 2](#db-indexing)).
- **Do not use plan guides** if Query Store hints are available.

### Hard boundaries and costs

- **One saved plan serves all values**, unless PSP or OPPO apply, and they apply only to certain condition types. Range conditions (`>=`, `BETWEEN`) still get one plan.
- **The histogram has at most 200 steps.** It cannot show every value of a skewed column with very many different values. Filtered statistics can help for busy parts that you know about.
- **Estimate errors multiply.** A 10-times error at a scan becomes a 100-times error after a join that assumes the columns are unrelated. Related columns (city and postcode, merchant and currency) are a common cause. For example, everybody in one postcode lives in the same city, but the engine counts them as two separate filters.
- **Memory grants are fixed at the start.** Too low spills; too high leaves other queries waiting.
- **Query Store has a size limit** and becomes read-only when full. In `AUTO` mode it does not record everything.
- **Automatic plan correction picks one plan per query.** It cannot fix parameter sensitivity, and it does not create or delete indexes unless you turn those options on.
- **A compatibility level change is an optimiser change.** It can improve most queries and make a few worse. Use Query Store to compare before and after, and be ready to go back to the old level.
- **Core PostgreSQL has no plan forcing.** Stable plans there come from good statistics, good indexes and `plan_cache_mode`.

"What does level 160 cost us?" asks Ashok.

"No code change," you say. "But every query may get a new plan. Most get better and a few get worse. So the price is a careful test, before and after."

"And if we don't like the result?"

"Then we go back to 150 and look at those few."

```mermaid
mindmap
  root((Performance killers))
    Parameter sniffing
      Skewed values
      Plan reuse
      Random recompiles
    Implicit conversion
      ORM defaults
      Column side convert
      Seek becomes scan
    Non SARGable
      Functions on columns
      Leading wildcards
      Arithmetic on columns
    Statistics
      Ascending keys
      Small samples
      Correlated columns
    Memory grants
      Spills to tempdb
      Resource semaphore waits
    Wrong join
      Loops on big inputs
      Hash on tiny inputs
```

*Every branch shows up in the actual plan as a difference between estimated and actual rows, or as a warning.*

> **Mini-challenge:** pick the tool. (a) A query got slower for every caller after a compatibility upgrade. (b) A report is slow on some Mondays and fine on others. (c) A search scans although a perfect index exists. (d) A merchant admin search with six optional filters.
>
> <details><summary>Answer</summary>
>
> (a) A plan regression: automatic plan correction or a forced plan, then find what the new level changed. (b) Parameter sensitivity after a statistics update: check Query Store and the built values, then use PSP or an index. (c) Look for `CONVERT_IMPLICIT` on the column, or a function around it. (d) The optional-parameter pattern: OPPO where available. Otherwise `RECOMPILE`, or dynamic SQL built only with parameters.
>
> </details>

## Cross-engine comparison

**In plain English:** all three engines decide *how* to answer your query from an estimate. They differ in how much of that decision you can see and control.

**The everyday analogy:** three taxi firms. The first shows you the route, lets you fix a favourite one and switches back if a new route is slower (SQL Server). The second shows the route but takes no instructions, so you improve the map (PostgreSQL). The third has no route to show and charges by the mile. There, the cheap trip is the one that starts in the right area (Cosmos DB).

| Topic | Azure SQL / SQL Server | PostgreSQL | Cosmos DB for NoSQL |
|---|---|---|---|
| **Optimiser** | Cost-based, with a plan cache shared by all sessions | Cost-based; plans saved per session for prepared statements | Query engine over an automatic index; no plan choices for you to control |
| **See the plan** | Actual plan (`SET STATISTICS XML ON`), last actual plan, Query Store | `EXPLAIN (ANALYZE, BUFFERS)`, `auto_explain` | Query and index measures from the SDK; RU charge per request |
| **Parameter sensitivity** | Plan cache sniffing; PSP (160+), OPPO (SQL Server 2025) | Custom or generic plans after five runs; `plan_cache_mode` | Does not apply in the same way; cost depends on how many partitions are asked and index use |
| **Statistics** | Created and updated automatically; dynamic limit √(1,000 × rows) at compat 130+; 200-step histogram | `ANALYZE` by autovacuum (50 rows + 10% by default); most common values and histograms; extended statistics | None to manage; the index policy decides what is indexed |
| **History** | Query Store in the database | `pg_stat_statements` (running totals, no plans); Query Store on Azure flexible server (check the current docs) | Diagnostic logs and measures in Azure Monitor |
| **Controlling a plan** | Query Store hints, plan forcing, `OPTIMIZE FOR`, `RECOMPILE`, plan guides | Rewrite, statistics, indexes, `pg_hint_plan` extension, PostgreSQL 19 plan advice (check the current docs) | Rewrite the query, add composite indexes, include the partition key |
| **Automatic correction** | `FORCE_LAST_GOOD_PLAN` (on by default in Azure) | None in core | Does not apply |
| **Type mismatch trap** | `CONVERT_IMPLICIT` on the column turns a seek into a scan | A cast on the column (`col::text = $1`) blocks index use in the same way | Comparisons care about type: `"40017"` and `40017` are different values, and a filter with the wrong type matches nothing |

The lesson is the same for all three: **the engine's estimate drives its decision.** SQL Server gives you the best tools to see and control that decision. PostgreSQL gives you fewer controls, so you depend more on statistics and indexes.

"Then I'm lucky," says Vivek, who runs the carts on Cosmos DB. "No plans, no plan problems."

"No plan to read," you say. "But a query that asks every partition still does too much work, and you pay for it in request units. The 'plan' that you tune is the partition key and the index policy."

In every engine, **compare the estimate with the real result first**. In SQL Server, that is estimated and actual rows for each step. In PostgreSQL, it is the two `rows=` values.

In Cosmos DB, it is the number of documents read compared with the number returned. A big difference means the engine had the wrong picture.

## Scripts and Azure tuning

These scripts find costly queries, compare plans and check statistics.

> [!CAUTION]
> The scripts are examples. Test them on a copy that is not production first.

### 1. Top CPU queries from Query Store, last 24 hours

```sql
-- Which queries used the most CPU, and how many plans has each had?
SELECT TOP (20)
       q.query_id,
       qt.query_sql_text,
       COUNT(DISTINCT p.plan_id)                          AS plan_count,
       SUM(rs.count_executions)                            AS executions,
       SUM(rs.avg_cpu_time * rs.count_executions) / 1000.0 AS total_cpu_ms,
       MAX(rs.max_duration) / 1000.0                       AS max_duration_ms
FROM sys.query_store_query            AS q
JOIN sys.query_store_query_text       AS qt ON qt.query_text_id = q.query_text_id
JOIN sys.query_store_plan             AS p  ON p.query_id = q.query_id
JOIN sys.query_store_runtime_stats    AS rs ON rs.plan_id = p.plan_id
JOIN sys.query_store_runtime_stats_interval AS i
     ON i.runtime_stats_interval_id = rs.runtime_stats_interval_id
WHERE i.start_time >= DATEADD(hour, -24, SYSUTCDATETIME())
GROUP BY q.query_id, qt.query_sql_text
ORDER BY total_cpu_ms DESC;
```

A `plan_count` above 1 on a top query is your first clue for sniffing.

### 2. Per-plan comparison for one query

```sql
-- Same query, different plans: average CPU, duration and rows per plan
DECLARE @query_id bigint = 48213;

SELECT p.plan_id,
       p.is_forced_plan,
       p.last_compile_start_time,
       SUM(rs.count_executions)                  AS executions,
       AVG(rs.avg_cpu_time) / 1000.0             AS avg_cpu_ms,
       AVG(rs.avg_duration) / 1000.0             AS avg_duration_ms,
       AVG(rs.avg_rowcount)                      AS avg_rows,
       MAX(rs.stdev_duration) / 1000.0           AS stdev_duration_ms
FROM sys.query_store_plan          AS p
JOIN sys.query_store_runtime_stats AS rs ON rs.plan_id = p.plan_id
WHERE p.query_id = @query_id
GROUP BY p.plan_id, p.is_forced_plan, p.last_compile_start_time
ORDER BY p.last_compile_start_time;
```

A plan whose run time varies a lot (high standard deviation), or two plans that are each good in opposite cases, means parameter sensitivity.

### 3. What value was the cached plan compiled for?

```sql
-- Read ParameterCompiledValue from the cached plan XML
WITH XMLNAMESPACES (DEFAULT 'http://schemas.microsoft.com/sqlserver/2004/07/showplan')
SELECT TOP (10)
       qs.execution_count,
       qs.total_worker_time / 1000 AS total_cpu_ms,
       pr.n.value('@Column', 'nvarchar(128)')                 AS parameter_name,
       pr.n.value('@ParameterCompiledValue', 'nvarchar(200)') AS compiled_value,
       st.text
FROM sys.dm_exec_query_stats AS qs
CROSS APPLY sys.dm_exec_sql_text(qs.sql_handle)     AS st
CROSS APPLY sys.dm_exec_query_plan(qs.plan_handle)  AS qp
CROSS APPLY qp.query_plan.nodes('//ParameterList/ColumnReference') AS pr(n)
WHERE st.text LIKE N'%MerchantId%'
ORDER BY qs.total_worker_time DESC;
```

On Tuesday morning this returned `@merchantId` with a compiled value of `(40017)`.

### 4. Find implicit conversions in cached plans

```sql
-- Plans whose warnings say a conversion affects the seek plan
WITH XMLNAMESPACES (DEFAULT 'http://schemas.microsoft.com/sqlserver/2004/07/showplan')
SELECT TOP (20)
       qs.total_worker_time / 1000 AS total_cpu_ms,
       qs.execution_count,
       w.n.value('@Expression', 'nvarchar(400)') AS conversion,
       w.n.value('@ConvertIssue', 'nvarchar(60)') AS issue,
       st.text
FROM sys.dm_exec_query_stats AS qs
CROSS APPLY sys.dm_exec_sql_text(qs.sql_handle)    AS st
CROSS APPLY sys.dm_exec_query_plan(qs.plan_handle) AS qp
CROSS APPLY qp.query_plan.nodes('//Warnings/PlanAffectingConvert') AS w(n)
ORDER BY qs.total_worker_time DESC;
```

XML queries over the plan cache are expensive. Run this on a replica or at a quiet time, and limit it with `TOP`.

### 5. Statistics freshness and modification counters

```sql
SELECT OBJECT_NAME(s.object_id)  AS table_name,
       s.name                    AS stats_name,
       sp.last_updated,
       sp.rows,
       sp.rows_sampled,
       CAST(100.0 * sp.rows_sampled / NULLIF(sp.rows, 0) AS decimal(5,2)) AS sample_pct,
       sp.modification_counter,
       CAST(SQRT(1000.0 * sp.rows) AS bigint) AS dynamic_threshold
FROM sys.stats AS s
CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) AS sp
WHERE s.object_id IN (OBJECT_ID('dbo.Orders'), OBJECT_ID('dbo.OrderLines'))
ORDER BY sp.modification_counter DESC;

-- Look at the histogram for the merchant index
DBCC SHOW_STATISTICS ('dbo.Orders', 'IX_Orders_MerchantId_Status_CreatedAt')
    WITH HISTOGRAM;

-- A scheduled, sampled update that later auto-updates will keep using
UPDATE STATISTICS dbo.Orders IX_Orders_MerchantId_Status_CreatedAt
    WITH SAMPLE 10 PERCENT, PERSIST_SAMPLE_PERCENT = ON;
```

### 6. Compatibility level, PSP and Query Store hints

```sql
-- Check, then raise compatibility level (test with Query Store capturing first)
SELECT name, compatibility_level FROM sys.databases WHERE name = DB_NAME();
ALTER DATABASE CURRENT SET COMPATIBILITY_LEVEL = 160;

-- PSP is on by default at 160; confirm the database-scoped setting
SELECT name, value FROM sys.database_scoped_configurations
WHERE name = N'PARAMETER_SENSITIVE_PLAN_OPTIMIZATION';

-- See PSP variants and their parent query
SELECT v.parent_query_id, v.query_variant_query_id, v.dispatcher_plan_id
FROM sys.query_store_query_variant AS v;

-- Emergency hint without deployment, then remove it once PSP is verified
EXEC sys.sp_query_store_set_hints  @query_id = 48213, @query_hints = N'OPTION (RECOMPILE)';
SELECT query_id, query_hint_text FROM sys.query_store_query_hints;
EXEC sys.sp_query_store_clear_hints @query_id = 48213;
```

### 7. Automatic tuning state and recommendations

```sql
-- Desired vs actual state of each automatic tuning option
SELECT name, desired_state_desc, actual_state_desc, reason_desc
FROM sys.database_automatic_tuning_options;

-- What automatic plan correction did, and why
SELECT name,
       reason,
       score,
       JSON_VALUE(state, '$.currentValue')  AS current_state,
       JSON_VALUE(details, '$.implementationDetails.script') AS script,
       last_refresh
FROM sys.dm_db_tuning_recommendations
ORDER BY last_refresh DESC;

-- Make the setting explicit rather than inherited
ALTER DATABASE CURRENT SET AUTOMATIC_TUNING (FORCE_LAST_GOOD_PLAN = ON);

-- Query Store health: alert if it is not READ_WRITE
SELECT actual_state_desc, current_storage_size_mb, max_storage_size_mb, readonly_reason
FROM sys.database_query_store_options;
```

### 8. Typed parameters from .NET

```csharp
// EF Core: describe the real column so parameters match it
modelBuilder.Entity<Order>(e =>
{
    e.Property(o => o.OrderRef).IsUnicode(false).HasMaxLength(20);
    e.HasIndex(o => new { o.MerchantId, o.Status, o.CreatedAt })
     .IncludeProperties(o => new { o.OrderRef, o.TotalAmount });
});

// Tag queries so they're easy to find in Query Store and Extended Events
var open = await db.Orders
    .TagWith("checkout-search")
    .Where(o => o.MerchantId == merchantId && o.Status == OrderStatus.Open
                && o.CreatedAt >= since)
    .ToListAsync(ct);

// Raw ADO.NET: never AddWithValue for strings; set the type and length
var p = cmd.Parameters.Add("@OrderRef", SqlDbType.VarChar, 20);
p.Value = orderRef;
```

### 9. Azure Monitor: Query Store runtime statistics in Log Analytics

Use a diagnostic setting that sends the `QueryStoreRuntimeStatistics` category to a Log Analytics workspace. The category names are real; the column names below show only the general form, so check the current docs:

```kusto
AzureDiagnostics
| where Category == "QueryStoreRuntimeStatistics"
| where TimeGenerated > ago(24h)
| summarize total_cpu = sum(cpu_time_d), execs = sum(count_executions_d),
            plans = dcount(plan_id_d)
    by query_hash_s, bin(TimeGenerated, 15m)
| where plans > 1
| order by total_cpu desc
```

And CPU for the database from the CLI:

```bash
az monitor metrics list \
  --resource "/subscriptions/<sub>/resourceGroups/rg-shopscale-data/providers/Microsoft.Sql/servers/sql-shopscale/databases/orders" \
  --metric cpu_percent --interval PT5M --aggregation Maximum \
  --start-time 2026-12-01T06:00:00Z --end-time 2026-12-01T12:00:00Z -o table
```

### 10. PostgreSQL: plans, top statements and generic plans

```sql
-- The actual plan with buffers (PostgreSQL 18+ includes BUFFERS with ANALYZE by default)
EXPLAIN (ANALYZE, BUFFERS, SETTINGS)
SELECT entry_id, amount FROM ledger.entries
WHERE merchant_id = 40017 AND created_at >= now() - interval '1 day';

-- Top statements by total time
SELECT queryid, calls, round(total_exec_time) AS total_ms,
       round(mean_exec_time::numeric, 2) AS mean_ms, rows, left(query, 80) AS query
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 20;

-- Stop the switch to a generic plan for one role used by the API
ALTER ROLE ledger_api SET plan_cache_mode = force_custom_plan;

-- Fix estimates for correlated columns
CREATE STATISTICS st_entries_merchant_currency (dependencies, ndistinct, mcv)
    ON merchant_id, currency FROM ledger.entries;
ANALYZE ledger.entries;

-- Analyze this big table more often than the 10% default
ALTER TABLE ledger.entries SET (autovacuum_analyze_scale_factor = 0.01);
```

### 11. A PL/pgSQL helper to log slow plans in a session

```sql
-- auto_explain is usually set as a server parameter on Azure; this is the session form
LOAD 'auto_explain';
SET auto_explain.log_min_duration = '500ms';
SET auto_explain.log_analyze = on;
SET auto_explain.log_buffers = on;
SET auto_explain.log_nested_statements = on;  -- the queries inside DO are nested

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT merchant_id FROM (VALUES (40017), (88213)) AS m(merchant_id) LOOP
    PERFORM count(*) FROM ledger.entries
     WHERE merchant_id = r.merchant_id AND created_at >= now() - interval '1 day';
  END LOOP;
END $$;
```

### 12. Cosmos DB: read query and index metrics

```csharp
var options = new QueryRequestOptions
{
    PartitionKey = new PartitionKeyBuilder().Add("tenant-40017").Build(),
    PopulateIndexMetrics = true // diagnostic use only; it adds overhead
};
using var it = container.GetItemQueryIterator<CartSummary>(
    new QueryDefinition("SELECT * FROM c WHERE c.status = @s").WithParameter("@s", "open"),
    requestOptions: options);
while (it.HasMoreResults)
{
    var page = await it.ReadNextAsync();
    Console.WriteLine($"RU: {page.RequestCharge}");
    Console.WriteLine(page.IndexMetrics); // utilised and potential indexes
}
```

```mermaid
gantt
  title Month 2 remediation, Tuesday and the week after
  dateFormat HH:mm
  axisFormat %H:%M
  section Tuesday
  Query Store hint RECOMPILE on checkout search :done, h1, 12:10, 20m
  EF Core OrderRef mapping fix and deploy :done, h2, 13:00, 2h
  Sampled statistics update on Orders :done, h3, 22:00, 90m
  section Week after
  Compat level 160 test with Query Store capture :w1, 09:00, 4h
  Raise to 160 and verify PSP variants :w2, after w1, 2h
  Remove the RECOMPILE hint :w3, after w2, 30m
  Covering index for checkout search :w4, after w3, 3h
```

*The order mattered. First stop the damage without releasing code, then fix the type mismatch, then let the engine keep two plans and remove the hint.*

### Production checklist

"Which of these would have saved my coffee on the platform?" asks Kiran.

"Probably the second one," says Rahul. "With PSP, the florist and the giant each get their own plan."

- [ ] Query Store is `READ_WRITE` on every production database, with a size limit, a cleanup policy and an alert for any other state.
- [ ] The compatibility level is 160 or higher (after comparing Query Store before and after), so PSP optimization is available.
- [ ] `FORCE_LAST_GOOD_PLAN` is set on purpose, and forced plans are reviewed every three months.
- [ ] Every Query Store hint and forced plan has a ticket, an owner and a date to remove it.
- [ ] The top 20 queries by CPU have been read as **actual** plans in the last three months, and any 10-times estimate gap is explained.
- [ ] CI captures plans for important queries and fails on `PlanAffectingConvert` warnings.
- [ ] ORM mappings mark `varchar` columns as non-Unicode with lengths; `AddWithValue` is not allowed for strings.
- [ ] No functions on indexed columns in the conditions of busy queries; rewrites are on the code review checklist.
- [ ] Statistics on the largest, fastest-changing tables have an owner, a schedule and a saved sample rate.
- [ ] Busy queries are tagged (`TagWith` or comments) so Query Store and logs show them by name.
- [ ] Nobody runs `DBCC FREEPROCCACHE` in production as a fix; the runbook says to capture the plan first.
- [ ] PostgreSQL: `pg_stat_statements` is on, `auto_explain` logs plans slower than a limit, and big tables have their own `autovacuum_analyze_scale_factor` settings.

## War stories

These short stories show what went wrong elsewhere. Each one ends with a lesson you can reuse.

> **War story:** *The Monday-morning slowness.* A shop company had a report that was slow "some Mondays" and fine on others, for months. Restarting the service always fixed it. The weekly statistics job ran on Sunday night and cancelled the plan. Whichever store manager ran the report first on Monday decided its plan for the week. The usual cause was a large main store with 100 times the sales of a small corner shop. **Lesson:** "happens sometimes, and a restart fixes it" is the sign of a plan cache problem. Look in Query Store for several plans before you look anywhere else.

> **War story:** *The index that was not used.* An engineer added the perfect index for a customer search, released it, and saw the query still scanning. The plan showed `CONVERT_IMPLICIT` on the email column: the column was `varchar` and the driver sent `nvarchar`. Three people had reviewed the index and none had read the plan. **Lesson:** an index is only an idea; the actual plan is the test. Read the plan after every index change, and look first at the warnings on the `SELECT` step.

> **War story:** *Automatic correction, wrong group.* After a cloud migration, a team was very happy that automatic plan correction undid several slow-downs in the first week. One of those queries was a parameter-sensitive search. It then timed out every afternoon for their three largest tenants (customers). Query Store showed a forced plan with a time chart that looked like two separate lines. **Lesson:** automatic plan correction is for cases where one plan is better for everyone. When run times form two groups, the fix is PSP, a better index or a targeted hint, and the forced plan must be removed.

## Interview corner

These are short versions. The tier pages have full answers with follow-up questions. Tier 1 covers the basics of reading plans ([Interview bank · Tier 1](#db-interview-tier1)). Tier 2 covers parameter sniffing and statistics in depth ([Interview bank · Tier 2](#db-interview-tier2)). Tier 3 covers studying plans at billion-row scale ([Interview bank · Tier 3](#db-interview-tier3)).

**Q1. What's the difference between an estimated and an actual execution plan, and which do you trust?**

Both have the same steps. The actual plan also shows what really happened: actual rows and run counts for each step, memory used, spills and warnings. The saved plan in the DMVs is an estimated one.

To find a problem, I want the actual plan (or the last actual plan using `LAST_QUERY_PLAN_STATS`). I compare estimated and actual rows first, because the estimate drove every choice. Cost percentages are estimates, even in an actual plan.

**Q2. What is parameter sniffing, and how do you fix it?**

The optimiser builds a query with parameters using the first call's values, and saves that plan for every later call. With skewed data, a plan built for a giant value is wrong for small ones, or the other way round.

I prove it with Query Store (several plans, two groups of run times) and the plan's built values compared with run values. Then I work in this order:
1. Check whether an index can make one plan good for everyone.
2. Use engine features: PSP optimization at compatibility level 160 or higher, and OPPO in SQL Server 2025 for optional parameters.
3. Use Query Store hints for an urgent fix with no release.
4. Use `OPTIMIZE FOR` or `RECOMPILE` in code, knowing their costs.
5. Use plan guides only as a last resort.

**Q3. Why would an index seek turn into a scan with no change to the index?**

The usual cause is an implicit conversion on the column side: an `nvarchar` parameter against a `varchar` column, from an ORM default or `AddWithValue`. Type priority rules convert the column on every row, so with a SQL collation the plan scans.

Other causes are a newly added non-SARGable condition, or new statistics that make a scan look cheaper. The plan's warnings, and its Seek Predicates compared with Predicate, show which one it is.

**Q4. Nested loops, hash match or merge join: when does each win?**

Nested loops win when the outer input is small and the inner side is indexed. The cost grows with outer rows times seek cost, and the first rows come back fast. Hash match wins for large unsorted inputs with an equality join.

It needs a memory grant for the build side and spills if the estimate is too low. Merge wins for two large inputs already sorted on the join key. It is cheap, unless the optimiser had to add a sort for it.

When I see the wrong one, I do not add a join hint; I fix the estimate that caused it.

**Q5. Automatic plan correction is on. Why did a query still regress for some customers?**

Because it picks one plan per query. It sees that a new plan is worse than an old one and forces the old one. For a parameter-sensitive query, the forced plan is good for most callers and bad for a few.

In Query Store I would look for a forced plan with two groups of run times. Then I would use PSP, a covering index or a targeted hint, and remove the forcing.

## Check your understanding

**1. Nothing was deployed, yet the checkout search changed plans at 02:00. What triggered the recompile, and why did merchant 40017 get to choose?**

<details><summary>Answer</summary>

`dbo.Orders` had passed its statistics limit. The next query that needed that statistic was merchant 40017's reconciliation call. It triggered the update, which cancelled the saved plan, and the same call built the new plan with its own value.

</details>

**2. A key lookup's cost share in the actual plan is 2%. Can you ignore it?**

<details><summary>Answer</summary>

No. Cost percentages are estimates, even in an actual plan. Check Number of Executions and actual rows first: 612,000 lookups at "2%" was most of Tuesday's work.

</details>

**3. What happens if you copy the procedure's parameters into local variables "to fix sniffing"?**

<details><summary>Answer</summary>

The optimiser cannot see local variable values, so it estimates from the density vector: an average merchant. Everyone gets one weak plan, code review does not notice it, and merchants far from average still get bad service.

</details>

**4. A `varchar(20)` column, an `nvarchar` parameter and a SQL collation. Seek or scan, and what's the fix?**

<details><summary>Answer</summary>

Scan: the type priority rules convert the column on every row. Tell the ORM the column's real type (`IsUnicode(false)` and its length). For raw parameters, set `SqlDbType.VarChar` and the length.

</details>

**5. A busy transaction query with skewed equality filters runs on compatibility level 150. Which do you choose: a `RECOMPILE` hint or raising the level?**

<details><summary>Answer</summary>

Raise the level to 160 after a Query Store before-and-after test. Then PSP keeps a plan per row count range and still reuses plans. Use the hint only as a temporary fix during the incident, with a ticket to remove it.

</details>

**6. In PostgreSQL, why might call seven on a connection be slow when calls one to six were fast?**

<details><summary>Answer</summary>

After five custom plans, PostgreSQL may switch a prepared statement to a generic plan built for an average value. A skewed value that arrives later gets that generic plan. The targeted fix is `plan_cache_mode = force_custom_plan` for the API's role.

</details>

## Key takeaways

1. **Read the actual plan from right to left, and compare estimated and actual rows on every step.** The biggest difference is usually the main cause. Ignore cost percentages until the rows make sense.
2. **Seek or scan is about rows read and rows returned**, not about the step's name.
3. **Nested loops for few rows, hash for many unsorted rows, merge for many sorted rows.** A wrong join almost always comes from a wrong estimate.
4. **Parameter sniffing is reusing a plan on skewed data.** Prove it in Query Store. Then fix it in this order: better index, PSP (compatibility 160+), OPPO (SQL Server 2025), Query Store hints, `OPTIMIZE FOR` or `RECOMPILE`. Use plan guides last.
5. **The conversion must never happen on the column.** Tell the ORM the truth about `varchar` columns.
6. **Keep the column plain** in conditions; move the calculation to the parameter.
7. **Statistics drive estimates.** Know the dynamic limit, own the sample rate on big tables and watch always-increasing keys.
8. **Query Store is the flight recorder. Automatic plan correction fixes plan regressions, not parameter sensitivity.**
9. **PostgreSQL has the same killers.** Read `EXPLAIN (ANALYZE, BUFFERS)` from the inside out, watch generic plans, and fix related-column estimates with extended statistics.

## Next steps

- [Chapter 4 · Concurrency, isolation levels, locking and deadlocks](#db-concurrency)
- [Chapter 2 · Indexing mastery: clustered, non-clustered, covering and filtered](#db-indexing)
- [Interview bank · Tier 2, parameter sniffing, MVCC, partition keys and RU tuning](#db-interview-tier2)

## Sources

- Microsoft Learn: [Execution plan overview](https://learn.microsoft.com/sql/relational-databases/performance/execution-plans) and [Display an actual execution plan](https://learn.microsoft.com/sql/relational-databases/performance/display-an-actual-execution-plan)
- Microsoft Learn: [Showplan logical and physical operators reference](https://learn.microsoft.com/sql/relational-databases/showplan-logical-and-physical-operators-reference)
- Microsoft Learn: [Query processing architecture guide](https://learn.microsoft.com/sql/relational-databases/query-processing-architecture-guide), including parameter sensitivity and plan caching
- Microsoft Learn: [Parameter Sensitive Plan optimization](https://learn.microsoft.com/sql/relational-databases/performance/parameter-sensitive-plan-optimization)
- Microsoft Learn: [What's new in SQL Server 2025](https://learn.microsoft.com/sql/sql-server/what-s-new-in-sql-server-2025), for optional parameter plan optimization (OPPO)
- Microsoft Learn: [Query Store hints](https://learn.microsoft.com/sql/relational-databases/performance/query-store-hints) and [Monitor performance by using the Query Store](https://learn.microsoft.com/sql/relational-databases/performance/monitoring-performance-by-using-the-query-store)
- Microsoft Learn: [Automatic tuning](https://learn.microsoft.com/sql/relational-databases/automatic-tuning/automatic-tuning) and the SQL Server blog post on [additional controls for automatic plan correction](https://techcommunity.microsoft.com/blog/sqlserver/two-additional-controls-with-automatic-plan-correction-enabled/4539771)
- Microsoft Learn: [Statistics](https://learn.microsoft.com/sql/relational-databases/statistics/statistics), [sys.dm_db_stats_properties](https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-views/sys-dm-db-stats-properties-transact-sql) and [Cardinality estimation](https://learn.microsoft.com/sql/relational-databases/performance/cardinality-estimation-sql-server)
- Microsoft Learn: [Data type precedence](https://learn.microsoft.com/sql/t-sql/data-types/data-type-precedence-transact-sql) and [Intelligent query processing](https://learn.microsoft.com/sql/relational-databases/performance/intelligent-query-processing)
- Microsoft Learn: [Plan guides](https://learn.microsoft.com/sql/relational-databases/performance/plan-guides) and [Query hints](https://learn.microsoft.com/sql/t-sql/queries/hints-transact-sql-query)
- Microsoft Learn: [EF Core value conversions and column types](https://learn.microsoft.com/ef/core/modeling/entity-properties) and [What's new in EF Core 10](https://learn.microsoft.com/ef/core/what-is-new/ef-core-10.0/whatsnew)
- PostgreSQL documentation: [Using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html), [Statistics used by the planner](https://www.postgresql.org/docs/current/planner-stats.html), [pg_stat_statements](https://www.postgresql.org/docs/current/pgstatstatements.html), [auto_explain](https://www.postgresql.org/docs/current/auto-explain.html) and [plan_cache_mode](https://www.postgresql.org/docs/current/runtime-config-query.html)
- PostgreSQL: [PostgreSQL 18 released](https://www.postgresql.org/about/news/postgresql-18-released-3142/) and [PostgreSQL 19 released](https://www.postgresql.org/about/news/postgresql-19-released-3449/)
- Azure Cosmos DB docs: [Query metrics](https://learn.microsoft.com/azure/cosmos-db/nosql/query-metrics) and [Index metrics](https://learn.microsoft.com/azure/cosmos-db/nosql/index-metrics)
- Books and posts: Grant Fritchey, *SQL Server Execution Plans* (Redgate, free e-book). Markus Winand, *Use The Index, Luke*. Alex Petrov, *Database Internals* (O'Reilly, 2019). Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017). Also Brent Ozar's and Erik Darling's posts on parameter sniffing, in general terms
