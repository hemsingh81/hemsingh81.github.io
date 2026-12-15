---
title: Module 5 answers · Runtime, data-access and platform performance (Q209–Q260)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architectural answers to the Module 5 performance engineering scenarios at Solution Architect and Enterprise Architect level, covering query plans and data-access patterns, connection and thread-pool starvation, memory and garbage collection, storage and log-write limits, Kubernetes and container platform performance, and search and vector retrieval, each with the root cause, the production fix, the trade-offs and where the fix stops working, and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 5 of the performance engineering interview bank. The scenarios cover query plans and data-access patterns, connection and thread-pool starvation, memory and garbage collection, storage and log-write limits, Kubernetes and container platform performance, and search and vector retrieval, drawn from banking, e-commerce and social networks.

**All 52 answers are here: Q209–Q260.** 30 are pitched at Solution Architect level and 22 at Enterprise Architect level; each answer says which. The previous module is [Module 4 answers](#perf-m04). The next module continues in [Module 6 answers](#perf-m06). The titles are also listed in the [master index](#perf-index/h-module-5-runtime-data-access-and-platform-performance-q209-q260).

Product behaviour, defaults, limits, versions and dates were checked against Microsoft Learn and other official documentation in December 2026, and the pages relied on are listed under Sources. Where a scenario assumes something the documentation does not confirm, the answer says so. Anything that could not be confirmed is marked "check the current docs", and snippets marked "shape only" show the idea rather than a tested script. Timings, volumes and ratios not in a scenario are illustrative. No prices are given apart from the scenarios' own figures. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem with no jargon, then an everyday scene that works the same way, and where that comparison breaks. |
| **1. Root cause / core challenge** | The resource that saturates first, the hidden limit or coupling, and how to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail. Enterprise Architect answers add the standard, funding model or governance that makes it stick across teams. |
| **3. Key trade-offs** | What the fix costs, ending with where it stops working. |
| **Edge cases and exceptions** | The odd inputs, races and platform exceptions that bend the answer, and what to do about each. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

Some root-cause sections end with a **worked example** that puts the scenario's numbers through the sums. Each section ends with a **mini-challenge**, and the page ends with an eight-question quiz.

> **Interview tip:** Answer out loud before you read. Spend 30 seconds naming the resource that saturates first and putting a number on it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Query plans, indexing and data-access patterns (Q209–Q217)

### Q209. Generic plan after five runs slows whale accounts

> **Scenario.** A payments ledger on Azure Database for PostgreSQL flexible server serves posting history through Npgsql with automatic statement preparation. Retail accounts hold a few thousand postings; 300 corporate accounts hold up to 30 million. After a statement runs five times on a pooled connection, the planner may switch to a generic plan, and corporate history p99 jumps from 9 ms to 2.4 s at random. How do you prove the plan switch, and do you change plan caching, partition the data or give whale accounts their own query path?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the ledger shows customers their payment history. For ordinary accounts it's instant. For 300 big corporate accounts it sometimes takes over two seconds, apparently at random, because the database has quietly started reusing one way of fetching history that suits small accounts and is terrible for huge ones. Those are the customers the bank can least afford to annoy.

**The everyday analogy:** a tailor measures the first five customers of the morning one by one. They're all of average height, so from then on he cuts every suit from one standard pattern. Then a basketball player walks in. Where the analogy breaks: the database decides per connection, not per shop, so every pooled connection has its own "first five customers" and its own pattern, which is why the slow responses look random.

#### Architectural answer

**1. Root cause / core challenge**

Two thresholds stack up, one in the driver and one in the server.

- **Npgsql** prepares a statement on the server only after `Auto Prepare Min Usages` runs on that physical connection (default 5), and only if `Max Auto Prepare` is above its default of 0.
- **PostgreSQL** then runs the prepared statement with custom plans for its first five executions and averages their estimated cost. It builds a generic plan and uses it from then on if its estimate isn't much worse than that average (`plan_cache_mode = auto`).

So the switch arrives at roughly the eleventh run on each connection, not the fifth, and every pooled connection decides on its own. That is the "at random".

**Why the generic plan hurts whales.** A generic plan can't see the account ID. It estimates `account_id = $1` from average statistics, and with millions of accounts the average is a few thousand rows. So it picks "fetch every posting for the account, then sort and take the page": about 3,000 rows for a retail account, 30 million for a corporate one. That is about 10,000 times the work, which is how 9 ms becomes 2.4 s. A custom plan sees the whale's ID in the most-common-values list and walks an index in date order instead.

**How to prove it:**

- `pg_prepared_statements` shows `generic_plans` and `custom_plans` per session. Sampled from the app's own connections, slow corporate calls appear only on sessions whose statement has gone generic.
- PostgreSQL 19 adds generic and custom plan counts to `pg_stat_statements`; Azure lists 19 as preview.
- `auto_explain`, loaded through `shared_preload_libraries` (a restart on flexible server), with `log_min_duration` near 500 ms logs the slow plans. A generic plan shows `$1` where a custom plan shows the literal ID.
- `EXPLAIN (GENERIC_PLAN)` reproduces the generic plan on demand for comparison.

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

1. **Stop the bleeding today.** Scope the planner change to the ledger's database role: `plan_cache_mode = force_custom_plan`. Role settings apply at session start, so recycle the pool. Every call now pays planning time; measure it.
2. **Make the plan insensitive to the parameter.** This is the durable fix. Build an index on `(account_id, posted_at DESC, posting_id DESC)` that includes the displayed columns, and page with a keyset cursor and `LIMIT 50`. The best plan is now the same for a retail account and a whale: an index range scan that stops after 50 rows. Generic or custom no longer matters, and you can return the role to `auto`.
3. **Give whales their own path only where the shape really differs.** Flag the 300 accounts and route statements, exports and multi-year totals to different SQL text (its own plan) or to daily balance snapshots, so a three-year total reads about 1,100 rows, not 30 million.
4. **Don't partition to fix this.** Hash partitioning by account keeps a whale's 30 million rows in one partition; monthly range partitioning is a retention decision, not a plan fix.
5. **Guardrail.** Seed a whale-sized account in the performance environment and run each history query more than 11 times per connection; fail the build if the plan changes.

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
| `force_custom_plan` for the role | Fixes today, no code change | Planning on every call; every statement for that role loses plan reuse |
| Plan-stable index plus keyset | One fast plan for every account | Extra index write per posting; API moves from page numbers to cursors |
| Whale-specific path | Tailored to big shapes | Two code paths; the flag must stay accurate |

**Where this stops working:** if the history screen grows many optional filters (amount, counterparty, type, date), no single index serves every combination and plan instability returns. Move rich search to a search index and keep the ledger query narrow.

**Edge cases and exceptions:**

- **Transaction-mode pooling breaks auto-prepare.** If you later put the built-in PgBouncer in front, protocol-level prepared statements need `pgbouncer.max_prepared_statements` above its default of 0. Set it, or switch auto-prepare off.
- **The role change doesn't reach live sessions.** `ALTER ROLE ... SET` applies to new sessions only, and Npgsql's `Connection Lifetime` defaults to an hour since 9.0. Clear the pool deliberately during the change, or half the fleet keeps the old behaviour.
- **Statistics drift.** A big onboarding wave can change which accounts sit in the most-common-values list. Raise the statistics target on `account_id` and re-run the whale test after each wave.

#### Follow-up question and quick answer

> **Follow-up:** Why not set `force_custom_plan` server-wide and move on?
>
> **Quick answer:** It removes plan reuse for every statement on the server, including hot lookups where planning is a large share of the cost, and hides the real problem: a query whose best plan depends on the parameter. Scope it to the role as a bandage, then fix the query shape.

> 🔗 **Go deeper:** [Parameter sniffing, step by step](#db-execution-plans/h-parameter-sniffing-step-by-step) · [10. PostgreSQL: plans, top statements and generic plans](#db-execution-plans/h-10-postgresql-plans-top-statements-and-generic-plans) · [Q618. Prepared statements break under transaction pooling](#sa-m13/h-q618-prepared-statements-break-under-transaction-pooling)

### Q210. Twenty-three indexes cap flash-sale order inserts

> **Scenario.** A fashion marketplace's orders table in Azure SQL carries 23 nonclustered indexes, most added for back-office reports over five years. During a flash sale, order inserts plateau at 1,800 a second with log write waits climbing, while CPU sits at 55%; each order now writes about 14 KB of log. Which indexes do you remove or move, what usage evidence covers a whole trading year including peak-season reports, and where should those reports run instead?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** every time a shopper places an order, the database has to update 23 extra lookup lists, most of them for reports that someone in the back office reads now and then. During a sale, the work of writing all those updates to the journal becomes the limit, so orders queue even though the server's processors are half idle. Shoppers wait at checkout so that a quarterly report can run fast.

**The everyday analogy:** a hotel front desk copies every new guest's details into 23 ledgers: housekeeping, the spa, the laundry, the minibar, one for a manager who left in 2021. On a wedding weekend the queue reaches the car park while the receptionists' hands, not their brains, are the bottleneck. Where the analogy breaks: you can't simply bin the ledgers nobody opened this month, because the Christmas audit may need one of them once a year.

#### Architectural answer

**1. Root cause / core challenge**

The ceiling is log throughput, not CPU. Do the arithmetic: 1,800 orders a second × 14 KB is about **24.6 MiB a second** of log. Azure SQL governs log rate per service objective. On General Purpose (standard-series) the cap is 4.5 MiB/s per vCore up to 50 MiB/s, so a 6-vCore database stops at 27 MiB/s, which is exactly where this plateau sits. Business Critical allows 12 MiB/s per vCore up to 96 MiB/s; Hyperscale allows 100 or 150 MiB/s depending on hardware.

Where do 14 KB come from? Each insert writes the clustered row plus one log record per nonclustered index, each with the index key, the clustering key and any included columns. Twenty-three indexes, several of them wide with `INCLUDE` lists for reports, plus page splits on indexes keyed by random values, add up fast.

**How to prove it:**

- `sys.dm_db_resource_stats`: `avg_log_write_percent` pinned near 100% while CPU sits at 55%.
- Waits: `LOG_RATE_GOVERNOR` means you hit the governance cap; `WRITELOG` alone means commit latency on the log device. They have different fixes.
- `sys.dm_db_index_operational_stats` on the orders table: leaf inserts and page splits per index. Rank indexes by write cost.

**Worked example:** if dropping or moving 15 report-only indexes cuts the log per order from 14 KB to 6 KB (illustrative; measure in a replay), the same 27 MiB/s cap admits about 27 × 1,024 ÷ 6 ≈ **4,600 orders a second**, roughly 2.5 times today's ceiling, with no change of tier.

**2. Production architectural fix**

1. **Gather a year of evidence, not a week.** `sys.dm_db_index_usage_stats` is reset whenever the engine starts, and in Azure SQL failovers, scaling and maintenance restart it. So snapshot it daily into a history table (or Log Analytics) and sum across snapshots. Add Query Store: search stored plans for each index name to find which queries use it. Query Store keeps only its configured window, so export plans before they age out.
2. **Cover the peak season explicitly.** A Black Friday or year-end report may run on four days a year. Until the history covers 12 months, ask each report owner to list their seasonal jobs, and mark those indexes "seasonal" rather than "unused". Automatic tuning's `DROP_INDEX` looks at 90 days and doesn't drop unused indexes on Business Critical, so it can't make this call for you.
3. **Classify every index.** OLTP-critical (used by order, payment or fulfilment paths), report-only, or duplicate (same leading keys as another). Merge duplicates first: that is pure saving.
4. **Move reports off the write path, properly.** A readable replica doesn't help here: replicas are physical copies, so every index you keep for a report is still maintained on the primary. Reports that need their own indexes must run on a copy that has its own physical design: Fabric mirroring into OneLake (columnar, no B-tree indexes to maintain), or a reporting database fed by change data capture. Only then drop the report-only indexes from the OLTP table.
5. **Drop in waves outside sale windows.** Script each index's DDL first. A disabled nonclustered index is deallocated, so re-enabling it is a full rebuild that can take hours; plan rollback time honestly.
6. **Guardrail.** An index budget for hot OLTP tables (for example eight, illustrative), enforced in pull-request review, plus an alert on `avg_log_write_percent` above 80% during load tests.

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
| Drop report-only indexes | Largest log saving per order | Reports slow or break unless moved first |
| Scale up a tier | Higher log cap at once | Pays every hour for write amplification you could remove |
| Fabric mirroring for reports | No index tax on the primary; columnar scans | Near-real-time, not instant; new skills and capacity to fund |
| Readable replica | Offloads report CPU and reads | Doesn't reduce write cost at all |

**Where this stops working:** if most of the 14 KB is the order row itself (large JSON blobs, addresses, line items in one row), removing indexes plateaus quickly. Then slim the row, move blobs out, or move up to Hyperscale's higher log cap.

**Edge cases and exceptions:**

- **Unique indexes enforce rules.** An index nobody seeks on may still back a unique constraint, such as one order per payment reference. Dropping it removes a business rule, not just a lookup; keep it or move the rule elsewhere first.
- **Index hints break loudly.** A report with `WITH (INDEX(...))` fails outright when that index disappears. Search procedures and report SQL for hints before each wave.
- **The usage counter lies about seasonal reads.** One annual report counts one scan, but that scan might be the CFO's year-end close. Weigh usage by business criticality, not frequency.

#### Follow-up question and quick answer

> **Follow-up:** The finance director says the reports must stay on "the real data". Does that rule out mirroring?
>
> **Quick answer:** Agree a freshness target instead of a location. Mirroring and CDC copies typically lag by seconds to minutes; show the measured lag on the report header. Any figure that must be exact to the second, such as a regulatory snapshot, reads a point-in-time copy rather than the live table anyway.

> 🔗 **Go deeper:** [3. Index usage: reads against writes](#db-indexing/h-3-index-usage-reads-against-writes) · [Q561. Log rate ceiling throttles a call-record loader](#sa-m12/h-q561-log-rate-ceiling-throttles-a-call-record-loader) · [Q564. Named replicas or Fabric mirroring per team](#sa-m12/h-q564-named-replicas-or-fabric-mirroring-per-team)

### Q211. Feed page issues 151 queries per render

> **Scenario.** A social network's feed endpoint renders 50 posts and, through its ORM, loads each post's author, reaction counts and the viewer's relationship separately: 151 queries a page. Each query takes about 0.6 ms, so a page carries a 90 ms database floor, and at 120,000 pages a second the PostgreSQL fleet serves 18 million queries a second. Do you batch the lookups, denormalise into the feed item or cache per entity, and how do you show the change in p99 and database cores?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** to show one screen of 50 posts, the app asks the database 151 separate little questions, one after another. Each answer is quick, but the waiting adds up to almost a tenth of a second before anything else happens, and the database fleet spends most of its effort on the overhead of being asked rather than on finding answers. Users feel a sluggish feed; the finance team sees an enormous database bill.

**The everyday analogy:** you need 50 items from the corner shop, and you walk there and back 151 times, once for each item and twice more for things you forgot. The shopkeeper is fast; the walking is the problem. Write one list and you make one or two trips. Where the analogy breaks: some answers are personal (whether you follow each author), so they can't be stocked on the shop's shelf for everyone; they still need asking, just in one go.

#### Architectural answer

**1. Root cause / core challenge**

This is the N+1 pattern multiplied: 1 feed query, then 50 × 3 lookups = **151 queries**. The scenario's numbers are consistent: 151 × 0.6 ms = 90.6 ms of serial database time per page, and 120,000 pages × 151 = **18.1 million queries a second**.

The latency and the cores come from different places:

- **Latency.** The ORM awaits each lookup before issuing the next, so the 90 ms is a floor that no amount of database tuning removes. The p99 is worse: 151 sequential calls give 151 chances to hit a slow one, so most pages meet at least one tail event.
- **Cores.** Each tiny query costs more in fixed overhead (network round trip, protocol, parse or bind, executor start-up, process context switch) than in finding the row. Fetching 50 authors in one indexed query does almost the same work as fetching one.

**How to prove it:** a trace of one feed render shows 151 database spans in a staircase. `pg_stat_statements` shows three statements with enormous `calls` and tiny `mean_exec_time`, each returning one row per call.

**2. Production architectural fix**

Treat the three lookups separately, because their data behaves differently.

1. **Batch every lookup per page (first, cheapest, biggest win).** Collect the 50 author IDs and run `WHERE id = ANY($1)`; do the same for reaction counts and for the viewer's relationships (`follower = $viewer AND followee = ANY($authors)`). Use the ORM's eager-loading or a request-scoped data loader so the pattern can't regrow. Send the three queries together in one round trip (Npgsql supports batching several statements). 151 queries become 4, or 2 round trips.
2. **Denormalise what is stable and shared.** Author display name and avatar URL change rarely. Copy them into the feed item at fan-out time with a version number, and refresh lazily when an author edits their profile. That removes the author lookup entirely for most pages.
3. **Cache per entity what is shared but volatile.** Reaction counts change constantly but don't need to be exact to the second. Keep them in Redis keyed by post, read 50 in one pipelined multi-get, and accept a few seconds of staleness. Never denormalise counts into feed items; you'd rewrite millions of items on every like.
4. **Keep per-viewer data as a batched query or a per-viewer cache.** The relationship is personal, so it can't live in a shared feed item. One batched query per page is fine; for heavy users, cache the viewer's follow set.
5. **Guardrail.** A query budget per endpoint (for example "feed render: at most 5 queries", illustrative), asserted in integration tests by counting commands, and an alert on database spans per request.

**Showing the result.** Run an A/B at a fixed traffic share and report:

| Measure | Before | After (illustrative) |
|---|---|---|
| Queries per page | 151 | 4 |
| Database floor per page | about 90 ms | about 3 ms, 2 round trips |
| Fleet queries a second | 18.1 million | 480,000 |
| Database CPU | baseline | measured drop, read from server metrics |

Show p99 from the trace backend, split by arm, and database cores from the servers' CPU metrics normalised per 1,000 pages. Batched queries each cost more than 0.6 ms, so report measured CPU, not query counts, as the saving.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Batching | Largest drop in latency and cores; small code change | Bigger result sets; `ANY` lists need sane limits |
| Denormalised author fields | Removes a lookup for most pages | Stale names until refresh; fan-out writes get bigger |
| Per-entity cache for counts | Takes the hottest reads off PostgreSQL | Staleness, invalidation and a new dependency to run |

**Where this stops working:** if feed pages become heavily personalised per item (per-viewer ranking signals, per-item privacy checks), batching flattens the query count but each batch gets expensive. At that point precompute a per-viewer feed page in the ranking pipeline and read it in one call.

**Edge cases and exceptions:**

- **Duplicate IDs in a batch.** Fifty posts may come from twelve authors. Deduplicate before the `ANY` list, or the database fetches and the network carries the same author many times.
- **Deleted or blocked authors.** A batched lookup simply returns fewer rows; code written for one-at-a-time loading may assume every post finds its author and throw. Handle missing keys explicitly and hide the post.
- **Cache stampede on a viral post.** When a hot post's count expires, thousands of pods miss at once and hit PostgreSQL together. Refresh hot keys early with jitter, or let one request repopulate while others serve the stale value.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add read replicas to absorb the 18 million queries a second?
>
> **Quick answer:** Replicas multiply capacity for wasted work; they don't remove the 90 ms serial floor, and they add replication lag to a feed that shows your own new reactions. Remove the 147 unnecessary queries first, then size replicas for what is left.

> 🔗 **Go deeper:** [Q93. Fourteen sequential Redis round trips per cart view](#perf-m02/h-q93-fourteen-sequential-redis-round-trips-per-cart-view) · [Deep dive 4 · Pagination with cursors](#sd-case-news-feed/h-deep-dive-4-pagination-with-cursors) · [Q216. Twenty ORM queries drive 70 percent of database load](#perf-m05/h-q216-twenty-orm-queries-drive-70-percent-of-database-load)

### Q212. Compatibility upgrade across 1,400 banking databases

> **Scenario.** A banking group must raise the compatibility level on 1,400 Azure SQL databases owned by 90 teams to use newer optimiser features. A pilot on 60 databases sped up most workloads but regressed about 3% of queries by more than five times, including a statement-of-account query that breached its SLO for a day before anyone noticed. How do you run the programme with Query Store baselines, regression gates and ownership, and what do you let automatic plan correction handle alone?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank wants all its databases on the newest rule book for planning queries, because it makes most of them faster. But a small share of queries get much slower, and in the pilot one of them was a customer statement that stayed slow for a whole day before anyone spotted it. Across 1,400 databases, "a small share" is thousands of queries, so the programme has to catch regressions by machine, not by luck.

**The everyday analogy:** a city switches 1,400 junctions to a smarter traffic-light timing system. Most junctions flow better, but a few oddly shaped ones jam badly. You don't switch them all in one night: you count every junction's traffic first, switch district by district, and give each junction's warden the old timing card. Where the analogy breaks: the database can put a single query back on the old timing (a hint or a forced plan) while the rest of the junction keeps the new one, which is far finer control than any traffic department has.

#### Architectural answer

**1. Root cause / core challenge**

Since compatibility level 130, new optimiser fixes and cardinality-estimation changes ship only in the newest level; Azure SQL Database's default for new databases is 170. Raising the level, like most `ALTER DATABASE` changes, clears the database's plan cache, so every query recompiles under the new model at once. Most plans improve; a few get estimates badly wrong.

The scale is the real problem:

**Worked example:** if each database has about 300 query shapes that matter (illustrative), the fleet holds 1,400 × 300 = 420,000. At the pilot's 3%, that is about **12,600 regressions of five times or worse**, landing on 90 teams. Nobody reviews that by hand.

Why the statement query went unnoticed: it runs rarely and in bursts, and nobody alerted on it as a query; database-level CPU looked fine. Automatic plan correction (`FORCE_LAST_GOOD_PLAN`, on by Azure default) needs enough executions to detect and verify a regression, and Learn says validation can take from 30 minutes to 72 hours for less frequent queries. A rare, SLO-bound query is exactly what it handles worst.

**2. Production architectural fix**

1. **Ownership first.** Map every database to an owning team and a tier (customer-facing SLO or internal) in the CMDB. Each team lists its SLO-bound queries by `query_hash`. The data platform group owns the tooling and the gate; each team owns sign-off for its databases.
2. **Baseline a full business cycle.** Query Store on, in `READ_WRITE`, sized so it won't go read-only. Capture at least one month-end at the current level: duration, CPU and logical reads per query.
3. **Run in waves.** Internal databases first, then customer-facing ones in batches of about 50 (illustrative). Run the change and collect results with elastic jobs, outside business peaks, because the recompile wave costs CPU.
4. **Automate the regression gate.** For 72 hours after each change, compare every query with at least N executions against its baseline. If p95 duration or CPU is more than twice the baseline, mitigate it automatically: attach a Query Store hint that pins that query to the old optimiser level, or force its last baseline plan. Then raise a ticket to the owning team.
5. **Give rare queries synthetic traffic.** A probe runs each SLO-tagged query hourly with representative parameters, so the gate sees it within an hour, not at month-end.
6. **Burn down the hints.** Each hint is debt. Owners fix the query or the statistics within 90 days (illustrative), and the hint count is a programme metric.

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

**What automatic plan correction handles alone:** frequent, internal queries where an older good plan exists in Query Store and the regression is a plan change. Leave it on everywhere as a safety net. **What it doesn't:** SLO-bound queries, rare queries, regressions with no earlier good plan, and slowdowns that aren't plan changes, such as a smaller memory grant. Those go through the gate.

**Success measures:** databases upgraded per month, SLO breaches caused by the programme (target zero), fleet CPU saved and hints outstanding. Report monthly to the architecture board, with the risk function copied on SLO results.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Automated gate with hints | Thousands of regressions contained without people | Tooling to build; hints hide problems until burned down |
| Automatic plan correction alone | Free, already on | Slow for rare queries; blind to non-plan regressions |
| Stay on the old level | No regressions | Freezes the fleet out of every new optimiser fix |
| Big-bang upgrade | Fast | One bad night across 90 teams |

**Where this stops working:** vendor applications and code that builds SQL with literals generate a new query ID per value, so a hint has nothing stable to attach to. Hold those databases at the old level and certify them with the vendor, or fix parameterisation first.

**Edge cases and exceptions:**

- **Query Store goes read-only when full.** Then the baseline has gaps and the gate compares against nothing. Check `actual_state` before each wave and size storage for a month-end.
- **Geo-replicas follow the primary.** Compatibility level is a database property, so the geo-secondary changes too. Failover drills during the 72-hour watch must use the same gate, or a regression appears in the DR region first.
- **Rollback is quick but not free.** Setting the old level back is one statement, but it clears the plan cache again. Roll back a database only when hints can't contain the regressions.

#### Follow-up question and quick answer

> **Follow-up:** A team asks to be exempt for two years because its batch jobs are "too risky". Do you agree?
>
> **Quick answer:** Agree a dated exemption, not an open one. Give the team the gate's results from a restored copy so the risk is measured, and put the exemption in the risk register with the forgone CPU saving. Batch jobs are the easiest workloads to replay and verify, so two years is rarely justified.

> 🔗 **Go deeper:** [6. Compatibility level, PSP and Query Store hints](#db-execution-plans/h-6-compatibility-level-psp-and-query-store-hints) · [Automatic plan correction](#db-execution-plans/h-automatic-plan-correction) · [Q569. Forced plan that silently stopped forcing](#sa-m12/h-q569-forced-plan-that-silently-stopped-forcing)

### Q213. Deep offset pages from crawlers burn catalogue CPU

> **Scenario.** A homeware retailer's category pages paginate with OFFSET and FETCH over a 9-million-row product table. Shoppers rarely pass page 5, but crawlers and price-scraping bots request pages beyond 4,000, each scanning and discarding up to 200,000 rows. Those requests are 4% of traffic yet drive 60% of database CPU, and checkout p99 doubles during crawls. Do you move to keyset pagination, cap depth, serve deep pages from the search engine or throttle bots, and what does each change break?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** shoppers look at the first few pages of a category; bots ask for page 4,000. To show page 4,000, the database reads and throws away everything before it, every time. A small number of bot requests use most of the database's effort, and real shoppers at checkout pay for it with slower payments.

**The everyday analogy:** a cinema usher is asked to seat someone in seat 200,000 of a giant stadium, and the only method he knows is to count every seat from the front row. Each request is honest; each costs him an hour. A numbered map ("row 4,000 starts here") would take him straight there. Where the analogy breaks: the stadium's seats keep moving as products are added and sold out, so the "map" must be a bookmark of the last product seen, not a fixed seat number.

#### Architectural answer

**1. Root cause / core challenge**

`OFFSET n` is not a jump. The engine must produce every row in sort order and discard the first n, so cost grows with depth. At 50 products a page, page 4,000 discards 199,950 rows to return 50.

**Worked example:** the cost per request by class is CPU share ÷ traffic share.

- Deep pages: 60% ÷ 4% = **15** units each.
- Everything else: 40% ÷ 96% ≈ **0.42** units each.
- So one deep request costs about **36 times** a normal one.

Checkout suffers because category browsing and checkout share the same database CPU. The crawl is a noisy neighbour.

**How to prove it:** Query Store or `pg_stat_statements` grouped by the offset bucket (log the page number as a query label or in the trace), CPU time per bucket, and the user-agent and ASN mix of the deep requests from Front Door logs.

**2. Production architectural fix**

Do all four, in this order: protect checkout, then make deep pages cheap, then decide who may go deep.

1. **Isolate checkout today.** Route catalogue reads to a read replica (or a separate pool on the replica) so a crawl can't take CPU from checkout writes. This alone stops the checkout p99 doubling.
2. **Throttle at the edge.** On Front Door, a WAF rate-limit rule keyed on client IP over one or five minutes, matching `page=` beyond a threshold. On Premium, the managed bot protection rule set lets verified search engines through, blocks known bad bots and can JavaScript-challenge unknown ones.
3. **Move to keyset pagination.** Replace "page N" with "after this product": `WHERE (sort_key, product_id) > ($last_key, $last_id) ORDER BY sort_key, product_id LIMIT 50`, backed by an index on those columns. Every page, at any depth, is an index seek plus 50 rows. Bots that walk all 180,000 pages (9 million ÷ 50) now pay 50 rows each, not 200,000.
4. **Cap numbered depth for humans.** Offer page numbers up to about 20 (illustrative), then "next" links with cursors, filters and "sort by". Nobody browses to page 4,000 by hand.
5. **Serve exploration from the search engine.** Filtered, faceted, sorted browsing belongs in the search index, which is built for it. Learn recommends a sort order plus a range filter rather than `skip` for paging deep into a large result set, because `skip` has a ceiling (check the current docs). It is the same keyset idea.
6. **Give crawlers a better door.** A sitemap listing every product URL lets search engines reach the long tail without walking category pages at all.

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
| Keyset pagination | Flat cost at any depth | No jump to page 3,217; total page counts become estimates; ties need a unique tie-breaker |
| Depth cap | Removes the pathological requests | Long-tail SEO if products are reachable only by deep pages, so ship the sitemap first |
| Search engine for deep pages | Purpose-built paging and facets | Index lag of seconds; ordering can differ slightly from the database |
| Bot throttling | Cuts volume at the edge | False positives behind shared NAT; scrapers rotate IPs |
| Read replica | Protects checkout | Replica lag on stock and price; another bill |

**Where this stops working:** if scrapers use residential proxy pools, per-IP rate limits barely bite, because every request comes from a new address. Then rely on cost per request (keyset makes scraping cheap to serve) and on fingerprint-based grouping, such as JA4 grouping on Front Door Premium (preview), rather than IP limits.

**Edge cases and exceptions:**

- **Inserts during a walk.** With offsets, a new product shifts every later page, so users see duplicates or skip items. Keyset cursors don't shift, which is a quiet correctness win to mention.
- **Sort by price with many equal prices.** A cursor on price alone loops or skips at ties. Always add `product_id` as the final sort key and to the index.
- **Cursors in URLs get cached.** If Front Door caches cursor URLs for anonymous users, stale cursors can point past deleted products. Return the next valid page rather than an error.

#### Follow-up question and quick answer

> **Follow-up:** Marketing insists on "Page 1 of 180,000" in the UI. What do you say?
>
> **Quick answer:** The exact count costs a full count on every request and changes by the minute. Show "about 9 million products" from cached statistics or the search engine's count, refreshed every few minutes. No shopper has ever checked it.

> 🔗 **Go deeper:** [Deep dive 4 · Pagination with cursors](#sd-case-news-feed/h-deep-dive-4-pagination-with-cursors) · [Bot defence basics](#sd-resilience/h-bot-defence-basics) · [Deep dive 5: bots, scalpers and fairness](#sd-case-flash-sale/h-deep-dive-5-bots-scalpers-and-fairness)

### Q214. Index-everything defaults triple write RU across teams

> **Scenario.** A social network runs 300 Azure Cosmos DB containers owned by 25 teams, nearly all with the default indexing policy that indexes every property. Post, reaction and message documents carry up to 80 properties, but each query filters on four or five, and write RU per document is about three times what a tuned policy would cost. The data platform group wants a standard. How do you prove the savings, govern indexing policies across teams, and avoid breaking queries nobody documented?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the database is set to build a lookup entry for every one of up to 80 fields in every post, reaction and message, even though queries only ever look things up by four or five. Every write pays for all 80. Fixing it saves a lot of money, but if you stop indexing a field some forgotten query depends on, that query gets very expensive overnight.

**The everyday analogy:** a courier firm scans every barcode on every parcel at every depot (sender, weight, colour of the box, the shop's loyalty code) because the scanner was set to "everything" on day one. Only five codes are ever read downstream. Turning the rest off speeds every depot, unless some regional office was quietly reading the loyalty code. Where the analogy breaks: when Cosmos DB stops indexing a field, queries that used it don't fail; they silently switch to scanning, so the "regional office" gets a huge bill rather than an error.

#### Architectural answer

**1. Root cause / core challenge**

Learn says the default policy indexes every property of every item, and that trimming indexed paths "can substantially reduce the latency and RU charge of write operations". With 80 properties and four or five used in filters, most of the index work per write is waste. The scenario's 3× is the size of that waste.

**Worked example:** if writes are 70% of these containers' RU consumption (illustrative; measure it), cutting write RU to a third saves 0.7 × (2 ÷ 3) ≈ **47% of total RU**. Index storage falls too, since an all-properties index can be larger than the data itself.

The real risk is the governance gap: 300 policies, 25 teams, and no inventory of which paths queries use.

**2. Production architectural fix**

1. **Prove it on the top containers, by measurement.** Rank containers by write RU from `CDBDataPlaneRequests` (request charge by operation type). Take the top 20, which usually carry most of the spend. For each, clone the container into a test account with a tuned policy, replay a day of writes and compare RU per document. Publish the per-container saving as a unit cost: RU per 1,000 posts or messages.
2. **Inventory the queries nobody documented.** Send `QueryRuntimeStatistics` to Log Analytics for 30 to 60 days, covering a month-end and a big event. Query text is obfuscated by default; the full-text query feature reveals it but can expose personal data, so agree that with the privacy team first. Run each distinct query shape in pre-production with `PopulateIndexMetrics` to get its utilised and potential indexes.
3. **Build the tuned policy from evidence.** The included paths are the union of utilised paths, plus the partition key, plus composite indexes the metrics recommend. Write-heavy containers use "exclude the root, include specific paths"; low-write containers may keep "include the root, exclude the large or unqueried paths".
4. **Roll out safely.** Make all removals for a container in one policy change; Learn says that keeps results consistent during the transformation, and that a dropped path immediately stops being used, so its queries fall back to full scans. Watch query RU and 429s per container for a week. Add any replacement index first and wait for its transformation to finish before removing the old one.
5. **Govern as code.** Indexing policies live in each team's infrastructure code. A CI check rejects an "index everything" policy on containers above an RU threshold without a recorded exception. Teams keep ownership of their policies; the platform group owns the standard, the templates and the dashboard.
6. **Decide and measure.** The data platform group sets the standard; the architecture forum approves exceptions; FinOps reports RU per document against baseline and the autoscale maximums lowered as a result.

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

Shape only, check the current docs; add the partition key path explicitly.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Exclude root, include few paths | Lowest write RU; new fields cost nothing | A new query on a new field scans until someone adds its path |
| Include root, exclude big paths | Safer for ad hoc queries | Every new property is indexed by default; savings smaller |
| Central approval of every change | Consistency | A bottleneck for 25 teams; use templates and CI instead |

**Where this stops working:** containers that serve genuinely ad hoc querying, such as trust and safety investigations, need broad indexing. Move that workload to an analytical copy of the data rather than keep 80 indexed paths on the write path.

**Edge cases and exceptions:**

- **The partition key isn't indexed with "exclude root".** Learn warns that queries filtering on it then force full scans. Include it explicitly in every template.
- **Rollback isn't instant.** Removing a path takes effect at once, but adding it back needs a fresh index transformation that consumes RU and time. Keep the old policy in source control and roll back early, at the first RU spike, not after a day.
- **`id` and `_ts` are always indexed** in consistent mode, and TTL needs consistent indexing. Don't promise savings on fields you can't switch off.

#### Follow-up question and quick answer

> **Follow-up:** A team says its policy is "nobody else's business" because it pays for its own RU. How do you respond?
>
> **Quick answer:** It pays for RU, but the group pays for the account limits, reserved capacity and the incidents. Make the standard the default template and let a team deviate with a recorded reason and its own unit-cost line on the FinOps dashboard. Most teams choose the template when the number has their name on it.

> 🔗 **Go deeper:** [Cosmos DB: index everything, then take it back](#db-indexing/h-cosmos-db-index-everything-then-take-it-back) · [12. Cosmos DB: read query and index metrics](#db-execution-plans/h-12-cosmos-db-read-query-and-index-metrics)

### Q215. Key lookups blow a 15 ms fraud read budget

> **Scenario.** A card issuer's real-time fraud scoring reads each card's last 30 days of transactions from Azure SQL Hyperscale within a 15 ms read budget. A nonclustered index on card ID drives key lookups for every row: about 90 for a typical card but 20,000 for heavy business cards, whose p99 reaches 45 ms when pages are not in local cache. Do you build a covering index, recluster by card, precompute rolling aggregates or move features to another store, and what does each cost on the write path?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** before approving a card payment, the fraud engine looks at the card's last month of spending, and it has 15 ms to do so. For most cards that's 90 transactions and easy. For busy business cards it's 20,000, each fetched with a separate trip into the main table, and when those pages aren't cached nearby the check runs three times over budget. Slow fraud checks mean either declined payments or fraud let through.

**The everyday analogy:** a hospital index card lists where each of a patient's visit records is filed. For most patients that's a few trips to the basement. For a patient with 20,000 visits, the clerk makes 20,000 trips, because the records are filed by date, not by patient. Putting a summary sheet in the index drawer, or filing each patient's records together, saves the walk. Where the analogy breaks: some of the basement is in another building (Hyperscale page servers), so a trip that misses the local shelves costs far more than one that hits them.

#### Architectural answer

**1. Root cause / core challenge**

The nonclustered index finds the card's row locators quickly, but every column it doesn't carry needs a **key lookup** into the clustered index. The table is clustered by transaction time or ID, so a card's 20,000 rows sit on up to 20,000 different pages.

**The arithmetic of pages touched:**

- Key lookups: up to 20,000 random clustered pages, about 160 MB of 8 KB pages, for one card.
- Covering range: 20,000 rows × about 60 bytes of feature columns (illustrative) ≈ 1.2 MB, about **150 contiguous pages**.

That is more than a hundred times fewer pages. On Hyperscale it matters doubly: pages missing from the buffer pool and the local RBPEX cache are fetched from remote page servers, and a 20,000-page working set per heavy card can't stay hot across all cards. A typical card's 90 lookups are fine either way, which is why only business cards breach.

**How to prove it:** actual plans show the Key Lookup operator with 20,000 executions and the `ActualPageServerReads` attribute; Query Store page-server reads per execution for the scoring query; p99 split by card size class in the fraud service's traces.

**2. Production architectural fix**

1. **Covering index first (days, contained).** Replace the card index with `(card_id, txn_time DESC) INCLUDE (amount, mcc, country, channel, outcome)`, built online. The 30-day read becomes one range seek over about 150 pages. Write cost: one existing index row per insert gets wider, adding log bytes per transaction but no extra index.
2. **Bound the read.** Select only the feature columns and filter on `txn_time` for 30 days, so the index range never grows with card history.
3. **Precompute rolling aggregates for heavy cards.** Keep daily buckets per card (count, sum, distinct merchants, max amount) updated as transactions post. The model reads 29 bucket rows plus today's raw rows, a few hundred rows at most. Update buckets asynchronously from the change stream, and keep today's window raw so burst fraud in the last minutes is still seen. That lag is the cost to watch.
4. **Keep reclustering and a separate feature store as later options.** Both are bigger bets, covered in the table.
5. **Guardrail.** Alert on page-server reads per scoring query, and load-test with a synthetic 20,000-transaction card in every release.

```sql
-- shape only - check the current docs
CREATE INDEX ix_txn_card_time
ON dbo.card_txn (card_id, txn_time DESC)
INCLUDE (amount, mcc, country, channel, outcome)
WITH (ONLINE = ON, DROP_EXISTING = ON);
```

**3. Key trade-offs**

| Option | Read gain | Write-path cost |
|---|---|---|
| Covering index | About 100 times fewer pages for heavy cards | Wider index rows: more log per insert and more storage |
| Recluster by card and time | Every column covered, no lookups at all | Inserts land mid-tree per card, causing page splits; every other index carries the wider key; a large online migration |
| Daily aggregates | Reads of a few hundred rows, flat for any card | A second write per transaction or an async pipeline with lag; bucket logic to test |
| External feature store | Sub-millisecond reads | Dual writes, consistency drift and one more system in the authorisation path |

**Where this stops working:** if the model needs per-transaction sequences (for example, the last 500 events in order) rather than aggregates, even a covering index reads too much for very heavy cards. Then maintain a bounded, precomputed sequence per card in a low-latency store and accept the dual-write cost.

**Edge cases and exceptions:**

- **Late-arriving transactions.** Offline or reversed transactions post hours later and land in yesterday's bucket after it was computed. Recompute the affected bucket on late arrival, or the aggregate understates spend.
- **Cards that become heavy overnight.** A new fleet card can jump from 90 to thousands of transactions in a week. Classify by recent volume, not account type, and re-evaluate daily.
- **Failover to a cold replica.** After a failover the new primary's RBPEX cache is cold, and p99 rises for every card for a while. Point scoring reads at a warm high-availability replica, or pre-warm the hot ranges before shifting traffic.

#### Follow-up question and quick answer

> **Follow-up:** The fraud team says aggregates lose signal; they want raw rows. How do you keep the budget?
>
> **Quick answer:** Give them raw rows for the recent window that matters most (today and yesterday) and aggregates for the rest, and measure the model's lift with and without the older raw rows. If the lift is real, fund the feature store with that number; if not, the hybrid stays.

> 🔗 **Go deeper:** [Non-clustered indexes and the key lookup](#db-indexing/h-non-clustered-indexes-and-the-key-lookup) · [Covering indexes and INCLUDE](#db-indexing/h-covering-indexes-and-include) · [Q560. Hyperscale remote reads slow the nightly scan](#sa-m12/h-q560-hyperscale-remote-reads-slow-the-nightly-scan)

### Q216. Twenty ORM queries drive 70 percent of database load

> **Scenario.** A retail group's 60 services share eight PostgreSQL clusters, and `pg_stat_statements` shows 20 ORM-generated statements account for 70% of database time. Each team believes its queries are fine, DBAs see the generated SQL only after release, and the clusters have been scaled up twice this year. How do you introduce query budgets per endpoint, pre-release plan evidence and shared ownership of the top statements, and how do you show the board the scale-up it avoids?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** twenty database queries, written automatically by programming frameworks rather than by people, use most of the group's database capacity. Nobody owns them as a set: each team thinks its own are fine, and the database experts only see them once they're live. The group's answer so far has been to buy bigger servers, twice in a year.

**The everyday analogy:** a shared office kitchen where 20 recipes use 70% of the gas. Each cook thinks their dish is reasonable, the gas bill arrives monthly with no names on it, and the landlord's fix is a bigger gas supply. Put a meter on each hob and a name on each recipe, and the worst three get rewritten in a week. Where the analogy breaks: these "recipes" are generated by a framework, so the cook may never have seen the instructions their code produced.

#### Architectural answer

**1. Root cause / core challenge**

This is a visibility and ownership failure with a familiar technical tail. ORMs generate SQL from code, so the people who own the code rarely read the SQL, and the people who read the SQL don't own the code. Typical causes behind the top 20: N+1 loading, `SELECT` of every column for list screens, offset paging, missing composite indexes, and filters cast so an index can't be used.

**Worked example:** 70% of database time sits in 20 statements. If fixing them halves their time (illustrative; often more), the fleet frees 0.7 × 0.5 = **35% of database time**. Two scale-ups this year roughly doubled cores twice; 35% headroom is about one scale step not taken. That is the board's number, expressed in cores avoided and their annual cost from the group's own price sheet.

**2. Production architectural fix**

1. **Name the owner of every top statement.** Set `application_name` per service so `pg_stat_statements` and `pg_stat_activity` show who sent what. Attribute statements to endpoints from OpenTelemetry database spans, which carry the service and route. Note that `pg_stat_statements` groups by normalised statement, so two services sending identical SQL share one row; traces split them.
2. **Run a weekly top-statements review.** Thirty minutes, one DBA and the owners of the top 20. Each statement gets a named owning team, a DBA buddy and a target. The list is public, sorted by total time, and changes as fixes land.
3. **Set query budgets per endpoint.** For the 30 busiest endpoints, agree a maximum number of statements and of database milliseconds per request (for example, product page: 6 statements, 8 ms, illustrative). Enforce in two places:
   - In integration tests, count commands with the ORM's interceptor or statistics and fail the build over budget.
   - In production, derive statements per request from traces and alert on the trend.
4. **Make plan evidence part of the pull request.** A CI job runs the changed endpoints against a masked, production-sized dataset, captures the generated SQL and `EXPLAIN (ANALYZE, BUFFERS)` for new or changed statements, and posts them on the pull request. DBAs review only statements over the buffer budget, so they see the riskiest SQL before release instead of all SQL after it.
5. **Freeze scale-ups behind evidence.** The next scale-up request must show the top-20 status. Buying cores stays possible, but not as the first answer.
6. **Phase it.** Weeks 1 to 8: fix the top 20. Next quarter: budgets on the 30 busiest endpoints. After that: CI plan evidence for every service.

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

**Who decides and how success is measured.** The architecture board sets the budget policy; the data platform group owns the tooling and the review; product teams own the fixes. Measure database vCore-seconds per 1,000 orders, the share of time in the top 20, and months since the last scale-up.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Weekly top-20 review | Fast wins, shared language | DBA time; needs a chair with authority |
| Endpoint budgets in tests | Stops regressions at source | Budgets must be tuned; teams will contest them |
| CI plan evidence | DBAs see risky SQL before release | A production-sized masked dataset to build and refresh |
| Keep scaling up | No process change | Cost compounds; the next bad query eats the new headroom |

**Where this stops working:** if the load is inherent rather than wasteful (for example, the top statements are already index seeks returning exactly what the page needs), budgets only shuffle the work. Then the lever is architectural: caching, read replicas or a read model per access pattern.

**Edge cases and exceptions:**

- **`IN` lists explode the statement count.** Some ORMs generate a different statement for every list length, so one logical query appears as hundreds of rows and drops off the top 20. Use array parameters (`= ANY($1)`) so it groups as one.
- **ORM upgrades change SQL for everyone at once.** A framework version bump can rewrite thousands of statements overnight. Treat ORM upgrades as a performance change and run the plan-evidence job across all services first.
- **Budgets get gamed.** A team over its statement budget may split work across two internal calls. Budget the user-facing request end to end from traces, not per service.

#### Follow-up question and quick answer

> **Follow-up:** The board asks why it should fund this instead of one more scale-up, which is "only a config change".
>
> **Quick answer:** Show both lines for 12 months: scale-up cost recurs every month and buys headroom that the same habits use up, while the programme is a one-off cost that frees about a third of the fleet's time. Then show vCore-seconds per 1,000 orders falling month by month so the saving is visible, not promised.

> 🔗 **Go deeper:** [Q211. Feed page issues 151 queries per render](#perf-m05/h-q211-feed-page-issues-151-queries-per-render) · [10. PostgreSQL: plans, top statements and generic plans](#db-execution-plans/h-10-postgresql-plans-top-statements-and-generic-plans) · [Q187. Four hundred small regressions slow the feed](#perf-m04/h-q187-four-hundred-small-regressions-slow-the-feed)

### Q217. Jsonb GIN indexes outgrow the profile table

> **Scenario.** A social network keeps 900 million user profiles in PostgreSQL with flexible attributes in a jsonb column. Over two years, 30 feature teams added GIN indexes for their own filters; the indexes are now three times the size of the table, profile updates take 18 ms instead of 3 ms, and replicas lag during peak sign-ups. How do you decide which attributes deserve real columns, which indexes survive, and who governs a shared table that every team writes to?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the user-profile table lets teams store any extra fields they like in one flexible column. Thirty teams each added their own search index on it, and now the indexes are three times bigger than the data. Every profile change has to update all of them, so saving a profile takes six times longer and the read copies of the database fall behind during sign-up rushes.

**The everyday analogy:** a block of flats has one shared notice board, and 30 residents' committees each keep their own card catalogue of everything pinned on it. Every time someone moves a notice, all 30 catalogues must be updated, even the ones that only track lost cats. Where the analogy breaks: in PostgreSQL, changing any part of the flexible column counts as "moving the notice" for every index on that column, even when the change touched an attribute no catalogue cares about.

#### Architectural answer

**1. Root cause / core challenge**

Three mechanisms compound.

- **No more HOT updates.** PostgreSQL can update a row without touching indexes (a HOT update) only if the update changes no column referenced by an index, and the page has room. With GIN and expression indexes on the jsonb column, every update that touches any attribute is non-HOT, so it inserts new entries into **every index on the table**, B-trees included.
- **GIN on whole documents is big.** The default `jsonb_ops` class indexes every key and value, so each profile adds many entries per GIN index. Thirty such indexes explain indexes at three times the table.
- **WAL volume.** Every extra index entry is WAL, and replicas must replay it single-file. Peak sign-ups multiply writes, so replay falls behind.

The 3 ms to 18 ms update is the sum: more index entries per update, plus GIN pending-list cleanups that occasionally land on a foreground update.

**How to prove it:**

- `pg_stat_user_tables`: `n_tup_hot_upd` as a share of `n_tup_upd`, likely near zero.
- `pg_stat_user_indexes`: `idx_scan` per index over a quarter of daily snapshots (counters can reset), plus `pg_relation_size`.
- `pg_stat_statements`: `wal_bytes` per call for the profile update.
- Replica replay lag against write rate during sign-up peaks.

**Worked example:** if an update writes the heap row plus 30 GIN index entries instead of a heap-only change, WAL per update grows by an order of magnitude (illustrative; measure `wal_bytes` before and after). Restoring HOT updates for the common case removes nearly all of it.

**2. Production architectural fix**

1. **Split volatile from indexed data.** Move frequently updated fields (last seen, counters, settings toggles) out of the jsonb column into a narrow side table, or into typed columns that no index references. Most profile writes then become HOT again. This is the biggest single win.
2. **Promote attributes that many teams filter on.** An attribute becomes a real column when it is used in filters by several teams or high-traffic paths, has a stable type, and is selective. Give it a B-tree, partial if most rows are null. Backfill in throttled batches.
3. **Cut the GIN indexes.** For each index: owner named? `idx_scan` above zero over a quarter? If unowned or unused, announce, wait two weeks, then `DROP INDEX CONCURRENTLY`. Survivors that only need containment (`@>`) move to `jsonb_path_ops`, which supports fewer operators but performs better for those it does. Narrow expression indexes on one key beat a GIN on the whole document.
4. **Serve niche filters elsewhere.** Ten teams filtering on their own attributes don't need the master table. Feed a search index or a team read model from change data capture and query that.
5. **Govern the table as a product.** The profile platform team owns the table and its schema. Rules:
   - New indexes or promoted attributes go through a short design review with a write-cost estimate.
   - A write budget: profile update p99 at most 5 ms and WAL per update under a set figure (both illustrative), checked in a pre-production replay.
   - Every index has a named owner team in a catalogue; unowned indexes are dropped on notice.
   - The architecture forum settles disputes; success is HOT ratio, update p99 and replica lag at peak.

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
| Side table for volatile fields | HOT updates return; WAL drops | A join or second read for some screens |
| Promote attributes to columns | Small B-trees, typed data, good statistics | Migrations and backfills on 900 million rows |
| Drop unowned GIN indexes | Large write and storage saving | Some team's filter gets slow; give notice and an alternative |
| Read models via CDC | Teams filter freely, off the write path | Lag of seconds; more pipelines to run |

**Where this stops working:** if most teams genuinely need ad hoc filtering on arbitrary attributes in real time, PostgreSQL is the wrong store for that access pattern. Keep the profile of record in PostgreSQL and put discovery and segmentation in a search or analytical engine.

**Edge cases and exceptions:**

- **Backfill is itself a write storm.** Promoting an attribute updates 900 million rows, non-HOT, with WAL to match. Batch it, throttle on replica lag, and pause during sign-up peaks.
- **Mixed types inside jsonb.** The same key may hold `"42"` in some rows and `42` in others. A cast in the backfill fails halfway; profile the values first and decide how to coerce them.
- **`DROP INDEX CONCURRENTLY` can't run inside a transaction block,** so migration tools that wrap every step in a transaction will fail on it. Run it as a separate, non-transactional migration step.

#### Follow-up question and quick answer

> **Follow-up:** A team argues its GIN index is only "a few gigabytes". Why should it go?
>
> **Quick answer:** Its size isn't the cost; its effect on every update is. Any index on the jsonb column makes all profile updates non-HOT, so one small index can cost as much write time as a large one. Offer the team a read model or a promoted column, and drop the index once that works.

> 🔗 **Go deeper:** [HOT updates and fillfactor: the update that skips the indexes](#db-postgres-mvcc/h-hot-updates-and-fillfactor-the-update-that-skips-the-indexes) · [Q604. Growing jsonb document rewritten at every step](#sa-m13/h-q604-growing-jsonb-document-rewritten-at-every-step) · [Q603. One updated at index that tripled WAL](#sa-m13/h-q603-one-updated-at-index-that-tripled-wal)

> **Mini-challenge:** *(Solution Architect)* A marketplace's seller portal lists orders 50 to a page with `OFFSET`, served from PostgreSQL through Npgsql auto-prepare. Most sellers have about 2,000 orders; 40 mega-sellers have 12 million each, and their reconciliation scripts walk every page nightly. Each page then fetches every order's buyer with its own 0.5 ms query. The team proposes `force_custom_plan` server-wide plus a bigger SKU. How much work is one mega-seller's nightly walk, and what would you ship instead?

<details><summary>Answer</summary>

12 million ÷ 50 = 240,000 pages. `OFFSET` produces and discards every earlier row, so page k reads 50k rows: 50 × (240,000 × 240,001 ÷ 2) ≈ **1.4 trillion rows** for a 12-million-row walk, about 120,000 times the useful work ([Q213](#perf-m05/h-q213-deep-offset-pages-from-crawlers-burn-catalogue-cpu)). The buyer lookups add 12 million queries, about 6,000 seconds (100 minutes) of serial database time ([Q211](#perf-m05/h-q211-feed-page-issues-151-queries-per-render)).

Neither proposal touches that. A bigger SKU just scans faster, and `force_custom_plan` server-wide throws away plan reuse for every statement to treat one query's sensitivity to its parameter ([Q209](#perf-m05/h-q209-generic-plan-after-five-runs-slows-whale-accounts)).

Ship a keyset cursor on an index over `(seller_id, created_at DESC, order_id DESC)`. Every page becomes a seek plus 50 rows, the same plan for a small seller and a giant, so generic plans stop mattering. Batch buyers with `= ANY($1)`: 2 queries a page, not 51. Better still, give reconciliation a bulk export job instead of the UI's API.

</details>

## Connection pools, thread pools and async starvation (Q218–Q226)

### Q218. Card-scheme calls exhaust SNAT ports to one endpoint

> **Scenario.** A payment orchestrator on AKS sends 6,000 authorisations a second to one card-scheme endpoint through a NAT gateway with a single public IP. The client opens a new TLS connection per call, and at peak 2% of calls fail to connect while the scheme reports nothing wrong. Using the gateway's documented 64,512 SNAT ports per IP, its 50,000-connection limit per IP to one destination and its port reuse timers, show why it fails. Do you add IPs, pool connections or both?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every card payment opens a brand-new secure connection to the card scheme, uses it once and throws it away. The network gateway can only keep a limited number of connections to one destination, and each discarded connection keeps its slot reserved for about a minute afterwards. At peak the slots run out and some payments can't even connect, while the card scheme sees nothing wrong because those calls never reach it.

**The everyday analogy:** a valet stand outside one restaurant has 50,000 parking tickets. Each guest's ticket is used for a two-minute visit, but after the car leaves, the ticket sits in a drying rack for 65 seconds before it can be reissued. At 6,000 guests a second, the rack fills long before the book runs out of fresh tickets. Where the analogy breaks: tickets for a different restaurant can be reused at once, because the same SNAT port can serve different destinations at the same time; it's only the one busy destination that starves.

#### Architectural answer

**1. Root cause / core challenge**

Learn's NAT Gateway documentation gives the numbers:

- Each public IP gives **64,512 SNAT ports**.
- Connections to the same destination need different ports, and a gateway supports up to **50,000 concurrent connections per public IP to the same destination endpoint**.
- A port closed with FIN is held for **65 seconds** before reuse to the same destination; with RST, **16 seconds**. Learn adds that the timers may change, so don't build on them precisely.

Ports held ≈ new connections a second × (connection life + hold-down):

- With FIN closes: 6,000 × about 65 s ≈ **390,000** ports needed, nearly eight times one IP's 50,000.
- With RST closes: 6,000 × 16 s = **96,000**, still almost double.

So one IP sustains only about 50,000 ÷ 65 ≈ 770 new connections a second (FIN) or about 3,100 (RST).

**Reading the 2% honestly.** If every call truly opened a connection, the arithmetic predicts most calls failing, not 2%. So the client is probably reusing connections most of the time (many HTTP clients open new ones only when all pooled connections are busy) and the real open rate sits just above the ceiling, rising when scheme latency rises. Prove which, rather than guess:

- NAT gateway `SNATConnectionCount` split by `ConnectionState`: any `Failed` volume above zero indicates exhaustion or the per-destination limit.
- `TotalConnectionCount` against the limits.
- Client-side TLS handshakes a second (a counter in the HTTP client or a span attribute). Handshakes per call near 1 is the smoking gun.

**2. Production architectural fix**

1. **Pool connections. This is the fix.** By Little's law, in-flight connections = 6,000 a second × call time. At 60 ms (illustrative), that is **360 connections** across the fleet: under 1% of one IP's per-destination budget, with no hold-down churn. Configure one long-lived client per destination with a bounded pool, and keep connections warm:
   - idle timeout below NAT Gateway's 4-minute TCP idle default, or TCP keepalives, so the gateway doesn't silently drop idle flows;
   - a connection lifetime of a few minutes so DNS changes at the scheme are picked up;
   - HTTP/2 if the scheme supports it, multiplexing many calls per connection.
2. **Add a second IP for headroom and resilience, not as the fix.** Adding IPs to cover per-call connections would need eight to ten IPs at FIN timers, close to the gateway's limit of 16, and it scales the problem rather than removing it. Two IPs give headroom for retries and spikes.
3. **Check the scheme's allowlist first.** Card schemes usually allowlist source IPs. A new IP that isn't registered fails in a new way, so file the change before attaching it.
4. **Use a zone-redundant gateway.** StandardV2 spans zones by default; a zonal Standard gateway takes the payment path down with its zone.
5. **Guardrail.** Alert on `Failed` SNAT connections above zero (Learn's recommended alert) and on handshakes per call above a small threshold.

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
| Pool connections | Removes churn; saves a TLS handshake per call (latency and CPU) | Bounded pools queue under spikes; must handle stale connections |
| Add IPs only | No code change | Needs about eight IPs at FIN timers; allowlist changes; churn and handshake cost remain |
| Both | Headroom plus efficiency | A second IP to register and monitor |

**Where this stops working:** if the scheme closes idle connections aggressively or caps concurrent connections per source IP below your Little's-law need, pooling hits the scheme's limit instead of yours. Then agree connection limits with the scheme and spread load across registered IPs.

**Edge cases and exceptions:**

- **Node-level port exhaustion.** With overlay pod networking, pod traffic leaving the VNet is translated to the node's IP first. Linux's default ephemeral range is about 28,000 ports per source IP, and the side that closes first holds TIME_WAIT. Per-call connections can exhaust a node before the gateway; pooling fixes both.
- **A pool that is too small.** If scheme latency triples during an incident, a pool sized for 60 ms queues requests inside the client. Size the cap from peak latency, and time out waits for a connection quickly so the orchestrator can fail fast.
- **Raising the idle timeout makes it worse.** Learn notes that a longer TCP idle timeout holds ports longer and exhausts inventory sooner. Keep the 4-minute default and use keepalives.

#### Follow-up question and quick answer

> **Follow-up:** The security team wants a fresh TLS session per authorisation for "isolation". How do you answer?
>
> **Quick answer:** TLS already isolates each record cryptographically; a new handshake per call adds no meaningful protection, costs a round trip and CPU, and causes the outage you just analysed. Offer connection lifetimes of a few minutes and certificate pinning or mutual TLS on the long-lived connections instead.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Q135. SNAT exhaustion on App Service payment calls](#sa-m03/h-q135-snat-exhaustion-on-app-service-payment-calls) · [Q222. Partner connection budgets across 300 bank services](#perf-m05/h-q222-partner-connection-budgets-across-300-bank-services)

### Q219. Blocking JDBC call stalls a reactive event loop

> **Scenario.** A grocery platform's basket-pricing service runs on a reactive Java stack with eight event-loop threads per pod. A new promotion lookup calls a JDBC repository directly on the event loop, taking 15 ms. At 3,000 requests a second per pod, p99 jumps from 25 ms to 1.8 s while CPU sits at 30%, and adding pods barely helps. Why does one blocking call degrade every request on the pod, how do you prove it, and do you offload, go fully non-blocking or change the threading model?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the pricing service handles thousands of requests with just eight workers, which only works if no worker ever stands still. A new feature makes workers wait 15 ms for the database, and while one waits, every request assigned to that worker waits too. Baskets take nearly two seconds to price even though the servers look mostly idle.

**The everyday analogy:** a drive-through with eight windows, each serving a whole lane of cars. One day the cashier at a window has to walk to the storeroom for 15 seconds whenever someone orders the new promotion. Every car in that lane waits, including those who only wanted a coffee, while the cashier's hands are idle. Where the analogy breaks: a reactive event loop is fixed to its connections, so cars can't switch lanes when one window stalls, unlike real drivers who would.

#### Architectural answer

**1. Root cause / core challenge**

A reactive server multiplexes thousands of connections onto a few event-loop threads. Each connection is bound to one loop for its lifetime. The model assumes every piece of work on a loop takes microseconds and never waits. A JDBC call is blocking I/O: the thread sleeps in a socket read for 15 ms, and every other request queued on that loop waits behind it. That is head-of-line blocking, so CPU stays at 30% because threads are waiting, not working.

**Worked example (capacity per pod):**

- Offered load per loop: 3,000 ÷ 8 = 375 requests a second.
- If every request did the lookup, each loop could finish at most 1,000 ÷ 15 ≈ 67 a second, so the pod would cap near 530 a second and collapse completely.
- So the lookup must hit only some requests. If about one in eight does (illustrative), each loop spends 375 × 0.125 × 15 ms ≈ 0.70 s of every second blocked, plus its normal work. That is close to saturation, with service times that are either tiny or 15 ms: exactly the mix that produces a long queueing tail like 1.8 s.

**Why more pods barely help:** they lower the average, but the tail is set by requests that land behind a blocked loop, and keep-alive connections from upstream stay pinned to existing pods and loops. If the JDBC pool is small, the loop can also block waiting for a database connection, far longer than 15 ms.

**How to prove it:**

- A thread dump or Java Flight Recorder profile shows event-loop threads (for Reactor Netty, `reactor-http-nio-*`) inside JDBC socket reads.
- BlockHound in an integration test throws as soon as a blocking call runs on a non-blocking thread, naming the call site.
- Event-loop pending-task metrics climb with the promotion traffic share, and traces show the queueing gap before the handler starts.

**2. Production architectural fix**

1. **Offload today.** Wrap the repository call so it runs on `Schedulers.boundedElastic()`, the scheduler Reactor provides for blocking work. Its threads are capped (by default ten times the CPU cores) and excess tasks queue, so it can't create unbounded threads. The loop stays free; the 15 ms is paid on a worker thread.
2. **Cache the promotions.** Promotion rules change rarely. An in-process cache with a short TTL, refreshed in the background, removes almost all lookups, which matters more than where they run.
3. **Durable choice: one model per service, not a mix.**
   - **Fully non-blocking:** an R2DBC driver for the promotions query. Consistent with the stack, but every library in the path must be non-blocking forever, and the next JDBC call repeats the incident.
   - **Change the threading model:** move the service to a thread-per-request server on virtual threads. Blocking JDBC is then cheap, because a waiting virtual thread unmounts from its carrier. Since JDK 24 (JEP 491), `synchronized` blocks no longer pin carriers, though native frames still do.
   For a service whose dependencies are mostly blocking libraries, virtual threads are usually the lower-risk long-term answer.
4. **Guardrail.** Run BlockHound in CI integration tests for every reactive service, and alert on event-loop pending tasks.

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
| Offload to boundedElastic | Hours to ship; loops freed | Extra hops and threads; the worker queue can grow; needs a timeout |
| R2DBC, fully non-blocking | Best resource efficiency | Driver maturity, harder debugging, constant vigilance on every library |
| Virtual threads | Plain blocking code, high concurrency | A framework migration; native-frame pinning still possible |
| Cache promotions | Removes most calls | Staleness; promotions start a little late |

**Where this stops working:** offloading only moves the wait. If the promotions database slows to 200 ms, the bounded scheduler's threads fill, tasks queue, and you are back to a queue, just on another pool. Then the timeout and the cache decide the outcome, not the scheduler.

**Edge cases and exceptions:**

- **Blocking hides in libraries.** A logging appender, a DNS lookup or a token fetch can block just like JDBC. BlockHound catches them in tests; production traces of loop stalls catch the rest.
- **Context loss on offload.** Moving work to another thread can drop tracing or security context if it is held in thread-locals. Use the stack's context propagation, or the offloaded spans arrive orphaned.
- **Falling back without telling anyone.** `onErrorReturn(Promotions.none())` keeps baskets fast but silently drops discounts. Emit a metric for every fallback and alert on it, or shoppers find out first.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the number of event-loop threads from 8 to 64?
>
> **Quick answer:** It dilutes the damage without removing it: each blocked loop still stalls every connection bound to it, and you've built a slow thread-per-request server with extra complexity. If you want many threads that may block, adopt a model designed for it, such as virtual threads.

> 🔗 **Go deeper:** [Q224. Virtual threads for 120 retail Java services](#perf-m05/h-q224-virtual-threads-for-120-retail-java-services) · [Q401. Sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool)

### Q220. Reconnect storm after failover pins database CPU

> **Scenario.** A messaging app's 900 pods each keep a minimum pool of 20 PostgreSQL connections. After a planned failover, all 18,000 connections reconnect within seconds; each TLS and SCRAM handshake costs the server tens of milliseconds of CPU, so the new primary sits at 100% CPU on authentication for four minutes and message sends time out. How do you size minimum pools, add jitter and backoff, or put a pooler in front, so failover recovers in seconds rather than minutes?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every app server keeps 20 database connections open, just in case. When the database fails over to its standby, all 18,000 connections try to reconnect at the same moment, and setting up each secure login costs the database real effort. The new database spends four minutes doing nothing but logins, and users' messages fail to send for the whole time.

**The everyday analogy:** after a power cut, every fridge, air conditioner and water pump in a neighbourhood restarts the instant the power returns, and the surge trips the substation again. Utilities restore power street by street for that reason. Where the analogy breaks: most of these "appliances" didn't need to be on at all, since the app only uses a small fraction of its connections at any moment; the fix is fewer appliances, not only a slower restart.

#### Architectural answer

**1. Root cause / core challenge**

Minimum pools turn a failover into a synchronised connection storm. Each new PostgreSQL connection forks a backend process and performs a TLS handshake and SCRAM-SHA-256 authentication (4,096 iterations by default), all on the server's CPU.

**Worked example:**

- 18,000 connections × 30 ms of CPU (illustrative "tens of ms") = **540 CPU-seconds** of handshakes.
- On a 16-vCore server (illustrative) that is about 34 seconds of full CPU, if done once.
- Four minutes at 100% on 16 vCores is 3,840 CPU-seconds, about **seven times** that.

The extra work is waste: clients give up on slow handshakes (Npgsql's connect `Timeout` defaults to 15 s) and retry, while the server finishes handshakes nobody waits for. That is a metastable loop: overload causes retries that sustain the overload.

**A fact check on the scenario.** On Azure Database for PostgreSQL flexible server, the default maximum is 5,000 connections (4,985 for users) even on the largest SKUs. So 18,000 connections means either `max_connections` was raised, which Learn advises against, or about 13,000 attempts are refused with "too many clients" after paying for a process fork and much of the handshake, then retried. Either way, the pool design is the problem.

**How much does the app actually need?** By Little's law, busy connections = queries a second × query time. At 60,000 queries a second × 2 ms (illustrative), that is **120 busy connections** for the whole fleet, against 18,000 held open.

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

1. **Shrink minimum pools.** Npgsql's `Minimum Pool Size` defaults to 0; set it to 0 to 2. Size `Maximum Pool Size` per pod from Little's law at peak with headroom, not habit. This alone cuts the storm by an order of magnitude.
2. **Jitter and back off.** On connection failure, retry with exponential backoff and full jitter (for example, a random delay up to 1 s, doubling to a cap of 30 s; illustrative). Limit each pod's connection opens to a few a second, so 900 pods ramp in a spread rather than a spike. Stagger readiness so pods don't all warm their pools at once.
3. **Put a pooler tier in front, close to the app.** Run PgBouncer in transaction mode as a deployment in the AKS cluster, several replicas because PgBouncer is single-threaded. The pods' TLS handshakes then land on pooler CPU spread across nodes, and only the pooler's server pools (say 200 connections, illustrative) reconnect to the new primary: 200 × 30 ms = 6 CPU-seconds, recovered in well under a second of server time.
4. **Why not the built-in PgBouncer here?** It runs on the same VM as the database, is single-threaded and allows 5,000 clients by default. It saves backend forks and SCRAM work, but 18,000 client TLS handshakes would still hit the database VM and exceed its client limit. It suits fleets of hundreds of clients, not this one.
5. **Tell clients about the failover cleanly.** Use the server's DNS name (it follows the primary), keep DNS caching short in the client, and treat the first errors after failover as expected, with circuit breaking on the message-send path so users see "sending..." rather than failures.
6. **Guardrail.** Rehearse planned failover monthly in pre-production at full pod count; alert on connection attempts a second and on time to recover sends.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Small minimum pools | Removes most idle connections | First requests after idle pay a connect |
| Jitter and rate-limited opens | Spreads the surge | Slightly slower full warm-up |
| Pooler tier on AKS | Database sees a few hundred connections | A new hop, a component to run, transaction-mode limits |
| Built-in PgBouncer | Managed, no new deployment | Same VM, single thread, 5,000 client default |
| Lower `scram_iterations` | Cheaper handshakes | Weaker protection of stored passwords; needs password resets |

**Where this stops working:** if the app needs session state (advisory locks, temporary tables, session settings), transaction pooling breaks it. Those paths need dedicated session connections, kept few and outside the pooler.

**Edge cases and exceptions:**

- **The pooler restarts too.** If pooler pods restart with the failover, 18,000 clients reconnect to them instead. Spread pooler replicas across zones and give clients the same jitter, so the pooler tier absorbs a wave it can survive.
- **Prepared statements through the pooler.** Transaction mode needs protocol-level prepared statement support enabled (`max_prepared_statements` in PgBouncer), or drivers that auto-prepare fail after the switch.
- **Connection lifetime limits.** Npgsql 9 recycles connections after an hour by default. With 18,000 connections opened in the same minute, they all expire together an hour later: a smaller, scheduled storm. Jitter the lifetime too.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't you just scale the database up for the failover window?
>
> **Quick answer:** Scaling restarts the server, so it would trigger another reconnect wave, and a bigger CPU only shortens a storm made mostly of wasted, retried handshakes. Remove the storm: fewer idle connections, jittered retries and a pooler that absorbs the client side.

> 🔗 **Go deeper:** [Q617. Sizing client pools, PgBouncer and connection limit](#sa-m13/h-q617-sizing-client-pools-pgbouncer-and-connection-limit) · [Q240. Jittered reconnects for 50,000 IoT gateways](#sa-m05/h-q240-jittered-reconnects-for-50-000-iot-gateways) · [PgBouncer: pool modes and how transaction pooling works](#db-postgres-scale/h-pgbouncer-pool-modes-and-how-transaction-pooling-works)

### Q221. Redis timeouts that are really thread-pool starvation

> **Scenario.** During a sale, a marketplace's .NET cart API logs thousands of StackExchange.Redis timeouts, and the team asks for a larger Azure Managed Redis tier. Redis server latency stays under 1 ms. The timeout messages show busy worker threads far above the thread pool's minimum, and the service still makes synchronous calls to a tax provider. How do you read the evidence to prove the client, not Redis, is the bottleneck, and what do you change before buying a bigger cache?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** during a sale, the cart service keeps reporting that the cache is too slow. The cache itself answers in under a millisecond. The real problem is that the cart service's own workers are tied up waiting on a slow tax calculation, so nobody is free to pick up the cache's quick answers. A bigger cache would cost more and change nothing.

**The everyday analogy:** a restaurant's waiters stand at the phone on hold to a supplier, one call each, while finished dishes pile up at the kitchen pass and go cold. The manager blames the kitchen for slow food. Where the analogy breaks: the restaurant can hire more waiters only slowly, about one every half second in the .NET thread pool's case, which is why the backlog snowballs during a rush instead of clearing.

#### Architectural answer

**1. Root cause / core challenge**

The timeout message is client-side evidence. Read it as Learn's troubleshooting guide does:

- **`WORKER: (Busy=..., Min=...)` with Busy far above Min.** Learn's Redis FAQ explains that once busy threads reach the minimum (by default, the number of processors), the pool adds threads slowly, at about one per 500 ms, so each extra thread can cost a 500 ms delay. Newer .NET versions inject faster for some blocking waits, but still far slower than a sale burst.
- **A large `in:` value.** That many bytes have arrived at the client's socket but haven't been read by the application. Redis has already answered.
- **Server metrics are calm.** Redis CPU and server latency are low, while the `Errors` metric with type `UnresponsiveClients` shows clients not keeping up.

The cause is the synchronous tax call. Each one parks a thread pool thread for the provider's response time.

**Worked example (illustrative):** 500 cart requests a second per pod × a 200 ms synchronous tax call = **100 threads** blocked at any moment (Little's law). A 4-core pod starts with a minimum of 4. At one new thread per 500 ms, growing to 100 takes about 48 seconds, and Redis completions, which also need pool threads, queue for all of it. They time out even though Redis replied in under a millisecond.

**How to prove it, in one afternoon:**

- `dotnet-counters`: thread pool queue length high, thread count climbing slowly, CPU modest.
- Traces: the Redis dependency span's duration includes the queueing time inside the client.
- A control: a small probe pod that only calls Redis, with no tax calls, sees sub-millisecond latency throughout the sale.

**2. Production architectural fix**

1. **Bandage before the next peak.** Raise the minimum worker threads with `ThreadPool.SetMinThreads` before the host starts. Learn suggests 200 to 300 as a starting point, then test. This hides the problem; it doesn't fix it.
2. **Make the tax call asynchronous.** `await` an async `HttpClient` call with a timeout, through `IHttpClientFactory`. A waiting call then holds no thread at all. This is the real fix.
3. **Bulkhead the tax dependency.** Limit concurrent tax calls (a concurrency limiter or a separate client with a bounded pool), with a circuit breaker. When the provider slows, cart requests fail fast or use a cached rate instead of consuming the pool.
4. **Cache tax results.** Rates depend on product category and destination, not on the shopper. A cache keyed by those removes most calls during a sale.
5. **Use only async Redis APIs.** Remove any `.Result` or synchronous StackExchange.Redis calls on request paths, so Redis completions never need a blocked thread to finish.
6. **Then size the cache from server evidence.** Buy a larger tier only if Redis CPU, bandwidth or memory approach limits. Today they don't.
7. **Guardrail.** Alert on thread pool queue length staying above zero, and on `UnresponsiveClients` errors; replay the sale curve in a load test that includes the tax provider's slow tail.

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
| Raise MinThreads | Works today, no code change | More threads, memory and context switching; masks the bug |
| Async tax call | Removes the starvation | Code change through every layer that calls tax |
| Bulkhead and breaker | One slow dependency can't take the pod | Needs a fallback policy for tax, agreed with finance |
| Bigger Redis tier | Nothing, here | Higher cost every hour; the timeouts stay |

**Where this stops working:** if, after the async fix, Redis server CPU or bandwidth does approach its limit (large values, hot keys, long-running commands), the evidence flips: server-side latency rises and `in` stays small. Then scale out shards or fix the data shape, and buy capacity on that evidence.

**Edge cases and exceptions:**

- **High client CPU looks the same.** Learn notes that a busy client host also produces large `in` values. Check system-wide CPU on the node, not just the process, before blaming the thread pool.
- **The tax fallback has legal weight.** Serving a cached or estimated tax during an outage may be acceptable for display but not for the final charge. Recalculate at payment, and log every order priced with a fallback.
- **A single multiplexer is right, but not a cure.** StackExchange.Redis wants one long-lived `ConnectionMultiplexer`; creating more won't help when the threads that read its responses are starved.

#### Follow-up question and quick answer

> **Follow-up:** The team raised MinThreads and the timeouts stopped. Why not stop there?
>
> **Quick answer:** Because the pod now holds hundreds of blocked threads, each with stack memory and scheduling cost, and the next slowdown at the tax provider needs even more. The setting proves the diagnosis; the async call and the bulkhead are the fix. Keep the higher minimum only until the async change is live.

> 🔗 **Go deeper:** [Q401. Sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool) · [Q93. Fourteen sequential Redis round trips per cart view](#perf-m02/h-q93-fourteen-sequential-redis-round-trips-per-cart-view) · [B. Latency and the hidden bottleneck](#sre-cheatsheet/h-b-latency-and-the-hidden-bottleneck)

### Q222. Partner connection budgets across 300 bank services

> **Scenario.** A bank's 300 services call 40 external partners, including credit bureaus, payment schemes and identity providers, through four different HTTP stacks. In the past year, nine incidents involved socket exhaustion, partner-side connection limits or connections pinned to a partner's retired IP after DNS failover. The CIO wants a standard. How do you define per-destination connection budgets, a shared client library and telemetry, and how do you enforce partner limits that span many teams' pods?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** hundreds of the bank's systems talk to the same few dozen outside companies, each wired up its own way. The partners accept only so many open lines from the bank in total, but nobody adds up how many everyone opens. So the bank trips over partner limits, runs out of lines of its own, or keeps talking to an address the partner has switched off.

**The everyday analogy:** a firm has a block of 200 rooms at a conference hotel, but every department books directly and nobody counts the total. On the busy night the hotel turns people away, and a few guests are still sent to the annexe the hotel closed last month because their confirmation predates the move. Where the analogy breaks: a hotel tells you the room count up front, whereas many partners publish no connection limit at all, so you often have to discover the budget by measuring where they start refusing.

#### Architectural answer

**1. Root cause / core challenge**

The nine incidents look different but share one cause: **connection policy lives in each process, while the limits that bite are global**. A partner's limit counts every connection from the bank's egress IPs, and the egress IPs' SNAT capacity is shared by every pod behind them. No single team can see either total.

Little's law turns this into numbers. If one credit bureau receives 2,000 calls a second at 250 ms, about **500 requests are in flight**, so HTTP/1.1 needs about 500 connections bank-wide (illustrative figures). When the bureau slows to 1 s, the same rate needs **2,000** in flight. A .NET `SocketsHttpHandler` has no per-server cap unless you set `MaxConnectionsPerServer`, so pods open more connections exactly when the partner is weakest; it refuses, clients retry, and the incident grows.

The three failure classes map to three mechanisms:

- **Socket and SNAT exhaustion.** New connection per call, or pools that churn. On Azure NAT Gateway each public IP gives 64,512 SNAT ports, connections to the *same* destination need different ports, a closed port is held for 65 s after FIN before reuse to that destination, and each IP supports up to 50,000 concurrent connections to one destination endpoint.
- **Partner-side limits.** The sum of 300 services' pools exceeds what the partner allows from your IPs.
- **Pinned connections.** Learn states that `HttpClient` resolves DNS only when it creates a connection and ignores TTL, so without `PooledConnectionLifetime` a healthy, busy connection lives for ever and keeps talking to the old IP after the partner's DNS failover.

**How to prove it:** .NET 8 and later emit `http.client.open_connections` with `server.address` and `network.peer.address`, and `http.client.request.time_in_queue`. One query shows open connections per partner per service, and any connection whose peer IP no longer appears in DNS.

**Worked example:** suppose 30 of the 300 services call the credit bureau, each with 10 pods (illustrative).

| Situation | Connections the bank opens |
|---|---|
| Each pod caps at 20 per destination | 30 × 10 × 20 = 6,000 |
| Uncapped pods during a 1 s slowdown | Up to 2,000 in flight, so up to 2,000 connections, all at once |
| Bureau's limit for the bank (illustrative) | 500 |

A "sensible" per-pod cap of 20 adds up to twelve times the partner's limit; only a bank-wide budget per destination holds.

**2. Production architectural fix**

1. **Inventory and budget (month 1).** A partner register records each of the 40 partners' contractual or measured connection and rate limits, DNS failover behaviour and owner. Allocate each budget by priority: card authorisation gets a guaranteed share, batch enrichment the rest, with 20% headroom (illustrative).
2. **One client library per stack, no per-team knobs for the dangerous settings.** Four stacks means four thin wrappers that enforce the same policy:
   - a per-destination connection cap derived from the budget divided by expected replicas;
   - a pooled connection lifetime of a few minutes, so DNS changes take effect;
   - connect and request timeouts, retries with jitter and a retry budget;
   - HTTP/2 where the partner supports it, so concurrency doesn't mean connections.
3. **Enforce the global limit centrally, not by arithmetic in pods.** Per-pod caps drift as replicas scale. Route partner traffic through an **egress gateway tier** per partner group (for example, Istio egress gateways or a small dedicated proxy fleet). The gateway owns one upstream pool per partner, sized to the budget, and fails fast when it is full; pods hold cheap, long-lived connections to the gateway.
4. **Give egress its own IPs.** Put the gateway tier behind a dedicated NAT Gateway with enough public IPs for SNAT headroom, and register those IPs with partners that allow-list.
5. **Telemetry standard.** Every stack emits the same four signals per destination: open connections, queue wait, connection age and peer IP. Alert on queue wait above a set value and on any connection older than its lifetime.
6. **Governance.** The integration platform team owns the library, gateway and register. The architecture review board makes the library a gate: new partner integrations without it don't pass.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Library only | No extra hop; quick | Per-pod caps don't add up to a global limit as replicas scale |
| Egress gateway | One enforceable pool per partner; one place to change | Extra hop (about 1 ms in-region, illustrative); a tier to run and scale |
| HTTP/2 to partners | Far fewer connections | Only where the partner supports it; one connection can become a head-of-line bottleneck |
| Short connection lifetime | DNS failover honoured | More TLS handshakes; churn costs SNAT ports |

**Where this stops working:** if a partner's limit is per client certificate or per API key rather than per IP, the gateway must also own those credentials. Otherwise teams bypass it with their own keys and the budget leaks again.

**Edge cases and exceptions:**

- **Envoy limits are per proxy.** Istio's connection-pool settings apply per destination host as seen by each calling proxy, so a limit of 100 on a `DestinationRule` used by 50 sidecars allows about 5,000. Put the hard limit on the egress gateway's own pool, not on every sidecar.
- **Partner DNS with a long TTL.** A 3-minute connection lifetime doesn't help if your resolver caches the old record for an hour. Include resolver and JVM DNS caching in the standard.

#### Follow-up question and quick answer

> **Follow-up:** A team says the egress gateway is a single point of failure for every payment. How do you answer?
>
> **Quick answer:** Run it zone-redundant and scaled out, one tier per partner group so one bad partner can't starve another, with its own SLO. It replaces 300 unbounded failure points with one bounded, observed one that fails fast instead of filling every service's thread pool.

> 🔗 **Go deeper:** [Q218. Card-scheme calls exhaust SNAT ports to one endpoint](#perf-m05/h-q218-card-scheme-calls-exhaust-snat-ports-to-one-endpoint) · [Q466. Static HttpClient pinned to a drained primary](#sa-m10/h-q466-static-httpclient-pinned-to-a-drained-primary) · [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns)

### Q223. Unbounded fan-out opens 40,000 sockets to a push provider

> **Scenario.** A social app's notification service sends a push to every follower when a creator posts, awaiting one task per follower with no concurrency limit. For a creator with 6 million followers, a single pod opens about 40,000 sockets to the push provider, which throttles the burst. Retries then double the load, and notifications for every other creator queue behind it for 25 minutes. How do you bound concurrency, batch requests and isolate large creators, and how do you size the limits?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** when a famous creator posts, the app tries to send six million phone notifications at once from one server. The push service pushes back, the app retries, and everyone else's notifications wait in line behind the celebrity for almost half an hour. Fans of small creators see posts long after they were news.

**The everyday analogy:** a cinema wants to tell 6 million members about a premiere, so one clerk picks up every phone line in the building and dials them all at once. The telephone exchange throttles the building, the clerk redials every dropped call, and nobody else in the cinema can phone out for the afternoon. Where the analogy breaks: a phone line carries one call, but one HTTP/2 connection to a push provider carries many requests at once, so the fix is fewer, busier connections rather than more lines.

#### Architectural answer

**1. Root cause / core challenge**

Three design errors compound:

- **Unbounded concurrency.** `Task.WhenAll` over 6 million sends starts work as fast as the loop runs. The pod's in-flight count is limited only by sockets and memory, which is why it reached about 40,000.
- **Retries without a budget.** Throttled sends retry at once, so load doubles exactly when the provider says slow down.
- **One shared queue.** Every creator's notifications share one pipeline, so one creator's burst is everyone's queue.

The sizing is Little's law. If the provider's quota lets this service send at a sustained rate *X* and each send takes 100 ms (illustrative), you need only *X* × 0.1 s in flight. At 20,000 sends a second that is **2,000 concurrent requests**. Over HTTP/2 at, say, 100 streams per connection (illustrative; respect what the provider advertises), that is **20 connections**, not 40,000. And 6 million ÷ 20,000 a second = **300 s** for the whole fan-out. That is the honest floor for a celebrity post, so the design goal is to deliver it in about five minutes *without* delaying anyone else.

Provider guidance points the same way. Firebase's scaling guide says to ramp gradually to maximum rate over at least 60 seconds, honour `retry-after` on `429` (defaulting to 60 s when absent), and retry `5xx` with exponential backoff and jitter. Its multi-token batch endpoint is deprecated in favour of per-message sends, so batching now means HTTP/2 multiplexing and fewer connections, not one giant request.

**How to prove it:** per-pod in-flight sends, open connections to the provider, `429` rate and queue age per creator tier. The 25-minute delay should show as queue age for small creators rising in step with one large creator's job.

**2. Production architectural fix**

1. **Turn the fan-out into a queue of chunks.** The post event creates fan-out jobs of, say, 1,000 follower tokens each (illustrative) on Service Bus or Event Hubs. Workers pull chunks; nothing awaits 6 million tasks.
2. **Bound concurrency per worker with a semaphore and one shared HTTP/2 client.**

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

3. **Shape the rate globally, not per pod.** Workers draw from a shared token bucket sized to the provider quota minus headroom, ramping over 60 s or more. Total in-flight is then about rate × latency, whatever the replica count.
4. **Isolate large creators.** Route creators above a follower threshold (for example 100,000; illustrative) to a separate "broadcast" queue and worker pool with its own rate share, for example 40% of the quota. Small-creator notifications keep their own lane and their latency SLO.
5. **Retries with a budget.** Honour `retry-after`, use exponential backoff with jitter, cap retries to a share of traffic (for example 10%; illustrative), and drop permanently invalid tokens (`404`-type responses) from the token store so they're never sent again.
6. **Consider topics for the very largest creators** if the provider supports topic messaging. One send to a topic replaces millions, at the cost of per-user personalisation and per-user delivery tracking.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Chunked queue plus semaphore | Bounded memory and sockets | Fan-out takes minutes, not seconds |
| Separate broadcast lane | Small creators unaffected | Quota split must be tuned; idle capacity in one lane |
| Global token bucket | Rate holds as pods scale | A shared dependency on the hot path |
| Topic messaging | One request for millions | Less personalisation; provider-specific |

**Where this stops working:** if the provider quota itself is below the rate needed to meet the delivery SLO for the largest creators, no client tuning helps. Negotiate a higher quota, or use topics and accept less personalisation.

**Edge cases and exceptions:**

- **Quarter-hour peaks.** Firebase advises avoiding sends near :00, :15, :30 and :45, when traffic across all senders peaks. Scheduled campaigns should jitter their start, not fire on the hour.
- **Duplicate pushes after a worker crash.** A chunk redelivered after a crash re-sends up to 1,000 notifications. Record sent chunks with an idempotency key, and accept rare duplicates for the in-flight tail.
- **A creator who posts five times in a minute.** Each post launches another 6 million sends. Coalesce posts from the same creator within a short window into one notification.

#### Follow-up question and quick answer

> **Follow-up:** Product wants celebrity followers notified within 30 seconds. What do you say?
>
> **Quick answer:** At 20,000 sends a second, 6 million takes 300 s, so 30 s needs 200,000 a second, which is a quota conversation with the provider, not a code change. Offer tiers instead: notify the most engaged 10% first within 30 s, and the rest within five minutes.

> 🔗 **Go deeper:** [Q70. Breaking-news pushes that arrive 40 minutes late](#perf-m02/h-q70-breaking-news-pushes-that-arrive-40-minutes-late) · [Fan-out amplification](#sd-case-news-feed/h-fan-out-amplification) · [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead)

### Q224. Virtual threads for 120 retail Java services

> **Scenario.** An online retailer runs 120 Java services on thread-per-request servers capped at 200 threads, and most stall on downstream I/O at peak. One team moved to virtual threads and doubled throughput per pod; another saw no gain because its JDBC driver pins carrier threads inside synchronised blocks on the team's current JDK. The architecture board must choose a standard: virtual threads, reactive, or leave as is. What evidence decides it, and how do you roll it out safely?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** most of the retailer's Java services can only serve 200 customers at once per server, and at peak those 200 slots are mostly spent waiting for other systems to reply. A newer Java feature lets a server wait on thousands of replies cheaply, and one team doubled its capacity with it. Another team got nothing, and the board needs to know why before betting 120 services on it.

**The everyday analogy:** a restaurant has 200 waiters, and each one stands at a table until the kitchen sends the food, so the 201st guest waits at the door. Letting waiters leave and come back when the dish is ready serves far more tables, unless the kitchen makes a waiter hold the only key to the cold store while he waits, which ties him up as before. Where the analogy breaks: freeing waiters doesn't make the kitchen faster, and if the kitchen (the database) was the real limit, more waiters just means a longer queue in the kitchen.

#### Architectural answer

**1. Root cause / core challenge**

With 200 threads and blocking I/O, Little's law caps a pod at 200 ÷ response time. At 100 ms (illustrative) that is **2,000 requests a second per pod**, however idle the CPU. Virtual threads remove the cap, so throughput rises **until the next limit binds**: CPU, the connection pool or the downstream itself. That explains both teams.

- **The team that doubled** was thread-bound with spare CPU and spare downstream capacity.
- **The team with no gain** hit pinning. On JDK 21, a virtual thread blocked inside a `synchronized` block or method can't unmount, so it holds its carrier thread, and there are only about as many carriers as cores. JEP 491, delivered in **JDK 24**, removed pinning for `synchronized`. JDK 25 docs now describe pinning only for native methods and foreign functions. So the fix for that team may be a JDK upgrade to 25 LTS, or a driver release that replaced `synchronized` with `java.util.concurrent` locks. Check the driver's notes.

A third trap: the connection pool. Virtual threads make 5,000 concurrent requests cheap, but a pool of 50 JDBC connections still admits 50. The Oracle guide notes that a connection pool already acts as a semaphore. Without a bounded wait, requests queue on the pool and p99 rises.

**What evidence decides it, per service:**

| Signal | Points to |
|---|---|
| Busy threads at the 200 cap, CPU under 50%, downstream healthy | Virtual threads will help |
| CPU near saturation at peak | Neither model helps; optimise code |
| Connection pool wait dominates | Fix pool sizing and queries first |
| JFR `jdk.VirtualThreadPinned` events (default threshold 20 ms) | Upgrade JDK or driver before switching |

**2. Production architectural fix**

1. **Standard: virtual threads on JDK 25 LTS, not reactive, for request-response services.** Virtual threads keep the blocking style that 120 teams already write, test and debug. Reactive gives similar I/O efficiency but rewrites code and stack traces, and one blocking call stalls an event loop. Keep reactive where a team already runs it well, or for streaming and backpressure-heavy flows.
2. **Platform first.** Publish a base image and parent build on JDK 25, with JFR enabled and a pinning alert. Oracle's roadmap lists JDK 25 Premier Support to September 2030, and the Microsoft Build of OpenJDK lists 25 LTS to at least September 2030.
3. **Classify the 120 services with a two-week evidence sprint.** Each team runs its peak load test and records the table above. Expect three groups: thread-bound (switch now), pool or CPU-bound (fix that first), pinned (upgrade first).
4. **Roll out in waves.** Switch a flag per service (for Spring Boot, the virtual-threads property; shape only - check the current docs), canary 5% of traffic, and compare p99, throughput per pod and pool wait against the baseline. Promote only on a pass.
5. **Add guardrails that virtual threads remove.** The 200-thread cap was an accidental bulkhead. Replace it with explicit limits: a semaphore per downstream sized by Little's law, bounded pool waits, and load shedding at the edge.
6. **Measure the ROI.** Pods needed at peak before and after, per service, times the node cost, is the saving the board reports.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Virtual threads on JDK 25 | Removes thread cap; same code style | JDK upgrade; lost accidental bulkhead must be replaced |
| Reactive | Fine-grained backpressure | Rewrite; harder debugging; blocking calls are fatal |
| Leave as is, tune thread count | No change risk | Each thread costs a stack; caps remain |

**Where this stops working:** for CPU-bound services, or ones whose limit is a downstream with a fixed concurrency (a mainframe, a partner), virtual threads add no throughput. They only let more requests queue, so bounded admission matters more than the threading model.

**Edge cases and exceptions:**

- **ThreadLocal caches.** Code that caches an expensive object per thread in a `ThreadLocal` now creates one per request, because each task gets its own virtual thread. Memory and allocation rate can jump; find these with a heap profile in the canary.
- **Native calls still pin.** JNI or foreign-function calls that block hold the carrier even on JDK 25. Libraries that wrap native drivers need checking one by one.
- **Pinned services on JDK 21 that can't upgrade yet.** Leave them on platform threads. A half-switch with pinning can be slower than before, because carriers are fewer than the old 200 threads.

#### Follow-up question and quick answer

> **Follow-up:** A team switches, throughput doubles, and the shared order database's p99 triples. Who fixed what?
>
> **Quick answer:** Nobody fixed anything; the bottleneck moved downstream. The thread cap had been limiting load on the database. Add a per-dependency concurrency limit sized from the database's budget, and count that limit, not threads, as the service's capacity.

> 🔗 **Go deeper:** [Q219. Blocking JDBC call stalls a reactive event loop](#perf-m05/h-q219-blocking-jdbc-call-stalls-a-reactive-event-loop) · [Q78. Adaptive concurrency limits for 300 services](#perf-m02/h-q78-adaptive-concurrency-limits-for-300-services)

### Q225. Mainframe session budget across 70 cloud services

> **Scenario.** A bank's 70 cloud services reach the mainframe through an integration gateway capped at 1,200 concurrent CICS sessions. Each team sizes its own connection pool, and at month-end the pools add up to 3,400, so balance enquiries from the mobile app wait behind statement batch jobs and time out. How do you allocate the session budget across services by priority, enforce it at the gateway or in the clients, and plan the budget as more services migrate?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the mainframe can serve 1,200 conversations at once, but the cloud teams have collectively promised themselves almost three times that. At month-end, long statement jobs grab most of the slots, and customers checking their balance on the phone wait and then get an error. The bank needs a fair, enforced share-out, not 70 separate guesses.

**The everyday analogy:** a hospital has one MRI scanner with a fixed number of slots a day, and 70 departments each book as many as they think they need. Routine research scans booked weeks ahead fill the day, and an emergency patient waits in the corridor. Hospitals solve this with reserved emergency slots and a booking office, not by asking departments to be polite. Where the analogy breaks: a scan slot is a fixed length, whereas a CICS session is held for as long as each call takes, so a slow transaction quietly uses more of the budget than a fast one.

#### Architectural answer

**1. Root cause / core challenge**

The budget is a **shared, fixed concurrency limit** that nobody owns. Each team sizes its pool for its own peak, and peaks coincide at month-end, so the pools total 3,400 against 1,200. That is **2.8 times oversubscribed**. Whoever asks most often and holds longest wins, which is the batch jobs.

Little's law shows why batch dominates. Sessions held = arrival rate × hold time:

| Workload (illustrative rates) | Rate | Hold time | Sessions held |
|---|---|---|---|
| Mobile balance enquiry | 3,000 a second | 40 ms | 120 |
| Statement batch | 1,500 a second | 600 ms | 900 |
| Everything else | n/a | n/a | 300 |

Batch alone wants 900 of 1,200 sessions. Balance enquiries need only 120, but they arrive one at a time behind a queue the batch keeps full. So the enquiry timeout isn't the mainframe being slow; it's **queueing for a session**.

**How to prove it:** at the gateway, sessions in use and queue wait per calling service, per minute, across the last month-end. In the clients, pool acquisition wait on the balance path. The enquiry p99 should track batch sessions held, not mainframe CPU.

**2. Production architectural fix**

1. **Immediate (before next month-end): cap the batch.** Give statement jobs a hard maximum, say 300 sessions (illustrative), and schedule them to run in waves. The statement run stretches from, for example, two hours to six, which is acceptable for a document posted the next day.
2. **Allocate by priority class, owned by one forum.** The integration platform team proposes and the architecture board approves a table, reviewed quarterly:
   - **Class 1, customer-facing interactive** (balance, payments): guaranteed 500.
   - **Class 2, operational** (branch, contact centre): guaranteed 250.
   - **Class 3, batch and reporting:** maximum 300, no guarantee.
   - **Shared reserve:** 150, borrowable by classes 1 and 2 only.
   Within a class, each service gets a share sized from its own rate × p95 hold time.
3. **Enforce at the gateway, mirror in the clients.** The gateway is the only point that sees the true total, so it owns admission: per-class semaphores, with class 3 rejected first. Client pools are then sized to the service's share divided by its replica count, so they fail fast locally rather than queueing at the gateway. If the gateway is Azure API Management, `limit-concurrency` can key on a class header, but Learn notes the enforced count is approximate and lower with several capacity units. Treat it as a soft guard and keep the authoritative limit in the gateway that holds the CICS sessions.
4. **Fail fast for interactive calls.** Give balance enquiries a short queue timeout (for example 200 ms; illustrative) and a fallback: a recent balance from a cache or read model, clearly labelled with its timestamp.
5. **Plan the budget as services migrate.** Each onboarding request must state expected rate and hold time, and the platform team adds it to the capacity model. When the forecast exceeds 80% of 1,200, the options go to the board: offload reads from the mainframe (cache or log-based replication), shorten hold time (fewer calls per transaction), or buy capacity on the mainframe side.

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
| Gateway admission by class | One true total; protects interactive | Gateway becomes critical; needs its own SLO |
| Client-side caps only | No gateway change | Don't add up as pods scale; every team must comply |
| Cap and stretch batch | Frees about 600 sessions at once | Statements finish later; ops rescheduling |
| Cached balance fallback | Customers see something | Staleness must be shown and bounded |

**Where this stops working:** if migrated services push interactive demand alone above about 1,000 sessions, priority can't create capacity. Then reducing mainframe calls per transaction, or moving reads off the mainframe, is the only lever left.

**Edge cases and exceptions:**

- **Long holds from one bad transaction.** A CICS program that starts waiting on a lock can hold sessions for seconds. Alert on hold time per service, not just count, because one slow program can consume a class's guarantee.
- **Retries multiply demand.** A rejected class 3 call that retries at once spins against the gate. Batch clients must back off and resume, not retry tight loops.
- **Gateway nodes that count separately.** If the gateway runs several instances, each needs its share of the 1,200, or a shared counter. Otherwise four instances each admitting 1,200 recreate the original problem.

#### Follow-up question and quick answer

> **Follow-up:** The payments team asks for its own dedicated 400 sessions outside the class system. Yes or no?
>
> **Quick answer:** No to a private pool; yes to a larger guarantee inside class 1 if their rate × hold time justifies it. A private pool reserves sessions that sit idle most of the month, which is exactly the waste the budget exists to stop.

> 🔗 **Go deeper:** [Q77. Twelve gateway units disagree about a sick mainframe](#perf-m02/h-q77-twelve-gateway-units-disagree-about-a-sick-mainframe) · [Q154. Offloading balance enquiries from the mainframe](#perf-m03/h-q154-offloading-balance-enquiries-from-the-mainframe)

### Q226. Sixty thousand connections into twelve PostgreSQL clusters

> **Scenario.** A social network's 2,000 microservice pods, owned by 30 teams, open about 60,000 connections into 12 PostgreSQL clusters, though fewer than 3,000 are active at any moment. Memory per connection and contention on the servers' shared structures are now visible in p99, and every scale-out adds more. Do you deploy a central pooler fleet, rely on each server's built-in pooler, or set per-service connection quotas, and what latency, failure modes and ownership does each add?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** thousands of small programs each keep dozens of open lines to the databases, just in case, even though only one line in twenty is in use at any moment. Every idle line still costs the database memory and bookkeeping, and the cost now shows up as slow requests. Each time the company adds servers, it adds more idle lines.

**The everyday analogy:** a coworking building where every member company reserves a fixed set of desks for all its staff, but on any day only one desk in twenty is sat at. The building still heats, lights and cleans every reserved desk, and the reception queue to check desks grows with the number of reservations, not with the people present. Where the analogy breaks: a pooler lets companies share desks between visits, but some kinds of work (a long meeting, or a locker left full) can't be handed to the next person mid-task, which is what breaks in transaction pooling.

#### Architectural answer

**1. Root cause / core challenge**

The numbers: 60,000 connections ÷ 12 clusters = **5,000 per cluster**, while under 3,000 are active in total, so about **250 active per cluster**. That is 20 idle connections for every busy one. And 60,000 ÷ 2,000 pods = 30 connections per pod, which is a typical default client pool held open by every replica.

PostgreSQL pays per connection whether it's busy or not:

- **A process per connection.** Each backend has its own memory, which grows with catalogue and plan caches. At a few MB each (illustrative; measure yours), 5,000 backends are tens of GB per cluster that the buffer cache doesn't get.
- **Shared structures sized by `max_connections`.** The PostgreSQL docs say some resources, including shared memory, are sized directly from it. Snapshot computation and lock tables scan across backends. PostgreSQL 14 made snapshots much cheaper with many idle sessions, but the cost doesn't reach zero, and older versions suffer more.
- **Growth is linear in pods, not in load.** Each scale-out adds 30 connections per pod even if traffic is flat.

A sharp detail: the built-in PgBouncer on Azure Database for PostgreSQL flexible server defaults to `max_client_conn` 5,000. These clusters are **already at that ceiling**, so simply switching ports would fail at the next scale-out unless you raise it.

**How to prove it:** `pg_stat_activity` grouped by state and application name shows idle against active per service. Compare p99 at today's connection count with a load test at the same query rate but a tenth of the connections.

**2. Production architectural fix**

1. **Per-service roles with quotas (week 1).** Give each service its own database role and set a connection limit on the role (`ALTER ROLE ... CONNECTION LIMIT`). That makes ownership visible in `pg_stat_activity` and stops one team's scale-out exhausting the cluster. Also shrink client pool maximums and minimums, so idle pods hold nearly nothing.
2. **Use the built-in PgBouncer as the default pooler.** It runs on the server's VM, listens on port 6432, uses transaction pooling by default, restarts on the new primary after an HA failover, and exposes client-waiting and server-active metrics. The latency added is small because there is no extra network hop. Raise `max_client_conn` to fit, and set `default_pool_size` (per user and database pair, default 50) from each service's active need. With one role per service, each role gets its own pool: 30 roles × 50 is up to 1,500 server connections per database, so size the default with that multiplication in mind and keep the role quotas as the hard cap.
3. **Know its limits.** Learn states it is single-threaded, isn't supported on Burstable, restarts with the server, and can become a single point of failure. For clusters whose connection churn or rate saturates one PgBouncer process, run a **central pooler fleet**: several PgBouncer instances per cluster behind a load balancer on AKS or VMs, owned by the data platform team.
4. **Fix what transaction pooling breaks.** Session state doesn't survive between transactions: `SET`, advisory locks, `LISTEN`, temp tables and named prepared statements. Turn on `max_prepared_statements` for protocol-level prepared statements, and ban session features in the platform library.
5. **Governance.** The data platform team owns poolers, role templates and quotas; service teams own their pool sizes. A quarterly review compares each role's limit with its observed active peak.

**3. Key trade-offs**

| Option | Latency | Failure modes | Ownership |
|---|---|---|---|
| Built-in PgBouncer | Near zero; same VM | Single process; restarts with server; competes for server CPU | Managed by the service; config by data platform |
| Central pooler fleet | One extra network hop, often sub-millisecond in-zone (illustrative) | A new tier to scale, patch and fail over | Data platform team, with its own SLO |
| Quotas only | None | Teams hit hard limits and see connection errors | Service teams, governed centrally |

**Where this stops working:** if active connections, not idle ones, grow past what a cluster can serve (for example well beyond 250 truly busy per cluster), pooling only queues the excess. Then the fix is query cost, read replicas or more shards.

**Edge cases and exceptions:**

- **Long transactions defeat pooling.** A service that holds a transaction open while it calls another API pins a server connection for that whole time. Pool sizing then reflects held time, not query time; find these with `idle in transaction` in `pg_stat_activity`.
- **Reconnect storms after failover.** All 2,000 pods reconnect within seconds of a failover. With PgBouncer they hit the pooler, not 60,000 backends, but client pools still need jittered reconnects.
- **Statement mode and prepared statements.** Learn notes statement pooling can't be used with prepared statements at all; keep transaction mode.

#### Follow-up question and quick answer

> **Follow-up:** One team insists on session pooling because its ORM uses temp tables. What do you allow?
>
> **Quick answer:** Give that service its own pool in session mode on a separate port or pooler, with a small, quota'd size, so its session needs don't force session mode on everyone else. Put replacing temp tables on its roadmap as a condition of the exception.

> 🔗 **Go deeper:** [PgBouncer: pool modes and how transaction pooling works](#db-postgres-scale/h-pgbouncer-pool-modes-and-how-transaction-pooling-works) · [Q617. Sizing client pools, PgBouncer and connection limit](#sa-m13/h-q617-sizing-client-pools-pgbouncer-and-connection-limit) · [Q220. Reconnect storm after failover pins database CPU](#perf-m05/h-q220-reconnect-storm-after-failover-pins-database-cpu)

> **Mini-challenge:** *(Enterprise Architect)* A bank's 45 services, each running 20 pods, call a shared card-tokenisation gateway that admits 2,000 concurrent connections. The platform board is asked to approve a client standard: every pod keeps a minimum of 10 and a maximum of 50 pooled connections per destination. Peak load is 8,000 calls a second at 50 ms (illustrative). Last month the gateway restarted during a patch and took 6 minutes to recover. What is wrong with the standard, and what do you approve instead?

<details><summary>Answer</summary>

By Little's law the bank needs 8,000 × 0.05 s = **400 connections** in flight. The standard holds 45 × 20 × 10 = **9,000 open at rest**, four and a half times the gateway's limit before a single call, and allows 45,000 at the maximum. After a restart, all 9,000 reconnect at once: the synchronised storm that explains the 6 minutes ([Q220](#perf-m05/h-q220-reconnect-storm-after-failover-pins-database-cpu)). If the gateway slows to 250 ms, the need becomes 2,000, exactly the cap, and per-pod maximums let every pod pile in at once ([Q222](#perf-m05/h-q222-partner-connection-budgets-across-300-bank-services)).

Approve a budget, not a per-pod habit. Set minimum pools at 0 to 2, with jittered backoff on reconnect. Allocate the 2,000 by priority class, with card authorisation guaranteed and batch capped, and enforce it at the gateway, the only place that sees the total ([Q225](#perf-m05/h-q225-mainframe-session-budget-across-70-cloud-services)). Clients size to their share ÷ replicas and fail fast. One shared library emits open connections and queue wait per destination.

</details>

## Memory, garbage collection and runtime tuning (Q227–Q234)

### Q227. G1 pauses break a market-making quote budget

> **Scenario.** A market maker's Java quoting engine must update prices within 2 ms at p99.9. With G1, young-generation pauses of 15 to 25 ms arrive every few seconds during volatile sessions, and each pause leaves quotes stale long enough to be picked off. The team proposes moving to generational ZGC, a larger heap, or cutting allocation on the hot path with object pooling and off-heap buffers. How do you measure which wins, and what does each cost in throughput and memory?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the firm promises to update its prices within two thousandths of a second almost every time. Every few seconds, Java stops the program to tidy its memory for 15 to 25 thousandths of a second, and during that pause faster traders buy at the old, wrong price. The firm loses money on every pause.

**The everyday analogy:** a street-market fruit seller shouts prices as the wholesale rate moves, but every few minutes he stops to sweep the peel off his stall. While he sweeps, sharp buyers grab fruit at the old price. He can hire a sweeper who works around him while he shouts, rent a bigger stall so he sweeps less often, or stop peeling fruit at the stall at all. Where the analogy breaks: a sweeper who works alongside you (a concurrent collector) still uses some of your time and space, so "no pauses" is never free.

#### Architectural answer

**1. Root cause / core challenge**

Do the arithmetic before choosing. A 20 ms pause every 4 s (illustrative for "every few seconds") means the engine is stopped **0.5%** of the time. Price updates arrive continuously, so about 5 in every 1,000 land during a pause and wait up to 20 ms. **p99.9 is one in 1,000**, so it sits inside a pause. To meet 2 ms at p99.9, stalls longer than 2 ms must hit fewer than 0.1% of updates, which needs pauses well under 2 ms, or far fewer of them.

G1 young pauses scale with the **live objects copied** out of the young generation, not with heap size. Volatile sessions raise the allocation rate (more market data, more quote objects), so collections run more often, and any objects still live at the moment of collection make each pause longer.

**How to measure honestly:**

1. Record a volatile session's market data and replay it at 1x and 2x against three builds: G1 with a larger young generation, generational ZGC, and the low-allocation hot path on G1.
2. Measure tick-to-quote latency with a coordinated-omission-correct histogram (record from the scheduled arrival time, not when the engine got round to it).
3. Correlate with GC logs (`-Xlog:gc*,safepoint`) and JFR allocation sampling, so you know allocation per quote, not just pause times. Include time-to-safepoint: a pause is also the time to stop every thread.

**2. Production architectural fix**

1. **Cut allocation on the hot path first; it helps every collector.** Use JFR allocation samples to find the top allocating sites per quote. Typical fixes: reuse message and quote objects through preallocated ring buffers, decode market data from off-heap buffers in place, avoid boxing in maps (primitive collections), and pre-size collections. Aim for near-zero allocation per tick on the quoting thread. With little garbage, young collections become rare and short.
2. **Then move to generational ZGC for what remains.** ZGC does marking and relocation concurrently. Generational ZGC arrived in JDK 21 (JEP 439), became ZGC's default mode (JEP 474), and is the only ZGC mode from JDK 24 (JEP 490). Pauses are typically well under a millisecond and don't grow with heap size. Watch for **allocation stalls**, where a thread waits because allocation outpaced concurrent collection; JFR records them, and any stall on the quoting thread is a budget breach.
3. **Size the heap for ZGC.** Concurrent collectors need headroom to collect while the app allocates. Start with more heap than G1 used, for example 1.5 times (illustrative), and tune to zero stalls under the 2x replay.
4. **Remove other jitter sources.** Pin the quoting thread to an isolated core, avoid CPU limits on the pod (or run on dedicated VMs), pre-touch the heap (`-XX:+AlwaysPreTouch`), and warm the JIT before going live.
5. **Guardrail:** allocation bytes per quote is a CI performance test; a change that doubles it fails the build.

**3. Key trade-offs**

| Option | Latency effect | Throughput and memory cost |
|---|---|---|
| Larger heap on G1 | Fewer pauses, not shorter ones | More memory; p99.9 still inside pauses |
| Generational ZGC | Sub-millisecond pauses typically | GC threads take CPU from the app; needs heap headroom; check footprint against G1 |
| Low-allocation hot path | Fewer collections under any GC | Engineering effort; pooled objects risk stale-state bugs |
| Off-heap buffers | Market data never touches the heap | Manual lifecycle; leaks are native memory, invisible to heap tools |

**Where this stops working:** below about 100 microseconds at p99.9, even concurrent GC barriers, safepoints and JIT deoptimisation become visible. Firms at that level run a garbage-free design throughout, or move the hot path out of a managed runtime.

**Edge cases and exceptions:**

- **Pooled objects that leak state.** A reused quote object that isn't fully reset can publish a field from the previous instrument. Reset in one method that tests cover, and assert on it in debug builds.
- **Allocation stalls disguised as latency.** ZGC may report tiny pauses while a thread waited 10 ms for memory. Track JFR allocation stall events next to pause times, never pause times alone.
- **Volatile opens differ from replays.** A replay of last month's busiest session may be calmer than the next one. Replay at 2x and 3x the recorded rate to find where stalls begin.

#### Follow-up question and quick answer

> **Follow-up:** ZGC fixes the pauses, but CPU per quote rises 15%. Is that acceptable?
>
> **Quick answer:** Price it. If the stale-quote losses avoided exceed the cost of the extra cores, yes. Then keep cutting allocation, because less garbage also gives the 15% back.

> 🔗 **Go deeper:** [Q185. Market data p99.99 jitter costs members fills](#perf-m04/h-q185-market-data-p99-99-jitter-costs-members-fills) · [5. Avoiding garbage-collection pauses in .NET](#fin-matching-engine/h-5-avoiding-garbage-collection-pauses-in-net)

### Q228. JVM heap at a quarter of an 8 GiB container

> **Scenario.** A retailer's Java product-detail service runs in 8 GiB containers, but the JVM, left on its default ergonomics, sizes the maximum heap at 25% of container memory. During a sale, the 2 GiB heap collects back to back and p99 rises from 80 ms to 1.2 s. One team then set the heap to 90% of the limit, and its pods were OOMKilled by metaspace, thread stacks and direct buffers. How do you budget the whole container's memory and prove the setting under load?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the service is given a large memory allowance but, by default, Java only uses a quarter of it for its main working space. In a sale that small space fills constantly and the program spends its time tidying up, so pages slow down fifteenfold. A team that gave Java nearly all of the allowance found other, smaller memory users pushed the container over its limit, and the system killed it.

**The everyday analogy:** an airline gives you 8 kg of cabin baggage. Packing 2 kg leaves you short of clothes on a long trip; stuffing 7.2 kg into the suitcase forgets the laptop bag, the coat and the duty-free, and the gate agent turns you away. You budget the whole allowance, item by item. Where the analogy breaks: some of those "items" grow during the flight (threads, buffers, compiled code), so you budget for the peak, not the weight at check-in.

#### Architectural answer

**1. Root cause / core challenge**

HotSpot's container support reads the cgroup limit, and `MaxRAMPercentage` defaults to 25, so an 8 GiB limit gives a **2 GiB maximum heap** and leaves 6 GiB unused. Under sale traffic the live set plus allocation fills 2 GiB quickly, so collections run back to back, and GC time steals CPU from requests: p99 rises from 80 ms to 1.2 s.

The 90% setting fails the other way. A JVM's memory is the heap **plus** non-heap native memory:

**Worked example:** the 90% setting against an 8 GiB limit.

| Component | Typical size (illustrative; measure with NMT) |
|---|---|
| Heap at 90% | 7.2 GiB |
| Metaspace (classes) | 150-300 MiB |
| Code cache (HotSpot reserves 240 MiB by default; check with `-XX:+PrintFlagsFinal`) | 100-240 MiB |
| Thread stacks, about 400 threads | 200-400 MiB |
| Direct buffers (HTTP client, Netty) | 100-500 MiB |
| GC data structures, JIT, libc arenas | 200-500 MiB |
| **Total** | **8.0-9.4 GiB, over the 8 GiB limit** |

Any peak tips the container over its cgroup limit, and the kernel kills the whole container. Java never sees an `OutOfMemoryError`.

**How to prove it:** run with `-XX:NativeMemoryTracking=summary` in a load test, take `jcmd <pid> VM.native_memory summary` at peak, and compare its total with the container's working set (`container_memory_working_set_bytes`). The gap is libc and other untracked memory.

**2. Production architectural fix**

1. **Budget the whole container, top down.** Start from the limit, subtract measured non-heap at peak plus a safety margin of about 10%, and give the rest to the heap. For this service that is likely 60-70% heap (illustrative), about 5 GiB, which is 2.5 times today's heap.
2. **Set it explicitly and cap the other regions, so failures are Java errors, not kills.**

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

   Setting the memory request equal to the limit means the scheduler reserves everything the pod can use, so node pressure doesn't pick it for eviction ahead of pods that overcommit.
3. **Bound the threads.** Thread stacks scale with thread count, so cap server and client thread pools, and count threads in the budget.
4. **Prove it under load.** Replay the sale peak at 1.5x for an hour. Pass criteria: GC time under 5% of CPU (illustrative), no back-to-back collections, p99 near the 80 ms baseline, and working set at or below 85% of the limit at peak. Then a 4-hour soak, because metaspace and direct buffers can creep.
5. **Make it a template.** Publish the budget method and JVM flag set in the platform's base image, with NMT available behind a flag, so every Java team starts from a measured budget rather than 25% or 90%.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Default 25% | Safe from kills | Wastes 6 GiB; GC thrash at peak |
| 90% heap | Fewest collections | Kills from non-heap growth |
| Measured 60-70% with caps | Fewer collections, no kills | Needs NMT measurement per service; revisit after library upgrades |
| Explicit `-Xmx` instead of a percentage | Exact | Breaks silently when someone changes the container limit |

**Where this stops working:** if the live set at peak approaches the heap budget, more heap only delays the problem. Then reduce live data (caches inside the heap are the usual suspect) or scale out, rather than grow the container.

**Edge cases and exceptions:**

- **Page cache counts in some metrics.** A service that writes files can show a high memory figure that the kernel can reclaim. Alert on working set, and confirm kills from the container's last state reason, not from a memory graph.
- **Direct-buffer default follows the heap.** On HotSpot, if you don't set `MaxDirectMemorySize`, the direct-buffer ceiling defaults to about the maximum heap size, so raising the heap silently raises the native ceiling too. Always set it explicitly.
- **Old JDKs ignore cgroup v2.** Container detection for cgroup v2 arrived in later JDK updates. On an older JDK 8 or 11 build, the JVM may size from the node's memory instead; check the effective `MaxHeapSize` at start-up in the logs.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set the memory limit much higher than the request and let pods burst?
>
> **Quick answer:** A limit above the request lets the pod use memory the scheduler never reserved, so under node pressure it is among the first to be evicted, and it can starve neighbours. For a JVM with a fixed heap, set request equal to limit and size the heap inside it.

> 🔗 **Go deeper:** [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees) · [Q428. OOMKilled with a small managed heap](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap)

### Q229. Chat gateway in Go OOMKilled at reconnect peaks

> **Scenario.** A messaging app's Go WebSocket gateway holds 400,000 connections per pod in a 6 GiB container, with the garbage collector on its default settings. When a regional network blip makes millions of clients reconnect at once, per-connection buffers double the live heap, the runtime lets it grow until the kernel kills the pod, and the reconnect storm cascades to the next pod. How do you set a memory limit for the runtime, cap admission and shrink per-connection memory, and what latency do you trade?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** each gateway server keeps 400,000 phones connected for chat. After a brief network wobble, all the phones reconnect at once, the server's memory use doubles, and the system kills it. Its 400,000 users then pile onto the next server, which dies the same way, and the outage spreads.

**The everyday analogy:** a ferry terminal after a storm cancels three sailings: everyone rushes the next boat, the gangway has no gate, and the boat takes on passengers until it lists. Its passengers then flood the next berth. A gate that boards a set number a minute, a boat that knows its weight limit, and lighter luggage per passenger all help. Where the analogy breaks: a ferry sinks only when overloaded, but a Go process can also die because its memory allowance was never told to the runtime, even if the live load would have fitted.

#### Architectural answer

**1. Root cause / core challenge**

Go's collector sets its next heap target from the live heap: target = live + (live + roots) × `GOGC` ÷ 100. With the default `GOGC` of 100, the heap may grow to about **twice the live heap** before the next cycle.

With the scenario's numbers (live heap illustrative):

| State | Live heap | Heap target at GOGC 100 | Fits 6 GiB? |
|---|---|---|---|
| Steady, 400,000 connections | about 2.5 GiB (about 6.5 KiB per connection) | about 5 GiB | Just |
| Reconnect storm, live doubles | about 5 GiB | about 10 GiB | No: the kernel kills the container |

Without `GOMEMLIMIT`, the runtime doesn't know the container has 6 GiB. It follows its target, the cgroup limit is crossed, and the kernel kills the pod. During a storm, live memory really does double: old connections not yet torn down, new ones mid-handshake with TLS buffers, authentication calls in flight, and fresh read and write buffers.

The cascade comes from **no admission control**. A dead pod's 400,000 clients reconnect to the survivors, which were already near their limit.

**How to prove it:** the runtime's `/memory/classes/heap/objects:bytes` and `/gc/heap/goal:bytes` metrics (from `runtime/metrics`), connection count and accept rate per pod, and the container's last termination reason around the blip.

**2. Production architectural fix**

1. **Tell the runtime its limit.** Set `GOMEMLIMIT` to about 90% of the container limit. The Go GC guide recommends leaving 5-10% headroom for memory the runtime doesn't track. Feed it from the downward API so it follows the limit:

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

   As the heap nears the limit, the GC runs more often instead of letting the heap overshoot. The limit is **soft**: the guide says GC CPU is capped at roughly 50% over a window to avoid a death spiral, so in a real overload memory can still pass it. That's why step 2 matters.
2. **Cap admission per pod.** Enforce a maximum connection count (for example 450,000; illustrative) and a maximum handshake rate (for example 5,000 a second; illustrative). Above either, reject the upgrade at once with a retry-after hint, before allocating buffers. A pod at its cap stays alive and keeps serving its existing users.
3. **Make clients reconnect politely.** The client SDK uses exponential backoff with full jitter, starting from a random delay of a few seconds, and honours the server's hint. A storm of millions then spreads over a minute or two instead of one second.
4. **Shrink per-connection memory.**
   - Don't hold permanent read and write buffers on idle connections: read with a small stack buffer, then borrow from a `sync.Pool` only while a message is in flight.
   - Avoid two goroutines per connection where one will do; each starts with its own stack.
   - Cut per-connection maps and logging context.
   Going from about 6.5 KiB to 3 KiB (illustrative) more than halves live heap at the same count.
5. **Size the fleet for N+1 under storm.** Each pod must absorb its share of a dead neighbour's clients within its caps. Pre-scale before known events.

**3. Key trade-offs**

| Change | What you gain | What latency you trade |
|---|---|---|
| `GOMEMLIMIT` near the limit | No overshoot kills in normal storms | More GC cycles near the limit; message p99 rises while GC CPU climbs towards 50% |
| Admission caps | Pods survive; no cascade | Some users wait seconds to reconnect |
| Jittered client backoff | Storm spread over minutes | Median reconnect time grows |
| Pooled buffers | Half the memory per connection | Slightly more CPU per message; pool churn |

**Where this stops working:** if steady-state live heap alone is near the limit, `GOMEMLIMIT` just makes the GC run constantly and latency collapses. Then reduce connections per pod or memory per connection; the limit is a guard against bursts, not a way to pack more in.

**Edge cases and exceptions:**

- **`GOGC=off` with a memory limit.** The guide calls it maximum resource economy, but the heap then always rises to the limit, leaving no room for a storm. Keep `GOGC` at a normal value for a shared, bursty gateway.
- **CPU limits change `GOMAXPROCS`.** Since Go 1.25 the runtime sizes `GOMAXPROCS` from the cgroup CPU limit. A low CPU limit means fewer threads for GC work in a storm, so the GC falls behind sooner.
- **A load balancer that retries.** If the L4 or L7 layer in front retries rejected upgrades on another pod immediately, admission caps just move the storm. Make rejections terminal for the balancer and let the client back off.

#### Follow-up question and quick answer

> **Follow-up:** Why not just give the pods 12 GiB and keep the defaults?
>
> **Quick answer:** At `GOGC` 100 the heap target is twice the live heap, so a storm that doubles live memory to 5 GiB aims for 10 GiB, and a bigger storm aims higher still. Without a runtime limit and admission caps, any fixed size is just a higher cliff, and you pay for idle memory every other hour of the year.

> 🔗 **Go deeper:** [Q246. Conntrack table fills on WebSocket gateway nodes](#perf-m05/h-q246-conntrack-table-fills-on-websocket-gateway-nodes) · [Q159. Award show needs connections not requests modelled](#perf-m04/h-q159-award-show-needs-connections-not-requests-modelled)

### Q230. Tiered JIT warm-up after every authorisation scale-out

> **Scenario.** A card issuer's .NET authorisation service scales out about 30 times a day. Each new pod passes readiness in 4 s, but for the next 40 s its p99 is three times the steady state while tiered compilation and dynamic PGO optimise hot methods, and 3% of authorisations on new pods breach the 150 ms budget. Do you ship ReadyToRun images, move to Native AOT, replay warm-up traffic before readiness, or ramp traffic gradually, and what does each give up?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** when the card system adds servers to handle more traffic, each new server is slow for its first 40 seconds because it is still optimising its own code. During that time, 3 in every 100 card payments it handles take too long and may be declined. It happens about 30 times a day.

**The everyday analogy:** a supermarket opens a new till at rush hour and staffs it with a trainee who has to look up every produce code. For the first hour that till's queue moves at a third of the speed, yet the queue manager sends it an equal share of shoppers. You can train the cashier before opening, give them a printed code card, or send them fewer shoppers at first. Where the analogy breaks: the trainee learns from the actual shoppers in front of them, just as dynamic PGO optimises from real traffic, so practising on fake shoppers only helps if the practice looks like the real basket mix.

#### Architectural answer

**1. Root cause / core challenge**

Readiness says the process can answer, not that it is fast. With tiered compilation (on by default since .NET Core 3.0), methods first run as quickly compiled, unoptimised code or as ReadyToRun code. Hot methods are then recompiled in the background with full optimisation. Since .NET 8, dynamic PGO is on by default: hot methods pass through an instrumented stage to collect profile data first, which makes the final code faster but the warm-up longer. Connection pools, TLS sessions, caches and thread-pool growth also warm up in the same window.

**Worked example:** the scale of the damage (traffic figures illustrative).

| Quantity | Value |
|---|---|
| New pods per scale-out | 3 |
| Authorisations per pod per second | 400 |
| Authorisations in each pod's 40 s warm-up | 16,000 |
| Breaches at 3% | 480 per pod |
| Per day: 30 scale-outs × 3 pods × 480 | **about 43,000 breaches** |

That is tens of thousands of possible stand-in or declined authorisations a day from warm-up alone.

**How to prove it:** plot `dotnet.jit.compiled_methods` and `dotnet.jit.compilation.time` (System.Runtime meter, .NET 9 and later) against pod age, next to p99 by pod age. If p99 settles when JIT activity flattens, it's compilation. If it settles later, look at connection and cache warm-up.

**2. Production architectural fix**

1. **Ramp traffic gradually (immediate, no code change).** With Istio, a `DestinationRule` `warmup` setting gives new endpoints a growing share of traffic over a set duration (`minimumPercent` defaults to 10, `aggression` to linear). It works only with round-robin and least-request balancing. A 60 s ramp means new pods take a small share while they compile.
2. **Warm up before readiness.** On start, run a replay of representative authorisations (recorded, scrubbed, sent to stubs for the scheme and ledger) through the real code paths. That should cover every card type, currency and rule path. Mark ready only when JIT activity has flattened and a probe request meets the latency target. Use a startup probe so the longer start doesn't trip liveness.
3. **Ship ReadyToRun images.** Learn says ReadyToRun cuts JIT work at start and at the first use of any code. Tiered compilation still replaces hot ReadyToRun methods with JIT code, so the optimise phase remains, but it starts from compiled code rather than unoptimised code. Images grow, typically two to three times for the compiled assemblies.
4. **Scale earlier.** Thirty scale-outs a day suggests the autoscaler reacts late. Scale on a leading signal with headroom, so new pods have warmed up before they are needed.
5. **Evaluate Native AOT separately.** No JIT means no warm-up at all, but Learn lists hard limits: no runtime code generation, required trimming, and `System.Linq.Expressions` interpreted. Without dynamic PGO, steady-state throughput can be lower than a warmed JIT build. Test that before choosing it.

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

| Option | Gain | What it gives up |
|---|---|---|
| Slow-start ramp | No code change; fewer requests hit cold pods | Scale-out takes longer to add real capacity |
| Warm-up replay | Pod is fast on its first real request | Readiness rises from 4 s to perhaps 30 s; replay must match real paths and touch no real money |
| ReadyToRun | Faster first calls, shorter warm-up | Larger images; still tiers up |
| Native AOT | No JIT warm-up at all | Library limits; no dynamic PGO; a migration project |

**Where this stops working:** if the autoscaler adds pods because existing ones are already saturated, a 30 s warm-up leaves the fleet overloaded for longer. Then fix capacity headroom first; warm-up only makes new pods good, not early.

**Edge cases and exceptions:**

- **Warm-up traffic that isn't representative.** Replaying only one card type in one currency trains PGO on one path; the first contactless foreign-currency request then hits cold code. Build the replay from a sample stratified by the decision paths.
- **Side effects of warm-up.** A replayed authorisation that reaches the real ledger or scheme moves money or blocks funds. Route warm-up to stubs through configuration that production calls can't use, and fail start-up if the stubs aren't configured.
- **Ramp with only a few pods.** With three pods, a new one at 10% of share pushes extra load onto the two warm ones at peak. Check that the warm pods have headroom for the ramp period.

#### Follow-up question and quick answer

> **Follow-up:** The risk team asks whether warm-up traffic could ever authorise a real card. How do you prove it can't?
>
> **Quick answer:** Warm-up uses a reserved test BIN range that the real scheme connector rejects, runs against stub endpoints set only in the warm-up configuration, and the service refuses to start if the stub settings are missing. Add a test in the pipeline that sends a warm-up request to the production connector and expects a rejection.

> 🔗 **Go deeper:** [Q249. Fresh ranking pods take full traffic cold](#perf-m05/h-q249-fresh-ranking-pods-take-full-traffic-cold) · [Q118. Java pricing engines run cold for five minutes](#perf-m03/h-q118-java-pricing-engines-run-cold-for-five-minutes) · [Q480. Native AOT as a mandate versus service by service](#sa-m10/h-q480-native-aot-as-a-mandate-versus-service-by-service)

### Q231. Memory-bound node pools across 2,000 retail pods

> **Scenario.** A retail group's AKS estate runs 2,000 .NET and Java pods whose memory requests were set from peak heap during load tests years ago. Node pools are 85% allocated on memory but only 30% used on CPU, so memory alone dictates the node count, and the monthly bill keeps rising. How would you run a runtime-tuning programme, covering container-aware heap settings, GC modes and right-sized requests, across 40 teams, and what ROI and risk evidence would convince finance and the service owners?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the retailer pays for servers by the box, and the boxes are "full" because every program has reserved a lot of memory, based on tests from years ago. Most of the processors in those boxes sit idle. If the programs reserved what they really use, the same work would fit in far fewer boxes.

**The everyday analogy:** a self-storage site where every tenant booked a unit sized for the most they ever owned, years ago, and the site manager keeps building new blocks because every unit is booked. Walk the corridors and most units are a third full. Where the analogy breaks: a tenant's boxes don't expand to fill the unit, but a Java or .NET runtime given a big memory allowance will happily use it, so "observed use" overstates what the program actually needs.

#### Architectural answer

**1. Root cause / core challenge**

Kubernetes packs pods by **requests**, not use. Memory requests set from old peak heaps keep nodes "full" at 85% memory allocated while CPU sits at 30%. So memory decides the node count.

The trap is that observed memory **isn't** true need. Managed runtimes size their heaps from what they're allowed. A JVM with a large `-Xmx`, or .NET Server GC with many cores and no DATAS, grows the heap because it can, so measuring "peak heap" in a load test mostly measured the setting. The real need is the **live set after a full collection**, plus non-heap memory, plus headroom.

**Worked example:** the size of the prize (pod averages illustrative).

| | Today | After right-sizing |
|---|---|---|
| Average memory request | 3 GiB | 1.8 GiB |
| Total requested | 6,000 GiB | 3,600 GiB |
| Nodes needed (64 GiB nodes, about 49 GiB packable at 85%) | about 122 | about 74 |
| CPU use per node | 30% | about 49% |

A 40% cut in memory requests removes about 48 nodes and moves CPU use to a healthier level, still below a typical 60-70% CPU target.

**2. Production architectural fix**

1. **Measure for four weeks, including a peak event.** Per service: working set at p99, live heap after full GC (from GC logs or runtime metrics), GC CPU share and p99 latency. AKS's VPA in `Off` mode gives recommendations for .NET services, but Learn states **VPA doesn't support JVM workloads** (limited visibility into real memory use), keeps only eight days of history, and is guided for up to 1,000 pods per cluster. Use GC-log live sets for Java instead.
2. **Publish runtime standards in the platform base images.**
   - **.NET:** run .NET 10, where DATAS is on by default with Server GC (since .NET 9) and sizes the heap to the live data. The heap hard limit already defaults to 75% of the container limit. Services still on .NET 8, whose support ended in November 2026, get both the upgrade and the saving.
   - **Java:** set `MaxRAMPercentage` explicitly from a measured budget (heap plus non-heap), cap metaspace and direct memory, and use a collector that returns unused memory to the OS when the service has quiet periods.
   - **Requests:** memory request = measured p99 working set + 15-25% headroom (illustrative), and limit = request for JVMs.
3. **Roll out in waves with a rollback rule.** Pilot five services across both runtimes, then waves of five to eight teams. Each change ships through a canary with gates: no OOM kills, p99 within 5% of baseline, GC CPU under an agreed share.
4. **Then repack the nodes.** Once requests fall, consolidate pools. If some services genuinely need high memory, move them to a memory-optimised pool: Esv6 sizes carry 8 GiB per vCPU against 4 GiB for Dsv6, so a memory-bound pod pays for less idle CPU.
5. **Fund and govern it.** FinOps reports node-hours saved per wave from AKS cost analysis by namespace. Teams see their own showback. The platform team owns the base images and gates; the architecture board sets the standard; each service owner signs off their canary.

**3. Key trade-offs**

| Lever | Saving | Risk |
|---|---|---|
| Right-sized requests | Largest: fewer nodes | Under-sizing causes OOM kills; needs a peak in the data |
| DATAS and explicit Java heap settings | Smaller heaps | Slightly more GC CPU; can affect p99 for bursty services |
| Memory-optimised pools | Better fit for genuinely large-memory services | More pools to manage; less bin-packing flexibility |
| Doing nothing | No risk this quarter | Bill keeps growing with every new service |

**Where this stops working:** once CPU, not memory, becomes the binding resource (CPU use rises towards your target), further memory cuts save nothing. Then the levers are code efficiency and CPU right-sizing.

**Edge cases and exceptions:**

- **Seasonal live sets.** A product catalogue cache may be twice as large in the run-up to a sale. Measure across the last peak, or the right-sized request becomes an OOM kill on the biggest day.
- **Sidecars count too.** Mesh and log sidecars carry their own requests; at 2,000 pods, a 128 MiB sidecar request is 250 GiB. Include them in the programme.
- **Burstable on purpose.** Some teams set limits above requests to absorb rare spikes. That leaves them first to be evicted under node pressure; allow it only for non-critical services, by policy.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks for a guaranteed saving figure before approving the programme. What do you give them?
>
> **Quick answer:** A range from the measured gap between requests and p99 working set, with the pilot's actual node reduction as the first proof point. Commit to reporting realised savings per wave, and to stopping if a wave's OOM or latency gates fail.

> 🔗 **Go deeper:** [VPA: right-sizing the requests](#k8s-autoscaling/h-vpa-right-sizing-the-requests) · [Q426. Disabling DATAS sizes the GC to the node](#sa-m09/h-q426-disabling-datas-sizes-the-gc-to-the-node) · [Q144. Teams over-request CPU to protect p99](#perf-m03/h-q144-teams-over-request-cpu-to-protect-p99)

### Q232. Timeline service spends 18 percent CPU in GC

> **Scenario.** A social network's timeline service allocates about 300 MB a second per pod, mostly deserialising Protobuf payloads into objects it immediately maps into response DTOs, and spends 18% of its CPU in garbage collection. Gen2 collections line up with its p99.9 spikes to 600 ms. Do you pool buffers, deserialise lazily, shrink payloads or simply add pods, and how would you make allocation per request a tracked performance budget rather than a one-off fix?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** for every timeline it serves, the service unpacks data into one set of objects, copies it into a second set and throws the first away. Nearly a fifth of its computing time goes on cleaning up that waste, and the occasional deep clean freezes requests for over half a second. Adding servers would hide the bill, not reduce it.

**The everyday analogy:** a sweet shop at Diwali takes each box from the supplier, unpacks every sweet into a fresh gift box, and bins the supplier's box and wrapping. The floor fills with packaging, and every so often the shop closes its door while the whole floor is cleared. Where the analogy breaks: the shop could pass the supplier's box straight through, but a service usually must reshape data for the client, so the goal is to unpack less and reuse packaging, not to unpack nothing.

#### Architectural answer

**1. Root cause / core challenge**

Allocation is a CPU cost twice: once to create objects and again to collect them. At 300 MB a second per pod, an illustrative 1,500 timeline requests a second means about **200 KB allocated per request**. Most of it dies young, which gen0 handles cheaply. But 18% of CPU spent in GC says either gen0 runs extremely often or work is reaching gen2.

Two mechanisms push it to gen2:

- **Large buffers.** Objects of 85,000 bytes or more go on the large object heap (the default LOH threshold), which is collected only with gen2. Reading a whole timeline payload into one `byte[]` puts every request on the LOH, and LOH allocation itself triggers gen2 collections.
- **Mid-life objects.** Objects that live across an `await` on a slow downstream survive gen0 and gen1 and are promoted. Then they die in gen2, which is the expensive place to die.

Most gen2 collections run in the background, but a blocking or compacting gen2, for example to defragment the LOH, pauses every thread. That is the 600 ms spike.

**How to prove it:** a GC trace (for example `dotnet-trace` with a GC profile, viewed in PerfView; check the current profile names) gives each gen2's trigger reason and pause time. An allocation profile shows the top types by bytes. The .NET 9+ `System.Runtime` meter gives `dotnet.gc.heap.total_allocated`, `dotnet.gc.collections` by generation and `dotnet.gc.pause.time`, so bytes per request = allocated bytes rate ÷ request rate.

**2. Production architectural fix**

1. **Stop the LOH traffic first.** Read payloads into pooled buffers (`ArrayPool<byte>.Shared`, or a recyclable stream) instead of fresh arrays, and parse from the pooled buffer or a `ReadOnlySequence<byte>` directly. This removes the main gen2 trigger and usually the 600 ms spikes.
2. **Remove the intermediate object graph.** Today: bytes, then Protobuf objects, then DTOs, then JSON. Options, cheapest first:
   - Map straight from the parsed message to the response writer, streaming fields out without building DTOs.
   - If the client accepts Protobuf, pass through sub-messages as bytes without materialising them.
   - Deserialise lazily: parse only the fields this endpoint returns.
3. **Shrink payloads at the source.** Ask the upstream for only the fields the timeline needs (a field mask or a slimmer message). Fewer bytes means less to parse and less to allocate.
4. **Check the GC mode, after the code fixes.** Server GC with DATAS (default from .NET 9) adapts heap counts and size. Measure gen0 frequency and pause time before and after; don't tune GC settings to hide allocation.
5. **Make allocation a budget.**
   - Define bytes allocated per request per endpoint as a tracked metric, with a target (for example under 60 KB; illustrative).
   - Add a benchmark of the hot path with a memory diagnoser to CI; fail the build if bytes per operation rise more than 10% (illustrative).
   - Show bytes per request next to p99 on the service dashboard, and review it in the performance review like latency.
6. **Adding pods is the last resort.** It spreads the 18% across more pods but doesn't reduce it: fleet GC CPU per request stays the same, and you pay for it in nodes.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Pooled buffers | Removes LOH churn and most gen2 spikes | Must return every buffer; use-after-return bugs |
| Skip the DTO layer | Halves allocations on the hot path | Couples response shape to the wire schema |
| Lazy or pass-through parsing | Least work per request | Harder code; schema changes need care |
| Smaller payloads | Less parse and network cost | Needs the upstream team's change |
| Add pods | Fast | Keeps paying the 18%; fleet cost rises |

**Where this stops working:** once most allocation is gone and GC is a few per cent of CPU, further pooling adds risk for little gain. At that point serialisation CPU, not GC, dominates, and payload size is the lever.

**Edge cases and exceptions:**

- **Returning a rented buffer twice.** A double return lets two requests share one buffer and leak one user's timeline into another's. Wrap rentals in a single owner type that returns once, and fuzz the path in tests.
- **Pooled buffers that are too big.** Renting 1 MB for a 2 KB payload, then holding it across an `await`, raises memory without raising allocation. Rent to size, and cap pool bucket sizes.
- **Benchmarks that miss production shapes.** A CI benchmark with a 20-post timeline won't see the 85,000-byte LOH boundary that a 500-post timeline crosses. Include the p99 payload size in the benchmark inputs.

#### Follow-up question and quick answer

> **Follow-up:** A developer argues GC is "free" because it runs on background threads. How do you answer?
>
> **Quick answer:** Background GC threads use the same cores your requests need, so 18% of CPU in GC is 18% fewer requests per pod, and blocking gen2 collections still stop every thread. The 600 ms p99.9 spikes are the visible proof.

> 🔗 **Go deeper:** [Q427. DATAS versus Server GC for burst latency](#sa-m09/h-q427-datas-versus-server-gc-for-burst-latency) · [Q94. Six billion JSON events a day versus Avro](#perf-m02/h-q94-six-billion-json-events-a-day-versus-avro)

### Q233. Runtime upgrade programme for 900 banking services

> **Scenario.** A bank runs 900 services on .NET Framework 4.8, .NET 8, whose support ended in November 2026, and Java 8, 11 and 17. Pilot upgrades to .NET 10 and Java 21 cut CPU by 20 to 35% and improved p99, but each takes two to six weeks of team effort, and change windows are scarce. How do you prioritise the programme by performance gain, cost, risk and support exposure, and how do you prove the gains so they fund later waves?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank runs 900 programs on older versions of their underlying platforms, and some of those versions no longer get security fixes. Upgrading makes programs noticeably cheaper and faster, but each upgrade costs weeks of a team's time and a slot in a busy change calendar. The bank needs an order of work that cuts risk first and pays for itself.

**The everyday analogy:** a city bus company re-engines its fleet. New engines burn a quarter less fuel, but the depot has few workshop bays, so it starts with buses whose engines are out of warranty, then the busiest routes where fuel savings are biggest, and banks those savings to pay for the next batch. Where the analogy breaks: a new engine's fuel saving is easy to read off a meter, whereas a software saving hides inside changing traffic, so you need a careful measure or the savings can't be proved.

#### Architectural answer

**1. Root cause / core challenge**

This is a portfolio problem with four inputs per service: **support exposure, performance gain, effort and risk**. The support facts set the clock:

| Runtime | Status (December 2026) |
|---|---|
| .NET 8 | Support ended 10 November 2026: no security patches |
| .NET Framework 4.8 | Supported as a Windows component under the Component Lifecycle Policy; no new runtime performance work |
| Java 11 and 17 (Microsoft Build of OpenJDK) | Earliest end of support September 2027 |
| Java 8 | Depends on the vendor build; check its support date |
| Targets: .NET 10 LTS, Java 21 or 25 LTS | .NET 10 supported to November 2028; Microsoft Build of OpenJDK 21 to at least September 2028, 25 to at least September 2030 |

**Worked example:** the budget and the prize (spread illustrative).

| Quantity | Value |
|---|---|
| Effort at an average of 4 weeks × 900 services | 3,600 team-weeks |
| If the top 10% of services by CPU use 60% of compute | 90 services |
| CPU cut of 25% on those 90 | about 15% of total compute |

So 10% of the effort can deliver most of the saving. The order matters more than the speed.

**2. Production architectural fix**

1. **Score every service** on: support exposure (unsupported now, within 12 months, later), compute spend (CPU-hours from cost data), expected gain (from the pilot range, adjusted by profile type), effort (dependency analysis, test coverage, framework features used) and change-window difficulty. Publish the ranked list.
2. **Wave 0, now: .NET 8 to .NET 10.** It is unsupported, and the jump between modern .NET versions is usually the cheapest (often the two-week end). Security risk drives this wave, not savings. Target .NET 10 LTS, not .NET 11 STS, to avoid upgrading again soon.
3. **Wave 1: high-spend Java 8 and 11 services to 21 or 25.** Largest CPU share, plus container awareness and modern collectors. Use automated refactoring recipes to cut effort, and choose 25 where libraries allow, for the longer support window.
4. **Wave 2: Java 17 and the rest by score.** Java 17 is supported until at least September 2027, so plan it to finish before then.
5. **.NET Framework 4.8 last and by business case.** It is still supported, but porting usually means Windows-to-Linux containers and API changes, so effort is highest. Port services with big compute or modernisation value; leave stable low-spend ones until the application itself is replaced.
6. **Ease change windows.** Ship the runtime upgrade as its own release with no feature changes, behind a canary and an instant rollback (old image kept warm). That makes the change low-risk enough for standard windows.
7. **Prove the gain with a unit metric.** Raw CPU moves with traffic, so measure **CPU-seconds per 1,000 requests** and p99 at matched load: the same replayed load test before and after, plus a production canary on equal traffic share. FinOps converts the change to node-hours and money per service and logs it in a savings register.
8. **Fund the next wave from the register.** The board releases wave *n+1* capacity against realised wave *n* savings. Teams keep part of their saving as capacity for their own backlog, which is the incentive to volunteer.
9. **Governance.** The architecture board sets the runtime standard: only supported LTS versions, N and N-1. An unsupported runtime needs a time-boxed risk acceptance by the CISO. The platform team owns base images; each service owner owns their upgrade.

**3. Key trade-offs**

| Ordering principle | Gain | Cost |
|---|---|---|
| Support exposure first | Removes security risk; audit-friendly | Savings come later |
| Savings first | Funds the programme fastest | Unsupported services wait |
| Effort first (easy wins) | Momentum | Neither the most risk nor the most money |
| Scored mix (recommended) | Balances all three | Needs data and a forum to keep the score current |

**Where this stops working:** if the gains come mostly from a few hot paths, a targeted optimisation can beat a runtime upgrade for less effort. Score "optimise in place" as an option too, especially for .NET Framework services far from a port.

**Edge cases and exceptions:**

- **Gains that don't transfer.** The 20-35% came from pilots, likely CPU-bound services. An I/O-bound service may gain little CPU; measure, don't assume, before counting it in the savings case.
- **Behaviour changes in the new runtime.** Defaults change between versions, for example GC modes, TLS and certificate handling, or serialisation. Run each service's contract and replay tests, not just unit tests.
- **Shared libraries hold everyone back.** One in-house library still on an old target can block 200 services. Upgrade shared libraries first and multi-target them during the transition.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks why the CPU saving doesn't show on the cloud bill after wave 1. What happened?
>
> **Quick answer:** CPU freed inside nodes saves nothing until requests are lowered and nodes are removed. Each wave must end with right-sizing requests and repacking node pools, and the savings register must record node-hours removed, not CPU percentages.

> 🔗 **Go deeper:** [Q212. Compatibility upgrade across 1,400 banking databases](#perf-m05/h-q212-compatibility-upgrade-across-1-400-banking-databases) · [Q312. Shared logging library upgrade raises fleet CPU 15 percent](#perf-m06/h-q312-shared-logging-library-upgrade-raises-fleet-cpu-15-percent)

### Q234. Four thousand OOM kills a day on the shared platform

> **Scenario.** A social network's shared Kubernetes platform records about 4,000 OOM kills a day across 300 services, and each one drops in-flight requests and restarts a cold pod. Teams set memory limits by guesswork, some well above requests and some below real peaks, and node-level memory pressure also evicts innocent neighbours. What memory request and limit policy would you set by workload class, what telemetry makes each kill attributable, and how do you get 40 teams to comply?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** thousands of times a day, a program on the company's shared servers is killed for using too much memory, losing whatever it was doing and restarting slowly. Some teams claim little memory but use a lot, which starves programs from other teams on the same server. Nobody can easily say whose program caused which kill.

**The everyday analogy:** a hostel where guests declare how much luggage they're bringing and a warden assigns dorms on those declarations. Some guests bring three times what they declared, the dorm overflows, and the warden starts throwing out bags, sometimes from guests who packed exactly what they said. Where the analogy breaks: the warden here is two wardens, the kernel and the kubelet, and they choose victims by different rules, so you must know which one acted before you blame anyone.

#### Architectural answer

**1. Root cause / core challenge**

"OOM kill" covers three different events, and the policy must separate them:

1. **Container limit kill.** A container crosses its own memory limit and the kernel kills it. On cgroup v2 the kubelet by default sets `memory.oom.group`, so the whole container dies, not just one process. Cause: limit below real peak. Owner: the service team.
2. **Kubelet eviction.** The node drops below its eviction threshold (on AKS 1.29 and later, `memory.available` under 100 Mi by default) and the kubelet evicts pods, preferring those using most memory above their requests. Cause: neighbours whose limits are far above requests overcommit the node. The evicted pod may be innocent.
3. **Node-level kernel OOM.** Memory runs out faster than the kubelet can evict, and the kernel picks a victim by OOM score, where BestEffort pods go first.

**Worked example:** the cost (spread illustrative).

| Quantity | Value |
|---|---|
| Average kills per service per day | 4,000 ÷ 300, about 13 |
| In-flight requests lost per kill (illustrative) | 50 |
| Requests failed per day | about 200,000 |
| Cold restarts per day, at 40 s each of degraded service | about 44 pod-hours of warm-up |

The distribution is usually skewed: a few services cause most kills. Find them before writing policy.

**2. Production architectural fix**

1. **Make every kill attributable (weeks 1-4).** Join three sources into one table per event: container last-terminated reason (`OOMKilled`) from kube-state-metrics or Container insights, pod eviction events with their reason, and node kernel logs for system OOM. Enrich with the owner label, namespace, node and the memory working set against limit just before the kill. Require an owner label on every workload by admission policy.
2. **Set policy by workload class.**

| Class | Memory request | Memory limit |
|---|---|---|
| Latency-critical, managed runtimes with a fixed heap | Measured p99 working set + 20% | Equal to request |
| General stateless | Measured p99 working set + 20% | At most 1.5 × request |
| Batch and best-effort | Measured peak | Equal to request, on its own node pool with a low priority class |

   Enforce the ratio with a namespace `LimitRange` (`maxLimitRequestRatio`) and defaults for pods that set nothing. Azure Policy for AKS has built-in definitions for container CPU and memory limits; use them, or custom Gatekeeper constraints, for the rest.
3. **Give teams the numbers, not just the rule.** Publish per-service recommendations from VPA in `Off` mode and from runtime metrics, noting that AKS's VPA doesn't support JVM workloads, so Java services use GC-log live sets plus non-heap.
4. **Roll out audit first, then deny.** Four weeks in audit mode with a weekly report per team, then deny new deployments that break the class rules, then require existing workloads to conform by a date.
5. **Make compliance visible.** A scorecard per team: kills per 1,000 pod-hours, evictions caused (memory above request on nodes that evicted others) and evictions suffered. Link it to each service's error budget, so kills spend the team's own budget.
6. **Governance and success measure.** The platform team owns the policy and telemetry; the SRE forum reviews the scorecard monthly; exceptions need a named owner and an expiry. Target: kills down from 4,000 to under 400 a day within a quarter, and evictions of compliant pods near zero (illustrative targets).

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
| Limit equal to request | No overcommit; predictable nodes | More memory reserved; fewer pods per node |
| Bounded ratio for stateless | Some burst allowed | Residual eviction risk on busy nodes |
| Deny mode | Policy actually holds | Blocked deployments; needs a fast exception path |
| Scorecards | Teams see their own impact | Data must be trusted, or teams argue the numbers |

**Where this stops working:** if a service's memory grows with input size (a large upload, a huge query result), no static limit fits every request. Bound the input, stream instead of buffering, or isolate that work in a job with its own sizing.

**Edge cases and exceptions:**

- **Sidecars and init containers.** A mesh sidecar or log agent hitting its own limit kills the pod's traffic too, but shows under the sidecar's name. Attribute sidecar kills to the platform team that owns the sidecar, not to the service.
- **Memory that isn't the app's heap.** Page cache from file writes and `tmpfs` volumes (`emptyDir` with medium Memory) count against the container. A team that writes logs to a memory-backed volume will see kills its heap metrics can't explain.
- **Single-process kill behaviour.** Some workloads, such as a supervisor running worker processes, prefer the cgroup v1 style of killing one process. The kubelet's `singleProcessOOMKill` setting restores it per node; put those workloads on a dedicated pool rather than changing it everywhere.

#### Follow-up question and quick answer

> **Follow-up:** A team says equal requests and limits waste memory because their service idles at a third of its peak. What do you offer?
>
> **Quick answer:** Use the general stateless class with a bounded ratio, or scale out horizontally on load so each pod's peak is lower. Then use in-place pod resize (GA in Kubernetes 1.35) for planned peaks. What you don't allow is a limit far above request on a shared node, because the neighbours pay for it.

> 🔗 **Go deeper:** [Q11. What are the QoS classes, and who gets evicted or OOM-killed first?](#k8s-interview-tier1/h-q11-what-are-the-qos-classes-and-who-gets-evicted-or-oom-killed-first) · [Q247. Burstable fraud pods evicted at payday peak](#perf-m05/h-q247-burstable-fraud-pods-evicted-at-payday-peak)

> **Mini-challenge:** *(Solution Architect)* A social network's Java notification-rendering service runs in 4 GiB containers on default JVM ergonomics. Under load, GC takes 15% of CPU and the pod allocates about 400 MB a second at 2,000 requests a second. Native memory tracking measures 1.1 GiB of non-heap memory at peak. The team proposes `-XX:MaxRAMPercentage=95` and a switch to generational ZGC in the same release. Predict what happens, and size it properly.

<details><summary>Answer</summary>

Today the heap is 25% of 4 GiB, 1 GiB, so collections run back to back. At 95% the heap may grow to 3.8 GiB; add 1.1 GiB of non-heap and the process wants **4.9 GiB in a 4 GiB container**. The kernel kills it, and Java never raises an `OutOfMemoryError` ([Q228](#perf-m05/h-q228-jvm-heap-at-a-quarter-of-an-8-gib-container)). ZGC makes it worse, because a concurrent collector needs extra heap headroom to collect while the app allocates ([Q227](#perf-m05/h-q227-g1-pauses-break-a-market-making-quote-budget)).

Budget top down: 4 GiB − 1.1 GiB non-heap − about 0.4 GiB margin = **2.5 GiB heap**, about 62% of the limit and 2.5 times today. Then attack allocation: 400 MB ÷ 2,000 is 200 KB per request. Pool buffers and skip the intermediate object graph ([Q232](#perf-m05/h-q232-timeline-service-spends-18-percent-cpu-in-gc)), and track bytes per request as a CI budget. Change one thing per release. Move to ZGC only if a measured pause budget demands it.

</details>

## Storage, I/O and log-write performance (Q235–Q243)

### Q235. Striped disks hit the VM uncached throughput cap

> **Scenario.** A broker's post-trade database runs SQL Server on an Azure VM. To fix slow end-of-day processing, the team striped eight Premium SSD data disks whose combined provisioned throughput is twice the VM size's uncached disk limit. Throughput did not move, and log flush latency still climbs past 20 ms at market close. How do you show which ceiling binds, disk or VM, and do you change the VM size, use different disk types or separate log from data?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the team bought more disks to make the end-of-day run faster, but the server those disks plug into has its own speed limit, and it was already full. So the new disks sit half idle, the nightly batch still overruns, and every trade confirmation waits behind the batch to be written down safely.

**The everyday analogy:** a reservoir has eight sluice gates, and the engineers open all eight to fill the irrigation canal faster. But the canal is only half as wide as the eight gates together, so the water level in the canal stays the same and the gates just back up. Where the analogy breaks: on Azure the "canal" isn't fixed for ever; you can buy a wider one (a bigger VM size) or send some water round a side channel (the host cache or the local temp disk), which a real dam can't do.

#### Architectural answer

**1. Root cause / core challenge**

The VM is the ceiling, not the disks. Learn describes the uncached path in order: each I/O passes **disk-level provisioning, then VM-level provisioning**. With eight disks whose throughput adds up to twice the VM's uncached limit, half the stripe's capacity can never be used. Adding disks raised the wrong limit.

Log flush latency rises for the same reason. The transaction log lives behind the same VM uncached budget as the data files. At market close, checkpoint writes and the end-of-day batch's large reads fill that budget. The small, latency-critical log writes then queue behind them. Premium SSD's design target is single-digit milliseconds, so 20 ms is queueing, not the disk.

**How to prove it (one market close is enough):**

1. **VM Uncached Bandwidth Consumed Percentage** and **VM Uncached IOPS Consumed Percentage** sit at 100% during the batch. Learn says 100% means you are capped by the VM's uncached limit.
2. **Data Disk Bandwidth Consumed Percentage**, split by LUN, shows each disk near 50%. That rules out the disks.
3. Inside SQL Server, `sys.dm_io_virtual_file_stats` shows write stall per file. Log stalls rise in step with the VM metric, and `WRITELOG` waits climb.

**Worked example (illustrative VM numbers):**

- Eight P30 disks at 200 MB/s each = 1,600 MB/s provisioned. Suppose the VM's uncached limit is 800 MB/s: half the stripe is unusable.
- Little's law at the cap: if SQL Server keeps 256 I/Os outstanding and the VM serves 12,800 uncached IOPS, each I/O waits 256 / 12,800 = **20 ms**. That's the log flush time you see.

```mermaid
flowchart LR
  SQL["SQL Server<br/>data, log, tempdb"] --> CAP["VM uncached limit<br/>binds at 100%"]
  SQL --> CACHE["Host cache and temp disk<br/>separate cached limit"]
  CAP --> D1["Eight Premium SSD disks<br/>each near 50% busy"]
  CACHE --> D1
```

**2. Production architectural fix**

1. **Tonight: take load off the uncached path.**
   - Move `tempdb` to the local temporary disk. Learn notes its I/O counts against the **cached and temp** limit, not the uncached one.
   - Set host caching to **Read-only** on data-file disks. Cache-hit reads then count against the separate cached limit. Keep **None** on the log disk: Learn warns that caching on log disks risks ACID durability. Stop SQL Server first, because changing cache settings detaches and reattaches the disk.
2. **Separate log from data, but understand what that buys.** A separate log pool stops log writes sharing a stripe queue with data writes. It doesn't give them their own VM budget. So separation fixes the queue order only if the VM limit has headroom.
3. **Resize the VM by remote-storage throughput, not vCPU.** Choose the size from the published uncached IOPS and MB/s. Learn recommends the Ebdsv5 and Ebsv5 series with Premium SSD v2 for high I/O SQL Server. If licensing is a worry, look at constrained-vCPU sizes (check the current docs for which sizes keep the storage limits).
4. **Give the log sub-millisecond storage.** Learn says to use Premium SSD v2 or Ultra Disk for the log when you need submillisecond latency, and Write Accelerator on M-series VMs. Premium SSD v2 also lets you set IOPS and throughput without striping.
5. **Fix the batch.** Large scans at market close compete with commits. Run them against a readable secondary, or batch them by account range so they don't saturate the path at the moment trades settle.
6. **Guardrail.** Alert at 80% on both VM uncached metrics. Add a design rule: total provisioned disk throughput should match the VM's uncached limit, not exceed it twice. Note Learn's warning that the stripe's column count is fixed at pool creation, so adding disks later adds capacity, not speed.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Bigger VM | Raises the binding cap at once | More cores to license; may need a family change |
| Read-only cache plus local `tempdb` | Free headroom on the uncached path | Only helps cache hits; `tempdb` is lost on reboot by design |
| Premium SSD v2 or Ultra for log | Sub-ms flushes | Zonal VM needed; no host caching on these disks |
| Write Accelerator | Lowest log latency | M-series only; per-VM disk limits |
| Separate log pool | Stops log writes queueing behind data | Useless on its own if the VM cap stays at 100% |

**Where this stops working:** if the VM's uncached metrics sit well below 100% but log flushes are still slow, the VM isn't the ceiling. Then look at the log disk's own IOPS cap, VLF fragmentation or log growth events.

**Edge cases and exceptions:**

- **Big disks lose the cache.** Learn says host caching isn't supported on disks of 4 TiB and larger. If someone "upgrades" data disks to P50 to get more throughput, the read-only cache silently disappears. Keep data disks at P40 or smaller when the cache matters.
- **NVMe controller VMs hide a metric.** Data Disk Latency (Preview) isn't available on VMs using the NVMe disk controller. Lean on Consumed Percentage metrics and SQL Server's own file stats there.
- **VM-level bursting can mask the cap.** Many VM sizes burst above their uncached limit for up to 30 minutes on credits. A short test passes; a two-hour close drains the credits and the cap returns. Watch **VM Uncached Used Burst BPS Credits Percentage**.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why you can't just add four more disks to the pool instead of paying for a bigger VM.
>
> **Quick answer:** Because the disks aren't the limit. The VM's uncached ceiling is already at 100%, and the stripe width is fixed at pool creation. More disks add cost and capacity but zero throughput. The cheaper move is to take reads and `tempdb` off the uncached path first, and resize only if the metric still sits at 100%.

> 🔗 **Go deeper:** [Q156. Nightly price import hits the log-rate ceiling](#perf-m03/h-q156-nightly-price-import-hits-the-log-rate-ceiling) · [Q11. What are managed disks, and how do you choose between disk types?](#az-interview-tier1/h-q11-what-are-managed-disks-and-how-do-you-choose-between-disk-types)

### Q236. Disk burst credits run out mid-sale

> **Scenario.** A retailer's self-managed order-processing VMs use small Premium SSD disks that rely on credit-based bursting. In testing, 20-minute sale simulations passed easily, but on the real day, a three-hour sale ran out of burst credits after about 30 minutes, write latency rose from 2 ms to 40 ms, and order confirmation lagged by 9 minutes. What did the test miss, and do you change the performance tier, move to on-demand bursting, or provision IOPS independently of size?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the order servers' disks have a reserve tank of extra speed that lasts about half an hour. The rehearsal lasted 20 minutes, so it never touched the bottom of the tank. On sale day the tank ran dry, every order slowed to the disk's everyday speed, and shoppers waited nine minutes for confirmations.

**The everyday analogy:** a scuba diver trains in the pool with a full tank for 20 minutes and surfaces happy. On the real reef dive she plans for three hours on the same tank. The tank was never the problem in training because training never lasted long enough to empty it. Where the analogy breaks: a disk doesn't stop when credits run out; it drops back to its baseline speed, so work keeps flowing but a queue builds behind it.

#### Architectural answer

**1. Root cause / core challenge**

The test measured **burst capacity, not baseline capacity**. Learn says credit-based bursting lets a disk burst at its maximum rate **for up to 30 minutes** from a bucket that starts full, and that it is **best effort and not guaranteed**. A 20-minute simulation never empties the bucket. The real sale emptied it at about the 30-minute mark, exactly as designed.

After that, the disk falls to its **provisioned** IOPS. On small Premium SSDs that gap is huge. Learn's table gives a P10 500 IOPS baseline against a 3,500 IOPS burst, and a P20 2,300 against 3,500.

**Why latency went from 2 ms to 40 ms and confirmations lagged 9 minutes:** once demand exceeds the baseline, the excess queues. Little's law ties the two: latency = outstanding I/Os ÷ IOPS served. The queue grows for as long as arrival rate beats service rate, so the order backlog compounds minute by minute.

**Worked example (illustrative P10 disk):**

- Demand during the sale: 2,000 write IOPS. Baseline: 500 IOPS.
- Credits cover the gap for up to 30 minutes. After that, 1,500 IOPS a second go unserved.
- At 80 outstanding I/Os, latency = 80 ÷ 2,000 = 40 ms while bursting is barely holding, and grows without bound once it can't.

**How to prove it:** **Data Disk Used Burst IO Credits Percentage** (emitted every five minutes) reaches 100% at the 30-minute mark. **Data Disk IOPS Consumed Percentage** then pins at 100% of the *target*, and **Data Disk Target IOPS** shows the baseline the disk fell to.

**2. Production architectural fix**

First, a correction to one of the options in the question. **On-demand bursting cannot apply to these disks.** Learn is explicit: on-demand bursting is only available for Premium SSD disks **larger than 512 GiB**, and Premium SSDs of 512 GiB or smaller always use credit-based bursting. "Small" disks are in that group, so the option is off the table unless you also grow each disk past 512 GiB.

1. **Before the next sale (minutes, no downtime): raise the performance tier.** Learn says most tier changes need no downtime, and the tier can be set above the size's baseline: a 128 GiB P10 can run at P30 or higher. Billing follows the tier while it's set. The catch: a tier can be **downgraded only once every 12 hours**, so plan the step down.
2. **Durable fix: move order disks to Premium SSD v2.** You set IOPS and throughput independently of size. Every disk gets 3,000 IOPS and 125 MB/s free, scaling at 500 IOPS per GiB up to 80,000. You can change performance four times in 24 hours, so you can raise it for the sale and lower it afterwards. Learn now supports converting existing data disks to Premium SSD v2 in place (VM restart, degraded performance until `completionPercent` reaches 100). Host caching and bursting must be off first.
3. **Check the VM too.** VM-level bursting is also credit-based with the same 30-minute shape. Size the VM so its **uncached** limit covers the sale's baseline demand.
4. **Fix the test, which is the real lesson.** Run sale simulations for the **full sale length plus 30 minutes**, starting from a disk that has already burst that morning. Fail the test if the credit metric passes 50%.
5. **Guardrail.** Ban credit bursting from capacity plans for anything with a peak longer than 20 minutes. Learn's own SQL Server guidance limits credit bursting to small dev/test and departmental systems.

**3. Key trade-offs**

| Option | Fits | Cost and risk |
|---|---|---|
| Higher performance tier | Known peaks, quick change | Billed at the higher tier; 12-hour downgrade lock |
| On-demand bursting | Only disks larger than 512 GiB | Hourly enablement fee plus per-transaction burst charges; enable only on a detached disk or stopped VM |
| Premium SSD v2 | Sustained, variable load | Zonal VM in most regions; no host caching; not an OS disk |
| Bigger disk just for IOPS | Nothing new | Paying for unused capacity |

**Where this stops working:** if the order database's real problem is the VM's uncached cap, faster disks change nothing. And if sale peaks are short and rare, a scheduled tier change is cheaper than permanent Premium SSD v2 IOPS.

**Edge cases and exceptions:**

- **The bucket may not be full on the day.** Credits restock "in less than a day", but a morning reindex or backup can drain them before the sale opens. Schedule heavy maintenance the day before, not the morning of.
- **IOPS and throughput credits are separate buckets.** A disk can run out of throughput credits while IOPS credits remain, or the reverse. Watch both **Used Burst IO** and **Used Burst BPS** credits.
- **Tier changes and Terraform.** Learn warns that changing a tier through Terraform on a running VM shuts the VM down and restarts it. Use the CLI or API for the sale-day change.

#### Follow-up question and quick answer

> **Follow-up:** Why not simply leave the disks on a high performance tier all year?
>
> **Quick answer:** You'd pay the higher tier's rate every hour for a peak that lasts a few days. Premium SSD v2 is the cleaner answer: a baseline sized for normal trade, raised by script before the sale and lowered after, within its four changes a day.

> 🔗 **Go deeper:** [Q667. Five-minute load test that measured burst capacity](#sa-m14/h-q667-five-minute-load-test-that-measured-burst-capacity) · [Q241. Disks sized by capacity to buy IOPS](#perf-m05/h-q241-disks-sized-by-capacity-to-buy-iops)

### Q237. One storage account serves every thumbnail

> **Scenario.** A social network serves 70,000 thumbnail and avatar reads a second at peak from a single Blob Storage account behind its CDN. When a breaking-news event drops the cache-hit ratio, origin traffic spikes, the account returns server-busy errors, and 6% of image requests fail. Other teams have copied the single-account pattern. How do you design a storage-account sharding standard, choosing between per-workload accounts, hashed distribution and CDN origin shielding, and what are the operational costs?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** every profile picture and thumbnail comes from one storage bucket, with a delivery network in front that normally answers most requests itself. When big news breaks, millions of people look at images the network hasn't stored yet, so the requests fall through to the bucket, which starts refusing them. One in sixteen images fails, and other teams have built the same weak spot.

**The everyday analogy:** a temple runs one main kitchen and dozens of small stalls around the town that hand out prasad. On an ordinary day the stalls have plenty. On a festival day the crowd asks for sweets the stalls don't stock, and everyone is sent to the main kitchen at once, which shuts its doors. Where the analogy breaks: here the kitchen isn't too small overall; it is one counter inside it, the one serving the newest sweets, that gets mobbed.

#### Architectural answer

**1. Root cause / core challenge**

Start with what the limit really is, because it changes the answer. Learn's current scale targets (updated December 2026) say a standard account has **no architectural limit** on request rate, and that throughput **scales with your data footprint and demand**. Request-rate targets apply **per blob and per partitioned prefix**: up to 5,500 reads a second on a single blob and 3,500 writes a second per partitioned prefix in the hot tier. Learn also says that when traffic reaches what a **partition** can handle, the service returns 503 Server Busy or 500 Operation Timeout, and it asks you to avoid sudden spikes.

So "one account" is not the bug in itself. The breaking-news failure has two parts:

1. **A sudden step in origin traffic.** At a 95% hit ratio the origin sees 70,000 × 5% = 3,500 reads a second. If news drops the ratio to 80%, origin traffic is 14,000 a second, **four times higher within a minute**. Partitions that scale with demand need time to rebalance.
2. **Concentration.** The news images are new uploads with names that sort together (date or sequence prefixes), so writes and the first reads land on the same partitioned prefix. A single viral avatar can approach the per-blob read target on its own.

**How to prove it:** split storage metrics (`Transactions` by `ResponseType`) to count `ServerBusyError` and `ServerTimeoutError`. In `StorageBlobLogs`, group throttled requests by blob-name prefix: if most share a prefix, it's a partition hot spot. Line that up with the CDN hit-ratio report.

**2. Production architectural fix**

1. **Reduce origin misses first (largest effect).**
   - Version every image URL and cache it for a long time, so a hit stays a hit. Avatars change rarely; treat a change as a new URL.
   - Learn notes each Front Door edge site keeps **its own** cache, so a new object misses once per edge. There's no documented origin-shield setting to pick for Front Door (check the current docs). Build a **regional shield tier** yourself: a small caching proxy fleet in the origin region, so edge misses for the same object collapse into one storage read.
   - Pre-warm: when the newsroom publishes, request the lead images through the shield before the push notification goes out.
2. **Spread names so partitions can spread.** Prefix each blob name with a short hash of its ID, for example `a7/3f/userid.jpg`, instead of a date or sequence. That spreads both upload writes and first reads across many partitions.
3. **Shard by workload, then hash inside the workload.**
   - **Per-workload accounts** isolate blast radius and cost: avatars, post thumbnails and news media each get their own account. A news spike can't fail avatars.
   - **Hashed distribution** across N accounts per workload, chosen by the hash prefix, adds parallel capacity and limits any one account's ramp. Keep N small (4 or 8, illustrative), because every account adds keys, networking, policy and alerts.
4. **Make clients retry well.** Exponential backoff with jitter on 503, as Learn recommends, and a placeholder image after one retry, not an error.
5. **For the hottest data, evaluate Turbo tier.** Learn lists it as a **preview** SSD-backed tier with up to 50,000 reads a second per blob. It isn't a standard to mandate while in preview.

**The enterprise standard (owned by the platform architecture board):**

- A storage module that creates per-workload accounts with hash-prefixed naming and diagnostic settings on by default.
- A rule: any account behind a CDN must declare its expected origin rate at 50% hit ratio and pass a load test at that rate.
- Success metric: image failure rate under 0.1% (illustrative) at the next breaking-news event, and origin requests per 1,000 page views falling quarter on quarter.

**3. Key trade-offs**

| Choice | Helps | Operational cost |
|---|---|---|
| Per-workload accounts | Blast radius, cost attribution | More accounts: 250 per region per subscription by default, up to 1,000 by self-service quota |
| Hashed names and accounts | Spreads partitions and ramp | Routing logic in upload and URL code; harder listing and lifecycle rules |
| Shield tier | Collapses edge misses | A new tier to run, patch and size; another hop on misses |
| Long-TTL versioned URLs | Fewer misses, cheapest | Purging bad images needs a new URL, not a refresh |

**Where this stops working:** if one object alone is hotter than the per-blob read target, no amount of account sharding helps; only caching that object (or copying it under several names) does.

**Edge cases and exceptions:**

- **Retries can make the spike worse.** Clients and the CDN that retry immediately on 503 double origin load at the worst moment. Cap retries at one, with jitter, and serve a placeholder.
- **Front Door validators.** Learn notes Front Door supports only `Last-Modified` for revalidation and that Azure Storage might not return consistent `Last-Modified` across replicas for content above 8 MB. Thumbnails are small, but large news video on the same pattern can see validator mismatches.
- **Renaming in place breaks caches and links.** Moving existing blobs to hash prefixes changes every URL. Apply the scheme to new uploads and migrate old objects only when they're next touched.

#### Follow-up question and quick answer

> **Follow-up:** The finance partner asks whether 30 storage accounts per product will blow up costs.
>
> **Quick answer:** Account count barely changes the storage bill, which is per GB and per transaction. The real costs are people: keys, private endpoints, policy and alerts per account. That's why the standard is a module that stamps them out identically, and why hashing stops at a small N.

> 🔗 **Go deeper:** [Q84. Live manifests with a 2-second TTL hammer the origin](#perf-m02/h-q84-live-manifests-with-a-2-second-ttl-hammer-the-origin) · [Deep dive 7 · CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door)

### Q238. Zone-redundant commit standard across tier-one ledgers

> **Scenario.** A banking group mandates zone-redundant synchronous replication for all 40 tier-one ledgers to meet a zero data loss requirement. After rollout, commit latency rose by 1.5 to 3 ms, and two high-volume ledgers that commit each posting separately lost 35% of their peak throughput. The resilience office will not grant exemptions. How do you restore throughput through group commit, batching and transaction design without weakening the standard, and how do you predict the impact for the next 20 systems?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank now insists every ledger saves each transaction in two data centres before saying "done", so nothing is lost if one burns down. That costs a couple of milliseconds per save. Most systems shrugged, but two that save every posting on its own slowed by a third at peak.

**The everyday analogy:** an office lift used to go straight to the vault floor; the new rule adds a stop at a security desk on the mezzanine for every trip. If each clerk rides alone, the extra stop cuts the lift's trips per hour sharply. If the lift waits a moment and carries eight clerks, everyone still passes the desk and the lift moves far more people. Where the analogy breaks: clerks can see the queue and choose to share; database commits only share a ride if the engine or the code is built to let them.

#### Architectural answer

**1. Root cause / core challenge**

The standard didn't make the ledgers slower; it exposed **serial commit design**. With synchronous zone-redundant replication, a commit returns only after the log record is durable in a second zone. Azure Database for PostgreSQL's HA page describes exactly this: the primary acknowledges after the standby persists the WAL, and "this extra round-trip adds latency".

A connection that commits each posting separately is bounded by one commit per round trip:

**Worked example (the two hot ledgers, illustrative before-latency):**

- Before: commit latency 4 ms. Each connection does at most 1,000 ÷ 4 = 250 commits a second.
- After: 4 + 2.2 ms (mid-range of 1.5 to 3) = 6.2 ms, so 1,000 ÷ 6.2 = **161 a second**. That's a 35% drop, which matches the incident.
- Ledgers that commit in batches, or with many concurrent sessions, barely notice: their throughput is bounded by log bandwidth, not round trips.

So the predictor is simple: **throughput loss ≈ added latency ÷ new commit time**, but only for workloads whose throughput is set by serial commits per session.

**How to prove it:** sample active sessions waiting on commit (`SyncRep` wait events in PostgreSQL, `HADR_SYNC_COMMIT` in SQL Server Always On). If most of the time per posting is commit wait, not CPU or locks, the model holds.

**2. Production architectural fix**

None of the following weakens the standard: every acknowledged posting is still durable in two zones.

1. **Group commit in the application.** Change the posting path so a single writer collects postings for up to 1 to 2 ms (illustrative) or 50 postings, whichever comes first, writes them in one transaction and acknowledges each caller only after that commit returns. One round trip now covers 50 postings. Each caller waits a little longer, but throughput per connection rises by an order of magnitude.
2. **Let the engine group commits.** Concurrency helps by itself: concurrent commits share log flushes. PostgreSQL's `commit_delay` (default zero, applied only when at least `commit_siblings` transactions are active, default five) lets the engine wait briefly to gather more commits into one flush. Test it; it trades a small latency increase for fewer flushes.
3. **Transaction design.** Many ledgers post a business transaction as several separate commits (debit, credit, fee, audit). Make the double entry one transaction. That cuts commits per business event from four to one before any batching.
4. **Partition the writers.** If ordering is needed only per account, run one group-commit writer per account range. Throughput scales with writers, not with the single commit stream.
5. **Block the quiet bypass.** PostgreSQL lets a session `SET LOCAL synchronous_commit TO OFF`. A desperate team will find it. Add a governance check that scans code and server logs for per-session overrides on tier-one systems.

**Predicting the next 20 systems (owned by the architecture review board, run by the platform team):**

- **Classify** each system by commit pattern from a week of telemetry: commits per second, mean commit latency, sessions in commit wait, and commits per business transaction.
- **Score** the risk with the formula above. A system whose sessions spend more than about a third of their time in commit wait is "red" (illustrative threshold).
- **Measure, don't guess:** before cut-over, run the system's replayed peak against a test instance with zone-redundant HA on and off, and record the delta.
- **Fund the fix before the mandate lands:** red systems get engineering time for batching in the same quarter as the change. Success is zero systems losing more than 10% peak throughput (illustrative) at go-live.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| App group commit | Largest: one round trip per batch | Code change; per-posting latency rises by the batch window |
| Engine `commit_delay` | No code change | Small; can add latency at low concurrency |
| One commit per business transaction | Fewer commits, cleaner invariants | Refactor of posting logic |
| More writers by account range | Scales throughput | Ordering only per range; more connections |

**Where this stops working:** if a ledger's SLA demands per-posting acknowledgement faster than the zone round trip itself, batching can't help, and you're into same-zone synchronous replicas plus asynchronous cross-zone copies, which the standard forbids.

**Edge cases and exceptions:**

- **Hot accounts serialise anyway.** If 30% of postings hit one fee account, they contend on its row lock no matter how commits are batched. Split hot accounts into sub-ledgers first.
- **The quorum can move.** Learn notes the PostgreSQL HA design keeps a WAL replica in another zone to keep quorum when the standby is unavailable. Commit latency then depends on that replica's zone. Measure latency during standby maintenance, not just steady state.
- **Batch failures must fail every caller.** If a batched transaction rolls back, every posting in it failed. The writer must return an error to all callers, never a partial "done".

#### Follow-up question and quick answer

> **Follow-up:** The resilience office asks whether group commit means a crash can lose the postings still waiting in the batch.
>
> **Quick answer:** Yes, but those postings were never acknowledged, so the callers retry them with their idempotency keys. Zero data loss means no *acknowledged* commit is lost, and that still holds.

> 🔗 **Go deeper:** [Q10. Raft commit latency across three regions](#perf-m01/h-q10-raft-commit-latency-across-three-regions) · [Q21. Shared fee and suspense accounts cap the ledger](#perf-m01/h-q21-shared-fee-and-suspense-accounts-cap-the-ledger) · [Q242. Per-transaction fsync caps the payment journal](#perf-m05/h-q242-per-transaction-fsync-caps-the-payment-journal)

### Q239. Self-managed search nodes saturate disk on segment merges

> **Scenario.** A marketplace runs a self-managed Elasticsearch cluster on AKS, backed by Premium SSD persistent volumes. During a catalogue reload of 40 million price updates before a sale, segment merges push disk IOPS to their provisioned cap, and search p99 rises from 60 ms to 1.4 s on the same nodes. Do you move to local NVMe, provision IOPS separately, throttle merges or split indexing from query nodes, and how do you weigh durability and rebuild time?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** just before a sale, the shop rewrites the prices of 40 million products in its search engine. The engine tidies its files in the background while it does this, and the tidying uses up all the disk speed. Shoppers searching at the same moment wait more than a second for results, right when they're deciding what to buy.

**The everyday analogy:** a grain warehouse at harvest has one loading door. Trucks are unloading and the workers re-stack sacks into bigger piles, while shopkeepers come through the same door to buy. When re-stacking takes over the door, buyers stand in the yard. Where the analogy breaks: the search engine re-stacks the *same* grain several times over (merging merged files), so the work is several times larger than the harvest itself.

#### Architectural answer

**1. Root cause / core challenge**

In Lucene, which Elasticsearch is built on, an update is **delete plus re-index**. Each of the 40 million updates writes a new copy of the whole product document into a fresh segment and marks the old copy deleted. Merges then rewrite those segments, often several times, to reclaim the deletes. With one replica, every node does the same work twice over the cluster.

That write amplification shares the disk with search. Searches that miss the file-system cache need random reads, and they queue behind merge writes at the IOPS cap. The 1.4 s p99 is queueing, not slow queries.

**Worked example (illustrative document size and window):**

- 40 million updates in 2 hours = about 5,600 documents a second.
- At 2 KB per document that is about 11 MB/s of new data, doubled by one replica to 22 MB/s.
- If merges rewrite each byte about five times, disks see about 110 MB/s of writes plus merge reads, enough to pin a Premium SSD at its IOPS cap, with nothing left for search.

**How to prove it:** the node stats API shows merge time and `throttle_time` per index rising with the reload. The Azure **Data Disk IOPS Consumed Percentage** for those volumes sits at 100%, and search latency on the same nodes tracks it minute by minute.

**2. Production architectural fix**

1. **Change the data shape first (biggest win).** Prices are the volatile field; titles, descriptions and attributes aren't. Move prices into a small, separate price index keyed by SKU, or into a price service applied after retrieval. A price change then rewrites a tiny document, not a 2 KB product. Most of the merge work disappears.
2. **Load in bulk, refresh less.** Elastic's own guidance: use bulk requests, and raise `refresh_interval` (for example to `30s`) during heavy writes, or set it to `-1` for a full load into a new index. Fewer refreshes mean fewer tiny segments to merge.
3. **Build new, then swap (split indexing from query).**
   - Reindex the full catalogue into a **new index** with `number_of_replicas: 0` and refresh off, placed on a separate indexing node pool by shard allocation filtering.
   - Force-merge it, add replicas, move it to the query nodes, then flip an **alias**. Search never shares a disk with the bulk rewrite.
   - Elastic warns that zero replicas risks data loss if a node fails, so the source of truth must stay elsewhere. It does: the catalogue database.
4. **Throttle merges only as a stop-gap.** `index.merge.scheduler.max_thread_count` defaults to half the processors in recent versions. Lowering it slows merges, but segments then pile up and search slows from the other side.
5. **Storage: pick by rebuild time, not just speed.**
   - **Premium SSD v2:** set IOPS and throughput independently of size and raise them for the reload window, within four changes a day. Durable across node loss.
   - **Local NVMe via Azure Container Storage v2:** sub-millisecond latency and very high IOPS. But Learn says data is lost if the VM is stopped or deallocated, or the node is deleted.
6. **Guardrail.** A pre-sale load test that runs the reload and the search peak together, with a p99 gate.

**Durability and rebuild time.** On local NVMe, replicas and a snapshot repository in Blob Storage are your durability. Losing a node means copying its shards from replicas over the network: 1 TB per node at 250 MB/s (illustrative) is about 70 minutes with one replica fewer than planned. Losing a whole node pool on upgrade means restoring from snapshots, which takes hours. Use local NVMe for query replicas you can rebuild, never as the only copy.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Separate price index | Removes most merge work | Query joins or a post-filter; two indexes to keep in step |
| Build new and alias swap | Search isolated from bulk load | Double storage during the build; relocation I/O |
| Premium SSD v2 | IOPS on demand, durable | Zonal node pools; four changes a day |
| Local NVMe | Fastest disks | Ephemeral; rebuild time on node loss; L-series cost |
| Merge throttling | Instant | Segment count grows; search slows later |

**Where this stops working:** if prices must be searchable and sortable within seconds of change across 40 million SKUs, a separate price index makes every price-sorted query pay a join. Then a search engine with native partial updates, or a managed service, may win.

**Edge cases and exceptions:**

- **Alias swap and in-flight updates.** Updates that arrive while the new index is building go only to the old index. Replay them from the change feed by timestamp before the swap, or prices regress silently.
- **AKS node upgrades on local NVMe.** A node image upgrade reimages nodes and wipes local disks. Set pod disruption budgets so only one replica of each shard is rebuilt at a time.
- **Shared page cache.** Elastic advises giving at least half of memory to the file-system cache. A JVM heap set too large on the same node starves the cache and turns every search into a disk read, even after the merges finish.

#### Follow-up question and quick answer

> **Follow-up:** Why not just buy twice the provisioned IOPS for the whole year?
>
> **Quick answer:** Because the merge load comes from the data shape, not the disks. Doubling IOPS buys headroom until the catalogue doubles. Splitting the volatile price field removes most of the work, and Premium SSD v2 lets you raise IOPS for the reload window only.

> 🔗 **Go deeper:** [Q255. Post indexing at 30,000 a second slows search](#perf-m05/h-q255-post-indexing-at-30-000-a-second-slows-search) · [B-tree vs LSM-tree](#sd-storage-engines/h-b-tree-vs-lsm-tree)

### Q240. Compaction storms in the chat history store

> **Scenario.** A messaging app stores 40 billion chat messages in a wide-column database that uses log-structured storage on managed disks. Each evening, write p99 rises from 4 ms to 90 ms and read p99 from 8 ms to 300 ms whenever large compactions run, because compaction and live traffic compete for the same disk throughput. Do you change the compaction strategy, size disks for compaction headroom, separate hot and cold data or move storage tier, and how do you prove which one matters?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the chat database saves new messages quickly by appending them to files, and later merges those files in the background. Every evening, just as people chat most, a huge merge runs and eats the disks' speed. Sending and loading messages slows down sharply for everyone.

**The everyday analogy:** a city sends its street-sweeping machines out at 6 pm, the same hour as rush traffic. The sweepers do needed work, but they take a lane on every main road. Moving them to 3 am, or sweeping only the streets that are actually dirty, clears the roads. Where the analogy breaks: compaction can't always be pushed to 3 am; if it falls too far behind, reads slow down all day because each read has to check more files.

#### Architectural answer

**1. Root cause / core challenge**

A log-structured store (Cassandra-style) writes new data to small sorted files and merges them later. **Size-tiered compaction**, Cassandra's default, waits until several files of similar size exist and then merges them into one bigger file. Small merges happen all day. But once a day's data builds up, the store merges a few **very large** files, which reads and rewrites hundreds of gigabytes. That lines up with the evening.

Chat history is almost perfect time-series data: written once, read mostly by recency, rarely updated. Cassandra's docs describe **TWCS** (time window) as built for mostly immutable time-series data, **LCS** (levelled) as read-optimised but a poor fit for immutable time-series, and **UCS** (unified, added in Cassandra 5.0) as recommended for new workloads.

**Worked example (illustrative disk and traffic figures):**

- A node's disk gives 250 MB/s. Evening live traffic needs 150 MB/s.
- Compaction runs at the default `nodetool setcompactionthroughput` limit of 64 MiB/s, about 67 MB/s read **plus** about 67 MB/s written: about 134 MB/s.
- 150 + 134 = 284 MB/s against 250 MB/s. Demand exceeds supply, so requests queue, and queueing grows sharply near saturation. That's the jump from 4 ms to 90 ms.

**How to prove which lever matters (A/B on real nodes, one evening each):**

1. Line up `nodetool compactionstats` (active and pending compactions), disk **Bandwidth Consumed Percentage** and client p99 per minute. If p99 spikes only when large compactions run and disk sits at 100%, contention is proven.
2. On a third of nodes, lower compaction throughput for one evening. If p99 recovers but pending compactions grow and read p99 rises the next day, the store has too little disk headroom overall, not just bad timing.
3. Count SSTables read per query (`nodetool tablehistograms`). High counts point at the strategy, not the disk.

**2. Production architectural fix**

1. **Tonight: throttle and reschedule.** Lower compaction throughput during the evening peak and raise it overnight from a scheduled job. This buys time; it doesn't remove work.
2. **Change the strategy to match the data.** For chat history, move to **TWCS** with a daily window (or UCS configured for time-series). Each day's messages compact among themselves, then the window is sealed and never merged again. No more giant cross-day merges. Switching strategy triggers a recompaction, so roll it one node or one table at a time, off-peak.
3. **Separate hot and cold.** Put the last 30 days (illustrative) in a "recent" table on fast disks with TWCS, and older history in an "archive" table on cheaper, larger disks with lower throughput. Most reads hit the recent table.
4. **Size disks for compaction headroom.** Plan disk throughput as live peak plus compaction rate plus 30% (illustrative). With Premium SSD v2 you can buy throughput without buying capacity. Keep free space for the largest compaction: size-tiered compaction can temporarily need as much free space as the files it merges.
5. **Consider local NVMe for the recent table.** With replication factor 3 across zones, a lost node is rebuilt from peers. Learn's local NVMe example shows very high IOPS on L-series sizes. Rebuild time is the price.
6. **Guardrail.** Alert on pending compactions and on disk throughput consumed above 80% for 10 minutes. Include compaction in the evening load test.

**3. Key trade-offs**

| Lever | Fixes | Cost |
|---|---|---|
| Throttle and reschedule | Evening spike | Compaction debt; reads slow if it falls behind |
| TWCS or UCS | Giant merges disappear | One-off recompaction; deletes and out-of-order writes break TWCS windows |
| Hot and cold tables | Small, fast hot set | Application routes by age; a migration job |
| More disk throughput | Headroom for both | Cost; doesn't fix a strategy mismatch |
| Local NVMe | Fastest I/O | Ephemeral; streaming rebuilds on node loss |

**Where this stops working:** TWCS assumes data arrives roughly in time order and is rarely changed. If users edit or delete old messages often, updates land in sealed windows and force the cross-window merges you tried to avoid; LCS or UCS then fits better.

**Edge cases and exceptions:**

- **Late or replayed writes.** A mobile client that syncs a week of offline messages writes into old time windows. Under TWCS those land in sealed windows and trigger rewrites. Stamp messages with server receive time for the clustering key, or route backfills to the archive table.
- **Tombstones from deletions.** "Delete for everyone" creates tombstones that must survive `gc_grace_seconds` before they're purged. A mass deletion (account erasure) can slow reads across many windows. Run such jobs off-peak and in rate-limited batches.
- **Repairs compete too.** Anti-entropy repair streams data and triggers more compaction. Don't schedule repair in the same evening window you just cleared.

#### Follow-up question and quick answer

> **Follow-up:** Why not just give the cluster 50% more nodes?
>
> **Quick answer:** More nodes spread the data, so each node compacts less, and it helps. But size-tiered compaction will still produce large merges as each node's data grows, and you've paid for 50% more compute to solve an I/O scheduling problem. Fix the strategy first, then size for the remainder.

> 🔗 **Go deeper:** [Q42. Moving 1,400 Cassandra nodes to Azure](#perf-m01/h-q42-moving-1-400-cassandra-nodes-to-azure) · [8. LSM-trees: the notebook and the filing cabinet](#sd-storage-engines/h-8-lsm-trees-the-notebook-and-the-filing-cabinet)

### Q241. Disks sized by capacity to buy IOPS

> **Scenario.** A retail group runs 3,000 managed disks, most provisioned at 1 TiB or larger only to get enough IOPS, while 70% of that capacity is unused. Storage now accounts for 22% of its infrastructure bill. Premium SSD v2 would let teams set capacity, IOPS and throughput separately, but migration means snapshots, downtime windows and new monitoring. How do you build the business case, choose which workloads move first, and stop teams overprovisioning again?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** to get faster disks, teams have been buying bigger ones, because on the older disk type speed comes with size. Most of that space sits empty, and storage has grown to a fifth of the cloud bill. A newer disk type sells speed and space separately, but moving to it takes effort.

**The everyday analogy:** a family wants two parking spaces, and in their building only the four-bedroom flats come with two. So they rent four bedrooms and use one. A newer building rents parking separately from rooms. Where the analogy breaks: moving disks is less painful than moving house; Azure can now convert many disks in place with one restart.

#### Architectural answer

**1. Root cause / core challenge**

On Premium SSD, IOPS and throughput are tied to the size tier: a P30 (1 TiB) gets 5,000 IOPS and 200 MB/s, and a P40 (2 TiB) 7,500 IOPS. Teams that need 5,000 IOPS for 300 GiB of data buy 1 TiB. Premium SSD v2 separates the three: every disk gets **3,000 IOPS and 125 MB/s free**, IOPS can rise by 500 per GiB up to 80,000, and you pay for capacity, extra IOPS and extra throughput separately.

**A correction to the scenario's premise.** Migration no longer requires snapshots. Learn now supports **converting existing data disks to Premium SSD v2 in place**, the same way as other type changes: deallocate the VM, change the SKU, restart. The conversion copies in the background, and performance is degraded until `completionPercent` reaches 100. Snapshots remain the route only for some cases, such as moving from Ultra Disk. There are real limits, listed below, but the downtime is one restart per VM, not a migration project per disk.

**Worked example (one typical disk; use the pricing calculator for money):**

| | Premium SSD P30 | Premium SSD v2 |
|---|---|---|
| Capacity billed | 1,024 GiB | 310 GiB (300 used plus headroom) |
| IOPS | 5,000 (bundled) | 3,000 free plus 2,000 bought |
| Throughput | 200 MB/s (bundled) | 125 MB/s free plus 75 bought |

Across 3,000 disks with 70% of capacity unused, the saving is mostly the **714 GiB of empty capacity per disk** in this example. Price each disk class in the calculator; don't promise a percentage until the inventory is priced.

**2. Production architectural fix**

**The business case (owned by the FinOps lead and the platform architect, approved by the cloud steering committee):**

1. **Inventory from facts, not surveys.** For every disk, pull 30 days of **Data Disk IOPS Consumed Percentage**, **Data Disk Bandwidth Consumed Percentage** and used capacity. The "right-sized" v2 disk is used capacity plus 20% (illustrative), IOPS at p99 plus 30%, throughput likewise.
2. **Model three numbers per disk:** today's cost, the v2 cost from the calculator, and one-off migration effort (a restart and checks). Roll up by team so each sees its own saving.
3. **Add the benefit nobody counts:** v2 lets teams raise IOPS for a peak and lower it after, up to four changes a day, instead of buying the peak all year.

**Which workloads move first (wave order):**

1. **Wave 1: biggest gap, least risk.** Data disks on zonal VMs, above 1 TiB, under 30% used, no host caching, no Azure Site Recovery. Learn lists the blockers: no OS disks, conversion only to 512-byte sector v2 disks, host caching and bursting must be off, double encryption must be changed, Site Recovery must be disabled, and Azure Backup must use the Enhanced policy. Learn suggests batches of 50 to 100 disks per subscription per region.
2. **Wave 2: databases that rely on read-only host cache.** Premium SSD v2 doesn't support host caching. Test each: v2's lower latency often replaces the cache, but prove it under load.
3. **Defer:** disks protected by Site Recovery until DR is redesigned, non-zonal VMs in regions that require zonal v2 disks, and shared disks.

**Stop it recurring:**

- **IaC modules** default data disks to Premium SSD v2 with explicit IOPS and throughput parameters.
- **Azure Policy** audits new Premium SSD data disks at 1 TiB and above unless tagged with a reason. Audit first for one quarter, then deny.
- **Showback:** each team sees "provisioned but unused" capacity and IOPS in its monthly report.
- **Measure success:** storage share of the bill (22% today, target set by the committee), the fleet-wide ratio of provisioned to used capacity, and p95 IOPS consumed percentage per disk class.

**3. Key trade-offs**

| Gain | Cost or risk |
|---|---|
| Pay only for capacity used | A restart per VM; degraded I/O during background copy |
| Peak IOPS bought only at peak | Four performance changes a day; changes need automation |
| Sub-millisecond design latency | No host caching; zonal VM in most regions |
| One disk instead of a stripe | Can't convert back directly; reverse needs snapshots |

**Where this stops working:** for disks that genuinely use their capacity (backups, data lakes on disks), v2 saves little. And for workloads that lean on host caching for reads, losing the cache can cost more in IOPS than it saves in capacity.

**Edge cases and exceptions:**

- **Disaster recovery gaps.** Disabling Site Recovery to convert leaves the VM unprotected until DR is re-established on the new disk. Never convert a DR-protected tier-one system without an alternative recovery plan in place.
- **Backup cost bump.** Learn notes Azure Backup takes a full, billable snapshot of a disk newly converted to v2. Budget for one full snapshot per disk in the wave's month.
- **Bursting cool-down.** If on-demand bursting was enabled in the last 12 hours, it can't be disabled until the 13th hour, so the conversion waits. Check burst settings a day before each wave.

#### Follow-up question and quick answer

> **Follow-up:** A team says their 2 TiB disk only uses 400 GiB but they need 7,500 IOPS. Does v2 still save money?
>
> **Quick answer:** Very likely: 7,500 IOPS is reachable from 15 GiB upward on v2, so they'd pay for about 480 GiB plus 4,500 extra IOPS instead of 2 TiB. Price both in the calculator with their real throughput need before committing.

> 🔗 **Go deeper:** [Q236. Disk burst credits run out mid-sale](#perf-m05/h-q236-disk-burst-credits-run-out-mid-sale) · [Q243. Storage classes standard for sixty product teams](#perf-m05/h-q243-storage-classes-standard-for-sixty-product-teams)

### Q242. Per-transaction fsync caps the payment journal

> **Scenario.** A payments switch writes every transaction to an append-only journal and waits for an fsync before acknowledging it. With about 0.3 ms per flush on its disks, throughput caps at about 3,000 transactions a second on one writer, while the peak forecast is 9,000. Do you batch commits by group, shard the journal, change the storage or acknowledge before flushing, and how does each choice move latency, durability and recovery?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** before the switch tells a bank "payment accepted", it writes the payment to disk and waits for the disk to confirm it's safe. One confirmation takes a third of a millisecond, and it does them one at a time, so it tops out at about 3,000 payments a second. The forecast peak is three times that.

**The everyday analogy:** a river ferry that crosses with one passenger each trip can move only as many people as it makes trips. If the ferry instead leaves whenever it has passengers waiting, taking everyone on the jetty, the crossing time stays the same and the throughput multiplies. Where the analogy breaks: a ferry passenger can see the boat filling up; a payment caller only sees a slightly longer wait, and must never be told "crossed" before the boat lands.

#### Architectural answer

**1. Root cause / core challenge**

One writer doing **one fsync per transaction** is a serial loop: throughput = 1 ÷ flush time = 1 ÷ 0.3 ms ≈ **3,333 a second**. The disk isn't busy; it's waiting for one tiny write at a time. The cap comes from the protocol, not from storage bandwidth.

**The arithmetic of the fix:** at 9,000 arrivals a second, about 9,000 × 0.3 ms = **2.7 transactions arrive during each flush**. So if every flush carries whatever arrived during the previous one, a batch of about three is enough. Average latency becomes roughly half a flush of waiting plus one flush, about 0.45 ms, instead of 0.3 ms. That's 0.15 ms more latency for three times the throughput.

**How to prove it:** measure flush count per second against transactions per second. If they're equal and flush latency is flat at 0.3 ms while throughput is capped, you're protocol-bound. A synthetic test that batches 10 writes per fsync on the same disk shows the ceiling move.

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

1. **Group commit (do this first).** The writer appends every queued transaction, issues one fsync, then acknowledges all of them. No timer is needed: the batch is "whatever arrived during the last flush", so latency stays near one flush at low load and batching grows only with load. Durability is unchanged: nothing is acknowledged before it is on disk.
2. **Shard the journal when one writer's ceiling is near.** Partition by account or merchant hash across three writers, each with its own journal file and disk. Throughput scales with writers. The costs: ordering is guaranteed only within a shard, and any cross-shard operation (a transfer between two shards) needs a coordinating record.
3. **Change the storage only with evidence.** Lower flush latency raises the ceiling linearly. Premium SSD v2 and Ultra Disk are designed for sub-millisecond latency. Local NVMe is faster still but **ephemeral** on Azure VMs: Learn says data is lost if the VM is deallocated. It's only acceptable if durability comes from replication, below.
4. **Never acknowledge before durability; move durability instead.** "Ack before flush" loses acknowledged payments on a crash, which is unacceptable for a switch. The safe variant is to replicate each batch to two other nodes in different zones and acknowledge when a **quorum holds it**, flushing asynchronously. Durability then depends on zones not failing together, which is a decision for the risk owner, not the engineer.
5. **Guardrail.** Alert on transactions per flush falling to 1 at peak (batching broken) and on flush p99.

**Recovery effects:**

- **Group commit:** recovery is unchanged; replay the journal to the last complete batch. A torn final batch was never acknowledged, so callers retry with idempotency keys.
- **Sharding:** recovery runs in parallel per shard, which is faster, but cross-shard transactions need their coordinating records to be reconciled.
- **Quorum replication:** recovery rebuilds a node from peers, and you need a rule for which copy wins after a split.

**3. Key trade-offs**

| Option | Throughput | Latency | Durability and recovery |
|---|---|---|---|
| Group commit | About 3x or more on one writer | Plus about half a flush | Unchanged |
| Shard journal | Scales with writers | Unchanged | Per-shard order only; parallel recovery |
| Faster storage | Linear in flush time | Lower | Unchanged on managed disks; ephemeral on local NVMe |
| Ack before flush | Highest | Lowest | Loses acknowledged payments on crash: reject |
| Quorum in memory | High | Network round trip | Depends on zones failing independently |

**Where this stops working:** group commit hides flush latency only while the disk's bandwidth isn't the limit. At large batch sizes, the bytes per flush matter, and then sharding across disks is the next step.

**Edge cases and exceptions:**

- **fsync that lies.** A disk or controller cache that acknowledges before data is stable breaks every option above. On Azure, keep host caching **None** on the journal disk, as Learn advises for database logs.
- **One slow flush stalls a whole batch.** A 20 ms flush hiccup delays every transaction in that batch and the next. Track flush p99.9, not just mean.
- **Idempotency under retries.** After a crash, a caller that never got an ack retries, and the original may already be in the journal. The switch must de-duplicate by transaction ID on replay.

#### Follow-up question and quick answer

> **Follow-up:** The scheme rules say an authorisation response must leave within 2 ms. Does group commit put that at risk?
>
> **Quick answer:** No: it adds about half a flush, roughly 0.15 ms, at peak. The risk is flush p99.9 on the disk, which group commit doesn't change; measure that, and put the journal on storage with a sub-millisecond design target.

> 🔗 **Go deeper:** [Q238. Zone-redundant commit standard across tier-one ledgers](#perf-m05/h-q238-zone-redundant-commit-standard-across-tier-one-ledgers) · [6. Under the hood: the write-ahead log](#sd-storage-engines/h-6-under-the-hood-the-write-ahead-log)

### Q243. Storage classes standard for sixty product teams

> **Scenario.** A platform group supports 60 product teams across banking, retail and media lines of business. A review of 140 storage-related performance incidents finds that 70% traced back to VM-level caps, exhausted burst credits or disks sized for capacity rather than throughput. Teams choose disks from a catalogue of more than 30 options. How would you define a small set of storage classes with latency and throughput guarantees, map workloads onto them, and measure whether the standard reduces incidents?

**Level:** Enterprise Architect · **Domain:** Cross-industry

**In plain English:** sixty teams each pick their own disks from a menu of thirty-plus options, and most get it wrong in the same three ways. That caused about a hundred slowdowns. The platform team wants a short menu where each choice comes with a promise of speed.

**The everyday analogy:** an airline doesn't let each passenger design a seat. It sells economy, premium economy and business, each with a promised legroom and service, and it checks that the plane's aisle (the VM) can serve every row. Where the analogy breaks: a disk class only keeps its promise if the VM it's attached to can carry the traffic, so the class must come with a matching VM rule, not just a seat.

#### Architectural answer

**1. Root cause / core challenge**

70% of 140 is **98 incidents**, and all three causes are the same mistake: choosing storage by capacity and SKU name instead of by the I/O path.

- **VM-level caps:** Learn says uncached I/O passes disk limits and then the VM's uncached limit. Teams attach fast disks to VMs that can't carry them.
- **Burst credits:** credit-based bursting lasts up to 30 minutes and is best effort. Teams load-test for less than that.
- **Capacity-sized disks:** on Premium SSD, speed comes with size, so teams overbuy capacity or underbuy speed.

A catalogue of 30 options encodes none of this. A **class** does, because it bundles the disk, its settings and the VM rule.

**Worked example:** 98 incidents a year across 60 teams is 1.6 per team per year. If the standard cuts these causes by three quarters (target, illustrative), that's about 74 fewer incidents a year, which is what the standard's cost is measured against.

**2. Production architectural fix**

**Define five classes (owned by the platform architecture board).** Each has a promise, a default configuration and a VM rule.

| Class | Promise (design target) | Default build |
|---|---|---|
| `log-critical` | Sub-ms writes, sustained | Premium SSD v2 or Ultra Disk; caching None; Write Accelerator on M-series |
| `oltp` | Low single-digit ms, sustained IOPS set per workload | Premium SSD v2 with explicit IOPS and MB/s |
| `general` | Single-digit ms, no burst reliance | Premium SSD, tier set for steady load |
| `scratch-fast` | Very high IOPS, no durability | Local NVMe (ephemeral) |
| `bulk` | Throughput over latency | Standard SSD, not for production databases |

Promises use the vendor's design targets: Learn says Premium SSD v2 is designed for submillisecond latency and Premium SSD for single-digit milliseconds. **Every class carries a VM rule:** the sum of provisioned disk IOPS and throughput may not exceed the VM's uncached limit by more than 10% (illustrative). That rule alone addresses the first cause.

**Map workloads with four questions, not a catalogue:**

1. Is it a log or journal on the commit path? → `log-critical`.
2. Does it need sustained IOPS above the free 3,000 or peaks longer than 20 minutes? → `oltp`.
3. Can the data be rebuilt from elsewhere? → `scratch-fast` is allowed.
4. Otherwise → `general`.

**Make the classes the easy path:**

- **IaC modules and AKS StorageClasses** per class. On AKS, Premium SSD v2 is a StorageClass with `skuName: PremiumV2_LRS` plus `DiskIOPSReadWrite` and `DiskMBpsReadWrite`. Learn says later IOPS changes go through the CSI `VolumeAttributesClass` flow or `az disk update`, not node pool settings.
- **Azure Policy:** audit disks without a `storage-class` tag, then deny untagged disks after a quarter.
- **Alerts baked into the module:** VM and disk Consumed Percentage at 80%, burst credit use at 50%.
- **Exceptions** go through the architecture board with an expiry date.

**Measure whether it works (reported quarterly to the CTO's operations review):**

- Incidents per quarter caused by the three named causes, against the 98-a-year baseline.
- Share of disks tagged with a class (adoption).
- Share of class-tagged disks breaching their VM rule (compliance).
- Storage cost per provisioned IOPS by class, so the standard is also a FinOps lever.

**Phased rollout:** new workloads from month one; tier-one systems at their next change window; the long tail through the disk-conversion waves of the FinOps programme.

**3. Key trade-offs**

| Gain | Cost |
|---|---|
| Fewer, repeatable choices | Edge workloads fit badly; exceptions process needed |
| VM rule prevents the top cause | Some teams must move to larger VM sizes |
| Promises teams can design to | Platform team owns modules, policy and alerts for ever |
| Cost per IOPS visible | Showback can create friction with teams |

**Where this stops working:** when one team's needs (say 400,000 IOPS on one volume, or shared block storage across many VMs) fit no class, forcing a class causes the incident; that team needs an engineered exception such as Ultra Disk or Elastic SAN.

**Edge cases and exceptions:**

- **Region gaps.** Premium SSD v2 and Ultra Disk aren't in every region, and v2 needs zonal VMs in most zonal regions. Each class needs a documented fallback per region, or teams in those regions invent their own.
- **Kubernetes hides the VM rule.** A pod's PVC knows nothing about the node's uncached limit. Pin `oltp` and `log-critical` volumes to node pools whose VM size satisfies the rule, using node affinity in the class template.
- **Classes drift after day one.** IOPS raised for a sale and never lowered quietly breaks the cost model. Report provisioned against used IOPS per class every month.

#### Follow-up question and quick answer

> **Follow-up:** A media team says its rendering scratch space needs 500,000 IOPS and none of your classes reach that on a managed disk.
>
> **Quick answer:** That's what `scratch-fast` is for: local NVMe on storage-optimised sizes, striped automatically by Azure Container Storage. It's ephemeral, which suits rebuildable scratch. If they need it durable, it's an exception to the board, not a sixth class.

> 🔗 **Go deeper:** [Q235. Striped disks hit the VM uncached throughput cap](#perf-m05/h-q235-striped-disks-hit-the-vm-uncached-throughput-cap) · [Q198. Noisy neighbours on a shared platform](#perf-m04/h-q198-noisy-neighbours-on-a-shared-platform)

> **Mini-challenge:** *(Enterprise Architect)* A retail group's platform team proposes a "Fast" storage class for order databases: a P10 data disk (500 IOPS baseline, bursting to 3,500) on any VM size, or four striped P30s (5,000 IOPS each) for big teams. It was validated with 20-minute load tests. Black Friday's order peak runs four hours at 2,500 write IOPS per database. One big team's VM has an uncached limit of 12,800 IOPS (illustrative). What fails, and how should the class be defined?

<details><summary>Answer</summary>

**The P10 passes the test and fails the day.** Credit bursting lasts up to 30 minutes and is best effort, so a 20-minute test never empties the bucket. After about half an hour the disk falls to 500 IOPS against 2,500 demanded, and the queue grows by 2,000 I/Os every second for three and a half hours ([Q236](#perf-m05/h-q236-disk-burst-credits-run-out-mid-sale)).

**The stripe buys IOPS the VM can't carry.** 4 × 5,000 = 20,000 provisioned against a 12,800 uncached cap, so 7,200 IOPS (36%) can never be used ([Q235](#perf-m05/h-q235-striped-disks-hit-the-vm-uncached-throughput-cap)).

Define the class as disk plus VM rule plus test, not a SKU ([Q243](#perf-m05/h-q243-storage-classes-standard-for-sixty-product-teams)). Premium SSD v2 gives 3,000 IOPS with no credits, which covers 2,500 at baseline, with capacity sized to the data ([Q241](#perf-m05/h-q241-disks-sized-by-capacity-to-buy-iops)). The VM's uncached limit must cover the disks' total. Tests run for the full peak plus 30 minutes. Measure the class by incidents.

</details>

## Kubernetes and container platform performance (Q244–Q252)

### Q244. Exclusive cores for an FX pricing engine on AKS

> **Scenario.** A bank moved its FX pricing engine onto AKS, and p99.9 tick-to-quote latency rose from 180 µs on bare metal to 2 ms. Profiles show its threads migrating across cores and NUMA nodes and sharing cores with logging and mesh sidecars. Do you use Guaranteed QoS with whole CPUs and the kubelet's static CPU manager policy, dedicated node pools or leave Kubernetes for this workload, and what does each cost in density and operations?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the engine that turns market price ticks into quotes for clients used to answer in under a fifth of a millisecond. After moving onto the shared container platform, its slowest answers take two milliseconds. In FX, a slow quote is a stale quote: clients trade against it and the bank loses money on the gap.

**The everyday analogy:** a concert violinist used to practise in her own room. Now she shares a rehearsal hall where she's moved to a different chair every few minutes, sometimes to another wing of the building, and a drummer practises on the next stand. Her playing hasn't changed; the interruptions have. Where the analogy breaks: giving her a private room is easy in a building; in Kubernetes, the "room" also needs the right walls (NUMA alignment) and the corridor (network path) cleared, or she still waits.

#### Architectural answer

**1. Root cause / core challenge**

Three things add up at p99.9, and all three are platform defaults, not code changes:

1. **Thread migration.** Without a CPU manager policy, the kernel schedules the engine's threads on any core in the shared pool. A thread moved to another core loses its warm caches; one moved to another **NUMA node** reads memory remotely.
2. **Core sharing.** Logging and mesh sidecars run on the same cores. When they wake, the pricing thread waits for a time slice.
3. **CFS quota throttling.** If the pod has a CPU limit, the kernel enforces it per period. AKS's default `cpuCfsQuotaPeriod` is 100 ms; a container that spends its quota early waits for the period to end. One throttle event is far longer than a 180 µs budget.

There's a fourth cost hiding in "mesh sidecars": the tick and quote may now pass through a proxy, which adds a hop on the latency path itself.

**Worked example (illustrative tick rate):** at 50,000 ticks a second, p99.9 means 50 ticks a second are slower than 2 ms. It takes only a few scheduler events per second (a migration, a sidecar wake-up, a throttle) to produce that tail.

**How to prove it:** run `perf stat -e cpu-migrations,context-switches` against the engine for a minute; compare with bare metal. Check `container_cpu_cfs_throttled_periods_total` for the pod. Use `numastat` to see remote memory access. Then repeat on a pinned test pool and compare p99.9.

**2. Production architectural fix**

1. **Dedicated node pool, tainted for pricing only.** AKS custom node configuration applies per node pool at creation, so create a new pool with:

```json
{
  "cpuManagerPolicy": "static",
  "topologyManagerPolicy": "single-numa-node",
  "cpuCfsQuota": true
}
```

   Shape only - check the current docs. AKS supports `static` and `single-numa-node` as values. Changing a CPU manager policy on existing nodes needs a drain and a state-file reset, so new pools are cleaner.
2. **Guaranteed QoS with integer CPUs.** The static policy gives **exclusive** cores only to containers in Guaranteed pods with whole-number CPU requests. Set requests equal to limits, for example 8 CPUs for the engine. With `single-numa-node`, the topology manager places those CPUs and memory on one NUMA node or rejects the pod.
3. **Get the sidecars off the hot cores and path.** Sidecars with fractional CPU stay in the shared pool, which is what you want. Take the mesh proxy out of the tick and quote path: encrypt that hop with app-level TLS over long-lived connections. Make logging asynchronous through an in-memory ring buffer, flushed by a thread on a shared core.
4. **Mind hyperthreads.** Kubernetes has a `full-pcpus-only` static policy option to keep both hyperthreads of a core together, but AKS's custom node configuration list doesn't expose CPU manager policy options (check the current docs). Without it, a sibling hyperthread may serve another pod. Fill the pool with pricing pods only, so siblings belong to the same workload.
5. **Leave Kubernetes if the target is bare-metal parity.** If the business needs 180 µs at p99.9, use dedicated VMs (or dedicated hosts) where you control kernel tuning, interrupt affinity and isolated cores, and manage them with the same deployment pipeline.

**Cost in density and operations:**

- **Dedicated pool:** a pool sized for the engine's peak, idle the rest of the time. Reserved CPUs for the system and kubelet come out of each node too.
- **Static policy:** exclusive cores can't be shared even when idle, so node utilisation may sit around 40 to 50% (illustrative).
- **Operations:** a special pool with its own kubelet config, upgrade cadence and runbook. Node image upgrades reapply the custom configuration, which helps.

**3. Key trade-offs**

| Option | Likely p99.9 | Density and operations |
|---|---|---|
| Static CPU manager plus Guaranteed on a dedicated pool | Close to bare metal for compute; network hop remains | Low density; one special pool |
| Dedicated pool without pinning | Better, still migrates | Cheap; doesn't fix the tail |
| Dedicated VMs outside Kubernetes | Best control | Separate platform to patch and deploy |
| Shared pool with limits | Worst: throttling | Highest density |

**Where this stops working:** if the remaining gap comes from the network path (virtual NIC, overlay, load balancer) rather than CPU scheduling, pinning won't close it. That's when the engine moves to VMs with direct connections to the market data source.

**Edge cases and exceptions:**

- **One fractional container breaks Guaranteed.** Every container in the pod, including init containers and sidecars, must have equal requests and limits. One sidecar with only a request downgrades the pod to Burstable, and the engine silently loses its exclusive cores. Gate deployments on `kubectl get pod -o jsonpath` showing `qosClass: Guaranteed`.
- **Odd CPU counts and NUMA.** A request for 7 CPUs on a NUMA node with 6 free fails admission under `single-numa-node`. Size requests to fit the node's NUMA layout, and alert on `TopologyAffinityError` pod events.
- **GC is a scheduler too.** A .NET or JVM engine still pauses for garbage collection on its own cores. Pinning removes neighbours, not your own runtime's pauses; profile GC separately.

#### Follow-up question and quick answer

> **Follow-up:** The platform team says special node pools break their "one cluster shape" standard. How do you argue for it?
>
> **Quick answer:** Make the shape a standard too: a "latency-critical" pool class with fixed kubelet config, admission rules and a cost owner. One documented exception class is cheaper to run than a second platform, and it shows up in showback, so only workloads that need it pay for it.

> 🔗 **Go deeper:** [Q193. CPU limit throttling at 35 percent use](#perf-m04/h-q193-cpu-limit-throttling-at-35-percent-use) · [Q92. Nine sidecar hops eat half a payments budget](#perf-m02/h-q92-nine-sidecar-hops-eat-half-a-payments-budget)

### Q245. Ndots five multiplies checkout DNS lookups

> **Scenario.** A marketplace's checkout pods call six external and Azure PaaS hostnames per order. With Kubernetes' default `ndots:5`, each lookup of a name with fewer than five dots first tries the cluster search domains, so one order makes about 30 DNS queries. At 4,000 orders a second, CoreDNS pods saturate, and checkout p99 gains 40 ms with occasional 5-second stalls. How do you prove this, and which fixes do you choose, such as fully qualified names, lower `ndots`, client caching or a node-local cache?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** every time checkout needs to talk to a payment or stock service, it looks up the service's address. Because of a default setting, it first tries four wrong addresses before the right one. Multiplied by thousands of orders a second, the address book service is swamped, checkouts slow down, and some freeze for five seconds.

**The everyday analogy:** a receptionist asked to call "Patel Pharmacy" first checks the internal floor directory, then the building directory, then the campus directory, then the company directory, and only then the city phone book. Each check fails, and each takes a moment. Writing the full number on the request slip skips four searches. Where the analogy breaks: the receptionist would remember the answer for the next caller; many container images don't cache lookups at all.

#### Architectural answer

**1. Root cause / core challenge**

A pod's `resolv.conf` under `ClusterFirst` has search domains `<namespace>.svc.cluster.local`, `svc.cluster.local` and `cluster.local`, plus `options ndots:5`. On Azure the node usually adds a VNet suffix too (`internal.cloudapp.net`, or a placeholder when custom DNS is used). A name with fewer than five dots, such as `api.payments.example.com`, is tried with every suffix first.

**Worked example:**

- 4 suffixed attempts + 1 real one = 5 queries per name; 6 names = **30 queries per order**.
- 30 × 4,000 orders a second = **120,000 queries a second** to CoreDNS. Many resolvers send A and AAAA in parallel, which doubles it.
- The suffixed misses for the VNet suffix go upstream to Azure DNS, and Learn says Azure-provided DNS traffic is **throttled per VM**. CoreDNS pods run on a few nodes, so they hit that throttle.
- When a UDP query is dropped, Linux's default resolver waits **5 seconds** before retrying; Learn notes the default Linux setup retries after five seconds. That's the 5-second stall. A known kernel conntrack race on parallel A and AAAA UDP queries produces the same symptom.

```mermaid
flowchart LR
  P["Checkout pod"] --> A1["name plus namespace suffix<br/>NXDOMAIN"]
  P --> A2["name plus svc and cluster suffixes<br/>NXDOMAIN"]
  P --> A3["name plus VNet suffix<br/>sent upstream"]
  P --> A4["absolute name<br/>answer"]
  A3 --> UP["Azure DNS<br/>per-VM throttling"]
```

**How to prove it:**

1. Enable CoreDNS query logging for a minute (or LocalDNS `queryLogging: Log`) and count `NXDOMAIN` answers for names ending in the cluster suffixes. Expect four in five queries to be misses.
2. In a checkout pod, `strace -f -e trace=network` or a packet capture on port 53 shows five queries per hostname.
3. CoreDNS metrics: requests per second and `forward` latency rising with orders; CPU at its limit.
4. Correlate the 5-second stalls with dropped UDP packets on CoreDNS nodes.

**But first ask why there are lookups at all.** .NET's `SocketsHttpHandler` resolves DNS only when it opens a new connection. Thirty lookups per order means checkout opens new connections per order: a client created per call, or connections closed after each request. Fixing that cuts DNS and TLS handshakes at the same time.

**2. Production architectural fix**

1. **Reuse connections (largest win).** Use a shared `HttpClient` or `IHttpClientFactory` with `PooledConnectionLifetime` of a few minutes, so DNS changes are still picked up. Lookups fall from per order to per connection.
2. **Use fully qualified names with a trailing dot** for external and PaaS hosts, for example `myvault.vault.azure.net.` in configuration. The resolver then skips the search list. Check that each client library and TLS name check accept the trailing dot.
3. **Lower `ndots` for checkout pods** with `dnsConfig` (`ndots: "2"`). Cluster names like `stock.checkout` still resolve via search. Names like `api.payments.example.com` go straight out.
4. **Turn on LocalDNS.** AKS LocalDNS runs a DNS proxy on each node (answering on `169.254.10.10` and `169.254.10.11`) with caching and serve-stale. It's preconfigured on AKS Automatic; on AKS Standard, from Kubernetes 1.37.2, node pools without an explicit profile default to `Preferred` mode and enable it when compatibility checks pass. It needs 4 or more vCPUs per node, and enabling it reimages the pool. Don't run it alongside the upstream NodeLocal DNSCache.
5. **Retry faster.** Set resolver `options timeout:1 attempts:3` (illustrative) via `dnsConfig`, so a lost packet costs 1 second, not 5.
6. **Guardrail.** Alert on CoreDNS `NXDOMAIN` share and on DNS queries per checkout request from traces.

**3. Key trade-offs**

| Fix | Gain | Cost |
|---|---|---|
| Connection reuse | Removes most lookups and handshakes | Code change; must still honour DNS changes |
| Trailing-dot FQDNs | Zero search queries for those names | Config discipline; some libraries mishandle the dot |
| `ndots: 2` | Pod-wide cut | Short cluster names with more dots behave differently |
| LocalDNS | Node cache, serve-stale | Node reimage; TCP to custom DNS servers; network policy rules |
| Bigger CoreDNS | Quick | Treats the symptom; more pods to manage |

**Where this stops working:** if each order truly needs fresh resolution (per-tenant hostnames that change constantly), caching helps little; then route those calls through a gateway with a fixed address.

**Edge cases and exceptions:**

- **Cilium network policies block LocalDNS.** Learn says clusters with Cilium policies must explicitly allow egress to `169.254.10.0/24` on port 53, or every lookup fails after enablement. Ship the policy before the node pool change.
- **Custom DNS servers capping TCP.** LocalDNS forwards over long-lived TCP connections. Learn warns that a custom DNS server with a tight TCP connection limit can reject them and fail DNS cluster-wide. Raise or remove the cap first.
- **Private endpoint names.** Lowering `ndots` doesn't change which zone answers, but a trailing-dot FQDN typed with the wrong suffix (`blob.core.windows.net` instead of the privatelink CNAME path) still resolves publicly. Keep using the public name and let the private zone answer.

#### Follow-up question and quick answer

> **Follow-up:** After you lower `ndots`, a team's call to `orders.billing.svc` breaks. Why?
>
> **Quick answer:** It has two dots, so with `ndots: 2` the resolver tries it as an absolute name first, gets `NXDOMAIN`, then walks the search list. It may still work but slower; if their resolver stops after the first answer, it fails. Use the full `orders.billing.svc.cluster.local.` for cross-namespace calls.

> 🔗 **Go deeper:** [Q81. DNS stalls from conntrack races and ndots](#sa-m02/h-q81-dns-stalls-from-conntrack-races-and-ndots) · [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns)

### Q246. Conntrack table fills on WebSocket gateway nodes

> **Scenario.** A live-streaming app packs 30 WebSocket gateway pods onto each large AKS node, together holding about 1.5 million connections. During a premiere, new connections fail intermittently and the kernel logs dropped packets because the connection-tracking table is full, while CPU and memory look healthy. Do you raise kernel limits, spread gateways across smaller nodes, bypass connection tracking with an eBPF data plane or change load balancing, and how does each change density and blast radius?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** each server holds one and a half million viewers' open connections. The operating system keeps a fixed-size list of every connection it's routing, and during the premiere that list filled up. New viewers were turned away even though the server had plenty of power left.

**The everyday analogy:** a stadium cloakroom has 1,000 numbered tokens. When the 1,001st fan arrives with a coat, there's no token, so the coat is refused, even though the attendants are idle and the racks have room. Where the analogy breaks: tokens for fans who have already left aren't returned immediately; the kernel holds closed connections' entries for a timeout, so the "full" count includes ghosts.

#### Architectural answer

**1. Root cause / core challenge**

Linux connection tracking (`nf_conntrack`) records every flow that goes through NAT or stateful filtering. With kube-proxy, traffic to a Service is DNAT'd, so every WebSocket from the load balancer to a pod has an entry. The table has a **fixed maximum**. When it's full, the kernel drops new connections' packets and logs that the table is full. CPU and memory stay calm because the limit is a count, not a resource.

**Worked example:**

- 30 pods × 50,000 connections = **1.5 million** tracked flows per node, before health probes, upstream connections and entries still timing out.
- Learn's AKS reference says the default `nf_conntrack_max` is derived from memory and is typically four times `nf_conntrack_buckets`, whose default is capped at 262,144. That's about **1.05 million**, below 1.5 million.
- AKS lets you raise `nf_conntrack_max` to at most **2,097,152**. That's only 40% above today's load, and a premiere reconnect storm can add a wave of new entries while old ones are still timing out.

**How to prove it:** on a node, compare `/proc/sys/net/netfilter/nf_conntrack_count` with `nf_conntrack_max`; `dmesg` shows "nf_conntrack: table full, dropping packet". Node exporter's `node_nf_conntrack_entries` over `node_nf_conntrack_entries_limit` gives the trend per node.

**2. Production architectural fix**

1. **Immediate: raise the limit on a new node pool.** AKS custom node configuration sets `netNetfilterNfConntrackMax` (131,072 to 2,097,152) and buckets (65,536 to 524,288) per pool. Shape only - check the current docs for the JSON names. This buys headroom, not a cure.
2. **Spread gateways across smaller nodes.** Cap each node at, say, 500,000 connections (illustrative) with topology spread constraints and fewer gateway pods per node. Each node's table stays under a third of the default. The bigger win is **blast radius**: a node failure drops 500,000 viewers instead of 1.5 million, so the reconnect storm is a third the size.
3. **Change load balancing to cut tracked hops.** Set `externalTrafficPolicy: Local` so the Azure Load Balancer sends traffic only to nodes running a gateway pod. That avoids a second node hop and SNAT, and preserves client IPs. Pair it with even pod spread, because traffic per node now follows pod count.
4. **eBPF data plane: moves the limit, doesn't remove it.** Learn says AKS clusters with the Cilium data plane **don't use kube-proxy**; service translation runs in eBPF with Cilium's own connection-tracking maps, sized from node memory. Learn also says only label exclusion can be changed in the managed Cilium ConfigMap, so you can't tune those map sizes or enable Cilium's "no conntrack iptables rules" option yourself (check the current docs). Adopt it for its other benefits, and measure its map pressure under a premiere-scale test before counting on it.
5. **Shape the reconnect storm.** Clients reconnect with jittered backoff, and gateways send a "reconnect in N seconds" message before planned drains.
6. **Guardrail.** Alert at 70% of conntrack limit per node. Autoscale gateways on connections per pod, not CPU.

**3. Key trade-offs**

| Option | Density | Blast radius | Catch |
|---|---|---|---|
| Raise kernel limit | Keeps 1.5M per node | Unchanged: 1.5M per node loss | Ceiling of about 2.1M; more kernel memory |
| Smaller nodes | Lower per node, more nodes | Smaller per failure | More nodes to run and upgrade |
| `externalTrafficPolicy: Local` | Same | Same | Uneven load if pods are uneven |
| Cilium data plane | Same or better | Same | Different table, limits not tunable on managed AKS |

**Where this stops working:** if one node must hold more than about 2 million connections, no kernel setting on AKS reaches it; the architecture has to cap connections per node and scale out.

**Edge cases and exceptions:**

- **Long-idle WebSockets and timeouts.** The kernel's established-TCP conntrack timeout is long (days by default), so idle viewers keep entries. But an Azure Load Balancer idle timeout shorter than your ping interval resets connections and floods the table with reconnects. Send WebSocket pings more often than the LB idle timeout.
- **Node upgrades are planned premieres.** A node image upgrade drains a node and forces 1.5 million reconnects onto the others, whose tables may already be near full. Raise surge capacity and drain one node at a time during low traffic.
- **The UDP DNS side effect.** A full conntrack table also drops DNS packets from pods on that node, so unrelated services stall for 5 seconds. Watch DNS errors on gateway nodes as an early warning.

#### Follow-up question and quick answer

> **Follow-up:** Why not just pick the largest VM size and raise the limit to the maximum?
>
> **Quick answer:** Because the maximum is about 2.1 million, and a premiere's reconnect wave can briefly double entries. And one huge node is one huge failure: losing it reconnects 1.5 million viewers at once. Smaller nodes trade some density for a survivable failure.

> 🔗 **Go deeper:** [Q81. DNS stalls from conntrack races and ndots](#sa-m02/h-q81-dns-stalls-from-conntrack-races-and-ndots) · [Q176. Losing one zone overloads the other two](#perf-m04/h-q176-losing-one-zone-overloads-the-other-two)

### Q247. Burstable fraud pods evicted at payday peak

> **Scenario.** A bank's shared clusters run 600 workloads, most as Burstable pods whose memory requests sit well below real use. On payday, node memory pressure evicted fraud-scoring pods mid-peak, and card authorisations fell back to static rules for 12 minutes. Making every critical workload Guaranteed would need about 35% more nodes. How do you set a QoS and priority policy by workload class, decide which services justify the cost, and enforce it across teams?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** many apps on the bank's shared servers reserve less memory than they actually use. On payday the servers ran short and threw out some apps to recover, including the fraud checker. For 12 minutes card payments were approved by simple fixed rules instead, which is exactly when fraudsters like to strike.

**The everyday analogy:** an airline overbooks a flight. When seats run short, it doesn't bump passengers at random: it first bumps those sitting in seats they didn't pay for, then by status. The fraud team had booked economy and was sitting in business. Where the analogy breaks: on a plane you can see who's in which seat; in Kubernetes the "booking" is the memory request, and many teams don't know theirs is wrong.

#### Architectural answer

**1. Root cause / core challenge**

QoS class wasn't what evicted the fraud pods. The Kubernetes docs say the kubelet **doesn't use QoS class** to rank pods under node-pressure eviction. It ranks by:

1. whether the pod's usage **exceeds its requests**;
2. then **Pod Priority**;
3. then usage relative to requests.

Pods whose usage is below their requests, Burstable or Guaranteed, are evicted last. The fraud pods' requests sat well below real use, so at payday they were in the **first** group, ranked mainly by priority among other over-users. Their own under-requests made them targets.

The pressure itself is the same mistake fleet-wide: if 600 workloads request less than they use, the scheduler packs nodes on fiction, and the first real peak exposes it.

**Worked example (why the 35% figure is the wrong comparison, illustrative):**

- Guaranteed sets requests **and limits** to peak for every critical pod, and charges that peak to the node even when idle: 35% more nodes.
- Right-sizing **requests** to real p99 use for critical pods, with limits above, may need only the gap between today's requests and real use. If critical pods are 25% of memory and under-request by 40%, that's 0.25 × 0.4 = **10% more capacity**, not 35%.

```mermaid
flowchart TB
  NP["Node memory pressure"] --> Q1{"Usage above request?"}
  Q1 -->|"Yes"| G1["Evicted first<br/>by priority, then overage"]
  Q1 -->|"No"| G2["Evicted last<br/>by priority"]
```

**2. Production architectural fix**

**Three workload classes (set by the platform architecture board, signed off by the operational risk owner):**

| Class | Examples | Requests | Priority | QoS |
|---|---|---|---|---|
| `critical-path` | Fraud scoring, authorisation | At real p99 use plus margin | Highest app `PriorityClass` | Guaranteed where latency needs exclusive memory; otherwise Burstable with accurate requests |
| `business` | Statements, notifications | At p95 use | Medium | Burstable |
| `batch` | Reports, model training | Low | Lowest | Burstable or BestEffort |

1. **Fix requests first, for the critical class.** Use VPA in recommendation mode, or 30 days of container memory metrics, to set requests at real p99. Their usage then sits below requests, moving them to the "evicted last" group without paying for Guaranteed everywhere.
2. **Add `PriorityClass` per class.** Priority decides order within each eviction group and lets the scheduler pre-empt batch pods to place fraud pods.
3. **Use Guaranteed selectively.** Reserve it for pods that also need the Guaranteed `oom_score_adj` of -997 (killed last by the kernel OOM killer) or exclusive CPUs. That's a short list, not all critical workloads.
4. **Plan payday as an event.** Pre-scale the fraud deployment and node pool the evening before, and move batch to a separate pool.
5. **Enforce across teams.**
   - Azure Policy for AKS (Gatekeeper) requires memory requests on every pod and limits which namespaces may use the top `PriorityClass`.
   - `ResourceQuota` with a priority-class scope caps how much critical capacity each team can claim, so "critical" doesn't become everyone's default.
   - Showback charges teams for requested memory, which rewards accurate requests.

**Who decides which services justify the cost:** the risk owner ranks services by business impact of a 10-minute outage. Here, 12 minutes of static-rule authorisations has a measurable fraud-loss cost. A service joins `critical-path` only if that cost exceeds its extra capacity cost.

**Measure success:** evictions of `critical-path` pods (target zero), minutes of fraud fallback per quarter, and the fleet ratio of memory requested to memory used (target near 1).

**3. Key trade-offs**

| Option | Protects fraud scoring | Cost |
|---|---|---|
| Accurate requests plus priority | Yes, evicted last | Modest capacity; needs request discipline |
| Guaranteed for all critical | Yes, plus OOM protection | About 35% more nodes |
| Dedicated node pool for fraud | Yes, isolation | Idle headroom; a pool to run |
| Priority only, requests unchanged | Partly: still in the first group | Cheap; leaves the root cause |

**Where this stops working:** if the node runs out of memory faster than the kubelet can evict (a sudden spike), the kernel OOM killer acts first, and it scores by usage and `oom_score_adj`, not priority. Then only Guaranteed status or isolation protects the pod.

**Edge cases and exceptions:**

- **System daemons can still force evictions.** The docs say if system daemons exceed their reservation and only well-behaved pods remain, the kubelet must evict one, lowest priority first. AKS Node Hardening (preview) adjusts reservations and adds soft eviction thresholds; test it on a non-critical pool first.
- **Changing eviction thresholds resets the rest.** Kubernetes warns that setting any eviction parameter makes the others zero unless defaults are merged. On AKS, use the supported Node Hardening settings rather than raw kubelet flags.
- **Priority abuse.** If every team marks itself critical, priority means nothing. The scoped quota on the top class is what keeps it scarce.

#### Follow-up question and quick answer

> **Follow-up:** A team argues their recommendations service should be `critical-path` because it drives revenue. How do you decide?
>
> **Quick answer:** Ask what happens in a 12-minute outage. If recommendations degrade to a static list with little revenue loss, it's `business` class with accurate requests. Fraud scoring is different: its fallback lets fraud through, which is a direct loss and a regulatory issue.

> 🔗 **Go deeper:** [Q144. Teams over-request CPU to protect p99](#perf-m03/h-q144-teams-over-request-cpu-to-protect-p99) · [Q114. Fraud model load outruns the lunchtime burst](#perf-m03/h-q114-fraud-model-load-outruns-the-lunchtime-burst) · [Q198. Noisy neighbours on a shared platform](#perf-m04/h-q198-noisy-neighbours-on-a-shared-platform)

### Q248. Start-time standard for 400 retail container images

> **Scenario.** A retail group's 400 container images range from 120 MB to 3.5 GB, and median pod start time on a new node is 95 seconds, mostly image pull and extraction. Autoscaling plans for peak events assume 30 seconds. Teams pick their own base images and bake test tools and models into production images. What platform standard would you set for image size, base images, registry placement, pre-pulling and start-time SLOs, and how do you measure compliance across teams?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** when the shops get busy, the platform adds machines and starts more copies of each service. Each copy must first download and unpack its software, and some packages are huge, so a new copy takes over a minute and a half to start instead of the half-minute the peak plans assume. During a sale, that gap is lost orders.

**The everyday analogy:** a touring theatre company loads its whole warehouse onto the lorry for every venue, including rehearsal costumes and last season's set. The curtain can't go up until everything is unloaded, so a 30-minute get-in becomes 95. Where the analogy breaks: a node that already holds a layer never fetches it again, so a shared base image is scenery already sitting in the venue.

#### Architectural answer

**1. Root cause / core challenge**

The peak plan has a 65-second hole in it. Start time on a cold node is roughly node join + image download + decompress and extract + container start + app warm-up, and for big images the middle two dominate. Both grow with bytes, and nobody owns the total: 400 images, no size budget, no shared base.

Extraction is often the slower half, because it writes the uncompressed layers to the node's disk. Learn's default managed OS disk for a node with 1 to 7 vCPUs is a P10 with 100 MB/s provisioned throughput; AKS uses an ephemeral OS disk only where the VM size supports one.

**Worked example (illustrative network rate and 2x unpack ratio):**

| Image | Compressed | Download at 200 MB/s | Unpacked | Write at 100 MB/s |
|---|---|---|---|---|
| Small API | 120 MB | under 1 s | 240 MB | about 2.4 s |
| Model-bundled | 3.5 GB | about 18 s | 7 GB | about 70 s |

The heavy image spends about 88 s before the app starts, which matches the 95 s median. If traffic climbs 2% a minute during a drop (illustrative), every pod that arrives 65 s late means about 2.2% more capacity you must pre-provision.

**How to prove it:** chart pull time per image from kubelet `Pulled` events, whose message includes the duration, and `PodScheduled` to `Ready` on fresh nodes only. Rank by image size.

**2. Production architectural fix**

The platform team owns the standard; the architecture board approves it.

1. **Start-time SLO by tier.** Tier 1 services that autoscale on the sale path: scheduled to Ready on a cold node, p90 at most 30 s. Tier 2: 60 s. Peak plans use the *measured* p90, never the target.
2. **Image size budgets.** Tier 1 at most 300 MB compressed, Tier 2 at most 800 MB (illustrative; set them from your data). Larger needs a time-limited waiver.
3. **Approved base images,** patched weekly. For .NET, chiseled images such as `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled` (distroless, non-root, no shell), plus matching Java and Node bases.
4. **No test tools or models in production images.** Multi-stage builds drop SDKs and test runners; models move to Blob Storage behind a node cache, or ship as a separate versioned artifact.
5. **Registry placement.** Premium Azure Container Registry, geo-replicated to every cluster region, behind a Private Endpoint. Pilot **Artifact Streaming** for heavy images, so AKS pulls only the layers needed to start. Learn's limits: Premium ACR, Linux node pools, pulls **by tag only**, no `imagePullSecrets`.
6. **Pre-pull and headroom.** Ephemeral OS disks on new pools, a pre-pull DaemonSet for Tier 1 images on sale pools, and NAP or overprovisioning headroom sized from measured start time.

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

A monthly team scorecard shows image size against budget, cold-start p90 against SLO, and open waivers. CI warns for a quarter, then blocks. An Azure Policy for Kubernetes limits pulls to approved registries (check the built-in definition).

**Rollout.** Quarter 1: measure and publish the league table. Quarter 2: fix the Tier 1 images on the sale path. Quarter 3: CI gates for every new image. Success is the share of Tier 1 services meeting 30 s p90, and the headroom the CFO can release.

**3. Key trade-offs**

- **Budgets cost build effort,** and the platform must fund and patch the base catalogue.
- **Moving models to Blob moves bytes; it doesn't remove them.** The same SLO must cover the load path.
- **Artifact Streaming** makes first reads lazy, so a cold code path can stall after Ready.
- **Pre-pulling** spends disk and bandwidth on nodes that may never run the service.

**Where this stops working:** once images are small, node provisioning itself dominates, because a new VM takes tens of seconds to join. Then only pre-provisioned headroom or warm standby nodes meet 30 s, and the lever becomes funding headroom, not shrinking images.

**Edge cases and exceptions:**

- **Digest pinning silently disables streaming.** If policy requires pulls by digest, Artifact Streaming falls back to a normal pull. Measure pull time after enabling it; don't trust the flag.
- **Image garbage collection undoes pre-pulling.** Past the kubelet's image GC threshold, cached images are deleted and the next scale-out is cold. Size disks for the pre-pull set and alert on image GC.
- **Rebuilt bases share nothing.** Rebuilding the base on every commit changes the layer digest. Pin bases to the catalogue's monthly release, never `latest`.

#### Follow-up question and quick answer

> **Follow-up:** A data science team says its 3.5 GB image must include the model, because loading from Blob at start is slower. Do you grant a waiver?
>
> **Quick answer:** Only with evidence and a time limit. Measure both paths on a cold node. If Blob really is slower, ship the model as a separate versioned artifact pre-pulled to that pool, so it lands once per node, not once per pod.

> 🔗 **Go deeper:** [Q115. Slow node start-up meets a flash-sale drop](#perf-m03/h-q115-slow-node-start-up-meets-a-flash-sale-drop) · [The 1.2 GB image](#k8s-containers/h-week-1-monday-09-30-the-1-2-gb-image) · [Overprovisioning: keeping staff in the back room](#k8s-autoscaling/h-overprovisioning-keeping-staff-in-the-back-room)

### Q249. Fresh ranking pods take full traffic cold

> **Scenario.** A social network's feed-ranking service loads 9 GB of features and model weights into memory after start-up, but its readiness probe only checks the HTTP port. On every rollout, new pods get a full share of traffic within seconds, serve p99 of 3 s for two minutes while caches fill, and the ranking-timeout fallback shows unranked feeds to 8% of users. How do you design start-up probes, warm-up, traffic ramping and rollout pacing so a deployment never shows in p99?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every time the team ships a new version of the feed-ranking service, the new copies start taking their full share of users before they have finished loading what they need. For two minutes, one user in twelve gets a feed in plain date order instead of one picked for them, and that costs engagement on every deploy.

**The everyday analogy:** a restaurant puts a new chef on the line at Friday rush the moment their apron is tied, and the pass sends them a fair share of tickets. Their station isn't prepped, so every dish waits while they chop onions. Where the analogy breaks: a pod can rehearse. You can feed it replayed orders before the doors open, which no kitchen can do with a real chef.

#### Architectural answer

**1. Root cause / core challenge**

Readiness here answers "is the port open?", not "can I meet the latency budget?". The pod opens its port in seconds, Kubernetes adds it to the Service's EndpointSlices, and the load balancer sends it an equal share. But four things are still cold: the 9 GB of weights and features (pages faulted in on first touch), the in-process feature cache, JIT-compiled hot paths, and connection pools to the feature store.

**The arithmetic.** Take 40 pods and the Deployment default `maxSurge` of 25% (illustrative fleet size). Ten new pods join 40 old ones, so they take 10 / 50 = 20% of requests. For 8% of users to see the fallback, 0.08 / 0.20 = **40% of requests on cold pods** must breach the ranking timeout, which fits a per-pod p99 of 3 s. A four-batch rollout repeats this four times: about eight minutes of degraded feeds per deploy.

**How to prove it:** split p99 and the fallback rate by pod age (0 to 30 s, 30 to 120 s, over 120 s) using the pod start time as a span attribute. Add per-pod feature-cache hit ratio. If the over-120-s bucket is clean, the cause is warm-up, not the release.

**2. Production architectural fix**

1. **Give each probe one job.**
   - **Startup probe** on `/startup`: returns 200 only when weights and the feature snapshot are loaded and checksummed. Kubernetes runs no liveness or readiness probes until it succeeds, so a two-minute load never triggers a liveness restart. Size `failureThreshold` × `periodSeconds` to the p99 load time plus margin.
   - **Readiness probe** on `/ready`: 200 only after warm-up completes and the feature store answers. A failure removes the pod from EndpointSlices, which is exactly what you want during warm-up.
   - **Liveness probe**: process health only, never dependencies.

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

2. **Warm up before Ready.** The pod replays a recent, anonymised sample of ranking requests against itself, prefills the feature cache with hot keys exported by the old ReplicaSet, and touches every weight page. `/ready` flips only when the local p99 over the last few hundred warm-up calls is inside budget.
3. **Load the 9 GB faster.** Read from node-local NVMe or a node cache, memory-mapped read-only so pods on one node share pages, instead of each pod pulling 9 GB over the network.
4. **Ramp traffic, don't switch it.** With Istio, a `DestinationRule` `warmup` ramps a new endpoint from `minimumPercent` (default 10) to a full share over `duration`; it works with round-robin and least-request balancing. Without a mesh, least-request balancing at the ingress naturally sends a slow pod fewer requests.
5. **Pace the rollout.** `maxSurge` of 4 pods, `maxUnavailable: 0` and `minReadySeconds: 60`, so each batch must stay Ready a minute before the next starts. A progressive-delivery controller compares new pods' p99 and fallback rate with old pods at each step and rolls back on breach.
6. **Degrade better.** On timeout, serve the user's last ranked feed from cache instead of an unranked one.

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
| Warm-up before Ready | Cold pods never see users | About 2 to 3 minutes added per batch |
| Small surge, `minReadySeconds` | One small cold slice at a time | Rollout goes from about 8 to about 30 minutes |
| Surge capacity | No capacity dip | 9 GB of memory per extra pod |
| Traffic ramp | Smooths the cache-fill tail | Needs a mesh or a smarter balancer |

**Where this stops working:** if the warm state outgrows what a pod can rebuild in minutes, or the HPA must add capacity faster than warm-up allows, per-pod warming loses. Move the hot state into a shared feature-cache tier, or keep a pool of warm spare pods.

**Edge cases and exceptions:**

- **Scale-out under a spike.** The same two-minute warm-up delays HPA pods exactly when you need them. Scale on a leading signal such as request rate, and keep warm headroom for news events.
- **Every endpoint is new.** Istio's documentation says warmup is most effective when few endpoints are new; a blue-green swap or a full restart gets little benefit. Never move 100% of traffic in one step.
- **Replay with side effects.** Warm-up requests that write impression logs or feature events skew models and dashboards. Mark them with a header that every writer drops.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `initialDelaySeconds: 120` on the readiness probe and skip all this?
>
> **Quick answer:** A fixed delay guesses. Slow nodes or a bigger model make it too short, and fast starts waste two minutes per batch. It also proves nothing about latency: a pod can be loaded yet cold. Gate on the measured warm-up result instead.

> 🔗 **Go deeper:** [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) · [Q118. Java pricing engines run cold for five minutes](#perf-m03/h-q118-java-pricing-engines-run-cold-for-five-minutes)

### Q250. Twenty-five bank clusters at 28 percent utilisation

> **Scenario.** A banking group runs 25 AKS clusters, one or more per business unit, with dedicated node pools per team; average CPU utilisation is 28%, and each cluster carries its own system pools, ingress and monitoring. The CFO wants consolidation, while the payments and PCI teams argue that isolation protects their p99 and audit scope. How do you decide cluster and node-pool topology, measure the latency and cost effect of consolidation, and stage it without a regression?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank runs 25 separate container platforms, each with its own fixed overheads, and on average nearly three-quarters of the computing it pays for sits idle. Finance wants fewer platforms; the payments teams fear that sharing will slow card payments and widen what auditors must inspect. Both are partly right.

**The everyday analogy:** every department of a company rents its own office building, each with its own reception desk, security guard and half-empty floors. Moving into one building with locked floors per department saves the receptions and the empty space, but the cash office still wants its own vault and its own door. Where the analogy breaks: tenants on locked floors still share lifts and the lobby, and in a cluster those shared parts (ingress, DNS, the node's CPU caches) are where the latency risk really lives.

#### Architectural answer

**1. Root cause / core challenge**

28% average CPU is a symptom of fragmentation, not of oversized servers. Three things create it:

- **Fixed overhead per cluster.** System pools sized for zone spread, ingress replicas and monitoring agents are paid 25 times.
- **Per-team pools with floors.** Each pool keeps a minimum node count and its own headroom, so spare capacity can't be shared.
- **Requests far above use.** Pods request their peak; the scheduler packs on requests, so nodes look full at 28% real use.

**Worked example (illustrative fleet of 900 nodes):** 25 clusters × 3 system nodes = 75 nodes of pure overhead, 8% of the fleet. Moving the non-PCI estate from 28% to a 50% average needs 900 × 28 / 50 = 504 nodes, about 44% fewer. Payments pools stay at a lower target, so the real saving is smaller.

The two objections need separating. **p99** is a node-level and shared-component problem: CPU contention and throttling, memory bandwidth, shared ingress, CoreDNS and conntrack. Dedicated, tainted node pools inside a shared cluster remove most of it. **Audit scope** is a different question. Learn's AKS guidance for PCI DSS 4.0.1 describes both options: separate clusters for in-scope and out-of-scope components (more cost and upkeep), or one shared cluster with separate node pools so in-scope and out-of-scope pods never share a node VM. In the shared option the control plane, ingress and network policy all sit in the assessment, so the scope decision belongs to the CISO and the QSA, not to the platform team.

**How to prove it:** enable AKS cost analysis (Standard or Premium tier; Kubernetes views need an EA or MCA agreement) and read **idle** and **system** charges per cluster. Compare CPU requested, used and allocatable per pool over 30 days.

**2. Production architectural fix**

1. **Right-size in place first (weeks 1 to 6).** Apply VPA recommendations to requests and turn on NAP or cluster-autoscaler consolidation inside each cluster. This shrinks the bill without moving anything and gives an honest baseline.
2. **Set topology tiers.**

| Tier | Workloads | Topology |
|---|---|---|
| A | PCI cardholder data environment | Dedicated clusters per region, consolidated from today's PCI sprawl |
| B | Latency-critical, not PCI | Shared regional cluster, dedicated tainted node pools, own ingress |
| C | General business-unit services | Shared regional cluster, shared pools, NAP bin-packing |
| D | Dev and test | One shared non-production cluster per region |

3. **Guardrails in the shared clusters.** Namespace per team with `ResourceQuota` and `LimitRange`, priority classes, PDBs, default-deny network policies, and a dedicated ingress or Gateway listener for tier B hot paths.
4. **Measure the latency effect before moving.** For each tier B service, run a mirrored copy in the target cluster at production rate and compare p99, p99.9 and CPU throttling with the original. Add a noise test: run a CPU and network soak in a neighbouring namespace and confirm p99 holds.
5. **Stage the waves.** Dev and test first, then one low-risk business unit, then the rest of tier C, then tier B. Each wave moves traffic by weight at Front Door or Application Gateway, keeps the old cluster for two weeks, and passes a gate: p99 no worse than 5% (illustrative) at peak.
6. **Govern it.** The platform architecture board owns topology; the CISO and QSA sign PCI scope; the CFO sponsors and sees cost per 1,000 transactions by business unit, before and after. A shared-platform SLO replaces 25 local ones.

**3. Key trade-offs**

- **Blast radius grows.** A bad upgrade or control-plane incident now hits several business units. Stagger upgrades across clusters and keep two clusters per region for tier C.
- **Chargeback gets harder.** Shared pools need cost allocation by namespace, and teams will dispute it.
- **Dedicated tier B pools** keep p99 but give back part of the saving.
- **Separate PCI clusters** cost more but shrink and simplify the assessment.

**Where this stops working:** when one tenant's peaks dominate a shared cluster (a month-end batch, say), bin-packing gains vanish and a shared failure domain only adds risk. Give that tenant its own pool or cluster.

**Edge cases and exceptions:**

- **IP address exhaustion.** Merging clusters on non-overlay Azure CNI can run a subnet out of addresses mid-wave. Check pod IP plans first, or use overlay networking in the target clusters.
- **API server load.** Twenty teams' controllers, operators and CI jobs on one API server can trigger throttling that looks like slow deployments. Watch API server latency as a wave gate.
- **Concentration risk.** Operational-resilience regulators may ask what fails if one shared cluster fails. Keep the regional pair and document the dependency.

#### Follow-up question and quick answer

> **Follow-up:** The payments team says a shared cluster's control plane will slow card authorisations. Is that true?
>
> **Quick answer:** Mostly no. The API server isn't on the request path; authorisations go pod to pod through the data plane. What can hurt is shared ingress, DNS and node contention, which tier B pools and a dedicated listener remove. Show it with a mirrored load test rather than an argument.

> 🔗 **Go deeper:** [Q198. Noisy neighbours on a shared platform](#perf-m04/h-q198-noisy-neighbours-on-a-shared-platform) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments) · [Q71. Consolidation 502s during peak search](#sa-m02/h-q71-consolidation-502s-during-peak-search)

### Q251. Node image upgrades regress p99 across sixty clusters

> **Scenario.** A social network's platform team rolls a monthly node image to 60 AKS clusters. Last month's image changed kernel and container runtime versions, and services on 14 clusters saw p99 rise by 10 to 20%. The cause took three weeks to pin down because each team assumed its own code was at fault. How do you design a performance canary and benchmark suite for platform changes, decide rollout gates, and agree who owns a regression caused by the platform?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** once a month the platform team swaps the operating system under every service. Last month's swap made a quarter of the clusters slower, but nobody connected the slowdown to the swap, so dozens of teams spent three weeks hunting for bugs in their own code. The fix is to test the floor before you lay it, and to agree in advance who answers when the floor is the problem.

**The everyday analogy:** a city water board changes the treatment chemical one month, and kettles across a few districts start furring up. Every household descales its own kettle and blames the brand, because nobody told them the water had changed. Where the analogy breaks: the platform team can run two water supplies side by side on the same street, old image on one node pool and new on another, and compare like for like before anyone else drinks.

#### Architectural answer

**1. Root cause / core challenge**

Three gaps let a platform regression hide for three weeks:

- **No performance gate.** The image went out on functional health checks only. A kernel or container-runtime change can alter CPU scheduling, cgroup throttling, the network stack or file-system behaviour without breaking anything.
- **No shared dimension.** Service dashboards showed p99 by release, never by node image. The 14 clusters had something in common, perhaps a VM size or a network-heavy workload, but nobody could slice by it.
- **No ownership rule.** Each team treated its own p99 as its own problem.

**Worked example:** 14 of 60 clusters is 23% of the fleet. If those clusters host, say, 300 services (illustrative), three weeks of investigation at even two engineer-days per service is 600 engineer-days, against a benchmark suite that costs a few days to run per image.

**How to prove it after the fact:** AKS labels every node with `kubernetes.azure.com/node-image-version`. Join request telemetry to pod, pod to node, node to that label, and compare p99 for the *same* service on old and new images while an upgrade is half done. That natural experiment would have named the cause in hours.

**2. Production architectural fix**

1. **Build a platform benchmark suite.**
   - **Micro tests:** CPU-bound loops, context switches, memory allocation, `fsync` latency, pod-to-pod TCP request-response latency, TLS handshakes and DNS lookups.
   - **Golden workloads:** five or six representative services (a .NET API, a JVM service, a gRPC hop, a Redis-heavy path, a queue consumer) driven by a fixed replayed load. Record p50, p99 and CPU per request.
2. **Run it as an A/B on identical hardware.** Two node pools with the same VM size in one cluster, one per image. Alternate runs, repeat each at least five times, and compare with a bootstrapped confidence interval on p99. Gate when the p99 delta exceeds 5% and the interval excludes zero (illustrative thresholds).
3. **Orchestrate with Azure Kubernetes Fleet Manager update runs.** Stages run in sequence; each stage can have approval gates, wait times and maximum concurrency. Choose **Consistent** node image selection so every cluster gets the version you benchmarked, not whatever is newest in its region. Your pipeline grants each approval only when the gate's checks pass. Learn notes node image versions are valid for 90 days from publish, so your total bake time must fit inside that window.
4. **Gate each stage on service p99 by image version.** Stage 1 picks canary clusters that cover every VM size and workload type, for 48 hours. Compare each service's p99 on new-image nodes with old-image nodes at the same hour.
5. **Agree ownership before the next incident.** The rule: *the change owner owns the regression until it is cleared.* If p99 shifts correlate with node image version across unrelated services, it's a platform incident, led by the platform team; app teams supply traces. Annotate every dashboard with upgrade events (AKS emits upgrade events to Event Grid).
6. **Keep a way back.** Stop the update run on a failed gate. For NAP-managed nodes, `AKSNodeClass` can pin `nodeImageVersion`; for managed node pools, check the current docs for rollback options such as creating a pool from a node pool snapshot.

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

- **Slower patching.** Benchmarks and bake time delay security fixes; run an expedited path for critical CVEs with a shorter, micro-only gate.
- **Benchmark cost.** Two dedicated node pools and a weekly run cost money and an owner.
- **False alarms.** Tight thresholds on noisy metrics block good images; loose ones miss 10% regressions. Measure your noise floor first.
- **Consistent images** lag the newest image in fast-moving regions.

**Where this stops working:** a regression that only appears under one tenant's unusual workload, such as a rare syscall pattern, passes any generic suite. Then only per-service canary comparison in stage 1 catches it, and it needs that service on the canary clusters.

**Edge cases and exceptions:**

- **Mixed images confuse the comparison.** During a stage, a service can run on both images, and the scheduler may place pods unevenly by zone. Compare per node, not per cluster, and check zones are balanced.
- **Platform-initiated upgrades skip your gates.** Learn says a cluster left on an end-of-life Kubernetes version is upgraded directly by AKS after a grace period, outside Fleet orchestration and maintenance windows. Keep every cluster inside support.
- **Teams compensate quietly.** Autoscalers add pods when CPU per request rises, so p99 may barely move while cost does. Gate on CPU per request too.

#### Follow-up question and quick answer

> **Follow-up:** An app team says a 12% p99 rise is the platform's fault; the platform team says the team's code got slower in the same week. How do you settle it in a day?
>
> **Quick answer:** Run the team's current release on both images side by side in the benchmark pools. If p99 differs by image, it's the platform; if both are slow, it's the release. The node-image label makes the same comparison possible from production data.

> 🔗 **Go deeper:** [7. Fleet Manager: placement and a staged upgrade](#k8s-gitops/h-7-fleet-manager-placement-and-a-staged-upgrade) · [Q61. Crash-looping pods stall a node image upgrade](#sa-m02/h-q61-crash-looping-pods-stall-a-node-image-upgrade) · [Q306. Canary judge passes an 18 percent CPU regression](#perf-m06/h-q306-canary-judge-passes-an-18-percent-cpu-regression)

### Q252. Node OS disk throttling stalls kubelet in a sale

> **Scenario.** A retailer's AKS nodes use small managed OS disks, and container images, logs and emptyDir volumes all land there. During a flash sale, scale-out pulls images while busy pods write verbose logs, OS disk IOPS hit their cap, the kubelet and container runtime stall, and nodes briefly go NotReady, taking checkout pods with them. Do you move to ephemeral OS disks, enlarge or change the OS disk, move logs and scratch data elsewhere, or all three, and how do you prove each?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** each server in the cluster has one small disk that everything shares: the operating system, the software being downloaded, and the logs every app is writing. In a sale, all of them write at once, the disk hits its speed limit, and the server's own management agent freezes. The platform then decides the server is dead and pulls checkout off it.

**The everyday analogy:** a single-lane bridge into a market town carries delivery lorries (image pulls), rubbish lorries (logs) and the ambulance (the kubelet). On market day the lorries queue nose to tail and the ambulance can't get through, so the town is declared cut off. Where the analogy breaks: on a cloud disk the lane width is a rented number, so you can buy a wider bridge, build a second bridge for the rubbish, or move the market onto the host's own road (an ephemeral disk) with no toll gate at all.

#### Architectural answer

**1. Root cause / core challenge**

The OS disk has four writers and one cap. By default the kubelet keeps container images, the runtime's data root, `emptyDir` volumes and pod logs on the OS disk. Learn's default managed OS disk for a node with 1 to 7 vCPUs is a P10: 500 IOPS and 100 MB/s. Premium SSDs of P20 and smaller can burst to 3,500 IOPS and 170 MB/s, but only for up to 30 minutes on credits. A sale outlasts the credits, so the disk drops to baseline at the worst moment.

When I/O queues, the container runtime's operations and the kubelet's status updates wait behind it. The node stops renewing its heartbeat, the node controller marks it NotReady, and the endpoints controller removes its pods from Services. Checkout pods were healthy; their node looked dead.

**Worked example (illustrative workload):**

| Writer | Load during scale-out | Share of a P10 at 100 MB/s |
|---|---|---|
| Image extraction, 3 images of 600 MB, about 1.2 GB each unpacked | 3.6 GB written over about 40 s | 90% |
| Verbose logs, 30 pods at 1 MB/s | 30 MB/s, many small writes | 30% |
| Total | | 120%: queueing and stalls |

**How to prove it:** on the node pool's scale set, chart OS disk IOPS and bandwidth consumed percentage, queue depth and burst credits (check the exact metric names), and line them up with `NodeNotReady` events. On the node, `iostat` shows await climbing while the kubelet logs slow runtime calls.

**2. Production architectural fix**

All three, in this order.

1. **Today: cut the writes.** Drop log level from debug to info for the sale and sample noisy paths. Cap container log files with the kubelet's `containerLogMaxSize` and `containerLogMaxFiles`. Give every `emptyDir` a `sizeLimit`, and set `ephemeral-storage` requests and limits so the kubelet evicts one runaway pod instead of the node failing.
2. **This sprint: ephemeral OS disks on a new pool.** Learn says ephemeral OS disks live on the host, with lower read and write latency and faster scaling, and recommends them whenever possible. They aren't managed disks, so the P10 cap doesn't apply; the VM size's local storage limits do. You can't change OS disk type or size after a pool is created, so add a new pool on a VM size whose cache or temp storage fits the OS disk, then cordon and drain the old pool.
3. **Separate the noisy writers.**
   - The pool's kubelet disk type can be `OS` or `Temporary`; `Temporary` puts `emptyDir`, the runtime data root and kubelet ephemeral storage on the VM's temp disk (check the current docs for support status and limits).
   - Scratch-heavy workloads use ephemeral NVMe data disks through Azure Container Storage.
   - Apps log to stdout only, never to files on `emptyDir`.
4. **If you must keep managed disks,** size them for I/O, not space. AKS's default for 16 to 63 vCPU nodes is a P20 (2,300 IOPS), and Learn recommends at least 512 GB when ephemeral OS disks can't be used.
5. **Guardrails.** Alert when OS disk consumption stays above 80% for five minutes. Run a sale rehearsal that combines scale-out, image pulls and peak logging for longer than 30 minutes, so burst credits run out in the test.

**Proving each change:** run the same rehearsal on three pools (old managed P10, ephemeral OS, ephemeral OS plus log caps) and compare pod start time, disk queue depth, NotReady count and checkout p99.

**3. Key trade-offs**

| Option | Gain | Cost or limit |
|---|---|---|
| Log caps and sampling | Immediate, free | Less detail during incidents |
| Ephemeral OS disk | No managed-disk IOPS cap, faster scaling | Needs a VM size with enough local storage; data lost on reimage |
| `Temporary` kubelet disk | Isolates pods' I/O from the OS | Temp disk size limits images and scratch |
| Bigger managed OS disk | Simple | Pays for capacity to buy IOPS; still capped |

**Where this stops working:** if the cap is the VM size's own storage throughput, or CPU spent decompressing layers, no disk choice helps. Then move to a larger VM size or shrink the images.

**Edge cases and exceptions:**

- **Silent fallback to a managed disk.** If the VM size's temp storage is smaller than the OS disk size and you didn't ask for ephemeral explicitly, Learn says AKS defaults to a managed disk. Check the pool's OS disk type after creation.
- **Two features on one device.** If the ephemeral OS disk sits on the temp disk, `Temporary` kubelet storage shares the same device and the separation buys nothing. Choose an NVMe-placed OS disk or skip `Temporary`.
- **Generous limits still evict.** An `ephemeral-storage` limit that a chatty checkout pod exceeds mid-sale evicts checkout. Size limits from peak measurements, not averages.

#### Follow-up question and quick answer

> **Follow-up:** Why did checkout pods disappear when they weren't the ones writing heavily?
>
> **Quick answer:** Readiness is a node fact as well as a pod fact. When the node went NotReady, every pod on it was removed from Service endpoints, and after the not-ready toleration it would have been evicted. Disk contention became a shared fate, which is why the fix isolates I/O rather than tuning checkout.

> 🔗 **Go deeper:** [Q115. Slow node start-up meets a flash-sale drop](#perf-m03/h-q115-slow-node-start-up-meets-a-flash-sale-drop) · [Ch 3 · Storage accounts and disks](#azs-storage)

> **Mini-challenge:** *(Solution Architect)* A bank's fraud-scoring image is 2.4 GB compressed, with the model baked in, and unpacks to about 4.8 GB. It runs on 4-vCPU AKS nodes with the default managed OS disk, where busy pods also write about 15 MB a second of logs. The month-end autoscaling plan assumes a pod on a new node is Ready in 30 seconds. With a 200 MB/s pull rate (illustrative), predict the real start time, and what you would change.

<details><summary>Answer</summary>

The default OS disk for 1 to 7 vCPUs is a P10: 100 MB/s, bursting to 170 MB/s for up to 30 minutes ([Q252](#perf-m05/h-q252-node-os-disk-throttling-stalls-kubelet-in-a-sale)).

- Download: 2,400 ÷ 200 = **12 s**.
- Extract, best case on burst less logs: 4,800 ÷ (170 − 15) ≈ **31 s**.
- Extract once credits run out: 4,800 ÷ (100 − 15) ≈ **56 s**.

That is 43 to 68 seconds before node join or model warm-up, so the plan's 30 seconds was never possible ([Q248](#perf-m05/h-q248-start-time-standard-for-400-retail-container-images)). The disk queue can also stall the kubelet and flip the node NotReady.

Fix the bytes first. Move the model to Blob Storage behind a node cache and get the image under a few hundred MB. Put new pools on ephemeral OS disks, cap container logs, and pre-pull on month-end pools. Gate readiness on warm-up, not an open port ([Q249](#perf-m05/h-q249-fresh-ranking-pods-take-full-traffic-cold)). Size headroom from the measured p90 start time.

</details>

## Search and vector retrieval performance (Q253–Q260)

### Q253. Search units for an eightfold sale query peak

> **Scenario.** A fashion retailer's Azure AI Search S1 service runs 3 replicas and 6 partitions, because it was created in 2022 when S1 partitions held 25 GB and its index is 140 GB. Black Friday needs about eight times normal query throughput, and the plan is to go to 12 replicas. With S1 capped at 36 search units, that plan cannot fit. What are the real options, including a service on newer, larger partitions, and how do you prove queries per second per replica first?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the shop's search engine is split into six pieces only because it was bought when each piece was small. Scaling out for Black Friday means copying all six pieces many times, and the service tier has a hard ceiling on the total. The way out is to fit the index into fewer, bigger pieces, then copy those.

**The everyday analogy:** a ferry has 36 car slots. Your one lorry needs six slots because it was built as six trailers when trailers were short. You want twelve lorries aboard for the holiday rush, which is 72 slots. Re-hitch the load onto one long modern trailer and twelve lorries need only twelve slots. Where the analogy breaks: twelve lorries don't move twelve times the freight; search replicas don't scale perfectly, so you must measure what each one carries.

#### Architectural answer

**1. Root cause / core challenge**

Search units are replicas × partitions. Today: 3 × 6 = 18 SU. The plan: 12 × 6 = 72 SU, double Learn's S1 maximum of 36. At six partitions the most you can run is 36 / 6 = 6 replicas.

The six partitions are a leftover. Learn's partition table shows S1 at 25 GB per partition for services created before 3 April 2024, and 160 GB for newer services in most regions. On new partitions the 140 GB index fits in one.

There's a second, quieter problem: **does 12 replicas even deliver eight times?** If three replicas are near their limit today, eightfold needs 24 replicas, and no Standard tier allows more than 12. Learn also says replica scaling isn't strictly linear.

**Worked example (illustrative normal peak of 400 QPS):**

| Measured max QPS per replica at the p95 target | Replicas for 3,200 QPS | Fits 12? |
|---|---|---|
| 300 | 11 | Yes: 12 give 3,600 QPS, about 12% headroom |
| 200 | 16 | No: needs caching or a second service |

**2. Production architectural fix**

1. **Prove QPS per replica first (week 1).** Build a test service with the same tier and layout, load the index, and replay a sampled production query log with an open-loop load generator (fixed arrival rate, so slow responses don't slow the test). Ramp at 1, 2 and 4 replicas until p95 breaches target or 503 or 429 responses appear. Keep the real mix: facets, filters, sorting and paging all cost differently.
2. **Upgrade the existing service in place, if eligible.** Learn's upgrade moves services created before 3 April 2024, in a high-capacity region, to the larger partitions at the same price. It's one-way, can take several hours, and the service stays available with two or more replicas. Then scale partitions from 6 down to 2: 140 GB on 320 GB leaves room to grow, and 12 × 2 = 24 SU fits under 36.
3. **Or change tier in place.** Learn supports switching between Basic and S1 to S3. S2 has larger partitions and, per Learn, generally higher throughput and lower latency at a higher SU price. Compare cost per 1,000 queries at target p95, not price per SU.
4. **Or create a new service** if the old one can't upgrade (some services created before 2019 can't, and a few regions lack the larger partitions). Rebuild the index and switch by configuration.
5. **Shrink demand.** Cache category and listing queries in the app or at the edge for 30 to 60 seconds; on Black Friday a few hundred queries dominate. Drop unneeded `filterable` and `facetable` attributes; Learn says they can quadruple storage.
6. **Finish two weeks early.** Scaling takes minutes to hours and can't be cancelled.

**3. Key trade-offs**

- **Fewer partitions, slower broad queries?** Learn notes extra partitions parallelise low-selectivity queries and big facet counts. Going from 6 to 2 can raise their latency; the load test must include them.
- **Upgrade is irreversible**, and Learn documents only storage and vector gains, so don't bank on faster CPUs.
- **S2 costs more per SU** but may need fewer.
- **Caching** adds staleness for price and stock badges.

**Where this stops working:** if the measured peak needs more than 12 replicas' worth of throughput, no single service fits. Run two services behind application routing, which doubles indexing work and gives two indexes to keep in step.

**Edge cases and exceptions:**

- **Upgrade failure the week before.** Learn says a failed upgrade returns the service to its original state, which leaves you on 25 GB partitions with no time left. Upgrade a month out.
- **Ranking drift between replicas.** Learn notes adding replicas or partitions can slightly change result order. Merchandising teams comparing screenshots will notice; warn them.
- **Region without large partitions.** A few regions, such as Spain Central, still have the old limits. Check before promising the upgrade path.

#### Follow-up question and quick answer

> **Follow-up:** Why not skip the load test and just provision the 36-SU maximum?
>
> **Quick answer:** Because 36 SU at six partitions is still only 6 replicas, and you don't know whether 6 or even 12 meets eightfold. The test sets both the layout and the size of the gap that caching must close.

> 🔗 **Go deeper:** [Foundry IQ (Azure AI Search)](#azs-ai-data/h-foundry-iq-azure-ai-search) · [Q72. Hedging search requests against a 900 ms tail](#perf-m02/h-q72-hedging-search-requests-against-a-900-ms-tail)

### Q254. Twenty-two facets push category search to 900 ms

> **Scenario.** An electronics marketplace's category pages send each search with 22 facets, including brand, seller and colour fields with tens of thousands of distinct values. Category-search p95 is 900 ms against a 250 ms target, and profiling shows facet counting dominates, especially on broad queries that match millions of products. Do you cut or defer facets, lower facet counts, precompute counts for top categories or change the index design, and how do you measure the effect on conversion?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** every time a shopper opens a category page, the search engine counts products 22 different ways (by brand, seller, colour and so on) before it shows a single result. On broad categories it counts millions of products, so the page takes nearly a second. Most shoppers only ever look at a handful of those filters.

**The everyday analogy:** a supermarket cashier who, for every trolley, also tallies the items by brand, colour, country of origin and 19 other headings for a survey nobody reads. Small baskets are fine; a trolley for a family of eight holds up the whole queue. Where the analogy breaks: the search engine can count different shelves in parallel, so adding cashiers (partitions) helps a big trolley, which no supermarket survey would allow.

#### Architectural answer

**1. Root cause / core challenge**

Facets are computed per query, over the documents the query matched, for every requested facet field. Cost grows with matches × facet fields, and with the number of distinct values each field must track. Learn's performance tips name both: every facet adds an aggregation, higher `count` values add work, and high-cardinality facetable fields consume significant resources.

**Worked example (illustrative match counts):**

| Query | Matches | Facet fields | Values to tally |
|---|---|---|---|
| "laptops" category | 3,000,000 | 22 | about 66 million |
| "usb-c 65w charger" | 5,000 | 22 | about 110,000 |

Broad queries do 600 times more facet work, so they own the p95. Brand, seller and colour, with tens of thousands of values each, are the worst: the engine must keep counters for every value it meets, and each shard reports its own top N before the merge.

**How to prove it:** replay the category query log three ways: with all 22 facets, with none, and adding one facet at a time. The deltas give a cost per facet. Split p95 by match-count bucket to confirm that broad queries carry the tail.

**2. Production architectural fix**

1. **Request only what the page renders.** Ask the product team which facets show above the fold; typically about six. The main query requests those; the rest load in a second, asynchronous request when the shopper opens "more filters". That takes 16 facets off the critical path.
2. **Set `count` to what's displayed.** Learn's default is 10. Avoid `count:0` (unlimited) and very large counts except where exact counts matter, because Learn notes accuracy across shards costs latency.
3. **Redesign the high-cardinality facets.**
   - **Colour:** add a `colourFamily` field with about 15 normalised values for faceting; keep raw colour for display.
   - **Seller:** replace the facet with a seller typeahead that filters, because nobody scrolls 20,000 sellers.
   - **Brand:** facet only the top brands for the category, with a typeahead for the rest.
   - Set `facetable: false` on fields never faceted; the REST API makes string fields facetable by default.
4. **Precompute for top categories.** A category landing page with no search text and no filters returns the same facet block for everyone. Cache it per category for a few minutes and refresh it from the indexing pipeline. Do the same for single-filter states on the top categories.
5. **Then add capacity if needed.** Learn notes extra partitions help low-selectivity queries and large facet counts through parallel work; add replicas for throughput.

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

**Measuring the effect on conversion:** run an A/B test on category traffic. The primary metric is conversion from category search; secondary metrics are filter usage, zero-result rate, search exits and revenue per session; the guardrail is p95. Report by category breadth, because gains concentrate on broad categories. Watch whether shoppers who used a deferred facet convert less; that tells you which facets to promote back.

**3. Key trade-offs**

- **Deferred facets** arrive a few hundred milliseconds later and can shift the layout; reserve their space.
- **Lower counts** hide long-tail values and can make counts approximate.
- **Precomputed counts** go stale between refreshes; stock filters need short lifetimes.
- **New fields** such as `colourFamily` mean a schema change and a reindex.

**Where this stops working:** in markets where the long-tail facet is the main way people shop (business buyers filtering by seller and part standard, say), deferring it costs sales. Serve those counts from a precomputed aggregation store refreshed by the catalogue pipeline.

**Edge cases and exceptions:**

- **Counts that don't add up.** Learn explains each shard reports its top N, so a value can be under-counted when `count` is below the number of distinct values. Shoppers who see "Brand X (12)" and then 15 results will complain; label counts as approximate or raise `count` for small fields only.
- **Cache key explosion.** Caching every filter combination creates millions of keys with low hit rates. Cache only the unfiltered and single-filter states.
- **Collection fields double-count.** A product tagged in two colours counts in both buckets, so totals exceed the result count. That's expected; don't "fix" it in the UI.

#### Follow-up question and quick answer

> **Follow-up:** Merchandising insists all 22 facets must show on page load for SEO and discoverability. What do you offer?
>
> **Quick answer:** Precompute the full facet block for the unfiltered landing page of each category and serve it from cache. Crawlers and first views see all 22 at no query cost; live queries after a filter or search request only the visible six.

> 🔗 **Go deeper:** [Part B: search, and the inverted index](#sd-data-pipelines/h-part-b-search-and-the-inverted-index) · [Q239. Self-managed search nodes saturate disk on segment merges](#perf-m05/h-q239-self-managed-search-nodes-saturate-disk-on-segment-merges)

### Q255. Post indexing at 30,000 a second slows search

> **Scenario.** A social network pushes about 30,000 new or edited posts a second, plus deletions, into its search index in 1,000-document batches, and users expect a post to be searchable within 5 seconds. During major news events, indexing and queries compete on the same replicas, search p99 rises from 120 ms to 1.5 s, and indexing falls 4 minutes behind. How do you balance freshness against query latency through batching, partitioning, prioritising deletes or separate index tiers?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** when big news breaks, millions of people post and search at the same moment. The search engine has to file new posts and answer searches with the same machines, so both slow down: searches take over a second and new posts take minutes to appear. Deleted posts also stay findable for minutes, which is a safety problem.

**The everyday analogy:** a newsroom library where the same librarians shelve the incoming papers and fetch cuttings for reporters. On election night the delivery van never stops, the shelving trolleys block the aisles, and every reporter waits. Where the analogy breaks: a search index can keep today's papers on a small separate desk by the door and the archive in the stacks, so shelving today's news never touches the archive at all.

#### Architectural answer

**1. Root cause / core challenge**

At 30,000 documents a second in batches of 1,000, the engine takes 30 indexing requests a second, each a merge of new segments into a large index. Three mechanisms collide:

- **Every replica indexes every document.** Replicas copy the whole index, so adding replicas adds query capacity but not indexing capacity per replica. In engines that index on every replica, each one does the full 30,000 a second.
- **No priority between workloads.** Learn says of Azure AI Search that neither indexing nor queries runs in the background, and the service doesn't prioritise one over the other. Self-managed engines behave similarly unless you separate the roles.
- **Big indexes merge expensively.** Writes to a large index trigger merges that compete with queries for CPU, memory and disk.

**The lag arithmetic:** 4 minutes behind at 30,000 a second is a backlog of about 7.2 million documents. To clear it in 2 minutes while new posts keep arriving, the engine needs 30,000 + 7,200,000 / 120 = 90,000 documents a second, three times the steady rate, during the event that already broke it. You can't catch up by pushing harder; you must choose what goes first.

**How to prove it:** write a canary post every second and query for it until found; the gap is your freshness SLI. Plot it against query p99 and indexing requests per second. If p99 rises with indexing rate at constant query rate, contention is proven.

**2. Production architectural fix**

1. **Split the index by age.** A small **hot index** holds the last 24 hours and takes all new posts and edits; a large **archive index** gets a bulk move of day-old posts off-peak. Queries go to both in parallel and merge. Hot-index merges are cheap because the index is small, and the archive barely writes during the day.
2. **Give the hot tier its own capacity.** A separate service or node set, sized for write rate, so a news spike can't steal the archive's query capacity. Where the engine supports it, separate indexing nodes from query nodes, for example by copying segments from writers to readers (check your engine's docs).
3. **Prioritise by class, with three lanes in the queue in front of the indexer:**
   - **Deletes and takedowns first,** with a 5-second SLO. Until the index applies a delete, a query-time filter drops tombstoned IDs from a fast set (a cache holding the last hour's deletes).
   - **New posts second,** 5-second SLO.
   - **Edits last.** Coalesce several edits to one post within the window into one write (last write wins by version), and let them lag during events.
4. **Adaptive batching.** Keep batches at 1,000 documents (Learn's Azure AI Search maximum per batch, inside a 16 MB payload), but control *concurrency* with a feedback loop: when query p99 passes a threshold, the indexer reduces parallel batches, and the lower lanes absorb the delay.
5. **Partition for write throughput.** More partitions spread indexing across more compute; size the hot tier's partitions for peak writes.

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
| Hot and archive tiers | Writes isolated from the big index | Two queries per search, a merge step and a daily move job |
| Priority lanes | Deletes and new posts meet SLO | Edits can lag minutes in events |
| Tombstone filter | Deleted posts vanish in seconds | Another store on the query path |
| Adaptive concurrency | Protects query p99 | Freshness is now variable by design |

**Where this stops working:** if users expect edits and engagement signals (likes, counts) to be fresh in ranking, coalescing and lagging edits fails. Move fast-changing signals out of the index into a separate store joined at query time.

**Edge cases and exceptions:**

- **Scores don't merge cleanly.** BM25 scores from two indexes of very different sizes aren't comparable, so a naive merge over-promotes hot posts. Merge by rank (for example reciprocal rank fusion) or apply an explicit recency boost.
- **A post edited during the nightly move** can land in both tiers or neither. Make the move idempotent by version, and dedupe by post ID in the merger.
- **Delete before create.** An out-of-order delete for a post not yet indexed is lost, and the post appears later. Keep tombstones longer than the worst indexing lag, and check them at index time too.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add replicas until query p99 recovers?
>
> **Quick answer:** Each new replica must also index all 30,000 documents a second, so it arrives already busy and the indexing load grows with the replica count. It buys a little query capacity at a high price and does nothing for freshness. Isolating writes in a small hot tier attacks the cause.

> 🔗 **Go deeper:** [Pushing changes from the outbox to the index](#sd-data-pipelines/h-pushing-changes-from-the-outbox-to-the-index) · [Q239. Self-managed search nodes saturate disk on segment merges](#perf-m05/h-q239-self-managed-search-nodes-saturate-disk-on-segment-merges)

### Q256. Semantic ranker queue rejects month-end help queries

> **Scenario.** A retail bank's help search runs on an Azure AI Search S1 service with 2 search units and the semantic ranker. Learn documents 3 concurrent semantic requests and a queue of 6 per S1 search unit. At month-end, queries reach 120 a second, each reranking for about 400 ms, and 30% fail with throttling. Work out the concurrency the load needs, then decide between more search units, ranking fewer queries, caching popular answers or reducing rerank time.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** at month-end, lots of customers search the bank's help pages at once. Each search goes through an extra "smart ranking" step with a small number of seats, and when the seats and the waiting room are full, customers get an error instead of an answer. Many of them then phone the contact centre.

**The everyday analogy:** a bank branch with six counters and twelve chairs in the waiting area. Each customer takes 0.4 minutes at a counter, but 120 arrive a minute. Once the chairs fill, the guard turns people away at the door. Where the analogy breaks: the counters themselves slow down when the whole region is busy, because the ranker's capacity is shared regionally, so even a bigger branch can serve fewer people per counter on the worst day.

#### Architectural answer

**1. Root cause / core challenge**

Learn's limits confirm the scenario: on S1, semantic ranker allows 3 concurrent requests and a queue of 6 **per search unit**, so 2 SU give 6 running and 12 waiting. A queue absorbs bursts; it adds no throughput.

**Little's law:** concurrency needed = arrival rate × time in service = 120 × 0.4 = **48 concurrent rerankings**.

**Capacity today:** 6 slots ÷ 0.4 s = **15 queries a second**. At a steady 120 a second, about 105 a second would be rejected: close to 88%, not 30%.

So the numbers don't reconcile with the documented limits, and that's worth saying out loud before you buy capacity. Likely reasons, in order: not every query is semantic (Learn says requests with an empty search string aren't charged for semantic ranking), client retries succeed on a second try and hide failures, the 400 ms includes queue wait, or the service has a raised limit from support. **Measure the semantic share and true rerank time first**; the fix depends on it.

**Units needed if all 120 a second are semantic:** 48 ÷ 3 per SU = **16 SU on S1**. But Learn caps a Standard service at 12 replicas. Getting 16 SU needs partitions you don't need for storage (for example 8 replicas × 2 partitions), or S2, where each SU gives 4 concurrent: 48 ÷ 4 = 12 SU, with no headroom. Learn also notes ranker throughput depends on regional capacity.

**2. Production architectural fix**

Cut demand first, then size capacity for what's left.

1. **Rank fewer queries.** Navigational queries ("reset PIN", "sort code", "statement download") don't need a reranker. Route them to keyword search plus curated best-bet answers. Rerank natural-language questions of three or more words.
2. **Cache popular answers.** Month-end help search is highly repetitive. Cache the reranked result for normalised query text for 10 to 30 minutes, keyed on content version, so publishing an article invalidates it.
3. **Reduce rerank time.** Learn says only the top 50 results are reranked, with inputs summarised from the title, keywords and content fields in the semantic configuration. Point the configuration at short, high-value fields (title, summary) rather than whole articles, and filter out irrelevant content types before ranking.
4. **Then size capacity with headroom.**

**Worked example (illustrative split, with rerank time trimmed to 0.35 s by step 3):**

| Step | Semantic queries a second | Concurrency at 0.35 s |
|---|---|---|
| All traffic | 120 | 42 |
| After 40% cache hits | 72 | 25 |
| After routing 30% navigational away | 50 | 18 |

18 concurrent ÷ 3 per SU = 6 SU, plus 30% headroom: **8 SU**, for example 8 replicas × 1 partition, giving 24 slots and a queue of 48.

5. **Fail gracefully.** On a throttled response, return keyword results immediately instead of an error, retry once with jitter at most, and count fallbacks as an SLI.
6. **Plan for month-end.** Scale replicas the day before (scaling can take minutes to hours) and ask support for a limit increase in advance; Learn says you can.

**3. Key trade-offs**

- **Routing** risks leaving a badly ranked answer for a question that looked navigational; review the top misrouted queries monthly.
- **Caching** serves stale answers after a policy change unless invalidation is tied to publishing.
- **Shorter semantic fields** can lower relevance on long articles; check with a judged query set.
- **Extra SU** cost money all month for a few days of peak, unless you scale on a schedule.

**Where this stops working:** if most month-end traffic is genuinely unique, long natural-language questions, caching and routing remove little, and you need the full concurrency: S2 or a second service, plus a support-raised limit.

**Edge cases and exceptions:**

- **Retry storms.** Fixed-interval retries from the web app turn a 30% rejection rate into more load. Use capped, jittered retries with a budget per request.
- **Empty searches are free.** Learn says `search=*` with `queryType=semantic` isn't charged; a UI that fires an empty semantic query on page load inflates traffic stats but not ranker use. Don't size for it.
- **Personalised answers can't be shared.** If results depend on the customer's products, include the segment in the cache key, never the customer ID.

#### Follow-up question and quick answer

> **Follow-up:** Would adding partitions really help, given that partitions are for storage?
>
> **Quick answer:** For the ranker, yes: the limit is per search unit, and a partition adds units just as a replica does. But a partition costs the same as a replica and adds no query throughput or availability for the main index, so add replicas first and use partitions only to get past the 12-replica ceiling.

> 🔗 **Go deeper:** [Q339. Cup-final fan-out hits semantic ranker limits](#sa-m07/h-q339-cup-final-fan-out-hits-semantic-ranker-limits) · [The semantic ranker: the expert second opinion](#azure-rag-search/h-the-semantic-ranker-the-expert-second-opinion)

### Q257. Query embedding call doubles search latency

> **Scenario.** A video-sharing app added semantic search by embedding every query through a hosted embedding model before running a hybrid vector and keyword search. The embedding call adds 110 ms at p50 and 450 ms at p99 under regional load, so search p99 rises from 300 ms to 800 ms, and results for very short queries barely improve. Do you cache query embeddings, use a smaller model hosted near the index, skip vectors for some queries or embed asynchronously, and how do you prove relevance is held?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** before searching, the app now sends every search phrase to a separate AI service to turn it into numbers, and waits for the answer. That extra step usually takes a tenth of a second, but on busy days nearly half a second, so slow searches got much slower. For one- or two-word searches the clever step barely changes the results.

**The everyday analogy:** a taxi driver who phones head office for satnav coordinates before every trip, even when the passenger says "the station". On quiet days the call takes seconds; at rush hour the driver sits on hold. Where the analogy breaks: the driver could remember yesterday's coordinates for "the station" for ever, but cached embeddings stay valid only while the model stays the same; change the model and every stored answer is wrong at once.

#### Architectural answer

**1. Root cause / core challenge**

The embedding call sits **in series** on the critical path: nothing else can start until the vector arrives. Serial steps add their latencies per request, and their tails stack when both are slow together. Here they are correlated: regional load slows the hosted model at the same times search traffic peaks. That's how 300 ms becomes 800 ms.

**Worked example:** at p50 the call adds 110 ms to every search. At p99, 450 ms of the 500 ms rise comes from the embedding call; the remaining 50 ms is the extra vector leg and result fusion.

Two further facts shape the answer:

- **Short queries carry little meaning for a vector to add.** "cats", a creator's handle or a hashtag are lexical lookups; keyword search already finds them, which matches the "barely improve" observation.
- **"Embed asynchronously" doesn't apply to queries.** You can embed *documents* asynchronously at upload; a query's vector is needed before you can search with it. Integrated vectorizers that embed inside the search service move the call; they don't remove it.

**How to prove it:** trace spans for embed, keyword leg, vector leg and fusion. Split p99 and relevance by query length (1, 2, 3 to 5, over 5 tokens).

**2. Production architectural fix**

1. **Route by query class.** One-token queries, handles (`@name`), hashtags and exact titles go keyword-only. Queries of three or more tokens use hybrid. Two-token queries go wherever the evaluation says.
2. **Cache query embeddings.** Search queries follow a steep popularity curve. Normalise the text (case, whitespace, Unicode), then key on `modelVersion + dimensions + text`. A distributed cache with a long lifetime is fine, because the vector for a given text and model never changes.
3. **Run legs in parallel with a deadline.** Start the keyword leg at once. Wait for the embedding up to a budget (say 80 ms, illustrative); if it misses, return keyword results and record a "vector skipped" event. Late vectors still fill the cache for next time.
4. **Consider a smaller model near the index.** A compact model hosted in the same region (for example on AKS) removes the regional queue. Learn's Azure AI Search supports truncated dimensions for text-embedding-3 models (Matryoshka-style), plus scalar and binary quantization with rescoring, which cut index memory and vector-leg time. But a *different* model means re-embedding the whole corpus, because query and document vectors must come from the same model.
5. **Protect the dependency.** A timeout, a circuit breaker and a per-region quota on the embedding endpoint, so a slow provider degrades search to keyword-only instead of breaking it.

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

**Proving relevance is held:** build a judged set of a few thousand real queries per length bucket and track NDCG@10 offline for each change. Online, run an A/B test with search success metrics: click-through on the first results, watch time from search, reformulation rate and "no click" rate. Report by length bucket; a gain for long queries can hide a loss for short ones.

**3. Key trade-offs**

| Option | Latency gain | Risk |
|---|---|---|
| Route short queries to keyword | Removes the call for many queries | Misses the odd short query where meaning matters |
| Embedding cache | Removes the call on hits | Invalidated wholesale by a model change |
| Deadline with fallback | Caps the tail | Some queries silently lose vectors |
| Smaller local model | Removes the regional queue | Full re-embed; you operate the model |

**Where this stops working:** if most queries are long and unique, such as natural-language descriptions of a clip, the cache hit rate falls and routing removes little. Then the call itself must get faster: a local model or dedicated capacity.

**Edge cases and exceptions:**

- **Model upgrade on a Tuesday.** If the hosted model version changes, cached query vectors and indexed document vectors no longer match. Pin the model version, put it in the cache key, and re-embed the corpus before switching.
- **Typos and slang.** Normalisation can't merge "lofi beats" and "lo-fi beats", so the cache fragments. Consider spelling normalisation before the cache lookup.
- **Fallback hides a provider outage.** If the deadline fires on 100% of queries, users still get results and nobody gets paged. Alert on the vector-skipped rate.

#### Follow-up question and quick answer

> **Follow-up:** Product wants vectors on every query because "semantic is the future". How do you decide the two-token bucket?
>
> **Quick answer:** By evidence per bucket. If the judged set and the A/B test show no gain for two-token queries, keyword-only wins on latency and cost. Revisit when the model or the content mix changes.

> 🔗 **Go deeper:** [The Matryoshka idea](#azure-embeddings/h-the-matryoshka-idea) · [Q72. Hedging search requests against a 900 ms tail](#perf-m02/h-q72-hedging-search-requests-against-a-900-ms-tail)

### Q258. Fourteen search engines across one banking group

> **Scenario.** A banking group runs 14 search deployments, including self-managed Elasticsearch and Solr clusters and several Azure AI Search services, owned by different business lines. Together they cost about four million a year, and three caused peak-hour outages last year, while each team claims its latency needs are unique. How do you assess consolidation onto fewer platforms, define performance and isolation tiers, and decide what stays separate for regulatory or latency reasons?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** different parts of the bank have each built their own search engine, on three different technologies. Together they cost a lot, three of them fell over at busy times last year, and every team says its needs are special. The job is to find out which needs really are special, put the rest on a few well-run platforms, and keep apart only what rules or physics require.

**The everyday analogy:** a city served by 14 private bus companies on overlapping routes, each with its own depot, mechanics and timetable. Three broke down in rush hour last year. A transport authority would merge most routes onto a few operators with shared depots, but keep the airport express and the secure cash van separate. Where the analogy breaks: buses on the same road don't slow each other much, but search workloads sharing one service compete for the same CPU and memory, so "sharing a depot" in search means real performance coupling.

#### Architectural answer

**1. Root cause / core challenge**

Fourteen deployments mean fourteen sets of peak headroom, upgrade cycles and on-call rotas. Each is sized for its own peak, so most capacity idles most of the time. The self-managed clusters also need scarce specialists; peak-hour outages in such estates usually trace to capacity, segment merges or upgrades handled by a team that touches them twice a year.

**Worked example (illustrative):** four million across 14 deployments averages about 285,000 each a year, but the useful number is cost per 1,000 queries at peak p95. In fragmented estates that figure often varies tenfold between deployments doing similar work. That spread, not the total, shows where consolidation pays.

"Unique latency needs" is a claim, so test it. Most search workloads fall into four or five archetypes: customer product or help search, internal document search with security trimming, retrieval for AI assistants, compliance and e-discovery search, and log or observability search.

**2. Production architectural fix**

1. **Profile every deployment (months 0 to 3).** One template: archetype, peak QPS, p95 and p99, index size, update rate and freshness, features used (facets, analysers, vectors, custom plugins), data classification and residency, owner, incidents, and cost per 1,000 queries.
2. **Choose target platforms by archetype.** Typically two:
   - **Managed Azure AI Search** for application, document and AI retrieval.
   - **The group's observability platform** for logs. Log search is a different workload and shouldn't share a product-search engine.
   Specialised self-managed clusters survive only with a funded case.
3. **Define tiers.**

| Tier | Example | Performance target | Isolation |
|---|---|---|---|
| Gold | Customer help, product search | p99 at most 250 ms (illustrative) | Own service, 3 or more replicas |
| Silver | Internal document search | p99 at most 800 ms | Shared service per business line |
| Bronze | Batch, e-discovery | Throughput, not latency | Shared, scheduled indexing |

   Learn's SLA needs two replicas for queries and three for queries plus indexing, so Gold gets three. A service shares its compute across its indexes, so **the isolation unit is the service**: Gold workloads never share one.
4. **Decide what stays separate.**
   - **Regulatory:** data that must stay in a jurisdiction gets a service in that region; information barriers (for example between research and trading) get separate services and identities, not separate indexes in one service; customer-managed key requirements follow the data.
   - **Latency:** anything needing single-digit milliseconds isn't a search workload; move it to a key-value store.
   - **Features:** custom Solr or Elasticsearch plugins stay until a rewrite is cheaper than running the cluster.
5. **Make teams prove "unique".** Each team replays its own query log against the target tier. If the tier meets its p99 and relevance bar, it migrates; if not, the exception is recorded with an owner and a review date.
6. **Govern and fund.** A search platform owner runs the shared services; the architecture board approves exceptions; FinOps charges back per service. Migration is funded centrally and repaid from the first year's savings.

**Rollout:** months 3 to 9, Silver workloads; months 9 to 18, Gold, each with a dual run and a relevance regression test; then decommission. Success measures: peak-hour incidents, p99 per tier, cost per 1,000 queries, and the number of platforms.

**3. Key trade-offs**

- **Dual running** raises cost for 6 to 12 months before savings arrive.
- **Relevance shifts.** Different analysers and scoring defaults change result order; judged test sets per workload are mandatory.
- **Shared services couple teams.** A bad indexing job in a Silver service slows its neighbours; set indexing windows and quotas.
- **Specialist skills** for self-managed engines fade, which makes the remaining exceptions riskier to run.

**Where this stops working:** if a few very large workloads dominate (a multi-terabyte e-discovery corpus, say), consolidation gives little because they need dedicated capacity anyway. Then standardise tooling, monitoring and tiers rather than the engine.

**Edge cases and exceptions:**

- **Security trimming at scale.** Document search filtering by thousands of group IDs per user can be the latency problem, not the engine. Learn recommends `search.in` for long value lists; test with real group sizes.
- **Licensing changes mid-programme.** A self-managed engine's licence or support terms can change. Keep the exit plan and its cost in the business case.
- **Outage history follows the team.** If peak-hour outages came from untested upgrades, a new platform alone won't fix them. Make load tests a migration gate.

#### Follow-up question and quick answer

> **Follow-up:** The markets division says its research search must stay on its own Elasticsearch cluster because of information barriers. Is that a platform reason or a service reason?
>
> **Quick answer:** A service reason. Information barriers need separate access boundaries, identities and audit, which a dedicated Azure AI Search service in the same platform provides. It argues against sharing a service, not against the platform standard.

> 🔗 **Go deeper:** [Q239. Self-managed search nodes saturate disk on segment merges](#perf-m05/h-q239-self-managed-search-nodes-saturate-disk-on-segment-merges) · [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)

### Q259. Reranking every query across 25 brands

> **Scenario.** A retail group's 25 brands share a search platform, and each brand switched on hybrid retrieval with cross-encoder reranking for every query. Search compute cost tripled in a year and p95 rose from 150 ms to 420 ms, while A/B tests show conversion gains on long, descriptive queries and none on brand or SKU queries. How do you set a group-wide policy on when to rerank, charge brands for retrieval cost, and prove the policy pays for itself?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** every brand turned on the most expensive kind of search for every shopper's query. It made searches nearly three times slower and three times dearer, but it only helps when shoppers describe what they want in words. When someone types a brand name or a product code, the expensive step adds cost and delay and sells nothing extra.

**The everyday analogy:** a hospital that sends every patient for an MRI scan, from the suspected stroke to the splinter. Waiting times triple and the budget empties, yet the splinter is treated exactly as before. Where the analogy breaks: a search router can decide in microseconds, from the shape of the query, which queries need the scan, and it can be checked by A/B test on every query class, which hospital triage can't.

#### Architectural answer

**1. Root cause / core challenge**

A cross-encoder reads the query and each candidate together, so its cost grows with queries × candidates × text length, and it runs **after** retrieval, in series. That explains both the cost and the 270 ms p95 rise. The value, though, is concentrated: long, descriptive queries ("waterproof hiking boots for wide feet") benefit; brand and SKU queries are already answered by exact matching.

**Worked example (illustrative cost split, keyword-only spend = 1.0):**

| Component | Today | With policy |
|---|---|---|
| Keyword retrieval | 1.0 | 1.0 |
| Vector retrieval | 0.5 | 0.5 |
| Reranking, all queries | 1.5 | 0.375 at 25% of queries |
| Total | 3.0 | about 1.9, a 38% saving |

If descriptive queries are 20% of traffic plus a 5% ambiguous band, the policy reranks 25%. Three-quarters of queries skip the reranker, so the group p95 falls towards hybrid-only latency, while descriptive queries keep their gain.

**2. Production architectural fix**

1. **Set a group policy, run by the retrieval platform as a shared query router.**
   - **No rerank:** SKU patterns (regex per brand), exact brand or product-line names (a dictionary), and queries of one or two tokens.
   - **Rerank:** four or more tokens, or natural-language phrasing.
   - **Middle band:** rerank only when the top retrieval scores are close (an ambiguity test); skip when the leader is clear.
   - **Depth:** rerank the top 20 to 50 candidates, not hundreds; measure where gains stop.
2. **Make it a default with evidence-based opt-outs.** A brand may rerank more, but only with an A/B result showing conversion gain for the extra classes, and it pays for the extra calls.
3. **Charge by retrieval class.** Publish a rate card per 1,000 searches: keyword, hybrid and reranked. Showback for one quarter, then chargeback. Brands see the cost of their choices; the platform team isn't the one saying no.
4. **Know the billing model of the reranker you use.** With Azure AI Search's semantic ranker, Learn says charges apply only to semantic queries with a non-empty search string, so routing cuts the bill directly. A self-hosted cross-encoder costs GPU-seconds; routing lets you shrink the GPU pool.
5. **Prove it pays.** Keep two holdouts: 5% of traffic always reranks and 5% never does; 90% gets the policy. Per query class, compare revenue per 1,000 searches and p95. The policy pays if, for each class it skips, the always-rerank holdout shows no significant gain, and if total revenue per 1,000 searches is at least equal while cost falls.
6. **Govern.** The FinOps forum reviews cost per 1,000 searches by brand quarterly; the search guild owns the router rules and their tests.

**3. Key trade-offs**

- **Misclassification.** A descriptive query that looks like a brand query ("nike shoes for flat feet") loses reranking. Watch reformulation rates by class.
- **Holdouts cost money and revenue.** 10% of traffic outside the policy is the price of proof; shrink it once results are stable.
- **Chargeback friction.** Small brands may see a larger relative bill; cap it in the first year.
- **Router complexity.** Twenty-five brands' SKU formats and dictionaries need owners.

**Where this stops working:** if the catalogue or language makes most queries descriptive (for example a marketplace where shoppers write sentences), the policy skips little. Then the lever is a cheaper reranker: a smaller model, fewer candidates, or shorter inputs.

**Edge cases and exceptions:**

- **Zero-result rescue.** A SKU query that returns nothing may be a typo or a discontinued line. Rerank hybrid results in that case rather than showing an empty page.
- **Seasonal shift.** Gift season brings more descriptive queries ("present for a 10-year-old who likes science"), so the reranked share and the bill rise. Budget for it and re-check depth.
- **Policy drift per brand.** If each brand edits its own rules, the group loses comparability. Keep rules in one repository with tests and review.

#### Follow-up question and quick answer

> **Follow-up:** A brand director shows a 0.4% conversion gain from reranking everything. Do you let them?
>
> **Quick answer:** Yes, if they pay for it and the gain survives a split by query class. Usually the gain comes entirely from descriptive queries, which the policy already reranks, and the rest is cost with no return.

> 🔗 **Go deeper:** [Q774. Rerank depth, skips and payback](#sa-m16/h-q774-rerank-depth-skips-and-payback) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q260. Replicating a two-billion-vector index to five regions

> **Scenario.** A social network's content-recommendation retrieval runs on a 2-billion-vector index in one European region. Users in Asia and the Americas see 180 to 250 ms of extra latency on every recommendation call, and the ranking budget is 100 ms end to end. Full replicas in five regions would multiply index memory and rebuild cost by five, and some EU content is under residency rules. Do you replicate fully, replicate a popular subset, cache results or route regionally, and how do you justify the cost?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the system that picks videos and posts for each user lives in one European data centre. Users on other continents wait an extra fifth of a second or more per call, which already blows the whole time budget, so their recommendations are slow or fall back to something generic. Copying everything everywhere would cost five times as much and would break the rules on where some European content may be held.

**The everyday analogy:** a supermarket chain keeps every one of its two billion product lines in one central warehouse. Shops on other continents order from it each time a customer asks, and the customer waits. The sensible chain stocks the best sellers and local favourites in each shop and orders the long tail overnight. Where the analogy breaks: shoppers ask for the exact tin they want, while a recommendation request says "show me something good", so a shop that holds only popular items can still satisfy most requests well.

#### Architectural answer

**1. Root cause / core challenge**

The network alone breaks the budget: 180 to 250 ms of extra round trip against a 100 ms end-to-end budget. No tuning at the origin can fix that, so the retrieval for those users must happen near them.

**The memory arithmetic (illustrative 768 dimensions):**

| Format | Bytes per vector | One region | Five regions |
|---|---|---|---|
| float32 | 3,072 | about 6.1 TB | about 31 TB |
| int8 scalar quantization | 768 | about 1.5 TB | about 7.7 TB |
| Binary quantization | 96 | about 192 GB | about 960 GB |

Graph links for an HNSW-style index add more on top. Quantization makes full replicas affordable in memory, but not in rebuild and ingest work, and it doesn't solve residency.

Recommendation candidates are skewed: most retrievals return recent, popular or locally relevant items. If 10% of items supply 90% of retrieved candidates (illustrative; measure it from retrieval logs), a 200-million-vector regional subset covers most needs at a tenth of the size.

**2. Production architectural fix**

1. **Keep the full index in the EU,** with a second full copy for disaster recovery in another EU region.
2. **Serve a regional subset in each non-EU region.** Recent, popular and regionally relevant items, refreshed hourly, compressed with quantization and rescoring. Learn's Azure AI Search supports int8 and binary quantization with oversampling and rescoring, if that's the engine; self-managed engines have equivalents.
3. **Apply residency at export.** Items tagged EU-restricted never leave the EU, and neither do their vectors. Treat embeddings as the content they were derived from unless legal advice says otherwise.
4. **Precompute candidates nearline.** For active users, a job in the EU computes candidate lists every few minutes from the full index and ships IDs and scores to a regional cache. The regional ranking service merges cached candidates with fresh subset results.
5. **Reach the long tail asynchronously.** When the subset looks thin for a user, the regional service fires an async request to the EU and uses the results in the next refresh or scroll, never on the critical path.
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

**Justifying the cost:**

- **Value of latency:** inject 200 ms into recommendation calls for a small EU cohort for two weeks and measure the engagement loss. That gives a value per millisecond that converts the Asian and American latency into money.
- **Recall:** offline, compare recall at k of subset plus cache against the full index on replayed requests; target, say, 97% (illustrative).
- **Cost per 1,000 recommendation calls** for each option: full replicas, subset plus cache, and today.

Product, data platform and the data protection officer decide together; the EA function publishes the retrieval tiering standard (global full tier, regional subset tier, edge cache) so other teams reuse it.

**3. Key trade-offs**

| Option | Latency | Cost | Residency |
|---|---|---|---|
| Full replicas | Best | Five times memory and ingest | Breaks unless filtered |
| Regional subset | Good | About a tenth per region | Filter at export |
| Nearline candidates | Best for active users | Compute in the EU | IDs only leave |
| Route all to EU | Fails the budget | Lowest | Simplest |

**Where this stops working:** when content goes viral within minutes, an hourly subset misses it exactly when it matters. Add a streaming path that pushes trending items to regional subsets in near real time, or the subset loses to the cache's staleness.

**Edge cases and exceptions:**

- **Cold-start users.** New users have no precomputed candidates, so they depend on the subset alone. Seed them from regional trending lists.
- **Residency tags change.** An item reclassified as EU-restricted must be deleted from every regional subset. Make deletes a priority stream with a measured removal time, not the next hourly export.
- **Model upgrades.** A new embedding model means re-embedding 2 billion items and rebuilding every regional subset in step. Run old and new indexes side by side and switch per region.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't you just cache recommendation responses at the edge?
>
> **Quick answer:** Responses are personal, so edge caching keyed on the user barely hits. Caching per-user candidate lists in the region works because a short delay is acceptable for recommendations; the ranking step still runs fresh, near the user.

> 🔗 **Go deeper:** [7. Storage maths, compression and quantization](#azure-embeddings/h-7-storage-maths-compression-and-quantization) · [Q760. Vector quota at 70 percent of the catalogue](#sa-m16/h-q760-vector-quota-at-70-percent-of-the-catalogue)

> **Mini-challenge:** *(Enterprise Architect)* A social network's shared search platform serves 12 apps on Azure AI Search S1, peaking at 800 queries a second. Every app wants the semantic ranker on every query, at about 300 ms per rerank (illustrative). S1 allows 3 concurrent semantic requests per search unit. A/B tests show gains only on queries of three or more words, about 25% of traffic; the rest are handles, hashtags and names. What does "rerank everything" need, and what policy do you set?

<details><summary>Answer</summary>

Little's law: 800 × 0.3 s = **240 concurrent reranks**, so 240 ÷ 3 = **80 search units**. That is more than twice S1's 36-SU maximum, so "rerank everything" can't run on one service at all ([Q253](#perf-m05/h-q253-search-units-for-an-eightfold-sale-query-peak), [Q256](#perf-m05/h-q256-semantic-ranker-queue-rejects-month-end-help-queries)).

Rerank only the 25% that gains: 200 × 0.3 = 60 concurrent, or 20 SU. A Standard service caps at 12 replicas, so that means something like 12 replicas × 2 partitions = 24 SU, 72 slots and 20% headroom. Handles and hashtags go keyword-only ([Q257](#perf-m05/h-q257-query-embedding-call-doubles-search-latency)), and caching popular reranked results adds more margin.

Make it a group policy run by a shared query router ([Q259](#perf-m05/h-q259-reranking-every-query-across-25-brands)). Publish a rate card per 1,000 searches (keyword, hybrid, reranked), with showback, then chargeback. Apps that want more reranking show an A/B gain and pay for it. Keep 5% always-rerank and 5% never-rerank holdouts to prove the policy keeps paying.

</details>

## Check your understanding

1. **What saturates first when flash-sale order inserts on Azure SQL plateau at 1,800 a second, each writing about 14 KB of log, while CPU sits at 55%?**

<details><summary>Answer</summary>

Log throughput. 1,800 × 14 KB is about 24.6 MiB a second, and General Purpose governs log rate at 4.5 MiB/s per vCore, so a 6-vCore database stops at 27 MiB/s. Prove it with `avg_log_write_percent` near 100%. `LOG_RATE_GOVERNOR` waits mean the governance cap, and `WRITELOG` alone means commit latency. Every nonclustered index adds log per insert, so report-only indexes are the lever. See [Q210](#perf-m05/h-q210-twenty-three-indexes-cap-flash-sale-order-inserts).

</details>

2. **What saturates first when a .NET cart API logs thousands of Redis timeouts but Redis server latency stays under 1 ms?**

<details><summary>Answer</summary>

The client's thread pool. Synchronous calls to a tax provider park threads: 500 requests a second × 200 ms is 100 blocked threads (illustrative). Above the minimum, the pool adds about one thread per 500 ms, so growing from 4 to 100 takes about 48 seconds, and Redis completions queue behind. The timeout message shows Busy far above Min and a large `in:` value. Make the tax call async before buying a bigger cache. See [Q221](#perf-m05/h-q221-redis-timeouts-that-are-really-thread-pool-starvation).

</details>

3. **What happens if a Go WebSocket gateway in a 6 GiB container runs with default GC settings and a reconnect storm doubles its live heap from 2.5 GiB to 5 GiB?**

<details><summary>Answer</summary>

With `GOGC` at 100, the heap target is about twice the live heap, so 10 GiB. Without `GOMEMLIMIT`, the runtime doesn't know about the 6 GiB limit, and the kernel kills the pod. Its 400,000 clients then reconnect to neighbours that were already near their limit, and the failure cascades. Set `GOMEMLIMIT` at about 90% of the limit, and cap connections and handshake rate per pod. The limit alone just makes GC thrash. See [Q229](#perf-m05/h-q229-chat-gateway-in-go-oomkilled-at-reconnect-peaks).

</details>

4. **What happens to Burstable fraud-scoring pods whose memory use is well above their requests when a node comes under memory pressure?**

<details><summary>Answer</summary>

They go first. The kubelet doesn't rank by QoS class. It evicts pods whose usage exceeds their requests first, ordered by priority and then by how far over they are. The fraud pods' own under-requests made them targets. Making everything Guaranteed costs about 35% more nodes. Right-sizing critical requests to real p99 use and adding a `PriorityClass` moves them to the "evicted last" group far more cheaply. See [Q247](#perf-m05/h-q247-burstable-fraud-pods-evicted-at-payday-peak).

</details>

5. **A payment journal is capped at about 3,300 transactions a second by one fsync per transaction at 0.3 ms. Would you acknowledge before flushing, or use group commit? Why?**

<details><summary>Answer</summary>

Group commit. The writer flushes everything that arrived during the previous flush, then acknowledges it all. At 9,000 a second, about 2.7 transactions arrive per 0.3 ms flush, so batches of about three triple throughput for about 0.15 ms more latency. Durability is unchanged. Acknowledging before the flush loses acknowledged payments on a crash. If one writer still isn't enough, shard the journal. See [Q242](#perf-m05/h-q242-per-transaction-fsync-caps-the-payment-journal).

</details>

6. **A query-embedding call adds 450 ms at p99 to search. Would you embed queries asynchronously, or cache embeddings and route short queries to keyword search? Why?**

<details><summary>Answer</summary>

Cache and route. You can embed documents asynchronously, but you need a query's vector before you can search with it. Send handles, hashtags and one-word queries keyword-only, since vectors barely help them. Cache embeddings keyed on model version, dimensions and normalised text, because they never change. Start the keyword leg at once and wait for the vector only up to a deadline. Check relevance by query length before and after. See [Q257](#perf-m05/h-q257-query-embedding-call-doubles-search-latency).

</details>

7. **A client opens a new connection for each of 6,000 calls a second to one endpoint through a NAT gateway with one public IP. Ports closed with FIN are held for 65 seconds. How many ports does it need, and how many would pooling need at 60 ms a call?**

<details><summary>Answer</summary>

6,000 × 65 is about 390,000 ports, nearly eight times the 50,000 concurrent connections one IP supports to a single destination. One IP sustains only about 770 new connections a second. With pooling, Little's law gives 6,000 × 0.06 s = **360 connections**, under 1% of the budget, with no hold-down churn. Learn says the timers may change, so treat them as approximate. See [Q218](#perf-m05/h-q218-card-scheme-calls-exhaust-snat-ports-to-one-endpoint).

</details>

8. **A feed page makes 151 sequential queries of about 0.6 ms each. If each has a 1% chance of landing in its own tail, how many pages hit at least one slow query, and what does batching to 4 queries change?**

<details><summary>Answer</summary>

1 − 0.99^151 ≈ 1 − 0.22 = **78% of pages**, assuming the queries are independent, plus a serial floor of 151 × 0.6 ≈ 91 ms. Batched into 4 queries, 1 − 0.99^4 ≈ **3.9%** of pages hit a tail event, and the floor drops to about 2.4 ms. Each batched query returns more rows, so measure the real p99, but the odds and the floor both collapse. See [Q211](#perf-m05/h-q211-feed-page-issues-151-queries-per-render).

</details>

> **Module 5 is complete.** The answers continue in [Module 6 answers](#perf-m06).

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
