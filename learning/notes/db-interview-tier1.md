---
title: Interview bank · Tier 1, indexing, plans, isolation and NoSQL basics
track: Databases in Depth
date: 2026-12-02
summary: Sixteen basic database questions. Pages, heaps and B+ trees. Clustered, covering and filtered indexes, SARGability, seeks, scans, joins and statistics. ACID, isolation levels, locks vs MVCC and the write-ahead log. Normalisation and SQL vs NoSQL. Request units, partition keys, Cosmos DB's five consistency levels and DTU vs vCore. Each has a ShopScale answer and interviewer follow-up questions.
---

"Is it bad to read a whole table?" Say yes, and the next question hurts. Say no, and it hurts too.

After these 16 questions, you don't need yes or no. You can say what the database really reads, what it costs, and how you'd prove it.

## Learning objectives

After reading this page, you'll be able to:

- Explain how SQL Server stores tables and indexes
- Read the difference between seeks, scans and join types
- Explain ACID, isolation levels and the write-ahead log
- Choose between SQL and NoSQL
- Explain request units, partition keys and consistency levels

## In short

This is part 1 of the Databases in Depth interview bank: **Q1–Q16**. It asks what every database interview starts with: **do you know what the engine (the database software) really does with your query?** It is not about the syntax (how you write it). It is about the pages (blocks of storage), the trees, the locks and the log.

The questions cover:

- storage: 8 KB pages, heaps, B+ trees, clustered and non-clustered indexes, key lookups, covering and filtered indexes;
- query plans (the steps the database chooses): SARGability, seeks vs scans, the three join types and statistics;
- transactions: ACID, isolation levels and their problems, locking vs MVCC, and the write-ahead log;
- modelling (designing data): normalisation vs denormalisation, and SQL vs NoSQL;
- Azure basics: Cosmos DB request units and partition keys, the five consistency levels, and the DTU vs vCore pricing models.

> **Aha!** A good Tier 1 answer always says **what the engine touches**. "Add an index" scores little. This scores very well: "The query does 500,000 key lookups. Each one reads about three pages of the clustered index. So it does 1.6 million logical reads to show three orders. A covering index turns that into one seek and a short range scan, 5 logical reads." Count the pages, and you sound like someone who has fixed it.

## How to use this tier

Don't learn the answers by heart. The interviewer changes one number, and the learned answer is wrong. Learn the five steps below.

### How answers are scored

"What does an index do?" asks Rahul.

"It makes queries faster," says the candidate.

"How much faster?"

"5 logical reads. Before, it was 1.6 million."

Now Rahul writes something down.

| What they score | What it sounds like when you get it right |
|---|---|
| **Mechanism** (how it works) | You describe pages, trees, locks, versions and log records, not just keywords. |
| **Numbers** | You quickly estimate reads, rows and depth, and say they are estimates. |
| **Cross-engine fluency** | You can say how Azure SQL, PostgreSQL and Cosmos DB each solve the same problem. |
| **Trade-offs** | Every index, isolation level and model choice has a cost, and you name it. |
| **Evidence** | You say how you would prove it: the plan, `SET STATISTICS IO`, `EXPLAIN (ANALYZE, BUFFERS)`, Query Store (saved query history), the RU charge header. |

### The answer framework

Use the same five steps for every question in all three tiers:

```mermaid
flowchart TB
  S["1 · Symptom<br/>What the user or the pager sees"]
  M["2 · Mechanism<br/>Pages, trees, locks, versions, log, RUs"]
  E["3 · Evidence<br/>Plan, reads, waits, RU charge"]
  F["4 · Fix and cost<br/>The change and what it makes worse"]
  G["5 · Guardrail<br/>How you stop it coming back"]
  S --> M --> E --> F --> G
```

For example, the symptom is a slow "My orders" page. The mechanism is 500,000 key lookups, and the evidence is 1.6 million logical reads. The fix is a covering index, and every new order pays a little for it.

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q16 | Storage, indexing, plans, isolation, WAL, modelling and NoSQL basics |
| [Tier 2](#db-interview-tier2) | Q17–Q38 | Parameter sniffing, Query Store, RCSI, lock escalation, PostgreSQL MVCC and vacuum, pooling, partitioning, Cosmos DB partition keys and RU tuning |
| [Tier 3](#db-interview-tier3) | Q39–Q56 | Billion-row scale, deadlock forensics and zero-downtime migrations |

"Which topic do I learn first?" asks the candidate.

"The top right corner," says Rahul. "Those problems are common, and they hurt."

For example, key lookups are there. A hot partition key does more damage, but you meet it less often.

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

For the story behind each answer, start with [the ShopScale story](#db-story). Keep the [cheat sheet](#db-cheatsheet) open.

> **Try this yourself:** answer the interviewer follow-ups first, before reading the full answer. If you can't, the full answer shows which part you were missing.

---

## Storage and indexes

On your screen, a table is a neat list. On the disk, it's a lot of 8 KB pages. So these four questions ask one thing: how many pages must the database open? For example, to find one order among billions, it opens about four.

### Q1. How does SQL Server store a table on disk? Explain pages, heaps and B+ trees.

> **The idea:** A database reads and writes fixed blocks called pages. A table is either a loose pile of them or a sorted tree.

**Short answer:** SQL Server stores everything in **8 KB pages** (blocks). Eight pages make an **extent** (64 KB). A table is one of two things:
- A **heap** (no clustered index). Rows sit on pages in no special order. Each row is found by a row identifier (RID): file, page and slot.
- A **clustered index**. This is a **B+ tree** (a sorted tree of pages) whose bottom level *is* the data, sorted by the clustering key.

A B+ tree has a root page, one or more middle levels and a leaf (bottom) level. Only the leaves hold rows. The leaves link to each other, so a range scan can move sideways.

Each page points to hundreds of pages below it (fan-out). So even a billion-row table is only about four levels deep. Pages are read into the **buffer pool** (the memory cache).

A read from memory is a *logical* read. A read that must first go to disk is a *physical* read.

**Full answer:**

Think of a library.
- **Pages** are shelves: fixed size, numbered, and the unit you carry around.
- A **heap** is a library where books go on any shelf with space. Putting them away is fast. Finding "all books by this author" is painful.
- A **clustered index** is a library sorted by book number. A **card catalogue** (the upper levels of the tree) tells you which aisle, then which shelf.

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

**Inside one page.** Each 8 KB page has a 96-byte header, the rows, and a **slot array** at the end that points to where each row starts. Rows do not need to be physically in key order.

The slot array is kept in order instead. One row can hold up to 8,060 bytes on the page (fixed and variable-length data). Larger values move to row-overflow or LOB (large object) pages.

**How deep is the tree?** In the interview, do this maths out loud, and say it is an estimate:

| Level | Entries per page (illustrative) | Rows reachable |
|---|---|---|
| Leaf | about 40 order rows of 200 bytes | 40 |
| 1 intermediate | about 500 keys of 16 bytes | 20,000 |
| 2 intermediate | about 500 | 10 million |
| Root | about 500 | 5 billion |

So finding one order among billions takes about **four logical reads**. That is why a seek feels free, and why a scan of the same table hurts.

**ShopScale, week 1.** `dbo.Orders` was clustered on a random `uniqueidentifier` (GUID).
- During the flash sale (a short, busy discount), every insert went to a random leaf page.
- When a page was full, SQL Server did a **page split**. It added a new page, moved about half the rows, and fixed the pointers.
- Every split is fully written to the log.
- Rahul's numbers showed pages only about 60% full. The log write rate was at the DTU S3 limit. The buffer pool kept reading old pages back in, because random inserts touch the whole index, not just the newest end.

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

**Other engines, briefly.**
- In PostgreSQL, every table is a heap of 8 kB blocks. Every index, including the primary key, is a separate B-tree pointing at a tuple id (block and position). There is no clustered index that stays sorted.
- In Cosmos DB you never see pages. Items live in **logical partitions** grouped onto **physical partitions** (machines' share of data). You pay in request units, not page reads.

Storage details are in [Chapter 1](#db-storage-internals). The B-tree vs LSM-tree comparison is in the [storage engines chapter of System Design](#sd-storage-engines/h-7-b-trees-the-library-card-catalogue).

**What great candidates add:**
- **Logical reads are how you measure cost.** `SET STATISTICS IO ON` shows logical and physical reads per table. Tuning is mostly "make that number smaller".
- The clustered index leaves are linked both ways, so `ORDER BY OrderId DESC` can read backwards without sorting.
- **Fill factor** leaves space on leaf pages for random inserts, but then there are more pages to read. It treats the sign of the problem. A better key treats the cause.
- `sys.dm_db_index_physical_stats` shows page density (how full) and fragmentation. Half-empty pages waste buffer pool memory. On modern storage that matters more than "fragmentation %".
- Heaps have **forwarded records**. An updated row that no longer fits moves away and leaves a pointer, so reads take an extra hop.

**Red flags:**
- "A B-tree is a binary tree." (Fan-out is hundreds, not two.)
- "The clustered index is a copy of the table." (It *is* the table.)
- "Heaps are always bad." (They are fine for staging, meaning temporary loading tables, and bulk loads.)
- No idea what size a page is.

**Interviewer follow-up:** *Why did the random GUID key cause log growth, not just slow inserts?*

**Answer:** Because a page split is logged.
- A key that only goes up adds to the last page. One insert writes about one row to the log.
- A random key splits a full page in the middle of the index. The log records the new page, every moved row, and pointer changes on the neighbour and parent pages.
- With thousands of inserts a second in a flash sale, the log write rate becomes the limit, not the CPU.

The fix is a small, always-increasing clustering key, such as a `bigint IDENTITY` (auto number) `OrderId`. Keep the GUID as a unique non-clustered column for the public API. If clients must create the GUID, make it time-ordered (a UUIDv7 style value), so inserts land near the end.

**Interviewer follow-up:** *Roughly how many reads does a single-row lookup by primary key cost on a 1-billion-row table, and what changes on PostgreSQL?*

**Answer:** About three or four logical reads on SQL Server: root, one or two middle levels, then the leaf. The leaf holds the whole row because it is the clustered index. On PostgreSQL it is the B-tree depth (also three or four) **plus one heap fetch**, because the index stores only the key and a tuple id.

The row is in the heap. An index-only scan can skip the heap fetch, but only when the visibility map says every row on the page is visible to all.

**Interviewer follow-up:** *When would you deliberately choose a heap?*

**Answer:** For a staging table that is bulk loaded, read fully once, then emptied. An example is the nightly import of marketplace payouts. Inserts into a heap are cheap, logging can be very small in the right conditions, and there is no tree to maintain.

Do not use heaps for tables that are updated in place (forwarded records) or read by key (RID lookups and full scans).

---

### Q2. What's the difference between a clustered and a non-clustered index, and what is a key lookup?

> **The idea:** One index is the table itself. Others are separate sorted copies that may send you back to the table.

**Short answer:** The **clustered index** is the table itself, stored as a B+ tree sorted by the clustering key. There can be only one. A **non-clustered index** is a separate B+ tree.

It holds its key columns and any `INCLUDE` columns (extra stored columns). It also holds a **row locator** that points to the row. This is the clustering key, or the RID on a heap. Sometimes a query needs a column that is not in the non-clustered index.

Then SQL Server goes to the clustered index for each matching row. This is a **key lookup** (or **RID lookup** on a heap). A few lookups are fine. Hundreds of thousands make a classic slow query.

**Full answer:**

Think of a book. The clustered index is the book itself. The non-clustered index is the index at the back. It gives a page number. For more than the word, you turn to that page. Once is quick. 500,000 times means reading the book many times over.

**ShopScale, month 1.** The "My orders" page ran this query for one shopper's in-progress orders. `dbo.Orders` had about 31 million rows:

```sql
SELECT o.OrderId, o.OrderDate, o.TotalAmount, o.Status, o.ItemCount
FROM dbo.Orders AS o
WHERE o.CustomerId = @CustomerId
  AND o.Status IN ('Paid', 'Packed', 'Shipped')
  AND YEAR(o.OrderDate) = YEAR(SYSUTCDATETIME())
ORDER BY o.OrderDate DESC;
```

The optimizer (the part that chooses the plan) picked `IX_Orders_Status_OrderDate` on `(Status, OrderDate)`, which was built for a delivery dashboard. The plan was:
1. An **Index Seek** (jump into the index) on the three status values.
2. A **Nested Loops** join into a **Key Lookup (Clustered)** for `CustomerId`, `TotalAmount` and `ItemCount`.
3. A **Filter** on `CustomerId`.

The seek returned about 500,000 in-progress orders from the whole marketplace. That means 500,000 lookups of about three reads each: **about 1.6 million logical reads** to return three rows.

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

**Why the optimizer did not just scan.** For a small result, a seek plus a few lookups is cheaper than a scan. For a huge one, a clustered scan is cheaper.
- The optimizer chooses using **statistics** (see [Q7](#db-interview-tier1/h-q7-what-are-statistics-and-how-do-stale-statistics-cause-bad-plans)).
- The point where it moves from lookups to a scan is called the **tipping point**. It is a surprisingly small part of the table.
- Here `YEAR(OrderDate)` was non-SARGable, meaning the index could not use it ([Q4](#db-interview-tier1/h-q4-what-does-sargable-mean-give-examples-of-predicates-that-break-it-and-how-you-rewrite-them)). It hid the column from the histogram. So the optimizer guessed about 1,500 rows, not 500,000.
- The real problem was that both plans were bad. One read 1.6 million pages one at a time. The other read all 31 million rows.

**The fix** is a date range on the column itself, plus a covering index ([Q3](#db-interview-tier1/h-q3-what-are-covering-and-filtered-indexes-and-when-would-you-use-each)) with the columns in the right order:

```sql
CREATE INDEX IX_Orders_CustomerId_OrderDate
ON dbo.Orders (CustomerId, OrderDate DESC)
INCLUDE (Status, TotalAmount, CurrencyCode, MerchantId, ItemCount, OrderId)
WITH (ONLINE = ON);
```

Now the query is one seek to the shopper's first row, then a short read in order. No lookups, no sort: **5 logical reads** instead of 1.6 million.

**The clustering key is inside every non-clustered index.** That is why its choice matters so much:

| Property | Why it matters |
|---|---|
| **Narrow** (small) | It is copied into every non-clustered index row. A 16-byte GUID in ten indexes costs far more than an 8-byte `bigint`. |
| **Unique** | If not, SQL Server adds a hidden 4-byte **uniquifier** to duplicates. |
| **Static** (does not change) | Changing it moves the row and updates every non-clustered index. |
| **Ever-increasing** | Inserts go at the end instead of splitting pages in the middle. |

**Other engines.**
- PostgreSQL has no clustered index kept in order. Every index points at a heap tuple id. So each non-index-only lookup is a "heap fetch", like a key lookup. `CLUSTER` reorders the heap once, but the order is not kept and it takes a heavy lock.
- Cosmos DB has no lookups. The cheapest read is a **point read** by `id` plus partition key. Queries use its inverted index (from values to items).

See [Chapter 2](#db-indexing). System Design's [Q11 on how an index works](#sd-interview-tier1/h-q11-how-does-a-database-index-work-and-what-does-it-cost) is a one-page introduction.

**What great candidates add:**
- The plan's **Key Lookup operator's Output List** shows exactly which columns caused it. Those are what you `INCLUDE`.
- The **primary key and the clustered index are separate choices**. The primary key can be non-clustered on a GUID, with the cluster on a `bigint` or `(CustomerId, OrderDate)`.
- A lookup also costs **locks**. Under locking read committed, each lookup takes and releases a shared lock on the row.
- Missing-index DMVs (system views) and plan hints are suggestions, not designs. They ignore existing indexes, write cost and column order.

**Red flags:**
- "A non-clustered index stores the physical disk address." (On a clustered table it stores the clustering key.)
- "The primary key has to be the clustered index."
- "Just add another index" without asking about write volume.

**Interviewer follow-up:** *How do you find key lookups across the whole workload, not just one query?*

**Answer:** Start with **Query Store**: the top queries by logical reads and by total CPU over the last day. Open each plan and look for Key Lookup or RID Lookup with a high actual row count.

For many queries, search saved plan XML for `Lookup="1"` in `sys.dm_exec_query_plan`. Use it only as a short list to review. The fix is usually to widen an existing index, not to add a new one.

**Interviewer follow-up:** *Why is `(CustomerId, OrderDate)` better than `(OrderDate, CustomerId)` for this query?*

**Answer:** The query matches `CustomerId` exactly and sorts on `OrderDate`.
- With `CustomerId` first, one customer's orders sit together, already sorted by date. The engine jumps to the customer and reads them in order.
- With `OrderDate` first, one customer's orders are spread across all dates. The engine would have to scan and filter.

The rule: **columns matched with equals first, then the range or sort column**.

---

### Q3. What are covering and filtered indexes, and when would you use each?

> **The idea:** One kind of index holds everything a query needs. Another kind holds only the rows you care about.

**Short answer:**
- A **covering index** holds every column the query needs, so the engine never goes back to the table. Key columns do the search and sort. `INCLUDE` columns are stored only at the leaf level.
- A **filtered index** (SQL Server) or **partial index** (PostgreSQL) indexes only rows that match a `WHERE` condition, such as open orders. It is smaller, cheaper to keep and has more accurate statistics. But the optimizer uses it only when the query's condition is surely inside the filter.

**Full answer:**

For covering: a phone book with name, number *and* address means you never look anywhere else. For filtered: a separate short list of "people who owe us money", instead of a mark on every entry in the full phone book.

**Key columns vs `INCLUDE` columns.**

| | Key columns | `INCLUDE` columns |
|---|---|---|
| Stored at | Every level of the tree | Leaf level only |
| Used for | Seeking, range scans, ordering, uniqueness | Returning values without a lookup |
| Size limit | Limited total key size (check the current docs) | Not counted towards the key size |
| Cost of updating | Can move the row within the index | Updates the leaf row in place |

**ShopScale's filtered index.** The warehouse workers kept checking for orders waiting to be packed:

```sql
SELECT TOP (100) OrderId, WarehouseId, CreatedAt
FROM dbo.Orders
WHERE Status = 'Paid' AND WarehouseId = @WarehouseId
ORDER BY CreatedAt;
```

At any moment, only about 0.1% of orders are `Paid`. A full index on `(Status, WarehouseId, CreatedAt)` would hold every old order. A filtered index holds only the live queue:

```sql
CREATE INDEX IX_Orders_PaidQueue
ON dbo.Orders (WarehouseId, CreatedAt)
INCLUDE (Status)
WHERE Status = 'Paid'
WITH (ONLINE = ON);
```

It is tiny, stays in memory, and its statistics describe only the queue, so estimates are accurate. Adding `Status` to `INCLUDE` is a known trick that helps the optimizer match the filter in some plans.

PostgreSQL's version:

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

**The cost.** Every index is a second, sorted copy of some columns. Every insert writes to it. Every change to its columns changes it.

Every delete removes from it. All of this goes through the transaction log. This is the topic of the most important follow-up in this bank, [the covering-index write trade-off in Tier 2](#db-interview-tier2).

**In Cosmos DB** you do not build covering indexes. By default, every property path is indexed. You control cost with the **indexing policy**: leave out paths you never filter on, and add **composite indexes** (several properties) for `ORDER BY` on several properties. More in [Chapter 8](#db-cosmos-modeling).

**What great candidates add:**
- A filtered index is not used by a condition with a **parameter**, like `WHERE Status = @Status`. The saved plan must work for any value of `@Status`. Use a fixed value, `OPTION (RECOMPILE)`, or a separate code path.
- Filtered indexes need certain `SET` options (such as `QUOTED_IDENTIFIER ON`) on sessions that change the table, or the changes fail. Old client libraries and some tools hit this.
- **Filtered statistics** go out of date in a special way. The update limit counts changes to the whole table, not just the filtered rows.
- PostgreSQL also has `INCLUDE` (since version 11), and partial indexes are common there; see [Tier 2](#db-interview-tier2).

**Red flags:**
- "I `INCLUDE` every column so every query is covered." (That's a second copy of the table with all the write cost.)
- Not knowing the difference between key and included columns.
- Recommending a filtered index for a parameterised query without mentioning the plan-reuse problem.

**Interviewer follow-up:** *A developer added `INCLUDE` with fifteen columns to cover a reporting query. What do you check?*

**Answer:**
1. How often does the report run, compared with how often those fifteen columns change? If it runs hourly, but checkout updates `Status` and `Total` thousands of times a minute, the index costs more than it saves.
2. How big is it? Check pages with `sys.dm_db_partition_stats`. Is it pushing busy data out of memory?
3. Could the report run on a **readable secondary** (read-only copy) or a named replica? Then it does not slow the main database's writes.

Often the right answer is a smaller index and a few lookups, or moving the report.

**Interviewer follow-up:** *Why might the optimizer ignore your filtered index even when the literal matches?*

**Answer:** Three common reasons.
- The query's condition is not surely inside the filter. For example, the index says `Status = 'Paid'` and the query says `Status IN ('Paid', 'Packed')`.
- The query is parameterised, including automatically by the database (simple or forced parameterisation).
- Its statistics are old, so the optimizer thinks another choice is cheaper.

Check the plan's warnings and the "unmatched indexes" information in the plan XML.

---

### Q4. What does SARGable mean? Give examples of predicates that break it and how you rewrite them.

> **The idea:** An index can only jump to a value if the column is left as it is. Do the calculation on the other side.

**Short answer:** **SARGable** (Search ARGument-able) means the condition can become an **index seek range** on the column. The rule: leave the indexed column **alone** on one side, and do all the calculation on the other side.
- `WHERE YEAR(OrderDate) = 2026` hides the column inside a function. The engine must calculate it for every row: a scan.
- `WHERE OrderDate >= '2026-01-01' AND OrderDate < '2027-01-01'` is a seek.

Other things that break it: a wildcard at the start, maths on the column, `ISNULL(col, ...)`, automatic type conversion of the column, and `OR` across different columns.

**Full answer:**

Think of a dictionary, sorted by spelling. "Find words starting with *ca*" is easy: open at *ca*. "Find words whose third letter is *t*" means reading every page. The dictionary is sorted, but the sorting cannot answer that question.

**ShopScale, month 1.** The finance export ran:

```sql
SELECT OrderId, Total
FROM dbo.Orders
WHERE YEAR(OrderDate) = 2026 AND MONTH(OrderDate) = 3;
```

There was an index on `OrderDate`, but the plan scanned all 31 million rows. The index was sorted by `OrderDate`, not by `YEAR(OrderDate)`. The rewrite was a range that includes the start and excludes the end:

```sql
SELECT OrderId, Total
FROM dbo.Orders
WHERE OrderDate >= '2026-03-01' AND OrderDate < '2026-04-01';
```

The result is the same, with an index seek and about 1/50th of the reads.

| Non-SARGable | SARGable rewrite |
|---|---|
| `YEAR(OrderDate) = 2026` | `OrderDate >= '2026-01-01' AND OrderDate < '2027-01-01'` |
| `Total * 1.2 > 120` | `Total > 100` |
| `ISNULL(DiscountCode, '') = ''` | `DiscountCode IS NULL OR DiscountCode = ''` (and check the plan) |
| `LEFT(Sku, 3) = 'ABC'` | `Sku LIKE 'ABC%'` |
| `Email LIKE '%@example.com'` | Store the domain in its own indexed column, or use full-text or trigram (three-letter pieces) search |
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

**When you cannot change the query** (a tool from another company, or code made by an ORM), index the expression itself. In SQL Server, use a **persisted computed column** (a saved calculated column) with an index. In PostgreSQL, use an **expression index**:

```sql
-- SQL Server
ALTER TABLE dbo.Customers ADD EmailLower AS LOWER(Email) PERSISTED;
CREATE INDEX IX_Customers_EmailLower ON dbo.Customers (EmailLower);
```

```sql
-- PostgreSQL
CREATE INDEX CONCURRENTLY ix_customers_email_lower ON shop.customers (lower(email));
```

**Implicit conversion** (automatic type change) is the most hidden problem, because the query looks fine. If a `varchar` column is compared with an `nvarchar` parameter, SQL Server converts the *column*, because `nvarchar` has higher priority. That was half of Amit's month-2 crisis. The full story is in [Tier 2](#db-interview-tier2) and [Chapter 3](#db-execution-plans).

**In Cosmos DB** this shows up as RU cost. Some system functions on a property use the index well (for example `STARTSWITH`). Others scan the index and raise the RU charge.

The safe method is to **store the value in the form you search it**, for example a lowercase copy of the email. Check the current docs for which functions use the index.

**What great candidates add:**
- **Ranges with `>=` start and `<` next start** avoid an end-of-day bug with `datetime2` precision that `BETWEEN '...' AND '... 23:59:59'` has.
- SQL Server happens to seek on `CAST(OrderDate AS date) = @d`. Do not rely on special cases. Write the range.
- A search with a wildcard at the start needs a different index: full-text search in SQL Server, or a trigram GIN index (`pg_trgm`) in PostgreSQL.
- SARGability also affects **estimates**. A function on a column usually makes row estimates guesses, which hurts the rest of the plan.

**Red flags:**
- "The index is on `OrderDate`, so any filter on `OrderDate` uses it."
- Fixing every non-SARGable query by adding an index hint (forcing an index).
- Never having looked at whether a plan shows a seek or a scan.

**Interviewer follow-up:** *Is `WHERE Sku LIKE 'ABC%'` SARGable? What about `WHERE Sku LIKE @pattern`?*

**Answer:** `LIKE 'ABC%'` is SARGable: a fixed start becomes a range seek from `'ABC'` to the next start. `LIKE @pattern` depends on the value when it runs. SQL Server can build a range from the parameter.

But the plan is made for the first value it saw. So a later `'%ABC'` value gets a seek-style plan that must read everything. This is related to parameter sniffing.

**Interviewer follow-up:** *How do you find non-SARGable predicates in a plan?*

**Answer:**
- Look for an **Index Scan** or **Clustered Index Scan** with a **Predicate** (a filter applied after reading), not a **Seek Predicate**. This matters most when rows read are far more than rows returned.
- In SQL Server's plan properties, compare "Number of Rows Read" with "Actual Number of Rows".
- Another sign: `CONVERT_IMPLICIT` on the column side, or a plan warning that type conversion affects estimates or seeking.
- In PostgreSQL, `EXPLAIN (ANALYZE, BUFFERS)` shows `Rows Removed by Filter` on a `Seq Scan` (full table read).

---
## Plans, joins and statistics

You say what you want, and the database decides how to get it. To decide, it guesses the number of rows. For example, it once guessed 9,000 rows, and there were more than 600,000. All three questions here come back to that guess.

### Q5. What's the difference between an index seek and an index scan? Is a scan always bad?

> **The idea:** A seek jumps to a range and a scan reads everything. Which is better depends on how much you need.

**Short answer:** A **seek** uses the B+ tree to jump to the first matching key and reads only the matching range. A **scan** reads every leaf page of an index or table from one end to the other (or until a `TOP` is filled).

Neither is good or bad by itself. A scan is right when the query needs much of the table, the table is small, or for reporting on a columnstore (data stored by column). It is wrong when it reads millions of rows to return ten. Watch **rows read vs rows returned**, and **logical reads**.

**Full answer:**

A seek is using a book's back index to go to page 212. A scan is reading the whole book. For one fact, the index wins. To summarise the whole book, reading in order is faster than jumping to every page through the index.

```mermaid
flowchart LR
  subgraph Seek["Index Seek"]
    S1["Root"] --> S2["Intermediate"] --> S3["First matching leaf"] --> S4["Read range, then stop"]
  end
  subgraph Scan["Index Scan"]
    C1["First leaf page"] --> C2["Next leaf page"] --> C3["... every page ..."] --> C4["Last leaf page"]
  end
```

**Five plan shapes to know:**

| Operator | What it means | Usually good when |
|---|---|---|
| Index Seek, small range | Walk down the tree plus a short range | Precise lookups in a live (OLTP) app |
| Index Seek, huge range | Jump to the start, then read most of the index | It is really a scan in disguise. Check the rows read |
| Index Scan with `TOP` | Read in index order and stop early | The order matches `ORDER BY` |
| Clustered Index Scan | Read the whole table | Reports, small tables, most rows needed |
| Columnstore Index Scan | Read compressed column blocks, skip blocks using their min and max | Analysis and totals |

**ShopScale's surprise.** In month 1, Rahul found that the *slowest* order-history query had a seek, and one of the *fastest* dashboard queries had a scan.
- The seek was on `IX_Orders_Status_OrderDate` for one shopper's in-progress orders. It returned 500,000 rows, then did 500,000 key lookups, to give three rows ([Q2](#db-interview-tier1/h-q2-what-s-the-difference-between-a-clustered-and-a-non-clustered-index-and-what-is-a-key-lookup)).
- The scan was on a 30-row list of warehouses, which fits on one page.

He wrote on the team wiki: **"seek" in the plan proves nothing; the reads do.**

**How to measure:**

```sql
SET STATISTICS IO, TIME ON;

SELECT OrderId, Total
FROM dbo.Orders
WHERE OrderDate >= '2026-03-01' AND OrderDate < '2026-04-01';

-- Messages tab, illustrative:
-- Table 'Orders'. Scan count 1, logical reads 41250, physical reads 0, read-ahead reads 0
```

In PostgreSQL, use `EXPLAIN (ANALYZE, BUFFERS)`:
- `Index Scan`: walk the B-tree, then fetch from the heap.
- `Index Only Scan`.
- `Bitmap Heap Scan`: collect row ids first, then read the heap in disk order. It is the middle choice between "a few rows" and "most rows".
- `Seq Scan`.

Reading plans is covered in [Chapter 3](#db-execution-plans).

**What great candidates add:**
- Scans use **read-ahead**: reading large pieces in order. So reading 30% of a table by scan can be faster than 30% by random lookups.
- A **range scan** shows as a "seek" in SQL Server. "Seek" says how the step starts, not how much it reads.
- On a scan, look for a filter applied after reading, and a big gap between "Number of Rows Read" and "Actual Number of Rows".
- **Columnstore** makes scans the *planned* way to read for reporting. It is a different storage format, not a slow B-tree.

**Red flags:**
- "Scans are always bad; force a seek with a hint."
- Judging a plan by the operator names alone, without reads or row counts.
- Not knowing that estimated and actual plans can differ.

**Interviewer follow-up:** *The optimizer picks a scan where you expected a seek. What are the likely reasons?*

**Answer:**
- The condition is not SARGable (a function or automatic conversion on the column).
- No index has a **first** column that matches the condition.
- The estimate says many rows match, so lookups would cost more than a scan. This may be true, or statistics may be old or uneven.
- The index does not cover the query, and lookups seemed too costly.

Check estimated vs actual rows first. If they are far apart, the problem is statistics, not the index.

**Interviewer follow-up:** *When would you deliberately accept a scan on a large table?*

**Answer:** For a nightly total that needs every row from the last day of a 2-billion-row table. A scan of one partition, or a columnstore scan that skips blocks, beats any B-tree plan. Also for a small busy table of a few pages, where a scan needs fewer reads than walking the tree plus lookups.

The point is to scan **on purpose**, knowing the reads in advance.

---

### Q6. Explain nested loops, hash and merge joins. When does the optimizer pick each?

> **The idea:** There are three ways to match two sets of rows. The best one depends on their size and sort order.

**Short answer:**
- **Nested loops**: take each row from the first (outer) input and find matches in the second (inner) input. Great when the outer side is small and the inner side has an index on the join column.
- **Hash join**: build a lookup table in memory from the smaller input, then check every row of the larger one against it. Great for large unsorted inputs with no useful index. It needs a **memory grant** (memory given to the query). If too small, it spills to tempdb (temporary database on disk).
- **Merge join**: walk two inputs already **sorted on the join column** together, like a zip. Very cheap if both arrive sorted, costly if they must be sorted first.

The choice depends on estimated row counts, indexes, sort order and memory.

**Full answer:**

Examples from daily life:

- **Nested loops** is a receptionist who looks up each visitor on a short list in the staff directory. Fast for five visitors, silly for five million.
- **Hash join** is like sorting one pile of letters into boxes by surname (the build). Then you check the right box for each letter in the second pile (the probe).
- **Merge join** is two people with alphabetical lists, reading down together and calling out matches.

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
| Hash | Size of both inputs, plus memory for the build side | A memory grant | A too-low estimate of the build side spills to tempdb |
| Merge | Size of both inputs, if already sorted | Both inputs sorted on the key | An extra Sort step on a huge input |

**ShopScale, month 2.** The checkout summary joined `dbo.Orders` to `dbo.OrderLines`.
- For a small merchant (seller), such as a florist with 14 open orders, the optimizer chose nested loops into an index on `dbo.OrderLines`. It ran in a few milliseconds.
- Automatic plan correction then forced that plan. Merchant `40017` started a flash promotion.
- About 600,000 orders went into those nested loops: 2.4 million seeks into `OrderLines`.
- A hash join would have read `OrderLines` once.

The right join existed. The plan had been chosen for a different parameter value. That is parameter sniffing, which starts [Tier 2](#db-interview-tier2).

**Adaptive joins.** In SQL Server, for some queries, an **Adaptive Join** waits to see how many rows the build side gives before choosing hash or nested loops. It helps, but not for every plan. Check the current docs for when it applies.

**PostgreSQL** has the same three: `Nested Loop`, `Hash Join` and `Merge Join`. `work_mem` works like the memory grant. A hash that exceeds it uses several batches on disk, shown as `Batches: 8` in `EXPLAIN ANALYZE`.

**Cosmos DB** has no joins between items. Its `JOIN` keyword is a **self-join inside one item**, for example over a list of order lines. Joins between documents happen in your code, or you copy data together (denormalise). See [Q12](#db-interview-tier1/h-q12-when-do-you-normalise-and-when-do-you-denormalise) and [Q13](#db-interview-tier1/h-q13-sql-vs-nosql-how-do-you-choose-and-what-actually-changes-under-the-hood).

**What great candidates add:**
- The **inner side of nested loops runs once for each outer row**. So check "Number of Executions" on the inner step.
- Hash joins **block while building**: no row comes out until the build finishes. This matters for `TOP` queries and streaming results.
- A **spill warning** on a hash or sort means the memory grant was too small, usually from a low estimate. Recent versions adjust the grant on later runs (memory grant feedback).
- The order of joins matters as much as the join type. With many tables, the optimizer tries only some orders.

**Red flags:**
- "Hash joins are bad, so I force `LOOP JOIN`."
- No mention of row estimates when explaining the choice.
- Believing Cosmos DB's `JOIN` joins two containers.

**Interviewer follow-up:** *A plan shows a nested loops join with an estimated 1 row on the outer side and 2 million actual rows. What happened and what do you do?*

**Answer:** The row estimate was very wrong. So the optimizer chose a join that is good only for tiny inputs. Causes:
- old or missing statistics;
- a non-SARGable condition, or two related conditions;
- a table variable (old versions guess one row);
- a plan saved for a different parameter value.

Fix the estimate instead of forcing a join: update statistics, rewrite the condition, use a temp table with statistics, or fix the sniffing. A join hint (forcing a join type) is the last choice, because it freezes one decision while data keeps changing.

**Interviewer follow-up:** *Why might a merge join include a Sort operator, and is that a problem?*

**Answer:** A merge join needs both inputs sorted on the join key. If one comes from an index in a different order, the optimizer adds a Sort, which uses memory and can spill to disk.

For small inputs that is fine. For large ones, provide an index with the right order, or let a hash join do it.

---

"The database chose the wrong join," says the candidate. "Can I force the right one?"

"You can," says Rahul. "Next month the data is different, and your order is still there."

"Then I'd like to know why it guessed so badly."

"That's my next question."

### Q7. What are statistics, and how do stale statistics cause bad plans?

> **The idea:** The optimiser guesses row counts from summaries of your data. If those are old, the guesses and the plan go wrong.

**Short answer:** **Statistics** are small summaries of how values are spread in one or more columns. They include:
- a **histogram** (a chart of value ranges) of up to 200 steps on the first column;
- **density** (how unique the values are);
- the row count when they were built.

The optimizer uses them to guess how many rows each step will produce. Every choice depends on those guesses: seek or scan, join type, memory grant. When data changes a lot, the guesses are wrong, so the plan is wrong.

Statistics update automatically after enough changes. But "enough" can be millions of rows on a big table. Always-increasing keys like `OrderDate` are the classic trap.

**Full answer:**

Statistics are like a population survey. If a city plans bus routes from a ten-year-old survey, buses go to empty areas and new areas get no stop. The planner is not stupid. The information is old.

**What is inside.** `DBCC SHOW_STATISTICS` shows:
- the header (rows, rows sampled, last updated);
- the density values;
- the histogram: up to 200 steps. Each has a top value (`RANGE_HI_KEY`), the rows equal to it, the rows between it and the previous step, and the number of different values in that range.

```sql
DBCC SHOW_STATISTICS ('dbo.Orders', 'IX_Orders_MerchantId_Status_CreatedAt') WITH HISTOGRAM;

SELECT s.name, sp.last_updated, sp.rows, sp.rows_sampled, sp.modification_counter
FROM sys.stats AS s
CROSS APPLY sys.dm_db_stats_properties(s.object_id, s.stats_id) AS sp
WHERE s.object_id = OBJECT_ID('dbo.Orders');
```

**ShopScale, month 2.** The checkout search filtered recent orders by `CreatedAt`.
- Statistics on `IX_Orders_MerchantId_Status_CreatedAt` were refreshed at 02:00 from a small sample.
- Merchant 40017 started a flash promotion at 11:00. Every new order was **past the histogram's last step**.
- The optimizer guessed about 9,000 recent rows. There were over 600,000.
- Even the plan built for this giant merchant got memory for only 9,000 rows, so its hash join spilled to tempdb.

Rahul's `modification_counter` query showed how many rows had changed since that update.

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

**When do statistics update automatically?** When enough changes have happened and a query next needs them. Modern compatibility levels use a changing limit that grows more slowly than the old "20% of the table". On billion-row tables it is still many changes.

Updates can be **synchronous** (the query waits) or **asynchronous** (the query uses the old statistics, and a background task refreshes them). Check the current docs for the exact formula for your version.

**The fixes, in order:**

1. Make sure `AUTO_CREATE_STATISTICS` and `AUTO_UPDATE_STATISTICS` are on (they are by default).
2. For tables with increasing keys and many changes, schedule `UPDATE STATISTICS ... WITH SAMPLE` or `FULLSCAN` on the key statistics only, not a job on everything.
3. Think about `AUTO_UPDATE_STATISTICS_ASYNC` for OLTP (live app databases), so an update never stops a checkout query.
4. Use `PERSIST_SAMPLE_PERCENT` so your chosen sample rate is not replaced by a later automatic update.

**PostgreSQL** keeps statistics in `pg_statistic`, readable through the `pg_stats` view: most common values, a histogram, the share of nulls and a correlation figure.
- `ANALYZE` builds them, and autovacuum runs it automatically.
- `default_statistics_target` (or per column, `ALTER TABLE ... SET STATISTICS`) sets the detail.
- `CREATE STATISTICS` adds extra statistics for related columns.
- Since PostgreSQL 18, `pg_upgrade` keeps planner statistics, so a major upgrade no longer starts with none.

**Cosmos DB** has no optimizer statistics like this. Its query engine uses the index, and cost shows directly as RU per query.

**What great candidates add:**
- **Related columns** fool the optimizer. `City = 'Pune' AND PostCode LIKE '411%'` is guessed as if the two were unrelated. Statistics on several columns help.
- An index **rebuild** updates its statistics with a full scan. **Reorganise** does not.
- Updating statistics **throws away saved plans** that use them. Many queries may then compile at once.
- An uneven column (one merchant with close to a quarter of orders) needs detailed histograms, and sometimes a different plan per value. PSP optimization in [Tier 2](#db-interview-tier2) handles this.

**Red flags:**
- "We rebuild every index every night, so statistics are fine." (Rebuilds are costly and miss column statistics.)
- Turning off auto-update statistics to "stop plan changes".
- Not knowing what a histogram is.

**Interviewer follow-up:** *How would you prove that stale statistics caused a slow query?*

**Answer:** Compare **estimated vs actual rows** in the actual plan. A gap of 100× or more where the plan went wrong is the sign. Then check `last_updated` and `modification_counter` in `sys.dm_db_stats_properties` for the statistics that step used (the plan XML lists them).

Finally, update them and run again with the same parameters. If the plan and run time change, you have proved it.

**Interviewer follow-up:** *Why is an ascending key like `OrderDate` a special problem?*

**Answer:** Because live app queries mostly ask about the newest values, and these are always past the last histogram step until the next update. So the optimizer must guess. Newer estimator models do better, but the reliable fixes are frequent updates of statistics on that column.

On very large tables, use partitioning with **incremental statistics**, so only the newest partition is sampled again.

---

## Transactions and durability

For example, two shoppers press "Buy" for the last lamp in the same second. These four questions ask what each of them may see, who must wait, and what's left after a power cut.

### Q8. What does ACID mean, concretely, inside a database engine?

> **The idea:** ACID is four promises about a group of changes. Each one is kept by a real part of the engine.

**Short answer:**
- **Atomicity** (all or nothing): all of a transaction's changes happen, or none do. The log and undo do this.
- **Consistency** (valid state): the database moves from one valid state to another. Constraints (rules), keys, triggers and your app's rules enforce it.
- **Isolation**: transactions running together do not see each other's half-done work, as far as the **isolation level** promises. Locks or row versions do this.
- **Durability**: once commit is confirmed, the change survives a crash, because the log record was saved to disk first.

Each letter has a mechanism and a cost. Only Isolation can be changed per session.

**Full answer:**

Think of a bank transfer at a counter. Atomicity: money leaves one account *and* arrives in the other, or neither. Consistency: no account goes past its overdraft limit. Isolation: the clerk next to you does not see money "on the way". Durability: once you have the receipt, a power cut does not undo it.

| Letter | Mechanism in SQL Server / Azure SQL | Mechanism in PostgreSQL | Mechanism in Cosmos DB |
|---|---|---|---|
| **A** | Transaction log with undo; accelerated database recovery uses a permanent store of old versions | WAL plus MVCC: an aborted transaction's row versions never become visible | Transactional batch and stored procedures within **one logical partition** |
| **C** | Constraints, foreign keys, triggers | Constraints, foreign keys, triggers, exclusion constraints | No fixed schema; your code and ETags (version tags) for safe updates |
| **I** | Locks, or row versions with RCSI and snapshot | MVCC snapshots; serializable via SSI | Single item writes are atomic; the account's **consistency level** controls reads across copies |
| **D** | Log saved to disk before commit returns | WAL saved to disk before commit returns (with `synchronous_commit` on) | Write confirmed by a majority of copies in the region |

**ShopScale's ledger** (account book). Nisha's payment capture does two inserts and an update in `ledger.entries` and `ledger.balances`. It takes money from the customer's wallet and adds it to what the merchant is owed. Then it marks the payment captured.
- Without atomicity, a crash in between loses money.
- Without isolation, a balance report could see money leave but not arrive, and report $1,240 missing.

The ledger needs all four letters. That is why it stayed relational when the catalogue moved to Cosmos DB.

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

**The "C" is different from the others.** The engine guarantees isolation, atomicity and durability. Consistency is mostly *your* rules. The engine enforces them only if you declare them as constraints.

This is not the same "C" as in CAP, which is about copies agreeing. System Design explains this in [ACID vs BASE](#sd-storage-engines/h-2-acid-vs-base) and [isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models).

**Cosmos DB's limit.** Cosmos DB gives ACID **only inside one logical partition**, through transactional batch or stored procedures. Across partitions there is no multi-item transaction. So those flows use steps that are safe to repeat, the change feed and sagas (steps with undo actions).

That is why the partition key choice ([Q14](#db-interview-tier1/h-q14-what-is-a-request-unit-and-what-does-a-partition-key-do-in-cosmos-db)) decides what you can do all-or-nothing.

**What great candidates add:**
- **Durability can be adjusted.** SQL Server's delayed durability and PostgreSQL's `synchronous_commit = off` give faster commits but risk losing a little data. Fine for page-view events, never for the ledger.
- **In the cloud, durability also depends on copies.** Azure SQL Business Critical, Hyperscale and PostgreSQL flexible server confirm commits in different ways. (The last one with zone-redundant high availability.) Disaster recovery is in [the Azure BCDR chapter](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first).
- Transactions across services are not really ACID. ShopScale uses the [transactional outbox](#messaging-outbox) to publish events safely from the same commit.

**Red flags:**
- "NoSQL databases don't support transactions." (Cosmos DB does, within a partition.)
- Confusing ACID consistency with CAP consistency.
- "Durability means it's backed up."

**Interviewer follow-up:** *What exactly happens if the server crashes after the client sent COMMIT but before it got the reply?*

**Answer:** It depends on whether the commit record reached the disk. If it did, recovery replays the transaction and it is committed, even though the client never heard. If not, recovery undoes it.

The client cannot know which. So it must be able to **check or retry safely**. Use an idempotency key (a unique request id) on the payment, so a retry finds the first capture and does not charge twice. See [the Services resilience chapter](#services-resilience/h-how-an-idempotency-key-works).

**Interviewer follow-up:** *Can you have atomicity without isolation?*

**Answer:** Yes. Read uncommitted keeps atomicity (a rolled-back transaction is fully undone). But other sessions can read its changes before the rollback: a **dirty read**. They are two separate promises. One is all-or-nothing. The other is who can see the middle.

---
### Q9. Name the isolation levels and the anomalies each one allows.

> **The idea:** Isolation levels differ in which odd results they let you see. Stronger levels block more of them.

**Short answer:** The SQL standard defines four levels by which problems they block:
- **read uncommitted**: allows dirty reads;
- **read committed**: no dirty reads, but non-repeatable reads and phantoms;
- **repeatable read**: no non-repeatable reads, but phantoms in the standard;
- **serializable**: the result is as if transactions ran one at a time.

SQL Server adds **snapshot** isolation, and a read committed that uses row versions, called **RCSI**. PostgreSQL has read committed, repeatable read (as snapshot isolation) and serializable (as **SSI**), and treats read uncommitted as read committed. Two problems not in the standard's table, **lost updates** and **write skew**, are where real bugs happen.

**Full answer:**

Imagine counting stock while staff move boxes. Read uncommitted counts a box someone is still carrying and may put back. Read committed counts only boxes on shelves, but a second count may differ.

Repeatable read promises counted boxes will not change, but new ones can appear. Serializable closes the shop while you count, or acts as if it did.

| Anomaly | What happens | Example at ShopScale |
|---|---|---|
| **Dirty read** | You read data that is later rolled back | A report shows an order that was never placed |
| **Non-repeatable read** | You read a row twice and get different values | Checkout reads the price, then reads it again after it changed |
| **Phantom** | You run the same range query twice and get new rows | The "orders today" count changes inside one transaction |
| **Lost update** | Two transactions read, calculate and write; one replaces the other | Two pickers both reduce stock from 5 to 4 |
| **Write skew** | Two transactions each check a rule, then write different rows, and together break the rule | Two admins each remove a different on-call database admin, leaving none |

| Level | Dirty read | Non-repeatable | Phantom | SQL Server mechanism | PostgreSQL mechanism |
|---|---|---|---|---|---|
| Read uncommitted | Possible | Possible | Possible | No shared locks (`NOLOCK`) | Behaves as read committed |
| Read committed | No | Possible | Possible | Short shared locks, or row versions with RCSI | New snapshot per statement |
| Repeatable read | No | No | Possible in the standard | Shared locks held to the end | Snapshot per transaction; also no phantoms |
| Snapshot | No | No | No | Row versions, update conflict error on write-write clash | (PostgreSQL's repeatable read is this) |
| Serializable | No | No | No | Key-range locks | SSI: detects dangerous patterns and aborts one transaction |

**Defaults matter more than the table.**
- SQL Server's default is read committed with locking.
- **Azure SQL Database turns RCSI on by default.** So the same code behaves differently there: readers do not block writers.
- PostgreSQL's default is read committed with a new snapshot for each statement.

This was part of ShopScale's month-3 crisis. The old on-premises order warehouse used locking read committed, so long reads blocked writers. The Azure SQL copy did not. See [Chapter 4](#db-concurrency) and [Tier 2](#db-interview-tier2) for RCSI vs snapshot.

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

The fix for that lost update is not a stricter level for everything. It is one **atomic update with a condition**:

```sql
UPDATE dbo.Inventory
SET Qty = Qty - 1
WHERE Sku = @Sku AND Qty >= 1;
-- @@ROWCOUNT = 0 means out of stock
```

Or use optimistic concurrency (check that nothing changed before saving) with a `rowversion` column (or an ETag in Cosmos DB; see [the System Design consistency chapter](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates)).

**What great candidates add:**
- PostgreSQL's repeatable read also stops phantoms, because it is snapshot isolation. It still allows **write skew**. Only serializable (SSI) stops it. The price is **serialization failures** that your code must retry.
- `NOLOCK` is not just "dirty reads". It can also **skip rows or read them twice** while pages split. Do not use it to speed up anything involving money.
- Isolation is set **per session or per transaction**. So one service can use serializable for the ledger while reports use read committed.

**Red flags:**
- "We use `NOLOCK` everywhere for speed."
- "Serializable is the safest, so make it the default."
- Not knowing that Azure SQL Database's default behaviour differs from on-premises SQL Server.

**Interviewer follow-up:** *Explain write skew with ShopScale's on-call rota, and how you'd prevent it.*

**Answer:** The rule is "at least one DBA (database admin) on call".
- Rahul and Nisha each open a transaction.
- Each counts two people on call.
- Each removes themselves and commits.
- Neither saw the other's change, because they updated **different rows**. So snapshot isolation sees no clash.

To prevent it, use serializable isolation (SSI in PostgreSQL detects it and stops one). Or **create a shared conflict**: lock a shared row, such as the rota header, with `SELECT ... FOR UPDATE` (PostgreSQL) or `UPDLOCK` (SQL Server). Then both transactions must use the same row.

**Interviewer follow-up:** *Why does snapshot isolation in SQL Server throw an error that read committed never does?*

**Answer:** Under snapshot isolation, a transaction reads the data as it was when it started. If it then updates a row that someone else changed and committed since, SQL Server cannot do that without losing the other change.

So it raises an **update conflict** (error 3960) and rolls back. Read committed just waits for the lock, then updates the newest version. So snapshot isolation needs retry code.

That is why most teams use RCSI for readers and leave writers on read committed behaviour.

---

"Which level do you take?" asks Rahul.

"Serializable," says the candidate. "It's the safest."

"Then the shop is closed while you count. For everybody?"

"No. Only for the ledger, where every cent counts. The reports are fine with read committed."

### Q10. Locking vs MVCC: how do the two approaches to concurrency differ?

> **The idea:** Both approaches stop people from spoiling each other's work. One makes them wait, the other keeps old versions.

**Short answer:**
- **Pessimistic locking**: readers and writers take locks. A writer's exclusive lock blocks readers, and readers' shared locks can block writers.
- **MVCC** (multi-version concurrency control): the database keeps **old versions of rows**. A reader sees a fixed picture without shared locks. **Readers do not block writers, and writers do not block readers.** Writers still block writers on the same row.

The cost of MVCC is storing and cleaning old versions: tempdb or the persistent version store in SQL Server, and dead tuples plus **vacuum** (cleanup) in PostgreSQL.

**Full answer:**

Locking is a shared document that only one person can edit, while readers wait. MVCC is the same document with version history: readers see the last saved version while the editor keeps working.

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
| SQL Server, RCSI or snapshot | tempdb version store, or the **persistent version store** in the user database when accelerated database recovery is on | A background cleanup, once no transaction needs them | A long transaction stops cleanup, and the store grows |
| PostgreSQL | **In the table itself**: an update writes a new row version and marks the old one dead | **Vacuum** and autovacuum | Bloat (wasted space), and a held-back xmin horizon (month 4) |
| Cosmos DB | Not shown to you; each item write is atomic with an ETag | The service | Optimistic: you send `If-Match` with the ETag and handle a 412 (changed by someone else) |

**ShopScale's two crises.**
- **Month 3:** the on-premises order warehouse, `OrderWarehouse`, used locking read committed. A 20-minute finance report held shared locks long enough to queue the order feed's writes. Turning on RCSI stopped readers blocking writers.
- **Month 4:** PostgreSQL's MVCC showed its cost. A finance reporting session left open and idle for 11 days held back the **xmin horizon** (the oldest version still needed). Vacuum could not remove newer dead tuples. Nisha's 60 GB ledger grew to 400 GB on disk.

Same idea, different cost. [Chapter 4](#db-concurrency) covers locking and [Chapter 5](#db-postgres-mvcc) covers PostgreSQL MVCC and vacuum. System Design has a one-page version in [MVCC and isolation levels, briefly](#sd-storage-engines/h-13-mvcc-and-isolation-levels-briefly).

**What great candidates add:**
- MVCC does not remove **writer against writer** blocking. Two updates to one row still queue, and deadlocks (two sessions waiting for each other) still happen.
- SQL Server's **optimized locking** (always on in Azure SQL Database) goes further: writers hold fewer row locks for less time. That is a [Tier 2](#db-interview-tier2) topic.
- Version-based reads show the **last committed** value, which can be a few milliseconds old. For "check then act" logic, read with an update lock or use one atomic conditional write.
- In PostgreSQL, `SELECT ... FOR UPDATE` and `FOR SHARE` add row locks on top of MVCC when needed.

**Red flags:**
- "MVCC means no locks at all."
- "Turn on RCSI and all blocking disappears."
- Not knowing where PostgreSQL keeps old row versions.

**Interviewer follow-up:** *What's the cost of turning on RCSI for a busy Azure SQL database?*

**Answer:**
- Each updated or deleted row gets a 14-byte version tag.
- Old versions are written to the version store.
- Readers of busy rows may follow a chain of versions.

So you get more tempdb or version store use and a little more write I/O. Long transactions must finish so old versions can be cleaned. In Azure SQL Database it is already on by default. So the usual question there is the opposite: what breaks for code that **expected** readers to wait for writers?

**Interviewer follow-up:** *Why do readers in PostgreSQL never block writers, but a long-running reader still hurts writers?*

**Answer:** The reader takes no lock that blocks writes, but it holds a **snapshot**. Vacuum cannot remove dead row versions that the oldest snapshot may need. So every update during those hours leaves rubbish behind.

Tables and indexes bloat and scans read more pages. In the worst case, freezing (marking old rows as permanent) falls behind, and wraparound protection starts. So the reader hurts writers indirectly, through storage.

---

### Q11. What is the write-ahead log, and why does every relational engine have one?

> **The idea:** The database writes down a change in a journal before it changes the data. After a crash, the journal rebuilds it.

**Short answer:** The **write-ahead log** (WAL in PostgreSQL, **transaction log** in SQL Server) is a record of every change, where new entries are only added at the end. The rule is in the name:
- a change's log record must reach **disk before** the changed data page does;
- the commit record must be saved before the commit is confirmed.

Data pages can then be written later, in the background, by checkpoints. After a crash, the engine replays the log (**redo**) to restore committed changes, and undoes unfinished ones (**undo**). The same log also feeds replication, restore to a point in time and change data capture.

**Full answer:**

Think of a shop's till receipt roll. Shelves (data pages) are tidied when there is time, but every sale goes on the roll immediately. If the lights go out while tidying, you rebuild the shelves from the roll.

Why not just write the data pages? Because one commit may change pages spread all over the disk, and random writes are slow. Adding to one log in order is fast, and it is enough to rebuild everything.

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

**Checkpoints** write changed pages to the data files and note how far back recovery would need to go. Frequent checkpoints mean faster recovery but more disk writes. PostgreSQL's `checkpoint_timeout` and `max_wal_size` control this balance.

**ShopScale, week 1.** The limit in the flash sale was the **log**, not the CPU.
- The DTU S3 database has a fixed log write rate.
- The GUID page splits ([Q1](#db-interview-tier1/h-q1-how-does-sql-server-store-a-table-on-disk-explain-pages-heaps-and-b-trees)) made much more log per insert.
- Rahul saw `WRITELOG` waits at the top and the "log IO percentage" metric at 100%.

Two fixes helped. A sequential clustering key reduced the log. Moving to vCore raised the log rate limit ([Q16](#db-interview-tier1/h-q16-dtu-vs-vcore-how-do-you-choose-an-azure-sql-database-purchasing-model)).

```sql
-- Azure SQL Database: is the log the bottleneck?
SELECT TOP (20) end_time, avg_cpu_percent, avg_data_io_percent, avg_log_write_percent
FROM sys.dm_db_resource_stats
ORDER BY end_time DESC;
```

**Other uses of the log:**

| Use | SQL Server / Azure SQL | PostgreSQL |
|---|---|---|
| Crash recovery | Redo and undo from the transaction log | Redo from WAL (MVCC means no undo pass) |
| High availability | Always On availability groups send log blocks; Hyperscale has a separate **log service** | Streaming replication sends WAL |
| Point-in-time restore | Log backups (automatic in Azure) | WAL archiving (automatic in flexible server) |
| Change data capture | CDC reads the log | Logical decoding and logical replication |

**What great candidates add:**
- **Log size is a design cost.** Wide rows, many indexes and page splits all increase it. So the [covering-index trade-off in Tier 2](#db-interview-tier2) mentions log growth.
- In SQL Server, the log cannot be cleared past the oldest open transaction, or an unsent replication or CDC record. `log_reuse_wait_desc` in `sys.databases` shows why it is growing.
- PostgreSQL writes **full-page images** to WAL the first time a page changes after each checkpoint. So very frequent checkpoints make WAL large.
- Hyperscale separates the log service from compute, so log speed depends on the service tier, not the replica.

**Red flags:**
- "The log is just for auditing."
- "We shrink the log every night." (It grows again, and growing stops writes for a while.)
- Thinking a commit waits for data pages to be written.

**Interviewer follow-up:** *Why is a write-ahead log faster than writing data pages on commit, if it's an extra write?*

**Answer:** It turns many **random** page writes into one **sequential** write (in order). It also groups them: several sessions' commit records are saved in one disk write. Data pages are still written, but later, together, and often several changes to one page become one write.

On the path the user waits for, you pay one ordered write instead of many random ones.

**Interviewer follow-up:** *The transaction log on the on-premises warehouse keeps growing even with log backups. What do you check?*

**Answer:** Run `SELECT name, log_reuse_wait_desc FROM sys.databases`. Common answers:
- `ACTIVE_TRANSACTION`: someone left a transaction open.
- `REPLICATION` or CDC: a log reader is behind.
- `AVAILABILITY_REPLICA`: a secondary copy is not keeping up.
- `LOG_BACKUP`: backups are not running as you think.

Fix the cause. Do not shrink the file.

---

## Modelling and NoSQL basics

A data model is a guess about tomorrow's questions. For example, the product page once needed a dozen queries to show one product. These five questions ask where a fact lives, what one read costs, and how fresh it must be.

> [!TIP]
> Say your answer aloud before you read the model answer. It shows you what you don't know yet.

### Q12. When do you normalise, and when do you denormalise?

> **The idea:** Normalising stores each fact once. Denormalising copies it to make a busy read cheaper.

**Short answer:** **Normalise** to store each fact only once. You avoid update mistakes, rows stay small, and keys keep data correct. Third normal form (3NF, a standard level of this) is the default for transaction systems like ShopScale's orders and ledger.

**Denormalise** (copy data on purpose) when a read is very busy and its joins are the bottleneck. Do it also when the database has no joins (Cosmos DB). The cost is that one fact now lives in several places. So you must keep the copies the same, using triggers, indexed views, app code, or events and the change feed.

Normalise first. Denormalise only with evidence, one access pattern (way of reading) at a time.

**Full answer:**

A normalised address book stores each address once: when someone moves, you change one line. A denormalised party list copies the address onto every invitation. It is quicker to post, but when someone moves you must find every copy.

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

Look at `UnitPrice` on the order line. It is not a mistake. It is the **price at the time of sale**, a different fact from today's price. Good designers ask "is this the same fact, or a picture of it at one time?" before calling something a copy.

**ShopScale, both ways.**
- Orders and the ledger stay normalised in Azure SQL and PostgreSQL. Money must be right, and many writers use the same records.
- The catalogue went the other way. In month 6, Vivek's team had designed Cosmos DB like **12 relational tables** (products, variants, prices, stock, promotions and so on). The product page joined them in app code: a dozen queries, many across partitions, for one page view. Part of the **$25,000/month** bill was those joins.
- After the redesign, a product is **one document** with its variants and images inside (embedded), in the `catalog` container. Order history comes from the denormalised `orders-view` container, filled by the change feed.

| Approach | Read cost | Write cost | Integrity | Good for |
|---|---|---|---|---|
| Normalised (3NF) | Joins | One place per fact | Keys and constraints | Orders, ledger, inventory |
| Indexed or materialised view (saved query result) | Already calculated | Updated on every write | Engine keeps it correct | Busy totals in SQL |
| Denormalised read model (copy shaped for reading) | One read | Many copies to update on change | Catches up later, through events | Order history, catalogue pages |
| Embedded document | One point read | Rewrite the document | Atomic within one item | Product with variants and images |

The general idea is in System Design's [normalisation vs denormalisation](#sd-storage-engines/h-3-normalisation-vs-denormalisation). Read copies filled by events are in [Services: querying across services](#services-data/h-querying-across-services-three-patterns). [Chapter 8](#db-cosmos-modeling) covers Cosmos DB design in detail.

**What great candidates add:**
- **Put inside one document what you read together and change together.** Keep a link (reference) for things that grow without limit, such as a product's reviews. Do the same for shared data that changes often, such as a merchant's profile.
- Every copy needs an **owner**, and a way to rebuild it from the original data.
- You can also normalise too much. Splitting a one-to-one table, or an attribute table (entity-attribute-value: one row per property), into a join usually costs more than it saves. JSON columns (`jsonb`, or the built-in `json` type in SQL Server 2025 and Azure SQL) are often better for rarely filled properties.

**Red flags:**
- "NoSQL means you don't need to model."
- "Denormalise everything for speed" without a plan to keep copies in step.
- Calling a price-at-sale column "redundant".

**Interviewer follow-up:** *A merchant renames their store. Their name is copied into 40 million order-history documents. What do you do?*

**Answer:** First ask if it should be copied at all.
- If order history should show the name **at the time of sale**, the copy is correct. Do not update it.
- If it should show the current name, do not embed it (look it up by merchant id in a small cached `merchants` container). Or update copies from the change feed with a slow, safe-to-repeat, low-priority job, so checkout is not affected.

Either way, decide clearly for each field.

**Interviewer follow-up:** *When would you use an indexed view in Azure SQL instead of denormalising in the application?*

**Answer:** When the total is busy, the base tables are in the same database, and their write rate can bear the extra work. An example is daily sales per merchant. The engine keeps the view correct in the same transaction, so it never drifts.

It is a bad choice when many writes hit the same total row, because every write now waits for that row.

---
### Q13. SQL vs NoSQL: how do you choose, and what actually changes under the hood?

> **The idea:** Choose by how you read and write your data, how fresh it must be and how it will grow.

**Short answer:** Choose by **how you read and write data, how correct it must be at once, and how it grows**, not by fashion.
- A relational engine (Azure SQL, PostgreSQL) gives flexible queries, joins, ACID transactions over many rows and constraints. It grows bigger first (scale up), then across machines (scale out) with effort.
- A document store like **Cosmos DB for NoSQL** gives fast reads and writes of one item (a few milliseconds) at any size. It also gives automatic partitioning, writes in several regions, and items with different shapes. But you must design around **known queries and a partition key**, transactions stop at the logical partition, and every operation costs **request units**.

Inside, the change is from "one big B-tree you can query any way" to "many partitions you reach by key".

**Full answer:**

A relational database is a well-run library with a card catalogue for every subject. You can ask almost anything, and the librarian works out how. A document store is a warehouse of labelled boxes on many floors.

Finding a box by its label is instant. "Find every red item on all floors" means sending someone to every floor.

| Question | Points to relational | Points to Cosmos DB |
|---|---|---|
| Do you need transactions over many records? | Yes: the ledger moves money between accounts | Only within one tenant (customer organisation) or user |
| Do you know the queries in advance? | Not really: finance and support ask new questions | Yes: "get cart by user", "get product by id" |
| How does it grow? | A large single server, then read replicas, Hyperscale or sharding (splitting data across servers) | Outwards, by adding partitions, with no limit you will reach |
| What shape is the data? | Stable, linked records | Different per item, nested, read as a whole |
| Where are the users? | Mostly one region | Several regions, with fast local reads and writes |
| How do you pay? | Reserved compute and storage | Request units per operation, plus storage |

**ShopScale uses several database types** (polyglot), following that table:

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

**What changes inside:**

| Mechanism | Azure SQL / PostgreSQL | Cosmos DB for NoSQL |
|---|---|---|
| Unit of storage | 8 KB pages in B+ trees and heaps | Items in logical partitions on physical partitions |
| Unit of cost | CPU, memory, I/O of your tier | Request units per operation |
| Indexing | You choose each index | Every path indexed by default; you shape it with an indexing policy |
| Joins | Across tables, chosen by the optimizer | Only within one item; cross-item joins are your code |
| Transactions | Any rows, any tables | Within one logical partition |
| Scale-out | Read replicas, Hyperscale named replicas, sharding or elastic clusters | Built-in, by partition key |

**ShopScale's mistake:** choosing Cosmos DB for the catalogue was good. Designing it like a relational database was bad. The engine was right, the model was not. See System Design's [Q10 on SQL vs NoSQL](#sd-interview-tier1/h-q10-sql-vs-nosql-how-do-you-choose) and [polyglot persistence](#services-data/h-polyglot-persistence-the-right-store-for-each-job). [Chapter 7](#db-cosmos-partitioning) shows the ShopScale redesign.

**What great candidates add:**
- "NoSQL" is not one thing. Document, key-value, wide-column and graph databases are very different. Name the type.
- PostgreSQL's `jsonb` with GIN indexes, and the built-in `json` type in SQL Server 2025 and Azure SQL, meet many "flexible shape" needs while staying relational.
- **Total cost includes people.** A team that knows SQL will first design a worse Cosmos DB model, until they learn to think about partitions first.
- Say this about size: one Azure SQL or PostgreSQL server handles much more than most teams think. Spread across machines only when a measured limit tells you to.

**Red flags:**
- "SQL doesn't scale."
- "NoSQL is schemaless, so we don't need a data model."
- Choosing Cosmos DB for a workload dominated by ad hoc analytical queries.

**Interviewer follow-up:** *Finance wants ad hoc reports over the catalogue data in Cosmos DB. What do you suggest?*

**Answer:** Do not run reports on the live containers. Queries across partitions use up RUs and compete with the shop. Send the data to a store made for analysis. You can use the change feed into a relational or lakehouse (large analysis) store. Or use a mirroring or analytics connection if your account supports it (check the current docs for options). Finance gets SQL, and the shop keeps its RUs.

**Interviewer follow-up:** *Could ShopScale have used PostgreSQL with `jsonb` for the catalogue instead of Cosmos DB?*

**Answer:** Yes, at its early size. A `products` table with a `jsonb` column and a GIN index handles flexible properties well, and the team knows SQL. Cosmos DB proved useful later for fast reads and writes in several regions and easy growth for carts and sessions.

A good answer says what would make you switch, not that one is always right.

---

### Q14. What is a request unit, and what does a partition key do in Cosmos DB?

> **The idea:** A request unit is the price of work. The partition key decides where each item lives.

**Short answer:** A **request unit (RU)** is Cosmos DB's one unit of price for the CPU, memory and disk work of an operation.
- The documented base: a **point read of a 1 KB item by `id` and partition key costs 1 RU**. Writes cost several times more. Queries cost more again, depending on how many items and index entries they use.
- You reserve RU/s (manual or autoscale) or pay per request (serverless).
- The **partition key** is the property whose value decides which **logical partition** an item belongs to.
- Logical partitions are grouped onto **physical partitions**. Each physical one serves up to **10,000 RU/s** and holds up to **50 GB**. One logical partition holds up to **20 GB**.
- Reserved speed is split evenly across physical partitions. So a good key spreads data and **requests** evenly, and is used in your most common queries.

**Full answer:**

RUs are like the electricity bill for your queries. A point read is switching on one light. A query across partitions is running a washing machine in every flat.

The partition key is the flat number on a letter: it decides which postbox gets it. If every letter goes to one flat, that box overflows while others stay empty.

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

**What costs RUs** (roughly, not exact numbers):

| Operation | Relative cost | Why |
|---|---|---|
| Point read by `id` + partition key | Lowest; 1 RU for 1 KB | Goes straight to one item in one partition |
| Write (create, replace, upsert) | Several times a read | Writes the item, its copies and every indexed path |
| Query in one partition | Depends on items and index entries read | Uses the index inside one partition |
| Cross-partition query | Total of every partition it visits | Goes to each physical partition |
| Larger items | Grows with size | More bytes to read, write and index |

Every response shows its cost in the `x-ms-request-charge` header (SDKs call it `RequestCharge`). Log it from day one.

**ShopScale, month 6.**
- Vivek's team partitioned carts, sessions and the other ten containers by `/merchantId`.
- Merchant `40017`, the giant, had a large share of traffic. So one logical partition, and its physical partition, got most requests.
- The container had enough RU/s **in total**. But that one physical partition reached its share and returned **429 Too Many Requests**, while others sat idle.
- With the 12-container relational design and joins in app code, the bill was **$25,000/month**, with throttling (requests being refused) too.

The redesign moved carts to a **hierarchical partition key** (several levels): `/tenantId` then `/userId`. A giant tenant now spreads across many partitions, while queries for one tenant still go to only a few. The full study of hot (overloaded) partitions and key design is in [Tier 2](#db-interview-tier2) and [Chapter 7](#db-cosmos-partitioning).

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

1. Has **many different values** (high cardinality).
2. Spreads **requests**, not just storage, evenly.
3. Is used in the **filter of your most common queries**, so they stay in one partition.
4. Keeps each logical partition **under 20 GB** for its whole life.
5. Groups items you must update **together, all or nothing** (transactions stop at the logical partition).

**What great candidates add:**
- Partition keys used to be permanent. **Changing a partition key is now GA** (fully released, announced June 2026). It is still a data migration inside, so design as if it were permanent.
- **Burst capacity** lets a quiet partition briefly use saved unused speed. **Priority-based execution** lets you mark background work low priority, so it is slowed first. Both are GA for provisioned (reserved) throughput. Neither fixes a bad key.
- `id` alone is a fine key for simple key-value use where you only do point reads.
- General advice on keys is in [System Design: choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key). RU capacity maths is in [System Design: Cosmos DB request units](#sd-numbers/h-cosmos-db-request-units-ru-s).

**Red flags:**
- "Total RU/s is low, so we can't be throttled."
- Choosing a key with few values, like `/status` or `/country`.
- Choosing a key that none of the queries filter on.

**Interviewer follow-up:** *Total consumption is 30% of provisioned RU/s, yet you see 429s. Explain.*

**Answer:** The speed is split across physical partitions. A hot key, such as `/merchantId` for a giant merchant, sends most requests to one partition. It uses up **its** share and returns 429.

The container average still looks low. Confirm with the **Normalized RU Consumption** metric split by partition key range: one range near 100%, the rest low. The fix is a better key (many values, a made-up combined key, or hierarchical), not more RU/s.

**Interviewer follow-up:** *Why is a point read so much cheaper than a query that returns the same single item?*

**Answer:** A point read uses `id` and partition key to go straight to the item: no query reading, no index search. A query like `SELECT * FROM c WHERE c.id = 'cart-7f3a'` must be planned and run on the index.

Without the partition key, it goes to every physical partition. Same item, several times the RUs, and slower. Rule: **if you know the `id` and the partition key, use `ReadItemAsync`.**

---

"We use 30% of what we pay for," says the candidate. "So nobody can be refused."

"Our total looked fine too," says Vivek. "But one merchant sat in one partition. That one was full, and the others were bored."

### Q15. Name Cosmos DB's five consistency levels and what each one promises.

> **The idea:** Consistency is about how fresh a read must be. Stronger promises cost more.

**Short answer:** From strongest to weakest:
- **Strong**: a read always sees the latest committed write (linearizable).
- **Bounded staleness**: reads may be behind by at most K versions or T time.
- **Session** (the **default**): within one session you read your own writes, in order, and never go backwards.
- **Consistent prefix**: you never see writes out of order, but you may see an older point.
- **Eventual**: copies become the same in the end; reads can arrive out of order.

Stronger levels cost more RUs per read and add delay, especially across regions. Weaker ones are cheaper and faster. You set the level on the account and can lower it per request.

**Full answer:**

Think of a football score. **Strong** is being in the stadium. **Bounded staleness** is TV that is never more than 10 seconds behind.

**Session** is your own phone: anything *you* posted, you see. **Consistent prefix** is a delayed replay that never shows a goal before the corner that led to it. **Eventual** is hearing scores from friends in whatever order the messages arrive.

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
| Strong | Yes | Yes, everywhere | Highest; cannot be used with writes in several regions | Not used |
| Bounded staleness | Yes, within the bound | Yes | High | Not used |
| **Session** | Yes, within the session | Yes, within the session | Low | Carts, sessions, catalogue |
| Consistent prefix | No | Yes | Lower | Activity feeds |
| Eventual | No | No | Lowest | Recommendation counters |

**ShopScale, month 7.** A shopper added an item in one region. The next request went to a second region, and the cart looked unchanged. The team argued about using **Strong**.

The real cause: the two requests ran on **different app servers** (stateless, keeping no memory of users), each with its own Cosmos DB client. So the second did not carry the first one's **session token** (a marker of what you have seen).

Session was enough once the token travelled with the user (in a cookie or header) and the request went to a copy able to honour it. Strong would have added delay between regions to every cart write, to solve the wrong problem.

The full discussion is in [Chapter 8](#db-cosmos-modeling), and session tokens are in [Tier 2](#db-interview-tier2).

**Where this fits.** These five levels are a range that System Design explains in [CAP, PACELC and consistency models](#sd-consistency/h-cosmos-db-s-five-consistency-levels). In short: Strong pays extra delay for consistency all the time (the "else" in PACELC), not only when the network breaks.

**What great candidates add:**
- **Session is the default** for a good reason. It gives what users notice (seeing their own changes) at nearly the cost of Eventual.
- The session token is **per client and per partition**. Stateless servers must pass it on, or send a user's requests to the same client.
- You can **weaken** the level per request (for example a background read at Eventual). You cannot make it stronger than the account default.
- Consistency levels are about **copies**, not transactions. They do not add all-or-nothing over many items.

**Red flags:**
- "Use Strong to be safe."
- Not knowing which level is the default.
- Confusing Cosmos DB consistency levels with SQL isolation levels.

**Interviewer follow-up:** *What's the difference between Session and Consistent prefix in one sentence?*

**Answer:** Session promises that **you** see your own writes in order. Consistent prefix only promises that **everyone** sees writes in order, maybe an older part of them, so you might not see the write you just made.

**Interviewer follow-up:** *Why can't you use Strong with multi-region writes?*

**Answer:** Strong needs every read to see the latest committed write everywhere. So a write must be agreed across regions before it is confirmed. When several regions accept writes on their own, that is not possible without losing the fast local writes that multi-region writes exist for.

Cosmos DB does not offer this combination. Check the current docs for the exact rules on regions and levels.

---

### Q16. DTU vs vCore: how do you choose an Azure SQL Database purchasing model?

> **The idea:** You can buy a fixed bundle of resources, or choose compute and storage separately.

**Short answer:**
- The **DTU model** sells a mixed package of CPU, memory and disk in fixed sizes: **Basic, Standard and Premium**. It is simple, but you cannot grow CPU, memory or log speed separately, or see which one you are really buying.
- The **vCore** (virtual processor core) **model**, which Microsoft marks as **recommended**, lets you choose compute and storage separately. Its tiers are **General Purpose, Business Critical and Hyperscale**. Compute is **provisioned or serverless**. It supports **Azure Hybrid Benefit** (reuse your licences) and **reservations** (discount for committing).

Choose DTU only for small, simple, stable databases. Choose vCore for anything you need to tune, grow or make cheaper. One trap: once you move to **Hyperscale**, you cannot move back to DTU.

**Full answer:**

DTU is a set meal: you can only order "medium" or "large". vCore is ordering each dish: you choose cores, storage and service level, and see the price of each.

| | DTU | vCore |
|---|---|---|
| What you buy | A mixed unit of CPU, memory and I/O | vCores, memory per core, storage and I/O by tier |
| Tiers | Basic, Standard, Premium | General Purpose, Business Critical, Hyperscale |
| Serverless option | No | Yes (auto-scaling compute, with auto-pause on some tiers) |
| Licence savings | No | Azure Hybrid Benefit, reservations |
| Independent scaling | No | Compute and storage separately |
| Visibility | DTU percentage | CPU, data I/O and log write percentages against known limits |
| Recommended by Microsoft | No | Yes |

**ShopScale, week 1.**
- Orders ran on a **DTU Standard S3** database, chosen in the company's first week when 100 DTUs looked like a lot.
- By the flash sale, `dbo.Orders` held about 18 million rows, and load jumped from 40 to 900 orders a second.
- `avg_log_write_percent` reached 100% while CPU was at 70%.
- In the DTU model you cannot buy "more log speed" without a bigger package of everything. The emergency change from S3 to S7 at 20:22 helped CPU and hardly changed the log.

In week 2 the database moved to **vCore Hyperscale** with 8 vCores (illustrative). This made the limits and cost clear. It also added **page servers**, a separate **log service** and **named replicas** (up to 30) for extra reading as orders grow towards billions of rows. [Chapter 1](#db-storage-internals) explains that decision.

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
| General Purpose | Most workloads; storage on another machine, balanced cost | Slower disk response than a local SSD |
| Business Critical | Fast commits, heavy disk use, a built-in readable copy | Cost per vCore |
| Hyperscale | Large or fast-growing databases, fast backup and restore, extra read copies | No way back to DTU; learn how it works before you depend on it |

Serverless compute (grows and shrinks by itself) suits work that comes in bursts (development, internal tools). For checkout, provisioned (fixed) compute avoids warm-up delays. Prices change and differ by region, so always use the pricing calculator. Cost is covered in the [Azure Services Field Guide](#azs-story).

**What great candidates add:**
- DTU percentage is the **highest** of its CPU, data I/O and log write parts. `sys.dm_db_resource_stats` shows which one is the real limit.
- **Elastic pools** (both models) share resources among many small databases whose busy times differ, such as one database per tenant.
- Azure SQL Managed Instance and SQL Server on an Azure VM are separate choices. You choose them for server-level features and control, not for DTU vs vCore.
- **Private connections and identity** are part of the choice too: see [private endpoints and DNS](#az-private-endpoints-dns) and [managed identity to Azure SQL](#sec-managed-identity/h-2-azure-sql-contained-users-for-each-identity).

**Red flags:**
- "DTU is cheaper, so it's better for production."
- Scaling up the DTU tier repeatedly without checking which resource is the bottleneck.
- Moving to Hyperscale without knowing you cannot return to DTU.

**Interviewer follow-up:** *The database is at 100% DTU. What do you do before scaling up?*

**Answer:** Find which part is at 100%: `sys.dm_db_resource_stats` gives CPU, data I/O and log write percentages. Then find the queries causing it in Query Store.
- CPU: look for scans and bad plans.
- Data I/O: look for missing indexes and data constantly leaving and re-entering memory.
- Log write: look for page splits, wide indexes and many tiny one-row commits.

A bigger size buys time. Fixing the top three queries often gives more.

**Interviewer follow-up:** *When would serverless be the wrong choice?*

**Answer:** For a production workload with steady traffic where delay matters. Serverless grows and shrinks compute within a range. Where auto-pause is used, a paused database takes time to wake on the first connection, and after shrinking the cache is empty. Steady work is usually cheaper and more predictable on provisioned compute with reservations.

---

## Rapid-fire round

Cover the right column with your hand. One breath for each answer, without the reason. But the interviewer may stop you anywhere and ask why.

| Question | One-line answer |
|---|---|
| SQL Server page size? | 8 KB; an extent is 8 pages (64 KB). |
| PostgreSQL default block size? | 8 kB. |
| How deep is a B+ tree on a billion rows? | About 3–4 levels, so a seek is about 3–4 logical reads. |
| How many clustered indexes per table? | One; it *is* the table. |
| What does a non-clustered index point to? | The clustering key, or a RID on a heap. |
| Key lookup? | Going back to the clustered index for columns the index does not have. |
| Key vs `INCLUDE` column? | Keys are at every level, for searching and order. Includes are at the leaf, for coverage. |
| Filtered index with `@param`? | Usually not used: the saved plan must suit any value. |
| SARGable rule? | Column alone on one side, calculation on the other. |
| Seek vs scan? | Judge by reads and rows, not operator names. |
| Join for a small outer and an indexed inner? | Nested loops. |
| Join for big unsorted inputs? | Hash join, with a memory grant. |
| Histogram steps in SQL Server statistics? | Up to 200. |
| Default isolation in Azure SQL Database? | Read committed with RCSI on. |
| Default isolation in PostgreSQL? | Read committed, new snapshot per statement. |
| Anomaly that snapshot isolation still allows? | Write skew. |
| Where are PostgreSQL's old row versions? | In the table, as dead tuples, until vacuum. |
| WAL rule? | Log record is on disk before the data page, and before commit returns. |
| Price at sale on an order line? | A picture of that moment, not a duplicate. |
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

- [Tier 2](#db-interview-tier2) covers parameter sniffing, PSP and OPPO, Query Store, and implicit conversions. It covers the covering-index write trade-off, RCSI, optimized locking and lock escalation. It covers PostgreSQL MVCC and vacuum, HOT, GIN and BRIN, PgBouncer and partitioning. It also covers Cosmos DB partition keys and RU tuning.
- [Tier 3](#db-interview-tier3): billion-row scale, deadlock forensics and zero-downtime migrations.
- [The ShopScale story](#db-story) and the [cheat sheet](#db-cheatsheet).
- Chapters: [storage internals](#db-storage-internals), [indexing](#db-indexing), [execution plans](#db-execution-plans), [concurrency](#db-concurrency), [PostgreSQL MVCC](#db-postgres-mvcc), [PostgreSQL scale](#db-postgres-scale), [Cosmos DB partitioning](#db-cosmos-partitioning), [Cosmos DB modelling](#db-cosmos-modeling), [schema migrations](#db-schema-migrations), [cloud migrations](#db-cloud-migrations).
- Related tracks: [System Design: storage engines](#sd-storage-engines), [System Design: consistency](#sd-consistency), [System Design: replication and sharding](#sd-replication-sharding), [Services: data ownership](#services-data), [Design Patterns: sharding and index table](#dp-sharding-index-static), [Security: SQL injection](#sec-owasp-web-api/h-4-injection-when-data-becomes-code).

## Summary

- A table is a heap or a B+ tree, stored in pages.
- Indexes speed reads and cost writes.
- Statistics drive the optimiser's choices.
- The log is saved before the data page.
- In Cosmos DB, the partition key and RUs shape cost.

## Next steps

- [Interview bank · Tier 2, parameter sniffing, MVCC, partition keys and RU tuning](#db-interview-tier2)
- [Database internals and latency cheat sheet](#db-cheatsheet)
- [Chapter 1 · How databases store data on disk and in memory](#db-storage-internals)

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
