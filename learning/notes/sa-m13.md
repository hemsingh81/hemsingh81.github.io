---
title: Module 13 answers · PostgreSQL at Scale (Q601–Q650)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full architectural answers to the Module 13 scenarios on PostgreSQL and Azure Database for PostgreSQL flexible server: MVCC, HOT updates and bloat, autovacuum and transaction ID wraparound, connections, PgBouncer and access control, schema change and partitioning, high availability, replicas and upgrades, and logical replication, CDC and Elastic clusters, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 13 of the [Solution Architect Interview Encyclopedia](#sa-index-3). The questions treat PostgreSQL on Azure Database for PostgreSQL flexible server as a production system rather than a black box: what MVCC leaves behind on every update and what holds vacuum back; transaction ID and MultiXact wraparound; connections, the built-in PgBouncer and access control; schema change, lock queues and partitioning; high availability, replicas, storage and major-version upgrades; and logical replication, CDC and Elastic clusters.

**All 50 answers are here: Q601–Q650.** The titles are also listed in [Index Part 3](#sa-index-3/h-module-13-open-source-relational-databases-postgresql-at-scale-q601-q650). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming), [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency), [Module 10 answers](#sa-m10) (.NET web APIs and data access), [Module 11 answers](#sa-m11) (caching and distributed state) and [Module 12 answers](#sa-m12) (Azure SQL and SQL Server).

Product behaviour, tiers, limits, versions and support dates were checked against Microsoft Learn and the PostgreSQL documentation in December 2026, and the pages relied on are listed under Sources. PostgreSQL 19 was released on 19 November 2026 and is in preview on flexible server in a few regions, so each feature is tied to the version that introduced it. Where a scenario assumes something the documentation does not confirm, the answer says so. Anything that could not be confirmed is marked "check the current docs", and SQL or C# snippets marked "shape only" show the idea rather than a tested script. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## MVCC internals, HOT updates and table bloat (Q601–Q607)

### Q601. SKIP LOCKED queue slowed by dead tuples

> **Scenario.** A courier dispatch platform uses a 20,000-row PostgreSQL table as its job queue, claimed with `FOR UPDATE SKIP LOCKED` at 3,000 jobs a second. Claim latency drifts from 2 ms to 900 ms each day while row count stays flat. What is MVCC doing underneath, and do you fix the table or move the queue?

#### Architectural answer

**1. Root cause / core challenge**

The row count is flat, but the table is not small. In PostgreSQL an UPDATE writes a new row version and a DELETE only marks one dead. Each job is inserted, claimed (an update) and finished (a delete), so it leaves about two dead versions behind. At 3,000 jobs a second that is about 6,000 dead versions a second, or over 20 million an hour (illustrative arithmetic). They also leave dead entries in every index.

The claim query walks the ready index from the oldest job. That oldest end is exactly where the dead entries pile up, because those jobs were claimed first. For each dead entry the scan visits the heap to check visibility, and then skips it. Latency grows with garbage, not live rows.

Why doesn't vacuum clean up? VACUUM can only remove versions older than the **xmin horizon**, the oldest snapshot anyone still needs. The same is true of index scans marking entries dead in passing. The usual suspects that hold the horizon back:

- a long reporting query;
- a session left idle in transaction;
- a read replica with hot standby feedback on (off by default on flexible server);
- a stale replication slot.

The daily rhythm fits a report or a batch that starts in the morning and ends at night.

How to prove it:

- `EXPLAIN (ANALYZE, BUFFERS)` on the claim query shows buffers per call climbing through the day.
- VACUUM VERBOSE on the queue table reports many tuples "dead but not yet removable".
- `pg_stat_activity` ordered by `age(backend_xmin)`, and `pg_replication_slots`, name the holder.

**2. Production architectural fix**

1. **Release the horizon today.** End the holder. Set `idle_in_transaction_session_timeout`. Move long reports off the primary, and leave hot standby feedback off on the replica they use.
2. **Vacuum the queue on its own schedule.** The default trigger (20% of 20,000 rows plus 50) is already tiny. The real gaps are the 60-second `autovacuum_naptime` and cost throttling. Give the table its own settings, and consider a shorter naptime server-wide.
3. **Make each job leave less garbage.**
   - Claim and lease in one statement.
   - Keep the row narrow, with the payload in a side table if it is large.
   - Index only ready work with a partial index.
4. **Partition by time if churn stays high.** Drain and drop whole partitions, so no row-by-row deletes are needed. Detaching takes locks, so test the detach under load (`DETACH PARTITION ... CONCURRENTLY` exists; check its restrictions).
5. **Decide fix or move with criteria**, as in [Q587. SQL job queue blocking with 40 pollers](#sa-m12/h-q587-sql-job-queue-blocking-with-40-pollers):
   - **Stay** when jobs must be enqueued in the same transaction as the order, and the horizon can be kept young.
   - **Move to Service Bus**, enqueued through an outbox, when consumers span services or you cannot police long transactions on the primary.
6. **Guardrails.** Alert on xmin age, on `n_dead_tup` for the queue table, and on p99 claim latency.

```sql
-- Shape only — check the current docs.
ALTER TABLE dispatch_job SET (
  autovacuum_vacuum_scale_factor = 0, autovacuum_vacuum_threshold = 5000,
  autovacuum_vacuum_cost_delay = 0);
CREATE INDEX CONCURRENTLY dispatch_job_ready
  ON dispatch_job (created_at) WHERE status = 'ready';

WITH next AS (
  SELECT id FROM dispatch_job WHERE status = 'ready'
  ORDER BY created_at LIMIT 10 FOR UPDATE SKIP LOCKED)
UPDATE dispatch_job j
SET status = 'claimed', worker = $1, lease_until = now() + interval '60 seconds'
FROM next WHERE j.id = next.id
RETURNING j.id;

SELECT pid, state, age(backend_xmin) AS xmin_age, now() - xact_start AS xact_age
FROM pg_stat_activity WHERE backend_xmin IS NOT NULL
ORDER BY age(backend_xmin) DESC LIMIT 5;
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Aggressive per-table vacuum | Cheap, immediate | Useless while the horizon is held |
| Horizon discipline | Fixes the cause for every table | Reports need a separate home; timeouts can kill legitimate work |
| Time-partitioned queue | Garbage leaves by the partition | Partition management and lock planning |
| Service Bus | Leases, DLQ and scale built in; no MVCC garbage | Outbox, a second system, no ad hoc SQL over jobs |

#### Follow-up question and quick answer

> **Follow-up:** Would making the queue an UNLOGGED table fix it?
>
> **Quick answer:** No. It cuts WAL, but MVCC still leaves the same dead versions, so the latency drift stays. An unlogged table is also truncated after a crash and isn't copied to standbys, so a high-availability failover would lose every queued job.

> 🔗 **Go deeper:** [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) · [PostgreSQL: who blocks whom, and a skip-locked worker](#db-concurrency/h-9-postgresql-who-blocks-whom-and-a-skip-locked-worker)

### Q602. Fillfactor 80 that never produced HOT updates

> **Scenario.** A global ticketing marketplace updates each order's status about eight times in its first hour, touching no indexed column, yet `pg_stat_user_tables` shows under 10% HOT updates and the orders table grows 40 GB a week. Setting fillfactor to 80 a fortnight ago changed nothing. Why, and how do you roll it out properly?

#### Architectural answer

**1. Root cause / core challenge**

A HOT (heap-only tuple) update needs two things. First, no column referenced by any index may change (BRIN, a summarizing index, is the exception since PostgreSQL 16). Second, the new version must fit on the **same page**. When both hold, no index gets a new entry. When either fails, every index on the table gets one. That is where the 40 GB a week goes.

Fillfactor only helps the second condition, and only in part:

- **It doesn't touch existing pages.** `ALTER TABLE ... SET (fillfactor)` changes no stored data. The docs say you may need a rewrite (VACUUM FULL, CLUSTER or a rewriting ALTER) for the effect.
- **Headroom runs out.** New pages are filled only to 80%. But eight versions of each order on a shared page use up 20% of headroom quickly. Pruning reclaims it only when old versions are older than the xmin horizon.
- **"Touching no indexed column" is usually wrong.** "Referenced by an index" includes expression columns and partial-index predicates. A partial index `WHERE status <> 'closed'` references status, so every status change is non-HOT. So does an ORM or trigger that sets an indexed `updated_at`. Fillfactor can't fix any of these.

How to prove which it is:

- `n_tup_newpage_upd` (PostgreSQL 16+) counts updates that moved to a new page.
- Non-HOT updates that stayed on the same page mean an indexed column changed. Non-HOT updates that moved page mean space.
- Reset the table's counters first, so the fortnight-old history doesn't mislead you.

**2. Production architectural fix**

1. **Measure cleanly.**

```sql
-- Shape only — check the current docs.
SELECT pg_stat_reset_single_table_counters('orders'::regclass);
-- ...one busy hour later:
SELECT n_tup_upd, n_tup_hot_upd, n_tup_newpage_upd,
       n_tup_upd - n_tup_hot_upd - n_tup_newpage_upd AS nonhot_same_page
FROM pg_stat_user_tables WHERE relname = 'orders';

SELECT indexrelid::regclass, pg_get_indexdef(indexrelid)
FROM pg_index WHERE indrelid = 'orders'::regclass;   -- look for status, updated_at, expressions, WHERE
SELECT tgname, pg_get_triggerdef(oid) FROM pg_trigger
WHERE tgrelid = 'orders'::regclass AND NOT tgisinternal;
```

2. **If an indexed column changes, change the index, not the fillfactor.**
   - Drop an `updated_at` index nobody needs, or stop the trigger touching it.
   - Replace a status-predicate partial index with a small "open orders" side table, or accept non-HOT updates for that one transition.
   - A BRIN index on a column like `created_at` keeps HOT on PostgreSQL 16 and later.
3. **If it is space, fix the horizon first.** Check `age(backend_xmin)` and replication slots, because pruning can't free headroom past a held horizon.
4. **Apply the fillfactor to the hot data.** Rewrite online with pg_repack, which flexible server supports as an extension. It needs a primary key (or a unique index on NOT NULL columns) and temporary space for a full copy. Use VACUUM FULL only in a window, because it takes an ACCESS EXCLUSIVE lock. The rewrite also returns the accumulated bloat.
5. **Partition by order month.** Then only the current partition needs low fillfactor (illustrative: 70–80), and closed months can be repacked at 100.
6. **Guardrails.**
   - Alert when the HOT ratio on orders falls below a target.
   - Add a CI check that flags any new index on orders that references status or a timestamp.

**3. Key trade-offs**

- Lower fillfactor costs disk and cache: 80% means about a quarter more pages for the same rows.
- pg_repack is online but needs spare storage and I/O for a full copy, plus brief exclusive locks at the start and end.
- Removing a status index may slow the query it served. The side table moves that cost to one small insert or delete per transition.
- If most updates really must change an indexed column, accept non-HOT updates and fund vacuum and IOPS instead.

#### Follow-up question and quick answer

> **Follow-up:** The HOT ratio is now 85%, but the table still grows. Why?
>
> **Quick answer:** HOT avoids index writes, but the page still needs pruning to reuse space, and pruning respects the xmin horizon. Check for "dead but not yet removable" in VACUUM VERBOSE and for long transactions. Also check whether order rows widen over their life, for example by appending history to a column, which pushes versions onto new pages.

> 🔗 **Go deeper:** [HOT updates and fillfactor: the update that skips the indexes](#db-postgres-mvcc/h-hot-updates-and-fillfactor-the-update-that-skips-the-indexes) · [PostgreSQL: partial index, unused indexes and HOT ratio](#db-indexing/h-10-postgresql-partial-index-unused-indexes-and-hot-ratio) · [VACUUM FULL vs pg_repack](#db-postgres-mvcc/h-vacuum-full-vs-pgrepack-vs-repack-concurrently)

### Q603. One updated at index that tripled WAL

> **Scenario.** A grocery retailer added a B-tree index on `stock.updated_at` so a new dashboard could find recent changes. Within a day, WAL volume tripled, the cross-region read replica fell 20 minutes behind and the server hit its IOPS ceiling at the evening peak. Explain the chain from one index to all three symptoms, and your alternatives.

#### Architectural answer

**1. Root cause / core challenge**

Every stock update sets `updated_at`, so every update now changes an indexed column. Before the index, most stock updates were probably HOT: a new version on the same page and no index writes. Now none can be HOT, so every update:

- writes a new heap version, often on another page;
- inserts a new entry into **every** index on stock, not just the new one.

With, say, five indexes (illustrative), one heap WAL record becomes six records. Each touches a different page. PostgreSQL writes a **full-page image** to WAL on the first change to a page after each checkpoint. Flexible server keeps `full_page_writes` on and read-only, and its `wal_compression` default only shrinks those images.

Scattered index inserts mean many first-touch pages, so tripling WAL is unsurprising.

- **Replica lag.** The geo-replica receives that WAL asynchronously and replays it in a single startup process. Learn notes that sustained heavy writes can make lag grow, and that WAL is kept on the primary until replicas receive it.
- **IOPS.** More dirty index and heap pages mean more checkpoint and background writes, plus the WAL writes themselves. The disk's IOPS ceiling is reached at the evening peak.

How to prove it:

- `pg_stat_user_tables`: the HOT ratio for stock fell to near zero on the day of the change.
- `pg_stat_wal` (PostgreSQL 14+): `wal_fpi` and `wal_bytes` jumped.
- Azure metrics: the Read Replica Lag and Transaction Log Storage Used metrics follow the deployment time.

```mermaid
flowchart TD
  A["B-tree index on stock.updated_at"] --> B["Every update changes an indexed column"]
  B --> C["No HOT: new heap version"]
  C --> D["New entry in every index on stock"]
  D --> E["More WAL records plus full-page images"]
  E --> F["WAL volume about 3x"]
  F --> G["Single-process replay on the geo-replica"]
  G --> H["Replica 20 minutes behind"]
  D --> I["More dirty heap and index pages"]
  I --> J["Checkpoint and WAL writes hit the IOPS ceiling"]
```

**2. Production architectural fix**

1. **Stop it.** Run `DROP INDEX CONCURRENTLY` on the `updated_at` index. The HOT ratio and WAL return within a checkpoint cycle, and the replica catches up. If the evening peak arrives first, raise the storage performance tier for headroom (adjustable on flexible server); don't keep it as the fix.
2. **Give the dashboard its own write path.** Options, best first:
   - **A change-log table.** The same transaction inserts `(sku, store, qty, changed_at)` into an append-only table, partitioned by day and dropped after a few days. Each change costs one heap insert plus one index insert, at the right-hand edge of a time index, instead of one entry in every stock index. The dashboard reads only the log. This is the outbox shape from [Q212. Outbox relay polling a 90-million-row table](#sa-m05/h-q212-outbox-relay-polling-a-90-million-row-table).
   - **CDC through logical decoding.** Stream changes to wherever the dashboard lives. There is no extra index, but `wal_level` must be logical, and a slot holds WAL until it is consumed.
   - **BRIN on `updated_at`.** It keeps HOT on PostgreSQL 16+, but it doesn't help this query. HOT leaves rows where they were, so physical order doesn't follow `updated_at`, and every BRIN range covers the whole day.
3. **Guardrails.**
   - Index reviews ask "does this column change on every update?"
   - A load test records WAL bytes per 1,000 updates before and after any schema change.
   - Alert on the HOT ratio for the busiest tables, and on replica lag.

```sql
-- Shape only — check the current docs.
SELECT wal_records, wal_fpi, wal_bytes FROM pg_stat_wal;     -- sample before and after
SELECT relname, n_tup_upd, n_tup_hot_upd FROM pg_stat_user_tables
WHERE relname = 'stock';
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Change-log table | Small, append-only writes; easy retention | One extra insert per change; app or trigger must write it |
| Logical decoding CDC | No primary-side index; real change feed | Slot management, WAL retention risk, a consumer to run |
| BRIN on `updated_at` | Keeps HOT | Almost no pruning for this query |
| Bigger IOPS tier | Instant relief | Pays for the symptom; lag remains |

#### Follow-up question and quick answer

> **Follow-up:** Why not build the index only on the read replica, where the dashboard runs?
>
> **Quick answer:** A physical streaming replica is a block-for-block copy, so it can't have its own indexes. A logical replication subscriber can, at the cost of a slot on the primary, replica identity on stock, and a second server to run.

> 🔗 **Go deeper:** [PostgreSQL: heaps, tuples and WAL](#db-storage-internals/h-postgresql-heaps-tuples-and-wal) · [Read replicas: take the reading elsewhere](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere)

### Q604. Growing jsonb document rewritten at every step

> **Scenario.** A mortgage lender rewrites each application's jsonb document at every underwriting step, and it grows from 2 KB to 60 KB. Updates now cost 40 ms, the TOAST table is triple the heap, and lowering fillfactor made no difference. What is really being rewritten, and how do you reshape the data?

#### Architectural answer

**1. Root cause / core challenge**

A jsonb value is one datum. `jsonb_set` or subscripting returns a **new** value, so changing one field produces a whole new 60 KB document. Over the TOAST threshold (normally 2 KB), PostgreSQL compresses the value and stores it out of line in the table's TOAST relation. It is cut into chunks of about 2,000 bytes, each its own row with its own TOAST-index entry.

So every underwriting step does all of this:

- decompresses the old document, edits it and recompresses all of it;
- inserts every chunk again and indexes each one;
- leaves the old chunks dead for vacuum;
- WAL-logs the whole thing, which ships to replicas and backups.

The heap row only holds a small pointer. Its update may even be HOT, which is why **fillfactor made no difference**: the heap was never the problem. A TOAST table triple the heap is the dead-chunk churn plus documents that keep growing.

Compression is not the lever either. Flexible server reports `default_toast_compression` as lz4 and read-only on PostgreSQL 14 and later. If the application reads the whole document, edits it in memory and writes it back, it also ships 60 KB each way on every step.

How to prove it:

- `pg_column_size(doc)` percentiles by step.
- `pg_relation_size` of the heap against its TOAST relation (via `reltoastrelid`).
- `n_tup_ins` and `n_dead_tup` on the TOAST table.
- `pg_stat_statements` showing the update's time and WAL.

**2. Production architectural fix**

1. **Quick win: split by change rate.** The docs say unchanged out-of-line values are kept as-is on UPDATE, with no TOAST cost. Move large sections that never change after capture, such as bureau reports and income evidence, into their own column or table. Then a step rewrites only the small part that changed.
2. **Durable shape: state plus append-only steps.**
   - The `application` row keeps the scalar state that changes: status, current step, amount and decision. These are narrow typed columns, HOT-friendly if not indexed.
   - Each underwriting step inserts one row in `application_step` with a small jsonb payload of what that step decided. It is never updated.
   - Large evidence goes to Blob Storage, with a hash and URI in the row.
3. **Migrate with expand and contract.**
   - Create the new tables and dual-write.
   - Backfill by exploding existing documents into step rows.
   - Switch reads, then stop writing the document.
   - Later drop the column and repack. DROP COLUMN doesn't return the space by itself.
4. **Rebuild the "whole application" view on read.** Use a query or view that aggregates the steps, or materialise a document once at decision time for the auditors.
5. **Guardrails.**
   - Run a daily check on p95 `pg_column_size` of any jsonb column, with a size budget per column (illustrative: 8 KB).
   - Set TOAST autovacuum settings for tables that must stay document-heavy.

```sql
-- Shape only — check the current docs.
SELECT percentile_cont(0.95) WITHIN GROUP (ORDER BY pg_column_size(doc)) AS p95_bytes
FROM application;
SELECT pg_size_pretty(pg_relation_size(c.oid))           AS heap,
       pg_size_pretty(pg_relation_size(c.reltoastrelid)) AS toast
FROM pg_class c WHERE c.relname = 'application';

CREATE TABLE application_step (
  application_id bigint      NOT NULL REFERENCES application,
  step_no        int         NOT NULL,
  step_type      text        NOT NULL,
  payload        jsonb       NOT NULL,          -- this step only
  decided_by     text        NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (application_id, step_no));
```

**3. Key trade-offs**

- **Reads.** Assembling the full application needs a join or an aggregate. Most screens need only current state plus the latest step, so this is usually cheaper than detoasting 60 KB.
- **Schema discipline.** Typed columns need migrations where the document didn't. Keep jsonb for genuinely variable step detail.
- **Migration risk.** Backfill and dual-write take weeks of care. Reconcile counts per application before you switch.
- **When to keep a document.** Keep one if it is genuinely written once and read whole, such as a signed offer. Store it once, never patch it.

#### Follow-up question and quick answer

> **Follow-up:** Auditors want to see the application exactly as it stood at each step. Doesn't the old document model serve that better?
>
> **Quick answer:** The opposite: the old model overwrote history at every step. Append-only step rows are the audit trail. Replay the steps up to step N to rebuild the state, and keep a hash of each step's payload if tamper evidence matters.

> 🔗 **Go deeper:** [PostgreSQL: heaps, tuples and WAL](#db-storage-internals/h-postgresql-heaps-tuples-and-wal) · [Bloat: what it is and how to measure it](#db-postgres-mvcc/h-bloat-what-it-is-and-how-to-measure-it) · [Zero-downtime schema changes](#db-schema-migrations)

### Q605. Hint bits and freezing after a nightly bulk load

> **Scenario.** A pharmacy chain's prescription-claims warehouse bulk-loads 200 million rows at 02:00. At 08:00 only read-only reports run, yet write IOPS spike, WAL generation surges and the read replica lags for an hour. Nothing in the application writes at that time. What is writing, and how do you change the load job so mornings are quiet?

#### Architectural answer

**1. Root cause / core challenge**

Reads in PostgreSQL can write. A freshly loaded row carries only its inserting transaction ID. The first query to examine it checks the commit log and sets **hint bits** on the tuple, so later readers can skip that check. Setting them dirties the page. The 08:00 reports are the first readers of the night's 200 million rows, so they rewrite most of those pages.

That becomes WAL because of checksums. Flexible server reports `data_checksums` as on and read-only for every version. With checksums on, hint-bit changes are WAL-logged. The first change to a page after a checkpoint writes a full-page image. Illustrative arithmetic: 200 million rows at about 80 rows a page is 2.5 million pages. That is roughly 20 GB of page images before `wal_compression`, all generated by SELECTs. The replica must receive and replay it all, so it lags.

Autovacuum adds to the load. Since PostgreSQL 13, enough inserts trigger an insert vacuum that sets visibility-map bits and freezes tuples. At default cost settings Learn estimates autovacuum dirties at most about 4 MB a second, so a 20 GB table takes well over an hour. Autoanalyze also runs. Left alone, an aggressive anti-wraparound vacuum later rewrites the same pages again to freeze them.

How to prove it:

- `pg_stat_statements` shows only SELECTs at 08:00.
- `pg_stat_wal.wal_fpi` climbs anyway.
- `pg_stat_io` (PostgreSQL 16+) shows client backends writing.
- `pg_stat_user_tables` shows `last_autovacuum` and `last_autoanalyze` during the spike, and a large `n_ins_since_vacuum`.

```mermaid
sequenceDiagram
  participant L as Load job
  participant P as Primary
  participant R as Read replica
  participant Q as Morning reports
  L->>P: 02:00 insert 200M rows, no hint bits set
  P->>R: WAL for the load, replica catches up overnight
  Q->>P: 08:00 first SELECTs
  P->>P: Set hint bits, dirty pages, full-page images
  P->>R: Surge of WAL from reads
  P->>P: Insert-triggered autovacuum freezes and analyses
  R-->>Q: Replica lags for an hour
```

**2. Production architectural fix**

1. **Do the first touch inside the batch window.** Load each night's data into a **new table** with `COPY ... FREEZE` in the same transaction that creates it. Rows are written already frozen. Since PostgreSQL 14, COPY FREEZE also sets the visibility-map bits, so no reader or vacuum has to rewrite those pages.
2. **Attach it as a partition.**
   - COPY FREEZE can't target a partitioned table, so build indexes on the standalone table first.
   - Add a CHECK constraint that matches the partition bounds, so the attach can skip its validation scan.
   - Run ANALYZE, then `ATTACH PARTITION`.
3. **If you must load into an existing table,** finish the job with `VACUUM (FREEZE, ANALYZE)` on the loaded partition at 02:30. The page writes and WAL then happen at night, and the replica is caught up by 08:00.
4. **Tune autovacuum for this table.** Per table, raise the insert scale factor or leave insert vacuum to the job. Don't disable autovacuum globally.
5. **Guardrails.**
   - Alert if `wal_fpi` or write IOPS rise between 07:00 and 10:00.
   - Track replica lag at 08:00 as a load-job success criterion.

```csharp
// Shape only — check the current docs (Npgsql binary COPY).
await using var tx = await conn.BeginTransactionAsync();
await new NpgsqlCommand(
    "CREATE TABLE claims_20261211 (LIKE claims INCLUDING DEFAULTS)", conn, tx)
    .ExecuteNonQueryAsync();
await using (var copy = await conn.BeginBinaryImportAsync(
    "COPY claims_20261211 (claim_id, rx_id, amount, claimed_on) " +
    "FROM STDIN (FORMAT BINARY, FREEZE)"))
{
    foreach (var c in rows)
    {
        await copy.StartRowAsync();
        await copy.WriteAsync(c.ClaimId);  await copy.WriteAsync(c.RxId);
        await copy.WriteAsync(c.Amount);   await copy.WriteAsync(c.ClaimedOn);
    }
    await copy.CompleteAsync();
}
await tx.CommitAsync();   // then: indexes, CHECK, ANALYZE, ATTACH PARTITION
```

**3. Key trade-offs**

- **Visibility.** The docs warn that COPY FREEZE makes rows visible to all sessions at once, which breaks normal MVCC rules. That suits a new table nobody reads yet, not one in use.
- **Pipeline change.** "Insert into the big table" becomes create, load, index, attach. That needs DDL rights in the job and care with lock waits on attach.
- **The window grows.** `VACUUM (FREEZE)` moves the WAL to the night but doesn't remove it. COPY FREEZE avoids most of it.
- **Batch shape.** If loads arrive as small trickles all day, these tricks don't apply. Tune insert vacuum instead, and accept steady background writes.

#### Follow-up question and quick answer

> **Follow-up:** Could you just turn off checksums or `wal_log_hints` to stop the WAL?
>
> **Quick answer:** No. On flexible server both are read-only, and checksums are on. They also protect you: checksums are how silent page corruption gets caught. Change when the pages are first touched, not whether that touch is logged.

> 🔗 **Go deeper:** [Transaction ID wraparound and freezing](#db-postgres-mvcc/h-transaction-id-wraparound-and-freezing) · [Autovacuum: the caretaker's rota](#db-postgres-mvcc/h-autovacuum-the-caretaker-s-rota) · [Declarative partitioning](#db-postgres-scale/h-declarative-partitioning-one-logical-table-many-physical-ones)

### Q606. Random UUID keys, v7 and the creation-time leak

> **Scenario.** A clinic-booking SaaS uses random UUIDv4 primary keys on a 2 TB appointments table, and index inserts now drive most of its WAL and buffer misses. On PostgreSQL 18 the team weighs `uuidv7()`, bigint identity or keeping v4, while security objects that v7 leaks creation time in public URLs. What do you decide?

#### Architectural answer

**1. Root cause / core challenge**

A v4 key is random, so each insert lands on a random leaf page of the primary key B-tree. The same happens in every child table whose foreign-key index holds `appointment_id`. On a 2 TB table those indexes are far bigger than shared buffers, so three costs follow:

- **Buffer misses.** Nearly every insert has to read a cold leaf page.
- **Full-page images.** With `full_page_writes` on (the default), the first change to a page after each checkpoint writes the whole 8 KB page to WAL. Random inserts touch thousands of different pages per checkpoint cycle, so most of the WAL is page images, not row data.
- **Half-empty pages.** Leaves split in the middle and stay partly empty. PostgreSQL packs leaves to the index fillfactor (90 by default) only when it extends the index at the right edge, with new largest keys.

A time-ordered key puts each insert on the right-hand edge. That is one hot page, about one page image per checkpoint, and dense leaves.

How to prove it:

- Per INSERT statement in `pg_stat_statements`: `shared_blks_read`, `wal_fpi` and `wal_bytes`.
- Server-wide in `pg_stat_wal`: `wal_fpi` against `wal_records`.
- `avg_leaf_density` from `pgstatindex` (pgstattuple is supported on flexible server).

The security point is valid but narrow. PostgreSQL 18's `uuidv7()` embeds a millisecond Unix timestamp, and `uuid_extract_timestamp()` reads it back. A public appointment URL would therefore show when the booking was made and, across many links, the booking rate. The optional `shift` argument only moves the timestamp by a fixed interval. That is obfuscation, not secrecy.

**2. Production architectural fix**

Decide in two parts: the storage key and the public identifier.

1. **New rows get v7 keys now.** Set the column default to `uuidv7()`, or generate the values in the app. The Npgsql EF Core provider has generated v7 GUID keys client-side by default since 9.0. Nothing changes in the schema or the foreign keys, and existing v4 rows stay as they are.
   - PostgreSQL compares `uuid` values byte by byte, so v7 values stay ordered there. SQL Server is different, as [Q578](#sa-m12/h-q578-random-guid-clustered-keys-bloat-a-4-tb-crm) shows.
   - The new v7 values form one rising band in the middle of the old v4 key space. Locality returns at once, but leaves in that band may split less tidily than at the right edge, so watch `avg_leaf_density`.
2. **Stop exposing the key.** Add a separate `public_ref` column that holds a random token, and give it a unique index. URLs and APIs use only this column.
   - It is one random index instead of a random primary key plus every child foreign-key index.
   - Don't add it with `DEFAULT gen_random_uuid()` in one statement. A volatile default rewrites the whole 2 TB table. Add it nullable, set the default for new rows, backfill in batches, then build the index `CONCURRENTLY`.
3. **Bigint identity only where the migration pays.** An 8-byte identity gives the smallest and densest indexes. But converting a 2 TB parent and all its children means a full expand-and-contract migration. Choose it for new services, not this table.
4. **Guardrails.**
   - A schema lint rejects new random-UUID primary keys and any key column in public routes.
   - IDs never stand in for authorisation, whichever version you pick.

```sql
-- Shape only — check the current docs.
SELECT calls, shared_blks_read / calls AS reads_per_insert,
       wal_fpi / calls AS fpi_per_insert, wal_bytes / calls AS wal_per_insert
FROM pg_stat_statements WHERE query ILIKE 'insert into appointments%';
SELECT avg_leaf_density, leaf_fragmentation FROM pgstatindex('appointments_pkey');

ALTER TABLE appointments ALTER COLUMN id SET DEFAULT uuidv7();   -- new rows only
ALTER TABLE appointments ADD COLUMN public_ref uuid;             -- no rewrite
ALTER TABLE appointments ALTER COLUMN public_ref SET DEFAULT gen_random_uuid();
-- backfill old rows in batches of ~10k (illustrative), then:
CREATE UNIQUE INDEX CONCURRENTLY appointments_public_ref_uq ON appointments (public_ref);
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Keep v4 | No change | WAL, misses and half-empty leaves grow with the table |
| v7 key plus random public token | Locality now, no change to the foreign keys, nothing leaks | One extra 16-byte random index and a backfill |
| v7 key encrypted into a token at the edge | No extra column or index | Key management; rotating the key breaks old links |
| Bigint identity plus public token | Smallest indexes | A multi-week migration of the parent and its children |

#### Follow-up question and quick answer

> **Follow-up:** Mobile clients create appointments offline with .NET's `Guid.CreateVersion7()`. Does locality survive?
>
> **Quick answer:** Mostly. Npgsql sends the bytes in standard UUID order and PostgreSQL sorts them byte by byte, so the values stay time-ordered. Clock skew and late sync scatter some inserts back into older pages, which costs a little density but not the WAL win. Keep `public_ref` server-generated so a client can't choose a guessable one.

> 🔗 **Go deeper:** [Unique IDs at scale, UUIDv7 included](#sd-interview-tier2/h-q33-how-would-you-generate-unique-ids-at-scale-compare-auto-increment-uuids-snowflake-and-uuidv7) · [The write-ahead log](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first) · [PostgreSQL indexing edges](#db-indexing/h-postgresql-same-ideas-different-edges)

### Q607. Reclaiming 1.1 TB of bloat on a 24x7 table

> **Scenario.** A UK retail bank's 24x7 card-authorisation table is 1.6 TB, of which 1.1 TB is bloat from a vacuum outage last quarter. Options: VACUUM FULL in a window, an online repack extension, rebuilding into a partitioned table, or waiting for PostgreSQL 19's REPACK CONCURRENTLY, only in preview on flexible server. Which do you choose?

#### Architectural answer

**1. Root cause / core challenge**

Plain VACUUM has already turned the dead rows into free space, but that space stays inside the table's files. Only a rewrite copies the roughly 0.5 TB of live rows into new files and returns the rest. Every rewrite has to manage three things: the lock, the disk and the swap.

- **VACUUM FULL** holds an `ACCESS EXCLUSIVE` lock for the whole rewrite. No reads and no writes for hours on an authorisation path, so it is out.
- **pg_repack** is supported on flexible server for PostgreSQL 18 (version 1.5.3).
  - It holds the strong lock only briefly, at the start and at the swap. In between it takes `SHARE UPDATE EXCLUSIVE`, so DML continues.
  - It needs a primary key or a unique NOT NULL index. Triggers log changes while it copies.
  - On flexible server, run it as `azure_pg_admin`.
- **PostgreSQL 19 status.** The title's premise needs a correction: PostgreSQL 19 is no longer unreleased. The community released it on 19 November 2026.
  - Its new `REPACK` command replaces VACUUM FULL and CLUSTER, which stay for compatibility.
  - Its `REPACK (CONCURRENTLY)` does most of the work under `SHARE UPDATE EXCLUSIVE`, captures changes with logical decoding, and takes `ACCESS EXCLUSIVE` only for the final file swap.
  - On flexible server, PostgreSQL 19 is **preview**, limited to five regions.

The proof comes before any choice. Measure heap against index bloat with `pgstattuple_approx` and `pgstatindex`. Also confirm that the cause of the vacuum outage is fixed, or the table bloats again.

**2. Production architectural fix**

Choose **pg_repack now, partitioning next, REPACK later**.

1. **Reindex first.** If much of the bloat is in the indexes, `REINDEX INDEX CONCURRENTLY` recovers it with no extension and no table rewrite.
2. **Rehearse pg_repack.** Restore a point-in-time copy to a new server and replay authorisation traffic against it. Measure the trigger overhead on p99 latency and how long the rewrite takes.
3. **Check the disk.** pg_repack's docs ask for free space up to about twice the table plus its indexes. The new copy holds only live rows, but the log table grows during the run. Storage can only be scaled up, never down, so an autogrow step taken now is permanent.
4. **Run it in the quietest hour.** Use `--wait-timeout` with `--no-kill-backend`, so that it skips rather than cancels other sessions' queries when it can't get its lock. Freeze DDL for the duration, and alert on lock waits.
5. **Partition as the durable fix.** Card authorisations are time-series data with retention.
   - Partition by authorisation date, so retention becomes detaching or dropping a partition, not a mass DELETE.
   - Each partition is vacuumed on its own, so the next vacuum outage is bounded.
   - Costs: the primary key must include the date, and queries without a date predicate touch every partition ([Q591](#sa-m12/h-q591-date-partitioning-that-slowed-customer-queries)).
   - Migrate by logical replication to a **new** server whose subscriber table is partitioned. This is also the only way to get the oversized disk back. Sequences aren't replicated on 18, so set them at cutover.
6. **REPACK (CONCURRENTLY) later.** Revisit it when 19 is GA on flexible server and you have upgraded.
   - In-place major version upgrade requires removing read replicas first.
   - It refuses partitioned tables (so it runs per partition after step 5), and fails if more than about 104 million rows change while it runs.

```bash
# Shape only — check the current docs. Run as a member of azure_pg_admin.
pg_repack -h <server>.postgres.database.azure.com -U <admin> -d payments \
  --table=public.card_authorisations --no-superuser-check \
  --wait-timeout=30 --no-kill-backend --jobs=4 --dry-run
```

```mermaid
flowchart TD
  A["1.1 TB bloat measured"] --> B{"Mostly index bloat?"}
  B -->|"yes"| C["REINDEX CONCURRENTLY"]
  B -->|"no"| D{"Cause of vacuum outage fixed?"}
  D -->|"no"| E["Fix horizon and autovacuum first"]
  D -->|"yes"| F["pg_repack rehearsal on a restored copy"]
  F --> G["pg_repack in the quiet hour"]
  G --> H["Partitioned table on a new server"]
  H --> I["REPACK CONCURRENTLY per partition once 19 is GA"]
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| VACUUM FULL | Simple and thorough | Hours of total outage; ruled out at 24x7 |
| pg_repack | Online, GA today | Trigger overhead, disk headroom, two brief exclusive locks |
| Partitioned rebuild on a new server | Bounded vacuum, cheap retention, smaller disk | A project: key change, query changes, cutover |
| Wait for REPACK CONCURRENTLY | Built in, no triggers | Preview on Azure; a .0 release; scans stay slow meanwhile |

#### Follow-up question and quick answer

> **Follow-up:** Inserts reuse free space anyway. Why rewrite at all?
>
> **Quick answer:** The free space map does hand those pages to new inserts. If a few weeks of volume refills 1.1 TB (illustrative), reindex and wait. If not, every sequential scan, backup and replica seed keeps paying for 1.6 TB, and the reused pages scatter new rows across the old file, which hurts range scans by date.

> 🔗 **Go deeper:** [VACUUM FULL vs pg_repack vs REPACK](#db-postgres-mvcc/h-vacuum-full-vs-pgrepack-vs-repack-concurrently) · [Declarative partitioning](#db-postgres-scale/h-declarative-partitioning-one-logical-table-many-physical-ones) · [Expand and contract](#db-schema-migrations/h-expand-and-contract-the-four-phases)

## Autovacuum, the vacuum horizon and transaction ID wraparound (Q608–Q616)

### Q608. Default autovacuum on a 1.8-billion-row table

> **Scenario.** An e-commerce platform's 1.8-billion-row order-lines table is vacuumed by autovacuum about once a week, and each run takes 30 hours while scans slow threefold. Every autovacuum setting is the server default. What is wrong with the thresholds and throttling for a table this size, and how do you tune it per table?

#### Architectural answer

**1. Root cause / core challenge**

The defaults are proportional, which suits small tables and fails big ones. Autovacuum faces two separate questions here: when to start, and how fast to go.

**When to start.** A table becomes due once its dead rows exceed `autovacuum_vacuum_threshold` (50) plus `autovacuum_vacuum_scale_factor` (0.2) times its row count.

- That is 50 + 0.2 × 1.8 billion = **360 million** dead rows.
- At about 50 million updated or deleted rows a day (illustrative), that works out to one run a week.
- PostgreSQL 18 adds `autovacuum_vacuum_max_threshold`, which defaults to 100 million and caps the trigger. On 18 that means every two days: better, but still far too late.

Analysis is just as late: the analyse trigger waits for 10% of the table to change, about 180 million rows. Planner statistics go stale in between.

**How fast to go.** Vacuum spends a budget of `vacuum_cost_limit` (200 points), then sleeps for `autovacuum_vacuum_cost_delay` (2 ms). That budget is shared across all running workers.

- Each dirtied page costs 20 points. So once vacuum is removing dead rows, it manages about 10 pages per 2 ms, roughly 40 MB/s, for all workers together.
- The dead-row list lives in `autovacuum_work_mem`, which falls back to `maintenance_work_mem`. Each time the list fills, vacuum has to scan **every index** once.
- Before PostgreSQL 17 the list was capped at 1 GB, about 179 million six-byte row IDs. So 360 million dead rows meant at least two full passes over every index.
- PostgreSQL 17 stores the list far more compactly and removed the 1 GB cap.

Thirty hours follows: a slow budget, several index passes and IOPS shared with live traffic. Meanwhile the dead rows, stale visibility-map bits (so index-only scans fall back to the heap) and old statistics give you the threefold slowdown.

How to prove it:

- `pg_stat_user_tables`: `n_dead_tup`, `last_autovacuum`, and on 18 `total_autovacuum_time`.
- `pg_stat_progress_vacuum`: `index_vacuum_count` above 1 shows repeated index passes.
- `log_autovacuum_min_duration` output.
- On 18, `track_cost_delay_timing` shows how long vacuum spent asleep. Check it is exposed on your server.

**2. Production architectural fix**

1. **Rule out the horizon.** If `n_dead_tup` stays high after a run, something is holding the xmin horizon back. Tuning won't help until that is released ([Q610](#sa-m13/h-q610-weekend-bloat-triage-when-nothing-seemed-to-run)).
2. **Catch up once by hand.** In a quiet hour, run `VACUUM (VERBOSE, PARALLEL 4)` with `vacuum_cost_delay = 0` for that session, then `ANALYZE`. Before you remove the throttle, check the headroom in the Disk IOPS Consumed Percentage metric.
3. **Use per-table triggers, not a global change.** Set a scale factor of 0 and a fixed threshold, about 0.25–0.5% of the rows (illustrative), so runs are small and frequent.
4. **Give this table its own budget.** A table with its own cost limit or delay is excluded from the shared balancing, so its worker keeps the full budget. Do this for one or two critical tables, not fifty.
5. **Memory.** Raise `autovacuum_work_mem`. Learn suggests about 50 MB of `maintenance_work_mem` per GB of RAM, up to 2 GB on flexible server, and warns that too much can cause out-of-memory errors. On 17 or later, one pass usually suffices.
6. **Partition by order date.** Each month's partition is vacuumed on its own. Closed months are frozen once and then left alone, and PostgreSQL 18's eager freezing makes that cheaper.
7. **Guardrails.** Alert on dead-row ratio and time since the last autovacuum for the top tables. Enable `metrics.autovacuum_diagnostics`, and keep `log_autovacuum_min_duration` at a few seconds.

```sql
-- Shape only — check the current docs. Thresholds are illustrative.
ALTER TABLE order_lines SET (
  autovacuum_vacuum_scale_factor = 0,         autovacuum_vacuum_threshold = 5000000,
  autovacuum_vacuum_insert_scale_factor = 0,  autovacuum_vacuum_insert_threshold = 10000000,
  autovacuum_analyze_scale_factor = 0,        autovacuum_analyze_threshold = 2000000,
  autovacuum_vacuum_cost_limit = 2000,        autovacuum_vacuum_cost_delay = 1
);
SELECT relid::regclass, phase, heap_blks_scanned, heap_blks_total,
       index_vacuum_count, dead_tuple_bytes
FROM pg_stat_progress_vacuum;
```

**3. Key trade-offs**

- **Frequent small runs** add steady I/O but avoid 30-hour storms. Most pages are skipped once the visibility map is current.
- **A private cost budget** speeds this table up but can starve other tables. Raise `autovacuum_max_workers` (dynamic on 18, up to `autovacuum_worker_slots`) and the global limit together.
- **Removing the throttle** competes with the evening peak. On Premium SSD v2 you can raise IOPS temporarily instead.
- **Partitioning** is the durable fix, but it is a migration with query-shape consequences.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the global scale factor to 0.01 and be done?
>
> **Quick answer:** It changes every table. A 1,000-row table would then be vacuumed after about 60 changes, all day long, and the shared budget would be spread thinner. Global settings are for the long tail. The handful of huge tables get their own thresholds and budgets.

> 🔗 **Go deeper:** [Autovacuum, the caretaker's rota](#db-postgres-mvcc/h-autovacuum-the-caretaker-s-rota) · [Per-table autovacuum and fillfactor](#db-postgres-mvcc/h-5-per-table-autovacuum-and-fillfactor) · [Vacuum knobs cheat sheet](#db-cheatsheet/h-postgresql-vacuum-knobs)

### Q609. Autovacuum starvation across 600,000 tenant tables

> **Scenario.** An HR SaaS gives each of 4,000 customers its own schema, about 600,000 tables in one database. Small, busy tables now go weeks without a vacuum and carry 50x bloat, although autovacuum workers are always busy. Why can autovacuum not keep up, and is the fix tuning, consolidation or a different tenancy model?

#### Architectural answer

**1. Root cause / core challenge**

Autovacuum was designed for a few hundred tables per database, not 600,000. Here is what a worker does:

1. It starts in the database every `autovacuum_naptime` (60 s), up to `autovacuum_max_workers` (3 by default).
2. It builds a list of every table that needs vacuum or analyse.
3. Up to PostgreSQL 18, it then works through that list **in `pg_class` order**, not by urgency. PostgreSQL 19 adds a scoring system to prioritise tables.

At this scale, three effects stack up:

- **The walk is long.** With 600,000 tables, plus their TOAST tables, a worker spends hours visiting tables in catalogue order. A 2,000-row table that needs a vacuum every few minutes waits until a worker reaches it again. Its threshold is just 50 + 0.2 × rows, so it crosses that over and over in the meantime. That is the 50x bloat.
- **Busy workers aren't productive workers.** Postgres docs warn that large tables can hold every worker for long periods. Separately, every one of the 600,000 tables needs an anti-wraparound freeze each time its age passes `autovacuum_freeze_max_age` (200 million XIDs), even if it is idle. Tenants onboarded together come due together.
- **One shared budget.** The default cost limit of 200 is split across all workers.

There is overhead beyond vacuum too. The catalogues themselves bloat, each backend's relation cache grows with the tables it touches, and each schema migration runs 4,000 times. PostgreSQL 15 moved statistics into shared memory, which removed the old per-table stats-file cost but not the walk.

How to prove it:

- The distribution of `last_autovacuum` against `n_dead_tup` in `pg_stat_user_tables`.
- What the workers are doing right now: `pg_stat_activity` where `backend_type = 'autovacuum worker'`, which shows "to prevent wraparound" for freeze runs, plus `pg_stat_progress_vacuum`.
- Tables vacuumed per hour, from autovacuum logs with `log_autovacuum_min_duration = 0` set briefly.

**2. Production architectural fix**

1. **Vacuum the hot tables on a schedule.** pg_cron is supported (1.6 on 18). A job every few minutes vacuums the top tables by dead-row count, and a VACUUM on a small table costs milliseconds. It is a crutch, not a fix.
2. **Tune within limits.** On 18, `autovacuum_max_workers` is dynamic up to `autovacuum_worker_slots` (16 by default, static on Azure).
   - Raise the workers to 6–8 (illustrative) **and** raise `autovacuum_vacuum_cost_limit` in proportion. Learn warns that more workers alone just makes each one slower.
   - Give the few large tenant tables their own triggers, so they're vacuumed early and briefly rather than monopolising workers.
   - Watch memory: each worker can use `autovacuum_work_mem`.
3. **Change the tenancy model; that's the real fix.**
   - Consolidate the long tail of small tenants into shared tables: `tenant_id` leading every key and index, plus row-level security as a backstop to app filters ([Q476](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers)).
   - About 150 well-tuned tables replace 600,000, and you partition them if they grow large.
   - Large or regulated tenants keep a dedicated schema, database or server. The result is a hybrid: pooled by default, isolated by contract.
4. **Or spread the schemas.** Run several servers as deployment stamps of a few hundred schemas each. Alternatively, use Elastic clusters (Citus-based) with schema-based sharding, which places each tenant schema on a node so that every node's autovacuum handles a share.
5. **Plan for 19, don't wait for it.** Its scoring would put the urgent tables first. Check them in `pg_stat_autovacuum_scores` once 19 is GA on flexible server.

```sql
-- Shape only — check the current docs. Hot tables autovacuum isn't reaching.
SELECT schemaname, relname, n_live_tup, n_dead_tup, last_autovacuum
FROM pg_stat_user_tables
WHERE n_dead_tup > 50 + 0.2 * n_live_tup
ORDER BY n_dead_tup DESC LIMIT 200;

-- A procedure that runs VACUUM on the top N tables of that list (one statement each).
SELECT cron.schedule('vacuum-hot-tables', '*/5 * * * *', 'CALL ops.vacuum_hot_tables(200)');
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| pg_cron hot-table vacuum | Relief today | Treats symptoms; one more job to own |
| More workers and budget | Some throughput | Memory and I/O; doesn't fix catalogue order |
| Shared tables with tenant ID and RLS | Autovacuum works as designed; one migration per release | A cross-tenant leak risk to engineer out; noisy neighbours |
| Stamps or schema-based sharding | Keeps schema isolation | More servers to run and upgrade |

#### Follow-up question and quick answer

> **Follow-up:** Why not one database per tenant instead?
>
> **Quick answer:** The launcher tries to start a worker in every database each naptime, so 4,000 databases mean a launch every 15 ms against three to sixteen workers. Most databases would still wait. Connection pools also fragment per database ([Q461](#sa-m10/h-q461-per-tenant-connection-strings-fragment-the-pool)), and Azure's per-database metric dimensions stop at 30–50 databases.

> 🔗 **Go deeper:** [Database per service vs schema vs shared](#services-data/h-database-per-service-vs-schema-per-service-vs-shared-database) · [Elastic clusters](#db-postgres-scale/h-elastic-clusters-when-one-server-isn-t-enough) · [Autovacuum, the caretaker's rota](#db-postgres-mvcc/h-autovacuum-the-caretaker-s-rota)

### Q610. Weekend bloat triage when nothing seemed to run

> **Scenario.** On Monday morning every query at a specialty insurer runs four times slower, and its tables have grown 300 GB since Friday. Autovacuum ran all weekend but removed almost nothing, and no batch job or long query ran. Walk me through your triage to the cause in minutes, and the guardrails that stop it recurring.

#### Architectural answer

**1. Root cause / core challenge**

"Autovacuum ran but removed nothing" means the **xmin horizon** is stuck. VACUUM can't remove any row version that some snapshot might still need, so the oldest snapshot anyone holds sets the limit for the whole server. Autovacuum keeps waking up because the thresholds are exceeded, scans, finds the rows dead but not removable, and leaves. That burns I/O all weekend while the tables grow.

"No long query" rules out only one kind of horizon holder. The others don't look like queries at all:

- **A session idle in transaction.** A BI tool, a psql window or a leaked pooled connection ran `BEGIN` on Friday and never committed. It shows as `idle in transaction`, with no query running.
- **A physical replication slot.** With `hot_standby_feedback` on, its `xmin` comes from a replica's oldest snapshot. Someone's open session on the replica therefore holds back the primary. Read replicas on flexible server use replication slots by default.
- **An orphaned prepared transaction** from two-phase commit, which survives restarts. It can only happen if `max_prepared_transactions` is above 0.
- **A logical slot**, such as a stopped CDC connector. This is a trap. Its `catalog_xmin` holds back only **catalogue** cleanup, while it retains WAL until storage fills. It fills the disk, but it doesn't bloat user tables, so don't stop the hunt there.

The fourfold slowdown is the same cause: dead versions, bloated indexes and unset visibility-map bits make every query read more pages.

**2. Production architectural fix**

Triage, in the first 10 minutes:

1. **Confirm the horizon.** Run `VACUUM (VERBOSE)` on one bloated table. It reports rows that are "dead but not yet removable" and a removable cutoff that hasn't moved since Friday. The Oldest xmin Age metric (`oldest_backend_xmin_age`, needs `metrics.collector_database_activity`) shows the same for backends.
2. **Run one query across all four holders** (below). Sort by age; the oldest wins.
3. **Release it.**
   - Terminate the idle session after a quick check with its owner.
   - Drop a dead slot with `pg_drop_replication_slot`. A live replica behind it would then need a rebuild.
   - Cancel the replica session, or switch feedback off.
   - Resolve the prepared transaction with `COMMIT PREPARED` or `ROLLBACK PREPARED`, but only after asking the transaction coordinator which outcome it recorded.
4. **Catch up.** Run a manual `VACUUM (PARALLEL n)` and `ANALYZE` on the worst tables, with the session's cost delay at 0 if IOPS allow. The 300 GB becomes reusable free space. Rewrite only if it won't be reused ([Q607](#sa-m13/h-q607-reclaiming-1-1-tb-of-bloat-on-a-24x7-table)).

Guardrails:

- **Timeouts per role.** Set `idle_in_transaction_session_timeout` (5–15 min, illustrative), `transaction_timeout` (17 and later) and `statement_timeout` on application and BI roles.
- **Slots.** `idle_replication_slot_timeout` (PostgreSQL 18, dynamic on flexible server) invalidates slots that sit idle too long. `max_slot_wal_keep_size` is read-only at -1 on flexible server, so alert on Transaction Log Storage Used instead.
- **Prepared transactions.** Keep `max_prepared_transactions = 0` unless you use two-phase commit.
- **Alerts.** Alert on Oldest xmin Age and Maximum Used Transaction IDs (a stuck horizon also stops freezing). A pg_cron job records slot and prepared-transaction ages. Use the portal's "Autovacuum blockers and wraparound" troubleshooting guide in runbooks.
- **Code.** Every Npgsql transaction sits in a `using` block.

```sql
-- Shape only — check the current docs. Who holds the horizon?
SELECT 'backend' AS holder, pid::text AS id, state, age(backend_xmin) AS xmin_age
FROM pg_stat_activity WHERE backend_xmin IS NOT NULL
UNION ALL
SELECT 'slot ' || slot_type, slot_name, active::text, age(xmin)
FROM pg_replication_slots WHERE xmin IS NOT NULL
UNION ALL
SELECT 'slot catalog only', slot_name, active::text, age(catalog_xmin)
FROM pg_replication_slots WHERE catalog_xmin IS NOT NULL
UNION ALL
SELECT 'prepared xact', gid, owner::text, age(transaction)
FROM pg_prepared_xacts
ORDER BY xmin_age DESC;
```

```mermaid
flowchart TD
  S["Bloat grows, autovacuum busy"] --> V["VACUUM VERBOSE on one table"]
  V --> Q{"Dead but not yet removable?"}
  Q -->|"no"| T["Thresholds and throttling, see Q608"]
  Q -->|"yes"| H["One query, four holders"]
  H --> B["Idle in transaction, terminate"]
  H --> P["Physical slot with feedback, fix replica"]
  H --> X["Prepared transaction, ask coordinator"]
  H --> L["Logical slot, WAL and catalogues only"]
  B --> C["Manual VACUUM and ANALYZE"]
  P --> C
  X --> C
```

**3. Key trade-offs**

- **Idle timeouts** kill sessions that a human or a tool left open. Set them per role, so maintenance jobs can still run long.
- **Slot timeouts** protect the primary, but they invalidate a CDC slot during a long consumer outage, which forces a re-snapshot.
- **Feedback off on replicas** protects the primary, but it brings back query cancellations on the replica.

#### Follow-up question and quick answer

> **Follow-up:** Would `idle_replication_slot_timeout` alone have prevented this weekend?
>
> **Quick answer:** Only if the holder was an idle slot. An active replica feeding back an old snapshot, an idle-in-transaction session or a prepared transaction would bypass it. Set it longer than your longest tolerated consumer outage, and alert well before it fires.

> 🔗 **Go deeper:** [The xmin horizon](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) · [One query, four suspects](#db-postgres-mvcc/h-1-who-is-holding-the-horizon-one-query-four-suspects) · [KQL for autovacuum and wraparound](#db-postgres-mvcc/h-7-kql-autovacuum-and-wraparound-in-log-analytics)

### Q611. Hot standby feedback bloats the primary

> **Scenario.** A media-streaming company's analysts kept having hours-long queries on a read replica cancelled with a conflict-with-recovery error, so the team turned on `hot_standby_feedback`. A month later the primary's busiest tables are five times bloated. What did the change do to the primary, and how do you serve long analytics without either failure?

#### Architectural answer

**1. Root cause / core challenge**

The original cancellations were snapshot conflicts. Vacuum on the primary removes dead rows, and that cleanup is replayed on the replica. Replay then needs to remove row versions that a four-hour query on the replica can still see. The replica waits up to `max_standby_streaming_delay` before it cancels the query. The PostgreSQL default is 30 seconds, and flexible server ships the same 30000 ms.

`hot_standby_feedback` fixes that by sending the replica's oldest xmin up to the primary. The PostgreSQL docs say it "prevents VACUUM from removing recently-dead rows" and warn that it "can cause database bloat on the primary". In effect, every analytics query on the replica now counts as an open transaction on the primary. Analysts run these queries back to back, so the primary's vacuum horizon is always hours behind. On the busiest tables, every update in those hours leaves a dead version that vacuum and HOT pruning are not allowed to remove. Autovacuum runs, finds little it can remove, and the files grow. When the horizon moves on, the space becomes reusable, but the files never shrink: hence five times the size.

```mermaid
flowchart LR
    Q["Four-hour query<br/>on the read replica"] --> F["hot standby feedback<br/>reports replica xmin"]
    F --> P["Primary vacuum horizon<br/>held hours back"]
    P --> D["Dead rows on busy tables<br/>not removable"]
    D --> B["Files grow:<br/>five times bloat"]
```

How to prove it:

- On the primary, `pg_stat_replication.backend_xmin` is documented as the standby's horizon "reported by hot_standby_feedback". Flexible server replicas stream through replication slots, so also check `pg_replication_slots.xmin`. Its age tracks the replica's longest query.
- `VACUUM (VERBOSE)` on a hot table reports dead row versions that are not yet removable.

**2. Production architectural fix**

1. **Stop the damage today.** Set `hot_standby_feedback` to off on the replica. It is a dynamic parameter on flexible server. `backend_xmin` clears, and autovacuum starts reclaiming. Vacuum won't return the space; plan an online repack or rebuild.
2. **Give each replica one job.** Learn says replica parameters can differ from the primary's. The exceptions are the five shared-memory settings, such as `max_connections`, which must be equal or higher on the replica.
   - *Operational replica:* this is the promotion candidate behind the virtual endpoint. Keep feedback off and the 30-second delay, and set a short `statement_timeout`.
   - *Analytics replica:* keep feedback off too, but raise `max_standby_streaming_delay` to several hours, or −1 to wait for ever. Replay then pauses while a conflicting query runs, so this replica falls behind and catches up afterwards. Show the **Read Replica Lag** metric on the dashboards so analysts know how fresh the data is. Never promote this one.
   - Don't hang the analytics replica off a cascade with feedback on: the docs say feedback is passed upstream until it reaches the primary.
3. **Move the longest work off Postgres.** Fabric mirroring from flexible server is GA for General Purpose and Memory Optimized sources. It copies tables into OneLake as Delta, so hours-long scans run there. It uses logical decoding, and Learn warns that long transactions hold WAL on the source, so watch **Transaction Log Storage Used**. For recurring reports, pre-aggregate into summary tables so no query needs four hours.
4. **Guardrails.** Alert on slot `xmin` age on the primary. Make "feedback on" a reviewed change that comes with a replica `statement_timeout`.

```sql
-- On the primary: how far back is each standby holding vacuum?
SELECT application_name, backend_xmin, age(backend_xmin) AS xmin_age
FROM pg_stat_replication;
SELECT slot_name, slot_type, age(xmin) AS xmin_age
FROM pg_replication_slots ORDER BY age(xmin) DESC NULLS LAST;

-- On the replica: which conflicts cancel queries?
SELECT datname, confl_snapshot, confl_lock, confl_bufferpin
FROM pg_stat_database_conflicts;
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Feedback on | No snapshot cancellations | Primary bloat grows with the longest replica query |
| Feedback off, long delay on an analytics-only replica | Primary untouched, queries finish | Replica can be hours stale; an extra server to pay for |
| Fabric mirroring | Scans off Postgres entirely | Logical decoding load, WAL retention risk, a new platform |
| Feedback on plus replica `statement_timeout` | Bloat window is bounded | Analysts' longest queries still die |

#### Follow-up question and quick answer

> **Follow-up:** Can't you keep feedback on and just cap replica queries at 30 minutes?
>
> **Quick answer:** Yes. That is a fair compromise for moderate reports, because the primary's horizon can then lag by about 30 minutes at most. Bloat on hot tables is bounded by 30 minutes of update churn, not hours. It doesn't serve the four-hour queries, though, so those still need the lagging analytics replica or Fabric.

> 🔗 **Go deeper:** [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) · [Read replicas: take the reading elsewhere](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere) · [The Azure SQL version: an open reporting transaction](#sa-m12/h-q589-open-reporting-transaction-grows-the-version-store)

### Q612. Orphaned prepared transactions hold back wraparound

> **Scenario.** A payments clearing house's ledger on flexible server starts warning about transaction ID wraparound, though autovacuum looks healthy and no session is older than ten minutes. The application commits through two-phase commit via a transaction coordinator. Walk me through your triage and safe recovery, and name the alert that should have fired weeks earlier.

#### Architectural answer

**1. Root cause / core challenge**

After `PREPARE TRANSACTION`, a transaction belongs to no session. The docs say it is "no longer associated with the current session", its state is stored on disk, and it "continues to hold whatever locks it held". It survives disconnects, failovers and restarts until someone runs COMMIT PREPARED or ROLLBACK PREPARED.

If the coordinator crashes, loses its log or times out between phase one and phase two, the branch is orphaned: prepared, and never resolved. It keeps its XID, so vacuum cannot freeze past it. Autovacuum does run, so "healthy" looks true. But `relfrozenxid` on every table stops advancing, and `age(datfrozenxid)` climbs towards the warning point. The docs warn that leaving transactions prepared "could cause the database to shut down to prevent transaction ID wraparound".

"No session older than ten minutes" was the trap. `pg_stat_activity` lists backends, and a prepared transaction has no backend.

How to prove it:

- `pg_prepared_xacts` shows each `gid`, `owner`, `database`, the `prepared` time and the XID. The PostgreSQL wraparound-recovery steps and Learn's autovacuum troubleshooting guide both make this the first check.
- `age(transaction)` for the oldest entry is close to `age(datfrozenxid)`.
- In `pg_locks`, the orphan's locks show no `pid`.

**2. Production architectural fix**

1. **Don't restart, and don't guess.** A restart changes nothing, because prepared transactions survive it. Rolling back a branch that the coordinator recorded as committed would split the ledger from the other participant.
2. **Resolve each `gid` against the coordinator's decision log.**
   - Commit decision recorded: run COMMIT PREPARED.
   - No decision recorded: the usual presumed-abort rule means ROLLBACK PREPARED.
   - Coordinator log lost: reconcile with the other participant's state before you decide.    - Connect to the database named in `pg_prepared_xacts`, as the owning role. The docs allow only the original user or a superuser, and the flexible server admin is not a superuser.
3. **Let vacuum catch up.** Run plain VACUUM on the tables with the oldest `relfrozenxid` first. Watch `age(datfrozenxid)` fall.
4. **Fix the coordinator.** On start-up, it must scan `pg_prepared_xacts` and finish every in-doubt branch. Give phase two a deadline and alert on breaches.
5. **The alerts that should have fired weeks ago:**
   - The default-enabled **Maximum Used Transaction IDs** metric, with a threshold far below danger (illustrative: 500 million).
   - A monitoring query alerting when any prepared transaction is older than a few minutes.
   - Azure Advisor's transaction-wraparound recommendation, which Learn says triggers at 1 billion. Route it to an alert.
   - The **PostgreSQL remaining transactions** log category (`PGSQLDbTransactionsStats`) reports XID age per database.
   - Don't lean on the enhanced **Oldest xmin Age** metric. Learn describes it as the oldest *backend* xmin, so it may not count prepared transactions (check).
6. **Retire 2PC if you can.** The docs say PREPARE TRANSACTION "is not intended for use in applications". Use a transactional outbox with idempotent consumers, or a saga. Once 2PC is gone, set `max_prepared_transactions` back to 0. That is the flexible server default, and changing it is static, so it needs a restart. Remember that replicas need a value equal to or higher than the primary's, so lower the primary first.

```sql
-- Triage: the orphans and the damage
SELECT gid, owner, database, prepared,
       now() - prepared AS held_for, age(transaction) AS xid_age
FROM pg_prepared_xacts ORDER BY age(transaction) DESC;

SELECT datname, age(datfrozenxid) AS xid_age FROM pg_database ORDER BY 2 DESC;

-- Only after the coordinator's log confirms each outcome,
-- connected to that database as the owning role:
COMMIT PREPARED   'clr-2026-11-14-000731';  -- decision logged as commit
ROLLBACK PREPARED 'clr-2026-11-14-000912';  -- no decision: presumed abort
```

**3. Key trade-offs**

- **Keep 2PC with a recovering coordinator.** You keep atomic cross-resource commits. Every coordinator outage still pins vacuum and holds row locks until someone resolves it.
- **Outbox plus idempotent consumers.** No in-doubt state inside Postgres. The cost is eventual consistency and reconciliation jobs, which a clearing house usually runs anyway.
- **Saga.** Fits multi-step business flows, but needs compensations designed for every step.
- **Speed vs safety.** Bulk rollback clears the alarm in minutes but risks money moving on one side only.

#### Follow-up question and quick answer

> **Follow-up:** The coordinator's log is gone. Can you tell from Postgres alone whether to commit?
>
> **Quick answer:** No. The prepared branch only knows its own half, and either outcome is valid locally. Find the other participant's branch or record with the same global ID. If it committed, commit here; if it is absent or rolled back, roll back. Then put the reconciliation in the incident record.

> 🔗 **Go deeper:** [Transaction ID wraparound and freezing](#db-postgres-mvcc/h-transaction-id-wraparound-and-freezing) · [Who is holding the horizon? One query, four suspects](#db-postgres-mvcc/h-1-who-is-holding-the-horizon-one-query-four-suspects) · [Two-phase commit across Azure SQL and Cosmos DB](#sa-m05/h-q204-two-phase-commit-across-azure-sql-and-cosmos-db)

### Q613. Wraparound vacuum blocks a release ALTER TABLE

> **Scenario.** On a peak sales day, an airline's release runs a quick ALTER TABLE on the 6 TB bookings table; it hangs, and within 40 seconds every booking query queues behind it. An autovacuum "to prevent wraparound" has run on that table since 09:00. Why did it not yield, and how do you schedule freezing around releases?

#### Architectural answer

**1. Root cause / core challenge**

Three documented behaviours combine.

1. **Vacuum's lock.** VACUUM holds SHARE UPDATE EXCLUSIVE on the table. Normally, the docs say, a conflicting lock request "will interrupt the autovacuum"; Learn adds that this happens after `deadlock_timeout`. But when the autovacuum is running to prevent wraparound, "the autovacuum is not automatically interrupted". It is the system's last defence against an XID shutdown, so it does not step aside for a release.
2. **The ALTER's lock.** Most ALTER TABLE forms need ACCESS EXCLUSIVE, which conflicts with every mode, including the ACCESS SHARE that a plain SELECT takes. Even a metadata-only ADD COLUMN has to queue behind the vacuum.
3. **The lock queue.** A new request that conflicts with a request already *waiting* lines up behind it. So every booking SELECT and INSERT queues behind the waiting ALTER, although the vacuum alone blocks none of them. In 40 seconds the application pools fill.

Why on a peak day? The trigger is XID consumption, not the calendar, so a table passes `autovacuum_freeze_max_age` (default 200 million) fastest on your busiest days. At default cost limits, Learn's arithmetic gives about 8 MB/s for pages read from disk, so a 6 TB pass takes hours.

```mermaid
sequenceDiagram
    participant V as Wraparound autovacuum
    participant T as bookings lock queue
    participant A as Release ALTER TABLE
    participant Q as Booking queries
    V->>T: holds SHARE UPDATE EXCLUSIVE since 9 a.m.
    A->>T: requests ACCESS EXCLUSIVE, waits
    Q->>T: request ACCESS SHARE, queue behind the ALTER
    Note over V,A: Wraparound vacuum is not auto-cancelled
    A->>T: cancelled by on-call, queue drains
```

How to prove it:

- `pg_stat_activity` shows `autovacuum: VACUUM public.bookings (to prevent wraparound)`.
- `pg_blocking_pids()` shows the ALTER waiting on the vacuum, and every query waiting on the ALTER.

**2. Production architectural fix**

1. **Now: cancel the ALTER, not the vacuum.** `pg_cancel_backend(<alter pid>)` drains the queue at once. Learn warns that a terminated anti-wraparound worker can restart immediately, and you would throw away hours of scanning on 6 TB.
2. **Help the vacuum finish.** Check `age(relfrozenxid)` against `vacuum_failsafe_age`, which defaults to 1.6 billion. Beyond that, vacuum drops its cost delay and skips index cleanup.
   - Raising `autovacuum_vacuum_cost_limit` at server level is dynamic. The PostgreSQL 16 release notes say running workers now pick up delay changes at each block. Learn's tuning page still says existing workers need restarting, so watch the progress view to see which is true.
   - Not `ALTER TABLE ... SET (autovacuum_...)`: that lock conflicts with the vacuum too.
3. **Make DDL polite.** Every migration runs with `lock_timeout` set to a few seconds and retries with backoff. A failed attempt costs seconds of queueing, not an outage.
4. **Add a deploy gate.** The pipeline refuses DDL on a table that is being vacuumed, or whose XID age is above about 75% of `autovacuum_freeze_max_age` (illustrative).
5. **Schedule the freezing yourself.**
   - Run a pg_cron `VACUUM (FREEZE)` on bookings at night, and always in the week before a known peak. Age then stays far below the trigger, and wraparound mode never starts during trading.
   - A manual VACUUM is not auto-cancelled either, so keep it out of release windows.
   - Plain vacuums help between runs: PostgreSQL 16 freezes pages opportunistically, and 18 adds eager scanning (`vacuum_max_eager_freeze_failure_rate`). Both shrink the eventual aggressive pass.
6. **Make each freeze smaller.** Partition bookings by date so old partitions stay all-frozen. DDL on the parent still locks every partition.

```sql
-- Release pre-flight: is a vacuum running, and how old is the table?
SELECT c.relname, age(c.relfrozenxid) AS xid_age,
       current_setting('autovacuum_freeze_max_age')::bigint AS trigger_age,
       a.query AS running_vacuum
FROM pg_class c
LEFT JOIN pg_stat_progress_vacuum p ON p.relid = c.oid
LEFT JOIN pg_stat_activity a ON a.pid = p.pid
WHERE c.oid = 'public.bookings'::regclass;

-- The DDL itself gives up instead of blocking the queue
SET lock_timeout = '3s';
ALTER TABLE public.bookings ADD COLUMN fare_family text;  -- pipeline retries with backoff
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Cancel the ALTER | Instant recovery; vacuum keeps its progress | Release slips until the vacuum ends |
| Terminate the vacuum | DDL can go through | Worker may restart at once; wraparound risk grows |
| Nightly scheduled freeze | Wraparound mode never meets peak | Night-time I/O; it must be kept off release windows |

#### Follow-up question and quick answer

> **Follow-up:** Why not set `autovacuum_freeze_max_age` per table to push bookings' trigger beyond the peak season?
>
> **Quick answer:** You can't. The docs say the per-table storage parameter can only *reduce* it, and the server-wide value needs a restart. Lowering it per table is useful, though: it makes the trigger fire earlier and more predictably, ideally after your own scheduled freeze has already done the work.

> 🔗 **Go deeper:** [The lock queue, step by step](#db-schema-migrations/h-the-lock-queue-step-by-step) · [Lock-timeout DDL with retries](#db-schema-migrations/h-5-postgresql-lock-timeout-ddl-with-retries-and-the-two-step-constraint) · [Release, freeze and shrink](#db-postgres-mvcc/h-4-release-freeze-and-shrink)

### Q614. Foreign key and FOR SHARE locks flood MultiXacts

> **Scenario.** A card acquirer inserts 5,000 transactions a second, each with a foreign key to one of a few hundred merchant rows, and its fraud service also takes `SELECT ... FOR SHARE` on those merchants. Logs now warn about MultiXact wraparound and `pg_multixact` grows daily. What is creating MultiXacts, and how do you relieve the pressure?

#### Architectural answer

**1. Root cause / core challenge**

A row's header has room for one locker's XID. The docs say that when "more than one transaction concurrently" locks a row, PostgreSQL stores a MultiXact ID there instead, and keeps its member list in `pg_multixact`.

Two lockers share the merchant rows:

- **Foreign key checks.** Since 9.3, the release notes say, "foreign key checks use the new KEY SHARE lock mode". Every insert briefly key-share-locks its merchant row.
- **The fraud service.** It takes FOR SHARE on the same rows, often while it calls a model.

At 5,000 inserts a second across about 300 merchants, each merchant gets roughly 17 lockers a second. Illustrative: if the fraud lock lasts 200 ms, almost every insert overlaps another locker. The source code treats MultiXacts as immutable, so each new locker creates a *new* MultiXact that lists all current members. Member storage therefore grows much faster than the number of IDs.

Two pressures follow:

1. **MultiXact age.** Any table whose `relminmxid` age passes `autovacuum_multixact_freeze_max_age` (default 400 million) gets an aggressive vacuum. That includes the huge transactions table, even though it holds almost no MultiXacts, because only an aggressive scan can advance its `relminmxid`. Fast MultiXact consumption becomes frequent full freeze passes on your biggest table.
2. **Member space.** On PostgreSQL 18, member storage above about 10 GB makes aggressive vacuums run more often on every table. The docs put member wraparound at about 20 GB. Warnings start 40 million MultiXacts before ID wraparound. At 3 million left, new MultiXacts are refused, so only writes that need one fail: here, inserts whose merchant row is already locked.

How to prove it:

- `mxid_age(datminmxid)` per database, and `mxid_age(relminmxid)` per table.
- The **PostgreSQL remaining transactions** log category reports MultiXact age.
- The fraud service's FOR SHARE statements in Query Store.

**2. Production architectural fix**

1. **Relieve today.** Vacuum the tiny merchants table very often. Set its MultiXact freeze minimum to 0, so each vacuum replaces old MultiXacts. Then make sure the big table's pending aggressive vacuum can finish: check the cost limits and that nothing holds the horizon.
2. **Remove FOR SHARE.** Ask what the fraud service really needs.
   - A consistent read of merchant risk settings: a plain SELECT under MVCC gives that, with no row lock.
   - Protection from a concurrent change: use an optimistic version check at decision time.
   - FOR KEY SHARE is weaker, but still creates MultiXacts, so it is not the fix.
3. **Shrink the overlap.**
   - Keep insert transactions short, with no remote calls inside.
   - Batch inserts per merchant in one transaction. A transaction locks each merchant once, however many rows it inserts.
4. **Consider moving the check.** Merchants are reference data that the business soft-deletes, never deletes. Dropping the foreign key on the hot path removes the lockers entirely. The price is validation in the application and a nightly orphan-check job. Last resort.
5. **Guardrails.**
   - Alert on `mxid_age(datminmxid)` above about half of `autovacuum_multixact_freeze_max_age` (illustrative).
   - Partition the transactions table so old partitions stay frozen and aggressive scans touch only recent ones.
   - PostgreSQL 19 adds `pg_get_multixact_stats()`, and its docs say member storage "cannot wrap around". On flexible server, 19 is still preview, so don't move a card acquirer onto it for this.

```sql
-- Where is MultiXact age coming from?
SELECT datname, mxid_age(datminmxid) AS mxid_age FROM pg_database ORDER BY 2 DESC;
SELECT c.oid::regclass AS tbl, mxid_age(c.relminmxid) AS mxid_age,
       age(c.relfrozenxid) AS xid_age
FROM pg_class c WHERE c.relkind IN ('r','m','t')
ORDER BY mxid_age DESC LIMIT 10;

-- Small, hot parent table: vacuum often and freeze MultiXacts eagerly
ALTER TABLE merchants SET (
  autovacuum_vacuum_scale_factor = 0,
  autovacuum_vacuum_threshold = 500,
  autovacuum_multixact_freeze_min_age = 0);
```

**3. Key trade-offs**

| Lever | Relief | Cost |
|---|---|---|
| Drop FOR SHARE, use MVCC or version checks | Removes the longest overlaps | Fraud logic must tolerate a check-then-act race |
| Short or batched insert transactions | Fewer concurrent lockers | Batching adds latency and a larger blast radius per failure |
| Drop the hot-path foreign key | No KEY SHARE lockers at all | Integrity moves to the application and nightly checks |
| Aggressive merchants-table vacuum | Cheap, immediate | Treats the symptom; consumption continues |

#### Follow-up question and quick answer

> **Follow-up:** Why didn't the problem appear when the merchants table held 300,000 rows?
>
> **Quick answer:** Contention, not volume, creates MultiXacts. Spread over 300,000 parents, two inserts rarely lock the same merchant at once. Concentrated on a few hundred hot rows, nearly every lock overlaps another. Hot parent rows are the warning sign in any high-rate child-insert design.

> 🔗 **Go deeper:** [PostgreSQL: versions in the table, locks in the row](#db-concurrency/h-postgresql-versions-in-the-table-locks-in-the-row) · [Wraparound watch: databases and the worst tables](#db-postgres-mvcc/h-2-wraparound-watch-databases-and-the-worst-tables)

### Q615. Temp tables on long-lived pooled connections

> **Scenario.** An education platform's reporting service creates temporary tables on pooled connections that live for weeks. Transaction ID age on the database climbs steadily past 1.2 billion, although every permanent table is frozen and no transaction is old. What is holding the age back, why can autovacuum not help, and what do you change?

#### Architectural answer

**1. Root cause / core challenge**

A database's `datfrozenxid` is, in the docs' words, "the minimum of the per-table relfrozenxid values within the database". That includes temporary tables. The docs are blunt: "Temporary tables cannot be accessed by autovacuum". Only the owning session can vacuum or drop them.

The reporting code creates its temp tables once per connection, with the `IF NOT EXISTS` pattern, and empties them with DELETE on each run. They are never dropped and never vacuumed, so their `relfrozenxid` stays at the XID from the day the connection opened. Permanent tables can be frozen perfectly, and `age(datfrozenxid)` still climbs with the oldest connection.

The pool is why the connections live for weeks:

- Npgsql resets a returned connection with DISCARD ALL, which drops temp tables. The service had `No Reset On Close=true`, copied from a PgBouncer setup. Npgsql's docs require that flag behind transaction-mode PgBouncer.
- It also had `Connection Lifetime=0`, which was the default before Npgsql 9.0 (now 3600 seconds).

Once the age passes `autovacuum_freeze_max_age`, autovacuum keeps sending workers that can't touch the temp tables, so it never falls.

Where this ends on PostgreSQL 18:

- Warnings start 40 million XIDs before wraparound, about 2.1 billion. PostgreSQL 19's docs move that to 100 million.
- At 3 million left, the database refuses new XIDs.
- Azure Advisor's wraparound recommendation triggers at 1 billion, per Learn, so at 1.2 billion it should already be showing.

How to prove it: the query below lists temp tables by XID age. Their `pg_temp_N` schemas belong to live backends of the reporting role, which you can see in `pg_stat_activity` by `usename` and `application_name`.

**2. Production architectural fix**

1. **Release the age today.**
   - Recycle the reporting service's connections, with a rolling restart or by terminating its idle sessions as that role. A session's temp tables are dropped when it ends.
   - The next completed VACUUM in the database recomputes `datfrozenxid`. Confirm `age(datfrozenxid)` falls to near the permanent tables' figure.
2. **Fix the code: temp tables must not outlive the unit of work.**
   - Create them with `ON COMMIT DROP` inside the report's transaction. PgBouncer's feature map lists these as safe even in transaction pooling. Plain temp tables are marked "Never" there.
   - Or drop them explicitly in a `finally` block, or run `DISCARD TEMP` before you return the connection.
   - Where a temp table must last across runs, give it a run ID and make it an ordinary or unlogged table. Autovacuum can see those.
3. **Fix the pool.**
   - Set `Connection Lifetime` explicitly, for example to 3600 seconds, so no connection lives for weeks.
   - Set `No Reset On Close` only where a transaction-mode pooler really sits in front. On a direct 5432 connection, keep the DISCARD ALL reset.
4. **Guardrails.**
   - Alert on `age(datfrozenxid)` per database at about twice `autovacuum_freeze_max_age` (illustrative: 400 million), and on any temp table older than about 100 million XIDs.
   - Chart the default-enabled **Maximum Used Transaction IDs** metric.
   - Route Advisor recommendations to the on-call team.

```sql
-- Temp tables holding back datfrozenxid, oldest first
SELECT n.nspname AS temp_schema, c.relname, age(c.relfrozenxid) AS xid_age
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relpersistence = 't' AND c.relkind = 'r'
ORDER BY xid_age DESC LIMIT 20;

-- The safe shape inside each report transaction
CREATE TEMP TABLE report_rows ON COMMIT DROP AS
SELECT learner_id, course_id, score FROM attempts WHERE term_id = $1;
```

```csharp
// Shape only — check the current docs.
var csb = new NpgsqlConnectionStringBuilder(baseConnectionString)
{
    ConnectionLifetime = 3600,   // recycle physical connections hourly
    NoResetOnClose = false       // keep DISCARD ALL when returning to the pool
};
```

**3. Key trade-offs**

- **`ON COMMIT DROP`.** Cleanest, but each run pays create and drop costs, and adds catalogue churn at high rates.
- **Shorter connection lifetime.** Bounds the age that any session-level state can hold. The cost is a few more reconnects and TLS handshakes an hour.
- **Unlogged staging tables.** Autovacuum can see them, but you must handle run-ID clean-up and concurrent runs. They are also truncated after a crash.
- **`No Reset On Close=true`.** A small win in performance, at the price of leaking session state. Use it only behind a transaction-mode pooler.

#### Follow-up question and quick answer

> **Follow-up:** Could the reporting session just run VACUUM FREEZE on its own temp tables each night?
>
> **Quick answer:** Yes, only the owning session can, and it would advance their `relfrozenxid`. But it treats the symptom and depends on every code path remembering. Scoping temp tables to the transaction and capping connection lifetime removes the whole class of problem.

> 🔗 **Go deeper:** [Transaction pooling pitfalls: session state doesn't travel](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel) · [Wraparound watch: databases and the worst tables](#db-postgres-mvcc/h-2-wraparound-watch-databases-and-the-worst-tables) · [Pooled DbContext keeps the previous tenant](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant)

### Q616. Fleet early warning for wraparound

> **Scenario.** A public-sector platform team runs 150 flexible servers for 60 product teams and had two wraparound scares this year. Design the early-warning system: which ages and horizon holders you track (sessions, prepared transactions, slots, replicas), the thresholds, who gets paged, and what the runbook lets on-call engineers terminate.

#### Architectural answer

**1. Root cause / core challenge**

A wraparound scare is never sudden. Age climbs for weeks because something pins the vacuum horizon or freezing can't keep pace. The fleet watched the symptom (age) late, the cause (the holder) not at all, and nobody owned the decision to kill the holder.

The PostgreSQL 18 docs fix the limits: warnings at 40 million XIDs remaining, refusal below 3 million, `autovacuum_freeze_max_age` 200 million and `vacuum_failsafe_age` 1.6 billion by default. MultiXacts follow the same rules, with a 400 million freeze default.

The docs name the holders: old sessions (`age(backend_xmin)` in `pg_stat_activity`), prepared transactions (`pg_prepared_xacts`) and replication slots (`age(xmin)`, `age(catalog_xmin)`). Add standby feedback (`backend_xmin` in `pg_stat_replication`) and long-lived sessions holding temporary tables autovacuum can't touch. Prepared transactions and slots survive a restart, so "restart it" is not a runbook.

**2. Production architectural fix**

```mermaid
flowchart LR
  pg["Azure Database for PostgreSQL<br/>150 servers"] --> m["Azure Monitor<br/>XID and xmin metrics"]
  pg --> la["Log Analytics<br/>transaction stats"]
  col["Horizon collector<br/>every 5 min"] --> pg
  col --> la
  m --> ar["Alert rules<br/>age, holder, burn rate"]
  la --> ar
  ar --> ag1["Owning team<br/>action group"]
  ar --> ag2["Platform DBA<br/>action group"]
  ag1 --> rb["Runbook<br/>terminate rights"]
  ag2 --> rb
```

1. **Collect the ages everywhere.** "Maximum Used Transaction IDs" is a default metric. Set `metrics.collector_database_activity` to ON (dynamic) for "Oldest xmin Age" and "Oldest Transaction". Stream the "PostgreSQL remaining transactions" log category to one workspace: `PGSQLDbTransactionsStats` gives remaining XIDs and MultiXact IDs per database every 30 minutes. Enforce both through the IaC module, a DeployIfNotExists diagnostic-settings policy and a nightly drift check.
2. **Name the holder, not just the age.** A small collector runs this on each server, plus WAL retained per slot and `mxid_age(datminmxid)`, and writes the worst holders to a custom table:

```sql
-- Shape only — check the current docs.
SELECT 'session' AS kind, pid::text AS id, usename::text AS who,
       age(backend_xmin) AS xmin_age, now() - xact_start AS held_for
FROM pg_stat_activity
WHERE backend_type = 'client backend' AND backend_xmin IS NOT NULL
UNION ALL
SELECT 'prepared', gid, owner::text, age(transaction), now() - prepared
FROM pg_prepared_xacts
UNION ALL
SELECT 'slot', slot_name::text, slot_type || CASE WHEN active THEN '' ELSE ' inactive' END,
       greatest(age(xmin), age(catalog_xmin)), NULL
FROM pg_replication_slots
UNION ALL
SELECT 'replica', application_name, usename::text, age(backend_xmin), NULL
FROM pg_stat_replication WHERE backend_xmin IS NOT NULL
ORDER BY xmin_age DESC NULLS LAST;
```

3. **Thresholds.** These are illustrative; tune them per server.

| Tier | Trigger | Who |
|---|---|---|
| Ticket | XID age over 400M, MXID age over 800M, or a holder over 1 hour | Owning team, working hours |
| Page team | Age over 800M, a holder over 4 hours with age rising, or 14 days or less to 1.6B | Owning team on-call |
| Page platform | Age over 1.2B, or 3 days or less to the failsafe | Platform DBA on-call, incident opened |

   Burn rate matters most: days left = (1.6B minus age) ÷ daily rise in "Maximum Used Transaction IDs".
4. **Route by ownership.** Each server carries `owner-team` and `oncall` tags; one workspace-wide KQL alert joins on them to pick the action group, so 150 servers share one rule.
5. **Runbook rights.** Grant `pg_signal_backend` to the on-call role, never superuser-like rights.
   - **May terminate unaided:** idle-in-transaction sessions, reporting or ad hoc queries above the page threshold, and sessions holding stale temporary tables (ending the session drops them).
   - **Needs the owning team:** prepared transactions, committed or rolled back only after the coordinator confirms the outcome; and logical slots, because dropping one forces a CDC resnapshot. A slot registered as disposable may be dropped at platform-page level.
   - **Standby feedback:** cancel the replica's long queries, or turn off `hot_standby_feedback` there if its parameters allow (check the current docs).
   - **Forbidden:** VACUUM FULL, single-user mode and restarts. After release, run a plain VACUUM on the tables with the oldest `relfrozenxid`, as the docs advise.
6. **Prevent it.** Set `idle_in_transaction_session_timeout` per role, keep `max_prepared_transactions` at 0 unless a team registers two-phase commit, keep an owned slot registry, and run a quarterly game day per team.

**3. Key trade-offs**

- **Collector versus metrics only.** Metrics show that a horizon is held, not by whom. The collector needs a login on 150 servers; use a managed identity.
- **Paging product teams first.** Owners know what is safe to kill, at the cost of training 60 rotations; platform escalation is the backstop.
- **Low thresholds** warn earlier but page more. Burn-rate rules cut noise on quiet servers.
- **Termination rights** shorten incidents but can break a 2PC batch or a CDC feed, so those two need the owner.

#### Follow-up question and quick answer

> **Follow-up:** Age is 1.3 billion and falling slowly after you release the holder. Do you raise autovacuum workers fleet-wide?
>
> **Quick answer:** No. Run a manual VACUUM on that server's oldest tables and raise its autovacuum cost limit or per-table settings for the duration. A fleet-wide change alters I/O on 149 healthy servers to fix one.

> 🔗 **Go deeper:** [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) · [Wraparound watch: databases and the worst tables](#db-postgres-mvcc/h-2-wraparound-watch-databases-and-the-worst-tables) · [KQL: autovacuum and wraparound in Log Analytics](#db-postgres-mvcc/h-7-kql-autovacuum-and-wraparound-in-log-analytics)

## Connections, built-in PgBouncer and access control (Q617–Q625)

### Q617. Sizing client pools, PgBouncer and connection limit

> **Scenario.** A retailer runs 60 AKS pods, each with an Npgsql pool of 50, against one flexible server. At Black Friday scale-out, logins fail with connection-slot errors while CPU sits at 35% and memory pressure climbs. You enable the built-in PgBouncer on port 6432. How do you size client pools, PgBouncer pools and `max_connections` together?

#### Architectural answer

**1. Root cause / core challenge**

The server ran out of slots, not work. Sixty pods with a pool of 50 can open 60 × 50 = 3,000 backends. Scale-out adds pods, and each new pod brings another 50.

The scenario doesn't name the SKU. Take an 8 vCore General Purpose server as an example. Learn gives it a default `max_connections` of 3,437, of which 3,422 are user connections after the 15 reserved slots. At 70 pods (70 × 50 = 3,500), or during a rolling update with surge pods, logins fail with "sorry, too many clients already".

Each backend is a process with its own memory, so memory climbs even while most connections sit idle. CPU at 35% proves the database needed only a few dozen of those connections at any moment.

Little's law gives the real need: busy connections = throughput × transaction time. For example, 4,000 transactions a second at 5 ms each keep about 20 connections busy.

How to prove it:

- "Active Connections" sits near the "Max Connections" metric.
- "Sessions By State" is dominated by idle sessions.
- `pg_stat_activity` grouped by `client_addr` and state shows each pod holding 50 mostly idle backends.

**2. Production architectural fix**

1. **Switch to PgBouncer without restarting.**
   - Set `pgbouncer.enabled` to true. It needs no restart, but it's General Purpose or Memory Optimized only.
   - Point the application at port 6432 on the same host name. Learn recommends transaction mode, which is the built-in default `pgbouncer.pool_mode`.
   - Turn on `metrics.pgbouncer_diagnostics`.
2. **Size the server side first, from the CPU.** Learn suggests starting conservatively at 2–5 × vCores, so 16–40 for 8 vCores. Built-in `pgbouncer.default_pool_size` is 50 per user and database pair. Each pair has its own pool, so the server-side total is pairs × pool size.
   - With three service roles on one database at 40 each, that's 120 backends.
   - That fits easily: leave `max_connections` at the SKU default. Learn advises against raising it.
3. **Budget the slots explicitly.**
   - PgBouncer pools (pairs × pool size), plus direct 5432 paths (migrations, CDC, `pg_dump`, admin), plus the 15 reserved, must stay under `max_connections`.
   - Cap each role with `ALTER ROLE ... CONNECTION LIMIT`. That bounds a service even if someone bypasses 6432.
4. **Size the client side against `max_client_conn`.**
   - The sum is HPA maxReplicas × surge factor × Npgsql Max Pool Size, across services.
   - Built-in `pgbouncer.max_client_conn` defaults to 5,000. With 150 pods at peak and a pool of 20 (illustrative), that's 3,000 client connections, leaving room for a surge.
   - Smaller client pools are fine, because a client connection to PgBouncer is cheap and holds a server backend only while a transaction runs.
5. **Fail fast, not after two minutes.**
   - Pool exhaustion now appears as waiting clients, not refused logins.
   - `pgbouncer.query_wait_timeout` defaults to 120 seconds. Lower it to just above your request timeout, so callers shed load instead of piling up.
6. **Configure Npgsql for transaction mode.**
   - Keep its pool, so pods don't reconnect per request.
   - Set `No Reset On Close=true`, as Npgsql's PgBouncer guidance says.
   - Review prepared statements before going live (see [Q618](#sa-m13/h-q618-prepared-statements-break-under-transaction-pooling)).

```bash
# Shape only — check the current docs.
az postgres flexible-server parameter set -g rg-retail -s pg-retail \
  --name pgbouncer.enabled --value true
az postgres flexible-server parameter set -g rg-retail -s pg-retail \
  --name pgbouncer.default_pool_size --value 40
az postgres flexible-server parameter set -g rg-retail -s pg-retail \
  --name pgbouncer.query_wait_timeout --value 15
az postgres flexible-server parameter set -g rg-retail -s pg-retail \
  --name metrics.pgbouncer_diagnostics --value on
# App: Host=pg-retail...;Port=6432;Maximum Pool Size=20;No Reset On Close=true
```

7. **Guardrails.**
   - Alert on "Waiting client connections" above zero for 2 minutes.
   - Alert when "Total client connections" passes 80% of `max_client_conn`.
   - Alert on "Active Connections" against `max_connections`.
   - Load-test with HPA maxReplicas plus a rolling deploy at the same time.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Transaction pooling | Thousands of clients on tens of backends | Session state breaks (SET, advisory locks, LISTEN) |
| Small server pools | CPU-bound concurrency, less memory | Waiting appears during spikes; slow queries hold slots |
| One role per service | A pool per service acts as a bulkhead | More pairs, so a larger total to budget |
| Built-in PgBouncer | Managed and HA-aware | Single-threaded, and not every parameter is exposed |

#### Follow-up question and quick answer

> **Follow-up:** During the sale, one service's slow report query occupies all 40 of its server connections. What protects checkout?
>
> **Quick answer:** Separate roles give separate pools, so checkout's pool is untouched. Add a `statement_timeout` for the reporting role, or move the report to a read replica. Alert on that service's waiting clients through the DatabaseName split, and per role from `SHOW POOLS`.

> 🔗 **Go deeper:** [Sizing the pool](#db-postgres-scale/h-sizing-the-pool) · [Turn on the built-in PgBouncer](#db-postgres-scale/h-1-turn-on-the-built-in-pgbouncer) · [Q461. Per-tenant connection strings fragment the pool](#sa-m10/h-q461-per-tenant-connection-strings-fragment-the-pool)

### Q618. Prepared statements break under transaction pooling

> **Scenario.** A mobile-game studio moves its .NET services onto the built-in PgBouncer in transaction mode to cut connections. About 2% of requests now fail with errors saying a prepared statement does not exist or already exists, mostly under load. What is the root cause, and which client and pooler settings do you change, at what cost?

#### Architectural answer

**1. Root cause / core challenge**

Npgsql prepared statements live on a physical server backend. The Npgsql docs say prepared statements are persistent and tracked per physical connection, including the automatic ones created when `Max Auto Prepare` is above 0. Npgsql believes its connection to PgBouncer *is* that backend. Under transaction pooling it isn't: each transaction may run on a different server connection.

Two failures follow:

- **"Does not exist" (SQLSTATE 26000).** The client prepared a statement in transaction 1 on backend A. Its next transaction lands on backend B, which has never seen that name.
- **"Already exists" (42P05).** Npgsql generates statement names per connection, so two client connections can choose the same name. Client 2 lands on backend A and tries to prepare a name that client 1 already left there.

A third trap is the reset. Unless `No Reset On Close=true` is set, Npgsql sends its reset (DISCARD ALL) when a connection goes back to its pool. Under transaction pooling, that reset runs on whichever backend is free and wipes statements other clients rely on.

**Why mostly under load?** The PgBouncer docs say that by default it reuses server connections in LIFO order. When the system is quiet, a client usually gets the same backend back, so tests pass. Under load, backends mix and 2% of transactions miss.

How to prove it:

- The errors carry the two SQLSTATEs.
- The connection string shows `Max Auto Prepare` above 0, or the code calls `Prepare()`.
- `SHOW SERVERS` on the PgBouncer console shows clients moving between backends.

**2. Production architectural fix**

1. **Stop the errors today.** Choose one of two moves:
   - Point the affected services back at 5432. That is safe, but loses pooling.
   - Or set `Max Auto Prepare=0` and remove explicit `Prepare()` calls. Each statement then uses the unnamed statement in one round trip, so nothing outlives the transaction.
2. **Durable fix: let PgBouncer own the names.**
   - Learn says the built-in `pgbouncer.max_prepared_statements` defaults to **0**, unlike the community default of 200. Above 0, PgBouncer tracks protocol-level prepared statements in transaction mode.
   - The PgBouncer docs explain how. It gives each unique query an internal name, rewrites client names to match, and prepares the statement on demand on whichever backend the client lands on. That makes both errors go away.
   - It covers protocol-level preparation only, which is what Npgsql sends. SQL-level `PREPARE` is passed straight through and still breaks.
3. **Then set the client correctly.**

```csharp
// Shape only — check the current docs.
// Server parameter: pgbouncer.max_prepared_statements = 200 (dynamic)
var cs = new NpgsqlConnectionStringBuilder
{
    Host = "pg-game.postgres.database.azure.com",
    Port = 6432,
    Database = "matchmaking",
    Username = "svc_match",
    SslMode = SslMode.Require,
    MaxAutoPrepare = 50,        // keep auto-prepare, PgBouncer remaps the names
    AutoPrepareMinUsages = 5,   // the Npgsql default
    NoResetOnClose = true       // no DISCARD ALL through the pooler
}.ConnectionString;
```

   Keep `Max Auto Prepare` at or below `max_prepared_statements`. Otherwise PgBouncer's per-backend LRU evicts statements and re-prepares them repeatedly.
4. **Verify.**
   - Load-test with `default_pool_size` deliberately small, say 5, so clients hop between backends constantly.
   - Assert zero 26000 and 42P05 errors.
   - Compare p95 latency and CPU with preparation on and off.
5. **Guardrails.**
   - Ban SQL-level PREPARE and session-scoped features in code review. The PgBouncer feature map lists them as never supported in transaction mode.
   - Run every integration test through port 6432 in transaction mode.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| `max_prepared_statements` above 0 | Keeps prepare savings; errors gone | Each backend holds up to N statements, so memory grows with backends × statements. Every new backend pays a first Parse. PgBouncer memory grows too (its docs estimate about 17 MB for 1,000 clients and 200 statements of 5 kB) |
| `Max Auto Prepare=0` | Simplest and stateless | Parse and plan on every execution, so more database CPU on hot, short queries |
| Back to 5432 | No behaviour change | Loses pooling, and the connection problem returns |

Prepared statements also switch to generic plans: the PostgreSQL docs say the planner considers one after five custom-plan executions. For skewed data that can be slower, so watch the hot queries after enabling.

#### Follow-up question and quick answer

> **Follow-up:** EF Core runs most queries. Does any of this apply?
>
> **Quick answer:** Yes. EF Core runs through Npgsql, so its statements are auto-prepared whenever `Max Auto Prepare` is above 0 on the connection string. The same PgBouncer setting fixes it. Raw `FromSql` text with an explicit `PREPARE` would still break, so keep it out.

> 🔗 **Go deeper:** [Transaction pooling pitfalls: session state doesn't travel](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel) · [The .NET connection string behind PgBouncer](#db-postgres-scale/h-2-the-net-connection-string-behind-pgbouncer)

### Q619. Session tenant setting leaks across pooled transactions

> **Scenario.** A multi-tenant accounting SaaS enforces row-level security with policies that read a tenant setting the API applies with SET at the start of each request. After a switch to transaction pooling, one customer sees another company's invoices for about 30 seconds. What leaked, why did tests miss it, and how do you make tenant context safe?

#### Architectural answer

**1. Root cause / core challenge**

A plain `SET app.tenant_id = ...` is session-scoped. The PostgreSQL docs say it persists until the session ends or is overridden. Under transaction pooling, the "session" is a server backend that PgBouncer lends out one transaction at a time.

The API runs SET in autocommit, so the SET is a transaction of its own. The request's queries then run as later transactions, possibly on a different backend. That backend still carries whatever tenant the last client set there.

PgBouncer's docs mark SET/RESET as never supported in transaction mode. They also say `server_reset_query` isn't used in that mode, and the configuration docs warn that SET changes PgBouncer doesn't track leak to other clients sharing the server connection.

```mermaid
sequenceDiagram
    participant A as Request tenant A
    participant P as PgBouncer
    participant B1 as Backend 1
    participant B2 as Backend 2
    participant B as Request tenant B
    A->>P: SET tenant A, autocommit
    P->>B1: runs SET, backend 1 now tenant A
    B->>P: SET tenant B, autocommit
    P->>B2: runs SET, backend 2 now tenant B
    B->>P: SELECT invoices
    P->>B1: runs on backend 1
    Note over B,B1: Policy reads tenant A, so B sees A's invoices
```

**What leaked** was A's tenant context, and with it A's invoice rows. The window lasted until that backend received a fresh SET, which was about 30 seconds here.

**Why the tests missed it:**

- Tests ran against 5432, or a local Postgres with no pooler. There, Npgsql's DISCARD ALL reset on pool return cleared the setting.
- Requests ran one at a time, and PgBouncer's default LIFO reuse handed back the same backend.
- No test interleaved two tenants on fewer backends than requests.

**2. Production architectural fix**

1. **Contain it now, and treat it as a security incident.**
   - Point the API back at 5432, keeping Npgsql's reset on.
   - Open a personal-data breach record.
   - Scope the exposure: correlate API logs of the tenant claim against the tenant IDs of rows returned during the window.
   - Your data protection officer decides on notifying regulators and customers.
2. **Make the context transaction-local.** Every request opens an explicit transaction. Its first statement is `set_config('app.tenant_id', @t, true)`. The docs say `is_local = true` limits the value to the current transaction, and `SET LOCAL` outside a transaction block does nothing except warn. Put it in one place, such as a unit-of-work or EF Core transaction interceptor, never in individual handlers.
3. **Fail closed in the policy.**

```sql
-- Shape only — check the current docs.
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices FORCE ROW LEVEL SECURITY;   -- owner doesn't bypass
CREATE POLICY tenant_isolation ON invoices
  USING      (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- Per request, through port 6432:
BEGIN;
SELECT set_config('app.tenant_id', $1, true);    -- dies at COMMIT or ROLLBACK
SELECT ... FROM invoices ...;
COMMIT;
```

   - With `missing_ok` set to true, an unset setting returns NULL. Once the session has defined the placeholder, it may return an empty string. `NULLIF` turns both into NULL, and NULL matches no rows.
   - The docs say superusers, BYPASSRLS roles and, without FORCE, table owners bypass RLS. So the API role must own nothing and hold no BYPASSRLS.
4. **Defence in depth.** Keep an application-side tenant filter as well, such as an EF Core global query filter fed from the token (see [Q476](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers)). Then one mistake no longer exposes data.
5. **Tests that would have caught it.**
   - Run the suite through PgBouncer in transaction mode with `default_pool_size` at 2.
   - Fire 50 concurrent requests across 10 tenants, and assert every returned row matches the caller's tenant.
   - Add a static rule banning bare `SET` in application SQL.
6. **Detect in production.** A sampled check compares the token's tenant with `current_setting` inside the transaction, and alerts on any mismatch.

**3. Key trade-offs**

- **Explicit transaction per request.** It adds a statement and two round trips (BEGIN and the set_config), and holds a backend for the whole request. Keep remote calls out of it, or pool waits grow ([Q460](#sa-m10/h-q460-anti-cheat-call-inside-a-transaction-drains-the-pool)).
- **RLS as the backstop.** It's strong, but it costs plan complexity and makes debugging harder. Index `tenant_id` as the leading column.
- **Session pooling or direct 5432.** These would hide the bug but lose the connection savings. Choose them only if you can't make every request transactional.

#### Follow-up question and quick answer

> **Follow-up:** Why not pass the tenant as a startup parameter in the connection string?
>
> **Quick answer:** A distinct connection string per tenant gives each tenant its own pool in Npgsql and PgBouncer, which fragments both ([Q461](#sa-m10/h-q461-per-tenant-connection-strings-fragment-the-pool)). PgBouncer tracks only a set list of startup parameters by default. The transaction-local setting keeps one pool and scopes the context correctly.

> 🔗 **Go deeper:** [Transaction pooling pitfalls: session state doesn't travel](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel) · [Q464. Pooled DbContext keeps the previous tenant](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant)

### Q620. Connection storms from Flex Consumption bursts

> **Scenario.** A travel-booking site's Functions on Flex Consumption scale from 10 to 400 instances in a flash sale, each invocation opening a fresh TLS and SCRAM connection. Database CPU hits 95% with few queries running, and PgBouncer queues grow. Where is the CPU going, and how do you redesign connection handling for bursty serverless callers?

#### Architectural answer

**1. Root cause / core challenge**

The CPU is going on connection setup, not queries.

Start with the concurrency. At the 2,048 MB default, Learn's default HTTP concurrency on Flex Consumption is 16 per instance. So 400 instances can run 400 × 16 = 6,400 invocations at once. Each opens a new connection, which means:

- a TCP handshake;
- a TLS handshake, with asymmetric crypto on the server side;
- a SCRAM exchange;
- for direct connections, a new backend process that warms its caches from scratch.

Learn's limits page warns that many simultaneous, short-lived connections drive high CPU. The built-in PgBouncer runs on the same VM and is single-threaded. Learn says that's a limit for applications creating many short-lived connections. So handshakes saturate PgBouncer's one core, its queue grows, callers time out and retry, and the retries add more handshakes.

Correct one premise. SCRAM's expensive part, the 4,096 default `scram_iterations` of password hashing, is computed by the **client**: RFC 5802 has the server verify with a few HMAC and hash operations. Those iterations slow the function instances. The database VM pays mainly for TLS, PgBouncer's thread and process start-up.

Also check the cause of "fresh". Usually it's one of these:

- a new `NpgsqlDataSource` per invocation;
- `Pooling=false`;
- an Entra token pasted into the connection string, which creates a new pool every time the string changes.

There's also a hard limit: 6,400 exceeds the built-in `pgbouncer.max_client_conn` default of 5,000.

How to prove it:

- "Succeeded Connections" per minute is close to transactions per minute.
- "Postmaster Process cpu usage" and "TCP Connection Backlog" are elevated.
- "Waiting client connections" climbs.
- `pg_stat_activity.backend_start` shows backends seconds old.

**2. Production architectural fix**

1. **Throttle the burst now.** Run `az functionapp scale config set --maximum-instance-count`, sized from the database budget (for example 150). The default is 100 and the maximum 1,000. It applies per function group, so count every group that touches the database.
2. **Build one pool per instance.** That pool is shared by every invocation, as Learn's connection guidance says: reuse clients across invocations.

```csharp
// Program.cs, isolated worker. Shape only — check the current docs.
var csb = new NpgsqlConnectionStringBuilder(config["Pg:Conn"]) // Port=6432
{
    MaxPoolSize = 16,           // match per-instance HTTP concurrency
    MinPoolSize = 2,
    NoResetOnClose = true,      // PgBouncer transaction mode
    SslMode = SslMode.Require
};
var dsb = new NpgsqlDataSourceBuilder(csb.ConnectionString);
var cred = new DefaultAzureCredential();
dsb.UsePeriodicPasswordProvider(async (_, ct) =>
    (await cred.GetTokenAsync(new TokenRequestContext(
        new[] { "https://ossrdbms-aad.database.windows.net/.default" }), ct)).Token,
    TimeSpan.FromMinutes(55), TimeSpan.FromSeconds(5));
builder.Services.AddSingleton(dsb.Build());   // injected into every function
```

   - A token fetched once and cached avoids a token call per connection.
   - The data source keeps the connection string stable, so the pool isn't fragmented.
3. **Do the connection arithmetic.**
   - Client side: max instances × Max Pool Size must stay under `max_client_conn`, for example 150 × 16 = 2,400.
   - Server side: `default_pool_size` near 2–5 × vCores, as in [Q617](#sa-m13/h-q617-sizing-client-pools-pgbouncer-and-connection-limit).
   - Lower `pgbouncer.query_wait_timeout` so queued callers fail fast instead of retrying in a storm.
4. **Pre-warm for known sales.**
   - Always-ready instances for the HTTP group bypass the on-demand scale curve and open their pools before the burst ([Q14](#sa-m01/h-q14-flex-always-ready-versus-premium-pre-warmed)). They don't count toward the maximum instance count, so add them to the budget.
5. **Take the database off the hot path where you can.**
   - Serve availability reads from a cache or read replica.
   - Push booking writes through Service Bus to a consumer with capped concurrency ([Q15](#sa-m01/h-q15-capping-service-bus-fan-out-into-sql)).
6. **If one PgBouncer thread is still the ceiling,** Learn suggests several PgBouncer instances on VMs behind a load balancer, or a multithreaded pooler. That's more to operate, so do it last.
7. **Guardrails.**
   - Alert on new connections per minute against transactions.
   - Alert on Postmaster Process CPU and PgBouncer waiting clients.
   - Load-test the 10-to-400 ramp before every sale.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Cap max instances | Protects the database | Requests queue or fail at the front end; set it from load tests |
| Static pool per instance | Handshakes only once per instance | Idle connections on warm instances; tune idle lifetime |
| Always-ready instances | Warm pools before the burst | Billed baseline, and counts against regional quota |
| Queue the writes | Smooth, capped database load | Asynchronous booking confirmation UX |
| Self-hosted multi-instance pooler | Beats the single-thread ceiling | Another tier to patch, scale and secure |

#### Follow-up question and quick answer

> **Follow-up:** Would turning off TLS between the functions and PgBouncer fix the CPU?
>
> **Quick answer:** It might cut the CPU, but it's the wrong fix. `require_secure_transport` defaults to ON and also enforces TLS on the built-in PgBouncer, and plaintext credentials or tokens on the wire fail any audit. Reuse connections, so you pay for TLS once per pooled connection, not once per invocation.

> 🔗 **Go deeper:** [Why connections must be pooled on the server](#db-postgres-scale/h-why-connections-must-be-pooled-on-the-server) · [PgBouncer: pool modes and how transaction pooling works](#db-postgres-scale/h-pgbouncer-pool-modes-and-how-transaction-pooling-works)

### Q621. Session workloads that must bypass the pooler

> **Scenario.** A logistics firm has put every workload behind transaction pooling, and now schema migrations, LISTEN/NOTIFY cache invalidation, session advisory locks for a singleton scheduler and `pg_dump` all misbehave. Which workloads should connect straight to port 5432, and how do you budget connection slots between pooled and direct paths?

#### Architectural answer

**1. Root cause / core challenge**

In transaction mode, PgBouncer lends a client a server connection for one transaction, then takes it back. Anything that belongs to the *session* stays on a backend that another client gets next. PgBouncer's feature map marks SET/RESET, LISTEN, session-level advisory locks, PREPARE/DEALLOCATE and WITH HOLD cursors as "Never" in transaction pooling; NOTIFY does work. Each failure follows from that:

- **Migrations.** A plain `SET lock_timeout` or `SET search_path` lands on one backend, and the next statement may run on another. So the DDL runs with no lock timeout, and a stranger's transaction inherits the setting.
- **LISTEN.** Postgres docs say LISTEN registers the *current session*. Notifications go to a backend nobody is reading, so the cache quietly stops invalidating.
- **Singleton scheduler.** A session advisory lock is held "until explicitly released or the session ends". The lock now belongs to a pooled backend, not to the pod. Worse, Postgres says a session that already holds an advisory lock always succeeds on another request. So a *second* pod that is handed the same backend "acquires" it too, and you have two leaders.
- **`pg_dump`.** It expects a real session: it sets session parameters on connect, and `-j` opens njobs + 1 connections sharing one synchronised snapshot.

How to prove it: `pg_locks` (advisory) joined to `pg_stat_activity` shows the lock held by a backend now serving another service, and the PgBouncer logs show all four workloads arriving on 6432.

**2. Production architectural fix**

1. **Split the paths today.** Give each session-bound workload its own login role and a connection string on port 5432. The API keeps 6432; both ports are on the same host, so this is a config change.
2. **Fix each workload properly.**
   - *Migrations:* run them direct. Use `SET LOCAL lock_timeout` inside each migration transaction; this works even through a pooler. Add a role default as a backstop.
   - *Cache invalidation:* one dedicated direct LISTEN connection per pod, that flushes the cache on reconnect, or one listener service fanning out via Redis pub/sub.
   - *Singleton:* keep `pg_try_advisory_lock` on one dedicated direct connection per candidate, and treat losing that connection as losing leadership. Or replace it with a lease row plus a [fencing token](#sa-m05/h-q245-fencing-tokens-for-a-paused-settlement-leader), which works through the pooler. `pg_try_advisory_xact_lock` fits only a run that finishes in one transaction; never hold a transaction open for a leadership term.
   - *Backups:* run `pg_dump` direct and off-peak with `--lock-wait-timeout`, so it fails fast instead of queuing behind DDL.
3. **Budget the slots.** Learn's default `max_connections` minus 15 reserved slots is a ceiling, not a target. Illustrative budget for an 8-vCore General Purpose server (3,422 user connections):
   - Pooled: two user/database pairs at 4 × vCores = 32 each (inside Learn's 2–5 × vCores), so 64.
   - Direct: listeners 30 (one per pod), scheduler 3, migrator 2, backup 5 (`pg_dump -j 4`), operations 5, so about 45.
   - Total about 110 backends, leaving headroom for reconnect storms after a failover.
4. **Enforce the budget in the database.** A role's CONNECTION LIMIT stops a runaway direct path from eating the pooled path.

```sql
-- Shape only — check the current docs.
CREATE ROLE listener  LOGIN CONNECTION LIMIT 32;   -- direct 5432
CREATE ROLE scheduler LOGIN CONNECTION LIMIT 3;
CREATE ROLE migrator  LOGIN CONNECTION LIMIT 2;
CREATE ROLE backup    LOGIN CONNECTION LIMIT 6;    -- pg_dump -j 4 opens 5
ALTER ROLE migrator SET lock_timeout = '5s';

-- Guardrail: who holds advisory locks, and through which path?
SELECT a.usename, a.application_name, a.client_addr, l.objid
FROM pg_locks l JOIN pg_stat_activity a USING (pid)
WHERE l.locktype = 'advisory';
```

5. **Guardrails.** CI fails any 6432 service that uses LISTEN, session `SET` or `pg_advisory_lock`. Alert on PgBouncer's `client_connections_waiting` and on each direct role nearing its limit.

```mermaid
flowchart LR
    api["API pods"] --> pgb["Built-in PgBouncer<br/>port 6432, transaction mode"]
    pgb --> pg["Azure Database for PostgreSQL"]
    mig["Migrator, limit 2"] --> pg
    lis["Listener, limit 32"] --> pg
    sch["Scheduler, limit 3"] --> pg
    bak["pg_dump, limit 6"] --> pg
```

**3. Key trade-offs**

- **Direct listeners per pod** are simple but scale with pods; a fan-out service caps them but adds a hop.
- **Advisory lock vs lease row.** The lock is instant and self-cleaning when the session dies. The lease row survives pooling and gives fencing, but needs expiry tuning.
- **Hard role limits** stop noisy paths but can block a legitimate burst. Size them from observed peaks.

#### Follow-up question and quick answer

> **Follow-up:** An HA failover drops the scheduler's direct connection mid-run. What happens to leadership?
>
> **Quick answer:** The session lock vanishes with the backend, so a standby candidate can take over while the old leader is still mid-job. The old leader must stop work the moment its connection breaks, and downstream writes should check a fencing token so it cannot commit late.

> 🔗 **Go deeper:** [Transaction pooling pitfalls: session state doesn't travel](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel) · [Sizing the pool](#db-postgres-scale/h-sizing-the-pool)

### Q622. Burstable credits exhausted at month-end

> **Scenario.** A 12-person proptech start-up runs production on a Burstable flexible server. At month-end its CPU credits run out and p95 jumps from 80 ms to 7 s, and it learns the built-in PgBouncer is not available on that tier. Do you move to General Purpose, self-host PgBouncer on Container Apps, or re-architect the month-end job?

#### Architectural answer

**1. Root cause / core challenge**

Burstable compute runs on a credit model. Learn says credits build up below baseline and are spent above it. Once they are gone, "the VM is restricted to baseline CPU", which under sustained load means severe slowdowns and timeouts. The month-end job is sustained load. It drains the credits, the server drops to its baseline share of the vCores, and every query queues for CPU. That is how 80 ms becomes 7 s.

Learn also says Burstable is "not recommended for production workloads", without 24/7 support.

The PgBouncer finding is a red herring. Learn confirms the built-in pooler isn't supported on Burstable, but a pooler cuts the cost of connections, not of queries.

How to prove it:

- Chart `cpu_credits_remaining` against p95. The latency cliff should start when credits reach zero. These Burstable metrics show up in five-minute batches, so allow for the delay.
- `cpu_percent` plateaus at the baseline level instead of 100%. That flat line while latency explodes is the throttle's signature.
- Query Store (`pg_qs`) ranks the month-end statements by total time.

**2. Production architectural fix**

1. **Move to General Purpose before the next month-end, not during it.**
   - Learn advises against scaling or restarting when credits are near zero.
   - Changing tier restarts the server. Near-zero-downtime scaling doesn't apply to or from 1- or 2-vCore Burstable sizes, so expect the regular 2–10 minutes and book a window.
   - The smallest General Purpose size gives 2 full vCores and 8 GiB, with no credit gate.
   - Learn says `max_connections` is set at provisioning and **not** recalculated when you change compute. Set it to the new size's default yourself (a restart).
2. **Re-architect the month-end job anyway.** Otherwise it will saturate 2 real vCores next year.
   - Find its top statements in Query Store.
   - Replace row-by-row loops with set-based batches over keyset ranges, committing per batch.
   - Keep running totals up to date daily, so month-end only adds up a month of small aggregates.
   - Cap the job at one or two workers, so interactive traffic keeps a core.
   - Spread non-urgent parts, such as statement PDFs, over the following days.
3. **Pooling, only if the data says so.** If connection churn shows up after the move, turn on the built-in PgBouncer. Don't self-host one for a 12-person team: another image to patch, several replicas to avoid a single point of failure, your own auth and TLS, and TCP ingress that reaches outside the environment only in a VNet-integrated environment (Learn). It still would not fix the CPU.
4. **Guardrails.**
   - Alert on sustained `cpu_percent` and on the p95 SLO.
   - Keep credit alerts on any Burstable non-production servers.
   - Rehearse month-end in staging on production-sized data.
   - Add an Azure Policy or a pipeline check that rejects Burstable SKUs on resources tagged production.

```bash
# Shape only — check the current docs.
az postgres flexible-server update -g rg-prop -n pg-prod \
  --tier GeneralPurpose --sku-name Standard_D2ds_v5
# max_connections keeps its old default after a tier change: set it, then restart
az postgres flexible-server parameter set -g rg-prop -s pg-prod \
  --name max_connections --value 859
az monitor metrics alert create -g rg-prop -n pg-cpu-sustained \
  --scopes <server-resource-id> --condition "avg cpu_percent > 80" \
  --window-size 15m --evaluation-frequency 5m
```

**3. Key trade-offs**

| Option | Gain | Cost (capacity terms) |
|---|---|---|
| General Purpose, 2 vCores | Full cores all month, built-in PgBouncer available, production support | Pays for 2 cores constantly; one restart to move |
| Larger Burstable | Bigger credit bank and baseline | Same cliff later; still not for production |
| Self-hosted PgBouncer | Pooling on Burstable | Extra service, HA and patching; zero CPU relief |
| Re-architect the job | Peak CPU falls on any tier | Engineering time; touches finance logic, so needs reconciliation tests |

Choose General Purpose plus the job rewrite.

#### Follow-up question and quick answer

> **Follow-up:** The founders ask to scale up only for the last three days of the month to save money. Do you agree?
>
> **Quick answer:** Only if the scale-up is scheduled automation that runs days ahead, never a reaction to low credits. You must accept two restarts a month, one of them a regular (not near-zero) scale. Most teams find one restart window a quarter, on General Purpose, cheaper in risk and on-call time than eight a year.

> 🔗 **Go deeper:** [Why connections must be pooled on the server](#db-postgres-scale/h-why-connections-must-be-pooled-on-the-server) · [Turn on the built-in PgBouncer](#db-postgres-scale/h-1-turn-on-the-built-in-pgbouncer)

### Q623. Entra-only authentication across 40 servers

> **Scenario.** A building society must retire PostgreSQL passwords on 40 flexible servers in favour of Microsoft Entra ID and managed identities. In the pilot a nightly batch fails an hour into its run, and DBAs fear losing break-glass access. How do you sequence the move to Entra-only authentication, and how should pooled connections handle tokens?

#### Architectural answer

**1. Root cause / core challenge**

An Entra access token is used as the PostgreSQL password. PostgreSQL checks the password only when a physical connection starts. An open session outlives its token, but every *new* physical connection needs a token that is still valid. The pilot batch fetched one token at start-up and baked it into its connection string. Learn says user tokens are valid for up to an hour; tokens for system-assigned managed identities last up to 24 hours. About an hour in, Npgsql needed a fresh physical connection. That could be pool growth for a parallel step, idle-connection pruning, or a reconnect after a transient drop. It presented an expired token and was refused.

How to prove it:

- The server logs show "password authentication failed" for the batch role, about 60 minutes after start.
- The client sees SQLSTATE 28P01.
- Decoding the token's `exp` claim in a debugger lines up with the failure. Never log the token itself.

The break-glass fear is real but misplaced. Entra-only disables the local admin password, so a broken Entra admin group could lock DBAs out of the *data plane*. Recovery lives in the *control plane*, though: someone with the right Azure role can switch the authentication mode back and reset the admin password.

Planning fact from Learn: turning on Entra authentication enables the PGAadAuth extension and **restarts the server**.

**2. Production architectural fix**

1. **Inventory first.** Turn on connection logging for two to four weeks. Map every login role to an application, a person or a job.
2. **Dual mode, in waves.** Switch each server to "PostgreSQL and Microsoft Entra authentication" in its maintenance window, because it restarts. An illustrative order: 2 pilot servers, then 8, then 30, grouped by owning team. VNet-integrated servers first need an outbound NSG rule to the `AzureActiveDirectory` service tag.
3. **Admins as groups, not people.**
   - Make a DBA group with PIM-for-Groups activation an Entra administrator; Learn allows several, including groups.
   - Add a second admin group holding only the tenant's emergency-access accounts, with sign-in alerts.
4. **Map each workload to a managed identity.**
   - Create its role with `pgaadauth_create_principal`, then grant it the old password role's privileges.
   - Deploy the token-provider code below.
   - Once a password role has been quiet for N days, `ALTER ROLE ... NOLOGIN`. That is reversible, unlike dropping the role.
5. **Flip to Entra-only** server by server once no password role has logged in for the soak period.
   - Hold the old local admin password in Key Vault until the wave is stable, then rotate it and leave it unused.
   - *Break-glass becomes a control-plane runbook:* a PIM-eligible role re-enables dual mode and sets a fresh admin password, which goes straight into Key Vault. Activity Log alerts fire on every use.
   - Rehearse it once per wave.
6. **Pooled connections refresh tokens themselves.** Npgsql runs the password provider each time it opens a physical connection. The periodic provider refreshes in the background, so opens never wait on Entra. This works the same through the built-in PgBouncer, which Learn says supports Entra authentication.

```csharp
// Shape only — check the current docs.
var credential = new DefaultAzureCredential();   // resolves to the managed identity in Azure
var scope = new TokenRequestContext(
    new[] { "https://ossrdbms-aad.database.windows.net/.default" });

var builder = new NpgsqlDataSourceBuilder(
    "Host=pg-mortgage-07.postgres.database.azure.com;Port=6432;Database=ledger;" +
    "Username=id-nightly-batch;SSL Mode=Require");
builder.UsePeriodicPasswordProvider(
    async (_, ct) => (await credential.GetTokenAsync(scope, ct)).Token,
    TimeSpan.FromMinutes(55),    // refresh well inside the token lifetime
    TimeSpan.FromSeconds(5));    // retry interval after a failed refresh
await using var dataSource = builder.Build();
```

7. **Guardrails.**
   - Audit servers with password authentication still enabled, and alert on `connections_failed` spikes.

**3. Key trade-offs**

- **Waves and restarts.** Forty restarts in windows is slow. A big-bang switch risks forty lockouts at once.
- **NOLOGIN before DROP** keeps rollback cheap, but leaves dormant roles to clean up later.
- **Control-plane break-glass** removes standing database passwords. But it depends on Entra and Azure Resource Manager being up. In a full Entra outage, existing sessions keep working, and you wait.
- **Periodic vs per-open provider.** The periodic one adds a background refresh. A per-open provider is simpler, but each open waits on token acquisition (cached by Azure.Identity).

#### Follow-up question and quick answer

> **Follow-up:** HR disables a contractor's Entra account at 10:00. Is their database access gone at 10:00?
>
> **Quick answer:** Not necessarily. Learn notes a deleted user can still sign in until their token expires, up to 60 minutes. Sessions that are already open are never re-authenticated. For immediate revocation, also `ALTER ROLE ... NOLOGIN` (or drop the role) and `pg_terminate_backend` their sessions. Learn says removing the user from the server revokes access immediately.

> 🔗 **Go deeper:** [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings) · [Break-glass and PIM design](#sec-interview-tier3/h-q49-design-break-glass-access-and-privileged-identity-management-for-vaultpay-s-entra-tenant-and-azure-estate) · [The Azure SQL version of this move](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access)

### Q624. Row-level security bypassed by the owner role

> **Scenario.** A penetration test of a legal-documents SaaS shows that the row-level security policies on every table are never enforced in production, though the test suite proves them correct. The application connects as the same role that runs migrations. Why are the policies ignored, and how do you restructure roles, ownership and tests?

#### Architectural answer

**1. Root cause / core challenge**

The migration role created every table, so it **owns** every table. The PostgreSQL docs are explicit:

- Table owners "normally bypass row security" unless the table is set to FORCE ROW LEVEL SECURITY.
- Superusers and roles with BYPASSRLS "always bypass" it.

So the policies are correct but never evaluated for the one role production uses.

On flexible server there is a second trap. If that role is the server admin, it is a member of `azure_pg_admin`. Learn's handling of BYPASSRLS for admin and non-admin roles differs by major version, so check `rolbypassrls` rather than assume.

The tests passed because they connected differently. They might have used a separate non-owner role, run `SET ROLE` to a tenant role, or run against fixtures created by another owner. The suite proved the policy logic, not the production identity.

Two related leaks share the root. By default a view applies "the row-level security policies of the view owner", so a view owned by the migration role bypasses RLS unless it sets `security_invoker` (added in PostgreSQL 15). `SECURITY DEFINER` functions run as their owner too.

How to prove it, read-only:

```sql
SELECT n.nspname, c.relname, pg_get_userbyid(c.relowner) AS owner,
       c.relrowsecurity, c.relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'docs' AND c.relkind IN ('r','p','v');
SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user;
```

If `owner = current_user` and `relforcerowsecurity = false`, that confirms it.

**2. Production architectural fix**

1. **Separate the identities.** Nobody logs in as the owner.

```sql
-- Shape only — check the current docs.
CREATE ROLE docs_owner NOLOGIN;                    -- owns every object
CREATE ROLE docs_migrator LOGIN IN ROLE docs_owner; -- pipeline only
CREATE ROLE docs_api LOGIN NOBYPASSRLS;            -- the application
ALTER TABLE docs.document OWNER TO docs_owner;
ALTER TABLE docs.document ENABLE ROW LEVEL SECURITY;
ALTER TABLE docs.document FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON docs.document TO docs_api;
ALTER DEFAULT PRIVILEGES FOR ROLE docs_owner IN SCHEMA docs
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO docs_api;
CREATE POLICY tenant_isolation ON docs.document
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
```

2. **Ship the runtime role first.** Switch the API's connection to `docs_api` (ideally an Entra managed identity, see [Q623](#sa-m13/h-q623-entra-only-authentication-across-40-servers)). Then reassign ownership with `ALTER TABLE ... OWNER TO docs_owner` in a migration.
3. **FORCE as defence in depth.** It makes even the owner subject to policies, so a future slip that reuses the owner fails closed. It also changes data migrations: a backfill run as the owner now sees only rows the policy allows.
   - Give cross-tenant maintenance an explicit, audited path: a narrowly scoped policy for a maintenance role, or BYPASSRLS on a pipeline-only role where your version allows it.
   - Never use that path at runtime.
4. **Fail closed on missing context.** `current_setting('app.tenant_id', true)` returns NULL when unset, so no rows match. Set it with `SET LOCAL` per transaction, never from client-supplied input.
   - Add WITH CHECK, so inserts can't cross tenants.
   - Remember that unique and foreign-key checks always bypass RLS. A unique key spanning tenants can reveal that a value exists, so scope unique keys by `tenant_id`.
5. **Close the side doors.**
   - `ALTER VIEW ... SET (security_invoker = true)` on views over tenant tables.
   - Review every `SECURITY DEFINER` function, and pin its `search_path`.
6. **Test as production connects.**
   - The integration suite uses the same connection string shape and role as production.
   - A catalogue test fails CI if any table in tenant schemas lacks `relrowsecurity` or `relforcerowsecurity`, is owned by the runtime role, or if the runtime role has BYPASSRLS or superuser rights.
   - A cross-tenant test reads tenant B's known document ID as tenant A and expects zero rows; repeat it against two synthetic tenants in production after each release.

**3. Key trade-offs**

- **FORCE everywhere** closes the owner gap but makes migrations and support scripts tenant-aware. Budget for that rework.
- **Separate roles** add grants and default privileges to maintain. A missed default privilege fails loudly, which is the right failure.
- **RLS cost.** RLS adds a predicate to every query. Index `tenant_id` first in composite keys, or tenant queries degrade.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `row_security = off` for the migrator to be safe?
>
> **Quick answer:** It doesn't bypass anything. Postgres docs say it makes a query *error* if a policy would filter its results. That is useful for backups and migrations that must see every row, because it fails loudly instead of silently touching a subset. Use it as a tripwire for the migrator, not as a permission.

> 🔗 **Go deeper:** [Tenant isolation from sign-in to the database](#sec-interview-tier3/h-q42-vaultpay-is-a-multi-tenant-saas-design-tenant-isolation-end-to-end-from-sign-in-to-the-database-for-40-000-merchants-including-a-few-large-enterprises-with-their-own-entra-tenants) · [The EF Core query-filter version of this leak](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers)

### Q625. Allow Azure services rule to private access

> **Scenario.** An audit of a water utility's 25 flexible servers finds public access with the rule allowing any Azure service, and passwords as the only control. The application team says Data Factory and Functions need that rule. What is the real exposure, and how do you move to private access without breaking those callers?

#### Architectural answer

**1. Root cause / core challenge**

The checkbox sounds like "my Azure services". Learn says it allows "all connections from Azure, including connections from the subscriptions of other customers". So the real perimeter is anyone who can rent a VM in Azure, plus a password. Port 5432 is reachable from that whole range, and so is 6432 if PgBouncer is on.

Learn adds two more facts:

- Public-access servers can make outbound connections to the internet (for example via `postgres_fdw`), and you can't restrict that.
- The firewall controls only who may *attempt* a login.

That is a credential-stuffing target with an exfiltration path.

The team's claim is half true. Data Factory's Azure integration runtime and Functions on plans without VNet integration have no fixed outbound IP, so the broad rule was the easy way in. Both have private routes:

- Data Factory: a managed virtual network integration runtime with a managed private endpoint (Learn documents this for flexible server).
- Functions: VNet integration on Flex Consumption, Elastic Premium or Dedicated. The legacy Consumption plan doesn't support outbound VNet integration.

How to prove the exposure: the firewall-rule list shows the 0.0.0.0 rule, and with connection logging on, the server logs show failed logins from addresses that are not yours.

**2. Production architectural fix**

The servers are already in public access mode. That matters: Learn supports private endpoints on public access servers, while moving a server into VNet integration isn't supported. Servers created before Private Link support may need a support request first.

1. **Observe (2–4 weeks).** Turn on connection logging. Map every client address and role to a caller: Data Factory, each function app, administrators and anything unknown.
2. **DNS before endpoints.**
   - Create `privatelink.postgres.database.azure.com` centrally and link it to every caller VNet; point on-premises forwarders at DNS Private Resolver.
   - The FQDN then resolves privately, so connection strings don't change.
3. **One private endpoint per server**, in a data subnet reachable from callers. Verify with `nslookup` from each caller VNet.
4. **Move the callers.**
   - *Data Factory:* a managed VNet integration runtime plus a managed private endpoint per server, approved on the server; re-point linked services to that runtime.
   - *Functions:* enable VNet integration (the app restarts), moving legacy Consumption apps to Flex Consumption first.
5. **Close the door, in order.**
   - Watch the logs until no connection arrives from a public address.
   - Delete the allow-Azure rule. Keep a narrow admin IP rule for a week as a fallback.
   - Then disable public network access.
6. **Fix identity next.** Move to Entra authentication and managed identities ([Q623](#sa-m13/h-q623-entra-only-authentication-across-40-servers)), so a network slip no longer exposes a password.
7. **Guardrails.**
   - Azure Policy denies public network access on new flexible servers, and audits any firewall rule starting at 0.0.0.0.
   - Turn on Defender for Cloud database threat detection where it covers flexible server (check coverage).

```bash
# Shape only — check the current docs.
SRV=$(az postgres flexible-server show -g rg-water -n pg-scada-07 --query id -o tsv)
az network private-endpoint create -g rg-net -n pe-pg-scada-07 \
  --vnet-name vnet-data --subnet snet-pe --connection-name pg-scada-07 \
  --private-connection-resource-id "$SRV" --group-id postgresqlServer
az datafactory managed-private-endpoint create -g rg-data --factory-name adf-water \
  --managed-virtual-network-name default -n mpe-pg-scada-07 \
  --private-link-resource-id "$SRV" --group-id postgresqlServer
az postgres flexible-server firewall-rule delete -g rg-water -n pg-scada-07 \
  --rule-name <allow-all-azure-rule> --yes
az postgres flexible-server update -g rg-water -n pg-scada-07 --public-access Disabled
```

```mermaid
flowchart LR
    subgraph before["Before"]
        anyaz["Any Azure subscription"] --> pub["Public endpoint plus password"]
    end
    subgraph after["After"]
        adf["Data Factory managed VNet runtime"] --> mpe["Managed private endpoint"]
        fn["Functions with VNet integration"] --> pe["Private Endpoint"]
        mpe --> db["Azure Database for PostgreSQL"]
        pe --> db
    end
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Private endpoints | Per-server reachability, no public exposure | Endpoint and DNS operations per server; zone links in every caller VNet |
| Data Factory managed VNet runtime | No self-hosted VMs | Runtime start-up can add time to each run (check the time-to-live options); approvals per server |
| Moving Functions plans | Outbound VNet integration | Plan migration and a restart; a subnet sized per plan |
| Keeping a narrow IP rule briefly | Safe rollback | A small public surface until it's removed on schedule |

#### Follow-up question and quick answer

> **Follow-up:** A partner reads one server from its own Azure tenant. Does it force you to keep public access?
>
> **Quick answer:** No. A private endpoint can be requested from another tenant and approved manually on your server, so the partner reaches it privately. Give the partner a least-privilege role scoped to the views it needs. If it is outside Azure, allow only its published static IPs, and alert on every new source address.

> 🔗 **Go deeper:** [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16) · [Private or service endpoints for 300 resources](#sa-m03/h-q115-private-or-service-endpoints-for-300-resources)

## Schema change, lock queues, partitioning and database governance (Q626–Q633)

### Q626. Nullable column migration stuck in the lock queue

> **Scenario.** A parcel-tracking platform deploys a migration that adds a nullable column, which should take milliseconds. It waits behind a 20-minute analytics query, and within seconds 4,000 tracking requests queue behind the migration and the API goes down. Explain the lock queue, and how you make every migration fail fast and retry instead.

#### Architectural answer

**1. Root cause / core challenge**

The work really is milliseconds. A nullable column with no default is stored in the catalogue only; the PostgreSQL docs say no rewrite is needed. The danger is the lock, not the work. `ALTER TABLE` takes ACCESS EXCLUSIVE unless the docs say otherwise for that form, and ADD COLUMN has no exception.

1. The analytics query holds ACCESS SHARE on the table until its transaction ends: 20 minutes.
2. ACCESS EXCLUSIVE conflicts with every lock mode, so the migration waits.
3. Every tracking `SELECT` now wants ACCESS SHARE. That doesn't conflict with the analytics query, but it does conflict with the migration waiting **ahead of it in the queue**. The docs for `pg_blocking_pids` call this a "soft block". New readers line up behind the DDL rather than jumping past it.
4. Each queued request holds a pooled connection. Within seconds the pool is empty and the API times out, though the database is nearly idle.

How to prove it:

- `pg_stat_activity` shows thousands of sessions with `wait_event_type = 'Lock'`.
- `pg_blocking_pids()` on any of them returns the migration's PID.
- The migration's own blockers are the analytics PID, with `xact_start` 20 minutes old.
- `pg_locks` shows one ungranted AccessExclusiveLock.

```mermaid
sequenceDiagram
    participant A as Analytics query
    participant M as Migration
    participant API as Tracking API
    A->>M: holds ACCESS SHARE for 20 minutes
    M->>M: requests ACCESS EXCLUSIVE and waits
    API->>M: requests ACCESS SHARE, queued behind the waiting DDL
    Note over API: 4,000 requests hold pooled connections
    M-->>API: lock_timeout fires, DDL cancelled, queue drains at once
```

**2. Production architectural fix**

1. **Mitigate now.** Cancel the migration with `pg_cancel_backend`, not the analytics query. The queue drains the moment the DDL leaves it.
2. **Make every DDL fail fast.** The migration session sets `lock_timeout` to a few seconds (illustrative: 2–3 s) and a `statement_timeout`. Set these per session or per role, never in the server configuration: the docs warn that `lock_timeout` there affects every session. A timeout surfaces as SQLSTATE 55P03 (`lock_not_available`).
3. **Retry with backoff and jitter.** After N attempts, fail the deployment loudly. Keep each DDL in its own short transaction, because locks are held until commit, and a runner that wraps ten statements in one transaction holds ACCESS EXCLUSIVE for all ten.
4. **Connect migrations directly on port 5432.** On flexible server, the built-in PgBouncer listens on 6432 in transaction mode, so a session-level `SET` doesn't stick there. Inside a migration transaction, `SET LOCAL` is safe either way.
5. **Take long reads off the primary.** Run analytics on a read replica. On the primary, give the analytics role its own `statement_timeout`, `idle_in_transaction_session_timeout` and, on PostgreSQL 17 and later, `transaction_timeout`.
6. **Pre-flight.** Before the attempt, the runner checks `pg_stat_activity` for transactions older than a threshold on that table, and waits or aborts.
7. **Guardrail.** CI classifies each migration by lock level and rewrite risk. Migrations never run at application start-up (see [Q473](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas)).

```csharp
// Shape only — check the current docs. Npgsql: PostgresException.SqlState.
for (var attempt = 1; ; attempt++)
{
    await using var tx = await conn.BeginTransactionAsync(ct);
    try
    {
        await Exec(conn, tx, "SET LOCAL lock_timeout = '2s'", ct);
        await Exec(conn, tx, "ALTER TABLE parcel_event ADD COLUMN carrier_ref text", ct);
        await tx.CommitAsync(ct);
        break;
    }
    catch (PostgresException ex) when (ex.SqlState == "55P03" && attempt < 15)
    {
        await tx.RollbackAsync(ct);
        var backoff = Math.Min(60, Math.Pow(2, attempt));
        await Task.Delay(TimeSpan.FromSeconds(backoff + Random.Shared.NextDouble() * 2), ct);
    }
}
```

**3. Key trade-offs**

- **Shorter `lock_timeout`.** Each failed attempt still stalls traffic for up to that long. Shorter means smaller stalls, but more retries, and it may never win against a busy reporting window.
- **Failed deploys.** A deploy can fail even though the code is fine. That is the point: a red pipeline beats a down API. But the team needs a rule for "retry later" versus "kill the blocker".
- **Read replica.** It costs a second server, and replica lag can matter to analytics.
- **Killing long queries.** A `statement_timeout` on analytics kills legitimate long reports. Scope it by role, not globally.

#### Follow-up question and quick answer

> **Follow-up:** The migration now retries for an hour because a nightly report always holds the table. What then?
>
> **Quick answer:** Treat it as a scheduling conflict, not a timeout problem. Move the report to the replica, or run the DDL in a window the report doesn't overlap. If the DDL is urgent, the runner may cancel blockers older than an agreed age, but only with a signed-off policy that says which roles it may kill.

> 🔗 **Go deeper:** [The lock queue, step by step](#db-schema-migrations/h-the-lock-queue-step-by-step) · [Lock timeouts](#db-schema-migrations/h-lock-timeouts-the-one-setting-that-would-have-saved-five-minutes) · [Lock-timeout DDL with retries](#db-schema-migrations/h-5-postgresql-lock-timeout-ddl-with-retries-and-the-two-step-constraint)

### Q627. Concurrent index build that waited three hours

> **Scenario.** An online classifieds site's pipeline runs CREATE INDEX CONCURRENTLY on a 900 GB listings table. It sits for three hours until the pipeline cancels it; the next run fails because the index already exists, and writes are 15% slower. What was it waiting for, what was left behind, and how should index builds run?

#### Architectural answer

**1. Root cause / core challenge**

CREATE INDEX CONCURRENTLY (CIC) avoids blocking writes by doing more work and more waiting. The docs describe the sequence:

1. The index is entered in the catalogue as **invalid**, in its own transaction.
2. Before the first table scan, CIC waits for every existing transaction that has modified the table.
3. It builds the index from the first scan.
4. It waits again for writers, then does a second, validation scan.
5. It waits for **every transaction with a snapshot older than the second scan**. Those don't need to touch the listings table at all.

So the three hours were one of two things.

- **Genuine work.** Two passes over 900 GB is slow on its own.
- **Waiting.** One long transaction anywhere in the database blocks the final phase: an idle-in-transaction session, an hour-long report, or a stuck batch job.

You can tell which in seconds: `pg_stat_progress_create_index` shows the `phase`. If it says "waiting for old snapshots" or "waiting for writers before build", `current_locker_pid` names the culprit. If it says "building index", the block counters show real progress.

Cancelling the build doesn't undo step 1. The docs say a failed CIC leaves an INVALID index. The planner ignores it, but it "will still consume update overhead": every insert and update maintains it, which is your 15% write penalty. If it was a unique index that failed in the second scan, it also goes on enforcing uniqueness. The rerun fails because the name is taken. `IF NOT EXISTS` would be worse: it "succeeds" with a notice, and the docs warn there is "no guarantee that the existing index is anything like the one that would have been created".

**2. Production architectural fix**

1. **Clear the debris.** Find invalid indexes and drop them with `DROP INDEX CONCURRENTLY`. This doesn't lock out reads or writes, but it can't run in a transaction block or drop an index that backs a constraint. Alternatively, rebuild in place with `REINDEX INDEX CONCURRENTLY`; the REINDEX docs say only `REINDEX INDEX` can do a concurrent build on an invalid index. Write latency should recover immediately.
2. **Take index builds out of the deploy pipeline.** Run them as a separate, idempotent operational job:
   - no pipeline timeout;
   - a direct connection on port 5432, so no pooler timeout can kill it;
   - a raised `maintenance_work_mem` for that session.

   CIC can't run inside a transaction block, so migration frameworks need a non-transactional step for it.
3. **Make the job idempotent.**
   - If the index exists and is valid, skip it.
   - If it exists and is invalid, drop it concurrently and rebuild.
   - Then wait for `indisvalid` before any code that depends on the index ships (expand first, use later).
4. **Clear the road before starting.**
   - Refuse to start while any transaction is older than a threshold.
   - Set `idle_in_transaction_session_timeout` for application roles.
   - Route long reports to a read replica.
   - Don't let the index session inherit a short migration `lock_timeout`. CIC's waits are lock waits, so a timeout would leave the same invalid index (check this in a test environment).
5. **Guardrails.** Alert whenever any index has `indisvalid = false`. Show `pg_stat_progress_create_index` on the deploy dashboard.

```sql
-- What is it waiting for?
SELECT p.phase, p.blocks_done, p.blocks_total, p.current_locker_pid,
       a.state, now() - a.xact_start AS xact_age, left(a.query, 60)
FROM pg_stat_progress_create_index p
LEFT JOIN pg_stat_activity a ON a.pid = p.current_locker_pid;

-- What was left behind?
SELECT indexrelid::regclass, indrelid::regclass
FROM pg_index WHERE NOT indisvalid;

DROP INDEX CONCURRENTLY IF EXISTS listings_category_price_ix;
CREATE INDEX CONCURRENTLY listings_category_price_ix
    ON listings (category_id, price);
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Drop and recreate | Clean, predictable | Another two full scans of 900 GB |
| `REINDEX INDEX CONCURRENTLY` | Keeps the name and definition | Same scan cost; it fails the same way if the blocker remains |
| Plain `CREATE INDEX` in a window | One scan, faster | Blocks writes for the whole build: unacceptable at 900 GB |
| Killing long transactions | Build finishes | Someone's report or job dies; needs a policy |

#### Follow-up question and quick answer

> **Follow-up:** Next year listings becomes a partitioned table. How do you add an index then?
>
> **Quick answer:** CIC isn't supported on a partitioned parent. Create the parent index with `ON ONLY` (it starts invalid), build each partition's index concurrently, then attach each with `ALTER INDEX ... ATTACH PARTITION`. Once every partition is attached, the parent index becomes valid. The docs call that final step metadata-only.

> 🔗 **Go deeper:** [CREATE INDEX CONCURRENTLY and how it fails](#db-schema-migrations/h-create-index-concurrently-and-how-it-fails) · [CIC with a clean-up path](#db-schema-migrations/h-7-postgresql-create-index-concurrently-with-a-clean-up-path) · [The xmin horizon](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back)

### Q628. Int primary key 70 days from overflow

> **Scenario.** A multiplayer game's events table has an int primary key fed by a sequence now at 1.9 billion, about 70 days from overflow. Changing the column to bigint would rewrite 3 TB under an exclusive lock and roughly double storage while it runs. How do you migrate the key with no downtime before the deadline?

#### Architectural answer

**1. Root cause / core challenge**

`int` tops out at 2,147,483,647. At 1.9 billion that leaves about 247 million IDs. Over 70 days, that is roughly 3.5 million inserts a day, so the date is real.

The docs say `ALTER COLUMN TYPE` normally rewrites the table and its indexes. The rewrite-free exception needs the old type to be binary-coercible to the new one, and `int` to `bigint` isn't. So the one-line fix means ACCESS EXCLUSIVE for the whole 3 TB rewrite.

Three hidden couplings usually bite on the day:

1. **The sequence.** A `serial` sequence is created `AS integer`. Widening the column alone still fails at the same number.
2. **Child tables.** Every foreign key column that references `events.id` is also `int`, and overflows on the same day.
3. **The application.** A C# entity with an `int Id` throws when it reads the first value above the limit.

How to prove it: `pg_sequences` gives each sequence's `data_type`, `max_value` and `last_value`; `pg_constraint` lists every foreign key that points at `events`.

**2. Production architectural fix**

Expand and contract, so the only exclusive lock lasts seconds.

1. **Ship the app first.** Entities, DTOs and consumers move to `long`; reading an `int` into a `long` is harmless.
2. **Add the new column.**
   - Add `id_new bigint`. It's nullable with no default, so this is metadata-only.
   - Add a BEFORE INSERT OR UPDATE trigger that copies `NEW.id` into it. Defaults are applied before BEFORE ROW triggers fire, so new rows arrive filled.
3. **Backfill in batches** by ID range, throttled on replica lag and WAL rate. For example, 50,000 rows per batch commits about 38,000 times (illustrative). Each UPDATE writes a new row version, so let VACUUM run between waves and reuse the space. That way the heap grows by the new column, the new index and one wave's dead rows, not by 3 TB at once. Measure on a restored copy first.
4. **Build the replacements without long locks.**
   - Build a unique index on `id_new` with `CREATE INDEX CONCURRENTLY`.
   - Add a `CHECK (id_new IS NOT NULL) NOT VALID`, then `VALIDATE` it. Validation takes only SHARE UPDATE EXCLUSIVE.
5. **Widen the sequence.** Run `ALTER SEQUENCE ... AS bigint`. This raises the maximum only if the sequence used the default maximum.
6. **Swap in one short transaction,** with a `lock_timeout` and retries.
   - `SET NOT NULL` skips its scan because a valid CHECK already proves it (docs).
   - `PRIMARY KEY USING INDEX` is fast once the column is NOT NULL.
   - Move sequence ownership. Otherwise dropping the old column later cascades to the sequence.
7. **Re-point children.** Repeat the pattern on each child column, then recreate the foreign keys `NOT VALID` and `VALIDATE` them.
8. **Contract.** Drop `id_old` days later; `DROP COLUMN` is metadata-only.

```sql
-- Shape only — check the current docs.
BEGIN;
SET LOCAL lock_timeout = '2s';
ALTER TABLE events DROP CONSTRAINT events_pkey;  -- drop child FKs first
ALTER TABLE events ALTER COLUMN id DROP DEFAULT,
                   ALTER COLUMN id DROP NOT NULL,
                   ALTER COLUMN id_new SET NOT NULL;  -- no scan: CHECK proves it
ALTER TABLE events ADD CONSTRAINT events_pkey
      PRIMARY KEY USING INDEX events_id_new_uq;
ALTER SEQUENCE events_id_seq OWNED BY events.id_new;
ALTER TABLE events ALTER COLUMN id_new SET DEFAULT nextval('events_id_seq');
ALTER TABLE events RENAME COLUMN id TO id_old;
ALTER TABLE events RENAME COLUMN id_new TO id;
DROP TRIGGER events_sync_id ON events;
COMMIT;
```

**Break-glass runway.** If the deadline slips, give the sequence a negative `MINVALUE` and restart it at -2,147,483,648: about 2.1 billion more IDs. It breaks every `ORDER BY id`, "id greater than last seen" pager and CDC watermark, so it is never the plan.

**3. Key trade-offs**

- **Calendar time.** Expand-contract takes weeks and puts a per-row trigger on the hottest write path.
- **WAL and lag.** The backfill writes about the whole table's worth of WAL. The HA standby, read replicas and CDC consumers all feel it, so throttle on lag.
- **New table instead.** A new, partitioned `events` table with dual writes is cleaner if you want partitioning anyway, at more application cost.
- **Small tables.** A straight `ALTER TYPE` in a short window is simpler; use this pattern only where a rewrite is unaffordable.

#### Follow-up question and quick answer

> **Follow-up:** Logical replication feeds an analytics copy of this table. What breaks at the swap?
>
> **Quick answer:** Logical replication doesn't replicate DDL. So add and widen the column on the subscriber first. The replica identity follows the primary key index, so check the publication still has a valid identity after the swap. Rehearse the whole sequence against a subscriber in staging.

> 🔗 **Go deeper:** [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases) · [Backfilling in batches with throttling](#db-schema-migrations/h-backfilling-in-batches-with-throttling) · [The backfill race you must design out](#db-schema-migrations/h-the-backfill-race-you-must-design-out)

### Q629. Rows stranded in the default partition

> **Scenario.** A telecom billing system partitions call records by month, with a DEFAULT partition as a safety net. The partition-creation job failed silently in March, so three weeks of rows landed in the default; now creating April's partition fails and queries scan 400 GB. How do you recover without a long lock, and prevent a repeat?

#### Architectural answer

**1. Root cause / core challenge**

A DEFAULT partition's implicit constraint is "not in any other partition's range". Creating an April partition narrows that constraint, so PostgreSQL must prove the default holds no April rows. The docs say it scans the default to check, under ACCESS EXCLUSIVE on the default. If April rows are present, the command errors. Since 1 April, every call record has gone to the default, so the error is guaranteed. Moving 400 GB with `INSERT ... SELECT` and `DELETE` would take hours of I/O and a huge WAL burst.

The 400 GB scans come from pruning. The planner can exclude the default only when named partitions cover a query's whole range. Every April query, and every open-ended "since date X" billing report, must now include the default.

How to prove it: `EXPLAIN` shows `calls_default` in April plans, and `pg_partition_tree('calls')` shows no April child.

The default contains **exactly April**, so don't move the rows: re-label the table.

```mermaid
flowchart TD
    A["Quarantine any non-April rows<br/>from the default, in batches"] --> B["Add an April CHECK on the default,<br/>NOT VALID, then VALIDATE"]
    B --> C["Attach May and June now:<br/>the CHECK skips the default scan"]
    C --> D["One short transaction:<br/>detach the default, attach it as April"]
    D --> E["Create a new, empty default"]
    E --> F["pg_partman premake plus<br/>an alert on any default row"]
```

**2. Production architectural fix**

1. **Find strays** (NULL or future dates from bad clocks) and move them to a quarantine table in small `DELETE ... RETURNING` batches.
2. **Prove the contents cheaply.**
   - Add `CHECK (call_date IS NOT NULL AND call_date >= '2026-04-01' AND call_date < '2026-05-01') NOT VALID`. The NOT NULL clause matters, because a range partition excludes NULLs.
   - Then `VALIDATE` it. That takes SHARE UPDATE EXCLUSIVE, so inserts continue while it reads the 400 GB.
3. **Create May and June first.** Build each as a plain table and attach it. The docs say the default scan "can be avoided if an appropriate CHECK constraint is present". The attach still takes a brief ACCESS EXCLUSIVE on the default and the new table, so use a `lock_timeout`.
4. **Swap in seconds.** You can't use `DETACH PARTITION ... CONCURRENTLY` here: the docs disallow it when the table has a default partition. So use a plain detach, which takes a brief ACCESS EXCLUSIVE on the parent. With `lock_timeout` and retries, all of it is metadata:
   - detach the default;
   - rename it;
   - attach it as April (the CHECK lets PostgreSQL skip the scan, and existing indexes attach as matching partition indexes);
   - create a fresh, empty default.
5. **Clean up.** Drop the redundant CHECK; `ANALYZE` April.

```sql
-- Shape only — check the current docs.
BEGIN;
SET LOCAL lock_timeout = '2s';
ALTER TABLE calls DETACH PARTITION calls_default;
ALTER TABLE calls_default RENAME TO calls_2026_04;
ALTER TABLE calls ATTACH PARTITION calls_2026_04
      FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');  -- scan skipped by the CHECK
CREATE TABLE calls_default PARTITION OF calls DEFAULT;
COMMIT;
```

**Prevent a repeat**

- **Pre-create partitions.** Use `pg_partman`, which flexible server supports after you allow-list it and load its library. Its `premake` keeps partitions ahead of time (the default is 4). Learn warns that the maintenance role must not be `azure_pg_admin` or a member of it.
- **Schedule maintenance.** Run `run_maintenance()` via its background worker or `pg_cron`; alert on a missed run (a heartbeat), not just a failed one.
- **Alert on the default.** Use pg_partman's `check_default()`, or an `EXISTS` probe every few minutes. Alert as soon as the default gets one row.
- **Alert on runway.** Alert when the highest partition bound is less than about 60 days away (illustrative).

**3. Key trade-offs**

- **Re-label versus move.** Re-labelling is near-instant but works only because the default holds one month. With mixed months, move the minority out in batches with `partition_data_proc`, or build a new table and swap.
- **The window of risk.** While the April CHECK is in place, a non-April row reaching the default fails loudly; quarantined rows need a replay.
- **Default or no default.** Without a default, a missing partition rejects inserts: an outage, but a visible one. With a default, nothing breaks; the cost comes later as silent debt. For billing, keep the default but alert on its first row.

#### Follow-up question and quick answer

> **Follow-up:** Why not simply `CREATE TABLE calls_2026_04 PARTITION OF calls` at 03:00 and accept the lock?
>
> **Quick answer:** It takes ACCESS EXCLUSIVE on the parent and must scan all 400 GB of the default under ACCESS EXCLUSIVE before failing anyway, because the rows are there. Every billing insert and read would queue behind it, the same lock-queue outage as a stuck migration.

> 🔗 **Go deeper:** [Declarative partitioning](#db-postgres-scale/h-declarative-partitioning-one-logical-table-many-physical-ones) · [Partition maintenance in PL/pgSQL](#db-postgres-scale/h-5-partition-maintenance-in-pl-pgsql)

### Q630. Forty thousand partitions and lock manager contention

> **Scenario.** A SaaS analytics product partitions events by day and sub-partitions by 300 tenant groups, now about 40,000 partitions. Single-tenant queries spend 250 ms in planning, and under load sessions wait on lock-manager contention while CPU idles. Why do partition count and prepared statements hurt this much, and how do you redesign the scheme?

#### Architectural answer

**1. Root cause / core challenge**

40,000 partitions over 300 groups is about 133 days. The PostgreSQL docs say the planner handles "up to a few thousand partitions fairly well, provided that typical queries allow the query planner to prune all but a small number". You are an order of magnitude past that, and two query habits stop pruning.

1. **Predicates the planner can't prune on.**
   - `event_time > now() - interval '7 days'` uses a STABLE function, so it can only be pruned when execution starts, not at plan time.
   - `tenant_id = $1` doesn't mention the tenant-group partition key, so all 300 groups survive.

   So the planner plans thousands of partitions: that's the 250 ms.
2. **Prepared statements.** After five custom plans, the server may switch to a generic plan. Pruning a generic plan happens only at executor start-up. The docs are blunt: partitions removed at that stage "are still locked at the beginning of execution".

So every execution locks every partition in the plan, plus their indexes: tens of thousands of locks. Each backend has few fast-path lock slots. Up to PostgreSQL 17 that was a fixed 16; PostgreSQL 18 introduced sizing them from `max_locks_per_transaction`. Every other lock goes to the shared lock table, whose partitions are guarded by LockManager LWLocks. Sessions queue on those latches, so CPU idles while latency soars. Push harder and the lock table itself runs out of shared memory.

How to prove it: `pg_stat_activity` shows `wait_event = 'LockManager'`; `pg_locks` grouped by PID shows a few `fastpath` locks and thousands of others; `pg_stat_statements` with `track_planning` on shows plan time against execution time.

**2. Production architectural fix**

1. **Make pruning happen at plan time.**
   - Compute the dates in the app and pass them as values, not `now()`.
   - Pass `tenant_group` explicitly alongside `tenant_id`.
   - For this workload's role, set `plan_cache_mode = force_custom_plan`. Each execution then plans against a few partitions and locks only those, which is cheap when pruning works.
2. **Be on PostgreSQL 18 or later.** 18 added faster locking for many-relation queries and cheaper many-partition planning. `max_locks_per_transaction` is static on flexible server (restart to change): default 64 on 18, 128 on 19 (preview on flexible server), which the 19 notes say only matches the old capacity. Raising it helps hundreds of relations, not 40,000.
3. **Redesign the scheme.** This is the durable fix.
   - Partition by time only, and coarser: weekly or monthly, sized from volume. Aim for hundreds of partitions, not tens of thousands.
   - Drop tenant sub-partitioning; a `(tenant_id, event_time)` B-tree on each partition gives tenant locality.
   - Retention is `DETACH PARTITION ... CONCURRENTLY` (allowed: no default partition) then `DROP`.
4. **Shard by tenant only if one server isn't enough.** Elastic clusters (managed Citus) support row-based sharding on `tenant_id`. A single-tenant query then routes to one node, and Learn says rebalancing is online.
5. **Migrate without a freeze.** Write new events to the new table, backfill a day at a time, read through a `UNION ALL` view meanwhile, and drop old partitions in small batches: dropping 40,000 at once takes 40,000 locks in one transaction.
6. **Guardrails.** Set a partition budget in design review, and alert on LockManager waits and on plan time.

```sql
-- Not prunable at plan time: STABLE now(), tenant group absent
SELECT count(*) FROM events
WHERE tenant_id = $1 AND event_time >= now() - interval '7 days';

-- Prunable: every partition key arrives as a value
SELECT count(*) FROM events
WHERE tenant_group = $2 AND tenant_id = $1 AND event_time >= $3;

ALTER ROLE analytics_api SET plan_cache_mode = 'force_custom_plan';

-- Evidence
SELECT pid, count(*) FILTER (WHERE fastpath) AS fast,
            count(*) FILTER (WHERE NOT fastpath) AS shared
FROM pg_locks GROUP BY pid ORDER BY shared DESC LIMIT 5;
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Force custom plans | Locks only surviving partitions | Planning on every call; cheap only if pruning works |
| Raise `max_locks_per_transaction` | More fast-path slots on PostgreSQL 18 and later | Restart, more shared memory; no help at 40,000 |
| Coarser time partitions, tenant index | Few partitions, simple retention | Bigger partitions to vacuum; per-tenant delete becomes batched `DELETE` |
| Elastic clusters by tenant | Scale-out and per-tenant routing | Distributed-query limits and more nodes to run |

#### Follow-up question and quick answer

> **Follow-up:** Sub-partitioning existed so one large tenant could be deleted instantly on contract exit. How do you keep that?
>
> **Quick answer:** Give only the few very large tenants their own table, or their own schema with schema-based sharding on Elastic clusters, and pool everyone else. Small tenants go with batched, throttled `DELETE`s; the long tail rarely justifies 39,000 partitions.

> 🔗 **Go deeper:** [Declarative partitioning](#db-postgres-scale/h-declarative-partitioning-one-logical-table-many-physical-ones) · [Elastic clusters](#db-postgres-scale/h-elastic-clusters-when-one-server-isn-t-enough) · [Q591. Date partitioning that slowed customer queries](#sa-m12/h-q591-date-partitioning-that-slowed-customer-queries)

### Q631. Online monthly partitioning with a global payment reference

> **Scenario.** A payments processor must partition its live 5 TB transactions table by month to make retention and vacuum manageable, with no write outage. It also needs global uniqueness on a payment reference that is not part of the partition key. Which migration route do you choose, and how do you keep that uniqueness guarantee?

#### Architectural answer

**1. Root cause / core challenge**

Two PostgreSQL rules collide here.

1. **No in-place conversion.** The docs say plainly that you cannot turn a regular table into a partitioned one. You either attach the existing table to a new partitioned parent, or copy the rows into a new one.
2. **Unique constraints must contain the partition key.** On a partitioned table, every unique or primary key constraint must include all partition-key columns, because each partition's index enforces uniqueness only inside that partition. So `UNIQUE (payment_reference)` is impossible on a table partitioned by `created_at`. `UNIQUE (payment_reference, created_at)` is a weaker promise: the same reference could appear once in March and again in April.

Hidden costs: the primary key becomes `(id, created_at)`, so every foreign key pointing at transactions must carry `created_at` too. At 5 TB, any step that scans or rewrites under ACCESS EXCLUSIVE is an outage. Before starting, list referencing foreign keys in `pg_constraint`, confirm `created_at` is NOT NULL, and time the index build and validation on a point-in-time restore.

**2. Production architectural fix**

I attach the live table as one "legacy" partition, because that route moves no data.

1. **Prepare online, over hours, with writes flowing.**
   - Build a unique index on `(id, created_at)` CONCURRENTLY; ATTACH adopts a valid equivalent index instead of building one under lock (docs).
   - Add `CHECK (created_at < '2027-02-01') NOT VALID`. Adding it takes a brief ACCESS EXCLUSIVE lock, so set a short `lock_timeout`. Then run VALIDATE CONSTRAINT. That needs only SHARE UPDATE EXCLUSIVE, so writes continue during the 5 TB scan.
   - Create the partitioned parent with the identical columns, primary key `(id, created_at)` and monthly partitions from February 2027.
2. **Cut over in one short transaction.** Rename the old table, attach it `FROM (MINVALUE) TO ('2027-02-01')`, then rename the parent. The valid CHECK lets ATTACH skip its validation scan (docs). Do it in January, before the bound, with `lock_timeout` and retries.
3. **Keep the reference globally unique with a registry table.** Create an unpartitioned `payment_reference_registry`, with `payment_reference` as its primary key plus the transaction's `id` and `created_at`.
   - An AFTER INSERT row trigger on the parent writes the registry row in the same transaction. A duplicate fails on the registry's key and rolls back both rows, whatever code path did the insert.
   - Forbid updates to the reference. Backfill legacy references in throttled batches; meanwhile the legacy table's own unique index covers old rows.
4. **Retention.** Drop months with DETACH PARTITION ... CONCURRENTLY, then DROP TABLE, pruning the registry in the same job. The legacy partition ages out whole, or a maintenance job drains it oldest month first.
5. **Guardrails.** Alert if the next three months' partitions don't exist, and reconcile registry rows against the table. Old months now freeze once and stay quiet.

```sql
-- Shape only — rehearse on a restored copy first.
CREATE UNIQUE INDEX CONCURRENTLY transactions_id_created_uq ON transactions (id, created_at);
SET lock_timeout = '2s';
ALTER TABLE transactions ADD CONSTRAINT legacy_bound CHECK (created_at < '2027-02-01') NOT VALID;
ALTER TABLE transactions VALIDATE CONSTRAINT legacy_bound;      -- writes continue

CREATE TABLE transactions_p (LIKE transactions INCLUDING DEFAULTS) PARTITION BY RANGE (created_at);
ALTER TABLE transactions_p ADD PRIMARY KEY (id, created_at);
CREATE TABLE transactions_2027_02 PARTITION OF transactions_p
    FOR VALUES FROM ('2027-02-01') TO ('2027-03-01');

BEGIN;                                   -- the only blocking moment; retry on lock timeout
SET LOCAL lock_timeout = '2s';
ALTER TABLE transactions RENAME TO transactions_legacy;
ALTER TABLE transactions_p ATTACH PARTITION transactions_legacy
    FOR VALUES FROM (MINVALUE) TO ('2027-02-01');
ALTER TABLE transactions_p RENAME TO transactions;
COMMIT;
```

The alternative is logical replication into a new partitioned table on another server (the docs confirm a subscriber's target can be partitioned). I'd choose it only if the legacy lump is unacceptable or the move doubles as a major-version upgrade.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Attach the live table as a legacy partition | No data movement; one lock of about a second | A 5 TB partition until it ages out or is drained; the primary key and foreign keys change |
| Logical replication into a new partitioned table | Clean partitions from day one | Days of initial sync, WAL held by the slot, double storage, sequences, cut-over |
| Registry table plus trigger | True global uniqueness | An extra insert and index per payment; one more large table to vacuum and prune |

#### Follow-up question and quick answer

> **Follow-up:** Can you avoid the registry by putting the month inside the reference?
>
> **Quick answer:** Yes, if you own the reference format. Partition on a plain `txn_month` column, make every reference encode its month, and add a CHECK that the two match. Then `UNIQUE (payment_reference, txn_month)` is globally unique, because a duplicate must land in the same partition. It doesn't work for references issued by card schemes or partners.

> 🔗 **Go deeper:** [Declarative partitioning](#db-postgres-scale/h-declarative-partitioning-one-logical-table-many-physical-ones) · [Splitting a 2-billion-row table](#db-schema-migrations/h-splitting-a-2-billion-row-table) · [Lock-timeout DDL and the two-step constraint](#db-schema-migrations/h-5-postgresql-lock-timeout-ddl-with-retries-and-the-two-step-constraint)

### Q632. Right-sizing pgaudit for a PCI DSS assessment

> **Scenario.** A card issuer turned on pgaudit for every statement class for a PCI DSS assessment. Log ingestion now costs more than the database, write latency rose 25%, and role changes are lost in the noise. How do you redesign auditing to cover what the assessor needs at sane volume, and prove nothing was missed?

#### Architectural answer

**1. Root cause / core challenge**

`pgaudit.log = ALL` logs every SELECT and INSERT on the authorisation path, every SET from pooled connections, and (with `pgaudit.log_catalog` on by default) driver and tool catalog queries. The backend writes each line while running the statement, so logging sits in the write path. Learn warns that high log volume adds significant performance overhead; that is the 25%. Diagnostic settings then ship it all to Log Analytics, where you pay for ingestion by the GB. A handful of ROLE events a week is buried under billions of READ lines.

Know pgaudit's limits before promising anything: logging is best-effort and not transactional, superusers can't be reliably audited, and statements after a transaction aborts aren't audit-logged.

How to prove it: count audit lines by class and user in KQL, then replay a production sample in staging with pgaudit on and off.

**2. Production architectural fix**

1. **Start from the requirement, not the tool.** PCI DSS Requirement 10 is about logging and monitoring access to system components and cardholder data. That includes administrative actions, changes to accounts and authentication, invalid access attempts, and access to the audit trail itself, plus protecting and retaining those logs. Build a coverage matrix (event, then source) and agree it with the QSA. Not every row needs pgaudit: application logs record which customer's card was viewed.
2. **Slim session auditing.**
   - Set `pgaudit.log` to `ROLE, DDL`. Learn says flexible server doesn't accept the minus-sign shortcut, so list classes explicitly.
   - Set `pgaudit.log_catalog = off`.
   - Keep `log_parameter` off. Bind values would write card data into the logs and pull the workspace into PCI scope.
   - Learn notes the ROLE class redacts passwords in CREATE and ALTER ROLE, whereas `log_statement = ddl` logs them in clear text. Never use `log_statement` for this.
3. **Use object auditing for cardholder tables.** Set `pgaudit.role` to a NOLOGIN auditor role and grant it SELECT, UPDATE and DELETE on just those tables. pgaudit then logs only statements that touch them. Object auditing covers SELECT, INSERT, UPDATE and DELETE only. For named human accounts, add full session auditing per role, if your admin role can set pgaudit parameters per role on flexible server (check first).
4. **Capture logins.** Turn on `log_connections` and `log_disconnections`. Entra sign-in logs cover token issuance.
5. **Fix the pipeline.**
   - Learn's examples query AzureDiagnostics, which doesn't support the Basic or Auxiliary plans. In resource-specific mode, server logs go to `PGSQLServerLogs`, which Azure Monitor lists as supporting both. At the new volume, the Analytics plan is affordable and keeps alerting simple.
   - Add a second destination: a storage account with an immutability policy, for long retention.
6. **Prove nothing was missed.**
   - **Canary.** An hourly job, running as its own identity, reads a canary row in a cardholder table and grants then revokes a canary role. Alert if the matching AUDIT lines don't arrive.
   - **Parameter changes.** Server-parameter changes are Azure operations in the Activity Log. Alert on any change to `pgaudit.*` or `shared_preload_libraries`.
   - **Upgrades.** Learn says a major version upgrade drops and recreates pgaudit without preserving its settings. Make the canary part of every post-upgrade check.
   - **Truncation.** Azure Monitor doesn't capture log messages over 65 KB.

```sql
-- Server parameters (portal or az CLI): pgaudit.log = 'ROLE,DDL',
-- pgaudit.log_catalog = off, pgaudit.log_parameter = off, pgaudit.role = 'chd_auditor'
CREATE ROLE chd_auditor NOLOGIN;
GRANT SELECT, UPDATE, DELETE ON card_account, pan_token_map TO chd_auditor;
```

```kusto
// Canary check (query shape from Learn; adapt for PGSQLServerLogs)
AzureDiagnostics
| where Category == "PostgreSQLLogs" and TimeGenerated > ago(1h)
| where Message contains "AUDIT:" and Message contains "canary_probe"
| summarize hits = count()
| where hits == 0            // alert: an audit event went missing
```

**3. Key trade-offs**

- **Object auditing is narrower.** It misses a new cardholder table until someone grants it to the auditor role. Add that grant to the migration checklist and to a CI check.
- **Application-layer logs carry part of the evidence.** The assessor must accept that split, so agree it early.
- **Plans and retention.** Analytics costs more per GB than Basic or Auxiliary but alerts fully. Immutable storage is cheap but slow to query: an archive, not a detector.

#### Follow-up question and quick answer

> **Follow-up:** The assessor asks how you know a DBA didn't switch auditing off for an hour.
>
> **Quick answer:** Changing a pgaudit parameter is an Azure operation. The Activity Log records it outside the database, an alert fires on it, and RBAC only grants the right through just-in-time elevation. The hourly canary would also show a gap. Hand over both records with the change ticket.

> 🔗 **Go deeper:** [WORM audit logs](#fin-compliance/h-worm-audit-logs-the-tape-nobody-can-rewind) · [PCI DSS scope reduction](#fin-compliance/h-pci-dss-scope-reduction-never-touch-the-card-number) · [Immutable audit logs](#llmops-governance/h-immutable-audit-logs)

### Q633. Governing postgres fdw and dblink on production

> **Scenario.** An energy retailer's data team asks for postgres_fdw and dblink on production flexible servers so reports can join across five databases. Security finds user mappings holding plaintext passwords and one link to a server outside the company's tenant. How do you govern which extensions are allowed, and what do you offer the data team instead?

#### Architectural answer

**1. Root cause / core challenge**

One request hides two risks.

1. **Stored credentials.** For non-superusers, postgres_fdw authenticates with a password stored as a user-mapping option in the catalog. The `pg_user_mappings` view hides that option from most users, but not from:
   - the mapped user, if they own the foreign server or have USAGE on it;
   - the server owner, for PUBLIC mappings;
   - superusers.

   So a link's users can usually read its password, and dblink connection strings often sit inside functions and jobs. Treat every such password as compromised.
2. **Egress from inside the database.** A foreign server is an outbound connection from the database itself. `INSERT INTO remote_table SELECT ...` moves data out with no application code, no DLP and no egress proxy involved. The link to another tenant is a ready-made exfiltration path, whether or not anyone has used it yet.

Side costs: cross-server joins fetch rows in batches (`fetch_size` defaults to 100) and load OLTP primaries, and Learn says these two extensions aren't supported by in-place major version upgrade on every version.

How to prove the exposure: inventory the fleet (snippet below), read flow or firewall logs for outbound 5432 and 6432, and check the Activity Log for changes to `azure.extensions`.

**2. Production architectural fix**

1. **Contain it today.** Drop the external foreign server and its mappings, rotate every mapped password at the remote end, and search remote logs for use of those accounts.
2. **Govern extensions as code.** Extensions on flexible server must be allowlisted in the `azure.extensions` parameter before anyone can create them (Learn). The platform team owns that value in Bicep, in three tiers:
   - **Default:** for example pgaudit, pg_stat_statements, pgcrypto.
   - **Restricted:** postgres_fdw and dblink, by exception only, with an owner and an expiry date.
   - **Never:** extensions that are never allowed.

   A custom Azure Policy audits the configuration value. A nightly scan compares `pg_extension` and `pg_foreign_server` with the register.
3. **Close the network path.** Learn says these extensions need outbound connectivity and recommends virtual network integration. With the server inside your subnet, NSG outbound rules deny 5432 and 6432 except to approved database subnets. Route the remaining egress through Azure Firewall where your topology supports it.
4. **Give the data team something better than fdw in production.**
   - **Fabric mirroring** (GA) replicates each database into OneLake, where the team can join all five under Entra-governed access. Learn's constraints:
     - PostgreSQL 14 or later;
     - three mirrored databases per server by default, at most six;
     - a restart to set `wal_level = logical`;
     - tables need a primary key or unique index, or they fall back to the costly REPLICA IDENTITY FULL;
     - partitioned tables can't be mirrored.
   - **A reporting flexible server** fed by logical replication, one schema per source, if they need PostgreSQL SQL. fdw may run there, read-only, outside production's blast radius.
5. **If a production link survives as an exception,** map to a least-privilege read-only remote role, let the platform team own the mapping with the password rotated from Key Vault, and revoke USAGE from everyone else. PostgreSQL 18 added SCRAM pass-through (`use_scram_passthrough`), which stores no password. It needs SCRAM on both connections and identical SCRAM secrets, so it doesn't suit Entra-authenticated users. Check whether flexible server supports it.

```sql
-- Fleet inventory (run per database; never export umoptions)
SELECT extname, extversion FROM pg_extension WHERE extname IN ('postgres_fdw', 'dblink');
SELECT s.srvname, s.srvoptions, r.rolname AS owner
FROM pg_foreign_server s JOIN pg_roles r ON r.oid = s.srvowner;
SELECT srvname, usename FROM pg_user_mappings;
SELECT n.nspname, p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE p.prosrc ILIKE '%dblink%' AND n.nspname NOT IN ('pg_catalog', 'information_schema');
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Fabric mirroring | No credentials in Postgres; joins run off the primaries | A restart, slots and WAL on each source; type and table limits; a Fabric capacity to run |
| Reporting server via logical replication | Full PostgreSQL SQL; fdw contained | Another server to run; schema changes and sequences managed by hand |
| fdw by exception in production | Fastest for the data team | Stored secrets, an egress path and an upgrade blocker; needs an expiry date |

#### Follow-up question and quick answer

> **Follow-up:** The data team says mirroring is too slow for an hourly operations report. Can they keep one fdw link?
>
> **Quick answer:** Measure first. Mirroring ships changes in batches, and its default idle timeout between batches is 30 seconds, so data is usually minutes old, not hours. If a link is still justified, put it on the reporting server, not a production primary. Give it an owner, a review date and an egress rule naming the one target.

> 🔗 **Go deeper:** [Fabric mirroring: zero-ETL replication](#de-oltp-ingestion/h-fabric-mirroring-zero-etl-replication) · [Azure Firewall and egress control](#sec-zero-trust/h-azure-firewall-and-egress-control) · [Hub firewall egress or per-spoke NAT Gateway](#sa-m03/h-q149-hub-firewall-egress-or-per-spoke-nat-gateway)

## High availability, read replicas, upgrades and storage (Q634–Q640)

### Q634. Row-by-row import under zone-redundant HA

> **Scenario.** A freight forwarder enabled zone-redundant HA on its flexible server, and its nightly import, which commits each of 30 million rows separately, now takes nine hours instead of three, while reads are unchanged. What does HA add to every commit, and how do you fix the import without falling back to same-zone HA?

#### Architectural answer

**1. Root cause / core challenge**

Learn describes the commit path exactly:

1. The primary writes the commit to its WAL.
2. It streams the WAL to the standby.
3. It acknowledges the write only after the standby's storage has persisted it.
4. The application's commit returns only after that acknowledgement.

That extra round trip adds latency to every commit, while reads aren't affected. In zone-redundant HA the round trip crosses availability zones. Learn says the impact depends on workload, SKU and region.

The import is single-threaded and commits 30 million times, so its run time is simply per-commit latency × 30 million:

- Before: 3 h = 10,800 s ÷ 30M = 0.36 ms per row.
- After: 9 h = 32,400 s ÷ 30M = 1.08 ms per row.
- So HA adds about 0.72 ms per commit: one cross-zone round trip plus a remote flush.

A serial loop multiplies latency. If the runner sits in a different zone from the primary, every statement also pays cross-zone network time.

How to prove it: sample `pg_stat_activity` for the import session. Most samples should show the `SyncRep` wait event, which means waiting for the synchronous standby to confirm. Then compare per-commit latency on a restored copy with and without HA.

```mermaid
sequenceDiagram
    participant J as Import job
    participant P as Primary zone 1
    participant S as Standby zone 2
    J->>P: INSERT one row, then COMMIT
    P->>S: Stream WAL record
    S-->>P: Flushed to storage
    P-->>J: Commit acknowledged
    Note over J,S: Repeated 30 million times, each pays the cross-zone trip
```

**2. Production architectural fix**

1. **Change the unit of work.** The PostgreSQL docs say COPY is almost always faster than INSERT, even batched INSERT, and that committing each row separately does a lot of work per row.
   - Load the file with binary COPY into a staging table.
   - Move rows into the target in set-based transactions of, say, 50,000 rows (illustrative). That is 600 commits instead of 30 million: under a second of HA waits instead of about six hours.
2. **Make it restartable.** Upsert on the business key with ON CONFLICT. Record the last finished batch in a progress table, inside the same transaction as the batch. A failed run then resumes from the last committed batch.
3. **Staging type.** UNLOGGED is faster but isn't replicated and is emptied after a crash, so it is empty after a failover. Use it only if the job reloads on restart.
4. **Run a few workers in parallel** by key range; concurrent commits overlap their round trips. Watch IOPS and WAL rate.
5. **Put the runner in the primary's zone.** After an unplanned failover, use a planned failover to bring the primary back to its preferred zone (a Learn tip).
6. **What not to do.**
   - Don't turn off HA.
   - Don't plan around relaxing `synchronous_commit`. Learn lists it as read-only on flexible server, with `on` as the only allowed value. Even where a session could relax it, the imported rows would lose the zero-data-loss promise.
7. **Guardrails.**
   - Learn says the standby typically recovers WAL at 40 MB/s, up to 200 MB/s on larger sizes. A WAL burst above that lengthens any failover that happens during the import, so throttle workers below it.
   - Alert on import duration and on HA status leaving Healthy.

```csharp
// BeginBinaryImport and Complete checked on npgsql.org; the rest is shape only.
await using var conn = await dataSource.OpenConnectionAsync();
using (var w = conn.BeginBinaryImport(
    "COPY staging_shipment (batch_id, shipment_ref, payload) FROM STDIN (FORMAT BINARY)"))
{
    foreach (var row in rows)                 // whole file: one COPY, one commit
    {
        w.StartRow();
        w.Write(batchId, NpgsqlDbType.Bigint);
        w.Write(row.Ref, NpgsqlDbType.Text);
        w.Write(row.Json, NpgsqlDbType.Jsonb);
    }
    w.Complete();                             // without this, the COPY rolls back
}
// Then, per chunk, one transaction and one HA round trip:
// INSERT INTO shipment (...) SELECT ... FROM staging_shipment
//   WHERE batch_id = @b AND seq BETWEEN @lo AND @hi
//   ON CONFLICT (shipment_ref) DO UPDATE SET ...;
```

**3. Key trade-offs**

- **Batch size.** Larger batches mean fewer round trips, but a failure redoes more work and long transactions hold back vacuum.
- **Staging.** It costs space and a second write, and buys speed, validation and clean restarts.
- **Parallelism.** It cuts wall-clock time but raises the WAL rate, which can stretch failover and replica lag.
- **Same-zone HA.** It would also cut latency, but it gives up zone protection. That is a business decision, not a performance fix.

#### Follow-up question and quick answer

> **Follow-up:** Why not raise `commit_delay` to group the commits?
>
> **Quick answer:** `commit_delay` only waits when at least `commit_siblings` other transactions are active, so that several commits share one WAL flush. A single-threaded importer has no siblings, so there is nothing to group, and the delay adds latency elsewhere. Fix the unit of work instead.

> 🔗 **Go deeper:** [The write-ahead log](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first) · [Backfilling in batches with throttling](#db-schema-migrations/h-backfilling-in-batches-with-throttling) · [Azure Database for PostgreSQL replication](#sd-replication-sharding/h-azure-database-for-postgresql)

### Q635. Application recovery after an HA failover

> **Scenario.** In an unplanned HA failover, a motor insurer's standby is writable within about two minutes, but its quote API fails for eight. Logs show broken pooled connections, retries with no backoff and pods still resolving the old address. Walk me through what the application tier must do to recover as fast as the database.

#### Architectural answer

**1. Root cause / core challenge**

The database did its part. Learn quotes 60–120 seconds for a zone-redundant failover. It then updates the DNS record so the same hostname points at the promoted standby's IP. Three application-tier faults turn two minutes into eight.

1. **Dead pooled connections.** Pooled sockets still point at the old IP. If that node vanished, no reset arrives, so they are half-open. Each is found dead only when a request uses it and hangs until Npgsql's Command Timeout (30 seconds by default). Npgsql's Keepalive is off by default, so idle connections are never probed.
2. **DNS caching on the path.** A lookup can pass through a node-local cache, CoreDNS, custom forwarders or DNS Private Resolver, and the private DNS zone. .NET doesn't cache DNS itself, so any layer that caches beyond the record's TTL keeps handing out the old address.
3. **Retries with no backoff.** Every pod retries at once, so the new primary opens into a herd of TLS and authentication handshakes. Timeouts cause more retries, and the herd keeps the API failing long after the database is ready.

How to prove it: a per-pod timeline of the first successful open after failover, `dig` from a pod for the IP and TTL served, Npgsql errors split into timeouts and refusals, and the server's connection metrics.

```mermaid
sequenceDiagram
    participant API as Quote API pod
    participant DNS as DNS caches
    participant Old as Old primary
    participant New as Promoted standby
    Note over Old: Fails at T0
    API->>Old: Pooled connection, half-open
    Old--xAPI: No reply until the command timeout
    Note over New: Writable at about T0 plus 2 min
    API->>DNS: Resolve server FQDN
    DNS-->>API: Cached old IP
    API->>New: Immediate retries from every pod
    Note over API,New: Handshake storm keeps the API failing until about T0 plus 8 min
```

**2. Production architectural fix**

1. **Detect dead connections fast.** Set Npgsql `Keepalive` so idle connections are probed, a short connect `Timeout`, a `Command Timeout` matching the API's deadline, and a lower `Connection Lifetime` (3,600 seconds by default) so connections recycle.
2. **Flush the pool, don't trickle.** On the first connection-level failure, call `NpgsqlDataSource.Clear()`. That is an `NpgsqlException` that isn't a `PostgresException`. Npgsql documents that Clear closes idle connections and flags busy ones to close when they return to the pool. Every new open then resolves DNS afresh.
3. **Retry politely.**
   - Exponential backoff with jitter inside a per-request deadline, plus a circuit breaker that returns 503 with Retry-After instead of queueing threads.
   - Learn's reconnect guidance (wait 5 seconds, back off exponentially to 60) suits background workers; a quote API needs shorter, capped, jittered delays.
   - With EF Core, `EnableRetryOnFailure` relies on `NpgsqlException.IsTransient`. Explicit transactions must run inside the execution strategy ([Q462](#sa-m10/h-q462-retrying-strategy-rejects-explicit-transactions)).
   - For writes, use Learn's client-generated unique ID pattern, so a retried quote isn't stored twice ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)).
4. **Fix DNS end to end.** Connect by FQDN, never IP. Audit every caching layer so none caches beyond the record's TTL, and measure the TTL you are actually served.
5. **Keep liveness probes off the database,** or a failover triggers mass restarts.
6. **Drill it.** Use Learn's forced failover in staging and in production at a quiet time, measure downtime from the application's view as Learn advises, and wait 15–20 minutes between failovers. Target, say, recovery within 30 seconds of the database being writable (illustrative).

```csharp
// Clear() and IsTransient checked on npgsql.org; builder properties and Polly v8 are shape only.
var csb = new NpgsqlConnectionStringBuilder(baseConnString)
    { Timeout = 5, CommandTimeout = 8, KeepAlive = 15, ConnectionLifetime = 600 };
var dataSource = NpgsqlDataSource.Create(csb);

var pipeline = new ResiliencePipelineBuilder()
    .AddTimeout(TimeSpan.FromSeconds(20))                 // total budget per request
    .AddRetry(new RetryStrategyOptions
    {
        ShouldHandle = new PredicateBuilder().Handle<NpgsqlException>(e => e.IsTransient),
        BackoffType = DelayBackoffType.Exponential,
        UseJitter = true,
        Delay = TimeSpan.FromMilliseconds(500),
        MaxRetryAttempts = 4,
        OnRetry = args =>
        {   // connection-level failure: drop the whole pool once
            if (args.Outcome.Exception is NpgsqlException and not PostgresException)
                dataSource.Clear();
            return default;
        }
    })
    .Build();
```

**3. Key trade-offs**

- **Short command timeouts** surface dead connections fast, but they can kill legitimately slow queries. Give reporting endpoints their own data source with its own timeout.
- **Clearing the pool** costs a wave of handshakes; jitter spreads it. Keepalives add trivial idle traffic.
- **Circuit breakers** fail fast but turn requests away. Pair them with a degraded mode, such as indicative quotes from cache, if the business accepts it.

#### Follow-up question and quick answer

> **Follow-up:** You use the built-in PgBouncer on port 6432. Doesn't it hide the failover from the application?
>
> **Quick answer:** No. Learn says PgBouncer runs on the server's VM and restarts on the promoted standby, so the hostname and port stay the same. But every client connection drops and must be re-established. The same rules apply: fast detection, a pool flush and jittered reconnects, because a reconnect herd can hit PgBouncer just as hard.

> 🔗 **Go deeper:** [Retries done right](#services-resilience/h-retries-done-right) · [Static HttpClient pinned to a drained primary](#sa-m10/h-q466-static-httpclient-pinned-to-a-drained-primary) · [DNS TTL choices](#sd-networking/h-dns-ttl-choices)

### Q636. HA standby versus one replica for everything

> **Scenario.** A fashion retailer's CFO asks why the company pays for an HA standby that serves no traffic, and proposes one read replica as both reporting copy and failover target, with a second region on the roadmap. Compare HA standby, in-region replica and cross-region replica on RPO, RTO, cost and operations, and recommend a design.

#### Architectural answer

**1. Root cause / core challenge**

The three copies differ in how a commit completes, who triggers failover, and what they may do while they wait.

- **HA standby.** Learn says the service "synchronously commits data to both the primary and standby". Zone-redundant HA fails over automatically, with zero data loss, in 60–120 seconds. You can't use the standby for reads. It has the same vCores, storage and network as the primary. The idle capacity is what buys RPO 0 with no human in the loop. Minor-version maintenance also patches the standby first, then fails over, which cuts planned downtime.
- **Read replica.** It uses asynchronous physical replication through a replication slot. Learn puts lag at "a few seconds to minutes", and it can stretch to hours under heavy writes. Promotion "isn't automatic": a person must decide. A forced promotion loses whatever lag existed. Replicas support neither HA nor backups. Promoting one also turns off HA on the old primary.
- **One replica for both jobs pulls two ways.** Reporting wants long queries. On a hot standby, those either get cancelled by replay conflicts or, with hot standby feedback on, hold back vacuum on the primary. Lag peaks just when month-end reporting is heaviest, which is exactly when your RPO is worst. And "promote to primary server" needs the replica to match the primary's tier and storage exactly, so it can't be sized down for BI anyway.

**How to prove it:** chart the Read Replica Lag metric across a full month, month-end included. Its maximum is the RPO you would really have. Then time a rehearsed promotion, decision time included, and compare it with a forced HA failover measured from the client.

**2. Production architectural fix**

1. **Write down targets per failure.** Zone or node failure: RPO 0, RTO about 2 minutes, automatic. Region failure: RPO equals replica lag, and RTO is the decision plus promotion. Learn quotes about 1–3 minutes for a planned promotion, before DNS and app reconnects. Get the business to sign these.
2. **Keep zone-redundant HA on the primary.** Test it with a forced failover in a quiet window.
3. **Move BI to its own in-region replica, sized for reporting.** It isn't a failover target, so it can be larger or smaller than the primary. BI connects to its hostname directly.
4. **Add the DR replica when the second region arrives.** Match the primary's tier, storage and shared-memory parameters. Create the writer and read-only **virtual endpoints**, with the read-only one on the DR replica, because promotion needs it there. There is only one read-only endpoint, which is why BI must not use it. Promotion doesn't carry over built-in PgBouncer, Entra authentication or HA. Turn the first two on in advance, and put "enable HA" in the runbook.
5. **Guardrails.** Alert on lag above the agreed RPO and on HA health status. Run a quarterly regional drill. [Q594](#sa-m12/h-q594-half-size-geo-secondary-throttles-the-primary) shows the Azure SQL version of the sizing trap.

```mermaid
flowchart LR
  app["Shop and checkout apps"] --> w["Writer virtual endpoint"]
  w --> p["Azure Database for PostgreSQL<br/>primary, zone 1"]
  p -- "synchronous WAL, RPO 0" --> s["HA standby, zone 2<br/>no reads, automatic"]
  p -- "async WAL" --> r["Reporting replica<br/>same region, BI sized"]
  p -- "async WAL, lag is the RPO" --> d["DR replica, second region<br/>same size, manual promote"]
  bi["BI and finance"] --> r
```

```sql
-- On the primary: how far behind is each replica, in time and bytes?
SELECT application_name, state, sync_state, replay_lag,
       pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn)) AS behind
FROM pg_stat_replication;
```

**3. Key trade-offs**

| Copy | RPO / RTO | Capacity cost | Operations |
|---|---|---|---|
| HA standby | 0 / about 1–2 min, automatic | A second server, same size | Little: self-healing, test yearly |
| Reporting replica | Not a DR copy | One server, sized for BI | Query cancels, vacuum interplay |
| Cross-region replica | Lag / decision plus promotion | A full-size server plus cross-region transfer | Runbook, drills, re-enable HA |

If a regional outage of a few hours is acceptable, geo-redundant backup with geo-restore is the cheaper DR rung. It gives a longer RTO, and no server sits waiting.

#### Follow-up question and quick answer

> **Follow-up:** Promotion takes 1–3 minutes. Why not drop HA and rely on the DR replica?
>
> **Quick answer:** The 1–3 minutes starts only after a human decides, and at 03:00 that decision takes far longer. Asynchronous replication also loses the lag on a forced promotion, so RPO is never 0. You would trade an automatic, lossless zone failover for a manual, lossy regional one, and every routine node failure would become a DR event.

> 🔗 **Go deeper:** [RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) · [Read replicas](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere)

### Q637. Weekly reindex, lagging geo-replica, permanent storage growth

> **Scenario.** A wealth manager rebuilds large indexes every Sunday, and its cross-region read replica falls six hours behind. Those nights primary storage autogrows by 800 GB, and finance asks why the bill stays high after the lag clears. What links replica lag to primary storage, and how do you change both the maintenance and the replica design?

#### Architectural answer

**1. Root cause / core challenge**

Four mechanisms are chained together.

1. **A rebuild is a WAL firehose.** REINDEX writes the whole new index into WAL. REINDEX CONCURRENTLY also keeps the old and new copies on disk until it swaps them. Rebuilding several large indexes in one night produces as much WAL as a week of trading.
2. **The slot pins that WAL.** Flexible server replicas use replication slots. Learn says WAL files "are only deleted once received at the replica". The cross-region link and the replica's single replay process can't keep up, so lag climbs to six hours and the primary keeps every segment in the meantime.
3. **Storage grows and never shrinks.** The disk grows by the next Premium SSD size, which Learn says is "always double in both size and cost". Learn is equally clear that storage scales "only up, not down". The replica must have storage at least equal to the primary's, and autogrow must be on for the replicas too. So the replica's disk grows as well, and the bill doubles twice.
4. **No cap is available.** On flexible server, `max_slot_wal_keep_size` is read-only at -1. If storage nears the 95% read-only threshold, the service itself may drop the slot and fall back to file-based log shipping.

When the lag clears, the WAL is recycled but the disk stays: finance pays for the peak.

**How to prove it:** overlay Transaction Log Storage Used and Max Physical Replication Lag for Sunday night, and measure WAL per rebuild with LSN differences. Check the Activity Log for who or what scaled storage: Learn says autogrow isn't triggered under high WAL usage, so it may have been a manual scale.

**2. Production architectural fix**

1. **Rebuild only what is bloated.** Measure leaf density with `pgstatindex` (pgstattuple), and confirm the extension is on your allow list. Rebuild only indexes below an agreed threshold. B-tree deduplication in 13 and later makes many "weekly" rebuilds pointless.
2. **Spread and gate the work.** Rebuild one index per night with REINDEX INDEX CONCURRENTLY. Before the next one starts, a job checks that replica lag and retained WAL are under budget.
3. **Size storage on purpose.** Peak retained WAL is roughly WAL per hour multiplied by the worst lag hours. Provision for that once, rather than letting autogrow double the disk at 02:00.
4. **Fix the replica itself.** Give it IOPS headroom: replay is one process, so latency matters. Premium SSD v2 lets you tune IOPS separately, but moving to it means a point-in-time restore or a replica promotion, not an online switch. If the RPO allows hours, geo-redundant backup is cheaper than a replica that is six hours behind. Learn's own fix for sustained heavy writes, dropping and recreating the replica, leaves a DR gap while the geo base backup copies.
5. **Get the money back, if it's worth it.** A smaller disk means a new, right-sized server loaded by logical replication, followed by a cutover. Price that cutover against the storage you would save. Check the current docs on what size a restore lets you choose.
6. **Guardrails.** Alert on storage above 80% and lag above 5 minutes, Learn's own examples. Add a FinOps alert on storage-scale events in the Activity Log.

```sql
-- Shape only — check the current docs.
SELECT slot_name, active,
       pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) AS wal_held
FROM pg_replication_slots;

CREATE EXTENSION IF NOT EXISTS pgstattuple;      -- if allow-listed
SELECT avg_leaf_density, leaf_fragmentation
FROM pgstatindex('app.ix_trades_account_date');  -- reads the whole index

REINDEX INDEX CONCURRENTLY app.ix_trades_account_date;  -- one per night, gated on lag
```

**3. Key trade-offs**

- **Targeted rebuilds** keep a little bloat for far less WAL, IOPS and lag, and need a measurement job.
- **Pre-sized storage** costs more on quiet weeks, but it is a decision, not a surprise.
- **A replica rebuilt after maintenance** clears lag fast, at the cost of a DR gap of hours.
- **A geo-backup instead of a replica** is cheaper and has no slot, but RPO and RTO rise to hours.
- **Migrating to shrink** saves storage forever, at the cost of one cutover. It's worth it only when the waste is large and long-lived. Compare [Q576](#sa-m12/h-q576-nightly-rebuild-everything-job-on-business-critical) for the same habit on Azure SQL.

#### Follow-up question and quick answer

> **Follow-up:** Why not cap slot retention so the primary stops hoarding WAL?
>
> **Quick answer:** On flexible server `max_slot_wal_keep_size` is read-only. Even where you can set it, a slot invalidated by the cap forces a full replica rebuild, which takes hours for a geo base backup. You would swap a storage bill for a DR gap. Cut the WAL at the source and gate maintenance on lag instead.

> 🔗 **Go deeper:** [The write-ahead log](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first) · [Bloat and how to measure it](#db-postgres-mvcc/h-bloat-what-it-is-and-how-to-measure-it)

### Q638. Five-minute write spikes at the IOPS ceiling

> **Scenario.** A sports-streaming app's live-score backend shows write latency jumping from 3 ms to 300 ms every five minutes while CPU stays at 40%. Storage metrics show IOPS pinned at the provisioned ceiling during each spike. What is the database doing on that cycle, and do you tune it, buy more IOPS, or both?

#### Architectural answer

**1. Root cause / core challenge**

The database is **checkpointing**. Two effects land on the disk together.

1. **Dirty-page flush.** The checkpointer writes every buffer changed since the last checkpoint. `checkpoint_completion_target` spreads that work across the interval, but an fsync still comes at the end.
2. **Full-page writes.** PostgreSQL docs: "the first modification of a data page after each checkpoint results in logging the entire page content". Live scores hammer the same hot pages. Each checkpoint therefore starts a burst of 8 KB page images in WAL. Commit flushes queue behind that burst, which is how 3 ms becomes 300 ms. CPU sits at 40% because the work is I/O, not compute.

**Why exactly five minutes is a clue.** Azure's default `checkpoint_timeout` is **600 s**, not the community's 300 s. A five-minute cycle therefore means one of two things. Someone set 300 s, often carried over from on-premises. Or checkpoints are being *requested* because `max_wal_size` fills every five minutes. Learn notes that the default `max_wal_size` is calculated at provisioning and isn't updated when the disk grows.

**How to prove it:**

- In `pg_stat_checkpointer` (PostgreSQL 17 and later; `pg_stat_bgwriter` before that), compare `num_timed` with `num_requested`.
- Look in the server log for "checkpoints are occurring too frequently".
- Measure WAL per interval from LSN differences.
- Check which ceiling you are hitting. Learn says the compute size sets the maximum IOPS, so the VM limit may bite before the disk does.

**2. Production architectural fix**

Do both, in this order: tuning removes the self-inflicted part, then you buy IOPS for what's left.

1. **Make checkpoints timed and less frequent.**
   - If most are requested, raise `max_wal_size` using Learn's LSN-difference method until at least 90% are timed.
   - If the timeout is 300 s, raise it to 900 s (an illustrative value).
   - Keep `checkpoint_completion_target` at 0.9, the Azure default.
   - All three parameters are dynamic, so no restart is needed.
2. **Re-measure for a full match day.** Fewer checkpoints mean fewer full-page images. Hot pages also get written once per interval rather than repeatedly. Expect the spike to shrink, not just move.
3. **Then buy IOPS if headroom is still thin.**
   - On Premium SSD, IOPS scaling lets you provision IOPS above the complimentary level and change them later, within the compute size's limits.
   - Premium SSD v2 gives 12,000 IOPS free at 400 GiB or more, up to 80,000. You can adjust IOPS up to four times in 24 hours.
   - Moving to v2 means a point-in-time restore or a replica promotion, not an online switch.
4. **Guardrails.**
   - Turn on checkpoint logging.
   - Alert on sustained IO percentage.
   - Re-size `max_wal_size` whenever storage is resized.

```sql
-- PostgreSQL 17+: are checkpoints timed or forced by WAL volume?
SELECT num_timed, num_requested, num_done,
       round(write_time / 1000) AS write_s,
       round(sync_time / 1000)  AS sync_s,
       buffers_written, stats_reset
FROM pg_stat_checkpointer;

-- Learn's sizing method: note the LSN, wait checkpoint_timeout, note it again.
SELECT pg_current_wal_lsn();
SELECT round(pg_wal_lsn_diff('<second LSN>', '<first LSN>') / 1024^3, 2) AS wal_gb;
```

```bash
# Shape only — check the current docs.
az postgres flexible-server parameter set -g rg-scores -s pg-live-scores \
  --name checkpoint_timeout --value 900
az postgres flexible-server parameter set -g rg-scores -s pg-live-scores \
  --name max_wal_size --value 32768
```

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Longer `checkpoint_timeout` | Fewer page images and flushes | Longer crash recovery (Learn warns about this); more WAL kept on disk |
| Bigger `max_wal_size` | Timed, evenly paced checkpoints | Disk space for WAL between checkpoints |
| Extra IOPS on Premium SSD | Quick and reversible | Recurring cost; capped by the compute size |
| Premium SSD v2 | Independent, high IOPS | A migration; at most four adjustments a day |

Buying IOPS alone just pays for a cycle you created yourself. Tuning alone fails if the steady-state write rate already exceeds the disk.

#### Follow-up question and quick answer

> **Follow-up:** After tuning, checkpoints come every 15 minutes, but the last minute of each still shows a smaller spike. What is it?
>
> **Quick answer:** That's the fsync at the end of the checkpoint. Pages written earlier sat in the OS cache and are now forced to disk. `checkpoint_flush_after` would smooth this, but it's read-only on flexible server. If the spike still reaches the ceiling, your sustained write rate needs more IOPS, which is the honest reason to buy them.

> 🔗 **Go deeper:** [The write-ahead log](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first) · [Server parameters on flexible server](#db-postgres-mvcc/h-6-server-parameters-on-flexible-server)

### Q639. PostgreSQL 13 to 18 in 30 minutes

> **Scenario.** A remittance provider runs a 4 TB, 24x7 database on PostgreSQL 13, now in paid Extended Support, and must reach 18 with at most 30 minutes of downtime. Compare an in-place major-version upgrade with a logical-replication blue-green cutover, including what happens to read replicas, CDC slots, extensions and planner statistics.

#### Architectural answer

**1. Root cause / core challenge**

The premise checks out: Learn says servers on 13 were enrolled in Extended Support automatically on 1 August 2026, with billing from 1 September 2026. The trap is the 30-minute budget, because what happens around the switch matters as much as the downtime.

- **In place.** This uses `pg_upgrade`. It can go from 13 straight to 18, because Learn says you can skip versions. Its downtime is set by catalogue size (objects, large objects, extensions) and by long transactions at shutdown, not mainly by the 4 TB. Learn gives no figure.
- **Blue-green.** You build a new 18 server and copy the data over with native logical replication. The cutover takes minutes, but the copy runs for days and has its own restrictions.

**How to prove it:** run Upgrade Validation Checks, which don't cause downtime. Then upgrade a point-in-time-restored clone and time it, end to end.

**2. Production architectural fix**

| Concern | In-place upgrade | Logical blue-green |
|---|---|---|
| Downtime | Shutdown, implicit backup, pg_upgrade, restart: rehearse it | Freeze writes, drain lag, sync sequences, repoint: minutes |
| Read replicas | Must be deleted first, cross-region ones too. A geo base backup of 4 TB then takes hours, leaving a DR gap | Build them on green before cutover |
| HA | Turned off during the upgrade, re-enabled after (needs capacity) | Enabled on green in advance |
| CDC slots | Validation flags them. pg_upgrade copies slots only from 17 onwards, so the connector restarts on a new slot | New slot on green at the freeze point |
| Extensions | Drop pg_repack, hypopg, pg_partman. orafce is blocked from source 13. pg_failover_slots is blocked for target 18, so use native slot sync | Install target versions ahead of time |
| Statistics | Learn says run ANALYZE after. Postgres 18's pg_upgrade carries most statistics but not CREATE STATISTICS objects: check Azure's behaviour | ANALYZE green before cutover |
| Rollback | None after success. PITR to a new server loses later writes | Reverse replication from 18 to 13 |
| Blockers | Few | Every table needs a primary key or replica identity. DDL, sequences and large objects aren't replicated |

**The blue-green runbook:**

1. Set `wal_level=logical` on blue; it needs a restart, so book a short window.
2. Load the schema-only dump onto green, which can use Premium SSD v2 (v2 doesn't support 13).
3. Publish all tables and subscribe. The 4 TB copy runs for hours or days while the slot holds WAL: budget storage.
4. Freeze DDL until cutover.
5. Build HA and replicas on green, then ANALYZE.
6. At cutover: block writes, wait for lag to reach 0, run `setval` for every sequence, and let Debezium drain to the freeze LSN.
7. Repoint apps and start the connector on green without a fresh snapshot. Check its snapshot modes.
8. Start reverse replication, and keep blue for a week.

```mermaid
flowchart LR
  app["Remittance APIs"] --> blue["PostgreSQL 13 blue<br/>4 TB, HA"]
  blue -- "publication, initial copy then stream" --> green["PostgreSQL 18 green<br/>HA, replicas, analysed"]
  blue -- "old slot drains to freeze LSN" --> dbz["Debezium"]
  green -- "new slot from cutover" --> dbz
  green -. "reverse stream for rollback" .-> blue
```

```sql
-- On blue: tables that logical replication can't update or delete safely.
SELECT c.oid::regclass
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind = 'r' AND c.relreplident = 'd'
  AND n.nspname NOT IN ('pg_catalog', 'information_schema')
  AND NOT EXISTS (SELECT 1 FROM pg_index i
                  WHERE i.indrelid = c.oid AND i.indisprimary);
```

**Recommendation:** use blue-green for a 24x7 payments system, and rehearse it twice. Choose in place only if the rehearsed clone finishes well inside 30 minutes and you accept the gap while the replicas and CDC rebuild.

**3. Key trade-offs**

- **In place** is simple and needs no second server. The downtime risk is real, and you lose DR coverage while the replicas rebuild.
- **Blue-green** gives minutes of downtime, a rollback path and warm stats. It costs two servers for weeks, a DDL freeze, and primary-key and large-object work.
- Every week on 13 still pays Extended Support: moving early beats moving perfectly.

#### Follow-up question and quick answer

> **Follow-up:** Twelve tables have no primary key. Do you set REPLICA IDENTITY FULL?
>
> **Quick answer:** Only for small tables. With FULL, every update and delete logs the whole old row and is matched on the subscriber by scanning, so a large table falls behind. For the large ones, add a primary key first. Build the unique index CONCURRENTLY, then attach it as the key. Treat it as an expand step weeks before the copy starts.

> 🔗 **Go deeper:** [The cutover runbook](#db-cloud-migrations/h-step-6-the-cutover-runbook) · [Rollback with reverse replication](#db-cloud-migrations/h-step-7-instant-rollback-with-reverse-replication)

### Q640. PostgreSQL 14 end of life under PCI

> **Scenario.** A UK pensions administrator has 30 PCI-scoped flexible servers on PostgreSQL 14. Community support ended in November 2026, but Azure still lists 14 as supported, so the product owner sees no need to upgrade this year. What do you tell the risk committee, and how do you build a version policy that survives the next end-of-life?

#### Architectural answer

**1. Root cause / core challenge**

The product owner is treating "listed" as if it meant "patched". The dates are all published:

| Date | Event | Source |
|---|---|---|
| 12 Nov 2026 | Final community release of 14. It is now end-of-life | postgresql.org |
| 31 Jan 2027 | Azure standard support for 14 ends | Learn |
| 1 Feb 2027 | Automatic, paid Extended Support starts. It runs to 11 Nov 2029 | Learn |

What changes after these dates:

- **Extended Support is narrow.** It covers security patches, critical bug fixes and technical support. It excludes general bug fixes and minor-version upgrades. Learn lists a billing grace month only for 11–13, so check whether 14 gets one.
- **One Learn page goes further.** Its section on retired versions says that once the community retires a version, Azure "stops applying bug or security patches to the database engine". Azure still patches the host and OS.
- **Other limits.** Azure may stop a server exposed to a critical vulnerability, uptime SLAs exclude engine-bug downtime, and no new extensions arrive.

The two Learn pages pull in different directions for the window between the community's end-of-life and Extended Support. The committee needs Microsoft's written position on that window, not an assumption.

**The compliance angle.** PCI DSS v4.0.1 expects critical security patches installed promptly (requirement 6.3.3). It also expects an annual review of technologies that covers vendor end-of-life plans (requirement 12.3.4). Confirm the exact wording with your QSA. "The engine vendor no longer ships fixes" is a finding waiting to happen.

**How to prove the exposure:** list all 30 servers by version and owner with Resource Graph, then compare PostgreSQL security advisories since 12 November with what they run.

**2. Production architectural fix**

**What to tell the committee.** State it as a risk with dates:

- The community patch stream stopped on 12 November.
- From 1 February 2027, any engine fixes come only through paid, security-only Extended Support.
- Every server still on 14 then carries a recurring charge (see the pricing page; no figures here).
- The recommendation: upgrade to 18, which has Azure standard support until 14 November 2030. Treat Extended Support as a dated, owned exception, not as the plan.

**The upgrade programme for the 30:**

1. Run Upgrade Validation Checks on every server now. They cause no downtime.
2. Clear the blockers. Extensions blocked for target 18 include azure_ai, azure_storage, pg_diskann and pgrouting. pg_repack, hypopg and pg_partman must be dropped and recreated.
3. Upgrade in rings: dev, test, non-PCI production, then PCI.
4. Use in-place upgrades (14 can go straight to 18) for most servers. Each one must first pass a timed rehearsal on a PITR clone.
5. Use logical blue-green only where the downtime budget demands it. Replicas must be deleted and rebuilt either way.

**A policy that survives the next end-of-life:**

- **Allowed versions.** Production runs only on one of the two newest GA majors on Azure. Never run production on a preview; PostgreSQL 19 is in preview in limited regions.
- **Clock.** Start 18 months before the community's final release; non-production done by 12 months, production by 6. An annual wave keeps every server within one major.
- **Evidence.** A monthly Resource Graph report feeds the risk register and the 12.3.4 review.
- **Upgrade-ready design rules.** Every table has a primary key, no large objects, extensions only from an approved list, and replica sizes kept in code.
- **Exceptions.** Extended Support needs a named owner, an expiry date and committee sign-off.

```kusto
// Azure Resource Graph: shape only — check the current docs.
resources
| where type =~ 'microsoft.dbforpostgresql/flexibleservers'
| extend version = tostring(properties.version),
         tier = tostring(sku.tier), owner = tostring(tags.owner)
| summarize servers = count(), names = make_list(name) by version, tier, owner
| order by version asc
```

**3. Key trade-offs**

- **Upgrade now.** Effort and downtime now; you keep engine fixes and pay no Extended Support.
- **Ride Extended Support.** Time bought with a recurring charge for security-only coverage, and the same upgrade later with less runway.
- **18 rather than 17.** A year more support; check your extensions on it first.
- **An annual wave** costs a little every year instead of a large, risky effort every five.

#### Follow-up question and quick answer

> **Follow-up:** Two servers depend on an extension that isn't yet supported on 18. What now?
>
> **Quick answer:** Upgrade those two to the newest version the extension supports, 17 if it qualifies. That keeps them inside standard support, and you record a dated exception to reach 18. If no supported version works, they go into Extended Support with an owner and an expiry date, while the team replaces the extension.

> 🔗 **Go deeper:** [Go/no-go criteria](#db-cloud-migrations/h-go-no-go-criteria) · [Patching](#az-ops-hybrid/h-patching)

## Logical replication, CDC and Elastic clusters (Q641–Q650)

### Q641. Identity sequences left at 1 after cutover

> **Scenario.** An online marketplace moved from PostgreSQL 14 to 18 by logical replication and cut over at 03:00. By 03:04, orders fail with duplicate-key errors on every table with an identity column, although row counts matched exactly. What did replication not carry, and what belongs in a logical-replication cutover runbook?

#### Architectural answer

**1. Root cause / core challenge**

Logical replication copies **rows**, not **sequence state**. The PostgreSQL 18 docs say it plainly: sequence data is not replicated. The values in identity and serial columns arrive as part of each row, but the sequence itself still shows its start value on the subscriber. The docs add that before any switchover to the subscriber, you must move the sequences on yourself.

So at 03:00 every identity sequence on the 18 server was still at 1. The first insert asked for `nextval()`, got 1, and hit the primary key. Row counts matched because the rows were all there. A row count cannot see a sequence.

PostgreSQL 19 changes this. It was released on 19 November 2026 and is in preview on flexible server. Its release notes list logical replication of sequence values:

- A publication can now publish `ALL SEQUENCES`.
- `ALTER SUBSCRIPTION ... REFRESH SEQUENCES` brings the subscriber's values up to the publisher's.

The 19 docs say the publisher must run 19 or later. They also say the sync runs only when you issue a command, so values drift again as the publisher moves on. A move from 14 to 18 can't use it at all. Even on 19, it would be a cutover step, not a background feature.

How to prove it:

- The server logs show SQLSTATE 23505, "duplicate key value violates unique constraint".
- On the target, `pg_sequences.last_value` is NULL or tiny, while `max(id)` in each table is in the millions.

The docs also list DDL, large objects and materialized views as not replicated.

**2. Production architectural fix**

1. **Unblock orders in minutes.** On 18, move every column-owned sequence past its table's maximum, with a margin. The statement generator below covers identity and serial columns, because `pg_get_serial_sequence` resolves both. Retry the 03:00–03:04 failures through the order API's idempotency keys.

```sql
-- On the PostgreSQL 18 target. Shape only — check the current docs. Run with psql \gexec.
SELECT format('SELECT setval(%L, (SELECT COALESCE(max(%I), 0) + 10000 FROM %s));',
              s.seq, s.col, s.tbl)
FROM (SELECT c.oid::regclass AS tbl, a.attname AS col,
             pg_get_serial_sequence(c.oid::regclass::text, a.attname) AS seq
      FROM pg_class c
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
      WHERE c.relkind IN ('r', 'p')
        AND c.relnamespace NOT IN ('pg_catalog'::regnamespace,
                                   'information_schema'::regnamespace)) s
WHERE s.seq IS NOT NULL;
```

2. **Check for reused IDs.** If a table had deleted rows at its tail, a post-cutover insert may have reused an ID that the source had already issued. It may still live in emails or downstream systems. Compare post-03:00 IDs with the source's `pg_sequences.last_value`, and reissue any collisions.
3. **Catch free-standing sequences.** Sequences called by `nextval()` in code or defaults, but not owned by a column, escape the generator. Copy those from the source's `pg_sequences.last_value` plus a margin.
4. **Write the runbook in this order.**
   - **Weeks before:** freeze DDL, or apply each change to both sides, then diff the schemas. Move large objects to `bytea` or Blob Storage. List the materialized views to refresh, the roles and grants, and the tables without a replica identity (see [Q642](#sa-m13/h-q642-publication-for-all-tables-blocks-legacy-updates)).
   - **Validation:** compare per-table checksums over key ranges, not just counts.
   - **Cutover:** stop writes on 14. Wait until the subscriber's received LSN matches the source's current LSN. Then copy every sequence from the source plus a margin, run ANALYZE on the target and disable the subscription. Switch the connection strings, open writes, and smoke-test one insert on each identity table.
   - **Rollback:** reverse replication from 18 to 14 needs its own sequence step before you fail back.
5. **Guardrail.** A gate script fails the cutover if any sequence's `last_value` is below its column's `max()`. It runs in every rehearsal and blocks "open writes" in production.

**3. Key trade-offs**

- **Source value or target max:** the source's `last_value` covers IDs issued to rows that were later deleted, so prefer it. Then check it against the target's `max()`.
- **Margin size:** a bigger margin is safer if writes were not fully stopped. It also leaves a visible jump in order numbers. On int columns, check the headroom first.
- **Write freeze:** a freeze of a minute or two makes the copy exact. Cutting over without a freeze needs a large margin and a reconciliation step.

#### Follow-up question and quick answer

> **Follow-up:** In rehearsal, one table on the target already had a higher `max(id)` than the source's sequence. How?
>
> **Quick answer:** Something wrote directly to the subscriber, such as a test job or an early app instance. That diverges the copy, and the apply worker stops on the first conflict it meets. Deny application roles write access to the target until cutover, and alert on subscription apply errors.

> 🔗 **Go deeper:** [The cutover runbook](#db-cloud-migrations/h-step-6-the-cutover-runbook) · [Instant rollback with reverse replication](#db-cloud-migrations/h-step-7-instant-rollback-with-reverse-replication) · [Publications and slots](#de-oltp-ingestion/h-postgresql-logical-replication-wal-publications-and-slots)

### Q642. Publication for all tables blocks legacy updates

> **Scenario.** A manufacturer's platform team creates a publication FOR ALL TABLES on its ERP database to feed a reporting copy. Minutes later the shop-floor application starts failing on updates and deletes to a dozen legacy tables, though no application code changed. What broke writes on the primary, and how do you roll out logical replication safely?

#### Architectural answer

**1. Root cause / core challenge**

A publication is not a passive tap. It changes what every write to a published table must log.

- **What the publication covers.** `FOR ALL TABLES` takes in every table in the database, including ones created later. By default it publishes INSERT, UPDATE, DELETE and TRUNCATE.
- **What UPDATE and DELETE need.** To publish them, a table needs a **replica identity**, so the subscriber can find the row. By default that is the primary key.
- **What happens without one.** The PostgreSQL docs say a table with replica identity `NOTHING`, or `DEFAULT` with no primary key, cannot support UPDATE or DELETE in such a publication. Attempting one "will result in an error on the publisher".
- **What the application sees.** The error reads "cannot update table ... because it does not have a replica identity and publishes updates", with a hint to set REPLICA IDENTITY. INSERTs still work, because they need no identity.

So the shop floor half-works: it can create work orders but can't amend or delete lines on the keyless legacy tables. One catalogue change rewrote the write contract for every session.

How to prove it:

- The server logs (PGSQLServerLogs) show that error text from the moment the publication was created.
- The inventory query below lists the same dozen tables.

Watch out: Debezium's `publication.autocreate.mode` defaults to `all_tables`. A connector started with a privileged role sets the same trap without anyone typing `CREATE PUBLICATION`.

**2. Production architectural fix**

1. **Restore writes now.** Run `DROP PUBLICATION`. It is a catalogue change, so writes recover at once. Then drop the reporting subscription's slot, or it retains WAL (see [Q643](#sa-m13/h-q643-orphaned-slot-fills-storage-to-read-only)). Changing the publication to `publish = 'insert'` also unblocks writes. But the reporting copy then drifts silently, so prefer the drop.
2. **List the tables that can't publish updates.**
3. **Decide per table.**
   - **Has a natural unique key with NOT NULL columns:** build a unique index `CONCURRENTLY`, then set `REPLICA IDENTITY USING INDEX`. The docs require that index to be unique, not partial, not deferrable, and on NOT NULL columns only. Or promote it with `ADD PRIMARY KEY USING INDEX`. Note that if a column is nullable, this scans the table to set it NOT NULL.
   - **Has no key at all:** add a bigint identity column in a window. It rewrites the table.
   - **Must replicate and can't be keyed:** use `REPLICA IDENTITY FULL` as a fallback. See the trade-offs.
   - **Append-only logs:** put them in an insert-only publication.
   - **Not needed for reporting:** leave them out.
4. **Publish deliberately.** List tables explicitly rather than use `FOR ALL TABLES`. Tables added later then stay out until someone reviews them.
5. **Make publications a schema change.**
   - Only the migration pipeline's role creates or alters publications.
   - A pre-deployment check fails if any table in an update/delete publication lacks a usable identity.
   - A CI lint requires a primary key on every new table.
   - Set Debezium connectors to `filtered` or `disabled`.

```sql
-- Shape only — check the current docs.
DROP PUBLICATION erp_reporting_all;                       -- writes recover at once

SELECT c.oid::regclass AS table_name, c.relreplident      -- 'd' default, 'n' nothing
FROM pg_class c
WHERE c.relkind IN ('r', 'p')
  AND c.relnamespace NOT IN ('pg_catalog'::regnamespace, 'information_schema'::regnamespace)
  AND (c.relreplident = 'n'
       OR (c.relreplident = 'd' AND NOT EXISTS
           (SELECT 1 FROM pg_index i WHERE i.indrelid = c.oid AND i.indisprimary)));

CREATE UNIQUE INDEX CONCURRENTLY wo_line_uk ON erp.work_order_line (order_no, line_no);
ALTER TABLE erp.work_order_line REPLICA IDENTITY USING INDEX wo_line_uk;

CREATE PUBLICATION erp_reporting FOR TABLE erp.work_order, erp.work_order_line;
CREATE PUBLICATION erp_reporting_append FOR TABLE erp.machine_log
  WITH (publish = 'insert');
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Primary key or unique index identity | Smallest WAL overhead and fast subscriber lookups | Index build; NOT NULL scan; may need a key-design decision |
| REPLICA IDENTITY FULL | Works on any table today | Old row logged on every update and delete; the docs warn subscriber lookups can be "very inefficient" without a suitable index |
| Insert-only publication | No identity needed | The copy misses corrections and deletes |
| Read replica instead | No publications or identities at all | Whole server, read-only, no reshaping or filtering |

#### Follow-up question and quick answer

> **Follow-up:** Why not set REPLICA IDENTITY FULL on all twelve tables and recreate FOR ALL TABLES?
>
> **Quick answer:** It unblocks writes today. But every update and delete then logs the whole old row, and each subscriber apply on a big keyless table becomes a scan, so lag grows. The next keyless table someone creates breaks writes again. Fix the keys and publish by list.

> 🔗 **Go deeper:** [Publications and slots](#de-oltp-ingestion/h-postgresql-logical-replication-wal-publications-and-slots) · [Zero-downtime schema changes](#db-schema-migrations)

### Q643. Orphaned slot fills storage to read-only

> **Scenario.** A retail group decommissioned a Debezium connector that streamed to Event Hubs but never dropped its logical replication slot. Over five weeks, storage autogrew from 1 TB to 4 TB, and at 02:10 on a Saturday the server went read-only. How do you recover quickly, and which guardrails stop an orphaned slot doing this again?

#### Architectural answer

**1. Root cause / core challenge**

A logical slot is a promise to a reader that hasn't come back yet. PostgreSQL keeps every WAL segment from the slot's `restart_lsn` onwards. It also holds the slot's `catalog_xmin`, so vacuum cannot clean dead system-catalogue rows. Five weeks of WAL piled up.

Three Azure details turned slow growth into an outage.

1. **No WAL cap.** `max_slot_wal_keep_size` is read-only at -1 on flexible server, per Learn's parameter table, so retention is unlimited.
2. **Autogrow hits a wall.** On Premium SSD, autogrow always doubles the disk: 1 TiB, then 2, then 4. Learn says autogrow does not trigger when the disk would cross the 4,096 GiB boundary. That move is a manual, offline scale.
3. **Read-only at 95%.** The server switches to read-only at 95% used, or when less than 5 GiB is free.

Learn also says the service may drop an unused logical slot once storage passes an unstated threshold. It didn't save this server, so treat it as a last resort, not a control. Learn further warns that unconsumed slots raise the risk of transaction ID wraparound.

```mermaid
flowchart LR
  A["Connector removed,<br/>slot kept"] --> B["WAL retained<br/>from restart LSN"]
  B --> C["Autogrow doubles<br/>1 to 2 to 4 TiB"]
  C --> D{"Next step crosses<br/>4,096 GiB?"}
  D -->|"Yes, no autogrow"| E["Storage hits 95 percent"]
  E --> F["Server read-only<br/>Saturday 02:10"]
```

How to prove it:

- The **Transaction Log Storage Used** metric is about 3 TB.
- **Max Logical Replication Lag**, a default metric, has climbed for five weeks.
- `pg_replication_slots` shows the slot with `active = false`.

**2. Production architectural fix**

1. **Recover (minutes).**
   - Confirm the slot is truly orphaned: no Kafka Connect config, consumer group or pipeline references it.
   - Learn's documented route out of read-only is `SET SESSION CHARACTERISTICS AS TRANSACTION READ WRITE` in your session. Then drop the slot and Debezium's publication.
   - The WAL becomes removable at the next checkpoint. Watch Transaction Log Storage Used fall.
   - Confirm `default_transaction_read_only` is off again. Learn doesn't spell out the automatic return, so open a support case if it sticks.

```sql
-- Shape only — check the current docs.
SELECT slot_name, active, wal_status,
       pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) AS retained_wal
FROM pg_replication_slots
ORDER BY pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) DESC;

SET SESSION CHARACTERISTICS AS TRANSACTION READ WRITE;   -- Learn's read-only escape
SELECT pg_drop_replication_slot('dbz_orders');            -- the orphan, by name
DROP PUBLICATION IF EXISTS dbz_publication;
```

2. **Don't scale to 8 TiB as the first move.** Crossing 4,096 GiB is offline, and Learn says storage scales up only, never down. You already pay for 4 TiB until you move to a new server with dump and restore or replication. Make that a separate cost decision.
3. **After recovery,** check the age of datfrozenxid and catalogue bloat. Autovacuum can now clean what the held `catalog_xmin` blocked.
4. **Guardrails.**
   - **Alerts:**
     - Max Logical Replication Lag above a WAL budget, such as 50 GB for 30 minutes (illustrative).
     - Transaction Log Storage Used.
     - Storage percent at 80%.
     - Maximum Used Transaction IDs.
   - **Slot inventory job:** a scheduled query pages when any slot is inactive and retaining more than the budget. It names the owner from a slot naming convention (team, system, ticket).
   - **Decommission runbook:** stop the connector, drop the slot, drop the publication and the signal or heartbeat tables, and verify that the lag metric falls. Debezium's docs say `slot.drop.on.stop` is for testing only, so drop the slot explicitly.
   - **Engine caps:** PostgreSQL 18's `idle_replication_slot_timeout` would invalidate idle slots. It isn't in flexible server's published replication parameters, so check before relying on it. Meanwhile automation and paging must do the job.
   - **Quiet live connectors:** Debezium heartbeats keep the slot advancing.
   - **Autogrow ceiling:** a preview REST setting caps autogrow. It bounds cost but brings read-only sooner, so the alert must fire first.

**3. Key trade-offs**

- **Drop or advance:** dropping is instant and final. A connector that does return needs a new snapshot.
- **Auto-dropping inactive slots:** it prevents outages but can silently break a paused consumer. Auto-drop only slots tagged non-critical, and page for the rest.
- **Keeping 4 TiB:** it costs money every month. Migrating to a smaller server costs a project.

#### Follow-up question and quick answer

> **Follow-up:** Why not advance the slot instead of dropping it?
>
> **Quick answer:** `pg_replication_slot_advance` frees the WAL and keeps the slot. That suits a consumer that will return and can tolerate, or backfill, the skipped changes. For a decommissioned connector it only keeps the trap armed, so drop it.

> 🔗 **Go deeper:** [The slot that filled the disk](#de-oltp-ingestion/h-the-slot-that-filled-the-disk) · [Who is holding the horizon?](#db-postgres-mvcc/h-1-who-is-holding-the-horizon-one-query-four-suspects)

### Q644. CDC slot lost on HA failover

> **Scenario.** A fintech's CDC pipeline from flexible server to Kafka goes silent after a zone-redundant HA failover, and the connector reports its logical slot missing on the new primary. Recreating it means a full re-snapshot of 3 TB or a gap in ledger events. What happened, and how do you make CDC survive failover?

#### Architectural answer

**1. Root cause / core challenge**

HA keeps your **data**, not your **slots**. The standby replays WAL synchronously, so no committed ledger row was lost; Learn says zone-redundant failover completes in 60–120 seconds with zero data loss. But a logical slot is server-local state: a position plus retained WAL. Learn's HA page is explicit:

- **PostgreSQL 16 and earlier:** slots aren't preserved on failover unless you load **pg_failover_slots** and set `hot_standby_feedback = on`.
- **PostgreSQL 17 and later:** slot sync is native. It needs `sync_replication_slots = on` and `hot_standby_feedback = on`. Only slots created with the **failover** option are synced.

So either the server ran 16 or earlier without the module, or it ran 17+ and the slot was created without `failover = true`. Debezium's `slot.failover` defaults to false.

Learn adds a trap: `pg_replication_slots` on the primary can't tell you whether the standby has the slot. Only the metric **logical_replication_slot_sync_status** (1 or 0) can. It is emitted only when `metrics.collector_database_activity` is on.

The gap risk is real. Debezium's docs say the connector creates a missing slot automatically. A new slot starts at the current LSN and cannot return to the old position, so events can be silently skipped. This one stopped instead, which is the better failure.

```mermaid
sequenceDiagram
    participant D as Debezium
    participant P as Old primary
    participant S as HA standby
    D->>P: Stream from slot, confirm LSN up to T0
    P->>S: Synchronous WAL, slot not synced
    Note over P,S: Zone failure, standby promoted
    D->>S: Reconnect, slot missing
    S-->>D: New slot would start at T1
    Note over D,S: Ledger events T0 to T1 never streamed
```

**2. Production architectural fix**

1. **Close the gap without re-reading 3 TB.**
   - Note T0, the source timestamp of the last event in Kafka.
   - Create the slot yourself with failover enabled, and restart the connector on its existing offsets.
   - Then send an **incremental snapshot** signal filtered to T0 minus a safety margin up to T1, on an indexed `created_at`. Debezium's signalling docs confirm that streaming continues while an incremental snapshot runs.
   - Snapshot rows arrive as read events. Consumers upsert by event ID, so overlap with streamed events is harmless.
2. **Know what a snapshot can't give you.** It returns the current row state, not each change in between. For an append-only ledger that is complete. For mutable tables, such as balances, you get the final state only, so downstream logic must derive history from the ledger.
3. **Reconcile independently.** Compare per-account counts and sums for the window, source against sink. Better, give each ledger event a per-account sequence number so consumers can detect gaps without trusting CDC. For the outbox side of this, see [Q212](#sa-m05/h-q212-outbox-relay-polling-a-90-million-row-table).
4. **Make the next failover a non-event.**
   - **PostgreSQL 17+:** set the two parameters above and Debezium's `slot.failover=true`. Debezium's docs also ask for `synchronized_standby_slots` on the primary; check whether flexible server exposes it for its managed standby.
   - **16 or earlier:** load pg_failover_slots, or plan the major-version upgrade.
5. **Guardrails.**
   - Alert when the sync-status metric sits at 0, and hold planned maintenance until it reads 1.
   - Page on any slot creation outside the pipeline.
   - Run a forced failover in pre-production every quarter and assert zero missing ledger sequence numbers.

```sql
-- Shape only — check the current docs (PostgreSQL 17+).
SHOW sync_replication_slots;  SHOW hot_standby_feedback;           -- both 'on'
SELECT slot_name, failover, synced, active, confirmed_flush_lsn FROM pg_replication_slots;
SELECT pg_create_logical_replication_slot('dbz_ledger', 'pgoutput', false, false, true);

INSERT INTO debezium.signal (id, type, data) VALUES ('gap-20261211', 'execute-snapshot',
 '{"data-collections": ["ledger.ledger_event"], "type": "incremental",
   "additional-conditions": [{"data-collection": "ledger.ledger_event",
   "filter": "created_at >= ''2026-12-11 09:40+00'' AND created_at < ''2026-12-11 10:05+00''"}]}');
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Failover slots | CDC resumes after failover | Slot settings to manage; dead rows kept a little longer on the primary |
| Waiting for the standby before sending (`synchronized_standby_slots`) | The consumer never runs ahead of the standby | Slightly higher CDC latency |
| Filtered incremental snapshot | Minutes of rows, not 3 TB | Final state only; needs an indexed filter column |
| Full re-snapshot | Simple and complete | Hours of source load and a topic flood |

#### Follow-up question and quick answer

> **Follow-up:** With slot sync on, the next failover produced a burst of duplicate events. Is that a bug?
>
> **Quick answer:** No. The standby's copy of the slot syncs periodically, so it can sit slightly behind the consumer's last confirmation, and the new primary resends from there. CDC is at-least-once, so consumers dedupe by event ID or LSN, as in [Q291](#sa-m06/h-q291-debezium-re-snapshot-after-uncompacted-connect-topics).

> 🔗 **Go deeper:** [Debezium into Event Hubs](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol) · [Debezium, Azure SQL CDC and Event Hubs](#messaging-outbox/h-7-variant-b-debezium-azure-sql-cdc-and-event-hubs)

### Q645. TOASTed synopsis missing from change events

> **Scenario.** A media company streams its content catalogue through Debezium into a search index. After a release that updates only view counts, thousands of titles show a placeholder string instead of their synopsis, although the synopsis column never changed. What is PostgreSQL leaving out of the change events, and what does each fix cost in WAL?

#### Architectural answer

**1. Root cause / core challenge**

PostgreSQL leaves out **unchanged values that are stored out of line**.

- **TOAST.** When a row is wider than about 2 kB, TOAST compresses wide values and moves them out of line. Long synopses live in the TOAST table, and the row holds only a pointer.
- **What an update logs.** The docs say an UPDATE that doesn't change an out-of-line value incurs no TOAST cost, so the value isn't rewritten.
- **What logical decoding sends.** For that column, the pgoutput protocol sends a `'u'` marker: "unchanged TOASTed value (the actual value is not sent)".
- **What Debezium does with it.** Under REPLICA IDENTITY DEFAULT, Debezium puts its `unavailable.value.placeholder` in the `after` image. The default placeholder is `__debezium_unavailable_value`.
- **What the sink does.** It uploads the whole document, so it overwrote the real synopsis with the placeholder.

Only titles with long synopses broke, hence "thousands", not all. The release made the catalogue row update far more often for an unrelated column.

How to prove it:

- Search the topic for the placeholder string.
- Confirm the table's `relreplident` is `'d'` (DEFAULT).
- Check that the affected rows have `pg_column_size(synopsis)` well above 2 kB.

**2. Production architectural fix**

1. **Stop the damage in the sink.** Strip any field equal to the placeholder, and send partial updates, such as Azure AI Search's `merge` action, which updates only the fields supplied. Then backfill the affected titles from the database. A Debezium incremental snapshot filtered to those IDs does it while streaming continues.
2. **Pick a durable fix by its cost.**
   - **(a) Move the hot counter out.** Put `view_count` in a narrow `title_stats` table, keyed one-to-one. The catalogue row stops changing on every view, so no placeholder events and almost no extra WAL. Exclude `title_stats` from the search pipeline, or push counts to the index in batches.
   - **(b) Reselect columns post processor.** Debezium re-queries the source for placeholder or null columns in its include list. It adds no WAL, but costs one primary-key read per affected event. The docs say it fetches the column's *current* state, which is fine for "latest wins" search and wrong for audit history.
   - **(c) `REPLICA IDENTITY FULL` on the catalogue.** The docs say that when the old value is stored externally, it is always logged, changed or not. Every view-count update then writes the whole old row, synopsis included, into WAL. Illustrative: 20 kB × 30 million updates a day ≈ 600 GB of extra WAL a day.
   - **(d) A stateful consumer.** A keyed state store, such as a Kafka Streams table, fills placeholders from the last known value. It adds no WAL, but needs a bootstrap and a store to run.
3. **Guardrails.**
   - A pipeline contract test updates a non-TOAST column on a row with a 50 kB synopsis, then asserts the search document is unchanged.
   - Alert on any placeholder count above zero in the topic.
   - In design review, keep hot counters out of wide rows.

```sql
-- Shape only — check the current docs.
SELECT relreplident FROM pg_class WHERE oid = 'catalogue.title'::regclass;  -- 'd' = DEFAULT

-- Option (a): the counter leaves the wide row
CREATE TABLE catalogue.title_stats (
  title_id   bigint PRIMARY KEY REFERENCES catalogue.title (title_id),
  view_count bigint NOT NULL DEFAULT 0
) WITH (fillfactor = 80);                       -- room for HOT updates

-- Option (c), only if you accept the WAL bill
ALTER TABLE catalogue.title REPLICA IDENTITY FULL;
```

```properties
# Option (b). Shape only — check the current Debezium docs.
post.processors=reselector
post.processors.reselector.type=io.debezium.processors.reselect.ReselectColumnsPostProcessor
post.processors.reselector.reselect.columns.include.list=catalogue.title:synopsis
```

**3. Key trade-offs**

| Fix | WAL cost | Other cost |
|---|---|---|
| Split the counter out | Lower than today | Schema and app change; a join or a second index-update path |
| Reselect post processor | None | Source reads per event; current value, not historical |
| REPLICA IDENTITY FULL | Whole old row, synopsis included, on every update and delete | Replica lag, larger backups, slower decoding |
| Stateful consumer merge | None | State store to bootstrap, run and recover |

Choose (a) if you own the schema, (b) if you can't change it, (c) only for small or rarely updated tables.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the synopsis column to STORAGE MAIN so it stays inline and is always sent?
>
> **Quick answer:** The docs say MAIN still moves values out of line as a last resort, so long synopses still drop out. Values that do stay inline widen every catalogue row, slow scans, and go into WAL on every update anyway. Splitting the counter out fixes the cause; MAIN only moves the cost.

> 🔗 **Go deeper:** [HOT updates and fillfactor](#db-postgres-mvcc/h-hot-updates-and-fillfactor-the-update-that-skips-the-indexes) · [Debezium into Event Hubs](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol)

### Q646. Cross-region copy of 40 tables with weekly DDL

> **Scenario.** A ports operator needs a near-real-time copy of 40 operational tables in a second region for a partner portal, and the schema changes most weeks. Do you use native logical replication between two flexible servers, Debezium through the Event Hubs Kafka endpoint, or a cross-region read replica, and how does each handle DDL?

#### Architectural answer

**1. Root cause / core challenge**

The three options treat DDL in three different ways, and the weekly schema change is what decides between them.

1. **Native logical replication.** Learn says it doesn't replicate DDL. PostgreSQL matches tables by qualified name and columns by name. Extra subscriber columns get their defaults, but data that "does not fit into the table schema" makes replication error until fixed. Meanwhile the slot keeps WAL on the primary, so a missed migration becomes storage growth in region A.
2. **Debezium.** The connector cannot report DDL events; it learns new columns from decoded events. The JDBC sink with `schema.evolution=basic` adds nullable or defaulted columns only, and never drops columns, changes types or alters keys. You run the Kafka Connect workers yourself: Event Hubs hosts only the topics, whose Connect internal topics must be compacted.
3. **Cross-region read replica.** Asynchronous physical replication, so DDL arrives automatically. But it copies the *whole server*, every database and every user account, and it is read-only, so the portal gets no indexes or tables of its own.

How to prove which fits: classify last quarter's migrations (additive, drop, rename, type change), measure the 40 tables' share of the database, and list portal indexes the primary lacks.

```mermaid
sequenceDiagram
    participant M as Migration pipeline
    participant B as Subscriber region B
    participant A as Publisher region A
    M->>B: 1. Additive change first, add column or table
    M->>A: 2. Same change on the publisher
    M->>A: 3. ALTER PUBLICATION adds the new table
    M->>B: 4. ALTER SUBSCRIPTION REFRESH PUBLICATION
    Note over M,A: Drops go publisher first. Renames use expand then contract
```

**2. Production architectural fix**

I'd choose **native logical replication** for a 40-table partner copy with weekly DDL. Pick Debezium only if other consumers need the same stream. Pick the replica only if partners need nearly the whole database.

1. **Prepare the publisher.**
   - Set `wal_level=logical` (needs a restart) and `max_worker_processes` to at least 16, as Learn advises.
   - Create a dedicated replication role.
2. **Publish an explicit list.** Name the 40 tables, never `FOR ALL TABLES`, which also takes future tables. Add column lists (PostgreSQL 15+) where partners should see only some columns.
3. **Build a portal-owned subscriber in region B.**
   - Copy the schema with `pg_dump --schema-only`, then add the portal's own indexes, views and roles. Partners connect only here, through a private endpoint.
4. **Make one migration pipeline own both sides, in order.**
   - Additive changes go to the subscriber first.
   - Drops go to the publisher first.
   - Renames and type changes use expand–contract: add the new column on both sides, backfill, switch readers, then drop the old column later.
   - New tables need `ALTER PUBLICATION ... ADD TABLE`, then `REFRESH PUBLICATION`.
5. **Survive HA failover.** On PostgreSQL 17 and later, Learn says slot synchronisation preserves only slots created with the failover option. So create the subscription with `failover = true` and set `sync_replication_slots` and `hot_standby_feedback`.
6. **Guardrails.**
   - Alert on the Max Logical Replication Lag metric, Storage Used and Transaction Log Storage Used.
   - Alert on `apply_error_count` in `pg_stat_subscription_stats`.
   - A CI rule rejects any migration that renames or retypes a published column in one step.

```sql
-- Shape only — check the current docs. Publisher, region A.
CREATE PUBLICATION portal_pub FOR TABLE
  ops.vessel_call, ops.berth_slot (id, berth_id, eta, etd, status), ops.crane_plan;

-- Subscriber, region B (password from Key Vault, not inline).
CREATE SUBSCRIPTION portal_sub
  CONNECTION 'host=pg-ops-a.postgres.database.azure.com dbname=ops user=repl_portal sslmode=require'
  PUBLICATION portal_pub WITH (failover = true);

-- Weekly change: new table published later
ALTER PUBLICATION portal_pub ADD TABLE ops.pilot_booking;   -- region A, after B has the table
ALTER SUBSCRIPTION portal_sub REFRESH PUBLICATION;          -- region B
```

**3. Key trade-offs**

| Option | DDL handling | Scope and exposure | Moving parts |
|---|---|---|---|
| Native logical replication | Manual and ordered; a mismatch stops apply | Exactly 40 tables and chosen columns | Slot, subscription, migration discipline |
| Debezium via Event Hubs | Sink adds columns; drops, renames and types are manual | Filtered tables, plus a replayable stream | Connect cluster, compacted topics, sink, retention |
| Cross-region read replica | Automatic | Whole server and all roles, read-only | Fewest, but no portal-only indexes |

Choose the replica when the 40 tables are most of the database, exposed through a restricted role and views created on the primary.

#### Follow-up question and quick answer

> **Follow-up:** A developer renames `berth_slot.eta` to `estimated_arrival` in one migration. What happens at 02:00?
>
> **Quick answer:** The publisher sends a column the subscriber lacks, so apply stops and the slot keeps WAL on the primary. Roll forward by adding the column in region B, then enforce expand–contract in CI.

> 🔗 **Go deeper:** [PostgreSQL logical replication: WAL, publications and slots](#de-oltp-ingestion/h-postgresql-logical-replication-wal-publications-and-slots) · [Debezium into Event Hubs over the Kafka protocol](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol) · [Q291](#sa-m06/h-q291-debezium-re-snapshot-after-uncompacted-connect-topics)

### Q647. National insurance numbers in a 30-day CDC stream

> **Scenario.** A bank streams customer tables to Event Hubs for analytics with 30 days of retention, and a new national insurance number column flows into the publication automatically. Privacy also asks how erasure requests are honoured while old values sit in the stream. How do you scope publications, column lists and retention to stay compliant?

#### Architectural answer

**1. Root cause / core challenge**

Nothing malfunctioned. The publication did exactly what PostgreSQL documents.

- **Why the column flowed.** If a table is published without a column list, "the publication will replicate all non-generated columns (including any added in the future)". And `FOR ALL TABLES` includes tables created in the future. Debezium makes this the default: `publication.autocreate.mode` defaults to `all_tables`, which creates a publication covering every table.
- **The path it took.** Each customer update after the migration carried the value through WAL, the slot and Debezium into Event Hubs, then to every consumer group and any Capture files.
- **Why stopping it is not enough.** Event Hubs has no single-event delete; events leave only when retention expires. Thirty days implies Premium or Dedicated (Learn: Standard maximum 7 days, Premium and Dedicated 90).
- **Why compaction doesn't help.** It keeps the latest event per key, with tombstones, but Learn says it runs "non-deterministically" on the service's schedule. It is a cleanup policy, not a purge tool.

How to prove it:

- `pg_publication.puballtables` shows whether the publication covers all tables.
- `pg_publication_tables.attnames` shows the published columns (PostgreSQL 15+).
- Check the connector's `publication.*` settings.
- List the consumer groups and Capture destinations on the event hub.

**2. Production architectural fix**

1. **Contain it today.**
   - Pause the connector. Create a new publication that lists tables *and* columns.
   - Point Debezium at it with `publication.name` and set `publication.autocreate.mode=disabled`, so the connector can never widen it again.
   - Add `column.exclude.list` as a second layer.
   - Include the replica identity columns (needed for updates and deletes), and rehearse the switch on a clone.
2. **Treat the 30 days already in the stream as an incident.** The DPO decides whether it is reportable.
   - Because events can't be deleted individually, re-snapshot into a **new, clean event hub**. Move the consumers over, then delete the old event hub and its Capture files.
   - Purge or rebuild the downstream tables that stored the column.
3. **Make the allow-list the control.** Every column on a published table gets a classification in the repo. CI fails a migration that adds a column to a published table without one. A daily job compares `information_schema.columns` with `attnames` and alerts on drift. The PostgreSQL docs warn that column lists are not a security mechanism, so the CDC role's privileges and network path must also be locked down.
4. **Design the stream for erasure.**
   - **Minimise.** Analytics gets a surrogate customer key, not direct identifiers.
   - **Crypto-shred.** Any field that must flow is encrypted with a per-customer key held in a protected key store. Deleting the key puts every copy in the stream, Capture and the lake "beyond use", which is the ICO's test for backups.
   - **Shorten retention** to what consumers need to catch up, such as 7 days; replay longer history from the lakehouse.
5. **Erasure runbook.**
   - Delete the row at source; the delete event flows downstream.
   - Shred the key.
   - Add the customer to a suppression list that every replay applies.
   - Purge the lake copies within the ICO's one-month response deadline.

```sql
-- Shape only — check the current docs.
SELECT pubname, puballtables FROM pg_publication;
SELECT pubname, schemaname, tablename, attnames
FROM pg_publication_tables WHERE schemaname = 'crm';

CREATE PUBLICATION cdc_analytics_pub FOR TABLE
  crm.customer (customer_id, segment, branch_code, opened_on, status_code),
  crm.account  (account_id, customer_id, product_code, opened_on, status_code);

-- Drift: columns on published tables that are not published
SELECT c.table_name, c.column_name
FROM information_schema.columns c
JOIN pg_publication_tables p
  ON p.schemaname = c.table_schema AND p.tablename = c.table_name
WHERE p.pubname = 'cdc_analytics_pub' AND NOT (c.column_name = ANY (p.attnames));
```

**3. Key trade-offs**

- **Column-listed publication.** Data never leaves the database. Every new column needs a deliberate change.
- **Debezium hashing (`column.mask.hash`).** This is pseudonymisation, not anonymisation. A national insurance number has a small, enumerable space, so a salted hash can be brute-forced.
- **Crypto-shredding.** Erasure becomes deleting one key. The cost is key management and decrypting in every consumer that is allowed to read the field.
- **Short retention.** Narrower exposure, less replay headroom.
- **PostgreSQL 19's `FOR ALL TABLES EXCEPT`.** Still a deny-list: new tables flow in. Prefer an allow-list.
- **Legal advice.** UK GDPR interpretation (whether this was a breach, and whether shredded ciphertext counts as erased) needs the DPO and counsel, not the platform team.

#### Follow-up question and quick answer

> **Follow-up:** Why not just drop the column in a stream processor before analytics sees it?
>
> **Quick answer:** By then the value already sits in the broker for 30 days. Filtering after the broker controls who reads it, not where it is stored. Stop it at the publication.

> 🔗 **Go deeper:** [Design erasure across CDC, lakehouse and backups](#de-interview-tier3/h-q42-a-uk-loyalty-member-asks-omniretail-to-erase-their-personal-data-it-s-in-postgresql-the-cdc-stream-bronze-silver-dimcustomer-history-gold-power-bi-extracts-chatbot-transcripts-delta-time-travel-and-backups-design-erasure) · [Audit snapshots, history and erasure](#de-delta-streaming/h-7-audit-snapshots-history-and-erasure) · [Debezium into Event Hubs over the Kafka protocol](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol)

### Q648. Scale up, replicas or Elastic clusters for 2,000 tenants

> **Scenario.** A B2B field-service SaaS runs one 64-vCore flexible server at 85% CPU for 2,000 tenants, and growth will double load within a year. Do you scale up again, offload reads to replicas, or move to Elastic clusters with tenant_id as the distribution column, and what must change in the schema and queries first?

#### Architectural answer

**1. Root cause / core challenge**

The arithmetic first. 85% of 64 vCores is about 54 busy vCores. Doubled, that is about 109.

- **Scale up.** Learn lists 96, 128 and 192 vCores (192 only on v6 SKUs). Straight-line (illustrative), 192 vCores runs at about 57%: **one** doubling, not two. Learn's SKU table also caps IOPS at 80,000 from the mid sizes up, and there is still one WAL stream, one vacuum workload and one lock manager.
- **Read replicas.** Learn says they "don't directly reduce write-capacity burdens", and they lag. They help only by the share of CPU that is lag-tolerant reads.
- **Elastic clusters.** Managed Citus, GA since November 2025. It scales writes too, but only if queries route by `tenant_id`: Learn requires the column "in each table, and in primary keys, foreign keys", and in joins and filters.

How to prove which path fits:

- Split CPU in `pg_stat_statements` into writes, lag-tolerant reads and read-your-writes reads.
- Tag telemetry with the tenant ID; one tenant at 30% changes the answer (see [Q649](#sa-m13/h-q649-whale-tenant-pins-one-node-despite-rebalancing)).
- Count queries that don't filter by tenant.

**2. Production architectural fix**

1. **Buy headroom now.** Scale to 96 or 128 vCores; Learn documents near-zero-downtime scaling for HA servers. If reads are 40% or more and tolerate lag, move reporting, exports and search to a read replica behind a virtual endpoint.
2. **Start the tenant-key work on today's server.** It is needed for Elastic clusters, and it also makes the current system safer.
   - Add `tenant_id` to every tenant-owned table and backfill it.
   - Make primary keys, unique constraints and foreign keys composite, such as `(tenant_id, id)`.
   - Every join includes `tenant_id = tenant_id`.
   - In EF Core, add a global query filter plus an analyser or test that fails on unfiltered queries. Q476 shows how a filter can be bypassed: [Q476](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers).
3. **Classify every table.**
   - Tenant data is distributed by `tenant_id` and colocated.
   - Shared lookup data (job types, SLAs, postcodes) becomes reference tables.
   - Cross-tenant admin and billing queries move to the replica, because they fan out to every node.
4. **Check the platform limits before you commit.** Learn lists:
   - PostgreSQL 17 and 18 only, and no major version upgrades yet;
   - up to 20 nodes through the portal, and no scale-in;
   - one database per cluster, and no storage autoscale;
   - no Query Store, Query Performance Insight or automatic index tuning;
   - a single read replica;
   - migration by `pg_dump`/`pg_restore` or `pgcopydb`.

   Capture your baselines before you move.
5. **Migrate and cut over.**
   - Rehearse on a full-size copy. DDL goes to port 5432 (the coordinator); the application uses 7432 or the load-balanced PgBouncer on 8432. Run `citus_rebalance_start()` after any scale-out.

```sql
-- Shape only — check the current docs. Expand on today's server:
ALTER TABLE work_order ADD COLUMN tenant_id bigint;     -- backfill via job → customer → tenant
-- then swap to PRIMARY KEY (tenant_id, id) in a planned window

-- On the elastic cluster, connected to port 5432:
SELECT create_reference_table('job_type');
SELECT create_distributed_table('tenant',     'tenant_id');
SELECT create_distributed_table('work_order', 'tenant_id', colocate_with => 'tenant');
SELECT create_distributed_table('visit',      'tenant_id', colocate_with => 'tenant');

-- Routed to one node: has the distribution column
SELECT * FROM visit v JOIN work_order w
  ON w.tenant_id = v.tenant_id AND w.id = v.work_order_id
WHERE v.tenant_id = 812 AND v.scheduled_on = current_date;
```

**3. Key trade-offs**

| Option | Buys | Costs |
|---|---|---|
| Scale up to 128–192 vCores | One doubling, no code change | Single-node limits stay; the next step doesn't exist |
| Read replicas | Offloads lag-tolerant reads | Writes untouched; lag; read-your-writes routing |
| Elastic clusters, row-based | Write and read scale-out, room to 20+ nodes | Schema and query changes; Citus feature limits; more nodes to pay for |

Recommendation: scale up plus a replica now, tenant-key work now, and move once nearly all queries are single-tenant and the rehearsal is clean.

#### Follow-up question and quick answer

> **Follow-up:** A third of your queries are admin screens that list all tenants' overdue jobs. What happens on Elastic clusters?
>
> **Quick answer:** Each one fans out to every shard, which is fine occasionally but expensive at volume. Serve them from a summary table maintained by the application, or from the read replica or analytics copy. Never put them on the OLTP hot path.

> 🔗 **Go deeper:** [Elastic clusters: when one server isn't enough](#db-postgres-scale/h-elastic-clusters-when-one-server-isn-t-enough) · [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) · [Read replicas: take the reading elsewhere](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere)

### Q649. Whale tenant pins one node despite rebalancing

> **Scenario.** On an Elastic cluster sharded by tenant_id, one customer of a commerce-platform SaaS now drives 40% of all queries, and the node holding its shard runs at 95% CPU while the others idle. Online rebalancing did not help. Why not, and how do you isolate that tenant without a re-architecture?

#### Architectural answer

**1. Root cause / core challenge**

The shard is the unit of placement. One tenant ID can never be in more than one shard.

1. **The tenant can't be split.** Rows hash on the distribution column, so all the whale's rows land in one shard range, along with every tenant that hashes into it.
2. **Colocated shards move together.** Citus moves a shard "and shards co-located with it": orders, lines and payments move as one block.
3. **The rebalancer balances size, not CPU.** Strategies balance by disk size or shard count, plus custom cost functions. A group small on disk but hot on CPU already looks balanced. Had it moved, the 95% would have followed it.

How to prove it:

- Set `citus.stat_tenants_track = 'all'` and read `citus_stat_tenants`. It reports query counts and CPU seconds per tenant per period.
- Map the tenant to its shard with `get_shard_id_for_distribution_column`, then find the node in `citus_shards`.
- Per-node CPU in Azure Monitor should line up with that placement.

```mermaid
flowchart LR
    subgraph before["Before: rebalancing moves the hot group whole"]
        n2["Node 2<br/>shard group 7: whale plus 300 tenants"]
        n3["Node 3<br/>idle"]
        n2 -->|"rebalance moves group 7"| n3
    end
    subgraph after["After: isolate, then place"]
        iso["isolate tenant to new shard<br/>whale-only shard group"]
        n5["Node 5<br/>whale only"]
        n2b["Node 2<br/>300 tenants, normal load"]
        iso -->|"move shard placement"| n5
        iso -.->|"remainder stays"| n2b
    end
```

**2. Production architectural fix**

1. **Relieve the node today.** Find the whale's top statements (often one polling integration or a missing index), add a per-tenant rate limit at the API, and cache its hottest reads.
2. **Isolate the tenant.** Learn's sharding table lists this for row-based sharding: "Can give specific tenant IDs their own shard group via `isolate_tenant_to_new_shard`". Use `CASCADE` so the colocated tables split too. The Citus docs say the new shard is created **on the same node**, so isolation alone changes nothing yet.
3. **Give it a node of its own.**
   - Scale out by one node. Learn says nodes must share the same compute tier.
   - Move the whale's shard group there with `citus_move_shard_placement`, which moves the colocated shards with it. Learn describes rebalancing, which moves shards the same way, as online. Even so, rehearse it on a clone and watch replication lag.
4. **Keep it there.** Stop later rebalances putting neighbours on that node or moving the whale back. Use a custom strategy through `citus_add_rebalance_strategy`, with a function that decides which shards may live on which node. Shape only — check what Elastic clusters exposes.
5. **If the whale alone exceeds one node.** Scale every node up (nodes are uniform) and offload its reporting to the cluster's single read replica. A dedicated cluster for that customer is the re-architecture you are deferring, not avoiding.
6. **Guardrails.**
   - Alert when one tenant exceeds a set share of a node's CPU in `citus_stat_tenants`.
   - Isolate tenants proactively when they reach a usage tier.
   - Keep per-tenant limits in the product.

```sql
-- Shape only — check the current docs.
SELECT tenant_attribute, nodeid, query_count_in_this_period, cpu_usage_in_this_period
FROM citus_stat_tenants ORDER BY cpu_usage_in_this_period DESC LIMIT 5;

SELECT get_shard_id_for_distribution_column('orders', 4711);
SELECT shardid, table_name, nodename, nodeport FROM citus_shards WHERE shardid = 102045;

SELECT isolate_tenant_to_new_shard('orders', 4711, 'CASCADE');   -- returns new shard id
SELECT citus_move_shard_placement(102399, '10.7.0.254', 7001, '10.7.0.254', 7004);
```

**3. Key trade-offs**

- **Query fixes and rate limits.** Cheapest and fastest; need the customer's cooperation or a contract term.
- **Isolate and move.** No schema change; you pay for a node serving one customer.
- **Scale all nodes up.** Simple, but every node grows to fix one tenant, and there is no scale-in to undo it.
- **Dedicated server or cluster.** Full isolation, but it adds a second routing target, separate migrations and cross-customer reporting across systems.
- **A different distribution column** (orders by order ID) spreads the whale but loses colocation: a re-architecture.

#### Follow-up question and quick answer

> **Follow-up:** Could you have prevented this when choosing the shard count?
>
> **Quick answer:** Not by shard count: a single tenant ID always maps to one shard. What helps is planning for whales from day one. Track per-tenant usage, isolate tenants at a size threshold, and keep a spare node or a dedicated-tier option in the product and the price list.

> 🔗 **Go deeper:** [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem) · [Rebalancing strategies](#sd-replication-sharding/h-rebalancing-strategies) · [Q551](#sa-m12/h-q551-month-end-grocery-tenant-swamps-a-260-database-pool)

### Q650. Schema-based or row-based sharding for 9,000 schools

> **Scenario.** A schools-management SaaS with a schema-per-tenant design wants to move 9,000 school schemas onto Elastic clusters. One camp wants schema-based sharding to avoid code changes; the other wants row-based sharding with tenant_id added everywhere. Which do you choose, and how do cross-tenant reporting and the largest tenants decide it?

#### Architectural answer

**1. Root cause / core challenge**

"Avoid code changes" is a real benefit, but three facts decide this, and Learn's sharding comparison states all of them.

1. **Tenant count.** Learn gives schema-based sharding a range of 1–10k tenants and row-based 1–1M+. At 9,000 schools with growth, you start near the top of the schema-based range.
2. **Cross-tenant reporting.** "Parallel cross-tenant queries" is *No* for schema-based and *Yes* for row-based. A report across 9,000 schemas is 9,000 separate single-shard reads stitched together. Schema-based also forbids foreign keys across distributed schemas, so shared data must sit in a separate schema as reference tables.
3. **The largest tenants.** Both models keep one tenant on one node. Schema-based gives every tenant its own shard group by definition. Row-based can do the same for chosen tenants with `isolate_tenant_to_new_shard`. So the question is whether your largest school or trust fits on one node, not which model.

A fourth fact is catalog size. At an illustrative 150 tables per school, that is 1.35 million single-shard distributed tables with metadata on the nodes, and every migration runs 9,000 times through the coordinator: schema-per-tenant catalog bloat, spread across nodes.

How to prove it:

- Hash each schema's column definitions to see how many distinct shapes exist.
- Measure the size distribution of schools and trusts.
- List every report that reads more than one school.

**2. Production architectural fix**

My choice is **row-based as the target**, delivered in phases. Schema-based is the fallback if the evidence says otherwise.

1. **Phase 0: evidence (weeks).**
   - Run the drift query below. Many shapes favour schema-based; row-based must converge them first.
   - Size the top 1% of tenants against one node, and inventory cross-school reports.
2. **Phase 1: make the code tenant-aware on today's server.**
   - Add `school_id` to every table, defaulted per schema, in keys and joins, with an EF Core global query filter and a test that fails on any query without it. This is the expensive part, testable before data moves.
3. **Phase 2: move in waves.**
   - Build the cluster (Learn lists PostgreSQL 17 and 18) with shared tables distributed by `school_id`, and lookup data as reference tables.
   - Copy schools in batches in holidays and nights. An application routing table sends each school to the old server or the cluster, so each wave can roll back.
4. **Phase 3: the largest tenants and reporting.**
   - Isolate big trusts onto their own shard groups and nodes as in [Q649](#sa-m13/h-q649-whale-tenant-pins-one-node-despite-rebalancing).
   - Cross-school reports run as parallel distributed queries, or on the cluster's read replica.
5. **When schema-based is the right answer instead:**
   - schemas genuinely differ per school;
   - reporting is already served by a warehouse;
   - the tenant count is stable well under 10k;
   - the code budget is zero.

   Then:
   - Enable `citus.enable_schema_based_sharding` or call `citus_schema_distribute` per schema.
   - Batch migrations across schemas.
   - Set `search_path` per transaction. A session-level `SET` doesn't travel safely under PgBouncer transaction pooling, and here a leaked `search_path` shows one school another school's data.

```sql
-- Shape only. How many distinct table shapes across the school schemas?
WITH shape AS (
  SELECT table_schema,
         md5(string_agg(table_name || '.' || column_name || ':' || data_type, ','
                        ORDER BY table_name, ordinal_position)) AS h
  FROM information_schema.columns
  WHERE table_schema LIKE 'school\_%'
  GROUP BY table_schema)
SELECT h, count(*) AS schools FROM shape GROUP BY h ORDER BY schools DESC;

-- Largest tenants by total size
SELECT n.nspname, pg_size_pretty(sum(pg_total_relation_size(c.oid))) AS size
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname LIKE 'school\_%' AND c.relkind = 'r'
GROUP BY n.nspname ORDER BY sum(pg_total_relation_size(c.oid)) DESC LIMIT 20;
```

**3. Key trade-offs**

| Factor | Schema-based | Row-based |
|---|---|---|
| Code change | `search_path` only | `school_id` in every table, key and query |
| Tenant range (Learn) | 1–10k | 1–1M+ |
| Cross-school reports | No parallel cross-tenant queries | Parallel across nodes |
| Catalog and migrations | 9,000 copies of every table | One copy of each table |
| Largest tenants | Own shard group by default | Isolate on demand |
| Divergent schemas | Supported | Must converge first |

Schema-based starts faster but likely means a second migration later.

#### Follow-up question and quick answer

> **Follow-up:** The board wants the move done this term and the code budget is small. Can you start schema-based and convert later?
>
> **Quick answer:** Yes, but budget for two data moves. Use the schema-based move to get off the single server, and start the `school_id` work in parallel. Then consolidate schemas into shared tables in waves, using the same routing table. Set a trigger in advance: either a school count or the latency of a key report.

> 🔗 **Go deeper:** [Elastic clusters: when one server isn't enough](#db-postgres-scale/h-elastic-clusters-when-one-server-isn-t-enough) · [Transaction pooling pitfalls: session state doesn't travel](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel) · [Q555](#sa-m12/h-q555-pools-serverless-or-shared-schema-for-1-500-hr-databases)


> **Module 13 is complete.** Module 14 (NoSQL and globally distributed databases, Q651–Q700) comes next; its titles are in [Index Part 3](#sa-index-3/h-module-14-nosql-globally-distributed-databases-q651-q700).

## Sources

- [PostgreSQL docs: Heap-Only Tuples (HOT)](https://www.postgresql.org/docs/current/storage-hot.html)
- [PostgreSQL docs: ALTER TABLE storage parameters](https://www.postgresql.org/docs/current/sql-altertable.html)
- [PostgreSQL docs: TOAST](https://www.postgresql.org/docs/current/storage-toast.html)
- [PostgreSQL docs: default_toast_compression](https://www.postgresql.org/docs/current/runtime-config-client.html)
- [PostgreSQL docs: JSON types and designing JSON documents](https://www.postgresql.org/docs/current/datatype-json.html)
- [PostgreSQL docs: COPY (FREEZE option)](https://www.postgresql.org/docs/current/sql-copy.html)
- [PostgreSQL docs: WAL settings (wal_log_hints, full_page_writes)](https://www.postgresql.org/docs/current/runtime-config-wal.html)
- [PostgreSQL docs: routine vacuuming](https://www.postgresql.org/docs/current/routine-vacuuming.html)
- [PostgreSQL docs: B-tree bottom-up and simple index deletion](https://www.postgresql.org/docs/current/btree.html)
- [PostgreSQL docs: cumulative statistics views](https://www.postgresql.org/docs/current/monitoring-stats.html)
- [PostgreSQL docs: SELECT (SKIP LOCKED)](https://www.postgresql.org/docs/current/sql-select.html)
- [PostgreSQL 14 release notes (COPY FREEZE visibility bits)](https://www.postgresql.org/docs/release/14.0/)
- [PostgreSQL 16 release notes (HOT with BRIN, n_tup_newpage_upd)](https://www.postgresql.org/docs/release/16.0/)
- [PostgreSQL 18 release notes (checksums default, eager freezing)](https://www.postgresql.org/docs/release/18.0/)
- [PostgreSQL versioning policy](https://www.postgresql.org/support/versioning/)
- [PostgreSQL wiki: Hint Bits](https://wiki.postgresql.org/wiki/Hint_Bits)
- [Learn: Autovacuum tuning in Azure Database for PostgreSQL](https://learn.microsoft.com/azure/postgresql/troubleshoot/how-to-autovacuum-tuning)
- [Learn: Server parameters, Preset Options (data_checksums)](https://learn.microsoft.com/azure/postgresql/flexible-server/server-parameters-table-preset-options)
- [Learn: Server parameters, Write-Ahead Log settings](https://learn.microsoft.com/azure/postgresql/flexible-server/server-parameters-table-write-ahead-log-settings)
- [Learn: Server parameters, Client Connection Defaults (default_toast_compression)](https://learn.microsoft.com/azure/postgresql/flexible-server/server-parameters-table-client-connection-defaults-statement-behavior)
- [Learn: Server parameters, Autovacuum](https://learn.microsoft.com/azure/postgresql/flexible-server/server-parameters-table-autovacuum)
- [Learn: Server parameters, Replication standby servers (hot_standby_feedback)](https://learn.microsoft.com/azure/postgresql/flexible-server/server-parameters-table-replication-standby-servers)
- [Learn: Read replicas in Azure Database for PostgreSQL](https://learn.microsoft.com/azure/postgresql/read-replica/concepts-read-replicas)
- [Learn: Full vacuum using pg_repack](https://learn.microsoft.com/azure/postgresql/flexible-server/how-to-perform-fullvacuum-pg-repack)
- [PostgreSQL 18 UUID functions (uuidv7, uuidv4)](https://www.postgresql.org/docs/18/functions-uuid.html)
- [PostgreSQL 18 UUID type](https://www.postgresql.org/docs/18/datatype-uuid.html)
- [PostgreSQL 19 release notes](https://www.postgresql.org/docs/release/19.0/)
- [PostgreSQL 17 release notes](https://www.postgresql.org/docs/release/17.0/)
- [PostgreSQL 15 release notes](https://www.postgresql.org/docs/release/15.0/)
- [PostgreSQL 18 WAL configuration (full_page_writes)](https://www.postgresql.org/docs/18/runtime-config-wal.html)
- [PostgreSQL 18 vacuum and autovacuum parameters](https://www.postgresql.org/docs/18/runtime-config-vacuum.html)
- [PostgreSQL 18 routine vacuuming](https://www.postgresql.org/docs/18/routine-vacuuming.html)
- [PostgreSQL 19 routine vacuuming (autovacuum scoring)](https://www.postgresql.org/docs/19/routine-vacuuming.html)
- [PostgreSQL 19 REPACK](https://www.postgresql.org/docs/19/sql-repack.html)
- [PostgreSQL 18 replication parameters](https://www.postgresql.org/docs/18/runtime-config-replication.html)
- [PostgreSQL 18 pg_replication_slots](https://www.postgresql.org/docs/18/view-pg-replication-slots.html)
- [PostgreSQL 18 logical replication restrictions](https://www.postgresql.org/docs/18/logical-replication-restrictions.html)
- [pg_repack documentation](https://reorg.github.io/pg_repack/)
- [Npgsql EF Core 9.0 release notes (UUIDv7 default)](https://www.npgsql.org/efcore/release-notes/9.0.html)
- [Npgsql EF Core generated properties](https://www.npgsql.org/efcore/modeling/generated-properties.html)
- [Learn: Supported versions of PostgreSQL (19 preview, five regions)](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-supported-versions)
- [Learn: Autovacuum tuning](https://learn.microsoft.com/azure/postgresql/flexible-server/how-to-autovacuum-tuning)
- [Learn: Autovacuum server parameters](https://learn.microsoft.com/azure/postgresql/server-parameters/param-autovacuum?pivots=postgresql-18)
- [Learn: Replication standby server parameters](https://learn.microsoft.com/azure/postgresql/server-parameters/param-replication-standby-servers?pivots=postgresql-18)
- [Learn: Replication sending server parameters](https://learn.microsoft.com/azure/postgresql/server-parameters/param-replication-sending-servers?pivots=postgresql-18)
- [Learn: Extension considerations (pg_repack, pg_cron)](https://learn.microsoft.com/azure/postgresql/extensions/concepts-extensions-considerations)
- [Learn: Extensions by engine version](https://learn.microsoft.com/azure/postgresql/extensions/concepts-extensions-by-engine?pivots=postgresql-18)
- [Learn: Storage options (scale up only)](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-storage)
- [Learn: Read replicas](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-read-replicas)
- [Learn: Logical replication and logical decoding](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-logical)
- [Learn: Monitoring metrics and logs](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-monitoring)
- [Learn: Elastic clusters](https://learn.microsoft.com/azure/postgresql/elastic-clusters/concepts-elastic-clusters)
- [PostgreSQL 18 ALTER TABLE (volatile default rewrites)](https://www.postgresql.org/docs/18/sql-altertable.html)
- [PostgreSQL 18 CREATE INDEX (B-tree fillfactor 90)](https://www.postgresql.org/docs/18/sql-createindex.html)
- [PostgreSQL 18: Hot standby and query conflicts](https://www.postgresql.org/docs/18/hot-standby.html)
- [PostgreSQL 18: Statistics views (pg_stat_replication, pg_stat_database_conflicts)](https://www.postgresql.org/docs/18/monitoring-stats.html)
- [PostgreSQL 18: PREPARE TRANSACTION](https://www.postgresql.org/docs/18/sql-prepare-transaction.html)
- [PostgreSQL 18: COMMIT PREPARED](https://www.postgresql.org/docs/18/sql-commit-prepared.html)
- [PostgreSQL 18: Explicit locking](https://www.postgresql.org/docs/18/explicit-locking.html)
- [PostgreSQL 9.3 release notes (KEY SHARE for foreign key checks)](https://www.postgresql.org/docs/9.3/release-9-3.html)
- [PostgreSQL 16 release notes (vacuum delay changes, opportunistic freezing)](https://www.postgresql.org/docs/16/release-16.html)
- [Learn: Replication / standby server parameters](https://learn.microsoft.com/en-us/azure/postgresql/server-parameters/param-replication-standby-servers)
- [Learn: Resource usage / memory parameters (max_prepared_transactions)](https://learn.microsoft.com/en-us/azure/postgresql/server-parameters/param-resource-usage-memory)
- [Learn: Monitoring metrics and logs](https://learn.microsoft.com/en-us/azure/postgresql/monitor/concepts-monitoring)
- [Learn: Supported PostgreSQL versions](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/concepts-supported-versions)
- [Learn: Built-in PgBouncer](https://learn.microsoft.com/en-us/azure/postgresql/connectivity/concepts-pgbouncer)
- [Learn: Fabric mirroring from flexible server](https://learn.microsoft.com/en-us/fabric/mirroring/azure-database-postgresql)
- [Npgsql connection string parameters](https://www.npgsql.org/doc/connection-string-parameters.html)
- [Npgsql performance (DISCARD ALL reset)](https://www.npgsql.org/doc/performance.html)
- [Npgsql compatibility (PgBouncer, No Reset On Close)](https://www.npgsql.org/doc/compatibility.html)
- [PgBouncer features (SQL feature map)](https://www.pgbouncer.org/features.html)
- [PgBouncer configuration (server_reset_query, server_lifetime)](https://www.pgbouncer.org/config.html)
- [Limits in flexible server (max connections by SKU, reserved slots)](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/concepts-limits)
- [PGSQLDbTransactionsStats table reference](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/pgsqldbtransactionsstats)
- [PostgreSQL 18: SET (SESSION and LOCAL)](https://www.postgresql.org/docs/18/sql-set.html)
- [PostgreSQL 18: current_setting and set_config](https://www.postgresql.org/docs/18/functions-admin.html)
- [PostgreSQL 18: row security policies](https://www.postgresql.org/docs/18/ddl-rowsecurity.html)
- [PostgreSQL 18: scram_iterations and password_encryption](https://www.postgresql.org/docs/18/runtime-config-connection.html)
- [PostgreSQL 18: PREPARE and plan caching](https://www.postgresql.org/docs/18/sql-prepare.html)
- [Npgsql prepared statements](https://www.npgsql.org/doc/prepare.html)
- [Npgsql security: password providers](https://www.npgsql.org/doc/security.html)
- [RFC 5802: SCRAM](https://datatracker.ietf.org/doc/html/rfc5802)
- [Azure Functions Flex Consumption plan](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-plan)
- [Azure Functions event-driven scaling: limit scale-out](https://learn.microsoft.com/en-us/azure/azure-functions/event-driven-scaling)
- [Azure Functions concurrency: HTTP defaults on Flex Consumption](https://learn.microsoft.com/en-us/azure/azure-functions/functions-concurrency)
- [Azure Functions: manage connections](https://learn.microsoft.com/en-us/azure/azure-functions/manage-connections)
- [Compute options and Burstable credit model (Learn)](https://learn.microsoft.com/en-us/azure/postgresql/compute-storage/concepts-compute)
- [Scaling resources and near-zero downtime scaling (Learn)](https://learn.microsoft.com/en-us/azure/postgresql/scale/concepts-scaling-resources)
- [Container Apps ingress and TCP ingress (Learn)](https://learn.microsoft.com/en-us/azure/container-apps/ingress-overview)
- [pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html)
- [LISTEN](https://www.postgresql.org/docs/current/sql-listen.html)
- [Explicit locking: advisory locks](https://www.postgresql.org/docs/current/explicit-locking.html)
- [Row security policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- [CREATE VIEW: security_invoker](https://www.postgresql.org/docs/current/sql-createview.html)
- [Microsoft Entra authentication concepts (Learn)](https://learn.microsoft.com/en-us/azure/postgresql/security/security-entra-concepts)
- [Configure Microsoft Entra authentication (Learn)](https://learn.microsoft.com/en-us/azure/postgresql/security/security-entra-configure)
- [az postgres flexible-server CLI reference](https://learn.microsoft.com/en-us/cli/azure/postgres/flexible-server?view=azure-cli-latest)
- [Access management and azure_pg_admin (Learn)](https://learn.microsoft.com/en-us/azure/postgresql/security/security-access-control)
- [Public access networking and allow-Azure rule (Learn)](https://learn.microsoft.com/en-us/azure/postgresql/network/concepts-networking-public)
- [Private Link for flexible server (Learn)](https://learn.microsoft.com/en-us/azure/postgresql/network/concepts-networking-private-link)
- [Data Factory managed private endpoint to flexible server (Learn)](https://learn.microsoft.com/en-us/azure/postgresql/integration/how-to-connect-data-factory-private-endpoint)
- [Azure Functions networking options (Learn)](https://learn.microsoft.com/en-us/azure/azure-functions/functions-networking-options)
- [PostgreSQL: pg_blocking_pids and soft blocks](https://www.postgresql.org/docs/current/functions-info.html)
- [PostgreSQL 17 release notes (transaction_timeout)](https://www.postgresql.org/docs/17/release-17.html)
- [PostgreSQL: Error codes (55P03 lock_not_available)](https://www.postgresql.org/docs/current/errcodes-appendix.html)
- [PostgreSQL: CREATE INDEX (building indexes concurrently, IF NOT EXISTS)](https://www.postgresql.org/docs/current/sql-createindex.html)
- [PostgreSQL: REINDEX (invalid indexes)](https://www.postgresql.org/docs/current/sql-reindex.html)
- [PostgreSQL: DROP INDEX CONCURRENTLY](https://www.postgresql.org/docs/current/sql-dropindex.html)
- [PostgreSQL: Progress reporting (pg_stat_progress_create_index)](https://www.postgresql.org/docs/current/progress-reporting.html)
- [PostgreSQL: ALTER SEQUENCE](https://www.postgresql.org/docs/current/sql-altersequence.html)
- [PostgreSQL: Table partitioning (best practices, pruning, DEFAULT partition)](https://www.postgresql.org/docs/current/ddl-partitioning.html)
- [PostgreSQL: PREPARE (generic and custom plans)](https://www.postgresql.org/docs/current/sql-prepare.html)
- [PostgreSQL 18 release notes](https://www.postgresql.org/docs/18/release-18.html)
- [PostgreSQL 18: Lock management (max_locks_per_transaction)](https://www.postgresql.org/docs/18/runtime-config-locks.html)
- [PostgreSQL commit c4d5cb71d: fast-path lock slots sized from max_locks_per_transaction](https://git.postgresql.org/gitweb/?p=postgresql.git;a=commit;h=c4d5cb71d)
- [Learn: Lock management server parameters](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/server-parameters-table-lock-management)
- [pg_partman documentation](https://github.com/pgpartman/pg_partman/blob/master/doc/pg_partman.md)
- [PostgreSQL 19 release notes (max_locks_per_transaction default 128)](https://www.postgresql.org/docs/19/release-19.html)
- [PostgreSQL: logical replication restrictions (partitioned targets, sequences)](https://www.postgresql.org/docs/current/logical-replication-restrictions.html)
- [PostgreSQL: populating a database (COPY, per-row commits)](https://www.postgresql.org/docs/current/populate.html)
- [PostgreSQL: postgres_fdw (password_required, SCRAM pass-through, fetch_size)](https://www.postgresql.org/docs/current/postgres-fdw.html)
- [PostgreSQL: pg_user_mappings visibility of umoptions](https://www.postgresql.org/docs/current/view-pg-user-mappings.html)
- [pgaudit README (classes, log_catalog, object audit, caveats)](https://github.com/pgaudit/pgaudit/blob/main/README.md)
- [Learn: audit logging with pgaudit on flexible server](https://learn.microsoft.com/azure/postgresql/security/security-audit)
- [Learn: logs in flexible server (PostgreSQLLogs, overhead, 65 KB limit)](https://learn.microsoft.com/azure/postgresql/monitor/concepts-logging)
- [Learn: Azure Monitor tables supporting Basic and Auxiliary plans (PGSQLServerLogs, AzureDiagnostics)](https://learn.microsoft.com/azure/azure-monitor/logs/basic-logs-azure-tables)
- [Learn: Fabric mirroring for flexible server](https://learn.microsoft.com/azure/postgresql/integration/concepts-fabric-mirroring)
- [Learn: high availability in flexible server (commit path, failover, WAL recovery rate)](https://learn.microsoft.com/azure/postgresql/high-availability/concepts-high-availability)
- [Learn: write-ahead log parameters (synchronous_commit read-only)](https://learn.microsoft.com/azure/postgresql/parameters/parameters-write-ahead-log-settings)
- [Learn: handle transient connectivity errors](https://learn.microsoft.com/azure/postgresql/troubleshoot/concepts-connectivity)
- [Npgsql: NpgsqlDataSource.Clear](https://www.npgsql.org/doc/api/Npgsql.NpgsqlDataSource.html)
- [Npgsql: NpgsqlException.IsTransient](https://www.npgsql.org/doc/api/Npgsql.NpgsqlException.html)
- [Npgsql: COPY (binary import, Complete)](https://www.npgsql.org/doc/copy.html)
- [Npgsql EF Core: retrying execution strategy](https://www.npgsql.org/efcore/misc/other.html)
- [Learn: Promote read replicas](https://learn.microsoft.com/en-us/azure/postgresql/read-replica/concepts-read-replicas-promote)
- [Learn: Virtual endpoints for read replicas](https://learn.microsoft.com/en-us/azure/postgresql/read-replica/concepts-read-replicas-virtual-endpoints)
- [Learn: Storage options](https://learn.microsoft.com/en-us/azure/postgresql/compute-storage/concepts-storage)
- [Learn: Premium SSD, storage autogrow and IOPS scaling](https://learn.microsoft.com/en-us/azure/postgresql/compute-storage/concepts-storage-premium-ssd)
- [Learn: Premium SSD v2](https://learn.microsoft.com/en-us/azure/postgresql/compute-storage/concepts-storage-premium-ssd-v2)
- [Learn: Write-ahead log and checkpoint parameters](https://learn.microsoft.com/en-us/azure/postgresql/parameters/parameters-write-ahead-log-checkpoints)
- [Learn: Replication sending-server parameters](https://learn.microsoft.com/en-us/azure/postgresql/parameters/parameters-replication-sending-servers)
- [Learn: Troubleshoot high IOPS utilisation](https://learn.microsoft.com/en-us/azure/postgresql/troubleshoot/how-to-high-io-utilization)
- [Learn: Major version upgrades](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/concepts-major-version-upgrade)
- [Learn: Version policy](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/concepts-version-policy)
- [Learn: Extended Support](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/extended-support)
- [Learn: Logical replication and logical decoding](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/concepts-logical)
- [PostgreSQL 18: WAL configuration and checkpoints](https://www.postgresql.org/docs/18/wal-configuration.html)
- [PostgreSQL 18: pg_upgrade](https://www.postgresql.org/docs/18/pgupgrade.html)
- [PostgreSQL 18: publications and replica identity](https://www.postgresql.org/docs/18/logical-replication-publication.html)
- [PostgreSQL 19: replicating sequences](https://www.postgresql.org/docs/current/logical-replication-sequences.html)
- [PostgreSQL 18: logical replication message formats (unchanged TOASTed value)](https://www.postgresql.org/docs/18/protocol-logicalrep-message-formats.html)
- [PostgreSQL 18: TOAST](https://www.postgresql.org/docs/18/storage-toast.html)
- [Learn: storage autogrow](https://learn.microsoft.com/azure/postgresql/flexible-server/how-to-auto-grow-storage-portal)
- [Learn: replication sending-server parameters](https://learn.microsoft.com/azure/postgresql/flexible-server/server-parameters-table-replication---sending-servers)
- [Debezium PostgreSQL connector](https://debezium.io/documentation/reference/stable/connectors/postgresql.html)
- [Debezium signalling and incremental snapshots](https://debezium.io/documentation/reference/stable/configuration/signalling.html)
- [Debezium reselect columns post processor](https://debezium.io/documentation/reference/stable/post-processors/reselect-columns.html)
- [Flexible server: release notes](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/release-notes)
- [Elastic clusters: sharding models](https://learn.microsoft.com/en-us/azure/postgresql/elastic-clusters/concepts-elastic-clusters-sharding-models)
- [Elastic clusters: limitations FAQ](https://learn.microsoft.com/en-us/azure/postgresql/elastic-clusters/concepts-elastic-clusters-limitations)
- [Elastic clusters: scale out and rebalance](https://learn.microsoft.com/en-us/azure/postgresql/scale/how-to-scale-out)
- [Elastic clusters: schema-based sharding tutorial](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/tutorial-microservices)
- [PostgreSQL 18: logical replication subscription](https://www.postgresql.org/docs/18/logical-replication-subscription.html)
- [PostgreSQL 18: column lists](https://www.postgresql.org/docs/18/logical-replication-col-lists.html)
- [PostgreSQL 18: CREATE PUBLICATION](https://www.postgresql.org/docs/18/sql-createpublication.html)
- [PostgreSQL current (19): CREATE PUBLICATION with EXCEPT](https://www.postgresql.org/docs/current/sql-createpublication.html)
- [Debezium JDBC sink connector](https://debezium.io/documentation/reference/stable/connectors/jdbc.html)
- [Event Hubs: Kafka Connect with Debezium](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-kafka-connect-debezium)
- [Event Hubs: quotas and limits](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-quotas)
- [Event Hubs: log compaction](https://learn.microsoft.com/en-us/azure/event-hubs/log-compaction)
- [Citus: UDF reference](https://docs.citusdata.com/en/stable/develop/api_udf.html)
- [Citus: cluster management and tenant isolation](https://docs.citusdata.com/en/stable/admin_guide/cluster_management.html)
- [Citus: metadata tables (citus_stat_tenants)](https://docs.citusdata.com/en/stable/develop/api_metadata.html)
- [ICO: right to erasure](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/)
