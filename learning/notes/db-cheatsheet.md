---
title: Database internals and latency cheat sheet
track: Databases in Depth
date: 2026-12-02
summary: One page to keep open in design reviews, incidents and interviews. It has database speed figures, page and partition sizes, help to choose indexes and joins, isolation levels on Azure SQL, PostgreSQL and Cosmos DB, vacuum settings, a partition key checklist, consistency levels, expand and contract, a diagnostics list and simple rules.
---

The checkout is slow, and somebody writes "just add an index" in the chat. It sounds good, and everybody is in a hurry. But nobody has looked yet.

This page is for that minute. Here you can check an idea against numbers, limits and choosers before you touch production.

## Learning objectives

After reading this page, you'll be able to:

- Judge whether a query's time is slow for its kind of work
- Recall the key page, extent and partition limits
- Choose an index, join, isolation level or consistency level
- Follow expand and contract for a schema change
- Pick the first diagnostic to run

## In short

ShopScale's engineers keep this page open. The chapters teach. This page helps you **decide**:

- which index and which join;
- which isolation level and which vacuum setting;
- which partition key and which consistency level;
- which DMV (a built-in view of live database data) to run first.

Every section links to the chapter that explains why.

Three things on this page settle most arguments:

1. **The latency (waiting time) ladder.** Memory is about a hundred times faster than local flash (SSD disk). A remote page or a second region is slower again. Most tuning means moving work to a faster step.
2. **The size facts.** 8 KB pages, 64 KB extents, 20 GB logical partitions, 10,000 RU/s per physical partition. Almost every limit you will hit is one of these numbers multiplied.
3. **The rules of thumb.** Forty-two simple sentences that ShopScale now repeats in design reviews.

Numbers marked "illustrative" show only the rough size, to help you think. They are not measurements of your system. Engine defaults are the community or product defaults at the time of writing. Azure managed services can set different values, and limits change. Check the current docs before you size or tune anything.

## How to use this page

| You're asking | Go to |
|---|---|
| "Is 40 ms slow for this query?" | [Latency numbers, order of magnitude](#db-cheatsheet/h-latency-numbers-order-of-magnitude) |
| "How much fits on a page, a partition, an item?" | [Page, extent and partition size facts](#db-cheatsheet/h-page-extent-and-partition-size-facts) |
| "DTU, vCore, Hyperscale, Managed Instance or a VM?" | [Choosing an Azure SQL deployment option](#db-cheatsheet/h-choosing-an-azure-sql-deployment-option) |
| "Which index type fixes this query?" | [Index chooser](#db-cheatsheet/h-index-chooser) |
| "Why did the plan pick a hash join?" | [Join operator chooser](#db-cheatsheet/h-join-operator-chooser) |
| "Can this transaction see that one's changes?" | [Isolation level matrix](#db-cheatsheet/h-isolation-level-matrix-across-the-three-engines) |
| "Why is autovacuum falling behind?" | [PostgreSQL vacuum knobs](#db-cheatsheet/h-postgresql-vacuum-knobs) |
| "Is this a good partition key, and what will it cost?" | [Cosmos DB partition key checklist and RU rules of thumb](#db-cheatsheet/h-cosmos-db-partition-key-checklist-and-ru-rules-of-thumb) |
| "Strong or Session?" | [Consistency level table](#db-cheatsheet/h-consistency-level-table) |
| "How do I rename a column on 2 billion rows?" | [Expand and contract, step by step](#db-cheatsheet/h-expand-and-contract-step-by-step) |
| "Which migration tools still exist?" | [Migration tooling status](#db-cheatsheet/h-migration-tooling-status) |
| "What do I run first in an incident?" | [Diagnostics quick reference](#db-cheatsheet/h-diagnostics-quick-reference) |
| "Give me the one-line answers." | [Rules of thumb](#db-cheatsheet/h-rules-of-thumb) |

## Latency numbers, order of magnitude

Is this wait normal? For example, 100 milliseconds is normal for a trip to another region. For a page that is already in memory, something is wrong.

> [!NOTE]
> The values are illustrative. Your hardware, tier and region will change them.

The System Design track has the general list, from CPU cache to a message across an ocean: [Latency numbers every engineer should know](#sd-numbers/h-latency-numbers-every-engineer-should-know). This one is only for databases. Every value is **illustrative**: it shows the rough size only. Your hardware, tier and region will be different, so measure.

| Operation | Order of magnitude | What it means for a query |
|---|---|---|
| Read a row from a page already in the buffer pool or shared buffers (the database's memory) | Around 1 microsecond or less | The goal for every busy query: the page is in memory and no one holds a lock that blocks it |
| Read one 8 KB page from local NVMe flash | Around 100 microseconds | A cache miss (not in memory) on a tier with local SSD, such as Business Critical or Hyperscale's local cache |
| Read one page from remote network storage | Around 1 to a few milliseconds | A cache miss on a tier with remote storage, such as General Purpose. Fifty misses make a slow page view. |
| Commit: flush the log to local flash | Sub-millisecond to around 1 millisecond | A commit saves a transaction. Flush means write to disk. Every commit waits for this. Many tiny transactions wait many times. |
| Commit: flush the log to remote storage | A few milliseconds | This is why `WRITELOG` waits are the biggest when there are many writes on remote storage |
| Commit with a synchronous replica (a copy that must confirm) in another zone | Add around 1 to 2 milliseconds | The price of zone redundancy and synchronous high availability |
| Network round trip, app to database, same region | Around 0.5 to 2 milliseconds | Why "chatty" ORMs (code libraries that send 40 queries per page) are slow, even when each query is fast |
| Cosmos DB point read of a 1 KB item, same region | Single-digit milliseconds | Microsoft publishes a latency SLA (promise) for point reads and writes. Check the current SLA for exact terms. |
| Round trip to another Azure region | Tens to over a hundred milliseconds | Why Strong consistency across regions, or synchronous geo-replication, makes every write costly |
| A plan that scans 10 million rows instead of seeking 10 | Seconds | Every slow-query crisis in this track is this row, in a different form |

Here is the same list as a picture. Each step down is roughly ten to a thousand times slower:

```mermaid
flowchart TB
  l1["Page in memory<br/>about a microsecond"]
  l2["Local flash read<br/>about 100 microseconds"]
  l3["Remote storage read or log flush<br/>about 1 to a few milliseconds"]
  l4["App to database round trip<br/>about a millisecond"]
  l5["Synchronous replica in another zone<br/>adds 1 to 2 milliseconds"]
  l6["Another region<br/>tens to 100 plus milliseconds"]
  l7["Scan instead of seek<br/>seconds"]
  l1 --> l2 --> l3 --> l4 --> l5 --> l6 --> l7
```

> **Aha!** A scan reads everything. A seek goes straight to the rows. The week 1 flash sale was on steps three and seven at the same time. Random GUID inserts made almost every insert miss the memory and go to remote storage. Every commit waited in line for the log. Rahul's fix moved the busy pages back to step one. With a sequential (always increasing) key, inserts go into the same few pages, and those stay in memory. See [Chapter 1](#db-storage-internals).

## Page, extent and partition size facts

Almost every limit is made from these numbers. For example, eight pages of 8 KB make one extent of 64 KB. Values with an asterisk (*) are not in this track's checked fact list. They are old engine defaults and documented limits, but check the current docs for your version.

### SQL Server and Azure SQL

| Thing | Size or limit | Why it matters |
|---|---|---|
| Page | 8 KB (8,192 bytes, including a 96-byte header)* | The block used for disk IO, caching and page-level locks |
| Maximum in-row data per row | 8,060 bytes* | For wider rows, long columns move to extra "row-overflow" pages. That means extra reads. |
| Extent | 8 pages, 64 KB* | The block used to reserve space. It can be mixed or uniform. |
| Clustered index key | 900 bytes maximum* | Every non-clustered index also stores the clustered key. So a wide key makes every index bigger. |
| Non-clustered index key | 1,700 bytes maximum* | `INCLUDE` columns don't count towards it |
| Lock escalation threshold | About 5,000 locks on one object by one statement* | Past this, many small locks become one table lock. That is why Chapter 4's 5,000-row update locked the whole table. |
| Columnstore rowgroup | Up to 1,048,576 rows*. Bulk loads of 102,400 rows or more go straight to compressed rowgroups*. | Small, steady inserts wait in the delta store (a temporary area), not compressed |
| Hyperscale named replicas | Up to 30 per primary, each with up to 4 HA replicas | Extra copies for reports, so reports don't load the main database |

### PostgreSQL

| Thing | Size or limit | Why it matters |
|---|---|---|
| Block (page) | 8 KB by default, fixed when PostgreSQL is built* | Same size as SQL Server, so the same maths works |
| TOAST threshold | For rows over about 2 KB, large values are compressed or stored elsewhere* | Wide JSONB values need an extra lookup for each row |
| WAL segment | 16 MB by default* | The log file block used for log archiving and replication (copying) |
| Table fill factor | 100 by default*; B-tree indexes 90* | A lower value on often-updated tables leaves free room for HOT updates (updates that don't touch indexes) |
| Transaction IDs | 32-bit, so about 2 billion transactions of room before wraparound (running out)* | Freezing (marking old rows) must keep up. If not, the database protects itself by refusing writes. |
| `max_connections` | 100 in a community build*. On flexible server it depends on the compute size. | Each connection is a separate process with its own memory. Share them with a pool. |

### Cosmos DB

| Thing | Size or limit | Why it matters |
|---|---|---|
| Logical partition | 20 GB of storage, and effectively 10,000 RU/s | All items with one partition key value. It can never grow past this. |
| Physical partition | Up to 50 GB and 10,000 RU/s | Throughput (RU/s) is split evenly across physical partitions |
| Hierarchical partition key | Up to 3 levels, set when you create the container | With `/tenantId` then `/userId`, one tenant (customer) can use many partitions |
| Maximum item size | 2 MB* | Lists that keep growing inside one item will hit this. The RU cost of each write grows long before that. |
| Point read of a 1 KB item | About 1 RU* | The unit that everything else is compared with |
| Autoscale range | Moves between 10% and 100% of the maximum RU/s you set* | You pay for the highest RU/s reached in each hour |

This is where a SQL Server row is stored, from file to row:

```mermaid
flowchart LR
  db["Database"]
  fg["Filegroup"]
  df["Data file"]
  ext["Extent<br/>8 pages, 64 KB"]
  pg["Page<br/>8 KB"]
  hdr["Page header<br/>96 bytes"]
  rows["Rows<br/>up to 8,060 bytes in-row"]
  slots["Slot array<br/>row offsets, end of page"]
  db --> fg --> df --> ext --> pg
  pg --> hdr
  pg --> rows
  pg --> slots
```

This is where a Cosmos DB item is stored, from account to item:

```mermaid
flowchart LR
  acct["Azure Cosmos DB<br/>account"]
  cont["Container<br/>RU/s and partition key"]
  pp1["Physical partition 1<br/>up to 50 GB, 10,000 RU/s"]
  pp2["Physical partition 2<br/>up to 50 GB, 10,000 RU/s"]
  lp1["Logical partition<br/>tenant A, up to 20 GB"]
  lp2["Logical partition<br/>tenant B"]
  lp3["Logical partition<br/>tenant C"]
  item["Item<br/>up to 2 MB"]
  acct --> cont
  cont --> pp1
  cont --> pp2
  pp1 --> lp1
  pp1 --> lp2
  pp2 --> lp3
  lp1 --> item
```

> **Watch out!** RU/s (request units per second) is set per container, but enforced per physical partition. ShopScale's `carts` container had 60,000 RU/s on six physical partitions, so each got 10,000. Merchant 40017's single logical partition was throttled (refused) at 10,000, while the other 50,000 RU/s were not used. That is Vivek's "429s while usage is low" in [Chapter 7](#db-cosmos-partitioning).

## Choosing an Azure SQL deployment option

Microsoft recommends the vCore way of buying over DTU. DTU mixes CPU, memory and IO into one number, so it is hard to see which one you are short of. With vCore you choose:

- the number of cores;
- a service tier: General Purpose, Business Critical or Hyperscale;
- provisioned (fixed size) or serverless (size changes by itself).

You can also use Azure Hybrid Benefit and reservations to pay less. A database that moves to Hyperscale cannot move back to DTU.

| Option | Choose it when | Avoid it when | ShopScale |
|---|---|---|---|
| **DTU (Basic, Standard, Premium)** | Small, steady, simple databases where one mixed number is enough | You need to know if you are short of CPU, memory or log IO | Checkout started here. It hid the log bottleneck (slowest part). |
| **vCore General Purpose** | Most business workloads. Remote storage, fair cost. | You need very fast commits or many random reads | Not chosen for checkout |
| **vCore Business Critical** | Fast IO on local storage, a secondary copy you can read, fast failover (switch to a backup) | Cost matters most and speed does not | Rejected for checkout: scaling and size limits would bring the same decision back |
| **Hyperscale** | Large or fast-growing databases, fast scale-up, named replicas for more read capacity | You need a feature Hyperscale does not support. Check the docs. | Checkout from week 2. The warehouse in months 9 to 10. |
| **Managed Instance** | Whole-server features: SQL Agent, cross-database queries, CLR, near-full SQL Server compatibility | One database that needs no server-level features | Not needed for checkout: no server-level features |
| **SQL Server on an Azure VM** | Full control of the operating system and engine version, unsupported features, special licences | You don't want to patch, back up and run high availability (HA) yourself | Rejected: no reason to manage patching and HA ourselves |

```mermaid
flowchart TB
  q1{"Needs OS access or<br/>an unsupported feature?"}
  vm["SQL Server on a VM"]
  q2{"Needs instance features<br/>such as Agent or cross-db queries?"}
  mi["Azure SQL Managed Instance"]
  q3{"Large, fast-growing or<br/>needs read scale-out?"}
  hs["Azure SQL Database<br/>Hyperscale"]
  q4{"Needs local-SSD latency<br/>and a readable secondary?"}
  bc["Azure SQL Database<br/>Business Critical"]
  gp["Azure SQL Database<br/>General Purpose"]
  q1 -->|"yes"| vm
  q1 -->|"no"| q2
  q2 -->|"yes"| mi
  q2 -->|"no"| q3
  q3 -->|"yes"| hs
  q3 -->|"no"| q4
  q4 -->|"yes"| bc
  q4 -->|"no"| gp
```

Hyperscale in short:

- Compute nodes keep almost no data of their own.
- Page servers send pages when asked and keep them up to date.
- The log service sends log records to secondaries and page servers.
- Azure Storage keeps the long-term copy.

That is why changing compute size is fast, and why a named replica does not copy the data. More detail is in [Chapter 1](#db-storage-internals) and [Chapter 10](#db-cloud-migrations). The AZ-305 view is on the [AZ-305 cheat sheet](#az-cheatsheet/h-data).

## Index chooser

Start from the query, never from the table. First write down:

- the filter (the `WHERE` part);
- the sort order (`ORDER BY`);
- the columns returned.

Then choose the smallest structure that serves all three. You pay for every index on every insert, update and delete: more log records, page splits and locks. For the theory, see [Indexes: the price of fast reads](#sd-storage-engines/h-10-indexes-the-price-of-fast-reads) on the System Design track. For how indexes work, see [Chapter 2](#db-indexing) and [Chapter 6](#db-postgres-scale).

| Query shape | SQL Server and Azure SQL | PostgreSQL | Cosmos DB for NoSQL |
|---|---|---|---|
| Find one row by key | Clustered index on a small, unique, always-increasing key | Primary key B-tree | Point read by `id` and partition key: no query, about 1 RU per KB |
| Range on one column, rows returned in order | Clustered or non-clustered B+ tree on that column | B-tree | Range index (on by default). Filter inside one partition key. |
| Equality on A, range on B | Composite (multi-column) index `(A, B)`: equality columns first, then the range column | Composite B-tree `(A, B)` | Composite index `(A, B)` for `ORDER BY`. Filters use range indexes. |
| A few columns returned, many rows | Non-clustered index with `INCLUDE` for the returned columns (a "covering" index) | B-tree with `INCLUDE`. Then an index-only scan is possible if the visibility map (list of clean pages) is up to date. | Ask only for the fields you need. RU depends on documents read. |
| Queries use only a small, known set of rows | Filtered index (`WHERE Status = 'Pending'`) | Partial index (`WHERE status = 'pending'`) | Instead, remove unused paths from the indexing policy |
| Fields inside JSON | `JSON_VALUE` on a computed column with an index. The native `json` type is GA (generally available), but check the current docs for JSON index support. | GIN on the JSONB column, with `jsonb_path_ops` for "contains" queries | Every path is indexed by default. That is the point, and also the write cost. |
| Huge table, only new rows added, queried by time | Partitioning plus a clustered key on time. Columnstore for analytics. | BRIN (small summary index) on the time column, plus partitioning | Keep time in the item. Use a time-based partition key only if reads are by time block. |
| Analytics over billions of rows | Clustered or non-clustered columnstore (data stored by column) | Partitioning and BRIN. For heavy analytics, use a column store elsewhere. | Analytical store, or export to an analytics engine |
| Vector similarity (finding similar items) | `VECTOR` type is GA. The vector index is in preview in SQL Server 2025, so check the current docs. | `pgvector` with HNSW or IVFFlat (an extension; check it is available) | Vector index with DiskANN (GA) |

```mermaid
flowchart TB
  q1{"Is it one row<br/>by its key?"}
  pk["Point lookup<br/>clustered or primary key"]
  q2{"Huge table, append-only,<br/>filtered by time?"}
  brin["Partition by time<br/>BRIN or a clustered time key"]
  q3{"Filter inside JSON,<br/>arrays or text?"}
  gin["GIN in PostgreSQL<br/>computed column in SQL Server"]
  q4{"Only a small subset<br/>of rows ever queried?"}
  part["Filtered or partial index"]
  q5{"Many rows, few columns<br/>returned?"}
  cov["Covering index<br/>key columns plus INCLUDE"]
  comp["Composite B-tree<br/>equality first, then range"]
  q1 -->|"yes"| pk
  q1 -->|"no"| q2
  q2 -->|"yes"| brin
  q2 -->|"no"| q3
  q3 -->|"yes"| gin
  q3 -->|"no"| q4
  q4 -->|"yes"| part
  q4 -->|"no"| q5
  q5 -->|"yes"| cov
  q5 -->|"no"| comp
```

**Column order in a multi-column index, in one rule:** equality columns first, then the range column, then the sort column. Then `INCLUDE` all other columns the query returns. `(MerchantId, OrderDate)` works well for "merchant 40017's orders this month".

`(OrderDate, MerchantId)` works badly, because the range on the first column stops the seek from using the second.

**SARGability (can the query use the index?), in one rule:** never put the indexed column inside a function or a type conversion. `WHERE YEAR(OrderDate) = 2026` scans. `WHERE OrderDate >= '2026-01-01' AND OrderDate < '2027-01-01'` seeks. Comparing an `nvarchar` parameter with a `varchar` column can do the same harm without showing it. That is Amit's month-2 incident in [Chapter 3](#db-execution-plans).

> **Interview tip:** A common follow-up is: "you added a covering index and reads got 250 times faster, but inserts got 40% slower and the log grew. Why?". First name the cause. Every insert now writes one more B+ tree. That means more log records, more pages in memory, maybe more page splits, and longer locks. Then name the balance. Measure the write cost with the index. Keep only indexes that are worth it in Query Store. Think about a filtered index, fewer `INCLUDE` columns or a separate read model. The full model answer is in [Interview bank · Tier 2](#db-interview-tier2).

## Join operator chooser

"Nobody changed the code, and today the plan has a hash join," Amit says. "Can I force the old one?"

"First compare the guessed rows with the real rows," Rahul says.

The optimiser (the part that plans a query) chooses the join. You choose the indexes and statistics that help it choose well. When a plan surprises you, the join type is usually the first sign of a wrong guess about the number of rows. The full explanation is in [Chapter 3](#db-execution-plans).

| Operator | How it works | Best when | Goes wrong when | Engines |
|---|---|---|---|---|
| **Nested loops** | For each row of the first (outer) input, search the second (inner) input | The outer input is small and the inner has an index on the join key | The outer input is much bigger than expected: 500,000 searches instead of 50 | SQL Server, PostgreSQL |
| **Merge join** | Read two inputs, both sorted on the join key, side by side | Both inputs are already sorted, for example by their clustered indexes | A sort must be added first, and the sort spills to disk | SQL Server, PostgreSQL |
| **Hash join** | Build a lookup table (hash table) from the smaller input, then check the larger one against it | Large, unsorted inputs joined with "equals" | The memory given is too small and it spills to tempdb or disk. Or it is too large and queries wait in line for memory. | SQL Server, PostgreSQL |
| **Adaptive join** | Starts as hash or nested loops, and switches while running, based on the row count | Row counts change a lot with the parameter, in batch mode | Rarely. It reduces guessing errors but does not remove the cause. | SQL Server and Azure SQL |
| **Memoize** | Saves results of the inner side of a nested loop for keys that repeat | Many repeated join keys on the outer side | Too many different keys, so saving does not help | PostgreSQL 14 and later* |
| **JOIN in Cosmos DB** | A join of one item with a list inside that same item | Opening up a list inside an item, such as cart lines | You expect it to join two items or two containers: it can't | Cosmos DB |

```mermaid
flowchart TB
  q1{"Outer input small<br/>and inner indexed?"}
  nl["Nested loops"]
  q2{"Both inputs already<br/>sorted on the key?"}
  mj["Merge join"]
  q3{"Equality join on<br/>large unsorted inputs?"}
  hj["Hash join<br/>check the memory grant"]
  q4{"Row count varies a lot<br/>by parameter?"}
  aj["Adaptive join<br/>or fix the estimate"]
  fix["Fix statistics and indexes<br/>then let the optimiser choose"]
  q1 -->|"yes"| nl
  q1 -->|"no"| q2
  q2 -->|"yes"| mj
  q2 -->|"no"| q3
  q3 -->|"yes"| hj
  q3 -->|"no"| q4
  q4 -->|"yes"| aj
  q4 -->|"no"| fix
```

> **Aha!** Cosmos DB cannot join two items. This is a design choice, not a missing feature. A join across partitions would mean every read asks many machines. Vivek's 12-container model did these joins in the app, with one network call per container. That is where much of the $25,000 went. The fix is to design for reading. Put data that is read together inside one item. Make a second container where a different read needs a different key. See [Chapter 8](#db-cosmos-modeling).

## Isolation level matrix across the three engines

Isolation decides what one transaction can see of another. For example, may a report count an order that is not saved yet? It is not the same as replica consistency (how fresh copies are). The System Design track explains the difference in [Isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models). The full explanation is in [Chapter 4](#db-concurrency) and [Chapter 5](#db-postgres-mvcc).

The errors (anomalies) in the table below mean:

- **Dirty read:** you read data that is not saved yet.
- **Non-repeatable read:** you read a row twice and get different values.
- **Phantom:** you run a query twice and new rows appear.
- **Lost update:** one change silently overwrites another.
- **Write skew:** two transactions each look fine alone, but together break a rule.

**What each level allows** (yes means the error can happen):

| Level | Dirty read | Non-repeatable read | Phantom | Lost update | Write skew |
|---|---|---|---|---|---|
| Read uncommitted | Yes | Yes | Yes | Yes | Yes |
| Read committed, locking | No | Yes | Yes | Yes | Yes |
| Read committed snapshot | No | Yes, between statements | Yes, between statements | Yes, unless you use update locks or row versions | Yes |
| Snapshot | No | No | No | No: the second writer gets an update conflict | Yes |
| Repeatable read | No | No | SQL Server: yes. PostgreSQL: no, it works like a snapshot. | No | Yes |
| Serializable | No | No | No | No | No |

**How each engine does it:**

| Level | SQL Server and Azure SQL | PostgreSQL | Cosmos DB |
|---|---|---|---|
| **Read uncommitted** | Available (`NOLOCK`). Reads unsaved data, and can read rows twice or skip them while pages move. | Accepted, but works the same as Read committed | Not applicable |
| **Read committed** | Default on a SQL Server you install yourself. Uses shared (read) locks, so readers can block writers. | **The default.** Each statement sees the data as it was when the statement started. | Not applicable |
| **Read committed snapshot (RCSI)** | **On by default in Azure SQL Database.** Keeps a row version for each statement. Readers don't block writers. | PostgreSQL's Read committed already works this way | Not applicable |
| **Snapshot** | Keeps one view for the whole transaction. Must be turned on for the database. A conflicting update ends the transaction. | Called Repeatable read in PostgreSQL | Not applicable |
| **Repeatable read** | Read locks are held until the transaction ends | One view for the whole transaction. If another transaction changed the same row, you get a "serialization failure" and must retry. | Not applicable |
| **Serializable** | Locks on key ranges. Correct, but easily causes blocking and deadlocks (two waiting for each other). | Serializable snapshot isolation (SSI): no extra blocking, but some transactions fail and must retry | Not applicable |
| **What you get instead** | Optimized locking is always on in Azure SQL Database. It locks the transaction ID, and locks rows only after they match the filter. That second part needs RCSI. | `SELECT ... FOR UPDATE` and advisory (app-defined) locks when you want control yourself | A single-item write is all-or-nothing (atomic). Transactional batch and stored procedures are ACID inside one logical partition. ETags (version tags) give optimistic concurrency. Nothing works across partitions. |

On Azure, RCSI ended ShopScale's blocking between reads and writes. The on-premises copy still blocked. Here is why:

```mermaid
sequenceDiagram
  autonumber
  participant W as Checkout writer
  participant DB as Orders row 42
  participant R1 as Reader, locking read committed
  participant R2 as Reader, RCSI
  W->>DB: BEGIN, UPDATE row 42, exclusive lock held
  R1->>DB: SELECT row 42
  Note over R1,DB: Needs a shared lock, waits behind the writer
  R2->>DB: SELECT row 42
  DB-->>R2: Last committed version from the version store, no wait
  W->>DB: COMMIT, lock released
  DB-->>R1: Now returns the new version
```

> **Watch out!** RCSI changes how code behaves, not only the speed. Take code that reads a value and then updates based on it, such as "check stock, then reserve". It can read an old value. With locking Read committed, blocking protected that code by accident. With RCSI it needs a clear guard:
>
> - `UPDATE ... WHERE OnHand >= @qty`, or
> - a `rowversion` check, or
> - `UPDLOCK` on the read.
>
> The System Design track shows the safe "subtract only if enough" pattern at [Drop stock: a strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql).

## PostgreSQL vacuum knobs

"Autovacuum was on the whole time," Nisha says. "The question is when it starts."

In PostgreSQL, every `UPDATE` writes a new copy (version) of the row. The old one stays behind as a "dead tuple". `DELETE` also leaves dead tuples.

VACUUM is the cleanup. It marks that space as reusable. It also "freezes" old rows, so transaction IDs can safely start again from the beginning.

Autovacuum runs VACUUM for you when a table passes a limit. The full story, including Nisha's 400 GB ledger, is in [Chapter 5](#db-postgres-mvcc).

**When it starts, in one formula:** autovacuum cleans a table when the number of dead tuples is more than:

`autovacuum_vacuum_threshold + autovacuum_vacuum_scale_factor × number of rows`

The defaults are 50 and 0.2. So a table with 1 billion rows waits for about 200 million dead tuples. That is why big tables need their own settings.

| Knob | Community default* | What it does | Turn it when |
|---|---|---|---|
| `autovacuum` | on | Main on/off switch | Never turn it off. Tune it instead. |
| `autovacuum_max_workers` | 3 | Number of autovacuum workers running at the same time on the server | You have many large, busy tables. Remember all workers share one cost limit. |
| `autovacuum_vacuum_scale_factor` | 0.2 | The percentage part of the start formula | Lower it for each large, busy table, for example to 0.01 |
| `autovacuum_vacuum_insert_threshold` and `..._insert_scale_factor` | 1,000 and 0.2 | Cleans tables that only get inserts, so rows are frozen and visibility maps are set | Tables where rows are only added, such as events, so index-only scans keep working |
| `autovacuum_analyze_scale_factor` | 0.1 | When to refresh statistics | Lower it per table for uneven, fast-growing tables |
| `autovacuum_vacuum_cost_limit` | -1, meaning use `vacuum_cost_limit` (200) | How much disk work a worker does before it pauses | Raise it when vacuum is too slow and the disks have spare capacity |
| `autovacuum_vacuum_cost_delay` | 2 ms | How long a worker pauses after it reaches the cost limit | Lower it to make autovacuum work harder |
| `autovacuum_work_mem` / `maintenance_work_mem` | -1 / 64 MB | Memory to track dead tuples during vacuum | Raise it for large tables, so vacuum reads the indexes fewer times |
| `autovacuum_freeze_max_age` | 200 million | Forces a vacuum (to stop wraparound) when a table's oldest unfrozen transaction is this old | Leave it, unless you understand the trade-off |
| `vacuum_freeze_min_age` / `vacuum_freeze_table_age` | 50 million / 150 million | When rows are frozen, and when a vacuum must read the whole table to freeze | Rarely. Watch `age(datfrozenxid)` instead. |
| `idle_in_transaction_session_timeout` | 0, off | Ends sessions that do nothing inside an open transaction | Set it. This is the cheapest way to protect the xmin horizon (the oldest point cleanup must keep). |
| `hot_standby_feedback` | off | Lets queries on a replica delay vacuum on the primary (main) server | Turn on only if cancelled replica queries hurt more than wasted space (bloat) |

PostgreSQL 18 added more autovacuum settings, such as a top limit on the dead-tuple threshold for very large tables. Defaults on Azure Database for PostgreSQL flexible server can differ from community builds. Check the server parameters page for your server and the docs for your version.

```mermaid
stateDiagram-v2
  [*] --> Live: INSERT
  Live --> Dead: UPDATE or DELETE commits
  Dead --> Dead: An older transaction might still see it
  Dead --> Reusable: VACUUM after the xmin horizon passes
  Reusable --> Live: A new row reuses the space
  Live --> Frozen: VACUUM freezes old visible rows
  Frozen --> Dead: Later UPDATE or DELETE
```

Why one forgotten report transaction made the ledger so large:

```mermaid
flowchart LR
  rpt["Reporting session<br/>idle in transaction for 11 days"]
  hz["xmin horizon<br/>stuck 11 days back"]
  upd["Ledger updates<br/>all day"]
  dead["Dead tuples<br/>newer than the horizon"]
  av["Autovacuum<br/>runs, removes nothing"]
  bloat["Table grows<br/>60 GB live in 400 GB"]
  rpt --> hz
  upd --> dead
  hz -->|"blocks removal"| av
  dead --> av
  av --> bloat
```

**Getting space back:**

The "lock" column shows what gets blocked while the tool runs. `ACCESS EXCLUSIVE` blocks all reads and writes on the table.

| Tool | Lock | Gives space to the OS? | Use it when |
|---|---|---|---|
| `VACUUM` | Doesn't block reads or writes | Only empty pages at the end of the table | Always. It is normal routine. |
| `VACUUM FULL` | `ACCESS EXCLUSIVE` while the whole table is rewritten | Yes | A planned maintenance time, on a table you can lock |
| `pg_repack` extension | Short exclusive locks at the start and end | Yes | You want to rewrite while online and the extension is allowed. Check flexible server's extension list. |
| `REPACK (CONCURRENTLY)` | Rewrites while online. New in PostgreSQL 19. | Yes | When you are on 19. On flexible server, 19 is in preview in some regions, so check the current docs. |

> **Try this yourself:** On any PostgreSQL database, run these two queries:
>
> 1. `SELECT relname, n_live_tup, n_dead_tup, last_autovacuum FROM pg_stat_user_tables ORDER BY n_dead_tup DESC LIMIT 10;`
> 2. `SELECT pid, state, xact_start, now() - xact_start AS age FROM pg_stat_activity WHERE xact_start IS NOT NULL ORDER BY xact_start LIMIT 5;`
>
> Is the oldest transaction hours old? Does the top table have millions of dead tuples? Then you have found Nisha's month 4 problem.

## Cosmos DB partition key checklist and RU rules of thumb

> [!IMPORTANT]
> Changing a partition key later moves your data. Treat it as a migration.

The partition key is the one Cosmos DB decision that tuning cannot fix later. Changing a partition key is now generally available (announced 2 June 2026). But it still moves your data.

It is not a simple setting. For the theory, see [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) and [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem) on the System Design track. The full method is in [Chapter 7](#db-cosmos-partitioning).

### The checklist

Answer every point before you create the container:

1. **List your five most frequent operations**, reads and writes, with their filters. The key should be in the filter of the most important ones.
2. **Most reads are point reads or single-partition queries.** If the busiest query must ask every partition (fan-out), the key is wrong for it.
3. **High cardinality (many different values).** Thousands at least, ideally millions. `/userId` yes; `/country` no.
4. **Storage is spread evenly.** No single value can grow past 20 GB. If one can, add a level with a hierarchical (multi-level) key.
5. **Load is spread evenly.** No single value takes much more than its share of RU/s. Merchant 40017 alone could need more than one physical partition's 10,000 RU/s.
6. **Writes are spread too.** A key based on time, such as today's date, sends every write to one partition.
7. **The transactions you need fit inside one value.** Transactional batch and stored procedures work only inside one logical partition.
8. **Think about hierarchical keys** (up to three levels, set at creation) when one tenant (customer) is too big for one partition. `/tenantId` then `/userId` keeps a tenant's queries focused and still spreads its data.
9. **Second way of reading, second container.** If an important query needs a different key, keep a copy with that key, updated from the change feed (list of changes). Do not fan out.
10. **Test with real uneven data.** Load-test with the real spread, including your largest tenant. Watch normalised RU use for each partition key range.

```mermaid
quadrantChart
  title Partition key candidates for ShopScale carts, illustrative
  x-axis Low cardinality --> High cardinality
  y-axis Uneven load --> Even load
  quadrant-1 Strong candidates
  quadrant-2 Even but too coarse
  quadrant-3 Avoid
  quadrant-4 Many values but skewed
  tenantId then userId: [0.85, 0.85]
  userId: [0.9, 0.75]
  cartId: [0.95, 0.6]
  merchantId: [0.45, 0.15]
  country: [0.1, 0.3]
  createdDate: [0.35, 0.1]
  status: [0.05, 0.2]
```

### RU rules of thumb

| Rule | Detail |
|---|---|
| **A 1 KB point read costs about 1 RU** | A point read is by `id` and partition key. It is the cheapest thing Cosmos DB can do, so design for it. |
| **Writes cost several times a read** | Illustrative: a 1 KB insert with default indexing costs around five times a 1 KB point read. Measure yours from the request charge in the response. |
| **Every indexed path is a write cost** | By default every path is indexed. Remove paths you never filter or sort on to cut write RUs. Vivek's team found that indexing everything doubled write RUs in [Chapter 8](#db-cosmos-modeling). |
| **You pay for what a query reads, not what it returns** | A query that reads 10,000 items to return 10 pays for 10,000. |
| **Queries across partitions pay for each partition** | Each physical partition visited adds cost, even if it returns nothing. |
| **Strong and Bounded staleness reads cost more** | About twice the RUs of the weaker levels, because they read from more copies. Check the consistency docs. |
| **429 means "this partition is over budget"** | 429 is "too many requests". It may not be the whole container. Check normalised RU use by partition key range. The SDK retries after the time the server gives. |
| **Burst capacity helps short peaks** | Generally available for provisioned throughput, not serverless. Not guaranteed, and free. |
| **Priority-based execution protects important traffic** | Generally available. Low-priority requests are refused first. Not supported on serverless. |

Where ShopScale's $25,000 a month went before the redesign (illustrative):

```mermaid
pie showData
  title ShopScale Cosmos DB RU spend by cause, month 6, illustrative per cent
  "Cross-partition queries for lookups by id" : 41
  "Cross-partition cart and session queries" : 22
  "Writes with index-everything policy" : 19
  "Single-partition queries" : 11
  "Point reads" : 7
```

> **Watch out!** "Average RU usage is 18% and we get 429s" is the sign of a hot (overloaded) partition, not of too little throughput. If you raise the container's RU/s, the extra is shared across every physical partition. So you pay for all of them to give the busy one a little more. Before you buy throughput, do one of these: fix the key, split the busy tenant with a hierarchical key, or move it to its own place.

## Consistency level table

Cosmos DB has five consistency levels (how fresh a read must be), from strongest to weakest. Session is the default. For example, a shopper must see their own cart at once, but a review count may be a little old. For the theory, CAP and PACELC, see [Cosmos DB's five consistency levels](#sd-consistency/h-cosmos-db-s-five-consistency-levels) and [PACELC: the trade-off you pay every single day](#sd-consistency/h-pacelc-the-trade-off-you-pay-every-single-day) on the System Design track.

ShopScale's argument about the missing cart update is in [Chapter 8](#db-cosmos-modeling).

| Level | What a read guarantees | Read cost | Write latency across regions | Multi-region writes | Fits |
|---|---|---|---|---|---|
| **Strong** | You always get the latest saved write, everywhere (linearizable) | About twice the weaker levels | Highest: writes wait until other regions have the data | Not available | Rare: for example balances that must never be old in any region. You pay in waiting time. |
| **Bounded staleness** | Reads are behind writes by at most K versions or T time. Order is kept. | About twice the weaker levels | High | Available, with conditions. Check the docs. | A global leaderboard or stock level where "at most 5 seconds old" is a promise |
| **Session** (default) | Inside one session: you see your own writes, you never go back in time, and order is kept | Lower | Low | Available | Carts, profiles, anything a user edits and then reads. ShopScale's choice for `carts`. |
| **Consistent prefix** | Never out of order, but may be behind | Lower | Low | Available | Feeds and timelines, where order matters and a small delay is fine |
| **Eventual** | All copies become the same in the end. Reads may be out of order. | Lowest | Lowest | Available | Counters, likes, analytics views |

```mermaid
flowchart TB
  q1{"Must every reader, in every region,<br/>see the latest write?"}
  strong["Strong<br/>single write region only"]
  q2{"Is a stated staleness limit<br/>acceptable and needed?"}
  bounded["Bounded staleness"]
  q3{"Does a user need to read<br/>their own writes?"}
  session["Session, the default<br/>pass the session token"]
  q4{"Does order matter?"}
  prefix["Consistent prefix"]
  eventual["Eventual"]
  q1 -->|"yes"| strong
  q1 -->|"no"| q2
  q2 -->|"yes"| bounded
  q2 -->|"no"| q3
  q3 -->|"yes"| session
  q3 -->|"no"| q4
  q4 -->|"yes"| prefix
  q4 -->|"no"| eventual
```

> **Aha!** ShopScale's "missing cart update" did not mean they needed Strong. The shopper's second request went to a different pod (app copy). That pod had its own Cosmos DB client and no session token. So it read the Southeast Asia copy before the write to Central India had arrived. The fix was to pass the session token along: in a cookie, and in the `x-shopscale-cosmos-session` header between services. This fixed it at Session cost. The System Design track explains the token method in [Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers).

## Expand and contract, step by step

A schema is the shape of your tables. Never change it in a way that breaks the code that is running now. Instead:

- make every change work with both old and new code (for example, `Price` and `UnitPriceUsd` live side by side for a while);
- release the code change and the schema change separately;
- remove the old shape only when nothing uses it.

Here are the steps for Chapter 9's change. It renames `dbo.OrderLines.Price` (type `money`) to `UnitPriceUsd` (type `decimal(19,4)`) on a table with 2 billion rows. "Rollback" means how to undo a step. The full method for each engine is in [Chapter 9](#db-schema-migrations).

| Step | Schema | Application | Rollback |
|---|---|---|---|
| **1 · Expand** | Add `UnitPriceUsd decimal(19,4)`. It can be empty (nullable). No default that forces the table to be rewritten. | No change | Drop the new column |
| **2 · Dual write** | No change | Writes both columns. Still reads the old one. | Release the previous version |
| **3 · Backfill** | No change | A job converts and copies old values to new in small groups, with a pause between them. It watches log use and replica lag (delay). | Stop the job |
| **4 · Verify** | Add constraints (rules) as "not yet checked", then check them | A comparison query: zero rows where the two columns differ | Fix and run the backfill again |
| **5 · Switch reads** | No change | Reads the new column. Still writes both. | Switch reads back |
| **6 · Stop old writes** | No change | Writes only the new column | Turn dual writes on again |
| **7 · Contract** | Drop the old column, after a waiting time | No change | Restore from backup. So wait long enough to be sure. |

```mermaid
stateDiagram-v2
  [*] --> Expanded: Add new column, nullable
  Expanded --> DualWrite: Deploy code writing both
  DualWrite --> Backfilled: Batched backfill completes
  Backfilled --> Verified: Reconciliation shows zero differences
  Verified --> ReadsSwitched: Deploy code reading new
  ReadsSwitched --> NewOnly: Stop writing old column
  NewOnly --> Contracted: Drop old column after waiting period
  Contracted --> [*]
  ReadsSwitched --> DualWrite: Roll back reads
  DualWrite --> Expanded: Roll back code
```

The same steps as a calendar, roughly how ShopScale ran them in month 8 (illustrative):

```mermaid
gantt
  title Renaming a column on 2 billion rows, illustrative
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section Expand
  Add nullable column :e1, 2026-08-03, 1d
  Deploy dual write :d1, after e1, 2d
  section Migrate
  Batched backfill :b1, after d1, 6d
  Validate constraints and reconcile :e2, after b1, 1d
  Switch reads to new column :d2, after e2, 2d
  section Contract
  Stop writing old column :d3, after d2, 2d
  Waiting period :w1, after d3, 7d
  Drop old column :e3, after w1, 1d
```

**Changing schemas while online (DDL), short notes for each engine** (check the docs for your version and tier). "Metadata-only" means only the table description changes, not the data.

| Engine | Usually online, or metadata-only | Takes a blocking lock or rewrites | The trick |
|---|---|---|---|
| **SQL Server and Azure SQL** | Adding a nullable column. Adding a column with a fixed default (metadata-only on editions that support it). Index builds with `ONLINE = ON`, which can be paused and resumed with `RESUMABLE = ON`. | Changing a column's type or length on a big table. Offline index builds. | Use `WAIT_AT_LOW_PRIORITY`, so the change does not wait behind a long query and block everyone behind it |
| **PostgreSQL** | Adding a column with a fixed (non-volatile) default. `CREATE INDEX CONCURRENTLY`. `ADD CONSTRAINT ... NOT VALID` then `VALIDATE CONSTRAINT`. | `ALTER COLUMN ... TYPE` that rewrites the table. Plain `CREATE INDEX` blocks writes. | Set `lock_timeout` before every DDL, so a waiting `ALTER` gives up quickly and does not make every query wait behind it |
| **Cosmos DB** | Everything: there is no schema | Changing the partition key moves data | Put a version in your documents (`schemaVersion`) and update them with the change feed |

> **Watch out!** EF Core 10 no longer puts all migrations in one transaction. This undoes what EF Core 9 did. It is good for online changes, because long backfills should not be in one transaction. But a failed migration can now leave the change half done. Make each migration safe to run again (idempotent). Run expand, backfill and contract as separate migrations.

## Migration tooling status

The tools for database migration (moving) changed in 2026. Write your runbooks (step-by-step guides) without depending on one tool. The steps are: assess, convert the schema, first data load, CDC or replication, check, switch over, roll back. When you name a tool, say that it may have changed. Full detail is in [Chapter 10](#db-cloud-migrations).

| Tool or path | Status | What to do instead |
|---|---|---|
| Azure Database Migration Service (classic), SQL Server scenarios | Retired on 15 March 2026 | Use the current Azure migration tools for SQL targets. Check the current docs. |
| Azure Data Studio and its Azure SQL migration extension | Retired on 28 February 2026 | Microsoft suggests the MSSQL extension for VS Code |
| SQL Server to PostgreSQL | No confirmed conversion tool from Microsoft | Use other companies' tools or do it by hand. Check the current docs. |
| Change data capture | Built into the engines: SQL Server CDC and change tracking, PostgreSQL logical replication, the Cosmos DB change feed | The base for copying changes in any move with almost no downtime. See [Messaging · CDC options on Azure](#messaging-outbox/h-change-data-capture-options-on-azure). |

## Diagnostics quick reference

Find the wait (what the database is waiting for) before you change anything. ShopScale's runbooks use this order:

```mermaid
flowchart TB
  start["Something is slow"]
  q1{"Which engine?"}
  sqlw["Azure SQL<br/>top waits and resource stats"]
  pgw["PostgreSQL<br/>pg_stat_activity wait events"]
  cosw["Cosmos DB<br/>429s and normalised RU by range"]
  sqlq["Query Store<br/>regressed plans and top CPU"]
  pgq["pg_stat_statements<br/>then EXPLAIN ANALYZE BUFFERS"]
  cosq["Diagnostic logs<br/>RU by partition key and query"]
  fix["Change one thing<br/>measure again"]
  start --> q1
  q1 -->|"SQL Server"| sqlw
  q1 -->|"PostgreSQL"| pgw
  q1 -->|"Cosmos DB"| cosw
  sqlw --> sqlq
  pgw --> pgq
  cosw --> cosq
  sqlq --> fix
  pgq --> fix
  cosq --> fix
```

### SQL Server and Azure SQL: DMVs and Query Store

| Question | Look at |
|---|---|
| What is running and waiting now? | `sys.dm_exec_requests` with `sys.dm_exec_sql_text`; `sys.dm_os_waiting_tasks` |
| Who is blocking whom? | `blocking_session_id` in `sys.dm_exec_requests`; `sys.dm_tran_locks` |
| What has the database waited on? | `sys.dm_db_wait_stats` in Azure SQL Database; `sys.dm_os_wait_stats` on SQL Server |
| Are we out of CPU, data IO or log IO? | `sys.dm_db_resource_stats` (recent, detailed) in Azure SQL Database |
| Which queries cost the most, and did a plan get worse? | Query Store: `sys.query_store_query`, `sys.query_store_plan`, `sys.query_store_runtime_stats`; the Regressed Queries report |
| Is automatic plan correction on? | `sys.database_automatic_tuning_options`; Azure defaults to `FORCE_LAST_GOOD_PLAN = ON` |
| Are indexes used, or only updated? | `sys.dm_db_index_usage_stats`: seeks, scans and lookups vs updates |
| Which indexes does the optimiser think are missing? | `sys.dm_db_missing_index_details` (only a hint, never an order) |
| How old are the statistics? | `sys.dm_db_stats_properties`: last updated, modification counter |
| Are RCSI and optimized locking on? | `sys.databases`: `is_read_committed_snapshot_on`, `is_optimized_locking_on` |

```sql
-- Top waits since the last reset, Azure SQL Database
SELECT TOP (10) wait_type, waiting_tasks_count,
       wait_time_ms / 1000.0 AS wait_s
FROM sys.dm_db_wait_stats
WHERE wait_type NOT LIKE 'SLEEP%'
ORDER BY wait_time_ms DESC;
```

### Wait types and what they usually mean

"It says `LCK`. Which index do I need?" Amit asks.

"None," Rahul says. "Somebody is in front of you. Find the first session in the queue."

| Wait | Usually means | First thing to check |
|---|---|---|
| `PAGEIOLATCH_SH` / `_EX` | Reading pages from storage into memory | Scans that should be seeks. Memory size. Storage tier. |
| `WRITELOG` | Waiting for the log to be written at commit | Many tiny transactions. Page splits from random keys. Log IO limits of the tier. |
| `LOG_RATE_GOVERNOR` | Azure SQL is limiting how fast you can write the log on this tier | Group size of loads and backfills. The tier's log speed. |
| `LCK_M_*` | Waiting for a lock | The first session in the blocking queue, usually a long transaction |
| `PAGELATCH_EX` | Many threads want the same page in memory | Inserts all going to the last page with a sequential key. tempdb space allocation. |
| `CXPACKET` / `CXCONSUMER` | One query running on many threads, often unevenly | A wrong estimate. Cost threshold and max degree of parallelism. |
| `SOS_SCHEDULER_YIELD` | Work that needs a lot of CPU | Costly plans, scans, hidden type conversions |
| `RESOURCE_SEMAPHORE` | Waiting to get memory for a query | Hash joins and sorts that ask for too much |

### PostgreSQL: pg_stat views

| Question | Look at |
|---|---|
| What is running, idle in a transaction, or waiting? | `pg_stat_activity`: `state`, `wait_event_type`, `wait_event`, `xact_start` |
| Who blocks whom? | `pg_blocking_pids(pid)` with `pg_locks` |
| Which statements cost the most? | `pg_stat_statements` (turn on the extension): total and average time, calls, shared blocks hit and read |
| Why is this one query slow? | `EXPLAIN (ANALYZE, BUFFERS)`: guessed vs real rows, buffers found in memory vs read from disk |
| Dead tuples and vacuum history | `pg_stat_user_tables`: `n_live_tup`, `n_dead_tup`, `last_autovacuum`, `autovacuum_count` |
| How close are we to wraparound? | `age(datfrozenxid)` from `pg_database`; `age(relfrozenxid)` for each table |
| Replication delay, and slots that keep WAL | `pg_stat_replication`; `pg_replication_slots` |
| Connections and pooling | Count `pg_stat_activity` rows by state. PgBouncer's `SHOW POOLS` on port 6432. |

```sql
-- How close is each database to transaction ID wraparound?
SELECT datname, age(datfrozenxid) AS xid_age,
       round(100.0 * age(datfrozenxid) / 2000000000, 1) AS pct_of_limit
FROM pg_database
ORDER BY xid_age DESC;
```

Common `wait_event` values:

- `Lock`: waiting for a row or table lock.
- `LWLock`: waiting inside the engine.
- `IO` with `DataFileRead`: reading pages from storage.
- `WALWrite` and `WALSync`: writing the log at commit.
- `Client` with `ClientRead` on a session that is `idle in transaction`: an xmin horizon problem is about to happen.

### Cosmos DB: metrics and diagnostic logs

| Question | Look at |
|---|---|
| Are requests being refused, and where? | Metric: Total Requests split by status code, filtered to 429 |
| Which partition is hot (overloaded)? | Metric: Normalized RU Consumption, split by partition key range ID |
| What does each operation cost? | The request charge on every SDK response; `CDBDataPlaneRequests` in Log Analytics |
| Which logical partition keys use the most RU? | `CDBPartitionKeyRUConsumption` |
| Which queries cost a lot? | `CDBQueryRuntimeStatistics` with the request charge from `CDBDataPlaneRequests` |
| Why was one request slow? | The SDK's diagnostics text on the response: retries, regions contacted, time for each step |

```kusto
// Top partition keys by RU in the last hour (shape only, check the current docs for column names)
CDBPartitionKeyRUConsumption
| where TimeGenerated > ago(1h)
| summarize TotalRU = sum(RequestCharge) by PartitionKey, CollectionName
| top 10 by TotalRU desc
```

```csharp
// Log the request charge and diagnostics for slow or expensive calls
ItemResponse<Cart> response = await container.ReadItemAsync<Cart>(
    cartId, new PartitionKeyBuilder().Add(tenantId).Add(userId).Build());
if (response.RequestCharge > 10 || response.Diagnostics.GetClientElapsedTime() > TimeSpan.FromMilliseconds(50))
{
    logger.LogWarning("Cart read cost {RU} RU: {Diag}", response.RequestCharge, response.Diagnostics.ToString());
}
```

These queries are the starting point. The [Observability and SRE track](#sre-story) shows how to turn them into dashboards, SLOs (service targets) and alerts.

## Rules of thumb

Read one group before your next design review, not all of them.

**Storage and memory**

1. Every database is a memory cache of pages with a log. Know which pages are busy and how fast the log can be written.
2. Low CPU and slow responses means the database is waiting. Read the waits before you touch anything.
3. Cluster on a small, unique, always-increasing key. A random GUID as the clustered key makes every insert write to a random place.
4. If apps need GUIDs, keep them as a unique non-clustered key, or use a time-ordered UUID such as PostgreSQL 18's `uuidv7()`.
5. Every non-clustered index in SQL Server also stores the clustered key. A wide clustered key makes every index bigger.
6. Choose the Azure SQL tier from wait statistics, not from the price page. vCore is the recommended model. DTU hides which resource you are short of.
7. A bigger size is a good first response to an incident, and a bad final answer.

**Indexes and plans**

8. Start from the query: filter, sort, returned columns. Then index.
9. Equality columns first, then the range column, then `INCLUDE` the rest.
10. Never put an indexed column inside a function or a type conversion. Use the same types for parameters and columns.
11. A key lookup is cheap once and very costly 500,000 times. Make the index cover the busy queries.
12. Every index makes writes cost more. Measure inserts and log growth before and after. Drop indexes that no query seeks.
13. The missing-index DMV gives ideas. It is not a to-do list.
14. Read plans from right to left. Compare guessed rows with real rows. A big gap is the bug.
15. A surprising join type usually means a wrong estimate. Fix statistics before you add hints.
16. Parameter sniffing is the price of reusing plans, not a bug. Do not recompile busy queries. Fix it with these, in this order of preference:
    - PSP optimisation;
    - typed parameters;
    - better indexes;
    - a Query Store hint.
17. Keep Query Store and automatic plan correction on. It records what happened, like a flight recorder.

**Concurrency**

18. Keep transactions short. Inside a transaction: nothing slow, no network calls, no waiting for a user.
19. Use tables and rows in the same order everywhere. Most deadlocks happen because two pieces of code use a different order.
20. Keep big updates in groups below the lock escalation limit, about 5,000 rows per statement.
21. RCSI stops reads and writes blocking each other, not writes blocking writes. Protect "read then write" code yourself.
22. Retry deadlock victims (the cancelled transaction) and serialization failures. These are normal, not an outage.
23. Never use `NOLOCK` to fix blocking. It returns wrong answers without any warning.

**PostgreSQL**

24. One session left idle inside a transaction can bloat every busy table. Set `idle_in_transaction_session_timeout`.
25. Tune autovacuum for each big, busy table. The default 20% scale factor is far too slow for a billion rows.
26. Watch `age(datfrozenxid)` the way you watch disk space. You can prevent wraparound, and if you don't it is a disaster.
27. `VACUUM FULL` locks the table. Prefer a rewrite while online, or stop bloat before it starts.
28. Pool (share) connections. Each PostgreSQL connection is a process. Use PgBouncer on port 6432 in transaction mode, and know which session settings that breaks.
29. Huge tables in time order: partition by time, use BRIN on time, then remove and archive old partitions.
30. JSONB filters need GIN, and only on the columns you really filter.

**Cosmos DB**

31. Design for point reads. Everything else costs more.
32. Start choosing the partition key from your most frequent operations. Then check that values are many and evenly used.
33. 429s with low total usage means a hot partition. Fix the key before you buy RU/s.
34. Design for reading: store together what is read together. Keep a second container for a second way of reading.
35. Remove paths you never filter or sort on from the indexing policy.
36. Session is the right default. Pass the session token between services before you think about Strong.
37. Show RU per order on a dashboard. Cost per order is what the finance team understands.

**Migrations**

38. Expand, migrate, contract. Never break the code that is running.
39. Set a lock timeout before every DDL statement in production.
40. Copy old data in small groups. Watch the log speed and replica lag, not only the time.
41. A migration with no practised way back (rollback) is not a plan. It is a hope.
42. Check the result with row counts and checksums (number fingerprints) for each partition or range, not by saying "it looks right".

## Next steps

- [The ShopScale story and cross-link map](#db-story)
- [Chapter 1 · How databases store data on disk and in memory](#db-storage-internals)
- [Interview bank · Tier 1, indexing, plans, isolation and NoSQL basics](#db-interview-tier1)

## Sources

- Microsoft Learn: SQL Server pages and extents architecture guide, and the index architecture and design guide (learn.microsoft.com/sql/relational-databases).
- Microsoft Learn: Azure SQL Database purchasing models, service tiers, Hyperscale architecture and named replicas (learn.microsoft.com/azure/azure-sql/database).
- Microsoft Learn: Transaction locking and row versioning guide, and optimized locking (learn.microsoft.com/sql/relational-databases).
- Microsoft Learn: Parameter-sensitive plan optimisation, Query Store hints and automatic tuning (learn.microsoft.com/sql/relational-databases/performance).
- Microsoft Learn: Dynamic management views, including `sys.dm_db_wait_stats` and `sys.dm_db_resource_stats` (learn.microsoft.com/sql/relational-databases/system-dynamic-management-views).
- PostgreSQL documentation: Concurrency control, routine vacuuming, automatic vacuuming parameters, index types, table partitioning and the cumulative statistics system (postgresql.org/docs/current).
- PostgreSQL 18 and 19 release announcements (postgresql.org/about/news).
- Microsoft Learn: Azure Database for PostgreSQL flexible server, server parameters, built-in PgBouncer and supported versions (learn.microsoft.com/azure/postgresql).
- Microsoft Learn: Azure Cosmos DB partitioning overview, request units, indexing policies, consistency levels and diagnostic logs (learn.microsoft.com/azure/cosmos-db).
- Azure Cosmos DB blog: change partition keys GA, all versions and deletes change feed GA, and priority-based execution GA (devblogs.microsoft.com/cosmosdb).
- Microsoft Learn: Database Migration Service (classic) retirement, Azure Data Studio retirement, and EF Core 10 what's new (learn.microsoft.com).
- Alex Petrov, *Database Internals* (O'Reilly, 2019).
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017).
- Markus Winand, *Use The Index, Luke* (use-the-index-luke.com).
- Brent Ozar and Erik Darling, blog posts on wait statistics, parameter sniffing and indexing (brentozar.com, erikdarling.com), in general terms.
