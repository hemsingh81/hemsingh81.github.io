---
title: Chapter 5 · PostgreSQL architecture, MVCC and vacuuming
track: Databases in Depth
date: 2026-12-02
summary: How PostgreSQL really stores and versions rows, why ShopScale's 60 GB payments ledger grew to 400 GB on disk, how a forgotten reporting transaction froze the xmin horizon and pushed the server towards transaction ID wraparound, and how to tune autovacuum, freezing, fillfactor, HOT updates, pg_repack and the new REPACK (CONCURRENTLY) on Azure Database for PostgreSQL flexible server.
---

## In short

PostgreSQL never updates a row in place. Every `UPDATE` writes a **new version** of the row and marks the old one as expired. Every `DELETE` just marks a row as expired. The old versions stay on the page until a background process called **VACUUM** proves that no running transaction could still need them, and only then does it mark their space as reusable. This design is called **MVCC** (multi-version concurrency control), and it's why readers in PostgreSQL never block writers and writers never block readers.

The price of that design is housekeeping. If VACUUM can't keep up, or something stops it from removing old versions, three things go wrong at once:

1. **Bloat.** Tables and indexes fill with dead row versions and empty space. Scans read more pages, caches hold less useful data, and storage bills grow. ShopScale's `ledger.entries` table held **60 GB of live data in 400 GB on disk**.
2. **A stuck horizon.** VACUUM can only remove versions that are older than the oldest snapshot any transaction still holds. One transaction left open for days, which is called a **long-running transaction**, freezes that line, called the **xmin horizon**, for the whole server.
3. **Transaction ID wraparound.** PostgreSQL numbers transactions with a 32-bit counter. Old rows must be **frozen** before the counter laps them, or PostgreSQL will eventually refuse new writes to protect your data. A stuck horizon stops freezing too.

Key facts to anchor on:

- PostgreSQL runs **one operating-system process per connection**, unlike SQL Server's thread-per-task model inside one process. That's why connection counts matter so much (the subject of [Chapter 6](#db-postgres-scale)).
- Each row version carries **`xmin`** (the transaction that created it) and **`xmax`** (the transaction that expired it). Visibility is decided by comparing those numbers with your snapshot.
- **HOT updates** (heap-only tuples) avoid touching indexes when no indexed column changes and the new version fits on the same page. A lower **fillfactor** leaves room for them.
- **Autovacuum** triggers on a table when its dead rows exceed `autovacuum_vacuum_threshold + autovacuum_vacuum_scale_factor × live rows`. The defaults (50 rows plus 20%) are far too lazy for a big, busy table, so set per-table values.
- To give space back to the operating system you must **rewrite** the table: `VACUUM FULL` (blocks everything), the `pg_repack` extension (online, with short locks) or, from **PostgreSQL 19** (released 19 November 2026), the built-in **`REPACK (CONCURRENTLY)`**. On Azure Database for PostgreSQL flexible server, version 19 is in preview in one region only, and 18 is GA.

> 🔗 **Deep dive:** the System Design track explains MVCC and isolation in a few paragraphs in [MVCC and isolation levels, briefly](#sd-storage-engines/h-13-mvcc-and-isolation-levels-briefly), and the write-ahead log in [Under the hood: the write-ahead log](#sd-storage-engines/h-6-under-the-hood-the-write-ahead-log). This chapter goes underneath both, into PostgreSQL's tuple headers, visibility rules and vacuum machinery.

## The production database crisis

### Month 4, Monday 07:40: the storage alert

**Rukmini Oak** gets the first page at 07:40 on a Monday. It isn't a latency alert. It's a storage alert: the payments ledger server, an Azure Database for PostgreSQL flexible server running PostgreSQL 18, has used 92% of its provisioned storage. Storage autogrow kicked in twice over the weekend, so the disk is now twice the size it was a month ago. **Narendra Bhide** will see that on the invoice.

Rukmini forwards the alert to **Kamala Sundaram**, who owns the ledger. Kamala runs the first query every PostgreSQL engineer runs in this situation:

```sql
SELECT relname,
       pg_size_pretty(pg_relation_size(relid))       AS heap,
       pg_size_pretty(pg_indexes_size(relid))        AS indexes,
       pg_size_pretty(pg_total_relation_size(relid)) AS total,
       n_live_tup, n_dead_tup,
       last_autovacuum, last_autoanalyze
FROM   pg_stat_user_tables
ORDER  BY pg_total_relation_size(relid) DESC
LIMIT  5;
```

The top row stops her:

```text
 relname | heap   | indexes | total  | n_live_tup | n_dead_tup  | last_autovacuum
---------+--------+---------+--------+------------+-------------+------------------------
 entries | 288 GB | 112 GB  | 400 GB | 310412877  | 1184220391  | 2026-..-.. (4 days ago)
```

The ledger has about **310 million live rows** and about **1.18 billion dead ones**. The live rows need roughly 60 GB of heap and index space if packed tightly. The table and its indexes take 400 GB.

### 08:15: autovacuum is running, and doing nothing

Kamala checks whether autovacuum is stuck. It isn't stuck. It's busy:

```sql
SELECT pid, relid::regclass, phase,
       heap_blks_total, heap_blks_scanned, heap_blks_vacuumed,
       index_vacuum_count
FROM   pg_stat_progress_vacuum;
```

A worker is on `ledger.entries`, in the "scanning heap" phase, for the fourth time in four days. The server log, which flexible server streams to Log Analytics, tells the rest of the story. Every autovacuum run on the table ends with a line like this:

```text
automatic vacuum of table "payments.ledger.entries": index scans: 0
tuples: 0 removed, 1494633268 remain, 1184220391 are dead but not yet removable
removable cutoff: 2318440117, which was 1061220419 XIDs old when operation ended
```

"Dead but not yet removable" is the key phrase. Autovacuum found 1.18 billion dead row versions and **wasn't allowed to remove any of them**. The "removable cutoff" is the xmin horizon, and it's over a billion transaction IDs old.

### 08:40: the transaction from eleven days ago

Something is holding the horizon back. There are four usual suspects, and Kamala checks all four with one query (you'll find it in [Scripts and Azure tuning](#db-postgres-mvcc/h-scripts-and-azure-tuning)). Two answers come back.

The first is a session from the **finance reporting tool**. Eleven days ago, a finance analyst opened a month-end reconciliation workbook. The tool opened a connection, ran `BEGIN ISOLATION LEVEL REPEATABLE READ` so all its queries would see one consistent snapshot, ran the extract, and then left the transaction open while the analyst reviewed the numbers. The analyst closed the laptop lid. The connection stayed up through the corporate VPN's keepalive. In `pg_stat_activity` the session shows `state = idle in transaction` and a `backend_xmin` eleven days old.

Nobody did anything unusual. The tool's default was "keep the snapshot until the user clicks Refresh", and the server's default `idle_in_transaction_session_timeout` is 0, which means never.

The second is a **logical replication slot** called `cdc_trial`. The data team created it during a change-data-capture trial in month 2 and then dropped the consumer, but not the slot. A logical slot doesn't hold back the row horizon for user tables, but it does pin **WAL**. The server has been keeping 41 GB of WAL that nothing will ever read.

### 09:30: the wraparound alert

At 09:30 a second alert fires, one Kamala set up in month 1 and had never seen trigger: **transaction ID age above 1 billion**.

```sql
SELECT datname, age(datfrozenxid) AS xid_age,
       round(100.0 * age(datfrozenxid) / 2147483647, 1) AS pct_to_wraparound
FROM   pg_database
ORDER  BY 2 DESC;
```

```text
 datname  |  xid_age   | pct_to_wraparound
----------+------------+-------------------
 payments | 1229306551 |              57.2
```

The ledger server burns transaction IDs fast. The ledger itself writes a few hundred transactions a second, but the bigger consumer is the event pipeline: `events.page_views` lives on the same server and is fed by single-row `INSERT` statements in auto-commit mode, each one its own transaction. Together they use roughly **110 million transaction IDs a day**.

Freezing (the process that makes old rows safe from wraparound) can't move past the xmin horizon either. So for eleven days, the database's oldest unfrozen transaction ID has been stuck while the counter kept climbing. At this rate, PostgreSQL will start printing `WARNING: database "payments" must be vacuumed within N transactions` in about eight days, and a few days after that it would **refuse to assign new transaction IDs**, which for ShopScale means no payments.

```mermaid
timeline
  title Month 4, the ledger bloat and wraparound scare
  section Eleven days earlier
    Day 0 : Finance tool opens a REPEATABLE READ snapshot for month-end
          : Analyst closes the laptop, session stays idle in transaction
  section The slow build
    Day 1 to 10 : Autovacuum runs on ledger.entries and removes nothing
                : Dead rows climb past one billion, storage autogrows twice
  section Monday
    07.40 : Storage alert at 92 percent, Rukmini pages Kamala
    08.15 : pg_stat_progress_vacuum shows vacuum busy but useless
    08.40 : Idle-in-transaction session and orphaned CDC slot found
    09.30 : XID age alert passes 1 billion, about 57 percent to wraparound
    10.05 : Session terminated, horizon jumps forward
    10.20 : Manual VACUUM FREEZE starts with raised cost limit
  section Week after
    Day 3 : XID age back under 200 million
    Day 6 : pg_repack shrinks the table online from 400 GB to 71 GB
```

*Every arrow in this timeline was a default doing exactly what it was designed to do.*

### Where the 400 GB went

Kamala uses the `pgstattuple` extension (enabled through the server's extension allow-list) to measure the table exactly. The breakdown, rounded:

```mermaid
pie title ledger.entries on disk, 400 GB in month 4
  "Live heap rows" : 41
  "Dead row versions not yet removable" : 172
  "Free space inside heap pages" : 75
  "Live index entries" : 19
  "Bloated index pages and dead index entries" : 93
```

*Only 60 GB of the 400 GB is data anyone can read. The rest is history PostgreSQL was told to keep, plus holes nobody had filled yet.*

### The review: why the system allowed it

**Prakash Bhandari** joins the incident call at 10:00 and asks the CTO's question: "Is this a PostgreSQL problem? Should we have put the ledger on Azure SQL?"

You answer it in the review the following day. It isn't a PostgreSQL problem. It's four design choices that each looked harmless:

- **The ledger updates its rows.** Each payment's entry row is updated about four times: `pending`, `authorised`, `captured`, then `settled`, with `updated_at` and later a `settlement_batch_id`. A table called "ledger" that rewrites history is really a state table. Each update makes a new row version.
- **The status column is indexed.** The settlement job looks up rows by `status`, so `status` is in an index. That disqualifies every status change from the **HOT** optimisation: each update also writes a new entry into every index on the table, six of them.
- **The table uses the default fillfactor of 100.** Pages are packed full on insert, so even updates that could be HOT have nowhere on the page to put the new version.
- **Autovacuum uses defaults built for small tables.** With a 20% scale factor, a 310-million-row table waits for about 62 million dead rows before autovacuum even starts. And its I/O budget, the **cost limit**, was the default, so each pass over a 400 GB table took most of a day.

And above all of it: **nothing limited how long a transaction could stay open.** The analyst's tool did what reporting tools do. The server let it.

The fix plan you agree has three horizons:

1. **Today:** release the horizon, freeze, stop the bleeding.
2. **This week:** per-table autovacuum settings, timeouts on every role, drop the orphaned slot, shrink the table online.
3. **This quarter:** make the ledger append-only, so it stops creating dead rows in the first place, and move reporting off the primary.

To understand why each of those works, you need to see how PostgreSQL stores a row.

## Storage engine and core mechanics

### One process per connection: PostgreSQL vs SQL Server

Think of a restaurant. **SQL Server** is one big kitchen with a fixed brigade of cooks (worker threads), grouped under head chefs (schedulers, one per CPU). Orders (connections) arrive at the pass, and whichever cook is free picks up the next task. A thousand diners don't need a thousand cooks. SQL Server's **SQLOS** layer schedules those threads cooperatively inside a single `sqlservr` process. [Chapter 1](#db-storage-internals) covers that engine.

**PostgreSQL** gives every diner their own private cook. When a client connects, the main server process, the **postmaster**, forks a brand-new operating-system process, called a **backend**, that serves that one connection for its whole life. The backend parses, plans and executes every query for that client, and then exits when the client disconnects.

```mermaid
flowchart TB
  C1["Client 1"] --> PM["postmaster<br/>listens on 5432, forks"]
  C2["Client 2"] --> PM
  C3["Client 900"] --> PM
  PM --> B1["Backend process 1<br/>own memory: work_mem, caches"]
  PM --> B2["Backend process 2"]
  PM --> B3["Backend process 900"]
  subgraph SHM["Shared memory"]
    SB["Shared buffers<br/>8 KB pages"]
    WB["WAL buffers"]
    LK["Lock table, proc array,<br/>snapshot data"]
  end
  B1 --> SHM
  B2 --> SHM
  B3 --> SHM
  subgraph BG["Background processes"]
    CK["Checkpointer"]
    BW["Background writer"]
    WW["WAL writer"]
    AV["Autovacuum launcher<br/>and workers"]
    IO["IO workers, PG 18 and later"]
  end
  BG --> SHM
```

*Every connection is a process. They share one memory segment for pages, WAL and locks, and a set of background processes does the housekeeping.*

What that means in practice:

- **Connections are expensive.** Forking, authenticating (often with TLS and an Entra token), and warming the backend's catalogue caches costs milliseconds. Each idle backend still holds memory. Each one also appears in the **proc array**, which every new snapshot has to scan, so thousands of mostly idle connections slow everyone down. PostgreSQL 14 made snapshots much cheaper with many connections, but the advice hasn't changed: keep the number of server connections small and put a **pooler** in front. That's [Chapter 6](#db-postgres-scale)'s crisis.
- **Memory is per process and per operation.** `work_mem` is granted per sort or hash node, per backend, and parallel workers each get their own. A query with three hash joins, run by 200 connections, can use 600 × `work_mem`. SQL Server instead grants **query memory** from a shared pool with a resource semaphore that makes queries wait.

| | SQL Server and Azure SQL | PostgreSQL |
|---|---|---|
| Unit of execution | Worker thread inside one process | One OS process per connection |
| Scheduling | SQLOS, co-operative, one scheduler per core | The operating system's scheduler |
| Cost of an idle connection | Small (a session, not a thread) | A whole process plus memory and a proc array slot |
| Query memory | Shared grant pool, queries wait for grants | `work_mem` per operation per process, no central wait |
| Connection limit lever | Worker and session limits per service objective | `max_connections`, set by SKU on flexible server |
| Built-in pooling | Client-side ADO.NET pooling only | None in the server, so use PgBouncer (built in on flexible server) |

> **Aha!** The SQL Server instinct "connections are cheap, threads are the limit" is upside down in PostgreSQL. In PostgreSQL the connection *is* the thread, so the number of connections is the number of things the CPU is juggling.

### Shared buffers and the OS cache: two caches, one page

PostgreSQL stores tables and indexes in **8 KB pages**, the same size as SQL Server's pages. When a backend needs a page, it looks first in **shared buffers**, a fixed-size array of 8 KB slots in shared memory. If the page isn't there, PostgreSQL asks the operating system to read it from the data file. And here is where PostgreSQL differs from SQL Server: it uses **buffered I/O** by default, so the operating system keeps its own copy in the **OS page cache**.

The analogy is a desk and a bookshelf. Shared buffers is your desk: small, right in front of you, and you decide what stays on it. The OS page cache is the bookshelf behind you: bigger, quick to reach, but someone else (the kernel) decides what's on it. The disk is the library across town.

```mermaid
flowchart LR
  Q["Backend needs page 4711<br/>of ledger.entries"] --> D1{"In shared buffers?"}
  D1 -->|"yes, a hit"| H["Pin page, read tuples<br/>about 0.1 microsecond scale"]
  D1 -->|"no, a read"| V["Clock sweep picks a victim slot<br/>writes it first if dirty"]
  V --> D2{"In OS page cache?"}
  D2 -->|"yes"| OS["Copy from kernel memory<br/>microseconds"]
  D2 -->|"no"| DSK["Read from Azure managed disk<br/>about a millisecond"]
  OS --> L["Load into shared buffers"]
  DSK --> L
  L --> H
```

*EXPLAIN's "shared read" counts the right-hand path, but it can't tell you whether the read came from the kernel's cache or the disk. `track_io_timing` can.*

Points that matter for tuning:

- **Shared buffers is sized as a share of RAM, not all of it.** The usual starting point is about 25% of memory, leaving the rest to the OS cache, to `work_mem` and to per-process overhead. Because pages often live in both caches, giving shared buffers 80% of RAM wastes memory on double caching. On flexible server, `shared_buffers` has a default chosen per compute size and changing it needs a restart (check the current docs for the per-SKU values and allowed range).
- **`effective_cache_size` allocates nothing.** It's a hint to the planner about how much of the database is likely cached across both layers, which makes index scans look cheaper. Set it to roughly shared buffers plus the OS cache you expect.
- **Dirty pages are written by three processes.** The **background writer** trickles dirty buffers out ahead of demand, the **checkpointer** writes all of them at each checkpoint, and a backend writes one itself if it needs a slot and finds only dirty ones, which shows up as `buffers_backend` in older statistics views and is a sign the background writer can't keep up.
- **PostgreSQL 18 added asynchronous I/O.** The new AIO subsystem, controlled by `io_method` (`worker` by default, `io_uring` on Linux, or `sync`), lets sequential scans, bitmap heap scans and VACUUM issue reads ahead. On flexible server, PostgreSQL 18 can't be configured with `io_uring`, so you get the `worker` method. PostgreSQL 19 replaces the single `io_workers` setting with `io_min_workers` and `io_max_workers`.

You can look inside shared buffers with the `pg_buffercache` extension. During the crisis Kamala found that 61% of shared buffers held pages of `ledger.entries`, and most of those pages were mostly dead rows. **Bloat isn't only a disk problem. It wastes cache.** A table that's 85% garbage needs almost seven times as much memory to keep its live rows hot.

### The write-ahead log: write the diary first

PostgreSQL's **WAL** is the same idea as SQL Server's transaction log, which [Chapter 1](#db-storage-internals) covers. Before a changed data page may be written to its data file, the WAL record describing the change must be safely on disk. On commit, only the WAL has to be flushed. The data pages can be written later, at leisure, by the background writer and the checkpointer.

```mermaid
sequenceDiagram
  participant App as Ledger API
  participant BE as Backend process
  participant SB as Shared buffers
  participant WB as WAL buffers
  participant WAL as WAL files on disk
  participant CK as Checkpointer
  participant DF as Data files
  App->>BE: UPDATE ledger.entries SET status = captured
  BE->>SB: write new tuple version, set xmax on old one, page now dirty
  BE->>WB: append WAL record for both changes
  App->>BE: COMMIT
  BE->>WAL: flush WAL up to this commit record, fsync
  WAL-->>BE: durable
  BE-->>App: COMMIT ok
  Note over SB,DF: Data page still only in memory, crash safe because WAL has it
  CK->>SB: at checkpoint, collect dirty pages
  CK->>DF: write and fsync dirty pages
  CK->>WAL: write checkpoint record, older WAL can now be recycled
```

*Commit latency is a WAL flush. Everything else is deferred. That's why WAL disk latency is the first thing to check when commits slow down.*

Facts to keep:

- **WAL is split into segment files**, 16 MB each by default. The checkpointer recycles segments once a checkpoint has made them unnecessary, unless something still needs them: a replica that's behind, a **replication slot**, or WAL archiving.
- **Checkpoints happen every `checkpoint_timeout`** (5 minutes by default) or when WAL since the last checkpoint reaches **`max_wal_size`**, whichever comes first. If the log says checkpoints are happening "too frequently", raise `max_wal_size`.
- **Full-page writes.** The first time a page is changed after a checkpoint, PostgreSQL writes the **whole 8 KB page** into the WAL, to protect against torn pages. That's why very frequent checkpoints inflate WAL volume, and why VACUUM, which touches many pages once, generates a lot of WAL.
- **`synchronous_commit`** controls whether a commit waits for the WAL flush (and, with synchronous replication, for the standby). Turning it off for one transaction (`SET LOCAL synchronous_commit = off`) risks losing the last few hundred milliseconds of commits on a crash, but never corrupts data. That can be acceptable for page-view events. It's never acceptable for the ledger.
- **On flexible server with zone-redundant high availability**, commits are also confirmed by the standby in another zone before they're acknowledged, so commit latency includes a cross-zone round trip. The BCDR side of that is in [Databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first).

> **Watch out!** A **replication slot** guarantees its consumer never misses WAL by stopping the server from recycling it. That's a promise with no expiry. ShopScale's orphaned `cdc_trial` slot held 41 GB of WAL. If nobody had looked, it would have kept growing until the disk was full. Since PostgreSQL 13, `max_slot_wal_keep_size` can cap it; check whether your flexible server version and configuration allow you to set it.

### MVCC: every row is a stack of dated photographs

Picture a noticeboard where nobody is allowed to rub anything out. To change a notice, you pin a new copy next to it and write "replaced on Tuesday" on the old one. Anyone who walked into the room on Monday keeps reading the Monday version, because their view of the board is frozen at the moment they walked in. Someone who arrives on Wednesday reads the new one. Later, a caretaker takes down the old notices that no one in the room could still be reading.

That's PostgreSQL's MVCC. The notices are **tuples** (row versions), the dates are **transaction IDs**, your view of the board is a **snapshot**, and the caretaker is **VACUUM**.

#### The tuple header

Every row version on a heap page starts with a header of about 23 bytes. The fields that matter here:

| Field | Meaning |
|---|---|
| `xmin` | The transaction ID that **inserted** this version |
| `xmax` | The transaction ID that **deleted or updated** it (0 if nobody has) |
| `ctid` | The physical address `(page, item)` of this version, or of its newer version after an update |
| `t_infomask` | Hint bits: "xmin committed", "xmin aborted", "xmax committed", "frozen" and others |
| `cmin` / `cmax` | Command number inside the transaction, so a statement doesn't see its own later changes |

You can see the hidden system columns directly, which is the best way to make MVCC real for a team:

```sql
-- Hidden system columns are there on every table
SELECT ctid, xmin, xmax, entry_id, status
FROM   ledger.entries
WHERE  entry_id = 900000123;
--   ctid      |    xmin    | xmax | entry_id  | status
-- (48211,7)   | 2318441002 |    0 | 900000123 | pending

BEGIN;
UPDATE ledger.entries SET status = 'authorised', updated_at = now()
WHERE  entry_id = 900000123;
SELECT ctid, xmin, xmax, status FROM ledger.entries WHERE entry_id = 900000123;
--   ctid       |    xmin    | xmax | status
-- (51907,2)    | 2318441377 |    0 | authorised     <- new version, new page
COMMIT;
```

The old version at `(48211,7)` is still on its page, now with `xmax = 2318441377`. With the `pageinspect` extension you can read it raw, which is how Kamala showed the team that "deleted" rows are still physically there.

#### How visibility is decided

When a transaction takes a snapshot, PostgreSQL records three things: the lowest transaction ID still running (`xmin` of the snapshot), the next ID to be assigned (`xmax` of the snapshot), and the list of IDs in between that are still in progress. For each tuple, the rule is roughly:

1. If the tuple's `xmin` aborted, or is still in progress (and isn't me), or started after my snapshot: **invisible**.
2. Otherwise, if `xmax` is 0, or aborted, or still in progress, or started after my snapshot: **visible**.
3. Otherwise the deletion is committed and visible to me: **invisible**.

Checking whether a transaction committed means looking it up in the **commit log** (`pg_xact`). To avoid doing that for every tuple every time, the first reader to learn the answer sets a **hint bit** in the tuple header. That's why the first `SELECT` after a large load can write to disk: it's setting hint bits.

```mermaid
sequenceDiagram
  participant R as Finance report T100, REPEATABLE READ
  participant W as Ledger API T200
  participant H as Heap page of ledger.entries
  participant V as Autovacuum
  R->>H: BEGIN, snapshot taken, sees status pending, xmin 90
  W->>H: UPDATE status authorised, old tuple xmax 200, new tuple xmin 200
  W->>H: COMMIT
  R->>H: SELECT again, T200 is after my snapshot, still sees pending
  V->>H: scan page, old tuple has committed xmax 200
  V->>V: oldest running snapshot is T100, older than 200
  V-->>H: old tuple dead but not yet removable, keep it
  Note over R,V: Days pass, every later update on every table piles up the same way
  R->>H: COMMIT, after eleven days
  V->>H: next pass, horizon moves past 200, old tuple removed, slot reusable
```

*The report never touched the rows being updated. It didn't need to. Holding a snapshot is enough to make every newer dead tuple on the server unremovable.*

That last point is the one that surprises people. The xmin horizon is **database-wide** for ordinary tables (and server-wide for the shared catalogues). VACUUM can't know which tables an open transaction will read next, so it must keep every version that snapshot might need, everywhere.

#### The life of a tuple

```mermaid
stateDiagram-v2
  [*] --> Inserted: INSERT, xmin set, xmax 0
  Inserted --> Live: inserting transaction commits
  Inserted --> DeadAborted: inserting transaction rolls back
  Live --> Expired: UPDATE or DELETE sets xmax
  Expired --> Live: expiring transaction rolls back
  Expired --> DeadNotRemovable: expiring commits, but an older snapshot is still open
  DeadNotRemovable --> Removable: oldest snapshot moves past xmax
  DeadAborted --> Removable: no snapshot can see an aborted insert
  Removable --> FreeSpace: VACUUM or page pruning reclaims the slot
  FreeSpace --> [*]: reused by a later insert or update
  Live --> Frozen: VACUUM freezes an old committed xmin
  Frozen --> Expired: a later UPDATE or DELETE
```

*Month 4 in one picture: 1.18 billion tuples sat in "dead, not removable", and the only exit from that state was closing one transaction.*

> **Aha!** A `ROLLBACK` in PostgreSQL is instant, unlike SQL Server, where the engine has to undo the logged changes (Azure SQL's accelerated database recovery shortens that a lot). PostgreSQL just marks the transaction aborted in the commit log, and every tuple it wrote becomes dead. The bill arrives later, as vacuum work.

### HOT updates and fillfactor: the update that skips the indexes

A normal update creates a new tuple, possibly on a different page, with a new `ctid`. Every index on the table points to tuples by `ctid`, so **every index** needs a new entry pointing at the new version, even indexes on columns that didn't change. On `ledger.entries`, with six indexes, one status change meant one new heap tuple plus six new index entries, and later seven things for VACUUM to clean up.

**HOT** (heap-only tuple) avoids that. If an update meets two conditions:

1. **no column used by any index changes** (including columns in index expressions and partial-index predicates; since PostgreSQL 16, columns covered only by "summarising" indexes such as BRIN don't block HOT), and
2. **the new version fits on the same heap page**,

then PostgreSQL writes the new version on the same page, links it from the old one, and adds **no index entries at all**. Index scans arrive at the old line pointer and follow the chain along the page. Better still, any backend that later reads the page can **prune** dead HOT versions on the spot, without waiting for VACUUM.

```mermaid
flowchart TB
  subgraph NH["Non-HOT update, status is indexed"]
    I1["6 indexes<br/>each gets a new entry"] --> P1["Page 48211<br/>old version, xmax set"]
    I1 --> P2["Page 51907<br/>new version"]
    P1 -.->|"ctid points on"| P2
  end
  subgraph HT["HOT update, only updated_at changes"]
    I2["6 indexes<br/>no new entries"] --> LP["Page 48211 line pointer 7"]
    LP --> V1["Old version<br/>marked HOT updated"]
    V1 --> V2["New version, same page<br/>heap-only tuple"]
  end
```

*A HOT update costs one heap write. A non-HOT update on a table with six indexes costs seven writes now and seven cleanups later.*

**Fillfactor** is how you make room for condition 2. It sets how full PostgreSQL packs a heap page on insert. The default for tables is 100 (completely full). At 85, inserts stop at 85%, leaving about 1.2 KB per page free for updated versions. B-tree indexes have their own fillfactor, 90 by default.

```sql
-- Leave 15% of each page free for HOT updates on new and rewritten pages
ALTER TABLE ledger.entries SET (fillfactor = 85);

-- How many updates are HOT?  Aim high on update-heavy tables.
SELECT relname, n_tup_upd, n_tup_hot_upd,
       round(100.0 * n_tup_hot_upd / nullif(n_tup_upd, 0), 1) AS hot_pct
FROM   pg_stat_user_tables
WHERE  schemaname = 'ledger'
ORDER  BY n_tup_upd DESC;
```

Before the fix, `ledger.entries` showed a HOT percentage of 3%. Changing fillfactor alone wouldn't help, because `status` was indexed. The real fix was in the design:

- The settlement job's index on `status` was replaced by an index on `(settlement_batch_id)` plus a small **separate queue table** of entries awaiting settlement. `status` left every index.
- `updated_at` was never indexed, so with free space on the page, status changes became HOT.
- And in the quarter's redesign, status transitions moved to an append-only `ledger.entry_events` table, which is what a ledger should have been in the first place.

> **Watch out!** `ALTER TABLE ... SET (fillfactor = 85)` only affects pages written **after** the change. Existing full pages stay full until the table is rewritten, by `VACUUM FULL`, `pg_repack` or `REPACK`. ShopScale's rewrite in week 1 applied the new fillfactor to the whole table at once.

> **Try this yourself:** create a table with one indexed column and one unindexed column, insert 100,000 rows, then update only the unindexed column twice. Compare `n_tup_hot_upd` with fillfactor 100 and fillfactor 80. Then update the indexed column and watch HOT drop to zero.

### Bloat: what it is and how to measure it

**Bloat** is space in a table or index that holds no live data: dead tuples not yet removed, plus free space left behind by VACUUM that hasn't been reused. Some is healthy. A table with frequent updates and fillfactor 85 *should* have free space. The problem is bloat that keeps growing, or that you're paying to cache and scan.

Why VACUUM doesn't shrink the file: plain VACUUM marks dead tuples' space as free and records it in the **free space map** (FSM), so later inserts and updates can reuse it. It only gives space back to the operating system when whole pages at the **end** of the table are empty, which in a busy table almost never happens. Think of a car park: VACUUM repaints the empty bays as available, but it can't make the car park smaller while there are cars scattered across every level.

**Index bloat** is its own problem. A B-tree page that's half empty stays allocated. VACUUM removes dead index entries and can recycle **completely** empty index pages, but it doesn't merge half-empty ones. Indexes on ever-increasing keys with deletes behind them, and indexes on frequently updated columns, bloat the most. PostgreSQL 13's B-tree **deduplication** and PostgreSQL 14's **bottom-up index deletion** reduce index bloat from non-HOT updates, but don't eliminate it.

There are three ways to measure, from cheap to exact:

| Method | What it gives you | Cost |
|---|---|---|
| `pg_stat_user_tables` (`n_live_tup`, `n_dead_tup`) | Estimated live and dead counts, last vacuum times | Free, approximate |
| Estimation queries based on `pg_stats` (the widely shared "bloat estimate" queries) | Expected size vs actual size per table and index | Cheap, can be badly wrong for wide or TOASTed rows |
| `pgstattuple` extension: `pgstattuple_approx()` for tables, `pgstatindex()` for B-trees | Exact or near-exact dead and free space, index leaf density | Reads the relation, so run it off-peak on big tables |

```sql
-- Exact-ish table bloat (approx version uses the visibility map to skip all-visible pages)
SELECT * FROM pgstattuple_approx('ledger.entries');
-- table_len | approx_tuple_len | dead_tuple_len | approx_free_space | approx_free_percent ...

-- B-tree health: avg_leaf_density far below the index fillfactor means bloat
SELECT indexrelname,
       pg_size_pretty(pg_relation_size(indexrelid)) AS size,
       (pgstatindex(indexrelid::regclass::text)).avg_leaf_density,
       (pgstatindex(indexrelid::regclass::text)).leaf_fragmentation
FROM   pg_stat_user_indexes
WHERE  schemaname = 'ledger' AND relname = 'entries';
```

For indexes the fix is cheap and online: **`REINDEX INDEX CONCURRENTLY`** (PostgreSQL 12 and later) builds a fresh copy and swaps it in. If it fails part way, it leaves an `INVALID` index named with a `_ccnew` suffix, which you must drop.

### Autovacuum: the caretaker's rota

**Autovacuum** is a launcher process that wakes every `autovacuum_naptime` (1 minute by default), looks at each database's statistics, and starts up to `autovacuum_max_workers` (3 by default) worker processes on the tables that need attention. A worker on a table does what `VACUUM` does, and also `ANALYZE` if enough rows changed.

#### When does a table get vacuumed?

A table is vacuumed when **any** of these is true:

```text
dead tuples       > autovacuum_vacuum_threshold        + autovacuum_vacuum_scale_factor        * reltuples
inserted tuples   > autovacuum_vacuum_insert_threshold + autovacuum_vacuum_insert_scale_factor * reltuples   (PG 13+)
age(relfrozenxid) > autovacuum_freeze_max_age                                                                  (anti-wraparound)
```

And analysed when changed rows exceed `autovacuum_analyze_threshold + autovacuum_analyze_scale_factor × reltuples`.

The defaults, worth memorising:

| Setting | Default | What it means for a 310-million-row table |
|---|---|---|
| `autovacuum_vacuum_threshold` | 50 rows | Irrelevant at this size |
| `autovacuum_vacuum_scale_factor` | 0.2 (20%) | Waits for about **62 million** dead rows |
| `autovacuum_vacuum_insert_threshold` / `_scale_factor` | 1,000 / 0.2 | Insert-only tables also get vacuumed, mainly to set visibility and freeze |
| `autovacuum_analyze_scale_factor` | 0.1 (10%) | Statistics refresh after 31 million changes |
| `autovacuum_vacuum_cost_limit` | -1, so uses `vacuum_cost_limit` = 200 | The I/O budget per round, shared by all running workers |
| `autovacuum_vacuum_cost_delay` | 2 ms (PG 12 and later) | Sleep after spending the budget |
| `autovacuum_freeze_max_age` | 200 million | Forces an anti-wraparound vacuum |
| `autovacuum_max_workers` | 3 | Big tables can hog all three |

PostgreSQL 18 adds **`autovacuum_vacuum_max_threshold`**, a cap on the dead-row trigger so that very large tables don't wait for tens of millions of dead rows even with the default scale factor. Check the PostgreSQL 18 docs for its default and how it combines with your per-table settings.

```mermaid
flowchart TD
  L["Autovacuum launcher<br/>wakes every naptime"] --> T{"age of relfrozenxid<br/>over freeze_max_age?"}
  T -->|"yes"| AW["Anti-wraparound vacuum<br/>cannot be skipped or cancelled by locks"]
  T -->|"no"| D{"dead tuples over<br/>threshold plus scale times rows?"}
  D -->|"yes"| VAC["Vacuum: prune, remove dead index entries,<br/>update FSM and visibility map"]
  D -->|"no"| I{"inserts over<br/>insert threshold?"}
  I -->|"yes"| VAC
  I -->|"no"| A{"changed rows over<br/>analyze threshold?"}
  A -->|"yes"| AN["Analyze only"]
  A -->|"no"| SK["Skip until next round"]
  VAC --> CB["Spend cost budget, sleep cost_delay,<br/>repeat until done"]
  AW --> CB
```

*Two separate questions: is it time to start, and how fast may it go. The defaults are too late for the first and too slow for the second on big tables.*

#### The cost model: why one pass took a day

Vacuum throttles itself with a points system. Each page it touches costs points: `vacuum_cost_page_hit` (1) for a page found in shared buffers, `vacuum_cost_page_miss` (2 since PostgreSQL 14) for a page read from outside, and `vacuum_cost_page_dirty` (20) for a page it modifies. When it has spent `cost_limit` points, it sleeps for `cost_delay`. The limit is **shared** across all autovacuum workers running at once, so adding workers doesn't add throughput unless you raise the limit too.

With the defaults, the budget is 200 points per 2 ms. If every page is dirtied (as when removing dead tuples from a heavily updated table), that's 10 pages per 2 ms, about 5,000 pages a second, or about 40 MB/s, shared between all workers. A pass over 288 GB of heap plus 112 GB of indexes, with several index passes because the dead-tuple list didn't fit in memory, ran for most of a day. Meanwhile the table kept growing.

Two more memory settings matter for big tables:

- **`autovacuum_work_mem`** (falls back to `maintenance_work_mem`) holds the list of dead tuple IDs. If it fills, vacuum must scan **every index** once per fill. PostgreSQL 17 replaced the old array with a much more compact structure and removed the old 1 GB ceiling, so far fewer index passes are needed on 17 and later.
- **Index vacuuming in parallel.** Manual `VACUUM (PARALLEL n)` can vacuum several indexes at once. Autovacuum doesn't use parallel index vacuuming.

#### Per-table settings: tune the big ones, leave the rest

Global settings apply to every table. The ledger and the events table are the exceptions, so you tune them individually with storage parameters (`ALTER TABLE ... SET (autovacuum_vacuum_scale_factor = 0.01, ...)`); the full settings ShopScale used are in [Scripts and Azure tuning](#db-postgres-mvcc/h-scripts-and-azure-tuning).

A table with its own cost limit or delay is excluded from the shared balancing, so its worker gets the full budget. That's exactly what you want for one critical table, and exactly what you don't want for fifty tables at once.

> **Interview tip:** when someone says "autovacuum can't keep up", ask which of three things is true: it starts too late (scale factor), it runs too slowly (cost limit and delay, workers), or it runs but **can't remove anything** (the horizon). The third looks like the first two on a dashboard and no amount of tuning fixes it.

### The xmin horizon: who's holding it back

Four things hold the horizon back, and you should check all four whenever "dead but not yet removable" appears:

```mermaid
mindmap
  root((xmin horizon holders))
    Long transactions
      idle in transaction sessions
      REPEATABLE READ report extracts
      application bugs that never commit
      long running migrations
    Replication slots
      physical slot of a lagging standby
      logical slot catalog xmin
      orphaned CDC slots
    Standby feedback
      hot_standby_feedback on a read replica
      long report on the replica
    Prepared transactions
      two phase commit left behind
      pg_prepared_xacts
```

*Each branch is one column in a single diagnostic query. Check all four before you touch an autovacuum setting.*

The cures are mostly timeouts and ownership:

- **`idle_in_transaction_session_timeout`** terminates a session that sits idle inside an open transaction. Set it on application and reporting roles: `ALTER ROLE finance_reporting SET idle_in_transaction_session_timeout = '15min';`.
- **`transaction_timeout`** (PostgreSQL 17 and later) caps the total length of any transaction, active or idle.
- **`statement_timeout`** caps single statements. Set it per role, not globally, so maintenance jobs can still run long.
- **Read replicas and `hot_standby_feedback`.** With feedback on, a long query on the replica holds back vacuum on the **primary**, which brings the month-4 problem straight back. With it off, the replica may cancel long queries with "canceling statement due to conflict with recovery". Reporting replicas need a deliberate choice. [Chapter 6](#db-postgres-scale) picks up replicas.
- **Slots need owners and alerts.** Drop slots nobody consumes, alert on retained WAL, and cap it with `max_slot_wal_keep_size` where you can.

### Transaction ID wraparound and freezing

Transaction IDs are 32-bit numbers, so there are about 4.2 billion of them, and PostgreSQL compares them in a **circle**: for any transaction, roughly 2.1 billion IDs are "in the past" and 2.1 billion are "in the future". Picture a clock face. Everything in the half behind the hand is the past.

The danger: if a row's `xmin` stays unchanged while the counter advances more than about 2.1 billion, the comparison flips and that committed row suddenly looks like it was written **in the future**. It would vanish from every query. That's data loss without a single byte changing on disk.

```mermaid
flowchart LR
  subgraph RING["The 32-bit XID circle, as seen from now"]
    PAST["About 2.1 billion IDs behind<br/>treated as the past, visible if committed"]
    NOW["Current XID<br/>the hand of the clock"]
    FUT["About 2.1 billion IDs ahead<br/>treated as the future, invisible"]
  end
  OLD["Row with very old xmin"] -->|"hand moves on,<br/>row crosses the halfway line"| FUT
  FRZ["Same row after freezing"] -->|"frozen means always in the past"| PAST
  NOW --> PAST
  NOW --> FUT
```

*Freezing takes a row off the clock face. A frozen row is visible to everyone, forever, whatever the counter says.*

**Freezing** is VACUUM's second job. When it finds a committed tuple whose `xmin` is older than `vacuum_freeze_min_age` (50 million by default) behind the horizon, it sets the "frozen" bit in the header. Each table records **`relfrozenxid`**, the oldest unfrozen XID it might contain, and each database records **`datfrozenxid`**, the oldest across its tables. `age(datfrozenxid)` is the number every PostgreSQL team should graph.

The safety ladder, from relaxed to alarming:

| Age of oldest unfrozen XID | What PostgreSQL does |
|---|---|
| Over `vacuum_freeze_table_age` (150 million) | Ordinary vacuums scan the whole table, not just pages the visibility map says need it |
| Over `autovacuum_freeze_max_age` (200 million) | Forces an **anti-wraparound autovacuum** on the table, even if autovacuum is off for it, and it won't give way to lock conflicts |
| Over `vacuum_failsafe_age` (1.6 billion, PostgreSQL 14 and later) | Vacuum drops its cost delay and skips index cleanup to finish freezing as fast as possible |
| About 40 million IDs before wraparound | Every session gets `WARNING: database ... must be vacuumed within N transactions` |
| About 3 million IDs before wraparound (PostgreSQL 14 and later) | PostgreSQL **refuses to assign new XIDs**: no writes until someone vacuums |

Freezing can't freeze anything newer than the xmin horizon, so **a stuck horizon stops `relfrozenxid` advancing**. That's how one idle reporting session turned a bloat problem into a wraparound scare. The two problems have a single root cause.

The **visibility map** helps here. It keeps two bits per heap page: "all visible" (every tuple is visible to everyone, so vacuum can skip the page and index-only scans needn't visit the heap) and "all frozen" (nothing on the page needs freezing, so even an aggressive vacuum can skip it). Insert-mostly tables that are frozen soon after loading cost almost nothing to keep safe. PostgreSQL 18 also adds **eager freezing** of all-visible pages during normal vacuums, to spread freezing work out instead of having one huge anti-wraparound pass. Check the PostgreSQL 18 docs for the setting that controls it.

> **War story:** this isn't theoretical. Sentry's 2015 post-mortem ("Transaction ID Wraparound in Postgres") and Mailchimp's write-up of the 2019 Mandrill outage both describe production PostgreSQL databases that stopped accepting writes because XID age reached the hard limit. The common thread: a high write rate, vacuum unable to finish freezing one huge table, and too little warning. Graph `age(datfrozenxid)` and alert at 1 billion, not 2.

> **Mini-challenge:** ShopScale burns about 110 million XIDs a day. If `autovacuum_freeze_max_age` is 200 million, how often is an anti-wraparound vacuum forced on a table that nothing else vacuums? And how many days of headroom did they have between the 1 billion alert and the point where PostgreSQL refuses writes?
>
> <details><summary>Answer</summary>
>
> About every two days (200 million ÷ 110 million a day ≈ 1.8 days), which is why insert-heavy tables should be frozen early by insert-triggered vacuums rather than waiting for the forced one. From 1.23 billion to about 2.14 billion (2^31 minus 3 million) is about 0.9 billion XIDs, roughly **eight days**, and the first warnings would have started a little before that. Eight days is enough to fix it calmly, which is the whole point of alerting at 1 billion and not at 2.
>
> </details>

To reduce XID burn at source, the event pipeline's single-row auto-commit inserts were batched: 500 rows per transaction using a multi-row `INSERT` or `COPY`. XID consumption on the server dropped by more than 80% overnight. A transaction ID is only assigned to a transaction that writes, so read-only traffic doesn't burn them.

### VACUUM FULL vs pg_repack vs REPACK (CONCURRENTLY)

After the horizon was released and a manual `VACUUM` removed the dead tuples, `ledger.entries` was clean but still **400 GB**, now mostly free space. To make it small again, something must write the live rows into a new, compact file and swap it in. There are three ways.

**`VACUUM FULL`** rewrites the table and all its indexes into new files. It's simple and thorough, and it holds an **`ACCESS EXCLUSIVE`** lock for the whole run: no reads, no writes. It also needs enough free disk for the new copy. On a 60 GB live table, that's many minutes of total outage for the payments ledger. Not an option.

**`pg_repack`** is an extension (and a client program) that does the rewrite online:

1. Creates a log table and a trigger that records every change to the original table.
2. Copies the live rows into a new table (applying the new fillfactor), and builds its indexes.
3. Replays the logged changes onto the new table.
4. Takes a **brief `ACCESS EXCLUSIVE` lock** to apply the last changes and swap the files, then drops the old ones.

It needs a primary key or a unique `NOT NULL` index, about the table's live size again in free disk, and a moment at the start and the end where it must get a strong lock. If a long-running query holds a conflicting lock, pg_repack waits, and everything queued behind it waits too (the same lock queue problem as any `ALTER TABLE`, covered in [Chapter 9](#db-schema-migrations)). The triggers also add write overhead for the duration. On flexible server, `pg_repack` is on the supported extensions list; you allow-list it with the `azure.extensions` server parameter, and because you aren't a true superuser you run the client with `--no-superuser-check` (`-k`). Check the current docs for the supported version.

**`REPACK`** is new in **PostgreSQL 19**. It's a built-in command that rewrites a table, bringing together what `VACUUM FULL` and `CLUSTER` do, and its **`CONCURRENTLY`** option rewrites the table while normal reads and writes continue, needing only short strong locks rather than holding one for the whole run. Being built in means no extension to install, no triggers on your table and no client program to babysit. The exact lock levels, prerequisites (such as the identity a table needs so changes can be replayed) and how `VACUUM FULL` and `CLUSTER` relate to it from now on are in the PostgreSQL 19 docs and release notes; check them before you script it.

On Azure Database for PostgreSQL flexible server, version 19 is in **preview, in a single region**. ShopScale's ledger runs on GA PostgreSQL 18, so in month 4 the tool is `pg_repack`, and `REPACK (CONCURRENTLY)` goes on the list for when version 19 is GA on flexible server and the team has upgraded.

```mermaid
quadrantChart
  title Reclaiming space, disruption vs space returned
  x-axis Little space returned --> All bloat returned
  y-axis Low disruption --> Blocks the table
  quadrant-1 Thorough but blocking
  quadrant-2 Blocking and pointless
  quadrant-3 Gentle, keeps space in the table
  quadrant-4 The sweet spot
  Plain VACUUM: [0.12, 0.08]
  Aggressive autovacuum tuning: [0.2, 0.12]
  REINDEX CONCURRENTLY for indexes: [0.45, 0.2]
  VACUUM FULL: [0.95, 0.95]
  CLUSTER: [0.9, 0.92]
  pg_repack: [0.88, 0.3]
  REPACK CONCURRENTLY in PG 19: [0.88, 0.22]
```

*Plain VACUUM keeps the space for reuse inside the table, which is usually what you want. You only rewrite when the bloat won't be reused, as after a one-off event like month 4.*

> **Watch out!** On flexible server with Premium SSD storage, **provisioned storage can grow but can't shrink**. pg_repack got ShopScale's table down to 71 GB (60 GB live plus 15% fillfactor headroom), but the two autogrow steps over the weekend stayed on the bill. Check the current docs for what your storage type allows, and treat storage autogrow alerts as incidents, not housekeeping.

### How ShopScale got out: the first week

```mermaid
gantt
  title Month 4 recovery plan for the ledger server
  dateFormat YYYY-MM-DD
  axisFormat Day %d
  section Today
  Terminate idle session and set role timeouts     :done, a1, 2026-01-01, 1d
  Drop orphaned cdc_trial slot                      :done, a2, 2026-01-01, 1d
  Manual VACUUM FREEZE on ledger.entries            :active, a3, 2026-01-01, 2d
  Batch event inserts to cut XID burn               :a4, 2026-01-02, 2d
  section This week
  Per-table autovacuum settings and alerts          :b1, 2026-01-03, 2d
  Move status out of indexes, fillfactor 85          :b2, 2026-01-04, 2d
  pg_repack ledger.entries off-peak                 :b3, 2026-01-06, 1d
  REINDEX CONCURRENTLY remaining bloated indexes    :b4, 2026-01-07, 1d
  section This quarter
  Append-only ledger.entry_events                    :c1, 2026-01-09, 30d
  Reporting moved to a read replica                  :c2, 2026-01-15, 14d
```

*Days are counted from the Monday of the incident in month 4. The order is the lesson: release the horizon first, then freeze, then tune, then shrink, then redesign.*

The order matters. Tuning autovacuum before releasing the horizon would have made it work harder at removing nothing. Running pg_repack before the freeze would have competed for I/O with the one job that protected the server from refusing writes. Once the idle session was terminated at 10:05, the next autovacuum log line on `ledger.entries` read "1184220391 removed", and the manual `VACUUM (FREEZE, VERBOSE, PARALLEL 4)` with a raised cost limit brought `age(datfrozenxid)` below 200 million within three days.

## Boundaries, trade-offs and anti-patterns

### When to use it

PostgreSQL's MVCC design shines when:

- **Readers must never block writers.** Long analytical reads and short writes coexist without lock waits, as long as the reads aren't *too* long.
- **Rollbacks are frequent.** Aborting a transaction is instant; there's no undo to apply.
- **Updates change unindexed columns and you leave page space.** With HOT and fillfactor, update-heavy tables such as counters, session state and job status stay compact.
- **Data is insert-mostly.** Append-only tables (events, ledgers done properly, audit logs) produce almost no dead tuples. Vacuum's main job there is setting visibility bits and freezing, and insert-triggered autovacuum (PostgreSQL 13 and later) does that early and cheaply.
- **You want one engine for OLTP and moderate reporting**, with reporting on a replica and timeouts on every role.

### When NOT to use it

- **Very hot single rows updated thousands of times a second.** Each update creates a new version; a single counter row becomes a chain of dead tuples that pruning chases. Shard the counter, batch the increments, or keep it in a cache and persist periodically.
- **Wide rows with one frequently changing column.** Updating a 2 KB row to change a 4-byte status copies 2 KB. Split the hot column into a narrow side table.
- **Queue tables with heavy churn and no vacuum tuning.** `SELECT ... FOR UPDATE SKIP LOCKED` queues work well in PostgreSQL, but only with aggressive per-table autovacuum; otherwise the queue's head becomes a graveyard every poll must step over. For high-volume messaging, use a broker.
- **Reporting that needs hours-long consistent snapshots on the primary.** Use a replica with `hot_standby_feedback` off (and accept cancellations), a logical copy, or a proper analytics store.
- **Teams who won't own vacuum.** Managed services run autovacuum for you; they don't choose your per-table settings, your timeouts or your slot hygiene.

### Hard boundaries and costs

| Boundary | Number or rule | Consequence |
|---|---|---|
| Transaction ID space | 32-bit, about 2.1 billion in the past at any time | Freezing is mandatory, not optional |
| Writes refused | About 3 million XIDs before wraparound (PG 14+) | An outage until vacuum completes |
| Warnings start | About 40 million XIDs before wraparound | Days at most on a busy server |
| Anti-wraparound trigger | `autovacuum_freeze_max_age`, 200 million by default | Can be raised (to about 2 billion max) but you only buy time |
| Vacuum failsafe | `vacuum_failsafe_age`, 1.6 billion (PG 14+) | Vacuum stops throttling and skips index cleanup |
| HOT eligibility | No indexed column changes and space on the same page | Indexing a status column turns off HOT for status changes |
| Space return to the OS | Only trailing empty pages, unless you rewrite | Rewrites need free disk about equal to the live size |
| Page size | 8 KB, tuples over about 2 KB are TOASTed | Updating a TOASTed value writes new TOAST chunks too |
| Default autovacuum workers | 3, sharing one cost budget | More workers without more budget means each goes slower |

> **Watch out!** Raising `autovacuum_freeze_max_age` to "make the anti-wraparound vacuums go away" only defers them, and makes each one bigger when it comes. Lower it instead on insert-heavy tables, so freezing happens little and often.

```mermaid
quadrantChart
  title Table shapes, write pattern vs MVCC friendliness
  x-axis Insert only --> Update heavy
  y-axis Needs heavy vacuum care --> Easy for MVCC
  quadrant-1 Updates that HOT can absorb
  quadrant-2 Append only, cheap to vacuum
  quadrant-3 Rare but nasty
  quadrant-4 Bloat factories
  events.page_views batched inserts: [0.05, 0.85]
  ledger.entry_events append only: [0.08, 0.9]
  Session state, unindexed columns: [0.7, 0.68]
  ledger.entries before the fix: [0.75, 0.12]
  Job queue with SKIP LOCKED: [0.9, 0.2]
  Single hot counter row: [0.97, 0.05]
  Bulk delete of old rows: [0.3, 0.25]
```

*The bottom-right is where MVCC hurts. Most fixes move a table up (indexes and fillfactor) or left (redesign to append-only).*

## Cross-engine comparison

All three engines give readers a consistent view without blocking writers, but they keep old versions in very different places, and that decides who cleans up and what goes wrong.

| | Azure SQL Database / SQL Server | PostgreSQL (flexible server) | Azure Cosmos DB for NoSQL |
|---|---|---|---|
| Default read behaviour | Azure SQL DB: RCSI on by default, readers read versions. SQL Server on-premises: locking Read Committed unless RCSI is turned on | Read Committed with MVCC, readers never block writers | Each request reads the current item at the account's consistency level; no multi-statement snapshots outside a transactional batch |
| Where old versions live | Version store: tempdb, or the in-database persistent version store when accelerated database recovery is on | **In the table itself**, as dead tuples on heap pages | Not exposed; the service manages storage internally |
| Update in place? | Yes, the row is updated in place and the old version is copied to the version store | No, always a new tuple (HOT keeps it on the same page) | Each write replaces the whole item, with a new `_etag` |
| Who cleans up | Background version cleanup | VACUUM and autovacuum, which you tune | The service, invisibly |
| Long transaction symptom | Version store or PVS grows, log can't truncate (`ACTIVE_TRANSACTION`) | Bloat everywhere and frozen xmin horizon, wraparound risk | Not applicable: no long user transactions |
| Space return | Shrink (fragmenting, discouraged) or index rebuild | Rewrite: VACUUM FULL, pg_repack or REPACK | Automatic; you pay for stored data and index |
| Wraparound equivalent | None that operators manage | 32-bit XIDs, freezing required | None |
| Process model | Threads in one process (SQLOS) | One process per connection | Fully managed, request-based (RU/s) |

How to read the table:

- **SQL Server puts history somewhere else; PostgreSQL keeps it in place.** In SQL Server, a long-running snapshot transaction grows tempdb's version store, or the persistent version store under accelerated database recovery, and stops the log truncating. **Gangadhar Shenoy** has chased that one on the on-premises warehouse, and it's covered in [Chapter 4](#db-concurrency). The table itself stays compact. In PostgreSQL, the same mistake bloats the tables you care about. Both engines punish long transactions; they just send the bill to different addresses.
- **Rollback cost is reversed.** SQL Server must undo logged changes (accelerated database recovery makes that near-instant by using the persistent version store). PostgreSQL's rollback is instant and its cleanup is deferred to vacuum.
- **Cosmos DB hides all of this**, and charges for it in RU/s and storage instead. There's no vacuum to tune and no wraparound to fear, but there are no multi-statement snapshots either. Its versioning surface is the `_etag` for optimistic concurrency and the change feed, covered in [Chapter 8](#db-cosmos-modeling).

> **Interview tip:** "Why does PostgreSQL need VACUUM and SQL Server doesn't?" Good answer: because PostgreSQL stores old row versions in the table and SQL Server stores them in a separate version store that it cleans up itself. Great answer: adds that SQL Server's version store has its own failure mode under long transactions, and that PostgreSQL's design makes rollback free and updates cheap when HOT applies.

## Scripts and Azure tuning

### 1. Who is holding the horizon? One query, four suspects

```sql
-- Run as a member of azure_pg_admin. Shows the oldest xmin holders of each kind.
WITH holders AS (
  SELECT 'session' AS kind,
         format('pid %s, %s@%s, %s', pid, usename, coalesce(application_name,''), state) AS who,
         backend_xmin AS xmin_held,
         now() - xact_start AS held_for
  FROM   pg_stat_activity
  WHERE  backend_xmin IS NOT NULL
  UNION ALL
  SELECT 'replication slot',
         format('%s (%s, active=%s)', slot_name, slot_type, active),
         coalesce(xmin, catalog_xmin),
         NULL
  FROM   pg_replication_slots
  UNION ALL
  SELECT 'standby feedback',
         format('%s via %s', application_name, client_addr),
         backend_xmin,
         NULL
  FROM   pg_stat_replication
  WHERE  backend_xmin IS NOT NULL
  UNION ALL
  SELECT 'prepared transaction',
         format('%s by %s', gid, owner),
         transaction,
         now() - prepared
  FROM   pg_prepared_xacts
)
SELECT kind, who, xmin_held, age(xmin_held) AS xid_age, held_for
FROM   holders
ORDER  BY age(xmin_held) DESC NULLS LAST
LIMIT  10;
```

During month 4 the top row was the finance tool's session, `xid_age` over a billion and `held_for` eleven days. Fix it, then prevent it:

```sql
-- Release the horizon now (Kamala confirmed with finance first)
SELECT pg_terminate_backend(48812);

-- Remove the orphaned slot that was pinning 41 GB of WAL
SELECT pg_drop_replication_slot('cdc_trial');

-- Prevent it: timeouts per role, not globally
ALTER ROLE finance_reporting SET idle_in_transaction_session_timeout = '15min';
ALTER ROLE finance_reporting SET transaction_timeout = '2h';      -- PostgreSQL 17 and later
ALTER ROLE finance_reporting SET statement_timeout   = '30min';
ALTER ROLE ledger_api        SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE ledger_api        SET statement_timeout   = '5s';
```

### 2. Wraparound watch: databases and the worst tables

```sql
-- Database level
SELECT datname, age(datfrozenxid) AS xid_age,
       mxid_age(datminmxid)      AS multixact_age
FROM   pg_database ORDER BY 2 DESC;

-- Table level: which tables are holding datfrozenxid back
SELECT c.oid::regclass AS table_name,
       age(c.relfrozenxid) AS xid_age,
       pg_size_pretty(pg_total_relation_size(c.oid)) AS total_size,
       s.last_autovacuum
FROM   pg_class c
JOIN   pg_stat_user_tables s ON s.relid = c.oid
WHERE  c.relkind IN ('r', 'm', 't')
ORDER  BY age(c.relfrozenxid) DESC
LIMIT  10;
```

### 3. Is autovacuum keeping up? A PL/pgSQL health function

```sql
CREATE OR REPLACE FUNCTION ops.vacuum_health(min_dead bigint DEFAULT 100000)
RETURNS TABLE (
  table_name      text,
  live_rows       bigint,
  dead_rows       bigint,
  dead_pct        numeric,
  trigger_at      bigint,
  overdue         boolean,
  xid_age         integer,
  last_autovacuum timestamptz
)
LANGUAGE plpgsql STABLE AS $$
DECLARE
  g_threshold bigint  := current_setting('autovacuum_vacuum_threshold')::bigint;
  g_scale     numeric := current_setting('autovacuum_vacuum_scale_factor')::numeric;
BEGIN
  RETURN QUERY
  SELECT s.relid::regclass::text,
         s.n_live_tup,
         s.n_dead_tup,
         round(100.0 * s.n_dead_tup / nullif(s.n_live_tup + s.n_dead_tup, 0), 1),
         -- per-table reloptions override the globals
         (coalesce(opt.threshold, g_threshold)
          + coalesce(opt.scale, g_scale) * c.reltuples)::bigint,
         s.n_dead_tup > (coalesce(opt.threshold, g_threshold)
          + coalesce(opt.scale, g_scale) * c.reltuples),
         age(c.relfrozenxid),
         s.last_autovacuum
  FROM   pg_stat_user_tables s
  JOIN   pg_class c ON c.oid = s.relid
  LEFT JOIN LATERAL (
    SELECT max(CASE WHEN o LIKE 'autovacuum_vacuum_threshold=%'
                    THEN split_part(o, '=', 2)::bigint END)  AS threshold,
           max(CASE WHEN o LIKE 'autovacuum_vacuum_scale_factor=%'
                    THEN split_part(o, '=', 2)::numeric END) AS scale
    FROM   unnest(coalesce(c.reloptions, '{}')) AS o
  ) opt ON true
  WHERE  s.n_dead_tup >= min_dead
  ORDER  BY s.n_dead_tup DESC;
END;
$$;

SELECT * FROM ops.vacuum_health();
```

A table that is "overdue" with a recent `last_autovacuum` is the horizon problem. A table that is overdue with an old `last_autovacuum` means workers are busy elsewhere or throttled.

### 4. Release, freeze and shrink

```sql
-- After the horizon is released: a fast, verbose, parallel manual vacuum with freezing.
SET vacuum_cost_limit = 4000;   -- this session only
SET maintenance_work_mem = '2GB';
VACUUM (FREEZE, VERBOSE, ANALYZE, PARALLEL 4) ledger.entries;

-- Watch it
SELECT relid::regclass, phase,
       round(100.0 * heap_blks_scanned / nullif(heap_blks_total,0), 1) AS pct_scanned,
       index_vacuum_count
FROM   pg_stat_progress_vacuum;

-- Indexes: rebuild the bloated ones online
REINDEX INDEX CONCURRENTLY ledger.ix_entries_merchant_created;

-- PostgreSQL 19 only (preview on flexible server): online rewrite, built in.
-- Shape only — check the PostgreSQL 19 docs for options and lock levels.
-- REPACK (CONCURRENTLY) ledger.entries;
```

On PostgreSQL 18, the online rewrite is pg_repack:

```bash
# Allow-list the extension on the server, then CREATE EXTENSION pg_repack in the database.
az postgres flexible-server parameter set \
  --resource-group rg-shopscale-data --server-name psql-shopscale-ledger \
  --name azure.extensions --value "PG_REPACK,PGSTATTUPLE,PG_BUFFERCACHE,PG_STAT_STATEMENTS"

# Run the client from a VM or container in the same virtual network.
# -k skips the superuser check (no true superuser on flexible server).
pg_repack -h psql-shopscale-ledger.postgres.database.azure.com -p 5432 \
  -U kamala@shopscale.example -d payments \
  -k --table=ledger.entries --jobs=4 --wait-timeout=60 --no-kill-backend
```

`--wait-timeout` and `--no-kill-backend` together make pg_repack give up, rather than kill other sessions, if it can't get its brief lock. Run it off-peak and check free storage first: it needs room for a full copy of the live table plus its indexes.

### 5. Per-table autovacuum and fillfactor

```sql
-- The ledger: start early, run fast, freeze early, leave room for HOT
ALTER TABLE ledger.entries SET (
  fillfactor                            = 85,
  autovacuum_vacuum_scale_factor        = 0.01,
  autovacuum_vacuum_threshold           = 10000,
  autovacuum_vacuum_insert_scale_factor = 0.01,
  autovacuum_analyze_scale_factor       = 0.005,
  autovacuum_vacuum_cost_limit          = 2000,
  autovacuum_vacuum_cost_delay          = 1
);

-- Insert-only events: freeze soon after load so anti-wraparound passes are cheap
ALTER TABLE events.page_views SET (
  autovacuum_vacuum_insert_scale_factor = 0.005,
  autovacuum_freeze_min_age             = 1000000,
  autovacuum_vacuum_cost_limit          = 1500
);

-- Check what is set
SELECT relname, reloptions FROM pg_class WHERE reloptions IS NOT NULL;
```

Per-table settings on a **partitioned** table apply to the partitions you create afterwards only if you set them on each partition; set them in your partition-creation routine ([Chapter 6](#db-postgres-scale) shows one).

### 6. Server parameters on flexible server

You don't edit `postgresql.conf` on flexible server. You change **server parameters** through the portal, the `az` CLI, Bicep or Terraform. Some are dynamic, and some (such as `shared_buffers`, `max_connections` and `shared_preload_libraries`) need a restart. The allowed range for each depends on your compute size.

```bash
RG=rg-shopscale-data
SRV=psql-shopscale-ledger

# Read the current value, its default, allowed values and whether it is static or dynamic
az postgres flexible-server parameter show -g $RG -s $SRV --name autovacuum_vacuum_cost_limit

# Global autovacuum: more budget, earlier start, more workers
az postgres flexible-server parameter set -g $RG -s $SRV --name autovacuum_vacuum_cost_limit --value 1200
az postgres flexible-server parameter set -g $RG -s $SRV --name autovacuum_vacuum_scale_factor --value 0.05
az postgres flexible-server parameter set -g $RG -s $SRV --name autovacuum_max_workers --value 6
az postgres flexible-server parameter set -g $RG -s $SRV --name autovacuum_work_mem --value 1048576   # in KB

# Safety nets
az postgres flexible-server parameter set -g $RG -s $SRV --name idle_in_transaction_session_timeout --value 600000  # ms
az postgres flexible-server parameter set -g $RG -s $SRV --name log_autovacuum_min_duration --value 10000          # ms
az postgres flexible-server parameter set -g $RG -s $SRV --name track_io_timing --value on

# Static parameters need a restart: schedule it
az postgres flexible-server restart -g $RG -n $SRV
```

Flexible server also offers **intelligent tuning**, which can adjust a small set of autovacuum and background-writer parameters within limits based on observed load. It's a reasonable baseline for the long tail of small tables; it doesn't replace per-table settings on your two biggest tables, timeouts, or slot hygiene. Check the current docs for exactly which parameters it may change.

### 7. KQL: autovacuum and wraparound in Log Analytics

Send the server's logs to a Log Analytics workspace with a diagnostic setting. With `log_autovacuum_min_duration` set, every slow autovacuum logs a summary. Category and column names below are **shape only — check the current docs**, because they differ between the `AzureDiagnostics` table and resource-specific tables.

```kusto
// Autovacuum runs that removed nothing while dead tuples piled up: the horizon symptom
AzureDiagnostics
| where ResourceProvider == "MICROSOFT.DBFORPOSTGRESQL"
| where Category == "PostgreSQLLogs"
| where Message has "automatic vacuum of table" and Message has "dead but not yet removable"
| extend table_name = extract(@'automatic vacuum of table "([^"]+)"', 1, Message),
         removed    = toint(extract(@'tuples: (\d+) removed', 1, Message)),
         not_yet    = tolong(extract(@'(\d+) are dead but not yet removable', 1, Message))
| where removed == 0 and not_yet > 1000000
| summarize runs = count(), max_not_removable = max(not_yet) by table_name, bin(TimeGenerated, 1h)
| order by TimeGenerated desc
```

```kusto
// Wraparound warnings from PostgreSQL itself: page immediately
AzureDiagnostics
| where ResourceProvider == "MICROSOFT.DBFORPOSTGRESQL"
| where Message has "must be vacuumed within" or Message has "to prevent wraparound"
| project TimeGenerated, Resource, Message
| order by TimeGenerated desc
```

Kamala's month-1 alert that saved the day was a simple scheduled query in a monitoring job that ran the `age(datfrozenxid)` query and pushed the number as a custom metric, alerting at 1 billion. Flexible server's enhanced metrics can also expose transaction ID and autovacuum metrics directly; check which metrics your server version publishes. Dashboards and alert routing are covered in the [Observability and SRE track](#sre-story).

### Production checklist

- **Graph `age(datfrozenxid)`** for every database and alert at 1 billion (warning) and 1.5 billion (page).
- **Alert on the oldest transaction**: any `xact_start` older than 1 hour on the primary pages someone.
- **Set timeouts per role**: `idle_in_transaction_session_timeout`, `statement_timeout` and, on PostgreSQL 17 and later, `transaction_timeout`. Reporting roles get longer limits, never unlimited.
- **Own every replication slot.** Alert when a slot is inactive or retains more than a set amount of WAL; drop orphans.
- **Decide `hot_standby_feedback` deliberately** on each read replica, knowing it trades primary bloat for fewer query cancellations.
- **Tune autovacuum per table** for your largest and busiest tables: scale factors around 1–5%, a bigger cost limit, and insert scale factors for append-only tables.
- **Raise the global cost limit** from the default 200 on modern SSD storage, and add workers only together with budget.
- **Check HOT percentage** on update-heavy tables. Keep frequently updated columns out of indexes and set fillfactor (80–90) where updates are common.
- **Measure bloat monthly** with `pgstattuple_approx` and `pgstatindex`; `REINDEX CONCURRENTLY` bloated indexes.
- **Rewrite online, never with `VACUUM FULL`** on production tables: pg_repack today, `REPACK (CONCURRENTLY)` when PostgreSQL 19 is GA on your platform.
- **Batch writes** in high-volume pipelines to cut XID consumption.
- **Log slow autovacuums** (`log_autovacuum_min_duration`) and ship logs to Log Analytics.
- **Treat storage autogrow as an incident**: on Premium SSD it can't be undone.
- **Don't run reports on the primary** inside long `REPEATABLE READ` transactions.

## War stories

> **War story:** *The cleanup job that made it worse.* A team noticed a 200 GB audit table and scheduled a nightly `DELETE FROM audit WHERE created_at < now() - interval '90 days'`. Each night created 20 million dead tuples; autovacuum, with default settings, kicked in hours later, competing with the morning peak. The table never shrank, because VACUUM only made the space reusable, and the indexes bloated from the deletes. **Lesson:** time-based retention belongs to partitioning, where you drop a whole partition in milliseconds with no dead tuples at all. That's exactly what ShopScale does with `events.page_views` in [Chapter 6](#db-postgres-scale).

> **War story:** *The replica that bloated the primary.* A company moved long BI queries to a read replica to protect the primary, and turned on `hot_standby_feedback` because analysts complained about cancelled queries. Six weeks later the primary's hottest table had tripled in size. The replica was reporting its oldest snapshot back to the primary, and vacuum on the primary was honouring it, exactly as if the reports were still running there. **Lesson:** a replica with feedback on isn't isolation from the primary's horizon. Give reporting a replica with feedback off and longer `max_standby_streaming_delay`, or a separate analytics copy.

> **War story:** *The migration that held a snapshot all weekend.* A schema migration tool wrapped a large backfill in one transaction "for safety" and ran it over a weekend: 400 million rows updated in a single transaction. Nothing it changed could be vacuumed until it committed, and because it held a snapshot for 50 hours, nothing anyone else changed could be either. On Monday the database was 60% larger and the backfill still hadn't finished. **Lesson:** backfill in batches of a few thousand rows, each in its own transaction, with pauses for vacuum. Expand–contract migrations in [Chapter 9](#db-schema-migrations) work this way.

## Interview corner

These questions come back, with full model answers and follow-ups, in [Interview bank · Tier 2](#db-interview-tier2) (MVCC, vacuum and autovacuum tuning) and [Interview bank · Tier 3](#db-interview-tier3) (wraparound and billion-row operations).

**Q1. Why does an UPDATE in PostgreSQL create bloat, and what are HOT updates?**

PostgreSQL never updates in place. It writes a new tuple version with a new `xmin` and sets `xmax` on the old one. The old version stays on the page until VACUUM confirms no snapshot can see it. Normally every index gets a new entry for the new version too. A HOT update happens when no indexed column changes and the new version fits on the same page: then no index entries are added, the old version links to the new one, and later page reads can prune the chain without VACUUM. You encourage HOT by keeping frequently updated columns out of indexes and by setting a fillfactor below 100.

**Q2. Autovacuum is running constantly but tables keep growing. What do you check?**

First, whether it can remove anything: the autovacuum log line "dead but not yet removable", or `n_dead_tup` staying high after a recent `last_autovacuum`. If so, find the xmin horizon holder: long or idle-in-transaction sessions in `pg_stat_activity`, replication slots, standby feedback from replicas and prepared transactions. Only if nothing is holding the horizon do I tune scale factors, the cost limit and delay, workers and `autovacuum_work_mem`, starting with per-table settings on the largest tables.

**Q3. Explain transaction ID wraparound and how you prevent it.**

XIDs are 32-bit and compared on a circle, so a row's `xmin` can only be about 2.1 billion transactions old before it would look like the future. VACUUM prevents that by freezing old committed tuples, and each table tracks `relfrozenxid`. Autovacuum forces an anti-wraparound vacuum at `autovacuum_freeze_max_age` (200 million). PostgreSQL warns about 40 million XIDs before the limit and stops assigning XIDs about 3 million before. Prevention: graph `age(datfrozenxid)`, alert at around 1 billion, keep the horizon moving with timeouts and slot hygiene, freeze insert-only tables early, and reduce XID burn by batching writes.

**Q4. A 400 GB table has 60 GB of live data. How do you get the space back without downtime?**

First make sure the dead tuples are removable and removed: release the horizon and run VACUUM. That makes space reusable but doesn't shrink the file. To shrink, rewrite online: pg_repack (trigger-based, short locks at the start and end, needs a primary key and free space for a copy), or on PostgreSQL 19, `REPACK (CONCURRENTLY)`. Not `VACUUM FULL`, which holds an `ACCESS EXCLUSIVE` lock throughout. Rebuild bloated indexes with `REINDEX CONCURRENTLY`. Then fix the cause, or it'll bloat again. And on managed storage, check whether provisioned disk can shrink at all.

## Key takeaways

1. **PostgreSQL never updates in place.** Every update and delete leaves a dead tuple that VACUUM must remove later.
2. **The xmin horizon is the real limit.** One long or idle transaction anywhere stops cleanup and freezing everywhere. Timeouts on every role are the cheapest fix you'll ever deploy.
3. **Bloat wastes disk, cache and I/O.** Measure it with `pgstattuple`, and rewrite online with pg_repack or, from PostgreSQL 19, `REPACK (CONCURRENTLY)`.
4. **HOT and fillfactor make updates cheap.** Keep hot columns out of indexes and leave room on the page.
5. **Tune autovacuum per table.** Start earlier with small scale factors, run faster with a bigger cost limit, and freeze append-only tables early.
6. **Wraparound is a counter you must graph.** Alert on `age(datfrozenxid)` at 1 billion, and reduce XID burn by batching writes.
7. **On flexible server,** change server parameters through Azure, know which need a restart, and remember that version 19 is preview in one region while 18 is GA.
8. **A ledger should be append-only.** The best vacuum strategy is a design that creates few dead tuples.

## Sources

- PostgreSQL documentation: [Routine vacuuming](https://www.postgresql.org/docs/current/routine-vacuuming.html), including [Preventing transaction ID wraparound failures](https://www.postgresql.org/docs/current/routine-vacuuming.html#VACUUM-FOR-WRAPAROUND)
- PostgreSQL documentation: [Automatic vacuuming parameters](https://www.postgresql.org/docs/current/runtime-config-autovacuum.html) and [Resource consumption: cost-based vacuum delay](https://www.postgresql.org/docs/current/runtime-config-resource.html)
- PostgreSQL documentation: [Concurrency control (MVCC)](https://www.postgresql.org/docs/current/mvcc.html), [Database page layout](https://www.postgresql.org/docs/current/storage-page-layout.html) and [Heap-only tuples (HOT)](https://www.postgresql.org/docs/current/storage-hot.html)
- PostgreSQL documentation: [Write-ahead logging](https://www.postgresql.org/docs/current/wal-intro.html) and [WAL configuration](https://www.postgresql.org/docs/current/wal-configuration.html)
- PostgreSQL documentation: [pgstattuple](https://www.postgresql.org/docs/current/pgstattuple.html), [pg_buffercache](https://www.postgresql.org/docs/current/pgbuffercache.html), [pageinspect](https://www.postgresql.org/docs/current/pageinspect.html) and [Progress reporting](https://www.postgresql.org/docs/current/progress-reporting.html)
- PostgreSQL: [PostgreSQL 19 released](https://www.postgresql.org/about/news/postgresql-19-released-3449/) (REPACK and REPACK CONCURRENTLY), [PostgreSQL 18 released](https://www.postgresql.org/about/news/postgresql-18-released-3142/) and [Versioning policy](https://www.postgresql.org/support/versioning/)
- pg_repack project: [pg_repack documentation](https://reorg.github.io/pg_repack/)
- Microsoft Learn: [Supported versions of PostgreSQL in Azure Database for PostgreSQL flexible server](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-supported-versions)
- Microsoft Learn: [Server parameters in Azure Database for PostgreSQL flexible server](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-server-parameters), [Autovacuum tuning](https://learn.microsoft.com/azure/postgresql/flexible-server/how-to-autovacuum-tuning) and [Intelligent tuning](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-intelligent-tuning)
- Microsoft Learn: [Extensions in Azure Database for PostgreSQL flexible server](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-extensions) and [Logs in Azure Database for PostgreSQL flexible server](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-logging)
- Sentry engineering blog, "Transaction ID Wraparound in Postgres" (2015), and Mailchimp's post-mortem of the 2019 Mandrill outage, both cited in general terms
- Alex Petrov, *Database Internals* (O'Reilly, 2019), chapters on MVCC and storage
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017), chapter 7 on transactions and snapshot isolation
- Hironobu Suzuki, *The Internals of PostgreSQL* (online book), chapters on concurrency control and vacuum processing
