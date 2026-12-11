---
title: Module 15 answers · Cloud Data Warehouses, Snowflake and Analytics (Q701–Q750)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full architectural answers to the Module 15 scenarios on Snowflake on Azure, Azure Synapse and Microsoft Fabric: virtual warehouses, concurrency and cost governance, micro-partitions, clustering, Time Travel and cloning, Snowpipe, streams, tasks and Dynamic Tables, Private Link, Entra identity and data sharing, Iceberg, Horizon Catalog and OneLake interop, and the move from Synapse to Fabric, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 15 of the [Solution Architect Interview Encyclopedia](#sa-index-3). The questions ask you to run an analytics platform where compute, storage and cost are separate dials: Snowflake virtual warehouses, concurrency and cost governance; micro-partitions, clustering, Time Travel and zero-copy cloning; Snowpipe, Snowpipe Streaming, streams, tasks and Dynamic Tables; Private Link, Entra identity and secure data sharing; Iceberg tables, Horizon Catalog and OneLake interop; and Azure Synapse dedicated and serverless pools and the move to Fabric.

**All 50 answers are here: Q701–Q750.** The titles are also listed in [Index Part 3](#sa-index-3/h-module-15-cloud-data-warehouses-snowflake-analytics-q701-q750). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming), [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency), [Module 10 answers](#sa-m10) (.NET web APIs and data access), [Module 11 answers](#sa-m11) (caching and distributed state), [Module 12 answers](#sa-m12) (Azure SQL and SQL Server), [Module 13 answers](#sa-m13) (PostgreSQL at scale) and [Module 14 answers](#sa-m14) (NoSQL and globally distributed databases).

Product behaviour, editions, limits, versions and support dates were checked against the Snowflake documentation and Microsoft Learn in December 2026, and the pages relied on are listed under Sources. Where a scenario assumes something the documentation does not confirm, the answer says so. Anything that could not be confirmed is marked "check the current docs", and SQL, C# or configuration snippets marked "shape only" show the idea rather than a tested script. No prices or credit rates are given. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Virtual warehouses, concurrency and cost governance (Q701–Q709)

### Q701. Remote spilling at month-end reconciliation

> **Scenario.** A UK retail bank's month-end reconciliation runs 3 hours on a Medium warehouse, and the query profile shows heavy spilling to remote storage. The team asks to raise the multi-cluster maximum from 2 to 4. Why will more clusters not help, and how do you choose between sizing up, rewriting the join and pre-aggregating?

#### Architectural answer

**1. Root cause / core challenge**

More clusters means more queries at once, not more memory for one query. Each extra cluster is another Medium. Snowflake's docs say multi-cluster warehouses are for concurrency and are "not as beneficial for improving the performance of slow-running queries". The reconciliation is one long query, or a few, and each runs on a single cluster. Clusters 3 and 4 would sit idle or never start.

The real symptom is the spill. When an operator's working set (a hash join's build side, a large GROUP BY, a sort) doesn't fit in memory, Snowflake spills to local disk, then to remote storage. The docs call the effect "profound", especially for remote disk.

Why is there so much intermediate data? In reconciliations it is usually one of three things:

- **An exploding join.** Ledger entries are matched to statement lines on account and date instead of a unique reference, so many-to-many rows multiply.
- **Late filtering.** The month, status and entity filters are applied after the join, or the join key is an expression that defeats pruning.
- **Wide rows.** `SELECT *` carries narratives and JSON through every operator.

How to prove it:

- In the query profile, find the operator with **Bytes spilled to remote storage**. Compare the Join operator's output rows with its input rows, and each TableScan's **Partitions scanned** with **Partitions total**.
- `GET_QUERY_OPERATOR_STATS` gives the same numbers in SQL for queries from the last 14 days.
- Check `QUEUED_OVERLOAD_TIME` in `QUERY_HISTORY`. If it is near zero, the job never waited for a cluster, and that settles the multi-cluster request with evidence.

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

1. **This month-end: size up for this job only.** Use a dedicated Large or X-Large warehouse that suspends when the job ends; a larger warehouse effectively adds memory and local disk. Credits double with each size step, so the run costs the same if runtime halves, and less if remote spill disappears and it falls further. Measure it.
2. **Durable fix: rewrite the join.**
   - Make the join key unique: de-duplicate statement lines, or aggregate one side to the join grain first.
   - Filter to the closing period and project only the columns you need before the join, so pruning works and rows stay narrow.
   - Use `UNION ALL` where duplicates are impossible.
   - If one step is still too big, **process data in smaller batches**, as the docs recommend, for example by account range or business date.
3. **Structural fix: pre-aggregate.** Maintain per-account daily totals incrementally, through a nightly MERGE or a dynamic table. Month-end then reconciles totals first, and only the accounts that break drill down to transaction level.
4. **Right-size again.** After the rewrite, step the warehouse down until spilling reappears, then go back up one step.
5. **Guardrail.** Alert on any `BYTES_SPILLED_TO_REMOTE_STORAGE` for this job's query tag, and leave the multi-cluster maximum at 2.

**Snowpark-optimised warehouses** give 16 times the memory per node by default, but they target memory-heavy Snowpark code such as ML training, UDFs and UDTFs; the docs warn that other workloads might not benefit. They fit only if the reconciliation is a Python procedure.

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
| Size up | Immediate, no code change | Hides a bad join, which comes back as volumes grow |
| Rewrite the join | Usually the largest gain | Needs regression tests on reconciliation results |
| Pre-aggregate | Month-end becomes small | A daily pipeline to own, and drift between totals and detail |

#### Follow-up question and quick answer

> **Follow-up:** After the fix, the job still spills a little to local storage. Do you keep sizing up?
>
> **Quick answer:** Not by default. Local spill is far cheaper than remote spill. If the job meets its deadline at a falling cost per run, accept it and track the trend; size up again only if remote spill returns or the deadline slips.

> 🔗 **Go deeper:** [Warehouse sizing, auto-suspend and multi-cluster policies](#de-warehouse-showdown/h-warehouse-sizing-auto-suspend-and-multi-cluster-policies) · [Diagnose and fix pruning](#de-warehouse-showdown/h-2-snowflake-diagnose-and-fix-pruning)

### Q702. Why a 4X-Large barely beat a Large

> **Scenario.** A media-streaming company moves its nightly transform from a Large to a 4X-Large warehouse expecting eight times the speed; runtime falls only from 40 to 31 minutes while credits per run nearly triple. What in the query profile explains the poor scaling, and how do you size warehouses per job not per team?

#### Architectural answer

**1. Root cause / core challenge**

Check the arithmetic first. Credits double with each size step, and Large to 4X-Large is four steps (X-Large, 2X-Large, 3X-Large, 4X-Large). That is 16 times the hourly rate, not eight. A 16-times-larger warehouse gave a 40 ÷ 31 ≈ 1.3× speed-up.

If the 4X-Large ran for all 31 minutes, credits per run would be 16 × 31 ÷ 40 ≈ 12.4 times the old figure, not "nearly triple". A threefold figure suggests only part of the run moved, or someone read per-query attribution, which excludes idle time. Settle it from `WAREHOUSE_METERING_HISTORY` first.

Why it doesn't scale: only the parallel part of a workload speeds up, as Amdahl's law says. The profile and query history usually show:

- **Many small statements.** A nightly transform is often hundreds of statements. The docs say "larger is not necessarily faster for small, basic queries". Compilation runs in cloud services and doesn't shrink as the warehouse grows.
- **Overheads that grow.** **Synchronization** and **Initialization** in the profile overview take a bigger share as more nodes coordinate.
- **Steps that do not split.** A global sort, a window without `PARTITION BY`, or a row-by-row UDF has a serial part that extra nodes can't help with. This is pattern reasoning, so confirm it per operator.
- **Skew.** One hot key, such as an "unknown title" ID, leaves most nodes waiting on a few. The profile doesn't give you a skew number, so count key frequencies.
- **A serial chain.** Step 7 waits for step 6, so the critical path, not total compute, sets the runtime. Meanwhile the 4X-Large bills for its idle capacity.

How to prove it: tag both runs, then compare `EXECUTION_TIME` per statement in `QUERY_HISTORY`, matched by `QUERY_PARAMETERIZED_HASH`. Statements whose speed-up is far below the compute ratio are the waste.

**2. Production architectural fix**

1. **Tonight:** go back to Large. It met the window at a fraction of the cost.
2. **Build a scaling table.** Replay the transform on a clone at two adjacent sizes and compute the speed-up per doubling for each heavy statement. A doubling only pays for itself if execution time halves. Only statements near 2× per step move up.
3. **Size per job, not per team.** Keep a few sized warehouses, for example `TRANSFORM_M` and `TRANSFORM_XL`, and have the orchestrator run `USE WAREHOUSE` per step. Or resize before the one heavy step: a resize doesn't affect running queries, the new resources serve only queued and new queries, and the added resources bill a one-minute minimum.
4. **Parallelise the DAG.** Run independent statements concurrently on one warehouse. A bigger warehouse earns its rate by running several statements at once, not by speeding up one small one.
5. **Fix what doesn't scale.** Add a partition clause to the global window, salt or pre-aggregate the hot key, and replace scalar UDFs with set-based SQL.
6. **Guardrail.** Track cost per run per job from `QUERY_ATTRIBUTION_HISTORY` by `QUERY_TAG` (it lags up to eight hours and excludes idle time). Require a scaling test before any size change.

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

- **Per-job warehouses** cut waste but add objects, grants and monitors to govern. Name them by size class.
- **Mid-job resizing** saves objects but is fragile if a step overruns while the warehouse is still large.
- **Gen2 standard warehouses** are the default for new standard warehouses where available. The docs cite faster DELETE, UPDATE, MERGE and table scans. Test them before you buy a bigger size.
- **Choose bigger anyway** when the window, not cost, is the constraint, and only for the statements your scaling table shows actually scale.

#### Follow-up question and quick answer

> **Follow-up:** Why not move to Adaptive warehouses so nobody picks sizes?
>
> **Quick answer:** Adaptive Compute is GA in select regions on AWS, Azure and GCP. Snowflake decides the resources for each query from a pool dedicated to your account, and bills per query. It needs Enterprise Edition, so check your Azure region and edition, then trial it on this transform against the scaling table. You still need per-job cost tracking to see whether it wins.

> 🔗 **Go deeper:** [Warehouse sizing, auto-suspend and multi-cluster policies](#de-warehouse-showdown/h-warehouse-sizing-auto-suspend-and-multi-cluster-policies) · [Compute cost levers](#de-quality-governance/h-compute-cost-levers)

### Q703. A 60-second auto-suspend for 300 analysts

> **Scenario.** An insurer cuts its BI warehouse's auto-suspend to 60 seconds to save idle credits. Dashboard p95 rises from 2 s to 14 s, yet the bill barely moves because 300 analysts query every few minutes. Explain how suspend, resume billing and the warehouse cache interact here, and set a policy you can defend to finance.

#### Architectural answer

**1. Root cause / core challenge**

Three mechanisms combine.

- **Billing.** A warehouse bills per second, with a 60-second minimum each time it starts or resumes. A suspend timer of T seconds saves only the part of each idle gap longer than T. The next resume then bills at least a minute, even for a 2-second query.
- **The arrival pattern.** At 300 analysts each querying every 3 minutes (illustrative), that is about 100 queries a minute. In core hours, gaps over 60 seconds are rare, so the warehouse almost never suspends. The extra savings come only from the shoulders and lunch, where the 10-minute default would have suspended anyway. So the bill barely moves.
- **The cache.** A running warehouse caches table data, and the docs say "the cache is dropped when the warehouse is suspended". Every gap over 60 seconds now ends in a cold resume: provisioning time first, then queries reading from remote storage. A dashboard fires many tiles at once, so one cold resume hits dozens of queries. That is your p95.

The **result cache** is separate and survives suspension. Persisted results last 24 hours, and each reuse resets that, up to 31 days. Reuse bypasses execution, but only for identical query text over unchanged data. Per-user filters and frequent loads defeat it.

How to prove it:

- `WAREHOUSE_EVENTS_HISTORY`: count `RESUME_WAREHOUSE` with reason `WAREHOUSE_AUTORESUME` per day, before and after the change.
- `QUERY_HISTORY`: compare p95 for queries in the first two minutes after a resume with all others, using `QUEUED_PROVISIONING_TIME` and `PERCENTAGE_SCANNED_FROM_CACHE`.
- `WAREHOUSE_METERING_HISTORY`: daily credits before and after.

**2. Production architectural fix**

1. **Revert to 600 seconds now.** It is the default, and Snowflake recommends at least 10 minutes for BI and SELECT warehouses, to keep the cache for users.
2. **Model the timer with your own data.** For candidate timers of 60, 300, 600 and 1,800 seconds, compute the idle seconds billed and the number of cold resumes from real query gaps. That gives finance a table of credits against the number of cold dashboards, not an opinion.
3. **Make the timer depend on the time of day.** Use 600 seconds in business hours. Out of hours a shorter timer costs nobody anything, so switch it with two scheduled tasks.
4. **Make cold queries cheaper.** Prune well, and give dashboards pre-aggregated gold tables, so a cold query reads less. Keep dashboard SQL stable, and load the dashboard tables no more often than the business needs, so result reuse works.
5. **Spend the effort where the credits are.** Is the warehouse larger than its queries need, is the multi-cluster maximum too high, and does it ever sleep overnight? Those questions move a bill; the suspend timer on a busy warehouse doesn't.
6. **Guardrail.** Set a dashboard p95 SLO and alert on daily autoresume counts.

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
| 60 s | Lowest on paper; minimal gain on a busy warehouse | Cold resumes all day |
| 600 s | Pays for gaps of up to 10 minutes | Warm cache in core hours |
| Never suspend | Bills around the clock | Warm, but rarely worth it |

Choose a short timer for task and ELT warehouses, where the docs suggest suspending immediately, and for ad hoc data science (about 5 minutes).

#### Follow-up question and quick answer

> **Follow-up:** Why not keep it warm with a heartbeat query every 50 seconds?
>
> **Quick answer:** That keeps the warehouse running every second of every day, which costs more than a 10-minute timer. It also caches nothing useful. If the first morning dashboards matter, schedule a warm-up of the top dashboard queries shortly before analysts arrive.

> 🔗 **Go deeper:** [Caches: why the second query is cheaper](#de-warehouse-showdown/h-caches-why-the-second-query-is-cheaper) · [Find and fix the warehouse that never sleeps](#de-warehouse-showdown/h-1-snowflake-find-and-fix-the-warehouse-that-never-sleeps)

### Q704. Economy scaling queues the 09:00 spike

> **Scenario.** A SaaS company's customer-facing embedded dashboards queue for 40 s at 09:00 on a multi-cluster warehouse set to 1–6 clusters with the Economy scaling policy, while credit use looks pleasingly low. What is the policy doing during the morning spike, and how do you trade queueing against cost when customers hold you to an SLA?

#### Architectural answer

**1. Root cause / core challenge**

Economy is doing exactly what it is documented to do. It "conserves credits by favoring keeping running clusters fully-loaded rather than starting additional clusters". It starts a cluster only if it estimates enough load to keep that cluster busy for at least 6 minutes. It marks the least-loaded cluster for shutdown when it estimates less than 6 minutes of work remains.

At 09:00 the warehouse is at its minimum of one cluster. The spike is many 1–2 second dashboard queries. They queue on that one cluster while the policy waits for evidence of sustained load. By the time a second cluster qualifies, provisions and starts taking work, customers have waited 40 seconds. If the spike is short or bursty, extra clusters may barely start before they are marked for shutdown. Low credit use is the bill for that queue: the policy is buying cost with your customers' latency.

Standard behaves differently. It starts a cluster when a query is queued or when Snowflake estimates the running clusters lack resources. With a maximum of 10 or less, it adds one cluster at a time. Even Standard ramps from 1 to 6 in steps, each with provisioning time. So the minimum count matters as much as the policy.

How to prove it:

- `WAREHOUSE_LOAD_HISTORY`: `AVG_QUEUED_LOAD` in 5-minute intervals from 08:45 to 09:30.
- `WAREHOUSE_EVENTS_HISTORY`: `SPINUP_CLUSTER` events with reason `MULTICLUSTER_SPINUP`, compared with when queueing began.
- `QUERY_HISTORY`: `QUEUED_OVERLOAD_TIME` p95 per minute for the embedded service's query tag. The 40 seconds should be almost all queue, not execution.

**2. Production architectural fix**

1. **Today: switch the customer warehouse to Standard.** That is one `ALTER WAREHOUSE`, and it doesn't interrupt queries.
2. **Pre-warm for the known peak.** Raise `MIN_CLUSTER_COUNT` shortly before 09:00 and lower it after the peak, using two scheduled tasks. Size the minimum from load history, so clusters and their caches are ready before customers arrive. If customers span time zones, schedule from the load curve, not the office clock.
3. **Separate customer traffic from internal analytics.** The SLA warehouse runs Standard with a pre-warmed minimum. Internal users can stay on Economy, where queueing costs nobody a contract.
4. **Fail fast, not slowly.** Set `STATEMENT_QUEUED_TIMEOUT_IN_SECONDS` on the customer warehouse (for example 10, illustrative) so the app gets an error it can handle: show the last cached tile with an "as at" time instead of a spinner. Cache tile results in the app with stampede protection, as in [Q517](#sa-m11/h-q517-homepage-stampede-on-a-1-8-second-rebuild).
5. **Make queries cheaper.** Use pre-aggregated per-tenant tables and stable query text so result reuse works between customers' refreshes.
6. **Guardrail.** Alert whenever `AVG_QUEUED_LOAD` is above zero in SLA hours. Review the cost of the pre-warm against SLA credits and churn each quarter.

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

The task owner needs the right privilege on the warehouse. Three clusters is illustrative, so take the number from load history.

**3. Key trade-offs**

| Setting | Queueing | Cost |
|---|---|---|
| Economy, min 1 | Tens of seconds at spikes | Lowest |
| Standard, min 1 | Short ramp per cluster | Moderate |
| Standard plus pre-warm | Near zero at 09:00 | Extra clusters for about 75 minutes a day |
| Maximized, 6 of 6 | None | All six clusters billed whenever the warehouse runs |

Two newer options are worth a check, but neither is the main fix:

- **Adaptive warehouses** are GA on Enterprise Edition in select Azure regions. They replace size and cluster settings with resources that Snowflake allocates per query.
- **Interactive warehouses** target high-concurrency, low-latency serving. They are GA, but check availability in your Azure region.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set minimum equal to maximum at 6 all day?
>
> **Quick answer:** That is Maximized mode: all six clusters run whenever the warehouse runs, including lunch and evenings. The docs position it for static, known loads. A scheduled minimum for the peak buys the same 09:00 latency for a fraction of the cluster-hours.

> 🔗 **Go deeper:** [Warehouse sizing, auto-suspend and multi-cluster policies](#de-warehouse-showdown/h-warehouse-sizing-auto-suspend-and-multi-cluster-policies) · [FinOps per platform, without prices](#de-warehouse-showdown/h-finops-per-platform-without-prices)

### Q705. Splitting ELT from BI warehouses

> **Scenario.** A logistics firm runs its 07:00 ELT load and 200 BI users on one multi-cluster warehouse. During the load, dashboards slow from 3 s to 45 s even though the warehouse reaches its maximum of 8 clusters. Why does scaling out not isolate the workloads, and how do you split warehouses and set timeouts?

#### Architectural answer

**1. Root cause / core challenge**

Scaling out adds identical clusters for whatever is queued. It doesn't reserve any of them for BI. Every cluster takes ELT and dashboard statements alike.

- **The load fills the clusters.** The ELT tool fires many heavy COPY, MERGE and CTAS statements in parallel. `MAX_CONCURRENCY_LEVEL` (default 8) isn't a strict limit: the docs say large, complex statements reduce how many run at once. So 8 clusters fill with load statements, the maximum is reached, and dashboard queries either queue or share a cluster's CPU and memory with a MERGE.
- **The caches turn against you.** ELT scans churn the warehouse cache and push out the BI working set. The load also changes the tables the dashboards read, which invalidates persisted results. Every dashboard re-executes just when the warehouse is busiest.
- **The docs say so too.** Their advice is to "try to execute relatively homogeneous queries" on the same warehouse.

How to prove it:

- Split `QUERY_HISTORY` from 07:00 to 08:00 by user or `QUERY_TAG` (the ELT service against BI).
- Break the 45 seconds into `QUEUED_OVERLOAD_TIME` and `EXECUTION_TIME`, and check `CLUSTER_NUMBER` to see BI queries landing beside load statements.
- `WAREHOUSE_LOAD_HISTORY` shows `AVG_QUEUED_LOAD` peaking during the load.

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

1. **Now:** cap the ELT tool's parallelism, and create `ELT_WH`. Point the ELT service user's connection and `DEFAULT_WAREHOUSE` at it.
2. **Split by workload.**
   - `ELT_WH`: single-cluster, sized from per-step scaling tests ([Q702](#sa-m15/h-q702-why-a-4x-large-barely-beat-a-large)), suspending soon after the load.
   - `BI_WH`: multi-cluster with Standard policy, sized for dashboards, auto-suspend 600 seconds, and a higher minimum from 07:00 to 10:00.
   - Keep the BI maximum at 8 until load history shows the BI-only peak, then lower it.
3. **Enforce the split with grants.** Give `USAGE` on `ELT_WH` only to the loader role, and on `BI_WH` only to BI roles, so nobody drifts back.
4. **Set timeouts.**
   - `STATEMENT_TIMEOUT_IN_SECONDS` defaults to 172,800 (2 days). It counts all of a statement's time, including queueing, compilation and execution.
   - `STATEMENT_QUEUED_TIMEOUT_IN_SECONDS` defaults to 0, meaning no limit.
   - When both the warehouse and the session (or user) set a value, the lowest non-zero value wins, so a user can't lengthen the warehouse's limit.
   - Give BI a short statement timeout and a queue timeout. Give ELT a finite limit of about twice its longest step, so a runaway MERGE dies instead of running for two days.
5. **Tune concurrency deliberately.** Lowering `MAX_CONCURRENCY_LEVEL` on `ELT_WH` gives each big statement more resources. On an auto-scale `BI_WH`, lowering it starts more clusters, so leave the default unless profiling says otherwise. The docs advise testing in small increments.
6. **Publish once.** Build the gold tables, then expose them in one step, so dashboards see consistent data and persisted results reset once. If needed, warm the top dashboards after publishing.
7. **Guardrail.** A resource monitor on each warehouse, a mandatory query tag, and an alert on BI queueing during the load window.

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

- **Isolation against pooling.** Two warehouses can leave capacity idle on one while the other is busy. Credits follow running clusters, so the split rarely costs more. The extra spend is a resume minimum and an idle tail per warehouse.
- **Queue timeouts** turn slowness into visible errors. Dashboards need a friendly retry or a cached fallback.
- **A short BI statement timeout** will kill some legitimate heavy analyst queries. Give those users an ad hoc warehouse, not a longer timeout.
- **Moving the load earlier** also works, until the data arrives late.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why two warehouses aren't twice the cost.
>
> **Quick answer:** Snowflake bills per second per running cluster, not per warehouse object. `ELT_WH` runs only during the load and then suspends, while `BI_WH` no longer scales to 8 clusters to absorb ELT work. You also gain a per-workload cost line, which the shared warehouse never gave you.

> 🔗 **Go deeper:** [Snowflake warehouse policy and resource monitor](#de-quality-governance/h-11-snowflake-warehouse-policy-and-resource-monitor-shape-only) · [Gold: shaped for the question](#de-elt-medallion/h-gold-shaped-for-the-question)

### Q706. Leaderboard API queueing on a warehouse

> **Scenario.** A gaming studio's leaderboard API queries Snowflake directly through a connection pool. At a tournament launch 5,000 concurrent short queries arrive, the warehouse hits its cluster maximum, and queued queries time out the API. Is Snowflake the right serving layer for this traffic, and what would you put between the game and the warehouse?

#### Architectural answer

**1. Root cause / core challenge**

A standard virtual warehouse is built to run a modest number of heavy analytical queries quickly. It is not an OLTP serving layer for thousands of tiny ones at once. Four mechanisms meet at the tournament launch:

- **Slots per cluster.** `MAX_CONCURRENCY_LEVEL` defaults to 8 statements per cluster. It is not exact, because small statements can count as a fraction, but at an illustrative maximum of 6 clusters you have tens of slots, not 5,000. The rest queue.
- **Reactive scale-out.** In auto-scale mode Snowflake adds clusters only as queries start to queue. Under the Standard policy it starts one cluster at a time when the maximum is 10 or less. A launch spike arrives in seconds.
- **Per-query overhead.** Cloud services compile and schedule every query, overhead that dominates a top-100 lookup.
- **The result cache rarely helps.** A persisted result is reused only if the underlying table data has not changed. Scores load continuously, so each load invalidates it.

The connection pool turns queueing into an outage. Queued statements hold connections, the API times out, clients retry, and the queue grows.

**How to prove it:** in `ACCOUNT_USAGE.QUERY_HISTORY`, filter on the API's service user or `QUERY_TAG`. You will see `QUEUED_OVERLOAD_TIME` dwarfing `EXECUTION_TIME` during the launch window.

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

1. **Stop the bleeding.**
   - Put a short-TTL cache with single-flight in the API, so 5,000 identical requests become one warehouse query every few seconds.
   - Set `STATEMENT_QUEUED_TIMEOUT_IN_SECONDS` on that warehouse to a few seconds. Queued statements then fail fast and release pool connections, and the API serves the last good board.
2. **Compute the live board on the write path.**
   - Game servers publish score events to Event Hubs. A consumer applies them to Azure Managed Redis sorted sets, one key per tournament and region.
   - Reads become `ZREVRANGE` for the top N and `ZREVRANK` for "my rank". Both are logarithmic and need no warehouse.
   - Q510 shows why leaderboard keys need their own namespace and a rebuild path: [Shared-key flush wipes every leaderboard](#sa-m11/h-q510-shared-key-flush-wipes-every-leaderboard).
3. **Keep Snowflake as the producer, not the server.**
   - The same events land in Snowflake through Snowpipe Streaming, for anti-cheat, season history and analytics.
   - Season-long or fraud-adjusted boards are computed there by a task or dynamic table. An export job pushes them to Azure SQL (paged history with indexes) or to Redis.
   - The API never queries Snowflake on the request path.
4. **If the studio wants to stay inside Snowflake, check two options in the current docs and load-test both at 5,000 concurrent before trusting them:**
   - **Hybrid tables** are GA in Azure commercial regions. They target index-based point reads and "low-latency serving of precomputed aggregates".
   - **Interactive tables and interactive warehouses** are listed for Azure regions. They come with a fixed 5-second statement timeout, a minimum auto-suspend of 1 hour and a 1-hour minimum billing period per resume.

   Neither gives you a real-time rank update on every score write. Redis does.
5. **Guardrail.** Any residual API query runs on its own small warehouse with a resource monitor and a `QUERY_TAG`. Each tournament launch is load-tested at twice the expected peak.

```csharp
// Shape only — check the current docs. StackExchange.Redis against Azure Managed Redis.
var key = $"lb:{tournamentId}:{region}";
var top = await db.SortedSetRangeByRankWithScoresAsync(key, 0, 99, Order.Descending);
long? rank = await db.SortedSetRankAsync(key, playerId, Order.Descending);
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Redis on the write path | Sub-millisecond reads, real-time rank | A second store; rebuild and replay logic |
| Raise the cluster maximum | No code change | Credits rise with every cluster; queueing still lags the spike |
| Hybrid tables | One platform, GA on Azure | Throughput must be proven; not real-time ranking |
| Interactive warehouse | Built for serving | 5-second cap, 1-hour minimum billing |

Raise the cluster maximum only for internal dashboards that tolerate seconds of queueing.

#### Follow-up question and quick answer

> **Follow-up:** Redis loses the tournament's sorted set mid-event. How do you recover without hammering Snowflake?
>
> **Quick answer:** Rebuild from the event log: replay the tournament's events from Event Hubs retention into a new key, then swap the key name atomically. Snowflake is the fallback for older tournaments, through one bulk export query, never per-player reads.

> 🔗 **Go deeper:** [Azure Managed Redis](#sd-caching/h-azure-managed-redis) · [Warehouse sizing, auto-suspend and multi-cluster policies](#de-warehouse-showdown/h-warehouse-sizing-auto-suspend-and-multi-cluster-policies)

### Q707. Serverless costs that resource monitors miss

> **Scenario.** A telecom's Snowflake bill triples in one month, although every warehouse has a resource monitor set to suspend at 100% of quota and none fired. The growth sits in automatic clustering, Snowpipe and search optimisation. Why were the monitors blind to it, and what cost governance do you build for serverless features?

#### Architectural answer

**1. Root cause / core challenge**

The monitors worked perfectly, on the wrong meter.

- **What they track.** The docs are explicit: "Resource monitors work for warehouses only." They count warehouse credits and the cloud services credits that support those warehouses.
- **What they don't.** Automatic clustering, Snowpipe, search optimisation, serverless tasks, materialized views and query acceleration run on Snowflake-managed compute. They bill as separate serverless features, and even an account-level monitor does not control them.

The three meters that grew each scale with **change**, not with queries:

- **Automatic clustering.** Reclustering consumes credits, and "the more changes to a table, the higher the maintenance costs". A clustering key on a table hit by frequent MERGEs keeps rewriting micro-partitions.
- **Search optimisation.** Maintenance is "roughly proportional to the amount of data ingested (added or changed)". Adding it to a high-churn table, or to every column, multiplies the cost.
- **Snowpipe.** It now charges a fixed number of credits per GB loaded, with no warehouse time and no per-file charge. Standard and Enterprise accounts moved to this model on 8 December 2025. A volume jump or a reload loop, such as files rewritten under new names, shows directly as bytes billed.

**How to prove it:** group `ACCOUNT_USAGE.METERING_HISTORY` by `SERVICE_TYPE` per month (AUTO_CLUSTERING, PIPE and SEARCH_OPTIMIZATION against WAREHOUSE_METERING). Then drill into the per-object views:

- `AUTOMATIC_CLUSTERING_HISTORY` by table;
- `PIPE_USAGE_HISTORY` (`CREDITS_USED`, `BYTES_BILLED`) by pipe;
- `SEARCH_OPTIMIZATION_HISTORY` by `BASE_TABLE_NAME`. This column replaces `TABLE_NAME` under a behaviour change bundle, so fix old scripts.

Each view can lag by up to 3 hours.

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

1. **Triage the top ten objects this week.**
   - **Clustering keys.** For each table, check whether queries actually prune on the key (`PARTITIONS_SCANNED` against `PARTITIONS_TOTAL` in `QUERY_HISTORY`). Where they don't, `ALTER TABLE ... SUSPEND RECLUSTER` on Clustering Classic tables, or drop the key. Under Optima Clustering, the docs say suspend and resume "is generally not cost-effective", so drop the key instead.
   - **Search optimisation.** Remove it from tables and columns nobody looks up.
   - **Snowpipe.** Find the source of the extra bytes.
2. **Add budgets, the control that sees serverless.**
   - An **account budget** monitors all credit usage in the account.
   - **Custom budgets** per data domain group the tables, pipes, tasks and warehouses that domain owns. Automatic clustering, search optimisation, Snowpipe, serverless tasks and query acceleration are all supported.
   - Notifications go to email, an Azure Event Grid queue or a webhook to Teams.
   - A budget alerts daily when it forecasts that spend will exceed the limit.
3. **Know the budget's limits.**
   - Default refresh is up to 6.5 hours. A one-hour low-latency tier costs 12 times the budget's own compute.
   - A budget never suspends anything by itself. The stop is a **custom action**: an owner's-rights stored procedure fired at a percentage of projected or actual spend, at most 10 per budget.
   - Projected-spend actions run at most once a day. Use them to suspend reclustering or alert the table owner on non-critical tables.
4. **Keep resource monitors** on every warehouse. They remain the only hard stop for warehouse credits.
5. **Gate new serverless features.**
   - Enabling clustering, search optimisation or materialized views on a table above an agreed size needs an estimate first: `SYSTEM$ESTIMATE_AUTOMATIC_CLUSTERING_COSTS` (the docs warn it "can vary by up to 100%") or `SYSTEM$ESTIMATE_SEARCH_OPTIMIZATION_COSTS` (up to 50%).
   - Hold a weekly FinOps review of `METERING_HISTORY` by service type.

**3. Key trade-offs**

| Control | Covers | Gap |
|---|---|---|
| Resource monitor | Warehouses, hard suspend | Blind to serverless |
| Budget | All metered services, forecasts | Notify only; up to 6.5 h lag by default |
| Custom action | Automated response | At most daily on projections; you own the procedure |
| Approval gate | Stops surprises at source | Process friction for data teams |

Low-latency budgets cost more. Keep them for the two or three domains with volatile ingestion.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add an account-level resource monitor with a suspend trigger?
>
> **Quick answer:** It still governs warehouses only, and the docs say it does not control serverless compute such as Snowpipe or automatic reclustering. You would suspend every analyst's warehouse while the clustering service carried on spending.

> 🔗 **Go deeper:** [Data FinOps](#de-quality-governance/h-data-finops-where-the-60k-goes) · [FinOps per platform, without prices](#de-warehouse-showdown/h-finops-per-platform-without-prices) · [Budgets, anomaly alerts and tagging](#az-cost/h-budgets-anomaly-alerts-and-tagging-making-cost-visible)

### Q708. Sixty-hour cartesian join past a notify-only monitor

> **Scenario.** Over a bank-holiday weekend, an analyst at a national statistics office starts an accidental cartesian join on an X-Large warehouse; it runs for 60 hours and burns a quarter's budget, because its resource monitor only sends notifications. Which guardrails do you set, from statement timeouts to suspend-immediate triggers, and who should own each one?

#### Architectural answer

**1. Root cause / core challenge**

The analyst wrote one bad join. The platform let it run for 60 hours because three guardrails were missing or misread.

- **The timeout had been raised.** `STATEMENT_TIMEOUT_IN_SECONDS` defaults to 172,800 seconds (2 days), and its maximum is 604,800 (7 days).
  - The enforced value is the lowest non-zero value of the session hierarchy (account, user, session) and the warehouse.
  - On defaults, the query would have died at 48 hours, itself far too long. Reaching 60 hours means someone raised the account or user value and the warehouse value, probably for a past backfill.
  - The timeout counts queue, compilation and execution time.
- **Notify does nothing.** Notify-only monitors send a message to administrators over a bank holiday.
  - Notifications are disabled by default, and only warehouse-level monitors can notify non-administrators.
  - Even `SUSPEND` would not have helped: it "waits for currently executing queries to finish". Only `SUSPEND_IMMEDIATE` cancels running statements.
- **The scale of the burn.** Credits double with each size step, so X-Large burns 16 times X-Small per hour. 60 hours is the equivalent of 960 X-Small hours.

**How to prove it:**

- Find the query in `QUERY_HISTORY`: elapsed time, warehouse size and role.
- Run `SHOW PARAMETERS LIKE 'STATEMENT_TIMEOUT%'` `IN ACCOUNT`, `IN USER` and `IN WAREHOUSE`.
- Search query history for the `ALTER ... SET STATEMENT_TIMEOUT_IN_SECONDS` that raised it.
- The query profile's join node shows output rows far above input rows: the exploding join.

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
2. **Layer the timeouts.** Because the lowest non-zero value wins, a low warehouse value caps everyone on that warehouse, and an analyst's `ALTER SESSION` cannot raise it.
   - Account: 4 hours (illustrative).
   - Ad hoc warehouses: 1 hour, plus `STATEMENT_QUEUED_TIMEOUT_IN_SECONDS`.
   - Long ELT: raise both the ELT service user and the ELT warehouse, never the account.
3. **Monitor every ad hoc warehouse daily.** Monitors reset at 00:00 UTC.
   - Notify at 75%, `SUSPEND` at 90% and `SUSPEND_IMMEDIATE` at 100%.
   - Up to five named non-administrators go on the notification list, routed to the on-call rota.
   - The docs warn that monitors are "not intended for strictly controlling consumption on an hourly basis", and that suspension can take time even when immediate. Treat them as the backstop, not the first line.
4. **Detect long runners independently of quotas.** A serverless alert every 15 minutes checks for queries running over 30 minutes on ad hoc warehouses, then calls `SYSTEM$SEND_SNOWFLAKE_NOTIFICATION` through a webhook integration.
   - Use the `INFORMATION_SCHEMA.QUERY_HISTORY` table function: the `ACCOUNT_USAGE` view can lag by up to 45 minutes.
   - Cancelling automatically is possible, but start with a human decision.
5. **Right-size by default.** Analysts get a Medium warehouse. X-Large is a separate role, granted on request with a reason.
6. **Add an account budget** as the quarter-level forecast that a human reads weekly.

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
| Account and warehouse timeouts | Platform team | Kills a legitimate long query; set per-user exceptions |
| Monitors and quotas | FinOps sets numbers; platform (ACCOUNTADMIN) creates | Daily quota too tight halts work at 16:00 |
| Long-runner alert | On-call engineer | Alert fatigue if thresholds ignore ELT |
| Warehouse size access | Data domain lead | Slower ad hoc work |
| Query hygiene | Analyst, using the profile | Training, not tooling |

The analyst is not the control. The system let one keystroke spend a quarter's money.

#### Follow-up question and quick answer

> **Follow-up:** Your account timeout is 4 hours and the ELT warehouse is set to 8 hours. What limit does the nightly load get?
>
> **Quick answer:** It gets 4 hours, because the lowest non-zero value of the session hierarchy and the warehouse wins. Set the ELT service user to 8 hours as well. The ad hoc warehouses stay capped by their own lower value.

> 🔗 **Go deeper:** [Find and fix the warehouse that never sleeps](#de-warehouse-showdown/h-1-snowflake-find-and-fix-the-warehouse-that-never-sleeps) · [Data FinOps](#de-quality-governance/h-data-finops-where-the-60k-goes)

### Q709. Query acceleration or a dedicated warehouse

> **Scenario.** An e-commerce marketplace's analysts run occasional ad hoc scans over 40 TB of clickstream that slow the shared Large warehouse for everyone. One architect proposes the query acceleration service; another, a dedicated X-Large warehouse. Which query shapes does acceleration actually help, how would you prove it, and what would you check in the current docs?

#### Architectural answer

**1. Root cause / core challenge**

The two architects are solving different problems.

- **Contention.** The 40 TB scans occupy the shared Large warehouse's slots and churn its local cache, so BI queries queue and run cold. Only isolation fixes that.
- **Slow scans.** The scans themselves take long. Acceleration can fix that, for the right shapes.

**What the query acceleration service (QAS) does.** It offloads portions of an eligible query's plan to shared serverless compute. The docs name two shapes:

- **Large scans with an aggregation or selective filter**, for example sessions per campaign over 90 days.
- **Large scans that insert or copy many rows.**

**What makes a query ineligible:**

- not enough partitions in the scan;
- filters not selective enough, or a `GROUP BY` with too high a cardinality;
- nondeterministic functions such as `SEQ` or `RANDOM`.

QAS decides for itself which queries with `LIMIT` it can accelerate.

**What QAS does not touch.** Joins, sorts and window functions over the scanned rows still run on the warehouse. A query that spills a huge join gets little benefit.

**Billing and controls.** QAS needs Enterprise Edition. It bills as serverless credits, per second and separately from the warehouse. The scale factor caps it as a multiple of warehouse size: the default is 8, and 0 removes the upper bound. The CREATE WAREHOUSE reference lists `ENABLE_QUERY_ACCELERATION` as TRUE by default for standard warehouses, while the QAS guide names Gen2 and multi-cluster standard warehouses, so run `SHOW WAREHOUSES` first: the shared Large may already be accelerating these scans.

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

The estimate returns predicted times per scale factor, or an `ineligibleReason` such as `NO_LARGE_ENOUGH_SCAN`. The column names in the second query are shape only, so check them against the current view reference.

**2. Production architectural fix**

1. **Isolate first.** Create `wh_adhoc_clickstream`, Large to start, with a short auto-suspend, a 1-hour statement timeout and its own resource monitor. The shared Large returns to BI and ELT. This alone ends the "slows everyone" complaint, whatever the scans cost.
2. **Fix pruning before adding compute.**
   - Check `PARTITIONS_SCANNED` against `PARTITIONS_TOTAL` in `QUERY_HISTORY`. If date-bounded queries scan most of 40 TB, the table's layout or the query's predicates are the problem.
   - Cluster or rebuild by event date. Add search optimisation only for proven point lookups, such as a session ID.
3. **Trial QAS on the isolated warehouse.**
   - Set it explicitly, on or off, with a modest scale factor (4 is illustrative) rather than relying on the default, and run it for two weeks.
   - Compare against a baseline fortnight: p50 and p95 elapsed time; `QUERY_ACCELERATION_PARTITIONS_SCANNED` in `QUERY_HISTORY`; credits from `QUERY_ACCELERATION_HISTORY` plus warehouse metering.
   - The query profile shows "Partitions scanned by service".
4. **Trial the X-Large the same way** on the same replayed queries. Credits double per size step, so it must roughly halve runtime to break even. Scan-bound queries often scale; join-heavy ones may not.
5. **Pre-aggregate repeat shapes.** Daily sessions by campaign and funnel steps go into dynamic tables, so "ad hoc" is rarely a raw 40 TB scan.
6. **Check in the current docs:**
   - QAS eligibility, which Snowflake says it is expanding;
   - Gen2 warehouse availability in your Azure region;
   - Adaptive Warehouses. They are GA in select Azure regions on Enterprise, and replace size, multi-cluster and QAS settings with `MAX_QUERY_PERFORMANCE_LEVEL` and `QUERY_THROUGHPUT_MULTIPLIER`.

**3. Key trade-offs**

| Option | Helps | Watch |
|---|---|---|
| Dedicated warehouse (any size) | Isolation, guaranteed | Idle cost if auto-suspend is long |
| QAS | Selective or aggregating scans, bursty | Separate serverless meter; resource monitors don't see it, budgets do |
| X-Large | Every query shape, including joins | Double the rate of a Large; must halve runtime |
| Better pruning | Everything, permanently | Clustering credits on a 40 TB table |

The likely answer is an isolated warehouse with QAS for the eligible minority, and better pruning for the rest.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the scale factor to 0 so analysts are never slowed?
>
> **Quick answer:** Zero removes the upper bound, so one badly filtered but eligible query can draw unbounded serverless credits. Resource monitors cannot stop it. Cap it explicitly and put query acceleration in a custom budget.

> 🔗 **Go deeper:** [Micro-partitions and pruning](#de-warehouse-showdown/h-micro-partitions-and-pruning) · [Caches: why the second query is cheaper](#de-warehouse-showdown/h-caches-why-the-second-query-is-cheaper)

## Micro-partitions, clustering, Time Travel and zero-copy cloning (Q710–Q718)

### Q710. Random device UUID clustering key never converges

> **Scenario.** A manufacturing IoT platform clusters its 30 TB sensor table, fed by Snowpipe from 40,000 devices, on device_uuid. Automatic clustering credits run all day, clustering depth never improves, and time-range queries still scan 90% of micro-partitions. What is wrong with the key, and how do you choose and validate a better one?

#### Architectural answer

**1. Root cause / core challenge**

The key fights both the data's arrival order and the queries' predicate.

- **Arrival order is time.** Snowpipe loads continuously, and each file holds a few minutes of readings from thousands of devices. Without any key, new micro-partitions arrive roughly in time order, which already gives good pruning on time.
- **Random UUIDs never settle.** Every new micro-partition spans almost the whole `device_uuid` range, so each trickle overlaps nearly everything already clustered. The service is always behind and depth never converges: credits all day.
  - The docs warn that a very high-cardinality column "is typically not a good candidate" as a key directly.
  - Clustering Classic uses only the first 5 bytes of each key column, here a uniformly random prefix.
- **Reclustering destroys the time order.** Grouping rows by device mixes months of readings into each rewritten partition. A query for "last 6 hours" can no longer skip anything, so 90% of partitions are scanned.
- **Under Optima Clustering the cost is worse.** It bills by ingested volume times an overlap factor. Append-only loads clustered by ingestion time sit near 0, and random keys near 1.

**How to prove it:**

- `SYSTEM$CLUSTERING_INFORMATION('sensor', '(device_uuid)')` shows a high `average_depth` and `average_overlaps`. It also says whether the table runs on Optima or Classic.
- Pass a candidate expression, for example `'(TO_DATE(event_ts))'`. The function accepts any columns, keyed or not.
- `AUTOMATIC_CLUSTERING_HISTORY` shows flat, all-day credits.
- `PARTITIONS_SCANNED` against `PARTITIONS_TOTAL` in `QUERY_HISTORY` is about 0.9 for time-range queries.
- Check which predicates the top `QUERY_PARAMETERIZED_HASH` groups use.

**2. Production architectural fix**

1. **Stop the spend.** On a Classic table, `ALTER TABLE sensor SUSPEND RECLUSTER`. On Optima, drop the key, because the docs say suspend and resume is not cost-effective there.
2. **Choose a key that matches arrival order and the predicates.**
   - Use `TO_DATE(event_ts)`: it cuts cardinality to one value per day while keeping order, and new data lands almost in place.
   - Add one low-cardinality column that queries filter on, such as site or device type.
   - The docs advise ordering columns from lowest to highest cardinality and keeping to 3–4 columns at most, so test both orders.
   - Clustering then only repairs late data from devices that buffered offline, which is cheap.
3. **Validate on a sample before touching 30 TB.**
   - Build 60 days (illustrative) of data twice with CTAS: once `ORDER BY` the candidate key and once as currently laid out.
   - Replay the 20 most frequent parameterised queries against both. Compare `PARTITIONS_SCANNED` against `PARTITIONS_TOTAL`, elapsed time, and the clustering information.
4. **Estimate, then apply.**
   - Run `SYSTEM$ESTIMATE_AUTOMATIC_CLUSTERING_COSTS` (its actual costs "can vary by up to 100%").
   - Then either let clustering rewrite the table under the new key, or rebuild with an ordered CTAS in a quiet window and `ALTER TABLE ... SWAP WITH`. Use `COPY GRANTS`, and pause the pipe during the swap.
   - Since 1 September 2026, newly clustered tables use Optima. Whether re-keying moves an existing table off Classic is not documented, so check `SYSTEM$CLUSTERING_INFORMATION` afterwards.
5. **Serve device lookups differently.** "One device over 30 days" is an equality lookup. Search optimisation on `device_uuid`, or Optima Indexing on Gen2 warehouses, fits it better than clustering. Its maintenance grows with ingested volume, so estimate it first.
6. **Guardrail.** A weekly task records clustering depth and the pruning ratio for the top tables, and alerts when time-range queries scan more than an agreed share (20% is illustrative).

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

- **A date key against a device key.** The date key serves the dominant time-range queries at low maintenance cost. Device queries lose pruning, which search optimisation recovers at its own serverless cost.
- **Coarse against fine.** Prefer `TO_DATE` unless most queries span under a day; then test an hourly bucket.
- **Recluster in place against an ordered rebuild.** In place needs no downtime. The rebuild is predictable but needs a swap window and pipe coordination.

#### Follow-up question and quick answer

> **Follow-up:** Why not just use `CLUSTER BY AUTO` and let Snowflake choose?
>
> **Quick answer:** The release notes list Optima automatic key selection as GA from 4 December 2026, and Snowflake may change the key over time. You must drop the existing key first. Validate with the same pruning ratio, because a key you cannot predict is also a bill you cannot predict.

> 🔗 **Go deeper:** [Clustering keys and automatic clustering](#de-warehouse-showdown/h-clustering-keys-and-automatic-clustering) · [Diagnose and fix pruning](#de-warehouse-showdown/h-2-snowflake-diagnose-and-fix-pruning)

### Q711. Scattered MERGE churn on a balance table

> **Scenario.** Every 15 minutes a card issuer MERGEs 2% changed rows, spread across almost every micro-partition, into a 5 TB balance table. Each MERGE rewrites most of the table, automatic clustering never settles, and storage including Time Travel grows 40 TB a month. What is happening underneath, and how do you redesign the update pattern?

#### Architectural answer

**1. Root cause / core challenge**

Snowflake does not edit a micro-partition in place. When a MERGE changes one row, the micro-partition holding that row is written again as a new one. The old one then enters continuous data protection: Time Travel for the table's retention period, then 7 days of Fail-safe. Snowflake bills storage in all three states.

So "2% of rows" is the wrong number to look at. What matters is the share of micro-partitions that hold at least one changed row.

- Each micro-partition holds 50–500 MB of uncompressed data, so thousands of rows.
- If the changed accounts are random, the chance that a 1,000-row partition escapes untouched is 0.98^1000, which is effectively zero.
- So every MERGE rewrites close to the whole 5 TB, 96 times a day.

Three costs compound:

- **History.** Steady-state history ≈ bytes rewritten per day × (retention days + 7). It grows until that window fills. Snowflake's own example: a 200 GB table with every row updated 20 times a day carries about 4 TB of Time Travel and 28 TB of Fail-safe.
- **Clustering.** Each rewrite lays rows down in MERGE output order, so the clustering is undone every 15 minutes. The docs say "the more frequently a table changes, the more expensive it will be to keep it clustered".
  - Clustering Classic bills serverless credits for redoing it, and its own rewrites add more history.
  - Tables clustered since 1 September 2026 use Optima Clustering, while older ones stay on Classic. Optima bills ingested volume times an overlap factor. Updates that change key values score 1, the full rate.
  - Neither version makes random churn cheap.
- **Compute.** The MERGE joins the changes against the whole target. The changed keys span every partition's min–max range, so nothing prunes.

**How to prove it:**

- In the MERGE's query profile, partitions scanned ≈ partitions total, and bytes written ≈ table size.
- In `ACCOUNT_USAGE.TABLE_STORAGE_METRICS`, `TIME_TRAVEL_BYTES` and `FAILSAFE_BYTES` are many times `ACTIVE_BYTES`. That is Snowflake's documented sign of a high-churn table.
- `AUTOMATIC_CLUSTERING_HISTORY` shows credits for this table every hour.

**2. Production architectural fix**

1. **Stop the bleeding (day 1).** Run `ALTER TABLE balance SUSPEND RECLUSTER`. Once the change log from step 2 exists, lower the table's `DATA_RETENTION_TIME_IN_DAYS` to 1, and check that `MIN_DATA_RETENTION_TIME_IN_DAYS` doesn't override it. Fail-safe's 7 days cannot be shortened.
2. **Append, don't update.** Land each 15-minute batch in an insert-only change log (account ID, balance, effective time, batch ID). Inserts write new micro-partitions and rewrite none, so the log is cheap to protect with normal retention.
3. **Serve current balances as base plus delta.** A view returns the latest delta row per account if there is one, otherwise the compacted base row.
4. **Compact rarely.** Once a night, one MERGE folds the delta into the base, or a rebuild plus `SWAP WITH` replaces it. That is one rewrite a day instead of 96, so history shrinks roughly 96-fold at the same retention.
5. **Concentrate the changes where the data allows.** Cluster the base by account so the compaction join can prune. If changes follow time (open statement cycles, recent activity), model balances as a dated fact, one row per account per day, so updates land only in recent partitions. Truly random accounts will not concentrate, which is why frequency is the lever that matters most.
6. **Match protection to value.** For high-churn tables, Snowflake's docs suggest a transient table with zero retention, copied regularly into a permanent table. Here the change log is the permanent record and the base is rebuildable, so the base can be transient.
7. **Guardrail.** Alert when `FAILSAFE_BYTES ÷ ACTIVE_BYTES` passes a threshold. Add a design-review rule: no high-frequency MERGE into multi-terabyte tables.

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
| Change log plus nightly compaction | About 96-fold less rewriting, small history | The read path joins base and delta, and the view logic needs an owner |
| Transient base, zero retention | No Time Travel or Fail-safe on the churn | No UNDROP: recovery means a rebuild from the log |
| Keep 15-minute MERGE, cluster by account | No redesign | Still rewrites most partitions while changes are random |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the 15-minute MERGE and just set retention to 0?
>
> **Quick answer:** That removes Time Travel, but a permanent table still keeps every replaced micro-partition in Fail-safe for 7 days. History stays at about 7 days of full rewrites, roughly 96 × 7 = 672 rewrites of the table. Only fewer rewrites, or a transient table with no Fail-safe, removes that.

> 🔗 **Go deeper:** [Micro-partitions and pruning](#de-warehouse-showdown/h-micro-partitions-and-pruning) · [Clustering keys and automatic clustering](#de-warehouse-showdown/h-clustering-keys-and-automatic-clustering) · [Time travel and the two retention clocks](#de-delta-streaming/h-time-travel-and-the-two-retention-clocks)

### Q712. Phone number lookups in a 60 TB call table

> **Scenario.** A telecom's customer-care tool looks up call records by phone number in a 60 TB table clustered by call date, and each lookup takes 40 s. Do you add search optimisation, a materialized view with a different clustering key, or a separate serving store, and what does each cost to keep current?

#### Architectural answer

**1. Root cause / core challenge**

Pruning uses each micro-partition's min–max range per column. Clustering by call date narrows the date ranges, but every partition holds numbers from across the whole number space. A phone filter prunes nothing, so each lookup reads the phone column of every partition in 60 TB.

The workload is also the wrong shape. Care agents send many small, latency-sensitive point lookups, each returning tens of rows. That is serving, not analytics, so judge every option on latency, concurrency and running cost, not only on scan reduction.

**How to prove it:**

- The query profile shows partitions scanned ≈ partitions total.
- `SYSTEM$CLUSTERING_INFORMATION('care.call_record', '(caller_number)')` shows a very high average depth.
- Look at the profile's query insights. On generation 2 standard warehouses, Optima Indexing may already build hidden indexes for repeated point lookups, at no extra cost. It works "on a best-effort basis", though, and for guaranteed freshness the docs point to search optimisation.
- Check the predicates. Lookups often hit both caller and callee columns. A `CAST` or a formatting function on the column stops search optimisation from being used, so store numbers in one normalised format, such as E.164.

**2. Production architectural fix**

Compare the three options on build cost, cost to keep current, and fit:

1. **Search optimisation, the first move.**
   - It needs Enterprise Edition. Use `ADD SEARCH OPTIMIZATION ON EQUALITY(caller_number, callee_number)`, which builds a search access path beside the table and leaves the date clustering alone.
   - **Fit:** it helps columns with about 100,000 or more distinct values and queries running "a few seconds or longer". Phone numbers fit both.
   - **Storage:** typically about a quarter of the table, so about 15 TB here (illustrative). It can approach the full table size when values are nearly unique.
   - **Keeping it current:** maintenance is serverless and roughly proportional to the data added or changed. Call records are mostly appended, so this is the cheapest of the three to keep current.
   - **Limits:** the build can take significant time, and it does not help Time Travel queries.
2. **Materialized view clustered by phone number.**
   - It also needs Enterprise Edition. It can query one table only, with no joins and only deterministic functions. So you cannot keep a rolling "last 13 months" window with `CURRENT_DATE`.
   - **Storage:** a second copy of every projected column, which could be a large fraction of 60 TB.
   - **Keeping it current:** background maintenance bills to `MATERIALIZED_VIEW_MAINTENANCE`, which resource monitors cannot control. Clustering the view by phone adds clustering charges. Each day's calls land across every phone range, so the view is re-clustered continuously. Whether Optima's ingest-based billing applies to materialized views is not documented, so check.
   - **Verdict:** the most expensive option to keep current for this append pattern.
3. **Separate serving store.**
   - Project the last N months into Azure Cosmos DB or Azure SQL Database, keyed by phone number.
   - In Cosmos DB, one call-centre number can outgrow a 20 GB logical partition. Use a hierarchical key of number then month (see [Q655](#sa-m14/h-q655-choosing-keys-for-account-shipment-and-depot-lookups)).
   - Feed it from the upstream event stream, not from Snowflake.
   - **Keeping it current:** a second system, a pipeline, replication lag, and a second copy of sensitive call data that needs its own retention and access controls.
   - **Gain:** millisecond reads, high concurrency, and no warehouse running for every agent query.
4. **Snowflake-native serving.** Hybrid tables are documented as GA on Azure for index-based point reads. Interactive tables target sub-second queries, so check their status and Azure regions. Both are still copies with their own upkeep.

**Plan:**

- Estimate first, then enable. Give the care tool its own small warehouse and measure p95 latency.
- If agents need sub-second answers at hundreds of concurrent sessions, or the tool must work without a running warehouse, add the serving store.
- Search optimisation is reversible: drop it and stop paying.

```sql
-- Shape only — check the current docs
SELECT SYSTEM$ESTIMATE_SEARCH_OPTIMIZATION_COSTS('care.call_record',
  'EQUALITY(caller_number, callee_number)');   -- build, storage and monthly maintenance
ALTER TABLE care.call_record
  ADD SEARCH OPTIMIZATION ON EQUALITY(caller_number, callee_number);
SHOW TABLES LIKE 'CALL_RECORD' IN SCHEMA care;   -- watch search_optimization_progress
```

The docs warn that real costs can differ from the estimate by up to 50%, and occasionally by several times. Check the bill after a month.

**3. Key trade-offs**

| Option | Read latency | Cost to keep current | Choose when |
|---|---|---|---|
| Search optimisation | Seconds | Low for appends, plus about 25% extra storage | First step, same data, reversible |
| Materialized view clustered by phone | Seconds | High: maintenance plus re-clustering | Rarely: only for slowly changing tables |
| Serving store | Milliseconds | A second system and pipeline | Many agents, strict SLA, always-on tool |

#### Follow-up question and quick answer

> **Follow-up:** Agents also search by the last six digits. Does your choice still hold?
>
> **Quick answer:** Search optimisation also speeds up substring searches through its substring method, but that access path costs more storage and maintenance than equality, so estimate it separately. In a serving store, add a column of reversed or suffix digits and index it, rather than running a leading-wildcard LIKE.

> 🔗 **Go deeper:** [Micro-partitions and pruning](#de-warehouse-showdown/h-micro-partitions-and-pruning) · [CQRS, explained simply](#services-data/h-cqrs-explained-simply)

### Q713. Nightly CREATE OR REPLACE under 90-day retention

> **Scenario.** A parcel carrier rebuilds 2 TB snapshot tables every night with CREATE OR REPLACE, under a 90-day retention set at account level. Now 60% of stored bytes sit in Time Travel and Fail-safe. Why does the rebuild pattern cause this, and how do you redesign retention using transient tables and per-object settings?

#### Architectural answer

**1. Root cause / core challenge**

The docs say `CREATE OR REPLACE TABLE` is the equivalent of `DROP TABLE` followed by `CREATE TABLE`, in one atomic transaction. The dropped table "is not permanently removed": it stays in Time Travel and can be undropped, and it counts towards storage.

So every night each snapshot table leaves behind a complete 2 TB version:

- 90 days in Time Travel, inherited from the account default;
- then 7 days in Fail-safe.

A fresh CTAS writes all-new micro-partitions, so the versions share nothing. Steady state per snapshot table is about 97 × 2 TB = 194 TB of history behind 2 TB of live data (illustrative, assuming full-size rebuilds). A handful of such tables is enough to push 60% of the account's bytes into history.

Two side effects:

- Replacing a table drops its change data, so any stream on a snapshot table goes stale every night.
- Retention above 1 day means Enterprise Edition or higher, because Standard allows only 0 or 1.

**How to prove it:**

- `ACCOUNT_USAGE.TABLE_STORAGE_METRICS` keeps one row per table version. `CREATE OR REPLACE` creates a new version, the current one has a null `TABLE_DROPPED`, and dropped versions appear for as long as they cost storage.
- Count versions and add up bytes per `TABLE_NAME`. The view can lag by up to 90 minutes.

**2. Production architectural fix**

1. **Classify the tables.** A snapshot rebuilt from permanent sources inside Snowflake is derived data. The docs reserve transient tables for "data that can be recreated", and this qualifies. Raw landed data, ledgers and anything without an upstream copy stay permanent.
2. **Move snapshots to a transient schema.** Tables created in a transient schema are transient. They have no Fail-safe and allow 0 or 1 day of Time Travel. A table cannot be converted to transient in place, so recreate it with CTAS once. `CREATE OR REPLACE` can stay, with `COPY GRANTS`:
   - with retention 0, the replaced version is purged;
   - with retention 1, you keep yesterday's version as a cheap rollback, about 2 TB per table.
3. **Set retention by policy, not by account default.**
   - Lower the account's `DATA_RETENTION_TIME_IN_DAYS` to 1.
   - Set 90 explicitly on the databases or schemas that need it, such as raw landing and the billing ledger.
   - Check `MIN_DATA_RETENTION_TIME_IN_DAYS`: if it is set to 90, it wins, because the effective value is the larger of the two.
4. **If the business needs "the snapshot as of date X"**, for claims disputes for example, don't rely on 90 dropped copies in Time Travel. Write an insert-only history table keyed by snapshot date that stores only changed rows, or keep month-end clones under a named policy. Snowflake Backups (available on all editions) give user-controlled point-in-time copies, but they do not support transient tables.
5. **Clean up the existing history.**
   - Lowering retention moves in-window data of live objects into Fail-safe.
   - The docs say changing a schema's or database's retention doesn't affect child objects already dropped. Expect old versions to age out over up to 97 days.
   - To purge them sooner, you must UNDROP each version (renaming the current table first), set retention to 0 and drop it again. Each then still spends 7 days in Fail-safe. Script it only if the saving justifies the effort.
6. **Guardrail.** Add a CI or dbt rule that allows `CREATE OR REPLACE` only in transient schemas, plus a monthly report of history-to-active ratio per schema.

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

- **Transient snapshots.** These remove nearly all history cost. In return there is no Fail-safe, and recovery means a rebuild from source, so the rebuild must be reliable and fit inside your RTO.
- **Retention 1 against 0.** One day gives an UNDROP rollback for one extra version per table. Zero is cheapest, but a bad build leaves no fallback.
- **Account default of 1.** This protects against the next team that inherits 90 days by accident. But every important database must now set its retention explicitly, so audit it.
- **History table against Time Travel.** Building a history table takes effort, but it becomes a queryable, governed record rather than an undo buffer.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the snapshots permanent and just set their retention to 0?
>
> **Quick answer:** Then each replaced version skips Time Travel but still spends 7 days in Fail-safe, about 7 × 2 TB = 14 TB per table. A transient table with retention 0 leaves nothing behind, and for rebuildable data that is the right protection level.

> 🔗 **Go deeper:** [Time Travel and Fail-safe](#de-warehouse-showdown/h-time-travel-and-fail-safe) · [Retention, time travel and VACUUM](#de-cheatsheet/h-retention-time-travel-and-vacuum) · [FinOps per platform, without prices](#de-warehouse-showdown/h-finops-per-platform-without-prices)

### Q714. Recovering from an UPDATE without a WHERE clause

> **Scenario.** At 10:05 an engineer at an insurer runs an UPDATE without a WHERE clause on the 400-million-row policy table; it is spotted at 15:30, after streams, tasks and dashboards have consumed the damage. Walk me through recovery with Time Travel, what you do about downstream tables, and why Fail-safe is not part of your plan.

#### Architectural answer

**1. Root cause / core challenge**

There are three problems, and a single restore solves only the first.

1. **The base table.** The pre-10:05 micro-partitions are still in Time Travel. The clock is running, though: at the default 1-day retention, they expire around 10:05 tomorrow.
2. **Propagation.** Each stream saw 400 million `DELETE` and `INSERT` pairs with `METADATA$ISUPDATE` set to TRUE. Tasks consumed them, and a stream's offset only moves forward, so derived tables, aggregates, extracts and BI datasets now hold the damage.
3. **Legitimate work since then.** Five and a half hours of new policies, endorsements and cancellations happened after 10:05. A blind rollback to 10:04 destroys them, just as with the Cosmos DB restore in [Q690](#sa-m14/h-q690-point-in-time-restore-after-2-million-deletes).

**How to prove the scope:**

- Find the statement in `QUERY_HISTORY` and note its query ID, start and end. `STATEMENT =>` accepts IDs only from the last 14 days.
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

1. **Contain (minutes).** Suspend the root task of every graph that reads the policy stream, pause exports and banner the dashboards. Remove the ad hoc write role: the system allowed a human UPDATE in production, so this was not one person's failing.
2. **Buy time.** Raise the table's `DATA_RETENTION_TIME_IN_DAYS` to 7 (Enterprise). The docs say data already in Time Travel is then kept for the longer period. Data that has already aged out is not brought back.
3. **Freeze the good state.**
   - Clone the table `BEFORE (STATEMENT => ...)`: zero-copy and instant. Clone the current state too, for forensics.
   - `BEFORE` resolves to just before the statement completed, so commits made by other sessions while the UPDATE ran are kept. That is what you want here.
4. **Find the legitimate changes.** A stream exists, so change tracking is on. The `CHANGES` clause, read from a timestamp just after the UPDATE committed, lists the inserts, updates and deletes made since.
5. **Repair in place, not with a swap.**
   - MERGE the overwritten columns back from `policy_pre`, excluding rows changed after the incident. Review those rows by hand.
   - Rows inserted after 10:05 were never damaged. Rows deleted since stay deleted.
   - Avoid `SWAP WITH`. It loses 5.5 hours of writes, and the docs don't say what it does to streams. A rename doesn't break a stream, so assume the stream follows the damaged table to its new name.
6. **Downstream.**
   - The repair is itself an update, so the stream will carry a second wave of 400 million changes.
   - Consumers that upsert latest state heal themselves when you resume them.
   - Append-only consumers recorded the damage as new rows: history tables, SCD2 dimensions, audit facts. Delete those rows by batch ID or load time, or rebuild them from the repaired table.
   - Dynamic Tables refresh themselves. Refresh Power BI imported models, and tell recipients of extracts that their copies were wrong.
7. **Why Fail-safe is not in the plan.**
   - Only Snowflake Support can recover from it, "on a best-effort basis", in "several hours to several days".
   - It starts only when Time Travel ends, and the data is still in Time Travel.
   - For crown-jewel tables, use Snowflake Backups with an hourly policy (the minimum schedule is 60 minutes) as the user-controlled fallback.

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

- **In-place MERGE against SWAP.** A MERGE keeps legitimate writes and stream bindings, but it rewrites all 400 million rows again and floods downstream with a second wave. A swap is instant but loses work.
- **Repairing downstream against rebuilding it.** A repair is cheaper when consumers upsert. A rebuild is safer when the logic appends or aggregates.
- **Seven-day retention on core tables.** It costs Time Travel storage on every update, all year, but 1 day is too short for incidents noticed late.

#### Follow-up question and quick answer

> **Follow-up:** What if it had been spotted three days later, with 1-day retention?
>
> **Quick answer:** Time Travel ended at about 10:05 the next day, so the old micro-partitions now sit in Fail-safe until about day 8. Open a Support case at once, but treat it as best-effort, slow and billed as serverless compute. In parallel, restore from a Snowflake Backup or rebuild from the source system, which is why core tables get 7 days or more plus a backup policy.

> 🔗 **Go deeper:** [Time Travel and Fail-safe](#de-warehouse-showdown/h-time-travel-and-fail-safe) · [Zero-copy clone](#de-warehouse-showdown/h-zero-copy-clone)

### Q715. Erasure versus Time Travel, Fail-safe and clones

> **Scenario.** A European e-learning platform deletes a learner's rows within 30 days of an erasure request, but the data protection officer finds the data still recoverable through Time Travel, held in Fail-safe, and present in 12 developer clones. How do you design erasure that satisfies the regulator, and what retention and recovery trade-offs do you accept?

#### Architectural answer

**1. Root cause / core challenge**

A `DELETE` in Snowflake writes new micro-partitions without the learner's rows. The old ones, still holding the learner along with many other learners, follow the usual path:

- Time Travel for the table's retention;
- then 7 days of Fail-safe, where only Snowflake can recover data.

Clones make it worse:

- A clone shares micro-partitions with its source. After the source deletes, the clone still references the old ones, and the source keeps paying for them as `RETAINED_FOR_CLONE_BYTES`, "because clones or WORM backups … still reference them".
- Each clone is its own table with its own retention, and nothing in the source's delete reaches it.

Retention-locked backups cannot be deleted by any role, ACCOUNTADMIN included.

So "deleted within 30 days" is not "unrecoverable within 30 days". With a 90-day account retention, the learner's data is recoverable for up to 30 + 90 + 7 = 127 days after the request, and indefinitely in the clones (illustrative).

**How to prove it:**

- Group `TABLE_STORAGE_METRICS` by `CLONE_GROUP_ID` to find every clone of a PII table.
- Run `SHOW BACKUP SETS`.
- Use `ACCESS_HISTORY` to find where learner columns were copied.

Whether data held only in Fail-safe, or pseudonymised residue, counts as erased is a judgement for the DPO, and perhaps the regulator. It is not legal advice. The architect's job is a bounded, documented and evidenced window.

**2. Production architectural fix**

1. **Clean up the 12 clones now.**
   - Set each clone's `DATA_RETENTION_TIME_IN_DAYS` to 0, then drop it. It goes straight to Fail-safe and is gone after 7 days.
   - Alternatively, run the same erasure on the clones that must survive.
2. **Stop cloning PII into dev.**
   - Dev gets a dev-safe copy built with CTAS: tokens in place of identifiers, synthetic names, free text removed.
   - A raw clone with masking policies still physically holds the PII. Masking applies at read time, and a policy owner can change it.
   - A scheduled task drops dev copies older than 14 days.
3. **Separate identity from activity.**
   - Direct identifiers (name, email, date of birth) live in a small `learner_identity` table.
   - Progress, quiz and video facts carry only a random learner token.
   - Erasure deletes the identity row. The facts left in Time Travel, clones and backups can no longer be linked to the person.
   - Crypto-shred free text that may name the learner, such as essays and forum posts: encrypt it per learner with keys held in Key Vault, and delete the key on erasure.
4. **Shrink the window on identity tables.**
   - Set `DATA_RETENTION_TIME_IN_DAYS` to 1 on the identity schema. Fail-safe stays at 7 days for permanent tables.
   - Run erasure weekly, so every request is executed by day 21. Then 21 + 1 + 7 = 29 days, beyond any recovery inside 30 days.
   - Staging tables carrying PII become transient (no Fail-safe).
   - Check that `MIN_DATA_RETENTION_TIME_IN_DAYS` does not override any of this.
5. **Backups.**
   - Never put identity tables under a retention-locked backup set.
   - Keep backup expiry within the erasure window, because only the oldest backup in a set can be deleted.
   - Legal holds need an explicit erasure exception process.
6. **Outside Snowflake.** The erasure orchestrator also covers stage files, the ADLS landing zone, Power BI imported models and exports.
7. **Evidence.** Keep an erasure ledger per request:
   - the tables touched, row counts and query IDs;
   - a computed "unrecoverable after" date (delete time + retention + 7 days);
   - zero-row checks on the live tables and on surviving clones.
   The DPO records the Fail-safe window in the records of processing and the privacy notice.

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

- **Short retention on identity tables.** This weakens [Q714](#sa-m15/h-q714-recovering-from-an-update-without-a-where-clause)-style recovery. Identity is small and can be rebuilt from the learning platform's own records, though, so accept it.
- **Activity facts keep normal retention.** They are pseudonymised, so the DPO must agree that unlinkable residue is acceptable.
- **Crypto-shredding.** It reaches every copy, backups included, but adds key management and decryption cost. A lost key means lost content.
- **Dev realism against privacy.** Synthetic data misses some edge cases. Masked production samples need DPO sign-off.

#### Follow-up question and quick answer

> **Follow-up:** Can't you ask Snowflake to purge one learner from Fail-safe?
>
> **Quick answer:** Fail-safe is documented as a non-configurable 7-day period that only Support can recover from. I know of no documented per-row purge, so the design plans on those 7 days and the DPO documents them. Confirm with Snowflake if the regulator asks.

> 🔗 **Go deeper:** [Forgetting: GDPR by design](#rag-memory-security/h-forgetting-gdpr-by-design) · [Deleting a customer across services](#services-data/h-deleting-a-customer-across-services-privacy-requests) · [Evidencing erasure across backups](#sa-m14/h-q691-evidencing-erasure-across-backups-and-a-lakehouse-copy)

### Q716. Clone storage drift across 15 developer environments

> **Scenario.** A SaaS company clones its 200 TB production database every night for 15 developer environments. Storage stays flat in the first week, but after three months it has risen 70% and nobody can say which team caused it. Explain how clones diverge from their source, and redesign the development data strategy around that.

#### Architectural answer

**1. Root cause / core challenge**

A new clone stores nothing: it points at the source's micro-partitions. It diverges in two ways, and the second is the one nobody sees.

- **Clone-side writes.** Every insert, update or rebuild in a dev clone writes new micro-partitions that the clone owns and pays for. Fifteen teams rerunning transforms on full-size copies add up.
- **Source-side churn.** Production MERGEs rewrite micro-partitions every day. Normally the old ones age through Time Travel and Fail-safe and are purged. If a clone still references them, they stay. The docs say storage is "always owned by, and therefore billed to, the table where the bytes were initially added". So the pinned bytes show up on the **production** table as `RETAINED_FOR_CLONE_BYTES`, while the dev clones look almost empty. That is why no team can be blamed: the bill lands on prod.

Why it grows for months instead of levelling off: a nightly `CREATE OR REPLACE … CLONE` drops yesterday's clone, but a dropped object sits in Time Travel for its retention period. If the dev databases carry a long retention, each environment keeps weeks of nightly snapshots alive. Any environment whose refresh failed, or that a team pinned "for a while", holds old partitions indefinitely.

Illustrative arithmetic: if production rewrites about 3 TB a day and the clones together pin about 45 days of that churn, that is 135 TB, roughly the 70%.

**How to prove it.** Group `SNOWFLAKE.ACCOUNT_USAGE.TABLE_STORAGE_METRICS` (latency up to 90 minutes) by `CLONE_GROUP_ID` and `TABLE_CATALOG`. Then run `SHOW PARAMETERS LIKE 'DATA_RETENTION_TIME_IN_DAYS' IN DATABASE` on each dev database.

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

1. **Stop the pinning.**
   - Set `DATA_RETENTION_TIME_IN_DAYS = 0` on the dev databases first. The cloning docs suggest exactly this when you don't want Time Travel costs on clones.
   - Then drop the stale environments.
   - Expect a lag before storage falls. Clone-owned bytes of permanent tables still pass through Fail-safe (7 days). Production's retained bytes are released only when no clone, live or still recoverable, references them. Watch the view; don't promise a date.
2. **Make dev transient.** Cloning permanent to transient is allowed. Transient tables have no Fail-safe and 0 or 1 day of Time Travel. Whether you can clone straight into a transient database depends on the clone path, so check the current docs.
3. **Clone less.**
   - Most development needs the schema plus a representative slice, not 200 TB.
   - Build a nightly **dev seed**: the recent window of large fact tables, plus a sample of customers taken on the customer key so joins still work.
   - A sampled copy costs real bytes, but it is small and never pins production.
4. **Full-size clones on request only.** Use them for performance tests, with an owner tag and an expiry. A scheduled task drops any clone past its expiry.
5. **Showback.** Give each team its own database, tagged with `cost_center`. Treat retained-for-clone bytes as a cost of the clone policy: allocate them by clone age, because old clones pin the most.
6. **Guardrail.** A daily job alerts on three things:
   - any dev database with retention above 1;
   - any clone older than 7 days;
   - any clone group whose retained bytes grow week on week.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Retention 0 and transient dev | Removes Time Travel and Fail-safe cost | No undo for developers' mistakes |
| Sampled dev seed | Small, never pins prod | Edge cases missing; seed pipeline to maintain |
| Short-lived full clones | Real volumes for performance tests | Needs expiry automation and owners |
| Keep nightly full clones | Realistic, simple | Pinned churn grows with retention × churn rate |

If the clones hold personal data, the sampled seed should also be masked or synthetic (see [Q717](#sa-m15/h-q717-qa-clone-leaks-diagnoses-through-inherited-roles)).

#### Follow-up question and quick answer

> **Follow-up:** Why not stop cloning and let developers query production read-only through secure views?
>
> **Quick answer:** It stores nothing, but developer compute and mistakes then sit beside customer-facing workloads, and every developer reads real personal data. Read-only also blocks the DML that development needs. Use a separate warehouse and masked views for investigation, and a seed for building.

> 🔗 **Go deeper:** [Zero-copy clone](#de-warehouse-showdown/h-zero-copy-clone) · [Time Travel and Fail-safe](#de-warehouse-showdown/h-time-travel-and-fail-safe) · [Data FinOps](#de-quality-governance/h-data-finops-where-the-60k-goes)

### Q717. QA clone leaks diagnoses through inherited roles

> **Scenario.** A health-insurance claims team clones production into a QA database for an outsourced test team, and within a week the testers have seen real members' diagnoses, because the masking policies key on role names that the QA role inherits. What did the clone carry across, and how do you deliver safe, realistic test data instead?

#### Architectural answer

**1. Root cause / core challenge**

A clone copies the real data together with its controls, and those controls are written in terms of account-wide roles that know nothing about environments.

What the clone carried across:

- **Every row.** Masking hides values at query time; the diagnoses are physically in QA.
- **Policy attachments.** "A cloned table maps to the same policies as the source table." If the policy sits in the same database, the clone points at a cloned copy with the same body. If it sits in a central governance database, the clone keeps the foreign reference to the production policy. Either way, the conditions are identical. Tag associations carry over too.
- **Grants on child objects.** A cloned database inherits the grants on its tables and views, but not the grants on the database itself. Once someone granted `USAGE` on the QA database, every production read grant came to life there.
- **Database roles.** These are cloned with `CREATE DATABASE … CLONE`.

Why the masking failed: the policy unmasks when `IS_ROLE_IN_SESSION('CLAIMS_CLINICAL')` is true. That function returns TRUE when the active primary or secondary roles **inherit** the named role.

- The QA tester role was built by granting it an existing functional role, which sits above the clinical role in the hierarchy.
- With `DEFAULT_SECONDARY_ROLES = ('ALL')`, any role granted to the user counts. A 2024 behaviour change moves users with this property unset to `'ALL'`, so check whether your account has it.

**How to prove it:**

- `SHOW GRANTS TO ROLE` recursively from the tester role.
- `POLICY_REFERENCES` on the QA tables, to see which policy each column maps to.
- `ACCESS_HISTORY` (Enterprise Edition) for the columns each tester query read.

**2. Production architectural fix**

1. **Contain it.** Revoke the testers' access and disable their users. Treat this as a possible personal-data breach of health data and bring in the data protection officer. Use access history to scope exactly what was read.
2. **Stop shipping real data to a third party.** The outsourced team gets a **separate Snowflake account**, never a clone of production. Data reaches it as a built test product, delivered by secure share or replication, so only what you publish arrives. Two ways to build it:
   - **Synthetic data.** `SNOWFLAKE.DATA_PRIVACY.GENERATE_SYNTHETIC_DATA` (Enterprise) keeps distributions and correlations, and keeps join keys consistent across runs when you supply a `consistency_secret`. Each call takes up to five tables of at most 100 columns and 14 million rows each, so you synthesise a subset.
   - **De-identified subset.** Tokenise member IDs deterministically, shift dates per member, generalise diagnosis codes and drop free text. Data governance owns this pipeline and scans its output before each release.
3. **Make the policies fail closed.**
   - Unmask on an explicit entitlement, not on inherited roles.
   - One option is a database role. Inside a policy, `IS_DATABASE_ROLE_IN_SESSION` resolves against the **protected table's database**, so entitlement in production doesn't follow the data into another database. After any clone, verify with `SHOW GRANTS OF DATABASE ROLE`, because the role itself is cloned.
   - Keep the clinical role out of every general functional hierarchy.
4. **Guardrails.**
   - Only a governed process may clone databases that carry PII tags.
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

- **Separate account plus synthetic data:** the strongest boundary. It costs pipeline effort and some realism, and rare edge cases can vanish.
- **De-identified subset:** more realistic, but re-identification risk remains for rare diagnoses. Needs review and a small-cell check.
- **Fixing policies only:** cheap, but the real data still leaves the boundary; one grant mistake repeats the incident.
- **Database-role conditions:** scoped per database, but more roles to manage, and clone behaviour must be tested.

#### Follow-up question and quick answer

> **Follow-up:** The testers must reproduce a bug that only one real member's claim triggers. Now what?
>
> **Quick answer:** Reproduce it inside the production account, with a named internal engineer under logged break-glass access. Then capture the record's shape (field lengths, code combinations, nulls) as a synthetic fixture for the test suite. The record itself never leaves.

> 🔗 **Go deeper:** [Masked salaries inferred from a named replica](#sa-m12/h-q566-masked-salaries-inferred-from-a-named-replica) · [Data contracts, quality, governance and FinOps](#de-quality-governance) · [Zero Trust architecture](#sec-zero-trust)

### Q718. Schema swap release breaks streams and double-counts

> **Scenario.** A wealth manager releases its data model weekly by cloning, rebuilding and swapping the reporting schema. After the first swap, the downstream incremental pipeline either emits nothing or reprocesses the whole table, and dashboards double-count. What happens to streams, grants and Time Travel history across a swap, and how would you redesign the release?

#### Architectural answer

**1. Root cause / core challenge**

`ALTER SCHEMA … SWAP WITH` "swaps all objects … and metadata, including identifiers" and the privileges on them. In effect it renames both schemas in one operation: **names move, objects don't**. Everything attached to an object stays with that object.

- **Streams follow the object.** "Renaming a source object does not break a stream." A stream on `reporting.positions` now tracks the old table, which sits in the swapped-out schema and gets no writes. Result: the stream **emits nothing**.
- **Streams inside the cloned schema are worse.**
  - When a schema is cloned, "any unconsumed records in the stream clone are inaccessible".
  - The rebuild then runs `CREATE OR REPLACE TABLE`, which "drops its history", so the stream goes stale.
  - The quick fix is to recreate it with `SHOW_INITIAL_ROWS = TRUE`. That returns every existing row on first read, and an append-only consumer inserts the whole table again: the **double-count**.
- **Grants follow the object.** The clone kept grants on its child tables. But `CREATE OR REPLACE` without `COPY GRANTS` discards them, so the rebuilt tables carry whatever the build role granted.
- **Time Travel follows the object.** After the swap, `AT(OFFSET => -3600)` on `reporting.positions` reads the rebuilt table, whose history starts at the rebuild. Last week's history lives with the old object until it is dropped and its retention ends.

**How to prove it:**

- `SHOW STREAMS` gives each stream's source table and its stale flag.
- Stream row counts per run, read from the consumer's own logs, show the zero-or-everything pattern starting at the release.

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
   - Make the downstream load idempotent: MERGE on the business key, never a blind INSERT.
   - Remove the duplicate rows written since the release.
   - Recreate the stream on the live table with `AT (TIMESTAMP => …)` at the swap point. This works only where change-tracking data exists, so for a rebuilt table the earliest point is its rebuild.
2. **Separate the contract from the build.**
   - Consumers read an access schema of views.
   - A release builds `reporting_v42`, tests it, then repoints the views in one script with `CREATE OR REPLACE VIEW … COPY GRANTS`.
   - Rollback means repointing to `v41`.
3. **Keep incremental feeds off release artefacts.**
   - Streams belong on upstream base tables that evolve in place (add column, backfill, switch readers, drop later), never rebuilt.
   - A stream on a view breaks if its underlying tables are recreated.
4. **Make rebuilds explicit.** When a derived table must be rebuilt, the release writes a version marker. The consumer then runs a keyed reconciliation for that version and recreates its stream at the switch point.
5. **Guardrails.**
   - CI fails any release that runs `CREATE OR REPLACE TABLE` on a table with a stream on it.
   - Alert when a run's row count is zero, or several times normal.
   - Manage grants through database roles on the access schema.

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
| Versioned schemas behind views | Instant switch and rollback; streams untouched | Double storage during release; view layer to maintain |
| In-place expand-contract | History, streams and grants survive | Slower, multi-step releases |
| Swap plus full re-baseline | Simple build | Full rescan every week; correct only with idempotent consumers |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the swap and recreate the stream with initial rows after each release?
>
> **Quick answer:** That turns every weekly release into a full reload. It is correct only if the consumer MERGEs on keys, and it costs a full scan each time. Any change between the rebuild and the new stream is also lost unless you create the stream at the right offset.

> 🔗 **Go deeper:** [Zero-copy clone](#de-warehouse-showdown/h-zero-copy-clone) · [Time Travel and Fail-safe](#de-warehouse-showdown/h-time-travel-and-fail-safe) · [ETL vs ELT and the medallion architecture](#de-elt-medallion)

## Ingestion and change pipelines: Snowpipe, Streams, Tasks and Dynamic Tables (Q719–Q729)

### Q719. Snowpipe silently misses files after a container restructure

> **Scenario.** A payments company's Snowpipe auto-ingest from ADLS Gen2 quietly misses about 1% of files after the storage team restructures its containers; no pipe reports an error. Walk me through how Event Grid notifications, the notification integration and the pipe's stage path fit together, and how you detect and backfill the missing files.

#### Architectural answer

**1. Root cause / core challenge**

Auto-ingest is a chain of four filters. Each one drops what it doesn't match **without an error**, and a file that never reaches a pipe has no row in load history at all.

1. **Storage events.** `BlobCreated` fires for `PutBlob`, `PutBlockList`, `CopyBlob`, `FlushWithClose` and `SftpCommit`. On ADLS Gen2, Snowpipe waits for `FlushWithClose`. Two gaps follow:
   - "Renaming a file or directory doesn't send these events." A restructure that *moves* files by rename (cheap on a hierarchical namespace, and common in jobs that write to a temporary folder first) produces nothing.
   - A client that never closes the file produces nothing either.
2. **The Event Grid subscription.**
   - Its event types and `subject-begins-with` filter (`/blobServices/default/containers/<container>/blobs/<prefix>`) exclude new containers or folders.
   - If the endpoint fails, Event Grid retries for up to 30 attempts or 1,440 minutes by default, then **drops** the event unless dead-lettering is configured. It isn't by default.
   - Events must use the Event Grid schema; Snowpipe silently ignores CloudEvents.
3. **The queue and the notification integration.**
   - Each integration reads one storage queue, and several pipes can share it.
   - If anything else reads that queue, Snowflake never sees those messages.
4. **The pipe's stage path.** Snowpipe routes each notification to the pipe whose stage location matches the file's path. A file under no pipe's path is ignored.

A steady 1% points to one subset of paths: a new folder outside the filter, or a job that renames late files into place.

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
- Above all, a file-level diff. Load a daily **blob inventory** report (Parquet; it supports hierarchical-namespace accounts) into Snowflake. Anti-join it to `ACCOUNT_USAGE.COPY_HISTORY`, which keeps 365 days and includes Snowpipe loads. Group the missing files by prefix and by writer, then look up their operations in the storage resource logs.

**2. Production architectural fix**

1. **Backfill, without double-loading.**
   - For files staged in the last 7 days, run `ALTER PIPE … REFRESH` with `PREFIX` and `MODIFIED_AFTER`. It queues only files the pipe hasn't processed, and files that failed count as processed.
   - For older files, run `COPY INTO` on a warehouse with an explicit `FILES` list of only the proven-missing files. Bulk COPY "doesn't check the pipe's load metadata", so a broad pattern would double-load. Add `LOAD_UNCERTAIN_FILES = TRUE` for files last modified more than 64 days ago.
   - Confirm afterwards on the payment's idempotency key.
2. **Fix the routing.**
   - Define subscription filters, queues, stages and pipes together in IaC.
   - Every landing prefix must map to exactly one pipe, and every stage URL ends in a slash.
3. **Fix the writers.** Write to the final path, or copy instead of rename, so a commit-type event fires. Enable dead-lettering on the subscription and alert when anything lands there.
4. **Guardrails.**
   - Run the reconciliation daily as a completeness SLO.
   - Treat every storage layout change as a contract change: drop a canary file into each new path and assert that it appears in `COPY_HISTORY`.

```sql
SELECT SYSTEM$PIPE_STATUS('raw.payments.pipe_settlements');
ALTER PIPE raw.payments.pipe_settlements REFRESH
  PREFIX = 'settlements/2026/12/' MODIFIED_AFTER = '2026-12-04T00:00:00Z';
```

**3. Key trade-offs**

- **Reconciliation:** costs inventory scans and a daily job, but it is the only control that catches every silent drop.
- **Container-prefix filters:** fewer subscriptions to manage, but they can admit unrelated containers. One subscription per landing container is easier to reason about.
- **Copy instead of rename:** more storage transactions and a slower move, but each file emits an event.
- **Dead-lettering:** one more container to watch, but it turns drops into evidence.

#### Follow-up question and quick answer

> **Follow-up:** Why not just run `ALTER PIPE REFRESH` every hour as a safety net?
>
> **Quick answer:** REFRESH lists the stage path, so its cost grows with the file count. It only sees 7 days, and it tells you nothing about what was missing. Use reconciliation to detect gaps and a targeted REFRESH to repair them.

> 🔗 **Go deeper:** [Data Lake BlobCreated events before files are committed](#sa-m06/h-q270-data-lake-blobcreated-events-before-files-are-committed) · [Snowpipe through Event Grid](#de-warehouse-showdown/h-snowpipe-continuous-loading-from-azure-blob-through-event-grid) · [Freshness and correctness SLOs](#de-quality-governance/h-freshness-and-correctness-slas-slos-and-error-budgets)

### Q720. Two million tiny JSON files an hour

> **Scenario.** A parcel-tracking firm lands 2 million JSON files of about 3 KB each per hour through Snowpipe, and ingestion now costs more than all its warehouses together. Why are tiny files so expensive to load, and do you batch upstream, move to Snowpipe Streaming, or run scheduled COPY on a warehouse?

#### Architectural answer

**1. Root cause / core challenge**

First, correct the premise. Snowpipe used to charge compute time plus a fee per 1,000 files, so every tiny file carried overhead. The current docs say: "Snowpipe charges a fixed number of credits for each GB of data that your pipes load". There is no per-file charge for pipes.

- The change applies in all editions. Business Critical and VPS accounts moved on 1 August 2025; Standard and Enterprise accounts moved on 8 December 2025.
- JSON is billed on its **uncompressed** size.

The volume is modest: 2,000,000 × 3 KB ≈ 6 GB an hour, or about 144 GB a day. If "ingestion" still outspends the warehouses, the per-file cost has moved somewhere else:

- **Auto-refresh next door.** Directory tables or external tables with auto-refresh on the same landing stage are still billed "at a rate equivalent to the Snowpipe file charge". They appear in `PIPE_USAGE_HISTORY` under a NULL pipe name. At 2 million notifications an hour, that is the likely culprit.
- **The Azure bill.** Each file costs one write transaction, one Event Grid operation and a queue message written and read. That is 2 million of each an hour, about 1.4 billion a month, and it scales with count, not bytes.
- **Maintenance.** The view notes that compaction and maintenance can use credits even when no bytes are inserted.
- **Per-file work that isn't billed per file.** Each file is still a notification and a load-metadata entry for the pipe, and anything that lists the stage (REFRESH, COPY, reconciliation) slows as the count grows.

Tiny files buy no latency either: the docs say staging more often than once a minute doesn't guarantee lower latency.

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

1. **Now: remove the per-file meters.** Turn off auto-refresh on any directory table or external table over the landing path, and refresh manually if you still need it.
2. **Batch upstream (the default answer when producers write files).**
   - Send events to Event Hubs instead of blobs. **Capture** writes one block blob per partition per window. The window closes on time or size, whichever comes first.
   - Capture writes **Avro**, and Snowpipe bills binary formats on stored size, not uncompressed size.
   - Illustrative: 32 partitions with 5-minute windows give about 384 files an hour instead of 2 million.
   - Aim towards the docs' 100–250 MB compressed file size where latency allows.
3. **Snowpipe Streaming, high-performance architecture (when you can change producers and want seconds).**
   - It has been GA on Azure since 5 November 2025.
   - Rows flow through channels into a PIPE object (a default pipe exists), so there are no files, events or queues at all.
   - It is billed per uncompressed GB of **values**: "not for the structural elements such as keys". That suits verbose JSON.
   - Exactly-once delivery depends on the channel's offset tokens.
4. **Scheduled COPY on a warehouse (only after batching).**
   - Warehouses bill per second, with a 60-second minimum each time they start.
   - Run over 2 million raw files an hour, COPY spends warehouse time listing and opening each file.
   - It fits only once files are batched and a 15–60 minute latency is fine.
5. **Guardrails.**
   - Track bytes per file as a KPI and alert when the average falls below a floor you set.
   - Set a budget alert on the PIPE service type.

**3. Key trade-offs**

| Option | Latency | Cost driver | Effort |
|---|---|---|---|
| Event Hubs Capture then Snowpipe | Capture window plus about a minute | Event Hubs capacity; per-GB on Avro | Producers change their target |
| Snowpipe Streaming high-performance | Seconds | Per GB of values | SDK or connector; offset handling |
| Scheduled COPY | Schedule interval | Warehouse seconds | Needs batched files first |

#### Follow-up question and quick answer

> **Follow-up:** During migration, Capture files and the streaming client both feed the same table. How do you avoid duplicates?
>
> **Quick answer:** Cut over on a recorded Event Hubs offset per partition: batch loads stop at the window before it, and streaming starts from it. MERGE downstream on the parcel event ID as the safety net.

> 🔗 **Go deeper:** [Snowpipe through Event Grid](#de-warehouse-showdown/h-snowpipe-continuous-loading-from-azure-blob-through-event-grid) · [FinOps per platform, without prices](#de-warehouse-showdown/h-finops-per-platform-without-prices) · [OPTIMIZE: paying the small-file tax](#de-delta-streaming/h-optimize-paying-the-small-file-tax)

### Q721. Corrected files skipped by pipe load metadata

> **Scenario.** A grocery retailer's supplier system re-sends corrected stock files under the same file names; Snowpipe skips them and stock figures stay wrong for days. Later, a replay of a week of files after a bug fix loads nothing at all. Explain Snowpipe's load metadata, and design a correction and replay process that cannot double-load.

#### Architectural answer

**1. Root cause / core challenge**

Snowpipe and bulk COPY keep **two separate records** of what they have loaded, and they match files in different ways.

- **Pipe load metadata.** Each pipe records the files it processed in the last **14 days**. The docs say it ignores a staged file whose path and name match that record, "even if the file was modified and has a different ETag". It also records files that *failed*: Snowpipe's default ON_ERROR is SKIP_FILE, so a corrected re-send of a rejected file is skipped as well.
- **Bulk load metadata.** COPY keeps its own record on the target table for **64 days**, and it does track the ETag. A modified file staged again "generates a new checksum", so COPY loads it. On an append-only target, that means a second copy of the rows.
- **The replay.** A week of files is inside the 14-day window, so re-staging them changes nothing. `ALTER PIPE ... REFRESH` checks *both* records, so it skips them too. "Nothing loaded" was the safety net working; recreating the pipe or `FORCE = TRUE` would have loaded every file on top of the original rows.

How to prove it:

- `LIST @stage` shows the corrected file with a newer last-modified time, but `COPY_HISTORY` has no new row for it.
- `METADATA$FILENAME` in the target shows that the loaded rows came from the first version.

**2. Production architectural fix**

1. **Now: load the corrections deliberately.** Run `COPY INTO` the landing table with `FILES = (...)`, using the pipe's column list and file format. It uses bulk metadata, so it loads the corrected files without touching the pipe. The MERGE in step 4 makes this safe.
2. **Make every version a new name.** Ask the supplier for versioned names (`stock_0412_20261208_v2.csv`). Until then, an Event Grid-triggered function copies each arriving blob into the pipe's path under a name carrying its last-modified time, so the pipe sees a new path.
3. **Land raw and append-only.** The pipe writes every row into `stock_landing` with `METADATA$FILENAME`, `METADATA$FILE_ROW_NUMBER`, `METADATA$FILE_CONTENT_KEY` (the file checksum) and `METADATA$FILE_LAST_MODIFIED` as the file version. Duplicates are allowed here.
4. **Apply with a version-aware MERGE.** The key is the business key (store, SKU, stock date). The newest file version wins, and an older or equal version is a no-op. Replaying the same files twice therefore changes nothing.
5. **Replays come from landing, not from files.** A transform bug needs only a re-run of the MERGE over a date range. If raw files must be reloaded, COPY them into a scratch replay table (where `FORCE = TRUE` is harmless), then MERGE from it. Never recreate the pipe. Never run REFRESH on a recreated pipe without `MODIFIED_AFTER`.
6. **Guardrail.** Daily, compare the stage listing with `COPY_HISTORY` and alert on any file modified after its last load.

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

Shape only, so check the current docs. The window filters on load time, so a late correction for an old stock date is still picked up.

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

- **Relay vs supplier change.** The relay is one more component to run; the supplier change is free but slower to land.
- **Landing storage.** You keep every version of every file. A retention job, for example 90 days, bounds the cost.
- **Version from last-modified time.** It is simple, but it relies on the supplier never re-sending an *older* file. If that can happen, ask for a version or sequence number inside the file instead.

#### Follow-up question and quick answer

> **Follow-up:** Why not make the stock table itself idempotent and let the pipe load straight into it?
>
> **Quick answer:** A pipe only runs COPY, so it can append but cannot upsert. The supersession rule has to live in a MERGE after landing. A Snowpipe Streaming PIPE with transformations is still insert-only, so the same split applies there.

> 🔗 **Go deeper:** [Snowpipe from Azure Blob through Event Grid](#de-warehouse-showdown/h-snowpipe-continuous-loading-from-azure-blob-through-event-grid) · [Idempotency](#de-elt-medallion/h-idempotency-the-property-that-makes-retries-boring) · [Q286. Replaying one consumer after a scoring bug](#sa-m06/h-q286-replaying-one-consumer-after-a-scoring-bug)

### Q722. Kafka to query in under ten seconds

> **Scenario.** A mobile network operator's cell-event feed needs under 10 s from event to query at about 400 MB/s, but its Kafka connector on classic Snowpipe delivers in 2–4 minutes. Do you move to the Snowpipe Streaming high-performance architecture, and what changes in SDK, PIPE objects, channels and cost model?

#### Architectural answer

**1. Root cause / core challenge**

The 2–4 minutes are built into the design. A v3 connector in Snowpipe (file) mode buffers records per partition, then writes files to an internal stage and queues them for Snowpipe. Its `buffer.flush.time` defaults to **120 seconds**, and the pipe's queue and load come on top of that. No tuning of a file-based path reaches single-digit seconds.

The high-performance architecture is the right target, and its status fits:

- It became GA on AWS in September 2025, on **Azure in November 2025** and on GCP soon after.
- Snowflake quotes up to **10 GB/s per table** and ingest-to-query latency "typically under 10 seconds". 400 MB/s is well within the throughput.
- **The latency is the catch.** The documented typical figure *equals* the SLA. The 10 s budget must also cover the producer, Kafka and the connector's consume lag. So treat "under 10 s" as a p95 you measure, not a guarantee you inherit.

How to prove where the time goes:

- Stamp the event time at the cell.
- Compare it with the row's commit time, using `METADATA$ROW_LAST_COMMIT_TIME` once row timestamps are enabled.
- Compare it with the connector's consumer lag on each partition.

**2. Production architectural fix**

1. **Connector: v3 to v4.** Kafka connector v4 has been GA since April 2026 and uses the high-performance architecture natively. It is a rewrite, not a drop-in upgrade:
   - it has a new connector class and a configuration you build by hand;
   - offsets migrate from the consumer group (from v3 Snowpipe mode);
   - its SDK has a Rust core that uses off-heap memory, so Snowflake advises capping the JVM heap at about half the RAM.
2. **SDK, if you write your own client.** New Java and Python SDKs (also C++ and Node.js), or the REST API. The client is built against database, schema and **pipe**. `openChannel` takes a channel name and an optional offset token. `insertRow` becomes `appendRow` or `appendRows`, which return nothing: validation moves to the server. There is also a new `waitForCommit`.
3. **The PIPE object.** All streaming data enters a table through a pipe.
   - The **default pipe**, named `<TABLE>-STREAMING`, needs no DDL.
   - Create your own pipe when you want in-flight transforms (COPY syntax over `DATA_SOURCE(TYPE => 'STREAMING')`) or pre-clustering (`CLUSTER_AT_INGEST_TIME = TRUE`, which needs a clustering key). For cell events, flatten the JSON and pre-cluster on event time and cell, so dashboards prune from the first second.
4. **Channels.** Named channels are opened against a pipe. Order is kept within a channel, not across channels. Keep a stable mapping of one Kafka partition to one channel, so offset tokens stay meaningful ([Q723](#sa-m15/h-q723-event-hubs-checkpoints-versus-channel-offset-tokens) explains the handshake). Scale by adding Kafka partitions and connector tasks, not by reopening channels.
5. **Errors.** The architecture runs with ON_ERROR = CONTINUE, so checkpoints advance past rejected rows. Turn on error tables (and the v4 dead-letter queue), and alert on `rows_error_count`.
6. **Cut-over.** Run v3 and v4 side by side into separate tables for a week. Compare row counts per partition and hour, plus p95 latency. Then switch consumers with a view swap.

```sql
CREATE PIPE cell_events_pipe CLUSTER_AT_INGEST_TIME = TRUE AS
COPY INTO cell_events (event_ts, cell_id, imsi_hash, kind, payload)
FROM (SELECT $1:ts::TIMESTAMP_NTZ, $1:cell::STRING, $1:imsi_h::STRING,
             $1:kind::STRING, $1
      FROM TABLE(DATA_SOURCE(TYPE => 'STREAMING')));
```

This is shape only, so check the current docs. Column names are illustrative.

**3. Key trade-offs**

| Topic | Classic file path | High-performance |
|---|---|---|
| Latency | Minutes (flush plus queue) | Typically seconds |
| Billing | Per GB loaded | Flat rate per **uncompressed** GB received |
| Validation | Client or COPY | Server side, at the PIPE |
| Migration | Nothing | New connector class, heap sizing, cut-over |

- **Cost.** At 400 MB/s you ingest about 1,440 GB an hour (Snowflake bills 1 GB as 1,000 MB), and every byte bills uncompressed. Trimming fields at the producer saves real money.
- **Classic Snowpipe Streaming is not the destination.** v3 in streaming mode is a stopgap, and Snowflake plans to deprecate the classic architecture.
- **If the SLA tightens to a hard p99.** Add a real-time store for the hot path, and keep Snowflake as the analytical copy.

#### Follow-up question and quick answer

> **Follow-up:** Can you hit the SLA by sending 1-second micro-batch files to classic Snowpipe instead?
>
> **Quick answer:** No. You would make millions of tiny files, pay queueing per file and still wait on the pipe's asynchronous load. Streaming exists precisely to remove files from the path.

> 🔗 **Go deeper:** [Snowflake's three layers](#de-warehouse-showdown/h-snowflake-s-three-layers) · [FinOps per platform, without prices](#de-warehouse-showdown/h-finops-per-platform-without-prices)

### Q723. Event Hubs checkpoints versus channel offset tokens

> **Scenario.** A fleet-telematics firm's Snowpipe Streaming client restarts after a pod eviction and replays an hour of Event Hubs data, inserting 3 million duplicate rows, because it trusted its Event Hubs checkpoints rather than the channel's offset tokens. What is the correct handshake between source offsets and the streaming channel for exactly-once delivery?

#### Architectural answer

**1. Root cause / core challenge**

The firm had two checkpoints and trusted the wrong one.

- The **Event Hubs checkpoint** in Blob Storage was written lazily, about hourly.
- The **channel's offset token** was persisted every time a rowset committed in Snowflake. The docs say Snowflake stores this token but "doesn't use it" to prevent re-ingestion. The client must read the token and act on it.

On restart, the processor resumed from the hour-old blob checkpoint and re-appended an hour of events (illustrative: about 830 rows a second across all partitions). The table accepted all of them.

There is a second trap. With Event Hubs, `initialPartitionEventPosition` and the partition-initialisation handler apply **only when no checkpoint exists**. Setting a start position from Snowflake is therefore ignored while a stale blob checkpoint is present.

How to prove it:

- `getLatestCommittedOffsetToken` for each channel was about an hour ahead of the blob checkpoint.
- Duplicate counts grouped by (partition, sequence number) match that gap exactly.

**2. Production architectural fix**

1. **Clean up first.** If the rows carry `eh_partition` and `eh_seq`, rebuild the affected hour with `QUALIFY ROW_NUMBER() OVER (PARTITION BY eh_partition, eh_seq ...) = 1`. If they don't, use a business key (vehicle, event time, signal), and add those columns from now on.
2. **One named channel per Event Hubs partition,** with a deterministic name such as `telematics-hub1-p07`. Reuse it across restarts, because the token lives with the channel.
3. **Use the sequence number as the offset token.** Event Hubs documents the *offset* as unstable, and sequence numbers are monotonic per partition. Pass the batch's first and last sequence numbers to `appendRows`.
4. **The handshake on partition claim:** open the channel, read its committed token, then **drop every event with a sequence number at or below it**. This filter works even when the processor resumes from an old blob checkpoint. If you assign partitions statically, start directly at `EventPosition.fromSequenceNumber(token)`, which excludes that event.
5. **Write the Event Hubs checkpoint only after the commit.** Use `waitForCommit` with a predicate that the token has reached the batch's last sequence number, then call `updateCheckpoint`. The blob checkpoint becomes a lower bound that limits how much is replayed, never a source of truth.
6. **Ownership hand-over.** The processor's ownership expiry (one minute by default) means two pods can briefly hold one partition. Reopening a channel discards uncommitted data buffered in Snowflake. Learn exactly how the old holder is fenced from the current docs before you rely on it, and keep the filter in step 4 as your defence.
7. **Guardrails.** Snowflake clears a channel's token after **30 days** without ingestion, and the token can be lost, so the docs advise keeping your own offset as well. Keep the Event Hubs retention longer than your longest plausible outage. Add a scheduled duplicate check on (partition, sequence number).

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

- **Filter vs seek.** Filtering re-reads up to one checkpoint interval from Event Hubs. That costs bandwidth, but works with the load-balancing processor. Seeking reads nothing twice, but needs static partition assignment.
- **Waiting for commit adds latency to checkpointing,** not to ingestion. Checkpoint per batch, not per event.
- **Offset tokens give exactly-once into the table, only while partition-to-channel mapping is stable.** Repartitioning the hub breaks the mapping, so you need a planned cut-over.

#### Follow-up question and quick answer

> **Follow-up:** What if the Event Hub is recreated with more partitions?
>
> **Quick answer:** Sequence numbers restart, so the old tokens mean nothing. Drain the old hub, close its channels, and open new channels with new names. Then rely on a (partition, sequence, hub generation) key for any dedupe across the boundary.

> 🔗 **Go deeper:** [Q281. Checkpoint cadence between throttling and replay](#sa-m06/h-q281-checkpoint-cadence-between-throttling-and-replay) · [Exactly-once vs effectively-once](#de-elt-medallion/h-exactly-once-vs-effectively-once) · [Q297. Exactly-once claims in a bank's broker procurement](#sa-m06/h-q297-exactly-once-claims-in-a-bank-s-broker-procurement)

### Q724. Stream gone stale after a three-week freeze

> **Scenario.** A bank suspends the task that consumes a CDC stream on its staging table during a three-week change freeze. On return the stream reports itself stale and the MERGE pipeline cannot resume. Why do streams go stale, how does the source table's retention protect the offset, and how do you recover without a full reload?

#### Architectural answer

**1. Root cause / core challenge**

A stream stores no data. It stores an **offset**, and it computes the delta from the table's versioned history between that offset and now.

- The history only lasts as long as the source table's retention. The docs: a stream "becomes stale when its offset falls outside of the data retention period".
- When a stream goes unconsumed on a table with less than 14 days of retention, Snowflake **extends** retention to protect it. The extension goes up to `MAX_DATA_EXTENSION_TIME_IN_DAYS`, which defaults to **14** (range 0–90).
- The staging table probably kept the default 1-day retention. Twenty-one days is more than 14, so the offset fell off the end around day 14. A stale stream can't be revived; it must be recreated.
- Retention is the safety margin; the staleness date tells you how much of it is left. `SHOW STREAMS` exposes `stale_after`, which moves forward each time the stream is consumed. Nobody watched it during the freeze.

Two details matter for prevention:

- `SYSTEM$STREAM_HAS_DATA` keeps a stream fresh only while the stream is *empty*. A busy CDC table is never empty.
- The `CHANGES` clause can rebuild a delta only within Time Travel retention. With 1 day, it can't reach back 21 days.

**2. Production architectural fix**

1. **Confirm, and freeze the damage.** `SHOW STREAMS` shows `stale = true`. Record **T0** and recreate the stream at once (`CREATE OR REPLACE STREAM ... COPY GRANTS`). From T0 onwards, nothing more is lost.
2. **Close the gap from the staging table itself.** The staging rows still exist; only the stream's bookkeeping was lost. Which method you use depends on the table's shape:
   - **Append-only CDC log** (each row carries an operation and a source LSN or commit time). MERGE every row with an LSN above the target's highest applied LSN and a commit time before T0, in LSN order. Applying by LSN is idempotent, so overlapping with the new stream is harmless.
   - **Current-state mirror** (upserted in place). Hash-diff staging against the target on the primary key. Full outer join, compare `HASH()` of the non-key columns, then insert, update or delete. This scans two Snowflake tables; it doesn't re-extract from the core banking system.
   - Re-extract from the source only for the keys the diff can't settle, such as hard deletes that the mirror no longer shows.
3. **Resume the task.** Its first run consumes the new stream from T0.
4. **Prevent it next time.**
   - Freeze *deployments*, not data flow. Keep the MERGE running.
   - If consumption truly must stop, run a tiny "drain" task that copies the stream into a durable change-backlog table. That keeps the offset fresh and the changes safe for later.
   - Alert when `stale_after` is less than 3 days away.
   - Where a long pause is planned, raise `MAX_DATA_EXTENSION_TIME_IN_DAYS` on that table, knowing it holds more history in storage.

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
| Keep the MERGE running | No gap at all | Change-freeze policy must allow data jobs |
| Drain to backlog | Offset fresh, changes kept | One more table and task |
| Raise the extension to 30 | Survives longer pauses | More retained history and storage, and a compliance check |
| Longer table retention | CHANGES clause can rebuild deltas | Time Travel storage on a churny table |

Pick the drain for planned pauses. Raise the extension only for tables where history is cheap.

#### Follow-up question and quick answer

> **Follow-up:** Would a stream on a shared table from the bank's data provider have survived 14 days?
>
> **Quick answer:** Not necessarily. Streams on shared tables don't extend the provider's retention. With 7 days of retention on the provider's side, the consumer's stream goes stale after 7. Consume shared streams more often than the provider's retention.

> 🔗 **Go deeper:** [Time Travel and Fail-safe](#de-warehouse-showdown/h-time-travel-and-fail-safe) · [Q643. Orphaned slot fills storage to read-only](#sa-m13/h-q643-orphaned-slot-fills-storage-to-read-only) · [Retention, log growth and the cost to OLTP](#de-oltp-ingestion/h-retention-log-growth-and-the-cost-to-oltp)

### Q725. One stream, two statements, a starved audit table

> **Scenario.** A fashion retailer's task reads one stream in two separate statements, one INSERT into the fact table and one into an audit table, without an explicit transaction. The audit table silently misses most batches. Explain when a stream's offset advances, and how you structure consumption that feeds several targets from one stream.

#### Architectural answer

**1. Root cause / core challenge**

A stream's offset moves when a **DML transaction that reads it commits**.

- AUTOCOMMIT defaults to TRUE, so each INSERT is its own transaction.
- The first INSERT reads the stream, commits, and moves the offset to that transaction's start time.
- The second INSERT then sees only the changes that arrived in the few milliseconds between the two statements. That is usually nothing, sometimes a handful of rows.
- No error is raised, because an empty read is a valid read. "Silently misses most batches" is exactly the expected behaviour.

Two misconceptions keep this bug alive:

- **A plain SELECT never advances the offset,** so testing each statement interactively looks fine.
- **A Snowflake Scripting block's `BEGIN ... END` is not a transaction.** The docs warn that the keyword that starts a block is different from the one that starts a transaction. Wrapping the two INSERTs in a scripting block changes nothing.

How to prove it:

- Compare the fact and audit row counts for each task run.
- In query history, the second statement scans almost no rows from the stream.

**2. Production architectural fix**

Pick one of these patterns per pipeline.

1. **One statement, many targets: `INSERT ALL`.** A multi-table insert reads the stream once and writes to the fact table and the audit table in one transaction. It is the simplest fix when every target is an insert.
2. **An explicit transaction, when you need MERGE or several steps.** Inside `BEGIN TRANSACTION ... COMMIT`, the statements see the same change records (repeatable read). The offset advances once, at commit. Rules:
   - No DDL inside, because DDL implicitly commits the open transaction. That includes `CREATE TEMPORARY TABLE`.
   - Roll back on any error, so the offset doesn't move.
3. **Snapshot, then fan out.** In one transaction, insert the stream into a durable `batch_changes` table tagged with a batch ID. Then run any number of MERGEs from that table, and delete the batch only after every target succeeds. A failed audit load can be retried without losing changes.
4. **One stream per consumer.** This is Snowflake's own recommendation. Each target gets its own offset, schedule and failure domain, so the audit stream can lag or fail without starving anything. The cost is one more stream holding retention on the source.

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

**Guardrail.** Add a reconciliation check to the task graph: fact and audit counts per batch must match, otherwise alert. Add a code-review rule as well: a stream may appear in only one autocommit statement per task.

**3. Key trade-offs**

| Pattern | Best for | Watch out |
|---|---|---|
| INSERT ALL | Pure inserts | No MERGE, no deletes |
| Explicit transaction | MERGE plus audit | No DDL; one failure rolls back both |
| Batch table | Many targets, retries | Extra storage and cleanup |
| Stream per consumer | Independent SLAs | More retention held, and targets drift apart in time |

Use a stream per consumer when the targets have different owners. Use a transaction or INSERT ALL when the targets must agree exactly.

#### Follow-up question and quick answer

> **Follow-up:** Inside the explicit transaction, what happens to a change committed to the source table between the MERGE and the INSERT?
>
> **Quick answer:** Neither statement sees it, because the transaction reads a repeatable snapshot. The offset moves to the transaction's start time, so the late change appears in the next run instead of being lost.

> 🔗 **Go deeper:** [Dynamic tables](#de-warehouse-showdown/h-dynamic-tables) · [Five tools for idempotent pipelines](#de-elt-medallion/h-five-tools-for-idempotent-pipelines)

### Q726. Stream-aware task graph for 5-minute claims loads

> **Scenario.** An insurer's 40-task graph runs every 5 minutes. When one MERGE takes 8 minutes, runs overlap or are skipped and claims dashboards go stale; meanwhile 70% of runs find no new data but still wake a warehouse. How do you redesign the graph with stream-aware conditions, serverless tasks and sensible run boundaries?

#### Architectural answer

**1. Root cause / core challenge**

The graph is one scheduling unit, so its slowest statement sets the pace for all 40 tasks.

- **Skips.** The default `OVERLAP_POLICY` is NO_OVERLAP: Snowflake schedules the next root run only after every child has finished. When the graph runs longer than its schedule, the docs say "at least one run of the task graph is skipped". An 8-minute MERGE on a 5-minute schedule therefore drops every other slot, and claims data is 10 or more minutes old.
- **Overlaps.** The older `ALLOW_OVERLAPPING_EXECUTION = TRUE` is deprecated and now maps to ALLOW_CHILD_OVERLAP. A new graph instance then starts while the old MERGE is still running, so two runs fight over the same target tables.
- **Empty runs.** The root has no WHEN clause, so every run starts the warehouse. A user-managed warehouse bills a 60-second minimum on each resume. A WHEN condition, by contrast, is evaluated in the cloud services layer without a warehouse; it costs only "a nominal charge" when the task is skipped.

**How to prove it:**

- `TASK_HISTORY` shows SKIPPED states, and the gap between scheduled and actual start times.
- Graph durations against the 5-minute schedule (`COMPLETE_TASK_GRAPHS`).
- `WAREHOUSE_METERING_HISTORY` shows a resume every 5 minutes, while the MERGEs report zero affected rows in 70% of runs.

**2. Production architectural fix**

1. **Stop the bleeding.** Set the root back to NO_OVERLAP and put `USER_TASK_TIMEOUT_MS` on the slow MERGE, so a runaway run fails and alerts instead of silently eating slots.
2. **Split the graph by freshness domain.** Make, say, five graphs (claims, policy, payments, reference, reporting), each with its own root and streams. The slow policy MERGE can then no longer delay the claims branch that feeds the dashboards.
3. **Make each root stream-aware.**
   - Use a triggered task: no SCHEDULE, and a WHEN clause such as `SYSTEM$STREAM_HAS_DATA('a') OR SYSTEM$STREAM_HAS_DATA('b')`. Triggered tasks have been GA since July 2024.
   - They run at most every 30 seconds by default, and `USER_TASK_MINIMUM_TRIGGER_INTERVAL_IN_SECONDS` can lower that to 10.
   - A 12-hour health check keeps quiet streams from going stale.
   - Check the current docs on triggered roots for graphs; otherwise keep `SCHEDULE = '5 MINUTES'` plus the WHEN clause.
   - The function avoids false negatives but can return TRUE on an empty stream, so every MERGE must be harmless on empty input.
4. **Go serverless where the load is bursty.**
   - Omit WAREHOUSE and set `TARGET_COMPLETION_INTERVAL`, which serverless triggered tasks require. Snowflake sizes each run from recent runs to finish within it.
   - Bound the size with `SERVERLESS_TASK_MIN_STATEMENT_SIZE` and `SERVERLESS_TASK_MAX_STATEMENT_SIZE` (defaults XSMALL and XXLARGE). Once a task reaches the maximum, the interval is ignored.
   - The docs steer workloads that must not fail to user-managed tasks on a dedicated warehouse, so keep the claims MERGE there if finance treats it as critical.
5. **Fix the 8-minute MERGE.**
   - Deduplicate the stream first (`QUALIFY ROW_NUMBER()`).
   - Add a date predicate on the target so the join prunes micro-partitions.
   - Split new claims (append) from changed claims (MERGE).
   - Consume each stream inside one explicit transaction.
6. **Set run boundaries and observability.**
   - Set `TASK_AUTO_RETRY_ATTEMPTS` on the root (0–30, default 0), and keep `SUSPEND_TASK_AFTER_NUM_FAILURES` (default 10).
   - Add a finaliser task, which runs after all others "complete or fail to complete", to write a freshness watermark and notify on failure.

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
| Triggered roots | No empty warehouse wake-ups; lower latency | Bursty runs; false positives still start the graph |
| Serverless tasks | Right-sized per run, no idle warehouse | Docs advise against for must-not-fail work; size caps needed |
| Smaller graphs | Slow branches stop blocking fast ones | More roots, watermarks and alerts to own |
| Overlap allowed | Graph keeps its cadence | Concurrent writers on one table; only for idempotent, disjoint work |

#### Follow-up question and quick answer

> **Follow-up:** If 70% of runs are empty, why not just move the schedule to 15 minutes?
>
> **Quick answer:** That cuts empty wake-ups but triples latency when claims do arrive, and it does nothing about an 8-minute MERGE holding the graph. A triggered root skips empty runs at near-zero cost and starts within about 30 seconds of new data.

> 🔗 **Go deeper:** [Idempotency: the property that makes retries boring](#de-elt-medallion/h-idempotency-the-property-that-makes-retries-boring) · [Which trigger?](#de-elt-medallion/h-which-trigger)

### Q727. Full refreshes behind a fourfold Dynamic Tables bill

> **Scenario.** A media company replaces 25 stream-and-task pipelines with Dynamic Tables at a 1-minute target lag, and credits jump fourfold. Refresh history shows most refreshes are FULL rather than INCREMENTAL. Which query constructs forced full refreshes, and how do you choose refresh modes, target lags and where to cut the pipeline?

#### Architectural answer

**1. Root cause / core challenge**

The old pipelines processed only stream deltas. The new tables recompute their whole definition whenever a base table changes, and at a 1-minute lag a busy source changes every minute.

**The refresh mode is locked at creation.** With the default `REFRESH_MODE = AUTO`, Snowflake resolves the mode once, at creation, and never re-evaluates it. ALTER cannot change it, so a table that resolved to FULL stays FULL.

**Typical ported SQL that blocks incremental refresh** (from the documented list):

- `CURRENT_TIMESTAMP() AS loaded_at` or `UUID_STRING()` in SELECT. Non-deterministic functions are fine in WHERE, HAVING or QUALIFY, not in SELECT.
- EXCEPT or MINUS anti-joins, `WHERE EXISTS` subqueries, and LIMIT or TOP.
- ROLLUP, CUBE or GROUPING SETS for dashboard subtotals.
- Outer joins with non-equality predicates, such as a range join on `event_ts BETWEEN valid_from AND valid_to`.
- UDTFs, which always force FULL.
- Session functions such as CURRENT_ROLE.
- A few window forms: the docs list PERCENT_RANK, DENSE_RANK and RANK with sliding frames, and ANY_VALUE.
- An upstream FULL dynamic table, which stops AUTO resolving downstream tables to incremental.
- A base table without change tracking.

**How to prove it:**

- `SHOW DYNAMIC TABLES` returns `refresh_mode` and `refresh_mode_reason`. It is the only place to see the reason.
- `DYNAMIC_TABLE_REFRESH_HISTORY` gives `refresh_action` (FULL, INCREMENTAL, NO_DATA, REINITIALIZE) and a `STATISTICS` object with copied rows and execution time.

**2. Production architectural fix**

1. **Cut the lag first.**
   - Set each lag to what its consumer actually reads: 10 or 15 minutes for most dashboards, 1 minute only where a live view needs it.
   - Make intermediates `TARGET_LAG = DOWNSTREAM`.
   - Short lags on rarely changing sources only add NO_DATA checks, which bill as cloud services above 10% of daily warehouse credits.
2. **Rewrite each FULL table against its reason.**
   - Drop `loaded_at`, or carry the source's own timestamp.
   - Turn EXCEPT into an equality LEFT JOIN with an IS NULL filter.
   - Pre-expand range dimensions to a daily grain, so the join becomes an equality on the date key.
   - Replace UUID keys with a hash of the natural key.
   - Move subtotals into the BI layer.
   - Persist UDTF output in its own table.
3. **Recreate with an explicit mode.**
   - Use `REFRESH_MODE = ADAPTIVE` (GA on 2026-07-30). It refreshes incrementally and reinitialises when a rebuild is cheaper, so it suits sources with occasional bulk loads.
   - Use INCREMENTAL where you want creation to fail if a blocking construct creeps back.
   - Since 2026-11-20, AUTO resolves to ADAPTIVE for new incremental-capable tables, but existing tables keep their old mode, so you must recreate them (CREATE OR REPLACE or CREATE OR ALTER).
   - Budget one full initialisation per table. Set an `INITIALIZATION_WAREHOUSE`, which ADAPTIVE reinitialisations use, so they don't block steady-state refreshes.
4. **Keep FULL on purpose where it wins.** Small dimensions, and tables where most rows change every cycle, are cheaper to recompute. Give them long lags.
5. **Cut the pipeline at stable layers.**
   - Use dynamic tables for declarative joins and aggregates.
   - Keep streams and tasks where logic is procedural, writes to several targets, or needs non-deterministic keys.
   - Freeze old history with `FROZEN WHERE` (formerly `IMMUTABLE WHERE`), so refreshes touch only the active region.
6. **Guardrails.**
   - A CI step fails any deploy where `refresh_mode = 'FULL'` for a table not on an allowlist.
   - Give each domain its own refresh warehouse with a budget alert.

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

- **Longer lag against freshness.** This is the biggest saving, and it is a product decision, not an engineering one, so get it signed off.
- **ADAPTIVE against INCREMENTAL.** ADAPTIVE protects you from a costly incremental refresh after a bulk load. INCREMENTAL gives a hard failure that guards the SQL.
- **Rewrites.** Hash keys and pre-expanded dimensions change semantics; test against the old outputs.
- **Recreation.** Each recreate costs one full reinitialisation; schedule it off-peak.
- **Dynamic tables against streams and tasks.** Less code and orchestration, against explicit control of transactions and side effects.

#### Follow-up question and quick answer

> **Follow-up:** Would switching everything to ADAPTIVE have avoided the bill?
>
> **Quick answer:** No. ADAPTIVE has the same query requirements as INCREMENTAL, so a table with EXCEPT or a UDTF still cannot be incremental. ADAPTIVE only chooses between incremental and rebuild for queries that already qualify.

> 🔗 **Go deeper:** [Dynamic tables](#de-warehouse-showdown/h-dynamic-tables) · [5. Snowflake: a dynamic table instead of a scheduled rebuild](#de-warehouse-showdown/h-5-snowflake-a-dynamic-table-instead-of-a-scheduled-rebuild)

### Q728. Six-level Dynamic Table chain misses 5-minute SLA

> **Scenario.** A logistics operator's six-level chain of Dynamic Tables promises 5-minute freshness to the control tower, yet the final table regularly lags by 25 minutes during the morning peak. Explain how target lag composes through a chain and competes for warehouse capacity, and how you would actually guarantee the freshness SLA.

#### Architectural answer

**1. Root cause / core challenge**

The docs are blunt: "Target lag is best-effort, not a guarantee." Three mechanisms turn a 5-minute target into 25 minutes.

1. **Lag is end to end.** It is measured against the base tables at the root of the pipeline, not against the direct upstream table. The final table's 5 minutes must cover all six refreshes.
2. **Refreshes run in sequence.** Snowflake refreshes in dependency order and keeps snapshot consistency across the pipeline, so every level reads the same point in time. Level 6 cannot start until level 5 has refreshed to that data timestamp. If a refresh is still running when the next is due, Snowflake waits rather than starting a concurrent one, so a slow cycle pushes the next one back.
3. **The warehouse is shared at peak.** At 07:00 the chain competes with the BI and ELT load on one warehouse. Each refresh queues before it runs.

Illustrative arithmetic: 6 levels × (90 s queued + 120 s running) = 21 minutes, plus waiting for the next cycle, gives 25 minutes. One level that resolved to FULL makes it worse.

**How to prove it:**

- `INFORMATION_SCHEMA.DYNAMIC_TABLES()` gives `time_within_target_lag_ratio` and `maximum_lag_sec`. The docs say a ratio below 0.90 means the table usually misses its target.
- `DYNAMIC_TABLE_REFRESH_HISTORY` gives, per level, `STATISTICS.queuedTimeMs` against `executionTimeMs`, `COMPLETION_TARGET` against `refresh_end_time`, and `refresh_action`.
- `WAREHOUSE_LOAD_HISTORY` shows queued load between 07:00 and 09:00.

**2. Production architectural fix**

1. **Split the budget.** Give 300 seconds across the levels: for example 40 seconds each for six levels, plus scheduling slack. Measure which level breaks its share; usually one or two levels hold most of the time.
2. **Isolate compute.**
   - Point the control-tower tables (`WAREHOUSE = tower_wh`) at a dedicated warehouse, with no BI and no ad hoc work on it.
   - Size it for the slowest level's peak delta.
   - Make it multi-cluster if parallel branches refresh together, and set an `INITIALIZATION_WAREHOUSE` so reinitialisations never block the chain.
3. **Flatten the chain.**
   - Six levels usually mirror old staging steps. Fold pure projections and filters into their consumer, aiming for three levels.
   - Every level removed is one fewer sequential refresh and one fewer queue wait.
4. **Make every level incremental** (ADAPTIVE or INCREMENTAL), and check `refresh_mode_reason`. A single FULL level breaks the budget.
5. **Set the lags properly.**
   - Make intermediates DOWNSTREAM, so they refresh only when the final table needs them.
   - Set the final table's lag below the promise (say 3 minutes; the minimum is 60 seconds), because target lag is a goal, not an SLO.
   - A downstream table cannot be given a shorter lag than a fixed upstream lag.
6. **Shrink the active data.** Freeze shipments older than a few days with `FROZEN WHERE`, so peak refreshes touch only live shipments.
7. **Design a hot path if 5 minutes is contractual.** Serve the control tower from a shallow one- or two-level table over the last few hours of events, and leave the deep chain to serve history at a longer lag.
8. **Monitor and publish freshness.**
   - Alert when the final table's lag passes 4 minutes or its ratio drops below 0.9.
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
| Dedicated warehouse | Removes queueing at peak | Credits for a warehouse that runs all morning |
| Fewer levels | Shorter sequential path | Bigger, harder-to-test SQL per table |
| Lower final lag | Headroom against the promise | More refreshes and change checks |
| Hot path | Contractual freshness | A second model to reconcile with history |

Choose differently if the 5 minutes is aspirational: then publish the as-of time and accept 10 minutes at peak.

#### Follow-up question and quick answer

> **Follow-up:** Why not set every level's target lag to 1 minute?
>
> **Quick answer:** Lag is measured from the root, so the sequential path of six refreshes still sets the floor. Shorter lags only add refresh attempts and NO_DATA checks, and Snowflake waits for a running refresh rather than overlapping it. Removing queueing and levels shortens the path; tighter lags don't.

> 🔗 **Go deeper:** [Dynamic tables](#de-warehouse-showdown/h-dynamic-tables) · [Warehouse sizing, auto-suspend and multi-cluster policies](#de-warehouse-showdown/h-warehouse-sizing-auto-suspend-and-multi-cluster-policies)

### Q729. Late-arriving usage billing with auditable re-runs

> **Scenario.** A greenfield usage-billing pipeline for a SaaS vendor must aggregate 300 million metered events a day, absorb events arriving up to 48 hours late, and produce invoices finance can audit and re-run. Do you build it with Dynamic Tables, Streams and Tasks, or materialized views, and why?

#### Architectural answer

**1. Root cause / core challenge**

The three requirements pull in different directions.

- **Volume.** 300 million events a day is about 3,500 a second on average (300,000,000 ÷ 86,400). Peaks will be higher.
- **Mutability.** Any day stays open for 48 hours of late events.
- **Immutability.** An invoice must be a frozen result of a known, replayable input set.

That rules out using "always current" objects for the invoice itself.

- **Materialized views fail on shape.** They query a single table with no joins, so they cannot join contracts and rate cards. They allow no UDFs, no HAVING and no CURRENT_TIMESTAMP, support only a set of aggregates, cannot sit on views or dynamic tables, and need Enterprise Edition. The docs say their data "is always current", which is exactly what an audit re-run cannot use.
- **Dynamic tables suit provisional usage.** Incremental GROUP BY absorbs late rows as ordinary changes. But a dynamic table's content at a past moment survives only in Time Travel: at most 90 days on Enterprise, and Fail-safe is not user-recoverable. That is too short for invoice disputes.
- **Streams and tasks give explicit boundaries.** You get run IDs, transactions and side effects, which is what a period close needs.

**So the answer is a hybrid:** a dynamic table for running usage, and a task-driven, insert-only invoice run.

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
   - Append-only `raw_events` with `event_id`, `event_ts`, `ingested_at` and the raw payload, clustered on event date.
   - Producers retry, so deduplicate by `event_id` downstream; never update raw.
2. **Provisional usage.**
   - A dynamic table (ADAPTIVE) does `QUALIFY ROW_NUMBER()` dedupe, then GROUP BY tenant, meter and day, with a target lag of 15 minutes for the usage portal.
   - Add `FROZEN WHERE (usage_date < CURRENT_DATE() - 3)`. Refreshes then touch only the open late window, not 300 million rows a day of history.
   - The docs don't spell out what happens to new base rows that fall inside a frozen region, so the invoice path below must not depend on it.
3. **Invoice run.**
   - A task fires after period end plus the 48-hour grace and a safety margin.
   - It writes an `invoice_run` row: run ID, period, the `ingested_at` cutoff, rate-card version, code version, row count and a checksum.
   - It computes `invoice_lines` directly from raw rows `WHERE event_ts` is in the period `AND ingested_at <= cutoff`, joined to the versioned rate card.
   - The cutoff makes the input deterministic for as long as raw is retained, independent of Time Travel.
4. **Re-runs.** A re-run is a new run ID with the same cutoff and rate-card version, and it must reproduce the checksum. A corrected run is a new run, and finance marks which one is issued. Nothing is updated in place.
5. **Late beyond 48 hours.**
   - A stream on `raw_events` feeds a task that picks up rows with `event_ts` in a closed period and `ingested_at` after its cutoff.
   - It writes them as adjustment lines on the next invoice.
   - Stream consumption commits with the insert, so each late event is billed once.
6. **Controls.**
   - No UPDATE or DELETE grants on invoice tables.
   - Time Travel on them for operational slips.
   - Raw kept for the contractual dispute period.
   - A daily reconciliation compares provisional usage with invoiced totals per tenant.

**3. Key trade-offs**

| Option | Fits | Fails |
|---|---|---|
| Materialized views | Single-table speed-ups | No joins; always current, so no replay |
| Dynamic tables | Provisional usage, late data, little code | No versioned outputs; audit via Time Travel only |
| Streams and tasks | Period close, adjustments, exactly-once handover | More code and orchestration to own |
| Hybrid | Both freshness and audit | Two paths to reconcile every day |

#### Follow-up question and quick answer

> **Follow-up:** Finance corrects a rate card after invoices went out. What happens?
>
> **Quick answer:** You publish a new rate-card version and run a new invoice run with the same cutoff. The difference is issued as a credit or debit note against the original invoice, which is never mutated. The audit trail then shows both runs, their versions and checksums.

> 🔗 **Go deeper:** [Exactly-once vs effectively-once](#de-elt-medallion/h-exactly-once-vs-effectively-once) · [Q225. Event sourcing or CRUD for a 7-year audit trail](#sa-m05/h-q225-event-sourcing-or-crud-for-a-7-year-audit-trail)

## Private Link, Entra identity and secure data sharing (Q730–Q737)

### Q730. Internal stage traffic bypasses Snowflake Private Link

> **Scenario.** A UK building society turns on Azure Private Link to its Snowflake account and blocks public access with a network policy. Queries work, but large result downloads and internal-stage PUT and GET fail or still use the internet. What did the design miss about internal stages and client hostnames, and how do you fix it?

#### Architectural answer

**1. Root cause / core challenge**

The design made one hostname private. Snowflake clients talk to two.

1. **The service endpoint** (account URL, regionless URL, OCSP URL) goes through the account's private endpoint. That is why queries work.
2. **The internal stage** is a Snowflake-managed Azure storage account, `<name>.blob.core.windows.net`. It holds the user, table and named stages.
   - PUT and GET move files directly between the client and that blob endpoint.
   - Large query results are fetched from the same STAGE endpoints. Snowflake's connectivity guide notes that clients can fetch small results but fail on large ones (over 100 KB) without access to "all STAGE endpoints".

**Why the network policy didn't help.** It controls access to the Snowflake service only. The docs state that on Azure "you cannot use a network rule to restrict access to the internal stage". So the stage stayed public, and clients resolved its public IP. Where egress to Azure Storage was open, traffic crossed the internet; where the firewall blocked it, PUT, GET and large fetches failed. That explains both symptoms.

**How to prove it:**

1. `nslookup` each STAGE host from `SYSTEM$ALLOWLIST_PRIVATELINK` on a client network: it returns a public IP.
2. Firewall logs show port 443 to Azure Storage public ranges.
3. A 50 KB result succeeds where a 5 MB result fails.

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

1. **Enable stage Private Link** (Business Critical or higher, which the account already needs for Private Link).
   - Set `ENABLE_INTERNAL_STAGES_PRIVATELINK = TRUE`, then read the stage storage account's resource ID from `SYSTEM$GET_PRIVATELINK_CONFIG`. The function reference spells the key `privatelink-internal-stage`; the Azure guide writes `privatelink_internal_stage`.
   - Register the subscription with the Microsoft.Storage resource provider.
2. **Create and authorise the endpoint.**
   - Create a private endpoint in the hub to that storage account, with target sub-resource `blob`.
   - Authorise it with `SYSTEM$AUTHORIZE_STAGE_PRIVATELINK_ACCESS('<endpoint resource ID>')`, and confirm with `SYSTEM$GET_STAGE_PRIVATELINK_AUTHORIZED_ENDPOINTS`.
3. **DNS for the stage.**
   - Add `<stage account>.privatelink.blob.core.windows.net` to the society's central privatelink.blob zone, linked to the resolver VNet.
   - Snowflake warns that the first authorisation creates the public CNAME, so enable **Fallback to Internet** on the zone first.
4. **DNS for the service.**
   - Every value the function returns must resolve to the account endpoint's IP: account and regionless URLs, `privatelink_ocsp-url`, the Snowsight URLs, and the dashed variants if the account name has an underscore.
   - Allow port 443, and port 80 for OCSP checks.
   - Verify with `snow connection test`.
5. **Proxies.** Exempt these hosts from the corporate proxy, or make it resolve through the private zones; otherwise it resolves them publicly.
6. **Close the public stage path.**
   - Inventory the public stage users first: Azure Data Factory, the Power BI service and any SaaS tool.
   - Then run `SYSTEM$BLOCK_INTERNAL_STAGES_PUBLIC_ACCESS()`, or its `_WITH_EXCEPTION` variant for named CIDRs (Azure only).
   - Check the result with `SYSTEM$INTERNAL_STAGES_PUBLIC_ACCESS_STATUS()`.
7. **Tighten the network policy.** Allow a network rule of `TYPE = AZURELINKID`, with the LinkID from `SYSTEM$GET_PRIVATELINK_AUTHORIZED_ENDPOINTS`, so only the approved endpoint reaches the service.
8. **Guardrail.** An hourly probe from each client network runs a PUT, a GET and a 5 MB fetch, and alerts on public resolution.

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

- **Blocking public stage access** closes the gap, but it can break managed services such as Data Factory. Snowflake warns about this, so stage the cut-over.
- **The exception list** keeps one SaaS tool working, but it is an internet path the regulator will query.
- **A second endpoint, DNS records and probes** add endpoint charges and operational work; each extra VNet needs its own endpoint or a route to the hub.

#### Follow-up question and quick answer

> **Follow-up:** Why not just allow the stage's public hostname on the firewall and skip the second endpoint?
>
> **Quick answer:** Traffic would still reach a public storage endpoint over the internet, and the stage could never be locked to private access, which fails the society's "no public data path" control. The private endpoint lets you block public access and prove it with the status function.

> 🔗 **Go deeper:** [The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain) · [Q110. On-premises 403s after storage goes private](#sa-m03/h-q110-on-premises-403s-after-storage-goes-private) · [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round)

### Q731. Snowsight blank pages after Private Link

> **Scenario.** After a defence-sector manufacturer moves Snowflake to Private Link, drivers and ETL tools connect fine over ExpressRoute, but Snowsight users get blank pages and sign-in loops from every office. Walk me through your triage of the hostnames, DNS records and network policy that the browser path depends on.

#### Architectural answer

**1. Root cause / core challenge**

Drivers and Snowsight use different hostnames, and the project resolved only the drivers' names.

- **Drivers** use `privatelink-account-url` (or the regionless account URL) and the OCSP URL. Snowflake's Azure guide tells you to resolve exactly those, so they work.
- **Snowsight** depends on more keys from `SYSTEM$GET_PRIVATELINK_CONFIG`:
  - `snowsight-privatelink-url` (regional);
  - `regionless-snowsight-privatelink-url`, which Snowsight also uses internally to reach the account.

  Users sign in at `app-<org>-<account>.privatelink.snowflakecomputing.com` or `app.<region>.privatelink.snowflakecomputing.com`. If those names are missing from DNS, or resolve publicly, the page shell loads but its API calls fail. That is the blank page.
- **The sign-in loop is SAML.** The SAML2 integration's `SAML2_SNOWFLAKE_ISSUER_URL` and `SAML2_SNOWFLAKE_ACS_URL` default to the account's legacy public URL unless someone sets them. Snowflake also says SSO "works with only one account URL at a time". Entra posts the assertion to the public ACS URL, the network policy rejects the public path, and the browser bounces back to the login page.

"Every office" points at shared infrastructure: a conditional forwarder covering only the account record, or a web proxy that resolves names itself and sends browsers to the public endpoint, which server-side drivers bypass.

**How to prove it:**

- From an office PC, run `nslookup` on each value from `SYSTEM$ALLOWLIST_PRIVATELINK` (the `SNOWSIGHT_DEPLOYMENT*` and `SNOWFLAKE_DEPLOYMENT*` entries). Each should return the private endpoint's IP.
- In the browser's developer tools, the Network tab shows which host fails and whether the failure is DNS or HTTP.
- In `LOGIN_HISTORY`, failed Snowsight attempts with an empty `CLIENT_PRIVATE_LINK_ID` arrived over the public path.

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

1. **Inventory the names.** As ACCOUNTADMIN, run `SYSTEM$GET_PRIVATELINK_CONFIG()` and `SYSTEM$ALLOWLIST_PRIVATELINK()`. List every Snowsight, account, regionless and OCSP host. If the account name contains an underscore, add the hyphenated names too (`privatelink-dashed-urls-for-duo`).
2. **Fix DNS at the source of truth.**
   - Create records for every name in the `privatelink.snowflakecomputing.com` private DNS zone.
   - Point on-premises resolvers at the DNS Private Resolver inbound endpoint with one conditional forwarder for that zone. Don't hand-copy host records into on-premises DNS, because they drift.
   - Catch: with the whole zone forwarded, a missing name returns NXDOMAIN with no public fallback, so step 1's inventory matters.
3. **Proxy and PAC.** Exempt `*.privatelink.snowflakecomputing.com` from the web proxy and from TLS inspection, so browsers resolve through internal DNS and connect directly over ExpressRoute.
4. **SAML cut-over.**
   - `ALTER SECURITY INTEGRATION` to set the issuer and ACS URL to the privatelink account URL (with `/fed/login` on the ACS).
   - Update the Entra enterprise app's Identifier and Reply URL to the same values.
   - SSO serves only one account URL at a time, so it is a single cut-over for everyone. Publish the privatelink Snowsight URL as the only bookmark; `app.snowflake.com` is the public path.
5. **Network policy.**
   - Allow the private endpoint by `AZURELINKID`. Get the LinkID from `SYSTEM$GET_PRIVATELINK_AUTHORIZED_ENDPOINTS`.
   - Block `0.0.0.0/0` with a separate rule. Private-endpoint rules don't affect public traffic, so the block has to be explicit.
   - Test on one user before the account, and keep a break-glass user (see [Q733](#sa-m15/h-q733-scim-leavers-kept-local-passwords-and-grants)).
   - `SYSTEM$ENFORCE_PRIVATELINK_ACCESS_ONLY` (Business Critical) comes later. Snowflake warns that it blocks SCIM and SaaS callers that can't use private connectivity.
6. **Guardrails.** A synthetic check from each office resolves every inventoried name and loads Snowsight; CI diffs the config output against the DNS zone.

```sql
CREATE NETWORK RULE allow_pe MODE = INGRESS TYPE = AZURELINKID VALUE_LIST = ('<link-id>');
CREATE NETWORK RULE block_public MODE = INGRESS TYPE = IPV4 VALUE_LIST = ('0.0.0.0/0');
CREATE NETWORK POLICY np_private
  ALLOWED_NETWORK_RULE_LIST = ('allow_pe') BLOCKED_NETWORK_RULE_LIST = ('block_public');
ALTER USER pilot_user SET NETWORK_POLICY = np_private;   -- then the account
```

Shape only; check the current docs.

**3. Key trade-offs**

- **Zone forwarding against per-host records.** Forwarding the zone keeps one owner, but makes every missing name a hard failure. Per-host records fail softly but drift.
- **Proxy bypass.** It loses TLS inspection for Snowflake; compensate with `LOGIN_HISTORY` and `ACCESS_HISTORY`.
- **Single SSO URL.** Remote staff without ExpressRoute or VPN lose Snowsight. That is the point for a defence supplier, but plan VDI access before the cut-over.

#### Follow-up question and quick answer

> **Follow-up:** Can a few overseas contractors keep using public Snowsight with SSO while everyone else goes private?
>
> **Quick answer:** Not on one account: SAML SSO binds to a single account URL, and the network policy blocks the public path anyway. Give them VDI or VPN into the private path.

> 🔗 **Go deeper:** [On-premises to Azure: conditional forwarders](#az-private-endpoints-dns/h-on-premises-to-azure-conditional-forwarders) · [DNS forwarding loop between resolver and on-premises](#sa-m03/h-q119-dns-forwarding-loop-between-resolver-and-on-premises) · [The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain)

### Q732. ADLS firewall 403s on Snowflake external stages

> **Scenario.** A pharmaceutical distributor's storage team disables public access on the ADLS Gen2 account behind its Snowflake external stages, and every load fails with 403. Do you allow Snowflake's Azure subnets on the storage firewall or adopt outbound private connectivity, and how do you prove to the auditor that the data never crosses the public internet?

#### Architectural answer

**1. Root cause / core challenge**

A storage integration authenticates as Snowflake's multi-tenant Entra app. That service principal holds Storage Blob Data Reader on the account. It then reaches the storage account's **public endpoint** from Snowflake's own VNet, in Snowflake's subscription. Identity was never the problem; the network path is.

The two options are not interchangeable with the setting the storage team chose:

- **Allowing Snowflake's subnets** uses virtual network rules from `SYSTEM$GET_SNOWFLAKE_PLATFORM_INFO`. Those rules only work when public network access is **"Enabled from selected networks"**. With **Disabled**, Learn is explicit: traffic "will be allowed only through a private endpoint". So option 1 means reopening the public endpoint to a list of subnets.
- **Resource instance rules and trusted-service exceptions** don't help. Resource instances must be in your own tenant, and Snowflake isn't a trusted Azure service.

**How to prove the cause.** In `StorageBlobLogs`, the failing requests show `StatusCode` 403 with the Snowflake app in `RequesterAppId`. Check `StatusText` too. A network denial typically reads differently from an RBAC mismatch, so confirm which one you have before changing roles.

**2. Production architectural fix**

**Choose outbound private connectivity if you are on Business Critical.** It is GA on Azure for external stages, Snowpipe automation and external volumes, and it lets the storage team keep **Disabled**.

1. **Provision the blob endpoint.** As ACCOUNTADMIN, run `SYSTEM$PROVISION_PRIVATELINK_ENDPOINT` with the storage account's resource ID, its blob hostname and the `blob` subresource. Snowflake's guide shows `blob`; it doesn't document `dfs`, so stages use the blob host.
2. **Approve it on the storage account.** Snowflake creates the private endpoint in its own subscription; you approve the pending connection under **Private endpoint connections**. Wait until `SYSTEM$GET_PRIVATELINK_ENDPOINTS_INFO` shows `APPROVED`.
3. **Switch the integration.** Set `USE_PRIVATELINK_ENDPOINT = TRUE` on the storage integration; stages inherit it. Test with a small `COPY INTO`.
4. **Snowpipe.** Provision a second endpoint for the `queue` subresource and create a notification integration with `USE_PRIVATELINK_ENDPOINT = TRUE`. That property can't be unset later; you would drop and re-create the integration.
5. **Mind the limits.**
   - Five outbound private endpoints per account, and ones deprovisioned in the last seven days still count.
   - One endpoint per subresource.
   - Billing per endpoint plus data processed (`OUTBOUND_PRIVATELINK_ENDPOINT`, `OUTBOUND_PRIVATELINK_DATA_PROCESSED`).
   - Not supported for OneLake.
6. **Guardrail.** An Azure Policy denies `publicNetworkAccess` other than Disabled on regulated storage, and an alert fires on any newly approved private endpoint connection.

**If you are on Standard or Enterprise**, the subnet route is the only one, and it is a risk acceptance:

- Set the account to "Enabled from selected networks".
- Add a rule for every subnet ID the function returns.
- Re-check the list on a schedule.

Traffic stays on the Azure backbone through a service endpoint, but the public endpoint is open to those subnets.

```sql
SELECT SYSTEM$PROVISION_PRIVATELINK_ENDPOINT(
  '/subscriptions/<sub>/resourceGroups/rg-data/providers/Microsoft.Storage/storageAccounts/stpharmaraw',
  'stpharmaraw.blob.core.windows.net', 'blob');
-- approve in Azure, then:
ALTER STORAGE INTEGRATION si_raw SET USE_PRIVATELINK_ENDPOINT = TRUE;
SELECT SYSTEM$GET_PRIVATELINK_ENDPOINTS_INFO();
```

Shape only; check the current docs (the guide sets the property at creation; confirm `ALTER` support).

**Evidence pack for the auditor:**

| Claim | Evidence |
|---|---|
| No public path exists | `publicNetworkAccess = Disabled`, plus the Azure Policy compliance record |
| Snowflake uses Private Link | The approved private endpoint connection and its Activity Log entry; `SYSTEM$GET_PRIVATELINK_ENDPOINTS_INFO` |
| Every read came privately | `StorageBlobLogs`: Snowflake's app ID with private `CallerIpAddress` values (also check `TrafficClassification`), and no successful public-IP requests |
| Volumes reconcile | `COPY_HISTORY` bytes against the outbound data-processed usage |

**3. Key trade-offs**

- **Outbound private connectivity.** It needs Business Critical, and the endpoint and per-GB charges are new costs. You also carry a five-endpoint budget shared with external volumes and functions.
- **Subnet rules.** Free and quick, but they reopen the public endpoint. Snowflake can change the subnet list, and the auditor's "never public" statement becomes "public endpoint, Azure backbone only".
- **Copying data into a Snowflake internal stage instead.** That moves the problem rather than solving it: internal stages need their own private endpoints.

#### Follow-up question and quick answer

> **Follow-up:** Snowflake's private endpoint lives in Snowflake's subscription. Doesn't that weaken your control?
>
> **Quick answer:** You still hold three locks: you approve or reject the connection on your storage account, RBAC scopes the integration's service principal, and `STORAGE_ALLOWED_LOCATIONS` limits paths. Rejecting the endpoint connection cuts Snowflake off immediately, which is a cleaner kill switch than editing subnet rules.

> 🔗 **Go deeper:** [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Proving SQL private endpoint traffic crosses the firewall](#sa-m03/h-q113-proving-sql-private-endpoint-traffic-crosses-the-firewall) · [Snowflake, Databricks SQL and Fabric](#de-warehouse-showdown)

### Q733. SCIM leavers kept local passwords and grants

> **Scenario.** A university provisions Snowflake users from Entra ID through SCIM with SAML sign-in, yet a joiner-mover-leaver audit finds 300 leavers who still had Snowflake access for weeks. They had local passwords and roles granted by hand. How do you make Entra the single source of identity and role membership, without locking out break-glass access?

#### Architectural answer

**1. Root cause / core challenge**

SCIM can only manage what it owns, and SAML only controls one door.

- **Ownership.** Snowflake's Entra guide says users and roles must be owned by the `run_as_role` (`AAD_PROVISIONER`); otherwise "updates fail". These users were probably created by hand before SCIM, or matched on `userName` without an ownership transfer, so Entra's `active = false` (which maps to `DISABLED`) failed on every cycle.
- **Scope.** A user who was never assigned to the Entra app is never in scope, so Entra never deprovisions them.
- **Doors.** SAML protects only the SSO path. A local password is a second door that Entra knows nothing about. Disabling the Entra account closed the SAML door and left the password door open.
- **Roles.** A role granted by hand with `GRANT ROLE ... TO USER` is invisible to SCIM. Only group-to-role memberships pushed by Entra are reconciled.

**How to prove it:**

- `ACCOUNT_USAGE.USERS`: `OWNER <> 'AAD_PROVISIONER'`, `HAS_PASSWORD = TRUE`, `DISABLED = FALSE`.
- Join that to `LOGIN_HISTORY`, where `FIRST_AUTHENTICATION_FACTOR` was the password after the leave date.
- `GRANTS_TO_USERS` where `GRANTED_BY` isn't the provisioner.
- Entra provisioning logs for failed updates.

Both views can lag by up to two hours.

**2. Production architectural fix**

1. **Contain today.**
   - `ALTER USER ... SET DISABLED = TRUE` for the 300; a disabled user can't log in or run queries.
   - Unset their passwords and revoke hand grants.
   - Review `ACCESS_HISTORY` for what they read after leaving. It may be a data-protection incident.
2. **Adopt every human into SCIM.**
   - Assign all staff through Entra groups. The provisioning service doesn't expand nested groups, so assign the groups that directly contain the users.
   - `GRANT OWNERSHIP ON USER ... TO ROLE AAD_PROVISIONER COPY CURRENT GRANTS` for pre-existing users. Snowflake states there is no automatic transfer.
   - Keep the matching attribute stable: a UPN change breaks the link.
3. **Roles from groups only.**
   - Entra groups pushed by SCIM become roles owned by the provisioner.
   - Grant privileges to separate access roles, then `GRANT ROLE access_role TO ROLE <scim group role>`.
   - Revoke every direct user grant, and alert on new ones.
4. **One door for humans.**
   - Account-level authentication policy: `AUTHENTICATION_METHODS = ('SAML')` with your integration named.
   - A separate policy `FOR ALL SERVICE USERS` for key-pair, OAuth or workload identity (see [Q735](#sa-m15/h-q735-replacing-a-leaked-service-password-on-aks)).
   - Set `TYPE = PERSON` or `SERVICE` on every user. Snowflake's deprecation of single-factor passwords was scheduled to reach all users between August and October 2026, with dates varying by account. Check the Strong Authentication Hub for yours.
5. **Break-glass without a back door.**
   - Two named `PERSON` users, not owned by SCIM, each with a user-level policy that allows `PASSWORD` with MFA. This follows Snowflake's guidance: user-level policies override the account's.
   - Store their credentials in a sealed vault process.
   - Alert on any login by them.
   - Test them quarterly, including when Entra is unavailable.
6. **Keep SCIM healthy.**
   - Alert on provisioning quarantine.
   - Rotate the SCIM token before its six-month expiry.
   - Give the SCIM integration its own network policy for Entra's addresses. If you later enforce privatelink-only access, Snowflake warns that SCIM must have a private path.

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

Shape only; check the current docs.

**3. Key trade-offs**

- **SAML-only for humans.** It removes the password door, but an Entra outage now means only break-glass access. That is acceptable if break-glass is rehearsed.
- **Groups-only roles.** Auditable, but every exception needs an Entra group; publish a fast request route so research grants don't bypass it.
- **Disable versus delete.** Disabling keeps ownership and audit history; transfer object ownership before any delete.
- **Deprovisioning speed.** Leavers now drop out within a provisioning cycle, not weeks. For urgent exits, also run Provision on demand, or disable the user directly.

#### Follow-up question and quick answer

> **Follow-up:** A professor's SCIM-managed role was granted extra privileges by hand. Will SCIM strip them?
>
> **Quick answer:** No. SCIM manages users, roles and memberships, not privileges on the role. Detect direct privilege grants to SCIM roles in `GRANTS_TO_ROLES` and route them through access roles under change control.

> 🔗 **Go deeper:** [The leaver runbook: revoke, don't wait](#sec-tokens/h-6-the-leaver-runbook-revoke-don-t-wait) · [Shared SQL admin to Entra-only and just-in-time access](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access) · [Break-glass and PIM design](#sec-interview-tier3/h-q49-design-break-glass-access-and-privileged-identity-management-for-vaultpay-s-entra-tenant-and-azure-estate)

### Q734. Power BI SSO to Snowflake through External OAuth

> **Scenario.** A retailer's auditor flags that every Power BI report queries Snowflake through one shared service account that can read all regions, so row access policies never see the user. Design Entra SSO for Power BI through External OAuth, explain how token claims map to users and roles, and what breaks for scheduled refreshes.

#### Architectural answer

**1. Root cause / core challenge**

A row access policy evaluates against the session: `CURRENT_USER()`, or the roles in it. When every query arrives as one service account whose role sees all regions, the policy faithfully returns all rows. The bug is the identity, not the policy.

Two more facts shape the design:

- **Entra SSO for the Snowflake connector is DirectQuery-only.** Import refresh always runs as one stored credential.
- **The shared account is also on borrowed time.** Snowflake's deprecation of single-factor passwords blocks passwords for non-human users, and Learn says the connector's username/password mode will be deprecated.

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

1. **Users must exist first.** SCIM from Entra provisions every report viewer with `LOGIN_NAME` equal to their UPN, plus a default role and warehouse (see [Q733](#sa-m15/h-q733-scim-leavers-kept-local-passwords-and-grants)).
2. **Create the External OAuth integration.**
   - `EXTERNAL_OAUTH_TYPE = AZURE`.
   - The tenant's issuer URL; Snowflake stresses the trailing slash must match exactly.
   - The Entra JWKS URL.
   - The Power BI connector audiences on `analysis.windows.net`.
   - `TOKEN_USER_MAPPING_CLAIM = 'upn'` and `SNOWFLAKE_USER_MAPPING_ATTRIBUTE = 'login_name'`. Use `email_address` instead if the UPN matches email.

   ACCOUNTADMIN, ORGADMIN, GLOBALORGADMIN and SECURITYADMIN are blocked by default; keep them blocked.
3. **Roles.** The session opens with the user's **default role**, or the connector's Role option if that role is granted to the user. Secondary roles stay off unless `EXTERNAL_OAUTH_ANY_ROLE_MODE` is enabled. Pick one rule:
   - Write policies on `CURRENT_USER()` against a region-entitlement table fed from Entra groups.
   - Or give everyone one BI role and test region roles with `IS_ROLE_IN_SESSION` only after enabling secondary roles. Test that path before relying on it.
4. **Power BI side.**
   - A Fabric administrator enables the **Snowflake SSO** tenant setting. It can take up to an hour to apply.
   - Model owners set OAuth2 data source credentials and tick "End users use their own OAuth2 credentials when accessing this data source via DirectQuery".
5. **Network.** Snowflake says private connectivity works only through a Power BI **gateway**. Without one, your network policy must allow the Azure ranges Power BI connects from. For a privatelink-only account, use a gateway on the private network.
6. **Retire the shared account.** Disable it after the cut-over. `LOGIN_HISTORY` should then show `OAUTH_ACCESS_TOKEN` logins under real user names.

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

Shape only; check the current docs.

**What breaks for scheduled refresh:**

| Mode | Who Snowflake sees | Consequence |
|---|---|---|
| DirectQuery with SSO | Each viewer | Policies work; more concurrent queries on the warehouse |
| Import refresh | The stored credential (the owner's OAuth, a key pair, or a service principal) | Policy filters for the refresher, not the viewer |
| Import with a person's OAuth | That person | Refresh fails when they leave or lose the role |

For Import models:

- Refresh as a dedicated `TYPE = SERVICE` identity. The connector supports key pair, service principal and Fabric workspace identity.
- Give it a role scoped to exactly what the model may hold.
- Re-impose per-viewer filtering with **Power BI RLS** on `USERPRINCIPALNAME()`. Record in the control matrix that Snowflake no longer enforces per-viewer rows there.

**3. Key trade-offs**

- **DirectQuery with SSO.** It is truthful enforcement, but query latency becomes Snowflake latency, and per-user sessions reduce cache sharing. Size a separate multi-cluster BI warehouse.
- **Import with Power BI RLS.** Fast and cheap, but RLS now lives in two places. Generate both from one entitlement table.
- **Composite models.** Keep sensitive facts in DirectQuery and dimensions in Import.
- **Gateway.** It adds an operational component, but it is the only private path.

#### Follow-up question and quick answer

> **Follow-up:** A user's UPN changes after a marriage. What happens?
>
> **Quick answer:** The token's `upn` no longer matches `LOGIN_NAME`, so login fails with "incorrect username or password". The SCIM link also breaks on a UPN change, so update the Snowflake user's login name in the same change, or map on an immutable claim through a custom attribute.

> 🔗 **Go deeper:** [Row-level security bypassed by the owner role](#sa-m13/h-q624-row-level-security-bypassed-by-the-owner-role) · [Scopes, app roles and groups](#sec-entra-authz/h-scopes-app-roles-and-groups-three-different-questions) · [Data contracts, quality, governance and FinOps](#de-quality-governance)

### Q735. Replacing a leaked service password on AKS

> **Scenario.** A leaked notebook exposes a Snowflake service password from a fintech's 60 pipelines on AKS, and security now bans passwords for workloads. Compare key-pair authentication with Entra-issued tokens through External OAuth backed by managed identities, covering rotation, blast radius, network policy binding and audit attribution. Which do you roll out first?

#### Architectural answer

**1. Root cause / core challenge**

The leak is a symptom. The real defect is **one long-lived, shareable secret behind 60 workloads**:

- Every pipeline has the same blast radius.
- Rotating means a 60-way coordinated restart.
- `LOGIN_HISTORY` can't tell pipeline 7 from an attacker.

A third option now exists and is usually better: Snowflake **workload identity federation (WIF)** has been GA since August 2025.

- A `TYPE = SERVICE` user trusts a token the workload already has. For AKS, Snowflake documents the **OIDC** path: the cluster's issuer URL, the subject `system:serviceaccount:<ns>:<sa>`, and a projected service-account token with audience `snowflakecomputing.com`.
- No secret is stored anywhere, and no Entra app registration is needed.
- Minimum drivers include Python 3.17.0, JDBC 3.26.0, .NET 4.8.0 and Spark Connector 3.1.7.

Passwords for service users are also going away regardless. Snowflake's deprecation phase for all users was scheduled for August to October 2026, so the leaked account is probably `LEGACY_SERVICE` or a mis-typed `PERSON`.

**How to scope the breach:**

- `LOGIN_HISTORY` for that user where `FIRST_AUTHENTICATION_FACTOR` is the password, grouped by `CLIENT_IP`, from the notebook's first exposure.
- `ACCESS_HISTORY` and `QUERY_HISTORY` for those sessions.

**2. Production architectural fix**

1. **Contain (hours).**
   - Reset the password and kill sessions.
   - Bind a user-level network policy that allows only the AKS egress: its NAT Gateway IPs, or its private endpoint LinkID.
   - Open an incident for the data the attacker's IPs read.
2. **One identity per pipeline.** Create 60 `TYPE = SERVICE` users, each with a least-privilege role and its own network policy. Attribution comes from this step, whatever the method.
3. **Roll out WIF first** on every pipeline whose driver meets the minimum version. Pin each pipeline to its own Kubernetes service account.
4. **Key pair as the bridge** for pipelines on older drivers or tools without WIF.
   - Use a 2048-bit RSA key or larger, encrypted with AES-256.
   - Keep it in Key Vault, mounted through the Secrets Store CSI driver.
   - Rotate with `RSA_PUBLIC_KEY_2`: set the new key, roll pods, unset the old one. Or use named key pairs, which add expiry and role restriction; check their status.
5. **External OAuth with managed identities only where a tool speaks OAuth but not WIF.** It needs an Entra app with `session:role:` app roles, an integration that maps the app token to a user, and managed identities granted those roles. It is secretless but has more moving parts than WIF, and Snowflake's Azure guide documents only the `upn` mapping, so test the app-only claim mapping.
6. **Guardrails.**
   - An authentication policy `FOR ALL SERVICE USERS` that drops `PASSWORD`.
   - Secret scanning on notebooks.

```sql
CREATE USER svc_ledger_etl TYPE = SERVICE DEFAULT_ROLE = r_ledger_etl
  WORKLOAD_IDENTITY = (TYPE = OIDC
    ISSUER  = 'https://<region>.oic.prod-aks.azure.com/<tenant-id>/<uuid>/'
    SUBJECT = 'system:serviceaccount:ledger:ledger-etl');
CREATE NETWORK RULE aks_egress MODE = INGRESS TYPE = IPV4 VALUE_LIST = ('203.0.113.10/32');
CREATE NETWORK POLICY np_ledger_etl ALLOWED_NETWORK_RULE_LIST = ('aks_egress');
ALTER USER svc_ledger_etl SET NETWORK_POLICY = np_ledger_etl;
```

The IP is illustrative. Shape only; check the current docs.

| | Key pair | External OAuth with managed identity | WIF on AKS |
|---|---|---|---|
| Secret to store | A private key | None | None |
| Rotation | Manual, two slots or named keys | Automatic: tokens are short-lived | Automatic: projected tokens refresh |
| Blast radius if stolen | Until rotated | Token lifetime | Token lifetime, one service account |
| Network binding | User policy | User policy (integration-level policy support is described inconsistently in the docs; test it) | User policy |
| Attribution | Per user; key fingerprint in `DESC USER` | Per user; `AUTHORIZING_INTEGRATION_NAME` in `LOGIN_HISTORY` | Per user; `HAS_WORKLOAD_IDENTITY` in `USERS` |

**3. Key trade-offs**

- **WIF.** It removes the secret class entirely, but it ties trust to the cluster's OIDC issuer. Rebuilding a cluster changes the issuer, so put user updates in the cluster runbook. Azure-type WIF doesn't support impersonation.
- **Key pair.** Universal and quick, but still a secret: the leak risk moves to a key file.
- **External OAuth.** Central Entra governance (app roles, assignments, sign-in logs), but more configuration to get wrong. Choose it where Entra must be the single kill switch.

**Order:** contain, then per-pipeline users, then WIF, then key pair only as a bridge, then External OAuth by exception.

#### Follow-up question and quick answer

> **Follow-up:** An attacker gets shell in one pod. What can they do under WIF?
>
> **Quick answer:** They can use that pod's projected token until it expires, as that one service user. The user's role and network policy bound the damage. Revoke by removing the `WORKLOAD_IDENTITY` from the user or disabling it, with no rotation across the other 59 pipelines.

> 🔗 **Go deeper:** [Workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) · [AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod) · [Leaked resource key to Entra-only access](#sa-m07/h-q307-leaked-resource-key-to-entra-only-access)

### Q736. Delivering datasets to 120 customers across clouds

> **Scenario.** A logistics data provider must deliver daily datasets to 120 retail customers; a third have no Snowflake account and many sit in other regions or clouds. Compare secure data sharing with listings and replication, reader accounts, and exports of Parquet or Iceberg to the customers' own storage, covering who pays for compute, entitlements and revocation.

#### Architectural answer

**1. Root cause / core challenge**

"Use data sharing" answers only part of this. Three boundaries split the 120 customers, and each one changes who pays and how revocation works:

- **Region and cloud.** Snowflake's docs are explicit: "A direct share works only with accounts in the same region." Customers in other regions or clouds need a **listing with Cross-Cloud Auto-Fulfillment**, or a replication group that you run yourself.
- **No Snowflake account.** About 40 customers (a third of 120) can't import a share. They need a **reader account** that you own and pay for, or files delivered to their own storage.
- **Who holds the copy.** With a share or listing, customers query your data in place on their own warehouses, and you can revoke. With an export, they own a copy.

**How to prove the split.** Tabulate the 120 customers by account, region, cloud and preferred interface (SQL or files). The design follows from those counts.

**2. Production architectural fix**

1. **Define entitlements once, at the provider.** Create one entitlements table that maps each customer account to datasets and row scope. Expose each dataset as a **secure view** joined on `CURRENT_ACCOUNT()`, which is the pattern Snowflake documents for sharing to many consumers. Test each customer's slice with the `SIMULATED_DATA_SHARING_CONSUMER` session parameter before you ship it.
2. **Snowflake customers (about 80): private listings with auto-fulfilment.**
   - Publish one listing per product, not per customer. Snowflake keeps "one copy of the dataset per region; and not a copy per consumer".
   - You pay fulfilment compute, per-region storage and egress. Customers pay for their queries.
   - After the daily load, call `SYSTEM$TRIGGER_LISTING_REFRESH`. Interval refreshes can be set from one minute to eight days.
   - The first refresh has a default 10 TB limit, auto-fulfilment isn't available on trial accounts, and accounts that signed up through a cloud marketplace fulfil only within that cloud.
   - Private listings can't be replicated by hand; keep replication groups for regions where you run your own account anyway.
3. **Customers who want SQL but have no Snowflake account: reader accounts.**
   - The provider owns and pays for each reader account, and its warehouses "can consume an unlimited number of credits", so put a resource monitor and a statement timeout on every one, and price that compute into the contract.
   - Reader accounts are read-only: no loading and no DML. They are created in your region and edition, the default cap is 75 per provider, and you, not Snowflake, give their users support.
4. **Customers who want files: export to their storage.** Choose between:
   - Parquet unloaded nightly with `COPY INTO` a location in their storage;
   - an **Iceberg table** on an external volume in their storage account, so they can read it with any Iceberg engine. Granting cross-tenant access on Azure is shape only; check the current docs.
   You pay for the unload compute and the egress. They pay for their storage and their queries.
5. **Data residency.** Before data is copied into a new geography, the docs say to confirm no legal restriction applies. Record that check per region.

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
| Listing with auto-fulfilment | Customer queries; provider pays to replicate | Remove the consumer; row filters wait for the next refresh in remote regions | Per-region storage and egress |
| Reader account | Provider | You own the account | Default cap of 75; credits are unlimited unless monitored |
| Parquet or Iceberg export | Provider pays to unload; customer pays to query | Stop delivering; deletion is contractual | Copies can't be recalled |

Evidence differs too: `LISTING_ACCESS_HISTORY` shows which objects and columns listing consumers read (up to 2 days' latency, one year retained); exports leave no trace.

#### Follow-up question and quick answer

> **Follow-up:** A customer in another cloud cancels at 17:00. When do they actually lose the data?
>
> **Quick answer:** Remove them from the listing's consumers first: that is the cut-off to rely on, and you should time it in a drill. Deleting their entitlements row also works, but in a remote region it takes effect only after the next auto-fulfilment refresh, so your refresh interval is the worst-case revocation time for that lever. Anything they have already copied into their own tables is beyond your reach, so the contract has to cover it.

> 🔗 **Go deeper:** [FinOps per platform, without prices](#de-warehouse-showdown/h-finops-per-platform-without-prices) · [OpenSharing: share the table, not a copy](#de-delta-streaming/h-opensharing-share-the-table-not-a-copy) · [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty)

### Q737. Governing a consented-data share as provider

> **Scenario.** A bank shares a secure view of consented customer data with a fintech partner, whose administrator grants the imported database to every role. Internal audit asks the bank to prove only two columns and consented customers are exposed, and to revoke within one hour. How do you govern the share as provider?

#### Architectural answer

**1. Root cause / core challenge**

The partner's administrator did nothing unusual. Granting `IMPORTED PRIVILEGES` on the imported database to account roles is exactly how a consumer opens a share to its users. **A provider controls what goes into the share, not who inside the consumer account reads it.**

This has two consequences:

- **Role-based logic doesn't travel.** For a consumer, Snowflake returns NULL from `CURRENT_ROLE()`, `CURRENT_USER()` and secure UDFs in a provider's policy, so masking keyed on role names is meaningless.
- **The guarantee must be in the content.** The view must physically return only two columns and only consented rows to the partner's account, whoever runs the query. The levers that work across the boundary are `CURRENT_ACCOUNT()`, and shared **database roles** checked with `IS_DATABASE_ROLE_IN_SESSION`.

**Proving the current state, from the provider side:**

- `SHOW GRANTS TO SHARE` lists every object in the share. Confirm it holds only the view, with no base tables.
- `GET_DDL` on the view proves its column list and its consent join.
- With `SIMULATED_DATA_SHARING_CONSUMER` set to the partner's account, run a count. It should equal the number of consented customers in the consent table.
- A **direct** share gives you no consumer query history. The data sharing usage views cover listings only.

**2. Production architectural fix**

1. **Now: shrink the share to the contract.** Rebuild the secure view so it projects exactly the two agreed columns. Inner-join it to the consent table, filtered on active consent and `partner_account = CURRENT_ACCOUNT()`. Shares accept only secure views by default (`SECURE_OBJECTS_ONLY`), so keep that setting.
2. **Split by purpose with database roles if needed.** If the partner has two uses, grant each view to its own shared database role. The partner still decides which of its roles get each one, but now you control what each role can contain. Shared database roles don't support future grants, so add objects to them explicitly.
3. **Move from a direct share to a private listing for the same account.** `LISTING_ACCESS_HISTORY` then records every consumer query against the listing's objects, with the columns accessed, a query token and, since October 2026, predicate detail. Latency is up to 2 days and retention one year, so treat it as audit evidence, not alerting. Write into the data agreement that the partner keeps its own `ACCESS_HISTORY` and grant records.
4. **Revocation runbook, with two levers:**
   - **One customer withdraws consent:** set their consent row inactive. The next query excludes them, because the view joins live.
   - **The whole partner:** remove the account from the share (`ALTER SHARE ... SET ACCOUNTS` without it) or revoke the view from the share. The docs say removal "instantly invalidates" the database the consumer created.
   Both take seconds, so the one-hour target is about people: a named owner, a pre-approved change and a break-glass role, timed in a quarterly drill.
5. **Continuous evidence.** Run a daily task that:
   - stores the hash of the view's DDL, the `SHOW GRANTS TO SHARE` output and the simulated-consumer count against the consent count;
   - alerts on any drift.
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

Keep the consent table in the shared database. A view that reads another database needs that database's usage granted to the share too; check the current docs.

**3. Key trade-offs**

- **Content control against partner experience.** Two columns and live consent filtering are provable. Richer data would need the partner's grants to be right, and you can't audit those.
- **Direct share against private listing.** A listing gives you consumer-side query evidence, with latency of up to 2 days. A direct share is simpler but leaves you blind to how the data is used.
- **Revocation scope.** Every lever stops **future** reads. Rows the partner has already copied into its own tables remain, so you need contractual deletion and the right to audit.

#### Follow-up question and quick answer

> **Follow-up:** The partner wants a third column, date of birth, for fraud checks only. How do you add it without its whole company seeing it?
>
> **Quick answer:** Don't ship the raw column. Share a secure function or view that returns a derived answer, such as "age over 18" or a match flag, under a separate database role. The bank still can't control the partner's grants, so the contract and the listing's access history must cover who uses it.

> 🔗 **Go deeper:** [Masked salaries inferred from a named replica](#sa-m12/h-q566-masked-salaries-inferred-from-a-named-replica) · [Lineage: the family tree of every column](#de-quality-governance/h-lineage-the-family-tree-of-every-column) · [Authorisation models: RBAC, ABAC and ReBAC](#sec-entra-authz/h-authorisation-models-rbac-abac-and-rebac)

## Open tables and interop: Iceberg, Horizon Catalog and OneLake (Q738–Q742)

### Q738. Spark writes failing on Snowflake-managed Iceberg

> **Scenario.** A home-improvement retailer moves to Snowflake-managed Iceberg v3 tables, with variant columns and deletion vectors, so its Spark team can share the data. Spark reads through Horizon Catalog's Iceberg REST API work, but Spark jobs that write corrections back fail. Why, and how do you divide table ownership and write paths between engines?

#### Architectural answer

**1. Root cause / core challenge**

**Correct the premise first.** When Iceberg v3 went GA on 7 May 2026, the release note said external engines could read Snowflake-managed v3 tables through Horizon but could not yet write to them. Since **26 May 2026**, external-engine writes through Horizon are GA for Snowflake-managed **v2 and v3** tables. So in December 2026 a failed write is not a blanket "read-only" rule. It is one of the documented conditions below, or the Spark client itself.

Check these, most likely first:

1. **Converted tables.** If the retailer "moved" by converting existing externally managed tables to Snowflake-managed, the docs say you can't write to a converted table from an external engine, and vended credentials don't work for converted tables.
2. **Privileges.**
   - Spark's role needs SELECT, INSERT, UPDATE, DELETE and TRUNCATE on the table, plus usage on the database and schema.
   - The role that **owns** the table must keep USAGE on the external volume. Without it, every request for vended credentials fails.
3. **The engine's v3 support.**
   - Writing deletion vectors needs a recent Iceberg runtime, reportedly 1.8 or later.
   - Writing **variant** from Spark reportedly needs Spark 4.0 with Iceberg 1.10 or later.
   - So a Spark 3.5 runtime can read the table but fail on writes. Check these versions against the Apache Iceberg release notes and your runtime.
   - If the team uses Fabric Spark through a OneLake shortcut rather than Horizon, Learn says `variant` columns are dropped from the virtual Delta table, so that path can't round-trip them at all.
4. **Operations Horizon refuses.**
   - equality deletes;
   - CTAS from the engine, or a base location set in CREATE;
   - branches, tags and snapshot rollback;
   - writes to dynamic tables;
   - writes to **shared** tables, for example if the Spark team connects to a consumer account that imports the data through a listing.
5. **Network policy.** A network policy set at user level isn't supported with Horizon's Iceberg REST endpoint.

**How to prove it:**

- The Spark error: a 403 means privileges, a credential failure the volume grant, a type error the runtime.
- Whether the table was converted, its `ICEBERG_VERSION` from `GET_DDL`, and the cluster's Iceberg JAR version.

**2. Production architectural fix**

1. **Fix the failure you can prove.** Grant DML to one dedicated Spark role, on named tables only. Restore the owner's USAGE on the volume. Pin the Spark and Iceberg runtimes that support the v3 features you use. If a table was converted, create it again as a native Snowflake-managed table.
2. **Give each table one primary writer.** Iceberg commits are optimistic. If Snowflake's MERGEs and tasks and Spark's correction jobs all commit to one hot table, long Spark jobs lose commit races and retry, and the business order of changes becomes accidental. So:
   - **Gold tables**: Snowflake writes them, and Spark only reads.
   - **Corrections**: Spark appends to a corrections table that it owns. It can be Snowflake-managed but written only by Spark, through Horizon.
   - **Applying them**: a Snowflake task MERGEs the corrections into gold, idempotently, keyed on a correction ID.
   You keep one writer per table, the order is auditable, and gold's Time Travel holds every change.
3. **Where Spark must write in place,** set the write mode deliberately: `write.update.mode`, `write.delete.mode` and `write.merge.mode`. Use copy-on-write, or merge-on-read that produces deletion vectors, and never equality deletes. Keep Spark jobs short so commit windows stay small.
4. **Leave maintenance to the owner.** Treat snapshot expiry and compaction as the owning catalog's job, not Spark's. The docs list snapshot rollback from an external engine as unsupported.
5. **Guardrails.**
   - A CI job writes to a canary table through Horizon on every runtime upgrade.
   - Write grants are reviewed per table.
   - A register records each table's owning engine.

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
| Snowflake owns gold, Spark writes a corrections table | One writer, ordered and auditable | Corrections land a task-interval later |
| Spark writes gold in place through Horizon | Immediate | Commit races; v3 feature gaps per engine |
| Externally managed table, with Spark's catalog owning commits | Spark-native | Snowflake becomes a reader or catalog-linked writer, with different limits |

#### Follow-up question and quick answer

> **Follow-up:** A Spark MERGE produced deletion vectors. Will a Snowflake stream on that table see clean updates?
>
> **Quick answer:** Don't assume so. The docs warn that, on v2 tables, copy-on-write or merge-on-read writes can make a stream show an update as a DELETE followed by an INSERT. Test the stream's output on your v3 table, and make downstream MERGEs key-based and idempotent, so either shape produces the same result.

> 🔗 **Go deeper:** [Running platforms together: Iceberg, UniForm and catalogs](#de-warehouse-showdown/h-running-platforms-together-iceberg-uniform-and-catalogs) · [Optimistic concurrency: how two writers agree](#de-delta-streaming/h-optimistic-concurrency-how-two-writers-agree) · [Deletion vectors](#de-delta-streaming/h-deletion-vectors-crossing-out-a-line-instead-of-reprinting-the-book)

### Q739. Open engine bypassing masking via storage

> **Scenario.** A bank exposes Snowflake data to open-source engines through Horizon Catalog's Iceberg REST API, and the data protection officer finds one engine reading the Parquet files straight from storage, bypassing every masking policy. Which controls belong to the catalog and which to storage, and how do you close that hole?

#### Architectural answer

**1. Root cause / core challenge**

Masking and row access policies are **query-time** rules. Snowflake evaluates them only when a request comes through Snowflake. The Parquet files hold cleartext. Snowflake's own Scan Plan documentation says it "cannot enforce data privacy on users who have direct access to the underlying storage". So this engine wasn't exploiting a Horizon bug: it holds a storage identity (a role assignment, an account key or a SAS) that should never have existed.

Even engines that use the catalog get policies enforced only through one of two paths:

- **Snowflake Connector for Spark.** Spark only. It routes queries on protected tables through Snowflake over JDBC, so policies apply to reads and writes.
- **The Scan Plan API** (Open preview, Enterprise Edition, Iceberg SDK 1.11 or later). Horizon evaluates the policies and hands the engine a temporary, **policy-filtered dataset**, written to your external volume and deleted after 24 hours.

The Horizon access page notes that its plain sample code "doesn't enforce data protection policies". So any engine on neither path must not be given protected tables at all.

**How to prove it:**

- In `StorageBlobLogs`, look for reads on the table paths whose `RequesterObjectId` isn't the Snowflake external volume's service principal, or whose `AuthenticationType` is AccountKey or SAS.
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

- **The catalog decides who may see which rows and columns:** Snowflake roles, masking and row access policies, short-lived vended credentials, and `ACCESS_HISTORY`.
- **Storage decides who may touch bytes at all:** Azure RBAC, Shared Key, SAS, network rules and storage logs.

The rule: **only Snowflake's identity may read the files.**

1. **Contain.**
   - Remove the engine's role assignment on the storage account.
   - Rotate the account keys.
   - Find who granted the access, and why.
2. **Lock storage to Snowflake's identity.**
   - Grant data access only to the external volume's application (`DESC EXTERNAL VOLUME` shows it), scoped to the container.
   - Platform admins get just-in-time access through PIM, never standing data roles.
   - Set `allowSharedKeyAccess` to false, so account SAS and service SAS are denied, and enforce it with the built-in policy "Storage accounts should prevent shared key access" set to Deny.
   - Test Horizon's vended-credential reads in a non-production account first.
   - Watch the control-plane roles too: Contributor and Storage Account Contributor can list keys.
3. **Route every engine through an enforcement path.**
   - Spark uses the connector.
   - Other engines use Scan Plan, while it remains preview and only after your risk sign-off.
   - Otherwise, publish **physically de-identified** tables for open engines: masked or tokenised at write time, so the bytes themselves are safe. Keep raw tables invisible to those engines' roles.
4. **Consider removing customer storage entirely.**
   - Snowflake storage for Iceberg (`EXTERNAL_VOLUME = SNOWFLAKE_MANAGED`, GA June 2026) means no bank identity holds the files.
   - In exchange, external engines' storage API calls are billed to you, and you lose your own account-level controls.
5. **Detect, continuously.** Send a diagnostic setting to Log Analytics and alert on any non-Snowflake principal. Remember that Scan Plan's temporary datasets live in the same volume, so they are covered by the same lock.

```kusto
// Shape only. Reads on the lake by anyone except Snowflake's principal
StorageBlobLogs
| where AccountName == "stbanklake" and OperationName in ("GetBlob","ReadFile")
| where AuthenticationType in ("AccountKey","SAS")
   or RequesterObjectId != "<snowflake-volume-sp-object-id>"
| summarize reads=count() by RequesterObjectId, AuthenticationType, CallerIpAddress
```

**3. Key trade-offs**

- **Storage lockdown breaks shortcuts.** Every engine must go through Horizon, and its scans may cost Snowflake compute.
- **Scan Plan is preview.** It has 24-hour dataset expiry, no aggregation or join pushdown between protected tables, and the latest snapshot only.
- **De-identified copies.** They are safe for any engine but duplicate storage and need a pipeline.
- **Snowflake storage.** It removes the hole by design, at the cost of control and of API charges for external engines.

#### Follow-up question and quick answer

> **Follow-up:** The engine's owner says it needs direct access because it reads a converted table. Is that legitimate?
>
> **Quick answer:** The docs do say converted tables need direct object-storage access, because vended credentials don't work for them. That is a reason to rebuild the table as a native Snowflake-managed table, not to grant storage access. Until then, keep protected columns out of that table.

> 🔗 **Go deeper:** [Row-level security bypassed by the owner role](#sa-m13/h-q624-row-level-security-bypassed-by-the-owner-role) · [Azure ABAC: receipt images readable only within the merchant](#sec-entra-authz/h-6-azure-abac-receipt-images-readable-only-within-the-merchant) · [Identity is the perimeter](#sec-zero-trust/h-identity-is-the-perimeter)

### Q740. One Iceberg estate across three engines

> **Scenario.** A greenfield insurer wants one Iceberg estate shared by Snowflake, Spark in Fabric and a Databricks team, and an engineer proposes Snowflake Open Catalog. Compare Snowflake-managed tables under Horizon, externally managed tables through catalog-linked databases, and another catalog owning commits. Who owns writes, and what changes when Open Catalog is not an option?

#### Architectural answer

**1. Root cause / core challenge**

Iceberg makes the files neutral, but every table still has exactly one **catalog of record**: the service that does the atomic swap to the next metadata file. Two catalogs registering the same table means two diverging histories. So the design question is **which catalog owns which table, and which engine writes it**, not which product wins.

**Open Catalog is off the table for this insurer.** Snowflake's docs say customers without an existing Open Catalog account can't sign up for their first one, and they point new customers to **Horizon Catalog**. Existing Open Catalog customers keep it. A greenfield insurer is a first-time customer, so it has three real options:

| Model | Commits owned by | Snowflake | Databricks | Fabric |
|---|---|---|---|---|
| **A. Snowflake-managed under Horizon** | Horizon | Native read and write | Spark reads and writes through Horizon's Iceberg REST API (GA for v2 and v3) | OneLake interop (GA January 2026) or shortcut, read as Delta |
| **B. Unity Catalog-managed, through a catalog-linked database** | Unity Catalog | Catalog-linked database: auto-sync (30 s default) and DML writes (GA since Oct 2025) | Native | Mirrored catalog or shortcut, read only |
| **C. Self-hosted Apache Polaris** | Your Polaris | Catalog-linked database | Iceberg REST client | Shortcut, read only |

The gaps to check:

- Horizon's docs list Unity Catalog as "not announced" and Fabric as "in development" among its supported catalogs.
- Catalog-linked databases don't sync remote access control, and don't support replication, cloning or equality deletes.
- Unity Catalog accepts external v3 writes only as copy-on-write or deletion vectors.
- Fabric reads Iceberg through virtual Delta metadata. Learn says v3 types such as `variant` are dropped, equality deletes make conversion fail, it isn't supported on private-link workspaces, and source updates should be less frequent than one every 2 minutes.
- Learn notes that a Snowflake catalog integration that authenticates to Databricks with an Entra service principal can't use Private Link.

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

1. **Assign tables by who produces them, domain by domain:**
   - **Claims, policy and finance gold**, built by Snowflake SQL: Snowflake-managed under **Horizon** (model A).
   - **Fraud features and ML outputs**, built by the Databricks team: **Unity Catalog** managed Iceberg (model B). Snowflake reads them through a catalog-linked database.
   - **Fabric's operational marts**: Fabric-owned Delta in OneLake. Fabric reads the other two estates through shortcuts or mirroring, and writes neither. Keep v3-only types out of any table Fabric must read, or publish a projection without them.
2. **One writer per table by default.** Other engines may write a table only through its owning catalog. Snowflake writing to a Unity Catalog table through the catalog-linked database is safe for commits, because Unity Catalog serialises them. Never register the same metadata path in a second catalog.
3. **Mirror governance, because access control doesn't federate.**
   - Catalog-linked databases don't import Unity Catalog grants, so define Snowflake roles for those tables explicitly.
   - Policies on Horizon tables apply to external engines only through the Spark connector or Scan Plan, as in [Q739](#sa-m15/h-q739-open-engine-bypassing-masking-via-storage).
4. **If one neutral catalog is a hard requirement,** self-host Apache Polaris. You then run its availability, backups, authentication and upgrades. Budget for that as a platform team, not a side project.
5. **Write a table-ownership register.** For each table, record the owning catalog, the writing engine, the Iceberg format version and the allowed delete modes. Make CI reject a job that writes a table its engine doesn't own.

**3. Key trade-offs**

- **Model A** gives Snowflake governance and policies a single home, but non-Snowflake writers depend on Horizon's feature list.
- **Model B** suits Databricks-heavy teams. Snowflake gives up cloning and replication on those tables, and grants are maintained twice.
- **Self-hosted Polaris** is vendor-neutral, but it is now your service, with its own on-call.
- **Mixed ownership**, the recommendation, adds a register and cross-catalog reads. It avoids both lock-in to one engine and split-brain commits.

#### Follow-up question and quick answer

> **Follow-up:** Fabric Spark wants to write directly to the claims gold table. Do you allow it?
>
> **Quick answer:** Not by default. Fabric Spark would have to commit through Horizon as an external Iceberg REST client, with a supported Iceberg runtime and its own Snowflake role, and that path isn't documented as a first-class Fabric integration yet. Have it write to its own corrections table, and let the gold table's owner merge them in.

> 🔗 **Go deeper:** [Running platforms together: Iceberg, UniForm and catalogs](#de-warehouse-showdown/h-running-platforms-together-iceberg-uniform-and-catalogs) · [Unity Catalog: one front desk for every table](#de-delta-streaming/h-unity-catalog-one-front-desk-for-every-table) · [The real question: one platform, two or three?](#de-warehouse-showdown/h-the-real-question-one-platform-two-or-three)

### Q741. Removing the nightly Snowflake to OneLake copy

> **Scenario.** A manufacturing group runs finance on Snowflake and operations on Fabric, and copies 6 TB a night from Snowflake into OneLake with pipelines that take four hours and double storage. Compare OneLake–Snowflake interop through Iceberg tables, Fabric mirroring of Snowflake, and shortcuts. Which removes the copy, and what happens to freshness, Snowflake compute and governance?

#### Architectural answer

**1. Root cause / core challenge**

The pipeline is a second materialisation. Every night a Snowflake warehouse reads and unloads 6 TB, and Fabric rewrites it as Parquet: credits for a full read, two copies, and yesterday's numbers. The real question is where the one copy lives and which engine owns writes. The three options differ in kind:

- **Iceberg interop removes the copy.** Snowflake's release notes list bidirectional access with Fabric as GA from 30 January 2026. A Snowflake database linked to a **Snowflake database item** writes its Snowflake-managed Iceberg tables straight into OneLake, and Fabric reads the same files as Delta through metadata virtualisation.
- **Mirroring (GA) is still a copy**, just a managed one: it replicates managed tables into OneLake Delta continuously, using Snowflake streams.
- **A shortcut is only a pointer to storage** (ADLS, S3, GCS, OneLake). It cannot reach a native Snowflake table, whose files you never see.

Prove today's cost from `WAREHOUSE_METERING_HISTORY` for the unload warehouse and the landing lakehouse's OneLake storage.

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

1. **Sort the 6 TB by table:** curated gold tables operations really uses, and the long tail.
2. **Gold tables: Snowflake-managed Iceberg in OneLake.**
   - Link a database through the Snowflake database item and re-create the needed tables in it as Iceberg tables. Snowflake keeps write ownership; Fabric reads through the SQL analytics endpoint or Direct Lake.
   - Learn's constraints:
     - Same Azure region for the Fabric capacity and the Snowflake account.
     - Two tenant settings on: service principals can use Fabric APIs, and external apps can access OneLake.
     - Public network only; Private Link-protected workspaces are not supported.
   - Conversion limits: Iceberg v3 `variant` columns are dropped, equality deletes fail, `bucket` transforms are ignored, and tables need fewer than 5,000 commits. Use `timestamp_ltz`, and test Snowflake-written `INT64` and decimal columns (Learn notes a type-width issue).

   ```sql
   -- Shape only - check the current docs. FIN_OL is linked to Fabric and its default external volume is in OneLake.
   CREATE ICEBERG TABLE FIN_OL.GOLD.GL_BALANCES
     CATALOG = 'SNOWFLAKE'
     AS SELECT * FROM FINANCE.GOLD.GL_BALANCES;
   ```

3. **Long tail: mirror only the tables you need.**
   - Fabric replication compute is free, and mirroring storage is free up to 1 TB per capacity unit (64 TB on an F64).
   - Snowflake still bills warehouse and cloud services credits for reading changes; point mirroring at the warehouse that already writes the tables.
   - Limits: 1,000 tables, views synced every 12 hours, about 1 TB of change data per day before throttling, no transient or dynamic tables.
4. **Shortcuts:** use them for Iceberg tables that already live in your own ADLS. Mirroring of Snowflake Iceberg tables also works this way, as metadata plus shortcuts.
5. **Governance before cut-over.**
   - Snowflake masking and row access policies are enforced by Snowflake's engine; Fabric reads files, so they don't travel. Learn states mirroring does not replicate RLS or CLS.
   - Rebuild them with OneLake security, SQL granular permissions and semantic-model RLS, test against Snowflake, then retire the pipeline after one reconciled close cycle.

**3. Key trade-offs**

| Option | Copy | Freshness | Snowflake credits | Watch out for |
|---|---|---|---|---|
| Iceberg in OneLake | None | Each commit, plus about 5 s to 2 min to convert | Writes only | Region, public network, v3 types |
| Mirroring | Managed copy | Near real time; idle tables back off up to an hour | Change reads, continuous | Reseeds after DDL; 1,000 tables |
| Shortcut | None | Live | None for Fabric reads | Only for Iceberg in your own storage |

Mirror when finance cannot convert tables (for example, dbt drops and rebuilds them); use Iceberg for one governed copy.

#### Follow-up question and quick answer

> **Follow-up:** Operations wants to write corrections back into those Iceberg tables from Fabric Spark. Can they?
>
> **Quick answer:** No. Snowflake owns commits on Snowflake-managed tables, and Snowflake's docs say third-party clients can't append to, delete from or upsert into them. Write corrections to an operations-owned Delta table, and let Snowflake read it back through its OneLake REST catalog integration, which is read-only.

> 🔗 **Go deeper:** [Running platforms together: Iceberg, UniForm and catalogs](#de-warehouse-showdown/h-running-platforms-together-iceberg-uniform-and-catalogs) · [What mirroring replaces, and what it doesn't](#de-oltp-ingestion/h-12-fabric-what-mirroring-replaces-and-what-it-doesn-t) · [Lineage and catalogue options](#de-quality-governance/h-lineage-and-catalogue-options)

### Q742. Paused capacity leaves Monday mirror stale

> **Scenario.** A retailer mirrors its Snowflake sales database into Fabric and pauses the Fabric capacity at weekends to save money. On Monday, Power BI still shows Friday's numbers until mid-morning, and the merchandising team escalates. What is the root cause, and how do you run mirroring so the cost saving does not break Monday freshness?

#### Architectural answer

**1. Root cause / core challenge**

Mirroring needs a running capacity. Pausing stops it, and resuming the capacity does not restart it. Learn's troubleshooting table:

- **Paused:** mirroring stops, and you can't even list the mirrored database.
- **Resumed:** the mirrored database shows **Paused**, and source changes are not replicated until someone selects **Resume replication**. Replication then "continues from where it was paused".
- **After a long pause:** it may instead reseed from the beginning. The Snowflake limitations page lists an "extended capacity pause" as a reseed trigger. Learn doesn't define "long".

Three smaller delays stack on top of that:

1. **Catch-up.** The weekend's changes are read through the Snowflake stream on a Snowflake warehouse. On the Snowflake side, an unconsumed stream extends the table's retention, up to 14 days by default (`MAX_DATA_EXTENSION_TIME_IN_DAYS`), so a weekend should not make it stale.
2. **Backoff.** Tables with no updates back off exponentially, up to an hour, before polling resumes.
3. **Power BI.** The Direct Lake model has to reframe after the Delta tables change. An Import refresh scheduled for 06:00 failed or ran against Friday's data.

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

1. **This week: automate the resume.** A runbook should:
   - resume the capacity well before trading, for example 05:00 UTC;
   - call the mirroring **Start mirroring** API;
   - poll **Get tables mirroring status** until every table's `lastSyncDateTime` is later than the resume time;
   - then trigger the semantic model refresh.

   Alert if it hasn't caught up by 07:00. Learn documents **Resume replication** in the portal; test whether `startMirroring` resumes from the offset or restarts, which would reseed.

   ```bash
   # Shape only - check the current docs and API versions
   az rest --method post --url "https://management.azure.com/subscriptions/$SUB/resourceGroups/rg-bi/providers/Microsoft.Fabric/capacities/fcsales/resume?api-version=2023-11-01"
   MDB="https://api.fabric.microsoft.com/v1/workspaces/$WS/mirroredDatabases/$ID"
   az rest --method post --url "$MDB/startMirroring" --resource https://api.fabric.microsoft.com
   az rest --method post --url "$MDB/getTablesMirroringStatus" --resource https://api.fabric.microsoft.com \
     --query "data[].{table:sourceTableName,status:status,last:metrics.lastSyncDateTime}"
   ```

2. **Durable: stop pausing the capacity that hosts the mirror.**
   - Background replication compute "doesn't consume your capacity units", so a small capacity keeps mirroring live.
   - Split the workspaces. Put the mirrored database on a small, always-on capacity. Put reports and heavy queries on the large capacity, and pause or scale that one.
   - The semantic model reaches the mirrored tables through lakehouse shortcuts with Direct Lake on OneLake. Learn requires the semantic model to be in the same region as its source.
3. **Or scale down instead of pausing.** Mirroring storage is free up to 1 TB per capacity unit. Scaling down shrinks that allowance, and Learn says you also pay OneLake storage for mirrored data while the capacity is paused. So pausing saves compute, not storage.
4. **Snowflake side:**
   - Reuse the warehouse that already writes the sales tables, and keep dbt DDL away from Monday mornings, because DDL triggers reseeds.
   - Mirroring cannot be scheduled; it polls continuously, so budget Snowflake credits accordingly.
5. **Guardrail:**
   - Add a "data as of" card to the reports, built from the latest mirrored change timestamp.
   - Turn on workspace monitoring and alert on `ReplicatorBatchLatency`.
   - Make freshness an SLO that pages at 07:00, not 10:30.

**3. Key trade-offs**

- **Pause with automated resume:** lowest compute cost. It still risks a reseed and Snowflake catch-up credits every Monday, and it depends on a runbook.
- **Small always-on mirror capacity:** a fixed, modest cost. It gives continuous freshness and no Monday catch-up.
- **Scale down at weekends:** simpler than splitting capacities, but weekend queries meet small-SKU Direct Lake guardrails, for example 300 million rows per table on F2 to F32.
- If nobody reads on Mondays before 10:00, a runbook is enough. If merchandising needs numbers at 07:00, pay for the always-on mirror.

#### Follow-up question and quick answer

> **Follow-up:** Would Snowflake's own cost also fall if you paused Fabric for the weekend?
>
> **Quick answer:** Only slightly. The stream simply holds its offset, and Monday's catch-up reads the same changes on a warehouse, in one burst instead of spread out. Idle backoff already keeps weekend polling cheap, so the real Snowflake cost driver is reseeds, not the weekend.

> 🔗 **Go deeper:** [Fabric mirroring: zero-ETL replication](#de-oltp-ingestion/h-fabric-mirroring-zero-etl-replication) · [Fabric capacity: F SKUs, bursting, smoothing and throttling](#de-warehouse-showdown/h-fabric-capacity-f-skus-bursting-smoothing-and-throttling) · [Freshness SLAs and SLOs](#de-quality-governance/h-freshness-and-correctness-slas-slos-and-error-budgets)

## Azure Synapse, frozen Spark and the move to Fabric (Q743–Q750)

### Q743. Store ID distribution skew in a dedicated pool

> **Scenario.** A retailer's 8 TB sales fact table in a Synapse dedicated SQL pool is hash-distributed on store_id, and 60% of rows belong to the online store. Scaling from DW1000c to DW3000c barely shortens the nightly load, and one distribution always finishes last. What is the root cause, and how do you choose a better distribution?

#### Architectural answer

**1. Root cause / core challenge**

This is data skew, and adding DWUs can't fix it.

- A hash-distributed table spreads rows over **60 distributions**, and identical values always hash to the same one. Every online-store row lands in one distribution: at least 60% of 8 TB, about **4.8 TB**. A balanced layout would be 8 TB ÷ 60 ≈ **133 GB** each, so that distribution carries over 35 times its fair share. The other 59 share the remaining 3.2 TB.
- Learn is blunt: a parallel query "is only as fast as the slowest distribution".
- Scaling from DW1000c to DW3000c changes the layout from 2 nodes × 30 distributions to 6 × 10. Learn says these node counts are for reference only, not for sizing. Each distribution gets somewhat more CPU and memory, but the 4.8 TB is still one distribution's work. Runtime barely moves while compute cost triples.
- Reports filtered on the online store also run on one distribution; Learn warns against distribution columns used in `WHERE`.

How to prove it:

- `DBCC PDW_SHOWSPACEUSED('dbo.FactSales')` shows rows per distribution, and one will hold about 60%.
- Learn's `dbo.vTableSizes` query flags tables whose rows vary by 10% or more across distributions. Up to 10% is tolerable.
- For the load, `sys.dm_pdw_sql_requests` (shape only) shows each step's elapsed time per `distribution_id`. One distribution runs for hours while the rest finish in minutes.

**2. Production architectural fix**

1. **Now:** scale back to DW1000c; the extra DWUs buy almost nothing. Land nightly files in a **round-robin heap** staging table, which is even and fastest to load.
2. **Choose the new key with data, not intuition.** A good distribution column:
   - has many unique values;
   - has few or no NULLs;
   - is not a date;
   - is not used in `WHERE` filters;
   - appears in `JOIN`, `GROUP BY`, `DISTINCT` or `OVER` clauses.

   Profile the candidates:

   ```sql
   SELECT TOP 10 sales_txn_id, COUNT_BIG(*) AS n FROM dbo.FactSales GROUP BY sales_txn_id ORDER BY n DESC;
   SELECT COUNT_BIG(*) FROM dbo.FactSales WHERE customer_key IS NULL OR customer_key = -1;  -- guest checkouts?
   ```

   - **`sales_txn_id`** is usually the winner. It is near-unique and even, and it co-locates with the other large facts that join on it, such as returns and payments.
   - **`customer_key`** often skews again: guest checkouts share one "unknown" member.
   - Store, date and product dimensions are small, so make them **replicated tables**. Joining to them then needs no data movement, whatever the fact's key.
3. **Multi-column distribution (GA)** is the alternative when no single column is both even and join-friendly.
   - Enable it with `DW_COMPATIBILITY_LEVEL = 50`. You can use up to eight columns, for example `HASH(store_id, sales_txn_id)`, which spreads the online store.
   - The trade-off follows from how hashing works. Rows are placed by the combined value, so a join co-locates only when it uses the whole column set.
   - Load these tables with CTAS from Synapse tables.
4. **Redistribute with CTAS, then swap.** The distribution can't be altered in place.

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

   Run the 8 TB CTAS in a quiet window with a large memory grant, so rowgroups come out full, and keep `FactSales_old` until reconciliation passes.
5. **Guardrail:** run the `vTableSizes` skew query nightly and alert above 10%; require a column profile in design review.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hash on `sales_txn_id` | Even spread; co-located fact joins | Store-level `GROUP BY` shuffles |
| Multi-column hash | Spreads the online store | Joins must use every distribution column |
| Round-robin | Perfectly even, fastest load | Every join to another large fact moves data |
| More DWUs | None for skew | About three times the compute |

Accept mild skew when it saves a large shuffle on the main join.

#### Follow-up question and quick answer

> **Follow-up:** Why not just make the fact round-robin and stop worrying about the key?
>
> **Quick answer:** Round-robin is perfectly even, but equal values aren't co-located, so joins to other large facts reshuffle on every query. Fine for staging, or a fact that only joins replicated dimensions; a poor default for one joined to returns and payments.

> 🔗 **Go deeper:** [Killer one: skew](#de-spark-internals/h-1-killer-one-skew) · [Q651. Date partition key caps ingestion at one partition](#sa-m14/h-q651-date-partition-key-caps-ingestion-at-one-partition) · [Three ways to build a warehouse](#de-warehouse-showdown/h-three-ways-to-build-a-warehouse-shared-disk-shared-nothing-shared-data)

### Q744. Trickle inserts leave columnstore in delta stores

> **Scenario.** A telecom trickle-inserts 50,000-row batches into a clustered columnstore fact table in a dedicated SQL pool every few minutes. Over one month the same reports slow from 8 s to 45 s although data grew only 10%. What has happened to rowgroup quality, and how do you change the loading pattern and maintenance?

#### Architectural answer

**1. Root cause / core challenge**

The month's data never became columnstore.

- **A batch arrives as tiny slices.** It is spread across **60 distributions**, so a 50,000-row batch delivers about 833 rows to each one.
- **The bulk threshold is per distribution.** Learn's threshold for going straight to compressed rowgroups is **102,400 rows per partition-aligned distribution**. With an even spread, one statement must carry more than 102,400 × 60 = **6.144 million rows**.
- **So every row goes to delta rowgroups.** These are uncompressed rowstore. A delta rowgroup closes only at **1,048,576 rows**, and the tuple mover then compresses it.

Illustrative arithmetic, at one batch every 5 minutes:

- 288 batches × 50,000 = 14.4 million rows a day, or about 240,000 per distribution.
- **Daily partitions:** each distribution's partition gets 240,000 rows and never reaches 1,048,576. So 60 × 30 = 1,800 OPEN delta rowgroups hold the whole month (about 432 million rows) as rowstore.
- **Monthly partitions:** each distribution closes a delta rowgroup roughly every 4.4 days. That still leaves up to about 60 million recent rows uncompressed at any time.

Reports mostly read recent days, which are exactly the uncompressed rows: no segment elimination, no compression, far more bytes scanned. That is how 10% more data gives a 5.6-fold slowdown. CDR corrections add to it, because deletes only mark compressed rows.

How to prove it, with Learn's `dbo.vColumnstoreDensity` view:

- `OPEN_rowgroup_count` will be far above the expected 60.
- `OPEN_rowgroup_rows` will be a large share of recent data.
- `COMPRESSED_rowgroup_rows_AVG` falls below 100,000 if someone has been force-compressing.
- `trim_reason_desc` in `sys.dm_pdw_nodes_db_column_store_row_group_physical_stats` shows BULKLOAD or MEMORY_LIMITATION trims.

**2. Production architectural fix**

1. **Today: rebuild the damaged partitions**, one at a time (rebuild is offline), from a session with a big memory grant (a high `REQUEST_MIN_RESOURCE_GRANT_PERCENT`, or `xlargerc`). For large volumes Learn says CTAS plus partition switch is usually faster.
2. **Micro-batch the load.**
   - Land the events as files in ADLS Gen2, for example with Event Hubs Capture.
   - Every hour, `COPY INTO` a **round-robin heap** staging table.
   - Flush staging into the columnstore with one `INSERT…SELECT` once it holds at least 6.2 million rows. Ideally wait for about 63 million (1,048,576 × 60), which gives full rowgroups.
   - At 14.4 million rows a day, a daily flush gives compressed rowgroups of about 240,000 rows per distribution. That is above Learn's 100,000-row "good" floor, and none of it goes to the delta store.
3. **Keep freshness with a hot and cold split.** Today's rows stay in the small heap, `fact_cdr_today`. Reports read a view that does `UNION ALL` over the heap and the columnstore. The nightly flush empties the heap.
4. **Fix the partition grain.** Learn says each partition needs about 1 million rows per distribution, which is 60 million per partition. Use monthly partitions, not daily.
5. **Give the loader memory and a simple query**: transform in staging, keep the flush a plain `INSERT…SELECT`, and move wide strings to dimensions, avoiding MEMORY_LIMITATION and DICTIONARY_SIZE trims.
6. **Maintenance.** After the last load of a closed period, run `REORGANIZE` with `COMPRESS_ALL_ROW_GROUPS = ON`. Rebuild the newest partition weekly. Schedule the density view as a check and alert when open-rowgroup rows grow.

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

- **Micro-batching** gives up columnstore latency. The heap and the union view keep "today" visible, at the cost of slower scans over that one small table.
- **Rebuilds** are offline and memory-hungry. Schedule them per partition and outside reporting hours.
- If the business truly needs data within seconds, a dedicated SQL pool is the wrong engine for the hot path. Use a streaming store, such as Fabric Eventhouse or Azure Data Explorer, for live dashboards, and keep the pool for history.

#### Follow-up question and quick answer

> **Follow-up:** Why not run REORGANIZE with COMPRESS_ALL_ROW_GROUPS after every batch?
>
> **Quick answer:** It force-compresses delta rowgroups holding only hundreds of rows per distribution. You swap a rowstore problem for thousands of tiny compressed segments and keep paying maintenance cost every few minutes. Learn recommends forcing compression only when no new rows are expected, so do it once after a period closes.

> 🔗 **Go deeper:** [Columnstore indexes for analytics](#db-indexing/h-columnstore-indexes-for-analytics) · [Batch, micro-batch and streaming](#de-elt-medallion/h-batch-micro-batch-and-streaming-three-ways-to-pull-the-trigger) · [Q24. Two million small files](#de-interview-tier2/h-q24-the-daily-job-wrote-2-million-small-files-why-is-that-a-problem-and-how-do-you-fix-it-and-keep-it-fixed)

### Q745. Workload groups for Power BI and the ELT loader

> **Scenario.** At 08:00 a building society's 400 Power BI users queue behind its ELT loader in a Synapse dedicated SQL pool; the loader runs in a large resource class and holds most concurrency slots. How do you use workload groups, classifiers and importance to protect interactive users without starving the overnight load?

#### Architectural answer

**1. Root cause / core challenge**

Resource classes give every query a fixed slice of memory, measured in concurrency slots. A heavy class burns slots whether or not users are waiting. Take an illustrative DW3000c, using Learn's tables:

- **Loader:** the pool has 120 slots, and `largerc` takes **26** per query. Four parallel loader statements take 104 slots.
- **Users:** `smallrc` needs **3** slots at this level, so the remaining 16 slots fit only five dashboard queries at once.
- **Concurrency cap:** dynamic resource classes also cap the pool at **32 concurrent queries** at DW3000c, while workload groups allow 64.
- **Queue order:** at equal importance the scheduler optimises throughput, so queued Power BI queries wait.

When the load overruns to 08:00, 400 users find the pool full.

How to prove it:

- `sys.dm_pdw_exec_requests`: count requests with `status = 'Suspended'` and look at their `resource_class`.
- `sys.dm_pdw_resource_waits` (shape only): see who holds the slots.
- `sys.dm_workload_management_workload_groups_stats`: check the effective runtime values.

**2. Production architectural fix**

1. **Move to workload groups**, which replace slots with percentages. Isolate about 50% and leave a shared pool allocated by importance; Learn warns against 100% isolation.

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

2. **The arithmetic.** Guaranteed concurrency is the minimum percentage divided by the per-request grant.
   - **BI:** 30 ÷ 1.5 = 20 queries guaranteed, and up to 60 ÷ 1.5 = 40 when the shared pool is free.
   - **Loader:** 20 ÷ 5 = 4 statements guaranteed. Each can grow to 20% when memory is free, which keeps overnight compression grants large.
   - **Caps:** wgBI's cap of 60 means users can never take more than 60%, so the loader keeps at least 40% and is not starved. The loader's effective cap is 70%, because wgBI reserves 30%.
   - Each per-request grant is a multiple of 0.25 and a factor of its group's minimum, as Learn requires.
3. **Importance by time of day.** A classifier that matches a user and a time window scores 64 + 4 = 68. That beats the user-only classifier at 64. So the loader runs at HIGH overnight and drops to BELOW_NORMAL in the day.
   - `START_TIME` and `END_TIME` are in **UTC**. 08:00 British Summer Time is 07:00 UTC, so set the window for the summer case.
   - Importance picks who is scheduled next; it doesn't pre-empt running queries, hence the reserved minimums.
4. **Classify Power BI correctly:** with SSO, classify the Entra group; with a fixed account, classify that account. Use `WLM_LABEL` to route index rebuilds to a bigger grant.
5. **Remove the old role memberships.** Run `sp_droprolemember` for `largerc` and the other classes. A user-level mapping outweighs role classifiers and causes misclassification.
6. **Cut demand.**
   - Result set caching: hits use no concurrency slots and are invalidated when data changes.
   - Import or aggregations in the semantic model, so 400 users don't each send DirectQuery SQL.
7. **Guardrail:** alert on BI queue time above about 10 seconds or a load finishing after 06:00 UTC, and recheck effective values after every scale operation.

**3. Key trade-offs**

- **Reserved minimums** hold memory even when idle. Here 50% is locked, so over-isolating wastes capacity at 03:00.
- **Load runtime:** a daytime loader at BELOW_NORMAL runs slower. If intraday loads have SLAs, add a separate, small, isolated group for them.
- **Result set caching** stresses the control node when queries return large result sets. Turn it off for ETL sessions.
- **DW6000c** raises the ceiling to 128 queries, but costs every hour; classification is free.

#### Follow-up question and quick answer

> **Follow-up:** The overnight load overruns to 09:00 after a month-end spike. What happens to users under this design?
>
> **Quick answer:** After 06:00 UTC the loader drops to BELOW_NORMAL with its reserved 20% plus whatever is free. BI keeps its 30% and wins the shared pool on importance, so users slow slightly but aren't blocked, and the load finishes late. Alert on it, and scale up for month-end only.

> 🔗 **Go deeper:** [Warehouses and transformation](#de-interview-tier2/h-warehouses-and-transformation) · [Compute cost levers](#de-quality-governance/h-compute-cost-levers) · [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero)

### Q746. Cutting 12 TB scans in serverless SQL

> **Scenario.** A broadcaster's analysts query three years of CSV logs in ADLS Gen2 through Synapse serverless SQL with OPENROWSET, and one dashboard refresh scans 12 TB, so the monthly bill blows its budget by mid-month. How do you cut data processed with file formats, partition elimination, statistics and pre-aggregated outputs?

#### Architectural answer

**1. Root cause / core challenge**

Serverless SQL bills on **data processed**, not on time. Learn defines it as three things added together:

- data read from storage, including metadata;
- intermediate results moved between nodes and to your endpoint, **uncompressed**;
- data written by CETAS.

Each query is rounded up to the nearest MB, with a 10 MB minimum.

CSV is the worst case on every count:

- **No column pruning.** A CSV query "reads and parses whole files", so a dashboard that needs 6 columns pays for all of them.
- **No folder pruning.** If the files aren't in date folders, `filepath()` has nothing to prune, so every refresh lists and reads three years.
- **Expensive statistics.** Statistics on a CSV column read whole files. With parser 1.0, sampling isn't supported, so automatic statistics may not be created at all, and the optimiser plans blind.

Power BI multiplies it: each visual is its own query.

**How to prove it:**

- `SELECT * FROM sys.dm_external_data_processed` gives the day, week and month totals.
- The built-in pool's request diagnostic logs, sent to Log Analytics, give data processed per query. The category is `BuiltinSqlReqsEnded`; check the current name. Group them by query hash to find the dashboard's visuals.
- Check the paths: a `BULK` wildcard at the root of the container confirms that nothing is pruned.

**2. Production architectural fix**

1. **Today: set a budget backstop.** Run `sp_set_data_processed_limit` with daily, weekly and monthly TB limits.
   - When a limit is crossed, running queries finish but new ones are rejected, so tell analysts what the error means.
2. **Convert once, to Parquet partitioned by date.** Use a Spark job, or CETAS per month, into `logs/year=*/month=*/day=*/`.
   - Learn's guidance is files of 100 MB–10 GB, of equal size.
   - Learn's worked example shows the effect: the same data was 5 TB as CSV and 1 TB as Parquet, and summing one of its five columns read 0.2 TB.
3. **Partitioned views with `filepath()`.**
   - Expose the folders as typed columns and filter on them directly; push wildcards low in the path.
   - Learn warns that subqueries in filters and implicit casts in joins defeat elimination: pass a variable, and use NVARCHAR literals.
4. **Statistics and types.**
   - Create statistics with `sys.sp_create_openrowset_statistics` on the join and filter columns. On Parquet, statistics read only that column.
   - Use explicit `WITH` types: `varchar(40)` and not the inferred `varchar(8000)`, with `Latin1_General_100_BIN2_UTF8` on string filters so Parquet predicate pushdown works.
5. **Pre-aggregate with CETAS.** A nightly CETAS builds `daily_viewing_by_channel` from yesterday's partition only. Write each run to a new dated folder, because CETAS doesn't overwrite files (check the current docs).
6. **Fix the consumer.**
   - Power BI imports the aggregate, with incremental refresh on the date column, instead of DirectQuery over raw logs.

**Illustrative arithmetic.** Say the dashboard needs 6 of 40 columns and 90 of about 1,095 days, and Parquet compresses about 5:1:

- 12 TB ÷ 5 = 2.4 TB of Parquet;
- × 6/40 columns ≈ 0.36 TB;
- × 90/1,095 days ≈ **30 GB** per raw query.

The aggregate query then reads megabytes.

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
| Parquet conversion | Big cut in bytes read | One-off rewrite; a pipeline must keep converting |
| Date partitions | Elimination by `filepath()` | Too many small folders slow file listing |
| CETAS aggregates | MB-scale reads | Staleness; CETAS writes also count as data processed |
| Import mode | No per-visual scans | Refresh windows and model memory |
| Cost control limits | Hard ceiling | Legitimate queries rejected late in the month |

#### Follow-up question and quick answer

> **Follow-up:** Why not just convert to Delta instead of plain Parquet?
>
> **Quick answer:** Delta suits a table that keeps receiving updates. Serverless reads its partitions automatically, without `filepath()`. But keep the `_delta_log` checkpointed, because Learn notes that piling up JSON log files slows reads. For immutable, append-only logs, partitioned Parquet is simpler, and both cut data processed the same way.

> 🔗 **Go deeper:** [Compute cost levers](#de-quality-governance/h-compute-cost-levers) · [The processing meters architects forget](#az-cost/h-the-processing-meters-architects-forget) · [Gold: shaped for the question](#de-elt-medallion/h-gold-shaped-for-the-question)

### Q747. OPENROWSET bypasses curated views

> **Scenario.** A public-sector body gives analysts curated views in Synapse serverless SQL over ADLS Gen2, yet one analyst reads restricted folders directly with OPENROWSET, because a workspace-level credential can reach the whole lake. Why did the views not protect the data, and how do you redesign identity and storage permissions?

#### Architectural answer

**1. Root cause / core challenge**

A serverless SQL view over OPENROWSET is a saved query, not a security boundary. There is no ownership chain into storage: every file read is authorised again, at query time, by one of three identities.

- **Microsoft Entra passthrough.** The caller's own Entra identity. This is the default for Entra users. The read succeeds if storage RBAC or ACLs allow it.
- **A database-scoped credential** named in an `EXTERNAL DATA SOURCE`. The caller needs `REFERENCES` on that credential and one of `ADMINISTER BULK OPERATIONS` or `ADMINISTER DATABASE BULK OPERATIONS`.
- **A server-scoped credential** whose name matches the storage URL. This is used when a SQL login runs OPENROWSET without a data source.

So the permissions that let an analyst read the view are the same ones that let them write their own OPENROWSET with a different relative path under the same data source.

Here, the credential uses the **workspace managed identity**. Learn notes that Synapse tries to grant that identity Storage Blob Data Contributor on the primary storage when the workspace is created, and here someone had widened it to the whole account. The credential can reach everything, so the view's `WHERE` clause and column list protect nothing.

**How to prove which path was used:**

- **Storage resource logs** (`StorageBlobLogs`) for the restricted paths. If the requester object ID is the workspace managed identity, the read came through the credential. If it is the analyst, the analyst's own RBAC is too broad.
- **SQL auditing** for the analyst's OPENROWSET text (check that auditing covers the built-in pool).

**2. Production architectural fix**

1. **Contain within hours.**
   - Revoke `REFERENCES` on the broad credential from analyst roles.
   - Deny `ADMINISTER DATABASE BULK OPERATIONS`, and check that no analyst login holds `ADMINISTER BULK OPERATIONS` at server level.
   - Check that analysts don't hold the Synapse Administrator or Synapse SQL Administrator roles.
   - Preserve the logs and assess it as a possible breach.
2. **Make storage the boundary.**
   - Move analysts to Entra passthrough: create data sources without a credential.
   - Grant access with groups: Storage Blob Data Reader on the curated container only, plus POSIX ACLs per folder. Learn notes that the reader needs Execute on every parent folder and Read on the file.
   - Keep restricted data in a separate container or account, with no analyst role assignment at any scope above it.
3. **Shrink the workspace identity.**
   - Keep its Contributor role only on the workspace's primary container, which Spark needs.
   - Remove any account-scope data role, and keep restricted data out of the primary container.
   - Where a service still needs a credential, scope one data source to one container path, and grant `REFERENCES` only to that service's principal.
4. **Use external tables for curated access.** Analysts get `SELECT` on external tables, or on views over them. External-table reads need `SELECT` plus `REFERENCES` on the credential, but not the bulk-operations permission. Without bulk operations, they can't run ad hoc OPENROWSET.
5. **Guardrails.**
   - Flag account-scope data-plane role assignments in review or Azure Policy.
   - Alert on `StorageBlobLogs` reads of restricted paths by unexpected principals.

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

- **Passthrough attributes every read to a person.** But Learn warns that Power BI caches Entra tokens for about an hour, so long queries can fail when the token expires mid-run. Scheduled refreshes may need a service principal with narrowly scoped data access instead.
- **ACLs scale badly per user.** Use groups, and set default ACLs on folders, or new files inherit nothing.
- **Denying bulk operations breaks ad hoc exploration.** Offer a sandbox container where analysts do have bulk rights.
- **Credentials suit automation** but hide the caller from storage logs.

#### Follow-up question and quick answer

> **Follow-up:** Could row-level security in the serverless database have fixed this instead?
>
> **Quick answer:** No. Security in the database only governs objects that go through it. An identity that can reach the files by another path, whether ad hoc OPENROWSET, Spark or Storage Explorer, bypasses it. Enforce at storage first, then add SQL-layer filtering for convenience, never the other way round.

> 🔗 **Go deeper:** [Managed identity boundaries and traps](#sec-managed-identity/h-boundaries-trade-offs-and-traps) · [Identity is the perimeter](#sec-zero-trust/h-identity-is-the-perimeter) · [RBAC, ABAC and ReBAC](#sec-entra-authz/h-authorisation-models-rbac-abac-and-rebac)

### Q748. Synapse Spark to Fabric Runtime 2.0 order

> **Scenario.** A logistics company runs 120 Synapse Spark notebooks; one team was caught by Spark 3.4's end of support on 2026-03-31, and data science now needs Spark 4 and Java 21, which Synapse does not offer. With no Synapse retirement date announced, do you migrate to Fabric Runtime 2.0 now, and in what order?

#### Architectural answer

**1. Root cause / core challenge**

Learn confirms every premise in the scenario:

- Synapse Spark 3.4 has passed its end-of-support date of 31 March 2026 and is "deprecated and soon to be disabled".
- Spark 3.5 (Java 17) is GA with no end-of-support date announced, and it is the newest Synapse runtime.
- Microsoft "has not announced the retirement of Azure Synapse Analytics or Synapse Spark 3.5", while steering new investment to Fabric.
- Fabric **Runtime 2.0 is GA and the default**: Spark 4.1, Java 21, Scala 2.13, Python 3.13 and Delta 4.2. Runtime 1.3 is in end-of-support-announced.

The hidden trap is that "move to Fabric" is really **two migrations stacked together**:

- **A platform move.** Linked services, `mssparkutils`, `TokenLibrary`, workspace storage paths and pools all change.
- **A major-version jump.** Spark 3.x to 4.1, and Scala 2.12 to 2.13: JARs are not binary compatible.

The Spark Migration Assistant is in **public preview**. It doesn't migrate Spark configurations, custom libraries or custom executor settings, and it **can't migrate VNet-integrated Synapse workspaces**. A logistics company with a managed VNet may have to move items by Git and REST instead.

**How to size it:** run the pre-refactoring audit from Learn across all 120 notebooks, a grep for the following:

- `mssparkutils`, `getSecretWithLS`, `TokenLibrary`, `spark.synapse.linkedService`;
- `synapsesql`, and `/user/trusted-service-user/` paths;
- `_2.12` JARs, `EventHubConnector`, and .NET for Spark.

Notebooks with zero matches are close to lift-and-shift.

**2. Production architectural fix**

1. **Stop the 3.4 bleeding this week.** Anything still on 3.4 moves to a **Synapse 3.5** pool now. That is a minor jump with no platform change, and it buys time for the rest.
2. **Build the Fabric landing zone.**
   - A capacity, Dev, Test and Prod workspaces, and Git on a new branch (the Synapse JSON format differs).
   - Environments with pinned libraries, Key Vault through `notebookutils.credentials.getSecret`, and managed private endpoints (custom pools).
   - **OneLake shortcuts to the existing ADLS**, so no data moves.
3. **Wave 1: data science, because it needs Spark 4.**
   - Choose notebooks that read through shortcuts and write only to their own lakehouse.
   - Rebuild Scala and Java dependencies for Scala 2.13 and Java 21. Confirm Python 3.13 wheels.
4. **Wave 2: the green notebooks, leaves first.** Then their callers: `notebook.run()` references must point at migrated items. Replace `mssparkutils` with `notebookutils` (most `fs` APIs are identical) and swap linked services for connections.
5. **Wave 3: the red notebooks.**
   - **Streaming:** test a restart from a copy of the checkpoint, and replace `EventHubConnector` with the Kafka endpoint.
   - **.NET for Spark** needs a rewrite, and **GPU workloads** stay on Synapse: Fabric supports neither.
6. **One writer per Delta table, always.**
   - Runtime 2.0 sets `enableDeletionVectors` to true for new tables. A table written from Fabric may become unreadable to older readers, such as Synapse serverless SQL or Spark 3.4.
   - Move each table's writer together with its producer chain, and don't upgrade protocols until every reader has moved.
7. **Prove parity, then cut over.**
   - Compare schemas, row counts and aggregates between runs. Fabric keeps `spark.sql.ansi.enabled` false, unlike upstream Spark 4.1, but still test casts and timestamps.
   - Then disable the Synapse triggers and delete the pools.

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

The export path and cell layout are shape only; check them against your Synapse Git repository.

**3. Key trade-offs**

| Path | Gain | Cost or risk |
|---|---|---|
| Everything to Synapse 3.5 | Smallest change | No Spark 4; it postpones the move |
| Data science to Fabric now, the rest in waves | Meets the need; learn on low-risk items | Two platforms for a year; dual ops |
| Big-bang to Runtime 2.0 | One cutover | Two major jumps at once; the assistant is still preview |

Choose waves. Without a deadline, the risk is drift, so set an internal end date and stop new Synapse development now.

#### Follow-up question and quick answer

> **Follow-up:** Why not target Fabric Runtime 1.3 first, to avoid the Spark 4 jump?
>
> **Quick answer:** Runtime 1.3 is already in end-of-support-announced, so you would migrate twice. Spark 3.5 to 3.5 is tempting, but Runtime 2.0 is the default and has the longer support window. Do the platform refactor and the Spark 4 fixes in one wave per notebook, backed by regression tests.

> 🔗 **Go deeper:** [Spark 4.x: what changed](#de-spark-internals/h-spark-4-x-what-changed-that-matters-here) · [Spark platforms on Azure in late 2026](#de-spark-internals/h-spark-platforms-on-azure-in-late-2026) · [Planning a Synapse move](#de-interview-tier3/h-q45-suppose-omniretail-had-also-inherited-a-synapse-workspace-finance-marts-on-a-dedicated-sql-pool-and-two-synapse-spark-pools-still-on-spark-3-4-plan-the-move)

### Q749. Dedicated pool to Fabric Warehouse cutover

> **Scenario.** An insurer moves a 40 TB Synapse dedicated SQL pool to Fabric Warehouse with the Migration Assistant, and the first run trips over SQL-authenticated service accounts, IDENTITY-based surrogate keys, external tables and multi-statement table-valued functions. How do you plan the remediation, the data copy and a cutover that keeps 300 reports working?

#### Architectural answer

**1. Root cause / core challenge**

The Migration Assistant does the following:

- converts the schema from a DACPAC or a live connection;
- lists what it couldn't convert under **Fix problems**, primary objects before dependants;
- leaves the data copy to a **copy job**.

It is a translator, not a compatibility layer, and all four failures are documented gaps.

| Failure | Why it breaks |
|---|---|
| SQL authentication | Learn's workaround is to replace SQL-authenticated users with Microsoft Entra users, and `CREATE USER` isn't supported. Every SQL-auth connection string fails. |
| IDENTITY | Supported, but **bigint only**, with no seed or increment, and values unique but not sequential. An `int IDENTITY(1,1)` definition fails, and loaders that compute `MAX(key)+1` or rely on order break. |
| External tables | Listed as currently unsupported. |
| Multi-statement TVFs | Listed as currently unsupported. |

The real risk is the **dependency tail**: one unconverted MSTVF blocks every view built on it, and those views feed the reports.

**How to prove the scope:** count dependants per primary object in Fix problems, and inventory the semantic models whose source is the dedicated pool. You repoint models, not reports.

**2. Production architectural fix**

1. **Identity first, because it gates everything else.**
   - Map each SQL login to an Entra service principal or managed identity, and to Fabric workspace or item permissions.
   - Change ELT tools, gateways and semantic model credentials to Entra. The pattern is the same as moving Azure SQL to Entra-only ([Q559](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access)).
   - Fix security objects before data lands, so masked columns are never exposed.
2. **Surrogate keys: preserve, don't regenerate.**
   - Declare the keys as `bigint IDENTITY`.
   - Load history with `COPY INTO ... IDENTITY_INSERT = 'ON'`, so existing fact foreign keys stay valid, including sentinel rows such as -1.
   - Then run `DBCC CHECKIDENT(..., RESEED)`, the only option Fabric supports.
   - Rewrite any `MAX(key)+1` logic.
3. **External tables.** Replace them with OneLake shortcuts in a lakehouse, queried from the warehouse by cross-database three-part names. Or land the data with `COPY INTO`.
4. **MSTVFs.** Rewrite them as inline TVFs or views where the logic is set-based. Where it is procedural, use a stored procedure that writes to a `#temp` table.
   - Also fix the type mappings Learn lists: `datetimeoffset` (split out the offset), `nvarchar` to `varchar`, `money` to `decimal(19,4)`, `tinyint` to `smallint`.
5. **Data copy for 40 TB.** Learn recommends CETAS on the dedicated pool to Parquet in ADLS, then `COPY INTO` or a pipeline into the warehouse:
   - CETAS uses one concurrency slot per table, so you avoid scaling to DWU6000 for partitioned pipeline reads.
   - Parquet ingests about 2.5 times faster than text.
   - Dimensions first, then facts by month in parallel.
6. **Parallel run.** Run the ELT into both warehouses daily for a few weeks (illustrative). Reconcile each table every night: row counts, sums of key measures per partition, and a hash of the business keys.
7. **Cutover by semantic model, in waves.**
   - Parameterise server and database in each model, then flip the parameter.
   - Keep each model's storage mode; Direct Lake is a later, separate change.
   - Pause the dedicated pool after sign-off, and keep it as the rollback for one close cycle.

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

- **Preserving keys or regenerating them.** Preserving keeps every fact and report join intact. Regenerating is cleaner, but forces a full fact re-key.
- **CETAS plus COPY INTO, or the assistant's copy job.** CETAS is faster and lighter on the source at 40 TB. The copy job is simpler for dimensions.
- **Dual running** doubles ELT compute for weeks, but it is the only real proof for 300 reports.
- **Lift and shift first.** Folding external tables into shortcuts is the one redesign worth doing during the move.

#### Follow-up question and quick answer

> **Follow-up:** Gaps in the new IDENTITY values break a report that counts policies by "highest key". Whose problem is that?
>
> **Quick answer:** The report's. Surrogate keys carry no meaning, and Fabric guarantees uniqueness, not order or density. Count rows, or use a business sequence column. Search the semantic models and SQL for `MAX(` on key columns before cutover.

> 🔗 **Go deeper:** [Fabric Warehouse vs Fabric Lakehouse](#de-warehouse-showdown/h-fabric-warehouse-vs-fabric-lakehouse) · [Fabric capacity, bursting, smoothing and throttling](#de-warehouse-showdown/h-fabric-capacity-f-skus-bursting-smoothing-and-throttling) · [Idempotency](#de-elt-medallion/h-idempotency-the-property-that-makes-retries-boring)

### Q750. Choosing the 2027 warehouse for an airline

> **Scenario.** A European airline's 25-person data team must choose its 2027 warehouse: stay on Synapse dedicated pools, move to Fabric Warehouse, or consolidate onto Snowflake on Azure, which finance already uses. Weigh capacity and cost model, open table formats, Entra identity, skills and Synapse's frozen roadmap. Which do you recommend, and what would change your mind?

#### Architectural answer

**1. Root cause / core challenge**

The real question isn't which engine is fastest. It is **how many platforms 25 people can run well**, and which roadmap they are betting on.

First, correct a premise. Learn doesn't use the word "frozen" for dedicated pools. What it does say:

- No retirement of Synapse has been announced.
- The dedicated and serverless pool pages now open with a tip that Fabric Data Warehouse is where the "new features" are, and offer a Migration Assistant to "upgrade".
- Synapse Spark's newest runtime is 3.5.

Treat Synapse as supported but not invested in. Staying means you migrate later, on Microsoft's timeline rather than yours.

| Dimension | Synapse dedicated | Fabric Warehouse | Snowflake on Azure |
|---|---|---|---|
| Cost model | DWU provisioned; pause stops compute | F capacity in CUs, billed per second with a 1-minute minimum. Warehouse work counts as background, smoothed over 24 hours. Throttling stages apply when overloaded. | Per-second warehouse billing, 60-second minimum per resume; credits double with each size step; some serverless features billed separately |
| Open format | Proprietary columnstore | Delta Parquet in OneLake, with virtual Iceberg v2 metadata | Iceberg v1 to v3. The Horizon Iceberg REST API reads v2 and v3 and writes v3 for Snowflake-managed tables, on Azure. |
| Identity | Entra or SQL auth | Entra only | SAML SSO, SCIM from Entra, External OAuth with Entra (`upn` to `login_name`), Power BI SSO |
| Skills fit | Today's T-SQL | T-SQL; Migration Assistant | New SQL dialect; procedures rewritten |

**How to decide with evidence, not slides:**

- A two-week proof on the three heaviest workloads, such as the load-factor mart and the ops dashboard (illustrative), measuring throttling in the Fabric metrics app and credits per run in Snowflake.
- A Migration Assistant run against the dedicated pool to size the Fix problems list.

**2. Production architectural fix**

My recommendation: **move the Synapse estate to Fabric Warehouse, and keep finance on Snowflake, joined through open tables rather than copies.** Don't stay on Synapse as the 2027 target.

1. **Why Fabric for the main estate.**
   - It keeps T-SQL skills and Entra-only security.
   - It puts warehouse and Power BI on one capacity.
   - The Migration Assistant shortens the path.
2. **Why not consolidate onto Snowflake.**
   - Every dedicated-pool procedure becomes a rewrite.
   - Power BI still needs its own capacity, so you pay twice.
3. **Interop instead of copies.**
   - Snowflake writes finance's shared tables as Iceberg into OneLake, or Fabric shortcuts to Snowflake's Iceberg tables.
   - Fabric's Delta tables are readable as Iceberg by Snowflake.
   - One governance owner per table, and one writer engine per table.
4. **Run cost as code.**
   - Separate Fabric capacities for BI and engineering, so a heavy load can't throttle the 08:00 ops dashboard.
   - Snowflake resource monitors and budgets for finance.
5. **Guardrails.**
   - Freeze new Synapse development from Q1 2027 (illustrative), and review the decision after 12 months.

**What would change my mind:**

- **Cross-domain joins dominate.** If finance's Snowflake estate becomes the centre of gravity and most new work joins it, consolidate onto Snowflake: one platform beats interop.
- **Private links are mandatory.** OneLake's Iceberg virtualisation isn't supported for tenants or workspaces with private links. If the airline's security baseline mandates them, the zero-copy bridge fails.
- **Workloads are spiky.** If they are bursty and unpredictable, and capacity throttling or idle capacity costs more than per-second warehouses, Snowflake's model fits better.
- **Iceberg v3 types matter.** OneLake virtualisation drops v3 types such as `variant`, so a dependency on them favours Snowflake for those tables.

**3. Key trade-offs**

- **Two platforms** cost duplicate governance, FinOps and on-call work. That is acceptable only with clear table ownership and no nightly copies.
- **Fabric capacity** is simple to budget, but it is shared: one runaway job affects everyone on that capacity.
- **Snowflake** isolates compute per warehouse, at the price of a second identity integration and a second bill.
- **Staying on Synapse** is the cheapest choice in 2027 and the most expensive one later.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks for a single cost comparison. How do you make it fair?
>
> **Quick answer:** Price the same three workloads at the same freshness and concurrency. Include Power BI capacity on the Snowflake side, and serverless or background features on both. Also include migration effort as a one-off cost. Compare monthly totals and 95th-percentile query latency, not list prices per unit.

> 🔗 **Go deeper:** [The decision matrix](#de-warehouse-showdown/h-the-decision-matrix) · [Running platforms together](#de-warehouse-showdown/h-running-platforms-together-iceberg-uniform-and-catalogs) · [FinOps per platform](#de-warehouse-showdown/h-finops-per-platform-without-prices)


> **Module 15 is complete, and with it Index Part 3.** Module 16 (vector databases and hybrid search, Q751–Q800) comes next; its titles are in [Index Part 4](#sa-index-4/h-module-16-vector-databases-hybrid-search-engines-q751-q800).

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
