---
title: Module 5 answers · Runtime, data-access and platform performance (Q209–Q260)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architect answers to the Module 5 performance engineering questions, at Solution Architect and Enterprise Architect level. Topics are query plans and data access, running out of connections and threads, memory and garbage collection, storage and log-write limits, Kubernetes and containers, and search and vector retrieval. Each answer gives the root cause, the production fix, the trade-offs, where the fix stops working and a harder follow-up question.
---

This page answers 52 questions about what happens inside the running system. You'll look at queries, connections, threads, memory, disks, containers and search. Small settings in these places often decide whether a system stays fast under load.

## Learning objectives

After reading this page, you'll be able to:

- Find slow queries, missing or extra indexes, and repeated database calls.
- Explain how connection pools and blocked threads cause long waits.
- Set memory and garbage collection limits that fit a container.
- Tell which limit a disk or a Kubernetes node has reached.
- Keep search fast and fresh at large scale.

## In short

This page has the full answers to Module 5 of the performance engineering interview bank. The questions come from banking, e-commerce (online shops) and social networks. They cover these topics:

- Query plans (the database's chosen steps), indexes and data access.
- Running out of connections and threads.
- Memory and garbage collection (automatic memory clean-up).
- Storage and log-write limits.
- Kubernetes and container performance.
- Search and vector retrieval (finding items by meaning).

**All 52 answers are here: Q209–Q260.** 30 are at Solution Architect level and 22 are at Enterprise Architect level. Each answer says which level it is.

The previous module is [Module 4 answers](#perf-m04). The next one is [Module 6 answers](#perf-m06). The titles are also in the [master index](#perf-index/h-module-5-runtime-data-access-and-platform-performance-q209-q260).

We checked product behaviour, defaults, limits, versions and dates in December 2026. We used Microsoft Learn and other official documents, listed under Sources.

- Where a question assumes something the documents do not confirm, the answer says so.
- Anything we could not confirm is marked "check the current docs".
- Code marked "shape only" shows the idea. It is not a tested script.
- Times, volumes and ratios that are not in a question are illustrative (made up as examples).
- No prices are given, except the figures in the questions.
- All companies and numbers in the questions are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem with no jargon. Then an everyday scene that works the same way, and where that comparison fails. |
| **1. Root cause / core challenge** | The resource that runs out first, and the hidden limit or link. How to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | First reduce the harm, then the lasting fix, then the guardrail (a check that stops it coming back). Enterprise Architect answers add the standard, funding or rules that make teams keep it. |
| **3. Key trade-offs** | What the fix costs. It ends with where the fix stops working. |
| **Edge cases and exceptions** | Unusual inputs, timing problems and platform exceptions that change the answer, and what to do about each. |
| **Follow-up** | The interviewer's harder next question, with a 2–3 sentence answer. |

Some root-cause sections end with a **worked example**. It runs the question's numbers through the sums. Each section ends with a **mini-challenge**, and the page ends with an eight-question quiz.

> **Interview tip:** Answer out loud before you read.
>
> - Spend 30 seconds naming the resource that runs out first, and give it a number.
> - Spend two minutes on the fix, in order.
> - Spend 30 seconds on trade-offs.
>
> Interviewers notice when you choose a bigger SKU (size or tier) before you name the real limit.

## Query plans, indexing and data-access patterns (Q209–Q217)

### Q209. Generic plan after five runs slows whale accounts

> **Scenario.** A payments ledger on Azure Database for PostgreSQL flexible server serves posting history through Npgsql with automatic statement preparation. Retail accounts have a few thousand postings. 300 company accounts have up to 30 million. After a statement runs five times on a pooled connection, the planner may switch to a generic plan (one plan for all values). Then company history p99 jumps from 9 ms to 2.4 s at random times. How do you prove the plan switch? Do you change plan caching, split the data into partitions, or give the huge accounts their own query path?

> **The idea:** A database may reuse one query plan for every value. A plan that suits small accounts can be very slow for huge ones.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the ledger shows customers their payment history. For normal accounts it is instant. For 300 big company accounts it sometimes takes more than two seconds, and it looks random. The cause is that the database has quietly started to reuse one way of fetching history. That way suits small accounts and is very bad for huge ones. The bank can least afford to upset those customers.

**The everyday analogy:** a tailor measures the first five customers of the day one by one. All of them are of average height. So after that, he cuts every suit from one standard pattern. Then a basketball player walks in.

The comparison fails in one way. The database decides for each connection, not for the whole shop. Every pooled connection (a connection kept open and reused) has its own "first five customers" and its own pattern. So the slow responses look random.

#### Architectural answer

**1. Root cause / core challenge**

There are two thresholds, one after the other. One is in the driver (the database library) and one is in the server.

- **Npgsql** prepares a statement on the server only after `Auto Prepare Min Usages` runs on that physical connection (default 5). It does this only if `Max Auto Prepare` is above its default of 0.
- **PostgreSQL** then runs the prepared statement with custom plans (made for that exact value) for its first five executions. It takes the average of their estimated cost.
- It then builds a generic plan (one plan for all values). It uses that plan from then on if its estimate is not much worse than the average (`plan_cache_mode = auto`).

So the switch happens at about the eleventh run on each connection, not the fifth. Each pooled connection decides for itself. That is why it looks random.

**Why the generic plan hurts whales** (the huge accounts):

- A generic plan cannot see the account ID.
- It estimates `account_id = $1` from average statistics. With millions of accounts, the average is a few thousand rows.
- So it chooses "fetch every posting for the account, then sort and take the page".
- That is about 3,000 rows for a retail account, but 30 million for a company account.
- This is about 10,000 times the work, so 9 ms becomes 2.4 s.

A custom plan sees the whale's ID in the most-common-values list (the database's list of frequent values). It then reads an index in date order instead.

**How to prove it:**

- `pg_prepared_statements` shows `generic_plans` and `custom_plans` for each session. Sample it from the app's own connections. Slow company calls appear only on sessions where the statement has become generic.
- PostgreSQL 19 adds counts of generic and custom plans to `pg_stat_statements`. Azure lists 19 as preview.
- `auto_explain` logs slow plans. You load it through `shared_preload_libraries` (this needs a restart on flexible server). Set `log_min_duration` near 500 ms. A generic plan shows `$1` where a custom plan shows the real ID.
- `EXPLAIN (GENERIC_PLAN)` creates the generic plan when you want, so you can compare.

```mermaid
sequenceDiagram
    participant App as Ledger API
    participant Npg as Npgsql connection
    participant PG as PostgreSQL
    App->>Npg: Runs 1 to 5, unprepared
    Npg->>PG: Plan with literal values
    App->>Npg: Run 6
    Npg->>PG: PREPARE, then custom plans for runs 6 to 10
    App->>Npg: Run 11 onwards
    PG-->>Npg: Generic plan is cheap enough, reuse it
    App->>Npg: Whale account history
    PG-->>App: Reads 30 million rows then sorts, 2.4 s
```

**2. Production architectural fix**

1. **Reduce the harm today.** Change the planner setting only for the ledger's database role: `plan_cache_mode = force_custom_plan`. Role settings apply when a session starts, so restart the connections in the pool. Every call now pays the planning time, so measure it.
2. **Make the plan the same for any value.** This is the lasting fix.
   - Build an index on `(account_id, posted_at DESC, posting_id DESC)` that includes the columns you display.
   - Page with a keyset cursor (start after the last row you saw) and `LIMIT 50`.
   - The best plan is now the same for a retail account and a whale: read part of the index and stop after 50 rows.
   - Generic or custom no longer matters, so you can return the role to `auto`.
3. **Give whales a separate path only where their work is really different.** Mark the 300 accounts. Send their statements, exports and multi-year totals to different SQL text (so it gets its own plan). Or send them to daily balance snapshots, so a three-year total reads about 1,100 rows, not 30 million.
4. **Do not use partitioning (splitting a table into parts) to fix this.** Hash partitioning by account keeps a whale's 30 million rows in one partition. Monthly range partitioning is a choice about how long to keep data, not a plan fix.
5. **Guardrail.** Create a whale-sized account in the performance test environment. Run each history query more than 11 times on each connection. Fail the build if the plan changes.

```sql
-- shape only - check the current docs
ALTER ROLE ledger_api SET plan_cache_mode = force_custom_plan;

CREATE INDEX CONCURRENTLY ix_posting_acct_time
  ON posting (account_id, posted_at DESC, posting_id DESC)
  INCLUDE (amount, currency, reference);

-- keyset page: WHERE account_id = $1 AND (posted_at, posting_id) < ($2, $3)
-- ORDER BY posted_at DESC, posting_id DESC LIMIT 50
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| `force_custom_plan` for the role | Fixes it today, with no code change | Planning on every call. Every statement for that role loses plan reuse. |
| Plan-stable index plus keyset | One fast plan for every account | One extra index write for each posting. The API moves from page numbers to cursors. |
| Separate path for whales | Built for very large accounts | Two code paths. The whale mark must stay correct. |

**Where this stops working:** the history screen may get many optional filters (amount, other party, type, date). Then no single index serves every combination, and plans become unstable again. Move advanced search to a search index and keep the ledger query narrow.

**Edge cases and exceptions:**

- **Transaction-mode pooling breaks auto-prepare.** In this mode, a connection is shared again after each transaction. If you later add the built-in PgBouncer (a connection pooler), prepared statements need `pgbouncer.max_prepared_statements` above its default of 0. Set it, or turn auto-prepare off.
- **The role change does not reach open sessions.** `ALTER ROLE ... SET` applies to new sessions only. Since 9.0, the Npgsql `Connection Lifetime` defaults to one hour. Clear the pool on purpose during the change, or half the servers keep the old behaviour.
- **Statistics change over time.** A large group of new customers can change which accounts are in the most-common-values list. Raise the statistics target on `account_id`. Run the whale test again after each group joins.

#### Follow-up question and quick answer

> **Follow-up:** Why not set `force_custom_plan` for the whole server and stop there?
>
> **Quick answer:** It removes plan reuse for every statement on the server. This includes very frequent lookups, where planning is a large part of the cost. It also hides the real problem, a query whose best plan depends on the value. Use it on the role as a temporary fix, then fix the query design.

> 🔗 **Go deeper:** [Parameter sniffing, step by step](#db-execution-plans/h-parameter-sniffing-step-by-step) · [10. PostgreSQL: plans, top statements and generic plans](#db-execution-plans/h-10-postgresql-plans-top-statements-and-generic-plans) · [Q618. Prepared statements break under transaction pooling](#sa-m13/h-q618-prepared-statements-break-under-transaction-pooling)

### Q210. Twenty-three indexes cap flash-sale order inserts

> **Scenario.** A fashion marketplace's orders table in Azure SQL has 23 nonclustered indexes, mostly added over five years for office reports. During a flash sale, order inserts stop rising at 1,800 a second, and log write waits climb while CPU is at 55%. Each order now writes about 14 KB of log. Which indexes do you remove or move? What usage evidence covers a whole trading year, including peak-season reports? Where should those reports run instead?

> **The idea:** Every index must be updated on each insert, and that writes log. Too many indexes slow the busiest write path.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** each time a shopper places an order, the database must update 23 extra lookup lists (indexes). Most of them exist for reports that office staff read sometimes. During a sale, writing all those updates to the log (the database's journal) becomes the limit. So orders wait in a queue, although the processors are half idle. Shoppers wait at checkout so that a report every three months can run fast.

**The everyday analogy:** a hotel front desk copies every new guest's details into 23 record books. There are books for cleaning, the spa, the laundry and the minibar. One is for a manager who left in 2021. On a wedding weekend, the queue reaches the car park. The limit is how fast the receptionists can write, not how fast they think.

The comparison fails in one way. You cannot just throw away the books that nobody opened this month. The Christmas audit may need one of them once a year.

#### Architectural answer

**1. Root cause / core challenge**

The limit is log throughput (how much log can be written each second), not CPU.

- 1,800 orders a second × 14 KB each
- = about **24.6 MiB a second** of log.

Azure SQL limits the log rate for each service objective (size and tier).

| Tier | Log rate limit |
|---|---|
| General Purpose (standard-series) | 4.5 MiB/s for each vCore (virtual CPU core), up to 50 MiB/s |
| Business Critical | 12 MiB/s for each vCore, up to 96 MiB/s |
| Hyperscale | 100 or 150 MiB/s, depending on hardware |

So a 6-vCore General Purpose database stops at 27 MiB/s. That is very close to our 24.6, so there is almost no room left.

Where does 14 KB come from?

- Each insert writes the clustered row (the main copy of the row).
- It also writes one log record for each nonclustered index (extra index).
- Each record holds the index key, the clustering key and any included columns.
- There are 23 indexes, and several are wide, with `INCLUDE` lists for reports.
- Page splits (a full data page dividing into two) happen on indexes keyed by random values.

All of this adds up quickly.

**How to prove it:**

- `sys.dm_db_resource_stats`: `avg_log_write_percent` stays near 100% while CPU is at 55%.
- Waits: `LOG_RATE_GOVERNOR` means you reached the tier's log limit. `WRITELOG` alone means slow commits on the log disk. These two need different fixes.
- `sys.dm_db_index_operational_stats` on the orders table shows leaf inserts and page splits for each index. Rank the indexes by write cost.

**Worked example:**

- Suppose you drop or move 15 report-only indexes.
- The log for each order falls from 14 KB to 6 KB (illustrative, so measure it in a replay).
- The same 27 MiB/s limit then allows about 27 × 1,024 ÷ 6 ≈ **4,600 orders a second**.
- That is about 2.5 times today's limit, with no change of tier.

**2. Production architectural fix**

1. **Collect evidence for a year, not a week.**
   - `sys.dm_db_index_usage_stats` resets whenever the engine starts. In Azure SQL, failovers, scaling and maintenance restart it.
   - So copy it every day into a history table (or Log Analytics), and add up the copies.
   - Add Query Store (the built-in history of queries and plans). Search the stored plans for each index name to find the queries that use it.
   - Query Store keeps only its set time window, so export plans before they are deleted.
2. **Include the peak season on purpose.**
   - A Black Friday or year-end report may run on only four days a year.
   - Until you have 12 months of history, ask each report owner to list their seasonal jobs.
   - Mark those indexes "seasonal", not "unused".
   - Automatic tuning's `DROP_INDEX` looks at only 90 days. It also does not drop unused indexes on Business Critical. So it cannot decide this for you.
3. **Put every index in a group.**
   - OLTP-critical (used by order, payment or delivery work). OLTP means the live transaction work.
   - Report-only.
   - Duplicate (same first key columns as another index).

   Merge duplicates first, because that costs you nothing.
4. **Move reports away from the write path in the right way.**
   - A readable replica (a read-only copy) does not help here. Replicas are exact physical copies, so the primary still updates every index.
   - Reports that need their own indexes must run on a copy with its own design.
   - Use Fabric mirroring into OneLake (stored by column, with no B-tree indexes to maintain). Or use a reporting database fed by change data capture (a stream of row changes).
   - Only after that, drop the report-only indexes from the OLTP table.
5. **Drop them in groups, outside sale periods.** Save the script that creates each index first. Disabling a nonclustered index removes its data. Turning it on again is a full rebuild that can take hours. Plan the undo time honestly.
6. **Guardrail.** Set a maximum number of indexes for busy OLTP tables (for example eight, illustrative). Enforce it in pull-request review. Add an alert when `avg_log_write_percent` is above 80% during load tests.

```sql
-- shape only - check the current docs
INSERT INTO ops.index_usage_history
SELECT SYSUTCDATETIME(), i.name, s.user_seeks, s.user_scans,
       s.user_lookups, s.user_updates
FROM sys.indexes AS i
LEFT JOIN sys.dm_db_index_usage_stats AS s
  ON s.object_id = i.object_id AND s.index_id = i.index_id
 AND s.database_id = DB_ID()
WHERE i.object_id = OBJECT_ID('dbo.orders') AND i.index_id > 1;
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Drop report-only indexes | Largest log saving for each order | Reports become slow or fail unless you move them first |
| Scale up a tier | Higher log limit at once | You pay every hour for extra writes that you could remove |
| Fabric mirroring for reports | No index cost on the primary. Fast column scans. | Nearly real time, not instant. New skills and capacity to pay for. |
| Readable replica | Moves report CPU and reads away | Does not reduce write cost at all |

**Where this stops working:** most of the 14 KB may be the order row itself (large JSON data, addresses and line items in one row). Then removing indexes soon gives no more gain. Make the row smaller, move large data out, or move to Hyperscale with its higher log limit.

**Edge cases and exceptions:**

- **Unique indexes enforce rules.** An index that nobody searches may still support a unique rule, such as one order for each payment reference. If you drop it, you remove a business rule, not just a lookup. Keep it, or move the rule somewhere else first.
- **Index hints cause clear failures.** A report with `WITH (INDEX(...))` fails completely when that index is gone. Before each group, search procedures and report SQL for hints.
- **The usage counter misleads for seasonal reads.** One yearly report counts as one scan. But that scan may be the CFO's (finance director's) year-end close. Judge usage by business importance, not by how often it runs.

#### Follow-up question and quick answer

> **Follow-up:** The finance director says the reports must stay on "the real data". Does that mean you cannot use mirroring?
>
> **Quick answer:** Agree how fresh the data must be, not where it lives. Mirroring and CDC (change data capture) copies are usually seconds to minutes behind. Show the measured delay at the top of the report. A figure that must be exact to the second, such as a report for the regulator, reads a saved copy of one moment anyway.

> 🔗 **Go deeper:** [3. Index usage: reads against writes](#db-indexing/h-3-index-usage-reads-against-writes) · [Q561. Log rate ceiling throttles a call-record loader](#sa-m12/h-q561-log-rate-ceiling-throttles-a-call-record-loader) · [Q564. Named replicas or Fabric mirroring per team](#sa-m12/h-q564-named-replicas-or-fabric-mirroring-per-team)

### Q211. Feed page issues 151 queries per render

> **Scenario.** A social network's feed shows 50 posts. Through its ORM (database mapping library), it loads each post's author, reaction counts and the viewer's relationship separately: 151 queries per page. Each query takes about 0.6 ms, so a page spends at least 90 ms in the database. At 120,000 pages a second, the PostgreSQL servers handle 18 million queries a second. Do you batch the lookups, copy the data into the feed item, or cache each item? How do you show the change in p99 and database cores?

> **The idea:** The N+1 pattern runs one query for a list, then more for each item. Fetch the items together instead.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** to show one screen of 50 posts, the app asks the database 151 small questions, one after another. Each answer is fast, but the waiting adds up to almost a tenth of a second before anything else happens. The database servers spend most of their effort on handling the requests, not on finding answers. Users see a slow feed, and the finance team sees a very large database bill.

**The everyday analogy:** you need 50 items from a small local shop. You walk there and back 151 times, once for each item and twice more for each thing you forgot. The shopkeeper is fast, but the walking is the problem. If you write one list, you make one or two trips.

The comparison fails in one way. Some answers are personal (whether you follow each author). The shop cannot keep them ready on a shelf for everyone. You still need to ask, but you can ask all at once.

#### Architectural answer

**1. Root cause / core challenge**

This is the N+1 pattern (one query for a list, then more queries for each item), repeated three times.

- There is 1 feed query.
- Then there are 50 × 3 lookups = **151 queries** in total.
- 151 × 0.6 ms = 90.6 ms of database time, one after another, for each page.
- 120,000 pages × 151 = **18.1 million queries a second**.

So the question's numbers agree. The delay and the CPU cores come from different places.

- **Delay.** The ORM waits for each lookup before it sends the next one. So the 90 ms is a minimum that no database tuning can remove. The p99 is worse. 151 calls in a row give 151 chances to hit a slow one, so most pages meet at least one very slow call.
- **Cores.** For a tiny query, the fixed work costs more than finding the row. The fixed work is the network round trip, the protocol, parsing, starting the query and switching between processes. Getting 50 authors in one indexed query does almost the same work as getting one.

**How to prove it:**

- A trace (a timeline of one request) of one feed page shows 151 database calls like steps in a staircase.
- `pg_stat_statements` shows three statements with very high `calls` and very low `mean_exec_time`. Each one returns one row per call.

**2. Production architectural fix**

Treat the three lookups separately, because their data behaves differently.

1. **Batch every lookup for each page (first, cheapest, biggest gain).**
   - Collect the 50 author IDs and run `WHERE id = ANY($1)`.
   - Do the same for reaction counts.
   - Do the same for the viewer's relationships (`follower = $viewer AND followee = ANY($authors)`).
   - Use the ORM's eager loading (load related data early) or a data loader for each request. Then the pattern cannot grow back.
   - Send the three queries together in one round trip. Npgsql can batch several statements.
   - 151 queries become 4, or 2 round trips.
2. **Denormalise (copy) data that is stable and shared.** The author's display name and picture URL rarely change. Copy them into the feed item when the post is sent to followers (fan-out), with a version number. Refresh them later when an author edits their profile. This removes the author lookup for most pages.
3. **Cache, item by item, data that is shared but changes often.** Reaction counts change all the time but do not need to be exact to the second. Keep them in Redis by post. Read 50 in one pipelined (sent together) multi-get, and accept a few seconds of old data. Never copy counts into feed items, or every like would rewrite millions of items.
4. **Keep each viewer's data as a batched query or a cache for that viewer.** The relationship is personal, so it cannot live in a shared feed item. One batched query per page is fine. For heavy users, cache the list of people they follow.
5. **Guardrail.** Set a query limit for each endpoint (for example "feed page: at most 5 queries", illustrative). Check it in integration tests by counting commands. Add an alert on database calls per request.

**Showing the result.** Run an A/B test (old and new side by side) on a fixed share of traffic, and report this:

| Measure | Before | After (illustrative) |
|---|---|---|
| Queries per page | 151 | 4 |
| Minimum database time per page | about 90 ms | about 3 ms, 2 round trips |
| Queries a second on all servers | 18.1 million | 480,000 |
| Database CPU | current level | measured drop, read from server metrics |

- Show p99 from the tracing tool, separately for each side of the test.
- Show database cores from the servers' CPU metrics, per 1,000 pages.
- Each batched query costs more than 0.6 ms. So report measured CPU as the saving, not query counts.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Batching | Largest drop in delay and cores, with a small code change | Bigger results. `ANY` lists need sensible size limits. |
| Copied author fields | Removes a lookup for most pages | Old names until refresh. Fan-out writes become bigger. |
| Cache for counts, by item | Takes the busiest reads off PostgreSQL | Old data, cache removal and one more system to run |

**Where this stops working:** feed pages may become very personal for each item (ranking signals for each viewer, privacy checks for each item). Then batching still keeps the query count low, but each batch becomes expensive.

At that point, build each viewer's feed page in advance in the ranking process, and read it in one call.

**Edge cases and exceptions:**

- **Repeated IDs in a batch.** Fifty posts may come from only twelve authors. Remove repeats before the `ANY` list. If not, the database and network handle the same author many times.
- **Deleted or blocked authors.** A batched lookup just returns fewer rows. Code written to load one item at a time may expect every post to find its author, and then fail. Handle missing keys on purpose and hide the post.
- **Cache stampede (many misses at once) on a very popular post.** When the cached count expires, thousands of pods miss at once and hit PostgreSQL together. Refresh busy keys early at slightly random times (jitter). Or let one request fill the cache while others serve the old value.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add read replicas to take the 18 million queries a second?
>
> **Quick answer:** Replicas only give you more capacity for wasted work. They do not remove the 90 ms minimum. They also add replication delay to a feed that shows your own new reactions. Remove the 147 extra queries first, then size replicas for what is left.

> 🔗 **Go deeper:** [Q93. Fourteen sequential Redis round trips per cart view](#perf-m02/h-q93-fourteen-sequential-redis-round-trips-per-cart-view) · [Deep dive 4 · Pagination with cursors](#sd-case-news-feed/h-deep-dive-4-pagination-with-cursors) · [Q216. Twenty ORM queries drive 70 percent of database load](#perf-m05/h-q216-twenty-orm-queries-drive-70-percent-of-database-load)

### Q212. Compatibility upgrade across 1,400 banking databases

> **Scenario.** A banking group must raise the compatibility level on 1,400 Azure SQL databases owned by 90 teams, to use newer query optimiser features. A trial on 60 databases made most workloads faster. But about 3% of queries became more than five times slower. One was a statement query that broke its speed target for a day before anyone noticed. How do you run the programme with Query Store baselines, checks that block slowdowns and clear ownership? What do you let automatic plan correction handle alone?

> **The idea:** A newer query optimiser can speed up most queries and slow down a few. Record how each one behaves before you change it.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank wants all its databases to use the newest rules for planning queries, because these make most queries faster. But a small share of queries become much slower. In the trial, one of them was a customer statement that stayed slow for a whole day before anyone saw it. Across 1,400 databases, "a small share" means thousands of queries. So the programme must find slowdowns by machine, not by luck.

**The everyday analogy:** a city moves 1,400 road junctions to a smarter traffic light system. Most junctions flow better, but a few with unusual shapes get badly blocked. You do not change them all in one night. You count the traffic at every junction first, change one area at a time, and give each junction's manager the old timing card.

The comparison fails in one way. The database can put one single query back on the old timing (with a hint or a forced plan) while everything else keeps the new one. This is far finer control than a traffic department has.

#### Architectural answer

**1. Root cause / core challenge**

Since compatibility level 130, new optimiser fixes and changes to row estimates arrive only in the newest level. The Azure SQL Database default for new databases is 170. Raising the level clears the database's plan cache (stored plans), like most `ALTER DATABASE` changes.

So every query gets a new plan under the new rules at once. Most plans get better. A few get their row estimates very wrong.

The real problem is the size of the estate.

**Worked example:**

- Suppose each database has about 300 query shapes that matter (illustrative).
- All databases together then hold 1,400 × 300 = 420,000.
- At the trial's 3%, that is about **12,600 queries that become five times worse or more**.
- They are spread across 90 teams. Nobody can review that by hand.

Why did nobody notice the statement query?

- It runs rarely, and in bursts.
- Nobody had an alert on that query, and CPU for the whole database looked fine.
- Automatic plan correction (`FORCE_LAST_GOOD_PLAN`, on by Azure default) needs enough runs to find and confirm a slowdown.
- Microsoft Learn says the check can take from 30 minutes to 72 hours for queries that run less often.

A rare query with a speed target is exactly the kind it handles worst.

**2. Production architectural fix**

1. **Ownership first.** In the CMDB (the list of all IT assets), link every database to an owner team and a tier (customer-facing with an SLO, or internal). An SLO is a promised target. Each team lists its queries with speed targets by `query_hash`. The data platform group owns the tools and the check. Each team approves its own databases.
2. **Record a baseline for a full business cycle.** Turn Query Store on, in `READ_WRITE` mode. Make it big enough that it does not become read-only. Record at least one month-end at the current level: time, CPU and logical reads for each query.
3. **Change in groups (waves).** Do internal databases first, then customer-facing ones in groups of about 50 (illustrative). Run the change and collect results with elastic jobs, outside busy business hours. The new planning costs CPU.
4. **Automate the slowdown check (regression gate).**
   - For 72 hours after each change, compare queries with their baseline. Check every query with at least N runs.
   - Is its p95 time or CPU more than twice the baseline? Then fix it automatically.
   - Attach a Query Store hint that keeps that query on the old optimiser level, or force its last baseline plan.
   - Then raise a ticket to the owner team.
5. **Create test traffic for rare queries.** A small test job runs each query with an SLO tag every hour, with realistic values. So the check sees it within an hour, not at month-end.
6. **Remove the hints over time.** Each hint is a debt. Owners fix the query or the statistics within 90 days (illustrative). The number of hints is a measure for the programme.

```sql
-- shape only - check the current docs
EXEC sys.sp_query_store_set_hints
  @query_id = 4711,
  @query_hints = N'OPTION (USE HINT(''QUERY_OPTIMIZER_COMPATIBILITY_LEVEL_160''))';
```

```mermaid
flowchart LR
  A["Baseline one<br/>business cycle"] --> B["Wave of about<br/>50 databases"]
  B --> C["Raise level<br/>off-peak"]
  C --> D{"Query over 2x<br/>baseline?"}
  D -->|"No"| E["Team signs off"]
  D -->|"Yes"| F["Hint or force<br/>old plan"]
  F --> G["Ticket to owner,<br/>fix within 90 days"]
  G --> E
  E --> B
```

**What automatic plan correction can handle alone:** frequent internal queries, where an older good plan is in Query Store and the slowdown comes from a plan change. Leave it on everywhere as a safety net.

**What it cannot handle:**

- Queries with an SLO.
- Rare queries.
- Slowdowns with no earlier good plan.
- Slowdowns that are not plan changes, such as a smaller memory grant (working memory for the query).

These go through the check.

**Success measures:** databases upgraded each month, SLO misses caused by the programme (target zero), CPU saved across all servers and hints still open. Report every month to the architecture board, and copy the risk team on SLO results.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Automated check with hints | Thousands of slowdowns held back without people | Tools to build. Hints hide problems until removed. |
| Automatic plan correction alone | Free and already on | Slow for rare queries. Cannot see slowdowns that are not plan changes. |
| Stay on the old level | No slowdowns | No database ever gets a new optimiser fix |
| Upgrade all at once | Fast | One bad night for 90 teams |

**Where this stops working:** some vendor applications and code build SQL with values written into the text. Each value then gets a new query ID, so a hint has nothing stable to attach to. Keep those databases on the old level and approve them with the vendor. Or fix the parameters first.

**Edge cases and exceptions:**

- **Query Store becomes read-only when full.** Then the baseline has gaps and the check has nothing to compare with. Check `actual_state` before each group, and size storage for a month-end.
- **Geo-replicas follow the primary.** Compatibility level is a database setting, so the copy in the other region changes too. Failover tests during the 72-hour watch must use the same check. If not, a slowdown appears first in the DR (disaster recovery) region.
- **Undo is quick but has a cost.** One statement sets the old level back, but it clears the plan cache again. Undo a database only when hints cannot control the slowdowns.

#### Follow-up question and quick answer

> **Follow-up:** A team asks to be excused for two years because its batch jobs are "too risky". Do you agree?
>
> **Quick answer:** Agree an exception with an end date, not an open one. Run the check on a restored copy of their database, so the risk is measured. Record the exception in the risk register with the CPU saving you lose. Batch jobs are the easiest work to run again and check, so two years is rarely needed.

> 🔗 **Go deeper:** [6. Compatibility level, PSP and Query Store hints](#db-execution-plans/h-6-compatibility-level-psp-and-query-store-hints) · [Automatic plan correction](#db-execution-plans/h-automatic-plan-correction) · [Q569. Forced plan that silently stopped forcing](#sa-m12/h-q569-forced-plan-that-silently-stopped-forcing)

### Q213. Deep offset pages from crawlers burn catalogue CPU

> **Scenario.** A homeware shop's category pages split results using OFFSET and FETCH over a table of 9 million products. Shoppers rarely go past page 5. But crawlers and price-collecting bots ask for pages beyond 4,000, and each reads and throws away up to 200,000 rows. These are 4% of traffic but use 60% of database CPU, and checkout p99 doubles during crawls. Do you use keyset pagination (continue from the last item), limit depth, serve deep pages from the search engine or slow the bots? What does each change break?

> **The idea:** Skipping rows still means reading them. So a very deep page costs far more than the first one.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** shoppers look at the first few pages of a category. Bots (automatic programs) ask for page 4,000. To show page 4,000, the database reads and throws away everything before it, every time. A small number of bot requests use most of the database's effort. Real shoppers pay for this with slower payments at checkout.

**The everyday analogy:** a cinema worker must take someone to seat 200,000 in a huge stadium. The only method he knows is to count every seat from the front row. Each request is honest, and each one costs him an hour. A numbered map ("row 4,000 starts here") would take him straight there.

The comparison fails in one way. The seats in this stadium keep moving, as products are added and sold out. So the "map" must be a bookmark of the last product seen, not a fixed seat number.

#### Architectural answer

**1. Root cause / core challenge**

`OFFSET n` is not a jump. The database must produce every row in sort order and throw away the first n. So the cost grows with depth. At 50 products a page, page 4,000 throws away 199,950 rows to return 50.

**Worked example:** the cost of one request in each group is its share of CPU ÷ its share of traffic.

- Deep pages: 60% ÷ 4% = **15** units each.
- Everything else: 40% ÷ 96% ≈ **0.42** units each.
- So one deep request costs about **36 times** as much as a normal one.

Checkout suffers because browsing and checkout share the same database CPU. The crawl is a noisy neighbour (one job that slows others).

**How to prove it:**

- Group queries in Query Store or `pg_stat_statements` by offset range. Record the page number as a query label or in the trace.
- Measure CPU time for each range.
- From Front Door logs, check which user-agents and networks (ASN) send the deep requests.

**2. Production architectural fix**

Do all of these in this order. First protect checkout, then make deep pages cheap, then decide who may go deep.

1. **Separate checkout today.** Send catalogue reads to a read replica (or a separate pool on the replica). Then a crawl cannot take CPU from checkout writes. This alone stops checkout p99 from doubling.
2. **Limit bots at the edge.** On Front Door, add a WAF (web application firewall) rate-limit rule by client IP, over one or five minutes. Match `page=` above a limit. On Premium, the managed bot protection rules let checked search engines through and block known bad bots. They can also send a JavaScript test to unknown bots.
3. **Move to keyset pagination.**
   - Replace "page N" with "after this product": `WHERE (sort_key, product_id) > ($last_key, $last_id) ORDER BY sort_key, product_id LIMIT 50`.
   - Add an index on those columns.
   - Every page, at any depth, is then one index search plus 50 rows.
   - Bots that walk all 180,000 pages (9 million ÷ 50) now cost 50 rows each, not 200,000.
4. **Limit numbered pages for people.** Offer page numbers up to about 20 (illustrative). After that, offer "next" links with cursors, filters and "sort by". Nobody clicks to page 4,000 by hand.
5. **Use the search engine for browsing.** Filtered and sorted browsing with facets (filter counts) belongs in the search index, which is built for it. For deep paging in large results, Microsoft Learn advises a sort order plus a range filter, not `skip`. This is because `skip` has a maximum (check the current docs). It is the same keyset idea.
6. **Give crawlers a better way in.** A sitemap that lists every product URL lets search engines reach rare products without walking the category pages.

```mermaid
flowchart LR
  R["Shopper or bot"] --> FD["Azure Front Door"]
  FD --> W{"Bot class and<br/>request rate"}
  W -->|"Bad bot or over limit"| X["Block or challenge"]
  W -->|"Allowed"| APP["Catalogue API"]
  APP --> K{"Within page 20?"}
  K -->|"Yes"| RR["Read replica<br/>keyset query"]
  K -->|"No"| S["Search index<br/>sort plus range filter"]
```

**3. Key trade-offs**

| Change | What it fixes | What it breaks |
|---|---|---|
| Keyset pagination | Same cost at any depth | No jump to page 3,217. Total page counts become estimates. Equal values need a unique second sort key. |
| Page depth limit | Removes the very expensive requests | Hurts search ranking (SEO) if only deep pages reach some products, so publish the sitemap first |
| Search engine for deep pages | Built for paging and facets | Index is seconds behind. Order can differ a little from the database. |
| Bot rate limits | Cuts traffic at the edge | May block real users who share one IP. Price collectors change IPs. |
| Read replica | Protects checkout | Stock and price on the replica can be behind. One more bill. |

**Where this stops working:** price collectors may use large groups of home internet addresses (residential proxies). Then limits by IP do very little, because every request comes from a new address. Then rely on a low cost per request, because keyset makes these pages cheap to serve.

Also group requests by client fingerprint, such as JA4 grouping on Front Door Premium (preview), instead of IP limits.

**Edge cases and exceptions:**

- **New products during a walk.** With offsets, a new product moves every later page, so users see some items twice or miss some. Keyset cursors do not move. Mention this as a gain in correctness.
- **Sort by price with many equal prices.** A cursor on price alone repeats or skips items with the same price. Always add `product_id` as the last sort key, and add it to the index.
- **Cursors in URLs get cached.** Front Door may cache cursor URLs for users who are not signed in. An old cursor can then point past deleted products. Return the next valid page, not an error.

#### Follow-up question and quick answer

> **Follow-up:** Marketing insists on "Page 1 of 180,000" on the screen. What do you say?
>
> **Quick answer:** An exact count needs a full count on every request, and it changes every minute. Show "about 9 million products" from cached statistics or the search engine's count, refreshed every few minutes. No shopper has ever checked this number.

> 🔗 **Go deeper:** [Deep dive 4 · Pagination with cursors](#sd-case-news-feed/h-deep-dive-4-pagination-with-cursors) · [Bot defence basics](#sd-resilience/h-bot-defence-basics) · [Deep dive 5: bots, scalpers and fairness](#sd-case-flash-sale/h-deep-dive-5-bots-scalpers-and-fairness)

### Q214. Index-everything defaults triple write RU across teams

> **Scenario.** A social network runs 300 Azure Cosmos DB containers owned by 25 teams. Nearly all use the default indexing policy, which indexes every property. Post, reaction and message documents have up to 80 properties, but each query filters on four or five. So each write costs about three times the RU of a tuned policy. The data platform group wants a standard. How do you prove the savings, control indexing policies across teams, and avoid breaking queries that nobody wrote down?

> **The idea:** Every indexed field makes each write cost more. Index only the fields that queries use.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the database is set to build a search entry for every one of up to 80 fields in every post, reaction and message. But queries only search by four or five fields. Every write pays for all 80. A fix saves a lot of money. But if you stop indexing a field that some forgotten query needs, that query becomes very expensive at once.

**The everyday analogy:** a delivery company scans every barcode on every parcel at every depot: sender, weight, box colour and a shop's loyalty code. This is because someone set the scanner to "everything" on the first day. Only five codes are ever used later. Turning the rest off speeds up every depot, unless some local office was quietly reading the loyalty code.

The comparison fails in one way. When Cosmos DB stops indexing a field, queries that used it do not fail. They quietly start reading everything (a scan). So the "local office" gets a huge bill, not an error.

#### Architectural answer

**1. Root cause / core challenge**

RU (request unit) is the Cosmos DB unit of cost for each operation. Microsoft Learn says the default policy indexes every property of every item. It also says that fewer indexed paths "can substantially reduce the latency and RU charge of write operations".

There are 80 properties, but only four or five are used in filters. So most of the index work for each write is waste. The question's 3× is the size of that waste.

**Worked example:**

- Suppose writes are 70% of the RU used by these containers (illustrative, so measure it).
- Suppose you cut write RU to a third.
- You save 0.7 × (2 ÷ 3) ≈ **47% of total RU**.

Index storage also falls, because an index on all properties can be bigger than the data itself.

The real risk is a gap in control. There are 300 policies and 25 teams, and no list of which paths (fields) queries use.

**2. Production architectural fix**

1. **Prove it on the biggest containers, by measuring.**
   - Rank containers by write RU from `CDBDataPlaneRequests` (request charge by operation type).
   - Take the top 20, which usually have most of the cost.
   - For each, copy the container into a test account with a tuned policy. Replay a day of writes and compare RU for each document.
   - Publish the saving for each container as a unit cost: RU for every 1,000 posts or messages.
2. **Make a list of the queries nobody wrote down.**
   - Send `QueryRuntimeStatistics` to Log Analytics for 30 to 60 days. Include a month-end and a big event.
   - Query text is hidden by default. The full-text query feature shows it, but it can show personal data. So agree this with the privacy team first.
   - Run each different query shape in pre-production (a test copy of production) with `PopulateIndexMetrics`. This shows the indexes it uses and could use.
3. **Build the new policy from evidence.**
   - The included paths are all the used paths put together, plus the partition key (the field that splits the data). Add the composite indexes (indexes on several fields) that the metrics suggest.
   - Containers with many writes use "exclude the root, include specific paths".
   - Containers with few writes may keep "include the root, exclude the large or unqueried paths".
4. **Release safely.**
   - Make all removals for a container in one policy change. Microsoft Learn says this keeps results consistent while the index changes.
   - It also says a removed path stops being used at once, so its queries go back to full scans.
   - Watch query RU and 429s (too many requests errors) for each container for a week.
   - Add any new index first. Wait for it to finish building before you remove the old one.
5. **Control it as code.** Each team keeps its indexing policies in its infrastructure code. A CI (build pipeline) check rejects an "index everything" policy on containers above an RU limit, unless there is a recorded exception. Teams still own their policies. The platform team owns the standard, the templates and the dashboard.
6. **Decide and measure.** The data platform group sets the standard, and the architecture forum approves exceptions. FinOps (the cloud cost team) reports RU for each document against the baseline. It also reports the autoscale maximums lowered because of this.

```json
{
  "indexingMode": "consistent",
  "includedPaths": [
    { "path": "/authorId/?" }, { "path": "/threadId/?" },
    { "path": "/createdAt/?" }, { "path": "/visibility/?" }
  ],
  "excludedPaths": [ { "path": "/*" } ],
  "compositeIndexes": [[
    { "path": "/threadId", "order": "ascending" },
    { "path": "/createdAt", "order": "descending" } ]]
}
```

This shows the idea only (check the current docs). Add the partition key path explicitly.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Exclude root, include few paths | Lowest write RU. New fields cost nothing. | A new query on a new field scans until someone adds its path |
| Include root, exclude big paths | Safer for one-off queries | Every new property is indexed by default. Smaller savings. |
| Central approval of every change | Consistency | Slows 25 teams down. Use templates and CI instead. |

**Where this stops working:** some containers serve truly open-ended queries, such as trust and safety investigations. They need wide indexing. Move that work to a copy of the data for analysis. Do not keep 80 indexed paths on the write path for it.

**Edge cases and exceptions:**

- **The partition key is not indexed with "exclude root".** Microsoft Learn warns that queries that filter on it then do full scans. Include it on purpose in every template.
- **Undo is not instant.** Removing a path works at once. Adding it back needs the index to be rebuilt, which uses RU and time. Keep the old policy in source control. Undo early, at the first jump in RU, not after a day.
- **`id` and `_ts` are always indexed** in consistent mode. TTL (automatic expiry) needs consistent indexing. Do not promise savings on fields you cannot turn off.

#### Follow-up question and quick answer

> **Follow-up:** A team says its policy is "nobody else's business" because it pays for its own RU. What do you say?
>
> **Quick answer:** The team pays for RU, but the group pays for account limits, reserved capacity and incidents. Make the standard the default template. Let a team do something different with a written reason and its own unit-cost line on the FinOps dashboard. Most teams choose the template when the number has their name on it.

> 🔗 **Go deeper:** [Cosmos DB: index everything, then take it back](#db-indexing/h-cosmos-db-index-everything-then-take-it-back) · [12. Cosmos DB: read query and index metrics](#db-execution-plans/h-12-cosmos-db-read-query-and-index-metrics)

### Q215. Key lookups blow a 15 ms fraud read budget

> **Scenario.** A card company's real-time fraud scoring reads each card's last 30 days of transactions from Azure SQL Hyperscale, within 15 ms. A nonclustered index on card ID causes a key lookup (a second read) for every row. That is about 90 for a normal card but 20,000 for heavy business cards, whose p99 reaches 45 ms when data is not in local cache. Do you build a covering index (holds all needed columns), reorder the table by card, calculate running totals in advance or move features to another store? What does each cost when writing?

> **The idea:** An index that lacks a needed column forces a second read for every row. That matters when one key has thousands of rows.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** before it approves a card payment, the fraud system looks at the card's spending in the last month. It has 15 ms to do this. For most cards, that is 90 transactions, which is easy. For busy business cards, it is 20,000. Each one needs a separate trip into the main table. When that data is not cached nearby, the check takes three times too long. A slow fraud check means a payment is refused or fraud gets through.

**The everyday analogy:** a hospital index card shows where each of a patient's visit records is stored. For most patients, that means a few trips to the basement. For a patient with 20,000 visits, the clerk makes 20,000 trips, because records are filed by date, not by patient. A summary sheet in the index drawer, or filing each patient's records together, saves the walking.

The comparison fails in one way. Part of the basement is in another building (Hyperscale page servers). A trip that does not find the record on local shelves costs much more.

#### Architectural answer

**1. Root cause / core challenge**

The nonclustered index finds the card's rows quickly. But every column that the index does not hold needs a **key lookup**: a second read in the clustered index (the main table). The table is sorted by transaction time or ID. So a card's 20,000 rows are on up to 20,000 different pages (blocks of data).

**How many pages are read:**

- With key lookups: up to 20,000 random pages from the main table, about 160 MB of 8 KB pages, for one card.
- With a covering index: 20,000 rows × about 60 bytes of the needed columns (illustrative) ≈ 1.2 MB. That is about **150 pages next to each other**.

That is more than a hundred times fewer pages. On Hyperscale, this matters even more:

- Pages that are not in memory (the buffer pool) or in the local RBPEX cache come from remote page servers.
- With 20,000 pages for each heavy card, they cannot all stay cached across all cards.

A normal card's 90 lookups are fine either way. That is why only business cards miss the target.

**How to prove it:**

- Actual query plans show the Key Lookup step running 20,000 times, with the `ActualPageServerReads` value.
- Query Store shows page-server reads for each run of the scoring query.
- Traces in the fraud service show p99 for each card size group.

**2. Production architectural fix**

1. **Covering index first (takes days, small change).** A covering index holds every column the query needs. Replace the card index with `(card_id, txn_time DESC) INCLUDE (amount, mcc, country, channel, outcome)`, built online. The 30-day read becomes one range read of about 150 pages. Write cost: one existing index row for each insert becomes wider. That adds log bytes for each transaction, but no extra index.
2. **Limit the read.** Select only the needed columns. Filter on `txn_time` for 30 days, so the range never grows with the card's history.
3. **Calculate running totals in advance for heavy cards.**
   - Keep one summary row (bucket) for each card for each day: count, sum, number of different merchants and largest amount.
   - Update it as transactions arrive.
   - The model reads 29 daily rows plus today's raw rows, a few hundred rows at most.
   - Update the summaries later from the change stream (the flow of new changes).
   - Keep today as raw rows, so sudden fraud in the last minutes is still seen. The update delay is the cost to watch.
4. **Keep two options for later.** These are reordering the table (reclustering) and a separate feature store. Both are bigger bets, shown in the table.
5. **Guardrail.** Add an alert on page-server reads for each scoring query. In every release, load test with a made-up card that has 20,000 transactions.

```sql
-- shape only - check the current docs
CREATE INDEX ix_txn_card_time
ON dbo.card_txn (card_id, txn_time DESC)
INCLUDE (amount, mcc, country, channel, outcome)
WITH (ONLINE = ON, DROP_EXISTING = ON);
```

**3. Key trade-offs**

| Option | Read gain | Cost on writes |
|---|---|---|
| Covering index | About 100 times fewer pages for heavy cards | Wider index rows: more log for each insert and more storage |
| Recluster by card and time | Every column is covered, so no lookups at all | Inserts go into the middle of the table for each card, which splits pages. Every other index holds the wider key. A large online move. |
| Daily summaries | Reads a few hundred rows, the same for any card | A second write for each transaction, or a later process with delay. The summary logic needs testing. |
| External feature store | Reads under 1 ms | Writes go to two places, data can drift apart, and one more system sits in the payment approval path |

**Where this stops working:** the model may need each transaction in order (for example, the last 500 events), not totals. Then even a covering index reads too much for very heavy cards. Keep a limited, ready-made list for each card in a fast store, and accept the cost of writing twice.

**Edge cases and exceptions:**

- **Late transactions.** Offline or reversed payments arrive hours later. They belong to yesterday's summary, which was already calculated. Calculate that day again when a late one arrives. If not, the total shows too little spending.
- **Cards that become heavy overnight.** A new company vehicle card can go from 90 to thousands of transactions in a week. Group cards by recent volume, not account type, and check again every day.
- **Failover to a cold copy.** After a failover, the new primary's RBPEX cache is empty, and p99 rises for every card for a time. Send scoring reads to a warm high-availability replica. Or load the busy data into cache before you move traffic.

#### Follow-up question and quick answer

> **Follow-up:** The fraud team says summaries lose information, and they want raw rows. How do you stay within the time limit?
>
> **Quick answer:** Give them raw rows for the most important recent period (today and yesterday) and summaries for the rest. Measure how much better the model is with and without the older raw rows. If the gain is real, use that number to fund the feature store. If not, the mixed design stays.

> 🔗 **Go deeper:** [Non-clustered indexes and the key lookup](#db-indexing/h-non-clustered-indexes-and-the-key-lookup) · [Covering indexes and INCLUDE](#db-indexing/h-covering-indexes-and-include) · [Q560. Hyperscale remote reads slow the nightly scan](#sa-m12/h-q560-hyperscale-remote-reads-slow-the-nightly-scan)

### Q216. Twenty ORM queries drive 70 percent of database load

> **Scenario.** A retail group's 60 services share eight PostgreSQL clusters. `pg_stat_statements` shows that 20 queries created by the ORM use 70% of database time. Each team believes its queries are fine. Database admins see the generated SQL only after release, and the clusters were made bigger twice this year. How do you set a query budget for each endpoint, require query plan evidence before release and share ownership of the biggest queries? How do you show the board the upgrade you avoid?

> **The idea:** Tools can generate costly queries that nobody reads. Give each important query an owner and a limit.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** twenty database queries use most of the group's database capacity. Programming frameworks wrote them automatically, not people. Nobody owns them as a set. Each team thinks its own queries are fine. The database experts see them only after they are live. So far, the group's answer has been to buy bigger servers, twice in a year.

**The everyday analogy:** in a shared office kitchen, 20 recipes use 70% of the gas. Each cook thinks their dish is reasonable. The gas bill arrives every month with no names on it, and the building owner's answer is a bigger gas supply. Put a meter on each cooker ring and a name on each recipe, and the worst three are rewritten in a week.

The comparison fails in one way. A framework writes these "recipes". So the cook may never have seen the instructions their code created.

#### Architectural answer

**1. Root cause / core challenge**

The problem is that nobody can see the queries or owns them. The technical causes are common ones.

An ORM creates SQL from code. So the people who own the code rarely read the SQL. The people who read the SQL do not own the code. Usual causes behind the top 20:

- N+1 loading (one query for a list, then one more for each item).
- Selecting every column for list screens.
- Offset paging.
- Missing composite indexes (indexes on several columns).
- Filters that convert a value's type, so an index cannot be used.

**Worked example:**

- 70% of database time is in 20 statements.
- Suppose fixes halve their time (illustrative, and often more).
- All the servers then free 0.7 × 0.5 = **35% of database time**.
- Two size increases this year roughly doubled the cores twice.
- So 35% spare capacity is about one size step you do not need.

That is the number for the board. Show it as cores avoided, and their yearly cost from the group's own price list.

**2. Production architectural fix**

1. **Name an owner for every top statement.**
   - Set `application_name` for each service, so `pg_stat_statements` and `pg_stat_activity` show who sent what.
   - Link statements to endpoints using OpenTelemetry (a tracing standard) database spans, which carry the service and route.
   - Note that `pg_stat_statements` groups by statement shape. So two services that send the same SQL share one row. Traces separate them.
2. **Hold a weekly review of the top statements.** It takes thirty minutes, with one DBA (database administrator) and the owners of the top 20. Each statement gets a named owner team, a helper DBA and a target. The list is public, sorted by total time, and changes as fixes arrive.
3. **Set query limits (budgets) for each endpoint.** For the 30 busiest endpoints, agree a maximum per request for statements and database milliseconds. For example, a product page gets 6 statements, 8 ms (illustrative). Enforce this in two places:
   - In integration tests, count commands with the ORM's interceptor or statistics. Fail the build if it goes over the limit.
   - In production, count statements per request from traces, and alert on the trend.
4. **Require query plan evidence in each pull request.**
   - A CI job runs the changed endpoints against a masked (personal data hidden) copy at production size.
   - It records the generated SQL and `EXPLAIN (ANALYZE, BUFFERS)` for new or changed statements, and adds them to the pull request.
   - DBAs review only statements that read more buffers (data pages) than the limit.
   - So they see the riskiest SQL before release, not all SQL after it.
5. **Require evidence before bigger servers.** The next request for bigger servers must show the status of the top 20. You can still buy cores, but not as the first answer.
6. **Do it in stages.**
   - Weeks 1 to 8: fix the top 20.
   - Next quarter: limits on the 30 busiest endpoints.
   - After that: CI plan evidence for every service.

```sql
-- shape only - check the current docs
SELECT s.queryid, d.datname, r.rolname,
       s.calls, round(s.total_exec_time) AS total_ms,
       round(100 * s.total_exec_time / sum(s.total_exec_time) OVER (), 1) AS pct,
       s.rows / NULLIF(s.calls, 0) AS rows_per_call
FROM pg_stat_statements s
JOIN pg_database d ON d.oid = s.dbid
JOIN pg_roles r ON r.oid = s.userid
ORDER BY s.total_exec_time DESC
LIMIT 20;
```

**Who decides and how to measure success.** The architecture board sets the limit policy. The data platform group owns the tools and the review. Product teams own the fixes. Measure:

- Database vCore-seconds (one core used for one second) for every 1,000 orders.
- The share of time in the top 20.
- Months since the last size increase.

**3. Key trade-offs**

| Action | Gain | Cost |
|---|---|---|
| Weekly top-20 review | Quick gains and a shared language | DBA time. Needs a leader with authority. |
| Endpoint limits in tests | Stops slowdowns where they start | Limits need tuning, and teams will argue about them |
| CI plan evidence | DBAs see risky SQL before release | You must build and refresh a masked, production-size dataset |
| Keep buying bigger servers | No change in process | Cost keeps adding up. The next bad query uses the new spare capacity. |

**Where this stops working:** the load may be needed, not wasted. For example, the top statements may already be index reads that return exactly what the page needs. Then limits only move the work around. The answer then is in the design: caching, read replicas or a separate read copy shaped for each use.

**Edge cases and exceptions:**

- **`IN` lists create many statements.** Some ORMs create a different statement for every list length. So one query appears as hundreds of rows and drops out of the top 20. Use array parameters (`= ANY($1)`) so it counts as one.
- **ORM upgrades change everyone's SQL at once.** A new framework version can rewrite thousands of statements overnight. Treat an ORM upgrade as a performance change. Run the plan evidence job on all services first.
- **Teams may cheat the limits.** A team over its statement limit may split the work into two internal calls. Set the limit on the whole user request, measured from traces, not on each service.

#### Follow-up question and quick answer

> **Follow-up:** The board asks why it should fund this instead of one more size increase, which is "only a settings change".
>
> **Quick answer:** Show both options over 12 months. A size increase costs money every month, and the same habits use up the extra capacity. The programme is a one-time cost that frees about a third of database time. Then show vCore-seconds for every 1,000 orders falling each month, so the saving is seen, not just promised.

> 🔗 **Go deeper:** [Q211. Feed page issues 151 queries per render](#perf-m05/h-q211-feed-page-issues-151-queries-per-render) · [10. PostgreSQL: plans, top statements and generic plans](#db-execution-plans/h-10-postgresql-plans-top-statements-and-generic-plans) · [Q187. Four hundred small regressions slow the feed](#perf-m04/h-q187-four-hundred-small-regressions-slow-the-feed)

### Q217. Jsonb GIN indexes outgrow the profile table

> **Scenario.** A social network keeps 900 million user profiles in PostgreSQL, with flexible fields in a jsonb column. Over two years, 30 feature teams added GIN indexes for their own filters. The indexes are now three times the size of the table. Profile updates take 18 ms instead of 3 ms, and replicas fall behind during sign-up peaks. How do you decide which fields deserve real columns, which indexes stay, and who controls a shared table that every team writes to?

> **The idea:** Indexes on flexible fields make updates more expensive. Fields that many teams filter on deserve real columns.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the user profile table lets teams store any extra fields they like in one flexible column (jsonb, which holds JSON data). Thirty teams each added their own search index on it. Now the indexes are three times bigger than the data. Every profile change must update all of them. So saving a profile takes six times longer, and the database read copies fall behind when many people sign up.

**The everyday analogy:** a block of flats has one shared notice board. Each of 30 residents' groups keeps its own card list of everything on the board. Each time someone moves a notice, all 30 lists must be updated, even the list that only follows lost cats.

The comparison is stronger in real life than it looks. In PostgreSQL, a change to any part of the flexible column counts as "moving the notice" for every index on that column. This happens even when no index cares about the changed field.

#### Architectural answer

**1. Root cause / core challenge**

Three effects add to each other.

- **No more HOT updates.** A HOT update changes a row without touching the indexes. PostgreSQL can do this only if the update changes no column that an index uses, and the page has room. With GIN indexes (for searching inside values) and expression indexes on the jsonb column, every change to any field is not HOT. So it adds new entries to **every index on the table**, including normal B-tree indexes.
- **GIN indexes on whole documents are big.** The default `jsonb_ops` class indexes every key and value. So each profile adds many entries to each GIN index. Thirty such indexes explain why the indexes are three times the table size.
- **WAL volume.** WAL (write-ahead log) is PostgreSQL's journal of changes. Every extra index entry goes into WAL. Replicas must apply it one step at a time. Peak sign-ups add many more writes, so the replicas fall behind.

The update time grows from 3 ms to 18 ms for two reasons. There are more index entries for each update. Also, GIN sometimes has to clean its pending list (waiting entries) during a user's update.

**How to prove it:**

- `pg_stat_user_tables`: compare `n_tup_hot_upd` with `n_tup_upd`. The HOT share is probably near zero.
- `pg_stat_user_indexes`: record `idx_scan` for each index every day for three months (counters can reset). Also record `pg_relation_size`.
- `pg_stat_statements`: check `wal_bytes` for each call of the profile update.
- Compare replica delay with the write rate during sign-up peaks.

**Worked example:**

- Normal case: a HOT update changes only the table row (the heap).
- Now: an update writes the row plus 30 GIN index entries.
- WAL for each update grows by about ten times (illustrative, so measure `wal_bytes` before and after).
- Getting HOT updates back for the common case removes nearly all of the extra.

**2. Production architectural fix**

1. **Separate fields that change often from indexed data.** Move often-changed fields (last seen, counters, setting switches) out of the jsonb column. Put them in a small side table, or in typed columns that no index uses. Most profile writes then become HOT again. This is the biggest single gain.
2. **Turn fields that many teams filter on into real columns.** Do this when:
   - Several teams or busy code paths filter on the field.
   - It has a stable data type.
   - It is selective (it matches only a small share of rows).

   Give it a B-tree index, or a partial index (only some rows) if most rows are empty. Fill the new column in small, slowed-down batches.
3. **Remove GIN indexes.** For each index, ask two questions. Does a team own it? Is `idx_scan` above zero over three months? If it has no owner or is not used, announce it, wait two weeks, then run `DROP INDEX CONCURRENTLY`. Indexes that stay and only need "contains" checks (`@>`) move to `jsonb_path_ops`. It supports fewer operators, but is faster for those it supports. A small expression index on one key is better than a GIN index on the whole document.
4. **Serve rare filters somewhere else.** Ten teams that filter on their own fields do not need the main table. Feed a search index or a team read copy from change data capture (a stream of row changes), and query that.
5. **Manage the table like a product.** The profile platform team owns the table and its design. The rules:
   - New indexes or new columns get a short design review with an estimate of write cost.
   - Set a write limit: profile update p99 at most 5 ms, and WAL for each update below a set amount (both illustrative). Check it with a replay in pre-production.
   - Every index has a named owner team in a list. Indexes with no owner are removed after notice.
   - The architecture forum settles arguments. Success means the HOT share, update p99 and replica delay at peak.

```sql
-- shape only - check the current docs
SELECT relname,
       n_tup_upd,
       n_tup_hot_upd,
       round(100.0 * n_tup_hot_upd / NULLIF(n_tup_upd, 0), 1) AS hot_pct
FROM pg_stat_user_tables
WHERE relname = 'profile';

SELECT indexrelname, idx_scan,
       pg_size_pretty(pg_relation_size(indexrelid)) AS size
FROM pg_stat_user_indexes
WHERE relname = 'profile'
ORDER BY pg_relation_size(indexrelid) DESC;
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Side table for often-changed fields | HOT updates return and WAL drops | Some screens need a join or a second read |
| Turn fields into columns | Small B-tree indexes, typed data and good statistics | Schema changes and data filling on 900 million rows |
| Remove GIN indexes with no owner | Large saving in writes and storage | Some team's filter becomes slow. Give notice and another option. |
| Read copies fed by CDC (change data capture) | Teams filter freely, away from the write path | Seconds of delay. More data pipelines to run. |

**Where this stops working:** most teams may truly need to filter on any field, at any time, with live results. Then PostgreSQL is the wrong store for that kind of use. Keep the official profile in PostgreSQL. Put searching and user grouping in a search or analytics system.

**Edge cases and exceptions:**

- **Filling a new column is itself a flood of writes.** It updates 900 million rows, not HOT, with matching WAL. Do it in batches, slow it down when replica delay grows, and pause during sign-up peaks.
- **Mixed types inside jsonb.** The same key may hold `"42"` (text) in some rows and `42` (number) in others. A type conversion then fails halfway. Check the values first and decide how to convert them.
- **`DROP INDEX CONCURRENTLY` cannot run inside a transaction block.** So migration tools that wrap every step in a transaction will fail on it. Run it as a separate step without a transaction.

#### Follow-up question and quick answer

> **Follow-up:** A team says its GIN index is only "a few gigabytes". Why should it go?
>
> **Quick answer:** The size is not the cost. The effect on every update is the cost. Any index on the jsonb column stops all profile updates from being HOT. So one small index can cost as much write time as a large one. Offer the team a read copy or a real column, and remove the index once that works.

> 🔗 **Go deeper:** [HOT updates and fillfactor: the update that skips the indexes](#db-postgres-mvcc/h-hot-updates-and-fillfactor-the-update-that-skips-the-indexes) · [Q604. Growing jsonb document rewritten at every step](#sa-m13/h-q604-growing-jsonb-document-rewritten-at-every-step) · [Q603. One updated at index that tripled WAL](#sa-m13/h-q603-one-updated-at-index-that-tripled-wal)

> **Mini-challenge:** *(Solution Architect)* A marketplace's seller portal lists orders 50 to a page with `OFFSET`. It reads from PostgreSQL through Npgsql auto-prepare. Most sellers have about 2,000 orders. 40 very large sellers have 12 million each, and their matching scripts read every page every night. Each page then gets every order's buyer with its own 0.5 ms query. The team suggests `force_custom_plan` for the whole server plus a bigger SKU. How much work is one large seller's nightly run, and what would you build instead?

<details><summary>Answer</summary>

12 million ÷ 50 = 240,000 pages. `OFFSET` produces and throws away every earlier row. So page k reads 50k rows. For the whole 12 million rows:

- 50 × (240,000 × 240,001 ÷ 2) ≈ **1.4 trillion rows**.
- That is about 120,000 times the useful work ([Q213](#perf-m05/h-q213-deep-offset-pages-from-crawlers-burn-catalogue-cpu)).

The buyer lookups add 12 million queries. That is about 6,000 seconds (100 minutes) of database time, one after another ([Q211](#perf-m05/h-q211-feed-page-issues-151-queries-per-render)).

Neither suggestion changes this. A bigger SKU only reads faster. `force_custom_plan` for the whole server removes plan reuse for every statement, just to fix one query that depends on its value ([Q209](#perf-m05/h-q209-generic-plan-after-five-runs-slows-whale-accounts)).

Build this instead:

- A keyset cursor on an index over `(seller_id, created_at DESC, order_id DESC)`. Every page becomes one index search plus 50 rows. Small and giant sellers get the same plan, so generic plans no longer matter.
- Batched buyer lookups with `= ANY($1)`: 2 queries a page, not 51.
- Even better, give the matching scripts a bulk export job instead of the screen's API.

</details>

## Connection pools, thread pools and async starvation (Q218–Q226)

### Q218. Card-scheme calls exhaust SNAT ports to one endpoint

> **Scenario.** A payment coordinator service on AKS sends 6,000 authorisations a second to one card-scheme address through a NAT gateway with a single public IP. The client opens a new TLS connection for every call. At peak, 2% of calls fail to connect, though the scheme reports no problem. The gateway documents 64,512 SNAT ports (outgoing port numbers) per IP, a 50,000-connection limit per IP to one destination, and port reuse timers. Use these to show why it fails. Do you add IPs, reuse connections or both?

> **The idea:** Each outgoing connection uses a port number, and closed ports can't be reused at once. Keep connections open and reuse them.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every card payment opens a new secure connection to the card scheme (the card network), uses it once and throws it away. The network gateway can keep only a limited number of connections to one destination. Each closed connection still holds its place for about a minute. At peak, the places run out and some payments cannot even connect. The card scheme sees nothing wrong, because those calls never reach it.

**The everyday analogy:** a car parking service outside one restaurant has 50,000 tickets. A guest uses a ticket for a two-minute visit. After the car leaves, the ticket rests for 65 seconds before it can be given out again. At 6,000 guests a second, the resting tickets fill up long before new ones run out.

The comparison fails in one way. Tickets for a different restaurant can be reused at once. The same SNAT port (the number the gateway uses for one outgoing connection) can serve different destinations at the same time. Only the one busy destination runs out.

#### Architectural answer

**1. Root cause / core challenge**

Microsoft Learn's NAT Gateway pages give these numbers:

- Each public IP gives **64,512 SNAT ports**.
- Connections to the same destination need different ports. A gateway supports up to **50,000 open connections for each public IP to the same destination**.
- A port closed with FIN (normal close) waits **65 seconds** before reuse to the same destination. With RST (forced close), it waits **16 seconds**. Microsoft Learn adds that these timers may change, so do not depend on them exactly.

Ports held ≈ new connections each second × (connection life + waiting time).

| Close type | Ports needed | Compared with 50,000 |
|---|---|---|
| FIN | 6,000 × about 65 s ≈ **390,000** | Nearly eight times too many |
| RST | 6,000 × 16 s = **96,000** | Still almost double |

So one IP can keep up only about 50,000 ÷ 65 ≈ 770 new connections a second (FIN), or about 3,100 (RST).

**Read the 2% honestly.** If every call really opened a connection, this maths says most calls would fail, not 2%. So the client probably reuses connections most of the time. Many HTTP clients open a new one only when all pooled connections are busy.

The real rate of new connections is then just above the limit, and it rises when the scheme is slow. Prove which it is. Do not guess.

- NAT gateway metric `SNATConnectionCount`, split by `ConnectionState`: any `Failed` count above zero means ports ran out or the destination limit was hit.
- Compare `TotalConnectionCount` with the limits.
- Count TLS handshakes (secure connection set-ups) each second in the client, with a counter or a trace field. About 1 handshake per call proves the problem.

**2. Production architectural fix**

1. **Pool connections. This is the fix.** A connection pool keeps connections open and reuses them.
   - Little's law says: connections in use = requests each second × time for each one.
   - 6,000 a second × 60 ms (illustrative) = **360 connections** across all pods.
   - That is under 1% of one IP's limit for one destination, with no waiting ports.

   Set up one long-lived client for each destination with a size-limited pool, and keep connections alive:
   - Set the idle timeout below the NAT Gateway default of 4 minutes for TCP, or use TCP keepalives. Then the gateway does not silently drop idle connections.
   - Give each connection a life of a few minutes, so DNS changes at the scheme are noticed.
   - Use HTTP/2 if the scheme supports it. It sends many calls over one connection.
2. **Add a second IP for spare capacity and safety, not as the fix.** To open a connection per call, you would need eight to ten IPs (FIN timers). That is close to the gateway maximum of 16, and it only makes the problem bigger. Two IPs give room for retries and sudden peaks.
3. **Check the scheme's allowlist first.** Card schemes usually accept only listed source IPs. A new IP that is not listed fails in a new way. So request the change before you attach the IP.
4. **Use a zone-redundant gateway** (one that runs in several data centre zones). StandardV2 covers several zones by default. A Standard gateway in one zone takes the payment path down when that zone fails.
5. **Guardrail.** Alert when `Failed` SNAT connections are above zero (Microsoft Learn's advised alert). Also alert when handshakes per call go above a small limit.

```csharp
// shape only - check the current docs
var handler = new SocketsHttpHandler {
    PooledConnectionLifetime = TimeSpan.FromMinutes(5),
    PooledConnectionIdleTimeout = TimeSpan.FromMinutes(2),
    MaxConnectionsPerServer = 200,      // per pod, sized from Little's law
    EnableMultipleHttp2Connections = true,
    KeepAlivePingDelay = TimeSpan.FromSeconds(60)
};
services.AddSingleton(new HttpClient(handler) { BaseAddress = schemeUri });
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Pool connections | No constant opening and closing. Saves one TLS handshake per call (time and CPU). | A limited pool makes calls wait during peaks. You must handle dead connections. |
| Add IPs only | No code change | Needs about eight IPs with FIN timers. Allowlist changes. The wasted work stays. |
| Both | Spare capacity and less waste | A second IP to register and watch |

**Where this stops working:** the scheme may close idle connections quickly, or limit open connections for each source IP below what Little's law says you need. Then pooling reaches the scheme's limit instead of yours. Agree connection limits with the scheme and spread the load across registered IPs.

**Edge cases and exceptions:**

- **Ports can run out on the node too.** A node is one server in the cluster. With overlay pod networking, pod traffic that leaves the virtual network (VNet) first takes the node's IP. Linux has about 28,000 temporary ports for each source IP by default. The side that closes first keeps the port in TIME_WAIT (a waiting state). One connection per call can use all node ports before the gateway limit. Pooling fixes both.
- **A pool that is too small.** If the scheme's delay triples during an incident, a pool sized for 60 ms makes requests wait inside the client. Size the limit for peak delay. Stop waiting for a connection quickly, so the payment service fails fast.
- **A longer idle timeout makes it worse.** Microsoft Learn says a longer TCP idle timeout holds ports longer and runs out sooner. Keep the 4-minute default and use keepalives.

#### Follow-up question and quick answer

> **Follow-up:** The security team wants a new TLS session for each payment approval, for "isolation". How do you answer?
>
> **Quick answer:** TLS already protects each message separately with encryption. A new handshake for each call adds no real protection, costs a round trip and CPU, and causes the outage you just analysed. Offer instead a connection life of a few minutes. On these long-lived connections, add certificate pinning (accept only a known certificate) or mutual TLS (both sides prove identity).

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Q135. SNAT exhaustion on App Service payment calls](#sa-m03/h-q135-snat-exhaustion-on-app-service-payment-calls) · [Q222. Partner connection budgets across 300 bank services](#perf-m05/h-q222-partner-connection-budgets-across-300-bank-services)

### Q219. Blocking JDBC call stalls a reactive event loop

> **Scenario.** A grocery platform's basket-pricing service runs on a reactive Java stack with eight event-loop threads per pod. A new offer lookup calls a JDBC database library directly on the event loop, taking 15 ms. At 3,000 requests a second per pod, p99 jumps from 25 ms to 1.8 s while CPU is at 30%, and adding pods barely helps. Why does one blocking call slow every request on the pod, and how do you prove it? Do you move it to other threads, make everything non-blocking or change the threading model?

> **The idea:** An event loop is one thread serving many connections. One call that waits blocks all of them.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the pricing service handles thousands of requests with only eight workers. This works only if no worker ever stops and waits. A new feature makes workers wait 15 ms for the database. While one waits, every request given to that worker waits too. Pricing a basket takes almost two seconds, although the servers look mostly idle.

**The everyday analogy:** a drive-through restaurant has eight windows, and each window serves one line of cars. One day, the worker at a window must walk to the storeroom for 15 seconds each time someone orders the new offer. Every car in that line waits, even cars that only want a coffee. Meanwhile, the worker's hands do nothing.

The comparison fails in one way. Real drivers would change lanes. In a reactive server, each connection is fixed to one event loop, so it cannot move.

#### Architectural answer

**1. Root cause / core challenge**

A reactive server shares thousands of connections among a few threads called event loops. A thread is one worker inside the program. Each connection stays on one loop for its whole life. This design expects each piece of work to take microseconds and never wait.

A JDBC call (the Java database library) is blocking. The thread sleeps for 15 ms while it waits for the database. Every other request on that loop waits behind it. This is called head-of-line blocking. So CPU stays at 30%, because threads are waiting, not working.

**Worked example (capacity of one pod):**

- A pod is one running copy of the service.
- Load on each loop: 3,000 ÷ 8 = 375 requests a second.
- If every request did the lookup, each loop could finish at most 1,000 ÷ 15 ≈ 67 a second. The pod would stop near 530 a second and fail completely.
- So only some requests can do the lookup. Say about one in eight does (illustrative).
- Then each loop is blocked for 375 × 0.125 × 15 ms ≈ 0.70 s of every second, plus its normal work.
- That is almost full. Request times are either tiny or 15 ms. This mix creates a long waiting tail such as 1.8 s.

**Why more pods barely help:** more pods lower the average. But the slowest requests are the ones stuck behind a blocked loop. Also, long-lived connections from the calling service stay fixed to the old pods and loops.

If the JDBC pool is small, the loop may also wait for a free database connection, much longer than 15 ms.

**How to prove it:**

- A thread dump (a snapshot of all threads) or a Java Flight Recorder profile shows event-loop threads inside JDBC socket reads. For Reactor Netty, these are `reactor-http-nio-*`.
- BlockHound (a test tool) in an integration test raises an error when a blocking call runs on a non-blocking thread. It names the line of code.
- Waiting-task metrics for the event loops rise with the share of offer traffic. Traces show a waiting gap before the request handler starts.

**2. Production architectural fix**

1. **Move the call off the loop today.** Wrap the repository call so it runs on `Schedulers.boundedElastic()`. Reactor provides this group of threads for blocking work. It has a maximum number of threads (by default ten times the CPU cores), and extra tasks wait in a queue. So it cannot create endless threads. The loop stays free, and the 15 ms happens on a worker thread.
2. **Cache the offers.** Offer rules rarely change. Keep them in memory in the service with a short TTL (time to live), and refresh them in the background. This removes almost all lookups. That matters more than where the lookups run.
3. **Long-term choice: one style for each service, not a mix.**
   - **Fully non-blocking:** use an R2DBC (non-blocking database) driver for the offer query. It matches the rest of the service. But every library on the path must stay non-blocking forever, and the next JDBC call repeats the incident.
   - **Change the threading style:** move the service to a server with one thread per request, using virtual threads (very cheap Java threads). Blocking JDBC is then cheap. A waiting virtual thread leaves its carrier (the real thread under it). Since JDK 24 (JEP 491), `synchronized` blocks no longer pin (stick to) carriers, but native code frames still do.

   If the service mostly uses blocking libraries, virtual threads are usually the safer long-term answer.
4. **Guardrail.** Run BlockHound in CI integration tests for every reactive service. Alert on waiting tasks in the event loops.

```java
// shape only - check the current docs
Mono<Promotions> promos(String storeId) {
    return Mono.fromCallable(() -> promoRepository.findActive(storeId))
               .subscribeOn(Schedulers.boundedElastic())
               .timeout(Duration.ofMillis(50))
               .onErrorReturn(Promotions.none());
}
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Move to boundedElastic | Ready in hours, and loops are free | Extra steps and threads. The worker queue can grow. Needs a timeout. |
| R2DBC, fully non-blocking | Uses resources best | Drivers are less mature, debugging is harder, and every library needs constant care |
| Virtual threads | Simple blocking code with many requests at once | A framework change. Pinning by native code is still possible. |
| Cache offers | Removes most calls | Old data, so new offers start a little late |

**Where this stops working:** moving the call only moves the waiting. If the offers database slows to 200 ms, the worker threads fill up and tasks queue. You are back to a queue, just in another place. Then the timeout and the cache decide the result, not the thread group.

**Edge cases and exceptions:**

- **Blocking hides inside libraries.** A log writer, a DNS lookup or a token request can block like JDBC. BlockHound finds them in tests. Production traces of stuck loops find the rest.
- **Lost context after the move.** Work on another thread can lose tracing or security data stored for each thread. Use the framework's context passing, or the moved steps lose their link to the request.
- **Silent fallback.** `onErrorReturn(Promotions.none())` keeps baskets fast but drops discounts without telling anyone. Record a metric for each fallback and alert on it. If not, shoppers find out first.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the number of event-loop threads from 8 to 64?
>
> **Quick answer:** It spreads the damage but does not remove it. Each blocked loop still stops every connection on it. You would build a slow one-thread-per-request server with extra complexity. If you want many threads that can block, use a design made for that, such as virtual threads.

> 🔗 **Go deeper:** [Q224. Virtual threads for 120 retail Java services](#perf-m05/h-q224-virtual-threads-for-120-retail-java-services) · [Q401. Sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool)

### Q220. Reconnect storm after failover pins database CPU

> **Scenario.** A messaging app has 900 pods, each keeping at least 20 PostgreSQL connections open. After a planned failover, all 18,000 connections reconnect within seconds. Each TLS and SCRAM (password check) handshake costs the server tens of milliseconds of CPU. So the new primary stays at 100% CPU on logins for four minutes, and message sends time out. How do you size minimum pools, add random delays and backoff, or put a pooler in front, so failover recovers in seconds, not minutes?

> **The idea:** Many clients reconnecting together can overload a new primary with logins. Keep fewer idle connections and spread out retries.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every app server keeps 20 database connections open, just in case. When the database fails over to its standby (spare copy), all 18,000 connections try to reconnect at the same moment. Setting up each secure login costs the database real effort. The new database spends four minutes doing almost nothing but logins. Users' messages fail to send for the whole time.

**The everyday analogy:** after a power cut, every fridge, air conditioner and water pump in an area starts again the moment power returns. The sudden load trips the local power station again. That is why power companies restore power street by street.

The comparison fails in one way. Most of these "appliances" did not need to be on at all. The app uses only a small part of its connections at any moment. So the fix is fewer appliances, not only a slower restart.

#### Architectural answer

**1. Root cause / core challenge**

A minimum pool is the number of connections each pod always keeps open. Minimum pools turn a failover into a connection storm, with everyone connecting at once. For each new PostgreSQL connection, the server:

- starts a new backend process (a worker for that connection);
- does a TLS handshake (secure connection set-up);
- does SCRAM-SHA-256 authentication (password check, 4,096 rounds by default).

All of this uses the server's CPU.

**Worked example:**

- 18,000 connections × 30 ms of CPU (illustrative "tens of ms") = **540 CPU-seconds** of handshakes.
- On a 16-vCore server (illustrative), that is about 34 seconds of full CPU, if done only once.
- Four minutes at 100% on 16 vCores is 3,840 CPU-seconds. That is about **seven times** more.

The extra work is waste. Clients give up on slow handshakes and retry. Npgsql's connect `Timeout` is 15 s by default. Meanwhile, the server finishes handshakes that nobody is waiting for. This is a self-feeding loop: overload causes retries, and the retries keep the overload going.

**Check a fact in the question.** On Azure Database for PostgreSQL flexible server, the default maximum is 5,000 connections (4,985 for users), even on the largest sizes. So 18,000 connections means one of two things:

- Someone raised `max_connections`, which Microsoft Learn advises against.
- About 13,000 attempts are refused with "too many clients". The server has already paid for starting a process and much of the handshake. Then they retry.

Either way, the pool design is the problem.

**How much does the app really need?** Little's law says busy connections = queries a second × query time. At 60,000 queries a second × 2 ms (illustrative), that is **120 busy connections** for all pods. The app holds 18,000 open.

```mermaid
sequenceDiagram
    participant Pods as 900 pods
    participant DB as New primary
    Note over Pods,DB: Failover completes
    Pods->>DB: 18,000 connects at once
    DB-->>Pods: Slow handshakes, CPU at 100%
    Pods->>Pods: Connect timeout after 15 s
    Pods->>DB: Retry, no jitter
    DB-->>Pods: Abandoned work plus new handshakes
    Note over Pods,DB: Loop lasts four minutes
```

**2. Production architectural fix**

1. **Make minimum pools small.** Npgsql's `Minimum Pool Size` is 0 by default. Set it to 0 to 2. Set `Maximum Pool Size` per pod from Little's law at peak, with spare room, not from habit. This alone makes the storm about ten times smaller.
2. **Add jitter and backoff.** Jitter means a random delay. Backoff means waiting longer after each failure.
   - On a connection failure, retry with growing delays and full jitter. For example, a random delay up to 1 s, doubling up to 30 s (illustrative).
   - Let each pod open only a few connections a second. Then 900 pods start gradually, not all at once.
   - Mark pods ready at different times, so they do not all fill their pools together.
3. **Put a pooler (connection sharing service) in front, close to the app.**
   - Run PgBouncer in transaction mode (share a server connection for each transaction) inside the AKS cluster.
   - Run several copies, because PgBouncer uses only one thread.
   - The pods' TLS handshakes then use pooler CPU, spread across servers.
   - Only the pooler's own connections (say 200, illustrative) reconnect to the new primary.
   - 200 × 30 ms = 6 CPU-seconds. The server recovers in well under a second of its time.
4. **Why not the built-in PgBouncer here?**
   - It runs on the same virtual machine as the database.
   - It uses one thread and allows 5,000 clients by default.
   - It saves the cost of new backend processes and SCRAM.
   - But 18,000 client TLS handshakes would still hit the database machine, and pass its client limit.

   It suits setups with hundreds of clients, not this one.
5. **Handle the failover cleanly in the client.** Use the server's DNS name, which follows the primary. Keep DNS caching short in the client. Expect the first errors after a failover. Use a circuit breaker (stop calling for a short time after failures) on message sending, so users see "sending..." instead of failures.
6. **Guardrail.** Practise a planned failover every month in pre-production (a test copy of production) with all pods. Alert on connection attempts each second and on the time until message sending recovers.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Small minimum pools | Removes most idle connections | The first requests after a quiet time must wait to connect |
| Jitter and limited connection rate | Spreads the surge | Full warm-up is a little slower |
| Pooler layer on AKS | The database sees a few hundred connections | An extra network step, one more system to run, limits of transaction mode |
| Built-in PgBouncer | Managed, with nothing new to deploy | Same virtual machine, one thread, 5,000 clients by default |
| Lower `scram_iterations` | Cheaper handshakes | Weaker protection of stored passwords. Passwords must be reset. |

**Where this stops working:** the app may need session state (advisory locks, temporary tables, session settings). Transaction pooling breaks these. Give those paths their own session connections, only a few, outside the pooler.

**Edge cases and exceptions:**

- **The pooler restarts too.** If pooler pods restart during the failover, 18,000 clients reconnect to them instead. Spread pooler copies across zones (separate data centres), and give clients the same jitter. Then the pooler can survive the wave.
- **Prepared statements through the pooler.** Transaction mode needs prepared statement support turned on (`max_prepared_statements` in PgBouncer). If not, drivers that prepare automatically fail after the change.
- **Connection life limits.** Npgsql 9 replaces connections after one hour by default. With 18,000 connections opened in the same minute, they all end together an hour later. That is a smaller storm at a known time. Add random spread to the connection life too.

#### Follow-up question and quick answer

> **Follow-up:** Could you just make the database bigger during the failover?
>
> **Quick answer:** Changing size restarts the server, so it causes another reconnect wave. A bigger CPU only shortens a storm made mostly of wasted, repeated handshakes. Remove the storm instead: fewer idle connections, retries with jitter and a pooler that takes the client side.

> 🔗 **Go deeper:** [Q617. Sizing client pools, PgBouncer and connection limit](#sa-m13/h-q617-sizing-client-pools-pgbouncer-and-connection-limit) · [Q240. Jittered reconnects for 50,000 IoT gateways](#sa-m05/h-q240-jittered-reconnects-for-50-000-iot-gateways) · [PgBouncer: pool modes and how transaction pooling works](#db-postgres-scale/h-pgbouncer-pool-modes-and-how-transaction-pooling-works)

### Q221. Redis timeouts that are really thread-pool starvation

> **Scenario.** During a sale, a marketplace's .NET cart API records thousands of StackExchange.Redis timeouts, and the team asks for a bigger Azure Managed Redis size. Redis server delay stays under 1 ms. The timeout messages show far more busy worker threads than the thread pool's minimum, and the service still makes blocking calls to a tax provider. How do you read this evidence to prove the client, not Redis, is the limit? What do you change before buying a bigger cache?

> **The idea:** A timeout seen by the client doesn't prove the server was slow. Busy or blocked threads can delay reading the reply.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** during a sale, the cart service keeps reporting that the cache is too slow. The cache itself answers in less than a millisecond. The real problem is that the cart service's own workers are stuck waiting for a slow tax calculation. So nobody is free to read the cache's fast answers. A bigger cache would cost more and change nothing.

**The everyday analogy:** a restaurant's waiters wait on the phone for a supplier, one call each. Meanwhile, cooked dishes pile up at the kitchen window and go cold. The manager blames the kitchen for slow food.

The comparison holds in one more way. The restaurant can add new waiters only slowly. The .NET thread pool adds about one every half second. So the waiting work grows during a rush instead of clearing.

#### Architectural answer

**1. Root cause / core challenge**

The timeout message is evidence from the client side. A thread pool is the set of worker threads that the app shares. Read the message as Microsoft Learn's troubleshooting guide does:

- **`WORKER: (Busy=..., Min=...)` with Busy far above Min.** The Redis FAQ on Microsoft Learn explains this. Once busy threads reach the minimum (by default, the number of processors), the pool adds threads slowly, about one every 500 ms. So each extra thread can add a 500 ms delay. Newer .NET versions add threads faster for some blocking waits. This is still far too slow for a sudden sale peak.
- **A large `in:` value.** That many bytes have arrived at the client but the application has not read them. Redis has already answered.
- **Server metrics are normal.** Redis CPU and server delay are low. The `Errors` metric with type `UnresponsiveClients` shows clients that cannot keep up.

The cause is the synchronous (blocking) tax call. Each call holds a thread while it waits for the tax provider.

**Worked example (illustrative):**

- 500 cart requests a second on each pod × a 200 ms synchronous tax call.
- = **100 threads** blocked at any moment (Little's law).
- A 4-core pod starts with a minimum of 4 threads.
- At one new thread every 500 ms, growing to 100 takes about 48 seconds.
- Redis replies also need pool threads, so they wait all that time.
- They time out, although Redis replied in less than a millisecond.

**How to prove it, in one afternoon:**

- `dotnet-counters` (a .NET monitoring tool) shows a long thread pool queue, a slowly rising thread count and moderate CPU.
- In traces, the time for the Redis call includes the waiting time inside the client.
- As a comparison, run a small test pod that only calls Redis, with no tax calls. It sees answers under 1 ms for the whole sale.

**2. Production architectural fix**

1. **Temporary fix before the next peak.** Raise the minimum worker threads with `ThreadPool.SetMinThreads` before the app starts. Microsoft Learn suggests 200 to 300 as a start, then test. This hides the problem. It does not fix it.
2. **Make the tax call asynchronous.** Use `await` with an async `HttpClient` call and a timeout, through `IHttpClientFactory`. A waiting call then holds no thread at all. This is the real fix.
3. **Isolate the tax service (bulkhead).** Limit the number of tax calls at the same time (a concurrency limiter, or a separate client with a limited pool). Add a circuit breaker (stop calling for a short time after failures). When the provider is slow, cart requests fail fast or use a cached tax rate. They do not use up the threads.
4. **Cache tax results.** Rates depend on product type and delivery place, not on the shopper. A cache keyed by these removes most calls during a sale.
5. **Use only async Redis APIs.** Remove any `.Result` or synchronous StackExchange.Redis calls on request paths. Then Redis replies never need a blocked thread to finish.
6. **Then size the cache from server evidence.** Buy a bigger tier only if Redis CPU, bandwidth or memory come near their limits. Today they do not.
7. **Guardrail.** Alert when the thread pool queue stays above zero, and on `UnresponsiveClients` errors. Replay the sale traffic in a load test that includes a slow tax provider.

```csharp
// shape only - check the current docs
ThreadPool.SetMinThreads(200, 200);   // bandage; remove after the async fix
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddHttpClient<TaxClient>(c =>
        c.Timeout = TimeSpan.FromMilliseconds(300))
    .AddStandardResilienceHandler();  // timeout, retry, circuit breaker
```

**3. Key trade-offs**

| Change | Gain | Cost |
|---|---|---|
| Raise MinThreads | Works today, with no code change | More threads, memory and thread switching. Hides the bug. |
| Async tax call | Removes the lack of threads | Code changes in every layer that calls tax |
| Bulkhead and breaker | One slow service cannot take down the pod | Needs a backup rule for tax, agreed with finance |
| Bigger Redis tier | Nothing here | Higher cost every hour. The timeouts stay. |

**Where this stops working:** after the async fix, Redis CPU or bandwidth may really come near its limit (large values, very busy keys, long commands). Then the evidence changes: server delay rises and `in` stays small. Then add more shards (data parts) or change the data design, and buy capacity based on that evidence.

**Edge cases and exceptions:**

- **High client CPU looks the same.** Microsoft Learn says a busy client machine also causes large `in` values. Check CPU for the whole node, not just the process, before you blame the thread pool.
- **The tax backup has legal effects.** Showing a cached or estimated tax during an outage may be acceptable. Charging it is not. Calculate again at payment, and record every order priced with the backup.
- **One shared connection object is right, but not a cure.** StackExchange.Redis wants one long-lived `ConnectionMultiplexer`. Creating more will not help when there are no threads to read the replies.

#### Follow-up question and quick answer

> **Follow-up:** The team raised MinThreads and the timeouts stopped. Why not stop there?
>
> **Quick answer:** Because the pod now holds hundreds of blocked threads, each using memory and scheduling time. The next slowdown at the tax provider will need even more. The setting proves the cause, but the async call and the bulkhead are the fix. Keep the higher minimum only until the async change is live.

> 🔗 **Go deeper:** [Q401. Sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool) · [Q93. Fourteen sequential Redis round trips per cart view](#perf-m02/h-q93-fourteen-sequential-redis-round-trips-per-cart-view) · [B. Latency and the hidden bottleneck](#sre-cheatsheet/h-b-latency-and-the-hidden-bottleneck)

### Q222. Partner connection budgets across 300 bank services

> **Scenario.** A bank's 300 services call 40 outside partners, including credit bureaus, payment schemes and identity providers, using four different HTTP libraries. In the past year, nine incidents came from running out of sockets, partners' connection limits, or connections stuck on a partner's old IP after a DNS failover. The CIO wants a standard. How do you set connection limits per destination, a shared client library and monitoring? How do you enforce partner limits that cover many teams' pods?

> **The idea:** A partner's limit is shared by all your services. Someone must divide it, because each process only sees itself.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** hundreds of the bank's systems talk to the same few dozen outside companies, and each one connects in its own way. The partners accept only a limited number of open connections from the bank in total. But nobody adds up how many everyone opens. So the bank hits partner limits, runs out of its own connections, or keeps calling an address that the partner has turned off.

**The everyday analogy:** a company has 200 rooms held for it at a conference hotel. Every department books directly, and nobody counts the total. On the busy night, the hotel turns people away. A few guests are still sent to a second building that closed last month, because they booked before the move.

The comparison fails in one way. A hotel tells you the number of rooms in advance. Many partners publish no connection limit. So you often find the limit by measuring when they start to refuse.

#### Architectural answer

**1. Root cause / core challenge**

The nine incidents look different but have one cause. **Each process sets its own connection rules, but the real limits are shared by everyone.** A partner's limit counts every connection from the bank's outgoing (egress) IP addresses.

The SNAT port capacity of those IPs is also shared by all pods behind them. No single team can see either total.

Little's law turns this into numbers (illustrative figures):

- One credit bureau receives 2,000 calls a second, and each takes 250 ms.
- So about **500 requests are in progress** at any time.
- With HTTP/1.1, the bank needs about 500 connections in total.
- When the bureau slows to 1 s, the same rate needs **2,000**.

A .NET `SocketsHttpHandler` has no limit per server unless you set `MaxConnectionsPerServer`. So pods open more connections exactly when the partner is weakest. The partner refuses, clients retry, and the incident grows.

The three kinds of failure have three causes:

- **Running out of sockets and SNAT ports.** A new connection for each call, or pools that open and close constantly. On Azure NAT Gateway:
  - Each public IP gives 64,512 SNAT ports.
  - Connections to the *same* destination need different ports.
  - A port closed with FIN waits 65 s before reuse to that destination.
  - Each IP supports up to 50,000 open connections to one destination.
- **Partner limits.** All 300 services' pools together are more than the partner allows from your IPs.
- **Fixed old connections.** Microsoft Learn says `HttpClient` looks up DNS only when it creates a connection, and ignores TTL (how long the DNS answer is valid). Without `PooledConnectionLifetime`, a healthy busy connection lives for ever. It keeps calling the old IP after the partner's DNS failover.

**How to prove it:** .NET 8 and later report `http.client.open_connections` with `server.address` and `network.peer.address`, and `http.client.request.time_in_queue`. One query shows open connections for each partner and service. It also shows any connection whose remote IP is no longer in DNS.

**Worked example:** suppose 30 of the 300 services call the credit bureau, each with 10 pods (illustrative).

| Situation | Connections the bank opens |
|---|---|
| Each pod limits to 20 per destination | 30 × 10 × 20 = 6,000 |
| Pods with no limit during a 1 s slowdown | Up to 2,000 in progress, so up to 2,000 connections, all at once |
| The bureau's limit for the bank (illustrative) | 500 |

A "sensible" limit of 20 for each pod adds up to twelve times the partner's limit. Only one limit for the whole bank, for each destination, works.

**2. Production architectural fix**

1. **List partners and give budgets (month 1).**
   - A partner register records for each of the 40 partners: the contract or measured limits for connections and request rate, how DNS failover works, and an owner.
   - Divide each budget by importance. Card approval gets a fixed share and batch work gets the rest.
   - Keep 20% spare (illustrative).
2. **One client library for each technology stack, with no team settings for risky values.** Four stacks means four thin wrappers with the same rules:
   - a connection limit per destination, from the budget divided by the expected number of pods;
   - a pooled connection life of a few minutes, so DNS changes work;
   - timeouts for connecting and for requests, retries with random delays, and a limit on total retries;
   - HTTP/2 where the partner supports it, so more requests do not need more connections.
3. **Enforce the total limit in one central place, not by sums in each pod.** Per-pod limits go wrong as the number of pods changes. Send partner traffic through an **egress gateway layer** (a shared exit point) for each partner group. Examples are Istio egress gateways or a small set of proxies. The gateway owns one pool to each partner, sized to the budget, and fails fast when it is full. Pods keep cheap, long-lived connections to the gateway.
4. **Give outgoing traffic its own IPs.** Put the gateway layer behind its own NAT Gateway with enough public IPs for spare SNAT ports. Register these IPs with partners that use allowlists.
5. **A monitoring standard.** Every stack sends the same four signals for each destination: open connections, waiting time in the queue, connection age and remote IP. Alert when queue waiting is above a set value, and on any connection older than its allowed life.
6. **Rules and ownership.** The integration platform team owns the library, gateway and register. The architecture review board makes the library required: a new partner connection without it is not approved.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Library only | No extra network step, and quick | Per-pod limits do not add up to a total limit as pod numbers change |
| Egress gateway | One enforced pool for each partner and one place to change | An extra step (about 1 ms in the same region, illustrative) and a layer to run and grow |
| HTTP/2 to partners | Far fewer connections | Only where the partner supports it. One connection can become a queue that blocks. |
| Short connection life | DNS failover is followed | More TLS handshakes, and more opening uses SNAT ports |

**Where this stops working:** some partners set limits for each client certificate or API key, not for each IP. Then the gateway must also hold those credentials. If not, teams go around it with their own keys, and the budget is broken again.

**Edge cases and exceptions:**

- **Envoy limits are for each proxy.** Envoy is the proxy that Istio uses. Istio's connection pool settings apply to each destination as seen by each calling proxy. So a limit of 100 on a `DestinationRule` used by 50 sidecars (helper proxies) allows about 5,000. Put the hard limit on the egress gateway's own pool, not on every sidecar.
- **Partner DNS with long caching.** A 3-minute connection life does not help if your DNS resolver caches the old record for an hour. Include resolver and JVM DNS caching in the standard.

#### Follow-up question and quick answer

> **Follow-up:** A team says the egress gateway is a single point of failure for every payment. What do you say?
>
> **Quick answer:** Run it across zones with several copies, one layer for each partner group, so one bad partner cannot starve another. Give it its own SLO (service target). It replaces 300 failure points with no limits with one limited, monitored point. That point fails fast instead of filling every service's thread pool.

> 🔗 **Go deeper:** [Q218. Card-scheme calls exhaust SNAT ports to one endpoint](#perf-m05/h-q218-card-scheme-calls-exhaust-snat-ports-to-one-endpoint) · [Q466. Static HttpClient pinned to a drained primary](#sa-m10/h-q466-static-httpclient-pinned-to-a-drained-primary) · [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns)

### Q223. Unbounded fan-out opens 40,000 sockets to a push provider

> **Scenario.** A social app's notification service sends a push alert to every follower when a creator posts. It starts one task per follower with no limit on how many run at once. For a creator with 6 million followers, one pod opens about 40,000 sockets to the push provider, which throttles the burst. Retries then double the load, and alerts for all other creators wait behind it for 25 minutes. How do you limit work in progress, batch requests and separate big creators, and how do you choose the limits?

> **The idea:** Starting all the work at once uses up sockets and triggers throttling. Put a limit on how much runs at the same time.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** when a famous creator posts, the app tries to send six million phone alerts at once from one server. The push service slows it down, the app tries again, and everyone else's alerts wait behind the celebrity for almost half an hour. Fans of small creators see posts long after they were new.

**The everyday analogy:** a cinema wants to tell 6 million members about a new film. One worker picks up every phone line in the building and dials them all at once. The telephone company slows the building down. The worker redials every dropped call, and nobody else in the cinema can make a call all afternoon.

The comparison fails in one way. A phone line carries one call, but one HTTP/2 connection to a push provider carries many requests at once. So the fix is fewer, busier connections, not more lines.

#### Architectural answer

**1. Root cause / core challenge**

Three design mistakes add together. Fan-out means sending one post to many followers.

- **No limit on work at the same time.** `Task.WhenAll` over 6 million sends starts work as fast as the loop runs. Only sockets and memory limit the pod. That is why it reached about 40,000.
- **Retries with no limit.** Slowed sends retry at once. So load doubles exactly when the provider says to slow down.
- **One shared queue.** All creators' alerts share one path. So one creator's burst is everyone's queue.

Size it with Little's law:

- Suppose the provider's quota lets you send at a steady rate *X*, and each send takes 100 ms (illustrative).
- You only need *X* × 0.1 s requests in progress.
- At 20,000 sends a second, that is **2,000 requests at the same time**.
- Over HTTP/2 with, say, 100 streams per connection (illustrative, so follow what the provider allows), that is **20 connections**, not 40,000.
- 6 million ÷ 20,000 a second = **300 s** for the whole fan-out.

That is the real minimum for a celebrity post. So the goal is to deliver it in about five minutes *without* delaying anyone else.

The provider's advice agrees. Firebase's scaling guide says:

- Increase to the maximum rate gradually, over at least 60 seconds.
- Follow `retry-after` on `429` errors (too many requests). Wait 60 s by default if it is missing.
- Retry `5xx` errors with growing delays and random jitter.

Its batch endpoint for many tokens (device addresses) is deprecated, in favour of one send per message. So batching now means HTTP/2 multiplexing (many requests on one connection) and fewer connections, not one giant request.

**How to prove it:** measure sends in progress per pod, open connections to the provider, the `429` rate and queue waiting time for each creator size. The 25-minute delay should appear as waiting time for small creators that rises with one large creator's job.

**2. Production architectural fix**

1. **Turn the fan-out into a queue of chunks.** A post creates fan-out jobs of, say, 1,000 follower tokens each (illustrative) on Service Bus or Event Hubs. Workers take chunks. Nothing waits for 6 million tasks.
2. **Limit work in each worker with a semaphore (a counter of free slots) and one shared HTTP/2 client.**

```csharp
// shape only - check the current docs
static readonly HttpClient Push = new(new SocketsHttpHandler {
    EnableMultipleHttp2Connections = true,
    PooledConnectionLifetime = TimeSpan.FromMinutes(5) });
static readonly SemaphoreSlim InFlight = new(200);

async Task SendAsync(PushMessage m, CancellationToken ct) {
    await InFlight.WaitAsync(ct);
    try { await SendOneAsync(Push, m, ct); }
    finally { InFlight.Release(); }
}
```

3. **Control the send rate for all pods together, not per pod.** Workers take permits from a shared token bucket (a counter that refills at a set rate). Size it to the provider quota minus spare, and ramp up over 60 s or more. The total in progress is then about rate × delay, for any number of pods.
4. **Separate large creators.** Pick a follower limit (for example 100,000, illustrative). Send creators above it to a separate "broadcast" queue and workers. Give these their own share of the rate, for example 40% of the quota. Small creators' alerts keep their own lane and their speed target.
5. **Limit retries.** Follow `retry-after` and use growing delays with jitter. Limit retries to a share of traffic (for example 10%, illustrative). Remove tokens that are no longer valid (`404`-type responses) from the token store, so you never send to them again.
6. **Consider topics for the very largest creators**, if the provider supports topic messages. One send to a topic replaces millions. The cost is that you lose personal messages and delivery tracking for each user.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Queue of chunks plus semaphore | Limited memory and sockets | Fan-out takes minutes, not seconds |
| Separate broadcast lane | Small creators are not affected | The quota split needs tuning. One lane may sit idle. |
| Shared token bucket | The rate holds as pods are added | A shared service on the busy path |
| Topic messages | One request for millions | Less personal. Works only with that provider. |

**Where this stops working:** the provider quota may be below the rate you need to meet the delivery target for the largest creators. Then no client tuning helps. Agree a higher quota, or use topics and accept less personal messages.

**Edge cases and exceptions:**

- **Quarter-hour peaks.** Firebase advises not to send near :00, :15, :30 and :45, when traffic from all senders peaks. Planned campaigns should start at slightly random times, not exactly on the hour.
- **Repeated alerts after a worker crash.** A chunk delivered again after a crash sends up to 1,000 alerts again. Record sent chunks with an idempotency key (a unique ID that stops repeats). Accept rare repeats for the part that was in progress.
- **A creator who posts five times in a minute.** Each post starts another 6 million sends. Combine posts from the same creator within a short time into one alert.

#### Follow-up question and quick answer

> **Follow-up:** The product team wants followers of celebrities alerted within 30 seconds. What do you say?
>
> **Quick answer:** At 20,000 sends a second, 6 million takes 300 s. So 30 s needs 200,000 a second, which needs a talk with the provider about quota, not a code change. Offer levels instead: alert the most active 10% first within 30 s, and the rest within five minutes.

> 🔗 **Go deeper:** [Q70. Breaking-news pushes that arrive 40 minutes late](#perf-m02/h-q70-breaking-news-pushes-that-arrive-40-minutes-late) · [Fan-out amplification](#sd-case-news-feed/h-fan-out-amplification) · [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead)

### Q224. Virtual threads for 120 retail Java services

> **Scenario.** An online shop runs 120 Java services on servers that use one thread per request, at most 200 threads. Most threads wait on network or database calls at peak. One team moved to virtual threads (very light threads) and doubled throughput per pod. Another saw no gain, because its JDBC driver pins carrier threads (holds the real thread) inside synchronised blocks on the team's current JDK. The architecture board must choose a standard: virtual threads, reactive or no change. What evidence decides, and how do you roll it out safely?

> **The idea:** Virtual threads make waiting cheap, so more requests can wait at once. Then other limits, such as connections, must be set on purpose.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** most of the retailer's Java services can serve only 200 customers at once on each server. At peak, those 200 places are mostly used up waiting for other systems to reply. A newer Java feature lets a server wait for thousands of replies at low cost, and one team doubled its capacity with it. Another team got nothing. The board needs to know why before it decides for 120 services.

**The everyday analogy:** a restaurant has 200 waiters. Each one stands at a table until the kitchen sends the food, so the 201st guest waits at the door. If waiters can leave and come back when the dish is ready, they serve many more tables. But suppose the kitchen makes a waiter keep the only key to the cold store while he waits. Then he is stuck as before.

The comparison also shows a limit. Free waiters do not make the kitchen faster. If the kitchen (the database) was the real limit, more waiters only make a longer queue in the kitchen.

#### Architectural answer

**1. Root cause / core challenge**

A virtual thread is a very cheap Java thread. It runs on a real thread called a carrier. Blocking I/O means the thread stops and waits for another system.

With 200 threads and blocking I/O, Little's law limits a pod to 200 ÷ response time. At 100 ms (illustrative), that is **2,000 requests a second for each pod**, even if the CPU is idle.

Virtual threads remove this limit. So throughput (work done each second) rises **until the next limit is reached**: CPU, the connection pool or the other system. That explains both teams.

- **The team that doubled** was limited by threads. It had spare CPU and the other systems had spare capacity.
- **The team with no gain** had pinning (a virtual thread stuck on its carrier).
  - On JDK 21, a virtual thread that waits inside a `synchronized` block or method cannot leave. So it holds its carrier. There are only about as many carriers as CPU cores.
  - JEP 491, delivered in **JDK 24**, removed pinning for `synchronized`.
  - The JDK 25 documents describe pinning only for native methods and foreign functions (code outside Java).
  - So that team may need a JDK upgrade to 25 LTS (long-term support). Or it needs a driver release that replaced `synchronized` with `java.util.concurrent` locks. Check the driver's notes.

A third trap is the connection pool. Virtual threads make 5,000 requests at once cheap. But a pool of 50 JDBC connections still lets only 50 through.

The Oracle guide says a connection pool already works as a semaphore (a counter of free slots). If waiting has no limit, requests queue at the pool and p99 rises.

**What evidence decides it, for each service:**

| Signal | What it means |
|---|---|
| Busy threads at the limit of 200, CPU under 50%, other systems healthy | Virtual threads will help |
| CPU almost full at peak | Neither design helps, so make the code faster |
| Most time is waiting for the connection pool | Fix pool size and queries first |
| JFR `jdk.VirtualThreadPinned` events (default limit 20 ms) | Upgrade the JDK or driver before you switch |

JFR (Java Flight Recorder) is Java's built-in performance recorder.

**2. Production architectural fix**

1. **Standard: virtual threads on JDK 25 LTS, not reactive, for request and response services.**
   - Virtual threads keep the simple blocking style that 120 teams already write, test and debug.
   - Reactive (non-blocking) code handles I/O about as well. But you must rewrite code, error traces get harder, and one blocking call stops an event loop.
   - Keep reactive where a team already runs it well, or for streaming flows where the receiver must slow the sender (backpressure).
2. **Platform first.** Publish a base image and a parent build on JDK 25, with JFR on and an alert for pinning. Oracle's plan lists JDK 25 Premier Support until September 2030. The Microsoft Build of OpenJDK lists 25 LTS until at least September 2030.
3. **Sort the 120 services with a two-week evidence exercise.** Each team runs its peak load test and records the table above. Expect three groups:
   - Limited by threads: switch now.
   - Limited by pool or CPU: fix that first.
   - Pinned: upgrade first.
4. **Release in groups.** Turn on a setting for each service (for Spring Boot, the virtual-threads property; shape only - check the current docs). Send 5% of traffic to it first (canary). Compare p99, throughput per pod and pool waiting with the baseline. Continue only if it passes.
5. **Add the safety limits that virtual threads remove.** The 200-thread limit also protected other systems by accident. Replace it with clear limits. Use a semaphore for each other system, sized by Little's law. Set a maximum wait for a pool connection. Reject extra load at the entry point.
6. **Measure the return on investment (ROI).** Count pods needed at peak before and after, for each service, times the server cost. That is the saving the board reports.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Virtual threads on JDK 25 | Removes the thread limit and keeps the same code style | A JDK upgrade. The accidental safety limit must be replaced. |
| Reactive | Fine control of how fast data flows | A rewrite, harder debugging, and blocking calls cause serious failures |
| Leave as is, tune the thread count | No risk from change | Each thread uses memory, and the limits stay |

**Where this stops working:** some services are limited by CPU. Others are limited by a system that takes only a fixed number of calls (a mainframe or a partner). For these, virtual threads add no throughput. They only let more requests wait. So limiting what you accept matters more than the thread design.

**Edge cases and exceptions:**

- **ThreadLocal caches.** Some code keeps a costly object for each thread in a `ThreadLocal`. Now each request gets its own virtual thread, so it creates one for each request. Memory use and allocation can jump. Find these with a heap (memory) profile in the canary.
- **Native calls still pin.** Calls to non-Java code (JNI or foreign functions) that wait still hold the carrier, even on JDK 25. Check libraries that wrap native drivers one by one.
- **Pinned services on JDK 21 that cannot upgrade yet.** Leave them on normal (platform) threads. A half change with pinning can be slower than before, because there are fewer carriers than the old 200 threads.

#### Follow-up question and quick answer

> **Follow-up:** A team switches, its throughput doubles, and the p99 of the shared order database becomes three times worse. Who fixed what?
>
> **Quick answer:** Nobody fixed anything. The limit moved to the next system. The thread limit had been protecting the database. Add a limit on calls at the same time for each system, sized from the database's budget. Count that limit, not threads, as the service's capacity.

> 🔗 **Go deeper:** [Q219. Blocking JDBC call stalls a reactive event loop](#perf-m05/h-q219-blocking-jdbc-call-stalls-a-reactive-event-loop) · [Q78. Adaptive concurrency limits for 300 services](#perf-m02/h-q78-adaptive-concurrency-limits-for-300-services)

### Q225. Mainframe session budget across 70 cloud services

> **Scenario.** A bank's 70 cloud services reach the mainframe through a gateway limited to 1,200 CICS sessions at once. Each team sets its own connection pool size. At month-end the pools add up to 3,400. So balance checks from the mobile app wait behind statement batch jobs and time out. How do you share the session budget between services by priority, enforce it at the gateway or in the clients, and plan it as more services move?

> **The idea:** When pool sizes add up to more than the shared limit, requests queue. Give important work its own guaranteed share.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the mainframe (the bank's large central computer) can handle 1,200 conversations at once. The cloud teams have together promised themselves almost three times that. At month-end, long statement jobs take most of the places. Customers who check their balance on the phone wait and then get an error. The bank needs one fair, enforced share, not 70 separate guesses.

**The everyday analogy:** a hospital has one scanner with a fixed number of time slots each day. Each of 70 departments books as many as it thinks it needs. Research scans booked weeks ahead fill the day, and an emergency patient waits in the corridor. Hospitals solve this with saved emergency slots and a booking office, not by asking departments to be polite.

The comparison fails in one way. A scan slot has a fixed length. A CICS session (one conversation with the mainframe's transaction system) is held for as long as each call takes. So a slow call quietly uses more of the budget than a fast one.

#### Architectural answer

**1. Root cause / core challenge**

The budget is a **shared, fixed limit on sessions at the same time**, and nobody owns it. Each team sizes its pool for its own peak. All peaks happen together at month-end.

So the pools add up to 3,400 against 1,200. That is **2.8 times too many**. The service that asks most often and holds sessions longest wins. That is the batch jobs (large background work).

Little's law shows why batch takes most sessions. Sessions held = requests each second × time held.

| Work (illustrative rates) | Rate | Time held | Sessions held |
|---|---|---|---|
| Mobile balance check | 3,000 a second | 40 ms | 120 |
| Statement batch | 1,500 a second | 600 ms | 900 |
| Everything else | n/a | n/a | 300 |

Batch alone wants 900 of the 1,200 sessions. Balance checks need only 120. But they arrive one at a time behind a queue that batch keeps full. So the balance check does not time out because the mainframe is slow. It is **waiting for a session**.

**How to prove it:**

- At the gateway, record sessions in use and queue waiting for each calling service, every minute, across the last month-end.
- In the clients, record the wait for a pool connection on the balance path.
- The balance check p99 should follow the number of batch sessions held, not mainframe CPU.

**2. Production architectural fix**

1. **Now (before next month-end): limit batch.** Give statement jobs a hard maximum, say 300 sessions (illustrative), and run them in groups. The statement run grows from, for example, two hours to six. That is acceptable for a document sent the next day.
2. **Divide by priority class, owned by one group.** The integration platform team proposes a table, the architecture board approves it, and it is reviewed every three months:
   - **Class 1, customers waiting** (balance, payments): 500 guaranteed.
   - **Class 2, staff operations** (branch, call centre): 250 guaranteed.
   - **Class 3, batch and reporting:** 300 maximum, nothing guaranteed.
   - **Shared spare:** 150, which only classes 1 and 2 may borrow.

   Inside a class, each service gets a share sized from its own rate × p95 time held.
3. **Enforce at the gateway, and copy the limits in the clients.**
   - Only the gateway sees the real total, so it decides who gets in. It uses a semaphore (a counter of free slots) for each class, and rejects class 3 first.
   - Each client pool is sized to the service's share divided by its number of copies. So it fails fast locally instead of waiting at the gateway.
   - If the gateway is Azure API Management, `limit-concurrency` can count by a class header. But Microsoft Learn says the enforced count is approximate, and lower with several capacity units. Treat it as a soft limit. Keep the real limit in the gateway that holds the CICS sessions.
4. **Fail fast for customer calls.** Give balance checks a short maximum wait (for example 200 ms, illustrative). Also give them a backup: a recent balance from a cache or read copy, clearly shown with its time.
5. **Plan the budget as more services move to the cloud.** Each new service must state its expected rate and time held. The platform team adds this to the capacity model. When the forecast passes 80% of 1,200, the board gets the options:
   - Move reads away from the mainframe (cache, or copying changes from its log).
   - Hold sessions for less time (fewer calls for each transaction).
   - Buy more capacity on the mainframe.

```mermaid
flowchart LR
  M["Mobile and payments"] --> C1["Class 1<br/>guaranteed 500"]
  B["Branch and contact centre"] --> C2["Class 2<br/>guaranteed 250"]
  S["Statement batch"] --> C3["Class 3<br/>max 300"]
  R["Shared reserve 150<br/>classes 1 and 2 only"] -.-> C1
  R -.-> C2
  C1 --> GW["Integration gateway<br/>1,200 CICS sessions"]
  C2 --> GW
  C3 --> GW
  GW --> MF["Mainframe"]
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Gateway decides by class | One true total, and customers are protected | The gateway becomes critical and needs its own target |
| Limits in clients only | No gateway change | The limits do not add up as pod numbers grow, and every team must follow them |
| Limit and stretch batch | Frees about 600 sessions at once | Statements finish later, and operations must reschedule |
| Cached balance as backup | Customers see something | You must show the age and limit how old it can be |

**Where this stops working:** moved services may push customer demand alone above about 1,000 sessions. Priority cannot create capacity. Then the only options are fewer mainframe calls for each transaction, or moving reads away from the mainframe.

**Edge cases and exceptions:**

- **One bad transaction holds sessions for long.** A CICS program that starts waiting for a lock can hold sessions for seconds. Alert on time held for each service, not only on the count. One slow program can use up a class's whole guarantee.
- **Retries multiply demand.** A rejected class 3 call that retries at once keeps hitting the gate. Batch clients must wait longer each time and then continue, not retry in a tight loop.
- **Gateway servers that count separately.** If the gateway runs several copies, each needs its own part of the 1,200, or a shared counter. If not, four copies that each admit 1,200 create the first problem again.

#### Follow-up question and quick answer

> **Follow-up:** The payments team asks for its own private 400 sessions, outside the classes. Yes or no?
>
> **Quick answer:** No to a private pool. Yes to a bigger guarantee inside class 1, if their rate × time held shows the need. A private pool keeps sessions that are idle most of the month. That is exactly the waste the budget is meant to stop.

> 🔗 **Go deeper:** [Q77. Twelve gateway units disagree about a sick mainframe](#perf-m02/h-q77-twelve-gateway-units-disagree-about-a-sick-mainframe) · [Q154. Offloading balance enquiries from the mainframe](#perf-m03/h-q154-offloading-balance-enquiries-from-the-mainframe)

### Q226. Sixty thousand connections into twelve PostgreSQL clusters

> **Scenario.** A social network has 2,000 microservice pods, owned by 30 teams. They open about 60,000 connections to 12 PostgreSQL clusters, though fewer than 3,000 are busy at any time. Memory per connection and contention inside the servers now show in p99, and every scale-out adds more. Do you run a central group of poolers, use each server's built-in pooler, or set connection limits per service? What delay, failure types and ownership does each add?

> **The idea:** Each database connection costs memory, even when idle. A pooler lets many clients share a few connections.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** thousands of small programs each keep dozens of open connections to the databases, just in case. Only one connection in twenty is in use at any moment. Every idle connection still costs the database memory and record-keeping. That cost now shows up as slow requests. Each time the company adds servers, it adds more idle connections.

**The everyday analogy:** in a shared office building, each company reserves a desk for every one of its staff. On any day, only one desk in twenty is used. The building still heats, lights and cleans every reserved desk. The queue at reception to check desks grows with the number of reservations, not with the number of people.

A pooler lets companies share desks between visits. The comparison fails in one way. Some work cannot be passed to the next person halfway, such as a long meeting or a full locker. This is what breaks in transaction pooling.

#### Architectural answer

**1. Root cause / core challenge**

The numbers:

- 60,000 connections ÷ 12 clusters = **5,000 for each cluster**.
- Fewer than 3,000 are active in total, so about **250 are active in each cluster**.
- That is 20 idle connections for every busy one.
- 60,000 ÷ 2,000 pods = 30 connections for each pod. That is a typical default client pool, kept open by every copy.

PostgreSQL pays for each connection, busy or not:

- **A process for each connection.** Each backend (server process) has its own memory, which grows with its cached table information and plans. At a few MB each (illustrative, so measure yours), 5,000 backends use tens of GB in each cluster. The data cache (buffer cache) does not get that memory.
- **Shared structures sized by `max_connections`.** The PostgreSQL documents say some resources, including shared memory, are sized directly from it. Building snapshots (the view of data each query sees) and lock tables scan across backends. PostgreSQL 14 made snapshots much cheaper with many idle sessions. But the cost is not zero, and older versions suffer more.
- **Growth follows pod numbers, not load.** Each scale-out adds 30 connections for each pod, even if traffic is the same.

An important detail: the built-in PgBouncer (a connection pooler) on Azure Database for PostgreSQL flexible server has a default `max_client_conn` of 5,000. These clusters are **already at that limit**. So just changing ports would fail at the next scale-out, unless you raise it.

**How to prove it:**

- Group `pg_stat_activity` by state and application name. This shows idle and active connections for each service.
- Run a load test at the same query rate with a tenth of the connections. Compare its p99 with today's.

**2. Production architectural fix**

1. **A role and a limit for each service (week 1).** Give each service its own database role (user account). Set a connection limit on the role (`ALTER ROLE ... CONNECTION LIMIT`). This shows the owner in `pg_stat_activity` and stops one team's growth from using up the cluster. Also make client pool maximums and minimums smaller, so idle pods hold almost nothing.
2. **Use the built-in PgBouncer as the default pooler.**
   - It runs on the server's virtual machine and listens on port 6432.
   - It uses transaction pooling by default (a connection is shared again after each transaction).
   - It restarts on the new primary after a high-availability (HA) failover.
   - It reports metrics for waiting clients and active server connections.
   - It adds very little delay, because there is no extra network step.

   Raise `max_client_conn` to fit. Set `default_pool_size` from what each service really uses (it is for each user and database pair, default 50). With one role for each service, each role gets its own pool. 30 roles × 50 is up to 1,500 server connections for each database. So remember this multiplication when you set the default, and keep the role limits as the hard maximum.
3. **Know its limits.** Microsoft Learn says it uses one thread and is not supported on the Burstable tier. It restarts with the server, and can become a single point of failure. Some clusters open so many connections that one PgBouncer process is full. For these, run a **central group of poolers**. This means several PgBouncer copies for each cluster, behind a load balancer on AKS or virtual machines. The data platform team owns them.
4. **Fix what transaction pooling breaks.** Session settings do not last between transactions: `SET`, advisory locks, `LISTEN`, temporary tables and named prepared statements. Turn on `max_prepared_statements` for prepared statements at protocol level. Block session features in the shared platform library.
5. **Rules and ownership.** The data platform team owns the poolers, role templates and limits. Service teams own their pool sizes. A review every three months compares each role's limit with its real active peak.

**3. Key trade-offs**

| Option | Delay | How it can fail | Ownership |
|---|---|---|---|
| Built-in PgBouncer | Almost zero, same virtual machine | One process. Restarts with the server. Shares server CPU. | Managed by the service. Data platform sets the configuration. |
| Central pooler group | One extra network step, often under 1 ms in the same zone (illustrative) | A new layer to grow, patch and fail over | Data platform team, with its own target |
| Limits only | None | Teams hit hard limits and see connection errors | Service teams, with central rules |

**Where this stops working:** busy connections, not idle ones, may grow past what a cluster can serve. An example is far more than 250 truly busy in each cluster. Then pooling only makes the extra wait. The fix is then cheaper queries, read replicas or more shards (data parts).

**Edge cases and exceptions:**

- **Long transactions defeat pooling.** A service may keep a transaction open while it calls another API. It then holds a server connection for all that time. Pool size must then follow the time held, not the query time. Find these with `idle in transaction` in `pg_stat_activity`.
- **Reconnect storms after failover.** All 2,000 pods reconnect within seconds of a failover. With PgBouncer they reach the pooler, not 60,000 backends. But client pools still need random delays when they reconnect.
- **Statement mode and prepared statements.** Microsoft Learn says statement pooling cannot be used with prepared statements at all. Keep transaction mode.

#### Follow-up question and quick answer

> **Follow-up:** One team insists on session pooling (one connection held for the whole session) because its ORM uses temporary tables. What do you allow?
>
> **Quick answer:** Give that service its own pool in session mode, on a separate port or pooler, with a small fixed limit. Then its needs do not force session mode on everyone. As a condition of the exception, the team must plan to replace the temporary tables.

> 🔗 **Go deeper:** [PgBouncer: pool modes and how transaction pooling works](#db-postgres-scale/h-pgbouncer-pool-modes-and-how-transaction-pooling-works) · [Q617. Sizing client pools, PgBouncer and connection limit](#sa-m13/h-q617-sizing-client-pools-pgbouncer-and-connection-limit) · [Q220. Reconnect storm after failover pins database CPU](#perf-m05/h-q220-reconnect-storm-after-failover-pins-database-cpu)

> **Mini-challenge:** *(Enterprise Architect)* A bank has 45 services, each running 20 pods. They call a shared card tokenisation gateway (it replaces card numbers with safe codes) that accepts 2,000 connections at once. The platform board must approve a client standard. Every pod keeps a minimum of 10 and a maximum of 50 pooled connections for each destination. Peak load is 8,000 calls a second at 50 ms (illustrative). Last month the gateway restarted during a patch and took 6 minutes to recover. What is wrong with the standard, and what do you approve instead?

<details><summary>Answer</summary>

By Little's law, the bank needs 8,000 × 0.05 s = **400 connections** in use.

The standard is far too high:

- 45 × 20 × 10 = **9,000 connections open when idle**. That is four and a half times the gateway's limit before a single call.
- It allows 45,000 at the maximum.
- After a restart, all 9,000 reconnect at once. This connection storm explains the 6 minutes ([Q220](#perf-m05/h-q220-reconnect-storm-after-failover-pins-database-cpu)).
- If the gateway slows to 250 ms, the need becomes 2,000, exactly the limit. The per-pod maximums let every pod rush in at once ([Q222](#perf-m05/h-q222-partner-connection-budgets-across-300-bank-services)).

Approve a shared budget, not a per-pod habit:

- Set minimum pools at 0 to 2, with growing random delays on reconnect.
- Divide the 2,000 by priority class. Guarantee card approval and limit batch.
- Enforce it at the gateway, the only place that sees the total ([Q225](#perf-m05/h-q225-mainframe-session-budget-across-70-cloud-services)).
- Clients size their pools to their share ÷ number of pods, and fail fast.
- One shared library reports open connections and queue waiting for each destination.

</details>

## Memory, garbage collection and runtime tuning (Q227–Q234)

### Q227. G1 pauses break a market-making quote budget

> **Scenario.** A market maker's Java quoting program must update prices within 2 ms at p99.9. With the G1 garbage collector, pauses of 15 to 25 ms happen every few seconds in busy markets. Each pause leaves old prices out long enough for others to exploit. The team suggests moving to generational ZGC, a bigger heap, or creating fewer objects on the busy path using object reuse and memory outside the heap. How do you measure which is best, and what does each cost in throughput and memory?

> **The idea:** Garbage collection can pause a program while it cleans memory. Create fewer objects, and choose a collector with short pauses.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the firm promises to update its prices within two thousandths of a second almost every time. Every few seconds, Java stops the program for 15 to 25 thousandths of a second to clean up its memory. During that pause, faster traders buy at the old, wrong price. The firm loses money on every pause.

**The everyday analogy:** a fruit seller in a street market shouts prices as the wholesale rate changes. Every few minutes, he stops to sweep the fruit skins off his stall. While he sweeps, quick buyers take fruit at the old price. He can hire a cleaner who works around him while he shouts. He can rent a bigger stall, so he sweeps less often. Or he can stop peeling fruit at the stall at all.

The comparison shows a limit. A cleaner who works beside you (a concurrent collector) still uses some of your time and space. So "no pauses" is never free.

#### Architectural answer

**1. Root cause / core challenge**

G1 is a Java garbage collector (memory cleaner). Do the maths before you choose.

- Suppose a 20 ms pause happens every 4 s (illustrative for "every few seconds").
- Then the engine is stopped **0.5%** of the time.
- Price updates arrive all the time. So about 5 in every 1,000 arrive during a pause and wait up to 20 ms.
- **p99.9 means one in 1,000**, so it falls inside a pause.

To meet 2 ms at p99.9, stops longer than 2 ms must affect fewer than 0.1% of updates. That needs pauses well under 2 ms, or far fewer pauses.

G1 young pauses (cleaning the area for new objects) grow with the **live objects copied** out of that area, not with the heap (memory) size. In busy market sessions, there is more market data and more quote objects.

So the allocation rate (new memory per second) rises and clean-ups run more often. Any objects still alive at the moment of clean-up make each pause longer.

**How to measure honestly:**

1. Record the market data of a busy session. Replay it at 1x and 2x speed against three builds. The first is G1 with a larger young area. The second is generational ZGC (another collector). The third is code that allocates little on the busy path, running on G1.
2. Measure the time from price tick to quote with a histogram that counts correctly. Record from the planned arrival time, not from when the engine got to it (this avoids coordinated omission).
3. Compare with GC logs (`-Xlog:gc*,safepoint`) and JFR (Java Flight Recorder) allocation samples. Then you know the allocation for each quote, not only pause times. Include time-to-safepoint, because a pause also includes the time to stop every thread.

**2. Production architectural fix**

1. **First, allocate less on the busy path. This helps every collector.**
   - Use JFR allocation samples to find the places that allocate the most for each quote.
   - Reuse message and quote objects through ring buffers (fixed circular lists) created in advance.
   - Read market data directly from off-heap buffers (memory outside the Java heap).
   - Avoid boxing (wrapping simple numbers in objects) in maps, by using primitive collections.
   - Set collection sizes in advance.

   Aim for almost no allocation for each tick on the quoting thread. With little rubbish, young clean-ups become rare and short.
2. **Then move to generational ZGC for what remains.**
   - ZGC finds and moves objects while the app keeps running.
   - Generational ZGC arrived in JDK 21 (JEP 439), became ZGC's default mode (JEP 474), and is the only ZGC mode from JDK 24 (JEP 490).
   - Pauses are usually well under a millisecond and do not grow with heap size.
   - Watch for **allocation stalls**, where a thread waits because the app allocated faster than ZGC cleaned. JFR records them. Any stall on the quoting thread breaks the time limit.
3. **Size the heap for ZGC.** A collector that runs beside the app needs spare memory. Start with more heap than G1 used, for example 1.5 times (illustrative). Tune until there are no stalls in the 2x replay.
4. **Remove other causes of irregular delay.**
   - Fix the quoting thread to its own CPU core.
   - Avoid CPU limits on the pod, or run on dedicated virtual machines.
   - Touch all heap memory at start (`-XX:+AlwaysPreTouch`).
   - Warm up the JIT (the runtime compiler) before going live.
5. **Guardrail:** test bytes allocated per quote in CI. A change that doubles it fails the build.

**3. Key trade-offs**

| Option | Effect on delay | Cost in throughput and memory |
|---|---|---|
| Larger heap on G1 | Fewer pauses, not shorter ones | More memory, and p99.9 is still inside pauses |
| Generational ZGC | Usually pauses under 1 ms | Cleaner threads take CPU from the app. Needs spare heap. Compare memory use with G1. |
| Code that allocates little | Fewer clean-ups with any collector | Engineering work. Reused objects risk bugs from old data. |
| Off-heap buffers | Market data never enters the heap | You manage memory yourself. Leaks are in native memory, which heap tools cannot see. |

**Where this stops working:** below about 100 microseconds at p99.9, smaller costs become visible. These are collector checks in the code, safepoints and the JIT undoing optimisations. Firms at that level write the whole system to create no rubbish, or move the busy path out of a managed runtime.

**Edge cases and exceptions:**

- **Reused objects that keep old data.** A quote object that is not fully reset can publish a field from the previous product. Reset in one method that tests cover, and check it in debug builds.
- **Allocation stalls hidden as delay.** ZGC may report tiny pauses while a thread waited 10 ms for memory. Watch JFR allocation stall events next to pause times, never pause times alone.
- **A real busy opening differs from a replay.** A replay of last month's busiest session may be calmer than the next one. Replay at 2x and 3x the recorded rate to find where stalls start.

#### Follow-up question and quick answer

> **Follow-up:** ZGC fixes the pauses, but CPU for each quote rises 15%. Is that acceptable?
>
> **Quick answer:** Work out the money. If the losses you avoid from old prices are more than the cost of the extra cores, yes. Then keep reducing allocation, because less rubbish also wins back the 15%.

> 🔗 **Go deeper:** [Q185. Market data p99.99 jitter costs members fills](#perf-m04/h-q185-market-data-p99-99-jitter-costs-members-fills) · [5. Avoiding garbage-collection pauses in .NET](#fin-matching-engine/h-5-avoiding-garbage-collection-pauses-in-net)

### Q228. JVM heap at a quarter of an 8 GiB container

> **Scenario.** A shop's Java product-page service runs in 8 GiB containers. The JVM uses its default settings, so the maximum heap is 25% of container memory. During a sale, the 2 GiB heap collects garbage non-stop, and p99 rises from 80 ms to 1.2 s. One team then set the heap to 90% of the limit. Its pods were OOMKilled (killed for using too much memory) because of metaspace, thread stacks and direct buffers. How do you plan the whole container's memory and prove the setting under load?

> **The idea:** A container's memory holds more than the Java heap. Leave room for the other areas, or the pod may be killed.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the service gets a large amount of memory, but by default Java uses only a quarter of it for its main working space (the heap). In a sale, that small space fills again and again. The program spends its time cleaning up, so pages become fifteen times slower. One team gave Java almost all of the memory. Then other, smaller memory users pushed the container over its limit, and the system killed it.

**The everyday analogy:** an airline gives you 8 kg of hand luggage. If you pack 2 kg, you run short of clothes on a long trip. If you fill 7.2 kg in the suitcase, you forget the laptop bag, the coat and the shopping, and the gate worker stops you. You must plan the whole allowance, item by item.

The comparison fails in one way. Some of these "items" grow during the flight (threads, buffers, compiled code). So you plan for the peak, not the weight at check-in.

#### Architectural answer

**1. Root cause / core challenge**

The JVM (Java runtime) reads the container limit from cgroups (the Linux feature that limits resources). `MaxRAMPercentage` is 25 by default. So an 8 GiB limit gives a **maximum heap of 2 GiB**, and 6 GiB is unused.

Under sale traffic, live objects plus new ones fill 2 GiB quickly. So clean-ups (garbage collection, GC) run one after another. They take CPU from requests, and p99 rises from 80 ms to 1.2 s.

The 90% setting fails in the opposite way. A JVM uses the heap **plus** other native memory outside it.

**Worked example:** the 90% setting against an 8 GiB limit.

| Part | Usual size (illustrative, so measure with NMT) |
|---|---|
| Heap at 90% | 7.2 GiB |
| Metaspace (class data) | 150-300 MiB |
| Code cache (HotSpot reserves 240 MiB by default. Check with `-XX:+PrintFlagsFinal`.) | 100-240 MiB |
| Thread stacks, about 400 threads | 200-400 MiB |
| Direct buffers (HTTP client, Netty) | 100-500 MiB |
| GC data structures, JIT, system memory allocator (libc) areas | 200-500 MiB |
| **Total** | **8.0-9.4 GiB, over the 8 GiB limit** |

NMT (Native Memory Tracking) is the JVM tool that measures this memory.

Any peak pushes the container over its limit. Then the Linux kernel kills the whole container. Java never sees an `OutOfMemoryError`.

**How to prove it:**

- Run a load test with `-XX:NativeMemoryTracking=summary`.
- Run `jcmd <pid> VM.native_memory summary` at peak.
- Compare its total with the container's memory in use (`container_memory_working_set_bytes`).
- The difference is memory from libc and other parts that are not tracked.

**2. Production architectural fix**

1. **Plan the whole container, from the top down.** Start from the limit. Subtract the measured non-heap memory at peak and a safety margin of about 10%. Give the rest to the heap. For this service, that is probably a 60-70% heap (illustrative), about 5 GiB. That is 2.5 times today's heap.
2. **Set it clearly and limit the other areas. Then failures are Java errors, not kills.**

```yaml
# shape only - check the current docs
resources:
  requests: { memory: "8Gi", cpu: "2" }
  limits:   { memory: "8Gi" }
env:
  - name: JAVA_TOOL_OPTIONS
    value: >-
      -XX:MaxRAMPercentage=65
      -XX:MaxMetaspaceSize=384m
      -XX:MaxDirectMemorySize=512m
      -XX:ReservedCodeCacheSize=240m
      -XX:+ExitOnOutOfMemoryError
```

   Set the memory request equal to the limit. Then the scheduler (which places pods) reserves all the memory the pod can use. So when a node is short of memory, this pod is not chosen for removal before pods that use more than they asked for.

3. **Limit the threads.** Thread stack memory grows with the number of threads. So limit server and client thread pools, and count threads in the budget.
4. **Prove it under load.** Replay the sale peak at 1.5x for one hour. To pass:
   - GC time is under 5% of CPU (illustrative).
   - No clean-ups run one after another.
   - p99 is near the 80 ms baseline.
   - Memory in use is at or below 85% of the limit at peak.

   Then run a 4-hour soak test (long steady load), because metaspace and direct buffers can grow slowly.
5. **Make it a template.** Put the budget method and JVM settings in the platform's base image, with NMT available by a switch. Then every Java team starts from a measured budget, not 25% or 90%.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Default 25% | Safe from kills | Wastes 6 GiB, and constant clean-up at peak |
| 90% heap | Fewest clean-ups | Kills when non-heap memory grows |
| Measured 60-70% with limits | Fewer clean-ups and no kills | Needs NMT measurement for each service. Check again after library upgrades. |
| Fixed `-Xmx` instead of a percentage | Exact | Breaks without warning when someone changes the container limit |

**Where this stops working:** the live data at peak may come close to the heap budget. Then more heap only delays the problem. Reduce live data (caches inside the heap are the usual cause) or add more pods, instead of a bigger container.

**Edge cases and exceptions:**

- **File cache counts in some metrics.** A service that writes files can show high memory that the kernel can take back. Alert on memory in use (working set). Confirm kills from the container's last state reason, not from a memory chart.
- **The direct buffer limit follows the heap.** On HotSpot, if you do not set `MaxDirectMemorySize`, its limit is about the maximum heap size. So a bigger heap silently raises the native limit too. Always set it yourself.
- **Old JDKs ignore cgroup v2** (the newer version of cgroups). Support arrived in later JDK updates. An older JDK 8 or 11 may size itself from the whole server's memory. Check the real `MaxHeapSize` in the start-up logs.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the memory limit much higher than the request and let pods use extra when needed?
>
> **Quick answer:** A limit above the request lets the pod use memory that the scheduler never reserved. So when the node is short of memory, it is among the first to be removed, and it can starve other pods. For a JVM with a fixed heap, set the request equal to the limit and size the heap inside it.

> 🔗 **Go deeper:** [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees) · [Q428. OOMKilled with a small managed heap](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap)

### Q229. Chat gateway in Go OOMKilled at reconnect peaks

> **Scenario.** A messaging app's Go WebSocket gateway holds 400,000 connections per pod in a 6 GiB container, with default garbage collector settings. A short regional network fault makes millions of clients reconnect at once. Per-connection buffers double the live memory, the runtime lets it grow until the kernel kills the pod. The reconnect rush moves on to the next pod. How do you set a memory limit for the runtime, limit new connections and use less memory per connection? What speed do you give up?

> **The idea:** A memory cleaner may let the heap grow past the container's limit. Tell it the limit, and control how many connections arrive.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** each gateway server keeps 400,000 phones connected for chat. After a short network problem, all the phones reconnect at once. The server's memory use doubles, and the system kills it. Its 400,000 users then move to the next server, which dies the same way, and the outage spreads.

**The everyday analogy:** a storm cancels three ferry sailings, so everyone rushes to the next boat. There is no gate on the walkway, and the boat takes passengers until it leans over. Its passengers then flood the next boat. A gate that lets on a set number each minute, a boat that knows its weight limit, and lighter bags for each passenger all help.

The comparison fails in one way. A ferry sinks only when it has too much load. A Go program can also die because nobody told its runtime the memory limit, even if the real load would have fitted.

#### Architectural answer

**1. Root cause / core challenge**

Go's garbage collector (GC, the memory cleaner) sets the next heap target from the live heap (memory still in use):

- target = live + (live + roots) × `GOGC` ÷ 100.
- With the default `GOGC` of 100, the heap may grow to about **twice the live heap** before the next clean-up.

With the question's numbers (live heap illustrative):

| State | Live heap | Heap target at GOGC 100 | Fits in 6 GiB? |
|---|---|---|---|
| Normal, 400,000 connections | about 2.5 GiB (about 6.5 KiB per connection) | about 5 GiB | Just |
| Reconnect storm, live heap doubles | about 5 GiB | about 10 GiB | No, the kernel kills the container |

`GOMEMLIMIT` tells the Go runtime its memory limit. Without it, the runtime does not know the container has 6 GiB. It follows its own target, passes the container limit, and the kernel kills the pod.

During a storm, live memory really does double. Old connections are not closed yet. New ones are in the middle of the TLS handshake, with buffers. Login calls are in progress, and there are new read and write buffers.

The chain of failures comes from **no admission control** (no limit on who gets in). A dead pod's 400,000 clients reconnect to the other pods, which were already near their limit.

**How to prove it:** check the runtime metrics `/memory/classes/heap/objects:bytes` and `/gc/heap/goal:bytes` (from `runtime/metrics`). Check connections and accept rate per pod. Check the container's last termination reason around the network problem.

**2. Production architectural fix**

1. **Tell the runtime its limit.** Set `GOMEMLIMIT` to about 90% of the container limit. The Go GC guide advises 5-10% spare for memory the runtime does not track. Pass it in from the downward API (Kubernetes settings given to the pod), so it follows the limit:

```yaml
# shape only - check the current docs
env:
  - name: GOMEMLIMIT
    valueFrom:
      resourceFieldRef:
        resource: limits.memory
        divisor: "1"
  # then scale to about 90% in an entrypoint script,
  # or set e.g. GOMEMLIMIT=5400MiB directly
```

   As the heap gets near the limit, the GC runs more often, so the heap does not go past it. The limit is **soft**. The guide says GC CPU is limited to about 50% over a time window, to avoid the program spending all its time cleaning. So in a real overload, memory can still pass the limit. That is why step 2 matters.

2. **Limit who gets in on each pod.** Set a maximum number of connections (for example 450,000, illustrative) and a maximum handshake rate (for example 5,000 a second, illustrative). Above either, refuse the connection at once with a retry-after hint, before you create buffers. A pod at its limit stays alive and keeps serving its current users.
3. **Make clients reconnect politely.** The client library waits longer after each failure with full jitter (random delay), starting from a random delay of a few seconds. It follows the server's hint. Then a storm of millions spreads over a minute or two, not one second.
4. **Use less memory for each connection.**
   - Do not keep read and write buffers on idle connections. Read with a small stack buffer. Borrow from a `sync.Pool` (a set of reusable buffers) only while a message is in progress.
   - Avoid two goroutines (Go's light threads) for each connection where one is enough. Each one has its own stack.
   - Reduce maps and logging data for each connection.

   Going from about 6.5 KiB to 3 KiB (illustrative) more than halves the live heap for the same number of connections.
5. **Size the servers for one failed pod during a storm.** Each pod must take its share of a dead pod's clients within its limits. This is N+1 (one spare). Add pods before known events.

**3. Key trade-offs**

| Change | What you gain | What delay you accept |
|---|---|---|
| `GOMEMLIMIT` near the limit | No kills from going over in normal storms | More clean-ups near the limit. Message p99 rises while GC CPU goes towards 50%. |
| Admission limits | Pods survive, with no chain of failures | Some users wait seconds to reconnect |
| Client backoff with jitter | The storm spreads over minutes | The middle reconnect time grows |
| Reused buffers | Half the memory per connection | A little more CPU for each message, and pool activity |

**Where this stops working:** the normal live heap alone may be near the limit. Then `GOMEMLIMIT` makes the GC run all the time and delays grow very badly. Reduce connections per pod or memory per connection. The limit protects against sudden peaks. It is not a way to fit more in.

**Edge cases and exceptions:**

- **`GOGC=off` with a memory limit.** The guide calls this the most economical use of resources. But the heap then always grows to the limit, with no room for a storm. Keep a normal `GOGC` value for a shared gateway with sudden peaks.
- **CPU limits change `GOMAXPROCS`** (the number of threads running Go code). Since Go 1.25, the runtime sets it from the container CPU limit. A low limit means fewer threads for GC work in a storm, so the GC falls behind sooner.
- **A load balancer that retries.** The network (L4) or HTTP (L7) load balancer in front may retry a refused connection on another pod at once. Then admission limits only move the storm. Make the balancer treat a refusal as final, and let the client wait.

#### Follow-up question and quick answer

> **Follow-up:** Why not just give the pods 12 GiB and keep the defaults?
>
> **Quick answer:** At `GOGC` 100, the heap target is twice the live heap. A storm that doubles live memory to 5 GiB aims for 10 GiB, and a bigger storm aims higher. Without a runtime limit and admission limits, any fixed size only moves the failure point. You also pay for idle memory all the rest of the year.

> 🔗 **Go deeper:** [Q246. Conntrack table fills on WebSocket gateway nodes](#perf-m05/h-q246-conntrack-table-fills-on-websocket-gateway-nodes) · [Q159. Award show needs connections not requests modelled](#perf-m04/h-q159-award-show-needs-connections-not-requests-modelled)

### Q230. Tiered JIT warm-up after every authorisation scale-out

> **Scenario.** A card company's .NET authorisation service scales out about 30 times a day. Each new pod is ready in 4 s. But for the next 40 s, its p99 is three times normal, while tiered compilation and dynamic PGO (the runtime improves busy code as it runs) optimise methods. 3% of authorisations on new pods miss the 150 ms budget. Do you ship ReadyToRun images, move to Native AOT, send warm-up traffic before readiness or increase traffic slowly, and what does each give up?

> **The idea:** A new .NET service is slow until its busy code has been optimised. Ready to answer is not the same as ready to be fast.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** when the card system adds servers for more traffic, each new server is slow for its first 40 seconds. It is still improving its own code. During that time, 3 in every 100 card payments it handles take too long and may be refused. This happens about 30 times a day.

**The everyday analogy:** a supermarket opens a new checkout at the busy time with a trainee who must look up every product code. For the first hour, that queue moves at a third of the speed. Yet the queue manager sends it the same number of shoppers as the others. You can train the worker before opening, give them a printed code card, or send them fewer shoppers at first.

The comparison matters in one way. The trainee learns from the real shoppers in front of them, just as dynamic PGO learns from real traffic. So practice with fake shoppers helps only if it looks like real shopping.

#### Architectural answer

**1. Root cause / core challenge**

Readiness (the pod's "I can take traffic" check) says the process can answer, not that it is fast. The JIT is the compiler that turns code into machine code while the app runs.

- With tiered compilation (on by default since .NET Core 3.0), methods first run as quick, unoptimised code. Or they run as ReadyToRun code (compiled in advance).
- Often-used (hot) methods are then compiled again in the background with full optimisation.
- Since .NET 8, dynamic PGO (profile-guided optimisation) is on by default. Hot methods first go through a stage that records how they are used. This makes the final code faster but the warm-up longer.
- Connection pools, TLS sessions, caches and thread pool growth also warm up in the same period.

**Worked example:** the size of the damage (traffic numbers illustrative).

| Quantity | Value |
|---|---|
| New pods per scale-out | 3 |
| Approvals per pod per second | 400 |
| Approvals in each pod's 40 s warm-up | 16,000 |
| Missed time limit at 3% | 480 per pod |
| Per day: 30 scale-outs × 3 pods × 480 | **about 43,000 misses** |

So warm-up alone can cause tens of thousands of refused payments, or approvals by a backup system (stand-in), each day.

**How to prove it:** chart `dotnet.jit.compiled_methods` and `dotnet.jit.compilation.time` (System.Runtime meter, .NET 9 and later) against pod age, next to p99 by pod age. If p99 settles when JIT activity becomes flat, the cause is compilation. If it settles later, look at connection and cache warm-up.

**2. Production architectural fix**

1. **Send traffic to new pods gradually (now, no code change).** With Istio, the `DestinationRule` `warmup` setting gives new pods a growing share of traffic over a set time. By default, `minimumPercent` is 10 and `aggression` is linear. It works only with round-robin and least-request load balancing. With a 60 s ramp, new pods take a small share while they compile.
2. **Warm up before readiness.**
   - At start, replay typical approvals through the real code paths. Use recorded data with personal details removed, and send calls for the scheme and ledger to stubs (fake services).
   - Cover every card type, currency and rule path.
   - Mark the pod ready only when JIT activity has become flat and a test request meets the speed target.
   - Use a startup probe (a check only during start), so the longer start does not fail the liveness check.
3. **Ship ReadyToRun images.** Microsoft Learn says ReadyToRun reduces JIT work at start and on the first use of any code. Tiered compilation still replaces hot ReadyToRun methods with JIT code. So the optimising stage remains, but it starts from compiled code, not unoptimised code. Images become larger, usually two to three times for the compiled files.
4. **Scale earlier.** Thirty scale-outs a day suggest the autoscaler reacts late. Scale on an early signal, with spare capacity. Then new pods are warm before they are needed.
5. **Check Native AOT separately.** Native AOT compiles everything in advance, so there is no JIT and no warm-up. But Microsoft Learn lists firm limits: no code creation while running, required trimming (removing unused code), and `System.Linq.Expressions` is interpreted. Without dynamic PGO, the steady speed can be lower than a warmed JIT build. Test this before you choose it.

```mermaid
sequenceDiagram
  participant K as Kubelet
  participant P as New pod
  participant S as Stubs
  participant M as Mesh
  K->>P: start container
  P->>S: replay warm-up authorisations
  S-->>P: stub responses
  P->>P: JIT and PGO settle
  K->>P: startup and readiness probes pass
  M->>P: 10 percent of share
  M->>P: full share after ramp
```

**3. Key trade-offs**

| Option | Gain | What you give up |
|---|---|---|
| Gradual traffic ramp | No code change, and fewer requests reach cold pods | A scale-out takes longer to add real capacity |
| Warm-up replay | The pod is fast on its first real request | Readiness grows from 4 s to perhaps 30 s. The replay must match real paths and move no real money. |
| ReadyToRun | Faster first calls and shorter warm-up | Larger images. Hot code is still compiled again. |
| Native AOT | No JIT warm-up at all | Library limits, no dynamic PGO and a move project |

**Where this stops working:** the autoscaler may add pods because the current ones are already full. Then a 30 s warm-up leaves the service overloaded for longer. Fix spare capacity first. Warm-up only makes new pods good, not early.

**Edge cases and exceptions:**

- **Warm-up traffic that is not typical.** If you replay only one card type in one currency, PGO learns only one path. The first contactless payment in a foreign currency then runs cold code. Build the replay from a sample that covers each decision path.
- **Side effects of warm-up.** A replayed approval that reaches the real ledger or scheme moves money or blocks funds. Send warm-up to stubs using settings that real calls cannot use. Stop the start-up if the stubs are not set.
- **Ramp with only a few pods.** With three pods, a new one at 10% share pushes extra load to the two warm ones at peak. Check that they have spare capacity for the ramp period.

#### Follow-up question and quick answer

> **Follow-up:** The risk team asks if warm-up traffic could ever approve a real card. How do you prove it cannot?
>
> **Quick answer:** Warm-up uses a reserved test card number range (BIN) that the real scheme connector rejects. It runs against stub addresses that exist only in the warm-up settings. The service refuses to start if the stub settings are missing. Add a pipeline test that sends a warm-up request to the production connector and expects a rejection.

> 🔗 **Go deeper:** [Q249. Fresh ranking pods take full traffic cold](#perf-m05/h-q249-fresh-ranking-pods-take-full-traffic-cold) · [Q118. Java pricing engines run cold for five minutes](#perf-m03/h-q118-java-pricing-engines-run-cold-for-five-minutes) · [Q480. Native AOT as a mandate versus service by service](#sa-m10/h-q480-native-aot-as-a-mandate-versus-service-by-service)

### Q231. Memory-bound node pools across 2,000 retail pods

> **Scenario.** A retail group's AKS clusters run 2,000 .NET and Java pods. Their memory requests were set from peak heap in load tests years ago. Node pools have 85% of memory reserved but use only 30% of CPU. So memory alone sets the number of nodes, and the monthly bill keeps rising. How would you run a programme to tune runtimes, covering heap settings that respect the container, garbage collector modes and correct requests, across 40 teams? What return and risk evidence would convince finance and service owners?

> **The idea:** Kubernetes places pods by the memory they request, not what they use. Requests that are too high waste servers.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the retailer pays for servers one by one. The servers count as "full" because every program has reserved a lot of memory, based on tests from years ago. Most of the processors in those servers do nothing. If programs reserved only what they really use, the same work would fit on far fewer servers.

**The everyday analogy:** a storage site rents units to customers. Years ago, each customer booked a unit big enough for the most they ever owned. The manager keeps building new blocks because every unit is booked. If you walk the corridors, most units are only a third full.

The comparison fails in one way. A customer's boxes do not grow to fill the unit. But a Java or .NET runtime with a large memory allowance will use it. So "memory seen in use" is more than the program really needs.

#### Architectural answer

**1. Root cause / core challenge**

Kubernetes places pods on nodes (servers) by their **requests** (reserved amounts), not their use. Memory requests were set from old peak heaps. So nodes look "full" at 85% memory reserved while CPU is at 30%. So memory decides the number of nodes.

The trap is that seen memory use **is not** true need. Managed runtimes size their heap (working memory) from what they are allowed:

- A JVM with a large `-Xmx` grows the heap because it can.
- So does .NET Server GC with many cores and no DATAS (automatic heap sizing).

So "peak heap" in a load test mostly measured the setting. The real need is the **live set** (memory still in use after a full clean-up), plus non-heap memory, plus spare room.

**Worked example:** the size of the gain (average pod figures illustrative).

| | Today | After right-sizing |
|---|---|---|
| Average memory request | 3 GiB | 1.8 GiB |
| Total requested | 6,000 GiB | 3,600 GiB |
| Nodes needed (64 GiB nodes, about 49 GiB usable at 85%) | about 122 | about 74 |
| CPU use per node | 30% | about 49% |

Cutting memory requests by 40% removes about 48 nodes. CPU use moves to a healthier level, still below a usual CPU target of 60-70%.

**2. Production architectural fix**

1. **Measure for four weeks, including a peak event.**
   - For each service, record memory in use at p99 and the live heap after full GC (from GC logs or runtime metrics). Also record the share of CPU used by GC, and p99 delay.
   - VPA (Vertical Pod Autoscaler, which suggests request sizes) in `Off` mode gives advice for .NET services on AKS.
   - But Microsoft Learn says **VPA does not support JVM workloads** (it cannot see real memory use well). It keeps only eight days of history, and is advised for up to 1,000 pods per cluster.
   - For Java, use the live sets from GC logs.
2. **Publish runtime standards in the platform base images.**
   - **.NET:** run .NET 10. There, DATAS is on by default with Server GC (since .NET 9) and sizes the heap to the live data. The hard heap limit is already 75% of the container limit by default. Services still on .NET 8, whose support ended in November 2026, get the upgrade and the saving together.
   - **Java:** set `MaxRAMPercentage` yourself from a measured budget (heap plus non-heap). Limit metaspace and direct memory. Use a collector that gives unused memory back to the operating system when the service is quiet.
   - **Requests:** memory request = measured p99 memory in use + 15-25% spare (illustrative). For JVMs, set the limit equal to the request.
3. **Release in groups with an undo rule.** Test five services across both runtimes first. Then do groups of five to eight teams. Each change goes through a canary (a small share of traffic first) with checks. There must be no OOM (out of memory) kills. p99 must stay within 5% of the baseline, and GC CPU under an agreed share.
4. **Then pack the nodes again.** When requests fall, combine node pools (groups of nodes). Some services really need a lot of memory. Move them to a memory-rich pool. Esv6 sizes have 8 GiB per vCPU, against 4 GiB for Dsv6. So a memory-heavy pod pays for less idle CPU.
5. **Fund and manage it.** FinOps (the cloud cost team) reports node-hours saved for each group, using AKS cost analysis by namespace. Teams see their own cost report (showback). The platform team owns the base images and checks. The architecture board sets the standard. Each service owner approves their canary.

**3. Key trade-offs**

| Action | Saving | Risk |
|---|---|---|
| Right-sized requests | Largest, with fewer nodes | Too small causes OOM kills. The data must include a peak. |
| DATAS and clear Java heap settings | Smaller heaps | A little more GC CPU. Can affect p99 for services with sudden peaks. |
| Memory-rich pools | Better fit for services that truly need much memory | More pools to manage, and pods fit together less flexibly |
| Doing nothing | No risk this quarter | The bill keeps growing with every new service |

**Where this stops working:** CPU use may rise towards your target, so CPU, not memory, becomes the limit. Then cutting more memory saves nothing. Then improve code efficiency and right-size CPU.

**Edge cases and exceptions:**

- **Seasonal live sets.** A product list cache may be twice as big before a sale. Measure across the last peak. If not, the new request size causes an OOM kill on the biggest day.
- **Sidecars count too.** Sidecars (helper containers for the service mesh and logs) have their own requests. With 2,000 pods, a 128 MiB sidecar request is 250 GiB. Include them in the programme.
- **Burstable on purpose.** Some teams set limits above requests to handle rare peaks. Then their pods are the first to be removed when a node is short of memory. Allow this by policy only for services that are not critical.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks for a promised saving figure before approval. What do you give them?
>
> **Quick answer:** Give a range from the measured gap between requests and p99 memory in use. Use the real node reduction from the test group as the first proof. Promise to report real savings for each group, and to stop if a group fails the OOM or delay checks.

> 🔗 **Go deeper:** [VPA: right-sizing the requests](#k8s-autoscaling/h-vpa-right-sizing-the-requests) · [Q426. Disabling DATAS sizes the GC to the node](#sa-m09/h-q426-disabling-datas-sizes-the-gc-to-the-node) · [Q144. Teams over-request CPU to protect p99](#perf-m03/h-q144-teams-over-request-cpu-to-protect-p99)

### Q232. Timeline service spends 18 percent CPU in GC

> **Scenario.** A social network's timeline service creates about 300 MB of new objects a second per pod. Most come from reading Protobuf messages and immediately copying them into reply objects. It spends 18% of its CPU on garbage collection, and Gen2 collections match its p99.9 jumps to 600 ms. Do you reuse buffers, read fields only when needed, make messages smaller or just add pods? How would you make memory use per request a tracked speed budget, not a one-time fix?

> **The idea:** Creating many short-lived objects costs CPU to clean them up. Reduce what each request allocates.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** for every timeline it serves, the service unpacks data into one set of objects, copies it into a second set and throws away the first. Almost a fifth of its computing time goes on cleaning up that waste. Sometimes a big clean-up freezes requests for more than half a second. More servers would hide the cost, not reduce it.

**The everyday analogy:** a sweet shop at festival time takes each box from the supplier. It unpacks every sweet into a new gift box and throws away the supplier's box and wrapping. The floor fills with packaging. Now and then, the shop closes its door while the whole floor is cleared.

The comparison fails in one way. The shop could hand the supplier's box straight to the customer. A service usually must reshape data for the client. So the goal is to unpack less and reuse packaging, not to unpack nothing.

#### Architectural answer

**1. Root cause / core challenge**

Allocation (creating new objects) costs CPU twice: once to create them and again to clean them up (garbage collection, GC). The service allocates 300 MB a second on each pod. At an illustrative 1,500 timeline requests a second, that is about **200 KB for each request**.

Most objects die young. .NET handles these cheaply in gen0 (the youngest group). But 18% of CPU in GC means either gen0 runs very often, or objects reach gen2 (the oldest group).

Two things push objects to gen2:

- **Large buffers.** Objects of 85,000 bytes or more go on the large object heap (LOH, this is the default limit). It is cleaned only with gen2. Reading a whole timeline into one `byte[]` puts every request on the LOH. And allocating on the LOH itself starts gen2 clean-ups.
- **Middle-age objects.** Some objects stay alive across an `await` on a slow system. They survive gen0 and gen1 and move up. Then they die in gen2, where cleaning costs the most.

Most gen2 clean-ups run in the background. But a blocking or compacting gen2 pauses every thread. This happens, for example, to remove gaps in the LOH. That is the 600 ms spike.

**How to prove it:**

- A GC trace gives the trigger reason and pause time for each gen2. For example, use `dotnet-trace` with a GC profile and view it in PerfView (check the current profile names).
- An allocation profile shows the types that use the most bytes.
- The `System.Runtime` meter in .NET 9+ gives `dotnet.gc.heap.total_allocated`, `dotnet.gc.collections` by generation and `dotnet.gc.pause.time`.
- So bytes per request = allocation rate ÷ request rate.

**2. Production architectural fix**

1. **First, stop the LOH traffic.** Read data into pooled (reused) buffers (`ArrayPool<byte>.Shared`, or a reusable stream) instead of new arrays. Parse straight from the pooled buffer or a `ReadOnlySequence<byte>`. This removes the main gen2 cause, and usually the 600 ms spikes.
2. **Remove the middle set of objects.** Today the path is bytes, then Protobuf objects, then DTOs (data transfer objects), then JSON. Options, cheapest first:
   - Write from the parsed message straight to the response, field by field, without building DTOs.
   - If the client accepts Protobuf, pass inner messages through as bytes without creating objects.
   - Read lazily: parse only the fields this endpoint returns.
3. **Make the data smaller at the source.** Ask the other service for only the fields the timeline needs (a field mask or a smaller message). Fewer bytes mean less to parse and less to allocate.
4. **Check the GC mode, after the code fixes.** Server GC with DATAS (default from .NET 9) adjusts the number and size of heaps. Measure gen0 frequency and pause time before and after. Do not tune GC settings to hide allocation.
5. **Make allocation a budget.**
   - Track bytes allocated per request for each endpoint, with a target (for example under 60 KB, illustrative).
   - Add a benchmark (speed test) of the busy path with memory measurement to CI. Fail the build if bytes per operation rise more than 10% (illustrative).
   - Show bytes per request next to p99 on the service dashboard. Review it in performance reviews, like delay.
6. **Adding pods is the last choice.** It spreads the 18% over more pods but does not reduce it. The GC CPU for each request stays the same, and you pay for more nodes.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Pooled buffers | Removes LOH traffic and most gen2 spikes | You must return every buffer. Using one after return causes bugs. |
| Skip the DTO layer | Halves allocations on the busy path | Ties the response shape to the message format |
| Lazy or pass-through parsing | Least work per request | Harder code, and schema changes need care |
| Smaller data | Less parsing and network cost | Needs a change by the other team |
| Add pods | Fast | You keep paying the 18%, and server cost rises |

**Where this stops working:** once most allocation is gone and GC is a few per cent of CPU, more pooling adds risk for little gain. Then turning data into messages (serialisation), not GC, uses most CPU. Then reduce the data size.

**Edge cases and exceptions:**

- **Returning a rented buffer twice.** Then two requests can share one buffer, and one user's timeline can appear in another's. Wrap each buffer in one owner type that returns it only once. Test the path with random inputs (fuzzing).
- **Pooled buffers that are too big.** Renting 1 MB for 2 KB of data and holding it across an `await` uses more memory, without more allocation. Rent the size you need, and limit the pool sizes.
- **Benchmarks that miss real shapes.** A CI benchmark with a 20-post timeline will not reach the 85,000-byte LOH limit that a 500-post timeline passes. Include the p99 data size in the benchmark inputs.

#### Follow-up question and quick answer

> **Follow-up:** A developer says GC is "free" because it runs on background threads. How do you answer?
>
> **Quick answer:** Background GC threads use the same CPU cores that your requests need. So 18% of CPU in GC means 18% fewer requests on each pod. Blocking gen2 clean-ups also still stop every thread. The 600 ms p99.9 spikes prove it.

> 🔗 **Go deeper:** [Q427. DATAS versus Server GC for burst latency](#sa-m09/h-q427-datas-versus-server-gc-for-burst-latency) · [Q94. Six billion JSON events a day versus Avro](#perf-m02/h-q94-six-billion-json-events-a-day-versus-avro)

### Q233. Runtime upgrade programme for 900 banking services

> **Scenario.** A bank runs 900 services on .NET Framework 4.8, .NET 8 (support ended in November 2026) and Java 8, 11 and 17. Trial upgrades to .NET 10 and Java 21 cut CPU by 20 to 35% and improved p99. But each takes two to six weeks of team work, and time slots for changes are limited. How do you order the programme by speed gain, cost, risk and support status? How do you prove the gains so that they pay for later waves?

> **The idea:** A runtime upgrade can cut risk and CPU use, but takes team time. Rank services by support dates, gain and effort.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank runs 900 programs on older versions of their base platforms, and some of those versions no longer get security fixes. Upgrades make programs clearly cheaper and faster. But each upgrade costs weeks of a team's time and a place in a busy change calendar. The bank needs a work order that reduces risk first and pays for itself.

**The everyday analogy:** a city bus company puts new engines in its buses. New engines use a quarter less fuel. But the garage has few repair places. So it starts with buses whose engine warranty has ended. Then it does the busiest routes, where the fuel saving is biggest, and uses those savings to pay for the next group.

The comparison fails in one way. A meter easily shows an engine's fuel saving. A software saving hides inside changing traffic. So you need careful measurement, or you cannot prove the saving.

#### Architectural answer

**1. Root cause / core challenge**

For each service you must weigh four things: **support risk, performance gain, effort and change risk**. The support facts set the timetable:

| Runtime | Status (December 2026) |
|---|---|
| .NET 8 | Support ended 10 November 2026, so no security fixes |
| .NET Framework 4.8 | Supported as part of Windows under the Component Lifecycle Policy. No new runtime performance work. |
| Java 11 and 17 (Microsoft Build of OpenJDK) | Earliest end of support September 2027 |
| Java 8 | Depends on the supplier of the build, so check its support date |
| Targets: .NET 10 LTS, Java 21 or 25 LTS | .NET 10 is supported until November 2028. Microsoft Build of OpenJDK 21 until at least September 2028, 25 until at least September 2030. |

LTS means long-term support.

**Worked example:** the budget and the gain (spread illustrative).

| Quantity | Value |
|---|---|
| Effort at an average of 4 weeks × 900 services | 3,600 team-weeks |
| If the top 10% of services by CPU use 60% of compute | 90 services |
| CPU saving of 25% on those 90 | about 15% of all compute |

So 10% of the effort can give most of the saving. The order matters more than the speed.

**2. Production architectural fix**

1. **Score every service** on:
   - support risk (unsupported now, within 12 months, later);
   - compute cost (CPU-hours from cost data);
   - expected gain (from the pilot range, adjusted by type of work);
   - effort (dependency check, test coverage, framework features used);
   - difficulty of getting a change window.

   Publish the ranked list.
2. **Wave 0, now: .NET 8 to .NET 10.** .NET 8 is unsupported. A move between modern .NET versions is usually the cheapest (often the two-week end). Security risk drives this wave, not savings. Target .NET 10 LTS, not .NET 11 STS (short-term support), to avoid another upgrade soon.
3. **Wave 1: costly Java 8 and 11 services to 21 or 25.** They have the biggest CPU share. They also gain container awareness and modern collectors (memory cleaners). Use automatic code-change recipes to reduce effort. Choose 25 where libraries allow, for its longer support.
4. **Wave 2: Java 17 and the rest, by score.** Java 17 is supported until at least September 2027, so plan to finish before then.
5. **.NET Framework 4.8 last, and only with a business case.** It is still supported. But moving it usually means Linux containers instead of Windows, and API changes, so the effort is highest. Move services with large compute or modernisation value. Leave stable low-cost ones until the application itself is replaced.
6. **Make change windows easier.** Release the runtime upgrade alone, with no feature changes. Use a canary (a small share of traffic first) and an instant undo (keep the old image ready). Then the risk is low enough for normal windows.
7. **Prove the gain with a unit measure.** Total CPU changes with traffic. So measure **CPU-seconds per 1,000 requests** and p99 at the same load. Use the same load test replay before and after, plus a production canary with the same traffic share. FinOps (the cloud cost team) turns the change into node-hours and money for each service, and records it in a savings register.
8. **Fund the next wave from the register.** The board releases capacity for wave *n+1* based on real savings from wave *n*. Teams keep part of their saving as time for their own work, which encourages them to volunteer.
9. **Rules.** The architecture board sets the runtime standard: only supported LTS versions, the latest and the one before (N and N-1). An unsupported runtime needs a time-limited risk approval from the CISO (chief information security officer). The platform team owns base images, and each service owner owns their upgrade.

**3. Key trade-offs**

| Order rule | Gain | Cost |
|---|---|---|
| Support risk first | Removes security risk and pleases auditors | Savings come later |
| Savings first | Funds the programme fastest | Unsupported services wait |
| Effort first (easy wins) | Builds speed | Neither the most risk nor the most money |
| Mixed score (advised) | Balances all three | Needs data and a group to keep the score up to date |

**Where this stops working:** the gains may come mostly from a few busy code paths. Then fixing those directly can beat a runtime upgrade with less effort. Score "improve it where it is" as an option too, especially for .NET Framework services far from a move.

**Edge cases and exceptions:**

- **Gains that do not transfer.** The 20-35% came from pilots, probably services limited by CPU. A service limited by waiting for I/O may save little CPU. Measure it before you count it in the savings case.
- **Changed behaviour in the new runtime.** Defaults change between versions, for example GC modes, TLS and certificate handling, or serialisation. Run each service's contract tests and replay tests, not only unit tests.
- **Shared libraries hold everyone back.** One in-house library on an old version can block 200 services. Upgrade shared libraries first, and build them for both old and new versions during the move.

#### Follow-up question and quick answer

> **Follow-up:** The CFO (finance director) asks why the CPU saving does not show on the cloud bill after wave 1. What happened?
>
> **Quick answer:** Free CPU inside nodes saves nothing until requests are lowered and nodes are removed. Each wave must end with right-sizing requests and packing node pools again. The savings register must record node-hours removed, not CPU percentages.

> 🔗 **Go deeper:** [Q212. Compatibility upgrade across 1,400 banking databases](#perf-m05/h-q212-compatibility-upgrade-across-1-400-banking-databases) · [Q312. Shared logging library upgrade raises fleet CPU 15 percent](#perf-m06/h-q312-shared-logging-library-upgrade-raises-fleet-cpu-15-percent)

### Q234. Four thousand OOM kills a day on the shared platform

> **Scenario.** A social network's shared Kubernetes platform records about 4,000 OOM (out of memory) kills a day across 300 services. Each one drops requests in progress and restarts a cold pod. Teams guess memory limits, some far above requests and some below real peaks, and memory pressure on nodes also removes innocent neighbours. What rules for memory requests and limits would you set for each type of workload? What data shows the cause of each kill, and how do you get 40 teams to follow?

> **The idea:** Different events can all be called "out of memory". Find the cause of each kill before you set the rules.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** thousands of times a day, a program on the shared servers is killed for using too much memory. It loses its current work and restarts slowly. Some teams ask for little memory but use a lot, which starves other teams' programs on the same server. Nobody can easily say whose program caused which kill.

**The everyday analogy:** in a hostel, guests say how much luggage they bring, and a manager gives out rooms based on that. Some guests bring three times more than they said. The room overflows, and the manager starts throwing out bags, sometimes from guests who told the truth.

The comparison fails in one way. Here there are two managers, the Linux kernel and the kubelet (the Kubernetes agent on each server). They choose victims by different rules. So you must know which one acted before you blame anyone.

#### Architectural answer

**1. Root cause / core challenge**

"OOM (out of memory) kill" covers three different events. The policy must separate them.

1. **Container limit kill.** A container passes its own memory limit and the kernel kills it. On cgroup v2 (the newer Linux resource control), the kubelet sets `memory.oom.group` by default. So the whole container dies, not just one process. Cause: the limit is below the real peak. Owner: the service team.
2. **Kubelet eviction** (removal of pods). The node drops below its eviction level and the kubelet removes pods. On AKS 1.29 and later, the default is `memory.available` under 100 Mi. It prefers pods that use the most memory above their requests (reserved amounts). Cause: neighbours whose limits are far above their requests overfill the node. The removed pod may be innocent.
3. **Node-level kernel OOM.** Memory runs out faster than the kubelet can remove pods. The kernel chooses a victim by OOM score. BestEffort pods (with no requests or limits) go first.

**Worked example:** the cost (spread illustrative).

| Quantity | Value |
|---|---|
| Average kills per service per day | 4,000 ÷ 300, about 13 |
| Requests in progress lost per kill (illustrative) | 50 |
| Failed requests per day | about 200,000 |
| Cold restarts per day, at 40 s each of poor service | about 44 pod-hours of warm-up |

The spread is usually uneven, and a few services cause most kills. Find them before you write a policy.

**2. Production architectural fix**

1. **Make it clear who caused every kill (weeks 1-4).**
   - Join three sources into one table, one row per event. The first is the container's last stop reason (`OOMKilled`) from kube-state-metrics or Container insights. The others are pod eviction events with their reason, and node kernel logs for system OOM.
   - Add the owner label, namespace, node, and memory in use against the limit just before the kill.
   - Require an owner label on every workload through an admission policy (a check when something is deployed).
2. **Set rules by type of workload.**

| Class | Memory request | Memory limit |
|---|---|---|
| Speed-critical, managed runtimes with a fixed heap | Measured p99 memory in use + 20% | Equal to request |
| General stateless | Measured p99 memory in use + 20% | At most 1.5 × request |
| Batch and best-effort | Measured peak | Equal to request, on its own node pool with a low priority class |

   Enforce the ratio with a namespace `LimitRange` (`maxLimitRequestRatio`), with defaults for pods that set nothing. Azure Policy for AKS has built-in rules for container CPU and memory limits. Use them, or your own Gatekeeper rules, for the rest.

3. **Give teams the numbers, not just the rule.** Publish advice for each service from VPA (Vertical Pod Autoscaler) in `Off` mode and from runtime metrics. Note that VPA on AKS does not support JVM workloads. So Java services use live sets from GC logs plus non-heap memory.
4. **Report first, then block.** Run for four weeks in audit mode (report only), with a weekly report for each team. Then block new deployments that break the rules. Then require existing workloads to meet them by a date.
5. **Make compliance visible.** Give each team a scorecard: kills per 1,000 pod-hours, evictions they caused (memory above request on nodes that removed others) and evictions they suffered. Link it to each service's error budget (the allowed amount of failure). Then kills use up the team's own budget.
6. **Ownership and success measure.** The platform team owns the policy and monitoring. The SRE (site reliability engineering) forum reviews the scorecard every month. Exceptions need a named owner and an end date. Target: kills fall from 4,000 to under 400 a day within three months, and compliant pods are almost never removed (illustrative targets).

```mermaid
flowchart TD
  E["Pod killed or evicted"] --> Q{"Which mechanism?"}
  Q -->|"container limit"| C["OOMKilled<br/>owner: the service"]
  Q -->|"kubelet eviction"| V["Evicted<br/>find who overcommitted the node"]
  Q -->|"kernel OOM on node"| N["System OOM<br/>node and neighbours"]
  C --> S["Team scorecard<br/>kills per 1,000 pod-hours"]
  V --> S
  N --> S
  S --> R["Monthly SRE review<br/>and error budget"]
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Limit equal to request | No overfilling, and predictable nodes | More memory reserved and fewer pods per node |
| Limited ratio for stateless | Some short extra use allowed | Some eviction risk remains on busy nodes |
| Block mode | The policy really holds | Blocked deployments, so you need a fast exception path |
| Scorecards | Teams see their own effect | Teams must trust the data, or they argue about the numbers |

**Where this stops working:** a service's memory may grow with input size (a large upload, a huge query result). Then no fixed limit fits every request. Limit the input, process it as a stream instead of loading it all, or move that work into a separate job with its own size.

**Edge cases and exceptions:**

- **Sidecars and init containers.** A sidecar is a helper container, such as a mesh proxy or log agent. If it hits its own limit, the pod's traffic fails too, but the kill shows the sidecar's name. Give sidecar kills to the platform team that owns the sidecar, not to the service.
- **Memory that is not the app's heap.** File cache from writes and `tmpfs` volumes (`emptyDir` with medium Memory) count against the container. A team that writes logs to a volume in memory will see kills that its heap metrics cannot explain.
- **Killing one process only.** Some workloads, such as a manager process with worker processes, prefer the old cgroup v1 style of killing one process. The kubelet setting `singleProcessOOMKill` brings it back for each node. Put those workloads on their own node pool instead of changing all nodes.

#### Follow-up question and quick answer

> **Follow-up:** A team says equal requests and limits waste memory, because their service usually uses a third of its peak. What do you offer?
>
> **Quick answer:** Use the general stateless class with its limited ratio, or add more pods as load grows, so each pod's peak is lower. Then use in-place pod resize (changing size without restart, GA, generally available, in Kubernetes 1.35) for planned peaks. Do not allow a limit far above the request on a shared node, because the neighbours pay for it.

> 🔗 **Go deeper:** [Q11. What are the QoS classes, and who gets evicted or OOM-killed first?](#k8s-interview-tier1/h-q11-what-are-the-qos-classes-and-who-gets-evicted-or-oom-killed-first) · [Q247. Burstable fraud pods evicted at payday peak](#perf-m05/h-q247-burstable-fraud-pods-evicted-at-payday-peak)

> **Mini-challenge:** *(Solution Architect)* A social network's Java service that builds notifications runs in 4 GiB containers with default JVM settings. Under load, GC takes 15% of CPU. The pod allocates about 400 MB a second at 2,000 requests a second. Native memory tracking measures 1.1 GiB of non-heap memory at peak. The team suggests `-XX:MaxRAMPercentage=95` and a move to generational ZGC (another memory cleaner) in the same release. Say what will happen, and size it correctly.

<details><summary>Answer</summary>

Today the heap is 25% of 4 GiB, which is 1 GiB. So clean-ups run one after another.

At 95%, the heap may grow to 3.8 GiB. Add 1.1 GiB of non-heap memory, and the process wants **4.9 GiB in a 4 GiB container**. The kernel kills it, and Java never raises an `OutOfMemoryError` ([Q228](#perf-m05/h-q228-jvm-heap-at-a-quarter-of-an-8-gib-container)). ZGC makes it worse, because a collector that runs beside the app needs extra heap room ([Q227](#perf-m05/h-q227-g1-pauses-break-a-market-making-quote-budget)).

Plan from the top down:

- 4 GiB − 1.1 GiB non-heap − about 0.4 GiB margin = **2.5 GiB heap**.
- That is about 62% of the limit and 2.5 times today's heap.

Then reduce allocation:

- 400 MB ÷ 2,000 is 200 KB per request.
- Reuse buffers and skip the middle set of objects ([Q232](#perf-m05/h-q232-timeline-service-spends-18-percent-cpu-in-gc)).
- Track bytes per request as a CI budget.

Change one thing in each release. Move to ZGC only if a measured pause limit requires it.

</details>

## Storage, I/O and log-write performance (Q235–Q243)

### Q235. Striped disks hit the VM uncached throughput cap

> **Scenario.** A broker's post-trade database runs SQL Server on an Azure VM. To fix slow end-of-day work, the team combined eight Premium SSD data disks, with twice the throughput the VM size allows for uncached disks. Throughput did not change, and log flush delay still rises above 20 ms when the market closes. How do you show which limit applies, disk or VM? Do you change the VM size, use different disk types or separate the log from the data?

> **The idea:** A virtual machine has its own disk speed limit. Adding disks doesn't help once you reach it.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the team bought more disks to make the end-of-day run faster. But the server that the disks connect to has its own speed limit, and that limit was already reached. So the new disks sit half idle. The nightly batch still runs too long, and every trade confirmation waits behind the batch before it is safely saved.

**The everyday analogy:** a water store has eight gates, and the engineers open all eight to fill the farm canal faster. But the canal is only half as wide as the eight gates together. So the water level in the canal does not change, and water waits at the gates.

The comparison fails in one way. On Azure the "canal" is not fixed. You can buy a wider one (a bigger VM size). Or you can send some water through a side channel (the host cache or the local temporary disk). A real dam cannot do that.

#### Architectural answer

**1. Root cause / core challenge**

The VM (virtual machine) is the limit, not the disks. Microsoft Learn describes the uncached path (not using the host cache) in order. Each I/O (read or write) passes the **disk's set limit, then the VM's set limit**.

The eight disks together offer twice the VM's uncached limit. So half of the disk capacity can never be used. Adding disks raised the wrong limit.

Log flush (writing the log to disk) delay rises for the same reason. The transaction log uses the same VM uncached budget as the data files. At market close, checkpoint writes and the end-of-day batch's large reads fill that budget.

The small, urgent log writes then wait behind them. Premium SSD is designed for delays of a few milliseconds. So 20 ms is queueing, not the disk.

**How to prove it (one market close is enough):**

1. The metrics **VM Uncached Bandwidth Consumed Percentage** and **VM Uncached IOPS Consumed Percentage** stay at 100% during the batch. IOPS means reads and writes per second. Microsoft Learn says 100% means the VM's uncached limit is holding you back.
2. **Data Disk Bandwidth Consumed Percentage**, split by LUN (disk slot), shows each disk near 50%. So the disks are not the limit.
3. Inside SQL Server, `sys.dm_io_virtual_file_stats` shows write waiting (stall) for each file. Log stalls rise with the VM metric, and `WRITELOG` waits climb.

**Worked example (illustrative VM numbers):**

- Eight P30 disks at 200 MB/s each = 1,600 MB/s bought.
- Suppose the VM's uncached limit is 800 MB/s. Then half the disk set cannot be used.
- Little's law at the limit: SQL Server keeps 256 I/Os in progress.
- The VM serves 12,800 uncached IOPS.
- So each I/O waits 256 / 12,800 = **20 ms**.

That is the log flush time you see.

```mermaid
flowchart LR
  SQL["SQL Server<br/>data, log, tempdb"] --> CAP["VM uncached limit<br/>binds at 100%"]
  SQL --> CACHE["Host cache and temp disk<br/>separate cached limit"]
  CAP --> D1["Eight Premium SSD disks<br/>each near 50% busy"]
  CACHE --> D1
```

**2. Production architectural fix**

1. **Tonight: take load off the uncached path.**
   - Move `tempdb` (SQL Server's temporary work database) to the local temporary disk. Microsoft Learn says its I/O counts against the **cached and temp** limit, not the uncached one.
   - Set host caching to **Read-only** on data file disks. Reads that hit the cache then count against the separate cached limit.
   - Keep **None** on the log disk. Microsoft Learn warns that caching on log disks risks ACID durability (saved data could be lost).
   - Stop SQL Server first, because changing cache settings removes and reattaches the disk.
2. **Separate log from data, but know what that gives you.** A separate log disk group stops log writes sharing a queue with data writes. It does not give them their own VM budget. So it helps only if the VM limit has spare capacity.
3. **Resize the VM by remote storage speed, not by vCPU.** Choose the size from the published uncached IOPS and MB/s. Microsoft Learn advises the Ebdsv5 and Ebsv5 series with Premium SSD v2 for SQL Server with heavy I/O. If licence cost is a worry, look at constrained-vCPU sizes (check the current docs for which sizes keep the storage limits).
4. **Give the log storage with delays under 1 ms.** For delays under a millisecond, Microsoft Learn says to use Premium SSD v2 or Ultra Disk for the log. On M-series VMs, it says to use Write Accelerator. Premium SSD v2 also lets you set IOPS and throughput without striping (joining several disks).
5. **Fix the batch.** Large scans at market close compete with commits. Run them on a readable secondary (a read-only copy), or split them by account range. Then they do not fill the path at the moment trades settle.
6. **Guardrail.** Alert at 80% on both VM uncached metrics. Add a design rule: the total disk speed you buy should match the VM's uncached limit, not be twice as much. Note Microsoft Learn's warning: the number of columns in the disk set is fixed when you create it. So adding disks later adds space, not speed.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Bigger VM | Raises the real limit at once | More cores to license. May need a change of VM family. |
| Read-only cache plus local `tempdb` | Free spare capacity on the uncached path | Helps only when data is in cache. `tempdb` is lost on restart, which is expected. |
| Premium SSD v2 or Ultra for the log | Flushes under 1 ms | Needs a VM in one zone. No host caching on these disks. |
| Write Accelerator | Lowest log delay | M-series only, with disk limits for each VM |
| Separate log disk group | Stops log writes waiting behind data | No use alone if the VM limit stays at 100% |

**Where this stops working:** the VM's uncached metrics may be well below 100% while log flushes are still slow. Then the VM is not the limit. Check the log disk's own IOPS limit, many small log parts (VLF fragmentation) or log growth events.

**Edge cases and exceptions:**

- **Big disks lose the cache.** Microsoft Learn says host caching is not supported on disks of 4 TiB and larger. Suppose someone changes data disks to P50 for more speed. Then the read-only cache silently disappears. Keep data disks at P40 or smaller when the cache matters.
- **NVMe controller VMs hide a metric.** Data Disk Latency (Preview) is not available on VMs with the NVMe disk controller. There, use the Consumed Percentage metrics and SQL Server's own file statistics.
- **VM bursting can hide the limit.** Many VM sizes go above their uncached limit for up to 30 minutes, using saved credits. A short test passes. A two-hour close uses up the credits and the limit returns. Watch **VM Uncached Used Burst BPS Credits Percentage**.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why you cannot just add four more disks instead of paying for a bigger VM.
>
> **Quick answer:** Because the disks are not the limit. The VM's uncached limit is already at 100%, and the disk set width is fixed when you create it. More disks add cost and space but no speed. The cheaper step is to move reads and `tempdb` off the uncached path first. Resize only if the metric still stays at 100%.

> 🔗 **Go deeper:** [Q156. Nightly price import hits the log-rate ceiling](#perf-m03/h-q156-nightly-price-import-hits-the-log-rate-ceiling) · [Q11. What are managed disks, and how do you choose between disk types?](#az-interview-tier1/h-q11-what-are-managed-disks-and-how-do-you-choose-between-disk-types)

### Q236. Disk burst credits run out mid-sale

> **Scenario.** A shop's own order-processing VMs use small Premium SSD disks that use saved credits to run faster for short periods (bursting). In tests, 20-minute sale simulations passed easily. But in the real three-hour sale, the credits ran out after about 30 minutes. Write delay rose from 2 ms to 40 ms, and order confirmations were 9 minutes late. What did the test miss? Do you change the performance tier, move to on-demand bursting, or buy IOPS separately from disk size?

> **The idea:** Burst credits give extra speed only for a limited time. A short test can't show what happens when they run out.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the disks on the order servers have a saved reserve of extra speed that lasts about half an hour. The practice test lasted 20 minutes, so it never used all of it. On sale day, the reserve ran out. Every order slowed to the disk's normal speed, and shoppers waited nine minutes for confirmations.

**The everyday analogy:** a diver trains in a pool with a full air tank for 20 minutes and finishes happy. For the real sea dive, she plans three hours on the same tank. The tank never seemed to be a problem in training, because training never lasted long enough to empty it.

The comparison fails in one way. A disk does not stop when credits run out. It falls back to its normal speed. So work continues, but a queue builds behind it.

#### Architectural answer

**1. Root cause / core challenge**

The test measured **burst capacity** (the extra short-term speed), **not baseline capacity** (normal speed). Microsoft Learn says:

- Credit-based bursting lets a disk run at its maximum rate **for up to 30 minutes**, from a store of credits that starts full.
- It is **best effort and not guaranteed**.

A 20-minute test never empties the store. The real sale emptied it at about the 30-minute mark, exactly as designed.

After that, the disk falls to its **provisioned** IOPS (bought reads and writes per second). On small Premium SSDs, the difference is very large. Microsoft Learn's table gives:

| Disk | Baseline IOPS | Burst IOPS |
|---|---|---|
| P10 | 500 | 3,500 |
| P20 | 2,300 | 3,500 |

**Why did delay go from 2 ms to 40 ms, with confirmations 9 minutes late?** When demand is above the baseline, the extra work queues. Little's law links them: delay = I/Os waiting ÷ IOPS served. The queue grows while work arrives faster than it is done. So the order backlog grows every minute.

**Worked example (illustrative P10 disk):**

- Demand during the sale: 2,000 write IOPS. Baseline: 500 IOPS.
- Credits cover the gap for up to 30 minutes.
- After that, 1,500 I/Os each second are not served.
- At 80 I/Os in progress, delay = 80 ÷ 2,000 = 40 ms while bursting only just keeps up. It grows without limit once bursting cannot keep up.

**How to prove it:** **Data Disk Used Burst IO Credits Percentage** (reported every five minutes) reaches 100% at the 30-minute mark. **Data Disk IOPS Consumed Percentage** then stays at 100% of the *target*. **Data Disk Target IOPS** shows the baseline the disk fell to.

**2. Production architectural fix**

First, one option in the question must be corrected. **On-demand bursting (paid extra speed) cannot be used on these disks.** Microsoft Learn is clear: on-demand bursting is only for Premium SSD disks **larger than 512 GiB**.

Premium SSDs of 512 GiB or smaller always use credit-based bursting. "Small" disks are in that group. So this option is not possible unless you also grow each disk past 512 GiB.

1. **Before the next sale (minutes, no downtime): raise the performance tier.**
   - Microsoft Learn says most tier changes need no downtime.
   - The tier can be set above the normal one for the size. A 128 GiB P10 can run at P30 or higher.
   - You pay for the tier while it is set.
   - The catch: a tier can be **lowered only once every 12 hours**, so plan the step down.
2. **Lasting fix: move order disks to Premium SSD v2.**
   - You set IOPS and throughput separately from size.
   - Every disk gets 3,000 IOPS and 125 MB/s free. You can add more at 500 IOPS per GiB, up to 80,000.
   - You can change performance four times in 24 hours. So raise it for the sale and lower it after.
   - Microsoft Learn now supports changing existing data disks to Premium SSD v2 in place. This needs a VM restart, and performance is lower until `completionPercent` reaches 100. Turn host caching and bursting off first.
3. **Check the VM too.** VM bursting also uses credits and also lasts about 30 minutes. Size the VM so its **uncached** limit covers the sale's normal demand.
4. **Fix the test, which is the real lesson.** Run sale tests for the **full sale length plus 30 minutes**. Start with a disk that has already burst that morning. Fail the test if the credit metric passes 50%.
5. **Guardrail.** Do not count on credit bursting in capacity plans for any peak longer than 20 minutes. Microsoft Learn's own SQL Server advice limits credit bursting to small development, test and department systems.

**3. Key trade-offs**

| Option | Fits | Cost and risk |
|---|---|---|
| Higher performance tier | Known peaks and a quick change | Billed at the higher tier. Lowering is locked for 12 hours. |
| On-demand bursting | Only disks larger than 512 GiB | An hourly fee to turn it on, plus a charge per burst transaction. Turn it on only with the disk detached or the VM stopped. |
| Premium SSD v2 | Long, changing load | VM in one zone in most regions. No host caching. Cannot be the operating system disk. |
| Bigger disk only to get IOPS | Nothing new | You pay for space you do not use |

**Where this stops working:** the order database's real problem may be the VM's uncached limit. Then faster disks change nothing. Also, if sale peaks are short and rare, a planned tier change is cheaper than Premium SSD v2 IOPS all year.

**Edge cases and exceptions:**

- **The credit store may not be full on the day.** Credits refill "in less than a day". But a morning index rebuild or backup can use them before the sale opens. Do heavy maintenance the day before, not that morning.
- **IOPS and throughput credits are separate.** A disk can run out of throughput credits while IOPS credits remain, or the other way round. Watch both **Used Burst IO** and **Used Burst BPS** credits.
- **Tier changes and Terraform.** Microsoft Learn warns that changing a tier with Terraform on a running VM shuts the VM down and restarts it. Use the command line (CLI) or API for the sale-day change.

#### Follow-up question and quick answer

> **Follow-up:** Why not just leave the disks on a high tier all year?
>
> **Quick answer:** You would pay the higher rate every hour for a peak that lasts a few days. Premium SSD v2 is the cleaner answer. Set a baseline for normal trade, raise it by script before the sale and lower it after, within the limit of four changes a day.

> 🔗 **Go deeper:** [Q667. Five-minute load test that measured burst capacity](#sa-m14/h-q667-five-minute-load-test-that-measured-burst-capacity) · [Q241. Disks sized by capacity to buy IOPS](#perf-m05/h-q241-disks-sized-by-capacity-to-buy-iops)

### Q237. One storage account serves every thumbnail

> **Scenario.** A social network serves 70,000 thumbnail and avatar reads a second at peak from one Blob Storage account behind its CDN. When breaking news lowers the cache-hit ratio, origin traffic jumps, the account returns "server busy" errors, and 6% of image requests fail. Other teams have copied the single-account design. How do you set a standard for spreading across storage accounts, choosing between an account per workload, spreading by hash and CDN origin shielding? What does each cost to run?

> **The idea:** Storage limits can apply to the whole account and to each file. Reduce origin requests first, then spread the load.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** every profile picture and thumbnail (small preview picture) comes from one storage account. A delivery network (CDN) in front normally answers most requests itself. When big news arrives, millions of people look at pictures that the network has not stored yet. So the requests go to the storage account, which starts to refuse them. One picture in sixteen fails, and other teams have built the same weak point.

**The everyday analogy:** a temple has one main kitchen and dozens of small stalls around the town that give out sweets (prasad). On a normal day, the stalls have enough. On a festival day, people ask for sweets that the stalls do not have. Everyone is sent to the main kitchen at once, and it closes its doors.

The comparison fails in one way. Here the kitchen is not too small in total. One counter inside it, the one with the newest sweets, gets the crowd.

#### Architectural answer

**1. Root cause / core challenge**

First, find the real limit, because it changes the answer. Microsoft Learn's current scale targets (updated December 2026) say:

- A standard account has **no architectural limit** on request rate.
- Throughput **grows with your data size and demand**.
- Request rate targets apply **for each blob (file) and each partitioned prefix**. A partition is a part of storage that one server handles, chosen by the start of the name.
- The targets are up to 5,500 reads a second on one blob, and 3,500 writes a second per partitioned prefix in the hot tier.

Microsoft Learn also says this: when traffic reaches what one **partition** can handle, the service returns 503 Server Busy or 500 Operation Timeout. It asks you to avoid sudden peaks.

So "one account" is not the fault by itself. The breaking-news failure has two parts:

1. **A sudden jump in traffic to the origin** (the storage behind the CDN).
   - At a 95% hit ratio (share answered by the CDN), the origin gets 70,000 × 5% = 3,500 reads a second.
   - If news drops the ratio to 80%, origin traffic is 14,000 a second. That is **four times higher within a minute**.
   - Partitions that grow with demand need time to rebalance.
2. **Traffic in one place.** The news pictures are new uploads with names that sort together (date or number prefixes). So writes and first reads reach the same partitioned prefix. One very popular avatar can alone come near the read target for one blob.

**How to prove it:**

- Split the storage metric `Transactions` by `ResponseType` to count `ServerBusyError` and `ServerTimeoutError`.
- In `StorageBlobLogs`, group refused requests by the start of the blob name. If most share one prefix, it is a partition hot spot.
- Compare with the CDN hit ratio report.

**2. Production architectural fix**

1. **First, reduce requests that miss the CDN (the biggest effect).**
   - Give every picture URL a version and cache it for a long time, so a hit stays a hit. Avatars change rarely, so treat a change as a new URL.
   - Microsoft Learn says each Front Door edge site keeps **its own** cache. So a new object misses once at each edge. There is no documented origin shield setting to choose for Front Door (check the current docs). An origin shield is a middle cache that protects the origin.
   - Build a **regional shield layer** yourself: a few small caching proxies in the origin region. Then edge misses for the same object become one storage read.
   - Pre-warm: when the news team publishes, request the main pictures through the shield before the phone alert is sent.
2. **Spread names so partitions can spread.** Start each blob name with a short hash (a scrambled code) of its ID, for example `a7/3f/userid.jpg`, not a date or number. Then upload writes and first reads spread across many partitions.
3. **Split by type of work, then by hash inside each type.**
   - **One account for each type of work** limits damage and shows cost: avatars, post thumbnails and news media each have their own account. A news peak cannot break avatars.
   - **Hashed spread** across N accounts for each type, chosen by the hash prefix, adds capacity side by side and limits how fast one account must grow. Keep N small (4 or 8, illustrative). Every account adds keys, network settings, policy and alerts.
4. **Make clients retry well.** On 503, wait longer each time with jitter (random delay), as Microsoft Learn advises. After one retry, show a placeholder picture, not an error.
5. **For the busiest data, look at Turbo tier.** Microsoft Learn lists it as a **preview** SSD tier with up to 50,000 reads a second per blob. Do not make it a required standard while it is in preview.

**The company standard (owned by the platform architecture board):**

- A shared storage template that creates accounts per type of work, with hashed names and monitoring on by default.
- A rule: any account behind a CDN must state its expected origin rate at a 50% hit ratio, and pass a load test at that rate.
- Success measure: fewer than 0.1% of pictures fail (illustrative) at the next breaking-news event, and origin requests per 1,000 page views fall every quarter.

**3. Key trade-offs**

| Choice | Helps | Running cost |
|---|---|---|
| Accounts for each type of work | Limits damage and shows cost by type | More accounts. The default is 250 per region per subscription, up to 1,000 by a self-service quota request. |
| Hashed names and accounts | Spreads partitions and growth | Routing code in upload and URL logic. Listing and lifecycle rules become harder. |
| Shield layer | Combines edge misses | A new layer to run, patch and size. One more step on misses. |
| Long cache time with versioned URLs | Fewer misses, and the cheapest | To remove a bad picture you need a new URL, not a refresh |

**Where this stops working:** one object alone may get more reads than the per-blob target. Then splitting accounts does not help. Only caching that object (or copying it under several names) helps.

**Edge cases and exceptions:**

- **Retries can make the peak worse.** Clients and the CDN that retry at once on 503 double the origin load at the worst moment. Allow one retry, with jitter, and show a placeholder.
- **Front Door validators** (values used to check if a cached copy is still current). Microsoft Learn says Front Door supports only `Last-Modified` for this check. Azure Storage may not return the same `Last-Modified` across copies for content above 8 MB. Thumbnails are small. But large news video built the same way can see mismatches.
- **Renaming old files breaks caches and links.** Moving existing blobs to hashed prefixes changes every URL. Use the new names for new uploads. Move old objects only when they are next changed.

#### Follow-up question and quick answer

> **Follow-up:** The finance partner asks if 30 storage accounts for each product will make costs explode.
>
> **Quick answer:** The number of accounts barely changes the storage bill, which is per GB and per transaction. The real cost is people's time: keys, private endpoints, policy and alerts for each account. That is why the standard is a template that creates them all the same way, and why the hash split stops at a small N.

> 🔗 **Go deeper:** [Q84. Live manifests with a 2-second TTL hammer the origin](#perf-m02/h-q84-live-manifests-with-a-2-second-ttl-hammer-the-origin) · [Deep dive 7 · CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door)

### Q238. Zone-redundant commit standard across tier-one ledgers

> **Scenario.** A banking group requires zone-redundant synchronous replication (wait for another zone before saving) for all 40 most important ledgers, so no data is lost. After rollout, commit time rose by 1.5 to 3 ms. Two busy ledgers that commit every posting alone lost 35% of peak throughput. The resilience office will not allow exceptions. How do you get throughput back with group commit, batching and transaction design, without weakening the rule? How do you predict the effect for the next 20 systems?

> **The idea:** Waiting for another zone makes each commit slower. Committing several records together wins back throughput.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank now requires every ledger to save each transaction in two data centres before it says "done". Then nothing is lost if one data centre burns down. This costs a couple of milliseconds for each save. Most systems did not notice. But two that save each posting on its own became a third slower at peak.

**The everyday analogy:** an office lift used to go straight to the vault floor. A new rule adds a stop at a security desk on the way for every trip. If each clerk rides alone, the extra stop sharply cuts the number of trips each hour. If the lift waits a moment and carries eight clerks, everyone still passes the desk, and the lift moves far more people.

The comparison fails in one way. Clerks can see the queue and choose to share. Database commits share only if the database or the code is built to let them.

#### Architectural answer

**1. Root cause / core challenge**

The standard did not make the ledgers slower. It showed that they **commit one at a time**. Synchronous zone-redundant replication copies to a second data centre zone before confirming.

A commit returns only after the log record is safely saved in that zone. The Azure Database for PostgreSQL high-availability (HA) page says exactly this: the primary confirms after the standby saves the WAL (write-ahead log), and "this extra round-trip adds latency".

A connection that commits each posting separately can do only one commit per round trip.

**Worked example (the two busy ledgers, illustrative starting delay):**

- Before: commit delay 4 ms. Each connection does at most 1,000 ÷ 4 = 250 commits a second.
- After: 4 + 2.2 ms (middle of 1.5 to 3) = 6.2 ms. So 1,000 ÷ 6.2 = **161 a second**.
- That is a 35% drop, which matches the incident.

Ledgers that commit in batches, or with many sessions at once, hardly notice. Their limit is log bandwidth, not round trips.

So the way to predict is simple: **throughput loss ≈ added delay ÷ new commit time**. This is true only for work whose speed is set by commits one after another in each session.

**How to prove it:** sample active sessions that wait on commit (`SyncRep` wait events in PostgreSQL, `HADR_SYNC_COMMIT` in SQL Server Always On). If most of the time for each posting is waiting for commit, not CPU or locks, the model is right.

**2. Production architectural fix**

None of these weakens the standard. Every confirmed posting is still saved in two zones.

1. **Group commit in the application** (save many postings with one commit).
   - Change the posting code so one writer collects postings for up to 1 to 2 ms (illustrative) or 50 postings, whichever comes first.
   - It writes them in one transaction.
   - It confirms each caller only after that commit returns.

   One round trip now covers 50 postings. Each caller waits a little longer, but throughput per connection rises about ten times.
2. **Let the database group commits.** Many commits at the same time already share log writes. PostgreSQL's `commit_delay` setting lets it wait briefly to collect more commits into one write. It is zero by default. It applies only when at least `commit_siblings` transactions are active (default five). Test it: it gives fewer writes for a little more delay.
3. **Transaction design.** Many ledgers save one business transaction as several separate commits (debit, credit, fee, audit record). Make the double entry one transaction. That cuts commits per business event from four to one, before any batching.
4. **Split the writers.** If order matters only within each account, run one group-commit writer for each account range. Throughput then grows with the number of writers, not with one stream of commits.
5. **Block the quiet shortcut.** PostgreSQL lets a session run `SET LOCAL synchronous_commit TO OFF`. A desperate team will find it. Add a check that searches code and server logs for this per-session change on top-level systems.

**Predicting the next 20 systems (owned by the architecture review board, run by the platform team):**

- **Sort** each system by its commit pattern, using a week of monitoring data. Look at commits per second, average commit delay, sessions waiting on commit, and commits per business transaction.
- **Score** the risk with the formula above. A system whose sessions spend more than about a third of their time waiting on commit is "red" (illustrative limit).
- **Measure, do not guess:** before the change, replay the system's peak load on a test copy, with zone-redundant HA on and off. Record the difference.
- **Fund the fix before the rule applies:** red systems get engineering time for batching in the same quarter as the change. Success means no system loses more than 10% of peak throughput (illustrative) at go-live.

**3. Key trade-offs**

| Action | Gain | Cost |
|---|---|---|
| Group commit in the app | Largest: one round trip per batch | A code change. Delay per posting rises by the batch waiting time. |
| Database `commit_delay` | No code change | Small gain. Can add delay when few sessions are active. |
| One commit per business transaction | Fewer commits and cleaner business rules | Posting logic must be rewritten |
| More writers by account range | Throughput grows | Order is kept only within a range, and more connections |

**Where this stops working:** a ledger's service agreement (SLA) may require each posting to be confirmed faster than the round trip to the other zone. Then batching cannot help. The only design left is a synchronous copy in the same zone plus delayed copies to other zones, which the standard does not allow.

**Edge cases and exceptions:**

- **Busy accounts still go one at a time.** If 30% of postings hit one fee account, they wait for its row lock, however commits are batched. Split busy accounts into sub-ledgers first.
- **The quorum (the copies needed to agree) can move.** Microsoft Learn says the PostgreSQL HA design keeps a WAL copy in another zone. This keeps the quorum when the standby is unavailable. Commit delay then depends on that copy's zone. Measure delay during standby maintenance, not only in normal times.
- **A failed batch must fail every caller.** If a batched transaction is rolled back, every posting in it failed. The writer must return an error to all callers, never "done" for some of them.

#### Follow-up question and quick answer

> **Follow-up:** The resilience office asks if group commit means a crash can lose the postings still waiting in the batch.
>
> **Quick answer:** Yes, but those postings were never confirmed. So the callers send them again with their idempotency keys (unique IDs that stop doubles). Zero data loss means no *confirmed* commit is lost, and that is still true.

> 🔗 **Go deeper:** [Q10. Raft commit latency across three regions](#perf-m01/h-q10-raft-commit-latency-across-three-regions) · [Q21. Shared fee and suspense accounts cap the ledger](#perf-m01/h-q21-shared-fee-and-suspense-accounts-cap-the-ledger) · [Q242. Per-transaction fsync caps the payment journal](#perf-m05/h-q242-per-transaction-fsync-caps-the-payment-journal)

### Q239. Self-managed search nodes saturate disk on segment merges

> **Scenario.** A marketplace runs its own Elasticsearch cluster on AKS, using Premium SSD volumes. A catalogue reload of 40 million price updates before a sale causes segment merges (combining index files) that push disk IOPS to the limit. Search p99 on the same nodes rises from 60 ms to 1.4 s. Do you move to local NVMe disks, buy IOPS separately, slow the merges or separate indexing from query nodes? How do you weigh data safety and rebuild time?

> **The idea:** Search engines rewrite files after updates, which uses much disk work. A large reload should not share disks with live searches.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** just before a sale, the shop rewrites the prices of 40 million products in its search engine. While it does this, the engine also tidies its files in the background, and the tidying uses all the disk speed. Shoppers who search at the same moment wait more than a second, just when they are deciding what to buy.

**The everyday analogy:** a grain store at harvest time has one loading door. Trucks are unloading, and workers stack the sacks again into bigger piles. Shopkeepers come through the same door to buy. When the stacking takes over the door, buyers stand waiting outside.

The comparison is weaker than the real case. The search engine stacks the *same* grain several times (it merges files that were already merged). So the work is several times bigger than the harvest itself.

#### Architectural answer

**1. Root cause / core challenge**

Elasticsearch is built on Lucene (a search library). In Lucene, an update means **delete and index again**.

- Each of the 40 million updates writes a new full copy of the product document into a new segment (a small index file).
- It marks the old copy as deleted.
- Merges (joining segments) then rewrite those segments, often several times, to free the deleted space.
- With one replica (copy), the cluster does the same work twice.

This extra writing (write amplification) shares the disk with search. Searches that do not find data in the file cache must read from random places on disk. They wait behind merge writes at the IOPS limit (reads and writes per second). The 1.4 s p99 is waiting in a queue, not slow queries.

**Worked example (illustrative document size and time window):**

- 40 million updates in 2 hours = about 5,600 documents a second.
- At 2 KB for each document, that is about 11 MB/s of new data.
- One replica doubles it to 22 MB/s.
- If merges rewrite each byte about five times, the disks see about 110 MB/s of writes, plus merge reads.
- That is enough to hold a Premium SSD at its IOPS limit, with nothing left for search.

**How to prove it:**

- The node stats API shows merge time and `throttle_time` for each index rising during the reload.
- The Azure metric **Data Disk IOPS Consumed Percentage** for those disks stays at 100%.
- Search delay on the same nodes follows it minute by minute.

**2. Production architectural fix**

1. **Change the data design first (biggest gain).** Prices change often. Titles, descriptions and attributes do not. Move prices into a small separate price index by SKU (product code). Or move them to a price service that adds the price after the search. A price change then rewrites a tiny document, not a 2 KB product. Most of the merge work disappears.
2. **Load in bulk and refresh less.** Elastic's own advice:
   - Use bulk requests (many documents at once).
   - Raise `refresh_interval` (how often new data becomes searchable), for example to `30s`, during heavy writes.
   - Or set it to `-1` for a full load into a new index.

   Fewer refreshes mean fewer tiny segments to merge.
3. **Build a new index, then swap (separate indexing from search).**
   - Load the full catalogue into a **new index** with `number_of_replicas: 0` and refresh off. Put it on a separate node pool for indexing, using shard allocation filtering (rules for where index parts go).
   - Force-merge it, add replicas and move it to the search nodes.
   - Then switch an **alias** (a name that points to an index).
   - Search never shares a disk with the bulk rewrite.

   Elastic warns that zero replicas risks data loss if a node fails. So the true data must be kept somewhere else. It is: in the catalogue database.
4. **Slow down merges only as a temporary fix.** `index.merge.scheduler.max_thread_count` is half the processors by default in recent versions. Lowering it slows merges. But segments then pile up, and search slows for that reason instead.
5. **Choose storage by rebuild time, not only by speed.**
   - **Premium SSD v2:** set IOPS and throughput separately from size. Raise them for the reload window, up to four changes a day. Data survives the loss of a node.
   - **Local NVMe (a disk inside the server) through Azure Container Storage v2:** delay under 1 ms and very high IOPS. But Microsoft Learn says data is lost if the VM is stopped or released, or the node is deleted.
6. **Guardrail.** Before a sale, load test the reload and the search peak together, with a p99 limit that must pass.

**Durability and rebuild time.** On local NVMe, your safety comes from replicas and a snapshot store (saved copies) in Blob Storage.

- If you lose one node, its shards (index parts) are copied from replicas over the network. For 1 TB per node at 250 MB/s (illustrative), that takes about 70 minutes. During this time you have one replica fewer than planned.
- If you lose a whole node pool during an upgrade, you restore from snapshots, which takes hours.

So use local NVMe for search replicas that you can rebuild, never as the only copy.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Separate price index | Removes most merge work | Joins at query time or filtering after. Two indexes to keep in step. |
| New index and alias swap | Search is separated from the bulk load | Double storage while building, and I/O to move shards |
| Premium SSD v2 | IOPS when needed, and data is safe | Node pools in one zone, and four changes a day |
| Local NVMe | Fastest disks | Temporary. Rebuild time when a node is lost. Cost of L-series VMs. |
| Slowing merges | Instant | Number of segments grows, and search slows later |

**Where this stops working:** prices may need to be searchable and sortable within seconds of a change, across 40 million SKUs. Then a separate price index makes every price-sorted query do a join. A search engine with built-in partial updates, or a managed service, may be better.

**Edge cases and exceptions:**

- **Alias swap and updates that arrive during the build.** Updates that arrive while the new index is building go only to the old one. Before the swap, apply them again from the change feed, using timestamps. If not, some prices silently go back to old values.
- **AKS node upgrades with local NVMe.** A node image upgrade rebuilds nodes and erases local disks. Set pod disruption budgets (a limit on how many pods can be down) so only one replica of each shard is rebuilt at a time.
- **Shared file cache.** Elastic advises giving at least half of memory to the operating system file cache. A JVM heap set too large on the same node leaves little cache. Then every search reads from disk, even after merges finish.

#### Follow-up question and quick answer

> **Follow-up:** Why not just buy twice the IOPS for the whole year?
>
> **Quick answer:** Because the merge load comes from the data design, not the disks. Twice the IOPS gives room only until the catalogue doubles. Moving the price field out removes most of the work. Premium SSD v2 lets you raise IOPS for the reload window only.

> 🔗 **Go deeper:** [Q255. Post indexing at 30,000 a second slows search](#perf-m05/h-q255-post-indexing-at-30-000-a-second-slows-search) · [B-tree vs LSM-tree](#sd-storage-engines/h-b-tree-vs-lsm-tree)

### Q240. Compaction storms in the chat history store

> **Scenario.** A messaging app stores 40 billion chat messages in a wide-column database that uses log-structured storage on managed disks. Each evening, write p99 rises from 4 ms to 90 ms and read p99 from 8 ms to 300 ms whenever large compactions (file clean-ups) run. This is because compaction and live traffic share the same disk throughput. Do you change the compaction method, size disks with room for compaction, separate hot and cold data or move to another storage tier? How do you prove which one matters?

> **The idea:** Some databases clean up by rewriting large files. That work competes with live reads and writes for the same disk.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the chat database saves new messages fast by adding them to files. Later it joins those files in the background (compaction). Every evening, when people chat the most, a very large join runs and uses up the disk speed. Sending and loading messages becomes much slower for everyone.

**The everyday analogy:** a city sends its street cleaning machines out at 6 pm, at the same time as the evening traffic. The cleaning is needed, but the machines block a lane on every main road. If you move them to 3 am, or clean only the dirty streets, the roads are clear.

The comparison fails in one way. Compaction cannot always wait until 3 am. If it falls too far behind, reads become slow all day, because each read must check more files.

#### Architectural answer

**1. Root cause / core challenge**

A log-structured store (like Cassandra) writes new data to small sorted files and joins them later. **Size-tiered compaction** is Cassandra's default. It waits until several files of a similar size exist, then joins them into one bigger file.

Small joins happen all day. But when a day of data has built up, the store joins a few **very large** files. This reads and rewrites hundreds of gigabytes. That happens in the evening.

Chat history is almost perfect time-series data (data in time order): written once, read mostly when recent, rarely changed. Cassandra's documents describe the strategies like this:

| Strategy | What the documents say |
|---|---|
| **TWCS** (time window) | Built for time-series data that mostly does not change |
| **LCS** (levelled) | Good for reads, but a poor fit for time-series data that does not change |
| **UCS** (unified, added in Cassandra 5.0) | Advised for new workloads |

**Worked example (illustrative disk and traffic figures):**

- A node's disk gives 250 MB/s. Evening user traffic needs 150 MB/s.
- Compaction runs at the default limit of `nodetool setcompactionthroughput`, 64 MiB/s.
- That is about 67 MB/s read **plus** about 67 MB/s written, so about 134 MB/s.
- 150 + 134 = 284 MB/s, but the disk gives only 250 MB/s.
- Demand is above supply, so requests queue. Waiting grows sharply near full load. That is the jump from 4 ms to 90 ms.

**How to prove which action matters (compare on real nodes, one evening each):**

1. Line up, minute by minute, `nodetool compactionstats` (active and waiting compactions), disk **Bandwidth Consumed Percentage** and client p99. If p99 rises only when large compactions run and the disk is at 100%, you have proved the competition.
2. On a third of the nodes, lower the compaction speed for one evening. Suppose p99 recovers, but waiting compactions grow and read p99 rises the next day. Then the disks have too little spare speed overall, not just bad timing.
3. Count the SSTables (data files) read for each query (`nodetool tablehistograms`). A high count points to the strategy, not the disk.

**2. Production architectural fix**

1. **Tonight: slow it down and move it.** Lower compaction speed during the evening peak and raise it at night with a planned job. This gains time. It does not remove work.
2. **Change the strategy to fit the data.** For chat history, move to **TWCS** with a one-day window (or UCS set up for time-series). Each day's messages are compacted together. Then that day is closed and never merged again. No more giant joins across days. Changing strategy causes compaction again, so do it one node or one table at a time, outside peak hours.
3. **Separate new and old data.** Put the last 30 days (illustrative) in a "recent" table on fast disks with TWCS. Put older history in an "archive" table on cheaper, larger, slower disks. Most reads go to the recent table.
4. **Size disks with spare room for compaction.**
   - Plan disk speed as user peak plus compaction rate plus 30% (illustrative).
   - With Premium SSD v2 you can buy speed without buying space.
   - Keep free space for the largest compaction. Size-tiered compaction can for a short time need as much free space as the files it joins.
5. **Consider local NVMe (disks inside the server) for the recent table.** With replication factor 3 (three copies) across zones, a lost node is rebuilt from the other nodes. Microsoft Learn's local NVMe example shows very high IOPS on L-series sizes. The price is rebuild time.
6. **Guardrail.** Alert on waiting compactions, and when disk speed used is above 80% for 10 minutes. Include compaction in the evening load test.

**3. Key trade-offs**

| Action | Fixes | Cost |
|---|---|---|
| Slow down and move compaction | Evening delay peak | Unfinished compaction builds up. Reads slow if it falls behind. |
| TWCS or UCS | Giant joins disappear | Compaction once more. Deletes and late writes break TWCS windows. |
| New and old data tables | Small, fast busy set | The app chooses the table by age, and a move job is needed |
| More disk speed | Room for both | Cost. Does not fix a wrong strategy. |
| Local NVMe | Fastest I/O | Temporary storage. Rebuild by copying when a node is lost. |

**Where this stops working:** TWCS expects data to arrive roughly in time order and rarely change. If users often edit or delete old messages, changes land in closed windows. They force the joins across windows that you tried to avoid. Then LCS or UCS fits better.

**Edge cases and exceptions:**

- **Late or repeated writes.** A phone that sends a week of offline messages writes into old time windows. With TWCS, these land in closed windows and cause rewrites. Use the server receive time for the clustering key (sort order), or send old data to the archive table.
- **Tombstones from deletes.** A tombstone is a marker that says a row is deleted. "Delete for everyone" creates them, and they must stay for `gc_grace_seconds` before removal. A mass delete (erasing an account) can slow reads across many windows. Run such jobs outside peak hours, in small limited batches.
- **Repairs compete too.** Anti-entropy repair (making copies match) sends data and causes more compaction. Do not plan repair in the same evening window you just cleared.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add 50% more nodes to the cluster?
>
> **Quick answer:** More nodes spread the data, so each node compacts less, and that helps. But size-tiered compaction will still create large joins as each node's data grows. You would pay for 50% more computing to solve a disk timing problem. Fix the strategy first, then size for what is left.

> 🔗 **Go deeper:** [Q42. Moving 1,400 Cassandra nodes to Azure](#perf-m01/h-q42-moving-1-400-cassandra-nodes-to-azure) · [8. LSM-trees: the notebook and the filing cabinet](#sd-storage-engines/h-8-lsm-trees-the-notebook-and-the-filing-cabinet)

### Q241. Disks sized by capacity to buy IOPS

> **Scenario.** A retail group runs 3,000 managed disks, mostly 1 TiB or larger only to get enough IOPS, while 70% of that space is unused. Storage is now 22% of its infrastructure bill. Premium SSD v2 lets teams set size, IOPS and throughput separately, but moving needs snapshots, downtime windows and new monitoring. How do you build the business case, choose which workloads move first, and stop teams buying too much again?

> **The idea:** On some disk types, speed comes only with size. Choose speed separately where the platform allows it.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** to get faster disks, teams have been buying bigger ones, because on the older disk type, speed comes with size. Most of that space is empty. Storage has grown to a fifth of the cloud bill. A newer disk type sells speed and space separately, but moving to it takes work.

**The everyday analogy:** a family wants two parking spaces. In their building, only flats with four bedrooms come with two. So they rent four bedrooms and use one. A newer building rents parking separately from rooms.

The comparison fails in one way. Moving disks is easier than moving house. Azure can now change many disks in place with one restart.

#### Architectural answer

**1. Root cause / core challenge**

On Premium SSD, IOPS (reads and writes per second) and throughput (data per second) are tied to the size.

- A P30 (1 TiB) gets 5,000 IOPS and 200 MB/s.
- A P40 (2 TiB) gets 7,500 IOPS.
- A team that needs 5,000 IOPS for 300 GiB of data buys 1 TiB.

Premium SSD v2 separates the three. Every disk gets **3,000 IOPS and 125 MB/s free**. IOPS can rise by 500 per GiB up to 80,000. You pay separately for space, extra IOPS and extra throughput.

**One point in the question needs correcting.** Moving disks no longer needs snapshots (saved copies). Microsoft Learn now supports **changing existing data disks to Premium SSD v2 in place**, like other type changes:

1. Release (deallocate) the VM.
2. Change the disk SKU (type).
3. Restart.

The data is copied in the background, and performance is lower until `completionPercent` reaches 100. Snapshots are needed only in some cases, such as moving from Ultra Disk. There are real limits, listed below. But the downtime is one restart for each VM, not a migration project for each disk.

**Worked example (one typical disk, so use the pricing calculator for money):**

| | Premium SSD P30 | Premium SSD v2 |
|---|---|---|
| Space billed | 1,024 GiB | 310 GiB (300 used plus spare) |
| IOPS | 5,000 (included) | 3,000 free plus 2,000 bought |
| Throughput | 200 MB/s (included) | 125 MB/s free plus 75 bought |

There are 3,000 disks with 70% of space unused. In this example, the saving is mostly the **714 GiB of empty space on each disk**. Price each disk type in the calculator. Do not promise a percentage until the full list is priced.

**2. Production architectural fix**

**The business case** is owned by the FinOps (cloud cost) lead and the platform architect. The cloud steering committee approves it.

1. **List disks from facts, not surveys.** For every disk, collect 30 days of **Data Disk IOPS Consumed Percentage**, **Data Disk Bandwidth Consumed Percentage** and used space. The right-sized v2 disk is used space plus 20% (illustrative), IOPS at p99 plus 30%, and throughput the same way.
2. **Calculate three numbers for each disk:** today's cost, the v2 cost from the calculator, and the one-time move effort (a restart and checks). Add them up by team, so each team sees its own saving.
3. **Add a benefit that people forget:** v2 lets teams raise IOPS for a peak and lower it after, up to four changes a day. They no longer buy the peak for the whole year.

**Which workloads move first (order of waves):**

1. **Wave 1: biggest gap, least risk.** Data disks on zonal VMs (VMs in one zone), above 1 TiB and under 30% used. They have no host caching and no Azure Site Recovery (disaster recovery copying). Microsoft Learn lists what blocks the change:
   - No operating system disks.
   - Change only to v2 disks with 512-byte sectors.
   - Host caching and bursting must be off.
   - Double encryption must be changed.
   - Site Recovery must be turned off.
   - Azure Backup must use the Enhanced policy.

   Microsoft Learn advises groups of 50 to 100 disks per subscription per region.
2. **Wave 2: databases that depend on read-only host cache.** Premium SSD v2 does not support host caching. Test each one. The lower delay of v2 often replaces the cache, but prove it under load.
3. **Wait:** disks protected by Site Recovery until disaster recovery (DR) is redesigned, VMs without a zone in regions where v2 needs a zone, and shared disks.

**Stop it happening again:**

- **Infrastructure code (IaC) templates** use Premium SSD v2 for data disks by default, with clear IOPS and throughput settings.
- **Azure Policy** reports new Premium SSD data disks of 1 TiB and above that have no tag with a reason. Report only for one quarter, then block.
- **Showback:** each team sees its "bought but unused" space and IOPS in its monthly report.
- **Measure success:** storage share of the bill (22% today, with a target set by the committee). Also bought space against used space across all disks, and p95 IOPS used percentage per disk type.

**3. Key trade-offs**

| Gain | Cost or risk |
|---|---|
| Pay only for space used | A restart per VM, and slower I/O during the background copy |
| Buy peak IOPS only at peak | Four performance changes a day, and changes need automation |
| Designed for delays under 1 ms | No host caching, and a VM in one zone in most regions |
| One disk instead of a striped set | You cannot change back directly, so going back needs snapshots |

**Where this stops working:** some disks really use their space (backups, data lakes on disks). v2 saves little there. Some workloads depend on host caching for reads. Losing the cache can cost more in IOPS than you save on space.

**Edge cases and exceptions:**

- **Disaster recovery gaps.** Turning off Site Recovery for the change leaves the VM unprotected until DR is set up again on the new disk. Never change a top-level system that has DR protection without another recovery plan.
- **Backup cost rises once.** Microsoft Learn says Azure Backup takes a full, billed snapshot of a disk newly changed to v2. Budget one full snapshot for each disk in the month of its wave.
- **Bursting waiting time.** If on-demand bursting was turned on in the last 12 hours, you cannot turn it off until the 13th hour. So the change must wait. Check burst settings a day before each wave.

#### Follow-up question and quick answer

> **Follow-up:** A team says their 2 TiB disk uses only 400 GiB, but they need 7,500 IOPS. Does v2 still save money?
>
> **Quick answer:** Very probably. On v2, 7,500 IOPS is possible from 15 GiB upwards. So they would pay for about 480 GiB plus 4,500 extra IOPS, instead of 2 TiB. Price both in the calculator with their real throughput need before you commit.

> 🔗 **Go deeper:** [Q236. Disk burst credits run out mid-sale](#perf-m05/h-q236-disk-burst-credits-run-out-mid-sale) · [Q243. Storage classes standard for sixty product teams](#perf-m05/h-q243-storage-classes-standard-for-sixty-product-teams)

### Q242. Per-transaction fsync caps the payment journal

> **Scenario.** A payments switch writes every transaction to a journal that is only added to, and waits for an fsync (force to disk) before confirming. Each flush takes about 0.3 ms, so one writer reaches at most about 3,000 transactions a second, while the forecast peak is 9,000. Do you commit in groups, split the journal, change storage or confirm before flushing? How does each choice change delay, data safety and recovery?

> **The idea:** Forcing data to disk takes time, and one writer can only do one at a time. Saving many records in one flush raises throughput.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** before the switch tells a bank "payment accepted", it writes the payment to disk. Then it waits for the disk to confirm that it is safe. One confirmation takes a third of a millisecond, and they happen one at a time. So the limit is about 3,000 payments a second. The expected peak is three times that.

**The everyday analogy:** a river boat that takes one passenger on each trip can move only as many people as it makes trips. Suppose the boat leaves whenever people are waiting and takes everyone. The trip takes the same time, but many more people cross.

The comparison fails in one way. A passenger can see the boat filling up. A payment caller only sees a slightly longer wait, and must never be told "crossed" before the boat arrives.

#### Architectural answer

**1. Root cause / core challenge**

An fsync is a command that forces data safely onto disk (a flush). One writer does **one fsync for each transaction**, one after another:

- throughput = 1 ÷ flush time
- = 1 ÷ 0.3 ms
- ≈ **3,333 a second**.

The disk is not busy. It is waiting for one tiny write at a time. The limit comes from the method, not from the storage speed.

**The maths of the fix:**

- At 9,000 arrivals a second, about 9,000 × 0.3 ms = **2.7 transactions arrive during each flush**.
- So if every flush takes what arrived during the previous one, a batch of about three is enough.
- Average delay becomes about half a flush of waiting plus one flush, about 0.45 ms, instead of 0.3 ms.
- That is 0.15 ms more delay for three times the throughput.

**How to prove it:** measure flushes per second against transactions per second. Suppose they are equal, flush delay is steady at 0.3 ms and throughput is stuck. Then the method is the limit. A test that writes 10 records per fsync on the same disk shows the limit move.

```mermaid
sequenceDiagram
  participant C as Callers
  participant W as Journal writer
  participant D as Disk
  C->>W: txn 1, 2, 3 arrive
  W->>D: append batch and fsync
  C->>W: txn 4, 5, 6 queue meanwhile
  D-->>W: flush done after 0.3 ms
  W-->>C: ack 1, 2, 3
  W->>D: append 4, 5, 6 and fsync
```

**2. Production architectural fix**

1. **Group commit (do this first).** The writer adds every waiting transaction, does one fsync, then confirms all of them. No timer is needed. The batch is "whatever arrived during the last flush". So delay stays near one flush at low load, and batches grow only with load. Durability (data safety) does not change: nothing is confirmed before it is on disk.
2. **Split the journal (sharding) when one writer is near its limit.** Divide by account or shop (merchant) hash across three writers. Each writer has its own journal file and disk. Throughput grows with the number of writers. The costs:
   - Order is guaranteed only within one shard (part).
   - An action across shards (a transfer between two shards) needs a linking record.
3. **Change the storage only with evidence.** A shorter flush delay raises the limit in proportion. Premium SSD v2 and Ultra Disk are designed for delays under 1 ms. Local NVMe (a disk inside the server) is faster still, but on Azure VMs it is **temporary**. Microsoft Learn says its data is lost if the VM is released (deallocated). It is acceptable only if safety comes from copies, as below.
4. **Never confirm before the data is safe. Move where safety comes from.** "Confirm before flush" loses confirmed payments in a crash. That is not acceptable for a payment switch. The safe version is this:
   - Copy each batch to two other nodes in different zones.
   - Confirm when a **quorum** (a majority) holds it.
   - Flush later.

   Safety then depends on zones not failing together. The risk owner decides this, not the engineer.
5. **Guardrail.** Alert when transactions per flush falls to 1 at peak (batching is broken), and on flush p99.

**Effect on recovery:**

- **Group commit:** recovery does not change. Replay the journal to the last complete batch. A half-written last batch was never confirmed, so callers try again with idempotency keys (unique IDs that stop doubles).
- **Sharding:** shards recover at the same time, which is faster. But actions across shards need their linking records checked.
- **Quorum copies:** a node is rebuilt from the others. You need a rule for which copy wins after the nodes lose contact with each other.

**3. Key trade-offs**

| Option | Throughput | Delay | Safety and recovery |
|---|---|---|---|
| Group commit | About 3x or more on one writer | Plus about half a flush | Unchanged |
| Split the journal | Grows with writers | Unchanged | Order only within a shard, with recovery side by side |
| Faster storage | In proportion to flush time | Lower | Unchanged on managed disks. Temporary on local NVMe. |
| Confirm before flush | Highest | Lowest | Loses confirmed payments in a crash, so reject it |
| Quorum in memory | High | One network round trip | Depends on zones failing separately |

**Where this stops working:** group commit hides the flush delay only while the disk's data speed is not the limit. With large batches, the number of bytes per flush matters. Then splitting across disks is the next step.

**Edge cases and exceptions:**

- **An fsync that is not true.** A disk or controller cache may confirm before data is safe. That breaks every option above. On Azure, keep host caching at **None** on the journal disk, as Microsoft Learn advises for database logs.
- **One slow flush holds a whole batch.** A 20 ms flush delay affects every transaction in that batch and the next one. Track flush p99.9, not only the average.
- **Retries and idempotency.** After a crash, a caller that got no confirmation tries again. The first try may already be in the journal. The switch must remove doubles by transaction ID during replay.

#### Follow-up question and quick answer

> **Follow-up:** The card scheme rules say a payment approval reply must leave within 2 ms. Does group commit put that at risk?
>
> **Quick answer:** No. At peak it adds about half a flush, roughly 0.15 ms. The risk is the disk's flush p99.9, which group commit does not change. Measure that, and put the journal on storage designed for delays under 1 ms.

> 🔗 **Go deeper:** [Q238. Zone-redundant commit standard across tier-one ledgers](#perf-m05/h-q238-zone-redundant-commit-standard-across-tier-one-ledgers) · [6. Under the hood: the write-ahead log](#sd-storage-engines/h-6-under-the-hood-the-write-ahead-log)

### Q243. Storage classes standard for sixty product teams

> **Scenario.** A platform group supports 60 product teams in banking, retail and media. A review of 140 storage-related speed incidents finds that 70% came from VM limits, used-up burst credits or disks sized for space instead of throughput. Teams choose disks from more than 30 options. How would you define a few storage classes with promised delay and throughput, match workloads to them, and measure whether the standard reduces incidents?

> **The idea:** Disk problems often come from choosing by size or name. A few tested classes make the right choice easier.

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** sixty teams each choose their own disks from a list of more than thirty options. Most choose wrongly in the same three ways. That caused about a hundred slowdowns. The platform team wants a short list where each choice comes with a promised speed.

**The everyday analogy:** an airline does not let each passenger design a seat. It sells a few classes of seat, each with a promised space and service. It also checks that the plane's aisle can serve every row.

The comparison shows an important limit. A disk class keeps its promise only if the VM it is connected to can carry the traffic. So each class must come with a matching VM rule.

#### Architectural answer

**1. Root cause / core challenge**

70% of 140 is **98 incidents**. All three causes are the same mistake: choosing storage by size and product name, not by the path the data takes (the I/O path).

- **VM limits:** Microsoft Learn says data that does not use the host cache passes the disk limits and then the VM's uncached limit. Teams connect fast disks to VMs that cannot carry them.
- **Burst credits:** credit-based bursting (extra short-term speed) lasts up to 30 minutes and is best effort (not guaranteed). Teams load test for less time than that.
- **Disks sized by space:** on Premium SSD, speed comes with size. So teams buy too much space or too little speed.

A list of 30 options contains none of this knowledge. A **class** does, because it combines the disk, its settings and the VM rule.

**Worked example:**

- 98 incidents a year across 60 teams is 1.6 per team per year.
- Suppose the standard removes three quarters of these causes (target, illustrative).
- That is about 74 fewer incidents a year.

The cost of the standard is measured against this.

**2. Production architectural fix**

**Define five classes (owned by the platform architecture board).** Each has a promise, a default setup and a VM rule.

| Class | Promise (design target) | Default build |
|---|---|---|
| `log-critical` | Writes under 1 ms, all the time | Premium SSD v2 or Ultra Disk. Caching None. Write Accelerator on M-series. |
| `oltp` | A few ms, with steady IOPS set for each workload | Premium SSD v2 with clear IOPS and MB/s |
| `general` | Under 10 ms, with no need for bursting | Premium SSD, with the tier set for steady load |
| `scratch-fast` | Very high IOPS, no data safety | Local NVMe (temporary) |
| `bulk` | Data volume matters more than delay | Standard SSD, not for production databases |

OLTP means live transaction work. IOPS means reads and writes per second.

The promises use the vendor's design targets. Microsoft Learn says Premium SSD v2 is designed for delays under 1 ms, and Premium SSD for delays of a few milliseconds.

**Every class has a VM rule:** the total IOPS and throughput bought on the disks may be at most 10% (illustrative) above the VM's uncached limit. That rule alone deals with the first cause.

**Choose a class with four questions, not a product list:**

1. Is it a log or journal that a commit waits for? → `log-critical`.
2. Does it need steady IOPS above the free 3,000, or peaks longer than 20 minutes? → `oltp`.
3. Can the data be rebuilt from somewhere else? → `scratch-fast` is allowed.
4. If none of these → `general`.

**Make the classes the easy choice:**

- **Infrastructure code (IaC) templates and AKS StorageClasses** for each class. On AKS, Premium SSD v2 is a StorageClass with `skuName: PremiumV2_LRS` plus `DiskIOPSReadWrite` and `DiskMBpsReadWrite`. Microsoft Learn says later IOPS changes use the CSI (storage driver) `VolumeAttributesClass` method or `az disk update`, not node pool settings.
- **Azure Policy:** report disks without a `storage-class` tag, then block untagged disks after one quarter.
- **Alerts built into the template:** VM and disk Consumed Percentage at 80%, and burst credit use at 50%.
- **Exceptions** go to the architecture board and have an end date.

**Measure whether it works (reported every quarter to the CTO's operations review):**

- Incidents per quarter from the three named causes, against the baseline of 98 a year.
- Share of disks tagged with a class (use of the standard).
- Share of tagged disks that break their VM rule (compliance).
- Storage cost for each bought IOPS by class. So the standard also helps to control cost (FinOps).

**Release in stages:** new workloads from the first month, top-level systems at their next change window, and the rest through the disk change waves of the cost programme.

**3. Key trade-offs**

| Gain | Cost |
|---|---|
| Fewer choices that repeat | Unusual workloads fit badly, so an exception process is needed |
| The VM rule prevents the main cause | Some teams must move to larger VMs |
| Promises that teams can design around | The platform team owns templates, policy and alerts for ever |
| Cost per IOPS is visible | Showing costs to teams can cause arguments |

**Where this stops working:** one team's needs may fit no class. Examples are 400,000 IOPS on one volume, or shared block storage across many VMs. Forcing a class then causes the incident. That team needs a designed exception, such as Ultra Disk or Elastic SAN.

**Edge cases and exceptions:**

- **Missing in some regions.** Premium SSD v2 and Ultra Disk are not in every region. In most regions with zones, v2 needs a VM in one zone. Each class needs a written backup choice for each region. If not, teams in those regions invent their own.
- **Kubernetes hides the VM rule.** A pod's storage request (PVC) knows nothing about the node's uncached limit. Place `oltp` and `log-critical` volumes on node pools whose VM size meets the rule, using node affinity (node choice rules) in the class template.
- **Classes drift after the first day.** IOPS raised for a sale and never lowered quietly breaks the cost plan. Report bought IOPS against used IOPS for each class every month.

#### Follow-up question and quick answer

> **Follow-up:** A media team says its temporary rendering space needs 500,000 IOPS, and none of your classes reach that on a managed disk.
>
> **Quick answer:** That is what `scratch-fast` is for: local NVMe on storage-focused VM sizes, striped (joined) automatically by Azure Container Storage. It is temporary, which suits data you can rebuild. If they need it to be safe, it is an exception for the board, not a sixth class.

> 🔗 **Go deeper:** [Q235. Striped disks hit the VM uncached throughput cap](#perf-m05/h-q235-striped-disks-hit-the-vm-uncached-throughput-cap) · [Q198. Noisy neighbours on a shared platform](#perf-m04/h-q198-noisy-neighbours-on-a-shared-platform)

> **Mini-challenge:** *(Enterprise Architect)* A retail group's platform team proposes a "Fast" storage class for order databases. It is a P10 data disk (500 IOPS baseline, bursting to 3,500) on any VM size, or four striped P30s (5,000 IOPS each) for big teams. It was checked with 20-minute load tests. The Black Friday order peak runs for four hours at 2,500 write IOPS for each database. One big team's VM has an uncached limit of 12,800 IOPS (illustrative). What fails, and how should the class be defined?

<details><summary>Answer</summary>

**The P10 passes the test and fails on the day.**

- Credit bursting lasts up to 30 minutes and is not guaranteed, so a 20-minute test never uses up the credits.
- After about half an hour, the disk falls to 500 IOPS while 2,500 are needed.
- The queue then grows by 2,000 I/Os every second for three and a half hours ([Q236](#perf-m05/h-q236-disk-burst-credits-run-out-mid-sale)).

**The striped set buys IOPS that the VM cannot carry.**

- 4 × 5,000 = 20,000 bought, against a 12,800 uncached limit.
- So 7,200 IOPS (36%) can never be used ([Q235](#perf-m05/h-q235-striped-disks-hit-the-vm-uncached-throughput-cap)).

Define the class as disk plus VM rule plus test, not as a product name ([Q243](#perf-m05/h-q243-storage-classes-standard-for-sixty-product-teams)):

- Premium SSD v2 gives 3,000 IOPS with no credits. That covers 2,500 at the normal level.
- Size the space to the data ([Q241](#perf-m05/h-q241-disks-sized-by-capacity-to-buy-iops)).
- The VM's uncached limit must cover the total of the disks.
- Tests run for the full peak plus 30 minutes.
- Judge the class by the number of incidents.

</details>

## Kubernetes and container platform performance (Q244–Q252)

### Q244. Exclusive cores for an FX pricing engine on AKS

> **Scenario.** A bank moved its foreign-exchange pricing engine onto AKS. p99.9 time from price update to quote rose from 180 µs (microseconds) on its own servers to 2 ms. Profiles show its threads moving between cores and NUMA nodes (memory groups) and sharing cores with logging and mesh sidecars. Do you give it whole CPUs with Guaranteed QoS and the kubelet's static CPU manager policy, use dedicated node pools or remove this workload from Kubernetes? What does each cost in packing density and operations?

> **The idea:** Very strict delay targets suffer when threads move between processors or share them. Give the work its own processors.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the engine turns market price changes (ticks) into prices offered to clients (quotes) for foreign exchange (FX). It used to answer in under a fifth of a millisecond. After moving to the shared container platform, its slowest answers take two milliseconds. In FX, a slow quote is an old quote. Clients trade on it and the bank loses money on the difference.

**The everyday analogy:** a violin player used to practise in her own room. Now she shares a practice hall. Every few minutes she is moved to a different chair, sometimes in another part of the building, and a drummer practises at the next stand. Her playing has not changed, but the interruptions have.

The comparison fails in one way. In a building, a private room is easy. In Kubernetes, the "room" also needs the right walls (NUMA alignment) and a clear corridor (the network path). If not, she still waits.

#### Architectural answer

**1. Root cause / core challenge**

Three things add up at p99.9 (the slowest 1 in 1,000). All three are platform default settings, not code changes.

1. **Threads move.** A thread is one worker in a program. A core is one processor unit. Without a CPU manager policy, the Linux kernel runs the engine's threads on any core in the shared pool.
   - A thread moved to another core loses its warm cache (data kept close to the core).
   - A thread moved to another **NUMA node** (another group of cores with its own memory) reads memory from far away.
2. **Cores are shared.** Logging and service mesh sidecars (helper containers) run on the same cores. When they wake up, the pricing thread waits for its turn.
3. **CPU limit pauses (CFS quota throttling).** If the pod has a CPU limit, the kernel enforces it for each time period. The AKS default period, `cpuCfsQuotaPeriod`, is 100 ms. A container that uses up its share early waits for the period to end. One such pause is far longer than a 180 µs budget (µs means microsecond).

There is a fourth cost inside "mesh sidecars". The tick and quote may now pass through a proxy, which adds an extra step on the path that must be fast.

**Worked example (illustrative tick rate):**

- At 50,000 ticks a second, p99.9 means 50 ticks a second are slower than 2 ms.
- Only a few scheduler events each second (a move, a sidecar waking, a pause) are needed to create that slow tail.

**How to prove it:**

- Run `perf stat -e cpu-migrations,context-switches` on the engine for a minute, and compare with bare metal (a physical server without the platform).
- Check `container_cpu_cfs_throttled_periods_total` for the pod.
- Use `numastat` to see memory reads from the far NUMA node.
- Then repeat on a test node pool with fixed cores, and compare p99.9.

**2. Production architectural fix**

1. **A separate node pool (group of servers), tainted so only pricing runs on it.** A taint blocks other pods from a node. AKS custom node settings apply to a node pool when it is created. So create a new pool with:

```json
{
  "cpuManagerPolicy": "static",
  "topologyManagerPolicy": "single-numa-node",
  "cpuCfsQuota": true
}
```

   This shows the idea only (check the current docs). AKS supports the values `static` and `single-numa-node`. Changing the CPU manager policy on existing nodes needs the node to be drained (pods moved off) and a state file reset. So new pools are cleaner.

2. **Guaranteed QoS with whole CPUs.** QoS means quality of service class. The static policy gives **private (exclusive)** cores only to containers in Guaranteed pods that request whole numbers of CPUs. Set requests equal to limits, for example 8 CPUs for the engine. With `single-numa-node`, the topology manager puts those CPUs and memory on one NUMA node, or refuses the pod.
3. **Move sidecars off the fast cores and the fast path.**
   - Sidecars that ask for part of a CPU stay in the shared pool, which is what you want.
   - Take the mesh proxy out of the tick and quote path. Encrypt that step with TLS inside the app, over long-lived connections.
   - Make logging asynchronous (the engine does not wait). Write to a circular buffer in memory, and let a thread on a shared core save it.
4. **Watch hyperthreads** (two threads that share one physical core). Kubernetes has a `full-pcpus-only` option that keeps both together. But the AKS custom node settings list does not offer CPU manager policy options (check the current docs). Without it, the other hyperthread may serve another pod. So put only pricing pods in the pool. Then the shared halves belong to the same workload.
5. **Leave Kubernetes if you need bare-metal speed.** If the business needs 180 µs at p99.9, use dedicated virtual machines (or dedicated hosts). There you control kernel tuning, which cores handle hardware interrupts, and isolated cores. Use the same deployment pipeline to manage them.

**Cost in density (how much work fits on each server) and operations:**

- **Dedicated pool:** sized for the engine's peak and idle the rest of the time. Some CPUs on each node are also kept for the system and the kubelet (the Kubernetes agent).
- **Static policy:** private cores cannot be shared, even when idle. So node use may be around 40 to 50% (illustrative).
- **Operations:** a special pool with its own kubelet settings, upgrade timing and runbook (operating guide). Node image upgrades apply the custom settings again, which helps.

**3. Key trade-offs**

| Option | Likely p99.9 | Density and operations |
|---|---|---|
| Static CPU manager plus Guaranteed on a dedicated pool | Close to bare metal for computing. The network step remains. | Low density, and one special pool |
| Dedicated pool without fixed cores | Better, but threads still move | Cheap, but does not fix the slow tail |
| Dedicated VMs outside Kubernetes | Best control | A separate platform to patch and deploy |
| Shared pool with limits | Worst, because of pauses | Highest density |

**Where this stops working:** the remaining gap may come from the network path (virtual network card, overlay network, load balancer), not CPU scheduling. Then fixed cores will not close it. Move the engine to virtual machines with direct connections to the market data source.

**Edge cases and exceptions:**

- **One part-CPU container breaks Guaranteed.** Every container in the pod, including init containers and sidecars, must have equal requests and limits. One sidecar with only a request makes the pod Burstable. Then the engine silently loses its private cores. Block deployments unless `kubectl get pod -o jsonpath` shows `qosClass: Guaranteed`.
- **Odd CPU counts and NUMA.** A request for 7 CPUs on a NUMA node with 6 free is refused under `single-numa-node`. Size requests to fit the node's NUMA layout. Alert on `TopologyAffinityError` pod events.
- **The runtime also pauses.** A .NET or Java engine still pauses for garbage collection (memory clean-up) on its own cores. Fixed cores remove neighbours, not your own runtime's pauses. Check GC separately.

#### Follow-up question and quick answer

> **Follow-up:** The platform team says special node pools break their "one cluster design" standard. How do you argue for it?
>
> **Quick answer:** Make the special design a standard too: a "speed-critical" pool type with fixed kubelet settings, entry rules and a cost owner. One written exception type is cheaper to run than a second platform. It also appears in the cost report, so only workloads that need it pay for it.

> 🔗 **Go deeper:** [Q193. CPU limit throttling at 35 percent use](#perf-m04/h-q193-cpu-limit-throttling-at-35-percent-use) · [Q92. Nine sidecar hops eat half a payments budget](#perf-m02/h-q92-nine-sidecar-hops-eat-half-a-payments-budget)

### Q245. Ndots five multiplies checkout DNS lookups

> **Scenario.** A marketplace's checkout pods call six outside and Azure PaaS host names per order. Kubernetes defaults to `ndots:5`, so each lookup of a name with fewer than five dots first tries the cluster's search domains. So one order makes about 30 DNS queries. At 4,000 orders a second, the CoreDNS pods are full, and checkout p99 gains 40 ms with sometimes 5-second stalls. How do you prove this? Which fixes do you choose, such as full names, a lower `ndots`, caching in the client or a cache on each node?

> **The idea:** A short host name can cause several lookups before the right one is found. Use full names and reuse connections.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** each time checkout needs to talk to a payment or stock service, it looks up the service's address. DNS is the system that does this lookup. Because of a default setting, it first tries four wrong names before the right one. With thousands of orders a second, the address book service is overloaded. Checkouts slow down, and some freeze for five seconds.

**The everyday analogy:** a receptionist is asked to call "Patel Pharmacy". She first checks the floor phone list, then the building list, then the campus list, then the company list, and only then the city phone book. Each check fails and takes a moment. If the request slip has the full number, she skips four searches.

The comparison fails in one way. The receptionist would remember the answer for the next caller. Many container images do not cache lookups at all.

#### Architectural answer

**1. Root cause / core challenge**

A pod's `resolv.conf` (its DNS settings file) under `ClusterFirst` has a search list:

- `<namespace>.svc.cluster.local`
- `svc.cluster.local`
- `cluster.local`
- plus `options ndots:5`.

On Azure, the node usually adds a virtual network (VNet) suffix too (`internal.cloudapp.net`, or a placeholder when custom DNS is used). `ndots:5` means a name with fewer than five dots, such as `api.payments.example.com`, is tried with every suffix first.

**Worked example:**

- 4 tries with a suffix + 1 real try = 5 queries for each name.
- 6 names = **30 queries per order**.
- 30 × 4,000 orders a second = **120,000 queries a second** to CoreDNS (the DNS service inside the cluster).
- Many resolvers send A and AAAA (IPv4 and IPv6 address) queries at the same time, which doubles it.
- The failed tries with the VNet suffix go on to Azure DNS. Microsoft Learn says Azure's DNS traffic is **limited per virtual machine**. CoreDNS pods run on a few nodes, so they hit that limit.
- When a UDP query (a simple network message) is lost, Linux waits **5 seconds** by default before it retries. Microsoft Learn notes the default Linux setup retries after five seconds. That is the 5-second stall. A known timing bug in the kernel's connection tracking, with A and AAAA queries sent together, causes the same symptom.

```mermaid
flowchart LR
  P["Checkout pod"] --> A1["name plus namespace suffix<br/>NXDOMAIN"]
  P --> A2["name plus svc and cluster suffixes<br/>NXDOMAIN"]
  P --> A3["name plus VNet suffix<br/>sent upstream"]
  P --> A4["absolute name<br/>answer"]
  A3 --> UP["Azure DNS<br/>per-VM throttling"]
```

**How to prove it:**

1. Turn on CoreDNS query logging for a minute (or LocalDNS `queryLogging: Log`). Count `NXDOMAIN` answers (name not found) for names that end in the cluster suffixes. Expect four in five queries to be misses.
2. In a checkout pod, `strace -f -e trace=network` or a capture of packets on port 53 shows five queries for each hostname.
3. CoreDNS metrics show requests per second and `forward` delay rising with orders, and CPU at its limit.
4. Match the 5-second stalls with lost UDP packets on CoreDNS nodes.

**But first ask why there are lookups at all.** .NET's `SocketsHttpHandler` looks up DNS only when it opens a new connection. Thirty lookups per order means checkout opens new connections for each order. Either a client is created per call, or connections are closed after each request.

A fix for that cuts DNS lookups and TLS handshakes (secure set-ups) at the same time.

**2. Production architectural fix**

1. **Reuse connections (the biggest gain).** Use a shared `HttpClient` or `IHttpClientFactory` with `PooledConnectionLifetime` of a few minutes, so DNS changes are still noticed. Lookups then happen per connection, not per order.
2. **Use full names with a dot at the end** for outside and Azure platform (PaaS) hosts, for example `myvault.vault.azure.net.` in settings. A full name like this is called an FQDN. The resolver then skips the search list. Check that each client library and the TLS name check accept the final dot.
3. **Lower `ndots` for checkout pods** with `dnsConfig` (`ndots: "2"`). Cluster names like `stock.checkout` still work through the search list. Names like `api.payments.example.com` go straight out.
4. **Turn on LocalDNS.** AKS LocalDNS runs a small DNS server on each node (answering on `169.254.10.10` and `169.254.10.11`). It caches answers and can serve old ones when the upstream fails.
   - It is set up already on AKS Automatic.
   - On AKS Standard, from Kubernetes 1.37.2, node pools with no profile use `Preferred` mode by default. They turn it on when compatibility checks pass.
   - It needs 4 or more vCPUs per node, and turning it on rebuilds the node pool.
   - Do not run it together with the upstream NodeLocal DNSCache.
5. **Retry faster.** Set resolver `options timeout:1 attempts:3` (illustrative) through `dnsConfig`. Then a lost packet costs 1 second, not 5.
6. **Guardrail.** Alert on the share of `NXDOMAIN` answers in CoreDNS, and on DNS queries per checkout request from traces.

**3. Key trade-offs**

| Fix | Gain | Cost |
|---|---|---|
| Reuse connections | Removes most lookups and handshakes | A code change, and DNS changes must still be followed |
| Full names with a final dot | No search queries for those names | Settings must be kept correct, and some libraries handle the dot badly |
| `ndots: 2` | A cut for the whole pod | Short cluster names with more dots behave differently |
| LocalDNS | Cache on each node, and can serve old answers | Node rebuild, TCP to custom DNS servers and network policy rules |
| Bigger CoreDNS | Quick | Treats the symptom, with more pods to manage |

**Where this stops working:** each order may truly need a new lookup (a different hostname for each customer that changes all the time). Then caching helps little. Send those calls through a gateway with a fixed address.

**Edge cases and exceptions:**

- **Cilium network policies block LocalDNS.** Cilium is a network layer for Kubernetes. Microsoft Learn says clusters with Cilium policies must allow traffic to `169.254.10.0/24` on port 53. If not, every lookup fails after you turn it on. Release the policy before the node pool change.
- **Custom DNS servers with a TCP limit.** LocalDNS sends requests over long-lived TCP connections. Microsoft Learn warns that a custom DNS server with a low TCP connection limit can refuse them, and DNS fails for the whole cluster. Raise or remove the limit first.
- **Private endpoint names.** A lower `ndots` does not change which DNS zone answers. But a full name typed with the wrong ending (`blob.core.windows.net` instead of the privatelink alias path) still resolves to the public address. Keep using the public name and let the private zone answer.

#### Follow-up question and quick answer

> **Follow-up:** After you lower `ndots`, a team's call to `orders.billing.svc` breaks. Why?
>
> **Quick answer:** The name has two dots. So with `ndots: 2` the resolver first tries it as a complete name, gets `NXDOMAIN`, and then tries the search list. It may still work, but more slowly. If their resolver stops after the first answer, it fails. Use the full `orders.billing.svc.cluster.local.` for calls across namespaces.

> 🔗 **Go deeper:** [Q81. DNS stalls from conntrack races and ndots](#sa-m02/h-q81-dns-stalls-from-conntrack-races-and-ndots) · [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns)

### Q246. Conntrack table fills on WebSocket gateway nodes

> **Scenario.** A live-streaming app puts 30 WebSocket gateway pods on each large AKS node, holding about 1.5 million connections together. During a premiere, new connections fail at random. The kernel logs dropped packets because the connection-tracking table is full, while CPU and memory look fine. Do you raise kernel limits, spread gateways over smaller nodes, skip connection tracking with an eBPF network layer or change load balancing? How does each change density and how much one failure affects?

> **The idea:** A server keeps a table entry for each connection, and the table has a size limit. It can fill while CPU and memory look fine.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** each server holds one and a half million viewers' open connections. The operating system keeps a list of every connection it passes on, and the list has a fixed size. During the big first showing (premiere), the list became full. New viewers were refused, although the server had plenty of power left.

**The everyday analogy:** a stadium coat room has 1,000 numbered tickets. When fan number 1,001 arrives with a coat, there is no ticket, so the coat is refused. The workers are idle and there is space on the shelves.

The comparison fails in one way. Tickets of fans who have left are not returned at once. The kernel keeps entries for closed connections until a timeout. So the "full" count includes connections that are already gone.

#### Architectural answer

**1. Root cause / core challenge**

Linux connection tracking (`nf_conntrack`) records every connection flow that goes through NAT (address translation) or firewall rules that remember state. kube-proxy is the Kubernetes part that sends Service traffic to pods. With kube-proxy, this traffic has its address changed (DNAT).

So every WebSocket (a long-lived two-way connection) from the load balancer to a pod has an entry.

The table has a **fixed maximum size**. When it is full, the kernel drops packets of new connections and logs that the table is full. CPU and memory look fine, because the limit is a count, not a resource.

**Worked example:**

- 30 pods × 50,000 connections = **1.5 million** tracked flows on each node. This does not include health checks, connections to other services or closed entries still waiting.
- Microsoft Learn's AKS reference says the default `nf_conntrack_max` comes from the memory size. It is usually four times `nf_conntrack_buckets`, whose default is at most 262,144.
- That is about **1.05 million**, below 1.5 million.
- AKS lets you raise `nf_conntrack_max` to at most **2,097,152**. That is only 40% above today's load. A reconnect storm during a premiere can add a wave of new entries while old ones are still waiting.

**How to prove it:**

- On a node, compare `/proc/sys/net/netfilter/nf_conntrack_count` with `nf_conntrack_max`.
- `dmesg` (the kernel log) shows "nf_conntrack: table full, dropping packet".
- In node exporter, `node_nf_conntrack_entries` against `node_nf_conntrack_entries_limit` shows the trend for each node.

**2. Production architectural fix**

1. **Now: raise the limit on a new node pool.** AKS custom node settings set `netNetfilterNfConntrackMax` (131,072 to 2,097,152) and buckets (65,536 to 524,288) for each pool. This shows the idea only (check the current docs for the JSON names). It gives more room, but it is not a cure.
2. **Spread gateways over smaller nodes.**
   - Limit each node to, say, 500,000 connections (illustrative), with topology spread rules (spread pods across nodes) and fewer gateway pods per node.
   - Each node's table then stays under a third of the default.
   - The bigger gain is a smaller **blast radius** (how much one failure affects). A node failure drops 500,000 viewers, not 1.5 million, so the reconnect storm is a third of the size.
3. **Change load balancing to reduce tracked steps.** Set `externalTrafficPolicy: Local`. Then the Azure Load Balancer sends traffic only to nodes that run a gateway pod. This avoids a second step between nodes and SNAT (changing the source address), and keeps client IPs. Spread pods evenly too, because traffic per node now follows the number of pods.
4. **An eBPF data plane moves the limit but does not remove it.** eBPF runs small programs inside the kernel.
   - Microsoft Learn says AKS clusters with the Cilium data plane **do not use kube-proxy**. Service routing runs in eBPF with Cilium's own connection tracking tables, sized from node memory.
   - Microsoft Learn also says only label exclusion can be changed in the managed Cilium ConfigMap. So you cannot tune those table sizes, or turn on Cilium's "no conntrack iptables rules" option yourself (check the current docs).
   - Use it for its other benefits. Test its table use at premiere size before you depend on it.
5. **Control the reconnect storm.** Clients reconnect with growing random delays (jittered backoff). Gateways send a "reconnect in N seconds" message before planned drains.
6. **Guardrail.** Alert at 70% of the conntrack limit on each node. Scale gateways automatically on connections per pod, not CPU.

**3. Key trade-offs**

| Option | Density | Blast radius | Problem |
|---|---|---|---|
| Raise the kernel limit | Keeps 1.5M per node | Unchanged: 1.5M per lost node | Maximum is about 2.1M, and more kernel memory |
| Smaller nodes | Lower per node, more nodes | Smaller for each failure | More nodes to run and upgrade |
| `externalTrafficPolicy: Local` | Same | Same | Load is uneven if pods are uneven |
| Cilium data plane | Same or better | Same | A different table, with limits you cannot tune on managed AKS |

**Where this stops working:** one node may need to hold more than about 2 million connections. No kernel setting on AKS reaches that. The design must limit connections per node and add more nodes.

**Edge cases and exceptions:**

- **Long idle WebSockets and timeouts.** The kernel keeps entries for open TCP connections for a long time (days by default). So idle viewers keep their entries. But if the Azure Load Balancer idle timeout is shorter than your ping interval, it resets connections and fills the table with reconnects. Send WebSocket pings more often than that timeout.
- **Node upgrades act like planned premieres.** A node image upgrade drains a node. This forces 1.5 million reconnects onto the others, whose tables may already be nearly full. Add extra spare nodes (surge) and drain one node at a time when traffic is low.
- **DNS side effect.** A full conntrack table also drops DNS packets from pods on that node. So other services stall for 5 seconds. Watch DNS errors on gateway nodes as an early warning.

#### Follow-up question and quick answer

> **Follow-up:** Why not just choose the largest VM size and raise the limit to the maximum?
>
> **Quick answer:** Because the maximum is about 2.1 million, and a premiere reconnect wave can double entries for a short time. Also, one huge node is one huge failure. If you lose it, 1.5 million viewers reconnect at once. Smaller nodes give up some density for a failure you can survive.

> 🔗 **Go deeper:** [Q81. DNS stalls from conntrack races and ndots](#sa-m02/h-q81-dns-stalls-from-conntrack-races-and-ndots) · [Q176. Losing one zone overloads the other two](#perf-m04/h-q176-losing-one-zone-overloads-the-other-two)

### Q247. Burstable fraud pods evicted at payday peak

> **Scenario.** A bank's shared clusters run 600 workloads, mostly Burstable pods whose memory requests are far below real use. On payday, node memory pressure removed fraud-scoring pods at peak, and card authorisations used fixed rules for 12 minutes. Making every critical workload Guaranteed would need about 35% more nodes. How do you set QoS and priority rules by workload type, decide which services are worth the cost, and enforce it across teams?

> **The idea:** When a server runs short of memory, some pods are removed. Accurate requests and clear priority decide which ones.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** many apps on the bank's shared servers reserve less memory than they really use. On payday, the servers ran short and removed some apps to recover, including the fraud checker. For 12 minutes, card payments were approved by simple fixed rules instead. That is exactly when criminals like to act.

**The everyday analogy:** an airline sells more tickets than it has seats. When seats run short, it does not remove passengers at random. It first removes those using seats they did not pay for, then it goes by status. The fraud team had paid for an economy seat and was sitting in business class.

The comparison fails in one way. On a plane, you can see who sits where. In Kubernetes, the "booking" is the memory request, and many teams do not know that theirs is wrong.

#### Architectural answer

**1. Root cause / core challenge**

QoS (quality of service) class is a label that Kubernetes gives each pod: Guaranteed, Burstable or BestEffort. It was not what removed the fraud pods. The kubelet (the agent on each server) removes pods when a node is short of resources.

The Kubernetes documents say it **does not use QoS class** to choose them. It ranks by:

1. whether the pod uses **more than its requests** (reserved amounts);
2. then **Pod Priority**;
3. then use compared with requests.

Pods that use less than their requests, whether Burstable or Guaranteed, are removed last. The fraud pods' requests were far below real use. So on payday they were in the **first** group, ranked mainly by priority among other over-users. Their own low requests made them targets.

The pressure itself is the same mistake across all workloads. If 600 workloads request less than they use, the scheduler packs nodes based on false numbers. The first real peak shows this.

**Worked example (why the 35% figure is the wrong comparison, illustrative):**

- Guaranteed sets requests **and limits** to peak for every critical pod. The node keeps that peak reserved even when idle. That is 35% more nodes.
- Setting **requests** to real p99 use for critical pods, with higher limits, may need only the gap between today's requests and real use.
- If critical pods are 25% of memory and ask 40% too little, that is 0.25 × 0.4 = **10% more capacity**, not 35%.

```mermaid
flowchart TB
  NP["Node memory pressure"] --> Q1{"Usage above request?"}
  Q1 -->|"Yes"| G1["Evicted first<br/>by priority, then overage"]
  Q1 -->|"No"| G2["Evicted last<br/>by priority"]
```

**2. Production architectural fix**

**Three classes of workload (set by the platform architecture board, approved by the operational risk owner):**

| Class | Examples | Requests | Priority | QoS |
|---|---|---|---|---|
| `critical-path` | Fraud scoring, payment approval | At real p99 use plus margin | Highest app `PriorityClass` | Guaranteed where speed needs private memory. If not, Burstable with correct requests. |
| `business` | Statements, notifications | At p95 use | Medium | Burstable |
| `batch` | Reports, model training | Low | Lowest | Burstable or BestEffort |

1. **Fix requests first, for the critical class.** Use VPA (Vertical Pod Autoscaler) in recommendation mode, or 30 days of container memory metrics, to set requests at real p99. Then their use is below requests. This moves them to the "removed last" group, without paying for Guaranteed everywhere.
2. **Add a `PriorityClass` for each class.** Priority decides the order inside each removal group. It also lets the scheduler push out batch pods to place fraud pods.
3. **Use Guaranteed only for some.** Keep it for pods that also need one of two things. One is the Guaranteed `oom_score_adj` of -997, which means the kernel's out-of-memory (OOM) killer chooses them last. The other is private CPUs. That is a short list, not all critical workloads.
4. **Plan payday as an event.** The evening before, add fraud pods and nodes in advance, and move batch work to a separate node pool.
5. **Enforce it across teams.**
   - Azure Policy for AKS (which uses Gatekeeper) requires memory requests on every pod. It also limits which namespaces may use the top `PriorityClass`.
   - A `ResourceQuota` limited by priority class caps how much critical capacity each team can claim. Then "critical" does not become everyone's default.
   - Showback (cost reports to teams) charges teams for requested memory, which rewards correct requests.

**Who decides which services are worth the cost:** the risk owner ranks services by the business harm of a 10-minute outage. Here, 12 minutes of rule-only approvals has a fraud loss that can be measured. A service joins `critical-path` only if that loss is higher than the cost of its extra capacity.

**Measure success:** removals of `critical-path` pods (target zero), minutes of fraud backup rules each quarter, and memory requested against memory used across all workloads (target near 1).

**3. Key trade-offs**

| Option | Protects fraud scoring | Cost |
|---|---|---|
| Correct requests plus priority | Yes, removed last | Small extra capacity, and teams must keep requests correct |
| Guaranteed for all critical | Yes, plus OOM protection | About 35% more nodes |
| Separate node pool for fraud | Yes, by separation | Idle spare capacity, and one more pool to run |
| Priority only, requests unchanged | Partly, because they are still in the first group | Cheap, but leaves the root cause |

**Where this stops working:** a node may run out of memory faster than the kubelet can remove pods (a sudden jump). Then the kernel OOM killer acts first. It scores by use and `oom_score_adj`, not priority. Then only Guaranteed status or separation protects the pod.

**Edge cases and exceptions:**

- **System services can still force removals.** The documents say: system services may use more than their reserved share when only well-behaved pods remain. Then the kubelet must still remove one, lowest priority first. AKS Node Hardening (preview) changes these reserved amounts and adds soft removal limits. Test it on a non-critical pool first.
- **Changing removal limits resets the others.** Kubernetes warns that setting any eviction setting makes the others zero, unless defaults are merged. On AKS, use the supported Node Hardening settings, not raw kubelet options.
- **Misuse of priority.** If every team marks itself critical, priority means nothing. The limited quota on the top class keeps it rare.

#### Follow-up question and quick answer

> **Follow-up:** A team says their recommendations service should be `critical-path` because it earns money. How do you decide?
>
> **Quick answer:** Ask what happens in a 12-minute outage. Suppose recommendations fall back to a fixed list with little lost money. Then it is `business` class with correct requests. Fraud scoring is different. Its backup lets fraud through, which is a direct loss and a regulator problem.

> 🔗 **Go deeper:** [Q144. Teams over-request CPU to protect p99](#perf-m03/h-q144-teams-over-request-cpu-to-protect-p99) · [Q114. Fraud model load outruns the lunchtime burst](#perf-m03/h-q114-fraud-model-load-outruns-the-lunchtime-burst) · [Q198. Noisy neighbours on a shared platform](#perf-m04/h-q198-noisy-neighbours-on-a-shared-platform)

### Q248. Start-time standard for 400 retail container images

> **Scenario.** A retail group's 400 container images range from 120 MB to 3.5 GB. The median time to start a pod on a new node is 95 seconds, mostly pulling and unpacking the image. Scaling plans for peaks assume 30 seconds. Teams choose their own base images and put test tools and models into production images. What platform rule would you set for image size, base images, registry location, pulling in advance and start-time targets? How do you measure that teams follow it?

> **The idea:** A new server must download the image before it can run it. Large images make scaling much slower than planned.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** when the shops get busy, the platform adds servers and starts more copies of each service. Each copy must first download and unpack its software package (container image). Some packages are huge. So a new copy takes more than a minute and a half to start, not the half minute that the peak plans expect. During a sale, that gap means lost orders.

**The everyday analogy:** a travelling theatre group loads its whole store onto the truck for every show, including practice costumes and last year's scenery. The show cannot start until everything is unloaded. So a 30-minute setup becomes 95.

The comparison shows one useful point. A server that already has a layer (a part of an image) never downloads it again. So a shared base image is like scenery that is already in the theatre.

#### Architectural answer

**1. Root cause / core challenge**

The peak plan is wrong by 65 seconds. The start time on a new (cold) node is roughly:

- node joins the cluster, plus
- image download, plus
- unpack, plus
- container start, plus
- app warm-up.

For large images, the two middle steps are most of the time. Both grow with the number of bytes. Nobody owns the total: 400 images, no size limit and no shared base.

Unpacking is often the slower half, because it writes the unpacked layers to the node's disk. Microsoft Learn says the default managed operating system (OS) disk for a node with 1 to 7 vCPUs is a P10 with 100 MB/s throughput.

AKS uses an ephemeral OS disk (a temporary disk inside the server) only where the VM size supports one.

**Worked example (illustrative network speed and 2x unpack ratio):**

| Image | Compressed | Download at 200 MB/s | Unpacked | Write at 100 MB/s |
|---|---|---|---|---|
| Small API | 120 MB | under 1 s | 240 MB | about 2.4 s |
| With model inside | 3.5 GB | about 18 s | 7 GB | about 70 s |

The large image uses about 88 s before the app starts. This matches the 95 s median (middle value). Suppose traffic rises 2% a minute during a product launch (drop, illustrative). Then each pod that arrives 65 s late means you must keep about 2.2% more capacity ready in advance.

**How to prove it:**

- Chart the download time for each image from kubelet `Pulled` events, whose message includes the time taken.
- Chart `PodScheduled` to `Ready` on new nodes only.
- Rank by image size.

**2. Production architectural fix**

The platform team owns the standard, and the architecture board approves it.

1. **A start-time target (SLO) for each tier.** Take Tier 1 services that scale automatically on the sale path. From scheduled to Ready on a new node, their p90 is at most 30 s. Tier 2: 60 s. Peak plans use the *measured* p90, never the target.
2. **Image size limits.** Tier 1 at most 300 MB compressed, and Tier 2 at most 800 MB (illustrative, so set them from your data). Anything bigger needs an exception with an end date.
3. **Approved base images,** updated with security patches every week. For .NET, use chiseled images such as `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled`. These are very small (distroless), do not run as root and have no shell. Offer matching Java and Node bases.
4. **No test tools or models in production images.** Multi-stage builds (build in one image, copy the result into a small one) remove SDKs (developer kits) and test tools. Models move to Blob Storage with a cache on each node, or ship as a separate versioned file.
5. **Where the registry (image store) lives.** Use Premium Azure Container Registry, copied to every cluster region, behind a Private Endpoint. Try **Artifact Streaming** for large images, so AKS downloads only the layers needed to start. Microsoft Learn's limits: Premium ACR, Linux node pools, pulls **by tag only**, and no `imagePullSecrets`.
6. **Download in advance and keep spare capacity.** Use ephemeral OS disks on new pools. On sale pools, use a DaemonSet (one pod on every node) that pre-downloads Tier 1 images. Size node auto-provisioning (NAP) or spare placeholder capacity from the measured start time.

**Measuring compliance across teams:**

```kusto
// shape only - check the current docs
KubeEvents
| where Reason == "Pulled" and Message has "Successfully pulled"
| extend Secs = todouble(extract(@" in ([0-9.]+)s", 1, Message))
| extend Image = extract('image "([^"]+)"', 1, Message)
| summarize p50 = percentile(Secs, 50), p90 = percentile(Secs, 90),
            pulls = count() by Image
| order by p90 desc
```

A monthly scorecard for each team shows image size against the limit, new-node start p90 against the target, and open exceptions. The build pipeline (CI) warns for one quarter, then blocks. An Azure Policy for Kubernetes allows downloads only from approved registries (check the built-in definition).

**Release plan.**

- Quarter 1: measure and publish a ranked table.
- Quarter 2: fix the Tier 1 images on the sale path.
- Quarter 3: pipeline checks for every new image.

Success means the share of Tier 1 services that meet 30 s p90, and the spare capacity the CFO (finance director) can give back.

**3. Key trade-offs**

- **Size limits cost build effort,** and the platform team must fund and patch the base images.
- **Moving models to Blob moves the bytes but does not remove them.** The same start-time target must include loading them.
- **Artifact Streaming** loads files only when first read. So a rarely used code path can stall after the pod is Ready.
- **Downloading in advance** uses disk and network on nodes that may never run the service.

**Where this stops working:** once images are small, creating the node takes most of the time, because a new VM needs tens of seconds to join. Then only spare capacity prepared in advance, or warm standby nodes, can meet 30 s. The action then is to fund spare capacity, not to shrink images.

**Edge cases and exceptions:**

- **Pinning by digest silently turns streaming off.** A digest is a unique fingerprint of an image. If policy requires downloads by digest, Artifact Streaming falls back to a normal download. Measure the download time after you turn it on. Do not trust the setting alone.
- **Image clean-up undoes the advance download.** When the disk passes the kubelet's image clean-up level, stored images are deleted, and the next scale-out starts cold. Size disks for all pre-downloaded images and alert on image clean-up.
- **Rebuilt bases share nothing.** If the base is rebuilt on every commit, the layer fingerprint changes. Fix bases to the monthly approved release, never `latest`.

#### Follow-up question and quick answer

> **Follow-up:** A data science team says its 3.5 GB image must include the model, because loading from Blob at start is slower. Do you allow an exception?
>
> **Quick answer:** Only with proof and an end date. Measure both ways on a new node. If Blob is really slower, ship the model as a separate versioned file, downloaded in advance to that pool. Then it arrives once per node, not once per pod.

> 🔗 **Go deeper:** [Q115. Slow node start-up meets a flash-sale drop](#perf-m03/h-q115-slow-node-start-up-meets-a-flash-sale-drop) · [The 1.2 GB image](#k8s-containers/h-week-1-monday-09-30-the-1-2-gb-image) · [Overprovisioning: keeping staff in the back room](#k8s-autoscaling/h-overprovisioning-keeping-staff-in-the-back-room)

### Q249. Fresh ranking pods take full traffic cold

> **Scenario.** A social network's feed-ranking service loads 9 GB of features and model weights into memory after it starts. But its readiness probe (the "ready for traffic" check) only checks the HTTP port. On every rollout, new pods get full traffic within seconds and serve p99 of 3 s for two minutes while caches fill. The ranking timeout then shows unranked feeds to 8% of users. How do you design start-up checks, warm-up, slow traffic increase and rollout speed so a deployment never shows in p99?

> **The idea:** An open port doesn't mean a pod is warm. Check readiness properly and send traffic to new pods slowly.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the team releases a new version of the feed ranking service. Each time, the new copies take their full share of users before they finish loading what they need. For two minutes, one user in twelve gets a feed in date order instead of one chosen for them. Each release costs user interest (engagement).

**The everyday analogy:** a restaurant puts a new chef to work in the Friday rush as soon as he ties his apron. He gets his fair share of orders. His work area is not prepared, so every dish waits while he chops onions.

The comparison fails in one way. A pod can practise. You can give it old orders again before the doors open. No kitchen can do that with a real chef.

#### Architectural answer

**1. Root cause / core challenge**

The readiness probe (the "can I take traffic?" check) here answers "is the port open?", not "can I meet the speed target?". The pod opens its port in seconds. Kubernetes adds it to the Service's list of pods (EndpointSlices), and the load balancer sends it an equal share. But four things are still cold:

- the 9 GB of model weights and features (memory is loaded only on first use);
- the feature cache inside the process;
- the busy code paths that the JIT compiler has not compiled yet;
- the connection pools to the feature store.

**The maths.** Take 40 pods and the Deployment default `maxSurge` (extra pods during a release) of 25% (illustrative size).

- Ten new pods join 40 old ones, so they get 10 / 50 = 20% of requests.
- For 8% of users to see the backup feed: 0.08 / 0.20 = **40% of requests on cold pods** must miss the ranking timeout.
- That fits a per-pod p99 of 3 s.

A release in four batches repeats this four times. That is about eight minutes of poor feeds per release.

**How to prove it:** split p99 and the backup rate by pod age (0 to 30 s, 30 to 120 s, over 120 s). Add the pod start time to each trace. Also add the feature cache hit ratio for each pod.

If the over-120-s group is healthy, the cause is warm-up, not the new code.

**2. Production architectural fix**

1. **Give each probe one job.** A probe is a health check by Kubernetes.
   - **Startup probe** on `/startup`: returns 200 (OK) only when weights and the feature snapshot are loaded and checked. Kubernetes runs no liveness or readiness probes until it succeeds. So a two-minute load never causes a liveness restart. Set `failureThreshold` × `periodSeconds` to the p99 load time plus a margin.
   - **Readiness probe** on `/ready`: returns 200 only after warm-up ends and the feature store answers. A failure removes the pod from EndpointSlices, which is exactly what you want during warm-up.
   - **Liveness probe**: checks only that the process is healthy, never other services.

```yaml
# shape only - check the current docs
startupProbe:
  httpGet: { path: /startup, port: 8080 }
  periodSeconds: 10
  failureThreshold: 30      # up to 300 s to load
readinessProbe:
  httpGet: { path: /ready, port: 8080 }
  periodSeconds: 5
livenessProbe:
  httpGet: { path: /healthz, port: 8080 }
```

2. **Warm up before Ready.** The pod:
   - replays a recent sample of ranking requests, with personal data removed, against itself;
   - fills the feature cache with busy keys exported by the old pods (the old ReplicaSet);
   - reads every part of the weights once.

   `/ready` succeeds only when the pod's p99 over the last few hundred warm-up calls is within the target.
3. **Load the 9 GB faster.** Read from the server's local NVMe disk or a node cache. Map the file into memory as read-only, so pods on one node share it. This is better than each pod pulling 9 GB over the network.
4. **Increase traffic gradually, not all at once.** With Istio, a `DestinationRule` `warmup` setting raises a new pod from `minimumPercent` (10 by default) to a full share over `duration`. It works with round-robin and least-request load balancing. Without a service mesh, least-request balancing at the entry point naturally sends a slow pod fewer requests.
5. **Slow down the release.**
   - Use a `maxSurge` of 4 pods, `maxUnavailable: 0` and `minReadySeconds: 60`. Then each batch must stay Ready for a minute before the next starts.
   - A progressive delivery tool (automatic step-by-step release) compares new pods' p99 and backup rate with old pods at each step. It undoes the release if they are worse.
6. **Fail more gently.** On timeout, show the user's last ranked feed from cache instead of an unranked one.

```mermaid
sequenceDiagram
  participant K as Kubelet
  participant P as New ranking pod
  participant F as Feature store
  participant L as Load balancer
  K->>P: Start container
  P->>P: Map 9 GB weights and features
  K->>P: Startup probe passes when loaded
  P->>F: Prefill hot feature keys
  P->>P: Replay sampled requests locally
  K->>P: Readiness passes when warm p99 is in budget
  L->>P: Ramp from 10 percent share
  L->>P: Full share after the warm-up window
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Warm-up before Ready | Users never reach cold pods | About 2 to 3 extra minutes per batch |
| Small surge and `minReadySeconds` | Only a small cold part at a time | A release grows from about 8 to about 30 minutes |
| Extra surge pods | No drop in capacity | 9 GB of memory for each extra pod |
| Gradual traffic ramp | Smooths the slow cache-filling period | Needs a mesh or a smarter load balancer |

**Where this stops working:** the warm data may become too large for a pod to rebuild in minutes. Or the autoscaler (HPA) may need to add capacity faster than warm-up allows. Then warming each pod does not work. Move the busy data to a shared feature cache, or keep some warm spare pods.

**Edge cases and exceptions:**

- **Scaling out during a peak.** The same two-minute warm-up delays new pods exactly when you need them. Scale on an early signal such as request rate, and keep warm spare capacity for news events.
- **Every pod is new.** Istio's documents say warm-up works best when only a few pods are new. A blue-green swap (switching to a whole new set) or a full restart gets little benefit. Never move 100% of traffic in one step.
- **Replays with side effects.** Warm-up requests that write view records or feature events distort models and dashboards. Mark them with a header, and make every writer ignore them.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `initialDelaySeconds: 120` on the readiness probe and skip all this?
>
> **Quick answer:** A fixed delay is a guess. Slow nodes or a bigger model make it too short. Fast starts waste two minutes per batch. It also proves nothing about speed, because a pod can be loaded but still cold. Use the measured warm-up result instead.

> 🔗 **Go deeper:** [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) · [Q118. Java pricing engines run cold for five minutes](#perf-m03/h-q118-java-pricing-engines-run-cold-for-five-minutes)

### Q250. Twenty-five bank clusters at 28 percent utilisation

> **Scenario.** A banking group runs 25 AKS clusters, one or more per business unit, with separate node pools per team. Average CPU use is 28%, and each cluster has its own system pools, ingress and monitoring. The CFO wants fewer clusters. The payments and PCI teams say separation protects their p99 and audit scope. How do you decide the cluster and node pool layout, measure the effect of merging on delay and cost, and do it in steps without getting slower?

> **The idea:** Many separate clusters and pools leave unused capacity in each one. Merge only where safety and speed allow it.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank runs 25 separate container platforms (clusters), and each has its own fixed costs. On average, almost three quarters of the computing it pays for is not used. Finance wants fewer platforms. The payments teams fear that sharing will slow card payments and make auditors check more. Both are partly right.

**The everyday analogy:** every department of a company rents its own office building, each with its own reception, security guard and half-empty floors. Moving into one building, with a locked floor for each department, saves on reception and empty space. But the cash office still wants its own safe and its own door.

The comparison shows where the risk is. Departments on locked floors still share lifts and the entrance hall. In a cluster, these shared parts (ingress, DNS, the server's CPU caches) are where the delay risk really is.

#### Architectural answer

**1. Root cause / core challenge**

An average CPU use of 28% is a sign that resources are split into too many parts, not that servers are too big. Three things cause it:

- **Fixed cost for each cluster.** System node pools spread over zones, ingress (entry point) copies and monitoring agents are paid 25 times.
- **A minimum for each team's pool.** Each pool keeps a minimum number of nodes and its own spare room, so spare capacity cannot be shared.
- **Requests far above real use.** Pods request (reserve) their peak. The scheduler places pods by requests. So nodes look full while real use is 28%.

**Worked example (illustrative fleet of 900 nodes):**

- 25 clusters × 3 system nodes = 75 nodes of pure overhead, 8% of the fleet.
- Moving the non-PCI systems from 28% to a 50% average needs 900 × 28 / 50 = 504 nodes, about 44% fewer.
- Payment pools keep a lower target, so the real saving is smaller.

PCI means PCI DSS, the card data security standard.

The two objections must be separated.

- **p99** is a problem of the node and shared parts. These include competing for CPU and CPU limit pauses, memory speed, shared ingress, CoreDNS (cluster DNS) and conntrack (the kernel's connection list). Separate, tainted node pools (other pods blocked) inside a shared cluster remove most of it.
- **Audit scope** is a different question. Microsoft Learn's AKS advice for PCI DSS 4.0.1 gives both options:
  - Separate clusters for parts inside and outside the audit scope (more cost and work).
  - One shared cluster with separate node pools, so in-scope and out-of-scope pods never share a server.

  In the shared option, the control plane (the cluster's management part), ingress and network policy are all checked by the audit. So the scope decision belongs to the CISO (security chief) and the QSA (certified PCI auditor), not the platform team.

**How to prove it:** turn on AKS cost analysis (Standard or Premium tier; the Kubernetes views need an EA or MCA agreement). Read the **idle** and **system** costs for each cluster. Compare CPU requested, used and available for each pool over 30 days.

**2. Production architectural fix**

1. **First, right-size where things are now (weeks 1 to 6).** Apply VPA (Vertical Pod Autoscaler) advice to requests. Turn on node auto-provisioning (NAP) or cluster autoscaler packing inside each cluster. This lowers the bill without moving anything, and gives an honest starting point.
2. **Set levels of design.**

| Tier | Workloads | Design |
|---|---|---|
| A | PCI cardholder data systems | Dedicated clusters per region, combined from today's many PCI clusters |
| B | Speed-critical, not PCI | Shared regional cluster, separate tainted node pools, own ingress |
| C | General business unit services | Shared regional cluster, shared pools, NAP packing |
| D | Development and test | One shared non-production cluster per region |

3. **Safety rules in the shared clusters.** Give each team a namespace with `ResourceQuota` and `LimitRange`. Add priority classes and pod disruption budgets (PDBs). Block all network traffic by default. Give tier B busy paths a separate ingress or Gateway listener.
4. **Measure the delay effect before moving.**
   - For each tier B service, run a copy in the new cluster with mirrored (copied) traffic at production rate.
   - Compare p99, p99.9 and CPU pauses with the original.
   - Add a noise test: run a heavy CPU and network test in a neighbouring namespace, and confirm p99 holds.
5. **Move in stages.**
   - Development and test first, then one low-risk business unit, then the rest of tier C, then tier B.
   - Each stage moves traffic by share (weight) at Front Door or Application Gateway.
   - Keep the old cluster for two weeks.
   - To pass, p99 must be no more than 5% (illustrative) worse at peak.
6. **Manage it.** The platform architecture board owns the design. The CISO and QSA approve PCI scope. The CFO (finance director) sponsors it and sees cost per 1,000 transactions for each business unit, before and after. One shared platform target (SLO) replaces 25 local ones.

**3. Key trade-offs**

- **A failure affects more.** A bad upgrade or control plane incident now hits several business units. Upgrade clusters at different times and keep two clusters per region for tier C.
- **Charging teams gets harder.** Shared pools need cost split by namespace, and teams will argue about it.
- **Separate tier B pools** keep p99 but lose part of the saving.
- **Separate PCI clusters** cost more but make the audit smaller and simpler.

**Where this stops working:** one team's peaks (for example a month-end batch) may dominate a shared cluster. Then packing gains nothing and sharing only adds risk. Give that team its own pool or cluster.

**Edge cases and exceptions:**

- **Running out of IP addresses.** Joining clusters that use non-overlay Azure CNI (pod networking) can use up a subnet's addresses halfway through a stage. Check pod IP plans first, or use overlay networking in the new clusters.
- **API server load.** The controllers, operators and build jobs of twenty teams on one API server can cause limiting that looks like slow deployments. Watch API server delay as a stage check.
- **Too much in one place.** Regulators for operational resilience (ability to keep running) may ask what fails if one shared cluster fails. Keep the pair of regions and write down the dependency.

#### Follow-up question and quick answer

> **Follow-up:** The payments team says a shared cluster's control plane will slow card approvals. Is that true?
>
> **Quick answer:** Mostly no. The API server is not on the request path. Approvals go from pod to pod through the data plane. What can hurt is shared ingress, DNS and competition on nodes. Tier B pools and a separate listener remove these. Show it with a mirrored load test instead of arguing.

> 🔗 **Go deeper:** [Q198. Noisy neighbours on a shared platform](#perf-m04/h-q198-noisy-neighbours-on-a-shared-platform) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Q71. Consolidation 502s during peak search](#sa-m02/h-q71-consolidation-502s-during-peak-search)

### Q251. Node image upgrades regress p99 across sixty clusters

> **Scenario.** A social network's platform team rolls out a new node image every month to 60 AKS clusters. Last month's image changed kernel and container runtime versions, and services on 14 clusters saw p99 rise 10 to 20%. Finding the cause took three weeks, because each team thought its own code was to blame. How do you design speed canary tests and benchmarks for platform changes, set conditions to continue a rollout, and agree who owns a slowdown caused by the platform?

> **The idea:** A platform update can change speed without any code change. Compare old and new before rolling it out widely.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** once a month, the platform team changes the operating system under every service. Last month's change made a quarter of the clusters slower. But nobody linked the slowness to the change. So many teams spent three weeks looking for bugs in their own code. The fix is to test the change before you release it, and to agree in advance who answers when the platform is the problem.

**The everyday analogy:** a city water company changes its treatment chemical one month. Kettles in a few areas start to build up white scale. Every home cleans its own kettle and blames the kettle maker, because nobody said the water had changed.

The comparison helps in one way. The platform team can run two water supplies side by side in the same street: the old image on one node pool and the new image on another. Then it can compare them fairly before anyone else drinks.

#### Architectural answer

**1. Root cause / core challenge**

Three gaps let a platform slowdown (regression) stay hidden for three weeks:

- **No speed check before release.** The image was released after basic working checks only. A change in the kernel or the container runtime can change CPU scheduling, resource limit pauses, networking or file behaviour without breaking anything.
- **No shared label to compare by.** Service dashboards showed p99 by app release, never by node image (the operating system package of a server). The 14 clusters had something in common, perhaps a VM size or a network-heavy workload, but nobody could filter by it.
- **No ownership rule.** Each team treated its own p99 as its own problem.

**Worked example:**

- 14 of 60 clusters is 23% of all clusters.
- Suppose they run 300 services (illustrative).
- Three weeks of checking, at even two engineer-days for each service, is 600 engineer-days.
- A speed test set costs a few days to run for each image.

**How to prove it afterwards:** AKS labels every node with `kubernetes.azure.com/node-image-version`. Link request data to the pod, the pod to the node, and the node to that label. Then compare p99 for the *same* service on old and new images while an upgrade is half done.

This natural test would have found the cause in hours.

**2. Production architectural fix**

1. **Build a platform speed test set (benchmark suite).**
   - **Small tests:** CPU loops, thread switches, memory allocation, `fsync` (save to disk) delay, pod-to-pod request and reply delay over TCP, TLS handshakes and DNS lookups.
   - **Reference workloads:** five or six typical services, driven by a fixed replayed load. Examples are a .NET API, a Java service, a gRPC call, a Redis-heavy path and a queue reader. Record p50, p99 and CPU per request.
2. **Compare old and new on the same hardware (A/B).**
   - Two node pools with the same VM size in one cluster, one for each image.
   - Run them in turn, and repeat each at least five times.
   - Compare with a confidence range on p99 (a bootstrapped confidence interval, built by resampling the results).
   - Block the image when the p99 difference is above 5% and the range does not include zero (illustrative limits).
3. **Control the release with Azure Kubernetes Fleet Manager update runs.**
   - Stages run one after another. Each stage can have approval gates, waiting times and a maximum number at once.
   - Choose **Consistent** node image selection. Then every cluster gets the version you tested, not the newest one in its region.
   - Your pipeline gives each approval only when the checks pass.
   - Microsoft Learn says node image versions are valid for 90 days from publication. So your total test time must fit in that period.
4. **Check service p99 by image version at each stage.** Stage 1 uses test clusters (canaries) that cover every VM size and workload type, for 48 hours. Compare each service's p99 on new-image nodes with old-image nodes at the same hour.
5. **Agree ownership before the next incident.**
   - The rule: *whoever made the change owns the slowdown until it is cleared.*
   - If p99 changes match the node image version across unrelated services, it is a platform incident. The platform team leads it, and app teams supply traces.
   - Mark upgrade events on every dashboard (AKS sends upgrade events to Event Grid).
6. **Keep a way back.** Stop the update run when a check fails. For NAP-managed nodes, `AKSNodeClass` can fix `nodeImageVersion`. For managed node pools, check the current docs for ways to go back, such as creating a pool from a node pool snapshot.

```mermaid
flowchart LR
  A["New node image<br/>published"] --> B["Benchmark pools<br/>old vs new image"]
  B --> G1{"p99 delta<br/>inside gate?"}
  G1 -->|"no"| X["Hold rollout and<br/>open platform incident"]
  G1 -->|"yes"| C["Stage 1: canary<br/>clusters, 48 h"]
  C --> G2{"Service p99 by<br/>image version OK?"}
  G2 -->|"no"| X
  G2 -->|"yes"| D["Stage 2: 25 percent<br/>of clusters"]
  D --> E["Stage 3: remaining<br/>clusters"]
```

**3. Key trade-offs**

- **Slower patching.** Tests and waiting time delay security fixes. Have a fast path for critical security flaws (CVEs), with a shorter check using small tests only.
- **Cost of testing.** Two dedicated node pools and a weekly run cost money and need an owner.
- **False alarms.** Tight limits on unstable numbers block good images. Loose limits miss 10% slowdowns. First measure your normal variation (noise floor).
- **Consistent images** are behind the newest image in regions that move fast.

**Where this stops working:** a slowdown may appear only under one team's unusual workload, such as a rare type of system call. It passes any general test set. Then only the comparison per service in stage 1 finds it, and that service must be on the test clusters.

**Edge cases and exceptions:**

- **Mixed images confuse the comparison.** During a stage, one service can run on both images, and pods may be spread unevenly across zones. Compare per node, not per cluster, and check that zones are balanced.
- **Platform-started upgrades skip your checks.** Microsoft Learn describes a cluster left on a Kubernetes version that is no longer supported. AKS upgrades it directly after a waiting period. This happens outside Fleet control and maintenance windows. Keep every cluster on a supported version.
- **Teams make up for it without knowing.** Autoscalers add pods when CPU per request rises. So p99 may hardly move while cost does. Check CPU per request too.

#### Follow-up question and quick answer

> **Follow-up:** An app team says a 12% rise in p99 is the platform's fault. The platform team says the app code became slower in the same week. How do you settle it in a day?
>
> **Quick answer:** Run the team's current release on both images side by side in the test pools. If p99 differs by image, it is the platform. If both are slow, it is the release. The node image label lets you make the same comparison from production data.

> 🔗 **Go deeper:** [7. Fleet Manager: placement and a staged upgrade](#k8s-gitops/h-7-fleet-manager-placement-and-a-staged-upgrade) · [Q61. Crash-looping pods stall a node image upgrade](#sa-m02/h-q61-crash-looping-pods-stall-a-node-image-upgrade) · [Q306. Canary judge passes an 18 percent CPU regression](#perf-m06/h-q306-canary-judge-passes-an-18-percent-cpu-regression)

### Q252. Node OS disk throttling stalls kubelet in a sale

> **Scenario.** A shop's AKS nodes use small managed OS disks, which hold container images, logs and emptyDir volumes. During a flash sale, scale-out pulls images while busy pods write lots of logs. OS disk IOPS hit the limit, the kubelet and container runtime stall, and nodes become NotReady for a short time, taking checkout pods with them. Do you move to ephemeral (temporary, local) OS disks, use a bigger or different OS disk, move logs and temporary data elsewhere, or all three? How do you prove each?

> **The idea:** Images and logs share the node's system disk. When it reaches its limit, the node itself can stall.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** each server in the cluster has one small disk that everything shares. It holds the operating system, the software being downloaded, and the logs that every app writes. In a sale, all of them write at once, and the disk reaches its speed limit. The server's own management agent freezes. The platform then decides the server is dead and takes checkout off it.

**The everyday analogy:** a town with a market has one narrow bridge. It carries delivery trucks (image downloads), rubbish trucks (logs) and the ambulance (the kubelet). On market day, the trucks queue end to end and the ambulance cannot pass. So the town is declared cut off.

On a cloud disk, the bridge width is a number you rent. So you can buy a wider bridge, build a second bridge for the rubbish, or move to the server's own road (an ephemeral disk) with no toll gate.

#### Architectural answer

**1. Root cause / core challenge**

The operating system (OS) disk has four writers and one speed limit. By default, the kubelet (the Kubernetes agent on each server) keeps on the OS disk:

- container images;
- the container runtime's data folder;
- `emptyDir` volumes (temporary pod storage);
- pod logs.

Microsoft Learn gives the default managed OS disk for a node with 1 to 7 vCPUs. It is a P10: 500 IOPS (reads and writes per second) and 100 MB/s. Premium SSDs of P20 and smaller can burst (go faster for a short time) to 3,500 IOPS and 170 MB/s. This lasts only up to 30 minutes on saved credits.

A sale lasts longer than the credits. So the disk drops to its normal speed at the worst moment.

When disk work queues, the container runtime's actions and the kubelet's status updates wait behind it. The node stops sending its heartbeat (alive signal). The node controller marks it NotReady, and the endpoints controller removes its pods from Services. The checkout pods were healthy, but their node looked dead.

**Worked example (illustrative workload):**

| Writer | Load during scale-out | Share of a P10 at 100 MB/s |
|---|---|---|
| Unpacking 3 images of 600 MB, about 1.2 GB each when unpacked | 3.6 GB written over about 40 s | 90% |
| Detailed logs, 30 pods at 1 MB/s | 30 MB/s, many small writes | 30% |
| Total | | 120%, so queues and freezes |

**How to prove it:**

- On the node pool's scale set, chart OS disk IOPS and bandwidth used percentage, queue depth and burst credits (check the exact metric names).
- Match them with `NodeNotReady` events.
- On the node, `iostat` shows the wait time (await) rising while the kubelet logs slow runtime calls.

**2. Production architectural fix**

Do all three, in this order.

1. **Today: write less.**
   - Lower the log level from debug to info for the sale, and keep only a sample of logs from busy paths.
   - Limit container log files with the kubelet's `containerLogMaxSize` and `containerLogMaxFiles`.
   - Give every `emptyDir` a `sizeLimit`.
   - Set `ephemeral-storage` (temporary disk space) requests and limits. Then the kubelet removes one runaway pod instead of the whole node failing.
2. **This sprint: ephemeral OS disks on a new node pool.**
   - Microsoft Learn says ephemeral OS disks live on the physical server itself. They have lower read and write delay and faster scaling, and Learn advises them whenever possible.
   - They are not managed disks, so the P10 limit does not apply. The VM size's local storage limits apply.
   - You cannot change the OS disk type or size after a pool is created. So add a new pool with a VM size whose cache or temporary storage can hold the OS disk.
   - Then cordon (stop new pods) and drain (move pods off) the old pool.
3. **Separate the heavy writers.**
   - The pool's kubelet disk type can be `OS` or `Temporary`. `Temporary` puts `emptyDir`, the runtime data folder and kubelet temporary storage on the VM's temporary disk (check the current docs for support status and limits).
   - Workloads with much temporary data use ephemeral NVMe data disks through Azure Container Storage.
   - Apps write logs to standard output only, never to files on `emptyDir`.
4. **If you must keep managed disks,** size them for speed, not space. The AKS default for nodes with 16 to 63 vCPUs is a P20 (2,300 IOPS). Microsoft Learn advises at least 512 GB when ephemeral OS disks cannot be used.
5. **Guardrails.** Alert when OS disk use stays above 80% for five minutes. Run a sale practice that combines scale-out, image downloads and peak logging for more than 30 minutes, so burst credits run out in the test.

**Proving each change:** run the same practice on three pools: old managed P10, ephemeral OS, and ephemeral OS plus log limits. Compare pod start time, disk queue depth, NotReady count and checkout p99.

**3. Key trade-offs**

| Option | Gain | Cost or limit |
|---|---|---|
| Log limits and sampling | Immediate and free | Less detail during incidents |
| Ephemeral OS disk | No managed disk IOPS limit, and faster scaling | Needs a VM size with enough local storage. Data is lost when the server is rebuilt. |
| `Temporary` kubelet disk | Separates pod disk work from the OS | The temporary disk size limits images and temporary data |
| Bigger managed OS disk | Simple | You pay for space to get IOPS, and there is still a limit |

**Where this stops working:** the limit may be the VM size's own storage speed, or the CPU time spent unpacking layers. Then no disk choice helps. Move to a larger VM size or make the images smaller.

**Edge cases and exceptions:**

- **Silent use of a managed disk.** The VM size's temporary storage may be smaller than the OS disk size. If you did not ask for ephemeral explicitly, Microsoft Learn says AKS uses a managed disk. Check the pool's OS disk type after you create it.
- **Two features on one device.** If the ephemeral OS disk is on the temporary disk, `Temporary` kubelet storage shares the same device, and you separate nothing. Choose an OS disk placed on NVMe, or do not use `Temporary`.
- **Limits can still remove pods.** A talkative checkout pod that passes its `ephemeral-storage` limit in a sale is removed. Set limits from peak measurements, not averages.

#### Follow-up question and quick answer

> **Follow-up:** Why did checkout pods disappear when they were not the ones writing a lot?
>
> **Quick answer:** Being ready depends on the node as well as the pod. When the node became NotReady, every pod on it was removed from the Service's list. After the not-ready waiting time, it would also have been evicted. The disk competition became a shared problem. That is why the fix separates disk work instead of tuning checkout.

> 🔗 **Go deeper:** [Q115. Slow node start-up meets a flash-sale drop](#perf-m03/h-q115-slow-node-start-up-meets-a-flash-sale-drop) · [Ch 3 · Storage accounts and disks](#azs-storage)

> **Mini-challenge:** *(Solution Architect)* A bank's fraud scoring image is 2.4 GB compressed, with the model inside, and unpacks to about 4.8 GB. It runs on AKS nodes with 4 vCPUs and the default managed OS disk. Busy pods there also write about 15 MB a second of logs. The month-end scaling plan assumes a pod on a new node is Ready in 30 seconds. With a 200 MB/s download rate (illustrative), predict the real start time, and say what you would change.

<details><summary>Answer</summary>

The default OS disk for 1 to 7 vCPUs is a P10: 100 MB/s, going up to 170 MB/s for up to 30 minutes ([Q252](#perf-m05/h-q252-node-os-disk-throttling-stalls-kubelet-in-a-sale)).

- Download: 2,400 ÷ 200 = **12 s**.
- Unpack, best case with bursting, after logs: 4,800 ÷ (170 − 15) ≈ **31 s**.
- Unpack after credits run out: 4,800 ÷ (100 − 15) ≈ **56 s**.

That is 43 to 68 seconds before the node joins or the model warms up. So the plan's 30 seconds was never possible ([Q248](#perf-m05/h-q248-start-time-standard-for-400-retail-container-images)). The disk queue can also stall the kubelet and make the node NotReady.

Make the image smaller first:

- Move the model to Blob Storage with a cache on each node, and get the image under a few hundred MB.
- Put new pools on ephemeral OS disks.
- Limit container logs.
- Download images in advance on month-end pools.
- Mark pods ready after warm-up, not when the port opens ([Q249](#perf-m05/h-q249-fresh-ranking-pods-take-full-traffic-cold)).
- Size spare capacity from the measured p90 start time.

</details>

## Search and vector retrieval performance (Q253–Q260)

### Q253. Search units for an eightfold sale query peak

> **Scenario.** A fashion shop's Azure AI Search S1 service has 3 replicas and 6 partitions. This is because it was created in 2022, when S1 partitions held 25 GB, and its index is 140 GB. Black Friday needs about eight times normal query throughput, and the plan is 12 replicas. S1 allows at most 36 search units, so that plan cannot fit. What are the real options, including a new service with newer, larger partitions? How do you first prove queries per second per replica?

> **The idea:** Search capacity depends on copies of the index multiplied by its parts. Measure what one copy can do before buying more.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the shop's search engine is split into six parts only because it was bought when each part was small. To get ready for Black Friday, you must copy all six parts many times, and the service tier has a firm limit on the total. The way out is to put the index into fewer, bigger parts, and then copy those.

**The everyday analogy:** a ferry has 36 car spaces. Your one truck needs six spaces because it was built as six trailers when trailers were short. For the holiday rush you want twelve trucks on board, which is 72 spaces. If you put the load on one long modern trailer, twelve trucks need only twelve spaces.

The comparison fails in one way. Twelve trucks do not always carry twelve times the load here. Search copies do not scale perfectly, so you must measure what each one can do.

#### Architectural answer

**1. Root cause / core challenge**

A search unit (SU) is the unit you pay for. Search units = replicas (copies) × partitions (parts of the index).

- Today: 3 × 6 = 18 SU.
- The plan: 12 × 6 = 72 SU. That is double the S1 maximum of 36 given by Microsoft Learn.
- With six partitions, the most you can run is 36 / 6 = 6 replicas.

The six partitions are left over from the past. Microsoft Learn's partition table shows S1 at 25 GB per partition for services created before 3 April 2024, and 160 GB for newer services in most regions. With new partitions, the 140 GB index fits in one.

There is a second, less obvious problem: **do 12 replicas even give eight times the work?** Suppose three replicas are near their limit today. Then eight times needs 24 replicas, and no Standard tier allows more than 12. Microsoft Learn also says that adding replicas does not scale in a perfectly straight line.

**Worked example (illustrative normal peak of 400 QPS, queries per second):**

| Measured maximum QPS per replica at the p95 target | Replicas for 3,200 QPS | Fits in 12? |
|---|---|---|
| 300 | 11 | Yes. 12 give 3,600 QPS, about 12% spare. |
| 200 | 16 | No, so you need caching or a second service |

**2. Production architectural fix**

1. **First, prove QPS per replica (week 1).**
   - Build a test service with the same tier and layout.
   - Load the index.
   - Replay a sample of the real production query log. Use an open-loop load tool, which sends requests at a fixed rate, so slow answers do not slow the test.
   - Increase load with 1, 2 and 4 replicas until p95 misses the target, or 503 or 429 errors appear.
   - Keep the real mix of queries: facets (filter counts), filters, sorting and paging all cost differently.
2. **Upgrade the current service in place, if it qualifies.**
   - Microsoft Learn's upgrade moves services created before 3 April 2024, in a high-capacity region, to the larger partitions at the same price.
   - It cannot be undone and can take several hours.
   - The service stays available with two or more replicas.
   - Then reduce partitions from 6 to 2. 140 GB on 320 GB leaves room to grow, and 12 × 2 = 24 SU fits under 36.
3. **Or change tier in place.** Microsoft Learn supports switching between Basic and S1 to S3. S2 has larger partitions and, according to Learn, generally more throughput and less delay at a higher SU price. Compare cost per 1,000 queries at the target p95, not price per SU.
4. **Or create a new service** if the old one cannot be upgraded. Some services created before 2019 cannot, and a few regions lack the larger partitions. Build the index again and switch with a configuration change.
5. **Reduce demand.**
   - Cache category and list queries in the app or at the edge for 30 to 60 seconds. On Black Friday, a few hundred queries are most of the traffic.
   - Remove `filterable` and `facetable` settings you do not need. Microsoft Learn says they can make storage four times bigger.
6. **Finish two weeks early.** Scaling takes minutes to hours and cannot be cancelled.

**3. Key trade-offs**

- **Do fewer partitions make wide queries slower?** Microsoft Learn says extra partitions help queries that match many documents, and large facet counts, by working side by side. Going from 6 to 2 can raise their delay. The load test must include them.
- **The upgrade cannot be undone.** Microsoft Learn documents only storage and vector gains, so do not count on faster processors.
- **S2 costs more per SU** but may need fewer.
- **Caching** makes price and stock labels a little old.

**Where this stops working:** the measured peak may need more than 12 replicas can give. Then no single service fits. Run two services with the application choosing between them. This doubles the indexing work and gives two indexes to keep the same.

**Edge cases and exceptions:**

- **A failed upgrade the week before.** Microsoft Learn says a failed upgrade returns the service to its original state. That leaves you on 25 GB partitions with no time left. Upgrade a month early.
- **Result order can differ between copies.** Microsoft Learn says adding replicas or partitions can change the result order a little. Shop teams who compare screenshots will notice, so warn them.
- **Regions without large partitions.** A few regions, such as Spain Central, still have the old limits. Check before you promise the upgrade path.

#### Follow-up question and quick answer

> **Follow-up:** Why not skip the load test and just buy the maximum of 36 SU?
>
> **Quick answer:** Because 36 SU with six partitions is still only 6 replicas. And you do not know if 6, or even 12, can do eight times the load. The test decides both the layout and how big the gap is that caching must close.

> 🔗 **Go deeper:** [Foundry IQ (Azure AI Search)](#azs-ai-data/h-foundry-iq-azure-ai-search) · [Q72. Hedging search requests against a 900 ms tail](#perf-m02/h-q72-hedging-search-requests-against-a-900-ms-tail)

### Q254. Twenty-two facets push category search to 900 ms

> **Scenario.** An electronics marketplace's category pages send each search with 22 facets (filters with counts). These include brand, seller and colour fields with tens of thousands of different values. Category search p95 is 900 ms against a 250 ms target. Profiling shows that counting facets takes most of the time, especially for wide queries that match millions of products. Do you remove or delay facets, limit facet counts, calculate counts for top categories in advance or change the index design? How do you measure the effect on sales?

> **The idea:** Each filter count is calculated for every search. Ask only for the counts the page really shows.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** a shopper opens a category page. Before it shows a single result, the search engine counts products in 22 different ways (by brand, seller, colour and so on). On wide categories it counts millions of products, so the page takes almost a second. Most shoppers only ever look at a few of those filters.

**The everyday analogy:** a supermarket checkout worker also counts the items in every trolley. They count by brand, colour, country of origin and 19 other headings, for a survey nobody reads. Small baskets are fine. A large family's trolley holds up the whole queue.

The comparison fails in one way. The search engine can count different shelves at the same time. So adding more counters (partitions) helps with a big trolley, which a shop survey would not allow.

#### Architectural answer

**1. Root cause / core challenge**

A facet is a list of filter options with a count for each, such as "Brand X (12)". The engine calculates facets for each query, over all documents that the query matched, for every facet field asked for.

The cost grows with matches × facet fields, and with the number of different values in each field.

Microsoft Learn's performance tips name these:

- Every facet adds a counting step (aggregation).
- Higher `count` values add work.
- Facetable fields with very many different values (high cardinality) use a lot of resources.

**Worked example (illustrative match counts):**

| Query | Matches | Facet fields | Values to count |
|---|---|---|---|
| "laptops" category | 3,000,000 | 22 | about 66 million |
| "usb-c 65w charger" | 5,000 | 22 | about 110,000 |

Wide queries do 600 times more facet work, so they cause the slow p95. Brand, seller and colour, with tens of thousands of values each, are the worst. The engine must keep a counter for every value it finds. Each shard (index part) reports its own top values before the results are joined.

**How to prove it:**

- Replay the category query log three ways: with all 22 facets, with none, and adding one facet at a time. The differences give the cost of each facet.
- Split p95 by number of matches, to confirm that wide queries cause the slow end.

**2. Production architectural fix**

1. **Ask only for what the page shows.** Ask the product team which facets are visible without scrolling, usually about six. The main query asks for those. The rest load in a second, separate request when the shopper opens "more filters". This takes 16 facets off the critical path (what the user waits for).
2. **Set `count` to the number shown.** Microsoft Learn's default is 10. Avoid `count:0` (no limit) and very large counts, except where exact counts matter. Learn says accuracy across shards costs delay.
3. **Redesign facets with very many values.**
   - **Colour:** add a `colourFamily` field with about 15 standard values for faceting. Keep the original colour for display.
   - **Seller:** replace the facet with a seller search box that suggests names as you type, and then filters. Nobody scrolls through 20,000 sellers.
   - **Brand:** show only the top brands for the category, with a search box for the rest.
   - Set `facetable: false` on fields you never use as facets. The REST API makes text fields facetable by default.
4. **Calculate top categories in advance.** A category page with no search text and no filters gives the same facet block to everyone. Cache it for each category for a few minutes, and refresh it from the indexing process. Do the same for single-filter views in the top categories.
5. **Then add capacity if still needed.** Microsoft Learn says extra partitions help queries with many matches and large facet counts, by working side by side. Add replicas for more queries per second.

```json
// shape only - check the current docs
{
  "search": "*",
  "filter": "categoryId eq 'laptops'",
  "facets": ["brand,count:8", "colourFamily,count:12",
             "priceBand,values:200|500|1000", "rating",
             "screenSize,count:6", "inStock"],
  "top": 24
}
```

**Measuring the effect on sales (conversion, the share of visits that lead to a purchase):**

- Run an A/B test (old and new side by side) on category traffic.
- Main measure: conversion from category search.
- Other measures: filter use, share of searches with no results, searches the user leaves, and money per session.
- Safety limit: p95.
- Report by how wide the category is, because the gains are mostly in wide categories.
- Check if shoppers who used a delayed facet buy less. That shows which facets to move back.

**3. Key trade-offs**

- **Delayed facets** arrive a few hundred milliseconds later and can move the page layout. Keep their space free.
- **Lower counts** hide rare values and can make counts only approximate.
- **Counts calculated in advance** become old between refreshes. Stock filters need a short life.
- **New fields** such as `colourFamily` mean a schema (field design) change and building the index again.

**Where this stops working:** in some markets, the rare-value facet is the main way people shop (for example, business buyers who filter by seller and part standard). There, delaying it loses sales. Serve those counts from a separate store of ready-made totals, updated by the catalogue process.

**Edge cases and exceptions:**

- **Counts that do not add up.** Microsoft Learn explains that each shard reports its own top values. So a value can be counted too low when `count` is below the number of different values. Shoppers who see "Brand X (12)" and then 15 results will complain. Mark counts as approximate, or raise `count` for small fields only.
- **Too many cache keys.** Caching every filter combination creates millions of keys that are rarely used again. Cache only the views with no filter or one filter.
- **List fields count twice.** A product tagged with two colours is counted in both groups, so totals are more than the number of results. This is expected. Do not "fix" it on the screen.

#### Follow-up question and quick answer

> **Follow-up:** The shop team insists that all 22 facets must show when the page loads, for search ranking (SEO) and discovery. What do you offer?
>
> **Quick answer:** Calculate the full facet block in advance for each category's first page with no filters, and serve it from cache. Search crawlers and first views see all 22 at no query cost. Live queries after a filter or search ask only for the six visible ones.

> 🔗 **Go deeper:** [Part B: search, and the inverted index](#sd-data-pipelines/h-part-b-search-and-the-inverted-index) · [Q239. Self-managed search nodes saturate disk on segment merges](#perf-m05/h-q239-self-managed-search-nodes-saturate-disk-on-segment-merges)

### Q255. Post indexing at 30,000 a second slows search

> **Scenario.** A social network sends about 30,000 new or edited posts a second, plus deletions, into its search index in batches of 1,000 documents. Users expect to find a post within 5 seconds. During big news events, indexing and queries compete on the same replicas. Search p99 rises from 120 ms to 1.5 s, and indexing falls 4 minutes behind. How do you balance fresh results against query speed with batching, partitioning, giving deletes priority or separate index tiers?

> **The idea:** Adding documents and answering searches use the same machines. Separate the newest data and decide what goes first.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** when big news arrives, millions of people post and search at the same moment. The search engine must file new posts and answer searches with the same machines, so both become slow. Searches take more than a second, and new posts take minutes to appear. Deleted posts can also still be found for minutes, which is a safety problem.

**The everyday analogy:** in a newspaper library, the same librarians put new papers on the shelves and fetch old cuttings for reporters. On election night the delivery truck never stops, the carts of papers block the walkways, and every reporter waits.

The comparison helps in one way. A search index can keep today's papers on a small separate desk by the door and old ones on the main shelves. Then filing today's news never touches the old shelves.

#### Architectural answer

**1. Root cause / core challenge**

Indexing means adding documents to the search index. At 30,000 documents a second in batches of 1,000, the engine takes 30 indexing requests a second. Each one causes new segments (small index files) to be merged into a large index. Three things collide:

- **Every replica (copy) indexes every document.** Replicas copy the whole index. So adding replicas adds query capacity but not indexing capacity per replica. In engines that index on every replica, each one does the full 30,000 a second.
- **No priority between the two kinds of work.** Microsoft Learn says Azure AI Search runs neither indexing nor queries in the background. The service does not put one before the other. Self-managed engines act the same way unless you separate the roles.
- **Merging large indexes is costly.** Writes to a large index start merges that compete with queries for CPU, memory and disk.

**The maths of the delay:**

- 4 minutes behind at 30,000 a second is a queue of about 7.2 million documents.
- To clear it in 2 minutes while new posts keep arriving, the engine needs 30,000 + 7,200,000 / 120 = 90,000 documents a second.
- That is three times the normal rate, during the event that already broke it.

You cannot catch up by pushing harder. You must choose what goes first.

**How to prove it:**

- Write a test post (canary) every second and search for it until it is found. The time gap is your freshness measure (SLI, service level indicator).
- Chart it against query p99 and indexing requests per second.
- If p99 rises with the indexing rate while the query rate stays the same, you have proved the competition.

**2. Production architectural fix**

1. **Split the index by age.**
   - A small **hot index** holds the last 24 hours and takes all new posts and edits.
   - A large **archive index** receives posts older than a day, moved in bulk outside peak times.
   - Queries go to both at the same time, and the results are joined.
   - Merges in the hot index are cheap because it is small. The archive is hardly written during the day.
2. **Give the hot tier its own capacity.** Use a separate service or set of nodes, sized for the write rate. Then a news peak cannot take the archive's query capacity. Where the engine allows it, separate indexing nodes from query nodes. For example, writers build segments and readers copy them (check your engine's docs).
3. **Set priority with three lanes in the queue before the indexer:**
   - **Deletes and takedowns first,** with a 5-second target (SLO). Until the index applies a delete, a filter at query time removes deleted IDs. It uses a fast list (a cache of the last hour's deletes). A marker for a deleted item is called a tombstone.
   - **New posts second,** with a 5-second target.
   - **Edits last.** Combine several edits of one post within the time window into one write (the latest version wins). Let edits wait during big events.
4. **Adaptive batching.** Keep batches at 1,000 documents. That is the Azure AI Search maximum per batch given by Microsoft Learn, inside a 16 MB request. But control how many batches run at the same time with a feedback loop. When query p99 passes a limit, the indexer sends fewer batches at once, and the lower lanes wait.
5. **Partition for write speed.** More partitions spread indexing over more computers. Size the hot tier's partitions for peak writes.

```mermaid
flowchart LR
  P["Post events"] --> Q["Priority queue<br/>3 lanes"]
  Q -->|"deletes"| T["Tombstone set"]
  Q --> H["Hot index<br/>last 24 h"]
  H -->|"nightly move"| A["Archive index"]
  U["Search query"] --> M["Query merger"]
  M --> H
  M --> A
  T --> M
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hot and archive tiers | Writes are separated from the big index | Two queries for each search, a joining step and a daily move job |
| Priority lanes | Deletes and new posts meet the target | Edits can be minutes late during events |
| Tombstone filter | Deleted posts disappear in seconds | One more store on the query path |
| Adaptive concurrency | Protects query p99 | Freshness now changes, by design |

**Where this stops working:** users may expect edits and engagement signals (likes, counts) to affect ranking at once. Then combining and delaying edits fails. Move fast-changing signals out of the index into a separate store, joined at query time.

**Edge cases and exceptions:**

- **Scores do not combine well.** BM25 (the text ranking score) from two indexes of very different sizes cannot be compared. So a simple join puts hot posts too high. Join by position in each list (for example reciprocal rank fusion) or add a clear boost for new posts.
- **A post edited during the nightly move** can end up in both tiers or neither. Make the move safe to repeat by using versions, and remove doubles by post ID when joining results.
- **Delete before create.** A delete that arrives out of order, before the post is indexed, is lost, and the post appears later. Keep tombstones longer than the worst indexing delay, and check them at indexing time too.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add replicas until query p99 recovers?
>
> **Quick answer:** Each new replica must also index all 30,000 documents a second. So it arrives already busy, and total indexing work grows with the number of replicas. It gives a little query capacity at a high price and does nothing for freshness. Separating writes in a small hot tier fixes the cause.

> 🔗 **Go deeper:** [Pushing changes from the outbox to the index](#sd-data-pipelines/h-pushing-changes-from-the-outbox-to-the-index) · [Q239. Self-managed search nodes saturate disk on segment merges](#perf-m05/h-q239-self-managed-search-nodes-saturate-disk-on-segment-merges)

### Q256. Semantic ranker queue rejects month-end help queries

> **Scenario.** A retail bank's help search runs on an Azure AI Search S1 service with 2 search units and the semantic ranker (a second, smarter ordering step). Learn documents 3 semantic requests at once and a queue of 6 per S1 search unit. At month-end, queries reach 120 a second, each reranking for about 400 ms, and 30% fail with throttling. Work out how many requests run at once, then choose between more search units, reranking fewer queries, caching popular answers or making reranking faster.

> **The idea:** A limited service can handle only a few requests at once, and the rest queue. Send it fewer queries or add capacity.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** at month-end, many customers search the bank's help pages at once. Each search goes through an extra "smart ranking" step that has only a few places. When the places and the waiting room are full, customers get an error instead of an answer. Many of them then phone the call centre.

**The everyday analogy:** a bank branch has six counters and twelve chairs in the waiting area. Each customer takes 0.4 minutes at a counter, but 120 arrive each minute. When the chairs are full, the guard sends people away at the door.

The comparison fails in one way. The counters themselves become slower when the whole region is busy, because the ranker's capacity is shared by the region. So even a bigger branch can serve fewer people per counter on the worst day.

#### Architectural answer

**1. Root cause / core challenge**

The semantic ranker is an AI step that puts the best search results first (reranking). Concurrency means requests being handled at the same time.

Microsoft Learn's limits agree with the question. On S1, the semantic ranker allows 3 requests at once and a queue of 6 **for each search unit** (SU, the unit you pay for). So 2 SU give 6 running and 12 waiting. A queue takes in short bursts. It adds no throughput.

**Little's law:** needed concurrency = arrival rate × service time = 120 × 0.4 = **48 rerankings at the same time**.

**Capacity today:** 6 places ÷ 0.4 s = **15 queries a second**. At a steady 120 a second, about 105 a second would be refused. That is close to 88%, not 30%.

So the numbers do not fit the documented limits. Say this aloud before you buy capacity. Likely reasons, in order:

1. Not every query uses semantic ranking. Microsoft Learn says requests with an empty search text are not charged for semantic ranking.
2. Client retries succeed on the second try and hide failures.
3. The 400 ms includes waiting in the queue.
4. Support has raised the service's limit.

**First measure the share of semantic queries and the real reranking time.** The fix depends on them.

**Units needed if all 120 a second are semantic:**

- 48 ÷ 3 per SU = **16 SU on S1**.
- But Microsoft Learn limits a Standard service to 12 replicas (copies). Getting 16 SU needs partitions (index parts) that you do not need for storage (for example 8 replicas × 2 partitions).
- Or use S2, where each SU gives 4 at once: 48 ÷ 4 = 12 SU, with nothing spare.

Microsoft Learn also says ranker throughput depends on regional capacity.

**2. Production architectural fix**

First reduce demand. Then size capacity for what is left.

1. **Rank fewer queries.** Some queries only find a page ("reset PIN", "sort code", "statement download"). They need no reranker. Send them to keyword search plus hand-picked best answers. Rerank only natural questions of three or more words.
2. **Cache popular answers.** Month-end help searches repeat a lot. Cache the reranked result for the cleaned-up query text for 10 to 30 minutes. Include the content version in the key, so publishing an article removes old results.
3. **Reduce reranking time.** Microsoft Learn says only the top 50 results are reranked. The input text is built from the title, keywords and content fields set in the semantic configuration. Point it at short, important fields (title, summary), not whole articles. Filter out unrelated content types before ranking.
4. **Then size capacity with spare room.**

**Worked example (illustrative split, with reranking time cut to 0.35 s by step 3):**

| Step | Semantic queries a second | Concurrency at 0.35 s |
|---|---|---|
| All traffic | 120 | 42 |
| After 40% cache hits | 72 | 25 |
| After sending 30% page-finding queries elsewhere | 50 | 18 |

18 at once ÷ 3 per SU = 6 SU. Add 30% spare: **8 SU**, for example 8 replicas × 1 partition. That gives 24 places and a queue of 48.

5. **Fail gently.** When a request is throttled (refused as too many), return keyword results at once instead of an error. Retry once at most, with a random delay. Count these fallbacks as a measure (SLI).
6. **Plan for month-end.** Add replicas the day before (scaling can take minutes to hours). Ask support for a higher limit in advance. Microsoft Learn says you can.

**3. Key trade-offs**

- **Query routing** may give a poorly ranked answer to a question that looked like a page search. Review the most wrongly routed queries every month.
- **Caching** can show old answers after a policy change, unless publishing clears the cache.
- **Shorter semantic fields** can make results less relevant for long articles. Check with a set of queries that people have scored.
- **Extra SU** cost money all month for a few days of peak, unless you scale on a timetable.

**Where this stops working:** most month-end traffic may be truly unique, long natural questions. Then caching and routing remove little, and you need the full concurrency. Use S2 or a second service, plus a limit raised by support.

**Edge cases and exceptions:**

- **Retry storms.** If the web app retries at fixed intervals, a 30% refusal rate becomes even more load. Use limited retries with random delays, and a retry budget per request.
- **Empty searches are free.** Microsoft Learn says `search=*` with `queryType=semantic` is not charged. A screen that sends an empty semantic query on page load raises traffic numbers but not ranker use. Do not size for it.
- **Personal answers cannot be shared.** If results depend on the customer's products, put the customer group in the cache key, never the customer ID.

#### Follow-up question and quick answer

> **Follow-up:** Would adding partitions really help, when partitions are for storage?
>
> **Quick answer:** For the ranker, yes. The limit is per search unit, and a partition adds units just like a replica. But a partition costs the same as a replica and adds no query throughput or availability for the main index. So add replicas first, and use partitions only to get past the limit of 12 replicas.

> 🔗 **Go deeper:** [Q339. Cup-final fan-out hits semantic ranker limits](#sa-m07/h-q339-cup-final-fan-out-hits-semantic-ranker-limits) · [The semantic ranker: the expert second opinion](#azure-rag-search/h-the-semantic-ranker-the-expert-second-opinion)

### Q257. Query embedding call doubles search latency

> **Scenario.** A video-sharing app added meaning-based search. It turns every query into an embedding (a list of numbers) with a hosted model, then runs a hybrid search by meaning and keywords. The embedding call adds 110 ms at p50 and 450 ms at p99 when the region is busy. So search p99 rises from 300 ms to 800 ms, and results for very short queries barely improve. Do you cache query embeddings, use a smaller model near the index, skip vectors for some queries or add them later in the background? How do you prove results stay relevant?

> **The idea:** A step that runs before the search adds its full delay. Skip it or cache it where it adds little value.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** before it searches, the app now sends every search phrase to a separate AI service that turns it into numbers, and waits for the answer. This extra step usually takes a tenth of a second, but on busy days almost half a second. So slow searches became much slower. For searches of one or two words, the step hardly changes the results.

**The everyday analogy:** a taxi driver phones head office for map coordinates before every trip, even when the passenger says "the station". On quiet days the call takes seconds. At the busy time, the driver waits on hold.

The comparison shows a limit. The driver could remember yesterday's coordinates for "the station" for ever. Stored embeddings are valid only while the model stays the same. Change the model and every stored answer is wrong at once.

#### Architectural answer

**1. Root cause / core challenge**

An embedding is a list of numbers (a vector) that represents the meaning of a text. Vector search finds items with similar numbers. Hybrid search combines it with normal keyword search.

The embedding call is **in series** on the critical path (the steps the user waits for). Nothing else can start until the vector arrives. Steps in series add their delays for each request.

Their slow ends add up when both are slow together. Here they are linked: load in the region slows the hosted model at the same times that search traffic peaks. That is how 300 ms becomes 800 ms.

**Worked example:**

- At p50 (the middle request), the call adds 110 ms to every search.
- At p99, 450 ms of the 500 ms rise comes from the embedding call.
- The other 50 ms is the extra vector search and joining the results.

Two more facts shape the answer:

- **Short queries carry little meaning for a vector to use.** "cats", a creator's account name or a hashtag are word lookups. Keyword search already finds them. This matches the "hardly improve" finding.
- **"Embed asynchronously" (without waiting) does not work for queries.** You can embed *documents* later, at upload. A query's vector is needed before you can search with it. Integrated vectorizers, which embed inside the search service, only move the call. They do not remove it.

**How to prove it:** record trace steps for embed, keyword search, vector search and joining. Split p99 and result quality (relevance) by query length (1, 2, 3 to 5, over 5 tokens). A token is about a word.

**2. Production architectural fix**

1. **Choose by type of query.** One-token queries, account names (`@name`), hashtags and exact titles use keyword search only. Queries of three or more tokens use hybrid. Two-token queries go where the testing says.
2. **Cache query embeddings.** A few search queries are very popular. Clean up the text (upper or lower case, spaces, Unicode characters). Then use `modelVersion + dimensions + text` as the key. A shared cache with a long life is fine, because the vector for one text and model never changes.
3. **Run both searches side by side with a time limit.**
   - Start the keyword search at once.
   - Wait for the embedding up to a limit (say 80 ms, illustrative).
   - If it misses the limit, return keyword results and record a "vector skipped" event.
   - Late vectors still fill the cache for next time.
4. **Consider a smaller model near the index.**
   - A small model hosted in the same region (for example on AKS) removes the regional queue.
   - Azure AI Search, per Microsoft Learn, supports shortened vectors for text-embedding-3 models (Matryoshka style). It also supports scalar and binary quantisation (storing numbers more compactly) with rescoring. These reduce index memory and vector search time.
   - But a *different* model means you must embed all documents again, because query and document vectors must come from the same model.
5. **Protect the dependency.** Add a timeout, a circuit breaker (stop calling for a short time after failures) and a limit per region on the embedding service. Then a slow provider makes search use keywords only, instead of breaking it.

```csharp
// shape only - check the current docs
var keyword = search.KeywordAsync(q, ct);
var vec = embedCache.TryGet(key, out var v) ? Task.FromResult(v)
        : embedder.EmbedAsync(q, ct);
var winner = await Task.WhenAny(vec, Task.Delay(80, ct));
var results = winner == vec
    ? await search.HybridAsync(q, await vec, ct)
    : await keyword;                     // deadline missed
```

**Proving that relevance is kept:**

- Build a scored set (judged set) of a few thousand real queries for each length group.
- Track NDCG@10 (a quality score for the top 10 results) offline for each change.
- Online, run an A/B test (old and new side by side) with search success measures. Use clicks on the first results, watch time from search, how often users rewrite the query, and how often nobody clicks.
- Report by length group. A gain for long queries can hide a loss for short ones.

**3. Key trade-offs**

| Option | Speed gain | Risk |
|---|---|---|
| Send short queries to keyword search | Removes the call for many queries | Misses the rare short query where meaning matters |
| Embedding cache | Removes the call on cache hits | A model change makes the whole cache invalid |
| Time limit with backup | Limits the slow end | Some queries lose vectors without anyone seeing |
| Smaller local model | Removes the regional queue | All documents must be embedded again, and you run the model |

**Where this stops working:** most queries may be long and unique, such as a full description of a video clip. Then the cache hit rate falls and routing removes little. Then the call itself must be faster: use a local model or your own dedicated capacity.

**Edge cases and exceptions:**

- **A model upgrade on a normal weekday.** If the hosted model version changes, cached query vectors and document vectors no longer match. Fix the model version, put it in the cache key, and embed all documents again before you switch.
- **Spelling mistakes and slang.** Text clean-up cannot join "lofi beats" and "lo-fi beats", so the cache splits them. Consider spelling correction before the cache lookup.
- **The backup hides a provider outage.** If the time limit triggers on 100% of queries, users still get results and nobody is called. Alert on the vector-skipped rate.

#### Follow-up question and quick answer

> **Follow-up:** The product team wants vectors on every query because "semantic is the future". How do you decide about two-token queries?
>
> **Quick answer:** By evidence for each group. If the scored set and the A/B test show no gain for two-token queries, keyword only wins on speed and cost. Look again when the model or the type of content changes.

> 🔗 **Go deeper:** [The Matryoshka idea](#azure-embeddings/h-the-matryoshka-idea) · [Q72. Hedging search requests against a 900 ms tail](#perf-m02/h-q72-hedging-search-requests-against-a-900-ms-tail)

### Q258. Fourteen search engines across one banking group

> **Scenario.** A banking group runs 14 search systems, including its own Elasticsearch and Solr clusters and several Azure AI Search services, owned by different business lines. Together they cost about four million a year, and three caused outages at peak hours last year, while each team says its speed needs are special. How do you judge merging onto fewer platforms, define speed and separation levels, and decide what stays separate for legal or speed reasons?

> **The idea:** Each separate search system keeps its own spare capacity and experts. Merge where needs match, and prove any exceptions.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** different parts of the bank have each built their own search engine, on three different technologies. Together they cost a lot. Three of them failed at busy times last year, and every team says its needs are special. The job is to find which needs really are special, put the rest on a few well-run platforms, and keep apart only what rules or physics require.

**The everyday analogy:** a city has 14 private bus companies on routes that overlap, each with its own garage, mechanics and timetable. Three failed at rush hour last year. A transport office would put most routes with a few companies that share garages. It would keep the airport express and the cash van separate.

The comparison fails in one way. Buses on the same road do not slow each other much. Search jobs that share one service compete for the same CPU and memory. So "sharing a garage" in search really affects speed.

#### Architectural answer

**1. Root cause / core challenge**

Fourteen deployments mean fourteen sets of spare peak capacity, upgrade plans and on-call teams. Each is sized for its own peak, so most capacity is idle most of the time. The self-managed clusters also need rare specialists.

Peak-hour outages in such setups usually come from capacity, segment merges (joining index files) or upgrades done by a team that does them only twice a year.

**Worked example (illustrative):**

- Four million across 14 deployments is about 285,000 each per year on average.
- The more useful number is cost per 1,000 queries at peak p95.
- In split setups, this often differs ten times between deployments doing similar work.

That difference, not the total, shows where combining saves money.

"Special speed needs" is a claim, so test it. Most search work falls into four or five types:

- customer product or help search;
- internal document search with security trimming (users see only what they may);
- finding text for AI assistants (retrieval);
- compliance and legal search (e-discovery);
- log or monitoring search.

**2. Production architectural fix**

1. **Describe every deployment (months 0 to 3).** Use one form:
   - type;
   - peak queries per second (QPS);
   - p95 and p99;
   - index size;
   - update rate and freshness;
   - features used (facets, analysers, vectors, custom add-ons);
   - data sensitivity and where it must be stored;
   - owner, incidents and cost per 1,000 queries.
2. **Choose target platforms by type.** Usually two:
   - **Managed Azure AI Search** for application search, document search and AI retrieval.
   - **The group's monitoring platform** for logs. Log search is a different kind of work and should not share a product search engine.

   Special self-managed clusters stay only with a funded reason.
3. **Define levels (tiers).**

| Tier | Example | Speed target | Separation |
|---|---|---|---|
| Gold | Customer help, product search | p99 at most 250 ms (illustrative) | Own service, 3 or more replicas (copies) |
| Silver | Internal document search | p99 at most 800 ms | Shared service per business line |
| Bronze | Batch, e-discovery | Volume matters, not delay | Shared, with planned indexing times |

   Microsoft Learn's SLA (service promise) needs two replicas for queries and three for queries plus indexing. So Gold gets three. A service shares its computing power across its indexes. So **the unit of separation is the service**, and Gold work never shares one.

4. **Decide what stays separate.**
   - **Regulation:** data that must stay in one country or legal area gets a service in that region. Information barriers are rules that stop information passing between teams, for example research and trading. They get separate services and identities, not just separate indexes in one service. Rules about customer-managed encryption keys follow the data.
   - **Speed:** anything that needs delays of a few milliseconds is not search work. Move it to a key-value store.
   - **Features:** custom Solr or Elasticsearch add-ons stay until a rewrite is cheaper than running the cluster.
5. **Make teams prove "special".** Each team replays its own query log against the target tier. If the tier meets its p99 and result quality (relevance) targets, the team moves. If not, the exception is recorded with an owner and a review date.
6. **Manage and fund it.** A search platform owner runs the shared services. The architecture board approves exceptions. FinOps (the cloud cost team) charges each service. Moving is paid from a central fund and repaid from the first year's savings.

**Release plan:**

- Months 3 to 9: Silver work.
- Months 9 to 18: Gold work, each with both systems running together and a test that results are still as good.
- Then switch off the old systems.

Success measures: peak-hour incidents, p99 for each tier, cost per 1,000 queries and the number of platforms.

**3. Key trade-offs**

- **Running both systems** raises cost for 6 to 12 months before savings arrive.
- **Results change.** Different text analysers and default scoring change the order of results. Each workload must have a test set scored by people.
- **Shared services link teams.** A bad indexing job in a Silver service slows its neighbours. Set indexing times and limits.
- **Special skills** for self-managed engines fade, so the remaining exceptions become riskier to run.

**Where this stops working:** a few very large workloads may dominate (for example an e-discovery set of many terabytes). Then combining gains little, because they need their own capacity anyway. Then standardise tools, monitoring and tiers instead of the engine.

**Edge cases and exceptions:**

- **Security trimming at large scale.** Filtering documents by thousands of group IDs for each user can be the real cause of delay, not the engine. Microsoft Learn advises `search.in` for long lists of values. Test with real group sizes.
- **Licence changes during the programme.** The licence or support terms of a self-managed engine can change. Keep the exit plan and its cost in the business case.
- **Outage history follows the team.** If peak-hour outages came from untested upgrades, a new platform alone will not fix them. Require load tests before a move.

#### Follow-up question and quick answer

> **Follow-up:** The markets team says its research search must stay on its own Elasticsearch cluster because of information barriers. Is that a reason for a separate platform or a separate service?
>
> **Quick answer:** A separate service. Information barriers need separate access limits, identities and audit records. A dedicated Azure AI Search service on the same platform gives these. It is a reason not to share a service, not a reason to leave the platform standard.

> 🔗 **Go deeper:** [Q239. Self-managed search nodes saturate disk on segment merges](#perf-m05/h-q239-self-managed-search-nodes-saturate-disk-on-segment-merges) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)

### Q259. Reranking every query across 25 brands

> **Scenario.** A retail group's 25 brands share a search platform. Each brand turned on hybrid search with cross-encoder reranking (a slow, accurate second ordering) for every query. Search compute cost tripled in a year and p95 rose from 150 ms to 420 ms. A/B tests show more sales on long, descriptive queries and no change on brand or product-code queries. How do you set a group rule on when to rerank, charge brands for search cost and prove the rule pays for itself?

> **The idea:** Reranking costs more for every query and every result. Use it only where it improves what users get.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** every brand turned on the most costly kind of search for every shopper's query. Searches became almost three times slower and three times more expensive. But it only helps when shoppers describe what they want in words. When someone types a brand name or product code, the costly step adds cost and delay and sells nothing more.

**The everyday analogy:** a hospital sends every patient for a full body scan, from a possible stroke to a small splinter. Waiting times triple and the money runs out, but the splinter is treated exactly as before.

The comparison fails in one way. A search router can decide almost instantly, from the shape of the query, which queries need the "scan". It can also be tested for every type of query with an A/B test (old and new side by side), which hospital sorting cannot.

#### Architectural answer

**1. Root cause / core challenge**

Hybrid retrieval means keyword search and vector (meaning) search together. A cross-encoder is a model that reorders results (reranking). It reads the query and each candidate result together. So its cost grows with queries × candidates × text length. It runs **after** the search, in series (the user waits for it).

That explains both the cost and the 270 ms rise in p95. The value, though, is in a few queries:

- Long, descriptive queries ("waterproof hiking boots for wide feet") gain.
- Brand and product code (SKU) queries are already answered by exact matching.

**Worked example (illustrative cost split, keyword-only cost = 1.0):**

| Part | Today | With the policy |
|---|---|---|
| Keyword search | 1.0 | 1.0 |
| Vector search | 0.5 | 0.5 |
| Reranking, all queries | 1.5 | 0.375 at 25% of queries |
| Total | 3.0 | about 1.9, a 38% saving |

Suppose descriptive queries are 20% of traffic, plus 5% that are unclear. Then the policy reranks 25%. Three quarters of queries skip the reranker. So the group p95 falls towards the delay of hybrid search alone, and descriptive queries keep their gain.

**2. Production architectural fix**

1. **Set one group policy, run by the search platform as a shared query router.**
   - **No rerank:** product code patterns, exact brand or product line names, and queries of one or two tokens (words). A code pattern is a regex (a text pattern) for each brand. The names come from a word list.
   - **Rerank:** four or more tokens, or natural sentences.
   - **Middle group:** rerank only when the top search scores are close (an unclear result). Skip when one result is clearly first.
   - **Depth:** rerank the top 20 to 50 candidates, not hundreds. Measure where the gains stop.
2. **Make it the default, and allow exceptions only with evidence.** A brand may rerank more, but only with an A/B result. It must show a sales gain (conversion) for the extra query types. The brand pays for the extra calls.
3. **Charge by type of search.** Publish a price list per 1,000 searches: keyword, hybrid and reranked. Show costs to brands for one quarter (showback), then bill them (chargeback). Brands see the cost of their choices, so the platform team is not the one saying no.
4. **Know how your reranker is billed.** This is about the semantic ranker in Azure AI Search. Microsoft Learn says charges apply only to semantic queries with a search text that is not empty. So routing cuts the bill directly. A self-hosted cross-encoder costs GPU (graphics processor) seconds. Routing lets you make the GPU pool smaller.
5. **Prove it pays.**
   - Keep two comparison groups (holdouts): 5% of traffic always reranks and 5% never does. The other 90% uses the policy.
   - For each type of query, compare money per 1,000 searches and p95.
   - The policy pays if the always-rerank group shows no significant gain for each type it skips.
   - Also, total money per 1,000 searches must be at least the same while cost falls.
6. **Manage it.** The FinOps (cloud cost) forum reviews cost per 1,000 searches by brand every quarter. The search guild (expert group) owns the router rules and their tests.

**3. Key trade-offs**

- **Wrong sorting.** A descriptive query that looks like a brand query ("nike shoes for flat feet") loses reranking. Watch how often users rewrite queries, by type.
- **Comparison groups cost money and sales.** Keeping 10% of traffic outside the policy is the price of proof. Make it smaller once results are stable.
- **Billing arguments.** Small brands may see a larger bill for their size. Put a maximum on it in the first year.
- **Router complexity.** The product code formats and word lists of twenty-five brands need owners.

**Where this stops working:** the catalogue or language may make most queries descriptive (for example a marketplace where shoppers write sentences). Then the policy skips little. Then use a cheaper reranker: a smaller model, fewer candidates or shorter inputs.

**Edge cases and exceptions:**

- **Rescue when there are no results.** A product code query with no results may be a typing error or a stopped product. Then rerank hybrid results instead of showing an empty page.
- **Seasonal change.** The gift season brings more descriptive queries ("present for a 10-year-old who likes science"). So the reranked share and the bill rise. Budget for it and check the depth again.
- **Rules drifting apart by brand.** If each brand edits its own rules, the group cannot compare them. Keep all rules in one code store with tests and review.

#### Follow-up question and quick answer

> **Follow-up:** A brand director shows a 0.4% sales gain from reranking everything. Do you allow it?
>
> **Quick answer:** Yes, if they pay for it and the gain is still there when split by query type. Usually the whole gain comes from descriptive queries, which the policy already reranks. The rest is cost with no return.

> 🔗 **Go deeper:** [Q774. Rerank depth, skips and payback](#sa-m16/h-q774-rerank-depth-skips-and-payback) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q260. Replicating a two-billion-vector index to five regions

> **Scenario.** A social network's content recommendation search runs on an index of 2 billion vectors in one European region. Users in Asia and the Americas see 180 to 250 ms of extra delay on every recommendation call. The whole ranking budget is 100 ms. Full copies in five regions would multiply index memory and rebuild cost by five, and some EU content has residency rules. Do you copy everything, copy a popular part, cache results or route by region, and how do you justify the cost?

> **The idea:** Distance alone can break a time budget. Put a useful part of the data close to users, within the law.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the system that chooses videos and posts for each user is in one European data centre. Users on other continents wait an extra fifth of a second or more on each call. That is already longer than the whole time limit. So their recommendations are slow, or fall back to something general. Copying everything everywhere would cost five times as much. It would also break rules about where some European content may be stored.

**The everyday analogy:** a supermarket chain keeps all of its two billion products in one central store. Shops on other continents order from it each time a customer asks, and the customer waits. A sensible chain keeps the best sellers and local favourites in each shop. It orders rare items overnight.

The comparison helps in one way. A shopper asks for one exact item, but a recommendation request says "show me something good". So a shop with only popular items can still satisfy most requests well.

#### Architectural answer

**1. Root cause / core challenge**

A vector is a list of numbers that represents the meaning of an item. The network alone breaks the time limit: 180 to 250 ms of extra round trip against a limit of 100 ms from start to end.

No tuning in Europe can fix that. So the search for those users must happen near them.

**The memory maths (illustrative 768 numbers for each vector):**

| Format | Bytes per vector | One region | Five regions |
|---|---|---|---|
| float32 | 3,072 | about 6.1 TB | about 31 TB |
| int8 scalar quantisation | 768 | about 1.5 TB | about 7.7 TB |
| Binary quantisation | 96 | about 192 GB | about 960 GB |

Quantisation means storing each number with fewer bytes. An HNSW index (a graph used to find near vectors fast) adds more memory for its links. Quantisation makes full copies affordable in memory. It does not make rebuilding and loading cheap, and it does not solve the rules on data location (residency).

Recommendation results are uneven. Most searches return recent, popular or locally important items. Suppose 10% of items give 90% of the results (illustrative, so measure it from search logs). Then a 200-million-vector regional part covers most needs at a tenth of the size.

**2. Production architectural fix**

1. **Keep the full index in the EU,** with a second full copy for disaster recovery in another EU region.
2. **Serve a regional part (subset) in each non-EU region.**
   - It holds recent, popular and regionally important items.
   - Refresh it every hour.
   - Make it smaller with quantisation, with rescoring (checking the best results again with full numbers).
   - If the engine is Azure AI Search, Microsoft Learn says it supports int8 and binary quantisation with oversampling (fetching extra results) and rescoring. Self-managed engines have similar features.
3. **Apply the data location rules at export.** Items marked as EU-restricted never leave the EU, and neither do their vectors. Treat vectors like the content they came from, unless legal advice says otherwise.
4. **Calculate candidates in advance (nearline, every few minutes).** For active users, a job in the EU builds candidate lists from the full index. It sends only IDs and scores to a regional cache. The regional ranking service combines cached candidates with new results from the regional part.
5. **Reach rare items without waiting.** When the regional part looks thin for a user, the regional service sends a request to the EU without waiting for it. It uses the results at the next refresh or scroll. The user never waits for this.
6. **Route EU users to the EU** and everyone else to their nearest region.

```mermaid
flowchart LR
  EU["EU full index<br/>2 billion vectors"] -->|"hourly export,<br/>residency filter"| AS["Asia subset index"]
  EU -->|"hourly export,<br/>residency filter"| AM["Americas subset index"]
  EU --> NL["Nearline candidate job"]
  NL --> RC["Regional candidate caches"]
  U["Non-EU user"] --> R["Regional ranking service"]
  R --> AS
  R --> RC
  R -.->|"async long tail"| EU
```

**Showing the cost is worth it:**

- **Value of speed:** for a small group of EU users, add 200 ms to recommendation calls on purpose for two weeks. Measure how much less they use the app. That gives a value for each millisecond, which turns the Asian and American delay into money.
- **Recall** (how many of the right items are found): offline, replay requests. Compare the top k results of the regional part plus cache against the full index. Target, say, 97% (illustrative).
- **Cost per 1,000 recommendation calls** for each option: full copies, regional part plus cache, and today.

The product team, data platform team and data protection officer decide together. The enterprise architecture (EA) function publishes the standard for search tiers (global full tier, regional part tier, edge cache), so other teams reuse it.

**3. Key trade-offs**

| Option | Delay | Cost | Data location rules |
|---|---|---|---|
| Full copies | Best | Five times memory and loading | Broken unless filtered |
| Regional part | Good | About a tenth for each region | Filter at export |
| Candidates calculated in advance | Best for active users | Computing in the EU | Only IDs leave |
| Send everyone to the EU | Misses the time limit | Lowest | Simplest |

**Where this stops working:** content may become very popular within minutes. An hourly refresh then misses it exactly when it matters. Add a streaming path that pushes trending items to the regional parts almost at once. If not, the regional part is too old, just like a stale cache.

**Edge cases and exceptions:**

- **New users.** They have no candidates calculated in advance, so they depend only on the regional part. Start them with regional trending lists.
- **Location tags change.** An item that becomes EU-restricted must be deleted from every regional part. Send deletes as a priority stream and measure the removal time, rather than wait for the next hourly export.
- **Model upgrades.** A new embedding model (which turns content into vectors) means embedding 2 billion items again and rebuilding every regional part together. Run old and new indexes side by side and switch one region at a time.

#### Follow-up question and quick answer

> **Follow-up:** Could you just cache recommendation responses at the edge (servers close to users)?
>
> **Quick answer:** Responses are personal, so an edge cache keyed on the user is rarely hit. Caching each user's candidate list in the region works, because a short delay is acceptable for recommendations. The ranking step still runs fresh, near the user.

> 🔗 **Go deeper:** [7. Storage maths, compression and quantization](#azure-embeddings/h-7-storage-maths-compression-and-quantization) · [Q760. Vector quota at 70 percent of the catalogue](#sa-m16/h-q760-vector-quota-at-70-percent-of-the-catalogue)

> **Mini-challenge:** *(Enterprise Architect)* A social network's shared search platform serves 12 apps on Azure AI Search S1, with a peak of 800 queries a second. Every app wants the semantic ranker (an AI step that reorders results) on every query, at about 300 ms per rerank (illustrative). S1 allows 3 semantic requests at the same time per search unit. A/B tests show gains only on queries of three or more words, about 25% of traffic. The rest are account names, hashtags and names. What does "rerank everything" need, and what policy do you set?

<details><summary>Answer</summary>

Little's law: 800 × 0.3 s = **240 reranks at the same time**. So 240 ÷ 3 = **80 search units**. That is more than twice the S1 maximum of 36 SU. So "rerank everything" cannot run on one service at all ([Q253](#perf-m05/h-q253-search-units-for-an-eightfold-sale-query-peak), [Q256](#perf-m05/h-q256-semantic-ranker-queue-rejects-month-end-help-queries)).

Rerank only the 25% that gains:

- 200 × 0.3 = 60 at the same time, or 20 SU.
- A Standard service allows at most 12 replicas.
- So use something like 12 replicas × 2 partitions = 24 SU. That gives 72 places and 20% spare.

Account names and hashtags use keyword search only ([Q257](#perf-m05/h-q257-query-embedding-call-doubles-search-latency)). Caching popular reranked results adds more spare room.

Make it a group policy run by a shared query router ([Q259](#perf-m05/h-q259-reranking-every-query-across-25-brands)):

- Publish a price list per 1,000 searches (keyword, hybrid, reranked), with showback, then chargeback.
- Apps that want more reranking must show an A/B gain and pay for it.
- Keep 5% always-rerank and 5% never-rerank groups to prove the policy keeps paying.

</details>

## Check your understanding

1. **Flash-sale order inserts on Azure SQL stop rising at 1,800 a second. Each writes about 14 KB of log, and CPU is at 55%. What runs out first?**

<details><summary>Answer</summary>

Log throughput (log written each second).

- 1,800 × 14 KB is about 24.6 MiB a second.
- General Purpose limits the log rate to 4.5 MiB/s per vCore, so a 6-vCore database stops at 27 MiB/s.
- Prove it with `avg_log_write_percent` near 100%.
- `LOG_RATE_GOVERNOR` waits mean the tier's limit. `WRITELOG` alone means slow commits.

Every nonclustered index adds log for each insert. So remove or move the indexes used only by reports. See [Q210](#perf-m05/h-q210-twenty-three-indexes-cap-flash-sale-order-inserts).

</details>

2. **A .NET cart API logs thousands of Redis timeouts, but Redis server delay stays under 1 ms. What runs out first?**

<details><summary>Answer</summary>

The client's thread pool (shared worker threads).

- Synchronous (blocking) calls to a tax provider hold threads.
- 500 requests a second × 200 ms is 100 blocked threads (illustrative).
- Above the minimum, the pool adds about one thread every 500 ms.
- So growing from 4 to 100 takes about 48 seconds, and Redis replies wait behind.

The timeout message shows Busy far above Min and a large `in:` value. Make the tax call async before you buy a bigger cache. See [Q221](#perf-m05/h-q221-redis-timeouts-that-are-really-thread-pool-starvation).

</details>

3. **A Go WebSocket gateway runs in a 6 GiB container with default GC settings. A reconnect storm doubles its live heap from 2.5 GiB to 5 GiB. What happens?**

<details><summary>Answer</summary>

With `GOGC` at 100, the heap target is about twice the live heap, so 10 GiB. Without `GOMEMLIMIT`, the runtime does not know about the 6 GiB limit, and the kernel kills the pod. Its 400,000 clients then reconnect to other pods that were already near their limit, and failures spread.

Set `GOMEMLIMIT` at about 90% of the limit. Also limit connections and handshake rate on each pod. The memory limit alone only makes the cleaner run all the time. See [Q229](#perf-m05/h-q229-chat-gateway-in-go-oomkilled-at-reconnect-peaks).

</details>

4. **A node runs short of memory. What happens to Burstable fraud scoring pods that use far more memory than they request?**

<details><summary>Answer</summary>

They are removed first. The kubelet does not rank by QoS class. It first removes pods that use more than their requests, ordered by priority and then by how far over they are. The fraud pods' own low requests made them targets.

Making everything Guaranteed costs about 35% more nodes. It is much cheaper to set requests of critical pods to their real p99 use and add a `PriorityClass`. That moves them to the "removed last" group. See [Q247](#perf-m05/h-q247-burstable-fraud-pods-evicted-at-payday-peak).

</details>

5. **A payment journal is limited to about 3,300 transactions a second by one fsync per transaction at 0.3 ms. Would you confirm before flushing, or use group commit? Why?**

<details><summary>Answer</summary>

Group commit. The writer saves to disk everything that arrived during the previous flush, then confirms all of it.

- At 9,000 a second, about 2.7 transactions arrive during each 0.3 ms flush.
- So batches of about three give three times the throughput for about 0.15 ms more delay.
- Data safety does not change.

Confirming before the flush loses confirmed payments in a crash. If one writer is still not enough, split the journal (shard it). See [Q242](#perf-m05/h-q242-per-transaction-fsync-caps-the-payment-journal).

</details>

6. **A query embedding call adds 450 ms at p99 to search. Would you embed queries asynchronously, or cache embeddings and send short queries to keyword search? Why?**

<details><summary>Answer</summary>

Cache and route. You can embed documents later, but you need a query's vector before you can search with it.

- Send account names, hashtags and one-word queries to keyword search only, since vectors hardly help them.
- Cache embeddings with a key of model version, dimensions (number count) and cleaned-up text, because they never change.
- Start the keyword search at once, and wait for the vector only up to a time limit.
- Check result quality by query length, before and after.

See [Q257](#perf-m05/h-q257-query-embedding-call-doubles-search-latency).

</details>

7. **A client opens a new connection for each of 6,000 calls a second to one destination, through a NAT gateway with one public IP. Ports closed with FIN are held for 65 seconds. How many ports does it need, and how many connections would pooling need at 60 ms a call?**

<details><summary>Answer</summary>

6,000 × 65 is about 390,000 ports. That is nearly eight times the 50,000 open connections that one IP supports to a single destination. One IP can keep up only about 770 new connections a second.

With pooling, Little's law gives 6,000 × 0.06 s = **360 connections**, under 1% of the limit, with no ports waiting. Microsoft Learn says the timers may change, so treat them as approximate. See [Q218](#perf-m05/h-q218-card-scheme-calls-exhaust-snat-ports-to-one-endpoint).

</details>

8. **A feed page makes 151 queries one after another, each about 0.6 ms. If each has a 1% chance of being very slow, how many pages meet at least one slow query? What does batching to 4 queries change?**

<details><summary>Answer</summary>

1 − 0.99^151 ≈ 1 − 0.22 = **78% of pages**, if the queries are independent. There is also a minimum of 151 × 0.6 ≈ 91 ms, one after another.

With 4 batched queries, 1 − 0.99^4 ≈ **3.9%** of pages meet a very slow one, and the minimum falls to about 2.4 ms. Each batched query returns more rows, so measure the real p99. But both the odds and the minimum fall sharply. See [Q211](#perf-m05/h-q211-feed-page-issues-151-queries-per-render).

</details>

> **Module 5 is complete.** The answers continue in [Module 6 answers](#perf-m06).

## Summary

- Check the query plan and the number of queries before you add servers.
- Connections, threads and memory are limited. Set limits on purpose and share them.
- Know which limit you've hit, such as the disk, the machine or the account.
- A new instance is often slow at first. Warm it before it takes full traffic.
- Make query budgets, memory settings and images into shared standards.

## Next steps

- [Module 6 · Data pipelines, AI inference and end users](#perf-m06)
- [Module 4 · Observability, resilience and governance](#perf-m04)

## Sources

- [PostgreSQL: PREPARE, generic and custom plans](https://www.postgresql.org/docs/current/sql-prepare.html)
- [PostgreSQL: pg_prepared_statements view](https://www.postgresql.org/docs/current/view-pg-prepared-statements.html)
- [PostgreSQL: pg_stat_statements](https://www.postgresql.org/docs/current/pgstatstatements.html)
- [PostgreSQL 19 release notes: generic and custom plan counts in pg_stat_statements](https://www.postgresql.org/docs/release/19.0/)
- [PostgreSQL: EXPLAIN (GENERIC_PLAN)](https://www.postgresql.org/docs/current/sql-explain.html)
- [PostgreSQL: HOT updates](https://www.postgresql.org/docs/current/storage-hot.html)
- [PostgreSQL: GIN indexes, fast update and jsonb operator classes](https://www.postgresql.org/docs/current/gin.html)
- [PostgreSQL: connection settings, scram_iterations](https://www.postgresql.org/docs/current/runtime-config-connection.html)
- [Npgsql connection string parameters](https://www.npgsql.org/doc/connection-string-parameters.html)
- [Azure Database for PostgreSQL: supported versions](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/concepts-supported-versions)
- [Azure Database for PostgreSQL: built-in PgBouncer](https://learn.microsoft.com/en-us/azure/postgresql/connectivity/concepts-pgbouncer)
- [Azure Database for PostgreSQL: limits and maximum connections](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/concepts-limits)
- [Azure Database for PostgreSQL: identify slow queries with auto_explain](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/how-to-identify-slow-queries)
- [Azure SQL: automatic tuning overview](https://learn.microsoft.com/en-us/azure/azure-sql/database/automatic-tuning-overview)
- [ALTER DATABASE compatibility level](https://learn.microsoft.com/en-us/sql/t-sql/statements/alter-database-transact-sql-compatibility-level?view=azuresqldb-current)
- [Azure SQL: single database vCore resource limits (log rate)](https://learn.microsoft.com/en-us/azure/azure-sql/database/resource-limits-vcore-single-databases?view=azuresql)
- [sys.dm_db_index_usage_stats](https://learn.microsoft.com/en-us/sql/relational-databases/system-dynamic-management-views/sys-dm-db-index-usage-stats-transact-sql?view=azuresqldb-current)
- [Azure SQL: read queries on replicas (read scale-out)](https://learn.microsoft.com/en-us/azure/azure-sql/database/read-scale-out?view=azuresql)
- [Azure SQL Hyperscale architecture](https://learn.microsoft.com/en-us/azure/azure-sql/database/hyperscale-architecture?view=azuresql)
- [Azure Cosmos DB: indexing policies](https://learn.microsoft.com/en-us/azure/cosmos-db/index-policy)
- [Azure Cosmos DB: indexing metrics](https://learn.microsoft.com/en-us/azure/cosmos-db/index-metrics)
- [Azure Monitor table: CDBQueryRuntimeStatistics](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/CDBQueryRuntimeStatistics)
- [Azure AI Search: shape search results and paging](https://learn.microsoft.com/en-us/azure/search/search-pagination-page-layout)
- [Azure WAF on Front Door: rate limiting and bot protection](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/afds-overview)
- [Azure NAT Gateway resource: SNAT ports, port reuse timers, connection limits](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-gateway-resource)
- [Azure NAT Gateway metrics and alerts](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-metrics)
- [Azure Managed Redis: troubleshoot latency and timeouts](https://learn.microsoft.com/en-us/azure/redis/troubleshoot-timeouts)
- [Azure Managed Redis: management FAQ, ThreadPool growth](https://learn.microsoft.com/en-us/azure/redis/management-faq)
- [Project Reactor: schedulers and boundedElastic](https://projectreactor.io/docs/core/release/reference/coreFeatures/schedulers.html)
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
- [HttpClient guidelines for .NET (DNS behaviour, PooledConnectionLifetime, port exhaustion)](https://learn.microsoft.com/en-us/dotnet/fundamentals/networking/http/httpclient-guidelines)
- [SocketsHttpHandler.MaxConnectionsPerServer](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.socketshttphandler.maxconnectionsperserver)
- [Istio DestinationRule reference (connection pool, warmup)](https://istio.io/latest/docs/reference/config/networking/destination-rule/)
- [Firebase Cloud Messaging: best practices when sending at scale](https://firebase.google.com/docs/cloud-messaging/scale-fcm)
- [firebase-admin-node: sendEach replaces deprecated sendAll and sendMulticast](https://github.com/firebase/firebase-admin-node/pull/2138)
- [Oracle JDK 25 docs: virtual threads (pinning, semaphores, JFR events)](https://docs.oracle.com/en/java/javase/25/core/virtual-threads.html)
- [Oracle Java SE support roadmap](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)
- [API Management limit-concurrency policy](https://learn.microsoft.com/en-us/azure/api-management/limit-concurrency-policy)
- [Improving Postgres connection scalability: snapshots](https://techcommunity.microsoft.com/blog/adforpostgresql/improving-postgres-connection-scalability-snapshots/1806462)
- [JEP 490: ZGC, remove the non-generational mode (JDK 24)](https://openjdk.org/jeps/490)
- [JEP 474: ZGC generational mode by default](https://openjdk.org/jeps/474)
- [JEP 439: Generational ZGC](https://openjdk.org/jeps/439)
- [Go GC guide (GOGC, GOMEMLIMIT, GC CPU limit)](https://go.dev/doc/gc-guide)
- [Go blog: container-aware GOMAXPROCS (Go 1.25)](https://go.dev/blog/container-aware-gomaxprocs)
- [.NET garbage collector config settings (heap hard limit 75% in containers, DATAS default in .NET 9)](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/garbage-collector)
- [.NET compilation config settings (tiered compilation, quick JIT, ReadyToRun, TieredPGO)](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/compilation)
- [What's new in the .NET 8 runtime (dynamic PGO on by default)](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-8/runtime)
- [ReadyToRun deployment overview](https://learn.microsoft.com/en-us/dotnet/core/deploying/ready-to-run)
- [Native AOT deployment overview and limitations](https://learn.microsoft.com/en-us/dotnet/core/deploying/native-aot/)
- [.NET runtime metrics (System.Runtime meter)](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/built-in-metrics-runtime)
- [AKS node resource reservations (eviction threshold, kube-reserved)](https://learn.microsoft.com/en-us/azure/aks/node-resource-reservations)
- [AKS Vertical Pod Autoscaler (modes, JVM limitation, 1,000-pod guidance)](https://learn.microsoft.com/en-us/azure/aks/vertical-pod-autoscaler)
- [Kubernetes blog: the shift to cgroup v2 (memory.oom.group, singleProcessOOMKill)](https://kubernetes.io/blog/2026/10/06/kubernetes-cgroups-v2-shift/)
- [Azure Policy built-in: container CPU and memory limits (GitHub definition)](https://github.com/Azure/azure-policy/blob/master/built-in-policies/policyDefinitions/Kubernetes/ContainerResourceLimits.json)
- [Esv6 size series](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/memory-optimized/esv6-series)
- [Dsv6 size series](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/general-purpose/dsv6-series)
- [Microsoft Build of OpenJDK support roadmap](https://learn.microsoft.com/en-us/java/openjdk/support)
- [.NET Framework lifecycle (Component policy)](https://learn.microsoft.com/en-us/lifecycle/products/microsoft-net-framework)
- [System.Net metrics (http.client.open_connections with network.peer.address, time_in_queue)](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/built-in-metrics-system-net)
- [Managed disk bursting (Learn)](https://learn.microsoft.com/en-us/azure/virtual-machines/disk-bursting)
- [Virtual machine and disk performance (Learn)](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-performance)
- [Select a disk type for Azure IaaS VMs (Learn)](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-types)
- [Disk metrics (Learn)](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-metrics)
- [Performance tiers for Premium SSD managed disks (Learn)](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-change-performance)
- [Convert managed disks between disk types, including Premium SSD v2 (Learn)](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-convert-types)
- [Storage best practices for SQL Server on Azure VMs (Learn)](https://learn.microsoft.com/en-us/azure/azure-sql/virtual-machines/windows/performance-guidelines-best-practices-storage)
- [Scalability and performance targets for Blob Storage accounts (Learn)](https://learn.microsoft.com/en-us/azure/storage/common/scalability-targets-standard-account)
- [Access tiers for blob data, including Turbo tier preview (Learn)](https://learn.microsoft.com/en-us/azure/storage/blobs/access-tiers-overview)
- [Caching with Azure Front Door (Learn)](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-caching)
- [High availability in Azure Database for PostgreSQL flexible server (Learn)](https://learn.microsoft.com/en-us/azure/postgresql/high-availability/concepts-high-availability)
- [PostgreSQL write-ahead log settings: commit_delay, synchronous_commit](https://www.postgresql.org/docs/current/runtime-config-wal.html)
- [Elasticsearch merge settings](https://www.elastic.co/docs/reference/elasticsearch/index-settings/merge)
- [Elasticsearch: tune for indexing speed](https://www.elastic.co/docs/deploy-manage/production-guidance/optimize-performance/indexing-speed)
- [Use Azure Container Storage with local NVMe (Learn)](https://learn.microsoft.com/en-us/azure/storage/container-storage/use-container-storage-with-local-disk)
- [Apache Cassandra compaction overview](https://cassandra.apache.org/doc/latest/cassandra/managing/operating/compaction/overview.html)
- [Enable Premium SSD v2 on AKS (Learn)](https://learn.microsoft.com/en-us/azure/aks/use-premium-v2-disks)
- [Customise node configuration for AKS node pools (Learn)](https://learn.microsoft.com/en-us/azure/aks/custom-node-configuration)
- [Custom node configuration parameters for AKS (Learn)](https://learn.microsoft.com/en-us/azure/aks/custom-node-configuration-reference)
- [Kubernetes CPU management policies](https://kubernetes.io/docs/tasks/administer-cluster/cpu-management-policies/)
- [Kubernetes DNS for Services and Pods](https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/)
- [Configure LocalDNS in AKS (Learn)](https://learn.microsoft.com/en-us/azure/aks/localdns-custom)
- [Azure CNI Powered by Cilium (Learn)](https://learn.microsoft.com/en-us/azure/aks/azure-cni-powered-by-cilium)
- [Cilium performance tuning guide](https://docs.cilium.io/en/stable/operations/performance/tuning/)
- [Kubernetes node-pressure eviction](https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/)
- [Azure AI Search service limits (search units, partition storage, semantic ranker throttling, indexing batch limits)](https://learn.microsoft.com/en-us/azure/search/search-limits-quotas-capacity)
- [Azure AI Search capacity planning, replica and partition combinations, changing pricing tier](https://learn.microsoft.com/en-us/azure/search/search-capacity-planning)
- [Azure AI Search service upgrade to higher-capacity partitions](https://learn.microsoft.com/en-us/azure/search/search-how-to-upgrade)
- [Azure AI Search performance tips (facets, high-cardinality fields, partitions for slow queries)](https://learn.microsoft.com/en-us/azure/search/search-performance-tips)
- [Azure AI Search faceted navigation (facet count default, shard accuracy)](https://learn.microsoft.com/en-us/azure/search/search-faceted-navigation)
- [Azure AI Search vector quantization, truncation dimension and rescoring](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-quantization)
- [Azure AI Search semantic ranking overview (top 50 rerank, billing trigger)](https://learn.microsoft.com/en-us/azure/search/semantic-search-overview)
- [AKS Artifact Streaming (Premium ACR, pull by tag, limitations)](https://learn.microsoft.com/en-us/azure/aks/artifact-streaming)
- [AKS storage concepts (default OS disk sizing, ephemeral OS disks, NVMe data disks)](https://learn.microsoft.com/en-us/azure/aks/concepts-storage)
- [KubeletDiskType (OS or Temporary) in the AKS management SDK](https://learn.microsoft.com/en-us/dotnet/api/azure.resourcemanager.containerservice.models.kubeletdisktype?view=azure-dotnet)
- [AKS node OS image auto-upgrade channels and node image version label](https://learn.microsoft.com/en-us/azure/aks/auto-upgrade-node-os-image)
- [Azure Kubernetes Fleet Manager update orchestration (stages, approval gates, consistent node images)](https://learn.microsoft.com/en-us/azure/kubernetes-fleet/concepts-update-orchestration)
- [AKS node auto-provisioning AKSNodeClass (OS disk, ephemeral disk selection, image GC, log rotation)](https://learn.microsoft.com/en-us/azure/aks/node-auto-provisioning-aksnodeclass)
- [AKS cost analysis add-on (idle and system charges, tier requirements)](https://learn.microsoft.com/en-us/azure/aks/cost-analysis)
- [AKS regulated cluster for PCI DSS 4.0.1: network segmentation and separate clusters or node pools](https://learn.microsoft.com/en-us/azure/aks/pci-network)
- [Kubernetes liveness, readiness and startup probes](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/)
