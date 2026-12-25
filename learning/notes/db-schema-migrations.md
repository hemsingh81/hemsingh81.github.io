---
title: Chapter 9 · Zero-downtime schema changes with expand and contract
track: Databases in Depth
date: 2026-12-02
summary: Why one ALTER TABLE stopped ShopScale's checkout writes for 12 minutes. Which table changes are quick and which rewrite the whole table in SQL Server and PostgreSQL. How schema locks queue. How to rename a column and split a 2-billion-row table safely with expand, dual-write, backfill and contract. Also covers online and resumable index builds, CREATE INDEX CONCURRENTLY, shadow tables, Flyway, Liquibase, EF Core 10 migrations, versioned Cosmos DB documents and feature-flagged deploy order.
---

"Migration 20260804_TidyCustomerEmail: running." It is one line in the deploy channel, and nobody looks up from lunch. After this chapter, you can say before a release which lock a change needs and how many rows it touches. And you can change a table of two billion rows while people keep shopping.

## Learning objectives

After reading this page, you'll be able to:

- Ask what lock a change needs and how many rows it touches
- Set a lock timeout with retries
- Use expand and contract in separate releases
- Backfill old data safely in batches
- Build indexes online

## In short

A schema change (a change to the shape of a table) is not dangerous because it is big. It is dangerous because of **two things you cannot see in the migration file** (the script that changes the database):

1. **The lock it needs.** A lock means "I am using this. Others must wait." Almost every `ALTER TABLE` needs the strongest table lock the engine (the database software) has.
   - In SQL Server and Azure SQL, this is a **schema modification (Sch-M)** lock.
   - In PostgreSQL, it is an **ACCESS EXCLUSIVE** lock.
   - The change may take only 5 milliseconds. But the request for the lock **joins a queue** (a waiting line).
   - If a long query is already reading the table, the `ALTER` waits behind it. Then every new query waits behind the `ALTER`.
   - So a 5 ms change becomes a full outage (the system is down).
2. **The work it does while holding the lock.** Some changes only edit the catalogue (the database's description of its tables). This is called **metadata-only**. Others touch every row. SQL Server calls this **size-of-data**. PostgreSQL calls it a **table rewrite** or **full scan**. On a 2-billion-row table, "every row" takes hours.

The fix is a way of working, not a tool. You never change a schema in one step. You change it in four:

1. **Expand.** Add the new thing (column, table, index) next to the old one. Use only metadata-only or online operations (ones that let others keep working). Set a short lock timeout (a limit on waiting) and retry.
2. **Dual-write.** Release application code that writes to both the old and new shapes. Put it behind a feature flag (an on/off switch).
3. **Backfill.** Copy old rows into the new shape in small batches (groups). Control the speed. Make the job able to stop and continue. Then **verify** (check) the data.
4. **Contract.** Move reads to the new shape. Stop writing the old one. Wait. Only then delete the old one.

You can release each step on its own, and undo each step on its own. **Every schema version works with both the current and the previous version of the application.** For example, an old app instance that knows only `Price` still finds a column `Price` the day after the change. That is the main idea. The rest of this chapter explains the database details that make it safe.

Key facts to remember:

- **SQL Server and Azure SQL:**
  - Adding a nullable column (it can be empty) is metadata-only.
  - Adding a `NOT NULL` column with a runtime-constant default (one fixed value) is also metadata-only.
  - Changing a column's type, or making it `NOT NULL`, usually is not.
  - `ONLINE = ON` and **resumable** (can pause and continue) index operations keep tables writable during index builds.
  - `WAIT_AT_LOW_PRIORITY` and `SET LOCK_TIMEOUT` stop the lock request from blocking everyone.
- **PostgreSQL:**
  - Since version 11, `ADD COLUMN` with a non-volatile default (a value that does not change per row) is metadata-only.
  - `ALTER COLUMN ... TYPE` usually rewrites the table under ACCESS EXCLUSIVE.
  - `CREATE INDEX CONCURRENTLY` does not block writes. But it can fail and leave an **invalid index** (a broken one) behind.
  - You must use `SET lock_timeout` for every DDL session. DDL means commands that change structure.
  - PostgreSQL 19 adds `REPACK (CONCURRENTLY)`. It rebuilds tables without a long exclusive lock.
- **EF Core 10** (the LTS, or long-term support, release) **no longer puts all pending migrations in one transaction**. This reverses the EF Core 9 behaviour. Plan each migration so it is safe on its own.
- **Cosmos DB** has no `ALTER`, but it still has a schema. You give documents a version number. You upgrade them when they are read. You backfill with the **change feed** (a list of changed documents) at low priority.

> 🔗 **Deep dive:** This chapter expects you to know two things. First, how locks are taken and queued ([Chapter 4](#db-concurrency)). Second, how PostgreSQL MVCC (keeping several row versions) turns every `UPDATE` into a new row version ([Chapter 5](#db-postgres-mvcc)). The release side of zero downtime is in the Services track. See [The database: where zero downtime goes to die](#services-deployments/h-the-database-where-zero-downtime-goes-to-die) and [Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code). Here you go one level deeper, inside the database engine.

## Words you need

| Word | Simple meaning |
|---|---|
| Schema | The shape of the database: tables, columns, indexes |
| Migration | A script that changes the schema |
| DDL | Commands that change structure, like `ALTER TABLE` |
| DML | Commands that change data, like `INSERT` and `UPDATE` |
| Lock | "I am using this. Others must wait." |
| Sch-M / ACCESS EXCLUSIVE | The strongest table lock. Nobody else can use the table. |
| Lock timeout | The longest time you will wait for a lock before giving up |
| Metadata-only | Only the table's description changes. No rows are touched. |
| Online | The table stays usable while the work runs |
| Backfill | Copying old data into a new column or table |
| Dual-write | The app writes to both the old and new place |
| Idempotent | Safe to run again. The result is the same. |
| Feature flag | A switch that turns code behaviour on or off without a new release |
| Rollback | Undoing a change |
| Replica | A second copy of the database |

## The production database crisis

Nothing special is planned for this Tuesday, and the graphs of the database look calm. That is the strange part.

### Month 8, Tuesday 14:05: a one-line migration

At 14:06 on a quiet Tuesday, Kiran is eating a sandwich. Her phone alerts her: checkout error rate 38%. She opens the dashboard.

CPU is 12%. Log write is 4%. Data IO (disk reading and writing) is almost flat.

The database looks idle. In the deploy channel, the pipeline (the automatic release system) posted one line a minute earlier: "Migration 20260804_TidyCustomerEmail: running". Nobody has connected the two yet.

ShopScale's checkout database is now an Azure SQL Database on the vCore model. `dbo.Orders` holds about **400 million rows**. `dbo.OrderLines` holds about **2 billion**.

The fraud team wants every order to have a customer email. Then they can match orders across merchants (sellers). The column `dbo.Orders.CustomerEmail` already exists, but it is `nvarchar(256) NULL`.

A developer on the fraud team cleans it up in an EF Core migration:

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

It looks harmless: a longer column and no nulls (empty values). It passed review. It ran in 0.4 seconds on the 50,000-row test database. The pipeline ran it on production (the live system) at 14:05 on a Tuesday. ShopScale releases during working hours, so people are awake if something breaks.

The generated SQL did three things. `CustomerEmail` is part of an index. So EF Core removed the index, changed the column and built the index again:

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
    14.06 : Checkout error rate alert pages Kiran
    14.09 : 1,800 blocked sessions, connection pools exhausted in 40 pods
  section Working
    14.10 : Kiran kills the finance report, the head blocker she can see
          : The migration gets Sch-M and starts the UPDATE on 400 million rows
    14.14 : Rahul joins and finds the UPDATE has touched 9 percent of rows
  section Recovery
    14.17 : Rahul kills the migration session
          : Accelerated database recovery rolls back almost instantly
          : Writes resume, the queue drains in 40 seconds
```

*The outage lasted twelve minutes, and the migration did not even finish. The first five minutes were spent waiting for a lock. The next seven were spent on work that would have taken over an hour.*

These are two different lessons, so look at each part on its own:

- **14:05 to 14:10, the lock queue.**
  - The `DROP INDEX` needed a Sch-M lock.
  - A finance report was already running. It was a 20-minute `SELECT` on `dbo.Orders`. Someone had run it every Tuesday on the primary (main) server for months.
  - It held a **schema stability (Sch-S)** lock (a light lock that says "do not change the table's shape") while it ran.
  - Sch-M conflicts with everything, including Sch-S. So the migration waited.
  - SQL Server mostly gives locks in the order they were requested. So every checkout `INSERT` and order-history `SELECT` after 14:05 queued **behind the waiting Sch-M**.
  - Nothing was using the table heavily. One waiting lock request stopped it.
- **14:10 to 14:17, the size-of-data work.**
  - After the report was stopped, the migration got its lock. It started the `UPDATE` and the `ALTER COLUMN`.
  - EF Core ran the whole migration in one transaction (all steps succeed or fail together). So the Sch-M lock from `DROP INDEX` was held until the very end.
  - Making a column `NOT NULL` means checking every row. Filling the nulls means writing many of them.
  - Azure SQL limits how fast the transaction log (the record of changes) can be written. This is log rate governance.
  - On 400 million rows, that is well over an hour of work **under Sch-M**.

> **Aha!** RCSI (read committed snapshot: readers see the last saved copy) is on by default in Azure SQL Database. Optimized locking (holding fewer locks) is always on there. Both remove most *row* blocking between readers and writers. Neither affects *schema* locks. Every query takes a Sch-S lock on the table it reads, even a read-committed-snapshot `SELECT`. And Sch-S still conflicts with Sch-M.

### Why killing it was fast

Rahul stopped the migration at 14:17. He knew one thing that saved ShopScale another hour. **Accelerated database recovery (ADR)** is on in Azure SQL Database. ADR is a feature that makes undo very fast.
- Without ADR, undoing changes to 36 million rows means reversing each one from the log. That takes about as long as making them.
- With ADR, the engine keeps old row versions in a permanent store. So the rollback is almost instant.
- Writes started again within seconds.

> **Watch out!** On SQL Server, ADR is opt-in (you must turn it on). Without it, stopping a long DDL or `UPDATE` can start a rollback. That rollback can run as long as the work did, and block just as much. Check `sys.databases.is_accelerated_database_recovery_on` *before* you need it.

### The incident review

Vikram asked what every CTO asks: "Who ran a migration in the middle of the day?" Kiran ran the blameless review (find the cause, do not blame people). She answered correctly: the pipeline did, exactly as it was designed to.

The developer made a reasonable change. EF Core generated a correct script. The review checklist did not ask "what lock does this take, and for how long?".

The test database had 50,000 rows. **The system allowed it.**

The review found five gaps:

| # | Gap | Fix this chapter delivers |
|---|---|---|
| 1 | Nobody could tell a metadata-only change from a size-of-data one by reading the migration | A table that sorts DDL types for both engines, and a pipeline check that marks risky commands |
| 2 | DDL sessions had no lock timeout, so a waiting `ALTER` blocked others | `SET LOCK_TIMEOUT` and `WAIT_AT_LOW_PRIORITY` in SQL Server, `lock_timeout` in PostgreSQL, with retries |
| 3 | Large tables were changed directly | The four-step expand and contract method |
| 4 | Index changes were offline (they blocked writes) | `ONLINE = ON`, `RESUMABLE = ON`, `CREATE INDEX CONCURRENTLY` |
| 5 | The application and the schema were released together in one step | Feature flags and a clear release order. Every schema works with app versions N (new) and N-1 (previous) |

Two big changes were already planned for month 8. Now they looked very scary:

- **Rename** `dbo.OrderLines.Price` (type `money`) to `UnitPriceUsd` (type `decimal(19,4)`). The payments team found small rounding differences between `money` maths and the ledger (account book) in PostgreSQL.
- **Split** `dbo.OrderLines` vertically (by columns). Move the fulfilment columns (packing and delivery data) into a new table, `dbo.OrderLineFulfilment`. These are the warehouse, pick and ship times, and a 500-character gift message. They make every order line row about three times wider than checkout needs.

Both are on a 2-billion-row table. Both must have zero downtime. That is the rest of this chapter.

```mermaid
pie title Where the 12 minutes went
  "Waiting for Sch-M behind the finance report" : 5
  "Size-of-data work under Sch-M" : 7
  "Rollback after the kill, with ADR" : 0.5
```

*Most of the outage was waiting, not working. With a lock timeout, the first five minutes would have been only one failed release and a retry.*

## Storage engine and core mechanics

The lock comes first, because it did the first damage at 14:05. The safe way to change a big table, expand and contract, comes after it.

> [!IMPORTANT]
> Give every schema change a lock timeout. A short change that waits can block everyone behind it.

### Two questions for every DDL statement

**In plain English:** every schema change has two costs. One is the work it does on the data. The other is the lock it needs. A small job can still cause a big outage if the lock is hard to get.

Think of a table as a library shelf.
- Some changes only edit the **catalogue card** at the front desk. For example, "this shelf now has an empty section called *Notes*". That takes a second, however big the shelf is.
- Other changes mean **touching every book** on the shelf. For example, giving each a new cover. That takes longer for a longer shelf.

Both kinds need the librarian to **close the shelf** while the card is changed. Then nobody borrows a book using the old card. Closing is quick, unless somebody is already standing there reading. Then the librarian waits with a "closing" sign. Everyone who arrives after the sign goes up must wait too.

So for every DDL command you ask:

1. **What lock does it need? Can something already running block that lock?**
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

*Even the safe path needs a lock timeout. The lock queue can catch metadata-only changes too.*

**A worked example: four ShopScale changes and the two questions.**

| Change | Q1: lock, and can it be blocked? | Q2: touches every row? | Verdict |
|---|---|---|---|
| Add `dbo.Orders.FraudScore decimal(5,2) NULL` | Sch-M, briefly; yes, by any long query | No | Safe with a lock timeout |
| Widen `CustomerEmail` from `nvarchar(256)` to `nvarchar(320)`, nothing else | Sch-M, briefly; yes | No, unless an index on it must be rebuilt | Safe with a lock timeout, if no index needs rebuilding |
| Make `CustomerEmail` `NOT NULL` | Sch-M; yes | Yes, every row is checked | Expand and contract |
| Change `OrderLines.Price` from `money` to `decimal(19,4)` | Sch-M; yes | Yes, every row is rewritten | Expand and contract |

The 14:05 migration put rows two and three, plus an index removal, into one transaction. The harmless part hid the dangerous part.

> **Boundary check** (where this stops being enough): the two questions tell you what the *engine* will do. They do not tell you about your *callers* (code that uses the table). A rename is a "safe" catalogue edit. But it breaks every query that uses the old name. So it needs expand and contract for a different reason.

**Edge cases and exceptions:**

- **"Metadata-only" can silently become "rebuild".** A column may be part of an index or a computed column. It may also be used by a schema-bound view (a view tied to the table). Widening it can force those to be removed and rebuilt. EF Core did this at 14:05. Read the generated SQL, not the C#.
- **Compression and special column types have different rules.** Compressed tables, sparse columns and columnstore have their own exceptions. Always "check the current docs" for them.

### The lock queue, step by step

**In plain English:** a waiting request for the strongest lock blocks everybody who arrives after it, even readers. The DDL has not started yet, but the table is already stuck.

**The everyday analogy:** a railway level crossing. A long goods train (the finance report) is passing. A road crew (the migration) wants to close the road completely, and waits at the barrier. Every car that arrives later (checkout) waits behind the crew. Cars and trains normally share the crossing all day. The waiting crew is what creates the queue.

Here is the 14:05 freeze as a diagram. PostgreSQL behaves the same way, with ACCESS SHARE and ACCESS EXCLUSIVE in place of Sch-S and Sch-M.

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

*For the first five minutes, the right fix was not "find the report and stop it". It was "the migration should give up after three seconds".*

Two facts make this worse than it looks:

- **Almost everything takes Sch-S.** Every query that compiles (is prepared) or runs on the table takes Sch-S. Under RCSI, a `SELECT` takes no row S (shared) locks, but still takes Sch-S. In PostgreSQL, every `SELECT` takes ACCESS SHARE. It conflicts only with ACCESS EXCLUSIVE. But most `ALTER TABLE` forms need exactly that lock.
- **A waiting request blocks later ones.** In both engines, a new Sch-S request does not conflict with the Sch-S already given. But it cannot go ahead of the *waiting* Sch-M. This rule stops DDL from waiting forever. It is also why the queue forms.

**A worked example: how fast the queue grows.** Say checkout and order history send about 6 queries a second to `dbo.Orders` (illustrative). With no lock timeout:

| Seconds after 14:05 | Requests queued behind the Sch-M | What the callers see |
|---|---|---|
| 3 | about 18 | A short pause, nobody notices |
| 30 | about 180 | p99 latency (slowest 1 in 100) alarms, some HTTP timeouts and client retries |
| 240 | well over 1,000 with retries | Connection pools (shared database connections) are all used up across 40 pods (app copies), 1,800 blocked sessions at 14:09 |

With `SET LOCK_TIMEOUT 3000`, only the first row happens. 18 queries wait for three seconds. Then the migration gives up and they all run.

> **Boundary check:** a lock timeout protects everyone *else*. It does not get your DDL done. If a 20-minute report runs every time you try, the migration fails every time. Then move the report to a readable replica, or choose another time.

**Edge cases and exceptions:**

- **Earlier commands keep their locks while a later one waits.** A migration may take Sch-M on table A, then wait for table B. Table A stays stuck for the whole wait. Put only one risky DDL in each transaction.
- **PostgreSQL's anti-wraparound autovacuum does not stop for you.** Autovacuum is automatic cleanup. The normal kind cancels itself when DDL needs the table. The wraparound-prevention kind (protects the transaction ID counter) does not, so your `ALTER` waits. Check `pg_stat_activity` for it before changing a large, old table.
- **Query compilation takes Sch-S too.** A query holds Sch-S while it is being prepared, even before it reads. So many recompiles at once can delay DDL.

### Lock levels you need to know

**In plain English:** databases have several strengths of table lock. Normal queries take the weakest. Most DDL needs the strongest. The strongest cannot share with anything.

**The everyday analogy:** a museum. Visitors wear day badges (Sch-S, ACCESS SHARE) and can all be inside together. The removal team needs the building empty (Sch-M, ACCESS EXCLUSIVE). A cleaner with a floor polisher (SHARE in PostgreSQL) lets visitors look, but not touch anything.

"But our readers take no locks," says Amit. "We have RCSI."

"They take no row locks," says Rahul. "They still wear a day badge. And one visitor with a badge keeps the removal team outside."

**SQL Server and Azure SQL.** For DDL, three table lock types matter:

| Lock | Taken by | Conflicts with |
|---|---|---|
| **Sch-S** (schema stability) | Every query compiling or executing against the table | Sch-M only |
| **Sch-M** (schema modification) | Most `ALTER TABLE`, `DROP INDEX`, offline `CREATE INDEX`, `sp_rename`, `TRUNCATE`, partition `SWITCH` | Everything, including Sch-S |
| **S** (shared, table level) | The short first step of an online index build | Writers (IX, intent to change rows) for that moment |

**PostgreSQL** has eight table lock types. These four matter for DDL:

| Lock mode | Taken by (examples) | Blocks reads? | Blocks writes? |
|---|---|---|---|
| **ACCESS SHARE** | `SELECT` | No | No |
| **SHARE UPDATE EXCLUSIVE** | `VACUUM`, `ANALYZE`, `CREATE INDEX CONCURRENTLY`, `ALTER TABLE ... VALIDATE CONSTRAINT` | No | No (but conflicts with itself) |
| **SHARE** | `CREATE INDEX` (without `CONCURRENTLY`) | No | **Yes**, for the whole build |
| **ACCESS EXCLUSIVE** | Most `ALTER TABLE` forms, `DROP TABLE`, `TRUNCATE`, `VACUUM FULL`, `CLUSTER`, `REINDEX` without `CONCURRENTLY` | **Yes** | **Yes** |

> **Watch out!** A plain `CREATE INDEX` in PostgreSQL takes a SHARE lock. Reads continue. But every `INSERT`, `UPDATE` and `DELETE` waits until the whole build ends. On the 2-billion-row `events.page_views` table, writes would be blocked for an hour. In production (the live system), build indexes only with `CREATE INDEX CONCURRENTLY`.

> **Boundary check:** these are *table-level* locks. Row locks, RCSI and optimized locking (see [Chapter 4](#db-concurrency/h-optimized-locking-tid-locking-and-lock-after-qualification)) work below them. They do not change how DDL locks conflict. Changing isolation levels (how much transactions see of each other) never fixes a schema lock queue.

### SQL Server and Azure SQL: metadata-only or size-of-data?

**In plain English:** some SQL Server changes only edit the table's description. Others must visit every row. In a review, you want to see the difference before the shoppers do.

Microsoft's docs call an operation **size-of-data** if its cost grows with the number of rows. ShopScale now keeps the table below in its pull-request (code review) template. For special cases (LOB or large object types, sparse columns, compressed tables, columnstore), "check the current docs".

| Change | Cost | Lock | Notes |
|---|---|---|---|
| `ADD` nullable column | Metadata-only | Sch-M, brief | Safe with a lock timeout |
| `ADD` column `NOT NULL DEFAULT` runtime constant | Metadata-only (online) | Sch-M, brief | The default is kept in the description until a row is updated. Not for `NEWID()` or other changing defaults. Not for LOB types such as `nvarchar(max)` |
| `ADD` column `NOT NULL DEFAULT NEWID()` | **Size-of-data** | Sch-M for the whole rewrite | Every row gets a different value, so every row is written |
| `DROP COLUMN` | Metadata-only | Sch-M, brief | Space is not freed until the table or clustered index (the index that holds the rows) is rebuilt |
| Increase `varchar(n)` or `nvarchar(n)` length | Metadata-only | Sch-M, brief | Unless the column is in an index that needs rebuilding, or you cross into `max` |
| Decrease length | **Scan** to validate | Sch-M | Every row is checked |
| Change type (`money` to `decimal`, `int` to `bigint`, `varchar` to `nvarchar`) | **Size-of-data** | Sch-M for the whole operation, unless `WITH (ONLINE = ON)` | Online alter column exists (see below). It still does all the work and needs extra space |
| `NULL` to `NOT NULL` | **Scan** to validate | Sch-M | The 14:05 migration |
| Add `CHECK` or `FOREIGN KEY` `WITH CHECK` | **Scan** to validate | Sch-M on the table for the check | `WITH NOCHECK` is instant but the rule is left **untrusted** (`is_not_trusted = 1`). The query optimiser (query planner) will not use it |
| `sp_rename` column or table | Metadata-only | Sch-M, brief | Instant in the engine, but every caller using the old name breaks |
| `CREATE INDEX` offline | **Size-of-data** | S on the table (blocks writes), Sch-M at the end | Use `ONLINE = ON` |
| `CREATE INDEX ... WITH (ONLINE = ON)` | Size-of-data, but online | Short S at the start, short Sch-M at the end | Writes continue during the build |
| `ALTER TABLE ... SWITCH PARTITION` | Metadata-only | Sch-M on both tables, brief | Supports `WAIT_AT_LOW_PRIORITY` |

An analogy for the `NOT NULL DEFAULT` trick. The librarian does not write "0" on every page of every book. Instead, the catalogue card says "if a book has nothing for this field, read it as 0".

New rows store the value. Old rows are read using the card. That is why it is instant.

It works only when the default is the same for every row.

> **Aha!** "Metadata-only" describes the **work**, not the **locks**. `sp_rename` and `ADD` nullable column are instant once they have the Sch-M lock. Getting that lock is a separate problem. It caused the first five minutes of the freeze.

**A worked example: the 14:05 migration, command by command.**

| Statement | Class | What it cost on 400 million rows |
|---|---|---|
| `DROP INDEX IX_Orders_CustomerEmail` | Metadata-only, Sch-M | Seconds of work. But it took the lock that stopped checkout until the transaction ended |
| `UPDATE ... SET CustomerEmail = N'' WHERE ... IS NULL` | Size-of-data | Writes every null row, fully logged, under the log speed limit |
| `ALTER COLUMN ... nvarchar(320) NOT NULL` | Scan to validate | Reads every row under Sch-M |
| `CREATE INDEX` (offline) | Size-of-data | Rebuilds a 400-million-row index while writes wait |

Only the widening was cheap. Three of the four commands were size-of-data. The transaction joined them all under one Sch-M.

**Edge cases and exceptions:**

- **`NOT NULL DEFAULT` on a LOB column is not metadata-only.** `nvarchar(max)` and similar types do not get the catalogue-default trick. Adding one writes every row.
- **`int` to `bigint` on a key column affects related objects.** Every foreign key and index using it must change too. So must partition functions (rules for splitting the table). So this change usually uses a [shadow table](#db-schema-migrations/h-shadow-tables-when-the-shape-changes-too-much).
- **`WITH NOCHECK` foreign keys stay untrusted until you fix them.** The optimiser then cannot skip joins through them. Make them trusted later, at a quiet time.

### PostgreSQL: metadata-only, scan, or rewrite?

**In plain English:** PostgreSQL has three kinds of DDL: catalogue edits, scans that check every row, and rewrites that copy the whole table. Rewrites cause the pain. There are more of them than most teams expect.

PostgreSQL's catalogue tricks are similar to SQL Server's, but not the same. The main ones:

| Change | Cost | Lock | Notes |
|---|---|---|---|
| `ADD COLUMN` with no default | Metadata-only | ACCESS EXCLUSIVE, brief | |
| `ADD COLUMN ... DEFAULT` non-volatile expression | Metadata-only (PostgreSQL 11 and later) | ACCESS EXCLUSIVE, brief | The default is stored once in the catalogue and served for old rows |
| `ADD COLUMN ... DEFAULT` volatile (`clock_timestamp()`, `random()`, `uuidv7()`, `gen_random_uuid()`) | **Rewrite** | ACCESS EXCLUSIVE for the rewrite | Every row needs its own value |
| `DROP COLUMN` | Metadata-only | ACCESS EXCLUSIVE, brief | Column is hidden. Space is freed as rows are rewritten |
| `RENAME COLUMN` | Metadata-only | ACCESS EXCLUSIVE, brief | Breaks callers, like `sp_rename` |
| `ALTER COLUMN ... TYPE` binary-coercible (old bytes stay valid: `varchar(50)` to `varchar(100)`, `varchar` to `text`) | Metadata-only | ACCESS EXCLUSIVE, brief | No rewrite, and indexes usually stay. Check for your exact types |
| `ALTER COLUMN ... TYPE` other (`integer` to `bigint`, `numeric(12,2)` to `numeric(19,4)`) | **Rewrite**, plus every index on the table rebuilt | ACCESS EXCLUSIVE for the whole thing | The most dangerous common DDL in PostgreSQL |
| `SET NOT NULL` | **Scan** | ACCESS EXCLUSIVE | Skipped if a valid `CHECK (col IS NOT NULL)` constraint already proves it |
| `ADD CONSTRAINT ... CHECK` or `FOREIGN KEY` | **Scan** | ACCESS EXCLUSIVE (CHECK) or SHARE ROW EXCLUSIVE (FK) | Add it `NOT VALID` instead, then validate |
| `VALIDATE CONSTRAINT` | Scan | **SHARE UPDATE EXCLUSIVE**: reads and writes continue | The second half of the two-step pattern |
| `CREATE INDEX` | Size-of-data | SHARE: blocks writes | |
| `CREATE INDEX CONCURRENTLY` | Size-of-data, two passes | SHARE UPDATE EXCLUSIVE | Can't run inside a transaction block |

The two-step rule (constraint) is very useful for zero-downtime work in PostgreSQL.
- `NOT VALID` means "apply this rule to new and changed rows from now, but do not check old ones yet". Adding it only edits the catalogue.
- Later, `VALIDATE CONSTRAINT` checks the old rows. Its lock does not block reads or writes.
- Once a valid `CHECK (customer_email IS NOT NULL)` exists, `SET NOT NULL` trusts it and skips its own scan.
- SQL Server has no matching online check. `WITH NOCHECK` gives the first half, but the rule stays untrusted.

> **Interview tip:** you may be asked "is `ALTER TABLE ADD COLUMN` safe?". A strong answer starts: "it depends on the default and the engine version". It ends: "on any busy table, use a lock timeout with retries. Even a metadata-only change needs the exclusive lock".

**A worked example: Nisha's ledger amounts.** The payments team wants `ledger.entries.amount` to have four decimal places instead of two.

- **The tempting one-line change:** `ALTER TABLE ledger.entries ALTER COLUMN amount TYPE numeric(19,4)`. Changing the *scale* (number of decimal places) is not binary-coercible. So PostgreSQL rewrites the table and rebuilds every index under ACCESS EXCLUSIVE. The ledger would be offline for hours.
- **What Nisha does instead:** she adds `unit_amount_usd numeric(19,4)` (metadata-only). She backfills in batches. She adds `CHECK (unit_amount_usd IS NOT NULL) NOT VALID`. She runs `VALIDATE CONSTRAINT`, which does not block writes. Then `SET NOT NULL`. This is script 5 below.

> **Boundary check:** only a few changes are "binary-coercible".
> - Widening `varchar(n)`, or removing its limit, counts.
> - Raising a `numeric` column's precision (total digits) without changing its scale counts too.
> - Changing the scale does not.
> - If unsure, test on a restored copy. Watch whether the table's file number changes (`pg_relation_filenode`). A new one means a rewrite.

**Edge cases and exceptions:**

- **Changing defaults hide in function names.** `now()` stays the same inside a transaction, so `DEFAULT now()` is metadata-only. `clock_timestamp()` is volatile (changes each call) and rewrites. Check how the function behaves, not its name.
- **`SET NOT NULL` skips the scan only for a *valid* check.** A `NOT VALID` rule that was never validated proves nothing. Then `SET NOT NULL` scans anyway under ACCESS EXCLUSIVE.

### Lock timeouts: the one setting that would have saved five minutes

**In plain English:** tell the database "if you cannot get the lock in three seconds, give up". A failed try costs nothing. A waiting one stops the table.

**The everyday analogy:** knocking on a meeting-room door. If nobody answers in a few seconds, you come back later. You do not stand in the doorway, blocking the corridor, until the meeting ends.

Every DDL session must say how long it is willing to wait.

**SQL Server and Azure SQL** give you two tools:

- **`SET LOCK_TIMEOUT 3000;`** (milliseconds) at the top of the migration session.
  - Any command that waits longer for a lock fails with error 1222.
  - It works for every command, including DDL. It is a simple, strong tool. The 14:05 migration needed it.
- **`WAIT_AT_LOW_PRIORITY (MAX_DURATION = n MINUTES, ABORT_AFTER_WAIT = SELF | BLOCKERS | NONE)`** on online index rebuilds and partition `SWITCH`.
  - The request waits in a **separate low-priority queue**. It does **not** block normal requests behind it.
  - After `MAX_DURATION`, it gives up (`SELF`), or stops whoever blocks it (`BLOCKERS`, use with care), or joins the normal queue (`NONE`).
  - Newer versions allow low-priority waits for more commands. Check the current docs for your version before using it for anything except index operations and `SWITCH`.

**PostgreSQL** gives you `lock_timeout`, plus `statement_timeout` (limit on run time) as a backup:

```sql
SET lock_timeout = '3s';         -- give up if the lock is not granted within 3 seconds
SET statement_timeout = '15s';   -- and never let a "metadata-only" change run long
ALTER TABLE ledger.entries ADD COLUMN settlement_batch_id bigint;
```

The pattern in both engines is **fail fast, back off, retry**. Try for a few seconds and let go. Wait a short random extra time (jitter).

Try again. After a set number of tries, give up so a person can find the long transaction. A failed migration is not a problem. A waiting one is an outage.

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

*The retry loop decides it: "the release took four minutes longer than usual", not "checkout was down for twelve".*

**A worked example: a retry plan with jitter.** ShopScale's migration runner (the tool that runs migrations) uses a 3-second lock timeout and five tries. The wait between tries doubles (illustrative):

| Attempt | Waits for lock up to | Then backs off | Worst-case blocking of others so far |
|---|---|---|---|
| 1 | 3 s | 2 s, plus up to 1 s of jitter | 3 s |
| 2 | 3 s | 4 s, plus jitter | 6 s |
| 3 | 3 s | 8 s, plus jitter | 9 s |
| 4 | 3 s | 16 s, plus jitter | 12 s |
| 5 | 3 s | Stop, alert a person with the blocker's session id | 15 s |

At worst, there are fifteen seconds of short pauses, spread over about a minute. Compare that with twelve minutes.

"With fifteen seconds," says Kiran, "I would have finished my sandwich."

> **Boundary check:** the timeout limits how long *each try* blocks others, not the total. A runner that retries forever can still slow checkout all afternoon. Limit the tries, then ask a person.

**Edge cases and exceptions:**

- **In SQL Server, error 1222 cancels the command, not the transaction.** `XACT_ABORT` means roll back everything on error. Unless it is on, the transaction stays open and keeps its locks. The runner must roll back before retrying.
- **In PostgreSQL, a lock timeout cancels the whole transaction.** Everything before the failed command is undone too. This is another reason for one risky command per transaction.

### Online index operations in SQL Server and Azure SQL

**In plain English:** an online build makes the new index in the background while the table keeps working. It needs the table alone only twice, very briefly: at the start and at the end.

An **online** index build keeps the table readable and writable during the build. Think of making a new card index for a library that stays open.
1. You build it in the back office from a snapshot (a frozen picture of the data).
2. You note which books are borrowed and returned meanwhile.
3. You add those notes to the new index.
4. You swap it in. The shelf closes for only a moment.

Inside the engine, `CREATE INDEX ... WITH (ONLINE = ON)` does this:

1. Takes a **short S lock** at the start (preparation), then lets it go.
2. Builds the new B+ tree (the index structure) from a consistent snapshot while data changes continue. New writes are also added to the index being built. Some operations use a temporary mapping structure for this.
3. Takes a **short Sch-M lock** at the end to switch to the new index.

"Online," says Amit. "So it takes no locks?"

"It takes two short ones," says Rahul. "One at the start and one at the end. If a long report runs at that moment, you wait like everybody else."

Costs:
- Extra space: about the size of the new index, plus sorting space. Sorting uses tempdb (the temporary database) with `SORT_IN_TEMPDB`, or else the user database.
- Extra log.
- Slower data changes during the build.

On Azure SQL Database, online index operations work in every service tier (price level).

**A worked example: building `IX_OrderLines_OrderId_Sku` on 2 billion rows** (illustrative times):

| Night | What happens | Table state |
|---|---|---|
| 1, 01:00 | Build starts; short S lock for a moment | Writable |
| 1, 02:00 | `MAX_DURATION` reached, build pauses itself at 31% | Writable; writes also update the half-built index |
| 2, 01:00 | `RESUME`; carries on from 31% | Writable |
| 2, 02:20 | A planned failover (switch to another server); the build pauses, not lost | Writable |
| 3, 01:00 | `RESUME`; finishes at 01:48, short Sch-M to swap metadata | Writable, new index live |

An offline build would block every write for the whole build. The online build blocked only two short moments.

**Resumable** operations go one step further. With `RESUMABLE = ON`, the build can be paused and continued. It survives a failover. With `MAX_DURATION`, it pauses itself when the maintenance window (planned work time) ends.

```sql
CREATE INDEX IX_OrderLines_OrderId_Sku
ON dbo.OrderLines (OrderId, Sku)
INCLUDE (Quantity, UnitPriceUsd)
WITH (ONLINE = ON, RESUMABLE = ON, MAX_DURATION = 60 MINUTES);

-- later, or after a failover
ALTER INDEX IX_OrderLines_OrderId_Sku ON dbo.OrderLines RESUME;
```

Progress is shown in `sys.index_resumable_operations` (`percent_complete`, `state_desc`, `page_count`). Resumable index create and rebuild exist in SQL Server 2019 and later and in Azure SQL. Resumable `ADD CONSTRAINT` for primary keys and unique constraints is newer, so check the current docs for your version.

> **Watch out!** A paused resumable build is not free. It keeps its half-built index. In some setups it also delays **version cleanup** and log truncation (freeing old log). Every write still updates the half-built index. Treat "paused" as "in progress", and do not leave one paused for days. Check the current docs for what a paused operation keeps on your platform.

> **Boundary check:** "online" means the table stays usable. It does not mean cheap or lock-free. The final Sch-M still queues like any other. So on busy tables, add `WAIT_AT_LOW_PRIORITY` or a lock timeout. Every online build also writes its whole index to the log, within your tier's log speed limit.

**Edge cases and exceptions:**

- **Resumable and `SORT_IN_TEMPDB = ON` do not work together.** A resumable build sorts in the user database. Check the current docs for the full list of options it rejects.
- **Online does not cover every index type.** Some index and column types had online limits in various versions. Check the current docs for your version before you promise "online".

### `CREATE INDEX CONCURRENTLY` and how it fails

**In plain English:** PostgreSQL builds the index in two passes while the table stays writable. Between them, it waits for older transactions to finish. If something goes wrong, it leaves a broken index behind and does not clean it up.

**The everyday analogy:** painting road lane lines at night while traffic keeps moving. First you paint. You wait for cars that saw the old lines to leave. Then you paint again to fix smudges. If the workers are called away halfway, half-painted lines remain and confuse everyone.

PostgreSQL's online build works differently, and fails differently:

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

*There are two scans and several waits. Any failure leaves an INVALID index behind, and an invalid index is worse than none.*

What you need to remember:

- **It waits for old transactions.** Between phases, it waits for every transaction that might still see old data. One forgotten open session that is doing nothing can stop the build for ever. (The same long-transaction problem appears in the vacuum story in [Chapter 5](#db-postgres-mvcc).)
- **It cannot run inside a transaction block.** Your migration tool must run it outside its usual transaction. So you must set up Flyway, Liquibase and EF Core for this (see the scripts section).
- **A failure leaves an INVALID index.**
  - This happens if the build is cancelled, deadlocks (two sessions wait for each other), or finds a duplicate in a unique build.
  - The index stays in the catalogue with `pg_index.indisvalid = false`.
  - The query planner ignores it, but **every write still updates it**. You pay the cost and get nothing.
  - For a unique index, other transactions must already follow the unique rule from the start of the second scan. So a half-built unique index can reject inserts.
- **Running the same command again fails** ("relation already exists"). First remove the invalid one with `DROP INDEX CONCURRENTLY`, or rebuild it with `REINDEX INDEX CONCURRENTLY`.
- **Partitioned tables** (split into parts) need care. You cannot build `CONCURRENTLY` on the parent table. Build on each partition with `CONCURRENTLY`. Create the parent index with `ON ONLY`. Then `ATTACH PARTITION` each child index.
- **A lock timeout can cancel the build while it waits.** Waiting for older transactions is a lock wait. So a short `lock_timeout` can stop the build halfway and leave an invalid index. Check how your version behaves. If it is a problem, raise the timeout for that one command and use the clean-up steps below.

This query finds the leftover invalid indexes. ShopScale now runs it every night:

```sql
SELECT n.nspname AS schema_name, c.relname AS index_name,
       pg_size_pretty(pg_relation_size(c.oid)) AS size
FROM pg_index i
JOIN pg_class c ON c.oid = i.indexrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE NOT i.indisvalid;
```

> **Boundary check:** `CONCURRENTLY` protects writers, not your schedule. It needs two full scans. It can wait for ever behind one long transaction. It takes SHARE UPDATE EXCLUSIVE, so it cannot run together with a `VACUUM` or another concurrent build on the same table.

### Expand and contract: the four phases

**In plain English:** never replace the old shape with the new one in one move. Add the new one beside the old. Run both for a while. Move everyone over. Only then remove the old one.

Expand and contract (also called **parallel change**) lets you replace part of a running system without stopping it. Think of replacing a road bridge:
1. You do not close the old bridge first. You build the new one **next to** it.
2. You open it and send traffic over both, while you check the new one is strong enough.
3. You move all traffic across.
4. Only then you break down the old bridge.

At every moment, one bridge is open.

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

*Every step before Contract can be undone with a flag or a new release. Contract cannot be undone. So it comes last, after a soak (a waiting period to watch for problems).*

But traffic does not change a bridge. Your two schema shapes are written *at the same time* by different app versions. So they can become different from each other. This is the backfill race, explained below.

The rules that make it work:

1. **Each phase is a separate release.** Never put expand and contract in one release. Never tie a schema change to the app change that needs it.
2. **Every schema version works with app versions N and N-1.** During a rolling release (servers are updated one by one), both run together. In a rollback, N-1 comes back. If the schema works only with N, a rollback causes an outage.
3. **Only add things going forward.** Removing or renaming is always a later, separate step.
4. **Start the backfill only when every writer writes to both.** Otherwise an old instance can change a row after it was copied (more below).
5. **Contract waits for a soak.** ShopScale's rule: one full business week, with a busy weekend, between "reads switched" and "delete the old column".

This is ShopScale's compatibility table (which versions work together) for the `Price` to `UnitPriceUsd` change. The plan is safe only if every step you use shows "works":

| Schema version | App N-1 (reads and writes `Price`) | App N (dual-writes, reads `Price` or `UnitPriceUsd` by flag) | App N+1 (writes and reads `UnitPriceUsd` only) |
|---|---|---|---|
| S1: `Price` only | Works | **Breaks** (new column missing) | Breaks |
| S2: both columns, `UnitPriceUsd` nullable | Works | Works | Works if `Price` is nullable |
| S3: both, `Price` made nullable | Works | Works | Works |
| S4: `UnitPriceUsd` only | **Breaks** | Breaks | Works |

Avoid every cell that says "Breaks", and the release order follows:
- Schema S2 before app N.
- App N everywhere before the backfill.
- S3 before app N+1.
- App N-1 removed from every environment and rollback plan before S4.

> **Boundary check:** expand and contract gives safety, but costs time and extra complexity for weeks: four releases, two write paths, a flag and a repair job. It also expects you to control every writer. An unknown writer (another team's job, a vendor tool) can break things, and it is not in your table.

**Edge cases and exceptions:**

- **N-1 data stays in queues and caches.** Messages from app N-1 can wait in a queue for hours after the last N-1 pod has stopped. For example, an old pod sends an order message at 10:00, and a new pod reads it at 13:00. A consumer on N must still handle the old shape. "Zero N-1 instances" does not mean "zero N-1 data".
- **Scheduled jobs and other services count as app versions too.** A nightly job that writes `Price` is an N-1 writer until it is updated. Put it in the table.
- **Rollback can go further back.** If your release process can go back two versions, the schema must also support N-2 until that period ends.

> **Mini-challenge:** Amit wants to save a release. He would ship the expand (add `UnitPriceUsd`) and app N (dual-write) together, "schema first, then pods". Using the table, what can go wrong?
>
> <details><summary>Answer</summary>
>
> If the schema step fails or is slow (a lock timeout and three retries), the pods may go out first. App N with schema S1 is a "breaks" cell: every write fails because `UnitPriceUsd` does not exist. A combined release also makes "roll back" unclear. The pipeline can undo the pods, but not the schema. Separate releases make failures small and rollback clear.
>
> </details>

### Renaming a column on 2 billion rows

**In plain English:** renaming is easy for the database, and hard for everything that uses it. The safe rename is really "add a new column, move everyone over, delete the old one".

The engine can rename a column in milliseconds (`sp_rename`, `RENAME COLUMN`). The danger is everything outside. This means the application, stored procedures, views, reports and ETL jobs (data copy jobs). It also means the fraud team's notebooks, and the old app version still running during a release. A simple rename breaks all of them at the same moment.

ShopScale also had to change the **type**, from `money` to `decimal(19,4)`. So the data had to move anyway. The options:

| Option | How | Verdict for 2 billion rows |
|---|---|---|
| A. In place, offline | `ALTER COLUMN Price decimal(19,4)` then `sp_rename` | Hours under Sch-M. Like the 14:05 incident, but worse. |
| B. In place, online | `ALTER COLUMN Price decimal(19,4) NOT NULL WITH (ONLINE = ON)`, then `sp_rename` | Writable during the change. But it is one very large transaction. You cannot slow it or pause it. It roughly doubles the table's space. The rename still breaks callers at one moment |
| C. Rename only, with a compatibility view | Rename the table, create a view with the old name that shows both column names | Smart for a rename with no type change. Breaks easily with ORMs (code that maps objects to tables). Rules for updating through views cause problems |
| D. **Expand and contract** | New column, dual-write, backfill in batches, switch reads, stop old writes, delete | Can be slowed, paused and undone at every step. **Chosen.** |

The plan, step by step:

**Expand (release 1, schema only).**

```sql
SET LOCK_TIMEOUT 3000;
ALTER TABLE dbo.OrderLines ADD UnitPriceUsd decimal(19,4) NULL;   -- metadata-only
```

**Dual-write (release 2, app N).** The `OrderLine` entity (code object) gets both properties. Every place that sets `Price` also sets `UnitPriceUsd` in the **same `SaveChanges`**. So both columns change in one local transaction. Reads still use `Price`. A feature flag `orderlines.read-unitpriceusd` exists but is off.

**Backfill (operations, no release).**
- Wait until the release dashboard shows zero app N-1 instances.
- The backfill job copies `Price` into `UnitPriceUsd` where it is still `NULL`.
- It does 10,000 rows at a time by `OrderLineId` (the clustered key, the main sort key), at a controlled speed.
- Each batch is one `UPDATE ... WHERE OrderLineId BETWEEN @from AND @to AND UnitPriceUsd IS NULL`.
- So each row is read and written under the same row lock. There is no race inside the database.

**Verify.** A compare job checks every range. It looks for rows where `UnitPriceUsd IS NULL` or `UnitPriceUsd <> CAST(Price AS decimal(19,4))`. Differences go to a repair queue.

**Read new (flag).** Turn on `orderlines.read-unitpriceusd` for 1% of traffic, then 10%, then 100%. Watch checkout latency (delay) and the payments matching report.

**Stop old (release 3, schema then app N+1).** First allow the old column to be empty, so nobody has to write it:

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

This checks every row, but online. On 2 billion rows it still creates a lot of log. ShopScale ran it at a quiet time and watched the log speed dashboard. (In PostgreSQL, the same step is `ADD CONSTRAINT ... CHECK (unit_price_usd IS NOT NULL) NOT VALID`, then `VALIDATE CONSTRAINT`, then `SET NOT NULL`, which trusts the valid check and skips its scan.)

**Contract (release 4, a week later).** Delete the old column (metadata-only). Then get the space back with an online, resumable rebuild of the clustered index over a few nights.

```sql
SET LOCK_TIMEOUT 3000;
ALTER TABLE dbo.OrderLines DROP COLUMN Price;
ALTER INDEX PK_OrderLines ON dbo.OrderLines
  REBUILD WITH (ONLINE = ON, RESUMABLE = ON, MAX_DURATION = 120 MINUTES);
```

> **Mini-challenge:** in the "stop old" step, why must `Price` become nullable *before* app N+1 is released, not in the same release?
>
> <details><summary>Answer</summary>
>
> If app N+1 goes first, its inserts have no `Price`. The `NOT NULL` column rejects them, so every new order line fails. If both go in one release, you cannot control which happens first: the schema change, or the first N+1 traffic. Allowing empty values first works with N (which still writes `Price`) and with N+1. That is the rule: each schema version must work with the app versions on both sides.
>
> </details>

> **Boundary check:** this plan handles a rename plus a type change on one table. It does not update anything that reads the database outside the app. Reports, ETL, CDC consumers (readers of the change data capture feed) and the fraud team's notebooks must each move from `Price` to `UnitPriceUsd` before the contract.

**Edge cases and exceptions:**

- **CDC capture instances do not notice new columns.** CDC records data changes. On SQL Server and Azure SQL, an existing capture instance keeps the old column list. Create a second one that includes `UnitPriceUsd`, move the consumers, then remove the first.
- **Schema-bound views and functions block the delete.** `DROP COLUMN Price` fails while a `SCHEMABINDING` object uses it. Find them early with `sys.sql_expression_dependencies`.
- **`SELECT *` callers see the new column at once.** A consumer that reads columns by position, not by name, breaks at expand time, not contract time.

### Splitting a 2-billion-row table

**In plain English:** the columns only the warehouse needs move to their own table. Then the rows everyone else reads are smaller.

**The everyday analogy:** moving winter coats from the hall cupboard to the loft. You still have them, but they are not in your way every morning. But every time you need a coat from the loft, it is a trip (a join, reading two tables together).

The second change was a **vertical split**: move the fulfilment columns out of `dbo.OrderLines` into their own table. The reason is about disk and memory.
- Every order line row had a warehouse id, two times and a gift message of up to 500 characters.
- Checkout and order history never read them. But they paid for them on every page read, because SQL Server stores the whole row in the clustered index.
- Smaller rows mean more rows per 8 KB page (block of storage) and fewer pages per query.
- More of the often-used data fits in the buffer pool (the database's memory cache). See [Chapter 1](#db-storage-internals).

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

*After the split, checkout reads small `ORDERLINES` rows. Fulfilment reads a side table with the same id. Each line has zero or one row there.*

**A worked example: what the split gives** (illustrative; measure `avg_record_size_in_bytes` before you plan yours):

| | Before the split | After the split |
|---|---|---|
| Average `OrderLines` row | about 330 bytes | about 110 bytes |
| Rows per 8 KB page | about 24 | about 70 |
| Pages for 2 billion rows | about 83 million (about 670 GB) | about 29 million (about 230 GB) |
| Pages read by a 40-line order-history query, cold | up to 2 | usually 1 |

"What do we win?" asks Ashok. "The gift messages are still there. They only moved."

"Checkout no longer carries them around," you say. "Its often-used data shrinks by about two thirds, without changing any query plan."

The same four steps apply, with details for tables:

1. **Expand.** `CREATE TABLE dbo.OrderLineFulfilment` with `OrderLineId` as clustered primary key and a foreign key to `dbo.OrderLines`. Creating a new table locks nothing in use. For the foreign key, either add it `WITH NOCHECK` now and make it trusted later at a quiet time. Or add it only after the backfill.
2. **Dual-write.** The fulfilment service's app N writes the columns to **both** places in one transaction.
   - It is the same database and the same `SaveChanges`, so there is no dual-write trap here.
   - If the new table were in another database or service, two writes could not succeed or fail together. You would need an outbox (save the message in your database first). See [the dual-write trap](#messaging-outbox/h-two-systems-one-promise).
   - The write to the new table is an **upsert** (insert, or update if it exists), because the backfill may already have inserted the row.
3. **Backfill.** Insert missing rows in batches by key range: `INSERT ... SELECT ... WHERE OrderLineId BETWEEN @from AND @to AND NOT EXISTS (...)`. Only about 70% of lines have fulfilment data. The others are skipped. The backfill **never overwrites** an existing row, because dual-write made it and it is newer.
4. **Verify, switch reads, stop old, contract.** As before. It ends with `DROP COLUMN` on the four old columns and an online resumable rebuild that makes the clustered index smaller.

> **Boundary check:** a vertical split helps only if most queries do not need the moved columns. Queries that need them now pay for a join. A report that reads both tables for every line can get slower. Space is not freed until the contract's rebuild. Deleting columns alone leaves old rows just as wide on disk.

**Edge cases and exceptions:**

- **Wide columns that are mostly empty cost little.** A `GiftMessage` that is null on 95% of rows uses almost no space there. Measure real row sizes before you decide to split based on the declared widths.
- **Deletes must reach both tables.** Deleting an order line must also delete its fulfilment row (directly or by cascade, meaning automatically). This applies to N and N+1. Otherwise the new table collects orphans (rows with no parent).

### The backfill race you must design out

Every backfill has one race (the result depends on timing). It comes from the rolling release, not from the database.

**In plain English:** while the backfill copies old values into the new column, an old app instance can still change only the old column. Then the copy is already wrong.

**The everyday analogy:** painting a fence panel by panel while a child with crayons still draws on finished panels. Either take the crayons away first (check all app instances), or check the whole fence again at the end (verify and repair).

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

*The fix is a rule plus a safety net: start the backfill only after every instance writes to both, and always verify and repair before switching reads.*

Three ways to close the gap, best first:

1. **Check the fleet first** (all running app instances). The backfill job will not start until the release system reports zero N-1 instances. The release plan does not allow going back below N until the contract is done.
2. **Verify and repair.** After the backfill, compare every range. Fix differences from the old column, which stays the correct source until reads switch.
3. **Use a trigger instead of app dual-writes.** A trigger is code the database runs on each change. An `AFTER INSERT, UPDATE` trigger keeps the new column the same. It catches every writer: old app versions, stored procedures, manual fixes. But it adds work to every write on a busy table, and it is easy to forget during contract. ShopScale used app dual-writes for `OrderLines` (busy, used by checkout) and a trigger for a small, rarely used admin table.

> **Aha!** This backfill is safe to repeat. "Copy where the new value is missing or `NULL`" can run twice, stop after any batch and continue from a checkpoint (saved position). If you cannot safely run a backfill again from the middle, you will fear stopping it. And you will need to stop it.

> **Boundary check:** verify and repair works only while the old column is still the correct source. After reads switch and N+1 writes only the new column, a repair from `Price` would replace good data with old data. Repair runs before the switch, never after.

**Edge cases and exceptions:**

- **Deletes can race too.** N-1 may delete a row after the backfill copied it. That leaves an orphan in `dbo.OrderLineFulfilment`. The verify step must check both ways: missing in the new table, *and* present without a parent.
- **Bulk fixes skip the app.** A support engineer's one-time `UPDATE` script is an N-1 writer that no dashboard shows. Stop manual writes to the table during the backfill, or use a trigger.

### Backfilling in batches with throttling

The 14:05 migration tried to change 400 million rows in one command. A backfill does the same work as 200,000 small commands, with a brake.

**In plain English:** do the big job as thousands of tiny jobs. Finish and save each before the next. Slow down when the database looks busy.

**The everyday analogy:** filling a swimming pool from the same water pipe that serves your street. Open it fully and everyone's shower goes cold. Fill slowly overnight, and turn it down when someone runs a bath.

**Why batches.** Each batch is its own short transaction.
- Row locks are held for less than a second.
- You can avoid lock escalation (many row locks turning into one table lock, at 5,000 locks on one command; see [Chapter 4](#db-concurrency)). Keep batches smaller than that, or rely on the key-range condition.
- The log can be cleared between batches.
- The job can stop and continue after any batch.

**Why key ranges, not `TOP` with `ORDER BY`.** `WHERE OrderLineId BETWEEN @from AND @to` jumps straight to the rows in the clustered index, at a known cost. `UPDATE TOP (10000) ... WHERE UnitPriceUsd IS NULL` must search for the next 10,000 nulls.

Later in the job, it reads further past rows already done. So batch 150,000 is much slower than batch 1.

**Why control the speed.** Azure SQL Database limits the **log write rate** (how fast the change record is written) for each service level. A fast backfill takes log capacity away from checkout. On Business Critical or Hyperscale, it also makes replicas and geo-secondaries (copies in another region) fall behind. After every batch, ShopScale's backfill measures:

- `avg_log_write_percent` and `avg_cpu_percent` from `sys.dm_db_resource_stats` (one reading every 15 seconds);
- the lag (delay) of the geo-secondary, from `sys.dm_geo_replication_link_status` (`replication_lag_sec`);
- checkout p95 latency (95 of 100 requests are faster than this), from app metrics through a simple "brake" endpoint (URL).

If any value crosses its limit (illustrative: log above 60%, lag above 5 seconds, checkout p95 above 250 ms), the job doubles its delay. When all are fine for a minute, it halves the delay.

**The maths** (illustrative numbers):
- 2 billion rows ÷ 10,000 per batch = 200,000 batches.
- Each batch takes about 0.3 seconds, plus a 0.4-second delay on average. That is 0.7 seconds.
- 200,000 × 0.7 seconds is about 39 hours.

ShopScale let it run all the time. The brake made it very slow in the busy evening and fast overnight. It finished in a little under three days.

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

*About four and a half weeks from the first DDL to the last. The dates are only examples; read them as "week 1 of month 8" onwards.*

> **Boundary check:** slowing the job protects users, sometimes at a big cost in time. If the brake stays on all day, the backfill can take weeks. That is the choice you make. Also, batches stay small only if the key values have few gaps. A range with many gaps may hold almost nothing, or a skewed range far more than planned.

**Edge cases and exceptions:**

- **Lock escalation on SQL Server without optimized locking.** One 10,000-row `UPDATE` takes more than 5,000 row locks. It may become a table lock that blocks checkout. Azure SQL Database's optimized locking avoids this by holding one lock per transaction. Without it, keep batches under about 4,000 rows, or measure escalation before you start.
- **Gaps and uneven keys.** Gaps in identity (auto) numbers make some batches empty, which is cheap. A range full of merchant 40017's lines can be large and slow. Choose batch size by rows changed, and adjust as you go.
- **Readable secondaries (read-only copies) are affected too.** Every batch is replayed on every copy. A reporting copy that falls behind gives old reports. Include its lag in the brake.

A PostgreSQL backfill has one extra cost: **every updated row becomes a new row version**.
- Backfilling `unit_price_usd` on 2 billion rows writes 2 billion new tuples (row versions). It leaves 2 billion dead ones for autovacuum.
- A **HOT** update skips index changes. It needs an unindexed column and free room on the page. Otherwise every index also gets a new entry.
- Keep batches small. Let autovacuum keep up between them (watch `n_dead_tup` in `pg_stat_user_tables`).
- Consider a lower `fillfactor` (how full each page is filled) before a big backfill, so HOT updates have room.
- `fillfactor` applies only to pages written after you set it. So it helps new pages and a later rewrite, not the existing table by itself. See [HOT updates and fillfactor](#db-postgres-mvcc/h-hot-updates-and-fillfactor-the-update-that-skips-the-indexes).
- [Chapter 5](#db-postgres-mvcc) explains why bloat (wasted space) follows.

### Shadow tables: when the shape changes too much

Expand and contract in place works when you add columns or tables. Sometimes the table's **basic physical design** must change. Examples are a new clustered key, or a new primary key type.

Others are moving from a random GUID key to an increasing number, or partitioning a heap (a table with no clustered index). You cannot "add a second clustered index". For these, you build a **shadow table**: a full copy with the new shape, kept up to date, then swapped in.

**In plain English:** when the table itself must change shape, build a full new copy beside it. Keep the copy up to date while you fill it. Then switch the names in one moment.

**The everyday analogy:** building a new house next door while you still live in the old one. Post goes to both. Then you move the furniture in one afternoon.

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

*The copy job moves the old data. The sync moves new changes. Only the swap needs Sch-M. MySQL online-schema-change tools work this way, and on SQL Server you build it yourself.*

The swap is one short transaction that renames both tables:

```sql
SET LOCK_TIMEOUT 3000;
SET XACT_ABORT ON;
BEGIN TRAN;
  EXEC sp_rename 'dbo.Payouts', 'Payouts_old';
  EXEC sp_rename 'dbo.Payouts_v2', 'Payouts';
COMMIT;
```

Things to watch:
- Foreign keys that point at the old table, permissions, triggers, statistics and plans in Query Store (the saved query history) all need handling.
- The sync triggers must be removed (or reversed) at the same time.
- If both tables have **identical** structure and are on the same filegroup (storage group), `ALTER TABLE ... SWITCH` is a cleaner metadata-only swap. It supports `WAIT_AT_LOW_PRIORITY`.

In PostgreSQL, the `pg_repack` extension (add-on) does this automatically for a same-shape rebuild: a log table filled by triggers, a copy, and a short ACCESS EXCLUSIVE swap. PostgreSQL 19 builds in **`REPACK (CONCURRENTLY)`** to rebuild a bloated table without a long exclusive lock.

Check the current docs for its options, and which extensions your Azure Database for PostgreSQL flexible server version allows. For a *different* shape, you still build the shadow table yourself, often using logical replication (copying row changes) or triggers to sync.

> **Watch out!** A shadow table doubles the table's storage until the old one is deleted. On Azure SQL, it doubles the log of every write during the sync. Before you start (not at 80% copied), check you have room for maximum size, log speed and tempdb.

> **Boundary check:** the swap is instant, but things tied to the *old* table's internal id do not move. Foreign keys, permissions, triggers and Query Store history stay with the renamed old table. For example, a report user who could read `dbo.Payouts` yesterday is refused today, because nobody gave the permission on the new table. Plan each one, and practise the swap on a restored copy.

**Edge cases and exceptions:**

- **The copy and the sync can clash.** The batch copy may insert a row the trigger already inserted. Make both writes upserts using the primary key, and let the trigger's (newer) value win.
- **Identity values need reseeding (resetting the next number).** The shadow table may have its own auto numbers. Then set its start above the live table's current value before the swap. Otherwise new rows clash with copied ones.

### Cosmos DB: schema evolution without `ALTER`

**In plain English:** Cosmos DB lets you write any shape. So your code must know which shapes exist.

Cosmos DB for NoSQL never asks for a schema. So teams may think they have none. They do.

It lives in the app code that reads documents, and it changes each time a property is renamed. Vivek's catalogue and cart team met this in month 8 too. The payments rounding work meant cart lines had to move from `price` to `unitPriceUsd` plus a `currency`.

The Cosmos DB pattern has three parts:

1. **Give every document a version.** Add a `schemaVersion` property. A document without it is version 1.
2. **Upgrade on read, write the newest.** The data access code reads any version, converts it in memory to the current shape, and always writes the current version. Most active documents update themselves the next time they are used. This is **lazy migration**.
3. **Backfill the rest with the change feed.** A change feed processor (a job that reads the feed) starts from the beginning of the container. It sees the latest version of every item. It upgrades each old item and replaces it **with an `If-Match` ETag condition** (replace only if unchanged). So a user's update at the same time wins, and the backfill skips that item.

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

*Lazy migration handles active documents. The change feed handles the rest. The processor's own writes appear in the feed again, so it must skip version-2 items.*

**The everyday analogy:** a country changes its passport design. Old passports stay valid. Each is replaced when its owner renews (lazy migration). Before old ones expire, the office writes to everyone who has not renewed (the change feed backfill).

**A worked example: one cart line, before and after.**

| | Version 1 | Version 2 |
|---|---|---|
| Document | `{"sku": "77120", "quantity": 1, "price": 249.99}` with no `schemaVersion` | `{"sku": "77120", "quantity": 1, "unitPriceUsd": 249.99, "currency": "USD"}` with `"schemaVersion": 2` |
| Who upgrades it | The cart service on its next write, or the backfill | Nobody; already current |
| What a reader does | Treats missing `schemaVersion` as 1 and maps `price` to `unitPriceUsd` | Reads it directly |

Cosmos details that matter:

- **RU cost.** RU (request unit) is the price of work in Cosmos DB. Rewriting a document costs write RUs based on its size and indexed properties. Backfilling millions of documents shows up on Ashok's bill. Mark backfill requests **low priority** using **priority-based execution** (GA, meaning fully released; provisioned throughput only, not serverless). Then user traffic is slowed last when the container is busy.
- **Partial updates.** The patch API can add or rename a property without sending the whole document, so less data is sent. The write is still not free. Check the current docs for how patch is charged.
- **Changing the partition key** (the property that spreads data) used to mean "create a new container and copy". **Changing partition keys** is now GA (announced 2026-06-02). Before using it on a large container, check the current docs for how it runs, its cost and its requirements.
- **Deletes during a container-to-container copy.** The default **latest version** change feed mode does not show deletes. The **all versions and deletes** mode (GA for NoSQL on 2026-06-02) does. But it needs continuous backup, and covers only changes within the backup period.

[Chapter 8](#db-cosmos-modeling) covers design choices such as which data to put inside a document. [Chapter 7](#db-cosmos-partitioning) covers partition keys and RU costs.

> **Boundary check:** lazy migration never finishes by itself. Documents that nobody uses stay at version 1 for ever. Every reader must accept every version that still exists. Delete the version-1 code only after the backfill has run and a query for `schemaVersion` below 2 returns nothing.

**Edge cases and exceptions:**

- **An old app version can downgrade a document.** App N-1 reads a version-2 cart, does not know `unitPriceUsd`, and writes the cart back. The property can disappear. Keep unknown properties when reading (an extension-data dictionary), or make sure N-1 is gone before any version-2 write.
- **Queries and stored procedures use property names.** A query on `c.lines.price` silently misses version-2 documents. Search queries, stored procedures and triggers for the old name before switching.

> **Mini-challenge:** the backfill processor upgrades a cart and gets `412 Precondition Failed`. Should it re-read the cart and try again?
>
> <details><summary>Answer</summary>
>
> No. A 412 means someone changed the cart after the processor read it. With app N live, that change wrote version 2, so the cart is already upgraded. The new version also comes through the change feed. The processor sees version 2 and skips it. Retrying would only spend RUs to learn the same thing.
>
> </details>

### Feature flags and deploy ordering

**In plain English:** you can undo a code release in a minute, but not a deleted column. So when adding, the schema goes first. When removing, the schema goes last.

The schema and the app change at different speeds, and **the database is the one you cannot roll back**. You can release the previous app version in a minute. You cannot bring back a deleted column by releasing code. This gives the order rule:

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

*Flags make risky moments, like switching reads, instant to undo. Releases make permanent moments, like deleting, planned and late.*

How ShopScale set it up:

- **Flags in Azure App Configuration** with .NET feature management. Changing a flag needs no new release and is recorded. The flag names match the change: `orderlines.read-unitpriceusd`, `orderlines.read-fulfilment-table`.
- **Migrations run as a separate pipeline step**, never when the app starts. Forty pods each calling `Database.Migrate()` at start means forty schema changes racing each other. (On AKS, Azure's Kubernetes service, this is usually a job that runs before the release; see the [Kubernetes track](#k8s-gitops).)
- **Each step has a check.** The expand step scans the migration for risky commands. The backfill step checks the app versions running. The contract step checks the waiting period and needs approval from Rahul or Nisha.
- **Remove flags after contract.** A flag left behind becomes a second code path that nobody tests.

"And if something breaks at night?" asks Kiran. "What do I do?"

"If the last step was a flag, turn it off," says Rahul. "If it was a release, roll it back."

"And if it was the `DROP`?"

"Then call me. I'll bring a backup, and a lot of time."

**The everyday analogy:** changing a stage set in a theatre. New scenery comes on behind the curtain first. Actors move to it on a signal (the flag). Old scenery leaves only after the scene is played. Remove the old set first, and the actors walk into an empty stage.

> **Boundary check:** a flag can switch reads instantly. It cannot switch the data. If reads move to `UnitPriceUsd` before the backfill is verified, users see wrong prices. Flags let you undo a risky step. They do not make a wrongly timed step safe.

**Edge cases and exceptions:**

- **Flags are cached.** App Configuration clients refresh every so often. So pods switch over seconds or minutes, not all at once. For a while, some read old and some read new. For example, a shopper reloads the page and the price now comes from the other column. Both must be correct.
- **Several services, one table.** If the fraud service also reads `Price`, it needs its own flag or release before the contract. The table has one schema, but its readers release at different times.

> **Try this yourself:** take your team's last three schema changes. For each, draw the compatibility table (schema versions down the side, app versions across). Does any cell say "breaks" for an app version that could have run during the release or a rollback? Then you had a zero-downtime bug that just did not happen.

### Deployment tools can drop what they don't know

Some deployment tools compare your **model** (the files that describe the database) with the real database. Then they change the database to match. Anything that exists only in the database may look unwanted.

A DacPac is such a package, and SqlPackage publishes it. Its option `DropIndexesNotInSource` is on by default. So an index made by hand, or by a later script, can be removed by the next release. Vector indexes need a recent SqlPackage release, so check that your pipeline's version supports them. Losing one gives no error: searches stay correct but scan every row, and get much slower.

Put every object in the model where you can. For the rest, set the drop option to off, or create the object in a step after the publish. Read the deploy script or report before release, and stop the pipeline when it says `DROP`. Afterwards, check that the important indexes exist.

Before you change the pipeline, try it on a copy. Create one extra index by hand, run the deployment, and look for the index afterwards. If it has gone, your settings are not yet safe.

### Rebuilding wrong totals while the system stays open

Summary tables are **derived data**: you can calculate them again from the source. An old bug may have made some totals wrong. Emptying the table and filling it again leaves users with empty or half numbers.

First measure the damage. Compare source and summary day by day, on a readable copy. If only a few days differ, rebuild only those days. If all must change, fill a **new table** beside the old one, in small batches.

The hard part is data that arrives during the rebuild. Pick a border, such as the last entry number that is fully committed. Pause the writer briefly to read it. Then the live writer adds newer entries to both tables, and the backfill loads everything up to the border. Make each batch safe to repeat. Compare both tables, then switch readers, and keep the old table until you're sure.

For example, ShopScale could rebuild daily payout totals into `PayoutTotals_New` while the old table still serves merchants. When every day matches the source, one short rename or view change switches the readers.

### Changing thousands of databases without stopping halfway

With one database, a migration works or fails. With thousands, some will fail while others succeed. Plan for a mixed state that lasts days.

Think of changing the locks in every flat of a large estate. Some tenants are out, so old and new keys must both work for a while.

Build the rollout like this:

1. **Make the script safe to run again.** It checks what already exists before it changes anything.
2. **Record each database.** Store its version, state, start time and error.
3. **Release in waves.** Try a few test tenants, then 1%, then larger groups.
4. **Set a stop rule.** For example, pause the wave if errors pass a small limit.
5. **Retry only the failures**, after you read the reason.
6. **Keep the app compatible** with the old and new shape until the last database is done.

The last point is the most important. Use expand and contract: add first, switch later, remove at the end. Then a halted rollout is annoying, not an outage.

This table shows a progress record, with numbers for illustration.

| State | Databases | What to do |
|---|---|---|
| Done | 1,840 | Nothing |
| Failed | 12 | Group by error message |
| Waiting | 3,148 | Hold until failures are understood |

Tools such as Azure SQL elastic jobs can run scripts across many databases. Check the current docs for how they handle retries and results.

The mistake is to restart from the first database. That wastes hours, and unsafe steps may run twice. Don't remove the old column until your record shows every database finished.

### Finding every writer before you switch reading

During a move to a new column, the app writes both columns. If the two still differ, something else writes only one of them.

Think of a family that keeps two calendars. One person still writes only in the old one.

The app is rarely the only writer. Look for these:

- imports and nightly jobs;
- stored procedures and triggers;
- support scripts run by hand;
- other services and reporting tools with write rights.

Start with the rows that differ. Look at the change time, the user and any pattern, such as one department or one hour. If the table doesn't record who changed it, add auditing for a short time.

This query lists the rows that don't match.

```sql
SELECT PatientId, Phone, PhoneNew, ModifiedAt, ModifiedBy
FROM dbo.Patient
WHERE ISNULL(Phone, '') <> ISNULL(PhoneNew, '');
```

A **trigger**, code that the database runs after a change, can copy the value for every writer. Handle both directions with care, and handle many rows in one statement. Fixing each writer is cleaner, and the trigger protects you meanwhile.

Then repair the old differences. Decide which column is right for each case, because the newest change may sit in either one. Compare again every day.

Switch reading only after the count stays at zero through a full business cycle, such as a month-end. The mistake is to copy old over new and call it done. You may overwrite correct data.

## Boundaries, trade-offs and anti-patterns

This extra care takes weeks. So first find out where it is worth it.

### When to use it

- Use **expand and contract** for any change to a table that is large or hot (busy, used in checkout or payment). ShopScale's line for large is over 10 million rows or over 10 GB. Also use it for **every** rename, type change or removal, whatever the size. This is because callers break even when the engine does not.
- **Online and resumable index operations** for every index create or rebuild on a production table in Azure SQL. **`CREATE INDEX CONCURRENTLY`** for every index build on a production PostgreSQL table.
- **Shadow tables** when the physical design changes: clustered key, partitioning method, or primary key type.
- **Versioned documents with lazy migration** for every Cosmos DB shape change, plus a change feed backfill when old documents must be upgraded by a date.
- **Lock timeouts with retries** on every DDL session, in every engine, always.

### When NOT to use it

"Four releases," says Amit, "to change a list with 20,000 rows?"

"No," says Rahul. "One `ALTER` with a lock timeout, and then we have lunch."

- **Small, rarely used tables.** A 20,000-row reference table can take a direct `ALTER` with a lock timeout. Four releases for a small lookup table is extra ritual, not safety.
- **Test databases you can rebuild.** If the database is rebuilt from scripts on each test run, expand and contract only slows you down.
- **When a maintenance window is really acceptable and cheaper.** Some office systems can be off for 30 minutes on a Sunday. Zero downtime costs weeks of engineering. Spend them where downtime costs more.
- **A new column that nothing reads yet.** Adding a nullable column with a lock timeout *is* the whole expand step. There is nothing to dual-write or backfill.

### Hard boundaries and costs

- **Storage about doubles during the change.** Both shapes exist until contract. Online index builds need space for the new index and sorting. Shadow tables need a full second copy.
- **Log volume is the real limit in Azure SQL.** The log speed limit caps any backfill, online rebuild or online `ALTER COLUMN`. On Hyperscale, the log service also feeds page servers (storage servers) and replicas. Plan backfills in days, not hours.
- **Replica and geo-secondary lag** grows with every batch. A backfill with no speed control silently breaks your RPO (the most data you accept losing). See [databases and messaging DR](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first).
- **PostgreSQL bloat.** Every backfilled row leaves a dead tuple. Plan for autovacuum, and maybe a later `REPACK (CONCURRENTLY)` or `pg_repack` run.
- **Dual-write code is temporary complexity.** Two write paths, a flag and a repair job. Remove them by a set date, or they stay for ever. For example, a new developer finds two price columns a year later and must guess which one is right.
- **Contract cannot be undone.** After the old column is deleted, going back means restoring a backup. Before every contract step, note the timestamp of a point-in-time restore point.
- **`WITH NOCHECK` constraints are untrusted.** They check new writes, but the optimiser ignores them. So it may not skip unneeded joins and partitions. Make them trusted at a quiet time.
- **Invalid indexes cost writes and help no reads.** Watch for them.

> **How to choose:** ask "how many rows, how busy, and does any caller use the old name?"
> - Small, quiet and only adding: one step with a lock timeout.
> - Large or busy, but only adding: expand only, with online index builds.
> - Rename, type change or removal on a large or busy table: all four steps.
> - Physical design change: a shadow table.
> - In every case, the DDL session gets a lock timeout.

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

*Nothing safe is free. The upper-left part of the chart is almost empty. That is why the lock timeout, the one cheap protection, matters so much.*

> **Mini-challenge:** choose the method for each. (a) Add a nullable `ReturnReason` column to the 400-million-row `dbo.Orders`. (b) Change `dbo.Currencies.Code` (2,000 rows) from `char(3)` to `varchar(3)`. (c) Move `dbo.Payouts` from a GUID clustered key to a `bigint`.
>
> <details><summary>Answer</summary>
>
> (a) One step. It only adds and is metadata-only, so the expand *is* the change. Use a lock timeout with retries. (b) Change it directly, with a lock timeout. It is small and quiet, so a rewrite takes milliseconds. But check any caller that relies on the padded (space-filled) `char` behaviour. (c) A shadow table. The clustered key decides how the table is physically stored. You cannot expand and contract a second one into place.
>
> </details>

## Cross-engine comparison

Start with the first row. In two of the three engines, one waiting change can hold up every query.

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

The three engines fail in different places.
- **Azure SQL** accepts most "add only" DDL, but waiting hurts. Its main dangers are the lock queue and the log speed limit.
- **PostgreSQL** has the best online constraint tools of the three (`NOT VALID` and `VALIDATE`). But its `ALTER COLUMN TYPE` is the most dangerous common command in either relational database. Every backfill also creates MVCC bloat.
- **Cosmos DB** has no locks to queue on. So the schema change moves fully into the app: versioned reads, safe-to-repeat upgrades and an RU budget.

"So I have no `ALTER` and no problem," says Vivek.

"You have the same problem in your code," says Nisha. "Somewhere an old cart still says `price`."

In all three, the release order and compatibility table are the same.

> **Mini-challenge:** the same backfill (fill a new column on 2 billion rows) runs on Azure SQL and on PostgreSQL. What should you watch first on each? What clean-up is needed afterwards?
>
> <details><summary>Answer</summary>
>
> **Azure SQL:** watch log write percentage (the log speed limit) and replica lag. Afterwards there is little to do, because rows are updated in place. A rebuild may be needed if rows grew and pages split. **PostgreSQL:** watch dead tuples, WAL (write-ahead log) volume and replica lag. Afterwards, autovacuum must clean 2 billion dead tuples. A `REPACK (CONCURRENTLY)` or `pg_repack` run may be needed if the table bloated.
>
> </details>

## Scripts and Azure tuning

These scripts check a migration, find the blocker, backfill in batches and build indexes safely.

> [!CAUTION]
> Since EF Core 10, pending migrations are not all in one transaction. Make each one safe on its own.

### 1. T-SQL: classify a migration before it runs

A simple pipeline check. It does not truly read SQL. It only marks patterns that need a person to look.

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

This is what Kiran needed at 14:09: the source of the blocking chain, not the blocked sessions.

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

In production, ShopScale runs the loop from an outside job, so it can also read geo-lag and checkout latency. The shape is the same: key range, a condition that is safe to repeat, checkpoint and brake.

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

The runner does the retry. On SQLSTATE `55P03` (lock not available), it waits a random short time and tries again, up to a limit.

### 6. PL/pgSQL: a batched backfill that commits as it goes

Procedures (not functions) can `COMMIT` between batches. Call them with `CALL` outside a transaction block.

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
DROP INDEX CONCURRENTLY IF EXISTS events.ix_page_views_2026_08_tenant_ts;   -- remove any invalid leftover
CREATE INDEX CONCURRENTLY ix_page_views_2026_08_tenant_ts
  ON events.page_views_2026_08 (tenant_id, viewed_at);              -- one partition at a time, one name each

SELECT phase, blocks_done, blocks_total, tuples_done, tuples_total
FROM pg_stat_progress_create_index;
```

Before you start, look for long transactions that will make it wait:

```sql
SELECT pid, state, now() - xact_start AS xact_age, left(query, 80) AS query
FROM pg_stat_activity
WHERE xact_start < now() - interval '5 minutes'
ORDER BY xact_start;
```

### 8. Flyway and Liquibase: non-transactional steps

By default, both tools run each migration inside a transaction. That breaks `CONCURRENTLY`.

```sql
--liquibase formatted sql
--changeset shopscale:042-add-index-concurrently runInTransaction:false
SET lock_timeout = '3s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS ix_entries_batch ON ledger.entries (settlement_batch_id);
--rollback DROP INDEX CONCURRENTLY IF EXISTS ledger.ix_entries_batch;
```

For Flyway, a config file next to `V42__add_index_concurrently.sql` sets `executeInTransaction=false` (outline only: check the current Flyway docs for your edition and version). In both tools, keep expand and contract in **different** versioned migrations, shipped in different releases. Never edit a migration that has already run anywhere.

### 9. EF Core 10: safe migrations

EF Core 10 no longer puts **all** pending migrations in a single transaction. This reverses the EF Core 9 behaviour. It is good for zero downtime, because one slow migration no longer holds locks for all the others.

But if something fails halfway, earlier migrations stay applied. Make each migration safe on its own. Check the current docs for exactly how each one is wrapped.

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

Pipeline rules ShopScale now follows:

- Make a script with `dotnet ef migrations script --idempotent`, or a bundle (a runnable file) with `dotnet ef migrations bundle`. Review the **SQL**, not the C#. Run it as its own pipeline step.
- Never call `Database.Migrate()` when the app starts.
- Watch for **renames that EF reads as delete-and-add**. If EF does not detect a property rename, the generated migration deletes the column and its data. EF warns about possible data loss. Treat that warning as a failed build.
- EF Core 10 has a built-in `json` column type. When you target Azure SQL or compatibility level 170, the **next** migration changes existing `nvarchar` JSON columns to `json`, unless you turn this off. That is a type change on a possibly large table. Review it like any other.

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

This needs Azure SQL diagnostic settings that send blocking and resource data to Log Analytics. This is an outline only. Check the current docs for category and column names in your setup:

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

- [ ] Every DDL session sets a lock timeout (`SET LOCK_TIMEOUT` or `lock_timeout`), and the runner retries with jitter.
- [ ] Each command is sorted: metadata-only, scan or rewrite. Scans and rewrites on large or busy tables are rejected. Use expand and contract instead.
- [ ] Index builds use `ONLINE = ON` (and `RESUMABLE = ON` for big ones) in Azure SQL, and `CONCURRENTLY` in PostgreSQL.
- [ ] A nightly check alerts on invalid PostgreSQL indexes, and on resumable operations paused for more than a day.
- [ ] Every change has a written compatibility table for schema versions against app versions N-1, N and N+1.
- [ ] Expand, dual-write, backfill, read switch, stop-old and contract are separate steps that can each be undone.
- [ ] The backfill starts only when zero app N-1 instances remain, and ends with verify and repair.
- [ ] Backfills use key-range batches, are safe to repeat, save checkpoints, and slow down based on log rate, replica lag and user delay.
- [ ] Contract waits for a soak that includes a busy period. A restore timestamp is noted before it runs.
- [ ] Migrations run as a pipeline step, never when the app starts.
- [ ] EF Core migrations are reviewed as SQL. Data-loss warnings fail the build. JSON column type changes are reviewed.
- [ ] Cosmos DB documents carry `schemaVersion`. Readers accept every live version. Backfills use ETags and low priority.
- [ ] You know whether ADR is on for every SQL Server database where you may need to stop a long change.
- [ ] Before any `DROP`, search Query Store or `pg_stat_statements` for queries still using the old column.

## War stories

These short stories show what went wrong elsewhere. Each one ends with a lesson you can reuse.

> **War story:** *The index that cost twice and never helped.* A release job ran `CREATE INDEX CONCURRENTLY` on a busy PostgreSQL table. The job had a five-minute time limit. The job was stopped at minute five. The build was cancelled and left an invalid index. The next release's `IF NOT EXISTS` saw the name and skipped it. For four months, every insert updated an index the query planner would not use. The slow query stayed slow. **Lesson:** `IF NOT EXISTS` checks only the name, not `indisvalid`. Remove invalid leftovers first, and alert on them every night.

> **War story:** *The column no app used.* A team did a perfect expand and contract to rename a column. They waited a week and deleted the old one on a Monday. On Tuesday morning, the finance data warehouse load failed. A nightly ETL job, owned by another department, read the old column by name. It was in no application code repository. **Lesson:** before a contract, search the database's own query history. That is Query Store in SQL Server and Azure SQL, and `pg_stat_statements` in PostgreSQL. Look for every command that uses the old object. Cover at least one full month. The database knows its callers better than your code repositories do.

> **War story:** *The backfill that changed the RPO.* A backfill with no speed control ran on a geo-replicated Azure SQL database. It wrote log faster than the secondary copy could replay it. Lag reached tens of minutes. Nobody noticed until a practice drill for a regional failure. It showed that a failover then would have lost every order from the last half hour. **Lesson:** a backfill is a load test of your replication. Use replica lag in the speed control, not only CPU and log percentage. See [RPO and RTO](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything) for why that number is a promise.

## Interview corner

Say your own answer aloud first. Then compare it with the one below.

**Q1. An `ALTER TABLE ADD COLUMN` that should take milliseconds froze a production table for five minutes. What happened?**

The change was metadata-only, but it still needed the table's strongest lock: Sch-M in SQL Server, or ACCESS EXCLUSIVE in PostgreSQL. A long query held a lock that allows reads but conflicts with DDL (Sch-S, or ACCESS SHARE).

So the `ALTER` waited. Every new query waited behind it, because it cannot jump the queue. The fix is a lock timeout on the DDL session (`SET LOCK_TIMEOUT`, `lock_timeout`) with retries, `WAIT_AT_LOW_PRIORITY` where supported, and finding the long transaction. More cases like this are in [Tier 3](#db-interview-tier3).

**Q2. Walk me through renaming a column on a 2-billion-row table with zero downtime.**

- **Expand:** add the new column as nullable, metadata-only, with a lock timeout.
- **Dual-write:** release app N that writes both and reads the old one.
- **Backfill:** only after zero N-1 instances. Use key-range batches that are safe to repeat and save checkpoints. Slow down based on log rate, replica lag and user delay. Then verify and repair.
- **Switch reads** with a flag, step by step.
- **Stop old:** allow the old column to be empty, then release app N+1 that stops writing it.
- Make the new column `NOT NULL` online (or with `NOT VALID` and `VALIDATE` in PostgreSQL).
- Wait through a busy period.
- **Contract:** delete the old column and get the space back with an online resumable rebuild.

Every step before contract can be undone.

**Q3. What can go wrong with `CREATE INDEX CONCURRENTLY`?**

- It waits for old transactions, so an open session that does nothing can stop it.
- It cannot run inside a transaction block, so migration tools must be told.
- If it fails (cancel, deadlock, or duplicate in a unique build), it leaves an invalid index. Every write updates it, but it is never used. `IF NOT EXISTS` will not rebuild it.
- In a unique build, other transactions must follow the unique rule from the second scan. So inserts can fail before the build finishes.
- On partitioned tables, build on each partition and attach.

**Q4. How do you evolve a schema in Cosmos DB, where there's no `ALTER`?**

Give every document a `schemaVersion`. Readers accept every live version and upgrade in memory. Writers always write the newest.

For old documents nobody touches, a change feed processor reads from the beginning. It replaces old items using an `If-Match` ETag, so a user's write at the same time wins. It uses low-priority requests to protect users.

If the partition key itself must change, there are two options. Compare the GA change partition key feature with a container-to-container copy. Use all versions and deletes mode if deletes matter.

[Tier 3](#db-interview-tier3) has interview cases on the backfill race, investigating lock queues and a full 2-billion-row split. [Tier 1](#db-interview-tier1) covers lock types and isolation basics.

## Check your understanding

**1. An `ADD` nullable column is metadata-only. Why can it still cause an outage?**

<details><summary>Answer</summary>

It still needs Sch-M (or ACCESS EXCLUSIVE). If a long query holds Sch-S, the `ALTER` waits, and every later query waits behind it. The fix is a lock timeout with retries.

</details>

**2. What happens if the backfill starts while some app N-1 instances are still running?**

<details><summary>Answer</summary>

N-1 can update `Price` on a row after the backfill copied it, without changing `UnitPriceUsd`. Then the two columns differ. Start the backfill only with zero N-1 instances, and verify and repair before switching reads.

</details>

**3. In PostgreSQL, how do you make a column `NOT NULL` on a huge table without a long ACCESS EXCLUSIVE scan?**

<details><summary>Answer</summary>

Add `CHECK (col IS NOT NULL) NOT VALID`. Run `VALIDATE CONSTRAINT` (it takes SHARE UPDATE EXCLUSIVE, so reads and writes continue). Then run `SET NOT NULL`, which trusts the valid check and skips its own scan.

</details>

**4. A `CREATE INDEX CONCURRENTLY` was cancelled. The next deploy runs `CREATE INDEX CONCURRENTLY IF NOT EXISTS` with the same name. What do you get?**

<details><summary>Answer</summary>

Nothing new. An invalid index with that name exists, so the command is skipped. Writes keep updating an index the planner will not use. Remove it first with `DROP INDEX CONCURRENTLY` (or use `REINDEX INDEX CONCURRENTLY`), and alert on `indisvalid = false`.

</details>

**5. Why does ShopScale relax `Price` to nullable before app N+1 ships, and not after?**

<details><summary>Answer</summary>

App N+1 stops writing `Price`. If the column is still `NOT NULL`, every N+1 insert fails. Allowing empty values first works with both N (which still writes it) and N+1 (which does not).

</details>

**6. A 2-billion-row backfill on Azure SQL: throttle on CPU, log write percentage, or replica lag?**

<details><summary>Answer</summary>

Log write percentage and replica lag first, plus user delay. The log speed limit is the ceiling in Azure SQL. Uncontrolled lag silently makes your RPO worse. CPU is rarely the first thing a backfill uses up.

</details>

## Key takeaways

1. **Ask two questions for every DDL:** what lock does it need, and does it touch every row while holding it?
2. **Metadata-only is about work, not locks.** Every DDL session gets a lock timeout and retries.
3. **Expand, dual-write, backfill, contract.** Separate releases. All can be undone except the last. Every schema version works with app versions N and N-1.
4. **Backfills use key-range batches, are safe to repeat, save checkpoints and control their speed** by log rate, replica lag and user delay. They start only when every writer writes to both.
5. **Build indexes online by default:** `ONLINE = ON` and `RESUMABLE = ON` in Azure SQL, `CONCURRENTLY` in PostgreSQL. Watch for invalid or paused leftovers.
6. **EF Core 10 no longer puts all pending migrations in one transaction.** Review the SQL, run migrations as a pipeline step, and make each one safe alone.
7. **Cosmos DB has a schema. It lives in your code.** Give documents versions, upgrade on use, backfill with the change feed at low priority.

## Next steps

- [Chapter 10 · Zero-downtime cross-engine and cloud migrations](#db-cloud-migrations)
- [Chapter 4 · Concurrency, isolation levels, locking and deadlocks](#db-concurrency)
- [Interview bank · Tier 3, billion-row scale, deadlock forensics and zero-downtime migrations](#db-interview-tier3)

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
- Microsoft Learn: [DacFx and SqlPackage release notes](https://learn.microsoft.com/sql/tools/sqlpackage/release-notes-sqlpackage) (vector index support)
- Microsoft Learn: [Elastic jobs overview](https://learn.microsoft.com/azure/azure-sql/database/elastic-jobs-overview)
