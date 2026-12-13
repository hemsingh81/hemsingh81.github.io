---
title: Chapter 3 · Reading execution plans and killing performance killers
track: Databases in Depth
date: 2026-12-02
summary: How to read an actual execution plan operator by operator, why nested loops, hash match and merge joins win in different places, how parameter sniffing took ShopScale's checkout to 100% CPU and which fixes help most (PSP optimization, OPPO, Query Store hints, OPTIMIZE FOR and RECOMPILE, plan guides last), how implicit conversions, non-SARGable predicates and stale statistics hide in plain sight, how Query Store and automatic plan correction work, and how PostgreSQL's EXPLAIN compares.
---

## In short

An **execution plan** is the recipe the database chose to answer your query. The SQL you write says *what* you want. The plan says *how* the engine will get it: which index to open, in what order to visit tables, how to join them, whether to sort, and how much memory to ask for. Two queries with identical text can run with completely different plans, and the difference can be 15 milliseconds or 30 seconds.

Most production performance problems aren't exotic. They come from a short list of **performance killers**, and every one of them is visible in the plan if you know where to look:

1. **Parameter sniffing.** The engine compiles a plan using the parameter values of the *first* call and reuses it for every later call. If the first caller was unusual (a merchant with 40 million orders), every normal caller inherits a plan built for a giant.
2. **Implicit conversions.** The parameter's data type doesn't match the column's, so the engine must convert every row before comparing. An index seek quietly becomes a scan.
3. **Non-SARGable predicates.** A function wrapped around a column (`YEAR(OrderDate) = 2026`, `ISNULL(Status, 0) = 1`) stops the engine from seeking into the index.
4. **Stale or thin statistics.** The optimiser estimates row counts from a histogram. When the histogram is out of date or too coarse, estimates are wrong, and every downstream choice (join type, memory grant, parallelism) is wrong with them.
5. **The wrong join for the row counts.** Nested loops are brilliant for 50 rows and ruinous for 5 million. Hash joins are the reverse.

The tools that catch them:

- The **actual** execution plan, read right to left, with **estimated vs actual rows** compared on every operator.
- **Query Store**, the flight recorder that keeps every query's plans and runtime statistics over time.
- **Automatic plan correction**, which in Azure SQL Database defaults to `FORCE_LAST_GOOD_PLAN = ON` and reverts a plan that regressed.
- For PostgreSQL, `EXPLAIN (ANALYZE, BUFFERS)` and `pg_stat_statements`.

And the parameter-sniffing fixes, ranked by how much they help with the least risk:

| Rank | Fix | Where | Why it ranks here |
|---|---|---|---|
| 1 | **PSP optimization** | Compatibility level 160 or higher | The engine keeps several plans for one query, chosen by parameter value. No code change. |
| 2 | **OPPO** | SQL Server 2025 (and Azure SQL, check the current docs) | Fixes the "optional parameter" `(@p IS NULL OR col = @p)` pattern automatically. |
| 3 | **Query Store hints** | Azure SQL Database, Azure SQL Managed Instance, SQL Server 2022 and later | Attach `RECOMPILE`, `OPTIMIZE FOR` or `MAXDOP` to one query without a deployment. |
| 4 | **`OPTIMIZE FOR` / `RECOMPILE` in code** | Everywhere | Precise, but you pay in compile CPU or in a plan that's average for everyone. |
| 5 | **Plan guides** | Everywhere | Brittle: they must match statement text exactly. A last resort. |

But the best fix is the one that removes the reason for two plans: an index that serves both the small merchant and the giant one well.

> 🔗 **Deep dive:** this chapter assumes you know how B+ tree indexes are laid out and why a key lookup costs a random read. That's [Chapter 2 · Indexing mastery](#db-indexing), and the storage side is [Chapter 1](#db-storage-internals). If B-trees are new to you, start with [B-trees: the library card catalogue](#sd-storage-engines/h-7-b-trees-the-library-card-catalogue) in the System Design track.

## The production database crisis

### Month 2, Tuesday 07:12: the page

07:12 on a grey Tuesday. **Rukmini Oak** is on a station platform, coffee in hand, when her phone buzzes twice and then won't stop. She reads the first alert, turns round, and walks home faster than the train would have taken her to the office. On the way she types one line into the incident channel: "Nothing deployed overnight. So what changed?"

Here's what the page said. ShopScale's checkout p95 latency has gone from 180 ms to 30 seconds. The Azure SQL Database that holds `dbo.Orders` and `dbo.OrderLines` is at **100% CPU**, and has been since 07:00, when the morning shopping traffic arrived. Nothing was deployed overnight. No configuration changed. The application servers are idle, waiting on the database.

She opens the Azure portal's **Query Performance Insight** blade. One query is eating most of the CPU: the **checkout search**, which **Vasant Purohit**'s team owns. Every checkout calls it once to find the merchant's open orders for the shopper, so it can merge a returning shopper's pending items and check reserved stock. It runs about 4,000 times a minute.

Vasant is on the bridge call at 07:20. "That query hasn't changed in three weeks," he says. "It was 9 milliseconds yesterday."

He's right. The text hasn't changed. The **plan** has.

### What happened at 02:00

The investigation later reconstructs the night:

```mermaid
timeline
  title Month 2, Tuesday, the checkout search incident
  section Overnight
    02.00 : Merchant 40017 nightly reconciliation calls the checkout search
    02.00 : Statistics on dbo.Orders auto-update and invalidate the cached plan
    02.00 : The plan recompiles with merchantId 40017 and gets cached
  section Morning
    07.00 : Shopping traffic arrives and 4,000 searches a minute reuse the giant plan
    07.12 : CPU at 100 percent and Rukmini is paged
    08.05 : Automatic plan correction forces the previous plan and CPU drops
  section Late morning
    11.00 : Merchant 40017 starts a flash promotion
    11.02 : Its checkouts take 30 seconds on the forced small-merchant plan
    11.30 : Gangadhar reads the actual plans side by side
    12.10 : A Query Store hint stabilises both populations
  section Afternoon
    15.00 : An EF Core mapping fix removes an implicit conversion
    15.20 : CPU settles at 38 percent
```

*Nothing was deployed. A single unusual caller at 02:00 decided how the whole morning would run.*

ShopScale has about 180 million rows in `dbo.Orders` by month 2, and about 900 million in `dbo.OrderLines`, mostly because several large merchants brought years of order history with them when they moved onto the platform in month 1. The rows are not spread evenly. **Merchant 40017**, a large electronics retailer, owns roughly 41 million of those orders, close to a quarter of the table. The median merchant has about 2,000.

At 02:00 every night, merchant 40017's reconciliation job calls the same checkout search API for each of its fulfilment centres. On Tuesday, the first of those calls arrived seconds after SQL Server had decided that the statistics on `dbo.Orders` were stale enough to refresh. Refreshed statistics invalidate the cached plans that depend on them, so the next call has to compile a new plan. That next call was merchant 40017's.

The optimiser did exactly what it should for merchant 40017. It estimated about 600,000 matching open orders, decided that seeking into an index 600,000 times would be slower than reading the whole thing, and chose a **parallel scan** of `dbo.Orders`, a **hash join** to `dbo.OrderLines` and a **hash aggregate**, with a generous memory grant. For merchant 40017, that's a good plan.

Then it cached the plan. At 07:00, a florist with 14 open orders asked the same question, and got the plan built for a giant: a parallel scan across hundreds of millions of rows to find 14. Four thousand times a minute.

> **Aha!** Parameter sniffing isn't a bug. It's the feature that makes plan caching work: compile once using real values, reuse many times. It turns into a problem only when the data is **skewed**, so that different values deserve different plans. ShopScale's data is extremely skewed, because marketplaces always are.

### 08:05: the fix that wasn't

At 08:05 CPU suddenly drops to 35%. Rukmini didn't do anything. **Automatic plan correction**, on by default in Azure SQL Database, had noticed that the query's new plan used far more CPU per execution than the plan it replaced, and **forced** the previous plan: the small-merchant plan, with an index seek, key lookups and nested loops.

Everyone relaxes. **Prakash Bhandari**, the CTO, posts "nice work, team" in the incident channel.

At 11:00 merchant 40017 starts a flash promotion. Its shoppers hit checkout, and every checkout search for 40017 now runs the forced small-merchant plan: an index seek that returns 600,000 rows, then 600,000 **key lookups** into the clustered index, then 2.4 million nested-loop seeks into `dbo.OrderLines`. Each one takes about 30 seconds. The application's 30-second command timeout fires, carts fail, and merchant 40017's account manager calls Prakash directly.

Now the incident has two victims, and each plan is perfect for one of them.

### 11:30: Gangadhar reads the plans

**Gangadhar Shenoy**, the senior DBA, joins the bridge with two **actual** execution plans captured from Query Store and a lightweight profiling session: one for the florist, one for merchant 40017, both running the forced plan.

He doesn't look at the cost percentages first. He looks at the thin and thick arrows, and at two numbers on every operator: **estimated rows** and **actual rows**.

```mermaid
pie title Database CPU by query at 07.30, illustrative
  "Checkout search on the giant-merchant plan" : 61
  "Payment callback lookup by OrderRef" : 22
  "My order history" : 7
  "Everything else" : 10
```

*The second slice is a separate problem that the first one was hiding.*

What he finds:

1. **The checkout search is parameter-sensitive.** For the florist, estimated 9 rows, actual 14. For merchant 40017 on the same plan, estimated 9, actual 612,000. Every operator to the left of that seek is sized for 9 rows.
2. **The payment callback query has a yellow warning triangle.** The plan shows `CONVERT_IMPLICIT(nvarchar(20), [o].[OrderRef], 0)` on the **column**, and an **index scan** of `IX_Orders_OrderRef` instead of a seek. It reads all 180 million index rows to find one order. It had been doing that since Vasant's team moved the callback handler from hand-written SQL to EF Core a week earlier. At normal load it was a slow 400 ms query that nobody had noticed; at peak it was 22% of the server.
3. **The statistics are thin.** The histogram on `IX_Orders_MerchantId_Status_CreatedAt` was built from a small sample, and every order created since the last update sits beyond its last step. For merchant 40017's flash sale the optimiser estimated about 9,000 recent rows when there were over 600,000, so even the giant plan's memory grant was too small and its hash join **spilled to tempdb**.

### Why it isn't Vasant's fault

**You** run the incident review. You open it the way a good review opens: "Vasant's query was correct. The ORM's defaults and the database's defaults allowed every part of this."

- **EF Core maps a .NET `string` to `nvarchar` by convention.** The `OrderRef` column had been created as `varchar(20)` by an old script, before the team used EF Core migrations. Nobody told the model, so the model sent the parameter as `nvarchar`. That is how a type mismatch gets into a codebase written by careful people.
- **The database was still at compatibility level 150**, because it had been imported from an older SQL Server and nobody raised it. **PSP optimization**, which exists to keep separate plans for skewed values, needs level 160 or higher. It was switched off by omission.
- **Automatic plan correction did its job.** It detected a regression and reverted it. But it chooses one plan per query, and this query needed two.
- **Nobody owned the statistics.** Auto-update was on, with default sampling, and that was the whole strategy.

The design goals for the rest of month 2:

> **What Prakash wants written down:** checkout under 300 ms at p95 for every merchant, from the florist to merchant 40017, with no plan flip able to break it; and a way to see the next performance killer coming before it pages Rukmini at 07:12.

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

*The triage path Gangadhar followed, and the one this chapter teaches.*

## Storage engine and core mechanics

### From SQL text to a cached plan

**In plain English:** the database doesn't run your SQL directly. It first works out a step-by-step method for answering it, which is the plan, and then keeps that method so it doesn't have to work it out again next time.

**The everyday analogy:** a query optimiser is a **satnav**. You give it a destination (the result set). It knows the road network (tables, indexes, statistics) and estimates the traffic on every road (row counts). It picks the route with the lowest estimated cost and saves it, so the next driver going to the same place doesn't have to wait for a new route. The satnav is only as good as its traffic data, and it doesn't re-route when a road it thought was empty turns out to be jammed. Where the analogy breaks: a satnav plans a fresh route from each driver's own street. A cached plan is handed to every later driver, wherever they're starting from.

In SQL Server and Azure SQL, a query goes through these stages:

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

*The optimiser runs only on a cache miss. Everything about parameter sniffing follows from that one diamond.*

A few mechanics matter for everything that follows:

- **Cost-based.** The optimiser gives each candidate plan a **cost** built from estimated CPU and IO. That cost is a model, not a measurement.
- **Estimates drive everything.** The estimated rows leaving each operator (its **cardinality**) decide the join type, join order, parallelism and the **memory grant**. One wrong estimate poisons every decision above it.
- **Plans are cached by query text and settings.** A parameterised query produces one plan, reused for every value. That's why 4,000 executions a minute are cheap.
- **Plans are invalidated** when the schema changes, when statistics they used are updated, when the plan is evicted under memory pressure, on a failover or restart, and when someone runs `DBCC FREEPROCCACHE` or `sp_recompile`. Each invalidation is a new chance for a different parameter value to be sniffed.

> **Aha!** ShopScale's incident started with a *good* event: statistics got refreshed. Fresh statistics invalidated the plan, and the recompile happened to see merchant 40017's value first. Refreshing statistics doesn't only change estimates. It reshuffles which caller gets to choose the plan.

#### One query's life, Monday to Tuesday

The checkout search through the plan cache's eyes. Times before 02:00 are illustrative:

| When | What happens | Cache | Whose values built the plan |
|---|---|---|---|
| Monday 15:00 | Compiled after a routine statistics update | Miss, compile | A typical merchant's |
| Monday 15:00 to Tuesday 02:00 | Millions of executions reuse it | Hit | Nobody new |
| Monday night | Inserts push `dbo.Orders` past its statistics threshold | No change yet | The statistic is only *marked* stale |
| Tuesday 02:00 | Merchant 40017's job needs the statistic, which updates and invalidates the plan | Miss, compile | Merchant 40017's |
| Tuesday 07:00 | 4,000 calls a minute arrive | Hit | They all inherit 40017's plan |

Nothing in that table is a fault. Each row is the engine doing what it was designed to do.

> **Boundary check:** the plan cache lives in memory on one replica. It doesn't survive a restart, a failover or an Azure SQL scale operation, readable secondaries keep their own, and plans are keyed by text **and** `SET` options. The same statement from two clients with different `SET` options holds two plans.

**Edge cases and exceptions:**

- **"Fast in SSMS, slow in the app."** SSMS turns `ARITHABORT` on by default and most drivers don't, so your test compiles a fresh plan with your own value and looks fine. Read the app's plan from Query Store instead of trusting a rerun.
- **Literal values instead of parameters.** Each distinct literal gets its own plan, and thousands of single-use plans crowd the cache. Parameterise in the app; the ad hoc workload settings only soften the memory cost.
- **After a scale-up, the cache starts empty.** The first caller of every query after Prakash's tier change gets the deciding vote. Query Store remembers the old plans; the plan cache doesn't.

### Estimated plans, actual plans and live plans

**In plain English:** an estimated plan is what the engine *intends* to do. An actual plan is the same thing with a record of what really happened attached. A live plan is that record while it's still being written.

**The everyday analogy:** a builder's quote and the final invoice. The quote lists the jobs with guessed hours; the invoice lists the same jobs with the hours actually worked and the surprise skip hire. Where the analogy breaks: an invoice's totals are real. An actual plan's cost percentages are still the quote's guesses.

There are three kinds of plan:

| Plan | What it contains | How you get it | Use it for |
|---|---|---|---|
| **Estimated** | The chosen operators with **estimated** rows and costs. Nothing has run. | "Display estimated execution plan", `SET SHOWPLAN_XML ON`, or the cached plan from `sys.dm_exec_query_plan` | Checking a plan shape safely before running something expensive |
| **Actual** | The same plan plus **actual** rows, executions, elapsed and CPU time per operator, memory grant used, spills and warnings | "Include actual execution plan", `SET STATISTICS XML ON`, Extended Events, or the last actual plan (below) | Diagnosis. This is the one you read. |
| **Live** | Actual counters updating while the query runs | Live Query Statistics, `sys.dm_exec_query_profiles` | A query that never finishes |

The cached plan in `sys.dm_exec_query_plan` is an **estimated** plan, even though it's the one that ran. It shows you what the optimiser *thought*, not what happened. To see the actual row counts for a production query you can't rerun, use the **last actual plan**: turn on the `LAST_QUERY_PLAN_STATS` database-scoped configuration and query `sys.dm_exec_query_plan_stats`. It relies on lightweight query profiling, which is on by default in modern versions; measure the overhead before you leave it on everywhere, and check the current docs for your version.

> **Watch out!** The **cost percentages** in a plan ("Clustered Index Scan, 87%") are **estimated** costs, even in an actual plan. If the estimates are wrong, the percentages point you at the wrong operator. Gangadhar's first rule: ignore the percentages until the row counts make sense.

At 11:30 that rule mattered. The cached (estimated) plan for merchant 40017 said 9 rows on the seek and gave the key lookup a tiny cost share. The actual plan showed 612,000 rows and 612,000 lookup executions. Only the second told the truth, and only because Gangadhar compared rows before percentages.

> **Boundary check:** an actual plan means *running* the query, side effects and all. The actual plan of an `UPDATE` updates the rows. For a write you can't repeat, use the last actual plan, or run it on a copy inside a transaction you roll back.

**Edge cases and exceptions:**

- **The query never finishes.** There's no actual plan until it does. Use the live plan, or `sys.dm_exec_query_profiles`, and look for the operator whose row count keeps climbing.
- **The last actual plan is the last caller's.** If the florist ran last, you see 14 rows and conclude all is well. Capture the bad population's execution deliberately.
- **Full profiling costs CPU.** Collecting actual plans for every session on a busy server is measurable overhead; capture targeted queries, then switch it off.

### How to read an actual plan

**In plain English:** a plan is a tree of small steps. Rows start at the leaves, which read tables and indexes, and flow towards the root, which hands them to you. Reading a plan means following the rows and checking at each step whether the engine guessed their number correctly.

**The everyday analogy:** a restaurant kitchen drawn from the pass backwards. On the right are the store cupboards (index reads); in the middle, the stations that combine ingredients (joins, aggregates); on the left, the pass where plates leave (`SELECT`). Arrow thickness is how laden the trolleys are. Where the analogy breaks: under nested loops the inner station is re-run for every single plate, like a chef walking to the cupboard once per order.

Read a graphical plan **right to left, top to bottom**. Data starts at the operators on the far right (the ones that touch tables and indexes) and flows left through joins, aggregates and sorts to the `SELECT` on the far left. The **arrows** carry rows, and their thickness shows how many: a fat arrow is a lot of rows.

Here is the shape of the checkout search plan the florist should get, read the way the data flows:

```mermaid
flowchart RL
  Seek["Index Seek<br/>IX_Orders_MerchantId_Status_CreatedAt<br/>est 9, actual 14"] --> NL1["Nested Loops<br/>inner join"]
  Look["Key Lookup<br/>PK_Orders clustered<br/>14 executions"] --> NL1
  NL1 --> NL2["Nested Loops<br/>inner join"]
  Seek2["Index Seek<br/>IX_OrderLines_OrderId<br/>14 executions"] --> NL2
  NL2 --> Agg["Stream Aggregate<br/>group by OrderId"]
  Agg --> Sel["SELECT<br/>14 rows"]
```

*The data flows from right to left. Each seek on the right runs once per row that reaches its join.*

Now read each operator with four questions:

1. **Estimated vs actual rows.** Hover over the operator, or look at the "Actual Number of Rows for All Executions" and "Estimated Number of Rows Per Execution" properties. A gap of 10 times or more is a lead. A gap of 100 times or more is usually the root cause. Watch the **per execution** wording: an inner-side seek under nested loops estimates rows *per execution*, so compare it with actual rows divided by **Number of Executions**.
2. **How many times did it run?** "Number of Executions" on the inner side of a nested loop equals the number of rows from the outer side. A key lookup that ran 612,000 times is 612,000 random page reads.
3. **Seek or scan, and with what predicate?** Look at the **Seek Predicates** (the part of the filter the index can navigate to) and the **Predicate** (a residual filter applied to every row the seek or scan returns). A seek with a weak seek predicate and a strong residual predicate is a scan in disguise.
4. **Any warnings?** A yellow triangle or red exclamation on an operator, or on the `SELECT` operator, means: implicit conversion affecting cardinality or seek plans, spill to tempdb, missing join predicate, excessive or insufficient memory grant, or no statistics.

#### Worked example: the four questions on the forced plan

Gangadhar's 11:30 reading of the same forced plan for two callers:

| Question | Florist | Merchant 40017 |
|---|---|---|
| Estimated vs actual rows on the seek | 9 vs 14: fine | 9 vs 612,000: a 68,000-times gap |
| Executions of the key lookup | 14 | 612,000 random reads into `PK_Orders` |
| Seek or scan, which predicate? | Seek on `MerchantId` and `Status` | The same seek, returning a quarter of the table's open orders |
| Warnings | None | None |

The last row is the lesson. A plan can be catastrophic with no warning triangle at all; the danger was only in the row counts.

> **Boundary check:** a plan shows what the engine did, not why it waited. A query blocked on a lock for 20 seconds shows a neat plan with small row counts. Elapsed time far above CPU time is the clue; the waits in Query Store, or `WaitStats` in the actual plan, are the answer.

**Edge cases and exceptions:**

- **Parallel plans sum the threads.** Actual rows are totals across threads; open the per-thread breakdown, because one thread doing all the work is a skew problem, not a parallel plan.
- **Fixed guesses.** Multi-statement table-valued functions and table variables were long estimated at a fixed small number of rows. Newer compatibility levels add interleaved execution and deferred compilation; check the current docs, and distrust any estimate of exactly 1 or 100.
- **Elapsed time per operator.** Row-mode operators report time including their children; batch-mode operators report their own. Don't subtract blindly.

> **Mini-challenge:** an inner-side seek shows *Estimated Number of Rows Per Execution* 1, *Number of Executions* 50,000 and *Actual Number of Rows for All Executions* 50,000. Is the estimate wrong?
>
> <details><summary>Answer</summary>
>
> No. One row per execution times 50,000 executions is 50,000. The seek itself was estimated perfectly. The question to ask is one operator to the right: did the optimiser expect 50,000 rows on the outer side? If it expected 9, the join choice was wrong even though this seek was right.
>
> </details>

#### Seek vs scan

This is the most misunderstood pair in SQL Server.

- An **index seek** navigates the B+ tree from the root to the first matching leaf, then reads forward along the leaf level until the range ends. It's the index at the back of a book: go straight to "Parameter sniffing, page 212".
- An **index scan** reads the leaf level from one end to the other (possibly with a residual predicate). It's reading the book cover to cover.

Neither is good or bad on its own. What matters is **rows read vs rows returned**: compare **Actual Rows Read** with **Actual Number of Rows** in the actual plan. If an operator read 180 million rows to return 1, you've found a performance killer.

> **Interview tip:** when asked "is a scan always bad?", answer with the ratio: "It depends on rows read against rows returned, and on the size of the object. A scan of a small table is fine. A seek that returns most of the table is worse than a scan. I look at Actual Rows Read." That answer separates people who've read plans from people who've read blog titles.

#### The operators to watch

| Operator | What it does | When it's a warning sign |
|---|---|---|
| **Index Seek / Clustered Index Seek** | B+ tree navigation to a range | Residual predicate filters away most rows; huge number of executions under nested loops |
| **Index Scan / Clustered Index Scan / Table Scan** | Reads the whole leaf level or heap | Large table, few rows returned; often caused by implicit conversion or a non-SARGable predicate |
| **Key Lookup / RID Lookup** | Fetches missing columns from the clustered index or heap, one row at a time | Thousands of executions. Fix with a covering index ([Chapter 2](#db-indexing)) |
| **Nested Loops** | For each outer row, probe the inner input | Outer input much bigger than estimated |
| **Hash Match** (join or aggregate) | Builds a hash table in memory from one input, probes with the other | Spill warning; huge memory grant; used for tiny inputs because of a bad estimate |
| **Merge Join** | Walks two inputs sorted on the join key | An explicit **Sort** was added just to feed it; many-to-many merge with a worktable |
| **Sort** | Orders rows; needs a memory grant | Spill warning; sorting millions of rows to return the top 50 |
| **Spool** (Table, Index, Row Count) | Caches intermediate rows in tempdb to replay them | **Eager index spool**: the optimiser building a temporary index because a real one is missing |
| **Parallelism** (Gather, Repartition, Distribute Streams) | Moves rows between threads | Parallel plan for a query that returns 14 rows; skewed threads in the actual plan |
| **Compute Scalar** with `CONVERT_IMPLICIT` | Converts a value's data type | Conversion applied to a **column** in a predicate |
| **Adaptive Join** | Chooses hash or nested loops at runtime from a row threshold | Usually good; check which branch actually ran |
| **Filter** | Applies a predicate after other operators | A filter late in the plan that removes most rows that were expensive to produce |

#### Memory grants and spills

Hash joins, hash aggregates and sorts need workspace memory. The engine reserves a **memory grant** before the query starts, sized from the **estimated** rows and row width. It can't grow the grant halfway through. If the estimate was too low, the operator runs out of memory and **spills** the overflow to tempdb, which is many times slower than memory. If the estimate was too high, the query hogs memory it never uses, and other queries queue for their grants (the `RESOURCE_SEMAPHORE` wait type).

**Memory grant feedback** adjusts the grant on later executions based on what the query really used. It started with batch mode and was extended to row mode, and newer compatibility levels add percentile-based and persisted feedback so it doesn't oscillate or forget after a failover. Check the current docs for exactly which compatibility level enables which part. Feedback helps a repeated query converge; it can't help a query whose parameter values swing between 14 rows and 612,000 rows, because each execution teaches it the opposite lesson.

> **Try this yourself:** in a test database, run a query with a hash join twice, the first time with a deliberately stale statistic (load rows without updating statistics, and use `OPTION (RECOMPILE)` to force a fresh estimate). In the actual plan, find the **spill** warning on the Hash Match and the **Granted Memory** and **Used Memory** values on the `SELECT` operator's **MemoryGrantInfo** property.

### Joins: nested loops, hash match and merge

**In plain English:** a join pairs rows from two inputs. The engine has three physical ways to do it, and which one is right depends almost entirely on how many rows arrive and whether they're already sorted.

Three physical join algorithms answer the same logical question ("match these rows to those rows"), and each wins in a different place. **The everyday analogy:** think of three ways to find which of your 30 guests are on a 10,000-name allergy list:

- **Nested loops:** for each guest, look them up in the list's alphabetical index. Thirty quick lookups. Brilliant for 30 guests, terrible for 3 million.
- **Hash match:** copy the guest list onto index cards in labelled boxes by first letter (the **build** input), then read the 10,000-name list once and check each name against its box (the **probe** input). Costs setup time and table space, but scales linearly.
- **Merge:** if both lists are already in alphabetical order, walk down both at the same time with a finger on each. The cheapest of all, if someone already sorted them.

Where the analogy breaks: you'd count the guests before choosing a method. The optimiser chooses from an *estimate* of the count, and never looks up from the plan to check.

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

*A simplified version of the choice the optimiser makes. It uses estimated rows, so a wrong estimate picks the wrong branch.*

| | Nested loops | Hash match | Merge join |
|---|---|---|---|
| **Best when** | Small outer input, indexed inner input | Large, unsorted inputs; no useful index | Both inputs large and already sorted on the join key |
| **Cost grows with** | Outer rows × cost of one inner seek | Size of both inputs, once each | Size of both inputs, once each |
| **Memory** | Almost none | Grant for the build side; spills if too small | Little, unless a Sort is added or it's many-to-many |
| **Blocking?** | No; streams the first rows quickly | Build phase blocks until complete | No, streams |
| **Join types** | Any, including inequality joins | Equality joins only | Equality joins (at least one equality key) |
| **Typical failure** | Outer side estimated 9, actually 612,000 | Tiny inputs but big grant; spill from underestimate | An expensive Sort added to feed it |

The **Adaptive Join** operator (batch mode only) defers the choice until runtime: if the row count stays under a threshold, it switches from hash to nested loops. That makes it a partial cure for sniffing on joins. Batch mode on rowstore has eligibility rules, so check the current docs.

#### Worked example: the crossover in page reads

Illustrative, assuming about 4 page reads per seek and lookup, and that the open orders for one merchant sit in a contiguous range:

| Merchant | Open orders | Nested loops (seek, lookup, inner seek) | Hash join (scan the ranges once) |
|---|---|---|---|
| Florist | 14 | About 170 reads, a millisecond or two | Tens of thousands of reads, plus a memory grant |
| Mid-sized shop | 30,000 | About 360,000 reads, mostly random | Similar order of magnitude, mostly sequential |
| Merchant 40017 | 612,000 | About 7 million random reads | Far fewer, sequential, parallel-friendly |

Nested loops grow with the outer rows; hash grows with the size of the inputs. Somewhere in the middle the lines cross, and where depends on hardware, caching and indexes.

> **Boundary check:** don't fix a wrong join with a join hint. A hint written in the `FROM` clause (`INNER LOOP JOIN`) also fixes the join order for the whole query, so it can repair one join and wreck three others. Fix the estimate that chose it.

**Edge cases and exceptions:**

- **Inequality joins** (`o.CreatedAt BETWEEN p.StartsAt AND p.EndsAt`) can't use hash or merge. A big range join is nested loops or nothing, so index the inner side well.
- **The wrong build side.** A hash join builds from the input it *thinks* is smaller. If the estimate is backwards, it builds a table from the big input and spills.
- **Prefetch softens nested loops.** Plans can issue read-ahead for the inner side (look for the prefetch properties on the join). It helps with cold pages, but 612,000 lookups are still 612,000 lookups.

> **Mini-challenge:** the florist's plan is seek, key lookup and nested loops into `OrderLines`. Merchant 40017's plan is a parallel scan with a hash join. For a merchant with 30,000 open orders, which plan is better, and why can't a single cached plan know?
>
> <details><summary>Answer</summary>
>
> Probably neither is ideal: 30,000 key lookups plus 120,000 inner seeks is a lot of random IO, but a parallel scan of 180 million rows to find 30,000 is also wasteful. The best plan depends on where the crossover sits for this hardware and these indexes, and that crossover is a *value-dependent* decision. A single cached plan was compiled for one value, so it can only be optimal near that value. That's exactly the gap PSP optimization fills by keeping a few plans for different cardinality ranges, and it's why a covering index that makes the seek path cheap for everyone is often the best fix of all.
>
> </details>

### Parameter sniffing, step by step

**In plain English:** the engine plans a query once, using the values in the call that triggered the compile, and reuses the plan for everyone after. "Sniffing" is that first look at the values.

**The everyday analogy:** a wedding caterer who plans every booking's menu from the first RSVP to arrive. If it says "party of 400", every later booking for a table of two gets a 400-cover buffet delivered by lorry. Where the analogy breaks: a caterer would notice the mismatch. The engine never checks whether later callers resemble the first, unless PSP is on.

Here is the mechanism, in the order it happened at ShopScale:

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

*Sniffing means "compile using the values you can see". The problem is the reuse, not the compile.*

Three facts make sniffing worse than it looks:

1. **Local variables aren't sniffed.** The optimiser can't see their values, so it plans for an "average merchant" from the density vector. Copying parameters into local variables "fixes" sniffing by giving everyone a mediocre plan, and nobody can see that in code review.
2. **The plan flips at random times.** Every invalidation (statistics update, failover, memory pressure, scaling) hands a random caller the deciding vote.
3. **Restarting fixes it, which teaches the wrong lesson.** A flush or failover recompiles the plan, and if the next caller is typical, the problem disappears until the next unlucky invalidation.

> **Boundary check:** sniffing applies to the parameters of parameterised statements, `sp_executesql` and stored procedures. It doesn't see local variables, except with `OPTION (RECOMPILE)`, which lets the optimiser use their current values. And sniffing only harms you when the data is skewed; on an evenly spread column, every caller deserves the same plan anyway.

**Edge cases and exceptions:**

- **Branches in a procedure.** A stored procedure is compiled as a whole on its first call, including branches that call didn't take, all using the sniffed values. A branch written for "no merchant given" gets planned with whatever merchant arrived first. Split such branches into separate procedures.
- **Primary and secondary disagree.** A readable secondary has its own plan cache, so the same query can be sniffed for the florist on one replica and for 40017 on the other. "Fast on the replica, slow on the primary" is often this.
- **ORMs sniff too.** EF Core sends captured variables as parameters, so its queries are sniffed like any others. Forcing a value into the SQL text as a constant (EF Core 8 added `EF.Constant`) trades sniffing for a plan per value.

#### Worked example: the tally of one bad plan

From 07:00 to 08:05 the giant plan ran about 4,000 times a minute for 65 minutes: roughly 260,000 executions. At about 2.5 seconds each (the florist's timing in the diagram above), that's around 180 hours of database time to return a handful of rows per call. The 02:00 compile that caused it took milliseconds.

#### How to prove it's sniffing

Gangadhar's checklist:

- **Query Store shows more than one plan** for the query, with very different average CPU or duration per plan.
- **The cached plan's compiled parameter values** differ from typical values. In the plan XML, the `ParameterList` element shows `ParameterCompiledValue` (what it was compiled for) and, in an actual plan, `ParameterRuntimeValue`. On Tuesday the compiled value was `(40017)`.
- **Estimated vs actual rows** are close for one value and wildly off for another, *on the same plan*.
- **The column is skewed.** The statistics histogram shows a few values with huge `EQ_ROWS` and most with tiny ones.

### Parameter sniffing fixes, ranked

**In plain English:** the fixes all try to stop one caller's values deciding the plan for everyone else. The best ones let the engine keep more than one plan; the worst ones pin a single plan by hand and hope.

**The everyday analogy:** back to the caterer. PSP hires one who reads each booking's party size and picks one of three set menus. OPPO adds a rule for "party size not given". A Query Store hint is an instruction pinned to the kitchen wall. A hint in code rewrites the booking form. A plan guide is a sticky note that falls off the moment the form's font changes. Where the analogy breaks: extra set menus cost almost nothing; every extra plan variant costs compile time and cache memory.

The ranking below orders fixes by how much they help with the least risk and effort, assuming you've already checked that a better index can't make one plan good for everyone.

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

*The covering index isn't a sniffing feature, but when it makes the seek path cheap for every merchant, the sniffing stops mattering.*

#### 1. PSP optimization (compatibility level 160 or higher)

**Parameter Sensitive Plan optimization** lets the engine keep **several active plans for one parameterised statement**. At compile time the optimiser looks at the statistics histogram for the predicates with equality comparisons on parameters. If it finds strong skew, it creates a **dispatcher plan** that holds the boundaries, and **query variants** compiled for different cardinality ranges. At execution time the dispatcher checks the runtime parameter value against the boundaries and runs the matching variant.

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

*One query, several cached plans. The florist and merchant 40017 stop sharing a plan.*

What to know:

- It needs **database compatibility level 160 or higher**, and it's on by default at that level (the `PARAMETER_SENSITIVE_PLAN_OPTIMIZATION` database-scoped configuration). Raising the compatibility level also changes other optimiser behaviour, so test with Query Store capturing before and after.
- It considers **equality predicates** on parameters and only when the histogram shows enough skew. It won't fire for range predicates such as `CreatedAt >= @since`. The exact number of predicates it evaluates and the number of variants are documented limits, so check the current docs.
- The variants are visible in Query Store (`sys.query_store_query_variant` maps variants to their parent query), so your monitoring must group by parent query, or the "one query" appears to vanish and be replaced by several.
- Each variant can still be sniffed *within* its range. It reduces sniffing; it doesn't abolish it.

At ShopScale, raising the compatibility level to 160 gave the checkout search two variants: one for merchant 40017 and the few dozen other large merchants, one for everyone else.

#### 2. OPPO (SQL Server 2025)

**Optional parameter plan optimization** targets a different sniffing pattern: the "kitchen-sink" search, where one statement handles optional filters.

```sql
-- The pattern OPPO targets
WHERE (@Status   IS NULL OR o.Status   = @Status)
  AND (@OrderRef IS NULL OR o.OrderRef = @OrderRef)
```

A single plan can't be good both when `@OrderRef` is supplied (seek one row) and when it's `NULL` (ignore the filter). Classically you'd fix it with `OPTION (RECOMPILE)` or dynamic SQL. OPPO uses the same multiplan infrastructure as PSP to compile different plans depending on whether the optional parameter is null. ShopScale's merchant back-office uses exactly this pattern in `dbo.usp_OrderSearch`. OPPO is listed among the SQL Server 2025 database engine features; check the current docs for the compatibility level it needs and its availability in Azure SQL Database before you depend on it.

> **Watch out!** PSP and OPPO only help parameterised queries that reach the optimiser with parameters. Code that builds SQL strings with literal values gets a separate plan per value (plan-cache bloat) and is a SQL injection risk; the fix for that is parameterisation, covered in [Injection: when data becomes code](#sec-owasp-web-api/h-4-injection-when-data-becomes-code).

#### 3. Query Store hints

**Query Store hints** let you attach a query hint to a query **by its Query Store `query_id`**, without changing application code or the statement text. They're available in Azure SQL Database, Azure SQL Managed Instance and SQL Server 2022 and later.

```sql
-- Find the query_id, then attach a hint. No deployment needed.
EXEC sys.sp_query_store_set_hints
     @query_id    = 48213,
     @query_hints = N'OPTION (RECOMPILE)';
```

This is what Gangadhar did at 12:10. The hint persists across failovers and plan cache flushes because it's stored in Query Store. Common hints for sniffing: `RECOMPILE`, `OPTIMIZE FOR (@p = value)`, `OPTIMIZE FOR UNKNOWN`, `MAXDOP 1` for a query that should never go parallel, `USE HINT ('DISABLE_PARAMETER_SNIFFING')`, and memory grant caps (`MAX_GRANT_PERCENT`). It ranks below PSP and OPPO because a human must find the query, choose the hint and remember to remove it.

#### 4. `OPTIMIZE FOR` and `RECOMPILE` in code

| Hint | What it does | Cost | Use it when |
|---|---|---|---|
| `OPTION (RECOMPILE)` | Compiles a fresh plan on every execution, using the actual values (and embeds them as literals, which can unlock better plans) | Compile CPU on every call; the plan isn't reused, and older versions hid it from some DMVs | Execution is long compared with compile time, or the query runs rarely |
| `OPTIMIZE FOR (@p = 88213)` | Compiles for a value you choose, ignoring the sniffed value | Bad for the values unlike the one you chose; the "typical" value drifts | You know the dominant population, and it's stable |
| `OPTIMIZE FOR UNKNOWN` | Uses the average density, as if the value were unknown | A plan that's average for everyone and great for no one | Rarely; it's the local-variable trick, made explicit |
| `PARAMETER_SNIFFING = OFF` (database-scoped) | `OPTIMIZE FOR UNKNOWN` for the whole database | A blunt instrument that throws away sniffing where it helps | Almost never |

The arithmetic for `RECOMPILE` at ShopScale: 4,000 executions a minute is about 67 a second. If a compile costs 5 ms of CPU, that's about a third of one core spent compiling. That's an acceptable price while the real fix is prepared; it isn't a good permanent design for a hot OLTP query.

#### 5. Plan guides, the last resort

A **plan guide** attaches hints or a fixed plan to a statement that matches a given text exactly (or a template for forced parameterisation). It was the only no-code option before Query Store. It's brittle: a whitespace change, a different ORM version or an added column in the `SELECT` list breaks the match **silently**, and the guide stops applying with no error. Prefer Query Store hints or Query Store plan forcing. Use a plan guide only on an old SQL Server without Query Store hints and with code you can't change.

#### Worked example: what ShopScale did with each fix

| Fix | Decision | Why |
|---|---|---|
| Covering index | Built in the week after | Made the seek path cheap enough for mid-sized merchants too |
| PSP | Compatibility 160, after a Query Store before-and-after test | Two variants: the large merchants and everyone else |
| OPPO | Evaluated for `dbo.usp_OrderSearch` | Waiting on confirmed availability in Azure SQL Database |
| Query Store hint | `RECOMPILE` at 12:10 Tuesday, removed once PSP was verified | No deployment needed during the incident |
| `OPTIMIZE FOR` | Rejected | The "typical" merchant drifts as merchants grow |
| Plan guide | Not used | Query Store hints made it unnecessary |

> **Boundary check:** every fix here changes *which* plan runs. None changes how much work the best plan must do. If the best plan for merchant 40017 still has to read 612,000 rows, no hint makes that checkout fast; that needs a different design, such as paging or a pre-aggregated open-orders table.

**Edge cases and exceptions:**

- **A hint that can't apply fails quietly.** An `OPTIMIZE FOR` naming a parameter the query doesn't have is recorded as a hint failure, not raised as an error. Check `last_query_hint_failure_reason_desc` in `sys.query_store_query_hints` after setting one.
- **`RECOMPILE` plans aren't kept in the plan cache**, so cache-based dashboards undercount them. Monitor those queries in Query Store.
- **Forced plans and PSP interact.** If a query already has a forced plan, unforce it before you measure what PSP does for it; check the current docs for how forcing applies to variants.

> **Mini-challenge:** on Wednesday Narendra asks: "The `RECOMPILE` hint works. Why remove it?"
>
> <details><summary>Answer</summary>
>
> Because the arithmetic scales with traffic. At 67 executions a second and about 5 ms per compile, it costs about a third of a core. On Black Friday at ten times the traffic, that's more than three cores spent recompiling one query, on a database already busy. PSP gets most of the benefit with plan reuse, and a hint nobody owns tends to outlive the reason it was added.
>
> </details>

> **Interview tip:** interviewers love "how do you fix parameter sniffing?" The weak answer lists hints. The strong answer starts with diagnosis (prove it's sniffing with Query Store and compiled vs runtime values), then removes the cause (index or query shape), then uses the engine's features (PSP at compatibility 160, OPPO for optional parameters), and only then reaches for hints, preferring Query Store hints because they need no deployment and survive restarts.

### Implicit conversions: the seek that became a scan

**In plain English:** if the value you search with isn't the same type as the column, the engine has to convert one of them. If it converts the column, it must convert every row before comparing, and the index's ordering becomes useless.

**The everyday analogy:** a phone book sorted by surname in English, and someone asks you to find a name written in another script. You can't open it at the right page; you transliterate every entry and compare. Where the analogy breaks: with a Windows collation the engine can sometimes work out the range of possible matches, so it's a slower seek rather than reading the whole book.

SQL Server can only compare two values of the same data type. When they differ, it converts one to the other, following **data type precedence**: the lower-precedence type is converted to the higher one. `nvarchar` has higher precedence than `varchar`. So when a `varchar(20)` column is compared with an `nvarchar` parameter, SQL Server converts **the column**, on every row:

```sql
-- What EF Core sent for the payment callback (simplified)
-- @__orderRef_0 nvarchar(20)
SELECT o.OrderId, o.Status, o.TotalAmount
FROM dbo.Orders AS o
WHERE o.OrderRef = @__orderRef_0;

-- What the plan shows on the scan's predicate
-- CONVERT_IMPLICIT(nvarchar(20), [o].[OrderRef], 0) = [@__orderRef_0]
```

The index `IX_Orders_OrderRef` is sorted by `varchar` values under the column's collation. Once each value has to be converted before comparison, the B+ tree order can't be used to navigate. With a **SQL collation** (such as `SQL_Latin1_General_CP1_CI_AS`, a common default), the result is a full **index scan**. With a **Windows collation**, SQL Server can often still seek by computing a range through the conversion, but it costs more and estimates suffer. Either way, the plan carries a warning on the `SELECT` operator: *"Type conversion in expression may affect CardinalityEstimate"* or *"may affect SeekPlan"*.

The reverse direction is harmless: an `nvarchar` column compared with a `varchar` parameter converts the **parameter** once, and the seek survives. The rule to remember is: **the conversion must never land on the column side.**

Common sources of implicit conversions:

| Mismatch | How it gets in | Fix |
|---|---|---|
| `varchar` column, `nvarchar` parameter | ORM convention maps `string` to `nvarchar`; `AddWithValue` infers `nvarchar` | Tell the ORM the column is non-Unicode; set the parameter's `SqlDbType` explicitly |
| `int` column compared with a string | A dynamic filter passes everything as text | Pass typed parameters |
| `date` column, `datetime2` parameter or the reverse | Different defaults in code and schema | Match the types; check the plan |
| `varchar` column joined to an `nvarchar` column in another table | Two teams, two conventions | Align the schema |

At ShopScale the fix was one line in the EF Core model, telling EF the truth about the column:

```csharp
modelBuilder.Entity<Order>()
    .Property(o => o.OrderRef)
    .IsUnicode(false)       // varchar, not nvarchar
    .HasMaxLength(20);      // varchar(20), so the parameter is typed to match
```

Payment callback CPU fell from 22% of the server to under 1%, and its latency from 400 ms to 2 ms.

| | Before the fix | After the fix |
|---|---|---|
| Parameter sent | `nvarchar(20)` | `varchar(20)` |
| Plan | Index scan of `IX_Orders_OrderRef` | Index seek |
| Rows read per callback | About 180 million | 1 |
| Latency at normal load | 400 ms | 2 ms |
| Share of server CPU at peak | 22% | Under 1% |

> **Aha!** Implicit conversions are a **schema-and-code contract** problem, not a SQL problem. Nobody writes `CONVERT_IMPLICIT`. It appears because two layers disagree about a type. The cheapest place to catch it is a CI test that captures plans for the top queries and fails on `PlanAffectingConvert` warnings.

> **Boundary check:** the precedence rule protects seeks; it doesn't make mismatched types safe. Narrowing goes the other way too: once the app sends `varchar`, any character outside the column's code page becomes `?` before it reaches the server, so a value can silently match the wrong row or none.

**Edge cases and exceptions:**

- **Lengths matter as well as types.** `AddWithValue` sizes a string parameter to the value's length, so `nvarchar(7)` and `nvarchar(8)` are different statements to the plan cache. Declare the column's length.
- **Joins convert too.** A `varchar` key joined to an `nvarchar` key converts whichever side has lower precedence, which may be the 900-million-row table. Align the schema, not the query.
- **The warning isn't always shown.** A conversion on the parameter side is harmless and often has no warning; one on the column side inside a view or function can hide in a nested operator. Search the plan XML, as script 4 does.

> **Mini-challenge:** a column is `CustomerEmail nvarchar(256)` and the app sends the parameter as `varchar(256)`. Seek or scan?
>
> <details><summary>Answer</summary>
>
> Seek. `nvarchar` has higher precedence, so the **parameter** is converted once, and the column stays bare. It's the reverse case, a `varchar` column with an `nvarchar` parameter, that converts every row.
>
> </details>

### Non-SARGable predicates

**In plain English:** if you change a column before comparing it, the index can't help you find it, because the index is sorted by the unchanged value.

**The everyday analogy:** a dictionary is sorted by word. "Words beginning with RE" means opening at R. "Words whose third letter is R" means reading every page. Where the analogy breaks: the engine has a few built-in exceptions, such as casting a `datetime` column to `date`, which it can still turn into a range seek.

A predicate is **SARGable** (from "Search ARGument-able") when the engine can use it as a seek predicate on an index. Wrapping the column in a function, arithmetic or a conversion usually makes it non-SARGable, because the index is sorted by the column's raw value, not by the function's result.

| Non-SARGable | SARGable rewrite |
|---|---|
| `WHERE YEAR(OrderDate) = 2026` | `WHERE OrderDate >= '2026-01-01' AND OrderDate < '2027-01-01'` |
| `WHERE DATEADD(day, 30, CreatedAt) > SYSUTCDATETIME()` | `WHERE CreatedAt > DATEADD(day, -30, SYSUTCDATETIME())` |
| `WHERE ISNULL(Status, 0) = 1` | `WHERE Status = 1` (null never equals 1) |
| `WHERE LEFT(OrderRef, 3) = 'SSX'` | `WHERE OrderRef LIKE 'SSX%'` |
| `WHERE OrderRef LIKE '%7781'` | Not fixable by rewrite: a leading wildcard can't seek. Use a reversed computed column, full-text, or a different access path |
| `WHERE TotalAmount * 1.2 > 100` | `WHERE TotalAmount > 100 / 1.2` |

The pattern: **move the arithmetic to the parameter side, leave the column bare.** In the plan, a non-SARGable predicate shows up under **Predicate** rather than **Seek Predicates**, and `Actual Rows Read` is far larger than `Actual Number of Rows`. If you can't rewrite it, index a **persisted computed column** on the expression.

#### Worked example: SARGability is per key column

`IX_Orders_MerchantId_Status_CreatedAt` with `WHERE MerchantId = 40017 AND Status = 1 AND YEAR(CreatedAt) = 2026`:

- `MerchantId` and `Status` are bare, so they become the **Seek Predicates**. The engine still seeks to merchant 40017's open orders.
- `YEAR(CreatedAt)` becomes a residual **Predicate**, tested on every one of those rows.
- Rewritten as a range, `CreatedAt` joins the seek, and the engine reads only this year's rows of that range. For a merchant with years of history, `Actual Rows Read` drops by the share of its orders that are older (illustratively, from all its open orders to a fraction of them).

A function doesn't always cause a full scan. It stops the seek at the first wrapped column.

> **Boundary check:** a SARGable predicate *allows* a seek; it doesn't promise one. If the range covers most of the table, a scan is still the right plan, and the optimiser will pick it.

**Edge cases and exceptions:**

- **`OR` across columns** (`OrderRef = @r OR CustomerEmail = @e`) can't seek one index. The engine may combine two seeks or give up and scan; a `UNION` of two seekable queries is the reliable rewrite.
- **A parameterised `LIKE @p`** is planned before the pattern is known. The plan seeks a dynamic range, which widens to everything when a caller passes a leading `%`.
- **`COLLATE` on the column side** changes the sort order the comparison uses, so it blocks the seek just like a function does.
- **Computed-column indexes need deterministic expressions.** `GETDATE()`-based expressions can't be indexed; keep the time on the parameter side.

> 🔗 **Deep dive:** the full SARGability story, including composite column order and why `YEAR(OrderDate)` defeated "My order history", is in [Chapter 2 · Indexing mastery](#db-indexing). This chapter shows how to spot it in a plan.

### Statistics: the optimiser's traffic data

**In plain English:** the optimiser can't count rows before every query, so it keeps a small summary of each column's values and estimates from that. Good summaries mean good plans; stale or coarse ones mean confident guesses that are wrong.

**The everyday analogy:** a town census summary. It can't list every household, so it names the biggest streets and gives averages for the rest. Where the analogy breaks: a census runs on a calendar. Statistics refresh when a change counter crosses a line *and* a query happens to need them.

Every estimate comes from **statistics**. A statistics object, created automatically for every index and for columns used in predicates, holds:

- a **header**: when it was last updated, how many rows were in the table and how many were sampled;
- a **density vector**: for each prefix of the key columns, `1 / number of distinct values`. It answers "how many rows does an average value have?", and it's what the optimiser uses for local variables and `OPTIMIZE FOR UNKNOWN`;
- a **histogram** on the first key column, with **at most 200 steps**. Each step records an upper boundary value (`RANGE_HI_KEY`), the rows equal to it (`EQ_ROWS`), the rows between it and the previous step (`RANGE_ROWS`), and the distinct values and average rows per value in that range.

200 steps can't describe 40,000 merchants individually. The histogram picks boundaries that capture the biggest values, so merchant 40017 gets its own step with an accurate `EQ_ROWS`. The florist falls inside a range, and gets the range's **average** rows per value. That's fine until a mid-sized merchant grows fast: the histogram still thinks it's average.

#### When does auto-update fire?

With `AUTO_UPDATE_STATISTICS` on (the default), a statistic is considered stale when the number of modifications to its leading column since the last update passes a threshold. At compatibility level 130 and higher the threshold is **dynamic**: the smaller of the old fixed rule and a square-root rule.

- Old rule: **500 + 20%** of the rows.
- Dynamic rule: **√(1,000 × rows)**.

| Rows in table | 500 + 20% | √(1,000 × rows) | Threshold used |
|---|---|---|---|
| 10,000 | 2,500 | 3,162 | 2,500 |
| 1,000,000 | 200,500 | 31,623 | 31,623 |
| 180,000,000 | 36,000,500 | 424,264 | 424,264 |
| 50,000,000,000 | about 10 billion | about 7.07 million | about 7.07 million |

Two consequences that surprise people:

1. **Stale isn't updated until something compiles.** Crossing the threshold only marks the statistic as out of date. The update happens when a query that needs it is compiled (synchronously by default, so that unlucky query waits for the update; or in the background if `AUTO_UPDATE_STATISTICS_ASYNC` is on). That's what happened at 02:00 on Tuesday.
2. **On huge tables, the default sample is small.** Auto-update samples a fraction of the rows that shrinks as the table grows. A small sample of a skewed column can miss the skew entirely. You can update with a larger sample and keep it with `PERSIST_SAMPLE_PERCENT = ON`, so later auto-updates use the same rate.

#### Worked example: how often does `dbo.Orders` re-roll the dice?

At 180 million rows the dynamic threshold is about 424,000 modifications. At about 40 orders a second (week 1's normal rate, illustrative for month 2), that's 144,000 inserts an hour, so the statistic goes stale roughly every three hours. Each refresh invalidates the plans that used it. Plan re-rolls aren't rare accidents at ShopScale; they happen several times a day, and Tuesday's was simply the first to land on merchant 40017.

#### The ascending key problem

`CreatedAt` only ever grows, so every row inserted since the last statistics update sits **above the histogram's last step**. The legacy cardinality estimator (compatibility below 120) estimated about **one row** for such ranges. The newer estimator assumes some rows exist out there, which is better but still blind to a flash sale. At 11:00 it estimated about 9,000 recent rows for merchant 40017 when there were 612,000, so the memory grant was too small and the plan spilled. The remedies are more frequent updates on hot ascending columns, filtered statistics for a hot subset, and a covering index that doesn't depend on the estimate being right.

> **Watch out!** Updating statistics **with FULLSCAN** on a 180-million-row table is a heavy operation that competes with production IO, and on Azure SQL it uses your vCores like any other query. Schedule it, sample sensibly, and watch the log and tempdb while it runs. "Update all stats with fullscan every hour" is a common overreaction after an incident like this one.

> **Boundary check:** statistics describe one column's distribution well, plus densities for column prefixes. They don't capture correlation between columns or across tables, so "merchant 40017 *and* status Open" is two separate guesses combined. The newer estimator softens the multiplication, but it's still a guess.

**Edge cases and exceptions:**

- **Filtered statistics go stale slowly.** Their threshold is counted against the whole table, not the filtered rows, so a small hot subset can change completely before they refresh. Update them on a schedule.
- **Async auto-update changes who waits, not who votes.** The compiling query uses the old statistic and doesn't wait; the refresh then invalidates the plan, and the *next* caller compiles.
- **Rebuild and reorganise differ.** An index rebuild refreshes that index's statistics with a full scan; a reorganise doesn't touch them.

> **Mini-challenge:** Gangadhar turns on `AUTO_UPDATE_STATISTICS_ASYNC`. Would 02:00 have gone differently?
>
> <details><summary>Answer</summary>
>
> Probably not. The first 40017 call would compile with the old statistics instead of waiting, and the background refresh would then invalidate that plan. The next call, very likely another 40017 fulfilment centre from the same job, would compile again with 40017's value. Async protects the latency of the unlucky caller. It doesn't change which population gets to choose the plan.
>
> </details>

### Query Store: the flight recorder

**In plain English:** Query Store is a history book inside the database: which queries ran, which plans they used, and how fast each plan was, hour by hour.

**The everyday analogy:** an aircraft's flight data recorder. It records all the time, it travels inside the aircraft, and it survives the crash that wipes everything else. Where the analogy breaks: a flight recorder keeps every reading. Query Store aggregates into time intervals, and in `AUTO` capture mode it skips trivial and rarely run queries.

**Query Store** captures, inside the user database itself:

- every query's **text** and **shape** (by query hash);
- every **plan** it has used, with the plan XML;
- **runtime statistics** per plan per time interval: executions, duration, CPU, logical and physical reads, memory grant, row counts, and their averages, minimums, maximums and standard deviations;
- **wait statistics** per plan per interval, grouped into categories (CPU, lock, buffer IO, memory and so on);
- **hints**, **forced plans** and **query variants** for PSP.

It's on by default in Azure SQL Database, and on by default for new databases in SQL Server 2022 and later (check the current docs for your version and for databases restored from older versions). Because it lives in the database, it survives restarts and failovers, which the plan cache doesn't.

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

*The `sys.query_store_*` catalogue views as a relational model. Most diagnostic queries join these five.*

It answers "what plan did this query use last Monday, and how fast was it?" in one query. It also lets you **force** a known-good plan with `sp_query_store_force_plan` (if the plan later becomes invalid, the engine records a forcing failure and compiles normally), and it holds hints and the data behind automatic plan correction.

Its costs: it uses space in the database (set `MAX_STORAGE_SIZE_MB` and a cleanup policy), and capture mode `ALL` fills it with ad hoc noise, which is why `AUTO` is the default. When Query Store fills up, it silently switches to **read-only**, so alert on `actual_state_desc`.

#### Worked example: Tuesday, as Query Store saw it

| Interval | `query_id` 48213 | What it tells you |
|---|---|---|
| Monday afternoon | Plan 1, seek and nested loops, low CPU per execution | The baseline |
| 02:00 to 03:00 | Plan 2 appears: parallel scan and hash join | A recompile; plan 2's XML says compiled for `(40017)` |
| 07:00 to 08:00 | Plan 2, 4,000 executions a minute, CPU far above plan 1 | The regression |
| 08:00 to 09:00 | Plan 1 marked forced | Automatic plan correction acted |
| 11:00 to 12:00 | Plan 1, duration bimodal: milliseconds and 30 seconds | Two populations, one plan |
| From 12:10 | A `RECOMPILE` hint on the query | The human fix |

Every row of the incident timeline can be read back from those views, days later, after any number of failovers.

> **Boundary check:** Query Store records what ran and how long it took. It doesn't record the parameter values of each execution or who called. To tie a slow interval to merchant 40017 you need the compiled values in the plan, application telemetry or an Extended Events session.

**Edge cases and exceptions:**

- **The database context decides where a query is recorded.** A query run from another database's context against `orders.dbo.Orders` lands in that other database's Query Store, not this one.
- **A forced plan can fail to apply** after a schema change. Check `force_failure_count` and `last_force_failure_reason_desc` in `sys.query_store_plan`; the query compiles normally in the meantime.
- **Intervals blur short spikes.** A five-minute storm inside an hour-long interval is averaged away; shorten the interval on hot databases, and check the current docs for the default.

### Automatic plan correction

**In plain English:** the database watches for a query that suddenly got slower after its plan changed, and switches it back to the plan that was fast.

**The everyday analogy:** a thermostat with a memory. If the new boiler setting leaves the house colder, it quietly goes back to yesterday's setting. Where the analogy breaks: a house has one temperature. A parameter-sensitive query has two groups of residents who want opposite settings.

**Automatic tuning** in Azure SQL Database has three options. Their defaults in Azure are `FORCE_LAST_GOOD_PLAN = ON`, `CREATE_INDEX = OFF` and `DROP_INDEX = OFF`. Automatic plan correction is the first one, and it works on Query Store data:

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

*Automatic plan correction is a feedback loop on one query: detect, force, verify, and back off if it was wrong.*

How it decides, in outline:

1. It watches for a query whose new plan is **significantly worse** in CPU than a previous plan, with enough executions on both to be statistically confident.
2. It **forces** the last known good plan, and records a recommendation in `sys.dm_db_tuning_recommendations` with the reason and the estimated gain.
3. It **verifies**: if the forced plan isn't better, it unforces it.

A newer option, `FORCE_LAST_GOOD_PLAN_EXTENDED_CHECK`, adds a longer (5-minute) regression check before acting; check the current docs for where it's available and its default.

Why it couldn't save ShopScale: it treats a query as having **one best plan**. For a parameter-sensitive query it sees "plan B is worse than plan A on average", forces A, and A is a disaster for merchant 40017. Automatic plan correction is excellent at **plan regressions** (an upgrade, a stats update or a new index made a query worse for everyone). It's the wrong tool for **parameter sensitivity**, which is PSP's job.

> **Boundary check:** it works only from Query Store data, so it stops when Query Store is read-only or off. It judges plans by CPU across all executions, and it can only force a plan Query Store has already seen. It never invents a better plan.

**Edge cases and exceptions:**

- **Too few executions, no action.** A query that runs a dozen times a day rarely gives enough evidence to act on. Those regressions are yours to find.
- **The forced plan may stop applying.** Drop or rename an index it uses and forcing fails; the query compiles normally, and the recommendation records why.
- **It undoes your experiment.** Forcing a plan by hand and letting automatic correction manage the same query makes it hard to tell who changed what. Pick one owner per query.

> **Mini-challenge:** Query Store shows a forced plan whose duration chart is two lines, one at 3 ms and one at 30 seconds. Do you unforce it first?
>
> <details><summary>Answer</summary>
>
> Not first. Unforcing hands the plan choice back to whichever caller compiles next, a coin toss. Put the per-population fix in place first (PSP at compatibility 160, a covering index or a Query Store hint), verify both populations are fast, *then* unforce. That's the order ShopScale used.
>
> </details>

> **Interview tip:** "We have automatic plan correction on, so plan regressions are handled" is half right. Say which half: it fixes regressions where one plan is better for everyone. It can make a parameter-sensitive query worse for the minority population, and you'll see that as a forced plan in Query Store with a bimodal duration distribution.

### PostgreSQL, for comparison

**In plain English:** PostgreSQL also plans queries from estimates, and suffers the same killers. The differences are where plans are cached (per connection, for prepared statements) and how you read them (an indented text tree).

**The everyday analogy:** in SQL Server the whole office shares one satnav and its saved routes. In PostgreSQL every desk has its own satnav that remembers only the routes that desk has driven. Where the analogy breaks: behind a connection pooler, "your desk" is whichever server connection you were handed.

PostgreSQL's optimiser is also cost-based, and it has the same performance killers under different names. Its plans are text trees read **inside out**: the most indented nodes run first and feed their parents.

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

- `cost=0.57..18234.12` is **startup cost..total cost** in planner units. `rows=9120` is the **estimate**.
- `actual time=0.041..412.880 rows=611870 loops=1` is **reality**. Actual rows are **per loop**, so multiply by `loops` on the inner side of a nested loop.
- `Buffers: shared hit` is pages found in PostgreSQL's shared buffers; `read` is pages fetched from the OS (possibly from the OS page cache, possibly from disk).
- The 67-times gap between `rows=9120` and `rows=611870` is the same estimate problem as SQL Server's, with the same causes: stale or coarse statistics, correlated columns, skew.

PostgreSQL's node names map onto SQL Server's:

| PostgreSQL | SQL Server equivalent |
|---|---|
| `Seq Scan` | Table or clustered index scan |
| `Index Scan` | Index seek plus key lookup (PostgreSQL tables are heaps, so every index scan visits the heap) |
| `Index Only Scan` | Seek on a covering index (needs the visibility map to be current, which is a vacuum job, see [Chapter 5](#db-postgres-mvcc)) |
| `Bitmap Index Scan` + `Bitmap Heap Scan` | No direct equivalent: builds a bitmap of matching pages, then reads them in physical order |
| `Nested Loop`, `Hash Join`, `Merge Join` | Nested Loops, Hash Match, Merge Join |
| `HashAggregate`, `GroupAggregate` | Hash Match aggregate, Stream Aggregate |
| `Memoize` | A cache on the inner side of a nested loop, closest to a spool |

Parameter sniffing in PostgreSQL appears with **prepared statements**. For the first five executions PostgreSQL plans each call with the actual values (a **custom plan**). After that it compares the average custom-plan cost with a **generic plan** that ignores the values, and switches to the generic plan if it isn't much more expensive. A skewed value can then get a generic plan built for an average merchant. The setting `plan_cache_mode` (`auto`, `force_custom_plan`, `force_generic_plan`) controls it, per session, per role or per database.

#### Worked example: the generic plan arrives on call six

Kamala's ledger API prepares `WHERE merchant_id = $1 AND created_at >= $2` on each connection. Illustrative:

| Call on one connection | Merchant | Plan | Result |
|---|---|---|---|
| 1 to 5 | Small merchants | Custom plan each time: index scan, a few rows | Fast |
| 6 | Small merchant | Generic plan costed for an average merchant is close to the custom average, so PostgreSQL switches | Fast |
| 7 | Merchant 40017 | Generic plan, sized for an average merchant | Slow, with no plan change anywhere you'd notice |

> **Boundary check:** `plan_cache_mode` only affects prepared statements, including those a driver prepares for you. Queries sent with literal values through the simple protocol are planned fresh every time, with no sniffing and no reuse.

**Edge cases and exceptions:**

- **Poolers and prepared statements.** In transaction pooling, a statement prepared on one server connection may not exist on the next one you're handed. Check your pooler's prepared-statement support ([transaction pooling pitfalls](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel)).
- **`EXPLAIN ANALYZE` runs the statement.** For an `UPDATE` or `DELETE`, wrap it in `BEGIN` and `ROLLBACK`.
- **Generic plans and partitions.** A generic plan can't prune partitions at planning time; it prunes at execution, shown as `Subplans Removed`. Pruning is still happening, just later.

Beyond that, PostgreSQL's autovacuum runs `ANALYZE` on a table after about **50 rows + 10%** change by default, so huge tables need lower per-table scale factors, and **extended statistics** (`CREATE STATISTICS`) fix estimates for correlated columns. Community PostgreSQL has **no built-in hints** (teams use the `pg_hint_plan` extension); PostgreSQL 19 adds `pg_plan_advice` and `pg_stash_advice`, so check the current docs before relying on them. PostgreSQL 18 added B-tree **skip scan**, and made `BUFFERS` part of `EXPLAIN ANALYZE` output by default.

Cosmos DB has no plans in this sense. Instead, you diagnose a query from its **request charge** (RU) and from the query and index metrics the SDK returns ([Chapter 7](#db-cosmos-partitioning)).

> **Mini-challenge:** in a PostgreSQL plan, an inner `Index Scan` under a `Nested Loop` shows `actual ... rows=4 loops=612000`. How many rows did it return in total?
>
> <details><summary>Answer</summary>
>
> About 2.4 million: actual rows are per loop, so multiply by `loops`. It's the same trap as SQL Server's per-execution estimates, and the same shape as merchant 40017's order lines.
>
> </details>

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Read the actual plan** for any query that's slow, that changed speed without a code change, or that's about to run at high volume. Read it before adding an index, not after.
- **Use Query Store** on every production database, with alerting on its state and on top regressions. It's your only reliable history of plans.
- **Raise compatibility level to 160 or higher** (after testing with Query Store capture) on any database with skewed data, so PSP optimization can work.
- **Use Query Store hints** for urgent, query-specific fixes in production, with a ticket to remove them.
- **Leave automatic plan correction on** in Azure SQL Database. It catches genuine regressions faster than people do.
- **Own statistics** for your largest and fastest-changing tables: a schedule, a sample rate and an owner.

### When NOT to use it

- **Don't use `OPTION (RECOMPILE)` on every query** "to be safe". On a hot OLTP query it turns plan caching off and spends CPU on compiles.
- **Don't disable parameter sniffing database-wide.** It removes the feature that makes most queries fast to protect a few.
- **Don't force a plan and forget it.** A forced plan outlives the data distribution that justified it. Review forced plans quarterly.
- **Don't fix sniffing by flushing the plan cache.** It moves the problem to a random caller and a random time.
- **Don't trust estimated plans for diagnosis.** They show intent, not outcome.
- **Don't add the missing index the plan suggests without thinking.** The missing-index hint is per-query, ignores write cost and existing indexes, and often suggests near-duplicates. It's a lead, not a design (see [Chapter 2](#db-indexing)).
- **Don't use plan guides** if Query Store hints are available.

### Hard boundaries and costs

- **One cached plan serves all values** unless PSP or OPPO apply, and they only apply to specific predicate patterns. Range predicates (`>=`, `BETWEEN`) are still single-plan.
- **The histogram has at most 200 steps.** It can't represent every value of a high-cardinality skewed column. Filtered statistics can help for known hot subsets.
- **Estimates multiply errors.** A 10-times error at a scan becomes a 100-times error after a join that assumes independence. Correlated columns (city and postcode, merchant and currency) are a classic source.
- **Memory grants are fixed at start-up.** An underestimate spills; an overestimate starves other queries.
- **Query Store has a size limit** and goes read-only when full. It doesn't capture everything in `AUTO` mode.
- **Automatic plan correction chooses one plan per query.** It can't fix parameter sensitivity, and it doesn't create or drop indexes unless you turn those options on.
- **Compatibility level changes are optimiser changes.** They can improve most queries and regress a few. Use Query Store to compare before and after, and keep the old level ready to restore.
- **PostgreSQL has no plan forcing in core.** Stable plans there come from good statistics, good indexes and `plan_cache_mode`.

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

*Every branch shows up in the actual plan as a gap between estimated and actual rows, or as a warning.*

> **Mini-challenge:** pick the tool. (a) A query got slower for every caller after a compatibility upgrade. (b) A report is slow on some Mondays and fine on others. (c) A lookup scans although a perfect index exists. (d) A merchant back-office search with six optional filters.
>
> <details><summary>Answer</summary>
>
> (a) A plan regression: automatic plan correction or a forced plan, then work out what the new level changed. (b) Parameter sensitivity after a statistics refresh: Query Store, compiled values, then PSP or an index. (c) Look for `CONVERT_IMPLICIT` on the column, or a function around it. (d) The optional-parameter pattern: OPPO where available, otherwise `RECOMPILE` or dynamic SQL built from parameters only.
>
> </details>

## Cross-engine comparison

**In plain English:** all three engines decide *how* to answer your query from an estimate. They differ in how much of that decision you can see and steer.

**The everyday analogy:** three taxi firms. One shows you the route, lets you pin a favourite and switches back if a new route is slower (SQL Server). One shows the route but won't take instructions, so you improve the map (PostgreSQL). One has no route to show and bills by the mile, so the cheap trip is the one where you start in the right postcode (Cosmos DB).

| Concern | Azure SQL / SQL Server | PostgreSQL | Cosmos DB for NoSQL |
|---|---|---|---|
| **Optimiser** | Cost-based, with a plan cache shared by all sessions | Cost-based; plans cached per session for prepared statements | Query engine over an automatic index; no plan choices for you to steer |
| **See the plan** | Actual plan (`SET STATISTICS XML ON`), last actual plan, Query Store | `EXPLAIN (ANALYZE, BUFFERS)`, `auto_explain` | Query metrics and index metrics from the SDK; RU charge per request |
| **Parameter sensitivity** | Plan cache sniffing; PSP (160+), OPPO (SQL Server 2025) | Custom vs generic plans after five executions; `plan_cache_mode` | Not applicable in the same way; cost depends on partition fan-out and index use |
| **Statistics** | Auto-created and auto-updated; dynamic threshold √(1,000 × rows) at compat 130+; 200-step histogram | `ANALYZE` via autovacuum (50 rows + 10% by default); MCVs and histograms; extended statistics | None to manage; index policy decides what's indexed |
| **History** | Query Store in the database | `pg_stat_statements` (cumulative, no plans); Query Store on Azure flexible server (check the current docs) | Diagnostic logs and metrics in Azure Monitor |
| **Steering a plan** | Query Store hints, plan forcing, `OPTIMIZE FOR`, `RECOMPILE`, plan guides | Rewrite, statistics, indexes, `pg_hint_plan` extension, PostgreSQL 19 plan advice (check the current docs) | Rewrite the query, add composite indexes, include the partition key |
| **Automatic correction** | `FORCE_LAST_GOOD_PLAN` (on by default in Azure) | None in core | Not applicable |
| **Type mismatch trap** | `CONVERT_IMPLICIT` on the column turns a seek into a scan | Casts on the column (`col::text = $1`) block index use the same way | Type-sensitive comparisons: `"40017"` and `40017` are different values, and a filter on the wrong type matches nothing |

The lesson across all three is the same: **the engine's estimate is the engine's decision.** SQL Server gives you the richest tools to see and steer that decision. PostgreSQL gives you fewer levers, so you lean harder on statistics and indexes. Cosmos DB removes the plan choice almost entirely and charges you in request units instead, so there the "plan" you tune is the partition key and the index policy.

Whichever engine you're in, **compare the estimate with the actual first**. In SQL Server that's estimated vs actual rows per operator. In PostgreSQL it's the two `rows=` values. In Cosmos DB it's retrieved vs output document count. A big gap means the engine was working from the wrong picture.

## Scripts and Azure tuning

All scripts are examples for ShopScale's schema. Test them on a non-production copy first.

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

A `plan_count` above 1 on a top query is your first sniffing lead.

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

A plan with a high standard deviation of duration, or two plans with opposite strengths, is parameter sensitivity.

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

XML queries over the plan cache are expensive. Run this on a replica, or during a quiet period, and cap it with `TOP`.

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

With a diagnostic setting that sends the `QueryStoreRuntimeStatistics` category to a Log Analytics workspace (category names exist; column names below are shape only, check the current docs):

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

*The order mattered: stop the bleeding without a deployment, fix the type contract, then let the engine keep two plans and remove the hint.*

### Production checklist

- [ ] Query Store is `READ_WRITE` on every production database, with a size cap, a cleanup policy and an alert on any other state.
- [ ] The compatibility level is 160 or higher (after a Query Store before-and-after comparison), so PSP optimization is available.
- [ ] `FORCE_LAST_GOOD_PLAN` is set explicitly, and forced plans are reviewed every quarter.
- [ ] Every Query Store hint and forced plan has a ticket, an owner and a removal date.
- [ ] The top 20 queries by CPU have been read as **actual** plans in the last quarter, and any 10-times estimate gap is explained.
- [ ] CI captures plans for critical queries and fails on `PlanAffectingConvert` warnings.
- [ ] ORM mappings declare `varchar` columns as non-Unicode with lengths; `AddWithValue` is banned for strings.
- [ ] No functions on indexed columns in predicates of hot queries; rewrites are in the code review checklist.
- [ ] Statistics on the largest, fastest-changing tables have an owner, a schedule and a persisted sample rate.
- [ ] Hot queries are tagged (`TagWith` or comments) so Query Store and logs identify them by name.
- [ ] Nobody runs `DBCC FREEPROCCACHE` in production as a fix; the runbook says to capture the plan first.
- [ ] PostgreSQL: `pg_stat_statements` is on, `auto_explain` logs plans over a threshold, big tables have per-table `autovacuum_analyze_scale_factor` settings.

## War stories

> **War story:** *The Monday-morning slowness.* A retail team had a report that was slow "some Mondays" and fine on others, for months. Restarting the service always fixed it. The weekly statistics job ran on Sunday night and invalidated the plan, and whichever store manager ran the report first on Monday decided its plan for the week. A flagship store with 100 times the transactions of a corner shop was the usual culprit. **Lesson:** "intermittent, and fixed by a restart" is the signature of a plan cache problem. Look in Query Store for multiple plans before you look anywhere else.

> **War story:** *The index that wasn't used.* An engineer added the perfect index for a customer lookup, deployed it, and watched the query keep scanning. The plan showed `CONVERT_IMPLICIT` on the email column: the column was `varchar`, the driver sent `nvarchar`. Three people had reviewed the index and none had read the plan. **Lesson:** an index is a hypothesis; the actual plan is the experiment. Read the plan after every index change, and look at the `SELECT` operator's warnings first.

> **War story:** *Automatic correction, wrong population.* After a cloud migration, a team was delighted that automatic plan correction reverted several regressions in the first week. One of the reverted queries was a parameter-sensitive search that then timed out for their three largest tenants every afternoon. The Query Store view showed a forced plan with a duration chart that looked like two separate lines. **Lesson:** automatic plan correction is for regressions where one plan is better for everyone. When the duration distribution is bimodal, the fix is PSP, a better index or a targeted hint, and the forced plan has to go.

## Interview corner

These are short versions; the tier pages have full answers with follow-ups. Tier 1 covers plan-reading basics ([Interview bank · Tier 1](#db-interview-tier1)), Tier 2 covers parameter sniffing and statistics in depth ([Interview bank · Tier 2](#db-interview-tier2)), and Tier 3 covers plan forensics at billion-row scale ([Interview bank · Tier 3](#db-interview-tier3)).

**Q1. What's the difference between an estimated and an actual execution plan, and which do you trust?**

Both have the same operators. The actual plan adds what really happened: actual rows and executions per operator, memory used, spills and runtime warnings. The cached plan in the DMVs is an estimated one. For diagnosis I want the actual plan (or the last actual plan via `LAST_QUERY_PLAN_STATS`), and I compare estimated with actual rows first, because the estimate drove every choice. Cost percentages are estimates even in an actual plan.

**Q2. What is parameter sniffing, and how do you fix it?**

The optimiser compiles a parameterised query using the first call's values and caches the plan for every later call. With skewed data, a plan built for a giant value is wrong for small ones, or the reverse. I prove it with Query Store (multiple plans, bimodal durations) and the plan's compiled vs runtime values. Then: first see whether an index makes one plan good for everyone; then use the engine's features, PSP optimization at compatibility level 160 or higher and OPPO in SQL Server 2025 for optional parameters; then Query Store hints for an urgent, no-deploy fix; then `OPTIMIZE FOR` or `RECOMPILE` in code with their costs understood; plan guides only as a last resort.

**Q3. Why would an index seek turn into a scan with no change to the index?**

Usually an implicit conversion on the column side: an `nvarchar` parameter against a `varchar` column, from an ORM default or `AddWithValue`. Data type precedence converts the column on every row, so with a SQL collation the plan scans. The other causes are a newly added non-SARGable predicate, or new statistics that make a scan look cheaper. The plan's warnings and its Seek Predicates vs Predicate properties tell you which one it is.

**Q4. Nested loops, hash match or merge join: when does each win?**

Nested loops for a small outer input with an indexed inner side; cost grows with outer rows times seek cost, and it streams the first rows fast. Hash match for large unsorted inputs with an equality join; it needs a memory grant for the build side and spills if the estimate is low. Merge for two large inputs already sorted on the join key; it's cheap unless the optimiser had to add a sort to feed it. When I see the wrong one, I don't hint the join; I fix the estimate that led to it.

**Q5. Automatic plan correction is on. Why did a query still regress for some customers?**

Because it chooses one plan per query: it detects that a new plan is worse than an old one and forces the old one. For a parameter-sensitive query, the forced plan is good for the majority and bad for the minority. I'd look for a forced plan with a bimodal duration distribution in Query Store, then use PSP, a covering index or a targeted hint, and unforce.

## Check your understanding

**1. Nothing was deployed, yet the checkout search changed plans at 02:00. What triggered the recompile, and why did merchant 40017 get to choose?**

<details><summary>Answer</summary>

`dbo.Orders` had crossed its statistics threshold. The next query needing that statistic, merchant 40017's reconciliation call, triggered the update, which invalidated the cached plan, and the same call compiled the replacement with its own value.

</details>

**2. A key lookup's cost share in the actual plan is 2%. Can you ignore it?**

<details><summary>Answer</summary>

No. Cost percentages are estimates even in an actual plan. Check Number of Executions and actual rows first: 612,000 lookups at "2%" was most of Tuesday's work.

</details>

**3. What happens if you copy the procedure's parameters into local variables "to fix sniffing"?**

<details><summary>Answer</summary>

The optimiser can't see local variable values, so it estimates from the density vector: an average merchant. Everyone gets one mediocre plan, it's invisible in code review, and the merchants far from average are still badly served.

</details>

**4. A `varchar(20)` column, an `nvarchar` parameter and a SQL collation. Seek or scan, and what's the fix?**

<details><summary>Answer</summary>

Scan: precedence converts the column on every row. Declare the column's real type in the ORM (`IsUnicode(false)` and its length), or set `SqlDbType.VarChar` and the length on raw parameters.

</details>

**5. Which would you choose for a hot OLTP query with skewed equality filters on compatibility level 150: a `RECOMPILE` hint or raising the level?**

<details><summary>Answer</summary>

Raise the level to 160 after a Query Store before-and-after test, so PSP keeps plans per cardinality range with plan reuse. Use the hint only as a stop-gap during the incident, with a ticket to remove it.

</details>

**6. In PostgreSQL, why might call seven on a connection be slow when calls one to six were fast?**

<details><summary>Answer</summary>

After five custom plans PostgreSQL may switch a prepared statement to a generic plan costed for an average value. A skewed value arriving afterwards gets that generic plan. `plan_cache_mode = force_custom_plan` for the API role is the targeted fix.

</details>

## Key takeaways

1. **Read the actual plan, right to left, and compare estimated with actual rows on every operator.** The biggest gap is usually the root cause. Ignore cost percentages until the rows make sense.
2. **Seek vs scan is about rows read vs rows returned**, not about the operator's name.
3. **Nested loops for few rows, hash for many unsorted, merge for many sorted.** A wrong join is almost always a wrong estimate.
4. **Parameter sniffing is plan reuse on skewed data.** Prove it in Query Store, then fix it in order: better index, PSP (compatibility 160+), OPPO (SQL Server 2025), Query Store hints, `OPTIMIZE FOR` or `RECOMPILE`, plan guides last.
5. **The conversion must never land on the column.** Tell the ORM the truth about `varchar` columns.
6. **Keep the column bare** in predicates; move the arithmetic to the parameter.
7. **Statistics drive estimates.** Know the dynamic threshold, own the sample rate on big tables, and watch ascending keys.
8. **Query Store is the flight recorder; automatic plan correction fixes regressions, not parameter sensitivity.**
9. **PostgreSQL has the same killers.** Read `EXPLAIN (ANALYZE, BUFFERS)` inside out, watch generic plans, and fix correlated estimates with extended statistics.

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
- Books and posts: Grant Fritchey, *SQL Server Execution Plans* (Redgate, free e-book); Markus Winand, *Use The Index, Luke*; Alex Petrov, *Database Internals* (O'Reilly, 2019); Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017); Brent Ozar's and Erik Darling's posts on parameter sniffing, in general terms
