---
title: Chapter 2 · Connecting operational databases safely: watermarks, CDC and integration runtimes
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: How OmniRetail Data stopped an hourly SELECT from locking the orders database and started seeing deleted rows, covering full and high-watermark loads and their blind spots, SQL Server Change Tracking vs CDC, PostgreSQL logical replication and slot bloat, Debezium into Event Hubs, Fabric mirroring, ADF self-hosted and managed VNet integration runtimes, and reading from replicas without hurting production.
---

Every hour, a small program asks the orders database a friendly question: "What's new?" It only reads. It has never changed a single row. And at 11:00 on a Tuesday, customers can't pay. After this chapter, you can copy changes out of a live database, deletes too, and the shop doesn't notice you.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a watermark can miss rows.
- Compare Change Tracking, CDC, logical replication and mirroring.
- Choose an integration runtime for your network.
- Protect a live database from your copy jobs.

## In short

Every reporting platform starts by reading from databases that were built to run the business, not to be read by analysts. These **operational (OLTP) databases** take orders, hold stock and update loyalty points thousands of times a minute.

Your copy job (extraction job) is a guest in their house. A good guest takes only what it needs, leaves no mess and never blocks the door.

This chapter is about copying changes out of these systems safely and completely:

1. **Full loads** copy the whole table every time. They are always correct, but too expensive once the table is big.
2. **High-watermark loads** copy rows whose `ModifiedAt` is after the last saved marker. They are cheap. But they **cannot see deletes**, they **miss rows that long transactions save late**, and they **trust a column** that some code will forget to update.
3. **Log-based capture** reads the database's own record of changes:
   - **SQL Server Change Tracking** records *which* rows changed, at the same time as the change, at low cost.
   - **SQL Server CDC** reads the transaction log later, and keeps every change with the old and new values.
   - **PostgreSQL logical replication** turns the write-ahead log (WAL) into row changes through a **replication slot** (a saved reading position). The disk can fill up if nobody reads it.
   - **Debezium** turns any of these into events (messages). On Azure it can write to **Event Hubs using the Kafka protocol**.
4. **Fabric mirroring** is the "zero-ETL" (no pipeline) option. Changes are merged into Delta tables in OneLake as often as every 15 seconds, with no pipeline to write.
5. **Integration runtimes** are the computers that do the copying. A **self-hosted IR** sits inside your own network and only makes outgoing connections. A **managed virtual network IR** reaches Azure sources over **private endpoints** (private network addresses).
6. **Be a polite reader**: read from a replica (a copy of the database), use snapshot isolation (read one moment in time) and limit your speed.

Key facts to remember:

- Fabric mirroring is **GA** for Azure SQL Database, SQL Server, Azure Database for PostgreSQL and more (as of 2026-11-19). **Azure SQL Managed Instance, Cosmos DB and Azure Database for MySQL are still preview.**
- **Debezium 3.7.1.Final** (2026-11-06) is current, tested against PostgreSQL 14 to 18 with `pgoutput` and SQL Server 2017 to 2022.
- The **Event Hubs Kafka endpoint** (Standard tier and above, port 9093) is **at-least-once** (a message may arrive twice). Use Entra ID OAuth sign-in rather than SAS keys.
- In Fabric Data Factory, the SHIR becomes the **on-premises data gateway**, and ADF's managed VNet maps most closely to the **VNet data gateway**.

> 🔗 **Deep dive:** this chapter does not explain how OLTP databases work inside. For that, see:
>
> - the SQL Server log: [The transaction log: the ledger](#db-storage-internals/h-the-transaction-log-the-ledger);
> - PostgreSQL's WAL and MVCC (old row versions): [The write-ahead log: write the diary first](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first) and [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back);
> - locks and isolation: [RCSI and snapshot isolation: reading old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions);
> - using CDC to *move* a database: [Step 4: change capture and replication](#db-cloud-migrations/h-step-4-change-capture-and-replication).

## Words you need

| Word | Simple meaning |
|---|---|
| OLTP database | The live database that runs the business |
| Extract | A job that copies data out of a source |
| Watermark | A saved marker: the newest change already copied |
| Lock | "I am using this data. Others must wait." |
| Transaction log | The database's own record of every change, in order |
| Change Tracking (CT) | A SQL Server list of which rows changed |
| CDC (change data capture) | A SQL Server record of every change with its values |
| WAL (write-ahead log) | PostgreSQL's change log |
| Replication slot | A saved reading position that keeps WAL until it is read |
| Retention | How long old changes are kept |
| Replica | A read-only copy of a database |
| Snapshot isolation | Reading the data as it was at one moment, without blocking writers |
| Integration runtime (IR) | The computer that does the copying in Data Factory |
| Private endpoint | A private network address for an Azure service |


## The 6:00 AM pipeline failure

One script, two kinds of trouble. On Tuesday it takes too much from the shop. On Wednesday you find out what it never saw.

### Month 1, Tuesday 11:00: checkout slows every hour

It is 11:02 on a Tuesday, four weeks into the job. You have drunk half your coffee when the store operations channel gets busy. There is a picture of the checkout page with a loading circle that does not stop.

The e-commerce team writes: "Is something running on the orders database? Baskets are timing out." Nobody has released anything since Friday. By 11:06 the loading circle is gone and the graphs look normal. You will see the same circle at noon.

The 6:00 AM job is fixed. The bronze, silver and gold layers from Chapter 1 finish before 03:00. Anita's dashboard has shown one revenue number for three weeks. So the business asks for more: **hourly** sales, for the store operations team.

Rahul already has an hourly script. It was written years ago for a stock report. It does what the first version of every extract does:

```sql
SELECT * FROM dbo.Orders WHERE ModifiedAt > @last_run;
```

It used to run at night against a small table. Now it runs every hour against `sql-omni-orders`. This is the Azure SQL Database behind the website, the app and the stores' order service. The `Orders` table has around 600 million rows.

On Tuesday at 11:00, checkout latency (waiting time) on the website jumps from 300 ms to 9 seconds for four minutes. At 12:00 it happens again. At 13:00 the e-commerce director phones Vikram.

```mermaid
timeline
  title Month 1, the week the hourly extract met production
  section Tuesday
    11.00 : Hourly extract starts, checkout p95 jumps to 9 seconds
    11.20 : Suresh finds the extract at the head of a blocking chain
    12.00 : Same again, 1,400 abandoned baskets this hour
    13.10 : Extract disabled, hourly report goes dark
  section Wednesday
    09.30 : Finance finds 3,100 cancelled orders still counted as sales
    15.00 : Inventory team asks for ERP stock levels, ERP is behind a firewall
  section Thursday
    10.00 : Loyalty team asks for points changes, nobody has read access
  section Friday
    16.00 : You present one pattern per source to Vikram
```

*The extract worked perfectly at 02:00 for years. At 11:00, it was a very different job.*

### 11:20: Suresh finds the head blocker

**Suresh** is the DBA (database administrator) for Azure SQL and PostgreSQL. He has spent years protecting production from reporting queries, and he is not surprised. He runs a query that shows who is blocking whom.

"But it only reads," says Rahul.

"Yes," says Suresh. "And while it reads, nobody can write."

At the top is the extract's session. It holds a shared (read) lock on `dbo.Orders` for the **whole table**. 212 sessions wait behind it to insert or update orders.

Two things together caused this:

1. **`READ_COMMITTED_SNAPSHOT` (RCSI) was off.** With RCSI on, readers see the last saved version and do not block writers. Azure SQL Database turns it on by default. But OmniRetail moved this database from SQL Server years ago, and the maker of the order service needed RCSI off for its code. So plain reads take shared locks, and writers wait for them.
2. **The query read the whole table (a scan).** There is no index on `ModifiedAt`. Reading 600 million rows to find 40,000 changed ones took 38 minutes. Part way through, SQL Server **escalated** (changed) thousands of row locks into one table lock. From then on, no order could be written until the scan moved on.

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

*Reading is not harmless. With locking read committed, a long read is a long lock.*

The Databases track explains lock escalation and isolation levels properly ([Lock escalation](#db-concurrency/h-lock-escalation)). For a data engineer, one sentence is enough: **the source pays the cost of your extract**, in locks, CPU, disk reads and memory, at the moment it runs.

> **Mini-challenge:** Suresh first wants to add an index on `ModifiedAt` and turn the hourly job on again. Does the index alone fix Tuesday?

<details><summary>Answer</summary>

It mostly fixes the **blocking**. With an index, the query goes straight to about 40,000 rows instead of reading 600 million. It holds far fewer locks and is unlikely to escalate.

It fixes **none** of Wednesday's problems:

- deletes are still invisible;
- the price job still does not set the column;
- long transactions still save rows behind the marker.

It also adds a write cost to every order insert and update, on the busiest table in the company. And the job still reads the primary (main) database. An index is good first aid. It is not a design for capturing changes.

</details>

### Wednesday: the 3,100 orders that never went away

On Wednesday, finance checks the month's totals. It finds **3,100 cancelled orders** still counted as sales in `gold.fact_sales`. Together they are worth about **$210K** (illustrative).

The order service does not mark cancelled orders. After 24 hours, an archive job **hard-deletes** them (removes the row completely) from `dbo.Orders` and moves them to an archive database. A watermark query asks "which rows have `ModifiedAt` after my marker?" A deleted row has no `ModifiedAt`.

It has nothing at all. The extract never sees it leave, so silver keeps it for ever.

While he checks this, Rahul finds two more blind spots:

- A nightly **price correction job** changes `UnitPrice` with one `UPDATE` on many rows. It does not set `ModifiedAt`, and there is no trigger (automatic database rule) to set it. These corrections never reach the lake.
- A batch import of marketplace orders runs in **one long transaction**. It starts at 10:58 and commits (saves) at 11:07. Its rows have `ModifiedAt` values from 10:58 to 11:06. The 11:00 extract cannot see them, because they are not committed yet. Then it moves its watermark to 11:00. The 12:00 extract asks for rows after 11:00 and skips everything with a time from 10:58 to 11:00. About 2% of marketplace orders went missing every week.

### Wednesday afternoon: the ERP nobody can reach

At 15:00 the inventory team asks for stock levels from the **ERP** (the company's business system). It is a SQL Server 2019 in the distribution centre (warehouse) in Columbus, Ohio. Its server has never been on the internet. The firewall allows no incoming connections.

"Can't you open one small port for us?" you ask the network team.

"No." They're right. A door that is open for you is open for others too.

On Thursday the loyalty team asks for changes in points from `psql-omni-loyalty`, an Azure Database for PostgreSQL flexible server. Nobody on the data team has access, and Suresh is careful. The last time a reporting tool connected to it, the tool kept a transaction open for six hours, and autovacuum (PostgreSQL's clean-up) stopped working.

The Databases track tells a story like this in [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back).

### Why the hourly extract made sense when Rahul wrote it

When Rahul wrote the script:

- `Orders` had 20 million rows;
- the extract ran at 02:00, when nobody was shopping;
- cancelled orders were kept, with a status;
- there was no marketplace.

A `SELECT *` with a watermark was the simplest correct choice.

"Was I wrong?" asks Rahul.

"No," says Suresh. "With 20 million rows at 02:00, I would have said yes to it."

Then the system changed around it. An archive job started deleting rows. A vendor turned RCSI off.

A batch import started using long transactions. A price job did not set the time column. And someone changed the schedule from nightly to hourly without checking what the query did to production at 11:00.

Five sensible changes by five different people. Nothing in the platform made them check. There was no list of extracts, no rule about where they could read from, and no way to capture deletes. You fix that this month.

### What you write on the whiteboard

On Friday you show one table to Vikram, Suresh and **Nisha**:

| Source | Today | Problem | Target pattern |
|---|---|---|---|
| `sql-omni-orders` (Azure SQL Database) | Hourly `SELECT *` with watermark | Locks; misses deletes, late commits and updates that leave no mark | **Change Tracking** now; test **Fabric mirroring** for month 3 |
| Inventory tables, same database | Nightly full load | Slow, but small tables | Keep full load for tables under 1 GB |
| `psql-omni-loyalty` (Azure Database for PostgreSQL) | None | No access | **Logical replication with Debezium to Event Hubs**, with slot monitoring |
| ERP (on-premises SQL Server 2019) | None | Behind a firewall | **ADF Copy with a self-hosted IR**; **CDC** on the ERP for change capture |
| SaaS feeds | Files on SFTP | Fine | Keep; land in bronze as in Chapter 1 |

"Five sources and five ways to read them?" asks Vikram. "Can't we take the best one for all?"

"The best one for the orders table is too expensive for a short list of stores," says Nisha. "That list we just copy, every night."

There is also one rule. Suresh asks you to write it at the top. **No extract reads from a primary OLTP database without the DBA's approval, a named owner and a written cost.**

```mermaid
pie title Month 1 target, 500 source tables by ingestion pattern
  "Watermark, append-only tables" : 140
  "Change Tracking" : 120
  "CDC on the ERP" : 90
  "Full load, small tables" : 85
  "Logical replication via Debezium" : 40
  "Files and SaaS" : 25
```

*These are the 500 tables in `etl.ingestion_control`. No single pattern suits all of them. You must choose one for each table.*

## Under the hood

First the ways to ask "what changed?", from the simplest to the most complete. Then the machine that carries the answer.

> [!WARNING]
> A forgotten PostgreSQL replication slot keeps old log files. It can fill the disk and stop the database.

### Full loads, and why they stop scaling

**In plain English:** a full load throws away yesterday's copy and takes a new one. It is the simplest way to be correct. As the table grows, it is also the most expensive way to stay correct.

A **full load** copies the whole table on every run and replaces the target. It is like counting every item in the warehouse each night to find what changed: slow, but you cannot get it wrong.

But people who count stock would notice that a whole row of shelves is missing. A full load trusts whatever the source returns. So an empty or half-finished read looks exactly like a warehouse emptied overnight.

Full loads have real strengths:

- **They see deletes.** A row that is gone from the source is gone from the copy.
- **They repair themselves.** The next load writes over any bug from an earlier load.
- **They need nothing from the source**: no time column, no triggers, no database features.

They fail when tables get big. A full load reads every row from the source, on every run, over the network, and rewrites every row in the lake. Its cost grows with the size of the **table**, not with the amount of **change**.

OmniRetail has 85 small reference and inventory tables (stores, product categories, warehouses), each under 1 GB. For these, full loads are still the right answer. For 600 million orders, they are not.

> **Aha!** A full load into the lake does not have to write over old data. Save each full copy (snapshot) in bronze as a new set of rows with a date. Then compare in silver. Rows in today's copy but not in yesterday's are inserts. Rows missing from today's copy are **deletes**. This is how you capture deletes from sources that offer nothing else. The cost is storage in the lake, not work for the source.

#### A worked example: catching a closed store with a snapshot diff

`dbo.Stores` has 1,180 rows (illustrative). It has no change capture, and nobody will add it for such a small table. Each night the full load saves a dated copy in bronze. Silver compares the last two copies by the key `StoreId`:

| Key | In Monday's snapshot | In Tuesday's snapshot | Silver concludes |
|---|---|---|---|
| 214 | Yes, "Dayton Mall" | No | **Delete**: the store closed, mark it inactive |
| 305 | Yes, "Akron East" | Yes, "Akron Eastgate" | **Update**: the row hash changed |
| 990 | No | Yes, "Columbus Outlet" | **Insert**: a new store |
| The other 1,178 | Yes | Yes, same hash | No change |

Three changes are found. One is a delete that no watermark could ever see. The source only had to answer one cheap `SELECT` at 02:00.

> **Boundary check:** the cost of a full load grows with the table, not with the change, so it has a limit. When the read or the rewrite no longer fits its time slot, or the source feels it, the table is too big for this method. Comparing snapshots finds deletes only between snapshots. A row created and deleted between two snapshots is never seen.

**Special cases:**

- **The empty snapshot.** The source owner is reloading the table, or a permission change returns zero rows. Then the comparison "deletes" every store. Protect yourself: refuse any change that deletes more than a set share of rows (say 5%), and alert a person instead.
- **No stable key.** Without a business key you cannot tell an update from a delete plus an insert. As a backup plan, hash (fingerprint) the whole row, and accept that every edit looks like a replacement.
- **Small tables grow.** "Under 1 GB" today is a date to check again, not a promise. Record each table's size in `etl.ingestion_control` and alert when one passes the limit.

### High-watermark loads: the bookmark

**In plain English:** remember the newest change you copied last time. Next time, ask only for rows newer than that. It is cheap because you read only the end of the table.

A **high-watermark load** remembers the highest value it has seen in a column that only goes up. Next time it reads only rows above that value. It is like a bookmark in a book that people keep adding pages to: you read only the new pages.

The watermark column is usually one of:

- a **last-modified timestamp** (`ModifiedAt`), set by the application or a trigger;
- an **ever-increasing key** (an identity column or sequence), which works only for append-only tables;
- a **`rowversion`** column in SQL Server. The database raises it automatically on every insert and update of the row, so application code cannot forget it.

The query looks like this. The marker is stored in `etl.watermarks` (Chapter 1):

```sql
SELECT OrderId, LineNumber, Quantity, UnitPrice, Status, ModifiedAt
FROM   dbo.OrderLines
WHERE  ModifiedAt >  @last_watermark
  AND  ModifiedAt <= @this_run_upper_bound;
```

Two details matter:

- The **upper limit** is fixed at the start of the run. So rows written during the copy are taken next time, not half now.
- The new watermark is that upper limit. You save it **only after** the target is committed, as Chapter 1 showed.

For example, with an index on the time column, the 11:00 run reads 40,000 changed orders and leaves the other 600 million alone.

"So why don't we use it everywhere?" asks Nisha.

"Because it can only find rows that are still there," says Rahul. He learned that on Wednesday.

Watermark loads are cheap and simple. They are often the best choice for **append-only** tables (rows are only added: sales events, clickstream, audit logs) that have an indexed column kept by the database. Lakeflow Connect's query-based database connectors (GA 2026-05-29 for SQL Server, PostgreSQL, Oracle, MySQL and others) and Fabric's Copy job offer this pattern as a managed option.

They follow a column (the cursor column) instead of using CDC.

#### A worked example: the 12:00 run, with a lookback

Here is one run of the `OrderLines` watermark load, with the 15-minute lookback (reading a bit further back) described below. The numbers are illustrative:

1. The marker in `etl.watermarks` says **11:00:00**. This is the highest `ModifiedAt` that the 11:00 run loaded.
2. The run fixes its upper limit **from the source**: `SELECT MAX(ModifiedAt)` returns **11:59:58**.
3. It reads from **10:45:00** (the marker minus 15 minutes) to 11:59:58. That is **41,200 rows**. **2,900** of them were already loaded last hour.
4. The silver MERGE updates those 2,900 to the same values (no harm) and inserts or updates the rest.
5. The marketplace batch with times 10:58 to 11:06, committed at 11:07, is now inside the range. It is captured.
6. Only after the lake commit does the marker move to 11:59:58.

Now suppose the batch had started at 10:30 and committed at 10:55. Its rows with times 10:30 to 10:45 are outside every range. That is the limit of a lookback.

> **Boundary check:** you can trust a watermark only as much as the column behind it. It is safe for append-only tables with an indexed column that the database keeps. It never sees deletes. A lookback makes the late-commit gap smaller but cannot close it. Every minute of lookback is read again on every run.

**Special cases:**

- **`NULL` in the watermark column.** `WHERE ModifiedAt > @x` never matches a `NULL`. So rows added by code that leaves it empty are skipped for ever. Make the column `NOT NULL` with a default value, or handle `NULL` rows separately.
- **Local time and summer time.** A `datetime` in local time repeats one hour every autumn, so the watermark skips it or reads it twice. Store UTC, or use `rowversion`.
- **No index.** Without one, the cheap query becomes Tuesday's 38-minute scan. Check the query plan before you schedule it every hour.

### Three ways a watermark lies

**An everyday example:** a teacher marks each child present as they walk past the desk. Where the watermark goes wrong:

- A child leaves by the back door and is never marked out (a delete).
- A child changes seat without passing the desk, and the old seat stays recorded (an update that does not set the column).
- A child was in the corridor when the list closed, then comes in, and is marked absent all day (a late commit).

The teacher can look round the room. A watermark query cannot; it sees only the time marks.

A watermark answers "which rows have a newer mark than my marker?" That is not the same as "what changed?" They differ in three ways. Wednesday found all three.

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

*Only one of the four paths ends in "captured". Watermarks are fine for data that is only added. They are dangerous for anything that is updated or deleted.*

**1. Deletes are invisible.** A hard-deleted row leaves nothing to query. Fixes, from weakest to strongest:

- ask the application to soft-delete (only mark the row, with a status or `IsDeleted` flag); this changes the schema of someone else's system;
- compare full lists of keys from time to time (the Aha! above);
- use log-based capture, which records deletes as events.

**2. Updates that skip the column.** Any code that updates a row without setting `ModifiedAt` is invisible. Examples are a bulk fix, a manual correction by a DBA, or a stored procedure written before the column existed.

A trigger can force it to be set, but costs something on every write. The database itself keeps SQL Server's `rowversion`, so it cannot be skipped. That makes it a much better watermark than a time that the application sets.

**3. Late commits.** A row's time is set when the statement runs. Other sessions see the row only when the transaction **commits**.

A long transaction can save rows with times that are already behind your marker. The normal defence is a **lookback window**: read from `@last_watermark - 15 minutes`, and let the idempotent MERGE handle the overlap.

This makes the problem smaller but cannot remove it, because a transaction can always be longer than your window. Even `rowversion` has this problem: it is set when the row is written, not when it is committed.

> **Watch out!** One kind of watermark uses the copy server's clock: "rows changed since I last ran at 11:00". Another uses the data's own highest value: "rows after the highest `ModifiedAt` I loaded". The clock kind is worse. Clocks on different servers are not the same. Time zones and summer time changes have lost many hours of data. Always set the next watermark from the data. Or use a database value such as a change tracking version or a log sequence number.

The deeper point: a watermark asks the **table** what changed. Only the database's **log** really knows what changed, in commit order, including deletes. Everything else in this chapter reads the log, or something made from it.

> **Boundary check:** these are not rare bugs. They come from the design. Any table that more than one piece of code updates or deletes will meet at least one of them in time. Comparing keys from time to time finds the damage afterwards. Only log-based capture stops it.

> **Mini-challenge:** Rahul suggests changing the `OrderLines` watermark from `ModifiedAt` to a new `rowversion` column. Which of the three problems does that fix?

<details><summary>Answer</summary>

Only the second. The database raises `rowversion` on every insert and update, so the price correction job can no longer be missed. Deletes are still invisible, because a deleted row has no `rowversion`.

Late commits remain, because `rowversion` is set when the row is written, not when the transaction commits. It is a better watermark, not a record of changes.

</details>

### SQL Server Change Tracking: a ledger of which rows changed

**In plain English:** with Change Tracking, SQL Server keeps a short list of which rows changed and how. Your job can ask "what is different since last time?" and get an exact answer, including deletes.

Think of **Change Tracking (CT)** as a visitors' book at the door of each table. Each time a row is inserted, updated or deleted, SQL Server writes three things into a hidden side table:

- the row's **primary key**;
- the kind of change;
- a **version number**.

It does this **in the same transaction** as the change. It does not record the old or new values, only "row 1042 changed in version 88,211".

A copy job then asks "what changed since version 88,000?" It gets back a list of keys and kinds of change. For inserts and updates, it joins those keys to the live table to read the values *now*. For deletes it has the key, which is all it needs to delete the row later.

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

*CT tells you which keys changed and how. You read the current values from the table, under snapshot isolation, so that the version number and the rows match.*

What you need to know about CT:

- **It needs a primary key** on each tracked table.
- **It is synchronous (done at once) and light.** The cost is one extra small write for each changed row, inside the user's transaction. This is a real but usually small cost. Measure it on your busiest tables before you turn it on everywhere.
- **It keeps no history of values.** If a row changed five times since your last copy, you see one change and read the current value. For a copy in the lake, that is usually what you want. For "every price a product ever had", it is not.
- **Old changes are deleted after a time.** CT keeps changes for a retention period (2 days by default, set for each database). An automatic clean-up then deletes older ones. If your job is further behind than that, the versions it needs are gone. `CHANGE_TRACKING_MIN_VALID_VERSION` gives the oldest version still there. If your marker is older, you **must** copy the whole table again. Your job must check this on every run, not hope.
- **Use snapshot isolation to read.** Microsoft advises reading the current version and the changes inside one `SNAPSHOT` transaction. Then the version number and the rows describe the same moment. It needs `ALLOW_SNAPSHOT_ISOLATION ON` on the database. It reads row versions instead of taking shared locks, so it does not block writers.

For OmniRetail's `Orders` problem, CT is the fastest improvement: no new systems, deletes are captured, nothing depends on `ModifiedAt`, and the query is cheap. Suresh agrees on one condition: the extract must read from a **replica** (a read-only copy), explained below.

#### A worked example: one hour of `OrderLines` changes

The marker is version **88,000**. During the hour, this happens (illustrative):

| What the application did | What `CHANGETABLE(CHANGES ...)` returns |
|---|---|
| Line 1042 updated three times (quantity, then price, then status) | One row: `U`, key 1042, latest version |
| Line 1043 deleted | One row: `D`, key 1043 |
| Line 1077 inserted | One row: `I`, key 1077 |
| Line 1090 inserted at 11:10, deleted at 11:40 | One row for key 1090, reported as a change you must treat as a delete (check the current docs for exactly how an insert-then-delete is reported) |

The job joins the keys to the live table. 1042 and 1077 return current values. 1043 and 1090 return nothing, which the `LEFT JOIN` expects. The job saves **88,400** as the new marker after the lake commit. Three writes to line 1042 cost the lake one row. That is the trade that CT makes.

> **Boundary check:** CT tells you **that** a row changed, never **what it was before**. If the business asks "what was the price before the correction?", CT cannot answer. You need CDC or a history table. CT also adds a small write inside every user transaction on tracked tables. The order service feels this cost directly.

**Special cases:**

- **Primary key changes.** Changing a key value looks like the old key leaving and a new key arriving. So silver must handle a delete and an insert from one statement. Check the current docs for how your version reports it.
- **`TRUNCATE TABLE`** (empty the table at once). It is not logged row by row, so CT cannot report each delete. Instead the minimum valid version moves, and every reader must copy the table again. Ask source owners to tell you before they truncate a tracked table.
- **Slow clean-up.** The automatic clean-up runs in the background, so changes older than the retention period may stay for a while. Never depend on that. Only the check against `CHANGE_TRACKING_MIN_VALID_VERSION` is reliable.

> **Mini-challenge:** Line 1090 above was inserted and deleted between two runs, so the lake never saw it. The extract now gives silver a delete for a key that silver never had. What must the silver MERGE do?

<details><summary>Answer</summary>

Nothing, without any error. The delete part must apply only `WHEN MATCHED`. Then a delete with no match does nothing: no error, and no new empty row. Write a test for it: "a delete for an unknown key leaves silver unchanged". If not, you create ghost rows full of nulls.

</details>

### SQL Server CDC: reading the transaction log

**In plain English:** CDC keeps a full diary of every change to a table. It holds the values before and after, in the exact order in which the changes were committed. You read the diary instead of the table.

**Change Data Capture (CDC)** works differently. It does not write a visitors' book during each transaction. Instead, it is like a clerk who reads the **transaction log** later and copies every change into a journal.

In SQL Server, that clerk is the **capture job**. It uses the same **log reader** as transactional replication (SQL Server's copy feature). It reads the log for saved changes to tracked tables and writes them into **change tables** (`cdc.dbo_OrderLines_CT`). There is one row for each change, with:

- `__$start_lsn`: the **log sequence number** (position in the log) of the commit, which puts changes in the exact order they were committed;
- `__$seqval`: the order within the transaction;
- `__$operation`: 1 = delete, 2 = insert, 3 = update (before image), 4 = update (after image);
- `__$update_mask`: which columns changed;
- every tracked column's value.

A **clean-up job** deletes change rows older than the retention period. The default is **3 days**, 4,320 minutes (check the current docs for your version). Azure SQL Database has no SQL Server Agent (the job scheduler), so CDC uses a built-in scheduler to run capture and clean-up.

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

*Capture runs later, after the commit. The user's transaction never waits for it. But the log cannot be cleared until capture has read it.*

What you need to know about CDC:

- **Full history, including deletes, in commit order.** You get every change with the old and new values. You need this to rebuild SCD2 history, check changes or feed a stream of events.
- **Ordered by LSN, the database's own counter.** No clocks, no `ModifiedAt`, and no late-commit problem. A change appears in the log only when it is committed, and its LSN follows the commit order. The LSN is the perfect watermark.
- **Net changes** (`cdc.fn_cdc_get_net_changes_...`) turn many changes into one row for each key, over a range of LSNs. They need a primary key or unique index on the source table.
- **Asynchronous (done later).** The user's transaction does not wait for capture. The delay is usually seconds. It grows when the log reader falls behind.
- **The log cannot be cleared until capture reads it.** This is the big risk. If the capture job stops, the log grows (`log_reuse_wait_desc` shows `REPLICATION`) until the disk or the database's log limit is full. A stopped capture job will become a production incident.
- **Schema changes need care.** Adding a column to a table with CDC does not add it to the existing capture instance (the capture setup). You create a second capture instance with the new column list, move readers to it, then delete the old one. A table can have at most two capture instances, which is just enough for this.
- **Supported** in SQL Server (Standard and Enterprise editions since 2016 SP1), Azure SQL Managed Instance, and Azure SQL Database (with service tier requirements; check the current docs).

The Databases track shows CDC used for a live migration in [2. T-SQL: CDC on the payouts source](#db-cloud-migrations/h-2-t-sql-cdc-on-the-payouts-source). For reporting it runs for ever. So someone must own its retention, monitoring and schema changes.

SQL Server 2025 adds **change event streaming** (preview). It streams changes from the database to Azure Event Hubs without a change table in between. Keep an eye on it. Do not build the ERP on a preview feature.

#### A worked example: one stock update, seen through CDC

At 14:02 the ERP moves 40 units of product code (SKU) `TBL-0091` in the Columbus warehouse from "on hand" to "reserved". One `UPDATE` creates two rows in `cdc.dbo_StockLevels_CT` (values illustrative):

| `__$start_lsn` | `__$operation` | `QtyOnHand` | `QtyReserved` |
|---|---|---|---|
| `0x0000A1F3...` | 3 (before) | 120 | 10 |
| `0x0000A1F3...` | 4 (after) | 80 | 50 |

Both rows have the LSN of the same commit. At 14:30 a second update moves 20 more. The hourly read asks `fn_cdc_get_net_changes` for the range.

It returns **one** row for the key, operation 4, with the final values (60 and 70). The full-history function (`fn_cdc_get_all_changes`) would return all four rows. That is what you want for an audit of stock movements.

> **Boundary check:** CDC gives you the change, not the reason. It records that 40 units moved, not which order reserved them. It works only if the capture job works. On SQL Server, that means SQL Server Agent must be running.

**Special cases:**

- **The empty range.** When nothing changed since the last run, the "from" LSN is after the "to" LSN. The change functions then raise an error instead of returning no rows. First check `@from_lsn <= @to_lsn`, and return an empty result (the code in example 3 does this).
- **`TRUNCATE TABLE` is refused** on a table with CDC. An ERP clean-up job that truncates a staging table will start failing on the day you turn CDC on. Find these jobs first.
- **Big batch updates.** One statement that changes 5 million rows writes 10 million change rows (before and after). The change tables and capture delay grow together. Plan retention storage for the largest batch, not an average day.

> **Mini-challenge:** After Friday's ERP updates, SQL Server Agent does not restart. Nobody notices. What breaks, and in what order?

<details><summary>Answer</summary>

1. At first you see nothing: the ERP keeps working.
2. The capture job is not reading the log. So change tables stop growing, and `log_reuse_wait_desc` shows `REPLICATION`. The log cannot be cleared and keeps growing.
3. The lake's next reads return no new changes. This looks like a quiet weekend.
4. OmniRetail's 24-hour lag alert starts on Saturday evening. This is the first sign.
5. If nobody acts, the log fills its disk and the ERP stops accepting writes.

That is why the lag alert exists, and why "is SQL Server Agent running?" belongs on the checklist after updates.

</details>

### Retention, log growth and the cost to OLTP

**In plain English:** both features keep changes for a limited time and then throw them away. If your reader is away for longer than that, the changes it needed are gone. The only way back is to copy the whole table again.

**An everyday example:** a shop's security camera keeps seven days of video and then records over it. The manager is away for ten days, then wants to check something from day one. That video is already gone. Nobody did anything wrong. The video was kept for less time than the manager was away.

Both CT and CDC add cost on the source. "Nothing is free," says Suresh. "Tell me when I pay: during the sale, or after it?" That's the second row, and he won't approve anything before he has read it:

| | Change Tracking | CDC |
|---|---|---|
| What it records | Keys, operation and version | Every change with column values, before and after |
| When the cost is paid | Inside the user's transaction (synchronous) | After commit, by the capture job (asynchronous) |
| Write-path cost | Small extra write per changed row, in-transaction | None in-transaction; extra log reading and change-table writes afterwards |
| Storage cost | Small internal table, cleaned by retention | Change tables can be large; size with change volume times retention |
| Log impact | Very small | The log cannot be cleared until capture reads it; a stuck job makes the log grow |
| History | Latest state only | Full history in LSN order |
| Requires | Primary key | Primary key or unique index for net changes; none for all changes |
| Retention default | 2 days | 3 days (cleanup job) |
| Falls behind retention | Must full-reload the table | Must full-reload the table |
| Best for | Keeping a copy in the lake up to date | History, audit, SCD2 from source, event streams |

*These defaults come from Microsoft documentation at the time of writing; check the current docs for your version and tier.*

The most important comparison is **retention against your longest failure**. For example, the lake copy may be down for a long weekend (Friday night to Tuesday morning is about 80 hours). If retention is 2 days, you lose your change history and must copy everything again.

OmniRetail sets CT retention to **7 days** and CDC retention on the ERP to **5 days**. It alerts when any reader's marker is more than 24 hours behind.

#### A worked example: sizing CDC on the ERP

The ERP's `StockLevels` table has about **2 million updates a day** (illustrative). Each update writes two change rows (before and after) of about 200 bytes:

| Step | Arithmetic | Result |
|---|---|---|
| Change rows per day | 2,000,000 updates × 2 rows | 4,000,000 rows |
| Bytes per day | 4,000,000 × 200 bytes | about 800 MB |
| Held for retention | 800 MB × 5 days | about **4 GB** |

Four gigabytes on the ERP's data disk is the price of surviving a long weekend. With the default 3 days it would be about 2.4 GB, and the 80-hour failure above would lose the history.

> **Boundary check:** longer retention is not free. It needs more storage on the source, a bigger clean-up job and, for CT, a larger hidden table to join with. It gives you time to recover, not correct results. A reader that does not check the minimum valid version still loses data without any error, however long the retention is.

> **Mini-challenge:** OmniRetail plans to stop the lake platform for **nine days** to move storage. CT retention on the orders database is 7 days. What are the choices, and which would you choose?

<details><summary>Answer</summary>

There are three choices:

1. Raise CT retention to, say, 12 days before the stop. This is cheap and easy to undo, but plan the bigger side table with Suresh.
2. Keep a small extractor running that saves changes into bronze during the stop. This has more moving parts.
3. Accept a full copy of every tracked table afterwards. This is heavy for the source.

Raising retention in advance is usually the right choice. Whatever you choose, keep the minimum-valid-version check on. Then a mistake fails with a clear error.

</details>

### PostgreSQL logical replication: WAL, publications and slots

**In plain English:** PostgreSQL already writes every change into its own log before doing anything else. Logical replication lets you read that log as a stream of row changes. A slot makes sure the database keeps the log until you have read it.

PostgreSQL has no feature called CDC, because it does not need one. Every change is already written to the **write-ahead log (WAL)** before it is applied, so the database can recover after a crash. **Logical decoding** turns this low-level log ("these bytes changed on this page") into logical changes ("a row with `member_id` 7731 in `loyalty.points_ledger` was inserted with these values").

Three parts make it work. A picture helps:

- the WAL is a **river** that flows past the database;
- a **publication** is a list of the fish you want;
- a **replication slot** is a **net** fixed in the river. It holds everything after a certain point until you collect it.

1. **`wal_level = logical`.** The server must write enough information into the WAL for decoding. On Azure Database for PostgreSQL flexible server it is a server setting. Changing it needs a restart (check the current docs for the exact setting and any Azure-specific switches).
2. **A publication** lists which tables to send (and, since PostgreSQL 15, which rows and columns): `CREATE PUBLICATION omni_loyalty_pub FOR TABLE loyalty.members, loyalty.points_ledger;`.
3. **A replication slot** is a named, saved position in the WAL, with an output plugin that formats the changes. `pgoutput` is built into PostgreSQL (version 10 and later), so you install nothing extra. Debezium supports it, and managed services usually need `plugin.name=pgoutput` set explicitly. The slot remembers the last position that its reader **confirmed**. PostgreSQL **keeps every WAL file after that position** until the reader confirms more.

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

*The dashed arrow is the important one. If confirmations stop, the slot keeps WAL on the database's disk until someone notices.*

Problems that surprise teams:

- **Updates and deletes need a replica identity** (a way to identify the old row). By default PostgreSQL logs the old **primary key**. A table without a primary key needs `REPLICA IDENTITY FULL` (which logs the whole old row and creates more WAL) or a unique index.
- **Table structure changes (DDL) are not sent.** Debezium notices a new column when the first row with it arrives. So bronze must cope (the rescued-data column from Chapter 1). Removing and renaming columns needs a planned change on both sides.
- **Sequences** (number counters): logical replication of sequences is new in **PostgreSQL 19** (released 2026-11-19; preview on flexible server at the time of writing).
- **First copy (snapshot).** A new slot only sees changes from the moment it is created. So Debezium first takes a consistent **snapshot** of the existing rows, then reads from the slot. On a large table, this snapshot is a long read. Plan it like any other heavy query.
- **Failover** (switching to the standby server). In the past, a logical slot existed only on the primary. It was lost on failover, and you had to copy everything again. PostgreSQL 17 added failover slots that can be kept in step on a standby. Flexible server has its own way to keep slots across HA (high availability) failover. Check the current Azure docs before you depend on either.

> **Boundary check:** logical replication sends **row changes in commit order**, only for published tables. It does not send schema changes. It needs a replica identity for updates and deletes. And for every slot, the server must keep the log on its own disk.

**Special cases:**

- **Large values that did not change.** PostgreSQL stores big text and JSON values separately (called TOAST). An update that does not change such a column does not log its value. So Debezium sends a placeholder (`__debezium_unavailable_value` by default). Silver must keep the old value when it sees the placeholder, or you use `REPLICA IDENTITY FULL` on that table.
- **Very large transactions.** Changes are sent at commit. So a points recalculation that updates 3 million rows arrives in one large block when it commits, not slowly. Plan reader capacity for the biggest batch job, not an average minute.
- **`REPLICA IDENTITY FULL` creates more WAL.** Every update and delete logs the whole old row. On `points_ledger` it is a temporary fix: add the primary key and go back to the default.

### A publication changes your writes and picks up newcomers

A publication looks like a passive list of tables, but it also affects the application that writes to them.

**Replica identity.** For an update or delete, the reader must know which row changed. PostgreSQL uses the primary key for this. A table with no primary key and no other identity can still take inserts. But once it is in a publication that sends updates and deletes, those statements **fail on the source database**. The application gets the error, not the pipeline. So before you publish, list the tables without a primary key. Add a key, or point to a suitable unique index with `REPLICA IDENTITY USING INDEX`. `FULL` works as a temporary fix, with more WAL. After the change, run a test update and delete on each table, and watch the database log.

**Name the tables and columns.** `FOR ALL TABLES` also takes every table created later. A table published without a column list also sends every column added later. So a developer's harmless migration can send private data into Event Hubs, where you can't delete single events. Debezium can create a publication for all tables by default, so create it yourself:

```sql
CREATE PUBLICATION omni_loyalty_pub FOR TABLE
  loyalty.members (member_id, tier, home_store),
  loyalty.points_ledger;
```

A column list needs PostgreSQL 15 or later, and it must include the identity columns if updates are sent. The price is that a new column arrives only after somebody adds it. That is the point: a person decides. Check `pg_publication` and `pg_publication_tables` in your pipeline tests, and fail the test when the list differs from the approved one.

### The slot that filled the disk

Here is the danger that Suresh fears most. A replication slot **guarantees** that WAL is kept until its reader confirms it. That makes it reliable. It also makes it dangerous: **if the reader stops, the WAL keeps growing.**

The reader can stop for simple reasons. For example, Kafka Connect may be scaled to zero to save money. A password may expire or a connector may crash. Or someone removes a deployment but not its slot. The slot keeps every WAL file after its `restart_lsn` (restart position).

On a busy server that can be tens of gigabytes an hour. When the disk is full, the database stops accepting writes. A slot also stops the clean-up of old rows in the **system catalog** (the database's own tables), through its `catalog_xmin`. So the catalog grows too.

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

*With a limit, the worst case is a lost slot and a new full copy. Without a limit, the worst case is a production outage. Set the limit.*

#### A worked example: a Friday-night outage, with and without the cap

Suppose `psql-omni-loyalty` writes about **2 GB of WAL an hour** and has **156 GB** of free disk (both illustrative). At 20:00 on Friday, an expired password stops Kafka Connect:

| Time | Retained WAL | No cap | Cap of 64 GB, alerts as below |
|---|---|---|---|
| Fri 20:10 | 0.3 GB | Nobody knows | Alert: slot inactive for 10 minutes |
| Fri 22:30 | 5 GB | Nobody knows | Alert: 5 GB of consumer lag |
| Sat 06:00 | 20 GB | Nobody knows | Page: 20 GB |
| Sat 12:00 to Sun 04:00 | 32 to 64 GB | Disk filling | `wal_status` shows `extended`; past 64 GB it turns `unreserved` and the slot is **lost** |
| Mon 08:00 | 120 GB | 36 GB free; one busy sale away from a stopped database | Re-snapshot the two loyalty tables; database never at risk |

The defences, all of which OmniRetail uses:

1. **Limit the kept WAL** with `max_slot_wal_keep_size` (PostgreSQL 13 and later). If a slot needs more, PostgreSQL cancels it (`wal_status = 'lost'`) instead of filling the disk. You lose the slot and must copy the tables again, which is annoying. But you keep the database, which is the point. PostgreSQL 18 also added `idle_replication_slot_timeout`, which cancels slots that nobody uses for too long (check the current docs and which settings Azure supports).
2. **Watch every slot**: `active`, `wal_status`, and how many bytes `confirmed_flush_lsn` is behind the current WAL position. Alert at a few gigabytes. Page (wake a person) at a higher level. The query is in the code section.
3. **Heartbeats for quiet databases.** A server may have several databases. A quiet database's slot may not move forward, even though other databases create WAL, because no change arrives in *its* tables to confirm. Debezium's `heartbeat.interval.ms`, with a `heartbeat.action.query` that writes to a very small heartbeat table, keeps the slot moving.
4. **Delete slots when you remove a reader.** Removing a CDC pipeline has two steps, and the second is `pg_drop_replication_slot`.
5. **Page on a stopped connector.** A connector that fails on one bad event stops confirming, and the slot starts to grow. A failed Kafka Connect task must alert a person within minutes, not be found on Monday.

The Databases track explains why old data that cannot be cleaned makes the database bigger, in [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back). A replication slot is one of the "suspects" in that story, and this is why.

> **Boundary check:** the limit protects the database, not the data. A lost slot means a new full copy. Changes during the gap reach the lake only through that copy, so deletes during the gap appear as rows missing from the copy. Set the limit so that a realistic failure (a weekend) fits under it.

> **Mini-challenge:** Kafka Connect is running and the slot shows `active = true`, but `consumer_lag` (how far the reader is behind) has grown for two hours. Which OmniRetail alert starts, and what is the likely cause?

<details><summary>Answer</summary>

Not the "inactive" alert, because the connector is connected. The 5 GB lag alert starts when the lag passes 5 GB (two and a half hours at 2 GB an hour). "Active but not moving" usually means the connector is stuck.

A task failed on one event that it cannot convert while the worker stays up, or the reader cannot write to Event Hubs. That is why OmniRetail alerts on **lag in bytes**, not only on `active`.

</details>

### Debezium into Event Hubs over the Kafka protocol

**In plain English:** Debezium reads each database's change log and rewrites every change as a standard message: "this row, before, after, when". Event Hubs is the post room that these messages pass through on their way to the lake.

**An everyday example:** a court typist records every word in the order it was said, and a news service sends each line to its subscribers. But the service is at-least-once. So after a short failure, a subscriber may get the same line twice and has to notice.

**Debezium** is a free, open-source set of CDC connectors. It reads PostgreSQL logical replication slots, SQL Server CDC change tables, MySQL binlogs, Oracle redo logs and more. It turns each change into a structured event with:

- the row's values **before** and **after**;
- the kind of change (`c` create, `u` update, `d` delete, `r` snapshot read);
- details about the source (LSN, transaction ID, commit time).

So every source looks the same to later steps. That is its biggest benefit.

Debezium can run in two ways:

- **on Kafka Connect**: a group of workers that keeps its settings, positions and status in three Kafka topics. You run it on AKS, Container Apps or VMs.
- as **Debezium Server**: a single application with a built-in **Azure Event Hubs sink** (output) (`debezium.sink.type=eventhubs`).

**Azure Event Hubs** speaks the Kafka protocol on its Standard, Premium and Dedicated tiers. So a Kafka client (including Kafka Connect) can treat an Event Hubs **namespace** as a Kafka cluster and an **event hub** as a topic.

Partitions, consumer groups and offsets (positions) match one to one. The address uses port 9093 with SASL_SSL. You sign in with either Entra ID OAuth (SASL OAUTHBEARER, recommended) or a SAS connection string (SASL PLAIN).

The Messaging track covers this in [Event Hubs — Kafka-shaped, Azure-managed](#messaging-kafka/h-event-hubs-kafka-shaped-azure-managed). Entra ID setup for Kafka clients is in [5. Kafka clients on the Event Hubs Kafka endpoint, with Entra ID](#messaging-kafka/h-5-kafka-clients-on-the-event-hubs-kafka-endpoint-with-entra-id).

> **Why Event Hubs, and not our own Kafka?** Debezium needs a Kafka address, not a Kafka cluster. Event Hubs gives that address, and OmniRetail patches no servers and disks. Own Kafka has more functions: on Event Hubs, Kafka Streams and Kafka transactions are only in preview, and only on Premium and Dedicated. **I'd change when** a team really uses Kafka Streams, or the same system must run in three clouds. [Duel in detail](#why-events/h-event-hubs-or-your-own-kafka)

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

*Debezium confirms the slot position only after Event Hubs has confirmed it received the events. So nothing is lost. A crash between the two can send events again, so copies are possible.*

Important design choices:

- **Use the table's primary key as the event key** (Debezium's default). Event Hubs keeps order inside a partition, so all changes to `member_id` 7731 arrive in order.
- **Expect copies.** Event Hubs is at-least-once, and Debezium may send again after a restart. Silver must MERGE on the primary key and apply an event only if its LSN is **newer** than the one already applied (code below). That is effectively-once, as in Chapter 1.
- **Deletes arrive twice by default**: a delete event, then a **tombstone** (the key with a null value) that Kafka's log compaction (clean-up) uses. Your bronze reader should keep the delete event and can ignore tombstones.
- **Kafka Connect's internal topics must be compacted** (keep only the latest value for each key). Event Hubs creates them automatically through the admin API when Kafka Connect starts.
- **Use a recent Debezium.** The Microsoft Learn guide for Debezium with Event Hubs is old (Debezium 1.2 and `wal2json`). Use Debezium 3.7 with `pgoutput`.
- **Sign-in.** Debezium connects to PostgreSQL with a password for its own role, which has `REPLICATION` and `SELECT` on the published tables. Store that password in Key Vault and change it regularly. Connect to Event Hubs with Entra ID rather than a SAS key where your Kafka client setup allows it.

Fabric offers a managed way to do this. **Eventstreams** can read CDC from Azure SQL Database, SQL Server on a VM, PostgreSQL and others. A preview feature called **DeltaFlow** turns Debezium-style CDC events into tables ready for reports. Eventstreams are also at-least-once.

#### A worked example: the restart that resent 50 events

To keep it simple, number the events 1, 2, 3. Debezium has sent events up to number 200 to Event Hubs, and Event Hubs has confirmed them. Its last **committed offset** (the saved source position) covers event 150. Then the worker restarts for updates:

1. After the restart, Debezium continues from its saved offset, 150.
2. It sends the changes from 151 to 200 **again**. Event Hubs now has two copies of each.
3. The bronze stream saves both copies. Bronze is a true record, including copies.
4. The silver MERGE sees member 7731's change (event 180, with one LSN) twice. The first is applied. The second fails the `s.lsn > t._source_lsn` check and is ignored.

> **Boundary check:** Debezium plus Event Hubs keeps order only **for each key inside a partition**, never across tables or partitions. A tier change in `members` and the ledger entry that caused it travel in different event hubs and can arrive in either order. So do not join them while they travel. Join them in silver after both have arrived.

**Special cases:**

- **Event size.** Event Hubs limits the size of one event, depending on the tier. A row with a large JSON column can be too big and stop the connector. Check the current limit, and remove or shorten very large columns.
- **Event Hubs retention.** Events expire after the hub's retention period, whether or not anyone read them. If the bronze stream is down longer than that, the events are gone, and the slot has already moved on. The only recovery is a new full copy.

### Excluding and masking sensitive columns at capture

Change capture copies **every column** unless you say otherwise. Each copy then lives on: in change tables, in Event Hubs, in captured files, in bronze and in old Delta versions. Removing a value from all those places later is slow and hard to prove. It is far easier never to copy it.

So decide column by column before you switch capture on. Ask who downstream needs the value. If nobody does, leave it out as close to the source as you can:

| Where | How | Effect |
|---|---|---|
| SQL Server CDC | `@captured_column_list` in `sys.sp_cdc_enable_table` | Column never enters the change table |
| PostgreSQL | Column list in the publication | Column is never sent |
| Debezium | `column.exclude.list` or `column.include.list` | Column never reaches Event Hubs |
| Debezium | `column.mask.hash` settings | A hash is sent instead of the value |

Suppose OmniRetail's loyalty table holds a date of birth that no report uses. It goes on no list at all. An email address that is needed only to match records can be hashed. A hash is not anonymous, because someone can guess values and compare, so protect it like personal data.

Changing the list of an existing SQL Server capture means creating a new capture instance. Plan the switch, so no changes are lost.

**How to see that it works.** Insert a test row with an easy-to-find fake value. Then search the change table, the events and bronze for it. Repeat this after every schema change, and alert when a new source column has no decision.

### Fabric mirroring: zero-ETL replication

**In plain English:** mirroring is change capture offered as a ready product. You choose the source and the tables. Fabric keeps an up-to-date Delta copy in OneLake, and you do not write or run a pipeline.

**An everyday example:** mail forwarding. You do not go back to your old house to collect letters; the post office sends each one to your new address. It isn't magic, though: forwarding still needs the old house's postman to do the work, and mirroring still runs a change mechanism on your source.

All the patterns so far are "build your own copying": choose a capture method, run a process that reads it, save the changes and merge them. **Fabric mirroring** is Microsoft's answer to "can the platform just do that for me?"

You point mirroring at a supported source. Then:

1. Fabric sets up change capture on the source and takes a first full copy.
2. The source publishes changes, as often as every **15 seconds**.
3. A replicator **merges them into Delta tables in OneLake**.

Each mirrored database gets a read-only **SQL analytics endpoint**. Spark, Power BI (Direct Lake) and anything that reads Delta can query the tables. There is no pipeline to write, no watermark and no MERGE.

There are three kinds:

- **database mirroring** copies data into Delta;
- **metadata mirroring** copies only the catalog (list of tables) and reads data where it is, through shortcuts (Azure Databricks, Snowflake);
- **open mirroring** lets any application write change data into a landing folder through public APIs.

What's GA, as of the Learn page dated 2026-11-19:

| Status | Sources |
|---|---|
| GA | Azure SQL Database, Azure SQL Managed Instance, SQL Server, Azure Database for PostgreSQL, Azure Cosmos DB, Oracle, SAP Datasphere, Snowflake (database and metadata), Google BigQuery, Azure Databricks (metadata), open mirroring, Fabric SQL database (automatic) |
| Preview | Azure Database for MySQL, Dremio catalog, SharePoint List |

*Oracle and SAP Datasphere went GA in March 2026; BigQuery in September 2026. Check the mirroring overview page for the current list and the limits of each source.*

Billing, without prices:

- on F2 or larger capacity, **copying compute does not use capacity units**;
- you get free storage for mirrored data, more with larger capacity;
- **queries** on mirrored data are charged normally.

If the capacity is **paused, copying stops**. Mirrored tables are vacuumed automatically. The default retention is 1 day for databases mirrored after mid-June 2025 (change it with `retentionInDays`). "Extended mirroring" (Change Data Feed and views on mirrored data) is a paid option.

Mirroring also has costs and limits:

- **It still reads the source.** Mirroring uses a change mechanism on the source (for PostgreSQL, logical replication and a slot). So the DBA still needs to know, and you still need to watch the slot.
- **Each source has limits**: number of tables, data types, tables without primary keys, features that cannot be used together. Read the source's limitations page before you promise anything.
- **It is a current copy, not history.** For SCD2 or audit you still need CDC, or Change Data Feed on mirrored tables through extended mirroring.
- **It goes into OneLake.** A Databricks lakehouse reads it through OneLake. Unity Catalog can use OneLake as an external location (in Public Preview at the time of writing).

At OmniRetail, Nisha plans a trial in month 3. She will mirror `sql-omni-orders` into a Fabric workspace. Then she compares freshness, effect on the source and cost with the Change Tracking pipeline. If mirroring is better for orders, Change Tracking stops for those tables. Chapter 6 ([de-warehouse-showdown](#de-warehouse-showdown)) covers the bigger Databricks vs Fabric decision.

#### A worked example: what the month-3 pilot will measure

Nisha writes the trial's scorecard before it starts, so nobody can argue about the result afterwards:

| Measure | Change Tracking pipeline | Mirroring | Who signs off |
|---|---|---|---|
| Freshness at the lake, p95 | Measured over two weeks | Measured over the same two weeks | Anita |
| Extra CPU and log on `sql-omni-orders` | Baseline | Same window, same load | Suresh |
| Hours of engineering per month to run it | Counted from tickets | Counted from tickets | Nisha |
| Can it answer "as at last quarter end"? | With silver history | Only with extended mirroring | Rekha |
| Monthly cost | Pipeline compute | Capacity share and queries | Seema |

The rule is written down too. Mirroring wins if it is at least as fresh, no heavier on the source and cheaper to run, and history still has a place to live.

> **Boundary check:** mirroring gives a **copy of the current state** and needs a **running capacity**. If you pause the capacity, copying stops. If you ask for last quarter, the 1-day vacuum retention means the mirror cannot show it.

**Special cases:**

- **Unsupported tables.** Tables without primary keys, some data types and some source features are not mirrored, or only partly. Check your 40 tables against the source's limitations list before the trial, not after.
- **The source still has a slot.** For PostgreSQL, mirroring uses logical replication. So the slot limit and alerts from this chapter still apply, even to a slot that you did not create.

> **Mini-challenge:** In month 4 the external auditor asks to see the orders table exactly as it was on the last day of the quarter. If orders were mirrored with default settings, could you answer from the mirror?

<details><summary>Answer</summary>

No. The mirror shows **now**, and by default its Delta history is vacuumed after about a day. You would need Change Data Feed through extended mirroring, turned on before the quarter ended, or a silver table that keeps history (SCD2 or dated snapshots).

Chapter 5 tells how OmniRetail answered the auditor with Delta time travel and retention settings ([Week 3: the audit and the vanished history](#de-delta-streaming/h-week-3-the-audit-and-the-vanished-history)).

</details>

### Integration runtimes: who does the copying, and from where

**In plain English:** a pipeline is only a plan. Some computer has to run it, and that computer must be able to reach both the source and the lake. The integration runtime is that computer.

All the capture methods above answer "what changed?". The next question is "**which process reads it, and where on the network is that process?**" In Azure Data Factory (ADF), that is the **integration runtime (IR)**.

It is the compute that really runs a Copy activity: it reads from the source and writes to the target (sink).

Think of a delivery company. ADF is the dispatcher: it decides which parcels go where and when. The integration runtime is the **van and driver**. The question is where the van is allowed to go:

| IR type | Where it runs | Reaches | Use it for |
|---|---|---|---|
| **Azure IR (auto-resolve)** | Run by Microsoft and shared by many customers | Public endpoints | Public SaaS APIs; Azure sources that allow public access (fewer every year) |
| **Azure IR in a managed virtual network** | Microsoft-managed, in a VNet dedicated to your data factory | Azure PaaS through **managed private endpoints** | Azure SQL, Storage, Key Vault, PostgreSQL with public access disabled |
| **Self-hosted IR** | Your Windows machines, in your network | Anything that machine can reach | Databases on your own servers, files and resources reachable only inside a VNet (private network) |
| **Azure-SSIS IR** | Microsoft-managed cluster | Depends on VNet setup | Running existing SSIS packages (lift and shift) |

> **Boundary check:** an IR decides what you can **reach**, not what you are **allowed** to do. The right IR can reach the ERP and still fail to log in. The wrong IR cannot reach it, however good the password. Each linked service (saved connection) names one IR, so a factory usually has several. Chapter 3 shows how one pipeline, controlled by a settings table, picks the right one for each table ([Integration runtimes: Azure, Self-Hosted and Managed VNet](#de-adf-orchestration/h-integration-runtimes-azure-self-hosted-and-managed-vnet)).

### Self-hosted IR for the ERP behind the firewall

**An everyday example:** a secure building does not let delivery drivers in. So a worker inside phones head office every few minutes: "any jobs for me?" When there is one, they collect the boxes from the store room. They drive them to the depot themselves. Nobody outside ever needs a key to the front door.

The ERP server accepts no incoming connections from the internet, and it never will. A **self-hosted integration runtime (SHIR)** solves this by turning the connection round. It is a Windows service that you install on a machine **inside** the distribution centre's network.

It makes **only outgoing HTTPS connections** (port 443) to the Data Factory service to ask for work. No incoming firewall rule is needed.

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

*ADF never connects into the data centre. The SHIR asks for work and sends data out. With private endpoints over ExpressRoute or VPN (private links to Azure), the data also stays off the internet.*

You register the SHIR with an **authentication key** from ADF, and it keeps an outgoing channel open to the service. A Copy activity's linked service may say `connectVia: shir-dc-columbus`. Then:

1. the SHIR takes the task;
2. it queries the ERP over the local network;
3. it writes **directly to the target** (ADLS), compressing and converting on the way; the data does not pass through the ADF service;
4. it reports progress and row counts back to ADF.

What matters in production:

- **High availability (no single point of failure).** Install the SHIR on at least **two machines (nodes)** registered as one logical IR. You can have up to four nodes (check the current docs). If one is being updated or fails, the other does the work. A SHIR on one desktop under someone's desk is the most common cause of "the ERP load did not run".
- **Size.** The SHIR reads, compresses and converts to Parquet, which uses a lot of CPU and memory. Watch CPU, memory and the length of the waiting queue.
- **Network path to Azure.** By default the SHIR writes to storage over the public internet (encrypted). The distribution centre may have ExpressRoute or a site-to-site VPN into the hub network. Then point the SHIR at the storage account's **private endpoint**, so data never leaves the private network. That needs your own DNS to find the private endpoint (see [On-premises to Azure: conditional forwarders](#az-private-endpoints-dns/h-on-premises-to-azure-conditional-forwarders)).
- **Passwords.** A managed identity cannot sign in to a SQL Server on your own premises. So the ERP login is a real password. Store it in Key Vault. Give the data factory's managed identity `Key Vault Secrets User` on that vault only, and refer to it from the linked service.
- **Updates and outgoing traffic.** The SHIR is software that you run. You must update it (and the Java runtime if it writes Parquet). Take the list of allowed outgoing addresses from the current docs, not from a blog.

#### A worked example: patching night, with two nodes

`shir-dc-columbus` runs on two servers. It is the second Tuesday of the month (the war story below shows the version with one machine):

1. At 22:00 node 1 starts its updates. ADF sees it go offline and stops sending it work.
2. The 23:00 ERP copy goes to node 2, which runs it alone, a bit more slowly.
3. At 23:20 node 1 comes back and registers again. Work is shared by both again.
4. Nobody is woken, and the morning stock report has every warehouse.

One rule makes this work: never update both nodes at the same time.

> **Boundary check:** a SHIR moves data out. It does not make your own side secure or fast. The ERP login, server updates and network speed are still your job. A SHIR node is a Windows server that you must run like any other.

**Special cases:**

- **Registered but not copying.** The nodes can talk to the ADF service, but copies to the lake time out. Either the storage address is not on the firewall's allowed list, or your DNS gives a public address that the firewall blocks. Test both targets when you install.

> **Mini-challenge:** The IT technician at the distribution centre opened exactly one outgoing port in month 1. Which one, to where, and why was one enough?

<details><summary>Answer</summary>

Port 443, outgoing only, to the Data Factory service addresses and the lake's storage address (its private endpoint, where ExpressRoute or VPN carries the traffic). One was enough because the SHIR **calls out** for work and **sends** data to the target. Nothing ever connects in.

</details>

In Fabric, the matching tool is the **on-premises data gateway** (Windows only, no container support, up to 10 nodes in a cluster). Fabric pipelines, Copy jobs, Dataflow Gen2 and mirroring of on-premises SQL Server use it.

If OmniRetail moves this work to Fabric Data Factory later, a gateway on the same two machines replaces the SHIR.

### On-premises data gateway clusters: sizing and patching

The **on-premises data gateway** is a Windows program that lets cloud services, such as Fabric, reach data inside your network. It plays a similar part to the self-hosted IR, but its rules differ. Don't assume that your self-hosted IR design carries over.

One gateway on one machine is a single point of failure. So you install several as a **cluster**, one standard gateway per machine, up to 10 members. The gateway can't run in Windows containers, on Server Core or on a domain controller. That means real virtual machines, with patching and monitoring that you own. Microsoft recommends at least 8 cores and 8 GB of memory per machine to start.

**Size for the busiest hour with one machine missing.** A cluster is a fixed set of machines, so it doesn't grow by itself at night. Suppose OmniRetail's load needs two busy machines (for illustration). Then run three, so you can patch one without missing the window. By default, all requests go to the primary member. Turn on the setting that spreads requests across all active members. Even then, the quietest machine may not get the next one.

**Updates are your job.** The gateway doesn't update itself, and only recent monthly releases are supported. Update one member at a time: take it out of use, update, test, and return it. Patch Windows on a different night for each member. Keep the recovery key somewhere safe, because you need it to restore or move a gateway.

**How to see that it works.** Watch processor, memory and failed queries on every member, not only the average. Once in a while, switch one member off during a test load and check that the run still finishes.

### Managed VNet IR and private endpoints

**In plain English:** a managed VNet IR is Data Factory's own private network. You add one private door for each Azure resource you want to reach. Then your databases can close their public doors completely.

**An everyday example:** a staff corridor in a hospital. Each ward has a card-lock door to it, and the ward's manager decides whether to accept the card. A porter in the corridor can reach only the wards that said yes.

A porter can also knock and ask. A managed private endpoint that the owner never approved just stays **pending** (waiting), and the copy fails with a network error.

The Azure sources have the opposite problem. `sql-omni-orders`, `psql-omni-loyalty` and `stomnilakeprod` are in Azure. But OmniRetail's cloud policy turns off their public network access (from the Azure Infrastructure track's [Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint)). The default Azure IR cannot reach them.

A **managed virtual network IR** runs ADF's Azure IR inside a virtual network that Microsoft manages for your data factory. From that network:

1. You create **managed private endpoints**: private connections to certain Azure resources (an Azure SQL server, a storage account, a Key Vault).
2. Each one creates a **pending** connection on the target.
3. The target's owner must **approve** it.
4. Then the IR reaches the resource over Microsoft's own network on a private IP address. The resource can keep public access turned off.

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

*Each arrow from a managed private endpoint is a connection that the resource owner approved. The IR can use only these to reach those resources.*

This is about more than connecting. A managed VNet IR can reach only the resources for which you created managed private endpoints. This limits **data theft (exfiltration)**. A hacked pipeline cannot copy your orders to an attacker's storage account, because there is no private endpoint to it.

Costs to know:

- **Start-up time.** A managed VNet IR needs compute to be prepared inside the network. The first activity can wait minutes. A **time to live (TTL)** setting keeps compute ready between activities, for a cost.
- **Not everything has a private endpoint.** SaaS APIs on the public internet still need a public route. In a managed VNet you must allow that explicitly, or use a separate IR.
- **PostgreSQL over private endpoints** works for flexible servers that use public access and private endpoints. Servers that use VNet integration (a delegated subnet) are reached in another way. Check which network mode `psql-omni-loyalty` uses before you design the path.
- **Fabric's matching tool** is the **VNet data gateway**, placed in your own VNet. Microsoft lists managed VNets and private endpoints for Fabric Data Factory as "to be determined". So at the time of writing, ADF's managed VNet IR is the more complete option for private Azure sources.

#### A worked example: the first run after deployment

1. The Bicep in example 11 creates the managed private endpoint `mpe-sql-omni-orders`. On the SQL server it appears as a **pending** connection.
2. The first test copy fails: the endpoint exists, but nobody has approved it.
3. Suresh approves it in the Azure portal. Status: **Approved**.
4. The next copy waits about three minutes (illustrative) for compute to start in the managed VNet, then runs.
5. With `timeToLive: 10`, the next activity within ten minutes uses the ready compute and starts in seconds.

> **Boundary check:** the managed VNet limits where the IR can go. It does not limit what a pipeline does once it is there. With an approved endpoint to the lake, a buggy pipeline can still write over the wrong folder. The protection against data theft is only as good as your care in choosing which endpoints to approve.

**Special cases:**

- **A person approves.** An endpoint approved by someone who later leaves still works. One rejected by mistake fails only when a copy runs, with no earlier warning. Check for pending and rejected endpoints every week.
- **Start-up for each activity.** With no TTL, each of 500 hourly copies can pay the start-up wait. Group activities together, or set a TTL and accept its cost.

All these connections sign in with the data factory's **managed identity** wherever the target supports Entra ID: Azure SQL, Storage, Key Vault and Event Hubs do. This is the pattern from the Security track's [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings).

### Reading from replicas, snapshot isolation and throttling

**In plain English:** read from a copy, not from the database that customers are using. Read the data as it was at one moment, without making writers wait. And read slowly enough that nobody notices you were there.

**An everyday example:** in a busy library, you do not take the reference book off the librarian's desk while she is serving a queue. You read the copy in the reading room, and you do not photocopy all 600 pages at once.

The reading-room copy of a database is a few seconds old. That is fine for reports, but wrong for anything that must see the newest order.

The last part is good manners: how to read from an OLTP database without hurting it.

**1. Read from a replica if one exists.** Most Azure database tiers give you a copy that you can read and that does not serve customers:

- Azure SQL Database **Business Critical and Premium** tiers include a secondary replica that you can read. Connect with `ApplicationIntent=ReadOnly` to use it.
- **Hyperscale** offers HA replicas and **named replicas** (up to 30 per primary), each with its own compute size. A named replica kept only for reports is a clean way to keep copy jobs away from production.
- Azure Database for PostgreSQL flexible server supports **read replicas** (copied a little later, asynchronous). The Databases track covers them in [Read replicas: take the reading elsewhere](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere).

Replicas are a little behind, which is fine for reports. But check two things:

- Does the capture method work on a replica? CT and CDC data live in the database and are copied with it. Check the current docs for which functions you can call on a readable secondary.
- Does your watermark logic cope with the delay? It does, if the watermark comes from the data.

**2. Use snapshot isolation to get one consistent moment.** A copy job that reads several tables should see them all as they were at one time. For example, an order arrives after you've read `Orders`, but before you read `OrderLines`. Then you have lines without an order. `SNAPSHOT` isolation reads row versions as they were when the transaction started.

It takes no shared locks and does not block writers. Azure SQL Database needs `ALLOW_SNAPSHOT_ISOLATION ON` for it.

Keep snapshot transactions **short**. A long snapshot stops the database from cleaning up old row versions (in PostgreSQL, a long transaction holds back vacuum). That is another kind of harm.

OmniRetail's orders database has RCSI off for the vendor's application. Using snapshot isolation for the extract removed Tuesday's blocking without changing the vendor's settings.

**3. Limit your speed (throttle).** Every setting that makes a copy faster also makes it heavier on the source:

| Knob | Where | What to do |
|---|---|---|
| Parallel copies and partitioned reads | ADF Copy `parallelCopies`, partition option | Start low for OLTP sources; raise only with the DBA watching |
| Source connections | `maxConcurrentConnections` on the source | Cap per source, not per pipeline |
| Query shape | Source query | Select columns, not `*`; filter on an indexed column; add `OPTION (MAXDOP 2)` |
| Schedule | Trigger | Avoid peak trading hours for heavy reads; stagger 500 tables |
| Separate the workload | SQL Server on your own servers | Resource Governor workload group (a resource limit) for the ETL login (Enterprise edition) |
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

*Tuesday's extract was in the worst quarter of the chart: heavy on the primary and still an hour old. Every target pattern moves left and up.*

#### A worked example: Tuesday, replayed with good manners

Here is the same 11:00 extract after the month-1 changes (numbers illustrative):

| | Tuesday, month 1 | Three weeks later |
|---|---|---|
| Where it reads | Primary | Readable secondary replica |
| How it finds changes | 38-minute scan of 600M rows | `CHANGETABLE` returns about 40,000 keys in seconds |
| Locks on the orders table | Escalated table lock | None: snapshot isolation reads versions |
| Checkout p95 at 11:00 | 9 seconds | About 300 ms, unchanged |
| Deletes captured | None | All of them |

> **Boundary check:** a replica takes your reads off the primary's CPU, not off the whole system. In some setups, long snapshot transactions on a secondary can still stop old row versions being cleaned on the primary. Keep copy transactions short, wherever they run.

**Special cases:**

- **Failover swaps the roles.** After a failover, `ApplicationIntent=ReadOnly` may take you to a different replica, or for a short time to none. Make the job retry. It must not switch to the primary by itself.
- **Snapshot isolation and table changes.** A snapshot transaction fails if someone changes the structure of a table it reads. Plan source schema changes around copy times.

> **Mini-challenge:** A colleague of Suresh asks, "Why not just turn RCSI on and finish with it?" What do you answer?

<details><summary>Answer</summary>

RCSI changes how **every** read-committed transaction behaves, including the vendor's order service, which needs it off. `ALLOW_SNAPSHOT_ISOLATION` only makes row versions **available**. A transaction uses them only if it asks with `SET TRANSACTION ISOLATION LEVEL SNAPSHOT`.

So the extractor chooses to use them, and the vendor's code is not affected. The version store (where old row versions are kept) costs you either way, so Suresh watches it.

</details>

### What OmniRetail chose, source by source

By the end of month 1, the copying plan looks like this:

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

*There are three capture methods and one way of saving. Every change arrives in bronze with its sequence number from the source, and silver applies it with the same idempotent MERGE.*

Each of the 500 tables in `etl.ingestion_control` gets a `load_pattern` column (`full`, `watermark`, `change_tracking`, `cdc`, `logical_replication`). Chapter 3 ([de-adf-orchestration](#de-adf-orchestration)) turns that table into pipelines that it controls, so nobody writes 500 pipelines by hand.

### Shared storage or a separate copy for readers

Teams often want their own place to query data. You can give them more **compute** over the same data, or a second **copy** of the data. These solve different problems.

Think of a library. A second reading room shares the same books. A photocopy lets someone read at home, but it can be out of date.

In Azure SQL Database Hyperscale, a **named replica** is a read-only compute node with its own size. It reads from the same storage service as the primary. Fabric **mirroring** copies selected tables into OneLake as Delta tables, ready for analytics engines.

This table compares them.

| Question | Named replica | Mirroring |
|---|---|---|
| Copy of the data | No, shared storage | Yes, in OneLake |
| Delay | Usually short | Depends on change volume; measure it |
| Query style | The same T-SQL and indexes | Analytics over large scans, joined with other data |
| Isolation | Own compute, shared storage and log stream | Queries don't run on the source |
| Cost | Another compute node | Fabric capacity; check what is charged |

Choose from the team's need. An app that reads single orders and needs fresh data fits a replica. A team that joins years of sales with other sources fits mirroring.

Check the promises that matter: how late the data may be, what happens during a fault, and who may see which columns. Permissions may not travel with a copy.

The mistake is to give every team the same answer. Measure each query load first, and remove copies that nobody reads.

## Boundaries, trade-offs and anti-patterns

No method fits every table. Before you choose, ask two questions about the table: can a row disappear, and does anybody need the old values?

### When to use it

"Give me one table, and I'll tell you the method," says Rahul.

"Store names," says Nisha.

"Small. Copy all of it."

"Orders?"

"Rows disappear. Change Tracking."

"Stock in the ERP, and somebody asks for last Tuesday's value?"

"Then I need every change, so CDC." The same answers as a list:

- **Full loads** for small tables and reference data, comparing snapshots in silver to catch deletes.
- **Watermark loads** for append-only tables with an indexed ordering column that the database keeps.
- **Change Tracking** for an up-to-date lake copy of a SQL Server table that is updated, including deletes.
- **CDC** when you need every change in commit order: history, audit, SCD2 from source, event streams.
- **Debezium on logical replication** for fast PostgreSQL change events, or one event format for many databases.
- **Fabric mirroring** when the target is Fabric and the source is on the GA list.
- **SHIR** for private networks that Azure cannot connect into; **managed VNet IR** for Azure services behind private endpoints.

### When NOT to use it

- **Do not use watermarks on tables with deletes or bulk updates**, unless you also compare keys from time to time.
- **Do not turn CDC on for every table "just in case".** Each one adds log reading, change table storage and monitoring work for an owner.
- **Do not create a replication slot without a limit, an alert and an owner.** A forgotten slot will one day fill the database's disk.
- **Do not stream changes that nobody reads in real time.** The reader may be a nightly gold job. Then reading Change Tracking every hour is simpler than Debezium plus Event Hubs plus Kafka Connect.
- **Do not run a SHIR on one machine** for anything important to the business.
- **Do not copy from the primary** when a replica exists, and never without the DBA knowing.

### Hard boundaries and costs

Read these as Suresh does. Behind each line, he sees a phone that rings at night.

- **Old changes are deleted for CT and CDC.** Retention is 2 days by default for CT, and 3 days for the CDC clean-up job. If the reader is further behind than that, the only recovery is a full copy. Set retention for your longest likely failure.
- **CDC holds the log.** A stopped capture job stops the log being cleared. On Azure SQL Database this can reach the log size limit and stop writes.
- **Replication slots keep WAL.** Without `max_slot_wal_keep_size`, an unused slot can fill the disk. With it, a slow reader can lose the slot and need a new full copy.
- **First copies are heavy.** Every log-based method starts with a full read of each table. Plan the time, read from a replica if the tool allows, and limit the speed.
- **Schema changes break pipelines.** CDC needs a new capture instance for new columns. Logical replication does not send table changes. Mirroring has rules for each source. Agree a change process with source owners (Chapter 8 turns it into a data contract).
- **At-least-once everywhere.** Debezium, Event Hubs, Eventstreams and ADF retries can all send copies. Silver must apply changes idempotently, in the order of the source's sequence number.
- **Fabric mirroring stops when the capacity is paused**, and its tables show only the current state.
- **Managed VNet IRs add start-up delay.** The TTL that hides it costs money.

## Tool and architecture showdown

Take one source at a time, and find its worst habit first. Does it delete rows? Then the first line of the first table has already removed one method.

### Which capture method?

| | Full load | Watermark | Change Tracking | SQL Server CDC | PostgreSQL logical replication | Fabric mirroring |
|---|---|---|---|---|---|---|
| Sees deletes | Yes (by diff) | No | Yes | Yes | Yes | Yes |
| Value history | No | No | No, current state only | Yes, before and after | Yes, every change | No, current state |
| Late commits | Not a problem | Can miss | Not a problem | Not a problem | Not a problem | Not a problem |
| Cost to the source | Highest per run | Low with an index | Small, inside the transaction | Log reading plus change tables | WAL decoding; WAL is kept if the reader is behind | Source change feed or slot |
| Typical latency | Hours | Minutes to hours | Minutes | Seconds to minutes | Seconds | Seconds to minutes |
| Operational risk | Run time grows with the table | Data lost without any error | Old changes deleted | Log growth, old changes deleted | Slot growth, disk full | Limits for each source; a paused capacity stops it |
| Needs | Nothing | Reliable ordering column | Primary key | Primary or unique key for net changes | `wal_level=logical`, replica identity | Supported source, Fabric capacity |

> **Mini-challenge:** The merchandising (product planning) team wants a new `dbo.Promotions` table from `sql-omni-orders` in the lake. It has 2 million rows, rows are updated and deleted, and finance needs "which promotion price was used at the time of each order". Which capture method?

<details><summary>Answer</summary>

CDC. Finance's question needs **every** past value, in commit order. Only CDC (or logical replication on PostgreSQL) keeps that. Change Tracking would give the current promotion and lose the price used last Tuesday. A watermark would also miss deletes. Put the CDC changes into an SCD2 table in silver ([Slowly changing dimensions](#de-elt-medallion/h-slowly-changing-dimensions-types-1-2-and-3-with-real-rows)).

</details>

### Which path into the platform?

The method says *how* you see a change. The path says *who carries it*. For example, the ERP has CDC, but its changes still need somebody inside the building to bring them out.

| Situation | ADF | Fabric Data Factory | Databricks | Open source |
|---|---|---|---|---|
| On-premises SQL Server behind a firewall | Copy activity with **SHIR** | Pipeline or Copy job via **on-premises data gateway**; or mirroring for SQL Server | Lakeflow Connect (check its on-premises networking options) | Debezium on a VM in the data centre |
| Azure SQL behind private endpoints | **Managed VNet IR** with managed private endpoints | **VNet data gateway**; mirroring | Lakeflow Connect query-based or CDC connectors; serverless private connectivity | Debezium in a VNet-injected container |
| Azure Database for PostgreSQL, low latency | Copy with watermark (no native slot reader) | Mirroring (GA); Eventstreams PostgreSQL CDC source | Lakeflow Connect PostgreSQL CDC (Beta, 2026-11-15) | **Debezium to Event Hubs** |
| Want no pipeline at all | Not really | **Mirroring** | Lakeflow Connect managed connectors | Not really |
| Need SCD2 history straight from the source | CDC plus your own MERGE | Copy job SCD Type 2 (preview; net changes per run) | Auto CDC flows in Lakeflow pipelines | Debezium plus your own MERGE |

*In Fabric, Copy jobs replace ADF's Change Data Capture items, and mirroring replaces Azure Synapse Link.*

### Change Tracking or CDC, for a SQL Server table?

Change Tracking tells you which row changed, and you read the price that it has now. CDC tells you that the price was 19.99, then 14.99, then 19.99 again. If nobody will ask for the price in the middle, take the cheaper one.

| Question | If yes, choose |
|---|---|
| Do you only need the current state in the lake? | Change Tracking |
| Do you need every intermediate change, or before values? | CDC |
| Is the database already near its write limit? | CDC (done later), after checking there is room for the log |
| Is the log already a problem (size, backups, sending to availability group replicas)? | Change Tracking |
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

*The dates are illustrative. The limit and alerts on the replication slot are set up before Debezium starts, not after the first incident.*

## Production code and pipeline blueprints

This section gives you code for each source. It starts with the control tables that all the other code uses.

> [!TIP]
> Ask the database administrator before you turn on change features or run heavy reads in production.

First the control tables, because every piece of code below reads or writes them:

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

*`etl.ingestion_control` holds one row for each source table (500 of them). For Change Tracking, the watermark is a CT version. For CDC it is an LSN in hex. For watermark loads it is a time. Storing `last_value` as text lets one table hold all three.*

### 1. T-SQL: enable snapshot isolation and Change Tracking on the orders database

```sql
-- Run by Suresh, in a change window. Snapshot isolation lets the extractor read a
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

`@current_version` is read **inside** the same snapshot transaction as the changes. So the next run starts exactly where this run's view of the data ended. Deletes arrive as `D` with keys and empty values. Silver deletes (or soft-deletes) the matching rows.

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

When the ERP team adds a column, the steps are:

1. Create `dbo_StockLevels_v2` with the new column list.
2. Run both until the reader moves its watermark to v2.
3. Run `sp_cdc_disable_table` for v1.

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

Alert when the reader is more than 24 hours behind, well inside the 5-day retention. The monitoring job runs from the orchestrator. It can read both the marker in Azure SQL and the ERP through the SHIR.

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

On flexible server, `max_slot_wal_keep_size`, `wal_level` and the replication settings are **server parameters**. You set them through the portal, CLI or Bicep, and some need a restart. Whether you can set a parameter, and its allowed range, depend on the version (check the current docs).

OmniRetail sets the limit to a size that the disk can hold with room to spare, and plans storage for it. You may need to give the `REPLICATION` attribute through Azure's supported method for the admin role; check the current flexible server docs.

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

OmniRetail alerts at 5 GB of `consumer_lag`, or `active = false` for 10 minutes. It pages at 20 GB or any `wal_status` of `unreserved`. These limits are illustrative. Set yours from your WAL rate and free disk.

### 7. Debezium: Kafka Connect on Event Hubs (properties and connector JSON, shape only)

The Kafka Connect worker points to the Kafka address of the Event Hubs namespace:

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

And this is the connector, registered through the Kafka Connect REST API:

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

The password placeholder stands for whatever config provider you use to read Key Vault; that syntax is illustrative. Keep the default error tolerance for a source connector. Skipping a change without a sign is worse than stopping, as long as a stopped connector pages someone.

Each `topic.prefix.schema.table` becomes an event hub, so check how many event hubs your tier allows in one namespace.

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

The `s.lsn > t._source_lsn` check is what makes this effectively-once:

- a copy event has the same LSN and is ignored;
- an old event run again after a newer one is ignored;
- the batch can be retried any number of times.

Silver keeps deleted members as soft deletes. So gold can decide what "deleted" means for each report. Chapter 8 covers when privacy needs a real delete.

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

The stored procedure contains the CDC query from example 3, so ADF only passes the marker. The output folder includes the **run ID**. So a retry writes a new folder and does not mix with files from a failed attempt.

The Key Vault linked service uses the factory's managed identity. Chapter 3 turns this into one pipeline, controlled by a settings table, for all 500 tables.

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

After deployment:

1. The SQL and storage owners **approve** the pending private endpoint connections.
2. You get the SHIR's authentication key (with `az datafactory integration-runtime list-auth-key` or the portal).
3. You use it once on each node during installation.

Property names and API versions: **shape only — check the current docs**.

### 12. Fabric: what mirroring replaces, and what it doesn't

There is no pipeline code for mirroring. You create a mirrored database item and choose the source connection and tables, and Fabric does the rest. You still write the **silver logic** on top, because mirrored tables are only a copy of the current state.

A materialized lake view can keep a cleaned silver table over the mirrored orders (shape only):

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

For SCD2 history from mirrored data, turn on Change Data Feed through extended mirroring (a paid option) and feed it into the silver MERGE from Chapter 1. Or use the SCD Type 2 mode of Copy job.

### Production checklist

- [ ] Every extract has a row in `etl.ingestion_control` with a load pattern, an owner and the DBA's approval.
- [ ] No extract reads from a primary OLTP database when a readable replica or named replica exists.
- [ ] Copy transactions use snapshot isolation and are short.
- [ ] Watermark loads are used only on append-only tables, with an indexed column or one the database keeps, and a lookback window.
- [ ] Tables with deletes use CT, CDC, logical replication, mirroring, or a regular comparison of keys.
- [ ] Every CT and CDC job checks the minimum valid version or LSN before reading, and fails with a clear error if retention was passed.
- [ ] Retention is longer than the longest likely reader failure; delay alerts start well before it.
- [ ] CDC capture job health and `log_reuse_wait_desc` are watched.
- [ ] Every replication slot has `max_slot_wal_keep_size` set, an owner, alerts for delay and inactivity, and a heartbeat if its database can be quiet.
- [ ] Removing a CDC reader includes deleting its slot or capture instance.
- [ ] Silver applies changes by key, in the order of the source sequence (LSN or CT version), ignoring older and copy events.
- [ ] The SHIR runs on at least two nodes, with updates, monitoring and a list of allowed outgoing addresses.
- [ ] Azure sources are reached through a managed VNet IR and managed private endpoints, with public access turned off.
- [ ] Managed identity everywhere Entra is supported; other passwords (ERP, Debezium role) are in Key Vault and changed regularly.

## War stories

"Before you go live, read these three," says Suresh. In each of them, the job itself was fine. Look for the thing that nobody owned.

> **War story:** *The Saturday the loyalty database stopped.* A team tried Debezium on a PostgreSQL server. When the trial ended, they removed the Kafka Connect setup. Nobody deleted the replication slot. The server had no `max_slot_wal_keep_size`. For five weeks the slot kept every WAL file without anyone seeing it. On a Saturday morning the disk was full, and the database stopped accepting writes in the middle of a promotion. To recover, they deleted the slot and waited for the WAL to be cleared. **Lesson:** a replication slot is part of your systems. It needs an owner, a limit and an alert. Removing a reader is not finished until its slot is gone.

> **War story:** *The long weekend that lost the changes.* A Change Tracking extract stopped during a four-day holiday because a password expired. Retention was the default two days. When the job restarted, it read `CHANGETABLE` from its old marker without checking the minimum valid version. The results were not complete, and the job did not notice. For two weeks, reports were missing about 4% of updates, with no error. A comparison with the source then found it. **Lesson:** every CT and CDC reader must compare its marker with the minimum valid version or LSN on every run, and fail with a clear error. Retention must be longer than your longest likely failure.

> **War story:** *The integration runtime under the desk.* A company's only SHIR was on a desktop PC in a warehouse office. That was where someone had admin rights on the day of the first test. Three years later, the PC restarted for Windows updates every second Tuesday, and the ERP loads failed every second Wednesday. Nobody connected the two until the PC was replaced, and the new one was not registered at all. **Lesson:** a SHIR is a production system. It needs at least two machines, on servers, with updates, monitoring and an owner.

## Interview corner

Practise these answers to show you understand how changes are captured.

**Q1. Why do high-watermark loads miss data, and how do you fix each gap?**

A watermark asks which rows have a newer mark than my marker. That is not the same as what changed. There are three gaps:

- Hard deletes leave no row to find. Fix with soft deletes, regular key comparison or log-based capture.
- Updates that do not set the column are invisible. Use a `rowversion` that the database keeps, or a trigger, or again log-based capture.
- Long transactions save rows with times that are already behind the marker. A lookback window plus an idempotent MERGE makes this smaller. Only capture in commit order (CT versions, CDC LSNs, PostgreSQL WAL) removes it.

The next watermark comes from the data, never from the copy server's clock. It moves forward only after the target commit.

**Q2. Change Tracking or CDC for a SQL Server source?**

Change Tracking records which keys changed and how, at once, inside the user's transaction, with no history. You join to the table for current values under snapshot isolation. It is light and ideal for keeping a lake copy up to date.

CDC reads the transaction log later. It stores every change, with old and new values, in change tables in LSN order. You need that for history, SCD2 from source or an event stream. Its costs are log reading, change table storage and the risk that a stuck capture job stops the log being cleared.

Both delete old changes after a time, so the reader must check the minimum valid version or LSN on every run. I choose CT for current state, and CDC for history or streaming.

**Q3. What's the risk with PostgreSQL logical replication slots, and how do you control it?**

A slot guarantees that WAL is kept until its reader confirms it. So if the reader stops, WAL builds up. It can fill the disk and stop the database. The slot also holds back catalog clean-up.

To control it:

- set `max_slot_wal_keep_size`, so the slot is cancelled rather than the disk filled;
- watch `active`, `wal_status` and the confirmed-flush delay in bytes;
- use Debezium heartbeats, so slots on quiet databases still move;
- delete slots when you remove a reader;
- plan for failover, because how slots behave across HA failover depends on the PostgreSQL version and the Azure service.

**Q4. The ERP is on-premises behind a firewall with no inbound access. How does ADF get the data?**

With a self-hosted integration runtime. It is a Windows service installed on at least two servers inside that network, registered to the data factory with an authentication key. It makes only outgoing HTTPS connections, so no incoming rule is needed.

A Copy activity whose linked service uses `connectVia` that IR runs on those machines. They query the ERP locally and write directly to ADLS, ideally to its private endpoint over ExpressRoute or VPN.

The password for the on-premises SQL login is in Key Vault, read through the factory's managed identity. In Fabric, the matching tool is the on-premises data gateway. For Azure sources behind private endpoints, I would use a managed VNet IR with managed private endpoints instead.

**Q5. When would you choose Fabric mirroring over building CDC pipelines?**

I choose it when the target is Fabric and a copy of the current state is enough. The source must also be on the GA list. It includes Azure SQL Database, SQL MI, SQL Server, Azure Database for PostgreSQL, Cosmos DB, Oracle, Snowflake and others.

Mirroring removes the pipeline. Changes arrive as often as every 15 seconds and are merged into Delta in OneLake. On F2 and above, the copying compute does not use capacity.

The limits are:

- each source has restrictions;
- it still uses a change mechanism on the source (a slot, for PostgreSQL);
- copying stops if the capacity is paused;
- it gives only the current state. So history needs Change Data Feed through extended mirroring, or a CDC path.

## Check your understanding

**1. Why can't a high-watermark load see a hard delete?**

<details><summary>Answer</summary>

It asks the table for rows with a newer mark than the marker. A deleted row has no mark because it no longer exists, so there is nothing to return. You need soft deletes, a regular key comparison, a snapshot comparison or log-based capture.

</details>

**2. A Change Tracking job's marker is version 70,000 and `CHANGE_TRACKING_MIN_VALID_VERSION` returns 72,500. What must happen?**

<details><summary>Answer</summary>

The job must stop with a clear error. Then you copy the whole table again and reset the marker. The changes between 70,000 and 72,500 have been deleted. Reading `CHANGETABLE` anyway gives an incomplete answer with no error.

</details>

**3. What happens if a Debezium connector stops and the server has no `max_slot_wal_keep_size`?**

<details><summary>Answer</summary>

The slot keeps every WAL file after its position. So the disk fills at the server's WAL rate until the database stops accepting writes. With a limit, the slot is cancelled instead and you copy again. That is annoying but the database keeps running.

</details>

**4. You need every intermediate price of a SQL Server table for an audit. Change Tracking or CDC?**

<details><summary>Answer</summary>

CDC. Change Tracking records only that a key changed and gives you the current value. CDC keeps each change with old and new values in LSN order.

</details>

**5. The ERP is on-premises with no inbound access. Which runtime, and which direction do connections go?**

<details><summary>Answer</summary>

A self-hosted integration runtime on at least two servers inside the network (in Fabric, the on-premises data gateway). It connects **outward** on HTTPS to the service to get work, and writes outward to the lake. Nothing connects in.

</details>

## Key takeaways

1. **Your extract is a guest in production.** Read from replicas, use snapshot isolation, limit your speed and get the DBA's approval.
2. **Watermarks are for data that is only added.** They cannot see deletes, they miss late commits, and they trust a column that some code will forget.
3. **The log knows what changed.** CT for current state, CDC for history, logical replication for PostgreSQL: all in the order of the database's own sequence.
4. **Old changes are deleted.** Set retention for your longest failure, and check the minimum valid version or LSN on every run.
5. **Every replication slot needs a limit, an alert, a heartbeat and an owner.** A forgotten slot can stop the database.
6. **At-least-once in, effectively-once out.** Apply changes by key and source sequence, ignoring copies and older events.
7. **Choose the runtime by the network.** Use SHIR (or the Fabric gateway) for your own servers. Use managed VNet IR with private endpoints for Azure services. Use managed identity wherever Entra works.
8. **Mirroring is the normal no-pipeline choice on Fabric** for current-state copies of supported sources. It does not replace CDC when you need history.

## Next steps

- [Chapter 3: Azure Data Factory and choosing an orchestrator](#de-adf-orchestration)
- [Interview bank, Tier 1](#de-interview-tier1)
- [Data orchestration and platform cheat sheet](#de-cheatsheet)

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
- Microsoft Learn: [On-premises data gateway clusters](https://learn.microsoft.com/data-integration/gateway/service-gateway-high-availability-clusters)
