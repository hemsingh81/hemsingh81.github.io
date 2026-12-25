---
title: Ch 11 · SQL or NoSQL, and how to grow a database
track: Why This Service?
date: 2026-12-25
summary: Azure SQL Database, Managed Instance, SQL Server on a VM or PostgreSQL, and when none of them. Indexes with real sums, a slow query repaired step by step, partitioning, read replicas against sharding, shard keys and the move to the cloud.
---

A slow database makes people nervous, and nervous people buy big solutions: NoSQL, sharding, a cache for everything. Often one missing index was the problem. After this page, you can choose the right database, and you can grow it in the right order, from the cheapest step to the most expensive one.

## Learning objectives

After reading this page, you'll be able to:

- Decide between SQL and NoSQL with facts and not with fashion
- Choose between Azure SQL Database, Managed Instance, a VM and PostgreSQL
- Explain indexes, and calculate what one saves
- Repair a slow query in a fixed order
- Say when a read replica helps, and when only sharding does
- Choose a shard key, and name the price of sharding

## In short

**The choice:** start with a SQL database. For a new app on Azure, that is **Azure SQL Database** or **PostgreSQL**. One well-kept database carries most businesses for years.

**Not when:** all requests go by one known key, in very large numbers or in several regions that all write. Then look at [Cosmos DB](#why-cosmos).

Grow in this order: measure, repair the query, add the index, cache, take a bigger server, add read copies, move old data away, split by function. **Sharding comes last.** It means that you spread one table over several databases, and from that day your code must know where each row lives.

## The story

"The seller page needs 19 seconds," says Suresh. "Sellers call us now, because calling is faster."

The page shows one seller's payments for one month. The payment table has 90 million rows.

"Ninety million," says Rohan. "That's too much for one database. We need sharding. Four databases, and we split by seller ID."

Rahul, who looks after the data, has a query plan on the screen. "How many rows does the page need?"

"One seller, one month. Maybe a thousand."

"And how many does the database read to find them?"

Rohan leans closer to the screen, reads the number, and reads it again. "Ninety million?"

"All of them. Every time." Rahul points at one word in the plan: *scan*. "With four databases, we'd still read more than 22 million."

"Still slow," says Rohan. "But with a hundred databases ..."

Kavita has listened from the next desk. "Rohan, suppose I'm your interviewer. You've just told me that your database is too small. How do you know that it isn't only badly asked?"

(Story numbers.)

## What it is

A **relational database** (SQL database) stores rows in tables with fixed columns. It checks rules, joins tables, and changes many rows in one **transaction**: all or nothing. **NoSQL** is a group of databases that give up some of this, usually joins and wide transactions. In return they spread over many servers easily.

Think of a library. The books stand on the shelves in one order, by number. The catalogue tells you where a title stands. Without a catalogue, you walk past every book. That is a table without an index. The comparison stops fitting when somebody adds a book: a library updates one card, but a database updates every index at once, before your insert is finished.

Azure gives you the same SQL Server engine in three ways, and PostgreSQL as a fourth. The questions in this picture go from the hardest demand to the normal case.

```mermaid
flowchart TB
  A["New app or old app?"] -->|"New"| B["Known key, huge peaks or many write regions?"]
  B -->|"Yes"| C["Cosmos DB"]
  B -->|"No"| D["Does the team know SQL Server?"]
  D -->|"Yes"| E["Azure SQL Database"]
  D -->|"No, or we want open source"| F["PostgreSQL flexible server"]
  A -->|"Old, on SQL Server"| G["Needs Agent jobs, linked servers, cross-database queries?"]
  G -->|"No"| E
  G -->|"Yes"| H["SQL Managed Instance"]
  G -->|"Needs the operating system"| I["SQL Server on a VM"]
```

## Words you need

Many of these words sound alike, and interviewers use that.

| Word | Simple meaning |
|---|---|
| Clustered index | The table itself, stored in the order of this key. Only one per table |
| Nonclustered index | A separate, sorted copy of some columns, with a pointer to the row |
| Covering index | An index that holds every column a query needs |
| Scan / seek | Reading everything / going directly to the right place |
| Key lookup | A trip from the index to the table for the missing columns |
| Vertical partitioning | Splitting columns: often-used ones here, big ones there |
| Horizontal partitioning | Splitting rows, for example by month |
| Table partitioning | Horizontal partitioning inside one database |
| Sharding | Horizontal partitioning over several databases |
| Shard key | The column that decides which database holds a row |
| Read replica | A copy that only answers reads, a little behind |
| Cardinality | How many different values a column has |
| Hyperscale | The tier of Azure SQL Database that separates compute and storage |

## The parts and settings

These are the choices for the orders database of Mango Basket.

| Setting | What it does | What I'd choose for Mango Basket and why |
|---|---|---|
| Buying model | DTU (one mixed number) or vCore (cores you can see) | vCore. With DTU you can't see whether CPU or log is full |
| Service tier | General Purpose, Business Critical or Hyperscale | Hyperscale: fast scaling and up to 30 named read replicas |
| Compute | Provisioned, or serverless that follows the load | Provisioned for orders. Serverless in General Purpose for test systems, because it can sleep there |
| Zone redundancy | A second place in the same region | On |
| Failover group | A copy in a second region with one stable address | On for orders |
| Backup | Point in time, plus long-term copies | 35 days back, yearly copies for finance |
| Access | SQL logins or Entra ID | Entra ID only, with managed identity |
| Network | Public or private endpoint | Private endpoint |
| Query Store | Remembers queries, plans and their cost | On, always. It's the first tool on a bad day |
| Automatic tuning | Forces the last good plan, can create indexes | Force the last good plan: yes. Indexes: a person decides |

The three tiers side by side, as of December 2026:

| | General Purpose | Business Critical | Hyperscale |
|---|---|---|---|
| Storage | Remote, about 5 to 10 ms | Local SSD, about 1 to 2 ms | Page servers with a local SSD cache |
| Largest database | 4 TB | 4 TB | 128 TB |
| Read copies | None | One, included | Up to 4 for availability and 30 named ones |
| Backup and restore | Grows with the size | Grows with the size | Snapshots, nearly independent of size |

Microsoft now recommends Hyperscale as the default for new databases. "Business Critical" is chosen for low disk latency, and not because the business says "critical".

## The screens you should know

Look at the page for compute and storage, the Query Performance Insight, the replicas page and the failover group.

<!-- shots:start -->

**Azure SQL.** Basics tab of the Create SQL Database form.

<img src="shots/sql-create.webp" width="746" height="788" loading="lazy" alt="Azure SQL: Basics tab of the Create SQL Database form.">

- **Server**: logical server that holds databases, logins and firewall.
- **Want to use SQL elastic pool?**: databases share capacity to save money.
- **Compute + storage**: choose tier, vCores and size.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/c9d94b3df0f547122ad140ce8567202e6cbf7e44/articles/azure-sql/includes/media/sql-database-create-single-database/new-sql-database-basics.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Azure SQL.** Configure page with service tier and compute tier.

<img src="shots/sql-compute-tier.webp" width="1400" height="993" loading="lazy" alt="Azure SQL: Configure page with service tier and compute tier.">

- **General Purpose**: normal workloads at lower cost.
- **Business Critical**: lowest latency and higher resilience.
- **Hyperscale**: very large databases with scalable storage.
- **Serverless**: compute scales by itself and bills per second.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/c9d94b3df0f547122ad140ce8567202e6cbf7e44/articles/azure-sql/database/media/service-tiers-vcore/configure-sql-database.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Azure SQL.** Failover group with primary and secondary servers.

<img src="shots/sql-failover-group.webp" width="830" height="632" loading="lazy" alt="Azure SQL: Failover group with primary and secondary servers.">

- **READ/WRITE FAILOVER POLICY**: Automatic fails over without a person.
- **Secondary**: copy in another region ready to take over.
- **Failover**: planned switch without data loss.
- **Forced Failover**: switch when primary is gone, may lose data.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/c9d94b3df0f547122ad140ce8567202e6cbf7e44/articles/azure-sql/database/media/failover-group-add-single-database-tutorial/failover-sql-db.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Amazon RDS.** This form makes a managed relational database server.

<img src="shots/aws-rds-create.svg" width="760" height="990" loading="lazy" alt="Amazon RDS: This form makes a managed relational database server.">

- **Multi-AZ deployment**: a standby in another zone takes over.
- **Public access**: choose No so the internet cannot connect.
- **Backup retention period**: how many days you can go back.
- **Enable Encryption**: stored data is protected with a key.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_CreateDBInstance.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

<!-- shots:end -->

## Repair the query first

Back to the seller page. This is the query that needs 19 seconds.

```sql
SELECT PaidAt, Amount, Status
FROM dbo.Payment
WHERE SellerId = @seller
  AND YEAR(PaidAt) = 2026 AND MONTH(PaidAt) = 11;
```

Two things are wrong. No index begins with `SellerId`. And the functions around `PaidAt` hide the column, so an index on the date can't be used for a seek. Here is the repair:

```sql
CREATE INDEX IX_Payment_Seller_PaidAt
ON dbo.Payment (SellerId, PaidAt)
INCLUDE (Amount, Status)
WITH (ONLINE = ON);

SELECT PaidAt, Amount, Status
FROM dbo.Payment
WHERE SellerId = @seller
  AND PaidAt >= '20261101' AND PaidAt < '20261201';
```

### The sum behind it

SQL Server reads in **pages** of 8 KB. Assume 200 bytes a row, so 40 rows fit on a page. Assume 24 months and 4,000 sellers.

| Way | Pages read | Why |
|---|---|---|
| No index: scan | 2,250,000 | 90 million ÷ 40. That's 18 GB |
| Index on seller and date, without the other columns | about 3,800 | About 940 rows, and each one needs a lookup through 4 levels |
| Covering index | under 10 | A few levels down, then about 5 pages with all 940 rows side by side |

If the disk gives 1 GB a second, the scan takes about 18 seconds. The covering index takes some milliseconds. "And we'd have bought four databases for that," says Rohan.

### Which index for which job

This table is worth learning by heart.

| Kind | Take it for | Be careful |
|---|---|---|
| Clustered | The main order of the table, usually the primary key. Short, rising, never changed | A random GUID as key splits pages all day |
| Nonclustered | Searches by other columns, such as email or phone. Some call it a **secondary index** | Each one makes writes slower |
| Covering, with `INCLUDE` | One hot query | Don't include everything. Then it's a second table |
| Filtered | A small part of the rows, for example `WHERE Status = 1` for open orders | The query must have the same filter |
| Columnstore | Totals over millions of rows. It stores by column, in groups of up to 1,048,576 rows | Bad for finding single rows |

**The order of columns matters.** Put the columns with "equals" first, then the one with a range. An index on `(SellerId, PaidAt)` helps for seller, and for seller plus date. It doesn't help much for the date alone, like a phone book that doesn't help you with a first name only.

**Can you have too many?** Yes. SQL Server allows 999 nonclustered indexes on a table, but every insert must write to each of them. With 12 indexes, one order means 13 structures to change, plus more log and more memory. So create indexes for the queries that you have, and delete those that nobody has used for a whole business cycle.

> **Mini-challenge:** the finance dashboard sums `Amount` by city and month over all 90 million rows. Rohan wants a covering index on `(City, PaidAt) INCLUDE (Amount)`. What do you think?

<details><summary>Answer</summary>

It helps a little, because the index is smaller than the table. But the query still reads 90 million entries. For totals over everything, a nonclustered **columnstore** index fits better. It reads only three columns, compressed, and in batches. Microsoft names gains of up to 10 times. Even better for a dashboard: a summary table with one row per city, seller and day. More in [27 situations of the money dashboard](#why-scenarios).

</details>

### The fixed order for a slow query

1. **Find it.** Query Store shows which queries use the most CPU and reads. The slowest one is often not the most expensive one.
2. **Look at the actual plan.** Scan or seek? Lookups? Are estimated and real rows far apart?
3. **Repair the text.** No functions on columns in the filter, only the columns you need, the same data types on both sides.
4. **Add or change one index.** Measure pages before and after.
5. **Update the statistics**, if the estimates are wrong.
6. **Look for waiting.** Low CPU and a slow query often mean a lock: somebody else holds the row.
7. **Ask if the question is needed.** Page the list. Don't run one query for each row of another query.

Deeper: [indexing](#db-indexing) and [reading execution plans](#db-execution-plans).

## Grow in the right order

"The database is the bottleneck. What options do you have?" Go up these steps, and stop when the problem is solved.

| Step | Helps when | What it costs you |
|---|---|---|
| 1. Queries and indexes | Pages read are far more than rows returned | A few days |
| 2. Connections | Many open connections, little work | Pooling, fewer calls, `async` in .NET |
| 3. Cache | The same answer is read again and again, and may be a little old | A new system, stale data. See [Redis](#why-redis) |
| 4. Bigger server | CPU, memory or log is really full | Money, and a short break of connections |
| 5. Read replica | Reads are the problem | Data is a little old there |
| 6. Table partitioning, archive | Old data makes care and deleting slow | Care for the partitions |
| 7. Split by function | Carts disturb orders | No join and no common transaction between them |
| 8. Sharding | **Writes** or size are over the limit of one server | Everything in the next section |

### Partitioning inside one database

**Horizontal:** the payment table gets one partition for each month. A query with a month reads only that part. But the real win is care. Deleting a month of old rows takes seconds with `TRUNCATE TABLE ... WITH (PARTITIONS (1))`, and not hours of `DELETE`.

A table can have up to 15,000 partitions. Take it for tables with a clear time order, from many millions of rows, when you load or delete in blocks. **It doesn't repair a slow query.** A query without the month in its filter must look into every partition, and gets slower.

**Vertical:** the product table has name, price and a 3 KB description, so only two rows fit on a page. The list page needs only name and price. Move the description to its own table with the same key, and many rows fit on a page. (SQL Server stores values over 8 KB outside the row already.)

> **"How do you handle millions or crores of rows?"** 90 million rows are 9 crore. With the right index, one search reads about five pages, in a table of 1 million or 100 million. So the count alone says little. Ask what the queries read, how fast the table grows, and when rows may leave.

### Read replica or sharding?

A **read replica** is a full copy. A **shard** is a part. This picture shows the difference.

```mermaid
flowchart TB
  subgraph R["Read replicas: same data, more readers"]
    W1["All writes"] --> P["Primary<br/>all rows"]
    P --> C1["Replica<br/>all rows"]
    P --> C2["Replica<br/>all rows"]
  end
  subgraph S["Shards: different data, more writers"]
    W2["Writes"] --> K["Shard key<br/>decides the place"]
    K --> S1["Shard 1<br/>rows A"]
    K --> S2["Shard 2<br/>rows B"]
  end
```

**Why is it harder to scale writes?** A read can go to any copy. A write must go to the one place that owns the row, and then every copy must repeat it. Look at the sum. One server does 10,000 units of work a second. In case A, 1,000 are writes. In case B, 6,000 are writes. The chart shows the load on each server when you add replicas.

```mermaid
xychart-beta
  title "Load on each server. Bars: few writes. Line: many writes"
  x-axis ["no replica", "1 replica", "3 replicas", "8 replicas"]
  y-axis "Units a second" 0 --> 10000
  bar [10000, 5500, 3250, 2000]
  line [10000, 8000, 7000, 6444]
```

With few writes, eight replicas bring the load down to a fifth. With many writes, the load stays near 6,000, because every server must repeat all of them. Then only fewer writes, a bigger server or sharding help.

**The trap of replicas:** they are always a little behind. In Azure SQL that's typically from tens of milliseconds to some seconds, without a fixed upper limit. So "I paid, and the page says unpaid" happens. Send reads that follow a write to the primary for some seconds. The connection string decides the way. `ApplicationIntent=ReadOnly` goes to an availability replica, and a named replica has its own server or database name.

### How to choose a shard key

Ask the same questions as for Cosmos DB. Many values? Even load? Is it in almost every query? And does one transaction stay inside one value?

"Mango Basket could shard orders by city," says Rohan. Do the check: 11 values, and one city has 30% of all orders. That server is full while the smallest one sleeps. This overloaded part is called a **hotspot**. `CustomerId` is better: 2 million values, and customers look at their own orders.

There are six common ways to get from the key to the shard:

| Way | Rule | Good | Bad |
|---|---|---|---|
| Range | Customers 1 to 500,000 on shard 1 | Simple, ranges are easy to read | New customers all go to the last shard |
| Hash | Hash of the key, modulo number of shards | Even | Adding a shard moves most rows |
| List | Bank customers here, all others there | Clear | You keep the list by hand |
| Geography | Indian customers in India, European ones in Europe | Near, fits the law | Uneven sizes |
| Directory | A small table says where each key lives | You can move one big customer | The table must always work, so cache it |
| Combined | First region, then hash of customer | Near and even | More parts to understand |

**The sum about hash:** with `hash % 4` and a fifth shard, about 80% of all rows must move, because nearly every remainder changes. So don't do it directly. Make 1,024 small buckets with `hash % 1024`, and keep a table that says which bucket lives on which shard. A fifth shard then takes about 20% of the buckets, and nothing else moves.

### What sharding costs

Sharding solves the write problem. This is the bill:

- A question without the shard key goes to **all** shards. If each of 32 shards is slow in 1% of the cases, about 28% of these questions are slow.
- A transaction over two shards is slow and fragile. Azure SQL has elastic transactions for it, but it's better to design so that you don't need them.
- A total or a sorted list must be put together in your code.
- Each schema change runs on every shard, and one of them fails.
- Unique numbers need a new idea, because each shard counts for itself.
- Moving data between shards, while customers shop, is a project.

> **Mini-challenge:** an online game writes 30,000 scores a second into one Azure SQL table. Reads are few. The team wants to add four read replicas. What do you say?

<details><summary>Answer</summary>

Replicas don't help. Each one must repeat all 30,000 writes. First ask if every score must be a row at once. Collect them and write in batches. Then check the log speed of the tier, because the log is usually full first. If it's still too much, spread the writes: shards by player, or a store that spreads by itself, such as Cosmos DB with the key `playerId`.

</details>

## Summary tables: how small should one row be?

A **summary table** holds totals that were added up in advance, so a report needs few rows. The question to settle is its **grain**: the period or thing that one row stands for. A row for each month is small. But it can't answer "from the 10th to the 24th", because the days are mixed inside it.

The cure is a smaller piece, not giving up. Think of coins: with small ones you can pay any amount. A gym chain could store one row for each branch and **day** (numbers for illustration). Any period is then the sum of some days. A year for one branch is 365 rows, which is quick. For very long periods, add month rows as well, and take only the two ends from the daily rows.

```sql
SELECT BranchId, SUM(Amount) AS Total
FROM DailySales
WHERE BusinessDate >= @From AND BusinessDate < DATEADD(day, 1, @To)
GROUP BY BranchId;
```

Decide what a "day" means. A sale just after midnight in one country is still the day before in UTC. Choose the time zone once, and store the business date with each sale. With date and time values, ask for "before the next day", or you lose most of the last day.

Plan for late entries and refunds: they must change the right day. Each night, compare some daily totals with the raw rows, and alert on any difference.

## Why this one, and not that one

First the four homes for SQL, as of December 2026. Limits change, so check them before you design close to one.

| | Azure SQL Database | SQL Managed Instance | SQL Server on a VM | PostgreSQL flexible server |
|---|---|---|---|---|
| Made for | New apps | Moving old SQL Servers with few changes | Full control, special software | Open source, new or moved apps |
| Largest | 128 TB per database, Hyperscale | 32 TB per instance, next-gen General Purpose | 256 TB per instance | 64 TiB with Premium SSD v2 |
| SQL Agent jobs | No. Elastic jobs | Yes | Yes | No. The `pg_cron` extension |
| Queries over several databases | No, only elastic query (preview) | Yes | Yes | Only through an extension |
| Linked servers, CLR, Service Broker | No | Yes, with limits | Yes | No. Foreign data wrappers for other databases |
| Windows logins | No. Entra ID | Yes, through Entra ID | Yes | No. Entra ID |
| Read copies | Up to 30 named with Hyperscale | One with Business Critical | You build an availability group | Up to 5 for each source |
| Sleeps by itself when idle | Yes, serverless in General Purpose. In Hyperscale it's a preview | No, but General Purpose can stop on a schedule | No, but you can stop it | No, but you can stop it for 7 days |
| Who patches | Microsoft | Microsoft | You, for Windows and SQL Server | Microsoft |
| You pay for | Cores, storage, extra replicas | Cores, reserved storage | VM, disks, licence, **your time** | Cores, disk |

### SQL or NoSQL?

**The choice:** orders, payments, stock and sellers in SQL. Carts are the one candidate for NoSQL.

**The facts that decide:**

- **Rules.** "Never sell the last mango twice" needs a transaction over stock and order. In Cosmos DB, a transaction ends at one key value, 100 operations and 2 MB. Wider ones are only a preview.
- **Questions.** Finance asks something new each week. SQL answers with joins. NoSQL needs a new copy of the data for each kind of question.
- **Size of the need.** 420,000 orders on a festival day are 5 a second on average. Even 50 a second are little.
- **Flexible fields** don't decide. Azure SQL and PostgreSQL both store JSON too.

**An example where I take NoSQL:** 1 million electricity meters, each with one value every 10 seconds, always read by meter. That's 100,000 simple writes a second, no joins, one clear key. This fits Cosmos DB or DynamoDB, or a time-series store.

**What you pay:** with SQL, one server that takes all writes, and one day a hard limit. With NoSQL, the rules move into your code, and that is work for years.

**I'd change my mind when** one server can't take the writes any more after steps 1 to 7. Or when customers on three continents must all write near home.

### Azure SQL Database or Managed Instance?

**The choice:** Azure SQL Database for the shop. Managed Instance for the old finance system.

**The facts that decide:** the finance system has 14 SQL Agent jobs, three databases that join each other, and a linked server. Azure SQL Database has none of the three. On Managed Instance they work. Azure SQL Database starts faster, scales further, and can sleep.

**What you pay:** Managed Instance lives in its own subnet, and changes of size take longer. You pay for the instance at night too, unless you stop it on a schedule. That works only in General Purpose. For Azure SQL Database, you pay with changes in the code.

**I'd change my mind when** the old system has only a few of these things and a developer has two weeks. Then I rewrite the jobs as functions and take Azure SQL Database.

### A managed service or SQL Server on a VM?

**The choice:** managed. Mango Basket has two platform engineers and no night shift.

**The facts that decide:** on a VM, you patch Windows and SQL Server, build the availability group, test the backups and size the disks. In return, you control everything: the version, the operating system, extra software on the same machine.

**I'd change my mind when** a vendor supports its product only on a certain SQL Server version, when we need FILESTREAM or an agent on the machine, or for a quick move before a data centre closes. Then the VM is a stop on the way.

### Azure SQL or PostgreSQL?

**The choice:** Azure SQL, because all 14 developers know T-SQL and the tools. PostgreSQL would also work.

**The facts that decide:**

- PostgreSQL has no licence and runs on every cloud and on a laptop. It has many extensions, for example PostGIS for maps and `pgvector` for AI search.
- Azure SQL has Hyperscale to 128 TB, columnstore, automatic plan correction and serverless with sleep.
- PostgreSQL uses one process for each connection. By default, the server allows at most 5,000, and much fewer on small sizes. Use the built-in PgBouncer, which shares connections. The small Burstable sizes don't have it.

**What you pay:** a move in either direction means new procedures, new tools and new habits.

**I'd change my mind when** the company wants to run on two clouds, or the team comes from the open-source world.

### A bigger server or more servers?

**The choice:** bigger first, because no code changes. Azure SQL Hyperscale goes to 192 cores in one database.

**The facts that decide:** a bigger server helps reads and writes. It has an end, and one failure hits everything. More servers for reads are easy, more servers for writes are sharding.

**I'd change my mind when** the biggest size is in sight at today's growth within a year. Then I start with the split by function now, because it takes months.

### Own sharding, or a database that does it?

**The choice:** if we must shard, then first a service that does it for us.

**The facts that decide:** Azure SQL has the Elastic Database tools: a shard map, a client library and a split-merge tool. But your team runs it. PostgreSQL with **elastic clusters** (the Citus extension) splits tables over nodes and still joins them when they share the key. Cosmos DB hides the shards completely, and gives up joins.

**I'd change my mind when** each customer company needs its own database anyway, for legal reasons. Then one database for each customer in an **elastic pool** is a clean kind of sharding, because no query ever crosses the border.

### Reports on the live database, a read copy, or a warehouse?

**The choice:** small, fresh screens read the orders database. Heavier lists and exports go to a read copy. Finance's history questions go to an analytics store, such as Microsoft Fabric.

**An everyday example:** you can count the coins in the till while you serve. You don't do the year's accounts at the till on a Saturday.

The table puts the three homes side by side.

| | Same database | Read copy | Warehouse or lake |
|---|---|---|---|
| Good for | One order, today's totals | Seller reports, exports | Years of history, many sources |
| How fresh | Now | Usually a little behind | Behind, depends on the feed |
| Load on orders | Full | Very little from the queries | Very little from the queries. The feed costs some |
| You must build | Indexes | A second connection string | A feed, a model, access rules |

**The facts that decide:**

- **Does the report slow down checkout?** Look at the slow queries first. An index or a summary table may be enough.
- **May the number be a little old?** A read copy can lag. So never check stock or a balance on it.
- **Do you have a read copy at all?** In Azure SQL Database, read scale-out comes with Premium, Business Critical and Hyperscale. In Hyperscale you must add a replica. General Purpose has none, so you would need a geo-replica or another tier.
- **Do reports join other sources**, such as payments and delivery data? A read copy holds only its own database. Then you need a warehouse.

With a read copy, the report connects with `ApplicationIntent=ReadOnly`. For Fabric, **mirroring** copies changes from Azure SQL Database all the time, so you don't write the copy job yourself. Watch the source's transaction log, and check the supported tiers.

**What you pay:** each extra copy is one more place to secure, watch and explain. Two screens can show different totals, so write the "as of" time on reports.

**I'd change my mind when** there are only a few reports at night and the database is idle then. In that case I keep one database. I also change it when people want to see sales by the second: then events feed their own totals, as in [the money dashboard](#why-scenarios).

## The same job on AWS

| Azure | AWS twin | Same | Different |
|---|---|---|---|
| Azure SQL Database | RDS for SQL Server | The same engine, managed | No Hyperscale. Closest in idea is Aurora, but Aurora speaks only MySQL and PostgreSQL |
| Hyperscale | Aurora | Storage separate from compute | Aurora: up to 15 replicas, storage up to 256 TiB on newer versions |
| PostgreSQL flexible server | RDS for PostgreSQL | Managed open source | Up to 15 replicas for each source |
| Azure SQL serverless | Aurora Serverless | Follows the load | MySQL and PostgreSQL only |
| Cosmos DB | DynamoDB | Known keys, spreads alone | DynamoDB transactions cross tables |
| Elastic clusters | Aurora PostgreSQL Limitless Database, Aurora DSQL | Writes over several nodes | DSQL is serverless and can write in several regions |

**RDS, Aurora or DynamoDB?** RDS for a normal database with little change, or for SQL Server. Aurora when you want many read copies and fast failover with MySQL or PostgreSQL. DynamoDB for known keys and extreme numbers.

The surprise that interviewers like: in RDS **Multi-AZ with one standby**, the standby doesn't answer reads. It only waits for a failure. For reads you add a read replica or choose a Multi-AZ cluster. High availability and read scaling are two different purchases there.

## Strong, eventual, causal, and CAP

These questions come right after replicas.

- **Strong consistency:** after a write, everybody reads the new value. One primary gives you this.
- **Eventual consistency:** copies may be old for a moment, and catch up. Read replicas work like this.
- **Causal consistency:** what belongs together is seen in order. A customer never sees the seller's answer before the question.
- **CAP:** when the network between copies breaks, a system must choose. It can refuse some requests and stay correct (consistency). Or it can answer everything and accept old values (availability). Without a broken network, you have both. Then the daily choice is another one: fresher data or faster answers.

For a payment, I choose correct over available. For the product list, the other way round. More in [CAP and consistency models](#sd-consistency).

## When it breaks

| Situation | First look | First action | Lasting repair |
|---|---|---|---|
| CPU at 95% since this morning | Query Store, top queries by CPU, compared with yesterday | Force the last good plan, if a plan has changed | Right index, stable query, statistics |
| CPU is low, but everything waits | Blocking sessions | End the blocking session, after asking whose it is | Short transactions, row versioning |
| Memory pressure, many disk reads | Which query reads the most pages | Repair that query. More memory only after that | Covering index, archive |
| "Too many connections" after scaling out | Instances × pool size. 12 instances × 100 = 1,200 | Smaller pool for each instance | PgBouncer or a limit on instances |
| Customers see old data | Lag of the replica | Send reads after a write to the primary | A rule in the data access code |
| One shard is full, three are quiet | Load per key | Move the biggest customers to their own shard | Directory in place of a range |
| Log is full in the sale | Log writes per second | Join small transactions, stop big jobs | Hyperscale, or batch writes |
| The region is down | Failover group | Failover | Practise it twice a year |

## Questions they really ask

### Indexes

**What is an index, in two sentences?**

<details><summary>Answer</summary>

A sorted copy of some columns with a pointer to the row, stored as a tree. The database walks down a few levels and lands on the right page, so it doesn't read the whole table. For 90 million rows that's three to four levels.

</details>

**Primary key, clustered index, secondary index. Is this all the same?**

<details><summary>Answer</summary>

No. The primary key is a rule: unique and never empty. The clustered index is the physical order of the table. SQL Server makes the primary key clustered by default, but you can separate them. Secondary indexes are all the others, for searches by email or phone. In PostgreSQL, tables have no clustered index at all. There, every index points to the row's place.

</details>

**The index exists. Why doesn't the database use it?**

<details><summary>Answer</summary>

Usual reasons: a function on the column. A different data type on the two sides. The filter doesn't include the first column of the index. Old statistics. Or the database is right: if the query wants 40% of all rows, a scan is cheaper than millions of lookups. I look at the actual plan before I say which one it is.

</details>

**Write a covering index for "find a rider's name and city by phone number".**

<details><summary>Answer</summary>

`CREATE UNIQUE INDEX IX_Rider_Phone ON dbo.Rider (Phone) INCLUDE (Name, City);` The phone number is in the key, because we search by it. Name and city are only in the last level, so they don't make the upper levels bigger. The query never touches the table. `UNIQUE` also protects a rule: two riders can't have the same number.

</details>

### Growing

**You must delete three years of old rows from a table with 500 million. How?**

<details><summary>Answer</summary>

Never with one big `DELETE`: it fills the log and blocks everybody. If the table is partitioned by month, I truncate the old partitions, and it takes seconds. If not, I delete in blocks of a few thousand rows with a pause between them. If most rows must go, I copy the rows to keep into a new table and swap the names. Before all that: is there a legal reason to keep an archive?

</details>

**Hyperscale or Business Critical?**

<details><summary>Answer</summary>

Hyperscale for growth: up to 128 TB, quick restore, up to 30 named replicas, each with its own size. Business Critical when single disk reads must take 1 to 2 milliseconds all the time, or for In-Memory OLTP. It keeps three extra copies, so it costs about 2.7 times as much as General Purpose. I decide after measuring where the queries wait.

</details>

**When do you use a cache, and when a better query?**

<details><summary>Answer</summary>

First the query, because a cache hides a bad one and the first request after each expiry is still slow. A cache is right when the query is already good, the same answer is asked many times, and it may be a little old. Product pages: yes. The balance before a payment: no.

</details>

**Are sharding and partitioning the same?**

<details><summary>Answer</summary>

Sharding is one kind of horizontal partitioning: the parts live on different servers. Table partitioning keeps them in one database, so joins and transactions still work, but one server does all the work. So partitioning is for care and big deletes, and sharding is for load that one server can't take.

</details>

**When would you use partitioning?**
<details><summary>Answer</summary>

For a very large table with a clear order in time, when I load or delete whole blocks. For example, payments with one partition for each month, where the oldest month must go.

Deleting a month then takes seconds and not hours. A query with the month in its filter reads only that part. So the partition column must be in most of the queries.

Partitioning doesn't repair a slow query: without the month in the filter, the database looks into every part. An index comes first. If one server can't take the writes any more, I split the data over several servers. That's sharding, or a store such as Cosmos DB, where the key must be in nearly every request.

*Also asked as: "When do you partition a table?"*

</details>

**How do you find the bottleneck of a database?**

<details><summary>Answer</summary>

I look at four resources: CPU, data reads, log writes, and workers or connections. Azure shows each as a percentage. Then the waits: what do sessions wait for, disk, lock or log? Then Query Store for the queries behind it. And I check from outside: does the app call the database 200 times for one page? Then the problem is in the app.

</details>

**SQL vs NoSQL: when do you use each?**
<details><summary>Answer</summary>

SQL when the data has relations, transactions and new questions every week, such as orders and payments. NoSQL when the app reads and writes by one known key, in very large numbers, such as sensor values.

SQL keeps the rules in the database, for example "no order without a customer". And joins answer questions that nobody planned. NoSQL spreads the data over many servers by itself, but my code must keep the rules.

I start with SQL if there's no clear reason against it. Flexible fields alone are no reason, because Azure SQL and PostgreSQL also store JSON. What decides: can I name the key that every request knows? If not, it's SQL.

*Also asked as: "When would you use SQL and when NoSQL?"*

</details>

**Can you give an example where you'd choose NoSQL and not SQL?**
<details><summary>Answer</summary>

Electricity meters: a million of them, and each sends one value every 10 seconds. That's 100,000 small writes a second, always read by the number of the meter.

There are no joins and no transactions over several meters, and each request knows its key. So Cosmos DB or DynamoDB can spread the meters over many servers. One SQL server would have to take all these writes alone.

The bills for the same meters stay in SQL. A bill joins customer, tariff and payment, and it must be right in one transaction. So one system can have both. The limit: a question over all meters, such as the average of a city, needs its own summary.

*Also asked as: "Give me an example for choosing NoSQL over SQL."*

</details>

**A transaction must cover two databases of two services. How?**

<details><summary>Answer</summary>

Not with a distributed lock over both. Each service commits its own data and tells the other one. The message is written in the same transaction as the data, in an outbox table. If a later step fails, a compensating step puts it right: refund, release stock. That's a saga. If two things must always change together, perhaps they belong in one service.

More in [the outbox](#messaging-outbox).

*Also asked as: "How do you handle database transactions in microservices?"*

</details>

### Moving to the cloud

**Move an on-premises SQL Server to Azure. How do you go about it?**

<details><summary>Answer</summary>

1. **Assess:** size, version, features such as Agent jobs, linked servers, cross-database queries, CLR.
2. **Choose the target:** SQL Database if few of these exist, Managed Instance if many do, a VM if the operating system matters.
3. **Measure** today's load, so that the new size isn't a guess.
4. **Copy and keep in step:** Managed Instance link for a Managed Instance, transactional replication for SQL Database. If a weekend of downtime is fine: backup and restore, or an export file (BACPAC) for SQL Database.
5. **Rehearse**, compare row counts and slow queries.
6. **Switch**, with a written way back.

</details>

**How much downtime does it need?**

<details><summary>Answer</summary>

It depends on the method. With export and import: hours, growing with the size. With a method that keeps both sides in step, only the switch counts: stop writing, wait until the last change has arrived, change the connection string. Usually that's minutes. I promise a number only after a rehearsal with the real size.

</details>

**What breaks most often after the move?**

<details><summary>Answer</summary>

Not the data. Chatty apps: 300 small queries for one page were fine in the same building, and now each one travels further. Then missing retries, because a cloud database moves to another machine from time to time. Then Agent jobs, Windows logins and hard-coded server names. So I move the app and the database to the same region together.

</details>

**The team says "we use an ORM, so we don't need to know SQL". Your answer?**

<details><summary>Answer</summary>

Entity Framework writes good SQL for simple cases, and I like it. But somebody must look at what it sends. The classic mistake is one query for the list and one more for each row. I log the SQL in tests, set a limit of queries per page, and use a hand-written query for the few hot ones.

</details>

## Say it in an interview

**1. "Why SQL and not NoSQL for the orders?"**

> "Because of the rules and the questions, not because of habit. One order changes stock, payment and invoice together, and a transaction does that in one step. Finance asks new questions each week, and joins answer them. The load is small: on the busiest day about five orders a second on average, fifty in the worst minutes. So I don't pay the price of NoSQL, where the rules move into my code. I'd look at Cosmos DB for the carts, since each request knows its key and the peak is twenty times the normal hour. And I'd think again if we had to write in three regions at the same time."

**2. "The database is slow. Do we need sharding?"**

> "I'd be surprised. First I look in Query Store for the queries with the most reads. In one example, a query read 2.2 million pages for a thousand rows, and an index brought it to less than ten. After queries and indexes come connections, a cache, a bigger server and read replicas. Replicas help only with reads, since each copy repeats all writes. Sharding is my answer when writes or size are over the limit of the biggest server. Then I choose a key with many values that's in almost every query, and I say the price aloud: no simple joins, no simple transactions, and every change runs on each shard."

**3. "Azure SQL Database or Managed Instance?"**

> "I ask what the old application uses. If it has Agent jobs, linked servers or queries across databases, Managed Instance takes them nearly unchanged, and we move in weeks. For a new application I choose Azure SQL Database. It scales up to 128 terabytes with Hyperscale, it can have many read copies, and test databases can sleep. A VM is my third choice, when a vendor needs a certain version or access to the operating system, because then patching and backups are our job. With two platform engineers, that would worry me. If the old system had just two small jobs, I'd rewrite them and skip Managed Instance."

## Check your understanding

**1. A hospital app from 2012 has 60 Agent jobs and four databases that join each other. It must be in the cloud in three months. Where?**

<details><summary>Answer</summary>

SQL Managed Instance. Jobs and joins across databases work there, and three months aren't enough for a rewrite. The Managed Instance link keeps both sides in step until the switch. Azure SQL Database would need all of it rebuilt. A VM works too, but then the hospital keeps patching.

</details>

**2. A news site: 98% reads, one database, CPU at 90% in the morning. All queries have good indexes. What next?**

<details><summary>Answer</summary>

A cache or CDN first, since everybody reads the same articles. If it's still not enough, read replicas, because with 2% writes they help almost fully. Sharding makes no sense. Articles that are ten seconds old hurt nobody.

</details>

**3. You shard a delivery app by `/deliveryDate`. Why does your colleague shake their head?**

<details><summary>Answer</summary>

All of today's writes go to one shard, so you have many servers and use one. Dates also change when a delivery moves, and then the row must move too. Take the customer or the order as key. Use the date for table partitioning inside each shard, so old months are easy to delete.

</details>

**4. An insert into the order table takes 80 milliseconds. The table has 23 indexes. What do you do?**

<details><summary>Answer</summary>

Find out which indexes are really used, over at least a month, so that the month-end reports are included. Many will be near copies: `(A)`, `(A, B)` and `(A, B, C)`. Keep the widest useful one. Disable the others first, watch, and then drop them. Also look at triggers and the log. Each index less makes every insert cheaper.

</details>

**5. A start-up with three developers asks: Azure SQL, PostgreSQL or Cosmos DB for a new booking app?**

<details><summary>Answer</summary>

One of the two SQL databases, because "no double booking" needs a transaction and a unique rule. Which one? The one they know. If they know neither, look at cost while idle: Azure SQL serverless can sleep in the night. PostgreSQL gives freedom to leave. Cosmos DB solves a problem that they don't have.

</details>

## Key takeaways

- Start with SQL. Go to NoSQL for a **known key and a real number**, not for a feeling.
- Scan or seek decides more than the size of the server: 2,250,000 pages or under 10.
- Index: columns with "equals" first, then the range, then `INCLUDE`. Each index costs writes.
- Read replicas help reads. **Every copy repeats every write.**
- Sharding is step 8. A good key has many values, an even load, and is in almost every query.
- SQL Database for new apps, Managed Instance for old ones, a VM for special cases.

## What next?

- The rival in detail: [Cosmos DB](#why-cosmos).
- Step 3 in detail: [Redis and caching](#why-redis).
- Hard situations with SQL code: [the money dashboard](#why-scenarios).
- For moving large databases with almost no downtime, see [cloud migrations](#db-cloud-migrations).
- For sharding in detail, see [replication, partitioning and sharding](#sd-replication-sharding).

## Sources

Checked in December 2026:

- Microsoft Learn, [What is Azure SQL?](https://learn.microsoft.com/en-us/azure/azure-sql/azure-sql-iaas-vs-paas-what-is-overview?view=azuresql): three ways to run SQL Server, sizes, who patches
- Microsoft Learn, [Features comparison](https://learn.microsoft.com/en-us/azure/azure-sql/database/features-comparison?view=azuresql): Agent, linked servers, CLR, cross-database queries, Windows logins
- Microsoft Learn, [vCore service tiers](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tiers-sql-database-vcore?view=azuresql) and [Hyperscale](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tier-hyperscale?view=azuresql): 4 TB, 128 TB, 192 vCores, latency, replicas, default tier
- Microsoft Learn, [Managed Instance resource limits](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/resource-limits?view=azuresql): 32 TB
- Microsoft Learn, [Read scale-out](https://learn.microsoft.com/en-us/azure/azure-sql/database/read-scale-out?view=azuresql) and [Hyperscale replicas](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tier-hyperscale-replicas?view=azuresql): delay of replicas, ApplicationIntent, named replicas
- Microsoft Learn, [Serverless compute](https://learn.microsoft.com/en-us/azure/azure-sql/database/serverless-tier-overview?view=azuresql) and [stop and start a Managed Instance](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/instance-stop-start-how-to?view=azuresql): automatic pause, preview in Hyperscale, schedule
- Microsoft Learn, [Automatic tuning](https://learn.microsoft.com/en-us/azure/azure-sql/database/automatic-tuning-overview?view=azuresql) and [Query Store](https://learn.microsoft.com/en-us/sql/relational-databases/performance/monitoring-performance-by-using-the-query-store?view=azuresqldb-current): plans and forcing
- Microsoft Learn, [Index design guide](https://learn.microsoft.com/en-us/sql/relational-databases/sql-server-index-design-guide?view=azuresqldb-current) and [columnstore overview](https://learn.microsoft.com/en-us/sql/relational-databases/indexes/columnstore-indexes-overview?view=azuresqldb-current): kinds of index, 1,048,576 rows, up to 10 times
- Microsoft Learn, [Maximum capacity](https://learn.microsoft.com/en-us/sql/sql-server/maximum-capacity-specifications-for-sql-server?view=sql-server-ver17) and [partitioned tables](https://learn.microsoft.com/en-us/sql/relational-databases/partitions/partitioned-tables-and-indexes?view=azuresqldb-current): 999 indexes, 15,000 partitions
- Microsoft Learn, [Scaling out with elastic tools](https://learn.microsoft.com/en-us/azure/azure-sql/database/elastic-scale-introduction?view=azuresql) and [elastic transactions](https://learn.microsoft.com/en-us/azure/azure-sql/database/elastic-transactions-overview?view=azuresql): shard map, split-merge
- Microsoft Learn, [Migrate to Azure SQL Database](https://learn.microsoft.com/en-us/data-migration/sql-server/database/overview) and [to Managed Instance](https://learn.microsoft.com/en-us/data-migration/sql-server/managed-instance/overview): methods and downtime
- Microsoft Learn, PostgreSQL flexible server: [limits](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/concepts-limits), [PgBouncer](https://learn.microsoft.com/en-us/azure/postgresql/connectivity/concepts-pgbouncer), [extensions](https://learn.microsoft.com/en-us/azure/postgresql/extensions/concepts-extensions-versions), [stopping a server](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/how-to-stop-server), [storage](https://learn.microsoft.com/en-us/azure/postgresql/compute-storage/concepts-storage), [read replicas](https://learn.microsoft.com/en-us/azure/postgresql/read-replica/concepts-read-replicas) and [elastic clusters](https://learn.microsoft.com/en-us/azure/postgresql/elastic-clusters/concepts-elastic-clusters): connections, 64 TiB, five replicas, Citus
- AWS, [Aurora replication](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Replication.html), [Aurora limits](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/CHAP_Limits.html) and [Aurora DSQL](https://docs.aws.amazon.com/aurora-dsql/latest/userguide/what-is-aurora-dsql.html): 15 replicas, 256 TiB
- AWS, [RDS limits](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_Limits.html) and [Multi-AZ with one standby](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html): replicas, no reads from the standby
- Microsoft Learn, [Read queries on replicas](https://learn.microsoft.com/en-us/azure/azure-sql/database/read-scale-out?view=azuresql): tiers with a read copy, lag, `ApplicationIntent=ReadOnly`
- Microsoft Learn, [Mirroring Azure SQL Database in Fabric](https://learn.microsoft.com/en-us/fabric/mirroring/azure-sql-database): how the feed works, its effect on the source
