---
title: Module 12 answers · Azure SQL and SQL Server at Scale (Q551–Q600)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full architect answers to the Module 12 questions on Azure SQL Database, SQL Managed Instance and SQL Server. Topics are service tiers, elastic pools and serverless, Hyperscale and named replicas, Query Store and stable query plans, indexes, statistics and tempdb, locking, version stores and partitioning, and Always On, failover groups and data rules. Each answer gives the root cause, the production fix, the trade-offs and a hard follow-up question.
---

This page answers 50 interview cases about Azure SQL and SQL Server under heavy load. When a database slows down, you need to find which limit or design choice is the real cause.

## Learning objectives

After reading this page, you'll be able to:

- Choose a service tier, pool design or migration target and explain the cost
- Use Hyperscale replicas for reads without surprising delays or data leaks
- Find and fix unstable query plans with Query Store and hints
- Diagnose index, statistics, tempdb and locking problems
- Plan failover, data location and tamper evidence for regulated data

## In short

This page has the full answers to Module 12 of the [Solution Architect Interview Encyclopedia](#sa-index-3). The questions ask you to understand Azure SQL Database, SQL Managed Instance and SQL Server from the inside. Do not treat the database engine as a closed box. The topics are:

- service tiers, elastic pools (shared capacity) and serverless;
- where Hyperscale keeps its data pages;
- Query Store, parameter sniffing (a plan built for the first values sent) and stable plans;
- indexes, statistics and tempdb (the temporary work database);
- locking, version stores (old row copies) and partitioning;
- Always On, failover groups and data rules.

**All 50 answers are here: Q551–Q600.** The next module continues in [Module 13 answers](#sa-m13). The titles are also listed in [Index Part 3](#sa-index-3/h-module-12-relational-databases-azure-sql-sql-server-at-scale-q551-q600).

Earlier modules are:

[Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid).

[Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming).

[Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency).

[Module 10 answers](#sa-m10) (.NET web APIs and data access) and [Module 11 answers](#sa-m11) (caching and distributed state).

We checked product behaviour, tiers, limits, versions and retirement dates against Microsoft Learn in December 2026. The pages we used are listed under Sources.

- Sometimes a question assumes something that Learn does not confirm. The answer says so.
- Anything we could not confirm is marked "check the current docs".
- T-SQL or C# code marked "shape only" shows the idea. It is not a tested script.

All companies and numbers in the questions are made up.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, and the hidden limit or link. How to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the harm. Then make the lasting fix. Then add a guardrail (safety check). Includes the exact Azure settings, and a short code sample where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose something else. |
| **Follow-up** | The next question from a strict senior interviewer, with a 2–3 sentence answer. |

> **Interview tip:** Say your answer out loud before you read ours.
>
> - Spend 30 seconds on the root cause and how you would prove it.
> - Spend two minutes on the fix, step by step.
> - Spend 30 seconds on trade-offs.
>
> Interviewers notice when you pick a bigger SKU (size you pay for) before you name the real limit.

## Platform choice, service tiers, elastic pools and serverless (Q551–Q559)

These cases are about where a database runs and what it shares. An **elastic pool** shares capacity between databases, and **serverless** adjusts compute to demand.

### Q551. Month-end grocery tenant swamps a 260-database pool

> **Scenario.** A loyalty software company keeps 260 shop databases in one vCore elastic pool (shared capacity). At every month end, one grocery customer's reports push the pool to 100% CPU, and 180 others see 30-second timeouts. How do you contain this noisy neighbour with limits, pool design or moving customers? What does each cost?

> **The idea:** An **elastic pool** works only if its databases are busy at different times. Without per-database limits, one busy tenant can use what everyone else needs.

#### Architectural answer

**1. Root cause / core challenge**

A pool assumes that only some databases are busy at the same time. Learn says this clearly. Databases share CPU, memory, workers (threads that run requests), `tempdb` and log throughput. They do so "on the assumption that only a subset" are active. The grocery tenant (customer) breaks this assumption on a fixed date.

The pool almost certainly still has **max vCores per database equal to the pool size**. So one database may use every vCore (virtual CPU core). Its reports then take the whole pool. Other tenants' queries wait for CPU. They reach the default SqlClient command timeout of 30 seconds.

Two details affect every fix:

- The per-database min and max apply to **all** databases in the pool. Learn says you cannot set them for one database.
- You set them in vCores. But they also scale data IO, log IO, memory and workers in the same proportion. All databases in the pool still share `tempdb`.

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

Use it together with `sys.elastic_pool_resource_stats`, which shows the pool total. Also use Query Store (the database's history of queries) in the grocery database to find the queries that use the most CPU.

**2. Production architectural fix**

1. **Reduce the harm this month-end.** Lower the per-database max. Take an example pool of 24 vCores. A max of 6 keeps at least 18 vCores for everyone else. The reports run longer, but nobody times out.

```bash
# Shape only — check the current docs. Applies to every database in the pool.
az sql elastic-pool update -g rg-loyalty -s sql-loyalty-01 -n pool-retail \
  --db-max-capacity 6 --db-min-capacity 0
```

2. **Improve the queries before you buy more.** You know when the reconciliation reports will run. Query Store usually shows a few large scans. You can often remove them with one of these:
   - a columnstore index (an index stored by column);
   - a summary table that you rebuild every night;
   - a shorter date range.
3. **Move the tenant, but not while it is busy.** Learn warns that moving a busy database slows both the database and the pool. Move it in the middle of the month. Give it its own single database, or put it in a "large tenant" pool with a higher per-database max.
4. **Run reports away from the primary (the main copy).** General Purpose pools have no read scale-out (a spare copy that answers reads). You have two options:
   - a readable geo-replica (copy in another region) of the tenant's single database;
   - Business Critical. Learn says its read scale-out replica is extra compute at no extra charge.

   Send reports to that copy with `ApplicationIntent=ReadOnly`.
5. **Design several pool types, not one pool.** Use:
   - a small-tenant pool with a low per-database max;
   - a large-tenant pool with a higher one;
   - what Learn calls a "quarantine" pool. New tenants stay there until one business cycle shows how they behave.
6. **Guardrails.** Send an alert when pool CPU goes above 70% and when workers go above 80%. Learn recommends these averages. Run a monthly job that ranks each tenant by peak vCores. It flags any tenant that uses more than an agreed share of its pool.

**3. Key trade-offs** (costs are shown as capacity; prices differ by region)

| Option | Capacity cost | Hidden cost |
|---|---|---|
| Per-database max of 6 | None | Limits every tenant's short peaks, not just grocery |
| Min vCores per database | Not possible here. Even 0.25 × 260 = 65 vCores. That is more than the pool. | Learn says a min above 0 limits how many databases fit |
| Own single database, 8 vCores (example) | +8 vCores used by one tenant. A smaller pool offsets part of this. | One more resource to patch, monitor and price |
| Readable replica for reports | A full second database of compute | The replica is slightly behind. Reports read slightly old data. |
| Planned scale-up for 3 days | Double the pool for about 10% of the month, billed by the hour | A short failover at each scale. You need spare capacity to do it. |

Put the cost of isolation into the customer contract. A "large tenant" price level pays for its own database.

#### Follow-up question and quick answer

> **Follow-up:** Why not give the grocery tenant a higher limit, and everyone else a lower one?
>
> **Quick answer:** Not in one pool. Learn says the per-database min and max apply to all databases in the pool. You cannot change them for one database. To treat tenants differently, place them differently: separate pools with different per-database settings, or separate databases.

> 🔗 **Go deeper:** [Q242. One tenant's import starves 2,000 small tenants](#sa-m05/h-q242-one-tenant-s-import-starves-2-000-small-tenants) · [Azure SQL: replicas for reads, failover for safety](#sd-replication-sharding/h-azure-sql-replicas-for-reads-failover-for-safety) · [Azure SQL Database](#azs-databases/h-azure-sql-database)

### Q552. One school's blocking chain exhausts pool workers

> **Scenario.** An education software company's elastic pool rejects requests with worker limit errors at 9 a.m. while pool CPU is 35%. One school's timetable job holds a lock for four minutes, and 900 of its requests wait behind it. Why did one customer's blocking chain take down the whole pool, and how do you prevent it?

> **The idea:** A request waiting on a lock does no work but still holds a **worker** thread. So workers can run out while CPU looks low.

#### Architectural answer

**1. Root cause / core challenge**

A blocked request (one waiting for a lock) still holds a worker thread while it waits. It uses no CPU. So CPU stays at 35% while the workers run out.

Learn names this exact case. Workers "pile up due to longer running queries, large blocking chains, or excessive query parallelism". A blocking chain is a queue of requests, each waiting for the one before.

Workers are limited at two levels:

- **Per database:** on standard-series (Gen5) hardware, Learn gives 100 workers for each vCore of the per-database max. A database in a pool gets the same limit as a single database of that size.
- **Per pool:** for example, an 8-vCore General Purpose pool has 840 workers.

Suppose the per-database max is equal to the pool size (8 vCores). Then one school may hold 800 of the pool's 840 workers.

- The 900 waiting requests take all 800.
- That school gets error 10928 ("Resource ID 1", the database worker limit).
- All other tenants share the last 40 workers. So a normal 9 a.m. rush gets error 10936, the pool limit.

Learn says the words "request limit" in the message are old. The limit really counts workers. A parallel plan (one query on many threads) uses several workers.

Why did RCSI not help? RCSI (read committed snapshot isolation: readers see the last saved version) is on by default in Azure SQL Database. Optimized locking is always on.

But both only stop readers from blocking writers. Two writers on the same rows still block each other. Learn also lists cases where "lock after qualification" (lock a row only after it matches) is not used.

These include hints such as `UPDLOCK` and `HOLDLOCK`, and stricter isolation levels (rules for what transactions see). `TransactionScope` uses Serializable by default, so check for it.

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
- Run Learn's query for the head blocker (the session at the front of the queue). It joins `sys.dm_exec_requests.blocking_session_id` to `sys.dm_exec_sessions`. If no workers are free, connect with the Dedicated Admin Connection (a reserved admin channel). Learn says it still works.

**2. Production architectural fix**

1. **Reduce the harm.** Find the head blocker. Check with the school, then `KILL` it. Accelerated database recovery (fast rollback) keeps the rollback short.
2. **Limit how far the damage can spread.** Set the per-database max to 2 vCores. Each school can then use at most 200 workers. The other schools keep at least 640. This limit applies to every database and also limits CPU. So check that no school needs more at its peak.
3. **Fix the job.** Rewrite the timetable build as short transactions:
   - first build the data in a staging table (a temporary holding table), outside any transaction;
   - then copy it across in batches of a few hundred rows, in key order;
   - commit each batch.

   No lock then lasts more than a second or two.
4. **Fail fast instead of waiting.** For screens that users wait on, set `SET LOCK_TIMEOUT` (for example 5,000 ms, illustrative) and `SET XACT_ABORT ON`. A blocked request then returns error 1222 and frees its worker. Avoid locking hints. Set the isolation level yourself on every `TransactionScope`.
5. **Give each tenant its own limit in the app.** This is called a bulkhead (a wall that stops one part sinking the rest). Allow each tenant only N database calls at once, using a semaphore (a counter of free slots) for each tenant. A blocked school can then never queue 900 requests.

```csharp
// Shape only. One gate per tenant; excess requests fail fast with 429.
static readonly ConcurrentDictionary<string, SemaphoreSlim> Gates = new();
var gate = Gates.GetOrAdd(tenantId, _ => new SemaphoreSlim(40));
if (!await gate.WaitAsync(TimeSpan.FromMilliseconds(200), ct))
    return Results.StatusCode(429);
try { return await handler(ct); } finally { gate.Release(); }
```

6. **Guardrails.** Send an alert when any database's workers go above 80%, and when the pool's do. Learn says connections fail when usage reaches 100%. Log blocking chains that last more than 30 seconds. Run heavy jobs outside the 9 a.m. login rush.

**3. Key trade-offs**

- **Per-database max of 2:** it limits workers, but it also limits CPU for every tenant's real peaks.
- **Lock timeouts:** users see quick errors instead of a frozen screen. So the app must run the whole transaction again.
- **Batched job:** readers may see a half-finished timetable for a short time. Set a version flag when the last batch commits.
- **Tenant bulkhead:** extra app code. It protects the pool even from failures you did not expect.
- **A bigger pool:** it allows more workers, but it only delays the problem. A four-minute lock can fill a pool of any size.

#### Follow-up question and quick answer

> **Follow-up:** Would it help to lower MAXDOP (the most threads one query may use)?
>
> **Quick answer:** Only a little. MAXDOP is the most threads one query may use. Learn says parallel plans use several workers for one request. So with MAXDOP 1, the worker count stays close to the request count. But these 900 requests are blocked, not parallel. The real fixes are shorter locks and a limit per tenant.

> 🔗 **Go deeper:** [1. The blocking chain, head blocker first](#db-concurrency/h-1-the-blocking-chain-head-blocker-first) · [Optimized locking: TID locking and lock after qualification](#db-concurrency/h-optimized-locking-tid-locking-and-lock-after-qualification) · [Q241. Bulkheads between PDF exports and dashboards](#sa-m05/h-q241-bulkheads-between-pdf-exports-and-dashboards)

### Q553. Serverless saving versus the morning resume outage

> **Scenario.** A county council moved its planning website to a serverless General Purpose database. The bill hardly fell, because a monitoring agent logs in every five minutes. After silencing it, the first residents each morning get connection failures for nearly a minute. How do you keep the saving without the morning outage?

> **The idea:** **Serverless** saves money only when the database can pause, and waking takes time. Anything that keeps logging in stops the pause.

#### Architectural answer

**1. Root cause / core challenge**

Both problems come from the same feature.

**Why the bill did not fall.** Serverless can auto-pause (stop compute when idle). It needs zero sessions and zero user CPU for the whole auto-pause delay. In General Purpose, the shortest delay is 15 minutes and the default is 60.

A login every five minutes restarts that timer. So the database never paused. You paid all night for its minimum compute.

That is the larger of two values: min vCores, or min memory divided by 3 GB.

Logins are not the only thing that wakes the database. Viewing audit records, Query Store settings, vulnerability assessment scans (security checks) and changing tags also wake it.

**Why mornings fail.** When the database is paused, the first login starts the resume (wake-up). That login gets error **40613**, database unavailable. Learn says a resume takes "generally about one minute".

The app does not retry, or it stops retrying in less than a minute. So the first residents see errors until the database is online. After that, the buffer pool (data held in memory) is empty. So the first pages are also slower.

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

- The Azure Monitor activity log shows each Resume Databases operation. The `Caller` property shows what caused it.
- `app_cpu_billed` shows that you paid for minimum compute all night.
- The app logs show error 40613 on `Open` in the first minute after 08:00.

**2. Production architectural fix**

1. **Make every connection survive a wake-up.** Use Microsoft.Data.SqlClient's configurable retry. Its built-in list of temporary errors includes 40613 and 4060. Allow about 90 seconds of retries (illustrative) when connections open at start-up and in background jobs. User requests keep a short limit and show a friendly "starting up" page.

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

2. **Wake the database before residents arrive.** A function on a timer connects at 07:30 on working days. It retries through error 40613. Then it runs a few queries that load the busy search tables into memory.
3. **Set the delay to fit the working day.** Choose an auto-pause delay that keeps the database online through quiet gaps in the day. It then pauses only at night and at weekends. A longer delay costs minimum compute in the gaps. A pause in mid-afternoon means the next resident gets a minute of errors.
4. **Monitor without logging in.** Replace the agent's test login with Azure Monitor platform metrics, Resource Health and the activity log. If you must test with a login, run it only in opening hours. Check the activity log `Caller` after each change.
5. **Know when to stop.** The portal may need to answer at once at 3 a.m. Then turn auto-pause off (`--auto-pause-delay -1`) and keep a low min vCores, or move to provisioned (always on) compute.

**3. Key trade-offs**

| Option | Saving kept | Cost or risk |
|---|---|---|
| Retry only | All of it | The first resident waits up to a minute |
| 07:30 wake-up plus retry | Nights and weekends | One more scheduled part to look after |
| Longer auto-pause delay | Nights only | You pay minimum compute in daytime gaps |
| Auto-pause off, low min vCores | Automatic scaling only | Pays minimum compute 24/7 |
| Provisioned compute | None | Simplest. Learn says it suits workloads that cannot accept wake-up delays. |

Also check what else stops pausing. Learn lists geo-replication, failover groups, long-term backup retention and a server DNS alias.

#### Follow-up question and quick answer

> **Follow-up:** Residents also use the website at weekends, at times you cannot predict. Does the wake-up job still work?
>
> **Quick answer:** Not by itself. A first visitor at an unknown time will always find the database paused. So at weekends, depend on retries with a friendly holding page. If weekend traffic is so regular that the database rarely pauses, serverless saves little. Then provisioned compute is simpler.

> 🔗 **Go deeper:** [Q64. Scale-to-zero cold start versus idle cost](#sa-m02/h-q64-scale-to-zero-cold-start-versus-idle-cost) · [8. .NET: explicit isolation and safe retries](#db-concurrency/h-8-net-explicit-isolation-and-safe-retries) · [Azure SQL Database](#azs-databases/h-azure-sql-database)

### Q554. Log write latency halves card-authorisation throughput

> **Scenario.** A payments company moves its card approval database from on-premises flash disks to Azure SQL General Purpose. Commit time rises from 1 ms to 7 ms, WRITELOG (log write wait) is the top wait, and peak speed halves at 40% CPU. What is the root cause? Do you move to Business Critical or Hyperscale, or change how you commit?

> **The idea:** Every commit waits for the log to be saved. Storage reached over a network is slower than local disk, so write delay can limit throughput.

#### Architectural answer

**1. Root cause / core challenge**

General Purpose uses remote storage. Data files and log files are kept in Azure Blob Storage, and the database reaches them over the network. Learn's resource limit tables give these write IO latencies (time for one write):

| Tier | Write IO latency | Storage |
|---|---|---|
| General Purpose | **5–7 ms** | Remote |
| Business Critical | **1–2 ms** | Local SSD |
| Hyperscale | **1–4 ms** | See point 3 below |

So 7 ms is not a fault. The tier is working as the documents say.

A fully durable commit (safe even after a crash) returns only after its log block is saved to disk. So every card approval must wait for a log write. Commit latency, not CPU, limits the speed. This follows Little's law (speed equals work in progress divided by time for each).

- A session that commits one approval at a time does at most 1,000 / 7 ≈ 140 commits a second.
- On flash disks it did about 1,000.

Group commit (several commits share one write) and more sessions win some speed back, but not all. That is why speed halved while CPU was only 40%.

Learn gives a second limit. With "small log I/O operations generated by frequent commits", you may not reach the documented max log rate. The reason is the IOPS (reads and writes per second) limit on the blob below. Many tiny commits reach the IOPS limit before they reach the MiB/s limit.

How to prove it:

- `sys.dm_os_wait_stats`: the average WRITELOG wait for each task is near 5–7 ms.
- `sys.dm_io_virtual_file_stats` for the log file: the delay for each write is in the same range, and the average write is small.
- `sys.dm_db_resource_stats`: `avg_log_write_percent` is well below 100%. This shows that latency is the limit, not the log rate governor (Azure's cap on log writing).

**2. Production architectural fix**

1. **Decide about safety first.** A card approval must be saved for good before you approve it. So do not use delayed durability (commit before the log is saved). Learn says you risk losing committed transactions after a crash or restart. It gives no durability guarantee on availability group secondaries (standby copies).
2. **Move to Business Critical to get low latency.**
   - Data and log are on local SSD.
   - A commit waits until enough secondary replicas have saved the log. Learn still lists 1–2 ms writes.
   - It also allows a higher log rate. For example, 96 MiB/s at 8 vCores, against 36 MiB/s for General Purpose.
   - It includes a free read scale-out replica for approval look-ups.

   Before you switch, test with a copy and replay real load.
3. **Choose Hyperscale only for other reasons.** Its log service writes to a landing zone (first stop for log records) on Azure Storage, at 1–4 ms. It gives 100 MiB/s on standard-series and 150 MiB/s on premium-series. Choose it for size (up to 128 TB) or log speed, not for the lowest commit latency.
4. **Change how you commit, in any case.** This means fewer log writes on any tier:
   - Stop many small automatic commits. One approval should be one transaction and one round trip, through a stored procedure.
   - Write audit and telemetry (monitoring data) rows outside the approval transaction, through a queue.
   - For bulk side jobs, such as settlement files, put many rows in one commit. Use a table-valued parameter (a whole table passed as one input).
5. **Guardrails.** Send an alert when the average WRITELOG wait goes above 3 ms. Set an SLO (agreed target) for commit latency. Check it whenever you review the tier.

```sql
-- Average WRITELOG wait since the counters last reset.
SELECT wait_type, waiting_tasks_count,
       wait_time_ms * 1.0 / NULLIF(waiting_tasks_count, 0) AS avg_ms
FROM sys.dm_os_wait_stats
WHERE wait_type = 'WRITELOG';
```

Next-gen General Purpose has faster storage. But it is an option for SQL Managed Instance, not an Azure SQL Database tier. So it is not a choice here.

**3. Key trade-offs**

| Option | Latency | Cost and risk |
|---|---|---|
| Business Critical | 1–2 ms writes | Each vCore costs more (check pricing). Local storage limits the size. |
| Hyperscale | 1–4 ms writes | Grows to 128 TB with a high log rate. Commit latency can be higher than Business Critical's. |
| Change the commit pattern | Fewer log writes | Takes engineering time. Never group approvals that each need their own answer. |
| Delayed durability | Fastest | Loses approved payments on failover (switch to a standby). Not acceptable. |

Choose General Purpose only if you can change the approval path to make far fewer commits than approvals. Card approval rarely allows that.

#### Follow-up question and quick answer

> **Follow-up:** Business Critical waits for the standby copies to save the log. Why is it not slower than General Purpose?
>
> **Quick answer:** It copies the log to local SSDs over a fast network inside the data centre. Learn still lists this at 1–2 ms writes. General Purpose writes over the network to Blob Storage, at 5–7 ms. Test both with your own replayed load before you decide.

> 🔗 **Go deeper:** [Azure SQL deployment models: where the pages and the log actually live](#db-storage-internals/h-azure-sql-deployment-models-where-the-pages-and-the-log-actually-live) · [The transaction log: the ledger](#db-storage-internals/h-the-transaction-log-the-ledger) · [Choosing an Azure SQL deployment option](#db-cheatsheet/h-choosing-an-azure-sql-deployment-option)

### Q555. Pools, serverless or shared schema for 1,500 HR databases

> **Scenario.** An HR software vendor runs 1,500 customer databases in eDTU pools costing £38,000 a month, and 80% are idle outside payroll week. The options are vCore pools, serverless per database, or moving small customers into one shared database. Which mix do you choose, and what proof sets the line between them?

> **The idea:** Pools save money when databases peak at different times. If they all peak together, you pay for that peak all month.

#### Architectural answer

**1. Root cause / core challenge**

A pool saves money when the busy times are different for each database. Here they are not. In payroll week, most of the 1,500 databases are busy in the same few days.

So the pools are sized for the payroll week peak. They are almost idle for about three weeks a month. That is where the £38,000 goes.

Each option has a different catch:

- **vCore pools:** you still pay for the peak all month. You gain Azure Hybrid Benefit (reuse of licences you own) and reservations (a discount for a fixed term). A General Purpose pool holds up to 500 databases, so you need at least three pools.
- **Serverless for each database:**
  - While paused, you pay only for storage. While online, you pay per second.
  - "Online" includes the auto-pause delay, 15 minutes or more, after every burst of work.
  - Azure Hybrid Benefit and reservations do not apply.
  - Serverless databases cannot join pools.
  - Long-term backup retention (LTR), geo-replication (a copy in another region) and failover groups all stop auto-pause. This matters for HR rules on keeping data.
- **Shared schema (all customers in the same tables):** the lowest cost per tenant. But Learn says there is no built-in limit on resources per tenant. And restoring one tenant becomes a whole project.

You must decide from how each database behaves, not from averages.

**2. Production architectural fix**

1. **Collect 90 days of data.** `sys.resource_stats` keeps only about two weeks. So first send the metrics to Log Analytics. For each database, work out:
   - **Online hours per month:** every 5-minute block with any activity, plus the auto-pause delay after each one. A nightly job that logs in every hour keeps a database online all month.
   - **Peak vCores:** the p95 (the value that 95% of samples stay under) in payroll week.
   - **Size, custom changes and contract terms:** need for its own database, where data must stay, and restore promises.
2. **Size pools from the combined demand.** For each 5-minute block, add up the demand of all candidate databases. Then take the p95 of that total. Do not add up each database's p95. This gives the real pool size for payroll week.
3. **Use one comparison to draw the line.** For each database, compare two costs:
   - Serverless: its online vCore-seconds (never below its minimum compute) plus storage.
   - Pool: its share of the pool vCores.

   Put it in serverless when its online hours are low. For example, 40 online hours a month (illustrative) out of 730 hours.
4. **The default mix.**
   - **Large and steady tenants:** vCore pools, with Azure Hybrid Benefit and reservations where licences allow. Keep each pool to a few hundred databases. Give large tenants a separate pool.
   - **Tenants with bursts of work, mostly paused, without LTR or geo-replication:** serverless. Retry on error 40613, and wake the databases before payroll.
   - **Tiny tenants:** the shared schema, but only where contracts allow sharing. Use row-level security (each user sees only their own rows). Put the tenant ID first in every key. This means rebuilding the product, so do it last.
5. **Guardrails.**
   - Every month, sort the databases into groups again from the exported data.
   - Alert on serverless databases that never pause. The `Caller` in the activity log shows the cause.
   - Alert on pools above 70% CPU in payroll week.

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

The 1% activity limit is only an example. Check it against the session counts.

**3. Key trade-offs**

| Option | Wins when | Costs |
|---|---|---|
| vCore pools | Busy times differ, or databases are online many hours | You pay for the shared peak all month |
| Serverless per database | Few online hours, no LTR or geo-replication | Errors on wake-up, no AHB or reservations, a minimum bill for each database |
| Shared schema | Thousands of tiny tenants | Weak isolation, hard restore of one tenant, noisy neighbours inside one database |

Also check whether you can spread payroll runs across the week. A lower shared peak makes every pool smaller.

#### Follow-up question and quick answer

> **Follow-up:** A large customer's contract says it must have its own database. But it uses very little. Where do you put it?
>
> **Quick answer:** Its own database meets the contract, both in a pool and in serverless. If it has no LTR or geo-replication, serverless is cheapest. If not, put it in a small-tenant pool. Then set the price of that contract term to match.

> 🔗 **Go deeper:** [Azure SQL sharding: the shard map](#sd-replication-sharding/h-azure-sql-sharding-the-shard-map) · [Q476. One query filter for tenant and soft delete leaks leavers](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers) · [Q461. Per-tenant connection strings fragment the pool](#sa-m10/h-q461-per-tenant-connection-strings-fragment-the-pool)

### Q556. DTU Premium to vCore sizing for IO-bound batches

> **Scenario.** An insurer's claims database has been on a DTU Premium tier for six years. Finance wants it cheaper. The database administrator (DBA) says DTU use reaches 95% only during heavy disk batch windows. How do you turn DTU use into a vCore size, and where do Azure Hybrid Benefit and reservations change the answer?

> **The idea:** A **DTU** figure is only the highest of CPU, data IO and log writing. Find which one is busy before you choose vCores.

#### Architectural answer

**1. Root cause / core challenge**

A DTU (database transaction unit) is a mix of CPU, data IO and log writing. Learn defines DTU percentage as the highest of three numbers at that moment:

- `avg_cpu_percent`
- `avg_data_io_percent`
- `avg_log_write_percent`

So "95% DTU in batch windows" means one of the three reached its limit. It does not say which one. The DBA says it is IO (disk reads and writes). If you size the vCores from the DTU number, you may buy CPU to fix an IO limit.

Learn gives two methods:

- **Rule of thumb:** every 125 Premium DTUs need *at least* 1 vCore. Take an example P6 with 1,000 DTUs. 1,000 ÷ 125 = 8 vCores. That is the lowest you should go.
- **Mapping query:** you run it in the database. It reads `sys.dm_user_db_resource_governance`, the scheduler count and the job object. It returns the logical CPUs and memory per core that the DTU database really gets. It also gives the matching vCore count for each hardware family.

Learn also warns that this query matches **CPU** only. On the same hardware and vCore count, vCore limits for IOPS and log speed are often higher than DTU limits. So a workload limited by IO may need *fewer* vCores.

The second trap is the tier. Learn matches Premium to Business Critical, which also uses local SSD. If you move down to General Purpose, the data moves to remote storage. An IO-heavy batch can then get slower, even with more cores.

How to prove it: take the 14 days of five-minute history in `sys.resource_stats` (query it in `master`). Break it down by each of the three numbers and by hour.

**2. Production architectural fix**

1. **Find which resource is the limit.**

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

2. **Get the starting CPU and memory** from Learn's DTU-to-vCore mapping query. Keep at least the same total memory. Batch scans and large memory grants (memory set aside for a query) need it.
3. **Compare the IO and log limits, not only cores.** `sys.dm_user_db_resource_governance` shows the real limits for IOPS and log rate (for example `primary_max_log_rate`). Read them on the DTU database and on trial vCore copies.
4. **Test, do not guess.** Learn lets you copy a database from DTU to a vCore size with no special order of steps. The target size must support the source's data size.
   - Make two copies, for example Business Critical at the mapped size and one size down.
   - Make a third copy and convert it to Hyperscale.
   - Replay the batch window on each.
   - Compare the total time and the three percentages.
5. **Improve the batch.** IO peaks often come from scans that a covering index (one that holds every column the query needs) would remove. This can save more than any tier choice.
6. **Add the discounts last**, after the size is proven:
   - **Azure Hybrid Benefit** works only on provisioned (fixed, always on) vCore compute. It does not work on DTU or serverless. With Software Assurance, one Enterprise core covers one Business Critical vCore or four General Purpose vCores. Four Standard cores cover one Business Critical vCore.
   - **Hyperscale** has no SQL licence fee. So Hybrid Benefit does not apply to new Hyperscale databases.
   - **Reservations** last one or three years and work only for vCore. Learn says you cannot reserve DTU databases. Size flexibility keeps the discount when you change size in the same tier and region.
7. **Guardrails.** Set separate alerts on CPU, data IO and log write. Never alert on DTU%. Check again after 30 days, before you buy the reservation.

The move works like a change of size, with a short disconnect at the end. You can go back to DTU later, except from Hyperscale.

**3. Key trade-offs**

| Target | Gain | Cost or risk |
|---|---|---|
| Business Critical, sized by IO | Local SSD behaves the same as Premium. Hybrid Benefit and reservations apply. | Its licence part costs the most per vCore |
| General Purpose | Cheapest per vCore | Remote storage. The batch may slow down, so test before you choose. |
| Hyperscale | No licence fee, separate read replicas | No Hybrid Benefit for new databases. You cannot go back, unless you reverse within 45 days. |
| Three-year reservation | Biggest discount | Ties you to a tier and region. Buy only after the size has stayed steady. |

#### Follow-up question and quick answer

> **Follow-up:** The load in the daytime is light. Why not use serverless?
>
> **Quick answer:** Learn says serverless has no Hybrid Benefit, limits memory to 3 GB per max vCore. It also allows only 75% of the provisioned worker limit. That hurts the batch you are sizing for, which needs a lot of memory. Serverless suits idle databases with hard-to-predict use. A claims system with daytime transactions and a known nightly peak suits provisioned compute plus a reservation.

> 🔗 **Go deeper:** [Azure SQL deployment models: where the pages and the log actually live](#db-storage-internals/h-azure-sql-deployment-models-where-the-pages-and-the-log-actually-live) · [Resource pressure in Azure SQL Database](#db-storage-internals/h-1-resource-pressure-in-azure-sql-database) · [Azure SQL Database](#azs-databases/h-azure-sql-database)

### Q557. Choosing MI, SQL Database or VM for 60 databases

> **Scenario.** A manufacturer is moving 60 SQL Server databases that use SQL Agent jobs, cross-database queries, CLR and a link to a factory system. Its half-done Azure Data Studio assessment died when the tool retired. Do you choose Azure SQL Database, SQL Managed Instance on next-gen General Purpose, or SQL Server on VMs, and why?

> **The idea:** Choose the target from the features your databases depend on. Each missing feature is extra work or rules that option out.

#### Architectural answer

**1. Root cause / core challenge**

The list of dependencies (features the databases rely on) decides the target. Learn's feature comparison answers most of it:

| Dependency | Azure SQL Database | SQL Managed Instance |
|---|---|---|
| SQL Agent | No (use elastic jobs) | Yes. Only T-SQL, SSIS and replication steps. Command-shell steps are not supported. |
| Cross-database queries | No (elastic query, preview) | Yes, inside the instance |
| CLR | No | Yes, but only `CREATE ASSEMBLY FROM BINARY`, with no access to the file system |
| Linked servers | No | Only to SQL Server, SQL Database, SQL MI and Synapse SQL. Other database engines and files are not supported. |

So you cannot use Azure SQL Database unless you rewrite four features. Managed Instance (MI) covers three of them. The fourth is the real decision: the linked server (a direct query link) to the MES appliance. MES means manufacturing execution system, the factory system.

- If the appliance runs SQL Server, MI works.
- If it runs another engine, or offers only ODBC, MI cannot reach it. Learn lists other database engines as unsupported targets.

The gap in the assessment is real too. Azure Data Studio and its migration add-on were retired on 28 February 2026. The replacements are:

- the **Migrate SQL Server** feature in SSMS 22 or later. It compares SQL Database, MI and VMs for readiness, size and cost.
- the **Azure Catalyst** (formerly Azure Migrate) appliance. It finds and assesses many servers without installing agents.
- **readiness assessments in Azure Arc** for SQL Server instances connected to Arc.

**2. Production architectural fix**

1. **Run the assessment again.** Use Azure Catalyst across all hosts, or SSMS 22 for each instance. Use Arc if the servers are already connected to it. "Ready with conditions" means there is work to do. It is not an approval.
2. **Build your own list of blockers.** Tools miss what the code is trying to do. Find which jobs run shell commands, and which assemblies (CLR code libraries) use files.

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

3. **Default target: SQL Managed Instance on next-gen General Purpose.**
   - Learn describes it as an upgrade of General Purpose.
   - It stores data on Elastic SAN instead of page blobs.
   - It supports 500 databases and 32 TB per instance.
   - It gives 6 MiB/s of log speed per vCore, up to 220 MiB/s.
   - It includes 3 IOPS per GB. You can change IOPS and memory separately.
   - Billing and reservations are the same as General Purpose.

   The Azure SQL blog announced it as generally available in November 2025. Check that it is available in your region.
4. **Place databases by which ones query each other.** Cross-database queries work only inside one instance. So put databases that join each other on the same instance. All sixty fit in one instance, but you may split them by factory.
5. **Rework what is left.** Move CmdExec and PowerShell job steps to Azure Automation or Functions. Test again any CLR assemblies that use files or the network. Check the current docs for permission set limits.
6. **Decide on the MES link.**
   - If the appliance speaks SQL Server, keep the linked server on MI, over a VPN or ExpressRoute (private line) path.
   - If it does not, replace the link with another integration. Use Azure Data Factory with a self-hosted integration runtime (an agent on your own network), or the supplier's API.
   - If you can do neither in time, put only the database that needs MES on **SQL Server on an Azure VM**. Move it later.
7. **Guardrail.** Make the inventory script a required check in the migration runbook (the written steps).

**3. Key trade-offs**

| Target | Choose when | Cost |
|---|---|---|
| Azure SQL Database | You are willing to rewrite Agent jobs, CLR and cross-database code | Rewrite work. You get the best platform features afterwards. |
| MI on next-gen General Purpose | Most databases: you keep instance features, and Azure runs the platform | You must plan the virtual network and subnet. Linked servers have limited targets. |
| SQL Server on Azure VM | Linked servers to non-SQL systems, jobs that run shell commands, or anything else MI blocks | You handle patching, high availability (HA) and backups |

A mix is normal: mostly MI, plus one or two VMs. Putting all 60 on VMs means running VMs for databases that did not need them.

#### Follow-up question and quick answer

> **Follow-up:** The MES supplier says its appliance really runs Oracle. Stored procedures query it every five minutes. What happens to them now?
>
> **Quick answer:** MI's linked servers and `OPENROWSET` cannot connect to Oracle. Move the five-minute data pull out of the database into Data Factory with a self-hosted integration runtime. Load the data into a staging table on MI. If the procedures need to read it live, keep that one database on a VM until the new integration is built.

> 🔗 **Go deeper:** [Step 1: assess](#db-cloud-migrations/h-step-1-assess) · [Choosing the target: Hyperscale or Managed Instance?](#db-cloud-migrations/h-choosing-the-target-hyperscale-or-managed-instance) · [Azure SQL Managed Instance](#azs-databases/h-azure-sql-managed-instance)

### Q558. Re-planning a migration factory after DMS classic

> **Scenario.** A delivery group's process for moving 400 databases used Azure DMS (classic) and the Azure Data Studio migration add-on, both now retired. 120 databases remain. A temporary bacpac export of a 2 TB database ran for 30 hours and failed at 90%. How do you plan new tools and switches for the rest?

> **The idea:** Migration tools retire, so a repeatable process needs checking. Match each database to a tool by its size and how long it can stop.

#### Architectural answer

**1. Root cause / core challenge**

There are two separate failures.

**The tools were retired.**

- SQL Server moves with Azure DMS (classic) were retired on 15 March 2026. DMS means Database Migration Service.
- Azure Data Studio and its Azure SQL migration add-on were retired on 28 February 2026.
- The current Azure DMS runs from the portal, PowerShell and the Azure CLI. It supports offline migration (the app stops while data moves) to Azure SQL Database. It supports online or offline migration to SQL Managed Instance and SQL Server on Azure VMs.

**The short-term replacement was the wrong tool for this size.** A bacpac is a logical export. It holds the schema (structure) plus data copied row by row through DacFx. An import rebuilds it at the other end. It is not a backup.

- Learn warns that import and export can need temporary disk up to three times the database size.
- The service's import machines have 450 GB of local disk.
- Learn recommends SqlPackage for anything over 150 GB.
- At 2 TB there is also no tracking of new changes. The export is one single copy. If it fails at 90%, you start again.

The fix is to move databases using the transaction **log** (the record of every change), not rows. Learn's table of migration methods shows which log-based path each target supports.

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

1. **Measure the 120 databases again.** Run Azure Catalyst discovery, or the Migrate SQL Server assessment in SSMS 22. For each database, record the version, size, target and how much downtime is allowed.
2. **Choose a path for each target, as in the diagram:**
   - **To MI, from SQL Server 2016 SP3 or later:** use the **Managed Instance link**.
     - It copies the first data through a distributed availability group, then keeps copying changes.
     - Learn calls it the option with the least downtime.
     - It is the only true online path into Business Critical.
     - It needs VPN or ExpressRoute to the VNet-local endpoint.
     - It does not move logins or Agent jobs.
   - **To MI from older versions, or when you need control:** use **Log Replay Service** (LRS).
     - Copy full, differential and log backups to Blob Storage.
     - Start LRS in continuous mode, then complete the cut-over (the switch to the new system).
     - Learn's limits: one job runs for at most 30 days, and backups should use `CHECKSUM`.
   - **To VMs:** use native backup to URL with log restores, or Azure DMS online.
   - **To Azure SQL Database:** Azure DMS works only offline. For the 2 TB database, use transactional replication (copying each committed change), with SQL Database as the subscriber (receiver). Or ask whether it belongs on MI.
3. **Rebuild the factory automation** with Azure DMS PowerShell or CLI, the LRS cmdlets and link scripts. Track each database through these states: seeded (first copy done), in sync, rehearsed, cut over and decommissioned (old one removed).
4. **Practise, then switch in groups (waves).** Each switch has the same steps:
   - stop writes;
   - take the tail-log backup (the last piece of the log), or wait until the link delay is zero;
   - complete the restore, or fail over;
   - point DNS or connection strings to the new server;
   - run quick tests and compare row counts.

   Script the logins and Agent jobs. Even better, move logins to Entra during the switch.
5. **Rollback (going back).** SQL Server 2022 and 2025 can fail back over the link, if the MI update policy matches. Older versions cannot fail back. So keep the old source read-only for an agreed time.
6. **Guardrail.** Ban bacpac for production moves above an agreed size. Learn's 150 GB SqlPackage limit is a sensible line.

**3. Key trade-offs**

| Path | Strength | Cost |
|---|---|---|
| MI link | Least downtime. Any size that fits the target storage. | Needs a network to the VNet and SQL Server 2016 SP3 or later. No failback before SQL Server 2022. |
| Log Replay Service | Works from any source that makes native backups. You can script the whole chain. | 30-day job limit. Backups must be staged in Blob Storage. General Purpose is online, Business Critical is not truly online. |
| Azure DMS | One place to run and watch migrations | Only offline into SQL Database |
| Transactional replication | Online into SQL Database | Needs primary keys. Extra work to set up and watch. |

#### Follow-up question and quick answer

> **Follow-up:** The link copies 2 TB over a 1 Gbps ExpressRoute line that production also uses. How do you stop it slowing the working day?
>
> **Quick answer:** Take 1 Gbps as an example. 2 TB is about 2 × 8,000 ÷ 1 ≈ 16,000 seconds, or about 4.5 hours with the line completely full. Run the first copy at night. Or use LRS to copy from a full backup, and let the log catch up during the day. Watch the link delay. Decide go or no-go only after it stays in sync for a full business day.

> 🔗 **Go deeper:** [The tools, with their hedges](#db-cloud-migrations/h-the-tools-with-their-hedges) · [Step 6: the cutover runbook](#db-cloud-migrations/h-step-6-the-cutover-runbook) · [Go/no-go criteria](#db-cloud-migrations/h-go-no-go-criteria)

### Q559. Shared SQL admin to Entra-only and just-in-time access

> **Scenario.** A clinic scheduling software company keeps 900 customer databases on 30 logical servers. Its support desk shares one SQL admin login stored in a wiki. A customer's security review asks who can read their data and how you would prove it. How do you move to Entra-only sign-in, just-in-time access and audit proof?

> **The idea:** A shared admin login hides who did what. Give each person their own sign-in, with strong access only when needed and a record of it.

#### Architectural answer

**1. Root cause / core challenge**

The honest answer today is "anyone who ever opened the wiki". The shared server admin login can read every database on its server. It has no MFA (second sign-in check) and it never expires.

Every audit row shows the same `server_principal_name` (login name). You cannot link an action to a person. So you cannot prove anything to the customer.

Changing the password fixes nothing basic. The fix has four parts:

- one identity (account) for each person;
- no permanent access, only access raised for a limited time;
- SQL authentication (login with a database password) switched off, so the old way in is closed;
- proof that you can filter to one tenant's database.

First, prove what is exposed now. If auditing is on, group the last 90 days of audit rows by login, client IP and application name. You will find the admin login used from dozens of IP addresses and tools. Record that in the risk register.

**2. Production architectural fix**

1. **Contain the risk.** Change the admin password on all 30 servers and delete the wiki page. If server-level auditing to Log Analytics is not on, turn it on. Then the rest of the work is recorded.
2. **Set the Entra admin to a group, not a person.** For example, "sql-platform-admins". Learn says you need an Entra admin before you can turn on Entra-only authentication. Applications move to managed identities (accounts Azure manages for apps), added as contained users (users stored in the database itself). See [Q307](#sa-m07/h-q307-leaked-resource-key-to-entra-only-access). Remember the effect of one pool per tenant in [Q461](#sa-m10/h-q461-per-tenant-connection-strings-fragment-the-pool).
3. **Give support staff access only when needed.**
   - Create a "support-readers" group.
   - Make membership *eligible* (can be switched on) in **PIM for Groups**. PIM means Privileged Identity Management. Learn says it can control Azure SQL access.
   - In the activation policy, require MFA and a reason that names the ticket and tenant.
   - Require approval for write roles, and set a short maximum time.
   - In each tenant database, run `CREATE USER [support-readers] FROM EXTERNAL PROVIDER`. Give it a narrow read role, never `db_owner`.
4. **Turn on Entra-only authentication on each server.**
   - Run `az sql server ad-only-auth enable --resource-group rg --name srv01`.
   - Then confirm with `SERVERPROPERTY('IsExternalAuthenticationOnly')`.
   - Old SQL logins remain but can no longer connect. So delete them afterwards.
   - Assign the built-in policy *Azure SQL Database should have Azure Active Directory Only Authentication enabled* with **Deny**. Learn says it blocks new servers that break it. Later changes are reported as non-compliant.
   - High roles such as Owner or Contributor, or SQL Security Manager, can change this setting. SQL Server Contributor cannot. This lets you separate duties between people.
5. **Check what will break first.** Learn lists some features that Entra-only does not support in SQL Database: elastic jobs, SQL Data Sync, and `EXEC AS` for group members. Move schema changes to a pipeline that runs as a managed identity.
6. **Build the proof for each tenant.** Learn's audit fields include `server_principal_name_s`, `database_name_s`, `client_ip_s` and `application_name_s`. Learn also says failed Entra logins appear in the Entra sign-in logs, not in the SQL audit.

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

   Join this to the PIM activation history (who switched on access, when and why) and the group member list. That is your answer to the customer: named people, access for a limited time, with a reason, and every statement recorded.

7. **Guardrails.** Keep audits in immutable storage (nobody can change or delete it). Review access every quarter. Alert on any login outside the approved groups and identities.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| One support group for all tenants | 1 group, simple PIM | The proof is "allowed for all, switched on for one", supported by the audit |
| One group per tenant | Strong separation between customers | 900 groups to manage. Too much for most SaaS teams. |
| Server-level audit, all batches | Complete proof | Large volume across 900 databases. Learn suggests database-level or filtered audits for heavy transaction workloads. |
| Approval to switch on read access | Strongest control | Slower support. Keep it for write roles. |

#### Follow-up question and quick answer

> **Follow-up:** At 3 a.m. the on-call engineer needs access, and the person who approves is asleep. What is your emergency access plan?
>
> **Quick answer:** For a small on-call group, let read access be switched on with MFA but no approval. Keep approval for write roles. For real emergencies, keep two break-glass (emergency only) Entra accounts in the admin group. They exist only in the cloud, you watch them, and every sign-in raises an alert. The SQL admin password is not a backup plan on purpose: Entra-only blocks it.

> 🔗 **Go deeper:** [Azure SQL: contained users for each identity](#sec-managed-identity/h-2-azure-sql-contained-users-for-each-identity) · [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings) · [Scopes, app roles and groups: three different questions](#sec-entra-authz/h-scopes-app-roles-and-groups-three-different-questions)

## Hyperscale, read scale-out and named replicas (Q560–Q566)

**Hyperscale** splits compute, log and storage into separate parts. These cases show what that helps with and what it doesn't.

### Q560. Hyperscale remote reads slow the nightly scan

> **Scenario.** A streaming service moves its 18 TB viewing history database from Business Critical to Hyperscale to avoid storage limits. Single row lookups are fine. The nightly suggestions scan now takes 5 hours, not 70 minutes, waiting on remote reads. What changed in where data pages live? Do you redesign the job or the compute?

> **The idea:** Where data pages live decides how fast you can read them. A scan that was quick from local disk can crawl when pages come from elsewhere.

#### Architectural answer

**1. Root cause / core challenge**

First, a correction. Learn limits Business Critical in Azure SQL Database to 4 TB. So 18 TB was never stored there. Read the question like this:

- the database reached that limit, with old history moved out;
- then it grew to 18 TB after Hyperscale removed the limit.

The cause of the slowness is the same in both cases.

**Where pages were kept before.** A page is a small fixed block of data. On Business Critical, every page is on very fast local SSD next to the database engine. A full scan reads from the local disk.

**Where pages are kept now.** Hyperscale compute keeps only the busy ("hot") part of the data:

- the buffer pool (pages held in memory);
- the RBPEX cache (a page cache on local SSD).

Learn says the cache size grows with the compute size. The full data lives on **page servers** (separate servers that hold the pages). Each one holds up to 128 GB and has its own SSD cache for all of it. So 18 TB ÷ 128 GB ≈ 144 page servers.

If a page is not in memory or in RBPEX, compute fetches it over the network. It asks for the right LSN (log position, so the page is up to date). The `PAGEIOLATCH` wait then includes any time the page server needs to catch up, plus the network transfer.

Single-row look-ups touch the same hot pages every day, so they find them in RBPEX. The nightly scan mostly reads old, "cold" pages. So almost every page is read over the network.

A dashboard trap: in Hyperscale, `avg_data_io_percent` covers only local SSD and tempdb. It does not include page server IO.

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

- Query Store and the execution DMVs (live system views) record page server reads for each query.
- Actual plans show the `ActualPageServerReads` and `ActualPageServerReadAheads` values.
- `sys.dm_io_virtual_file_stats` shows local cache IO (`database_id` 0) apart from page server IO.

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

The `RBPEX cache hit ratio` counter shows the same thing as a ratio.

**2. Production architectural fix**

Redesign the job first. More compute alone cannot fix this. The cache grows with compute size, but it will never hold 18 TB.

1. **Reduce the harm tonight.** Move the job to a **named replica**. It is a read-only copy with its own compute and cache, and you set its size separately. It does not compete with the live transactions (OLTP). Old pages are still read over the network.
2. **Make the job read only what is new.** Recommendations rarely need six years of history every night.
   - Split the viewing history into partitions (parts) by date.
   - Keep running daily or weekly totals for each user and title.
   - Have the nightly job read only rows added since the last watermark (the saved "read up to here" point).

   Recent pages are hot, so most are already in RBPEX.
3. **Make a full scan read less.** Learn lists columnstore (data stored by column) as supported in Hyperscale. A clustered columnstore on the history table compresses a lot. It also skips row groups (blocks of rows) by date. So the rare full rebuild reads far fewer pages.
4. **Or move analytics off the transaction engine.** Mirror (keep a live copy of) the database into Microsoft Fabric. Learn lists this for Azure SQL Database. Build the model inputs in Spark or a warehouse over column-based copies. First check the current mirroring docs for Hyperscale support and table limits.
5. **Then size compute for what is left.** Now the hot data is only the last few days. Choose a named replica whose cache can hold it. Test it and read the hit ratio.
6. **Guardrails.** Alert on Query Store page server reads per run for the job's queries. Set an SLO (agreed target) for the finish time.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Named replica | Separate from live traffic, own size, no data copy | Extra compute bill. A scan of old data is still remote. |
| Running totals | Reads days, not years. Hot pages. | Redesign of schema and job. A way to refill history when the model changes. |
| Columnstore | Far fewer pages per scan | Single-row updates are slower. Needs a maintenance plan. |
| Fabric mirroring | An analytics engine built for scans | Another platform, a small delay, separate rules to manage |
| Only a bigger primary | One click | 18 TB still does not fit in cache. You pay for idle cores in the daytime. |

#### Follow-up question and quick answer

> **Follow-up:** Why not go back to Business Critical to get the speed?
>
> **Quick answer:** At 18 TB you cannot. Business Critical stops at 4 TB. Learn allows going back only to General Purpose, within 45 days. The real lesson: in Hyperscale, scanning old data is a network problem. Design jobs to use hot data. Send true full scans to an engine built for them.

> 🔗 **Go deeper:** [Azure SQL deployment models: where the pages and the log actually live](#db-storage-internals/h-azure-sql-deployment-models-where-the-pages-and-the-log-actually-live) · [The buffer pool: the picking desk](#db-storage-internals/h-the-buffer-pool-the-picking-desk) · [Choosing the target: Hyperscale or Managed Instance?](#db-cloud-migrations/h-choosing-the-target-hyperscale-or-managed-instance)

### Q561. Log rate ceiling throttles a call-record loader

> **Scenario.** A telecom loads 3 billion call records a day into Hyperscale. Since volume doubled, the loader speed stays flat, log speed limit waits grow, and a named replica for fraud analysis falls 25 minutes behind. Which part of the Hyperscale design is the slow point, and how do you change the loading?

> **The idea:** Hyperscale can add storage and read copies, but all writes still go through one primary. Its log rate has a limit.

#### Architectural answer

**1. Root cause / core challenge**

Hyperscale can grow storage and reads, but not writes. Every change becomes log records on the one primary compute replica (the only copy that writes). Azure limits the log rate to **100 MiB/s per database on standard-series hardware, and 150 MiB/s on premium-series**.

The log service (the part that passes the log on) then sends it to page servers, HA replicas (standby copies), named replicas and long-term storage. If any of them falls behind, the log service **asks the primary to slow down**. A slow HA or named replica shows on the primary as `RBIO_RG_REPLICA` waits.

So there are two limits here, one on top of the other:

- **The hard limit.** Take 3 billion rows a day:
  - 3,000,000,000 ÷ 86,400 = about 34,700 rows a second.
  - Say each row makes about 1 KB of log, with three nonclustered indexes and one commit per row (illustrative).
  - That is about 35 MB/s on average, and about 100 MB/s at a 3× peak.
  - Before the volume doubled, the peak was at half the limit.
- **The loop that feeds itself.** The fraud replica caches exactly the new records being written. So it must replay their log, while analytics uses its CPU. Its redo (replaying the log) falls behind. Then the replica slows the primary.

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

- `LOG_RATE_GOVERNOR` waits mean you are at the limit. `RBIO_RG_*` waits mean another part is slowing you.
- `sys.dm_user_db_resource_governance` gives `primary_max_log_rate`. `avg_log_write_percent` in `sys.dm_db_resource_stats` stays near 100.
- `sys.dm_hs_database_log_rate(DB_ID())` names the part that is slowing you. A role of Replica with growing catch-up bytes points to the fraud replica.

**2. Production architectural fix**

1. **Reduce the harm now.** Make the fraud named replica at least as big as the primary. Learn recommends this for primaries that write heavily. Users of the primary stay connected. On standard-series, think about premium-series for the 150 MiB/s limit (limited regions, no serverless).
2. **Make less log for each row.** This is the lasting fix, because the limit will not move again.
   - **Load into a clustered columnstore in batches of at least 102,400 rows, ideally near 1,048,576.** The rows go straight into compressed rowgroups. Learn says the log then shrinks by roughly the same amount as the data compresses, without `TABLOCK`.
   - **You cannot use minimal logging.** Hyperscale requires the full recovery model (every change fully logged). Columnstore's lower logging still works with it.
   - **On the landing table, remove one commit per row and extra B-tree (ordinary) indexes.** Nonclustered B-trees get no logging saving.
   - **Change the data's shape in `tempdb`, which logs very little.** Only the final rows that must be kept reach the user database.
   - **Partition by day and switch old partitions out.** Do not run DELETEs, because they make log.
3. **Separate fraud detection from fraud analysis.** Score each record in the stream before it reaches the database, for example on Event Hubs. Keep the named replica for investigation queries. Give it its own HA replica.
4. **Guardrails.**
   - Write a heartbeat row (a time stamp) every second on the primary and read it on the replica. This gives the true delay to alert on, along with `RBIO_RG_REPLICA` wait time.
   - Test with 2× today's volume before the next growth step.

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
| Columnstore landing table | Several times less log, fast scans | Single-row look-ups and updates are slower. Compression uses CPU. |
| Premium-series | 50% more room for log | Limited regions, no serverless |
| Named replica as big as the primary | No more slowing, fresh fraud data | You pay compute again for every replica |

If volume doubles again, one primary's log is a hard wall. Then shard (split the data) by region or day into separate databases.

#### Follow-up question and quick answer

> **Follow-up:** Why not put six loader shards into one Hyperscale elastic pool, to get six times the log rate?
>
> **Quick answer:** The pool has its own log limit: 150 MiB/s per pool on premium-series, 125 MiB/s on other hardware. Six databases in one pool share it, so the limit hardly moves. Separate single databases each get their own limit. The price is queries across shards. See [Q15](#sa-m01/h-q15-capping-service-bus-fan-out-into-sql) for keeping writers below the limit.

> 🔗 **Go deeper:** [The transaction log: the ledger](#db-storage-internals/h-the-transaction-log-the-ledger) · [Azure SQL deployment models: where the pages and the log actually live](#db-storage-internals/h-azure-sql-deployment-models-where-the-pages-and-the-log-actually-live)

### Q562. Finance report blocks redo on the readable replica

> **Scenario.** A travel booking platform sends dashboards to a Business Critical read-only replica with ApplicationIntent=ReadOnly. Every Sunday, its data falls up to three hours behind. This starts when an online index rebuild runs on the main copy while a long finance report runs on the replica. What is blocking what, and how do you fix it?

> **The idea:** A read-only copy replays the primary's changes while it runs your reports. Locks on both sides can make the replay stop and wait.

#### Architectural answer

**1. Root cause / core challenge**

In Business Critical, only one secondary (standby copy) serves `ApplicationIntent=ReadOnly` traffic at a time. So the dashboards and the finance report share one replica and one redo stream (the replay of the log).

- **The rebuild is not fully online.** In its last step it takes a schema modification (`Sch-M`) lock. It does this to put the new index in place and drop the old one.
- **The report holds a lock too.** Every query on the replica takes a schema stability (`Sch-S`) lock on each object it reads. This stops the object's structure changing. The query keeps it for as long as it runs.
- **Redo needs `Sch-M` on the replica**, the same lock the rebuild took on the primary. The report's `Sch-S` blocks it. Redo applies the log in order. So the stuck record holds back everything after it, for every table.

So every dashboard freezes at the moment of the index swap, until the report ends. That can be up to three hours.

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

The blocked replica is also a failover target (the copy that takes over). So a failover would take longer. The report's snapshot reads can also delay the clean-up of old row versions on the primary.

Learn says the platform may end such a query (error 1219 or 3947). So expect the report to fail sometimes too.

How to prove it:

- On the replica, from the rebuild's last step onwards, `redo_queue_size` grows and `redo_rate` falls to zero in `sys.dm_database_replica_states`.
- In `sys.dm_exec_requests`, the report's session blocks the redo request. SQL Server shows it as command `DB STARTUP`. Check how your tier names it.
- Query Store on the replica shows that the report ran through the whole time the data was old.

**2. Production architectural fix**

1. **Reduce the harm.** Do not run the two together. Move the rebuild away from the report time, or start the report only after maintenance ends.
2. **Ask whether you need the rebuild.** Learn advises maintaining indexes in Azure SQL only when you can show a need. When "a rebuild helped", the real help is usually the fresh statistics (data summaries the planner uses).
   - Prefer `REORGANIZE` (tidies the index in place). It holds no long locks on the object.
   - Or think about automatic index compaction. It packs pages in the background with short page locks. Learn's "What's new" lists it as generally available in Azure SQL Database since September 2026. It works only on pages changed after you turn it on.
   - Statistics updates and schema changes also change metadata (data about the tables). So keep them away from long replica queries too.
3. **If you must rebuild, keep control of it.** Run it with `RESUMABLE = ON` (you can pause it) and `MAX_DURATION`. Pause it before the last step while a long query runs on the replica. `WAIT_AT_LOW_PRIORITY` does not help here. It manages lock waits on the primary and cannot see readers on the replica.
4. **Give finance its own compute.** A geo-replica (copy that can be in another region), even in the same region, has its own readable replica. If its redo blocks, only finance is affected. Even better, make the report work in small steps: one day's partition per short query.
5. **Guardrails.**
   - Dashboards show "data as of" from a heartbeat row. Alert when the delay is over 5 minutes (illustrative).
   - The maintenance job checks the replica for long sessions before any rebuild reaches its last step.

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
| Stop routine rebuilds | Removes the trigger | You need proof that how full the pages are does no harm |
| Pausable rebuild with a check before the last step | You can still rebuild | Extra control logic. Data changes are slower while the rebuild is paused. |
| Geo-replica for finance | Limits the damage to finance | A second database to pay for, with its own delay |
| Report in small pieces | Short `Sch-S` locks, so redo gets in between | Work to rewrite and check the report |

#### Follow-up question and quick answer

> **Follow-up:** Why not set the finance session to READ UNCOMMITTED, so that it takes no locks?
>
> **Quick answer:** Reads on a readable replica always use snapshot isolation, whatever the session asks for. Every query still takes `Sch-S` on the objects it reads. Isolation hints change row locks, not schema stability locks. Only shorter queries, or a different replica, will fix it.

> 🔗 **Go deeper:** [Concurrency, locking and deadlocks](#db-concurrency) · [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) · [Q241. Bulkheads between PDF exports and dashboards](#sa-m05/h-q241-bulkheads-between-pdf-exports-and-dashboards)

### Q563. Zero high-availability replicas on a Hyperscale leaderboard

> **Scenario.** To cut cost, a game company runs its Hyperscale leaderboard database with zero high availability replicas. It reasons that compute holds no state and page servers hold the data. After a host failure, the database is down for several minutes, then slow for an hour. Where was the reasoning wrong, and how do you choose the replica count?

> **The idea:** Keeping data safe and staying available are different goals. Without a standby replica, nothing is lost, but recovery takes much longer.

#### Architectural answer

**1. Root cause / core challenge**

The team was right about **durability** (data is not lost). It was wrong about **availability and speed**.

- **What they got right.** Saved (committed) data lives in the log service, page servers and Azure Storage. So losing the server lost nothing.
- **The outage.** With no HA (high availability) replica, Azure must build a new primary from spare capacity. Learn says this takes "a minute or two". With an HA replica it takes seconds. Reconnects and retries made it longer.
- **The slow hour.** Compute does hold state. It holds the buffer pool (pages in memory) and the RBPEX cache, a local SSD cache of busy pages. RBPEX helps when the process restarts on the same machine. But a new machine starts with both caches empty. Until the busy data is cached again, every miss is a slow read from a page server over the network. Each one shows as `PAGEIOLATCH` waits. Leaderboards use busy index pages on every request, so they feel it at once.
- **No zone redundancy either.** Zone redundancy means copies in separate data centre zones. In Hyperscale it needs at least one HA replica and zone or geo-zone redundant storage. You can only set it when the database is created.

How to prove it:

- Resource Health and the activity log show the server event and when the new replica started.
- The `RBPEX cache hit ratio` counter in `sys.dm_os_performance_counters` drops sharply, then climbs over the hour.
- Query Store's page server read columns jump for the leaderboard queries, and `PAGEIOLATCH` is the main wait.

**2. Production architectural fix**

1. **Reduce the risk now.** Add one HA replica. Adding replicas does not drop connections on the primary. Each HA replica costs the same compute rate as the primary, with no extra storage cost. So going from 0 to 1 replica doubles the compute cost, and only that.
2. **Choose how many from three questions:**
   - **How fast must you recover from an unplanned compute loss?** This is the RTO (recovery time objective). If several minutes is fine, 0 might do. If you need seconds, use at least 1.
   - **Must it be fast straight after failover (switch to a standby)?** On provisioned premium-series hardware, continuous priming fills the HA replicas' caches with the primary's busiest pages. Serverless does not have it, and named replicas do not get it.
   - **Do the HA replicas also serve reads?** `ApplicationIntent=ReadOnly` spreads reads across them. So plan N+1 (one more than you need). If two replicas carry the peak reads, losing one must not overload the other.

   | Count | Fits |
   |---|---|
   | 0 | Development, test, or batch jobs you can run again |
   | 1 | Production that must recover in seconds, and zone redundancy is possible |
   | 2 | Zone-redundant production where HA replicas also serve reads |
   | 3–4 | Heavy reads spread over HA replicas |

3. **Make it zone-redundant.** You cannot turn this on for the existing database.
   - Create a zone-redundant copy (database copy, point-in-time restore or geo-replica).
   - Give it at least one HA replica and ZRS (zone-redundant) backup storage.
   - Then switch over to it.
4. **Make cold starts gentler.** Serve the top boards from sorted sets (ranked lists) in Azure Managed Redis (see [Q521](#sa-m11/h-q521-cold-cache-after-a-zonal-loss-floods-azure-sql)). Run a warm-up job after any failover. Use SqlClient's configurable retry with jitter (random delay).
5. **Guardrails.**
   - Use Azure Policy or a deployment check to reject production Hyperscale databases with zero HA replicas.
   - Practise a failover each quarter (the API allows one every 15 minutes). Time both the outage and the warm-up.

```bash
# Shape only — check the current docs for parameter names.
az sql db update -g rg-games -s sql-games -n leaderboard --ha-replicas 1

# Zone redundancy needs a new database: copy, then cut over.
az sql db copy -g rg-games -s sql-games -n leaderboard \
  --dest-name leaderboard-zr --zone-redundant true \
  --ha-replicas 1 --backup-storage-redundancy Zone
```

**3. Key trade-offs**

- **One HA replica** doubles compute cost. It gives failover in seconds and makes zone redundancy possible.
- **Continuous priming** needs provisioned premium-series compute. Serverless loses the warm standby.
- **Redis in front of reads** adds a cache that you must keep in step. But then a cold database causes only a slower back end, not an outage users see.
- **Zero replicas** can still be right. This is true where minutes of outage and an hour of slowness cost less than a second compute bill. It must be a clear decision about recovery time, not "compute is stateless".

#### Follow-up question and quick answer

> **Follow-up:** Could a cheaper, smaller named replica be the standby instead?
>
> **Quick answer:** No. Learn says named replicas cannot be failover targets for the primary. Only HA replicas can, and they are always the same size as the primary. A named replica can still be read while the primary is down. Writes still wait for a new primary.

> 🔗 **Go deeper:** [Azure SQL deployment models: where the pages and the log actually live](#db-storage-internals/h-azure-sql-deployment-models-where-the-pages-and-the-log-actually-live) · [The buffer pool: the picking desk](#db-storage-internals/h-the-buffer-pool-the-picking-desk) · [Q508. Reconnect storm after a maintenance failover](#sa-m11/h-q508-reconnect-storm-after-a-maintenance-failover)

### Q564. Named replicas or Fabric mirroring per team

> **Scenario.** A new digital bank wants six analytics teams off its 9 TB core ledger database. One proposal gives each team its own Hyperscale named replica, sized and secured separately. Another copies the database into Microsoft Fabric. Which do you choose, team by team, and how do freshness, separation and cost compare?

> **The idea:** A **named replica** adds compute over the same storage. Mirroring makes a separate copy, so the two differ in delay, isolation and cost.

#### Architectural answer

**1. Root cause / core challenge**

The two options move different things.

**A named replica adds compute, not a copy of the data.** It reads the same page servers as the primary.

- **Freshness.** It replays the log. For small transactions the delay is usually tens of milliseconds. There is no upper limit.
- **Size.** Each replica has its own service level (size). You can have up to 30, in the primary's region.
- **Separation.** Put it on its own logical server. Logins created only there keep access separate.

Two limits matter for a bank:

- **The database is the same everywhere.** Every team gets the same schema, indexes, users, row-level security and permissions. You can add indexes only on the primary.
- **A replica that is too small slows the primary.** If it cannot keep up with applying the log, it asks the primary to lower its log rate. So one small analytics replica could slow ledger writes.

**Fabric mirroring copies the data.** It copies into OneLake as Delta tables. It can publish changes as often as every 15 seconds ("near real time").

- **Cost.** The copying compute is free. Mirror storage is free up to 1 TB per capacity unit. Queries use your Fabric capacity.
- **Load on the ledger.** It can only mirror from the writable primary. That primary's CPU and IOPS carry the first 9 TB copy.
- **Security does not go with the data.** Three things are not copied to OneLake: row-level security, permissions on objects, and dynamic data masking (hiding parts of values).
- **Table limits.** It mirrors at most 1,000 tables. It cannot mirror tables with clustered columnstore, Always Encrypted, temporal or ledger history. It cannot mirror a database with CDC (change data capture) turned on.

**2. Production architectural fix**

1. **Sort each team by what it needs, not by the company chart.** The teams below are examples.

   | Team | Need | Choice |
   |---|---|---|
   | Fraud operations | Look-ups that are seconds fresh, same schema | Named replica, as big as the primary, one HA replica |
   | Customer operations API | Single-row reads, steady load | Named replica, smaller size |
   | Finance reconciliation | Exact ledger meaning, row-level security (RLS), month-end peaks | Named replica, made bigger at month-end |
   | Regulatory and risk | History joined with market data | Fabric mirror |
   | Executive reporting (BI) | Dashboards over chosen views | Fabric mirror with Direct Lake |
   | Data science | Spark, wide scans, model inputs | Fabric mirror |

2. **Secure the named replicas for each team.**
   - Use one logical server per team, in the primary's region. Create the database user and grants on the primary. Create the Entra login only on that team's server, and disable it on the primary's server.
3. **Rebuild security in Fabric before any data arrives.**
   - Use workspace roles, plus RLS and object-level security on the SQL analytics endpoint (the query address). Mirror only the tables you need. Show personal data through masked views. The security team must approve the gap.
4. **Protect the primary.**
   - Run the 9 TB first copy outside busy hours. Alert on `RBIO_RG_REPLICA` waits, and at 70% CPU on any named replica (illustrative).
5. **Cost model (illustrative).** The primary has 32 vCores:
   - Six named replicas at 32 vCores = 192 extra vCores. That is six times the primary's compute.
   - The mix above: 32 + 16 + 16 (raised to 32 at month-end). That is about 64–80 extra vCores, plus one Fabric capacity sized for its queries.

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
| Freshness | Usually tens of milliseconds, no upper limit | Near real time, published as often as every 15 seconds |
| Separation | Own compute and logins. Can slow primary writes. | Fully separate compute. Copying adds read load on the primary. |
| Security | The source's RLS and permissions apply | RLS, object permissions and DDM are not copied |
| Freedom to change the schema | None: only the primary's indexes | Views, joins with other data, Spark |
| Cost | Full vCore rate for each replica | Capacity for queries. Copying is free. |

If the ledger uses features that mirroring cannot carry, you have two options only. Use named replicas, or an ETL (copy and reshape) job into a controlled reporting store.

#### Follow-up question and quick answer

> **Follow-up:** The risk team wants extra indexes for its analysis queries. Does that change your choice?
>
> **Quick answer:** Yes. Indexes for a named replica must be created on the primary. That adds write and log cost to the ledger, only for reports. Learn says you can create only temporary tables on a replica. So the risk team clearly belongs on the Fabric mirror. There it can model the data freely without touching the ledger.

> 🔗 **Go deeper:** [Fabric mirroring: zero-ETL replication](#de-oltp-ingestion/h-fabric-mirroring-zero-etl-replication) · [Q226. Monotonic reads across two lagging replicas](#sa-m05/h-q226-monotonic-reads-across-two-lagging-replicas) · [Reporting and analytics without hurting checkout](#services-data/h-reporting-and-analytics-without-hurting-checkout)

### Q565. Converting 40 DTU databases to Hyperscale

> **Scenario.** A publisher's finance team runs 40 databases on DTU tiers. It wants to move all to Hyperscale so nobody worries about size, using serverless compute to keep the bill flat. What must you know about going back before moving, and how do you run the trial?

> **The idea:** Before a change that's hard to undo, learn the exact way back and its time limit. Then trial on a copy.

#### Architectural answer

**1. Root cause / core challenge**

The way back is narrow and has a time limit. Going back is called reverse migration. Learn's conditions are:

- **Only converted databases.** It works only for databases converted from another tier. Databases created in Hyperscale can never go back.
- **Only within 45 days** of the first conversion.
- **Only to General Purpose**, serverless or provisioned, with at least 2 vCores. Going back to DTU is a second change after that.
- **Only from a single database**, not from inside a Hyperscale elastic pool.
- **No geo-replication and no named replicas** may exist. The space used must fit the target.
- **The time depends on the data size.** The source's log rate may be slowed while it runs. The final switch takes a few minutes.

**Backups are part of the way back.**

- **Old backups still work.** Backups from before the move are kept for the source's retention period. You can restore them to tiers other than Hyperscale.
- **Repeated moves lose history.** After several moves, only the backups of the current tier and the one just before remain.
- **After day 45, only copying the data is left.** That means BACPAC (SSMS or SqlPackage only, up to 150 GB), or bulk copy and Azure Data Factory.

**"Serverless keeps the bill flat" is a guess, not a fact.**

- **Auto-pause is not generally available (GA).** Hyperscale serverless charges per second for vCores and memory, never below the minimum you set. Auto-pause on Hyperscale is only a preview. It runs only on standard-series hardware, for single databases.
- **The bill looks different.** A DTU price includes compute and some storage. Hyperscale charges separately for:
  - compute, for each replica;
  - storage given to you (starts at 10 GB and grows in 10 GB steps);
  - backup storage.

  Azure Hybrid Benefit is not available for new Hyperscale databases.

**What stops a conversion.** Basic tier databases cannot convert directly. Premium databases must first remove In-Memory OLTP objects (tables held in memory). `DBCC CHECKDB` is not supported (use `DBCC CHECKTABLE`).

**2. Production architectural fix**

1. **List all 40.** Record tier, size and growth, DTU use (average, peak, idle hours), blockers, geo-replication and backup retention. If size was never the real problem, something else may beat Hyperscale: General Purpose serverless (auto-pause is GA) or a vCore pool.
2. **Pick 4–5 typical databases:** the largest, the busiest, the one with the sharpest peaks, the most idle and one with unusual features. Learn recommends a trial on a copy. So copy each one and convert the copy with manual cutover (you choose when to switch).
3. **Replay real work for 2–4 weeks.**
   - Run month-end jobs, reports and the ETL. Compare Query Store run times and waits with DTU.
   - Record billed vCore-seconds, memory, allocated storage and backup storage. Make this a cost model in capacity units, and price it with the official calculator.
4. **Practise the way back on a copy.** Reverse-migrate it, time it, and confirm which backups you can still restore.
5. **Decide for each database.** Each goes to one of four places:
   - Hyperscale serverless, for databases with sharp peaks and growth.
   - A Hyperscale elastic pool, for many steady ones. Note that it blocks direct reverse migration.
   - General Purpose.
   - Stay as it is.
6. **Convert in groups (waves), with a checkpoint.**
   - Use manual cutover. When it is ready, you have 24 hours to switch. Until then, synchronous copying can make writes slower.
   - Put a review on the calendar at day 35 for each database.
   - Add named replicas, geo-replication or pool moves only after the review passes. They close the way back.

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
| All 40 to Hyperscale serverless | No size limit below 128 TB, a simple story | The bill looks different, auto-pause is still a preview, 45 days to get out |
| Hyperscale elastic pool | Shared compute for steady databases | No serverless, no direct reverse migration |
| General Purpose serverless | Auto-pause is GA, easy way back to DTU | 4 TB at most, slower remote storage |
| Stay on DTU | A known bill | Size limits stay, and DTU is still hard to understand |

#### Follow-up question and quick answer

> **Follow-up:** On day 50, one moved database is slower and costs more than it did on DTU. What do you do now?
>
> **Quick answer:** It is too late for reverse migration. So first fix it where it is: set the right compute size, switch between serverless and provisioned, or improve the queries Query Store points out. If it really must leave, plan a move that copies the data, with downtime. That is why the day-35 checkpoint exists.

> 🔗 **Go deeper:** [Choosing the target: Hyperscale or Managed Instance?](#db-cloud-migrations/h-choosing-the-target-hyperscale-or-managed-instance) · [Go/no-go criteria](#db-cloud-migrations/h-go-no-go-criteria) · [Azure SQL Database](#azs-databases/h-azure-sql-database)

### Q566. Masked salaries inferred from a named replica

> **Scenario.** A payroll company gives a data science contractor access to a Hyperscale named replica. Salary and bank account columns are protected by Dynamic Data Masking (hides values). Within a week, the contractor has worked out exact salaries using range filters. Why was masking never a security border here, and what do you use instead?

> **The idea:** **Dynamic Data Masking** hides values in results, but filters still test the real values. It isn't a security boundary.

#### Architectural answer

**1. Root cause / core challenge**

Dynamic Data Masking (DDM: hiding values in results) changes what a query *returns*. It does not change what a query can *test*. The mask is added to the result.

WHERE, JOIN, GROUP BY and ORDER BY still use the real values. So a salary range filter tests the true salary, and returns rows that show 0.

Each query answer gives away one yes or no. So by halving the range each time (binary search) over 0–200,000, you find a salary in about 18 queries (2^18 ≈ 262,000). Learn says this plainly: DDM "doesn't protect against malicious intent to infer the underlying data".

It is fine for an app's fixed queries. It is not fine for people who can write their own queries.

The named replica gave a second false sense of safety. It separates compute and logins: the contractor's login exists only on the replica's server. But users, GRANTs, DENYs and masks live inside the database.

They are created on the primary and copied to every replica. With SELECT on the payroll tables, the contractor could do everything SELECT allows, only on separate CPU.

How to prove it:

- **Audit.** Learn says auditing on read-only replicas is turned on automatically. Check that your named replica's server-level audit policy covers it. Server audit records are now in the `master` folder. Filter on `is_secondary_replica_true`. Look for many short SELECTs from the contractor with range filters on masked columns.
- **Permissions.** `sys.database_permissions` shows SELECT on the base tables (the real tables).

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

1. **Contain the problem.** Disable the contractor's login on the replica's server. Keep the audit logs in immutable storage (nobody can change them). Bring in the DPO (data protection officer). This may be a personal data breach that you must report.
2. **Ask what the model needs.** It needs value patterns and model inputs, rarely names, and never bank details. By default, give a copy of the data with identities removed, outside production:
   - replace the employee key with a keyed hash (a scrambled code);
   - group salaries into bands;
   - remove bank columns;
   - hide groups with very few people.

   A pipeline refreshes this copy. The contractor then has no user in the payroll database at all.
3. **If live access cannot be avoided, use an allow-list (only listed items), not a mask.**
   - Create a `ds` schema of views that show only the needed columns, with salary as a band.
   - Grant SELECT on that schema only. Ownership chaining (same owner, so no second permission check) lets the views read the base tables.
   - Also add a DENY on the sensitive columns, as a second safety.
   - Add row-level security if they should see only some clients' payrolls. ([Q476](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers) shows a filter that leaked.)
4. **Encrypt what the database should never read.** Put bank account numbers in Always Encrypted columns. The engine then holds only the encrypted text, and the keys stay with the payroll app. You cannot define a mask on these columns, and you do not need one. Before you promise richer queries, check that your tier supports enclaves (protected memory for working on encrypted data).
5. **Guardrails.**
   - Label sensitive columns, so audit records carry `data_sensitivity_information`.
   - Alert on how many queries each login runs against those columns.
   - Give access through Entra groups for a limited time.
   - Policy: DDM is for app screens, never for people writing their own queries.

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

| Control | Stops working out values? | Cost |
|---|---|---|
| DDM alone | No | Cheap. Only right for reads that go through the app. |
| Views plus column DENY | Down to the band you show | You must maintain the views. Every grant is made on the primary. |
| Copy with identities removed | Yes, and keeps the contractor out of production | A pipeline, older data, and a review of whether people can be identified again |
| Always Encrypted | Yes for that column, even against DBAs | App changes, limited queries, key management |
| Row-level security | Limits rows, not columns | Learn describes divide-by-zero side channels (errors that leak hidden values) |

#### Follow-up question and quick answer

> **Follow-up:** Why not change the salary mask to the random() function, so that every answer is noise?
>
> **Quick answer:** The random mask also changes only the value shown. The filters still see the real salary, so the range trick works as before. You must add noise to the data the contractor can query, which is the copied extract.

> 🔗 **Go deeper:** [Least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius) · [Azure SQL: replicas for reads, failover for safety](#sd-replication-sharding/h-azure-sql-replicas-for-reads-failover-for-safety)

## Query Store, parameter sniffing and plan stability (Q567–Q575)

A **query plan** is the set of steps the engine chooses to run a query. These cases show why a good plan can turn bad, and how to hold on to one.

### Q567. PSP optimization that never engaged

> **Scenario.** A parcel company's shipment search procedure takes 40 ms for small senders and 45 s for its three largest. It depends on whose call built the plan first. After moving to Azure SQL, the team expected PSP optimization to fix this, but nothing changed. Why not? What do you fix first, from database settings to code?

> **The idea:** **Parameter sniffing** means a plan built for the first values is reused for very different ones. Automatic fixes only work when the query qualifies.

#### Architectural answer

**1. Root cause / core challenge**

This is classic parameter sniffing. SQL builds a query plan (the steps to run a query) using the first values it receives. It then reuses that plan.

The plan built for a small shipper does seeks and lookups (finding rows one by one). That is fine for 200 rows and very bad for millions. PSP optimization (parameter sensitive plan) can fix this.

It keeps several plans for one statement, one for each size range of an uneven (skewed) filter.

Three things usually stop it from working.

1. **Compatibility level** (which version of engine behaviour the database uses). PSP needs level 160 or higher. New Azure SQL databases default to 170. But Learn says a migrated or restored database keeps its old level. A database moved from SQL Server 2016 still runs at 130. So the move changed the server, not the optimiser (the part that builds plans).
2. **The shape of the filter.** PSP works only with "equals" filters. It looks at three of them at most. At level 160 it picks only the most uneven filter for each table. A filter written as `(@ShipperId IS NULL OR ShipperId = @ShipperId)`, or wrapped in `ISNULL`, is not a plain "equals".
3. **Unevenness it can see.** It must show in the statistics histogram (a chart of how values are spread). The cut-off is internal and not documented. PSP is also off whenever parameter sniffing is off. That happens with the `PARAMETER_SNIFFING` setting, trace flag 4136 or a `RECOMPILE` hint. Teams often bring exactly these workarounds from their old servers.

How to prove it:

- Check `compatibility_level` and the database scoped configurations.
- In Query Store, if `plan_type_desc` shows only "Compiled Plan" and never "Dispatcher Plan", PSP never ran.
- The extended event `parameter_sensitive_plan_optimization_skipped_reason` gives the reason. `query_with_parameter_sensitivity` shows which filters looked worth checking.

**2. Production architectural fix**

1. **Stop the 45-second calls today.** Add a Query Store hint (an instruction attached to a query without changing code) to the statement's `query_id`. You do not need a deployment.
   - `RECOMPILE` works as a Query Store hint.
   - `OPTIMIZE FOR (@var = value)` does not work as a Query Store hint (Learn).
   - `OPTIMIZE FOR UNKNOWN` works, but it builds a plan for the average value. That usually fails for both small and large.

2. **Raise the compatibility level the safe way.**
   - Record a Query Store baseline at the current level.
   - Switch to 160 or 170.
   - Keep automatic plan correction (on by default in Azure) as a safety net.
   - Confirm that `PARAMETER_SENSITIVE_PLAN_OPTIMIZATION` and `PARAMETER_SNIFFING` are both ON.
   - Then **remove** the `RECOMPILE` hint. Learn says PSP does not work on queries with a `RECOMPILE` hint.
3. **Fix the statistics.** Update the shipper statistics with FULLSCAN (read every row) after big loads. Then the histogram shows the three giant shippers as their own steps.
4. **Check the result.** Look for a dispatcher plan (it picks among plans) and its variants. Watch Query Store's limit on plans per query.
5. **Change the code if PSP still skips the query, or groups sizes badly.**
   - Rewrite "catch-all" filters as plain "equals".
   - Add an index that makes one plan good everywhere: `(ShipperId, CreatedAt DESC)` with INCLUDE columns. Use keyset paging (the next page starts after the last key). Then a giant shipper reads one page, not its whole history.
   - Or send shippers to one of two statements by their size. Each then keeps its own plan.
6. **Guardrails.** A performance test in CI runs a small and a giant shipper, in both orders, with an empty cache. Alert on Query Store "high variation". Clearing the plan cache is not a fix.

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
| Query Store `RECOMPILE` hint | Right plan on every call, no deployment | CPU to build a plan on every call. Blocks PSP while it is there. |
| Raise the compatibility level | PSP plus other optimiser changes | Plans change everywhere, so you need the baseline and APC (automatic plan correction) |
| Covering index plus paging | One plan good for all shippers | Extra write cost and storage on a busy table |
| Split code paths | Plans you can predict for each size group | Two statements to maintain. The group of each shipper must stay correct. |

#### Follow-up question and quick answer

> **Follow-up:** PSP now works, but one of the three giant shippers is still slow. Why?
>
> **Quick answer:** PSP splits row counts into only three ranges. If mid-size shippers share the high range, that variant's plan was built from whoever ran it first. Check the range limits in the dispatcher plan XML. Then add a hint or force a plan on that one variant. Query Store treats each variant as its own query.

> 🔗 **Go deeper:** [Parameter sniffing fixes, ranked](#db-execution-plans/h-parameter-sniffing-fixes-ranked) · [Compatibility level, PSP and Query Store hints](#db-execution-plans/h-6-compatibility-level-psp-and-query-store-hints)

### Q568. Catch-all search with twelve optional filters

> **Scenario.** A marketplace's product search accepts 12 optional filters, written as `@p IS NULL OR column = @p`. One cached plan serves every mix badly. SQL Server 2025 has optional parameter plan optimization. Do you rely on it, rewrite as dynamic SQL or use OPTION (RECOMPILE), and why?

> **The idea:** One query that handles every optional filter needs one plan that's safe for all of them. That plan is rarely good for any.

#### Architectural answer

**1. Root cause / core challenge**

Twelve optional filters give 2^12 = 4,096 possible combinations. A cached plan must give correct results for all of them. When `@p` is NULL, the filter is always true.

So the optimiser cannot put an index seek (a direct jump to matching rows) on that column into a plan it will reuse. It falls back to a scan that reads and filters everything. Learn describes exactly this.

It says `OPTIMIZE FOR` cannot help, because the plan must work both with and without the value.

Optional parameter plan optimization (OPPO) is made for this pattern. It uses the same system as PSP (called Multiplan). There is a dispatcher plan, plus query variants for the NULL and non-NULL cases. Inside each variant, `@p IS NULL` is treated as a fixed value. Its limits matter here:

- It needs compatibility level 170 and the `OPTIONAL_PARAMETER_OPTIMIZATION` database setting, which is on by default.
- Learn lists SQL Server 2025, Azure SQL Database and SQL database in Fabric. Managed Instance is not on that list at the time of writing.
- It is skipped for local variables, `OPTION (RECOMPILE)`, `ANSI_NULLS OFF` and auto-parameterized statements.
- Learn's example makes special plans for three optional filters, and PSP picks at most three. The OPPO page gives no limit. So expect it to cover a few of the twelve, not all, and measure.

Prove it with `OptionalParameterPredicate` in the plan XML, `plan_type_desc` in Query Store, and the `optional_parameter_optimization_skipped_reason` event.

**2. Production architectural fix**

The choice depends on how often the search is called.

1. **`OPTION (RECOMPILE)`.**
   - Each call builds a plan for its real values, with the NULL checks removed. Every call gets the best plan.
   - Each call also pays to build the plan. Say building a 12-filter search plan costs 10 ms of CPU (illustrative). At 1,500 searches a second, that is 15 CPU-seconds every second. So about 15 cores are busy only building plans.
   - It is fine for a back office search called twice a second.
   - It turns off OPPO and PSP for that statement.
2. **Dynamic SQL (query text built at run time) through `sp_executesql`.**
   - Add only the filters the user gave, always as parameters, in a fixed order.
   - Real traffic uses a few dozen combinations, not 4,096. So each one gets a cached, reusable seek plan.
   - It stays safe from SQL injection if column names come from an allowed list in code and values are always parameters. [Q459](#sa-m10/h-q459-injected-order-by-in-a-grants-portal) shows what happens if not.
   - Inside a stored procedure, dynamic SQL breaks ownership chaining (the permission shortcut). Either grant SELECT, or sign the procedure with a certificate.
3. **OPPO.** It needs no code change. But it covers only part of the problem and needs level 170. Leave it on and enjoy the gains. Do not depend on it for a search called very often.

**Advice for a marketplace (called very often):**

- Today: a Query Store `RECOMPILE` hint to reduce the harm, if you have spare CPU.
- This sprint: dynamic SQL from the application, as the lasting fix.
- Also: indexes for the most common combinations. Send free-text filters to a search index.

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
| `OPTION (RECOMPILE)` | Best for each call | CPU to build a plan on every call. No OPPO or PSP. | Few calls, or long-running searches |
| Dynamic SQL | Good for each combination | One plan and one Query Store entry per combination. Parameter sniffing still happens in each one. Permissions work. | Many calls with a few dozen real combinations |
| OPPO | Better for the filters it picks | Level 170 only. Covers only some filters. Has cases it skips. | A free starting gain. Never your only plan. |

#### Follow-up question and quick answer

> **Follow-up:** After the rewrite, the "seller" search is fast for small sellers and slow for the biggest one. Can OPPO or PSP help now?
>
> **Quick answer:** Yes. That is uneven data inside one combination, which is PSP's job. Learn says one query can get both PSP and OPPO variants. So at 160 or 170, an "equals" filter on SellerId can get a dispatcher. If PSP skips it, add a Query Store hint to the `query_id` of that one combination.

> 🔗 **Go deeper:** [Parameter sniffing, step by step](#db-execution-plans/h-parameter-sniffing-step-by-step) · [Composite column order: what an index can seek on](#db-indexing/h-composite-column-order-what-an-index-can-seek-on)

### Q569. Forced plan that silently stopped forcing

> **Scenario.** After a compatibility level upgrade, a clothing website's price query got slower, and automatic plan correction forced the last good plan as expected. Two weeks later it is slow again. Query Store still shows the plan as forced, and nobody changed code. What silently broke the forcing, and how do you watch for it?

> **The idea:** A forced plan is a request, not a promise. If the engine can't rebuild that plan, it quietly uses another.

#### Architectural answer

**1. Root cause / core challenge**

A forced plan is a plan you tell SQL to use. `is_forced_plan = 1` records what you asked for. It does not prove the plan is in use.

Learn says forcing does not promise the exact same plan. Each time the query is compiled again (recompile), SQL tries to rebuild the forced plan. If that fails:

- the optimiser builds a plan normally, so the slow level-160 plan comes back;
- `force_failure_count` goes up, but only on recompiles;
- `last_force_failure_reason_desc` records why;
- the reports still show the plan as forced.

Learn says the usual cause is a schema (structure) change that alters or drops an object the plan uses. "Nobody changed the code" still leaves several suspects:

- **`NO_INDEX`.** An index in the plan was dropped, renamed or disabled. Common causes:
  - a script that merges similar indexes;
  - a DACPAC deployment that rebuilt the index with a new name;
  - automatic index management dropping a "duplicate". That option is off by default in Azure, so check that nobody turned it on.
- **Orphaned `query_id`** (the forced plan belongs to a query that no longer runs). A deployment that drops and re-creates the procedure, instead of altering it, gives the same text a new `query_id`. A new driver with different SET options does the same, through a new `context_settings_id`.
- **A renamed database.** Plans use three-part names, so forcing fails.

How to prove it:

- Run Learn's forced-plan query. It shows failure counts and reasons.
- Compare the `last_execution_time` of the forced query with any query that has the same `query_hash` (a code for the query text).
- Check `sys.dm_db_tuning_recommendations` for the state reason `ForcingFailed`. That view is cleared by restarts. In Azure SQL, send the AutomaticTuning diagnostic category to Log Analytics.
- Capture the `query_store_plan_forcing_failed` extended event.

**2. Production architectural fix**

1. **Bring back the speed.**
   - For `NO_INDEX`, create the index again with its old name and definition, online and resumable. Then check that `force_failure_count` stops going up.
   - For an orphaned `query_id`, force the good plan on the new `query_id` once that plan has been recorded. Until then, use a Query Store hint.
2. **Make the fix harder to break.** The slowness came from the level upgrade, not from the index. Learn's examples add the hint `USE HINT('QUERY_OPTIMIZER_COMPATIBILITY_LEVEL_<old>')` to one query through Query Store. `<old>` is the level you left. It keeps the old optimiser behaviour for this one statement and does not depend on index names. Even better, fix the real cause with the right index, a rewrite or updated statistics, and then unforce. Learn advises that forced plans should not stay forced for ever.
3. **Watch all the time.** Every 15 minutes, run the check below as an elastic job (or an Agent job on Managed Instance and SQL Server). Send the rows to Log Analytics and alert when:
   - `force_failure_count` goes up;
   - a forced query has stopped running while a twin with the same `query_hash` runs;
   - `query_hint_failure_count` is above 0 in `sys.query_store_query_hints`.

   Also alert on `ForcingFailed` in the AutomaticTuning logs.
4. **Protect deployments.** A step before deployment lists the index names used in the XML of every forced plan. It fails the pipeline if the change drops or renames one. Require ALTER instead of DROP and CREATE for procedures, as Learn recommends.
5. **Manage it.** Keep a list of forced plans, each with an owner and an end date. Review it every month.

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
| Create the index again | Forcing works again at once | The next rename can break it again |
| Compatibility level hint for one query | Survives index changes. No code change. | Keeps old optimiser behaviour for that statement. Easy to forget. |
| Fix the cause, then unforce | No old pinned plans left behind | Engineering time. Needs a test that covers the slowdown. |
| Monitoring and a deployment check | Catches every silent failure | A job, a custom table and pipeline work |

#### Follow-up question and quick answer

> **Follow-up:** Why not run a job every night that forces every plan on the list again?
>
> **Quick answer:** If the plan's index is gone, forcing it again fails in the same way, so the job proves nothing. Worse, forcing again without checking hides real changes to schema and data. Fix the missing object or switch to a hint, and alert on failure counts.

> 🔗 **Go deeper:** [Query Store: the flight recorder](#db-execution-plans/h-query-store-the-flight-recorder) · [Automatic plan correction](#db-execution-plans/h-automatic-plan-correction)

### Q570. Automatic plan correction flip-flops by time of day

> **Scenario.** A ticket site's seat map query switches between two plans every few hours. Automatic plan correction keeps going back to a "last good" plan that is only good in quiet hours. p95 swings from 80 ms to 2 s. Why does it keep switching? How do the newer extended regression check and a manual Query Store choice help?

> **The idea:** Automatic plan correction assumes one plan can be good. When different values need different plans, it keeps switching.

#### Architectural answer

**1. Root cause / core challenge**

Automatic plan correction (APC) finds queries that got slower. It does not solve parameter sensitivity (one plan cannot suit all values). Learn describes how it works:

- It forces the last known good plan when the expected CPU saving is more than 10 seconds, or the new plan has more errors.
- It then checks the forced plan. If that plan is not better, it is unforced and the engine builds a new one.
- Recommendations also expire when statistics change on a table the query uses. A busy seat table does this often.

Each step makes sense, but the comparison is not fair:

- **Plan A** was built in quiet hours: small venues and few users. Its history looks excellent.
- **Plan B** is built at peak, perhaps when tickets for a 60,000-seat event go on sale. Its runs are the heavy ones. So its averages look like a slowdown.

APC forces A. At peak, A was built to loop and look up rows one by one, and now it meets stadium-sized seat maps. The p95 time (95% of calls are faster) goes up to 2 s.

The check finds A is no better and undoes it. A statistics update causes a new plan build, APC detects a problem again, and the loop repeats every few hours.

How to prove it:

- The AutomaticTuning diagnostic logs show repeated actions on one `query_id`: Verifying, then Reverted with `VerificationForcedQueryRecompile`, then a new recommendation. (The system view is cleared by restarts.)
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
   - In Query Store, compare both plans on peak-hour p95 time (the service level that matters) and on total CPU.
   - Force the plan whose worst case you can accept. This is usually the peak plan, even if it is a little slower in quiet hours.
   - APC will not override a plan you forced (`PlanForcedByUser`, `UserForcedDifferentPlan`).
   - Record it with an owner and an end date.
2. **Use the extended regression check** (a stricter slowdown check).
   - `FORCE_LAST_GOOD_PLAN_EXTENDED_CHECK` adds a second check five minutes after a plan change is seen. Runs that take longer or time out are then counted. Quick runs no longer tilt the result.
   - On Azure SQL Database, set it for one `query_id` with `sp_configure_automatic_tuning`.
   - On SQL Server 2022 CU4 and later, trace flag 12656 turns it on for the whole server.
   - It judges queries with sharp peaks more fairly. But it cannot make one plan right for both kinds of load.
3. **Remove the sensitivity.**
   - The seat map filter is probably "equals" on EventId, with very uneven data. So PSP at level 160 or 170 can give small and large events separate plans.
   - Or send events to one of two statements by venue size.
   - Or add an index such as `(EventId, SectionId)` with INCLUDE columns, so one plan fits every event.
4. **Give control back carefully.** Unforce once the root fix is proven, and keep the extended check on. If APC still cannot judge the query, exclude only that `query_id`.
5. **Guardrails.** Alert when one `query_id` gets more than two APC actions in 24 hours. Chart p95 by plan and hour.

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
| Force a plan by hand | Stable p95 at peak, right now | A little slower in quiet hours. Can go out of date (see [Q569](#sa-m12/h-q569-forced-plan-that-silently-stopped-forcing)). |
| Extended check | Fewer wrong decisions across many queries | Slower to react. Does not fix true parameter sensitivity. |
| PSP or split code paths | The right plan for each event size | Compatibility level work or code changes |
| Exclude from APC | No more flipping | No safety net if that query gets slower later |

#### Follow-up question and quick answer

> **Follow-up:** Why not turn off automatic plan correction for the whole database?
>
> **Quick answer:** It still catches real slowdowns in hundreds of other queries. Learn presents it as the safety net for compatibility level upgrades. Exclude only this `query_id` and keep the net.

> 🔗 **Go deeper:** [Automatic plan correction](#db-execution-plans/h-automatic-plan-correction) · [Automatic tuning state and recommendations](#db-execution-plans/h-7-automatic-tuning-state-and-recommendations)

### Q571. Query Store silently went read-only

> **Scenario.** During a two-hour slowdown at an energy company, the database administrator opens Query Store and finds nothing newer than nine days. It had silently switched to read-only. Why did that happen, and what did it cost the investigation? How do you set capture and keeping time for a busy OLTP (transaction) database?

> **The idea:** **Query Store** keeps query history inside the database, with a size limit. When it's full it stops recording, and nobody is told.

#### Architectural answer

**1. Root cause / core challenge**

Query Store keeps its data inside your database, so it has a size limit: `MAX_STORAGE_SIZE_MB`. Learn says clearly what happens at the limit. Query Store switches to `READ_ONLY` and stops collecting new data. Nothing fails and nobody gets an alert.

This is the usual way it happens on a busy transaction (OLTP) database:

- **Capture mode ALL.** This was the default in SQL Server 2016 and 2017, and upgraded databases often keep it. Every one-off (ad hoc) statement becomes a new query text and plan.
- **Size-based clean-up is off, or cannot keep up.** With `SIZE_BASED_CLEANUP_MODE = AUTO`, clean-up starts at about 90% of the limit and stops near 80%. Learn warns that under heavy load it can fall behind.
- **Size is checked only when data is written to disk (flush).** The default `DATA_FLUSH_INTERVAL_SECONDS` is 900, so the store can pass the limit between checks.

What it cost: for nine days there were no run statistics, plans or wait statistics. You cannot see which plan changed, when, or what it replaced. To force a plan, you need both the good and the bad plan recorded.

Automatic plan correction and saved memory grant feedback both need Query Store to be writable. So those safety nets were also off, without any warning.

How to prove it:

- `sys.database_query_store_options`: `actual_state_desc = READ_ONLY` while `desired_state_desc = READ_WRITE`.
- `readonly_reason`: 65536 means the size limit was reached. Other values are 131072 (too many statements for the internal memory limit) and 524288 (the database itself has no space).
- Compare the number of different `query_hash` values with the rows in `sys.query_store_query`. A ratio near 1 means a flood of one-off queries.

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

1. **See what is happening now.** Use the plan cache views (`sys.dm_exec_query_stats`, `sys.dm_exec_requests`) and wait statistics. They only cover what is still cached, but that is enough for the current slowness.
2. **Start recording again without deleting history.** Do not run `SET QUERY_STORE CLEAR`. The data from nine days ago is your only "before" picture. Instead, remove old one-off queries with `sp_query_store_remove_query`, using the sample script on Learn. Then raise the size limit and set `OPERATION_MODE = READ_WRITE`.
3. **Set it up for a busy transaction database.** The numbers below are examples, so set yours from the growth you measure:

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

   The capture policy values shown are Learn's documented defaults. Start with `AUTO`. Move to `CUSTOM` only if AUTO still floods the store. Keep data long enough to cover your longest time to find and study a problem, not "for ever". In Azure SQL Database the limit cannot exceed 10,240 MB, and you cannot turn Query Store off.

4. **Fix the source of the flood.** Make the one-off callers use parameters. Where you cannot change them and there are few plans, use forced parameterisation (SQL adds the parameters itself).
5. **Guardrails.**
   - Run a job or an Azure Monitor alert every 15 minutes. It fires when `actual_state_desc <> desired_state_desc`, or when `current_storage_size_mb` is above 80% of the limit.
   - In Azure SQL, also send Query Store run statistics to Log Analytics. Then history survives outside the database.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Larger limit | Longer history | Space in the PRIMARY filegroup and bigger backups. It only delays the problem. |
| AUTO or CUSTOM capture | Stays under the limit | Rare queries, such as a monthly batch, may never be recorded |
| 15-minute intervals | You see more exactly when it got slower | About four times the run statistics rows of 60 minutes |
| Keep data for less time | Size you can predict | You cannot see slow, gradual problems older than that time |

#### Follow-up question and quick answer

> **Follow-up:** Can you rebuild the story of what happened in the nine days with no data?
>
> **Quick answer:** Only partly. The plan cache holds plans built since the last clear-out or restart. Application Insights call times show when calls became slow. You can no longer compare old and new plans. So say that openly, and fix the alerting.

> 🔗 **Go deeper:** [Query Store: the flight recorder](#db-execution-plans/h-query-store-the-flight-recorder) · [DMVs and Query Store](#db-cheatsheet/h-sql-server-and-azure-sql-dmvs-and-query-store) · [Query Store runtime statistics in Log Analytics](#db-execution-plans/h-9-azure-monitor-query-store-runtime-statistics-in-log-analytics)

### Q572. Query Store hints for a vendor MRP query

> **Scenario.** A food maker's supplier-built business system runs a planning (MRP) query. Its plan, built for the smallest factory, takes 40 minutes for the largest and starves the nightly batch. The supplier will not change code or allow plan guides. How do you fix it with Query Store hints, and keep the fix through upgrades?

> **The idea:** A **Query Store hint** changes how a query is optimised without touching the code. It's useful when you can't change the application.

#### Architectural answer

**1. Root cause / core challenge**

This is classic parameter sniffing on uneven (skewed) data. The first run after a recompile reads ("sniffs") `@PlantId` for the smallest plant. The optimiser then builds a plan for a few thousand rows: nested loops, key lookups and a small memory grant (memory set aside for the query).

SQL saves the plan and reuses it for the largest plant. That plant has many, many times more rows. The number of lookups explodes, and one run uses up 40 minutes of the batch window.

How to prove it:

- In Query Store, the MRP query's duration varies a lot between runs. It often has several plans with very different times.
- In the cached plan XML, `ParameterCompiledValue` shows the small plant's id.
- The statistics histogram (`sys.dm_db_stats_histogram`) on the plant column shows the unevenness.

The limit on your options matters. Query Store hints change no code. They are not plan guides. They attach an `OPTION` clause to a Query Store `query_id`. They work on SQL Server 2022 and later, Azure SQL Database and Managed Instance. Still, get the software vendor's support position in writing before you depend on them.

**Correct one assumption.** Learn lists `OPTIMIZE FOR (@var = value)` as *not supported* as a Query Store hint. Only `OPTIMIZE FOR UNKNOWN` is allowed. So you cannot "optimise for the big plant" this way.

**2. Production architectural fix**

1. **Pick the hint.**
   - `RECOMPILE` fits best. The MRP query runs once per plant per night. Building a plan costs milliseconds, against a risk of 40 minutes. Each plant gets a plan for its own size.
   - `OPTIMIZE FOR UNKNOWN` gives one plan for the average value. It may be only so-so for both small and large plants.
   - Forcing a "large plant" plan with `sp_query_store_force_plan` would make the small plants slow instead.
2. **Apply it and confirm it works.**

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

   Hints stay after restarts and failovers. They override hints written in the statement. One catch: if the database uses forced parameterisation, `RECOMPILE` is ignored, with warning 12461.

3. **Know what breaks it at upgrade time.** A `query_id` is tied to the query text, the context settings and the object that contains it. Learn says that dropping and creating a procedure again makes a new query entry. So an upgrade can leave your hint on an old `query_id` that no longer runs. This happens if it drops and re-creates the procedure, edits the text or changes SET options. Hints you add by hand are never cleaned up. So the orphan stays and looks healthy.
4. **Make it survive.**
   - Keep a list of hints in source control. For each one, record: `query_hash`, a text fingerprint, the hint text, the reason, the owner and a review date.
   - `query_hash` is built from the query's logic and ignores hints. It usually stays the same after small text edits and after the object is re-created.
   - Add a step to run after every upgrade. In a maintenance window, run the MRP query once for one small plant, so the new `query_id` exists. Then apply the hint again by hash with Microsoft's sample `dbo.sp_query_store_modify_hints_by_query_hash`.
5. **Guardrails.**
   - Alert when any hash on the list has an active `query_id` without its hint.
   - Alert when the MRP run takes longer than a limit, for example 10 minutes (illustrative).
6. **Longer term.** At compatibility level 160 and above, PSP optimization can keep up to three plans for one statement, grouped by how many rows the filter matches. But it works only for "equals" filters. Learn says PSP does not work on queries with a `RECOMPILE` hint. If the vendor approves level 160, test PSP without the hint first.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| `RECOMPILE` hint | Right plan for each plant | CPU to build a plan on each run. Turns off PSP and memory grant feedback for the statement. |
| `OPTIMIZE FOR UNKNOWN` | Stable, cached | One average plan that may suit neither small nor large |
| Force a large-plant plan | Predictable for the big site | Small plants get slower. Forcing can fail after schema changes. |
| PSP optimization | Automatic, no hint | Needs compatibility level 160 or higher and "equals" filters. May not split where you need it. |

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn on automatic plan correction?
>
> **Quick answer:** `FORCE_LAST_GOOD_PLAN` goes back to the last plan that ran better. Here no single plan suits every plant. So it could keep switching plans, or lock in the wrong one. Building a plan on each run, or PSP, fixes the real cause: uneven data.

> 🔗 **Go deeper:** [Parameter sniffing fixes, ranked](#db-execution-plans/h-parameter-sniffing-fixes-ranked) · [Compatibility level, PSP and Query Store hints](#db-execution-plans/h-6-compatibility-level-psp-and-query-store-hints) · [Plan forcing, hints and automatic plan correction](#db-interview-tier2/h-q18-how-do-query-store-plan-forcing-query-store-hints-and-automatic-plan-correction-differ)

### Q573. Abort-query hint for a runaway BI query

> **Scenario.** An insurance broker's self-service report tool runs an unlimited query on its SQL Server 2025 policy database every hour, holding CPU for 20 minutes. You cannot change the tool or block the analysts' logins. How would you use the ABORT_QUERY_EXECUTION hint, and what are the risks?

> **The idea:** A query hint can stop one bad query from running at all. The deeper fix is to keep reporting work away from transaction work.

#### Architectural answer

**1. Root cause / core challenge**

The BI (reporting) tool writes a query with no filter that narrows it down, often a wide join plus totals. It runs every hour on the primary transaction database. For 20 minutes in each hour it takes parallel threads and CPU away from policy transactions.

The real problem is that workloads are not separated. Reporting and transactions share one engine with no wall (bulkhead) between them.

How the hint works:

- `ABORT_QUERY_EXECUTION` is a `USE HINT` that you apply as a Query Store hint with `sys.sp_query_store_set_hints`. You need `ALTER` permission on the database.
- Later runs of that `query_id` fail at once with error 8778, severity 16. Runs already going continue, so you must use `KILL` for those.
- Learn lists it for Azure SQL Database, Managed Instance with the always-up-to-date update policy, and SQL Server 2025. The SQL Server 2025 "what's new" page lists it.
- One Learn example still calls it preview. But the Azure SQL blog announced it as generally available in October 2025. Check the status for your version before you treat it as supported.

The catch: you can only block a `query_id` that Query Store has recorded at least once. The run does not need to succeed, but killed runs are not recorded.

How to prove the case:

- Query Store's top CPU users by hour show one `query_hash` far ahead.
- `sys.dm_exec_sessions` shows the tool's `program_name` on those runs.
- CPU charts show a flat high block of 20 minutes every hour.

**2. Production architectural fix**

1. **Use the hint on purpose as a circuit breaker (an emergency off switch).** Find every `query_id` for the bad `query_hash` and block them. Then `KILL` the current run.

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

2. **It is better to limit the query than to block it.** The same method can apply `MAXDOP 2` and `MAX_GRANT_PERCENT` (limits on threads and memory). The analysts still get answers, but the query uses much less CPU.
3. **Build a real wall with Resource Governor** (a SQL feature that limits resources for groups of sessions). SQL Server 2025 also adds it to Standard edition. A classifier function (a rule that sorts sessions) sends sessions into a workload group by `APP_NAME()` or the tool's service login. Learn documents these settings:
   - `MAX_DOP` limits parallel threads.
   - `GROUP_MAX_REQUESTS = 1` lets only one heavy run go at a time.
   - `REQUEST_MAX_MEMORY_GRANT_PERCENT` limits memory for each request.
   - `GROUP_MAX_TEMPDB_DATA_MB` limits tempdb use and stops the request with error 1138.
   - `REQUEST_MAX_CPU_TIME_SEC` on SQL Server only raises an event, unless trace flag 2422 is on. Then the request is stopped with error 10961.

   Put the group in a resource pool with a CPU limit. Analysts keep their logins and still get answers, only more slowly.
4. **Move reporting off the primary.** You may control the tool's connection string, which is a setting, not code. If so, point it at an AG (availability group) readable secondary with `ApplicationIntent=ReadOnly`. Or give the analysts a prepared data model with totals already worked out.
5. **Rules.** Every abort hint gets a ticket, an owner and an end date. Review it monthly against the number of blocked runs. Tell the analysts what they will see. Error 8778 on a dashboard looks like an outage.

**3. Key trade-offs and risks**

- **New versions of the query get through.** BI tools put fixed values such as dates and refresh ids in the text. So each hour can create a new query text and a new `query_id`. `query_hash` stays the same when only those values differ, so a polling job can block by hash. But each new version must run once first. That costs up to 20 minutes of CPU, unless you catch it and kill it.
- **It is a blunt tool.** The hint blocks every run of that query, whoever runs it, including a valid month-end request.
- **Hidden rule.** The hint lives in the database, where the BI team cannot see it. Hand-made hints are never cleaned up by Query Store, so they stay until someone removes them.
- **Retry storms.** Some tools retry a failed refresh. This turns one heavy query into many cheap failures and unhappy users.
- **Routing can be faked.** The client sets `APP_NAME()`, so sort sessions by login where you can.

#### Follow-up question and quick answer

> **Follow-up:** Three months later, how do you know you still need the block?
>
> **Quick answer:** For each blocked `query_id`, count the runs with `execution_type = 4`. Zero means the tool changed and you can remove the hint. A steady count means people still need the data, so move it to a replica or a reporting model. The end date on each hint forces that review.

> 🔗 **Go deeper:** [Bulkheads between PDF exports and dashboards](#sa-m05/h-q241-bulkheads-between-pdf-exports-and-dashboards) · [Query Store: the flight recorder](#db-execution-plans/h-query-store-the-flight-recorder) · [Plan forcing, hints and automatic plan correction](#db-interview-tier2/h-q18-how-do-query-store-plan-forcing-query-store-hints-and-automatic-plan-correction-differ)

### Q574. Table variable spills after a volume jump

> **Scenario.** A commodity trading firm's nightly settlement procedure loads 4 million rows into a table variable and joins it to three large tables. Hash joins overflow heavily into tempdb, and after volume jumped, the run grew from 40 minutes to 3 hours. What is wrong with the row estimates, and which fix do you choose?

> **The idea:** A **table variable** has no statistics, so the engine can badly underestimate its rows. A wrong estimate gives too little memory.

#### Architectural answer

**1. Root cause / core challenge**

Learn says it plainly. Table variables (temporary tables held in a variable) have no statistics on how values are spread. They do not cause recompiles. SQL often plans as if they hold almost no rows. Learn advises care above about 100 rows. What happens depends on the compatibility level:

- **Below 150:** the optimiser guesses one row. A 4-million-row input gets a tiny memory grant, and every hash join above it spills (writes to disk because memory ran out).
- **150 and above:** table variable deferred compilation waits until the first run to build the plan, and uses the *real* row count. But Learn says it adds no column statistics. So the row count is right. But SQL still guesses how many rows match in each join. It also guesses how many different values the join keys have. Also, the saved plan keeps the first row count until it is removed or recompiled.

Either way, the jump in volume breaks the memory grant. Each hash join needs memory sized to the input it builds its lookup table from. If the plan was built for the old volume, or with guessed join sizes, the memory is too small.

The build spills to tempdb, sometimes in several passes. Later joins take the wrong estimates too, so the error grows across three joins.

Also, queries that change table variables do not get parallel plans. So the 4-million-row load uses one thread.

How to prove it:

- In the actual plan, the table variable scan shows estimated rows far below actual rows. Hash Match steps show spill warnings with a spill level.
- `sys.dm_exec_query_stats` shows `last_spills` and a `last_grant_kb` far below `last_ideal_grant_kb`.
- Check the database's compatibility level.

**2. Production architectural fix**

1. **Reduce the harm tonight.** Add `OPTION (RECOMPILE)` to the join statement. Learn recommends this for table variables joined to other tables. Each run then builds its plan with the real row count. It does not add statistics. A statement with `RECOMPILE` also gets no memory grant feedback (learning from the last run), because it is never cached.
2. **The lasting fix: a temp table.** Choose this. Temp tables get statistics created automatically on the join columns. They can have a real clustered index, can be loaded in parallel, and recompile when enough rows change.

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

3. **Let the engine help.** At compatibility level 150 and above, batch mode on rowstore can run large hash joins in batch mode (many rows at once). Memory grant feedback gives more memory after a spill. In SQL Server 2022 and later, its percentile and persistence modes need Query Store in read-write mode. Treat both as safety nets, not as the fix. Feedback only works from the second run of a cached plan, and a nightly job gets one try a day.
4. **Guardrails.**
   - Alert on Query Store duration and tempdb use for the settlement query.
   - Watch for spill events during the run.
   - Test the procedure at twice today's volume before each quarter-end.
   - On SQL Server 2025, think about tempdb space limits for the settlement workload group. Remember that it stops the request with error 1138 at the limit. So set the limit well above normal, and alert first.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Table variable plus `RECOMPILE` | One-line change, right row count | Still no column statistics, so join estimates stay weak. Builds a plan on each run. |
| Temp table with clustered index | Statistics, parallel load, plans that adjust | Code change, recompiles, extra tempdb internal work |
| `MIN_GRANT_PERCENT` hint | Quick to apply | Takes memory from other queries, and is wrong again after the next volume change |
| Depend on memory grant feedback | No code | Works only after a spill on a cached plan. Can turn itself off when the grant keeps swinging. |

Use table variables only for small sets of a fixed size.

#### Follow-up question and quick answer

> **Follow-up:** Will the temp table not cause recompiles?
>
> **Quick answer:** Yes, and that is what we want. A recompile costs milliseconds on a statement that runs for tens of minutes. It buys a plan sized for tonight's volume. Recompiles only matter for statements that run thousands of times a second.

> 🔗 **Go deeper:** [Joins: nested loops, hash match and merge](#db-execution-plans/h-joins-nested-loops-hash-match-and-merge) · [Statistics: the optimiser's traffic data](#db-execution-plans/h-statistics-the-optimiser-s-traffic-data) · [How to read an actual plan](#db-execution-plans/h-how-to-read-an-actual-plan)

### Q575. National insurance numbers in Query Store

> **Scenario.** A benefits agency handling a data deletion request finds national insurance numbers written into Query Store query text and the plan cache. They are also in performance data sent to a consulting firm. How did personal data get there, who can read it, and how do you stop it happening again?

> **The idea:** Values typed straight into SQL text are stored with the query. Sending them as parameters keeps personal data out of that text.

#### Architectural answer

**1. Root cause / core challenge**

Some caller joined the NI (national insurance) number straight into the SQL text. It might be an old screen, a report, or an ORM (object to database mapping tool) query that put a fixed value into the text. The engine stores exactly what it receives:

- **Query Store text.** `sys.query_store_query_text` holds the query text "as provided by the user". The `has_restricted_text` flag covers passwords, not other personal data.
- **Plan cache.** It holds the batch text, returned by `sys.dm_exec_sql_text`, and the plan XML.
- **Even plans with parameters.** They record the first value used as `ParameterCompiledValue`.
- **Every copy of the database.** Query Store lives inside your database. So it goes into backups, geo-secondaries and database copies.
- **The export.** The data set given to the consultancy was most likely a dump of top queries with their text.

More people can read it than you might think, because people treat "performance" permissions as harmless:

- **Query Store and plan cache text on SQL Server 2022 and later:** `VIEW SERVER PERFORMANCE STATE`. Earlier versions need `VIEW SERVER STATE`. Any permission that includes these also counts, such as `CONTROL SERVER` or sysadmin.
- **Query Store catalog views:** `VIEW DATABASE PERFORMANCE STATE` or `VIEW DATABASE STATE`.
- **Azure SQL Database:** the cache views need `VIEW DATABASE STATE` or `##MS_ServerStateReader##`.
- **In real life:** DBAs, monitoring accounts, performance roles and now the consultancy.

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

1. **Contain the problem first.**
   - Stop all exports. Ask the consultancy, under its data processing agreement, to delete the data set and confirm in writing.
   - Report it to the DPO (data protection officer) as a personal data incident. Whether you must report it outside, and how the erasure request covers backups, is a UK GDPR (data protection law) decision. Get legal advice. Do not decide by yourself.
2. **Delete the live copies.** An NI number is two letters, six digits and a final letter.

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

   Geo-secondaries follow the primary. Also check Extended Events files and the stores of monitoring tools. You cannot edit backups. Record them as not to be used, and let retention delete them, following that legal advice.

3. **Fix the source.**
   - Make every caller use parameters, with `sp_executesql` or correct ORM parameters.
   - As a second safety, think about forced parameterisation for the whole database. Learn says it turns fixed values in SELECT, INSERT, UPDATE and DELETE statements into parameters. The exceptions include statements with a `RECOMPILE` hint, statements inside cursors, and more than 2,097 fixed values. It empties the plan cache and can change plans, so test it.
4. **Stop the value from reaching the engine at all.**
   - Look up citizens by an internal ID made just for this, or by a keyed hash (scrambled code) of the NI number.
   - Or protect the column with Always Encrypted. It forces parameters and keeps the plain value out of the engine. Check on Learn what queries it limits.
5. **Tighten access and exports.**
   - Give the performance permissions to a small named role, and label the NI column as sensitive.
   - Allow export only through a script that removes query text and plan XML.
6. **Guardrails.**
   - Run the pattern search above on a schedule, and alert on any match.
   - Add a CI rule that rejects SQL built by joining strings.
   - Keep EF Core sensitive data logging off in production, as in [Q475](#sa-m10/h-q475-sensitive-data-logging-leaks-patient-data).
   - Add Query Store, the plan cache and performance exports to the list of places to erase, as in [Q450](#sa-m09/h-q450-resumable-and-provable-gdpr-erasure-across-stores).

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Make callers use parameters | Removes fixed values at the source | Code changes in every caller. First values still stay in plans. |
| Forced parameterisation | A quick safety for the whole database | Plan changes, an emptied cache, and cases it does not cover |
| Internal ID or keyed hash | NI number is never sent | Changes to schema and look-ups |
| Always Encrypted | Engine never sees the plain value | Limits on queries, key management and driver support |

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn Query Store off for this database?
>
> **Quick answer:** In Azure SQL Database you cannot: it is always on. On SQL Server you would lose plan history and plan forcing, while the plan cache still holds the values. Fix the source, and control who can read diagnostic data.

> 🔗 **Go deeper:** [Deleting a customer across services](#services-data/h-deleting-a-customer-across-services-privacy-requests) · [Privacy by design](#ea-data-ai/h-privacy-by-design-lawful-basis-dpias-and-the-right-questions)

## Indexes, statistics, fragmentation and tempdb (Q576–Q583)

Indexes and statistics help the engine find rows cheaply. **tempdb** is the shared scratch space. These cases show what goes wrong with each.

### Q576. Nightly rebuild-everything job on Business Critical

> **Scenario.** An online learning company's nightly job rebuilds every index over 30% fragmented on its Business Critical database. It now runs six hours, hits the log speed limit and slows morning progress saves. Does fragmentation still matter on this storage? What maintenance rule replaces the job?

> **The idea:** **Fragmentation** mattered most when disks were slow at scattered reads. On fast storage, check page fullness and statistics before rebuilding everything.

#### Architectural answer

**1. Root cause / core challenge**

The 30% rule comes from the days of spinning disks. Fragmentation means pages are out of order. On those disks it turned big in-order reads into many small scattered reads.

On Business Critical, data and log files are on the replica's local SSD. Learn's index maintenance advice says that on most Azure SQL storage, in-order and random reads perform the same. So fragmentation matters less.

Learn says you should not decide from fixed fragmentation limits alone.

What does matter is **page density** (how full each page is). Half-empty pages waste memory and IO on every read. Learn says raising density often helps more than removing fragmentation.

The job hurts for three reasons:

- **Log.** A rebuild writes every page of the index again. So the log it makes grows with the index size. Azure SQL limits log speed for each service level (log rate governance). The job runs at that limit.
- **Replicas.** Business Critical must also send that log to its replicas. If they fall behind, the primary is slowed, which shows as `HADR_THROTTLE_LOG_RATE_SEND_RECV_QUEUE_SIZE` waits. A failover during the job can also take longer than usual.
- **Running late.** The data grew, so six hours now runs into the morning. Lesson progress commits then wait for the same log speed.

Why did the job ever seem to help? A rowstore (row-based) index rebuild also refreshes the index statistics, as if with `FULLSCAN`. Learn says teams often thank the rebuild for what was really the statistics update.

How to prove it:

- `avg_log_write_percent` in `sys.dm_db_resource_stats` stays near 100 during the job.
- Morning writers show `LOG_RATE_GOVERNOR` waits.
- `sys.dm_db_index_physical_stats` shows high fragmentation but good density on most indexes.
- Compare in Query Store: skip the job for some nights and compare the top queries.

**2. Production architectural fix**

1. **Stop the late running tonight.** Give the job a hard stop time well before the morning rush, or turn it off. Run a statistics update instead.
2. **Make statistics the nightly job.** Update only statistics where many rows have changed, shown by `modification_counter` (in `sys.dm_db_stats_properties`). Use the default sampling. Learn advises replacing rebuilds with statistics updates where that gives the same gain. It takes minutes, not hours.
3. **Let the engine keep pages full.** Turn on automatic index compaction (packing pages). Azure SQL Database's "What's new" lists it as generally available since September 2026.
   - It runs inside the persistent version store cleaner (a background clean-up task) and touches only recently changed pages.
   - It does not reduce fragmentation and does not update statistics, so step 2 stays.
   - It works only on pages changed after you turn it on. For indexes that are already half empty, run one reorganize first.
4. **Handle special cases with proof, one index at a time.** Rebuild only where density is low *and* Query Store shows that index's queries getting slower. Use a reorganize (always online, keeps its progress if stopped) or an online resumable rebuild with `MAX_DURATION`. A resumable rebuild refreshes statistics with default sampling, not a full scan.
5. **Guardrails.**
   - Alert when `avg_log_write_percent` stays above about 90% outside the maintenance window (illustrative).
   - Chart page density for each large index every month.
   - Require a Query Store before-and-after comparison for any new maintenance task.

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
| Nightly job that updates only statistics | Good plans for a tiny part of the log | Fragmentation stays high (harmless on this storage) |
| Automatic compaction | Pages stay full all the time | Some extra log and CPU on tables with many writes. Skipped while the version store is large. |
| Targeted resumable rebuild | Fixes the few indexes that matter | A paused rebuild slows every write until you finish or cancel it |
| Keep the 30% job but use a bigger size | No change of process | Pays for log speed you do not need, and replicas still fall behind |

You may need a lower fill factor (empty space left on each page) to reduce page splits. Then an occasional rebuild is still right. Neither compaction nor reorganize moves rows out of the space the fill factor keeps free.

#### Follow-up question and quick answer

> **Follow-up:** The reporting team reads large ranges of rows. Surely fragmentation still slows them down?
>
> **Quick answer:** It can make read-ahead blocks smaller. But on local SSD, the cost you can measure usually comes from the number of pages read, which depends on density. Reorganize that one index, then compare reads and time for its queries in Query Store. Schedule maintenance only for indexes where the numbers improve.

> 🔗 **Go deeper:** [Page density and fragmentation](#db-storage-internals/h-2-page-density-and-fragmentation) · [Building indexes online, resumably](#db-indexing/h-6-building-indexes-online-resumably) · [Statistics: the optimiser's traffic data](#db-execution-plans/h-statistics-the-optimiser-s-traffic-data)

### Q577. Last-page insert contention on an identity key

> **Scenario.** A factory sensor platform inserts 25,000 readings a second into a table clustered on an identity column (auto number). Speed stops rising at 60% CPU, with heavy PAGELATCH_EX waits on one page. What is the root cause? Do you choose OPTIMIZE_FOR_SEQUENTIAL_KEY, a different key, hash partitioning or memory-optimised tables?

> **The idea:** An ever-rising key sends every new row to the same last page. All the inserts then queue for that one page.

#### Architectural answer

**1. Root cause / core challenge**

This is called **last-page insert contention** (many threads fighting for the same last page). An identity value always goes up. So every new row belongs on the last leaf page of the clustered index.

To add a row, a thread takes an exclusive latch (a short lock on a page in memory) on that page. Every other insert waits on `PAGELATCH_EX`. This is a memory latch, not disk IO, which would show as `PAGEIOLATCH`.

All the work goes one at a time through one 8 KB page. That is why CPU stops at 60%: cores sit idle while threads queue.

It gets worse when the page is full. Take rows of about 100 bytes, so about 80 fit on a page (illustrative). At 25,000 rows a second, that is about 310 new pages a second (25,000 ÷ 80).

The thread holding the latch may be delayed, for example by a page allocation or by losing its CPU turn. Then the queue behind it becomes a **convoy** (a long line that does not clear), and speed can fall sharply instead of staying flat.

How to prove it:

- `sys.dm_exec_requests` shows many sessions waiting on `PAGELATCH_EX` with the same `wait_resource` (database:file:page).
- On SQL Server 2019 and later, `sys.fn_PageResCracker` and `sys.dm_db_page_info` tell you which table and index that page belongs to. Microsoft's troubleshooting article includes a ready script for this.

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

Choose by the speed you need and by how the data is read, in this order:

1. **Turn on `OPTIMIZE_FOR_SEQUENTIAL_KEY` today.** It needs SQL Server 2019 or later, Azure SQL Database or Managed Instance. You set it with `ALTER INDEX ... SET`.
   - It does not remove the hot page. It controls which threads may ask for the latch, one per scheduler (CPU queue). It favours threads likely to finish quickly. The goal is to stop convoys from forming.
   - Microsoft's engineering post says it keeps speed steady as more threads arrive. But it does not prevent the contention or reduce the delay. It reports gains of "up to 30%" on some workloads.
   - Expect a new `BTREE_INSERT_FLOW_CONTROL` wait, and a slightly longer time per insert.
2. **Insert fewer, bigger batches.** Have the Event Hubs consumers collect readings and write about 1,000 rows per call, with a table-valued parameter or `SqlBulkCopy`. Fewer inserters at once means the latch changes hands less often. It adds only about a second of delay (see [Q414](#sa-m09/h-q414-parallel-foreach-with-async-lambdas-floods-the-database)).
3. **Change the key if you need much more speed.**
   - IoT reads are usually "device X between two times". Make the clustered index on (DeviceId, ReadingTime). Keep the identity as a non-clustered primary key. Inserts then spread across thousands of device ranges.
   - Hash buckets use a saved computed column `id % 16`, which you may partition on. This is Method 6 in the support article (the KB). It spreads the last page 16 ways. But time range queries must read all 16 buckets.
4. **Use memory-optimised tables only if your target is far above this.** In-Memory OLTP needs no latches. But at 25,000 a second you add 2.16 billion rows a day (25,000 × 86,400). That will never fit in memory. Use it as a staging table that you empty into disk-based or columnstore storage. On Azure SQL Database it needs Business Critical or Premium. Hyperscale supports only part of it.
5. **Guardrail.** Test at twice the peak load, and alert on PAGELATCH waits grouped by `wait_resource`.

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
| Sequential key flow control | One statement, no schema change | Fixes convoys, not the limit of a single page |
| Batching before the database | Cheap, keeps the schema | Adds delay, and you must handle half-failed batches |
| Clustered key starting with device | Spreads inserts, matches how data is read | Page splits in the middle of the index, emptier pages, wider non-clustered rows |
| Hash buckets | Even spread, described in the KB | Time queries read every bucket. A moving window by date is harder. |
| Memory-optimised staging table | No latches | Memory limit, a job to move data out, only some tiers |

#### Follow-up question and quick answer

> **Follow-up:** Why not use a random GUID as the clustered key, so the inserts are spread out?
>
> **Quick answer:** It does spread them, but Microsoft's KB does not recommend it. The 16-byte key is copied into every non-clustered index. Pages split all the time and stay half empty. You remove the latch limit but pay for ever in memory and storage. That is exactly the problem in [Q578](#sa-m12/h-q578-random-guid-clustered-keys-bloat-a-4-tb-crm).

> 🔗 **Go deeper:** [Choosing a clustered key](#db-indexing/h-choosing-a-clustered-key) · [B+ trees: the sorted, linked index](#db-storage-internals/h-b-trees-the-sorted-linked-index)

### Q578. Random GUID clustered keys bloat a 4 TB CRM

> **Scenario.** A customer system (CRM) vendor clusters tables on random GUID keys, because services create IDs offline. In the 4 TB database, pages are poorly filled, less of the active data fits in memory each month, and storage grows faster than rows. Do you use increasing keys, keep GUIDs non-clustered or accept the cost?

> **The idea:** Random keys insert rows all over the index, which splits pages and leaves them half empty. That wastes storage and memory.

#### Architectural answer

**1. Root cause / core challenge**

A random `NEWID()`-style key (GUID: a long random ID) sends each insert to a random leaf page. When that page is full, it splits in two. Each half is then about 50% full (Learn's own example).

Pages fill again slowly and split again. So page density (how full pages are) stays well below 100%. This has three costs:

- **Memory.** Inserts touch every page, so the whole index is busy. You cannot keep only the newest end in memory. As the table grows, each cached page holds fewer useful rows. So the buffer pool covers less of the data you actually use.
- **Width.** Every non-clustered index row also holds the clustering key. That is 16 bytes here, against 8 for a `bigint`.
- **Log.** Each page split is written to the log. Half-empty pages also mean more pages. So the index tree (B-tree) grows, and the optimiser sees a higher IO cost.

The real limit is the rule "IDs are created offline". `NEWSEQUENTIALID()` (GUIDs that go up in order) works only as a column `DEFAULT` on the server. Learn also warns that it:

- can restart from a lower range after a Windows restart;
- makes separate groups of values after a failover;
- produces values that can be guessed.

How to prove it:

- `avg_page_space_used_in_percent` for each large index in `sys.dm_db_index_physical_stats`.
- `leaf_allocation_count` in `sys.dm_db_index_operational_stats`. Learn says that for an index, each allocation is a page split.
- The share of the buffer pool used by each index, from `sys.dm_os_buffer_descriptors`.

**2. Production architectural fix**

Do not choose one answer for all tables. Rank tables by size times write rate. Usually a few tables hold most of the 4 TB (you need to measure this).

1. **Slow the growth now.**
   - On Azure SQL Database or Managed Instance (Always-up-to-date policy), turn on automatic index compaction. It packs rows on recently changed pages back together.
   - Reorganize the worst GUID indexes once, to make pages fuller.
   - A fill factor below 100 leaves free space on each page. Learn says it is justified mainly for indexes like these, with random GUID keys and many splits. Use it carefully. It makes pages emptier on purpose, and compaction will not fill the space it keeps free.
2. **New IDs: still create them offline, but in the order SQL Server sorts them.**
   - SQL Server compares `uniqueidentifier` values using the **last six bytes first**.
   - .NET 9's `Guid.CreateVersion7()` (UUIDv7, a time-based ID) puts its millisecond time stamp in the *first* bytes. So v7 IDs still land at random places in a SQL Server index.
   - Either let EF Core's SQL Server provider create the GUID keys, or put the time stamp in the last six bytes yourself. Learn says the provider creates sequential GUIDs in the app.
3. **Big tables: keep the GUID as a non-clustered key, and cluster on a new number.**
   - Add a `bigint` identity or sequence column as the clustered key. Keep the GUID as a non-clustered primary key. Then foreign keys and APIs do not change.
   - Only the narrow GUID index still gets random inserts. Every other index now carries 8 bytes, not 16.
   - With 4 TB of data, move in two phases (expand, then contract). Build a new table, copy old rows in batches, write to both or use change tracking, then swap one table at a time. Changing the clustered key in place rebuilds every non-clustered index.
   - Watch for last-page contention afterwards ([Q577](#sa-m12/h-q577-last-page-insert-contention-on-an-identity-key)).
4. **Guardrail.** Add an automatic schema check that rejects new clustered keys on random GUIDs. Every quarter, track page density and buffer pool share for each index.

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
| Compaction plus targeted maintenance | No schema change, quick win | Splits continue. It only slows the decline. |
| GUIDs in SQL order, made by the services | IDs still made offline, new rows go near the end | Old data stays half empty. Anyone can read the time from the ID. Many writers meet on one hot page. |
| New number as clustered key | Biggest gain in density, memory and index width | A move of several weeks per table, an extra column, possible last-page contention |
| Accept the cost | No engineering work | Storage and memory costs grow faster than the rows, every month |

Accept the cost only for tables where all the data in use already fits in memory.

#### Follow-up question and quick answer

> **Follow-up:** Could we store UUIDv7 in a `binary(16)` column, so that the bytes sort in time order?
>
> **Quick answer:** Binary columns compare byte by byte, so a layout with time first can sort correctly. But .NET's `Guid` stores its first three groups with the bytes reversed (little-endian). So you must write out the bytes on purpose and test the order. You also lose the `uniqueidentifier` type in every API and foreign key. That usually costs more than creating GUIDs in SQL order.

> 🔗 **Go deeper:** [Why the random GUID hurt the buffer pool](#db-storage-internals/h-why-the-random-guid-hurt-the-buffer-pool) · [Page splits: what a random key really costs](#db-storage-internals/h-page-splits-what-a-random-key-really-costs) · [Expand and contract, step by step](#db-cheatsheet/h-expand-and-contract-step-by-step)

### Q579. Ascending date key and the one-row estimate

> **Scenario.** A food delivery company's "orders in the last hour" dashboard is fast at 9 a.m. but times out by lunch every day. It recovers after the nightly statistics job. The plan expects one row for today's orders. What is wrong with the statistics, and how do you fix it without updating them every five minutes?

> **The idea:** **Statistics** describe the data when they were last updated. New dates beyond that range look almost empty to the engine.

#### Architectural answer

**1. Root cause / core challenge**

This is the **ascending key problem** (new values are always higher than any SQL has seen). The histogram (value chart in the statistics) on `CreatedAt` ends at the highest value when the night job ran.

Every order since then is beyond its last step. Learn says that for rising columns, such as identities or time stamps, the new rows may be too few to start an automatic update. So queries on the newest rows get bad estimates.

Why does auto-update not help? At compatibility level 130 and above, an update starts after `MIN(500 + 0.20n, SQRT(1000n))` changes. Take an orders table with 300 million rows (illustrative). That is √(3 × 10¹¹), about 548,000 changes. A morning's orders do not reach it.

The day then goes like this:

- **9 a.m.** A few rows are beyond the histogram. An estimate of "1 row" is nearly true. So nested loops and key lookups work.
- **Lunchtime.** The last hour holds tens of thousands of rows, still estimated as one. The cached plan does tens of thousands of lookups with a tiny memory grant, and sorts spill to disk.
- **Night.** The statistics job rebuilds the histogram and forces a new plan. So the morning looks fine again.

A guess of one row for values beyond the histogram is typical of the old (legacy) estimator. Learn says the CE 120+ model assumes that rising data can go past the recorded maximum. CE means cardinality estimator, the part that guesses row counts.

Check `CardinalityEstimationModelVersion` in the plan. A value of 70 means one of these is in use: compatibility level 110 or lower, `LEGACY_CARDINALITY_ESTIMATION`, or a hint.

How to prove it:

- `DBCC SHOW_STATISTICS` shows that the last `RANGE_HI_KEY` is from last night.
- `sys.dm_db_stats_properties` shows `modification_counter` going up but still below the limit.
- The actual plan shows 1 estimated row against 40,000 real rows.

**2. Production architectural fix**

1. **Check the estimator setting first.** If the plan says CE 70, find out why and move to the default model. Test with Query Store: compare the top queries before and after.
2. **Add histogram amendment (correction) to this query only.** Set a Query Store hint (SQL Server 2022+, Azure SQL), so the app code does not change.
   - `USE HINT('ENABLE_HIST_AMENDMENT_FOR_ASC_KEYS')` is the same as trace flag 4139. When the plan is built, it extends the histogram to the real highest value in the column.
   - Add `RECOMPILE` too. If not, the plan built at 9 a.m. is used all day. For a dashboard that refreshes once a minute, the cost of building a plan is tiny.
   - Trace flags 2389 and 2390 work only with the old estimator. On Azure SQL Database you cannot set trace flags yourself (check the current docs). So the hint is the way that works everywhere.
3. **Refresh one statistic when data changes, not by the clock.** A small job runs every hour. It updates only the `CreatedAt` statistic, and only when `modification_counter` passes a level you choose (for example 20,000, illustrative). That is one statistics object with default sampling, not the whole database every five minutes.
4. **If the table is partitioned by day**, use incremental statistics (updated one partition at a time). `UPDATE STATISTICS ... WITH RESAMPLE ON PARTITIONS (n)` reads only today's partition. They do not work for filtered indexes or non-aligned indexes (split differently from the table).
5. **Guardrail.** Alert on this query's duration in Query Store. Add a weekly check that compares estimated and real rows on queries that filter on rising keys.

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
| Histogram amendment plus recompile | Estimates follow the real maximum, with no jobs | Builds a plan on each run. Check the hint again after upgrades. |
| Statistics update started by changes | Cheap and targeted | Still behind between runs. Plans that use it are rebuilt. |
| Incremental statistics | Seconds per partition | Needs matching partitions. Not for filtered statistics. |
| Filtered statistics on "today" | A sharp histogram for that time window | Filters need fixed values, so you re-create it daily. An easy job to forget. |

The dashboard may only need counts and totals. Then let the ordering service keep a summary table updated every minute. This removes the estimate problem completely.

#### Follow-up question and quick answer

> **Follow-up:** Why not turn on asynchronous auto-update, so that statistics are refreshed more often?
>
> **Quick answer:** Async (in the background) changes *who waits* for an update, not *when* it starts. The limit is the same, so the histogram would still be old at lunchtime. The fix is amendment or a targeted refresh.

> 🔗 **Go deeper:** [Statistics: the optimiser's traffic data](#db-execution-plans/h-statistics-the-optimiser-s-traffic-data) · [Statistics freshness and modification counters](#db-execution-plans/h-5-statistics-freshness-and-modification-counters) · [Compatibility level, PSP and Query Store hints](#db-execution-plans/h-6-compatibility-level-psp-and-query-store-hints)

### Q580. Synchronous statistics update stalls check-in

> **Scenario.** An airline's check-in service times out for 50 seconds at random busy moments. Query Store shows no plan change. The pauses match automatic statistics updates on a 4 billion row passenger table, started by the waiting query itself. Why does the query wait, and what do you change?

> **The idea:** By default, a query can stop and wait while old statistics are updated. On a huge table, that wait is long enough to time out.

#### Architectural answer

**1. Root cause / core challenge**

Automatic statistics updates are **synchronous by default** (the query waits for them). A query compiles (gets its plan built). It may find that a statistic it needs has had too many changes.

Then the optimiser updates that statistic first, and only then builds the plan and runs. Learn says it clearly: with synchronous updates, the optimiser waits for new statistics before compiling and running the query.

The limit explains the "random peak moments". At compatibility level 130 and above, an update starts after `MIN(500 + 0.20n, SQRT(1000n))` changes. For n = 4 billion, that is √(4 × 10¹²), exactly 2,000,000 changes.

Say 1,000 segment updates happen each second at peak (illustrative). Then the limit is passed about every 33 minutes. Whichever check-in request compiles next is the unlucky one.

Sampling a 4-billion-row table takes tens of seconds. It is worse if someone set `PERSIST_SAMPLE_PERCENT` with a high sample, because auto-update reuses that saved sample rate.

Query Store shows no plan change because there was none. The spread of the data hardly moved, so the new statistics gave the same plan. The time was spent waiting *before* the plan was built.

How to prove it:

- During a stall, `sys.dm_exec_requests` shows the request waiting on `WAIT_ON_SYNC_STATISTICS_REFRESH` (SQL Server 2019 and later).
- `last_updated` in `sys.dm_db_stats_properties` matches the stall times.
- An Extended Events session on automatic statistics events shows which statistic and how long (check the event name for your platform).
- `persisted_sample_percent` shows any large sample rate set long ago.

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

1. **Change to asynchronous (background) updates.**
   - Set `AUTO_UPDATE_STATISTICS_ASYNC ON`, and keep `AUTO_UPDATE_STATISTICS` on. Queries then use the old statistics while a background request refreshes them.
   - Learn recommends exactly this when client timeouts come from queries waiting for statistics.
2. **Remove the new blocking risk.** To publish the new statistics, the background update needs a schema modification lock. That can block plan builds. Turn on the `ASYNC_STATS_UPDATE_WAIT_AT_LOW_PRIORITY` database setting (Azure SQL Database, Managed Instance and SQL Server 2022+). It waits for the lock at low priority, and gives up after several minutes instead of blocking others.
3. **Do the work outside busy hours.** A nightly job updates this table's important statistics, with a sample size you choose by testing. This resets `modification_counter`. So the 2 million limit is rarely passed in the morning rush.
4. **If the table is partitioned by flight date**, make the statistics incremental. Then refresh only recent partitions with `RESAMPLE ON PARTITIONS`, not all 4 billion rows.
5. **Keep synchronous updates where they are right.** After bulk loads or large updates, run `UPDATE STATISTICS` yourself as the last step of the load.
6. **Guardrail.**
   - Alert on any `WAIT_ON_SYNC_STATISTICS_REFRESH` time.
   - Track how old the busy table's statistics are against its change counter.
   - Do not use `NORECOMPUTE` everywhere. Learn warns it can give poor plans.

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
| Async auto-update | No request waits for statistics | The first plans after the limit use old statistics |
| Low-priority lock wait | Plan builds are not blocked | An update can be dropped and must wait for the next trigger |
| Planned updates outside busy hours | Peak stays clean and predictable | A job to look after. It must finish before the morning rush. |
| Incremental statistics | Minutes, not a sample of the whole table | Needs matching partitions. The merged histogram still has 200 steps. |

Keep synchronous updates for tables where the spread of data changes a lot between loads. There, an old plan costs more than the wait.

#### Follow-up question and quick answer

> **Follow-up:** Async is on, but a stall still happens, at a lower level. What else would you check?
>
> **Quick answer:** Check whether plan builds now wait behind the background request's schema lock. The low-priority setting fixes that. Also check whether the procedure fills a local temp table on that path. Learn says statistics on local temp tables always update synchronously, whatever the database setting.

> 🔗 **Go deeper:** [Statistics freshness and modification counters](#db-execution-plans/h-5-statistics-freshness-and-modification-counters) · [Query Store: the flight recorder](#db-execution-plans/h-query-store-the-flight-recorder)

### Q581. Automatic index creation across 300 tenants

> **Scenario.** A software team wants automatic index creation on 300 customer databases, because the missing index views list 2,000 suggestions. Azure SQL ships with this option off. What goes wrong with automatic or suggestion-based indexing at this size, and what process do you use instead?

> **The idea:** Automatic indexing judges each database on its own. Many customers on one product need one agreed schema, so test changes centrally.

#### Architectural answer

**1. Root cause / core challenge**

The concern is correct. Learn gives the Azure defaults: FORCE_LAST_GOOD_PLAN on, CREATE_INDEX off, DROP_INDEX off. Automatic tuning itself is careful.

It applies changes when the database is quiet, checks them for 30 minutes to 72 hours, and undoes any change that does not help. The problem is that each database tunes itself alone, but a SaaS product needs one schema.

- **Schema drift** (databases slowly becoming different). The 300 databases end up with 300 different sets of indexes that are in no migration script. The next migration that changes an indexed column, or adds a similar index, behaves differently for each tenant.
- **The biggest tenants get nothing.** Learn says no index is recommended where the clustered index or heap (table with no clustered index) is over 10 GB. The same is true where the index would push space use past 90% of the maximum data size.
- **The 2,000 suggestions are not 2,000 indexes.** Learn lists the limits of the missing-index feature:
  - each suggestion is an estimate for one query, and is never tested afterwards;
  - it gives no order for the key columns;
  - it does not weigh cost against benefit for long INCLUDE column lists;
  - it repeats similar versions across queries;
  - it stops collecting at 600 groups;
  - the data is cleared on restart or failover, or when the table's metadata changes.
- **Writes pay.** Learn says every non-clustered index adds cost to inserts, updates and deletes. No suggestion counts that.

How to prove it: group the suggestions by table and by the "equals" columns. A few dozen different shapes usually cover most rows. Then compare writes and reads in `sys.dm_db_index_usage_stats` for the busy tables.

**2. Production architectural fix**

1. **Keep CREATE_INDEX off at server level, and set every database to inherit it.** Learn recommends setting this at server level for large fleets. Keep FORCE_LAST_GOOD_PLAN on. Advisor recommendations still appear when CREATE_INDEX is off, so use them as input.
2. **Collect in one place.** A job across all databases collects missing-index rows, and Query Store plans that contain missing-index requests. Learn shows how to read these from Query Store, which survives failovers. Store them with the tenant, query hash and estimated gain.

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

3. **Combine for each table, not for each query.** Rank the shapes by how many tenants ask and by total reads. Then:
   - merge versions that overlap;
   - put "equals" columns first, with the most selective (narrowing) one leftmost;
   - shorten the INCLUDE lists;
   - compare the first key columns with those of existing indexes.

   Often the right answer is to widen an existing index with `DROP_EXISTING`.
4. **Test on copies that look like production.** Use one large tenant and one typical tenant. Record Query Store reads and time before and after, plus write delay on the busy tables.
5. **Release it as a normal migration.** Use one versioned script for every tenant, released in rings (groups), with a few test tenants first. Build the index online and, for big tables, resumably. Treat it like any other schema change, as in [Q473](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas).
6. **Guardrails.**
   - A nightly drift check compares `sys.indexes` with the list of expected schema objects. It flags extra or missing indexes.
   - Set a maximum number of indexes for each busy table (for example five or six; illustrative).
   - Review unused indexes every quarter. Remember that the usage counters reset on restart.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| CREATE_INDEX on everywhere | No human work, checked for each database | Drift, no help above 10 GB, indexes not in source control |
| Apply suggestions exactly as given | Fast | Duplicates, wide indexes, slower writes |
| Combined indexes released by migration | One schema, tested, can be undone | A DBA review and time to release |

The tenant databases may really be different, for example separate installs with custom modules. Then automatic tuning for each database, with its history exported, is reasonable. It is not reasonable for a product that is the same everywhere.

#### Follow-up question and quick answer

> **Follow-up:** One large business tenant needs an index that no other tenant needs. Do you add it to every database?
>
> **Quick answer:** No. Add it as a named migration for that one tenant. Record it in the expected list, so the drift check knows about it. If the list of exceptions grows, that tenant probably needs its own tier or pool with its own schema version.

> 🔗 **Go deeper:** [The missing-index DMVs: useful, and naive](#db-indexing/h-the-missing-index-dmvs-useful-and-naive) · [Write amplification: the index tax](#db-indexing/h-write-amplification-the-index-tax) · [Automatic tuning: what's on](#db-indexing/h-9-automatic-tuning-what-s-on)

### Q582. Temp table churn and tempdb latch waits

> **Scenario.** A fast food chain's ordering platform on SQL Server 2019 VMs creates and drops thousands of temp tables a second during promotions. CPU is moderate, but sessions queue on PAGELATCH waits in tempdb. Which tempdb structures are being fought over, and which settings and code changes do you make?

> **The idea:** Creating and dropping temp tables changes shared pages in **tempdb**. At high rates, sessions queue for those pages in memory.

#### Architectural answer

**1. Root cause / core challenge**

PAGELATCH waits are not disk waits. Sessions are queuing for the same page in memory. Every time you create or drop a temp table, SQL touches two kinds of shared page in tempdb:

- **Allocation pages** (pages that track which space is free). These are PFS (page 1 of each file, then every 8,088 pages), GAM (page 2) and SGAM (page 3). With few data files, every request for space hits the same few pages.
  - SQL Server 2016 removed mixed extents (shared 8-page blocks) in tempdb.
  - SQL Server 2019 made PFS updates concurrent (several at once) by default.
  - Concurrent GAM and SGAM updates only came in SQL Server 2022. So on 2019 the GAM pages can still be busy.
- **System metadata tables** (tempdb's own list of objects). Each create and drop adds and removes rows in these tables. At thousands a second, this is often the real limit on 2019.

That is why CPU stays moderate. The threads are waiting in line, not working.

How to prove it: decode `wait_resource` for the waiting requests. Learn's diagnostic query joins `sys.dm_exec_requests` to `sys.fn_PageResCracker` and `sys.dm_db_page_info`.

- If it returns rows, the waits are on system tables (metadata contention).
- If instead the page types are PFS, GAM or SGAM, the contention is on allocation pages.

**2. Production architectural fix**

1. **Fix the file layout first, because it is cheap.** Follow Learn's advice:
   - With eight or fewer logical processors, use one data file for each. With more than eight, start with eight files.
   - If contention remains, add files four at a time.
   - Give every file the same size and the same growth step. SQL fills emptier files more. Make the files large in advance, so they never grow during a promotion.
2. **Do not add trace flags 1117 or 1118.** Since 2016, tempdb behaves that way by default. Install the latest CU (cumulative update).
3. **If the diagnostic shows metadata contention, turn on memory-optimised tempdb metadata.** It needs a restart. Learn advises using it only when metadata contention causes serious harm. Also link tempdb to a resource pool, to limit the XTP (in-memory engine) memory. Know the limits first:
   - no columnstore indexes on temp tables;
   - error 41317 if one transaction uses memory-optimised tables in your database and also tempdb system views.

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

4. **Let SQL Server reuse temp tables.** Since 2016, temp tables and table variables are cached (kept for reuse). This cuts allocation and metadata work. Caching is lost when you change the table's structure (DDL) after creating it, or give it a named constraint. So declare indexes inside `CREATE TABLE`, not with a later `CREATE INDEX`. Microsoft describes these rules in older material, so check them for your version. Create temp tables inside stored procedures, not in one-off batches.
5. **Take tempdb out of the busiest path.** Learn says memory-optimised table variables cause no tempdb use or contention. Change the per-order scratch (working) tables into a `MEMORY_OPTIMIZED` table type. On SQL Server this needs a `MEMORY_OPTIMIZED_DATA` filegroup. Even better, ask whether each temp table is needed. Many basket pricing steps can be one statement that works on whole sets of rows.
6. **Guardrail.** Alert on PAGELATCH waits on database ID 2. Test the next promotion's peak rate of table creation before it goes live.

**3. Key trade-offs**

- **More files:** quick, with no code change. It hardly helps metadata contention.
- **Memory-optimised metadata:** often removes the metadata limit. It needs a restart, can run out of memory without a pool limit, and blocks columnstore on temp tables.
- **Memory-optimised table types:** no tempdb at all. They need an index on each type, a filegroup and spare memory.
- **Upgrading to 2022 or later:** gives concurrent GAM and SGAM updates. It is a project, not a quick fix.

#### Follow-up question and quick answer

> **Follow-up:** Would you change every temp table into a table variable to avoid the waiting?
>
> **Quick answer:** No. Ordinary table variables also live in tempdb, so they use the same pages. Only memory-optimised table variables avoid tempdb. Swapping without checking can also give worse plans for large row counts.

> 🔗 **Go deeper:** [Extents and allocation maps: how pages are handed out](#db-storage-internals/h-extents-and-allocation-maps-how-pages-are-handed-out) · [Pages: the 8 KB crate](#db-storage-internals/h-pages-the-8-kb-crate)

### Q583. Runaway cross join fills a shared tempdb

> **Scenario.** On a university's shared SQL Server report server, one analyst's runaway cross join fills tempdb to 1.2 TB. Every app on the server fails for 40 minutes. How do SQL Server 2025's tempdb space limits and Resource Governor change your design? What else do you need?

> **The idea:** All apps on a server share **tempdb**, so one bad query can starve everyone. Set limits for each workload and still have monitoring.

#### Architectural answer

**1. Root cause / core challenge**

tempdb is one database shared by the whole server instance. The cross join (every row matched with every row) sorted and hashed far too much data. This work spilled into internal work tables until the data files reached the disk limit.

After that, every session that needed tempdb failed. This included the apps' sorts, temp tables and the RCSI version store (old row copies).

Before SQL Server 2025 you could not limit tempdb space for one group of users. You could only limit CPU, memory grants and the number of requests. Killing the query probably did not end the outage at once, because undoing (rolling back) a huge transaction takes time.

Treat this last point as a theory and confirm it from the times in the error log.

How to prove it:

- `sys.dm_db_task_space_usage` and `sys.dm_db_session_space_usage` show the internal object pages used by the guilty query.
- `tempdb.sys.dm_db_file_space_usage` splits the use into user objects, internal objects and version store.
- The error log shows when space ran out and when it came back.

**2. Production architectural fix**

1. **Sort users into groups first, limit them second.** Create Resource Governor workload groups for analysts, each application and maintenance. Write a classifier function in `master` that sorts sessions by login, group or application name. Learn says that `tempdb_data_space_kb` and `peak_tempdb_data_space_kb` in `sys.dm_resource_governor_workload_groups` are recorded even with no limits. Watch them for a couple of weeks to find each group's real peak.
2. **Limit the analysts' tempdb space.** Set `GROUP_MAX_TEMPDB_DATA_MB`, or `GROUP_MAX_TEMPDB_DATA_PERCENT`. When a request would push its group over the limit, Resource Governor stops that request with error 1138. It also adds to `total_tempdb_data_limit_violation_count` and raises the `tempdb_data_workload_group_limit_reached` event. Other groups carry on.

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

3. **Get the percent rules right.** Percent limits work only with one of two file layouts:
   - every data file has a fixed `MAXSIZE` with autogrowth; or
   - every file is made full size in advance, with growth set to zero.

   If not, you get warning 10989 and no limit is applied. A new server's default (unlimited `MAXSIZE`, growth on) does not qualify. After you resize files, run `RECONFIGURE` again.
4. **Cover what the feature does not.**
   - Version stores are not limited. The tempdb log is not limited either. Learn suggests turning on ADR (accelerated database recovery) in tempdb (new in 2025, needs a restart).
   - The limit covers data file space, not the disk. Put tempdb on its own disk, sized in advance.
   - Do not limit the `default` group unless the classifier sends everything else elsewhere. The group limits can add up to more than 100%.
5. **Limit other damage.**
   - Use `GROUP_MAX_REQUESTS` to limit how many analyst queries run at once.
   - `REQUEST_MAX_CPU_TIME_SEC` only raises an event on SQL Server, unless trace flag 2422 is on. Then it stops the request with error 10961.
   - Resource Governor is now in Standard edition, so licences no longer prevent this.
6. **Separate the workloads.** One-off analysis belongs on a readable secondary, a separate reporting copy, or a mirror into Fabric. Apps should not share a server with trial-and-error SQL.
7. **Monitor.** Alert on tempdb free space, and on each group's peak against its limit. Many 1138 errors mean the analyst needs help, not a higher limit.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Fixed MB limit | Simple, works with any file layout | You must change it when tempdb is resized |
| Percent limit | Grows with tempdb | Strict rules on file layout |
| Tight limit for analysts | Apps are protected | Valid big reports fail with 1138 |
| Separate reporting replica | Real separation | Licences, copy delay, more servers to run |

#### Follow-up question and quick answer

> **Follow-up:** All the analysts use one shared service login through the BI tool. How do you sort them into groups?
>
> **Quick answer:** Sort them by application name, or by a separate connection string login for each tool, because a classifier only sees session details. Even better, make the BI tool connect with each user's own Entra identity. Then you can sort by group and audit by person.

> 🔗 **Go deeper:** [Hard boundaries and costs](#db-storage-internals/h-hard-boundaries-and-costs) · [Q47. ShopScale's tempdb fills up](#db-interview-tier3/h-q47-storage-used-on-shopscale-s-azure-sql-order-database-jumps-400-gb-in-six-hours-and-the-on-premises-warehouse-s-tempdb-fills-up-the-same-night-find-out-why)

## Locking, deadlocks, version stores and partitioning (Q584–Q591)

A **lock** stops two transactions changing the same data badly. These cases cover blocking, deadlocks, old row versions and large partitioned tables.

### Q584. New index that turned reads into deadlocks

> **Scenario.** A pharmacy chain's stock service on SQL Server VMs logs 300 deadlocks an hour. This began after a new non-clustered index made the stock lookup fast. Each deadlock pairs that SELECT with an UPDATE on the same rows. Why did faster reads cause deadlocks, and which fix do you pick?

> **The idea:** A new index gives queries a new order of locking. Two statements that lock the same row in opposite orders can deadlock.

#### Architectural answer

**1. Root cause / core challenge**

A deadlock is two transactions each waiting for the other. The new index changed the order in which the two statements lock the same row.

- **Before:** the SELECT scanned the clustered index. Reader and writer met on one structure. So they could block each other, but never wait in a circle.
- **Now:** the SELECT seeks (jumps into) the new non-clustered index. Then it does a key lookup into the clustered index for the columns the index does not have. So it locks the NCI (non-clustered index) first, then the CI (clustered index).
- **The UPDATE:** it changes `QtyOnHand`, which the new index includes. So it takes an X (exclusive) lock on the clustered row, then X on the matching index row: CI first, then NCI.

Under READ COMMITTED with locking, the reader can hold its shared lock on the index row while it fetches the main row. Two resources locked in opposite order make a cycle. The deadlock monitor then kills one side with error 1205.

Faster reads also meant more reads at once, so the two met 300 times an hour.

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

How to prove it: take `xml_deadlock_report` from the `system_health` session. Each graph shows two KEY resources on the same object with different index IDs. The SELECT's plan in Query Store shows the Key Lookup step.

**2. Production architectural fix**

1. **Reduce the harm.** Make sure both callers retry error 1205 after a short random delay, as Learn recommends. The UPDATE path must be safe to run again. See [Q462](#sa-m10/h-q462-retrying-strategy-rejects-explicit-transactions) for retries around explicit transactions in EF Core.
2. **Fix the index first.** Learn calls tuning non-clustered indexes the lowest-risk way to prevent deadlocks, because you do not rewrite queries. Make the index covering (holding every column the query needs). Then the SELECT never touches the clustered index, and the cycle cannot form:

```sql
-- Online builds need an edition that supports them; check the current docs.
CREATE NONCLUSTERED INDEX IX_Stock_Store_Sku
ON dbo.Stock (StoreId, Sku)
INCLUDE (QtyOnHand, QtyReserved, BinLocation, ReorderLevel)
WITH (DROP_EXISTING = ON, ONLINE = ON);
```

   Check the INCLUDE list against the full SELECT list, including columns added since. Maybe the index exists only for a lookup that does not need `QtyOnHand`. Then you can instead remove that column from the index. The UPDATE then no longer touches it.

3. **Then turn on RCSI as the lasting fix.** RCSI is read committed snapshot isolation. With `READ_COMMITTED_SNAPSHOT` on, readers take no shared locks. Learn recommends it unless the app depends on readers blocking. Before you switch, find any code that reads stock and then decides. That code must use a conditional `UPDATE ... WHERE QtyOnHand >= @n` or an `UPDLOCK` read, not a plain SELECT. RCSI adds version store work in tempdb, so size tempdb for it.
4. **On SQL Server 2025, think about optimized locking.** It needs ADR (accelerated database recovery). Each row lock is released as soon as that row is updated. This cuts deadlocks between writers even more. It is off by default on SQL Server.
5. **Guardrails.**
   - Add a deadlock rate alert on the `system_health` data.
   - Add a check before release. Any new index on a busy write table gets a test with the real mix of reads and writes, not only a read speed test.

**3. Key trade-offs**

| Fix | Gain | Cost |
|---|---|---|
| Covering index | Ends this cycle, no code change | Wider index, more write cost, must follow the SELECT list |
| RCSI | Removes reader-writer deadlocks in general | Behaviour changes, version store in tempdb |
| NOLOCK on the SELECT | Quick | Reads unsaved data and can miss rows in stock figures. Reject it. |
| DEADLOCK_PRIORITY LOW on the SELECT | The UPDATE always wins | Deadlocks still happen. It only chooses who loses. |

#### Follow-up question and quick answer

> **Follow-up:** After you turn on RCSI, a few deadlocks still happen between two UPDATE paths. Why?
>
> **Quick answer:** RCSI removes only reader locks, so writers still conflict. Learn says that under RCSI, the remaining deadlocks are between two writers. Make both writers touch rows in the same order (for example sorted by StoreId and Sku). Keep transactions short. On 2025, test optimized locking.

> 🔗 **Go deeper:** [Non-clustered indexes and the key lookup](#db-indexing/h-non-clustered-indexes-and-the-key-lookup) · [Reading a deadlock graph](#db-concurrency/h-reading-a-deadlock-graph) · [A systematic method for eliminating deadlocks](#db-concurrency/h-a-systematic-method-for-eliminating-deadlocks)

### Q585. Serializable upsert that deadlocks under load

> **Scenario.** A media subscription service adds or updates access rights with `IF NOT EXISTS` then INSERT inside a SERIALIZABLE transaction, to stop duplicate rows. During a promotion rush, 8% of these fail as deadlock victims. What lock pattern causes this? How do you make it safe and free of deadlocks?

> **The idea:** A **deadlock** can happen when two sessions share a lock and both want a stronger one. Ask for the stronger lock at the start.

#### Architectural answer

**1. Root cause / core challenge**

An upsert means "update the row, or insert it if it is missing". SERIALIZABLE (the strictest isolation level) did stop the duplicates. But it also created a classic conversion deadlock on a key range. A conversion deadlock happens when both sessions hold a lock and both want a stronger one.

1. Session A runs `IF NOT EXISTS (SELECT ... WHERE SubscriberId = @s AND ProductCode = @p)`. The row does not exist. So under SERIALIZABLE it takes a **RangeS-S** lock (a shared lock on a range) on the next key in the index. This protects the gap where the row would go.
2. Session B runs the same check for the same key or a nearby one. Learn's compatibility table shows that two RangeS-S locks can exist together. So B gets its own lock on the same gap.
3. A tries to INSERT and needs **RangeI-N** on that gap. This cannot exist with B's RangeS-S, so A waits.
4. B tries to INSERT and waits on A's RangeS-S. That is a cycle, and one session dies with error 1205.

Why 8%, and not only true duplicates? The range lock covers the whole gap up to the next existing key, not one value. During a promotion, new entitlements (access rights) for different subscribers with nearby keys share gaps.

Client retries and double taps add to it. Learn's own example: looking for a missing "Bill" locks the range from "Ben" to "Bing".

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

How to prove it: the deadlock graph shows both sessions holding RangeS-S and asking for RangeI-N on the same KEY resource.

**2. Production architectural fix**

1. **Put the safety net in the schema.** Add a unique index on `(SubscriberId, ProductCode)`. Correct data should never depend only on the isolation level.
2. **Take the right lock at the start.** Read with `UPDLOCK, HOLDLOCK`. Learn says HOLDLOCK is the same as SERIALIZABLE. This takes **RangeS-U**. Learn's table shows that two RangeS-U locks *cannot* exist together. So B waits at the check, instead of deadlocking at the insert. When A commits, B finds the row and updates it. Learn gives the same general advice for conversion deadlocks: select with `UPDLOCK`, then change. Keep the session at READ COMMITTED and put the hint only on this one table:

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

   "Update first" means the common case (the row exists) is a single statement.

3. **Or avoid range locks completely: insert first, and catch the duplicate.** Under READ COMMITTED, try the INSERT. On error 2627 or 2601 (duplicate key), run the UPDATE. The unique index makes the two racing sessions take turns. This works best when most upserts are new rows.
4. **Do not use MERGE as the "atomic (all-in-one) upsert".** Learn says HOLDLOCK on a MERGE prevents unique key errors. It also warns that MERGE can bring hard concurrency problems at scale, and you should test it well. The two-statement pattern is easier to understand.
5. **Make the caller idempotent** (safe to repeat). Give each grant a key, such as promotion plus subscriber, so a repeated request does no harm. See [Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit). Keep only these statements in the transaction, with no remote calls inside. Retry 1205 with jitter (random delay) as a last safety.
6. **Guardrails.** Alert on deadlocks per minute. Before each promotion, test with uneven keys and repeated submissions.

**3. Key trade-offs**

| Pattern | Safe | No deadlocks | Cost |
|---|---|---|---|
| IF NOT EXISTS under SERIALIZABLE | Yes | No | Today's 8% |
| Check with UPDLOCK, HOLDLOCK | Yes | For this pattern | Upserts in the same gap wait briefly |
| Insert, then catch duplicate | Yes, because of the unique index | Yes | Errors cost time when clashes are common |
| MERGE with HOLDLOCK | Yes | Usually | Harder to understand. Test heavily. |

#### Follow-up question and quick answer

> **Follow-up:** Does optimized locking in SQL Server 2025 remove this deadlock with no code changes?
>
> **Quick answer:** Do not count on it. Learn says lock hints and SERIALIZABLE are still obeyed. "Lock after qualification" is skipped when you use hints like `UPDLOCK` or `HOLDLOCK`. The range locks that cause this cycle remain. Fix the pattern, and enjoy optimized locking elsewhere.

> 🔗 **Go deeper:** [Lock modes and compatibility](#db-concurrency/h-lock-modes-and-compatibility) · [Isolation levels and the anomalies they allow](#db-concurrency/h-isolation-levels-and-the-anomalies-they-allow) · [The atomic reserve and the batched expiry](#db-concurrency/h-7-the-atomic-reserve-and-the-batched-expiry)

### Q586. RCSI breaks a check-then-insert policy number

> **Scenario.** A pension provider upgrading a 15-year-old admin app to SQL Server 2025 wants RCSI and optimized locking to end years of blocking. Some code relies on readers waiting for writers, including a check-then-insert that creates policy numbers. Do you turn them on, and how do you find what breaks first?

> **The idea:** **RCSI** lets readers see the last saved version instead of waiting. Code that relied on that wait can now produce duplicates.

#### Architectural answer

**1. Root cause / core challenge**

Under READ COMMITTED with locking, the default in SQL Server, a reader takes shared locks. It waits for any writer that has not committed. For 15 years that wait has quietly made requests take turns.

Think of `SELECT MAX(PolicyNo) + 1`, followed by an INSERT. Session B's SELECT reaches session A's unsaved row and waits. When A commits, B sees A's number and picks the next one.

RCSI removes the wait. Learn says reads then take only schema stability locks, and read the last committed version. Both sessions read the same old maximum and get the same number. You get a duplicate policy number, or a key error if there is a constraint.

Optimized locking adds a second change. In SQL Server 2025 it is off by default and needs accelerated database recovery (ADR). Its "lock after qualification" (LAQ) part works only under RCSI.

With LAQ, an `UPDATE ... WHERE` tests its filter against the latest committed version, without waiting. Learn's own example shows a different final result from the same two transactions.

Learn also warns this: apps under RCSI that depend on a strict order should use stricter isolation or hints.

So the switch is right. But the risk is in the code, not in the setting. How to find where it will hurt:

- **Before the change,** turn on the blocked process report, and record an Extended Events session for a busy week. Every SELECT that waits behind a writer today will behave differently.
- **Search the code** for:
  - `MAX(...)+1`;
  - `IF EXISTS` or `IF NOT EXISTS` followed by INSERT;
  - SELECT then UPDATE in one transaction;
  - `READPAST` queue reads;
  - triggers that check data by reading other rows.

**2. Production architectural fix**

1. **Fix the known danger first.** Every business key gets a unique constraint. Then a duplicate fails loudly and never gets in quietly. Move policy numbers to a `SEQUENCE` (a number generator). If the regulator needs numbers with no gaps, use a counter row that you update in one step. That statement takes an exclusive lock, so requests take turns under any isolation level:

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

2. **Fix the rest by type.**
   - Where code really must wait for a writer, add `READCOMMITTEDLOCK` on that table. Learn's FAQ names this hint as the way to force blocking under RCSI.
   - Use `UPDLOCK` for read-then-update, or make it one atomic (all-in-one) statement.

   Learn says these hints turn LAQ off for that table only, so use them only where needed.
3. **Turn things on in stages,** with a test period after each. Learn says each option needs no other active connections, so plan maintenance windows:
   - ADR first. Then watch the persistent version store (PVS: old row versions kept in the database). You can put it on its own filegroup.
   - RCSI next.
   - `OPTIMIZED_LOCKING = ON` last.
4. **Test what changed, not only what is fast.** Replay a recorded production workload on a copy. Run tests where two sessions hit every danger on the list at once. Check the rules that must always be true: no duplicate numbers, and balances match.
5. **Guardrails.**
   - A code review rule bans `MAX()+1` and unprotected check-then-act.
   - A nightly query looks for duplicate business keys.
   - Dashboards track PVS size, `LCK_M_S_XACT` waits, and the `lock_after_qual_stmt_abort` event.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| RCSI plus optimized locking | Readers stop blocking writers. Far fewer locks and escalations. | Hidden code behaves differently. Version store uses IO and space. |
| Hints on the risky places | Keeps the old behaviour where it matters | Loses LAQ on those tables. People forget why the hints are there. |
| SEQUENCE | No contention | Gaps after rollbacks or restarts |
| Counter row | No gaps | One busy row makes all policy issue go one at a time |
| SNAPSHOT only where code asks for it | No change for old code | Old readers still block, and LAQ needs RCSI |

#### Follow-up question and quick answer

> **Follow-up:** The month-end batch breaks after you go live. Can you go back?
>
> **Quick answer:** Yes. You can turn off both `READ_COMMITTED_SNAPSHOT` and `OPTIMIZED_LOCKING`, but each needs exclusive access to the database. Practise the rollback. Leave ADR on, because turning ADR off requires optimized locking to be off first. Data written under the new behaviour stays written. That is why the unique constraints go in first.

> 🔗 **Go deeper:** [RCSI and snapshot isolation: reading old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions) · [Optimized locking: TID locking and lock after qualification](#db-concurrency/h-optimized-locking-tid-locking-and-lock-after-qualification) · [Isolation, versioning and optimized locking settings](#db-concurrency/h-6-isolation-versioning-and-optimized-locking-settings)

### Q587. SQL job queue blocking with 40 pollers

> **Scenario.** A print and mail company uses a SQL table as its job queue. 40 workers check it every second with `SELECT TOP 1 ... ORDER BY Priority`, and blocking chains grow with each worker added. Do you fix the queue in SQL with lock hints and indexes, or move to a message broker?

> **The idea:** A table used as a queue has many workers chasing the same row. Each worker needs to claim a different row in one step.

#### Architectural answer

**1. Root cause / core challenge**

The queue works as "read, then claim". First `SELECT TOP 1 ... ORDER BY Priority`, then an `UPDATE` to mark the job as taken. Three things go wrong.

- **Everyone wants the same row.** All 40 workers race for the first job in the queue.
  - Without RCSI, each SELECT's shared locks wait behind the last worker's exclusive lock. The chain grows by one with every worker.
  - With RCSI, they all read the same job. Two of them may claim it, or the losers block on the UPDATE.
- **No index that helps.** If no index matches `ORDER BY Priority` with the "ready" filter, every poll (check for work) scans and sorts the table. It touches and locks far more than one row.
- **Two statements, one transaction.** Locks are held between the read and the claim. This also invites deadlocks.

Learn's description of the `READPAST` hint covers this case. It says READPAST exists "primarily" for work queues, so a reader skips rows that others have locked. One trap: under RCSI, a plain SELECT takes no row locks, so READPAST skips nothing.

It works together with a locking hint such as `UPDLOCK`, or on the target table of an UPDATE or DELETE.

How to prove it:

- The blocking chain shows workers waiting on KEY locks for the same index key.
- The plan for the poll shows a scan and a sort.
- Complaints of double printing match jobs that were claimed twice.

**2. Production architectural fix**

1. **Claim in one all-in-one statement.** Lock, skip and claim in a single UPDATE. Lease the job (hold it for a limited time), instead of keeping a transaction open while printing:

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

2. **The lease is the time limit after which others can see the job again.**
   - A clean-up task sets `Status = 0` again where `LeaseUntil` has passed.
   - When a job is done, delete the row, or move it to a history table in small batches.
   - After N tries, set a job to a "poison" (keeps failing) status for a person to check.
   - Printing is not safe to repeat. So the worker records the printed batch ID before it confirms. A late duplicate is then found, not printed again.
3. **Stop checking empty tables every second.** Wait longer each time nothing is found (illustrative: 1 s rising to 10 s). Keep the busy path short. Forty checks a second is nothing for an index seek.
4. **Decide about a message broker (queue service) with clear tests, not fashion:**
   - **Stay in SQL** when jobs are created in the same transaction as the order, so you do not write to two systems. Also stay when staff need to search, re-prioritise or cancel jobs with SQL, and when volume is hundreds a second, not thousands.
   - **Move to Service Bus** when consumers belong to several services, volume grows, or you want some features without building them. These are dead-lettering (a side queue for failed messages), planned retries and peek-lock (read and hold until done). Then write jobs through a transactional outbox (a table of messages to send). Note that a Service Bus queue does not sort by priority. Learn's Priority Queue pattern uses separate queues, or a topic with filtered subscriptions, each with its own consumers.
5. **Guardrails.**
   - Alert on the age of the oldest ready job, on expired leases and on the number of poison jobs.
   - Test with twice today's workers. A correct queue keeps the same delay as you add workers.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| SQL queue with hints | Same transaction as business data, can be queried, no new service | You manage leases, retries, poison jobs and polling cost. Hints are easy to break in code review. |
| Service Bus | Peek-lock, dead-letter queue (DLQ), planned delivery and scale are built in | Needs an outbox. Priority means several queues. No free queries over jobs. |
| Mix of both | SQL holds job state, Service Bus sends wake-up signals | Two systems to keep matched |

#### Follow-up question and quick answer

> **Follow-up:** For some mail runs, jobs of the same priority must finish in strict first-in order. Does READPAST break this?
>
> **Quick answer:** Yes, a little. A worker skips a locked job and takes the next one. So jobs do not finish in strict first-in, first-out (FIFO) order. If a run must stay in order, give it a sequence and claim whole runs, not single jobs. Or use Service Bus sessions keyed by run, so one consumer owns it.

> 🔗 **Go deeper:** [PeekLock: a library loan with a due date](#messaging-service-bus/h-peeklock-a-library-loan-with-a-due-date) · [Question zero: do you need a broker at all?](#messaging-choosing/h-question-zero-do-you-need-a-broker-at-all) · [Q212. Outbox relay polling a 90-million-row table](#sa-m05/h-q212-outbox-relay-polling-a-90-million-row-table)

### Q588. Partition-level lock escalation causes purge deadlocks

> **Scenario.** To stop a nightly delete job locking the whole table, a vehicle tracking team set LOCK_ESCALATION to AUTO on its partitioned trips table. Blocking fell, but deadlocks between the delete and trip inserts rose from none to 200 a night. Why did partition-level locking cause this, and what do you do instead?

> **The idea:** **Lock escalation** replaces many small locks with one large one. Several partition locks give two sessions a way to wait on each other.

#### Architectural answer

**1. Root cause / core challenge**

Lock escalation means SQL swaps many small locks for one big lock. It starts when one statement takes about 5,000 locks on one table reference, or on one partition when `LOCK_ESCALATION = AUTO`.

- With the default `TABLE` setting, the purge (delete of old data) escalated to one exclusive table lock. That blocked a lot, but almost never deadlocked. There was one resource, so everyone simply queued.
- `AUTO` escalates to the HoBT, which here means the partition. That creates several separate big locks. Now two sessions can each own one and want the other's.

Learn's locking guide says this risk clearly. HoBT locks "usually increase concurrency". But deadlocks can happen when transactions that lock different partitions each want to extend their exclusive locks to other partitions. It adds that `TABLE` level can sometimes work better.

Here is what happens:

- The purge deletes trips older than the cut-off across several old partitions, one partition at a time.
- New data mostly goes to current partitions. But vehicles that were offline upload late, and insert or close trips in older partitions.
- The purge holds a big X (exclusive) lock on partition 3 and moves on to partition 4.
- The data load already holds row locks in partition 4 and now needs a row in partition 3.

That is a cycle, so error 1205. Before, escalation needed the whole table. So it either got it, or failed and carried on with row locks.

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

- Deadlock graphs from the `system_health` session, or Azure SQL's deadlock capture, show HoBT lock resources with partition IDs on one side and KEY locks on the other.
- The `lock_escalation` Extended Event, or the escalation counts in `sys.dm_db_index_operational_stats`, match the purge times.

**2. Production architectural fix**

1. **Make sure the purge never escalates.** Delete in batches of about 2,000–4,000 rows (illustrative), each in its own short transaction. The lock limit is never reached, so the partition lock deadlock cannot form. Set `DEADLOCK_PRIORITY LOW` on the purge, so the data load survives any remaining deadlock. Retry the purge batch on 1205.
2. **Purge whole partitions, not rows.** Keeping data by trip date is exactly what partitioning is for:
   - `TRUNCATE TABLE ... WITH (PARTITIONS (n))` empties whole old partitions.
   - Or switch them out (move them by metadata only) to an archive table.
   - Both need aligned indexes (split the same way as the table) and take a short Sch-M lock (schema modification lock). Give SWITCH a `WAIT_AT_LOW_PRIORITY` clause, and run TRUNCATE with a short `LOCK_TIMEOUT`. Then neither waits in front of the data load.
   - Then merge the empty boundary (partition edge).

   This needs the partition key to match the purge key. If the table is partitioned by upload time but purged by trip start, change the key.
3. **Then set `LOCK_ESCALATION` back to `TABLE`.** Once nothing escalates, `AUTO` gives nothing. `DISABLE` only swaps this risk for more lock memory.
4. **Make the data load touch partitions in a fixed order.** Sort each late upload batch by trip date before writing. Learn's deadlock advice is to access things in the same order every time.
5. **Use optimized locking where you can.** It is always on in Azure SQL Database and optional on SQL Server 2025. Each lock is released as each row is changed. So Learn says escalation becomes far less likely. It does not remove deadlocks from opposite order.
6. **Guardrails.** Alert on deadlocks per night and on escalation events. Add a test before production that fails if any purge or backfill job has a statement that touches more rows than the batch size.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Purge in batches | Simple. No escalation, no new table changes. | Runs longer, makes more log, and needs speed control |
| TRUNCATE or SWITCH by partition | Almost instant, very little log | Needs aligned indexes and a matching partition key. A short Sch-M lock. |
| AUTO escalation | Less blocking of the whole table | A new kind of deadlock across partitions |
| DISABLE escalation | No escalation deadlocks | Pressure on lock memory. Learn says table locks are still possible. |

#### Follow-up question and quick answer

> **Follow-up:** Why not add retries to the data load and keep AUTO?
>
> **Quick answer:** Retries hide 200 failures a night and make late uploads slower. And if writes are not safe to repeat, a retried "close trip" can apply twice. Remove the cause, then keep safe retries as a backup.

> 🔗 **Go deeper:** [Lock escalation](#db-concurrency/h-lock-escalation) · [A systematic method for eliminating deadlocks](#db-concurrency/h-a-systematic-method-for-eliminating-deadlocks) · [The atomic reserve and the batched expiry](#db-concurrency/h-7-the-atomic-reserve-and-the-batched-expiry)

### Q589. Open reporting transaction grows the version store

> **Scenario.** A property website's Azure SQL database grows 600 GB in two days and nears its size limit, though row counts hardly changed. A reporting session opened a transaction on Friday and never closed it. What is growing, why can it not be cleaned up, and what safety rules do you add?

> **The idea:** Old row versions are kept while any open transaction might still need them. One forgotten session stops the clean-up.

#### Architectural answer

**1. Root cause / core challenge**

The growth is the **persistent version store (PVS)**, not your data. The PVS keeps old row versions inside the database. Accelerated database recovery (ADR) is always on in Azure SQL Database, and RCSI is on by default.

Learn says that with ADR, the version store is in your database, not in tempdb. So every UPDATE and DELETE writes an old copy of the row into the database's own data space.

Listing prices, availability flags and view counters change all day. So the row counts stay the same while old versions pile up.

A background cleaner removes versions that no running transaction could still need. The oldest running transaction sets how far the cleaner can go. Here, the oldest one is the reporting session's transaction from Friday. Learn lists these causes of a large PVS:

- long-running active transactions;
- long snapshot scans;
- long queries on secondary replicas;
- aborted (cancelled) transactions.

Learn calls the PVS large when it is far above its normal level, or near 50% of the database size.

Learn's locking guide also says that Azure SQL Database ends transactions that have not written to the log for six hours. Do not assume this will save you. Something kept this one alive.

It may be a tool that writes inside its own transaction, or a snapshot scan. The system view will tell you. Check the current docs for the exact rule.

Further effects of the growth:

- Chains of old versions get longer. So queries read more versions and use more CPU.
- If space runs out, Learn says UPDATE and DELETE fail, while reads and INSERTs still work. For a property portal, that means agents cannot edit listings.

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

1. **Reduce the harm now.** Confirm that the session, its host and its program name belong to the reporting tool. Tell the tool's owner, and then `KILL` it. Learn's fix is exactly that, "if allowed". Then:
   - Watch `persistent_version_store_size_kb` go down.
   - Use `sys.sp_persistent_version_cleanup` to start clean-up sooner.
   - Used space comes back first. Space given to the files may stay until you shrink, so check the current docs before you shrink.
   - If the database will reach its limit before clean-up ends, raise the maximum size for a while.
2. **Fix the reporting connection.**
   - The tool must not wrap reads in `BEGIN TRAN`. Use autocommit reads (each read is its own transaction).
   - Set a command timeout, and close idle connections in the tool's pool.
   - Give it its own login, so you can find and limit it.
3. **Move reporting off the primary.** Use read scale-out with `ApplicationIntent=ReadOnly`, or a replica or copy sized for reporting. Learn says long queries on secondaries can also delay clean-up. So use the same time limits there.
4. **Elastic pools.** Learn says snapshot scans can delay PVS clean-up in other databases in the same pool. Separate the databases that have long snapshot readers.
5. **Guardrails.**
   - Alert when the oldest running transaction is older than a limit, for example 15 minutes (illustrative). Learn's sample uses 900 seconds as its time limit.
   - Alert when the PVS is more than, say, 2× its normal size.
   - Alert when used space is above 80% of the maximum size.
   - Run an automatic job that kills sessions from reporting logins with transactions older than one hour, and records what it killed.
   - Add a runbook step: when size jumps but row counts do not, check the PVS first.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Kill after a time limit | PVS stays limited | A long, valid report is killed. Needs agreement and a list of exceptions. |
| Read replica for reports | Primary is separated | Replica cost. Queries on the replica can still delay clean-up. |
| Raise the maximum size | Buys time | You pay for space you will free later. It hides the cause. |
| SNAPSHOT for reports | All queries in a report see the same data | Holds old versions for the whole transaction, so keep them short |

#### Follow-up question and quick answer

> **Follow-up:** Would turning RCSI off have stopped this from happening?
>
> **Quick answer:** Not reliably. ADR is always on in Azure SQL Database, so the PVS also supports rollback and recovery. Any long open transaction stops clean-up. Turning RCSI off would bring back reader-writer blocking for every user, only to protect against one badly behaved tool. Limit the tool, not the engine.

> 🔗 **Go deeper:** [RCSI and snapshot isolation: reading old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions) · [Log health: usage, VLFs and what blocks reuse](#db-storage-internals/h-7-log-health-usage-vlfs-and-what-blocks-reuse) · [Q460. Anti-cheat call inside a transaction drains the pool](#sa-m10/h-q460-anti-cheat-call-inside-a-transaction-drains-the-pool)

### Q590. New index breaks the monthly partition switch

> **Scenario.** A card company's monthly job moves (switches) the oldest partition of a 6 TB transaction table into an archive table. This month the switch failed, and the backup DELETE blocked card approvals for nine hours. A new index was added that sprint. What broke the switch, and how do you make the monthly rolling job reliable?

> **The idea:** A **partition switch** only changes metadata, so both sides must match in shape. A new index that doesn't match breaks it.

#### Architectural answer

**1. Root cause / core challenge**

`ALTER TABLE ... SWITCH` moves a partition from one table to another. It changes only metadata (data about the tables), so it works only when source and target have the same shape.

Learn says the engine can switch quickly "when a table and its nonclustered indexes are in alignment". Aligned means the index is split the same way as its table. Older SWITCH requirements on Learn (written in the SQL Server 2008 R2 era; check the current docs) add more:

- The same columns and clustered index on both sides, on the same filegroup.
- Every non-clustered index on the target is defined the same way on the source, and every index is aligned with its table.
- CHECK constraints that are compatible.

The sprint's new index most likely broke one of these in one of two ways:

1. **Not aligned.** A unique index on, say, `AuthorisationRef` cannot be partitioned without adding the partition column. Learn says a unique partitioned index must contain it. So the developer built it on PRIMARY. That leaves the table with a non-aligned index, and every SWITCH fails. `TRUNCATE ... WITH PARTITIONS` also needs aligned indexes, so that backup option is closed too.
2. **Schema drift** (the two tables became different). The index was aligned, but it reached the archive table with different keys, or not at all.

The backup step did the real damage. A `DELETE` of a whole month of rows, with no limit, escalates to an exclusive lock on the whole table. That is because `TABLE` is the default escalation.

Card approval inserts then wait behind it, while the log grows very large. The developer did nothing wrong. The pipeline never checked what the monthly job needs.

How to prove it: the job's error names the index. Also, `sys.indexes` joined to `sys.data_spaces` shows any index that is on a filegroup instead of the partition scheme (the rule that places partitions).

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

1. **Reduce the harm.** Kill the DELETE and let its rollback finish. Rebuild the index on the partition scheme, then try the switch again at a quiet time. `AuthorisationRef` may need to be unique across the whole table. If so, use a small non-partitioned look-up table written in the same transaction, or a key that is unique by the way it is built. Never keep a non-aligned index on a sliding window table (new partition added, oldest removed).
2. **Generate the archive table as a twin.** Build its table definition (DDL) from the source's metadata, or keep it in the same migration as the live table. Then an index change goes to both or to neither.
3. **Add a check in CI and deployment.** Fail the build if any index on a partitioned table is not on the table's partition scheme. Also fail it if the source and archive tables have different indexes or constraints.
4. **Make the job stronger:**
   - **Check before starting.** Compare the shapes, confirm that the target is empty and on the same filegroup, and check the CHECK constraint.
   - **Switch with a limited wait.** Use `WAIT_AT_LOW_PRIORITY (MAX_DURATION = 5 MINUTES, ABORT_AFTER_WAIT = SELF)`. SWITCH needs a Sch-M (schema modification) lock on both tables. SELF means the switch gives up instead of blocking card approvals.
   - **Then move the window.** MERGE the old boundary and SPLIT the next one while those partitions are empty, so no data moves.
   - **No backup DELETE.** If it fails, alert a person. If rows must go urgently, delete in batches of a few thousand rows per transaction, at a controlled speed, outside busy hours.
5. **Guardrails.** Practise the switch on a staging copy. Alert two days early if the pre-check fails. Keep track of empty future partitions, so SPLIT never moves data.

```sql
-- Shape only — check the current docs.
ALTER TABLE dbo.CardTxn SWITCH PARTITION 1 TO dbo.CardTxnArchive
WITH (WAIT_AT_LOW_PRIORITY (MAX_DURATION = 5 MINUTES, ABORT_AFTER_WAIT = SELF));
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Strict alignment rule | An index never blocks SWITCH or TRUNCATE | Keys unique across the table need another method |
| ABORT_AFTER_WAIT = SELF | Never blocks card approvals | The job may need several tries |
| ABORT_AFTER_WAIT = BLOCKERS | Always finishes | Kills card approvals that are running. Wrong for a card issuer. |
| No backup DELETE | The damage is limited | Removal of old data may be a day late. Agree this with compliance. |

#### Follow-up question and quick answer

> **Follow-up:** Compliance says people must be able to query archived transactions for seven years. Does switching partitions out break that?
>
> **Quick answer:** No. The archive table is still a table. Keep it partitioned by month with the same scheme, and switch into it, not into a heap. Then old months can later move to cheaper storage, or be removed with `TRUNCATE ... WITH PARTITIONS`. Give investigators a view over both the live and archive tables.

> 🔗 **Go deeper:** [Online index operations in SQL Server and Azure SQL](#db-schema-migrations/h-online-index-operations-in-sql-server-and-azure-sql) · [Lock timeouts: the one setting that would have saved five minutes](#db-schema-migrations/h-lock-timeouts-the-one-setting-that-would-have-saved-five-minutes) · [Lock escalation](#db-concurrency/h-lock-escalation)

### Q591. Date partitioning that slowed customer queries

> **Scenario.** A shop partitioned its 2 TB orders table by order date to speed queries, and its customer history API became three times slower. Most queries filter by customer ID, and the primary key had to include the date. Was partitioning the wrong tool? What would you have done instead?

> **The idea:** **Partitioning** mainly helps you manage large tables. Queries only gain when they filter on the partitioning column.

#### Architectural answer

**1. Root cause / core challenge**

Yes, for the goal you gave, it was the wrong tool. Learn says partitioning mostly helps you manage data. You can switch parts in and out.

You can rebuild, compress and empty one partition at a time. Lock escalation can work at partition level. It says partitioning only *might* make queries faster, and only for queries that let SQL skip partitions.

This is called **partition elimination**, and it needs a filter on the partitioning column.

The customer history API filters on `CustomerId`, not `OrderDate`. Non-clustered indexes on a partitioned table are aligned by default, so there is one index tree (B-tree) per partition. So one seek on `CustomerId = @c` becomes one seek in every partition, then a merge.

Learn says it clearly. A single-row seek or small range scan without the partitioning column "will need to perform as many seeks or scans as there are partitions". So partitioning "rarely improves performance in OLTP systems" (live transaction systems).

`TOP`, `MIN` and `MAX` on other columns must also check every partition. With, say, 36 monthly partitions (illustrative), a 3x slowdown is about what you would expect.

The wider key is the second cost. A unique clustered index must include the partitioning column. So `(OrderId)` became `(OrderId, OrderDate)`. Now nothing enforces that `OrderId` alone is unique. Foreign keys must carry the date, and every non-clustered index row got wider.

How to prove it:

- In the actual plan of the top customer query, compare the number of partitions read, before and after.
- `SET STATISTICS IO ON` shows logical reads (pages read) growing with the number of partitions.
- Query Store's duration and reads for that query ID, before and after the date of the change.

**2. Production architectural fix**

1. **Ask what partitioning was for.** Maybe nobody needs to archive by date, switch partitions out or move old data to cheaper storage. Then undo it.
   - Rebuild the clustered index without partitioning, with `CREATE ... WITH (DROP_EXISTING = ON, ONLINE = ON)`.
   - Bring back a narrow `(OrderId)` primary key, and an index on `(CustomerId, OrderDate DESC) INCLUDE (...)`.

   On 2 TB, the time grows with the data size. Run it at a quiet time, and check whether your statement can be `RESUMABLE` (check the current docs).
2. **If you do need the sliding window, keep partitioning, but design for both kinds of work:**
   - Make the API pass a date range. "Last 24 months" lets the optimiser skip partitions.
   - Use fewer, bigger partitions (yearly, not monthly). Then queries that cannot skip any do fewer seeks.
   - Keep `OrderId` unique with a **non-aligned** unique non-clustered index. Learn names exactly this case as a reason for one.
3. **Know what a non-aligned index costs.** A partition switch needs the table and its indexes aligned. So before every switch, you must drop or disable the non-aligned index, then rebuild it. Choose one design for each table and write it down.
4. **On Azure SQL Database,** every partition is on `PRIMARY`, the only filegroup provided. So you cannot put old data on other filegroups or restore one part at a time. This removes two classic reasons to partition.
5. **Guardrail.** No partitioning change goes out without a review of the top 20 Query Store queries and their filters. If most do not filter on the partitioning column, stop.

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
| Remove partitions, add good indexes | One seek per customer query, narrow key | A 2 TB rebuild. Archiving becomes deletes in batches. |
| Partitioned, aligned indexes only | Instant switch-out, maintenance per partition | Seeks are multiplied by the number of partitions |
| Partitioned plus non-aligned index | Fast customer seeks, unique OrderId | Drop or disable the index before every switch |
| Bigger partitions | Fewer seeks per query | Bigger pieces to switch and rebuild |

Choose partitioning when the main problem is moving or looking after data by date. Choose indexes when the problem is finding rows.

#### Follow-up question and quick answer

> **Follow-up:** Could you partition by customer ID instead, so that the API can skip partitions?
>
> **Quick answer:** Customer queries would skip partitions, but you would lose the date sliding window. Spreading customer IDs evenly, like a hash, also makes range boundaries awkward and likely to be uneven. If separating customers matters that much, that is a sharding (splitting across databases) question, not a partitioning one. A good index on `CustomerId` already gives one seek.

> 🔗 **Go deeper:** [Q31. How and when do you partition a 2-billion-row table?](#db-interview-tier2/h-q31-how-and-when-do-you-partition-a-2-billion-row-table) · [Composite column order: what an index can seek on](#db-indexing/h-composite-column-order-what-an-index-can-seek-on) · [Partitioning: vertical vs horizontal](#sd-replication-sharding/h-partitioning-vertical-vs-horizontal)

## Always On, failover groups, SQL Managed Instance and data-tier compliance (Q592–Q600)

These cases are about staying up after a failure and keeping data safe. They cover replicas, failover, data location and proof against tampering.

### Q592. Witness in the primary site loses quorum

> **Scenario.** A building society runs a two-node Always On availability group across two data centres, with a file share witness (tie-break vote) in the main site. A power failure there takes the whole cluster offline, and the healthy recovery copy will not take over. Why not, and how do you redesign voting and failover?

> **The idea:** A cluster stays up only while more than half its voters can be reached. Where you put the votes decides which failure you survive.

#### Architectural answer

**1. Root cause / core challenge**

A cluster decides by vote. Quorum means enough votes are present, more than half. This cluster has three votes: node A, node B and the file share witness (a third voter).

Two of them, node A and the witness, are in the primary data centre. When that site loses power, node B has one vote out of three, which is not more than half.

Learn is clear. If the quorum vote fails, the WSFC (Windows Server Failover Clustering) cluster is taken offline as a safety step. Every SQL Server instance registered with it stops, and a person must bring it back.

Dynamic quorum does not help. It changes the votes as nodes leave one at a time. But Learn says it cannot survive losing most voting members *at the same moment*. A power cut at a site does exactly that.

There is a second problem. A DR (disaster recovery) replica in another data centre almost always uses asynchronous commit (the primary does not wait for it). So even with quorum, it would never fail over automatically.

And Learn says the only time you cannot force failover is when the cluster has no quorum. Recovery takes two manual steps, in order:

1. force quorum;
2. force the availability group over to node B, with possible data loss.

Nobody had practised either one.

Learn's own advice says a file share witness should be physically separate from the cluster sites.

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

- Read the cluster log and the System event log for the steps that lost quorum.
- `Get-ClusterNode` shows NodeWeight and DynamicWeight. `sys.dm_hadr_cluster` and `sys.dm_hadr_cluster_members` show the quorum state from SQL Server.

**2. Production architectural fix**

1. **Recover now, in this order.**
   - Fence off (cut off) the primary site, so no client can reach node A. Learn warns of split brain (two primaries at once) if you do not.
   - Force quorum on node B: `Start-ClusterNode -FixQuorum` (or `net start clussvc /forcequorum`). Then set its NodeWeight to 1.
   - Run `ALTER AVAILABILITY GROUP ... FORCE_FAILOVER_ALLOW_DATA_LOSS` on node B.
2. **When the primary site comes back.** Its databases return as `SUSPENDED` (paused) secondaries. Before you resume them, take a database snapshot (frozen copy) on node A. It holds the transactions node B never received, so you can compare and recover them. Paused secondaries also stop the new primary's log from being cleared, so do not leave them for days. When node A is `SYNCHRONIZED`, do a planned failover back.
3. **Move the witness to a third, separate place.** A cloud witness in Azure Storage is supported for clusters stretched over several sites and for SQL Server Always On. It needs a Standard general-purpose v2 account and outbound HTTPS on port 443 from every node. Now losing either site costs one vote of three, and the other side keeps quorum.
4. **Decide clearly who may fail over.** With asynchronous commit, a failover to another site may lose data. So it is a business decision: keep it manual, scripted and practised. For automatic failover inside one site, add a second synchronous replica (the primary waits for it) in the primary site. Learn then advises no votes for DR site nodes. Then forced quorum is the planned path when a whole site is lost.
5. **Guardrails.** Run `Test-Cluster` quorum checks after every change to the set-up. Alert when the witness is offline. Practise losing a site twice a year.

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

- **Cloud witness:** cheap, with no third data centre needed. But it depends on internet or private network access to Azure Storage, and on a storage access key that you must change regularly.
- **Synchronous commit to DR:** no data loss on failover, but every commit pays the trip between data centres and back.
- **DR nodes with no vote:** a failure at the DR site cannot take down a healthy primary. But losing a whole site always needs forced quorum.
- **Forced quorum:** fast recovery, but a risk of split brain if the old site rejoins without being fenced off.

#### Follow-up question and quick answer

> **Follow-up:** The network link between the two data centres fails, but both sites keep running. What happens with a cloud witness?
>
> **Quick answer:** Both nodes race to claim the deciding vote through the witness blob (file in Azure Storage). The node that reaches it has two of three votes and keeps running. The other loses quorum and stops its cluster resources. Exactly one primary survives, which is the whole purpose of the witness.

> 🔗 **Go deeper:** [Failover and split brain, in brief](#sd-replication-sharding/h-failover-and-split-brain-in-brief) · [Q246. Quorum placement for a two-region lock cluster](#sa-m05/h-q246-quorum-placement-for-a-two-region-lock-cluster) · [Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button)

### Q593. Logins and jobs lost after AG failover

> **Scenario.** After an availability group failover, a car insurance comparison site's API cannot log in, and its SQL Agent jobs stop. The on-call person restores service by giving the app login full admin (sysadmin) on every replica. An auditor finds it a month later. What was never copied? How do contained availability groups and least privilege fix both?

> **The idea:** An **availability group** copies databases, not server-level objects such as logins and jobs. You must keep those in step yourself.

#### Architectural answer

**1. Root cause / core challenge**

An availability group (AG) copies your databases and nothing else. Logins, server-level permissions, linked servers and credentials are kept in `master`. SQL Agent jobs, schedules and proxies are kept in `msdb`.

Learn says you must create logins and jobs again on every server that hosts a replica. It also links to a longer list of server settings that do not travel.

- **Login failures.** The app uses SQL authentication. On the new primary, its login either did not exist, or existed with a different SID (the login's internal ID). The database user still has the old SID, so it is *orphaned* (not linked to any login). Domain accounts do not have this problem, because their SID is the same on every machine.
- **Jobs stopped.** They existed only in the old primary's `msdb`, or they ran without checking whether this replica was the primary.

Why did sysadmin "fix" it? A member of sysadmin connects to every database as `dbo` (database owner). So the broken link between user and login no longer matters. The app now had full control of the server, including the power to change auditing. The grant raised no alert for a month.

How to prove it:

- Compare `sys.server_principals.sid` on each replica with `sys.database_principals.sid` in the availability database.
- `sys.server_role_members` lists who has sysadmin.
- The error log shows the login failures at the time of the failover.

**2. Production architectural fix**

1. **Fix the link, then remove sysadmin (in the same change).** Create the login on every replica with the *same SID* as on the primary. Or link the user again with `ALTER USER ... WITH LOGIN`. Then remove the app login from sysadmin. Change the app's password if it was shared during the incident.
2. **Use a contained availability group (SQL Server 2022 and later).** It has its own `master` and `msdb`, named after the group (for example `AgQuotes_master`). Logins, users, permissions and Agent jobs created through the **listener** (the group's shared connection name) are copied with the group. Its jobs run only on the primary. Check these points before you commit:
   - Apps must connect through the listener, or to a database in the group. If they connect to the server name, they use the server's own `master` again.
   - Learn says a contained AG is **not a security boundary**. It keeps settings the same. It does not separate users.
   - You must create server audits inside each contained AG. TDE (transparent data encryption) needs its keys in the contained `master`.
   - No form of SQL Server replication is supported. Nor are SSIS packages or maintenance plans.
   - Learn does not say clearly how linked servers behave. Test yours through the listener, or script them to each replica.
3. **If you cannot move yet.** Use contained database users (no server login), or domain identities (or Microsoft Entra, where your SQL Server version supports it). Then no SQL login SID can differ. Script the jobs to every replica with a check for the primary (below).
4. **Least privilege (only the rights needed).** The app login gets a database user in a custom role with `EXECUTE` on its schema. At most, give `db_datareader` plus `db_datawriter`. It gets no server roles. The on-call engineer gets a break-glass (emergency) account for a limited time, not one-off grants.
5. **Guardrails.**
   - A server audit with `SERVER_ROLE_MEMBER_CHANGE_GROUP` sends events to your SIEM (security monitoring system) and alerts on any sysadmin change.
   - A nightly job compares logins, SIDs and jobs across replicas.
   - The test after failover logs in *as the app* and checks that the important jobs exist.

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
| Contained AG | Logins and jobs fail over with the group | Must use the listener, no replication or SSIS, audits for each AG, work to move |
| Scripts with the same SID | Works on any version | Replicas drift apart between runs. It is a process, not a promise. |
| Contained database users | No server login to keep matched | Works only inside the database. Cannot own Agent jobs. |
| App role with least rights | Damage stays small | Grants need review when the app gains features |

#### Follow-up question and quick answer

> **Follow-up:** The same system also runs on Azure SQL Managed Instance in a failover group. Does it have the same problem?
>
> **Quick answer:** Yes. Learn says system databases are not copied in a Managed Instance (MI) failover group. It shows how to create logins on the secondary with the same SID. You must keep Agent jobs matched too. Microsoft Entra identities avoid the SID problem, but jobs still need a sync process.

> 🔗 **Go deeper:** [Least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius) · [Azure SQL: contained users for each identity](#sec-managed-identity/h-2-azure-sql-contained-users-for-each-identity)

### Q594. Half-size geo-secondary throttles the primary

> **Scenario.** To save money, a taxi company made its failover group's second-region copy half the size of the main one. Each night, index maintenance slows writes on the main database, and copy lag reaches 20 minutes. Why can a smaller copy slow the main one, and how do you size and schedule for disaster recovery?

> **The idea:** A secondary must replay every change the primary makes. If it's too small to keep up, delay grows and can slow the primary.

#### Architectural answer

**1. Root cause / core challenge**

Failover groups are built on active geo-replication (a live copy in another region). It sends the primary's transaction log to the geo-secondary asynchronously (without waiting). The geo-secondary must replay (redo) every record.

Redo is real work: CPU, data IO and log writes on the secondary. Index rebuilds are fully logged, online or offline. So the nightly maintenance is the biggest burst of log in the day.

A secondary with half the compute cannot replay it as fast as the primary makes it.

Learn describes what happens next. A geo-secondary with a smaller compute size "might not be able to keep up". To protect it, geo-replication **slows (throttles) the primary's log rate**. The wait type is `HADR_THROTTLE_LOG_RATE_MISMATCHED_SLO`. Learn calls it geo-replication feedback control. So the cheaper secondary makes the primary's writes slow.

Whatever the slowing does not absorb shows up as lag (the copy being behind). With 20 minutes of lag, a forced failover at that moment loses up to 20 minutes of rides and payments.

The bigger risk comes after a failover. The new primary has half the capacity. Learn warns that making it bigger then takes time, and ends with another short failover.

Learn also lists this as a known limit: after an unplanned failover, you may not be able to resize a geo-secondary while the old primary is down.

How to prove it:

- In the maintenance window, `HADR_THROTTLE_LOG_RATE_MISMATCHED_SLO` grows in `sys.dm_os_wait_stats` and `sys.dm_exec_requests` on the primary.
- `sys.dm_db_resource_stats.avg_log_write_percent` peaks on the primary.
- `replication_lag_sec` in `sys.dm_geo_replication_link_status` rises with it.
- On the secondary, `sys.dm_database_replica_states` shows `redo_queue_size` and `secondary_lag_seconds` growing.

**2. Production architectural fix**

1. **Reduce the harm tonight.** If the running rebuild was started as resumable, pause it (`ALTER INDEX ... PAUSE`) and let the lag clear. Make the **secondary bigger first**, and leave the primary alone. Learn's order for scaling up is secondary first, primary second.
2. **Size for the peak log rate, not average CPU.** Learn requires the same service tier on both sides. It strongly recommends the same compute tier, compute size and backup storage redundancy. Its rule for any exception: a P6 primary (1,000 DTU) holding 50% log IO needs at least a P4 (500 DTU) secondary. Apply this to the maintenance window, which is the peak. If it shows half is not enough, then it is not.
3. **Save money the supported way.** If the secondary serves no reads, mark it as a **standby replica**. This lowers licence costs while keeping full compute. This is what the team really wanted.
4. **Make maintenance produce less log at once.**
   - Rebuild only where page density or measured scan cost justifies it. Many nightly rebuilds gain nothing.
   - Use `RESUMABLE = ON` with `MAX_DURATION`, so each night does a limited piece. Resumable operations avoid one huge transaction, so the log can be cleared as they go.
   - Lower `MAXDOP` (threads) on the rebuild to make log more slowly.
   - Run it at the quietest time. Learn's redo advice says to avoid large rebuilds at peak, because Sch-M locks can block redo on the secondary.
   - Think about `ELEVATE_RESUMABLE`, so nobody starts an offline, non-resumable rebuild by mistake.
5. **Guardrails.** Alert when `replication_lag_sec` goes over your RPO (recovery point objective: how much data you may lose). Alert on any `HADR_THROTTLE_LOG_RATE_MISMATCHED_SLO` wait. Run a planned failover every quarter under real load, to prove the secondary can carry production.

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
| Secondary of equal size | No slowing, safe capacity after failover | Full compute cost in two regions |
| Equal size, marked as standby | Same safety, lower licence cost | The secondary cannot serve reads |
| Smaller secondary | Lower bill | Slower writes, lag that uses up the RPO, too small after failover |
| Resumable maintenance in pieces | Limited bursts of log | Indexes take several nights. A paused rebuild slows data changes. |

Managed Instance has the same rule: Learn says the primary and secondary set-up should match.

#### Follow-up question and quick answer

> **Follow-up:** Could you just turn off index maintenance completely?
>
> **Quick answer:** For many transaction tables on SSD storage, mostly yes. Fragmentation matters less than how full pages are and how fresh statistics are. Updating statistics makes little log. Keep targeted rebuilds for indexes where you can show emptier pages or a measured scan cost, and do them in pieces.

> 🔗 **Go deeper:** [Azure SQL failover groups](#sd-multi-region/h-azure-sql-failover-groups) · [6. Building indexes online, resumably](#db-indexing/h-6-building-indexes-online-resumably) · [7. Log health: usage, VLFs and what blocks reuse](#db-storage-internals/h-7-log-health-usage-vlfs-and-what-blocks-reuse)

### Q595. Customer-managed failover for a 15-minute RTO

> **Scenario.** A wealth platform's failover group lets Microsoft decide when to fail over, after a one-hour wait. Its regulator expects recovery in 15 minutes (RTO) and almost no data loss. Do you switch to your own failover control? How do you design the decision, the data loss risk of forced failover and the drill?

> **The idea:** Your recovery target must fit the failover process you use. Automatic waiting periods and unclear decisions can use up the whole time.

#### Architectural answer

**1. Root cause / core challenge**

Yes, switch. RTO (recovery time objective) is how fast you must be back. The current policy cannot meet 15 minutes, because of how it is designed:

- **The waiting time alone breaks the RTO.** Learn says the grace period (waiting time before automatic failover) cannot be set below one hour. So a Microsoft-managed failover cannot even start within 15 minutes.
- **It may never start for you.** Microsoft starts it only for a large regional outage that affects many databases. It then fails over *all* failover groups in the region with that policy. The actual time "can vary significantly".
- **Learn advises against depending on it.** It calls customer managed "(recommended)" and says not to rely on Microsoft-managed failover. It also says that to use it, you must accept "an unknown amount of data loss".

With customer managed (`Manual` in the CLI, and the CLI default), you start the failover yourself. Learn gives a database RTO that is typically under 60 seconds. The rest of the application is your job: DNS, compute, secrets and other services it depends on.

"Near-zero data loss" is the harder half. Geo-replication is asynchronous (the primary does not wait). So a forced failover loses whatever had not been saved on the secondary.

Learn gives the RPO (how much data can be lost) as "equal to or greater than 0". You cannot promise zero for every write. You can measure the risk all the time, and protect the transactions that matter.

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

1. **Change the policy:** `az sql failover-group update --failover-policy Manual`. It is only a setting change, and no data moves.
2. **Plan how to spend the 15 minutes** (illustrative): detection 5, decision 3, database failover 2, application switch and checks 5. Measure each step in practice drills.
3. **Make the decision automatic to follow.**
   - Run health checks from the *secondary* region. A runbook hosted in the failed region dies with it. That is the trap in [Q187](#sa-m04/h-q187-primary-region-outage-freezes-the-management-plane).
   - Send `replication_lag_sec` every few seconds to a store outside the primary region. Then the last known lag *is* your estimate of data loss.
   - Approve in advance that the on-call lead may force failover when lag is within the limit. Above the limit, a named manager decides within a fixed time.
4. **Run it with one command.** `az sql failover-group set-primary --try-planned-before-forced-failover` first tries a failover with no data loss, and forces only if that fails. The plain `--allow-data-loss` flag goes straight to forced.
5. **Make the possible loss smaller.**
   - Make the secondary the same size (see Q594).
   - Alert on lag.
   - For commits that move money, call `sp_wait_for_database_copy_sync` after the commit. It waits until the transaction is saved on the secondary. This adds delay, so use it only for those writes.
   - Make writes safe to repeat, and able to be replayed from their sources, such as custodian files and payment-rail (payment network) events. Then you can rebuild the lost period.
6. **Fail over the whole application.**
   - Apps use the read-write listener, whose DNS TTL (cache time) is 30 seconds. Clients must drop pooled connections and look up the name again. See [Q178](#sa-m04/h-q178-clients-ignore-a-30-second-ttl-during-failover).
   - Compute, Key Vault, messaging and identity must already be running in the secondary region.
7. **Practise and keep proof.** Run **planned failovers in production** every quarter. Learn names them as the way to run DR (disaster recovery) drills without data loss, and recommends planned over forced for drills. Record the measured recovery time, the lag at the switch, and the activity log entries. The regulator reviews this pack.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Customer managed | Meets a 15-minute RTO, and you choose what fails over | You own detection, the decision and 24x7 cover |
| Microsoft managed | No on-call decision | Recovery takes an hour or more, covers the whole region, unknown data loss |
| Waiting for sync on key commits | Almost no loss for those writes | Delay between regions on each one |
| Try planned, then forced | No data loss when the primary still answers | Takes longer when the primary is half working |

Zone redundancy handles the failure of one zone, with an RPO of 0 in Learn's table. Keep region failover for real region-wide events.

#### Follow-up question and quick answer

> **Follow-up:** After a forced failover, the old primary comes back. What happens to the transactions that were never copied?
>
> **Quick answer:** Learn says the old primary reconnects by itself as the new secondary, and is copied again from the current primary. So those transactions are gone from the database. Recover them from the sources: the outbox, payment-rail and custodian records for the lost period. You find that period from the last `replication_lag_sec` you sent. Then replay them safely.

> 🔗 **Go deeper:** [RPO and RTO: the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) · [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days) · [A region-evacuation runbook (outline)](#sd-multi-region/h-a-region-evacuation-runbook-outline)

### Q596. Managed Instance link as the first DR step

> **Scenario.** A drug distributor's plan to move SQL Server 2025 to SQL Managed Instance relied on the retired Azure DMS (classic). It now wants Managed Instance as its recovery site first. Do you use the CU9 preview that extends an availability group to SQL MI, or the established Managed Instance link, and why?

> **The idea:** Check that the tool in your plan still exists, and whether a feature is preview or established. Then choose the supported path.

#### Architectural answer

**1. Root cause / core challenge**

Two ideas in the plan are out of date.

- **The tool is gone.** Azure DMS (classic) stopped supporting SQL Server moves on 15 March 2026. So the migration plan has no tool to do the work.
- **There is no separate "CU9 preview" to choose.** On Learn, extending an availability group to MI *is* the Managed Instance link. This is a live copy link from SQL Server to MI. It runs in **multiple-database link mode**.

It was in preview from September 2026 and became GA (generally available) in November 2026. Learn lists **SQL Server 2025 CU11** (or 2022 CU28) as the lowest build, on Enterprise or Developer edition only. CU means cumulative update.

I can find no CU9 build or CU9 preview for this on Learn. So the real choice is between the link's two GA modes, not between a preview and a proven product.

Both modes build a distributed availability group (a link between two groups) between SQL Server and MI. These limits really decide the DR (disaster recovery) design:

- **Failing back needs matching engines.** Two-way DR between SQL Server 2025 and MI needs MI on the **SQL Server 2025 update policy**. On Always-up-to-date you can fail over to MI, but you can never copy back or fail back.
- **Only user databases travel.** Logins, Agent jobs and server-level objects are not copied. There is no listener (shared connection name) either. So after a failover you change the connection strings yourself.
- **Limits on the MI side.** An MI with a link cannot also be in a failover group. Databases with several log files, or with FILESTREAM, cannot be linked.

To see where you stand, check the build and edition on every replica (code below). Also check the target MI's update policy before you do the first copy (seeding).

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

1. **Choose the mode for each availability group.**
   - The databases may already be in multi-database AGs (availability groups) on Enterprise, and every replica can run CU11 or later. Then use **multiple-database mode**: one link per AG, with no splitting.
   - If not, use **single-database mode**: one link per database. It works from SQL Server 2025 RTM (the first release) and on Standard edition.
   - One SQL Server instance cannot use both modes.
2. **Set up MI for DR, not for convenience.**
   - Set the SQL Server 2025 update policy. Choose Business Critical if any database uses In-Memory OLTP.
   - Check capacity: 100 databases per General Purpose or Business Critical instance, 500 on Next-gen General Purpose.
   - Turn on **Hybrid failover rights**, so the passive replica has no SQL licence charge.
3. **Prepare the connections.** You need private network access to the MI subnet, certificate trust, and TDE (encryption) keys moved to Key Vault before linking. Learn recommends trace flag 12381 during the first copy, so log clearing does not break it.
4. **Copy what the link does not.** Script logins, Agent jobs, credentials and linked servers into MI from the same pipeline that deploys SQL Server. Then the DR site does not drift apart.
5. **Write the runbook and practise it.** Use planned failover (no data loss) for drills, and forced failover for disasters. Point a DNS alias (a name you own) at the new server, fail back online, and record the recovery time you reach each quarter.
6. **Use the same link for the migration.** It is also the migration path with the least downtime. You switch over with a failover that breaks the link.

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
| Single-database mode | Any edition, any 2025 build, control per database | Many links to run and watch |
| 2025 update policy on MI | Two-way DR and failback | New engine features arrive later than on Always-up-to-date |
| Always-up-to-date MI | Newest features | One direction only, so it is a migration target, not a DR site |

For a regulated distributor, choose GA modes with a tested way back over anything that only goes forward.

#### Follow-up question and quick answer

> **Follow-up:** After the final switch, the business wants disaster recovery between two Managed Instances in a second region. Can you keep the link and add a failover group?
>
> **Quick answer:** No. Learn says an MI with a link cannot join a failover group, and the other way round. Remove the link after the cut-over, create the failover group, and run the drill again. The listener and the failover behaviour change.

> 🔗 **Go deeper:** [Choosing the target: Hyperscale or Managed Instance?](#db-cloud-migrations/h-choosing-the-target-hyperscale-or-managed-instance) · [Instant rollback with reverse replication](#db-cloud-migrations/h-step-7-instant-rollback-with-reverse-replication) · [Failover and failback runbooks](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button)

### Q597. TRUSTWORTHY turns db owner into sysadmin

> **Scenario.** A housing association moved its rent system to SQL Managed Instance. The supplier insisted on TRUSTWORTHY ON and a database owned by sa. A security tester with only db_owner on that database becomes full server admin. How did they gain these rights, and how do you meet the supplier's needs without this?

> **The idea:** Trusting a database lets its code use its owner's rights. If the owner is a server admin, a database user can become one.

#### Architectural answer

**1. Root cause / core challenge**

TRUSTWORTHY is a database setting that tells the server to trust code from that database. Learn's page states the risk exactly. When the setting is ON *and* the database owner is in **sysadmin**, a member of **db_owner** can raise their rights to sysadmin. Both conditions are needed, and the vendor asked for both.

Here is how it works, at the level a defender needs:

- **db_owner can act as dbo.** A db_owner can impersonate (act as) any user in the database, including **dbo**. dbo maps to the owner's login, here sa (the built-in admin).
- **Normally that stays inside the database.** Impersonation at database level (`EXECUTE AS USER`, or a module marked `EXECUTE AS`) stops at the database edge. This is because the server does not trust the database to say who someone is (as an *authenticator*).
- **TRUSTWORTHY ON removes that wall.** The server now trusts the database's authenticator. That is dbo, which is sa. So code running as dbo has sa's server rights, including changing who is in server roles.

The tester broke nothing. The settings made db_owner equal to sysadmin. Learn advises: keep TRUSTWORTHY OFF, use separate database owners that are not sysadmin, and "confer trust selectively" (give trust only where needed).

How to prove it, and how far it went:

- Run Learn's query that lists databases with `is_trustworthy_on = 1` whose owner is in sysadmin. List every member of db_owner.
- In MI server auditing (blob or Log Analytics), search for server role membership changes and new logins since the migration.

**2. Production architectural fix**

1. **Contain the risk now.**
   - Compare the sysadmin members with an approved list.
   - In a change window, set TRUSTWORTHY OFF. Give ownership to a special login that is disabled and has few rights.
   - Test the vendor's functions in staging first. Whatever breaks is exactly what depended on the setting.
2. **Find what really needs trust.** It is usually one of three things:
   - CLR assemblies.
   - Access across databases, for example to an archive or reporting database.
   - A few procedures that need a server-level permission.

   List `sys.assemblies`, modules with `EXECUTE AS`, and references across databases.
3. **Replace the wide trust with module signing** (signing code with a certificate).
   - Sign each procedure that needs extra rights with a certificate.
   - Create a user from that certificate in the *target* database. For a server permission, create a login from it in `master`. Grant only the permission needed.
   - Learn describes signing as the way "to avoid enabling the `TRUSTWORTHY` database setting". Unlike `EXECUTE AS`, it adds permissions without changing who the caller is. So the audit still shows the real user.
   - Any `ALTER` removes the signature, so sign again in the deployment pipeline.
4. **Sign the CLR code too.** Under `clr strict security`, Learn recommends signing assemblies with a certificate whose login has `UNSAFE ASSEMBLY`, instead of using TRUSTWORTHY. That page is written for SQL Server. So confirm how MI behaves with your assemblies.
5. **Remove db_owner from people and apps.** The app's Entra identity gets a role with `EXECUTE` on its schemas. The vendor's support access is switched on through PIM for a limited time.
6. **Guardrails.**
   - A contract clause that forbids sa ownership and TRUSTWORTHY.
   - A weekly run of the query above.
   - An alert on server role changes in the audit stream.
   - A Defender for SQL vulnerability assessment baseline (agreed starting state).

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

- **Signing needs care at every release.** Every procedure change needs a new signature, and someone must guard the private key. That is better than damage with no limit.
- **Narrow grants mean more objects.** Each certificate user is one more identity to review, but each has only one job.
- **Friction with the vendor.** The support contract may say "unsupported" for a while. Ask for their list of needed permissions in writing. If they refuse, treat it as a supplier risk.
- **When TRUSTWORTHY can be accepted.** Only if the owner is a login that is not sysadmin, which is still a risk. And only as an exception with an end date and extra auditing.

#### Follow-up question and quick answer

> **Follow-up:** The supplier says its upgrade scripts fail without sysadmin. What do you do?
>
> **Quick answer:** Raise their rights for a limited time only. Use PIM to switch on an Entra group, linked to a higher login, just for the change window, with auditing on. Then switch it off. Permanent sysadmin for a vendor, or a trusted database owned by sa, is not the answer.

> 🔗 **Go deeper:** [Least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius) · [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim)

### Q598. UK-only DR and backup redundancy

> **Scenario.** A UK public body must keep citizens' data in the UK. But its Azure SQL failover group pairs with a region outside the UK, and its backups use geo-redundant storage. How do you redesign recovery and backup copies to meet data location rules, and what resilience do you give up?

> **The idea:** Data location rules apply to every copy, including standby databases and backups. Keeping copies in one country limits your disaster options.

#### Architectural answer

**1. Root cause / core challenge**

There are two different kinds of copy, and only one is really the problem.

- **The failover group breaks the rule.** A failover group keeps a geo-secondary (a live copy in another region), updated all the time. If that region is outside the UK, a full copy of citizen data is stored there every second. After a failover, the *primary* is there too. Learn recommends paired regions, but nothing forces it. So the partner is whatever someone chose when creating it.
- **Geo-redundant backups do not automatically break the rule.** Geo-redundant (GRS) means copied to a second region. Learn says GRS backups are copied "to a paired region". The pair for UK South is **UK West**, and both are in the United Kingdom geography. So a UK South database with GRS keeps its backups in the UK. The risk is elsewhere:
  - **The backups of the overseas secondary** follow *its* region's pair.
  - **Geo-restore** can create a database "on any existing server in any Azure region".
  - **LTR backups** (long-term retention) take the configured redundancy. Existing ones stay where they were written.

How to prove the current state:

- `az sql failover-group list` shows where the partners are.
- Each database's backup storage redundancy shows where its backups go.
- An Azure Resource Graph query finds the rest. It lists every `Microsoft.Sql` resource whose location is not `uksouth` or `ukwest`.

**2. Production architectural fix**

1. **Stop the risky path.** Make sure the failover policy is customer-managed, so nobody, including Microsoft, fails over abroad. Record the temporary position with the data protection officer.
2. **Build a secondary in UK West.**
   - Create a server in UK West with the same network, Entra and firewall set-up.
   - Create a new failover group to it. Let the first copy finish and watch `sys.dm_geo_replication_link_status`.
   - Point apps to the new listener, then remove the old group and the overseas secondary.
   - Plan one change to the connection string, because failover group names are unique across the world.
3. **Choose backup redundancy on purpose.**
   - **GRS on UK South** goes to UK West. That stays in the UK and keeps geo-restore.
   - If the rule says one region only, use **ZRS** (zone-redundant storage) in UK South, across three zones. Learn warns that geo-restore is turned off as soon as you move to LRS (locally redundant) or ZRS.
   - UK West has **no availability zones**. So the databases on the DR server there cannot use ZRS or zone redundancy.
   - Changes apply only to future backups, and can take up to 48 hours. Hyperscale redundancy is fixed when the database is created. To change it, use geo-replication or a database copy.
4. **Deal with copies already abroad.** Existing overseas backups and LTR copies remain until retention ends. Decide with the legal team: wait, or delete them and create new ones inside the UK.
5. **Guardrails.**
   - Assign the **Allowed locations** policy (UK South, UK West) at the management group.
   - If the rule requires it, add the built-in policy "Azure SQL DB should avoid using GRS backup".
   - Learn says Azure Policy is not enforced for T-SQL `CREATE DATABASE`. So set `BACKUP_STORAGE_REDUNDANCY` clearly in scripts.
   - Practise failover to UK West twice a year.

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

- **No cover for a UK-wide event.** Both regions are in one geography, with shared national infrastructure and one legal system.
- **A weaker DR site.** UK West has no zones. So after a failover you run without zone redundancy until you fail back. Also check there that the SKU (size) and capacity are available.
- **Geo-restore, if you choose ZRS or LRS.** For the loss of a region, only the failover group is left. Its RPO (data you may lose) depends on asynchronous copying. Its RTO (time to recover) depends on your runbook.

Choose differently only if the legal rule is "UK or a place with EU adequacy (approved data protection)", not "UK only". Then a West Europe partner might be legal. That is a legal decision, not a technical one.

#### Follow-up question and quick answer

> **Follow-up:** The security team says an Allowed locations policy is enough. Is that true?
>
> **Quick answer:** No. It blocks new resources in other regions. But it does not move existing ones, does not control where GRS copies go, and does not cover databases created with T-SQL. Add a query that lists resources, clear redundancy settings and a planned compliance report.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Region pairs and non-paired regions](#az-bcdr/h-region-pairs-and-non-paired-regions) · [Azure SQL failover groups](#sd-multi-region/h-azure-sql-failover-groups)

### Q599. Ledger tables for prize-payout integrity

> **Scenario.** After an internal fraud, a national lottery's auditor wants proof that nobody, including database admins, changed prize payment records. The payments table is a normal Azure SQL table with triggers writing to an audit table that admins can also edit. Do you use ledger tables, and what do they prove and not prove?

> **The idea:** If the same people can change the data and its audit log, the log proves little. **Ledger** tables make tampering detectable.

#### Architectural answer

**1. Root cause / core challenge**

Today, the proof is kept under the same control as the data it should check. Anyone who can change a payout can also:

- turn off the trigger;
- edit the audit table;
- or do both and turn the trigger back on.

So the audit trail only proves that no *careless* person changed anything.

**Ledger** (a SQL feature that makes tampering detectable) changes who you must trust:

- Each transaction's row versions are turned into SHA-256 hashes (fingerprints) in a Merkle tree (a tree of hashes), and blocks are chained together.
- A **database digest** is the hash of the latest block. When there are transactions, it is sent every 30 seconds to storage that the DBAs cannot rewrite.
- Verification computes the hashes again and compares them with those digests.

Learn calls this *forward integrity*.

What ledger **proves**:

- After a digest was stored, ledger rows and history were not changed, except by normal, recorded transactions.
- `sys.database_ledger_transactions` keeps each transaction's commit time and the identity that ran it. Every earlier row version is in the history table.
- Dropped ledger tables are not erased. They are renamed and recorded in `sys.ledger_table_history`, and `TRUNCATE` is blocked.

What it does **not** prove:

- **That data was correct when written.** A false payout entered through the app by an authorised user is recorded exactly, not stopped.
- **Anything before you started using it.** An existing table cannot be converted. So the moved rows are only today's state, which may already be changed by fraud.
- **Prevention.** Learn says someone who controls the machine can still change the files. Ledger promises that the next verification will *detect* it.
- **Anything outside ledger tables**, or the safety of the place where digests are stored.

```mermaid
flowchart LR
    App["Payouts API"] --> DB["Azure SQL Database<br/>ledger table and history"]
    DB -->|"digest every 30 s"| ACL["Azure Confidential Ledger<br/>audit team subscription"]
    Job["Scheduled verification"] --> DB
    Job -->|"reads digests"| ACL
    Job -->|"failure"| Alert["Alert to audit and security"]
```

**2. Production architectural fix**

1. **First keep the evidence from the fraud period.** For investigators, restore a copy to a point in time. Also export the audit logs and keep the LTR backups for that period. Ledger cannot tell you anything about it.
2. **Create a ledger table and move the data into it.**
   - Payouts change status. So use an **updatable** ledger table. Or keep an append-only (add rows only) table of payout events, plus an updatable status table.
   - Copy the data with `sys.sp_copy_data_in_batches`. It uses small transactions, so verification can still run in parallel. Then swap the table names in a planned window.
   - Create a digest at the switch, and have the auditor witness it as the starting point.
3. **Store digests where the DBAs cannot reach them.**
   - Learn says **Azure Confidential Ledger** gives the stronger protection against privileged administrators.
   - Or use immutable Blob storage with a **locked** time-based policy that allows protected append writes. LRS storage is not allowed for this.
   - Put the store in a subscription owned by the audit team. The server's managed identity can write, and DBAs get no access.
4. **Verify on a schedule.**
   - Run `sp_verify_database_ledger_from_digest_storage` from Elastic Jobs or Azure Automation. It needs `ALLOW_SNAPSHOT_ISOLATION`.
   - Alert on failure. Also check that `sys.database_ledger_digest_locations` has not been pointed somewhere else.
   - Give the auditor `VIEW LEDGER CONTENT`.
5. **Add the prevention that ledger does not give.**
   - Use only named Entra identities, so the "who" in the ledger means something.
   - No permanent write rights on payouts for DBAs. Use PIM.
   - In the app, require a second person to approve payouts above a limit.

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

- **Storage only grows.** History cannot be deleted. This conflicts with data retention limits and erasure requests.
- **Limits on operations.** No `TRUNCATE`, no partition `SWITCH`, no transactional replication, and you can add only columns that allow NULL.
- **Verification uses resources.** It computes every hash again. So run it outside busy hours, or one table at a time.
- **No way back.** A ledger table cannot become a normal table again.

For an operator under audit, these costs are worth it. For tables that change a lot and are not evidence, they are not. The other option is event sourcing (storing every change as an event), as in [Q209](#sa-m05/h-q209-tamper-evident-saga-log-for-card-reversals). Use it when you need the business history, not only proof of no tampering.

#### Follow-up question and quick answer

> **Follow-up:** A prize winner asks you to erase their personal data, but ledger history cannot be deleted. What now?
>
> **Quick answer:** Keep personal data out of the ledger. The ledger row holds only a code that stands for the winner, the amount and the status. The name and bank details are in an ordinary table that can be erased. Confirm with the DPO, because gambling rules may still require you to keep the data.

> 🔗 **Go deeper:** [Taming Azure SQL for the ledger](#sd-storage-engines/h-taming-azure-sql-for-the-ledger) · [Event sourcing or CRUD for a 7-year audit trail](#sa-m05/h-q225-event-sourcing-or-crud-for-a-7-year-audit-trail)

### Q600. Range and partial search on encrypted columns

> **Scenario.** A visa agency stores passport numbers and birth dates with deterministic Always Encrypted. Staff now need date range searches and partial passport number matches, and the team proposes removing the encryption. Do you use secure enclaves, change the encryption type or replace values with tokens elsewhere? What does each expose?

> **The idea:** With encrypted columns, the database can't read the values, so it can do very little with them. Each extra search ability reveals something.

#### Architectural answer

**1. Root cause / core challenge**

With plain Always Encrypted, the engine only ever sees encrypted text (ciphertext). Learn says clearly that the only test it can do is **equals**, and only on deterministic columns. Deterministic means the same plain value always gives the same ciphertext.

`BETWEEN` on a date, or `LIKE` on a passport number, needs the plain value. So the query cannot run.

Deterministic encryption also leaks information. Dates of birth have few different values. So equal ciphertexts show who shares a birthday, and counting how often values appear helps to identify people. Learn advises randomised encryption (different ciphertext each time) "where possible".

Each option exposes something different:

- **Decrypt.** DBAs, backups, exports, query logs and anyone with `SELECT` see the data. The protection you wanted is gone.
- **Secure enclaves** (a protected area of memory where the server can work on plain values). In Azure SQL Database, confidential queries support comparisons, `BETWEEN`, `IN`, `LIKE`, `DISTINCT`, joins, `ORDER BY` and `GROUP BY`.
  - But they need **randomised** encryption with **enclave-enabled keys**. Deterministic columns cannot use them.
  - **VBS** (virtualisation-based security) enclaves protect against attacks inside the virtual machine, not from privileged accounts on the host machine.
  - In Azure SQL Database they **do not support attestation** (proof that the enclave is genuine).
  - An enclave index also leaks the **order** of values. Learn's example is a DBA finding the highest encrypted salary.
- **Tokenise elsewhere** (replace values with stand-in codes). The database holds the codes, and a separate vault holds the real values. A range search needs codes that keep the order (which leaks order), or wide groups (less exact). Partial matching needs search codes made in advance (which leaks those pieces).

First check the platform. Learn lists enclaves for SQL Server 2019 and later and for Azure SQL Database, not for SQL Managed Instance. Do not use SGX (Intel's enclave type): its support ends on 31 October 2027.

**2. Production architectural fix**

Assuming you use Azure SQL Database, I would move to **randomised encryption with a VBS enclave**, and limit tightly how it is queried.

1. **Turn on the enclave.** Set `preferredEnclaveType` to VBS (`az sql db update --preferred-enclave-type VBS`). Set the compatibility level to 160 or higher. Text columns need a BIN2 or UTF-8 collation (sorting rule).
2. **Make the keys enclave-enabled.**
   - Create a column master key (CMK) in Key Vault with `ENCLAVE_COMPUTATIONS`.
   - Change (rotate) the existing CMK to this one. A column encryption key (CEK) protected by an enclave-enabled CMK is also enclave-enabled.
   - Only the caseworker app's managed identity gets key permissions. DBAs get none.
3. **Encrypt again in place.** `ALTER TABLE … ALTER COLUMN` changes deterministic to randomised inside the enclave, without sending data to a client. It is heavy on large tables, so plan it.
4. **Index.** Add non-clustered indexes on the enclave-enabled columns. Randomised enclave columns cannot be clustered keys, primary keys, foreign keys or unique keys. Learn recommends ADR (accelerated database recovery), which is on by default in Azure SQL.
5. **Change the client.** Turn on column encryption, set the attestation protocol to None for VBS, and use parameters in every filter.
6. **Limit what searches can do.**
   - `LIKE` only from the start of the value, with a minimum length.
   - Date ranges of at most, say, 12 months (illustrative).
   - Limits on request rate, and an audit log of every search.
   - This stops a caseworker account from being used to list everyone's data.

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

| Option | Queries you can run | What it exposes |
|---|---|---|
| Decrypt | Everything | Plain values to DBAs, backups, logs and exports |
| Enclave, randomised (VBS) | Range, LIKE, sort, equals | Order, through indexes. No attestation, so you trust the host machine. |
| Tokenisation service | What you prepare in advance | The order or pieces you choose to leak, plus a new critical service |
| Keep deterministic | Equals only | Which values are equal. Does not meet the requirement. |

Choose tokenisation if the database must be Managed Instance, or if you also need protection from the cloud provider's own staff.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the deterministic passport column for exact searches, and add a randomised copy for partial matches?
>
> **Quick answer:** The deterministic copy still leaks which values are equal. You also double the keys, key changes and storage. One randomised, enclave-enabled column with an index handles equals, range and `LIKE` through the enclave. So one copy does the whole job and exposes less.

> 🔗 **Go deeper:** [Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist) · [Least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius)


> **Module 12 is complete.** The answers continue in [Module 13 answers · PostgreSQL at Scale](#sa-m13).

## Summary

- Find the exact limit first: CPU, workers, log rate, IO or locks.
- Shared capacity, such as pools and tempdb, needs limits for each user of it.
- Plans depend on parameter values and statistics, so watch for changes rather than trusting one plan.
- Read replicas and secondaries have delay and locking effects of their own.
- Failover is only as good as the voting, the server objects you copied and the drill you ran.
- Masking is not access control, and each copy of data must follow the location rules.

## Next steps

- [Module 13 answers](#sa-m13)
- [Module 11 answers](#sa-m11)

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
