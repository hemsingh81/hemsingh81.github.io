---
title: Chapter 9 · Zero-downtime schema changes with expand and contract
track: Databases in Depth
date: 2026-12-02
summary: Why one ALTER TABLE froze ShopScale's checkout writes for 12 minutes, which DDL is metadata-only and which rewrites the table in SQL Server and PostgreSQL, how schema locks queue, and how to rename a column and split a 2-billion-row table with expand, dual-write, throttled backfill and contract, online and resumable index builds, CREATE INDEX CONCURRENTLY, shadow tables, Flyway, Liquibase and EF Core 10 migrations, Cosmos DB versioned documents and feature-flagged deploy ordering.
---

## In short

A schema change is not dangerous because it is big. It is dangerous because of **two things you can't see in the migration file**:

1. **The lock it needs.** Almost every `ALTER TABLE` needs the strongest lock the engine has on that table: a **schema modification (Sch-M)** lock in SQL Server and Azure SQL, an **ACCESS EXCLUSIVE** lock in PostgreSQL. Even if the change itself takes 5 milliseconds, the request for that lock **joins a queue**. If a long query is already reading the table, the `ALTER` waits behind it, and every new query waits behind the `ALTER`. A 5 ms change becomes a full outage.
2. **The work it does while holding the lock.** Some changes only edit the catalogue (**metadata-only**). Others touch every row (**size-of-data** in SQL Server language, a **table rewrite** or **full scan** in PostgreSQL language). On a 2-billion-row table, "every row" is hours.

The cure is a discipline, not a tool. You never change a schema in one step. You change it in four:

1. **Expand.** Add the new thing (column, table, index) next to the old thing, using only metadata-only or online operations, with a short lock timeout and a retry loop.
2. **Dual-write.** Ship application code that writes to both the old and new shapes, behind a feature flag.
3. **Backfill.** Copy historical rows into the new shape in small, throttled, resumable batches, then **verify**.
4. **Contract.** Flip reads to the new shape, stop writing the old one, wait, and only then drop the old thing.

Each step is independently deployable and independently reversible, and **every schema version works with both the current and the previous version of the application**. That's the whole trick, and the rest of this chapter is the engine-level detail that makes it safe.

Key facts to anchor on:

- **SQL Server and Azure SQL:** adding a nullable column, or a `NOT NULL` column with a runtime-constant default, is metadata-only. Changing a column's type, or making it `NOT NULL`, usually is not. `ONLINE = ON` and **resumable** index operations keep tables writable during index builds; `WAIT_AT_LOW_PRIORITY` and `SET LOCK_TIMEOUT` keep the lock request from blocking everyone.
- **PostgreSQL:** since version 11, `ADD COLUMN` with a non-volatile default is metadata-only. `ALTER COLUMN ... TYPE` usually rewrites the table under ACCESS EXCLUSIVE. `CREATE INDEX CONCURRENTLY` avoids blocking writes but can fail and leave an **invalid index** behind. `SET lock_timeout` is mandatory for every DDL session. PostgreSQL 19 adds `REPACK (CONCURRENTLY)` for rebuilding tables without a long exclusive lock.
- **EF Core 10** (the LTS release) **no longer wraps all pending migrations in one transaction**, reverting the EF Core 9 behaviour. Plan each migration so it is safe on its own.
- **Cosmos DB** has no `ALTER`, but it still has schema: you version documents, upgrade them lazily on read, and backfill with the **change feed** at low priority.

> 🔗 **Deep dive:** this chapter assumes you know how locks are taken and queued ([Chapter 4](#db-concurrency)) and how PostgreSQL MVCC turns every `UPDATE` into a new row version ([Chapter 5](#db-postgres-mvcc)). The release side of zero downtime (blue-green, canaries, feature flags) is in the Services track: [The database: where zero downtime goes to die](#services-deployments/h-the-database-where-zero-downtime-goes-to-die) and [Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code). Here you go one layer down, into the engine.

## The production database crisis

### Month 8, Tuesday 14:05: a one-line migration

ShopScale's checkout database is now an Azure SQL Database on the vCore model. `dbo.Orders` holds about **400 million rows**; `dbo.OrderLines` holds about **2 billion**. The fraud team wants every order to carry a customer email so they can match orders across merchants. The column `dbo.Orders.CustomerEmail` already exists, but it's `nvarchar(256) NULL`, and a developer on the fraud squad tidies it up in an EF Core migration:

```csharp
migrationBuilder.AlterColumn<string>(
    name: "CustomerEmail",
    schema: "dbo",
    table: "Orders",
    type: "nvarchar(320)",
    maxLength: 320,
    nullable: false,
    defaultValue: "",
    oldClrType: typeof(string),
    oldType: "nvarchar(256)",
    oldMaxLength: 256,
    oldNullable: true);
```

It looks harmless. Longer column, no nulls. It passed review, it ran in 0.4 seconds against the 50,000-row test database, and the pipeline ran it against production at 14:05 on a Tuesday, because ShopScale deploys during working hours so people are awake if something breaks.

The generated SQL did three things. Because `CustomerEmail` is in an index, EF Core dropped the index, altered the column and recreated the index:

```sql
DROP INDEX IX_Orders_CustomerEmail ON dbo.Orders;
UPDATE dbo.Orders SET CustomerEmail = N'' WHERE CustomerEmail IS NULL;
ALTER TABLE dbo.Orders ALTER COLUMN CustomerEmail nvarchar(320) NOT NULL;
CREATE INDEX IX_Orders_CustomerEmail ON dbo.Orders (CustomerEmail);
```

(Simplified. The real script also handled the default constraint.)

### 14:05 to 14:17: what actually happened

```mermaid
timeline
  title Month 8 Tuesday, the 12-minute freeze
  section Waiting
    14.05 : Migration starts, DROP INDEX asks for a Sch-M lock on dbo.Orders
          : A finance report that began at 13.58 still holds a Sch-S lock
          : Every new checkout INSERT queues behind the Sch-M request
    14.06 : Checkout error rate alert pages Rukmini
    14.09 : 1,800 blocked sessions, connection pools exhausted in 40 pods
  section Working
    14.10 : Rukmini kills the finance report, the head blocker she can see
          : The migration gets Sch-M and starts the UPDATE on 400 million rows
    14.14 : Gangadhar joins and finds the UPDATE has touched 9 percent of rows
  section Recovery
    14.17 : Gangadhar kills the migration session
          : Accelerated database recovery rolls back almost instantly
          : Writes resume, the queue drains in 40 seconds
```

*Twelve minutes, and the migration didn't even finish. The first five were spent waiting for a lock; the next seven doing work that would have taken over an hour.*

Look at the two phases separately, because they are two different lessons:

- **14:05 to 14:10, the lock queue.** The `DROP INDEX` needed a Sch-M lock. A finance report, a 20-minute `SELECT` against `dbo.Orders` that someone had been running every Tuesday on the primary for months, held a **schema stability (Sch-S)** lock for as long as it ran. Sch-M is incompatible with everything, including Sch-S, so the migration waited. And because SQL Server grants locks broadly in arrival order, every checkout `INSERT` and every order-history `SELECT` that arrived after 14:05 queued **behind the waiting Sch-M**. Nothing was "using" the table in a heavy way. A single waiting lock request froze it.
- **14:10 to 14:17, the size-of-data work.** Once the report was killed, the migration got its lock and began the `UPDATE` and the `ALTER COLUMN`. EF Core ran the whole migration in one transaction, so the Sch-M lock taken by `DROP INDEX` was held until the very end. Making a column `NOT NULL` means checking every row; filling the nulls means writing a large fraction of them. On 400 million rows, with the transaction log throttled by Azure SQL's log rate governance, that's well over an hour of work **under Sch-M**.

> **Aha!** RCSI (on by default in Azure SQL Database) and optimized locking (always on there) remove most *row* blocking between readers and writers. Neither touches *schema* locks. Every query, including a read-committed-snapshot `SELECT`, takes a Sch-S lock on the table it reads, and Sch-S still conflicts with Sch-M.

### Why killing it was fast

Gangadhar Shenoy killed the migration at 14:17 knowing one thing that saved ShopScale another hour: **accelerated database recovery (ADR)** is on in Azure SQL Database. Without ADR, rolling back a transaction that has modified 36 million rows means undoing 36 million rows from the log, which takes roughly as long as doing them. With ADR, the engine keeps row versions in a persistent version store and the rollback is close to instant. Writes resumed within seconds.

> **Watch out!** On a SQL Server instance without ADR enabled (it is opt-in on SQL Server), killing a long-running DDL or `UPDATE` can start a rollback that runs for as long as the work did, and blocks just as hard. Check `sys.databases.is_accelerated_database_recovery_on` *before* you need it.

### The incident review

Prakash Bhandari asked the question every CTO asks: "Who ran a migration in the middle of the day?" Rukmini Oak, running the blameless review, answered it the right way: the pipeline did, exactly as it was designed to. The developer wrote a reasonable change. EF Core generated a correct script. The review checklist had no line for "what lock does this take, and for how long?". The test database had 50,000 rows. **The system allowed it.**

The review found five gaps:

| # | Gap | Fix this chapter delivers |
|---|---|---|
| 1 | Nobody could tell a metadata-only change from a size-of-data one by reading the migration | A DDL classification table for both engines, and a pipeline gate that flags risky statements |
| 2 | DDL sessions had no lock timeout, so a waiting `ALTER` became a blocker | `SET LOCK_TIMEOUT` and `WAIT_AT_LOW_PRIORITY` in SQL Server, `lock_timeout` in PostgreSQL, with retries |
| 3 | Changes were made in place on large tables | The four-phase expand and contract pattern |
| 4 | Index changes were offline | `ONLINE = ON`, `RESUMABLE = ON`, `CREATE INDEX CONCURRENTLY` |
| 5 | The application and the schema were deployed as one atomic step | Feature flags and an explicit deploy order where every schema works with app versions N and N-1 |

And the two big changes already on the roadmap for month 8 suddenly looked terrifying:

- **Rename** `dbo.OrderLines.Price` (type `money`) to `UnitPriceUsd` (type `decimal(19,4)`), because the payments team found rounding differences between `money` arithmetic and the ledger in PostgreSQL.
- **Split** `dbo.OrderLines` vertically: move the fulfilment columns (warehouse, pick and ship timestamps, a 500-character gift message) into a new `dbo.OrderLineFulfilment` table, because they make every order line row about three times wider than checkout needs.

Both on a 2-billion-row table. Both with zero downtime. That is the rest of this chapter.

```mermaid
pie title Where the 12 minutes went
  "Waiting for Sch-M behind the finance report" : 5
  "Size-of-data work under Sch-M" : 7
  "Rollback after the kill, with ADR" : 0.5
```

*Most of the outage was waiting, not working. A lock timeout on the migration session would have turned the first five minutes into one failed deploy and a retry.*

## Storage engine and core mechanics

### Two questions for every DDL statement

Think of a table as a library shelf. Some changes only edit the **catalogue card** at the front desk: "this shelf now also has a section called *Notes*, currently empty". That takes a second, whatever the size of the shelf. Other changes mean **walking the shelf and touching every book**: re-binding them in a new cover, or checking that each one has a title page. That takes as long as the shelf is long.

But both kinds of change need the librarian to **close the shelf** while the card is edited, so nobody borrows a book described by the old card. Closing the shelf is quick, unless somebody is already standing there reading, in which case the librarian waits at the end of the aisle with a "closing" sign, and everyone who arrives after the sign goes up has to wait too.

So for every DDL statement you ask:

1. **What lock does it need, and can anything already running block that lock?**
2. **Does it touch every row (or every page) while it holds that lock?**

```mermaid
flowchart TB
  Start["A DDL statement<br/>in a migration"] --> Q1{"Catalogue edit only?"}
  Q1 -->|"yes"| Meta["Metadata-only<br/>milliseconds of work"]
  Q1 -->|"no"| Q2{"Reads every row<br/>to validate?"}
  Q2 -->|"yes"| Scan["Full scan<br/>under the strong lock"]
  Q2 -->|"no"| Rewrite["Rewrites every row<br/>or rebuilds the table"]
  Meta --> Lock{"Lock queue clear?"}
  Scan --> Danger["Outage on a large table<br/>use expand and contract"]
  Rewrite --> Danger
  Lock -->|"yes"| Safe["Safe with a lock timeout"]
  Lock -->|"no"| Queue["Blocks every new query<br/>until it gets the lock"]
  Queue --> Retry["Lock timeout, back off<br/>and retry"]
```

*Even the green path needs a lock timeout. The lock queue is the trap that catches metadata-only changes.*

### The lock queue, step by step

Here is the 14:05 freeze as a sequence diagram. The same shape happens in PostgreSQL with ACCESS SHARE and ACCESS EXCLUSIVE in place of Sch-S and Sch-M.

```mermaid
sequenceDiagram
  participant R as Finance report
  participant LM as Lock manager on dbo.Orders
  participant M as Migration session
  participant C1 as Checkout insert 1
  participant C2 as Checkout insert 2
  R->>LM: request Sch-S at 13.58
  LM-->>R: granted, report runs for 20 minutes
  M->>LM: request Sch-M at 14.05
  LM-->>M: wait, conflicts with the report's Sch-S
  C1->>LM: request Sch-S and IX at 14.05.02
  LM-->>C1: wait, queued behind the Sch-M request
  C2->>LM: request Sch-S and IX at 14.05.03
  LM-->>C2: wait, queued behind the Sch-M request
  Note over LM: Without a lock timeout the queue grows until pools run out
  M->>LM: with LOCK_TIMEOUT 3000, gives up at 14.05.03
  LM-->>C1: granted
  LM-->>C2: granted
  Note over M: The migration fails fast and retries later, checkout never notices
```

*The fix for the first five minutes was never "find the report and kill it". It was "the migration should have given up after three seconds".*

Two facts make this worse than it looks:

- **Sch-S is taken by nearly everything.** Every query that compiles or runs against the table takes Sch-S. A `SELECT` under RCSI takes no row S locks but still takes Sch-S. In PostgreSQL every `SELECT` takes ACCESS SHARE, which conflicts with ACCESS EXCLUSIVE only, but that's exactly the lock most `ALTER TABLE` forms need.
- **Waiting requests block later compatible requests.** In both engines, a new Sch-S request is compatible with the *granted* Sch-S, but it is not allowed to jump ahead of the *waiting* Sch-M. That rule prevents DDL from starving forever, and it's why the queue forms.

### Lock levels you need to know

**SQL Server and Azure SQL.** For DDL, three table-level lock modes matter:

| Lock | Taken by | Conflicts with |
|---|---|---|
| **Sch-S** (schema stability) | Every query compiling or executing against the table | Sch-M only |
| **Sch-M** (schema modification) | Most `ALTER TABLE`, `DROP INDEX`, offline `CREATE INDEX`, `sp_rename`, `TRUNCATE`, partition `SWITCH` | Everything, including Sch-S |
| **S** (shared, table level) | The short start phase of an online index build | Writers (IX) for that instant |

**PostgreSQL** has eight table-level lock modes. The four that matter for DDL:

| Lock mode | Taken by (examples) | Blocks reads? | Blocks writes? |
|---|---|---|---|
| **ACCESS SHARE** | `SELECT` | No | No |
| **SHARE UPDATE EXCLUSIVE** | `VACUUM`, `ANALYZE`, `CREATE INDEX CONCURRENTLY`, `ALTER TABLE ... VALIDATE CONSTRAINT` | No | No (but conflicts with itself) |
| **SHARE** | `CREATE INDEX` (without `CONCURRENTLY`) | No | **Yes**, for the whole build |
| **ACCESS EXCLUSIVE** | Most `ALTER TABLE` forms, `DROP TABLE`, `TRUNCATE`, `VACUUM FULL`, `CLUSTER`, `REINDEX` without `CONCURRENTLY` | **Yes** | **Yes** |

> **Watch out!** A plain `CREATE INDEX` in PostgreSQL takes a SHARE lock: reads carry on, but every `INSERT`, `UPDATE` and `DELETE` on the table waits until the whole build finishes. On the 2-billion-row `events.page_views` table that's an hour of blocked writes. In production, the only index build is `CREATE INDEX CONCURRENTLY`.

### SQL Server and Azure SQL: metadata-only or size-of-data?

Microsoft's docs use the phrase **size-of-data operation** for anything whose cost grows with the number of rows. The table below is the one ShopScale now pins in the pull-request template. Treat edge cases (LOB types, sparse columns, compressed tables, columnstore) as "check the current docs".

| Change | Cost | Lock | Notes |
|---|---|---|---|
| `ADD` nullable column | Metadata-only | Sch-M, brief | Safe with a lock timeout |
| `ADD` column `NOT NULL DEFAULT` runtime constant | Metadata-only (online) | Sch-M, brief | The default lives in metadata until a row is updated. Not for `NEWID()` or other non-constant defaults, and not for LOB types such as `nvarchar(max)` |
| `ADD` column `NOT NULL DEFAULT NEWID()` | **Size-of-data** | Sch-M for the whole rewrite | Every row gets a different value, so every row is written |
| `DROP COLUMN` | Metadata-only | Sch-M, brief | Space isn't reclaimed until the table or clustered index is rebuilt |
| Increase `varchar(n)` or `nvarchar(n)` length | Metadata-only | Sch-M, brief | Unless the column is in an index that needs rebuilding, or you cross into `max` |
| Decrease length | **Scan** to validate | Sch-M | Every row is checked |
| Change type (`money` to `decimal`, `int` to `bigint`, `varchar` to `nvarchar`) | **Size-of-data** | Sch-M for the whole operation, unless `WITH (ONLINE = ON)` | Online alter column exists (see below) but still does all the work and needs extra space |
| `NULL` to `NOT NULL` | **Scan** to validate | Sch-M | The 14:05 migration |
| Add `CHECK` or `FOREIGN KEY` `WITH CHECK` | **Scan** to validate | Sch-M on the table for the validation | `WITH NOCHECK` is instant but leaves the constraint **untrusted** (`is_not_trusted = 1`), and the optimiser won't use it |
| `sp_rename` column or table | Metadata-only | Sch-M, brief | Instant in the engine, but it breaks every caller that uses the old name |
| `CREATE INDEX` offline | **Size-of-data** | S on the table (blocks writes), Sch-M at the end | Use `ONLINE = ON` |
| `CREATE INDEX ... WITH (ONLINE = ON)` | Size-of-data, but online | Short S at the start, short Sch-M at the end | Writes continue during the build |
| `ALTER TABLE ... SWITCH PARTITION` | Metadata-only | Sch-M on both tables, brief | Supports `WAIT_AT_LOW_PRIORITY` |

An analogy for the `NOT NULL DEFAULT` trick: instead of writing "0" on every page of every book, the librarian writes on the catalogue card "any book with no entry for this field should be read as 0". Rows written later carry the value physically; old rows are read through the card. That's why it's instant, and why it only works when the default is the same for every row.

> **Aha!** "Metadata-only" is a statement about **work**, not about **locks**. `sp_rename` and `ADD` nullable column are instant once they have their Sch-M lock. Getting that lock is a separate problem, and it's the problem that caused the first five minutes of the freeze.

### PostgreSQL: metadata-only, scan, or rewrite?

PostgreSQL's catalogue tricks are similar but not identical. The big ones:

| Change | Cost | Lock | Notes |
|---|---|---|---|
| `ADD COLUMN` with no default | Metadata-only | ACCESS EXCLUSIVE, brief | |
| `ADD COLUMN ... DEFAULT` non-volatile expression | Metadata-only (PostgreSQL 11 and later) | ACCESS EXCLUSIVE, brief | The default is stored once in the catalogue and served for old rows |
| `ADD COLUMN ... DEFAULT` volatile (`clock_timestamp()`, `random()`, `uuidv7()`, `gen_random_uuid()`) | **Rewrite** | ACCESS EXCLUSIVE for the rewrite | Every row needs its own value |
| `DROP COLUMN` | Metadata-only | ACCESS EXCLUSIVE, brief | Column is hidden, space reclaimed as rows are rewritten |
| `RENAME COLUMN` | Metadata-only | ACCESS EXCLUSIVE, brief | Breaks callers, like `sp_rename` |
| `ALTER COLUMN ... TYPE` binary-coercible (`varchar(50)` to `varchar(100)`, `varchar` to `text`) | Metadata-only | ACCESS EXCLUSIVE, brief | No rewrite, and indexes usually survive; check for your exact types |
| `ALTER COLUMN ... TYPE` other (`integer` to `bigint`, `numeric(12,2)` to `numeric(19,4)`) | **Rewrite**, plus every index on the table rebuilt | ACCESS EXCLUSIVE for the whole thing | The single most dangerous common DDL in PostgreSQL |
| `SET NOT NULL` | **Scan** | ACCESS EXCLUSIVE | Skipped if a valid `CHECK (col IS NOT NULL)` constraint already proves it |
| `ADD CONSTRAINT ... CHECK` or `FOREIGN KEY` | **Scan** | ACCESS EXCLUSIVE (CHECK) or SHARE ROW EXCLUSIVE (FK) | Add it `NOT VALID` instead, then validate |
| `VALIDATE CONSTRAINT` | Scan | **SHARE UPDATE EXCLUSIVE**: reads and writes continue | The second half of the two-step pattern |
| `CREATE INDEX` | Size-of-data | SHARE: blocks writes | |
| `CREATE INDEX CONCURRENTLY` | Size-of-data, two passes | SHARE UPDATE EXCLUSIVE | Can't run inside a transaction block |

The two-step constraint pattern is PostgreSQL's best gift to zero-downtime work. `NOT VALID` means "enforce this for new and updated rows from now on, but don't check the old ones yet". Adding it is a catalogue edit. `VALIDATE CONSTRAINT` later scans the old rows under a lock that doesn't block reads or writes. And once a valid `CHECK (customer_email IS NOT NULL)` exists, `SET NOT NULL` trusts it and skips its own scan. SQL Server has no equivalent online validation; `WITH NOCHECK` gives you the first half but leaves the constraint untrusted.

> **Interview tip:** when asked "is `ALTER TABLE ADD COLUMN` safe?", the strong answer starts "it depends on the default and the engine version" and ends "but on any busy table, wrap it in a lock timeout with retries, because even a metadata-only change needs the exclusive lock".

### Lock timeouts: the one setting that would have saved five minutes

Every DDL session must declare how long it is prepared to wait.

**SQL Server and Azure SQL** give you two tools:

- **`SET LOCK_TIMEOUT 3000;`** (milliseconds) at the top of the migration session. Any statement that waits longer for a lock fails with error 1222. This works for every statement, DDL included. It's the blunt instrument, and it's what the 14:05 migration needed.
- **`WAIT_AT_LOW_PRIORITY (MAX_DURATION = n MINUTES, ABORT_AFTER_WAIT = SELF | BLOCKERS | NONE)`** on online index rebuilds and partition `SWITCH`. The request waits in a **separate low-priority queue** that does **not** block normal requests behind it. After `MAX_DURATION` it either gives up (`SELF`), kills whoever is blocking it (`BLOCKERS`, use with care), or joins the normal queue (`NONE`). Newer versions extend low-priority waits to more statements; check the current docs for your version before relying on it for anything other than index operations and `SWITCH`.

**PostgreSQL** gives you `lock_timeout`, plus `statement_timeout` as a backstop:

```sql
SET lock_timeout = '3s';         -- give up if the lock is not granted within 3 seconds
SET statement_timeout = '15s';   -- and never let a "metadata-only" change run long
ALTER TABLE ledger.entries ADD COLUMN settlement_batch_id bigint;
```

The pattern in both engines is **fail fast, back off, retry**: try for a few seconds, release, wait with jitter, try again, and give up after N attempts so a human can look for the long-running transaction. A failed migration is a non-event. A queued one is an outage.

```mermaid
stateDiagram-v2
  [*] --> Requesting: open DDL session with lock timeout
  Requesting --> Granted: lock free within the timeout
  Requesting --> TimedOut: blocker still running
  TimedOut --> Backoff: release, log the blocker
  Backoff --> Requesting: wait with jitter, attempt below limit
  Backoff --> Escalate: attempt limit reached
  Granted --> Done: metadata change commits in milliseconds
  Escalate --> [*]: human finds the long transaction
  Done --> [*]
```

*The retry loop is the difference between "the deploy took four minutes longer than usual" and "checkout was down for twelve".*

### Online index operations in SQL Server and Azure SQL

An **online** index build lets the table stay readable and writable while the index is built. The analogy is building a new card index for the library while it stays open: you build the new index in the back office from a snapshot, keep a log of books borrowed and returned in the meantime, apply the log, and then swap the new index in, which needs the shelf closed for only a moment.

Mechanically, `CREATE INDEX ... WITH (ONLINE = ON)`:

1. Takes a **short S lock** at the start (preparation), then releases it.
2. Builds the new B+ tree from a consistent snapshot while concurrent DML runs. Writes to the table are also applied to the index being built (through a temporary mapping structure for some operations).
3. Takes a **short Sch-M lock** at the end to swap metadata.

Costs: extra space (roughly the size of the new index, plus sort space in tempdb or the user database with `SORT_IN_TEMPDB`), extra log, and slower DML during the build. On Azure SQL Database, online index operations are available in every service tier.

**Resumable** operations go one step further. `RESUMABLE = ON` makes the build restartable: it can be paused, it survives a failover, and it can be limited with `MAX_DURATION` so it pauses itself at the end of a maintenance window.

```sql
CREATE INDEX IX_OrderLines_OrderId_Sku
ON dbo.OrderLines (OrderId, Sku)
INCLUDE (Quantity, UnitPriceUsd)
WITH (ONLINE = ON, RESUMABLE = ON, MAX_DURATION = 60 MINUTES);

-- later, or after a failover
ALTER INDEX IX_OrderLines_OrderId_Sku ON dbo.OrderLines RESUME;
```

Progress lives in `sys.index_resumable_operations` (`percent_complete`, `state_desc`, `page_count`). Resumable index create and rebuild exist in SQL Server 2019 and later and in Azure SQL; resumable `ADD CONSTRAINT` for primary keys and unique constraints is newer, so check the current docs for your target.

> **Watch out!** A paused resumable build is not free. It keeps its partial index and, while paused, it holds back **version cleanup** and log truncation in some configurations, and every write still maintains the partial structure. Treat "paused" as "in progress", and don't leave one paused for days. Check the current docs for exactly what a paused operation retains on your platform.

### `CREATE INDEX CONCURRENTLY` and how it fails

PostgreSQL's online build is different in mechanism and in failure modes:

```mermaid
stateDiagram-v2
  [*] --> Catalogued: index row added, not ready, not valid
  Catalogued --> Phase1: wait for transactions that could write without it
  Phase1 --> Built: first table scan builds the index
  Built --> Phase2: wait for older snapshots to finish
  Phase2 --> Valid: second scan adds rows changed meanwhile
  Phase1 --> Invalid: deadlock, cancel or uniqueness violation
  Phase2 --> Invalid: deadlock, cancel or uniqueness violation
  Invalid --> Dropped: DROP INDEX CONCURRENTLY
  Dropped --> [*]: retry the build
  Valid --> [*]: planner can use it
```

*Two scans and several waits. Any failure leaves an INVALID index behind, and an invalid index is worse than none.*

What you need to remember:

- **It waits for old transactions.** Between phases it waits for every transaction that might still see an old snapshot. One idle-in-transaction session from a forgotten notebook stalls the build indefinitely. (This is the same long-transaction villain as the vacuum story in [Chapter 5](#db-postgres-mvcc).)
- **It can't run inside a transaction block.** Your migration tool must run it outside its usual transaction, which is the first place Flyway, Liquibase and EF Core configuration matters (see the scripts section).
- **Failure leaves an INVALID index.** If the build is cancelled, deadlocks, or a unique build finds a duplicate, the index stays in the catalogue with `pg_index.indisvalid = false`. The planner ignores it, but **every write still maintains it**, so you pay the cost and get no benefit. And for a unique index, the uniqueness rule is already enforced on other transactions from the start of the second scan, so a half-built unique index can reject inserts.
- **Re-running the same statement fails** ("relation already exists"). You must `DROP INDEX CONCURRENTLY` the invalid one first, or use `REINDEX INDEX CONCURRENTLY` to rebuild it.
- **Partitioned tables** need care: you can't build `CONCURRENTLY` on the partitioned parent. Build on each partition concurrently, create the parent index with `ON ONLY`, then `ATTACH PARTITION` each child index.

A query to find the leftovers, which ShopScale now runs as a nightly check:

```sql
SELECT n.nspname AS schema_name, c.relname AS index_name,
       pg_size_pretty(pg_relation_size(c.oid)) AS size
FROM pg_index i
JOIN pg_class c ON c.oid = i.indexrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE NOT i.indisvalid;
```

### Expand and contract: the four phases

Expand and contract (also called **parallel change**) is how you replace a part of a running machine without stopping it. Think of replacing a road bridge: you don't close the old bridge and build a new one. You build the new bridge **next to** the old one, open it, send traffic over both while you check the new one carries load, move all traffic across, and only then demolish the old bridge. At every moment there is a bridge open.

```mermaid
stateDiagram-v2
  [*] --> Expand: add new column or table, metadata-only, lock timeout
  Expand --> DualWrite: app N writes old and new, still reads old
  DualWrite --> Backfill: every instance on app N, then copy history in batches
  Backfill --> Verify: counts and checksums per key range
  Verify --> Backfill: mismatches found, repair pass
  Verify --> ReadNew: flag flips reads to the new shape
  ReadNew --> DualWrite: errors or latency regress, flip the flag back
  ReadNew --> StopOld: app N plus 1 stops writing the old shape
  StopOld --> Contract: soak period passes, drop the old shape
  Contract --> [*]
```

*Every arrow before Contract is reversible by a flag or a redeploy. Contract is the only one-way door, so it happens last and after a soak.*

The rules that make it work:

1. **Every phase is a separate deployment.** Never put expand and contract in the same release, and never couple a schema change to the application change that depends on it.
2. **Every schema version works with app versions N and N-1.** During a rolling deploy both are running at once, and during a rollback N-1 comes back. If the schema only works with N, a rollback is an outage.
3. **Only additive changes go forward.** Removing or renaming anything is always a later, separate step.
4. **The backfill starts only when every writer dual-writes.** Otherwise an old instance can change a row after the backfill copied it (more on this race below).
5. **Contract waits for a soak.** ShopScale's rule is one full business week, including a weekend peak, between "reads switched" and "drop the old column".

Here is the compatibility matrix ShopScale wrote for the `Price` to `UnitPriceUsd` change. Every cell must be "works" for the plan to be safe:

| Schema version | App N-1 (reads and writes `Price`) | App N (dual-writes, reads `Price` or `UnitPriceUsd` by flag) | App N+1 (writes and reads `UnitPriceUsd` only) |
|---|---|---|---|
| S1: `Price` only | Works | **Breaks** (new column missing) | Breaks |
| S2: both columns, `UnitPriceUsd` nullable | Works | Works | Works if `Price` is nullable |
| S3: both, `Price` made nullable | Works | Works | Works |
| S4: `UnitPriceUsd` only | **Breaks** | Breaks | Works |

The table tells you the deploy order without debate: schema S2 before app N; app N everywhere before the backfill; S3 before app N+1; app N-1 gone from every environment and every rollback plan before S4.

### Renaming a column on 2 billion rows

The engine can rename a column in milliseconds (`sp_rename`, `RENAME COLUMN`). The danger is everything outside the engine: the application, stored procedures, views, reports, ETL jobs, the fraud team's notebooks, and the version of the application that's still running in the other half of the rolling deploy. A pure rename breaks every one of them at the same instant.

ShopScale's change was also a **type** change, `money` to `decimal(19,4)`, so the data had to move anyway. The options on the table:

| Option | How | Verdict for 2 billion rows |
|---|---|---|
| A. In place, offline | `ALTER COLUMN Price decimal(19,4)` then `sp_rename` | Hours under Sch-M. The 14:05 incident, but worse. |
| B. In place, online | `ALTER COLUMN Price decimal(19,4) NOT NULL WITH (ONLINE = ON)`, then `sp_rename` | Writable during the change, but one enormous transaction: not throttleable, not resumable, roughly doubles the table's space, and the rename still breaks callers at one instant |
| C. Rename only, with a compatibility view | Rename the table, create a view with the old name exposing both column names | Clever for a pure rename with no type change. Brittle with ORMs, and updatable-view rules get in the way |
| D. **Expand and contract** | New column, dual-write, batched backfill, flip reads, stop old writes, drop | Throttleable, resumable, reversible at every step. **Chosen.** |

The plan, phase by phase:

**Expand (release 1, schema only).**

```sql
SET LOCK_TIMEOUT 3000;
ALTER TABLE dbo.OrderLines ADD UnitPriceUsd decimal(19,4) NULL;   -- metadata-only
```

**Dual-write (release 2, app N).** The `OrderLine` entity gets both properties. Every code path that sets `Price` also sets `UnitPriceUsd` in the **same `SaveChanges`**, so both columns change in one local transaction. Reads still use `Price`. A feature flag `orderlines.read-unitpriceusd` exists but is off.

**Backfill (operations, no release).** Once the deployment dashboard shows zero app N-1 instances, the backfill job copies `Price` into `UnitPriceUsd` where it's still `NULL`, 10,000 rows at a time by `OrderLineId` (the clustered key), with throttling. Each batch is a single `UPDATE ... WHERE OrderLineId BETWEEN @from AND @to AND UnitPriceUsd IS NULL`, so the read and the write of each row happen under the same row lock: no race inside the database.

**Verify.** A comparison job checks every range: rows where `UnitPriceUsd IS NULL` or where `UnitPriceUsd <> CAST(Price AS decimal(19,4))`. Mismatches go to a repair queue.

**Read new (flag).** Flip `orderlines.read-unitpriceusd` for 1% of traffic, then 10%, then 100%, watching checkout latency and the payments reconciliation report.

**Stop old (release 3, schema then app N+1).** First relax the old column so nobody has to write it:

```sql
SET LOCK_TIMEOUT 3000;
ALTER TABLE dbo.OrderLines ALTER COLUMN Price money NULL;   -- NOT NULL to NULL is metadata-only
```

Then app N+1 stops writing `Price`. Now make the new column `NOT NULL` without an offline scan:

```sql
ALTER TABLE dbo.OrderLines
  ALTER COLUMN UnitPriceUsd decimal(19,4) NOT NULL
  WITH (ONLINE = ON);
```

That's a size-of-data validation, but online. On 2 billion rows it still generates a lot of log; ShopScale ran it in a quiet window with the log-rate dashboard open. (In PostgreSQL the same step is `ADD CONSTRAINT ... CHECK (unit_price_usd IS NOT NULL) NOT VALID`, `VALIDATE CONSTRAINT`, then `SET NOT NULL`, which trusts the valid check and skips its scan.)

**Contract (release 4, a week later).** Drop the old column (metadata-only), then reclaim space with an online, resumable rebuild of the clustered index over a few nights.

```sql
SET LOCK_TIMEOUT 3000;
ALTER TABLE dbo.OrderLines DROP COLUMN Price;
ALTER INDEX PK_OrderLines ON dbo.OrderLines
  REBUILD WITH (ONLINE = ON, RESUMABLE = ON, MAX_DURATION = 120 MINUTES);
```

> **Mini-challenge:** in the "stop old" step, why must `Price` become nullable *before* app N+1 ships, rather than in the same release?
>
> <details><summary>Answer</summary>
>
> If app N+1 ships first, its inserts omit `Price`, and the `NOT NULL` column rejects them: every new order line fails. If the schema change ships in the same release, the order of "schema applied" and "first N+1 instance takes traffic" is a race you don't control. Relaxing the constraint first is backward-compatible with N (which still writes `Price`) and forward-compatible with N+1. That's the matrix rule: each schema version must work with the app versions on both sides of it.
>
> </details>

### Splitting a 2-billion-row table

The second change was a **vertical split**: move the fulfilment columns out of `dbo.OrderLines` into their own table. The reason is physical. Every order line row carried a warehouse id, two timestamps and a gift message of up to 500 characters. Checkout and order history never read those columns, but they paid for them on every page read, because SQL Server stores the row on the clustered index's leaf page. Narrower rows mean more rows per 8 KB page, fewer pages per query, and more of the hot set fitting in the buffer pool (see [Chapter 1](#db-storage-internals)).

```mermaid
erDiagram
  ORDERS ||--o{ ORDERLINES : contains
  ORDERLINES ||--o| ORDERLINEFULFILMENT : "fulfilled by"
  ORDERS {
    bigint OrderSeq PK
    uniqueidentifier OrderId "public id"
    datetime2 OrderDateUtc
    int MerchantId
    nvarchar CustomerEmail
  }
  ORDERLINES {
    bigint OrderLineId PK
    uniqueidentifier OrderId FK
    varchar Sku
    int Quantity
    decimal UnitPriceUsd
  }
  ORDERLINEFULFILMENT {
    bigint OrderLineId PK
    int WarehouseId
    datetime2 PickedAtUtc
    datetime2 ShippedAtUtc
    nvarchar GiftMessage
  }
```

*After the split: checkout reads narrow `ORDERLINES` rows, and fulfilment reads a one-to-zero-or-one side table keyed by the same id.*

The phases are the same four, with table-shaped details:

1. **Expand.** `CREATE TABLE dbo.OrderLineFulfilment` with `OrderLineId` as its clustered primary key and a foreign key to `dbo.OrderLines`. Creating a new table locks nothing that's in use. Add the foreign key `WITH NOCHECK` first if you need it immediately, and make it trusted later in a quiet window, or add it only after the backfill.
2. **Dual-write.** The fulfilment service's app N writes the fulfilment columns to **both** places in one transaction. Same database, same `SaveChanges`, so there is no dual-write trap here. (If the new table lived in another database or service, two writes would not be atomic, and you'd need an outbox. See [the dual-write trap](#messaging-outbox/h-two-systems-one-promise).) The new-table write is an **upsert**, because the backfill may already have inserted that row.
3. **Backfill.** Insert missing rows in key-range batches: `INSERT ... SELECT ... WHERE OrderLineId BETWEEN @from AND @to AND NOT EXISTS (...)`. Only about 70% of lines have fulfilment data; the rest are skipped. The backfill **never overwrites** a row that exists, because a row that exists was written by the dual-write and is newer.
4. **Verify, flip reads, stop old, contract.** As before, ending with `DROP COLUMN` on the four old columns and an online resumable rebuild that shrinks the clustered index.

### The backfill race you must design out

There is one race in every backfill, and it comes from the rolling deploy, not from the database.

```mermaid
sequenceDiagram
  participant Old as App N-1 instance
  participant New as App N instance
  participant BF as Backfill job
  participant DB as dbo.OrderLines
  Note over Old,New: Rolling deploy in progress, both versions take traffic
  BF->>DB: copy range 5,000,000 to 5,010,000, Price into UnitPriceUsd
  DB-->>BF: 10,000 rows copied
  Old->>DB: UPDATE line 5,004,217 SET Price 18.50, old code ignores UnitPriceUsd
  Note over DB: Price is 18.50 but UnitPriceUsd still says 17.99
  New->>DB: UPDATE line 5,004,218 SET Price and UnitPriceUsd 9.25
  Note over DB: Row 5,004,218 is consistent, row 5,004,217 has drifted
  BF->>DB: verify pass finds UnitPriceUsd not equal to Price for 5,004,217
  BF->>DB: repair row from Price, the source of truth until reads flip
```

*The fix is a rule plus a net: start the backfill only after every instance dual-writes, and always run a verify-and-repair pass before flipping reads.*

Three ways to close the gap, in order of preference:

1. **Gate on the fleet.** The backfill job refuses to start until the deployment system reports zero instances of app N-1, and the release plan forbids rolling back below N until the contract is done.
2. **Verify and repair.** After the backfill, compare every range and repair drift from the old column, which remains the source of truth until reads flip.
3. **Use a trigger instead of app dual-writes.** An `AFTER INSERT, UPDATE` trigger that keeps the new column in step catches every writer: old app versions, stored procedures, ad hoc fixes. It costs extra work on every write to a hot table, and triggers are easy to forget during contract. ShopScale used app dual-writes for `OrderLines` (hot, checkout path) and a trigger for a smaller, low-traffic admin table.

> **Aha!** The backfill is idempotent by construction: "copy where the target is missing or `NULL`" can run twice, stop at any batch, and resume from a checkpoint. Any backfill you can't safely re-run from the middle is a backfill you'll be afraid to stop, and you will need to stop it.

### Backfilling in batches with throttling

The 14:05 migration tried to change 400 million rows in one statement. A backfill does the same work as 200,000 small statements, with a brake.

**Why batches.** Each batch is its own short transaction: row locks are held for a fraction of a second, lock escalation (5,000 locks on one statement, see [Chapter 4](#db-concurrency)) can be avoided by keeping batches below that or by relying on the key-range predicate, the log can be truncated between batches, and the job can stop and resume at any batch boundary.

**Why keyset ranges, not `TOP` with `ORDER BY`.** `WHERE OrderLineId BETWEEN @from AND @to` is a clustered index seek with a known cost. `UPDATE TOP (10000) ... WHERE UnitPriceUsd IS NULL` has to find the next 10,000 nulls, and as the job progresses it scans further and further past rows it already did, so batch 150,000 is far slower than batch 1.

**Why throttling.** Azure SQL Database governs **log write rate** per service objective. A backfill that writes log as fast as it can starves checkout's own log writes, and on Business Critical or Hyperscale it also pushes replicas and geo-secondaries behind. ShopScale's backfill measures, after every batch:

- `avg_log_write_percent` and `avg_cpu_percent` from `sys.dm_db_resource_stats` (15-second granularity);
- secondary lag, from `sys.dm_geo_replication_link_status` (`replication_lag_sec`) for the geo-secondary;
- checkout p95 latency from the application metrics, through a simple "brake" endpoint.

If any signal crosses its threshold (illustrative: log above 60%, lag above 5 seconds, checkout p95 above 250 ms), the job doubles its delay; when all are green for a minute, it halves it.

**The arithmetic** (illustrative numbers): 2 billion rows at 10,000 per batch is 200,000 batches. At about 0.3 seconds per batch plus an average 0.4-second delay, that's 0.7 seconds per batch, or about 39 hours of wall time. ShopScale let it run continuously; the throttle slowed it to a crawl during the evening peak and let it sprint overnight. It finished in a little under three days.

```mermaid
gantt
  title OrderLines rename and split, month 8
  dateFormat YYYY-MM-DD
  axisFormat Week %W
  section Expand
  Add UnitPriceUsd and create OrderLineFulfilment :e1, 2026-08-03, 1d
  section Dual-write
  App N rolled out with flags off :d1, after e1, 2d
  Confirm zero N-1 instances :d2, after d1, 1d
  section Backfill
  Throttled backfill of 2 billion rows :b1, after d2, 3d
  Verify and repair pass :b2, after b1, 2d
  section Switch
  Flip reads 1, 10, then 100 percent :s1, after b2, 3d
  Relax Price, ship app N plus 1 :s2, after s1, 2d
  section Soak and contract
  Soak including a weekend peak :k1, after s2, 7d
  Drop old columns, resumable online rebuild :c1, after k1, 4d
```

*About four and a half weeks from the first DDL to the last. The dates are placeholders; read the axis as "week 1 of month 8" onwards.*

The PostgreSQL version of a backfill has one extra cost to plan for: **every updated row is a new row version**. Backfilling `unit_price_usd` on 2 billion rows writes 2 billion new tuples and leaves 2 billion dead ones for autovacuum. Unless the column is unindexed and the page has room (a **HOT** update), every index also gets a new entry. Keep batches small, let autovacuum keep up between them (watch `n_dead_tup` in `pg_stat_user_tables`), and consider a lower `fillfactor` on the table before a big backfill so HOT updates have room. [Chapter 5](#db-postgres-mvcc) explains why bloat follows.

### Shadow tables: when the shape changes too much

Expand and contract in place works when you're adding columns or tables. Sometimes the change is to the table's **physical identity**: a new clustered key, a move from a random GUID key to a sequential one, partitioning an existing heap, or a column type change on the primary key itself. You can't "add a second clustered index". For those, you build a **shadow table**: a full copy with the new shape, kept in sync, then swapped in.

```mermaid
flowchart LR
  subgraph Live["Live table, old shape"]
    T1["dbo.Payouts"]
  end
  subgraph Shadow["Shadow table, new shape"]
    T2["dbo.Payouts_v2<br/>new clustered key"]
  end
  App["Application"] --> T1
  T1 -->|"triggers or change tracking<br/>sync every write"| T2
  Copy["Batched copy job<br/>keyset ranges"] --> T2
  T2 --> Check["Verify counts and<br/>checksums per range"]
  Check --> Swap["Short swap transaction<br/>sp_rename both, lock timeout"]
  Swap --> Keep["Keep old table<br/>as rollback for a week"]
```

*The copy job moves history, the sync moves the present, and the swap is the only moment that needs Sch-M. That's how the MySQL online-schema-change tools work, and how you hand-roll it on SQL Server.*

The swap is a single, short transaction that renames both tables:

```sql
SET LOCK_TIMEOUT 3000;
SET XACT_ABORT ON;
BEGIN TRAN;
  EXEC sp_rename 'dbo.Payouts', 'Payouts_old';
  EXEC sp_rename 'dbo.Payouts_v2', 'Payouts';
COMMIT;
```

Caveats: foreign keys that point at the old table, permissions, triggers, statistics and plans in Query Store all need handling, and the sync triggers must be dropped (or reversed) in the same window. If the two tables have **identical** structure and sit on the same filegroup, `ALTER TABLE ... SWITCH` is a cleaner metadata-only swap that supports `WAIT_AT_LOW_PRIORITY`.

In PostgreSQL the same pattern is what the `pg_repack` extension automates for a same-shape rebuild (a log table fed by triggers, a copy, and a brief ACCESS EXCLUSIVE swap), and PostgreSQL 19 brings **`REPACK (CONCURRENTLY)`** into core for rebuilding a bloated table without a long exclusive lock. Check the current docs for its exact options and for which extensions your Azure Database for PostgreSQL flexible server version allows. For a *different* shape you still hand-roll the shadow table, often with logical replication or triggers as the sync.

> **Watch out!** A shadow-table migration doubles the table's storage until the old one is dropped, and on Azure SQL it doubles the log volume of every write during the sync. Check you have headroom on max size, on log rate, and on tempdb before you start, not at 80% copied.

### Cosmos DB: schema evolution without `ALTER`

Cosmos DB for NoSQL never asks you for a schema, which tempts teams to think they don't have one. They do: it lives in the application's deserialisation code, and it changes every time a property is renamed. Jyoti Mahajan's catalogue and cart team hit this in month 8 as well, when the payments rounding work meant cart lines also had to move from `price` to `unitPriceUsd` plus an explicit `currency`.

The Cosmos DB pattern has three parts:

1. **Version every document.** Add a `schemaVersion` property. Documents without it are version 1 by definition.
2. **Upgrade on read, write the newest.** The data access layer reads any version, upgrades it in memory to the current shape, and always writes the current version. Most active documents migrate themselves the next time they're touched. This is **lazy migration**.
3. **Backfill the long tail with the change feed.** A change feed processor started from the beginning of the container sees the latest version of every item. For each item still at an old version, it upgrades and replaces it **with an `If-Match` ETag condition**, so a concurrent user update wins and the backfill simply skips that item.

```mermaid
flowchart TB
  subgraph App["Cart service, app N"]
    Read["Read any version<br/>upgrade in memory"]
    Write["Always write<br/>schemaVersion 2"]
  end
  Container["Azure Cosmos DB<br/>carts container"]
  Read --> Container
  Write --> Container
  Container --> CF["Change feed<br/>latest version mode"]
  CF --> Proc["Backfill processor<br/>low priority requests"]
  Proc --> Q{"schemaVersion<br/>below 2?"}
  Q -->|"yes"| Up["Replace with If-Match ETag<br/>skip on 412 conflict"]
  Q -->|"no"| Skip["Skip, already current"]
  Up --> Container
```

*Lazy migration handles the active documents; the change feed handles the rest. The processor's own writes come back through the feed, so it must recognise and skip version-2 items.*

Cosmos-specific details that matter:

- **RU cost.** Rewriting a document costs write RUs proportional to its size and indexed properties. A backfill of millions of documents is a real line on Narendra Bhide's bill. Mark backfill requests **low priority** with **priority-based execution** (GA, provisioned throughput only, not serverless), so user traffic is throttled last when the container is busy.
- **Partial updates.** The patch API can add or rename a property without sending the whole document, which reduces network payload. It doesn't make the write free; check the current docs for how patch is charged.
- **Changing the partition key itself** used to mean "create a new container and copy". **Changing partition keys** is now GA (announced 2026-06-02). Check the current docs for how it runs, what it costs and what it requires, before relying on it for a large container.
- **Deletes during a container-to-container copy.** The default **latest version** change feed mode doesn't show deletes. The **all versions and deletes** mode (GA for NoSQL on 2026-06-02) does, but it needs continuous backup and only covers changes inside the backup retention window.

Modelling choices like which properties to embed are [Chapter 8](#db-cosmos-modeling)'s subject; partition key choice and RU economics are [Chapter 7](#db-cosmos-partitioning)'s.

### Feature flags and deploy ordering

The schema and the application are two systems that change at different speeds, and **the database is the one you can't roll back**. You can redeploy the previous container image in a minute; you can't un-drop a column. That asymmetry gives the ordering rule:

> **Additive schema changes go first. Code that depends on them goes second. Code that stops using something goes third. Removal of the schema goes last.**

```mermaid
sequenceDiagram
  participant P as Pipeline
  participant DB as Schema
  participant App as App fleet
  participant F as Feature flags
  P->>DB: release 1, expand with lock timeout and retries
  P->>App: release 2, app N dual-writes, flags off
  App-->>P: health checks green, zero N-1 instances
  P->>DB: backfill and verify, no release needed
  F->>App: read-new flag at 1 percent, then 10, then 100
  App-->>F: latency and reconciliation stay green
  P->>DB: release 3a, relax the old column
  P->>App: release 3b, app N plus 1 stops writing old
  Note over P,App: soak for one business week including a peak
  P->>DB: release 4, contract, drop the old shape
```

*Flags make the risky moments, switching reads, instant to reverse. Releases make the permanent moments, dropping things, deliberate and late.*

How ShopScale wired it:

- **Flags in Azure App Configuration** with feature management in .NET, so a flag flip needs no redeploy and is audited. The flag names follow the change: `orderlines.read-unitpriceusd`, `orderlines.read-fulfilment-table`.
- **Migrations run as a separate pipeline stage**, never at application start-up. Forty pods each calling `Database.Migrate()` at boot is forty racing schema changes. (On AKS, a pre-deployment job is the usual home; see the [Kubernetes track](#k8s-gitops).)
- **Each stage has a gate.** The expand stage checks the migration with a linter for risky statements. The backfill stage checks the fleet version. The contract stage checks the soak timer and requires a human approval from Gangadhar or Kamala.
- **Flags are removed after contract.** A flag that outlives its migration becomes a second, untested code path.

> **Try this yourself:** take the last three schema changes your team shipped. For each, write the compatibility matrix (schema versions down, app versions across). If any cell says "breaks" for an app version that could have been running during the deploy or a rollback, you had a zero-downtime bug that just didn't fire.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Expand and contract** for any change to a table that is large (ShopScale's line: over 10 million rows or over 10 GB) or hot (on the checkout or payment path), and for **every** rename, type change or removal, whatever the size, because callers break even when the engine doesn't.
- **Online and resumable index operations** for every index create or rebuild on a production table in Azure SQL. **`CREATE INDEX CONCURRENTLY`** for every index build on a production PostgreSQL table.
- **Shadow tables** when the physical identity changes: clustered key, partitioning scheme, or primary key type.
- **Versioned documents with lazy migration** for every Cosmos DB document shape change, plus a change feed backfill when old documents must be upgraded by a date.
- **Lock timeouts with retries** on every DDL session, in every engine, always.

### When NOT to use it

- **Small, cold tables.** A 20,000-row reference table can take an in-place `ALTER` inside a lock timeout. Four releases for a lookup table is ceremony, not safety.
- **Pre-production databases you can rebuild.** If the database is recreated from scripts on every test run, expand and contract only slows the feedback loop.
- **When a maintenance window is genuinely acceptable and cheaper.** Some back-office systems can take 30 minutes offline on a Sunday. Zero downtime has a cost in engineering weeks; spend it where downtime costs more.
- **A new column that nothing yet reads.** Adding a nullable column with a lock timeout *is* the whole expand step; there is nothing to dual-write or backfill.

### Hard boundaries and costs

- **Storage roughly doubles during the change.** Both shapes exist until contract. Online index builds need space for the new index plus sort space; shadow tables need a full second copy.
- **Log volume is the real limit in Azure SQL.** Log rate governance caps how fast any backfill, online rebuild or online `ALTER COLUMN` can go. On Hyperscale, the log service is also what feeds page servers and replicas. Plan backfills in days, not hours.
- **Replica and geo-secondary lag** grows with every batch. An unthrottled backfill silently breaks your RPO (see [databases and messaging DR](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first)).
- **PostgreSQL bloat.** Every backfilled row leaves a dead tuple. Budget for autovacuum and possibly a later `REPACK (CONCURRENTLY)` or `pg_repack` run.
- **Dual-write code is temporary complexity.** Two write paths, a flag, and a repair job. Remove them on a deadline or they become permanent.
- **Contract is irreversible.** Once the old column is dropped, rollback means restore. Take a point-in-time restore point (note the timestamp) before every contract step.
- **`WITH NOCHECK` constraints are untrusted.** They enforce new writes but the optimiser ignores them, which can cost you join elimination and partition elimination. Make them trusted in a quiet window.
- **Invalid indexes cost writes and help no reads.** Monitor for them.

> **How to choose:** ask "how many rows, how hot, and does any caller use the old name?" Cold, small and additive: one step with a lock timeout. Large or hot but additive: expand only, with online index builds. Anything that renames, retypes or removes on a large or hot table: the full four phases. Physical identity changes: a shadow table. And whichever you pick, the DDL session gets a lock timeout.

```mermaid
quadrantChart
  title Schema change techniques by effort and safety on large tables
  x-axis Low engineering effort --> High engineering effort
  y-axis Risky on big tables --> Safe on big tables
  quadrant-1 Worth it for hot tables
  quadrant-2 Ideal
  quadrant-3 Only for small tables
  quadrant-4 Avoid
  In place offline ALTER: [0.10, 0.10]
  Online ALTER COLUMN: [0.25, 0.45]
  Rename with compatibility view: [0.40, 0.50]
  Cosmos lazy migration: [0.30, 0.72]
  Expand and contract: [0.62, 0.86]
  Change feed backfill: [0.55, 0.78]
  Shadow table swap: [0.85, 0.74]
```

*Nothing safe is free. The upper-left quadrant is nearly empty, which is why the lock timeout, the one cheap control, matters so much.*

## Cross-engine comparison

| Concern | Azure SQL / SQL Server | PostgreSQL (flexible server) | Cosmos DB for NoSQL |
|---|---|---|---|
| Lock most DDL needs | Sch-M (conflicts with every query's Sch-S) | ACCESS EXCLUSIVE (conflicts with every `SELECT`) | None: no DDL on documents |
| Lock wait control | `SET LOCK_TIMEOUT`; `WAIT_AT_LOW_PRIORITY` for index ops and `SWITCH` | `lock_timeout`, `statement_timeout` | Not applicable |
| Add column with default | Metadata-only for runtime constants | Metadata-only for non-volatile defaults (11 and later) | Add the property on write; old documents lack it |
| Type change | Size-of-data; `ONLINE = ON` possible | Rewrite unless binary-coercible | Version the document, upgrade on read |
| Validate a constraint online | No true equivalent (`WITH NOCHECK` leaves it untrusted) | `NOT VALID` then `VALIDATE CONSTRAINT` | Application or stored-procedure checks only |
| Online index build | `ONLINE = ON`, `RESUMABLE = ON` | `CREATE INDEX CONCURRENTLY`, `REINDEX CONCURRENTLY` | Indexing policy changes run as a background transformation; check the current docs for its progress and RU impact |
| DDL in transactions | Mostly yes | Yes, except `CONCURRENTLY` operations and a few others | Not applicable |
| Sync for shadow copies | Triggers, change tracking, CDC | Triggers, logical replication | Change feed (latest version, or all versions and deletes) |
| Reclaim space after drop | Online resumable rebuild | `REPACK (CONCURRENTLY)` in 19, `pg_repack`, or `VACUUM FULL` offline | Automatic |
| Backfill cost driver | Log rate governance, replica lag | Dead tuples, WAL volume, replica lag | RU/s; use low priority |

The three engines fail in different places. **Azure SQL** forgives most additive DDL and punishes waiting: its sharpest edges are the lock queue and the log rate. **PostgreSQL** gives you the best online constraint tooling of the three (`NOT VALID` and `VALIDATE`), but its `ALTER COLUMN TYPE` is the most dangerous common statement in either relational engine, and every backfill has an MVCC bloat bill. **Cosmos DB** has no locks to queue on, so the schema change moves entirely into the application: versioned reads, idempotent upgrades and an RU budget. In all three, the deploy order and the compatibility matrix are the same.

## Scripts and Azure tuning

### 1. T-SQL: classify a migration before it runs

A rough pipeline gate. It doesn't parse SQL; it flags patterns that need a human.

```sql
-- Run against the generated migration script loaded into a table, one statement per row
SELECT StatementNo, LEFT(StatementText, 120) AS Preview,
  CASE
    WHEN StatementText LIKE '%ALTER COLUMN%' THEN 'REVIEW: possible size-of-data change'
    WHEN StatementText LIKE '%CREATE%INDEX%' AND StatementText NOT LIKE '%ONLINE = ON%' THEN 'BLOCK: offline index build'
    WHEN StatementText LIKE '%DROP INDEX%' THEN 'REVIEW: Sch-M, and is it recreated online?'
    WHEN StatementText LIKE '%WITH CHECK ADD%' THEN 'REVIEW: constraint validation scan'
    WHEN StatementText LIKE '%sp_rename%' THEN 'REVIEW: breaks callers, needs expand and contract'
    WHEN StatementText LIKE '%DROP COLUMN%' THEN 'REVIEW: is this a contract step after a soak?'
    ELSE 'OK'
  END AS Verdict
FROM dbo.MigrationStatements
ORDER BY StatementNo;
```

### 2. T-SQL: find the head blocker in seconds

What Rukmini needed at 14:09: the chain, not the victims.

```sql
WITH chain AS (
  SELECT r.session_id, r.blocking_session_id, r.wait_type, r.wait_time,
         r.command, t.text AS sql_text
  FROM sys.dm_exec_requests AS r
  CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) AS t
  WHERE r.blocking_session_id <> 0
)
SELECT c.session_id, c.blocking_session_id, c.wait_type, c.wait_time / 1000 AS wait_s,
       c.command, LEFT(c.sql_text, 100) AS waiting_sql,
       (SELECT COUNT(*) FROM chain x WHERE x.blocking_session_id = c.session_id) AS sessions_behind_me
FROM chain AS c
ORDER BY sessions_behind_me DESC;
-- The row with the most sessions behind it and a LCK_M_SCH_M wait is your waiting DDL.
```

### 3. T-SQL: a throttled, resumable backfill

```sql
CREATE TABLE dbo.BackfillCheckpoint (
  JobName sysname PRIMARY KEY, LastKey bigint NOT NULL, UpdatedAtUtc datetime2 NOT NULL);

CREATE OR ALTER PROCEDURE dbo.Backfill_UnitPriceUsd
  @BatchSize int = 10000, @MaxLogPct decimal(5,2) = 60
AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @from bigint, @to bigint, @max bigint, @delayMs int = 200, @log decimal(5,2);
  SELECT @max = MAX(OrderLineId) FROM dbo.OrderLines;
  SELECT @from = ISNULL((SELECT LastKey FROM dbo.BackfillCheckpoint WHERE JobName = 'UnitPriceUsd'), 0);

  WHILE @from < @max
  BEGIN
    SET @to = @from + @BatchSize;
    UPDATE dbo.OrderLines
       SET UnitPriceUsd = CAST(Price AS decimal(19,4))
     WHERE OrderLineId > @from AND OrderLineId <= @to
       AND UnitPriceUsd IS NULL;

    MERGE dbo.BackfillCheckpoint AS c
    USING (SELECT 'UnitPriceUsd' AS JobName) AS s ON c.JobName = s.JobName
    WHEN MATCHED THEN UPDATE SET LastKey = @to, UpdatedAtUtc = SYSUTCDATETIME()
    WHEN NOT MATCHED THEN INSERT VALUES ('UnitPriceUsd', @to, SYSUTCDATETIME());
    SET @from = @to;

    -- adaptive brake on log write pressure
    SELECT TOP (1) @log = avg_log_write_percent FROM sys.dm_db_resource_stats ORDER BY end_time DESC;
    SET @delayMs = CASE WHEN @log > @MaxLogPct THEN IIF(@delayMs * 2 > 10000, 10000, @delayMs * 2)
                        ELSE IIF(@delayMs / 2 < 50, 50, @delayMs / 2) END;
    DECLARE @d datetime = DATEADD(millisecond, @delayMs, 0);
    WAITFOR DELAY @d;
  END
END;
```

In production ShopScale runs the loop from an external job (so it can also read geo-lag and checkout latency), but the shape is the same: keyset range, idempotent predicate, checkpoint, brake.

### 4. T-SQL: online, resumable, polite index work

```sql
SET LOCK_TIMEOUT 3000;

CREATE INDEX IX_OrderLineFulfilment_Warehouse_Shipped
ON dbo.OrderLineFulfilment (WarehouseId, ShippedAtUtc)
WITH (ONLINE = ON, RESUMABLE = ON, MAX_DURATION = 60 MINUTES);

SELECT name, state_desc, percent_complete, last_pause_time
FROM sys.index_resumable_operations;

ALTER INDEX PK_OrderLines ON dbo.OrderLines
REBUILD WITH (ONLINE = ON (WAIT_AT_LOW_PRIORITY (MAX_DURATION = 5 MINUTES, ABORT_AFTER_WAIT = SELF)));
```

### 5. PostgreSQL: lock-timeout DDL with retries, and the two-step constraint

```sql
-- run by the migration runner, outside any explicit transaction
SET lock_timeout = '3s';
SET statement_timeout = '30s';

ALTER TABLE ledger.entries ADD COLUMN unit_amount_usd numeric(19,4);           -- metadata-only
ALTER TABLE ledger.entries
  ADD CONSTRAINT entries_unit_amount_nn CHECK (unit_amount_usd IS NOT NULL) NOT VALID;

-- after the backfill: scan without blocking reads or writes
SET statement_timeout = 0;
ALTER TABLE ledger.entries VALIDATE CONSTRAINT entries_unit_amount_nn;
ALTER TABLE ledger.entries ALTER COLUMN unit_amount_usd SET NOT NULL;           -- trusts the valid check
ALTER TABLE ledger.entries DROP CONSTRAINT entries_unit_amount_nn;
```

The retry belongs in the runner: on SQLSTATE `55P03` (lock not available), sleep with jitter and try again, up to a limit.

### 6. PL/pgSQL: a batched backfill that commits as it goes

Procedures (not functions) can `COMMIT` between batches when called with `CALL` outside an explicit transaction block.

```sql
CREATE OR REPLACE PROCEDURE ledger.backfill_unit_amount(batch_size int DEFAULT 5000)
LANGUAGE plpgsql AS $$
DECLARE
  last_id bigint := COALESCE((SELECT last_key FROM ops.backfill_checkpoint WHERE job = 'unit_amount'), 0);
  max_id  bigint := (SELECT max(entry_id) FROM ledger.entries);
BEGIN
  WHILE last_id < max_id LOOP
    UPDATE ledger.entries
       SET unit_amount_usd = amount_usd
     WHERE entry_id > last_id AND entry_id <= last_id + batch_size
       AND unit_amount_usd IS NULL;
    last_id := last_id + batch_size;
    INSERT INTO ops.backfill_checkpoint (job, last_key) VALUES ('unit_amount', last_id)
      ON CONFLICT (job) DO UPDATE SET last_key = EXCLUDED.last_key;
    COMMIT;                          -- release locks, let autovacuum and replicas keep up
    PERFORM pg_sleep(0.2);
  END LOOP;
END $$;

CALL ledger.backfill_unit_amount();
```

Watch the bloat while it runs:

```sql
SELECT relname, n_live_tup, n_dead_tup, n_tup_hot_upd, last_autovacuum
FROM pg_stat_user_tables WHERE relname = 'entries';
```

### 7. PostgreSQL: `CREATE INDEX CONCURRENTLY` with a clean-up path

```sql
SET lock_timeout = '3s';
DROP INDEX CONCURRENTLY IF EXISTS events.ix_page_views_tenant_ts;   -- remove any invalid leftover
CREATE INDEX CONCURRENTLY ix_page_views_tenant_ts
  ON events.page_views_2026_08 (tenant_id, viewed_at);              -- one partition at a time

SELECT phase, blocks_done, blocks_total, tuples_done, tuples_total
FROM pg_stat_progress_create_index;
```

Before starting, check for the long transactions that will stall it:

```sql
SELECT pid, state, now() - xact_start AS xact_age, left(query, 80) AS query
FROM pg_stat_activity
WHERE xact_start < now() - interval '5 minutes'
ORDER BY xact_start;
```

### 8. Flyway and Liquibase: non-transactional steps

Both tools wrap each migration in a transaction by default, which breaks `CONCURRENTLY`.

```sql
--liquibase formatted sql
--changeset shopscale:042-add-index-concurrently runInTransaction:false
SET lock_timeout = '3s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS ix_entries_batch ON ledger.entries (settlement_batch_id);
--rollback DROP INDEX CONCURRENTLY IF EXISTS ledger.ix_entries_batch;
```

For Flyway, a per-script configuration file next to `V42__add_index_concurrently.sql` sets `executeInTransaction=false` (shape only — check the current Flyway docs for your edition and version). In both tools, keep expand and contract in **different** versioned migrations that ship in different releases, and never edit a migration that has already run anywhere.

### 9. EF Core 10: safe migrations

EF Core 10 no longer spans **all** pending migrations with a single transaction, reverting the EF Core 9 behaviour. That's good for zero-downtime work (one slow migration no longer holds locks for every other one), but it means a failure part-way through a batch leaves earlier migrations applied. Design each migration to be safe on its own, and check the current docs for exactly how each migration is wrapped.

```csharp
public partial class Expand_UnitPriceUsd : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("SET LOCK_TIMEOUT 3000;");
        migrationBuilder.AddColumn<decimal>(
            name: "UnitPriceUsd", schema: "dbo", table: "OrderLines",
            type: "decimal(19,4)", nullable: true);           // expand only: nullable, no default
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(name: "UnitPriceUsd", schema: "dbo", table: "OrderLines");
    }
}

// PostgreSQL index for the ledger, outside the migration transaction
migrationBuilder.Sql(
    "CREATE INDEX CONCURRENTLY IF NOT EXISTS ix_entries_batch ON ledger.entries (settlement_batch_id);",
    suppressTransaction: true);
```

Pipeline rules ShopScale adopted:

- Generate a script with `dotnet ef migrations script --idempotent` or build a bundle with `dotnet ef migrations bundle`, review the **SQL**, not the C#, and run it as its own pipeline stage.
- Never call `Database.Migrate()` at application start-up.
- Watch for **renames that EF reads as drop-and-add**: if a property rename isn't detected, the scaffolded migration drops the column and its data. EF warns about possible data loss; treat that warning as a build failure.
- EF Core 10's native `json` column support converts existing `nvarchar` JSON columns to `json` in the **next** migration when you target Azure SQL or compatibility level 170, unless you opt out. That's a type change on a possibly large table; review it like any other.

### 10. C#: versioned Cosmos DB documents and a low-priority backfill

```csharp
// shape only: property names and serializer settings must match your container's documents
public sealed record CartLine(string sku, int quantity, decimal? price, decimal? unitPriceUsd, string? currency);
public sealed record Cart(string id, string tenantId, string userId, int? schemaVersion,
                          List<CartLine> lines, [property: JsonProperty("_etag")] string? ETag);

static Cart Upgrade(Cart c) => (c.schemaVersion ?? 1) >= 2 ? c : c with
{
    schemaVersion = 2,
    lines = c.lines.Select(l => l with { unitPriceUsd = l.unitPriceUsd ?? l.price, price = null, currency = "USD" }).ToList()
};

// change feed processor handler: upgrade the long tail without trampling user writes
async Task HandleChangesAsync(IReadOnlyCollection<Cart> changes, CancellationToken ct)
{
    foreach (var doc in changes.Where(d => (d.schemaVersion ?? 1) < 2))
    {
        var pk = new PartitionKeyBuilder().Add(doc.tenantId).Add(doc.userId).Build();   // hierarchical key
        try
        {
            await carts.ReplaceItemAsync(Upgrade(doc), doc.id, pk, new ItemRequestOptions
            {
                IfMatchEtag = doc.ETag,
                PriorityLevel = PriorityLevel.Low     // priority-based execution, provisioned throughput only
            }, ct);
        }
        catch (CosmosException ex) when (ex.StatusCode == HttpStatusCode.PreconditionFailed)
        {
            // a user changed the cart since we read it; app N already wrote it as version 2
        }
    }
}
```

### 11. KQL and az CLI: see blocking and log pressure

With Azure SQL diagnostic settings sending the blocking and resource categories to Log Analytics (shape only — check the current docs for category and column names on your configuration):

```kusto
AzureDiagnostics
| where ResourceProvider == "MICROSOFT.SQL" and Category == "Blocks"
| where TimeGenerated > ago(1d)
| summarize blocked_events = count(), max_wait_ms = max(todouble(duration_d) / 1000)
    by bin(TimeGenerated, 1m), lock_mode_s
| order by TimeGenerated desc
```

```bash
# log write and CPU percentage for the orders database, 1-minute grain
az monitor metrics list \
  --resource "$(az sql db show -g rg-shopscale-data -s sql-shopscale -n orders --query id -o tsv)" \
  --metrics log_write_percent cpu_percent --interval PT1M --aggregation Maximum -o table

# confirm the service objective before sizing the backfill
az sql db show -g rg-shopscale-data -s sql-shopscale -n orders --query "{sku:sku.name, tier:sku.tier}"
```

```sql
SELECT name, is_accelerated_database_recovery_on, is_read_committed_snapshot_on, is_optimized_locking_on
FROM sys.databases WHERE name = DB_NAME();
```

### Production checklist

- [ ] Every DDL session sets a lock timeout (`SET LOCK_TIMEOUT` or `lock_timeout`) and the runner retries with jitter.
- [ ] Each statement is classified: metadata-only, scan, or rewrite. Scans and rewrites on large or hot tables are rejected in favour of expand and contract.
- [ ] Index builds are `ONLINE = ON` (and `RESUMABLE = ON` for big ones) in Azure SQL, `CONCURRENTLY` in PostgreSQL.
- [ ] A nightly check alerts on invalid PostgreSQL indexes and paused resumable operations older than a day.
- [ ] Every change has a written compatibility matrix for schema versions against app versions N-1, N and N+1.
- [ ] Expand, dual-write, backfill, read switch, stop-old and contract are separate, independently reversible steps.
- [ ] The backfill starts only when zero app N-1 instances remain, and ends with a verify-and-repair pass.
- [ ] Backfills are keyset-batched, idempotent, checkpointed, and throttled on log rate, replica lag and user latency.
- [ ] Contract waits for a soak that includes a peak, and a restore timestamp is recorded before it runs.
- [ ] Migrations run as a pipeline stage, never at application start-up.
- [ ] EF Core migrations are reviewed as SQL; data-loss warnings fail the build; JSON column type changes are reviewed.
- [ ] Cosmos DB documents carry `schemaVersion`; readers accept every live version; backfills use ETags and low priority.
- [ ] ADR status is known for every SQL Server database you might need to kill a long change on.
- [ ] Before any `DROP`, Query Store or `pg_stat_statements` is searched for queries still touching the old column.

## War stories

> **War story:** *The index that cost twice and helped never.* A team ran `CREATE INDEX CONCURRENTLY` on a busy PostgreSQL table from a deploy job with a five-minute timeout. The job was killed at minute five; the build was cancelled and left an invalid index. The next deploy's `IF NOT EXISTS` saw the name and skipped it. For four months every insert maintained an index the planner refused to use, and the slow query it was meant to fix stayed slow. **Lesson:** `IF NOT EXISTS` checks the name, not `indisvalid`. Drop invalid leftovers first, and alert on them nightly.

> **War story:** *The column nobody's app used.* A team ran a textbook expand and contract to rename a column, soaked for a week, and dropped the old one on a Monday. On Tuesday morning the finance data warehouse load failed: a nightly ETL job, owned by another department, selected the old column by name. It wasn't in any application repository. **Lesson:** before a contract, search the database's own query history (Query Store in SQL Server and Azure SQL, `pg_stat_statements` in PostgreSQL) for every statement that touches the old object, across at least one full monthly cycle. The database knows its callers better than your repositories do.

> **War story:** *The backfill that moved the RPO.* An unthrottled backfill on a geo-replicated Azure SQL database wrote log faster than the secondary could replay it. Lag reached tens of minutes, and nobody noticed until a regional incident drill showed that a failover at that moment would have lost every order from the last half hour. **Lesson:** a backfill is a load test on your replication. Put replica lag in the throttle, not just CPU and log percentage, and see [RPO and RTO](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything) for why that number is a contract.

## Interview corner

**Q1. An `ALTER TABLE ADD COLUMN` that should take milliseconds froze a production table for five minutes. What happened?**

The change was metadata-only, but it still needed the table's strongest lock, Sch-M in SQL Server or ACCESS EXCLUSIVE in PostgreSQL. A long-running query held a compatible-with-reads but incompatible-with-DDL lock (Sch-S, or ACCESS SHARE), so the `ALTER` waited, and every new query queued behind the waiting `ALTER` because it couldn't jump the queue. The fix is a lock timeout on the DDL session (`SET LOCK_TIMEOUT`, `lock_timeout`) with retries, `WAIT_AT_LOW_PRIORITY` where supported, and finding the long transaction. More scenarios like this are in [Tier 3](#db-interview-tier3).

**Q2. Walk me through renaming a column on a 2-billion-row table with zero downtime.**

Expand: add the new column nullable, metadata-only, with a lock timeout. Dual-write: ship app N writing both, reading the old. Backfill: only after zero N-1 instances, keyset batches, idempotent, checkpointed, throttled on log rate, replica lag and user latency; then verify and repair. Switch reads with a flag, gradually. Relax the old column to nullable, then ship app N+1 that stops writing it. Make the new column `NOT NULL` online (or with `NOT VALID` and `VALIDATE` in PostgreSQL). Soak through a peak. Contract: drop the old column and reclaim space with an online resumable rebuild. Every step before contract is reversible.

**Q3. What can go wrong with `CREATE INDEX CONCURRENTLY`?**

It waits for old transactions, so an idle-in-transaction session stalls it. It can't run inside a transaction block, so migration tools must be told. If it fails (cancel, deadlock, duplicate in a unique build), it leaves an invalid index that's maintained on every write but never used, and `IF NOT EXISTS` won't rebuild it. For a unique build, uniqueness is enforced on other transactions from the second scan, so inserts can fail before the build succeeds. On partitioned tables, build per partition and attach.

**Q4. How do you evolve a schema in Cosmos DB, where there's no `ALTER`?**

Version every document with a `schemaVersion`. Readers accept every live version and upgrade in memory; writers always write the newest. For the long tail, a change feed processor from the beginning replaces old-version items with an `If-Match` ETag so a concurrent user write wins, using low-priority requests to protect user traffic. If the partition key itself must change, evaluate the GA change partition key feature against a container-to-container copy (with all versions and deletes mode if deletes matter).

The backfill race, lock-queue forensics and a full 2-billion-row split are interview scenarios in [Tier 3](#db-interview-tier3); lock modes and isolation basics are in [Tier 1](#db-interview-tier1).

## Key takeaways

1. **Two questions for every DDL:** what lock does it need, and does it touch every row while holding it?
2. **Metadata-only is about work, not locks.** Every DDL session gets a lock timeout and a retry loop.
3. **Expand, dual-write, backfill, contract.** Separate releases, each reversible except the last, and every schema version works with app versions N and N-1.
4. **Backfills are keyset-batched, idempotent, checkpointed and throttled** on log rate, replica lag and user latency, and they start only when every writer dual-writes.
5. **Online index builds by default:** `ONLINE = ON` and `RESUMABLE = ON` in Azure SQL, `CONCURRENTLY` in PostgreSQL, with monitoring for invalid or paused leftovers.
6. **EF Core 10 no longer wraps all pending migrations in one transaction.** Review the SQL, run migrations as a pipeline stage, and design each migration to be safe alone.
7. **Cosmos DB has a schema; it lives in your code.** Version documents, upgrade lazily, backfill with the change feed at low priority.

## Sources

- Microsoft Learn: [ALTER TABLE (Transact-SQL)](https://learn.microsoft.com/sql/t-sql/statements/alter-table-transact-sql), including online `ALTER COLUMN` and `WAIT_AT_LOW_PRIORITY`
- Microsoft Learn: [Transaction locking and row versioning guide](https://learn.microsoft.com/sql/relational-databases/sql-server-transaction-locking-and-row-versioning-guide)
- Microsoft Learn: [Perform index operations online](https://learn.microsoft.com/sql/relational-databases/indexes/perform-index-operations-online) and [Guidelines for online index operations](https://learn.microsoft.com/sql/relational-databases/indexes/guidelines-for-online-index-operations), including resumable operations
- Microsoft Learn: [Accelerated database recovery](https://learn.microsoft.com/sql/relational-databases/accelerated-database-recovery-concepts)
- Microsoft Learn: [Optimized locking](https://learn.microsoft.com/sql/relational-databases/performance/optimized-locking)
- Microsoft Learn: [Resource limits and log rate governance in Azure SQL Database](https://learn.microsoft.com/azure/azure-sql/database/resource-limits-logical-server)
- Microsoft Learn: [What's new in EF Core 10](https://learn.microsoft.com/ef/core/what-is-new/ef-core-10.0/whatsnew) and [Applying migrations](https://learn.microsoft.com/ef/core/managing-schemas/migrations/applying)
- PostgreSQL documentation: [ALTER TABLE](https://www.postgresql.org/docs/current/sql-altertable.html), [Explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html) and [CREATE INDEX, building indexes concurrently](https://www.postgresql.org/docs/current/sql-createindex.html#SQL-CREATEINDEX-CONCURRENTLY)
- PostgreSQL: [PostgreSQL 19 released](https://www.postgresql.org/about/news/postgresql-19-released-3449/) (REPACK CONCURRENTLY)
- Microsoft Learn: [Azure Cosmos DB change feed](https://learn.microsoft.com/azure/cosmos-db/change-feed), [Priority-based execution](https://learn.microsoft.com/azure/cosmos-db/priority-based-execution) and [Partitioning overview](https://learn.microsoft.com/azure/cosmos-db/partitioning-overview)
- Azure Cosmos DB blog: [Change partition keys is now generally available](https://devblogs.microsoft.com/cosmosdb/change-partition-keys-in-azure-cosmos-db-is-now-generally-available/) and [All versions and deletes change feed mode GA](https://devblogs.microsoft.com/cosmosdb/azure-cosmos-db-all-versions-and-deletes-change-feed-mode-is-now-generally-available/)
- Liquibase documentation: changeset attributes including `runInTransaction`; Flyway documentation: script configuration files
- Martin Fowler and Danilo Sato: "Parallel Change" (the expand and contract pattern), martinfowler.com
- Pramod Sadalage and Scott Ambler, *Refactoring Databases: Evolutionary Database Design* (Addison-Wesley)
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly), chapter 4 on schema evolution and compatibility
- Alex Petrov, *Database Internals* (O'Reilly)
- Brent Ozar and Erik Darling, blog posts on blocking chains, schema locks and online index operations (general reference)
