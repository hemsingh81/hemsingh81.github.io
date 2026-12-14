---
title: Chapter 2 · Connecting operational databases safely: watermarks, CDC and integration runtimes
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: How OmniRetail Data stopped an hourly SELECT from locking the orders database and started seeing deleted rows, covering full and high-watermark loads and their blind spots, SQL Server Change Tracking vs CDC, PostgreSQL logical replication and slot bloat, Debezium into Event Hubs, Fabric mirroring, ADF self-hosted and managed VNet integration runtimes, and reading from replicas without hurting production.
---

## In short

Every analytics platform starts by reading from databases that were built to run the business, not to be read by analysts. Those **operational (OLTP) databases** take orders, reserve stock and update loyalty points thousands of times a minute. Your extraction job is a guest in their house. A good guest takes what it needs, leaves no mess and never blocks the door.

This chapter is about extracting change from OLTP systems safely and completely:

1. **Full loads** copy the whole table every time: always correct, and unaffordable once the table is big.
2. **High-watermark loads** copy rows whose `ModifiedAt` is past the last bookmark. They're cheap, but they **can't see deletes**, **miss rows committed late** by long transactions, and **trust a column** some code path will forget to update.
3. **Log-based capture** reads the database's own record of change. **SQL Server Change Tracking** records *which* rows changed, synchronously and lightly. **SQL Server CDC** reads the transaction log asynchronously and keeps every change with before and after values. **PostgreSQL logical replication** decodes the write-ahead log (WAL) through a **replication slot**, which can fill the disk if nobody reads it. **Debezium** turns any of these into events, and on Azure can write to **Event Hubs over the Kafka protocol**.
4. **Fabric mirroring** is the "zero-ETL" option: changes are merged into Delta tables in OneLake as often as every 15 seconds, with no pipeline to write.
5. **Integration runtimes** decide where the copying runs. A **self-hosted IR** sits inside the on-premises network and connects outbound only; a **managed virtual network IR** reaches Azure sources over **private endpoints**.
6. **Be a polite reader**: read from a replica, use snapshot isolation, and throttle.

Key facts to anchor on:

- Fabric mirroring is **GA** for Azure SQL Database, Azure SQL Managed Instance, SQL Server, Azure Database for PostgreSQL and more (as of 2026-11-19); **Azure Database for MySQL is still preview.**
- **Debezium 3.7.1.Final** (2026-11-06) is current, tested against PostgreSQL 14 to 18 with `pgoutput` and SQL Server 2017 to 2022.
- The **Event Hubs Kafka endpoint** (Standard tier and above, port 9093) is **at-least-once**; prefer Entra ID OAuth over SAS keys.
- In Fabric Data Factory, the SHIR becomes the **on-premises data gateway**, and ADF's managed VNet maps most closely to the **VNet data gateway**.

> 🔗 **Deep dive:** this chapter doesn't re-teach OLTP internals. For how the SQL Server log works, see [The transaction log: the ledger](#db-storage-internals/h-the-transaction-log-the-ledger). For PostgreSQL's WAL and MVCC, see [The write-ahead log: write the diary first](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first) and [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back). For locking and isolation, see [RCSI and snapshot isolation: reading old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions). For using CDC to *migrate* a database, see [Step 4: change capture and replication](#db-cloud-migrations/h-step-4-change-capture-and-replication).

## The 6:00 AM pipeline failure

### Month 1, Tuesday 11:00: checkout slows every hour

11:02 on a Tuesday, four weeks into the job. You're halfway through a coffee when the store operations channel lights up: a screenshot of the checkout page with a spinner that won't stop, and one line from the e-commerce team. "Is something running on the orders database? Baskets are timing out." Nobody has deployed since Friday. By 11:06 the spinner is gone and the graphs look innocent. You'll see the same spinner at noon.

The 6:00 AM job is fixed. Chapter 1's bronze, silver and gold layers run before 03:00, and Shubhangi Nerurkar's dashboard has shown one revenue number for three weeks. So the business asks for more: **hourly** sales, for the store operations team.

Dinesh Lokhande already has an hourly script. It was written for a stock report years ago, and it does what the first version of every extract does:

```sql
SELECT * FROM dbo.Orders WHERE ModifiedAt > @last_run;
```

It ran against a small table at night. Now it's scheduled hourly against `sql-omni-orders`, the Azure SQL Database behind the website, the app and the stores' order service. The `Orders` table has around 600 million rows.

On Tuesday at 11:00, the website's checkout latency jumps from 300 ms to 9 seconds for four minutes. At 12:00 it happens again. At 13:00 the e-commerce director phones Bharat Ketkar.

```mermaid
timeline
  title Month 1, the week the hourly extract met production
  section Tuesday
    11.00 : Hourly extract starts, checkout p95 jumps to 9 seconds
    11.20 : Umesh finds the extract at the head of a blocking chain
    12.00 : Same again, 1,400 abandoned baskets this hour
    13.10 : Extract disabled, hourly report goes dark
  section Wednesday
    09.30 : Finance finds 3,100 cancelled orders still counted as sales
    15.00 : Inventory team asks for ERP stock levels, ERP is behind a firewall
  section Thursday
    10.00 : Loyalty team asks for points changes, nobody has read access
  section Friday
    16.00 : You present one pattern per source to Bharat
```

*The extract worked perfectly at 02:00 for years. At 11:00, it was a different job.*

### 11:20: Umesh finds the head blocker

**Umesh Bendre** is the DBA for Azure SQL and PostgreSQL. He has spent years protecting production from reporting queries, and he's not surprised. He runs a blocking-chain query and finds the extract's session at the top: holding a shared lock on `dbo.Orders` at **table level**, with 212 sessions waiting behind it to insert or update orders.

Two things combined to cause it:

1. **`READ_COMMITTED_SNAPSHOT` was off.** Azure SQL Database turns RCSI on by default, but OmniRetail migrated this database from SQL Server years ago, and the vendor of the order service required RCSI off for a locking pattern in its code. So plain reads take shared locks, and writers wait for them.
2. **The query scanned.** There's no index on `ModifiedAt`. Reading 600 million rows to find 40,000 changed ones took 38 minutes, and partway through SQL Server **escalated** thousands of row locks to one table lock. From that moment, no order could be written until the scan moved on.

```mermaid
sequenceDiagram
  autonumber
  participant Ext as Hourly extract
  participant DB as sql-omni-orders
  participant Chk as Checkout service
  Ext->>DB: SELECT star FROM Orders WHERE ModifiedAt is after last run
  Note over DB: No index on ModifiedAt, full scan begins
  DB-->>Ext: Rows stream back slowly
  Note over DB: Row locks escalate to a table-level shared lock
  Chk->>DB: INSERT new order
  Note over Chk,DB: Blocked, waits for the shared lock
  Chk->>DB: UPDATE order status
  Note over Chk,DB: Blocked, 212 sessions queue up
  Ext->>DB: Scan moves past, lock released
  DB-->>Chk: Waiting writes complete, 9 seconds late
```

*Reading isn't harmless. Under locking read committed, a long scan is a long lock.*

Lock escalation and isolation levels are covered properly in the Databases track ([Lock escalation](#db-concurrency/h-lock-escalation)). What matters here is the lesson for a data engineer: **the cost of your extract is paid by the source**, in locks, CPU, I/O and memory, at the moment it runs.

> **Mini-challenge:** Umesh's first instinct is to add an index on `ModifiedAt` and put the hourly job back on. Does the index alone fix Tuesday?

<details><summary>Answer</summary>

It fixes the **blocking**, mostly. With an index the query seeks to about 40,000 rows instead of scanning 600 million, holds far fewer locks and is unlikely to escalate. It fixes **none** of Wednesday's problems: deletes stay invisible, the price job still skips the column and long transactions still commit behind the bookmark. It also adds a write cost to every order insert and update on the busiest table in the company, and the job still reads the primary. An index is a good first aid; it isn't a capture design.

</details>

### Wednesday: the 3,100 orders that never went away

On Wednesday, finance reconciles the month and finds **3,100 cancelled orders** still counted as sales in `gold.fact_sales`. Together they're worth about **$210K** (illustrative).

The order service doesn't mark cancelled orders. After 24 hours, an archival job **hard-deletes** them from `dbo.Orders` and moves them to an archive database. A watermark query asks "what rows have `ModifiedAt` after my bookmark?" A deleted row has no `ModifiedAt`. It has no anything. The extract never sees it leave, so silver keeps it forever.

Then Dinesh finds two more blind spots while investigating:

- A nightly **price correction job** updates `UnitPrice` with a set-based `UPDATE` that doesn't touch `ModifiedAt`. There's no trigger to set it. Those corrections never reach the lake.
- A batch import of marketplace orders runs in **one long transaction** that starts at 10:58 and commits at 11:07. Its rows carry `ModifiedAt` values from 10:58 to 11:06. The 11:00 extract can't see them (not committed yet), then advances its watermark to 11:00. The 12:00 extract asks for rows after 11:00 and skips everything stamped 10:58 to 11:00. About 2% of marketplace orders went missing every week.

### Wednesday afternoon: the ERP nobody can reach

At 15:00 the inventory team asks for stock levels from the **ERP**, a SQL Server 2019 instance in the distribution centre in Columbus, Ohio. It runs on a server that has never been on the internet. The firewall allows no inbound connections, and the network team (rightly) won't open one.

On Thursday the loyalty team asks for points changes from `psql-omni-loyalty`, an Azure Database for PostgreSQL flexible server. Nobody on the data team has access, and Umesh is wary: the last time a reporting tool connected to it, it held a transaction open for six hours and autovacuum stalled (the Databases track tells that kind of story in [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back)).

### Why the hourly extract made sense when Dinesh wrote it

When Dinesh wrote the script, `Orders` had 20 million rows, the extract ran at 02:00 when nobody was shopping, cancelled orders were kept with a status, and there was no marketplace. A `SELECT *` with a watermark was the simplest correct thing. It was correct.

The system changed around it. An archival job started deleting rows. A vendor turned RCSI off. A batch import started using long transactions. A price job skipped the timestamp. And someone changed the schedule from nightly to hourly without anyone checking what the query did to production at 11:00. None of those people were careless; nothing in the platform made them check. There was no inventory of extracts, no rule about where they could read from, and no way to capture deletes. That's what you fix this month.

### What you write on the whiteboard

On Friday you present one table to Bharat, Umesh and **Vrushali Dandekar**:

| Source | Today | Problem | Target pattern |
|---|---|---|---|
| `sql-omni-orders` (Azure SQL Database) | Hourly `SELECT *` with watermark | Locks, misses deletes, late commits and silent updates | **Change Tracking** now; **Fabric mirroring** evaluated for month 3 |
| Inventory tables, same database | Nightly full load | Slow, but small tables | Keep full load for tables under 1 GB |
| `psql-omni-loyalty` (Azure Database for PostgreSQL) | None | No access | **Logical replication with Debezium to Event Hubs**, with slot monitoring |
| ERP (on-premises SQL Server 2019) | None | Behind a firewall | **ADF Copy with a self-hosted IR**; **CDC** on the ERP for change capture |
| SaaS feeds | Files on SFTP | Fine | Keep; land in bronze as in Chapter 1 |

And one rule, which Umesh asks you to write at the top: **no extract reads from a primary OLTP database without the DBA's sign-off, a named owner and a documented cost.**

```mermaid
pie title Month 1 target, 500 source tables by ingestion pattern
  "Watermark, append-only tables" : 140
  "Change Tracking" : 120
  "CDC on the ERP" : 90
  "Full load, small tables" : 85
  "Logical replication via Debezium" : 40
  "Files and SaaS" : 25
```

*The 500 tables in `etl.ingestion_control`. No single pattern fits all of them; each one has to be chosen per table.*

## Under the hood

### Full loads, and why they stop scaling

**In plain English:** a full load throws away yesterday's copy and takes a fresh one. It's the simplest way to be right, and the most expensive way to stay right as the table grows.

A **full load** copies the entire table on every run and replaces the target. It's like counting every item in the warehouse each night to find out what changed: slow, but impossible to get wrong. Where the analogy breaks: a stock count is checked by people who notice a missing aisle. A full load trusts whatever the source returns, so an empty or half-finished read looks exactly like a warehouse that was emptied overnight.

Full loads have real virtues:

- **They see deletes.** A row that's gone from the source is gone from the copy.
- **They self-heal.** Any bug in a previous load is overwritten by the next.
- **They need nothing from the source**: no timestamp column, no triggers, no database features.

They fail on size. A full load reads every row, every run, from the source, across the network, and rewrites every row in the lake. Its cost grows with the **table**, not with the **change**. For OmniRetail's 85 small reference and inventory tables (stores, product categories, warehouses, under 1 GB each), full loads are still the right answer. For 600 million orders, they aren't.

> **Aha!** A full load into the lake doesn't have to be a destructive overwrite. Land each full snapshot in bronze as a new, dated set of rows, then compute the difference in silver: rows in today's snapshot but not yesterday's are inserts, rows missing from today's are **deletes**. It's how you capture deletes from sources that offer nothing else, and the cost is lake storage, not source load.

#### A worked example: catching a closed store with a snapshot diff

`dbo.Stores` has 1,180 rows (illustrative). It has no change capture, and nobody will add any for a table this small. Each night the full load lands a dated snapshot in bronze, and silver compares the last two by the key `StoreId`:

| Key | In Monday's snapshot | In Tuesday's snapshot | Silver concludes |
|---|---|---|---|
| 214 | Yes, "Dayton Mall" | No | **Delete**: the store closed, mark it inactive |
| 305 | Yes, "Akron East" | Yes, "Akron Eastgate" | **Update**: the row hash changed |
| 990 | No | Yes, "Columbus Outlet" | **Insert**: a new store |
| The other 1,178 | Yes | Yes, same hash | No change |

Three changes found, one of them a delete no watermark could ever see, and the source did nothing but answer one cheap `SELECT` at 02:00.

> **Boundary check:** a full load's cost grows with the table, not the change, so it has a ceiling: once the read or the rewrite no longer fits its window, or the source feels it, you've outgrown it. Snapshot diffs find deletes only at snapshot granularity: a row created and deleted between two snapshots is never seen.

**Edge cases and exceptions:**

- **The empty snapshot.** The source is mid-reload by its owner, or a permissions change returns zero rows, and the diff "deletes" every store. Guard the apply: refuse any diff that deletes more than a set share of rows (say 5%) and page instead.
- **No stable key.** Without a business key you can't tell an update from a delete plus an insert. Hash the whole row as a fallback, and accept that every edit looks like a replacement.
- **Small tables grow.** "Under 1 GB" today is a review date, not a promise. Record each table's size in `etl.ingestion_control` and alert when one crosses the threshold.

### High-watermark loads: the bookmark

**In plain English:** remember the newest change you copied last time, and next time ask only for rows newer than that. It's cheap because you read only the tail of the table.

A **high-watermark load** remembers the highest value it has seen of a column that only goes up, and next time reads only rows above it. It's a bookmark in a book that people keep adding pages to: you only read the new pages.

The watermark column is usually one of:

- a **last-modified timestamp** (`ModifiedAt`), set by the application or a trigger;
- an **ever-increasing key** (an identity column or sequence), which works only for append-only tables;
- a **`rowversion`** column in SQL Server, which the engine bumps automatically on every insert and update of that row, so application code can't forget it.

The extraction query looks like this, with the bookmark stored in `etl.watermarks` (Chapter 1):

```sql
SELECT OrderId, LineNumber, Quantity, UnitPrice, Status, ModifiedAt
FROM   dbo.OrderLines
WHERE  ModifiedAt >  @last_watermark
  AND  ModifiedAt <= @this_run_upper_bound;
```

Two details matter. The **upper bound** is fixed at the start of the run, so rows written during the extraction are picked up next time instead of half now. And the new watermark is that upper bound, saved **only after** the target commit, as Chapter 1 showed.

Watermark loads are cheap and simple, and for **append-only** tables (sales events, clickstream, audit logs) with an indexed, engine-maintained column, they're often the best choice. Lakeflow Connect's query-based database connectors (GA 2026-05-29 for SQL Server, PostgreSQL, Oracle, MySQL and others) and Fabric's Copy job both offer this pattern as a managed option, using a cursor column instead of CDC.

#### A worked example: the 12:00 run, with a lookback

Here is one run of the `OrderLines` watermark load with the 15-minute lookback described below (numbers illustrative):

1. The bookmark in `etl.watermarks` says **11:00:00**: the highest `ModifiedAt` the 11:00 run loaded.
2. The run fixes its upper bound **from the source**: `SELECT MAX(ModifiedAt)` returns **11:59:58**.
3. It reads from **10:45:00** (bookmark minus 15 minutes) to 11:59:58: **41,200 rows**, of which **2,900** were already loaded last hour.
4. The silver MERGE updates those 2,900 to identical values (no harm done) and inserts or updates the rest.
5. The marketplace batch stamped 10:58 to 11:06 and committed at 11:07 is now inside the window. Captured.
6. Only after the lake commit does the bookmark move to 11:59:58.

Now suppose the batch had started at 10:30 and committed at 10:55. Its rows stamped 10:30 to 10:45 sit outside every window. That is the lookback's limit in one line.

> **Boundary check:** a watermark is only as trustworthy as the column behind it. It's safe for append-only tables with an indexed, engine-maintained column, and it never sees deletes. A lookback narrows the late-commit gap but can't close it, and every minute of lookback is re-read on every run.

**Edge cases and exceptions:**

- **`NULL` in the watermark column.** `WHERE ModifiedAt > @x` never matches a `NULL`, so rows inserted by a path that leaves it empty are skipped for ever. Make the column `NOT NULL` with a default, or treat `NULL` rows separately.
- **Local time and daylight saving.** A `datetime` in local time repeats an hour every autumn, and the watermark skips or double-reads it. Store UTC, or use `rowversion`.
- **No index.** Without one, the cheap query becomes Tuesday's 38-minute scan. Check the plan before you schedule it hourly.

### Three ways a watermark lies

**The everyday analogy:** a teacher takes the register by ticking each child who walks past the desk. A child who leaves by the back door is never ticked out (a delete). A child who swaps seats without passing the desk is still recorded in the old one (an update that skips the column). And a child who was in the corridor when the register closed, then slips in, is marked absent all day (a late commit). Where the analogy breaks: the teacher can look round the room. A watermark query can't; it sees only the stamps.

A watermark answers "which rows have a newer stamp than my bookmark?" That's not the same as "what changed?" It differs in three ways, and Wednesday found all three.

```mermaid
flowchart TB
  Q["Watermark query<br/>ModifiedAt after bookmark"] --> D{"Row deleted<br/>since last run?"}
  D -->|"yes"| Miss1["Invisible<br/>no row, no stamp"]
  D -->|"no"| U{"Did the update<br/>set ModifiedAt?"}
  U -->|"no"| Miss2["Invisible<br/>stamp unchanged"]
  U -->|"yes"| L{"Committed before<br/>the bookmark moved?"}
  L -->|"no, long transaction"| Miss3["Skipped for ever<br/>stamp is behind bookmark"]
  L -->|"yes"| Ok["Captured"]
```

*Only one of four paths ends in "captured". Watermarks are fine for append-only data and dangerous for anything that's updated or deleted.*

**1. Deletes are invisible.** A hard-deleted row leaves nothing to query. Fixes, from weakest to strongest: ask the application to soft-delete (a status or `IsDeleted` flag, which is a schema change in someone else's system); compare full key snapshots periodically (the Aha! above); or use log-based capture, which records deletes as events.

**2. Updates that skip the column.** Any code path that updates a row without setting `ModifiedAt` is invisible: a bulk fix, a DBA's manual correction, a stored procedure written before the column existed. A trigger can enforce it, at a cost on every write. SQL Server's `rowversion` is maintained by the engine and can't be skipped, which makes it a much better watermark than a timestamp the application sets.

**3. Late commits.** A row's timestamp is set when the statement runs, but other sessions see it only when the transaction **commits**. If a transaction runs longer than the gap between your bookmark and now, its rows commit with stamps that are already behind your bookmark. The standard defence is a **lookback window**: read from `@last_watermark - 15 minutes`, and let the idempotent MERGE absorb the overlap. It shrinks the problem but can't eliminate it, because a transaction can always run longer than your window. Note that even `rowversion` has this problem: it's assigned at write time, not at commit time.

> **Watch out!** Watermarks using the extraction server's clock ("rows modified since I last ran at 11:00") are worse than watermarks using the data's own maximum ("rows after the highest `ModifiedAt` I loaded"). Clocks drift between servers, and time zones and daylight saving changes have eaten many hours of data. Always set the next watermark from the data, or from an engine value such as a change tracking version or a log sequence number.

The deeper point is that a watermark asks the **table** what changed. The only component that truly knows what changed, in commit order, including deletes, is the database's **log**. Everything that follows in this chapter reads the log, or something derived from it.

> **Boundary check:** these aren't rare bugs; they're the design. Any table that's updated or deleted by more than one code path will eventually trip at least one of them. Periodic key reconciliation detects the damage after the fact; only log-based capture prevents it.

> **Mini-challenge:** Dinesh proposes switching the `OrderLines` watermark from `ModifiedAt` to a new `rowversion` column. Which of the three lies does that fix?

<details><summary>Answer</summary>

Only the second. The engine bumps `rowversion` on every insert and update, so the price-correction job can no longer slip past. Deletes are still invisible, because a deleted row has no `rowversion` either. Late commits remain, because `rowversion` is assigned when the row is written, not when the transaction commits. It's a better watermark, not a change log.

</details>

### SQL Server Change Tracking: a ledger of which rows changed

**In plain English:** Change Tracking makes SQL Server keep a short list of which rows changed and how, so your job can ask "what's different since last time?" and get an exact answer, deletes included.

Think of **Change Tracking (CT)** as a sign-in book at the door of each table. Every time a row is inserted, updated or deleted, SQL Server writes the row's **primary key**, the kind of operation and a **version number** into an internal side table, **in the same transaction** as the change. It doesn't record the old or new values; just "row 1042 changed in version 88,211".

An extraction job then asks, "what changed since version 88,000?" and gets back a list of keys and operations. For inserts and updates it joins those keys to the live table to read the *current* values; for deletes it has the key, which is all it needs to delete the row downstream.

```mermaid
sequenceDiagram
  autonumber
  participant App as Order service
  participant T as dbo.OrderLines
  participant CT as Change tracking side table
  participant Job as Extraction job
  participant WM as etl.watermarks
  App->>T: UPDATE line 1042, DELETE line 1043
  T->>CT: Same transaction, record keys 1042 U and 1043 D at version 88211
  Job->>WM: Read last version, 88000
  Job->>T: Begin snapshot transaction
  Job->>T: CHANGE_TRACKING_CURRENT_VERSION gives 88400
  Job->>CT: CHANGETABLE CHANGES since 88000
  CT-->>Job: 1042 U, 1043 D, and others
  Job->>T: Join changed keys to current rows
  T-->>Job: Current values for 1042
  Job->>Job: Write upserts and deletes to bronze
  Job->>WM: Save 88400 after the lake commit
```

*CT tells you which keys changed and how. You read current values from the table, under snapshot isolation, so the version and the rows agree.*

What you need to know about CT:

- **Requires a primary key** on each tracked table.
- **Synchronous and light.** The cost is an extra small write per changed row inside the user's transaction. That's a real but usually modest write-path cost; measure it on your busiest tables before enabling it everywhere.
- **No history of values.** If a row changed five times since your last sync, you see one change and read the current value. For a lake copy, that's usually what you want. For "every price a product ever had", it isn't.
- **Retention is a cliff.** CT keeps changes for a retention period (2 days by default, set per database) and an auto-cleanup task deletes older ones. If your job falls behind by more than the retention, the versions it needs are gone. `CHANGE_TRACKING_MIN_VALID_VERSION` tells you the oldest version still available; if your bookmark is older, you **must** do a full reload of that table. Your job must check this every run, not hope.
- **Use snapshot isolation for extraction.** Microsoft's guidance is to read the current version and the changes inside a `SNAPSHOT` transaction, so the version number and the rows you read describe the same moment. That needs `ALLOW_SNAPSHOT_ISOLATION ON` on the database, and it reads row versions instead of taking shared locks, so it doesn't block writers.

For OmniRetail's `Orders` problem, CT is the quickest win: no new infrastructure, deletes captured, no dependency on `ModifiedAt`, and a cheap query. Umesh agrees on one condition: the extraction must read from a **replica**, which you'll see below.

#### A worked example: one hour of `OrderLines` changes

The bookmark is version **88,000**. During the hour, these things happen (illustrative):

| What the application did | What `CHANGETABLE(CHANGES ...)` returns |
|---|---|
| Line 1042 updated three times (quantity, then price, then status) | One row: `U`, key 1042, latest version |
| Line 1043 deleted | One row: `D`, key 1043 |
| Line 1077 inserted | One row: `I`, key 1077 |
| Line 1090 inserted at 11:10, deleted at 11:40 | One row for key 1090, reported as a change you must treat as a delete (check the current docs for exactly how an insert-then-delete is reported) |

The job joins the keys to the live table: 1042 and 1077 return current values; 1043 and 1090 return nothing, which is what the `LEFT JOIN` expects. It saves **88,400** as the new bookmark after the lake commit. Three writes to line 1042 cost the lake one row; that's the trade CT makes.

> **Boundary check:** CT tells you **that** a row changed, never **what it was before**. If the business ever asks "what was the price before the correction?", CT can't answer; you need CDC or a history table. And it puts a small write inside every user transaction on tracked tables, which is the one cost the order service feels directly.

**Edge cases and exceptions:**

- **Primary key updates.** Changing a key value looks like the old key leaving and a new key arriving, so silver must handle a delete and an insert from one statement. Check the current docs for how your version reports it.
- **`TRUNCATE TABLE`.** A truncate isn't logged row by row, so CT can't report each delete; the minimum valid version moves instead and every consumer must reload. Ask source owners to tell you before they truncate a tracked table.
- **Cleanup lag.** Auto-cleanup runs in the background, so changes older than retention may linger for a while. Never rely on that: the check against `CHANGE_TRACKING_MIN_VALID_VERSION` is the only contract.

> **Mini-challenge:** Line 1090 above was inserted and deleted between two runs, so the lake never saw it. The extraction now hands silver a delete for a key silver has never had. What must the silver MERGE do?

<details><summary>Answer</summary>

Nothing, quietly. The delete branch must apply only `WHEN MATCHED`, so an unmatched delete is a no-op, not an error and not an insert of an empty row. Write a test for it: "delete for an unknown key leaves silver unchanged". Otherwise you create ghost rows full of nulls.

</details>

### SQL Server CDC: reading the transaction log

**In plain English:** CDC keeps a full diary of every change to a table, with the values before and after, in the exact order the changes committed. You read the diary instead of the table.

**Change Data Capture (CDC)** works differently. Instead of a sign-in book written during each transaction, it hires a clerk who reads the **transaction log** after the fact and copies every change into a journal.

In SQL Server, that clerk is the **capture job**, which uses the same **log reader** as transactional replication. It scans the log for committed changes to tracked tables and writes them into **change tables** (`cdc.dbo_OrderLines_CT`), one row per change, with:

- `__$start_lsn`: the **log sequence number** of the commit, which orders changes exactly as they committed;
- `__$seqval`: the order within the transaction;
- `__$operation`: 1 = delete, 2 = insert, 3 = update (before image), 4 = update (after image);
- `__$update_mask`: which columns changed;
- every tracked column's value.

A **cleanup job** deletes change rows older than the retention period (by default **3 days**, 4,320 minutes; check the current docs for your version). On Azure SQL Database there's no SQL Server Agent, so CDC uses a built-in scheduler to run capture and cleanup.

```mermaid
flowchart LR
  subgraph oltp["ERP SQL Server, the source"]
    App["ERP application"] --> Log["Transaction log"]
    Log --> Tbl["dbo.StockLevels"]
    Log --> Cap["CDC capture job<br/>log reader"]
    Cap --> CT["cdc.dbo_StockLevels_CT<br/>change table"]
    Clean["Cleanup job<br/>retention 3 days"] --> CT
  end
  CT --> Fn["cdc.fn_cdc_get_net_changes<br/>from LSN to LSN"]
  Fn --> SHIR["Self-hosted IR"]
  SHIR --> ADF["Azure Data Factory"]
  ADF --> Lake["Azure Data Lake Storage<br/>bronze"]
```

*Capture runs asynchronously, after commit. The user's transaction never waits for it; the log just can't be truncated until capture has read it.*

What you need to know about CDC:

- **Full history, including deletes, in commit order.** You get every change with before and after values. That's what you need to rebuild SCD2 history, audit changes or feed an event stream.
- **Ordered by LSN, the database's own clock.** No clocks, no `ModifiedAt`, and no late-commit problem: a change appears in the log only when it commits, and its LSN reflects commit order. The LSN is the perfect watermark.
- **Net changes** (`cdc.fn_cdc_get_net_changes_...`) collapse many changes to one row per key over an LSN range. They need a primary key or unique index on the source table.
- **Asynchronous.** The user's transaction doesn't wait for capture; latency is usually seconds, and grows when the log reader falls behind.
- **The log can't truncate until capture reads it.** This is the big operational risk. If the capture job stops, the log grows (`log_reuse_wait_desc` shows `REPLICATION`) until the disk or the database's log limit is reached. A stopped capture job is a production incident in waiting.
- **Schema changes need care.** Adding a column to a CDC-enabled table doesn't add it to the existing capture instance. You create a second capture instance with the new column list, switch consumers to it, then drop the old one. A table can have at most two capture instances, which is exactly enough for that dance.
- **Supported** in SQL Server (Standard and Enterprise editions since 2016 SP1), Azure SQL Managed Instance, and Azure SQL Database (with tier requirements; check the current docs).

The Databases track shows CDC used for a live migration in [2. T-SQL: CDC on the payouts source](#db-cloud-migrations/h-2-t-sql-cdc-on-the-payouts-source). For analytics it runs forever, so its retention, monitoring and schema-change process need owners.

SQL Server 2025 adds **change event streaming** (preview), which streams changes from the engine to Azure Event Hubs without a capture table in between. It's worth watching; don't build on a preview feature for the ERP.

#### A worked example: one stock update, seen through CDC

At 14:02 the ERP moves 40 units of SKU `TBL-0091` in the Columbus warehouse from on-hand to reserved. One `UPDATE` produces two rows in `cdc.dbo_StockLevels_CT` (values illustrative):

| `__$start_lsn` | `__$operation` | `QtyOnHand` | `QtyReserved` |
|---|---|---|---|
| `0x0000A1F3...` | 3 (before) | 120 | 10 |
| `0x0000A1F3...` | 4 (after) | 80 | 50 |

Both rows share the commit's LSN. At 14:30 a second update moves 20 more. The hourly read asks `fn_cdc_get_net_changes` for the range: it returns **one** row for the key, operation 4, with the final values (60 and 70). The full-history function (`fn_cdc_get_all_changes`) would return all four rows, which is what you want for an audit of stock movements.

> **Boundary check:** CDC gives you the change, not the reason: it records that 40 units moved, not which order reserved them. It's only as healthy as the capture job, and on SQL Server that means SQL Server Agent must be running.

**Edge cases and exceptions:**

- **The empty range.** When nothing changed since the last run, the "from" LSN is past the "to" LSN and the change functions raise an error instead of returning no rows. Check `@from_lsn <= @to_lsn` first and return an empty result (the code in example 3 does).
- **`TRUNCATE TABLE` is refused** on a CDC-enabled table. An ERP purge job that truncates a staging table will start failing the day you enable CDC on it. Find those jobs first.
- **Big batch updates.** One statement that touches 5 million rows writes 10 million change rows (before and after). Change tables and capture latency spike together; size retention storage for the worst batch, not the average day.

> **Mini-challenge:** After Friday's ERP patching, SQL Server Agent doesn't restart. Nobody notices. What breaks, in what order?

<details><summary>Answer</summary>

First, nothing visible: the ERP keeps working. The capture job isn't reading the log, so change tables stop growing and `log_reuse_wait_desc` shows `REPLICATION`: the log can't truncate and keeps growing. The lake's next reads return no new changes, which looks like a quiet weekend. OmniRetail's 24-hour lag alert fires on Saturday evening, which is the first signal. Left alone, the log eventually fills its disk and the ERP stops accepting writes. That's why the lag alert exists, and why "Agent running" belongs on the post-patching checklist.

</details>

### Retention, log growth and the cost to OLTP

**In plain English:** both features keep changes for a limited time and then throw them away. If your reader is away longer than that, the changes it needed are gone, and the only way back is to copy the whole table again.

**The everyday analogy:** a shop's CCTV keeps seven days of footage and then records over it. If the manager is on holiday for ten days and comes back to investigate something from day one, the tape has already been reused. Nobody did anything wrong; the retention was shorter than the absence.

Both CT and CDC put cost on the source. Here's what Umesh needs to see before he'll sign off:

| | Change Tracking | CDC |
|---|---|---|
| What it records | Keys, operation and version | Every change with column values, before and after |
| When the cost is paid | Inside the user's transaction (synchronous) | After commit, by the capture job (asynchronous) |
| Write-path cost | Small extra write per changed row, in-transaction | None in-transaction; extra log reading and change-table writes afterwards |
| Storage cost | Small internal table, cleaned by retention | Change tables can be large; size with change volume times retention |
| Log impact | Minimal | Log can't truncate until capture reads it; a stalled job grows the log |
| History | Latest state only | Full history in LSN order |
| Requires | Primary key | Primary key or unique index for net changes; none for all changes |
| Retention default | 2 days | 3 days (cleanup job) |
| Falls behind retention | Must full-reload the table | Must full-reload the table |
| Best for | Keeping a lake copy current | History, audit, SCD2 from source, event streams |

*Defaults per Microsoft documentation at the time of writing; check the current docs for your version and tier.*

The single most important number is **retention versus your worst outage**. If the lake ingestion can be down for a long weekend (Friday night to Tuesday morning is about 80 hours) and retention is 2 days, you lose your change history and must full-reload. OmniRetail sets CT retention to **7 days** and CDC retention to **5 days** on the ERP, and alerts when any consumer's bookmark is more than 24 hours behind.

#### A worked example: sizing CDC on the ERP

The ERP's `StockLevels` table sees about **2 million updates a day** (illustrative). Each update writes two change rows (before and after) of roughly 200 bytes:

| Step | Arithmetic | Result |
|---|---|---|
| Change rows per day | 2,000,000 updates × 2 rows | 4,000,000 rows |
| Bytes per day | 4,000,000 × 200 bytes | about 800 MB |
| Held for retention | 800 MB × 5 days | about **4 GB** |

Four gigabytes on the ERP's data disk is the price of surviving a long weekend. With the default 3 days it would be about 2.4 GB, and the 80-hour outage above would wipe out the history.

> **Boundary check:** longer retention isn't free: it's more storage on the source, a bigger cleanup job and, for CT, a larger internal table to join against. It buys time to recover, not correctness: a reader that doesn't check the minimum valid version still loses data silently, however long retention is.

> **Mini-challenge:** OmniRetail plans to freeze the lake platform for **nine days** during a storage migration. CT retention on the orders database is 7 days. What are the options, and which would you pick?

<details><summary>Answer</summary>

Three options: raise CT retention to, say, 12 days before the freeze (cheap, reversible, but plan the extra side-table size with Umesh); keep a minimal extractor running that lands changes in bronze during the freeze (more moving parts); or accept a full reload of every tracked table afterwards (heavy on the source). Raising retention ahead of time is usually the right call. Whatever you choose, the minimum-valid-version check stays on, so a mistake fails loudly instead of quietly.

</details>

### PostgreSQL logical replication: WAL, publications and slots

**In plain English:** PostgreSQL already writes every change into its own log before doing anything else. Logical replication lets you read that log as a stream of row changes, and a slot makes sure the database keeps the log until you've read it.

PostgreSQL has no CDC feature by that name, because it doesn't need one. Every change is already written to the **write-ahead log (WAL)** before it's applied, so the database can recover after a crash. **Logical decoding** turns that low-level log (which says "these bytes changed on this page") into logical changes ("row with `member_id` 7731 in `loyalty.points_ledger` was inserted with these values").

Three pieces make it work. An analogy helps: think of the WAL as a **river** flowing past the database, a **publication** as a list of the fish you want, and a **replication slot** as a **net** anchored in the river that holds everything after a given point until you collect it.

1. **`wal_level = logical`.** The server must write enough information into the WAL for decoding. On Azure Database for PostgreSQL flexible server it's a server parameter, and changing it needs a restart (check the current docs for the exact parameter and any Azure-specific switches).
2. **A publication** lists which tables (and, since PostgreSQL 15, which rows and columns) to publish: `CREATE PUBLICATION omni_loyalty_pub FOR TABLE loyalty.members, loyalty.points_ledger;`.
3. **A replication slot** is a named, durable bookmark on the WAL, with an output plugin that formats the changes. `pgoutput` is built into PostgreSQL (version 10 and later), so nothing extra is installed; Debezium supports it, and managed services usually need `plugin.name=pgoutput` set explicitly. The slot remembers the last position its consumer **confirmed**, and PostgreSQL **keeps every WAL file after that position** until the consumer confirms more.

```mermaid
flowchart LR
  subgraph pg["Azure Database for PostgreSQL<br/>psql-omni-loyalty"]
    App["Loyalty service"] --> WAL["WAL<br/>wal_level logical"]
    WAL --> Pub["Publication<br/>omni_loyalty_pub"]
    Pub --> Slot["Replication slot<br/>debezium_loyalty, pgoutput"]
  end
  Slot --> Dbz["Debezium<br/>PostgreSQL connector"]
  Dbz -->|"Kafka protocol, port 9093"| EH["Azure Event Hubs<br/>evh-omni-cdc"]
  EH --> DBX["Azure Databricks<br/>bronze stream"]
  DBX --> Lake["Azure Data Lake Storage<br/>bronze and silver"]
  Dbz -.->|"confirms position"| Slot
```

*The dashed arrow is the one that matters. If confirmations stop, the slot holds WAL on the database's disk until someone notices.*

Things that catch teams out:

- **Updates and deletes need a replica identity.** By default PostgreSQL logs the old **primary key** for updates and deletes. A table without a primary key needs `REPLICA IDENTITY FULL` (which logs the whole old row, costing more WAL) or a unique index.
- **DDL isn't replicated.** Debezium notices a new column when the first row with it arrives, so bronze must cope (Chapter 1's rescued-data column); drops and renames need a coordinated change.
- **Sequences:** logical replication of sequences is new in **PostgreSQL 19** (released 2026-11-19; preview on flexible server at the time of writing).
- **Initial snapshot.** A new slot only sees changes from its creation onwards. Debezium takes a consistent **snapshot** of existing rows first, then streams from the slot. On a large table, that snapshot is a long-running read: plan it like any other heavy query.
- **Failover.** Historically a logical slot existed only on the primary and was lost on failover, forcing a re-snapshot. PostgreSQL 17 added failover slots that can be synchronised to a standby; flexible server has its own support for keeping slots across HA failover. Check the current Azure docs before you rely on either.

> **Boundary check:** logical replication streams **row changes in commit order**, and only for published tables. It doesn't send schema changes, it needs a replica identity for updates and deletes, and every slot is a promise the server must keep on its own disk.

**Edge cases and exceptions:**

- **Unchanged large values.** PostgreSQL stores big text and JSON values out of line (TOAST). An update that doesn't touch such a column doesn't log its value, so Debezium emits a placeholder for it (`__debezium_unavailable_value` by default). Silver must keep the old value when it sees the placeholder, or use `REPLICA IDENTITY FULL` on that table.
- **Huge transactions.** Changes are decoded and sent at commit, so a points recalculation that updates 3 million rows arrives as one burst when it commits, not gradually. Plan consumer capacity for the biggest batch job, not the average minute.
- **`REPLICA IDENTITY FULL` costs WAL.** Every update and delete logs the whole old row. On `points_ledger` it's an interim fix: add the primary key and switch back to the default.

### The slot that filled the disk

Here's the danger, and it's the one Umesh fears most. A replication slot **guarantees** that WAL is kept until its consumer confirms it. That's what makes it reliable. It's also what makes it dangerous: **if the consumer stops, the WAL keeps growing.**

The consumer can stop for dull reasons: Kafka Connect scaled to zero to save money, an expired credential, a crashed connector, a deleted deployment whose slot nobody dropped. It keeps every WAL segment after the slot's `restart_lsn`, and on a busy server that can be tens of gigabytes an hour. When the disk fills, the database stops accepting writes. A slot also holds back cleanup of old **system catalog** rows (its `catalog_xmin`), so catalog bloat grows alongside.

```mermaid
stateDiagram-v2
  [*] --> Active: consumer connected and confirming
  Active --> Inactive: consumer stops or disconnects
  Inactive --> Active: consumer reconnects and catches up
  Inactive --> Extended: retained WAL grows past max_wal_size
  Extended --> Active: consumer catches up
  Extended --> Lost: retained WAL passes max_slot_wal_keep_size
  Extended --> DiskFull: no cap configured
  Lost --> [*]: drop slot, re-snapshot the tables
  DiskFull --> [*]: database stops accepting writes
```

*With a cap, the worst case is a lost slot and a re-snapshot. Without a cap, the worst case is a production outage. Choose the cap.*

#### A worked example: a Friday-night outage, with and without the cap

Suppose `psql-omni-loyalty` writes about **2 GB of WAL an hour** and has **156 GB** of free disk (both illustrative). At 20:00 on Friday, an expired credential stops Kafka Connect:

| Time | Retained WAL | No cap | Cap of 64 GB, alerts as below |
|---|---|---|---|
| Fri 20:10 | 0.3 GB | Nobody knows | Alert: slot inactive for 10 minutes |
| Fri 22:30 | 5 GB | Nobody knows | Alert: 5 GB of consumer lag |
| Sat 06:00 | 20 GB | Nobody knows | Page: 20 GB |
| Sat 12:00 to Sun 04:00 | 32 to 64 GB | Disk filling | `wal_status` shows `extended`; past 64 GB it turns `unreserved` and the slot is **lost** |
| Mon 08:00 | 120 GB | 36 GB free; one busy sale away from a stopped database | Re-snapshot the two loyalty tables; database never at risk |

The defences, all of which OmniRetail applies:

1. **Cap retained WAL** with `max_slot_wal_keep_size` (PostgreSQL 13 and later). If a slot needs more than that, PostgreSQL invalidates it (`wal_status = 'lost'`) instead of filling the disk. You lose the slot and must re-snapshot, which is annoying; you keep the database, which is the point. PostgreSQL 18 also added `idle_replication_slot_timeout` to invalidate slots that sit unused for too long (check the current docs and Azure's supported parameters).
2. **Monitor every slot**: `active`, `wal_status`, and how far `confirmed_flush_lsn` lags behind the current WAL position, in bytes. Alert at a few gigabytes, page at a larger threshold. The query is in the code section.
3. **Heartbeats for quiet databases.** On a server with several databases, a quiet database's slot may not advance even though other databases are generating WAL, because no change in *its* tables arrives to confirm. Debezium's `heartbeat.interval.ms`, with a `heartbeat.action.query` that writes to a tiny heartbeat table, keeps the slot moving.
4. **Drop slots when you remove a consumer.** Decommissioning a CDC pipeline has two steps, and the second is `pg_drop_replication_slot`.
5. **Page on a stopped connector.** A connector that fails on one bad event stops confirming, and the slot starts to grow. Kafka Connect's task status must alert a person within minutes, not be found on Monday.

The Databases track explains why held-back horizons cause bloat in [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back). A replication slot is one of the "suspects" in that story; this is why.

> **Boundary check:** the cap protects the database, not the data. A lost slot means a full re-snapshot, and changes in the gap reach the lake only through that snapshot, so deletes during the gap show up as rows missing from the snapshot. Size the cap so a realistic outage (a weekend) fits under it.

> **Mini-challenge:** Kafka Connect is up and the slot shows `active = true`, but `consumer_lag` has grown for two hours. Which OmniRetail alert fires, and what's the likely cause?

<details><summary>Answer</summary>

Not the inactivity alert: the connector is connected. The 5 GB lag alert fires once lag passes 5 GB (two and a half hours at the example's 2 GB an hour). "Active but not advancing" usually means the connector is stuck: a task failed on one event it can't convert while the worker stays up, or the consumer can't write to Event Hubs. That's why OmniRetail alerts on **lag in bytes**, not only on `active`.

</details>

### Debezium into Event Hubs over the Kafka protocol

**In plain English:** Debezium reads each database's change log and rewrites every change as a standard message: "this row, before, after, when". Event Hubs is the post room those messages go through on their way to the lake.

**The everyday analogy:** a court stenographer records every word in the order it was spoken, and a news agency wires each line to subscribers. Where the analogy breaks: the wire is at-least-once, so a subscriber may read the same line twice after a hiccup and has to notice.

**Debezium** is an open-source set of CDC connectors. It reads PostgreSQL logical replication slots, SQL Server CDC change tables, MySQL binlogs, Oracle redo logs and more, and turns each change into a structured event with the row's **before** and **after** values, the operation (`c` create, `u` update, `d` delete, `r` snapshot read), and source metadata (LSN, transaction ID, commit time). Every source looks the same downstream, which is its biggest gift.

Debezium runs either **on Kafka Connect** (a cluster of workers that keeps its configuration, offsets and status in three Kafka topics, run on AKS, Container Apps or VMs) or as **Debezium Server**, a standalone application with a native **Azure Event Hubs sink** (`debezium.sink.type=eventhubs`).

**Azure Event Hubs** speaks the Kafka protocol on its Standard, Premium and Dedicated tiers, so a Kafka client (including Kafka Connect) can treat an Event Hubs **namespace** as a Kafka cluster and an **event hub** as a topic. Partitions, consumer groups and offsets map one to one. The endpoint is port 9093 with SASL_SSL, and authentication is either Entra ID OAuth (SASL OAUTHBEARER, recommended) or a SAS connection string (SASL PLAIN). The Messaging track covers this mapping in [Event Hubs — Kafka-shaped, Azure-managed](#messaging-kafka/h-event-hubs-kafka-shaped-azure-managed), and Entra ID setup for Kafka clients in [5. Kafka clients on the Event Hubs Kafka endpoint, with Entra ID](#messaging-kafka/h-5-kafka-clients-on-the-event-hubs-kafka-endpoint-with-entra-id).

```mermaid
sequenceDiagram
  autonumber
  participant PG as psql-omni-loyalty
  participant Dbz as Debezium on Kafka Connect
  participant EH as Event Hubs evh-omni-cdc
  participant Spk as Databricks bronze stream
  participant Lake as omni.bronze.loyalty_changes
  Dbz->>PG: Create slot, take initial snapshot
  PG-->>Dbz: Existing rows as op r
  Dbz->>EH: Produce snapshot events, key is member_id
  PG-->>Dbz: Streamed WAL changes, op c u d
  Dbz->>EH: Produce change events with LSN and commit time
  Dbz->>PG: Confirm flushed LSN, slot advances
  Spk->>EH: Read from consumer group, availableNow or continuous
  Spk->>Lake: Append raw events with offsets and metadata
  Note over Dbz,EH: At-least-once. Duplicates possible after a restart
```

*Debezium confirms the slot position only after Event Hubs has acknowledged the events, so nothing is lost; a crash between the two can resend events, so duplicates are possible.*

Design decisions that matter:

- **Key the events by the table's primary key** (Debezium's default). Event Hubs keeps order within a partition, so all changes to `member_id` 7731 arrive in order.
- **Expect duplicates.** Event Hubs is at-least-once, and Debezium may resend after a restart. Silver must MERGE on the primary key and only apply an event if its LSN is **newer** than the one already applied (code below). That's effectively-once, as in Chapter 1.
- **Deletes arrive twice by default**: a delete event, then a **tombstone** (key with a null value) used by Kafka log compaction. Your bronze reader should keep the delete event and can ignore tombstones.
- **Kafka Connect's internal topics must be compacted.** Event Hubs creates them automatically through the admin API when Kafka Connect starts.
- **Use a recent Debezium.** The Microsoft Learn tutorial for Debezium with Event Hubs is dated (Debezium 1.2 and `wal2json`). Use Debezium 3.7 with `pgoutput`.
- **Authentication.** Debezium connects to PostgreSQL with a password for a dedicated role with `REPLICATION` and `SELECT` on the published tables. Store that password in Key Vault, rotate it, and connect to Event Hubs with Entra ID rather than a SAS key wherever your Kafka client setup allows it.

Fabric offers a managed alternative for this path: **Eventstreams** can read CDC from Azure SQL Database, SQL Server on a VM, PostgreSQL and others, and a preview feature called **DeltaFlow** turns Debezium-style CDC events into analytics-ready tables. Eventstreams are also at-least-once.

#### A worked example: the restart that resent 50 events

Number the events 1, 2, 3 for simplicity. Debezium has sent events up to number 200 to Event Hubs, and Event Hubs has acknowledged them. Its last **committed offset**, the source position it saves periodically, covers event 150. The worker is then restarted for patching:

1. On restart, Debezium resumes from its committed offset, 150.
2. It sends the changes from 151 to 200 **again**. Event Hubs now holds two copies of each.
3. The bronze stream appends both copies; bronze is a faithful record, duplicates included.
4. The silver MERGE sees member 7731's change (event 180, carrying one LSN) twice. The first applies; the second fails the `s.lsn > t._source_lsn` guard and is ignored.

> **Boundary check:** Debezium plus Event Hubs guarantees order **per key within a partition**, never across tables or partitions. A tier change in `members` and the ledger entry that caused it travel in different event hubs and can arrive in either order, so don't join them in flight; join in silver after both have landed.

**Edge cases and exceptions:**

- **Event size.** Event Hubs caps the size of one event by tier. A row with a large JSON column can exceed it and stop the connector. Check the current limit and exclude or trim oversized columns.
- **Event Hubs retention.** Events expire after the hub's retention period, whether or not anyone read them. If the bronze stream is down longer than that, the events are gone and the slot has already moved on: recovery is a re-snapshot.

### Fabric mirroring: zero-ETL replication

**In plain English:** mirroring is change capture as a product. You choose the source and the tables, and Fabric keeps an up-to-date Delta copy in OneLake without you writing or running a pipeline.

**The everyday analogy:** a postal redirection. You don't drive back to the old house to collect letters; the Post Office forwards every one to your new address. Where the analogy breaks: the redirection still needs the old house's postman to do the work, and mirroring still runs a change mechanism on your source.

The patterns so far are all "build your own replication": choose a capture method, run a process that reads it, land the changes, merge them. **Fabric mirroring** is Microsoft's answer to "can the platform just do that for me?"

You point mirroring at a supported source. Fabric configures change capture on the source, takes an initial snapshot, then the source publishes changes (as often as every **15 seconds**) and a replicator **merges them into Delta tables in OneLake**. Each mirrored database gets a read-only **SQL analytics endpoint**, and Spark, Power BI (Direct Lake) and anything that reads Delta can query the tables. There's no pipeline to write, no watermark, no MERGE.

There are three kinds: **database mirroring** replicates data into Delta; **metadata mirroring** syncs a catalog and reads data in place through shortcuts (Azure Databricks, Snowflake); **open mirroring** lets any application write change data into a landing zone through public APIs.

What's GA, as of the Learn page dated 2026-11-19:

| Status | Sources |
|---|---|
| GA | Azure SQL Database, Azure SQL Managed Instance, SQL Server, Azure Database for PostgreSQL, Azure Cosmos DB, Oracle, SAP Datasphere, Snowflake (database and metadata), Google BigQuery, Azure Databricks (metadata), open mirroring, Fabric SQL database (automatic) |
| Preview | Azure Database for MySQL, Dremio catalog, SharePoint List |

*Oracle and SAP Datasphere went GA in March 2026; BigQuery in September 2026. Check the mirroring overview page for the current list and each source's limitations.*

How it's billed, without prices: on F2 or larger capacity, **replication compute doesn't consume capacity units**, a storage allowance for mirrored data scales with capacity size, and **queries** against mirrored data are charged normally. If the capacity is **paused, replication stops**. Mirrored tables are vacuumed automatically, with a default retention of 1 day for databases mirrored after mid-June 2025 (change it with `retentionInDays`). "Extended mirroring" (Change Data Feed and views on mirrored data) is a paid option.

Mirroring isn't free of trade-offs:

- **It still reads the source.** Mirroring uses a change mechanism on the source (for PostgreSQL, logical replication and a slot), so the DBA still needs to know and slot monitoring still applies.
- **Each source has limitations**: table counts, data types, tables without primary keys, features that can't coexist. Read the source's limitations page before promising anything.
- **It's a current copy, not history.** For SCD2 or audit you still need CDC, or Change Data Feed on mirrored tables through extended mirroring.
- **It lands in OneLake.** A Databricks lakehouse reads it through OneLake (Unity Catalog can use OneLake as an external location, in Public Preview at the time of writing).

At OmniRetail, Vrushali plans a month-3 pilot: mirror `sql-omni-orders` into a Fabric workspace and compare freshness, source impact and cost with the Change Tracking pipeline. If mirroring wins for orders, Change Tracking is retired for those tables. Chapter 6 ([de-warehouse-showdown](#de-warehouse-showdown)) covers the wider Databricks vs Fabric decision.

#### A worked example: what the month-3 pilot will measure

Vrushali writes the pilot's scorecard before it starts, so the result can't be argued after the fact:

| Measure | Change Tracking pipeline | Mirroring | Who signs off |
|---|---|---|---|
| Freshness at the lake, p95 | Measured over two weeks | Measured over the same two weeks | Shubhangi |
| Extra CPU and log on `sql-omni-orders` | Baseline | Same window, same load | Umesh |
| Hours of engineering per month to run it | Counted from tickets | Counted from tickets | Vrushali |
| Can it answer "as at last quarter end"? | With silver history | Only with extended mirroring | Kalpana |
| Monthly cost | Pipeline compute | Capacity share and queries | Swati |

The rule is written down too: mirroring wins if it's at least as fresh, no heavier on the source and cheaper to run, and history still has a home.

> **Boundary check:** mirroring is a **current-state copy** on a **running capacity**. Pause the capacity and replication stops; ask for last quarter and the 1-day vacuum retention means the mirror can't show it.

**Edge cases and exceptions:**

- **Unsupported shapes.** Tables without primary keys, some data types and some source features aren't mirrored, or not fully. Run the source's limitations list against your 40 tables before the pilot, not after.
- **The source still has a slot.** For PostgreSQL, mirroring uses logical replication, so the slot cap and alerts from this chapter still apply to a slot you didn't create.

> **Mini-challenge:** In month 4 the external auditor asks to see the orders table exactly as it was on the last day of the quarter. If orders had been mirrored with default settings, could you answer from the mirror?

<details><summary>Answer</summary>

No. The mirror shows **now**, and its Delta history is vacuumed after about a day by default. You'd need Change Data Feed through extended mirroring, captured from before the quarter end, or a silver table that keeps history (SCD2 or dated snapshots). Chapter 5 tells how OmniRetail answered the auditor with Delta time travel and retention settings ([Week 3: the audit and the vanished history](#de-delta-streaming/h-week-3-the-audit-and-the-vanished-history)).

</details>

### Integration runtimes: who does the copying, and from where

**In plain English:** a pipeline is only a plan. Some computer has to run it, and that computer has to be somewhere it can reach both the source and the lake. The integration runtime is that computer.

All the capture methods above answer "what changed?". The next question is "**what process reads it, and where does that process sit on the network?**" In Azure Data Factory, that's the **integration runtime (IR)**: the compute that actually runs a Copy activity, reads from the source and writes to the sink.

Think of a courier company. ADF is the dispatcher: it decides which parcels go where and when. The integration runtime is the **van and driver**. The question is where the van is allowed to go:

| IR type | Where it runs | Reaches | Use it for |
|---|---|---|---|
| **Azure IR (auto-resolve)** | Microsoft-managed, multi-tenant | Public endpoints | Public SaaS APIs; Azure sources that allow public access (fewer every year) |
| **Azure IR in a managed virtual network** | Microsoft-managed, in a VNet dedicated to your data factory | Azure PaaS through **managed private endpoints** | Azure SQL, Storage, Key Vault, PostgreSQL with public access disabled |
| **Self-hosted IR** | Your Windows machines, in your network | Anything that machine can reach | On-premises databases, files and VNet-only resources |
| **Azure-SSIS IR** | Microsoft-managed cluster | Depends on VNet setup | Running existing SSIS packages (lift and shift) |

> **Boundary check:** an IR decides **reachability**, not permission. The right IR can reach the ERP and still fail on a login; the wrong IR can't reach it however good the credentials. Each linked service names one IR, so a factory usually runs several. Chapter 3 shows how one metadata-driven pipeline picks the right one per table ([Integration runtimes: Azure, Self-Hosted and Managed VNet](#de-adf-orchestration/h-integration-runtimes-azure-self-hosted-and-managed-vnet)).

### Self-hosted IR for the ERP behind the firewall

**The everyday analogy:** a secure building won't let couriers in. So a member of staff inside rings head office every few minutes: "any jobs for me?" When there is one, they collect the boxes from the stockroom and drive them out to the depot themselves. Nobody outside ever needs a key to the front door.

The ERP's server accepts no inbound connections from the internet, and it never will. A **self-hosted integration runtime (SHIR)** solves this by turning the connection around: it's a Windows service you install on a machine **inside** the distribution centre's network, and it makes **outbound HTTPS connections only** (port 443) to the Data Factory service to ask for work. No inbound firewall rule is needed.

```mermaid
flowchart LR
  subgraph dc["Distribution centre network, Columbus"]
    ERP["ERP SQL Server 2019<br/>CDC enabled"]
    N1["SHIR node 1<br/>shir-dc-columbus"]
    N2["SHIR node 2<br/>shir-dc-columbus"]
    ERP --> N1
    ERP --> N2
  end
  FW["On-premises firewall<br/>outbound 443 only"]
  N1 --> FW
  N2 --> FW
  FW -->|"HTTPS, outbound"| ADF["Azure Data Factory"]
  FW -->|"HTTPS, data path"| ST["Azure Data Lake Storage<br/>stomnilakeprod"]
  ADF -->|"credential reference"| KV["Key Vault"]
```

*ADF never connects into the data centre. The SHIR polls for work and pushes data out. With private endpoints over ExpressRoute or VPN, the data path stays off the internet too.*

You register the SHIR with an **authentication key** from ADF, and it holds an outbound channel to the service. When a Copy activity's linked service says `connectVia: shir-dc-columbus`, the SHIR picks up the task, queries the ERP over the local network, and writes **directly to the sink** (ADLS), compressing and converting on the way; the data doesn't pass through the ADF service. It reports progress and row counts back to ADF.

What matters in production:

- **High availability.** Install the SHIR on at least **two nodes** registered as one logical IR (up to four nodes; check the current docs). If a node is patched or fails, the other takes the work. A single-node SHIR on a desktop under someone's desk is the most common cause of "the ERP load didn't run".
- **Sizing.** The SHIR does the reading, compression and Parquet conversion, which is CPU and memory heavy. Watch CPU, memory and queue length.
- **Network path to Azure.** By default the SHIR writes to storage over the public internet (encrypted). If the distribution centre has ExpressRoute or a site-to-site VPN into the hub, point the SHIR at the storage account's **private endpoint** so data never leaves the private network; that needs on-premises DNS to resolve the private endpoint (see [On-premises to Azure: conditional forwarders](#az-private-endpoints-dns/h-on-premises-to-azure-conditional-forwarders)).
- **Credentials.** Managed identity can't authenticate to an on-premises SQL Server, so the ERP login is a real credential. Store it in Key Vault, give the data factory's managed identity `Key Vault Secrets User` on that vault only, and reference it from the linked service.
- **Patching and egress.** The SHIR is software you run: own its updates (and the Java runtime if it writes Parquet), and take the outbound allow-list from the current docs, not a blog.

#### A worked example: patching night, with two nodes

`shir-dc-columbus` runs on two servers. On the second Tuesday of the month (the war story below is the version with one node):

1. At 22:00 node 1 starts its updates. ADF sees it go offline and stops sending it work.
2. The 23:00 ERP copy goes to node 2, which runs it alone, a little slower.
3. At 23:20 node 1 comes back and re-registers. Work spreads across both again.
4. Nobody is paged, and the morning stock report has every warehouse.

The only rule that makes this work: never patch both nodes in the same window.

> **Boundary check:** a SHIR moves data out; it doesn't make the on-premises side secure or fast. The ERP login, the server's patching and the link's bandwidth are still yours, and a SHIR node is a Windows server you must run like any other.

**Edge cases and exceptions:**

- **Registered but not copying.** Nodes talk to the ADF service, but copies to the lake time out because the storage endpoint isn't on the firewall's allow-list, or on-premises DNS resolves it to a public address the firewall blocks. Test both destinations at install time.

> **Mini-challenge:** The distribution-centre IT technician opened exactly one outbound port in month 1. Which one, to where, and why was one enough?

<details><summary>Answer</summary>

Port 443, outbound only, to the Data Factory service endpoints and the lake's storage endpoint (its private endpoint, where ExpressRoute or VPN carries the traffic). One was enough because the SHIR **calls out** for work and **pushes** data to the sink; nothing ever connects in.

</details>

The Fabric equivalent is the **on-premises data gateway** (Windows only, no container support, up to 10 nodes in a cluster), which Fabric pipelines, Copy jobs, Dataflow Gen2 and mirroring of on-premises SQL Server use. If OmniRetail moves this ingestion to Fabric Data Factory later, the SHIR is replaced by a gateway on the same two machines.

### Managed VNet IR and private endpoints

**In plain English:** a managed VNet IR is Data Factory's own private network, with one private doorway per Azure resource you explicitly add. Your databases can then close their public doors entirely.

**The everyday analogy:** a hospital's staff corridor. Each ward has a keycard door onto it, and the ward sister decides whether the corridor's card is accepted. A porter in the corridor can reach only the wards that said yes. Where the analogy breaks: a porter can knock and ask; a managed private endpoint the owner never approved simply sits **pending**, and the copy fails with a network error rather than a polite refusal.

The Azure sources are the opposite problem. `sql-omni-orders`, `psql-omni-loyalty` and `stomnilakeprod` live in Azure, but OmniRetail's landing zone policy (from the Azure Infrastructure track's [Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint)) disables their public network access. The default Azure IR can't reach them.

A **managed virtual network IR** runs ADF's Azure IR inside a virtual network that Microsoft manages for your data factory. From that network, you create **managed private endpoints**: private connections to specific Azure resources (an Azure SQL server, a storage account, a Key Vault). Each one creates a **pending** private endpoint connection on the target, which the target's owner must **approve**. Once approved, the IR reaches the resource over the Microsoft backbone on a private IP, and the resource can keep public access disabled.

```mermaid
flowchart LR
  subgraph mvnet["ADF managed virtual network"]
    IR["Azure IR<br/>managed VNet"]
    PE1["Managed private endpoint<br/>to Azure SQL"]
    PE2["Managed private endpoint<br/>to Storage"]
    PE3["Managed private endpoint<br/>to Key Vault"]
    IR --> PE1
    IR --> PE2
    IR --> PE3
  end
  PE1 --> SQL["Azure SQL Database<br/>public access disabled"]
  PE2 --> ST["Azure Data Lake Storage<br/>public access disabled"]
  PE3 --> KV["Key Vault<br/>public access disabled"]
  ADF["Azure Data Factory<br/>managed identity"] --> IR
```

*Each arrow from a managed private endpoint is a connection the resource owner approved. Nothing else can reach those resources from the IR.*

Why this matters beyond connectivity: a managed VNet IR can only reach resources you've created managed private endpoints for, which limits **data exfiltration**. A compromised pipeline can't copy your orders to an attacker's storage account, because there's no private endpoint to it.

Trade-offs to know:

- **Start-up time.** Managed VNet IRs need compute provisioned inside the VNet. The first activity can wait minutes; a **time to live (TTL)** setting keeps compute warm between activities at a cost.
- **Not everything has a private endpoint.** SaaS APIs on the public internet still need a public route, which in a managed VNet means explicitly allowing it, or using a separate IR.
- **PostgreSQL over private endpoints** works for flexible servers deployed with public access and private endpoints; servers deployed with VNet integration (delegated subnet) are reached differently. Check which networking mode `psql-omni-loyalty` uses before designing the path.
- **Fabric's equivalent** is the **VNet data gateway**, deployed into your own VNet. Managed VNets and private endpoints for Fabric Data Factory are listed by Microsoft as "to be determined", so ADF's managed VNet IR remains the more mature option for private Azure sources at the time of writing.

#### A worked example: the first run after deployment

1. The Bicep in example 11 creates the managed private endpoint `mpe-sql-omni-orders`. On the SQL server it appears as a **pending** connection.
2. The first test copy fails: the endpoint exists, but nobody has approved it.
3. Umesh approves it in the portal. Status: **Approved**.
4. The next copy waits about three minutes (illustrative) for compute to start in the managed VNet, then runs.
5. With `timeToLive: 10`, the next activity within ten minutes reuses warm compute and starts in seconds.

> **Boundary check:** the managed VNet limits where the IR can go; it doesn't limit what a pipeline does once there. An approved endpoint to the lake still lets a buggy pipeline overwrite the wrong folder. Exfiltration protection is only as strong as your discipline about which endpoints you approve.

**Edge cases and exceptions:**

- **Approval is a person.** An endpoint approved by someone who then leaves still works; one rejected by mistake fails silently until a copy runs. List pending and rejected endpoints in your weekly checks.
- **Start-up per activity.** With no TTL, each of 500 hourly copies can pay the start-up wait. Batch activities, or set a TTL and accept its cost.

All of these connections authenticate with the data factory's **managed identity** wherever the target supports Entra ID: Azure SQL, Storage, Key Vault and Event Hubs do. That's the pattern from the Security track's [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings).

### Reading from replicas, snapshot isolation and throttling

**In plain English:** read from a copy rather than the database customers are using, read a consistent moment without making writers wait, and read slowly enough that nobody notices you were there.

**The everyday analogy:** in a busy library, you don't take the reference book off the librarian's desk while she's serving a queue. You read the copy in the reading room, and you don't photocopy all 600 pages at once. Where the analogy breaks: the reading-room copy of a database is a few seconds behind, which is fine for analytics and wrong for anything that must see the very latest order.

The last piece is manners: how to read from an OLTP database without hurting it.

**1. Read from a replica where one exists.** Most Azure database tiers give you a readable copy that isn't serving customers:

- Azure SQL Database **Business Critical and Premium** tiers include a readable secondary replica; connect with `ApplicationIntent=ReadOnly` to land on it.
- **Hyperscale** offers HA replicas and **named replicas** (up to 30 per primary), each with its own compute size. A named replica sized and reserved for analytics is a clean way to isolate extraction from production.
- Azure Database for PostgreSQL flexible server supports **read replicas** (asynchronous physical replication); the Databases track covers them in [Read replicas: take the reading elsewhere](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere).

Replicas lag slightly, which is fine for analytics, but check two things: that the capture method works on a replica (CT and CDC data live in the database and are replicated with it; check the current docs for which functions you can call on a readable secondary), and that your watermark logic tolerates lag (it does, if the watermark comes from the data).

**2. Use snapshot isolation for a consistent cut.** An extraction that reads several tables should see them at one moment. `SNAPSHOT` isolation reads row versions as of the start of the transaction, takes no shared locks and doesn't block writers. In Azure SQL Database it needs `ALLOW_SNAPSHOT_ISOLATION ON`. Keep snapshot transactions **short**: a long-running snapshot prevents the engine from cleaning up old row versions (in PostgreSQL, a long transaction holds back vacuum), which is its own kind of harm. For OmniRetail's orders database, with RCSI off for the vendor app, snapshot isolation for the extraction was the fix that removed Tuesday's blocking without touching the vendor's settings.

**3. Throttle.** Every knob that makes a copy faster makes it heavier on the source:

| Knob | Where | What to do |
|---|---|---|
| Parallel copies and partitioned reads | ADF Copy `parallelCopies`, partition option | Start low for OLTP sources; raise only with the DBA watching |
| Source connections | `maxConcurrentConnections` on the source | Cap per source, not per pipeline |
| Query shape | Source query | Select columns, not `*`; filter on an indexed column; add `OPTION (MAXDOP 2)` |
| Schedule | Trigger | Avoid peak trading hours for heavy reads; stagger 500 tables |
| Workload isolation | SQL Server on-premises | Resource Governor workload group for the ETL login (Enterprise edition) |
| Change volume | Capture method | CT or CDC reads only changes; full loads read everything |

```mermaid
quadrantChart
  title Source impact against data freshness
  x-axis Light on the source --> Heavy on the source
  y-axis Hours old --> Seconds old
  quadrant-1 Fresh but costly to production
  quadrant-2 Where you want to be
  quadrant-3 Fine for slow-moving data
  quadrant-4 Avoid
  Hourly SELECT star on primary: [0.9, 0.35]
  Nightly full load on replica: [0.35, 0.08]
  Watermark on replica: [0.25, 0.4]
  Change Tracking on replica: [0.2, 0.55]
  SQL Server CDC: [0.4, 0.75]
  Debezium logical replication: [0.35, 0.85]
  Fabric mirroring: [0.3, 0.8]
```

*Tuesday's extract sat in the worst quadrant: heavy on the primary and still an hour old. Every target pattern moves left and up.*

#### A worked example: Tuesday, replayed with good manners

Here's the same 11:00 extraction after the month-1 changes (numbers illustrative):

| | Tuesday, month 1 | Three weeks later |
|---|---|---|
| Where it reads | Primary | Readable secondary replica |
| How it finds changes | 38-minute scan of 600M rows | `CHANGETABLE` returns about 40,000 keys in seconds |
| Locks on the orders table | Escalated table lock | None: snapshot isolation reads versions |
| Checkout p95 at 11:00 | 9 seconds | About 300 ms, unchanged |
| Deletes captured | None | All of them |

> **Boundary check:** a replica takes your reads off the primary's CPU, not off the system: long snapshot transactions on a secondary can still hold back row-version cleanup on the primary in some configurations. Keep extraction transactions short wherever they run.

**Edge cases and exceptions:**

- **Failover swaps roles.** After a failover, `ApplicationIntent=ReadOnly` may land you on a different replica, or briefly on none. Make the job retry, not fail over to the primary on its own.
- **Snapshot isolation and DDL.** A snapshot transaction fails if a table it reads is altered during the transaction. Coordinate source schema changes with extraction windows.

> **Mini-challenge:** Umesh's colleague asks, "Why not just turn RCSI on and be done with it?" What do you answer?

<details><summary>Answer</summary>

RCSI changes how **every** read-committed transaction behaves, including the vendor's order service, which requires it off. `ALLOW_SNAPSHOT_ISOLATION` only makes row versions **available**; a transaction gets them only if it asks with `SET TRANSACTION ISOLATION LEVEL SNAPSHOT`. So the extractor opts in, and the vendor's code is untouched. You pay for the version store either way, so Umesh watches it.

</details>

### What OmniRetail chose, source by source

By the end of month 1, the ingestion map looks like this:

```mermaid
flowchart TB
  subgraph az["Azure sources"]
    SQL["Azure SQL Database<br/>sql-omni-orders"]
    PG["Azure Database for PostgreSQL<br/>psql-omni-loyalty"]
  end
  subgraph onp["Distribution centre"]
    ERP["ERP SQL Server 2019"]
    SHIR["Self-hosted IR<br/>two nodes"]
  end
  SQL -->|"Change Tracking on readable replica"| MV["Managed VNet IR"]
  MV --> ADF["Azure Data Factory"]
  ERP -->|"CDC net changes"| SHIR
  SHIR --> ADF
  PG -->|"logical replication slot"| DBZ["Debezium"]
  DBZ --> EH["Azure Event Hubs<br/>evh-omni-cdc"]
  ADF --> BR["Azure Data Lake Storage<br/>bronze"]
  EH --> DBX["Azure Databricks"]
  DBX --> BR
  BR --> SIL["silver MERGE<br/>by key and sequence"]
```

*Three capture methods, one landing pattern. Every change lands in bronze with its source sequence number, and silver applies it with the same idempotent MERGE.*

The 500 tables in `etl.ingestion_control` each get a `load_pattern` column (`full`, `watermark`, `change_tracking`, `cdc`, `logical_replication`), and Chapter 3 ([de-adf-orchestration](#de-adf-orchestration)) turns that control table into metadata-driven pipelines so nobody writes 500 pipelines by hand.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Full loads** for small tables and reference data, with snapshot diffs in silver to catch deletes.
- **Watermark loads** for append-only tables with an indexed, engine-maintained ordering column.
- **Change Tracking** for a current lake copy of an updated SQL Server table, deletes included.
- **CDC** when you need every change in commit order: history, audit, SCD2 from source, event streams.
- **Debezium on logical replication** for low-latency PostgreSQL change events, or one event format across many databases.
- **Fabric mirroring** when the target is Fabric and the source is on the GA list.
- **SHIR** for private networks Azure can't reach inbound; **managed VNet IR** for Azure PaaS behind private endpoints.

### When NOT to use it

- **Don't use watermarks on tables with deletes or bulk updates** unless you also run periodic key reconciliation.
- **Don't enable CDC on every table "just in case".** Each one adds log reading, change-table storage and an owner's worth of monitoring.
- **Don't create a replication slot without a cap, an alert and an owner.** An orphaned slot is a time bomb on the database's disk.
- **Don't stream changes nobody reads in real time.** If the consumer is a nightly gold job, Change Tracking read every hour is simpler than Debezium plus Event Hubs plus Kafka Connect.
- **Don't run a single-node SHIR** for anything business-critical.
- **Don't extract from the primary** when a replica exists, and never without the DBA knowing.

### Hard boundaries and costs

- **Retention is a cliff for CT and CDC.** If the consumer falls behind retention (2 days by default for CT, 3 days for the CDC cleanup job), the only recovery is a full reload. Size retention for your longest plausible outage.
- **CDC holds the log.** A stopped capture job prevents log truncation; on Azure SQL Database that can hit the log size limit and stop writes.
- **Replication slots hold WAL.** Without `max_slot_wal_keep_size`, an idle slot can fill the disk. With it, a slow consumer can lose the slot and need a re-snapshot.
- **Initial snapshots are heavy.** Every log-based method starts with a full read of each table. Schedule it, read from a replica if the tool allows, and throttle.
- **Schema changes break pipelines.** CDC needs a new capture instance for new columns; logical replication doesn't send DDL; mirroring has per-source rules. Agree a change process with source owners (Chapter 8 turns it into a data contract).
- **At-least-once everywhere.** Debezium, Event Hubs, Eventstreams and ADF retries can all deliver duplicates. Silver must apply changes idempotently, ordered by the source's sequence number.
- **Fabric mirroring stops when capacity is paused**, and its tables reflect current state only.
- **Managed VNet IRs add start-up latency**; the TTL that hides it costs money.

## Tool and architecture showdown

### Which capture method?

| | Full load | Watermark | Change Tracking | SQL Server CDC | PostgreSQL logical replication | Fabric mirroring |
|---|---|---|---|---|---|---|
| Sees deletes | Yes (by diff) | No | Yes | Yes | Yes | Yes |
| Value history | No | No | No, current state only | Yes, before and after | Yes, every change | No, current state |
| Late commits | Not a problem | Can miss | Not a problem | Not a problem | Not a problem | Not a problem |
| Cost to the source | Highest per run | Low with an index | Small, in-transaction | Log reading plus change tables | WAL decoding; retained WAL if behind | Source change feed or slot |
| Typical latency | Hours | Minutes to hours | Minutes | Seconds to minutes | Seconds | Seconds to minutes |
| Operational risk | Run time grows with table | Silent data loss | Retention cliff | Log growth, retention cliff | Slot bloat, disk full | Per-source limits; paused capacity stops it |
| Needs | Nothing | Reliable ordering column | Primary key | Primary or unique key for net changes | `wal_level=logical`, replica identity | Supported source, Fabric capacity |

> **Mini-challenge:** Merchandising wants a new `dbo.Promotions` table in `sql-omni-orders` in the lake. It has 2 million rows, rows are updated and deleted, and finance needs "which promotion price applied at the time of each order". Which capture method?

<details><summary>Answer</summary>

CDC. Finance's question needs **every** past value, in commit order, which only CDC (or logical replication on PostgreSQL) keeps. Change Tracking would give the current promotion and lose the price that applied last Tuesday; a watermark would also miss deletes. Feed the CDC changes into an SCD2 table in silver ([Slowly changing dimensions](#de-elt-medallion/h-slowly-changing-dimensions-types-1-2-and-3-with-real-rows)).

</details>

### Which path into the platform?

| Situation | ADF | Fabric Data Factory | Databricks | Open source |
|---|---|---|---|---|
| On-premises SQL Server behind a firewall | Copy activity with **SHIR** | Pipeline or Copy job via **on-premises data gateway**; or mirroring for SQL Server | Lakeflow Connect (check its on-premises networking options) | Debezium on a VM in the data centre |
| Azure SQL behind private endpoints | **Managed VNet IR** with managed private endpoints | **VNet data gateway**; mirroring | Lakeflow Connect query-based or CDC connectors; serverless private connectivity | Debezium in a VNet-injected container |
| Azure Database for PostgreSQL, low latency | Copy with watermark (no native slot reader) | Mirroring (GA); Eventstreams PostgreSQL CDC source | Lakeflow Connect PostgreSQL CDC (Beta, 2026-11-15) | **Debezium to Event Hubs** |
| Want no pipeline at all | Not really | **Mirroring** | Lakeflow Connect managed connectors | Not really |
| Need SCD2 history straight from the source | CDC plus your own MERGE | Copy job SCD Type 2 (preview; net changes per run) | Auto CDC flows in Lakeflow pipelines | Debezium plus your own MERGE |

*In Fabric, ADF's Change Data Capture items are replaced by Copy jobs, and Azure Synapse Link is replaced by mirroring.*

### Change Tracking or CDC, for a SQL Server table?

| Question | If yes, lean to |
|---|---|
| Do you only need the current state in the lake? | Change Tracking |
| Do you need every intermediate change, or before values? | CDC |
| Is the write path already near its limit? | CDC (asynchronous), after checking log capacity |
| Is the log already a pain point (size, backups, AG sends)? | Change Tracking |
| Does the table lack a primary key? | CDC (all changes); fix the key if you can |
| Will Debezium or an event stream consume it? | CDC (Debezium's SQL Server connector reads CDC tables) |

### The month-1 rollout

```mermaid
gantt
  title Month 1 to 2, replacing the hourly extract
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section Orders, Azure SQL
    Snapshot isolation and CT on 40 tables :o1, 2026-03-09, 4d
    Extraction on readable replica          :o2, after o1, 5d
    Parallel run against old extract        :o3, after o2, 7d
    Hourly SELECT star retired              :milestone, o4, after o3, 0d
  section ERP, on-premises
    Two-node SHIR and firewall egress       :e1, 2026-03-09, 6d
    CDC on 90 ERP tables, retention 5 days  :e2, after e1, 4d
    ADF Copy of net changes                 :e3, after e2, 6d
  section Loyalty, PostgreSQL
    wal_level logical, maintenance window   :p1, 2026-03-16, 1d
    Publication, slot cap and alerts        :p2, after p1, 3d
    Debezium to Event Hubs, snapshot        :p3, after p2, 5d
    Silver MERGE by LSN                     :p4, after p3, 5d
```

*Illustrative dates. The cap and alerts on the replication slot go in before Debezium starts, not after the first incident.*

## Production code and pipeline blueprints

The control tables first, because every piece of code below reads or writes them:

```mermaid
erDiagram
  INGESTION_CONTROL {
    int source_table_id PK
    string source_system
    string source_object
    string load_pattern
    string key_columns
    string watermark_column
    string target_table
    string integration_runtime
    boolean enabled
    string owner
  }
  WATERMARKS {
    string source_name PK
    string watermark_column
    string last_value
    string last_run_id
    datetime updated_at
  }
  RUN_LOG {
    string run_id PK
    string logical_key
    string status
    bigint rows_written
    bigint delta_version
  }
  INGESTION_CONTROL ||--o| WATERMARKS : "bookmark for"
  INGESTION_CONTROL ||--o{ RUN_LOG : "runs of"
```

*`etl.ingestion_control` holds one row per source table (500 of them). For Change Tracking the watermark is a CT version; for CDC it's an LSN in hex; for watermark loads it's a timestamp. Storing `last_value` as a string lets one table hold all three.*

### 1. T-SQL: enable snapshot isolation and Change Tracking on the orders database

```sql
-- Run by Umesh, in a change window. Snapshot isolation lets the extractor read a
-- consistent version without shared locks, even though RCSI stays off for the vendor app.
ALTER DATABASE [omni-orders] SET ALLOW_SNAPSHOT_ISOLATION ON;

ALTER DATABASE [omni-orders]
  SET CHANGE_TRACKING = ON (CHANGE_RETENTION = 7 DAYS, AUTO_CLEANUP = ON);

ALTER TABLE dbo.Orders     ENABLE CHANGE_TRACKING WITH (TRACK_COLUMNS_UPDATED = OFF);
ALTER TABLE dbo.OrderLines ENABLE CHANGE_TRACKING WITH (TRACK_COLUMNS_UPDATED = OFF);

-- The extractor's identity: ADF's managed identity as a contained user, read-only,
-- plus the permission CHANGETABLE needs.
CREATE USER [adf-omni-prod] FROM EXTERNAL PROVIDER;
ALTER ROLE db_datareader ADD MEMBER [adf-omni-prod];
GRANT VIEW CHANGE TRACKING ON dbo.Orders     TO [adf-omni-prod];
GRANT VIEW CHANGE TRACKING ON dbo.OrderLines TO [adf-omni-prod];
```

### 2. T-SQL: the Change Tracking extraction query

```sql
-- Parameters from etl.watermarks: @last_version bigint. Runs on the readable replica.
SET TRANSACTION ISOLATION LEVEL SNAPSHOT;
BEGIN TRANSACTION;

DECLARE @current_version bigint = CHANGE_TRACKING_CURRENT_VERSION();
DECLARE @min_valid       bigint = CHANGE_TRACKING_MIN_VALID_VERSION(OBJECT_ID('dbo.OrderLines'));

IF @last_version < @min_valid
BEGIN
    -- The changes we need were cleaned up. Never continue silently.
    ROLLBACK;
    THROW 50001, 'Change tracking retention exceeded for dbo.OrderLines. Full reload required.', 1;
END;

SELECT  ct.SYS_CHANGE_OPERATION      AS _op,          -- I, U or D
        ct.SYS_CHANGE_VERSION        AS _ct_version,
        ct.OrderId, ct.LineNumber,                     -- keys are always present, even for deletes
        ol.Quantity, ol.UnitPrice, ol.Status, ol.ModifiedAt,
        @current_version             AS _extract_version
FROM    CHANGETABLE(CHANGES dbo.OrderLines, @last_version) AS ct
LEFT JOIN dbo.OrderLines AS ol                         -- LEFT: deleted rows have no current row
       ON ol.OrderId = ct.OrderId AND ol.LineNumber = ct.LineNumber;

COMMIT;
-- After the lake commit succeeds: EXEC etl.advance_watermark ... with @current_version.
```

`@current_version` is read **inside** the same snapshot transaction as the changes, so the next run starts exactly where this one's view of the data ended. Deletes arrive as `D` with keys and null values; silver deletes (or soft-deletes) the matching rows.

### 3. T-SQL: enable CDC on the ERP and read net changes by LSN

```sql
-- On the ERP (SQL Server 2019), by the ERP DBA. SQL Server Agent must be running.
EXEC sys.sp_cdc_enable_db;

EXEC sys.sp_cdc_enable_table
     @source_schema        = N'dbo',
     @source_name          = N'StockLevels',
     @role_name            = N'cdc_reader',         -- only members can read changes
     @capture_instance     = N'dbo_StockLevels_v1',
     @supports_net_changes = 1;                     -- needs a primary key or unique index

-- Retention for cleanup, in minutes: 5 days = 7200.
EXEC sys.sp_cdc_change_job @job_type = N'cleanup', @retention = 7200;

-- The extraction query the ADF Copy activity runs through the SHIR.
-- @from_lsn_hex comes from etl.watermarks; the upper bound is fixed at the start.
DECLARE @from_lsn binary(10) = sys.fn_cdc_increment_lsn(CONVERT(binary(10), @from_lsn_hex, 1));
DECLARE @to_lsn   binary(10) = sys.fn_cdc_get_max_lsn();
DECLARE @min_lsn  binary(10) = sys.fn_cdc_get_min_lsn(N'dbo_StockLevels_v1');

IF @from_lsn < @min_lsn
    THROW 50002, 'CDC retention exceeded for dbo_StockLevels_v1. Full reload required.', 1;

-- Nothing new since the last run: the CDC functions raise an error on an empty range,
-- so return the same columns with no rows, and leave the watermark where it is.
IF @from_lsn > @to_lsn
BEGIN
    SELECT CAST(NULL AS varchar(22)) AS _lsn, CAST(NULL AS int) AS _op,
           WarehouseId, Sku, QtyOnHand, QtyReserved,
           CAST(NULL AS varchar(22)) AS _extract_lsn
    FROM   dbo.StockLevels WHERE 1 = 0;
    RETURN;
END;

SELECT  CONVERT(varchar(22), __$start_lsn, 1) AS _lsn,
        __$operation                          AS _op,   -- 1 delete, 2 insert, 4 update (after)
        WarehouseId, Sku, QtyOnHand, QtyReserved,
        CONVERT(varchar(22), @to_lsn, 1)      AS _extract_lsn
FROM    cdc.fn_cdc_get_net_changes_dbo_StockLevels_v1(@from_lsn, @to_lsn, N'all');
```

When the ERP team adds a column, the process is: create `dbo_StockLevels_v2` with the new column list, run both until the consumer switches its watermark to v2, then `sp_cdc_disable_table` for v1.

### 4. T-SQL: watch CDC and Change Tracking health

```sql
-- Is anything stopping log truncation? REPLICATION here means CDC capture is behind.
SELECT name, log_reuse_wait_desc FROM sys.databases WHERE name = DB_NAME();

-- CDC capture latency and errors, recent sessions first.
SELECT TOP (20) session_id, start_time, end_time, duration, latency, error_count
FROM   sys.dm_cdc_log_scan_sessions
ORDER BY start_time DESC;

-- How far behind is our consumer, in time? @consumer_lsn_hex is the bookmark from
-- etl.watermarks, passed in by the monitoring job.
SELECT sys.fn_cdc_map_lsn_to_time(CONVERT(binary(10), @consumer_lsn_hex, 1)) AS consumer_position_time,
       DATEDIFF(minute,
                sys.fn_cdc_map_lsn_to_time(CONVERT(binary(10), @consumer_lsn_hex, 1)),
                SYSDATETIME())                                         AS consumer_lag_minutes;

-- Change Tracking: how close is each table's minimum valid version to our bookmark?
SELECT OBJECT_NAME(object_id) AS table_name,
       CHANGE_TRACKING_MIN_VALID_VERSION(object_id) AS min_valid_version
FROM   sys.change_tracking_tables;
```

Alert when consumer lag exceeds 24 hours, well inside the 5-day retention. The monitoring job runs from the orchestrator, which can read both the bookmark in Azure SQL and the ERP through the SHIR.

### 5. PostgreSQL: publication, replica identity, slot and the safety cap

```sql
-- Check the prerequisites on psql-omni-loyalty (wal_level is set as a server parameter).
SHOW wal_level;                    -- must be 'logical'
SHOW max_replication_slots;
SHOW max_slot_wal_keep_size;       -- -1 means unlimited: change it before creating any slot

-- A dedicated role for Debezium: replication plus read on the published tables only.
CREATE ROLE debezium_loyalty WITH LOGIN REPLICATION PASSWORD :'from_key_vault';
GRANT USAGE ON SCHEMA loyalty TO debezium_loyalty;
GRANT SELECT ON loyalty.members, loyalty.points_ledger TO debezium_loyalty;

-- Updates and deletes must carry the old key. points_ledger has no primary key yet.
ALTER TABLE loyalty.points_ledger REPLICA IDENTITY FULL;   -- interim; add a PK and revert

-- Publish only what the lake needs (row and column filters exist since PostgreSQL 15).
CREATE PUBLICATION omni_loyalty_pub
  FOR TABLE loyalty.members (member_id, tier, home_store, joined_at, updated_at),
            loyalty.points_ledger;

-- Debezium can create the slot itself; creating it explicitly makes ownership visible.
SELECT pg_create_logical_replication_slot('debezium_loyalty', 'pgoutput');

-- A heartbeat table so the slot advances even when loyalty tables are quiet.
CREATE TABLE IF NOT EXISTS loyalty.debezium_heartbeat (id int PRIMARY KEY, ts timestamptz);
GRANT INSERT, UPDATE ON loyalty.debezium_heartbeat TO debezium_loyalty;
```

On flexible server, `max_slot_wal_keep_size`, `wal_level` and the replication settings are **server parameters** set through the portal, CLI or Bicep, some needing a restart; whether a parameter is user-settable and its allowed range vary by version (check the current docs). OmniRetail sets the cap to a size the disk can absorb with margin, and sizes storage with that in mind. The `REPLICATION` attribute may need to be granted through Azure's supported mechanism for the admin role; check the current flexible server docs.

### 6. PostgreSQL: slot monitoring

```sql
-- Run every minute from monitoring. Alert on inactive slots and on retained WAL.
SELECT  slot_name,
        plugin,
        active,
        wal_status,                                             -- reserved, extended, unreserved, lost
        pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn))         AS retained_wal,
        pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), confirmed_flush_lsn)) AS consumer_lag,
        safe_wal_size                                           -- bytes left before the cap invalidates it
FROM    pg_replication_slots
WHERE   slot_type = 'logical'
ORDER BY pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) DESC;

-- Decommissioning a consumer has two steps. This is the second one.
-- SELECT pg_drop_replication_slot('debezium_loyalty');
```

OmniRetail alerts at 5 GB of `consumer_lag` or `active = false` for 10 minutes, and pages at 20 GB or any `wal_status` of `unreserved`. Thresholds are illustrative; base yours on WAL rate and free disk.

### 7. Debezium: Kafka Connect on Event Hubs (properties and connector JSON, shape only)

The Kafka Connect worker points at the Event Hubs namespace's Kafka endpoint:

```properties
# connect-distributed.properties (shape only — check the current docs)
bootstrap.servers=evh-omni-cdc.servicebus.windows.net:9093
group.id=omni-connect-cluster
config.storage.topic=omni-connect-configs
offset.storage.topic=omni-connect-offsets
status.storage.topic=omni-connect-status
config.storage.replication.factor=1
offset.storage.replication.factor=1
status.storage.replication.factor=1

security.protocol=SASL_SSL
sasl.mechanism=OAUTHBEARER
# Entra ID via a login callback handler and the workload's identity. The handler class and
# its options depend on the library you use: shape only, check the current Event Hubs docs.
sasl.jaas.config=org.apache.kafka.common.security.oauthbearer.OAuthBearerLoginModule required;
sasl.login.callback.handler.class=<your Entra ID callback handler>
producer.security.protocol=SASL_SSL
producer.sasl.mechanism=OAUTHBEARER
```

And the connector, registered through the Kafka Connect REST API:

```json
{
  "name": "loyalty-postgres-cdc",
  "config": {
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "database.hostname": "psql-omni-loyalty.postgres.database.azure.com",
    "database.port": "5432",
    "database.user": "debezium_loyalty",
    "database.password": "${secretsprovider:keyvault:debezium-loyalty-password}",
    "database.dbname": "loyalty",
    "database.sslmode": "require",
    "topic.prefix": "omni.loyalty",
    "plugin.name": "pgoutput",
    "slot.name": "debezium_loyalty",
    "publication.name": "omni_loyalty_pub",
    "publication.autocreate.mode": "disabled",
    "table.include.list": "loyalty.members,loyalty.points_ledger",
    "snapshot.mode": "initial",
    "heartbeat.interval.ms": "60000",
    "heartbeat.action.query": "INSERT INTO loyalty.debezium_heartbeat (id, ts) VALUES (1, now()) ON CONFLICT (id) DO UPDATE SET ts = now()",
    "tombstones.on.delete": "false",
    "key.converter": "org.apache.kafka.connect.json.JsonConverter",
    "value.converter": "org.apache.kafka.connect.json.JsonConverter",
    "value.converter.schemas.enable": "false"
  }
}
```

The password placeholder stands for whichever config provider you use to read Key Vault; that syntax is illustrative. Leave error tolerance at its default for a source connector: skipping a change silently is worse than stopping, as long as a stopped connector pages someone. Each `topic.prefix.schema.table` becomes an event hub, so check the namespace's event hub limit for your tier.

### 8. PySpark: read the change events into bronze (shape only)

```python
# Databricks, reading the Event Hubs Kafka endpoint. Authentication with a Unity Catalog
# service credential backed by a managed identity is the target state; the option name
# below is shape only — check the current Databricks docs for Event Hubs and Kafka auth.
EH_BOOTSTRAP = "evh-omni-cdc.servicebus.windows.net:9093"

events = (spark.readStream
    .format("kafka")
    .option("kafka.bootstrap.servers", EH_BOOTSTRAP)
    .option("subscribe", "omni.loyalty.loyalty.members,omni.loyalty.loyalty.points_ledger")
    .option("databricks.serviceCredential", "omni-evh-reader")   # shape only
    .option("startingOffsets", "earliest")
    .load())

bronze = events.selectExpr(
    "topic", "partition", "offset",
    "CAST(key AS STRING)   AS event_key",
    "parse_json(CAST(value AS STRING)) AS payload",           # VARIANT, exactly as received
    "timestamp             AS _enqueued_at",
    "current_timestamp()   AS _ingested_at",
    "'psql-omni-loyalty'   AS _source_system")

(bronze.writeStream
    .option("checkpointLocation", "/Volumes/omni/bronze/_checkpoints/loyalty_changes")
    .trigger(availableNow=True)          # hourly today; change the trigger, not the code, later
    .toTable("omni.bronze.loyalty_changes"))
```

### 9. PySpark: apply the changes to silver, ordered by LSN, deletes included

```python
from pyspark.sql import functions as F, Window

def apply_member_changes(batch_df, batch_id):
    changes = (batch_df
        .where("topic = 'omni.loyalty.loyalty.members'")
        .select(
            F.expr("payload:op::string").alias("op"),                       # c, u, d, r
            F.expr("payload:source.lsn::bigint").alias("lsn"),
            F.expr("coalesce(payload:after.member_id, payload:before.member_id)::bigint").alias("member_id"),
            F.expr("payload:after.tier::string").alias("tier"),
            F.expr("payload:after.home_store::int").alias("home_store"),
            F.expr("payload:after.updated_at::timestamp").alias("updated_at")))

    # Many changes to one member in a batch: keep the last by LSN, the source's own order.
    w = Window.partitionBy("member_id").orderBy(F.col("lsn").desc())
    latest = changes.withColumn("rn", F.row_number().over(w)).where("rn = 1").drop("rn")
    latest.createOrReplaceTempView("member_changes")

    batch_df.sparkSession.sql("""
      MERGE INTO omni.silver.loyalty_members AS t
      USING member_changes AS s
        ON t.member_id = s.member_id
      WHEN MATCHED AND s.lsn > t._source_lsn AND s.op = 'd' THEN
        UPDATE SET t._is_deleted = true, t._source_lsn = s.lsn          -- soft delete in silver
      WHEN MATCHED AND s.lsn > t._source_lsn THEN
        UPDATE SET t.tier = s.tier, t.home_store = s.home_store,
                   t.updated_at = s.updated_at, t._source_lsn = s.lsn, t._is_deleted = false
      WHEN NOT MATCHED AND s.op <> 'd' THEN
        INSERT (member_id, tier, home_store, updated_at, _source_lsn, _is_deleted)
        VALUES (s.member_id, s.tier, s.home_store, s.updated_at, s.lsn, false)
    """)

(spark.readStream.table("omni.bronze.loyalty_changes")
    .writeStream
    .foreachBatch(apply_member_changes)
    .option("checkpointLocation", "/Volumes/omni/silver/_checkpoints/loyalty_members")
    .trigger(availableNow=True)
    .start())
```

The `s.lsn > t._source_lsn` guard is what makes this effectively-once. A duplicate event has the same LSN and is ignored; an old event replayed after a newer one is ignored; and the batch can be retried any number of times. Silver keeps deleted members as soft deletes so gold can decide what "deleted" means for each report; Chapter 8 covers when privacy requires a hard delete.

### 10. ADF: the ERP linked service through the SHIR, and the Copy activity (JSON, shape only)

```json
{
  "name": "ls_erp_sqlserver",
  "properties": {
    "type": "SqlServer",
    "connectVia": { "referenceName": "shir-dc-columbus", "type": "IntegrationRuntimeReference" },
    "typeProperties": {
      "server": "erp-sql01.dc.omniretail.local",
      "database": "ERP",
      "authenticationType": "SQL",
      "userName": "svc_erp_cdc_reader",
      "password": {
        "type": "AzureKeyVaultSecret",
        "store": { "referenceName": "ls_keyvault_omni", "type": "LinkedServiceReference" },
        "secretName": "erp-cdc-reader-password"
      },
      "encrypt": "mandatory"
    }
  }
}
```

```json
{
  "name": "copy_erp_stocklevels_cdc",
  "type": "Copy",
  "policy": { "retry": 2, "retryIntervalInSeconds": 300, "timeout": "01:00:00" },
  "typeProperties": {
    "source": {
      "type": "SqlServerSource",
      "sqlReaderQuery": {
        "value": "EXEC etl_src.get_stocklevels_net_changes @from_lsn_hex = '@{activity('lookup_watermark').output.firstRow.last_value}'",
        "type": "Expression"
      },
      "queryTimeout": "00:30:00"
    },
    "sink": {
      "type": "ParquetSink",
      "storeSettings": { "type": "AzureBlobFSWriteSettings" }
    },
    "parallelCopies": 2
  },
  "inputs":  [ { "referenceName": "ds_erp_query", "type": "DatasetReference" } ],
  "outputs": [ {
    "referenceName": "ds_bronze_parquet",
    "type": "DatasetReference",
    "parameters": {
      "folder": "erp/stocklevels/@{formatDateTime(utcnow(), 'yyyy/MM/dd')}/@{pipeline().RunId}"
    }
  } ]
}
```

The stored procedure wraps the CDC query from example 3, so ADF only passes the bookmark. The output folder includes the **run ID**, so a retry writes a new folder instead of mixing with a failed attempt's files. The Key Vault linked service uses the factory's managed identity. Chapter 3 turns this into one metadata-driven pipeline for all 500 tables.

### 11. Bicep: data factory, managed VNet IR, managed private endpoint and SHIR (shape only)

```bicep
param location string = resourceGroup().location
param sqlServerId string        // resource ID of sql-omni-orders
param storageAccountId string   // resource ID of stomnilakeprod

resource adf 'Microsoft.DataFactory/factories@2018-06-01' = {
  name: 'adf-omni-prod'
  location: location
  identity: { type: 'SystemAssigned' }
  properties: { publicNetworkAccess: 'Disabled' }
}

resource mvnet 'Microsoft.DataFactory/factories/managedVirtualNetworks@2018-06-01' = {
  parent: adf
  name: 'default'
  properties: {}
}

resource mvnetIr 'Microsoft.DataFactory/factories/integrationRuntimes@2018-06-01' = {
  parent: adf
  name: 'ir-managed-vnet'
  properties: {
    type: 'Managed'
    managedVirtualNetwork: { referenceName: mvnet.name, type: 'ManagedVirtualNetworkReference' }
    typeProperties: {
      computeProperties: {
        location: 'AutoResolve'
        copyComputeScaleProperties: { dataIntegrationUnit: 16, timeToLive: 10 }
      }
    }
  }
}

resource peSql 'Microsoft.DataFactory/factories/managedVirtualNetworks/managedPrivateEndpoints@2018-06-01' = {
  parent: mvnet
  name: 'mpe-sql-omni-orders'
  properties: { privateLinkResourceId: sqlServerId, groupId: 'sqlServer' }
}

resource peLake 'Microsoft.DataFactory/factories/managedVirtualNetworks/managedPrivateEndpoints@2018-06-01' = {
  parent: mvnet
  name: 'mpe-stomnilakeprod-dfs'
  properties: { privateLinkResourceId: storageAccountId, groupId: 'dfs' }
}

resource shir 'Microsoft.DataFactory/factories/integrationRuntimes@2018-06-01' = {
  parent: adf
  name: 'shir-dc-columbus'
  properties: {
    type: 'SelfHosted'
    description: 'ERP in the Columbus distribution centre. Two nodes. Owner: data platform.'
  }
}

// Storage Blob Data Contributor for the factory's managed identity, on the lake only.
resource lakeRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(storageAccountId, adf.id, 'blob-data-contributor')
  scope: storageAccount
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions',
      'ba92f5b4-2d11-453d-a403-e96b0029c9fe')
    principalId: adf.identity.principalId
    principalType: 'ServicePrincipal'
  }
}

resource storageAccount 'Microsoft.Storage/storageAccounts@2023-05-01' existing = {
  name: last(split(storageAccountId, '/'))
}
```

After deployment, the SQL and storage owners **approve** the pending private endpoint connections, and the SHIR's authentication key is fetched (with `az datafactory integration-runtime list-auth-key` or the portal) and used once on each node during installation. Property names and API versions: **shape only — check the current docs**.

### 12. Fabric: what mirroring replaces, and what it doesn't

There's no pipeline code for mirroring; you create a mirrored database item, choose the source connection and tables, and Fabric does the rest. What you still write is the **silver logic** on top, because mirrored tables are a current-state copy. A materialized lake view can keep a cleaned silver table over the mirrored orders (shape only):

```sql
CREATE MATERIALIZED LAKE VIEW IF NOT EXISTS silver.orders_from_mirror
(
  CONSTRAINT has_order_id CHECK (OrderId IS NOT NULL) ON MISMATCH FAIL
)
AS
SELECT CAST(OrderId AS STRING)   AS order_id,
       LineNumber                AS line_number,
       Quantity                  AS quantity,
       CAST(UnitPrice AS DECIMAL(12,2)) AS unit_price,
       ModifiedAt                AS source_modified_at
FROM   mirrored_omni_orders.dbo.OrderLines;
```

For SCD2 history from mirrored data, turn on Change Data Feed through extended mirroring (a paid option) and feed it into the silver MERGE from Chapter 1, or use Copy job's SCD Type 2 mode.

### Production checklist

- [ ] Every extract has a row in `etl.ingestion_control` with a load pattern, an owner and the DBA's sign-off.
- [ ] No extract reads from a primary OLTP database when a readable replica or named replica exists.
- [ ] Extraction transactions use snapshot isolation and are short.
- [ ] Watermark loads are used only on append-only tables, with an indexed or engine-maintained column and a lookback window.
- [ ] Tables with deletes use CT, CDC, logical replication, mirroring, or periodic key reconciliation.
- [ ] Every CT and CDC job checks the minimum valid version or LSN before reading, and fails loudly if retention was exceeded.
- [ ] Retention is longer than the longest plausible consumer outage; lag alerts fire well before it.
- [ ] CDC capture job health and `log_reuse_wait_desc` are monitored.
- [ ] Every replication slot has `max_slot_wal_keep_size` set, an owner, lag and inactivity alerts, and a heartbeat if its database can be quiet.
- [ ] Decommissioning a CDC consumer includes dropping its slot or capture instance.
- [ ] Silver applies changes by key, ordered by the source sequence (LSN or CT version), ignoring older and duplicate events.
- [ ] The SHIR runs on at least two nodes, with patching, monitoring and an egress allow-list.
- [ ] Azure sources are reached through a managed VNet IR and managed private endpoints, with public access disabled.
- [ ] Managed identity everywhere Entra is supported; remaining passwords (ERP, Debezium role) live in Key Vault with rotation.

## War stories

> **War story:** *The Saturday the loyalty database stopped.* A team trialled Debezium on a PostgreSQL server, then removed the Kafka Connect deployment when the trial ended. Nobody dropped the replication slot. The server had no `max_slot_wal_keep_size`. For five weeks the slot quietly kept every WAL file; on a Saturday morning the disk filled and the database stopped accepting writes in the middle of a promotion. Recovery meant dropping the slot and waiting for WAL to be recycled. **Lesson:** a replication slot is infrastructure with an owner, a cap and an alert. Decommissioning a consumer isn't finished until its slot is gone.

> **War story:** *The long weekend that ate the changes.* A Change Tracking extraction stopped over a four-day holiday because a credential expired. Retention was the default two days. When the job restarted, it read `CHANGETABLE` from its old bookmark without checking the minimum valid version; the results were incomplete, and the job didn't notice. Two weeks of reports were quietly missing about 4% of updates before a reconciliation caught it. **Lesson:** every CT and CDC reader must compare its bookmark with the minimum valid version or LSN on every run and fail loudly. Retention must exceed your longest plausible outage.

> **War story:** *The integration runtime under the desk.* A company's only SHIR was installed on a desktop PC in a warehouse office, because that's where someone had admin rights on the day of the proof of concept. Three years later, the PC rebooted for Windows updates every second Tuesday, and the ERP loads failed every second Wednesday. Nobody connected the two until the PC was replaced and its successor wasn't registered at all. **Lesson:** a SHIR is production infrastructure: at least two nodes, on servers, with patching, monitoring and an owner.

## Interview corner

**Q1. Why do high-watermark loads miss data, and how do you fix each gap?**

A watermark asks which rows have a newer stamp than my bookmark, which isn't the same as what changed. Hard deletes leave no row to find; fix with soft deletes, periodic key reconciliation or log-based capture. Updates that don't set the column are invisible; use an engine-maintained `rowversion` or a trigger, or again log-based capture. Long transactions commit rows with stamps already behind the bookmark; a lookback window plus an idempotent MERGE shrinks that, but only commit-ordered capture (CT versions, CDC LSNs, PostgreSQL WAL) removes it. The next watermark comes from the data, never the extractor's clock, and advances only after the target commit.

**Q2. Change Tracking or CDC for a SQL Server source?**

Change Tracking records which keys changed and how, synchronously inside the user's transaction, with no history; you join to the table for current values under snapshot isolation. It's light and ideal for keeping a lake copy current. CDC reads the transaction log asynchronously and stores every change with before and after values in change tables, in LSN order, which is what you need for history, SCD2 from source or an event stream; its cost is log reading, change-table storage and the risk that a stalled capture job stops log truncation. Both have a retention cliff, so the reader must check the minimum valid version or LSN every run. I pick CT for current state, CDC for history or streaming.

**Q3. What's the risk with PostgreSQL logical replication slots, and how do you control it?**

A slot guarantees WAL is kept until its consumer confirms it, so if the consumer stops, WAL accumulates and can fill the disk and stop the database; the slot also holds back catalog cleanup. Controls: set `max_slot_wal_keep_size` so the slot is invalidated rather than the disk filled; monitor `active`, `wal_status` and confirmed-flush lag in bytes; use Debezium heartbeats so slots on quiet databases still advance; drop slots when decommissioning; and plan for failover, since slot behaviour across HA failover depends on the PostgreSQL version and the Azure service.

**Q4. The ERP is on-premises behind a firewall with no inbound access. How does ADF get the data?**

A self-hosted integration runtime: a Windows service installed on at least two servers inside that network, registered to the data factory with an authentication key. It makes outbound HTTPS connections only, so no inbound rule is needed. A Copy activity whose linked service uses `connectVia` that IR runs on those nodes: they query the ERP locally and write directly to ADLS, ideally to its private endpoint over ExpressRoute or VPN. Credentials for the on-premises SQL login live in Key Vault, read through the factory's managed identity. In Fabric the equivalent is the on-premises data gateway. For Azure sources behind private endpoints, I'd use a managed VNet IR with managed private endpoints instead.

**Q5. When would you choose Fabric mirroring over building CDC pipelines?**

When the target is Fabric, the source is on the GA list (Azure SQL Database, SQL MI, SQL Server, Azure Database for PostgreSQL, Cosmos DB, Oracle, Snowflake and others), and a current-state copy is what's needed. Mirroring removes the pipeline: changes arrive as often as every 15 seconds and are merged into Delta in OneLake, and on F2 and above the replication compute doesn't consume capacity. Caveats: per-source limitations, it still uses a change mechanism on the source (a slot, for PostgreSQL), replication stops if the capacity is paused, and it gives current state, so history needs Change Data Feed through extended mirroring or a CDC path.

## Check your understanding

**1. Why can't a high-watermark load see a hard delete?**

<details><summary>Answer</summary>

It asks the table for rows with a newer stamp than the bookmark. A deleted row has no stamp because it no longer exists, so there's nothing to return. You need soft deletes, periodic key reconciliation, a snapshot diff or log-based capture.

</details>

**2. A Change Tracking job's bookmark is version 70,000 and `CHANGE_TRACKING_MIN_VALID_VERSION` returns 72,500. What must happen?**

<details><summary>Answer</summary>

The job must stop and fail loudly, then the table must be fully reloaded and the bookmark reset. The changes between 70,000 and 72,500 have been cleaned up; reading `CHANGETABLE` anyway returns an incomplete answer with no error.

</details>

**3. What happens if a Debezium connector stops and the server has no `max_slot_wal_keep_size`?**

<details><summary>Answer</summary>

The slot keeps every WAL file after its position, so the disk fills at the server's WAL rate until the database stops accepting writes. With a cap, the slot is invalidated instead and you re-snapshot, which is annoying but leaves the database running.

</details>

**4. You need every intermediate price of a SQL Server table for an audit. Change Tracking or CDC?**

<details><summary>Answer</summary>

CDC. Change Tracking records only that a key changed and gives you the current value; CDC keeps each change with before and after values in LSN order.

</details>

**5. The ERP is on-premises with no inbound access. Which runtime, and which direction do connections go?**

<details><summary>Answer</summary>

A self-hosted integration runtime on at least two servers inside the network (in Fabric, the on-premises data gateway). It connects **outbound** on HTTPS to the service for work and writes outbound to the lake; nothing connects in.

</details>

## Key takeaways

1. **Your extract is a guest in production.** Read from replicas, use snapshot isolation, throttle, and get the DBA's sign-off.
2. **Watermarks are for append-only data.** They can't see deletes, they miss late commits, and they trust a column some code will forget.
3. **The log knows what changed.** CT for current state, CDC for history, logical replication for PostgreSQL: all ordered by the database's own sequence.
4. **Retention is a cliff.** Size it for your worst outage and check the minimum valid version or LSN on every run.
5. **Every replication slot needs a cap, an alert, a heartbeat and an owner.** An orphaned slot can stop the database.
6. **At-least-once in, effectively-once out.** Apply changes by key and source sequence, ignoring duplicates and older events.
7. **Choose the runtime by network.** SHIR (or the Fabric gateway) for on-premises, managed VNet IR with private endpoints for Azure PaaS, managed identity wherever Entra works.
8. **Mirroring is the zero-ETL default on Fabric** for current-state copies of supported sources; it doesn't replace CDC when you need history.

## Sources

- Microsoft Learn: [About change tracking (SQL Server)](https://learn.microsoft.com/sql/relational-databases/track-changes/about-change-tracking-sql-server) and [Work with change tracking](https://learn.microsoft.com/sql/relational-databases/track-changes/work-with-change-tracking-sql-server)
- Microsoft Learn: [What is change data capture (CDC)?](https://learn.microsoft.com/sql/relational-databases/track-changes/about-change-data-capture-sql-server) and [Change data capture with Azure SQL Database](https://learn.microsoft.com/azure/azure-sql/database/change-data-capture-overview)
- Microsoft Learn: [Track data changes: comparing change tracking and CDC](https://learn.microsoft.com/sql/relational-databases/track-changes/track-data-changes-sql-server)
- Microsoft Learn: [What's new in SQL Server 2025](https://learn.microsoft.com/sql/sql-server/what-s-new-in-sql-server-2025) (change event streaming, preview)
- PostgreSQL docs: [Logical replication](https://www.postgresql.org/docs/current/logical-replication.html), [Logical decoding concepts and replication slots](https://www.postgresql.org/docs/current/logicaldecoding-explanation.html) and [pg_replication_slots](https://www.postgresql.org/docs/current/view-pg-replication-slots.html)
- Microsoft Learn: [Logical replication and logical decoding in Azure Database for PostgreSQL flexible server](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-logical) and [Read replicas](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-read-replicas)
- Debezium: [Releases](https://debezium.io/releases/), [PostgreSQL connector](https://debezium.io/documentation/reference/stable/connectors/postgresql.html), [SQL Server connector](https://debezium.io/documentation/reference/stable/connectors/sqlserver.html) and [Debezium Server](https://debezium.io/documentation/reference/stable/operations/debezium-server.html)
- Microsoft Learn: [Use Azure Event Hubs from Apache Kafka applications](https://learn.microsoft.com/azure/event-hubs/azure-event-hubs-apache-kafka-overview) and [Integrate Kafka Connect with Event Hubs (Debezium tutorial, dated)](https://learn.microsoft.com/azure/event-hubs/event-hubs-kafka-connect-debezium)
- Microsoft Learn: [Mirroring in Microsoft Fabric](https://learn.microsoft.com/fabric/mirroring/overview)
- Microsoft Learn: [Compare Fabric Data Factory and Azure Data Factory](https://learn.microsoft.com/fabric/data-factory/compare-fabric-data-factory-and-azure-data-factory) and [What is Copy job?](https://learn.microsoft.com/fabric/data-factory/what-is-copy-job)
- Microsoft Learn: [Eventstreams overview](https://learn.microsoft.com/fabric/real-time-intelligence/event-streams/overview)
- Microsoft Learn: [Integration runtime in Azure Data Factory](https://learn.microsoft.com/azure/data-factory/concepts-integration-runtime), [Create and configure a self-hosted integration runtime](https://learn.microsoft.com/azure/data-factory/create-self-hosted-integration-runtime) and [Azure Data Factory managed virtual network](https://learn.microsoft.com/azure/data-factory/managed-virtual-network-private-endpoint)
- Microsoft Learn: [Copy activity performance and scalability guide](https://learn.microsoft.com/azure/data-factory/copy-activity-performance) and [Store credentials in Azure Key Vault](https://learn.microsoft.com/azure/data-factory/store-credentials-in-key-vault)
- Microsoft Learn: [Read queries on replicas](https://learn.microsoft.com/azure/azure-sql/database/read-scale-out) and [Hyperscale secondary replicas](https://learn.microsoft.com/azure/azure-sql/database/service-tier-hyperscale-replicas)
- Microsoft Learn: [Snapshot isolation in SQL Server](https://learn.microsoft.com/dotnet/framework/data/adonet/sql/snapshot-isolation-in-sql-server)
- Microsoft Learn: [Lakeflow Connect](https://learn.microsoft.com/azure/databricks/ingestion/lakeflow-connect/) and [Databricks release notes, 2026](https://learn.microsoft.com/azure/databricks/release-notes/product/2026/may)
- Bitol: [Open Data Contract Standard](https://github.com/bitol-io/open-data-contract-standard), for the source-change agreements Chapter 8 formalises
