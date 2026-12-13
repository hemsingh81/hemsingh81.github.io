---
title: The ShopScale story and cross-link map
track: Databases in Depth
date: 2026-12-02
summary: The premise, cast, crisis map and data estate behind a story-driven database internals masterclass across Azure SQL, SQL Server, PostgreSQL and Cosmos DB, plus a map of where every related topic lives on this site and what this track centralises.
---

## In short

This track takes you **beyond `SELECT *`**. It teaches what a database actually does with your query: how rows sit in 8 KB pages, how a B+ tree turns a billion rows into four page reads, why the optimiser picked a plan that was right for one merchant and ruinous for the next, how locks and row versions decide who waits, why a PostgreSQL table can hold 60 GB of data in 400 GB of disk, and why a Cosmos DB container can throttle you while it is mostly idle.

It's taught through one story. You're the new principal database architect at **ShopScale**, an e-commerce and fintech platform whose data has grown from 10,000 rows on launch day to about **50 billion rows**. The checkout runs on Azure SQL Database, the payments ledger on Azure Database for PostgreSQL flexible server, the catalogue and carts on Azure Cosmos DB for NoSQL, and a legacy order warehouse still lives on a SQL Server in a colocation datacentre.

Every chapter follows the same loop: a production crisis with real numbers, the storage engine mechanics that caused it, the boundaries and anti-patterns, a comparison across the three engines, and the scripts and Azure tuning that fix it. You'll finish able to read an execution plan aloud, pick a partition key you won't regret, explain MVCC to a sceptical developer, and change a 2-billion-row table without anyone noticing.

This page is your map. It sets up the story, introduces the cast, and shows exactly where the database topics already covered elsewhere on this site live, so this track can go deep instead of repeating them.

## Week 1: the flash sale

### Friday, 19:50: "It's only a sale"

You've been at ShopScale for four days. The company has been live for six weeks, and the architecture wiki is already out of date.

At 19:50 on Friday, Prakash Bhandari, the CTO, stops by your desk with a coffee in each hand. "Marketing has a flash sale at eight," he says. "One hour, forty per cent off electronics. Last Friday's sale was fine." He hands you a coffee. "Probably fine."

Gangadhar Shenoy, the senior DBA, doesn't look up from his second monitor. "Last Friday's sale was a tenth of the size," he says. "And `dbo.Orders` had a fraction of the rows."

At 19:55 Rukmini Oak, the on-call SRE lead, is watching the dashboards with a cup of tea. Everything is green: checkout p99 is 180 ms, and the checkout database, an Azure SQL Database on the DTU **Standard S3** tier, sits at 35%.

### 20:03: one hundred per cent log IO

The sale opens at 20:00. Order traffic jumps from about 40 per second to about **900 per second**. By 20:03 log IO is at 100%. By 20:06 checkout p99 passes 4 seconds and the app starts timing out. At 20:09 Rukmini is paged, and retry storms double the load. By 20:15 data IO is at 100% too. CPU is at 70%, which confuses everyone.

The waits tell the story. Most of the time is `LOG_RATE_GOVERNOR` and `WRITELOG`, the tier capping log writes and commits waiting for the log flush, followed by `PAGEIOLATCH`, sessions waiting for pages to be read from storage.

On Saturday morning Gangadhar explains the cause in one breath:

"`dbo.Orders` is clustered on `OrderId`, and `OrderId` is a random GUID from `NEWID()`. Every new order lands on a random page somewhere in the middle of the clustered index. When that page is full, SQL Server splits it: it allocates a new page, moves half the rows across, and logs every byte of that move. So each insert writes the row, plus half a page of somebody else's rows. And because the inserts land everywhere, every page in the table has to be in memory at once. The buffer pool can't hold that on an S3, so it throws pages out to make room and reads them back a second later."

Here's what one insert did that evening:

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

At 20:22 Prakash approves scaling from S3 to S7. The scale operation completes at 20:31, after a short connection drop as the database switches to new compute. Checkout recovers a little, then sinks again, because the log is still saturated. The sale ends at 21:00 with about 2,300 failed checkouts and an illustrative $410,000 in abandoned baskets.

Nobody is blamed. Vasant Purohit, the checkout backend lead, inherited the table from the original service template. The ORM generated the key in the database, `NEWID()` was the example in the template, and it never caused a problem in testing. The system allowed a sensible-looking default to become a log bottleneck at scale.

> **Aha!** CPU at 70% while checkout p99 passes 4 seconds is a signature. When CPU isn't the limit and latency is high, the database is waiting, not working. The question is always "waiting for what?", and SQL Server will tell you exactly, through wait statistics. That evening six of every ten seconds of waiting were about the log. [Chapter 1](#db-storage-internals) teaches you to read that answer.

### Saturday, 09:00: the questions nobody could answer

At the blameless review on Saturday morning, Prakash gathers everyone who matters: Gangadhar, Vasant, Rukmini, Kamala Sundaram who owns the PostgreSQL payments ledger, Jyoti Mahajan who leads the catalogue and cart team, and Narendra Bhide, the head of finance, who comes because the scale-up has changed the bill.

Prakash asks five questions. Nobody can answer any of them with confidence.

1. **Where does an order actually live on disk?** Which page, which file, and why did one sale make every page hot at once?
2. **What tier should we be on?** DTU or vCore? General Purpose, Business Critical or Hyperscale? Should the warehouse go to Managed Instance or a VM?
3. **Would this happen on the other engines?** Kamala's ledger is on PostgreSQL. Jyoti's carts are on Cosmos DB. Are they safe, or just not yet tested?
4. **How big is "big"?** ShopScale went from 10,000 rows to tens of millions in six weeks without anyone deciding to. What breaks next?
5. **Who gets paged?** Rukmini's on-call rota has had 14 database pages in the last month. Eleven came between midnight and 05:00.

Prakash ends the review with the sentence you'll hear him repeat for ten months: "I want checkout under 300 milliseconds at p99, on the busiest day of the year, and I don't want any more 3 a.m. calls."

Here's the week as it'll be remembered:

```mermaid
timeline
  title Week 1 at ShopScale
  Monday : You start, the architecture wiki is already out of date
  Tuesday : Gangadhar shows you the GUID clustered key and shrugs
  Wednesday : Narendra asks why the Cosmos DB line on the bill doubled
  Thursday : Kamala mentions a vacuum warning on the ledger, quietly
  Friday : Flash sale at 20.00, log IO at 100 per cent by 20.03
  Saturday : Five questions nobody can answer
```

### Sunday: what you write in the incident review

On Sunday you write the incident review. It's short, because the cause is simple. The ending is what matters, and it's three principles you'll pin to every design review for the next ten months:

> 1. **Know where the data lives.** Every design decision is a decision about pages, memory and the log. If you can't draw where a row goes on disk, you can't predict what happens at 900 writes per second.
> 2. **Measure waits, not guesses.** Every slow query is waiting for something: a page, a lock, a log flush, a request unit. Find the wait before you change anything.
> 3. **Every read optimisation is a write tax.** Indexes, consistency, replication and denormalisation all make reads cheaper by making writes dearer. Decide who pays, on purpose.

Rukmini adds a fourth line under it, in the margin: **No more 3 a.m. pages for things a dashboard could have told us at 3 p.m.**

> **Watch out!** The scale-up barely moved the log, and that was the clue. Bigger compute doesn't change the shape of the problem. Random inserts still split pages; they just split them on a bigger machine. Scaling up is a legitimate first response to an incident. It's a bad final answer.

## The premise

### What ShopScale is

ShopScale runs a marketplace. Independent merchants list products, shoppers fill carts and check out, and ShopScale takes payment, holds the money, pays the merchants and keeps a ledger of every cent. That last part makes it a fintech as well as a shop: the ledger is regulated, audited and never allowed to be wrong.

| Part of the estate | What it does | Engine | Why it matters to this track |
|---|---|---|---|
| **Checkout and orders** | Places orders, reserves inventory, records order lines | Azure SQL Database, starting on DTU Standard S3 | The flash sale, the key lookups, the parameter sniffing and the Black Friday deadlocks all happen here |
| **Payments ledger and events** | Double-entry ledger of every payment, refund and payout; a clickstream of page views | Azure Database for PostgreSQL flexible server | Bloat, vacuum, wraparound, connection storms and a 2-billion-row events table |
| **Catalogue, carts and sessions** | Product listings, shopping carts, signed-in sessions | Azure Cosmos DB for NoSQL | The $25,000-a-month bill, hot partitions and the consistency argument |
| **Order warehouse** | Legacy historical orders for finance and merchant reports | SQL Server on-premises, in a colocation datacentre | Readers block writers, and in months 9 and 10 it has to move to Azure with near-zero downtime |
| **Apps** | iOS and Android shopper apps, a merchant web portal, about 30 .NET services | Container Apps and AKS | The callers whose connection pools and ORMs shape every query |

ShopScale's numbers at the start of the story, all illustrative:

| Measure | Value |
|---|---|
| Active merchants | A few thousand in week 1; about 40,000 by month 2, as large merchants move their history onto the platform |
| Rows in `dbo.Orders` | About 18 million in week 1; about 180 million by month 2 |
| Rows in `dbo.OrderLines` | About 70 million in week 1; about 900 million by month 2 |
| Peak order rate in the week 1 flash sale | About 900 per second, from a normal 40 |
| Rows across the estate | About 50 billion by month 10, most of them warehouse history and events |
| Engineers | 55, in seven teams |
| Database specialists at the start | Gangadhar and Kamala, and now you |
| Cosmos DB bill | About $25,000 a month, and rising |

### From 10,000 rows to 50 billion

Nobody at ShopScale ever decided to run a 50-billion-row estate. It happened one sensible decision at a time. That's the most common way databases get into trouble, and the reason this track is told as a story rather than a reference manual.

```mermaid
timeline
  title How ShopScale's data grew, illustrative
  Launch : 10,000 rows, one Azure SQL database on S3, everything fits in memory
  Week 1 of this story : Six weeks after launch, 18 million orders, the flash sale melts the log
  Month 2 : 180 million orders as large merchants bring their history
  Month 5 : events.page_views passes 2 billion rows
  Month 10 : About 50 billion rows across four engines
```

> **Aha!** The algorithms didn't change between 10,000 rows and 50 billion. A B+ tree seek on 50 billion rows reads about five pages, barely more than on 10,000. What changed is the cost of every *mistake*: a scan, a split, a lock held too long, a bad key. At small scale mistakes are free. At large scale they're the bill.

### What this track is not

- **Not a SQL tutorial.** You should already write joins, `GROUP BY` and transactions comfortably. This track is about what the engine does with them.
- **Not a theory course.** CAP, PACELC, B-tree vs LSM and replication topologies are taught in the System Design track, and this track links to them rather than repeating them. See the [cross-link map](#db-story/h-the-cross-link-map) below.
- **Not a price list.** Dollar figures are illustrative. Azure prices, limits and preview features change, so check the current docs before you size anything.

## Meet the cast

Each person has one fixed role on every page of this track.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Prakash Bhandari** | CTO | Sets the target in week 1; signs off the Hyperscale moves (Ch 1, Ch 10) | Checkout under 300 ms at p99, and no more 3 a.m. calls |
| **Gangadhar Shenoy** | Senior DBA, SQL Server and Azure SQL | Diagnoses the page splits (Ch 1), reads the plans (Ch 3), the deadlock graphs (Ch 4) and the warehouse cutover (Ch 10) | Plans that stay stable, and statistics that are never stale. He reads execution plans for fun. |
| **Kamala Sundaram** | PostgreSQL engineer; owns the payments ledger and events | Hunts the xmin horizon (Ch 5), builds BRIN and partitioning (Ch 6), runs the cross-engine move (Ch 10) | A ledger that's never wrong, and autovacuum that never falls behind |
| **Vasant Purohit** | Checkout backend lead | His checkout search query is parameter-sniffed in month 2 (Ch 3); he leads the expand-and-contract work in month 8 (Ch 9) | Shipping features without his name on an incident again. The ORM and the defaults allowed it. |
| **Jyoti Mahajan** | Catalogue and cart team lead | Modelled Cosmos DB like 12 relational tables (Ch 7), then redesigns it into three containers (Ch 8) | Carts that never lose an item, and a bill she can defend |
| **Narendra Bhide** | Head of finance | Brings the $25,000-a-month RU bill (Ch 7), and asks every chapter "what does it cost?" | Unit cost per order, not total spend |
| **Rukmini Oak** | On-call SRE lead | Gets every page; owns the dashboards and alerts each chapter adds | Fewer pages, and each page with a runbook attached |
| **You** | ShopScale's principal database architect | Every chapter | Decisions that remove whole classes of incident, not one incident at a time |

And the people outside ShopScale, all described by role:

| Who | Role in the story |
|---|---|
| **Merchant 40017** | A large electronics retailer that owns close to a quarter of `dbo.Orders` by month 2. Its size is what makes the month-2 plan ruinous. |
| **The colocation provider** | Runs the datacentre that holds the old order warehouse. Its contract ends in month 10, which sets the deadline for Ch 10. |
| **The external auditor** | Reviews the ledger's integrity each year, and asks how you know no entry was lost during a migration |

> **Watch out!** Vasant appears in two chapters because his query was the one that went wrong. He's not the villain. The ORM sent an `nvarchar` parameter to a `varchar` column, the optimiser cached a plan built for merchant 40017, and nothing in the pipeline tested with realistic data skew. If your incident review ends with a name instead of a guardrail, you'll get the same incident again under a different name.

## The crisis map

Every chapter opens with a production crisis. Here's the whole map, in story order:

| Ch | Stage | The production crisis | What it forces you to learn |
|---|---|---|---|
| [1](#db-storage-internals) | Week 1 | The flash sale. `dbo.Orders` is clustered on a random GUID, so page splits and log growth spike, the buffer pool churns, and the DTU S3 database hits 100% log IO. Nobody knows where data lives on disk, or whether to pick DTU, vCore, Hyperscale, Managed Instance or a VM. | Pages, extents, B+ trees, the buffer pool, the write-ahead log, checkpoints, and the Azure SQL deployment and purchasing models |
| [2](#db-indexing) | Month 1 | "My order history" uses a non-clustered index but still does about 500,000 key lookups. GUID fragmentation, the wrong composite column order and a non-SARGable `YEAR(OrderDate)`. | Clustered vs non-clustered, covering with `INCLUDE`, filtered indexes, column order, SARGability, fragmentation and fill factor, columnstore |
| [3](#db-execution-plans) | Month 2 | CPU at 100% after Vasant's checkout search is parameter-sniffed for merchant 40017. 30-second checkout queries. An implicit conversion (`nvarchar` parameter, `varchar` column) and stale statistics. | Reading plans right to left, estimates vs actuals, join operators, parameter sniffing, PSP optimisation, Query Store and its hints |
| [4](#db-concurrency) | Month 3 | Black Friday deadlocks between checkout and inventory reservation on doorbuster SKU 77120. Blocking chains, and lock escalation when a 6,200-row update crosses the 5,000-lock threshold. Read Committed readers block writers on the old on-premises copy, `OrderWarehouse`. | Isolation levels, locks and their modes, lock escalation, RCSI and snapshot, optimized locking, deadlock graphs |
| [5](#db-postgres-mvcc) | Month 4 | Kamala's `ledger.entries` holds 60 GB of live data in 400 GB on disk. Autovacuum can't keep up because a finance reporting session, idle in transaction for 11 days, holds back the xmin horizon. The transaction ID age alert fires at 1.23 billion, past its 1 billion threshold. | PostgreSQL processes and memory, tuple versions, MVCC visibility, VACUUM, autovacuum tuning, freezing and wraparound |
| [6](#db-postgres-scale) | Month 5 | "Sorry, too many clients already": autoscaled pods, up to 60 per service with 100 connections each, exhaust a 1,000-connection server. A JSONB attribute search does sequential scans. `events.page_views` has 2 billion rows and needs BRIN indexes and partitioning. | B-tree, GIN, GiST, BRIN and partial indexes, declarative partitioning, PgBouncer on port 6432, elastic clusters |
| [7](#db-cosmos-partitioning) | Month 6 | Jyoti's 12-container relational model with client-side joins costs **$25,000 a month**. 429s arrive while total RU usage is low: a hot partition on `/merchantId`, and cross-partition fan-out. | Logical and physical partitions, partition key choice, RU economics, hierarchical keys, burst capacity, priority-based execution |
| [8](#db-cosmos-modeling) | Month 7 | Order-history views across containers. Indexing everything doubles write RUs. A shopper in a second region doesn't see their own cart update, and the team argues Strong vs Session. | Embedding vs referencing, single-container models, indexing policy, change feed and materialised views, the five consistency levels |
| [9](#db-schema-migrations) | Month 8 | An EF Core `AlterColumn` on `dbo.Orders.CustomerEmail` locks production writes for 12 minutes. Now the team must rename `dbo.OrderLines.Price` to `UnitPriceUsd` and split the 2-billion-row `dbo.OrderLines` with zero downtime. | Online vs offline DDL in each engine, expand and contract, dual writes, batched backfills, EF Core 10 migrations |
| [10](#db-cloud-migrations) | Months 9–10 | Move the on-premises order warehouse (6 TB, plus a 400 GB staging database) to Azure SQL Hyperscale, and the payouts service from SQL Server to PostgreSQL. Both need a near-zero cutover window and an instant rollback plan. | Assessment, schema conversion, initial load, CDC and replication, validation, cutover and rollback, and the current state of migration tooling |
| [I–III](#db-interview-tier1) | Any time | ShopScale hires two more database engineers, and the interview loop needs questions with real follow-ups | Fifty-six questions in three tiers, each with a model answer and interviewer follow-ups |

The same crises, laid out in time:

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

In week 2, Rukmini and Gangadhar plot every known database risk on one chart. The axes are their estimates: how likely each risk is to cause an incident in the next quarter, and how much it would hurt. The top-right corner sets the order of the first three chapters.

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

This is the diagram you draw on the second Monday, once you've traced every connection string.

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

Read it as a list of findings, each one a chapter:

| Finding | Where you can see it | Chapter |
|---|---|---|
| Random GUID clustered key; DTU tier chosen by default and never revisited | The Azure SQL box | [Ch 1](#db-storage-internals) |
| Indexes added one complaint at a time, with the wrong column order and no `INCLUDE` | Inside the Azure SQL box, invisible on the diagram | [Ch 2](#db-indexing) |
| ORM parameters typed as `nvarchar`, statistics updated only by default thresholds | The arrow from the services to Azure SQL | [Ch 3](#db-execution-plans) |
| Inventory reservation and checkout touch the same rows in different orders | Also inside Azure SQL; the warehouse readers hold shared locks | [Ch 4](#db-concurrency) |
| A finance reporting transaction left open for 11 days on the ledger | The arrow from the reports to PostgreSQL | [Ch 5](#db-postgres-mvcc) |
| No connection pooler; every pod opens up to 100 connections of its own | The "up to 100 connections per pod" arrow | [Ch 6](#db-postgres-scale) |
| Twelve containers modelled like tables, partitioned on the merchant | The Cosmos DB box and the client-side join arrow | [Ch 7](#db-cosmos-partitioning), [Ch 8](#db-cosmos-modeling) |
| Schema changes run as plain `ALTER TABLE` in a release window | Not on the diagram at all, which is the point | [Ch 9](#db-schema-migrations) |
| A warehouse on a contract that ends in month 10, fed by a 6-hour full reload | The colocation box and the nightly copy | [Ch 10](#db-cloud-migrations) |

### After: the same four jobs, each on a shape that fits

By month 10, the estate looks like this:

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

The shape of the change, in one table:

| Concern | Before | After | Taught in |
|---|---|---|---|
| Orders clustered key | Random GUID from `NEWID()` | A narrow, ever-increasing `OrderSeq` for the clustered index; the GUID kept as the public reference | [Ch 1](#db-storage-internals), [Ch 2](#db-indexing) |
| Azure SQL tier | DTU Standard S3, chosen by default | vCore Hyperscale from week 2, with named replicas for reporting later | [Ch 1](#db-storage-internals), [Ch 10](#db-cloud-migrations) |
| Order history query | 500,000 key lookups | One seek on a covering index with the right column order | [Ch 2](#db-indexing) |
| Checkout search plan | One cached plan, sniffed for merchant 40017 | Typed parameters, fresh statistics, PSP optimisation at compatibility level 160 or higher, a Query Store hint as the safety net | [Ch 3](#db-execution-plans) |
| Concurrency | Deadlocks every peak; readers block writers on-premises | One lock order, short transactions, RCSI and optimized locking on Azure SQL | [Ch 4](#db-concurrency) |
| Ledger health | 400 GB on disk for 60 GB of data | Long transactions capped, autovacuum tuned per table, bloat back under control | [Ch 5](#db-postgres-mvcc) |
| PostgreSQL connections | Up to 100 per pod, no pooler | Built-in PgBouncer on port 6432 in transaction mode, 15 connections per pod | [Ch 6](#db-postgres-scale) |
| Events table | 2 billion rows, 410 GB, in one heap | Monthly partitions with BRIN on `viewed_at`, 13 months kept, old partitions detached and archived | [Ch 6](#db-postgres-scale) |
| Cosmos DB model | 12 containers, client-side joins, `/merchantId` key | Three containers: `catalog`, `carts` with hierarchical `/tenantId` then `/userId`, and `orders-view` fed by the change feed | [Ch 7](#db-cosmos-partitioning), [Ch 8](#db-cosmos-modeling) |
| Cosmos DB bill | About $25,000 a month | Roughly $7,000 to $9,000 a month, with RU per order tracked as a unit cost (illustrative) | [Ch 7](#db-cosmos-partitioning) |
| Schema changes | `ALTER TABLE` in a release window | Expand, migrate, contract; each step online and reversible | [Ch 9](#db-schema-migrations) |
| Warehouse | On-premises, nightly full reload | Azure SQL Hyperscale, fed continuously, with a rehearsed rollback | [Ch 10](#db-cloud-migrations) |

> **Aha!** Notice what didn't change: the number of engines. ShopScale still runs Azure SQL, PostgreSQL and Cosmos DB. The problems were never "we picked the wrong database". They were "we used the right database the wrong way". That's the most common finding in any database review, and it's cheaper to fix than a re-platform.

### The order model as data

Most of the track's crises live somewhere in this model. Gangadhar keeps it taped to his monitor.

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

Where each entity lives, and why:

| Entity | Store | Table or container | Why this engine |
|---|---|---|---|
| Orders, order lines, inventory | Azure SQL Database | `dbo.Orders`, `dbo.OrderLines`, `dbo.Inventory` | Multi-row ACID transactions at checkout, rich indexing, mature plan tooling |
| Ledger entries | Azure Database for PostgreSQL | `ledger.entries` | Append-heavy double-entry bookkeeping, strong constraints, the team's existing skills |
| Page views and clickstream | Azure Database for PostgreSQL | `events.page_views` | Time-ordered appends that suit partitioning and BRIN |
| Products | Azure Cosmos DB | `catalog` | Flexible attributes per category, global reads, point lookups by id |
| Carts and sessions | Azure Cosmos DB | `carts` | One shopper's data read and written together; hierarchical key `/tenantId` then `/userId` |
| Order history for shoppers | Azure Cosmos DB | `orders-view` | A read-optimised copy built from order events, so the shopper app never queries checkout |
| Historical orders | SQL Server, then Azure SQL Hyperscale | The warehouse schema | Large, mostly read, and on a contract that ends |

> 🔗 **Deep dive:** Why a company ends up with several engines, and how to decide which service owns which data, is covered in [Services Ch 3 · Polyglot persistence: the right store for each job](#services-data/h-polyglot-persistence-the-right-store-for-each-job) and [System Design Ch 5 · Polyglot persistence](#sd-storage-engines/h-5-polyglot-persistence). This track starts after that decision: it makes each engine behave.

### Where the 50 billion rows live

By month 10, the row count across the estate looks roughly like this (illustrative; the order-of-magnitude split is what matters):

```mermaid
pie showData
  title Rows by store at month 10, billions, illustrative
  "Order warehouse history" : 42
  "Azure SQL orders and lines" : 3
  "PostgreSQL events, 13 monthly partitions" : 2
  "Cosmos DB items" : 2
  "PostgreSQL ledger entries" : 1
```

The biggest tables are the least interesting: history and events, appended once and read by time range. They need partitioning, BRIN and cheap storage. The incidents come from the small, hot tables written thousands of times a second. Size tells you where the disk goes; contention tells you where the pages come from.

### One checkout, end to end

Here's what a shopper feels during one checkout in week 1, and which chapter fixes each slow step. Scores run from 1 (painful) to 5 (smooth).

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

The cart steps are Chapters 7 and 8, the address search is Chapter 3, placing the order is Chapters 1 and 4, and the order history is Chapter 2. One shopper, five chapters, and every step a database waiting for something.

## The 5-step loop

Every chapter is taught with the same five steps, in the same order:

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
| **1 · The crisis** | The production database crisis | Why would anyone need this? | A ShopScale incident with timestamps, numbers, wait types and dialogue |
| **2 · Mechanics** | Storage engine and core mechanics | What is the engine actually doing, on disk and in memory? | Analogies first, then pages, B+ trees, the buffer pool, the log, MVCC or RU/s, with diagrams |
| **3 · Boundaries** | Boundaries, trade-offs and anti-patterns | When should I use it, when not, and where does it break? | "When to use it", "When NOT to use it" and "Hard boundaries and costs" |
| **4 · Comparison** | Cross-engine comparison | How do the other two engines solve the same problem? | A table across Azure SQL and SQL Server, PostgreSQL and Cosmos DB, with prose on what transfers and what doesn't |
| **5 · Scripts** | Scripts and Azure tuning | What do I run on Monday? | T-SQL, PL/pgSQL, Cosmos DB JSON models and .NET SDK code, Query Store, DMVs, `EXPLAIN (ANALYZE, BUFFERS)`, `pg_stat_*`, KQL and `az` CLI |

Every chapter then closes with a production checklist, two or three war stories, an interview corner, key takeaways and sources.

Step 4 is where this track differs from most database books. Knowing one engine makes you useful. Knowing why the three differ, such as where each keeps old row versions, makes you the person who gets asked.

You'll meet these callouts throughout:

> 🔗 **Deep dive:** The topic is covered in depth on another track. This track gives a short recap and links to the exact section.

> **Aha!** The moment an idea clicks.

> **Watch out!** A trap that catches experienced teams.

> **Interview tip:** How the topic is asked, and what separates a good answer from a great one.

> **Try this yourself:** A small exercise for your own database, usually a script you can run in ten minutes.

> **Mini-challenge:** A design question, with the answer folded underneath.

> **War story:** A short incident and what it taught.

The ShopScale incidents are illustrative. They're the kinds of failure that happen on real systems, told through one company. The engines, DMVs, catalogue views and Azure services are real. Products move fast, though: SQL Server 2025 is generally available, PostgreSQL 19 was released on 19 November 2026, and several Azure migration tools retired in 2026. Check the current docs before you build.

## The cross-link map

This track has one rule above all others: **go deep on the engine, and link to the theory and the patterns where they already live.** When a chapter touches something another track already teaches, it does three things:

1. It gives a one- or two-sentence recap.
2. It doesn't re-teach the theory.
3. It adds a callout linking to the exact section, like this:

> 🔗 **Deep dive:** CAP stated correctly, and why PACELC is the trade-off you pay on every request, is in [System Design Ch 7 · PACELC: the trade-off you pay every single day](#sd-consistency/h-pacelc-the-trade-off-you-pay-every-single-day).

Here's which tracks feed which parts of this one:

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

The tables below list every topic this track links out to, the exact sections, and what this track centralises instead. If you've read the linked section, skip to the right-hand column in the chapter.

### Storage engine and data-model foundations

| Topic | Where the foundation lives | What this track centralises |
|---|---|---|
| **B-tree vs LSM tree** | [System Design Ch 5 · B-trees: the library card catalogue](#sd-storage-engines/h-7-b-trees-the-library-card-catalogue); [Ch 5 · LSM trees: the notebook and the filing cabinet](#sd-storage-engines/h-8-lsm-trees-the-notebook-and-the-filing-cabinet); [Ch 5 · B-tree vs LSM tree](#sd-storage-engines/h-b-tree-vs-lsm-tree) | The real B+ tree inside SQL Server and PostgreSQL: page headers, slot arrays, leaf chains, splits and fill factor ([Ch 1](#db-storage-internals), [Ch 2](#db-indexing)) |
| **The write-ahead log** | [System Design Ch 5 · Under the hood: the write-ahead log](#sd-storage-engines/h-6-under-the-hood-the-write-ahead-log) | SQL Server's transaction log and virtual log files, PostgreSQL's WAL segments, checkpoints, and why `WRITELOG` waits spike in a flash sale ([Ch 1](#db-storage-internals)) |
| **Indexes as a read-write trade-off** | [System Design Ch 5 · Indexes: the price of fast reads](#sd-storage-engines/h-10-indexes-the-price-of-fast-reads) | Covering, filtered, partial, GIN, BRIN and Cosmos DB indexing policies, with the log and RU cost of each ([Ch 2](#db-indexing), [Ch 6](#db-postgres-scale), [Ch 8](#db-cosmos-modeling)) |
| **MVCC and isolation, briefly** | [System Design Ch 5 · MVCC and isolation levels, briefly](#sd-storage-engines/h-13-mvcc-and-isolation-levels-briefly) | Version stores, tuple headers, xmin and xmax, the xmin horizon, RCSI vs snapshot, SSI ([Ch 4](#db-concurrency), [Ch 5](#db-postgres-mvcc)) |
| **SQL vs NoSQL choice** | [System Design Ch 5 · Which Azure service for which model](#sd-storage-engines/h-which-azure-service-for-which-model); [Services Ch 3 · Polyglot persistence](#services-data/h-polyglot-persistence-the-right-store-for-each-job) | Thinking in partitions and access patterns once you've chosen Cosmos DB ([Ch 7](#db-cosmos-partitioning)) |
| **Latency numbers** | [System Design · Latency numbers every engineer should know](#sd-numbers/h-latency-numbers-every-engineer-should-know) | The database-specific ladder: buffer pool hit, local SSD, remote storage, log flush, synchronous replica, RU throttling ([cheat sheet](#db-cheatsheet)) |

### Consistency, replication and sharding

| Topic | Where the foundation lives | What this track centralises |
|---|---|---|
| **CAP and PACELC** | [System Design Ch 7 · CAP stated correctly](#sd-consistency/h-cap-stated-correctly); [Ch 7 · PACELC](#sd-consistency/h-pacelc-the-trade-off-you-pay-every-single-day) | What each Cosmos DB consistency level costs in RUs and latency for ShopScale's carts ([Ch 8](#db-cosmos-modeling)) |
| **Isolation vs consistency** | [System Design Ch 7 · Isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models) | The isolation level matrix across the three engines, and the anomalies each one allows ([Ch 4](#db-concurrency), [cheat sheet](#db-cheatsheet)) |
| **Cosmos DB's five levels, introduced** | [System Design Ch 7 · Cosmos DB's five consistency levels](#sd-consistency/h-cosmos-db-s-five-consistency-levels); [Ch 7 · Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers) | The Strong vs Session argument over the missing cart update, and how session tokens travel through ShopScale's services ([Ch 8](#db-cosmos-modeling)) |
| **Replication basics** | [System Design Ch 4 · Single-leader replication](#sd-replication-sharding/h-single-leader-replication); [Ch 4 · Replication lag: three anomalies](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) | Hyperscale named replicas, PostgreSQL read replicas and the lag that breaks read-your-writes ([Ch 10](#db-cloud-migrations)) |
| **Shard keys and hot spots** | [System Design Ch 4 · Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key); [Ch 4 · Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem); [Ch 4 · Cosmos DB: logical and physical partitions](#sd-replication-sharding/h-azure-cosmos-db-logical-and-physical-partitions) | Merchant 40017 as the celebrity: hierarchical partition keys, RU per partition, and changing a partition key ([Ch 7](#db-cosmos-partitioning)) |
| **Sharding and the index table pattern** | [Design Patterns Ch 5 · Pattern: Sharding](#dp-sharding-index-static/h-pattern-sharding); [Ch 5 · Pattern: Index Table](#dp-sharding-index-static/h-pattern-index-table) | Elastic clusters on PostgreSQL, and when a second Cosmos DB container is cheaper than a cross-partition query ([Ch 6](#db-postgres-scale), [Ch 8](#db-cosmos-modeling)) |
| **Materialized views and CQRS** | [Design Patterns Ch 4 · Pattern: Materialized View](#dp-cqrs-event-sourcing/h-pattern-materialized-view); [Services Ch 3 · CQRS, explained simply](#services-data/h-cqrs-explained-simply) | The `orders-view` container built from the change feed, and its lag budget ([Ch 8](#db-cosmos-modeling)) |

### Services, messaging and change data capture

| Topic | Where the foundation lives | What this track centralises |
|---|---|---|
| **Database per service** | [Services Ch 3 · Database per service vs schema per service vs shared database](#services-data/h-database-per-service-vs-schema-per-service-vs-shared-database); [Services Ch 3 · Data ownership: the API is the only door](#services-data/h-data-ownership-the-api-is-the-only-door) | Splitting one service's tables out of the checkout database, and moving it to PostgreSQL ([Ch 10](#db-cloud-migrations)) |
| **The transactional outbox** | [Messaging Ch 3 · The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write); [Messaging Ch 3 · Design the outbox table](#messaging-outbox/h-1-design-the-outbox-table) | The outbox table's own index, page-split and cleanup behaviour at 900 orders a second ([Ch 2](#db-indexing), [Ch 9](#db-schema-migrations)) |
| **CDC options on Azure** | [Messaging Ch 3 · Change data capture options on Azure](#messaging-outbox/h-change-data-capture-options-on-azure); [Messaging Ch 3 · Variant B: Debezium, Azure SQL CDC and Event Hubs](#messaging-outbox/h-7-variant-b-debezium-azure-sql-cdc-and-event-hubs) | CDC as the replication backbone for a near-zero-downtime cross-engine move, and how to validate it ([Ch 10](#db-cloud-migrations)) |
| **Cosmos DB change feed as a relay** | [Messaging Ch 3 · Variant A: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay) | Latest version vs all versions and deletes modes, leases, and rebuilding a view ([Ch 8](#db-cosmos-modeling)) |
| **Zero-downtime deployments and the database** | [Services · The database: where zero downtime goes to die](#services-deployments/h-the-database-where-zero-downtime-goes-to-die); [Services interview · Q38 zero-downtime schema change](#services-interview-senior/h-q38-how-do-you-change-a-database-schema-with-zero-downtime) | Online DDL per engine, lock queues, batched backfills on 2 billion rows and EF Core 10 migrations ([Ch 9](#db-schema-migrations)) |
| **A data tier built for peaks** | [Services Ch 11 · Scaling the data tier: where the real limits live](#services-scale/h-scaling-the-data-tier-where-the-real-limits-live); [Services Ch 11 · A data tier built for peaks](#services-scale/h-4-a-data-tier-built-for-peaks) | Black Friday from inside the engine: lock escalation, log rate, connection pools and RU budgets ([Ch 4](#db-concurrency), [Ch 6](#db-postgres-scale), [Ch 7](#db-cosmos-partitioning)) |
| **Pods that exhaust a database** | [Messaging · The 1,000-pod database meltdown](#messaging-dapr-keda/h-the-1-000-pod-database-meltdown); the Kubernetes track's [autoscaling chapter](#k8s-autoscaling) | Connection maths, PgBouncer transaction mode and its limits with prepared statements and session state ([Ch 6](#db-postgres-scale)) |

### Azure infrastructure, security and governance

| Topic | Where the foundation lives | What this track centralises |
|---|---|---|
| **Private endpoints and DNS** | [Azure Infrastructure Ch 4 · The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain); [Ch 4 · Disabling public network access the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) | Connectivity checks during a migration cutover, and what breaks when the DNS answer changes ([Ch 10](#db-cloud-migrations)) |
| **BCDR and geo-replication** | [Azure Infrastructure Ch 7 · Databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first); [Ch 7 · RPO and RTO](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything); [System Design · Azure SQL failover groups](#sd-multi-region/h-azure-sql-failover-groups) | What the log, page servers and replicas do during a failover, and why a rollback plan is a second migration ([Ch 1](#db-storage-internals), [Ch 10](#db-cloud-migrations)) |
| **Data tier decisions for AZ-305** | [AZ-305 cheat sheet · Data](#az-cheatsheet/h-data) | DTU vs vCore, General Purpose vs Business Critical vs Hyperscale vs Managed Instance vs a VM, decided from wait statistics, not the price page ([Ch 1](#db-storage-internals)) |
| **Entra auth and managed identity to SQL** | [Security Ch 4 · Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings); [Security Ch 4 · Azure SQL contained users for each identity](#sec-managed-identity/h-2-azure-sql-contained-users-for-each-identity) | Least-privilege database roles per service, and connection pooling with token-based authentication ([Ch 6](#db-postgres-scale), [Ch 10](#db-cloud-migrations)) |
| **SQL injection** | [Security Ch 7 · Injection: when data becomes code](#sec-owasp-web-api/h-4-injection-when-data-becomes-code) | Why parameterised queries are also a performance feature: plan reuse, and the sniffing that comes with it ([Ch 3](#db-execution-plans)) |
| **Data governance** | [Enterprise Architecture Ch 8 · Data ownership: every dataset needs a name on it](#ea-data-ai/h-data-ownership-every-dataset-needs-a-name-on-it); [EA Ch 8 · Classification and lineage](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree) | Retention, archiving and partition detachment as the mechanism that enforces a retention policy ([Ch 6](#db-postgres-scale)) |
| **Vector search in your database** | [Azure AI Playbook · Vector stores on Azure: which home for your vectors](#azure-semantic-search/h-8-vector-stores-on-azure-which-home-for-your-vectors); [Azure AI Playbook · Giving AI your data (RAG)](#azure-rag-search) | Only the storage cost: what a vector column or vector index does to row size, memory and write cost. Retrieval quality stays in the AI Playbook. |

Some topics live in neighbouring tracks. Dashboards, SLOs and alert design for databases are covered in the [Observability and SRE track](#sre-story); this track gives you the queries, and that one turns them into alerts. Warehouse pipelines and lakehouse design belong to the [Data Engineering track](#de-story). Storing embeddings for retrieval belongs to the [RAG and LLM Applications track](#rag-story).

## Master table of contents

| # | Page | One line |
|---|---|---|
| — | [The ShopScale story and cross-link map](#db-story) | The premise, cast, crisis map, data estate and every link out of this track (you are here) |
| — | [Database internals and latency cheat sheet](#db-cheatsheet) | Latency ladder, size facts, index and join choosers, isolation matrix, vacuum knobs, partition key checklist, consistency table, expand and contract, diagnostics and rules of thumb |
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

And the ten months as a programme plan, the way Prakash presents it to the board:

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
| **An application developer** | This page → [2](#db-indexing) → [3](#db-execution-plans) → [4](#db-concurrency) → [cheat sheet](#db-cheatsheet) → [9](#db-schema-migrations), then [7](#db-cosmos-partitioning) if you use Cosmos DB | Your ORM writes the queries that sniff, scan and deadlock. Start with indexes and plans, because that's where most of your slow pages come from. |
| **A DBA or performance engineer** | [1](#db-storage-internals) → [2](#db-indexing) → [3](#db-execution-plans) → [4](#db-concurrency) → [5](#db-postgres-mvcc) → [6](#db-postgres-scale) → [cheat sheet](#db-cheatsheet) | You need the mechanics first. Chapters 1 and 5 explain every symptom in the later chapters. |
| **An architect** | This page → [1](#db-storage-internals) → [7](#db-cosmos-partitioning) → [8](#db-cosmos-modeling) → [9](#db-schema-migrations) → [10](#db-cloud-migrations) → [Tier 3](#db-interview-tier3) | You pick tiers, keys and migration strategies, the decisions that are expensive to reverse. Read the boundaries sections first in every chapter. |
| **Preparing for an interview** | [Cheat sheet](#db-cheatsheet) → [Tier 1](#db-interview-tier1) → [Tier 2](#db-interview-tier2) → [Tier 3](#db-interview-tier3), dipping into chapters when an answer feels thin | Interviewers probe the pairs people confuse: seek vs scan, clustered vs covering, RCSI vs snapshot, VACUUM vs VACUUM FULL, logical vs physical partition, Strong vs Session. |

> **Interview tip:** Senior interviews rarely ask "what is an index?". They ask "you added an index and something else got slower: why?". The best answers name the mechanism (extra log records, page splits, lock footprint, RU per write) before the fix. Every chapter's boundaries section is written to give you that mechanism.

## Vocabulary

| Term | Plain meaning | Taught in |
|---|---|---|
| **Page** | The unit a database reads and writes: 8 KB in both SQL Server and PostgreSQL | [Ch 1](#db-storage-internals) |
| **B+ tree** | A balanced tree where all rows (or row pointers) live in linked leaf pages, and upper levels only guide the search | [Ch 1](#db-storage-internals) |
| **Clustered index** | In SQL Server, the table itself, stored as a B+ tree in key order | [Ch 2](#db-indexing) |
| **Non-clustered index** | A separate B+ tree of key columns pointing back to the row | [Ch 2](#db-indexing) |
| **Covering index** | An index that holds every column a query needs, so no lookup back to the table is required | [Ch 2](#db-indexing) |
| **Key lookup** | A trip from a non-clustered index back to the clustered index for missing columns; cheap once, ruinous 500,000 times | [Ch 2](#db-indexing) |
| **SARGable** | A predicate the engine can use to seek an index. `YEAR(OrderDate) = 2026` isn't; a date range is. | [Ch 2](#db-indexing) |
| **Page split** | Moving half a full page's rows to a new page to make room for an insert in the middle | [Ch 1](#db-storage-internals), [Ch 2](#db-indexing) |
| **Buffer pool** | SQL Server's cache of data pages in memory. PostgreSQL's equivalent is shared buffers, backed by the OS cache. | [Ch 1](#db-storage-internals), [Ch 5](#db-postgres-mvcc) |
| **Write-ahead log (WAL)** | The log every change is written to before the data page; what makes a commit durable | [Ch 1](#db-storage-internals) |
| **Wait statistics** | What the engine's threads spent their time waiting for: the first thing to read in any slowdown | [Ch 1](#db-storage-internals), [Ch 3](#db-execution-plans) |
| **DTU / vCore** | Azure SQL's two purchasing models: a blended unit, or chosen cores, memory and storage. vCore is the recommended one. | [Ch 1](#db-storage-internals) |
| **Hyperscale** | An Azure SQL tier that separates compute, page servers, the log service and storage | [Ch 1](#db-storage-internals), [Ch 10](#db-cloud-migrations) |
| **Execution plan** | The tree of operators the optimiser chose to run a query | [Ch 3](#db-execution-plans) |
| **Cardinality estimate** | The optimiser's guess at how many rows each operator returns; bad guesses make bad plans | [Ch 3](#db-execution-plans) |
| **Parameter sniffing** | Compiling a plan for the first parameter value seen, then reusing it for everyone | [Ch 3](#db-execution-plans) |
| **PSP optimisation** | Parameter-sensitive plan optimisation: several cached plans for one statement, picked by parameter value; needs compatibility level 160 or higher | [Ch 3](#db-execution-plans) |
| **Query Store** | SQL Server's flight recorder of queries, plans and runtime stats, with plan forcing and hints | [Ch 3](#db-execution-plans) |
| **Isolation level** | How much one transaction can see of another's uncommitted or concurrent work | [Ch 4](#db-concurrency) |
| **RCSI** | Read Committed Snapshot Isolation: readers see the last committed version instead of waiting for locks. On by default in Azure SQL Database. | [Ch 4](#db-concurrency) |
| **Lock escalation** | SQL Server swapping many row or page locks for one table lock to save memory | [Ch 4](#db-concurrency) |
| **Optimized locking** | Transaction ID locking plus lock after qualification; always on in Azure SQL Database | [Ch 4](#db-concurrency) |
| **MVCC** | Multi-version concurrency control: keeping old row versions so readers and writers don't block each other | [Ch 4](#db-concurrency), [Ch 5](#db-postgres-mvcc) |
| **Dead tuple** | A row version no transaction can see any more, waiting for VACUUM | [Ch 5](#db-postgres-mvcc) |
| **VACUUM / autovacuum** | PostgreSQL's cleanup of dead tuples, run by hand or by background workers | [Ch 5](#db-postgres-mvcc) |
| **xmin horizon** | The oldest transaction still running; VACUUM can't remove versions it might need | [Ch 5](#db-postgres-mvcc) |
| **Transaction ID wraparound** | PostgreSQL's 32-bit transaction counter running out; freezing old rows prevents it | [Ch 5](#db-postgres-mvcc) |
| **GIN / GiST / BRIN** | PostgreSQL index types: inverted (JSONB, arrays, text), generalised search trees (ranges, geometry), and block-range summaries (huge time-ordered tables) | [Ch 6](#db-postgres-scale) |
| **Declarative partitioning** | Splitting one PostgreSQL table into child tables by range, list or hash | [Ch 6](#db-postgres-scale) |
| **PgBouncer** | A connection pooler; built into flexible server on port 6432, in transaction mode by default | [Ch 6](#db-postgres-scale) |
| **Request unit (RU)** | Cosmos DB's currency for CPU, memory and IO; a 1 KB point read costs about 1 RU | [Ch 7](#db-cosmos-partitioning) |
| **Logical partition** | All items with one partition key value; up to 20 GB | [Ch 7](#db-cosmos-partitioning) |
| **Physical partition** | The machine-level shard that holds many logical partitions; up to 50 GB and 10,000 RU/s | [Ch 7](#db-cosmos-partitioning) |
| **Hierarchical partition key** | Up to three levels of partition key, such as `/tenantId` then `/userId`, set when the container is created | [Ch 7](#db-cosmos-partitioning) |
| **Change feed** | Cosmos DB's ordered log of changes per partition, in latest version or all versions and deletes mode | [Ch 8](#db-cosmos-modeling) |
| **Consistency level** | Cosmos DB's choice of read guarantee: Strong, Bounded staleness, Session (the default), Consistent prefix or Eventual | [Ch 8](#db-cosmos-modeling) |
| **Expand and contract** | Changing a schema in backwards-compatible steps: add the new, migrate, then remove the old | [Ch 9](#db-schema-migrations) |
| **CDC** | Change data capture: reading committed changes from the log to replicate them elsewhere | [Ch 10](#db-cloud-migrations) |

## A promise before you begin

This track won't tell you to "add an index" and leave it there. It'll show you what the index costs on every insert, what it does to the log, and how to prove it's worth the price.

It also won't pretend ShopScale gets everything right. Some first fixes in this story are wrong, or right for a week and wrong after the next release, and the chapters keep them in. That's what production tuning really looks like: measure, change one thing, measure again.

The goal isn't to memorise DMV names or configuration defaults. It's to look at any slow query and ask, in order: what is it waiting for, where does the data live, what did the engine guess, and who else is touching the same rows?

Back to week 1. A random key, a full log and five questions on a video call. Let's start with where an order actually lives on disk.

**Next:** [Chapter 1 · How databases store data on disk and in memory](#db-storage-internals)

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
