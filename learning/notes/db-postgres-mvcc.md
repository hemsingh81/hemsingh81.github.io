---
title: Chapter 5 · PostgreSQL architecture, MVCC and vacuuming
track: Databases in Depth
date: 2026-12-02
summary: How PostgreSQL really stores rows and keeps their versions, why ShopScale's 60 GB payments ledger grew to 400 GB on disk, how a forgotten reporting transaction froze the cleanup line and pushed the server towards transaction ID wraparound, and how to tune autovacuum, freezing, fillfactor, HOT updates, pg_repack and the new REPACK (CONCURRENTLY) on Azure Database for PostgreSQL flexible server.
---

The payments ledger holds 60 GB of data. On disk, it takes 400 GB. The other 340 GB is nothing that anybody can read. After this chapter, you can find out who left it there, get the space back and keep it from growing again.

## Learning objectives

After reading this page, you'll be able to:

- Explain how MVCC keeps row versions
- Explain what VACUUM and autovacuum do
- Find what is stopping cleanup
- Measure and remove bloat
- Watch for transaction ID wraparound

## In short

PostgreSQL never writes over a row. Every `UPDATE` writes a **new version** of the row and marks the old one as expired. Every `DELETE` just marks a row as expired.

The old versions stay on the page. A background process called **VACUUM** removes them only when it can prove that no running transaction still needs them. Then it marks their space as free to use again.

This design is called **MVCC** (multi-version concurrency control, keeping many versions of a row). It is why readers in PostgreSQL never block writers, and writers never block readers.

The price is cleanup work. If VACUUM cannot keep up, or something stops it removing old versions, three things go wrong at once:

1. **Bloat** (wasted space). Tables and indexes fill with dead row versions and empty space. Scans read more pages, caches hold less useful data, and storage bills grow. ShopScale's `ledger.entries` table had **60 GB of live data in 400 GB on disk**.
2. **A stuck horizon.** VACUUM can only remove versions older than the oldest snapshot that any transaction still holds. A transaction left open for days is called a **long-running transaction**. It freezes that line, called the **xmin horizon**, for the whole server.
3. **Transaction ID wraparound.** PostgreSQL numbers transactions with a 32-bit counter. Old rows must be **frozen** (marked as permanently old) before the counter goes all the way around. Otherwise PostgreSQL will in the end refuse new writes to protect your data. A stuck horizon stops freezing too.

Key facts to remember:

- PostgreSQL runs **one operating-system process per connection**. SQL Server instead uses threads inside one process. That is why the number of connections matters so much (the subject of [Chapter 6](#db-postgres-scale)).
- Each row version carries **`xmin`** (the transaction that created it) and **`xmax`** (the transaction that expired it). PostgreSQL decides what you can see by comparing those numbers with your snapshot.
- **HOT updates** (heap-only tuples) do not touch indexes. This works when no indexed column changes and the new version fits on the same page. A lower **fillfactor** (how full pages are filled) leaves room for them.
- **Autovacuum** (automatic vacuum) starts on a table when its dead rows are more than `autovacuum_vacuum_threshold + autovacuum_vacuum_scale_factor × live rows`. The defaults (50 rows plus 20%) are far too slow to start for a big, busy table. So set values for each table.
- To give space back to the operating system you must **rewrite** the table. You can use:
  - `VACUUM FULL` (blocks everything),
  - the `pg_repack` extension (online, with short locks), or
  - from **PostgreSQL 19** (released 19 November 2026), the built-in **`REPACK (CONCURRENTLY)`**. On Azure Database for PostgreSQL flexible server, version 19 is in preview in some regions only, and 18 is GA (generally available).

> 🔗 **Deep dive:** The System Design track explains MVCC and isolation briefly in [MVCC and isolation levels, briefly](#sd-storage-engines/h-13-mvcc-and-isolation-levels-briefly). It explains the write-ahead log in [Under the hood: the write-ahead log](#sd-storage-engines/h-6-under-the-hood-the-write-ahead-log). This chapter goes deeper than both. It covers PostgreSQL's row headers, visibility rules and vacuum machinery.

## Words you need

| Word | Simple meaning |
|---|---|
| Tuple | One version of one row |
| Dead tuple | An old row version that nobody needs any more |
| VACUUM | The cleanup job that frees the space of dead rows |
| Autovacuum | VACUUM that starts by itself |
| Bloat | Wasted space in a table or index |
| Snapshot | The fixed picture of the data that a query sees |
| Xmin horizon | The oldest point that some transaction still needs to see |
| Freeze | Mark a row as so old that everyone can see it |
| Wraparound | The transaction counter goes round and starts again |
| WAL | Write-ahead log: changes are written here first |
| HOT update | An update that does not need new index entries |
| Fillfactor | How full a page is filled when rows are inserted |
| Replication slot | A marker that keeps WAL until a reader has taken it |
| Backend | The server process that serves one connection |

## The production database crisis

Nothing is slow this Monday morning. Only the disk is nearly full.

### Month 4, Monday 07:40: the storage alert

It is 07:40 on a Monday in month 4. **Kiran** is halfway through the weekend handover notes when the first alert arrives. It is the unexpected colour: amber for disk, not red for slowness.

"Ledger server, storage at 92 per cent," she reads aloud to an empty office. "Who fills a ledger disk over a weekend?" Nobody had. Something had been quietly *not emptying* it for eleven days.

The payments ledger server is an Azure Database for PostgreSQL flexible server running PostgreSQL 18.

It has used 92% of its storage. Storage autogrow (automatic disk growth) started twice over the weekend. So the disk is now twice the size it was a month ago. **Ashok** will see that on the bill.

Kiran sends the alert to **Nisha**, who owns the ledger. Nisha runs the first query every PostgreSQL engineer runs here:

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
-[ RECORD 1 ]---+------------------------
relname         | entries
heap            | 288 GB
indexes         | 112 GB
total           | 400 GB
n_live_tup      | 310412877
n_dead_tup      | 1184220391
last_autovacuum | 2026-..-.. (4 days ago)
```

The ledger has about **310 million live rows** and about **1.18 billion dead ones**. The live rows need about 60 GB for the table and indexes if packed tightly. The table and its indexes take 400 GB.

### 08:15: autovacuum is running, and doing nothing

Nisha checks whether autovacuum is stuck. It is not stuck. It is busy:

```sql
SELECT pid, relid::regclass, phase,
       heap_blks_total, heap_blks_scanned, heap_blks_vacuumed,
       index_vacuum_count
FROM   pg_stat_progress_vacuum;
```

A worker is on `ledger.entries`, in the "scanning heap" step, for the fourth time in four days. The server log, which flexible server sends to Log Analytics, tells the rest. Every autovacuum run on the table ends with a line like this:

```text
automatic vacuum of table "payments.ledger.entries":
  index scans: 0
tuples: 0 removed, 1494633268 remain,
  1184220391 are dead but not yet removable
removable cutoff: 2318440117, which was
  1061220419 XIDs old when operation ended
```

The key words are "Dead but not yet removable". Autovacuum found 1.18 billion dead row versions and **was not allowed to remove any of them**. The "removable cutoff" is the xmin horizon, and it is more than a billion transaction IDs old.

### 08:40: the transaction from eleven days ago

Something is holding the horizon back. There are four usual causes. Nisha checks all four with one query (you will find it in [Scripts and Azure tuning](#db-postgres-mvcc/h-scripts-and-azure-tuning)). Two answers come back.

The first is a session from the **finance reporting tool**:

1. Eleven days ago, a finance analyst opened a month-end matching workbook.
2. The tool opened a connection and ran `BEGIN ISOLATION LEVEL REPEATABLE READ`, so all its queries would see one consistent snapshot.
3. It ran the extract, then left the transaction open while the analyst checked the numbers.
4. The analyst closed the laptop. The company VPN kept the connection alive.

In `pg_stat_activity` the session shows `state = idle in transaction` and a `backend_xmin` eleven days old.

Nobody did anything unusual. The tool's default was "keep the snapshot until the user clicks Refresh". And the server's default `idle_in_transaction_session_timeout` is 0, which means never.

The second is a **logical replication slot** called `cdc_trial`. The data team created it during a trial of change data capture (copying changes out) in month 2. Later they removed the reader, but not the slot.

A logical slot does not hold back the row horizon for user tables. But it does keep **WAL**. The server has been keeping 41 GB of WAL that nothing will ever read.

### 09:30: the wraparound alert

At 09:30 a second alert fires. Nisha set it up in month 1 and had never seen it: **transaction ID age above 1 billion**.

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

"So the disk can wait?" asks Kiran.

"The disk can. The counter can't," says Nisha. "We can buy more disk. Nobody sells transaction IDs."

The ledger server uses them up fast. The ledger itself writes a few hundred transactions a second. The bigger user is the event pipeline.

`events.page_views` lives on the same server. It is fed by single-row `INSERT` statements in auto-commit mode, so each one is its own transaction. Together they use about **110 million transaction IDs a day**.

Freezing (the step that makes old rows safe from wraparound) cannot move past the xmin horizon either. So for eleven days, the database's oldest unfrozen transaction ID has not moved, while the counter kept going up. At this rate:

- In about eight days PostgreSQL will start printing `WARNING: database "payments" must be vacuumed within N transactions`.
- Only hours after that it would **refuse to give out new transaction IDs**. For ShopScale that means no payments.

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
    07.40 : Storage alert at 92 percent, Kiran pages Nisha
    08.15 : pg_stat_progress_vacuum shows vacuum busy but useless
    08.40 : Idle-in-transaction session and orphaned CDC slot found
    09.30 : XID age alert passes 1 billion, about 57 percent to wraparound
    10.05 : Session terminated, horizon jumps forward
    10.20 : Manual VACUUM FREEZE starts with raised cost limit
  section Week after
    Day 3 : XID age back under 200 million
    Day 6 : pg_repack shrinks the table online from 400 GB to 71 GB
```

*At every step in this timeline, a default setting did exactly what it was designed to do.*

### Where the 400 GB went

Nisha uses the `pgstattuple` extension (turned on through the server's list of allowed extensions) to measure the table exactly. The result, rounded:

```mermaid
pie title ledger.entries on disk, 400 GB in month 4
  "Live heap rows" : 41
  "Dead row versions not yet removable" : 172
  "Free space inside heap pages" : 75
  "Live index entries" : 19
  "Bloated index pages and dead index entries" : 93
```

*Only 60 GB of the 400 GB is data anyone can read. The rest is old history that PostgreSQL was told to keep, plus holes that nothing had filled yet.*

### The review: why the system allowed it

**Vikram** joins the incident call at 10:00 and asks the CTO's question: "Is this a PostgreSQL problem? Should we have put the ledger on Azure SQL?"

You answer it in the review the next day. It is not a PostgreSQL problem. It is four design choices that each looked harmless:

- **The ledger updates its rows.** Each payment's row is updated about four times: `pending`, `authorised`, `captured`, then `settled`, with `updated_at` and later a `settlement_batch_id`. A table called "ledger" that rewrites history is really a table of current state. Each update makes a new row version.
- **The status column is indexed.** The settlement job finds rows by `status`, so `status` is in an index. That means no status change can use the **HOT** shortcut. Each update also writes a new entry into every index on the table, and there are six.
- **The table uses the default fillfactor of 100.** Pages are filled completely on insert. So even updates that could be HOT have no room on the page for the new version.
- **Autovacuum uses defaults made for small tables.** With a 20% scale factor, a 310-million-row table waits for about 62 million dead rows before autovacuum even starts. And its I/O (disk work) budget, the **cost limit**, was the default. So each pass over a 400 GB table took most of a day.

Above all of this: **nothing limited how long a transaction could stay open.** The analyst's tool did what reporting tools do. The server let it.

> **Why PostgreSQL for the ledger, and not Azure SQL?** Both can carry a ledger with 60 GB of real data, so size doesn't decide. Skills do: Nisha knows this engine, and a move means new procedures, tools and habits. A new engine also wouldn't repair these design choices. Azure SQL has its own strong side, with Hyperscale up to 128 TB. **I'd change when** the people who run the ledger know T-SQL better. [Duel in detail](#why-sql/h-azure-sql-or-postgresql)

The fix plan you agree has three time frames:

1. **Today:** release the horizon, freeze, stop the damage.
2. **This week:** autovacuum settings for each table, timeouts on every role, remove the forgotten slot, shrink the table while it stays online.
3. **This quarter:** make the ledger append-only (only add rows), so it stops creating dead rows at all, and move reporting off the primary server.

To see why each of these works, you need to see how PostgreSQL stores a row.

## Storage engine and core mechanics

Nisha's numbers make sense once you know where PostgreSQL puts a row. So start with the processes and the memory, then the log, then the row itself.

> [!WARNING]
> One long or idle transaction can stop cleanup for the whole server. Set timeouts on every role.

### One process per connection: PostgreSQL vs SQL Server

**In plain English:** SQL Server runs every connection inside one big program that shares a fixed team of workers. PostgreSQL starts a separate program for every connection. That one difference explains why PostgreSQL cares so much about how many connections you open.

**The everyday comparison:** a restaurant.

- **SQL Server** is one big kitchen with a fixed team of cooks (worker threads), grouped under head chefs (schedulers, one per CPU). Orders (connections) arrive, and any free cook takes the next task. A thousand diners do not need a thousand cooks. SQL Server's **SQLOS** layer shares work among those threads inside a single `sqlservr` process. [Chapter 1](#db-storage-internals) covers that engine.
- **PostgreSQL** gives every diner a private cook. When a client connects, the main server process, the **postmaster**, creates a new operating-system process, called a **backend**. It serves only that connection for its whole life. The backend reads, plans and runs every query for that client, and exits when the client disconnects.

But a private cook who is waiting only costs wages. An idle backend also slows everyone else a little, because every new snapshot has to look at it.

```mermaid
flowchart TB
  C1["Client 1"] --> PM["postmaster<br/>listens on 5432, forks"]
  C3["Clients 2 to 900"] --> PM
  PM --> B1["Backend process 1<br/>own memory: work_mem, caches"]
  PM --> B3["Backend processes 2 to 900<br/>one per client"]
  subgraph SHM["Shared memory"]
    SB["Shared buffers<br/>8 KB pages"]
    WB["WAL buffers"]
    LK["Lock table, proc array,<br/>snapshot data"]
  end
  B1 --> SHM
  B3 --> SHM
  subgraph BG["Background processes"]
    CK["Checkpointer and<br/>background writer"]
    WW["WAL writer"]
    AV["Autovacuum launcher<br/>and workers"]
    IO["IO workers, PG 18 and later"]
  end
  BG --> SHM
```

*Every connection is a process. They share one memory area for pages, WAL and locks. A set of background processes does the cleanup work.*

What this means in practice:

- **Connections are expensive.** Creating the process, signing in (often with TLS encryption and an Entra token) and loading the backend's caches takes milliseconds. Each idle backend still uses memory. Each one also appears in the **proc array** (list of processes), which every new snapshot has to read. So thousands of mostly idle connections slow everyone down. PostgreSQL 14 made snapshots much cheaper with many connections. But the advice is the same: keep the number of server connections small and put a **pooler** (a connection sharer) in front. That is [Chapter 6](#db-postgres-scale)'s crisis.
- **Memory is per process and per operation.** `work_mem` is given for each sort or hash step, in each backend, and each parallel worker gets its own. A query with three hash joins, run by 200 connections, can use 600 × `work_mem`. SQL Server instead gives **query memory** from a shared pool, and makes queries wait when it is used up.

| | SQL Server and Azure SQL | PostgreSQL |
|---|---|---|
| Unit of work | Worker thread inside one process | One OS process per connection |
| Scheduling | SQLOS. Threads take turns. One scheduler per core | The operating system's scheduler |
| Cost of an idle connection | Small (a session, not a thread) | A whole process plus memory and a proc array slot |
| Query memory | Shared pool. Queries wait for memory | `work_mem` per operation per process. No central waiting |
| What limits connections | Worker and session limits for each service tier | `max_connections`, set by SKU (server size) on flexible server |
| Built-in pooling | Only client-side ADO.NET pooling | None in the server, so use PgBouncer (built in on flexible server) |

> **Aha!** In SQL Server you think "connections are cheap, threads are the limit". In PostgreSQL it is the other way round. The connection *is* the thread. So the number of connections is the number of things the CPU is handling.

#### Worked example: 900 connections and one bad minute

Illustrative, with `work_mem` at 16 MB. ShopScale's ledger server has 900 client connections open, and most are idle. At month-end, 200 of them run the same report query, which has three hash joins:

| Item | Sum | Memory |
|---|---|---|
| Idle backends | 700 × a few MB of private memory each | A few GB doing nothing |
| The report burst | 200 × 3 hash nodes × 16 MB | Up to 9.6 GB, given without any queue |
| SQL Server equivalent | Memory from one shared pool. Extra queries wait on `RESOURCE_SEMAPHORE` | Limited, but queries wait |

PostgreSQL does not make the 201st query wait for memory. The operating system finds the problem the hard way, by running out.

> **Check the limits:** the process model is why the number of *server-side connections* matters, not the number of clients. A pooler lets 900 clients share 50 backends. It does not make one slow query cheaper. And it cannot share a backend that is inside an open transaction.

**Edge cases and exceptions:**

- **Parallel workers are processes too.** A parallel query borrows extra backends, each with its own `work_mem`. So one query can use several times the memory you planned.
- **Connection storms.** After a failover or a new release, every client reconnects at once. Creating hundreds of backends, with TLS and token checks, can take seconds of CPU. Spread out reconnects with jitter (random delays).
- **Running out of memory kills one process, then all.** If the operating system kills a backend, the postmaster restarts every backend to protect shared memory. One greedy query becomes a short problem for the whole server.

### Shared buffers and the OS cache: two caches, one page

**In plain English:** PostgreSQL keeps recently used pages in its own memory area. The operating system keeps another copy in its file cache. A page can be in both, in one, or in neither.

PostgreSQL stores tables and indexes in **8 KB pages**, the same size as SQL Server's pages. When a backend needs a page:

1. It looks first in **shared buffers**, a fixed number of 8 KB slots in shared memory.
2. If the page is not there, PostgreSQL asks the operating system to read it from the data file.

Here PostgreSQL differs from SQL Server. It uses **buffered I/O** by default, so the operating system keeps its own copy in the **OS page cache**.

**The everyday comparison:** a desk and a bookshelf. Shared buffers is your desk: small, right in front of you, and you decide what stays on it. The OS page cache is the bookshelf behind you: bigger and quick to reach, but someone else (the kernel) decides what is on it.

The disk is the library across town. At home, a book is either on the desk or on the shelf. PostgreSQL often has the same page in both caches at once.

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

*EXPLAIN's "shared read" counts the right-hand path. It cannot tell you whether the read came from the kernel's cache or from the disk. `track_io_timing` can.*

Points that matter for tuning:

- **Shared buffers gets only a share of RAM, not all of it.** A common starting point is about 25% of memory. The rest is for the OS cache, for `work_mem` and for each process. Pages often sit in both caches. So giving shared buffers 80% of RAM wastes memory on double copies. On flexible server, `shared_buffers` has a default for each server size. Changing it needs a restart (check the current docs for the values for each SKU and the allowed range).
- **`effective_cache_size` does not reserve any memory.** It is a hint to the planner (the part that picks the query plan). It says how much of the database is likely cached in both layers. A higher value makes index scans look cheaper. Set it to about shared buffers plus the OS cache you expect.
- **Three processes write dirty (changed) pages:**
  - The **background writer** writes dirty buffers slowly, before they are needed.
  - The **checkpointer** writes all of them at each checkpoint.
  - A backend writes one itself if it needs a slot and finds only dirty ones. This shows as `buffers_backend` in older statistics views. It is a sign that the background writer cannot keep up.
- **PostgreSQL 18 added asynchronous I/O** (reading without waiting). The new AIO system is controlled by `io_method` (`worker` by default, `io_uring` on Linux, or `sync`). It lets sequential scans, bitmap heap scans and VACUUM ask for reads in advance. On flexible server, PostgreSQL 18 cannot be set to `io_uring`, so you get the `worker` method. PostgreSQL 19 replaces the single `io_workers` setting with `io_min_workers` and `io_max_workers`.

You can look inside shared buffers with the `pg_buffercache` extension. During the crisis Nisha found that 61% of shared buffers held pages of `ledger.entries`, and most of those pages were mostly dead rows. **Bloat is not only a disk problem. It wastes cache.** A table that is 85% junk needs almost seven times as much memory to keep its live rows ready.

"So we buy a server with more memory?" asks Vikram.

"Then we'd keep more dead rows warm," says Nisha. "The live ones fit easily, once the rest is gone."

#### Worked example: what bloat did to the cache

Illustrative numbers:

- 61% of shared buffers held `ledger.entries` pages.
- Only about 15% of each page was live.
- So only about 9% of the whole cache held live ledger rows.

After pg_repack the same rows fit in about a sixth of the pages. Without buying any memory, the ledger's active data suddenly fit. The "shared read" numbers in `EXPLAIN (ANALYZE, BUFFERS)` dropped to match.

> **Check the limits:** a high buffer hit ratio does not mean a healthy database. It means the pages you asked for were in memory, including dead ones you should not have needed. Look at what the hits are *for*.

**Edge cases and exceptions:**

- **Sequential scans use a small ring buffer.** A big scan, or a `VACUUM`, reuses a small set of buffers. So it does not push your busy pages out. One huge report does not empty the cache, but it does use the OS cache.
- **A restart empties shared buffers.** In the first minutes after a failover, data is read from disk. `pg_prewarm` can load a chosen set of tables again. Check that it is available on your server.
- **Big shared buffers have a cost on writes.** A larger cache holds more dirty pages, so each checkpoint has more to write. Tune checkpoints together with it.

### The write-ahead log: write the diary first

**In plain English:** before PostgreSQL changes anything in its data files, it writes a note about the change to a log. After a crash it replays the notes, so nothing committed is lost.

**The everyday comparison:** a ship's captain writes each change of course in the log book before turning the wheel. If the ship's instruments fail, the log tells you where the ship should be.

But a captain's log is kept for ever. WAL files are reused once a checkpoint means they are not needed, unless something such as a replication slot says "keep it for me".

PostgreSQL's **WAL** is the same idea as SQL Server's transaction log, which [Chapter 1](#db-storage-internals) covers.

- Before a changed data page may be written to its data file, the WAL record of the change must be safely on disk.
- On commit, only the WAL has to be flushed (forced to disk).
- The data pages can be written later, by the background writer and the checkpointer.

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

*Commit time is the time of a WAL flush. Everything else happens later. So when commits become slow, check the WAL disk's speed first.*

Facts to remember:

- **WAL is split into segment files**, 16 MB each by default. The checkpointer reuses segments once a checkpoint means they are not needed, unless something still needs them: a replica that is behind, a **replication slot**, or WAL archiving.
- **A checkpoint happens every `checkpoint_timeout`** (5 minutes by default), or when the WAL since the last checkpoint reaches **`max_wal_size`**, whichever comes first. If the log says checkpoints happen "too frequently", raise `max_wal_size`.
- **Full-page writes.** The first time a page changes after a checkpoint, PostgreSQL writes the **whole 8 KB page** into the WAL. This protects against half-written (torn) pages. So very frequent checkpoints create much more WAL. VACUUM touches many pages once, so it also creates a lot of WAL.
- **`synchronous_commit`** controls whether a commit waits for the WAL flush (and, with synchronous replication, for the standby). If you turn it off for one transaction (`SET LOCAL synchronous_commit = off`), a crash can lose the last few hundred milliseconds of commits. It never corrupts data. That can be acceptable for page-view events. It is never acceptable for the ledger.
- **On flexible server with zone-redundant high availability** (a standby in another zone), the standby also confirms commits before they are acknowledged. So commit time includes a round trip to another zone. The disaster-recovery side of that is in [Databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first).

#### Worked example: what a ledger commit waits for

One status change on `ledger.entries`, with illustrative timings on flexible server with zone-redundant HA:

| Step | Rough cost |
|---|---|
| Write the new tuple and WAL record into memory | Microseconds |
| Flush WAL to the primary's disk on `COMMIT` | Around a millisecond |
| Wait for the standby in another zone to confirm | A round trip to another zone, often another millisecond or two |
| Write the data page to its file | Not now: the checkpointer does it later |

That is why ledger commits were never the problem in month 4. The cost of MVCC comes later, as vacuum work, not at commit time.

> **Check the limits:** WAL makes committed changes survive a crash. It does not protect you from a bad `UPDATE`, which is logged and replayed just as faithfully. To undo a human mistake you need point-in-time restore (go back to an earlier time), not crash recovery.

**Edge cases and exceptions:**

- **`UNLOGGED` tables skip WAL.** They are fast, but they are emptied after a crash and are not copied to standbys. They are fine for temporary data, never for the ledger.
- **Vacuum creates WAL.** Freezing and cleaning change many pages, and the first change to each page after a checkpoint writes the whole 8 KB page. The month-4 `VACUUM FREEZE` created a large amount of WAL, so replicas fell behind while it ran.
- **A slow standby slows commits.** With synchronous HA, commit time includes the standby. So a struggling standby appears as slow commits on the primary.

> **Watch out!** A **replication slot** makes sure its reader never misses WAL, by stopping the server from reusing it. That promise has no end date. ShopScale's forgotten `cdc_trial` slot held 41 GB of WAL. If nobody had looked, it would have kept growing until the disk was full. Since PostgreSQL 13, `max_slot_wal_keep_size` can limit it. Check whether your flexible server version and settings allow you to set it.

> **Mini-challenge:** suppose nobody had found `cdc_trial`. Storage autogrow is on, and there is no `max_slot_wal_keep_size`. What happens over the next few months?
>
> <details><summary>Answer</summary>
>
> WAL keeps building up as fast as the server writes. Autogrow keeps buying disk, which on Premium SSD cannot be given back. If growth ever reaches a limit, a server that cannot write WAL cannot commit anything. With `max_slot_wal_keep_size` set, PostgreSQL would instead cancel the slot once it fell too far behind. The trial's reader loses its place, and the ledger keeps working. An alert on kept WAL would catch it first.
>
> </details>

### MVCC: every row is a stack of dated photographs

**In plain English:** PostgreSQL never writes over a row. A change writes a new copy and marks the old one with the time it stopped being current. Each reader sees the copies that were current when its snapshot was taken.

**The everyday comparison:** a noticeboard where nobody may erase anything. To change a notice, you pin a new copy next to it and write "replaced on Tuesday" on the old one. Someone who came into the room on Monday keeps reading the Monday version, because their view of the board is fixed at the moment they came in.

Someone who arrives on Wednesday reads the new one. Later, a caretaker removes old notices that nobody in the room could still be reading.

But on a real noticeboard, the old notice sits next to the new one. In PostgreSQL the new version can be on a completely different page, so the old one keeps a forwarding address.

That is PostgreSQL's MVCC:

- the notices are **tuples** (row versions),
- the dates are **transaction IDs**,
- your view of the board is a **snapshot**,
- the caretaker is **VACUUM**.

#### The tuple header

Every row version on a heap (table) page starts with a header of about 23 bytes. The fields that matter here:

| Field | Meaning |
|---|---|
| `xmin` | The transaction ID that **inserted** this version |
| `xmax` | The transaction ID that **deleted or updated** it (0 if nobody has) |
| `ctid` | The physical address `(page, item)` of this version, or of its newer version after an update |
| `t_infomask` | Hint bits (small saved answers): "xmin committed", "xmin aborted", "xmax committed", "frozen" and others |
| `cmin` / `cmax` | The command number inside the transaction, so a statement does not see its own later changes |

You can see the hidden system columns directly. This is the best way to make MVCC real for a team:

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

The old version at `(48211,7)` is still on its page, now with `xmax = 2318441377`. With the `pageinspect` extension you can read it directly. This is how Nisha showed the team that "deleted" rows are still really there.

#### How visibility is decided

When a transaction takes a snapshot, PostgreSQL records three things:

- the lowest transaction ID still running (`xmin` of the snapshot),
- the next ID to be given out (`xmax` of the snapshot),
- the list of IDs in between that are still in progress.

For each tuple, the rule is about this:

1. If the tuple's `xmin` was aborted (cancelled), or is still in progress (and is not me), or started after my snapshot: **invisible**.
2. Otherwise, if `xmax` is 0, or aborted, or still in progress, or started after my snapshot: **visible**.
3. Otherwise the delete is committed and I can see it: **invisible**.

To check whether a transaction committed, PostgreSQL looks it up in the **commit log** (`pg_xact`). To avoid doing that for every tuple every time, the first reader who finds the answer saves a **hint bit** in the tuple header.

That is why the first `SELECT` after a big load can write to disk: it is setting hint bits.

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

*The report never touched the rows being updated. It did not need to. Just holding a snapshot is enough to stop every newer dead tuple on the server from being removed.*

That last point surprises people. For normal tables the xmin horizon covers the **whole database** (and the whole server for the shared catalogues). VACUUM cannot know which tables an open transaction will read next. So it must keep every version that the snapshot might need, everywhere.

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

*Month 4 in one picture: 1.18 billion tuples were in "dead, not removable". The only way out of that state was to close one transaction.*

#### Worked example: one payment, four versions

Entry 900000123 through its life, before this quarter's redesign:

| Transaction | Change | Versions on disk for this entry |
|---|---|---|
| T1 | `INSERT`, status `pending` | 1 live |
| T2 | `authorised` | 1 live, 1 dead |
| T3 | `captured` | 1 live, 2 dead |
| T4 | `settled`, with `settlement_batch_id` | 1 live, 3 dead |

Multiply by 310 million live entries, and the 1.18 billion dead tuples are no longer a mystery. There are about four versions per payment. Three of them were waiting for a vacuum that the horizon did not allow.

> **Check the limits:** MVCC stops readers and writers blocking each other. It does not stop writers blocking writers: two updates to the same row still queue on the row lock. Also, under Read Committed each *statement* takes a new snapshot. So two statements in one transaction can see different data.

**Edge cases and exceptions:**

- **Sequences (number generators) are not MVCC.** `nextval()` is not rolled back, so a rolled-back insert leaves a gap in the IDs. Never promise auditors IDs with no gaps from a sequence.
- **Row locks write to the row.** `SELECT ... FOR UPDATE` records the locker in the tuple's `xmax`. It makes no dead tuple, but it changes the page and creates WAL.
- **Subtransactions have a limit.** Each `SAVEPOINT` that writes gets its own XID (transaction ID). More than 64 in one transaction overflows a cache in each backend. That slows visibility checks, mainly on replicas. ORMs (libraries that write SQL for you) and PL/pgSQL exception blocks create savepoints without telling you.

> **Mini-challenge:** Nisha runs the `ctid` demo above on production. Then she is called into a meeting before `COMMIT` and stays there for an hour. What does her open transaction do?
>
> <details><summary>Answer</summary>
>
> Two things.
>
> - Her `UPDATE` holds a row lock on entry 900000123. So the ledger API's next status change for that payment waits. With `statement_timeout` at 5 s for `ledger_api`, it fails.
> - Her transaction holds the xmin horizon for an hour. So vacuum cannot remove anything newer, anywhere in the database.
>
> Her own role needs an `idle_in_transaction_session_timeout` too. Run demos on a copy.
>
> </details>

> **Aha!** A `ROLLBACK` in PostgreSQL is instant. SQL Server has to undo the logged changes (Azure SQL's accelerated database recovery makes that much shorter). PostgreSQL just marks the transaction as aborted in the commit log, and every tuple it wrote becomes dead. You pay later, as vacuum work.

### HOT updates and fillfactor: the update that skips the indexes

**In plain English:** if an update changes no indexed column, and there is room on the same page, PostgreSQL can leave the indexes alone completely. Fillfactor is how you keep that room free.

**The everyday comparison:** a library whose catalogue cards say "shelf 12, slot 7". A new edition of the book goes on the same shelf, with a note in slot 7: "the newer edition is next to me".

Then no catalogue card changes. If you put it on another shelf, the title, author and subject catalogues all need new cards.

In a library, the chain of notes would only get longer. PostgreSQL trims the chain when it visits the page.

A normal update creates a new tuple, maybe on a different page, with a new `ctid`. Every index on the table points to tuples by `ctid`. So **every index** needs a new entry for the new version, even indexes on columns that did not change.

`ledger.entries` has six indexes. So one status change meant one new table tuple plus six new index entries. Later there were seven things for VACUUM to clean up.

**HOT** (heap-only tuple) avoids that. It works if an update meets two conditions:

1. **No column used by any index changes.** This includes columns in index expressions and in partial-index conditions. Since PostgreSQL 16, columns covered only by "summarising" indexes such as BRIN do not block HOT.
2. **The new version fits on the same heap page.**

Then PostgreSQL writes the new version on the same page, links to it from the old one, and adds **no index entries at all**. Index scans arrive at the old position and follow the link along the page.

Even better, any backend that reads the page later can **prune** (remove) dead HOT versions right away, without waiting for VACUUM.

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

*A HOT update costs one table write. A non-HOT update on a table with six indexes costs seven writes now and seven cleanups later.*

**Fillfactor** is how you make room for condition 2. It sets how full PostgreSQL fills a table page on insert. The default for tables is 100 (completely full). At 85, inserts stop at 85%, leaving about 1.2 KB per page free for updated versions. B-tree indexes have their own fillfactor, 90 by default.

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

Before the fix, `ledger.entries` had a HOT percentage of 3%. Changing only the fillfactor would not help, because `status` was indexed. The real fix was in the design:

- The settlement job's index on `status` was replaced by an index on `(settlement_batch_id)`, plus a small **separate queue table** of entries waiting for settlement. So `status` was removed from every index.
- `updated_at` was never indexed. So with free space on the page, status changes became HOT.
- In this quarter's redesign, status changes moved to an append-only `ledger.entry_events` table. A ledger should have been like that from the start.

#### Worked example: the write bill for one payment

Three status changes per payment, six indexes on the table:

| | Table writes | Index entries written | Cleanup later |
|---|---|---|---|
| Before: `status` indexed, fillfactor 100 | 3 | 18 | 3 dead tuples plus 18 dead index entries |
| After: `status` not in any index, fillfactor 85 | 3 | 0 when the update is HOT | Cleaned on the page, often without waiting for vacuum |

For each payment, that is 21 writes down to 3. At a few hundred payments a second, it is the difference between six indexes bloating and six indexes not changing at all.

> **Check the limits:** HOT works only inside one page. If the page is full, the update moves, and every index gets an entry even though no indexed column changed. PostgreSQL 16 added `n_tup_newpage_upd` to `pg_stat_user_tables`. A high value means fillfactor, not indexes, is stopping HOT.

**Edge cases and exceptions:**

- **Writing the same value is fine.** ORMs often send every column. PostgreSQL compares old and new values of indexed columns, so `status = status` does not block HOT. It still writes a whole new tuple.
- **One new index can turn HOT off.** If you index `updated_at` for a "recently changed" screen, every update becomes non-HOT again, because every update changes it.
- **Fillfactor costs space at the start.** At 85, the table is about 15% larger on day one. You pay that on purpose. Do not let a bloat report flag it.

> **Mini-challenge:** a developer on the ledger team asks for a B-tree index on `updated_at` for a "changed in the last hour" screen. What do you suggest instead?
>
> <details><summary>Answer</summary>
>
> Read it from the append-only `ledger.entry_events` table, indexed on its creation time. That time never changes after insert. An index on `ledger.entries.updated_at` would make every status change non-HOT and bring back the heavy index changes of month 4.
>
> </details>

> **Watch out!** `ALTER TABLE ... SET (fillfactor = 85)` affects only pages written **after** the change. Pages that are already full stay full until the table is rewritten, by `VACUUM FULL`, `pg_repack` or `REPACK`. ShopScale's rewrite in week 1 applied the new fillfactor to the whole table at once.

> **Try this yourself:** create a table with one indexed column and one column with no index. Insert 100,000 rows. Then update only the column with no index, twice. Compare `n_tup_hot_upd` with fillfactor 100 and fillfactor 80. Then update the indexed column and watch HOT drop to zero.

### Bloat: what it is and how to measure it

**In plain English:** bloat is disk space that a table or index keeps but that contains nothing anyone can read.

**Bloat** is space in a table or index that holds no live data. It includes dead tuples not yet removed, and free space that VACUUM left behind and nobody has reused. Some bloat is healthy.

A table with many updates and fillfactor 85 *should* have free space. For example, after the repair `ledger.entries` is 71 GB for 60 GB of live rows. Those 11 GB are room for the next versions, not waste. The problem is bloat that keeps growing, or that you pay to cache and scan.

Why VACUUM does not make the file smaller: plain VACUUM marks the space of dead tuples as free. It records it in the **free space map** (FSM), so later inserts and updates can reuse it.

It gives space back to the operating system only when whole pages at the **end** of the table are empty. In a busy table this almost never happens.

**The everyday comparison:** a car park. VACUUM marks the empty spaces as available again. But it cannot make the car park smaller while cars are spread over every floor.

To close a floor, somebody must first move the cars together. That is a rewrite, and plain VACUUM does not do it.

**Index bloat** is a separate problem. A B-tree page that is half empty stays in use. VACUUM removes dead index entries and can reuse **completely** empty index pages.

It does not join half-empty ones. The indexes that bloat most are those on always-increasing keys with deletes behind them, and those on columns that are updated often. PostgreSQL 13's B-tree **deduplication** (storing repeated values once) and PostgreSQL 14's **bottom-up index deletion** reduce index bloat from non-HOT updates. They do not remove it completely.

There are three ways to measure, from cheap to exact:

| Method | What it gives you | Cost |
|---|---|---|
| `pg_stat_user_tables` (`n_live_tup`, `n_dead_tup`) | Estimated live and dead counts, last vacuum times | Free, approximate |
| Estimate queries based on `pg_stats` (the widely shared "bloat estimate" queries) | Expected size vs actual size for each table and index | Cheap. Can be very wrong for wide or TOASTed rows (large values stored separately) |
| `pgstattuple` extension: `pgstattuple_approx()` for tables, `pgstatindex()` for B-trees | Exact or nearly exact dead and free space, index leaf density (how full index pages are) | Reads the table or index, so run it at quiet times on big tables |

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

For indexes the fix is cheap and runs online. **`REINDEX INDEX CONCURRENTLY`** (PostgreSQL 12 and later) builds a new copy and swaps it in. If it fails part way, it leaves an `INVALID` index with a `_ccnew` ending in its name. You must remove it.

#### Worked example: the 400 GB, before and after

Using the pie chart's numbers:

| Stage | On disk | Live data | Free-to-reuse space inside the files |
|---|---|---|---|
| Monday 07:40 | 400 GB | 60 GB | Little: 172 GB of it is dead tuples that nobody may remove |
| After the horizon is released and VACUUM runs | Still 400 GB | 60 GB | About 340 GB, now free for new rows |
| After pg_repack at fillfactor 85 | 71 GB | 60 GB | The 15% spare room, on purpose |

Ashok puts his finger on the middle row. "The cleaning worked, and we still pay for 400 GB?"

"Yes," says Nisha. "The space is free again, but only for this table's own new rows."

> **Check the limits:** some bloat means the design is working. A table at fillfactor 85, or one with steady updates, *should* have free space that it reuses. Compare bloat with what the table needs, not with zero. Otherwise you will rewrite healthy tables for nothing.

**Edge cases and exceptions:**

- **Statistics can disappear after a failover.** Dead-tuple counts are not copied to replicas. So a new primary may believe every table is clean, and autovacuum waits. Run `VACUUM (ANALYZE)` on the biggest tables after a failover.
- **TOAST has its own bloat.** Large values live in a separate TOAST table with its own dead tuples. Check it too, not only the main table.
- **Indexes bloat again if the cause stays.** `REINDEX CONCURRENTLY` on an index fed by non-HOT updates gives you a few weeks, not a cure.

### Autovacuum: the caretaker's rota

**In plain English:** autovacuum is a background scheduler. It decides which tables need cleaning, then cleans them slowly enough that your queries are not hurt.

**The everyday comparison:** a hotel's cleaning schedule. There are three cleaners, a rule that a floor is cleaned once 20% of its rooms have checked out, and a limit on rooms per hour. That is fine for a small guest house.

For a hotel with 310 million rooms, 20% is 62 million dirty rooms before anyone starts cleaning. But hotel cleaners can clean an empty room at once.

Vacuum cannot clean a room while a guest who arrived earlier might still look into it.

**Autovacuum** has a launcher process. It wakes every `autovacuum_naptime` (1 minute by default) and looks at each database's statistics. It starts up to `autovacuum_max_workers` (3 by default) worker processes on the tables that need care. A worker does what `VACUUM` does on a table. It also does `ANALYZE` (refreshing statistics) if enough rows changed.

#### When does a table get vacuumed?

A table is vacuumed when **any** of these is true:

```text
dead tuples >
    autovacuum_vacuum_threshold
  + autovacuum_vacuum_scale_factor * reltuples

inserted tuples (PG 13+) >
    autovacuum_vacuum_insert_threshold
  + autovacuum_vacuum_insert_scale_factor
    * reltuples

age(relfrozenxid) (anti-wraparound) >
    autovacuum_freeze_max_age
```

It is analysed when changed rows are more than `autovacuum_analyze_threshold + autovacuum_analyze_scale_factor × reltuples`.

The defaults are worth remembering:

| Setting | Default | What it means for a 310-million-row table |
|---|---|---|
| `autovacuum_vacuum_threshold` | 50 rows | Does not matter at this size |
| `autovacuum_vacuum_scale_factor` | 0.2 (20%) | Waits for about **62 million** dead rows |
| `autovacuum_vacuum_insert_threshold` / `_scale_factor` | 1,000 / 0.2 | Insert-only tables are also vacuumed, mainly to set visibility and freeze |
| `autovacuum_analyze_scale_factor` | 0.1 (10%) | Statistics refresh after 31 million changes |
| `autovacuum_vacuum_cost_limit` | -1, so it uses `vacuum_cost_limit` = 200 | The I/O budget for each round, shared by all running workers |
| `autovacuum_vacuum_cost_delay` | 2 ms (PG 12 and later) | How long to sleep after spending the budget |
| `autovacuum_freeze_max_age` | 200 million | Forces an anti-wraparound vacuum |
| `autovacuum_max_workers` | 3 | Big tables can take all three |

The same 20% is quick for a small table and very late for a big one. For example, a table with 1,000 rows is cleaned after about 250 dead ones. The ledger waits for 62 million.

PostgreSQL 18 adds **`autovacuum_vacuum_max_threshold`**. It is an upper limit on the dead-row trigger. So very large tables do not wait for tens of millions of dead rows, even with the default scale factor. Check the PostgreSQL 18 docs for its default and how it works together with your table settings.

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

*There are two separate questions: is it time to start, and how fast may it go. On big tables, the defaults are too late for the first and too slow for the second.*

#### The cost model: why one pass took a day

Vacuum slows itself down with a points system. Each page it touches costs points:

- `vacuum_cost_page_hit` (1) for a page found in shared buffers,
- `vacuum_cost_page_miss` (2 since PostgreSQL 14) for a page read from outside,
- `vacuum_cost_page_dirty` (20) for a page it changes.

When it has spent `cost_limit` points, it sleeps for `cost_delay`. The limit is **shared** by all autovacuum workers running at once. So adding workers does not do more work unless you also raise the limit.

With the defaults, the budget is 200 points per 2 ms. If every page is changed (as when removing dead tuples from a table with many updates):

- that is 10 pages per 2 ms,
- about 5,000 pages a second,
- or about 40 MB/s, shared by all workers.

One pass over 288 GB of table plus 112 GB of indexes ran for most of a day. It also needed several passes over the indexes, because the list of dead tuples did not fit in memory. Meanwhile the table kept growing.

Two more memory settings matter for big tables:

- **`autovacuum_work_mem`** (uses `maintenance_work_mem` if not set) holds the list of dead tuple IDs. If it fills, vacuum must scan **every index** once for each fill. PostgreSQL 17 replaced the old list with a much smaller structure and removed the old 1 GB limit. So versions 17 and later need far fewer index passes.
- **Cleaning indexes in parallel.** A manual `VACUUM (PARALLEL n)` can vacuum several indexes at once. Autovacuum does not do this.

#### Per-table settings: tune the big ones, leave the rest

Global settings apply to every table. The ledger and the events tables are special, so you tune each one with storage parameters (`ALTER TABLE ... SET (autovacuum_vacuum_scale_factor = 0.01, ...)`). The full settings ShopScale used are in [Scripts and Azure tuning](#db-postgres-mvcc/h-scripts-and-azure-tuning).

A table with its own cost limit or delay is left out of the shared budget, so its worker gets the full budget. That is exactly what you want for one very important table. It is exactly what you do not want for fifty tables at once. For example, three workers on three such tables would each take a full budget, from the same disk that the payments need.

#### Worked example: earlier and faster, in numbers

| | Defaults | ShopScale's settings for `ledger.entries` |
|---|---|---|
| When it starts | 50 + 20% of 310 million: about 62 million dead rows | 10,000 + 1% of 310 million: about 3.1 million |
| Speed limit from the settings | 200 points per 2 ms: about 5,000 changed pages a second, about 40 MB/s | 2,000 points per 1 ms: about 100,000 changed pages a second |
| What really limits it | The settings | The storage's IOPS (operations per second) and data speed |

The new limit is only a maximum, not the real speed. Once the settings no longer slow it down, the disk does. That is exactly where you want the limit to be.

> **Check the limits:** tuning changes *when* vacuum starts and *how fast* it may go. It cannot remove tuples that the horizon protects, and it never makes a file smaller. If the log says "dead but not yet removable", no setting on this page helps.

**Edge cases and exceptions:**

- **Manual VACUUM is not slowed down by default.** `vacuum_cost_delay` is 0 for manual runs. So the higher `vacuum_cost_limit` in script 4 only matters if a delay is set. A manual vacuum at full speed during busy hours can overload the storage. Run it at quiet times or set a small delay.
- **Anti-wraparound vacuums do not move out of the way.** A normal autovacuum cancels itself when someone wants a conflicting lock. An anti-wraparound one does not. So an `ALTER TABLE` queues behind it, and everything queues behind the `ALTER`.
- **Tables that are often locked never finish.** Frequent DDL, `LOCK TABLE` or `TRUNCATE` on a table keep cancelling its autovacuum. Look for repeated "canceling autovacuum task" lines in the log.
- **Big tables take the workers.** With three workers busy on three huge tables, a small busy queue table can wait for hours. More workers need more budget, or limits for each table.

> **Mini-challenge:** someone raises `autovacuum_max_workers` from 3 to 6 and leaves the cost limit at 200. Does vacuum finish twice as fast?
>
> <details><summary>Answer</summary>
>
> No. The budget is shared. So each of six workers runs at about half the speed that each of three did. Total work barely changes. You just have more tables half-vacuumed at once. Tables with their own cost limit are the exception, because they are not part of the sharing.
>
> </details>

> **Interview tip:** someone says "autovacuum can't keep up". Ask which of three things is true. It starts too late (scale factor). It runs too slowly (cost limit and delay, workers). Or it runs but **cannot remove anything** (the horizon). On a dashboard the third looks like the first two, and no amount of tuning fixes it.

### The xmin horizon: who's holding it back

**In plain English:** the xmin horizon is the oldest snapshot that anything on the server might still need. VACUUM may only remove row versions that died before it. When the horizon moves forward, cleanup continues. When it is stuck, cleanup stops everywhere.

**The everyday comparison:** a museum removes an exhibit. It may not throw it away while a visitor who arrived before that is still in the building. This is true even if that visitor is asleep in the café.

Museum guards walk through the rooms and find that visitor. PostgreSQL can see the sleeper too, in `pg_stat_activity`, but by default nobody is told to look.

Four things hold the horizon back. Check all four whenever "dead but not yet removable" appears:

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

*Each branch is one column in a single diagnostic query. Check all four before you change an autovacuum setting.*

The fixes are mostly timeouts and clear owners:

- **`idle_in_transaction_session_timeout`** ends a session that sits idle inside an open transaction. Set it on application and reporting roles: `ALTER ROLE finance_reporting SET idle_in_transaction_session_timeout = '15min';`.
- **`transaction_timeout`** (PostgreSQL 17 and later) limits the total length of any transaction, active or idle.
- **`statement_timeout`** limits single statements. Set it for each role, not for everyone, so maintenance jobs can still run long.
- **Read replicas and `hot_standby_feedback`.** With feedback on, a long query on the replica holds back vacuum on the **primary**, which brings the month-4 problem straight back. With it off, the replica may cancel long queries with "canceling statement due to conflict with recovery". For reporting replicas you must choose on purpose. [Chapter 6](#db-postgres-scale) continues with replicas.
- **Slots need owners and alerts.** Remove slots that nobody reads, alert on kept WAL, and limit it with `max_slot_wal_keep_size` where you can.

#### Worked example: which guard rail would have caught day 0?

The finance session opened `REPEATABLE READ`, ran its extract, then sat idle with the laptop closed:

| Setting on `finance_reporting` | Value | What would have happened |
|---|---|---|
| `idle_in_transaction_session_timeout` | 15 min | The session ends 15 minutes after the laptop closes. The horizon moves the same morning |
| `transaction_timeout` | 2 h | It ends after two hours, idle or not |
| `statement_timeout` | 30 min | Nothing: the session was not running a statement |

One line of configuration would have turned an eleven-day incident into a "please refresh" message for one analyst.

> **Check the limits:** timeouts end sessions. They do not make long reports possible. Some reports really need a consistent snapshot for three hours. They need a replica with feedback off, an export or an analytics store. A longer timeout on the primary is not the answer.

**Edge cases and exceptions:**

- **Plain idle connections are harmless.** 400 pooled connections in state `idle` hold no snapshot. Only `idle in transaction` sessions, and active ones, appear with a `backend_xmin`.
- **Long statements count, not only long transactions.** A 40-minute analytics query in Read Committed holds its snapshot for 40 minutes, just like a `REPEATABLE READ` transaction.
- **Backups can hold it too.** `pg_dump` takes one consistent snapshot for the whole backup. So a three-hour logical backup of a big database holds the horizon for three hours.

> **Mini-challenge:** which of these hold the horizon?
> - (a) 400 pooled connections in state `idle`.
> - (b) A 40-minute report in Read Committed.
> - (c) A physical slot left by a deleted replica that had `hot_standby_feedback` on.
> - (d) A `REPEATABLE READ` session, idle in transaction, that has only run `SELECT`s.
>
> <details><summary>Answer</summary>
>
> - (a) No.
> - (b) Yes, for 40 minutes.
> - (c) Yes. The slot keeps the last xmin its standby reported, and it keeps WAL too.
> - (d) Yes. Reading is enough. Its snapshot is held until the transaction ends. That was the cause in month 4.
>
> </details>

### Transaction ID wraparound and freezing

**In plain English:** transaction numbers are limited and are used again in a circle. Before a row's number gets too old to compare safely, VACUUM must stamp it "frozen". That means "older than everything", so its number no longer matters.

Transaction IDs are 32-bit numbers, so there are about 4.2 billion of them. PostgreSQL compares them in a **circle**. For any transaction, about 2.1 billion IDs are "in the past" and 2.1 billion are "in the future".

**The everyday comparison:** a clock face. Everything in the half behind the hand is the past. But a clock hand moves at a steady speed, and the XID hand moves as fast as you write. That is why grouping inserts together slowed ShopScale's clock by more than 80%.

The danger: a row's `xmin` stays the same while the counter moves forward. If the gap goes past about 2.1 billion, the comparison flips. That committed row suddenly looks as if it was written **in the future**. It would disappear from every query. That is data loss without a single byte changing on disk.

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

*Freezing takes a row off the clock face. A frozen row is visible to everyone, for ever, whatever the counter says.*

**Freezing** is VACUUM's second job. It finds a committed tuple whose `xmin` is older than `vacuum_freeze_min_age` (50 million by default) behind the horizon. Then it sets the "frozen" bit in the header.

- Each table records **`relfrozenxid`**: the oldest unfrozen XID it might contain.
- Each database records **`datfrozenxid`**: the oldest across its tables.

Every PostgreSQL team should show `age(datfrozenxid)` on a graph.

The safety levels, from calm to alarming:

| Age of oldest unfrozen XID | What PostgreSQL does |
|---|---|
| Over `vacuum_freeze_table_age` (150 million) | Normal vacuums scan the whole table, not only the pages the visibility map says need it |
| Over `autovacuum_freeze_max_age` (200 million) | Forces an **anti-wraparound autovacuum** on the table, even if autovacuum is off for it. It does not stop for lock conflicts |
| Over `vacuum_failsafe_age` (1.6 billion, PostgreSQL 14 and later) | Vacuum removes its cost delay and skips index cleanup to finish freezing as fast as possible |
| About 40 million IDs before wraparound | Every session gets `WARNING: database ... must be vacuumed within N transactions` |
| About 3 million IDs before wraparound (PostgreSQL 14 and later) | PostgreSQL **refuses to give out new XIDs**: no writes until someone vacuums |

Freezing cannot freeze anything newer than the xmin horizon. So **a stuck horizon stops `relfrozenxid` moving forward**. That is how one idle reporting session turned a bloat problem into a wraparound scare. Both problems have the same root cause.

The **visibility map** helps here. It keeps two bits for each table page:

- "all visible": every tuple is visible to everyone, so vacuum can skip the page, and index-only scans do not need to visit the table.
- "all frozen": nothing on the page needs freezing, so even an aggressive vacuum can skip it.

Tables that mostly get inserts, and are frozen soon after loading, cost almost nothing to keep safe. For example, nobody changes a page view from last Tuesday. Freeze it once, and later vacuums can skip its page. PostgreSQL 18 also adds **eager freezing** (freezing early) of all-visible pages during normal vacuums. This spreads the freezing work over time instead of one huge anti-wraparound pass. Check the PostgreSQL 18 docs for the setting that controls it.

> **War story:** this is not only theory. There is Sentry's 2015 post-mortem (incident report), "Transaction ID Wraparound in Postgres". There is also Mailchimp's report on the 2019 Mandrill outage. Both describe live PostgreSQL databases that stopped accepting writes because XID age reached the hard limit. What they share is many writes, vacuum unable to finish freezing one huge table, and too little warning. Graph `age(datfrozenxid)` and alert at 1 billion, not 2.

> **Mini-challenge:** ShopScale uses about 110 million XIDs a day. If `autovacuum_freeze_max_age` is 200 million, how often is an anti-wraparound vacuum forced on a table that nothing else vacuums? And how many days did they have between the 1 billion alert and the point where PostgreSQL refuses writes?
>
> <details><summary>Answer</summary>
>
> About every two days (200 million ÷ 110 million a day ≈ 1.8 days). That is why tables with many inserts should be frozen early by insert-triggered vacuums, instead of waiting for the forced one.
>
> From 1.23 billion to about 2.14 billion (2^31 minus 3 million) is about 0.9 billion XIDs, about **eight days**. The first warnings would have started a little before that. Eight days is enough to fix it calmly. That is why you alert at 1 billion and not at 2.
>
> </details>

> **Check the limits:** freezing protects visibility. It removes nothing and shrinks nothing. Also, transaction IDs are not the only counter. **Multixact IDs**, used when several transactions share a row lock, have their own 32-bit space and their own wraparound protection. Graph `mxid_age(datminmxid)` next to XID age (script 2 does).

**Edge cases and exceptions:**

- **Temporary tables cannot be autovacuumed.** Only the session that owns a temp table can vacuum it. So a long-lived session that keeps one can hold `datfrozenxid` back. The fix is to end the session or remove the table.
- **A failover does not reset the clock.** A physical replica is a copy of the same XID history. So when it becomes the primary, it has the same age.
- **Plan freezing before it starts by itself.** An anti-wraparound vacuum on a huge table can start at a busy time and will not give way to locks. If you run a manual `VACUUM (FREEZE)` at a quiet time, it rarely has to.

To use fewer XIDs at the source, the event pipeline's single-row auto-commit inserts were grouped: 500 rows per transaction, using a multi-row `INSERT` or `COPY`. For example, one million page views used one million transaction IDs before. In groups of 500, they need 2,000. XID use on the server dropped by more than 80% in one night.

A transaction ID is given only to a transaction that writes, so read-only traffic does not use them.

### VACUUM FULL vs pg_repack vs REPACK (CONCURRENTLY)

**In plain English:** to give space back, the table must be copied into a new, compact file and swapped in. The three tools differ in how long nobody can use the table while this happens.

**The everyday comparison:** moving house.

- `VACUUM FULL` closes the house while you pack and move everything.
- pg_repack moves the furniture while you still live there. A helper writes down every change you make, so it can be repeated in the new house. Then there is a short pause to hand over the keys.
- `REPACK (CONCURRENTLY)` is the same service offered by the landlord, with no outside helper.

And the van must be big. pg_repack makes a full second copy of the table, so it needs that disk space before you start.

After the horizon was released and a manual `VACUUM` removed the dead tuples, `ledger.entries` was clean but still **400 GB**, now mostly free space. To make it small again, something must write the live rows into a new, compact file and swap it in. There are three ways.

**`VACUUM FULL`** rewrites the table and all its indexes into new files. It is simple and complete. But it holds an **`ACCESS EXCLUSIVE`** lock (the strongest lock) for the whole run: no reads, no writes.

It also needs enough free disk for the new copy.

"It has 'full' in its name. Why don't we just take it?" asks Vikram.

"Because the house is locked while it works," says Nisha. "With 60 GB of live data, that's many minutes without one payment."

"Then no," says Vikram.

**`pg_repack`** is an extension (and a client program) that does the rewrite while the table stays online:

1. Creates a log table and a trigger that records every change to the original table.
2. Copies the live rows into a new table (using the new fillfactor), and builds its indexes.
3. Applies the logged changes to the new table.
4. Takes a **short `ACCESS EXCLUSIVE` lock** to apply the last changes and swap the files, then removes the old ones.

It needs:

- a primary key or a unique `NOT NULL` index,
- about the table's live size again in free disk,
- a moment at the start and at the end where it gets a strong lock.

If a long query holds a conflicting lock, pg_repack waits, and everything queued behind it waits too. This is the same lock queue problem as any `ALTER TABLE`, covered in [Chapter 9](#db-schema-migrations). The triggers also make writes slower while it runs.

On flexible server, `pg_repack` is on the list of supported extensions. You allow it with the `azure.extensions` server parameter. You are not a true superuser, so you run the client with `--no-superuser-check` (`-k`). Check the current docs for the supported version.

**`REPACK`** is new in **PostgreSQL 19**. It is a built-in command that rewrites a table. It combines what `VACUUM FULL` and `CLUSTER` do.

Its **`CONCURRENTLY`** option rewrites the table while normal reads and writes continue. It needs only short strong locks, not one lock for the whole run. Because it is built in, there is no extension to install, no triggers on your table and no client program to watch.

The PostgreSQL 19 docs and release notes have the exact lock levels and what you need first. An example is the identity a table needs so changes can be replayed. They also explain how `VACUUM FULL` and `CLUSTER` relate to it from now on. Check them before you write a script.

On Azure Database for PostgreSQL flexible server, version 19 is in **preview, in some regions only**. ShopScale's ledger runs on GA PostgreSQL 18. So in month 4 the tool is `pg_repack`. `REPACK (CONCURRENTLY)` goes on the list for when version 19 is GA on flexible server and the team has upgraded.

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

*Plain VACUUM keeps the space for reuse inside the table, which is usually what you want. Rewrite only when the free space will not be reused, as after a one-time event like month 4.*

> **Watch out!** On flexible server with Premium SSD storage, **provisioned storage can grow but cannot shrink**. pg_repack made ShopScale's table 71 GB (60 GB live plus 15% fillfactor spare room). But the two autogrow steps from the weekend stayed on the bill. Check the current docs for what your storage type allows. Treat storage autogrow alerts as incidents, not as routine work.

#### Worked example: day 6, the pg_repack run

Illustrative timings, with sizes from the incident:

| Phase | What happens | Lock |
|---|---|---|
| Start | Log table and trigger created | Short strong lock, seconds |
| Copy | 60 GB of live rows written at fillfactor 85 | Normal traffic is not blocked |
| Index builds | Six indexes built on the new table | Normal traffic is not blocked |
| Replay | Changes logged during the copy are applied | Normal traffic is not blocked |
| Swap | Last changes applied, files swapped, old ones removed | Short strong lock, seconds |

Free disk needed before starting: room for the live table plus its indexes. The result was 71 GB.

> **Check the limits:** a rewrite gets space back once. If the cause is still there, such as non-HOT updates or a stuck horizon, the table grows again. Then you have spent a day of disk work only to reset a clock.

**Edge cases and exceptions:**

- **No DDL during the run.** pg_repack holds a lock that conflicts with `ALTER TABLE`. A migration started in the middle waits, and every query behind the migration waits too. Stop table design changes during the run.
- **Rewrites create WAL.** Copying 60 GB writes about that much WAL. So replicas fall behind and the WAL archive grows during the run.
- **The log table can bloat.** On a very busy table, the trigger's log of changes grows during a long copy, and replaying it makes the run longer. Run at quiet times.

> **Mini-challenge:** the server has 50 GB of free storage, and the live table plus indexes need about 70 GB. Can you run pg_repack today?
>
> <details><summary>Answer</summary>
>
> No. It needs room for the whole new copy before it can remove the old one. Your choices:
>
> - Rebuild the bloated indexes first with `REINDEX INDEX CONCURRENTLY`, one at a time. This frees space index by index.
> - Archive old rows, or move them out with partitions.
> - Grow the storage, knowing that on Premium SSD you cannot shrink it again.
>
> Do not use `VACUUM FULL`. It needs the same space and also blocks the table.
>
> </details>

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

The order matters.

- If they had tuned autovacuum before releasing the horizon, it would have worked harder at removing nothing.
- If they had run pg_repack before the freeze, it would have competed for disk with the one job that protected the server from refusing writes.

The idle session was ended at 10:05. The next autovacuum log line on `ledger.entries` read "1184220391 removed". Then a manual `VACUUM (FREEZE, VERBOSE, PARALLEL 4)` with a higher cost limit brought `age(datfrozenxid)` below 200 million within three days.

### Hint bits: why a read can write to disk

A new row version only records which transaction created it. It doesn't yet say whether that transaction committed. The first query that visits the row looks this up in the commit log (PostgreSQL's list of finished transactions). Then it notes the answer on the row itself. These small notes are called **hint bits**. Later readers can skip the lookup.

Noting the answer changes the page, so the page must be written to disk again. With data checksums on, this can also add to the write-ahead log. After a checkpoint (a moment when changed pages are saved), the first change may log a copy of the whole page.

This surprises people after a large load. Suppose ShopScale loads 50 million ledger rows at night, for illustration. The first morning reports are pure `SELECT` statements. Yet disk writes and log volume jump, the reports are slow, and a replica falls behind. The second run is fast, which makes the cause hard to see.

The fix is to pay that cost yourself, at a quiet time. Run `VACUUM` with the `FREEZE` option on the loaded table as the last step of the load job. It sets the hint bits and also freezes the rows, so vacuum has less to do later. Leave enough time for it, and watch replica lag while it runs.

To see that it works, run `EXPLAIN (ANALYZE, BUFFERS)` on the first morning query. Look at the "dirtied" and "written" counts before and after you add the step.

### Planning database capacity backwards from the repair

"The disk is full in ten months" sounds like a long time. But the disk is only the last limit. The database usually hurts much earlier.

Think of a wardrobe. It becomes hard to use long before the door won't close.

Ask what gets worse first:

- **Memory.** Busy rows and indexes no longer fit, so reads go to disk.
- **Maintenance.** Vacuum and index builds take longer, and need free space.
- **Recovery.** Backup restores and copies to a new server take longer.
- **Growth.** A new large customer can change the line in one week.

Then count backwards. The repair may be archiving old data, partitioning or splitting the database. Each needs design, code, testing and a safe move.

This table shows a plan, with times for illustration.

| Step | Time needed |
|---|---|
| Decide the design | 1 month |
| Build and test | 3 months |
| Move the data and watch | 2 months |
| Safety margin | 2 months |

Here the work must start eight months before the limit. If the limit is ten months away, you have two months, not nine.

So agree on a **warning level**, not a meeting date. For example, start the project when storage passes a set percentage, or when the slowest queries pass a set time. Name the person who gets the alert. Check the forecast every month against real growth.

The mistake is to draw one straight line and trust it. Show a normal case and a fast case. Also ask which cheap steps buy time now, such as removing unused indexes or old test data.

## Boundaries, trade-offs and anti-patterns

Think of your busiest table while you read. Are its rows mostly added, or mostly changed? That one answer decides a lot.

### When to use it

PostgreSQL's MVCC design works very well when:

- **Readers must never block writers.** Long reading queries and short writes run together with no lock waits, as long as the reads are not *too* long.
- **Rollbacks are frequent.** Aborting a transaction is instant. There is nothing to undo.
- **Updates change columns with no index, and you leave page space.** With HOT and fillfactor, tables with many updates stay compact. Examples are counters, session state and job status.
- **Data is mostly inserted.** Append-only tables (events, ledgers done properly, audit logs) create almost no dead tuples. Vacuum's main job there is setting visibility bits and freezing. Insert-triggered autovacuum (PostgreSQL 13 and later) does that early and cheaply.
- **You want one engine for OLTP and light reporting**, with reporting on a replica and timeouts on every role.

For example, take the ledger after its redesign. A payment is captured, and one new row goes into `ledger.entry_events`. No old row dies, so there is almost nothing to clean.

### When NOT to use it

- **Single rows updated thousands of times a second.** Each update creates a new version. One counter row becomes a chain of dead tuples that pruning keeps chasing. Split the counter, group the increments, or keep it in a cache and save it from time to time.
- **Wide rows with one column that changes often.** Updating a 2 KB row to change a 4-byte status copies 2 KB. Move the busy column into a narrow side table.
- **Queue tables with many changes and no vacuum tuning.** `SELECT ... FOR UPDATE SKIP LOCKED` queues work well in PostgreSQL, but only with aggressive autovacuum settings on that table. Without them, the front of the queue fills with dead rows that every poll must step over. For high-volume messaging, use a message broker.
- **Reporting that needs consistent snapshots for hours on the primary.** Use a replica with `hot_standby_feedback` off (and accept cancelled queries). Or use a logical copy, or a proper analytics store.
- **Teams who will not take care of vacuum.** Managed services run autovacuum for you. They do not choose your table settings, your timeouts or your slot cleanup.

"We pay for a *managed* server," says Ashok. "Doesn't that include the cleaning?"

"The cleaner is included," says Nisha. "But it doesn't know which rooms matter to us. We have to say so."

### Hard boundaries and costs

| Limit | Number or rule | What it means |
|---|---|---|
| Transaction ID space | 32-bit, about 2.1 billion in the past at any time | You must freeze. It is not optional |
| Writes refused | About 3 million XIDs before wraparound (PG 14+) | An outage until vacuum finishes |
| Warnings start | About 40 million XIDs before wraparound | Only days at most on a busy server |
| Anti-wraparound trigger | `autovacuum_freeze_max_age`, 200 million by default | You can raise it (to about 2 billion at most), but you only buy time |
| Vacuum failsafe | `vacuum_failsafe_age`, 1.6 billion (PG 14+) | Vacuum stops slowing itself and skips index cleanup |
| When HOT works | No indexed column changes, and space on the same page | Indexing a status column turns off HOT for status changes |
| Giving space back to the OS | Only empty pages at the end, unless you rewrite | Rewrites need free disk about equal to the live size |
| Page size | 8 KB. Tuples over about 2 KB are TOASTed | Updating a TOASTed value writes new TOAST pieces too |
| Default autovacuum workers | 3, sharing one cost budget | More workers without more budget means each one is slower |

> **Watch out!** Raising `autovacuum_freeze_max_age` to "make the anti-wraparound vacuums go away" only delays them, and makes each one bigger when it comes. Instead, lower it on tables with many inserts, so freezing happens a little at a time and often.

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

> **Mini-challenge:** pick the treatment.
> - (a) A `jobs` queue polled with `SKIP LOCKED`, 2,000 updates a second.
> - (b) A rule to keep 90 days of an audit table.
> - (c) A product view counter that goes up on every page view.
> - (d) A nightly finance extract that needs one consistent snapshot for two hours.
>
> <details><summary>Answer</summary>
>
> - (a) Aggressive autovacuum settings for that table, a low fillfactor and no index on the state column. Or use a message broker if the volume keeps growing.
> - (b) Partitions by time that you drop whole, not a nightly `DELETE`.
> - (c) Do not update one row. Group the increments in memory or in an append-only table and add them up later.
> - (d) A read replica with `hot_standby_feedback` off, or an export. Never a two-hour snapshot on the primary.
>
> </details>

## Cross-engine comparison

Every engine pays for old versions somewhere. The question is where, and who has to clean up.

**In plain English:** all three engines let readers see a stable picture while writers continue. The difference is where they keep old copies, and so who has to clean them up.

**The everyday comparison:** three offices that keep yesterday's newspapers. SQL Server puts them in a separate store room and empties it itself. PostgreSQL leaves them on the desks where they were read, and sends a cleaner around.

Cosmos DB does not let you keep yesterday's paper at all. You just get today's, with its edition number.

In the table, read the row "What a long transaction causes" first. That is the row that hurts.

| | Azure SQL Database / SQL Server | PostgreSQL (flexible server) | Azure Cosmos DB for NoSQL |
|---|---|---|---|
| Default read behaviour | Azure SQL DB: RCSI on by default, so readers read versions. SQL Server on your own servers: Read Committed with locks unless RCSI is turned on | Read Committed with MVCC. Readers never block writers | Each request reads the current item at the account's consistency level. No snapshot across many statements, except in a transactional batch |
| Where old versions live | Version store: tempdb, or the persistent version store inside the database when accelerated database recovery is on | **In the table itself**, as dead tuples on table pages | Not visible. The service manages storage itself |
| Update in place? | Yes. The row is updated where it is, and the old version is copied to the version store | No. Always a new tuple (HOT keeps it on the same page) | Each write replaces the whole item, with a new `_etag` |
| Who cleans up | Background version cleanup | VACUUM and autovacuum, which you tune | The service, out of sight |
| What a long transaction causes | The version store or PVS grows. The log cannot be truncated (`ACTIVE_TRANSACTION`) | Bloat everywhere, a frozen xmin horizon, wraparound risk | Does not apply: no long user transactions |
| Getting space back | Shrink (causes fragmentation, not advised) or index rebuild | Rewrite: VACUUM FULL, pg_repack or REPACK | Automatic. You pay for stored data and indexes |
| Something like wraparound | Nothing that operators manage | 32-bit XIDs, freezing required | None |
| Process model | Threads in one process (SQLOS) | One process per connection | Fully managed, paid by request (RU/s, request units per second) |

How to read the table:

- **SQL Server puts old data somewhere else. PostgreSQL keeps it where it is.**
  - In SQL Server, a long snapshot transaction grows tempdb's version store, or the persistent version store with accelerated database recovery. It also stops the log being truncated. **Rahul** has chased that problem on the on-premises warehouse, and [Chapter 4](#db-concurrency) covers it. The table itself stays compact.
  - In PostgreSQL, the same mistake bloats the tables you care about. Both engines punish long transactions. They just send the bill to different places.
- **The cost of rollback is the other way round.** SQL Server must undo logged changes. Accelerated database recovery makes that almost instant by using the persistent version store. PostgreSQL's rollback is instant, and the cleanup waits for vacuum.
- **Cosmos DB hides all of this**, and charges you in RU/s and storage instead. There is no vacuum to tune and no wraparound to fear. But there are also no snapshots across many statements. What you see of its versioning is the `_etag` for optimistic concurrency and the change feed, covered in [Chapter 8](#db-cosmos-modeling).

> **Interview tip:** "Why does PostgreSQL need VACUUM and SQL Server doesn't?" A good answer is this. PostgreSQL stores old row versions in the table. SQL Server stores them in a separate version store that it cleans up itself. A great answer adds two points. SQL Server's version store has its own way of failing under long transactions. PostgreSQL's design makes rollback free and updates cheap when HOT works.

> **Mini-challenge:** Vikram asks again: "If the ledger had been on Azure SQL, would the finance tool's eleven-day `REPEATABLE READ` transaction have been harmless?"
>
> <details><summary>Answer</summary>
>
> No. It would have hurt in a different way, and sooner. In SQL Server, `REPEATABLE READ` uses locks. It holds shared locks on every row it read until it ends. So ledger updates to those rows would have been *blocked* from day 0: a visible outage instead of silent bloat. With `SNAPSHOT` isolation instead, the version store would have grown for eleven days. Long transactions are expensive in every engine. Only what you see changes.
>
> </details>

## Scripts and Azure tuning

Start with script 1. While something holds the horizon, tuning does not help.

> [!IMPORTANT]
> Graph the age of your transaction IDs and alert early. Waiting until the limit is too late.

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

During month 4 the top row was the finance tool's session, with `xid_age` over a billion and `held_for` eleven days. Fix it, then stop it happening again:

```sql
-- Release the horizon now (Nisha confirmed with finance first)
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

A table that is "overdue" but has a recent `last_autovacuum` has the horizon problem. A table that is overdue with an old `last_autovacuum` means the workers are busy somewhere else or slowed down.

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
  -U nisha@shopscale.example -d payments \
  -k --table=ledger.entries --jobs=4 --wait-timeout=60 --no-kill-backend
```

`--wait-timeout` and `--no-kill-backend` together make pg_repack give up if it cannot get its short lock, instead of killing other sessions. Run it at a quiet time and check free storage first. It needs room for a full copy of the live table plus its indexes.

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

On a **partitioned** table, these table settings apply to partitions you create later only if you set them on each partition. So set them in the routine that creates partitions ([Chapter 6](#db-postgres-scale) shows one).

### 6. Server parameters on flexible server

On flexible server you do not edit `postgresql.conf`. You change **server parameters** through the portal, the `az` CLI, Bicep or Terraform. Some take effect at once. Some (such as `shared_buffers`, `max_connections` and `shared_preload_libraries`) need a restart. The allowed range for each depends on your server size.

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

Flexible server also offers **intelligent tuning**. It can change a small set of autovacuum and background-writer parameters, within limits, based on the load it sees. It is a fair starting point for the many small tables.

It does not replace settings for your two biggest tables, timeouts, or slot cleanup. Check the current docs for exactly which parameters it may change.

### 7. KQL: autovacuum and wraparound in Log Analytics

Send the server's logs to a Log Analytics workspace with a diagnostic setting. When `log_autovacuum_min_duration` is set, every slow autovacuum writes a summary. The category and column names below are **shape only — check the current docs**, because they are different in the `AzureDiagnostics` table and in resource-specific tables.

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

Nisha's month-1 alert, which saved the day, was simple. A scheduled query in a monitoring job ran the `age(datfrozenxid)` query, sent the number as a custom metric, and alerted at 1 billion. Flexible server's enhanced metrics can also show transaction ID and autovacuum metrics directly.

Check which metrics your server version publishes. Dashboards and alert routing are covered in the [Observability and SRE track](#sre-story).

### Production checklist

"Fourteen points," says Kiran. "Which ones would have saved my Monday?"

"Two," says Nisha. "An alert on the oldest transaction, and a timeout on the finance role."

- **Graph `age(datfrozenxid)`** for every database. Alert at 1 billion (warning) and 1.5 billion (page someone).
- **Alert on the oldest transaction:** any `xact_start` older than 1 hour on the primary pages someone.
- **Set timeouts for each role:** `idle_in_transaction_session_timeout`, `statement_timeout` and, on PostgreSQL 17 and later, `transaction_timeout`. Reporting roles get longer limits, never unlimited.
- **Give every replication slot an owner.** Alert when a slot is inactive or keeps more than a set amount of WAL. Remove forgotten ones.
- **Choose `hot_standby_feedback` on purpose** for each read replica. It swaps bloat on the primary for fewer cancelled queries.
- **Tune autovacuum for each of your largest and busiest tables:** scale factors around 1–5%, a bigger cost limit, and insert scale factors for append-only tables.
- **Raise the global cost limit** from the default 200 on modern SSD storage. Add workers only together with more budget.
- **Check the HOT percentage** on tables with many updates. Keep often-updated columns out of indexes, and set fillfactor (80–90) where updates are common.
- **Measure bloat every month** with `pgstattuple_approx` and `pgstatindex`. Use `REINDEX CONCURRENTLY` on bloated indexes.
- **Rewrite online, never with `VACUUM FULL`** on production tables: pg_repack today, `REPACK (CONCURRENTLY)` when PostgreSQL 19 is GA on your platform.
- **Group writes** in high-volume pipelines to use fewer XIDs.
- **Log slow autovacuums** (`log_autovacuum_min_duration`) and send logs to Log Analytics.
- **Treat storage autogrow as an incident:** on Premium SSD it cannot be undone.
- **Do not run reports on the primary** inside long `REPEATABLE READ` transactions.

## War stories

Three other teams had the same trouble. Each of them wanted to do something good.

> **War story:** *The cleanup job that made it worse.* A team saw a 200 GB audit table. They scheduled a nightly `DELETE FROM audit WHERE created_at < now() - interval '90 days'`. Each night created 20 million dead tuples. Autovacuum, with default settings, started hours later and competed with the busy morning. The table never got smaller, because VACUUM only made the space reusable. The deletes also bloated the indexes. **Lesson:** to keep data for a set time, use partitions. You drop a whole partition in milliseconds with no dead tuples. That is exactly what ShopScale does with `events.page_views` in [Chapter 6](#db-postgres-scale).

> **War story:** *The replica that bloated the primary.* A company moved long BI (business reporting) queries to a read replica to protect the primary. Then they turned on `hot_standby_feedback` because analysts complained about cancelled queries. Six weeks later the primary's busiest table was three times bigger. The replica was reporting its oldest snapshot back to the primary. Vacuum on the primary obeyed it, exactly as if the reports were still running there. **Lesson:** a replica with feedback on does not protect the primary's horizon. Give reporting a replica with feedback off and a longer `max_standby_streaming_delay`, or a separate analytics copy.

> **War story:** *The migration that held a snapshot all weekend.* A schema migration tool put a large backfill (filling in old rows) into one transaction "for safety". It ran over a weekend and updated 400 million rows in a single transaction. Nothing it changed could be vacuumed until it committed. It held a snapshot for 50 hours, so nothing anyone else changed could be vacuumed either. On Monday the database was 60% larger and the backfill still had not finished. **Lesson:** backfill in batches of a few thousand rows. Give each batch its own transaction, with pauses for vacuum. Expand–contract migrations (add new first, remove old later) in [Chapter 9](#db-schema-migrations) work this way.

## Interview corner

Say each answer aloud before you read it. If you can explain the horizon in two sentences, the rest is easy.

These questions appear again, with full model answers and follow-ups, in the interview bank. See [Interview bank · Tier 2](#db-interview-tier2) for MVCC, vacuum and autovacuum tuning. See [Interview bank · Tier 3](#db-interview-tier3) for wraparound and operations on billions of rows.

**Q1. Why does an UPDATE in PostgreSQL create bloat, and what are HOT updates?**

PostgreSQL never updates a row where it is. It writes a new tuple version with a new `xmin` and sets `xmax` on the old one. The old version stays on the page until VACUUM confirms that no snapshot can see it. Normally every index also gets a new entry for the new version.

A HOT update happens when no indexed column changes and the new version fits on the same page. Then:

- no index entries are added,
- the old version links to the new one,
- later page reads can clean the chain without VACUUM.

You help HOT by keeping often-updated columns out of indexes and by setting a fillfactor below 100.

**Q2. Autovacuum is running constantly but tables keep growing. What do you check?**

First, can it remove anything? Look for the autovacuum log line "dead but not yet removable", or `n_dead_tup` staying high after a recent `last_autovacuum`. If so, find what holds the xmin horizon:

- long or idle-in-transaction sessions in `pg_stat_activity`,
- replication slots,
- standby feedback from replicas,
- prepared transactions.

Only if nothing holds the horizon do I tune scale factors, the cost limit and delay, workers and `autovacuum_work_mem`. I start with settings for the largest tables.

**Q3. Explain transaction ID wraparound and how you prevent it.**

XIDs are 32-bit and compared on a circle. So a row's `xmin` can only be about 2.1 billion transactions old before it would look like the future. VACUUM prevents that by freezing old committed tuples, and each table tracks `relfrozenxid`.

Autovacuum forces an anti-wraparound vacuum at `autovacuum_freeze_max_age` (200 million). PostgreSQL warns about 40 million XIDs before the limit and stops giving out XIDs about 3 million before it.

To prevent it:

- graph `age(datfrozenxid)` and alert at around 1 billion,
- keep the horizon moving with timeouts and slot cleanup,
- freeze insert-only tables early,
- use fewer XIDs by grouping writes.

**Q4. A 400 GB table has 60 GB of live data. How do you get the space back without downtime?**

First make sure the dead tuples can be removed and are removed: release the horizon and run VACUUM. That makes the space reusable but does not make the file smaller. To shrink it, rewrite online:

- pg_repack (uses triggers, short locks at the start and end, needs a primary key and free space for a copy), or
- on PostgreSQL 19, `REPACK (CONCURRENTLY)`.

Not `VACUUM FULL`, which holds an `ACCESS EXCLUSIVE` lock the whole time. Rebuild bloated indexes with `REINDEX CONCURRENTLY`. Then fix the cause, or it will bloat again. On managed storage, also check whether the disk can shrink at all.

## Check your understanding

**1. Autovacuum ran four times in four days on `ledger.entries` and removed nothing. Why didn't raising its cost limit help?**

<details><summary>Answer</summary>

Because it was not slow. It was not allowed to remove anything. An eleven-day-old snapshot held the xmin horizon, so every dead tuple newer than it was "dead but not yet removable". Only ending that transaction let vacuum remove anything.

</details>

**2. What two conditions make an update HOT, and which one did the ledger fail first?**

<details><summary>Answer</summary>

No indexed column changes, and the new version fits on the same page. The ledger failed the first one, because `status` was indexed. With fillfactor 100 it would have failed the second one too.

</details>

**3. After the horizon was released and VACUUM ran, why was the table still 400 GB?**

<details><summary>Answer</summary>

Plain VACUUM marks space inside the file as reusable. It gives back to the operating system only empty pages at the end. To shrink the file you need a rewrite: pg_repack today, `REPACK (CONCURRENTLY)` on PostgreSQL 19.

</details>

**4. What happens if XID age reaches about 3 million short of wraparound on PostgreSQL 14 or later?**

<details><summary>Answer</summary>

PostgreSQL refuses to give out new transaction IDs. So no writes succeed until a vacuum freezes enough old rows. For ShopScale that would have meant no payments.

</details>

**5. Which would you choose to stop a repeat of day 0: a global `statement_timeout`, or `idle_in_transaction_session_timeout` on the reporting role?**

<details><summary>Answer</summary>

The idle-in-transaction timeout on the role. The session was not running a statement, so `statement_timeout` would never have fired. A global value would also stop long maintenance jobs that have a good reason to run.

</details>

**6. A read replica has `hot_standby_feedback` on and runs six-hour reports. What happens on the primary?**

<details><summary>Answer</summary>

The replica reports its oldest snapshot to the primary, and vacuum on the primary obeys it. So the primary bloats as if the reports were running there. Turn feedback off for reporting replicas and accept that some queries are cancelled, or use a separate analytics copy.

</details>

## Key takeaways

1. **PostgreSQL never updates a row where it is.** Every update and delete leaves a dead tuple that VACUUM must remove later.
2. **The xmin horizon is the real limit.** One long or idle transaction anywhere stops cleanup and freezing everywhere. Timeouts on every role are the cheapest fix you will ever make.
3. **Bloat wastes disk, cache and I/O.** Measure it with `pgstattuple`, and rewrite online with pg_repack or, from PostgreSQL 19, `REPACK (CONCURRENTLY)`.
4. **HOT and fillfactor make updates cheap.** Keep often-changed columns out of indexes and leave room on the page.
5. **Tune autovacuum for each table.** Start earlier with small scale factors, run faster with a bigger cost limit, and freeze append-only tables early.
6. **Wraparound is a counter you must graph.** Alert on `age(datfrozenxid)` at 1 billion, and use fewer XIDs by grouping writes.
7. **On flexible server,** change server parameters through Azure, know which need a restart, and remember that version 19 is in preview in some regions while 18 is GA.
8. **A ledger should be append-only.** The best vacuum plan is a design that creates few dead tuples.

## Next steps

- [Chapter 6 · PostgreSQL index types, partitioning and connection pooling](#db-postgres-scale)
- [Chapter 4 · Concurrency, isolation levels, locking and deadlocks](#db-concurrency)
- [Interview bank · Tier 2, parameter sniffing, MVCC, partition keys and RU tuning](#db-interview-tier2)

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
