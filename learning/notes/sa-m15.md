---
title: Module 15 answers · Cloud Data Warehouses, Snowflake and Analytics (Q701–Q750)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full answers to the Module 15 questions on Snowflake on Azure, Azure Synapse and Microsoft Fabric. They cover warehouses, concurrency and cost control, micro-partitions, clustering, Time Travel and cloning, Snowpipe, streams, tasks and Dynamic Tables, Private Link, Entra identity and data sharing, Iceberg, Horizon Catalog and OneLake, and the move from Synapse to Fabric. Each answer has the root cause, the production fix, the trade-offs and a harder follow-up question.
---

This page answers 50 interview cases about cloud data warehouses, mainly Snowflake and Azure Synapse. A warehouse makes big queries possible, but cost and delay can grow quickly if you use it the wrong way.

## Learning objectives

After reading this page, you'll be able to:

- Choose a warehouse size, cluster count and suspend time for each kind of work
- Control storage, clustering, old copies and clones
- Design loading and change pipelines that don't lose or repeat data
- Secure network paths, identity and shared data
- Plan moves to open table formats and Microsoft Fabric

## In short

This page has the full answers to Module 15 of the [Solution Architect Interview Encyclopedia](#sa-index-3). The questions ask you to run an analytics platform where you control compute, storage and cost separately. They cover these topics:

- Snowflake virtual warehouses (compute groups), concurrency (many queries at once) and cost control.
- Micro-partitions (small blocks of table data), clustering (sorting data into useful groups), Time Travel (reading old data) and zero-copy cloning (copying without duplicating storage).
- Snowpipe and Snowpipe Streaming (loading new data), streams (change records), tasks (scheduled jobs) and Dynamic Tables (tables that refresh themselves).
- Private Link (a private network path), Entra identity (Azure sign-in) and secure data sharing.
- Iceberg tables (an open table format), Horizon Catalog and OneLake working together.
- Azure Synapse dedicated and serverless pools, and the move to Fabric.

**All 50 answers are here: Q701–Q750.** The next module is in [Module 16 answers](#sa-m16). [Index Part 3](#sa-index-3/h-module-15-cloud-data-warehouses-snowflake-analytics-q701-q750) also lists the titles. Earlier modules are [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers) and [Module 3 answers](#sa-m03) (cloud networking and hybrid).

Also [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns) and [Module 6 answers](#sa-m06) (messaging and event streaming). And [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI) and [Module 9 answers](#sa-m09) (.NET runtime and concurrency).

Then [Module 10 answers](#sa-m10) (.NET web APIs and data access), [Module 11 answers](#sa-m11) (caching and distributed state).

[Module 12 answers](#sa-m12) (Azure SQL and SQL Server), [Module 13 answers](#sa-m13) (PostgreSQL at scale) and [Module 14 answers](#sa-m14) (NoSQL and globally distributed databases).

We checked product behaviour, editions, limits, versions and support dates against the Snowflake documentation and Microsoft Learn in December 2026. The Sources section lists the pages we used. Sometimes a question assumes something that the documentation does not confirm.

The answer then says so. If we could not confirm something, we marked it "check the current docs". SQL, C# or configuration samples marked "shape only" show the idea, not a tested script.

No prices or credit rates are given. All companies and numbers in the questions are made up.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production problem, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, and the hidden limit or link between parts. How to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the harm, then make the lasting fix, then add a safety rule. It gives the exact Azure settings, and a short code sample where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose something else. |
| **Follow-up** | The interviewer's next, harder question, with a 2–3 sentence answer. |

> **Interview tip:** Say your answer aloud before you read ours. Spend 30 seconds on the root cause and how you would prove it. Then spend two minutes on the fix, step by step, and 30 seconds on trade-offs. Interviewers notice if you pick a bigger SKU (product size) before you name the real limit.

## Virtual warehouses, concurrency and cost governance (Q701–Q709)

A **virtual warehouse** is a group of compute that runs your queries. These cases show how its size, cluster count and suspend settings affect speed and cost.

### Q701. Remote spilling at month-end reconciliation

> **Scenario.** A UK retail bank's month end matching job runs 3 hours on a Medium warehouse (compute group). The query profile shows heavy overflow to remote storage. The team asks to raise the multi-cluster maximum from 2 to 4. Why will more clusters not help? How do you choose a bigger size, a rewritten join or pre-summing?

> **The idea:** More clusters run more queries at once, but don't give one query more memory. A single heavy query needs a bigger size or less work.

#### Architectural answer

**1. Root cause / core challenge**

More clusters (copies of the warehouse) means more queries at once. It does not give one query more memory. Each extra cluster is another Medium.

Snowflake's docs say multi-cluster warehouses are for concurrency. They are "not as beneficial for improving the performance of slow-running queries". The reconciliation (matching two sets of records) is one long query, or a few.

Each query runs on a single cluster. Clusters 3 and 4 would sit idle or never start.

The real problem is the spill (data overflowing from memory). Some steps need a large working set, such as a hash join, a large GROUP BY or a sort. If it does not fit in memory, Snowflake writes it to local disk, then to remote storage.

The docs call the effect "profound", especially for remote disk.

Why is there so much data in the middle of the query? In reconciliations it is usually one of three things:

- **An exploding join.** Ledger entries are matched to statement lines on account and date, not on a unique reference. Many rows match many rows, so the row count multiplies.
- **Late filtering.** The month, status and entity filters are applied after the join. Or the join key is a calculation, which stops Snowflake skipping data.
- **Wide rows.** `SELECT *` carries long text fields and JSON through every step.

How to prove it:

- In the query profile (the step-by-step view of a query), find the step with **Bytes spilled to remote storage**.
- Compare the Join step's output rows with its input rows.
- For each TableScan, compare **Partitions scanned** with **Partitions total**.
- `GET_QUERY_OPERATOR_STATS` gives the same numbers in SQL, for queries from the last 14 days.
- Check `QUEUED_OVERLOAD_TIME` in `QUERY_HISTORY`. If it is near zero, the job never waited for a cluster. That is your evidence against the multi-cluster request.

```mermaid
flowchart TD
  A["Slow job: read the query profile"] --> B{"Queued time high?"}
  B -->|"Yes"| C["Concurrency: multi-cluster<br/>or a separate warehouse"]
  B -->|"No"| D{"Join output far above input?"}
  D -->|"Yes"| E["Fix join keys, filter and<br/>project before the join"]
  D -->|"No"| F{"Same detail rebuilt<br/>every month-end?"}
  F -->|"Yes"| G["Pre-aggregate daily,<br/>reconcile totals first"]
  F -->|"No"| H["Size up this job only,<br/>or process in batches"]
  E --> I["Re-measure spill, then<br/>step size back down"]
  G --> I
  H --> I
```

**2. Production architectural fix**

1. **This month-end: use a bigger size for this job only.** Use a separate Large or X-Large warehouse that suspends (switches off) when the job ends. A larger warehouse has more memory and local disk.
   - Credits (Snowflake's billing unit) double with each size step.
   - If run time halves, the run costs the same.
   - If remote spill disappears and run time falls further, it costs less. Measure it.
2. **Lasting fix: rewrite the join.**
   - Make the join key unique. Remove duplicate statement lines, or first sum one side to the level you join on.
   - Before the join, filter to the closing period and keep only the columns you need. Then Snowflake can skip data, and rows stay narrow.
   - Use `UNION ALL` where duplicates are impossible.
   - If one step is still too big, **process data in smaller batches**, as the docs recommend. For example, split by account range or business date.
3. **Structural fix: pre-sum the data.** Keep daily totals for each account, updated a little at a time. Use a nightly MERGE or a dynamic table. Month-end then compares totals first. Only the accounts that do not match go down to transaction level.
4. **Choose the size again.** After the rewrite, make the warehouse smaller step by step until spilling returns. Then go back up one step.
5. **Safety rule.** Alert on any `BYTES_SPILLED_TO_REMOTE_STORAGE` for this job's query tag (a label on the query). Leave the multi-cluster maximum at 2.

**Snowpark-optimised warehouses** give 16 times the memory per node (server) by default. But they are meant for memory-heavy Snowpark code, such as ML training and custom functions (UDFs and UDTFs). The docs warn that other work might not benefit. They fit only if the reconciliation is a Python procedure.

```sql
-- Shape only: which operator explodes or spills (query must be within 14 days)
SELECT operator_id, operator_type,
       operator_statistics:input_rows::number  AS in_rows,
       operator_statistics:output_rows::number AS out_rows,
       operator_statistics:spilling:bytes_spilled_remote_storage::number AS remote_spill
FROM TABLE(GET_QUERY_OPERATOR_STATS($recon_query_id))
ORDER BY remote_spill DESC NULLS LAST;
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Size up | Works at once, no code change | Hides a bad join, which returns as data grows |
| Rewrite the join | Usually the largest gain | Needs tests that the results are still correct |
| Pre-aggregate | Month-end becomes small | You own a daily pipeline. Totals and detail can drift apart |

#### Follow-up question and quick answer

> **Follow-up:** After the fix, the job still writes a little to local disk. Do you keep making the warehouse bigger?
>
> **Quick answer:** Not by default. Local spill is far cheaper than remote spill. If the job meets its deadline and cost per run is falling, accept it and watch the trend. Size up again only if remote spill returns or the deadline is missed.

> 🔗 **Go deeper:** [Warehouse sizing, auto-suspend and multi-cluster policies](#de-warehouse-showdown/h-warehouse-sizing-auto-suspend-and-multi-cluster-policies) · [Diagnose and fix pruning](#de-warehouse-showdown/h-2-snowflake-diagnose-and-fix-pruning)

### Q702. Why a 4X-Large barely beat a Large

> **Scenario.** A media streaming company moves its nightly data job from Large to 4X-Large, expecting eight times the speed. Run time falls only from 40 to 31 minutes, and credits per run nearly triple. What in the query profile explains this? How do you size warehouses per job, not per team?

> **The idea:** Each size step doubles the cost, but speeds up only work that can be split across more servers. Check what the query is waiting on.

#### Architectural answer

**1. Root cause / core challenge**

Check the maths first. Credits double with each size step. Large to 4X-Large is four steps: X-Large, 2X-Large, 3X-Large, 4X-Large.

- That is 16 times the hourly rate, not eight.
- The speed-up was 40 ÷ 31 ≈ 1.3×.
- So 16 times more compute gave only 1.3 times more speed.

Suppose the 4X-Large ran for all 31 minutes. Then:

- Credits per run would be 16 × 31 ÷ 40 ≈ 12.4 times the old figure.
- That is much more than "nearly triple".

A threefold figure suggests only part of the run moved to the bigger size. Or someone read the cost per query, which leaves out idle time. Check `WAREHOUSE_METERING_HISTORY` first.

Why it does not scale: only the parallel part of a job (the part split across servers) gets faster. This is called Amdahl's law. The profile and query history usually show:

- **Many small statements.** A nightly data job is often hundreds of statements. The docs say "larger is not necessarily faster for small, basic queries". Compiling (preparing the query) runs in cloud services. It does not get faster with a bigger warehouse.
- **Overheads that grow.** **Synchronization** and **Initialization** in the profile overview take a bigger share as more servers must work together.
- **Steps that do not split.** Examples are a global sort, a window function without `PARTITION BY`, or a row-by-row UDF. Each has a part that runs one step at a time. Extra servers cannot help with it. This is a general pattern, so confirm it for each step.
- **Skew (uneven data).** One very common key, such as an "unknown title" ID, leaves most servers waiting on a few. The profile does not give you a skew number, so count how often each key appears.
- **A chain of steps.** Step 7 waits for step 6. So the longest chain sets the run time, not the total compute. Meanwhile you pay for the 4X-Large while much of it is idle.

How to prove it: tag both runs. Then compare `EXECUTION_TIME` for each statement in `QUERY_HISTORY`, matched by `QUERY_PARAMETERIZED_HASH` (an ID for the same SQL with different values). Statements that speed up far less than the compute grew are the waste.

**2. Production architectural fix**

1. **Tonight:** go back to Large. It finished inside the time window for much less money.
2. **Build a scaling table.** Run the job again on a clone (a copy of the data) at two sizes next to each other. For each heavy statement, work out the speed-up when the size doubles. Doubling only pays for itself if run time halves. Move up only statements that get nearly 2× faster per step.
3. **Choose size per job, not per team.** Keep a few warehouses of fixed sizes, for example `TRANSFORM_M` and `TRANSFORM_XL`. The orchestrator (the tool that runs the steps) runs `USE WAREHOUSE` for each step. Or resize before the one heavy step. A resize does not affect running queries. The new servers serve only waiting and new queries. The added servers bill for at least one minute.
4. **Run steps in parallel.** Run independent statements at the same time on one warehouse. A bigger warehouse earns its price by running several statements at once. It does not earn it by speeding up one small one.
5. **Fix what does not scale.** Add a partition clause to the global window. Split or pre-sum the very common key. Replace row-by-row UDFs with SQL that works on whole sets.
6. **Safety rule.** Track the cost per run of each job from `QUERY_ATTRIBUTION_HISTORY` by `QUERY_TAG`. It can be up to eight hours late, and it leaves out idle time. Require a scaling test before any size change.

```sql
-- Speed-up per statement between two tagged runs
WITH r AS (
  SELECT query_parameterized_hash AS stmt, query_tag,
         AVG(execution_time) / 1000 AS exec_s
  FROM snowflake.account_usage.query_history
  WHERE query_tag IN ('nightly_large', 'nightly_4xl')
    AND start_time > DATEADD(day, -7, CURRENT_TIMESTAMP())
  GROUP BY 1, 2)
SELECT l.stmt, l.exec_s AS large_s, x.exec_s AS x4l_s,
       l.exec_s / NULLIF(x.exec_s, 0) AS speedup   -- 16x compute: cost-neutral only at 16
FROM r l JOIN r x ON l.stmt = x.stmt
WHERE l.query_tag = 'nightly_large' AND x.query_tag = 'nightly_4xl'
ORDER BY l.exec_s DESC;
```

**3. Key trade-offs**

- **Per-job warehouses** reduce waste. But you must manage more objects, permissions and monitors. Name them by size class.
- **Resizing in the middle of a job** saves objects. But it can break badly if a step runs long while the warehouse is still large.
- **Gen2 standard warehouses** are the default for new standard warehouses where available. The docs say DELETE, UPDATE, MERGE and table scans are faster. Test them before you buy a bigger size.
- **Choose bigger anyway** when the time window matters more than cost. Do it only for statements that your scaling table shows do scale.

#### Follow-up question and quick answer

> **Follow-up:** Why not move to Adaptive warehouses so nobody picks sizes?
>
> **Quick answer:** Adaptive Compute is GA (fully released) in select regions on AWS, Azure and GCP. Snowflake chooses the resources for each query from a pool kept for your account, and bills per query. It needs Enterprise Edition, so check your Azure region and edition. Then test it on this job against the scaling table. You still need cost tracking per job to see if it wins.

> 🔗 **Go deeper:** [Warehouse sizing, auto-suspend and multi-cluster policies](#de-warehouse-showdown/h-warehouse-sizing-auto-suspend-and-multi-cluster-policies) · [Compute cost levers](#de-quality-governance/h-compute-cost-levers)

### Q703. A 60-second auto-suspend for 300 analysts

> **Scenario.** An insurer cuts its report warehouse's auto-suspend (auto switch-off) to 60 seconds to save idle credits. Dashboard p95 rises from 2 s to 14 s, but the bill hardly changes, because 300 analysts query every few minutes. Explain how suspend, restart billing and cache work together, and set a rule finance will accept.

> **The idea:** Resuming a warehouse has a minimum charge and can start with a cold cache. A very short suspend time may save little and slow users.

#### Architectural answer

**1. Root cause / core challenge**

Three things work together.

- **Billing.** A warehouse bills per second. Each start or resume bills at least 60 seconds. A suspend timer of T seconds saves only the part of each quiet gap that is longer than T. The next resume then bills at least a minute, even for a 2-second query.
- **The query pattern.** Say 300 analysts each query every 3 minutes (illustrative).
  - That is about 100 queries a minute.
  - In core hours, gaps over 60 seconds are rare.
  - So the warehouse almost never suspends.
  - You save extra only early, late and at lunch. The 10-minute default would have suspended then anyway. So the bill barely moves.
- **The cache (data kept close for reuse).** A running warehouse keeps table data in its cache. The docs say "the cache is dropped when the warehouse is suspended". Now every gap over 60 seconds ends in a cold start. First the servers must be set up. Then queries read from remote storage. A dashboard runs many queries at once, so one cold start slows dozens of them. That is your p95 (the time that 95% of queries beat).

The **result cache** (saved query answers) is separate. It survives a suspend. Saved results last 24 hours. Each reuse resets that, up to 31 days. Reuse skips running the query. But it only works for exactly the same query text over unchanged data. Per-user filters and frequent data loads stop it working.

How to prove it:

- `WAREHOUSE_EVENTS_HISTORY`: count `RESUME_WAREHOUSE` with reason `WAREHOUSE_AUTORESUME` per day, before and after the change.
- `QUERY_HISTORY`: compare p95 for queries in the first two minutes after a resume with all others. Use `QUEUED_PROVISIONING_TIME` and `PERCENTAGE_SCANNED_FROM_CACHE`.
- `WAREHOUSE_METERING_HISTORY`: daily credits before and after.

**2. Production architectural fix**

1. **Go back to 600 seconds now.** It is the default. Snowflake recommends at least 10 minutes for BI (business reporting) and SELECT warehouses, to keep the cache for users.
2. **Test timers with your own data.** Try timers of 60, 300, 600 and 1,800 seconds. For each, use the real gaps between queries to work out the idle seconds billed and the number of cold starts. That gives finance a table of credits against slow dashboards, not an opinion.
3. **Change the timer by time of day.** Use 600 seconds in business hours. Outside those hours a shorter timer hurts nobody, so switch it with two scheduled tasks.
4. **Make cold queries cheaper.** Make queries skip unneeded data. Give dashboards pre-summed gold tables (clean, ready-to-use tables), so a cold query reads less. Keep dashboard SQL the same. Load dashboard tables no more often than the business needs, so result reuse works.
5. **Work where the credits are.** Ask three questions. Is the warehouse bigger than its queries need? Is the multi-cluster maximum too high? Does it ever sleep overnight? These change the bill. The suspend timer on a busy warehouse does not.
6. **Safety rule.** Set a p95 SLO (service target) for dashboards. Alert on the daily count of auto-resumes.

```sql
-- Shape only: billed idle and cold resumes per candidate timer, last 14 days
WITH q AS (
  SELECT start_time,
         MAX(end_time) OVER (ORDER BY start_time
              ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS busy_until
  FROM snowflake.account_usage.query_history
  WHERE warehouse_name = 'BI_WH'
    AND start_time > DATEADD(day, -14, CURRENT_TIMESTAMP())),
g AS (SELECT GREATEST(DATEDIFF(second, busy_until, start_time), 0) AS gap_s FROM q)
SELECT t.timer_s,
       COUNT_IF(g.gap_s > t.timer_s)             AS cold_resumes,
       SUM(LEAST(g.gap_s, t.timer_s)) / 3600     AS idle_hours_billed
FROM g CROSS JOIN (SELECT column1 AS timer_s FROM VALUES (60), (300), (600), (1800)) t
GROUP BY t.timer_s ORDER BY t.timer_s;
```

**3. Key trade-offs**

| Timer | Credits | Experience |
|---|---|---|
| 60 s | Lowest on paper. Very small gain on a busy warehouse | Cold starts all day |
| 600 s | Pays for gaps of up to 10 minutes | Warm cache in core hours |
| Never suspend | Bills day and night | Warm, but rarely worth it |

Choose a short timer for task and ELT (load, then transform) warehouses. The docs suggest suspending those at once. Also use a short timer for one-off data science work (about 5 minutes).

#### Follow-up question and quick answer

> **Follow-up:** Why not keep it warm with a heartbeat query every 50 seconds?
>
> **Quick answer:** That keeps the warehouse running every second of every day. It costs more than a 10-minute timer. It also caches nothing useful. If the first morning dashboards matter, run the top dashboard queries shortly before analysts arrive.

> 🔗 **Go deeper:** [Caches: why the second query is cheaper](#de-warehouse-showdown/h-caches-why-the-second-query-is-cheaper) · [Find and fix the warehouse that never sleeps](#de-warehouse-showdown/h-1-snowflake-find-and-fix-the-warehouse-that-never-sleeps)

### Q704. Economy scaling queues the 09:00 spike

> **Scenario.** A software company's dashboards for customers queue for 40 s at 09:00. The warehouse has 1–6 clusters with the Economy scaling rule, and credit use looks nicely low. What is the rule doing in the morning rush? How do you balance queuing against cost when customers hold you to an SLA?

> **The idea:** The scaling rule decides how quickly extra clusters start. Saving credits this way means some queries wait in a queue.

#### Architectural answer

**1. Root cause / core challenge**

Economy is doing exactly what the docs say. It "conserves credits by favoring keeping running clusters fully-loaded rather than starting additional clusters". It starts a cluster only if it expects enough work to keep that cluster busy for at least 6 minutes.

When less than 6 minutes of work remains, it marks the least busy cluster to shut down.

At 09:00 the warehouse has only its minimum of one cluster. The spike is many 1–2 second dashboard queries. They wait in a queue on that one cluster, while the policy waits for proof of a lasting load.

By the time a second cluster is allowed, set up and working, customers have waited 40 seconds. If the spike is short or comes in bursts, extra clusters may barely start before they are marked to shut down.

You save credits, but your customers pay with slow responses.

Standard works differently. It starts a cluster when a query is waiting, or when Snowflake expects the running clusters to run short of resources. With a maximum of 10 or less, it adds one cluster at a time.

Even Standard grows from 1 to 6 in steps, and each step needs set-up time. So the minimum number of clusters matters as much as the policy.

How to prove it:

- `WAREHOUSE_LOAD_HISTORY`: `AVG_QUEUED_LOAD` in 5-minute periods from 08:45 to 09:30.
- `WAREHOUSE_EVENTS_HISTORY`: `SPINUP_CLUSTER` events with reason `MULTICLUSTER_SPINUP`. Compare them with when the queue began.
- `QUERY_HISTORY`: `QUEUED_OVERLOAD_TIME` p95 per minute for the query tag of the service inside the customer's app. The 40 seconds should be almost all waiting, not running.

**2. Production architectural fix**

1. **Today: switch the customer warehouse to Standard.** That is one `ALTER WAREHOUSE`. It does not stop running queries.
2. **Warm up before the known peak.** Raise `MIN_CLUSTER_COUNT` shortly before 09:00 and lower it after the peak, using two scheduled tasks. Choose the minimum from load history. Then clusters and their caches are ready before customers arrive. If customers are in different time zones, schedule from the load graph, not the office clock.
3. **Separate customer traffic from internal reporting.** The warehouse with the SLA (promised service level) runs Standard with a warm minimum. Internal users can stay on Economy, where waiting breaks no contract.
4. **Fail fast, not slowly.** Set `STATEMENT_QUEUED_TIMEOUT_IN_SECONDS` on the customer warehouse (for example 10, illustrative). The app then gets an error it can handle. It can show the last saved result with an "as at" time instead of a spinner. Cache results in the app, and stop many requests rebuilding the same one at once, as in [Q517](#sa-m11/h-q517-homepage-stampede-on-a-1-8-second-rebuild).
5. **Make queries cheaper.** Use pre-summed tables for each tenant (customer). Keep query text the same, so result reuse works between customers' refreshes.
6. **Safety rule.** Alert whenever `AVG_QUEUED_LOAD` is above zero in SLA hours. Each quarter, compare the warm-up cost with SLA penalty credits and lost customers.

```sql
ALTER WAREHOUSE embed_wh SET SCALING_POLICY = 'STANDARD';

-- Shape only: pre-warm for the 09:00 peak, relax after it
CREATE OR REPLACE TASK embed_prewarm
  SCHEDULE = 'USING CRON 45 8 * * MON-FRI Europe/London'
AS ALTER WAREHOUSE embed_wh SET MIN_CLUSTER_COUNT = 3;

CREATE OR REPLACE TASK embed_relax
  SCHEDULE = 'USING CRON 0 10 * * MON-FRI Europe/London'
AS ALTER WAREHOUSE embed_wh SET MIN_CLUSTER_COUNT = 1;

ALTER TASK embed_prewarm RESUME;
ALTER TASK embed_relax RESUME;
```

The task owner needs the right permission on the warehouse. Three clusters is illustrative, so take the number from load history.

**3. Key trade-offs**

| Setting | Queueing | Cost |
|---|---|---|
| Economy, min 1 | Tens of seconds at spikes | Lowest |
| Standard, min 1 | Short delay as each cluster starts | Moderate |
| Standard plus pre-warm | Near zero at 09:00 | Extra clusters for about 75 minutes a day |
| Maximized, 6 of 6 | None | All six clusters billed whenever the warehouse runs |

Two newer options are worth a check, but neither is the main fix:

- **Adaptive warehouses** are GA on Enterprise Edition in select Azure regions. Snowflake gives each query its resources. You no longer set size and clusters.
- **Interactive warehouses** are for many users who need fast answers. They are GA, but check they are available in your Azure region.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set minimum equal to maximum at 6 all day?
>
> **Quick answer:** That is Maximized mode. All six clusters run whenever the warehouse runs, including lunch and evenings. The docs say it is for steady, known loads. A scheduled minimum for the peak gives the same speed at 09:00 for far fewer cluster-hours.

> 🔗 **Go deeper:** [Warehouse sizing, auto-suspend and multi-cluster policies](#de-warehouse-showdown/h-warehouse-sizing-auto-suspend-and-multi-cluster-policies) · [FinOps per platform, without prices](#de-warehouse-showdown/h-finops-per-platform-without-prices)

### Q705. Splitting ELT from BI warehouses

> **Scenario.** A delivery company runs its 07:00 data load and 200 report users on one multi-cluster warehouse. During the load, dashboards slow from 3 s to 45 s, though the warehouse reaches its maximum of 8 clusters. Why does adding clusters not keep the work apart? How do you split warehouses and set timeouts?

> **The idea:** Extra clusters are identical and serve whatever is waiting. To protect dashboards from data loads, give them separate warehouses.

#### Architectural answer

**1. Root cause / core challenge**

Scaling out adds identical clusters for whatever is waiting. It does not keep any of them for BI (business reporting). Every cluster takes ELT (load, then transform) and dashboard statements alike.

- **The load fills the clusters.** The ELT tool sends many heavy COPY, MERGE and CTAS (create a table from a query) statements at the same time.
  - `MAX_CONCURRENCY_LEVEL` (default 8) is not a strict limit. The docs say large, complex statements reduce how many run at once.
  - So 8 clusters fill with load statements, and the maximum is reached.
  - Dashboard queries then wait, or share a cluster's CPU and memory with a MERGE.
- **The caches work against you.** ELT scans push BI data out of the warehouse cache. The load also changes the tables the dashboards read, so saved results become useless. Every dashboard runs again just when the warehouse is busiest.
- **The docs agree.** They advise you to "try to execute relatively homogeneous queries" (similar kinds of queries) on the same warehouse.

How to prove it:

- Split `QUERY_HISTORY` from 07:00 to 08:00 by user or `QUERY_TAG` (the ELT service against BI).
- Break the 45 seconds into `QUEUED_OVERLOAD_TIME` and `EXECUTION_TIME`. Check `CLUSTER_NUMBER` to see BI queries running beside load statements.
- `WAREHOUSE_LOAD_HISTORY` shows `AVG_QUEUED_LOAD` at its highest during the load.

```mermaid
flowchart LR
  subgraph Before["One warehouse, 8 clusters"]
    E1["ELT tool"] --> W1["Shared warehouse"]
    B1["200 BI users"] --> W1
  end
  subgraph After["Two warehouses"]
    E2["ELT service user"] --> W2["ELT_WH<br/>sized per step, suspend 60 s"]
    B2["BI roles"] --> W3["BI_WH<br/>multi-cluster, Standard"]
  end
  W2 --> T["Gold tables"]
  W3 --> T
```

**2. Production architectural fix**

1. **Now:** limit how many statements the ELT tool runs at once, and create `ELT_WH`. Point the ELT service user's connection and `DEFAULT_WAREHOUSE` at it.
2. **Split by type of work.**
   - `ELT_WH`: a single cluster, with size chosen from scaling tests per step ([Q702](#sa-m15/h-q702-why-a-4x-large-barely-beat-a-large)). It suspends soon after the load.
   - `BI_WH`: multi-cluster with Standard policy, sized for dashboards, auto-suspend 600 seconds, and a higher minimum from 07:00 to 10:00.
   - Keep the BI maximum at 8 until load history shows the peak for BI alone. Then lower it.
3. **Enforce the split with permissions.** Give `USAGE` on `ELT_WH` only to the loader role, and on `BI_WH` only to BI roles. Then nobody slips back.
4. **Set timeouts.**
   - `STATEMENT_TIMEOUT_IN_SECONDS` defaults to 172,800 (2 days). It counts all of a statement's time, including waiting, compiling and running.
   - `STATEMENT_QUEUED_TIMEOUT_IN_SECONDS` defaults to 0, meaning no limit.
   - Both the warehouse and the session (or user) can set a value. The lowest non-zero value wins, so a user cannot raise the warehouse's limit.
   - Give BI a short statement timeout and a queue timeout.
   - Give ELT a fixed limit of about twice its longest step. Then a runaway MERGE stops instead of running for two days.
5. **Tune concurrency with care.** A lower `MAX_CONCURRENCY_LEVEL` on `ELT_WH` gives each big statement more resources. On an auto-scale `BI_WH`, a lower value starts more clusters. So leave the default unless the query profile says otherwise. The docs advise testing in small steps.
6. **Publish once.** Build the gold tables, then make them visible in one step. Dashboards then see consistent data, and saved results reset once. If needed, run the top dashboards after publishing to warm the cache.
7. **Safety rule.** A resource monitor (credit limit) on each warehouse, a required query tag, and an alert on BI waiting during the load window.

```sql
-- Shape only — values illustrative
CREATE WAREHOUSE elt_wh WITH WAREHOUSE_SIZE = 'LARGE' AUTO_SUSPEND = 60
  MAX_CONCURRENCY_LEVEL = 4 STATEMENT_TIMEOUT_IN_SECONDS = 7200;
CREATE WAREHOUSE bi_wh WITH WAREHOUSE_SIZE = 'MEDIUM' AUTO_SUSPEND = 600
  MIN_CLUSTER_COUNT = 1 MAX_CLUSTER_COUNT = 8 SCALING_POLICY = 'STANDARD'
  STATEMENT_TIMEOUT_IN_SECONDS = 300 STATEMENT_QUEUED_TIMEOUT_IN_SECONDS = 60;
GRANT USAGE ON WAREHOUSE elt_wh TO ROLE elt_loader;
GRANT USAGE ON WAREHOUSE bi_wh  TO ROLE bi_reader;
ALTER USER svc_elt SET DEFAULT_WAREHOUSE = 'ELT_WH';
```

**3. Key trade-offs**

- **Separation against sharing.** With two warehouses, one can sit idle while the other is busy. Credits follow running clusters, so the split rarely costs more. The extra cost is a minimum charge at resume and some idle time before suspend, for each warehouse.
- **Queue timeouts** turn slowness into visible errors. Dashboards need a friendly retry or a saved copy to show.
- **A short BI statement timeout** will stop some real heavy analyst queries. Give those users a separate warehouse for one-off work, not a longer timeout.
- **Moving the load earlier** also works, until the data arrives late.

#### Follow-up question and quick answer

> **Follow-up:** The finance team asks why two warehouses do not cost twice as much. What do you say?
>
> **Quick answer:** Snowflake bills per second for each running cluster, not for each warehouse you create. `ELT_WH` runs only during the load and then suspends. `BI_WH` no longer grows to 8 clusters to absorb ELT work. You also get a cost line for each type of work, which the shared warehouse never gave you.

> 🔗 **Go deeper:** [Snowflake warehouse policy and resource monitor](#de-quality-governance/h-11-snowflake-warehouse-policy-and-resource-monitor-shape-only) · [Gold: shaped for the question](#de-elt-medallion/h-gold-shaped-for-the-question)

### Q706. Leaderboard API queueing on a warehouse

> **Scenario.** A game company's leaderboard API queries Snowflake directly through a connection pool. At a tournament start, 5,000 short queries arrive at once. The warehouse hits its cluster limit, and queued queries time out the API. Is Snowflake right for serving this traffic? What would you put between game and warehouse?

> **The idea:** A warehouse is built for heavy analysis, not thousands of tiny requests at once. Put a serving layer or cache in front of it.

#### Architectural answer

**1. Root cause / core challenge**

A standard virtual warehouse is built to run a small number of heavy analysis queries quickly. It is not built to serve thousands of tiny ones at once, like a transactional (OLTP) database. Four things meet at the tournament launch:

- **Slots per cluster.** `MAX_CONCURRENCY_LEVEL` defaults to 8 statements per cluster. It is not exact, because small statements can count as less than one. But with an illustrative maximum of 6 clusters you have tens of slots, not 5,000. The rest wait.
- **Late scale-out.** In auto-scale mode Snowflake adds clusters only when queries start to wait. With the Standard policy and a maximum of 10 or less, it starts one cluster at a time. A launch spike arrives in seconds.
- **Work per query.** Cloud services must prepare and schedule every query. For a top-100 lookup, that is most of the time.
- **The result cache rarely helps.** A saved result is reused only if the table data has not changed. Scores load all the time, so each load cancels it.

The connection pool turns waiting into an outage. Waiting statements hold connections, the API times out, clients retry, and the queue grows.

**How to prove it:** in `ACCOUNT_USAGE.QUERY_HISTORY`, filter on the API's service user or `QUERY_TAG`. You will see that `QUEUED_OVERLOAD_TIME` is far bigger than `EXECUTION_TIME` during the launch.

```mermaid
flowchart LR
  P["Players"] --> API["Leaderboard API"]
  API --> R["Azure Managed Redis<br/>sorted sets"]
  API --> SQL["Azure SQL Database<br/>season history"]
  G["Game servers"] --> EH["Event Hubs"]
  EH --> C["Score consumer<br/>Azure Container Apps"]
  C --> R
  EH --> SP["Snowpipe Streaming"]
  SP --> SF["Snowflake<br/>raw score events"]
  SF --> T["Task or dynamic table<br/>season and fraud-adjusted boards"]
  T --> X["Export job"]
  X --> SQL
  X --> R
```

**2. Production architectural fix**

1. **Stop the harm.**
   - Put a short-lived cache in the API, where only one request rebuilds it at a time. Then 5,000 identical requests become one warehouse query every few seconds.
   - Set `STATEMENT_QUEUED_TIMEOUT_IN_SECONDS` on that warehouse to a few seconds. Waiting statements then fail fast and free pool connections. The API shows the last good leaderboard.
2. **Update the live leaderboard as scores arrive.**
   - Game servers send score events to Event Hubs. A consumer writes them into Azure Managed Redis sorted sets (lists kept in score order), one key per tournament and region.
   - Reads become `ZREVRANGE` for the top N and `ZREVRANK` for "my rank". Both stay fast as the list grows, and need no warehouse.
   - Q510 shows why leaderboard keys need their own namespace and a way to rebuild them: [Shared-key flush wipes every leaderboard](#sa-m11/h-q510-shared-key-flush-wipes-every-leaderboard).
3. **Keep Snowflake as the producer, not the server.**
   - The same events reach Snowflake through Snowpipe Streaming, for anti-cheat, season history and analytics.
   - Snowflake works out season-long or fraud-adjusted leaderboards with a task or dynamic table. An export job sends them to Azure SQL (history pages with indexes) or to Redis.
   - The API never queries Snowflake while a user request is waiting.
4. **If the studio wants to stay inside Snowflake, check two options in the current docs. Load-test both at 5,000 at once before you trust them:**
   - **Hybrid tables** are GA (fully released) in Azure commercial regions. They are for reading single rows by index and "low-latency serving of precomputed aggregates".
   - **Interactive tables and interactive warehouses** are listed for Azure regions. They have a fixed 5-second statement timeout, a minimum auto-suspend of 1 hour and at least 1 hour of billing per resume.

   Neither updates the rank at once on every score write. Redis does.
5. **Safety rule.** Any remaining API query runs on its own small warehouse with a resource monitor and a `QUERY_TAG`. Load-test each tournament launch at twice the expected peak.

```csharp
// Shape only — check the current docs. StackExchange.Redis against Azure Managed Redis.
var key = $"lb:{tournamentId}:{region}";
var top = await db.SortedSetRangeByRankWithScoresAsync(key, 0, 99, Order.Descending);
long? rank = await db.SortedSetRankAsync(key, playerId, Order.Descending);
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Redis on the write path | Reads under a millisecond, live rank | A second data store. You must write rebuild and replay logic |
| Raise the cluster maximum | No code change | Credits rise with every cluster. Queueing still lags behind the spike |
| Hybrid tables | One platform, GA on Azure | You must prove the throughput. Not live ranking |
| Interactive warehouse | Built for serving | 5-second limit, 1-hour minimum billing |

Raise the cluster maximum only for internal dashboards that can accept a few seconds of waiting.

#### Follow-up question and quick answer

> **Follow-up:** Redis loses the tournament's leaderboard in the middle of the event. How do you rebuild it without overloading Snowflake?
>
> **Quick answer:** Rebuild from the event log. Replay the tournament's events still stored in Event Hubs into a new key. Then swap the key name in one step. Use Snowflake only for older tournaments, with one bulk export query, never one read per player.

> 🔗 **Go deeper:** [Azure Managed Redis](#sd-caching/h-azure-managed-redis) · [Warehouse sizing, auto-suspend and multi-cluster policies](#de-warehouse-showdown/h-warehouse-sizing-auto-suspend-and-multi-cluster-policies)

### Q707. Serverless costs that resource monitors miss

> **Scenario.** A telecom's Snowflake bill triples in one month. Every warehouse has a resource monitor set to suspend at 100% of quota, and none fired. The growth is in automatic clustering, Snowpipe and search optimisation. Why could the monitors not see it? How do you control cost for serverless features?

> **The idea:** A **resource monitor** watches warehouses only. Serverless features are billed separately and need their own checks.

#### Architectural answer

**1. Root cause / core challenge**

The monitors worked perfectly, but they measure the wrong thing.

- **What they track.** The docs say clearly: "Resource monitors work for warehouses only." They count warehouse credits, and the cloud services credits that support those warehouses.
- **What they do not track.** Some features run on servers that Snowflake manages (serverless). These are automatic clustering, Snowpipe, search optimisation, serverless tasks, materialized views and query acceleration. They bill separately. Even an account-level monitor does not control them.

The three costs that grew all depend on **how much data changes**, not on queries:

- **Automatic clustering.** Re-sorting data uses credits, and "the more changes to a table, the higher the maintenance costs". A clustering key (the sort order rule) on a table with frequent MERGEs keeps rewriting micro-partitions (small data blocks).
- **Search optimisation** (an extra structure for fast lookups). Its upkeep cost is "roughly proportional to the amount of data ingested (added or changed)". Adding it to a busy table, or to every column, multiplies the cost.
- **Snowpipe.** It now charges a fixed number of credits per GB loaded. There is no warehouse time and no per-file charge. Standard and Enterprise accounts moved to this model on 8 December 2025. More data, or a reload loop such as files rewritten under new names, shows directly as bytes billed.

**How to prove it:** group `ACCOUNT_USAGE.METERING_HISTORY` by `SERVICE_TYPE` per month. Compare AUTO_CLUSTERING, PIPE and SEARCH_OPTIMIZATION against WAREHOUSE_METERING. Then look at the views for each object:

- `AUTOMATIC_CLUSTERING_HISTORY` by table;
- `PIPE_USAGE_HISTORY` (`CREDITS_USED`, `BYTES_BILLED`) by pipe;
- `SEARCH_OPTIMIZATION_HISTORY` by `BASE_TABLE_NAME`. This column replaces `TABLE_NAME` under a behaviour change bundle, so fix old scripts.

Each view can be up to 3 hours late.

```sql
SELECT DATE_TRUNC('month', start_time) AS month, service_type,
       SUM(credits_used_compute) AS compute_credits
FROM snowflake.account_usage.metering_history
WHERE start_time >= DATEADD(month, -3, CURRENT_DATE)
GROUP BY 1, 2 ORDER BY 1, 3 DESC;

SELECT table_name, SUM(credits_used) AS credits
FROM snowflake.account_usage.automatic_clustering_history
WHERE start_time >= DATEADD(day, -30, CURRENT_DATE)
GROUP BY 1 ORDER BY 2 DESC LIMIT 10;
```

**2. Production architectural fix**

1. **Check the top ten objects this week.**
   - **Clustering keys.** For each table, check whether queries really skip data using the key (`PARTITIONS_SCANNED` against `PARTITIONS_TOTAL` in `QUERY_HISTORY`).
     - If they do not, run `ALTER TABLE ... SUSPEND RECLUSTER` on Clustering Classic tables, or drop the key.
     - Under Optima Clustering, the docs say suspend and resume "is generally not cost-effective", so drop the key instead.
   - **Search optimisation.** Remove it from tables and columns that nobody searches.
   - **Snowpipe.** Find where the extra bytes come from.
2. **Add budgets, which can see serverless costs.**
   - An **account budget** watches all credit use in the account.
   - **Custom budgets** per business data area group the tables, pipes, tasks and warehouses that area owns. They support automatic clustering, search optimisation, Snowpipe, serverless tasks and query acceleration.
   - Alerts go to email, an Azure Event Grid queue or a webhook (web callback) to Teams.
   - A budget alerts every day when it predicts that spend will pass the limit.
3. **Know the budget's limits.**
   - By default it refreshes up to 6.5 hours late. A faster one-hour level makes the budget's own compute cost 12 times more.
   - A budget never stops anything by itself. To stop things you add a **custom action**. This is a stored procedure with owner's rights, run at a set percentage of expected or actual spend. Each budget allows at most 10.
   - Actions based on expected spend run at most once a day. Use them to suspend re-sorting or to alert the table owner, on tables that are not critical.
4. **Keep resource monitors** on every warehouse. They are still the only hard stop for warehouse credits.
5. **Require approval for new serverless features.**
   - Before anyone turns on clustering, search optimisation or materialized views on a table above an agreed size, ask for a cost estimate.
   - Use `SYSTEM$ESTIMATE_AUTOMATIC_CLUSTERING_COSTS` (the docs warn it "can vary by up to 100%") or `SYSTEM$ESTIMATE_SEARCH_OPTIMIZATION_COSTS` (up to 50%).
   - Hold a weekly FinOps (cloud cost management) review of `METERING_HISTORY` by service type.

**3. Key trade-offs**

| Control | Covers | Gap |
|---|---|---|
| Resource monitor | Warehouses, hard suspend | Cannot see serverless |
| Budget | All billed services, predictions | Alerts only. Up to 6.5 h late by default |
| Custom action | Automatic response | At most daily on predictions. You own the procedure |
| Approval gate | Stops surprises at the start | Extra steps for data teams |

Faster budgets cost more. Keep them for the two or three data areas where loading changes a lot.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add an account-level resource monitor with a suspend trigger?
>
> **Quick answer:** It still controls warehouses only. The docs say it does not control serverless compute such as Snowpipe or automatic re-sorting. You would suspend every analyst's warehouse while the clustering service kept spending.

> 🔗 **Go deeper:** [Data FinOps](#de-quality-governance/h-data-finops-where-the-60k-goes) · [FinOps per platform, without prices](#de-warehouse-showdown/h-finops-per-platform-without-prices) · [Budgets, anomaly alerts and tagging](#az-cost/h-budgets-anomaly-alerts-and-tagging-making-cost-visible)

### Q708. Sixty-hour cartesian join past a notify-only monitor

> **Scenario.** Over a long weekend, a statistics office analyst accidentally starts a cartesian join on an X-Large warehouse. It runs 60 hours and uses a quarter's budget, because its resource monitor only sends messages. Which safety rules do you set, from query timeouts to instant suspend, and who owns each one?

> **The idea:** A monitor that only sends messages doesn't stop anything. You need a time limit and a control that actually suspends.

#### Architectural answer

**1. Root cause / core challenge**

The analyst wrote one bad join. The platform let it run for 60 hours because three safety controls were missing or misunderstood.

- **The timeout had been raised.** `STATEMENT_TIMEOUT_IN_SECONDS` defaults to 172,800 seconds (2 days). Its maximum is 604,800 (7 days).
  - The value used is the lowest non-zero value from the session levels (account, user, session) and the warehouse.
  - With default settings, the query would have stopped at 48 hours, which is still far too long.
  - To reach 60 hours, someone must have raised the account or user value, and the warehouse value. This was probably for an old backfill (reload of past data).
  - The timeout counts waiting, compiling and running time.
- **Notify does nothing.** Notify-only monitors sent a message to administrators over a bank holiday.
  - Notifications are off by default. Only warehouse-level monitors can notify people who are not administrators.
  - Even `SUSPEND` would not have helped. It "waits for currently executing queries to finish". Only `SUSPEND_IMMEDIATE` cancels running statements.
- **The size of the cost.** Credits double with each size step, so X-Large uses 16 times more per hour than X-Small. 60 hours equals 960 X-Small hours.

**How to prove it:**

- Find the query in `QUERY_HISTORY`: total time, warehouse size and role.
- Run `SHOW PARAMETERS LIKE 'STATEMENT_TIMEOUT%'` `IN ACCOUNT`, `IN USER` and `IN WAREHOUSE`.
- Search query history for the `ALTER ... SET STATEMENT_TIMEOUT_IN_SECONDS` that raised it.
- The join step in the query profile shows far more output rows than input rows. That is the exploding join.

```mermaid
flowchart TD
  Q["Analyst query starts<br/>on ad hoc warehouse"] --> T{"Past the warehouse<br/>timeout?"}
  T -->|"Yes"| C1["Cancelled by<br/>statement timeout"]
  T -->|"No"| A{"Alert: running<br/>over 30 minutes?"}
  A -->|"Yes"| N["Webhook to on-call,<br/>owner decides"]
  A -->|"No"| M{"Daily monitor<br/>threshold"}
  M -->|"90 percent"| S["SUSPEND,<br/>waits for running queries"]
  M -->|"100 percent"| SI["SUSPEND_IMMEDIATE,<br/>cancels running queries"]
```

**2. Production architectural fix**

1. **Now.** Cancel the query and put the account timeout back.
2. **Set timeouts at several levels.** The lowest non-zero value wins. So a low warehouse value limits everyone on that warehouse, and an analyst's `ALTER SESSION` cannot raise it.
   - Account: 4 hours (illustrative).
   - Warehouses for one-off queries: 1 hour, plus `STATEMENT_QUEUED_TIMEOUT_IN_SECONDS`.
   - Long ELT: raise both the ELT service user and the ELT warehouse, never the account.
3. **Watch every one-off query warehouse daily.** Monitors reset at 00:00 UTC.
   - Notify at 75%, `SUSPEND` at 90% and `SUSPEND_IMMEDIATE` at 100%.
   - Add up to five named people who are not administrators to the notification list, linked to the on-call rota.
   - The docs warn that monitors are "not intended for strictly controlling consumption on an hourly basis". Suspending can take time, even when immediate. Treat monitors as the last defence, not the first.
4. **Find long-running queries without relying on quotas.** A serverless alert every 15 minutes checks for queries running over 30 minutes on one-off query warehouses. It then calls `SYSTEM$SEND_SNOWFLAKE_NOTIFICATION` through a webhook integration.
   - Use the `INFORMATION_SCHEMA.QUERY_HISTORY` table function. The `ACCOUNT_USAGE` view can be up to 45 minutes late.
   - You can cancel automatically, but start with a human decision.
5. **Give the right size by default.** Analysts get a Medium warehouse. X-Large needs a separate role, given on request with a reason.
6. **Add an account budget** as a forecast for the quarter, which a person reads weekly.

```sql
ALTER ACCOUNT SET STATEMENT_TIMEOUT_IN_SECONDS = 14400;
ALTER WAREHOUSE wh_adhoc_xl SET STATEMENT_TIMEOUT_IN_SECONDS = 3600
  STATEMENT_QUEUED_TIMEOUT_IN_SECONDS = 600;
CREATE RESOURCE MONITOR rm_adhoc_xl WITH CREDIT_QUOTA = 200   -- illustrative
  FREQUENCY = DAILY START_TIMESTAMP = IMMEDIATELY
  TRIGGERS ON 75 PERCENT DO NOTIFY
           ON 90 PERCENT DO SUSPEND
           ON 100 PERCENT DO SUSPEND_IMMEDIATE;
ALTER WAREHOUSE wh_adhoc_xl SET RESOURCE_MONITOR = rm_adhoc_xl;
```

**3. Key trade-offs**

| Guardrail | Owner | Risk |
|---|---|---|
| Account and warehouse timeouts | Platform team | Stops a real long query. Set exceptions per user |
| Monitors and quotas | FinOps sets the numbers. Platform (ACCOUNTADMIN) creates them | A daily quota that is too tight stops work at 16:00 |
| Long-runner alert | On-call engineer | Too many alerts if limits ignore ELT |
| Warehouse size access | Data domain lead | Slower one-off work |
| Query hygiene | Analyst, using the profile | Needs training, not tools |

The analyst is not the control. The system let one keystroke spend a quarter's money.

#### Follow-up question and quick answer

> **Follow-up:** Your account timeout is 4 hours and the ELT warehouse is set to 8 hours. What limit does the nightly load get?
>
> **Quick answer:** It gets 4 hours, because the lowest non-zero value from the session levels and the warehouse wins. Set the ELT service user to 8 hours as well. The one-off query warehouses keep their own lower limit.

> 🔗 **Go deeper:** [Find and fix the warehouse that never sleeps](#de-warehouse-showdown/h-1-snowflake-find-and-fix-the-warehouse-that-never-sleeps) · [Data FinOps](#de-quality-governance/h-data-finops-where-the-60k-goes)

### Q709. Query acceleration or a dedicated warehouse

> **Scenario.** An online marketplace's analysts run rare one-off scans over 40 TB of click data that slow the shared Large warehouse for everyone. One architect proposes the query acceleration service, another a separate X-Large warehouse. Which query types does acceleration help, how would you prove it, and what would you check in the current docs?

> **The idea:** Separating heavy scans protects other users. Acceleration speeds up some kinds of scan. These solve different problems.

#### Architectural answer

**1. Root cause / core challenge**

The two architects are solving different problems.

- **Competition for resources.** The 40 TB scans fill the slots of the shared Large warehouse and push data out of its local cache. So BI queries wait and run cold. Only separation fixes that.
- **Slow scans.** The scans themselves take long. Acceleration can fix that, for the right kinds of query.

**What the query acceleration service (QAS) does.** It moves parts of a suitable query to shared serverless compute. The docs name two kinds:

- **Large scans with a summary or a filter that removes most rows**, for example sessions per campaign over 90 days.
- **Large scans that insert or copy many rows.**

**What makes a query unsuitable:**

- not enough partitions (data blocks) in the scan;
- filters that do not remove enough rows, or a `GROUP BY` with too many distinct values;
- functions that give a different result each time, such as `SEQ` or `RANDOM`.

QAS decides for itself which queries with `LIMIT` it can speed up.

**What QAS does not help.** Joins, sorts and window functions over the scanned rows still run on the warehouse. A query that spills a huge join gets little benefit.

**Billing and controls.** QAS needs Enterprise Edition. It bills as serverless credits, per second, separately from the warehouse. The scale factor limits it as a multiple of warehouse size. The default is 8, and 0 removes the limit.

The CREATE WAREHOUSE reference lists `ENABLE_QUERY_ACCELERATION` as TRUE by default for standard warehouses. The QAS guide names Gen2 and multi-cluster standard warehouses. So run `SHOW WAREHOUSES` first. The shared Large may already be speeding up these scans.

**How to prove it, before anyone buys anything:**

```sql
-- Per slow query from last month
SELECT PARSE_JSON(SYSTEM$ESTIMATE_QUERY_ACCELERATION('<query_id>'));

-- Warehouse-wide: how much ad hoc time is eligible at all
SELECT warehouse_name, COUNT(*) AS queries,
       SUM(eligible_query_acceleration_time) AS eligible_s
FROM snowflake.account_usage.query_acceleration_eligible
WHERE start_time >= DATEADD(day, -30, CURRENT_DATE)
GROUP BY 1 ORDER BY 3 DESC;
```

The estimate gives predicted times for each scale factor, or an `ineligibleReason` such as `NO_LARGE_ENOUGH_SCAN`. The column names in the second query are shape only, so check them against the current view reference.

**2. Production architectural fix**

1. **Separate first.** Create `wh_adhoc_clickstream`, Large to start. Give it a short auto-suspend, a 1-hour statement timeout and its own resource monitor. The shared Large goes back to BI and ELT. This alone ends the "slows everyone" complaint, whatever the scans cost.
2. **Fix data skipping before adding compute.**
   - Check `PARTITIONS_SCANNED` against `PARTITIONS_TOTAL` in `QUERY_HISTORY`. If queries with date limits scan most of 40 TB, the table layout or the query filters are the problem.
   - Cluster or rebuild by event date. Add search optimisation only for proven single-item lookups, such as a session ID.
3. **Trial QAS on the separate warehouse.**
   - Set it on or off yourself, with a modest scale factor (4 is illustrative). Do not rely on the default. Run it for two weeks.
   - Compare with two weeks before:
     - p50 and p95 run time;
     - `QUERY_ACCELERATION_PARTITIONS_SCANNED` in `QUERY_HISTORY`;
     - credits from `QUERY_ACCELERATION_HISTORY` plus warehouse use.
   - The query profile shows "Partitions scanned by service".
4. **Trial the X-Large the same way**, replaying the same queries. Credits double per size step, so it must roughly halve run time to break even. Queries limited by scanning often scale. Queries with many joins may not.
5. **Pre-sum repeated shapes.** Put daily sessions by campaign and funnel steps into dynamic tables. Then a "one-off" query is rarely a raw 40 TB scan.
6. **Check in the current docs:**
   - which queries suit QAS, which Snowflake says it is expanding;
   - whether Gen2 warehouses are available in your Azure region;
   - Adaptive Warehouses. They are GA in select Azure regions on Enterprise. They replace size, multi-cluster and QAS settings with `MAX_QUERY_PERFORMANCE_LEVEL` and `QUERY_THROUGHPUT_MULTIPLIER`.

**3. Key trade-offs**

| Option | Helps | Watch |
|---|---|---|
| Dedicated warehouse (any size) | Separation, guaranteed | Idle cost if auto-suspend is long |
| QAS | Filtering or summing scans that come in bursts | A separate serverless bill. Resource monitors don't see it, budgets do |
| X-Large | Every kind of query, including joins | Double the rate of a Large. Must halve run time |
| Better pruning | Everything, permanently | Clustering credits on a 40 TB table |

The likely answer is a separate warehouse with QAS for the few suitable queries, and better data skipping for the rest.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the scale factor to 0 so analysts are never slowed?
>
> **Quick answer:** Zero removes the upper limit. So one badly filtered but suitable query can use unlimited serverless credits. Resource monitors cannot stop it. Set a limit yourself and put query acceleration in a custom budget.

> 🔗 **Go deeper:** [Micro-partitions and pruning](#de-warehouse-showdown/h-micro-partitions-and-pruning) · [Caches: why the second query is cheaper](#de-warehouse-showdown/h-caches-why-the-second-query-is-cheaper)

## Micro-partitions, clustering, Time Travel and zero-copy cloning (Q710–Q718)

Snowflake stores tables in small blocks called **micro-partitions**. These cases cover skipping blocks, recovering old data and copying tables by reference.

### Q710. Random device UUID clustering key never converges

> **Scenario.** A factory sensor platform clusters (sorts) its 30 TB table, loaded by Snowpipe from 40,000 devices, on device_uuid. Clustering credits run all day, clustering depth never improves, and time range queries still scan 90% of micro-partitions. What is wrong with the key? How do you choose and test a better one?

> **The idea:** Clustering helps only when the key matches how you filter and doesn't fight the order data arrives in. A random key never settles.

#### Architectural answer

**1. Root cause / core challenge**

The key works against both the order data arrives in and the query filters.

- **Data arrives in time order.** Snowpipe loads all the time. Each file holds a few minutes of readings from thousands of devices. With no key at all, new micro-partitions (small data blocks) arrive roughly in time order. That already lets time queries skip most data.
- **Random UUIDs (random IDs) never settle.** Every new block covers almost the whole `device_uuid` range. So each small load overlaps nearly everything already sorted. The clustering service is always behind, and depth (how much blocks overlap) never gets better. You pay credits all day.
  - The docs warn that a column with a very large number of distinct values "is typically not a good candidate" as a key directly.
  - Clustering Classic uses only the first 5 bytes of each key column. Here that start is completely random.
- **Re-sorting destroys the time order.** Grouping rows by device mixes months of readings into each rewritten block. A query for "last 6 hours" can no longer skip anything, so 90% of blocks are scanned.
- **Under Optima Clustering the cost is worse.** It bills by the volume of data loaded times an overlap factor. Loads that only add rows, clustered by load time, score near 0. Random keys score near 1.

**How to prove it:**

- `SYSTEM$CLUSTERING_INFORMATION('sensor', '(device_uuid)')` shows a high `average_depth` and `average_overlaps`. It also says whether the table runs on Optima or Classic.
- Pass a possible new key, for example `'(TO_DATE(event_ts))'`. The function accepts any columns, whether they are keys or not.
- `AUTOMATIC_CLUSTERING_HISTORY` shows steady credits all day.
- `PARTITIONS_SCANNED` against `PARTITIONS_TOTAL` in `QUERY_HISTORY` is about 0.9 for time-range queries.
- Check which filters the most common `QUERY_PARAMETERIZED_HASH` groups (queries of the same shape) use.

**2. Production architectural fix**

1. **Stop the spending.** On a Classic table, run `ALTER TABLE sensor SUSPEND RECLUSTER`. On Optima, drop the key, because the docs say suspend and resume is not cost-effective there.
2. **Choose a key that matches arrival order and the query filters.**
   - Use `TO_DATE(event_ts)`. It gives only one value per day and keeps the order. New data lands almost in the right place.
   - Add one column with few distinct values that queries filter on, such as site or device type.
   - The docs advise ordering columns from fewest to most distinct values, with 3–4 columns at most. So test both orders.
   - Clustering then only repairs late data from devices that stored readings while offline. That is cheap.
3. **Test on a sample before touching 30 TB.**
   - Build 60 days (illustrative) of data twice with CTAS (create a table from a query). Once use `ORDER BY` the new key, and once keep the current layout.
   - Run the 20 most frequent query shapes against both. Compare `PARTITIONS_SCANNED` against `PARTITIONS_TOTAL`, run time, and the clustering information.
4. **Estimate, then apply.**
   - Run `SYSTEM$ESTIMATE_AUTOMATIC_CLUSTERING_COSTS` (actual costs "can vary by up to 100%").
   - Then choose one of two ways:
     - Let clustering rewrite the table under the new key.
     - Or rebuild with a sorted CTAS in a quiet period and run `ALTER TABLE ... SWAP WITH`. Use `COPY GRANTS`, and pause the pipe during the swap.
   - Since 1 September 2026, newly clustered tables use Optima. The docs do not say whether changing the key moves an old table off Classic. So check `SYSTEM$CLUSTERING_INFORMATION` afterwards.
5. **Serve device lookups in another way.** "One device over 30 days" is an exact-match lookup. Search optimisation on `device_uuid`, or Optima Indexing on Gen2 warehouses, fits it better than clustering. Its upkeep cost grows with the data loaded, so estimate it first.
6. **Safety rule.** A weekly task records clustering depth and the share of blocks scanned for the top tables. It alerts when time-range queries scan more than an agreed share (20% is illustrative).

```sql
ALTER TABLE sensor SUSPEND RECLUSTER;          -- Classic only
SELECT SYSTEM$CLUSTERING_INFORMATION('sensor', '(TO_DATE(event_ts), site_id)');
ALTER TABLE sensor CLUSTER BY (TO_DATE(event_ts), site_id);
-- After a week: pruning ratio for time-range queries
SELECT query_parameterized_hash,
       AVG(partitions_scanned / NULLIF(partitions_total, 0)) AS scan_ratio
FROM snowflake.account_usage.query_history
WHERE start_time >= DATEADD(day, -7, CURRENT_DATE) AND query_text ILIKE '%sensor%'
GROUP BY 1 ORDER BY 2 DESC;
```

**3. Key trade-offs**

- **A date key against a device key.** The date key serves the main time-range queries with little upkeep. Device queries can no longer skip data. Search optimisation brings that back, at its own serverless cost.
- **Coarse against fine.** Prefer `TO_DATE`, unless most queries cover less than a day. Then test an hourly value.
- **Re-sort in place against a sorted rebuild.** In place needs no downtime. The rebuild is predictable but needs a time slot for the swap, and you must pause the pipe.

#### Follow-up question and quick answer

> **Follow-up:** Why not just use `CLUSTER BY AUTO` and let Snowflake choose?
>
> **Quick answer:** The release notes list Optima automatic key selection as GA (fully released) from 4 December 2026. Snowflake may change the key over time. You must drop the existing key first. Test it with the same share-of-blocks-scanned measure, because a key you cannot predict is also a bill you cannot predict.

> 🔗 **Go deeper:** [Clustering keys and automatic clustering](#de-warehouse-showdown/h-clustering-keys-and-automatic-clustering) · [Diagnose and fix pruning](#de-warehouse-showdown/h-2-snowflake-diagnose-and-fix-pruning)

### Q711. Scattered MERGE churn on a balance table

> **Scenario.** Every 15 minutes, a card company MERGEs 2% changed rows, spread over almost every micro-partition (small data file), into a 5 TB balance table. Each MERGE rewrites most of the table, clustering never settles, and storage with Time Travel grows 40 TB a month. What is happening, and how do you redesign the updates?

> **The idea:** A micro-partition is never edited in place. Changing one row rewrites its whole block, and old blocks are still stored.

#### Architectural answer

**1. Root cause / core challenge**

Snowflake does not edit a micro-partition in place. When a MERGE changes one row, Snowflake writes the whole block holding that row again as a new block. The old block is then kept for data protection.

First it is in Time Travel (old data you can still read) for the table's retention period. Then it is in Fail-safe (Snowflake's last-resort copy) for 7 days. Snowflake charges storage in all three states.

So "2% of rows" is the wrong number to look at. What matters is the share of blocks that hold at least one changed row.

- Each block holds 50–500 MB of uncompressed data, so thousands of rows.
- Say the changed accounts are random.
  - The chance that a 1,000-row block has no change is 0.98^1000.
  - That is in practice zero.
- So every MERGE rewrites close to the whole 5 TB, 96 times a day.

Three costs add up:

- **History.** Stored history ≈ bytes rewritten per day × (retention days + 7). It grows until that period is full. Snowflake's own example: a 200 GB table with every row updated 20 times a day holds about 4 TB of Time Travel and 28 TB of Fail-safe.
- **Clustering.** Each rewrite puts rows down in the MERGE's output order. So the sorting is undone every 15 minutes. The docs say "the more frequently a table changes, the more expensive it will be to keep it clustered".
  - Clustering Classic charges serverless credits to sort it again. Its own rewrites add more history.
  - Tables clustered since 1 September 2026 use Optima Clustering. Older ones stay on Classic. Optima bills the loaded volume times an overlap factor. Updates that change key values score 1, the full rate.
  - Neither version makes random changes cheap.
- **Compute.** The MERGE joins the changes against the whole target table. The changed keys fall inside every block's lowest-to-highest range, so no block can be skipped.

**How to prove it:**

- In the MERGE's query profile, partitions scanned ≈ partitions total, and bytes written ≈ table size.
- In `ACCOUNT_USAGE.TABLE_STORAGE_METRICS`, `TIME_TRAVEL_BYTES` and `FAILSAFE_BYTES` are many times `ACTIVE_BYTES`. Snowflake documents this as the sign of a table with heavy change.
- `AUTOMATIC_CLUSTERING_HISTORY` shows credits for this table every hour.

**2. Production architectural fix**

1. **Stop the harm (day 1).** Run `ALTER TABLE balance SUSPEND RECLUSTER`. After the change log from step 2 exists, lower the table's `DATA_RETENTION_TIME_IN_DAYS` to 1. Check that `MIN_DATA_RETENTION_TIME_IN_DAYS` does not override it. You cannot shorten Fail-safe's 7 days.
2. **Add rows, do not update them.** Write each 15-minute batch into an insert-only change log (account ID, balance, effective time, batch ID). Inserts create new blocks and rewrite none. So the log is cheap to protect with normal retention.
3. **Show current balances as base plus changes.** A view returns the newest change row for each account if there is one. If not, it returns the row from the base table.
4. **Merge rarely.** Once a night, one MERGE moves the changes into the base. Or you rebuild the base and replace it with `SWAP WITH`. That is one rewrite a day instead of 96. With the same retention, history shrinks about 96 times.
5. **Keep changes together where the data allows.** Cluster the base by account so the nightly join can skip blocks. Sometimes changes follow time (open statement periods, recent activity). Then store balances as a dated fact table, one row per account per day. Updates then touch only recent blocks. Truly random accounts will not group together. That is why how often you write matters most.
6. **Match protection to value.** For tables with heavy change, Snowflake's docs suggest a transient table (no Fail-safe) with zero retention, copied regularly into a permanent table. Here the change log is the permanent record, and you can rebuild the base. So the base can be transient.
7. **Safety rule.** Alert when `FAILSAFE_BYTES ÷ ACTIVE_BYTES` passes a set limit. Add a design-review rule: no frequent MERGE into tables of many terabytes.

```mermaid
flowchart LR
  S["Card platform<br/>changes every 15 min"] --> L["Change log<br/>insert-only, permanent"]
  L --> V["Current balance view<br/>base plus latest delta"]
  B["Balance base<br/>transient, clustered by account"] --> V
  L --> C["Nightly compaction<br/>one MERGE or rebuild and SWAP"]
  C --> B
  V --> R["Risk and BI queries"]
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Change log plus nightly compaction | About 96 times less rewriting, small history | Reads join base and changes. Someone must own the view logic |
| Transient base, zero retention | No Time Travel or Fail-safe on the heavy changes | No UNDROP (undo of a drop). To recover, you rebuild from the log |
| Keep 15-minute MERGE, cluster by account | No redesign | Still rewrites most blocks while changes are random |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the 15-minute MERGE and just set retention to 0?
>
> **Quick answer:** That removes Time Travel. But a permanent table still keeps every replaced block in Fail-safe for 7 days. History stays at about 7 days of full rewrites, roughly 96 × 7 = 672 copies of the table. Only fewer rewrites, or a transient table with no Fail-safe, removes that.

> 🔗 **Go deeper:** [Micro-partitions and pruning](#de-warehouse-showdown/h-micro-partitions-and-pruning) · [Clustering keys and automatic clustering](#de-warehouse-showdown/h-clustering-keys-and-automatic-clustering) · [Time travel and the two retention clocks](#de-delta-streaming/h-time-travel-and-the-two-retention-clocks)

### Q712. Phone number lookups in a 60 TB call table

> **Scenario.** A telecom support tool finds call records by phone number in a 60 TB table sorted by call date, and each search takes 40 s. Do you add search optimisation, a materialized view with another clustering key, or a separate serving store? What does each cost to keep up to date?

> **The idea:** Blocks can be skipped only when their value ranges differ. A lookup on another column needs extra help or a separate store.

#### Architectural answer

**1. Root cause / core challenge**

Snowflake skips blocks using each block's lowest and highest value per column. Clustering by call date makes the date ranges narrow. But every block holds phone numbers from the whole range of numbers. So a phone filter skips nothing. Each lookup reads the phone column of every block in 60 TB.

The type of work is also wrong for this. Care agents send many small lookups that must be fast, each returning tens of rows. That is serving an application, not analysis. So judge every option on response time, many users at once and running cost, not only on less scanning.

**How to prove it:**

- The query profile shows partitions scanned ≈ partitions total.
- `SYSTEM$CLUSTERING_INFORMATION('care.call_record', '(caller_number)')` shows a very high average depth.
- Look at the profile's query insights. On Gen2 standard warehouses, Optima Indexing may already build hidden indexes for repeated single lookups, at no extra cost. But it works "on a best-effort basis". For guaranteed fresh results the docs point to search optimisation.
- Check the filters. Lookups often use both the caller and callee columns. A `CAST` or a formatting function on the column stops search optimisation being used. So store numbers in one standard format, such as E.164.

**2. Production architectural fix**

Compare the three options on cost to build, cost to keep up to date, and fit:

1. **Search optimisation (an extra structure for fast lookups), the first move.**
   - It needs Enterprise Edition. Use `ADD SEARCH OPTIMIZATION ON EQUALITY(caller_number, callee_number)`. This builds a search path beside the table and leaves the date clustering alone.
   - **Fit:** it helps columns with about 100,000 or more distinct values, and queries that run "a few seconds or longer". Phone numbers fit both.
   - **Storage:** usually about a quarter of the table, so about 15 TB here (illustrative). It can be nearly the full table size when almost every value is different.
   - **Keeping it up to date:** this is serverless work, roughly in line with the data added or changed. Call records are mostly added, not changed. So this is the cheapest of the three to keep current.
   - **Limits:** the first build can take a long time, and it does not help Time Travel queries.
2. **Materialized view (a stored query result) clustered by phone number.**
   - It also needs Enterprise Edition. It can read one table only, with no joins, and only functions that always give the same result. So you cannot keep a moving "last 13 months" window with `CURRENT_DATE`.
   - **Storage:** a second copy of every column in the view. That could be a large part of 60 TB.
   - **Keeping it up to date:** background upkeep bills to `MATERIALIZED_VIEW_MAINTENANCE`, which resource monitors cannot control. Clustering the view by phone adds more charges. Each day's calls fall across every phone range, so the view is re-sorted all the time. The docs do not say whether Optima's billing by loaded data applies to materialized views, so check.
   - **Verdict:** for data that is mostly added, this is the most expensive option to keep current.
3. **A separate store to serve the application.**
   - Copy the last N months into Azure Cosmos DB or Azure SQL Database, keyed by phone number.
   - In Cosmos DB, one call-centre number can grow past a 20 GB logical partition (one key's storage limit). Use a two-level key of number then month (see [Q655](#sa-m14/h-q655-choosing-keys-for-account-shipment-and-depot-lookups)).
   - Feed it from the source event stream, not from Snowflake.
   - **Keeping it up to date:** a second system, a pipeline, copy delay, and a second copy of sensitive call data. That copy needs its own retention and access rules.
   - **Gain:** reads in milliseconds, many users at once, and no warehouse running for every agent query.
4. **Serving from inside Snowflake.** The docs list hybrid tables as GA on Azure for single-row reads by index. Interactive tables aim for queries under a second, so check their status and Azure regions. Both are still copies that need their own upkeep.

**Plan:**

- Estimate first, then turn it on. Give the care tool its own small warehouse and measure p95 response time (95% of queries are faster).
- Do you need answers under a second for hundreds of users at once? Or must the tool work with no warehouse running? Then add the serving store.
- You can undo search optimisation. Drop it and you stop paying.

```sql
-- Shape only — check the current docs
SELECT SYSTEM$ESTIMATE_SEARCH_OPTIMIZATION_COSTS('care.call_record',
  'EQUALITY(caller_number, callee_number)');   -- build, storage and monthly maintenance
ALTER TABLE care.call_record
  ADD SEARCH OPTIMIZATION ON EQUALITY(caller_number, callee_number);
SHOW TABLES LIKE 'CALL_RECORD' IN SCHEMA care;   -- watch search_optimization_progress
```

The docs warn that real costs can differ from the estimate by up to 50%, and sometimes by several times. Check the bill after a month.

**3. Key trade-offs**

| Option | Read latency | Cost to keep current | Choose when |
|---|---|---|---|
| Search optimisation | Seconds | Low for added rows, plus about 25% extra storage | First step, same data, easy to undo |
| Materialized view clustered by phone | Seconds | High: upkeep plus re-sorting | Rarely: only for tables that change slowly |
| Serving store | Milliseconds | A second system and pipeline | Many agents, strict SLA, always-on tool |

#### Follow-up question and quick answer

> **Follow-up:** Agents also search by the last six digits. Does your choice still hold?
>
> **Quick answer:** Search optimisation also speeds up part-of-text searches with its substring method. But that costs more storage and upkeep than exact match, so estimate it separately. In a serving store, add a column with the digits reversed, or the last digits, and index it. Do not use a LIKE that starts with a wildcard.

> 🔗 **Go deeper:** [Micro-partitions and pruning](#de-warehouse-showdown/h-micro-partitions-and-pruning) · [CQRS, explained simply](#services-data/h-cqrs-explained-simply)

### Q713. Nightly CREATE OR REPLACE under 90-day retention

> **Scenario.** A parcel company rebuilds 2 TB snapshot tables every night with CREATE OR REPLACE, with 90-day keeping set on the whole account. Now 60% of stored data is in Time Travel and Fail-safe (old copies). Why does rebuilding cause this? How do you redesign keeping rules with transient tables and per-object settings?

> **The idea:** Replacing a table drops the old one, but Time Travel keeps it. Rebuilding every night stacks up old copies you pay for.

#### Architectural answer

**1. Root cause / core challenge**

The docs say `CREATE OR REPLACE TABLE` is the same as `DROP TABLE` followed by `CREATE TABLE`, done as one step. The dropped table "is not permanently removed". It stays in Time Travel, you can bring it back, and you pay for its storage.

So every night each snapshot table leaves behind a full 2 TB old version:

- 90 days in Time Travel, taken from the account default;
- then 7 days in Fail-safe.

A new CTAS (create a table from a query) writes all-new blocks, so the versions share nothing. In a steady state, for one snapshot table:

- History is about 97 × 2 TB = 194 TB.
- Live data is only 2 TB.
- This is illustrative, and assumes each rebuild is full size.

A few such tables are enough to make 60% of the account's bytes history.

Two side effects:

- Replacing a table drops its record of changes. So any stream on a snapshot table goes stale (unusable) every night.
- Retention above 1 day needs Enterprise Edition or higher, because Standard allows only 0 or 1.

**How to prove it:**

- `ACCOUNT_USAGE.TABLE_STORAGE_METRICS` keeps one row per table version. `CREATE OR REPLACE` creates a new version. The current one has a null `TABLE_DROPPED`. Dropped versions stay listed for as long as they cost storage.
- Count versions and add up bytes per `TABLE_NAME`. The view can be up to 90 minutes late.

**2. Production architectural fix**

1. **Sort the tables into types.** A snapshot rebuilt from permanent sources inside Snowflake is derived data (made from other data). The docs keep transient tables for "data that can be recreated", and this fits. Raw loaded data, ledgers and anything with no other copy stay permanent.
2. **Move snapshots to a transient schema.** Tables created in a transient schema are transient. They have no Fail-safe and allow 0 or 1 day of Time Travel. You cannot change a table to transient in place, so recreate it once with CTAS. `CREATE OR REPLACE` can stay, with `COPY GRANTS`:
   - with retention 0, the replaced version is deleted;
   - with retention 1, you keep yesterday's version as a cheap way back, about 2 TB per table.
3. **Set retention by rule, not by account default.**
   - Lower the account's `DATA_RETENTION_TIME_IN_DAYS` to 1.
   - Set 90 clearly on the databases or schemas that need it, such as raw loaded data and the billing ledger.
   - Check `MIN_DATA_RETENTION_TIME_IN_DAYS`. If it is 90, it wins, because the value used is the larger of the two.
4. **If the business needs "the snapshot as of date X"**, for example for claims disputes, do not rely on 90 dropped copies in Time Travel. Write an insert-only history table keyed by snapshot date that stores only changed rows. Or keep month-end clones (copies) under a named rule. Snowflake Backups (on all editions) give point-in-time copies that you control, but they do not support transient tables.
5. **Clean up the old history.**
   - Lowering retention moves data still inside the old window, for live objects, into Fail-safe.
   - The docs say changing a schema's or database's retention does not affect child objects already dropped. Expect old versions to disappear over up to 97 days.
   - To delete them sooner, you must UNDROP each version (rename the current table first), set retention to 0 and drop it again. Each then still spends 7 days in Fail-safe. Write a script only if the saving is worth the effort.
6. **Safety rule.** Add a CI or dbt rule that allows `CREATE OR REPLACE` only in transient schemas. Add a monthly report of history size compared with live size for each schema.

```sql
-- Shape only — check the current docs
ALTER ACCOUNT SET DATA_RETENTION_TIME_IN_DAYS = 1;
ALTER DATABASE raw    SET DATA_RETENTION_TIME_IN_DAYS = 90;
CREATE TRANSIENT SCHEMA analytics.snap DATA_RETENTION_TIME_IN_DAYS = 0;
CREATE OR REPLACE TABLE analytics.snap.parcel_daily COPY GRANTS AS
  SELECT * FROM analytics.core.parcel_status_v;   -- transient, because the schema is

SELECT table_name, COUNT(*) AS versions,
       SUM(time_travel_bytes + failsafe_bytes) / POWER(1024, 4) AS history_tib
FROM snowflake.account_usage.table_storage_metrics
GROUP BY table_name ORDER BY history_tib DESC LIMIT 20;
```

**3. Key trade-offs**

- **Transient snapshots.** They remove nearly all history cost. But there is no Fail-safe, and to recover you rebuild from the source. So the rebuild must be reliable and fit inside your RTO (the time allowed to recover).
- **Retention 1 against 0.** One day lets you UNDROP, for one extra version per table. Zero is cheapest, but a bad build leaves nothing to fall back on.
- **Account default of 1.** This protects the next team that would get 90 days by accident. But every important database must now set its retention clearly, so check this.
- **History table against Time Travel.** A history table takes work. But you get a record you can query and control, not just an undo store.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the snapshots permanent and just set their retention to 0?
>
> **Quick answer:** Then each replaced version skips Time Travel but still spends 7 days in Fail-safe, about 7 × 2 TB = 14 TB per table. A transient table with retention 0 leaves nothing behind. For data you can rebuild, that is the right level of protection.

> 🔗 **Go deeper:** [Time Travel and Fail-safe](#de-warehouse-showdown/h-time-travel-and-fail-safe) · [Retention, time travel and VACUUM](#de-cheatsheet/h-retention-time-travel-and-vacuum) · [FinOps per platform, without prices](#de-warehouse-showdown/h-finops-per-platform-without-prices)

### Q714. Recovering from an UPDATE without a WHERE clause

> **Scenario.** At 10:05, an engineer at an insurer runs an UPDATE with no WHERE clause on the 400-million-row policy table. It is noticed at 15:30, after streams, tasks and dashboards have used the bad data. Explain recovery with Time Travel, what you do about later tables, and why Fail-safe is not in your plan.

> **The idea:** **Time Travel** lets you read a table as it was, but only for a set time. You must also repair everything that read the bad data.

#### Architectural answer

**1. Root cause / core challenge**

There are three problems, and a simple restore solves only the first.

1. **The base table.** The micro-partitions (small data blocks) from before 10:05 are still in Time Travel (old data you can still read). But the clock is running. With the default 1-day retention, they expire around 10:05 tomorrow.
2. **The spread.** Each stream (a record of table changes) saw 400 million `DELETE` and `INSERT` pairs with `METADATA$ISUPDATE` set to TRUE. Tasks (scheduled jobs) read them, and a stream's read position only moves forward. So derived tables, summaries, extracts and BI (business reporting) datasets now hold the damage.
3. **Real work since then.** Five and a half hours of new policies, policy changes and cancellations happened after 10:05. Simply rolling back to 10:04 destroys them. The same problem happens with the Cosmos DB restore in [Q690](#sa-m14/h-q690-point-in-time-restore-after-2-million-deletes).

**How to prove the scope:**

- Find the statement in `QUERY_HISTORY` and note its query ID, start and end. `STATEMENT =>` accepts only IDs from the last 14 days.
- Use task history and `ACCESS_HISTORY` to list every run and object fed from the table since 10:05.

```mermaid
flowchart TD
  A["Suspend task graph<br/>and outbound exports"] --> B["Extend retention<br/>on policy table to 7 days"]
  B --> C["Clone policy table<br/>BEFORE the bad statement"]
  C --> D["CHANGES since the update<br/>lists legitimate later edits"]
  D --> E["MERGE repair in place<br/>restore overwritten columns"]
  E --> F["Streams carry the correction<br/>to upsert consumers"]
  E --> G["Rebuild append-only<br/>history and aggregates"]
  F --> H["Resume tasks, reconcile counts,<br/>refresh BI, notify recipients"]
  G --> H
```

**2. Production architectural fix**

1. **Contain (minutes).** Suspend the root (first) task of every task chain that reads the policy stream. Pause exports and put a warning on the dashboards. Remove the role that allowed one-off writes. The system let a person run an UPDATE in production, so this was not one person's fault.
2. **Buy time.** Raise the table's `DATA_RETENTION_TIME_IN_DAYS` to 7 (Enterprise). The docs say data already in Time Travel is then kept for the longer period. Data that has already expired does not come back.
3. **Save the good state.**
   - Clone (copy without duplicating storage) the table `BEFORE (STATEMENT => ...)`. It is instant. Clone the current state too, for investigation.
   - `BEFORE` means just before the statement finished. So changes saved by other sessions while the UPDATE ran are kept. That is what you want here.
4. **Find the real changes.** A stream exists, so change tracking is on. The `CHANGES` clause, read from a time just after the UPDATE was saved, lists the inserts, updates and deletes made since.
5. **Repair in place, not with a swap.**
   - MERGE the overwritten columns back from `policy_pre`. Leave out rows changed after the incident, and check those rows by hand.
   - Rows added after 10:05 were never damaged. Rows deleted since then stay deleted.
   - Avoid `SWAP WITH`. It loses 5.5 hours of writes, and the docs do not say what it does to streams. A rename does not break a stream. So assume the stream follows the damaged table to its new name.
6. **Downstream (the systems fed from this table).**
   - The repair is itself an update. So the stream will carry a second wave of 400 million changes.
   - Consumers that upsert (insert or update) the latest state fix themselves when you resume them.
   - Consumers that only add rows recorded the damage as new rows: history tables, SCD2 dimensions (tables that keep old versions) and audit facts. Delete those rows by batch ID or load time, or rebuild them from the repaired table.
   - Dynamic Tables refresh themselves. Refresh Power BI imported models. Tell people who received extracts that their copies were wrong.
7. **Why Fail-safe is not in the plan.**
   - Only Snowflake Support can recover data from Fail-safe, "on a best-effort basis", in "several hours to several days".
   - It starts only when Time Travel ends, and the data is still in Time Travel.
   - For the most important tables, use Snowflake Backups with an hourly rule (the shortest schedule is 60 minutes) as a backup that you control.

```sql
-- Shape only — check the current docs
CREATE TABLE ins.policy_pre CLONE ins.policy BEFORE (STATEMENT => '<bad query id>');
CREATE TABLE ins.policy_later AS
  SELECT DISTINCT policy_id FROM ins.policy
  CHANGES (INFORMATION => DEFAULT) AT (TIMESTAMP => '<update end time>'::timestamp_ltz);
MERGE INTO ins.policy p
USING (SELECT o.* FROM ins.policy_pre o
       WHERE o.policy_id NOT IN (SELECT policy_id FROM ins.policy_later)) o
  ON p.policy_id = o.policy_id
WHEN MATCHED THEN UPDATE SET p.premium = o.premium;   -- the column(s) the UPDATE set
```

**3. Key trade-offs**

- **In-place MERGE against SWAP.** A MERGE keeps real writes and stream links. But it rewrites all 400 million rows again and sends a second wave downstream. A swap is instant but loses work.
- **Repairing downstream against rebuilding it.** A repair is cheaper when consumers upsert. A rebuild is safer when the logic only adds rows or sums them.
- **Seven-day retention on core tables.** It costs Time Travel storage on every update, all year. But 1 day is too short for problems noticed late.

#### Follow-up question and quick answer

> **Follow-up:** What if it had been spotted three days later, with 1-day retention?
>
> **Quick answer:** Time Travel ended at about 10:05 the next day. So the old blocks are now in Fail-safe until about day 8. Open a Support case at once, but expect it to be best-effort, slow and billed as serverless compute. At the same time, restore from a Snowflake Backup or rebuild from the source system. That is why core tables get 7 days or more plus a backup rule.

> 🔗 **Go deeper:** [Time Travel and Fail-safe](#de-warehouse-showdown/h-time-travel-and-fail-safe) · [Zero-copy clone](#de-warehouse-showdown/h-zero-copy-clone)

### Q715. Erasure versus Time Travel, Fail-safe and clones

> **Scenario.** A European online learning platform deletes a learner's rows within 30 days of a deletion request. But the data protection officer finds the data can still be recovered through Time Travel. It is also held in Fail-safe and sits in 12 developer copies (clones). How do you design deletion the regulator accepts, and what recovery do you give up?

> **The idea:** Deleted rows can survive in history, recovery copies and clones. Real deletion needs a plan for each of these.

#### Architectural answer

**1. Root cause / core challenge**

A `DELETE` in Snowflake writes new blocks without the learner's rows. The old blocks still hold this learner along with many others. They follow the usual path:

- Time Travel for the table's retention period;
- then 7 days of Fail-safe, where only Snowflake can recover data.

Clones (copies that share storage) make it worse:

- A clone shares blocks with its source. After the source deletes, the clone still points at the old blocks. The source keeps paying for them as `RETAINED_FOR_CLONE_BYTES`, "because clones or WORM backups … still reference them".
- Each clone is its own table with its own retention. A delete in the source does not reach it.

Retention-locked backups cannot be deleted by any role, even ACCOUNTADMIN (the top admin role).

So "deleted within 30 days" is not the same as "cannot be recovered within 30 days". With 90-day account retention:

- The learner's data can be recovered for up to 30 + 90 + 7 = 127 days after the request.
- In the clones, it stays with no time limit.
- This is illustrative.

**How to prove it:**

- Group `TABLE_STORAGE_METRICS` by `CLONE_GROUP_ID` to find every clone of a table with PII (personal data).
- Run `SHOW BACKUP SETS`.
- Use `ACCESS_HISTORY` to find where learner columns were copied.

Does data held only in Fail-safe count as erased? Does leftover data with names replaced by codes count? The DPO (data protection officer), and perhaps the regulator, must decide. This is not legal advice. The architect's job is a time limit that is fixed, written down and backed by evidence.

**2. Production architectural fix**

1. **Clean up the 12 clones now.**
   - Set each clone's `DATA_RETENTION_TIME_IN_DAYS` to 0, then drop it. It goes straight to Fail-safe and is gone after 7 days.
   - Or run the same erasure on the clones that must stay.
2. **Stop cloning PII into dev.**
   - Dev gets a safe copy built with CTAS (create a table from a query). It has tokens (stand-in codes) instead of identifiers, made-up names, and no free text.
   - A raw clone with masking rules (hiding values) still holds the real PII. Masking applies only when data is read, and the rule's owner can change it.
   - A scheduled task drops dev copies older than 14 days.
3. **Keep identity apart from activity.**
   - Direct identifiers (name, email, date of birth) live in a small `learner_identity` table.
   - Progress, quiz and video records carry only a random learner token.
   - Erasure deletes the identity row. The records left in Time Travel, clones and backups can no longer be linked to the person.
   - Use crypto-shredding (delete the key so data cannot be read) for free text that may name the learner, such as essays and forum posts. Encrypt it per learner with keys in Key Vault, and delete the key on erasure.
4. **Shorten the window on identity tables.**
   - Set `DATA_RETENTION_TIME_IN_DAYS` to 1 on the identity schema. Fail-safe stays at 7 days for permanent tables.
   - Run erasure weekly, so every request is done by day 21. Then 21 + 1 + 7 = 29 days. After that, nothing can be recovered, inside the 30-day limit.
   - Staging (temporary loading) tables with PII become transient (no Fail-safe).
   - Check that `MIN_DATA_RETENTION_TIME_IN_DAYS` does not override any of this.
5. **Backups.**
   - Never put identity tables in a retention-locked backup set.
   - Make backups expire within the erasure window, because only the oldest backup in a set can be deleted.
   - Legal holds need a clear process to make exceptions to erasure.
6. **Outside Snowflake.** The erasure job also covers stage files, the ADLS (Azure Data Lake Storage) landing area, Power BI imported models and exports.
7. **Evidence.** Keep an erasure record for each request:
   - the tables changed, row counts and query IDs;
   - a calculated "unrecoverable after" date (delete time + retention + 7 days);
   - checks showing zero rows on the live tables and on remaining clones.
   The DPO writes the Fail-safe period into the records of processing and the privacy notice.

```sql
-- Shape only — check the current docs
ALTER SCHEMA lms.identity SET DATA_RETENTION_TIME_IN_DAYS = 1;
DELETE FROM lms.identity.learner_identity WHERE learner_token = :token;
DELETE FROM lms.identity.learner_keys     WHERE learner_token = :token;  -- crypto-shred
SELECT table_catalog, table_schema, table_name
FROM snowflake.account_usage.table_storage_metrics
WHERE clone_group_id IN (SELECT clone_group_id
                         FROM snowflake.account_usage.table_storage_metrics
                         WHERE table_name = 'LEARNER_IDENTITY')
  AND deleted = FALSE;                                                      -- live clones
```

**3. Key trade-offs**

- **Short retention on identity tables.** This makes recovery like [Q714](#sa-m15/h-q714-recovering-from-an-update-without-a-where-clause) weaker. But identity data is small and can be rebuilt from the learning platform's own records, so accept it.
- **Activity records keep normal retention.** They use codes instead of names, so the DPO must agree that leftover data with no link to a person is acceptable.
- **Crypto-shredding.** It reaches every copy, even backups. But it adds key management and decryption cost. A lost key means lost content.
- **Realistic dev data against privacy.** Made-up data misses some unusual cases. Masked production samples need DPO approval.

#### Follow-up question and quick answer

> **Follow-up:** Can you ask Snowflake to delete one learner from Fail-safe?
>
> **Quick answer:** The docs describe Fail-safe as a fixed 7-day period that only Support can recover from. I know of no documented way to delete one row from it. So the design plans for those 7 days and the DPO records them. Confirm with Snowflake if the regulator asks.

> 🔗 **Go deeper:** [Forgetting: GDPR by design](#rag-memory-security/h-forgetting-gdpr-by-design) · [Deleting a customer across services](#services-data/h-deleting-a-customer-across-services-privacy-requests) · [Evidencing erasure across backups](#sa-m14/h-q691-evidencing-erasure-across-backups-and-a-lakehouse-copy)

### Q716. Clone storage drift across 15 developer environments

> **Scenario.** A software company clones its 200 TB production database every night for 15 developer environments. Storage is flat in the first week, but after three months it is up 70% and nobody knows which team caused it. Explain how clones drift from their source, and redesign the development data plan.

> **The idea:** A **zero-copy clone** costs nothing at first because it shares blocks. Every change on either side then adds storage.

#### Architectural answer

**1. Root cause / core challenge**

A new clone stores nothing. It points at the source's micro-partitions. The two then drift apart in two ways, and nobody sees the second one.

- **Writes in the clone.** Every insert, update or rebuild in a dev clone writes new blocks that the clone owns and pays for. Fifteen teams rerunning data jobs on full-size copies add up.
- **Changes in the source.** Production MERGEs rewrite blocks every day. Normally the old blocks pass through Time Travel and Fail-safe and are then deleted. If a clone still points at them, they stay.
  - The docs say storage is "always owned by, and therefore billed to, the table where the bytes were initially added".
  - So the kept bytes show up on the **production** table as `RETAINED_FOR_CLONE_BYTES`. The dev clones look almost empty.
  - That is why no team can be blamed: the bill lands on production.

Why does it grow for months instead of levelling off? Each night, `CREATE OR REPLACE … CLONE` drops yesterday's clone. But a dropped object stays in Time Travel for its retention period.

If the dev databases have long retention, each environment keeps weeks of nightly snapshots alive. Any environment whose refresh failed, or that a team kept "for a while", holds old blocks with no end date.

Illustrative maths:

- Say production rewrites about 3 TB a day.
- Say the clones together keep about 45 days of those changes.
- That is 135 TB, roughly the 70%.

**How to prove it.** Group `SNOWFLAKE.ACCOUNT_USAGE.TABLE_STORAGE_METRICS` (up to 90 minutes late) by `CLONE_GROUP_ID` and `TABLE_CATALOG`. Then run `SHOW PARAMETERS LIKE 'DATA_RETENTION_TIME_IN_DAYS' IN DATABASE` on each dev database.

```sql
SELECT clone_group_id, table_catalog,
       COUNT_IF(table_dropped IS NOT NULL)          AS dropped_still_billed,
       SUM(active_bytes)             / POWER(1024,4) AS active_tb,
       SUM(time_travel_bytes)        / POWER(1024,4) AS time_travel_tb,
       SUM(failsafe_bytes)           / POWER(1024,4) AS failsafe_tb,
       SUM(retained_for_clone_bytes) / POWER(1024,4) AS retained_for_clone_tb
FROM snowflake.account_usage.table_storage_metrics
GROUP BY 1, 2
ORDER BY retained_for_clone_tb DESC;
```

**2. Production architectural fix**

1. **Stop keeping old blocks.**
   - Set `DATA_RETENTION_TIME_IN_DAYS = 0` on the dev databases first. The cloning docs suggest exactly this when you do not want Time Travel costs on clones.
   - Then drop the old, unused environments.
   - Expect a delay before storage falls. Bytes owned by permanent clone tables still pass through Fail-safe (7 days). Production's kept bytes are freed only when no clone, live or recoverable, points at them. Watch the view, and do not promise a date.
2. **Make dev transient.** You can clone a permanent table into a transient one. Transient tables have no Fail-safe and 0 or 1 day of Time Travel. Whether you can clone straight into a transient database depends on how you clone, so check the current docs.
3. **Clone less.**
   - Most development needs the table structure plus a sample that represents the data, not 200 TB.
   - Build a nightly **dev seed** (a small starter dataset): the recent period of large fact tables, plus a sample of customers. Sample by customer key so that joins still work.
   - A sampled copy does use real storage, but it is small and never holds production blocks.
4. **Full-size clones only on request.** Use them for performance tests, with an owner tag and an end date. A scheduled task drops any clone past its end date.
5. **Showback (show each team its cost).** Give each team its own database, tagged with `cost_center`. Treat bytes kept for clones as a cost of the clone rule. Split it by clone age, because old clones keep the most.
6. **Safety rule.** A daily job alerts on three things:
   - any dev database with retention above 1;
   - any clone older than 7 days;
   - any clone group whose kept bytes grow week after week.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Retention 0 and transient dev | Removes Time Travel and Fail-safe cost | Developers cannot undo mistakes |
| Sampled dev seed | Small, never holds prod blocks | Unusual cases missing. You must maintain the seed pipeline |
| Short-lived full clones | Real data volumes for performance tests | Needs automatic expiry and named owners |
| Keep nightly full clones | Realistic, simple | Kept old data grows with retention × how fast data changes |

If the clones hold personal data, the sampled seed should also be masked or made up (see [Q717](#sa-m15/h-q717-qa-clone-leaks-diagnoses-through-inherited-roles)).

#### Follow-up question and quick answer

> **Follow-up:** Why not stop cloning and let developers query production read-only through secure views?
>
> **Quick answer:** It stores nothing. But then developer compute and mistakes sit beside customer-facing work, and every developer reads real personal data. Read-only also blocks the data changes (DML) that development needs. Use a separate warehouse and masked views for investigation, and a seed for building.

> 🔗 **Go deeper:** [Zero-copy clone](#de-warehouse-showdown/h-zero-copy-clone) · [Time Travel and Fail-safe](#de-warehouse-showdown/h-time-travel-and-fail-safe) · [Data FinOps](#de-quality-governance/h-data-finops-where-the-60k-goes)

### Q717. QA clone leaks diagnoses through inherited roles

> **Scenario.** A health insurance claims team clones production into a test database for an outside test team. Within a week, testers have seen real members' diagnoses, because masking rules depend on role names that the test role inherits. What did the clone copy across, and how do you give safe, realistic test data instead?

> **The idea:** A clone contains the real data and the same access rules. Masking only hides values at query time, so give testers safe data.

#### Architectural answer

**1. Root cause / core challenge**

A clone copies the real data together with its access controls. Those controls use account-wide roles, which know nothing about environments such as QA or production.

What the clone brought with it:

- **Every row.** Masking hides values only when you query. The diagnoses are really stored in QA.
- **Policy links.** "A cloned table maps to the same policies as the source table." If the policy is in the same database, the clone points at a copied policy with the same rules. It may instead be in a central governance database. Then the clone keeps pointing at the production policy. Either way, the rules are the same. Tags carry over too.
- **Permissions on child objects.** A cloned database keeps the permissions on its tables and views, but not on the database itself. Once someone granted `USAGE` on the QA database, every production read permission came alive there.
- **Database roles.** These are cloned with `CREATE DATABASE … CLONE`.

Why the masking failed: the policy shows real values when `IS_ROLE_IN_SESSION('CLAIMS_CLINICAL')` is true. That function returns TRUE when the active primary or secondary roles **inherit** the named role (get its rights).

- The QA tester role was built by giving it an existing job role, which sits above the clinical role in the role tree.
- With `DEFAULT_SECONDARY_ROLES = ('ALL')`, any role given to the user counts. A 2024 behaviour change sets users with no value here to `'ALL'`. So check whether your account has it.

**How to prove it:**

- `SHOW GRANTS TO ROLE`, starting at the tester role and following each role below it.
- `POLICY_REFERENCES` on the QA tables, to see which policy each column uses.
- `ACCESS_HISTORY` (Enterprise Edition) for the columns each tester query read.

**2. Production architectural fix**

1. **Contain it.** Remove the testers' access and disable their users. Treat this as a possible breach of personal health data, and involve the data protection officer. Use access history to find exactly what was read.
2. **Stop sending real data to an outside company.** The outsourced team gets a **separate Snowflake account**, never a clone of production. Data reaches it as a test dataset you build, sent by secure share or replication. So only what you publish arrives. There are two ways to build it:
   - **Synthetic (made-up) data.** `SNOWFLAKE.DATA_PRIVACY.GENERATE_SYNTHETIC_DATA` (Enterprise) keeps the same spread of values and links between them. It keeps join keys the same across runs when you give a `consistency_secret`. Each call takes up to five tables, each with at most 100 columns and 14 million rows, so you generate a subset.
   - **De-identified subset (identity removed).** Replace member IDs with tokens that are always the same for the same member. Shift dates per member. Make diagnosis codes less exact, and remove free text. Data governance owns this pipeline and checks its output before each release.
3. **Make the policies fail closed (deny when unsure).**
   - Show real values only for a clearly granted right, not for inherited roles.
   - One option is a database role. Inside a policy, `IS_DATABASE_ROLE_IN_SESSION` checks against the **database of the protected table**. So a right in production does not follow the data into another database. After any clone, check with `SHOW GRANTS OF DATABASE ROLE`, because the role itself is cloned.
   - Keep the clinical role out of every general job role tree.
4. **Safety rules.**
   - Only a controlled process may clone databases that carry PII (personal data) tags.
   - A daily check alerts on any non-production database holding those tags.

```sql
-- Shape only: check the current docs
CREATE OR REPLACE MASKING POLICY gov.policies.mask_diagnosis
  AS (val STRING) RETURNS STRING ->
  CASE
    WHEN IS_DATABASE_ROLE_IN_SESSION('CLINICAL_READER') THEN val
    ELSE 'MASKED'
  END;
```

**3. Key trade-offs**

- **Separate account plus synthetic data:** the strongest boundary. It costs pipeline work and some realism, and rare cases can disappear.
- **De-identified subset:** more realistic, but people with rare diagnoses may still be identified. It needs review and a check for very small groups.
- **Fixing policies only:** cheap, but the real data still leaves the boundary. One permission mistake repeats the incident.
- **Database-role conditions:** limited to each database, but more roles to manage. You must test how clones behave.

#### Follow-up question and quick answer

> **Follow-up:** The testers must reproduce a bug that only one real member's claim triggers. Now what?
>
> **Quick answer:** Reproduce it inside the production account. A named internal engineer does it, using logged emergency access (break-glass). Then copy the shape of the record (field lengths, code combinations, empty values) into made-up test data for the test suite. The real record never leaves.

> 🔗 **Go deeper:** [Masked salaries inferred from a named replica](#sa-m12/h-q566-masked-salaries-inferred-from-a-named-replica) · [Data contracts, quality, governance and FinOps](#de-quality-governance) · [Zero Trust architecture](#sec-zero-trust)

### Q718. Schema swap release breaks streams and double-counts

> **Scenario.** A wealth manager releases its data model weekly by cloning, rebuilding and swapping the report schema. After the first swap, the later step-by-step pipeline sends nothing or reprocesses the whole table, and dashboards count twice. What happens to streams, access grants and Time Travel history in a swap? How would you redesign the release?

> **The idea:** A swap moves names, not the objects behind them. Streams, grants and history stay with the old objects.

#### Architectural answer

**1. Root cause / core challenge**

`ALTER SCHEMA … SWAP WITH` "swaps all objects … and metadata, including identifiers" and the permissions on them. In effect it renames both schemas in one step: **names move, objects don't**. Everything attached to an object stays with that object.

- **Streams follow the object.** "Renaming a source object does not break a stream." A stream on `reporting.positions` now tracks the old table. That table is in the swapped-out schema and gets no writes. So the stream **returns nothing**.
- **Streams inside the cloned schema are worse.**
  - When a schema is cloned, "any unconsumed records in the stream clone are inaccessible".
  - The rebuild then runs `CREATE OR REPLACE TABLE`, which "drops its history", so the stream goes stale (unusable).
  - The quick fix is to create it again with `SHOW_INITIAL_ROWS = TRUE`. That returns every existing row on the first read. A consumer that only adds rows then inserts the whole table again: the **double-count**.
- **Permissions follow the object.** The clone kept permissions on its child tables. But `CREATE OR REPLACE` without `COPY GRANTS` throws them away. So the rebuilt tables have only what the build role granted.
- **Time Travel follows the object.** After the swap, `AT(OFFSET => -3600)` on `reporting.positions` reads the rebuilt table, whose history starts at the rebuild. Last week's history stays with the old object until it is dropped and its retention ends.

**How to prove it:**

- `SHOW STREAMS` gives each stream's source table and its stale flag.
- Row counts per run from the consumer's own logs show a pattern of zero or everything, starting at the release.

```mermaid
flowchart LR
  subgraph wk1["Before the release"]
    S1["Stream positions_chg"] --> A1["Table object A,<br/>named reporting.positions"]
  end
  subgraph wk2["After clone, rebuild and swap"]
    S2["Same stream"] --> A2["Object A, now in the old schema:<br/>no writes, stream empty"]
    N2["Name reporting.positions"] --> B2["Object B, rebuilt:<br/>history and grants start fresh"]
    R2["Recreated stream,<br/>initial rows on"] --> B2
    R2 --> D2["Append-only load:<br/>whole table again"]
  end
```

**2. Production architectural fix**

1. **Stop the double-count.**
   - Make the downstream load idempotent (safe to run again): MERGE on the business key, never a plain INSERT.
   - Remove the duplicate rows written since the release.
   - Create the stream again on the live table with `AT (TIMESTAMP => …)` at the swap time. This works only where change-tracking data exists. So for a rebuilt table the earliest point is its rebuild.
2. **Separate what consumers read from how you build it.**
   - Consumers read a schema of views made for access.
   - A release builds `reporting_v42`, tests it, then points the views at it in one script with `CREATE OR REPLACE VIEW … COPY GRANTS`.
   - To roll back, point the views at `v41` again.
3. **Keep change feeds off release objects.**
   - Put streams on source base tables that change in place (add column, fill it, switch readers, drop later). Never rebuild those tables.
   - A stream on a view breaks if its underlying tables are recreated.
4. **Make rebuilds visible.** When a derived table must be rebuilt, the release writes a version marker. The consumer then compares data by key for that version, and creates its stream again at the switch point.
5. **Safety rules.**
   - CI fails any release that runs `CREATE OR REPLACE TABLE` on a table with a stream on it.
   - Alert when a run's row count is zero, or several times normal.
   - Manage permissions through database roles on the access schema.

```sql
-- Shape only: check the current docs
CREATE OR REPLACE VIEW reporting.positions COPY GRANTS AS
  SELECT * FROM reporting_v42.positions;

MERGE INTO mart.daily_positions t
USING (SELECT * FROM ops.positions_chg WHERE METADATA$ACTION = 'INSERT') s
  ON t.account_id = s.account_id AND t.as_of_date = s.as_of_date
WHEN MATCHED THEN UPDATE SET t.market_value = s.market_value
WHEN NOT MATCHED THEN INSERT (account_id, as_of_date, market_value)
  VALUES (s.account_id, s.as_of_date, s.market_value);
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Versioned schemas behind views | Instant switch and rollback. Streams not touched | Double storage during release. You must maintain the view layer |
| In-place expand-contract | History, streams and grants survive | Slower releases with several steps |
| Swap plus full re-baseline | Simple build | Full rescan every week. Correct only with consumers that are safe to re-run |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the swap and recreate the stream with initial rows after each release?
>
> **Quick answer:** That turns every weekly release into a full reload. It is correct only if the consumer MERGEs on keys, and it costs a full scan each time. You also lose any change between the rebuild and the new stream, unless you create the stream at the right point in time.

> 🔗 **Go deeper:** [Zero-copy clone](#de-warehouse-showdown/h-zero-copy-clone) · [Time Travel and Fail-safe](#de-warehouse-showdown/h-time-travel-and-fail-safe) · [ETL vs ELT and the medallion architecture](#de-elt-medallion)

## Ingestion and change pipelines: Snowpipe, Streams, Tasks and Dynamic Tables (Q719–Q729)

These cases are about getting new data in and passing only the changes on. They show where rows get lost, repeated or delayed.

### Q719. Snowpipe silently misses files after a container restructure

> **Scenario.** A payments company's storage team reorganises its ADLS Gen2 containers. Then Snowpipe auto-load silently misses about 1% of files, and no pipe reports an error. Explain how Event Grid messages, the notification integration and the pipe's stage path fit together, and how you find and load the missing files.

> **The idea:** Automatic loading relies on storage events passing several filters. A file dropped by one raises no error, so compare files with load history.

#### Architectural answer

**1. Root cause / core challenge**

Auto-ingest (automatic loading of new files) is a chain of four filters. Each one drops what it does not match **without an error**. A file that never reaches a pipe (Snowpipe's load definition) has no row in load history at all.

1. **Storage events.** `BlobCreated` fires for `PutBlob`, `PutBlockList`, `CopyBlob`, `FlushWithClose` and `SftpCommit`. On ADLS Gen2, Snowpipe waits for `FlushWithClose`. This leaves two gaps:
   - "Renaming a file or directory doesn't send these events." A restructure that *moves* files by renaming produces nothing. Renaming is cheap on a hierarchical namespace (real folders). It is common in jobs that first write to a temporary folder.
   - A program that never closes the file produces nothing either.
2. **The Event Grid subscription.**
   - Its event types and `subject-begins-with` filter (`/blobServices/default/containers/<container>/blobs/<prefix>`) leave out new containers or folders.
   - If the target fails, Event Grid retries for up to 30 attempts or 1,440 minutes by default. Then it **drops** the event, unless dead-lettering (saving failed events) is set up. It is not set up by default.
   - Events must use the Event Grid schema. Snowpipe silently ignores CloudEvents.
3. **The queue and the notification integration.**
   - Each integration reads one storage queue, and several pipes can share it.
   - If anything else reads that queue, Snowflake never sees those messages.
4. **The pipe's stage path.** Snowpipe sends each notification to the pipe whose stage (file location) matches the file's path. A file under no pipe's path is ignored.

A steady 1% points to one group of paths. It may be a new folder outside the filter, or a job that moves late files into place by renaming.

```mermaid
flowchart LR
  W["Writers"] -->|"PutBlob, PutBlockList,<br/>FlushWithClose"| SA["Storage Account:<br/>ADLS Gen2"]
  W -.->|"rename: no event"| SA
  SA --> EG["Event Grid:<br/>BlobCreated, subject filter"]
  EG -->|"outside filter"| X1["Never sent"]
  EG --> Q["Storage queue,<br/>dedicated"]
  Q --> NI["Notification integration"]
  NI --> P1["Pipe: settlements/"]
  NI --> P2["Pipe: refunds/"]
  NI -->|"no path match"| X2["Ignored"]
  P1 --> T["Snowflake tables"]
  P2 --> T
  SA -.-> R["Daily reconciliation"]
  T -.-> R
```

**How to prove it:**

- `SYSTEM$PIPE_STATUS` on each pipe: `executionState`, `lastReceivedMessageTimestamp` and any `channelErrorMessage`.
- Event Grid system-topic metrics, comparing matched events with delivered ones.
- Most important, compare file by file.
  - Load a daily **blob inventory** report (a file list in Parquet; it supports hierarchical-namespace accounts) into Snowflake.
  - Anti-join it to `ACCOUNT_USAGE.COPY_HISTORY` (find files with no match). That view keeps 365 days and includes Snowpipe loads.
  - Group the missing files by folder prefix and by writer, then look up their actions in the storage resource logs.

**2. Production architectural fix**

1. **Load the missing files, without loading any twice.**
   - For files staged in the last 7 days, run `ALTER PIPE … REFRESH` with `PREFIX` and `MODIFIED_AFTER`. It queues only files the pipe has not processed. Files that failed count as processed.
   - For older files, run `COPY INTO` on a warehouse with a clear `FILES` list of only the files proven missing.
     - Bulk COPY "doesn't check the pipe's load metadata", so a wide pattern would load files twice.
     - Add `LOAD_UNCERTAIN_FILES = TRUE` for files last changed more than 64 days ago.
   - Afterwards, confirm using the payment's idempotency key (a unique ID that stops duplicates).
2. **Fix the routing.**
   - Define subscription filters, queues, stages and pipes together in IaC (infrastructure as code).
   - Every landing folder must map to exactly one pipe, and every stage URL ends in a slash.
3. **Fix the writers.** Write to the final path, or copy instead of rename, so that a file-saved event fires. Turn on dead-lettering on the subscription and alert when anything lands there.
4. **Safety rules.**
   - Run the file comparison daily as a completeness SLO (target: nothing is missing).
   - Treat every change to the storage layout as a change to an agreement. Drop a test file (canary) into each new path and check that it appears in `COPY_HISTORY`.

```sql
SELECT SYSTEM$PIPE_STATUS('raw.payments.pipe_settlements');
ALTER PIPE raw.payments.pipe_settlements REFRESH
  PREFIX = 'settlements/2026/12/' MODIFIED_AFTER = '2026-12-04T00:00:00Z';
```

**3. Key trade-offs**

- **Reconciliation:** costs inventory scans and a daily job. But it is the only control that catches every silent drop.
- **Container-prefix filters:** fewer subscriptions to manage, but they can let in unrelated containers. One subscription per landing container is easier to understand.
- **Copy instead of rename:** more storage actions and a slower move, but each file sends an event.
- **Dead-lettering:** one more container to watch, but dropped events become evidence.

#### Follow-up question and quick answer

> **Follow-up:** Why not just run `ALTER PIPE REFRESH` every hour as a safety net?
>
> **Quick answer:** REFRESH lists the stage path, so its cost grows with the number of files. It only looks back 7 days, and it does not tell you what was missing. Use the file comparison to find gaps, and a narrow REFRESH to fix them.

> 🔗 **Go deeper:** [Data Lake BlobCreated events before files are committed](#sa-m06/h-q270-data-lake-blobcreated-events-before-files-are-committed) · [Snowpipe through Event Grid](#de-warehouse-showdown/h-snowpipe-continuous-loading-from-azure-blob-through-event-grid) · [Freshness and correctness SLOs](#de-quality-governance/h-freshness-and-correctness-slas-slos-and-error-budgets)

### Q720. Two million tiny JSON files an hour

> **Scenario.** A parcel tracking company loads 2 million JSON files of about 3 KB each per hour through Snowpipe. Loading now costs more than all its warehouses together. Why are tiny files so costly? Do you batch them earlier, move to Snowpipe Streaming or run timed COPY on a warehouse?

> **The idea:** How you pay and how small files behave decide the design. Check the current pricing rules before blaming file size.

#### Architectural answer

**1. Root cause / core challenge**

First, correct a wrong assumption. Snowpipe used to charge compute time plus a fee per 1,000 files. So every tiny file added cost. The current docs say: "Snowpipe charges a fixed number of credits for each GB of data that your pipes load". Pipes have no per-file charge.

- The change applies to all editions. Business Critical and VPS accounts moved on 1 August 2025. Standard and Enterprise accounts moved on 8 December 2025.
- JSON is billed on its **uncompressed** size.

The amount of data is small:

- 2,000,000 × 3 KB ≈ 6 GB an hour.
- That is about 144 GB a day.

If loading still costs more than the warehouses, the per-file cost has moved somewhere else:

- **Auto-refresh nearby.** Directory tables or external tables with auto-refresh on the same landing stage are still billed "at a rate equivalent to the Snowpipe file charge". They appear in `PIPE_USAGE_HISTORY` with a NULL pipe name. With 2 million notifications an hour, this is the likely cause.
- **The Azure bill.** Each file costs one write action, one Event Grid operation, and a queue message written and read.
  - That is 2 million of each every hour.
  - That is about 1.4 billion a month.
  - It grows with the number of files, not the bytes.
- **Upkeep.** The view notes that joining small files and other upkeep can use credits even when no bytes are inserted.
- **Per-file work that is not billed per file.** Each file is still a notification and a load record for the pipe. Anything that lists the stage (REFRESH, COPY, file comparison) slows down as the count grows.

Tiny files do not make data arrive faster either. The docs say sending files more often than once a minute does not guarantee less delay.

**How to prove it:**

```sql
SELECT COALESCE(pipe_name, '(auto-refresh, no pipe)') AS source,
       SUM(credits_used)                AS credits,
       SUM(bytes_billed) / POWER(1024,3) AS gb_billed,
       SUM(files_inserted::NUMBER)      AS files
FROM snowflake.account_usage.pipe_usage_history   -- latency up to 180 min
WHERE start_time >= DATEADD(day, -7, CURRENT_TIMESTAMP())
GROUP BY 1 ORDER BY credits DESC;
```

Then group Azure Cost Management by meter for the storage account and the Event Grid system topic.

**2. Production architectural fix**

1. **Now: remove the per-file charges.** Turn off auto-refresh on any directory table or external table over the landing path. Refresh by hand if you still need it.
2. **Batch before sending (the usual answer when producers write files).**
   - Send events to Event Hubs instead of blobs. **Capture** (an Event Hubs feature) writes one block blob per partition per time window. The window closes on time or size, whichever comes first.
   - Capture writes **Avro** (a binary format). Snowpipe bills binary formats on stored size, not uncompressed size.
   - Illustrative: 32 partitions with 5-minute windows give about 384 files an hour instead of 2 million.
   - Aim for the docs' 100–250 MB compressed file size where the allowed delay permits.
3. **Snowpipe Streaming, high-performance architecture (when you can change producers and want data in seconds).**
   - It has been GA (fully released) on Azure since 5 November 2025.
   - Rows flow through channels into a PIPE object (a default pipe exists). So there are no files, events or queues at all.
   - It bills per uncompressed GB of **values**: "not for the structural elements such as keys". That suits long-winded JSON.
   - Exactly-once delivery depends on the channel's offset tokens (saved read positions).
4. **Scheduled COPY on a warehouse (only after batching).**
   - Warehouses bill per second, at least 60 seconds each time they start.
   - If run hourly over 2 million raw files, COPY spends warehouse time listing and opening each file.
   - It fits only once files are batched and a 15–60 minute delay is fine.
5. **Safety rules.**
   - Track bytes per file as a measure. Alert when the average falls below a minimum you set.
   - Set a budget alert on the PIPE service type.

**3. Key trade-offs**

| Option | Latency | Cost driver | Effort |
|---|---|---|---|
| Event Hubs Capture then Snowpipe | Capture window plus about a minute | Event Hubs capacity. Per-GB on Avro | Producers change where they send |
| Snowpipe Streaming high-performance | Seconds | Per GB of values | SDK or connector. You handle offsets |
| Scheduled COPY | Schedule interval | Warehouse seconds | Needs batched files first |

#### Follow-up question and quick answer

> **Follow-up:** During migration, Capture files and the streaming client both feed the same table. How do you avoid duplicates?
>
> **Quick answer:** Switch at a recorded Event Hubs offset for each partition. Batch loads stop at the window before it, and streaming starts from it. As a safety net, MERGE downstream on the parcel event ID.

> 🔗 **Go deeper:** [Snowpipe through Event Grid](#de-warehouse-showdown/h-snowpipe-continuous-loading-from-azure-blob-through-event-grid) · [FinOps per platform, without prices](#de-warehouse-showdown/h-finops-per-platform-without-prices) · [OPTIMIZE: paying the small-file tax](#de-delta-streaming/h-optimize-paying-the-small-file-tax)

### Q721. Corrected files skipped by pipe load metadata

> **Scenario.** A grocery shop's supplier system resends corrected stock files with the same names. Snowpipe skips them, and stock figures stay wrong for days. Later, replaying a week of files after a bug fix loads nothing. Explain Snowpipe's load history, and design correction and replay that cannot load twice.

> **The idea:** Loaders remember which files they've seen. A corrected file with the same name can be ignored, so give each version a new name.

#### Architectural answer

**1. Root cause / core challenge**

Snowpipe and bulk COPY keep **two separate records** of what they have loaded. They match files in different ways.

- **Pipe load metadata.** Each pipe records the files it processed in the last **14 days**. The docs say it ignores a staged file whose path and name match that record, "even if the file was modified and has a different ETag" (version tag). It also records files that *failed*. Snowpipe's default ON_ERROR is SKIP_FILE. So a corrected re-send of a rejected file is skipped too.
- **Bulk load metadata.** COPY keeps its own record on the target table for **64 days**, and it does check the ETag. A changed file staged again "generates a new checksum", so COPY loads it. On a table that only adds rows, that means a second copy of the rows.
- **The replay.** A week of files is inside the 14-day window, so staging them again changes nothing. `ALTER PIPE ... REFRESH` checks *both* records, so it skips them too. "Nothing loaded" was the safety net working. Recreating the pipe or `FORCE = TRUE` would have loaded every file on top of the original rows.

How to prove it:

- `LIST @stage` shows the corrected file with a newer last-changed time, but `COPY_HISTORY` has no new row for it.
- `METADATA$FILENAME` in the target shows that the loaded rows came from the first version.

**2. Production architectural fix**

1. **Now: load the corrections on purpose.** Run `COPY INTO` the landing table with `FILES = (...)`, using the pipe's column list and file format. It uses the bulk record, so it loads the corrected files without touching the pipe. The MERGE in step 4 makes this safe.
2. **Give every version a new name.** Ask the supplier for names with versions (`stock_0412_20261208_v2.csv`). Until then, an Event Grid-triggered function copies each arriving blob into the pipe's path. The new name includes its last-changed time, so the pipe sees a new path.
3. **Land raw data and only add rows.** The pipe writes every row into `stock_landing` with `METADATA$FILENAME`, `METADATA$FILE_ROW_NUMBER`, `METADATA$FILE_CONTENT_KEY` (the file checksum) and `METADATA$FILE_LAST_MODIFIED` as the file version. Duplicates are allowed here.
4. **Apply with a version-aware MERGE.** The key is the business key (store, SKU, stock date). The newest file version wins. An older or equal version does nothing. So replaying the same files twice changes nothing.
5. **Replay from the landing table, not from files.** A bug in the data logic needs only a new run of the MERGE over a date range.
   - If raw files must be reloaded, COPY them into a temporary replay table (where `FORCE = TRUE` does no harm), then MERGE from it.
   - Never recreate the pipe.
   - Never run REFRESH on a recreated pipe without `MODIFIED_AFTER`.
6. **Safety rule.** Daily, compare the stage file list with `COPY_HISTORY`. Alert on any file changed after its last load.

```sql
MERGE INTO stock t
USING (
  SELECT store_id, sku, stock_date, qty, file_version, src_file
  FROM stock_landing
  WHERE loaded_at >= DATEADD(day, -2, CURRENT_TIMESTAMP())
  QUALIFY ROW_NUMBER() OVER (PARTITION BY store_id, sku, stock_date
                             ORDER BY file_version DESC, src_file DESC) = 1
) s
ON t.store_id = s.store_id AND t.sku = s.sku AND t.stock_date = s.stock_date
WHEN MATCHED AND s.file_version > t.file_version THEN UPDATE
  SET qty = s.qty, file_version = s.file_version, src_file = s.src_file
WHEN NOT MATCHED THEN INSERT (store_id, sku, stock_date, qty, file_version, src_file)
  VALUES (s.store_id, s.sku, s.stock_date, s.qty, s.file_version, s.src_file);
```

This shows the shape only, so check the current docs. The window filters on load time, so a late correction for an old stock date is still picked up.

```mermaid
flowchart LR
  sup["Supplier file<br/>same name"] --> relay["Relay renames<br/>name plus version"]
  relay --> sa["Storage Account"]
  sa --> pipe["Snowpipe<br/>new path, loads"]
  pipe --> land["stock_landing<br/>append-only"]
  replay["Replay COPY<br/>scratch table"] --> land
  land --> merge["MERGE<br/>newest version wins"]
  merge --> stock["stock"]
```

**3. Key trade-offs**

- **Relay vs supplier change.** The relay (the copy function) is one more part to run. The supplier change is free but takes longer to happen.
- **Landing storage.** You keep every version of every file. A clean-up job, for example after 90 days, limits the cost.
- **Version from last-changed time.** It is simple, but it assumes the supplier never re-sends an *older* file. If that can happen, ask for a version or sequence number inside the file instead.

#### Follow-up question and quick answer

> **Follow-up:** Why not make the stock table itself idempotent and let the pipe load straight into it?
>
> **Quick answer:** A pipe only runs COPY, so it can add rows but cannot update or insert by key (upsert). The rule that a newer version replaces an older one must be in a MERGE after landing. A Snowpipe Streaming PIPE with transformations still only inserts, so the same split applies there.

> 🔗 **Go deeper:** [Snowpipe from Azure Blob through Event Grid](#de-warehouse-showdown/h-snowpipe-continuous-loading-from-azure-blob-through-event-grid) · [Idempotency](#de-elt-medallion/h-idempotency-the-property-that-makes-retries-boring) · [Q286. Replaying one consumer after a scoring bug](#sa-m06/h-q286-replaying-one-consumer-after-a-scoring-bug)

### Q722. Kafka to query in under ten seconds

> **Scenario.** A mobile network's cell event feed needs under 10 s from event to query at about 400 MB/s. Its Kafka connector on classic Snowpipe takes 2–4 minutes. Do you move to the Snowpipe Streaming high-performance design? What changes in SDK, PIPE objects, channels and cost model?

> **The idea:** A file-based route must collect, save and queue files first. Getting down to seconds needs rows sent directly.

#### Architectural answer

**1. Root cause / core challenge**

The 2–4 minutes of delay are part of the design. A v3 connector in Snowpipe (file) mode holds records per partition, then writes files to an internal stage and queues them for Snowpipe. Its `buffer.flush.time` defaults to **120 seconds**.

The pipe's queue and load time come on top. No tuning of a file-based route gets down to single-digit seconds.

The high-performance architecture is the right target, and it is ready:

- It became GA on AWS in September 2025, on **Azure in November 2025** and on GCP soon after.
- Snowflake quotes up to **10 GB/s per table**, and time from load to query "typically under 10 seconds". 400 MB/s is well within that speed.
- **The delay is the catch.** The typical figure in the docs *equals* the SLA (promised target). The 10 s must also cover the producer, Kafka and the connector's lag in reading. So treat "under 10 s" as a p95 (95% are faster) that you measure, not a promise you get free.

How to prove where the time goes:

- Record the event time at the cell (mobile mast).
- Compare it with the row's commit (save) time, using `METADATA$ROW_LAST_COMMIT_TIME` once row timestamps are turned on.
- Compare it with the connector's consumer lag on each partition.

**2. Production architectural fix**

1. **Connector: v3 to v4.** Kafka connector v4 has been GA since April 2026 and uses the high-performance architecture directly. It is a rewrite, not a simple upgrade:
   - it has a new connector class and a configuration you build by hand;
   - read positions move from the consumer group (from v3 Snowpipe mode);
   - its SDK has a Rust core that uses memory outside the Java heap. So Snowflake advises limiting the JVM heap to about half the RAM.
2. **SDK, if you write your own client.** There are new Java and Python SDKs (also C++ and Node.js), or the REST API.
   - The client is built against database, schema and **pipe**.
   - `openChannel` takes a channel name and an optional offset token (saved read position).
   - `insertRow` becomes `appendRow` or `appendRows`, which return nothing. Checking moves to the server.
   - There is also a new `waitForCommit`.
3. **The PIPE object.** All streaming data enters a table through a pipe.
   - The **default pipe**, named `<TABLE>-STREAMING`, needs no setup SQL.
   - Create your own pipe when you want to change data on the way in (COPY syntax over `DATA_SOURCE(TYPE => 'STREAMING')`). Also create one for sorting data as it loads (`CLUSTER_AT_INGEST_TIME = TRUE`, which needs a clustering key).
   - For cell events, turn the JSON into flat columns and sort on event time and cell. Then dashboards can skip data from the first second.
4. **Channels.** Named channels (ordered streams of rows) are opened against a pipe. Order is kept within a channel, not across channels. Keep a fixed link of one Kafka partition to one channel, so offset tokens keep their meaning ([Q723](#sa-m15/h-q723-event-hubs-checkpoints-versus-channel-offset-tokens) explains the start-up steps). Scale by adding Kafka partitions and connector tasks, not by reopening channels.
5. **Errors.** The architecture runs with ON_ERROR = CONTINUE, so saved positions move past rejected rows. Turn on error tables (and the v4 dead-letter queue for failed messages). Alert on `rows_error_count`.
6. **Switch-over.** Run v3 and v4 side by side into separate tables for a week. Compare row counts per partition and hour, plus p95 delay. Then move consumers by swapping a view.

```sql
CREATE PIPE cell_events_pipe CLUSTER_AT_INGEST_TIME = TRUE AS
COPY INTO cell_events (event_ts, cell_id, imsi_hash, kind, payload)
FROM (SELECT $1:ts::TIMESTAMP_NTZ, $1:cell::STRING, $1:imsi_h::STRING,
             $1:kind::STRING, $1
      FROM TABLE(DATA_SOURCE(TYPE => 'STREAMING')));
```

This shows the shape only, so check the current docs. Column names are illustrative.

**3. Key trade-offs**

| Topic | Classic file path | High-performance |
|---|---|---|
| Latency | Minutes (flush plus queue) | Typically seconds |
| Billing | Per GB loaded | Fixed rate per **uncompressed** GB received |
| Validation | Client or COPY | Server side, at the PIPE |
| Migration | Nothing | New connector class, heap sizing, switch-over |

- **Cost.** At 400 MB/s you load about 1,440 GB an hour (Snowflake bills 1 GB as 1,000 MB), and every byte bills uncompressed. Removing unused fields at the producer saves real money.
- **Classic Snowpipe Streaming is not the goal.** v3 in streaming mode is a temporary step, and Snowflake plans to retire the classic architecture.
- **If the SLA becomes a strict p99 (99% must pass).** Add a real-time store for the urgent data, and keep Snowflake as the copy for analysis.

#### Follow-up question and quick answer

> **Follow-up:** Can you hit the SLA by sending 1-second micro-batch files to classic Snowpipe instead?
>
> **Quick answer:** No. You would make millions of tiny files, pay queueing for each file, and still wait for the pipe to load them later. Streaming exists to remove files from the route.

> 🔗 **Go deeper:** [Snowflake's three layers](#de-warehouse-showdown/h-snowflake-s-three-layers) · [FinOps per platform, without prices](#de-warehouse-showdown/h-finops-per-platform-without-prices)

### Q723. Event Hubs checkpoints versus channel offset tokens

> **Scenario.** A vehicle fleet company's Snowpipe Streaming client restarts after a pod is removed. It replays an hour of Event Hubs data, adding 3 million duplicate rows. It trusted its Event Hubs checkpoints, not the channel's offset tokens. How should source positions and the channel agree, so each row loads exactly once?

> **The idea:** Two saved read positions can disagree. Restart from the position the destination has actually accepted.

#### Architectural answer

**1. Root cause / core challenge**

The firm had two saved positions and trusted the wrong one.

- The **Event Hubs checkpoint** (saved read position) in Blob Storage was written lazily, about once an hour.
- The **channel's offset token** was saved every time a set of rows was committed in Snowflake. The docs say Snowflake stores this token but "doesn't use it" to stop data being loaded again. Your program must read the token and act on it.

On restart, the processor (the event-reading program) started from the hour-old blob checkpoint. It added an hour of events again (illustrative: about 830 rows a second across all partitions). The table accepted all of them.

There is a second trap. With Event Hubs, `initialPartitionEventPosition` and the partition start-up handler apply **only when no checkpoint exists**. So a start position taken from Snowflake is ignored while an old blob checkpoint is present.

How to prove it:

- `getLatestCommittedOffsetToken` for each channel was about an hour ahead of the blob checkpoint.
- Duplicate counts grouped by (partition, sequence number) match that gap exactly.

**2. Production architectural fix**

1. **Clean up first.** If the rows have `eh_partition` and `eh_seq`, rebuild the affected hour with `QUALIFY ROW_NUMBER() OVER (PARTITION BY eh_partition, eh_seq ...) = 1`. If they do not, use a business key (vehicle, event time, signal), and add those columns from now on.
2. **One named channel per Event Hubs partition,** with a fixed name pattern such as `telematics-hub1-p07`. Use it again across restarts, because the token is stored with the channel.
3. **Use the sequence number as the offset token.** Event Hubs documents the *offset* as unstable. Sequence numbers only go up within a partition. Pass the batch's first and last sequence numbers to `appendRows`.
4. **The start-up steps when a pod takes a partition:**
   - Open the channel and read its committed token.
   - Then **drop every event with a sequence number at or below it**.
   - This filter works even when the processor starts from an old blob checkpoint.
   - If you assign partitions by hand, start directly at `EventPosition.fromSequenceNumber(token)`, which leaves out that event.
5. **Write the Event Hubs checkpoint only after the commit.** Use `waitForCommit` with a test that the token has reached the batch's last sequence number. Then call `updateCheckpoint`. The blob checkpoint only limits how much is replayed. It is never the source of truth.
6. **Ownership hand-over.** The processor's ownership timeout (one minute by default) means two pods can briefly hold one partition. Reopening a channel throws away data in Snowflake that is buffered and not yet committed. Learn from the current docs exactly how the old holder is blocked before you rely on it. Keep the filter in step 4 as your defence.
7. **Safety rules.** Snowflake clears a channel's token after **30 days** with no loading. The token can be lost, so the docs advise keeping your own offset too. Keep Event Hubs retention longer than your longest likely outage. Add a scheduled duplicate check on (partition, sequence number).

```java
// shape only - check the current docs
OpenChannelResult r = client.openChannel("telematics-hub1-p" + pid, null);
var ch = r.getChannel();
String tok = ch.getLatestCommittedOffsetToken();
AtomicLong committed = new AtomicLong(tok == null ? -1 : Long.parseLong(tok));
// in processEventBatch for this partition:
var fresh = events.stream().filter(e -> e.getSequenceNumber() > committed.get()).toList();
if (fresh.isEmpty()) return;
long first = fresh.get(0).getSequenceNumber(), last = fresh.get(fresh.size() - 1).getSequenceNumber();
ch.appendRows(toRows(fresh), Long.toString(first), Long.toString(last));
ch.waitForCommit(t -> t != null && Long.parseLong(t) >= last, Duration.ofSeconds(30)).join();
committed.set(last);
batchCtx.updateCheckpoint();
```

```mermaid
sequenceDiagram
  participant EH as Event Hubs
  participant Pod as Ingest pod
  participant Ch as Snowflake channel
  participant Blob as Checkpoint blob
  Pod->>Ch: openChannel p07
  Ch-->>Pod: committed token 9000
  EH->>Pod: events from blob checkpoint 6000
  Pod->>Pod: drop seq up to 9000
  Pod->>Ch: appendRows 9001 to 9400
  Ch-->>Pod: waitForCommit reaches 9400
  Pod->>Blob: updateCheckpoint 9400
```

**3. Key trade-offs**

- **Filter vs seek (jump to a position).** Filtering re-reads up to one checkpoint interval from Event Hubs. That costs bandwidth, but works with the load-balancing processor. Seeking reads nothing twice, but needs you to assign partitions by hand.
- **Waiting for commit delays checkpointing,** not loading. Checkpoint per batch, not per event.
- **Offset tokens give exactly-once into the table only while each partition stays linked to the same channel.** If you change the hub's partitions, the link breaks. So you need a planned switch.

#### Follow-up question and quick answer

> **Follow-up:** What if the Event Hub is recreated with more partitions?
>
> **Quick answer:** Sequence numbers start again, so the old tokens mean nothing. Empty the old hub, close its channels, and open new channels with new names. Then, to remove duplicates across the change, use a (partition, sequence, hub generation) key.

> 🔗 **Go deeper:** [Q281. Checkpoint cadence between throttling and replay](#sa-m06/h-q281-checkpoint-cadence-between-throttling-and-replay) · [Exactly-once vs effectively-once](#de-elt-medallion/h-exactly-once-vs-effectively-once) · [Q297. Exactly-once claims in a bank's broker procurement](#sa-m06/h-q297-exactly-once-claims-in-a-bank-s-broker-procurement)

### Q724. Stream gone stale after a three-week freeze

> **Scenario.** A bank pauses the task that reads a change stream (CDC) on its staging table during a three-week change freeze. Afterwards, the stream says it is stale and the MERGE pipeline cannot continue. Why do streams go stale, how does table keeping time protect the position, and how do you recover without a full reload?

> **The idea:** A **stream** stores a read position, not the data. If the table's history expires before you read, the stream becomes stale.

#### Architectural answer

**1. Root cause / core challenge**

A stream (a record of table changes) stores no data. It stores an **offset** (a saved read position). It works out the changes from the table's saved history between that position and now.

- The history lasts only as long as the source table's retention period. The docs say a stream "becomes stale when its offset falls outside of the data retention period". Stale means unusable.
- When nobody reads a stream on a table with less than 14 days of retention, Snowflake **extends** retention to protect it. The extension goes up to `MAX_DATA_EXTENSION_TIME_IN_DAYS`, which defaults to **14** (range 0–90).
- The staging (temporary loading) table probably kept the default 1-day retention. Twenty-one days is more than 14, so the saved position dropped out of history around day 14. A stale stream cannot be repaired. You must create it again.
- Retention is your safety margin, and the stale date tells you how much is left. `SHOW STREAMS` shows `stale_after`, which moves forward each time the stream is read. Nobody watched it during the freeze.

Two details matter for prevention:

- `SYSTEM$STREAM_HAS_DATA` keeps a stream fresh only while the stream is *empty*. A busy CDC (change data capture, a feed of changes) table is never empty.
- The `CHANGES` clause can rebuild the changes only within Time Travel retention. With 1 day, it cannot go back 21 days.

**2. Production architectural fix**

1. **Confirm, and stop further loss.** `SHOW STREAMS` shows `stale = true`. Record the time **T0** and create the stream again at once (`CREATE OR REPLACE STREAM ... COPY GRANTS`). From T0 onwards, nothing more is lost.
2. **Fill the gap from the staging table itself.** The staging rows still exist. Only the stream's record of them was lost. The method depends on the table's design:
   - **Append-only CDC log** (rows are only added; each row has an operation and a source LSN, a log position number, or a commit time).
     - MERGE every row whose LSN is above the highest one already applied to the target, and whose commit time is before T0.
     - Apply them in LSN order.
     - Applying by LSN is safe to repeat, so overlap with the new stream does no harm.
   - **Current-state copy** (rows updated in place).
     - Compare staging with the target on the primary key, using a full outer join.
     - Compare `HASH()` (a short fingerprint) of the other columns.
     - Then insert, update or delete.
     - This scans two Snowflake tables. It does not pull data again from the core banking system.
   - Pull from the source again only for keys the comparison cannot settle, such as deleted rows that the copy no longer shows.
3. **Resume the task.** Its first run reads the new stream from T0.
4. **Prevent it next time.**
   - Freeze *releases*, not data flow. Keep the MERGE running.
   - If reading really must stop, run a tiny "drain" task. It copies the stream into a lasting table of waiting changes. That keeps the saved position fresh and the changes safe for later.
   - Alert when `stale_after` is less than 3 days away.
   - For a planned long pause, raise `MAX_DATA_EXTENSION_TIME_IN_DAYS` on that table. It will then keep more history in storage.

```sql
-- drain task: keeps the offset fresh during a freeze (shape only)
CREATE TASK drain_cdc WAREHOUSE = etl_xs SCHEDULE = '60 MINUTE'
  WHEN SYSTEM$STREAM_HAS_DATA('stg_cdc_stream')
AS INSERT INTO cdc_backlog
   SELECT *, CURRENT_TIMESTAMP() AS drained_at   -- includes METADATA$ACTION, METADATA$ISUPDATE
   FROM stg_cdc_stream;

ALTER TABLE stg_accounts SET MAX_DATA_EXTENSION_TIME_IN_DAYS = 30;
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Keep the MERGE running | No gap at all | The change-freeze rules must allow data jobs |
| Drain to backlog | Offset stays fresh, changes kept | One more table and task |
| Raise the extension to 30 | Survives longer pauses | More history and storage kept, and a compliance check |
| Longer table retention | CHANGES clause can rebuild deltas | Time Travel storage on a table that changes a lot |

Choose the drain for planned pauses. Raise the extension only for tables where history is cheap.

#### Follow-up question and quick answer

> **Follow-up:** Would a stream on a shared table from the bank's data provider have survived 14 days?
>
> **Quick answer:** Not necessarily. Streams on shared tables do not extend the provider's retention. With 7 days of retention on the provider's side, the consumer's stream goes stale after 7. Read shared streams more often than the provider's retention period.

> 🔗 **Go deeper:** [Time Travel and Fail-safe](#de-warehouse-showdown/h-time-travel-and-fail-safe) · [Q643. Orphaned slot fills storage to read-only](#sa-m13/h-q643-orphaned-slot-fills-storage-to-read-only) · [Retention, log growth and the cost to OLTP](#de-oltp-ingestion/h-retention-log-growth-and-the-cost-to-oltp)

### Q725. One stream, two statements, a starved audit table

> **Scenario.** A clothing shop's task reads one stream in two separate statements, without a shared transaction. One is an INSERT into the fact table, one into an audit table. The audit table silently misses most batches. Explain when a stream's position moves, and how you feed several targets from one stream.

> **The idea:** A stream's position moves when a change that reads it is committed. To feed two targets, read it once inside one transaction.

#### Architectural answer

**1. Root cause / core challenge**

A stream's saved read position (offset) moves when a **data-change (DML) transaction that reads it commits** (saves).

- AUTOCOMMIT defaults to TRUE, so each INSERT is its own transaction.
- The first INSERT reads the stream, commits, and moves the position to that transaction's start time.
- The second INSERT then sees only changes that arrived in the few milliseconds between the two statements. That is usually nothing, sometimes a few rows.
- No error appears, because reading nothing is allowed. So "silently misses most batches" is exactly what you should expect.

Two wrong ideas keep this bug alive:

- **A plain SELECT never moves the position,** so testing each statement by hand looks fine.
- **A Snowflake Scripting block's `BEGIN ... END` is not a transaction.** The docs warn that the keyword that starts a block is different from the one that starts a transaction. Putting the two INSERTs in a scripting block changes nothing.

How to prove it:

- Compare the fact and audit row counts for each task run.
- In query history, the second statement reads almost no rows from the stream.

**2. Production architectural fix**

Choose one of these patterns for each pipeline.

1. **One statement, many targets: `INSERT ALL`.** A multi-table insert reads the stream once and writes to the fact table and the audit table in one transaction. It is the simplest fix when every target only inserts.
2. **A clear transaction, when you need MERGE or several steps.** Inside `BEGIN TRANSACTION ... COMMIT`, all statements see the same change records (repeatable read). The position moves once, at commit. Rules:
   - No DDL (structure changes) inside, because DDL silently commits the open transaction. That includes `CREATE TEMPORARY TABLE`.
   - Roll back on any error, so the position does not move.
3. **Save a copy, then send it to many.** In one transaction, insert the stream into a lasting `batch_changes` table with a batch ID. Then run any number of MERGEs from that table. Delete the batch only after every target succeeds. You can retry a failed audit load without losing changes.
4. **One stream per consumer.** Snowflake itself recommends this. Each target gets its own position, schedule and failure area. So the audit stream can lag or fail without affecting anything else. The cost is one more stream keeping history on the source.

```sql
-- pattern 1: one read, two targets, one commit (shape only)
INSERT ALL
  INTO fact_sales (order_id, sku, qty, amount, changed_at)
    VALUES (order_id, sku, qty, amount, changed_at)
  INTO audit_sales (order_id, action, is_update, batch_ts)
    VALUES (order_id, action, is_update, batch_ts)
SELECT order_id, sku, qty, amount, changed_at,
       METADATA$ACTION AS action, METADATA$ISUPDATE AS is_update,
       CURRENT_TIMESTAMP() AS batch_ts
FROM sales_stream;
```

```sql
-- pattern 2: MERGE plus audit under one offset (shape only)
BEGIN TRANSACTION;
MERGE INTO fact_sales f USING sales_stream s ON f.order_id = s.order_id ...;
INSERT INTO audit_sales SELECT order_id, METADATA$ACTION, METADATA$ISUPDATE,
       CURRENT_TIMESTAMP() FROM sales_stream;
COMMIT;
```

**Safety rule.** Add a check to the task chain: fact and audit counts per batch must match, or it alerts. Add a code-review rule too: a stream may appear in only one autocommit statement per task.

**3. Key trade-offs**

| Pattern | Best for | Watch out |
|---|---|---|
| INSERT ALL | Inserts only | No MERGE, no deletes |
| Explicit transaction | MERGE plus audit | No DDL. One failure rolls back both |
| Batch table | Many targets, retries | Extra storage and clean-up |
| Stream per consumer | Separate SLAs | More history kept, and targets drift apart in time |

Use a stream per consumer when different people own the targets. Use a transaction or INSERT ALL when the targets must match exactly.

#### Follow-up question and quick answer

> **Follow-up:** Inside the explicit transaction, what happens to a change committed to the source table between the MERGE and the INSERT?
>
> **Quick answer:** Neither statement sees it, because the transaction reads the same fixed picture of the data each time. The position moves to the transaction's start time. So the late change appears in the next run and is not lost.

> 🔗 **Go deeper:** [Dynamic tables](#de-warehouse-showdown/h-dynamic-tables) · [Five tools for idempotent pipelines](#de-elt-medallion/h-five-tools-for-idempotent-pipelines)

### Q726. Stream-aware task graph for 5-minute claims loads

> **Scenario.** An insurer's graph of 40 tasks runs every 5 minutes. When one MERGE takes 8 minutes, runs overlap or are skipped and claim dashboards go out of date. Also, 70% of runs find no new data but still start a warehouse. How do you redesign with stream checks, serverless tasks and sensible run limits?

> **The idea:** One slow step delays a whole chain of tasks. Check for new data first and decide what happens when runs overlap.

#### Architectural answer

**1. Root cause / core challenge**

The task graph (tasks linked in order) is scheduled as one unit. So its slowest statement sets the speed for all 40 tasks.

- **Skips.** The default `OVERLAP_POLICY` is NO_OVERLAP. Snowflake starts the next root (first task) run only after every child task has finished. When the graph runs longer than its schedule, the docs say "at least one run of the task graph is skipped". So an 8-minute MERGE on a 5-minute schedule drops every other time slot. Claims data is then 10 minutes old or more.
- **Overlaps.** The older `ALLOW_OVERLAPPING_EXECUTION = TRUE` is deprecated (being retired) and now means ALLOW_CHILD_OVERLAP. A new run of the graph then starts while the old MERGE is still running. So two runs fight over the same target tables.
- **Empty runs.** The root has no WHEN condition, so every run starts the warehouse. A warehouse you manage bills at least 60 seconds on each resume. A WHEN condition is checked by cloud services without a warehouse. It costs only "a nominal charge" (very small) when the task is skipped.

**How to prove it:**

- `TASK_HISTORY` shows SKIPPED states, and the gap between planned and actual start times.
- Graph run times against the 5-minute schedule (`COMPLETE_TASK_GRAPHS`).
- `WAREHOUSE_METERING_HISTORY` shows a resume every 5 minutes, while the MERGEs report zero changed rows in 70% of runs.

**2. Production architectural fix**

1. **Stop the harm.** Set the root back to NO_OVERLAP and put `USER_TASK_TIMEOUT_MS` on the slow MERGE. A runaway run then fails and alerts, instead of silently using up time slots.
2. **Split the graph by how fresh the data must be.** Make, say, five graphs (claims, policy, payments, reference, reporting), each with its own root and streams. The slow policy MERGE can then no longer delay the claims branch that feeds the dashboards.
3. **Make each root check its stream.**
   - Use a triggered task (runs when data arrives): no SCHEDULE, and a WHEN condition such as `SYSTEM$STREAM_HAS_DATA('a') OR SYSTEM$STREAM_HAS_DATA('b')`. Triggered tasks have been GA since July 2024.
   - They run at most every 30 seconds by default. `USER_TASK_MINIMUM_TRIGGER_INTERVAL_IN_SECONDS` can lower that to 10.
   - A health check every 12 hours stops quiet streams going stale.
   - Check the current docs on triggered roots for graphs. If not possible, keep `SCHEDULE = '5 MINUTES'` plus the WHEN condition.
   - The function never wrongly says "empty", but it can return TRUE for an empty stream. So every MERGE must do no harm on empty input.
4. **Go serverless where the load comes in bursts.**
   - Leave out WAREHOUSE and set `TARGET_COMPLETION_INTERVAL`, which serverless triggered tasks require. Snowflake chooses the size of each run, from recent runs, to finish within that time.
   - Limit the size with `SERVERLESS_TASK_MIN_STATEMENT_SIZE` and `SERVERLESS_TASK_MAX_STATEMENT_SIZE` (defaults XSMALL and XXLARGE). When a task reaches the maximum, the interval is ignored.
   - For work that must not fail, the docs point to tasks you manage on a dedicated warehouse. So keep the claims MERGE there if finance treats it as critical.
5. **Fix the 8-minute MERGE.**
   - Remove duplicates from the stream first (`QUALIFY ROW_NUMBER()`).
   - Add a date filter on the target so the join can skip micro-partitions.
   - Split new claims (add) from changed claims (MERGE).
   - Read each stream inside one clear transaction.
6. **Set run limits and monitoring.**
   - Set `TASK_AUTO_RETRY_ATTEMPTS` on the root (0–30, default 0), and keep `SUSPEND_TASK_AFTER_NUM_FAILURES` (default 10).
   - Add a finaliser task, which runs after all others "complete or fail to complete". It records how fresh the data is and sends an alert on failure.

```sql
-- Shape only: check the current docs
CREATE OR REPLACE TASK claims.root
  TARGET_COMPLETION_INTERVAL = '3 MINUTES'
  SERVERLESS_TASK_MAX_STATEMENT_SIZE = 'LARGE'
  USER_TASK_TIMEOUT_MS = 600000
  WHEN SYSTEM$STREAM_HAS_DATA('raw.claims_s')
    OR SYSTEM$STREAM_HAS_DATA('raw.claim_lines_s')
AS CALL ops.log_run_start('claims');

CREATE OR REPLACE TASK claims.finaliser
  FINALIZE = claims.root
AS CALL ops.record_freshness('claims');
```

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Triggered roots | No empty warehouse starts. Less delay | Runs come in bursts. A false "has data" still starts the graph |
| Serverless tasks | Right size for each run, no idle warehouse | Docs advise against it for must-not-fail work. You need size limits |
| Smaller graphs | Slow branches stop blocking fast ones | More roots, markers and alerts to own |
| Overlap allowed | Graph keeps its rhythm | Two writers on one table at once. Only for safe-to-repeat, separate work |

#### Follow-up question and quick answer

> **Follow-up:** 70% of runs find no new data. Why not just run every 15 minutes?
>
> **Quick answer:** That cuts empty starts but triples the delay when claims do arrive. It does nothing about an 8-minute MERGE holding the graph. A triggered root skips empty runs at almost no cost and starts within about 30 seconds of new data.

> 🔗 **Go deeper:** [Idempotency: the property that makes retries boring](#de-elt-medallion/h-idempotency-the-property-that-makes-retries-boring) · [Which trigger?](#de-elt-medallion/h-which-trigger)

### Q727. Full refreshes behind a fourfold Dynamic Tables bill

> **Scenario.** A media company replaces 25 stream and task pipelines with Dynamic Tables with a 1-minute target delay (lag), and credits grow four times. History shows most refreshes are FULL, not INCREMENTAL. Which query features forced full refreshes? How do you choose refresh modes, target lags and where to split the pipeline?

> **The idea:** A **Dynamic Table** refreshes itself, either only for changes or completely. Some query features force the costly full refresh.

#### Architectural answer

**1. Root cause / core challenge**

The old pipelines processed only the changes from streams. The new Dynamic Tables (tables that refresh themselves) recalculate their whole query whenever a source table changes. With a 1-minute lag (allowed data age), a busy source changes every minute.

**The refresh mode is fixed when you create the table.** With the default `REFRESH_MODE = AUTO`, Snowflake chooses the mode once, at creation, and never checks again. ALTER cannot change it. So a table that got FULL (recalculate everything) stays FULL.

**Common copied SQL that blocks incremental refresh** (updating only what changed), from the list in the docs:

- `CURRENT_TIMESTAMP() AS loaded_at` or `UUID_STRING()` in SELECT. Functions that give a different value each time are fine in WHERE, HAVING or QUALIFY, but not in SELECT.
- EXCEPT or MINUS to find missing rows, `WHERE EXISTS` subqueries, and LIMIT or TOP.
- ROLLUP, CUBE or GROUPING SETS for dashboard subtotals.
- Outer joins with conditions other than "equals", such as a range join on `event_ts BETWEEN valid_from AND valid_to`.
- UDTFs (custom table functions), which always force FULL.
- Session functions such as CURRENT_ROLE.
- A few window function forms: the docs list PERCENT_RANK, DENSE_RANK and RANK with sliding frames, and ANY_VALUE.
- A source dynamic table that is FULL, which stops AUTO choosing incremental for tables after it.
- A source table without change tracking.

**How to prove it:**

- `SHOW DYNAMIC TABLES` returns `refresh_mode` and `refresh_mode_reason`. It is the only place to see the reason.
- `DYNAMIC_TABLE_REFRESH_HISTORY` gives `refresh_action` (FULL, INCREMENTAL, NO_DATA, REINITIALIZE) and a `STATISTICS` object with copied rows and run time.

**2. Production architectural fix**

1. **Reduce the lag settings first.**
   - Set each lag to what its users really read: 10 or 15 minutes for most dashboards, 1 minute only where a live view needs it.
   - Set in-between tables to `TARGET_LAG = DOWNSTREAM` (refresh when a later table needs it).
   - Short lags on sources that rarely change only add NO_DATA checks. These bill as cloud services when above 10% of daily warehouse credits.
2. **Rewrite each FULL table to remove its reason.**
   - Drop `loaded_at`, or use the source's own timestamp.
   - Turn EXCEPT into an equality LEFT JOIN with an IS NULL filter.
   - Expand range lookup tables to one row per day in advance, so the join becomes "equals" on the date.
   - Replace random UUID keys with a hash of the natural key (the real business fields).
   - Move subtotals into the BI (reporting tool) layer.
   - Store UDTF output in its own table.
3. **Create again with a clear mode.**
   - Use `REFRESH_MODE = ADAPTIVE` (GA on 2026-07-30). It refreshes incrementally, and rebuilds fully when that is cheaper. So it suits sources with occasional big loads.
   - Use INCREMENTAL where you want creation to fail if blocking SQL comes back.
   - Since 2026-11-20, AUTO means ADAPTIVE for new tables that can be incremental. But existing tables keep their old mode, so you must create them again (CREATE OR REPLACE or CREATE OR ALTER).
   - Plan one full first load per table. Set an `INITIALIZATION_WAREHOUSE`, which ADAPTIVE full rebuilds use, so they do not block normal refreshes.
4. **Keep FULL on purpose where it wins.** Small lookup tables, and tables where most rows change each time, are cheaper to recalculate. Give them long lags.
5. **Split the pipeline at stable layers.**
   - Use dynamic tables for simple joins and summaries written as a query.
   - Keep streams and tasks where the logic is step by step, writes to several targets, or needs keys that differ each time.
   - Freeze old history with `FROZEN WHERE` (formerly `IMMUTABLE WHERE`), so refreshes touch only recent data.
6. **Safety rules.**
   - A CI step fails any release where `refresh_mode = 'FULL'` for a table not on an approved list.
   - Give each business area its own refresh warehouse with a budget alert.

```sql
-- Shape only: check the current docs
SHOW DYNAMIC TABLES IN DATABASE media;
SELECT "name", "refresh_mode", "refresh_mode_reason", "target_lag"
FROM TABLE(RESULT_SCAN(LAST_QUERY_ID()))
WHERE "refresh_mode" = 'FULL';

SELECT name, refresh_action, COUNT(*) AS refreshes,
       SUM(statistics:executionTimeMs::NUMBER) / 60000 AS exec_minutes
FROM TABLE(INFORMATION_SCHEMA.DYNAMIC_TABLE_REFRESH_HISTORY(
       NAME_PREFIX => 'MEDIA.', RESULT_LIMIT => 10000))
GROUP BY 1, 2
ORDER BY exec_minutes DESC;
```

**3. Key trade-offs**

- **Longer lag against freshness.** This is the biggest saving. It is a business decision, not an engineering one, so get it approved.
- **ADAPTIVE against INCREMENTAL.** ADAPTIVE protects you from an expensive incremental refresh after a big load. INCREMENTAL fails loudly, which protects the SQL.
- **Rewrites.** Hash keys and expanded lookup tables change behaviour. Test against the old results.
- **Recreation.** Each new creation costs one full load. Do it outside busy hours.
- **Dynamic tables against streams and tasks.** Less code and scheduling, against clear control of transactions and side effects.

#### Follow-up question and quick answer

> **Follow-up:** If everything had used ADAPTIVE mode, would the high bill have been avoided?
>
> **Quick answer:** No. ADAPTIVE has the same query rules as INCREMENTAL. So a table with EXCEPT or a UDTF still cannot be incremental. ADAPTIVE only chooses between incremental and rebuild for queries that already qualify.

> 🔗 **Go deeper:** [Dynamic tables](#de-warehouse-showdown/h-dynamic-tables) · [5. Snowflake: a dynamic table instead of a scheduled rebuild](#de-warehouse-showdown/h-5-snowflake-a-dynamic-table-instead-of-a-scheduled-rebuild)

### Q728. Six-level Dynamic Table chain misses 5-minute SLA

> **Scenario.** A delivery company's chain of six Dynamic Tables promises data under 5 minutes old to the control room. Yet the last table is often 25 minutes late at the morning peak. Explain how target lag adds up along a chain and competes for warehouse capacity, and how you would really guarantee the SLA.

> **The idea:** Target lag is a goal, not a promise, and covers the whole chain from the source. Every level must fit inside it.

#### Architectural answer

**1. Root cause / core challenge**

The docs are clear: "Target lag is best-effort, not a guarantee." Three things turn a 5-minute target into 25 minutes.

1. **Lag covers the whole chain.** It is measured from the source tables at the start of the pipeline, not from the table just before. The last table's 5 minutes must cover all six refreshes.
2. **Refreshes run one after another.** Snowflake refreshes in dependency order and keeps the whole pipeline consistent, so every level reads the same point in time. Level 6 cannot start until level 5 has refreshed to that time. If a refresh is still running when the next is due, Snowflake waits instead of starting a second one. So one slow cycle delays the next.
3. **The warehouse is shared at busy times.** At 07:00 the chain competes with reporting and ELT load on one warehouse. Each refresh waits in a queue before it runs.

Illustrative maths:

- Each level waits 90 s and runs 120 s.
- 6 levels × (90 s + 120 s) = 21 minutes.
- Add the wait for the next cycle, and you get 25 minutes.
- One level that got FULL mode makes it worse.

**How to prove it:**

- `INFORMATION_SCHEMA.DYNAMIC_TABLES()` gives `time_within_target_lag_ratio` and `maximum_lag_sec`. The docs say a ratio below 0.90 means the table usually misses its target.
- `DYNAMIC_TABLE_REFRESH_HISTORY` gives, for each level, `STATISTICS.queuedTimeMs` against `executionTimeMs`, `COMPLETION_TARGET` against `refresh_end_time`, and `refresh_action`.
- `WAREHOUSE_LOAD_HISTORY` shows queued load between 07:00 and 09:00.

**2. Production architectural fix**

1. **Split the time budget.** Share 300 seconds across the levels: for example 40 seconds each for six levels, plus time for scheduling. Measure which level breaks its share. Usually one or two levels take most of the time.
2. **Separate the compute.**
   - Point the control-tower (live operations view) tables at a dedicated warehouse (`WAREHOUSE = tower_wh`), with no reporting and no one-off work on it.
   - Size it for the slowest level's busiest batch of changes.
   - Make it multi-cluster if parallel branches refresh together. Set an `INITIALIZATION_WAREHOUSE` so full rebuilds never block the chain.
3. **Make the chain shorter.**
   - Six levels usually copy old staging steps. Move simple column choices and filters into the next table, aiming for three levels.
   - Each level removed means one less refresh in the line and one less queue wait.
4. **Make every level incremental** (ADAPTIVE or INCREMENTAL), and check `refresh_mode_reason`. A single FULL level breaks the budget.
5. **Set the lags correctly.**
   - Set in-between tables to DOWNSTREAM, so they refresh only when the last table needs them.
   - Set the last table's lag below the promise (say 3 minutes; the minimum is 60 seconds), because target lag is a goal, not an SLO.
   - A later table cannot have a shorter lag than a fixed lag before it.
6. **Make the active data smaller.** Freeze shipments older than a few days with `FROZEN WHERE`, so busy-time refreshes touch only live shipments.
7. **Design a fast route if 5 minutes is in the contract.** Serve the control tower from a short table over the last few hours of events. It should have one or two levels. Let the deep chain serve history with a longer lag.
8. **Monitor and show freshness.**
   - Alert when the last table's lag passes 4 minutes or its ratio drops below 0.9.
   - Event-table alerts on refresh failures need `LOG_EVENT_LEVEL` set first.
   - Show "data as of 07:42" in the control tower, taken from the data timestamp.

```sql
-- Shape only: check the current docs
SELECT name,
       AVG(statistics:queuedTimeMs::NUMBER) / 1000    AS avg_queue_s,
       AVG(statistics:executionTimeMs::NUMBER) / 1000 AS avg_exec_s,
       AVG(DATEDIFF('second', data_timestamp, refresh_end_time)) AS avg_lag_at_end_s,
       COUNT_IF(refresh_action = 'FULL') AS full_refreshes
FROM TABLE(INFORMATION_SCHEMA.DYNAMIC_TABLE_REFRESH_HISTORY(
       NAME_PREFIX => 'OPS.TOWER', RESULT_LIMIT => 10000))
WHERE HOUR(refresh_start_time) BETWEEN 6 AND 9
GROUP BY name
ORDER BY avg_lag_at_end_s;
```

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Dedicated warehouse | Removes waiting at busy times | Credits for a warehouse that runs all morning |
| Fewer levels | Shorter line of steps | Bigger SQL per table, harder to test |
| Lower final lag | Spare time against the promise | More refreshes and change checks |
| Hot path | Freshness you can put in a contract | A second model to check against history |

Choose differently if 5 minutes is only a wish. Then show the as-of time and accept 10 minutes at busy times.

#### Follow-up question and quick answer

> **Follow-up:** Why not set every level's target lag to 1 minute?
>
> **Quick answer:** Lag is measured from the start, so six refreshes one after another still set the lowest possible time. Shorter lags only add refresh attempts and NO_DATA checks. Snowflake waits for a running refresh instead of overlapping it. Removing queues and levels shortens the path. Tighter lags do not.

> 🔗 **Go deeper:** [Dynamic tables](#de-warehouse-showdown/h-dynamic-tables) · [Warehouse sizing, auto-suspend and multi-cluster policies](#de-warehouse-showdown/h-warehouse-sizing-auto-suspend-and-multi-cluster-policies)

### Q729. Late-arriving usage billing with auditable re-runs

> **Scenario.** A new usage billing pipeline for a software vendor must sum 300 million usage events a day. Events can arrive up to 48 hours late, and finance must be able to audit and rerun invoices. Do you use Dynamic Tables, Streams and Tasks, or materialized views, and why?

> **The idea:** Live derived tables keep changing, but an invoice must stay fixed. Choose tools that can freeze and rerun a known set of inputs.

#### Architectural answer

**1. Root cause / core challenge**

The three needs pull in different directions.

- **Volume.** 300 million events a day is about 3,500 a second on average (300,000,000 ÷ 86,400). Peaks will be higher.
- **Changing data.** Any day stays open for 48 hours of late events.
- **Fixed data.** An invoice must be a frozen result from a known set of inputs that you can run again.

So you cannot use objects that are "always current" for the invoice itself.

- **Materialized views have the wrong shape.**
  - They read a single table with no joins, so they cannot join contracts and rate cards (price lists).
  - They allow no UDFs, no HAVING and no CURRENT_TIMESTAMP.
  - They support only some summary functions, cannot sit on views or dynamic tables, and need Enterprise Edition.
  - The docs say their data "is always current". An audit re-run cannot use that.
- **Dynamic tables suit early (provisional) usage figures.** An incremental GROUP BY takes late rows as normal changes. But a dynamic table's content at a past time exists only in Time Travel. That is at most 90 days on Enterprise, and users cannot recover from Fail-safe. That is too short for invoice disputes.
- **Streams and tasks give clear boundaries.** You get run IDs, transactions and follow-on actions. That is what closing a billing period needs.

**So the answer is a mix:** a dynamic table for running usage, and a task-driven, insert-only invoice run.

```mermaid
flowchart LR
  A["Metered events<br/>Snowpipe Streaming"] --> B["raw events<br/>append-only,<br/>event ts and ingested at"]
  B --> C["usage daily<br/>dynamic table, ADAPTIVE,<br/>frozen after 3 days"]
  C --> D["Customer usage<br/>portal"]
  B --> E["Invoice run task<br/>period close plus 48h"]
  E --> F["invoice run and<br/>invoice lines,<br/>insert-only"]
  B --> G["Stream: events<br/>after cutoff"]
  G --> H["Adjustments task<br/>next-cycle lines"]
  H --> F
```

**2. Production architectural fix**

1. **Raw layer.**
   - An add-only `raw_events` table with `event_id`, `event_ts`, `ingested_at` and the raw message, clustered on event date.
   - Producers retry, so remove duplicates by `event_id` later. Never update raw data.
2. **Provisional usage.**
   - A dynamic table (ADAPTIVE) removes duplicates with `QUALIFY ROW_NUMBER()`, then does GROUP BY tenant, meter and day. It has a target lag (allowed data age) of 15 minutes for the usage web page.
   - Add `FROZEN WHERE (usage_date < CURRENT_DATE() - 3)`. Refreshes then touch only the open late period, not all the history at 300 million rows a day.
   - The docs do not say what happens to new source rows that fall in a frozen part. So the invoice process below must not depend on it.
3. **Invoice run.**
   - A task runs after the period ends, plus the 48-hour grace time and a safety margin.
   - It writes an `invoice_run` row: run ID, period, the `ingested_at` cutoff, rate-card version, code version, row count and a checksum (a fingerprint of the data).
   - It calculates `invoice_lines` directly from raw rows `WHERE event_ts` is in the period `AND ingested_at <= cutoff`, joined to the versioned rate card.
   - The cutoff means the input is always the same for as long as raw data is kept. It does not depend on Time Travel.
4. **Re-runs.** A re-run has a new run ID with the same cutoff and rate-card version. It must give the same checksum. A corrected run is a new run, and finance marks which one is sent. Nothing is changed in place.
5. **Events later than 48 hours.**
   - A stream on `raw_events` feeds a task. It picks up rows with `event_ts` in a closed period and `ingested_at` after that period's cutoff.
   - It writes them as correction lines on the next invoice.
   - Reading the stream and inserting are committed together, so each late event is billed once.
6. **Controls.**
   - No UPDATE or DELETE permission on invoice tables.
   - Time Travel on them for human mistakes.
   - Keep raw data for the dispute period in the contract.
   - A daily check compares provisional usage with billed totals per tenant.

**3. Key trade-offs**

| Option | Fits | Fails |
|---|---|---|
| Materialized views | Speed-ups on one table | No joins. Always current, so you cannot replay |
| Dynamic tables | Provisional usage, late data, little code | No saved versions of results. Audit only through Time Travel |
| Streams and tasks | Period close, corrections, exactly-once hand-over | More code and scheduling to own |
| Hybrid | Both freshness and audit | Two routes to compare every day |

#### Follow-up question and quick answer

> **Follow-up:** Finance corrects a rate card after invoices went out. What happens?
>
> **Quick answer:** You publish a new rate-card version and do a new invoice run with the same cutoff. The difference is sent as a credit or debit note against the first invoice, which is never changed. The audit record then shows both runs, their versions and checksums.

> 🔗 **Go deeper:** [Exactly-once vs effectively-once](#de-elt-medallion/h-exactly-once-vs-effectively-once) · [Q225. Event sourcing or CRUD for a 7-year audit trail](#sa-m05/h-q225-event-sourcing-or-crud-for-a-7-year-audit-trail)

## Private Link, Entra identity and secure data sharing (Q730–Q737)

These cases are about private network paths, sign-in and giving data to others safely.

### Q730. Internal stage traffic bypasses Snowflake Private Link

> **Scenario.** A UK building society turns on Azure Private Link to its Snowflake account and blocks public access with a network policy. Queries work, but large result downloads and internal stage PUT and GET fail or still use the internet. What did the design miss about internal stages and host names? How do you fix it?

> **The idea:** A private connection needs every host name your client uses to resolve privately. File transfer goes to a different address from queries.

#### Architectural answer

**1. Root cause / core challenge**

The design made one hostname private. Snowflake clients talk to two.

1. **The service endpoint** (account URL, regionless URL, and OCSP URL, which checks certificates) goes through the account's private endpoint. That is why queries work.
2. **The internal stage** (Snowflake's own file area) is an Azure storage account that Snowflake manages, `<name>.blob.core.windows.net`. It holds the user, table and named stages.
   - PUT and GET (upload and download) move files directly between the client and that storage address.
   - Large query results are read from the same STAGE addresses. Snowflake's connectivity guide notes that without access to "all STAGE endpoints", clients can get small results but fail on large ones (over 100 KB).

**Why the network policy did not help.** It controls access to the Snowflake service only. The docs say that on Azure "you cannot use a network rule to restrict access to the internal stage". So the stage stayed public, and clients got its public IP address.

Where outgoing traffic to Azure Storage was open, it went over the internet. Where the firewall blocked it, PUT, GET and large reads failed. That explains both problems.

**How to prove it:**

1. Run `nslookup` (a DNS lookup tool) on each STAGE host from `SYSTEM$ALLOWLIST_PRIVATELINK` on a client network. It returns a public IP.
2. Firewall logs show port 443 traffic to public Azure Storage addresses.
3. A 50 KB result works where a 5 MB result fails.

```mermaid
flowchart LR
  C["Client: JDBC, ODBC,<br/>Python, SnowSQL"] --> R["DNS Private Resolver"]
  R --> Z1["privatelink zone<br/>for Snowflake hosts"]
  R --> Z2["privatelink.blob zone<br/>stage account record"]
  C -->|"queries, auth"| PE1["Private Endpoint<br/>Snowflake service"]
  C -->|"PUT, GET,<br/>large results"| PE2["Private Endpoint<br/>blob sub-resource"]
  PE1 --> S["Snowflake account"]
  PE2 --> ST["Internal stage<br/>Snowflake-managed storage"]
```

**2. Production architectural fix**

1. **Turn on Private Link for stages** (needs Business Critical or higher, which the account already needs for Private Link).
   - Set `ENABLE_INTERNAL_STAGES_PRIVATELINK = TRUE`. Then read the stage storage account's resource ID from `SYSTEM$GET_PRIVATELINK_CONFIG`. The function reference spells the key `privatelink-internal-stage`. The Azure guide writes `privatelink_internal_stage`.
   - Register the subscription with the Microsoft.Storage resource provider.
2. **Create and approve the endpoint.**
   - Create a private endpoint (a private IP for a service) in the hub to that storage account, with target sub-resource `blob`.
   - Approve it with `SYSTEM$AUTHORIZE_STAGE_PRIVATELINK_ACCESS('<endpoint resource ID>')`. Confirm with `SYSTEM$GET_STAGE_PRIVATELINK_AUTHORIZED_ENDPOINTS`.
3. **DNS (name lookup) for the stage.**
   - Add `<stage account>.privatelink.blob.core.windows.net` to the society's central privatelink.blob zone, linked to the resolver VNet (Azure network).
   - Snowflake warns that the first approval creates the public CNAME (alias record). So turn on **Fallback to Internet** on the zone first.
4. **DNS for the service.**
   - Every value the function returns must resolve to the account endpoint's IP. This covers account and regionless URLs, `privatelink_ocsp-url` and the Snowsight (web screen) URLs. It also covers the dashed forms if the account name has an underscore.
   - Allow port 443, and port 80 for OCSP checks.
   - Check with `snow connection test`.
5. **Proxies.** Make these hosts skip the company proxy, or make the proxy look them up in the private zones. Otherwise the proxy finds the public address.
6. **Close the public route to the stage.**
   - First list who uses the public stage: Azure Data Factory, the Power BI service and any SaaS tool.
   - Then run `SYSTEM$BLOCK_INTERNAL_STAGES_PUBLIC_ACCESS()`, or its `_WITH_EXCEPTION` form for named address ranges (CIDRs, Azure only).
   - Check the result with `SYSTEM$INTERNAL_STAGES_PUBLIC_ACCESS_STATUS()`.
7. **Make the network policy stricter.** Allow a network rule of `TYPE = AZURELINKID`, with the LinkID from `SYSTEM$GET_PRIVATELINK_AUTHORIZED_ENDPOINTS`. Then only the approved endpoint reaches the service.
8. **Safety rule.** An hourly test from each client network runs a PUT, a GET and a 5 MB read. It alerts if a name resolves to a public address.

```sql
-- Shape only: check the current docs
ALTER ACCOUNT SET ENABLE_INTERNAL_STAGES_PRIVATELINK = TRUE;
SELECT SYSTEM$GET_PRIVATELINK_CONFIG();          -- stage resource ID
SELECT SYSTEM$AUTHORIZE_STAGE_PRIVATELINK_ACCESS('<pe-resource-id>');
SELECT SYSTEM$BLOCK_INTERNAL_STAGES_PUBLIC_ACCESS();   -- after testing

CREATE NETWORK RULE sec.pe_only MODE = INGRESS TYPE = AZURELINKID
  VALUE_LIST = ('<link-id>');
CREATE NETWORK POLICY pl_only ALLOWED_NETWORK_RULE_LIST = ('sec.pe_only');
```

**3. Key trade-offs**

- **Blocking public stage access** closes the gap, but it can break managed services such as Data Factory. Snowflake warns about this, so make the change in stages.
- **The exception list** keeps one SaaS tool working. But it is an internet route that the regulator will ask about.
- **A second endpoint, DNS records and tests** add endpoint charges and daily work. Each extra VNet needs its own endpoint or a route to the hub.

#### Follow-up question and quick answer

> **Follow-up:** Why not just allow the stage's public hostname on the firewall and skip the second endpoint?
>
> **Quick answer:** Traffic would still reach a public storage address over the internet. You could never lock the stage to private access, which fails the society's "no public data path" rule. The private endpoint lets you block public access and prove it with the status function.

> 🔗 **Go deeper:** [The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain) · [Q110. On-premises 403s after storage goes private](#sa-m03/h-q110-on-premises-403s-after-storage-goes-private) · [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round)

### Q731. Snowsight blank pages after Private Link

> **Scenario.** A defence manufacturer moves Snowflake to Private Link. Drivers and data tools connect fine over ExpressRoute, but Snowsight (web screen) users get blank pages and sign-in loops from every office. Explain how you check the host names, DNS records and network policy that the browser path needs.

> **The idea:** The web screen and database drivers use different host names. Private DNS must cover both sets.

#### Architectural answer

**1. Root cause / core challenge**

Drivers (database client libraries) and Snowsight (Snowflake's web screen) use different hostnames. The project only set up DNS for the drivers' names.

- **Drivers** use `privatelink-account-url` (or the regionless account URL) and the OCSP URL. Snowflake's Azure guide tells you to set up exactly those, so they work.
- **Snowsight** needs more keys from `SYSTEM$GET_PRIVATELINK_CONFIG`:
  - `snowsight-privatelink-url` (regional);
  - `regionless-snowsight-privatelink-url`, which Snowsight also uses internally to reach the account.

  Users sign in at `app-<org>-<account>.privatelink.snowflakecomputing.com` or `app.<region>.privatelink.snowflakecomputing.com`. If those names are missing from DNS, or resolve to public addresses, the page frame loads but its API calls fail. That is the blank page.
- **The sign-in loop is SAML** (the single sign-on protocol). The SAML2 integration's `SAML2_SNOWFLAKE_ISSUER_URL` and `SAML2_SNOWFLAKE_ACS_URL` (where the sign-in answer is sent) default to the account's old public URL unless someone sets them. Snowflake also says SSO "works with only one account URL at a time". Entra sends the answer to the public ACS URL. The network policy rejects the public route, and the browser goes back to the login page.

"Every office" points to shared equipment. It may be a conditional forwarder (a DNS rule) that covers only the account record. Or a web proxy that looks up names itself and sends browsers to the public address. Drivers on servers do not use that proxy.

**How to prove it:**

- From an office PC, run `nslookup` on each value from `SYSTEM$ALLOWLIST_PRIVATELINK` (the `SNOWSIGHT_DEPLOYMENT*` and `SNOWFLAKE_DEPLOYMENT*` entries). Each should return the private endpoint's IP.
- In the browser's developer tools, the Network tab shows which host fails, and whether it is a DNS or HTTP failure.
- In `LOGIN_HISTORY`, failed Snowsight attempts with an empty `CLIENT_PRIVATE_LINK_ID` came over the public route.

```mermaid
flowchart LR
  U["Office browser"] --> P{"Web proxy<br/>bypass for<br/>privatelink names?"}
  P -->|"No"| X["Public endpoint<br/>blocked by policy"]
  P -->|"Yes"| D["On-premises DNS<br/>conditional forwarder"]
  D --> R["DNS Private Resolver<br/>inbound endpoint"]
  R --> Z["Private DNS zone<br/>privatelink.snowflakecomputing.com"]
  Z --> E["Private Endpoint<br/>over ExpressRoute"]
  E --> S["Snowsight app and<br/>account hostnames"]
  S --> A["SAML ACS URL<br/>must be privatelink"]
  A --> I["Microsoft Entra ID"]
```

**2. Production architectural fix**

1. **List the names.** As ACCOUNTADMIN, run `SYSTEM$GET_PRIVATELINK_CONFIG()` and `SYSTEM$ALLOWLIST_PRIVATELINK()`. List every Snowsight, account, regionless and OCSP host. If the account name has an underscore, add the hyphenated names too (`privatelink-dashed-urls-for-duo`).
2. **Fix DNS in the main place.**
   - Create records for every name in the `privatelink.snowflakecomputing.com` private DNS zone.
   - Point on-premises (office) DNS servers at the DNS Private Resolver inbound endpoint with one conditional forwarder for that zone. Do not copy records by hand into on-premises DNS, because copies fall out of date.
   - Catch: with the whole zone forwarded, a missing name returns NXDOMAIN ("no such name") with no public fallback. So the list in step 1 matters.
3. **Proxy and PAC (browser proxy rules).** Make `*.privatelink.snowflakecomputing.com` skip the web proxy and TLS inspection (reading encrypted traffic). Then browsers use internal DNS and connect directly over ExpressRoute (the private line to Azure).
4. **SAML switch-over.**
   - Use `ALTER SECURITY INTEGRATION` to set the issuer and ACS URL to the privatelink account URL (with `/fed/login` on the ACS).
   - Update the Entra enterprise app's Identifier and Reply URL to the same values.
   - SSO serves only one account URL at a time, so everyone switches together. Publish the privatelink Snowsight URL as the only bookmark. `app.snowflake.com` is the public route.
5. **Network policy.**
   - Allow the private endpoint by `AZURELINKID`. Get the LinkID from `SYSTEM$GET_PRIVATELINK_AUTHORIZED_ENDPOINTS`.
   - Block `0.0.0.0/0` (all addresses) with a separate rule. Private-endpoint rules do not affect public traffic, so you must block it clearly.
   - Test on one user before the whole account. Keep an emergency (break-glass) user (see [Q733](#sa-m15/h-q733-scim-leavers-kept-local-passwords-and-grants)).
   - Use `SYSTEM$ENFORCE_PRIVATELINK_ACCESS_ONLY` (Business Critical) later. Snowflake warns that it blocks SCIM and SaaS callers that cannot connect privately.
6. **Safety rules.** A scheduled test from each office looks up every listed name and loads Snowsight. CI compares the config output with the DNS zone.

```sql
CREATE NETWORK RULE allow_pe MODE = INGRESS TYPE = AZURELINKID VALUE_LIST = ('<link-id>');
CREATE NETWORK RULE block_public MODE = INGRESS TYPE = IPV4 VALUE_LIST = ('0.0.0.0/0');
CREATE NETWORK POLICY np_private
  ALLOWED_NETWORK_RULE_LIST = ('allow_pe') BLOCKED_NETWORK_RULE_LIST = ('block_public');
ALTER USER pilot_user SET NETWORK_POLICY = np_private;   -- then the account
```

This shows the shape only, so check the current docs.

**3. Key trade-offs**

- **Zone forwarding against records per host.** Forwarding the zone keeps one owner, but every missing name fails completely. Records per host fail more gently but fall out of date.
- **Proxy bypass.** You lose TLS inspection for Snowflake. Make up for it with `LOGIN_HISTORY` and `ACCESS_HISTORY`.
- **Single SSO URL.** Remote staff without ExpressRoute or VPN lose Snowsight. For a defence supplier that is intended, but plan virtual desktop (VDI) access before the switch.

#### Follow-up question and quick answer

> **Follow-up:** Can a few overseas contractors keep using public Snowsight with SSO while everyone else goes private?
>
> **Quick answer:** Not on one account. SAML SSO works with one account URL only, and the network policy blocks the public route anyway. Give them VDI or VPN into the private route.

> 🔗 **Go deeper:** [On-premises to Azure: conditional forwarders](#az-private-endpoints-dns/h-on-premises-to-azure-conditional-forwarders) · [DNS forwarding loop between resolver and on-premises](#sa-m03/h-q119-dns-forwarding-loop-between-resolver-and-on-premises) · [The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain)

### Q732. ADLS firewall 403s on Snowflake external stages

> **Scenario.** A drug distributor's storage team turns off public access on the ADLS Gen2 account behind its Snowflake external stages, and every load fails with 403. Do you allow Snowflake's Azure subnets on the storage firewall, or use private outbound connection? How do you prove to the auditor that data never crosses the public internet?

> **The idea:** Allowing an app to sign in doesn't give it a network route. Choose a route the storage firewall really accepts.

#### Architectural answer

**1. Root cause / core challenge**

A storage integration signs in as Snowflake's shared Entra app (used by many customers). That app identity holds Storage Blob Data Reader on the storage account. It then reaches the account's **public endpoint** from Snowflake's own network, in Snowflake's subscription. Sign-in was never the problem. The network route is.

The two options do not both work with the setting the storage team chose:

- **Allowing Snowflake's subnets** (network segments) uses virtual network rules from `SYSTEM$GET_SNOWFLAKE_PLATFORM_INFO`. Those rules work only when public network access is **"Enabled from selected networks"**. With **Disabled**, Microsoft Learn is clear: traffic "will be allowed only through a private endpoint". So option 1 means opening the public endpoint again to a list of subnets.
- **Resource instance rules and trusted-service exceptions** do not help. Resource instances must be in your own tenant, and Snowflake is not a trusted Azure service.

**How to prove the cause.** In `StorageBlobLogs`, the failing requests show `StatusCode` 403 with the Snowflake app in `RequesterAppId`. Check `StatusText` too. A network block usually reads differently from a permissions (RBAC) problem. So confirm which one you have before changing roles.

**2. Production architectural fix**

**Choose outbound private connectivity if you are on Business Critical.** It is GA (fully released) on Azure for external stages, Snowpipe automation and external volumes. It lets the storage team keep **Disabled**.

1. **Create the blob endpoint.** As ACCOUNTADMIN, run `SYSTEM$PROVISION_PRIVATELINK_ENDPOINT` with the storage account's resource ID, its blob hostname and the `blob` subresource. Snowflake's guide shows `blob`. It does not document `dfs`, so stages use the blob host.
2. **Approve it on the storage account.** Snowflake creates the private endpoint in its own subscription. You approve the waiting connection under **Private endpoint connections**. Wait until `SYSTEM$GET_PRIVATELINK_ENDPOINTS_INFO` shows `APPROVED`.
3. **Switch the integration.** Set `USE_PRIVATELINK_ENDPOINT = TRUE` on the storage integration. Stages take it from there. Test with a small `COPY INTO`.
4. **Snowpipe.** Create a second endpoint for the `queue` subresource, and a notification integration with `USE_PRIVATELINK_ENDPOINT = TRUE`. You cannot unset that property later. You would drop the integration and create it again.
5. **Mind the limits.**
   - Five outbound private endpoints per account. Ones removed in the last seven days still count.
   - One endpoint per subresource.
   - You pay per endpoint plus data processed (`OUTBOUND_PRIVATELINK_ENDPOINT`, `OUTBOUND_PRIVATELINK_DATA_PROCESSED`).
   - Not supported for OneLake.
6. **Safety rule.** An Azure Policy rejects any `publicNetworkAccess` value other than Disabled on regulated storage. An alert fires on any newly approved private endpoint connection.

**If you are on Standard or Enterprise**, the subnet route is the only one, and it means accepting a risk:

- Set the account to "Enabled from selected networks".
- Add a rule for every subnet ID the function returns.
- Check the list again on a schedule.

Traffic stays on Azure's own network through a service endpoint, but the public endpoint is open to those subnets.

```sql
SELECT SYSTEM$PROVISION_PRIVATELINK_ENDPOINT(
  '/subscriptions/<sub>/resourceGroups/rg-data/providers/Microsoft.Storage/storageAccounts/stpharmaraw',
  'stpharmaraw.blob.core.windows.net', 'blob');
-- approve in Azure, then:
ALTER STORAGE INTEGRATION si_raw SET USE_PRIVATELINK_ENDPOINT = TRUE;
SELECT SYSTEM$GET_PRIVATELINK_ENDPOINTS_INFO();
```

This shows the shape only, so check the current docs. The guide sets the property at creation, so confirm that `ALTER` is supported.

**Evidence pack for the auditor:**

| Claim | Evidence |
|---|---|
| No public path exists | `publicNetworkAccess = Disabled`, plus the Azure Policy compliance record |
| Snowflake uses Private Link | The approved private endpoint connection and its Activity Log entry; `SYSTEM$GET_PRIVATELINK_ENDPOINTS_INFO` |
| Every read came privately | `StorageBlobLogs`: Snowflake's app ID with private `CallerIpAddress` values (also check `TrafficClassification`), and no successful requests from public IPs |
| Volumes reconcile | `COPY_HISTORY` bytes compared with the outbound data-processed usage |

**3. Key trade-offs**

- **Outbound private connectivity.** It needs Business Critical, and the endpoint and per-GB charges are new costs. You also have a limit of five endpoints, shared with external volumes and functions.
- **Subnet rules.** Free and quick, but they open the public endpoint again. Snowflake can change the subnet list. The auditor's "never public" statement becomes "public endpoint, Azure backbone only".
- **Copying data into a Snowflake internal stage instead.** That moves the problem and does not solve it: internal stages need their own private endpoints.

#### Follow-up question and quick answer

> **Follow-up:** Snowflake's private endpoint lives in Snowflake's subscription. Doesn't that weaken your control?
>
> **Quick answer:** You still hold three locks. You approve or reject the connection on your storage account. RBAC limits what the integration's app identity can do. `STORAGE_ALLOWED_LOCATIONS` limits the paths. Rejecting the endpoint connection cuts Snowflake off at once, which is a cleaner off switch than editing subnet rules.

> 🔗 **Go deeper:** [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Proving SQL private endpoint traffic crosses the firewall](#sa-m03/h-q113-proving-sql-private-endpoint-traffic-crosses-the-firewall) · [Snowflake, Databricks SQL and Fabric](#de-warehouse-showdown)

### Q733. SCIM leavers kept local passwords and grants

> **Scenario.** A university creates Snowflake users from Entra ID through SCIM, with SAML sign-in. But a joiner, mover and leaver audit finds 300 leavers with Snowflake access for weeks. They had local passwords and roles given by hand. How do you make Entra the only source of users and roles without losing emergency access?

> **The idea:** Automatic user sync manages only the accounts it owns. Hand-made users, passwords and roles slip past it.

#### Architectural answer

**1. Root cause / core challenge**

SCIM (automatic user sync from Entra) can manage only what it owns. SAML (single sign-on) controls only one way in.

- **Ownership.** Snowflake's Entra guide says users and roles must be owned by the `run_as_role` (`AAD_PROVISIONER`), otherwise "updates fail". These users were probably created by hand before SCIM, or matched on `userName` without moving ownership. So Entra's `active = false` (which means `DISABLED`) failed on every sync.
- **Scope.** A user who was never assigned to the Entra app is never included. So Entra never removes their access.
- **Ways in.** SAML protects only the single sign-on route. A local password is a second door that Entra knows nothing about. Disabling the Entra account closed the SAML door and left the password door open.
- **Roles.** A role given by hand with `GRANT ROLE ... TO USER` is invisible to SCIM. Only group-to-role links sent by Entra are kept in step.

**How to prove it:**

- `ACCOUNT_USAGE.USERS`: `OWNER <> 'AAD_PROVISIONER'`, `HAS_PASSWORD = TRUE`, `DISABLED = FALSE`.
- Join that to `LOGIN_HISTORY`, where `FIRST_AUTHENTICATION_FACTOR` was the password after the leaving date.
- `GRANTS_TO_USERS` where `GRANTED_BY` is not the provisioner (the SCIM role).
- Entra provisioning logs for failed updates.

Both views can be up to two hours late.

**2. Production architectural fix**

1. **Contain today.**
   - Run `ALTER USER ... SET DISABLED = TRUE` for the 300. A disabled user cannot log in or run queries.
   - Remove their passwords and the permissions given by hand.
   - Check `ACCESS_HISTORY` for what they read after leaving. It may be a data protection incident.
2. **Bring every person under SCIM.**
   - Assign all staff through Entra groups. The sync service does not open nested groups (groups inside groups). So assign the groups that directly contain the users.
   - Run `GRANT OWNERSHIP ON USER ... TO ROLE AAD_PROVISIONER COPY CURRENT GRANTS` for users created earlier. Snowflake says ownership does not move automatically.
   - Keep the matching field stable: a change of UPN (sign-in name) breaks the link.
3. **Roles from groups only.**
   - Entra groups sent by SCIM become roles owned by the provisioner.
   - Give permissions to separate access roles, then `GRANT ROLE access_role TO ROLE <scim group role>`.
   - Remove every permission given directly to a user, and alert on new ones.
4. **One door for people.**
   - An account-level authentication (sign-in) policy: `AUTHENTICATION_METHODS = ('SAML')` with your integration named.
   - A separate policy `FOR ALL SERVICE USERS` (programs) for key-pair, OAuth or workload identity (see [Q735](#sa-m15/h-q735-replacing-a-leaked-service-password-on-aks)).
   - Set `TYPE = PERSON` or `SERVICE` on every user. Snowflake planned to end password-only sign-in for all users between August and October 2026, with dates that vary by account. Check the Strong Authentication Hub for yours.
5. **Emergency (break-glass) access without a back door.**
   - Two named `PERSON` users, not owned by SCIM, each with a user-level policy that allows `PASSWORD` with MFA (a second sign-in check). This follows Snowflake's advice: user-level policies override the account's.
   - Keep their passwords in a sealed vault process.
   - Alert on any login by them.
   - Test them every quarter, including when Entra is unavailable.
6. **Keep SCIM healthy.**
   - Alert when provisioning goes into quarantine (stopped due to errors).
   - Renew the SCIM token before it expires at six months.
   - Give the SCIM integration its own network policy for Entra's addresses. If you later allow private-link access only, Snowflake warns that SCIM must have a private route.

```sql
CREATE AUTHENTICATION POLICY ap_humans AUTHENTICATION_METHODS = ('SAML')
  SECURITY_INTEGRATIONS = ('ENTRA_SAML');
CREATE AUTHENTICATION POLICY ap_breakglass AUTHENTICATION_METHODS = ('PASSWORD','SAML')
  MFA_ENROLLMENT = 'REQUIRED' CLIENT_TYPES = ('SNOWFLAKE_UI');
ALTER USER bg_admin_1 SET AUTHENTICATION POLICY ap_breakglass;   -- before the account policy
ALTER ACCOUNT SET AUTHENTICATION POLICY ap_humans;

-- Drift report: humans outside SCIM, or with passwords
SELECT name, owner, has_password, type, last_success_login
FROM snowflake.account_usage.users
WHERE deleted_on IS NULL AND disabled = 'false'
  AND (owner <> 'AAD_PROVISIONER' OR has_password) AND name NOT LIKE 'BG_ADMIN_%';
```

This shows the shape only, so check the current docs.

**3. Key trade-offs**

- **SAML only for people.** It removes the password door. But during an Entra outage only break-glass access works. That is acceptable if you practise break-glass.
- **Roles from groups only.** Easy to audit, but every exception needs an Entra group. Publish a fast way to request one, so research permissions do not go around it.
- **Disable against delete.** Disabling keeps ownership and audit history. Move object ownership before you delete anyone.
- **Speed of removal.** Leavers now lose access within one sync cycle, not weeks. For urgent exits, also run Provision on demand, or disable the user directly.

#### Follow-up question and quick answer

> **Follow-up:** SCIM manages a professor's role. Someone gave that role extra permissions by hand. Will SCIM remove them?
>
> **Quick answer:** No. SCIM manages users, roles and who belongs to them, not the permissions on a role. Find direct permissions on SCIM roles in `GRANTS_TO_ROLES`. Move them to access roles under change control.

> 🔗 **Go deeper:** [The leaver runbook: revoke, don't wait](#sec-tokens/h-6-the-leaver-runbook-revoke-don-t-wait) · [Shared SQL admin to Entra-only and just-in-time access](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access) · [Break-glass and PIM design](#sec-interview-tier3/h-q49-design-break-glass-access-and-privileged-identity-management-for-vaultpay-s-entra-tenant-and-azure-estate)

### Q734. Power BI SSO to Snowflake through External OAuth

> **Scenario.** A shop's auditor finds that every Power BI report queries Snowflake through one shared account. It can read all regions, so row access rules never see the user. Design Entra single sign-on for Power BI through External OAuth. Explain how token claims map to users and roles, and what breaks for timed refreshes.

> **The idea:** With one shared account, row rules see only that account. The user's own identity must reach the database.

#### Architectural answer

**1. Root cause / core challenge**

A row access policy (a rule that filters rows) checks the session: `CURRENT_USER()`, or the roles in it. Every query arrives as one service account, and its role sees all regions. So the policy correctly returns all rows. The bug is the identity, not the policy.

Two more facts shape the design:

- **Entra SSO (single sign-on) for the Snowflake connector works only with DirectQuery** (querying the source live). Import refresh (loading a copy into Power BI) always runs with one stored login.
- **The shared account will soon stop working.** Snowflake is retiring password-only sign-in, which blocks passwords for non-human users. Microsoft Learn says the connector's username/password mode will be retired.

```mermaid
sequenceDiagram
  participant V as Report viewer
  participant PBI as Power BI service
  participant ENT as Microsoft Entra ID
  participant SF as Snowflake
  V->>PBI: open DirectQuery report
  PBI->>ENT: token for the viewer, audience Power BI connector
  ENT-->>PBI: access token with upn
  PBI->>SF: connect with token, role option
  SF->>SF: validate issuer and audience, map upn to login_name
  SF->>SF: session as viewer, default or requested role
  SF-->>PBI: rows filtered by row access policy
```

**2. Production architectural fix**

1. **Users must exist first.** SCIM (automatic user sync) from Entra creates every report viewer. Each gets `LOGIN_NAME` equal to their UPN (sign-in name), plus a default role and warehouse (see [Q733](#sa-m15/h-q733-scim-leavers-kept-local-passwords-and-grants)).
2. **Create the External OAuth integration** (Snowflake trusts tokens from Entra).
   - `EXTERNAL_OAUTH_TYPE = AZURE`.
   - The tenant's issuer URL. Snowflake says the slash at the end must match exactly.
   - The Entra JWKS URL (the address of the signing keys).
   - The Power BI connector audiences (who the token is meant for) on `analysis.windows.net`.
   - `TOKEN_USER_MAPPING_CLAIM = 'upn'` and `SNOWFLAKE_USER_MAPPING_ATTRIBUTE = 'login_name'`. Use `email_address` instead if the UPN matches email.

   ACCOUNTADMIN, ORGADMIN, GLOBALORGADMIN and SECURITYADMIN are blocked by default. Keep them blocked.
3. **Roles.** The session opens with the user's **default role**, or the connector's Role option if the user has that role. Secondary (extra) roles stay off unless `EXTERNAL_OAUTH_ANY_ROLE_MODE` is turned on. Choose one rule:
   - Write policies on `CURRENT_USER()` against a table of which user may see which region, fed from Entra groups.
   - Or give everyone one BI role. Test region roles with `IS_ROLE_IN_SESSION` only after turning on secondary roles. Test that route before you rely on it.
4. **Power BI side.**
   - A Fabric administrator turns on the **Snowflake SSO** tenant setting. It can take up to an hour to apply.
   - Model owners set OAuth2 data source sign-in and tick "End users use their own OAuth2 credentials when accessing this data source via DirectQuery".
5. **Network.** Snowflake says private connectivity works only through a Power BI **gateway** (a relay server). Without one, your network policy must allow the Azure address ranges that Power BI connects from. For a privatelink-only account, use a gateway on the private network.
6. **Retire the shared account.** Disable it after the switch. `LOGIN_HISTORY` should then show `OAUTH_ACCESS_TOKEN` logins under real user names.

```sql
CREATE SECURITY INTEGRATION pbi_entra TYPE = EXTERNAL_OAUTH ENABLED = TRUE
  EXTERNAL_OAUTH_TYPE = AZURE
  EXTERNAL_OAUTH_ISSUER = 'https://sts.windows.net/<tenant-id>/'
  EXTERNAL_OAUTH_JWS_KEYS_URL = 'https://login.windows.net/common/discovery/keys'
  EXTERNAL_OAUTH_AUDIENCE_LIST = ('https://analysis.windows.net/powerbi/connector/Snowflake')
  EXTERNAL_OAUTH_TOKEN_USER_MAPPING_CLAIM = 'upn'
  EXTERNAL_OAUTH_SNOWFLAKE_USER_MAPPING_ATTRIBUTE = 'login_name';
-- Check Snowflake's Power BI page for the exact audience list (it lists case variants)
```

This shows the shape only, so check the current docs.

**What breaks for scheduled refresh:**

| Mode | Who Snowflake sees | Consequence |
|---|---|---|
| DirectQuery with SSO | Each viewer | Policies work. More queries at once on the warehouse |
| Import refresh | The stored login (the owner's OAuth, a key pair, or a service principal) | The policy filters for the person refreshing, not the viewer |
| Import with a person's OAuth | That person | Refresh fails when they leave or lose the role |

For Import models:

- Refresh with a separate `TYPE = SERVICE` identity (a program account). The connector supports key pair, service principal and Fabric workspace identity.
- Give it a role limited to exactly what the model may hold.
- Filter per viewer again with **Power BI RLS** (row-level security) on `USERPRINCIPALNAME()`. Write in the control list that Snowflake no longer enforces per-viewer rows there.

**3. Key trade-offs**

- **DirectQuery with SSO.** The rules are truly enforced. But report speed becomes Snowflake speed, and separate user sessions share the cache less. Give BI its own multi-cluster warehouse.
- **Import with Power BI RLS.** Fast and cheap, but row security now lives in two places. Generate both from one table of who may see what.
- **Composite (mixed) models.** Keep sensitive fact data in DirectQuery and lookup tables in Import.
- **Gateway.** It adds one more part to run, but it is the only private route.

#### Follow-up question and quick answer

> **Follow-up:** A user's UPN changes after a marriage. What happens?
>
> **Quick answer:** The token's `upn` no longer matches `LOGIN_NAME`, so login fails with "incorrect username or password". The SCIM link also breaks on a UPN change. So update the Snowflake user's login name in the same change, or match on a value that never changes through a custom attribute.

> 🔗 **Go deeper:** [Row-level security bypassed by the owner role](#sa-m13/h-q624-row-level-security-bypassed-by-the-owner-role) · [Scopes, app roles and groups](#sec-entra-authz/h-scopes-app-roles-and-groups-three-different-questions) · [Data contracts, quality, governance and FinOps](#de-quality-governance)

### Q735. Replacing a leaked service password on AKS

> **Scenario.** A leaked notebook shows a Snowflake service password used by a finance company's 60 pipelines on AKS. Security now bans passwords for workloads. Compare key pair sign-in with Entra tokens through External OAuth and managed identities: key renewal, damage size, network rule links and audit. Which do you roll out first?

> **The idea:** One long-lived password shared by many workloads is easy to copy and hard to change. Short-lived workload identity limits the damage.

#### Architectural answer

**1. Root cause / core challenge**

The leak is only a sign. The real fault is **one long-lived, copyable password behind 60 workloads**:

- Every pipeline shares the same damage area (blast radius).
- Changing it means restarting all 60 at the same time.
- `LOGIN_HISTORY` cannot tell pipeline 7 from an attacker.

A third option now exists and is usually better. Snowflake **workload identity federation (WIF, sign-in with the platform's own token)** has been GA since August 2025.

- A `TYPE = SERVICE` user (a program account) trusts a token the workload already has.
- For AKS, Snowflake documents the **OIDC** (token sign-in standard) route: the cluster's issuer URL, the subject `system:serviceaccount:<ns>:<sa>`, and a projected service-account token with audience `snowflakecomputing.com`.
- No password is stored anywhere, and you need no Entra app registration.
- Minimum drivers include Python 3.17.0, JDBC 3.26.0, .NET 4.8.0 and Spark Connector 3.1.7.

Passwords for service users are going away anyway. Snowflake's retirement step for all users was planned for August to October 2026. So the leaked account is probably `LEGACY_SERVICE` or a `PERSON` with the wrong type.

**How to measure the breach:**

- `LOGIN_HISTORY` for that user where `FIRST_AUTHENTICATION_FACTOR` is the password, grouped by `CLIENT_IP`, since the notebook was first exposed.
- `ACCESS_HISTORY` and `QUERY_HISTORY` for those sessions.

**2. Production architectural fix**

1. **Contain (hours).**
   - Reset the password and end the sessions.
   - Attach a user-level network policy that allows only traffic leaving AKS: its NAT Gateway IPs, or its private endpoint LinkID.
   - Open an incident for the data that the attacker's IPs read.
2. **One identity per pipeline.** Create 60 `TYPE = SERVICE` users, each with only the rights it needs and its own network policy. This step lets you see who did what, whatever the sign-in method.
3. **Move to WIF first** on every pipeline whose driver meets the minimum version. Tie each pipeline to its own Kubernetes service account.
4. **Key pair as a temporary step** (a private and public key) for pipelines with older drivers or tools without WIF.
   - Use an RSA key of 2048 bits or more, encrypted with AES-256.
   - Keep it in Key Vault, mounted through the Secrets Store CSI driver.
   - Change keys with `RSA_PUBLIC_KEY_2`: set the new key, restart pods, remove the old one. Or use named key pairs, which add an expiry date and role limits. Check their release status.
5. **External OAuth with managed identities only where a tool supports OAuth but not WIF.**
   - It needs an Entra app with `session:role:` app roles. It also needs an integration that links the app token to a user. And it needs managed identities (Azure-managed app identities) given those roles.
   - It has no stored password, but has more parts than WIF.
   - Snowflake's Azure guide documents only the `upn` mapping, so test the mapping for app-only tokens.
6. **Safety rules.**
   - An authentication policy `FOR ALL SERVICE USERS` that removes `PASSWORD`.
   - Secret scanning (searching for leaked passwords) on notebooks.

```sql
CREATE USER svc_ledger_etl TYPE = SERVICE DEFAULT_ROLE = r_ledger_etl
  WORKLOAD_IDENTITY = (TYPE = OIDC
    ISSUER  = 'https://<region>.oic.prod-aks.azure.com/<tenant-id>/<uuid>/'
    SUBJECT = 'system:serviceaccount:ledger:ledger-etl');
CREATE NETWORK RULE aks_egress MODE = INGRESS TYPE = IPV4 VALUE_LIST = ('203.0.113.10/32');
CREATE NETWORK POLICY np_ledger_etl ALLOWED_NETWORK_RULE_LIST = ('aks_egress');
ALTER USER svc_ledger_etl SET NETWORK_POLICY = np_ledger_etl;
```

The IP is illustrative. This shows the shape only, so check the current docs.

| | Key pair | External OAuth with managed identity | WIF on AKS |
|---|---|---|---|
| Secret to store | A private key | None | None |
| Rotation | By hand, two slots or named keys | Automatic: tokens are short-lived | Automatic: projected tokens refresh |
| Blast radius if stolen | Until changed | Token lifetime | Token lifetime, one service account |
| Network binding | User policy | User policy. The docs disagree on integration-level policy support, so test it | User policy |
| Attribution | Per user. Key fingerprint in `DESC USER` | Per user. `AUTHORIZING_INTEGRATION_NAME` in `LOGIN_HISTORY` | Per user. `HAS_WORKLOAD_IDENTITY` in `USERS` |

**3. Key trade-offs**

- **WIF.** It removes stored secrets completely, but trust is tied to the cluster's OIDC issuer. Rebuilding a cluster changes the issuer, so add the user updates to the cluster's written steps. Azure-type WIF does not support impersonation (acting as another identity).
- **Key pair.** Works everywhere and is quick, but it is still a secret. The leak risk moves to a key file.
- **External OAuth.** Central control in Entra (app roles, assignments, sign-in logs), but more settings to get wrong. Choose it where Entra must be the single off switch.

**Order:** contain, then one user per pipeline, then WIF, then key pair only as a temporary step, then External OAuth by exception.

#### Follow-up question and quick answer

> **Follow-up:** An attacker gets shell in one pod. What can they do under WIF?
>
> **Quick answer:** They can use that pod's token until it expires, as that one service user. The user's role and network policy limit the damage. To cut access, remove the `WORKLOAD_IDENTITY` from the user or disable it. You do not need to change anything for the other 59 pipelines.

> 🔗 **Go deeper:** [Workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) · [AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod) · [Leaked resource key to Entra-only access](#sa-m07/h-q307-leaked-resource-key-to-entra-only-access)

### Q736. Delivering datasets to 120 customers across clouds

> **Scenario.** A delivery data company must send daily data sets to 120 shop customers. A third have no Snowflake account, and many are in other regions or clouds. Compare sharing with listings and copying, reader accounts, and Parquet or Iceberg exports to the customers' storage. Cover who pays for compute, access rights and removal.

> **The idea:** Where a customer is and whether they have an account decide how you can share. Each way changes who pays and how you remove access.

#### Architectural answer

**1. Root cause / core challenge**

"Use data sharing" answers only part of this. Three boundaries divide the 120 customers. Each one changes who pays and how you remove access:

- **Region and cloud.** Snowflake's docs are clear: "A direct share works only with accounts in the same region." Customers in other regions or clouds need one of two things. One is a **listing with Cross-Cloud Auto-Fulfillment** (Snowflake copies the data to their region). The other is a replication group that you run yourself.
- **No Snowflake account.** About 40 customers (a third of 120) cannot import a share. They need a **reader account** that you own and pay for, or files sent to their own storage.
- **Who holds the copy.** With a share or listing, customers query your data where it is, on their own warehouses, and you can remove access. With an export, they own a copy.

**How to prove the split.** Make a table of the 120 customers by account, region, cloud and preferred access (SQL or files). The design follows from those counts.

**2. Production architectural fix**

1. **Define access rights once, at the provider (you).** Create one table that links each customer account to datasets and to the rows they may see. Offer each dataset as a **secure view** joined on `CURRENT_ACCOUNT()`. This is the pattern Snowflake documents for sharing with many consumers. Test each customer's view with the `SIMULATED_DATA_SHARING_CONSUMER` session setting before you release it.
2. **Snowflake customers (about 80): private listings with auto-fulfilment.**
   - Publish one listing per product, not per customer. Snowflake keeps "one copy of the dataset per region; and not a copy per consumer".
   - You pay for the copy compute, storage in each region and egress (data leaving the region). Customers pay for their queries.
   - After the daily load, call `SYSTEM$TRIGGER_LISTING_REFRESH`. Timed refreshes can be set from one minute to eight days.
   - The first refresh has a default limit of 10 TB. Auto-fulfilment is not available on trial accounts. Accounts that signed up through a cloud marketplace can fulfil only within that cloud.
   - You cannot replicate private listings by hand. Keep replication groups for regions where you run your own account anyway.
3. **Customers who want SQL but have no Snowflake account: reader accounts.**
   - You own and pay for each reader account. Its warehouses "can consume an unlimited number of credits". So put a resource monitor and a statement timeout on every one, and include that compute in the contract price.
   - Reader accounts are read-only: no loading and no data changes (DML). They are created in your region and edition. The default limit is 75 per provider. You, not Snowflake, support their users.
4. **Customers who want files: export to their storage.** Choose between:
   - Parquet files written nightly with `COPY INTO` a location in their storage;
   - an **Iceberg table** (open table format) on an external volume in their storage account, so they can read it with any Iceberg engine. How to grant access across tenants on Azure is shape only, so check the current docs.
   You pay for the export compute and the egress. They pay for their storage and their queries.
5. **Data residency (where data is allowed to live).** Before data is copied into a new area of the world, the docs say to confirm no legal limit applies. Record that check for each region.

```sql
-- Shape only — check the current docs. One view per product, every customer.
CREATE SECURE VIEW share_db.pub.daily_lanes AS
SELECT l.lane_id, l.ship_date, l.volume, l.on_time_pct
FROM core.lanes l
JOIN share_db.pub.entitlements e   -- core is a second database: grant it to the share too
  ON e.retailer_id = l.retailer_id
 AND e.consumer_account = CURRENT_ACCOUNT()
 AND e.product = 'DAILY_LANES' AND e.active;
```

**3. Key trade-offs**

| Route | Who pays for compute | Revocation | Watch |
|---|---|---|---|
| Direct share | Customer | Instant: removing the account "instantly invalidates" their database | Same region only |
| Listing with auto-fulfilment | Customer queries. Provider pays to replicate | Remove the consumer. In remote regions, row filters wait for the next refresh | Storage and egress per region |
| Reader account | Provider | You own the account | Default limit of 75. Credits are unlimited unless monitored |
| Parquet or Iceberg export | Provider pays to unload. Customer pays to query | Stop sending. Deletion depends on the contract | Copies cannot be taken back |

The evidence differs too. `LISTING_ACCESS_HISTORY` shows which objects and columns listing consumers read (up to 2 days late, kept one year). Exports leave no trace.

#### Follow-up question and quick answer

> **Follow-up:** A customer in another cloud cancels at 17:00. When do they actually lose the data?
>
> **Quick answer:** First remove them from the listing's consumers. That is the cut-off to rely on, and you should time it in a practice run. Deleting their row in the access table also works. But in a remote region it applies only after the next auto-fulfilment refresh, so your refresh interval is the longest removal time for that method. You cannot reach anything they already copied into their own tables, so the contract must cover it.

> 🔗 **Go deeper:** [FinOps per platform, without prices](#de-warehouse-showdown/h-finops-per-platform-without-prices) · [OpenSharing: share the table, not a copy](#de-delta-streaming/h-opensharing-share-the-table-not-a-copy) · [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty)

### Q737. Governing a consented-data share as provider

> **Scenario.** A bank shares a secure view of consenting customers' data with a finance partner, whose admin gives the imported database to every role. Internal audit asks the bank to prove only two columns and consenting customers are shown, and to remove access within one hour. How do you control the share as the provider?

> **The idea:** As a provider, you control what goes into a share, not who reads it inside the other account. Put your rules in the data you share.

#### Architectural answer

**1. Root cause / core challenge**

The partner's administrator did nothing unusual. Giving `IMPORTED PRIVILEGES` on the imported database to account roles is exactly how a consumer opens a share to its users. **A provider controls what goes into the share, not who inside the consumer account reads it.**

This has two results:

- **Role-based rules do not travel.** For a consumer, Snowflake returns NULL from `CURRENT_ROLE()`, `CURRENT_USER()` and secure UDFs in a provider's policy. So masking based on role names means nothing.
- **The guarantee must be in the data itself.** To the partner's account, the view must really return only two columns. It must return only consented rows (customers who agreed), whoever runs the query. Some controls work across this boundary. They are `CURRENT_ACCOUNT()`, and shared **database roles** checked with `IS_DATABASE_ROLE_IN_SESSION`.

**Proving the current state, from your (provider) side:**

- `SHOW GRANTS TO SHARE` lists every object in the share. Confirm it holds only the view, with no base tables.
- `GET_DDL` on the view proves its column list and its join to the consent table.
- With `SIMULATED_DATA_SHARING_CONSUMER` set to the partner's account, run a count. It should equal the number of consented customers in the consent table.
- A **direct** share gives you no history of the consumer's queries. The data sharing usage views cover listings only.

**2. Production architectural fix**

1. **Now: reduce the share to what the contract says.** Rebuild the secure view so it returns exactly the two agreed columns. Inner-join it to the consent table, filtered on active consent and `partner_account = CURRENT_ACCOUNT()`. Shares accept only secure views by default (`SECURE_OBJECTS_ONLY`), so keep that setting.
2. **Split by purpose with database roles if needed.** If the partner has two uses, give each view to its own shared database role. The partner still decides which of its roles get each one. But you now control what each role can contain. Shared database roles do not support future grants, so add objects to them by hand.
3. **Move from a direct share to a private listing for the same account.** `LISTING_ACCESS_HISTORY` then records every consumer query on the listing's objects. It shows the columns read, a query token and, since October 2026, details of the filters. It can be up to 2 days late and is kept one year. So treat it as audit evidence, not alerting. Write into the data agreement that the partner keeps its own `ACCESS_HISTORY` and permission records.
4. **A written removal procedure, with two controls:**
   - **One customer withdraws consent:** set their consent row to inactive. The next query leaves them out, because the view joins live.
   - **The whole partner:** remove the account from the share (`ALTER SHARE ... SET ACCOUNTS` without it) or remove the view from the share. The docs say removal "instantly invalidates" the database the consumer created.
   Both take seconds. So the one-hour target is about people: a named owner, a change approved in advance and an emergency role, timed in a practice run every quarter.
5. **Ongoing evidence.** Run a daily task that:
   - stores a hash (fingerprint) of the view's definition, the `SHOW GRANTS TO SHARE` output, and the simulated consumer count against the consent count;
   - alerts on any change.
   Your own `ACCESS_HISTORY` records who changed the view or the share.

```sql
-- Shape only — check the current docs.
CREATE OR REPLACE SECURE VIEW share_db.p.consented_contact AS
SELECT c.customer_ref, c.email_hash
FROM share_db.p.customers c
JOIN share_db.p.consent k
  ON k.customer_ref = c.customer_ref
 AND k.partner_account = CURRENT_ACCOUNT()
 AND k.status = 'ACTIVE';
ALTER SESSION SET SIMULATED_DATA_SHARING_CONSUMER = 'FINTECH_ACCT';
SELECT COUNT(*) FROM share_db.p.consented_contact;  -- compare with consent count
```

Keep the consent table in the shared database. A view that reads another database needs that database's usage granted to the share too, so check the current docs.

**3. Key trade-offs**

- **Content control against partner experience.** Two columns and live consent filtering can be proven. Richer data would need the partner's permissions to be right, and you cannot check those.
- **Direct share against private listing.** A listing shows you the consumer's queries, up to 2 days late. A direct share is simpler but shows you nothing about how the data is used.
- **Reach of removal.** Every control stops **future** reads. Rows the partner already copied into its own tables remain. So you need deletion written in the contract and the right to audit.

#### Follow-up question and quick answer

> **Follow-up:** The partner wants a third column, date of birth, for fraud checks only. How do you add it without its whole company seeing it?
>
> **Quick answer:** Do not send the raw column. Share a secure function or view that returns a worked-out answer, such as "age over 18" or a match yes/no, under a separate database role. The bank still cannot control the partner's permissions. So the contract and the listing's access history must cover who uses it.

> 🔗 **Go deeper:** [Masked salaries inferred from a named replica](#sa-m12/h-q566-masked-salaries-inferred-from-a-named-replica) · [Lineage: the family tree of every column](#de-quality-governance/h-lineage-the-family-tree-of-every-column) · [Authorisation models: RBAC, ABAC and ReBAC](#sec-entra-authz/h-authorisation-models-rbac-abac-and-rebac)

## Open tables and interop: Iceberg, Horizon Catalog and OneLake (Q738–Q742)

**Open table formats** let several engines read the same files. These cases ask who may write them and who enforces the rules.

### Q738. Spark writes failing on Snowflake-managed Iceberg

> **Scenario.** A home improvement shop moves to Snowflake-managed Iceberg v3 tables, with variant columns and deletion vectors, so its Spark team can share the data. Spark reads through Horizon Catalog's Iceberg REST API work, but Spark jobs writing corrections back fail. Why? How do you split table ownership and write paths?

> **The idea:** Every table format has rules about who may write. Check what's supported now, and give each table one clear owner.

#### Architectural answer

**1. Root cause / core challenge**

**Correct the wrong assumption first.** Iceberg v3 went GA on 7 May 2026. The release note then said external engines could read Snowflake-managed v3 tables through Horizon (Snowflake's catalog), but could not yet write to them.

Since **26 May 2026**, writes by external engines through Horizon are GA for Snowflake-managed **v2 and v3** tables. So in December 2026 a failed write is not a general "read-only" rule. It is one of the documented conditions below, or the Spark client itself.

Check these, most likely first:

1. **Converted tables.** Maybe the retailer "moved" by converting old externally managed tables to Snowflake-managed. The docs say an external engine cannot write to a converted table, and vended credentials (short-lived storage keys given by the catalog) do not work for converted tables.
2. **Permissions.**
   - Spark's role needs SELECT, INSERT, UPDATE, DELETE and TRUNCATE on the table, plus usage on the database and schema.
   - The role that **owns** the table must keep USAGE on the external volume (the storage link). Without it, every request for vended credentials fails.
3. **The engine's v3 support.**
   - Writing deletion vectors (markers for deleted rows) needs a recent Iceberg runtime, reportedly 1.8 or later.
   - Writing **variant** (flexible data type) from Spark reportedly needs Spark 4.0 with Iceberg 1.10 or later.
   - So don't plan on a Spark 3.5 runtime for a table with variant columns. Snowflake's docs ask for Spark 4.0 or later to read them too. Check these versions against the Apache Iceberg release notes and your runtime.
   - The team may use Fabric Spark through a OneLake shortcut (link) instead of Horizon. Microsoft Learn says `variant` columns are dropped from the virtual Delta table. So that route cannot read and write them back at all.
4. **Actions Horizon refuses.**
   - equality deletes (delete by matching values);
   - CTAS from the engine, or a base location set in CREATE;
   - branches, tags and snapshot rollback;
   - writes to dynamic tables;
   - writes to **shared** tables, for example if the Spark team connects to a consumer account that imports the data through a listing.
5. **Network policy.** A network policy set at user level is not supported with Horizon's Iceberg REST endpoint.

**How to prove it:**

- The Spark error: a 403 means permissions, a credential failure means the volume grant, a type error means the runtime.
- Whether the table was converted, its `ICEBERG_VERSION` from `GET_DDL`, and the cluster's Iceberg JAR version.

**2. Production architectural fix**

1. **Fix the failure you can prove.** Give data-change rights to one dedicated Spark role, on named tables only. Restore the owner's USAGE on the volume. Fix the Spark and Iceberg versions to ones that support the v3 features you use. If a table was converted, create it again as a native Snowflake-managed table.
2. **Give each table one main writer.** Iceberg commits are optimistic: they assume no clash and fail if there is one. If Snowflake's MERGEs and tasks and Spark's correction jobs all write one busy table, long Spark jobs lose the race and retry. The business order of changes then becomes random. So:
   - **Gold tables** (clean final tables): Snowflake writes them, and Spark only reads.
   - **Corrections**: Spark adds rows to a corrections table that it owns. It can be Snowflake-managed, but only Spark writes it, through Horizon.
   - **Applying them**: a Snowflake task MERGEs the corrections into gold, safe to repeat, keyed on a correction ID.
   You keep one writer per table, the order can be audited, and gold's Time Travel holds every change.
3. **Where Spark must write in place,** choose the write mode on purpose: `write.update.mode`, `write.delete.mode` and `write.merge.mode`. Use copy-on-write (rewrite files), or merge-on-read (mark changes) that produces deletion vectors, and never equality deletes. Keep Spark jobs short so that clashes are less likely.
4. **Leave upkeep to the owner.** Removing old snapshots and joining small files is the owning catalog's job, not Spark's. The docs list snapshot rollback from an external engine as unsupported.
5. **Safety rules.**
   - A CI job writes to a test (canary) table through Horizon on every runtime upgrade.
   - Write permissions are reviewed per table.
   - A list records each table's owning engine.

```sql
-- Shape only — check the current docs.
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE
  ON TABLE retail.corrections.price_fix TO ROLE spark_writer;
-- Spark side: copy-on-write for in-place fixes
-- ALTER TABLE horizon.corrections.price_fix
--   SET TBLPROPERTIES ('write.merge.mode'='copy-on-write');
```

**3. Key trade-offs**

| Design | Gain | Cost |
|---|---|---|
| Snowflake owns gold, Spark writes a corrections table | One writer, ordered and auditable | Corrections arrive one task interval later |
| Spark writes gold in place through Horizon | Immediate | Write clashes. v3 feature gaps differ per engine |
| Externally managed table, with Spark's catalog owning commits | Native to Spark | Snowflake becomes a reader or a catalog-linked writer, with different limits |

#### Follow-up question and quick answer

> **Follow-up:** A Spark MERGE produced deletion vectors. Will a Snowflake stream on that table see clean updates?
>
> **Quick answer:** Do not assume so. The docs warn that, on v2 tables, copy-on-write or merge-on-read writes can make a stream show an update as a DELETE followed by an INSERT. Test the stream's output on your v3 table. Make downstream MERGEs use keys and be safe to repeat, so both forms give the same result.

> 🔗 **Go deeper:** [Running platforms together: Iceberg, UniForm and catalogs](#de-warehouse-showdown/h-running-platforms-together-iceberg-uniform-and-catalogs) · [Optimistic concurrency: how two writers agree](#de-delta-streaming/h-optimistic-concurrency-how-two-writers-agree) · [Deletion vectors](#de-delta-streaming/h-deletion-vectors-crossing-out-a-line-instead-of-reprinting-the-book)

### Q739. Open engine bypassing masking via storage

> **Scenario.** A bank shares Snowflake data with open-source tools through Horizon Catalog's Iceberg REST API. The data protection officer finds one tool reading the Parquet files straight from storage, skipping every masking rule. Which controls belong to the catalog and which to storage, and how do you close this gap?

> **The idea:** Masking works only when queries go through the service that applies it. Anyone who can read the files directly skips the rules.

#### Architectural answer

**1. Root cause / core challenge**

Masking (hiding values) and row access policies are **query-time** rules. Snowflake applies them only when a request comes through Snowflake. The Parquet files (the data files) hold readable text.

Snowflake's own Scan Plan documentation says it "cannot enforce data privacy on users who have direct access to the underlying storage". So this engine was not exploiting a Horizon bug. It holds a storage identity (a role assignment, an account key or a SAS access token) that should never have existed.

Even engines that use the catalog get policies applied only through one of two routes:

- **Snowflake Connector for Spark.** Spark only. It sends queries on protected tables through Snowflake over JDBC, so policies apply to reads and writes.
- **The Scan Plan API** (Open preview, Enterprise Edition, Iceberg SDK 1.11 or later). Horizon applies the policies and gives the engine a temporary, **policy-filtered dataset**. It is written to your external volume and deleted after 24 hours.

The Horizon access page notes that its simple sample code "doesn't enforce data protection policies". So an engine that uses neither route must not get protected tables at all.

**How to prove it:**

- In `StorageBlobLogs`, look for two kinds of read on the table paths. One is where `RequesterObjectId` is not the app identity of the Snowflake external volume. The other is where `AuthenticationType` is AccountKey or SAS.
- Snowflake's `ACCESS_HISTORY`, filtered on the `horizon_irc` event source, will show no matching scan plans for those reads.

```mermaid
flowchart LR
  E1["Spark with<br/>Snowflake connector"] --> H["Horizon Catalog<br/>RBAC and policies"]
  E2["Trino or PyIceberg<br/>Scan Plan, preview"] --> H
  H -->|"query via Snowflake"| SF["Snowflake engine"]
  H -->|"filtered dataset,<br/>24 h"| ST["Storage Account<br/>external volume"]
  SF --> ST
  X["Rogue engine with<br/>its own storage role"] -.->|"bypasses policies"| ST
```

**2. Production architectural fix**

**Which control belongs where:**

- **The catalog decides who may see which rows and columns:** Snowflake roles, masking and row access policies, short-lived vended credentials (temporary storage keys), and `ACCESS_HISTORY`.
- **Storage decides who may touch the files at all:** Azure RBAC, Shared Key, SAS, network rules and storage logs.

The rule: **only Snowflake's identity may read the files.**

1. **Contain.**
   - Remove the engine's role assignment on the storage account.
   - Change the account keys.
   - Find who gave the access, and why.
2. **Lock storage to Snowflake's identity.**
   - Give data access only to the external volume's application (`DESC EXTERNAL VOLUME` shows it), limited to the container.
   - Platform admins get temporary just-in-time access through PIM (Privileged Identity Management), never permanent data roles.
   - Set `allowSharedKeyAccess` to false, so account SAS and service SAS are refused. Enforce it with the built-in policy "Storage accounts should prevent shared key access" set to Deny.
   - Test Horizon's vended-credential reads in a non-production account first.
   - Watch the management roles too: Contributor and Storage Account Contributor can list keys.
3. **Send every engine through a route that applies the rules.**
   - Spark uses the connector.
   - Other engines use Scan Plan, while it is still preview, and only after you accept the risk formally.
   - Otherwise, publish **physically de-identified** tables (identity removed in the stored data) for open engines. Mask or tokenise at write time, so the files themselves are safe. Keep raw tables hidden from those engines' roles.
4. **Think about removing your own storage completely.**
   - Snowflake storage for Iceberg (`EXTERNAL_VOLUME = SNOWFLAKE_MANAGED`, GA June 2026) means no bank identity holds the files.
   - In return, external engines' storage API calls are billed to you, and you lose your own account-level controls.
5. **Detect, all the time.** Send a diagnostic setting to Log Analytics and alert on any identity other than Snowflake. Scan Plan's temporary datasets live in the same volume, so the same lock covers them.

```kusto
// Shape only. Reads on the lake by anyone except Snowflake's principal
StorageBlobLogs
| where AccountName == "stbanklake" and OperationName in ("GetBlob","ReadFile")
| where AuthenticationType in ("AccountKey","SAS")
   or RequesterObjectId != "<snowflake-volume-sp-object-id>"
| summarize reads=count() by RequesterObjectId, AuthenticationType, CallerIpAddress
```

**3. Key trade-offs**

- **Locking storage breaks shortcuts.** Every engine must go through Horizon, and its scans may cost Snowflake compute.
- **Scan Plan is preview.** Datasets expire after 24 hours, it cannot push sums or joins down between protected tables, and it reads the latest snapshot only.
- **De-identified copies.** They are safe for any engine, but use double storage and need a pipeline.
- **Snowflake storage.** It closes the hole by design, but you give up control and pay API charges for external engines.

#### Follow-up question and quick answer

> **Follow-up:** The engine's owner says it needs direct access because it reads a converted table. Is that legitimate?
>
> **Quick answer:** The docs do say converted tables need direct access to object storage, because vended credentials do not work for them. That is a reason to rebuild the table as a native Snowflake-managed table, not to give storage access. Until then, keep protected columns out of that table.

> 🔗 **Go deeper:** [Row-level security bypassed by the owner role](#sa-m13/h-q624-row-level-security-bypassed-by-the-owner-role) · [Azure ABAC: receipt images readable only within the merchant](#sec-entra-authz/h-6-azure-abac-receipt-images-readable-only-within-the-merchant) · [Identity is the perimeter](#sec-zero-trust/h-identity-is-the-perimeter)

### Q740. One Iceberg estate across three engines

> **Scenario.** A new insurer wants Snowflake, Spark in Fabric and a Databricks team to share one set of Iceberg tables. An engineer proposes Snowflake Open Catalog. Compare Snowflake-managed tables under Horizon, externally managed tables through catalog-linked databases, and another catalog owning commits. Who owns writes? What changes without Open Catalog?

> **The idea:** Each Iceberg table needs exactly one **catalog of record**. Decide who owns each table and which engine writes it.

#### Architectural answer

**1. Root cause / core challenge**

Iceberg makes the files neutral. But every table still has exactly one **catalog of record**: the service that switches the table to the next metadata file in one step. If two catalogs register the same table, you get two histories that drift apart.

So the design question is **which catalog owns which table, and which engine writes it**, not which product wins.

**Open Catalog is not an option for this insurer.** Snowflake's docs say customers without an existing Open Catalog account cannot sign up for a first one. They point new customers to **Horizon Catalog**. Existing Open Catalog customers keep it. A new insurer is a first-time customer, so it has three real options:

| Model | Commits owned by | Snowflake | Databricks | Fabric |
|---|---|---|---|---|
| **A. Snowflake-managed under Horizon** | Horizon | Native read and write | Spark reads and writes through Horizon's Iceberg REST API (GA for v2 and v3) | OneLake interop (GA January 2026) or shortcut, read as Delta |
| **B. Unity Catalog-managed, through a catalog-linked database** | Unity Catalog | Catalog-linked database: auto-sync (30 s default) and DML writes (GA since Oct 2025) | Native | Mirrored catalog or shortcut, read only |
| **C. Self-hosted Apache Polaris** | Your Polaris | Catalog-linked database | Iceberg REST client | Shortcut, read only |

The gaps to check:

- Horizon's docs list Unity Catalog as "not announced" and Fabric as "in development" among its supported catalogs.
- Catalog-linked databases do not copy the remote access rules. They do not support replication, cloning or equality deletes.
- Unity Catalog accepts external v3 writes only as copy-on-write or deletion vectors.
- Fabric reads Iceberg by creating Delta metadata over it. Microsoft Learn says:
  - v3 types such as `variant` are dropped;
  - equality deletes make the conversion fail;
  - it is not supported on private-link workspaces;
  - source updates should be less frequent than one every 2 minutes.
- Microsoft Learn notes that a Snowflake catalog integration that signs in to Databricks with an Entra service principal cannot use Private Link.

```mermaid
flowchart TB
  subgraph snow["Horizon owns"]
    CL["Claims and policy gold"]
  end
  subgraph uc["Unity Catalog owns"]
    FE["Fraud features and models"]
  end
  subgraph fab["Fabric owns, Delta in OneLake"]
    OP["Operational marts"]
  end
  SFE["Snowflake"] -->|"writes"| CL
  DBX["Databricks"] -->|"writes"| FE
  FSP["Fabric Spark"] -->|"writes"| OP
  DBX -.->|"reads via Horizon REST"| CL
  SFE -.->|"reads, catalog-linked DB"| FE
  FSP -.->|"reads via OneLake shortcut"| CL
```

**2. Production architectural fix**

1. **Give each table an owner based on who produces it, area by area:**
   - **Claims, policy and finance gold** (clean final tables), built by Snowflake SQL: Snowflake-managed under **Horizon** (model A).
   - **Fraud features and ML outputs**, built by the Databricks team: **Unity Catalog** managed Iceberg (model B). Snowflake reads them through a catalog-linked database.
   - **Fabric's daily operations tables**: Fabric-owned Delta in OneLake. Fabric reads the other two through shortcuts or mirroring, and writes neither. Keep v3-only types out of any table Fabric must read, or publish a copy of the columns without them.
2. **One writer per table by default.** Other engines may write a table only through the catalog that owns it. Snowflake writing to a Unity Catalog table through the catalog-linked database is safe for commits, because Unity Catalog puts them in order. Never register the same metadata path in a second catalog.
3. **Copy the access rules, because they do not carry across catalogs.**
   - Catalog-linked databases do not import Unity Catalog permissions, so define Snowflake roles for those tables yourself.
   - Policies on Horizon tables apply to external engines only through the Spark connector or Scan Plan, as in [Q739](#sa-m15/h-q739-open-engine-bypassing-masking-via-storage).
4. **If one neutral catalog is a firm requirement,** run Apache Polaris yourself. You then own its uptime, backups, sign-in and upgrades. Budget for that as a platform team's job, not a side project.
5. **Write a table ownership list.** For each table, record the owning catalog, the writing engine, the Iceberg format version and the allowed delete modes. Make CI reject a job that writes a table its engine does not own.

**3. Key trade-offs**

- **Model A** gives Snowflake's rules and policies one home. But writers outside Snowflake depend on Horizon's feature list.
- **Model B** suits teams that use Databricks heavily. Snowflake loses cloning and replication on those tables, and you maintain permissions twice.
- **Self-hosted Polaris** is not tied to a vendor, but now it is your service, with your own on-call.
- **Mixed ownership**, the recommendation, adds a list to maintain and reads across catalogs. It avoids being locked to one engine, and avoids two catalogs disagreeing about commits.

#### Follow-up question and quick answer

> **Follow-up:** Fabric Spark wants to write directly to the claims gold table. Do you allow it?
>
> **Quick answer:** Not by default. Fabric Spark would have to commit through Horizon as an external Iceberg REST client, with a supported Iceberg runtime and its own Snowflake role. The docs do not yet describe that as a fully supported Fabric link. Let it write to its own corrections table, and let the gold table's owner merge them in.

> 🔗 **Go deeper:** [Running platforms together: Iceberg, UniForm and catalogs](#de-warehouse-showdown/h-running-platforms-together-iceberg-uniform-and-catalogs) · [Unity Catalog: one front desk for every table](#de-delta-streaming/h-unity-catalog-one-front-desk-for-every-table) · [The real question: one platform, two or three?](#de-warehouse-showdown/h-the-real-question-one-platform-two-or-three)

### Q741. Removing the nightly Snowflake to OneLake copy

> **Scenario.** A manufacturing group runs finance on Snowflake and operations on Fabric. Each night it copies 6 TB from Snowflake into OneLake, taking four hours and doubling storage. Compare Iceberg table sharing with OneLake, Fabric mirroring of Snowflake and shortcuts. Which removes the copy, and what happens to freshness, Snowflake compute and control?

> **The idea:** A nightly copy costs time, storage and freshness. Decide where the single copy lives and which engine writes it.

#### Architectural answer

**1. Root cause / core challenge**

The pipeline makes a second stored copy. Every night a Snowflake warehouse reads and exports 6 TB, and Fabric writes it again as Parquet. That costs credits for a full read, two copies of storage, and gives yesterday's numbers.

The real question is where the one copy lives and which engine owns writes. The three options work in different ways:

- **Iceberg interop removes the copy.** Snowflake's release notes say two-way access with Fabric is GA from 30 January 2026. A Snowflake database linked to a **Snowflake database item** writes its Snowflake-managed Iceberg tables straight into OneLake. Fabric reads the same files as Delta by creating Delta metadata over them.
- **Mirroring (GA) is still a copy**, just one managed for you. It copies managed tables into OneLake Delta all the time, using Snowflake streams.
- **A shortcut is only a pointer to storage** (ADLS, S3, GCS, OneLake). It cannot reach a normal Snowflake table, whose files you never see.

Prove today's cost from `WAREHOUSE_METERING_HISTORY` for the export warehouse, and from the OneLake storage of the landing lakehouse (data lake with tables).

```mermaid
flowchart LR
  SF["Snowflake finance database"]
  subgraph ice["Iceberg interop: one copy"]
    SFI["Snowflake-managed Iceberg tables"] --> OLI["OneLake files, read as Delta"]
  end
  subgraph mir["Mirroring: managed copy"]
    STR["Snowflake streams"] --> MDB["Mirrored database, Delta in OneLake"]
  end
  subgraph sc["Shortcut: pointer only"]
    ADLS["Iceberg in ADLS Gen2"] --> SH["Lakehouse table shortcut"]
  end
  SF --> SFI
  SF --> STR
  SF --> ADLS
  OLI --> PBI["Fabric engines and Power BI"]
  MDB --> PBI
  SH --> PBI
```

**2. Production architectural fix**

1. **Sort the 6 TB by table:** clean gold tables that operations really uses, and all the rest.
2. **Gold tables: Snowflake-managed Iceberg in OneLake.**
   - Link a database through the Snowflake database item and create the needed tables again in it as Iceberg tables. Snowflake keeps ownership of writes. Fabric reads through the SQL analytics endpoint or Direct Lake.
   - Limits from Microsoft Learn:
     - The Fabric capacity (bought compute) and the Snowflake account must be in the same Azure region.
     - Two tenant settings on: service principals can use Fabric APIs, and external apps can access OneLake.
     - Public network only. Private Link-protected workspaces are not supported.
   - Conversion limits:
     - Iceberg v3 `variant` columns are dropped.
     - Equality deletes fail.
     - `bucket` transforms (a way to split data) are ignored.
     - Tables need fewer than 5,000 commits.
     - Use `timestamp_ltz`, and test `INT64` and decimal columns written by Snowflake (Microsoft Learn notes a type width issue).

   ```sql
   -- Shape only - check the current docs. FIN_OL is linked to Fabric and its default external volume is in OneLake.
   CREATE ICEBERG TABLE FIN_OL.GOLD.GL_BALANCES
     CATALOG = 'SNOWFLAKE'
     AS SELECT * FROM FINANCE.GOLD.GL_BALANCES;
   ```

3. **The rest: mirror only the tables you need.**
   - Fabric replication compute is free, and mirroring storage is free up to 1 TB per capacity unit (64 TB on an F64).
   - Snowflake still bills warehouse and cloud services credits for reading changes. Point mirroring at the warehouse that already writes the tables.
   - Limits: 1,000 tables, views synced every 12 hours, about 1 TB of change data per day before slowing, no transient or dynamic tables.
4. **Shortcuts:** use them for Iceberg tables that are already in your own ADLS. Mirroring of Snowflake Iceberg tables also works this way, as metadata plus shortcuts.
5. **Access rules before the switch.**
   - Snowflake's engine applies Snowflake masking and row access policies. Fabric reads files, so those rules do not travel. Microsoft Learn says mirroring does not copy RLS (row rules) or CLS (column rules).
   - Rebuild them with OneLake security, SQL detailed permissions and semantic model (Power BI data model) RLS. Test against Snowflake. Then retire the pipeline after one month-end close with matching numbers.

**3. Key trade-offs**

| Option | Copy | Freshness | Snowflake credits | Watch out for |
|---|---|---|---|---|
| Iceberg in OneLake | None | Each commit, plus about 5 s to 2 min to convert | Writes only | Region, public network, v3 types |
| Mirroring | Managed copy | Near real time. Idle tables wait longer, up to an hour | Reading changes, all the time | Full reload after DDL. 1,000 tables |
| Shortcut | None | Live | None for Fabric reads | Only for Iceberg in your own storage |

Mirror when finance cannot convert tables (for example, dbt drops and rebuilds them). Use Iceberg for one controlled copy.

#### Follow-up question and quick answer

> **Follow-up:** Operations wants to write corrections back into those Iceberg tables from Fabric Spark. Can they?
>
> **Quick answer:** No. Snowflake owns commits on Snowflake-managed tables. Snowflake's docs say third-party clients cannot add to, delete from or upsert into them. Write corrections to a Delta table that operations owns. Let Snowflake read it back through its OneLake REST catalog integration, which is read-only.

> 🔗 **Go deeper:** [Running platforms together: Iceberg, UniForm and catalogs](#de-warehouse-showdown/h-running-platforms-together-iceberg-uniform-and-catalogs) · [What mirroring replaces, and what it doesn't](#de-oltp-ingestion/h-12-fabric-what-mirroring-replaces-and-what-it-doesn-t) · [Lineage and catalogue options](#de-quality-governance/h-lineage-and-catalogue-options)

### Q742. Paused capacity leaves Monday mirror stale

> **Scenario.** A shop mirrors its Snowflake sales database into Fabric and pauses the Fabric capacity at weekends to save money. On Monday, Power BI shows Friday's numbers until mid-morning, and the sales planning team complains. What is the root cause? How do you save money without breaking Monday freshness?

> **The idea:** Mirroring runs on bought capacity. Pausing it stops the copy, and resuming capacity may not restart it.

#### Architectural answer

**1. Root cause / core challenge**

Mirroring needs a running Fabric capacity (bought compute). Pausing the capacity stops mirroring, and resuming the capacity does not start mirroring again. Microsoft Learn's troubleshooting table says:

- **Paused:** mirroring stops, and you cannot even list the mirrored database.
- **Resumed:** the mirrored database shows **Paused**. Source changes are not copied until someone selects **Resume replication**. Copying then "continues from where it was paused".
- **After a long pause:** it may instead copy everything again from the start (reseed). The Snowflake limitations page lists an "extended capacity pause" as a cause of reseed. Microsoft Learn does not say how long "long" is.

Three smaller delays add to that:

1. **Catch-up.** A Snowflake warehouse reads the weekend's changes through the Snowflake stream. On the Snowflake side, an unread stream makes the table keep history longer, up to 14 days by default (`MAX_DATA_EXTENSION_TIME_IN_DAYS`). So a weekend should not make it stale.
2. **Backoff.** Tables with no updates are checked less and less often, up to once an hour.
3. **Power BI.** The Direct Lake model has to refresh its view (reframe) after the Delta tables change. An Import refresh planned for 06:00 failed or ran on Friday's data.

Prove it from the per-table "Last completed" column, compared with when someone pressed Resume replication.

```mermaid
sequenceDiagram
  participant CAP as Fabric capacity
  participant MIR as Mirrored database
  participant SF as Snowflake stream
  participant PBI as Power BI model
  CAP->>MIR: Friday evening pause, replication stops
  SF->>SF: Weekend changes held at stream offset
  CAP->>MIR: Monday early resume, status shows Paused
  MIR->>SF: Mid-morning manual Resume replication
  SF-->>MIR: Catch-up reads weekend changes on a warehouse
  MIR->>PBI: Delta tables change, model reframes
```

**2. Production architectural fix**

1. **This week: resume automatically.** A scripted job (runbook) should:
   - resume the capacity well before shops open, for example 05:00 UTC;
   - call the mirroring **Start mirroring** API;
   - check **Get tables mirroring status** again and again until every table's `lastSyncDateTime` is later than the resume time;
   - then start the refresh of the semantic model (Power BI data model).

   Alert if it has not caught up by 07:00. Microsoft Learn documents **Resume replication** in the portal. Test whether `startMirroring` continues from the saved position or starts again, which would reseed.

   ```bash
   # Shape only - check the current docs and API versions
   az rest --method post --url "https://management.azure.com/subscriptions/$SUB/resourceGroups/rg-bi/providers/Microsoft.Fabric/capacities/fcsales/resume?api-version=2023-11-01"
   MDB="https://api.fabric.microsoft.com/v1/workspaces/$WS/mirroredDatabases/$ID"
   az rest --method post --url "$MDB/startMirroring" --resource https://api.fabric.microsoft.com
   az rest --method post --url "$MDB/getTablesMirroringStatus" --resource https://api.fabric.microsoft.com \
     --query "data[].{table:sourceTableName,status:status,last:metrics.lastSyncDateTime}"
   ```

2. **Lasting fix: stop pausing the capacity that hosts the mirror.**
   - Background replication compute "doesn't consume your capacity units", so a small capacity keeps mirroring running.
   - Split the workspaces. Put the mirrored database on a small capacity that is always on. Put reports and heavy queries on the large capacity, and pause or shrink that one.
   - The semantic model reads the mirrored tables through lakehouse shortcuts with Direct Lake on OneLake. Microsoft Learn requires the semantic model to be in the same region as its source.
3. **Or scale down instead of pausing.** Mirroring storage is free up to 1 TB per capacity unit. Scaling down shrinks that free amount. Microsoft Learn also says you pay OneLake storage for mirrored data while the capacity is paused. So pausing saves compute, not storage.
4. **Snowflake side:**
   - Use the warehouse that already writes the sales tables. Keep dbt structure changes (DDL) away from Monday mornings, because DDL causes reseeds.
   - You cannot schedule mirroring. It checks all the time, so budget Snowflake credits for it.
5. **Safety rule:**
   - Add a "data as of" card to the reports, built from the time of the newest mirrored change.
   - Turn on workspace monitoring and alert on `ReplicatorBatchLatency`.
   - Make freshness an SLO (service target) that calls someone at 07:00, not 10:30.

**3. Key trade-offs**

- **Pause with automatic resume:** lowest compute cost. But it still risks a reseed and costs Snowflake catch-up credits every Monday, and it depends on a script.
- **Small always-on mirror capacity:** a fixed, small cost. It keeps data fresh and needs no Monday catch-up.
- **Scale down at weekends:** simpler than splitting capacities. But weekend queries then meet the Direct Lake limits of small sizes, for example 300 million rows per table on F2 to F32.
- If nobody reads on Mondays before 10:00, a script is enough. If the merchandising team needs numbers at 07:00, pay for the always-on mirror.

#### Follow-up question and quick answer

> **Follow-up:** If you pause Fabric for the weekend, does the Snowflake cost also fall?
>
> **Quick answer:** Only a little. The stream just keeps its saved position. Monday's catch-up reads the same changes on a warehouse, all at once instead of spread out. Idle backoff already makes weekend checks cheap. So the real Snowflake cost driver is reseeds, not the weekend.

> 🔗 **Go deeper:** [Fabric mirroring: zero-ETL replication](#de-oltp-ingestion/h-fabric-mirroring-zero-etl-replication) · [Fabric capacity: F SKUs, bursting, smoothing and throttling](#de-warehouse-showdown/h-fabric-capacity-f-skus-bursting-smoothing-and-throttling) · [Freshness SLAs and SLOs](#de-quality-governance/h-freshness-and-correctness-slas-slos-and-error-budgets)

## Azure Synapse, frozen Spark and the move to Fabric (Q743–Q750)

These cases cover Azure Synapse pools and Spark, and how to plan a move to Fabric.

### Q743. Store ID distribution skew in a dedicated pool

> **Scenario.** A shop's 8 TB sales table in a Synapse dedicated SQL pool is hash-distributed (split) on store_id, and 60% of rows are the online store. Scaling from DW1000c to DW3000c hardly shortens the nightly load, and one distribution always finishes last. What is the root cause, and how do you choose a better split?

> **The idea:** Hash distribution sends equal values to the same slice. One very common value overloads that slice, whatever the size.

#### Architectural answer

**1. Root cause / core challenge**

This is data skew (uneven spread), and adding DWUs (Synapse compute units) cannot fix it.

- A hash-distributed table spreads rows over **60 distributions** (fixed slices). Equal values always go to the same slice. Every online-store row lands in one slice: at least 60% of 8 TB, about **4.8 TB**.
  - With an even spread, each slice would hold 8 TB ÷ 60 ≈ **133 GB**.
  - So that one slice carries over 35 times its fair share.
  - The other 59 share the remaining 3.2 TB.
- Microsoft Learn is clear: a parallel query "is only as fast as the slowest distribution".
- Moving from DW1000c to DW3000c changes the layout from 2 nodes (servers) × 30 slices to 6 × 10. Microsoft Learn says these node counts are for information only, not for sizing. Each slice gets a bit more CPU and memory. But the 4.8 TB is still one slice's work. Run time barely changes, while compute cost triples.
- Reports filtered on the online store also run on one slice. Microsoft Learn warns against distribution columns that are used in `WHERE`.

How to prove it:

- `DBCC PDW_SHOWSPACEUSED('dbo.FactSales')` shows rows per slice, and one will hold about 60%.
- Microsoft Learn's `dbo.vTableSizes` query flags tables whose rows differ by 10% or more across slices. Up to 10% is acceptable.
- For the load, `sys.dm_pdw_sql_requests` (shape only) shows each step's run time per `distribution_id`. One slice runs for hours while the rest finish in minutes.

**2. Production architectural fix**

1. **Now:** go back to DW1000c, because the extra DWUs give almost nothing. Load nightly files into a **round-robin heap** staging table (rows dealt out in turn, no index). It is even and the fastest to load.
2. **Choose the new key using data, not a guess.** A good distribution column:
   - has many different values;
   - has few or no NULLs (empty values);
   - is not a date;
   - is not used in `WHERE` filters;
   - appears in `JOIN`, `GROUP BY`, `DISTINCT` or `OVER` clauses.

   Check the candidate columns:

   ```sql
   SELECT TOP 10 sales_txn_id, COUNT_BIG(*) AS n FROM dbo.FactSales GROUP BY sales_txn_id ORDER BY n DESC;
   SELECT COUNT_BIG(*) FROM dbo.FactSales WHERE customer_key IS NULL OR customer_key = -1;  -- guest checkouts?
   ```

   - **`sales_txn_id`** is usually the best. It is almost unique and even. It also keeps rows on the same slice as other large fact tables that join on it, such as returns and payments.
   - **`customer_key`** often skews again: guest checkouts share one "unknown" customer.
   - Store, date and product lookup tables are small, so make them **replicated tables** (a full copy on every node). Joining to them then moves no data, whatever the fact table's key is.
3. **Multi-column distribution (GA)** is the other choice when no single column is both even and good for joins.
   - Turn it on with `DW_COMPATIBILITY_LEVEL = 50`. You can use up to eight columns, for example `HASH(store_id, sales_txn_id)`, which spreads out the online store.
   - There is a cost, because rows are placed by the combined value. So a join stays on one slice only when it uses all the columns in the set.
   - Load these tables with CTAS (create a table from a query) from Synapse tables.
4. **Spread the rows again with CTAS, then swap.** You cannot change the distribution in place.

   ```sql
   CREATE TABLE dbo.FactSales_new
   WITH (CLUSTERED COLUMNSTORE INDEX, DISTRIBUTION = HASH(sales_txn_id),
         PARTITION (date_key RANGE RIGHT FOR VALUES (20250101, 20250201 /* ... monthly */)))
   AS SELECT * FROM dbo.FactSales OPTION (LABEL = 'CTAS FactSales redistribute');
   CREATE STATISTICS st_store ON dbo.FactSales_new (store_id);
   CREATE STATISTICS st_date  ON dbo.FactSales_new (date_key);
   RENAME OBJECT dbo.FactSales TO FactSales_old;
   RENAME OBJECT dbo.FactSales_new TO FactSales;
   ```

   Run the 8 TB CTAS in a quiet time with a large memory allowance, so rowgroups (storage blocks of rows) come out full. Keep `FactSales_old` until the numbers match.
5. **Safety rule:** run the `vTableSizes` skew query every night and alert above 10%. Require a column profile in design review.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hash on `sales_txn_id` | Even spread. Fact joins stay on the same slice | `GROUP BY` store must move data between slices |
| Multi-column hash | Spreads the online store | Joins must use every distribution column |
| Round-robin | Perfectly even, fastest load | Every join to another large fact table moves data |
| More DWUs | Nothing for skew | About three times the compute |

Accept a little skew when it avoids a large data move on the main join.

#### Follow-up question and quick answer

> **Follow-up:** Why not just make the fact round-robin and stop worrying about the key?
>
> **Quick answer:** Round-robin is perfectly even, but equal values are not kept together. So joins to other large fact tables move data on every query. It is fine for staging, or for a fact table that only joins replicated lookup tables. It is a poor default for one that joins returns and payments.

> 🔗 **Go deeper:** [Killer one: skew](#de-spark-internals/h-1-killer-one-skew) · [Q651. Date partition key caps ingestion at one partition](#sa-m14/h-q651-date-partition-key-caps-ingestion-at-one-partition) · [Three ways to build a warehouse](#de-warehouse-showdown/h-three-ways-to-build-a-warehouse-shared-disk-shared-nothing-shared-data)

### Q744. Trickle inserts leave columnstore in delta stores

> **Scenario.** A telecom drips 50,000-row batches into a clustered columnstore fact table in a dedicated SQL pool every few minutes. Over a month, the same reports slow from 8 s to 45 s, though data grew only 10%. What happened to rowgroup quality? How do you change loading and maintenance?

> **The idea:** **Columnstore** compression needs large batches in each slice. Small drips stay in row form and slow reports.

#### Architectural answer

**1. Root cause / core challenge**

The month's data never became columnstore (compressed storage by column).

- **A batch arrives as tiny pieces.** It is spread across **60 distributions** (fixed slices). So a 50,000-row batch gives about 833 rows to each one.
- **The bulk limit applies to each slice.** Microsoft Learn's limit for writing straight to compressed rowgroups (blocks of rows) is **102,400 rows per partition-aligned distribution**. With an even spread, one statement must carry more than 102,400 × 60 = **6.144 million rows**.
- **So every row goes to delta rowgroups** (temporary uncompressed row storage). A delta rowgroup closes only at **1,048,576 rows**. Then the tuple mover (a background job) compresses it.

Illustrative maths, with one batch every 5 minutes:

- 288 batches × 50,000 = 14.4 million rows a day.
- That is about 240,000 per slice.
- **Daily partitions:** each slice's partition gets 240,000 rows and never reaches 1,048,576. So 60 × 30 = 1,800 OPEN delta rowgroups hold the whole month (about 432 million rows) as uncompressed rows.
- **Monthly partitions:** each slice closes a delta rowgroup about every 4.4 days. That still leaves up to about 60 million recent rows uncompressed at any time.

Reports mostly read recent days, which are exactly the uncompressed rows. They cannot skip blocks or use compression, so they scan far more bytes. That is how 10% more data makes reports 5.6 times slower. CDR (call detail record) corrections add to it, because deletes in compressed rows are only marked.

How to prove it, with Microsoft Learn's `dbo.vColumnstoreDensity` view:

- `OPEN_rowgroup_count` will be far above the expected 60.
- `OPEN_rowgroup_rows` will be a large share of recent data.
- `COMPRESSED_rowgroup_rows_AVG` falls below 100,000 if someone has been forcing compression.
- `trim_reason_desc` in `sys.dm_pdw_nodes_db_column_store_row_group_physical_stats` shows BULKLOAD or MEMORY_LIMITATION trims (rowgroups cut short).

**2. Production architectural fix**

1. **Today: rebuild the damaged partitions**, one at a time (rebuild is offline), from a session with a large memory allowance (a high `REQUEST_MIN_RESOURCE_GRANT_PERCENT`, or `xlargerc`). For large volumes Microsoft Learn says CTAS plus partition switch is usually faster.
2. **Load in larger groups (micro-batch).**
   - Save the events as files in ADLS Gen2, for example with Event Hubs Capture.
   - Every hour, run `COPY INTO` a **round-robin heap** staging table (rows dealt out in turn, no index).
   - Move staging into the columnstore with one `INSERT…SELECT` once it holds at least 6.2 million rows. It is best to wait for about 63 million (1,048,576 × 60), which gives full rowgroups.
   - At 14.4 million rows a day, a daily move gives compressed rowgroups of about 240,000 rows per slice. That is above Microsoft Learn's "good" minimum of 100,000 rows, and nothing goes to the delta store.
3. **Keep data fresh with a new and old split.** Today's rows stay in the small heap, `fact_cdr_today`. Reports read a view that does `UNION ALL` over the heap and the columnstore. The nightly move empties the heap.
4. **Fix the partition size.** Microsoft Learn says each partition needs about 1 million rows per slice, which is 60 million per partition. Use monthly partitions, not daily.
5. **Give the loader memory and a simple query.** Change data in staging, and keep the move a plain `INSERT…SELECT`. Move wide text columns to lookup tables. This avoids MEMORY_LIMITATION and DICTIONARY_SIZE trims.
6. **Upkeep.** After the last load of a closed period, run `REORGANIZE` with `COMPRESS_ALL_ROW_GROUPS = ON`. Rebuild the newest partition every week. Run the density view as a scheduled check, and alert when open-rowgroup rows grow.

```sql
-- Hourly: land into staging (shape only - check the current docs)
COPY INTO stg.cdr_heap FROM 'https://lake.dfs.core.windows.net/cdr/2026/12/11/*.parquet'
WITH (FILE_TYPE = 'PARQUET', CREDENTIAL = (IDENTITY = 'Managed Identity'));

-- Nightly flush: one large set-based insert, so rows go straight to compressed rowgroups
INSERT INTO dbo.FactCdr SELECT * FROM stg.cdr_heap OPTION (LABEL = 'flush_cdr');
TRUNCATE TABLE stg.cdr_heap;

-- One-off repair of a damaged month
ALTER INDEX ALL ON dbo.FactCdr REBUILD PARTITION = 12;
```

**3. Key trade-offs**

- **Micro-batching** delays data reaching the columnstore. The heap and the combined view keep "today" visible, but scans of that one small table are slower.
- **Rebuilds** are offline and use lots of memory. Schedule them per partition and outside reporting hours.
- If the business really needs data within seconds, a dedicated SQL pool is the wrong engine for the urgent data. Use a streaming store, such as Fabric Eventhouse or Azure Data Explorer, for live dashboards. Keep the pool for history.

#### Follow-up question and quick answer

> **Follow-up:** Why not run REORGANIZE with COMPRESS_ALL_ROW_GROUPS after every batch?
>
> **Quick answer:** It forces compression of delta rowgroups that hold only hundreds of rows per slice. You swap one problem for thousands of tiny compressed pieces, and pay upkeep every few minutes. Microsoft Learn recommends forcing compression only when no new rows are expected. So do it once, after a period closes.

> 🔗 **Go deeper:** [Columnstore indexes for analytics](#db-indexing/h-columnstore-indexes-for-analytics) · [Batch, micro-batch and streaming](#de-elt-medallion/h-batch-micro-batch-and-streaming-three-ways-to-pull-the-trigger) · [Q24. Two million small files](#de-interview-tier2/h-q24-the-daily-job-wrote-2-million-small-files-why-is-that-a-problem-and-how-do-you-fix-it-and-keep-it-fixed)

### Q745. Workload groups for Power BI and the ELT loader

> **Scenario.** At 08:00, a building society's 400 Power BI users wait behind its data loader in a Synapse dedicated SQL pool. The loader runs in a large resource class and holds most concurrency slots. How do you use workload groups, classifiers and importance to protect live users without starving the night load?

> **The idea:** Each query takes a share of limited slots and memory. **Workload groups** reserve and limit those shares for different users.

#### Architectural answer

**1. Root cause / core challenge**

Resource classes give every query a fixed share of memory, counted in concurrency slots (places in the queue system). A large class uses up slots whether or not users are waiting. Take an illustrative DW3000c, using Microsoft Learn's tables:

- **Loader:** the pool has 120 slots, and `largerc` takes **26** per query. Four loader statements at once take 104 slots.
- **Users:** `smallrc` needs **3** slots at this level. So the other 16 slots fit only five dashboard queries at once.
- **Query limit:** dynamic resource classes also limit the pool to **32 queries at once** at DW3000c, while workload groups allow 64.
- **Queue order:** when importance is equal, the scheduler aims for the most total work, so queued Power BI queries wait.

When the load runs late to 08:00, 400 users find the pool full.

How to prove it:

- `sys.dm_pdw_exec_requests`: count requests with `status = 'Suspended'` and look at their `resource_class`.
- `sys.dm_pdw_resource_waits` (shape only): see who holds the slots.
- `sys.dm_workload_management_workload_groups_stats`: check the values really in use.

**2. Production architectural fix**

1. **Move to workload groups**, which use percentages instead of slots. Reserve about 50%, and leave a shared pool that is given out by importance. Microsoft Learn warns against reserving 100%.

```sql
-- Illustrative values for DW3000c; check sys.dm_workload_management_workload_groups_stats after creation
CREATE WORKLOAD GROUP wgBI WITH (
  MIN_PERCENTAGE_RESOURCE = 30, CAP_PERCENTAGE_RESOURCE = 60,
  REQUEST_MIN_RESOURCE_GRANT_PERCENT = 1.5,        -- 20 guaranteed, 40 max concurrent
  IMPORTANCE = ABOVE_NORMAL, QUERY_EXECUTION_TIMEOUT_SEC = 600);
CREATE WORKLOAD GROUP wgELT WITH (
  MIN_PERCENTAGE_RESOURCE = 20, CAP_PERCENTAGE_RESOURCE = 100,  -- effective cap 70
  REQUEST_MIN_RESOURCE_GRANT_PERCENT = 5, REQUEST_MAX_RESOURCE_GRANT_PERCENT = 20,
  IMPORTANCE = BELOW_NORMAL);
CREATE WORKLOAD CLASSIFIER wcBI WITH (WORKLOAD_GROUP = 'wgBI',
  MEMBERNAME = 'sg-powerbi-readers', IMPORTANCE = ABOVE_NORMAL);
CREATE WORKLOAD CLASSIFIER wcEltNight WITH (WORKLOAD_GROUP = 'wgELT',
  MEMBERNAME = 'etl_svc', START_TIME = '21:00', END_TIME = '06:00', IMPORTANCE = HIGH);
CREATE WORKLOAD CLASSIFIER wcEltDay WITH (WORKLOAD_GROUP = 'wgELT',
  MEMBERNAME = 'etl_svc', IMPORTANCE = BELOW_NORMAL);
```

2. **The maths.** The guaranteed number of queries is the group's minimum percentage divided by the share per request.
   - **BI:** 30 ÷ 1.5 = 20 queries guaranteed. Up to 60 ÷ 1.5 = 40 when the shared pool is free.
   - **Loader:** 20 ÷ 5 = 4 statements guaranteed. Each can grow to 20% when memory is free. This keeps overnight compression memory large.
   - **Limits:**
     - wgBI's limit of 60 means users can never take more than 60%. So the loader keeps at least 40% and is not starved.
     - The loader's real limit is 70%, because wgBI reserves 30%.
   - Each per-request share is a multiple of 0.25 and divides its group's minimum exactly, as Microsoft Learn requires.
3. **Importance by time of day.** A classifier is a rule that assigns a request to a group. One that matches a user and a time window scores 64 + 4 = 68. That beats the user-only classifier at 64. So the loader runs at HIGH overnight and drops to BELOW_NORMAL in the day.
   - `START_TIME` and `END_TIME` are in **UTC**. 08:00 British Summer Time is 07:00 UTC, so set the window for summer.
   - Importance picks who starts next. It does not stop running queries. That is why you reserve minimums.
4. **Classify Power BI correctly.** With SSO (users sign in as themselves), classify the Entra group. With a fixed account, classify that account. Use `WLM_LABEL` to send index rebuilds to a bigger memory share.
5. **Remove the old role memberships.** Run `sp_droprolemember` for `largerc` and the other classes. A user-level mapping beats role classifiers and causes wrong grouping.
6. **Reduce demand.**
   - Result set caching (saved query answers): a cache hit uses no concurrency slots. Saved answers are thrown away when data changes.
   - Use Import or aggregations in the semantic model (Power BI data model), so 400 users do not each send DirectQuery SQL.
7. **Safety rule:** alert when BI queue time is above about 10 seconds, or a load finishes after 06:00 UTC. Check the values in use again after every scale change.

**3. Key trade-offs**

- **Reserved minimums** hold memory even when idle. Here 50% is locked, so reserving too much wastes capacity at 03:00.
- **Load run time:** a daytime loader at BELOW_NORMAL runs slower. If loads during the day have SLAs (promised times), add a separate, small, reserved group for them.
- **Result set caching** puts pressure on the control node (the coordinating server) when queries return large results. Turn it off for ETL sessions.
- **DW6000c** raises the limit to 128 queries, but you pay for it every hour. Classification is free.

#### Follow-up question and quick answer

> **Follow-up:** The overnight load overruns to 09:00 after a month-end spike. What happens to users under this design?
>
> **Quick answer:** After 06:00 UTC the loader drops to BELOW_NORMAL, with its reserved 20% plus whatever is free. BI keeps its 30% and wins the shared pool on importance. So users slow a little but are not blocked, and the load finishes late. Alert on it, and scale up for month-end only.

> 🔗 **Go deeper:** [Warehouses and transformation](#de-interview-tier2/h-warehouses-and-transformation) · [Compute cost levers](#de-quality-governance/h-compute-cost-levers) · [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero)

### Q746. Cutting 12 TB scans in serverless SQL

> **Scenario.** A broadcaster's analysts query three years of CSV logs in ADLS Gen2 through Synapse serverless SQL with OPENROWSET. One dashboard refresh scans 12 TB, and the monthly budget is gone by mid-month. How do you reduce data processed with file formats, partition skipping, statistics and pre-summed outputs?

> **The idea:** Serverless SQL charges for data processed. Read fewer files and columns, and save totals you ask for often.

#### Architectural answer

**1. Root cause / core challenge**

Serverless SQL bills on **data processed**, not on time. Microsoft Learn defines it as three things added together:

- data read from storage, including metadata;
- in-between results moved between nodes (servers) and to your endpoint, **uncompressed**;
- data written by CETAS (create external table as select, which saves results to files).

Each query is rounded up to the nearest MB, with a 10 MB minimum.

CSV (plain text files) is the worst case in every way:

- **No column skipping.** A CSV query "reads and parses whole files". So a dashboard that needs 6 columns pays for all of them.
- **No folder skipping.** If the files are not in date folders, `filepath()` has nothing to skip. So every refresh lists and reads three years.
- **Expensive statistics** (data summaries used to plan queries). Statistics on a CSV column read whole files. With parser 1.0, sampling is not supported. So automatic statistics may not be created at all, and the optimiser plans without information.

Power BI multiplies it: each chart is its own query.

**How to prove it:**

- `SELECT * FROM sys.dm_external_data_processed` gives the day, week and month totals.
- The built-in pool's request diagnostic logs, sent to Log Analytics, give data processed per query. The category is `BuiltinSqlReqsEnded`, so check the current name. Group them by query hash to find the dashboard's charts.
- Check the paths. A `BULK` wildcard at the root of the container confirms that nothing is skipped.

**2. Production architectural fix**

1. **Today: set a spending limit.** Run `sp_set_data_processed_limit` with daily, weekly and monthly TB limits.
   - When a limit is crossed, running queries finish but new ones are rejected. So tell analysts what the error means.
2. **Convert once, to Parquet (a column file format) split into date folders.** Use a Spark job, or CETAS per month, into `logs/year=*/month=*/day=*/`.
   - Microsoft Learn's advice is files of 100 MB–10 GB, of equal size.
   - Microsoft Learn's example shows the effect: the same data was 5 TB as CSV and 1 TB as Parquet. Summing one of its five columns read 0.2 TB.
3. **Views over the folders with `filepath()`.**
   - Show the folder names as typed columns and filter on them directly. Put wildcards low in the path.
   - Microsoft Learn warns that subqueries in filters and hidden type conversions in joins stop folder skipping. So pass a variable, and use NVARCHAR values.
4. **Statistics and types.**
   - Create statistics with `sys.sp_create_openrowset_statistics` on the join and filter columns. On Parquet, statistics read only that column.
   - Give clear types in `WITH`: `varchar(40)`, not the guessed `varchar(8000)`. Use `Latin1_General_100_BIN2_UTF8` on text filters, so Parquet can filter while reading (predicate pushdown).
5. **Pre-sum with CETAS.** A nightly CETAS builds `daily_viewing_by_channel` from yesterday's folder only. Write each run to a new dated folder, because CETAS does not overwrite files (check the current docs).
6. **Fix the consumer.**
   - Power BI imports the summary, with incremental refresh (new data only) on the date column, instead of DirectQuery over raw logs.

**Illustrative maths.** Say the dashboard needs 6 of 40 columns and 90 of about 1,095 days, and Parquet compresses about 5:1:

- 12 TB ÷ 5 = 2.4 TB of Parquet;
- × 6/40 columns ≈ 0.36 TB;
- × 90/1,095 days ≈ **30 GB** per raw query.

A query on the summary then reads only megabytes.

```sql
-- Shape only — check the current docs.
CREATE VIEW logs.v_events AS
SELECT CAST(r.filepath(1) AS smallint) AS yr, CAST(r.filepath(2) AS tinyint) AS mo,
       CAST(r.filepath(3) AS tinyint) AS dy, r.channel_id, r.device, r.watch_secs
FROM OPENROWSET(BULK 'logs/year=*/month=*/day=*/*.parquet',
     DATA_SOURCE = 'lake_curated', FORMAT = 'PARQUET')
WITH (channel_id int, device varchar(20) COLLATE Latin1_General_100_BIN2_UTF8,
      watch_secs int) AS r;
GO
EXEC sp_set_data_processed_limit @type = N'daily', @limit_tb = 2;  -- illustrative
```

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Parquet conversion | Big cut in bytes read | One-off rewrite. A pipeline must keep converting |
| Date partitions | Skipping by `filepath()` | Too many small folders slow file listing |
| CETAS aggregates | Reads of only MBs | Data is older. CETAS writes also count as data processed |
| Import mode | No scan per chart | Refresh time slots and model memory |
| Cost control limits | Hard ceiling | Real queries rejected late in the month |

#### Follow-up question and quick answer

> **Follow-up:** Why not just convert to Delta instead of plain Parquet?
>
> **Quick answer:** Delta suits a table that keeps getting updates. Serverless reads its partitions automatically, without `filepath()`. But keep the `_delta_log` checkpointed (summarised), because Microsoft Learn notes that many JSON log files slow reads. For logs that are only added and never changed, partitioned Parquet is simpler. Both cut data processed in the same way.

> 🔗 **Go deeper:** [Compute cost levers](#de-quality-governance/h-compute-cost-levers) · [The processing meters architects forget](#az-cost/h-the-processing-meters-architects-forget) · [Gold: shaped for the question](#de-elt-medallion/h-gold-shaped-for-the-question)

### Q747. OPENROWSET bypasses curated views

> **Scenario.** A government body gives analysts selected views in Synapse serverless SQL over ADLS Gen2. Yet one analyst reads restricted folders directly with OPENROWSET, because a workspace-level credential can reach the whole data lake. Why did the views not protect the data? How do you redesign identity and storage rights?

> **The idea:** A view controls what a query returns, not who can read the files. Storage permissions must enforce the limit too.

#### Architectural answer

**1. Root cause / core challenge**

A serverless SQL view over OPENROWSET (read files directly) is a saved query, not a security boundary. The view's permissions do not carry down to storage. Every file read is checked again, at query time, using one of three identities.

- **Microsoft Entra passthrough.** The caller's own Entra identity. This is the default for Entra users. The read works if storage RBAC or ACLs (file and folder permissions) allow it.
- **A database-scoped credential** (a stored login inside the database) named in an `EXTERNAL DATA SOURCE`. The caller needs `REFERENCES` on that credential and one of `ADMINISTER BULK OPERATIONS` or `ADMINISTER DATABASE BULK OPERATIONS`.
- **A server-scoped credential** whose name matches the storage URL. This is used when a SQL login runs OPENROWSET without a data source.

So the permissions that let an analyst read the view also let them write their own OPENROWSET with a different path under the same data source.

Here, the credential uses the **workspace managed identity** (the workspace's Azure identity). Microsoft Learn notes that Synapse tries to give that identity Storage Blob Data Contributor on the primary storage when the workspace is created.

Here someone had widened it to the whole account. So the credential can reach everything, and the view's `WHERE` clause and column list protect nothing.

**How to prove which route was used:**

- **Storage resource logs** (`StorageBlobLogs`) for the restricted paths. If the requester object ID is the workspace managed identity, the read came through the credential. If it is the analyst, the analyst's own RBAC is too wide.
- **SQL auditing** for the analyst's OPENROWSET text (check that auditing covers the built-in pool).

**2. Production architectural fix**

1. **Contain within hours.**
   - Remove `REFERENCES` on the wide credential from analyst roles.
   - Deny `ADMINISTER DATABASE BULK OPERATIONS`, and check that no analyst login holds `ADMINISTER BULK OPERATIONS` at server level.
   - Check that analysts do not have the Synapse Administrator or Synapse SQL Administrator roles.
   - Keep the logs and assess it as a possible breach.
2. **Make storage the boundary.**
   - Move analysts to Entra passthrough: create data sources without a credential.
   - Give access with groups: Storage Blob Data Reader on the curated (clean, approved) container only, plus POSIX ACLs (Linux-style permissions) per folder. Microsoft Learn notes that the reader needs Execute on every parent folder and Read on the file.
   - Keep restricted data in a separate container or account, with no analyst role at any level above it.
3. **Reduce the workspace identity's rights.**
   - Keep its Contributor role only on the workspace's primary container, which Spark needs.
   - Remove any account-level data role, and keep restricted data out of the primary container.
   - Where a service still needs a credential, limit one data source to one container path. Give `REFERENCES` only to that service's identity.
4. **Use external tables for approved access.** Analysts get `SELECT` on external tables, or on views over them. Reading an external table needs `SELECT` plus `REFERENCES` on the credential, but not the bulk permission. Without bulk permission, they cannot run their own OPENROWSET.
5. **Safety rules.**
   - Flag account-level data roles in review or Azure Policy.
   - Alert on `StorageBlobLogs` reads of restricted paths by unexpected identities.

```mermaid
flowchart LR
  A["Analyst"] --> V["Curated view"]
  A --> O["Ad hoc OPENROWSET"]
  V --> C["Workspace credential:<br/>managed identity"]
  O --> C
  C --> L["Whole lake,<br/>restricted folders too"]
  A2["Analyst, redesigned"] --> X["External table,<br/>no bulk permission"]
  X --> P["Entra passthrough"]
  P --> R["Storage Account:<br/>curated container, ACLs"]
```

```sql
-- Shape only — check the current docs.
DENY ADMINISTER DATABASE BULK OPERATIONS TO [grp-analysts];
REVOKE REFERENCES ON DATABASE SCOPED CREDENTIAL::[WorkspaceIdentity] FROM [grp-analysts];
CREATE EXTERNAL DATA SOURCE curated_pt   -- no CREDENTIAL: caller's Entra identity
  WITH (LOCATION = 'https://lakeprod.dfs.core.windows.net/curated');
GRANT SELECT ON SCHEMA::curated TO [grp-analysts];
```

**3. Key trade-offs**

- **Passthrough records every read against a person.** But Microsoft Learn warns that Power BI keeps Entra tokens for about an hour. So long queries can fail when the token expires mid-run. Scheduled refreshes may need a service principal (app identity) with narrow data access instead.
- **ACLs are hard to manage per user.** Use groups, and set default ACLs on folders, or new files get no permissions.
- **Denying bulk operations stops free exploration.** Offer a test container where analysts do have bulk rights.
- **Credentials suit automation** but hide the caller from storage logs.

#### Follow-up question and quick answer

> **Follow-up:** Could row-level security in the serverless database have fixed this instead?
>
> **Quick answer:** No. Database security controls only access that goes through the database. An identity that can reach the files another way, by its own OPENROWSET, Spark or Storage Explorer, goes around it. Enforce at storage first. Then add SQL filtering for convenience, never the other way round.

> 🔗 **Go deeper:** [Managed identity boundaries and traps](#sec-managed-identity/h-boundaries-trade-offs-and-traps) · [Identity is the perimeter](#sec-zero-trust/h-identity-is-the-perimeter) · [RBAC, ABAC and ReBAC](#sec-entra-authz/h-authorisation-models-rbac-abac-and-rebac)

### Q748. Synapse Spark to Fabric Runtime 2.0 order

> **Scenario.** A delivery company runs 120 Synapse Spark notebooks. One team was caught when Spark 3.4 support ended on 2026-03-31, and data science now needs Spark 4 and Java 21, which Synapse lacks. Synapse has no announced end date. Do you move to Fabric Runtime 2.0 now, and in what order?

> **The idea:** Check published support dates and what each runtime offers. Then move the work with the most urgent need first, with testing.

#### Architectural answer

**1. Root cause / core challenge**

Microsoft Learn confirms every point in the scenario:

- Synapse Spark 3.4 passed its end-of-support date of 31 March 2026 and is "deprecated and soon to be disabled".
- Spark 3.5 (Java 17) is GA with no end-of-support date announced. It is the newest Synapse runtime (software version bundle).
- Microsoft "has not announced the retirement of Azure Synapse Analytics or Synapse Spark 3.5", but puts new investment into Fabric.
- Fabric **Runtime 2.0 is GA and the default**: Spark 4.1, Java 21, Scala 2.13, Python 3.13 and Delta 4.2. Runtime 1.3 has had its end of support announced.

The hidden trap is that "move to Fabric" is really **two migrations at the same time**:

- **A platform move.** Linked services, `mssparkutils`, `TokenLibrary`, workspace storage paths and pools all change.
- **A major version jump.** Spark 3.x to 4.1, and Scala 2.12 to 2.13. Old JARs (Java code packages) do not work with the new version.

The Spark Migration Assistant is in **public preview**. It does not move Spark settings, custom libraries or custom executor settings. It **cannot move VNet-integrated Synapse workspaces** (ones on a private network). A logistics company with a managed VNet may have to move items by Git and REST instead.

**How to size it:** run Microsoft Learn's check before refactoring across all 120 notebooks. It is a text search for:

- `mssparkutils`, `getSecretWithLS`, `TokenLibrary`, `spark.synapse.linkedService`;
- `synapsesql`, and `/user/trusted-service-user/` paths;
- `_2.12` JARs, `EventHubConnector`, and .NET for Spark.

Notebooks with no matches can move almost unchanged.

**2. Production architectural fix**

1. **Fix the 3.4 risk this week.** Anything still on 3.4 moves to a **Synapse 3.5** pool now. That is a small jump with no platform change, and it buys time for the rest.
2. **Prepare the Fabric environment first (landing zone).**
   - A capacity; Dev, Test and Prod workspaces; and Git on a new branch (the Synapse JSON format is different).
   - Environments with fixed library versions, Key Vault through `notebookutils.credentials.getSecret`, and managed private endpoints (custom pools).
   - **OneLake shortcuts (links) to the existing ADLS**, so no data moves.
3. **Wave 1: data science, because it needs Spark 4.**
   - Choose notebooks that read through shortcuts and write only to their own lakehouse.
   - Rebuild Scala and Java libraries for Scala 2.13 and Java 21. Confirm that Python packages (wheels) exist for Python 3.13.
4. **Wave 2: the easy (green) notebooks, starting with those that call nothing else.** Then move their callers: `notebook.run()` must point at moved items. Replace `mssparkutils` with `notebookutils` (most `fs` APIs are the same), and replace linked services with connections.
5. **Wave 3: the hard (red) notebooks.**
   - **Streaming:** test a restart from a copy of the checkpoint (saved position), and replace `EventHubConnector` with the Kafka endpoint.
   - **.NET for Spark** needs a rewrite, and **GPU workloads** stay on Synapse. Fabric supports neither.
6. **One writer per Delta table, always.**
   - Runtime 2.0 sets `enableDeletionVectors` to true for new tables. A table written from Fabric may then be unreadable by older readers, such as Synapse serverless SQL or Spark 3.4.
   - Move each table's writer together with the jobs that feed it. Do not upgrade table versions (protocols) until every reader has moved.
7. **Prove the results match, then switch.**
   - Compare table structures, row counts and totals between runs. Fabric keeps `spark.sql.ansi.enabled` false, unlike standard Spark 4.1. But still test type conversions and timestamps.
   - Then turn off the Synapse triggers and delete the pools.

```python
# Inventory: classify exported Synapse notebooks (JSON) by refactoring risk.
import json, pathlib, re
RED = r"EventHubConnector|_2\.12|Microsoft\.Spark|synapsesql"
AMBER = r"mssparkutils|getSecretWithLS|TokenLibrary|spark\.synapse\.linkedService|trusted-service-user"
for nb in pathlib.Path("synapse-repo/notebook").glob("*.json"):
    src = "".join("".join(c.get("source", [])) for c in
                  json.loads(nb.read_text())["properties"]["cells"])
    tier = "red" if re.search(RED, src) else "amber" if re.search(AMBER, src) else "green"
    print(f"{tier}\t{nb.stem}")
```

The export path and cell layout show the shape only, so check them against your Synapse Git repository.

**3. Key trade-offs**

| Path | Gain | Cost or risk |
|---|---|---|
| Everything to Synapse 3.5 | Smallest change | No Spark 4. It only delays the move |
| Data science to Fabric now, the rest in waves | Meets the need. You learn on low-risk items | Two platforms for a year, both to run |
| Big-bang to Runtime 2.0 | One switch | Two big jumps at once. The assistant is still preview |

Choose waves. With no deadline, the risk is that the work drifts. So set your own end date, and stop new Synapse development now.

#### Follow-up question and quick answer

> **Follow-up:** Why not move to Fabric Runtime 1.3 first, so you avoid the big step to Spark 4?
>
> **Quick answer:** Runtime 1.3 already has its end of support announced, so you would move twice. Staying on 3.5 looks tempting, but Runtime 2.0 is the default and is supported longer. For each notebook, do the platform changes and the Spark 4 fixes in one wave, with regression tests (checks that nothing broke).

> 🔗 **Go deeper:** [Spark 4.x: what changed](#de-spark-internals/h-spark-4-x-what-changed-that-matters-here) · [Spark platforms on Azure in late 2026](#de-spark-internals/h-spark-platforms-on-azure-in-late-2026) · [Planning a Synapse move](#de-interview-tier3/h-q45-suppose-omniretail-had-also-inherited-a-synapse-workspace-finance-marts-on-a-dedicated-sql-pool-and-two-synapse-spark-pools-still-on-spark-3-4-plan-the-move)

### Q749. Dedicated pool to Fabric Warehouse cutover

> **Scenario.** An insurer moves a 40 TB Synapse dedicated SQL pool to Fabric Warehouse with the Migration Assistant. The first run fails on SQL sign-in service accounts, IDENTITY key columns, external tables and multi-statement table functions. How do you plan the fixes, the data copy and a switch that keeps 300 reports working?

> **The idea:** A migration tool translates definitions but can't keep every feature. Plan the gaps, the data copy and the switch separately.

#### Architectural answer

**1. Root cause / core challenge**

The Migration Assistant does the following:

- converts the schema (table and object definitions) from a DACPAC (a database package) or a live connection;
- lists what it could not convert under **Fix problems**, with main objects before the objects that depend on them;
- leaves the data copy to a **copy job**.

It is a translator, not something that makes old code work unchanged. All four failures are gaps in the docs.

| Failure | Why it breaks |
|---|---|
| SQL authentication | Microsoft Learn says to replace SQL-authenticated users with Microsoft Entra users, and `CREATE USER` is not supported. Every SQL-auth connection string fails. |
| IDENTITY | Supported, but **bigint only**, with no seed (start value) or increment. Values are unique but not in sequence. An `int IDENTITY(1,1)` definition fails. Loaders that compute `MAX(key)+1` or rely on order break. |
| External tables | Listed as currently unsupported. |
| Multi-statement TVFs | Listed as currently unsupported. |

(A TVF is a table-valued function: a function that returns a table. MSTVF means one with several statements.)

The real risk is the **chain of dependencies**. One unconverted MSTVF blocks every view built on it, and those views feed the reports.

**How to prove the scope:** count the dependent objects for each main object in Fix problems. List the semantic models (Power BI data models) that use the dedicated pool as a source. You point models at the new place, not reports.

**2. Production architectural fix**

1. **Identity first, because everything else depends on it.**
   - Link each SQL login to an Entra service principal or managed identity (app identities), and to Fabric workspace or item permissions.
   - Change the sign-in of ELT tools, gateways and semantic models to Entra. The pattern is the same as moving Azure SQL to Entra-only ([Q559](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access)).
   - Fix security objects before data arrives, so masked (hidden) columns are never exposed.
2. **Surrogate keys (system-made ID numbers): keep them, do not create new ones.**
   - Declare the keys as `bigint IDENTITY`.
   - Load history with `COPY INTO ... IDENTITY_INSERT = 'ON'`. Then existing links from fact tables stay valid, including special rows such as -1.
   - Then run `DBCC CHECKIDENT(..., RESEED)`, the only option Fabric supports.
   - Rewrite any `MAX(key)+1` logic.
3. **External tables.** Replace them with OneLake shortcuts (links) in a lakehouse, queried from the warehouse with three-part names across databases. Or load the data with `COPY INTO`.
4. **MSTVFs.** Where the logic works on whole sets of rows, rewrite them as inline TVFs or views. Where it works step by step, use a stored procedure that writes to a `#temp` table.
   - Also fix the type changes that Microsoft Learn lists:
     - `datetimeoffset` (store the time zone offset separately);
     - `nvarchar` to `varchar`;
     - `money` to `decimal(19,4)`;
     - `tinyint` to `smallint`.
5. **Copying 40 TB of data.** Microsoft Learn recommends CETAS (save query results to files) on the dedicated pool to Parquet in ADLS. Then use `COPY INTO` or a pipeline into the warehouse:
   - CETAS uses one concurrency slot per table. So you do not need to scale to DWU6000 for split pipeline reads.
   - Parquet loads about 2.5 times faster than text.
   - Load lookup tables (dimensions) first, then fact tables by month in parallel.
6. **Run both in parallel.** Run the data jobs into both warehouses daily for a few weeks (illustrative). Compare each table every night: row counts, totals of key values per partition, and a hash of the business keys.
7. **Switch one semantic model at a time, in waves.**
   - Make server and database a setting in each model, then change the setting.
   - Keep each model's storage mode. Direct Lake is a separate change for later.
   - Pause the dedicated pool after approval, and keep it for going back during one month-end close.

```mermaid
flowchart LR
  A["Assistant:<br/>schema and Fix problems"] --> B["Entra principals<br/>replace SQL logins"]
  B --> C["Keys as bigint IDENTITY,<br/>MSTVFs rewritten"]
  C --> D["CETAS to ADLS Parquet"]
  D --> E["COPY INTO with<br/>IDENTITY_INSERT, reseed"]
  E --> F["Dual ELT and<br/>nightly reconciliation"]
  F --> G{"Counts and<br/>sums match?"}
  G -->|"Yes"| H["Repoint semantic<br/>models in waves"]
  G -->|"No"| F
  H --> I["Pause dedicated pool,<br/>keep as rollback"]
```

```sql
-- Shape only — check the current docs. Run in the Fabric warehouse.
COPY INTO dbo.DimPolicy (PolicyKey, PolicyNumber, ProductCode, ValidFrom)
FROM 'https://migr.blob.core.windows.net/extract/DimPolicy/*.parquet'
WITH (FILE_TYPE = 'PARQUET', IDENTITY_INSERT = 'ON');
DBCC CHECKIDENT ('dbo.DimPolicy', RESEED);
```

**3. Key trade-offs**

- **Keeping keys or making new ones.** Keeping them leaves every link between facts and reports correct. New keys are cleaner, but force you to rewrite every fact table.
- **CETAS plus COPY INTO, or the assistant's copy job.** CETAS is faster and puts less load on the old pool at 40 TB. The copy job is simpler for lookup tables.
- **Running both** doubles the data job compute for weeks. But it is the only real proof for 300 reports.
- **Move as-is first.** Replacing external tables with shortcuts is the one redesign worth doing during the move.

#### Follow-up question and quick answer

> **Follow-up:** The new IDENTITY values have gaps. A report counts policies using the "highest key", so it is now wrong. Who must fix it?
>
> **Quick answer:** The report's. Surrogate keys have no meaning. Fabric promises they are unique, not in order or without gaps. Count rows, or use a business sequence column. Before the switch, search the semantic models and SQL for `MAX(` on key columns.

> 🔗 **Go deeper:** [Fabric Warehouse vs Fabric Lakehouse](#de-warehouse-showdown/h-fabric-warehouse-vs-fabric-lakehouse) · [Fabric capacity, bursting, smoothing and throttling](#de-warehouse-showdown/h-fabric-capacity-f-skus-bursting-smoothing-and-throttling) · [Idempotency](#de-elt-medallion/h-idempotency-the-property-that-makes-retries-boring)

### Q750. Choosing the 2027 warehouse for an airline

> **Scenario.** A European airline's data team of 25 must choose its 2027 warehouse. It can stay on Synapse dedicated pools or move to Fabric Warehouse. Or it can move all to Snowflake on Azure, which finance already uses. Compare capacity and cost, open table formats, Entra identity, skills and Synapse's frozen roadmap. Which do you advise, and what would change your mind?

> **The idea:** The best platform is one your team can run well. Compare cost, skills and product direction, and say what would change your answer.

#### Architectural answer

**1. Root cause / core challenge**

The real question is not which engine is fastest. It is **how many platforms 25 people can run well**, and which product plan they are betting on.

First, correct an assumption. Microsoft Learn does not use the word "frozen" for dedicated pools. What it does say:

- No retirement of Synapse has been announced.
- The dedicated and serverless pool pages now start with a tip that Fabric Data Warehouse is where the "new features" are. They offer a Migration Assistant to "upgrade".
- The newest Synapse Spark runtime is 3.5.

Treat Synapse as supported but no longer improved much. If you stay, you move later, on Microsoft's timing instead of yours.

| Dimension | Synapse dedicated | Fabric Warehouse | Snowflake on Azure |
|---|---|---|---|
| Cost model | You pay for set DWUs. Pausing stops compute | F capacity in CUs (capacity units), billed per second with a 1-minute minimum. Warehouse work counts as background and is spread over 24 hours. Slowing steps (throttling) apply when overloaded. | Warehouses billed per second, at least 60 seconds per resume. Credits double with each size step. Some serverless features billed separately |
| Open format | Its own columnstore | Delta Parquet in OneLake, with virtual Iceberg v2 metadata | Iceberg v1 to v3. The Horizon Iceberg REST API reads v2 and v3 and writes v3 for Snowflake-managed tables, on Azure. |
| Identity | Entra or SQL auth | Entra only | SAML SSO, SCIM from Entra, External OAuth with Entra (`upn` to `login_name`), Power BI SSO |
| Skills fit | Today's T-SQL | T-SQL. Migration Assistant | New SQL dialect. Procedures rewritten |

**How to decide with evidence, not slides:**

- A two-week trial of the three heaviest jobs, such as the load-factor table (share of seats filled) and the operations dashboard (illustrative). Measure throttling in the Fabric metrics app and credits per run in Snowflake.
- A Migration Assistant run against the dedicated pool to see how long the Fix problems list is.

**2. Production architectural fix**

My advice: **move the Synapse estate to Fabric Warehouse, keep finance on Snowflake, and join them through open tables, not copies.** Do not plan to stay on Synapse in 2027.

1. **Why Fabric for the main estate.**
   - It keeps T-SQL skills and Entra-only security.
   - It puts the warehouse and Power BI on one capacity.
   - The Migration Assistant makes the move shorter.
2. **Why not move everything to Snowflake.**
   - Every dedicated pool procedure must be rewritten.
   - Power BI still needs its own capacity, so you pay twice.
3. **Share the same data instead of copying it.**
   - Snowflake writes finance's shared tables as Iceberg into OneLake, or Fabric uses shortcuts to Snowflake's Iceberg tables.
   - Snowflake can read Fabric's Delta tables as Iceberg.
   - One owner of the rules per table, and one writing engine per table.
4. **Manage running cost in code.**
   - Use separate Fabric capacities for reporting and engineering, so a heavy load cannot slow the 08:00 operations dashboard.
   - Use Snowflake resource monitors and budgets for finance.
5. **Safety rules.**
   - Stop new Synapse development from Q1 2027 (illustrative), and review the decision after 12 months.

**What would change my mind:**

- **Most joins cross business areas.** If finance's Snowflake data becomes the main centre and most new work joins to it, move everything to Snowflake. One platform is better than linking two.
- **Private links are required.** OneLake's Iceberg layer is not supported for tenants or workspaces with private links. If the airline's security rules require them, sharing without copies fails.
- **Workloads come in bursts.** If they are bursty and hard to predict, and throttling or idle capacity costs more than per-second warehouses, Snowflake's model fits better.
- **Iceberg v3 types matter.** OneLake's layer drops v3 types such as `variant`. If you depend on them, Snowflake is better for those tables.

**3. Key trade-offs**

- **Two platforms** mean double work for governance, cost management and on-call. That is acceptable only with clear table ownership and no nightly copies.
- **Fabric capacity** is simple to budget, but it is shared. One runaway job affects everyone on that capacity.
- **Snowflake** gives each warehouse its own compute, but costs a second identity setup and a second bill.
- **Staying on Synapse** is the cheapest choice in 2027 and the most expensive one later.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks for a single cost comparison. How do you make it fair?
>
> **Quick answer:** Price the same three jobs with the same data freshness and number of users at once. Include Power BI capacity on the Snowflake side, and serverless or background features on both. Add the cost of moving as a one-off. Compare monthly totals and 95th-percentile query times, not list prices per unit.

> 🔗 **Go deeper:** [The decision matrix](#de-warehouse-showdown/h-the-decision-matrix) · [Running platforms together](#de-warehouse-showdown/h-running-platforms-together-iceberg-uniform-and-catalogs) · [FinOps per platform](#de-warehouse-showdown/h-finops-per-platform-without-prices)


> **Module 15 is complete, and with it Index Part 3.** The answers continue in [Module 16 answers · Vector Databases and Hybrid Search](#sa-m16).

## Summary

- Add clusters for more users, and change size or query design for one slow query.
- Set real limits on spend, and watch serverless features separately.
- Old versions and clones keep storage and personal data longer than you expect.
- Pipelines need saved positions, replay rules and checks for missing files.
- Security rules must hold on every route to the data, including direct file access.

## Next steps

- [Module 16 answers](#sa-m16)
- [Module 14 answers](#sa-m14)

## Sources

- [Snowflake: Overview of warehouses](https://docs.snowflake.com/en/user-guide/warehouses-overview)
- [Snowflake: Multi-cluster warehouses](https://docs.snowflake.com/en/user-guide/warehouses-multicluster)
- [Snowflake: Warehouse considerations](https://docs.snowflake.com/en/user-guide/warehouses-considerations)
- [Snowflake: Optimizing the warehouse cache](https://docs.snowflake.com/en/user-guide/performance-query-warehouse-cache)
- [Snowflake: Using persisted query results](https://docs.snowflake.com/en/user-guide/querying-persisted-results)
- [Snowflake: Understanding compute cost](https://docs.snowflake.com/en/user-guide/cost-understanding-compute)
- [Snowflake: Monitor query activity and the query profile](https://docs.snowflake.com/en/user-guide/ui-snowsight-activity)
- [Snowflake: GET_QUERY_OPERATOR_STATS](https://docs.snowflake.com/en/sql-reference/functions/get_query_operator_stats)
- [Snowflake: QUERY_HISTORY view](https://docs.snowflake.com/en/sql-reference/account-usage/query_history)
- [Snowflake: QUERY_ATTRIBUTION_HISTORY view](https://docs.snowflake.com/en/sql-reference/account-usage/query_attribution_history)
- [Snowflake: WAREHOUSE_LOAD_HISTORY view](https://docs.snowflake.com/en/sql-reference/account-usage/warehouse_load_history)
- [Snowflake: WAREHOUSE_EVENTS_HISTORY view](https://docs.snowflake.com/en/sql-reference/account-usage/warehouse_events_history)
- [Snowflake: Parameters (MAX_CONCURRENCY_LEVEL, statement timeouts)](https://docs.snowflake.com/en/sql-reference/parameters)
- [Snowflake: CREATE WAREHOUSE](https://docs.snowflake.com/en/sql-reference/sql/create-warehouse)
- [Snowflake: Snowpark-optimized warehouses](https://docs.snowflake.com/en/user-guide/warehouses-snowpark-optimized)
- [Snowflake: Gen2 standard warehouses](https://docs.snowflake.com/en/user-guide/warehouses-gen2)
- [Snowflake: Adaptive Compute](https://docs.snowflake.com/en/user-guide/warehouses-adaptive)
- [Snowflake release note: Adaptive Compute GA (16 Jun 2026)](https://docs.snowflake.com/en/release-notes/2026/other/2026-06-16-adaptive-compute-ga)
- [Snowflake release note: Interactive tables and warehouses GA (11 Dec 2025)](https://docs.snowflake.com/en/release-notes/2025/other/2025-12-11-interactive-tables-ga)
- [Snowflake: Cloud availability for interactive analytics](https://docs.snowflake.com/en/user-guide/interactive-cloud-availability)
- [Snowflake: Working with resource monitors](https://docs.snowflake.com/en/user-guide/resource-monitors)
- [Snowflake: Monitor credit usage with budgets](https://docs.snowflake.com/en/user-guide/budgets)
- [Snowflake: Custom actions for budgets](https://docs.snowflake.com/en/user-guide/budgets/custom-actions)
- [Snowflake: Hybrid tables](https://docs.snowflake.com/en/user-guide/tables-hybrid)
- [Snowflake: Interactive tables and interactive warehouses](https://docs.snowflake.com/en/user-guide/interactive)
- [Snowflake: Snowpipe costs](https://docs.snowflake.com/en/user-guide/data-load-snowpipe-billing)
- [Snowflake: METERING_HISTORY view](https://docs.snowflake.com/en/sql-reference/account-usage/metering_history)
- [Snowflake: SEARCH_OPTIMIZATION_HISTORY view](https://docs.snowflake.com/en/sql-reference/account-usage/search_optimization_history)
- [Snowflake: Search optimization cost estimation](https://docs.snowflake.com/en/user-guide/search-optimization/cost-estimation)
- [Snowflake: Alerts and notifications](https://docs.snowflake.com/en/user-guide/alerts)
- [Snowflake: Query acceleration service](https://docs.snowflake.com/en/user-guide/query-acceleration-service)
- [Snowflake: Clustering keys and clustered tables](https://docs.snowflake.com/en/user-guide/tables-clustering-keys)
- [Snowflake: Micro-partitions and data clustering](https://docs.snowflake.com/en/user-guide/tables-clustering-micropartitions)
- [Snowflake: Automatic Clustering (Optima and Classic)](https://docs.snowflake.com/en/user-guide/tables-auto-reclustering)
- [Snowflake: Snowflake Optima](https://docs.snowflake.com/en/user-guide/snowflake-optima)
- [Snowflake: SYSTEM$CLUSTERING_INFORMATION](https://docs.snowflake.com/en/sql-reference/functions/system_clustering_information)
- [Snowflake: New features (Optima automatic key selection GA, 4 Dec 2026)](https://docs.snowflake.com/en/release-notes/new-features)
- [Snowflake: Understanding and using Time Travel](https://docs.snowflake.com/en/user-guide/data-time-travel)
- [Snowflake: Understanding and viewing Fail-safe](https://docs.snowflake.com/en/user-guide/data-failsafe)
- [Snowflake: Data storage considerations (CDP, high-churn tables, clones)](https://docs.snowflake.com/en/user-guide/tables-storage-considerations)
- [Snowflake: All release notes (Optima automatic key selection GA, 4 Dec 2026)](https://docs.snowflake.com/en/release-notes/all-release-notes)
- [Snowflake: Search optimization service](https://docs.snowflake.com/en/user-guide/search-optimization-service)
- [Snowflake: Enabling search optimization](https://docs.snowflake.com/en/user-guide/search-optimization/enabling)
- [Snowflake: Queries that benefit from search optimization](https://docs.snowflake.com/en/user-guide/search-optimization/queries-that-benefit)
- [Snowflake: SYSTEM$ESTIMATE_SEARCH_OPTIMIZATION_COSTS](https://docs.snowflake.com/en/sql-reference/functions/system_estimate_search_optimization_costs)
- [Snowflake: Working with materialized views](https://docs.snowflake.com/en/user-guide/views-materialized)
- [Snowflake: Temporary and transient tables](https://docs.snowflake.com/en/user-guide/tables-temp-transient)
- [Snowflake: CREATE TABLE (OR REPLACE, COPY GRANTS)](https://docs.snowflake.com/en/sql-reference/sql/create-table)
- [Snowflake: ALTER TABLE (SWAP WITH, RECLUSTER, retention)](https://docs.snowflake.com/en/sql-reference/sql/alter-table)
- [Snowflake: TABLE_STORAGE_METRICS view](https://docs.snowflake.com/en/sql-reference/account-usage/table_storage_metrics)
- [Snowflake: Introduction to streams](https://docs.snowflake.com/en/user-guide/streams-intro)
- [Snowflake: Cloning considerations](https://docs.snowflake.com/en/user-guide/object-clone)
- [Snowflake: AT | BEFORE](https://docs.snowflake.com/en/sql-reference/constructs/at-before)
- [Snowflake: CHANGES clause](https://docs.snowflake.com/en/sql-reference/constructs/changes)
- [Snowflake: Backups for disaster recovery and immutable storage](https://docs.snowflake.com/en/user-guide/backups)
- [Snowflake: WORM backups GA (10 Dec 2025)](https://docs.snowflake.com/en/release-notes/2025/other/2025-12-10-worm-backups)
- [Snowflake: TABLE_STORAGE_METRICS (Information Schema)](https://docs.snowflake.com/en/sql-reference/info-schema/table_storage_metrics)
- [Snowflake: CREATE … CLONE](https://docs.snowflake.com/en/sql-reference/sql/create-clone)
- [Snowflake: Advanced column-level security topics (CURRENT_ROLE, IS_ROLE_IN_SESSION, INVOKER_ROLE)](https://docs.snowflake.com/en/user-guide/security-column-advanced)
- [Snowflake: IS_ROLE_IN_SESSION](https://docs.snowflake.com/en/sql-reference/functions/is_role_in_session)
- [Snowflake: IS_DATABASE_ROLE_IN_SESSION](https://docs.snowflake.com/en/sql-reference/functions/is_database_role_in_session)
- [Snowflake: Access control overview (secondary roles)](https://docs.snowflake.com/en/user-guide/security-access-control-overview)
- [Snowflake: Access control considerations (cloning and privileges)](https://docs.snowflake.com/en/user-guide/security-access-control-considerations)
- [Snowflake BCR-1692: DEFAULT_SECONDARY_ROLES default changed to ALL](https://docs.snowflake.com/en/release-notes/bcr-bundles/2024_08/bcr-1692)
- [Snowflake: Synthetic data generation](https://docs.snowflake.com/en/user-guide/synthetic-data)
- [Snowflake: ALTER SCHEMA (SWAP WITH)](https://docs.snowflake.com/en/sql-reference/sql/alter-schema)
- [Snowflake: CREATE STREAM (SHOW_INITIAL_ROWS, AT/BEFORE)](https://docs.snowflake.com/en/sql-reference/sql/create-stream)
- [Snowflake: Automating Snowpipe for Azure](https://docs.snowflake.com/en/user-guide/data-load-snowpipe-auto-azure)
- [Snowflake: Managing Snowpipe (REFRESH, files older than 7 days)](https://docs.snowflake.com/en/user-guide/data-load-snowpipe-manage)
- [Snowflake: Snowpipe overview](https://docs.snowflake.com/en/user-guide/data-load-snowpipe-intro)
- [Snowflake: COPY_HISTORY table function](https://docs.snowflake.com/en/sql-reference/functions/copy_history)
- [Snowflake: COPY_HISTORY (Account Usage)](https://docs.snowflake.com/en/sql-reference/account-usage/copy_history)
- [Snowflake release note: Snowpipe simplified pricing (Dec 8, 2025)](https://docs.snowflake.com/en/release-notes/2025/other/2025-12-08-snowpipe-simplified-pricing)
- [Snowflake: PIPE_USAGE_HISTORY (Account Usage)](https://docs.snowflake.com/en/sql-reference/account-usage/pipe_usage_history)
- [Snowflake: Preparing data files (file sizing)](https://docs.snowflake.com/en/user-guide/data-load-considerations-prepare)
- [Snowflake: Snowpipe Streaming high-performance costs](https://docs.snowflake.com/en/user-guide/snowpipe-streaming/snowpipe-streaming-high-performance-cost)
- [Snowflake release note: Snowpipe Streaming high-performance on Azure GA (Nov 5, 2025)](https://docs.snowflake.com/en/release-notes/2025/other/2025-11-05-snowpipe-streaming-azure-ga)
- [Microsoft Learn: Event Grid delivery and retry](https://learn.microsoft.com/en-us/azure/event-grid/delivery-and-retry)
- [Microsoft Learn: Reacting to Blob storage events](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-blob-event-overview)
- [Microsoft Learn: Azure Storage blob inventory](https://learn.microsoft.com/en-us/azure/storage/blobs/blob-inventory)
- [Microsoft Learn: Event Hubs Capture overview](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-capture-overview)
- [Bulk load considerations: 64-day load metadata](https://docs.snowflake.com/en/user-guide/data-load-considerations-load)
- [COPY INTO table: FORCE, LOAD_UNCERTAIN_FILES, ON_ERROR](https://docs.snowflake.com/en/sql-reference/sql/copy-into-table)
- [Querying metadata for staged files](https://docs.snowflake.com/en/user-guide/querying-metadata)
- [Snowpipe Streaming high-performance architecture GA (Sep 2025)](https://docs.snowflake.com/en/release-notes/2025/other/2025-09-23-snowpipe-streaming-high-performance-architecture)
- [Default pipe for Snowpipe Streaming (Dec 2025)](https://docs.snowflake.com/en/release-notes/2025/other/2025-12-11-default-pipe)
- [Snowpipe Streaming high-performance overview](https://docs.snowflake.com/en/user-guide/snowpipe-streaming/snowpipe-streaming-high-performance-overview)
- [Comparison between Named Channel and classic SDKs](https://docs.snowflake.com/en/user-guide/snowpipe-streaming/snowpipe-streaming-high-performance-comparison)
- [Named Channels and exactly-once delivery](https://docs.snowflake.com/en/user-guide/snowpipe-streaming/snowpipe-streaming-channels)
- [Best practices for Snowpipe Streaming high-performance](https://docs.snowflake.com/en/user-guide/snowpipe-streaming/snowpipe-streaming-high-performance-best-practices)
- [Planned deprecation of Snowpipe Streaming classic](https://docs.snowflake.com/en/user-guide/snowpipe-streaming/snowpipe-streaming-classic-deprecation)
- [CREATE PIPE (streaming pipes, CLUSTER_AT_INGEST_TIME)](https://docs.snowflake.com/en/sql-reference/sql/create-pipe)
- [Snowflake Connector for Kafka](https://docs.snowflake.com/en/user-guide/kafka-connector/index)
- [Kafka connector v4 GA (Apr 2026)](https://docs.snowflake.com/en/release-notes/2026/other/2026-04-20-kafka-connector-v4-ga)
- [Migrate from Kafka connector v3 to v4](https://docs.snowflake.com/en/user-guide/kafka-connector/migrate-v3-to-v4)
- [Kafka connector install and buffer settings](https://docs.snowflake.com/en/user-guide/kafka-connector-install)
- [Managing streams: stale_after, keeping streams fresh](https://docs.snowflake.com/en/user-guide/streams-manage)
- [SYSTEM$STREAM_HAS_DATA](https://docs.snowflake.com/en/sql-reference/functions/system_stream_has_data)
- [Transactions](https://docs.snowflake.com/en/sql-reference/transactions)
- [Snowflake Scripting blocks](https://docs.snowflake.com/en/developer-guide/snowflake-scripting/blocks)
- [INSERT (multi-table)](https://docs.snowflake.com/en/sql-reference/sql/insert-multi-table)
- [EventProcessorClientBuilder (Java)](https://learn.microsoft.com/en-us/java/api/com.azure.messaging.eventhubs.eventprocessorclientbuilder?view=azure-java-stable)
- [EventPosition (Java)](https://learn.microsoft.com/en-us/java/api/com.azure.messaging.eventhubs.models.eventposition?view=azure-java-stable)
- [Snowflake: task graphs (overlap policy, finaliser, retries)](https://docs.snowflake.com/en/user-guide/tasks-graphs)
- [Snowflake: introduction to tasks (serverless, overlap, timeouts)](https://docs.snowflake.com/en/user-guide/tasks-intro)
- [Snowflake: CREATE TASK reference](https://docs.snowflake.com/en/sql-reference/sql/create-task)
- [Snowflake: triggered tasks](https://docs.snowflake.com/en/user-guide/tasks-triggered)
- [Snowflake release notes 8.27: triggered tasks GA](https://docs.snowflake.com/en/release-notes/2024/8_27)
- [Snowflake release notes 9.2: serverless triggered tasks](https://docs.snowflake.com/en/release-notes/2025/9_02)
- [Snowflake: dynamic tables supported queries for incremental refresh](https://docs.snowflake.com/en/user-guide/dynamic-tables-supported-queries)
- [Snowflake: dynamic table refresh modes](https://docs.snowflake.com/en/user-guide/dynamic-tables-refresh)
- [Snowflake: dynamic table target lag](https://docs.snowflake.com/en/user-guide/dynamic-tables-target-lag)
- [Snowflake: monitor dynamic tables](https://docs.snowflake.com/en/user-guide/dynamic-tables-monitor)
- [Snowflake: DYNAMIC_TABLE_REFRESH_HISTORY function](https://docs.snowflake.com/en/sql-reference/functions/dynamic_table_refresh_history)
- [Snowflake: dynamic table costs](https://docs.snowflake.com/en/user-guide/dynamic-tables-cost)
- [Snowflake: frozen regions and backfill](https://docs.snowflake.com/en/user-guide/dynamic-tables-performance-optimize-immutability)
- [Snowflake release note: adaptive refresh mode GA (2026-07-30)](https://docs.snowflake.com/en/release-notes/2026/other/2026-07-30-dynamic-tables-adaptive-refresh-mode-ga)
- [Snowflake release note: AUTO resolves to ADAPTIVE (2026-11-20)](https://docs.snowflake.com/en/release-notes/2026/other/2026-11-20-dynamic-tables-auto-resolves-to-adaptive)
- [Snowflake release note: immutability constraints renamed to frozen regions](https://docs.snowflake.com/en/release-notes/2026/other/2026-05-28-dynamic-tables-frozen-regions-rename)
- [Snowflake: Azure Private Link](https://docs.snowflake.com/en/user-guide/privatelink-azure)
- [Snowflake: Azure private endpoints for internal stages](https://docs.snowflake.com/en/user-guide/private-internal-stages-azure)
- [Snowflake: SYSTEM$GET_PRIVATELINK_CONFIG](https://docs.snowflake.com/en/sql-reference/functions/system_get_privatelink_config)
- [Snowflake: SYSTEM$ALLOWLIST_PRIVATELINK](https://docs.snowflake.com/en/sql-reference/functions/system_allowlist_privatelink)
- [Snowflake: common client connectivity issues (large results and STAGE endpoints)](https://docs.snowflake.com/en/user-guide/client-connectivity-troubleshooting/common-issues)
- [Snowflake: network rules](https://docs.snowflake.com/en/user-guide/network-rules)
- [Snowflake: getting started with Snowsight (private connectivity sign-in)](https://docs.snowflake.com/en/user-guide/ui-snowsight-gs)
- [Snowflake: SAML2 security integration (issuer and ACS URLs)](https://docs.snowflake.com/en/user-guide/admin-security-fed-auth-security-integration)
- [Snowflake: federated authentication overview (SSO with private connectivity)](https://docs.snowflake.com/en/user-guide/admin-security-fed-auth-overview)
- [Snowflake: enforcement of privatelink-only access](https://docs.snowflake.com/en/user-guide/security-disable-public-access-privatelink)
- [Snowflake: network policies](https://docs.snowflake.com/en/user-guide/network-policies)
- [Snowflake: configure an Azure container for loading (storage integration)](https://docs.snowflake.com/en/user-guide/data-load-azure-config)
- [Snowflake: allow the VNet subnet IDs](https://docs.snowflake.com/en/user-guide/data-load-azure-allow)
- [Snowflake: SYSTEM$GET_SNOWFLAKE_PLATFORM_INFO](https://docs.snowflake.com/en/sql-reference/functions/system_get_snowflake_platform_info)
- [Snowflake: private connectivity to external stages and Snowpipe automation on Azure](https://docs.snowflake.com/en/user-guide/data-load-azure-private)
- [Snowflake: private connectivity for outbound network traffic (limits, billing)](https://docs.snowflake.com/en/user-guide/private-connectivity-outbound)
- [Snowflake release notes 9.1: Azure Private Link for external stages, Snowpipe, external volumes GA](https://docs.snowflake.com/en/release-notes/2025/9_01)
- [Microsoft Learn: Azure Storage firewall rules and network access](https://learn.microsoft.com/en-us/azure/storage/common/storage-network-security)
- [Microsoft Learn: set the default public network access rule](https://learn.microsoft.com/en-us/azure/storage/common/storage-network-security-set-default-access)
- [Microsoft Learn: StorageBlobLogs table reference](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/storagebloblogs)
- [Snowflake: SCIM with Microsoft Entra ID](https://docs.snowflake.com/en/user-guide/scim-azure)
- [Snowflake: SCIM overview](https://docs.snowflake.com/en/user-guide/scim-intro)
- [Snowflake: SCIM user API reference (active maps to DISABLED)](https://docs.snowflake.com/en/user-guide/scim-user-api-reference)
- [Snowflake: SYSTEM$GENERATE_SCIM_ACCESS_TOKEN (six-month token)](https://docs.snowflake.com/en/sql-reference/functions/system_generate_scim_access_token)
- [Snowflake: planning for the deprecation of single-factor password sign-ins](https://docs.snowflake.com/en/user-guide/security-mfa-rollout)
- [Snowflake: authentication policies](https://docs.snowflake.com/en/user-guide/authentication-policies)
- [Snowflake: LOGIN_HISTORY view](https://docs.snowflake.com/en/sql-reference/account-usage/login_history)
- [Snowflake: USERS view](https://docs.snowflake.com/en/sql-reference/account-usage/users)
- [Snowflake: GRANTS_TO_USERS view](https://docs.snowflake.com/en/sql-reference/account-usage/grants_to_users)
- [Microsoft Learn: how Entra application provisioning works](https://learn.microsoft.com/en-us/entra/identity/app-provisioning/how-provisioning-works)
- [Microsoft Learn: connect to Snowflake with Power BI (SSO)](https://learn.microsoft.com/en-us/power-bi/connect-data/service-connect-snowflake)
- [Microsoft Learn: Power Query Snowflake connector](https://learn.microsoft.com/en-us/power-query/connectors/snowflake)
- [Microsoft Learn: single sign-on for data gateways (Entra SSO is DirectQuery only)](https://learn.microsoft.com/en-us/power-bi/connect-data/service-gateway-sso-overview)
- [Snowflake: Power BI SSO to Snowflake](https://docs.snowflake.com/en/user-guide/oauth-powerbi)
- [Snowflake: External OAuth with Microsoft Entra ID](https://docs.snowflake.com/en/user-guide/oauth-azure)
- [Snowflake: CREATE SECURITY INTEGRATION (External OAuth)](https://docs.snowflake.com/en/sql-reference/sql/create-security-integration-oauth-external)
- [Snowflake: key-pair authentication and rotation](https://docs.snowflake.com/en/user-guide/key-pair-auth)
- [Snowflake: workload identity federation](https://docs.snowflake.com/en/user-guide/workload-identity-federation)
- [Snowflake release note: workload identity federation GA (2025-08-14)](https://docs.snowflake.com/en/release-notes/2025/other/2025-08-14-wif)
- [Snowflake: About Secure Data Sharing](https://docs.snowflake.com/en/user-guide/data-sharing-intro)
- [Snowflake: Cross-Cloud Auto-Fulfillment](https://docs.snowflake.com/en/collaboration/provider-listings-auto-fulfillment)
- [Snowflake: Auto-fulfillment costs](https://docs.snowflake.com/en/collaboration/provider-understand-cost-auto-fulfillment)
- [Snowflake: Share data across regions and cloud platforms](https://docs.snowflake.com/en/user-guide/secure-data-sharing-across-regions-platforms)
- [Snowflake: Manage reader accounts](https://docs.snowflake.com/en/user-guide/data-sharing-reader-create)
- [Snowflake: Data sharing provider tasks (database roles, removing accounts, secure objects)](https://docs.snowflake.com/en/user-guide/data-sharing-provider)
- [Snowflake: Use secure views to control access to shared data](https://docs.snowflake.com/en/user-guide/data-sharing-secure-views)
- [Snowflake: Row access policies and data sharing](https://docs.snowflake.com/en/user-guide/security-row-intro)
- [Snowflake: Consume imported data](https://docs.snowflake.com/en/user-guide/data-share-consumers)
- [Snowflake: LISTING_ACCESS_HISTORY view](https://docs.snowflake.com/en/sql-reference/data-sharing-usage/listing-access-history)
- [Snowflake: DATA_SHARING_USAGE schema](https://docs.snowflake.com/en/sql-reference/data-sharing-usage)
- [Snowflake release note: LISTING_ACCESS_HISTORY improvements GA, 2026-10-12](https://docs.snowflake.com/release-notes/2026/other/2026-10-12-listing-access-history-improvements-ga)
- [Snowflake release note: Iceberg v3 GA, 2026-05-07](https://docs.snowflake.com/en/release-notes/2026/other/2026-05-07-iceberg-v3-ga)
- [Snowflake release note: external-engine writes through Horizon GA, 2026-05-26](https://docs.snowflake.com/en/release-notes/2026/other/2026-05-26-tables-iceberg-query-using-external-query-engine-snowflake-horizon-writes-ga)
- [Snowflake: Access Iceberg tables with an external engine through Horizon Catalog](https://docs.snowflake.com/en/user-guide/tables-iceberg-access-using-external-query-engine-snowflake-horizon)
- [Snowflake: Enforce data protection policies from external query engines](https://docs.snowflake.com/en/user-guide/tables-iceberg-query-using-external-query-engine-snowflake-horizon-enforce-access-policies)
- [Snowflake: Enforce policies using the Scan Plan API](https://docs.snowflake.com/en/user-guide/tables-iceberg-enforce-access-policies-scan-plan-api)
- [Snowflake release note: Scan Plan API public preview, 2026-09-10](https://docs.snowflake.com/en/release-notes/2026/other/2026-09-10-iceberg-scan-plan-api-public-preview)
- [Snowflake: Snowflake storage for Iceberg tables](https://docs.snowflake.com/en/user-guide/tables-iceberg-storage)
- [Snowflake release note: Snowflake storage for Iceberg GA, 2026-06-01](https://docs.snowflake.com/release-notes/2026/other/2026-06-01-iceberg-snowflake-storage-ga)
- [Snowflake: Catalog-linked databases](https://docs.snowflake.com/en/user-guide/tables-iceberg-catalog-linked-database)
- [Snowflake release note: externally managed writes and catalog-linked databases GA, 2025-10-17](https://docs.snowflake.com/en/release-notes/2025/other/2025-10-17-iceberg-external-writes-cld-ga)
- [Snowflake: Open Catalog overview (closed to first-time customers)](https://docs.snowflake.com/en/user-guide/opencatalog/overview)
- [Snowflake: Open Catalog release notes](https://docs.snowflake.com/en/user-guide/opencatalog/release-notes)
- [Microsoft Learn: Access Azure Databricks tables from Apache Iceberg clients](https://learn.microsoft.com/en-us/azure/databricks/external-access/iceberg)
- [Microsoft Learn: Use Snowflake with Iceberg tables in OneLake](https://learn.microsoft.com/en-us/fabric/onelake/onelake-iceberg-snowflake)
- [Microsoft Learn: Prevent authorization with Shared Key](https://learn.microsoft.com/en-us/azure/storage/common/shared-key-authorization-prevent)
- [Snowflake release note: Snowflake–Fabric bidirectional Iceberg access GA, 2026-01-30](https://docs.snowflake.com/release-notes/2026/other/2026-01-30-iceberg-microsoft-fabric-bidirectional-data-access-ga)
- [Microsoft Learn: Use Iceberg tables with OneLake (virtualisation limits)](https://learn.microsoft.com/en-us/fabric/onelake/onelake-iceberg-tables)
- [Fabric mirroring of Snowflake](https://learn.microsoft.com/en-us/fabric/mirroring/snowflake)
- [Limitations of Fabric mirroring from Snowflake](https://learn.microsoft.com/en-us/fabric/mirroring/snowflake-limitations)
- [Fabric mirroring overview and cost](https://learn.microsoft.com/en-us/fabric/mirroring/overview)
- [Troubleshoot Fabric mirrored databases: capacity changes](https://learn.microsoft.com/en-us/fabric/mirroring/troubleshooting)
- [Fabric mirroring public REST API](https://learn.microsoft.com/en-us/fabric/mirroring/mirrored-database-rest-api)
- [Announcing GA of mirroring for Snowflake in Fabric](https://blog.fabric.microsoft.com/en/blog/announcing-the-general-availability-of-mirroring-for-snowflake-in-microsoft-fabric)
- [Write Iceberg tables from Snowflake to OneLake (Snowflake database item)](https://learn.microsoft.com/en-us/fabric/onelake/snowflake/create-snowflake-database-item)
- [Snowflake: catalog integration for OneLake REST](https://docs.snowflake.com/en/user-guide/tables-iceberg-configure-catalog-integration-rest-onelake)
- [Snowflake: Apache Iceberg tables](https://docs.snowflake.com/en/user-guide/tables-iceberg)
- [Direct Lake overview](https://learn.microsoft.com/en-us/fabric/fundamentals/direct-lake-overview)
- [Synapse: distributed tables design guidance](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/sql-data-warehouse-tables-distribute)
- [Synapse: memory and concurrency limits](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/memory-concurrency-limits)
- [Multi-column distribution for dedicated SQL pools is GA](https://techcommunity.microsoft.com/t5/azure-synapse-analytics-blog/multi-column-distribution-for-dedicated-sql-pools-is-now-ga/ba-p/3774529)
- [Synapse: indexing tables (columnstore quality)](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/sql-data-warehouse-tables-index)
- [Synapse: columnstore memory optimisations and trim reasons](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/sql-data-warehouse-memory-optimizations-for-columnstore-compression)
- [Columnstore indexes: data loading guidance](https://learn.microsoft.com/en-us/sql/relational-databases/indexes/columnstore-indexes-data-loading-guidance)
- [Synapse: workload isolation](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/sql-data-warehouse-workload-isolation)
- [Synapse: workload classification](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/sql-data-warehouse-workload-classification)
- [Synapse: workload importance](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/sql-data-warehouse-workload-importance)
- [CREATE WORKLOAD GROUP (Synapse)](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-workload-group-transact-sql?view=azure-sqldw-latest)
- [CREATE WORKLOAD CLASSIFIER](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-workload-classifier-transact-sql?view=azure-sqldw-latest)
- [Synapse: result set caching](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/performance-tuning-result-set-caching)
- [Serverless SQL: cost management and data processed](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql/data-processed)
- [Serverless SQL best practices](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql/best-practices-serverless-sql-pool)
- [Serverless SQL: views and partitioned views](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql/create-use-views)
- [Serverless SQL: statistics](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql/develop-tables-statistics)
- [Serverless SQL: OPENROWSET](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql/develop-openrowset)
- [Serverless SQL: access files on storage and permissions](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql/develop-storage-files-overview)
- [Serverless SQL: control storage account access](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql/develop-storage-files-storage-access-control)
- [Synapse workspace managed identity permissions](https://learn.microsoft.com/en-us/azure/synapse-analytics/security/how-to-grant-workspace-managed-identity-permissions)
- [Synapse Apache Spark version support](https://learn.microsoft.com/en-us/azure/synapse-analytics/spark/apache-spark-version-support)
- [Synapse Runtime for Apache Spark 3.5](https://learn.microsoft.com/en-us/azure/synapse-analytics/spark/apache-spark-35-runtime)
- [Fabric Apache Spark runtimes](https://learn.microsoft.com/en-us/fabric/data-engineering/runtime)
- [Fabric Runtime 2.0](https://learn.microsoft.com/en-us/fabric/data-engineering/runtime-2-0)
- [Migrate from Fabric Runtime 1.3 to 2.0](https://learn.microsoft.com/en-us/fabric/data-engineering/runtime-2-0-migration-guide)
- [Synapse to Fabric Spark Migration Assistant (preview)](https://learn.microsoft.com/en-us/fabric/data-engineering/synapse-to-fabric-spark-migration-assistant)
- [Migrate Synapse Spark workloads to Fabric](https://learn.microsoft.com/en-us/fabric/data-engineering/synapse-migration-spark-workloads)
- [Migration Assistant for Fabric Data Warehouse](https://learn.microsoft.com/en-us/fabric/data-warehouse/migration-assistant)
- [Synapse dedicated SQL pool to Fabric: migration methods](https://learn.microsoft.com/en-us/fabric/data-warehouse/migration-synapse-dedicated-sql-pool-methods)
- [Synapse dedicated SQL pool to Fabric: planning](https://learn.microsoft.com/en-us/fabric/data-warehouse/migration-synapse-dedicated-sql-pool-planning)
- [IDENTITY columns in Fabric Data Warehouse](https://learn.microsoft.com/en-us/fabric/data-warehouse/identity)
- [Migrate IDENTITY columns to Fabric Data Warehouse](https://learn.microsoft.com/en-us/fabric/data-warehouse/migrate-identity-columns)
- [T-SQL surface area in Fabric Data Warehouse](https://learn.microsoft.com/en-us/fabric/data-warehouse/tsql-surface-area)
- [What is Fabric Data Warehouse](https://learn.microsoft.com/en-us/fabric/data-warehouse/data-warehousing)
- [What is dedicated SQL pool (formerly SQL DW)](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/sql-data-warehouse-overview-what-is)
- [What's new in Azure Synapse Analytics](https://learn.microsoft.com/en-us/azure/synapse-analytics/whats-new)
- [Fabric licences and capacity](https://learn.microsoft.com/en-us/fabric/enterprise/licenses)
- [Fabric capacity throttling and smoothing](https://learn.microsoft.com/en-us/fabric/enterprise/throttling)
