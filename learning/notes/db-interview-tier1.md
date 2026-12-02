---
title: Interview bank · Tier 1, indexing, plans, isolation and NoSQL basics
track: Databases in Depth
date: 2026-12-02
summary: Sixteen foundation database questions, from pages, heaps and B+ trees through clustered, covering and filtered indexes, SARGability, seeks, scans, joins and statistics to ACID, isolation levels, locks vs MVCC, the write-ahead log, normalisation, SQL vs NoSQL, request units, partition keys, Cosmos DB's five consistency levels and DTU vs vCore, each with a ShopScale answer and interviewer follow-ups.
---

## In short

This is part 1 of the Databases in Depth interview bank: **Q1–Q16**. It asks the question every database interview starts with: **do you know what the engine actually does with your query?** Not the syntax. The pages, the trees, the locks and the log.

The questions cover:

- storage: 8 KB pages, heaps, B+ trees, clustered and non-clustered indexes, key lookups, covering and filtered indexes;
- query plans: SARGability, seeks vs scans, the three join operators and statistics;
- transactions: ACID, isolation levels and their anomalies, locking vs MVCC, and the write-ahead log;
- modelling: normalisation vs denormalisation, and SQL vs NoSQL;
- Azure basics: Cosmos DB request units and partition keys, the five consistency levels, and the DTU vs vCore purchasing models.

> **Aha!** A Tier 1 answer that scores well always says **what the engine touches**. "Add an index" scores little. "The query does 500,000 key lookups, each one about three page reads into the clustered index, so 1.6 million logical reads to show three orders; a covering index turns that into one seek and a short range scan, 5 logical reads" scores very well. Count the pages and you sound like someone who has fixed it.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Mechanism** | You describe pages, trees, locks, versions and log records, not just keywords. |
| **Numbers** | You estimate reads, rows and depth on the fly, and label them as estimates. |
| **Cross-engine fluency** | You can say how Azure SQL, PostgreSQL and Cosmos DB each solve the same problem. |
| **Trade-offs** | Every index, isolation level and model choice has a cost, and you name it. |
| **Evidence** | You say how you would prove it: the plan, `SET STATISTICS IO`, `EXPLAIN (ANALYZE, BUFFERS)`, Query Store, the RU charge header. |

### The answer framework

Use the same five beats for every question in all three tiers:

```mermaid
flowchart TB
  S["1 · Symptom<br/>What the user or the pager sees"]
  M["2 · Mechanism<br/>Pages, trees, locks, versions, log, RUs"]
  E["3 · Evidence<br/>Plan, reads, waits, RU charge"]
  F["4 · Fix and cost<br/>The change and what it makes worse"]
  G["5 · Guardrail<br/>How you stop it coming back"]
  S --> M --> E --> F --> G
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q16 | Storage, indexing, plans, isolation, WAL, modelling and NoSQL basics |
| [Tier 2](#db-interview-tier2) | Q17–Q38 | Parameter sniffing, Query Store, RCSI, lock escalation, PostgreSQL MVCC and vacuum, pooling, partitioning, Cosmos DB partition keys and RU tuning |
| [Tier 3](#db-interview-tier3) | Q39–Q56 | Billion-row scale, deadlock forensics and zero-downtime migrations |

```mermaid
quadrantChart
  title Where ShopScale's Tier 1 problems sat, week 1 to month 7
  x-axis Rare in practice --> Common in practice
  y-axis Low impact --> High impact
  quadrant-1 Fix first
  quadrant-2 Design out
  quadrant-3 Monitor
  quadrant-4 Hygiene
  GUID clustered key: [0.70, 0.85]
  Key lookups in history: [0.85, 0.75]
  Non SARGable dates: [0.80, 0.60]
  Stale statistics: [0.65, 0.70]
  Wrong isolation level: [0.40, 0.65]
  Hot partition key: [0.35, 0.90]
  DTU tier ceiling: [0.30, 0.55]
  Over normalised catalogue: [0.25, 0.40]
```

For the story behind every answer, start with [the ShopScale story](#db-story), and keep the [cheat sheet](#db-cheatsheet) open.

> **Try this yourself:** answer the interviewer follow-ups first, before you read the full answer. If you can handle the follow-ups, you own the topic. If you can't, the full answer tells you which mechanism you were missing.

---

## Storage and indexes

### Q1. How does SQL Server store a table on disk? Explain pages, heaps and B+ trees.

**Short answer:** SQL Server stores everything in **8 KB pages**, grouped into **extents** of eight pages (64 KB). A table is either a **heap** (no clustered index: rows sit on pages in no particular order, and each row is found by a row identifier, the RID, of file, page and slot) or a **clustered index** (a **B+ tree** whose leaf level *is* the data, sorted by the clustering key). A B+ tree has a root page, one or more intermediate levels and a leaf level; only the leaves hold rows, and the leaves are linked to each other so range scans can walk sideways. Fan-out is in the hundreds per page, so even a billion-row table is only about four levels deep. Pages are read into the **buffer pool** in memory; a read from memory is a *logical* read, and a read that has to go to storage first is a *physical* read.

**Full answer:**

The analogy is a library. The **pages** are the shelves: fixed-size, numbered, and the unit you carry around. A **heap** is a library where books go on whichever shelf has room: fine for putting books away fast, painful when someone asks for "all the books by this author". A **clustered index** is a library sorted by call number, with a **card catalogue** (the upper levels of the tree) that tells you which aisle, then which shelf.

```mermaid
flowchart TB
  R["Root page<br/>keys 1 to 9.2 billion"]
  I1["Intermediate page<br/>keys 1 to 4.6 billion"]
  I2["Intermediate page<br/>keys 4.6 to 9.2 billion"]
  L1["Leaf page<br/>OrderId 1 to 40, full rows"]
  L2["Leaf page<br/>OrderId 41 to 80, full rows"]
  L3["Leaf page<br/>OrderId 81 to 120, full rows"]
  L4["Leaf page<br/>last orders, full rows"]
  R --> I1
  R --> I2
  I1 --> L1
  I1 --> L2
  I2 --> L3
  I2 --> L4
  L1 -.->|"next page"| L2
  L2 -.->|"next page"| L3
```

**Inside one page.** Each 8 KB page has a 96-byte header, the rows themselves, and a **slot array** at the end that points to where each row starts. Rows inside a page don't have to be physically in key order; the slot array is kept in order instead. A single row's fixed and variable-length data can hold up to 8,060 bytes in-row; larger values move to row-overflow or LOB pages.

**How deep is the tree?** Do this arithmetic in the interview, out loud, and label it an estimate:

| Level | Entries per page (illustrative) | Rows reachable |
|---|---|---|
| Leaf | about 40 order rows of 200 bytes | 40 |
| 1 intermediate | about 500 keys of 16 bytes | 20,000 |
| 2 intermediate | about 500 | 10 million |
| Root | about 500 | 5 billion |

So finding one order among billions is about **four logical reads**. That's why a seek feels free and why a scan of the same table hurts.

**ShopScale, week 1.** `dbo.Orders` was clustered on a random `uniqueidentifier`. During the flash sale, every insert landed on a random leaf page. When the page was full, SQL Server did a **page split**: it allocated a new page, moved about half the rows across, and fixed the pointers. Every split is fully logged. Gangadhar's numbers showed pages around 60% full, the log write rate at the DTU S3 cap and the buffer pool constantly reading cold pages back in, because random inserts touch the whole index instead of the hot right-hand edge.

```mermaid
sequenceDiagram
  participant App as Checkout API
  participant BP as Buffer pool
  participant Log as Transaction log
  App->>BP: INSERT order with random GUID key
  BP->>BP: Target leaf page is full
  BP->>BP: Allocate a new page and move half the rows
  BP->>Log: Log the allocation, the moved rows and the pointer changes
  BP->>Log: Log the new row itself
  Note over BP,Log: One insert became many log records and two dirty pages
```

**Other engines in one breath.** In PostgreSQL every table is a heap of 8 kB blocks, and every index, including the primary key, is a separate B-tree pointing at a tuple id (block and offset); there's no clustered index that stays sorted. In Cosmos DB you never see pages: items live in **logical partitions** grouped onto **physical partitions**, and you pay in request units rather than page reads. The storage mechanics in depth are in [Chapter 1](#db-storage-internals), and the B-tree vs LSM-tree comparison is in the [storage engines chapter of System Design](#sd-storage-engines/h-7-b-trees-the-library-card-catalogue).

**What great candidates add:**
- **Logical reads are the currency.** `SET STATISTICS IO ON` shows logical and physical reads per table. Tuning work is mostly "make that number smaller".
- The leaf level of a clustered index is doubly linked, so `ORDER BY OrderId DESC` can scan backwards without a sort.
- **Fill factor** leaves space on leaf pages to absorb random inserts, at the cost of more pages to read. It treats the symptom; a better key treats the cause.
- `sys.dm_db_index_physical_stats` shows page density and fragmentation; low page density wastes buffer pool memory, which matters more than "fragmentation %" on modern storage.
- Heaps suffer **forwarded records**: when an updated row no longer fits on its page, it moves and leaves a pointer behind, so reads follow an extra hop.

**Red flags:**
- "A B-tree is a binary tree." (Fan-out is hundreds, not two.)
- "The clustered index is a copy of the table." (It *is* the table.)
- "Heaps are always bad." (They're fine for staging and bulk loads.)
- No idea what size a page is.

**Interviewer follow-up:** *Why did the random GUID key cause log growth, not just slow inserts?*

**Answer:** Because a page split is a logged operation. A sequential key appends to the last page, so one insert writes roughly one row to the log. A random key splits a full page in the middle of the index, so the log records the new page allocation, every row moved to it, and the pointer updates on the neighbours and the parent. Multiply by thousands of inserts per second in a flash sale and the log write rate, not CPU, becomes the bottleneck. The fix is a narrow, ever-increasing clustering key such as a `bigint IDENTITY` `OrderId`, keeping the GUID as a unique non-clustered column for the public API. If the GUID must be generated by clients, make it time-ordered (a UUIDv7-style value) so inserts land near the end.

**Interviewer follow-up:** *Roughly how many reads does a single-row lookup by primary key cost on a 1-billion-row table, and what changes on PostgreSQL?*

**Answer:** About three or four logical reads on SQL Server: root, one or two intermediate levels, then the leaf, which holds the whole row because it's the clustered index. On PostgreSQL it's the B-tree depth (also three or four) **plus one heap fetch**, because the index only stores the key and a tuple id; the row is in the heap. An index-only scan can skip the heap fetch, but only when the visibility map says the page is all-visible.

**Interviewer follow-up:** *When would you deliberately choose a heap?*

**Answer:** For a staging table that's bulk-loaded, read once in full and truncated, such as the nightly import of marketplace payouts. Inserts into a heap are cheap, minimal logging is possible under the right conditions, and there's no tree to maintain. Avoid heaps for tables that are updated in place (forwarded records) or read by key (RID lookups and full scans).

---

### Q2. What's the difference between a clustered and a non-clustered index, and what is a key lookup?

**Short answer:** The **clustered index** is the table itself, stored as a B+ tree ordered by the clustering key; there can be only one. A **non-clustered index** is a separate B+ tree holding its key columns, any `INCLUDE` columns, and a **row locator**: the clustering key on a clustered table, or the RID on a heap. When a query needs a column that isn't in the non-clustered index, SQL Server goes back to the clustered index for every matching row: a **key lookup** (or **RID lookup** on a heap). A handful of lookups is fine. Hundreds of thousands is the classic slow query.

**Full answer:**

The analogy: the clustered index is the book; the non-clustered index is the index at the back. The back index gives you a page number. If you need more than the term itself, you flip to that page. Do that once and it's quick. Do it 500,000 times and you've read the book many times over.

**ShopScale, month 1.** The "My orders" page, with about 31 million rows in `dbo.Orders`, ran this query for one shopper's in-progress orders:

```sql
SELECT o.OrderId, o.OrderDate, o.TotalAmount, o.Status, o.ItemCount
FROM dbo.Orders AS o
WHERE o.CustomerId = @CustomerId
  AND o.Status IN ('Paid', 'Packed', 'Shipped')
  AND YEAR(o.OrderDate) = YEAR(SYSUTCDATETIME())
ORDER BY o.OrderDate DESC;
```

The index the optimizer picked was `IX_Orders_Status_OrderDate` on `(Status, OrderDate)`, built for a fulfilment dashboard. The plan was an **Index Seek** on the three status values, then a **Nested Loops** join into a **Key Lookup (Clustered)** for `CustomerId`, `TotalAmount` and `ItemCount`, then a **Filter** on `CustomerId`. The seek returned about 500,000 in-progress orders from the whole marketplace, so that's 500,000 lookups at about three reads each: **about 1.6 million logical reads** to return three rows.

```mermaid
flowchart LR
  Q["My orders query<br/>CustomerId equals @CustomerId"]
  NC["Index Seek<br/>IX_Orders_Status_OrderDate"]
  NL["Nested Loops<br/>once per matching row"]
  KL["Key Lookup<br/>clustered index, about 3 reads"]
  F["Filter on CustomerId<br/>keeps 3 of 500,000"]
  S["Sort by OrderDate desc"]
  Q --> NC --> NL
  NL --> KL
  KL --> NL
  NL --> F --> S
```

**Why the optimizer didn't just scan.** For a small result, a seek plus a few lookups is cheaper than a scan. For a huge one, a clustered scan would be cheaper. The optimizer picks using **statistics** (see [Q7](#db-interview-tier1/h-q7-what-are-statistics-and-how-do-stale-statistics-cause-bad-plans)), and the point where it flips from lookups to a scan, often called the **tipping point**, is a surprisingly small fraction of the table. Here the non-SARGable `YEAR(OrderDate)` ([Q4](#db-interview-tier1/h-q4-what-does-sargable-mean-give-examples-of-predicates-that-break-it-and-how-you-rewrite-them)) hid the column from the histogram, so the optimizer guessed about 1,500 rows, not 500,000. ShopScale's real problem was that both plans were bad: one read 1.6 million pages one at a time, the other read all 31 million rows.

**The fix** is a range on the bare column plus a covering index ([Q3](#db-interview-tier1/h-q3-what-are-covering-and-filtered-indexes-and-when-would-you-use-each)) with the right column order:

```sql
CREATE INDEX IX_Orders_CustomerId_OrderDate
ON dbo.Orders (CustomerId, OrderDate DESC)
INCLUDE (Status, TotalAmount, CurrencyCode, MerchantId, ItemCount, OrderId)
WITH (ONLINE = ON);
```

Now the query is one seek to the shopper's first row and a short ordered range scan. No lookups, no sort: **5 logical reads** instead of 1.6 million.

**The clustering key is in every non-clustered index.** That's why its choice matters so much:

| Property | Why it matters |
|---|---|
| **Narrow** | It's copied into every non-clustered index row. A 16-byte GUID in ten indexes costs far more than an 8-byte `bigint`. |
| **Unique** | If not, SQL Server adds a hidden 4-byte **uniquifier** to duplicates. |
| **Static** | Changing it moves the row and updates every non-clustered index. |
| **Ever-increasing** | Inserts append at the end instead of splitting pages in the middle. |

**Other engines.** PostgreSQL has no clustered index that is kept in order. Every index points at a heap tuple id, so every non-index-only lookup is a "heap fetch", which is PostgreSQL's equivalent of a key lookup. `CLUSTER` reorders the heap once, but it isn't maintained and it takes a heavy lock. Cosmos DB has no lookups at all: the cheapest read is a **point read** by `id` plus partition key, and queries are served from its inverted index. The chapter on this is [Chapter 2](#db-indexing), and System Design's [Q11 on how an index works](#sd-interview-tier1/h-q11-how-does-a-database-index-work-and-what-does-it-cost) is the one-page primer.

**What great candidates add:**
- The plan's **Key Lookup operator's Output List** tells you exactly which columns caused it, which is what you `INCLUDE`.
- The **primary key and the clustered index are separate decisions**. The PK can be non-clustered on a GUID while the cluster is on a `bigint` or on `(CustomerId, OrderDate)`.
- A lookup also costs **locks**: under locking read committed, each lookup takes and releases a shared lock on the clustered row.
- Missing-index DMVs and plan hints are suggestions, not designs: they ignore existing indexes, write cost and column order.

**Red flags:**
- "A non-clustered index stores the physical disk address." (On a clustered table it stores the clustering key.)
- "The primary key has to be the clustered index."
- "Just add another index" without asking about write volume.

**Interviewer follow-up:** *How do you find key lookups across the whole workload, not just one query?*

**Answer:** Start from **Query Store**: the top queries by logical reads and by total CPU over the last day. For each, open the plan and look for Key Lookup or RID Lookup operators with a high actual row count. At scale you can search cached plan XML for `Lookup="1"` in `sys.dm_exec_query_plan`, but treat it as a short list for review: the fix is usually widening an existing index, not adding a new one.

**Interviewer follow-up:** *Why is `(CustomerId, OrderDate)` better than `(OrderDate, CustomerId)` for this query?*

**Answer:** The query has an equality on `CustomerId` and a sort on `OrderDate`. With `CustomerId` first, all of one customer's orders sit together in the index, already sorted by date, so the engine seeks to the customer and reads a contiguous range in order. With `OrderDate` first, one customer's orders are scattered across the whole date range, so the engine would have to scan and filter. The rule of thumb: **equality columns first, then the range or sort column**.

---

### Q3. What are covering and filtered indexes, and when would you use each?

**Short answer:** A **covering index** holds every column a query needs, so the engine never goes back to the table: the key columns serve the seek and the sort, and `INCLUDE` columns ride along at the leaf level only. A **filtered index** (SQL Server) or **partial index** (PostgreSQL) indexes only the rows that match a `WHERE` predicate, such as open orders. It's smaller, cheaper to maintain and has sharper statistics, but the optimizer only uses it when the query's predicate provably falls inside the filter.

**Full answer:**

The analogy for covering: a phone book that lists name, number *and* address means you never have to look anything up elsewhere. The analogy for filtered: a separate short list of "people who owe us money", instead of a flag on every entry in the full phone book.

**Key columns vs `INCLUDE` columns.**

| | Key columns | `INCLUDE` columns |
|---|---|---|
| Stored at | Every level of the tree | Leaf level only |
| Used for | Seeking, range scans, ordering, uniqueness | Returning values without a lookup |
| Size limit | Limited total key size (check the current docs) | Not counted towards the key size |
| Cost of updating | Can move the row within the index | Updates the leaf row in place |

**ShopScale's filtered index.** The fulfilment workers polled for orders waiting to be picked:

```sql
SELECT TOP (100) OrderId, WarehouseId, CreatedAt
FROM dbo.Orders
WHERE Status = 'Paid' AND WarehouseId = @WarehouseId
ORDER BY CreatedAt;
```

At any moment only about 0.1% of orders are `Paid`. A full index on `(Status, WarehouseId, CreatedAt)` would carry every historic order. A filtered index carries only the live queue:

```sql
CREATE INDEX IX_Orders_PaidQueue
ON dbo.Orders (WarehouseId, CreatedAt)
INCLUDE (Status)
WHERE Status = 'Paid'
WITH (ONLINE = ON);
```

It's tiny, it stays hot in the buffer pool, and its statistics describe only the queue, so estimates are accurate. Including `Status` is a known trick that helps the optimizer match the filter in some plans.

PostgreSQL's equivalent:

```sql
CREATE INDEX CONCURRENTLY ix_entries_unsettled
ON ledger.entries (merchant_id, created_at)
WHERE settled_at IS NULL;
```

```mermaid
flowchart TB
  Q1{"Does the query need columns<br/>beyond the seek columns?"}
  Q2{"Does it always filter on a<br/>small, fixed subset of rows?"}
  A1["Plain index on the seek columns"]
  A2["Covering index<br/>keys plus INCLUDE"]
  A3["Filtered or partial index<br/>on the subset"]
  A4["Filtered covering index"]
  Q1 -->|"no"| Q2
  Q1 -->|"yes"| Q2b{"Small, fixed subset?"}
  Q2 -->|"no"| A1
  Q2 -->|"yes"| A3
  Q2b -->|"no"| A2
  Q2b -->|"yes"| A4
```

**The cost.** Every index is a second, sorted copy of some columns. Every insert writes to it, every update to a key or included column changes it, every delete removes from it, and all of that goes through the transaction log. That's the subject of the most important follow-up in this bank, [the covering-index write trade-off in Tier 2](#db-interview-tier2).

**In Cosmos DB** you don't build covering indexes. By default every property path is indexed, and you shape cost with the **indexing policy**: exclude paths you never filter on, and add **composite indexes** for `ORDER BY` on several properties. More on that in [Chapter 8](#db-cosmos-modeling).

**What great candidates add:**
- A filtered index won't be used by a **parameterised** predicate like `WHERE Status = @Status`, because the cached plan has to be valid for any value of `@Status`. Use a literal, `OPTION (RECOMPILE)`, or a separate code path.
- Filtered indexes need specific `SET` options (such as `QUOTED_IDENTIFIER ON`) on the sessions that modify the table, or those modifications fail. Old client libraries and some tools trip over this.
- **Filtered statistics** go stale in a particular way: the update threshold counts changes to the whole table, not the filtered subset.
- PostgreSQL has `INCLUDE` too (since version 11), and partial indexes are a mainstream tool there; see [Tier 2](#db-interview-tier2).

**Red flags:**
- "I `INCLUDE` every column so every query is covered." (That's a second copy of the table with all the write cost.)
- Not knowing the difference between key and included columns.
- Recommending a filtered index for a parameterised query without mentioning the plan-reuse problem.

**Interviewer follow-up:** *A developer added `INCLUDE` with fifteen columns to cover a reporting query. What do you check?*

**Answer:** First, how often the report runs vs how often those fifteen columns change. If the report runs hourly and checkout updates `Status` and `Total` thousands of times a minute, the index costs more than it saves. Second, its size: `sys.dm_db_partition_stats` for pages, and whether it's crowding hot data out of the buffer pool. Third, whether the report could run on a **readable secondary** or a named replica instead, where an index wouldn't slow down the primary's writes. Often the right answer is a narrower index plus accepting a few lookups, or moving the report.

**Interviewer follow-up:** *Why might the optimizer ignore your filtered index even when the literal matches?*

**Answer:** Three common reasons. The query's predicate isn't provably a subset of the filter (for example the index says `Status = 'Paid'` and the query says `Status IN ('Paid', 'Packed')`). The query is parameterised, including by simple or forced parameterisation the database applies automatically. Or the estimated cost of using it is higher than an alternative because its statistics are stale. Check the plan's warnings and the "unmatched indexes" information in the plan XML.

---

### Q4. What does SARGable mean? Give examples of predicates that break it and how you rewrite them.

**Short answer:** **SARGable** (Search ARGument-able) means the predicate can be turned into an **index seek range** on the column. The rule: leave the indexed column **bare** on one side and put all the computation on the other. `WHERE YEAR(OrderDate) = 2026` hides the column inside a function, so the engine must compute it for every row: a scan. `WHERE OrderDate >= '2026-01-01' AND OrderDate < '2027-01-01'` is a seek. Other killers are leading wildcards, arithmetic on the column, `ISNULL(col, ...)`, implicit conversions on the column side, and `OR` across different columns.

**Full answer:**

The analogy: a dictionary is sorted by spelling. "Find words starting with *ca*" is easy: open at *ca*. "Find words whose third letter is *t*" means reading every page, even though the dictionary is perfectly sorted, because you asked a question the sort order can't answer.

**ShopScale, month 1.** The finance export ran:

```sql
SELECT OrderId, Total
FROM dbo.Orders
WHERE YEAR(OrderDate) = 2026 AND MONTH(OrderDate) = 3;
```

There was an index on `OrderDate`, but the plan scanned all 31 million rows: the index was sorted by `OrderDate`, not by `YEAR(OrderDate)`. The rewrite was a half-open range:

```sql
SELECT OrderId, Total
FROM dbo.Orders
WHERE OrderDate >= '2026-03-01' AND OrderDate < '2026-04-01';
```

Same result, an index seek, and about 1/50th of the reads.

| Non-SARGable | SARGable rewrite |
|---|---|
| `YEAR(OrderDate) = 2026` | `OrderDate >= '2026-01-01' AND OrderDate < '2027-01-01'` |
| `Total * 1.2 > 120` | `Total > 100` |
| `ISNULL(DiscountCode, '') = ''` | `DiscountCode IS NULL OR DiscountCode = ''` (and check the plan) |
| `LEFT(Sku, 3) = 'ABC'` | `Sku LIKE 'ABC%'` |
| `Email LIKE '%@example.com'` | Store the domain in its own indexed column, or use full-text / trigram search |
| `DATEDIFF(day, OrderDate, GETDATE()) < 30` | `OrderDate > DATEADD(day, -30, GETDATE())` |
| `CustomerId = @x OR SellerId = @x` | Two queries combined with `UNION ALL`, each with its own index |

```mermaid
flowchart LR
  subgraph Bad["Function on the column"]
    B1["Read every index row"] --> B2["Compute YEAR for each"] --> B3["Keep the matches"]
  end
  subgraph Good["Bare column, range on the right"]
    G1["Seek to 2026-03-01"] --> G2["Read forward until 2026-04-01"] --> G3["Stop"]
  end
```

**When you can't change the query** (a vendor tool, an ORM expression), give the engine an index on the expression. In SQL Server that's a **persisted computed column** with an index on it; in PostgreSQL it's an **expression index**:

```sql
-- SQL Server
ALTER TABLE dbo.Customers ADD EmailLower AS LOWER(Email) PERSISTED;
CREATE INDEX IX_Customers_EmailLower ON dbo.Customers (EmailLower);
```

```sql
-- PostgreSQL
CREATE INDEX CONCURRENTLY ix_customers_email_lower ON shop.customers (lower(email));
```

**Implicit conversion** is the sneakiest SARGability killer, because the query looks fine: if a `varchar` column is compared with an `nvarchar` parameter, SQL Server converts the *column* to match the parameter's higher-precedence type. That was half of Vasant's month-2 crisis; the deep version is in [Tier 2](#db-interview-tier2) and [Chapter 3](#db-execution-plans).

**In Cosmos DB** the same idea shows up as RU cost: some system functions on a property can use the index efficiently (for example `STARTSWITH`), while others force a scan of the index and raise the RU charge. The robust pattern is to **store the value in the shape you query it**, for example a lowercase copy of the email. Check the current docs for which functions use the index.

**What great candidates add:**
- **Half-open ranges** (`>=` start and `<` next start) avoid the end-of-day bug with `datetime2` precision that `BETWEEN '...' AND '... 23:59:59'` has.
- SQL Server happens to treat `CAST(OrderDate AS date) = @d` as seekable through a dynamic seek. Don't build habits on special cases; write the range.
- A leading-wildcard search wants a different index: full-text search in SQL Server, or a trigram GIN index (`pg_trgm`) in PostgreSQL.
- SARGability is also about **estimates**: a function on a column usually makes cardinality estimates guesses, which hurts the rest of the plan.

**Red flags:**
- "The index is on `OrderDate`, so any filter on `OrderDate` uses it."
- Fixing every non-SARGable query by adding an index hint.
- Never having looked at whether a plan shows a seek or a scan.

**Interviewer follow-up:** *Is `WHERE Sku LIKE 'ABC%'` SARGable? What about `WHERE Sku LIKE @pattern`?*

**Answer:** `LIKE 'ABC%'` is SARGable: a fixed prefix becomes a range seek from `'ABC'` up to the next prefix. `LIKE @pattern` depends on the value at run time. SQL Server can build a dynamic seek range from the parameter, but the plan is compiled for whatever value it first saw, so a later `'%ABC'` value gets a seek-shaped plan that has to read everything. That's a cousin of parameter sniffing.

**Interviewer follow-up:** *How do you find non-SARGable predicates in a plan?*

**Answer:** Look for an **Index Scan** or **Clustered Index Scan** with a **Predicate** (residual filter) rather than a **Seek Predicate**, especially when the actual rows read are far greater than the rows returned. In SQL Server's plan properties, compare "Number of Rows Read" with "Actual Number of Rows". A `CONVERT_IMPLICIT` on the column side in the predicate text, or a plan warning about type conversion affecting cardinality or seek, is the other giveaway. In PostgreSQL, `EXPLAIN (ANALYZE, BUFFERS)` shows `Rows Removed by Filter` on a `Seq Scan`.

---
## Plans, joins and statistics

### Q5. What's the difference between an index seek and an index scan? Is a scan always bad?

**Short answer:** A **seek** uses the B+ tree to jump straight to the first matching key and reads only the matching range. A **scan** reads every leaf page of an index or table from one end to the other (or until a `TOP` is satisfied). Neither is good or bad on its own. A scan is the right plan when the query needs a large share of the rows, when the table is small, or for analytics over a columnstore. It's the wrong plan when it reads millions of rows to return ten. The number to watch is **rows read vs rows returned**, and **logical reads**.

**Full answer:**

The analogy: a seek is using the index at the back of a book to go to page 212. A scan is reading the book cover to cover. If you want one fact, the index wins. If you want to summarise the whole book, reading it in order is faster than jumping to every page through the index.

```mermaid
flowchart LR
  subgraph Seek["Index Seek"]
    S1["Root"] --> S2["Intermediate"] --> S3["First matching leaf"] --> S4["Read range, then stop"]
  end
  subgraph Scan["Index Scan"]
    C1["First leaf page"] --> C2["Next leaf page"] --> C3["... every page ..."] --> C4["Last leaf page"]
  end
```

**Five plan shapes to recognise:**

| Operator | What it means | Usually good when |
|---|---|---|
| Index Seek, small range | Tree walk plus a short range | Selective OLTP lookups |
| Index Seek, huge range | Seek to the start, then read most of the index | It's really a scan in disguise; check the rows read |
| Index Scan with `TOP` | Read in index order and stop early | The order matches `ORDER BY` |
| Clustered Index Scan | Read the whole table | Reports, small tables, most rows needed |
| Columnstore Index Scan | Read compressed column segments, skip segments by min and max | Analytics and aggregates |

**ShopScale's surprise.** In month 1, Gangadhar found that the *slowest* order-history query had a seek, and one of the *fastest* dashboard queries had a scan. The seek was on `IX_Orders_Status_OrderDate` for one shopper's in-progress orders: 500,000 rows from the seek, followed by 500,000 key lookups, to return three rows ([Q2](#db-interview-tier1/h-q2-what-s-the-difference-between-a-clustered-and-a-non-clustered-index-and-what-is-a-key-lookup)). The scan was over a 30-row lookup table of warehouses, which fits on one page. The lesson he put on the team wiki: **"seek" in the plan proves nothing; the reads do.**

**How to measure:**

```sql
SET STATISTICS IO, TIME ON;

SELECT OrderId, Total
FROM dbo.Orders
WHERE OrderDate >= '2026-03-01' AND OrderDate < '2026-04-01';

-- Messages tab, illustrative:
-- Table 'Orders'. Scan count 1, logical reads 41250, physical reads 0, read-ahead reads 0
```

In PostgreSQL the same idea is `EXPLAIN (ANALYZE, BUFFERS)`: `Index Scan` (B-tree walk plus heap fetches), `Index Only Scan`, `Bitmap Heap Scan` (collect tuple ids first, then read the heap in physical order) and `Seq Scan`. A bitmap scan is PostgreSQL's middle ground between "a few rows" and "most rows". Reading plans in depth is [Chapter 3](#db-execution-plans).

**What great candidates add:**
- Scans benefit from **read-ahead**: sequential I/O in large chunks, which is why reading 30% of a table by scan can beat 30% by random lookups.
- A **range scan** shows as a "seek" in SQL Server. "Seek" describes how the operator starts, not how much it reads.
- On a scan, look for a **residual predicate** and a big gap between "Number of Rows Read" and "Actual Number of Rows".
- **Columnstore** makes scans the *intended* access path for analytics; it's a different storage format, not a slower B-tree.

**Red flags:**
- "Scans are always bad; force a seek with a hint."
- Judging a plan by the operator names alone, without reads or row counts.
- Not knowing that estimated and actual plans can differ.

**Interviewer follow-up:** *The optimizer picks a scan where you expected a seek. What are the likely reasons?*

**Answer:** The predicate isn't SARGable (a function or implicit conversion on the column). There's no index whose **leading** column matches the predicate. The estimate says many rows match, so the lookups would cost more than a scan, either because that's true or because statistics are stale or skewed. Or the index doesn't cover the query and the optimizer judged lookups too costly. Check the estimated vs actual rows first: if they're far apart, the problem is statistics, not the index.

**Interviewer follow-up:** *When would you deliberately accept a scan on a large table?*

**Answer:** For a nightly aggregate that needs every row from the last day of a 2-billion-row table: a scan of one partition, or a columnstore scan with segment elimination, beats any B-tree plan. And for a small hot table that fits in a few pages, where a scan costs fewer reads than a tree walk plus lookups. The point is to scan **on purpose**, with the reads predicted.

---

### Q6. Explain nested loops, hash and merge joins. When does the optimizer pick each?

**Short answer:** **Nested loops** take each row from the outer input and look up matches in the inner input; great when the outer side is small and the inner side has an index on the join key. **Hash join** builds an in-memory hash table on the smaller input, then probes it with every row of the larger one; great for large, unsorted inputs with no useful index, but it needs a **memory grant** and spills to tempdb if the grant is too small. **Merge join** walks two inputs that are already **sorted on the join key** in step, like a zip; very cheap when both sides arrive sorted, expensive if the engine has to sort them first. The choice depends on estimated row counts, available indexes, sort order and memory.

**Full answer:**

The analogies:

- **Nested loops** is a receptionist who, for each visitor on a short list, looks them up in the indexed staff directory. Fast for five visitors, absurd for five million.
- **Hash join** is sorting a pile of letters into pigeonholes by surname (the build), then walking the second pile and checking the right pigeonhole for each (the probe).
- **Merge join** is two people each holding an alphabetical list, reading down together and calling out matches.

```mermaid
flowchart TB
  Q{"How many rows on the outer side,<br/>and is the inner side indexed?"}
  NL["Nested Loops<br/>small outer, indexed inner"]
  Q2{"Are both inputs already<br/>sorted on the join key?"}
  MJ["Merge Join<br/>both sorted, often both large"]
  HJ["Hash Match<br/>large, unsorted, no useful index"]
  Q -->|"few rows, index exists"| NL
  Q -->|"many rows"| Q2
  Q2 -->|"yes"| MJ
  Q2 -->|"no"| HJ
```

| Join | Cost grows with | Needs | Classic failure |
|---|---|---|---|
| Nested loops | Outer rows × cost of one inner seek | Index on the inner join key | Outer estimate of 1 row, actual 500,000 |
| Hash | Size of both inputs; memory for the build side | A memory grant | Under-estimated build side spills to tempdb |
| Merge | Size of both inputs, if already sorted | Both inputs sorted on the key | An explicit Sort added on a huge input |

**ShopScale, month 2.** The checkout summary joined `dbo.Orders` to `dbo.OrderLines`. For a small merchant, such as a florist with 14 open orders, the optimizer chose nested loops into an index on `dbo.OrderLines`, and the query ran in a few milliseconds. When automatic plan correction forced that plan and merchant `40017` started a flash promotion, about 600,000 orders flowed into those nested loops: 2.4 million seeks into `OrderLines`. A hash join would have read `OrderLines` once. The right join existed; the plan had been chosen for a different parameter value. That's parameter sniffing, which opens [Tier 2](#db-interview-tier2).

**Adaptive joins.** In SQL Server, for eligible queries, an **Adaptive Join** operator defers the choice between hash and nested loops until it has seen how many rows the build side produced. It helps, but it isn't available for every plan shape. Check the current docs for eligibility.

**PostgreSQL** has the same three: `Nested Loop`, `Hash Join` and `Merge Join`, with `work_mem` playing the role of the memory grant (a hash that exceeds it goes to multiple batches on disk, shown as `Batches: 8` in `EXPLAIN ANALYZE`). **Cosmos DB** has no cross-item joins at all: its `JOIN` keyword is a **self-join within one item**, for example over an array of order lines. Cross-document joins happen in your code or by denormalising, which is the subject of [Q12](#db-interview-tier1/h-q12-when-do-you-normalise-and-when-do-you-denormalise) and [Q13](#db-interview-tier1/h-q13-sql-vs-nosql-how-do-you-choose-and-what-actually-changes-under-the-hood).

**What great candidates add:**
- The **inner side of nested loops runs once per outer row**, so the plan's "Number of Executions" on the inner operator is the number to check.
- Hash joins are **blocking on the build side**: no row comes out until the build is complete, which matters for `TOP` queries and streaming.
- A **spill warning** on a hash or sort operator means the memory grant was too small, usually from a low estimate. Memory grant feedback in recent versions adjusts the grant on later runs.
- Join order matters as much as join type; with many tables, the optimizer searches a limited set of orders.

**Red flags:**
- "Hash joins are bad, so I force `LOOP JOIN`."
- No mention of row estimates when explaining the choice.
- Believing Cosmos DB's `JOIN` joins two containers.

**Interviewer follow-up:** *A plan shows a nested loops join with an estimated 1 row on the outer side and 2 million actual rows. What happened and what do you do?*

**Answer:** The cardinality estimate was badly wrong, so the optimizer chose a join that's only good for tiny inputs. Causes: stale or missing statistics, a non-SARGable or correlated predicate, a table variable (historically estimated at one row), or a plan cached for a different parameter value. Fix the estimate rather than forcing a join: update statistics, rewrite the predicate, use a temp table with statistics, or address the sniffing. A join hint is a last resort, because it freezes one decision while the data keeps changing.

**Interviewer follow-up:** *Why might a merge join include a Sort operator, and is that a problem?*

**Answer:** Merge join needs both inputs sorted on the join key. If an input comes from an index in a different order, the optimizer adds an explicit Sort, which needs memory and can spill. For small inputs that's fine. For large ones, either provide an index that delivers the right order, or let a hash join do the work.

---

### Q7. What are statistics, and how do stale statistics cause bad plans?

**Short answer:** **Statistics** are small summaries of the data distribution in one or more columns: a **histogram** of up to 200 steps on the leading column, **density** (how unique the values are) and the row count when they were built. The optimizer uses them to estimate how many rows each operator will produce, and every choice in the plan, from seek vs scan to join type and memory grant, depends on those estimates. When the data changes a lot after statistics were built, estimates are wrong, and the plan is wrong for the real data. Statistics are updated automatically after enough changes, but "enough" can be millions of rows on a big table, and ascending keys like `OrderDate` are the classic trap.

**Full answer:**

The analogy: statistics are the census. Planning a city's bus routes from a ten-year-old census sends buses to empty suburbs and leaves new estates without a stop. The planner isn't stupid; the information is old.

**What's inside.** `DBCC SHOW_STATISTICS` shows the header (rows, rows sampled, last updated), the density vector, and the histogram: up to 200 steps, each with a top value (`RANGE_HI_KEY`), the rows equal to it, the rows between it and the previous step, and the distinct values in that range.

```sql
DBCC SHOW_STATISTICS ('dbo.Orders', 'IX_Orders_MerchantId_Status_CreatedAt') WITH HISTOGRAM;

SELECT s.name, sp.last_updated, sp.rows, sp.rows_sampled, sp.modification_counter
FROM sys.stats AS s
CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) AS sp
WHERE s.object_id = OBJECT_ID('dbo.Orders');
```

**ShopScale, month 2.** The checkout search filtered on recent orders by `CreatedAt`. The statistics on `IX_Orders_MerchantId_Status_CreatedAt` were refreshed at 02:00 from a small sample. When merchant 40017 started a flash promotion at 11:00, every order created since that update was **beyond the histogram's last step**, so the optimizer estimated about 9,000 recent rows when there were over 600,000. Even the plan built for the giant got a memory grant sized for 9,000 rows, and its hash join spilled to tempdb. Gangadhar's `modification_counter` query showed how many rows had changed since that sampled update.

```mermaid
sequenceDiagram
  participant Stats as Statistics on CreatedAt
  participant Cbo as Optimizer
  participant Data as dbo.Orders
  Note over Stats: Sampled at 02:00, last step is 01:59
  Data->>Data: Merchant 40017 flash promotion from 11:00
  Cbo->>Stats: How many 40017 rows in the last two hours?
  Stats-->>Cbo: Beyond the last step, estimate about 9,000
  Cbo->>Cbo: Size the memory grant for 9,000 rows
  Cbo->>Data: Run the plan against over 600,000 real rows
  Data-->>Cbo: Hash join spills to tempdb, 30 second checkouts
```

**When are statistics updated automatically?** When a threshold of modifications is crossed and a query next needs them. Modern compatibility levels use a dynamic threshold that grows more slowly than the classic "20% of the table", but on billion-row tables it's still a lot of changes. Updates can be **synchronous** (the query waits) or **asynchronous** (the query compiles with the old statistics, and a background task refreshes them). Check the current docs for the exact formula on your version.

**The fixes, in order:**

1. Make sure `AUTO_CREATE_STATISTICS` and `AUTO_UPDATE_STATISTICS` are on (they are by default).
2. For tables with ascending keys and heavy churn, schedule targeted `UPDATE STATISTICS ... WITH SAMPLE` or `FULLSCAN` on the key statistics, not a blanket job on everything.
3. Consider `AUTO_UPDATE_STATISTICS_ASYNC` for OLTP, so a statistics update never stalls a checkout query.
4. Use `PERSIST_SAMPLE_PERCENT` so a hand-picked sample rate isn't overwritten by a later automatic update.

**PostgreSQL** keeps statistics in `pg_statistic` (readable through the `pg_stats` view): most common values, a histogram, null fraction and a correlation figure. `ANALYZE` builds them, autovacuum runs it automatically, and `default_statistics_target` (or a per-column `ALTER TABLE ... SET STATISTICS`) controls the detail. `CREATE STATISTICS` adds extended statistics for correlated columns. Since PostgreSQL 18, `pg_upgrade` keeps planner statistics, so a major upgrade no longer starts with an empty census. **Cosmos DB** has no optimizer statistics in this sense: its query engine uses the index, and cost shows up directly as RU per query.

**What great candidates add:**
- **Correlated columns** fool the optimizer: `City = 'Pune' AND PostCode LIKE '411%'` is estimated as if the two were independent. Multi-column statistics or extended statistics help.
- An **index rebuild** updates its statistics with a full scan; **reorganise** does not.
- Updating statistics **invalidates cached plans** that depend on them, which can cause a compile spike.
- A skewed column (one merchant with close to a quarter of orders) needs histogram detail, and sometimes a different plan per value, which is what PSP optimization in [Tier 2](#db-interview-tier2) tackles.

**Red flags:**
- "We rebuild every index every night, so statistics are fine." (Rebuilds are expensive and miss column statistics.)
- Turning off auto-update statistics to "stop plan changes".
- Not knowing what a histogram is.

**Interviewer follow-up:** *How would you prove that stale statistics caused a slow query?*

**Answer:** Compare **estimated vs actual rows** in the actual plan: a gap of 100× or more at the operator where the plan went wrong is the signature. Then check `sys.dm_db_stats_properties` for `last_updated` and `modification_counter` on the statistics that operator used (the plan XML lists them under optimizer statistics usage). Finally, update those statistics and re-run with the same parameters: if the plan and runtime change, you've proved it.

**Interviewer follow-up:** *Why is an ascending key like `OrderDate` a special problem?*

**Answer:** Because the newest values, which OLTP queries ask about most, are always beyond the last histogram step until the next update. The optimizer has to guess for those values. Newer cardinality estimator models handle it better than older ones, but the robust fixes are frequent targeted statistics updates on that column, and on very large tables, partitioning with **incremental statistics** so only the newest partition is resampled.

---

## Transactions and durability

### Q8. What does ACID mean, concretely, inside a database engine?

**Short answer:** **Atomicity**: all of a transaction's changes happen or none do, implemented with the log and undo. **Consistency**: the transaction moves the database from one valid state to another, enforced by constraints, keys and triggers (and your application's rules). **Isolation**: concurrent transactions don't see each other's partial work, to the degree the **isolation level** promises, implemented with locks or row versions. **Durability**: once the commit is acknowledged, the change survives a crash, because the log record was hardened to stable storage first. The interesting part is that each letter has a mechanism and a cost, and only Isolation is tunable per session.

**Full answer:**

The analogy is a bank transfer at a counter. Atomicity: the money leaves one account *and* arrives in the other, or neither happens. Consistency: no account goes below its overdraft limit. Isolation: the teller next to you doesn't see the money "in flight". Durability: once you have the receipt, a power cut doesn't undo it.

| Letter | Mechanism in SQL Server / Azure SQL | Mechanism in PostgreSQL | Mechanism in Cosmos DB |
|---|---|---|---|
| **A** | Transaction log with undo; accelerated database recovery uses a persistent version store | WAL plus MVCC: an aborted transaction's row versions simply never become visible | Transactional batch and stored procedures within **one logical partition** |
| **C** | Constraints, foreign keys, triggers | Constraints, foreign keys, triggers, exclusion constraints | Schema-less; your code and optimistic concurrency with ETags |
| **I** | Locks, or row versions with RCSI and snapshot | MVCC snapshots; serializable via SSI | Per-item atomic writes; the account's **consistency level** governs reads across replicas |
| **D** | Log hardened before commit returns | WAL flushed before commit returns (with `synchronous_commit` on) | Write acknowledged by a quorum of replicas in the region |

**ShopScale's ledger.** Kamala's payment capture does two inserts and an update in `ledger.entries` and `ledger.balances`: debit the customer's wallet, credit the merchant's payable, and mark the payment captured. Without atomicity, a crash between the debit and the credit loses money. Without isolation, a concurrent balance report could see the debit but not the credit and report a missing $1,240. The ledger relies on all four letters, and that's why it stayed relational when the catalogue moved to Cosmos DB.

```mermaid
sequenceDiagram
  participant App as Payment service
  participant PG as PostgreSQL
  participant WAL as WAL on disk
  App->>PG: BEGIN
  App->>PG: INSERT debit entry
  App->>PG: INSERT credit entry
  App->>PG: UPDATE payment status
  App->>PG: COMMIT
  PG->>WAL: Flush commit record
  WAL-->>PG: Durable
  PG-->>App: COMMIT OK
  Note over App,PG: Other sessions see all three changes or none
```

**The "C" is the odd one out.** Isolation, atomicity and durability are things the engine guarantees. Consistency in ACID is mostly *your* rules, which the engine enforces only if you declare them as constraints. That's different from the "C" in CAP, which is about replicas agreeing; System Design explains that difference in [ACID vs BASE](#sd-storage-engines/h-2-acid-vs-base) and [isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models).

**Cosmos DB's scope.** Cosmos DB gives you ACID **within a single logical partition** through transactional batch or stored procedures. Across partitions there's no multi-item transaction, so cross-partition workflows use idempotent steps, the change feed and sagas. That's one reason the partition key decision ([Q14](#db-interview-tier1/h-q14-what-is-a-request-unit-and-what-does-a-partition-key-do-in-cosmos-db)) shapes what you can do atomically.

**What great candidates add:**
- **Durability has knobs.** SQL Server's delayed durability and PostgreSQL's `synchronous_commit = off` trade a small window of data loss for faster commits. That's fine for page-view events, never for the ledger.
- **Durability in the cloud is also about replicas**: Azure SQL Business Critical and Hyperscale, and PostgreSQL flexible server with zone-redundant high availability, acknowledge commits differently. Disaster recovery is covered in [the Azure BCDR chapter](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first).
- Distributed transactions across services are not ACID in practice; the [transactional outbox](#messaging-outbox) is how ShopScale publishes events safely from the same commit.

**Red flags:**
- "NoSQL databases don't support transactions." (Cosmos DB does, within a partition.)
- Confusing ACID consistency with CAP consistency.
- "Durability means it's backed up."

**Interviewer follow-up:** *What exactly happens if the server crashes after the client sent COMMIT but before it got the reply?*

**Answer:** It depends on whether the commit record reached stable storage. If it did, recovery redoes the transaction and it's committed, even though the client never heard so. If it didn't, recovery rolls it back. The client can't tell which, so it must be able to **check or retry safely**: use an idempotency key on the payment so a retry finds the existing capture instead of charging twice. The pattern is in [the Services resilience chapter](#services-resilience/h-how-an-idempotency-key-works).

**Interviewer follow-up:** *Can you have atomicity without isolation?*

**Answer:** Yes. Read uncommitted keeps atomicity (a rolled-back transaction is fully undone) but lets other sessions read its in-flight changes before that rollback: a **dirty read**. The two are independent guarantees: one is about all-or-nothing, the other about who can see the middle.

---
### Q9. Name the isolation levels and the anomalies each one allows.

**Short answer:** The SQL standard defines four levels by the anomalies they forbid: **read uncommitted** (allows dirty reads), **read committed** (no dirty reads, but non-repeatable reads and phantoms), **repeatable read** (no non-repeatable reads, but phantoms in the standard's definition) and **serializable** (the result is as if transactions ran one at a time). SQL Server adds **snapshot** isolation and a row-versioned flavour of read committed called **RCSI**. PostgreSQL implements read committed, repeatable read (as snapshot isolation) and serializable (as **SSI**), and treats read uncommitted as read committed. Two anomalies the standard's table doesn't name, **lost updates** and **write skew**, are where real bugs live.

**Full answer:**

The analogy: you're counting stock in a shop while staff keep moving boxes. Read uncommitted counts boxes someone is still carrying and may put back. Read committed only counts boxes on shelves, but a second count may differ. Repeatable read promises the boxes you've already counted won't change, but new ones can appear. Serializable closes the shop while you count, or behaves as if it did.

| Anomaly | What happens | Example at ShopScale |
|---|---|---|
| **Dirty read** | You read data that's later rolled back | A report shows an order that was never placed |
| **Non-repeatable read** | You read a row twice and get different values | Checkout reads the price, then reads it again after a price change |
| **Phantom** | You run the same range query twice and get new rows | "Orders today" count changes inside one transaction |
| **Lost update** | Two transactions read, compute and write; one overwrites the other | Two pickers both decrement stock from 5 to 4 |
| **Write skew** | Two transactions each check a rule, then each write a different row, breaking the rule together | Two admins each remove a different on-call DBA, leaving none |

| Level | Dirty read | Non-repeatable | Phantom | SQL Server mechanism | PostgreSQL mechanism |
|---|---|---|---|---|---|
| Read uncommitted | Possible | Possible | Possible | No shared locks (`NOLOCK`) | Behaves as read committed |
| Read committed | No | Possible | Possible | Short shared locks, or row versions with RCSI | New snapshot per statement |
| Repeatable read | No | No | Possible in the standard | Shared locks held to the end | Snapshot per transaction; also no phantoms |
| Snapshot | No | No | No | Row versions, update conflict error on write-write clash | (PostgreSQL's repeatable read is this) |
| Serializable | No | No | No | Key-range locks | SSI: detects dangerous patterns and aborts one transaction |

**Defaults matter more than the table.** SQL Server's default is read committed with locking. **Azure SQL Database turns on RCSI by default**, so the same code behaves differently there: readers don't block writers. PostgreSQL's default is read committed with a fresh snapshot per statement. ShopScale's month-3 crisis was partly this: the old on-premises order warehouse ran locking read committed, so long-running readers blocked writers, while the Azure SQL copy didn't. The concurrency chapter, [Chapter 4](#db-concurrency), and [Tier 2](#db-interview-tier2) go deep on RCSI vs snapshot.

```mermaid
sequenceDiagram
  participant A as Picker A
  participant DB as dbo.Inventory
  participant B as Picker B
  A->>DB: SELECT Qty for SKU 77, reads 5
  B->>DB: SELECT Qty for SKU 77, reads 5
  A->>DB: UPDATE Qty to 4
  B->>DB: UPDATE Qty to 4
  Note over A,B: One sale has vanished, a lost update under read committed
```

The fix for that lost update isn't a stricter isolation level for everything. It's an **atomic update with a guard**:

```sql
UPDATE dbo.Inventory
SET Qty = Qty - 1
WHERE Sku = @Sku AND Qty >= 1;
-- @@ROWCOUNT = 0 means out of stock
```

or optimistic concurrency with a `rowversion` column (or an ETag in Cosmos DB, covered in [the System Design consistency chapter](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates)).

**What great candidates add:**
- PostgreSQL's repeatable read prevents phantoms too, because it's snapshot isolation; it still allows **write skew**. Only serializable (SSI) stops write skew, at the price of **serialization failures** your code must retry.
- `NOLOCK` isn't just "dirty reads": under allocation-order scans it can **skip rows or read them twice** while pages split. It's not a performance tuning tool for money.
- Isolation is set **per session or per transaction**, so one service can run serializable for the ledger while reports run read committed.

**Red flags:**
- "We use `NOLOCK` everywhere for speed."
- "Serializable is the safest, so make it the default."
- Not knowing that Azure SQL Database's default behaviour differs from on-premises SQL Server.

**Interviewer follow-up:** *Explain write skew with ShopScale's on-call rota, and how you'd prevent it.*

**Answer:** The rule is "at least one DBA on call". Gangadhar and Kamala each open a transaction, each count two people on call, each remove themselves, and each commit. Neither saw the other's change because they updated **different rows**, so no write-write conflict fires under snapshot isolation. Prevent it with serializable isolation (SSI in PostgreSQL detects and aborts one), or by **materialising the conflict**: lock a shared row, such as the rota header, with `SELECT ... FOR UPDATE` (PostgreSQL) or `UPDLOCK` (SQL Server), so both transactions must touch the same row.

**Interviewer follow-up:** *Why does snapshot isolation in SQL Server throw an error that read committed never does?*

**Answer:** Under snapshot isolation, a transaction reads a consistent version of the data as of its start. If it then tries to update a row that another transaction changed and committed after that start, SQL Server can't apply the update without losing the other change, so it raises an **update conflict** (error 3960) and rolls back. Read committed simply waits for the lock and then updates the newest version. So snapshot isolation needs retry logic, which is why most teams use RCSI for readers and leave writers on read committed semantics.

---

### Q10. Locking vs MVCC: how do the two approaches to concurrency differ?

**Short answer:** **Pessimistic locking** makes readers and writers take locks: a writer's exclusive lock blocks readers who want shared locks, and readers' shared locks can block writers. **MVCC** (multi-version concurrency control) keeps **old versions of rows** so a reader sees a consistent snapshot without taking shared locks: **readers don't block writers, and writers don't block readers**. Writers still block writers on the same row. The cost of MVCC is storing and cleaning up versions: tempdb or the persistent version store in SQL Server, and dead tuples plus **vacuum** in PostgreSQL.

**Full answer:**

The analogy: locking is a shared document where only one person can have it open for editing and readers wait in a queue. MVCC is the same document with version history: readers look at the last saved version while the editor carries on.

```mermaid
sequenceDiagram
  participant W as Writer, checkout
  participant Row as Order 9001
  participant R as Reader, report
  Note over W,R: Locking read committed
  W->>Row: UPDATE, takes exclusive lock
  R->>Row: SELECT, asks for shared lock
  Note over R: Blocked until the writer commits
  W->>Row: COMMIT, releases lock
  Row-->>R: New value
```

```mermaid
sequenceDiagram
  participant W as Writer, checkout
  participant Row as Order 9001
  participant VS as Version store
  participant R as Reader, report
  Note over W,R: Row versioning, RCSI or PostgreSQL
  W->>Row: UPDATE, takes exclusive lock
  Row->>VS: Keep the previous version
  R->>Row: SELECT, no shared lock
  Row-->>R: Last committed version, from the version store
  W->>Row: COMMIT
```

**Where the old versions live:**

| Engine | Where versions go | Who cleans up | What goes wrong |
|---|---|---|---|
| SQL Server, RCSI or snapshot | tempdb version store, or the **persistent version store** in the user database when accelerated database recovery is on | A background cleanup once no transaction needs them | A long-running transaction stops cleanup; the version store grows |
| PostgreSQL | **In the table itself**: an update writes a new tuple and marks the old one dead | **Vacuum** and autovacuum | Bloat, and a held-back xmin horizon (month 4) |
| Cosmos DB | Not exposed; each item write is atomic with an ETag | The service | Concurrency is optimistic: you send `If-Match` with the ETag and handle a 412 |

**ShopScale's two crises.** In month 3, the on-premises order warehouse, `OrderWarehouse`, used locking read committed: a 20-minute finance report held shared locks long enough to queue the order feed's writes behind it. Switching that database to RCSI made readers stop blocking writers. In month 4, PostgreSQL's MVCC showed its own bill: a finance reporting session left idle in transaction for 11 days held back the **xmin horizon**, so vacuum couldn't remove any dead tuples newer than it, and Kamala's 60 GB ledger grew to 400 GB on disk. Same idea, different cost. [Chapter 4](#db-concurrency) covers locking and [Chapter 5](#db-postgres-mvcc) covers PostgreSQL's MVCC and vacuum; System Design has the one-page version in [MVCC and isolation levels, briefly](#sd-storage-engines/h-13-mvcc-and-isolation-levels-briefly).

**What great candidates add:**
- MVCC doesn't remove **writer-writer** blocking; two updates to the same row still queue, and deadlocks still happen.
- SQL Server's **optimized locking** (always on in Azure SQL Database) goes further, using transaction ID locks and lock after qualification so writers hold fewer row locks for less time. That's a [Tier 2](#db-interview-tier2) topic.
- Version-based reads see the **last committed** value, which can be stale by milliseconds. For "check then act" logic, read with an update lock or use an atomic conditional write.
- In PostgreSQL, `SELECT ... FOR UPDATE` and `FOR SHARE` add row locks on top of MVCC when you need them.

**Red flags:**
- "MVCC means no locks at all."
- "Turn on RCSI and all blocking disappears."
- Not knowing where PostgreSQL keeps old row versions.

**Interviewer follow-up:** *What's the cost of turning on RCSI for a busy Azure SQL database?*

**Answer:** Each updated or deleted row gets a 14-byte versioning tag, versions are written to the version store, and readers of hot rows may follow a version chain. You get more tempdb or persistent version store use, a little more write I/O, and a dependency on long-running transactions finishing so versions can be cleaned up. In Azure SQL Database it's already on by default, so the question there is usually the opposite: what breaks for code that **assumed** readers would wait for writers.

**Interviewer follow-up:** *Why do readers in PostgreSQL never block writers, but a long-running reader still hurts writers?*

**Answer:** The reader doesn't take locks that block writes, but it holds a **snapshot**. Vacuum can't remove dead tuples that the oldest snapshot might still need, so every update during those hours leaves garbage behind. Tables and indexes bloat, scans read more pages, and in the worst case freezing falls behind and wraparound protection kicks in. The reader hurts writers indirectly, through storage.

---

### Q11. What is the write-ahead log, and why does every relational engine have one?

**Short answer:** The **write-ahead log** (WAL in PostgreSQL, the **transaction log** in SQL Server) is an append-only record of every change. The rule is in the name: a change's log record must reach **stable storage before** the changed data page does, and the commit record must be flushed before the commit is acknowledged. Data pages can then be written lazily, in the background, by checkpoints. After a crash, the engine replays the log (**redo**) to restore committed changes and rolls back incomplete ones (**undo**). The same log feeds replication, point-in-time restore and change data capture.

**Full answer:**

The analogy: a shop's till roll. The shelves (data pages) are tidied up whenever there's time, but every sale is written on the till roll immediately. If the lights go out mid-tidy, you rebuild the shelves from the till roll.

Why not just write the data pages? Because a commit might change pages scattered all over the disk, and random writes are slow. Appending to one sequential log is fast, and it's enough to reconstruct everything.

```mermaid
sequenceDiagram
  participant S as Session
  participant BP as Buffer pool page
  participant LB as Log buffer
  participant LF as Log file
  participant DF as Data file
  S->>BP: UPDATE order row in memory, page is now dirty
  BP->>LB: Write log record
  S->>LB: COMMIT
  LB->>LF: Flush up to the commit record
  LF-->>S: Commit acknowledged
  Note over BP,DF: Later, a checkpoint or lazy writer
  BP->>DF: Write the dirty page
```

**Checkpoints** write dirty pages to the data files and record how far recovery would need to go back. Frequent checkpoints mean faster recovery but more write I/O; PostgreSQL's `checkpoint_timeout` and `max_wal_size` control that trade-off.

**ShopScale, week 1.** The flash sale's bottleneck was the **log**, not CPU. The DTU S3 database has a fixed log write rate, and the GUID page splits ([Q1](#db-interview-tier1/h-q1-how-does-sql-server-store-a-table-on-disk-explain-pages-heaps-and-b-trees)) multiplied the log volume per insert. Gangadhar saw `WRITELOG` waits at the top and the "log IO percentage" metric at 100%. Two fixes helped: a sequential clustering key cut the log volume, and moving to vCore raised the log rate ceiling ([Q16](#db-interview-tier1/h-q16-dtu-vs-vcore-how-do-you-choose-an-azure-sql-database-purchasing-model)).

```sql
-- Azure SQL Database: is the log the bottleneck?
SELECT TOP (20) end_time, avg_cpu_percent, avg_data_io_percent, avg_log_write_percent
FROM sys.dm_db_resource_stats
ORDER BY end_time DESC;
```

**What the log is also used for:**

| Use | SQL Server / Azure SQL | PostgreSQL |
|---|---|---|
| Crash recovery | Redo and undo from the transaction log | Redo from WAL (MVCC means no undo pass) |
| High availability | Always On availability groups ship log blocks; Hyperscale has a dedicated **log service** | Streaming replication ships WAL |
| Point-in-time restore | Log backups (automatic in Azure) | WAL archiving (automatic in flexible server) |
| Change data capture | CDC reads the log | Logical decoding and logical replication |

**What great candidates add:**
- **Log volume is a design cost.** Wide rows, many indexes and page splits all increase it, which is why the [covering-index trade-off in Tier 2](#db-interview-tier2) mentions log growth.
- In SQL Server, the log can't be truncated past the oldest active transaction or an unsent replication or CDC record; `log_reuse_wait_desc` in `sys.databases` tells you why it's growing.
- PostgreSQL writes **full-page images** to WAL after each checkpoint the first time a page changes, so very frequent checkpoints inflate WAL.
- Hyperscale separates the log service from compute, so log throughput is a property of the service tier rather than the replica.

**Red flags:**
- "The log is just for auditing."
- "We shrink the log every night." (It grows straight back, and growth events stall writes.)
- Thinking a commit waits for data pages to be written.

**Interviewer follow-up:** *Why is a write-ahead log faster than writing data pages on commit, if it's an extra write?*

**Answer:** Because it turns many **random** page writes into one **sequential** append, and it batches: group commit flushes several sessions' commit records in one I/O. The data pages are still written, but later, in bulk, and often several changes to the same page are combined into one write. You pay one sequential write on the critical path instead of many random ones.

**Interviewer follow-up:** *The transaction log on the on-premises warehouse keeps growing even with log backups. What do you check?*

**Answer:** `SELECT name, log_reuse_wait_desc FROM sys.databases`. The common answers are `ACTIVE_TRANSACTION` (someone left a transaction open), `REPLICATION` or CDC (a reader of the log is behind), `AVAILABILITY_REPLICA` (a secondary isn't keeping up) or `LOG_BACKUP` (backups aren't running as you think). Fix the cause; don't shrink the file.

---

## Modelling and NoSQL basics

### Q12. When do you normalise, and when do you denormalise?

**Short answer:** **Normalise** to remove redundancy so each fact is stored once: no update anomalies, smaller rows, and integrity enforced by keys. Third normal form is the default for transactional systems like ShopScale's orders and ledger. **Denormalise** deliberately when a read path is hot and its joins are the bottleneck, or when the store has no joins at all (Cosmos DB). The cost is that the same fact now lives in several places, so you need a way to keep the copies in step: triggers, indexed views, application code, or events and the change feed. Normalise first; denormalise on evidence, per access pattern.

**Full answer:**

The analogy: a normalised address book has each person's address once; when they move, you change one line. A denormalised party guest list copies the address onto every invitation; it's quicker to post, but when someone moves you must find every copy.

```mermaid
erDiagram
  CUSTOMER ||--o{ ORDERS : places
  ORDERS ||--|{ ORDER_LINES : contains
  PRODUCT ||--o{ ORDER_LINES : "appears in"
  CUSTOMER {
    bigint CustomerId PK
    nvarchar Name
    nvarchar Email
  }
  ORDERS {
    bigint OrderId PK
    bigint CustomerId FK
    datetime2 OrderDate
    decimal Total
  }
  ORDER_LINES {
    bigint OrderId FK
    int LineNo
    bigint ProductId FK
    decimal UnitPrice
  }
  PRODUCT {
    bigint ProductId PK
    nvarchar Title
    decimal ListPrice
  }
```

Notice `UnitPrice` on the order line. That isn't a normalisation mistake: it's the **price at the time of sale**, a different fact from today's list price. Good modellers ask "is this the same fact, or a snapshot?" before calling something redundant.

**ShopScale at both ends.** The orders and ledger stay normalised in Azure SQL and PostgreSQL: money must be right, and many writers touch the same entities. The catalogue went the other way. In month 6, Jyoti's team had modelled Cosmos DB like **12 relational tables** (products, variants, prices, inventory, promotions and so on), and the product page did client-side joins across them: a dozen queries, many of them cross-partition, for one page view. Part of the **$25,000/month** bill was those joins. After the redesign, a product is **one document** with its variants and images embedded, in the `catalog` container, and order history is served from the denormalised `orders-view` container fed by the change feed.

| Approach | Read cost | Write cost | Integrity | Good for |
|---|---|---|---|---|
| Normalised (3NF) | Joins | One place per fact | Keys and constraints | Orders, ledger, inventory |
| Indexed or materialised view | Precomputed | Maintained on every write | Engine keeps it in step | Hot aggregates in SQL |
| Denormalised read model | One read | Fan-out on change | Eventual, via events | Order history, catalogue pages |
| Embedded document | One point read | Rewrite the document | Atomic within one item | Product with variants and images |

The general argument is in System Design's [normalisation vs denormalisation](#sd-storage-engines/h-3-normalisation-vs-denormalisation); read models fed by events are in [Services: querying across services](#services-data/h-querying-across-services-three-patterns). [Chapter 8](#db-cosmos-modeling) does the Cosmos DB modelling in depth.

**What great candidates add:**
- **Embed what you read together and what changes together**; reference what's unbounded (a product's reviews) or shared and frequently changed (a merchant's profile).
- Denormalising needs an **owner for each copy** and a way to rebuild it from the source of truth.
- Over-normalisation exists too: splitting a one-to-one table or an attribute table (entity-attribute-value) into its own join usually costs more than it saves. JSON columns (`jsonb`, or the native `json` type in SQL Server 2025 and Azure SQL) are often the better answer for sparse attributes.

**Red flags:**
- "NoSQL means you don't need to model."
- "Denormalise everything for speed" without a plan to keep copies in step.
- Calling a price-at-sale column "redundant".

**Interviewer follow-up:** *A merchant renames their store. Their name is copied into 40 million order-history documents. What do you do?*

**Answer:** First ask whether it should be copied at all: if order history should show the name **at the time of sale**, the copy is correct and you don't update it. If it should show the current name, either don't embed it (look up the merchant by id from a small, cached `merchants` container) or update the copies asynchronously from the change feed, with a throttled, idempotent job using low-priority requests so it doesn't starve checkout. Either way, make it an explicit decision per field.

**Interviewer follow-up:** *When would you use an indexed view in Azure SQL instead of denormalising in the application?*

**Answer:** When the aggregate is hot, the base tables are in the same database, and the write rate on the base tables can afford the extra maintenance, for example daily sales per merchant. The engine keeps it transactionally consistent, so there's no drift. It's a bad fit when the base tables have very high write concurrency on the same aggregate row, because every write now contends on that view row.

---
### Q13. SQL vs NoSQL: how do you choose, and what actually changes under the hood?

**Short answer:** Choose by **access patterns, consistency needs and scale shape**, not fashion. A relational engine (Azure SQL, PostgreSQL) gives you flexible ad hoc queries, joins, multi-row ACID transactions and constraints, and it scales up first, then out with effort. A document store like **Cosmos DB for NoSQL** gives you predictable single-digit-millisecond point reads and writes at any scale, automatic horizontal partitioning, multi-region writes and a schema that can vary per item, but you must design around **known queries and a partition key**, transactions stop at the logical partition, and every operation has a price in **request units**. Under the hood the shift is from "one big B-tree you can query any way" to "many partitions you address by key".

**Full answer:**

The analogy: a relational database is a well-run library with a card catalogue for every subject; you can ask almost any question, and the librarian works out how. A document store is a warehouse of labelled boxes on many floors; finding a box by its label is instant, but "find every red item across all floors" means sending someone to every floor.

| Question | Points to relational | Points to Cosmos DB |
|---|---|---|
| Do you need multi-entity transactions? | Yes: the ledger moves money between accounts | Only within one tenant or user |
| Are the queries known up front? | Not really: finance and support ask new questions | Yes: "get cart by user", "get product by id" |
| How does it grow? | Up to a large single node, then read replicas, Hyperscale or sharding | Out, by adding partitions, with no ceiling you'll hit |
| What shape is the data? | Stable, related entities | Varied per item, nested, read as a whole |
| Where are the users? | Mostly one region | Several regions, with low-latency local reads and writes |
| How do you pay? | Provisioned compute and storage | Request units per operation, plus storage |

**ShopScale's polyglot answer** follows that table:

```mermaid
flowchart LR
  subgraph Rel["Relational, joins and transactions"]
    SQL["Azure SQL Database<br/>orders and checkout"]
    PG["Azure Database for PostgreSQL<br/>payments ledger and events"]
  end
  subgraph Doc["Document, key addressed"]
    CDB["Azure Cosmos DB<br/>catalog, carts, orders-view"]
  end
  API["Checkout and storefront APIs"]
  API --> SQL
  API --> PG
  API --> CDB
  SQL -.->|"change events"| CDB
```

**What changes under the hood:**

| Mechanism | Azure SQL / PostgreSQL | Cosmos DB for NoSQL |
|---|---|---|
| Unit of storage | 8 KB pages in B+ trees and heaps | Items in logical partitions on physical partitions |
| Unit of cost | CPU, memory, I/O of your tier | Request units per operation |
| Indexing | You choose each index | Every path indexed by default; you shape it with an indexing policy |
| Joins | Across tables, chosen by the optimizer | Only within one item; cross-item joins are your code |
| Transactions | Any rows, any tables | Within one logical partition |
| Scale-out | Read replicas, Hyperscale named replicas, sharding or elastic clusters | Built-in, by partition key |

**The mistake ShopScale made** was choosing Cosmos DB for the catalogue (a good choice) and then modelling it relationally (a bad one). The engine was right; the model wasn't. System Design's [Q10 on SQL vs NoSQL](#sd-interview-tier1/h-q10-sql-vs-nosql-how-do-you-choose) and [polyglot persistence](#services-data/h-polyglot-persistence-the-right-store-for-each-job) give the general decision; [Chapter 7](#db-cosmos-partitioning) shows the ShopScale redesign.

**What great candidates add:**
- "NoSQL" isn't one thing: document, key-value, wide-column and graph stores have very different strengths. Name the type.
- PostgreSQL's `jsonb` with GIN indexes, and the native `json` type in SQL Server 2025 and Azure SQL, cover a lot of "flexible schema" needs without leaving relational.
- **Total cost includes people**: a team fluent in SQL will build a worse Cosmos DB model than a relational one until they learn partition-first design.
- Scale numbers to say out loud: a single Azure SQL or PostgreSQL server handles a lot more than most teams think. Reach for horizontal scale when a measured limit says so.

**Red flags:**
- "SQL doesn't scale."
- "NoSQL is schemaless, so we don't need a data model."
- Choosing Cosmos DB for a workload dominated by ad hoc analytical queries.

**Interviewer follow-up:** *Finance wants ad hoc reports over the catalogue data in Cosmos DB. What do you suggest?*

**Answer:** Don't run analytics against the transactional containers: cross-partition scans burn RUs and compete with the storefront. Feed the data to an analytical store: the change feed into a relational or lakehouse store, or a mirroring or analytics integration if your account supports it (check the current docs for the options available). Finance gets SQL; the storefront keeps its RU budget.

**Interviewer follow-up:** *Could ShopScale have used PostgreSQL with `jsonb` for the catalogue instead of Cosmos DB?*

**Answer:** Yes, at its early scale. A `products` table with a `jsonb` attributes column and a GIN index handles flexible attributes well, and the team knows SQL. Cosmos DB earned its place later for multi-region low-latency reads and writes and effortless horizontal scale for carts and sessions. A good answer says what would make you switch, rather than claiming one is always right.

---

### Q14. What is a request unit, and what does a partition key do in Cosmos DB?

**Short answer:** A **request unit (RU)** is Cosmos DB's single currency for the CPU, memory and I/O an operation uses. The documented anchor is that a **point read of a 1 KB item by `id` and partition key costs 1 RU**; writes cost several times more, and queries cost more again, depending on how many items and index entries they touch. You provision RU/s (manual or autoscale) or pay per request in serverless. The **partition key** is the property whose value decides which **logical partition** an item belongs to. Logical partitions are grouped onto **physical partitions**, each of which serves up to **10,000 RU/s** and holds up to **50 GB**; one logical partition holds up to **20 GB**. Provisioned throughput is spread evenly across physical partitions, so a good key spreads both storage and **request volume** evenly, and appears in your most frequent queries.

**Full answer:**

The analogy: RUs are the electricity bill for your queries. A point read is switching on a light; a cross-partition query is running the washing machine in every flat in the building. The partition key is the flat number on the post: it decides which postbox an item goes in, and if every letter is addressed to one flat, that postbox overflows while the others stay empty.

```mermaid
flowchart TB
  C["Container carts<br/>provisioned 40,000 RU/s"]
  P1["Physical partition 1<br/>about 10,000 RU/s"]
  P2["Physical partition 2<br/>about 10,000 RU/s"]
  P3["Physical partition 3<br/>about 10,000 RU/s"]
  P4["Physical partition 4<br/>about 10,000 RU/s"]
  L1["Logical partitions<br/>tenant A users"]
  L2["Logical partitions<br/>tenant B users"]
  L3["Logical partitions<br/>tenant C users"]
  L4["Logical partitions<br/>tenant D users"]
  C --> P1
  C --> P2
  C --> P3
  C --> P4
  P1 --> L1
  P2 --> L2
  P3 --> L3
  P4 --> L4
```

**What costs RUs** (the shape, not exact numbers):

| Operation | Relative cost | Why |
|---|---|---|
| Point read by `id` + partition key | Lowest; 1 RU for 1 KB | Goes straight to one item in one partition |
| Write (create, replace, upsert) | Several times a read | Writes the item, its replicas and every indexed path |
| Query in one partition | Depends on items and index entries scanned | Uses the index within one partition |
| Cross-partition query | Sum across every partition it visits | Fan-out to each physical partition |
| Larger items | Grows with size | More bytes to read, write and index |

Every response carries its cost in the `x-ms-request-charge` header (the SDKs expose it as `RequestCharge`). Log it from day one.

**ShopScale, month 6.** Jyoti's team partitioned carts, sessions and the other ten containers by `/merchantId`. Merchant `40017`, the giant, produced a large share of traffic, so one logical partition, and the physical partition it lived on, took most of the requests. The container had plenty of RU/s **in total**, but that one physical partition hit its share and returned **429 Too Many Requests**, while the others sat idle. Add the 12-container relational model with client-side joins, and the bill was **$25,000/month** with throttling on top. The redesign moved carts to a **hierarchical partition key**, `/tenantId` then `/userId`, so a giant tenant spreads across many partitions while queries for one tenant still go to a small set of them. The full analysis of hot partitions and key design is in [Tier 2](#db-interview-tier2) and [Chapter 7](#db-cosmos-partitioning).

```json
{
  "id": "cart-7f3a",
  "tenantId": "store-40017",
  "userId": "u-88412",
  "type": "cart",
  "lines": [
    { "sku": "TSHIRT-RED-M", "qty": 2, "unitPrice": 19.99 }
  ],
  "updatedAt": "2026-06-14T10:21:07Z"
}
```

**A good partition key:**

1. Has **high cardinality** (many distinct values).
2. Spreads **requests**, not just storage, evenly.
3. Appears in the **filter of your most frequent queries**, so they stay in one partition.
4. Keeps each logical partition **under 20 GB** for its lifetime.
5. Groups items you need to update **atomically** (transactions stop at the logical partition).

**What great candidates add:**
- Partition keys used to be permanent. **Changing a partition key is now GA** (announced June 2026), but it's still a data migration under the hood; design as if it were permanent.
- **Burst capacity** lets an idle partition briefly use accumulated unused throughput, and **priority-based execution** lets you mark background work as low priority so it's throttled first. Both are GA for provisioned throughput; neither fixes a bad key.
- `id` alone is a fine key for a pure key-value workload with no queries beyond point reads.
- The general shard-key reasoning is in [System Design: choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key); the RU capacity arithmetic is in [System Design: Cosmos DB request units](#sd-numbers/h-cosmos-db-request-units-ru-s).

**Red flags:**
- "Total RU/s is low, so we can't be throttled."
- Choosing a low-cardinality key like `/status` or `/country`.
- Choosing a key that none of the queries filter on.

**Interviewer follow-up:** *Total consumption is 30% of provisioned RU/s, yet you see 429s. Explain.*

**Answer:** Throughput is divided across physical partitions. If one partition receives most of the requests (a hot key such as `/merchantId` for a giant merchant), it exhausts **its** share and returns 429s, while the container-wide average looks low. Confirm it with the **Normalized RU Consumption** metric split by partition key range: one range near 100%, the rest low. The fix is a better key (high cardinality, synthetic or hierarchical), not more RU/s.

**Interviewer follow-up:** *Why is a point read so much cheaper than a query that returns the same single item?*

**Answer:** A point read uses `id` and partition key to go straight to the item: no query parsing, no index lookup. A query like `SELECT * FROM c WHERE c.id = 'cart-7f3a'` must be planned and run against the index, and if it doesn't include the partition key it fans out to every physical partition. Same item, several times the RUs, and higher latency. Rule: **if you know the `id` and the partition key, use `ReadItemAsync`.**

---

### Q15. Name Cosmos DB's five consistency levels and what each one promises.

**Short answer:** From strongest to weakest: **Strong** (linearizable: a read always sees the latest committed write), **Bounded staleness** (reads may lag by at most K versions or T time), **Session** (the **default**: within one session you read your own writes, in order, and never go backwards), **Consistent prefix** (you never see writes out of order, but you may see an old prefix) and **Eventual** (replicas converge eventually; reads can arrive out of order). Stronger levels cost more RUs for reads and add latency, especially across regions; weaker ones are cheaper and faster. The level is set on the account and can be relaxed per request.

**Full answer:**

The analogy: a live football score. **Strong** is being in the stadium. **Bounded staleness** is a TV feed guaranteed to be no more than 10 seconds behind. **Session** is your own phone: anything *you* posted, you'll see. **Consistent prefix** is a delayed replay that never shows a goal before the corner that led to it. **Eventual** is hearing scores from friends in whatever order the messages arrive.

```mermaid
flowchart LR
  S["Strong<br/>latest write, always"]
  B["Bounded staleness<br/>at most K versions or T behind"]
  SE["Session, the default<br/>read your own writes"]
  CP["Consistent prefix<br/>never out of order"]
  E["Eventual<br/>converges, any order"]
  S --> B --> SE --> CP --> E
```

| Level | Read your own writes? | Order guaranteed? | Typical cost and latency | ShopScale use |
|---|---|---|---|---|
| Strong | Yes | Yes, global | Highest; multi-region writes can't use it | Not used |
| Bounded staleness | Yes, within the bound | Yes | High | Not used |
| **Session** | Yes, within the session | Yes, within the session | Low | Carts, sessions, catalogue |
| Consistent prefix | No | Yes | Lower | Activity feeds |
| Eventual | No | No | Lowest | Recommendation counters |

**ShopScale, month 7.** A shopper added an item in one region and was routed to a second region on the next request; the cart looked unchanged. The team argued about moving to **Strong**. The real cause was that the two requests ran on **different stateless API instances**, each with its own Cosmos DB client, so the second request didn't carry the first one's **session token**. Session consistency was enough once the token travelled with the user (in a cookie or header) and the request went to a replica able to honour it. Strong would have added cross-region latency to every cart write for a problem it didn't need to solve. The full argument is in [Chapter 8](#db-cosmos-modeling), and the session-token mechanics are in [Tier 2](#db-interview-tier2).

**Where this fits.** These five levels sit on a spectrum that System Design explains in [CAP, PACELC and consistency models](#sd-consistency/h-cosmos-db-s-five-consistency-levels). The short link: Strong pays latency for consistency all the time (the "else" in PACELC), not just during partitions.

**What great candidates add:**
- **Session is the default** for a reason: it gives the guarantee users notice (seeing their own changes) at near-eventual cost.
- The session token is **per client and per partition**; stateless servers must pass it explicitly, or route a user's requests to the same client instance.
- You can **weaken** consistency per request (for example a background read at Eventual), but you can't strengthen it above the account default.
- Consistency levels are about **replicas**, not transactions. They don't add multi-item atomicity.

**Red flags:**
- "Use Strong to be safe."
- Not knowing which level is the default.
- Confusing Cosmos DB consistency levels with SQL isolation levels.

**Interviewer follow-up:** *What's the difference between Session and Consistent prefix in one sentence?*

**Answer:** Session guarantees that **you** see your own writes in order; Consistent prefix only guarantees that **everyone** sees writes in order, possibly an old prefix of them, so you might not see the write you just made.

**Interviewer follow-up:** *Why can't you use Strong with multi-region writes?*

**Answer:** Strong requires every read to see the latest committed write globally, which means a write must be agreed across regions before it's acknowledged. With multiple write regions accepting writes independently, that agreement isn't possible without giving up the low-latency local writes that multi-region writes exist to provide. Cosmos DB doesn't offer that combination; check the current docs for the exact rules on regions and levels.

---

### Q16. DTU vs vCore: how do you choose an Azure SQL Database purchasing model?

**Short answer:** The **DTU model** sells a blended bundle of CPU, memory and I/O in fixed sizes across **Basic, Standard and Premium** tiers. It's simple, but you can't scale CPU, memory or log rate independently, and you can't see which resource you're really buying. The **vCore model**, which Microsoft marks as **recommended**, lets you choose compute and storage separately, across **General Purpose, Business Critical and Hyperscale**, with **provisioned or serverless** compute, and it supports **Azure Hybrid Benefit** and **reservations**. Choose DTU only for small, simple, stable databases; choose vCore for anything you'll need to tune, grow or cost-optimise. One trap: once you move to **Hyperscale**, you can't move back to the DTU model.

**Full answer:**

The analogy: DTU is a set meal; you can only order "medium" or "large". vCore is à la carte: you pick the cores, the storage and the service level, and you can see the price of each.

| | DTU | vCore |
|---|---|---|
| What you buy | A blended unit of CPU, memory and I/O | vCores, memory per core, storage and I/O by tier |
| Tiers | Basic, Standard, Premium | General Purpose, Business Critical, Hyperscale |
| Serverless option | No | Yes (auto-scaling compute, with auto-pause on some tiers) |
| Licence savings | No | Azure Hybrid Benefit, reservations |
| Independent scaling | No | Compute and storage separately |
| Visibility | DTU percentage | CPU, data I/O and log write percentages against known limits |
| Recommended by Microsoft | No | Yes |

**ShopScale, week 1.** Orders ran on a **DTU Standard S3** database, sized in the company's first week when 100 DTUs looked like a lot. By the flash sale, `dbo.Orders` held about 18 million rows, and load jumped from 40 to 900 orders a second. `avg_log_write_percent` hit 100% while CPU sat at 70%. In the DTU model there was no way to buy "more log rate" without buying a bigger bundle of everything: the emergency scale-up from S3 to S7 at 20:22 helped CPU and barely moved the log. In week 2 the database moved to **vCore Hyperscale** with 8 vCores (illustrative), which made the limits explicit and the cost visible, and added **page servers**, a separate **log service** and **named replicas** (up to 30) for read scale-out as orders grow towards billions of rows. [Chapter 1](#db-storage-internals) walks through that decision.

```mermaid
flowchart LR
  D["DTU S3<br/>week 1, 18 million orders"]
  S7["DTU S7<br/>emergency scale-up, log still pinned"]
  GP["vCore General Purpose<br/>remote storage, balanced cost"]
  BC["vCore Business Critical<br/>rejected, size and scaling limits"]
  HS["vCore Hyperscale, 8 vCores<br/>week 2, page servers, log service"]
  D --> S7
  S7 --> GP
  S7 --> BC
  S7 --> HS
```

**How to choose inside vCore:**

| Tier | Pick it when | Watch out for |
|---|---|---|
| General Purpose | Most workloads; remote storage, balanced cost | Higher I/O latency than local SSD |
| Business Critical | Low-latency commits, high I/O, a built-in readable secondary | Cost per vCore |
| Hyperscale | Large or fast-growing databases, fast backups and restores, read scale-out | One-way door back to DTU; learn its architecture before you rely on it |

Serverless compute suits spiky or intermittent workloads (development, internal tools). For checkout, provisioned compute avoids warm-up surprises. Prices change and vary by region, so always use the pricing calculator; the cost model in general is covered in the upcoming Azure Services Field Guide track.

**What great candidates add:**
- DTU percentage is the **maximum** of its CPU, data I/O and log write components; `sys.dm_db_resource_stats` shows which one is the real ceiling.
- **Elastic pools** (both models) share resources across many small databases with uneven peaks, such as per-tenant databases.
- Azure SQL Managed Instance and SQL Server on an Azure VM are separate choices, driven by instance-level features and control, not by DTU vs vCore.
- **Private connectivity and identity** are part of the choice too: see [private endpoints and DNS](#az-private-endpoints-dns) and [managed identity to Azure SQL](#sec-managed-identity/h-2-azure-sql-contained-users-for-each-identity).

**Red flags:**
- "DTU is cheaper, so it's better for production."
- Scaling up the DTU tier repeatedly without checking which resource is the bottleneck.
- Moving to Hyperscale without knowing it's a one-way door from DTU.

**Interviewer follow-up:** *The database is at 100% DTU. What do you do before scaling up?*

**Answer:** Find which component is at 100%: `sys.dm_db_resource_stats` gives CPU, data I/O and log write percentages. Then find the queries driving it from Query Store. If it's CPU, look for scans and bad plans; if it's data I/O, look for missing indexes and buffer pool churn; if it's log write, look for page splits, wide indexes and chatty single-row commits. Scaling up buys time; fixing the top three queries often buys more.

**Interviewer follow-up:** *When would serverless be the wrong choice?*

**Answer:** For a latency-sensitive production workload with steady traffic. Serverless scales compute within a range and, where auto-pause applies, a paused database takes time to resume on the first connection, and the cache is cold after a scale-down. Steady workloads are usually cheaper and more predictable on provisioned compute with reservations.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| SQL Server page size? | 8 KB; an extent is 8 pages (64 KB). |
| PostgreSQL default block size? | 8 kB. |
| How deep is a B+ tree on a billion rows? | About 3–4 levels, so a seek is about 3–4 logical reads. |
| How many clustered indexes per table? | One; it *is* the table. |
| What does a non-clustered index point to? | The clustering key, or a RID on a heap. |
| Key lookup? | A trip back to the clustered index for columns the index lacks. |
| Key vs `INCLUDE` column? | Keys at every level, for seeks and order; includes at the leaf, for coverage. |
| Filtered index with `@param`? | Usually not used: the cached plan must suit any value. |
| SARGable rule? | Bare column on one side, computation on the other. |
| Seek vs scan? | Judge by reads and rows, not operator names. |
| Join for a small outer and an indexed inner? | Nested loops. |
| Join for big unsorted inputs? | Hash join, with a memory grant. |
| Histogram steps in SQL Server statistics? | Up to 200. |
| Default isolation in Azure SQL Database? | Read committed with RCSI on. |
| Default isolation in PostgreSQL? | Read committed, new snapshot per statement. |
| Anomaly that snapshot isolation still allows? | Write skew. |
| Where are PostgreSQL's old row versions? | In the table, as dead tuples, until vacuum. |
| WAL rule? | Log record durable before the data page and before commit returns. |
| Price at sale on an order line? | A snapshot, not redundancy. |
| Cost of a 1 KB point read in Cosmos DB? | 1 RU. |
| Physical partition limits? | Up to 10,000 RU/s and 50 GB. |
| Logical partition storage limit? | 20 GB. |
| Hierarchical partition key levels? | Up to 3. |
| Default Cosmos DB consistency level? | Session. |
| Five levels, strongest first? | Strong, Bounded staleness, Session, Consistent prefix, Eventual. |
| Recommended Azure SQL purchasing model? | vCore. |
| vCore tiers? | General Purpose, Business Critical, Hyperscale. |
| Back from Hyperscale to DTU? | Not possible. |

## Where to go next

- [Tier 2](#db-interview-tier2): parameter sniffing, PSP and OPPO, Query Store, implicit conversions, the covering-index write trade-off, RCSI, optimized locking, lock escalation, PostgreSQL MVCC and vacuum, HOT, GIN and BRIN, PgBouncer, partitioning, and Cosmos DB partition keys and RU tuning.
- [Tier 3](#db-interview-tier3): billion-row scale, deadlock forensics and zero-downtime migrations.
- [The ShopScale story](#db-story) and the [cheat sheet](#db-cheatsheet).
- Chapters: [storage internals](#db-storage-internals), [indexing](#db-indexing), [execution plans](#db-execution-plans), [concurrency](#db-concurrency), [PostgreSQL MVCC](#db-postgres-mvcc), [PostgreSQL scale](#db-postgres-scale), [Cosmos DB partitioning](#db-cosmos-partitioning), [Cosmos DB modelling](#db-cosmos-modeling), [schema migrations](#db-schema-migrations), [cloud migrations](#db-cloud-migrations).
- Related tracks: [System Design: storage engines](#sd-storage-engines), [System Design: consistency](#sd-consistency), [System Design: replication and sharding](#sd-replication-sharding), [Services: data ownership](#services-data), [Design Patterns: sharding and index table](#dp-sharding-index-static), [Security: SQL injection](#sec-owasp-web-api/h-4-injection-when-data-becomes-code).

## Sources

- Microsoft Learn, pages and extents architecture guide: https://learn.microsoft.com/sql/relational-databases/pages-and-extents-architecture-guide
- Microsoft Learn, index architecture and design guide: https://learn.microsoft.com/sql/relational-databases/sql-server-index-design-guide
- Microsoft Learn, statistics: https://learn.microsoft.com/sql/relational-databases/statistics/statistics
- Microsoft Learn, transaction locking and row versioning guide: https://learn.microsoft.com/sql/relational-databases/sql-server-transaction-locking-and-row-versioning-guide
- Microsoft Learn, the transaction log: https://learn.microsoft.com/sql/relational-databases/logs/the-transaction-log-sql-server
- Microsoft Learn, optimized locking: https://learn.microsoft.com/sql/relational-databases/performance/optimized-locking
- Microsoft Learn, Azure SQL Database purchasing models: https://learn.microsoft.com/azure/azure-sql/database/purchasing-models
- Microsoft Learn, Hyperscale architecture: https://learn.microsoft.com/azure/azure-sql/database/hyperscale-architecture
- PostgreSQL documentation, MVCC and transaction isolation: https://www.postgresql.org/docs/current/mvcc.html
- PostgreSQL documentation, write-ahead logging: https://www.postgresql.org/docs/current/wal-intro.html
- PostgreSQL documentation, planner statistics: https://www.postgresql.org/docs/current/planner-stats.html
- PostgreSQL 18 release announcement: https://www.postgresql.org/about/news/postgresql-18-released-3142/
- Azure Cosmos DB, partitioning overview: https://learn.microsoft.com/azure/cosmos-db/partitioning-overview
- Azure Cosmos DB, request units: https://learn.microsoft.com/azure/cosmos-db/request-units
- Azure Cosmos DB, consistency levels: https://learn.microsoft.com/azure/cosmos-db/consistency-levels
- Azure Cosmos DB, change partition keys GA: https://devblogs.microsoft.com/cosmosdb/change-partition-keys-in-azure-cosmos-db-is-now-generally-available/
- Alex Petrov, *Database Internals* (O'Reilly, 2019)
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017)
- Markus Winand, *Use The Index, Luke*: https://use-the-index-luke.com/
- Brent Ozar and Erik Darling, blog posts on key lookups, SARGability and statistics (general reference)
