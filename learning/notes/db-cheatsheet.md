---
title: Database internals and latency cheat sheet
track: Databases in Depth
date: 2026-12-02
summary: One page to keep open in design reviews, incidents and interviews, with a database latency ladder, page and partition size facts, index and join choosers, an isolation matrix across Azure SQL, PostgreSQL and Cosmos DB, vacuum knobs, a partition key checklist, consistency levels, expand and contract, a diagnostics quick reference and rules of thumb.
---

## In short

This is the page ShopScale's engineers keep pinned. It doesn't teach. The chapters do that. It **decides**: which index, which join, which isolation level, which vacuum setting, which partition key, which consistency level, which DMV to run first. Every section links to the chapter that explains why.

Three things on this page settle most arguments:

1. **The latency ladder.** Memory is about a thousand times faster than local flash, and a remote page or a second region is slower again. Most tuning is moving work one rung up.
2. **The size facts.** 8 KB pages, 64 KB extents, 20 GB logical partitions, 10,000 RU/s per physical partition. Nearly every limit you'll hit is one of these numbers multiplied.
3. **The rules of thumb.** Forty sentences ShopScale's design reviews now quote back at each other.

Numbers marked "illustrative" are orders of magnitude for reasoning, not measurements of your system. Engine defaults are community or product defaults at the time of writing; Azure managed services can set different values, and limits move. Check the current docs before you size or tune anything.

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
| "Give me the one-liners." | [Rules of thumb](#db-cheatsheet/h-rules-of-thumb) |

## Latency numbers, order of magnitude

The general ladder, from CPU cache to a packet across an ocean, is on the System Design track: [Latency numbers every engineer should know](#sd-numbers/h-latency-numbers-every-engineer-should-know). This is the database-specific version. Every value is **illustrative**, an order of magnitude to reason with. Your hardware, tier and region will differ, so measure.

| Operation | Order of magnitude | What it means for a query |
|---|---|---|
| Read a row from a page already in the buffer pool or shared buffers | Around 1 microsecond or less | The goal for every hot query: the page is in memory and nobody holds a conflicting lock |
| Read one 8 KB page from local NVMe flash | Around 100 microseconds | A cache miss on a tier with local SSD, such as Business Critical or Hyperscale's local cache |
| Read one page from remote network storage | Around 1 to a few milliseconds | A cache miss on a tier with remote storage, such as General Purpose. Fifty misses is a slow page view. |
| Commit: flush the log to local flash | Sub-millisecond to around 1 millisecond | Every commit waits for this. Many tiny transactions multiply it. |
| Commit: flush the log to remote storage | A few milliseconds | Why `WRITELOG` waits dominate a write-heavy burst on remote storage |
| Commit with a synchronous replica in another zone | Add around 1 to 2 milliseconds | The price of zone redundancy and synchronous high availability |
| Network round trip, app to database, same region | Around 0.5 to 2 milliseconds | Why chatty ORMs with 40 queries per page are slow even when each query is fast |
| Cosmos DB point read of a 1 KB item, same region | Single-digit milliseconds | Microsoft publishes a latency SLA for point reads and writes; check the current SLA for exact terms |
| Round trip to another Azure region | Tens to over a hundred milliseconds | Why Strong consistency across regions, or synchronous geo-replication, is expensive on every write |
| A plan that scans 10 million rows instead of seeking 10 | Seconds | Every slow-query crisis in this track is this row, wearing a different costume |

The same ladder as a picture. Each step down is roughly ten to a thousand times slower:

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

> **Aha!** The week 1 flash sale lived on rungs three and seven at once. Random GUID inserts turned every insert into a probable cache miss on remote storage, and every commit queued for the log. Gangadhar's fix moved the hot pages back to rung one: a sequential key keeps inserting into the same few pages, which stay in memory. See [Chapter 1](#db-storage-internals).

## Page, extent and partition size facts

The numbers every limit is made from. Values marked with an asterisk aren't in this track's verified fact sheet: they're long-standing engine defaults and documented limits, but check the current docs for your version.

### SQL Server and Azure SQL

| Thing | Size or limit | Why it matters |
|---|---|---|
| Page | 8 KB (8,192 bytes, including a 96-byte header)* | The unit of IO, caching and locking at page level |
| Maximum in-row data per row | 8,060 bytes* | Wider rows push variable-length columns to row-overflow pages: extra reads |
| Extent | 8 pages, 64 KB* | The unit of allocation; mixed and uniform extents |
| Clustered index key | 900 bytes maximum* | Every non-clustered index carries the clustered key, so a wide key widens every index |
| Non-clustered index key | 1,700 bytes maximum* | `INCLUDE` columns don't count towards it |
| Lock escalation threshold | About 5,000 locks on one object by one statement* | Why Chapter 4's 5,000-row update took a table lock |
| Columnstore rowgroup | Up to 1,048,576 rows*; bulk loads of 102,400 rows or more go straight to compressed rowgroups* | Small trickle inserts sit in the delta store, uncompressed |
| Hyperscale named replicas | Up to 30 per primary, each with up to 4 HA replicas | Read scale-out for reporting without touching the primary |

### PostgreSQL

| Thing | Size or limit | Why it matters |
|---|---|---|
| Block (page) | 8 KB by default, fixed when PostgreSQL is built* | Same unit as SQL Server, so the same arithmetic works |
| TOAST threshold | Rows over about 2 KB have large values compressed or moved out of line* | Wide JSONB values cost an extra lookup per row |
| WAL segment | 16 MB by default* | The unit of WAL archiving and replication |
| Table fill factor | 100 by default*; B-tree indexes 90* | Lowering it on update-heavy tables leaves room for HOT updates |
| Transaction IDs | 32-bit, so about 2 billion transactions of headroom before wraparound* | Freezing must keep up, or the database protects itself by refusing writes |
| `max_connections` | 100 in a community build*; on flexible server it depends on the compute size | Each connection is a process with its own memory; pool them |

### Cosmos DB

| Thing | Size or limit | Why it matters |
|---|---|---|
| Logical partition | 20 GB of storage, and effectively 10,000 RU/s | One partition key value can never outgrow this |
| Physical partition | Up to 50 GB and 10,000 RU/s | Throughput is split evenly across physical partitions |
| Hierarchical partition key | Up to 3 levels, set when the container is created | `/tenantId` then `/userId` lets one tenant span many partitions |
| Maximum item size | 2 MB* | Embedding unbounded arrays hits this, and RU per write grows long before it |
| Point read of a 1 KB item | About 1 RU* | The unit everything else is measured against |
| Autoscale range | Scales between 10% and 100% of the maximum RU/s you set* | You pay for the highest RU/s reached in each hour |

Where a SQL Server row lives, from file to row:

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

Where a Cosmos DB item lives, from account to item:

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

> **Watch out!** RU/s is provisioned per container but enforced per physical partition. ShopScale's `carts` container had 60,000 RU/s on six physical partitions, so each got 10,000. Merchant 40017's single logical partition throttled at 10,000 while the other 50,000 RU/s sat idle. That's Jyoti's "429s while usage is low" in [Chapter 7](#db-cosmos-partitioning).

## Choosing an Azure SQL deployment option

Microsoft recommends the vCore purchasing model over DTU. DTU blends CPU, memory and IO into one number, which makes it hard to tell which resource you're short of. vCore lets you choose cores and a service tier (General Purpose, Business Critical or Hyperscale), provisioned or serverless, and use Azure Hybrid Benefit and reservations. A database that moves to Hyperscale can't move back to DTU.

| Option | Choose it when | Avoid it when | ShopScale |
|---|---|---|---|
| **DTU (Basic, Standard, Premium)** | Small, steady, simple databases where one blended number is enough | You need to know whether you're short of CPU, memory or log IO | Checkout started here; it hid the log bottleneck |
| **vCore General Purpose** | Most business workloads; remote storage, balanced cost | Very low commit latency or heavy random reads matter | Not chosen for checkout |
| **vCore Business Critical** | Low-latency IO on local storage, a readable secondary, fast failover | Cost is the main constraint and latency isn't | Rejected for checkout: scaling and size limits would bring the decision back |
| **Hyperscale** | Large or fast-growing databases, fast scale-up, named replicas for read scale-out | You need a feature Hyperscale doesn't support; check the docs | Checkout from week 2; the warehouse in months 9 to 10 |
| **Managed Instance** | Instance-level features: SQL Agent, cross-database queries, CLR, near-full SQL Server compatibility | A single database with no instance dependencies | Not needed for checkout: no instance-level features |
| **SQL Server on an Azure VM** | Full control of the OS and engine version, unsupported features, specific licensing | You don't want to patch, back up and run HA yourself | Rejected: no reason to own patching and HA |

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

Hyperscale in one sentence: compute nodes are effectively stateless, page servers serve pages on demand and keep them current, the log service ships log records to secondaries and page servers, and Azure Storage holds the long-term copy. That's why scaling compute is fast and why a named replica doesn't copy the data. Deeper in [Chapter 1](#db-storage-internals) and [Chapter 10](#db-cloud-migrations); the AZ-305 view is on the [AZ-305 cheat sheet](#az-cheatsheet/h-data).

## Index chooser

Start from the query, never from the table. Write down the predicate (`WHERE`), the sort (`ORDER BY`), and the columns returned. Then pick the narrowest structure that serves all three. Every index you add is paid for on every insert, update and delete, in log records, page splits and lock footprint. The theory is on the System Design track at [Indexes: the price of fast reads](#sd-storage-engines/h-10-indexes-the-price-of-fast-reads); the mechanics are in [Chapter 2](#db-indexing) and [Chapter 6](#db-postgres-scale).

| Query shape | SQL Server and Azure SQL | PostgreSQL | Cosmos DB for NoSQL |
|---|---|---|---|
| Point lookup by key | Clustered index on a narrow, unique, ever-increasing key | Primary key B-tree | Point read by `id` and partition key: no query, about 1 RU per KB |
| Range on one column, rows returned in order | Clustered or non-clustered B+ tree on that column | B-tree | Range index (on by default); filter within one partition key |
| Equality on A, range on B | Composite index `(A, B)`: equality columns first, then the range column | Composite B-tree `(A, B)` | Composite index `(A, B)` for `ORDER BY`; filters use range indexes |
| A few columns returned, many rows | Non-clustered index with `INCLUDE` for the returned columns (covering) | B-tree with `INCLUDE`, so an index-only scan is possible when the visibility map is current | Project only the fields you need; RU depends on documents read |
| Queries touch a small, well-known subset | Filtered index (`WHERE Status = 'Pending'`) | Partial index (`WHERE status = 'pending'`) | Exclude unused paths from the indexing policy instead |
| Attributes inside JSON | `JSON_VALUE` on a computed column with an index; the native `json` type is GA, but check the current docs for JSON index support | GIN on the JSONB column, with `jsonb_path_ops` for containment queries | Every path is indexed by default; that's the point, and the write cost |
| Huge append-only table, queried by time | Partitioning plus a clustered key on time; columnstore for analytics | BRIN on the time column, plus partitioning | Time in the item; consider a time-bucketed partition key only if reads are by bucket |
| Analytics over billions of rows | Clustered or non-clustered columnstore | Partitioning and BRIN; a columnar store elsewhere for heavy analytics | Analytical store or an export to an analytics engine |
| Vector similarity | `VECTOR` type is GA; the vector index is in preview in SQL Server 2025, so check the current docs | `pgvector` with HNSW or IVFFlat (extension; check availability) | Vector index with DiskANN (GA) |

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

**Column order in a composite index, in one rule:** equality columns first, then the range column, then the sort column, then `INCLUDE` everything else the query returns. `(MerchantId, OrderDate)` serves "merchant 40017's orders this month". `(OrderDate, MerchantId)` serves it badly, because the range on the leading column stops the seek from using the second.

**SARGability, in one rule:** never wrap the indexed column in a function or a type conversion. `WHERE YEAR(OrderDate) = 2026` scans; `WHERE OrderDate >= '2026-01-01' AND OrderDate < '2027-01-01'` seeks. An `nvarchar` parameter compared with a `varchar` column can do the same damage invisibly, which is Vasant's month-2 incident in [Chapter 3](#db-execution-plans).

> **Interview tip:** The classic follow-up is "you added a covering index and reads got 250 times faster, but inserts slowed by 40% and the log grew: why?". The answer names the mechanism: every insert now writes one more B+ tree, which means more log records, more pages in memory, possibly more page splits, and longer locks. Then it names the balance: measure write cost with the index, keep only indexes that pay for themselves in Query Store, and consider a filtered index, fewer `INCLUDE` columns or a separate read model. The full model answer is in [Interview bank · Tier 2](#db-interview-tier2).

## Join operator chooser

The optimiser picks the join; you pick the indexes and statistics that make its choice right. When a plan surprises you, the join operator is usually the first symptom of a bad row estimate. The full treatment is in [Chapter 3](#db-execution-plans).

| Operator | How it works | Best when | Goes wrong when | Engines |
|---|---|---|---|---|
| **Nested loops** | For each row of the outer input, seek the inner input | The outer input is small and the inner is indexed on the join key | The outer input is far bigger than estimated: 500,000 seeks instead of 50 | SQL Server, PostgreSQL |
| **Merge join** | Walk two inputs sorted on the join key, side by side | Both inputs are already sorted, for example by their clustered indexes | A sort has to be added to feed it, and the sort spills | SQL Server, PostgreSQL |
| **Hash join** | Build a hash table from the smaller input, probe it with the larger | Large, unsorted inputs with an equality join | The memory grant is too small and the hash spills to tempdb or disk, or too large and queries queue for memory | SQL Server, PostgreSQL |
| **Adaptive join** | Starts as hash or nested loops and switches at run time on a row-count threshold | Row counts vary widely by parameter, in batch mode | Rarely; it's a mitigation for estimate errors, not a cure | SQL Server and Azure SQL |
| **Memoize** | Caches results of the inner side of a nested loop for repeated keys | Many repeated join keys on the outer side | Too many distinct keys for the cache to help | PostgreSQL 14 and later* |
| **JOIN in Cosmos DB** | A self-join within one item, over an array inside it | Expanding an embedded array, such as cart lines | You expect it to join two items or two containers: it can't | Cosmos DB |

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

> **Aha!** Cosmos DB has no cross-item join, and that's a design choice, not a missing feature. Joining across partitions would mean a distributed query on every read. Jyoti's 12-container model did those joins in the application, one round trip per container, which is where much of the $25,000 went. The fix is to model for the read: embed what's read together, and build a second container where a different read needs a different key. See [Chapter 8](#db-cosmos-modeling).

## Isolation level matrix across the three engines

Isolation decides what one transaction can see of another. It's not the same as replica consistency; the System Design track explains the difference in [Isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models). The full mechanics are in [Chapter 4](#db-concurrency) and [Chapter 5](#db-postgres-mvcc).

**What each level allows** (yes means the anomaly can happen):

| Level | Dirty read | Non-repeatable read | Phantom | Lost update | Write skew |
|---|---|---|---|---|---|
| Read uncommitted | Yes | Yes | Yes | Yes | Yes |
| Read committed, locking | No | Yes | Yes | Yes | Yes |
| Read committed snapshot | No | Yes, between statements | Yes, between statements | Yes, unless you use update locks or row versions | Yes |
| Snapshot | No | No | No | No: the second writer gets an update conflict | Yes |
| Repeatable read | No | No | SQL Server: yes. PostgreSQL: no, it's a snapshot. | No | Yes |
| Serializable | No | No | No | No | No |

**How each engine implements it:**

| Level | SQL Server and Azure SQL | PostgreSQL | Cosmos DB |
|---|---|---|---|
| **Read uncommitted** | Available (`NOLOCK`); reads uncommitted and can read rows twice or skip them during page moves | Accepted but behaves as Read committed | Not applicable |
| **Read committed** | Default on a SQL Server you install yourself: shared locks, so readers can block writers | **The default.** Each statement sees a snapshot taken when it starts | Not applicable |
| **Read committed snapshot (RCSI)** | **On by default in Azure SQL Database.** Statement-level row versions; readers don't block writers | This is how PostgreSQL's Read committed already behaves | Not applicable |
| **Snapshot** | Transaction-level row versions; must be allowed on the database; update conflicts end the transaction | Called Repeatable read in PostgreSQL | Not applicable |
| **Repeatable read** | Shared locks held to the end of the transaction | Transaction-level snapshot; a concurrent update causes a serialization failure to retry | Not applicable |
| **Serializable** | Key-range locks; correct and prone to blocking and deadlocks | Serializable snapshot isolation (SSI): no extra blocking, but serialization failures to retry | Not applicable |
| **What you get instead** | Optimized locking is always on in Azure SQL Database: transaction ID locking plus lock after qualification, which needs RCSI | `SELECT ... FOR UPDATE` and advisory locks for explicit control | Single-item writes are atomic. Transactional batch and stored procedures are ACID within one logical partition. ETags give optimistic concurrency. Nothing spans partitions. |

Why RCSI ended ShopScale's reader-writer blocking on Azure, while the on-premises copy still blocked:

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

> **Watch out!** RCSI changes behaviour, not just speed. Code that reads a value and then updates based on it, such as "check stock, then reserve", can read a version that's already stale. Under locking Read committed that code was accidentally protected by blocking. Under RCSI it needs an explicit guard: `UPDATE ... WHERE OnHand >= @qty`, a `rowversion` check, or `UPDLOCK` on the read. The System Design track has the conditional-decrement pattern at [Drop stock: a strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql).

## PostgreSQL vacuum knobs

Every PostgreSQL `UPDATE` writes a new row version and leaves the old one behind as a dead tuple. `DELETE` leaves dead tuples too. VACUUM marks that space reusable, and freezes old rows so transaction IDs can wrap around safely. Autovacuum runs VACUUM for you when a table crosses a threshold. The full story, including Kamala's 400 GB ledger, is in [Chapter 5](#db-postgres-mvcc).

**The trigger, in one formula:** autovacuum vacuums a table when its dead tuples exceed `autovacuum_vacuum_threshold + autovacuum_vacuum_scale_factor × number of rows`. With the defaults of 50 and 0.2, a 1-billion-row table waits for about 200 million dead tuples. That's why big tables need per-table settings.

| Knob | Community default* | What it does | Turn it when |
|---|---|---|---|
| `autovacuum` | on | Master switch | Never turn it off. Tune it instead. |
| `autovacuum_max_workers` | 3 | Parallel autovacuum workers across the server | Many large, busy tables; remember the cost limit is shared across workers |
| `autovacuum_vacuum_scale_factor` | 0.2 | Proportional part of the trigger | Lower it per table on large, busy tables, for example to 0.01 |
| `autovacuum_vacuum_insert_threshold` and `..._insert_scale_factor` | 1,000 and 0.2 | Vacuums insert-only tables, so they get frozen and visibility maps get set | Append-only tables such as events, to keep index-only scans working |
| `autovacuum_analyze_scale_factor` | 0.1 | When to refresh statistics | Lower per table on skewed, fast-growing tables |
| `autovacuum_vacuum_cost_limit` | -1, meaning use `vacuum_cost_limit` (200) | How much IO work a worker does before pausing | Raise it when vacuum is too slow and the storage has headroom |
| `autovacuum_vacuum_cost_delay` | 2 ms | How long a worker pauses after reaching the cost limit | Lower it to make autovacuum more aggressive |
| `autovacuum_work_mem` / `maintenance_work_mem` | -1 / 64 MB | Memory for tracking dead tuples during vacuum | Raise it for large tables so vacuum needs fewer index passes |
| `autovacuum_freeze_max_age` | 200 million | Forces an anti-wraparound vacuum when a table's oldest unfrozen transaction is this old | Leave it, unless you understand the trade-off |
| `vacuum_freeze_min_age` / `vacuum_freeze_table_age` | 50 million / 150 million | When rows are frozen, and when a vacuum must scan the whole table to freeze | Rarely; watch `age(datfrozenxid)` instead |
| `idle_in_transaction_session_timeout` | 0, off | Ends sessions that sit idle inside an open transaction | Set it. This is the cheapest protection for the xmin horizon. |
| `hot_standby_feedback` | off | Lets a replica's queries hold back vacuum on the primary | Turn on only if replica query cancellations hurt more than bloat |

PostgreSQL 18 added more autovacuum controls, such as a cap on the dead-tuple threshold for very large tables. Defaults on Azure Database for PostgreSQL flexible server can differ from community builds, so check the server parameters page for your server and the docs for your version.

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

Why one forgotten reporting transaction bloated the ledger:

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

| Tool | Lock | Gives space to the OS? | Use it when |
|---|---|---|---|
| `VACUUM` | Doesn't block reads or writes | Only empty pages at the end of the table | Always; it's routine |
| `VACUUM FULL` | `ACCESS EXCLUSIVE` for the whole rewrite | Yes | A maintenance window on a table you can lock |
| `pg_repack` extension | Brief exclusive locks at the start and end | Yes | Online rewrite where the extension is allowed; check flexible server's extension list |
| `REPACK (CONCURRENTLY)` | Online rewrite, new in PostgreSQL 19 | Yes | When you're on 19; on flexible server 19 is preview in one region, so check the current docs |

> **Try this yourself:** On any PostgreSQL database, run `SELECT relname, n_live_tup, n_dead_tup, last_autovacuum FROM pg_stat_user_tables ORDER BY n_dead_tup DESC LIMIT 10;` then `SELECT pid, state, xact_start, now() - xact_start AS age FROM pg_stat_activity WHERE xact_start IS NOT NULL ORDER BY xact_start LIMIT 5;`. If the oldest transaction is hours old and the top table has millions of dead tuples, you've found Kamala's month 4.

## Cosmos DB partition key checklist and RU rules of thumb

The partition key is the one Cosmos DB decision you can't tune your way out of. Changing a partition key is now generally available (announced 2 June 2026), but it's still a data move, not a setting. The shard-key theory is on the System Design track at [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) and [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem). The full method is in [Chapter 7](#db-cosmos-partitioning).

### The checklist

Answer every line before you create the container:

1. **List the top five operations by volume**, reads and writes, with their filters. The key should appear in the filter of the ones that matter most.
2. **Most reads are point reads or single-partition queries.** If the hottest query has to fan out across every partition, the key is wrong for it.
3. **High cardinality.** Many distinct values: thousands at least, ideally millions. `/userId` yes; `/country` no.
4. **Even spread of storage.** No single value can grow past 20 GB. If one can, add a level with a hierarchical key.
5. **Even spread of throughput.** No single value takes much more than its share of RU/s. Merchant 40017 alone could exceed one physical partition's 10,000 RU/s.
6. **Writes spread too.** A key based on time, such as today's date, sends every write to one partition.
7. **Transactions you need fit inside one value.** Transactional batch and stored procedures work within one logical partition only.
8. **Consider hierarchical keys** (up to three levels, set at creation) when a natural tenant is too big for one partition: `/tenantId` then `/userId` keeps a tenant's queries targeted while spreading its data.
9. **Second access pattern, second container.** If an important query needs a different key, maintain a copy keyed for it from the change feed rather than fanning out.
10. **Test with real skew.** Load-test with the real distribution, including your largest tenant, and watch normalised RU consumption per partition key range.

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
| **A 1 KB point read costs about 1 RU** | Read by `id` and partition key. This is the cheapest operation Cosmos DB has, so design for it. |
| **Writes cost several times a read** | Illustrative: a 1 KB insert with default indexing costs around five times a 1 KB point read. Measure yours from the response's request charge. |
| **Every indexed path is a write cost** | Indexing every path is the default. Excluding paths you never filter or sort on cuts write RUs; Jyoti's team found index-everything doubled write RUs in [Chapter 8](#db-cosmos-modeling). |
| **Queries cost what they read, not what they return** | A query that scans 10,000 items to return 10 pays for 10,000. |
| **Cross-partition queries pay per partition** | Each physical partition visited adds overhead, even when it returns nothing. |
| **Strong and Bounded staleness reads cost more** | About twice the RUs of the weaker levels, because they read from more replicas. Check the consistency docs. |
| **429 means "this partition is over budget"** | Not necessarily the container. Check normalised RU consumption by partition key range. The SDK retries with the server's retry-after interval. |
| **Burst capacity helps short spikes** | Generally available for provisioned throughput, not serverless. Not guaranteed, and no charge. |
| **Priority-based execution protects the important traffic** | Generally available; low-priority requests are throttled first. Not supported on serverless. |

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

> **Watch out!** "Average RU usage is 18% and we're getting 429s" is the signature of a hot partition, not of too little throughput. Raising the container's RU/s spreads the extra budget across every physical partition, so you pay for all of them to give the hot one a little more. Fix the key, split the hot tenant with a hierarchical key, or isolate it, before you buy throughput.

## Consistency level table

Cosmos DB offers five consistency levels, from strongest to weakest. Session is the default. The theory, CAP and PACELC, is on the System Design track at [Cosmos DB's five consistency levels](#sd-consistency/h-cosmos-db-s-five-consistency-levels) and [PACELC: the trade-off you pay every single day](#sd-consistency/h-pacelc-the-trade-off-you-pay-every-single-day). ShopScale's argument over the missing cart update is in [Chapter 8](#db-cosmos-modeling).

| Level | What a read guarantees | Read cost | Write latency across regions | Multi-region writes | Fits |
|---|---|---|---|---|---|
| **Strong** | The latest committed write, everywhere (linearizable) | About twice the weaker levels | Highest: writes wait for replication across regions | Not available | Rare: balances that must never be read stale across regions, at a real latency cost |
| **Bounded staleness** | Reads lag writes by at most K versions or T time; in-order | About twice the weaker levels | High | Available, with conditions; check the docs | A global leaderboard or stock level where "at most 5 seconds stale" is a contract |
| **Session** (default) | Within one session: read your own writes, monotonic reads and writes, in order | Lower | Low | Available | Carts, profiles, anything a user edits and then reads. ShopScale's choice for `carts`. |
| **Consistent prefix** | Never out of order, but may be behind | Lower | Low | Available | Feeds and timelines where order matters and freshness can wait |
| **Eventual** | Eventually everything converges; reads may be out of order | Lowest | Lowest | Available | Counters, likes, analytics views |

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

> **Aha!** ShopScale's "missing cart update" wasn't a reason for Strong. The shopper's second request landed on a different pod with its own Cosmos DB client and no session token, so it read the Southeast Asia replica before the write to Central India had arrived. Passing the session token through, in a cookie and in the `x-shopscale-cosmos-session` header between services, fixed it at Session cost. The System Design track explains the token trick in [Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers).

## Expand and contract, step by step

Never change a schema in a way that breaks the code currently running. Instead, make every change backwards-compatible, deploy the code and the schema in separate steps, and only remove the old shape when nothing uses it. Here it is for Chapter 9's change: renaming `dbo.OrderLines.Price` (type `money`) to `UnitPriceUsd` (type `decimal(19,4)`) on a table with 2 billion rows. The full method, per engine, is in [Chapter 9](#db-schema-migrations).

| Step | Schema | Application | Rollback |
|---|---|---|---|
| **1 · Expand** | Add `UnitPriceUsd decimal(19,4)`, nullable, no default that forces a rewrite | No change | Drop the new column |
| **2 · Dual write** | No change | Writes both columns; still reads the old one | Deploy the previous version |
| **3 · Backfill** | No change | A job converts and copies old to new in small batches, with a pause between batches, watching log use and replica lag | Stop the job |
| **4 · Verify** | Add constraints as not-yet-validated, then validate | Reconciliation query: zero rows where the columns differ | Fix and re-run the backfill |
| **5 · Switch reads** | No change | Reads the new column; still writes both | Switch reads back |
| **6 · Stop old writes** | No change | Writes only the new column | Re-enable dual writes |
| **7 · Contract** | Drop the old column, after a waiting period | No change | Restore from backup, so wait long enough to be sure |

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

The same steps as a schedule, roughly how ShopScale ran it in month 8 (illustrative):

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

**Online DDL cheat lines per engine** (check the docs for your version and tier):

| Engine | Usually online, or metadata-only | Takes a blocking lock or rewrites | The trick |
|---|---|---|---|
| **SQL Server and Azure SQL** | Adding a nullable column; adding a column with a constant default (metadata-only on editions that support it); index builds with `ONLINE = ON`, resumable with `RESUMABLE = ON` | Changing a column's type or length on a big table; offline index builds | `WAIT_AT_LOW_PRIORITY` so DDL doesn't queue behind a long query and block everyone behind it |
| **PostgreSQL** | Adding a column with a non-volatile default; `CREATE INDEX CONCURRENTLY`; `ADD CONSTRAINT ... NOT VALID` then `VALIDATE CONSTRAINT` | `ALTER COLUMN ... TYPE` that rewrites; plain `CREATE INDEX` blocks writes | Set `lock_timeout` before every DDL, so a waiting `ALTER` fails fast instead of queueing every query behind it |
| **Cosmos DB** | Everything: there's no schema | Changing the partition key moves data | Version your documents (`schemaVersion`) and migrate with the change feed |

> **Watch out!** EF Core 10 no longer wraps all migrations in one transaction, reverting EF Core 9's behaviour. That's good for online changes, because long backfills shouldn't sit in one transaction, but a failed migration can now leave you half-applied. Make each migration idempotent and run expand, backfill and contract as separate migrations.

## Migration tooling status

The tooling for database migrations changed in 2026. Write runbooks in tool-neutral steps (assess, convert schema, initial load, CDC or replication, validate, cut over, roll back) and name tools with a hedge. Full detail in [Chapter 10](#db-cloud-migrations).

| Tool or path | Status | What to do instead |
|---|---|---|
| Azure Database Migration Service (classic), SQL Server scenarios | Retired on 15 March 2026 | Use the current Azure migration tooling for SQL targets; check the current docs |
| Azure Data Studio and its Azure SQL migration extension | Retired on 28 February 2026 | Microsoft points to the MSSQL extension for VS Code |
| SQL Server to PostgreSQL | No confirmed first-party conversion tool | Third-party or manual tooling; check the current docs |
| Change data capture | Engine features: SQL Server CDC and change tracking, PostgreSQL logical replication, the Cosmos DB change feed | The replication backbone for any near-zero-downtime move; see [Messaging · CDC options on Azure](#messaging-outbox/h-change-data-capture-options-on-azure) |

## Diagnostics quick reference

Find the wait before you change anything. This is the order ShopScale's runbooks use:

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
| What's running and waiting right now? | `sys.dm_exec_requests` with `sys.dm_exec_sql_text`; `sys.dm_os_waiting_tasks` |
| Who's blocking whom? | `blocking_session_id` in `sys.dm_exec_requests`; `sys.dm_tran_locks` |
| What has the database waited on? | `sys.dm_db_wait_stats` in Azure SQL Database; `sys.dm_os_wait_stats` on SQL Server |
| Are we out of CPU, data IO or log IO? | `sys.dm_db_resource_stats` (recent, fine-grained) in Azure SQL Database |
| Which queries cost the most, and did a plan regress? | Query Store: `sys.query_store_query`, `sys.query_store_plan`, `sys.query_store_runtime_stats`; the Regressed Queries report |
| Is automatic plan correction on? | `sys.database_automatic_tuning_options`; Azure defaults to `FORCE_LAST_GOOD_PLAN = ON` |
| Are indexes used, or just maintained? | `sys.dm_db_index_usage_stats`: seeks, scans and lookups vs updates |
| What does the optimiser wish it had? | `sys.dm_db_missing_index_details` (a hint, never an order) |
| How stale are statistics? | `sys.dm_db_stats_properties`: last updated, modification counter |
| RCSI and optimized locking on? | `sys.databases`: `is_read_committed_snapshot_on`, `is_optimized_locking_on` |

```sql
-- Top waits since the last reset, Azure SQL Database
SELECT TOP (10) wait_type, waiting_tasks_count,
       wait_time_ms / 1000.0 AS wait_s
FROM sys.dm_db_wait_stats
WHERE wait_type NOT LIKE 'SLEEP%'
ORDER BY wait_time_ms DESC;
```

### Wait types and what they usually mean

| Wait | Usually means | First thing to check |
|---|---|---|
| `PAGEIOLATCH_SH` / `_EX` | Reading pages from storage into memory | Scans that should be seeks; memory size; storage tier |
| `WRITELOG` | Waiting for the log flush at commit | Many tiny transactions; random-key page splits; log IO limits on the tier |
| `LOG_RATE_GOVERNOR` | Azure SQL is capping log generation for the tier | Batch size of loads and backfills; the tier's log rate |
| `LCK_M_*` | Waiting for a lock | The head of the blocking chain, usually a long transaction |
| `PAGELATCH_EX` | In-memory contention on a hot page | Last-page insert contention on a sequential key; tempdb allocation |
| `CXPACKET` / `CXCONSUMER` | Parallelism, often skew between threads | A bad estimate; cost threshold and max degree of parallelism |
| `SOS_SCHEDULER_YIELD` | CPU-bound work | Expensive plans, scans, implicit conversions |
| `RESOURCE_SEMAPHORE` | Waiting for a query memory grant | Over-estimated hash joins and sorts |

### PostgreSQL: pg_stat views

| Question | Look at |
|---|---|
| What's running, idle in transaction or waiting? | `pg_stat_activity`: `state`, `wait_event_type`, `wait_event`, `xact_start` |
| Who blocks whom? | `pg_blocking_pids(pid)` with `pg_locks` |
| Which statements cost the most? | `pg_stat_statements` (enable the extension): total and mean time, calls, shared blocks hit and read |
| Why is this one query slow? | `EXPLAIN (ANALYZE, BUFFERS)`: estimated vs actual rows, buffers hit vs read |
| Dead tuples and vacuum history | `pg_stat_user_tables`: `n_live_tup`, `n_dead_tup`, `last_autovacuum`, `autovacuum_count` |
| How close are we to wraparound? | `age(datfrozenxid)` from `pg_database`; `age(relfrozenxid)` per table |
| Replication lag and slots holding WAL | `pg_stat_replication`; `pg_replication_slots` |
| Connections and pooling | `pg_stat_activity` counts by state; PgBouncer's `SHOW POOLS` on port 6432 |

```sql
-- How close is each database to transaction ID wraparound?
SELECT datname, age(datfrozenxid) AS xid_age,
       round(100.0 * age(datfrozenxid) / 2000000000, 1) AS pct_of_limit
FROM pg_database
ORDER BY xid_age DESC;
```

Common `wait_event` values: `Lock` (row or table locks), `LWLock` (internal contention), `IO` with `DataFileRead` (pages from storage) or `WALWrite` and `WALSync` (commit flushes), and `Client` with `ClientRead` on a session that's `idle in transaction`, which is the xmin horizon problem waiting to happen.

### Cosmos DB: metrics and diagnostic logs

| Question | Look at |
|---|---|
| Are we throttled, and where? | Metric: Total Requests split by status code, filtered to 429 |
| Which partition is hot? | Metric: Normalized RU Consumption, split by partition key range ID |
| What does each operation cost? | The request charge on every SDK response; `CDBDataPlaneRequests` in Log Analytics |
| Which logical partition keys use the most RU? | `CDBPartitionKeyRUConsumption` |
| Which queries are expensive? | `CDBQueryRuntimeStatistics` with the request charge from `CDBDataPlaneRequests` |
| Why was one request slow? | The SDK's diagnostics string on the response: retries, regions contacted, latency per step |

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

These queries are the raw material. Turning them into dashboards, SLOs and alerts is covered in the [Observability and SRE track](#sre-story).

## Rules of thumb

**Storage and memory**

1. Every database is a page cache with a log attached. Know which pages are hot and how fast the log can flush.
2. Low CPU and high latency means waiting. Read the waits before you touch anything.
3. Cluster on a narrow, unique, ever-increasing key. A random GUID as the clustered key turns every insert into a random write.
4. If you need GUIDs for the apps, keep them as a unique non-clustered key, or use a time-ordered UUID such as PostgreSQL 18's `uuidv7()`.
5. Every non-clustered index in SQL Server carries the clustered key. A wide clustered key widens every index.
6. Choose the Azure SQL tier from wait statistics, not from the price page. vCore is the recommended model; DTU hides which resource you're short of.
7. Scaling up is a fine first response to an incident and a bad final answer.

**Indexes and plans**

8. Start from the query: predicate, sort, returned columns. Then index.
9. Equality columns first, then the range column, then `INCLUDE` the rest.
10. Never wrap an indexed column in a function or a type conversion. Match parameter types to column types.
11. A key lookup is cheap once and ruinous 500,000 times. Cover the hot queries.
12. Every index is a write tax. Measure inserts and log growth before and after, and drop indexes nobody seeks.
13. The missing-index DMV is a suggestion box, not a to-do list.
14. Read plans right to left, and compare estimated rows with actual rows. A big gap is the bug.
15. A surprising join operator is usually a symptom of a wrong estimate. Fix statistics before you add hints.
16. Parameter sniffing is the cost of plan reuse, not a bug. Fix it with PSP optimisation, typed parameters, better indexes or a Query Store hint, in that order of preference, and avoid recompiling hot queries.
17. Keep Query Store on and automatic plan correction on. It's your flight recorder.

**Concurrency**

18. Keep transactions short. Nothing slow, no network calls, no user think-time inside a transaction.
19. Touch tables and rows in the same order everywhere. Most deadlocks are two code paths disagreeing about order.
20. Batch big updates below the lock escalation threshold, about 5,000 rows per statement.
21. RCSI removes reader-writer blocking, not write-write conflicts. Guard read-then-write logic explicitly.
22. Retry deadlock victims and serialization failures. They're a normal outcome, not an outage.
23. Never use `NOLOCK` to fix blocking. It returns wrong answers quietly.

**PostgreSQL**

24. One idle-in-transaction session can bloat every busy table. Set `idle_in_transaction_session_timeout`.
25. Tune autovacuum per table for big, busy tables. The global 20% scale factor is far too lazy for a billion rows.
26. Watch `age(datfrozenxid)` like a disk-space alert. Wraparound is preventable and catastrophic.
27. `VACUUM FULL` locks the table. Prefer an online rewrite, or prevent bloat in the first place.
28. Pool connections. Each PostgreSQL connection is a process; use PgBouncer on port 6432 in transaction mode, and know what session state that breaks.
29. Huge time-ordered tables: partition by time, BRIN on time, detach and archive old partitions.
30. JSONB filters need GIN, and only on the columns you actually filter.

**Cosmos DB**

31. Design for point reads. Everything else costs more.
32. Start the partition key from your top operations, then check cardinality and skew.
33. 429s with low total usage means a hot partition. Fix the key before you buy RU/s.
34. Model for the read: embed what's read together, and keep a second container for a second access pattern.
35. Exclude paths you never filter or sort on from the indexing policy.
36. Session is the right default. Pass the session token across services before you consider Strong.
37. Put RU per order on a dashboard. Unit cost is what finance understands.

**Migrations**

38. Expand, migrate, contract. Never break the code that's running.
39. Set a lock timeout before every DDL statement in production.
40. Backfill in small batches and watch the log rate and replica lag, not just the clock.
41. A migration without a rehearsed rollback isn't a plan. It's a hope.
42. Validate with counts and checksums per partition or range, not with "it looks right".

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
