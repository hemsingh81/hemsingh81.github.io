---
title: The ShopScale story and cross-link map
track: Databases in Depth
date: 2026-12-02
summary: The story, the people, the problems and the data behind a database internals course on Azure SQL, SQL Server, PostgreSQL and Cosmos DB. It also shows where related topics are on this site, and what this track explains itself.
---

You've been in the new job for four days. You still ask where the meeting rooms are. Then somebody puts a coffee on your desk and asks if you can stay a little longer tonight. After this page, you can say what a slow database was waiting for, and you know which chapter to open for which trouble.

## Learning objectives

After reading this page, you'll be able to:

- Describe ShopScale and the engines it uses
- Explain what happened in the week 1 flash sale
- Find the chapter that deals with a given database problem
- Explain the five steps each chapter follows
- Choose a reading path for your role

## In short

This track goes **further than `SELECT *`**. It teaches what a database really does with your query:

- how rows are stored in 8 KB pages (fixed-size blocks);
- how a B+ tree (a sorted tree-shaped index) finds one row among a billion with four page reads;
- why the optimiser (the part that chooses how to run a query) made a plan that was good for one merchant and very bad for the next;
- how locks and row versions decide who must wait;
- why a PostgreSQL table with 60 GB of data can use 400 GB of disk;
- why a Cosmos DB container can throttle you (refuse requests) while it is mostly idle.

One story teaches all of it. You are the new principal database architect at **ShopScale**. ShopScale is an online shopping and fintech (financial technology) company. Its data grew from 10,000 rows on launch day to about **50 billion rows**.

- Checkout runs on Azure SQL Database.
- The payments ledger (the record of all money) runs on Azure Database for PostgreSQL flexible server.
- The product catalogue and shopping carts are on Azure Cosmos DB for NoSQL.
- An old order warehouse still runs on a SQL Server in a colocation datacentre (a rented building for servers).

Every chapter follows the same steps:

1. A problem in production (the live system), with real numbers.
2. How the storage engine (the part that stores and reads data) caused it.
3. Limits, and anti-patterns (common bad habits).
4. A comparison of the three engines.
5. The scripts and Azure settings that fix it.

At the end you can read an execution plan (the steps the database takes to run a query) aloud. You can choose a partition key (the value that decides where data is stored) that you won't regret.

You can explain MVCC (keeping old row versions) to a doubtful developer. You can change a 2-billion-row table without anyone noticing.

Use this page as your map. Some database topics are already explained elsewhere on this site. You find those links here, so this track can go deeper.

## Words you need

| Word | Simple meaning |
|---|---|
| Query | A question or command you send to a database |
| Page | A fixed 8 KB block that the database reads or writes |
| Index | An extra sorted structure that helps find rows fast |
| Transaction log | A file where every change is written first |
| IO | Reading from and writing to disk |
| CPU | The processor that does the calculations |
| p99 | 99 out of 100 requests are faster than this time |
| Lock | "I am using this data. Others must wait." |
| Wait statistics | A count of what the database spent time waiting for |
| Tier | The size and price level of an Azure service |
| Partition | One slice of the data |
| RU (request unit) | The unit Cosmos DB uses to charge for work |
| DBA | Database administrator: the person who looks after databases |
| On-call | The person who must respond when an alert arrives |

## Week 1: the flash sale

One hour, forty per cent off. Nobody in the office is worried yet.

> [!IMPORTANT]
> Find what a slow query is waiting for before you change anything.

### Friday, 19:50: "It's only a sale"

You joined ShopScale four days ago. The company has been live for six weeks. The architecture wiki is already out of date.

It is Friday at 19:50. Vikram, the CTO (head of technology), comes to your desk with a coffee in each hand. "Marketing has a flash sale at eight," he says. "One hour, forty per cent off electronics. Last Friday's sale was fine." He gives you a coffee. "Probably fine."

Rahul, the senior DBA, keeps looking at his second screen. "Last Friday's sale was a tenth of the size," he says. "And `dbo.Orders` had far fewer rows."

At 19:55 Kiran is watching the dashboards with a cup of tea. She is the on-call lead for SRE (the team that keeps the site running). Everything is green:

- Checkout p99 is 180 ms.
- The checkout database uses 35%. It is an Azure SQL Database on the DTU **Standard S3** tier.

### 20:03: one hundred per cent log IO

The sale opens at 20:00.

- Order traffic jumps from about 40 per second to about **900 per second**.
- By 20:03 log IO (writing to the log) is at 100%.
- By 20:06 checkout p99 is more than 4 seconds. The app starts to time out.
- At 20:09 Kiran gets an alert. Many clients try again at once, so the load doubles.
- By 20:15 data IO is also at 100%. CPU is at 70%, which confuses everyone.

The waits explain what happened. Most of the waiting is on:

- `LOG_RATE_GOVERNOR` and `WRITELOG`: the tier limits log writes, and commits (saving a transaction) wait for the log to be written to disk;
- then `PAGEIOLATCH`: sessions (database connections) wait for pages to be read from storage.

On Saturday morning Rahul explains the cause in one go:

"`dbo.Orders` is clustered on `OrderId`. That means the table is stored in `OrderId` order. And `OrderId` is a random GUID (a long unique ID) from `NEWID()`. So every new order goes to a random page in the middle of the clustered index.

When that page is full, SQL Server splits it. It makes a new page, moves half the rows to it, and logs every byte of that move. So each insert writes the new row, plus half a page of other people's rows.

The inserts go everywhere, so every page of the table must be in memory at once. The buffer pool (the database's memory for pages) cannot hold that on an S3. So it removes pages to make room, and reads them again a second later."

Count what must happen before one shopper gets an answer. This is one insert that evening:

```mermaid
sequenceDiagram
  autonumber
  participant App as Checkout API
  participant BP as Buffer pool
  participant Disk as Data files
  participant Log as Transaction log
  App->>BP: INSERT order with random GUID key
  BP->>Disk: Target leaf page not in memory, read it
  Disk-->>BP: Page arrives, it is full
  BP->>BP: Page split, allocate new page, move half the rows
  BP->>Log: Log the new row, the moved rows and the parent page change
  Log-->>App: Commit waits for the log flush
  Note over BP,Disk: Memory pressure evicts other hot pages, which are read back moments later
  Note over Log: At 900 inserts per second the log flush is the queue everyone waits in
```

At 20:22 Vikram approves a move from S3 to S7 (a bigger size). The move finishes at 20:31. The connection drops for a short time while the database changes to the new machine.

Checkout gets a little better, then slows down again, because the log is still full. The sale ends at 21:00. About 2,300 checkouts failed.

About $410,000 of shopping baskets were left unpaid (an illustrative figure).

Nobody is blamed. Amit, the checkout backend lead, got this table from the original service template. The ORM (a library that writes database queries for your code) let the database create the key.

`NEWID()` was the example in the template. It never caused a problem in testing. A default that looked sensible became a log bottleneck (the slowest part) when traffic grew.

> **Aha!** Watch for this pattern: CPU is at 70% and checkout p99 is more than 4 seconds. When CPU is not the limit but responses are slow, the database is waiting, not working. Always ask "waiting for what?". SQL Server tells you exactly, through wait statistics. That evening, six of every ten seconds of waiting were about the log. [Chapter 1](#db-storage-internals) teaches you to read that answer.

### Saturday, 09:00: the questions nobody could answer

On Saturday morning there is a blameless review (a meeting to learn, not to blame). Vikram invites everyone who matters:

- Rahul, Amit and Kiran;
- Nisha, who owns the PostgreSQL payments ledger;
- Vivek, who leads the catalogue and cart team;
- Ashok, the head of finance, who comes because the bigger size changed the bill.

Vikram asks five questions. Nobody can answer any of them with confidence.

1. **Where is an order really stored on disk?** Which page, which file? Why did one sale make every page busy at once?
2. **What tier should we use?** DTU or vCore? General Purpose, Business Critical or Hyperscale? Should the warehouse go to Managed Instance or a VM (virtual machine)?
3. **Would this happen on the other engines?** Nisha's ledger is on PostgreSQL. Vivek's carts are on Cosmos DB. Are they safe, or just not tested yet?
4. **How big is "big"?** ShopScale grew from 10,000 rows to tens of millions in six weeks. Nobody decided that. What breaks next?
5. **Who gets the alerts?** Kiran's on-call team got 14 database alerts in the last month. Eleven came between midnight and 05:00.

Vikram ends the review with a sentence you will hear for ten months. "I want checkout under 300 milliseconds at p99, on the busiest day of the year, and I don't want any more 3 a.m. calls."

Look at Tuesday and Thursday. Two warnings were already there, but nobody said them loudly:

```mermaid
timeline
  title Week 1 at ShopScale
  Monday : You start, the architecture wiki is already out of date
  Tuesday : Rahul shows you the GUID clustered key and shrugs
  Wednesday : Ashok asks why the Cosmos DB line on the bill doubled
  Thursday : Nisha mentions a vacuum warning on the ledger, quietly
  Friday : Flash sale at 20.00, log IO at 100 per cent by 20.03
  Saturday : Five questions nobody can answer
```

### Sunday: what you write in the incident review

On Sunday you write the incident review (a report about the failure). It is short, because the cause is simple. The ending matters most. It has three rules that you will attach to every design review for the next ten months:

> 1. **Know where the data lives.** Every design decision affects pages, memory and the log. If you can't draw where a row goes on disk, you can't know what happens at 900 writes per second.
> 2. **Measure waits, not guesses.** Every slow query is waiting for something: a page, a lock, a log write, a request unit. Find the wait before you change anything.
> 3. **Every read speed-up makes writes pay.** Indexes, consistency, replication and denormalisation (storing copies of data) all make reads cheaper and writes more costly. Decide on purpose who pays.

Ashok reads the draft first. "Rule 3 is about money," he says. "Who pays?"

"Not you, this time," you say. "The person who saves an order pays. For example, one more index makes a report faster. And each new order has one more thing to write."

Kiran writes a fourth line under the rules: **No more 3 a.m. alerts for things a dashboard could have told us at 3 p.m.**

> **Watch out!** The bigger size hardly helped the log, and that was the clue. A bigger machine does not change the kind of problem. Random inserts still split pages, only on a bigger machine. Scaling up (using a bigger machine) is a fair first response to an incident. It is a bad final answer.

## The premise

One company, four databases. Nobody planned it that way.

### What ShopScale is

ShopScale runs a marketplace (a shop where many sellers sell):

- Independent merchants (sellers) list products.
- Shoppers fill carts and check out.
- ShopScale takes the payment, holds the money and pays the merchants.
- It records every cent in a ledger.

"So we're a shop," you say to Ashok on Wednesday.

"Until somebody pays," he says. "For example, a shopper pays 60 dollars for headphones. From that minute, we hold money that belongs to a merchant."

That makes ShopScale a fintech as well as a shop. The ledger is regulated (controlled by law), audited (checked by outsiders) and must never be wrong.

| Part of the estate | What it does | Engine | Why it matters to this track |
|---|---|---|---|
| **Checkout and orders** | Places orders. Holds stock for the buyer. Records order lines. | Azure SQL Database, starting on DTU Standard S3 | The flash sale, key lookups, parameter sniffing and Black Friday deadlocks all happen here |
| **Payments ledger and events** | Records every payment, refund and payout twice (double-entry). Stores page views. | Azure Database for PostgreSQL flexible server | Bloat (wasted space), vacuum (cleanup), wraparound (running out of transaction IDs), too many connections and a 2-billion-row events table |
| **Catalogue, carts and sessions** | Product lists, shopping carts, signed-in sessions | Azure Cosmos DB for NoSQL | The $25,000-a-month bill, hot (overloaded) partitions and the consistency argument |
| **Order warehouse** | Old orders, used for finance and merchant reports | SQL Server on our own servers (on-premises), in a colocation datacentre | Reads block writes. In months 9 and 10 it must move to Azure with almost no downtime. |
| **Apps** | iOS and Android shopper apps, a merchant website, about 30 .NET services | Container Apps and AKS | These call the databases. Their connection pools and ORMs affect every query. |

> **Why carts in Cosmos DB, and not all data in Azure SQL?** An order changes stock and order lines together, so it needs SQL. In Cosmos DB, a transaction ends at one partition key value. A cart needs no such rule: one shopper, one key. So the split makes sense. But each engine needs its own knowledge, and ShopScale has three database people. **I'd change when** nobody has time to learn the second engine well. [Duel in detail](#why-sql/h-sql-or-nosql)

ShopScale's numbers at the start of the story. All are illustrative:

| Measure | Value |
|---|---|
| Active merchants | A few thousand in week 1. About 40,000 by month 2, as large merchants move their old data to the platform. |
| Rows in `dbo.Orders` | About 18 million in week 1; about 180 million by month 2 |
| Rows in `dbo.OrderLines` | About 70 million in week 1; about 900 million by month 2 |
| Peak order rate in the week 1 flash sale | About 900 per second, from a normal 40 |
| Rows across all databases | About 50 billion by month 10. Most are warehouse history and events. |
| Engineers | 55, in seven teams |
| Database specialists at the start | Rahul and Nisha, and now you |
| Cosmos DB bill | About $25,000 a month, and rising |

### From 10,000 rows to 50 billion

"Who decided that we run 50 billion rows?" Ashok asks much later.

"Nobody," says Rahul. "Every step was sensible. For example, a large merchant joins and wants to bring the old orders too. Who says no to that?"

That is the most common way databases get into trouble. It is why this track is a story and not a reference manual.

```mermaid
timeline
  title How ShopScale's data grew, illustrative
  Launch : 10,000 rows, one Azure SQL database on S3, everything fits in memory
  Week 1 of this story : Six weeks after launch, 18 million orders, the flash sale melts the log
  Month 2 : 180 million orders as large merchants bring their history
  Month 5 : events.page_views passes 2 billion rows
  Month 10 : About 50 billion rows across four engines
```

> **Aha!** The algorithms (methods) did not change between 10,000 rows and 50 billion. A B+ tree seek (going straight to a row) on 50 billion rows reads about five pages, hardly more than on 10,000. What changed is the cost of every *mistake*: a scan (reading everything), a split, a lock held too long, a bad key. When data is small, mistakes are free. When data is large, you pay for them.

### What this track is not

- **Not a SQL tutorial.** You should already be comfortable writing joins, `GROUP BY` and transactions. This track is about what the database engine does with them.
- **Not a theory course.** The System Design track teaches CAP, PACELC, B-tree vs LSM and replication layouts. This track links to them and does not repeat them. See the [cross-link map](#db-story/h-the-cross-link-map) below.
- **Not a price list.** Dollar figures are illustrative. Azure prices, limits and preview features change, so check the current docs before you size anything.

## Meet the cast

Each person has one fixed role on every page of this track. Come back here when you forget who is who.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Vikram** | CTO | Sets the goal in week 1. Approves the Hyperscale moves (Ch 1, Ch 10). | Checkout under 300 ms at p99, and no more 3 a.m. calls |
| **Rahul** | Senior DBA, SQL Server and Azure SQL | Finds the page splits (Ch 1). Reads the plans (Ch 3). Reads the deadlock graphs (Ch 4). Handles the warehouse switch (Ch 10). | Plans that stay stable, and statistics (data about the data) that are never old. He reads execution plans for fun. |
| **Nisha** | PostgreSQL engineer. Owns the payments ledger and events. | Finds what blocks cleanup, the xmin horizon (Ch 5). Builds BRIN indexes and partitions (Ch 6). Runs the move between engines (Ch 10). | A ledger that is never wrong, and autovacuum (automatic cleanup) that never falls behind |
| **Amit** | Checkout backend lead | In month 2 his checkout search gets a bad reused plan, called parameter sniffing (Ch 3). In month 8 he leads the step-by-step schema change (Ch 9). | Delivering features without his name on an incident again. The ORM and the defaults allowed it. |
| **Vivek** | Catalogue and cart team lead | Designed Cosmos DB like 12 relational tables (Ch 7). Later redesigns it into three containers (Ch 8). | Carts that never lose an item, and a bill he can defend |
| **Ashok** | Head of finance | Brings the $25,000-a-month RU bill (Ch 7). Asks in every chapter, "what does it cost?" | Cost for each order, not total spend |
| **Kiran** | On-call SRE lead | Gets every alert. Owns the dashboards and alerts that each chapter adds. | Fewer alerts, and a runbook (fix-it steps) for each one |
| **You** | ShopScale's principal database architect | Every chapter | Decisions that prevent a whole type of incident, not one incident at a time |

These people are outside ShopScale. Each is named by role:

| Who | Role in the story |
|---|---|
| **Merchant 40017** | A large electronics seller. By month 2 it owns close to a quarter of `dbo.Orders`. Because it is so large, the month-2 plan goes very badly. |
| **The colocation provider** | Runs the datacentre with the old order warehouse. Its contract ends in month 10. That sets the deadline for Ch 10. |
| **The external auditor** | Checks the ledger each year. Asks how you know no entry was lost during a move. |

> **Watch out!** Amit appears in two chapters because his query was the one that went wrong. He is not the bad person. The ORM sent an `nvarchar` value (Unicode text) to a `varchar` column (non-Unicode text). The optimiser saved a plan built for merchant 40017. No test used realistic, uneven data. If your incident review ends with a name instead of a guardrail (a safety check), the same incident will happen again with a different name.

## The crisis map

Every chapter opens with a production problem. Read the third column first. Perhaps you've had one of these yourself:

| Ch | Stage | The production crisis | What it forces you to learn |
|---|---|---|---|
| [1](#db-storage-internals) | Week 1 | The flash sale. `dbo.Orders` is clustered on a random GUID. Page splits and log growth jump. The buffer pool keeps swapping pages. The DTU S3 database hits 100% log IO. Nobody knows where data lives on disk, or whether to choose DTU, vCore, Hyperscale, Managed Instance or a VM. | Pages, extents (groups of pages), B+ trees, the buffer pool, the write-ahead log, checkpoints (saving changed pages to disk), and the Azure SQL hosting and pricing models |
| [2](#db-indexing) | Month 1 | "My order history" uses a non-clustered (separate) index, but still does about 500,000 key lookups (extra trips to the table). Also: broken-up GUID indexes, the wrong column order, and `YEAR(OrderDate)`, which cannot use an index well (non-SARGable). | Clustered vs non-clustered, covering with `INCLUDE`, filtered indexes, column order, SARGability, fragmentation and fill factor, columnstore |
| [3](#db-execution-plans) | Month 2 | CPU is at 100% after Amit's checkout search reuses a plan made for merchant 40017 (parameter sniffing). Checkout queries take 30 seconds. A hidden type conversion (`nvarchar` parameter, `varchar` column) and old statistics. | Reading plans right to left, estimates vs real numbers, join operators, parameter sniffing, PSP optimisation, Query Store and its hints |
| [4](#db-concurrency) | Month 3 | Black Friday deadlocks (two transactions waiting for each other) between checkout and stock reservation on the big-discount item SKU 77120. Long queues of blocked sessions. Lock escalation (many small locks become one table lock) when a 6,200-row update passes the 5,000-lock limit. On the old on-premises copy, `OrderWarehouse`, Read Committed reads block writes. | Isolation levels, locks and their types, lock escalation, RCSI and snapshot, optimized locking, deadlock graphs |
| [5](#db-postgres-mvcc) | Month 4 | Nisha's `ledger.entries` has 60 GB of live data but uses 400 GB of disk. Autovacuum cannot keep up. A finance report session was left idle inside a transaction for 11 days, and it holds back the xmin horizon (the oldest point cleanup must keep). The transaction ID age alert fires at 1.23 billion. Its limit is 1 billion. | PostgreSQL processes and memory, tuple (row) versions, MVCC visibility, VACUUM, autovacuum tuning, freezing and wraparound |
| [6](#db-postgres-scale) | Month 5 | "Sorry, too many clients already". Auto-scaled pods, up to 60 per service with 100 connections each, use up a server that allows 1,000 connections. A JSONB attribute search reads the whole table. `events.page_views` has 2 billion rows and needs BRIN indexes and partitioning. | B-tree, GIN, GiST, BRIN and partial indexes, declarative partitioning, PgBouncer on port 6432, elastic clusters |
| [7](#db-cosmos-partitioning) | Month 6 | Vivek's 12-container model, joined in the app code, costs **$25,000 a month**. 429 errors (too many requests) arrive while total RU use is low. The cause is a hot partition on `/merchantId`, and queries sent to every partition (fan-out). | Logical and physical partitions, partition key choice, RU costs, hierarchical keys, burst capacity, priority-based execution |
| [8](#db-cosmos-modeling) | Month 7 | Order history needs data from several containers. Indexing everything doubles write RUs. A shopper in a second region does not see their own cart update. The team argues Strong vs Session. | Embedding vs referencing, single-container models, indexing policy, change feed and materialised views (saved ready-made results), the five consistency levels |
| [9](#db-schema-migrations) | Month 8 | An EF Core `AlterColumn` on `dbo.Orders.CustomerEmail` blocks production writes for 12 minutes. Now the team must rename `dbo.OrderLines.Price` to `UnitPriceUsd` and split the 2-billion-row `dbo.OrderLines` with no downtime. | Online vs offline schema changes (DDL) in each engine, expand and contract, dual writes (writing to old and new), batched backfills (copying old data in small groups), EF Core 10 migrations |
| [10](#db-cloud-migrations) | Months 9–10 | Move the on-premises order warehouse (6 TB, plus a 400 GB staging database) to Azure SQL Hyperscale. Move the payouts service from SQL Server to PostgreSQL. Both need a very short switch-over (cutover) and an instant way back. | Assessment, schema conversion, first data load, CDC and replication (copying changes), checking, cutover and rollback, and which migration tools exist now |
| [I–III](#db-interview-tier1) | Any time | ShopScale hires two more database engineers. The interviews need questions with real follow-ups. | Fifty-six questions in three levels, each with a model answer and follow-up questions |

The same problems, on a timeline:

```mermaid
timeline
  title ShopScale's ten months, from flash sale to cutover
  Week 1 : Random GUID key, page splits, 100 per cent log IO
  Month 1 : 500,000 key lookups for one order history page
  Month 2 : Merchant 40017 sniffs the checkout plan, CPU at 100 per cent
  Month 3 : Black Friday deadlocks and lock escalation
  Month 4 : 60 GB of ledger in 400 GB of disk, wraparound alert
  Month 5 : Too many clients, JSONB scans, 2 billion page views
  Month 6 : 25,000 dollars a month and 429s on a quiet container
  Month 7 : Cross-container order history and a missing cart update
  Month 8 : A 12-minute ALTER TABLE lock
  Months 9 to 10 : Warehouse to Hyperscale, payouts to PostgreSQL
```

In week 2, Kiran and Rahul put every known database risk on one chart. They estimate two things: how likely each risk is to cause an incident in the next three months, and how much it would hurt. The top-right corner decides the order of the first three chapters.

"Why is the ledger so high up?" asks Kiran. "Nobody complains about it."

"Perhaps nothing happens this quarter," says Rahul. "But if it stops, no merchant gets paid. That's why it's at the top, and not on the right."

```mermaid
quadrantChart
  title ShopScale database risk map in week 2, illustrative
  x-axis Unlikely this quarter --> Likely this quarter
  y-axis Low impact --> High impact
  quadrant-1 Fix now
  quadrant-2 Plan and rehearse
  quadrant-3 Watch
  quadrant-4 Quick wins
  GUID clustered key on Orders: [0.9, 0.85]
  Checkout plan instability: [0.75, 0.8]
  Black Friday blocking: [0.6, 0.9]
  Ledger bloat and wraparound: [0.45, 0.95]
  Connection storms from pods: [0.7, 0.6]
  Cosmos DB hot partition: [0.65, 0.55]
  Index everything in Cosmos DB: [0.8, 0.35]
  Locking schema changes: [0.4, 0.7]
  Warehouse contract end: [0.25, 0.75]
  Missing statistics jobs: [0.85, 0.3]
```

## ShopScale's data estate, before and after

You draw this diagram on your second Monday, after you have followed every connection string (the text that tells an app where the database is).

### Before: four engines, chosen one crisis at a time

```mermaid
flowchart LR
  subgraph apps["Apps and services"]
    mob["Shopper apps<br/>iOS and Android"]
    svc["About 30 .NET services<br/>ORM defaults everywhere"]
    rpt["Finance and merchant reports<br/>long-running queries"]
  end
  sql["Azure SQL Database<br/>DTU S3, Orders on a GUID key"]
  pg["Azure Database for PostgreSQL<br/>ledger and events, no pooler"]
  cos["Azure Cosmos DB<br/>12 containers, merchantId key"]
  wh["SQL Server warehouse<br/>colocation datacentre"]
  etl["Nightly copy job<br/>full reload, 6 hours"]
  mob --> svc
  svc -->|"checkout and orders"| sql
  svc -->|"up to 100 connections per pod"| pg
  svc -->|"client-side joins"| cos
  rpt -->|"read committed, blocks writers"| wh
  rpt -->|"open transaction for days"| pg
  sql --> etl
  etl --> wh
```

Read it as a list of problems. Each one is a chapter:

| Finding | Where you can see it | Chapter |
|---|---|---|
| Random GUID clustered key. DTU tier chosen by default and never checked again. | The Azure SQL box | [Ch 1](#db-storage-internals) |
| Indexes added one complaint at a time, with the wrong column order and no `INCLUDE` | Inside the Azure SQL box. You can't see it on the diagram. | [Ch 2](#db-indexing) |
| ORM sends parameters as `nvarchar`. Statistics update only at default limits. | The arrow from the services to Azure SQL | [Ch 3](#db-execution-plans) |
| Stock reservation and checkout change the same rows in different orders | Also inside Azure SQL. Warehouse report reads hold shared locks. | [Ch 4](#db-concurrency) |
| A finance report transaction left open for 11 days on the ledger | The arrow from the reports to PostgreSQL | [Ch 5](#db-postgres-mvcc) |
| No connection pooler (a tool that shares connections). Every pod opens up to 100 connections. | The "up to 100 connections per pod" arrow | [Ch 6](#db-postgres-scale) |
| Twelve containers designed like tables, partitioned on the merchant | The Cosmos DB box and the client-side join arrow | [Ch 7](#db-cosmos-partitioning), [Ch 8](#db-cosmos-modeling) |
| Schema changes run as a plain `ALTER TABLE` during a release | Not on the diagram at all, and that is the point | [Ch 9](#db-schema-migrations) |
| A warehouse on a contract that ends in month 10, filled by a 6-hour full reload | The colocation box and the nightly copy | [Ch 10](#db-cloud-migrations) |

### After: the same four jobs, each on a shape that fits

By month 10, the system looks like this:

```mermaid
flowchart LR
  subgraph apps["Apps and services"]
    svc["About 30 .NET services<br/>typed parameters, retries"]
    rpt["Merchant reports<br/>read replicas only"]
  end
  hs["Azure SQL Database<br/>Hyperscale, orders and checkout"]
  nr["Named replica<br/>reporting reads"]
  bouncer["PgBouncer on port 6432<br/>transaction pooling"]
  pg["Azure Database for PostgreSQL<br/>ledger and partitioned events"]
  cos["Azure Cosmos DB<br/>catalog, carts, orders-view"]
  cf["Change feed processor<br/>builds orders-view"]
  pe["Private Endpoint<br/>every data service"]
  mon["Azure Monitor<br/>Query Store, pg_stat, RU metrics"]
  svc -->|"Entra auth, no passwords"| hs
  hs --> nr
  rpt --> nr
  svc --> bouncer
  bouncer --> pg
  svc -->|"point reads by tenant and user"| cos
  hs -.->|"order events via outbox"| cf
  cf --> cos
  pe -.-> hs
  mon -.->|"watches"| pg
```

"Ten months of work," says Vikram, "and where is the new database?"

"There isn't one," you say. "Read the column called After, row by row."

What changed, in one table:

| Concern | Before | After | Taught in |
|---|---|---|---|
| Orders clustered key | Random GUID from `NEWID()` | A small, always-increasing `OrderSeq` number for the clustered index. The GUID stays as the public ID. | [Ch 1](#db-storage-internals), [Ch 2](#db-indexing) |
| Azure SQL tier | DTU Standard S3, chosen by default | vCore Hyperscale from week 2. Named replicas (extra read copies) for reporting later. | [Ch 1](#db-storage-internals), [Ch 10](#db-cloud-migrations) |
| Order history query | 500,000 key lookups | One seek on a covering index with the right column order | [Ch 2](#db-indexing) |
| Checkout search plan | One saved plan, built for merchant 40017 | Correct parameter types. Fresh statistics. PSP optimisation at compatibility level 160 or higher. A Query Store hint as a safety net. | [Ch 3](#db-execution-plans) |
| Concurrency | Deadlocks at every busy time. Reads block writes on-premises. | One lock order, short transactions, and RCSI and optimized locking on Azure SQL | [Ch 4](#db-concurrency) |
| Ledger health | 400 GB on disk for 60 GB of data | Long transactions limited, autovacuum tuned for each table, wasted space under control | [Ch 5](#db-postgres-mvcc) |
| PostgreSQL connections | Up to 100 per pod, no pooler | Built-in PgBouncer on port 6432 in transaction mode, 15 connections per pod | [Ch 6](#db-postgres-scale) |
| Events table | 2 billion rows, 410 GB, in one heap (one unsplit table) | One partition per month, with BRIN on `viewed_at`. 13 months kept. Old partitions removed and archived. | [Ch 6](#db-postgres-scale) |
| Cosmos DB model | 12 containers, joins in app code, `/merchantId` key | Three containers: `catalog`, `carts` with a two-level key `/tenantId` then `/userId`, and `orders-view` filled by the change feed (the list of changes) | [Ch 7](#db-cosmos-partitioning), [Ch 8](#db-cosmos-modeling) |
| Cosmos DB bill | About $25,000 a month | Roughly $7,000 to $9,000 a month, and RU per order is tracked (illustrative) | [Ch 7](#db-cosmos-partitioning) |
| Schema changes | `ALTER TABLE` during a release | Expand, migrate, contract. Each step runs online and can be undone. | [Ch 9](#db-schema-migrations) |
| Warehouse | On-premises, full reload every night | Azure SQL Hyperscale, updated all the time, with a practised rollback | [Ch 10](#db-cloud-migrations) |

> **Aha!** See what did not change: the number of database engines. ShopScale still runs Azure SQL, PostgreSQL and Cosmos DB. The problem was never "we chose the wrong database". It was "we used the right database the wrong way". This is the most common finding in any database review. It is also cheaper to fix than moving to a new platform.

### The order model as data

Most of the problems in this track are somewhere in this model (a picture of the data). Rahul keeps it taped to his screen.

```mermaid
erDiagram
  MERCHANT ||--o{ PRODUCT : lists
  MERCHANT ||--o{ ORDERS : receives
  SHOPPER ||--o{ CART : owns
  SHOPPER ||--o{ ORDERS : places
  CART ||--o{ CART_ITEM : holds
  ORDERS ||--|{ ORDER_LINES : contains
  PRODUCT ||--o{ ORDER_LINES : "sold as"
  PRODUCT ||--|| INVENTORY : "stock of"
  ORDERS ||--o{ LEDGER_ENTRY : "settled by"
  ORDERS {
    bigint OrderSeq
    uniqueidentifier OrderId
    int MerchantId
    uniqueidentifier CustomerId
    datetime2 OrderDate
    varchar Status
  }
  ORDER_LINES {
    bigint OrderLineId
    bigint OrderSeq
    int ProductId
    decimal Amount
  }
  INVENTORY {
    int Sku
    int OnHand
    int Reserved
  }
  LEDGER_ENTRY {
    bigint entry_id
    bigint merchant_id
    numeric amount
    text status
    timestamptz created_at
    timestamptz updated_at
  }
```

"Why do we copy the orders into Cosmos DB?" asks Ashok. "We have them already."

"For the shopper app," says Vivek. "For example, a thousand people look at their old orders during a sale. Checkout doesn't notice it at all."

Where each type of data lives, and why:

| Entity | Store | Table or container | Why this engine |
|---|---|---|---|
| Orders, order lines, inventory | Azure SQL Database | `dbo.Orders`, `dbo.OrderLines`, `dbo.Inventory` | Checkout changes many rows as one all-or-nothing transaction (ACID). Strong indexing and good plan tools. |
| Ledger entries | Azure Database for PostgreSQL | `ledger.entries` | Mostly new rows, double-entry bookkeeping, strong data rules, and the team already knows it |
| Page views and clickstream | Azure Database for PostgreSQL | `events.page_views` | New rows arrive in time order, which suits partitioning and BRIN |
| Products | Azure Cosmos DB | `catalog` | Each category has different fields. Reads from all over the world. Fast lookups by id. |
| Carts and sessions | Azure Cosmos DB | `carts` | One shopper's data is read and written together. Two-level key `/tenantId` then `/userId`. |
| Order history for shoppers | Azure Cosmos DB | `orders-view` | A copy made for fast reading, built from order events. So the shopper app never queries checkout. |
| Historical orders | SQL Server, then Azure SQL Hyperscale | The warehouse schema | Large, mostly read, and on a contract that ends |

> 🔗 **Deep dive:** Why does a company end up with several engines? How do you decide which service owns which data? See [Services Ch 3 · Polyglot persistence: the right store for each job](#services-data/h-polyglot-persistence-the-right-store-for-each-job) and [System Design Ch 5 · Polyglot persistence](#sd-storage-engines/h-5-polyglot-persistence). This track starts after that decision. It makes each engine behave well.

### Where the 50 billion rows live

By month 10, the rows are spread roughly like this. The figures are illustrative. The rough size of each share is what matters:

```mermaid
pie showData
  title Rows by store at month 10, billions, illustrative
  "Order warehouse history" : 42
  "Azure SQL orders and lines" : 3
  "PostgreSQL events, 13 monthly partitions" : 2
  "Cosmos DB items" : 2
  "PostgreSQL ledger entries" : 1
```

The biggest tables are the least interesting. History and events are added once and read by time range. They need partitioning, BRIN and cheap storage.

Incidents come from the small, busy tables that are written thousands of times a second. Size tells you where the disk space goes. Contention (many users wanting the same data) tells you where the alerts come from.

### One checkout, end to end

Follow one shopper through that Friday evening. Scores go from 1 (painful) to 5 (smooth). Look for the only 1.

```mermaid
journey
  title A shopper's checkout during the week 1 flash sale
  section Browse
    Open the product page: 4: Shopper
    Add to cart: 3: Shopper
  section Cart
    View the cart: 3: Shopper
    Cart total updates after a delay: 2: Shopper
  section Checkout
    Search saved addresses: 2: Shopper
    Place order and wait: 1: Shopper
    Payment confirmation: 2: Shopper
  section After
    Order history page loads slowly: 2: Shopper
```

- The cart steps are Chapters 7 and 8.
- The address search is Chapter 3.
- Placing the order is Chapters 1 and 4.
- The order history is Chapter 2.

One shopper, six chapters. In every step, a database is waiting for something.

## The 5-step loop

Every chapter follows the same five steps, so you always know where you are:

```mermaid
flowchart LR
  s1["1 · The production crisis<br/>what broke, with numbers"]
  s2["2 · Storage engine mechanics<br/>pages, trees, logs, versions, RUs"]
  s3["3 · Boundaries and anti-patterns<br/>when, when not, hard limits"]
  s4["4 · Cross-engine comparison<br/>Azure SQL, PostgreSQL, Cosmos DB"]
  s5["5 · Scripts and Azure tuning<br/>T-SQL, PL/pgSQL, KQL, az CLI"]
  s1 --> s2 --> s3 --> s4 --> s5
  s5 -.->|"the next crisis"| s1
```

| Step | Section in each chapter | The question it answers | What you get |
|---|---|---|---|
| **1 · The crisis** | The production database crisis | Why would anyone need this? | A ShopScale incident with times, numbers, wait types and conversation |
| **2 · Mechanics** | Storage engine and core mechanics | What is the engine really doing, on disk and in memory? | Simple comparisons first. Then pages, B+ trees, the buffer pool, the log, MVCC or RU/s, with diagrams. |
| **3 · Boundaries** | Boundaries, trade-offs and anti-patterns | When should I use it, when not, and where does it break? | "When to use it", "When NOT to use it" and "Hard boundaries and costs" |
| **4 · Comparison** | Cross-engine comparison | How do the other two engines solve the same problem? | A table for Azure SQL and SQL Server, PostgreSQL and Cosmos DB, with text on what is the same and what is not |
| **5 · Scripts** | Scripts and Azure tuning | What do I run on Monday? | T-SQL, PL/pgSQL, Cosmos DB JSON models and .NET SDK code, Query Store, DMVs (live system views), `EXPLAIN (ANALYZE, BUFFERS)`, `pg_stat_*`, KQL and `az` CLI |

Every chapter then ends with a production checklist, two or three war stories (real-style incident stories), an interview section, key points and sources.

Step 4 is where this track is different from most database books. If you know one engine, you are useful. If you know why the three are different, people come to you with questions. One example is where each engine keeps old row versions.

You will see these boxes throughout:

> 🔗 **Deep dive:** Another track covers this topic in detail. This track gives a short summary and links to the exact section.

> **Aha!** The moment an idea becomes clear.

> **Watch out!** A trap that catches even experienced teams.

> **Interview tip:** How the topic is asked, and what makes an answer great and not only good.

> **Try this yourself:** A small exercise on your own database. It is usually a script you can run in ten minutes.

> **Mini-challenge:** A design question. The answer is folded underneath.

> **War story:** A short incident and what it taught.

The ShopScale incidents are illustrative. They are the kinds of failure that happen on real systems, told through one company. The engines, DMVs, catalogue views and Azure services are real.

But products change fast. SQL Server 2025 is generally available. PostgreSQL 19 was released on 19 November 2026.

Several Azure migration tools were retired in 2026. Check the current docs before you build.

## The cross-link map

This track has one rule above all others: **explain the engine deeply, and link to the theory and patterns where they already are.** Sometimes a chapter touches something another track already teaches. Then it does three things:

1. It gives a summary of one or two sentences.
2. It does not teach the theory again.
3. It adds a box that links to the exact section, like this:

> 🔗 **Deep dive:** For CAP explained correctly, see [System Design Ch 7 · PACELC: the trade-off you pay every single day](#sd-consistency/h-pacelc-the-trade-off-you-pay-every-single-day). It also shows why PACELC is the trade-off you pay on every request.

These tracks connect to these parts of this one:

```mermaid
flowchart LR
  subgraph here["Databases in Depth"]
    c14["Chapters 1 to 4<br/>SQL Server and Azure SQL"]
    c56["Chapters 5 and 6<br/>PostgreSQL"]
    c78["Chapters 7 and 8<br/>Cosmos DB"]
    c910["Chapters 9 and 10<br/>migrations"]
  end
  sd["System Design track<br/>storage engines, CAP, sharding"]
  dp["Design Patterns track<br/>sharding, materialized views"]
  sv["Services track<br/>data ownership, scale"]
  msg["Messaging track<br/>outbox and CDC"]
  az["Azure Infrastructure track<br/>private endpoints, BCDR"]
  sec["Security track<br/>managed identity, injection"]
  sd -.->|"theory"| c14
  sd -.->|"consistency models"| c78
  dp -.->|"patterns"| c78
  sv -.->|"ownership and peaks"| c56
  msg -.->|"outbox and CDC"| c910
  az -.->|"network and DR"| c910
  sec -.->|"identity and injection"| c14
```

"Do I have to read all of this first?" asks Vivek.

"No," you say. "Come back when you miss something. For example, open the first link only if B-trees are new to you."

If you have read a linked section, go straight to the topic in the right-hand column.

### Storage engine and data-model foundations

"If you only have time for one row, take the second," says Rahul. "That's where our Friday evening went."

| Topic | Where the foundation lives | What this track centralises |
|---|---|---|
| **B-tree vs LSM tree** | [System Design Ch 5 · B-trees: the library card catalogue](#sd-storage-engines/h-7-b-trees-the-library-card-catalogue); [Ch 5 · LSM trees: the notebook and the filing cabinet](#sd-storage-engines/h-8-lsm-trees-the-notebook-and-the-filing-cabinet); [Ch 5 · B-tree vs LSM tree](#sd-storage-engines/h-b-tree-vs-lsm-tree) | The real B+ tree inside SQL Server and PostgreSQL: page headers, slot arrays (row positions in a page), linked leaf pages, splits and fill factor (how full a page is) ([Ch 1](#db-storage-internals), [Ch 2](#db-indexing)) |
| **The write-ahead log** | [System Design Ch 5 · Under the hood: the write-ahead log](#sd-storage-engines/h-6-under-the-hood-the-write-ahead-log) | SQL Server's transaction log and its virtual log files, PostgreSQL's WAL segments, checkpoints, and why `WRITELOG` waits jump in a flash sale ([Ch 1](#db-storage-internals)) |
| **Indexes as a read-write trade-off** | [System Design Ch 5 · Indexes: the price of fast reads](#sd-storage-engines/h-10-indexes-the-price-of-fast-reads) | Covering, filtered, partial, GIN, BRIN and Cosmos DB indexing policies, with the log and RU cost of each ([Ch 2](#db-indexing), [Ch 6](#db-postgres-scale), [Ch 8](#db-cosmos-modeling)) |
| **MVCC and isolation, briefly** | [System Design Ch 5 · MVCC and isolation levels, briefly](#sd-storage-engines/h-13-mvcc-and-isolation-levels-briefly) | Version stores (where old row versions are kept), tuple headers, xmin and xmax, the xmin horizon, RCSI vs snapshot, SSI ([Ch 4](#db-concurrency), [Ch 5](#db-postgres-mvcc)) |
| **SQL vs NoSQL choice** | [System Design Ch 5 · Which Azure service for which model](#sd-storage-engines/h-which-azure-service-for-which-model); [Services Ch 3 · Polyglot persistence](#services-data/h-polyglot-persistence-the-right-store-for-each-job) | After you choose Cosmos DB, how to think about partitions and access patterns (how data is read and written) ([Ch 7](#db-cosmos-partitioning)) |
| **Latency numbers** | [System Design · Latency numbers every engineer should know](#sd-numbers/h-latency-numbers-every-engineer-should-know) | Database speeds, step by step: buffer pool hit, local SSD, remote storage, log write, synchronous replica, RU throttling ([cheat sheet](#db-cheatsheet)) |

### Consistency, replication and sharding

Vivek has one question for this whole table: "Is my cart wrong, or is it only late?"

| Topic | Where the foundation lives | What this track centralises |
|---|---|---|
| **CAP and PACELC** | [System Design Ch 7 · CAP stated correctly](#sd-consistency/h-cap-stated-correctly); [Ch 7 · PACELC](#sd-consistency/h-pacelc-the-trade-off-you-pay-every-single-day) | What each Cosmos DB consistency level costs in RUs and waiting time for ShopScale's carts ([Ch 8](#db-cosmos-modeling)) |
| **Isolation vs consistency** | [System Design Ch 7 · Isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models) | A table of isolation levels on the three engines, and the errors (anomalies) each one allows ([Ch 4](#db-concurrency), [cheat sheet](#db-cheatsheet)) |
| **Cosmos DB's five levels, introduced** | [System Design Ch 7 · Cosmos DB's five consistency levels](#sd-consistency/h-cosmos-db-s-five-consistency-levels); [Ch 7 · Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers) | The Strong vs Session argument about the missing cart update, and how session tokens pass through ShopScale's services ([Ch 8](#db-cosmos-modeling)) |
| **Replication basics** | [System Design Ch 4 · Single-leader replication](#sd-replication-sharding/h-single-leader-replication); [Ch 4 · Replication lag: three anomalies](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) | Hyperscale named replicas, PostgreSQL read replicas, and the delay (lag) that stops users seeing their own writes ([Ch 10](#db-cloud-migrations)) |
| **Shard keys and hot spots** | [System Design Ch 4 · Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key); [Ch 4 · Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem); [Ch 4 · Cosmos DB: logical and physical partitions](#sd-replication-sharding/h-azure-cosmos-db-logical-and-physical-partitions) | Merchant 40017 as the "celebrity" (one very busy key): two-level partition keys, RU per partition, and changing a partition key ([Ch 7](#db-cosmos-partitioning)) |
| **Sharding and the index table pattern** | [Design Patterns Ch 5 · Pattern: Sharding](#dp-sharding-index-static/h-pattern-sharding); [Ch 5 · Pattern: Index Table](#dp-sharding-index-static/h-pattern-index-table) | Elastic clusters on PostgreSQL, and when a second Cosmos DB container is cheaper than a query across partitions ([Ch 6](#db-postgres-scale), [Ch 8](#db-cosmos-modeling)) |
| **Materialized views and CQRS** | [Design Patterns Ch 4 · Pattern: Materialized View](#dp-cqrs-event-sourcing/h-pattern-materialized-view); [Services Ch 3 · CQRS, explained simply](#services-data/h-cqrs-explained-simply) | The `orders-view` container built from the change feed, and how much delay is allowed ([Ch 8](#db-cosmos-modeling)) |

### Services, messaging and change data capture

| Topic | Where the foundation lives | What this track centralises |
|---|---|---|
| **Database per service** | [Services Ch 3 · Database per service vs schema per service vs shared database](#services-data/h-database-per-service-vs-schema-per-service-vs-shared-database); [Services Ch 3 · Data ownership: the API is the only door](#services-data/h-data-ownership-the-api-is-the-only-door) | Taking one service's tables out of the checkout database and moving them to PostgreSQL ([Ch 10](#db-cloud-migrations)) |
| **The transactional outbox** | [Messaging Ch 3 · The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write); [Messaging Ch 3 · Design the outbox table](#messaging-outbox/h-1-design-the-outbox-table) | How the outbox table (messages waiting to be sent) behaves at 900 orders a second: its index, page splits and cleanup ([Ch 2](#db-indexing), [Ch 9](#db-schema-migrations)) |
| **CDC options on Azure** | [Messaging Ch 3 · Change data capture options on Azure](#messaging-outbox/h-change-data-capture-options-on-azure); [Messaging Ch 3 · Variant B: Debezium, Azure SQL CDC and Event Hubs](#messaging-outbox/h-7-variant-b-debezium-azure-sql-cdc-and-event-hubs) | Using CDC to copy changes while you move to another engine with almost no downtime, and how to check the result ([Ch 10](#db-cloud-migrations)) |
| **Cosmos DB change feed as a relay** | [Messaging Ch 3 · Variant A: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay) | "Latest version" mode vs "all versions and deletes" mode, leases (who reads which part), and rebuilding a view ([Ch 8](#db-cosmos-modeling)) |
| **Zero-downtime deployments and the database** | [Services · The database: where zero downtime goes to die](#services-deployments/h-the-database-where-zero-downtime-goes-to-die); [Services interview · Q38 zero-downtime schema change](#services-interview-senior/h-q38-how-do-you-change-a-database-schema-with-zero-downtime) | Online schema changes on each engine, lock queues, copying 2 billion rows in small groups, and EF Core 10 migrations ([Ch 9](#db-schema-migrations)) |
| **A data tier built for peaks** | [Services Ch 11 · Scaling the data tier: where the real limits live](#services-scale/h-scaling-the-data-tier-where-the-real-limits-live); [Services Ch 11 · A data tier built for peaks](#services-scale/h-4-a-data-tier-built-for-peaks) | Black Friday seen from inside the engine: lock escalation, log speed, connection pools and RU budgets ([Ch 4](#db-concurrency), [Ch 6](#db-postgres-scale), [Ch 7](#db-cosmos-partitioning)) |
| **Pods that exhaust a database** | [Messaging · The 1,000-pod database meltdown](#messaging-dapr-keda/h-the-1-000-pod-database-meltdown); the Kubernetes track's [autoscaling chapter](#k8s-autoscaling) | Counting connections, and PgBouncer transaction mode with its limits for prepared statements and session settings ([Ch 6](#db-postgres-scale)) |

### Azure infrastructure, security and governance

| Topic | Where the foundation lives | What this track centralises |
|---|---|---|
| **Private endpoints and DNS** | [Azure Infrastructure Ch 4 · The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain); [Ch 4 · Disabling public network access the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) | Checking connections during the switch to the new database, and what breaks when the DNS answer changes ([Ch 10](#db-cloud-migrations)) |
| **BCDR and geo-replication** | [Azure Infrastructure Ch 7 · Databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first); [Ch 7 · RPO and RTO](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything); [System Design · Azure SQL failover groups](#sd-multi-region/h-azure-sql-failover-groups) | What the log, page servers and replicas do during a failover (switching to a backup), and why a rollback plan is a second migration ([Ch 1](#db-storage-internals), [Ch 10](#db-cloud-migrations)) |
| **Data tier decisions for AZ-305** | [AZ-305 cheat sheet · Data](#az-cheatsheet/h-data) | DTU vs vCore, General Purpose vs Business Critical vs Hyperscale vs Managed Instance vs a VM. Decide from wait statistics, not from the price page ([Ch 1](#db-storage-internals)) |
| **Entra auth and managed identity to SQL** | [Security Ch 4 · Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings); [Security Ch 4 · Azure SQL contained users for each identity](#sec-managed-identity/h-2-azure-sql-contained-users-for-each-identity) | Each service gets only the database rights it needs. Connection pooling with token-based sign-in ([Ch 6](#db-postgres-scale), [Ch 10](#db-cloud-migrations)) |
| **SQL injection** | [Security Ch 7 · Injection: when data becomes code](#sec-owasp-web-api/h-4-injection-when-data-becomes-code) | Why parameterised queries also help speed: the plan is reused. Reuse also brings parameter sniffing ([Ch 3](#db-execution-plans)) |
| **Data governance** | [Enterprise Architecture Ch 8 · Data ownership: every dataset needs a name on it](#ea-data-ai/h-data-ownership-every-dataset-needs-a-name-on-it); [EA Ch 8 · Classification and lineage](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree) | Keeping, archiving and removing old partitions, which is how you enforce a data retention rule ([Ch 6](#db-postgres-scale)) |
| **Vector search in your database** | [Azure AI Playbook · Vector stores on Azure: which home for your vectors](#azure-semantic-search/h-8-vector-stores-on-azure-which-home-for-your-vectors); [Azure AI Playbook · Giving AI your data (RAG)](#azure-rag-search) | Only the storage cost: what a vector column or vector index does to row size, memory and write cost. Search result quality is covered in the AI Playbook. |

Some topics are in other tracks:

- Dashboards, SLOs (service targets) and alerts for databases: the [Observability and SRE track](#sre-story). This track gives you the queries. That track turns them into alerts.
- Warehouse pipelines and lakehouse design: the [Data Engineering track](#de-story).
- Storing embeddings (number forms of text) for search: the [RAG and LLM Applications track](#rag-story).

## Master table of contents

You don't need all of them. Choose your path in the next section, and use this table to jump.

| # | Page | One line |
|---|---|---|
| — | [The ShopScale story and cross-link map](#db-story) | The story, people, problems, data and every link out of this track (you are here) |
| — | [Database internals and latency cheat sheet](#db-cheatsheet) | Speed table, size facts, how to choose indexes and joins, isolation table, vacuum settings, partition key checklist, consistency table, expand and contract, diagnostics and simple rules |
| 1 | [How databases store data on disk and in memory](#db-storage-internals) | Pages, extents, B+ trees, the buffer pool, the log, checkpoints, and choosing DTU, vCore, Hyperscale, Managed Instance or a VM |
| 2 | [Indexing mastery: clustered, non-clustered, covering and filtered](#db-indexing) | Key lookups, column order, SARGability, fragmentation, fill factor and columnstore |
| 3 | [Reading execution plans and killing performance killers](#db-execution-plans) | Operators, estimates, joins, parameter sniffing, implicit conversions, PSP optimisation and Query Store |
| 4 | [Concurrency, isolation levels, locking and deadlocks](#db-concurrency) | Locks, escalation, RCSI, snapshot, optimized locking and deadlock forensics |
| 5 | [PostgreSQL architecture, MVCC and vacuuming](#db-postgres-mvcc) | Processes, shared buffers, tuple versions, bloat, autovacuum, freezing and wraparound |
| 6 | [PostgreSQL index types, partitioning and connection pooling](#db-postgres-scale) | GIN, GiST, BRIN, partial indexes, partitioning, PgBouncer and elastic clusters |
| 7 | [Thinking in NoSQL: Cosmos DB partitioning and RU economics](#db-cosmos-partitioning) | Logical and physical partitions, hot keys, fan-out, hierarchical keys and the RU bill |
| 8 | [Advanced Cosmos DB modelling and consistency levels](#db-cosmos-modeling) | Embedding, single-container models, indexing policy, change feed and five consistency levels |
| 9 | [Zero-downtime schema changes with expand and contract](#db-schema-migrations) | Online DDL, expand and contract, dual writes, batched backfills and EF Core 10 migrations |
| 10 | [Zero-downtime cross-engine and cloud migrations](#db-cloud-migrations) | Assess, convert, load, replicate, validate, cut over and roll back |
| I | [Interview bank · Tier 1](#db-interview-tier1) | Indexing, plans, isolation and NoSQL basics (Q1–Q16) |
| II | [Interview bank · Tier 2](#db-interview-tier2) | Parameter sniffing, MVCC, partition keys and RU tuning (Q17–Q38) |
| III | [Interview bank · Tier 3](#db-interview-tier3) | Billion-row scale, deadlock forensics and zero-downtime migrations (Q39–Q56) |

The whole track on one page:

```mermaid
mindmap
  root((Databases in Depth))
    SQL Server and Azure SQL
      Pages and the buffer pool
      B plus trees and indexes
      Execution plans and Query Store
      Locks, RCSI and deadlocks
    PostgreSQL
      MVCC and tuple versions
      Vacuum and wraparound
      GIN, GiST and BRIN
      Partitioning and PgBouncer
    Cosmos DB
      Partition keys
      Request units
      Modelling and change feed
      Five consistency levels
    Migrations
      Expand and contract
      Online DDL
      CDC and validation
      Cutover and rollback
```

And the ten months as a project plan, the way Vikram shows it to the board. "It looks so tidy," says Kiran. "Where are the nights?"

```mermaid
gantt
  title ShopScale database programme, illustrative
  dateFormat YYYY-MM-DD
  axisFormat Week %W
  section SQL Server and Azure SQL
  Ch 1 sequential key and Hyperscale move :a1, 2026-01-05, 28d
  Ch 2 index redesign :a2, after a1, 28d
  Ch 3 plan stability and Query Store :a3, after a2, 28d
  Ch 4 lock order and RCSI before Black Friday :a4, after a3, 28d
  section PostgreSQL
  Ch 5 ledger bloat and autovacuum :p1, after a4, 28d
  Ch 6 pooling, BRIN and partitions :p2, after p1, 28d
  section Cosmos DB
  Ch 7 partition key and RU budget :c1, after p2, 28d
  Ch 8 three-container model :c2, after c1, 28d
  section Migrations
  Ch 9 expand and contract on 2 billion rows :m1, after c2, 28d
  Ch 10 warehouse to Hyperscale and payouts to PostgreSQL :m2, after m1, 56d
```

## Choose your reading path

You don't need to read in order. Find your role and follow its path.

Start from what you need this month:

```mermaid
flowchart TB
  q{"What do you need first?"}
  p1["Application developer<br/>2, 3, 4, cheat sheet,<br/>then 9"]
  p2["DBA or performance engineer<br/>1, 2, 3, 4, 5, 6,<br/>then cheat sheet"]
  p3["Architect<br/>story, 1, 7, 8, 9, 10,<br/>then Tier 3"]
  p4["Interview soon<br/>cheat sheet, then<br/>the three banks"]
  q -->|"I write the queries"| p1
  q -->|"I keep the database fast"| p2
  q -->|"I choose engines and plan moves"| p3
  q -->|"I have an interview"| p4
```

| You are | Read in this order | Why |
|---|---|---|
| **An application developer** | This page → [2](#db-indexing) → [3](#db-execution-plans) → [4](#db-concurrency) → [cheat sheet](#db-cheatsheet) → [9](#db-schema-migrations), then [7](#db-cosmos-partitioning) if you use Cosmos DB | Your ORM writes the queries that get bad plans, scan and deadlock. Start with indexes and plans, because most of your slow pages come from there. |
| **A DBA or performance engineer** | [1](#db-storage-internals) → [2](#db-indexing) → [3](#db-execution-plans) → [4](#db-concurrency) → [5](#db-postgres-mvcc) → [6](#db-postgres-scale) → [cheat sheet](#db-cheatsheet) | You need to know how it works first. Chapters 1 and 5 explain every problem in the later chapters. |
| **An architect** | This page → [1](#db-storage-internals) → [7](#db-cosmos-partitioning) → [8](#db-cosmos-modeling) → [9](#db-schema-migrations) → [10](#db-cloud-migrations) → [Tier 3](#db-interview-tier3) | You choose tiers, keys and migration plans. These are costly to change later. In every chapter, read the limits (boundaries) sections first. |
| **Preparing for an interview** | [Cheat sheet](#db-cheatsheet) → [Tier 1](#db-interview-tier1) → [Tier 2](#db-interview-tier2) → [Tier 3](#db-interview-tier3). Open a chapter when an answer feels weak. | Interviewers test pairs that people mix up: seek vs scan, clustered vs covering, RCSI vs snapshot, VACUUM vs VACUUM FULL, logical vs physical partition, Strong vs Session. |

> **Interview tip:** Senior interviews rarely ask "what is an index?". They ask "you added an index and something else got slower: why?". The best answers first name the cause (more log records, page splits, locks, RU per write) and then the fix. The limits section of every chapter gives you these causes.

## Vocabulary

Don't learn this table by heart. Come back when a word stops you. For example, a "key lookup" sounds harmless, until somebody does it 500,000 times.

| Term | Plain meaning | Taught in |
|---|---|---|
| **Page** | The block a database reads and writes: 8 KB in both SQL Server and PostgreSQL | [Ch 1](#db-storage-internals) |
| **B+ tree** | A balanced tree. All rows (or pointers to rows) are in linked bottom pages, called leaves. Upper levels only guide the search. | [Ch 1](#db-storage-internals) |
| **Clustered index** | In SQL Server, the table itself, stored as a B+ tree in key order | [Ch 2](#db-indexing) |
| **Non-clustered index** | A separate B+ tree of key columns that points back to the row | [Ch 2](#db-indexing) |
| **Covering index** | An index that holds every column a query needs, so it never has to go back to the table | [Ch 2](#db-indexing) |
| **Key lookup** | A trip from a non-clustered index back to the clustered index to get missing columns. Cheap once, very costly 500,000 times. | [Ch 2](#db-indexing) |
| **SARGable** | A filter the engine can use to seek in an index. `YEAR(OrderDate) = 2026` is not. A date range is. | [Ch 2](#db-indexing) |
| **Page split** | Moving half of a full page's rows to a new page, to make room for an insert in the middle | [Ch 1](#db-storage-internals), [Ch 2](#db-indexing) |
| **Buffer pool** | SQL Server's memory store of data pages. PostgreSQL has shared buffers, helped by the operating system's cache. | [Ch 1](#db-storage-internals), [Ch 5](#db-postgres-mvcc) |
| **Write-ahead log (WAL)** | The log where every change is written before the data page. It makes a commit safe even if the server crashes. | [Ch 1](#db-storage-internals) |
| **Wait statistics** | What the engine's threads (workers) spent time waiting for. Read this first in any slowdown. | [Ch 1](#db-storage-internals), [Ch 3](#db-execution-plans) |
| **DTU / vCore** | Azure SQL's two ways to buy. DTU is one mixed unit. vCore means you choose cores, memory and storage. vCore is recommended. | [Ch 1](#db-storage-internals) |
| **Hyperscale** | An Azure SQL tier that keeps compute, page servers, the log service and storage separate | [Ch 1](#db-storage-internals), [Ch 10](#db-cloud-migrations) |
| **Execution plan** | The tree of steps (operators) the optimiser chose to run a query | [Ch 3](#db-execution-plans) |
| **Cardinality estimate** | The optimiser's guess of how many rows each step returns. Bad guesses make bad plans. | [Ch 3](#db-execution-plans) |
| **Parameter sniffing** | Building a plan for the first parameter value seen, then using it for everyone | [Ch 3](#db-execution-plans) |
| **PSP optimisation** | Parameter-sensitive plan optimisation: several saved plans for one statement, chosen by parameter value. Needs compatibility level 160 or higher. | [Ch 3](#db-execution-plans) |
| **Query Store** | SQL Server's history of queries, plans and run times. You can force a plan or add hints there. | [Ch 3](#db-execution-plans) |
| **Isolation level** | How much one transaction can see of other transactions' unfinished or same-time work | [Ch 4](#db-concurrency) |
| **RCSI** | Read Committed Snapshot Isolation: readers see the last saved version and do not wait for locks. On by default in Azure SQL Database. | [Ch 4](#db-concurrency) |
| **Lock escalation** | SQL Server replaces many row or page locks with one table lock to save memory | [Ch 4](#db-concurrency) |
| **Optimized locking** | A lighter way of locking: one lock on the transaction ID, and rows are locked only after they match the filter. Always on in Azure SQL Database. | [Ch 4](#db-concurrency) |
| **MVCC** | Multi-version concurrency control: keeping old row versions so readers and writers do not block each other | [Ch 4](#db-concurrency), [Ch 5](#db-postgres-mvcc) |
| **Dead tuple** | An old row version that no transaction can see any more. It waits for VACUUM. | [Ch 5](#db-postgres-mvcc) |
| **VACUUM / autovacuum** | PostgreSQL's cleanup of dead tuples, run by hand or by background workers | [Ch 5](#db-postgres-mvcc) |
| **xmin horizon** | The oldest transaction still running. VACUUM cannot remove versions it might need. | [Ch 5](#db-postgres-mvcc) |
| **Transaction ID wraparound** | PostgreSQL's 32-bit transaction counter runs out. Freezing old rows prevents it. | [Ch 5](#db-postgres-mvcc) |
| **GIN / GiST / BRIN** | PostgreSQL index types. GIN: looks up items inside values (JSONB, arrays, text). GiST: a general search tree (ranges, shapes). BRIN: a small summary per block range (huge tables in time order). | [Ch 6](#db-postgres-scale) |
| **Declarative partitioning** | Splitting one PostgreSQL table into child tables by range, list or hash | [Ch 6](#db-postgres-scale) |
| **PgBouncer** | A connection pooler. It is built into flexible server on port 6432, in transaction mode by default. | [Ch 6](#db-postgres-scale) |
| **Request unit (RU)** | Cosmos DB's unit of cost for CPU, memory and IO. A 1 KB point read (one item by key) costs about 1 RU. | [Ch 7](#db-cosmos-partitioning) |
| **Logical partition** | All items with the same partition key value. Up to 20 GB. | [Ch 7](#db-cosmos-partitioning) |
| **Physical partition** | A slice on real machines that holds many logical partitions. Up to 50 GB and 10,000 RU/s. | [Ch 7](#db-cosmos-partitioning) |
| **Hierarchical partition key** | A partition key with up to three levels, such as `/tenantId` then `/userId`. You set it when you create the container. | [Ch 7](#db-cosmos-partitioning) |
| **Change feed** | Cosmos DB's ordered list of changes in each partition. Two modes: latest version, or all versions and deletes. | [Ch 8](#db-cosmos-modeling) |
| **Consistency level** | How fresh a Cosmos DB read must be: Strong, Bounded staleness, Session (the default), Consistent prefix or Eventual | [Ch 8](#db-cosmos-modeling) |
| **Expand and contract** | Changing a schema in safe steps: add the new shape, move the data, then remove the old | [Ch 9](#db-schema-migrations) |
| **CDC** | Change data capture: reading saved changes from the log to copy them somewhere else | [Ch 10](#db-cloud-migrations) |

## A promise before you begin

This track will not say "add an index" and stop there. It shows what the index costs on every insert, what it does to the log, and how to prove it is worth the price.

It also will not pretend that ShopScale gets everything right. Some first fixes in this story are wrong. Some work for a week and fail after the next release. The chapters keep them in. Real production tuning looks like this: measure, change one thing, measure again.

The goal is not to memorise DMV names or default settings. The goal is to look at any slow query and ask, in order:

1. What is it waiting for?
2. Where does the data live?
3. What did the engine guess?
4. Who else is using the same rows?

Back to week 1. We have a random key, a full log and five questions on a whiteboard. Let's start with where an order is really stored on disk.

**Next:** [Chapter 1 · How databases store data on disk and in memory](#db-storage-internals)

## Check your knowledge

**1. Why did the flash sale slow the checkout database so badly?**

<details><summary>Show answer</summary>

The orders table was clustered on a random GUID. Inserts hit random pages, split them and flooded the transaction log.

</details>

**2. Why did a bigger server help so little?**

<details><summary>Show answer</summary>

A bigger machine does not change the kind of problem. Random inserts still split pages.

</details>

**3. What should you do before you change anything on a slow query?**

<details><summary>Show answer</summary>

Measure what it is waiting for, such as a page, a lock, a log write or a request unit.

</details>

## Summary

- ShopScale uses Azure SQL, PostgreSQL, Cosmos DB and an old on-premises SQL Server.
- Know where the data lives: design choices affect pages, memory and the log.
- Measure waits, not guesses.
- Every read speed-up makes writes pay, so decide who pays.
- Each chapter follows the same five steps, starting with a production problem.

## Next steps

- [Chapter 1 · How databases store data on disk and in memory](#db-storage-internals)
- [Database internals and latency cheat sheet](#db-cheatsheet)
- [Chapter 2 · Indexing mastery: clustered, non-clustered, covering and filtered](#db-indexing)

## Sources

- Microsoft Learn: Azure SQL Database purchasing models, DTU vs vCore, and service tiers (learn.microsoft.com/azure/azure-sql/database/purchasing-models).
- Microsoft Learn: Hyperscale architecture and Hyperscale named replicas (learn.microsoft.com/azure/azure-sql/database/hyperscale-architecture, learn.microsoft.com/azure/azure-sql/database/service-tier-hyperscale-replicas).
- Microsoft Learn: What's new in SQL Server 2025 (learn.microsoft.com/sql/sql-server/what-s-new-in-sql-server-2025).
- Microsoft Learn: Optimized locking, parameter-sensitive plan optimisation, Query Store hints and automatic tuning (learn.microsoft.com/sql/relational-databases/performance).
- Microsoft Learn: SQL Server pages and extents architecture guide and the SQL Server index architecture and design guide (learn.microsoft.com/sql/relational-databases).
- PostgreSQL documentation: MVCC, routine vacuuming, index types and table partitioning (postgresql.org/docs/current).
- PostgreSQL release announcements for versions 18 and 19, and the versioning policy (postgresql.org/about/news, postgresql.org/support/versioning).
- Microsoft Learn: Azure Database for PostgreSQL flexible server, supported versions, built-in PgBouncer and elastic clusters (learn.microsoft.com/azure/postgresql).
- Microsoft Learn: Azure Cosmos DB partitioning overview, hierarchical partition keys, request units, change feed modes and consistency levels (learn.microsoft.com/azure/cosmos-db).
- Azure Cosmos DB blog: change partition keys GA and all versions and deletes change feed mode GA, June 2026 (devblogs.microsoft.com/cosmosdb).
- Microsoft Learn: Azure Database Migration Service (classic) retirement notice, and the Azure Data Studio retirement and MSSQL extension for VS Code (learn.microsoft.com).
- Microsoft Learn: What's new in EF Core 10 (learn.microsoft.com/ef/core/what-is-new/ef-core-10.0/whatsnew).
- Alex Petrov, *Database Internals* (O'Reilly, 2019).
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017).
- Markus Winand, *Use The Index, Luke* (use-the-index-luke.com).
- Brent Ozar and Erik Darling, blog posts on wait statistics, parameter sniffing and indexing in SQL Server (brentozar.com, erikdarling.com), in general terms.
