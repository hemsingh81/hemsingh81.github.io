---
title: Module 12 answers · Azure SQL and SQL Server at Scale (Q551–Q600)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full architectural answers to the Module 12 scenarios on Azure SQL Database, SQL Managed Instance and SQL Server: service tiers, elastic pools and serverless, Hyperscale and named replicas, Query Store and plan stability, indexes, statistics and tempdb, locking, version stores and partitioning, and Always On, failover groups and data-tier compliance, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 12 of the [Solution Architect Interview Encyclopedia](#sa-index-3). The questions treat Azure SQL Database, SQL Managed Instance and SQL Server as an engine to understand rather than a black box: service tiers, elastic pools and serverless; where Hyperscale keeps its pages; Query Store, parameter sniffing and plan stability; indexes, statistics and tempdb; locking, version stores and partitioning; and Always On, failover groups and data-tier compliance.

**All 50 answers are here: Q551–Q600.** The titles are also listed in [Index Part 3](#sa-index-3/h-module-12-relational-databases-azure-sql-sql-server-at-scale-q551-q600). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming), [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency), [Module 10 answers](#sa-m10) (.NET web APIs and data access) and [Module 11 answers](#sa-m11) (caching and distributed state).

Product behaviour, tiers, limits, versions and retirement dates were checked against Microsoft Learn in December 2026, and the pages relied on are listed under Sources. Where a scenario assumes something Learn does not confirm, the answer says so. Anything that could not be confirmed is marked "check the current docs", and T-SQL or C# snippets marked "shape only" show the idea rather than a tested script. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Platform choice, service tiers, elastic pools and serverless (Q551–Q559)

### Q551. Month-end grocery tenant swamps a 260-database pool

> **Scenario.** A loyalty-platform SaaS hosts 260 retailer databases in one vCore elastic pool. Every month-end, one grocery tenant's reconciliation reports drive the pool to 100% CPU and 180 other tenants see 30-second timeouts. How do you contain the noisy neighbour with per-database limits, pool design or tenant placement, and what does each option cost?

#### Architectural answer

**1. Root cause / core challenge**

A pool is a bet that only some databases are busy at once. Learn says so plainly: databases share CPU, memory, workers, `tempdb` and log throughput "on the assumption that only a subset" are active. The grocery tenant breaks the bet on a fixed date.

The pool almost certainly still has **max vCores per database equal to the pool size**. One database may then use every vCore, so its reports take the whole pool. Other tenants' queries queue for CPU and hit the default 30-second SqlClient command timeout. Two details shape every fix:

- The per-database min and max apply to **all** databases in the pool. Learn states that you can't set them per database.
- They are expressed in vCores but scale data IO, log IO, memory and workers proportionally. `tempdb` stays shared across the pool.

How to prove it, from `master`:

```sql
-- sys.resource_stats: 5-minute rows, kept about two weeks.
-- avg_cpu_percent is relative to the per-database max; convert to vCores.
DECLARE @dbMax decimal(5,2) = 24;   -- illustrative pool and per-db max
SELECT TOP (10) database_name,
       MAX(avg_cpu_percent) * @dbMax / 100 AS peak_vcores,
       AVG(avg_cpu_percent) * @dbMax / 100 AS avg_vcores
FROM sys.resource_stats
WHERE start_time >= DATEADD(day, -3, SYSUTCDATETIME())
GROUP BY database_name
ORDER BY peak_vcores DESC;
```

Pair it with `sys.elastic_pool_resource_stats` for the pool line, and with Query Store in the grocery database for the top CPU queries.

**2. Production architectural fix**

1. **Mitigate this month-end.** Cap the per-database max. In an illustrative 24-vCore pool, a max of 6 keeps at least 18 vCores for everyone else. The reports run longer, but nobody times out.

```bash
# Shape only — check the current docs. Applies to every database in the pool.
az sql elastic-pool update -g rg-loyalty -s sql-loyalty-01 -n pool-retail \
  --db-max-capacity 6 --db-min-capacity 0
```

2. **Tune before you buy.** The reconciliation reports are predictable. Query Store usually shows a few scans that a columnstore index, a pre-aggregated table refreshed nightly or a narrower date range would remove.
3. **Move the tenant, but not while it is hot.** Learn warns that moving a busy database degrades both it and the pool. Move it mid-month to its own single database, or to a "large tenant" pool with a higher per-database max.
4. **Take reports off the primary.** General Purpose pools have no read scale-out. Options are a readable geo-replica of the tenant's single database, or Business Critical, whose read scale-out replica Learn describes as extra compute at no extra charge. Send reports there with `ApplicationIntent=ReadOnly`.
5. **Design pool tiers, not one pool.** Use a small-tenant pool with a low per-database max, a large-tenant pool with a higher one, and Learn's "quarantine" pool for new tenants until one business cycle shows their profile.
6. **Guardrails.** Alert when pool CPU passes 70% and workers pass 80% (Learn's recommended averages). Run a monthly job that ranks each tenant's peak vCores and flags any tenant above an agreed share of its pool.

**3. Key trade-offs** (costs in capacity terms; prices vary by region)

| Option | Capacity cost | Hidden cost |
|---|---|---|
| Per-database max of 6 | None | Caps every tenant's burst, not just grocery |
| Min vCores per database | Impossible here: even 0.25 × 260 = 65 vCores, more than the pool | Learn: a min above 0 limits how many databases fit |
| Own single database, 8 vCores (illustrative) | +8 dedicated vCores, partly offset by shrinking the pool | Another resource to patch, monitor and price |
| Readable replica for reports | A second full database of compute | Replica lag; reports read slightly old data |
| Scheduled scale-up for 3 days | Double the pool for about 10% of the month, billed hourly | A brief failover on each scale; needs headroom to run |

Price the isolation into the contract: a "large tenant" tier pays for its own database.

#### Follow-up question and quick answer

> **Follow-up:** Can't you just give the grocery tenant a higher cap and everyone else a lower one?
>
> **Quick answer:** Not in one pool. Learn says per-database min and max apply to all databases in the pool and can't be customised per database. Differentiation comes from placement: separate pools with different per-database settings, or standalone databases.

> 🔗 **Go deeper:** [Q242. One tenant's import starves 2,000 small tenants](#sa-m05/h-q242-one-tenant-s-import-starves-2-000-small-tenants) · [Azure SQL: replicas for reads, failover for safety](#sd-replication-sharding/h-azure-sql-replicas-for-reads-failover-for-safety) · [Azure SQL Database](#azs-databases/h-azure-sql-database)

### Q552. One school's blocking chain exhausts pool workers

> **Scenario.** An education SaaS's elastic pool rejects requests with worker-limit errors at 9 a.m. while pool CPU sits at 35%. One school's timetable job holds a lock for four minutes and 900 of its requests queue behind it. Why did one tenant's blocking chain take out the whole pool, and how do you design it out?

#### Architectural answer

**1. Root cause / core challenge**

A blocked request still holds a worker thread while it waits for the lock. It burns no CPU, so CPU sits at 35% while workers run out. Learn names this case directly: workers "pile up due to longer running queries, large blocking chains, or excessive query parallelism".

Workers are governed at two levels:

- **Per database:** on standard-series (Gen5), Learn gives 100 workers per vCore of the per-database max. A pooled database inherits the single-database limit for that size.
- **Per pool:** for example, 840 workers for an 8-vCore General Purpose pool.

With the per-database max left equal to the pool size (8 vCores), one school may hold 800 of the pool's 840 workers. The 900 queued requests take all 800. The school gets error 10928 ("Resource ID 1", the database worker limit). Every other tenant shares the last 40 workers, so a normal 9 a.m. burst gets error 10936, the pool limit. Learn notes the "request limit" wording is historical: it counts workers, and a parallel plan uses several.

Why didn't RCSI help? It is on by default in Azure SQL Database, and optimized locking is always on. But both only stop readers blocking writers. Writer-to-writer conflicts on the same rows still block. Learn also lists hints such as `UPDLOCK` and `HOLDLOCK`, and stricter isolation levels, as cases where lock after qualification isn't used. `TransactionScope` defaults to Serializable, so check for it.

```mermaid
flowchart LR
    J["Timetable job<br/>4-minute transaction"] --> L["Locked rows"]
    L --> Q["900 blocked requests<br/>each holds a worker"]
    Q --> D["School DB: 800 of 800 workers<br/>error 10928"]
    D --> P["Pool: 800 of 840 workers"]
    P --> O["Other schools share 40 workers<br/>error 10936"]
```

How to prove it:

- Compare `max_worker_percent` in `sys.elastic_pool_resource_stats` with each database's row in `sys.dm_db_resource_stats`.
- Run Learn's head-blocker query, joining `sys.dm_exec_requests.blocking_session_id` to `sys.dm_exec_sessions`. When workers are exhausted, connect with the Dedicated Admin Connection, which Learn says still works.

**2. Production architectural fix**

1. **Mitigate.** Find the head blocker and, after checking with the school, `KILL` it. Accelerated database recovery keeps the rollback short.
2. **Cap the blast radius.** Set the per-database max to 2 vCores. Each school is then capped at 200 workers, and the other schools keep at least 640. The cap applies to every database and also limits CPU, so check that no school's peak needs more.
3. **Fix the job.** Rewrite the timetable build as short transactions: build into a staging table outside any transaction, then apply it in key-ordered batches of a few hundred rows, committing each batch. No lock lives longer than a second or two.
4. **Fail fast instead of queueing.** Give interactive paths `SET LOCK_TIMEOUT` (for example 5,000 ms, illustrative) and `SET XACT_ABORT ON`. A blocked request returns error 1222 and frees its worker. Avoid locking hints, and set the isolation level explicitly on any `TransactionScope`.
5. **Bulkhead per tenant in the app.** Limit each tenant to N concurrent database calls (a semaphore keyed by tenant), so a blocked school can never queue 900 requests.

```csharp
// Shape only. One gate per tenant; excess requests fail fast with 429.
static readonly ConcurrentDictionary<string, SemaphoreSlim> Gates = new();
var gate = Gates.GetOrAdd(tenantId, _ => new SemaphoreSlim(40));
if (!await gate.WaitAsync(TimeSpan.FromMilliseconds(200), ct))
    return Results.StatusCode(429);
try { return await handler(ct); } finally { gate.Release(); }
```

6. **Guardrails.** Alert when any database's workers pass 80%, and when the pool's do, because Learn says spikes to 100% fail connections. Log blocking chains longer than 30 seconds, and schedule heavy jobs outside the 9 a.m. login peak.

**3. Key trade-offs**

- **Per-database max of 2:** contains workers, but also caps CPU for every tenant's legitimate bursts.
- **Lock timeouts:** users see fast errors instead of hangs, so the app must retry the whole transaction.
- **Batched job:** readers may briefly see a half-applied timetable. Publish a version flag when the last batch commits.
- **Tenant bulkhead:** extra app code. It protects the pool even from failures you haven't predicted.
- **Scaling the pool:** raises the worker ceiling but only delays exhaustion, because a four-minute lock outlasts any pool size.

#### Follow-up question and quick answer

> **Follow-up:** Would lowering MAXDOP help here?
>
> **Quick answer:** Only at the margin. Learn notes that parallel plans use several workers per request, so MAXDOP 1 makes worker counts track request counts. But these 900 requests are blocked, not parallel, so the real fixes are shorter locks and per-tenant concurrency limits.

> 🔗 **Go deeper:** [1. The blocking chain, head blocker first](#db-concurrency/h-1-the-blocking-chain-head-blocker-first) · [Optimized locking: TID locking and lock after qualification](#db-concurrency/h-optimized-locking-tid-locking-and-lock-after-qualification) · [Q241. Bulkheads between PDF exports and dashboards](#sa-m05/h-q241-bulkheads-between-pdf-exports-and-dashboards)

### Q553. Serverless saving versus the morning resume outage

> **Scenario.** A county council moved its planning portal to a serverless General Purpose database, but the bill barely fell because a monitoring agent logs in every five minutes. Once the agent was silenced, the first residents each morning hit connection failures for nearly a minute. How do you keep the saving without the morning outage?

#### Architectural answer

**1. Root cause / core challenge**

These are two faces of one mechanism.

**Why the bill didn't fall.** Auto-pause needs zero sessions and zero user CPU for the whole auto-pause delay. The General Purpose minimum is 15 minutes and the default is 60. A login every five minutes resets that clock, so the database never paused. It was billed all night at its minimum compute: the larger of min vCores and min memory divided by 3 GB. The resume triggers go beyond logins: viewing auditing records, Query Store settings, vulnerability-assessment scans and changing tags all wake the database.

**Why mornings fail.** When paused, the first login triggers the resume and receives error **40613**, database unavailable. Learn puts resume latency at "generally about one minute". The app opens connections with no retry, or a retry budget shorter than a minute, so the first residents see errors until the database is online. After that the buffer pool is cold, so the first pages are slower too.

```mermaid
sequenceDiagram
    participant T as Timer function
    participant A as Portal app
    participant DB as Serverless DB
    Note over DB: Paused overnight, storage billed only
    T->>DB: Login at 07:30
    DB-->>T: Error 40613, resuming
    T->>DB: Retry with backoff
    DB-->>T: Online after about a minute
    T->>DB: Warm-up queries for hot pages
    A->>DB: First resident at 08:02
    DB-->>A: Normal response
```

How to prove it:

- The Azure Monitor activity log shows each Resume Databases operation, with the trigger in the `Caller` property.
- `app_cpu_billed` shows minimum-compute billing through the night.
- App logs show 40613 on `Open` in the first minute after 08:00.

**2. Production architectural fix**

1. **Make every connection survive a resume.** Use Microsoft.Data.SqlClient's configurable retry. Its built-in transient list includes 40613 and 4060. Give the budget about 90 seconds (illustrative) for connection opens at start-up and for background jobs. User requests keep a short budget and get a friendly "starting up" page.

```csharp
// Shape only — check the current docs. Retry provider for connection opens.
var opts = new SqlRetryLogicOption {
    NumberOfTries   = 8,                       // includes the first attempt
    DeltaTime       = TimeSpan.FromSeconds(2),
    MaxTimeInterval = TimeSpan.FromSeconds(20)
    // TransientErrors left null: built-in list includes 40613
};
var provider = SqlConfigurableRetryFactory.CreateExponentialRetryProvider(opts);
await using var conn = new SqlConnection(cs) { RetryLogicProvider = provider };
await conn.OpenAsync(ct);
```

2. **Resume before the residents arrive.** A timer-triggered function connects at 07:30 on working days, retries through the 40613, then runs a few queries that load the hot search tables into memory.
3. **Size the delay to the day.** Set the auto-pause delay so the database stays online through the working day's quiet gaps and pauses only overnight and at weekends. The longer delay costs minimum compute in the gaps. A mid-afternoon pause that a resident then wakes costs a minute of errors.
4. **Monitor without logging in.** Replace the agent's login probe with Azure Monitor platform metrics, Resource Health and the activity log. If a login-based check is mandatory, run it only during opening hours. Check the activity log `Caller` after each change.
5. **Know when to stop.** If the portal must answer instantly at 3 a.m., disable auto-pause (`--auto-pause-delay -1`) and keep a low min vCores, or move to provisioned compute.

**3. Key trade-offs**

| Option | Saving kept | Cost or risk |
|---|---|---|
| Retry only | All of it | The first resident waits up to a minute |
| 07:30 warm-up plus retry | Overnight and weekends | One more scheduled component to own |
| Longer auto-pause delay | Overnight only | Billed minimum compute through daytime gaps |
| Auto-pause disabled, low min vCores | Autoscaling only | Pays minimum compute 24/7 |
| Provisioned compute | None | Simplest. Learn says it suits workloads that can't tolerate resume delays |

Also check what else prevents pausing. Learn lists geo-replication, failover groups, long-term backup retention and a server DNS alias.

#### Follow-up question and quick answer

> **Follow-up:** Residents use the portal at weekends too, unpredictably. Does the warm-up still work?
>
> **Quick answer:** Not on its own. An unpredictable first visitor will always find the database paused, so retry with a friendly holding page carries the weekend. If weekend traffic is regular enough that the database rarely pauses anyway, serverless saves little and provisioned compute is simpler.

> 🔗 **Go deeper:** [Q64. Scale-to-zero cold start versus idle cost](#sa-m02/h-q64-scale-to-zero-cold-start-versus-idle-cost) · [8. .NET: explicit isolation and safe retries](#db-concurrency/h-8-net-explicit-isolation-and-safe-retries) · [Azure SQL Database](#azs-databases/h-azure-sql-database)

### Q554. Log write latency halves card-authorisation throughput

> **Scenario.** A payments processor moves its card-authorisation database from on-premises flash storage to Azure SQL General Purpose. Commit latency rises from 1 ms to 7 ms, WRITELOG dominates the waits, and peak throughput halves at 40% CPU. What is the root cause, and do you move to Business Critical or Hyperscale, or change the commit pattern?

#### Architectural answer

**1. Root cause / core challenge**

General Purpose uses the remote storage model: data and log files live in Azure Blob Storage, reached over the network. Learn's resource-limit tables give General Purpose a write IO latency of **5–7 ms**, compared with **1–2 ms** for Business Critical on local SSD and **1–4 ms** for Hyperscale. The 7 ms is not a fault: it is the tier working as documented.

A fully durable commit returns only after its log block is hardened, so every authorisation pays a log write. Throughput is bounded by commit latency, not CPU (Little's law). A session committing one authorisation at a time manages at most 1,000 / 7 ≈ 140 commits a second, against about 1,000 on flash. Group commit and concurrency recover some of that, but not all. That is why throughput halved while CPU idled at 40%.

Learn adds a second limit. With "small log I/O operations generated by frequent commits", the documented max log rate may not be reachable because of the IOPS limit on the underlying blob. Many tiny commits hit IOPS before they hit MiB/s.

How to prove it:

- `sys.dm_os_wait_stats`: WRITELOG average wait per task near 5–7 ms.
- `sys.dm_io_virtual_file_stats` for the log file: write stall per write in the same range, and a small average write size.
- `sys.dm_db_resource_stats`: `avg_log_write_percent` well below 100%, which shows latency is the limit, not the log rate governor.

**2. Production architectural fix**

1. **Decide on durability first.** Card authorisations must be durable before you approve. Delayed durability is out. Learn says it risks losing committed transactions on a crash or restart, and gives no durability guarantee on availability-group secondaries.
2. **Move to Business Critical for the latency.** Data and log sit on local SSD. Commits wait for the log to persist on enough secondary replicas, and Learn still lists 1–2 ms writes. Business Critical also gives higher log rates (for example 96 MiB/s at 8 vCores versus 36 MiB/s for General Purpose) and a free read scale-out replica for authorisation look-ups. Test with a copy under replayed load before cut-over.
3. **Consider Hyperscale only for other reasons.** Its log service writes to a landing zone on Azure Storage, at 1–4 ms. It gives 100 MiB/s on standard-series and 150 MiB/s on premium-series. Choose it for size (up to 128 TB) or log throughput, not for the lowest commit latency.
4. **Change the commit pattern anyway.** It cuts log IOs on any tier:
   - Remove autocommit chatter. One authorisation should be one transaction and one round trip, through a stored procedure.
   - Write audit and telemetry rows outside the authorisation transaction, through a queue.
   - For bulk side-flows such as settlement files, batch many rows per commit with a table-valued parameter.
5. **Guardrails.** Alert on WRITELOG average wait above 3 ms. Make a commit-latency SLO part of tier reviews.

```sql
-- Average WRITELOG wait since the counters last reset.
SELECT wait_type, waiting_tasks_count,
       wait_time_ms * 1.0 / NULLIF(waiting_tasks_count, 0) AS avg_ms
FROM sys.dm_os_wait_stats
WHERE wait_type = 'WRITELOG';
```

Next-gen General Purpose, with faster storage, is a SQL Managed Instance option, not an Azure SQL Database tier, so it isn't on the table here.

**3. Key trade-offs**

| Option | Latency | Cost and risk |
|---|---|---|
| Business Critical | 1–2 ms writes | Higher per-vCore rate (check pricing). Size is limited by local storage |
| Hyperscale | 1–4 ms writes | Scales to 128 TB with high log rate. Commit latency can exceed Business Critical's |
| Commit-pattern rework | Fewer log writes | Engineering time. Never batches across authorisations that need an answer each |
| Delayed durability | Fastest | Loses approved payments on failover. Not acceptable |

Choose General Purpose only if the authorisation path is reshaped to issue far fewer commits than authorisations, which card authorisation rarely allows.

#### Follow-up question and quick answer

> **Follow-up:** Business Critical waits for secondaries to harden the log. Why isn't it slower than General Purpose?
>
> **Quick answer:** It replicates to local SSDs over a fast in-datacentre network, which Learn still lists at 1–2 ms writes. General Purpose writes over the network to Blob Storage, at 5–7 ms. Measure both under your replayed workload before committing.

> 🔗 **Go deeper:** [Azure SQL deployment models: where the pages and the log actually live](#db-storage-internals/h-azure-sql-deployment-models-where-the-pages-and-the-log-actually-live) · [The transaction log: the ledger](#db-storage-internals/h-the-transaction-log-the-ledger) · [Choosing an Azure SQL deployment option](#db-cheatsheet/h-choosing-an-azure-sql-deployment-option)

### Q555. Pools, serverless or shared schema for 1,500 HR databases

> **Scenario.** An HR-software vendor runs 1,500 customer databases, 80% of them idle outside payroll week, in eDTU pools costing £38,000 a month. The options are vCore pools, per-database serverless, or consolidating small customers into one shared-schema database. Which mix do you choose, and what evidence sets the boundary between them?

#### Architectural answer

**1. Root cause / core challenge**

Pooling pays off when peaks don't coincide. Here they do: payroll week concentrates most of the 1,500 databases into the same few days. So the pools are sized for a payroll-week peak and sit idle for about three weeks a month. That is where the £38,000 goes.

Each option breaks the bill in a different way:

- **vCore pools:** still pay for the peak all month. They gain Azure Hybrid Benefit and reservations, and a General Purpose pool holds up to 500 databases, so at least three pools.
- **Per-database serverless:** pays storage only while paused, then per second while online. Its online time includes the auto-pause delay of 15 minutes or more after every burst. Azure Hybrid Benefit and reservations don't apply. Serverless databases can't join pools. Long-term backup retention, geo-replication and failover groups all prevent auto-pause, which matters for HR retention rules.
- **Shared schema:** lowest cost per tenant. But Learn notes there is no built-in per-tenant resource governance, and a single-tenant restore becomes a project.

The evidence is per-database behaviour, not averages.

**2. Production architectural fix**

1. **Collect 90 days of evidence.** `sys.resource_stats` keeps only about two weeks, so export metrics to Log Analytics first. For each database, compute:
   - **Online hours per month:** 5-minute intervals with any activity, plus the auto-pause delay after each one. A nightly job that logs in hourly keeps a database online all month.
   - **Peak vCores:** p95 in payroll week.
   - **Size, customisation and contract terms:** dedicated database, data residency and restore commitments.
2. **Size pools on the aligned sum.** Sum all candidates' demand per 5-minute interval, then take the p95 of that sum, not the sum of p95s. That figure is the real payroll-week pool size.
3. **Set the boundary with one comparison.** For each database, serverless costs its online vCore-seconds (never less than its minimum compute) plus storage. Its pool cost is its share of pool vCores. Put it in serverless when online hours are low: for example, a database online 40 hours a month (illustrative) against a 730-hour month.
4. **Default mix.**
   - **Large and steady tenants:** vCore pools with Azure Hybrid Benefit and reservations where licences allow. Keep pools to a few hundred databases, and separate a large-tenant pool.
   - **Bursty, mostly paused tenants without LTR or geo-replication:** serverless, with retry on 40613 and a pre-payroll warm-up.
   - **Tiny tenants:** the shared schema only where contracts allow co-location, with row-level security and the tenant ID leading every key. It is a product rebuild, so phase it last.
5. **Guardrails.** Re-run the classification monthly from the exported data. Alert on serverless databases that never pause (find the trigger in the activity log `Caller`) and on pools above 70% CPU during payroll week.

```sql
-- Online 5-minute intervals per database, last 14 days (run in master).
SELECT database_name,
       COUNT(*) * 5 / 60.0 AS active_hours,
       MAX(avg_cpu_percent) AS peak_cpu_pct
FROM sys.resource_stats
WHERE start_time >= DATEADD(day, -14, SYSUTCDATETIME())
  AND (avg_cpu_percent > 1 OR avg_log_write_percent > 1)
GROUP BY database_name
ORDER BY active_hours;
```

The 1% activity threshold is illustrative. Validate it against session counts.

**3. Key trade-offs**

| Option | Wins when | Costs |
|---|---|---|
| vCore pools | Peaks spread out, or many hours online | Pay for the aligned peak all month |
| Serverless per database | Few online hours, no LTR or geo-replication | Resume errors, no AHB or reservations, the per-database minimum bill |
| Shared schema | Thousands of tiny tenants | Isolation, per-tenant restore and noisy neighbours inside one database |

Also check whether payroll processing can be staggered across the week. Flattening the aligned peak shrinks every pool.

#### Follow-up question and quick answer

> **Follow-up:** A large customer's contract demands its own database, but its usage is tiny. Where does it go?
>
> **Quick answer:** A dedicated database satisfies the contract whether it is pooled or serverless. If it has no LTR or geo-replication, serverless is cheapest. Otherwise it goes into a small-tenant pool, and you price the contract term accordingly.

> 🔗 **Go deeper:** [Azure SQL sharding: the shard map](#sd-replication-sharding/h-azure-sql-sharding-the-shard-map) · [Q476. One query filter for tenant and soft delete leaks leavers](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers) · [Q461. Per-tenant connection strings fragment the pool](#sa-m10/h-q461-per-tenant-connection-strings-fragment-the-pool)

### Q556. DTU Premium to vCore sizing for IO-bound batches

> **Scenario.** An insurer's claims database has sat on a DTU Premium tier for six years. Finance wants it cheaper, and the DBA says DTU usage pegs at 95% only during IO-heavy batch windows. How do you translate DTU usage into a vCore sizing, and where do Azure Hybrid Benefit and reservations change the answer?

#### Architectural answer

**1. Root cause / core challenge**

A DTU is a blend. Learn defines DTU percentage as the highest of three numbers at that moment: `avg_cpu_percent`, `avg_data_io_percent` and `avg_log_write_percent`. "95% DTU during batch windows" therefore tells you one of the three hit its ceiling. It doesn't say which one, and the DBA says IO. If you size the vCore target from the DTU figure, you buy CPU to fix an IO limit.

Learn gives two methods:

- **Rule of thumb:** every 125 Premium DTUs need *at least* 1 vCore. For an illustrative P6 at 1,000 DTUs, that is 1,000 ÷ 125 = 8 vCores as a floor.
- **Mapping query:** run in the database, it reads `sys.dm_user_db_resource_governance`, the scheduler count and the job object. It returns the logical CPUs and memory per core that the DTU database actually gets, and the matching vCore count per hardware family.

Learn also warns that the query matches **CPU**. For the same hardware and vCore count, vCore IOPS and log throughput limits are often higher than DTU limits, so an IO-bound workload may need *fewer* vCores. The second trap is the tier. Learn maps Premium to Business Critical, which also runs on local SSD. Dropping to General Purpose moves the data to remote storage, so an IO-bound batch can get slower even with more cores.

How to prove it: split the 14 days of five-minute history in `sys.resource_stats` (query it in `master`) by component and by hour.

**2. Production architectural fix**

1. **Find the binding resource.**

```sql
-- Run in master. Shows which component drives DTU% in each hour.
SELECT DATEPART(hour, rs.start_time)  AS hour_utc,
       AVG(rs.avg_cpu_percent)        AS cpu,
       AVG(rs.avg_data_io_percent)    AS data_io,
       AVG(rs.avg_log_write_percent)  AS log_write,
       MAX(d.dtu)                     AS peak_dtu_percent
FROM sys.resource_stats AS rs
CROSS APPLY (SELECT MAX(v) FROM (VALUES (rs.avg_cpu_percent),
     (rs.avg_data_io_percent), (rs.avg_log_write_percent)) AS x(v)) AS d(dtu)
WHERE rs.database_name = N'claims'
GROUP BY DATEPART(hour, rs.start_time)
ORDER BY hour_utc;
```

2. **Get the CPU and memory baseline** from Learn's DTU-to-vCore mapping query. Keep total memory at least equal, because batch scans and large memory grants need it.
3. **Compare the IO and log limits, not just cores.** `sys.dm_user_db_resource_governance` exposes the real IOPS and log-rate limits (`primary_max_log_rate`, for example). Read them on the DTU database and on candidate vCore copies.
4. **Test, don't guess.** Learn allows a database copy from DTU to a vCore size with no special sequencing, as long as the target supports the source's size. Make two copies (for example Business Critical at the mapped size and one size down), convert a third copy to Hyperscale, replay the batch window on each, and compare elapsed time and per-component percentages.
5. **Tune the batch.** IO peaks often come from scans that a covering index would remove, which can save more than any tier choice.
6. **Apply the discounts last**, once the size is proven:
   - **Azure Hybrid Benefit** works only on the vCore model's provisioned tier: not DTU and not serverless. With Software Assurance, one Enterprise core covers one Business Critical vCore or four General Purpose vCores. Four Standard cores cover one Business Critical vCore.
   - **Hyperscale** has no SQL licence fee, so Hybrid Benefit doesn't apply to new Hyperscale databases.
   - **Reservations** are one or three years, vCore only (Learn: you can't reserve DTU databases). Size flexibility keeps the discount when you scale within the same tier and region.
7. **Guardrails.** Alert on CPU, data IO and log write separately, never on DTU%. Re-check after 30 days, before you buy the reservation.

The move works like a scale operation, with a short disconnect at the end. You can return to DTU later, except from Hyperscale.

**3. Key trade-offs**

| Target | Gain | Cost or risk |
|---|---|---|
| Business Critical, sized by IO | Same local-SSD behaviour as Premium; Hybrid Benefit and reservations apply | The licence component is the most expensive per vCore |
| General Purpose | Cheapest per vCore | Remote storage: the batch may slow down; test it before you choose |
| Hyperscale | No licence fee, independent read replicas | No Hybrid Benefit for new databases; one-way unless you reverse within 45 days |
| Three-year reservation | Deepest discount | Locks in tier and region; buy it only after the size has held steady |

#### Follow-up question and quick answer

> **Follow-up:** Daytime load is light. Why not put it on serverless?
>
> **Quick answer:** Serverless loses Hybrid Benefit, caps memory at 3 GB per max vCore, and allows 75% of the provisioned worker limit, per Learn. That hurts exactly the memory-hungry batch you are sizing for. Serverless fits idle, unpredictable databases. A claims system with daytime OLTP and a known nightly peak fits provisioned compute plus a reservation.

> 🔗 **Go deeper:** [Azure SQL deployment models: where the pages and the log actually live](#db-storage-internals/h-azure-sql-deployment-models-where-the-pages-and-the-log-actually-live) · [Resource pressure in Azure SQL Database](#db-storage-internals/h-1-resource-pressure-in-azure-sql-database) · [Azure SQL Database](#azs-databases/h-azure-sql-database)

### Q557. Choosing MI, SQL Database or VM for 60 databases

> **Scenario.** A manufacturer is moving 60 SQL Server databases that use SQL Agent jobs, cross-database queries, CLR and a linked server to an MES appliance; its half-finished Azure Data Studio assessment died with that tool's retirement. Do you target Azure SQL Database, SQL Managed Instance on next-gen General Purpose, or SQL Server on VMs, and why?

#### Architectural answer

**1. Root cause / core challenge**

The dependency inventory decides the target. Learn's feature comparison answers most of it:

| Dependency | Azure SQL Database | SQL Managed Instance |
|---|---|---|
| SQL Agent | No (use elastic jobs) | Yes. T-SQL, SSIS and replication steps only; command-shell steps aren't supported |
| Cross-database queries | No (elastic query, preview) | Yes, within the instance |
| CLR | No | Yes, but only `CREATE ASSEMBLY FROM BINARY`, with no file-system access |
| Linked servers | No | Only to SQL Server, SQL Database, SQL MI and Synapse SQL. Other RDBMS and files aren't supported |

So Azure SQL Database is out unless you rewrite four features. Managed Instance covers three of them. The fourth, the linked server to the MES appliance, is the real decision. If the appliance runs SQL Server, MI works. If it runs another engine or an ODBC-only source, MI cannot reach it. Learn lists other RDBMS as unsupported targets.

The assessment gap is real too. Azure Data Studio and its migration extension retired on 28 February 2026. The replacements are:

- the **Migrate SQL Server** feature in SSMS 22 or later, which compares SQL Database, MI and VMs with readiness, sizing and cost;
- the **Azure Migrate** appliance, for agentless discovery and assessment at scale;
- **readiness assessments in Azure Arc** for Arc-enabled SQL Server instances.

**2. Production architectural fix**

1. **Re-run the assessment** with Azure Migrate across all hosts, or with SSMS 22 per instance. Use Arc if the servers are already Arc-enabled. Treat "Ready with conditions" as work to do, not approval.
2. **Build your own blocker inventory**, because tools miss intent: which jobs shell out, and which assemblies touch files.

```sql
-- Per source instance. Shape only — check the current docs.
SELECT subsystem, COUNT(*) AS steps
FROM msdb.dbo.sysjobsteps GROUP BY subsystem;   -- CmdExec or PowerShell = rework

SELECT name, provider, data_source
FROM sys.servers WHERE is_linked = 1;           -- what the MES link really is

-- Per database
SELECT name, permission_set_desc
FROM sys.assemblies WHERE is_user_defined = 1;
SELECT DISTINCT referenced_server_name, referenced_database_name
FROM sys.sql_expression_dependencies
WHERE referenced_database_name IS NOT NULL;     -- cross-database and four-part names
```

3. **Default target: SQL Managed Instance on next-gen General Purpose.** Learn documents it as an upgrade of General Purpose. It stores data on Elastic SAN instead of page blobs, supports 500 databases and 32 TB per instance, and gives 6 MiB/s of log per vCore, up to 220 MiB/s. It includes 3 IOPS per GB, with more IOPS and memory adjustable separately. Billing and reservations are the same as General Purpose. The Azure SQL blog announced it as generally available in November 2025; check that it is available in your region.
4. **Place databases by query affinity.** Cross-database queries work only inside one instance. Group databases that join each other onto the same instance. Sixty fit in one instance, though you may split by plant.
5. **Rework the leftovers.** Convert CmdExec and PowerShell steps to Azure Automation or Functions. Re-test CLR assemblies that reach files or the network, and check the current docs for permission-set limits.
6. **Decide the MES link.**
   - If the appliance speaks SQL Server, keep the linked server on MI, over a VPN or ExpressRoute path.
   - If it doesn't, replace the link with an integration: Azure Data Factory with a self-hosted integration runtime, or the vendor's API.
   - If neither is possible in time, put only the MES-dependent database on **SQL Server on an Azure VM**, and move it later.
7. **Guardrail.** Make the inventory script a gate in the migration runbook.

**3. Key trade-offs**

| Target | Choose when | Cost |
|---|---|---|
| Azure SQL Database | You are willing to rewrite Agent jobs, CLR and cross-database code | Rewrite effort; the best platform features afterwards |
| MI on next-gen General Purpose | Most of the estate: instance-scoped features with PaaS operations | VNet injection, subnet planning, and the linked-server target limits |
| SQL Server on Azure VM | Non-SQL linked servers, shell-out jobs, or anything else MI blocks | You own patching, HA and backups |

A mixed estate, mostly MI plus one or two VMs, is normal. Putting all 60 on VMs buys VM operations for databases that didn't need them.

#### Follow-up question and quick answer

> **Follow-up:** The MES vendor says its appliance is Oracle underneath. What happens to the stored procedures that query it every five minutes?
>
> **Quick answer:** MI's linked servers and `OPENROWSET` can't target Oracle. Move the five-minute pull out of the database into Data Factory with a self-hosted integration runtime, landing into a staging table on MI. If the procedures need synchronous reads, keep that one database on a VM until the integration is rebuilt.

> 🔗 **Go deeper:** [Step 1: assess](#db-cloud-migrations/h-step-1-assess) · [Choosing the target: Hyperscale or Managed Instance?](#db-cloud-migrations/h-choosing-the-target-hyperscale-or-managed-instance) · [Azure SQL Managed Instance](#azs-databases/h-azure-sql-managed-instance)

### Q558. Re-planning a migration factory after DMS classic

> **Scenario.** A logistics group's 400-database migration factory was built on Azure DMS (classic) and the Azure Data Studio migration extension, both now retired, with 120 databases still to move. A stop-gap bacpac export of a 2 TB database ran for 30 hours and failed at 90%. How do you re-plan tooling and cut-over for the rest?

#### Architectural answer

**1. Root cause / core challenge**

Two separate failures share one symptom. **The tooling retired.** Azure DMS (classic) SQL Server scenarios retired on 15 March 2026. Azure Data Studio and its Azure SQL migration extension retired on 28 February 2026. The current Azure DMS runs from the portal, PowerShell and the Azure CLI. It supports offline migration to Azure SQL Database, and online or offline migration to SQL Managed Instance and SQL Server on Azure VMs.

**The stop-gap was the wrong tool for the size.** A bacpac is a logical export: schema plus row-by-row data through DacFx, rebuilt by an import at the other end. It is not a backup. Learn warns that import and export can need temporary disk of up to three times the database size. The service's import machines have 450 GB of local disk, and Learn recommends SqlPackage for anything over 150 GB. At 2 TB you also have no change capture: the export is a one-shot copy, so failing at 90% means starting again.

The fix is to move databases with the **log**, not with rows. Learn's migration-method table shows which log-based path each target supports.

```mermaid
flowchart TD
    S["Remaining database"] --> T{"Which target?"}
    T -->|"Managed Instance"| V{"SQL Server 2016 SP3 or later?"}
    V -->|"Yes"| L["Managed Instance link<br/>distributed AG, online"]
    V -->|"No"| R["Log Replay Service<br/>backups in Blob, continuous mode"]
    T -->|"Azure VM"| B["Backup to URL plus log restores<br/>or Azure DMS online"]
    T -->|"SQL Database"| D["Azure DMS offline<br/>or transactional replication"]
    L --> C["Short cut-over window"]
    R --> C
    B --> C
    D --> C
```

**2. Production architectural fix**

1. **Re-baseline the 120.** Run Azure Migrate discovery, or the SSMS 22 Migrate SQL Server assessment, and record version, size, target and downtime tolerance per database.
2. **Choose per target, as in the diagram:**
   - **To MI, SQL Server 2016 SP3 or later:** use the **Managed Instance link**. It seeds through a distributed availability group, keeps replicating, and Learn calls it the minimal-downtime option. It is the only true online path into Business Critical. It needs VPN or ExpressRoute to the VNet-local endpoint. It does not move logins or Agent jobs.
   - **To MI from older versions, or when you need control:** use **Log Replay Service**. Copy full, differential and log backups to Blob Storage, start LRS in continuous mode, then complete the cut-over. Learn's limits: one job runs at most 30 days, and backups should use `CHECKSUM`.
   - **To VMs:** use native backup to URL with log restores, or Azure DMS online.
   - **To Azure SQL Database:** Azure DMS is offline only. For the 2 TB database, use transactional replication with SQL Database as the subscriber, or ask whether it belongs on MI.
3. **Rebuild the factory automation** on Azure DMS PowerShell or CLI, the LRS cmdlets and link scripts. Track each database through seeded, in sync, rehearsed, cut over and decommissioned.
4. **Rehearse, then cut over in waves.** Each cut-over follows the same steps:
   - stop writes;
   - take the tail-log backup, or wait for the link lag to reach zero;
   - complete or fail over;
   - repoint DNS or connection strings;
   - run smoke tests and row-count checks.

   Script logins and Agent jobs, or better, move them to Entra logins as part of the cut-over.
5. **Rollback.** SQL Server 2022 and 2025 with a matching MI update policy support failback over the link. Older versions can't fail back, so keep the source read-only for an agreed window.
6. **Guardrail.** Ban bacpac for production moves above an agreed size; Learn's 150 GB SqlPackage threshold is a sensible marker.

**3. Key trade-offs**

| Path | Strength | Cost |
|---|---|---|
| MI link | Minimal downtime, any size that fits the target storage | Needs network to the VNet and SQL Server 2016 SP3 or later; no failback before SQL Server 2022 |
| Log Replay Service | Works from any source that produces native backups; a fully scriptable chain | 30-day job limit; staging in Blob Storage; GP is online, BC is not truly online |
| Azure DMS | Central orchestration and monitoring | Offline only into SQL Database |
| Transactional replication | Online into SQL Database | Needs primary keys; setup and monitoring overhead |

#### Follow-up question and quick answer

> **Follow-up:** The link seeds 2 TB over a 1 Gbps ExpressRoute shared with production. How do you stop it hurting the business day?
>
> **Quick answer:** At an illustrative 1 Gbps, 2 TB is roughly 2 × 8,000 ÷ 1 ≈ 16,000 seconds, about 4.5 hours of a saturated link. Schedule the seeding window overnight, or seed with LRS from a full backup and let log catch-up run during the day. Watch the link lag, and declare go/no-go only after a full business day stays in sync.

> 🔗 **Go deeper:** [The tools, with their hedges](#db-cloud-migrations/h-the-tools-with-their-hedges) · [Step 6: the cutover runbook](#db-cloud-migrations/h-step-6-the-cutover-runbook) · [Go/no-go criteria](#db-cloud-migrations/h-go-no-go-criteria)

### Q559. Shared SQL admin to Entra-only and just-in-time access

> **Scenario.** A clinic-scheduling SaaS keeps 900 tenant databases on 30 logical servers, and its support desk uses one shared SQL admin login stored in a wiki. A customer's security review asks who can read their data and how you would prove it. How do you move to Entra-only authentication, just-in-time access and auditable evidence?

#### Architectural answer

**1. Root cause / core challenge**

The honest answer today is "anyone who ever opened the wiki". The shared server admin login can read every database on its server. It has no MFA, it never expires, and every audit row carries the same `server_principal_name`. You cannot attribute an action to a person, so you cannot prove anything to the customer.

Rotating the password changes nothing structural. The fix has four parts:

- one identity per human;
- standing access replaced by time-bound elevation;
- SQL authentication switched off, so the old path is closed;
- evidence that can be filtered to one tenant's database.

Prove the current exposure first. If auditing is on, group the last 90 days of audit rows by principal, client IP and application name. The admin login spread across dozens of IPs and tools is the finding for the risk register.

**2. Production architectural fix**

1. **Contain.** Rotate the admin password on all 30 servers and delete the wiki page. Turn on server-level auditing to Log Analytics if it isn't on already, so the rest of the work is recorded.
2. **Set the Entra admin to a group, not a person**, for example "sql-platform-admins". Learn requires an Entra admin before Entra-only authentication can be enabled. Applications move to managed identities as contained users, as in [Q307](#sa-m07/h-q307-leaked-resource-key-to-entra-only-access). Keep the per-tenant pooling effects of [Q461](#sa-m10/h-q461-per-tenant-connection-strings-fragment-the-pool) in mind.
3. **Give support just-in-time access.** Create a "support-readers" group and make its membership *eligible* in **PIM for Groups**, which Learn names as able to govern Azure SQL access. Set the activation policy to require MFA, a justification that cites the ticket and tenant, approval for write roles, and a short maximum duration. In each tenant database, run `CREATE USER [support-readers] FROM EXTERNAL PROVIDER` and grant a narrow read role, never `db_owner`.
4. **Enable Entra-only authentication on each server.** Run `az sql server ad-only-auth enable --resource-group rg --name srv01`, then confirm with `SERVERPROPERTY('IsExternalAuthenticationOnly')`. Existing SQL logins stay in place but can no longer connect, so drop them afterwards. Assign the built-in policy *Azure SQL Database should have Azure Active Directory Only Authentication enabled* with **Deny**. Learn notes it enforces at creation and reports later changes as non-compliant. High-privilege roles such as Owner or Contributor, or SQL Security Manager, can switch the setting. SQL Server Contributor can't, which gives you separation of duties.
5. **Check what breaks first.** Learn lists elastic jobs, SQL Data Sync and `EXEC AS` for group members as unsupported under Entra-only in SQL Database. Move schema roll-outs to a pipeline that runs as a managed identity.
6. **Build the evidence per tenant.** Learn's audit fields include `server_principal_name_s`, `database_name_s`, `client_ip_s` and `application_name_s`. Learn also notes that failed Entra logins appear in Entra sign-in logs, not the SQL audit.

```kusto
// Shape only — check the current docs. Who touched one tenant's database.
AzureDiagnostics
| where Category == "SQLSecurityAuditEvents"
| where database_name_s == "tenant_0412"
| summarize first_seen = min(event_time_t), last_seen = max(event_time_t),
            events = count()
    by server_principal_name_s, application_name_s, client_ip_s
| order by last_seen desc
```

   Join this to the PIM activation history (who activated, when, and why) and the group membership list. That is the customer's answer: named people, time-boxed, with justification, and every statement logged.
7. **Guardrails.** Archive audits to immutable storage, run quarterly access reviews, and alert on any principal outside the approved groups and identities.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| One support group across all tenants | 1 group, simple PIM | The proof is "eligible for all, activated for one", backed by audit |
| One group per tenant | Hard isolation per customer | 900 groups to govern; too much for most SaaS teams |
| Server-level audit, all batches | Complete evidence | Volume across 900 databases; Learn suggests database-level or filtered audits for heavy OLTP |
| Approval on read activation | Strongest control | Slower support; reserve it for write roles |

#### Follow-up question and quick answer

> **Follow-up:** At 3 a.m. the on-call engineer needs access and the approver is asleep. What is your break-glass?
>
> **Quick answer:** Make read activation approval-free but MFA-bound for a small on-call group, and keep approval for write roles. For true emergencies, keep two monitored cloud-only break-glass Entra accounts in the admin group, with an alert on every sign-in. The SQL admin password is deliberately not a fallback: Entra-only blocks it.

> 🔗 **Go deeper:** [Azure SQL: contained users for each identity](#sec-managed-identity/h-2-azure-sql-contained-users-for-each-identity) · [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings) · [Scopes, app roles and groups: three different questions](#sec-entra-authz/h-scopes-app-roles-and-groups-three-different-questions)

## Hyperscale, read scale-out and named replicas (Q560–Q566)

### Q560. Hyperscale remote reads slow the nightly scan

> **Scenario.** A streaming service moves its 18 TB viewing-history database from Business Critical to Hyperscale to escape storage limits. Point lookups are fine, but the nightly recommendations scan now takes 5 hours, not 70 minutes, with IO waits on remote reads. What changed in where pages live, and do you redesign the job or the compute?

#### Architectural answer

**1. Root cause / core challenge**

First, a correction. Learn caps Business Critical in Azure SQL Database at 4 TB, so 18 TB never lived there. Read the scenario as a database that hit that ceiling, with history archived out, and then grew to 18 TB once Hyperscale removed the limit. The mechanism is the same either way.

**Where pages lived before.** On Business Critical, every page sits on super-fast local SSD next to the engine. A full scan is a local-disk read.

**Where pages live now.** Hyperscale compute keeps only a hot subset: the buffer pool in memory, plus the RBPEX local SSD cache. Learn says that cache is sized in proportion to the compute size. The full data set lives on **page servers**, each owning up to 128 GB with its own covering SSD cache. That means about 18 TB ÷ 128 GB ≈ 144 page servers. When a page isn't in memory or in RBPEX, the compute fetches it remotely at the right LSN. The `PAGEIOLATCH` wait then includes any page-server catch-up time plus the network transfer.

Point lookups touch the same hot pages every day, so they hit RBPEX. The nightly scan reads mostly cold pages, so nearly every page becomes a remote read.

Dashboard trap: in Hyperscale, `avg_data_io_percent` covers only local SSD and tempdb, not page-server IO.

```mermaid
flowchart LR
    subgraph bc["Business Critical"]
        E1["Engine"] --> SSD["Local SSD<br/>every page"]
    end
    subgraph hs["Hyperscale"]
        E2["Engine"] --> RB["Buffer pool and RBPEX<br/>hot subset only"]
        RB -->|"cache miss"| PS["Page servers<br/>128 GB slices"]
        PS --> ST["Storage Account"]
    end
```

How to prove it:

- Query Store and the execution DMVs record page-server reads per query.
- Actual plans show the `ActualPageServerReads` and `ActualPageServerReadAheads` attributes.
- `sys.dm_io_virtual_file_stats` separates local cache IO (`database_id` 0) from page-server IO.

```sql
-- Compare bytes, not counts: Learn notes local cache reads are counted as 8 KB IOs.
SELECT 'local RBPEX' AS source,
       SUM(num_of_bytes_read) / 1048576 AS mb_read
FROM sys.dm_io_virtual_file_stats(0, NULL)
UNION ALL
SELECT 'page servers', SUM(num_of_bytes_read) / 1048576
FROM sys.dm_io_virtual_file_stats(DB_ID(), NULL)
WHERE file_id <> 2;   -- file 2 is the log
```

The `RBPEX cache hit ratio` counter gives the same picture as a ratio.

**2. Production architectural fix**

Redesign the job first. Bigger compute alone cannot fix this: a cache that grows with compute size will never hold 18 TB.

1. **Mitigate tonight.** Move the job to a **named replica**: its own compute and cache, sized independently, with no competition from OLTP. Cold pages are still remote reads.
2. **Make the job incremental.** Recommendations rarely need six years of history every night. Partition viewing history by date, keep rolling daily or weekly aggregates per user and title, and have the nightly job read only new rows since a watermark. Recent pages are hot, so they are mostly in RBPEX already.
3. **Shrink what a full scan reads.** Learn lists columnstore as supported in Hyperscale. A clustered columnstore on the history table compresses heavily and skips row groups by date, so the occasional full rebuild reads far fewer pages.
4. **Or take analytics off the OLTP engine.** Mirror the database into Microsoft Fabric, which Learn lists for Azure SQL Database, and run the model features in Spark or a warehouse over columnar copies. Check the current mirroring docs for Hyperscale support and table limits first.
5. **Then size compute for what is left.** Once the hot working set is the last few days, choose a named replica big enough for its cache to hold that working set. Test it and read the hit ratio.
6. **Guardrails.** Alert on Query Store page-server reads per execution for the job's queries, and set a finish-time SLO.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Named replica | Isolation, independent size, no data copy | Extra compute bill; a cold scan is still remote |
| Incremental aggregates | Reads days, not years; hot pages | Schema and job redesign; a backfill path for model changes |
| Columnstore | Far fewer pages per scan | Slower singleton updates; needs a maintenance plan |
| Fabric mirroring | Analytics engine built for scans | Another platform, small replication lag, separate governance |
| Larger primary only | One click | Doesn't fit 18 TB in cache; pays for idle cores by day |

#### Follow-up question and quick answer

> **Follow-up:** Why not go back to Business Critical for the speed?
>
> **Quick answer:** At 18 TB you can't: Business Critical stops at 4 TB, and Learn allows reverse migration only to General Purpose, within 45 days. The real lesson is that Hyperscale makes cold-data scans a network problem. You design jobs to touch hot data, and you send true full scans to an engine built for them.

> 🔗 **Go deeper:** [Azure SQL deployment models: where the pages and the log actually live](#db-storage-internals/h-azure-sql-deployment-models-where-the-pages-and-the-log-actually-live) · [The buffer pool: the picking desk](#db-storage-internals/h-the-buffer-pool-the-picking-desk) · [Choosing the target: Hyperscale or Managed Instance?](#db-cloud-migrations/h-choosing-the-target-hyperscale-or-managed-instance)

### Q561. Log rate ceiling throttles a call-record loader

> **Scenario.** A telecom loads 3 billion call-detail records a day into Hyperscale. Since volumes doubled, the loader's throughput flatlines, log-governance waits climb, and a named replica used for fraud analytics falls 25 minutes behind. Which part of the Hyperscale architecture is the bottleneck, and how do you reshape ingestion?

#### Architectural answer

**1. Root cause / core challenge**

Hyperscale scales storage and reads out, not writes. Every change becomes log on the one primary compute replica, and log rate governance caps it at **100 MiB/s per database on standard-series hardware and 150 MiB/s on premium-series**.

The log service then feeds page servers, HA replicas, named replicas and long-term storage. If any of them falls behind, the log service **asks the primary to slow down**. A lagging HA or named replica shows up on the primary as `RBIO_RG_REPLICA` waits. So two ceilings stack up here:

- **The hard cap.** 3 billion rows a day is about 34,700 rows a second (3,000,000,000 ÷ 86,400). At about 1 KB of log per row, counting three nonclustered indexes and a commit per row (illustrative), that is about 35 MB/s on average and about 100 MB/s at a 3× peak. Before volumes doubled, the peak sat at half the cap.
- **The feedback loop.** The fraud replica caches exactly the recent records being inserted, so it must replay their log, while analytics eats its CPU. Redo falls behind, and the replica throttles the primary.

```mermaid
flowchart LR
    L["CDR loader"] --> P["Primary compute<br/>log capped at 100 or 150 MiB/s"]
    P --> LS["Log service"]
    LS --> PS["Page servers"]
    LS --> HA["HA replica"]
    LS --> NR["Fraud named replica<br/>CPU saturated"]
    LS --> LT["Long-term log storage"]
    NR -.->|"25 minutes behind"| LS
    LS -.->|"reduce log rate"| P
```

How to prove it:

- `LOG_RATE_GOVERNOR` waits mean you are hitting the cap. `RBIO_RG_*` waits mean a component is throttling you.
- `sys.dm_user_db_resource_governance` gives `primary_max_log_rate`. `avg_log_write_percent` in `sys.dm_db_resource_stats` sits near 100.
- `sys.dm_hs_database_log_rate(DB_ID())` names the component doing the throttling. A role of Replica plus growing catch-up bytes points at the fraud replica.

**2. Production architectural fix**

1. **Mitigate now.** Scale the fraud named replica to at least the primary's size, as Learn recommends for heavily writing primaries; primary users stay connected. On standard-series, consider premium-series for the 150 MiB/s cap (limited regions, no serverless).
2. **Cut log bytes per row.** This is the durable fix, because the cap won't move again.
   - **Land into a clustered columnstore in batches of at least 102,400 rows, ideally near 1,048,576.** They go straight into compressed rowgroups, and Learn says the log shrinks roughly in line with compression, without `TABLOCK`.
   - **Minimal logging is off the table.** Hyperscale requires the full recovery model. Columnstore's reduced logging still works under it.
   - **Drop per-row commits and spare B-tree indexes on the landing table.** Nonclustered B-trees get no logging optimisation.
   - **Transform in `tempdb`, which is minimally logged.** Only durable, final rows reach the user database.
   - **Partition by day and switch old partitions out** instead of running DELETEs, which generate log.
3. **Separate fraud detection from fraud analytics.** Score in-stream before the database, for example on Event Hubs. Keep the named replica for investigation queries, and give it an HA replica of its own.
4. **Guardrails.**
   - A heartbeat row written every second on the primary and read on the replica gives a true lag number to alert on, alongside `RBIO_RG_REPLICA` wait time.
   - Load-test at 2× today's volume before the next growth step.

```csharp
// Shape only — check the current docs (Microsoft.Data.SqlClient).
using var bulk = new SqlBulkCopy(conn, SqlBulkCopyOptions.Default, null)
{
    DestinationTableName = "cdr.CallDetail",   // clustered columnstore, partitioned by day
    BatchSize = 1_048_576,                      // >= 102,400 goes straight to compressed rowgroups
    BulkCopyTimeout = 0,
    EnableStreaming = true
};
await bulk.WriteToServerAsync(reader, ct);      // one commit per batch, not per row
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Columnstore landing table | Several times less log, fast scans | Point lookups and updates get slower, and compression costs CPU |
| Premium-series | 50% more log headroom | Limited regions, no serverless |
| Named replica at primary size | No more throttling, fresh fraud data | Compute billed again for every replica |

If the 2× growth repeats, one primary's log is the hard wall. Shard by region or day across separate databases.

#### Follow-up question and quick answer

> **Follow-up:** Why not put six loader shards into one Hyperscale elastic pool to multiply the log rate?
>
> **Quick answer:** The pool has its own log cap: 150 MiB/s per pool on premium-series, 125 MiB/s on other hardware. Six databases in one pool share it, so the ceiling barely moves. Separate single databases each get their own cap, at the price of cross-shard queries. See [Q15](#sa-m01/h-q15-capping-service-bus-fan-out-into-sql) for keeping writers below the cap.

> 🔗 **Go deeper:** [The transaction log: the ledger](#db-storage-internals/h-the-transaction-log-the-ledger) · [Azure SQL deployment models: where the pages and the log actually live](#db-storage-internals/h-azure-sql-deployment-models-where-the-pages-and-the-log-actually-live)

### Q562. Finance report blocks redo on the readable replica

> **Scenario.** A travel-booking platform routes dashboards to a Business Critical read-only replica with ApplicationIntent=ReadOnly. Every Sunday the replica's data goes stale by up to three hours, starting exactly when an online index rebuild runs on the primary while a long finance report runs on the replica. What is blocking what, and how do you fix it?

#### Architectural answer

**1. Root cause / core challenge**

In Business Critical, only one secondary serves `ApplicationIntent=ReadOnly` traffic at a time, so the dashboards and the finance report share one replica and one redo stream.

- **The rebuild isn't fully online.** Its final phase takes a schema modification (`Sch-M`) lock to swap the new index in and drop the old one.
- **The report holds a lock too.** Every query on the replica takes a schema stability (`Sch-S`) lock on the objects it reads, and holds it for as long as it runs.
- **Redo needs `Sch-M` on the replica**, the same lock the rebuild took on the primary, and the report's `Sch-S` blocks it. Redo applies log in order, so the stuck record holds back everything behind it, for every table. Every dashboard freezes at the moment of the swap until the report finishes: up to three hours.

```mermaid
sequenceDiagram
    participant F as Finance report
    participant R as Replica redo
    participant P as Primary
    participant D as Dashboards
    F->>R: Long SELECT holds Sch-S on Bookings
    P->>R: Rebuild final phase needs Sch-M
    Note over R: Redo waits behind the Sch-S lock
    P->>R: New bookings log piles up in the redo queue
    D->>R: Reads see data frozen at the swap
    F-->>R: Report ends, Sch-S released
    Note over R: Redo drains the backlog, dashboards catch up
```

The blocked replica is also a failover target, so failover would take longer, and the report's snapshot reads can delay version cleanup on the primary. Learn notes the platform could terminate such a query (error 1219 or 3947), so expect occasional report failures too.

How to prove it:

- On the replica, `redo_queue_size` climbs and `redo_rate` drops to zero in `sys.dm_database_replica_states` from the rebuild's final phase onwards.
- In `sys.dm_exec_requests`, the redo request is blocked by the report's session. SQL Server shows it as command `DB STARTUP`; check how your tier labels it.
- Query Store on the replica shows the report spanning the stale window.

**2. Production architectural fix**

1. **Mitigate.** Stop running the two together. Move the rebuild out of the report window, or start the report only after maintenance finishes.
2. **Question the rebuild.** Learn's guidance for Azure SQL is to maintain indexes only on demonstrated need; the usual "rebuild helped" effect is really the fresh statistics.
   - Prefer `REORGANIZE`, which holds no long-term object locks.
   - Or consider automatic index compaction, which compacts pages in the background with short page locks. Learn's "What's new" lists it as generally available in Azure SQL Database since September 2026; it acts only on pages changed after you enable it.
   - Statistics updates and schema changes also modify metadata, so schedule them away from long replica queries too.
3. **If you must rebuild, make it controllable.** Run it with `RESUMABLE = ON` and `MAX_DURATION`. Pause it before the final phase while a long replica query is running. `WAIT_AT_LOW_PRIORITY` doesn't help here: it manages lock waits on the primary and can't see readers on the replica.
4. **Give finance its own compute.** A geo-replica, even in the same region, brings its own readable replica; if its redo blocks, only finance suffers. Better still, make the report incremental: one day's partition per short query.
5. **Guardrails.**
   - Dashboards show "data as of" from a heartbeat row, with an alert past 5 minutes of lag (illustrative).
   - The maintenance job checks the replica for long-running sessions before any rebuild reaches its final phase.

```sql
-- Shape only — run on the readable replica; check column names for your tier.
SELECT DB_NAME(database_id) AS db, redo_queue_size, redo_rate,
       synchronization_state_desc
FROM sys.dm_database_replica_states
WHERE is_local = 1;

SELECT session_id, command, blocking_session_id, wait_type, wait_resource
FROM sys.dm_exec_requests
WHERE blocking_session_id <> 0;
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Stop routine rebuilds | Removes the trigger | You need evidence that page density doesn't hurt |
| Resumable rebuild with a pause gate | Rebuild stays possible | Orchestration logic, and DML is slower while the rebuild is paused |
| Geo-replica for finance | Isolates the blast radius | A second database to pay for, and its own lag |
| Chunked, incremental report | Short `Sch-S` locks, redo slips in between | Report rewrite and validation effort |

#### Follow-up question and quick answer

> **Follow-up:** Why not just set the finance session to READ UNCOMMITTED so it takes no locks?
>
> **Quick answer:** Reads on a readable replica always run under snapshot isolation, whatever the session asks for, and every query still takes `Sch-S` on the objects it touches. Isolation hints change row locking, not schema-stability locks. Only shorter queries, or a different replica, fix it.

> 🔗 **Go deeper:** [Concurrency, locking and deadlocks](#db-concurrency) · [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) · [Q241. Bulkheads between PDF exports and dashboards](#sa-m05/h-q241-bulkheads-between-pdf-exports-and-dashboards)

### Q563. Zero high-availability replicas on a Hyperscale leaderboard

> **Scenario.** To cut cost, a gaming company runs its Hyperscale leaderboard database with zero high-availability replicas, reasoning that compute is stateless and page servers hold the data. After a host failure the database is unavailable for several minutes, then slow for an hour. Where was the reasoning wrong, and how do you choose the replica count?

#### Architectural answer

**1. Root cause / core challenge**

The team was right about **durability** and wrong about **availability and performance**.

- **What they got right.** Committed data lives in the log service, page servers and Azure Storage, so losing the host lost nothing.
- **The outage.** With no HA replica, the platform must create a new primary from spare capacity: "a minute or two" per Learn, against seconds with an HA replica. Reconnects and retries stretched it further.
- **The slow hour.** Compute isn't stateless. It holds the buffer pool and the RBPEX cache, a local SSD cache of hot pages. RBPEX helps when the process restarts on the same node, but a new host starts with both caches cold. Until the working set is cached again, every miss is a remote page-server read, and each one shows up as `PAGEIOLATCH` waits. Leaderboards touch hot index pages on every request, so they feel it at once.
- **No zone redundancy either.** Hyperscale zone redundancy needs at least one HA replica plus zone- or geo-zone-redundant storage. And it can only be set when the database is created.

How to prove it:

- Resource Health and the activity log show the host event and the new replica's start time.
- The `RBPEX cache hit ratio` counter in `sys.dm_os_performance_counters` collapses, then climbs over the hour.
- Query Store's page-server read columns spike for the leaderboard queries, and `PAGEIOLATCH` waits dominate.

**2. Production architectural fix**

1. **Mitigate now.** Add one HA replica. Adding replicas doesn't drop connections on the primary. Each HA replica is billed at the primary's compute rate, with no extra storage cost. Arithmetic: 0 → 1 replica doubles the compute line, and only the compute line.
2. **Choose the count from three questions:**
   - **What RTO do you need for an unplanned compute loss?** Several minutes means 0 might be acceptable. Seconds means at least 1.
   - **Must performance be warm straight after failover?** On provisioned premium-series hardware, continuous priming keeps HA replicas' caches filled with the primary's hottest pages. It isn't available on serverless, and named replicas don't benefit.
   - **Do the HA replicas also carry read traffic?** `ApplicationIntent=ReadOnly` spreads reads across them, so plan N+1. If two replicas carry peak reads, losing one shouldn't overload the other.

   | Count | Fits |
   |---|---|
   | 0 | Dev, test, or batch you can rerun |
   | 1 | Production with a seconds-level RTO, and zone redundancy possible |
   | 2 | Zone-redundant production where HA replicas also serve reads |
   | 3–4 | Heavy read scale-out on HA replicas |

3. **Make it zone-redundant.** It can't be switched on in place. Create a zone-redundant copy (database copy, point-in-time restore or geo-replica) with at least one HA replica and ZRS backup storage, then cut over.
4. **Soften cold starts.** Serve top boards from Azure Managed Redis sorted sets (see [Q521](#sa-m11/h-q521-cold-cache-after-a-zonal-loss-floods-azure-sql)), run a warm-up job after any failover, and use SqlClient's configurable retry with jitter.
5. **Guardrails.**
   - Use Azure Policy or a deployment check to reject production Hyperscale databases with zero HA replicas.
   - Run a failover drill each quarter (the API allows one every 15 minutes), and time both the outage and the warm-up.

```bash
# Shape only — check the current docs for parameter names.
az sql db update -g rg-games -s sql-games -n leaderboard --ha-replicas 1

# Zone redundancy needs a new database: copy, then cut over.
az sql db copy -g rg-games -s sql-games -n leaderboard \
  --dest-name leaderboard-zr --zone-redundant true \
  --ha-replicas 1 --backup-storage-redundancy Zone
```

**3. Key trade-offs**

- **One HA replica** doubles compute cost. It buys seconds-level failover and makes zone redundancy possible.
- **Continuous priming** needs provisioned premium-series compute; serverless loses the warm standby.
- **A Redis front for reads** adds a cache to keep consistent, but turns a cold database from a user-facing outage into a back-end slowdown.
- **Zero replicas** stays defensible where minutes of outage and an hour of slowness cost less than the second compute bill. That is an explicit RTO decision, not "compute is stateless".

#### Follow-up question and quick answer

> **Follow-up:** Could a cheaper, smaller named replica act as the standby instead?
>
> **Quick answer:** No. Learn states that named replicas can't be failover targets for the primary. Only HA replicas, which always match the primary's size, can. A named replica stays readable while the primary is down, but writes still wait for a new primary.

> 🔗 **Go deeper:** [Azure SQL deployment models: where the pages and the log actually live](#db-storage-internals/h-azure-sql-deployment-models-where-the-pages-and-the-log-actually-live) · [The buffer pool: the picking desk](#db-storage-internals/h-the-buffer-pool-the-picking-desk) · [Q508. Reconnect storm after a maintenance failover](#sa-m11/h-q508-reconnect-storm-after-a-maintenance-failover)

### Q564. Named replicas or Fabric mirroring per team

> **Scenario.** A challenger bank wants six analytics teams off its 9 TB core-ledger primary. One proposal gives each team its own Hyperscale named replica, sized and secured separately; another mirrors the database into Microsoft Fabric. Which do you choose, team by team, and how do freshness, isolation and cost compare?

#### Architectural answer

**1. Root cause / core challenge**

The two options move different things.

**A named replica moves compute, not data.** It reads the same page servers as the primary, so it needs no copy.

- **Freshness.** It replays the log, so freshness is typically tens of milliseconds for small transactions. There is no upper bound.
- **Sizing.** Each replica has its own service objective. You can have up to 30, in the primary's region.
- **Isolation.** On its own logical server, logins created only there isolate access.

Two limits matter for a bank:

- **Same database everywhere.** Every team gets the same schema, indexes, users, row-level security and permissions; indexes can only be added on the primary.
- **A starved replica slows the primary.** A replica that can't keep up with log apply asks the primary to cut its log rate, so one under-sized analytics replica could slow ledger writes.

**Fabric mirroring moves data.** It replicates into OneLake as Delta tables, publishing changes as often as every 15 seconds ("near real time").

- **Cost.** Replication compute is free, and mirroring storage is free up to 1 TB per capacity unit. Queries consume your Fabric capacity.
- **Load on the ledger.** It mirrors only from the writable primary, whose CPU and IOPS carry the 9 TB snapshot.
- **Security doesn't follow the data.** Row-level security, object-level permissions and dynamic data masking are not propagated to OneLake.
- **Table limits.** It mirrors at most 1,000 tables. It can't mirror tables with clustered columnstore, Always Encrypted, temporal or ledger history, or a database with CDC enabled.

**2. Production architectural fix**

1. **Classify each team by need, not by org chart.** The teams below are illustrative.

   | Team | Need | Choice |
   |---|---|---|
   | Fraud operations | Seconds-fresh lookups, same schema | Named replica, sized at primary, one HA replica |
   | Customer-operations API | Point reads, steady load | Named replica, smaller size |
   | Finance reconciliation | Exact ledger semantics, RLS, month-end spikes | Named replica, scaled up at month-end |
   | Regulatory and risk | History joined with market data | Fabric mirror |
   | Executive BI | Dashboards over curated views | Fabric mirror with Direct Lake |
   | Data science | Spark, wide scans, features | Fabric mirror |

2. **Secure the named replicas per team.**
   - One logical server per team, in the primary's region. Create the database user and grants on the primary; create the Entra login only on that team's server and disable it on the primary's server.
3. **Rebuild security in Fabric before any data lands.**
   - Workspace roles plus RLS and object-level security on the SQL analytics endpoint; mirror only needed tables; masked views over personal data. Security signs off on the gap.
4. **Protect the primary.**
   - Run the 9 TB snapshot off-peak. Alert on `RBIO_RG_REPLICA` waits and at 70% CPU on any named replica (illustrative).
5. **Cost model (illustrative).** Primary at 32 vCores:
   - Six named replicas at 32 vCores = 192 extra vCores, six times the primary's compute.
   - The mix above: 32 + 16 + 16 (scaled to 32 at month-end) = about 64–80 extra vCores, plus one Fabric capacity sized for its query load.

```bash
# Shape only — check the current docs.
az sql db replica create -g rg-ledger -s sql-ledger-primary -n ledger \
  --secondary-type Named --partner-server sql-ledger-fraud \
  --partner-database ledger-fraud --service-objective HS_PRMS_32 \
  --ha-replicas 1
```

**3. Key trade-offs**

| Dimension | Named replica | Fabric mirror |
|---|---|---|
| Freshness | Typically tens of milliseconds, unbounded | Near real time, published as often as every 15 seconds |
| Isolation | Own compute and logins; can throttle primary writes | Fully separate compute; mirror reads load the primary |
| Security | Source RLS and permissions apply | RLS, object permissions and DDM not propagated |
| Schema freedom | None: primary's indexes only | Views, joins with other data, Spark |
| Cost | Full vCore rate per replica | Capacity for queries; replication free |

If the ledger uses features mirroring can't carry, named replicas or an ETL into a governed mart are the only options.

#### Follow-up question and quick answer

> **Follow-up:** The risk team wants extra indexes for its analytical queries. Does that change your choice?
>
> **Quick answer:** Yes. Indexes on a named replica must be created on the primary, which adds write and log cost to the ledger for a reporting need. Learn says only temporary tables can be created on a replica. That pushes risk firmly to the Fabric mirror, where it can model freely without touching the ledger.

> 🔗 **Go deeper:** [Fabric mirroring: zero-ETL replication](#de-oltp-ingestion/h-fabric-mirroring-zero-etl-replication) · [Q226. Monotonic reads across two lagging replicas](#sa-m05/h-q226-monotonic-reads-across-two-lagging-replicas) · [Reporting and analytics without hurting checkout](#services-data/h-reporting-and-analytics-without-hurting-checkout)

### Q565. Converting 40 DTU databases to Hyperscale

> **Scenario.** A publisher's finance team runs 40 databases on DTU tiers and wants to convert them all to Hyperscale so nobody worries about size again, using serverless compute to keep the bill flat. What do you need to know about the way back before converting, and how do you run the pilot?

#### Architectural answer

**1. Root cause / core challenge**

The way back is a narrow, time-boxed door. Learn's conditions for reverse migration:

- **Only converted databases.** It applies only to databases converted from another tier. Databases created in Hyperscale never qualify.
- **Only within 45 days** of the original conversion.
- **Only to General Purpose**, serverless or provisioned, with at least 2 vCores. Getting back to DTU is a second change after that.
- **Only from a single database**, not from inside a Hyperscale elastic pool.
- **No geo-replication and no named replicas** may exist, and the allocated size must fit the target.
- **It is a size-of-data move.** The source's log rate may be throttled while it runs, and the final cutover takes a few minutes.

**Backups are part of the way back.**

- **Old backups stay usable.** Pre-migration backups are kept for the source's retention period and restore to non-Hyperscale tiers.
- **Repeated moves cost you history.** After repeated moves, only the current and the immediately previous tier's backups remain.
- **After day 45 only data movement is left.** That means BACPAC (SSMS or SqlPackage only, up to 150 GB) or bulk copy and Azure Data Factory.

**"Serverless keeps the bill flat" is a hypothesis, not a fact.**

- **No GA auto-pause.** Hyperscale serverless bills per second for vCores and memory, with a floor at the configured minimum; auto-pause is a preview on Hyperscale. It runs only on standard-series hardware, for single databases.
- **The bill changes shape.** DTU prices bundle compute and included storage. Hyperscale bills compute per replica, allocated storage (from 10 GB, growing in 10 GB steps) and backup storage separately. Azure Hybrid Benefit isn't available for new Hyperscale databases.

**Conversion blockers.** Basic-tier databases can't convert directly, Premium databases must drop In-Memory OLTP objects first, and `DBCC CHECKDB` isn't supported (use `DBCC CHECKTABLE`).

**2. Production architectural fix**

1. **Inventory all 40.** Tier, size and growth, DTU profile (average, peak, idle hours), blockers, geo-replication and retention. If size was never the real problem, General Purpose serverless (auto-pause GA) or a vCore pool may beat Hyperscale.
2. **Pick 4–5 representative databases:** the largest, the busiest, the spikiest, the most idle, and one with odd features. Learn recommends proofs of concept on a copy, so copy each and convert the copy with manual cutover.
3. **Replay real work for 2–4 weeks.**
   - Run month-end jobs, reports and the ETL; compare Query Store durations and waits against DTU.
   - Record billed vCore-seconds, memory, allocated and backup storage, as a cost model in capacity units priced with the official calculator.
4. **Rehearse the way back on a copy.** Reverse-migrate it, time it, and confirm which backups remain restorable.
5. **Decide per database.** Each lands in one of four places:
   - Hyperscale serverless, for spiky and growing databases.
   - A Hyperscale elastic pool, for many steady ones; note it blocks direct reverse migration.
   - General Purpose.
   - Stay as they are.
6. **Convert in waves, with a gate.**
   - Use manual cutover. Once ready, you have 24 hours to cut over, and synchronous copy can raise write latency meanwhile.
   - Put a day-35 review on the calendar for each database.
   - Add named replicas, geo-replication or pool moves only after the review passes, because they close the door back.

```sql
-- Shape only — run in master; check SLO names for your region.
ALTER DATABASE [FinLedger2026]
  MODIFY (EDITION = 'Hyperscale', SERVICE_OBJECTIVE = 'HS_S_Gen5_4')
  WITH MANUAL_CUTOVER;

SELECT operation, state_desc, percent_complete, phase_desc, start_time
FROM sys.dm_operation_status
WHERE major_resource_id = 'FinLedger2026'
ORDER BY start_time DESC;            -- wait for phase_desc = WaitingForCutover

ALTER DATABASE [FinLedger2026] PERFORM_CUTOVER;
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| All 40 to Hyperscale serverless | No size ceiling short of 128 TB, simple story | Bill changes shape, auto-pause still a preview, 45-day exit |
| Hyperscale elastic pool | Shared compute for steady databases | No serverless, no direct reverse migration |
| General Purpose serverless | Auto-pause GA, easy way back to DTU | 4 TB maximum, remote-storage latency |
| Stay on DTU | Known bill | Size limits and DTU opacity remain |

#### Follow-up question and quick answer

> **Follow-up:** On day 50, one converted database is slower and dearer than on DTU. What now?
>
> **Quick answer:** Reverse migration has expired, so fix it in place first: right-size the compute, switch between serverless and provisioned, or tune the queries Query Store flags. If it truly must leave, plan a data-movement migration with downtime. That is exactly why the day-35 gate exists.

> 🔗 **Go deeper:** [Choosing the target: Hyperscale or Managed Instance?](#db-cloud-migrations/h-choosing-the-target-hyperscale-or-managed-instance) · [Go/no-go criteria](#db-cloud-migrations/h-go-no-go-criteria) · [Azure SQL Database](#azs-databases/h-azure-sql-database)

### Q566. Masked salaries inferred from a named replica

> **Scenario.** A payroll outsourcer gives a data-science contractor access to a Hyperscale named replica, with salary and bank-account columns protected by Dynamic Data Masking. Within a week the contractor has reconstructed exact salaries using range predicates. Why was masking never a security boundary here, and what do you put in its place?

#### Architectural answer

**1. Root cause / core challenge**

Dynamic Data Masking changes what a query *returns*, not what it can *evaluate*. The mask is applied to the result set. WHERE, JOIN, GROUP BY and ORDER BY still run against the real values. So a range filter on salary matches on the true salary and returns rows showing 0.

Each answer leaks one bit, so a binary search over 0–200,000 pins a salary in about 18 queries (2^18 ≈ 262,000). Learn is blunt: DDM "doesn't protect against malicious intent to infer the underlying data". It suits an application's predefined queries, not ad hoc query rights.

The named replica added a second false comfort. Its isolation covers compute and logins: the contractor's login exists only on the replica's server. But users, GRANTs, DENYs and masks live inside the database, are created on the primary and propagate to every replica. With SELECT on the payroll tables, the contractor had everything SELECT allows, just on separate CPU.

How to prove it:

- **Audit.** Learn says auditing on read-only replicas is automatically enabled; check that your named replica's server-level policy covers it. Server audit records now sit in the `master` folder; filter on `is_secondary_replica_true`. Look for bursts of short SELECTs from the contractor with range predicates on masked columns.
- **Permissions.** `sys.database_permissions` shows SELECT on the base tables.

```mermaid
flowchart LR
    subgraph before["Before: mask only"]
        C1["Contractor login<br/>replica server only"] --> NR["Hyperscale named replica"]
        NR --> T1["dbo.Pay base table<br/>SELECT granted"]
        T1 --> M["Mask on output only<br/>predicates see real values"]
    end
    subgraph after["After: allow-list"]
        C2["Contractor group"] --> DS["De-identified dataset<br/>bands, no bank data"]
        C2 -.-> V["ds schema views<br/>only if live access is needed"]
        AE["Bank columns<br/>Always Encrypted"]
    end
```

**2. Production architectural fix**

1. **Contain.** Disable the contractor's login on the replica's server. Preserve the audit logs in immutable storage. Involve the DPO: this may be a reportable personal-data breach.
2. **Ask what the model needs.** Distributions and features, rarely identities, never bank details. Default to a de-identified extract outside production: a keyed-hash employee key, salary banded, bank columns removed, small groups suppressed. A pipeline refreshes it, and the contractor has no user in the payroll database at all.
3. **If live access is unavoidable, use an allow-list, not a mask.**
   - Create a `ds` schema of views that expose only the columns needed, with salary as a band.
   - Grant SELECT on that schema only. Ownership chaining lets the views read the base tables.
   - Add an explicit DENY on the sensitive columns as belt and braces.
   - Add row-level security if they should see only some client payrolls ([Q476](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers) shows a filter that leaked).
4. **Encrypt what the database tier should never read.** Put bank account numbers in Always Encrypted columns: the engine holds only ciphertext, and the keys stay with the payroll application. A mask can't be defined on such columns, and isn't needed. Check enclave support for your tier before promising richer queries.
5. **Guardrails.** Classify sensitive columns so audit records carry `data_sensitivity_information`, and alert on query volume per principal against them. Grant access through time-bound Entra groups. Policy: DDM is for application screens, never for ad hoc access.

```sql
-- Run on the primary; it propagates to the named replica. Shape only.
CREATE SCHEMA ds AUTHORIZATION dbo;
GO
CREATE VIEW ds.EmployeePay AS
SELECT e.EmployeeKey, e.Department, e.Grade, e.StartYear,
       CASE WHEN p.Salary < 30000 THEN 'A under 30k'
            WHEN p.Salary < 50000 THEN 'B 30k to 50k'
            ELSE 'C 50k and over' END AS SalaryBand
FROM dbo.Employee AS e
JOIN dbo.Pay      AS p ON p.EmployeeId = e.EmployeeId;
GO
REVOKE SELECT ON SCHEMA::dbo FROM [ds-contractors];
GRANT  SELECT ON SCHEMA::ds  TO   [ds-contractors];
DENY   SELECT ON dbo.Pay (Salary, BankAccountNo, SortCode) TO [ds-contractors];
```

**3. Key trade-offs**

| Control | Stops inference? | Cost |
|---|---|---|
| DDM alone | No | Cheap. Only fit for app-mediated reads |
| Views plus column DENY | Down to the exposed band | View upkeep; every grant is made on the primary |
| De-identified extract | Yes, and keeps the contractor out of production | Pipeline, freshness lag, re-identification review |
| Always Encrypted | Yes for that column, even for DBAs | App changes, limited querying, key management |
| Row-level security | Limits rows, not columns | Learn documents divide-by-zero side channels |

#### Follow-up question and quick answer

> **Follow-up:** Why not switch the salary mask to the random() function, so every answer is noise?
>
> **Quick answer:** The random mask also changes only the projected value; predicates still see the real salary, so range inference works as before. Noise must be applied to the data the contractor can query: the extract.

> 🔗 **Go deeper:** [Least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius) · [Azure SQL: replicas for reads, failover for safety](#sd-replication-sharding/h-azure-sql-replicas-for-reads-failover-for-safety)

## Query Store, parameter sniffing and plan stability (Q567–Q575)

### Q567. PSP optimization that never engaged

> **Scenario.** A parcel carrier's shipment-search procedure takes 40 ms for small shippers and 45 s for its three largest, depending on whose call compiled the plan first. The team migrated to Azure SQL expecting PSP optimization to fix this automatically, but nothing changed. Why not, and what is your fix order from database settings to code?

#### Architectural answer

**1. Root cause / core challenge**

This is classic parameter sniffing. The plan compiled for a small shipper does seeks and lookups, which is fine for 200 rows and ruinous for millions. PSP optimization can fix this by caching several plans per statement, one per cardinality range of a skewed predicate. Three things usually stop it from engaging.

1. **Compatibility level.** PSP needs compatibility level 160 or higher. New Azure SQL databases default to 170, but Learn says a migrated or restored database keeps its existing level. A database moved from SQL Server 2016 still runs at 130, so the migration changed the host, not the optimiser.
2. **Predicate shape.** PSP works only with equality predicates. It evaluates at most three. At level 160 it picks only the most skewed predicate per table reference. A shipper filter written as `(@ShipperId IS NULL OR ShipperId = @ShipperId)`, or wrapped in `ISNULL`, is not a plain equality.
3. **Skew it can see.** The skew must show in the statistics histogram, and the threshold is internal and undocumented. PSP is also off whenever sniffing is off: the `PARAMETER_SNIFFING` setting, trace flag 4136 or a `RECOMPILE` hint. Teams often carry exactly those workarounds over from on-premises.

How to prove it:

- Check `compatibility_level` and the scoped configurations.
- In Query Store, only "Compiled Plan" in `plan_type_desc`, never "Dispatcher Plan", means PSP never ran.
- The extended event `parameter_sensitive_plan_optimization_skipped_reason` gives the reason. `query_with_parameter_sensitivity` shows which predicates looked interesting.

**2. Production architectural fix**

1. **Stop the 45-second calls today.** Add a Query Store hint to the statement's `query_id`, so you don't need a deployment.
   - `RECOMPILE` is supported as a Query Store hint.
   - `OPTIMIZE FOR (@var = value)` is not supported as a Query Store hint (Learn).
   - `OPTIMIZE FOR UNKNOWN` is supported, but it gives a density-average plan that usually fails both ends.

2. **Raise the compatibility level the safe way.**
   - Capture a Query Store baseline at the current level.
   - Switch to 160 or 170.
   - Keep automatic plan correction (the Azure default) on as a safety net.
   - Confirm `PARAMETER_SENSITIVE_PLAN_OPTIMIZATION` and `PARAMETER_SNIFFING` are both ON.
   - Then **remove** the `RECOMPILE` hint: Learn says PSP doesn't operate on queries with a `RECOMPILE` hint.
3. **Fix the statistics.** Update the shipper statistics with FULLSCAN after big loads, so the histogram shows the three giants as their own steps.
4. **Verify.** Look for a dispatcher plan and variants, and watch Query Store's per-query plan limit.
5. **Change the code if PSP still skips or buckets badly.**
   - Rewrite catch-all predicates as plain equality.
   - Add an index that makes one plan good everywhere: `(ShipperId, CreatedAt DESC)` with INCLUDEs and keyset paging, so a giant shipper reads one page, not its history.
   - Or route by a shipper-size attribute to two statements, so each keeps its own plan.
6. **Guardrails.** A CI performance test runs a small and a giant shipper in both orders from a cold cache. Alert on Query Store "high variation". Clearing the plan cache is not a fix.

```sql
-- Shape only — check the current docs.
SELECT compatibility_level FROM sys.databases WHERE name = DB_NAME();
SELECT name, value FROM sys.database_scoped_configurations
WHERE name IN ('PARAMETER_SENSITIVE_PLAN_OPTIMIZATION', 'PARAMETER_SNIFFING');

SELECT plan_id, plan_type_desc, compatibility_level
FROM sys.query_store_plan WHERE query_id = 812;    -- the search statement

EXEC sys.sp_query_store_set_hints @query_id = 812,
     @query_hints = N'OPTION (RECOMPILE)';          -- stop-gap

-- Later, after a baseline: raise the level, then let PSP take over.
ALTER DATABASE CURRENT SET COMPATIBILITY_LEVEL = 170;
EXEC sys.sp_query_store_clear_hints @query_id = 812;
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Query Store `RECOMPILE` hint | Right plan every call, no deployment | Compile CPU on every call; blocks PSP while it's in place |
| Raise the compatibility level | PSP plus other optimiser changes | Plan changes everywhere, so it needs the baseline and APC |
| Covering index plus paging | One plan good for all shippers | Write cost and storage on a hot table |
| Split code paths | Predictable plans per class | Two statements to maintain; the class must be kept accurate |

#### Follow-up question and quick answer

> **Follow-up:** PSP now engages, but one of the three giants is still slow. Why?
>
> **Quick answer:** PSP buckets cardinality into only three ranges. If mid-size shippers share the high bucket, that variant's plan was sniffed by whoever compiled it first. Check the boundaries in the dispatcher plan XML. Then hint or force that one variant's plan; Query Store treats variants as queries in their own right.

> 🔗 **Go deeper:** [Parameter sniffing fixes, ranked](#db-execution-plans/h-parameter-sniffing-fixes-ranked) · [Compatibility level, PSP and Query Store hints](#db-execution-plans/h-6-compatibility-level-psp-and-query-store-hints)

### Q568. Catch-all search with twelve optional filters

> **Scenario.** A marketplace's catch-all product search accepts 12 optional filters written as `@p IS NULL OR column = @p`, and one cached plan serves every combination badly. With SQL Server 2025's optional parameter plan optimization available, do you rely on it, rewrite as dynamic SQL, or use OPTION (RECOMPILE), and why?

#### Architectural answer

**1. Root cause / core challenge**

Twelve optional filters give 2^12 = 4,096 possible shapes, and a cached plan must be correct for all of them. When `@p` is NULL, the predicate is always true. So the optimiser can't build a seek on that column's index into a reusable plan. It falls back to a scan that filters everything. Learn describes exactly this, and notes that `OPTIMIZE FOR` can't help, because the plan must stay valid for both states.

Optional parameter plan optimization (OPPO) targets this pattern. It reuses PSP's Multiplan machinery: a dispatcher plan plus query variants for the NULL and non-NULL states, with `@p IS NULL` folded to a constant inside each variant. Its limits matter here:

- It needs compatibility level 170 and the `OPTIONAL_PARAMETER_OPTIMIZATION` scoped configuration, which is on by default.
- Learn lists SQL Server 2025, Azure SQL Database and SQL database in Fabric. Managed Instance isn't on that list at the time of writing.
- It is skipped for local variables, `OPTION (RECOMPILE)`, `ANSI_NULLS OFF` and auto-parameterized statements.
- Learn's example specialises three optional predicates, and PSP caps its selection at three. The OPPO page states no cap, so assume a few of the twelve, not all, and measure.

Prove it with `OptionalParameterPredicate` in the plan XML, `plan_type_desc` in Query Store, and the `optional_parameter_optimization_skipped_reason` event.

**2. Production architectural fix**

The choice turns on the call rate.

1. **`OPTION (RECOMPILE)`.**
   - Each call compiles a plan for its actual values, with the NULL checks folded away. Every call gets the ideal plan.
   - Each call also pays a full compile. Suppose a 12-predicate search costs 10 ms of CPU to compile (illustrative). At 1,500 searches a second, that's 15 CPU-seconds every second, about 15 cores spent compiling.
   - It's fine for a back-office search at two calls a second.
   - It disables OPPO and PSP for that statement.
2. **Dynamic SQL through `sp_executesql`.**
   - Append only the predicates that were supplied, always as parameters, in a fixed order.
   - Real traffic uses a few dozen shapes, not 4,096, so each shape gets a cached, reusable seek plan.
   - It stays injection-safe if column names come from a whitelist in code and values are always parameters. [Q459](#sa-m10/h-q459-injected-order-by-in-a-grants-portal) shows what happens otherwise.
   - Inside a stored procedure, dynamic SQL breaks ownership chaining. Either grant SELECT or sign the procedure with a certificate.
3. **OPPO.** It needs no code change, but it's partial and needs level 170. Leave it on and take the gains, but don't stake a high-rate search on it.

**Recommendation for a marketplace (high rate):**

- Today: a Query Store `RECOMPILE` hint as mitigation, if CPU headroom allows.
- This sprint: dynamic SQL from the application as the durable fix.
- Alongside: indexes for the most common shapes; free-text filters go to a search index.

```csharp
// Shape only — check the current docs. Fixed order keeps query text stable;
// columns are whitelisted, values are parameters (sent via sp_executesql).
static readonly (string Key, string Column, SqlDbType Type)[] Filters =
{
    ("category", "CategoryId", SqlDbType.Int),
    ("brand",    "BrandId",    SqlDbType.Int),
    ("seller",   "SellerId",   SqlDbType.Int),
    // ...nine more, all fixed in code
};

var sql = new StringBuilder(
    "SELECT TOP (@take) ProductId, Title, Price FROM dbo.Product WHERE 1 = 1");
var cmd = new SqlCommand { Connection = conn };
foreach (var f in Filters)
{
    if (!req.Filters.TryGetValue(f.Key, out var value)) continue;
    sql.Append($" AND {f.Column} = @{f.Key}");
    cmd.Parameters.Add($"@{f.Key}", f.Type).Value = value;
}
sql.Append(" ORDER BY Price, ProductId");
cmd.Parameters.Add("@take", SqlDbType.Int).Value = 50;
cmd.CommandText = sql.ToString();
```

**3. Key trade-offs**

| Option | Plan quality | Cost | Choose when |
|---|---|---|---|
| `OPTION (RECOMPILE)` | Best per call | Compile CPU on every call; no OPPO or PSP | Low call rate or long-running searches |
| Dynamic SQL | Good per shape | One plan and one Query Store entry per shape; value sniffing per shape; permissions | High call rate with a few dozen real shapes |
| OPPO | Better for the predicates it selects | Level 170 only; partial coverage; skip rules | Free baseline; never the only plan |

#### Follow-up question and quick answer

> **Follow-up:** After the rewrite, the "seller" shape is fast for small sellers and slow for the biggest. Can OPPO or PSP help now?
>
> **Quick answer:** Yes. That's value skew inside one shape, which is PSP's job. Learn says one query can get both PSP and OPPO variants, so at 160 or 170 an equality on SellerId can get a dispatcher. If PSP skips it, a Query Store hint on that one shape's `query_id` is the targeted fallback.

> 🔗 **Go deeper:** [Parameter sniffing, step by step](#db-execution-plans/h-parameter-sniffing-step-by-step) · [Composite column order: what an index can seek on](#db-indexing/h-composite-column-order-what-an-index-can-seek-on)

### Q569. Forced plan that silently stopped forcing

> **Scenario.** After a compatibility-level upgrade, a fashion e-commerce site's pricing query regressed, and automatic plan correction forced the last good plan as expected. Two weeks later the query is slow again, Query Store still shows the plan as forced, and nobody changed the code. What silently broke the forcing, and how do you monitor for it?

#### Architectural answer

**1. Root cause / core challenge**

`is_forced_plan = 1` records an intention, not proof that the plan is being used. Learn says forcing doesn't guarantee the exact plan. Each recompile tries to rebuild the forced shape. If that fails:

- the optimiser compiles normally, so the regressed level-160 plan comes back;
- `force_failure_count` increments, but only on recompiles;
- `last_force_failure_reason_desc` records why;
- the plan still shows as forced in the reports.

Learn's usual cause is a schema change that alters or drops an object the plan references. "Nobody changed the code" still leaves several suspects:

- **`NO_INDEX`.** An index in the plan was dropped, renamed or disabled. Typical culprits are an index-consolidation script, a DACPAC deployment that rebuilt the index under a new name, or automatic index management dropping a "duplicate". That option is off by Azure default, so check nobody turned it on.
- **Orphaned `query_id`.** A deployment that drops and re-creates the procedure, rather than altering it, gives the same text a new `query_id`. The forced plan now belongs to a query that never runs. Different SET options from a new driver have the same effect through a new `context_settings_id`.
- **A renamed database.** Plans reference three-part names, so forcing fails.

How to prove it:

- Run Learn's forced-plan query: failure counts and reasons.
- Compare the forced query's `last_execution_time` with any query sharing its `query_hash`.
- Check `sys.dm_db_tuning_recommendations` for state reason `ForcingFailed`. That DMV doesn't survive restarts. In Azure SQL, stream the AutomaticTuning diagnostic category to Log Analytics.
- Capture the `query_store_plan_forcing_failed` extended event.

**2. Production architectural fix**

1. **Restore performance.**
   - For `NO_INDEX`, re-create the index with its original name and definition, online and resumable. Then check that `force_failure_count` stops rising.
   - For an orphaned `query_id`, force the good plan on the new `query_id` once that plan has been captured. Until then, use a Query Store hint.
2. **Make the fix less brittle.** The regression came from the level upgrade, not from the index. Learn's examples show the hint `USE HINT('QUERY_OPTIMIZER_COMPATIBILITY_LEVEL_<old>')` applied per query through Query Store, where `<old>` is the level you left. It pins old optimiser behaviour for this one statement and doesn't depend on index names. Better still, fix the cause properly with the right index, a rewrite or updated statistics, and then unforce. Learn's guidance is that forced plans shouldn't stay forced forever.
3. **Monitor continuously.** Every 15 minutes, run the check below as an elastic job (or an Agent job on Managed Instance and SQL Server). Send the rows to Log Analytics and alert when:
   - `force_failure_count` rises;
   - a forced query has gone idle while a twin with the same `query_hash` runs;
   - `query_hint_failure_count` is above 0 in `sys.query_store_query_hints`.

   Also alert on `ForcingFailed` in the AutomaticTuning logs.
4. **Guard the deployment.** A pre-deployment step extracts the index names referenced by every forced plan's XML. It fails the pipeline if the migration drops or renames one. Enforce ALTER over DROP/CREATE for procedures, as Learn recommends.
5. **Govern.** Keep a register of forced plans, each with an owner and an expiry date, and review it monthly.

```sql
-- Shape only — check the current docs. Alert on any suspicious row.
SELECT p.query_id, p.plan_id, p.plan_forcing_type_desc,
       p.force_failure_count, p.last_force_failure_reason_desc,
       q.last_execution_time AS forced_query_last_run,
       (SELECT MAX(q2.last_execution_time)
          FROM sys.query_store_query AS q2
         WHERE q2.query_hash = q.query_hash
           AND q2.query_id <> q.query_id) AS twin_last_run
FROM sys.query_store_plan  AS p
JOIN sys.query_store_query AS q ON q.query_id = p.query_id
WHERE p.is_forced_plan = 1;
-- Suspicious: force_failure_count > 0, or twin_last_run is recent while
-- forced_query_last_run is old (the code now runs under a new query_id).
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Re-create the index | Forcing works again at once | Still brittle against the next rename |
| Compatibility-level hint per query | Survives index changes; no code change | Freezes old optimiser behaviour for that statement; easy to forget |
| Fix the cause, then unforce | No pinned plans to rot | Engineering time; needs a test that covers the regression |
| Monitoring and a deploy gate | Catches every silent failure | A job, a custom table and pipeline work |

#### Follow-up question and quick answer

> **Follow-up:** Why not run a nightly job that re-forces every plan in the register?
>
> **Quick answer:** Re-forcing a plan whose index is gone fails in exactly the same way, so the job proves nothing. Worse, blind re-forcing hides real schema and data changes. Fix the dependency or switch to a hint, and alert on failure counts instead.

> 🔗 **Go deeper:** [Query Store: the flight recorder](#db-execution-plans/h-query-store-the-flight-recorder) · [Automatic plan correction](#db-execution-plans/h-automatic-plan-correction)

### Q570. Automatic plan correction flip-flops by time of day

> **Scenario.** A ticketing marketplace's seat-map query swaps between two plans every few hours; automatic plan correction keeps reverting to a "last good" plan that is only good off-peak, and p95 swings from 80 ms to 2 s. Why is correction oscillating, and how do the newer extended regression check and a manual Query Store decision help?

#### Architectural answer

**1. Root cause / core challenge**

Automatic plan correction (APC) is a regression detector, not a parameter-sensitivity solver. Learn describes the loop:

- It forces the last known good plan when the estimated CPU gain exceeds 10 seconds, or the new plan errors more.
- It then verifies the forced plan. If that plan isn't better, it's unforced and the engine compiles a new one.
- Recommendations also expire when statistics change on a referenced table, which a busy seat table does often.

Each step is sensible, but the comparison isn't like for like:

- **Plan A** comes from off-peak hours: small venues and low concurrency. Its history looks excellent.
- **Plan B** is compiled at peak, perhaps for a 60,000-seat on-sale. Its executions are the heavy ones, so its averages look like a regression.

APC forces A. At peak, A's loop-and-lookup shape meets stadium-sized maps, and p95 climbs to 2 s. Verification finds A no better and reverts it. A statistics update triggers a fresh compile, a new detection follows, and the cycle repeats every few hours.

How to prove it:

- The AutomaticTuning diagnostic logs (the DMV doesn't survive restarts) show repeated actions on one `query_id`: Verifying, then Reverted with `VerificationForcedQueryRecompile`, then a new recommendation.
- Query Store duration by plan and by hour shows plan A good from 02:00 to 10:00 and bad from 18:00 to 21:00.

```mermaid
stateDiagram-v2
    PlanB: Plan B compiled at peak
    Detect: APC sees CPU regression
    ForcedA: Plan A forced
    Verify: Verification at peak
    Reverted: Plan A unforced
    [*] --> PlanB
    PlanB --> Detect: off-peak history looks better
    Detect --> ForcedA: estimated gain over 10 s
    ForcedA --> Verify: stadium maps hit plan A
    Verify --> Reverted: not better
    Reverted --> PlanB: recompile or stats change
```

**2. Production architectural fix**

1. **Make the decision yourself, today.**
   - In Query Store, compare both plans on peak-hour p95 duration (the service level that matters) and on total CPU.
   - Force the plan whose worst case is acceptable, usually the peak plan, even if it is a little slower off-peak.
   - APC won't override a plan you forced (`PlanForcedByUser`, `UserForcedDifferentPlan`).
   - Record it with an owner and an expiry date.
2. **Use the extended regression check.**
   - `FORCE_LAST_GOOD_PLAN_EXTENDED_CHECK` adds a time-based check five minutes after a plan change is detected. Executions that run longer or time out then count, and quick runs stop biasing the verdict.
   - On Azure SQL Database, set it per `query_id` with `sp_configure_automatic_tuning`.
   - On SQL Server 2022 CU4 and later, trace flag 12656 applies it across the whole instance.
   - It makes verdicts more honest for spiky queries, but can't make one plan right for both workloads.
3. **Remove the sensitivity.**
   - The seat-map filter is probably equality on EventId with heavy skew, so PSP at level 160 or 170 can give small and large events separate plans.
   - Otherwise, route by venue-size class to two statements.
   - Or add an index such as `(EventId, SectionId)` with INCLUDEs, so one plan fits every event.
4. **Hand back carefully.** Unforce once the root fix is proven, keeping the extended check on. If APC still can't judge the query, exclude just that `query_id`.
5. **Guardrails.** Alert when one `query_id` gets more than two APC actions in 24 hours, and chart p95 by plan and hour.

```sql
-- Shape only — check the current docs. 4711 is the seat-map query.
-- 1. Your decision: force the plan that survives peak.
EXEC sys.sp_query_store_force_plan @query_id = 4711, @plan_id = 93;

-- 2. Fairer APC verdicts for this query (Azure SQL Database).
EXEC sys.sp_configure_automatic_tuning
     'FORCE_LAST_GOOD_PLAN_EXTENDED_CHECK', 'QUERY', 4711, 'ON';

-- 3. If APC still can't judge it, exclude just this query.
EXEC sys.sp_configure_automatic_tuning
     'FORCE_LAST_GOOD_PLAN', 'QUERY', 4711, 'OFF';
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Manual forced plan | Stable p95 at peak, right now | Slightly slower off-peak; can rot (see [Q569](#sa-m12/h-q569-forced-plan-that-silently-stopped-forcing)) |
| Extended check | Fewer false verdicts across many queries | Slower reaction; doesn't fix true parameter sensitivity |
| PSP or split code paths | The right plan per event size | Compatibility-level work or code changes |
| Exclude from APC | No more flapping | No safety net if that query regresses later |

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn automatic plan correction off for the database?
>
> **Quick answer:** It still catches real regressions in hundreds of other queries, and Learn positions it as the safety net for compatibility-level upgrades. Exclude this one `query_id` and keep the net.

> 🔗 **Go deeper:** [Automatic plan correction](#db-execution-plans/h-automatic-plan-correction) · [Automatic tuning state and recommendations](#db-execution-plans/h-7-automatic-tuning-state-and-recommendations)

### Q571. Query Store silently went read-only

> **Scenario.** During a two-hour slowdown at an energy supplier, the DBA opens Query Store and finds nothing newer than nine days ago: it had silently switched to read-only. Why did that happen, what did it cost the investigation, and how do you configure capture and retention for a busy OLTP database?

#### Architectural answer

**1. Root cause / core challenge**

Query Store keeps its data inside the user database, so it has a quota: `MAX_STORAGE_SIZE_MB`. Learn is blunt about what happens at the limit: Query Store switches to `READ_ONLY` and stops collecting new data. Nothing fails and nobody is paged.

The usual path on a busy OLTP database:

- **Capture mode ALL.** It was the default in SQL Server 2016 and 2017, and databases upgraded from those versions often keep it. Every single-use ad hoc statement becomes a new query text and plan.
- **Size-based cleanup off, or not keeping up.** With `SIZE_BASED_CLEANUP_MODE = AUTO`, cleanup starts at about 90% of the quota and stops near 80%. Learn warns that under heavy load it can fall behind.
- **Size is only checked at flush time.** The default `DATA_FLUSH_INTERVAL_SECONDS` is 900, so the store can overshoot between checks.

What it cost: for nine days there were no runtime statistics, plans or wait statistics. You cannot see which plan changed, when, or what it replaced. Plan forcing needs the good and bad plans captured. Automatic plan correction and the persisted memory grant feedback both depend on Query Store being read-write, so those safety nets were quietly off as well.

How to prove it:

- `sys.database_query_store_options`: `actual_state_desc = READ_ONLY` while `desired_state_desc = READ_WRITE`.
- `readonly_reason`: 65536 means the size limit was hit. Other values are 131072 (too many statements for the internal memory limit) and 524288 (the database itself is out of space).
- Compare the count of distinct `query_hash` values with rows in `sys.query_store_query`. A ratio near 1 means an ad hoc flood.

```mermaid
flowchart LR
    A["Ad hoc SQL with literals"] --> B["Thousands of new query texts"]
    B --> C["Store grows past the quota"]
    C --> D{"Checked at flush"}
    D -->|"Cleanup off or behind"| E["READ_ONLY, no alert"]
    E --> F["Nine days with no plans or stats"]
    D -->|"Cleanup on and keeping up"| G["Trim to about 80 percent, stay READ_WRITE"]
```

**2. Production architectural fix**

1. **Get eyes on the live incident.** Use the plan cache DMVs (`sys.dm_exec_query_stats`, `sys.dm_exec_requests`) and wait statistics. They cover only what is still cached, but that's enough for the current slowdown.
2. **Restore capture without wiping the baseline.** Don't run `SET QUERY_STORE CLEAR`. The data from nine days ago is your only "before" picture. Instead, remove stale single-use ad hoc queries with `sp_query_store_remove_query`, using the sample script on Learn. Then raise the quota and set `OPERATION_MODE = READ_WRITE`.
3. **Configure for a busy OLTP database.** The numbers below are illustrative, so size them from observed growth:

```sql
ALTER DATABASE CURRENT SET QUERY_STORE = ON (
    OPERATION_MODE = READ_WRITE,
    QUERY_CAPTURE_MODE = CUSTOM,
    QUERY_CAPTURE_POLICY = (
        STALE_CAPTURE_POLICY_THRESHOLD = 24 HOURS,
        EXECUTION_COUNT = 30,
        TOTAL_COMPILE_CPU_TIME_MS = 1000,
        TOTAL_EXECUTION_CPU_TIME_MS = 100),
    SIZE_BASED_CLEANUP_MODE = AUTO,
    CLEANUP_POLICY = (STALE_QUERY_THRESHOLD_DAYS = 30),
    MAX_STORAGE_SIZE_MB = 4096,          -- illustrative
    INTERVAL_LENGTH_MINUTES = 15,
    WAIT_STATS_CAPTURE_MODE = ON);
```

   The capture-policy values shown are Learn's documented defaults. Start with `AUTO` and move to `CUSTOM` only if AUTO still floods the store. Set retention to cover your longest detect-and-investigate cycle, not "forever". In Azure SQL Database the quota is capped at 10,240 MB, and Query Store cannot be turned off.
4. **Fix the source of the flood.** Parameterise the ad hoc callers. Where they can't be changed and the plans are few, use forced parameterisation.
5. **Guardrails.**
   - Run a job or an Azure Monitor alert every 15 minutes. It fires when `actual_state_desc <> desired_state_desc` or when `current_storage_size_mb` exceeds 80% of the quota.
   - In Azure SQL, also stream Query Store runtime statistics to Log Analytics, so history survives outside the database.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Larger quota | Longer history | Space in the PRIMARY filegroup and bigger backups. It's a delay, not a fix |
| AUTO or CUSTOM capture | Stays under quota | Rare queries, such as a monthly batch, may never be captured |
| 15-minute intervals | Sharper regression timing | Roughly four times the runtime-stats rows of 60 minutes |
| Shorter retention | Predictable size | Slow-burn regressions older than the window are invisible |

#### Follow-up question and quick answer

> **Follow-up:** Can you reconstruct what happened during the nine blind days?
>
> **Quick answer:** Only partly. The plan cache holds plans compiled since the last eviction or restart. Application Insights dependency durations show when calls slowed. The plan-versus-plan comparison is gone, so say so and fix the alerting.

> 🔗 **Go deeper:** [Query Store: the flight recorder](#db-execution-plans/h-query-store-the-flight-recorder) · [DMVs and Query Store](#db-cheatsheet/h-sql-server-and-azure-sql-dmvs-and-query-store) · [Query Store runtime statistics in Log Analytics](#db-execution-plans/h-9-azure-monitor-query-store-runtime-statistics-in-log-analytics)

### Q572. Query Store hints for a vendor MRP query

> **Scenario.** A food manufacturer's vendor ERP runs a parameterised MRP query whose plan, when compiled for the smallest plant, takes 40 minutes for the largest and starves the nightly batch. The vendor will not change the code or allow plan guides. How do you fix it with Query Store hints, and make it survive vendor upgrades?

#### Architectural answer

**1. Root cause / core challenge**

This is classic parameter sniffing on skewed data. The first execution after a recompile sniffs `@PlantId` for the smallest plant. The optimiser then builds a plan for a few thousand rows: nested loops, key lookups, a small memory grant. The plan is cached and reused for the largest plant, which has orders of magnitude more rows. Lookups explode, and one execution eats 40 minutes of the batch window.

How to prove it:

- In Query Store, the MRP query shows high variance in duration across executions, and often several plans with very different durations.
- In the cached plan XML, `ParameterCompiledValue` shows the small plant's id.
- The statistics histogram (`sys.dm_db_stats_histogram`) on the plant column shows the skew.

The constraint matters. Query Store hints change no code and are not plan guides: they attach an `OPTION` clause to a Query Store `query_id`. They are supported on SQL Server 2022 and later, Azure SQL Database and Managed Instance. Still get the vendor's support position in writing before you rely on them.

**Correct one assumption.** Learn lists `OPTIMIZE FOR (@var = value)` as *unsupported* as a Query Store hint. Only `OPTIMIZE FOR UNKNOWN` is allowed. So "optimise for the big plant" isn't available this way.

**2. Production architectural fix**

1. **Pick the hint.**
   - `RECOMPILE` is the best fit. The MRP query runs once per plant per night, so a compile costs milliseconds against a 40-minute risk, and each plant gets a plan for its own size.
   - `OPTIMIZE FOR UNKNOWN` gives one average-density plan, which may be mediocre for both ends.
   - Forcing a "large plant" plan with `sp_query_store_force_plan` would slow the small plants instead.
2. **Apply it and confirm it took.**

```sql
-- Shape only — check the current docs. Find the statement, then hint it.
SELECT q.query_id, q.query_hash, q.object_id, qt.query_sql_text
FROM sys.query_store_query AS q
JOIN sys.query_store_query_text AS qt ON qt.query_text_id = q.query_text_id
WHERE qt.query_sql_text LIKE N'%MrpNetRequirements%';

EXEC sys.sp_query_store_set_hints
     @query_id = 4711, @query_hints = N'OPTION (RECOMPILE)';

SELECT query_id, query_hint_text, query_hint_failure_count,
       last_query_hint_failure_reason_desc
FROM sys.query_store_query_hints;
```

   Hints survive restarts and failovers, and override hard-coded statement hints. One catch: if the database uses forced parameterisation, `RECOMPILE` is ignored, with warning 12461.
3. **Know what breaks it on upgrade.** A `query_id` is tied to the query text, the context settings and the containing object. Learn notes that dropping and re-creating a procedure creates a new query entry. So an upgrade that drops and re-creates the procedure, edits the text, or changes SET options leaves your hint attached to an orphaned `query_id`. Manually created hints are exempt from cleanup, so the orphan lingers and looks healthy.
4. **Make it survive.**
   - Keep a hint manifest in source control: `query_hash`, a text fingerprint, the hint string, the reason, the owner and a review date.
   - `query_hash` is built from the query's logical shape and ignores hints. It usually survives cosmetic edits and object re-creation.
   - Add a post-upgrade runbook step. Run one small-plant MRP execution in a maintenance window, so the new `query_id` exists. Then reapply by hash with Microsoft's sample `dbo.sp_query_store_modify_hints_by_query_hash`.
5. **Guardrails.**
   - Alert when any manifest hash has an active `query_id` without its hint.
   - Alert when the MRP duration exceeds a threshold, for example 10 minutes (illustrative).
6. **Longer term.** At compatibility level 160 and above, PSP optimization can keep up to three plans for one statement, bucketed by predicate cardinality, but only for equality predicates. Learn notes PSP doesn't operate on queries with a `RECOMPILE` hint. If the vendor certifies 160, test PSP without the hint first.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| `RECOMPILE` hint | Right plan per plant | Compile CPU each run. Disables PSP and memory grant feedback for the statement |
| `OPTIMIZE FOR UNKNOWN` | Stable, cached | One average plan that may suit neither end |
| Force a large-plant plan | Predictable for the big site | Small plants slow down. Forcing can fail after schema changes |
| PSP optimization | Automatic, no hint | Needs compatibility level 160 or higher and equality predicates. May not split where you need it |

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn on automatic plan correction?
>
> **Quick answer:** `FORCE_LAST_GOOD_PLAN` reverts to the last plan that performed better. Here no single plan suits every plant, so correction could flip between plans or pin the wrong one. Per-execution compilation or PSP addresses the real cause: skew.

> 🔗 **Go deeper:** [Parameter sniffing fixes, ranked](#db-execution-plans/h-parameter-sniffing-fixes-ranked) · [Compatibility level, PSP and Query Store hints](#db-execution-plans/h-6-compatibility-level-psp-and-query-store-hints) · [Plan forcing, hints and automatic plan correction](#db-interview-tier2/h-q18-how-do-query-store-plan-forcing-query-store-hints-and-automatic-plan-correction-differ)

### Q573. Abort-query hint for a runaway BI query

> **Scenario.** An insurance broker's self-service BI tool runs an unbounded query against its SQL Server 2025 policy database every hour, pinning CPU for 20 minutes each time. You cannot change the tool or block the analysts' logins. How would you use the ABORT_QUERY_EXECUTION hint here, and what are the risks of doing so?

#### Architectural answer

**1. Root cause / core challenge**

The tool generates a query with no selective filter, often a wide join plus aggregation. It runs on the OLTP primary every hour. For 20 minutes each hour it takes parallel workers and CPU from policy transactions. The real problem is workload isolation: reporting and OLTP share one engine with no bulkhead between them.

How the hint works:

- `ABORT_QUERY_EXECUTION` is a `USE HINT` applied as a Query Store hint with `sys.sp_query_store_set_hints`. It needs `ALTER` permission on the database.
- Future executions of that `query_id` fail at once with error 8778, severity 16. Runs already in flight continue, so you need `KILL` for those.
- Learn lists it for Azure SQL Database, Managed Instance with the always-up-to-date update policy, and SQL Server 2025. The SQL Server 2025 "what's new" page lists it.
- One Learn example still labels it preview, though the Azure SQL blog announced general availability in October 2025. Check the status for your build before you treat it as supported.

The catch: you can only block a `query_id` that Query Store has recorded at least once. The execution doesn't need to succeed, but killed executions aren't recorded.

How to prove the case:

- Query Store top CPU consumers by hour show one `query_hash` dominating.
- `sys.dm_exec_sessions` shows the tool's `program_name` on those runs.
- CPU charts show 20-minute plateaus every hour.

**2. Production architectural fix**

1. **Use the hint as a circuit breaker, deliberately.** Find every `query_id` for the offending `query_hash` and block them. Then `KILL` the current run.

```sql
-- Shape only — check the current docs.
EXEC sys.sp_query_store_set_hints @query_id = 9120,
     @query_hints = N'OPTION (USE HINT (''ABORT_QUERY_EXECUTION''))';

-- Blocked executions are recorded as exceptions
SELECT p.query_id, SUM(rs.count_executions) AS blocked_runs
FROM sys.query_store_runtime_stats AS rs
JOIN sys.query_store_plan AS p ON p.plan_id = rs.plan_id
WHERE rs.execution_type = 4
GROUP BY p.query_id;
```

2. **Prefer shaping to blocking.** The same mechanism can apply `MAXDOP 2` and `MAX_GRANT_PERCENT` to the query. It then still answers the analysts, but on a fraction of the CPU.
3. **Build the real bulkhead with Resource Governor.** SQL Server 2025 also brings it to Standard edition. A classifier function routes sessions by `APP_NAME()` or the tool's service login into a workload group. Learn documents these settings:
   - `MAX_DOP` caps parallelism.
   - `GROUP_MAX_REQUESTS = 1` lets only one heavy run proceed at a time.
   - `REQUEST_MAX_MEMORY_GRANT_PERCENT` caps memory per request.
   - `GROUP_MAX_TEMPDB_DATA_MB` caps tempdb use and aborts the request with error 1138.
   - `REQUEST_MAX_CPU_TIME_SEC` on SQL Server only raises an event, unless trace flag 2422 is on. Then the request is aborted with error 10961.

   Put the group in a resource pool with a CPU cap. Analysts keep their logins and still get answers, just slower.
4. **Move reporting off the primary.** If you control the tool's connection string, and that is configuration rather than code, point it at an AG readable secondary with `ApplicationIntent=ReadOnly`. Or give the analysts a curated, pre-aggregated model.
5. **Governance.** Every abort hint gets a ticket, an owner and an expiry date. Review it monthly against the blocked-runs count. Tell the analysts what they'll see. Error 8778 in a dashboard looks like an outage.

**3. Key trade-offs and risks**

- **Variants slip through.** BI tools embed literals such as dates and refresh ids, so each hour can produce a new query text and a new `query_id`. `query_hash` stays the same when only literals differ, so a polling job can block by hash. But each new variant must run once first, costing up to 20 minutes of CPU unless it's caught and killed.
- **Blunt instrument.** The hint blocks every execution of that query, whoever runs it, including a legitimate month-end request.
- **Hidden policy.** The hint lives in the database, invisible to the BI team. Manual hints are exempt from Query Store cleanup, so they stay until someone clears them.
- **Retry storms.** Some tools retry failed refreshes, which turns one heavy query into many cheap failures plus annoyed users.
- **Spoofable routing.** `APP_NAME()` is set by the client, so classify on the login where you can.

#### Follow-up question and quick answer

> **Follow-up:** Three months later, how do you know the block is still needed?
>
> **Quick answer:** Count executions with `execution_type = 4` per blocked `query_id`. Zero means the tool changed and the hint can go. Steady counts mean demand is real and belongs on a replica or a reporting model. Every hint's expiry date forces that review.

> 🔗 **Go deeper:** [Bulkheads between PDF exports and dashboards](#sa-m05/h-q241-bulkheads-between-pdf-exports-and-dashboards) · [Query Store: the flight recorder](#db-execution-plans/h-query-store-the-flight-recorder) · [Plan forcing, hints and automatic plan correction](#db-interview-tier2/h-q18-how-do-query-store-plan-forcing-query-store-hints-and-automatic-plan-correction-differ)

### Q574. Table variable spills after a volume jump

> **Scenario.** A commodity-trading firm's nightly settlement procedure loads 4 million rows into a table variable and joins it to three large tables. Hash joins spill heavily to tempdb, and the run grew from 40 minutes to 3 hours after a volume jump. What is the estimation problem, and which fix do you choose?

#### Architectural answer

**1. Root cause / core challenge**

Learn says it plainly: table variables have no distribution statistics, don't trigger recompiles, and often get planned as if they hold almost no rows. Learn advises caution above about 100 rows. What happens depends on the compatibility level:

- **Below 150:** the optimiser uses a fixed one-row guess. A 4-million-row input gets a tiny memory grant, and every hash join above it spills.
- **150 and above:** table variable deferred compilation defers compilation to the first execution and uses the *actual* row count. But Learn notes it adds no column statistics. The row count is right, while join selectivity and distinct-value estimates on the join keys are still guesses. And the cached plan keeps the first row count until it's evicted or recompiled.

Either way, the volume jump breaks the memory grant. Each hash join needs a grant sized to its build input. If the plan was compiled for the old volume, or with guessed join cardinalities, the grant is too small. The build spills to tempdb, sometimes over several recursion levels. Downstream joins inherit the wrong estimates, so the error compounds across three joins.

Also, queries that modify table variables don't get parallel plans, so the 4-million-row load is single-threaded.

How to prove it:

- In the actual plan, the table variable scan shows estimated rows far below actual rows. Hash Match operators carry spill warnings with a spill level.
- `sys.dm_exec_query_stats` shows `last_spills` and a `last_grant_kb` far below `last_ideal_grant_kb`.
- Check the database's compatibility level.

**2. Production architectural fix**

1. **Tonight's mitigation.** Add `OPTION (RECOMPILE)` to the join statement. Learn recommends this for table variables joined to other tables. Each run then compiles with the real row count. It does not add statistics, and a statement using `RECOMPILE` gets no memory grant feedback, because it is never cached.
2. **The durable fix: a temp table.** This is the choice. Temp tables get auto-created statistics on the join columns, take a real clustered index, can be loaded in parallel, and recompile when enough rows change.

```sql
-- Shape only — check the current docs.
CREATE TABLE #Settle (
    TradeId bigint NOT NULL,
    BookId  int    NOT NULL,
    Qty     decimal(18,4) NOT NULL,
    INDEX cx CLUSTERED (TradeId));

INSERT INTO #Settle WITH (TABLOCK) (TradeId, BookId, Qty)
SELECT TradeId, BookId, Qty
FROM dbo.TradeStaging
WHERE SettleDate = @SettleDate;

UPDATE STATISTICS #Settle;   -- optional: stats on 4M rows before the big join

SELECT ...
FROM #Settle AS s
JOIN dbo.Trades AS t ON t.TradeId = s.TradeId
JOIN dbo.Positions AS p ON p.BookId = s.BookId
JOIN dbo.Prices AS pr ON pr.InstrumentId = t.InstrumentId;
```

3. **Let the engine help.** At compatibility level 150 and above, batch mode on rowstore can run large hash joins in batch mode. Memory grant feedback raises the grant after a spill. In SQL Server 2022 and later, its percentile and persistence modes need Query Store in read-write mode. Treat both as safety nets, not the fix: feedback only acts from the second execution of a cached plan, and a nightly job gets one try a day.
4. **Guardrails.**
   - Alert on Query Store duration and tempdb usage for the settlement query.
   - Watch spill events during the run.
   - Load-test the procedure at twice the current volume before each quarter-end.
   - On SQL Server 2025, consider tempdb space resource governance for the settlement workload group. Remember it aborts the request with error 1138 at the cap, so set the cap well above normal and alert first.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Table variable plus `RECOMPILE` | One-line change, right row count | Still no column stats, so join estimates stay weak. Compile each run |
| Temp table with clustered index | Stats, parallel load, plans that adapt | Code change, recompiles, tempdb metadata activity |
| `MIN_GRANT_PERCENT` hint | Fast to apply | Starves concurrent queries, and is wrong again after the next volume change |
| Rely on memory grant feedback | No code | Acts only after a spill on a cached plan. Can switch itself off when grants oscillate |

Keep table variables for small, fixed-size sets.

#### Follow-up question and quick answer

> **Follow-up:** Won't the temp table cause recompiles?
>
> **Quick answer:** Yes, and that's the point. A recompile on a statement that runs for tens of minutes costs milliseconds and buys a plan sized to tonight's volume. Recompiles only matter for statements that run thousands of times a second.

> 🔗 **Go deeper:** [Joins: nested loops, hash match and merge](#db-execution-plans/h-joins-nested-loops-hash-match-and-merge) · [Statistics: the optimiser's traffic data](#db-execution-plans/h-statistics-the-optimiser-s-traffic-data) · [How to read an actual plan](#db-execution-plans/h-how-to-read-an-actual-plan)

### Q575. National insurance numbers in Query Store

> **Scenario.** A benefits agency handling a data-erasure request finds national insurance numbers as literals in Query Store query text, in plan-cache entries and in a performance dataset exported to a consultancy. How did personal data get there, who can read it, and how do you stop it recurring?

#### Architectural answer

**1. Root cause / core challenge**

Some caller, perhaps a legacy screen, a report or an ORM query that inlined a constant, concatenated the NI number into the SQL text. The engine stores what it receives:

- **Query Store text.** `sys.query_store_query_text` holds the query text "as provided by the user". The `has_restricted_text` flag covers passwords, not general personal data.
- **Plan cache.** It holds the batch text, which `sys.dm_exec_sql_text` returns, and the plan XML.
- **Even parameterised plans.** They record the sniffed value as `ParameterCompiledValue`.
- **Every copy of the database.** Query Store lives inside the user database, so it travels into backups, geo-secondaries and database copies.
- **The export.** The consultancy dataset was most likely a dump of top queries with their text.

Who can read it is wider than people assume, because "performance" permissions are treated as harmless:

- **Query Store and plan-cache text on SQL Server 2022 and later:** `VIEW SERVER PERFORMANCE STATE`. Earlier versions need `VIEW SERVER STATE`. Anything that implies these also counts, such as `CONTROL SERVER` or sysadmin.
- **Query Store catalog views:** `VIEW DATABASE PERFORMANCE STATE` or `VIEW DATABASE STATE`.
- **Azure SQL Database:** cache DMVs need `VIEW DATABASE STATE` or `##MS_ServerStateReader##`.
- **In practice:** DBAs, monitoring accounts, performance roles and now the consultancy.

```mermaid
flowchart LR
    APP["App builds SQL with the NI number"] --> ENG["Azure SQL Database or SQL Server"]
    ENG --> QS["Query Store text and plans"]
    ENG --> PC["Plan cache text and plans"]
    QS --> BK["Backups and geo-secondaries"]
    QS --> EX["Performance export"]
    PC --> EX
    EX --> CON["Consultancy"]
```

**2. Production architectural fix**

1. **Contain first.**
   - Freeze exports. Ask the consultancy, under its data processing agreement, to delete the dataset and confirm in writing.
   - Raise it with the DPO as a personal data incident. Whether it must be reported, and how the erasure request covers backups, is a UK GDPR judgement: take legal advice, don't improvise.
2. **Purge the live copies.** The NI pattern is two letters, six digits and a suffix letter.

```sql
-- Shape only — check the current docs. Review the list before removing anything.
SELECT q.query_id
FROM sys.query_store_query AS q
JOIN sys.query_store_query_text AS t ON t.query_text_id = q.query_text_id
WHERE t.query_sql_text LIKE N'%[A-Z][A-Z][0-9][0-9][0-9][0-9][0-9][0-9][A-D]%';
-- For each id: EXEC sys.sp_query_store_remove_query @query_id = <id>;
-- Also scan sys.query_store_plan.query_plan for ParameterCompiledValue.
-- Plan cache: DBCC FREEPROCCACHE (plan_handle) per entry, or in Azure SQL Database
-- ALTER DATABASE SCOPED CONFIGURATION CLEAR PROCEDURE_CACHE.
```

   Geo-secondaries follow the primary. Also sweep Extended Events files and monitoring-tool repositories. Backups can't be edited: record them as out of use and let retention expire them, subject to that legal advice.
3. **Fix the source.**
   - Parameterise every caller, with `sp_executesql` or proper ORM parameters.
   - As a backstop, consider database-level forced parameterisation. Learn says it converts literals in SELECT, INSERT, UPDATE and DELETE statements to parameters. The exceptions include statements with a `RECOMPILE` hint, statements inside cursors and more than 2,097 literals. It flushes the plan cache and can change plans, so test it.
4. **Stop the value reaching the engine at all.**
   - Look citizens up by an internal surrogate key, or a keyed hash of the NI number.
   - Or protect the column with Always Encrypted. It forces parameterised access and keeps plaintext out of the engine. Check its query limitations on Learn.
5. **Tighten access and exports.**
   - Grant the performance permissions to a small named role, and classify the NI column.
   - Export only through a script that drops query text and plan XML.
6. **Guardrails.**
   - Schedule the pattern scan above to alert on any hit.
   - Add a CI rule that rejects SQL built by string concatenation.
   - Keep EF Core sensitive-data logging off in production, as in [Q475](#sa-m10/h-q475-sensitive-data-logging-leaks-patient-data).
   - Add the Query Store, the plan cache and performance exports to the erasure inventory, as in [Q450](#sa-m09/h-q450-resumable-and-provable-gdpr-erasure-across-stores).

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Parameterise callers | Removes literals at source | Code changes across every caller. Sniffed values remain in plans |
| Forced parameterisation | Fast, database-wide backstop | Plan changes, a cache flush, and exceptions it doesn't cover |
| Surrogate key or keyed hash | NI number never sent | Schema and lookup changes |
| Always Encrypted | Engine never sees plaintext | Query restrictions, key management and driver support |

#### Follow-up question and quick answer

> **Follow-up:** Why not just switch Query Store off for this database?
>
> **Quick answer:** In Azure SQL Database you can't: it's always on. On SQL Server you'd lose plan history and forcing while the plan cache still holds values. Fix the source and control who reads diagnostics.

> 🔗 **Go deeper:** [Deleting a customer across services](#services-data/h-deleting-a-customer-across-services-privacy-requests) · [Privacy by design](#ea-data-ai/h-privacy-by-design-lawful-basis-dpias-and-the-right-questions)

## Indexes, statistics, fragmentation and tempdb (Q576–Q583)

### Q576. Nightly rebuild-everything job on Business Critical

> **Scenario.** An e-learning company's nightly job rebuilds every index above 30% fragmentation on its Business Critical database. It now runs for six hours, hits log-rate throttling, and slows morning lesson-progress writes. Does fragmentation still matter on this storage, and what maintenance policy do you replace the job with?

#### Architectural answer

**1. Root cause / core challenge**

The 30% rule dates from spinning disks, where a fragmented range scan turned large sequential reads into many small random ones. On Business Critical, data and log files sit on the replica's local SSD. Learn's index maintenance guidance says that on most Azure SQL storage there is no difference between sequential and random I/O, which reduces the impact of fragmentation. It says decisions shouldn't rest on fixed fragmentation thresholds alone.

What does matter is **page density**. Half-empty pages cost buffer pool memory and I/O on every read, and Learn notes that raising density often helps more than removing fragmentation.

The job hurts for three reasons:

- **Log.** A rebuild rewrites every page of the index, so it generates log in proportion to index size. Azure SQL caps log generation per service objective (log rate governance). The job runs at that cap.
- **Replicas.** Business Critical must also ship that log to its replicas. If they fall behind, feedback throttling adds `HADR_THROTTLE_LOG_RATE_SEND_RECV_QUEUE_SIZE` waits. A failover during the job can also take longer than usual.
- **Overrun.** The data grew, so six hours now spills into the morning. Lesson-progress commits then queue for the same log budget.

Why did it ever seem to help? A rowstore rebuild refreshes index statistics with the equivalent of `FULLSCAN`. Learn says teams often credit the rebuild for what was really a statistics update.

How to prove it:

- `avg_log_write_percent` in `sys.dm_db_resource_stats` sits near 100 during the job.
- Morning writers show `LOG_RATE_GOVERNOR` waits.
- `sys.dm_db_index_physical_stats` shows high fragmentation but healthy density on most indexes.
- Query Store A/B: skip the job for some nights and compare the top queries.

**2. Production architectural fix**

1. **Stop the overrun tonight.** Give the job a hard stop well before the morning peak, or disable it. Run a statistics update instead.
2. **Make statistics the nightly job.** Update only the statistics whose `modification_counter` (in `sys.dm_db_stats_properties`) has moved materially, with default sampling. Learn's guidance is to replace rebuilds with statistics updates where that gives the same gain, and that takes minutes, not hours.
3. **Let the engine keep density up.** Turn on automatic index compaction. Azure SQL Database's "What's new" lists it as generally available since September 2026.
   - It runs inside the persistent version store cleaner and touches only recently modified pages.
   - It doesn't reduce fragmentation and doesn't update statistics, so step 2 stays.
   - It only acts on pages changed after you enable it. Give already-sparse indexes a one-time reorganize first.
4. **Handle exceptions by evidence, one index at a time.** Rebuild only where density is low *and* Query Store shows that index's queries regressing. Use a reorganize (always online, keeps its progress if stopped) or an online resumable rebuild with `MAX_DURATION`. A resumable rebuild refreshes statistics with default sampling, not a full scan.
5. **Guardrails.**
   - Alert when `avg_log_write_percent` stays above about 90% outside the window (illustrative).
   - Chart density per large index monthly.
   - Require a Query Store before-and-after for any new maintenance task.

```sql
-- Density first: which large indexes are actually sparse? (SAMPLED is cheap)
SELECT OBJECT_NAME(ips.object_id) AS table_name, i.name AS index_name,
       ips.page_count, ips.avg_page_space_used_in_percent, ips.avg_fragmentation_in_percent
FROM sys.dm_db_index_physical_stats(DB_ID(), NULL, NULL, NULL, 'SAMPLED') AS ips
JOIN sys.indexes AS i ON i.object_id = ips.object_id AND i.index_id = ips.index_id
WHERE ips.page_count > 100000
ORDER BY ips.avg_page_space_used_in_percent;

-- An exception, rebuilt inside a two-hour window; RESUME it the next night
ALTER INDEX IX_LessonProgress_Learner ON dbo.LessonProgress
REBUILD WITH (ONLINE = ON, RESUMABLE = ON, MAX_DURATION = 120 MINUTES);

ALTER DATABASE [LessonsDb] SET AUTOMATIC_INDEX_COMPACTION = ON;
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Statistics-only nightly job | Plan quality at a tiny fraction of the log | Fragmentation stays high (harmless on this storage) |
| Automatic compaction | Density kept up continuously | Some extra log and CPU on write-heavy tables; skipped while the version store is large |
| Targeted resumable rebuild | Fixes the few indexes that matter | Paused rebuilds tax every write until you finish or abort them |
| Keep the 30% job but scale up | No process change | Pays for log headroom you don't need, and replicas still lag |

If you need a lower fill factor to cut page splits, an occasional rebuild is still right. Neither compaction nor reorganize moves rows out of space the fill factor reserves.

#### Follow-up question and quick answer

> **Follow-up:** The reporting team runs large range scans. Surely fragmentation still hurts them?
>
> **Quick answer:** It can trim read-ahead sizes, but on local SSD the measurable cost is usually the number of pages read, which is about density. Reorganize that one index, compare its queries' reads and duration in Query Store, and schedule maintenance only for indexes where the numbers move.

> 🔗 **Go deeper:** [Page density and fragmentation](#db-storage-internals/h-2-page-density-and-fragmentation) · [Building indexes online, resumably](#db-indexing/h-6-building-indexes-online-resumably) · [Statistics: the optimiser's traffic data](#db-execution-plans/h-statistics-the-optimiser-s-traffic-data)

### Q577. Last-page insert contention on an identity key

> **Scenario.** A manufacturing IoT platform inserts 25,000 sensor readings a second into a table clustered on an identity column. Throughput plateaus at 60% CPU with heavy PAGELATCH_EX waits on one page. What is the root cause, and do you choose OPTIMIZE_FOR_SEQUENTIAL_KEY, a different key, hash partitioning or memory-optimised tables?

#### Architectural answer

**1. Root cause / core challenge**

This is **last-page insert contention**. An identity value always increases, so every new row belongs on the rightmost leaf page of the clustered index. To add a row, a thread takes an exclusive in-memory latch on that page. Every other inserter waits on `PAGELATCH_EX` (a memory latch, not disk I/O, which would show as `PAGEIOLATCH`). The work is serialised on one 8 KB page, which is why CPU stalls at 60%: cores are idle while threads queue.

It gets worse when the page fills. Say rows are about 100 bytes, so roughly 80 fit on a page (illustrative). At 25,000 rows a second, that is about 310 new pages a second (25,000 ÷ 80). If the latch holder is delayed, for example by a page allocation or by being switched off its CPU, the queue behind it becomes a **convoy**, and throughput can collapse rather than flatten.

How to prove it:

- `sys.dm_exec_requests` shows many sessions waiting on `PAGELATCH_EX` with the same `wait_resource` (database:file:page).
- On SQL Server 2019 and later, `sys.fn_PageResCracker` and `sys.dm_db_page_info` map that page to the table and index. Microsoft's troubleshooting article ships a ready-made script that does this.

```mermaid
flowchart LR
    subgraph now["Identity clustered key"]
        T1["64 insert threads"] --> LP["Rightmost leaf page<br/>one exclusive latch"]
        LP --> Q1["PAGELATCH queue<br/>CPU idle at 60%"]
    end
    subgraph after["Hash bucket leads the key"]
        T2["64 insert threads"] --> HB["Bucket = id mod 16"]
        HB --> B0["Last page of bucket 0"]
        HB --> B1["Last page of bucket 1"]
        HB --> B15["Last page of bucket 15"]
    end
```

**2. Production architectural fix**

Choose by the throughput target and by how the data is read, in this order:

1. **Turn on `OPTIMIZE_FOR_SEQUENTIAL_KEY` today.** It needs SQL Server 2019 or later, Azure SQL Database or Managed Instance, and it is set with `ALTER INDEX ... SET`.
   - It doesn't remove the hot page. It adds flow control that limits which threads may request the latch, one per scheduler, and favours threads likely to finish quickly. The aim is to stop convoys forming.
   - Microsoft's engineering post says it keeps throughput steady as concurrency rises, but neither prevents contention nor cuts latency. It reports gains of "up to 30%" on some workloads.
   - Expect a new `BTREE_INSERT_FLOW_CONTROL` wait, and slightly higher latency per insert.
2. **Insert fewer, bigger batches.** Have the Event Hubs consumers buffer readings and write about 1,000 rows per call with a table-valued parameter or `SqlBulkCopy`. Fewer concurrent inserters means fewer latch handoffs per row, and it costs only a second or so of extra latency (see [Q414](#sa-m09/h-q414-parallel-foreach-with-async-lambdas-floods-the-database)).
3. **Fix the key if you need real headroom.**
   - IoT reads are usually "device X between two times". Cluster on (DeviceId, ReadingTime) and keep the identity as a non-clustered primary key. Inserts then spread across thousands of device ranges.
   - Hash bucketing (a persisted computed `id % 16` column, optionally partitioned on it, as in the KB's Method 6) spreads the last page 16 ways. But time-range queries must touch all 16 buckets.
4. **Use memory-optimised tables only for a target far beyond this.** In-Memory OLTP is latch-free, but at 25,000 a second you add 2.16 billion rows a day (25,000 × 86,400). That will never fit in memory. Use it as a staging table drained to disk-based or columnstore storage. On Azure SQL Database it needs Business Critical or Premium; Hyperscale supports only a subset.
5. **Guardrail.** Load-test at twice peak, and alert on PAGELATCH waits grouped by `wait_resource`.

```sql
ALTER INDEX PK_SensorReading ON dbo.SensorReading
SET (OPTIMIZE_FOR_SEQUENTIAL_KEY = ON);

-- Durable option (shape only — check the current docs): device-led clustering,
-- after re-creating the identity primary key as non-clustered
CREATE CLUSTERED INDEX CX_SensorReading_Device_Time
ON dbo.SensorReading (DeviceId, ReadingTime)
WITH (ONLINE = ON, RESUMABLE = ON);
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Sequential-key flow control | One statement, no schema change | Fixes convoys, not the single page ceiling |
| Batching upstream | Cheap, keeps the schema | Adds buffering latency and partial-batch handling |
| Device-led clustered key | Spreads inserts, matches the read pattern | Mid-index page splits, lower page density, wider non-clustered rows |
| Hash buckets | Even spread, KB-documented | Time queries scan every bucket; a date-based sliding window is harder |
| Memory-optimised staging | Latch-free | Memory cap, a mover job, a tier constraint |

#### Follow-up question and quick answer

> **Follow-up:** Why not just use a random GUID as the clustered key and spread the inserts?
>
> **Quick answer:** It does spread them, but Microsoft's KB doesn't recommend it: a 16-byte key copied into every non-clustered index, constant page splits and low page density. You swap a latch ceiling for a permanent buffer pool and storage tax, which is exactly the problem in [Q578](#sa-m12/h-q578-random-guid-clustered-keys-bloat-a-4-tb-crm).

> 🔗 **Go deeper:** [Choosing a clustered key](#db-indexing/h-choosing-a-clustered-key) · [B+ trees: the sorted, linked index](#db-storage-internals/h-b-trees-the-sorted-linked-index)

### Q578. Random GUID clustered keys bloat a 4 TB CRM

> **Scenario.** A CRM vendor clusters its tables on random GUID primary keys because services generate IDs offline. The 4 TB database has low page density, the buffer pool holds less of the working set each month, and storage outgrows row counts. Do you switch to sequential keys, keep GUIDs non-clustered, or accept the cost?

#### Architectural answer

**1. Root cause / core challenge**

A random `NEWID()`-style key sends each insert to a random leaf page. When that page is full it splits, and both halves end up about 50% full (Learn's own example). Pages then refill slowly and split again, so density settles well below 100%. Three costs follow:

- **Memory.** Inserts touch every page, so the whole index is "hot". You can't keep just the recent tail in memory. As the table grows, each cached page holds fewer useful rows, and the buffer pool covers less of the working set.
- **Width.** Every non-clustered index row carries the clustering key: 16 bytes here, against 8 for a `bigint`.
- **Log.** Each split is logged work. Low density also adds pages, which grows the B-tree and raises the I/O cost the optimiser sees.

The real constraint is the "generated offline" requirement. `NEWSEQUENTIALID()` only works as a column `DEFAULT` on the server. Learn also warns it can restart from a lower range after a Windows restart, forms separate clusters of values after a failover, and produces guessable values.

How to prove it:

- `avg_page_space_used_in_percent` per large index in `sys.dm_db_index_physical_stats`.
- `leaf_allocation_count` in `sys.dm_db_index_operational_stats`. For an index, Learn says each allocation is a page split.
- Buffer pool share per index from `sys.dm_os_buffer_descriptors`.

**2. Production architectural fix**

Don't pick one answer for all tables. Rank tables by size times write rate. Typically a handful hold most of the 4 TB (to be measured).

1. **Contain growth now.**
   - On Azure SQL Database or Managed Instance (Always-up-to-date policy), turn on automatic index compaction. It packs rows on recently modified pages back together.
   - Give the worst GUID indexes a one-time reorganize to recover density.
   - Learn notes a fill factor below 100 is justified mainly for indexes like these, with non-sequential GUID keys and heavy splits. Use it sparingly: it lowers density by design, and compaction won't fill the space it reserves.
2. **New IDs: keep them offline, but make them ordered in SQL Server's sort order.**
   - SQL Server compares `uniqueidentifier` values with the **last six bytes most significant**.
   - .NET 9's `Guid.CreateVersion7()` puts its millisecond timestamp in the *first* bytes, so v7 IDs still land randomly in a SQL Server index.
   - Either let EF Core's SQL Server provider generate GUID keys (Learn says it generates sequential GUIDs client-side), or put the timestamp in the last six bytes yourself.
3. **Big tables: GUID non-clustered, surrogate clustered.**
   - Add a `bigint` identity or sequence column as the clustered key, and keep the GUID as a non-clustered primary key, so foreign keys and APIs don't change.
   - Only the narrow GUID index still takes random inserts. Every other index now carries 8 bytes, not 16.
   - On a 4 TB estate, migrate expand-and-contract: build a new table, backfill in batches, dual-write or use change tracking, then swap per table. Changing the clustered key in place forces every non-clustered index to rebuild.
   - Watch for last-page contention afterwards ([Q577](#sa-m12/h-q577-last-page-insert-contention-on-an-identity-key)).
4. **Guardrail.** Add a schema lint that rejects new clustered keys on random GUIDs. Track density and buffer pool share per index quarterly.

```csharp
// Shape only — check the current docs. Timestamp in bytes 10-15 (SQL Server's
// most significant group), randomness in bytes 0-9.
static Guid NewSqlOrderedGuid()
{
    Span<byte> b = stackalloc byte[16];
    RandomNumberGenerator.Fill(b[..10]);
    long ms = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    for (int i = 0; i < 6; i++)
        b[15 - i] = (byte)(ms >> (8 * i));   // big-endian into bytes 10..15
    return new Guid(b);
}
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Compaction plus targeted maintenance | No schema change, quick win | Splits continue; it only slows the decline |
| SQL-ordered GUIDs from services | Keeps offline generation, appends near the end | Old data stays sparse; the timestamp is readable from the ID; many writers converge on one hot page |
| Surrogate clustered key | Biggest density, memory and index-width win | A multi-week per-table migration, an extra column, possible last-page contention |
| Accept the cost | Zero engineering | Storage and memory spend rise faster than rows, every month |

Accept it only for tables whose whole working set already fits in memory.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't we store UUIDv7 in a `binary(16)` column so the bytes sort in order?
>
> **Quick answer:** Binary columns compare byte by byte, so a time-first layout can order correctly. But .NET's `Guid` stores its first three groups little-endian, so you must serialise the bytes deliberately and test the ordering. You also lose the `uniqueidentifier` type at every API and foreign key, which usually costs more than generating SQL-ordered GUIDs.

> 🔗 **Go deeper:** [Why the random GUID hurt the buffer pool](#db-storage-internals/h-why-the-random-guid-hurt-the-buffer-pool) · [Page splits: what a random key really costs](#db-storage-internals/h-page-splits-what-a-random-key-really-costs) · [Expand and contract, step by step](#db-cheatsheet/h-expand-and-contract-step-by-step)

### Q579. Ascending date key and the one-row estimate

> **Scenario.** A food-delivery firm's "orders in the last hour" dashboard is fast at 9 a.m. but times out by lunchtime every day, then recovers after the overnight statistics job. The plan estimates one row for today's orders. What is the statistics problem, and how do you fix it without updating statistics every five minutes?

#### Architectural answer

**1. Root cause / core challenge**

This is the **ascending key problem**. The histogram on `CreatedAt` ends at whatever the maximum was when the overnight job ran. Every order since then lies past the last step. Learn says that for ascending columns such as identities or timestamps, the inserted rows may be too few to trigger an automatic update. Queries on the newest rows then get poor estimates.

Why doesn't auto-update rescue it? At compatibility level 130 and above, the threshold is `MIN(500 + 0.20n, SQRT(1000n))` modifications. For a 300-million-row orders table (illustrative), that is √(3 × 10¹¹), about 548,000 modifications, and a morning's orders don't reach it.

The day then plays out like this:

- **9 a.m.** A handful of rows lie past the histogram. "1 row" is nearly true, so nested loops and key lookups work.
- **Lunchtime.** The last hour holds tens of thousands of rows, still estimated as one. The cached plan does tens of thousands of lookups with a tiny memory grant, and sorts spill.
- **Overnight.** The statistics job rebuilds the histogram and triggers a recompile, so the morning looks fine again.

A one-row guess past the histogram is the classic legacy-estimator pattern. Learn says the CE 120+ model assumes ascending data can exceed the recorded maximum. Check `CardinalityEstimationModelVersion` in the plan. A value of 70 means compatibility level 110 or lower, `LEGACY_CARDINALITY_ESTIMATION`, or a hint is in play.

How to prove it:

- `DBCC SHOW_STATISTICS` shows the last `RANGE_HI_KEY` is from last night.
- `sys.dm_db_stats_properties` shows `modification_counter` climbing but below the threshold.
- The actual plan shows estimated 1 against actual 40,000.

**2. Production architectural fix**

1. **Fix the estimator scope first.** If the plan says CE 70, find out why and move to the default model. Test with Query Store: compare the top queries before and after.
2. **Add histogram amendment to this query only.** Set a Query Store hint (SQL Server 2022+, Azure SQL), so the application code doesn't change.
   - `USE HINT('ENABLE_HIST_AMENDMENT_FOR_ASC_KEYS')`, equivalent to trace flag 4139, adjusts the histogram at compile time to the column's actual maximum.
   - Add `RECOMPILE` too. Otherwise the plan compiled at 9 a.m. is reused all day. For a dashboard refreshed once a minute, the compile cost is trivial.
   - Trace flags 2389 and 2390 apply only to the legacy estimator. On Azure SQL Database you can't set trace flags yourself (check the current docs), so the hint is the portable route.
3. **Refresh one statistic by change, not by clock.** A small job runs hourly. It updates only the `CreatedAt` statistic, and only when `modification_counter` passes a level you choose (for example 20,000, illustrative). That is one statistics object with default sampling, not the whole database every five minutes.
4. **If the table is partitioned by day**, use incremental statistics. `UPDATE STATISTICS ... WITH RESAMPLE ON PARTITIONS (n)` rescans only today's partition. They don't work for filtered indexes or non-aligned indexes.
5. **Guardrail.** Alert on this query's duration in Query Store. Add a weekly check comparing estimated and actual rows on queries that filter on ascending keys.

```sql
SELECT s.name, sp.last_updated, sp.rows, sp.modification_counter
FROM sys.stats AS s
CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) AS sp
WHERE s.object_id = OBJECT_ID(N'dbo.Orders');

-- Apply to the dashboard query only (find query_id in sys.query_store_query_text)
EXEC sys.sp_query_store_set_hints @query_id = 4711,
     @query_hints = N'OPTION(RECOMPILE, USE HINT(''ENABLE_HIST_AMENDMENT_FOR_ASC_KEYS''))';
```

**3. Key trade-offs**

| Fix | Gain | Cost |
|---|---|---|
| Histogram amendment plus recompile | Estimates track the live maximum, with no jobs | A compile per run; a hint to re-check after upgrades |
| Change-triggered statistics update | Cheap and targeted | Still lags between runs; recompiles dependants |
| Incremental statistics | Seconds per partition | Needs aligned partitioning; not for filtered statistics |
| Filtered statistics on "today" | Sharp histogram for the window | Predicates need constants, so it is recreated daily; an easy job to forget |

If the dashboard only needs counts and totals, a per-minute summary table the ordering service maintains removes the estimation problem altogether.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn on asynchronous auto-update so statistics refresh more often?
>
> **Quick answer:** Async changes *who waits* for an update, not *when* one triggers. The threshold is the same, so the histogram would still be stale at lunchtime. The fix is amendment or a targeted refresh.

> 🔗 **Go deeper:** [Statistics: the optimiser's traffic data](#db-execution-plans/h-statistics-the-optimiser-s-traffic-data) · [Statistics freshness and modification counters](#db-execution-plans/h-5-statistics-freshness-and-modification-counters) · [Compatibility level, PSP and Query Store hints](#db-execution-plans/h-6-compatibility-level-psp-and-query-store-hints)

### Q580. Synchronous statistics update stalls check-in

> **Scenario.** An airline's check-in service times out for 50 seconds at random peak moments. Query Store shows no plan change, but the stalls line up with automatic statistics updates on a 4-billion-row passenger-segment table, triggered by the very query that waits. Why does the query wait, and what do you change?

#### Architectural answer

**1. Root cause / core challenge**

Automatic statistics updates are **synchronous by default**. When a query compiles and finds a statistic it needs past its modification threshold, the optimiser updates that statistic first. Then it compiles and runs. Learn spells it out: with synchronous updates, the query optimiser waits for updated statistics before compiling and executing the query.

The threshold arithmetic explains "random peak moments". At compatibility level 130 and above, the trigger is `MIN(500 + 0.20n, SQRT(1000n))`. For n = 4 billion that is √(4 × 10¹²), exactly 2,000,000 modifications. At an illustrative 1,000 segment updates a second at peak, the threshold is crossed about every 33 minutes. Whichever check-in request compiles next becomes the unlucky one.

Sampling a 4-billion-row table takes tens of seconds. It is worse if someone set `PERSIST_SAMPLE_PERCENT` with a high sample, because auto-update reuses the persisted rate.

Query Store shows no plan change because none happened. The data distribution barely moved, so the new statistics produced the same plan. The time went into waiting *before* compilation.

How to prove it:

- During a stall, `sys.dm_exec_requests` shows the request on `WAIT_ON_SYNC_STATISTICS_REFRESH` (SQL Server 2019 and later).
- `last_updated` in `sys.dm_db_stats_properties` matches the stall times.
- An Extended Events session on automatic statistics events confirms which statistic and how long (check the event name for your platform).
- `persisted_sample_percent` reveals any inherited large sample.

```mermaid
sequenceDiagram
    participant App as Check-in API
    participant QO as Query optimiser
    participant Bg as Background stats task
    App->>QO: Query arrives, 2 million modifications crossed
    Note over QO: Sync mode samples 4 billion rows first
    QO-->>App: Result after about 50 seconds
    App->>QO: Same query with async update on
    QO->>Bg: Queue the statistics update
    QO-->>App: Compiled on existing stats, normal latency
    Bg->>QO: Low-priority schema lock, new stats swapped in
```

**2. Production architectural fix**

1. **Switch to asynchronous updates.**
   - Set `AUTO_UPDATE_STATISTICS_ASYNC ON`, with `AUTO_UPDATE_STATISTICS` still on. Queries then compile with the existing statistics while a background request refreshes them.
   - Learn recommends this exactly when client timeouts come from queries waiting on statistics.
2. **Remove the new blocking risk.** The background update needs a schema modification lock on the statistics to publish them, which can block compiles. Enable the `ASYNC_STATS_UPDATE_WAIT_AT_LOW_PRIORITY` database-scoped configuration (Azure SQL Database, Managed Instance and SQL Server 2022+). It queues that lock at low priority and gives up after several minutes rather than block.
3. **Move the work off-peak.** A nightly job updates this table's important statistics with an explicit sample sized by testing. That resets `modification_counter`, so the 2-million threshold is rarely crossed during morning peaks.
4. **If the table is partitioned by flight date**, make the statistics incremental. Then refresh only recent partitions with `RESAMPLE ON PARTITIONS`, not the full 4 billion rows.
5. **Keep synchronous updates where they are right.** After bulk loads or mass updates, run `UPDATE STATISTICS` explicitly as the last step of the load.
6. **Guardrail.**
   - Alert on any `WAIT_ON_SYNC_STATISTICS_REFRESH` time.
   - Track the age of the hot table's statistics against its modification counter.
   - Don't scatter `NORECOMPUTE`. Learn warns it can produce suboptimal plans.

```sql
ALTER DATABASE CURRENT SET AUTO_UPDATE_STATISTICS_ASYNC ON;
ALTER DATABASE SCOPED CONFIGURATION SET ASYNC_STATS_UPDATE_WAIT_AT_LOW_PRIORITY = ON;

-- Off-peak, sample size found by testing (illustrative)
UPDATE STATISTICS dbo.PassengerSegment (IX_Segment_Flight) WITH SAMPLE 2 PERCENT;

SELECT s.name, sp.last_updated, sp.modification_counter, sp.persisted_sample_percent
FROM sys.stats AS s
CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) AS sp
WHERE s.object_id = OBJECT_ID(N'dbo.PassengerSegment');
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Async auto-update | No request waits on statistics | First compiles after the threshold use stale statistics |
| Low-priority lock wait | Compiles aren't blocked | An update can be abandoned and wait for the next trigger |
| Scheduled off-peak updates | Peak stays clean and predictable | A job to own; it must finish before the morning wave |
| Incremental statistics | Minutes, not a full table sample | Needs aligned partitions; the merged histogram is still 200 steps |

Stay synchronous for tables whose distribution shifts sharply between loads. There, a stale plan costs more than the wait.

#### Follow-up question and quick answer

> **Follow-up:** Async is on, yet a stall recurs at a lower level. What else would you look at?
>
> **Quick answer:** Check whether the stall is now compile blocking behind the background request's schema lock, which the low-priority setting addresses. Also check whether the procedure loads a local temp table on that path: Learn says statistics on local temp tables always update synchronously, whatever the database setting.

> 🔗 **Go deeper:** [Statistics freshness and modification counters](#db-execution-plans/h-5-statistics-freshness-and-modification-counters) · [Query Store: the flight recorder](#db-execution-plans/h-query-store-the-flight-recorder)

### Q581. Automatic index creation across 300 tenants

> **Scenario.** A SaaS team wants to switch on automatic index creation across 300 tenant databases because the missing-index views list 2,000 suggestions, although Azure SQL ships with that option off. What goes wrong with automatic or suggestion-driven indexing at this scale, and what process do you put in its place?

#### Architectural answer

**1. Root cause / core challenge**

The premise is right. Learn states the Azure defaults: FORCE_LAST_GOOD_PLAN on, CREATE_INDEX off, DROP_INDEX off. Automatic tuning itself is not reckless: it applies changes at low utilisation, validates them over 30 minutes to 72 hours, and reverts any change that doesn't help. The problem is that each database tunes alone, while a SaaS product needs one schema.

- **Schema drift.** 300 databases end up with 300 different index sets that exist in no migration. The next migration that alters an indexed column, or adds an overlapping index, behaves differently per tenant.
- **The biggest tenants get nothing.** Learn says no index recommendation is made where the clustered index or heap is over 10 GB, or where the index would push space use past 90% of the maximum data size.
- **The 2,000 suggestions are not 2,000 indexes.** Learn lists the limits of the missing-index feature. Each suggestion is an estimate for one query and is never tested afterwards. It gives no key-column order, does no cost-benefit check on wide INCLUDE lists, and repeats similar variants across queries. Collection stops at 600 groups, and the data is cleared on restart or failover, or whenever the table's metadata changes.
- **Writes pay.** Learn notes that every nonclustered index adds cost to inserts, updates and deletes. No suggestion weighs that.

How to prove it: group the suggestions by table and equality columns. A few dozen distinct shapes usually account for most rows. Then check `sys.dm_db_index_usage_stats` writes against reads on the hot tables.

**2. Production architectural fix**

1. **Keep CREATE_INDEX off at the server and set every database to inherit.** Learn recommends server-level configuration for large fleets. Keep FORCE_LAST_GOOD_PLAN on. Advisor recommendations still appear when CREATE_INDEX is off, so use them as an input.
2. **Harvest centrally.** A fleet job collects missing-index rows and Query Store plans that contain missing-index requests. Learn shows how to read these from Query Store, which survives failovers. Store them with the tenant, query hash and estimated improvement.

```sql
-- Run per tenant by the fleet job (adapted from Learn's DMV query).
SELECT DB_NAME() AS tenant_db, mid.statement AS table_name,
       mid.equality_columns, mid.inequality_columns, mid.included_columns,
       migs.user_seeks + migs.user_scans AS uses,
       migs.avg_total_user_cost * migs.avg_user_impact
         * (migs.user_seeks + migs.user_scans) AS est_improvement
FROM sys.dm_db_missing_index_groups AS mig
JOIN sys.dm_db_missing_index_group_stats AS migs
  ON migs.group_handle = mig.index_group_handle
JOIN sys.dm_db_missing_index_details AS mid
  ON mid.index_handle = mig.index_handle;
```

3. **Consolidate per table, not per query.** Rank shapes by how many tenants ask and by total reads. Merge overlapping variants, put equality columns first (most selective leftmost), trim the INCLUDE lists, and compare left prefixes with the existing indexes. Often the right answer is to widen an existing index with `DROP_EXISTING`.
4. **Test on production-shaped copies.** Use one large tenant and one typical tenant. Record Query Store reads and duration before and after, plus write latency on the hot tables.
5. **Ship as a normal migration.** Use one versioned script for every tenant, rolled out in rings (canary tenants first). Build the index online and, for big tables, resumably. Treat it like any other schema change, as in [Q473](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas).
6. **Guardrails.**
   - A nightly drift check compares `sys.indexes` with the schema manifest and flags extra or missing indexes.
   - Set an index budget per hot table (for example five or six; illustrative).
   - Run a quarterly unused-index review. Remember that the usage counters reset on restart.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| CREATE_INDEX on everywhere | No human effort, validated per database | Drift, no help above 10 GB, indexes outside source control |
| Apply suggestions verbatim | Fast | Duplicates, wide indexes, write tax |
| Consolidated, migrated indexes | One schema, tested, reversible | A DBA review cycle and rollout time |

If the tenant databases really do differ (single-tenant installs with custom modules), turning on automatic tuning per database, with exported history, is reasonable. It isn't reasonable for a uniform product.

#### Follow-up question and quick answer

> **Follow-up:** One enterprise tenant needs an index that nobody else does. Do you add it everywhere?
>
> **Quick answer:** No. Add it as a named, tenant-scoped migration recorded in the manifest, so the drift check expects it. If the list of exceptions grows, that tenant probably belongs on its own tier or pool with its own schema variant.

> 🔗 **Go deeper:** [The missing-index DMVs: useful, and naive](#db-indexing/h-the-missing-index-dmvs-useful-and-naive) · [Write amplification: the index tax](#db-indexing/h-write-amplification-the-index-tax) · [Automatic tuning: what's on](#db-indexing/h-9-automatic-tuning-what-s-on)

### Q582. Temp table churn and tempdb latch waits

> **Scenario.** A quick-service restaurant chain's ordering platform on SQL Server 2019 VMs creates and drops thousands of temp tables a second during promotions. CPU is moderate, yet sessions queue on PAGELATCH waits in tempdb. Which tempdb structures are contended, and which configuration and code changes do you make?

#### Architectural answer

**1. Root cause / core challenge**

PAGELATCH waits are not disk waits. They are sessions queueing for the same in-memory page. Every temp table create and drop touches two kinds of shared page in tempdb:

- **Allocation pages.** PFS (page 1 of each file, then every 8,088 pages), GAM (page 2) and SGAM (page 3) track which pages and extents are free. With few data files, every allocation hits the same few pages. SQL Server 2016 removed mixed extents in tempdb, and 2019 made PFS updates concurrent by default. The concurrent GAM and SGAM updates only arrived in SQL Server 2022, so on 2019 the GAM pages can still be hot.
- **System metadata tables.** Each create and drop inserts and deletes rows in tempdb's catalog tables. At thousands a second, this temporary-object metadata contention is often the real limit on 2019.

That is why CPU stays moderate: the threads are waiting in line, not working.

How to prove it: decode `wait_resource` for the waiting requests. Learn's diagnostic query joins `sys.dm_exec_requests` to `sys.fn_PageResCracker` and `sys.dm_db_page_info`. It returns rows if the waits are on system tables (metadata contention). If instead the page types are PFS, GAM or SGAM, the contention is on allocation pages.

**2. Production architectural fix**

1. **Fix the file layout first, because it's cheap.** Follow Learn's guidance:
   - With eight or fewer logical processors, use one data file per processor. Above eight, start with eight files.
   - If contention remains, add files in multiples of four.
   - Make every file the same size with the same growth, because proportional fill favours the emptier file. Pre-size the files so promotions never autogrow.
2. **Don't add trace flags 1117 or 1118.** Since 2016 their behaviour is the default for tempdb. Patch to the latest CU.
3. **If the diagnostic shows metadata contention, enable memory-optimised tempdb metadata.** It needs a restart. Learn advises enabling it only when metadata contention significantly hurts, and binding tempdb to a resource pool to cap the XTP memory. Know the limits first: no columnstore indexes on temp tables, and error 41317 if a transaction touches memory-optimised tables in a user database and tempdb system views together.

```sql
-- Shape only: check the current docs. Needs a service restart.
CREATE RESOURCE POOL tempdb_meta_pool WITH (MAX_MEMORY_PERCENT = 20); -- illustrative
ALTER RESOURCE GOVERNOR RECONFIGURE;
ALTER SERVER CONFIGURATION SET MEMORY_OPTIMIZED TEMPDB_METADATA = ON
    (RESOURCE_POOL = 'tempdb_meta_pool');
-- After restart: SELECT SERVERPROPERTY('IsTempdbMetadataMemoryOptimized');

-- Code: a cacheable temp table inside a procedure, with an inline, unnamed index.
CREATE TABLE #basket (LineId int NOT NULL PRIMARY KEY, Sku int NOT NULL,
                      Qty int NOT NULL, INDEX ix_sku NONCLUSTERED (Sku));
```

4. **Let SQL Server reuse temp tables.** Since 2016, temp tables and table variables are cached, which cuts allocation and metadata work. Caching is lost when you run DDL on the table after creating it, or give it a named constraint. Declare indexes inline in `CREATE TABLE`, not with a later `CREATE INDEX`. Microsoft's guidance on these rules is in older material, so check them for your build. Create temp tables inside stored procedures rather than ad-hoc batches.
5. **Remove tempdb from the hottest path.** Learn says memory-optimised table variables involve no tempdb use or contention. Turn the per-order scratch tables into a `MEMORY_OPTIMIZED` table type. On SQL Server that needs a `MEMORY_OPTIMIZED_DATA` filegroup. Better still, question each temp table: many basket-pricing steps can be one set-based statement.
6. **Guardrail.** Alert on PAGELATCH waits on database ID 2, and load-test the next promotion's peak create rate before it goes live.

**3. Key trade-offs**

- **More files:** no code change and quick. It barely helps metadata contention.
- **Memory-optimised metadata:** often removes the metadata wall. It needs a restart, adds out-of-memory risk without a pool cap, and blocks columnstore on temp tables.
- **Memory-optimised table types:** no tempdb at all. They need an index per type, a filegroup and memory headroom.
- **Upgrading to 2022 or later:** gains concurrent GAM and SGAM updates. It's a project, not a hotfix.

#### Follow-up question and quick answer

> **Follow-up:** Would you swap every temp table for a table variable to avoid the contention?
>
> **Quick answer:** No. Ordinary table variables also live in tempdb, so they hit the same pages. Only memory-optimised table variables avoid tempdb. Swapping blindly can also make plans worse on large row counts.

> 🔗 **Go deeper:** [Extents and allocation maps: how pages are handed out](#db-storage-internals/h-extents-and-allocation-maps-how-pages-are-handed-out) · [Pages: the 8 KB crate](#db-storage-internals/h-pages-the-8-kb-crate)

### Q583. Runaway cross join fills a shared tempdb

> **Scenario.** On a university's shared SQL Server reporting instance, one analyst's runaway cross join filled tempdb to 1.2 TB and every application on the instance failed for 40 minutes. How do SQL Server 2025's tempdb space resource governance and Resource Governor change your design, and what else do you need?

#### Architectural answer

**1. Root cause / core challenge**

tempdb is one database shared by the whole instance. The cross join's sorts, hashes and spools spilled into internal worktables until the data files hit the disk limit. After that, every session that needed tempdb failed, including the applications' sorts, temp tables and RCSI version store.

Before SQL Server 2025 there was no per-workload cap on tempdb space, only on CPU, memory grants and concurrency. Killing the query probably did not end the outage at once, because a huge transaction rollback takes time. Treat that part as a hypothesis and confirm it from the error log timeline.

How to prove it:

- `sys.dm_db_task_space_usage` and `sys.dm_db_session_space_usage` show the culprit's internal-object pages.
- `tempdb.sys.dm_db_file_space_usage` splits usage into user objects, internal objects and version store.
- The error log shows when space ran out and when it came back.

**2. Production architectural fix**

1. **Classify first, limit second.** Create workload groups for analysts, each application and maintenance. Write a classifier in `master` that routes by login, group or application name. Learn notes that `tempdb_data_space_kb` and `peak_tempdb_data_space_kb` in `sys.dm_resource_governor_workload_groups` are tracked even without limits. Watch them for a couple of weeks to find each group's real peak.
2. **Cap the analysts' tempdb space.** Set `GROUP_MAX_TEMPDB_DATA_MB`, or `GROUP_MAX_TEMPDB_DATA_PERCENT`. When a request would push its group past the limit, Resource Governor aborts that request with error 1138. It also bumps `total_tempdb_data_limit_violation_count` and fires the `tempdb_data_workload_group_limit_reached` event. Other groups carry on.

```sql
-- Shape only: check the current docs. Sizes are illustrative.
CREATE RESOURCE POOL analyst_pool WITH (MAX_CPU_PERCENT = 40, MAX_MEMORY_PERCENT = 30);
CREATE WORKLOAD GROUP analysts
  WITH (GROUP_MAX_TEMPDB_DATA_MB = 150000,
        REQUEST_MAX_MEMORY_GRANT_PERCENT = 10, MAX_DOP = 4)
  USING analyst_pool;
GO
CREATE FUNCTION dbo.rg_classifier() RETURNS sysname WITH SCHEMABINDING AS
BEGIN
  RETURN CASE WHEN APP_NAME() LIKE N'%Report Builder%' THEN N'analysts'
              ELSE N'default' END;
END;
GO
ALTER RESOURCE GOVERNOR WITH (CLASSIFIER_FUNCTION = dbo.rg_classifier);
ALTER RESOURCE GOVERNOR RECONFIGURE;
```

3. **Get the percent rules right.** Percent limits are enforced only in two layouts: every data file has a finite `MAXSIZE` with autogrowth, or every file is pre-grown with growth set to zero. Otherwise you get warning 10989 and no enforcement. A new instance's default (unlimited `MAXSIZE`, growth on) does not qualify. After resizing files, run `RECONFIGURE` again.
4. **Close what the feature doesn't cover.**
   - The version stores are not governed. Neither is the tempdb log: Learn suggests enabling ADR in tempdb (new in 2025, restart needed).
   - The limit governs data-file space, not the volume. Put tempdb on its own pre-sized volume.
   - Avoid capping `default` unless the classifier routes everything else elsewhere. The group limits may add up to more than 100%.
5. **Contain the rest of the blast radius.**
   - Use `GROUP_MAX_REQUESTS` for analyst concurrency.
   - `REQUEST_MAX_CPU_TIME_SEC` only raises an event on SQL Server, unless trace flag 2422 is on, in which case it aborts with error 10961.
   - Resource Governor is now in Standard edition, so licensing no longer blocks this.
6. **Separate workloads.** Ad-hoc analysis belongs on a readable secondary, a separate reporting copy, or a mirror into Fabric. The applications shouldn't share an instance with exploratory SQL.
7. **Monitor.** Alert on tempdb free space and on each group's peak against its limit. Treat a burst of 1138 errors as a signal to coach the analyst, not to raise the cap.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Fixed MB cap | Simple, works with any file layout | Must change when tempdb is resized |
| Percent cap | Scales with tempdb | Strict file-layout rules |
| Tight analyst cap | Apps protected | Legitimate big reports fail with 1138 |
| Separate reporting replica | Real isolation | Licences, replication lag, another estate to run |

#### Follow-up question and quick answer

> **Follow-up:** Analysts share one service login through the BI tool. How do you classify them?
>
> **Quick answer:** Classify on the application name or a dedicated connection-string login per tool, since a classifier sees only session attributes. Better still, have the BI tool connect with the user's own Entra identity, so you can route by group and audit by person.

> 🔗 **Go deeper:** [Hard boundaries and costs](#db-storage-internals/h-hard-boundaries-and-costs) · [Q47. ShopScale's tempdb fills up](#db-interview-tier3/h-q47-storage-used-on-shopscale-s-azure-sql-order-database-jumps-400-gb-in-six-hours-and-the-on-premises-warehouse-s-tempdb-fills-up-the-same-night-find-out-why)

## Locking, deadlocks, version stores and partitioning (Q584–Q591)

### Q584. New index that turned reads into deadlocks

> **Scenario.** A pharmacy chain's stock service on SQL Server VMs logs 300 deadlocks an hour after a new non-clustered index made the stock-lookup query fast. Each deadlock pairs that SELECT with an UPDATE on the same rows. Why did a faster read path create deadlocks, and which fix do you pick?

#### Architectural answer

**1. Root cause / core challenge**

The new index changed the order in which the two statements lock the same row.

- **Before:** the SELECT scanned the clustered index. Reader and writer met on one structure, so they could block each other but never form a cycle.
- **Now:** the SELECT seeks the new nonclustered index, then does a key lookup into the clustered index for the columns the index lacks: NCI first, then CI.
- **The UPDATE:** it changes `QtyOnHand`, which the new index includes. So it takes X on the clustered row, then X on the matching index row: CI first, then NCI.

Under locking READ COMMITTED, the reader can hold its shared lock on the index row while it fetches the base row. Opposite orders on two resources form a cycle, and the deadlock monitor kills one with error 1205. Faster reads also meant more of them in flight, so the overlap window was hit 300 times an hour.

```mermaid
sequenceDiagram
    participant R as Stock lookup SELECT
    participant N as New nonclustered index
    participant C as Clustered index
    participant U as Stock UPDATE
    R->>N: S lock on index key, seek
    U->>C: X lock on row, update QtyOnHand
    R->>C: Key lookup wants S, waits for UPDATE
    U->>N: Maintain index key wants X, waits for SELECT
    Note over R,U: Cycle. Deadlock monitor kills one with error 1205
```

How to prove it: pull `xml_deadlock_report` from the `system_health` session. Each graph shows two KEY resources on the same object with different index IDs. The SELECT's plan in Query Store shows the Key Lookup operator.

**2. Production architectural fix**

1. **Mitigate.** Make sure both callers retry error 1205 with a short, randomised delay, as Learn recommends. The UPDATE path must be safe to repeat. See [Q462](#sa-m10/h-q462-retrying-strategy-rejects-explicit-transactions) for retries around explicit transactions in EF Core.
2. **Pick the index fix first.** Learn calls nonclustered index tuning the lowest-risk way to prevent deadlocks, because it needs no query rewrite. Make the index covering, so the SELECT never touches the clustered index and the cycle can't form:

```sql
-- Online builds need an edition that supports them; check the current docs.
CREATE NONCLUSTERED INDEX IX_Stock_Store_Sku
ON dbo.Stock (StoreId, Sku)
INCLUDE (QtyOnHand, QtyReserved, BinLocation, ReorderLevel)
WITH (DROP_EXISTING = ON, ONLINE = ON);
```

   Check the INCLUDE list against the full SELECT list, including columns added since. If the index exists only for a lookup that doesn't need `QtyOnHand`, the alternative is to remove that column from the index. Then the UPDATE no longer touches it.
3. **Then turn on RCSI as the durable fix.** With `READ_COMMITTED_SNAPSHOT` on, readers take no shared locks, and Learn recommends it unless the application relies on readers blocking. Before switching, find any code that reads stock and then decides. That logic must use a conditional `UPDATE ... WHERE QtyOnHand >= @n` or an `UPDLOCK` read, not a plain SELECT. RCSI adds version-store load in tempdb, so size tempdb for it.
4. **On SQL Server 2025, consider optimized locking.** It needs ADR. Locks are released as each row is updated, which further cuts writer-writer deadlocks. It's off by default on SQL Server.
5. **Guardrails.**
   - Add a deadlock-rate alert on the `system_health` data.
   - Add a pre-release check: any new index on a hot write table gets a concurrency test with the real read and write mix, not just a read benchmark.

**3. Key trade-offs**

| Fix | Gain | Cost |
|---|---|---|
| Covering index | Kills this cycle, no code change | Wider index, more write cost, must track the SELECT list |
| RCSI | Removes reader-writer deadlocks broadly | Semantics change, version store in tempdb |
| NOLOCK on the SELECT | Quick | Dirty and missed reads on stock figures; reject |
| DEADLOCK_PRIORITY LOW on the SELECT | The UPDATE always wins | Deadlocks continue; it only picks the victim |

#### Follow-up question and quick answer

> **Follow-up:** After RCSI, a few deadlocks remain between two UPDATE paths. Why?
>
> **Quick answer:** RCSI removes reader locks only, so writers still conflict. Learn notes that under RCSI, deadlocks shift to writer-writer pairs. Make both writers touch rows in the same order (for example sorted by StoreId and Sku), keep transactions short, and on 2025 test optimized locking.

> 🔗 **Go deeper:** [Non-clustered indexes and the key lookup](#db-indexing/h-non-clustered-indexes-and-the-key-lookup) · [Reading a deadlock graph](#db-concurrency/h-reading-a-deadlock-graph) · [A systematic method for eliminating deadlocks](#db-concurrency/h-a-systematic-method-for-eliminating-deadlocks)

### Q585. Serializable upsert that deadlocks under load

> **Scenario.** A media-subscription service upserts entitlements with `IF NOT EXISTS` followed by INSERT inside a SERIALIZABLE transaction, as its fix for duplicate rows. During a promotion spike, 8% of upserts die as deadlock victims. What lock pattern causes this, and how do you make the upsert both safe and deadlock-free?

#### Architectural answer

**1. Root cause / core challenge**

SERIALIZABLE did stop the duplicates, but it also created a classic conversion deadlock on a key range.

1. Session A runs `IF NOT EXISTS (SELECT ... WHERE SubscriberId = @s AND ProductCode = @p)`. The row doesn't exist, so under SERIALIZABLE it takes a **RangeS-S** lock on the next key in the index. That protects the gap where the row would go.
2. Session B runs the same check for the same or a nearby key. Learn's compatibility matrix shows RangeS-S is compatible with RangeS-S, so B gets its own lock on the same gap.
3. A tries to INSERT and needs **RangeI-N** on that gap. That is incompatible with B's RangeS-S, so A waits.
4. B tries to INSERT and waits on A's RangeS-S. That is a cycle, and one session dies with error 1205.

Why 8% and not just true duplicates? The range lock covers the whole gap up to the next existing key, not one value. During a promotion, new entitlements for different subscribers with neighbouring keys share gaps, plus client retries and double-taps. Learn's own example: looking up a missing "Bill" locks the range from "Ben" to "Bing".

```mermaid
sequenceDiagram
    participant A as Upsert A
    participant IX as Entitlement index gap
    participant B as Upsert B
    A->>IX: IF NOT EXISTS takes RangeS-S
    B->>IX: IF NOT EXISTS takes RangeS-S, compatible
    A->>IX: INSERT needs RangeI-N, waits on B
    B->>IX: INSERT needs RangeI-N, waits on A
    Note over A,B: Cycle. One victim gets error 1205
```

How to prove it: the deadlock graph shows RangeS-S held and RangeI-N requested on the same KEY resource by both sessions.

**2. Production architectural fix**

1. **Put the safety net in the schema.** Add a unique index on `(SubscriberId, ProductCode)`. Correctness should never rest on isolation level alone.
2. **Take the right lock up front.** Read with `UPDLOCK, HOLDLOCK`; Learn notes HOLDLOCK is equivalent to SERIALIZABLE. That takes **RangeS-U**, which Learn's matrix shows is *not* compatible with another RangeS-U. So B waits at the check instead of deadlocking at the insert. When A commits, B finds the row and updates it. Learn's general advice for conversion deadlocks is the same: select with `UPDLOCK`, then modify. Keep the session at READ COMMITTED and scope the hint to this one table:

```sql
SET XACT_ABORT ON;
BEGIN TRAN;
UPDATE dbo.Entitlement WITH (UPDLOCK, SERIALIZABLE)
   SET ExpiresAt = @ExpiresAt, UpdatedAt = SYSUTCDATETIME()
 WHERE SubscriberId = @SubscriberId AND ProductCode = @ProductCode;
IF @@ROWCOUNT = 0
    INSERT dbo.Entitlement (SubscriberId, ProductCode, ExpiresAt, UpdatedAt)
    VALUES (@SubscriberId, @ProductCode, @ExpiresAt, SYSUTCDATETIME());
COMMIT;
```

   "Update first" makes the common path (the row exists) a single statement.
3. **Or skip range locks entirely: insert first, catch the duplicate.** Under READ COMMITTED, try the INSERT. On error 2627 or 2601 (duplicate key), run the UPDATE. The unique index serialises the race. This works best when most upserts are new rows.
4. **Avoid MERGE as the "atomic upsert".** Learn says HOLDLOCK on a MERGE prevents unique-key violations. It also warns that MERGE can bring complex concurrency issues at scale and should be tested thoroughly. The two-statement pattern is easier to reason about.
5. **Make the caller idempotent.** Give each grant a key, such as the promotion and subscriber, so a retried request is harmless. See [Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit). Keep the transaction to these statements only, with no remote calls inside. Retry 1205 with jitter as a backstop.
6. **Guardrails.** Alert on deadlocks per minute. Before each promotion, load-test with skewed keys and duplicate submissions.

**3. Key trade-offs**

| Pattern | Safe | Deadlock-free | Cost |
|---|---|---|---|
| IF NOT EXISTS under SERIALIZABLE | Yes | No | Today's 8% |
| UPDLOCK, HOLDLOCK check | Yes | For this pattern | Same-gap upserts queue briefly |
| Insert, catch duplicate | Yes, via the unique index | Yes | Exception cost when collisions are common |
| MERGE with HOLDLOCK | Yes | Usually | Harder to reason about; test heavily |

#### Follow-up question and quick answer

> **Follow-up:** Does optimized locking in SQL Server 2025 remove this deadlock without code changes?
>
> **Quick answer:** Don't count on it. Learn says lock hints and SERIALIZABLE are still honoured, and lock after qualification is skipped when hints like `UPDLOCK` or `HOLDLOCK` are used. The range locks that cause this cycle remain. Fix the pattern, then enjoy optimized locking elsewhere.

> 🔗 **Go deeper:** [Lock modes and compatibility](#db-concurrency/h-lock-modes-and-compatibility) · [Isolation levels and the anomalies they allow](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow) · [The atomic reserve and the batched expiry](#db-concurrency/h-7-the-atomic-reserve-and-the-batched-expiry)

### Q586. RCSI breaks a check-then-insert policy number

> **Scenario.** A pension provider upgrading a 15-year-old administration app to SQL Server 2025 wants RCSI and optimized locking to end years of blocking. Some code relies on readers waiting for writers, including a check-then-insert that issues policy numbers. Do you switch them on, and how do you find what breaks first?

#### Architectural answer

**1. Root cause / core challenge**

Under locking READ COMMITTED, the default in SQL Server, a reader takes shared locks and waits behind any uncommitted writer. For 15 years that wait has been an invisible serialiser. Picture `SELECT MAX(PolicyNo) + 1`, followed by an INSERT. Session B's SELECT reaches session A's uncommitted row and waits. When A commits, B sees A's number and picks the next one.

RCSI removes the wait. Learn says reads then take only schema-stability locks and read the last committed version. Both sessions read the same old maximum and compute the same number. You get a duplicate policy number, or a key violation if a constraint exists.

Optimized locking adds a second change. In SQL Server 2025 it is off by default, needs accelerated database recovery (ADR), and its lock-after-qualification (LAQ) part only works under RCSI. With LAQ, an `UPDATE ... WHERE` checks its predicate against the latest committed version without waiting. Learn's own example shows a different final result from the same two transactions. Learn also warns that apps relying on strict execution order under RCSI should use stricter isolation or hints.

So the switch is right, but the risk lives in the code, not the setting. How to prove where it bites:

- **Before the change,** turn on the blocked process report and capture an Extended Events session over a busy week. Every SELECT that waits behind a writer today is a statement whose behaviour will change.
- **Grep the code** for `MAX(...)+1`, `IF EXISTS` / `IF NOT EXISTS` followed by INSERT, SELECT-then-UPDATE in one transaction, `READPAST` queue reads, and triggers that validate by reading other rows.

**2. Production architectural fix**

1. **Fix the known hazard first.** Every business key gets a unique constraint, so a duplicate fails loudly and never lands silently. Move policy numbers to a `SEQUENCE`. If the regulator needs gap-free numbers, use a counter row that you update atomically. That statement takes an exclusive lock, so it serialises under any isolation level:

```sql
-- Shape only — check the current docs.
ALTER TABLE dbo.Policy ADD CONSTRAINT UQ_Policy_No UNIQUE (PolicyNo);

-- Gaps allowed:
CREATE SEQUENCE dbo.PolicyNoSeq AS bigint START WITH 90000001 CACHE 50;
-- INSERT dbo.Policy (PolicyNo, ...) VALUES (NEXT VALUE FOR dbo.PolicyNoSeq, ...);

-- Gap-free: the row lock is held until commit, and a rollback undoes the increment.
DECLARE @n bigint;
UPDATE dbo.Counter SET @n = NextValue, NextValue = NextValue + 1
WHERE  Name = N'PolicyNo';
```

2. **Patch the rest by category.** Where code truly must wait for a writer, add `READCOMMITTEDLOCK` on that table. Learn's FAQ names this hint as the way to force blocking under RCSI. Use `UPDLOCK` for read-then-update, or make it one atomic statement. Learn notes these hints switch LAQ off for that table only, so use them sparingly.
3. **Enable in stages,** each with a soak period. Learn says each option needs no other active connections, so plan maintenance windows:
   - ADR first, then watch the persistent version store (PVS) in the user database. You can place it on its own filegroup.
   - RCSI next.
   - `OPTIMIZED_LOCKING = ON` last.
4. **Test what changed, not just what's fast.** Replay a captured production workload against a copy. Run concurrency tests that fire two sessions at every hazard on the list, and assert invariants: no duplicate numbers, balances reconcile.
5. **Guardrails.**
   - A code-review rule bans `MAX()+1` and unguarded check-then-act.
   - A nightly duplicate-key query runs against every business key.
   - Dashboards track PVS size, `LCK_M_S_XACT` waits, and the `lock_after_qual_stmt_abort` event.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| RCSI plus optimized locking | Readers stop blocking writers; far fewer locks and escalations | Behaviour change in hidden code paths; version store I/O and space |
| Hints on hot spots | Keeps the old semantics where they matter | Loses LAQ on those tables; hints become folklore |
| SEQUENCE | No contention | Gaps after rollbacks or restarts |
| Counter row | Gap-free | One hot row serialises all policy issuance |
| Opt-in SNAPSHOT only | Zero change for legacy code | Legacy readers still block, and LAQ needs RCSI |

#### Follow-up question and quick answer

> **Follow-up:** Can you roll back if month-end batch breaks after go-live?
>
> **Quick answer:** Yes. `READ_COMMITTED_SNAPSHOT` and `OPTIMIZED_LOCKING` can both be turned off again, though each needs exclusive access to the database. Rehearse the rollback, and leave ADR on, since disabling ADR requires optimized locking off first. Data written under the new behaviour stays written, which is why the unique constraints go in first.

> 🔗 **Go deeper:** [RCSI and snapshot isolation: reading old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions) · [Optimized locking: TID locking and lock after qualification](#db-concurrency/h-optimized-locking-tid-locking-and-lock-after-qualification) · [Isolation, versioning and optimized locking settings](#db-concurrency/h-6-isolation-versioning-and-optimized-locking-settings)

### Q587. SQL job queue blocking with 40 pollers

> **Scenario.** A print-and-mail company uses a SQL table as its job queue: 40 workers poll it every second with `SELECT TOP 1 ... ORDER BY Priority`, and blocking chains grow with every worker added. Do you fix the queue in SQL with locking hints and indexes, or move to a message broker?

#### Architectural answer

**1. Root cause / core challenge**

The queue is built as "read, then claim": `SELECT TOP 1 ... ORDER BY Priority`, then an `UPDATE` to mark the job taken. Three things go wrong.

- **Everyone wants the same row.** All 40 workers race for the job at the head of the queue. Without RCSI, each SELECT's shared locks queue behind the previous worker's exclusive lock, and the chain grows by one with every worker. With RCSI, they all read the same job. Two of them may claim it, or the losers block on the UPDATE.
- **No supporting index.** If no index matches `ORDER BY Priority` with the "ready" filter, every poll scans and sorts the table, touching and locking far more rows than one.
- **Two statements, one transaction.** Locks are held across the gap between read and claim, which also invites deadlocks.

Learn's own description of `READPAST` covers this case: it exists "primarily" for work queues, so a reader skips rows other transactions have locked. One trap: under RCSI a plain SELECT takes no row locks, so READPAST skips nothing. It works when combined with a locking hint such as `UPDLOCK`, or in the target table of an UPDATE or DELETE.

How to prove it:

- The blocking chain shows workers waiting on KEY locks for the same index key.
- The plan for the poll shows a scan plus a sort.
- Duplicate-print complaints match jobs claimed twice.

**2. Production architectural fix**

1. **Claim in one atomic statement.** Lock, skip and claim in a single UPDATE, and lease the job instead of holding a transaction open while printing:

```sql
-- Shape only — check the current docs.
WITH nextJob AS (
    SELECT TOP (1) JobId, Status, LeasedBy, LeaseUntil, Attempts
    FROM dbo.PrintJob WITH (ROWLOCK, UPDLOCK, READPAST)
    WHERE Status = 0                     -- ready
    ORDER BY Priority, CreatedAt)
UPDATE nextJob
SET Status = 1, LeasedBy = @worker, Attempts += 1,
    LeaseUntil = DATEADD(second, 300, SYSUTCDATETIME())
OUTPUT inserted.JobId, inserted.Attempts;

CREATE INDEX IX_PrintJob_Ready ON dbo.PrintJob (Priority, CreatedAt)
    WHERE Status = 0;                    -- small: claimed jobs leave it
```

2. **Make the lease the visibility timeout.**
   - A reaper resets `Status = 0` where `LeaseUntil` has passed.
   - Completion deletes the row, or moves it to a history table in small batches.
   - After N attempts, a job goes to a "poison" status for a human to look at.
   - Printing is not idempotent, so the worker records the printed batch ID before it confirms. A late duplicate is then detected, not reprinted.
3. **Stop polling empty tables every second.** Back off when nothing is found (illustrative: 1 s rising to 10 s), and keep the hot path short. Forty polls a second is trivial for an index seek.
4. **Decide on a broker with criteria, not fashion:**
   - **Stay in SQL** when jobs are created in the same transaction as the order, so there is no dual write. Also stay when operators need to query, reprioritise or cancel jobs with SQL, and when throughput is in the hundreds a second, not thousands.
   - **Move to Service Bus** when consumers span services, throughput grows, or you want dead-lettering, scheduled retries and peek-lock without building them. Then write jobs through a transactional outbox. Note that a Service Bus queue doesn't order by priority. Learn's Priority Queue pattern uses separate queues, or a topic with filtered subscriptions, each with its own consumers.
5. **Guardrails.**
   - Alert on the age of the oldest ready job, on expired leases and on the poison count.
   - Load-test with double today's workers. A correct queue holds latency flat as workers are added.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| SQL queue with hints | Transactional with business data, queryable, no new service | You own leases, retries, poison handling and polling cost; hints are easy to break in review |
| Service Bus | Peek-lock, DLQ, scheduling and scale built in | Outbox needed; priority means several queues; no ad hoc queries over jobs |
| Hybrid | SQL holds job state, Service Bus carries wake-up signals | Two systems to reconcile |

#### Follow-up question and quick answer

> **Follow-up:** Strict FIFO within a priority matters for some mail runs. Does READPAST break it?
>
> **Quick answer:** Yes, slightly. A worker skips a locked job and takes the next one, so completion order isn't strict. If a run must stay ordered, give it a sequence and claim whole runs, not single jobs, or use Service Bus sessions keyed by run so one consumer owns it.

> 🔗 **Go deeper:** [PeekLock: a library loan with a due date](#messaging-service-bus/h-peeklock-a-library-loan-with-a-due-date) · [Question zero: do you need a broker at all?](#messaging-choosing/h-question-zero-do-you-need-a-broker-at-all) · [Q212. Outbox relay polling a 90-million-row table](#sa-m05/h-q212-outbox-relay-polling-a-90-million-row-table)

### Q588. Partition-level lock escalation causes purge deadlocks

> **Scenario.** To stop a nightly purge escalating to a table lock, a fleet-telematics team set LOCK_ESCALATION to AUTO on its partitioned trips table. Blocking dropped, but deadlocks between the purge and trip ingestion jumped from none to 200 a night. Why did partition-level escalation cause this, and what do you do instead?

#### Architectural answer

**1. Root cause / core challenge**

Escalation triggers when one statement takes about 5,000 locks on one table reference, or on one partition when `LOCK_ESCALATION = AUTO`. With the default `TABLE` setting, the purge escalated to one exclusive table lock. That caused heavy blocking, but almost no deadlocks: there was one resource, so everyone simply queued.

`AUTO` escalates to the HoBT, which means the partition. That creates several independent coarse resources, and two sessions can now each own one and want the other's. Learn's locking guide states this risk outright: HoBT locks "usually increase concurrency", but bring the potential for deadlocks when transactions locking different partitions each want to extend their exclusive locks to other partitions. It adds that `TABLE` granularity can occasionally perform better.

Here, the purge deletes trips older than the cutoff across several old partitions, partition by partition. Ingestion is mostly current, but late uploads from vehicles that were offline insert or close trips in older partitions. The purge holds an escalated X lock on partition 3 and moves on to partition 4. Ingestion already holds row locks in partition 4 and now needs a row in partition 3. That is a cycle, so error 1205. Before, escalation needed the whole table, so it either got it or failed and carried on with row locks.

```mermaid
sequenceDiagram
    participant P as Nightly purge
    participant E as Engine
    participant I as Trip ingestion
    P->>E: DELETE old trips in partition 3
    E-->>P: 5,000 row locks, escalate to X on partition 3
    I->>E: Close late trip in partition 4
    E-->>I: Row X lock in partition 4
    P->>E: Continue DELETE into partition 4
    Note over P,E: Waits on ingestion row lock
    I->>E: Insert late trip into partition 3
    Note over I,E: Waits on purge partition lock
    E-->>I: Deadlock, ingestion chosen as victim
```

How to prove it:

- Deadlock graphs from the `system_health` session, or Azure SQL's deadlock capture, show HoBT-level lock resources with partition IDs on one side and KEY locks on the other.
- The `lock_escalation` Extended Event, or `sys.dm_db_index_operational_stats` escalation counts, line up with the purge.

**2. Production architectural fix**

1. **Make the purge never escalate.** Delete in batches of about 2,000–4,000 rows (illustrative), each in its own short transaction. The lock threshold is never reached, and the partition-lock deadlock can't form. Set `DEADLOCK_PRIORITY LOW` on the purge so ingestion survives any leftover deadlock. Retry the purge batch on 1205.
2. **Purge by metadata, not rows.** Retention by trip date is exactly what partitioning is for:
   - `TRUNCATE TABLE ... WITH (PARTITIONS (n))` empties whole expired partitions.
   - Or switch them out to an archive table.
   - Both need aligned indexes and take a short Sch-M lock. Give SWITCH a `WAIT_AT_LOW_PRIORITY` clause, and run TRUNCATE under a short `LOCK_TIMEOUT`, so neither queues in front of ingestion.
   - Then merge the empty boundary.

   This needs the partition key to match the purge key. If the table is partitioned on upload time but purged on trip start, fix the key.
3. **Then return `LOCK_ESCALATION` to `TABLE`.** Once nothing escalates, `AUTO` buys nothing. `DISABLE` only trades this risk for lock memory.
4. **Make ingestion touch partitions in a fixed order.** Sort each late-upload batch by trip date before writing. The Learn guidance on deadlocks is consistent access order.
5. **Use optimized locking where you can.** It is always on in Azure SQL Database and opt-in on SQL Server 2025. Locks are released as each row is modified, so Learn says escalation becomes far less likely. It does not remove opposite-order deadlocks.
6. **Guardrails.** Alert on deadlocks per night and on escalation events. Add a pre-production check that fails if any purge or backfill job runs a statement touching more than the batch size.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Batched purge | Simple; no escalation, no new DDL | Runs longer, generates more log, and needs throttling |
| TRUNCATE or SWITCH by partition | Near-instant, minimal log | Needs aligned indexes and a matching partition key; a brief Sch-M lock |
| AUTO escalation | Less table-wide blocking | New deadlock class across partitions |
| DISABLE escalation | No escalation deadlocks | Lock memory pressure; Learn says table locks are still possible |

#### Follow-up question and quick answer

> **Follow-up:** Why not just add retry logic to ingestion and keep AUTO?
>
> **Quick answer:** Retries hide 200 failures a night and add latency to late uploads. And without idempotent writes, a retried "close trip" can double-apply. Remove the cause, then keep idempotent retries as a backstop.

> 🔗 **Go deeper:** [Lock escalation](#db-concurrency/h-lock-escalation) · [A systematic method for eliminating deadlocks](#db-concurrency/h-a-systematic-method-for-eliminating-deadlocks) · [The atomic reserve and the batched expiry](#db-concurrency/h-7-the-atomic-reserve-and-the-batched-expiry)

### Q589. Open reporting transaction grows the version store

> **Scenario.** A property portal's Azure SQL database grows by 600 GB in two days and nears its size limit, although row counts barely changed. A reporting session opened a transaction on Friday and never closed it. What is growing, why can it not be cleaned up, and what guardrails do you add?

#### Architectural answer

**1. Root cause / core challenge**

The growth is the **persistent version store (PVS)**, not the data. Accelerated database recovery (ADR) is always on in Azure SQL Database, and RCSI is on by default. Learn says that with ADR the version store lives in the user database, not tempdb. So every UPDATE and DELETE writes an old row version into the database's own data space.

Listing prices, availability flags and view counters change all day, so row counts stay flat while versions pile up.

A background cleaner removes versions that no active transaction could still need. The cleanup low-water mark is pinned by the oldest active transaction, and the reporting session's Friday transaction is that oldest one. Learn lists the causes of a large PVS:

- long-running active transactions;
- long snapshot scans;
- long queries on secondary replicas;
- aborted transactions.

Learn calls PVS large when it is far above its baseline or near 50% of database size.

Learn's locking guide also says Azure SQL Database terminates transactions that haven't written to the log for six hours. So don't assume it will save you. Whatever kept this one alive, such as a tool that writes inside its own transaction or a snapshot scan, the DMV will tell you. Check the current docs for the exact rule.

Second-order effects of the growth:

- Version chains get longer, so queries read more versions and burn CPU.
- If space runs out, Learn says UPDATE and DELETE fail while reads and INSERTs continue. For a portal, that means agents can't edit listings.

How to prove it, using Learn's diagnostic query:

```sql
-- Shape only — check the current docs.
SELECT pvss.persistent_version_store_size_kb / 1048576.0 AS pvs_gb,
       pvss.oldest_active_transaction_id,
       dt.database_transaction_begin_time AS oldest_tx_began,
       asdt.session_id                    AS snapshot_session,
       pvss.pvs_off_row_page_skipped_min_useful_xts
FROM sys.dm_tran_persistent_version_store_stats AS pvss
LEFT JOIN sys.dm_tran_database_transactions AS dt
       ON dt.transaction_id = pvss.oldest_active_transaction_id
LEFT JOIN sys.dm_tran_active_snapshot_database_transactions AS asdt
       ON asdt.transaction_sequence_num = pvss.min_transaction_timestamp
WHERE pvss.database_id = DB_ID();
```

**2. Production architectural fix**

1. **Mitigate now.** Confirm that the session and its host and program name belong to the reporting tool, tell its owner, and then `KILL` it. Learn's remedy is exactly that, "if allowed". Then:
   - Watch `persistent_version_store_size_kb` fall.
   - Use `sys.sp_persistent_version_cleanup` to start cleanup sooner.
   - Used space comes back first. Allocated space may stay until you shrink, so check the current docs before you shrink.
   - If the database is about to hit its limit before cleanup finishes, raise the max size temporarily.
2. **Fix the reporting connection.**
   - The tool must not wrap reads in `BEGIN TRAN`; use autocommit reads.
   - Set a command timeout, and close idle connections in the tool's pool.
   - Give it a dedicated login, so you can find and limit it.
3. **Move reporting off the primary.** Use read scale-out with `ApplicationIntent=ReadOnly`, or a replica or copy sized for it. Learn notes that long queries on secondaries can also hold up cleanup, so the same time limits apply there.
4. **Elastic pools.** Learn notes snapshot scans can delay PVS cleanup in other databases in the same pool. Isolate databases with long snapshot readers.
5. **Guardrails.**
   - Alert when the oldest active transaction is older than a threshold, for example 15 minutes (illustrative). Learn's sample uses 900 seconds as its duration threshold.
   - Alert when PVS is more than, say, 2× baseline.
   - Alert when used space is above 80% of max size.
   - Run an automated job that kills sessions from reporting logins with transactions older than one hour, and log what it killed.
   - Add a runbook step: check PVS first whenever size jumps without row growth.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Kill on a threshold | Bounded PVS | A long legitimate report dies; needs agreement and an exemption list |
| Read replica for reports | Primary isolated | Replica cost; replica queries can still delay cleanup |
| Raise max size | Buys time | Pays for space you'll reclaim; hides the cause |
| SNAPSHOT for reports | Consistent multi-query reports | Holds versions for the whole transaction, so keep them short |

#### Follow-up question and quick answer

> **Follow-up:** Would turning RCSI off have prevented this?
>
> **Quick answer:** Not reliably. With ADR always on in Azure SQL Database, the PVS also backs rollback and recovery, and any long open transaction pins cleanup. Turning RCSI off would bring back reader-writer blocking for every user to protect against one badly behaved tool. Limit the tool, not the engine.

> 🔗 **Go deeper:** [RCSI and snapshot isolation: reading old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions) · [Log health: usage, VLFs and what blocks reuse](#db-storage-internals/h-7-log-health-usage-vlfs-and-what-blocks-reuse) · [Q460. Anti-cheat call inside a transaction drains the pool](#sa-m10/h-q460-anti-cheat-call-inside-a-transaction-drains-the-pool)

### Q590. New index breaks the monthly partition switch

> **Scenario.** A card issuer's monthly job switches the oldest partition of a 6 TB transactions table out to an archive table. This month the switch failed and the fallback DELETE blocked authorisations for nine hours; a new index had been added that sprint. What broke the switch, and how do you make the sliding window robust?

#### Architectural answer

**1. Root cause / core challenge**

`ALTER TABLE ... SWITCH` is a metadata operation, so it only works when source and target have the same shape. Learn says the engine can switch quickly "when a table and its nonclustered indexes are in alignment". The long-standing SWITCH requirements on Learn (documented in the SQL Server 2008 R2 era; check the current docs) add more:

- The same columns and clustered index on both sides, on the same filegroup.
- Every nonclustered index on the target defined identically on the source, and every index aligned with its table.
- Compatible CHECK constraints.

The sprint's index most likely broke one of these in one of two ways:

1. **Non-aligned.** A unique index on, say, `AuthorisationRef` can't be partitioned without adding the partition column. Learn says a unique partitioned index must contain it. So the developer built it on PRIMARY, which leaves the table with a non-aligned index, and every SWITCH fails. `TRUNCATE ... WITH PARTITIONS` also needs aligned indexes, so that fallback is closed too.
2. **Schema drift.** The index was aligned but reached the archive table with different keys, or not at all.

The fallback did the real damage. An unbounded `DELETE` of a month of rows escalates to a table X lock, because `TABLE` is the default escalation, and authorisation inserts queue behind it while the log balloons. The developer did nothing wrong: the pipeline never checked the monthly job's preconditions.

How to prove it: the job's error names the index, and `sys.indexes` joined to `sys.data_spaces` shows any index on a filegroup rather than the partition scheme.

```mermaid
flowchart LR
    PR["Pull request adds index"] --> CHK{"Aligned and mirrored<br/>on archive table?"}
    CHK -- "No" --> FAIL["Build fails"]
    CHK -- "Yes" --> DEPLOY["Deploy both tables"]
    DEPLOY --> PRE["Monthly job: preflight<br/>shape compare"]
    PRE --> SW["SWITCH out with<br/>low-priority wait"]
    SW --> MERGE["MERGE old boundary,<br/>SPLIT next month"]
    PRE -- "Mismatch" --> PAGE["Page on-call,<br/>no DELETE fallback"]
```

**2. Production architectural fix**

1. **Mitigate.** Kill the DELETE and let its rollback finish. Rebuild the index on the partition scheme, then retry the switch in a quiet window. If `AuthorisationRef` must be globally unique, enforce it with a narrow non-partitioned lookup table written in the same transaction, or a key unique by construction. Never keep a non-aligned index on a sliding-window table.
2. **Make the archive table a generated twin.** Build its DDL from the source's metadata, or keep it in the same migration as the live table, so an index change ships to both or to neither.
3. **Add a CI and deployment check.** Fail the build if any index on a partitioned table isn't on the table's partition scheme, or if the source and archive index and constraint sets differ.
4. **Harden the job:**
   - **Preflight.** Compare the shapes, check that the target is empty and on the same filegroup, and check the CHECK constraint.
   - **Switch with a bounded wait.** Use `WAIT_AT_LOW_PRIORITY (MAX_DURATION = 5 MINUTES, ABORT_AFTER_WAIT = SELF)`. SWITCH needs a Sch-M lock on both tables, and SELF gives up rather than blocking authorisations.
   - **Then move the window.** MERGE the old boundary and SPLIT the next one while those partitions are empty, so no data moves.
   - **No fallback DELETE.** If it fails, page a human. If rows must go urgently, use a throttled batch delete of a few thousand rows per transaction, outside peak hours.
5. **Guardrails.** Rehearse the switch on a staging copy, alert two days ahead if preflight fails, and track empty future partitions so SPLIT never moves data.

```sql
-- Shape only — check the current docs.
ALTER TABLE dbo.CardTxn SWITCH PARTITION 1 TO dbo.CardTxnArchive
WITH (WAIT_AT_LOW_PRIORITY (MAX_DURATION = 5 MINUTES, ABORT_AFTER_WAIT = SELF));
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Strict alignment rule | Index shape never blocks SWITCH or TRUNCATE | Global unique keys need another mechanism |
| ABORT_AFTER_WAIT = SELF | Never blocks authorisations | The job may need several attempts |
| ABORT_AFTER_WAIT = BLOCKERS | Always completes | Kills in-flight authorisations; wrong for a card issuer |
| No DELETE fallback | Bounded blast radius | Retention may slip a day; agree that with compliance |

#### Follow-up question and quick answer

> **Follow-up:** Compliance says archived transactions must stay queryable for seven years. Does switching out break that?
>
> **Quick answer:** No. The archive table is still a table. Keep it partitioned by month with the same scheme, switching into it rather than into a heap, so old months can later go to cheaper storage or be purged with `TRUNCATE ... WITH PARTITIONS`. Put a view over the live and archive tables for investigators.

> 🔗 **Go deeper:** [Online index operations in SQL Server and Azure SQL](#db-schema-migrations/h-online-index-operations-in-sql-server-and-azure-sql) · [Lock timeouts: the one setting that would have saved five minutes](#db-schema-migrations/h-lock-timeouts-the-one-setting-that-would-have-saved-five-minutes) · [Lock escalation](#db-concurrency/h-lock-escalation)

### Q591. Date partitioning that slowed customer queries

> **Scenario.** A retailer partitioned its 2 TB orders table by order date to speed up queries, and its customer-history API got three times slower. Most queries filter by customer ID, and the team had to widen the primary key to include the date. Was partitioning the wrong tool, and what would you have done instead?

#### Architectural answer

**1. Root cause / core challenge**

Yes, for the stated goal it was the wrong tool. Learn lists partitioning's benefits as mostly manageability: switching subsets in and out, per-partition rebuilds, compression and truncation, and partition-level lock escalation. It says partitioning only *might* improve query performance, and only for queries that let the engine skip partitions. That is **partition elimination**, and it needs a predicate on the partitioning column.

The customer-history API filters on `CustomerId`, not `OrderDate`. Nonclustered indexes on a partitioned table are aligned by default, one B-tree per partition, so a seek on `CustomerId = @c` becomes one seek per partition, then a merge. Learn states it bluntly: a single-row seek or small range scan without the partitioning column "will need to perform as many seeks or scans as there are partitions", so partitioning "rarely improves performance in OLTP systems". `TOP`, `MIN` and `MAX` on other columns must also evaluate every partition. With, say, 36 monthly partitions (illustrative), a 3x slowdown is about what you'd expect.

The widened key is the second cost. A unique clustered index must explicitly include the partitioning column, so `(OrderId)` became `(OrderId, OrderDate)`. Uniqueness of `OrderId` alone is no longer enforced, foreign keys must carry the date, and every nonclustered row locator got wider.

How to prove it:

- In the actual plan, compare the partitions-accessed count before and after for the top customer query.
- `SET STATISTICS IO ON` shows logical reads growing with the partition count.
- Query Store's duration and reads for that query ID, before and after the change date.

**2. Production architectural fix**

1. **Ask what partitioning was for.** If nobody needs to archive by date, switch partitions out or tier old data, undo it. Rebuild the clustered index onto a non-partitioned scheme with `CREATE ... WITH (DROP_EXISTING = ON, ONLINE = ON)`. Restore a narrow `(OrderId)` primary key and an index on `(CustomerId, OrderDate DESC) INCLUDE (...)`. On 2 TB this is a size-of-data operation: run it in a quiet window, and check whether your statement qualifies for `RESUMABLE` (check the current docs).
2. **If you do need the sliding window, keep partitioning, but design for both workloads:**
   - Make the API pass a date range. "Last 24 months" lets the optimiser eliminate partitions.
   - Use fewer, coarser partitions (yearly, not monthly), so queries that can't eliminate any do fewer seeks.
   - Keep `OrderId` unique with a **non-aligned** unique nonclustered index. Learn names exactly this case as a reason for a non-aligned index.
3. **Know what non-aligned costs.** A partition switch needs the table and its indexes aligned, so every switch has to drop or disable the non-aligned index first, then rebuild it. Pick one design per table and write it down.
4. **On Azure SQL Database,** every partition sits on `PRIMARY`, the only filegroup provided. Filegroup tiering and piecemeal restore aren't available there, which removes two classic reasons to partition.
5. **Guardrail.** No partitioning change ships without the top 20 Query Store queries and their predicates. If most don't filter on the partitioning column, stop.

```sql
-- Shape only — check the current docs. Option 2: keep partitions, add one non-aligned
-- unique index for OrderId (blocks SWITCH until dropped or disabled).
CREATE UNIQUE NONCLUSTERED INDEX UX_Orders_OrderId
    ON dbo.Orders (OrderId)
    WITH (ONLINE = ON) ON [PRIMARY];

-- Aligned customer index: one seek per partition unless the query also bounds OrderDate.
CREATE NONCLUSTERED INDEX IX_Orders_Customer
    ON dbo.Orders (CustomerId, OrderDate DESC)
    INCLUDE (Status, Total)
    WITH (ONLINE = ON);

SELECT TOP (20) OrderId, OrderDate, Status, Total
FROM dbo.Orders
WHERE CustomerId = @c
  AND OrderDate >= DATEADD(MONTH, -24, SYSUTCDATETIME())   -- enables elimination
ORDER BY OrderDate DESC;
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Un-partition, good indexes | One seek per customer query, narrow key | A 2 TB rebuild; archiving becomes batched deletes |
| Partitioned, aligned only | Instant switch-out, per-partition maintenance | Seeks multiply by partition count |
| Partitioned plus non-aligned index | Fast customer seeks, unique OrderId | Drop or disable the index before every switch |
| Coarser partitions | Fewer seeks per query | Bigger units to switch and rebuild |

Choose partitioning when the dominant problem is moving or maintaining data by date. Choose indexes when the problem is finding rows.

#### Follow-up question and quick answer

> **Follow-up:** Could you partition by customer ID instead, so the API gets elimination?
>
> **Quick answer:** You'd get elimination for customer queries, but you'd lose the date sliding window. Hash-like spreads of customer IDs also make range boundaries awkward and skew-prone. If customer-scoped isolation matters that much, it's a sharding question, not a partitioning one, and a good index on `CustomerId` already gives one seek.

> 🔗 **Go deeper:** [Q31. How and when do you partition a 2-billion-row table?](#db-interview-tier2/h-q31-how-and-when-do-you-partition-a-2-billion-row-table) · [Composite column order: what an index can seek on](#db-indexing/h-composite-column-order-what-an-index-can-seek-on) · [Partitioning: vertical vs horizontal](#sd-replication-sharding/h-partitioning-vertical-vs-horizontal)

## Always On, failover groups, SQL Managed Instance and data-tier compliance (Q592–Q600)

### Q592. Witness in the primary site loses quorum

> **Scenario.** A building society runs a two-node Always On availability group across two data centres, with a file-share witness in the primary site. A power failure there takes the whole cluster offline, and the healthy DR replica will not come up as primary. Why not, and how do you redesign quorum and failover?

#### Architectural answer

**1. Root cause / core challenge**

The cluster has three votes: node A, node B and the file-share witness. Two of them, node A and the witness, sit in the primary data centre. When that site loses power, node B holds one vote out of three, which is not a majority. Learn is explicit: if the quorum vote fails, the WSFC cluster is set offline as a precaution, every SQL Server instance registered with it stops, and manual intervention is needed to bring it back.

Dynamic quorum doesn't help. It adjusts votes as nodes leave one at a time, but Learn says it can't survive the *simultaneous* loss of most voting members, and a site power cut is exactly that.

There is a second problem. A DR replica in another data centre is almost always asynchronous commit, so even with quorum it would never fail over automatically. And Learn states that the only time you can't force failover is when the cluster lacks quorum. Recovery is two manual steps, in order: force quorum, then force the availability group over with possible data loss. Nobody had rehearsed either.

Learn's own guidance says a file-share witness should be physically separate from the cluster sites.

```mermaid
flowchart LR
    subgraph before["Before: witness in primary site"]
        A1["Node A, 1 vote"]
        W1["File-share witness, 1 vote"]
        B1["Node B in DR, 1 vote"]
        A1 --- W1
        W1 -.->|"site power lost"| X1["2 of 3 votes gone"]
        B1 --> Y1["1 of 3: no quorum"]
    end
    subgraph after["After: cloud witness"]
        A2["Node A, 1 vote"]
        B2["Node B in DR, 1 vote"]
        W2["Cloud witness in Azure, 1 vote"]
        B2 --> W2
        W2 --> Y2["2 of 3: quorum holds"]
    end
```

How to prove it:

- Read the cluster log and the System event log for the quorum-loss sequence.
- `Get-ClusterNode` shows NodeWeight and DynamicWeight. `sys.dm_hadr_cluster` and `sys.dm_hadr_cluster_members` show the quorum state from SQL Server.

**2. Production architectural fix**

1. **Recover now, in this order.**
   - Fence the primary site so no client can reach node A; Learn warns of split brain otherwise.
   - Force quorum on node B: `Start-ClusterNode -FixQuorum` (or `net start clussvc /forcequorum`), then set its NodeWeight to 1.
   - Run `ALTER AVAILABILITY GROUP ... FORCE_FAILOVER_ALLOW_DATA_LOSS` on node B.
2. **When the primary site returns.** Its databases come back as `SUSPENDED` secondaries. Before you resume them, take a database snapshot on node A. It holds the transactions node B never received, so you can reconcile them. Suspended secondaries delay log truncation on the new primary, so don't leave them for days. Once node A is `SYNCHRONIZED`, make a planned failover back.
3. **Move the witness to a third failure domain.** A cloud witness in Azure Storage is a supported scenario for stretched multi-site clusters and for SQL Server Always On. It needs a Standard general-purpose v2 account and outbound HTTPS on port 443 from every node. Now losing either site costs one vote of three, and the survivor keeps quorum.
4. **Decide failover authority explicitly.** With asynchronous commit, cross-site failover may lose data, so it's a business decision: keep it manual, scripted and rehearsed. For automatic local HA, add a second synchronous replica in the primary site. Learn then advises no votes for DR-site nodes, which makes forced quorum the planned path for a full site loss.
5. **Guardrails.** Run `Test-Cluster` quorum validation after every topology change, alert when the witness is offline, and drill a site loss twice a year.

```powershell
# Shape only — check the current docs. Run on the DR node after fencing the primary site.
Import-Module FailoverClusters
Stop-ClusterNode -Name "SQLDR01"
Start-ClusterNode -Name "SQLDR01" -FixQuorum
(Get-ClusterNode "SQLDR01").NodeWeight = 1
# Then, in SQL Server on SQLDR01:
#   ALTER AVAILABILITY GROUP AgMembers FORCE_FAILOVER_ALLOW_DATA_LOSS;
# Long term: Set-ClusterQuorum -CloudWitness -AccountName <account> -AccessKey <key>
```

**3. Key trade-offs**

- **Cloud witness:** cheap, and needs no third data centre. But it relies on outbound internet or private connectivity to Azure Storage, and a storage access key to rotate.
- **Synchronous commit to DR:** zero data loss on failover, but every commit pays the round trip between data centres.
- **DR nodes with no vote:** a DR-side failure can't take down a healthy primary, but a full site loss always needs forced quorum.
- **Forced quorum:** fast recovery, but split-brain risk if the old site rejoins unfenced.

#### Follow-up question and quick answer

> **Follow-up:** The network link between the two data centres fails, but both sites stay up. What happens with a cloud witness?
>
> **Quick answer:** Both nodes race to arbitrate through the witness blob. The node that reaches it holds two of three votes and keeps running, while the other loses quorum and stops its cluster resources. Exactly one primary survives, which is the whole point of the witness.

> 🔗 **Go deeper:** [Failover and split brain, in brief](#sd-replication-sharding/h-failover-and-split-brain-in-brief) · [Q246. Quorum placement for a two-region lock cluster](#sa-m05/h-q246-quorum-placement-for-a-two-region-lock-cluster) · [Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button)

### Q593. Logins and jobs lost after AG failover

> **Scenario.** After an availability group failover, a car-insurance aggregator's API cannot log in and its SQL Agent jobs stop. On-call restores service by granting the app login sysadmin on every replica, and an auditor finds it a month later. What was never replicated, and how do contained availability groups and least privilege fix both problems?

#### Architectural answer

**1. Root cause / core challenge**

An availability group replicates user databases and nothing else. Logins, server-level permissions, linked servers and credentials live in `master`. SQL Agent jobs, schedules and proxies live in `msdb`. Learn says logins and jobs must be reproduced on every instance hosting a replica, and points to a longer list of server metadata that also doesn't travel.

- **Login failures.** The app uses SQL authentication. Its login either didn't exist on the new primary, or it existed with a different SID. The database user carries the old SID, so it is *orphaned*. Domain accounts don't hit this, because their SID is the same on every machine.
- **Jobs stopped.** They existed only in the old primary's `msdb`, or they ran without checking whether the local replica was primary.

Why sysadmin "fixed" it: a sysadmin member connects to every database as `dbo`, so the broken user-to-login mapping stops mattering. The app now held unrestricted control of the instance, including the power to change auditing, and the grant raised no alert for a month.

How to prove it:

- Compare `sys.server_principals.sid` across replicas against `sys.database_principals.sid` in the availability database.
- `sys.server_role_members` lists who holds sysadmin.
- The error log shows the login failures at the failover time.

**2. Production architectural fix**

1. **Fix the mapping, then remove sysadmin (same change).** Create the login on every replica with the *same SID* as the primary, or remap the user with `ALTER USER ... WITH LOGIN`. Then drop the app login from sysadmin. Rotate the app's password if it was shared during the incident.
2. **Adopt a contained availability group (SQL Server 2022 and later).** It carries its own `master` and `msdb`, named after the group (for example `AgQuotes_master`). Logins, users, permissions and Agent jobs created through the **listener** replicate with the group. Its jobs run only on the primary. Points to check before you commit:
   - Apps must connect through the listener or to a database in the group. Connect to the instance name and you're back in the instance's `master`.
   - Learn says a contained AG is **not a security boundary**: it keeps configuration consistent, it doesn't isolate.
   - Server audits must be created inside each contained AG. TDE needs its key material in the contained `master`.
   - Any form of SQL Server replication is unsupported, as are SSIS packages and maintenance plans.
   - Learn doesn't spell out linked-server behaviour. Test yours through the listener, or script them to each replica.
3. **If you can't move yet.** Use contained database users, or domain identities (or Microsoft Entra, where your SQL Server version supports it), so no SQL login SID can drift. Script jobs to every replica with a primary check (below).
4. **Least privilege.** The app login gets a database user in a custom role with `EXECUTE` on its schema, or `db_datareader` plus `db_datawriter` at most. It gets no server roles. On-call gets a time-bound break-glass account, not ad hoc grants.
5. **Guardrails.**
   - A server audit with `SERVER_ROLE_MEMBER_CHANGE_GROUP` feeds your SIEM and pages on any sysadmin change.
   - A nightly job diffs logins, SIDs and jobs across replicas.
   - The post-failover smoke test logs in *as the app* and checks that the critical jobs exist.

```sql
-- Shape only — check the current docs.
-- 1. Find orphaned SQL users in the availability database.
SELECT dp.name, dp.sid
FROM sys.database_principals AS dp
LEFT JOIN sys.server_principals AS sp ON sp.sid = dp.sid
WHERE dp.authentication_type_desc = 'INSTANCE' AND sp.sid IS NULL;

-- 2. On each secondary: same SID as the primary (no password in scripts; inject from a vault).
-- CREATE LOGIN app_quotes WITH PASSWORD = '<from vault>', SID = 0x...;

-- 3. Remove the incident grant.
ALTER SERVER ROLE sysadmin DROP MEMBER app_quotes;

-- 4. Job step guard for non-contained AGs.
IF sys.fn_hadr_is_primary_replica(N'Quotes') <> 1 RETURN;
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Contained AG | Logins and jobs fail over with the group | Listener-only context, no replication or SSIS, audits per AG, migration effort |
| Same-SID scripts | Works on any version | Drift between runs; it's a process, not a guarantee |
| Contained database users | No server login to sync | Database-scoped only; can't own Agent jobs |
| Least-privilege app role | Small blast radius | Needs grant reviews when the app gains features |

#### Follow-up question and quick answer

> **Follow-up:** The aggregator also runs on Azure SQL Managed Instance in a failover group. Does the same problem exist there?
>
> **Quick answer:** Yes. Learn states that system databases aren't replicated in an MI failover group, and shows creating logins on the secondary with an identical SID. Agent jobs must be kept in sync too. Microsoft Entra principals avoid the SID drift, but jobs still need a sync process.

> 🔗 **Go deeper:** [Least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius) · [Azure SQL: contained users for each identity](#sec-managed-identity/h-2-azure-sql-contained-users-for-each-identity)

### Q594. Half-size geo-secondary throttles the primary

> **Scenario.** To save money, a ride-hailing company sized its failover group's geo-secondary at half the primary's compute. Each night's index maintenance now slows writes on the primary, and replication lag reaches 20 minutes. Why can a smaller secondary throttle the primary, and how do you size and schedule for DR?

#### Architectural answer

**1. Root cause / core challenge**

Failover groups sit on active geo-replication. That ships the primary's transaction log asynchronously, and the geo-secondary must redo every record. Redo is real work: CPU, data I/O and log writes on the secondary. Index rebuilds are fully logged, online or offline, so the nightly maintenance is the biggest log burst of the day. A secondary with half the compute can't redo it as fast as the primary produces it.

Learn describes what happens next. A geo-secondary at a lower compute size "might not be able to keep up", and to protect it, geo-replication **reduces (throttles) the primary's transaction log rate**. The wait type is `HADR_THROTTLE_LOG_RATE_MISMATCHED_SLO`, which Learn describes as geo-replication feedback control. So the cost-saving secondary slows the primary's writes. Whatever throttling doesn't absorb shows up as lag. Twenty minutes of lag means that a forced failover at that moment loses up to 20 minutes of rides and payments.

The bigger risk comes after a failover. The new primary has half the capacity, and Learn warns that scaling it then takes time and ends with a failover of its own. Learn also lists it as a known limitation that you might not be able to scale a geo-secondary after an unplanned failover while the old primary is down.

How to prove it:

- During the maintenance window, `HADR_THROTTLE_LOG_RATE_MISMATCHED_SLO` climbs in `sys.dm_os_wait_stats` and `sys.dm_exec_requests` on the primary.
- `sys.dm_db_resource_stats.avg_log_write_percent` peaks on the primary.
- `replication_lag_sec` in `sys.dm_geo_replication_link_status` rises with it.
- On the secondary, `sys.dm_database_replica_states` shows `redo_queue_size` and `secondary_lag_seconds` growing.

**2. Production architectural fix**

1. **Mitigate tonight.** Pause the running rebuild (`ALTER INDEX ... PAUSE`) if it was started as resumable, and let the lag drain. Scale the **secondary up first**, then leave the primary alone. Learn's order for scaling up is secondary first, primary second.
2. **Size for the peak log rate, not average CPU.** Learn requires the same service tier on both sides, and strongly recommends the same compute tier, compute size and backup storage redundancy. Its sizing rule for any exception: a P6 primary (1,000 DTU) sustaining 50% log I/O needs at least a P4 (500 DTU) secondary. Apply it to the maintenance window, which is the peak. If it shows that half isn't enough, it isn't.
3. **Save money the supported way.** If the secondary serves no reads, designate it a **standby replica** to cut licensing costs while keeping full compute. That's the real lever the team was reaching for.
4. **Make maintenance log-friendly.**
   - Rebuild only what page density or measured scan cost justifies. Many nightly rebuilds buy nothing.
   - Use `RESUMABLE = ON` with `MAX_DURATION`, so each night does a bounded slice. Resumable operations avoid one huge transaction, so the log can truncate as they go.
   - Lower `MAXDOP` on the rebuild to slow log generation.
   - Run it in the lowest-traffic window. Learn's redo guidance says to avoid large rebuilds at peak, because Sch-M locks can block redo on the secondary.
   - Consider `ELEVATE_RESUMABLE` so nobody accidentally starts an offline, non-resumable rebuild.
5. **Guardrails.** Alert when `replication_lag_sec` exceeds the RPO budget, and on any `HADR_THROTTLE_LOG_RATE_MISMATCHED_SLO` wait. Run a quarterly planned failover under real load to prove the secondary can carry production.

```sql
-- Shape only — check the current docs.
-- Primary: lag against RPO, and throttling waits.
SELECT partner_server, partner_database, replication_lag_sec, last_replication
FROM sys.dm_geo_replication_link_status;

SELECT wait_type, waiting_tasks_count, wait_time_ms
FROM sys.dm_os_wait_stats
WHERE wait_type LIKE 'HADR_THROTTLE_LOG_RATE%' OR wait_type LIKE '%LOG_RATE_GOVERNOR';

-- Bounded nightly slice; resume tomorrow with ALTER INDEX ... RESUME.
ALTER INDEX IX_Rides_DriverId ON dbo.Rides
REBUILD WITH (ONLINE = ON, RESUMABLE = ON, MAX_DURATION = 60 MINUTES, MAXDOP = 2);
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Equal-size secondary | No throttling, safe failover capacity | Full compute cost in two regions |
| Equal size plus standby designation | Same safety, lower licensing | The secondary can't serve reads |
| Smaller secondary | Lower bill | Throttled writes, lag that eats into RPO, undersized after failover |
| Resumable, sliced maintenance | Bounded log bursts | Indexes take several nights; paused rebuilds tax DML |

On Managed Instance the same rule applies: Learn says the primary and secondary configuration should match.

#### Follow-up question and quick answer

> **Follow-up:** Could you just turn index maintenance off entirely?
>
> **Quick answer:** For many OLTP tables on SSD-backed storage, mostly yes. Fragmentation matters less than page density and statistics freshness, and updating statistics generates little log. Keep targeted rebuilds for indexes where you can show low page density or a measured scan cost, and slice those.

> 🔗 **Go deeper:** [Azure SQL failover groups](#sd-multi-region/h-azure-sql-failover-groups) · [6. Building indexes online, resumably](#db-indexing/h-6-building-indexes-online-resumably) · [7. Log health: usage, VLFs and what blocks reuse](#db-storage-internals/h-7-log-health-usage-vlfs-and-what-blocks-reuse)

### Q595. Customer-managed failover for a 15-minute RTO

> **Scenario.** A wealth-management platform's failover group uses a Microsoft-managed failover policy with a one-hour grace period, while its regulator expects a 15-minute RTO and near-zero data loss. Do you switch to customer-managed failover, and how do you design the decision, the forced-failover data-loss risk and the drill?

#### Architectural answer

**1. Root cause / core challenge**

Yes, switch. The current policy can't meet the target, by design:

- **The grace period alone breaks the RTO.** Learn says the grace period can't be set below one hour, so a Microsoft-managed failover can't even begin inside 15 minutes.
- **It may never fire for you.** Microsoft initiates it only for a widespread regional outage affecting many databases. It then fails over *all* failover groups in the region with that policy, and the actual time "can vary significantly".
- **Learn advises against relying on it.** It calls customer managed "(recommended)" and says not to rely on Microsoft-managed failover. It also lists "an unknown amount of data loss" as something you must accept to use it.

Customer managed (`Manual` in the CLI, and the CLI default) puts the trigger in your hands. Learn gives its database-level RTO as typically under 60 seconds. The application end to end is your problem: DNS, compute, secrets and dependencies.

"Near-zero data loss" is the harder half. Geo-replication is asynchronous, so a forced failover loses whatever hadn't been hardened on the secondary. Learn gives the RPO as "equal to or greater than 0". You can't promise zero for every write. You can measure the exposure continuously and protect the transactions that matter.

```mermaid
flowchart TB
    A["Alert: primary probes failing<br/>from the secondary region"] --> B{"Primary reachable?"}
    B -->|"yes"| C["Planned failover<br/>full sync, no data loss"]
    B -->|"no"| D{"Outage confirmed and expected<br/>to exceed the RTO budget?"}
    D -->|"no, under 5 min"| E["Hold and keep probing"]
    D -->|"yes"| F{"Last known lag within<br/>the RPO tolerance?"}
    F -->|"yes"| G["Forced failover<br/>by the on-call lead"]
    F -->|"no"| H["Escalate to the accountable executive<br/>with a data-loss estimate"]
    H --> G
    G --> I["Fail over app tier, verify,<br/>reconcile the loss window"]
```

**2. Production architectural fix**

1. **Change the policy:** `az sql failover-group update --failover-policy Manual`. It's a configuration change with no data movement.
2. **Budget the 15 minutes** (illustrative): detection 5, decision 3, database failover 2, application cut-over and verification 5. Measure each step in drills.
3. **Make the decision mechanical.** Run probes from the *secondary* region. A runbook hosted in the failed region dies with it, which is the trap in [Q187](#sa-m04/h-q187-primary-region-outage-freezes-the-management-plane). Ship `replication_lag_sec` every few seconds to a store outside the primary region, so the last known lag *is* the data-loss estimate. Pre-authorise the on-call lead to force failover when lag is within tolerance. Above it, a named executive decides within a fixed time.
4. **Execute with one command.** `az sql failover-group set-primary --try-planned-before-forced-failover` attempts a lossless failover first and forces only if that fails. The plain `--allow-data-loss` flag goes straight to forced.
5. **Shrink the loss window.**
   - Size the secondary identically (see Q594).
   - Alert on lag.
   - For money-movement commits, call `sp_wait_for_database_copy_sync` after commit. It blocks until the transaction is hardened on the secondary, at a latency cost, so reserve it for those writes.
   - Make writes idempotent and replayable from upstream sources, such as custodian files and payment-rail events, so the loss window can be rebuilt.
6. **Fail over the whole application.**
   - Apps use the read-write listener, whose DNS TTL is 30 seconds. Clients must drop pooled connections and re-resolve; see [Q178](#sa-m04/h-q178-clients-ignore-a-30-second-ttl-during-failover).
   - Compute, Key Vault, messaging and identity must already be warm in the secondary region.
7. **Drill and evidence.** Run quarterly **planned failovers in production**. Learn names them as the way to run DR drills without data loss, and recommends planned failover over forced for drills. Record the measured RTO, the lag at the switch, and the activity-log entries. That pack is what the regulator reviews.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Customer managed | Meets a 15-minute RTO, selective failover | You own detection, the decision and 24x7 cover |
| Microsoft managed | No on-call decision | An RTO of an hour or more, region-wide scope, unknown loss |
| Waiting for sync on critical commits | Near-zero loss for those writes | Cross-region latency on each of them |
| Try planned, then forced | Lossless when the primary still answers | Takes longer when the primary is half-alive |

Zone redundancy handles zonal failures, with an RPO of 0 in Learn's table. Keep region failover for real regional events.

#### Follow-up question and quick answer

> **Follow-up:** After a forced failover, the old primary comes back. What happens to the transactions that never replicated?
>
> **Quick answer:** Learn says the old primary reconnects automatically as the new secondary and is reseeded from the current primary, so those transactions are gone from the database. Recover them from upstream: the outbox, payment-rail and custodian records for the loss window, which you bound from the last shipped `replication_lag_sec`. Then replay them idempotently.

> 🔗 **Go deeper:** [RPO and RTO: the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) · [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days) · [A region-evacuation runbook (outline)](#sd-multi-region/h-a-region-evacuation-runbook-outline)

### Q596. Managed Instance link as the first DR step

> **Scenario.** A pharmaceutical distributor's plan to move its SQL Server 2025 estate to SQL Managed Instance relied on the retired Azure DMS (classic), and it now wants MI as its DR site first. Do you use the CU9 preview that extends an availability group to SQL MI, or the established Managed Instance link, and why?

#### Architectural answer

**1. Root cause / core challenge**

Two premises in the plan are out of date.

- **The tool is gone.** Azure DMS (classic) stopped supporting SQL Server scenarios on 15 March 2026, so the migration plan has no engine.
- **There is no separate "CU9 preview" to choose.** On Learn, extending an availability group to MI *is* the Managed Instance link, run in **multiple-database link mode**. It was in preview from September 2026 and became GA in November 2026. Learn lists **SQL Server 2025 CU11** (or 2022 CU28) as the minimum build, on Enterprise or Developer edition only. I can find no CU9 build or CU9 preview for this on Learn. So the real choice is between the link's two GA modes, not between a preview and an established product.

Both modes build a distributed availability group between SQL Server and MI. The constraints that actually decide the DR design are these:

- **Failback needs matching engines.** Two-way DR between SQL Server 2025 and MI needs the MI on the **SQL Server 2025 update policy**. On Always-up-to-date you can fail over to MI, but you can never replicate or fail back.
- **Only user databases travel.** Logins, Agent jobs and server-level objects don't replicate. There's no listener either, so after a failover you repoint connection strings yourself.
- **MI-side limits.** An MI with a link can't also be in a failover group, and databases with multiple log files or FILESTREAM can't be linked.

To prove where you stand, check the build and edition on every replica (snippet below) and the target MI's update policy before you seed.

```mermaid
flowchart LR
    subgraph onprem["Data centre"]
        P["SQL Server 2025 primary<br/>CU11 or later"]
        S["SQL Server 2025 secondary"]
        P --> S
    end
    P -->|"distributed AG over ExpressRoute"| MI["Azure SQL Managed Instance<br/>SQL Server 2025 update policy"]
    O["Logins, Agent jobs,<br/>linked servers"] -.->|"scripted by pipeline"| MI
    MI -.->|"online failback"| P
```

**2. Production architectural fix**

1. **Pick the mode per availability group.**
   - If the databases already live in multi-database AGs on Enterprise, and every replica can run CU11 or later, use **multiple-database mode**: one link per AG, with no splitting.
   - Otherwise use **single-database mode**: one link per database. It works from SQL Server 2025 RTM and on Standard edition.
   - The two modes can't coexist on one SQL Server instance.
2. **Provision MI for DR, not for convenience.**
   - Set the SQL Server 2025 update policy, and choose Business Critical if any database uses In-Memory OLTP.
   - Check capacity: 100 databases per GP or BC instance, 500 on Next-gen General Purpose.
   - Turn on **Hybrid failover rights** so the passive replica carries no SQL licence charge.
3. **Prepare the plumbing.** Private connectivity to the MI subnet, certificate trust, and TDE keys moved to Key Vault before linking. Learn recommends trace flag 12381 during seeding so log truncation doesn't break it.
4. **Replicate what the link won't.** Script logins, Agent jobs, credentials and linked servers into MI from the same pipeline that deploys SQL Server, so DR doesn't drift.
5. **Write and drill the runbook.** Use planned (lossless) failover for drills and forced failover for disasters. Repoint a DNS alias you own, fail back online, and record the RTO you achieve each quarter.
6. **Reuse it for the migration.** The same link is the minimal-downtime migration path: cut over with a failover that breaks the link.

```sql
-- On every SQL Server replica (multiple-database mode needs 2025 CU11+ and Enterprise)
SELECT SERVERPROPERTY('ProductVersion') AS build,
       SERVERPROPERTY('Edition')        AS edition;
EXEC sys.sp_multidb_milink 1;  -- enable once per replica; persists across restarts
EXEC sys.sp_multidb_milink;    -- returns 1 when enabled
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Multiple-database mode | One link per AG, no AG redesign | Enterprise only, CU11 on every replica, all databases or none |
| Single-database mode | Any edition, any 2025 build, per-database control | Many links to run and monitor |
| 2025 update policy on MI | Two-way DR and failback | Newer engine features arrive later than on Always-up-to-date |
| Always-up-to-date MI | Newest features | One-way only, so it's a migration target, not a DR site |

For a regulated distributor, pick GA modes with a tested failback over anything you can only roll forward.

#### Follow-up question and quick answer

> **Follow-up:** After the final cut-over, the business wants MI-to-MI DR in a second region. Can you keep the link and add a failover group?
>
> **Quick answer:** No. Learn says an MI with a link can't join a failover group, and vice versa. Remove the link after cut-over, create the failover group, and re-run the drill, because the listener and failover semantics change.

> 🔗 **Go deeper:** [Choosing the target: Hyperscale or Managed Instance?](#db-cloud-migrations/h-choosing-the-target-hyperscale-or-managed-instance) · [Instant rollback with reverse replication](#db-cloud-migrations/h-step-7-instant-rollback-with-reverse-replication) · [Failover and failback runbooks](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button)

### Q597. TRUSTWORTHY turns db owner into sysadmin

> **Scenario.** After a housing association's rent system moved to SQL Managed Instance, the vendor insisted on TRUSTWORTHY ON and a database owned by sa. A penetration tester holding only db_owner on that database becomes sysadmin on the instance. How did they escalate, and how do you meet the vendor's needs without it?

#### Architectural answer

**1. Root cause / core challenge**

Learn's TRUSTWORTHY page states the condition exactly. When the property is ON *and* the database owner is in **sysadmin**, a member of **db_owner** can elevate to sysadmin. Both conditions are needed, and the vendor asked for both.

The mechanism, at the level a defender needs:

- **db_owner can act as dbo.** A db_owner can impersonate any user in its database, including **dbo**, and dbo maps to the owner's login, here sa.
- **Normally that stays sandboxed.** Database-scoped impersonation (`EXECUTE AS USER`, or a module marked `EXECUTE AS`) stops at the database boundary, because the instance doesn't trust the database as an *authenticator*.
- **TRUSTWORTHY ON lifts the sandbox.** The instance now trusts the database's authenticator, which is dbo, which is sa. So code running as dbo carries sa's server-level rights, including changing server role membership.

The tester didn't break anything. The configuration made db_owner equal to sysadmin. Learn's advice is to leave TRUSTWORTHY OFF, have distinct non-sysadmin database owners and "confer trust selectively".

How to prove it, and how far it went:

- Run Learn's query that lists databases with `is_trustworthy_on = 1` whose owner is in sysadmin, and list every member of db_owner.
- In MI server auditing (blob or Log Analytics), search for server-role membership changes and new logins since the migration.

**2. Production architectural fix**

1. **Contain now.**
   - Check sysadmin membership against an approved list.
   - In a change window, set TRUSTWORTHY OFF and hand ownership to a dedicated, disabled, low-privilege login.
   - Smoke-test the vendor's functions in staging first, because whatever breaks is exactly what they were leaning on.
2. **Find what really needs trust.** It is usually one of three things:
   - CLR assemblies.
   - Cross-database access, for example to an archive or a reporting database.
   - A few procedures that need a server-level permission.

   Inventory `sys.assemblies`, modules with `EXECUTE AS`, and cross-database references.
3. **Replace blanket trust with module signing.**
   - Sign each procedure that needs extra rights with a certificate.
   - Create a user from that certificate in the *target* database, or a login from it in `master` for a server permission, and grant only the permission needed.
   - Learn describes signing as the way "to avoid enabling the `TRUSTWORTHY` database setting". Unlike `EXECUTE AS`, it adds permissions without changing the caller's identity, so the audit still shows the real user.
   - Any `ALTER` drops the signature, so re-sign in the deployment pipeline.
4. **Sign the CLR too.** Under `clr strict security`, Learn recommends signing assemblies with a certificate whose login holds `UNSAFE ASSEMBLY`, not TRUSTWORTHY. That page is written for SQL Server, so confirm MI's CLR behaviour against your assemblies.
5. **Take db_owner away from people and apps.** The app's Entra identity gets a role with `EXECUTE` on its schemas. The vendor's support access becomes PIM-activated and time-boxed.
6. **Guardrails.**
   - A contract clause that bans sa ownership and TRUSTWORTHY.
   - A weekly check of the query above.
   - An alert on server-role changes in the audit stream.
   - A Defender for SQL vulnerability assessment baseline.

```sql
-- Shape only — check the current docs. Run as an instance admin.
ALTER DATABASE RentDb SET TRUSTWORTHY OFF;
ALTER AUTHORIZATION ON DATABASE::RentDb TO rent_owner;  -- disabled, no server roles

USE RentDb;
CREATE CERTIFICATE ArrearsSigner
    ENCRYPTION BY PASSWORD = '<from Key Vault>'
    WITH SUBJECT = 'Signs the arrears export';
ADD SIGNATURE TO dbo.usp_ExportArrears
    BY CERTIFICATE ArrearsSigner WITH PASSWORD = '<from Key Vault>';
-- Copy the public certificate into ArchiveDb (CERTENCODED), then in ArchiveDb:
-- CREATE USER ArrearsSigner_user FROM CERTIFICATE ArrearsSigner;
-- GRANT SELECT ON SCHEMA::arrears TO ArrearsSigner_user;
```

**3. Key trade-offs**

- **Signing costs release discipline.** Every procedure change needs a re-sign, and the private key needs custody. That beats an unbounded blast radius.
- **Granular grants mean more objects.** Each certificate user is one more principal to review, but each is scoped to one job.
- **Vendor friction.** Support contracts may say "unsupported" for a while. Ask for their permission list in writing, and treat refusal as a supplier-risk issue.
- **When TRUSTWORTHY is tolerable.** Only if the owner is a non-sysadmin login, which is still a risk, and only as a dated exception with compensating audit.

#### Follow-up question and quick answer

> **Follow-up:** The vendor says its upgrade scripts fail without sysadmin. What do you do?
>
> **Quick answer:** Run upgrades through a time-boxed elevation. Activate an Entra group mapped to an elevated login through PIM for the change window only, with auditing on, then deactivate it. Standing sysadmin for a vendor, or an sa-owned trusted database, isn't the answer.

> 🔗 **Go deeper:** [Least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius) · [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim)

### Q598. UK-only DR and backup redundancy

> **Scenario.** A UK public-sector body must keep citizen data in the UK, yet its Azure SQL failover group pairs with a region outside the UK and its backups use geo-redundant storage. How do you redesign DR and backup redundancy to meet residency rules, and what resilience do you give up?

#### Architectural answer

**1. Root cause / core challenge**

Two different copies are in play, and only one of them is really the problem.

- **The failover group is the breach.** A failover group keeps a continuously updated geo-secondary on a server in another region. If that region is outside the UK, a full copy of citizen data lives there every second. After a failover, the *primary* is there too. Learn recommends paired regions, but nothing forces them, so the partner is whatever someone chose at creation.
- **Geo-redundant backups are not automatically a breach.** Learn says GRS backups are copied "to a paired region". The pair for UK South is **UK West**, and both sit in the United Kingdom geography. A UK South database with GRS keeps its backups in the UK. The risk sits elsewhere:
  - **The overseas secondary's own backups** follow *its* region's pair.
  - **Geo-restore** can create a database "on any existing server in any Azure region".
  - **LTR backups** inherit the configured redundancy, and existing ones stay where they were written.

How to prove the estate's state:

- `az sql failover-group list` shows the partner locations.
- Each database's backup storage redundancy shows where backups go.
- An Azure Resource Graph query for every `Microsoft.Sql` resource whose location isn't `uksouth` or `ukwest` finds the rest.

**2. Production architectural fix**

1. **Freeze the risky path.** Make sure the failover policy is customer-managed, so nobody, Microsoft included, fails over abroad. Record the interim position with the data protection officer.
2. **Build a UK West secondary.**
   - Create a server in UK West with the same network, Entra and firewall set-up.
   - Create a new failover group to it. Let seeding finish and watch `sys.dm_geo_replication_link_status`.
   - Repoint apps to the new listener, then remove the old group and the overseas secondary.
   - Plan one connection-string change, because failover group names are globally unique.
3. **Choose backup redundancy deliberately.**
   - **GRS on UK South** lands in UK West, which is UK-resident and keeps geo-restore.
   - If the rule says one region only, use **ZRS** in UK South (three zones). Learn warns that geo-restore is disabled as soon as you move to LRS or ZRS.
   - UK West has **no availability zones**, so the DR server's databases can't use ZRS or zone redundancy there.
   - Changes apply to future backups only and can take up to 48 hours. Hyperscale redundancy is fixed at creation, so use geo-replication or a database copy to change it.
4. **Handle the copies already abroad.** Existing overseas backups and LTR copies remain until retention expires. Decide with legal whether to wait, or to delete and re-create inside the UK.
5. **Guardrails.**
   - Assign **Allowed locations** (UK South, UK West) at the management group.
   - If the rule demands it, add the built-in "Azure SQL DB should avoid using GRS backup" policy.
   - Learn notes Azure Policy isn't enforced for T-SQL `CREATE DATABASE`, so set `BACKUP_STORAGE_REDUNDANCY` explicitly in scripts.
   - Drill failover to UK West twice a year.

```bash
# Shape only — check the current docs for flag names
az sql failover-group create -g rg-citizen -s sql-citizen-uks \
  -n fog-citizen-uk --partner-server sql-citizen-ukw \
  --partner-resource-group rg-citizen-dr \
  --failover-policy Manual --add-db citizendb

az sql db update -g rg-citizen -s sql-citizen-uks -n citizendb \
  --backup-storage-redundancy Geo   # UK South GRS replicates to UK West
```

**3. Key trade-offs**

What you give up:

- **No cover for a UK-wide event.** Both regions sit in one geography, with shared national infrastructure and one legal jurisdiction.
- **A weaker DR site.** UK West has no zones, so after a failover you run without zone redundancy until you fail back. Check SKU and capacity availability there too.
- **Geo-restore, if you choose ZRS or LRS.** You're left with only the failover group for regional loss. Its RPO is set by asynchronous replication, and its RTO by your runbook.

Choose differently only if the legal rule is "UK or EU adequacy" rather than "UK only". Then a West Europe partner might be lawful, but that is a legal call, not a technical one.

#### Follow-up question and quick answer

> **Follow-up:** The security team says an Allowed locations policy is enough. Is it?
>
> **Quick answer:** No. It blocks new resources in other regions, but it doesn't move existing ones, it doesn't govern where GRS replicates, and it doesn't cover T-SQL-created databases. Pair it with an inventory query, explicit redundancy settings and a scheduled compliance report.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Region pairs and non-paired regions](#az-bcdr/h-region-pairs-and-non-paired-regions) · [Azure SQL failover groups](#sd-multi-region/h-azure-sql-failover-groups)

### Q599. Ledger tables for prize-payout integrity

> **Scenario.** After an internal fraud case, a national lottery operator's auditor wants proof that nobody, DBAs included, altered prize-payout records. The payouts table is an ordinary Azure SQL table whose triggers write to an audit table that DBAs can also edit. Do you adopt ledger tables, and what do they prove and not prove?

#### Architectural answer

**1. Root cause / core challenge**

Today's evidence sits in the same trust domain as the data it is meant to check. Anyone who can alter a payout can also:

- disable the trigger;
- edit the audit table;
- or do both and re-enable the trigger.

So the trail proves only that nobody *careless* changed anything.

**Ledger** changes the trust model:

- Each transaction's row versions are SHA-256 hashed into a Merkle tree, and blocks are chained.
- A **database digest**, the hash of the latest block, is pushed every 30 seconds, when there are transactions, to storage the DBAs can't rewrite.
- Verification recomputes the hashes and compares them with those digests.

Learn calls this *forward integrity*.

What ledger **proves**:

- After a digest was stored, ledger rows and history weren't changed except through normal, recorded transactions.
- Each transaction's commit time and the identity that ran it are kept in `sys.database_ledger_transactions`, and every prior row version sits in the history table.
- Dropped ledger tables aren't erased. They are renamed and recorded in `sys.ledger_table_history`, and `TRUNCATE` is blocked.

What it does **not** prove:

- **Correctness at write time.** A fraudulent payout entered through the app by an authorised user is recorded faithfully, not stopped.
- **Anything before adoption.** An existing table can't be converted, so the migrated rows are only today's state, which may already be tampered with.
- **Prevention.** Learn says someone with control of the machine can still tamper with the files. Ledger guarantees *detection* at the next verification.
- **Coverage beyond ledger tables**, or the integrity of the digest store itself.

```mermaid
flowchart LR
    App["Payouts API"] --> DB["Azure SQL Database<br/>ledger table and history"]
    DB -->|"digest every 30 s"| ACL["Azure Confidential Ledger<br/>audit team subscription"]
    Job["Scheduled verification"] --> DB
    Job -->|"reads digests"| ACL
    Job -->|"failure"| Alert["Alert to audit and security"]
```

**2. Production architectural fix**

1. **Preserve the fraud-period evidence first.** Point-in-time restore a forensic copy, export the audit logs and keep the LTR backups for the period. Ledger can't speak for it.
2. **Create a ledger table and migrate into it.**
   - Payouts change status, so use an **updatable** ledger table, or keep an append-only table of payout events plus an updatable status table.
   - Copy the data with `sys.sp_copy_data_in_batches`, which uses small transactions so verification stays parallel, then swap names in a window.
   - Generate a digest at cut-over and have the auditor witness it as the baseline.
3. **Store digests out of the DBAs' reach.**
   - Learn says **Azure Confidential Ledger** has the stronger guarantee against privileged administrators.
   - Or use immutable Blob with a **locked** time-based policy that allows protected append writes. LRS isn't allowed for this.
   - Put the store in a subscription the audit team owns. The server's managed identity gets write, and DBAs get nothing.
4. **Verify on a schedule.**
   - Run `sp_verify_database_ledger_from_digest_storage` from Elastic Jobs or Azure Automation. It needs `ALLOW_SNAPSHOT_ISOLATION`.
   - Alert on failure, and check that `sys.database_ledger_digest_locations` hasn't been re-pointed.
   - Give the auditor `VIEW LEDGER CONTENT`.
5. **Add the prevention that ledger lacks.**
   - Named Entra identities only, so the "who" in the ledger means something.
   - No standing write rights for DBAs on payouts; use PIM.
   - Four-eyes approval in the app above a threshold.

```sql
-- Shape only — check the current docs
CREATE TABLE dbo.PrizePayout_L (
    PayoutId    bigint        NOT NULL PRIMARY KEY CLUSTERED,
    TicketRef   varchar(32)   NOT NULL,
    AmountPence bigint        NOT NULL,
    Status      varchar(16)   NOT NULL,
    ApprovedBy  nvarchar(128) NOT NULL
) WITH (SYSTEM_VERSIONING = ON, LEDGER = ON);

EXEC sys.sp_copy_data_in_batches
     @source_table_name = N'PrizePayout', @target_table_name = N'PrizePayout_L';

DECLARE @locs nvarchar(max) = (SELECT * FROM sys.database_ledger_digest_locations
                               FOR JSON AUTO, INCLUDE_NULL_VALUES);
EXEC sys.sp_verify_database_ledger_from_digest_storage @locs;
```

**3. Key trade-offs**

- **Storage only grows.** History can't be deleted, which clashes with retention limits and erasure requests.
- **Operational limits.** No `TRUNCATE`, no partition `SWITCH`, no transactional replication, and only nullable columns can be added.
- **Verification cost.** It recomputes every hash, so run it off-peak or table by table.
- **One-way door.** A ledger table can't go back to a normal table.

For an operator under audit, those costs are worth it. For high-churn, non-evidential tables they aren't. Event sourcing, as in [Q209](#sa-m05/h-q209-tamper-evident-saga-log-for-card-reversals), is the alternative when you need the business history, not just integrity.

#### Follow-up question and quick answer

> **Follow-up:** A winner asks for their personal data to be erased, and ledger history can't be deleted. Now what?
>
> **Quick answer:** Keep personal data out of the ledger. The ledger row holds a pseudonymous winner reference, amount and status. Name and bank details live in an ordinary table that can be erased. Confirm with the DPO, because gambling regulation may still require retention.

> 🔗 **Go deeper:** [Taming Azure SQL for the ledger](#sd-storage-engines/h-taming-azure-sql-for-the-ledger) · [Event sourcing or CRUD for a 7-year audit trail](#sa-m05/h-q225-event-sourcing-or-crud-for-a-7-year-audit-trail)

### Q600. Range and partial search on encrypted columns

> **Scenario.** A visa-processing agency stores passport numbers and dates of birth with deterministic Always Encrypted. Caseworkers now need range searches on date of birth and partial matches on passport number, and the team proposes decrypting the columns. Do you use secure enclaves, change the encryption type or tokenise elsewhere, and what does each expose?

#### Architectural answer

**1. Root cause / core challenge**

With plain Always Encrypted, the engine only ever sees ciphertext. Learn is explicit that the only operation it can do is **equality**, and only on deterministic columns, because the same plaintext always gives the same ciphertext. `BETWEEN` on a date or `LIKE` on a passport number needs plaintext, so the query can't run.

Deterministic encryption also leaks. Dates of birth have low cardinality, so equal ciphertexts reveal who shares a birthday, and frequency analysis narrows identities. Learn advises randomised encryption "where possible".

Each option exposes something different:

- **Decrypt.** DBAs, backups, exports, query logs and anyone with `SELECT` see the data. The threat model is gone.
- **Secure enclaves.** In Azure SQL Database, confidential queries support comparisons, `BETWEEN`, `IN`, `LIKE`, `DISTINCT`, joins, `ORDER BY` and `GROUP BY`. But they need **randomised** encryption with **enclave-enabled keys**, and deterministic columns can't use them. **VBS** enclaves protect against attacks inside the VM, not from privileged host accounts. In Azure SQL Database they **don't support attestation**. An enclave index also leaks **order**: Learn's example is a DBA finding the maximum encrypted salary.
- **Tokenise elsewhere.** The database holds tokens and a separate vault holds the mapping. A range needs order-preserving tokens (leaks order) or coarse buckets (less precise). Partial match needs precomputed search tokens (leaks those fragments).

First check the platform. Learn lists enclaves for SQL Server 2019 and later and for Azure SQL Database, not for SQL Managed Instance. Avoid SGX: it reaches end of support on 31 October 2027.

**2. Production architectural fix**

Assuming Azure SQL Database, I'd move to **randomised encryption with a VBS enclave**, and tightly scope how it's queried.

1. **Enable the enclave.** Set `preferredEnclaveType` to VBS (`az sql db update --preferred-enclave-type VBS`). Set the compatibility level to 160 or higher. Character columns need a BIN2 or UTF-8 collation.
2. **Make the keys enclave-enabled.**
   - Create a column master key in Key Vault with `ENCLAVE_COMPUTATIONS`.
   - Rotate the existing CMK to it. A CEK wrapped by an enclave-enabled CMK is enclave-enabled.
   - Only the caseworker app's managed identity gets key permissions. DBAs get none.
3. **Re-encrypt in place.** `ALTER TABLE … ALTER COLUMN` changes deterministic to randomised inside the enclave, with no round-trip to a client. It is heavy on large tables, so schedule it.
4. **Index.** Add nonclustered indexes on the enclave-enabled columns. Randomised enclave columns can't be clustered keys, primary keys, foreign keys or unique keys. Learn recommends ADR, which is on by default in Azure SQL.
5. **Change the client.** Turn on column encryption, set the attestation protocol to None for VBS, and parameterise every predicate.
6. **Constrain the capability.**
   - Prefix-only `LIKE` with a minimum length.
   - Date ranges capped at, say, 12 months (illustrative).
   - Rate limits, and an audit log of every search.
   - This stops a caseworker account becoming an enumeration tool.

```csharp
// Shape only — check the current docs (Microsoft.Data.SqlClient, VBS in Azure SQL Database)
var cs = new SqlConnectionStringBuilder(baseCs)
{
    ColumnEncryptionSetting = SqlConnectionColumnEncryptionSetting.Enabled,
    AttestationProtocol     = SqlConnectionAttestationProtocol.None
}.ConnectionString;

await using var conn = new SqlConnection(cs);
await conn.OpenAsync();
await using var cmd = new SqlCommand(
    "SELECT CaseId FROM dbo.Applicant " +
    "WHERE DateOfBirth BETWEEN @from AND @to AND PassportNo LIKE @prefix", conn);
cmd.Parameters.Add("@from", SqlDbType.Date).Value = from;
cmd.Parameters.Add("@to", SqlDbType.Date).Value = to;
cmd.Parameters.Add("@prefix", SqlDbType.Char, 9).Value = prefix + "%";
```

**3. Key trade-offs**

| Option | Queries enabled | What it exposes |
|---|---|---|
| Decrypt | Everything | Plaintext to DBAs, backups, logs and exports |
| Enclave, randomised (VBS) | Range, LIKE, sort, equality | Order via indexes; no attestation, so you trust the host |
| Tokenisation service | What you precompute | Order or fragments you choose to leak, plus a new critical service |
| Keep deterministic | Equality only | Equality patterns; fails the requirement |

Choose tokenisation if the database must be MI, or if the threat model includes the cloud host operator.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the deterministic passport column for exact lookups and add a randomised copy for partial matches?
>
> **Quick answer:** The deterministic copy keeps leaking equality patterns, and you double the keys, rotation and storage. An enclave-enabled randomised column with an index serves equality, range and `LIKE` through the enclave, so one copy does the whole job with less exposure.

> 🔗 **Go deeper:** [Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist) · [Least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius)


> **Module 12 is complete.** Module 13 (PostgreSQL at scale, Q601–Q650) comes next; its titles are in [Index Part 3](#sa-index-3/h-module-13-open-source-relational-databases-postgresql-at-scale-q601-q650).

## Sources

- [Resource management in dense elastic pools](https://learn.microsoft.com/azure/azure-sql/database/elastic-pool-resource-management)
- [Elastic pool vCore resource limits](https://learn.microsoft.com/azure/azure-sql/database/resource-limits-vcore-elastic-pools)
- [Resource management in Azure SQL Database (workers, log rate governance)](https://learn.microsoft.com/azure/azure-sql/database/resource-limits-logical-server)
- [Single database vCore resource limits](https://learn.microsoft.com/azure/azure-sql/database/resource-limits-vcore-single-databases)
- [Troubleshoot common connection issues (errors 10928 and 10936)](https://learn.microsoft.com/azure/azure-sql/database/troubleshoot-common-errors-issues)
- [Understand and resolve blocking problems in Azure SQL Database](https://learn.microsoft.com/azure/azure-sql/database/understand-resolve-blocking)
- [Optimized locking](https://learn.microsoft.com/sql/relational-databases/performance/optimized-locking)
- [Serverless compute tier overview](https://learn.microsoft.com/azure/azure-sql/database/serverless-tier-overview)
- [Serverless auto-pause and auto-resume](https://learn.microsoft.com/azure/azure-sql/database/serverless-tier-auto-pause-resume)
- [Serverless compute tier billing](https://learn.microsoft.com/azure/azure-sql/database/serverless-tier-billing)
- [Built-in retry logic providers in SqlClient](https://learn.microsoft.com/sql/connect/ado-net/internal-retry-logic-providers-sqlclient)
- [Custom retry provider for SqlClient](https://learn.microsoft.com/sql/connect/ado-net/configurable-retry-logic-core-apis-sqlclient)
- [Availability through local and zone redundancy](https://learn.microsoft.com/azure/azure-sql/database/high-availability-sla-local-zone-redundancy)
- [Hyperscale distributed functions architecture](https://learn.microsoft.com/azure/azure-sql/database/hyperscale-architecture)
- [Control transaction durability](https://learn.microsoft.com/sql/relational-databases/logs/control-transaction-durability)
- [Multitenant SaaS database tenancy patterns](https://learn.microsoft.com/azure/azure-sql/database/saas-tenancy-app-design-patterns)
- [az sql elastic-pool CLI reference](https://learn.microsoft.com/cli/azure/sql/elastic-pool)
- [az sql db CLI reference](https://learn.microsoft.com/cli/azure/sql/db)
- [SQL Managed Instance next-gen General Purpose GA (Azure SQL blog)](https://techcommunity.microsoft.com/blog/azuresqlblog/generally-available-azure-sql-managed-instance-next-gen-general-purpose/4470970)
- [Migrate from DTU to vCore](https://learn.microsoft.com/en-us/azure/azure-sql/database/migrate-dtu-to-vcore)
- [Azure Hybrid Benefit for Azure SQL](https://learn.microsoft.com/en-us/azure/azure-sql/azure-hybrid-benefit)
- [Azure Reservations for Azure SQL](https://learn.microsoft.com/en-us/azure/azure-sql/database/reservations-discount-overview)
- [sys.resource_stats](https://learn.microsoft.com/en-us/sql/relational-databases/system-catalog-views/sys-resource-stats-azure-sql-database)
- [DTU purchasing model (DTU percentage formula)](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tiers-dtu)
- [sys.dm_db_resource_stats](https://learn.microsoft.com/en-us/sql/relational-databases/system-dynamic-management-views/sys-dm-db-resource-stats-azure-sql-database)
- [Compare SQL Database and SQL Managed Instance features](https://learn.microsoft.com/en-us/azure/azure-sql/database/features-comparison)
- [T-SQL differences: SQL Server and SQL Managed Instance](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/transact-sql-tsql-differences-sql-server)
- [Next-gen General Purpose for SQL Managed Instance](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/service-tiers-next-gen-general-purpose-use)
- [What's happening to Azure Data Studio](https://learn.microsoft.com/en-us/azure-data-studio/whats-happening-azure-data-studio)
- [Migrate SQL Server to Azure SQL with SSMS](https://learn.microsoft.com/en-us/ssms/migrate/migrate-sql-server-azure-sql)
- [Migrate from SQL Server overview (Azure Migrate, Arc, DMS)](https://learn.microsoft.com/en-us/data-migration/sql-server/overview)
- [What is Azure Database Migration Service](https://learn.microsoft.com/en-us/azure/dms/dms-overview)
- [Retirement notice: DMS (classic) SQL scenarios, 15 March 2026](https://learn.microsoft.com/en-gb/answers/questions/1190831/retirement-notice-database-migration-service-(clas)
- [Log Replay Service overview](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/log-replay-service-overview)
- [Managed Instance link overview](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/managed-instance-link-feature-overview)
- [Import a BACPAC file](https://learn.microsoft.com/en-us/azure/azure-sql/database/database-import)
- [Microsoft Entra-only authentication](https://learn.microsoft.com/en-us/azure/azure-sql/database/authentication-azure-ad-only-authentication)
- [Azure Policy for Entra-only authentication](https://learn.microsoft.com/en-us/azure/azure-sql/database/authentication-azure-ad-only-authentication-policy)
- [Auditing for Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/auditing-overview)
- [SQL Database audit log format](https://learn.microsoft.com/en-us/azure/azure-sql/database/audit-log-format)
- [PIM for Groups](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/concept-pim-for-groups)
- [Hyperscale performance diagnostics](https://learn.microsoft.com/en-us/azure/azure-sql/database/hyperscale-performance-diagnostics)
- [What is the Hyperscale service tier](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tier-hyperscale)
- [Hyperscale architecture](https://learn.microsoft.com/en-us/azure/azure-sql/database/hyperscale-architecture?view=azuresql)
- [What is the Hyperscale service tier](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tier-hyperscale?view=azuresql)
- [Hyperscale secondary replicas](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tier-hyperscale-replicas?view=azuresql)
- [Hyperscale FAQ](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tier-hyperscale-frequently-asked-questions-faq?view=azuresql)
- [Hyperscale performance diagnostics](https://learn.microsoft.com/en-us/azure/azure-sql/database/hyperscale-performance-diagnostics?view=azuresql)
- [sys.dm_hs_database_log_rate](https://learn.microsoft.com/en-us/sql/relational-databases/system-functions/sys-dm-hs-database-log-rate)
- [Single database vCore resource limits](https://learn.microsoft.com/en-us/azure/azure-sql/database/resource-limits-vcore-single-databases?view=azuresql)
- [Resource management and log rate governance](https://learn.microsoft.com/en-us/azure/azure-sql/database/resource-limits-logical-server?view=azuresql)
- [Columnstore data loading guidance](https://learn.microsoft.com/en-us/sql/relational-databases/indexes/columnstore-indexes-data-loading-guidance)
- [Read queries on replicas (read scale-out)](https://learn.microsoft.com/en-us/azure/azure-sql/database/read-scale-out?view=azuresql)
- [Changes not visible on secondary replica (blocked redo)](https://learn.microsoft.com/en-us/sql/database-engine/availability-groups/windows/troubleshoot-primary-changes-not-reflected-on-secondary)
- [How online index operations work](https://learn.microsoft.com/en-us/sql/relational-databases/indexes/how-online-index-operations-work)
- [Optimise index maintenance](https://learn.microsoft.com/en-us/sql/relational-databases/indexes/reorganize-and-rebuild-indexes)
- [Automatic index compaction](https://learn.microsoft.com/en-us/sql/relational-databases/indexes/automatic-index-compaction)
- [Availability through local and zone redundancy](https://learn.microsoft.com/en-us/azure/azure-sql/database/high-availability-sla-local-zone-redundancy?view=azuresql)
- [Hyperscale named replica security](https://learn.microsoft.com/en-us/azure/azure-sql/database/hyperscale-named-replica-security-configure?view=azuresql)
- [Fabric mirroring from Azure SQL Database](https://learn.microsoft.com/en-us/fabric/mirroring/azure-sql-database)
- [Fabric mirroring overview and cost](https://learn.microsoft.com/en-us/fabric/mirroring/overview)
- [Fabric mirroring limitations for Azure SQL Database](https://learn.microsoft.com/en-us/fabric/mirroring/azure-sql-database-limitations)
- [Reverse migrate from Hyperscale](https://learn.microsoft.com/en-us/azure/azure-sql/database/reverse-migrate-from-hyperscale?view=azuresql)
- [Convert a database to Hyperscale](https://learn.microsoft.com/en-us/azure/azure-sql/database/convert-to-hyperscale?view=azuresql)
- [Serverless compute tier](https://learn.microsoft.com/en-us/azure/azure-sql/database/serverless-tier-overview?view=azuresql)
- [What's new in Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/doc-changes-updates-release-notes-whats-new)
- [Dynamic data masking (SQL Server)](https://learn.microsoft.com/en-us/sql/relational-databases/security/dynamic-data-masking)
- [Dynamic data masking (Azure SQL)](https://learn.microsoft.com/en-us/azure/azure-sql/database/dynamic-data-masking-overview)
- [Hyperscale secondary replicas](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tier-hyperscale-replicas)
- [Hyperscale named replica isolated access](https://learn.microsoft.com/en-us/azure/azure-sql/database/hyperscale-named-replica-security-configure)
- [Row-level security](https://learn.microsoft.com/en-us/sql/relational-databases/security/row-level-security)
- [Parameter Sensitive Plan optimization](https://learn.microsoft.com/en-us/sql/relational-databases/performance/parameter-sensitive-plan-optimization)
- [Optional parameter plan optimization](https://learn.microsoft.com/en-us/sql/relational-databases/performance/optional-parameter-optimization)
- [ALTER DATABASE compatibility level](https://learn.microsoft.com/en-us/sql/t-sql/statements/alter-database-transact-sql-compatibility-level)
- [Query Store hints](https://learn.microsoft.com/en-us/sql/relational-databases/performance/query-store-hints)
- [sys.sp_query_store_set_hints](https://learn.microsoft.com/en-us/sql/relational-databases/system-stored-procedures/sys-sp-query-store-set-hints-transact-sql)
- [sys.query_store_plan](https://learn.microsoft.com/en-us/sql/relational-databases/system-catalog-views/sys-query-store-plan-transact-sql)
- [Query Store best practices](https://learn.microsoft.com/en-us/sql/relational-databases/performance/best-practice-with-the-query-store)
- [Automatic tuning (SQL Server)](https://learn.microsoft.com/en-us/sql/relational-databases/automatic-tuning/automatic-tuning)
- [Automatic tuning overview (Azure SQL)](https://learn.microsoft.com/en-us/azure/azure-sql/database/automatic-tuning-overview)
- [sys.dm_db_tuning_recommendations](https://learn.microsoft.com/en-us/sql/relational-databases/system-dynamic-management-objects/sys-dm-db-tuning-recommendations-transact-sql)
- [sp_configure_automatic_tuning](https://learn.microsoft.com/en-us/sql/relational-databases/system-stored-procedures/sp-configure-automatic-tuning-transact-sql)
- [Best practices for managing the Query Store](https://learn.microsoft.com/en-us/sql/relational-databases/performance/manage-the-query-store)
- [sys.database_query_store_options](https://learn.microsoft.com/en-us/sql/relational-databases/system-catalog-views/sys-database-query-store-options-transact-sql)
- [Query Store hints best practices (ABORT_QUERY_EXECUTION)](https://learn.microsoft.com/en-us/sql/relational-databases/performance/query-store-hints-best-practices)
- [Query hints (Transact-SQL)](https://learn.microsoft.com/en-us/sql/t-sql/queries/hints-transact-sql-query)
- [ABORT_QUERY_EXECUTION query hint announcement, Azure SQL blog](https://techcommunity.microsoft.com/blog/azuresqlblog/abort-query-execution-query-hint---public-preview/4398145)
- [What's new in SQL Server 2025](https://learn.microsoft.com/en-us/sql/sql-server/what-s-new-in-sql-server-2025)
- [CREATE WORKLOAD GROUP](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-workload-group-transact-sql)
- [sys.query_store_query](https://learn.microsoft.com/en-us/sql/relational-databases/system-catalog-views/sys-query-store-query-transact-sql)
- [sys.query_store_query_text](https://learn.microsoft.com/en-us/sql/relational-databases/system-catalog-views/sys-query-store-query-text-transact-sql)
- [Intelligent query processing details (table variable deferred compilation, batch mode on rowstore)](https://learn.microsoft.com/en-us/sql/relational-databases/performance/intelligent-query-processing-details)
- [Memory grant feedback](https://learn.microsoft.com/en-us/sql/relational-databases/performance/intelligent-query-processing-memory-grant-feedback)
- [table (Transact-SQL): table variable limitations](https://learn.microsoft.com/en-us/sql/t-sql/data-types/table-transact-sql)
- [sys.dm_exec_cached_plans](https://learn.microsoft.com/en-us/sql/relational-databases/system-dynamic-management-views/sys-dm-exec-cached-plans-transact-sql)
- [sys.dm_exec_query_stats](https://learn.microsoft.com/en-us/sql/relational-databases/system-dynamic-management-views/sys-dm-exec-query-stats-transact-sql)
- [Query processing architecture guide (forced parameterization, parameter sensitivity)](https://learn.microsoft.com/en-us/sql/relational-databases/query-processing-architecture-guide)
- [CREATE INDEX: OPTIMIZE_FOR_SEQUENTIAL_KEY, sequential keys, resumable options](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-index-transact-sql)
- [Resolve last-page insert PAGELATCH_EX contention](https://learn.microsoft.com/en-us/troubleshoot/sql/database-engine/performance/resolve-pagelatch-ex-contention)
- [Behind the scenes on OPTIMIZE_FOR_SEQUENTIAL_KEY](https://techcommunity.microsoft.com/t5/SQL-Server/Behind-the-Scenes-on-OPTIMIZE-FOR-SEQUENTIAL-KEY/ba-p/806888)
- [In-memory technologies in Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/in-memory-oltp-overview)
- [NEWSEQUENTIALID](https://learn.microsoft.com/en-us/sql/t-sql/functions/newsequentialid-transact-sql)
- [Comparing GUID and uniqueidentifier values](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/sql/comparing-guid-and-uniqueidentifier-values)
- [Guid.CreateVersion7](https://learn.microsoft.com/en-us/dotnet/api/system.guid.createversion7)
- [EF Core generated values (client-side sequential GUIDs on SQL Server)](https://learn.microsoft.com/en-us/ef/core/modeling/generated-properties)
- [sys.dm_db_index_operational_stats (leaf_allocation_count)](https://learn.microsoft.com/en-us/sql/relational-databases/system-dynamic-management-views/sys-dm-db-index-operational-stats-transact-sql)
- [Statistics (auto-update thresholds, async, low-priority wait, incremental, ascending keys)](https://learn.microsoft.com/en-us/sql/relational-databases/statistics/statistics)
- [UPDATE STATISTICS (PERSIST_SAMPLE_PERCENT, ON PARTITIONS, NORECOMPUTE)](https://learn.microsoft.com/en-us/sql/t-sql/statements/update-statistics-transact-sql)
- [CREATE STATISTICS (filtered predicates, INCREMENTAL)](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-statistics-transact-sql)
- [Cardinality estimation (CE 120 ascending-key behaviour)](https://learn.microsoft.com/en-us/sql/relational-databases/performance/cardinality-estimation-sql-server)
- [Trace flags (2389, 2390, 4139)](https://learn.microsoft.com/en-us/sql/t-sql/database-console-commands/dbcc-traceon-trace-flags-transact-sql)
- [sys.dm_os_wait_stats (WAIT_ON_SYNC_STATISTICS_REFRESH)](https://learn.microsoft.com/en-us/sql/relational-databases/system-dynamic-management-views/sys-dm-os-wait-stats-transact-sql)
- [Tune nonclustered indexes with missing index suggestions](https://learn.microsoft.com/en-us/sql/relational-databases/indexes/tune-nonclustered-missing-index-suggestions)
- [tempdb database](https://learn.microsoft.com/en-us/sql/relational-databases/databases/tempdb-database)
- [Recommendations to reduce allocation contention in tempdb](https://learn.microsoft.com/en-us/troubleshoot/sql/database-engine/performance/recommendations-reduce-allocation-contention)
- [Temp table caching in SQL Server (SQL Workshops)](https://learn.microsoft.com/en-us/shows/sql-workshops/temp-table-caching-in-sql-server)
- [Faster temp table and table variable by using memory optimization](https://learn.microsoft.com/en-us/sql/relational-databases/in-memory-oltp/faster-temp-table-and-table-variable-by-using-memory-optimization)
- [Tempdb space resource governance](https://learn.microsoft.com/en-us/sql/relational-databases/resource-governor/tempdb-space-resource-governance)
- [Deadlocks guide](https://learn.microsoft.com/en-us/sql/relational-databases/sql-server-deadlocks-guide)
- [Analyze and prevent deadlocks in Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/analyze-prevent-deadlocks)
- [Transaction locking and row versioning guide](https://learn.microsoft.com/en-us/sql/relational-databases/sql-server-transaction-locking-and-row-versioning-guide)
- [MERGE (Transact-SQL)](https://learn.microsoft.com/en-us/sql/t-sql/statements/merge-transact-sql)
- [ALTER DATABASE SET options](https://learn.microsoft.com/en-us/sql/t-sql/statements/alter-database-transact-sql-set-options)
- [Table hints (READPAST, UPDLOCK, READCOMMITTEDLOCK)](https://learn.microsoft.com/en-us/sql/t-sql/queries/hints-transact-sql-table)
- [Priority Queue pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/priority-queue)
- [ALTER TABLE (LOCK_ESCALATION, SWITCH, WAIT_AT_LOW_PRIORITY)](https://learn.microsoft.com/en-us/sql/t-sql/statements/alter-table-transact-sql)
- [Partitioned tables and indexes](https://learn.microsoft.com/en-us/sql/relational-databases/partitions/partitioned-tables-and-indexes)
- [TRUNCATE TABLE WITH PARTITIONS](https://learn.microsoft.com/en-us/sql/t-sql/statements/truncate-table-transact-sql)
- [Monitor and troubleshoot accelerated database recovery](https://learn.microsoft.com/en-us/sql/relational-databases/accelerated-database-recovery-troubleshoot)
- [Transferring data efficiently by using partition switching (SQL Server 2008 R2)](https://learn.microsoft.com/en-us/previous-versions/sql/sql-server-2008-r2/ms191160(v=sql.105))
- [Guidelines for online index operations (resumable)](https://learn.microsoft.com/en-us/sql/relational-databases/indexes/guidelines-for-online-index-operations)
- [WSFC quorum modes and voting configuration](https://learn.microsoft.com/en-us/sql/sql-server/failover-clusters/windows/wsfc-quorum-modes-and-voting-configuration-sql-server)
- [Force a WSFC cluster to start without a quorum](https://learn.microsoft.com/en-us/sql/sql-server/failover-clusters/windows/force-a-wsfc-cluster-to-start-without-a-quorum)
- [Perform a forced manual failover of an availability group](https://learn.microsoft.com/en-us/sql/database-engine/availability-groups/windows/perform-a-forced-manual-failover-of-an-availability-group-sql-server)
- [What is a failover cluster quorum witness](https://learn.microsoft.com/en-us/windows-server/failover-clustering/what-is-quorum-witness)
- [Deploy a quorum witness (cloud witness)](https://learn.microsoft.com/en-us/windows-server/failover-clustering/deploy-quorum-witness)
- [Contained availability groups overview](https://learn.microsoft.com/en-us/sql/database-engine/availability-groups/windows/contained-availability-groups-overview)
- [Manage job logins for databases in an availability group](https://learn.microsoft.com/en-us/sql/database-engine/availability-groups/windows/logins-and-jobs-for-availability-group-databases)
- [Manage metadata when making a database available on another server](https://learn.microsoft.com/en-us/sql/relational-databases/databases/manage-metadata-when-making-a-database-available-on-another-server)
- [sys.fn_hadr_is_primary_replica](https://learn.microsoft.com/en-us/sql/relational-databases/system-functions/sys-fn-hadr-is-primary-replica-transact-sql)
- [SQL Server Audit action groups and actions](https://learn.microsoft.com/en-us/sql/relational-databases/security/auditing/sql-server-audit-action-groups-and-actions)
- [Failover groups overview and best practices (Azure SQL Database)](https://learn.microsoft.com/en-us/azure/azure-sql/database/failover-group-sql-db)
- [Configure a failover group (Azure SQL Database)](https://learn.microsoft.com/en-us/azure/azure-sql/database/failover-group-configure-sql-db)
- [Failover groups overview and best practices (SQL Managed Instance)](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/failover-group-sql-mi)
- [Active geo-replication overview](https://learn.microsoft.com/en-us/azure/azure-sql/database/active-geo-replication-overview)
- [Troubleshoot geo-replication redo lag](https://learn.microsoft.com/en-us/azure/azure-sql/database/troubleshoot-geo-replication-redo)
- [Business continuity, RTO and RPO (Azure SQL Database)](https://learn.microsoft.com/en-us/azure/azure-sql/database/business-continuity-high-availability-disaster-recover-hadr-overview)
- [az sql failover-group CLI reference](https://learn.microsoft.com/en-us/cli/azure/sql/failover-group)
- [sp_wait_for_database_copy_sync](https://learn.microsoft.com/en-us/sql/relational-databases/system-stored-procedures/sp-wait-for-database-copy-sync-transact-sql)
- [Extend an Always On availability group to SQL MI (multiple-database link mode)](https://learn.microsoft.com/azure/azure-sql/managed-instance/managed-instance-link-extend-availability-group)
- [Disaster recovery with Managed Instance link](https://learn.microsoft.com/azure/azure-sql/managed-instance/managed-instance-link-disaster-recovery)
- [What's new in Azure SQL Managed Instance](https://learn.microsoft.com/azure/azure-sql/managed-instance/doc-changes-updates-release-notes-whats-new)
- [Retirement: Azure DMS (classic) SQL Server scenarios](https://azure.microsoft.com/updates/retirement-azure-database-migration-service-classic-sql-server-scenarios-deprecation)
- [TRUSTWORTHY database property](https://learn.microsoft.com/sql/relational-databases/security/trustworthy-database-property)
- [Signing stored procedures in SQL Server](https://learn.microsoft.com/dotnet/framework/data/adonet/sql/signing-stored-procedures-in-sql-server)
- [ADD SIGNATURE (Transact-SQL)](https://learn.microsoft.com/sql/t-sql/statements/add-signature-transact-sql)
- [Server configuration: clr strict security](https://learn.microsoft.com/sql/database-engine/configure-windows/clr-strict-security)
- [SQL Server security best practices](https://learn.microsoft.com/sql/relational-databases/security/sql-server-security-best-practices)
- [Automated backups in Azure SQL Database](https://learn.microsoft.com/azure/azure-sql/database/automated-backups-overview)
- [Azure region pairs and nonpaired regions](https://learn.microsoft.com/azure/reliability/regions-paired)
- [List of Azure regions](https://learn.microsoft.com/azure/reliability/regions-list)
- [Ledger overview](https://learn.microsoft.com/sql/relational-databases/security/ledger/ledger-overview)
- [Ledger digest management](https://learn.microsoft.com/sql/relational-databases/security/ledger/ledger-digest-management)
- [Ledger database verification](https://learn.microsoft.com/sql/relational-databases/security/ledger/ledger-database-verification)
- [Ledger considerations and limitations](https://learn.microsoft.com/sql/relational-databases/security/ledger/ledger-limits)
- [Migrate data from regular tables to ledger tables](https://learn.microsoft.com/sql/relational-databases/security/ledger/ledger-how-to-migrate-data-to-ledger-tables)
- [Database ledger](https://learn.microsoft.com/sql/relational-databases/security/ledger/ledger-database-ledger)
- [Always Encrypted with secure enclaves](https://learn.microsoft.com/sql/relational-databases/security/encryption/always-encrypted-enclaves)
- [Enable secure enclaves in Azure SQL Database](https://learn.microsoft.com/azure/azure-sql/database/always-encrypted-enclaves-enable)
- [Run T-SQL statements using secure enclaves](https://learn.microsoft.com/sql/relational-databases/security/encryption/always-encrypted-enclaves-query-columns)
- [Configure column encryption in place with secure enclaves](https://learn.microsoft.com/sql/relational-databases/security/encryption/always-encrypted-enclaves-configure-encryption)
- [Manage keys for Always Encrypted with secure enclaves](https://learn.microsoft.com/sql/relational-databases/security/encryption/always-encrypted-enclaves-manage-keys)
