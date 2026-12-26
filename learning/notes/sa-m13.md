---
title: Module 13 answers · PostgreSQL at Scale (Q601–Q650)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full answers to the Module 13 questions on PostgreSQL and Azure Database for PostgreSQL flexible server. Topics are MVCC, HOT updates and bloat, autovacuum and transaction ID wraparound, connections, PgBouncer and access control, schema change and partitioning, high availability, replicas and upgrades, and logical replication, CDC and Elastic clusters. Each answer gives the root cause, the production fix, the trade-offs and a harder follow-up question.
---

This page answers 50 interview cases about PostgreSQL at scale on Azure. Many problems start with how PostgreSQL keeps old row versions, holds locks and shares connections.

## Learning objectives

After reading this page, you'll be able to:

- Explain how old row versions cause bloat, and how vacuum removes them
- Find what is stopping autovacuum or freezing from doing its work
- Size connections and use a connection pooler safely
- Change schemas, indexes and partitions without long blocking
- Plan failover, upgrades and logical replication without losing data

## In short

This page has the full answers to Module 13 of the [Solution Architect Interview Encyclopedia](#sa-index-3). The questions use PostgreSQL on Azure Database for PostgreSQL flexible server. They treat it as a live production system that you must understand inside. The questions cover:

- MVCC (the database keeps old row versions): what each update leaves behind, and what stops vacuum (the clean-up).
- Transaction ID and MultiXact wraparound (ID counters running out).
- Connections, the built-in PgBouncer (a connection pooler) and access control.
- Schema change, lock queues and partitioning (splitting a table into parts).
- High availability, replicas, storage and major version upgrades.
- Logical replication (copying row changes), CDC (change data capture) and Elastic clusters.

**All 50 answers are here: Q601–Q650.** The titles are also listed in [Index Part 3](#sa-index-3/h-module-13-open-source-relational-databases-postgresql-at-scale-q601-q650). The next module continues in [Module 14 answers](#sa-m14). Earlier modules:

- [Module 1 answers](#sa-m01) (compute and serverless).
- [Module 2 answers](#sa-m02) (AKS and containers).
- [Module 3 answers](#sa-m03) (cloud networking and hybrid).
- [Module 4 answers](#sa-m04) (edge, load balancing and API gateways).
- [Module 5 answers](#sa-m05) (microservices and distributed patterns).
- [Module 6 answers](#sa-m06) (messaging and event streaming).
- [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG).
- [Module 8 answers](#sa-m08) (AI agents and Responsible AI).
- [Module 9 answers](#sa-m09) (.NET runtime and concurrency).
- [Module 10 answers](#sa-m10) (.NET web APIs and data access).
- [Module 11 answers](#sa-m11) (caching and distributed state).
- [Module 12 answers](#sa-m12) (Azure SQL and SQL Server).

Product behaviour, tiers, limits, versions and support dates were checked against Microsoft Learn and the PostgreSQL documentation in December 2026. The pages used are listed under Sources. PostgreSQL 19 was released on 19 November 2026.

It is in preview on flexible server in a few regions. So each feature is tied to the version that added it. Some questions assume something the documentation does not confirm.

The answer says so. Anything that could not be confirmed is marked "check the current docs". SQL or C# code marked "shape only" shows the idea, not a tested script.

All companies and numbers in the questions are made up.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, and the hidden limit or link between parts. Also how to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the damage, then make the lasting fix, then add a guardrail (a safety check). It gives the exact Azure settings, and a short code sample where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose differently. |
| **Follow-up** | The next question from a strict senior interviewer, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it. Spend two minutes on the fix, step by step. Spend 30 seconds on trade-offs. Interviewers notice when you jump to a bigger server size (SKU) before you name the real limit.

## MVCC internals, HOT updates and table bloat (Q601–Q607)

**MVCC** means PostgreSQL keeps old row versions, so readers and writers don't block each other. These cases show the storage and write costs that follow.

### Q601. SKIP LOCKED queue slowed by dead tuples

> **Scenario.** A courier dispatch platform uses a 20,000-row PostgreSQL table as its job queue, taking jobs with `FOR UPDATE SKIP LOCKED` at 3,000 a second. Time to take a job grows from 2 ms to 900 ms each day, while row count stays flat. What is MVCC (keeps old row versions) doing? Do you fix the table or move the queue?

> **The idea:** PostgreSQL doesn't change a row in place. Updates and deletes leave **dead tuples** behind, so a busy queue table can be huge inside while its row count stays flat.

#### Architectural answer

**1. Root cause / core challenge**

The row count is flat, but the table is not small.

- In PostgreSQL an UPDATE writes a new row version.
- A DELETE only marks a version as dead (no longer needed).

Each job is inserted, claimed (an update) and finished (a delete). So each job leaves about two dead versions behind. At 3,000 jobs a second that is about 6,000 dead versions a second. That is over 20 million an hour (illustrative maths). They also leave dead entries in every index.

The claim query reads the ready index, starting from the oldest job. The dead entries collect at exactly that oldest end, because those jobs were claimed first. For each dead entry, the scan reads the heap (the main table data) to check if it is visible.

Then it skips it. So the delay grows with the amount of dead data, not with live rows.

Why does vacuum not clean up? VACUUM can only remove versions older than the **xmin horizon**. This is the oldest snapshot (view of the data) that anyone still needs. The same limit applies when index scans try to mark entries as dead. The usual things that hold the horizon back are:

- a long report query;
- a session left "idle in transaction" (a transaction open but doing nothing);
- a read replica with hot standby feedback on (off by default on flexible server);
- an old replication slot that nobody reads.

The daily pattern matches a report or a batch job that starts in the morning and ends at night.

How to prove it:

- `EXPLAIN (ANALYZE, BUFFERS)` on the claim query shows that buffers (pages read) per call rise during the day.
- VACUUM VERBOSE on the queue table reports many tuples (row versions) as "dead but not yet removable".
- `pg_stat_activity` sorted by `age(backend_xmin)`, and `pg_replication_slots`, show who is holding the horizon.

**2. Production architectural fix**

1. **Release the horizon today.** Stop whatever is holding it. Set `idle_in_transaction_session_timeout`. Move long reports off the primary (main server). On the replica they use, keep hot standby feedback off.
2. **Vacuum the queue on its own schedule.** The default trigger is already very small: 20% of 20,000 rows plus 50. The real gaps are the 60-second `autovacuum_naptime` (rest time between checks) and the cost limit that slows vacuum down. Give the table its own settings. Also think about a shorter naptime for the whole server.
3. **Make each job leave less dead data.**
   - Claim the job and set a lease (a time limit on the claim) in one statement.
   - Keep the row narrow. If the payload (job data) is large, put it in a side table.
   - Index only ready work, with a partial index (an index on some rows only).
4. **Partition by time if the churn (constant change) stays high.** Empty a whole partition, then drop it. Then you need no row-by-row deletes. Detaching takes locks, so test the detach under load. (`DETACH PARTITION ... CONCURRENTLY` exists. Check its limits.)
5. **Decide to fix or move using clear rules**, as in [Q587. SQL job queue blocking with 40 pollers](#sa-m12/h-q587-sql-job-queue-blocking-with-40-pollers):
   - **Stay** when a job must be added in the same transaction as the order, and you can keep the horizon recent.
   - **Move to Service Bus** when several services read the jobs, or you cannot control long transactions on the primary. Add messages through an outbox (a table that is saved with the order and then sent).
6. **Safety checks.** Alert on xmin age, on `n_dead_tup` (dead row count) for the queue table, and on p99 claim delay (99 of 100 claims are faster).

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
| Strong vacuum settings for this table | Cheap, works at once | No use while the horizon is held back |
| Control of the horizon | Fixes the cause for every table | Reports need a separate place. Timeouts can stop real work |
| Queue partitioned by time | Dead data leaves with the whole partition | You must manage partitions and plan for locks |
| Service Bus | Leases, DLQ (dead-letter queue for failed messages) and scale are built in. No MVCC dead data | You need an outbox and a second system. You cannot run one-off SQL over jobs |

#### Follow-up question and quick answer

> **Follow-up:** Would it fix the problem to make the queue an UNLOGGED table?
>
> **Quick answer:** No. It reduces WAL (the change log), but MVCC still leaves the same dead versions, so the delay still grows. An unlogged table is also emptied after a crash and is not copied to standbys. So a high availability failover would lose every waiting job.

> 🔗 **Go deeper:** [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) · [PostgreSQL: who blocks whom, and a skip-locked worker](#db-concurrency/h-9-postgresql-who-blocks-whom-and-a-skip-locked-worker)

### Q602. Fillfactor 80 that never produced HOT updates

> **Scenario.** A global ticket site updates each order's status about eight times in the first hour, changing no indexed column. Yet `pg_stat_user_tables` shows under 10% HOT updates, and the orders table grows 40 GB a week. Setting fillfactor to 80 two weeks ago changed nothing. Why, and how do you roll it out properly?

> **The idea:** A **HOT update** skips the index writes, but only if no indexed column changes and the new version fits on the same page. Existing full pages have no room yet.

#### Architectural answer

**1. Root cause / core challenge**

A HOT (heap-only tuple) update is an update that adds no index entries. It needs two things:

1. No column used by any index may change. (BRIN, an index that stores only a summary, is the exception since PostgreSQL 16.)
2. The new version must fit on the **same page**.

When both are true, no index gets a new entry. When either one fails, every index on the table gets one. That is where the 40 GB a week goes.

Fillfactor (how full PostgreSQL fills a new page) only helps the second condition, and only partly:

- **It does not change existing pages.** `ALTER TABLE ... SET (fillfactor)` changes no stored data. The docs say you may need a rewrite to get the effect (VACUUM FULL, CLUSTER or an ALTER that rewrites the table).
- **The free space runs out.** New pages are filled only to 80%. But eight versions of each order on a shared page quickly use up the 20% of free space. Pruning (cleaning inside one page) gets it back only when old versions are older than the xmin horizon.
- **"Changing no indexed column" is usually wrong.** An index also "uses" columns in its expressions and in a partial index filter. A partial index `WHERE status <> 'closed'` uses status. So every status change is not HOT. The same happens when an ORM (database mapping library) or a trigger sets an indexed `updated_at`. Fillfactor cannot fix any of these.

How to prove which one it is:

- `n_tup_newpage_upd` (PostgreSQL 16+) counts updates that moved to a new page.
- A non-HOT update that stayed on the same page means an indexed column changed. A non-HOT update that moved to another page means there was no space.
- Reset the table's counters first. Then the old history from two weeks ago does not mislead you.

**2. Production architectural fix**

1. **Measure again from zero.**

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
   - Drop an `updated_at` index that nobody needs, or stop the trigger from changing the column.
   - Replace a partial index that filters on status with a small side table of "open orders". Or accept non-HOT updates for that one status change.
   - A BRIN index on a column such as `created_at` keeps HOT on PostgreSQL 16 and later.
3. **If the problem is space, fix the horizon first.** Check `age(backend_xmin)` and replication slots. Pruning cannot free space while the horizon is held back.
4. **Apply the fillfactor to the busy data.** Rewrite the table while it stays online, with pg_repack. Flexible server supports it as an extension. It needs a primary key (or a unique index on NOT NULL columns). It also needs temporary space for a full copy. Use VACUUM FULL only in a planned window, because it takes an ACCESS EXCLUSIVE lock (it blocks all reads and writes). The rewrite also gives back the bloat (wasted space) that has built up.
5. **Partition by order month.** Then only the current partition needs a low fillfactor (illustrative: 70–80). You can repack closed months at 100.
6. **Safety checks.**
   - Alert when the HOT ratio on orders falls below a target.
   - Add a CI (build pipeline) check that flags any new index on orders that uses status or a time column.

**3. Key trade-offs**

- A lower fillfactor costs disk and cache. 80% means about a quarter more pages for the same rows.
- pg_repack works online. But it needs spare storage and disk capacity for a full copy. It also takes short exclusive locks at the start and end.
- Removing a status index may make its query slower. The side table moves that cost to one small insert or delete for each status change.
- If most updates really must change an indexed column, accept non-HOT updates. Then pay for enough vacuum and IOPS (disk operations per second).

#### Follow-up question and quick answer

> **Follow-up:** The HOT ratio is now 85%, but the table still grows. Why?
>
> **Quick answer:** HOT avoids index writes, but the page still needs pruning to reuse space, and pruning obeys the xmin horizon. Check for "dead but not yet removable" in VACUUM VERBOSE, and look for long transactions. Also check whether order rows get wider during their life, for example by adding history to a column, which pushes versions onto new pages.

> 🔗 **Go deeper:** [HOT updates and fillfactor: the update that skips the indexes](#db-postgres-mvcc/h-hot-updates-and-fillfactor-the-update-that-skips-the-indexes) · [PostgreSQL: partial index, unused indexes and HOT ratio](#db-indexing/h-10-postgresql-partial-index-unused-indexes-and-hot-ratio) · [VACUUM FULL vs pg_repack](#db-postgres-mvcc/h-vacuum-full-vs-pgrepack-vs-repack-concurrently)

### Q603. One updated at index that tripled WAL

> **Scenario.** A grocery company adds a B-tree index on `stock.updated_at`, so a new dashboard can find recent changes. Within a day, WAL (change log) volume triples, the replica in another region is 20 minutes behind and disk limits are hit at evening peak. Explain how one index causes all three, and your other options.

> **The idea:** Indexing a column that changes on every update stops HOT updates. Each update then writes to every index, and all of it goes into the **WAL**, the change log.

#### Architectural answer

**1. Root cause / core challenge**

Every stock update sets `updated_at`. So every update now changes an indexed column. Before the index, most stock updates were probably HOT: a new version on the same page, and no index writes. Now none can be HOT. So every update:

- writes a new heap (table) version, often on another page;
- adds a new entry to **every** index on stock, not just the new one.

Say there are five indexes (illustrative). Then one heap record in the WAL (change log) becomes six records. Each one touches a different page.

After each checkpoint (a regular save of changes to disk), the first change to a page writes a **full-page image** to WAL. That is a copy of the whole page. Flexible server keeps `full_page_writes` on and read-only. Its default `wal_compression` only makes those images smaller.

The index inserts are spread over many pages, so many pages are touched for the first time. So it is not surprising that WAL triples.

- **Replica lag.** The replica in the other region receives that WAL asynchronously (the primary does not wait). One single startup process replays it. Learn says that heavy writes for a long time can make the lag grow. It also says the primary keeps WAL until replicas receive it.
- **IOPS.** More changed index and table pages mean more writes by the checkpoint and background processes. The WAL writes add to this. At the evening peak, the disk reaches its IOPS limit.

How to prove it:

- `pg_stat_user_tables`: the HOT ratio for stock fell to near zero on the day of the change.
- `pg_stat_wal` (PostgreSQL 14+): `wal_fpi` and `wal_bytes` jumped.
- Azure metrics: Read Replica Lag and Transaction Log Storage Used change at the time of the release.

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

1. **Stop the damage.** Run `DROP INDEX CONCURRENTLY` on the `updated_at` index. The HOT ratio and WAL go back to normal within a checkpoint cycle, and the replica catches up. If the evening peak comes first, raise the storage performance tier to get more capacity. You can change this on flexible server. Do not keep it as the fix.
2. **Give the dashboard its own write path.** Options, best first:
   - **A change log table.** The same transaction inserts `(sku, store, qty, changed_at)` into an append-only table (rows are only added). Partition it by day and drop partitions after a few days. Each change costs one table insert plus one index insert, at the end of a time index. It does not cost one entry in every stock index. The dashboard reads only the log. This is the outbox pattern from [Q212. Outbox relay polling a 90-million-row table](#sa-m05/h-q212-outbox-relay-polling-a-90-million-row-table).
   - **CDC (change data capture) through logical decoding.** Stream the changes to the place where the dashboard is. There is no extra index. But `wal_level` must be logical, and a slot (a saved read position) keeps WAL until someone reads it.
   - **BRIN on `updated_at`.** It keeps HOT on PostgreSQL 16+, but it does not help this query. HOT leaves rows where they were. So the order on disk does not follow `updated_at`, and every BRIN block range covers the whole day.
3. **Safety checks.**
   - In index reviews, ask: "does this column change on every update?"
   - A load test records WAL bytes for each 1,000 updates, before and after any schema change.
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
| Change log table | Small writes that only add rows. Easy to remove old data | One extra insert for each change. The app or a trigger must write it |
| CDC with logical decoding | No new index on the primary. A real stream of changes | You must manage a slot, WAL can build up, and you must run a reader |
| BRIN on `updated_at` | Keeps HOT | This query can skip almost no pages |
| Bigger IOPS tier | Fast relief | You pay for the symptom. Lag remains |

#### Follow-up question and quick answer

> **Follow-up:** Why not build the index only on the read replica, where the dashboard runs?
>
> **Quick answer:** A physical streaming replica is an exact block-for-block copy, so it cannot have its own indexes. A logical replication subscriber (a server that receives row changes) can. But it needs a slot on the primary, a replica identity on stock (how rows are identified), and a second server to run.

> 🔗 **Go deeper:** [PostgreSQL: heaps, tuples and WAL](#db-storage-internals/h-postgresql-heaps-tuples-and-wal) · [Read replicas: take the reading elsewhere](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere)

### Q604. Growing jsonb document rewritten at every step

> **Scenario.** A home loan company rewrites each application's jsonb document at every approval step, and it grows from 2 KB to 60 KB. Updates now take 40 ms, and the TOAST table (large value storage) is three times the main table. A lower fillfactor made no difference. What is really being rewritten, and how do you reshape the data?

> **The idea:** PostgreSQL treats a jsonb document as one value. Changing one field writes a whole new copy of the document.

#### Architectural answer

**1. Root cause / core challenge**

PostgreSQL treats a jsonb value as one single value. `jsonb_set` or subscripting returns a **new** value. So if you change one field, you make a whole new 60 KB document.

PostgreSQL has a TOAST threshold (normally 2 KB). Above it, PostgreSQL compresses the value and stores it outside the row, in the table's TOAST table. It cuts the value into chunks of about 2,000 bytes. Each chunk is its own row, with its own entry in the TOAST index.

So every approval step does all of this:

- decompresses the old document, edits it and compresses all of it again;
- inserts every chunk again and indexes each one;
- leaves the old chunks dead, for vacuum to clean;
- writes all of it to WAL, which then goes to replicas and backups.

The row in the main table only holds a small pointer. Its update may even be HOT. That is why **fillfactor made no difference**: the main table was never the problem. A TOAST table three times the size of the main table comes from dead chunks and from documents that keep growing.

Compression will not help much either. On PostgreSQL 14 and later, flexible server shows `default_toast_compression` as lz4 and read-only. Also, the application may read the whole document, edit it in memory and write it back. Then it sends 60 KB in each direction on every step.

How to prove it:

- `pg_column_size(doc)` percentiles for each step.
- `pg_relation_size` of the main table against its TOAST table (found through `reltoastrelid`).
- `n_tup_ins` and `n_dead_tup` on the TOAST table.
- `pg_stat_statements` showing the time and WAL of the update.

**2. Production architectural fix**

1. **Quick win: split the data by how often it changes.** The docs say UPDATE keeps unchanged values that are stored outside the row. It keeps them as they are, with no TOAST cost. Some large sections never change after they are captured, such as credit bureau reports and income proof. Move them into their own column or table. Then a step rewrites only the small part that changed.
2. **Long-term design: current state, plus steps that are only added.**
   - The `application` row keeps the simple values that change: status, current step, amount and decision. These are narrow typed columns. Updates can be HOT if the columns are not indexed.
   - Each approval (underwriting) step inserts one row in `application_step`. It has a small jsonb payload of what that step decided. It is never updated.
   - Large proof files go to Blob Storage. The row keeps a hash (fingerprint) and a URI (address).
3. **Move in stages (expand and contract).**
   - Create the new tables and write to both old and new.
   - Fill the new tables by splitting existing documents into step rows.
   - Move reads to the new tables, then stop writing the document.
   - Later, drop the column and repack. DROP COLUMN does not give the space back by itself.
4. **Rebuild the "whole application" view when you read it.** Use a query or view that joins the steps. Or, for the auditors, save one full document once at decision time.
5. **Safety checks.**
   - Check p95 `pg_column_size` of every jsonb column each day. Set a size limit for each column (illustrative: 8 KB).
   - Set TOAST autovacuum settings for tables that must stay full of large documents.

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

- **Reads.** Building the full application needs a join or an aggregate. Most screens need only the current state and the latest step. So this is usually cheaper than reading a 60 KB TOAST value.
- **Strict schema.** Typed columns need migrations, and the document did not. Keep jsonb for step details that really vary.
- **Migration risk.** Filling the new tables and writing to both takes weeks of careful work. Compare counts for each application before you switch.
- **When to keep a document.** Keep one if it is truly written once and read as a whole, such as a signed offer. Store it once and never change it.

#### Follow-up question and quick answer

> **Follow-up:** Auditors want to see the application exactly as it was at each step. Is the old document design not better for that?
>
> **Quick answer:** It is the opposite: the old design wrote over history at every step. Step rows that are only added are the audit trail. Replay the steps up to step N to rebuild the state, and keep a hash of each step's payload if you must show that nothing was changed.

> 🔗 **Go deeper:** [PostgreSQL: heaps, tuples and WAL](#db-storage-internals/h-postgresql-heaps-tuples-and-wal) · [Bloat: what it is and how to measure it](#db-postgres-mvcc/h-bloat-what-it-is-and-how-to-measure-it) · [Zero-downtime schema changes](#db-schema-migrations)

### Q605. Hint bits and freezing after a nightly bulk load

> **Scenario.** A pharmacy chain's claims data warehouse bulk loads 200 million rows at 02:00. At 08:00 only read reports run, but disk writes spike, WAL creation jumps and the replica lags for an hour. The app writes nothing then. What is writing, and how do you change the load job so mornings are quiet?

> **The idea:** A read can cause a write. The first query to see a new row may record its commit status on the page, which must then be saved.

#### Architectural answer

**1. Root cause / core challenge**

In PostgreSQL, a read can cause a write. A newly loaded row only carries the ID of the transaction that inserted it. The first query that looks at the row checks the commit log (the record of which transactions committed).

Then it sets **hint bits** on the tuple (row version). Later readers can skip that check. Setting the bits makes the page "dirty" (changed, so it must be written to disk).

The 08:00 reports are the first to read the night's 200 million rows. So they rewrite most of those pages.

This becomes WAL (change log) because of checksums (a check value that detects damaged pages). Flexible server shows `data_checksums` as on and read-only for every version. With checksums on, hint bit changes are written to WAL. After a checkpoint, the first change to a page writes a copy of the whole page.

Illustrative maths:

- 200 million rows at about 80 rows a page is 2.5 million pages.
- That is roughly 20 GB of page images before `wal_compression`.
- SELECTs create all of it.

The replica must receive and replay it all, so it falls behind.

Autovacuum (automatic clean-up) adds more work. Since PostgreSQL 13, enough inserts start an "insert vacuum". It sets bits in the visibility map (a note of which pages everyone can see) and freezes rows (marks them as permanently old).

At default cost settings, Learn estimates that autovacuum changes at most about 4 MB a second. So a 20 GB table takes well over an hour. Autoanalyze (automatic statistics update) also runs.

If you do nothing, a later anti-wraparound vacuum rewrites the same pages again to freeze them.

How to prove it:

- `pg_stat_statements` shows only SELECTs at 08:00.
- `pg_stat_wal.wal_fpi` (full-page images) rises anyway.
- `pg_stat_io` (PostgreSQL 16+) shows that the query processes (client backends) are writing.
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

1. **Do the first touch during the night batch.** Load each night's data into a **new table** with `COPY ... FREEZE`, in the same transaction that creates the table. The rows are then written already frozen. Since PostgreSQL 14, COPY FREEZE also sets the visibility map bits. So no reader or vacuum has to rewrite those pages.
2. **Attach the table as a partition.**
   - COPY FREEZE cannot load into a partitioned table. So build the indexes on the separate table first.
   - Add a CHECK constraint that matches the partition limits. Then the attach can skip its check scan.
   - Run ANALYZE, then `ATTACH PARTITION`.
3. **If you must load into an existing table,** end the job at 02:30 with `VACUUM (FREEZE, ANALYZE)` on the loaded partition. The page writes and WAL then happen at night. The replica has caught up by 08:00.
4. **Tune autovacuum for this table.** For this table only, raise the insert scale factor, or leave the insert vacuum to the job. Do not turn autovacuum off for the whole server.
5. **Safety checks.**
   - Alert if `wal_fpi` or write IOPS (disk writes per second) rise between 07:00 and 10:00.
   - Count replica lag at 08:00 as part of the load job's success.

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

- **Visibility.** The docs warn that COPY FREEZE makes rows visible to all sessions at once. This breaks normal MVCC rules. That is fine for a new table that nobody reads yet, but not for a table in use.
- **Pipeline change.** "Insert into the big table" becomes four steps: create, load, index, attach. The job needs DDL rights (rights to change tables), and you must watch for lock waits on attach.
- **The night job takes longer.** `VACUUM (FREEZE)` moves the WAL to the night but does not remove it. COPY FREEZE avoids most of it.
- **Load pattern.** If data arrives in small amounts all day, these methods do not apply. Tune insert vacuum instead, and accept a steady flow of background writes.

#### Follow-up question and quick answer

> **Follow-up:** Could you just turn off checksums or `wal_log_hints` to stop the WAL?
>
> **Quick answer:** No. On flexible server both are read-only, and checksums are on. They also protect you: checksums are how damaged pages that nobody noticed get caught. Change when the pages are first read, not whether that first change is logged.

> 🔗 **Go deeper:** [Transaction ID wraparound and freezing](#db-postgres-mvcc/h-transaction-id-wraparound-and-freezing) · [Autovacuum: the caretaker's rota](#db-postgres-mvcc/h-autovacuum-the-caretaker-s-rota) · [Declarative partitioning](#db-postgres-scale/h-declarative-partitioning-one-logical-table-many-physical-ones)

### Q606. Random UUID keys, v7 and the creation-time leak

> **Scenario.** A clinic booking software uses random UUIDv4 keys on a 2 TB appointments table, and index inserts now cause most WAL and memory misses. On PostgreSQL 18, the team weighs `uuidv7()`, bigint identity or keeping v4. Security says v7 shows creation time in public URLs. What do you decide?

> **The idea:** Random keys scatter inserts across the whole index. Time-ordered keys keep inserts together, but they can reveal when a row was created.

#### Architectural answer

**1. Root cause / core challenge**

A UUID version 4 (v4) key is random. So each insert goes to a random leaf page (bottom page) of the primary key B-tree index. The same happens in every child table whose foreign key index holds `appointment_id`.

On a 2 TB table, those indexes are much bigger than shared buffers (the database's memory cache). So there are three costs:

- **Cache misses.** Almost every insert has to read a leaf page from disk.
- **Full-page images.** With `full_page_writes` on (the default), the first change to a page after each checkpoint writes the whole 8 KB page to WAL. Random inserts touch thousands of different pages in each checkpoint cycle. So most of the WAL is page copies, not row data.
- **Half-empty pages.** Leaf pages split in the middle and stay partly empty. PostgreSQL fills leaf pages up to the index fillfactor (90 by default) only when it grows the index at the right end, with new largest keys.

A key that is ordered by time puts each insert at the right end of the index. That gives one busy page, about one page image per checkpoint, and full leaf pages.

How to prove it:

- For each INSERT statement in `pg_stat_statements`: `shared_blks_read`, `wal_fpi` and `wal_bytes`.
- For the whole server in `pg_stat_wal`: `wal_fpi` compared with `wal_records`.
- `avg_leaf_density` (how full the leaf pages are) from `pgstatindex`. The pgstattuple extension is supported on flexible server.

The security point is correct but small. PostgreSQL 18's `uuidv7()` contains a Unix time stamp in milliseconds. `uuid_extract_timestamp()` can read it back.

So a public appointment URL would show when the booking was made. With many links, it would also show how fast bookings come in. The optional `shift` argument only moves the time by a fixed amount.

That only hides the time a little. It does not keep it secret.

**2. Production architectural fix**

Make two separate decisions: the key used for storage, and the ID shown to the public.

1. **New rows get v7 keys now.** Set the column default to `uuidv7()`, or create the values in the app. Since version 9.0, the Npgsql EF Core provider creates v7 GUID keys in the app by default. Nothing changes in the schema or the foreign keys. Old v4 rows stay as they are.
   - PostgreSQL compares `uuid` values byte by byte, so v7 values stay in order there. SQL Server behaves differently, as [Q578](#sa-m12/h-q578-random-guid-clustered-keys-bloat-a-4-tb-crm) shows.
   - The new v7 values form one growing band in the middle of the old v4 key range. Inserts become close together at once. But leaf pages in that band may split less neatly than at the right end, so watch `avg_leaf_density`.
2. **Stop showing the key.** Add a separate `public_ref` column that holds a random token, with a unique index. URLs and APIs use only this column.
   - This gives one random index, instead of a random primary key plus every child foreign key index.
   - Do not add it with `DEFAULT gen_random_uuid()` in one statement. A volatile default (a new value for each row) rewrites the whole 2 TB table. Add the column as nullable. Set the default for new rows. Fill old rows in batches. Then build the index `CONCURRENTLY`.
3. **Use bigint identity only where the migration is worth it.** An 8-byte identity number gives the smallest and fullest indexes. But changing a 2 TB parent table and all its children means a full expand and contract migration. Choose it for new services, not for this table.
4. **Safety checks.**
   - A schema check rejects new random UUID primary keys, and any key column in public URLs.
   - An ID never replaces an authorisation check, whatever version you choose.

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
| Keep v4 | No change | WAL, cache misses and half-empty pages grow with the table |
| v7 key plus random public token | New inserts are close together now, foreign keys do not change, nothing leaks | One extra 16-byte random index and a data fill |
| v7 key encrypted into a token at the edge | No extra column or index | You must manage the key. Changing the key breaks old links |
| Bigint identity plus public token | Smallest indexes | A migration of several weeks for the parent and its children |

#### Follow-up question and quick answer

> **Follow-up:** Mobile apps create appointments offline with .NET's `Guid.CreateVersion7()`. Do the inserts stay close together?
>
> **Quick answer:** Mostly yes. Npgsql sends the bytes in standard UUID order and PostgreSQL sorts them byte by byte, so the values stay in time order. Wrong device clocks and late syncs put some inserts back into older pages, which makes pages a little less full but keeps the WAL saving. Let the server create `public_ref`, so an app cannot choose one that is easy to guess.

> 🔗 **Go deeper:** [Unique IDs at scale, UUIDv7 included](#sd-interview-tier2/h-q33-how-would-you-generate-unique-ids-at-scale-compare-auto-increment-uuids-snowflake-and-uuidv7) · [The write-ahead log](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first) · [PostgreSQL indexing edges](#db-indexing/h-postgresql-same-ideas-different-edges)

### Q607. Reclaiming 1.1 TB of bloat on a 24x7 table

> **Scenario.** A UK retail bank's 24x7 card approval table is 1.6 TB. 1.1 TB of it is bloat (dead space) from a vacuum failure last quarter. Options are VACUUM FULL in a window, an online repack extension or a new partitioned table. Another is PostgreSQL 19's REPACK CONCURRENTLY, only in preview on flexible server. Which do you choose?

> **The idea:** Vacuum frees space inside a table but usually doesn't give it back. Getting it back means rewriting the table, so compare the locks and spare disk needed.

#### Architectural answer

**1. Root cause / core challenge**

Normal VACUUM has already turned the dead rows into free space. But that space stays inside the table's files. Only a rewrite copies the roughly 0.5 TB of live rows into new files and gives back the rest.

Every rewrite must handle three things: the lock, the disk space and the swap to the new files.

- **VACUUM FULL** holds an `ACCESS EXCLUSIVE` lock (it blocks everything) for the whole rewrite. A card approval system would have no reads and no writes for hours. So this option is out.
- **pg_repack** is supported on flexible server for PostgreSQL 18 (version 1.5.3).
  - It holds the strong lock only for a short time, at the start and at the swap. In between it takes `SHARE UPDATE EXCLUSIVE`, so inserts, updates and deletes (DML) continue.
  - It needs a primary key or a unique NOT NULL index. Triggers record the changes while it copies.
  - On flexible server, run it as `azure_pg_admin`.
- **PostgreSQL 19 status.** One point in the question needs a correction: PostgreSQL 19 has been released. The community released it on 19 November 2026.
  - Its new `REPACK` command replaces VACUUM FULL and CLUSTER. Those two still exist, so old scripts work.
  - Its `REPACK (CONCURRENTLY)` does most of the work under `SHARE UPDATE EXCLUSIVE`. It records changes with logical decoding (reading changes from WAL). It takes `ACCESS EXCLUSIVE` only for the final file swap.
  - On flexible server, PostgreSQL 19 is in **preview**, in 13 regions (December 2026).

Get proof before you choose. Measure table bloat and index bloat separately with `pgstattuple_approx` and `pgstatindex`. Also confirm that you fixed why vacuum failed. If not, the table will bloat again.

**2. Production architectural fix**

Choose **pg_repack now, partitioning next, REPACK later**.

1. **Rebuild indexes first.** If much of the bloat is in the indexes, `REINDEX INDEX CONCURRENTLY` gets it back. It needs no extension and no table rewrite.
2. **Practise pg_repack.** Restore a point-in-time copy to a new server and replay approval traffic against it. Measure the extra cost of the triggers on p99 delay, and how long the rewrite takes.
3. **Check the disk.** The pg_repack docs ask for free space of up to about twice the size of the table plus its indexes. The new copy holds only live rows, but the change log table grows during the run. Storage can only grow, never shrink. So an automatic storage increase now is permanent.
4. **Run it in the quietest hour.** Use `--wait-timeout` with `--no-kill-backend`. Then, if it cannot get its lock, it skips the step and does not cancel other sessions' queries. Stop schema changes (DDL) during the run, and alert on lock waits.
5. **Partition as the long-term fix.** Card approvals are time-ordered data that you keep for a fixed period.
   - Partition by approval date. Then removing old data means detaching or dropping a partition, not a large DELETE.
   - Each partition is vacuumed on its own, so the next vacuum failure affects less data.
   - Costs: the primary key must include the date. Queries with no date filter read every partition ([Q591](#sa-m12/h-q591-date-partitioning-that-slowed-customer-queries)).
   - Move with logical replication to a **new** server, where the receiving table is partitioned. This is also the only way to get back the oversized disk. Version 18 does not copy sequences (number generators), so set them when you switch over.
6. **REPACK (CONCURRENTLY) later.** Look again when 19 is GA (fully released) on flexible server and you have upgraded.
   - A major version upgrade in place requires you to remove read replicas first.
   - It refuses partitioned tables, so after step 5 you run it one partition at a time. It also fails if more than about 104 million rows change while it runs.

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
| VACUUM FULL | Simple and complete | Hours of full outage. Not possible for a 24x7 system |
| pg_repack | Works online, fully released today | Extra work from triggers, spare disk needed, two short exclusive locks |
| Partitioned rebuild on a new server | Vacuum work has a limit, old data is cheap to remove, smaller disk | A full project: key change, query changes, switch over |
| Wait for REPACK CONCURRENTLY | Built in, no triggers | Preview on Azure. A first (.0) release. Scans stay slow until then |

#### Follow-up question and quick answer

> **Follow-up:** New inserts reuse the free space anyway. Why rewrite at all?
>
> **Quick answer:** It is true that the free space map (the list of pages with room) gives those pages to new inserts. Will a few weeks of new data fill the 1.1 TB again (illustrative)? If so, rebuild the indexes and wait. If not, every full table scan, backup and new replica keeps paying for 1.6 TB. Also, reused pages spread new rows across the old file, which makes date range scans slower.

> 🔗 **Go deeper:** [VACUUM FULL vs pg_repack vs REPACK](#db-postgres-mvcc/h-vacuum-full-vs-pgrepack-vs-repack-concurrently) · [Declarative partitioning](#db-postgres-scale/h-declarative-partitioning-one-logical-table-many-physical-ones) · [Expand and contract](#db-schema-migrations/h-expand-and-contract-the-four-phases)

## Autovacuum, the vacuum horizon and transaction ID wraparound (Q608–Q616)

**Autovacuum** cleans up dead rows and stops transaction IDs running out. These cases show what slows it, blocks it or holds it back.

### Q608. Default autovacuum on a 1.8-billion-row table

> **Scenario.** An online shop's 1.8 billion row order lines table is vacuumed by autovacuum (automatic clean-up) about once a week. Each run takes 30 hours, and scans slow three times. All autovacuum settings are default. What is wrong with the trigger points and speed limits for this size, and how do you tune per table?

> **The idea:** Autovacuum starts when dead rows pass a share of the table size. On a huge table that share is a huge number, so set limits per table.

#### Architectural answer

**1. Root cause / core challenge**

The default settings are percentages of the table size. That works for small tables and fails for big ones. There are two separate questions: when does autovacuum start, and how fast does it go?

**When to start.** A table is ready for vacuum when its dead rows pass this number: `autovacuum_vacuum_threshold` (50) plus `autovacuum_vacuum_scale_factor` (0.2) times the row count.

- Here that is 50 + 0.2 × 1.8 billion = **360 million** dead rows.
- With about 50 million updated or deleted rows a day (illustrative), that is one run a week.
- PostgreSQL 18 adds `autovacuum_vacuum_max_threshold`. Its default is 100 million, and it sets an upper limit for the trigger. On 18 that means a run every two days. That is better, but still much too late.

Analyze (updating query statistics) is also late. It waits until 10% of the table has changed, about 180 million rows. In between, the query planner (the part that chooses how to run a query) uses old statistics.

**How fast it goes.** Vacuum spends a budget of `vacuum_cost_limit` (200 points). Then it sleeps for `autovacuum_vacuum_cost_delay` (2 ms). All running workers share that budget.

- Each changed page costs 20 points. So when vacuum is removing dead rows, it handles about 10 pages per 2 ms. That is roughly 40 MB/s for all workers together.
- The list of dead rows is kept in memory set by `autovacuum_work_mem`, or by `maintenance_work_mem` if that is not set. Each time the list is full, vacuum must scan **every index** once.
- Before PostgreSQL 17, the list had a limit of 1 GB. That holds about 179 million row IDs of six bytes each. So 360 million dead rows meant at least two full passes over every index.
- PostgreSQL 17 stores the list in much less space, and removed the 1 GB limit.

So 30 hours is expected: a small budget, several index passes, and disk capacity shared with live traffic. During this time you get the three times slower scans from:

- the dead rows;
- old visibility map bits, so index-only scans must read the table;
- old statistics.

How to prove it:

- `pg_stat_user_tables`: `n_dead_tup`, `last_autovacuum`, and on 18 `total_autovacuum_time`.
- `pg_stat_progress_vacuum`: `index_vacuum_count` above 1 shows repeated index passes.
- The output of `log_autovacuum_min_duration`.
- On 18, `track_cost_delay_timing` shows how long vacuum was sleeping. Check that your server offers it.

**2. Production architectural fix**

1. **First check the horizon.** If `n_dead_tup` stays high after a run, something is holding the xmin horizon back. Tuning will not help until you release it ([Q610](#sa-m13/h-q610-weekend-bloat-triage-when-nothing-seemed-to-run)).
2. **Catch up once by hand.** In a quiet hour, run `VACUUM (VERBOSE, PARALLEL 4)` with `vacuum_cost_delay = 0` for that session, then `ANALYZE`. Before you remove the speed limit, check the spare capacity in the Disk IOPS Consumed Percentage metric.
3. **Set triggers for this table, not for the whole server.** Set the scale factor to 0 and use a fixed threshold of about 0.25–0.5% of the rows (illustrative). Then runs are small and frequent.
4. **Give this table its own budget.** A table with its own cost limit or delay does not share the common budget. So its worker keeps the full amount. Do this for one or two critical tables, not fifty.
5. **Memory.** Raise `autovacuum_work_mem`. Learn suggests about 50 MB of `maintenance_work_mem` for each GB of RAM, up to 2 GB on flexible server. It warns that too much can cause out-of-memory errors. On 17 or later, one pass is usually enough.
6. **Partition by order date.** Each month's partition is vacuumed on its own. Closed months are frozen once and then left alone. PostgreSQL 18's eager freezing (freezing earlier, during normal vacuum) makes this cheaper.
7. **Safety checks.** For the top tables, alert on the share of dead rows and the time since the last autovacuum. Turn on `metrics.autovacuum_diagnostics`. Keep `log_autovacuum_min_duration` at a few seconds.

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

- **Frequent small runs** add a steady load on the disk, but avoid 30-hour runs. Most pages are skipped once the visibility map is up to date.
- **A private cost budget** makes this table faster but can leave other tables waiting. Raise `autovacuum_max_workers` and the global limit together. (On 18 you can change workers without a restart, up to `autovacuum_worker_slots`.)
- **Removing the speed limit** competes with the evening peak. On Premium SSD v2 storage you can raise IOPS for a short time instead.
- **Partitioning** is the long-term fix. But it is a migration, and it changes how queries must be written.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the global scale factor to 0.01 and finish there?
>
> **Quick answer:** It changes every table. A table with 1,000 rows would then be vacuumed after about 60 changes, all day long, and each worker's share of the budget would be smaller. Global settings are for the many normal tables. The few very large tables get their own thresholds and budgets.

> 🔗 **Go deeper:** [Autovacuum, the caretaker's rota](#db-postgres-mvcc/h-autovacuum-the-caretaker-s-rota) · [Per-table autovacuum and fillfactor](#db-postgres-mvcc/h-5-per-table-autovacuum-and-fillfactor) · [Vacuum knobs cheat sheet](#db-cheatsheet/h-postgresql-vacuum-knobs)

### Q609. Autovacuum starvation across 600,000 tenant tables

> **Scenario.** An HR software company gives each of 4,000 customers its own schema, about 600,000 tables in one database. Small busy tables now go weeks without a vacuum and hold 50x bloat, though autovacuum workers are always busy. Why can autovacuum not keep up? Is the fix tuning, merging or a different customer separation model?

> **The idea:** Autovacuum has only a few workers that go through a list of tables. With hundreds of thousands of tables, small busy ones wait too long.

#### Architectural answer

**1. Root cause / core challenge**

Autovacuum was designed for a few hundred tables in one database, not 600,000. This is what a worker (one vacuum process) does:

1. It starts in the database every `autovacuum_naptime` (60 s). There are up to `autovacuum_max_workers` of them (3 by default).
2. It builds a list of every table that needs vacuum or analyze.
3. Up to PostgreSQL 18, it then works through that list **in `pg_class` order** (the order of the system catalogue, the list of all tables). It does not go by urgency. PostgreSQL 19 adds a scoring system to put urgent tables first.

At this size, three problems add up:

- **Going through the list takes very long.** There are 600,000 tables, plus their TOAST tables (large value storage). A worker spends hours visiting them in catalogue order. Take a 2,000-row table that needs a vacuum every few minutes. It waits until a worker reaches it again. Its threshold is only 50 + 0.2 × rows, so it passes that many times while it waits. That is the 50x bloat (wasted space).
- **Busy workers do not always do useful work.** The Postgres docs warn that large tables can keep every worker busy for a long time. Also, each of the 600,000 tables needs an anti-wraparound freeze each time its age passes `autovacuum_freeze_max_age` (200 million XIDs, or transaction IDs). This is true even if nobody uses the table. Tenants (customers) who joined together become due together.
- **One shared budget.** All workers share the default cost limit of 200.

There are other costs too:

- The catalogue tables themselves bloat.
- The table cache of each database connection process (backend) grows with every table it uses.
- Each schema migration runs 4,000 times.

PostgreSQL 15 moved statistics into shared memory. That removed the old cost of a statistics file for each table, but not the time to go through the list.

How to prove it:

- Compare `last_autovacuum` with `n_dead_tup` across tables in `pg_stat_user_tables`.
- See what the workers are doing now: `pg_stat_activity` where `backend_type = 'autovacuum worker'`. It shows "to prevent wraparound" for freeze runs. Also use `pg_stat_progress_vacuum`.
- Count tables vacuumed per hour. Set `log_autovacuum_min_duration = 0` for a short time and read the autovacuum logs.

**2. Production architectural fix**

1. **Vacuum the busy tables on a schedule.** pg_cron (a job scheduler inside the database) is supported (1.6 on 18). A job every few minutes vacuums the tables with the most dead rows. A VACUUM on a small table takes milliseconds. This is a temporary support, not a fix.
2. **Tune, within limits.** On 18, you can change `autovacuum_max_workers` without a restart, up to `autovacuum_worker_slots` (16 by default; changing it needs a restart).
   - Raise the workers to 6–8 (illustrative) **and** raise `autovacuum_vacuum_cost_limit` by the same ratio. Learn warns that more workers alone only makes each one slower.
   - Give the few large customer tables their own triggers. Then they are vacuumed early and quickly, and do not hold workers for long.
   - Watch memory: each worker can use `autovacuum_work_mem`.
3. **Change the way you separate customers. That is the real fix.**
   - Move the many small customers into shared tables. Put `tenant_id` first in every key and index. Add row-level security (the database filters rows) as a second protection behind the app filters ([Q476](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers)).
   - About 150 well-tuned tables replace 600,000. Partition them if they grow large.
   - Large or regulated customers keep their own schema, database or server. The result is mixed: shared by default, separate when the contract needs it.
4. **Or spread the schemas.** Run several servers as deployment stamps (identical copies) of a few hundred schemas each. Or use Elastic clusters (based on Citus) with schema-based sharding. That puts each customer schema on one node, so each node's autovacuum does a share of the work.
5. **Plan for 19, but do not wait for it.** Its scoring would put the urgent tables first. Check the scores in `pg_stat_autovacuum_scores` once 19 is GA (fully released) on flexible server.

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
| pg_cron vacuum of busy tables | Relief today | Treats only the signs of the problem. One more job to look after |
| More workers and budget | Some more work done | Uses memory and disk capacity. Does not fix the catalogue order |
| Shared tables with tenant ID and RLS | Autovacuum works as designed. One migration per release | You must design out the risk of one customer seeing another's data. Customers can slow each other |
| Stamps or schema-based sharding | Keeps each schema separate | More servers to run and upgrade |

#### Follow-up question and quick answer

> **Follow-up:** Why not one database for each customer instead?
>
> **Quick answer:** The launcher tries to start a worker in every database in each naptime. So 4,000 databases mean one start every 15 ms, with only three to sixteen workers. Most databases would still wait. Connection pools also split into one per database ([Q461](#sa-m10/h-q461-per-tenant-connection-strings-fragment-the-pool)), and Azure metrics per database stop at 30–50 databases.

> 🔗 **Go deeper:** [Database per service vs schema vs shared](#services-data/h-database-per-service-vs-schema-per-service-vs-shared-database) · [Elastic clusters](#db-postgres-scale/h-elastic-clusters-when-one-server-isn-t-enough) · [Autovacuum, the caretaker's rota](#db-postgres-mvcc/h-autovacuum-the-caretaker-s-rota)

### Q610. Weekend bloat triage when nothing seemed to run

> **Scenario.** On Monday, every query at a specialist insurer runs four times slower, and tables grew 300 GB since Friday. Autovacuum ran all weekend but removed almost nothing, and no batch job or long query ran. Explain how you find the cause in minutes, and the safety rules that stop it happening again.

> **The idea:** Vacuum can't remove a row version that someone might still need. One old **snapshot**, or view of the data, can hold back clean-up everywhere.

#### Architectural answer

**1. Root cause / core challenge**

"Autovacuum ran but removed nothing" means the **xmin horizon** is stuck. (The horizon is the oldest snapshot, or view of the data, that anyone still holds.) VACUUM cannot remove a row version that some snapshot might still need. So the oldest snapshot sets the limit for the whole server.

Autovacuum keeps starting because the thresholds are passed. It reads the table, finds that the dead rows cannot be removed yet, and stops. This uses disk capacity all weekend while the tables grow.

"No long query" rules out only one kind of horizon holder. The others do not look like queries at all:

- **A session idle in transaction.** A reporting tool (BI), a psql window or a lost pooled connection ran `BEGIN` on Friday and never committed. It shows as `idle in transaction`, with no query running.
- **A physical replication slot.** With `hot_standby_feedback` on, its `xmin` comes from the oldest snapshot on a replica. So one open session on the replica holds back the primary (main server). Read replicas on flexible server use replication slots by default.
- **An orphaned prepared transaction** from two-phase commit (prepare first, then commit). Orphaned means nobody will finish it. It survives restarts. It can only happen if `max_prepared_transactions` is above 0.
- **A logical slot**, such as a stopped CDC (change data capture) connector. This one can mislead you. Its `catalog_xmin` only holds back the clean-up of **system catalogue** tables. But it keeps WAL (change log) until storage is full. It fills the disk, but it does not bloat user tables. So do not stop your search there.

The four times slower queries have the same cause. Dead versions, bloated indexes and missing bits in the visibility map make every query read more pages.

**2. Production architectural fix**

Triage (first checks), in the first 10 minutes:

1. **Confirm the horizon.** Run `VACUUM (VERBOSE)` on one bloated table. It reports rows that are "dead but not yet removable", and a removal limit that has not moved since Friday. The Oldest xmin Age metric (`oldest_backend_xmin_age`) shows the same for backends. It needs `metrics.collector_database_activity`.
2. **Run one query across all four holders** (below). Sort by age. The oldest one is the problem.
3. **Release it.**
   - Stop the idle session after a quick check with its owner.
   - Drop a dead slot with `pg_drop_replication_slot`. A live replica that used it would then need to be rebuilt.
   - Cancel the replica session, or turn feedback off.
   - Finish the prepared transaction with `COMMIT PREPARED` or `ROLLBACK PREPARED`. First ask the transaction coordinator (the service that runs the two-phase commit) which result it recorded.
4. **Catch up.** Run a manual `VACUUM (PARALLEL n)` and `ANALYZE` on the worst tables. Set the session's cost delay to 0 if IOPS allow. The 300 GB becomes free space that can be reused. Rewrite the table only if it will not be reused ([Q607](#sa-m13/h-q607-reclaiming-1-1-tb-of-bloat-on-a-24x7-table)).

Safety rules:

- **Timeouts for each role.** Set `idle_in_transaction_session_timeout` (5–15 min, illustrative), `transaction_timeout` (17 and later) and `statement_timeout` on application and reporting roles.
- **Slots.** `idle_replication_slot_timeout` (PostgreSQL 18, changeable on flexible server without a restart) cancels slots that stay idle too long. `max_slot_wal_keep_size` is read-only at -1 on flexible server. So alert on Transaction Log Storage Used instead.
- **Prepared transactions.** Keep `max_prepared_transactions = 0` unless you use two-phase commit.
- **Alerts.** Alert on Oldest xmin Age and Maximum Used Transaction IDs. (A stuck horizon also stops freezing.) A pg_cron job records the ages of slots and prepared transactions. In your runbooks, use the portal's troubleshooting guide "Autovacuum blockers and wraparound".
- **Code.** Every Npgsql transaction is inside a `using` block.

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

- **Idle timeouts** end sessions that a person or a tool left open. Set them for each role, so maintenance jobs can still run for a long time.
- **Slot timeouts** protect the primary. But they cancel a CDC slot when the reader is down for a long time. Then the connector must copy the data again.
- **Feedback off on replicas** protects the primary. But queries on the replica get cancelled again.

#### Follow-up question and quick answer

> **Follow-up:** Would `idle_replication_slot_timeout` alone have prevented this weekend?
>
> **Quick answer:** Only if the holder was an idle slot. An active replica sending back an old snapshot, a session idle in transaction or a prepared transaction would get past it. Set it longer than the longest reader outage you accept, and alert well before it acts.

> 🔗 **Go deeper:** [The xmin horizon](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) · [One query, four suspects](#db-postgres-mvcc/h-1-who-is-holding-the-horizon-one-query-four-suspects) · [KQL for autovacuum and wraparound](#db-postgres-mvcc/h-7-kql-autovacuum-and-wraparound-in-log-analytics)

### Q611. Hot standby feedback bloats the primary

> **Scenario.** A media streaming company's analysts had hour-long queries on a read replica cancelled with a conflict with recovery error, so the team turned on `hot_standby_feedback`. A month later, the main database's busiest tables are five times bloated. What did this change do to the main database, and how do you run long reports without either problem?

> **The idea:** A long query on a replica needs old rows. Telling the primary to keep them stops cancellations, but causes bloat there.

#### Architectural answer

**1. Root cause / core challenge**

The first cancellations were snapshot conflicts:

- Vacuum on the primary removes dead rows.
- The replica replays that clean-up.
- But a four-hour query on the replica can still see those rows.

The replica waits up to `max_standby_streaming_delay` before it cancels the query. The PostgreSQL default is 30 seconds, and flexible server uses the same 30000 ms.

`hot_standby_feedback` stops this. The replica sends its oldest xmin (oldest needed transaction) to the primary. The PostgreSQL docs say it "prevents VACUUM from removing recently-dead rows". They warn that it "can cause database bloat on the primary".

So every report query on the replica now counts as an open transaction on the primary. Analysts run these queries one after another. So the primary's vacuum horizon is always hours behind.

On the busiest tables, every update in those hours leaves a dead version. Vacuum and HOT pruning (clean-up inside one page) are not allowed to remove it. Autovacuum runs, finds little to remove, and the files grow.

When the horizon moves forward, the space can be reused. But the files never get smaller. That is why they are five times the size.

```mermaid
flowchart LR
    Q["Four-hour query<br/>on the read replica"] --> F["hot standby feedback<br/>reports replica xmin"]
    F --> P["Primary vacuum horizon<br/>held hours back"]
    P --> D["Dead rows on busy tables<br/>not removable"]
    D --> B["Files grow:<br/>five times bloat"]
```

How to prove it:

- On the primary, the docs say `pg_stat_replication.backend_xmin` is the standby's horizon "reported by hot_standby_feedback". Flexible server replicas stream through replication slots. So also check `pg_replication_slots.xmin`. Its age follows the longest query on the replica.
- `VACUUM (VERBOSE)` on a busy table reports dead row versions that cannot be removed yet.

**2. Production architectural fix**

1. **Stop the damage today.** Turn `hot_standby_feedback` off on the replica. You can change this on flexible server without a restart. `backend_xmin` clears, and autovacuum starts to free space. Vacuum will not give the space back to the disk. Plan an online repack or a rebuild.
2. **Give each replica one job.** Learn says replica settings can differ from the primary's. The exceptions are five shared memory settings, such as `max_connections`. These must be equal or higher on the replica.
   - *Operational replica:* this is the one that can be promoted (become primary) behind the virtual endpoint. Keep feedback off and the 30-second delay, and set a short `statement_timeout`.
   - *Report replica:* keep feedback off here too. But raise `max_standby_streaming_delay` to several hours, or −1 to wait without limit. Replay then pauses while a conflicting query runs. So this replica falls behind and catches up later. Show the **Read Replica Lag** metric on the dashboards, so analysts know how fresh the data is. Never promote this one.
   - Do not connect the report replica behind another replica that has feedback on. The docs say feedback is passed up the chain until it reaches the primary.
3. **Move the longest work away from Postgres.** Fabric mirroring from flexible server is GA (fully released) for General Purpose and Memory Optimized servers. It copies tables into OneLake (Fabric's storage) as Delta tables, so hours-long scans run there. It uses logical decoding (reading changes from WAL). Learn warns that long transactions hold WAL on the source, so watch **Transaction Log Storage Used**. For reports that repeat, calculate summary tables in advance, so no query needs four hours.
4. **Safety checks.** Alert on the age of slot `xmin` on the primary. Make "feedback on" a change that must be reviewed, and require a replica `statement_timeout` with it.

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
| Feedback off, long delay on a replica only for reports | Primary is not affected, queries finish | The replica can be hours old. You pay for an extra server |
| Fabric mirroring | Large scans leave Postgres completely | Logical decoding load, risk of WAL building up, a new platform |
| Feedback on plus replica `statement_timeout` | Bloat has a time limit | The analysts' longest queries still get cancelled |

#### Follow-up question and quick answer

> **Follow-up:** Can you not keep feedback on and just limit replica queries to 30 minutes?
>
> **Quick answer:** Yes. That is a fair middle choice for medium-sized reports, because the primary's horizon can then be about 30 minutes behind at most. Bloat on busy tables is then limited to 30 minutes of updates, not hours. But it does not serve the four-hour queries. Those still need the delayed report replica or Fabric.

> 🔗 **Go deeper:** [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) · [Read replicas: take the reading elsewhere](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere) · [The Azure SQL version: an open reporting transaction](#sa-m12/h-q589-open-reporting-transaction-grows-the-version-store)

### Q612. Orphaned prepared transactions hold back wraparound

> **Scenario.** A payments clearing company's ledger on flexible server warns about transaction ID wraparound (the ID counter running out). Autovacuum looks healthy, and no session is older than ten minutes. The app commits with two-phase commit through a coordinator. Explain how you investigate and recover safely, and name the alert that should have fired weeks earlier.

> **The idea:** A **prepared transaction** stays open until someone commits or rolls it back, even with no session. It can silently hold back clean-up.

#### Architectural answer

**1. Root cause / core challenge**

After `PREPARE TRANSACTION`, a transaction belongs to no session. The docs say it is "no longer associated with the current session". Its state is saved on disk, and it "continues to hold whatever locks it held". It survives disconnects, failovers and restarts until someone runs COMMIT PREPARED or ROLLBACK PREPARED.

Two-phase commit has a coordinator (a service that tells each part to prepare, then commit). Sometimes the coordinator crashes, loses its log or times out between phase one and phase two. Then the branch (this database's part) is orphaned: prepared, and never finished.

It keeps its XID (transaction ID), so vacuum cannot freeze anything newer than it. Autovacuum does run, so it looks "healthy". But `relfrozenxid` (the oldest unfrozen ID) on every table stops moving.

`age(datfrozenxid)` rises towards the warning point. The docs warn that leaving transactions prepared "could cause the database to shut down to prevent transaction ID wraparound".

The team was misled by "no session older than ten minutes". `pg_stat_activity` lists backends (connection processes), and a prepared transaction has no backend.

How to prove it:

- `pg_prepared_xacts` shows each `gid` (global ID), `owner`, `database`, the `prepared` time and the XID. The PostgreSQL steps for wraparound recovery, and Learn's autovacuum troubleshooting guide, both check this first.
- `age(transaction)` of the oldest entry is close to `age(datfrozenxid)`.
- In `pg_locks`, the orphan's locks show no `pid` (process ID).

**2. Production architectural fix**

1. **Do not restart, and do not guess.** A restart changes nothing, because prepared transactions survive it. Suppose the coordinator recorded a branch as committed and you roll it back. Then the ledger would not match the other side.
2. **Finish each `gid` using the coordinator's decision log.**
   - A commit decision is recorded: run COMMIT PREPARED.
   - No decision is recorded: the usual rule is "assume abort", so run ROLLBACK PREPARED.
   - The coordinator log is lost: compare with the other side's state before you decide.
   - Connect to the database named in `pg_prepared_xacts`, as the role that owns the transaction. The docs allow only the original user or a superuser, and the flexible server admin is not a superuser.
3. **Let vacuum catch up.** Run normal VACUUM first on the tables with the oldest `relfrozenxid`. Watch `age(datfrozenxid)` fall.
4. **Fix the coordinator.** When it starts, it must read `pg_prepared_xacts` and finish every unfinished branch. Give phase two a time limit, and alert when it is missed.
5. **The alerts that should have fired weeks ago:**
   - The **Maximum Used Transaction IDs** metric, which is on by default. Set a threshold far below the danger level (illustrative: 500 million).
   - A monitoring query that alerts when any prepared transaction is older than a few minutes.
   - The Azure Advisor recommendation for transaction wraparound. Learn says it starts at 1 billion. Send it to an alert.
   - The log category **PostgreSQL remaining transactions** (`PGSQLDbTransactionsStats`) reports XID age for each database.
   - Do not depend on the enhanced **Oldest xmin Age** metric. Learn describes it as the oldest *backend* xmin, so it may not count prepared transactions (check).
6. **Stop using 2PC (two-phase commit) if you can.** The docs say PREPARE TRANSACTION "is not intended for use in applications". Use a transactional outbox (a table of messages saved in the same transaction) with idempotent consumers (safe to run twice). Or use a saga (a chain of steps with undo actions). When 2PC is gone, set `max_prepared_transactions` back to 0. That is the flexible server default. It is a static setting, so it needs a restart. Replicas need a value equal to or higher than the primary's, so lower the primary first.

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

- **Keep 2PC with a coordinator that can recover.** You keep commits across systems that fully succeed or fully fail. But every coordinator outage still blocks vacuum and holds row locks until someone resolves it.
- **Outbox plus idempotent consumers.** Postgres has no unfinished state. The cost is that data becomes consistent later, and you need comparison jobs. A clearing company usually runs those anyway.
- **Saga.** Fits business processes with several steps. But you must design an undo action for every step.
- **Speed or safety.** Rolling back everything at once clears the alarm in minutes. But money may then move on one side only.

#### Follow-up question and quick answer

> **Follow-up:** The coordinator's log is gone. Can you tell from Postgres alone whether to commit?
>
> **Quick answer:** No. The prepared branch only knows its own half, and both results are valid for it. Find the other side's branch or record with the same global ID. If it committed, commit here. If it is missing or rolled back, roll back. Then write the comparison in the incident record.

> 🔗 **Go deeper:** [Transaction ID wraparound and freezing](#db-postgres-mvcc/h-transaction-id-wraparound-and-freezing) · [Who is holding the horizon? One query, four suspects](#db-postgres-mvcc/h-1-who-is-holding-the-horizon-one-query-four-suspects) · [Two-phase commit across Azure SQL and Cosmos DB](#sa-m05/h-q204-two-phase-commit-across-azure-sql-and-cosmos-db)

### Q613. Wraparound vacuum blocks a release ALTER TABLE

> **Scenario.** On a big sales day, an airline's release runs a quick ALTER TABLE on the 6 TB bookings table. It hangs, and within 40 seconds every booking query queues behind it. An autovacuum "to prevent wraparound" has been running on that table since 09:00. Why did it not give way, and how do you plan freezing around releases?

> **The idea:** An anti-wraparound vacuum doesn't step aside for other locks. A waiting `ALTER TABLE` then makes every later query queue behind it.

#### Architectural answer

**1. Root cause / core challenge**

Three documented behaviours work together.

1. **The vacuum's lock.** VACUUM holds a SHARE UPDATE EXCLUSIVE lock on the table. Normally, the docs say, a lock request that conflicts "will interrupt the autovacuum". Learn adds that this happens after `deadlock_timeout`. But when the autovacuum runs to prevent wraparound, "the autovacuum is not automatically interrupted". It is the system's last protection against a shutdown from running out of XIDs (transaction IDs). So it does not stop for a release.
2. **The ALTER's lock.** Most forms of ALTER TABLE need ACCESS EXCLUSIVE. It conflicts with every other lock mode, including the ACCESS SHARE lock of a simple SELECT. Even an ADD COLUMN that only changes metadata must wait behind the vacuum.
3. **The lock queue.** A new request that conflicts with a request already *waiting* goes behind it in the queue. So every booking SELECT and INSERT waits behind the waiting ALTER. The vacuum alone would block none of them. In 40 seconds the application's connection pools are full.

Why on a busy day? XID use triggers the vacuum, not the date. So a table passes `autovacuum_freeze_max_age` (default 200 million) fastest on your busiest days. At default cost limits, Learn's maths gives about 8 MB/s for pages read from disk. So one pass over 6 TB takes hours.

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
- `pg_blocking_pids()` shows the ALTER waiting for the vacuum, and every query waiting for the ALTER.

**2. Production architectural fix**

1. **Now: cancel the ALTER, not the vacuum.** `pg_cancel_backend(<alter pid>)` empties the queue at once. Learn warns that an anti-wraparound worker that you stop can start again immediately. Then you would lose hours of scanning on 6 TB.
2. **Help the vacuum finish.** Compare `age(relfrozenxid)` with `vacuum_failsafe_age`, which is 1.6 billion by default. Above that, vacuum stops its cost delay and skips index clean-up.
   - You can raise `autovacuum_vacuum_cost_limit` for the server without a restart. The PostgreSQL 16 release notes say running workers now pick up delay changes at each block. But Learn's tuning page still says existing workers must be restarted. So watch the progress view to see which is true.
   - Do not use `ALTER TABLE ... SET (autovacuum_...)`: that lock also conflicts with the vacuum.
3. **Make schema changes (DDL) polite.** Every migration runs with `lock_timeout` set to a few seconds, and retries with a growing wait. A failed attempt costs a few seconds of waiting, not an outage.
4. **Add a release check.** The pipeline refuses DDL on a table that is being vacuumed, or whose XID age is above about 75% of `autovacuum_freeze_max_age` (illustrative).
5. **Plan the freezing yourself.**
   - Use pg_cron to run `VACUUM (FREEZE)` on bookings at night, and always in the week before a known busy day. The age then stays far below the trigger, and wraparound mode never starts during business hours.
   - A manual VACUUM is not cancelled automatically either. So keep it out of release windows.
   - Normal vacuums help between these runs. PostgreSQL 16 freezes pages when it has a good chance. Version 18 adds eager scanning (`vacuum_max_eager_freeze_failure_rate`). Both make the later aggressive (full) pass smaller.
6. **Make each freeze smaller.** Partition bookings by date, so old partitions stay fully frozen. DDL on the parent table still locks every partition.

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
| Cancel the ALTER | Recovery at once. Vacuum keeps its progress | The release waits until the vacuum ends |
| Stop the vacuum | The schema change can go through | The worker may start again at once. Wraparound risk grows |
| Planned freeze each night | Wraparound mode never happens at busy times | Disk load at night. It must be kept away from release windows |

#### Follow-up question and quick answer

> **Follow-up:** Why not set `autovacuum_freeze_max_age` for this table, to move the trigger past the busy season?
>
> **Quick answer:** You cannot. The docs say the setting for one table can only *reduce* the value, and the value for the whole server needs a restart. But lowering it for one table is useful: the trigger then fires earlier and more predictably, ideally after your own planned freeze has already done the work.

> 🔗 **Go deeper:** [The lock queue, step by step](#db-schema-migrations/h-the-lock-queue-step-by-step) · [Lock-timeout DDL with retries](#db-schema-migrations/h-5-postgresql-lock-timeout-ddl-with-retries-and-the-two-step-constraint) · [Release, freeze and shrink](#db-postgres-mvcc/h-4-release-freeze-and-shrink)

### Q614. Foreign key and FOR SHARE locks flood MultiXacts

> **Scenario.** A card company inserts 5,000 transactions a second, each linked by foreign key to one of a few hundred merchant rows. Its fraud service also uses `SELECT ... FOR SHARE` on those merchants. Logs now warn about MultiXact wraparound, and `pg_multixact` grows daily. What creates MultiXacts (shared row locks), and how do you reduce the pressure?

> **The idea:** When several transactions lock the same row, PostgreSQL needs a **MultiXact** ID to list them. Many inserts sharing a few parent rows create them quickly.

#### Architectural answer

**1. Root cause / core challenge**

A row's header has room for the XID (transaction ID) of only one locker. The docs say that when "more than one transaction concurrently" locks a row, PostgreSQL stores a MultiXact ID there instead. (A MultiXact is an ID for a group of lockers.) It keeps the list of members in `pg_multixact`.

Two kinds of locker share the merchant rows:

- **Foreign key checks.** Since version 9.3, the release notes say, "foreign key checks use the new KEY SHARE lock mode". Every insert puts a short KEY SHARE lock on its merchant row.
- **The fraud service.** It takes a FOR SHARE lock on the same rows, often while it calls a model.

There are 5,000 inserts a second across about 300 merchants. So each merchant gets roughly 17 lockers a second. Illustrative: if the fraud lock lasts 200 ms, almost every insert overlaps another locker.

The source code treats a MultiXact as something that never changes. So each new locker creates a *new* MultiXact that lists all current members. So the member storage grows much faster than the number of IDs.

This causes two kinds of pressure:

1. **MultiXact age.** A table gets an aggressive (full) vacuum when its `relminmxid` age passes `autovacuum_multixact_freeze_max_age` (default 400 million). That includes the huge transactions table, though it holds almost no MultiXacts. Only an aggressive scan can move its `relminmxid` forward. So fast use of MultiXacts means frequent full freeze passes on your biggest table.
2. **Member space.** On PostgreSQL 18, when member storage is above about 10 GB, aggressive vacuums run more often on every table. The docs put member wraparound at about 20 GB. Warnings start 40 million MultiXacts before ID wraparound. With 3 million left, new MultiXacts are refused. Then only writes that need one fail. Here, that means inserts whose merchant row is already locked.

How to prove it:

- `mxid_age(datminmxid)` for each database, and `mxid_age(relminmxid)` for each table.
- The log category **PostgreSQL remaining transactions** reports MultiXact age.
- The fraud service's FOR SHARE statements in Query Store (the saved query history).

**2. Production architectural fix**

1. **Reduce the pressure today.** Vacuum the tiny merchants table very often. Set its MultiXact freeze minimum to 0, so each vacuum replaces old MultiXacts. Then make sure the big table's waiting aggressive vacuum can finish. Check the cost limits, and check that nothing holds the horizon.
2. **Remove FOR SHARE.** Ask what the fraud service really needs.
   - A consistent read of the merchant's risk settings: a simple SELECT under MVCC gives that, with no row lock.
   - Protection from a change at the same time: use an optimistic version check (compare a version number) when you make the decision.
   - FOR KEY SHARE is weaker, but it still creates MultiXacts. So it is not the fix.
3. **Reduce the overlap.**
   - Keep insert transactions short, with no remote calls inside.
   - Group the inserts of one merchant into one transaction. A transaction locks each merchant only once, however many rows it inserts.
4. **Think about moving the check.** Merchants are reference data. The business only marks them as deleted and never really deletes them. Dropping the foreign key on this busy path removes these lockers completely. The price is a check in the application and a nightly job that looks for orphan rows (rows with no parent). Use this as the last choice.
5. **Safety checks.**
   - Alert when `mxid_age(datminmxid)` is above about half of `autovacuum_multixact_freeze_max_age` (illustrative).
   - Partition the transactions table, so old partitions stay frozen and aggressive scans read only recent ones.
   - PostgreSQL 19 adds `pg_get_multixact_stats()`, and its docs say member storage "cannot wrap around". On flexible server, 19 is still in preview. So do not move a card payment processor onto it for this.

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

| Change | Relief | Cost |
|---|---|---|
| Drop FOR SHARE, use MVCC or version checks | Removes the longest overlaps | Fraud logic must accept that data can change between the check and the action |
| Short or grouped insert transactions | Fewer lockers at the same time | Grouping adds delay, and one failure affects more rows |
| Drop the foreign key on the busy path | No KEY SHARE lockers at all | Data correctness moves to the application and nightly checks |
| Frequent vacuum of the merchants table | Cheap, works at once | Treats only the sign. MultiXacts are still used up |

#### Follow-up question and quick answer

> **Follow-up:** Why did the problem not appear when the merchants table had 300,000 rows?
>
> **Quick answer:** Lock overlap creates MultiXacts, not the number of inserts. With 300,000 parent rows, two inserts rarely lock the same merchant at the same time. With a few hundred busy rows, nearly every lock overlaps another. Busy parent rows are the warning sign in any design that inserts child rows very fast.

> 🔗 **Go deeper:** [PostgreSQL: versions in the table, locks in the row](#db-concurrency/h-postgresql-versions-in-the-table-locks-in-the-row) · [Wraparound watch: databases and the worst tables](#db-postgres-mvcc/h-2-wraparound-watch-databases-and-the-worst-tables)

### Q615. Temp tables on long-lived pooled connections

> **Scenario.** An education platform's report service creates temporary tables on pooled connections that live for weeks. Transaction ID age rises steadily past 1.2 billion, though every permanent table is frozen and no transaction is old. What holds the age back, why can autovacuum not help, and what do you change?

> **The idea:** Autovacuum can't touch temporary tables. A long-lived session that keeps one can hold back the whole database's transaction ID age.

#### Architectural answer

**1. Root cause / core challenge**

In the docs' words, a database's `datfrozenxid` is "the minimum of the per-table relfrozenxid values within the database". So it is set by the table that was frozen longest ago. That includes temporary tables.

The docs say clearly: "Temporary tables cannot be accessed by autovacuum". Only the session that owns them can vacuum or drop them.

The report code creates its temp tables once for each connection, with `IF NOT EXISTS`. On each run it empties them with DELETE. They are never dropped and never vacuumed.

So their `relfrozenxid` stays at the XID (transaction ID) from the day the connection opened. Permanent tables can be perfectly frozen, and `age(datfrozenxid)` still rises with the oldest connection.

The pool is the reason the connections live for weeks:

- Npgsql resets a returned connection with DISCARD ALL, which drops temp tables. The service had `No Reset On Close=true`, copied from a PgBouncer setup. Npgsql's docs require that setting behind PgBouncer in transaction mode.
- It also had `Connection Lifetime=0` (no limit). That was the default before Npgsql 9.0. Now it is 3600 seconds.

Once the age passes `autovacuum_freeze_max_age`, autovacuum keeps sending workers. They cannot touch the temp tables, so the age never falls.

Where this ends on PostgreSQL 18:

- Warnings start 40 million XIDs before wraparound, at about 2.1 billion. PostgreSQL 19's docs move that to 100 million.
- With 3 million left, the database refuses new XIDs.
- Learn says Azure Advisor's wraparound recommendation starts at 1 billion. So at 1.2 billion it should already be showing.

How to prove it: the query below lists temp tables by XID age. Their `pg_temp_N` schemas belong to live connections of the report role. You can see them in `pg_stat_activity` by `usename` and `application_name`.

**2. Production architectural fix**

1. **Release the age today.**
   - Replace the report service's connections. Do a rolling restart (one instance at a time), or end its idle sessions as that role. A session's temp tables are dropped when the session ends.
   - The next completed VACUUM in the database calculates `datfrozenxid` again. Confirm that `age(datfrozenxid)` falls to near the figure for the permanent tables.
2. **Fix the code: temp tables must not live longer than the piece of work.**
   - Create them with `ON COMMIT DROP` inside the report's transaction. PgBouncer's feature table lists these as safe even in transaction pooling. It marks plain temp tables as "Never" there.
   - Or drop them yourself in a `finally` block, or run `DISCARD TEMP` before you return the connection.
   - If a temp table must last across runs, give it a run ID and make it a normal or unlogged table. Autovacuum can see those.
3. **Fix the pool.**
   - Set `Connection Lifetime` yourself, for example to 3600 seconds, so no connection lives for weeks.
   - Set `No Reset On Close` only where a pooler in transaction mode really sits in front. On a direct port 5432 connection, keep the DISCARD ALL reset.
4. **Safety checks.**
   - For each database, alert when `age(datfrozenxid)` reaches about twice `autovacuum_freeze_max_age` (illustrative: 400 million). Also alert on any temp table older than about 100 million XIDs.
   - Chart the **Maximum Used Transaction IDs** metric, which is on by default.
   - Send Advisor recommendations to the on-call team.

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

- **`ON COMMIT DROP`.** The cleanest option. But each run pays the cost of create and drop, and at high rates the system catalogue tables change a lot.
- **Shorter connection lifetime.** It limits how old any state held by a session can get. The cost is a few more reconnects and TLS handshakes (secure setup) each hour.
- **Unlogged work tables.** Autovacuum can see them. But you must clean up by run ID and handle runs at the same time. They are also emptied after a crash.
- **`No Reset On Close=true`.** A small speed gain, but session state can leak to the next user. Use it only behind a pooler in transaction mode.

#### Follow-up question and quick answer

> **Follow-up:** Could the report session just run VACUUM FREEZE on its own temp tables each night?
>
> **Quick answer:** Yes, but only the session that owns them can do it, and it would move their `relfrozenxid` forward. But it treats only the sign, and every code path must remember to do it. Limiting temp tables to the transaction and limiting connection lifetime removes this whole kind of problem.

> 🔗 **Go deeper:** [Transaction pooling pitfalls: session state doesn't travel](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel) · [Wraparound watch: databases and the worst tables](#db-postgres-mvcc/h-2-wraparound-watch-databases-and-the-worst-tables) · [Pooled DbContext keeps the previous tenant](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant)

### Q616. Fleet early warning for wraparound

> **Scenario.** A government platform team runs 150 flexible servers for 60 product teams and had two wraparound scares this year. Design an early warning system. Which ages and blockers do you track (sessions, prepared transactions, slots, replicas)? Set the limits, who gets alerted, and what the guide lets on-call engineers stop.

> **The idea:** Wraparound risk builds over weeks, so warn early. Watch the age and also who is holding it back, and say who may stop them.

#### Architectural answer

**1. Root cause / core challenge**

A wraparound scare is never sudden. The age rises for weeks, because something holds the vacuum horizon or freezing is too slow. The team running these servers (the fleet) saw the sign (age) late. It did not watch the cause (who holds the horizon) at all. And nobody owned the decision to stop the holder.

The PostgreSQL 18 docs set the limits:

- Warnings when 40 million XIDs (transaction IDs) remain.
- New XIDs refused below 3 million.
- `autovacuum_freeze_max_age` is 200 million by default.
- `vacuum_failsafe_age` is 1.6 billion by default.

MultiXacts (IDs for groups of lockers) follow the same rules, with a 400 million freeze default.

The docs name the holders:

- old sessions (`age(backend_xmin)` in `pg_stat_activity`);
- prepared transactions (`pg_prepared_xacts`);
- replication slots (`age(xmin)`, `age(catalog_xmin)`).

Add to these standby feedback (`backend_xmin` in `pg_stat_replication`). Also add long-lived sessions that hold temporary tables, which autovacuum cannot touch. Prepared transactions and slots survive a restart. So "restart it" is not a valid runbook (operating guide).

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

1. **Collect the ages on every server.** "Maximum Used Transaction IDs" is a default metric.
   - Set `metrics.collector_database_activity` to ON (no restart needed) to get "Oldest xmin Age" and "Oldest Transaction".
   - Send the log category "PostgreSQL remaining transactions" to one Log Analytics workspace. `PGSQLDbTransactionsStats` gives the remaining XIDs and MultiXact IDs for each database every 30 minutes.
   - Enforce both with the IaC (infrastructure as code) module, a DeployIfNotExists policy for diagnostic settings, and a nightly check for drift (unwanted changes).
2. **Name the holder, not only the age.** A small collector runs this query on each server. It also collects the WAL (change log) kept by each slot and `mxid_age(datminmxid)`. It writes the worst holders to a custom table:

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

3. **Limits for alerts.** These are illustrative. Tune them for each server.

| Tier | Trigger | Who |
|---|---|---|
| Ticket | XID age over 400M, MXID age over 800M, or a holder over 1 hour | Owning team, in working hours |
| Page team | Age over 800M, a holder over 4 hours while age rises, or 14 days or less to 1.6B | Owning team on-call |
| Page platform | Age over 1.2B, or 3 days or less to the failsafe | Platform DBA (database administrator) on-call, incident opened |

   The speed of growth matters most: days left = (1.6B minus age) ÷ daily rise in "Maximum Used Transaction IDs".

4. **Send alerts to the owner.** Each server has `owner-team` and `oncall` tags. One KQL (query language) alert for the whole workspace joins on these tags to pick the action group. So 150 servers share one rule.
5. **Rights in the runbook.** Give `pg_signal_backend` (the right to stop sessions) to the on-call role, never rights like a superuser.
   - **On-call may stop these without asking:** sessions idle in transaction, and report or one-off queries above the page limit. Also sessions holding old temporary tables (ending the session drops them).
   - **These need the owning team:**
     - Prepared transactions. Commit or roll back only after the coordinator (the service running the two-phase commit) confirms the result.
     - Logical slots, because dropping one forces a CDC (change data capture) feed to copy all data again. A slot registered as disposable may be dropped at platform page level.
   - **Standby feedback:** cancel the replica's long queries, or turn `hot_standby_feedback` off there if its settings allow it (check the current docs).
   - **Forbidden:** VACUUM FULL, single-user mode and restarts. After the release, run a normal VACUUM on the tables with the oldest `relfrozenxid`, as the docs advise.
6. **Prevent it.**
   - Set `idle_in_transaction_session_timeout` for each role.
   - Keep `max_prepared_transactions` at 0, unless a team registers a need for two-phase commit.
   - Keep a list of slots, each with an owner.
   - Run a practice drill (game day) with each team every quarter.

**3. Key trade-offs**

- **Collector or metrics only.** Metrics show that the horizon is held, not who holds it. The collector needs a login on 150 servers. Use a managed identity.
- **Paging product teams first.** Owners know what is safe to stop. The cost is training 60 on-call groups. Escalation to the platform team is the backup.
- **Low limits** warn earlier but page more often. Rules based on the speed of growth reduce useless alerts on quiet servers.
- **Rights to stop sessions** make incidents shorter. But they can break a two-phase commit batch or a CDC feed, so those two need the owner.

#### Follow-up question and quick answer

> **Follow-up:** The age is 1.3 billion and falling slowly after you release the holder. Do you raise autovacuum workers on all servers?
>
> **Quick answer:** No. Run a manual VACUUM on the oldest tables of that server, and raise its autovacuum cost limit or table settings for that time. A change to all servers would change the disk load on 149 healthy servers to fix one.

> 🔗 **Go deeper:** [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) · [Wraparound watch: databases and the worst tables](#db-postgres-mvcc/h-2-wraparound-watch-databases-and-the-worst-tables) · [KQL: autovacuum and wraparound in Log Analytics](#db-postgres-mvcc/h-7-kql-autovacuum-and-wraparound-in-log-analytics)

## Connections, built-in PgBouncer and access control (Q617–Q625)

Every PostgreSQL connection is a separate server process. These cases cover pooling, sign-in and who can see which rows.

### Q617. Sizing client pools, PgBouncer and connection limit

> **Scenario.** A shop runs 60 AKS pods, each with an Npgsql pool of 50, against one flexible server. When it scales out on Black Friday, logins fail with connection slot errors, CPU is 35% and memory use climbs. You turn on the built-in PgBouncer on port 6432. How do you size client pools, PgBouncer pools and `max_connections` together?

> **The idea:** Each connection is a server process, so app pools multiply with every new pod. Size client pools, the pooler and the server limit as one system.

#### Architectural answer

**1. Root cause / core challenge**

The server ran out of connection slots, not out of work. Sixty pods, each with a pool of 50, can open 60 × 50 = 3,000 backends (server processes, one for each connection). Scale-out adds pods, and each new pod brings 50 more.

The question does not name the server size (SKU). Take an 8 vCore General Purpose server as an example. Learn gives it a default `max_connections` of 3,437.

After 15 reserved slots, 3,422 are for users. At 70 pods (70 × 50 = 3,500), logins fail with "sorry, too many clients already". The same happens during a rolling update with extra (surge) pods.

Each backend is a process with its own memory. So memory use rises even while most connections do nothing. CPU at 35% shows that the database needed only a few dozen of those connections at any moment.

Little's law (a simple queue rule) gives the real need: busy connections = requests per second × transaction time. For example, 4,000 transactions a second at 5 ms each keep about 20 connections busy.

How to prove it:

- "Active Connections" is close to the "Max Connections" metric.
- "Sessions By State" is mostly idle sessions.
- `pg_stat_activity`, grouped by `client_addr` and state, shows each pod holding 50 mostly idle backends.

**2. Production architectural fix**

1. **Move to PgBouncer (a connection pooler) without a restart.**
   - Set `pgbouncer.enabled` to true. No restart is needed. But it works only on General Purpose or Memory Optimized servers.
   - Point the application at port 6432 on the same host name. Learn recommends transaction mode (a server connection is lent for one transaction only). This is the built-in default of `pgbouncer.pool_mode`.
   - Turn on `metrics.pgbouncer_diagnostics`.
2. **Size the server side first, from the CPU.** Learn suggests starting carefully at 2–5 × vCores, so 16–40 for 8 vCores. The built-in `pgbouncer.default_pool_size` is 50 for each pair of user and database. Each pair has its own pool. So the server side total is pairs × pool size.
   - Three service roles on one database at 40 each gives 120 backends.
   - That fits easily. Leave `max_connections` at the default for the SKU. Learn advises against raising it.
3. **Plan the slots clearly.**
   - Add up these: PgBouncer pools (pairs × pool size), direct port 5432 paths (migrations, CDC or change data capture, `pg_dump`, admin) and the 15 reserved slots. The sum must stay below `max_connections`.
   - Limit each role with `ALTER ROLE ... CONNECTION LIMIT`. That limits a service even if someone does not use port 6432.
4. **Size the client side against `max_client_conn` (most client connections PgBouncer accepts).**
   - Add this for all services: HPA maxReplicas (most pods) × surge factor × Npgsql Max Pool Size.
   - The built-in `pgbouncer.max_client_conn` is 5,000 by default. With 150 pods at peak and a pool of 20 (illustrative), that is 3,000 client connections. This leaves room for a surge.
   - Smaller client pools are fine. A client connection to PgBouncer is cheap. It holds a server backend only while a transaction runs.
5. **Fail quickly, not after two minutes.**
   - When the pool is full, you now see waiting clients, not refused logins.
   - `pgbouncer.query_wait_timeout` is 120 seconds by default. Lower it to just above your request timeout. Then callers give up and do not pile up.
6. **Set Npgsql (the .NET driver) for transaction mode.**
   - Keep its pool, so pods do not reconnect for every request.
   - Set `No Reset On Close=true`, as Npgsql's PgBouncer advice says.
   - Check prepared statements before you go live (see [Q618](#sa-m13/h-q618-prepared-statements-break-under-transaction-pooling)).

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

7. **Safety checks.**
   - Alert when "Waiting client connections" is above zero for 2 minutes.
   - Alert when "Total client connections" passes 80% of `max_client_conn`.
   - Alert on "Active Connections" compared with `max_connections`.
   - Load test with HPA maxReplicas and a rolling deployment at the same time.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Transaction pooling | Thousands of clients on tens of backends | Session state breaks (SET, advisory locks, LISTEN) |
| Small server pools | Work at the same time matches the CPU, less memory | Waiting appears during peaks. Slow queries hold slots |
| One role for each service | Each service has its own pool, so one cannot use up another's | More pairs, so a larger total to plan |
| Built-in PgBouncer | Managed for you and works with HA (high availability) | Uses only one thread, and not every setting is available |

#### Follow-up question and quick answer

> **Follow-up:** During the sale, one service's slow report query uses all 40 of its server connections. What protects checkout?
>
> **Quick answer:** Separate roles give separate pools, so the checkout pool is not affected. Add a `statement_timeout` for the report role, or move the report to a read replica. Alert on that service's waiting clients, using the DatabaseName split, and for each role from `SHOW POOLS`.

> 🔗 **Go deeper:** [Sizing the pool](#db-postgres-scale/h-sizing-the-pool) · [Turn on the built-in PgBouncer](#db-postgres-scale/h-1-turn-on-the-built-in-pgbouncer) · [Q461. Per-tenant connection strings fragment the pool](#sa-m10/h-q461-per-tenant-connection-strings-fragment-the-pool)

### Q618. Prepared statements break under transaction pooling

> **Scenario.** A mobile game company moves its .NET services to the built-in PgBouncer in transaction mode to use fewer connections. About 2% of requests now fail, saying a prepared statement does not exist or already exists, mostly under load. What is the root cause? Which client and pooler settings do you change, and at what cost?

> **The idea:** In **transaction pooling**, the next transaction may use a different server connection. Anything prepared on the old one may not be there.

#### Architectural answer

**1. Root cause / core challenge**

A prepared statement (a query saved with a name, to reuse) lives on one real server backend (server process). The Npgsql docs say prepared statements stay and are tracked for each physical connection. That includes the automatic ones, created when `Max Auto Prepare` is above 0.

Npgsql believes its connection to PgBouncer *is* that backend. In transaction pooling it is not. Each transaction may run on a different server connection.

Two failures follow:

- **"Does not exist" (SQLSTATE 26000).** The client prepared a statement in transaction 1 on backend A. Its next transaction goes to backend B, which has never seen that name.
- **"Already exists" (42P05).** Npgsql creates statement names for each connection, so two client connections can choose the same name. Client 2 goes to backend A and tries to prepare a name that client 1 already left there.

The reset is a third trap. Suppose `No Reset On Close=true` is not set. Then Npgsql sends its reset (DISCARD ALL) when a connection goes back to its pool. In transaction pooling, that reset runs on any free backend. It removes statements that other clients depend on.

**Why mostly under load?** The PgBouncer docs say that by default it reuses server connections in LIFO order (last in, first out). When the system is quiet, a client usually gets the same backend again, so tests pass. Under load, backends mix, and 2% of transactions fail.

How to prove it:

- The errors contain the two SQLSTATE codes.
- The connection string has `Max Auto Prepare` above 0, or the code calls `Prepare()`.
- `SHOW SERVERS` on the PgBouncer console shows clients moving between backends.

**2. Production architectural fix**

1. **Stop the errors today.** Choose one of two moves:
   - Point the affected services back to port 5432. That is safe, but you lose pooling.
   - Or set `Max Auto Prepare=0` and remove your own `Prepare()` calls. Each statement then uses the unnamed statement in one round trip. So nothing lives longer than the transaction.
2. **Lasting fix: let PgBouncer manage the names.**
   - Learn says the built-in `pgbouncer.max_prepared_statements` is **0** by default. The community default is 200. Above 0, PgBouncer tracks protocol-level prepared statements in transaction mode.
   - The PgBouncer docs explain how. It gives each unique query an internal name and changes the client's names to match. It prepares the statement when needed, on whatever backend the client gets. That removes both errors.
   - It only covers preparation at protocol level, which is what Npgsql sends. `PREPARE` written in SQL is passed through unchanged and still breaks.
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

   Keep `Max Auto Prepare` at or below `max_prepared_statements`. If not, PgBouncer's list for each backend (LRU, least recently used is removed) keeps removing statements and preparing them again.

4. **Check the result.**
   - Load test with a very small `default_pool_size` on purpose, say 5, so clients change backends all the time.
   - Require zero 26000 and 42P05 errors.
   - Compare p95 delay and CPU with preparation on and off.
5. **Safety checks.**
   - In code review, ban SQL-level PREPARE and features that belong to a session. PgBouncer's feature table lists them as never supported in transaction mode.
   - Run every integration test through port 6432 in transaction mode.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| `max_prepared_statements` above 0 | Keeps the savings of prepare. Errors are gone | Each backend holds up to N statements, so memory grows with backends × statements. Every new backend pays for a first Parse. PgBouncer memory grows too (its docs estimate about 17 MB for 1,000 clients and 200 statements of 5 kB) |
| `Max Auto Prepare=0` | Simplest, with no saved state | Parse and plan every time, so more database CPU for frequent short queries |
| Back to 5432 | Behaviour does not change | You lose pooling, and the connection problem comes back |

Prepared statements also move to generic plans (one plan for all values). The PostgreSQL docs say the planner considers one after five runs with custom plans. With uneven data that can be slower. So watch the frequent queries after you turn it on.

#### Follow-up question and quick answer

> **Follow-up:** EF Core (the .NET database library) runs most queries. Does any of this apply?
>
> **Quick answer:** Yes. EF Core runs through Npgsql, so its statements are prepared automatically when `Max Auto Prepare` is above 0 in the connection string. The same PgBouncer setting fixes it. Raw `FromSql` text with its own `PREPARE` would still break, so do not use it.

> 🔗 **Go deeper:** [Transaction pooling pitfalls: session state doesn't travel](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel) · [The .NET connection string behind PgBouncer](#db-postgres-scale/h-2-the-net-connection-string-behind-pgbouncer)

### Q619. Session tenant setting leaks across pooled transactions

> **Scenario.** A shared accounting software uses row-level security rules that read a tenant (customer) setting, set by the API at the start of each request. After switching to transaction pooling, one customer sees another company's invoices for about 30 seconds. What leaked, why did tests miss it, and how do you make customer context safe?

> **The idea:** A session setting stays on the server connection, not with your request. With a shared pooler, set it inside the same transaction as your queries.

#### Architectural answer

**1. Root cause / core challenge**

A simple `SET app.tenant_id = ...` belongs to the session. The PostgreSQL docs say it stays until the session ends or the value is changed. In transaction pooling, the "session" is a server backend that PgBouncer lends out for one transaction at a time.

The API runs SET in autocommit (each statement is committed alone). So the SET is a transaction of its own. The request's queries then run as later transactions, maybe on a different backend. That backend still has the tenant (customer) that the last client set there.

PgBouncer's docs mark SET/RESET as never supported in transaction mode. They also say `server_reset_query` is not used in that mode. The configuration docs warn that SET changes that PgBouncer does not track leak to other clients that share the server connection.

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

**What leaked** was customer A's tenant context, and with it A's invoice rows. It lasted until that backend received a new SET, which was about 30 seconds here.

**Why the tests missed it:**

- Tests ran against port 5432, or a local Postgres with no pooler. There, Npgsql's DISCARD ALL reset cleared the setting when the connection went back to the pool.
- Requests ran one at a time, and PgBouncer's default LIFO reuse gave back the same backend.
- No test mixed two tenants on fewer backends than requests.

**2. Production architectural fix**

1. **Contain it now, and treat it as a security incident.**
   - Point the API back to port 5432, and keep Npgsql's reset on.
   - Open a record for a personal data breach.
   - Measure how much was exposed. During that time, compare the tenant claim in the API logs with the tenant IDs of the returned rows.
   - Your data protection officer decides whether to tell regulators and customers.
2. **Make the context last only for the transaction.** Every request opens its own transaction. Its first statement is `set_config('app.tenant_id', @t, true)`. The docs say `is_local = true` limits the value to the current transaction. Outside a transaction block, `SET LOCAL` only gives a warning and does nothing. Put this in one place, such as a unit-of-work or an EF Core transaction interceptor, never in each handler.
3. **Make the policy fail closed (no tenant means no rows).**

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

   - With `missing_ok` set to true, a setting that was never set returns NULL. After the session has defined the setting once, it may return an empty string. `NULLIF` turns both into NULL, and NULL matches no rows.
   - RLS is row-level security (the database filters rows). The docs say superusers, BYPASSRLS roles and, without FORCE, table owners skip RLS. So the API role must own nothing and must not have BYPASSRLS.
4. **A second layer of protection.** Also keep a tenant filter in the application. An example is an EF Core global query filter that takes the tenant from the token (see [Q476](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers)). Then a single mistake does not expose data.
5. **Tests that would have caught it.**
   - Run the tests through PgBouncer in transaction mode with `default_pool_size` set to 2.
   - Send 50 requests at the same time across 10 tenants. Check that every returned row belongs to the caller's tenant.
   - Add a code rule that bans a plain `SET` in application SQL.
6. **Detect it in production.** A check on a sample of requests compares the tenant in the token with `current_setting` inside the transaction. It alerts on any difference.

**3. Key trade-offs**

- **One transaction for each request.** It adds a statement and two round trips (BEGIN and the set_config). It also holds a backend for the whole request. Keep remote calls out of it, or waiting for the pool grows ([Q460](#sa-m10/h-q460-anti-cheat-call-inside-a-transaction-drains-the-pool)).
- **RLS as the backup.** It is strong, but query plans become more complex and debugging is harder. Index `tenant_id` as the first column.
- **Session pooling or direct port 5432.** These would hide the bug but lose the connection savings. Choose them only if you cannot put every request in a transaction.

#### Follow-up question and quick answer

> **Follow-up:** Why not pass the tenant as a startup parameter in the connection string?
>
> **Quick answer:** A different connection string for each tenant gives each tenant its own pool in Npgsql and PgBouncer, which breaks both pools into small pieces ([Q461](#sa-m10/h-q461-per-tenant-connection-strings-fragment-the-pool)). By default, PgBouncer tracks only a fixed list of startup parameters. The setting that lasts for one transaction keeps one pool and limits the context correctly.

> 🔗 **Go deeper:** [Transaction pooling pitfalls: session state doesn't travel](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel) · [Q464. Pooled DbContext keeps the previous tenant](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant)

### Q620. Connection storms from Flex Consumption bursts

> **Scenario.** A travel booking site's Functions on Flex Consumption grow from 10 to 400 instances in a flash sale. Each call opens a new TLS and SCRAM connection. Database CPU reaches 95% with few queries running, and PgBouncer queues grow. Where is the CPU going? How do you redesign connections for bursty serverless callers?

> **The idea:** Opening a secure connection costs real CPU. Many short-lived callers can spend the server's power on sign-in instead of queries.

#### Architectural answer

**1. Root cause / core challenge**

The CPU is used for setting up connections, not for queries.

Start with how much runs at once. At the default 2,048 MB, Learn's default HTTP concurrency on Flex Consumption is 16 for each instance (copy of the app). So 400 instances can run 400 × 16 = 6,400 calls at once. Each call opens a new connection. That means:

- a TCP handshake;
- a TLS handshake (secure setup), with costly cryptography on the server side;
- a SCRAM exchange (the password check);
- for direct connections, a new backend process that must fill its caches from empty.

Learn's limits page warns that many short connections at the same time cause high CPU. The built-in PgBouncer runs on the same virtual machine and uses one thread. Learn says that is a limit for applications that create many short connections.

So handshakes fill PgBouncer's one CPU core. Its queue grows, callers time out and retry, and the retries add more handshakes.

One point needs a correction. The costly part of SCRAM is hashing the password with the default 4,096 `scram_iterations`. The **client** does that work.

In the standard (RFC 5802), the server checks with only a few HMAC and hash operations. So those iterations slow down the function instances. The database machine pays mainly for TLS, PgBouncer's one thread and starting processes.

Also check why the connections are new. Usually it is one of these:

- a new `NpgsqlDataSource` for each call;
- `Pooling=false`;
- an Entra token put into the connection string, which creates a new pool each time the string changes.

There is also a hard limit: 6,400 is more than the default of 5,000 for the built-in `pgbouncer.max_client_conn`.

How to prove it:

- "Succeeded Connections" per minute is close to transactions per minute.
- "Postmaster Process cpu usage" (the process that starts backends) and "TCP Connection Backlog" are high.
- "Waiting client connections" rises.
- `pg_stat_activity.backend_start` shows backends that are only seconds old.

**2. Production architectural fix**

1. **Limit the burst now.** Run `az functionapp scale config set --maximum-instance-count`, with a number based on what the database can take (for example 150). The default is 100 and the maximum is 1,000. It applies to each function group. So count every group that uses the database.
2. **Build one pool for each instance.** All calls on that instance share the pool. Learn's connection advice says the same: reuse clients between calls.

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

   - Fetch the token once and keep it in a cache. Then you do not fetch a token for each connection.
   - The data source keeps the connection string the same, so the pool is not split.
3. **Do the connection maths.**
   - Client side: max instances × Max Pool Size must stay below `max_client_conn`, for example 150 × 16 = 2,400.
   - Server side: set `default_pool_size` near 2–5 × vCores, as in [Q617](#sa-m13/h-q617-sizing-client-pools-pgbouncer-and-connection-limit).
   - Lower `pgbouncer.query_wait_timeout`. Then waiting callers fail quickly, and do not cause a storm of retries.
4. **Prepare before a known sale.**
   - Always-ready instances for the HTTP group do not wait for on-demand scaling. They open their pools before the burst ([Q14](#sa-m01/h-q14-flex-always-ready-versus-premium-pre-warmed)). They do not count in the maximum instance count, so add them to your connection plan.
5. **Keep the database out of the busiest path where you can.**
   - Serve availability reads from a cache or a read replica.
   - Send booking writes through Service Bus to a consumer with a limit on work at the same time ([Q15](#sa-m01/h-q15-capping-service-bus-fan-out-into-sql)).
6. **If one PgBouncer thread is still the limit,** Learn suggests several PgBouncer copies on virtual machines behind a load balancer, or a pooler that uses many threads. That is more to run, so do it last.
7. **Safety checks.**
   - Alert on new connections per minute compared with transactions.
   - Alert on Postmaster Process CPU and on waiting PgBouncer clients.
   - Load test the rise from 10 to 400 before every sale.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Limit the maximum instances | Protects the database | Requests wait or fail at the front. Set the limit from load tests |
| One fixed pool for each instance | Only one handshake set for each instance | Idle connections on warm instances. Tune the idle lifetime |
| Always-ready instances | Pools are ready before the burst | You pay for them all the time, and they count against the regional quota |
| Put writes in a queue | Smooth, limited load on the database | The user gets the booking confirmation later |
| Your own pooler with several copies | Removes the one-thread limit | One more layer to patch, scale and secure |

#### Follow-up question and quick answer

> **Follow-up:** Would turning off TLS between the functions and PgBouncer fix the CPU?
>
> **Quick answer:** It might reduce the CPU, but it is the wrong fix. `require_secure_transport` is ON by default and also forces TLS on the built-in PgBouncer, and passwords or tokens sent as plain text fail any audit. Reuse connections, so you pay for TLS once for each pooled connection, not once for each call.

> 🔗 **Go deeper:** [Why connections must be pooled on the server](#db-postgres-scale/h-why-connections-must-be-pooled-on-the-server) · [PgBouncer: pool modes and how transaction pooling works](#db-postgres-scale/h-pgbouncer-pool-modes-and-how-transaction-pooling-works)

### Q621. Session workloads that must bypass the pooler

> **Scenario.** A delivery company put every workload behind transaction pooling. Now schema migrations, LISTEN/NOTIFY cache clearing, session advisory locks for a single scheduler and `pg_dump` all misbehave. Which workloads should connect directly to port 5432, and how do you share connection slots between pooled and direct paths?

> **The idea:** Some features belong to a whole session, and transaction pooling doesn't keep one. Send those workloads directly, and save connections for them.

#### Architectural answer

**1. Root cause / core challenge**

In transaction mode, PgBouncer lends a client a server connection for one transaction, then takes it back. Anything that belongs to the *session* stays on a backend (server process) that another client gets next. PgBouncer's feature table marks these as "Never" in transaction pooling:

- SET/RESET;
- LISTEN (wait for notifications);
- advisory locks at session level (locks that the application defines itself);
- PREPARE/DEALLOCATE;
- WITH HOLD cursors.

NOTIFY does work. Each failure follows from this:

- **Migrations.** A simple `SET lock_timeout` or `SET search_path` goes to one backend, and the next statement may run on another. So the schema change runs with no lock timeout, and another client's transaction gets the setting.
- **LISTEN.** The Postgres docs say LISTEN registers the *current session*. Notifications go to a backend that nobody is reading. So the cache stops being cleared, with no error.
- **Single scheduler.** A session advisory lock is held "until explicitly released or the session ends". The lock now belongs to a pooled backend, not to the pod. Even worse, Postgres says a session that already holds an advisory lock always succeeds when it asks again. So a *second* pod that gets the same backend also "gets" the lock, and you have two leaders.
- **`pg_dump`.** It needs a real session. It sets session parameters when it connects. With `-j` it opens njobs + 1 connections that share one snapshot (view of the data).

How to prove it:

- `pg_locks` (advisory), joined to `pg_stat_activity`, shows the lock held by a backend that now serves another service.
- The PgBouncer logs show all four kinds of work arriving on port 6432.

**2. Production architectural fix**

1. **Separate the paths today.** Give each kind of session-based work its own login role and a connection string on port 5432. The API keeps 6432. Both ports are on the same host, so this is only a config change.
2. **Fix each kind of work properly.**
   - *Migrations:* run them directly. Use `SET LOCAL lock_timeout` inside each migration transaction. This works even through a pooler. Add a default on the role as a backup.
   - *Cache clearing:* one direct LISTEN connection for each pod, which empties the cache when it reconnects. Or one listener service that sends the messages on through Redis pub/sub.
   - *Single scheduler:* keep `pg_try_advisory_lock` on one direct connection for each candidate. If that connection is lost, treat it as losing leadership. Or replace it with a lease row (a time-limited claim in a table) plus a [fencing token](#sa-m05/h-q245-fencing-tokens-for-a-paused-settlement-leader) (a number that lets the database reject an old leader). That works through the pooler. `pg_try_advisory_xact_lock` only suits a run that finishes in one transaction. Never keep a transaction open for a whole leadership period.
   - *Backups:* run `pg_dump` directly, at quiet times, with `--lock-wait-timeout`. Then it fails quickly and does not wait behind schema changes.
3. **Plan the connection slots.** Learn's default `max_connections`, minus 15 reserved slots, is an upper limit, not a goal. An illustrative plan for an 8 vCore General Purpose server (3,422 user connections):
   - Pooled: two user and database pairs at 4 × vCores = 32 each (inside Learn's 2–5 × vCores), so 64.
   - Direct: listeners 30 (one for each pod), scheduler 3, migrator 2, backup 5 (`pg_dump -j 4`), operations 5, so about 45.
   - The total is about 110 backends. This leaves room for many reconnects at once after a failover.
4. **Enforce the plan in the database.** A role's CONNECTION LIMIT stops a direct path that goes wrong from using up the pooled path.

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

5. **Safety checks.**
   - CI (the build pipeline) fails any service on 6432 that uses LISTEN, session `SET` or `pg_advisory_lock`.
   - Alert on PgBouncer's `client_connections_waiting`, and on each direct role that is close to its limit.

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

- **A direct listener in each pod** is simple, but the number grows with the pods. One service that forwards messages limits the number, but adds one more step.
- **Advisory lock or lease row.** The lock works at once and is removed when the session dies. The lease row survives pooling and gives fencing, but you must tune its expiry time.
- **Hard limits on roles** stop noisy paths, but can also block a real burst. Set them from the peaks you observe.

#### Follow-up question and quick answer

> **Follow-up:** An HA failover drops the scheduler's direct connection in the middle of a run. What happens to leadership?
>
> **Quick answer:** The session lock disappears with the backend, so a standby candidate can take over while the old leader is still doing its job. The old leader must stop work as soon as its connection breaks, and later writes should check a fencing token, so it cannot commit late.

> 🔗 **Go deeper:** [Transaction pooling pitfalls: session state doesn't travel](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel) · [Sizing the pool](#db-postgres-scale/h-sizing-the-pool)

### Q622. Burstable credits exhausted at month-end

> **Scenario.** A 12-person property tech start-up runs production on a Burstable flexible server. At month end, CPU credits run out and p95 jumps from 80 ms to 7 s. The built-in PgBouncer is not available on that tier. Do you move to General Purpose, run PgBouncer yourself on Container Apps, or redesign the month end job?

> **The idea:** A **Burstable** server saves up CPU credits and spends them under load. A long heavy job uses them all, then the server slows to its baseline.

#### Architectural answer

**1. Root cause / core challenge**

The Burstable server tier works with credits. Learn says you earn credits when CPU use is below the baseline (the guaranteed share), and spend them when it is above. When the credits are gone, "the VM is restricted to baseline CPU". Under a long heavy load that means serious slowness and timeouts.

The month-end job is a long heavy load. It uses up the credits. The server drops to its baseline share of the vCores, and every query waits for CPU. That is how 80 ms becomes 7 s.

Learn also says Burstable is "not recommended for production workloads", without 24/7 support.

The missing PgBouncer is not the real problem. Learn confirms that the built-in pooler is not supported on Burstable. But a pooler reduces the cost of connections, not of queries.

How to prove it:

- Chart `cpu_credits_remaining` against p95. The sharp rise in delay should start when the credits reach zero. These Burstable metrics arrive in groups every five minutes, so allow for that delay.
- `cpu_percent` stays flat at the baseline level, not at 100%. A flat CPU line while delay rises fast is the sign of this limit.
- Query Store (`pg_qs`, the saved query history) lists the month-end statements by total time.

**2. Production architectural fix**

1. **Move to General Purpose before the next month-end, not during it.**
   - Learn advises against scaling or restarting when credits are near zero.
   - Changing the tier restarts the server. Near-zero-downtime scaling does not work to or from 1 or 2 vCore Burstable sizes. So expect the normal 2–10 minutes and book a time window.
   - The smallest General Purpose size gives 2 full vCores and 8 GiB, with no credit limit.
   - Learn says `max_connections` is set when the server is created, and is **not** calculated again when you change the compute size. Set it to the default of the new size yourself (this needs a restart).
2. **Redesign the month-end job anyway.** If not, it will fill 2 real vCores next year.
   - Find its most costly statements in Query Store.
   - Replace row-by-row loops with batches that work on sets of rows, over ranges of keys, and commit after each batch.
   - Update running totals every day. Then month-end only adds up one month of small totals.
   - Limit the job to one or two workers, so that user traffic keeps a core.
   - Move parts that are not urgent, such as statement PDFs, to the following days.
3. **Add pooling only if the data says so.** If many short connections appear after the move, turn on the built-in PgBouncer. Do not run your own for a 12-person team. It would mean:
   - another container image to patch;
   - several replicas, to avoid a single point of failure;
   - your own sign-in and TLS;
   - TCP ingress that reaches outside the environment only when the environment is inside a VNet (Learn).

   It still would not fix the CPU.
4. **Safety checks.**
   - Alert on high `cpu_percent` for a long time, and on the p95 SLO (performance target).
   - Keep credit alerts on any Burstable servers that are not production.
   - Practise month-end in staging with data of production size.
   - Add an Azure Policy or a pipeline check that rejects Burstable sizes on resources tagged as production.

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

| Option | Gain | Cost (in capacity) |
|---|---|---|
| General Purpose, 2 vCores | Full cores all month, built-in PgBouncer available, production support | You pay for 2 cores all the time. One restart to move |
| Larger Burstable | Bigger store of credits and higher baseline | The same sharp slowdown later. Still not for production |
| Your own PgBouncer | Pooling on Burstable | Extra service, HA and patching. No CPU relief |
| Redesign the job | Peak CPU falls on any tier | Engineering time. It changes finance logic, so it needs tests that compare the totals |

Choose General Purpose plus the job rewrite.

#### Follow-up question and quick answer

> **Follow-up:** The founders ask to scale up only for the last three days of the month to save money. Do you agree?
>
> **Quick answer:** Only if the scale-up is a planned automatic job that runs days before, never a reaction to low credits. You must accept two restarts a month, and one of them is a normal scale, not near-zero downtime. Most teams find that one restart window a quarter, on General Purpose, costs less in risk and on-call time than eight a year.

> 🔗 **Go deeper:** [Why connections must be pooled on the server](#db-postgres-scale/h-why-connections-must-be-pooled-on-the-server) · [Turn on the built-in PgBouncer](#db-postgres-scale/h-1-turn-on-the-built-in-pgbouncer)

### Q623. Entra-only authentication across 40 servers

> **Scenario.** A building society must remove PostgreSQL passwords from 40 flexible servers and use Microsoft Entra ID and managed identities. In the trial, a nightly batch fails an hour into its run, and admins fear losing emergency access. In what order do you move to Entra-only sign-in, and how should pooled connections handle tokens?

> **The idea:** A token is checked when a connection opens, and it expires. Every new connection needs a fresh, valid one.

#### Architectural answer

**1. Root cause / core challenge**

A Microsoft Entra access token is used as the PostgreSQL password. PostgreSQL checks the password only when a physical connection starts. An open session lives longer than its token. But every *new* physical connection needs a token that is still valid.

The trial batch fetched one token at start and put it into its connection string. Learn says user tokens are valid for up to one hour. Tokens for system-assigned managed identities last up to 24 hours. After about an hour, Npgsql needed a new physical connection. The reason could be:

- the pool growing for a parallel step;
- an idle connection being removed;
- a reconnect after a short network failure.

It sent an expired token and was refused.

How to prove it:

- The server logs show "password authentication failed" for the batch role, about 60 minutes after start.
- The client sees SQLSTATE 28P01.
- Read the token's `exp` (expiry) claim in a debugger. The time matches the failure. Never log the token itself.

The fear about emergency (break-glass) access is real, but it points to the wrong place. Entra-only turns off the local admin password. So a broken Entra admin group could lock the database administrators out of the *data plane* (access to the data).

But recovery is in the *control plane* (Azure management). Someone with the right Azure role can switch the sign-in mode back and reset the admin password.

One planning fact from Learn: turning on Entra authentication enables the PGAadAuth extension and **restarts the server**.

**2. Production architectural fix**

1. **List everything first.** Turn on connection logging for two to four weeks. Link every login role to an application, a person or a job.
2. **Two sign-in methods, in waves.** Switch each server to "PostgreSQL and Microsoft Entra authentication" in its maintenance window, because it restarts. An illustrative order: 2 pilot servers, then 8, then 30, grouped by owning team. Servers inside a VNet first need an outbound NSG (network firewall) rule to the `AzureActiveDirectory` service tag.
3. **Make groups admins, not single people.**
   - Make a group of database administrators an Entra administrator. Members activate it through PIM for Groups (access given only for a limited time). Learn allows several administrators, including groups.
   - Add a second admin group that holds only the tenant's emergency accounts, with alerts on sign-in.
4. **Give each workload a managed identity.**
   - Create its role with `pgaadauth_create_principal`. Then give it the rights of the old password role.
   - Deploy the token provider code below.
   - When a password role has not been used for N days, run `ALTER ROLE ... NOLOGIN`. You can undo that, unlike dropping the role.
5. **Switch to Entra-only**, one server at a time, when no password role has signed in during the test period.
   - Keep the old local admin password in Key Vault until the wave is stable. Then change it and leave it unused.
   - *Break-glass becomes a written control plane procedure:* a role that can be activated through PIM turns both methods on again and sets a new admin password. The password goes straight into Key Vault. Activity Log alerts fire on every use.
   - Practise it once in each wave.
6. **Pooled connections get new tokens themselves.** Npgsql runs the password provider each time it opens a physical connection. The periodic provider refreshes the token in the background, so opening a connection never waits for Entra. This works the same through the built-in PgBouncer. Learn says it supports Entra authentication.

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

7. **Safety checks.**
   - Check for servers that still have password authentication on, and alert on spikes in `connections_failed`.

**3. Key trade-offs**

- **Waves and restarts.** Forty restarts in maintenance windows take a long time. Switching all at once risks forty lockouts together.
- **NOLOGIN before DROP** makes it cheap to go back. But unused roles are left, and you must clean them up later.
- **Break-glass through the control plane** removes permanent database passwords. But it needs Entra and Azure Resource Manager to be working. If all of Entra fails, open sessions keep working, and you wait.
- **Periodic provider or a provider for each open.** The periodic one adds a background refresh. A provider for each open is simpler, but each open waits to get the token (Azure.Identity keeps it in a cache).

#### Follow-up question and quick answer

> **Follow-up:** HR disables a contractor's Entra account at 10:00. Is their database access gone at 10:00?
>
> **Quick answer:** Not always. Learn notes that a deleted user can still sign in until their token expires, up to 60 minutes, and sessions that are already open are never checked again. To remove access at once, also run `ALTER ROLE ... NOLOGIN` (or drop the role) and use `pg_terminate_backend` on their sessions. Learn says removing the user from the server removes access at once.

> 🔗 **Go deeper:** [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings) · [Break-glass and PIM design](#sec-interview-tier3/h-q49-design-break-glass-access-and-privileged-identity-management-for-vaultpay-s-entra-tenant-and-azure-estate) · [The Azure SQL version of this move](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access)

### Q624. Row-level security bypassed by the owner role

> **Scenario.** A security test of a legal document software shows that row-level security rules on every table are never applied in production. Yet tests prove them correct. The app connects with the same role that runs migrations. Why are the rules ignored, and how do you change roles, ownership and tests?

> **The idea:** A table's owner normally skips **row-level security**. So the app must not sign in as the role that owns the tables.

#### Architectural answer

**1. Root cause / core challenge**

The migration role created every table, so it **owns** every table. The PostgreSQL docs say this clearly:

- Table owners "normally bypass row security" unless the table is set to FORCE ROW LEVEL SECURITY.
- Superusers and roles with BYPASSRLS "always bypass" it.

So the policies (row filter rules) are correct. But the database never checks them for the one role that production uses.

Flexible server has a second trap. If that role is the server admin, it is a member of `azure_pg_admin`. Learn says BYPASSRLS for admin and other roles works differently in different major versions. So check `rolbypassrls` and do not assume.

The tests passed because they connected in a different way. They may have used a separate role that is not the owner. They may have run `SET ROLE` to a customer role. Or they used test data created by another owner. The tests proved the policy logic, not the identity used in production.

Two related leaks have the same cause:

- By default, a view applies "the row-level security policies of the view owner". So a view owned by the migration role skips RLS (row-level security) unless it sets `security_invoker` (added in PostgreSQL 15).
- `SECURITY DEFINER` functions also run as their owner.

How to prove it, using only reads:

```sql
SELECT n.nspname, c.relname, pg_get_userbyid(c.relowner) AS owner,
       c.relrowsecurity, c.relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'docs' AND c.relkind IN ('r','p','v');
SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user;
```

If `owner = current_user` and `relforcerowsecurity = false`, that confirms it.

**2. Production architectural fix**

1. **Separate the identities.** Nobody signs in as the owner.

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

2. **Release the runtime role first.** Change the API's connection to `docs_api` (best as an Entra managed identity, see [Q623](#sa-m13/h-q623-entra-only-authentication-across-40-servers)). Then change the owner with `ALTER TABLE ... OWNER TO docs_owner` in a migration.
3. **Use FORCE as a second protection.** It makes even the owner obey policies. So a later mistake that uses the owner again shows no data instead of all data. It also changes data migrations: a data fill run as the owner now sees only the rows that the policy allows.
   - Give maintenance across customers its own clear and logged path. Use a narrow policy for a maintenance role. Or give BYPASSRLS to a role that only the pipeline uses, where your version allows it.
   - Never use that path while the application runs.
4. **Fail closed when the context is missing.** `current_setting('app.tenant_id', true)` returns NULL when it is not set, so no rows match. Set it with `SET LOCAL` in each transaction, never from input that the client sends.
   - Add WITH CHECK, so inserts cannot write into another customer.
   - Remember that unique checks and foreign key checks always skip RLS. A unique key across customers can show that a value exists. So include `tenant_id` in unique keys.
5. **Close the side doors.**
   - Run `ALTER VIEW ... SET (security_invoker = true)` on views over customer tables.
   - Review every `SECURITY DEFINER` function, and fix its `search_path`.
6. **Test the way production connects.**
   - The integration tests use the same kind of connection string and the same role as production.
   - A catalogue test checks all tables in customer schemas. It fails CI if any has no `relrowsecurity` or `relforcerowsecurity`. It also fails if the runtime role owns a table, or has BYPASSRLS or superuser rights.
   - A test across customers reads a known document ID of customer B while signed in as customer A, and expects zero rows. Run it again against two test customers in production after each release.

**3. Key trade-offs**

- **FORCE everywhere** closes the owner gap. But migrations and support scripts must then handle customers. Plan time for that extra work.
- **Separate roles** mean more grants and default rights to look after. A missed default right fails with a clear error, which is the right kind of failure.
- **RLS cost.** RLS adds a filter to every query. Put `tenant_id` first in composite (multi-column) keys, or customer queries become slow.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `row_security = off` for the migrator, to be safe?
>
> **Quick answer:** It does not skip any policy. The Postgres docs say it makes a query *fail with an error* if a policy would filter its results. That is useful for backups and migrations that must see every row, because they fail clearly and do not silently work on only some rows. Use it as an alarm for the migrator, not as a permission.

> 🔗 **Go deeper:** [Tenant isolation from sign-in to the database](#sec-interview-tier3/h-q42-vaultpay-is-a-multi-tenant-saas-design-tenant-isolation-end-to-end-from-sign-in-to-the-database-for-40-000-merchants-including-a-few-large-enterprises-with-their-own-entra-tenants) · [The EF Core query-filter version of this leak](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers)

### Q625. Allow Azure services rule to private access

> **Scenario.** An audit of a water company's 25 flexible servers finds public access with the rule that allows any Azure service, protected only by passwords. The app team says Data Factory and Functions need that rule. What is the real risk, and how do you move to private access without breaking these callers?

> **The idea:** "Allow Azure services" includes resources owned by other customers. Only the password then stands between them and your data.

#### Architectural answer

**1. Root cause / core challenge**

The checkbox sounds like it means "my Azure services". Learn says it allows "all connections from Azure, including connections from the subscriptions of other customers". So the real protection is only a password.

Anyone who can rent a virtual machine in Azure can try. Port 5432 is open to that whole range. So is port 6432 if PgBouncer is on.

Learn adds two more facts:

- Servers with public access can make outbound connections to the internet (for example through `postgres_fdw`), and you cannot limit that.
- The firewall only controls who may *try* to sign in.

So attackers can try stolen passwords there, and there is also a way to send data out.

The team's claim is half true. Data Factory's Azure integration runtime (the engine that runs its copy jobs) has no fixed outbound IP address. Functions on plans without VNet (private network) integration have none either. So the wide rule was the easy way in. Both have private routes:

- Data Factory: an integration runtime in a managed virtual network, with a managed private endpoint (a private address for the server). Learn documents this for flexible server.
- Functions: VNet integration on Flex Consumption, Elastic Premium or Dedicated. The old Consumption plan does not support outbound VNet integration.

How to prove the risk: the list of firewall rules shows the 0.0.0.0 rule. With connection logging on, the server logs show failed sign-ins from addresses that are not yours.

**2. Production architectural fix**

The servers are already in public access mode. That matters. Learn supports private endpoints on servers with public access. But you cannot move a server into VNet integration later. Servers created before Private Link was supported may need a support request first.

1. **Watch (2–4 weeks).** Turn on connection logging. Link every client address and role to a caller: Data Factory, each function app, administrators and anything unknown.
2. **Set up DNS before the endpoints.**
   - Create `privatelink.postgres.database.azure.com` in one central place and link it to every caller's VNet. Point on-premises DNS forwarders at DNS Private Resolver.
   - The server name (FQDN) then resolves to a private address. So connection strings do not change.
3. **One private endpoint for each server**, in a data subnet that the callers can reach. Check with `nslookup` from each caller VNet.
4. **Move the callers.**
   - *Data Factory:* a managed VNet integration runtime, plus a managed private endpoint for each server, approved on the server. Point the linked services at that runtime.
   - *Functions:* turn on VNet integration (the app restarts). Move old Consumption apps to Flex Consumption first.
5. **Close the public door, in order.**
   - Watch the logs until no connection comes from a public address.
   - Delete the allow-Azure rule. Keep a narrow IP rule for admins for one week, as a backup.
   - Then turn off public network access.
6. **Fix identity next.** Move to Entra authentication and managed identities ([Q623](#sa-m13/h-q623-entra-only-authentication-across-40-servers)). Then a network mistake no longer exposes a password.
7. **Safety checks.**
   - Azure Policy blocks public network access on new flexible servers. It also reports any firewall rule that starts at 0.0.0.0.
   - Turn on Defender for Cloud database threat detection where it covers flexible server (check the coverage).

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
| Private endpoints | Each server is reached privately, with no public exposure | Endpoint and DNS work for each server. Zone links in every caller VNet |
| Data Factory managed VNet runtime | No virtual machines of your own | Starting the runtime can add time to each run (check the time-to-live options). Approval needed for each server |
| Moving Functions plans | Outbound VNet integration | Plan migration and a restart. A subnet sized for each plan |
| Keeping a narrow IP rule for a short time | Safe way to go back | A small public opening until you remove it on the planned date |

#### Follow-up question and quick answer

> **Follow-up:** A partner reads one server from its own Azure tenant. Does that force you to keep public access?
>
> **Quick answer:** No. A private endpoint can be requested from another tenant and approved by hand on your server, so the partner reaches it privately. Give the partner a role with the least rights, limited to the views it needs. If the partner is outside Azure, allow only its published fixed IP addresses, and alert on every new source address.

> 🔗 **Go deeper:** [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16) · [Private or service endpoints for 300 resources](#sa-m03/h-q115-private-or-service-endpoints-for-300-resources)

## Schema change, lock queues, partitioning and database governance (Q626–Q633)

A small schema change can need a strong lock. These cases show how to change busy databases without stopping them.

### Q626. Nullable column migration stuck in the lock queue

> **Scenario.** A parcel tracking platform runs a migration that adds a nullable column, which should take milliseconds. It waits behind a 20-minute report query. Within seconds, 4,000 tracking requests queue behind the migration and the API goes down. Explain the lock queue, and how to make every migration fail fast and retry.

> **The idea:** A schema change can be instant yet still wait for a lock. While it waits, every new query queues behind it.

#### Architectural answer

**1. Root cause / core challenge**

The work really does take only milliseconds. A nullable column with no default is stored only in the catalogue (the list of table definitions). The PostgreSQL docs say no rewrite is needed.

The danger is the lock, not the work. `ALTER TABLE` takes an ACCESS EXCLUSIVE lock (blocks everything), unless the docs say otherwise for that form. ADD COLUMN is no exception.

1. The report query holds an ACCESS SHARE lock on the table until its transaction ends, after 20 minutes.
2. ACCESS EXCLUSIVE conflicts with every lock mode, so the migration waits.
3. Every tracking `SELECT` now wants ACCESS SHARE. That does not conflict with the report query. But it does conflict with the migration that waits **ahead of it in the queue**. The docs for `pg_blocking_pids` call this a "soft block". New readers line up behind the schema change and do not pass it.
4. Each waiting request holds a pooled connection. Within seconds the pool is empty and the API times out, although the database is almost doing nothing.

How to prove it:

- `pg_stat_activity` shows thousands of sessions with `wait_event_type = 'Lock'`.
- `pg_blocking_pids()` on any of them returns the process ID (PID) of the migration.
- The migration itself is blocked by the report's PID, whose `xact_start` is 20 minutes old.
- `pg_locks` shows one AccessExclusiveLock that is not granted.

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

1. **Reduce the damage now.** Cancel the migration with `pg_cancel_backend`, not the report query. The queue empties as soon as the schema change leaves it.
2. **Make every schema change (DDL) fail fast.** The migration session sets `lock_timeout` to a few seconds (illustrative: 2–3 s), and a `statement_timeout`. Set these for the session or the role, never in the server configuration. The docs warn that `lock_timeout` set there affects every session. A timeout appears as SQLSTATE 55P03 (`lock_not_available`).
3. **Retry with a growing wait and some randomness.** After N attempts, fail the release clearly. Keep each DDL in its own short transaction. Locks are held until commit. So a tool that puts ten statements in one transaction holds ACCESS EXCLUSIVE for all ten.
4. **Connect migrations directly on port 5432.** On flexible server, the built-in PgBouncer listens on 6432 in transaction mode. So a `SET` for the session does not stay there. Inside a migration transaction, `SET LOCAL` is safe either way.
5. **Move long reads off the primary (main server).** Run reports on a read replica. On the primary, give the report role its own `statement_timeout` and `idle_in_transaction_session_timeout`. On PostgreSQL 17 and later, also set `transaction_timeout`.
6. **Check before you start.** Before the attempt, the tool looks in `pg_stat_activity` for transactions on that table older than a limit. Then it waits or stops.
7. **Safety rule.** CI (the build pipeline) labels each migration by lock level and rewrite risk. Migrations never run when the application starts (see [Q473](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas)).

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

- **Shorter `lock_timeout`.** Each failed attempt still stops traffic for up to that time. A shorter time means smaller stops but more retries. It may never succeed against a busy report period.
- **Failed releases.** A release can fail even when the code is fine. That is intended: a failed pipeline is better than a broken API. But the team needs a rule for "retry later" or "stop the blocker".
- **Read replica.** It costs a second server, and replica lag can matter to reports.
- **Stopping long queries.** A `statement_timeout` on reports also stops real long reports. Set it for a role, not for the whole server.

#### Follow-up question and quick answer

> **Follow-up:** The migration now retries for an hour because a nightly report always holds the table. What then?
>
> **Quick answer:** Treat it as a timing conflict, not a timeout problem. Move the report to the replica, or run the schema change at a time that does not overlap the report. If the change is urgent, the tool may cancel blockers older than an agreed age, but only with an approved rule that says which roles it may stop.

> 🔗 **Go deeper:** [The lock queue, step by step](#db-schema-migrations/h-the-lock-queue-step-by-step) · [Lock timeouts](#db-schema-migrations/h-lock-timeouts-the-one-setting-that-would-have-saved-five-minutes) · [Lock-timeout DDL with retries](#db-schema-migrations/h-5-postgresql-lock-timeout-ddl-with-retries-and-the-two-step-constraint)

### Q627. Concurrent index build that waited three hours

> **Scenario.** A classified ads site's pipeline runs CREATE INDEX CONCURRENTLY on a 900 GB listings table. It runs three hours until the pipeline cancels it. The next run fails because the index already exists, and writes are 15% slower. What was it waiting for, what was left behind, and how should index builds run?

> **The idea:** A concurrent index build waits for older transactions to finish. If it's cancelled, it leaves an invalid index that still slows writes.

#### Architectural answer

**1. Root cause / core challenge**

CREATE INDEX CONCURRENTLY (CIC) does not block writes, and pays for that with more work and more waiting. The docs describe the steps:

1. The index is added to the catalogue as **invalid** (not yet usable), in its own transaction.
2. Before the first table scan, CIC waits for every existing transaction that has changed the table.
3. It builds the index from the first scan.
4. It waits for writers again, then does a second scan to check.
5. It waits for **every transaction with a snapshot (view of the data) older than the second scan**. Those transactions do not need to use the listings table at all.

So the three hours were one of two things:

- **Real work.** Two passes over 900 GB is slow by itself.
- **Waiting.** One long transaction anywhere in the database blocks the last phase. It could be a session idle in transaction, a report that runs for an hour, or a stuck batch job.

You can tell which in seconds. `pg_stat_progress_create_index` shows the `phase`. If it says "waiting for old snapshots" or "waiting for writers before build", `current_locker_pid` names the cause. If it says "building index", the block counters show real progress.

Cancelling the build does not undo step 1. The docs say a failed CIC leaves an INVALID index. The query planner ignores it, but it "will still consume update overhead".

Every insert and update keeps it up to date. That is your 15% slower writes. If it was a unique index that failed in the second scan, it also keeps enforcing uniqueness.

The next run fails because the name is already used. `IF NOT EXISTS` would be worse. It "succeeds" with only a notice. The docs warn there is "no guarantee that the existing index is anything like the one that would have been created".

**2. Production architectural fix**

1. **Clean up what was left.** Find invalid indexes and drop them with `DROP INDEX CONCURRENTLY`. This does not block reads or writes. But it cannot run inside a transaction block, or drop an index that a constraint depends on. Or rebuild it in place with `REINDEX INDEX CONCURRENTLY`. The REINDEX docs say only `REINDEX INDEX` can do a concurrent build of an invalid index. Write delay should recover at once.
2. **Move index builds out of the release pipeline.** Run them as a separate operations job that is safe to run again:
   - no pipeline time limit;
   - a direct connection on port 5432, so no pooler timeout can stop it;
   - a higher `maintenance_work_mem` for that session.

   CIC cannot run inside a transaction block. So migration tools need a step without a transaction for it.
3. **Make the job safe to repeat (idempotent).**
   - If the index exists and is valid, skip it.
   - If it exists and is invalid, drop it concurrently and build it again.
   - Then wait until `indisvalid` is true before you release any code that needs the index (add first, use later).
4. **Clear the way before you start.**
   - Do not start while any transaction is older than a limit.
   - Set `idle_in_transaction_session_timeout` for application roles.
   - Send long reports to a read replica.
   - Do not let the index session get the short `lock_timeout` used for migrations. CIC's waits are lock waits. So a timeout would leave the same invalid index (check this in a test environment).
5. **Safety checks.** Alert when any index has `indisvalid = false`. Show `pg_stat_progress_create_index` on the release dashboard.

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
| Drop and create again | Clean and predictable | Two more full scans of 900 GB |
| `REINDEX INDEX CONCURRENTLY` | Keeps the name and definition | Same scan cost. It fails the same way if the blocker is still there |
| Plain `CREATE INDEX` in a planned window | One scan, faster | Blocks writes for the whole build. Not acceptable at 900 GB |
| Stopping long transactions | The build finishes | Someone's report or job is stopped. You need a written rule |

#### Follow-up question and quick answer

> **Follow-up:** Next year listings becomes a partitioned table. How do you add an index then?
>
> **Quick answer:** CIC is not supported on a partitioned parent table. Create the parent index with `ON ONLY` (it starts as invalid), build each partition's index concurrently, then attach each one with `ALTER INDEX ... ATTACH PARTITION`. When every partition is attached, the parent index becomes valid, and the docs say that last step only changes metadata.

> 🔗 **Go deeper:** [CREATE INDEX CONCURRENTLY and how it fails](#db-schema-migrations/h-create-index-concurrently-and-how-it-fails) · [CIC with a clean-up path](#db-schema-migrations/h-7-postgresql-create-index-concurrently-with-a-clean-up-path) · [The xmin horizon](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back)

### Q628. Int primary key 70 days from overflow

> **Scenario.** A multiplayer game's events table uses an int primary key from a sequence now at 1.9 billion, about 70 days from running out. Changing to bigint would rewrite 3 TB under a full lock and roughly double storage during the run. How do you change the key with no downtime before the deadline?

> **The idea:** Changing a key's type rewrites the whole table under a heavy lock. So build the new column beside the old one and switch at the end.

#### Architectural answer

**1. Root cause / core challenge**

The largest `int` value is 2,147,483,647. At 1.9 billion, about 247 million IDs are left. Over 70 days, that is roughly 3.5 million inserts a day. So the date is real.

The docs say `ALTER COLUMN TYPE` normally rewrites the table and its indexes. It only skips the rewrite when the old type can be read directly as the new type. That is not true for `int` to `bigint`. So the one-line fix means an ACCESS EXCLUSIVE lock (blocks everything) for the whole 3 TB rewrite.

Three hidden links usually cause trouble on the day:

1. **The sequence** (the number generator). A `serial` sequence is created `AS integer`. If you only widen the column, it still fails at the same number.
2. **Child tables.** Every foreign key column that points to `events.id` is also `int`, and runs out on the same day.
3. **The application.** A C# class with an `int Id` fails when it reads the first value above the limit.

How to prove it: `pg_sequences` gives each sequence's `data_type`, `max_value` and `last_value`. `pg_constraint` lists every foreign key that points at `events`.

**2. Production architectural fix**

Use expand and contract (add the new, move over, remove the old). Then the only exclusive lock lasts seconds.

1. **Release the app first.** Entities, DTOs (data objects) and message readers move to `long`. Reading an `int` into a `long` does no harm.
2. **Add the new column.**
   - Add `id_new bigint`. It is nullable with no default, so only metadata changes.
   - Add a BEFORE INSERT OR UPDATE trigger that copies `NEW.id` into it. Default values are applied before BEFORE ROW triggers run. So new rows arrive already filled.
3. **Fill old rows in batches**, by ID range. Slow down based on replica lag and WAL (change log) rate. For example, 50,000 rows per batch means about 38,000 commits (illustrative). Each UPDATE writes a new row version. So let VACUUM run between groups of batches and reuse the space. Then the table grows by the new column, the new index and one group's dead rows, not by 3 TB at once. Measure on a restored copy first.
4. **Build the new index and checks without long locks.**
   - Build a unique index on `id_new` with `CREATE INDEX CONCURRENTLY`.
   - Add a `CHECK (id_new IS NOT NULL) NOT VALID`, then `VALIDATE` it. Validation takes only a SHARE UPDATE EXCLUSIVE lock.
5. **Widen the sequence.** Run `ALTER SEQUENCE ... AS bigint`. This raises the maximum only if the sequence used the default maximum.
6. **Swap in one short transaction,** with a `lock_timeout` and retries.
   - `SET NOT NULL` skips its scan, because a valid CHECK already proves it (docs).
   - `PRIMARY KEY USING INDEX` is fast when the column is NOT NULL.
   - Move the sequence ownership. If not, dropping the old column later also drops the sequence.
7. **Move the child tables.** Repeat the steps for each child column. Then create the foreign keys again as `NOT VALID` and `VALIDATE` them.
8. **Remove the old.** Drop `id_old` some days later. `DROP COLUMN` only changes metadata.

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

**Emergency extra time (break-glass).** If the deadline is at risk, give the sequence a negative `MINVALUE` and restart it at -2,147,483,648. That gives about 2.1 billion more IDs. But it breaks:

- every `ORDER BY id`;
- every paging method that asks for "id greater than the last one seen";
- every CDC (change data capture) position marker.

So it is never the plan.

**3. Key trade-offs**

- **Calendar time.** Expand and contract takes weeks. It puts a trigger on every row of the busiest write path.
- **WAL and lag.** Filling old rows writes about as much WAL as the whole table. The HA standby, read replicas and CDC readers all feel it, so slow down when lag grows.
- **A new table instead.** A new, partitioned `events` table with writes to both is cleaner if you want partitions anyway. It costs more application work.
- **Small tables.** A direct `ALTER TYPE` in a short window is simpler. Use this method only where you cannot afford a rewrite.

#### Follow-up question and quick answer

> **Follow-up:** Logical replication feeds a reporting copy of this table. What breaks at the swap?
>
> **Quick answer:** Logical replication does not copy schema changes (DDL). So add and widen the column on the subscriber (the receiving side) first. The replica identity (how rows are identified) follows the primary key index, so check that the publication still has a valid identity after the swap. Practise the whole sequence against a subscriber in staging.

> 🔗 **Go deeper:** [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases) · [Backfilling in batches with throttling](#db-schema-migrations/h-backfilling-in-batches-with-throttling) · [The backfill race you must design out](#db-schema-migrations/h-the-backfill-race-you-must-design-out)

### Q629. Rows stranded in the default partition

> **Scenario.** A telecom billing system splits call records into monthly partitions, with a DEFAULT partition as a safety net. The job that creates partitions failed silently in March, so three weeks of rows went to the default. Now creating April's partition fails, and queries scan 400 GB. How do you recover without a long lock and stop it happening again?

> **The idea:** A **default partition** catches rows that fit nowhere else. Before adding a new partition, PostgreSQL must check none of its rows are stuck there.

#### Architectural answer

**1. Root cause / core challenge**

A DEFAULT partition takes the rows that fit no other partition. So it has a hidden rule: "not in any other partition's range". Creating an April partition makes that rule stricter. So PostgreSQL must prove that the default holds no April rows.

The docs say it scans the default to check this, with an ACCESS EXCLUSIVE lock (blocks everything) on the default. If April rows are there, the command fails. Since 1 April, every call record has gone to the default.

So the error is certain. Moving 400 GB with `INSERT ... SELECT` and `DELETE` would take hours of disk work and write a very large amount of WAL (change log).

The 400 GB scans are caused by pruning (skipping partitions). The query planner can skip the default only when named partitions cover the whole range of a query. So every April query must now read the default. So must every billing report with an open end, such as "since date X".

How to prove it: `EXPLAIN` shows `calls_default` in April query plans, and `pg_partition_tree('calls')` shows no April child.

The default holds **exactly April**. So do not move the rows. Give the table a new label.

```mermaid
flowchart TD
    A["Quarantine any non-April rows<br/>from the default, in batches"] --> B["Add an April CHECK on the default,<br/>NOT VALID, then VALIDATE"]
    B --> C["Attach May and June now:<br/>the CHECK skips the default scan"]
    C --> D["One short transaction:<br/>detach the default, attach it as April"]
    D --> E["Create a new, empty default"]
    E --> F["pg_partman premake plus<br/>an alert on any default row"]
```

**2. Production architectural fix**

1. **Find stray rows** (NULL or future dates from wrong clocks). Move them to a holding table (quarantine) in small `DELETE ... RETURNING` batches.
2. **Prove the contents cheaply.**
   - Add `CHECK (call_date IS NOT NULL AND call_date >= '2026-04-01' AND call_date < '2026-05-01') NOT VALID`. The NOT NULL part matters, because a range partition does not allow NULLs.
   - Then `VALIDATE` it. That takes a SHARE UPDATE EXCLUSIVE lock, so inserts continue while it reads the 400 GB.
3. **Create May and June first.** Build each one as a normal table and attach it. The docs say the scan of the default "can be avoided if an appropriate CHECK constraint is present". The attach still takes a short ACCESS EXCLUSIVE lock on the default and on the new table. So use a `lock_timeout`.
4. **Swap in seconds.** You cannot use `DETACH PARTITION ... CONCURRENTLY` here. The docs do not allow it when the table has a default partition. So use a normal detach, which takes a short ACCESS EXCLUSIVE lock on the parent table. With `lock_timeout` and retries, every step only changes metadata:
   - detach the default;
   - rename it;
   - attach it as April (the CHECK lets PostgreSQL skip the scan, and existing indexes attach as matching partition indexes);
   - create a new, empty default.
5. **Clean up.** Drop the CHECK that is no longer needed, and `ANALYZE` April.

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

**Stop it happening again**

- **Create partitions in advance.** Use `pg_partman` (a partition manager extension). Flexible server supports it after you allow it in the settings and load its library. Its `premake` setting keeps partitions ready ahead of time (the default is 4). Learn warns that the maintenance role must not be `azure_pg_admin` or a member of it.
- **Schedule the maintenance.** Run `run_maintenance()` through its background worker or `pg_cron`. Alert when a run is missing (a heartbeat check), not only when a run fails.
- **Alert on the default.** Use pg_partman's `check_default()`, or an `EXISTS` check every few minutes. Alert as soon as the default gets one row.
- **Alert on the time left.** Alert when the highest partition limit is less than about 60 days away (illustrative).

**3. Key trade-offs**

- **New label or move.** Giving a new label is almost instant. But it works only because the default holds one month. With mixed months, move the smaller part out in batches with `partition_data_proc`. Or build a new table and swap.
- **The risk period.** While the April CHECK is in place, a row from another month that reaches the default fails with an error. Rows that you put on hold must be inserted again later.
- **Default or no default.** Without a default, a missing partition rejects inserts. That is an outage, but you see it. With a default, nothing breaks. The cost comes later, as hidden debt. For billing, keep the default but alert on its first row.

#### Follow-up question and quick answer

> **Follow-up:** Why not simply run `CREATE TABLE calls_2026_04 PARTITION OF calls` at 03:00 and accept the lock?
>
> **Quick answer:** It takes ACCESS EXCLUSIVE on the parent. It must also scan all 400 GB of the default under ACCESS EXCLUSIVE. Then it fails anyway, because the rows are there. Every billing insert and read would wait behind it. This is the same lock queue outage as a stuck migration.

> 🔗 **Go deeper:** [Declarative partitioning](#db-postgres-scale/h-declarative-partitioning-one-logical-table-many-physical-ones) · [Partition maintenance in PL/pgSQL](#db-postgres-scale/h-5-partition-maintenance-in-pl-pgsql)

### Q630. Forty thousand partitions and lock manager contention

> **Scenario.** A software analytics product partitions events by day, then by 300 customer groups, now about 40,000 partitions. Single customer queries spend 250 ms planning, and under load sessions wait on the lock manager while CPU is idle. Why do partition count and prepared statements hurt so much, and how do you redesign it?

> **The idea:** The planner must consider partitions it can't skip. Too many partitions, or filters that prevent skipping, make planning and locking expensive.

#### Architectural answer

**1. Root cause / core challenge**

40,000 partitions with 300 groups is about 133 days. The PostgreSQL docs say the planner handles "up to a few thousand partitions fairly well, provided that typical queries allow the query planner to prune all but a small number". (Prune means skip partitions that cannot match.) You have about ten times more than that. And two query habits stop pruning.

1. **Filters that the planner cannot use to skip partitions.**
   - `event_time > now() - interval '7 days'` uses a STABLE function (its value is fixed only while the query runs). So it can only prune when the query starts to run, not while planning.
   - `tenant_id = $1` does not mention the partition key, which is the customer group. So all 300 groups stay.

   So the planner plans thousands of partitions. That is the 250 ms.
2. **Prepared statements** (saved queries). After five plans made for specific values (custom plans), the server may switch to one general (generic) plan. A generic plan can prune only when the executor (the part that runs the query) starts. The docs say clearly: partitions removed at that stage "are still locked at the beginning of execution".

So every run locks every partition in the plan, plus their indexes. That is tens of thousands of locks.

Each backend (connection process) has only a few fast-path lock slots (quick private lock slots). Up to PostgreSQL 17 there were always 16. PostgreSQL 18 started to size them from `max_locks_per_transaction`.

Every other lock goes to the shared lock table. LockManager LWLocks (small internal locks) protect the parts of that table. Sessions wait for those internal locks, so the CPU is idle while delay rises fast.

If you push harder, the lock table itself runs out of shared memory.

How to prove it:

- `pg_stat_activity` shows `wait_event = 'LockManager'`.
- `pg_locks`, grouped by process ID, shows a few `fastpath` locks and thousands of others.
- `pg_stat_statements` with `track_planning` on shows planning time against run time.

**2. Production architectural fix**

1. **Make pruning happen during planning.**
   - Calculate the dates in the app and pass them as values. Do not use `now()`.
   - Pass `tenant_group` together with `tenant_id`.
   - For the role of this workload, set `plan_cache_mode = force_custom_plan`. Then each run plans against a few partitions and locks only those. This is cheap when pruning works.
2. **Use PostgreSQL 18 or later.** Version 18 added faster locking for queries that use many tables, and cheaper planning with many partitions. `max_locks_per_transaction` cannot be changed on flexible server without a restart. The default is 64 on 18 and 128 on 19 (19 is in preview on flexible server). The 19 notes say the new default only gives the same capacity as before. Raising it helps with hundreds of tables, not 40,000.
3. **Redesign the partitions.** This is the lasting fix.
   - Partition by time only, in larger steps: weekly or monthly, based on the data volume. Aim for hundreds of partitions, not tens of thousands.
   - Remove the second level by customer. A `(tenant_id, event_time)` B-tree index on each partition keeps one customer's data easy to find.
   - To remove old data, use `DETACH PARTITION ... CONCURRENTLY` (allowed, because there is no default partition), then `DROP`.
4. **Split by customer across servers only if one server is not enough.** Elastic clusters (managed Citus) support row-based sharding (splitting rows across nodes) on `tenant_id`. A query for one customer then goes to one node. Learn says rebalancing is online.
5. **Move without stopping.** Write new events to the new table. Copy old data one day at a time. Meanwhile, read through a `UNION ALL` view. Drop old partitions in small batches: dropping 40,000 at once takes 40,000 locks in one transaction.
6. **Safety checks.** Set a limit on the number of partitions in design review. Alert on LockManager waits and on planning time.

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
| Force custom plans | Locks only the partitions that remain | Planning on every call. Cheap only if pruning works |
| Raise `max_locks_per_transaction` | More fast-path slots on PostgreSQL 18 and later | A restart and more shared memory. No help at 40,000 |
| Larger time partitions, customer index | Few partitions, simple removal of old data | Bigger partitions to vacuum. Deleting one customer becomes `DELETE` in batches |
| Elastic clusters split by customer | More capacity by adding nodes, and routing for each customer | Limits on queries across nodes, and more nodes to run |

#### Follow-up question and quick answer

> **Follow-up:** The second level existed so that one large customer could be deleted at once when their contract ends. How do you keep that?
>
> **Quick answer:** Give only the few very large customers their own table, or their own schema with schema-based sharding on Elastic clusters, and let everyone else share. Remove small customers with batched, slowed `DELETE`s. The many small customers rarely justify 39,000 partitions.

> 🔗 **Go deeper:** [Declarative partitioning](#db-postgres-scale/h-declarative-partitioning-one-logical-table-many-physical-ones) · [Elastic clusters](#db-postgres-scale/h-elastic-clusters-when-one-server-isn-t-enough) · [Q591. Date partitioning that slowed customer queries](#sa-m12/h-q591-date-partitioning-that-slowed-customer-queries)

### Q631. Online monthly partitioning with a global payment reference

> **Scenario.** A payments company must split its live 5 TB transaction table into monthly partitions, to manage keeping time and vacuum, with no write outage. A payment reference must stay unique everywhere, but it is not part of the partition key. Which migration path do you choose, and how do you keep it unique?

> **The idea:** A unique rule on a partitioned table must include the partition key. To keep another column unique everywhere, you need a separate place for it.

#### Architectural answer

**1. Root cause / core challenge**

Two PostgreSQL rules conflict here.

1. **No conversion in place.** The docs say clearly that you cannot turn a normal table into a partitioned one. You either attach the existing table to a new partitioned parent, or copy the rows into a new table.
2. **Unique rules must contain the partition key.** On a partitioned table, every unique or primary key constraint must include all columns of the partition key. This is because each partition's index checks uniqueness only inside that partition. So `UNIQUE (payment_reference)` is not possible on a table partitioned by `created_at`. `UNIQUE (payment_reference, created_at)` promises less: the same reference could appear once in March and again in April.

There are hidden costs. The primary key becomes `(id, created_at)`. So every foreign key that points at transactions must also carry `created_at`. At 5 TB, any step that scans or rewrites under an ACCESS EXCLUSIVE lock (blocks everything) is an outage.

Before you start:

- list the foreign keys that point at the table, in `pg_constraint`;
- confirm that `created_at` is NOT NULL;
- time the index build and the validation on a point-in-time restore (a copy of the database).

**2. Production architectural fix**

I attach the live table as one "legacy" (old data) partition, because this way moves no data.

1. **Prepare online, over some hours, while writes continue.**
   - Build a unique index on `(id, created_at)` CONCURRENTLY. ATTACH uses an equal, valid index and does not build one under a lock (docs).
   - Add `CHECK (created_at < '2027-02-01') NOT VALID`. Adding it takes a short ACCESS EXCLUSIVE lock, so set a short `lock_timeout`. Then run VALIDATE CONSTRAINT. That needs only SHARE UPDATE EXCLUSIVE, so writes continue during the 5 TB scan.
   - Create the partitioned parent with the same columns, primary key `(id, created_at)` and monthly partitions from February 2027.
2. **Switch in one short transaction.** Rename the old table, attach it `FROM (MINVALUE) TO ('2027-02-01')`, then rename the parent. The valid CHECK lets ATTACH skip its check scan (docs). Do it in January, before the limit date, with `lock_timeout` and retries.
3. **Keep the reference unique everywhere with a registry table.** Create a table that is not partitioned, `payment_reference_registry`. Its primary key is `payment_reference`. It also holds the transaction's `id` and `created_at`.
   - A trigger on the parent (AFTER INSERT, for each row) writes the registry row in the same transaction. A duplicate fails on the registry key and rolls back both rows, whatever code did the insert.
   - Do not allow updates to the reference. Copy the old references into the registry in slow batches. Meanwhile, the old table's own unique index covers the old rows.
4. **Removing old data.** Drop months with DETACH PARTITION ... CONCURRENTLY, then DROP TABLE. Remove the matching registry rows in the same job. The legacy partition is dropped whole when it is old enough, or a maintenance job empties it, oldest month first.
5. **Safety checks.** Alert if the partitions for the next three months do not exist. Compare the registry rows with the table. Old months are now frozen once and then stay quiet.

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

The other way is logical replication (copying row changes) into a new partitioned table on another server. The docs confirm that the target table on a subscriber can be partitioned. I would choose it only if one very large legacy partition is not acceptable, or if the move is also a major version upgrade.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Attach the live table as a legacy partition | No data moves. One lock of about a second | A 5 TB partition until it ages out or is emptied. The primary key and foreign keys change |
| Logical replication into a new partitioned table | Clean partitions from the first day | Days for the first copy, WAL held by the slot, double storage, sequences, switch over |
| Registry table plus trigger | Real uniqueness across all partitions | One extra insert and index for each payment. One more large table to vacuum and clean |

#### Follow-up question and quick answer

> **Follow-up:** Can you avoid the registry by putting the month inside the reference?
>
> **Quick answer:** Yes, if you control the reference format. Partition on a simple `txn_month` column. Make every reference contain its month, and add a CHECK that the two match. Then `UNIQUE (payment_reference, txn_month)` is unique everywhere, because a duplicate must go to the same partition. But this does not work for references created by card schemes or partners.

> 🔗 **Go deeper:** [Declarative partitioning](#db-postgres-scale/h-declarative-partitioning-one-logical-table-many-physical-ones) · [Splitting a 2-billion-row table](#db-schema-migrations/h-splitting-a-2-billion-row-table) · [Lock-timeout DDL and the two-step constraint](#db-schema-migrations/h-5-postgresql-lock-timeout-ddl-with-retries-and-the-two-step-constraint)

### Q632. Right-sizing pgaudit for a PCI DSS assessment

> **Scenario.** A card company turned on pgaudit (audit logging) for every statement type for a PCI DSS card security check. Log costs are now more than the database, writes are 25% slower and role changes are lost in the noise. How do you redesign auditing to cover what the assessor needs at sensible volume, and prove nothing was missed?

> **The idea:** Audit logging is extra work on the write path. Log what the assessor needs, not everything, and keep proof that logging was on.

#### Architectural answer

**1. Root cause / core challenge**

pgaudit is the audit logging extension. `pgaudit.log = ALL` logs all of this:

- every SELECT and INSERT on the payment approval path;
- every SET from pooled connections;
- the catalogue queries of drivers and tools (`pgaudit.log_catalog` is on by default).

The backend (connection process) writes each log line while it runs the statement. So logging is part of the write path. Learn warns that a large log volume adds a big performance cost.

That is the 25%. Diagnostic settings then send it all to Log Analytics, where you pay for each GB received. A few ROLE events a week are lost among billions of READ lines.

Know the limits of pgaudit before you promise anything:

- logging is best effort, and is not part of the transaction;
- superusers cannot be audited reliably;
- statements after a transaction has failed are not audit logged.

How to prove it: count audit lines by class and user in KQL (the Azure query language). Then replay a sample of production traffic in staging with pgaudit on and off.

**2. Production architectural fix**

1. **Start from the requirement, not the tool.** PCI DSS Requirement 10 is about logging and watching access to system parts and cardholder data. It includes:
   - admin actions;
   - changes to accounts and sign-in;
   - failed access attempts;
   - access to the audit log itself;
   - protecting and keeping these logs.

   Make a coverage table (event, then log source) and agree it with the QSA (the approved PCI assessor). Not every row needs pgaudit. The application logs record which customer's card was viewed.
2. **Make session auditing smaller.**
   - Set `pgaudit.log` to `ROLE, DDL`. Learn says flexible server does not accept the minus sign shortcut, so list the classes one by one.
   - Set `pgaudit.log_catalog = off`.
   - Keep `log_parameter` off. It would write the parameter values, including card data, into the logs. Then the log workspace would fall under PCI rules too.
   - Learn notes that the ROLE class hides passwords in CREATE and ALTER ROLE. `log_statement = ddl` logs them as plain text. Never use `log_statement` for this.
3. **Use object auditing for cardholder tables.** Set `pgaudit.role` to an auditor role that cannot sign in (NOLOGIN). Grant it SELECT, UPDATE and DELETE on only those tables. pgaudit then logs only statements that use them. Object auditing covers only SELECT, INSERT, UPDATE and DELETE. For named accounts of people, add full session auditing for each role. Do this if your admin role can set pgaudit settings for a role on flexible server (check first).
4. **Record sign-ins.** Turn on `log_connections` and `log_disconnections`. Entra sign-in logs cover the issue of tokens.
5. **Fix the log pipeline.**
   - Learn's examples query AzureDiagnostics, which does not support the Basic or Auxiliary plans. In resource-specific mode, server logs go to `PGSQLServerLogs`. Azure Monitor lists it as supporting both. With the new smaller volume, the Analytics plan is affordable and keeps alerts simple.
   - Add a second destination for long keeping: a storage account with an immutability policy (files cannot be changed or deleted).
6. **Prove that nothing was missed.**
   - **Test signal (canary).** A job runs every hour under its own identity. It reads a test row in a cardholder table, then grants and revokes a test role. Alert if the matching AUDIT lines do not arrive.
   - **Setting changes.** A change to a server setting is an Azure operation in the Activity Log. Alert on any change to `pgaudit.*` or `shared_preload_libraries`.
   - **Upgrades.** Learn says a major version upgrade drops pgaudit and creates it again, without keeping its settings. Run the canary as part of every check after an upgrade.
   - **Cut lines.** Azure Monitor does not capture log messages over 65 KB.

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

- **Object auditing covers less.** It misses a new cardholder table until someone grants it to the auditor role. Add that grant to the migration checklist and to a CI (build pipeline) check.
- **Application logs hold part of the proof.** The assessor must accept that split, so agree it early.
- **Plans and keeping time.** The Analytics plan costs more per GB than Basic or Auxiliary, but supports full alerts. Storage that cannot be changed is cheap but slow to search. It is an archive, not a way to detect problems.

#### Follow-up question and quick answer

> **Follow-up:** The assessor asks how you know that a database administrator did not turn auditing off for an hour.
>
> **Quick answer:** Changing a pgaudit setting is an Azure operation. The Activity Log records it outside the database, an alert fires on it, and RBAC (role-based access) only gives the right through a short, just-in-time activation. The hourly canary would also show a gap, so give the assessor both records with the change ticket.

> 🔗 **Go deeper:** [WORM audit logs](#fin-compliance/h-worm-audit-logs-the-tape-nobody-can-rewind) · [PCI DSS scope reduction](#fin-compliance/h-pci-dss-scope-reduction-never-touch-the-card-number) · [Immutable audit logs](#llmops-governance/h-immutable-audit-logs)

### Q633. Governing postgres fdw and dblink on production

> **Scenario.** An energy company's data team asks for postgres_fdw and dblink on production flexible servers, so reports can join five databases. Security finds plain text passwords in user mappings and one link to a server outside the company tenant. How do you control which extensions are allowed, and what do you offer the data team instead?

> **The idea:** A link between databases stores a way to sign in and opens a network path. Allow extensions by list, and offer a safer way to report.

#### Architectural answer

**1. Root cause / core challenge**

One request hides two risks. (postgres_fdw and dblink are extensions that let one database query another.)

1. **Saved passwords.** For users who are not superusers, postgres_fdw signs in with a saved password. It is saved in a user mapping (the link's login settings) in the system catalogue. The `pg_user_mappings` view hides that option from most users, but not from:
   - the mapped user, if they own the foreign server (the definition of the remote database) or have USAGE on it;
   - the server owner, for PUBLIC mappings;
   - superusers.

   So the users of a link can usually read its password. And dblink connection strings are often inside functions and jobs. Treat every such password as stolen.
2. **A way out from inside the database.** A foreign server is an outgoing connection from the database itself. `INSERT INTO remote_table SELECT ...` moves data out with no application code, no DLP (data loss prevention) and no outbound proxy. The link to another tenant is a ready way to steal data, even if nobody has used it yet.

There are other costs. Joins across servers fetch rows in batches (`fetch_size` is 100 by default) and put load on the live transaction servers. Learn also says these two extensions are not supported by an in-place major version upgrade on every version.

How to prove the risk:

- list these objects on all servers (code below);
- read the flow or firewall logs for outbound traffic on ports 5432 and 6432;
- check the Activity Log for changes to `azure.extensions`.

**2. Production architectural fix**

1. **Contain it today.** Drop the external foreign server and its mappings. Change every mapped password on the remote side. Search the remote logs for use of those accounts.
2. **Control extensions as code.** On flexible server, an extension must be on the allow list in the `azure.extensions` setting before anyone can create it (Learn). The platform team owns that value in Bicep, in three levels:
   - **Default:** for example pgaudit, pg_stat_statements, pgcrypto.
   - **Restricted:** postgres_fdw and dblink, only as an exception, with an owner and an end date.
   - **Never:** extensions that are never allowed.

   A custom Azure Policy checks the setting. A nightly scan compares `pg_extension` and `pg_foreign_server` with the approved list.
3. **Close the network path.** Learn says these extensions need outbound connections, and recommends virtual network integration. When the server is inside your subnet, NSG (network security group) outbound rules block ports 5432 and 6432, except to approved database subnets. Send the other outbound traffic through Azure Firewall where your network design supports it.
4. **Give the data team something better than fdw in production.**
   - **Fabric mirroring** (fully released) copies each database into OneLake (Fabric's storage). There the team can join all five, with access controlled by Entra. Learn's limits:
     - PostgreSQL 14 or later;
     - three mirrored databases per server by default, six at most;
     - a restart to set `wal_level = logical`;
     - tables need a primary key or unique index, or they use the costly REPLICA IDENTITY FULL (the whole old row is logged);
     - partitioned tables cannot be mirrored.
   - **A reporting flexible server** fed by logical replication (copying row changes), with one schema per source, if they need PostgreSQL SQL. fdw may run there, read-only, where a problem cannot damage production.
5. **If a production link stays as an exception,** map it to a remote role that can only read and has the least rights. The platform team owns the mapping, and changes the password from Key Vault. Remove USAGE from everyone else. PostgreSQL 18 added SCRAM pass-through (`use_scram_passthrough`), which saves no password. It needs SCRAM sign-in on both connections and the same SCRAM secrets. So it does not suit users who sign in with Entra. Check if flexible server supports it.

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
| Fabric mirroring | No passwords saved in Postgres. Joins run away from the primaries | A restart, plus slots and WAL on each source. Limits on types and tables. A Fabric capacity to run |
| Reporting server through logical replication | Full PostgreSQL SQL. fdw is kept in one safe place | One more server to run. Schema changes and sequences handled by hand |
| fdw as an exception in production | Fastest for the data team | Saved secrets, a way out for data and a block on upgrades. Needs an end date |

#### Follow-up question and quick answer

> **Follow-up:** The data team says mirroring is too slow for an hourly operations report. Can they keep one fdw link?
>
> **Quick answer:** Measure first. Mirroring sends changes in batches. By default it waits 30 seconds between batches when idle, so data is usually minutes old, not hours. If a link is still needed, put it on the reporting server, not on a production primary. Give it an owner, a review date and an outbound rule that names the one target.

> 🔗 **Go deeper:** [Fabric mirroring: zero-ETL replication](#de-oltp-ingestion/h-fabric-mirroring-zero-etl-replication) · [Azure Firewall and egress control](#sec-zero-trust/h-azure-firewall-and-egress-control) · [Hub firewall egress or per-spoke NAT Gateway](#sa-m03/h-q149-hub-firewall-egress-or-per-spoke-nat-gateway)

## High availability, read replicas, upgrades and storage (Q634–Q640)

These cases are about staying up, recovering and upgrading. They also cover how extra copies and storage behave under load.

### Q634. Row-by-row import under zone-redundant HA

> **Scenario.** A freight company turned on zone-redundant high availability (HA) on its flexible server. Its nightly import saves each of 30 million rows separately, and now takes nine hours, not three, while reads are the same. What does HA add to each save, and how do you fix the import without going back to same-zone HA?

> **The idea:** With zone-redundant HA, each commit waits for a copy in another zone. Saving one row at a time pays that wait millions of times.

#### Architectural answer

**1. Root cause / core challenge**

Learn describes the commit (save) path exactly:

1. The primary (main server) writes the commit to its WAL (change log).
2. It streams the WAL to the standby (the waiting copy).
3. It confirms the write only after the standby's storage has saved it.
4. The application's commit returns only after that confirmation.

This extra round trip adds delay to every commit. Reads are not affected. With zone-redundant HA (high availability across zones), the round trip goes between availability zones. Learn says the effect depends on the workload, server size and region.

The import uses one thread and commits 30 million times. So its run time is just the delay per commit × 30 million:

- Before: 3 h = 10,800 s ÷ 30M = 0.36 ms per row.
- After: 9 h = 32,400 s ÷ 30M = 1.08 ms per row.
- So HA adds about 0.72 ms to each commit: one round trip between zones, plus one save on the other side.

A loop that does one row after another multiplies every delay. If the import program runs in a different zone from the primary, every statement also pays network time between zones.

How to prove it: take samples of `pg_stat_activity` for the import session. Most samples should show the `SyncRep` wait event, which means waiting for the synchronous standby to confirm. Then compare the time per commit on a restored copy with and without HA.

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

1. **Change how much work one commit does.** The PostgreSQL docs say COPY is almost always faster than INSERT, even batched INSERT. They also say that committing each row alone does a lot of work for each row.
   - Load the file with binary COPY into a staging (temporary holding) table.
   - Move the rows into the target in transactions that handle sets of, say, 50,000 rows (illustrative). That is 600 commits, not 30 million: under a second of HA waiting, not about six hours.
2. **Make it safe to restart.** Use insert-or-update (upsert) on the business key with ON CONFLICT. Record the last finished batch in a progress table, in the same transaction as the batch. Then a failed run continues from the last committed batch.
3. **Staging table type.** UNLOGGED is faster, but it is not replicated and is emptied after a crash. So it is empty after a failover. Use it only if the job loads it again on restart.
4. **Run a few workers at the same time**, each on its own key range. Their commit round trips then overlap. Watch IOPS and the WAL rate.
5. **Run the import program in the primary's zone.** After an unplanned failover, use a planned failover to move the primary back to its preferred zone (a Learn tip).
6. **What not to do.**
   - Do not turn HA off.
   - Do not plan to relax `synchronous_commit`. Learn lists it as read-only on flexible server, and `on` is the only allowed value. Even if a session could relax it, the imported rows would lose the promise of no data loss.
7. **Safety checks.**
   - Learn says the standby usually replays WAL at 40 MB/s, and up to 200 MB/s on larger sizes. A WAL burst above that makes any failover during the import take longer. So slow the workers to stay below it.
   - Alert on the import duration, and when the HA status is no longer Healthy.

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

- **Batch size.** Larger batches mean fewer round trips. But a failure has more work to repeat, and long transactions hold back vacuum (clean-up).
- **Staging.** It costs space and a second write. It gives speed, a chance to check the data and clean restarts.
- **Parallel workers.** They shorten the total time but raise the WAL rate. That can make failover longer and increase replica lag.
- **Same-zone HA.** It would also reduce the delay, but you lose protection against a zone failure. That is a business decision, not a performance fix.

#### Follow-up question and quick answer

> **Follow-up:** Why not raise `commit_delay` to group the commits?
>
> **Quick answer:** `commit_delay` only waits when at least `commit_siblings` other transactions are active, so that several commits share one WAL save. An importer with one thread has no others, so there is nothing to group, and the delay only adds time elsewhere. Change how much each commit does instead.

> 🔗 **Go deeper:** [The write-ahead log](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first) · [Backfilling in batches with throttling](#db-schema-migrations/h-backfilling-in-batches-with-throttling) · [Azure Database for PostgreSQL replication](#sd-replication-sharding/h-azure-database-for-postgresql)

### Q635. Application recovery after an HA failover

> **Scenario.** In an unplanned HA failover, a car insurer's standby accepts writes within about two minutes, but its price quote API fails for eight. Logs show broken pooled connections, retries with no wait and pods still using the old address. Explain what the app must do to recover as fast as the database.

> **The idea:** The database can fail over faster than the app notices. Drop dead connections, retry with growing waits and look up the address again.

#### Architectural answer

**1. Root cause / core challenge**

The database did its part. Learn quotes 60–120 seconds for a zone-redundant failover. It then updates the DNS record, so the same host name points at the IP address of the new primary (the old standby). Three faults in the application turn two minutes into eight.

1. **Dead pooled connections.** Connections kept in the pool still point at the old IP. If that machine disappeared, no reset message arrives. So the connections are "half open" (they look alive but are not). Each one is found dead only when a request uses it. That request waits until Npgsql's Command Timeout (30 seconds by default). Npgsql's Keepalive is off by default, so idle connections are never tested.
2. **DNS caching on the way.** A lookup can pass through a cache on the node, CoreDNS, your own forwarders or DNS Private Resolver, and the private DNS zone. .NET does not cache DNS itself. So any layer that caches longer than the record's TTL (time to live) keeps giving the old address.
3. **Retries with no waiting.** Every pod retries at the same time. So the new primary starts and gets a flood of TLS and sign-in handshakes. Timeouts cause more retries, and the flood keeps the API failing long after the database is ready.

How to prove it:

- a timeline for each pod of the first successful connection after the failover;
- `dig` from a pod, to see the IP and TTL that it gets;
- Npgsql errors separated into timeouts and refusals;
- the server's connection metrics.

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

1. **Find dead connections quickly.** Set Npgsql `Keepalive`, so idle connections are tested. Set a short connect `Timeout`. Set a `Command Timeout` that matches the API's deadline. Lower `Connection Lifetime` (3,600 seconds by default), so connections are replaced.
2. **Empty the pool at once, not bit by bit.** On the first failure at connection level, call `NpgsqlDataSource.Clear()`. That means an `NpgsqlException` that is not a `PostgresException`. Npgsql documents that Clear closes idle connections, and marks busy ones to close when they return to the pool. Every new connection then looks up DNS again.
3. **Retry politely.**
   - Wait longer after each try (exponential backoff), add randomness, and stay inside a deadline for each request. Also use a circuit breaker (stops calls for a while) that returns 503 with Retry-After and does not queue threads.
   - Learn's reconnect advice (wait 5 seconds, then wait longer each time, up to 60) suits background workers. A price quote API needs shorter waits, with a limit and randomness.
   - With EF Core, `EnableRetryOnFailure` depends on `NpgsqlException.IsTransient`. Your own transactions must run inside the execution strategy ([Q462](#sa-m10/h-q462-retrying-strategy-rejects-explicit-transactions)).
   - For writes, use Learn's pattern of a unique ID created by the client, so a retried quote is not saved twice ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)).
4. **Fix DNS from end to end.** Connect by the full server name (FQDN), never by IP. Check every caching layer, so that none caches longer than the record's TTL. Measure the TTL that you really get.
5. **Keep liveness probes (the "is this pod alive?" checks) away from the database.** If not, a failover restarts all pods.
6. **Practise it.** Use Learn's forced failover in staging, and in production at a quiet time. Measure downtime as the application sees it, as Learn advises. Wait 15–20 minutes between failovers. Set a target, for example recovery within 30 seconds after the database accepts writes (illustrative).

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

- **Short command timeouts** find dead connections quickly. But they can also stop real slow queries. Give report endpoints their own data source with its own timeout.
- **Emptying the pool** causes many handshakes at once. Randomness spreads them out. Keepalives add very little traffic.
- **Circuit breakers** fail fast but reject requests. Combine them with a reduced mode, such as approximate quotes from a cache, if the business accepts it.

#### Follow-up question and quick answer

> **Follow-up:** You use the built-in PgBouncer on port 6432. Does it not hide the failover from the application?
>
> **Quick answer:** No. Learn says PgBouncer runs on the server's virtual machine and restarts on the new primary, so the host name and port stay the same. But every client connection drops and must be made again. The same rules apply: detect fast, empty the pool and reconnect with random waits, because a flood of reconnects can hit PgBouncer just as hard.

> 🔗 **Go deeper:** [Retries done right](#services-resilience/h-retries-done-right) · [Static HttpClient pinned to a drained primary](#sa-m10/h-q466-static-httpclient-pinned-to-a-drained-primary) · [DNS TTL choices](#sd-networking/h-dns-ttl-choices)

### Q636. HA standby versus one replica for everything

> **Scenario.** A clothing shop's CFO asks why the company pays for an HA standby that serves no traffic. They propose one read replica for both reports and failover, with a second region planned. Compare HA standby, same-region replica and other-region replica on data loss (RPO), recovery time (RTO), cost and daily work, and advise a design.

> **The idea:** An HA standby and a read replica solve different problems. Compare how each commits data, who triggers failover and whether you can read from it.

#### Architectural answer

**1. Root cause / core challenge**

The three kinds of copy are different in how a commit finishes, who starts the failover, and what you may do with them while they wait.

- **HA standby.** Learn says the service "synchronously commits data to both the primary and standby". So a commit waits for both. Zone-redundant HA (high availability) fails over automatically, with no data loss, in 60–120 seconds. You cannot use the standby for reads. It has the same vCores, storage and network as the primary. You pay for idle capacity, and you get RPO 0 (no data lost) with no person involved. Minor version maintenance also updates the standby first and then fails over, which reduces planned downtime.
- **Read replica.** It uses asynchronous physical replication (the primary does not wait) through a replication slot. Learn says lag is "a few seconds to minutes". It can grow to hours under heavy writes. Promotion (making it the primary) "isn't automatic": a person must decide. A forced promotion loses whatever had not arrived yet. Replicas support neither HA nor backups. Promoting one also turns off HA on the old primary.
- **One replica for two jobs pulls in two directions.** Reports need long queries. On a hot standby, those queries either get cancelled by replay conflicts, or, with hot standby feedback on, hold back vacuum on the primary. Lag is highest when month-end reporting is heaviest, which is exactly when your RPO (possible data loss) is worst. Also, "promote to primary server" needs the replica to have exactly the same tier and storage as the primary. So you cannot make it smaller for reports.

**How to prove it:** chart the Read Replica Lag metric over a full month, including month-end. Its highest value is the RPO you would really have. Then time a practice promotion, including the time to decide. Compare it with a forced HA failover, measured from the client.

**2. Production architectural fix**

1. **Write down targets for each kind of failure.**
   - Zone or server failure: RPO 0, RTO (time to recover) about 2 minutes, automatic.
   - Region failure: RPO equals the replica lag. RTO is the time to decide plus the promotion. Learn quotes about 1–3 minutes for a planned promotion, before DNS and app reconnects.

   Get the business to approve these.
2. **Keep zone-redundant HA on the primary.** Test it with a forced failover at a quiet time.
3. **Move reports (BI) to their own replica in the same region, sized for reporting.** It is not a failover target, so it can be larger or smaller than the primary. The report tools connect to its host name directly.
4. **Add the disaster recovery (DR) replica when the second region arrives.**
   - Give it the same tier, storage and shared memory settings as the primary.
   - Create the writer and read-only **virtual endpoints** (fixed names that follow the roles). Put the read-only one on the DR replica, because promotion needs it there. There is only one read-only endpoint, so the report tools must not use it.
   - Promotion does not carry over the built-in PgBouncer, Entra authentication or HA. Turn the first two on in advance. Put "enable HA" in the runbook.
5. **Safety checks.** Alert when lag is above the agreed RPO, and on HA health status. Practise a region failover every quarter. [Q594](#sa-m12/h-q594-half-size-geo-secondary-throttles-the-primary) shows the Azure SQL version of the sizing trap.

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
| HA standby | 0 / about 1–2 min, automatic | A second server, same size | Little: repairs itself, test once a year |
| Report replica | Not a DR copy | One server, sized for reports | Cancelled queries, effects on vacuum |
| Replica in another region | Lag / decision plus promotion | A full-size server plus data transfer between regions | Runbook, practice runs, turn HA on again |

If an outage of a region for a few hours is acceptable, geo-redundant backup with geo-restore is the cheaper DR step. It takes longer to recover, but no server sits waiting.

#### Follow-up question and quick answer

> **Follow-up:** Promotion takes 1–3 minutes. Why not remove HA and depend on the DR replica?
>
> **Quick answer:** The 1–3 minutes starts only after a person decides, and at 03:00 that decision takes much longer. Asynchronous replication also loses the lag in a forced promotion, so RPO is never 0. Today you have an automatic zone failover with no data loss. You would swap it for a manual region failover with data loss. Every normal server failure would become a disaster event.

> 🔗 **Go deeper:** [RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) · [Read replicas](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere)

### Q637. Weekly reindex, lagging geo-replica, permanent storage growth

> **Scenario.** A wealth manager rebuilds large indexes every Sunday, and its replica in another region falls six hours behind. Those nights, main storage grows by itself by 800 GB, and finance asks why the bill stays high after the lag clears. What links replica lag to main storage? How do you change both maintenance and replica design?

> **The idea:** A replica that falls behind makes the primary keep its **WAL**. A large index rebuild creates that backlog, and storage grows to hold it.

#### Architectural answer

**1. Root cause / core challenge**

Four steps are linked in a chain.

1. **A rebuild writes a very large amount of WAL** (change log). REINDEX writes the whole new index into WAL. REINDEX CONCURRENTLY also keeps the old and new copies on disk until it swaps them. Rebuilding several large indexes in one night makes as much WAL as a week of business.
2. **The slot holds that WAL.** Flexible server replicas use replication slots. Learn says WAL files "are only deleted once received at the replica". The link between regions and the replica's single replay process cannot keep up. So lag rises to six hours, and the primary (main server) keeps every WAL file during that time.
3. **Storage grows and never shrinks.** The disk grows to the next Premium SSD size. Learn says that is "always double in both size and cost". Learn is also clear that storage can change "only up, not down". The replica must have at least as much storage as the primary, and autogrow must be on for replicas too. So the replica's disk grows as well, and the bill doubles twice.
4. **No limit can be set.** On flexible server, `max_slot_wal_keep_size` is read-only at -1. If storage gets close to the 95% read-only limit, the service itself may drop the slot and go back to shipping log files.

When the lag clears, the WAL is reused but the disk size stays. So finance pays for the peak.

**How to prove it:**

- Put the Transaction Log Storage Used and Max Physical Replication Lag charts for Sunday night on top of each other.
- Measure the WAL for each rebuild using the difference between LSNs (positions in the WAL).
- Check the Activity Log to see who or what made the storage bigger. Learn says autogrow does not start during high WAL use, so it may have been a manual change.

**2. Production architectural fix**

1. **Rebuild only the bloated indexes** (the ones with much wasted space). Measure how full the leaf pages are with `pgstatindex` (pgstattuple), and check that the extension is on your allow list. Rebuild only indexes below an agreed limit. B-tree deduplication (storing repeated keys once) in version 13 and later makes many "weekly" rebuilds useless.
2. **Spread the work and add a check.** Rebuild one index per night with REINDEX INDEX CONCURRENTLY. Before the next one starts, a job checks that replica lag and kept WAL are within their limits.
3. **Choose the storage size on purpose.** The highest amount of kept WAL is about WAL per hour times the worst number of lag hours. Buy that space once. Do not let autogrow double the disk at 02:00.
4. **Fix the replica itself.**
   - Give it spare IOPS (disk operations per second). Replay uses one process, so disk delay matters.
   - Premium SSD v2 lets you tune IOPS separately. But moving to it needs a point-in-time restore or a replica promotion, not an online switch.
   - If the business accepts hours of data loss (RPO), a geo-redundant backup is cheaper than a replica that is six hours behind.
   - Learn's own fix for long heavy writes is to drop and create the replica again. That leaves no disaster recovery (DR) while the geo base backup copies.
5. **Get the money back, if it is worth it.** A smaller disk means a new server of the right size. You fill it by logical replication and then switch over. Compare the cost of that switch with the storage you would save. Check the current docs for which size a restore lets you choose.
6. **Safety checks.** Alert on storage above 80% and lag above 5 minutes. These are Learn's own examples. Add a cost (FinOps) alert on storage scaling events in the Activity Log.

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

- **Rebuilding only some indexes** keeps a little bloat, for much less WAL, IOPS and lag. It needs a measurement job.
- **Storage bought in advance** costs more in quiet weeks. But it is a decision, not a surprise.
- **A replica created again after maintenance** clears lag fast, but leaves hours with no DR.
- **A geo backup instead of a replica** is cheaper and has no slot. But RPO and RTO (data lost and recovery time) rise to hours.
- **Moving to a new server to shrink** saves storage for ever, for the cost of one switch. It is worth it only when the waste is large and will last. See [Q576](#sa-m12/h-q576-nightly-rebuild-everything-job-on-business-critical) for the same habit on Azure SQL.

#### Follow-up question and quick answer

> **Follow-up:** Why not limit how much WAL the slot keeps, so the primary stops storing so much?
>
> **Quick answer:** On flexible server `max_slot_wal_keep_size` is read-only. Even where you can set it, a slot cancelled by the limit means a full rebuild of the replica, which takes hours for a geo base backup. You would swap a storage bill for a time with no DR, so reduce the WAL at the source and make maintenance wait when lag is high.

> 🔗 **Go deeper:** [The write-ahead log](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first) · [Bloat and how to measure it](#db-postgres-mvcc/h-bloat-what-it-is-and-how-to-measure-it)

### Q638. Five-minute write spikes at the IOPS ceiling

> **Scenario.** A sports app's live score backend sees write time jump from 3 ms to 300 ms every five minutes while CPU stays at 40%. Storage figures show disk operations (IOPS) stuck at the paid limit during each jump. What does the database do on that cycle? Do you tune it, buy more IOPS or both?

> **The idea:** A **checkpoint** saves changed pages to disk on a regular cycle. It can cause bursts of writes that hit your disk limit.

#### Architectural answer

**1. Root cause / core challenge**

The database is **checkpointing** (saving all changed data to disk). Two effects hit the disk together.

1. **Writing the changed pages.** The checkpointer process writes every buffer (memory page) changed since the last checkpoint. `checkpoint_completion_target` spreads that work over the time between checkpoints. But a final forced save (fsync) still comes at the end.
2. **Full-page writes.** The PostgreSQL docs say "the first modification of a data page after each checkpoint results in logging the entire page content". Live scores change the same busy pages again and again. So each checkpoint starts a burst of 8 KB page copies in WAL (change log). Commit saves wait behind that burst. That is how 3 ms becomes 300 ms. CPU stays at 40% because the work is waiting on the disk, not calculating.

**Why the exact five minutes is a clue.** Azure's default `checkpoint_timeout` is **600 s**, not the community default of 300 s. So a five-minute cycle means one of two things:

- Someone set 300 s, often copied from an on-premises server.
- Or checkpoints are *requested* because `max_wal_size` fills up every five minutes. Learn notes that the default `max_wal_size` is calculated when the server is created, and is not updated when the disk grows.

**How to prove it:**

- In `pg_stat_checkpointer` (PostgreSQL 17 and later, `pg_stat_bgwriter` before that), compare `num_timed` (started by time) with `num_requested` (started by need).
- Look in the server log for "checkpoints are occurring too frequently".
- Measure WAL per period using LSN (WAL position) differences.
- Check which limit you are hitting. Learn says the compute size sets the maximum IOPS (disk operations per second). So the machine's limit may apply before the disk's limit.

**2. Production architectural fix**

Do both, in this order. Tuning removes the part you caused yourself. Then you buy IOPS for what is left.

1. **Make checkpoints start by time, and less often.**
   - If most are requested, raise `max_wal_size`. Use Learn's LSN difference method, until at least 90% are started by time.
   - If the timeout is 300 s, raise it to 900 s (an illustrative value).
   - Keep `checkpoint_completion_target` at 0.9, the Azure default.
   - All three settings can change without a restart.
2. **Measure again for a full match day.** Fewer checkpoints mean fewer full-page copies. Busy pages are also written once per period, not again and again. Expect the spike to get smaller, not only to move.
3. **Then buy IOPS if there is still little spare.**
   - On Premium SSD, IOPS scaling lets you set IOPS above the free level and change it later, within the limits of the compute size.
   - Premium SSD v2 gives 12,000 IOPS free at 400 GiB or more, up to 80,000. You can change IOPS up to four times in 24 hours.
   - Moving to v2 needs a point-in-time restore or a replica promotion, not an online switch.
4. **Safety checks.**
   - Turn on checkpoint logging.
   - Alert on a long high IO percentage.
   - Set `max_wal_size` again each time you change the storage size.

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

| Change | Gain | Cost |
|---|---|---|
| Longer `checkpoint_timeout` | Fewer page copies and saves | Longer recovery after a crash (Learn warns about this). More WAL kept on disk |
| Bigger `max_wal_size` | Checkpoints start by time and are spread evenly | Disk space for WAL between checkpoints |
| Extra IOPS on Premium SSD | Quick, and you can undo it | A cost every month. Limited by the compute size |
| Premium SSD v2 | High IOPS, set separately from size | A migration. At most four changes a day |

If you only buy IOPS, you pay for a cycle that you created yourself. If you only tune, it fails when the normal write rate is already more than the disk can do.

#### Follow-up question and quick answer

> **Follow-up:** After tuning, checkpoints come every 15 minutes, but the last minute of each still shows a smaller spike. What is it?
>
> **Quick answer:** That is the forced save (fsync) at the end of the checkpoint. It pushes to disk the pages written earlier that are still in the operating system cache. `checkpoint_flush_after` would make this smoother, but it is read-only on flexible server. The spike may still reach the limit. Then your normal write rate needs more IOPS, and that is a good reason to buy them.

> 🔗 **Go deeper:** [The write-ahead log](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first) · [Server parameters on flexible server](#db-postgres-mvcc/h-6-server-parameters-on-flexible-server)

### Q639. PostgreSQL 13 to 18 in 30 minutes

> **Scenario.** A money transfer company runs a 4 TB, 24x7 database on PostgreSQL 13, now in paid Extended Support. It must reach 18 with at most 30 minutes of downtime. Compare an upgrade in place with a blue-green switch using logical replication. Include replicas, CDC slots, extensions and planner statistics.

> **The idea:** An upgrade is more than new software. Downtime, replicas, change streams, extensions and statistics all need a plan and a practice run.

#### Architectural answer

**1. Root cause / core challenge**

The facts in the question are correct. Learn says servers on 13 were moved into Extended Support (paid support after the normal end) automatically on 1 August 2026, with billing from 1 September 2026. The hard part is the 30-minute limit, because the work around the switch matters as much as the downtime.

- **In place.** This uses `pg_upgrade`. It can go from 13 straight to 18, because Learn says you can skip versions. Its downtime depends mainly on the size of the catalogue (objects, large objects, extensions) and on long transactions at shutdown, not mainly on the 4 TB. Learn gives no figure.
- **Blue-green.** You build a new version 18 server (green) next to the old one (blue). You copy the data with native logical replication. The switch takes minutes, but the copy runs for days and has its own limits.

**How to prove it:** run Upgrade Validation Checks, which cause no downtime. Then upgrade a copy made by point-in-time restore, and time it from start to end.

**2. Production architectural fix**

| Concern | In-place upgrade | Logical blue-green |
|---|---|---|
| Downtime | Shutdown, automatic backup, pg_upgrade, restart. Practise it | Stop writes, wait for lag to reach zero, sync sequences, point the apps to green: minutes |
| Read replicas | Must be deleted first, also those in other regions. A geo base backup of 4 TB then takes hours, with no disaster recovery during that time | Build them on green before the switch |
| HA | Turned off during the upgrade, turned on again after (needs capacity) | Turned on for green in advance |
| CDC slots | The validation check reports them. pg_upgrade copies slots only from version 17 onwards, so the connector starts again on a new slot | A new slot on green at the moment writes stop |
| Extensions | Drop pg_repack, hypopg, pg_partman. orafce is blocked from source 13. pg_failover_slots is blocked for target 18, so use the built-in slot sync | Install the target versions in advance |
| Statistics | Learn says run ANALYZE after. Postgres 18's pg_upgrade keeps most statistics but not CREATE STATISTICS objects. Check what Azure does | ANALYZE green before the switch |
| Way back | None after success. Point-in-time restore to a new server loses later writes | Reverse replication from 18 to 13 |
| Blockers | Few | Every table needs a primary key or replica identity. Schema changes, sequences and large objects are not copied |

**The blue-green runbook (steps):**

1. Set `wal_level=logical` on blue. It needs a restart, so book a short window.
2. Load a schema-only dump into green. Green can use Premium SSD v2 (v2 does not support version 13).
3. Publish all tables and subscribe. The 4 TB copy runs for hours or days while the slot holds WAL (change log). So plan the storage.
4. Stop all schema changes until the switch.
5. Build HA and replicas on green, then run ANALYZE.
6. At the switch: block writes and wait for lag to reach 0. Run `setval` for every sequence (number generator). Then let Debezium read up to the last LSN (WAL position).
7. Point the apps to green. Start the connector on green without a new full copy. Check its snapshot modes.
8. Start reverse replication, and keep blue for one week.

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

**Recommendation:** use blue-green for a 24x7 payments system, and practise it twice. Choose in place only if the practice copy finishes well inside 30 minutes. You must also accept the time without replicas and CDC (change data capture) while they are rebuilt.

**3. Key trade-offs**

- **In place** is simple and needs no second server. But the downtime risk is real, and you have no disaster recovery while the replicas are rebuilt.
- **Blue-green** gives minutes of downtime, a way back and statistics that are ready. It costs two servers for weeks, a stop on schema changes, and work on primary keys and large objects.
- Every week on 13 still costs Extended Support. Moving early is better than moving perfectly.

#### Follow-up question and quick answer

> **Follow-up:** Twelve tables have no primary key. Do you set REPLICA IDENTITY FULL?
>
> **Quick answer:** Only for small tables. With FULL, every update and delete logs the whole old row, and the subscriber finds the row by scanning the table, so a large table falls behind. For large tables, add a primary key first: build the unique index CONCURRENTLY, then attach it as the key, weeks before the copy starts.

> 🔗 **Go deeper:** [The cutover runbook](#db-cloud-migrations/h-step-6-the-cutover-runbook) · [Rollback with reverse replication](#db-cloud-migrations/h-step-7-instant-rollback-with-reverse-replication)

### Q640. PostgreSQL 14 end of life under PCI

> **Scenario.** A UK pension administrator has 30 flexible servers on PostgreSQL 14 that handle card data (PCI). Community support ended in November 2026, but Azure still lists 14 as supported, so the product owner sees no need to upgrade this year. What do you tell the risk committee? How do you set a version rule that works at the next end of life?

> **The idea:** A version being listed isn't the same as getting community fixes. Know each end date, and plan the next upgrade before it arrives.

#### Architectural answer

**1. Root cause / core challenge**

The product owner thinks that "listed" means "patched" (still getting fixes). All the dates are published:

| Date | Event | Source |
|---|---|---|
| 12 Nov 2026 | Last community release of 14. It has now reached end of life | postgresql.org |
| 31 Jan 2027 | Azure standard support for 14 ends | Learn |
| 1 Feb 2027 | Automatic, paid Extended Support starts. It runs to 11 Nov 2029 | Learn |

What changes after these dates:

- **Extended Support covers little.** It covers security patches, critical bug fixes and technical support. It does not cover general bug fixes or minor version upgrades. Learn lists a free billing month only for versions 11–13, so check if 14 gets one.
- **One Learn page says more.** Its section covers retired versions. It says that once the community retires a version, Azure "stops applying bug or security patches to the database engine". Azure still patches the host and operating system.
- **Other limits.** Azure may stop a server that is exposed to a critical vulnerability. Uptime SLAs do not cover downtime caused by engine bugs. No new extensions arrive.

The two Learn pages disagree about the time between the community end of life and Extended Support. The committee needs Microsoft's written answer about that time, not a guess.

**The compliance side.** PCI DSS v4.0.1 expects critical security patches to be installed quickly (requirement 6.3.3). It also expects a yearly review of technologies, including plans for vendor end of life (requirement 12.3.4). Confirm the exact wording with your QSA (PCI assessor). "The engine vendor no longer releases fixes" will probably become an audit finding.

**How to prove the risk:** list all 30 servers with version and owner using Resource Graph. Then compare the PostgreSQL security advisories since 12 November with what they run.

**2. Production architectural fix**

**What to tell the committee.** Present it as a risk with dates:

- The community stopped releasing patches on 12 November.
- From 1 February 2027, any engine fixes come only through paid Extended Support, which is security only.
- Every server still on 14 then has a regular extra charge (see the pricing page. No figures here).
- The recommendation: upgrade to 18, which has Azure standard support until 14 November 2030. Treat Extended Support as an exception with a date and an owner, not as the plan.

**The upgrade programme for the 30 servers:**

1. Run Upgrade Validation Checks on every server now. They cause no downtime.
2. Remove the blockers. Extensions blocked for target 18 include azure_ai, azure_storage, pg_diskann and pgrouting. pg_repack, hypopg and pg_partman must be dropped and created again.
3. Upgrade in stages: development, test, production without card data, then production with card data (PCI).
4. Use in-place upgrades for most servers (14 can go straight to 18). Each one must first pass a timed practice run on a point-in-time restore copy.
5. Use logical blue-green (a new server beside the old one) only where the downtime limit requires it. In both cases, replicas must be deleted and built again.

**A rule that still works at the next end of life:**

- **Allowed versions.** Production runs only on one of the two newest GA (fully released) major versions on Azure. Never run production on a preview. PostgreSQL 19 is in preview in a few regions.
- **Time plan.** Start 18 months before the community's last release. Finish non-production by 12 months before, and production by 6 months before. A yearly round keeps every server within one major version.
- **Proof.** A monthly Resource Graph report goes into the risk register and the 12.3.4 review.
- **Design rules that make upgrades easy.** Every table has a primary key. No large objects. Extensions only from an approved list. Replica sizes are kept in code.
- **Exceptions.** Extended Support needs a named owner, an end date and approval by the committee.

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

- **Upgrade now.** Work and downtime now. You keep engine fixes and pay no Extended Support.
- **Stay on Extended Support.** You buy time with a regular charge for security fixes only, and do the same upgrade later with less time left.
- **18 and not 17.** One more year of support. Check your extensions on it first.
- **A yearly upgrade round** costs a little every year, not one large and risky job every five years.

#### Follow-up question and quick answer

> **Follow-up:** Two servers depend on an extension that is not yet supported on 18. What now?
>
> **Quick answer:** Upgrade those two to the newest version the extension supports, 17 if it works there. That keeps them in standard support, and you record an exception with a date to reach 18. If no supported version works, they go into Extended Support with an owner and an end date, while the team replaces the extension.

> 🔗 **Go deeper:** [Go/no-go criteria](#db-cloud-migrations/h-go-no-go-criteria) · [Patching](#az-ops-hybrid/h-patching)

## Logical replication, CDC and Elastic clusters (Q641–Q650)

**Logical replication** sends row changes to another system. These cases cover what it doesn't copy, what it keeps on disk and how to scale out.

### Q641. Identity sequences left at 1 after cutover

> **Scenario.** An online marketplace moved from PostgreSQL 14 to 18 with logical replication and switched at 03:00. By 03:04, orders fail with duplicate key errors on every table with an identity column, though row counts matched exactly. What did replication not copy? What belongs in a switch checklist?

> **The idea:** Logical replication copies rows, not the current position of **sequences**. Move them forward before the new server takes writes.

#### Architectural answer

**1. Root cause / core challenge**

Logical replication copies **rows**, not the **state of sequences** (number generators). The PostgreSQL 18 docs say it clearly: sequence data is not replicated. The values in identity and serial columns arrive as part of each row.

But the sequence itself on the subscriber (the receiving server) still shows its start value. The docs add that before you switch to the subscriber, you must move the sequences forward yourself.

So at 03:00 every identity sequence on the version 18 server was still at 1. The first insert asked for `nextval()`, got 1, and clashed with the primary key. Row counts matched because all the rows were there. A row count cannot see a sequence.

PostgreSQL 19 changes this. It was released on 19 November 2026 and is in preview on flexible server. Its release notes list logical replication of sequence values:

- A publication (the list of what to send) can now publish `ALL SEQUENCES`.
- `ALTER SUBSCRIPTION ... REFRESH SEQUENCES` updates the subscriber's values to match the publisher's (the sending server).

The 19 docs say the publisher must run 19 or later. They also say the sync runs only when you run a command. So the values differ again as the publisher moves on.

A move from 14 to 18 cannot use it at all. Even on 19, it would be a step in the switch, not a background feature.

How to prove it:

- The server logs show SQLSTATE 23505, "duplicate key value violates unique constraint".
- On the target, `pg_sequences.last_value` is NULL or very small, while `max(id)` in each table is in the millions.

The docs also list schema changes (DDL), large objects and materialized views as not replicated.

**2. Production architectural fix**

1. **Get orders working again in minutes.** On 18, move every sequence that belongs to a column past the table's highest value, with some extra margin. The script below creates the statements. It covers identity and serial columns, because `pg_get_serial_sequence` finds both. Send the failed requests from 03:00–03:04 again, using the order API's idempotency keys (keys that stop double processing).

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

2. **Check for reused IDs.** Suppose a table had deleted its newest rows. Then an insert after the switch may reuse an ID that the source already gave out. That ID may still be in emails or other systems. Compare the IDs created after 03:00 with the source's `pg_sequences.last_value`, and give new IDs to any duplicates.
3. **Find sequences that belong to no column.** Some sequences are called by `nextval()` in code or default values, but no column owns them. The script misses them. Copy those from the source's `pg_sequences.last_value` plus a margin.
4. **Write the runbook (steps) in this order.**
   - **Weeks before:**
     - Stop schema changes, or apply each change to both sides, then compare the schemas.
     - Move large objects to `bytea` or Blob Storage.
     - List the materialized views to refresh, the roles and grants, and the tables without a replica identity (see [Q642](#sa-m13/h-q642-publication-for-all-tables-blocks-legacy-updates)).
   - **Check the data:** compare checksums of each table over ranges of keys, not only row counts.
   - **Switch:**
     - Stop writes on version 14.
     - Wait until the subscriber's received LSN (WAL position) equals the source's current LSN.
     - Copy every sequence from the source, plus a margin.
     - Run ANALYZE on the target and turn off the subscription.
     - Change the connection strings, allow writes, and test one insert on each identity table.
   - **Way back:** reverse replication from 18 to 14 needs its own sequence step before you go back.
5. **Safety rule.** A check script fails the switch if any sequence's `last_value` is below its column's `max()`. It runs in every practice, and in production it blocks "allow writes".

**3. Key trade-offs**

- **Source value or target maximum:** the source's `last_value` also covers IDs given to rows that were later deleted, so prefer it. Then compare it with the target's `max()`.
- **Margin size:** a bigger margin is safer if writes were not fully stopped. It also leaves a visible jump in order numbers. On int columns, check first how many numbers are left.
- **Stopping writes:** a stop of one or two minutes makes the copy exact. Switching without a stop needs a large margin and a comparison step.

#### Follow-up question and quick answer

> **Follow-up:** In a practice run, one table on the target already had a higher `max(id)` than the source's sequence. How?
>
> **Quick answer:** Something wrote directly to the subscriber, such as a test job or an early copy of the app. Then the copy is different from the source, and the apply process stops at the first conflict. Give application roles no write access to the target until the switch, and alert on errors when the subscription applies changes.

> 🔗 **Go deeper:** [The cutover runbook](#db-cloud-migrations/h-step-6-the-cutover-runbook) · [Instant rollback with reverse replication](#db-cloud-migrations/h-step-7-instant-rollback-with-reverse-replication) · [Publications and slots](#de-oltp-ingestion/h-postgresql-logical-replication-wal-publications-and-slots)

### Q642. Publication for all tables blocks legacy updates

> **Scenario.** A manufacturer's platform team creates a publication FOR ALL TABLES on its business database to feed a report copy. Minutes later, the factory app starts failing on updates and deletes to a dozen old tables, though no code changed. What broke writes on the main database, and how do you roll out logical replication safely?

> **The idea:** To send updates and deletes, a table needs a way to identify each row. Without one, publishing it makes those writes fail.

#### Architectural answer

**1. Root cause / core challenge**

A publication (the list of tables to send) does more than listen. It changes what every write to a published table must log.

- **What the publication covers.** `FOR ALL TABLES` includes every table in the database, also tables created later. By default it publishes INSERT, UPDATE, DELETE and TRUNCATE.
- **What UPDATE and DELETE need.** To publish them, a table needs a **replica identity** (the column that identifies a row), so the subscriber can find the row. By default that is the primary key.
- **What happens without one.** The PostgreSQL docs cover a table with replica identity `NOTHING`, or `DEFAULT` with no primary key. Such a table cannot support UPDATE or DELETE in such a publication. Trying one "will result in an error on the publisher".
- **What the application sees.** The error says "cannot update table ... because it does not have a replica identity and publishes updates", with a hint to set REPLICA IDENTITY. INSERTs still work, because they need no identity.

So the factory floor half works. It can create work orders, but cannot change or delete lines in the old tables that have no key. One change to the database settings changed the write rules for every session.

How to prove it:

- The server logs (PGSQLServerLogs) show that error message from the moment the publication was created.
- The query below lists the same dozen tables.

Be careful: Debezium's `publication.autocreate.mode` is `all_tables` by default. A connector that starts with a powerful role creates the same trap, without anyone typing `CREATE PUBLICATION`.

**2. Production architectural fix**

1. **Restore writes now.** Run `DROP PUBLICATION`. It only changes the catalogue, so writes work again at once. Then drop the reporting subscription's slot, or it keeps WAL (see [Q643](#sa-m13/h-q643-orphaned-slot-fills-storage-to-read-only)). Changing the publication to `publish = 'insert'` also lets writes work. But then the report copy becomes wrong with no warning. So dropping is better.
2. **List the tables that cannot publish updates.**
3. **Decide for each table.**
   - **It has a natural unique key with NOT NULL columns:** build a unique index `CONCURRENTLY`, then set `REPLICA IDENTITY USING INDEX`. The docs require the index to be unique, not partial, not deferrable, and only on NOT NULL columns. Or make it the key with `ADD PRIMARY KEY USING INDEX`. If a column allows NULL, this scans the table to set it NOT NULL.
   - **It has no key at all:** add a bigint identity column in a planned window. This rewrites the table.
   - **It must be replicated and cannot get a key:** use `REPLICA IDENTITY FULL` as a last choice. See the trade-offs.
   - **Logs that only get new rows:** put them in a publication for inserts only.
   - **Not needed for reports:** leave them out.
4. **Publish on purpose.** List the tables one by one, and do not use `FOR ALL TABLES`. Then tables added later stay out until someone reviews them.
5. **Treat publications as schema changes.**
   - Only the migration pipeline's role can create or change publications.
   - A check before deployment fails if any table in a publication for updates and deletes has no usable identity.
   - A CI (build pipeline) check requires a primary key on every new table.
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
| Primary key or unique index identity | Least extra WAL, and the subscriber finds rows fast | Index build and NOT NULL scan. May need a decision on the key design |
| REPLICA IDENTITY FULL | Works on any table today | The old row is logged on every update and delete. The docs warn that finding rows on the subscriber can be "very inefficient" without a suitable index |
| Publication for inserts only | No identity needed | The copy misses corrections and deletes |
| Read replica instead | No publications or identities at all | The whole server is copied, read-only, with no changing or filtering |

#### Follow-up question and quick answer

> **Follow-up:** Why not set REPLICA IDENTITY FULL on all twelve tables and create FOR ALL TABLES again?
>
> **Quick answer:** It lets writes work today. But then every update and delete logs the whole old row, and each change applied on a large table with no key needs a scan, so lag grows. The next table without a key that someone creates breaks writes again, so fix the keys and publish from a list.

> 🔗 **Go deeper:** [Publications and slots](#de-oltp-ingestion/h-postgresql-logical-replication-wal-publications-and-slots) · [Zero-downtime schema changes](#db-schema-migrations)

### Q643. Orphaned slot fills storage to read-only

> **Scenario.** A shop group removed a Debezium connector that streamed to Event Hubs but never dropped its replication slot. Over five weeks, storage grew from 1 TB to 4 TB, and at 02:10 on a Saturday the server became read-only. How do you recover quickly, and which safety rules stop an abandoned slot doing this again?

> **The idea:** A **replication slot** tells the server to keep change logs until the reader takes them. An abandoned slot fills the disk.

#### Architectural answer

**1. Root cause / core challenge**

A logical slot (a saved read position) is a promise to a reader that has not come back yet. PostgreSQL keeps every WAL (change log) file from the slot's `restart_lsn` position onwards. It also keeps the slot's `catalog_xmin`, so vacuum cannot clean dead rows in the system catalogue. Five weeks of WAL built up.

Three Azure facts turned slow growth into an outage.

1. **No limit on WAL.** Learn's settings table says `max_slot_wal_keep_size` is read-only at -1 on flexible server. So there is no limit on what is kept.
2. **Autogrow reaches a wall.** On Premium SSD, autogrow always doubles the disk: 1 TiB, then 2, then 4. Learn says autogrow does not start when the disk would pass the 4,096 GiB limit. Passing it is a manual change that takes the server offline.
3. **Read-only at 95%.** The server becomes read-only at 95% used, or when less than 5 GiB is free.

Learn also says the service may drop an unused logical slot when storage passes a limit that it does not state. It did not save this server. So treat it as a last chance, not as a control.

Learn also warns that slots that nobody reads raise the risk of transaction ID wraparound (running out of IDs).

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
- **Max Logical Replication Lag**, a default metric, has risen for five weeks.
- `pg_replication_slots` shows the slot with `active = false`.

**2. Production architectural fix**

1. **Recover (minutes).**
   - Confirm that nobody owns the slot any more: no Kafka Connect config, consumer group or pipeline uses it.
   - Learn's documented way out of read-only is to run `SET SESSION CHARACTERISTICS AS TRANSACTION READ WRITE` in your session. Then drop the slot and Debezium's publication.
   - The WAL can be removed at the next checkpoint. Watch Transaction Log Storage Used fall.
   - Confirm that `default_transaction_read_only` is off again. Learn does not say clearly that this happens automatically, so open a support case if it stays on.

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

2. **Do not grow to 8 TiB as the first step.** Passing 4,096 GiB takes the server offline, and Learn says storage only grows, never shrinks. You already pay for 4 TiB until you move to a new server with dump and restore or replication. Decide that cost separately.
3. **After recovery,** check the age of datfrozenxid and the bloat (wasted space) in the catalogue. Autovacuum can now clean what the held `catalog_xmin` blocked.
4. **Safety checks.**
   - **Alerts:**
     - Max Logical Replication Lag above a WAL limit, such as 50 GB for 30 minutes (illustrative).
     - Transaction Log Storage Used.
     - Storage percent at 80%.
     - Maximum Used Transaction IDs.
   - **Slot list job:** a scheduled query pages when any slot is inactive and keeps more than the limit. It finds the owner from a naming rule for slots (team, system, ticket).
   - **Shutdown procedure for a connector:** stop the connector, drop the slot, drop the publication and the signal or heartbeat tables, and check that the lag metric falls. Debezium's docs say `slot.drop.on.stop` is only for testing, so drop the slot yourself.
   - **Database limits:** PostgreSQL 18's `idle_replication_slot_timeout` would cancel idle slots. It is not in flexible server's published replication settings, so check before you depend on it. Until then, automation and paging must do the job.
   - **Quiet live connectors:** Debezium heartbeats keep the slot moving forward.
   - **Autogrow upper limit:** a preview REST setting limits autogrow. It limits cost but brings read-only sooner, so the alert must fire first.

**3. Key trade-offs**

- **Drop or move forward:** dropping is instant and permanent. A connector that does come back needs a new full copy.
- **Dropping inactive slots automatically:** it prevents outages, but can break a paused reader with no warning. Drop automatically only slots tagged as not critical, and page for the others.
- **Keeping 4 TiB:** it costs money every month. Moving to a smaller server is a full project.

#### Follow-up question and quick answer

> **Follow-up:** Why not move the slot forward instead of dropping it?
>
> **Quick answer:** `pg_replication_slot_advance` frees the WAL and keeps the slot. That suits a reader that will come back and can accept, or fill in later, the skipped changes. For a connector that is shut down, it only keeps the trap ready, so drop it.

> 🔗 **Go deeper:** [The slot that filled the disk](#de-oltp-ingestion/h-the-slot-that-filled-the-disk) · [Who is holding the horizon?](#db-postgres-mvcc/h-1-who-is-holding-the-horizon-one-query-four-suspects)

### Q644. CDC slot lost on HA failover

> **Scenario.** A finance company sends data changes (CDC) from flexible server to Kafka. The stream stops after a zone-redundant failover. The connector says its slot is missing on the new main server. Recreating it means copying 3 TB again or losing ledger events. What happened, and how do you make CDC survive failover?

> **The idea:** High availability keeps your data, but a logical slot may not move with it. Check what survives failover for your version and settings.

#### Architectural answer

**1. Root cause / core challenge**

HA (high availability) keeps your **data**, not your **slots**. (A slot is a saved read position for a change stream.) The standby replays WAL synchronously, so no committed ledger row was lost. Learn says a zone-redundant failover finishes in 60–120 seconds with no data loss.

But a logical slot is state that lives on one server: a position plus the kept WAL. Learn's HA page is clear:

- **PostgreSQL 16 and earlier:** slots are not kept after a failover unless you load **pg_failover_slots** and set `hot_standby_feedback = on`.
- **PostgreSQL 17 and later:** slot sync is built in. It needs `sync_replication_slots = on` and `hot_standby_feedback = on`. Only slots created with the **failover** option are copied to the standby.

So one of two things happened. The server ran 16 or earlier without the module. Or it ran 17+ and the slot was created without `failover = true`. Debezium's `slot.failover` is false by default.

Learn adds a trap: `pg_replication_slots` on the primary cannot tell you whether the standby has the slot. Only the metric **logical_replication_slot_sync_status** (1 or 0) can. It is sent only when `metrics.collector_database_activity` is on.

The risk of a gap is real. Debezium's docs say the connector creates a missing slot automatically. A new slot starts at the current LSN (WAL position) and cannot go back to the old position. So events can be skipped with no warning. This connector stopped instead, which is the better failure.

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

1. **Close the gap without reading 3 TB again.**
   - Note T0, the source time of the last event in Kafka.
   - Create the slot yourself with failover enabled. Restart the connector from its saved offsets (positions).
   - Then send a signal for an **incremental snapshot** (a partial copy done in pieces). Limit it from T0 minus a safety margin to T1, on an indexed `created_at`. Debezium's signalling docs confirm that streaming continues while an incremental snapshot runs.
   - Snapshot rows arrive as read events. Consumers insert or update by event ID, so overlap with streamed events does no harm.
2. **Know what a snapshot cannot give you.** It returns the current state of each row, not each change in between. For a ledger that only adds rows, that is complete. For tables that change, such as balances, you get only the final state. So later systems must work out the history from the ledger.
3. **Compare independently.** For each account, compare counts and sums in that time window, source against target. Even better, give each ledger event a sequence number per account. Then consumers can find gaps without trusting CDC (change data capture). For the outbox side of this, see [Q212](#sa-m05/h-q212-outbox-relay-polling-a-90-million-row-table).
4. **Make the next failover harmless.**
   - **PostgreSQL 17+:** set the two settings above and Debezium's `slot.failover=true`. Debezium's docs also ask for `synchronized_standby_slots` on the primary. Check whether flexible server offers it for its managed standby.
   - **16 or earlier:** load pg_failover_slots, or plan the major version upgrade.
5. **Safety checks.**
   - Alert when the sync status metric stays at 0, and delay planned maintenance until it shows 1.
   - Page on any slot created outside the pipeline.
   - Run a forced failover in pre-production every quarter, and check that no ledger sequence number is missing.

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
| Failover slots | CDC continues after a failover | Slot settings to manage. Dead rows are kept a little longer on the primary |
| Waiting for the standby before sending (`synchronized_standby_slots`) | The consumer is never ahead of the standby | A little more CDC delay |
| Filtered incremental snapshot | Minutes of rows, not 3 TB | Final state only. Needs an indexed filter column |
| Full new snapshot | Simple and complete | Hours of load on the source and a flood of messages in the topic |

#### Follow-up question and quick answer

> **Follow-up:** With slot sync on, the next failover produced a burst of duplicate events. Is that a bug?
>
> **Quick answer:** No. The standby's copy of the slot is updated from time to time. So it can be a little behind the consumer's last confirmation, and the new primary sends again from there. CDC delivers at least once. So consumers remove duplicates by event ID or LSN, as in [Q291](#sa-m06/h-q291-debezium-re-snapshot-after-uncompacted-connect-topics).

> 🔗 **Go deeper:** [Debezium into Event Hubs](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol) · [Debezium, Azure SQL CDC and Event Hubs](#messaging-outbox/h-7-variant-b-debezium-azure-sql-cdc-and-event-hubs)

### Q645. TOASTed synopsis missing from change events

> **Scenario.** A media company streams its content list through Debezium into a search index. After a release that only updates view counts, thousands of titles show a placeholder text instead of their summary, though the summary never changed. What does PostgreSQL leave out of change events, and what does each fix cost in WAL?

> **The idea:** Large unchanged values aren't logged again on update, so change events may leave them out. Getting them back costs extra WAL or app logic.

#### Architectural answer

**1. Root cause / core challenge**

PostgreSQL leaves out **large values that are stored outside the row and have not changed**.

- **TOAST (large value storage).** When a row is wider than about 2 kB, TOAST compresses the large values and moves them out of the row. Long summaries (synopses) are kept in the TOAST table, and the row holds only a pointer.
- **What an update logs.** The docs say an UPDATE that does not change a value stored outside the row has no TOAST cost. So the value is not written again.
- **What logical decoding sends** (the process that turns WAL, the change log, into events). For that column, the pgoutput protocol sends a `'u'` marker: "unchanged TOASTed value (the actual value is not sent)".
- **What Debezium does with it.** With REPLICA IDENTITY DEFAULT, Debezium puts its `unavailable.value.placeholder` into the `after` part of the event. The default placeholder text is `__debezium_unavailable_value`.
- **What the sink (the receiver) does.** It uploads the whole document. So it wrote the placeholder over the real synopsis.

Only titles with long synopses broke. That is why it was "thousands" and not all. The release made the catalogue rows update much more often, because of a column that has nothing to do with the synopsis.

How to prove it:

- Search the topic for the placeholder text.
- Confirm that the table's `relreplident` is `'d'` (DEFAULT).
- Check that the affected rows have `pg_column_size(synopsis)` well above 2 kB.

**2. Production architectural fix**

1. **Stop the damage in the sink.** Remove any field equal to the placeholder, and send partial updates. An example is the `merge` action of Azure AI Search, which updates only the fields you send. Then refill the affected titles from the database. A Debezium incremental snapshot (a partial copy) limited to those IDs does this while streaming continues.
2. **Choose a lasting fix by its cost.**
   - **(a) Move the busy counter out.** Put `view_count` in a narrow `title_stats` table, one row for each title. The catalogue row then stops changing on every view. So there are no placeholder events and almost no extra WAL. Leave `title_stats` out of the search pipeline, or send counts to the index in batches.
   - **(b) The "reselect columns" post processor.** Debezium asks the source database again for placeholder or null columns on its include list. It adds no WAL. But it costs one primary key read for each affected event. The docs say it reads the column's *current* value. That is fine for search, where the latest value wins, and wrong for audit history.
   - **(c) `REPLICA IDENTITY FULL` on the catalogue table.** The docs say an old value stored outside the row is always logged, changed or not. Then every view count update writes the whole old row, with the synopsis, into WAL. Illustrative: 20 kB × 30 million updates a day ≈ 600 GB of extra WAL a day.
   - **(d) A consumer that keeps state.** A store organised by key, such as a Kafka Streams table, fills placeholders from the last known value. It adds no WAL. But it needs a first load and a store to run.
3. **Safety checks.**
   - A test of the pipeline updates a column that is not in TOAST, on a row with a 50 kB synopsis. It then checks that the search document has not changed.
   - Alert when the count of placeholders in the topic is above zero.
   - In design reviews, keep busy counters out of wide rows.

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
| Move the counter out | Lower than today | Schema and app change. A join, or a second way to update the index |
| Reselect post processor | None | A source read for each event. Gives the current value, not the old one |
| REPLICA IDENTITY FULL | The whole old row, with the synopsis, on every update and delete | Replica lag, larger backups, slower decoding |
| Consumer that keeps state and merges | None | A state store to load, run and recover |

Choose (a) if you own the schema, (b) if you cannot change it, and (c) only for small or rarely updated tables.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the synopsis column to STORAGE MAIN, so it stays inside the row and is always sent?
>
> **Quick answer:** The docs say MAIN still moves values out of the row as a last choice, so long synopses still drop out. Values that do stay in the row make every catalogue row wider, slow down scans, and go into WAL on every update anyway. Moving the counter out fixes the cause, but MAIN only moves the cost.

> 🔗 **Go deeper:** [HOT updates and fillfactor](#db-postgres-mvcc/h-hot-updates-and-fillfactor-the-update-that-skips-the-indexes) · [Debezium into Event Hubs](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol)

### Q646. Cross-region copy of 40 tables with weekly DDL

> **Scenario.** A port company needs an almost live copy of 40 tables in a second region for a partner website. The table designs change most weeks. Do you use logical replication between two flexible servers, Debezium through the Event Hubs Kafka endpoint or a cross-region read replica? How does each handle schema changes (DDL)?

> **The idea:** Each copy method treats schema changes differently. When tables change often, that difference decides more than speed does.

#### Architectural answer

**1. Root cause / core challenge**

The three options handle schema changes (DDL) in three different ways. The weekly schema change decides between them.

1. **Native logical replication** (built into PostgreSQL, copies row changes). Learn says it does not copy schema changes. PostgreSQL matches tables by full name and columns by name. Extra columns on the subscriber (receiving side) get their default values. But data that "does not fit into the table schema" makes replication fail until you fix it. Meanwhile the slot keeps WAL (change log) on the primary. So a missed migration becomes storage growth in region A.
2. **Debezium.** The connector cannot report schema change events. It learns new columns from the decoded data events. The JDBC sink with `schema.evolution=basic` only adds columns that allow NULL or have a default. It never drops columns, changes types or changes keys. You run the Kafka Connect workers yourself. Event Hubs only holds the topics, and the internal Connect topics there must be compacted (only the latest value per key is kept).
3. **Cross-region read replica.** It is an asynchronous physical copy, so schema changes arrive automatically. But it copies the *whole server*: every database and every user account. It is also read-only, so the partner website cannot have its own indexes or tables.

How to prove which fits:

- sort last quarter's migrations by type (add, drop, rename, type change);
- measure how much of the database the 40 tables are;
- list the indexes the website needs that the primary does not have.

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

I would choose **native logical replication** for a 40-table copy for partners with weekly schema changes. Choose Debezium only if other readers need the same stream. Choose the replica only if partners need almost the whole database.

1. **Prepare the publisher (the sending side).**
   - Set `wal_level=logical` (needs a restart) and `max_worker_processes` to at least 16, as Learn advises.
   - Create a separate role only for replication.
2. **Publish a clear list.** Name the 40 tables. Never use `FOR ALL TABLES`, which also takes future tables. Add column lists (PostgreSQL 15+) where partners should see only some columns.
3. **Build a subscriber in region B that the website team owns.**
   - Copy the schema with `pg_dump --schema-only`. Then add the website's own indexes, views and roles. Partners connect only here, through a private endpoint.
4. **One migration pipeline changes both sides, in order.**
   - Additions go to the subscriber first.
   - Drops go to the publisher first.
   - Renames and type changes use expand and contract: add the new column on both sides, fill it, move readers to it, then drop the old column later.
   - New tables need `ALTER PUBLICATION ... ADD TABLE`, then `REFRESH PUBLICATION`.
5. **Survive an HA failover.** On PostgreSQL 17 and later, Learn says slot synchronisation keeps only slots created with the failover option. So create the subscription with `failover = true`, and set `sync_replication_slots` and `hot_standby_feedback`.
6. **Safety checks.**
   - Alert on the metrics Max Logical Replication Lag, Storage Used and Transaction Log Storage Used.
   - Alert on `apply_error_count` in `pg_stat_subscription_stats`.
   - A CI (build pipeline) rule rejects any migration that renames or changes the type of a published column in one step.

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

| Option | How schema changes are handled | What is copied and seen | Parts to run |
|---|---|---|---|
| Native logical replication | By hand, in order. A mismatch stops the apply | Exactly 40 tables and the chosen columns | Slot, subscription, strict migration rules |
| Debezium through Event Hubs | The sink adds columns. Drops, renames and types are done by hand | Selected tables, plus a stream you can replay | Connect cluster, compacted topics, sink, keeping time |
| Cross-region read replica | Automatic | The whole server and all roles, read-only | Fewest, but no indexes only for the website |

Choose the replica when the 40 tables are most of the database. Then give access through a limited role and views created on the primary.

#### Follow-up question and quick answer

> **Follow-up:** A developer renames `berth_slot.eta` to `estimated_arrival` in one migration. What happens at 02:00?
>
> **Quick answer:** The publisher sends a column that the subscriber does not have, so applying stops and the slot keeps WAL on the primary. Fix it forward by adding the column in region B, then enforce expand and contract in CI.

> 🔗 **Go deeper:** [PostgreSQL logical replication: WAL, publications and slots](#de-oltp-ingestion/h-postgresql-logical-replication-wal-publications-and-slots) · [Debezium into Event Hubs over the Kafka protocol](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol) · [Q291](#sa-m06/h-q291-debezium-re-snapshot-after-uncompacted-connect-topics)

### Q647. National insurance numbers in a 30-day CDC stream

> **Scenario.** A bank streams customer tables to Event Hubs for analysis, kept 30 days, and a new national insurance number column joins the stream automatically. The privacy team also asks how deletion requests work while old values stay in the stream. How do you limit tables, columns and keeping time to follow the law?

> **The idea:** A publication can pick up new columns and tables by itself. Name exactly what may leave, and limit how long the stream keeps it.

#### Architectural answer

**1. Root cause / core challenge**

Nothing failed. The publication did exactly what PostgreSQL documents.

- **Why the column was sent.** If a table is published without a column list, "the publication will replicate all non-generated columns (including any added in the future)". And `FOR ALL TABLES` includes tables created in the future. Debezium does this by default: `publication.autocreate.mode` is `all_tables`, which creates a publication for every table.
- **The path it took.** Every customer update after the migration carried the value through WAL (change log), the slot and Debezium into Event Hubs. Then it went to every consumer group and any Capture files.
- **Why stopping it is not enough.** Event Hubs cannot delete a single event. Events leave only when their keeping time ends. Thirty days means the Premium or Dedicated tier (Learn: Standard allows at most 7 days, Premium and Dedicated 90).
- **Why compaction does not help.** It keeps the latest event for each key, using tombstones (delete markers). But Learn says it runs "non-deterministically", at times the service chooses. It is a rule for tidying up, not a tool for erasing data.

How to prove it:

- `pg_publication.puballtables` shows whether the publication covers all tables.
- `pg_publication_tables.attnames` shows the published columns (PostgreSQL 15+).
- Check the connector's `publication.*` settings.
- List the consumer groups and Capture destinations of the event hub.

**2. Production architectural fix**

1. **Contain it today.**
   - Pause the connector. Create a new publication that lists tables *and* columns.
   - Point Debezium at it with `publication.name`, and set `publication.autocreate.mode=disabled`. Then the connector can never make it wider again.
   - Add `column.exclude.list` as a second layer.
   - Include the replica identity columns (needed for updates and deletes), and practise the switch on a copy.
2. **Treat the 30 days already in the stream as an incident.** The DPO (data protection officer) decides if it must be reported.
   - Events cannot be deleted one by one. So copy the data again (a new snapshot) into a **new, clean event hub**. Move the consumers over. Then delete the old event hub and its Capture files.
   - Clean or rebuild the later tables that stored the column.
3. **Make the allow list the control.**
   - Every column of a published table gets a data class in the code repository.
   - CI (the build pipeline) fails a migration that adds such a column without a class.
   - A daily job compares `information_schema.columns` with `attnames` and alerts on differences.

   The PostgreSQL docs warn that column lists are not a security feature. So also lock down the rights and network path of the CDC (change data capture) role.
4. **Design the stream so data can be erased.**
   - **Send less.** The analytics side gets a replacement customer key, not direct identifiers.
   - **Crypto-shred** (erase by destroying the key). Encrypt any field that must be sent with a key for each customer, held in a protected key store. Deleting the key puts every copy in the stream, Capture and the data lake "beyond use". That is the test the ICO (the UK data regulator) applies to backups.
   - **Keep events for a shorter time**, only as long as consumers need to catch up, such as 7 days. Replay longer history from the lakehouse.
5. **Erasure procedure.**
   - Delete the row at the source. The delete event flows to later systems.
   - Destroy the key.
   - Add the customer to a block list that every replay applies.
   - Remove the copies in the data lake within the ICO's one month deadline for a reply.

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

- **Publication with column list.** The data never leaves the database. Every new column needs a planned change.
- **Debezium hashing (`column.mask.hash`).** This hides the identity only partly (pseudonymisation), and does not make data anonymous. There are not many possible national insurance numbers, so even a salted hash can be broken by trying them all.
- **Crypto-shredding.** Erasing becomes deleting one key. The cost is managing keys, and every consumer that may read the field must decrypt it.
- **Short keeping time.** Less data is exposed, but you have less history to replay.
- **PostgreSQL 19's `FOR ALL TABLES EXCEPT`.** It is still a block list: new tables are sent. An allow list is better.
- **Legal advice.** How to read UK GDPR (was this a breach, and does destroyed-key data count as erased) needs the DPO and lawyers, not the platform team.

#### Follow-up question and quick answer

> **Follow-up:** Why not just drop the column in a stream processor before analytics sees it?
>
> **Quick answer:** By then the value is already stored in the broker for 30 days. Filtering after the broker controls who reads it, not where it is stored. Stop it at the publication.

> 🔗 **Go deeper:** [Design erasure across CDC, lakehouse and backups](#de-interview-tier3/h-q42-a-uk-loyalty-member-asks-omniretail-to-erase-their-personal-data-it-s-in-postgresql-the-cdc-stream-bronze-silver-dimcustomer-history-gold-power-bi-extracts-chatbot-transcripts-delta-time-travel-and-backups-design-erasure) · [Audit snapshots, history and erasure](#de-delta-streaming/h-7-audit-snapshots-history-and-erasure) · [Debezium into Event Hubs over the Kafka protocol](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol)

### Q648. Scale up, replicas or Elastic clusters for 2,000 tenants

> **Scenario.** A B2B field service software runs one 64 vCore flexible server at 85% CPU for 2,000 customers, and load will double within a year. Do you scale up again, move reads to replicas or move to Elastic clusters, split by tenant_id? What must change in tables and queries first?

> **The idea:** Scaling up, adding read copies and splitting by tenant solve different limits. Check whether reads or writes fill the server.

#### Architectural answer

**1. Root cause / core challenge**

The maths first.

- 85% of 64 vCores is about 54 busy vCores.
- Doubled, that is about 109.

Your options:

- **Scale up.** Learn lists 96, 128 and 192 vCores (192 only on v6 sizes). In a simple straight-line estimate (illustrative), 192 vCores runs at about 57%. That gives room for **one** doubling, not two. Learn's size table also limits IOPS to 80,000 from the middle sizes up. And there is still one WAL stream, one vacuum workload and one lock manager.
- **Read replicas.** Learn says they "don't directly reduce write-capacity burdens", and they lag behind. They only help with the share of CPU used by reads that can accept old data.
- **Elastic clusters.** This is managed Citus, fully released (GA) since November 2025. It scales writes too, but only if queries are routed by `tenant_id` (customer ID). Learn requires the column "in each table, and in primary keys, foreign keys", and in joins and filters.

How to prove which path fits:

- Split the CPU in `pg_stat_statements` into writes, reads that can accept old data, and reads that must see your own latest writes.
- Tag telemetry with the customer ID. One customer with 30% of the load changes the answer (see [Q649](#sa-m13/h-q649-whale-tenant-pins-one-node-despite-rebalancing)).
- Count the queries that do not filter by customer.

**2. Production architectural fix**

1. **Buy spare capacity now.** Scale to 96 or 128 vCores. Learn documents near-zero-downtime scaling for HA servers. Check how much of the load is reads that can accept old data. If it is 40% or more, move reports, exports and search to a read replica behind a virtual endpoint (a fixed name).
2. **Start the customer key work on today's server.** Elastic clusters need it, and it also makes the current system safer.
   - Add `tenant_id` to every table with customer data, and fill it.
   - Make primary keys, unique constraints and foreign keys composite (more than one column), such as `(tenant_id, id)`.
   - Every join includes `tenant_id = tenant_id`.
   - In EF Core, add a global query filter, plus an analyser or test that fails on queries without it. Q476 shows how a filter can be skipped: [Q476](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers).
3. **Put every table in a class.**
   - Customer data is distributed (split across nodes) by `tenant_id` and colocated (related rows on the same node).
   - Shared lookup data (job types, SLAs, postcodes) becomes reference tables (a copy on every node).
   - Admin and billing queries across customers move to the replica, because otherwise they go to every node.
4. **Check the platform limits before you commit.** Learn lists:
   - PostgreSQL 17 and 18 only, and no major version upgrades yet;
   - up to 20 nodes through the portal, and no scale-in (removing nodes);
   - one database per cluster, and no automatic storage growth;
   - no Query Store, Query Performance Insight or automatic index tuning;
   - a single read replica;
   - migration by `pg_dump`/`pg_restore` or `pgcopydb`.

   Record your current performance figures before you move.
5. **Migrate and switch over.**
   - Practise on a full-size copy. Schema changes go to port 5432 (the coordinator node). The application uses 7432, or the load-balanced PgBouncer on 8432. Run `citus_rebalance_start()` after you add nodes.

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

| Option | What you get | What it costs |
|---|---|---|
| Scale up to 128–192 vCores | One doubling, no code change | The limits of one server stay. There is no next step after that |
| Read replicas | Moves reads that can accept old data away | Writes are not helped. Lag. You must route reads that need your own latest writes |
| Elastic clusters, split by rows | Writes and reads scale out, room to 20+ nodes | Schema and query changes. Citus feature limits. More nodes to pay for |

Advice: scale up and add a replica now, and do the customer key work now. Move once nearly all queries use a single customer and the practice run is clean.

#### Follow-up question and quick answer

> **Follow-up:** A third of your queries are admin screens that list overdue jobs of all customers. What happens on Elastic clusters?
>
> **Quick answer:** Each one goes to every shard (data piece), which is fine now and then but costly in large numbers. Serve them from a summary table that the application keeps up to date, or from the read replica or reporting copy. Never put them on the busy live transaction path.

> 🔗 **Go deeper:** [Elastic clusters: when one server isn't enough](#db-postgres-scale/h-elastic-clusters-when-one-server-isn-t-enough) · [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) · [Read replicas: take the reading elsewhere](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere)

### Q649. Whale tenant pins one node despite rebalancing

> **Scenario.** An Elastic cluster is split by tenant_id. One customer of a shop platform software now sends 40% of all queries, and its node runs at 95% CPU while others sit idle. Online rebalancing did not help. Why not, and how do you separate that customer without a full redesign?

> **The idea:** All rows for one tenant live on one shard. Rebalancing moves shards, but can't split a tenant that's too big.

#### Architectural answer

**1. Root cause / core challenge**

A shard (a slice of the data) is the smallest unit that can be placed on a node. One tenant (customer) ID can never be in more than one shard. A "whale" is one very large customer.

1. **The customer cannot be split.** Rows are placed by a hash of the distribution column (the column used to split data). So all the whale's rows go to one shard range, together with every other customer whose hash falls in it.
2. **Colocated shards (related shards kept together) move together.** Citus moves a shard "and shards co-located with it": orders, lines and payments move as one block.
3. **The rebalancer balances size, not CPU.** Its strategies balance by disk size or shard count, plus your own cost functions. A group that is small on disk but heavy on CPU already looks balanced. If it had moved, the 95% would have moved with it.

How to prove it:

- Set `citus.stat_tenants_track = 'all'` and read `citus_stat_tenants`. It reports query counts and CPU seconds for each customer in each period.
- Find the customer's shard with `get_shard_id_for_distribution_column`, then find its node in `citus_shards`.
- CPU for each node in Azure Monitor should match that placement.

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

1. **Relieve the node today.** Find the whale's heaviest statements (often one integration that asks again and again, or a missing index). Add a rate limit for this customer at the API, and cache its most used reads.
2. **Isolate the customer.** Learn's sharding table lists this for row-based sharding: "Can give specific tenant IDs their own shard group via `isolate_tenant_to_new_shard`". Use `CASCADE`, so the colocated tables split too. The Citus docs say the new shard is created **on the same node**. So isolation alone changes nothing yet.
3. **Give it a node of its own.**
   - Add one node. Learn says all nodes must use the same compute tier.
   - Move the whale's shard group there with `citus_move_shard_placement`, which moves the colocated shards with it. Learn describes rebalancing, which moves shards the same way, as online. Even so, practise it on a copy and watch replication lag.
4. **Keep it there.** Stop later rebalances from putting other customers on that node, or moving the whale back. Use a custom strategy through `citus_add_rebalance_strategy`, with a function that decides which shards may be on which node. Shape only — check what Elastic clusters exposes.
5. **If the whale alone is too big for one node.** Make every node bigger (all nodes are the same size). Move its reports to the cluster's single read replica. A separate cluster for that customer is the redesign that you are only delaying, not avoiding.
6. **Safety checks.**
   - Alert when one customer uses more than a set share of a node's CPU in `citus_stat_tenants`.
   - Isolate customers early, when they reach a usage level.
   - Keep limits for each customer in the product.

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

- **Query fixes and rate limits.** Cheapest and fastest. They need the customer to cooperate, or a term in the contract.
- **Isolate and move.** No schema change. You pay for a node that serves one customer.
- **Make all nodes bigger.** Simple. But every node grows to fix one customer, and you cannot remove nodes (no scale-in) to undo it.
- **Its own server or cluster.** Full separation. But you add a second place to route to, separate migrations, and reports across customers on two systems.
- **A different distribution column** (orders by order ID) spreads the whale, but related rows are no longer together. That is a redesign.

#### Follow-up question and quick answer

> **Follow-up:** Could you have prevented this when you chose the shard count?
>
> **Quick answer:** Not with the shard count, because one tenant ID always goes to one shard. What helps is planning for very large customers from the first day. Track usage for each customer, isolate customers above a size limit, and keep a spare node or a dedicated tier option in the product and the price list.

> 🔗 **Go deeper:** [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem) · [Rebalancing strategies](#sd-replication-sharding/h-rebalancing-strategies) · [Q551](#sa-m12/h-q551-month-end-grocery-tenant-swamps-a-260-database-pool)

### Q650. Schema-based or row-based sharding for 9,000 schools

> **Scenario.** A school management software with one schema per school wants to move 9,000 school schemas to Elastic clusters. One group wants sharding by schema to avoid code changes. The other wants sharding by row, adding tenant_id everywhere. Which do you choose, and how do reports across schools and the largest schools decide it?

> **The idea:** Sharding by schema needs fewer code changes, while sharding by row scales to more tenants. Cross-tenant reports and growth decide.

#### Architectural answer

**1. Root cause / core challenge**

"No code changes" is a real benefit. But three facts decide this question, and Learn's comparison of sharding (splitting data across nodes) states all of them.

1. **Number of tenants (customers).** Learn gives schema-based sharding (one schema per customer) a range of 1–10k tenants. It gives row-based sharding (split by a column) 1–1M+. With 9,000 schools and growth, you start near the top of the schema-based range.
2. **Reports across tenants.** "Parallel cross-tenant queries" is *No* for schema-based and *Yes* for row-based. A report over 9,000 schemas is 9,000 separate reads, each on one shard, joined together afterwards. Schema-based also does not allow foreign keys across distributed schemas. So shared data must be in a separate schema as reference tables (copied to every node).
3. **The largest tenants.** Both models keep one tenant on one node. Schema-based gives every tenant its own shard group by design. Row-based can do the same for chosen tenants with `isolate_tenant_to_new_shard`. So the question is whether your largest school or school group (trust) fits on one node, not which model you use.

A fourth fact is the size of the catalogue (the list of all tables). At an illustrative 150 tables per school, that is 1.35 million distributed tables of one shard each, with information about them on the nodes.

And every migration runs 9,000 times through the coordinator (main node). This is the catalogue bloat of one schema per customer, spread across nodes.

How to prove it:

- Make a hash of each schema's column definitions, to see how many different designs exist.
- Measure how large the schools and trusts are.
- List every report that reads more than one school.

**2. Production architectural fix**

My choice is **row-based as the target**, done in phases. Schema-based is the backup if the evidence says something else.

1. **Phase 0: collect evidence (weeks).**
   - Run the query below that finds schema differences. Many different designs favour schema-based. Row-based would need to make them the same first.
   - Compare the size of the largest 1% of customers with one node, and list the reports across schools.
2. **Phase 1: make the code aware of customers, on today's server.**
   - Add `school_id` to every table, with a default value per schema, and use it in keys and joins. Add an EF Core global query filter, and a test that fails on any query without it. This is the expensive part, and you can test it before any data moves.
3. **Phase 2: move in waves.**
   - Build the cluster (Learn lists PostgreSQL 17 and 18). Shared tables are distributed by `school_id`, and lookup data is in reference tables.
   - Copy schools in batches, in holidays and at night. A routing table in the application sends each school to the old server or the cluster. So each wave can go back.
4. **Phase 3: the largest tenants and reports.**
   - Give big trusts their own shard groups and nodes, as in [Q649](#sa-m13/h-q649-whale-tenant-pins-one-node-despite-rebalancing).
   - Reports across schools run as parallel distributed queries, or on the cluster's read replica.
5. **When schema-based is the right answer instead:**
   - schemas really differ between schools;
   - a data warehouse already produces the reports;
   - the number of customers is stable and well below 10k;
   - there is no budget for code changes.

   Then:
   - Turn on `citus.enable_schema_based_sharding`, or call `citus_schema_distribute` for each schema.
   - Run migrations across schemas in batches.
   - Set `search_path` (which schema to use) in each transaction. A `SET` for the whole session is not safe with PgBouncer transaction pooling. Here, a leaked `search_path` shows one school the data of another school.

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
| Code change | Only `search_path` | `school_id` in every table, key and query |
| Tenant range (Learn) | 1–10k | 1–1M+ |
| Reports across schools | No parallel queries across tenants | Parallel across nodes |
| Catalogue and migrations | 9,000 copies of every table | One copy of each table |
| Largest tenants | Own shard group by default | Isolate when needed |
| Different schemas | Supported | Must be made the same first |

Schema-based starts faster, but will probably mean a second migration later.

#### Follow-up question and quick answer

> **Follow-up:** The board wants the move done this school term, and the budget for code is small. Can you start schema-based and convert later?
>
> **Quick answer:** Yes, but plan the budget for two data moves. Use the schema-based move to leave the single server. Start the `school_id` work at the same time. Then combine the schemas into shared tables in waves, using the same routing table. Decide the trigger in advance: either a number of schools or the response time of an important report.

> 🔗 **Go deeper:** [Elastic clusters: when one server isn't enough](#db-postgres-scale/h-elastic-clusters-when-one-server-isn-t-enough) · [Transaction pooling pitfalls: session state doesn't travel](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel) · [Q555](#sa-m12/h-q555-pools-serverless-or-shared-schema-for-1-500-hr-databases)


> **Module 13 is complete.** The answers continue in [Module 14 answers · NoSQL and Globally Distributed Databases](#sa-m14).

## Summary

- Updates and deletes create dead rows, so watch bloat and what blocks vacuum.
- Connections are costly. Plan pools and the pooler together, and know what transaction pooling breaks.
- A fast schema change can still cause an outage through the lock queue.
- Replicas, slots and change streams can hold logs or rows back on the primary.
- Failover and upgrades don't carry everything across, so keep a checklist and test it.

## Next steps

- [Module 14 answers](#sa-m14)
- [Module 12 answers](#sa-m12)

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
- [Learn: Supported versions of PostgreSQL (19 preview, 13 regions)](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-supported-versions)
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
