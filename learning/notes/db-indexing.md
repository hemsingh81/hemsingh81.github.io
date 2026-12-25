---
title: Chapter 2 · Indexing mastery: clustered, non-clustered, covering and filtered
track: Databases in Depth
date: 2026-12-02
summary: Why ShopScale's order history page did 500,000 key lookups to show 20 rows. How to choose a clustered key (GUID, NEWSEQUENTIALID, ULID or identity). Why composite column order and SARGable predicates decide whether an index can seek. When to cover with INCLUDE, and when filtered and columnstore indexes are better. How every extra index adds cost to writes and the log. How to read the missing-index DMVs without trusting them fully. And how PostgreSQL and Cosmos DB do the same things.
---

Look up one word in a thick book. You go to the list at the back, read "page 212" and turn to it. That's quick for one word. Now try it for every word that starts with S. After this page, you can build a list that already holds the answer. And you can say what it costs to keep it up to date.

## Learning objectives

After reading this page, you'll be able to:

- Compare clustered and non-clustered indexes
- Find and fix costly key lookups
- Choose the column order for a composite index
- Use filtered and columnstore indexes safely
- Weigh read speed against write cost

## In short

An index is a **second copy of some of your data, sorted in another way, and updated on every write**. That one sentence holds the whole trade-off. The copy makes some reads cheap.

The sort order decides *which* reads. And keeping it updated costs something on every insert, update and delete, in CPU, log and memory.

In SQL Server and Azure SQL Database:

- The **clustered index** is the table itself, stored as a B+ tree (a sorted tree of pages) in key order ([Chapter 1](#db-storage-internals) showed the pages). Choose a key that is **narrow (short), unique, static (never changes) and always increasing**.
- A **non-clustered index** is a separate B+ tree. Its bottom rows hold the key, any `INCLUDE` columns and a pointer back to the clustered row. A query may need a column the index does not have. Then the engine does a **key lookup** for each row. That is one extra search of the clustered tree per row.
- **Composite column order** (the order of columns in a multi-column index) decides what the index can seek (jump straight) to. Put **equality** columns first, then the **range** column, then columns used for **ordering**. A predicate (filter condition) that puts the column inside a function, like `YEAR(OrderDate) = 2026`, is **not SARGable**: the engine cannot seek on it.
- A **covering index** holds every column the query needs, usually through `INCLUDE`, so there are no lookups.
- A **filtered index** indexes only the rows that match a `WHERE` condition. It is small and cheap to keep updated, but only some query forms can use it.
- A **columnstore index** stores data column by column, compressed in blocks, for reports and analysis. It processes rows in groups.
- **Every index makes writes cost more.** Too many indexes slow inserts, make the log grow and fill the buffer pool (the pages kept in memory). The **missing-index DMVs** (system views) suggest indexes, but they ignore this cost and often get the column order wrong.

The month-1 lesson at ShopScale: the "My orders" page used a non-clustered index, so everyone thought it was "indexed". In fact it did **about 500,000 key lookups** to return the three orders that one shopper had in progress.

> 🔗 **Deep dive:** the System Design track explains why indexes make reads fast and writes slow in [Indexes: the price of fast reads](#sd-storage-engines/h-10-indexes-the-price-of-fast-reads). It compares row stores and column stores in [Row stores vs column stores: OLTP vs OLAP](#sd-storage-engines/h-12-row-stores-vs-column-stores-oltp-vs-olap). This chapter is the practical SQL Server version.

## Words you need

| Word | Simple meaning |
|---|---|
| Index | A sorted copy of some columns that makes searching fast |
| Seek | Jump straight to the rows you need in an index |
| Scan | Read all of an index or table |
| Clustered index | The table itself, stored in key order |
| Key lookup | An extra trip to the table for columns the index does not have |
| Predicate | A filter condition, such as in `WHERE` |
| SARGable | Written so that the engine can seek on it |
| Covering index | An index that has every column the query needs |
| Filtered index | An index over only some of the rows |
| Columnstore | Storage that keeps each column together, compressed |
| Fragmentation | Index pages out of order or partly empty |
| Fill factor | How full each page is made when the index is built |
| Optimizer | The part of the database that chooses how to run a query |
| Query Store | A saved history of queries, plans and timings |
| DMV | A system view that shows what the server is doing |

## The production database crisis

Somebody only wants to know where a parcel is.

### Month 1, Tuesday 11:20: "My orders" is spinning

Three weeks after the flash sale, ShopScale's checkout database runs on vCore Hyperscale. `dbo.Orders` now has a short `bigint` clustered key (`OrderSeq`), and the public GUID `OrderId` is in a non-clustered unique index. The flash-sale fix worked. Inserts are cheap again. The table now has about 31 million orders.

On Tuesday morning, customer support sends on a sudden rise in complaints. The **"My orders"** page in the mobile app spins for five or six seconds before it shows anything. At lunchtime it starts to time out.

**Kiran** sees CPU on the primary rise from 30% to 75%, with no more orders than usual. The Hyperscale compute's reads from page servers (the storage servers) grow ten times.

The page's default tab is **"In progress"**: the shopper's orders that are paid but not yet delivered. **Amit**'s team released a new design of it the evening before. Query Store captured this query:

```sql
SELECT o.OrderId, o.OrderDate, o.Status, o.TotalAmount, o.CurrencyCode, o.MerchantId, o.ItemCount
FROM   dbo.Orders AS o
WHERE  o.CustomerId = @CustomerId
  AND  o.Status IN ('Paid', 'Packed', 'Shipped')
  AND  YEAR(o.OrderDate) = YEAR(SYSUTCDATETIME())
ORDER BY o.OrderDate DESC
OFFSET 0 ROWS FETCH NEXT 20 ROWS ONLY;
```

**Rahul** gets the actual execution plan (the steps the database really used) and the IO (disk and memory read) numbers for one shopper:

```text
Table 'Orders'. Scan count 3, logical reads 1,612,407, physical reads 38,950,
  page server reads 38,950, read-ahead reads 0.
 SQL Server Execution Times: CPU time = 2,810 ms, elapsed time = 6,240 ms.
(3 rows affected)
```

*Illustrative figures. 1.6 million page reads, about 12 GB of pages touched, to return three rows.*

Three operators (steps) in the plan matter:

1. An **Index Seek** on `IX_Orders_Status_OrderDate`, an index on `(Status, OrderDate)` that the fulfilment (packing and delivery) team made months ago for its dashboard. It seeks the three status values. It cannot seek on `YEAR(OrderDate)`, so it checks that condition on every row in the three ranges (a **residual predicate**). Result: about **500,000 rows**, which is every in-progress order in the whole marketplace.
2. A **Key Lookup** into the clustered index for each of those 500,000 rows, because the index does not have `CustomerId`, `TotalAmount` or the other columns.
3. A **Filter** on `CustomerId = @CustomerId`, which throws away 499,997 rows.

```mermaid
sequenceDiagram
  participant Q as Query for one shopper
  participant NC as IX_Orders_Status_OrderDate
  participant CI as Clustered index PK_Orders
  participant F as Filter on CustomerId
  Q->>NC: seek Status in Paid, Packed, Shipped
  NC-->>Q: 500,000 index rows, YEAR checked as residual
  loop once per index row, 500,000 times
    Q->>CI: key lookup by OrderSeq, root to leaf, about 3 pages
    CI-->>Q: full row with CustomerId and amounts
    Q->>F: does CustomerId match
    F-->>Q: almost always no
  end
  Q-->>Q: sort 3 surviving rows, return page 1
```

*The seek was real, so the plan "used an index". It just used the wrong one, and then paid for that 500,000 times.*

```mermaid
pie title Where the 1.6 million logical reads went, illustrative
  "Key lookups into the clustered index" : 1500000
  "Seek and range scan on the Status index" : 112000
  "Root and intermediate pages" : 407
```

*More than 90% of the work was lookups. The index seek itself was cheap.*

### Why the optimizer chose it

Rahul shows the estimated and actual row counts in the plan. The optimizer **guessed about 1,500 rows** would come out of the Status index seek, not 500,000. For 1,500 rows, 1,500 key lookups is a sensible plan. For 500,000 it is a disaster.

"How can it be so wrong?" asks Amit. "It has statistics on `OrderDate`."

"On the date, yes," says Rahul. "But the query asks for `YEAR()` of the date. Nobody has ever counted that."

Statistics are a histogram, a summary of the values in the plain column. For `YEAR(o.OrderDate)` the optimizer cannot use them, so it takes a **fixed guess** for how many rows match. The guess was much too low.

The other choices the optimizer had looked worse to it:

- An index that *does* have `CustomerId`: `IX_Orders_MerchantId_CustomerId` on `(MerchantId, CustomerId)`, made for the merchant portal. Because `MerchantId` is first, it cannot seek on `CustomerId` alone. It would have to scan the whole index.
- `UX_Orders_OrderId`, the GUID index, which does not help here.
- A full scan of the clustered index: 31 million rows.

### The three root causes

You write them on the board. You make it clear that the new design had reasonable code. The ORM (the library that turns code into SQL) produced the query from a very natural LINQ expression (`o.OrderDate.Year == DateTime.UtcNow.Year`). And nothing in the release process compared its plan with the old version.

1. **Wrong composite column order.** The only index with `CustomerId` has it second, after `MerchantId`. An index on `(A, B)` can seek on `A`, or on `A` and `B`, but not on `B` alone. SQL Server has no skip scan (jumping past the first column).
2. **A non-SARGable predicate.** `YEAR(OrderDate) = ...` hides the column inside a function. The engine cannot seek on it and cannot estimate it. It is also a bug: on 1 January, every order placed on 31 December and not yet delivered disappears from "In progress".
3. **GUID fragmentation in the non-clustered indexes.** Fixing the clustered key in week 2 did not remove GUIDs from the database. The login system gives `CustomerId` values as random GUIDs. So `IX_Orders_MerchantId_CustomerId` and `UX_Orders_OrderId` still get random inserts, have pages only about 60% full and split all the time. Also, the 500,000 key lookups were random reads across the clustered index. So most of them were not in the Hyperscale compute's cache and went to page servers.

"Three causes," says Vikram. "Which one do we fix first?"

"The date," says Rahul. "That's one line. The index comes after lunch."

```mermaid
timeline
  title Month 1, the My orders incident
  section Monday
    18.30 : My orders redesign ships, In progress becomes the default tab
  section Tuesday
    09.10 : Support tickets about a spinning orders page
    11.20 : CPU at 75 percent, page server reads up tenfold
    11.45 : Rahul captures the plan, 500,000 key lookups
    12.30 : Hotfix, the date predicate rewritten as a range
    14.00 : Covering index built online and resumable
    14.40 : My orders p99 back to 20 ms
  section Following weeks
    Week 2 : Index audit, 11 nonclustered indexes on Orders
    Week 3 : Batch inserts slow by 40 percent, write tax review
    Week 4 : Down to 6 indexes, plan regression checks in CI
```

*The emergency fix took three hours. The lasting fix, deciding which indexes ShopScale should and should not have, took the rest of the month.*

### The hotfix and the real fix

The quick fix (hotfix) at 12:30 is a one-line change, released in the normal way. Replace the function with a **range** on the plain column.

```sql
  AND  o.OrderDate >= DATEADD(MONTH, -6, SYSUTCDATETIME())   -- in-progress orders are never older than this
```

That alone lets the optimizer estimate correctly. It now chooses to scan `IX_Orders_MerchantId_CustomerId`. That is better but still reads the whole index. The real fix, built online at 14:00, is an index designed *for this query*:

```sql
CREATE NONCLUSTERED INDEX IX_Orders_CustomerId_OrderDate
    ON dbo.Orders (CustomerId, OrderDate DESC)
    INCLUDE (Status, TotalAmount, CurrencyCode, MerchantId, ItemCount, OrderId)
    WITH (ONLINE = ON, RESUMABLE = ON, MAXDOP = 4, FILLFACTOR = 90);
```

```text
Table 'Orders'. Scan count 1, logical reads 5, physical reads 0.
 SQL Server Execution Times: CPU time = 0 ms, elapsed time = 1 ms.
(3 rows affected)
```

From 1.6 million page reads to **5**. The seek goes straight to this shopper's rows. They are already in date order and have every column the page needs, so there are no lookups and no sort.

**Vikram** asks the question that every CTO asks next: "Great. So why don't we just index everything?" The rest of this chapter is the answer. In week 3, ShopScale learns it the hard way.

## Storage engine and core mechanics

> [!IMPORTANT]
> A plan that uses an index can still be slow. Check how many key lookups it does.

### The analogy: a library, its catalogue and the trip to the shelf

Think of the clustered index as the **library's shelves**, with books placed in order of call number (shelf code). A non-clustered index is a **card catalogue** sorted by something else, such as author. Each card shows the author, the title and the **call number** of the book.

If you only need the author and title, the card catalogue gives the answer by itself. That is a **covering** index. If you need the book's page count, you must walk to the shelf with the call number and take the book out.

That is a **key lookup**. One lookup is fine. ShopScale's "My orders" page walked to the shelves 500,000 times, for books it put straight back.

A **filtered** index is a card catalogue for one section only, such as "books on loan now". A **columnstore** is very different. Instead of books, the library keeps one huge compressed list for each fact ("all page counts", "all publication years").

So it can answer "average page count of books published in 2026" without opening one book.

### Non-clustered indexes and the key lookup

[Chapter 1](#db-storage-internals) showed the B+ tree. A non-clustered index is one more B+ tree, and each of its **leaf rows** (bottom-level rows) contains:

- the **index key** columns, in key order;
- any **`INCLUDE`** columns, stored only in the leaf rows and not sorted;
- the **row locator** (pointer to the row): the clustering key (for ShopScale, `OrderSeq`) or, for a heap, the RID.

Sometimes a query needs a column that is not in the leaf row. Then the plan adds a **Key Lookup** (or **RID Lookup** for a heap). For each matching row, it does a separate search of the clustered index from root to leaf, joined with **Nested Loops**.

Each lookup costs as many page reads as the clustered index has levels, usually three or four. For example, three rows cost nine to twelve extra reads, and nobody notices. 500,000 rows cost at least 1.5 million. The pages are wherever those rows are stored. That is random IO, one row at a time.

```mermaid
flowchart LR
  subgraph nc["IX_Orders_Status_OrderDate"]
    NR["NC root"] --> NL["NC leaf rows<br/>Status, OrderDate, OrderSeq"]
  end
  subgraph ci["PK_Orders clustered"]
    CR["Clustered root"] --> CM["Intermediate"]
    CM --> CL1["Leaf page<br/>full rows 1 to 40"]
    CM --> CL2["Leaf page<br/>full rows 41 to 80"]
    CM --> CL3["Leaf page<br/>full rows 9,001 to 9,040"]
  end
  NL -->|"OrderSeq 17"| CR
  NL -->|"OrderSeq 9,012"| CR
  NL -->|"OrderSeq 55"| CR
```

*Each arrow from the non-clustered leaf is a full trip down the clustered tree. A covering index removes all of them.*

At some number of rows, the optimizer decides it is cheaper to scan the whole table than to do lookups. This is called the **tipping point**. It is surprisingly low, often well under a few per cent of the table's rows.

That is because a scan reads pages in order and in large blocks, while lookups read them one at a time. The exact point depends on row size and cost estimates, so do not memorise a number.

Remember the idea: **lookups are fine for tens or hundreds of rows, and a warning sign for thousands.**

> **Aha!** "The query uses an index" tells you almost nothing. What matters is how many rows each step processes and how many times it runs. In the actual plan, look at **Actual Number of Rows** and **Number of Executions** on the Key Lookup. 500,000 executions explains everything.

### Choosing a clustered key

Every non-clustered index carries the clustering key, so your choice of clustered key affects the whole table. The usual rules:

1. **Narrow**: it is copied into every non-clustered index row.
2. **Unique**: if not, SQL Server adds a hidden 4-byte uniquifier (extra number) to repeated values.
3. **Static**: changing a clustering key moves the row and updates every non-clustered index.
4. **Always increasing**: inserts go at the end instead of splitting pages in the middle.

Here is how the common choices compare:

| Key | Size | Insert pattern | Strengths | Weaknesses |
|---|---|---|---|---|
| `int` / `bigint IDENTITY` | 4 / 8 bytes | Add at the end | Shortest, full pages, simple | Easy to guess, only the database can create it, queue on the last page with very many users |
| `bigint` from a `SEQUENCE` | 8 bytes | Add at the end | Like identity, but the app can get a range of numbers first | Same busy last page; gaps after a restart are normal |
| `uniqueidentifier DEFAULT NEWID()` | 16 bytes | **Random** | Unique everywhere, can be made anywhere, cannot be guessed | Page splits, \~60% full pages, longest key in every index |
| `uniqueidentifier DEFAULT NEWSEQUENTIALID()` | 16 bytes | Mostly increasing | Fewer splits than `NEWID()` | Only works as a column default. Can restart lower after a reboot or failover. Can be guessed. Still 16 bytes |
| ULID or UUIDv7 in `binary(16)` | 16 bytes | Increasing by time | Made by the app, in time order, unique everywhere | 16 bytes; needs a binary column and code in the app to make it |
| ULID or UUIDv7 in `uniqueidentifier` | 16 bytes | **Not increasing in SQL Server** | Familiar type | SQL Server sorts GUIDs in an order that breaks the time order, see below |
| Sequential GUID made by the app for SQL Server | 16 bytes | Mostly increasing | Made in the app, sorts well in SQL Server | Format depends on the library; 16 bytes |

#### The GUID sort-order trap

SQL Server does not compare `uniqueidentifier` values byte by byte from left to right. It compares the **last six bytes first**, then the groups before them. A **UUIDv7** or **ULID** puts its time value in the **first** six bytes.

So in a `uniqueidentifier` column, SQL Server looks at the increasing part *last*. Inserts are then random again in practice.

There are two fixes:

- store the ULID or UUIDv7 in a **`binary(16)`** column, which SQL Server compares byte by byte, so time order is kept; or
- make a GUID with the time bytes at the end, in SQL Server's order. EF Core's default value generator for `Guid` keys on SQL Server does this (a "sequential GUID" made for SQL Server; check the docs for your provider version). The old "COMB" GUID trick is the same idea.

`.NET`'s `Guid.CreateVersion7()` creates a standard UUIDv7. It is ideal for PostgreSQL's `uuid` type (compared byte by byte) and for `binary(16)` in SQL Server, but not for a `uniqueidentifier` clustered key.

#### The last-page hotspot and OPTIMIZE_FOR_SEQUENTIAL_KEY

A key that always increases has one weakness: every insert wants the **same last page**. With hundreds of sessions inserting at once, they queue on that page's latch (a short lock on a page in memory, `PAGELATCH_EX`).

This is called **last-page insert contention**. SQL Server 2019 added the index option **`OPTIMIZE_FOR_SEQUENTIAL_KEY = ON`**. It controls how threads enter the busy page, so the queue does not make throughput collapse.

It does not remove the busy page; it manages it. ShopScale turned it on for `PK_Orders` and `PK_OrderLines` in week 2.

For extremely high insert rates, there are other options. You can split the key by a hash so inserts go to several places, or move the busy table to memory-optimised tables. ShopScale is not big enough to need either.

```mermaid
quadrantChart
  title Clustered key choices for an insert-heavy table
  x-axis Random inserts --> Sequential inserts
  y-axis Wide key --> Narrow key
  quadrant-1 Best for clustering
  quadrant-2 Narrow but random
  quadrant-3 Worst for clustering
  quadrant-4 Sequential but wide
  bigint identity: [0.92, 0.85]
  int identity: [0.92, 0.95]
  bigint sequence: [0.88, 0.82]
  NEWID: [0.05, 0.15]
  NEWSEQUENTIALID: [0.7, 0.18]
  ULID in binary16: [0.82, 0.2]
  UUIDv7 in uniqueidentifier: [0.12, 0.18]
  EF sequential GUID: [0.75, 0.15]
```

*Sequential is much better than random. Narrow is a bit better than wide. ShopScale's rule became: a `bigint` clustered key inside the database, and a GUID or ULID as the public ID in a non-clustered unique index.*

> 🔗 **Deep dive:** Some ID systems are used across many servers: UUIDs, Snowflake IDs and ranges from a sequence. Their trade-offs are in [Part A: giving everything a unique name](#sd-coordination/h-part-a-giving-everything-a-unique-name) and [Unique IDs](#sd-coordination/h-unique-ids). Here we only care how the bytes sort.

### Composite column order: what an index can seek on

A composite index on `(A, B, C)` is sorted by `A`, then by `B` inside each `A`, then by `C` inside each `(A, B)`. It is like a phone book sorted by surname, then first name.

You can find everyone with one surname, or one exact surname and first name. But you cannot find everyone with one first name without reading the whole book.

So an index on `(A, B, C)` can **seek** on:

- `A`;
- `A` and `B`;
- `A`, `B` and `C`;
- `A` and a **range** on `B`, then check `C` inside that range (a residual filter).

It cannot seek on `B` alone or `C` alone. For example, the merchant portal's index starts with `MerchantId`. A shopper has no merchant number, so the engine must read that index from the first page to the last. SQL Server has no skip scan (PostgreSQL 18 added one, explained below).

The practical rule for column order:

1. **Equality columns first** (`CustomerId = @c`, `TenantId = @t`).
2. **Then the one range column** (`OrderDate >= @from`). Only one range can be used for seeking. Anything after the first range column is only checked row by row (residual).
3. **Then the sorting column**, if it is different, so the index returns rows already sorted and the plan needs no Sort step. If the range and the sort use the same column, like ShopScale's `OrderDate`, one column does both jobs.
4. **All other columns that the query only reads go in `INCLUDE`.**

```mermaid
flowchart TB
  Q["Predicate and ORDER BY<br/>CustomerId = @c<br/>OrderDate in the last 6 months<br/>ORDER BY OrderDate DESC"] --> E["1. Equality columns<br/>CustomerId"]
  E --> R["2. One range column<br/>OrderDate"]
  R --> S["3. Sort column<br/>OrderDate DESC, same column"]
  S --> I["4. INCLUDE what is only read<br/>Status, TotalAmount, CurrencyCode,<br/>MerchantId, ItemCount, OrderId"]
  I --> Res["IX_Orders_CustomerId_OrderDate<br/>seek, no lookups, no sort"]
  Bad["Status, OrderDate<br/>wrong leading column"] -.->|"cannot seek on CustomerId"| Q
  Bad2["MerchantId, CustomerId<br/>CustomerId second"] -.->|"full index scan"| Q
```

*Equality, range, sort, then include. If the first two are wrong, nothing else matters.*

#### What about "most selective column first"?

You will often hear that rule. It is only half true.

- **Among equality columns, the order hardly matters for that one query.** A seek on `(CustomerId, Status)` with both equal is just as exact as `(Status, CustomerId)`. Both go straight to the matching rows.
- **It matters for all other queries.** Only the first column can be searched alone. Put first the column that *other* queries filter on by itself.
- **It matters for statistics.** SQL Server builds a **histogram only on the first column** of an index's statistics. The other columns only get an average. A first column that filters well and is used often gives the optimizer better estimates.
- **Equality before range is more important than selectivity** (how well a column narrows the rows). For "this customer's recent orders", `(OrderDate, CustomerId)` is worse than `(CustomerId, OrderDate)`, even if dates are more selective. The range on `OrderDate` stops the seek from using `CustomerId`.

#### SARGability: predicates the engine can seek on

A predicate is **SARGable** (Search ARGument-able) when the engine can turn it into a seek range on an index. A simple rule: **keep the column plain, alone on one side of the comparison**.

```mermaid
mindmap
  root((Non-SARGable patterns))
    Functions on the column
      YEAR of OrderDate
      CONVERT date of a datetime column, sometimes fine
      UPPER or LTRIM of a name
    Implicit conversions
      nvarchar parameter on a varchar column
      int compared with a string
    Arithmetic on the column
      TotalAmount times 1.2 above 100
      DATEADD on the column instead of the constant
    Wildcards
      LIKE with a leading percent sign
    Null handling
      ISNULL of a column equals a value
      COALESCE of two columns
    Mixed OR across columns
      CustomerId equals x OR MerchantId equals y
```

*Move the function to the value side. Make parameter types match column types. When it matters, split an OR across different columns into a UNION ALL.*

Changes that ShopScale made:

| Non-SARGable | SARGable rewrite |
|---|---|
| `YEAR(OrderDate) = 2026` | `OrderDate >= '20260101' AND OrderDate < '20270101'` |
| `DATEDIFF(DAY, OrderDate, SYSUTCDATETIME()) < 30` | `OrderDate >= DATEADD(DAY, -30, SYSUTCDATETIME())` |
| `ISNULL(CouponCode, '') = @code` | `CouponCode = @code` (handle the empty case separately) |
| `LEFT(PostCode, 3) = 'SW1'` | `PostCode LIKE 'SW1%'` (a trailing wildcard is SARGable) |
| `TotalAmount * 1.2 > 100` | `TotalAmount > 100 / 1.2` |

**Implicit conversion** (the database changing a type on its own) is the one that is easy to miss. Suppose `Status` is `varchar(20)` and the application sends an `nvarchar` parameter. SQL Server must then convert the *column* to `nvarchar` (its type priority rules go that way), and the seek may become a scan.

[Chapter 3](#db-execution-plans) starts with exactly that bug in Amit's checkout search.

> **Mini-challenge:** an index exists on `dbo.Orders (MerchantId, Status, OrderDate)`. Which of these can seek on all three columns? (a) `MerchantId = 40017 AND Status = 'Paid' AND OrderDate >= @from`. (b) `MerchantId = 40017 AND OrderDate >= @from`. (c) `Status = 'Paid' AND OrderDate >= @from`. (d) `MerchantId = 40017 AND Status IN ('Paid','Packed') AND OrderDate >= @from`.

<details><summary>Answer</summary>

(a) seeks on all three. (d) does too: an `IN` list on `Status` becomes two seek ranges, each with `OrderDate >= @from`. (b) seeks on `MerchantId` only and checks `OrderDate` row by row, because `Status` is missing. (c) cannot seek at all, because there is no condition on the first column, `MerchantId`. It becomes a scan.

</details>

### Covering indexes and INCLUDE

A **covering** index contains every column the query uses (in `SELECT`, `WHERE`, `JOIN`, `ORDER BY` and `GROUP BY`). So the plan never needs to read the clustered index.

You can cover a query by putting columns in the **key** or in **`INCLUDE`**:

| | Key columns | `INCLUDE` columns |
|---|---|---|
| Stored at | Every level of the B+ tree | Leaf level only |
| Sorted | Yes, usable for seeks and ordering | No |
| Size limits | 900 bytes for a clustered key, 1,700 bytes for a non-clustered key, 32 key columns | Much higher; LOB (large object) types allowed |
| Cost of changes | Updating a key column moves the index row | Updating an included column changes the leaf row where it is |
| Use for | Filtering and ordering | Columns that are only returned |

The rule: **key columns are for finding and sorting; included columns only carry data.** Some columns are only returned. Putting one in the key makes the middle pages bigger for no gain. It also makes updates to that column cost more.

```mermaid
flowchart TB
  Start["Query needs columns<br/>not in the index"] --> N{"How many rows<br/>need lookups?"}
  N -->|"tens"| Keep["Accept the lookups"]
  N -->|"thousands or more"| F{"Is the query frequent<br/>or latency-critical?"}
  F -->|"no"| Keep2["Accept, or tune later"]
  F -->|"yes"| W{"Are the extra columns<br/>small and rarely updated?"}
  W -->|"yes"| Inc["Add them to INCLUDE"]
  W -->|"no, wide or hot"| Alt["Return fewer columns,<br/>or a separate narrow index<br/>plus a second query"]
  Inc --> Check["Check the index is not now<br/>a near copy of the table"]
```

*Covering is the best single fix for slow reads. It is also the easiest way to end up with ten near-copies of your table.*

> **Watch out!** `SELECT *` makes covering impossible. Every new column added to the table causes a key lookup in every query that selects everything. ShopScale's code review rule is "name your columns". The ORM queries were changed to select only what each page shows.

### Foreign keys are not indexed for you

A **foreign key** is a rule that says a value in one table must exist in another. A primary key gets an index automatically. A foreign key does **not**, in SQL Server or in PostgreSQL. Many people find this out from a slow delete.

**The everyday example:** a library has a rule that every loan slip names a real member. To close one member's account, someone must search every loan slip, unless the slips are also filed by member.

The missing index hurts in two places:

1. **Joins.** A query that fetches the child rows of one parent may have to read the whole child table.
2. **Deleting a parent row, or changing its key.** The engine must check that no child row still points to it. Without an index it scans the child table, and it can lock many rows while it does.

This query lists SQL Server foreign keys whose first column doesn't lead any index.

```sql
SELECT fk.name AS ForeignKey,
       OBJECT_NAME(fk.parent_object_id) AS ChildTable,
       COL_NAME(fkc.parent_object_id, fkc.parent_column_id) AS FirstColumn
FROM   sys.foreign_keys AS fk
JOIN   sys.foreign_key_columns AS fkc
       ON  fkc.constraint_object_id = fk.object_id
       AND fkc.constraint_column_id = 1
WHERE  NOT EXISTS (
         SELECT 1 FROM sys.index_columns AS ic
         WHERE  ic.object_id   = fkc.parent_object_id
           AND  ic.column_id   = fkc.parent_column_id
           AND  ic.key_ordinal = 1);
```

Treat the result as a list of questions, not a list of orders. For a key of two or more columns, check the whole column order by hand.

For example, say `dbo.OrderLines` has a foreign key to a products table, and no index that starts with `ProductId`. The numbers here are for illustration. Removing one old product makes the engine read 70 million lines to prove that none uses it. With an index on `ProductId`, it needs a few page reads.

**Add the index** when you join on the column, filter by it, or delete parent rows. An index that already starts with that column is enough, so don't add a second one. **Skip it** when the parent is a tiny lookup table whose rows never change, and no query filters by that column. Every extra index makes writes slower.

The mistake people make is `ON DELETE CASCADE` (delete the children automatically) with no index on the child. One small delete then scans and locks a huge table. For large removals, delete the children yourself in small batches.

### Filtered indexes

A **filtered index** has a `WHERE` condition. It stores only the matching rows. ShopScale's fulfilment workers keep asking, per merchant, for orders that are paid and not yet packed. Out of 31 million orders, only a few thousand are in that state at any moment.

```sql
CREATE NONCLUSTERED INDEX IX_Orders_AwaitingPacking
    ON dbo.Orders (MerchantId, OrderDate)
    INCLUDE (OrderId, CustomerId, ItemCount)
    WHERE Status = 'Paid'
    WITH (ONLINE = ON);
```

The index has a few thousand rows instead of 31 million. It is tiny and always in memory. An order only costs index updates while it is in the `Paid` state. For example, an order is paid at 10:00 and packed at 10:40. It is in this index for 40 minutes, and then it's gone. This index replaced the old `(Status, OrderDate)` index. That one held every order ever placed just to find the few that mattered.

Filtered indexes have some traps:

- **The database must be sure, when it builds the plan, that the query matches the filter.** `WHERE Status = 'Paid'` with a fixed value matches. `WHERE Status = @status` with a parameter does **not**, because a saved plan must also work for `@status = 'Delivered'`. Use the fixed value, or `OPTION (RECOMPILE)`, or separate code for each status.
- **Session settings must be correct.** This applies when you create or use a filtered index, or change rows in its table. `ANSI_NULLS`, `QUOTED_IDENTIFIER` and related `SET` options must be ON (the same set as for indexed views). Modern drivers use the right defaults. Old tools and some scripts do not, and their inserts fail.
- **Filter conditions must be simple**: comparisons, `IN`, `IS NULL`, `IS NOT NULL`, joined with `AND`. No functions or computed columns. Check the docs for the exact rules.
- **Statistics on filtered indexes update late.** The automatic update is triggered by changes counted across the whole table, not just the filtered rows. So the statistics can be out of date. If good estimates matter, update them on a schedule.

A filtered index is also the clean way to enforce "**unique when present**" (no repeats, but empty is allowed):

```sql
CREATE UNIQUE NONCLUSTERED INDEX UX_Orders_ExternalRef
    ON dbo.Orders (MarketplaceExternalRef)
    WHERE MarketplaceExternalRef IS NOT NULL;
```

### Columnstore indexes for analytics

Merchants want a dashboard: sales by day, category and payment method, for the last 13 months.

"That's three columns," says Ashok. "Why does it take so long?"

"Because a row store keeps whole rows together," says Rahul. "We read tens of millions of order lines, with every column, and use only three."

A **columnstore index** stores each column separately:

- Rows are grouped into **rowgroups** of up to **1,048,576 rows**.
- In each rowgroup, each column is stored as a compressed **segment**. Similar values compress very well, often about ten times smaller (illustrative; it depends on the data).
- Each segment keeps its **min and max** values. So a query that filters on a date range can skip whole rowgroups. This is called **segment elimination**.
- New rows first go into a row-based **delta store** (a holding area). When it is full, a background task, the **tuple mover**, compresses it. Bulk loads of at least **102,400 rows** go straight into compressed rowgroups.
- Deleted rows are marked in a **delete bitmap**. An update is a delete plus an insert.
- Queries on columnstore run in **batch mode**. Each step handles about 900 rows at a time instead of one, which uses much less CPU.

```mermaid
flowchart LR
  Ins["New order lines"] --> DS["Delta store<br/>rowstore, OPEN"]
  DS -->|"reaches about 1 million rows"| TM["Tuple mover<br/>compresses"]
  Bulk["Bulk load of 102,400 rows or more"] --> RG
  TM --> RG["Compressed rowgroup<br/>up to 1,048,576 rows"]
  RG --> S1["Segment: OrderDate<br/>min and max kept"]
  RG --> S2["Segment: CategoryId"]
  RG --> S3["Segment: LineAmount"]
  RG --> DB["Delete bitmap<br/>marks deleted rows"]
```

*A query that needs three columns reads three compressed segments per rowgroup. It skips rowgroups whose date range cannot match.*

For example, a merchant asks for March. One rowgroup has a min of 2 June and a max of 9 June. No row from March can be in there, so the engine doesn't open it.

```mermaid
stateDiagram-v2
  [*] --> OPEN: trickle inserts land in a delta store
  OPEN --> CLOSED: delta store reaches the rowgroup size
  CLOSED --> COMPRESSED: tuple mover compresses it
  [*] --> COMPRESSED: bulk load of 102,400 rows or more
  COMPRESSED --> TOMBSTONE: merged or rebuilt by reorganize
  TOMBSTONE --> [*]: removed by cleanup
```

*These are the rowgroup states that `sys.dm_db_column_store_row_group_physical_stats` shows. Many small compressed rowgroups, or a big OPEN delta store, mean compression is not keeping up.*

There are two common types:

- A **clustered columnstore index** stores the whole table by column. It is the default for large main tables (fact tables) in a data warehouse. SQL Server 2022 and Azure SQL also support **ordered** clustered columnstore. It sorts data by one column when built, so more segments can be skipped.
- A **non-clustered columnstore index** on a normal row-store table gives **real-time operational analytics**. Transactions use the B+ trees and dashboards use the columnstore, on the same data. The `COMPRESSION_DELAY` option keeps new, still-changing rows in the delta store for some minutes. So busy rows are not compressed and then updated straight away.

ShopScale added a non-clustered columnstore on `dbo.OrderLines` for the merchant dashboard, with a 60-minute compression delay. In the DTU model, columnstore has depended on the tier (Standard S3 and above, and Premium). In vCore it is available in all tiers. Check the current docs.

> **Watch out!** On Hyperscale, a **named replica** reads the *same* pages as the primary. You cannot create an index that exists only on the replica. Every index that the reporting replica needs is also updated by every insert on the primary. Moving reads to a replica saves CPU, not index updates. Truly separate analytics stores are covered in the [Data Engineering track](#de-story).

### Write amplification: the index tax

Back to Vikram's question: "Why don't we just index everything?" Write amplification means one change causes many writes.

Every index is updated **immediately, inside the same transaction** as the write. For one insert into `dbo.Orders`:

- one new row in the clustered index;
- one new row in **every** non-clustered index (filtered indexes only if the row matches);
- log records for each of these changes;
- a possible page split in each of those B+ trees, each with its own log records;
- latches on each leaf page used, and locks on each index key.

Updates are different. Changing a column only affects the indexes that contain it (as key or include). Changing a **key** column of an index moves the row inside that index: a delete plus an insert.

```mermaid
sequenceDiagram
  participant App as Batch order import
  participant CI as PK_Orders clustered
  participant N1 as UX_Orders_OrderId
  participant N2 as IX_Orders_CustomerId_OrderDate
  participant N3 as Eight more NC indexes
  participant Log as Transaction log
  App->>CI: insert row at the end, sequential
  CI->>Log: log record
  App->>N1: insert random GUID key, may split
  N1->>Log: log record, plus split records
  App->>N2: insert by CustomerId, random GUID, may split
  N2->>Log: log record, plus split records
  App->>N3: eight more inserts, several random
  N3->>Log: eight or more log records
  Log-->>App: commit waits for all of it to flush
```

*One insert, eleven B+ tree inserts, and at least eleven log records. Two of the non-clustered keys start with random GUIDs, so they split.*

ShopScale learned this in **week 3**. After the "My orders" success, several teams added indexes for their own pages. `dbo.Orders` reached **eleven** non-clustered indexes.

A nightly job bulk-inserts orders from partner sales channels. It became about 40% slower, and the log created during the job doubled. Some new indexes started with `CustomerId` or `OrderId` (random GUIDs).

So each one added page splits as well as rows.

The team checked (audited) the indexes with `sys.dm_db_index_usage_stats`. It counts **reads** (seeks, scans, lookups) and **writes** (updates) for each index since the last restart or failover:

| Index | Reads in 30 days | Writes in 30 days | Verdict |
|---|---|---|---|
| `IX_Orders_CustomerId_OrderDate` | 41 million seeks | 2.6 million | Keep |
| `IX_Orders_AwaitingPacking` (filtered) | 8 million seeks | 0.4 million | Keep, filtered pays off |
| `IX_Orders_MerchantId_CustomerId` | 12 scans | 2.6 million | Drop, replaced by better indexes |
| `IX_Orders_CustomerId` | 3,100 seeks | 2.6 million | Drop, the first column of `CustomerId_OrderDate` already does this |
| `IX_Orders_Status_OrderDate` | 0 | 2.6 million | Drop, replaced by the filtered index |
| `IX_Orders_OrderDate_Status_Merchant` and `IX_Orders_OrderDate_Merchant` | 900 seeks between them | 5.2 million | Merge into one |

*Illustrative numbers. Usage counts reset on restart and failover. Before you drop anything, check that the counting period covers a full business cycle, including month-end.*

They went from eleven non-clustered indexes to **six**, and the import was as fast as before. The Tier 2 interview bank asks the classic form of this story as one question: a covering index fixes checkout and slows batch inserts. Make sure you can tell it in your own words.

How to balance reads and writes:

1. **Know how often each table is written.** An index on a table with 50 writes a day is nearly free. On `dbo.Orders` at 900 inserts a second, each index has a real cost.
2. **Widen an existing index before you add a new one.** `(CustomerId, OrderDate) INCLUDE (...)` serves both "orders by customer" and "orders by customer and date".
3. **Use filtered indexes for busy parts of a table**, so the index is only updated while a row is in that part.
4. **Avoid random first columns** on tables with many inserts where you can. If you cannot, give those indexes a lower fill factor (leave free space) and accept it.
5. **Write in batches.** Fewer, larger transactions share each log write across many index changes.
6. **Measure, don't guess**: check log created, `WRITELOG` waits and insert time before and after each index change, and record them in the change record.

> **Interview tip:** if someone asks "how many indexes should a table have?", do not give a number. Say it depends on the **read-to-write ratio**, the **write rate**, and **whether each index is worth its cost** in measured reads. Then explain how you would check it with usage statistics over a full business cycle.

### The missing-index DMVs: useful, and naive

Each time the optimizer builds a plan and thinks an index would help, it saves a **missing-index suggestion**. You can see them in the plan XML (the green "Missing Index" hint in tools) and in four DMVs:

- `sys.dm_db_missing_index_details`: the table, plus **equality columns**, **inequality columns** and **included columns**.
- `sys.dm_db_missing_index_groups` and `sys.dm_db_missing_index_group_stats`: how often it would have been used and the estimated improvement.
- `sys.dm_db_missing_index_group_stats_query` (SQL Server 2019 and later, and Azure SQL): which **queries** generated each suggestion.

For the "My orders" query, the suggestion was: equality on `CustomerId`, inequality on `Status`, include `OrderDate`, `TotalAmount`, `CurrencyCode`, `MerchantId`, `ItemCount`. It was close, but it got two things wrong:

- It put **`OrderDate` in `INCLUDE`**, not in the key. The DMVs ignore `ORDER BY`, so the suggested index would still need a sort.
- It made **`Status` a key column**. That helps this query only a little, and the index would move rows every time an order changes status.

The general warnings:

1. **No write cost.** The suggested "improvement" is only for reads. It never mentions inserts, log size or memory.
2. **Column order is simple.** Equality columns are listed in the table's column order, not by how useful they are, and sort order is ignored.
3. **No merging.** Similar queries give almost the same suggestions. If you create them all, your indexes overlap.
4. **Only normal row-store B+ tree indexes.** It never suggests filtered, columnstore or indexed-view options.
5. **Limited and temporary.** The DMVs hold a limited number of suggestions (a documented limit of a few hundred groups; check the docs). They reset on restart, failover or a metadata (table design) change.
6. **Estimates come from the same optimizer** that may have guessed wrong in the first place.

```mermaid
flowchart TB
  DMV["Missing-index suggestion"] --> Q1{"Which queries produced it?<br/>group_stats_query"}
  Q1 --> Q2{"Is the query frequent<br/>or business-critical?"}
  Q2 -->|"no"| Skip["Ignore"]
  Q2 -->|"yes"| Q3{"Can an existing index<br/>be widened instead?"}
  Q3 -->|"yes"| Widen["Widen it, key or INCLUDE"]
  Q3 -->|"no"| Design["Design the key order yourself:<br/>equality, range, sort"]
  Design --> Cost["Estimate the write cost:<br/>table write rate, key randomness"]
  Widen --> Cost
  Cost --> Test["Test with the real query,<br/>STATISTICS IO and plan"]
  Test --> Ship["Create ONLINE and RESUMABLE,<br/>then watch inserts and log"]
```

*Treat the DMVs as a list of questions, not a list of answers.*

Azure SQL Database's **automatic tuning** can create and drop indexes for you. But in Azure the defaults are **`CREATE_INDEX = OFF`** and **`DROP_INDEX = OFF`**, with **`FORCE_LAST_GOOD_PLAN = ON`**. ShopScale creates indexes by hand with review, because a person must weigh the write cost on `dbo.Orders`.

It keeps automatic plan correction on. [Chapter 3](#db-execution-plans) explains plan correction and Query Store.

### The finished model

After month 1, the index design for the order tables looks like this. The diagram notes list the key columns of each index.

```mermaid
erDiagram
  CUSTOMER ||--o{ ORDERS : places
  MERCHANT ||--o{ ORDERS : receives
  ORDERS ||--|{ ORDERLINES : contains
  ORDERS {
    bigint OrderSeq PK "clustered, identity, sequential key optimised"
    uniqueidentifier OrderId "nonclustered unique, public id"
    uniqueidentifier CustomerId "IX CustomerId, OrderDate DESC with INCLUDE"
    int MerchantId "filtered IX for Status Paid"
    datetime2 OrderDate
    varchar Status
    decimal TotalAmount
  }
  ORDERLINES {
    bigint OrderLineId PK "clustered, identity"
    bigint OrderSeq FK "IX OrderSeq for joins"
    int ProductId
    int CategoryId "in the nonclustered columnstore"
    decimal LineAmount "in the nonclustered columnstore"
  }
  CUSTOMER {
    uniqueidentifier CustomerId PK
  }
  MERCHANT {
    int MerchantId PK
  }
```

*Short, increasing clustered keys. One covering index for each important query type. A filtered index for the busy part. Columnstore only where reports need it.*

### NULL, and where to put a join filter

**NULL means "we don't know".** SQL has three answers to a comparison: true, false and unknown. Any comparison with NULL is unknown, and `WHERE` keeps only true. So `Country <> 'IN'` silently drops the merchants who have no country. The "equal" list and the "not equal" list don't add up to the whole table. Use `IS NULL` to find them, never `= NULL`. Decide what they mean in your report: include them, or show them as "unknown". If a value must exist, make the column `NOT NULL`. The same trap hits `NOT IN`: one NULL in the list can return no rows at all.

**In a left join, ON and WHERE differ.** A left join keeps every row from the left table. When nothing matches, the right columns are NULL. A later `WHERE` on a right column then fails for those rows, so they disappear. Your left join now behaves like an inner join. `ON` decides which rows match. `WHERE` decides which rows survive.

This query lists every merchant, with this month's payouts if there are any.

```sql
SELECT m.MerchantId, p.PayoutId
FROM   dbo.Merchants AS m
LEFT JOIN dbo.Payouts AS p
       ON p.MerchantId = m.MerchantId
      AND p.PaidOn >= '20261201';      -- stays in ON
```

Move the date line into `WHERE`, and merchants without a payout vanish. To test such a query, pick one merchant who you know has no payout. Look for that merchant in the result. Also compare the number of distinct merchants with the merchant table.

### When maintenance no longer fits in the night

Rebuilding an index, updating statistics and checking the database take longer as the data grows. The quiet hours don't grow. One day the job still runs when the first customers arrive.

**The everyday analogy:** a cleaner needs two hours for a small shop. The shop gets new floors every year, but opening time stays at eight.

You can see it early. Write down the run time each month. For illustration, 2 hours in January and 15 minutes more each month reach a 4-hour window after eight months.

Then work in this order:

1. **Ask if the job is needed.** Many teams rebuild everything each night out of habit. Often the fresh statistics made the queries faster, and those are much cheaper to update alone.
2. **Work only on what changed.** Split the table by month (partitions). Old months don't change, so leave them alone.
3. **Make the data smaller.** Move old rows to an archive, or remove whole partitions. That's quick, while deleting row by row is slow and fills the log.
4. **Use operations that can pause.** In Azure SQL, an online index rebuild can be resumable, with a time limit for each run. It stops when the time is up, and your job must start it again (`RESUME`) the next night.

Step 3 needs a person, not a script. Who may say that rows from 2019 can go? Give each large table an **owner**, a rule for how long rows stay, and a place where old rows can still be read. Ask the legal team, because some records must be kept for years.

**The mistake:** you move the job to the weekend. That gives you some months, and nobody deals with the growth.

## Boundaries, trade-offs and anti-patterns

More indexes are not always better.

### When to use it

- **A frequent query with a selective filter** (one that keeps few rows) on a large table. "This customer's orders", "this merchant's paid orders", "this order's lines". Design a covering index in the order equality, range, sort.
- **Key lookups that run thousands of times** in an actual plan. Cover the query, or select less.
- **A busy small part of a big table**: work queues, open orders, events not yet processed. Use a filtered index.
- **Totals over millions of rows**: dashboards, month-end reports. Use columnstore on the table or, better, on a separate analytics store.
- **Rules about uniqueness**: a unique index is the only reliable way to enforce "only one of these". This includes "unique when not null" with a filtered unique index.

### When NOT to use it

- **Tiny tables.** A table that fits in a few pages is faster to scan than to seek. Indexes only add write cost.
- **Columns that nobody filters, joins or sorts on.** "Index every foreign key" is a good default for joins and cascading deletes. "Index every column" is not.
- **Filters that match almost every row**, when used alone, like `IsDeleted = 0` on a table where 99% of rows are not deleted. A normal index on that column is useless. A filtered index for the 1% is the opposite and can be useful.
- **Tables that are mostly written**, such as audit logs and event streams that only bulk jobs read. Keep only the clustered key, or a clustered columnstore if they are used for analysis.
- **One index per query.** If ten queries each get their own index, you have built ten partial copies of the table. Look for one wider index that serves several.

### Hard boundaries and costs

| Boundary | Value or behaviour | Consequence |
|---|---|---|
| Key size | 900 bytes for a clustered key, 1,700 bytes for a non-clustered key | Long `nvarchar` keys fail at insert time, not at create time, if a real value is over the limit |
| Key columns | Up to 32 | Not a goal. More than four or five key columns usually means a design problem |
| Non-clustered indexes per table | Up to 999 | Also not a goal |
| Clustering key | Copied into every non-clustered index | A 16-byte key costs 16 bytes per row in every index |
| Seek on composite indexes | First columns only; one range column | No skip scan in SQL Server |
| Statistics histogram | Only the first column of the statistics object | Later columns get only an average (density), not a histogram |
| Filtered indexes | Must surely match when the plan is built | Queries with parameters usually cannot use them |
| Columnstore | Rowgroups up to 1,048,576 rows; bulk loads of 102,400 rows or more skip the delta store | Small steady inserts and frequent updates keep data in the delta store |
| Hyperscale named replicas | Share the primary's indexes | No replica-only indexes; the primary pays to update them |
| Every index | Updated in the same transaction as the write | More indexes means more log, more latches, longer commits |

> **Watch out!** Jobs that rebuild every index every night can do more harm than good on Azure SQL Database. They create a lot of log and compete with normal work. On Hyperscale they send every page through the log service. Rebuild or reorganise based on **page fullness** and measured scan speed. Use `ONLINE = ON` and `RESUMABLE = ON`, and update statistics separately from rebuilds. Community maintenance scripts (Ola Hallengren's are the best known) let you set those limits.

## Cross-engine comparison

Vivek finds the row "Default indexing" and is pleased. "In Cosmos DB, every property has an index. I don't have to do anything!"

"Now read the last row," says Nisha.

| Concept | Azure SQL / SQL Server | PostgreSQL (flexible server) | Azure Cosmos DB for NoSQL |
|---|---|---|---|
| Table organisation | Clustered B+ tree or heap | Heap only; `CLUSTER` or `REPACK` reorder once | Items grouped by partition key |
| Secondary index points to | Clustering key or RID | Tuple address (ctid) | Internal; the index is per physical partition |
| Covering | `INCLUDE` on non-clustered indexes | `INCLUDE` on B-tree indexes (PostgreSQL 11 and later); index-only scans also need the visibility map | Not applicable; queries read items |
| Filtered or partial | Filtered index, simple predicates | **Partial index**, any immutable predicate | No; exclude paths instead |
| Expression index | Index on a persisted computed column | **Expression index** directly | No |
| Skip scan | No | **Yes**, B-tree skip scan in PostgreSQL 18 | Not applicable |
| Columnar | Clustered and non-clustered columnstore | No built-in columnar storage; extensions exist, check what flexible server allows | Separate analytical options; check the current docs |
| Time-ordered UUID | Sequential GUID formats or `binary(16)` | `uuidv7()` in PostgreSQL 18, sorts naturally in `uuid` | Not relevant to distribution |
| Default indexing | Only what you create | Only what you create (plus primary key and unique constraints) | **Every property, by default** |
| Unused index evidence | `sys.dm_db_index_usage_stats` | `pg_stat_user_indexes.idx_scan` | Indexing metrics and query RU charges |
| Suggestions | Missing-index DMVs, automatic tuning (off by default for indexes in Azure) | No built-in DMV; extensions such as `hypopg` and the service's index tuning feature, check availability | Index metrics in query responses |
| Online build | `ONLINE = ON`, `RESUMABLE = ON` | `CREATE INDEX CONCURRENTLY` | Index transformations run online in the background |
| Write amplification | One entry per index per insert; updates affect only indexes that contain changed columns | Non-HOT updates add entries to **every** index | Write RU grows with the number of indexed paths |

### PostgreSQL: same ideas, different edges

PostgreSQL's B-tree index follows the same ideas: equality columns first, then a range, then sorting, and `INCLUDE` for extra columns. The ShopScale payments ledger uses the same pattern for "this merchant's recent entries":

```sql
CREATE INDEX CONCURRENTLY ix_entries_merchant_created
    ON ledger.entries (merchant_id, created_at DESC)
    INCLUDE (amount, currency, entry_type);
```

Four differences matter in real work.

**There is no clustered index.** The table is a heap. So even a "primary key lookup" searches the index and then reads the heap. An **index-only scan** can skip the heap only for pages that the **visibility map** marks as visible to everyone.

On a busy table where vacuum (cleanup) is behind, `EXPLAIN (ANALYZE)` shows "Heap Fetches" rising, and the covering index stops covering. Keeping vacuum healthy is part of indexing in PostgreSQL ([Chapter 5](#db-postgres-mvcc)).

**Partial indexes are more flexible** than SQL Server's filtered indexes: any immutable condition (one that always gives the same result) works. The matching warning is similar. With prepared statements, PostgreSQL may switch to a general plan after a few runs.

A general plan cannot prove that a parameter matches the partial index's condition. For queue-style queries, write the condition as a fixed value.

**Updates cost more index work.** Some updates are not **HOT** updates: they change an indexed column, or the new version does not fit on the same page. Such an update must add a new entry to **every** index on the table, because the new row version has a new address. For example, take a table with four indexes. One payout changes an indexed column. That's one new row version and four new index entries.

So each extra index on a busy PostgreSQL table costs more than in SQL Server. Watch `n_tup_hot_upd` compared with `n_tup_upd` in `pg_stat_user_tables`. Leave free space with a lower `fillfactor` on busy tables.

**PostgreSQL 18 added B-tree skip scan**: a query with no condition on the first column of a multi-column index can still use it. This works well when that first column has few different values. It is useful, but it is not a reason to get column order wrong.

[Chapter 6](#db-postgres-scale) covers the other index types: GIN for JSONB and arrays, BRIN for huge tables that only grow, and GiST for ranges and shapes.

### Cosmos DB: index everything, then take it back

Cosmos DB does the opposite of SQL by default. Every property of every item is **indexed automatically** with a range index, so any filter works from day one. You tune it by **excluding** paths you never query.

You also add **composite indexes** for queries that `ORDER BY` several properties, or filter on one and sort on another. An `ORDER BY` on more than one property needs a matching composite index.

The cheapest operation is a **point read** by `id` and partition key. It does not use the index at all and costs about 1 RU for a 1 KB item. Queries use the index and cost more.

Writes pay for every indexed path. That is why "index everything" doubled ShopScale's write RUs in month 7. [Chapter 8](#db-cosmos-modeling) tells that story and shows how to design an indexing policy for the `carts` and `orders-view` containers.

There are no filtered or covering indexes. When you need another way to search at large scale, you keep a second container up to date from the change feed (the list of changes). This is the **index table** pattern.

```mermaid
flowchart LR
  subgraph sqls["Azure SQL"]
    S1["Clustered B+ tree<br/>the table"] --> S2["NC index plus INCLUDE<br/>covering"]
    S1 --> S3["Filtered NC index<br/>hot subset"]
    S1 --> S4["NC columnstore<br/>analytics"]
  end
  subgraph pgx["PostgreSQL"]
    P1["Heap"] --> P2["B-tree plus INCLUDE<br/>index-only if visible"]
    P1 --> P3["Partial index<br/>hot subset"]
    P1 --> P4["Expression index"]
  end
  subgraph cdb["Cosmos DB"]
    C1["Items by partition key"] --> C2["Automatic range index<br/>on every path"]
    C2 --> C3["Excluded paths<br/>cheaper writes"]
    C2 --> C4["Composite indexes<br/>multi-property ORDER BY"]
  end
```

*Three engines, one trade-off: every structure that makes a read cheaper makes a write more expensive.*

> 🔗 **Deep dive:** [Pattern: Index Table](#dp-sharding-index-static/h-pattern-index-table) covers this pattern, for engines and containers that cannot give you the secondary index you need. [Reporting and analytics without hurting checkout](#services-data/h-reporting-and-analytics-without-hurting-checkout) explains how to keep analysis work off the checkout database.

## Scripts and Azure tuning

These scripts help you measure before and after, find weak or repeated indexes and build new ones online.

### 1. Measure before and after

```sql
SET STATISTICS IO, TIME ON;

DECLARE @CustomerId uniqueidentifier = '6F9619FF-8B86-D011-B42D-00C04FC964FF';

SELECT o.OrderId, o.OrderDate, o.Status, o.TotalAmount, o.CurrencyCode, o.MerchantId, o.ItemCount
FROM   dbo.Orders AS o
WHERE  o.CustomerId = @CustomerId
  AND  o.Status IN ('Paid', 'Packed', 'Shipped')
  AND  o.OrderDate >= DATEADD(MONTH, -6, SYSUTCDATETIME())
ORDER BY o.OrderDate DESC
OFFSET 0 ROWS FETCH NEXT 20 ROWS ONLY;

SET STATISTICS IO, TIME OFF;
```

Compare logical reads, not elapsed time. Elapsed time depends on what was already in the cache.

### 2. Query Store: the heaviest queries by reads

```sql
SELECT TOP (20)
       q.query_id,
       SUBSTRING(qt.query_sql_text, 1, 200)          AS query_text,
       SUM(rs.count_executions)                      AS executions,
       SUM(rs.avg_logical_io_reads * rs.count_executions) AS total_logical_reads,
       MAX(rs.max_logical_io_reads)                  AS max_reads_one_execution
FROM   sys.query_store_query          AS q
JOIN   sys.query_store_query_text     AS qt ON qt.query_text_id = q.query_text_id
JOIN   sys.query_store_plan           AS p  ON p.query_id = q.query_id
JOIN   sys.query_store_runtime_stats  AS rs ON rs.plan_id = p.plan_id
JOIN   sys.query_store_runtime_stats_interval AS i
       ON i.runtime_stats_interval_id = rs.runtime_stats_interval_id
WHERE  i.start_time > DATEADD(HOUR, -24, SYSUTCDATETIME())
GROUP BY q.query_id, qt.query_sql_text
ORDER BY total_logical_reads DESC;
```

To find plans with key lookups in Query Store, search the saved plan XML. It is a text search, so run it at a quiet time.

```sql
SELECT p.plan_id, p.query_id, p.last_execution_time
FROM   sys.query_store_plan AS p
WHERE  p.query_plan LIKE N'%Lookup="1"%'
  AND  p.last_execution_time > DATEADD(DAY, -1, SYSUTCDATETIME());
```

### 3. Index usage: reads against writes

```sql
SELECT OBJECT_SCHEMA_NAME(i.object_id) + N'.' + OBJECT_NAME(i.object_id) AS table_name,
       i.name                                     AS index_name,
       i.type_desc,
       i.has_filter,
       ISNULL(us.user_seeks, 0)                   AS seeks,
       ISNULL(us.user_scans, 0)                   AS scans,
       ISNULL(us.user_lookups, 0)                 AS lookups,
       ISNULL(us.user_updates, 0)                 AS writes,
       us.last_user_seek, us.last_user_scan,
       ps.used_page_count * 8 / 1024              AS size_mb
FROM   sys.indexes AS i
LEFT JOIN sys.dm_db_index_usage_stats AS us
       ON us.object_id = i.object_id AND us.index_id = i.index_id AND us.database_id = DB_ID()
JOIN   (SELECT object_id, index_id, SUM(used_page_count) AS used_page_count
        FROM sys.dm_db_partition_stats GROUP BY object_id, index_id) AS ps
       ON ps.object_id = i.object_id AND ps.index_id = i.index_id
WHERE  OBJECTPROPERTY(i.object_id, 'IsUserTable') = 1
  AND  i.type_desc = N'NONCLUSTERED'
ORDER BY writes DESC;

-- How long has the counting window been open? Usage stats reset on restart and failover.
SELECT sqlserver_start_time FROM sys.dm_os_sys_info;
```

### 4. Overlapping indexes: the left-prefix check

```sql
WITH keys AS (
    SELECT ic.object_id, ic.index_id, i.name,
           STRING_AGG(c.name + CASE WHEN ic.is_descending_key = 1 THEN ' DESC' ELSE '' END, ', ')
               WITHIN GROUP (ORDER BY ic.key_ordinal) AS key_cols
    FROM   sys.index_columns AS ic
    JOIN   sys.columns AS c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
    JOIN   sys.indexes AS i ON i.object_id = ic.object_id AND i.index_id = ic.index_id
    WHERE  ic.key_ordinal > 0 AND i.type_desc = N'NONCLUSTERED' AND i.has_filter = 0
    GROUP BY ic.object_id, ic.index_id, i.name
)
SELECT OBJECT_NAME(a.object_id) AS table_name,
       a.name AS narrower_index, a.key_cols AS narrower_keys,
       b.name AS wider_index,    b.key_cols AS wider_keys
FROM   keys AS a
JOIN   keys AS b
  ON   a.object_id = b.object_id
 AND   a.index_id <> b.index_id
 AND   b.key_cols LIKE a.key_cols + N'%'
ORDER BY table_name;
```

If a narrower index has the same first keys as a wider one, it is usually not needed. Keep it only if it is unique and enforces a rule, or if it is much smaller and serves a very busy query. Check the `INCLUDE` columns before you drop it.

### 5. Missing-index suggestions, with the queries that asked

```sql
SELECT TOP (25)
       DB_NAME(d.database_id)                    AS database_name,
       d.statement                               AS table_name,
       d.equality_columns, d.inequality_columns, d.included_columns,
       gs.user_seeks, gs.avg_user_impact,
       CAST(gs.user_seeks * gs.avg_total_user_cost * gs.avg_user_impact AS bigint) AS rough_benefit,
       gq.query_hash,
       SUBSTRING(st.text, gq.last_statement_start_offset / 2 + 1, 200) AS sample_query
FROM   sys.dm_db_missing_index_details        AS d
JOIN   sys.dm_db_missing_index_groups         AS g  ON g.index_handle = d.index_handle
JOIN   sys.dm_db_missing_index_group_stats    AS gs ON gs.group_handle = g.index_group_handle
LEFT JOIN sys.dm_db_missing_index_group_stats_query AS gq ON gq.group_handle = g.index_group_handle
OUTER APPLY sys.dm_exec_sql_text(gq.last_sql_handle) AS st
WHERE  d.database_id = DB_ID()
ORDER BY rough_benefit DESC;
```

Read every row as a question. Which query? How often? Does an existing index almost do it? What would it cost on writes? What is the right key order?

### 6. Building indexes online, resumably

```sql
CREATE NONCLUSTERED INDEX IX_Orders_CustomerId_OrderDate
    ON dbo.Orders (CustomerId, OrderDate DESC)
    INCLUDE (Status, TotalAmount, CurrencyCode, MerchantId, ItemCount, OrderId)
    WITH (ONLINE = ON, RESUMABLE = ON, MAX_DURATION = 60 MINUTES, MAXDOP = 4, FILLFACTOR = 90);

-- If the sale starts early, pause and resume later
ALTER INDEX IX_Orders_CustomerId_OrderDate ON dbo.Orders PAUSE;
ALTER INDEX IX_Orders_CustomerId_OrderDate ON dbo.Orders RESUME;

-- Progress of resumable operations
SELECT name, state_desc, percent_complete, last_pause_time
FROM   sys.index_resumable_operations;
```

`FILLFACTOR = 90` here is on purpose. The index starts with a random GUID (`CustomerId`), so leaving some space on each page delays splits between rebuilds.

### 7. The filtered index, and keeping its statistics fresh

```sql
CREATE NONCLUSTERED INDEX IX_Orders_AwaitingPacking
    ON dbo.Orders (MerchantId, OrderDate)
    INCLUDE (OrderId, CustomerId, ItemCount)
    WHERE Status = 'Paid'
    WITH (ONLINE = ON);

-- The worker query uses a literal so the optimizer can match the filter
SELECT TOP (50) OrderId, CustomerId, ItemCount, OrderDate
FROM   dbo.Orders
WHERE  MerchantId = @MerchantId
  AND  Status = 'Paid'
ORDER BY OrderDate;

-- Filtered statistics update late; refresh them on a schedule
UPDATE STATISTICS dbo.Orders IX_Orders_AwaitingPacking WITH FULLSCAN;
```

### 8. Columnstore for the merchant dashboard

```sql
CREATE NONCLUSTERED COLUMNSTORE INDEX NCCI_OrderLines_Analytics
    ON dbo.OrderLines (OrderSeq, ProductId, CategoryId, Quantity, LineAmount, OrderDate, MerchantId)
    WITH (COMPRESSION_DELAY = 60, ONLINE = ON);

-- Rowgroup health: many OPEN or small COMPRESSED rowgroups mean compression isn't keeping up
SELECT OBJECT_NAME(object_id) AS table_name, state_desc,
       COUNT(*)              AS rowgroups,
       SUM(total_rows)       AS total_rows,
       SUM(deleted_rows)     AS deleted_rows,
       AVG(total_rows)       AS avg_rows_per_rowgroup
FROM   sys.dm_db_column_store_row_group_physical_stats
WHERE  object_id = OBJECT_ID(N'dbo.OrderLines')
GROUP BY object_id, state_desc;

-- The dashboard query: batch mode, segment elimination on OrderDate
SELECT CAST(OrderDate AS date) AS sales_day, CategoryId, SUM(LineAmount) AS revenue
FROM   dbo.OrderLines
WHERE  MerchantId = 40017
  AND  OrderDate >= DATEADD(MONTH, -13, SYSUTCDATETIME())
GROUP BY CAST(OrderDate AS date), CategoryId;
```

### 9. Automatic tuning: what's on

```sql
SELECT name, desired_state_desc, actual_state_desc, reason_desc
FROM   sys.database_automatic_tuning_options;

-- ShopScale's choice: plan correction on, index changes reviewed by people
ALTER DATABASE CURRENT SET AUTOMATIC_TUNING (FORCE_LAST_GOOD_PLAN = ON, CREATE_INDEX = OFF, DROP_INDEX = OFF);

-- Recommendations are still worth reading
SELECT name, type, reason, valid_since, JSON_VALUE(details, '$.implementationDetails.script') AS script
FROM   sys.dm_db_tuning_recommendations;
```

### 10. PostgreSQL: partial index, unused indexes and HOT ratio

```sql
-- Partial index for the ledger's unsettled entries
CREATE INDEX CONCURRENTLY ix_entries_unsettled
    ON ledger.entries (merchant_id, created_at)
    WHERE settled_at IS NULL;

-- Is the covering index really index-only? Look for "Heap Fetches"
EXPLAIN (ANALYZE, BUFFERS)
SELECT merchant_id, created_at, amount, currency
FROM   ledger.entries
WHERE  merchant_id = 40017
  AND  created_at >= now() - interval '7 days'
ORDER BY created_at DESC;

-- Indexes never scanned since the statistics were reset
SELECT schemaname, relname AS table_name, indexrelname AS index_name,
       idx_scan, pg_size_pretty(pg_relation_size(indexrelid)) AS size
FROM   pg_stat_user_indexes
WHERE  idx_scan = 0
ORDER BY pg_relation_size(indexrelid) DESC;

-- What share of updates are HOT (no index maintenance)?
SELECT relname, n_tup_upd, n_tup_hot_upd,
       round(100.0 * n_tup_hot_upd / NULLIF(n_tup_upd, 0), 1) AS hot_pct
FROM   pg_stat_user_tables
ORDER BY n_tup_upd DESC
LIMIT  10;
```

### 11. Cosmos DB: an indexing policy that indexes what you query

```json
{
  "indexingMode": "consistent",
  "automatic": true,
  "includedPaths": [
    { "path": "/tenantId/?" },
    { "path": "/userId/?" },
    { "path": "/status/?" },
    { "path": "/updatedAt/?" }
  ],
  "excludedPaths": [
    { "path": "/*" }
  ],
  "compositeIndexes": [
    [
      { "path": "/status", "order": "ascending" },
      { "path": "/updatedAt", "order": "descending" }
    ]
  ]
}
```

```csharp
// Read what an index change costs: compare RU charges before and after
FeedIterator<OrderView> it = ordersView.GetItemQueryIterator<OrderView>(
    new QueryDefinition("SELECT * FROM c WHERE c.status = @s ORDER BY c.updatedAt DESC")
        .WithParameter("@s", "Shipped"),
    requestOptions: new QueryRequestOptions
    {
        PartitionKey = new PartitionKeyBuilder().Add(tenantId).Add(userId).Build(),
        PopulateIndexMetrics = true   // shape only: index metrics are for diagnosis, not every request
    });

FeedResponse<OrderView> page = await it.ReadNextAsync();
logger.LogInformation("Query cost {RU} RU. Index metrics: {Metrics}", page.RequestCharge, page.IndexMetrics);
```

> **Try this yourself:** on a copy of a busy table, create one extra non-clustered index that starts with a GUID column. Then run your normal insert workload for ten minutes. Compare `avg_log_write_percent` in `sys.dm_db_resource_stats` and insert time, with and without the index. Seeing the cost in your own numbers is more convincing than any general rule.

### Production checklist

"All twelve, for every index?" asks Amit.

"Two of them always," says Rahul. "The first and the tenth. What does it bring, and what does it cost?"

- [ ] Every frequent or speed-critical query has an index designed for it: equality, range, sort, then `INCLUDE`.
- [ ] No production query puts an indexed column inside a function, or compares it with a different data type.
- [ ] ORM queries on busy paths select named columns, never every column.
- [ ] Clustered keys are short and increasing. Public GUIDs, ULIDs and UUIDv7s are in non-clustered unique indexes (or `binary(16)` if they must sort by time).
- [ ] Busy parts of tables use filtered indexes, and the queries that need them use fixed values.
- [ ] Each table's number of non-clustered indexes and write rate are checked every three months, with usage stats covering a full business cycle.
- [ ] Overlapping and unused indexes are removed through the normal change process, with a rollback script.
- [ ] A person reviews missing-index suggestions. Never create them all at once.
- [ ] Indexes are created `ONLINE` and `RESUMABLE`, outside sale periods.
- [ ] Insert time, log creation and `WRITELOG` waits are measured before and after every index change.
- [ ] CI (the automated build checks) looks for worse plans in the top 20 queries by Query Store reads ([Chapter 3](#db-execution-plans) shows how).
- [ ] Where columnstore is used, rowgroup health is monitored.

## War stories

> **War story:** *The filtered index nobody used.* A team created a perfect filtered index for jobs not yet processed, `WHERE ProcessedAt IS NULL`. The plan never used it. The application sent `WHERE ProcessedAt IS NULL OR ProcessedAt = @retryMarker` through the ORM. The optimizer could not be sure that every row the query might want was in the index. A plain index scan ran every few seconds for months. **Lesson:** after you create a filtered index, check the actual plan of the real query, not of a version you typed by hand.

> **War story:** *Forty suggested indexes.* A contractor (outside worker) was asked to "fix performance". He ran a well-known script that turns missing-index suggestions into `CREATE INDEX` statements. Forty indexes appeared overnight, several of them almost the same, on the busiest table. Reads got a little better. The nightly load ran three hours longer, the log filled twice, and the next failover took far longer than usual. Removing 31 of them brought the load back to normal. The other nine were redesigned by hand. **Lesson:** the DMVs see only the read side. Someone must be responsible for the write side.

> **War story:** *The time-ordered ID that was not.* A table had many inserts. To "get sequential GUIDs", a team changed its key from `NEWID()` to UUIDv7, made in .NET. Page splits did not change at all. The column was still a `uniqueidentifier`. SQL Server compares the **last** bytes of a GUID first, but UUIDv7 puts the time at the **front**. Moving the value to a `binary(16)` column fixed the order. For the clustered key, a `bigint` sequence was even simpler. **Lesson:** "sequential" depends on how the engine compares bytes, not on how the generator works.

## Interview corner

Answer aloud before you read on. If you only say "add an index", the next question will be "and what does it cost?"

**Q1. What is a key lookup, and when is it a problem?**

The leaf row of a non-clustered index holds its key, its included columns and the clustering key. When the query needs another column, the plan does a key lookup for each row: a seek into the clustered index, joined with nested loops.

For tens of rows that is fine. For thousands, it is a random read for every row. Usually it means the index should cover the query with `INCLUDE`, or the query should select less.

In the actual plan I check how many times the lookup runs, not just whether it is there. More in [Tier 1](#db-interview-tier1).

**Q2. How do you choose the column order of a composite index?**

Equality conditions first, then the one range condition, then the `ORDER BY` column if it is different. Everything that is only returned goes in `INCLUDE`. Among equality columns, order matters more for other queries than for this one.

Only the first column can be searched alone, and SQL Server builds its histogram only on that column. I also make sure conditions are SARGable, because `YEAR(OrderDate) = 2026` cannot seek, however good the index is. See [Tier 1](#db-interview-tier1).

**Q3. GUID or identity for a clustered key?**

For a table with many inserts, use a short, always-increasing key: `bigint` identity or a sequence. A random `NEWID()` key splits pages, leaves them half full and adds 16 bytes to every non-clustered index row.

If the business needs a unique ID that cannot be guessed, I keep it as a non-clustered unique column. If it must be the clustered key, I use a format that is sequential in SQL Server's GUID sort order, or a UUIDv7 or ULID in `binary(16)`.

I never use a UUIDv7 in `uniqueidentifier`. With very many users at once, I would turn on `OPTIMIZE_FOR_SEQUENTIAL_KEY` for the busy last page. [Tier 2](#db-interview-tier2) goes further.

**Q4. A new covering index makes a read 200 times faster, but bulk inserts slow down and the log grows. What happened?**

Every non-clustered index is updated inside every insert transaction. That means another B+ tree insert, more log records, and page splits if its first column is random. The read became cheaper because the write became more expensive.

I would measure insert time and log creation for each index. Then I would merge overlapping indexes and use filtered indexes for busy parts. I would widen an existing index instead of adding one, and batch the inserts.

I would keep only indexes whose measured reads are worth their writes. [Tier 2](#db-interview-tier2) asks the full version of this question.

**Q5. How far do you trust the missing-index DMVs?**

I treat them as a source of questions. They show which queries wanted an index and about how much they would gain. But they ignore write cost, list equality columns in table order and ignore `ORDER BY`.

They never suggest filtered or columnstore indexes, they make near-copies, and they reset on restart. I trace each suggestion to its queries and check whether an existing index can be widened. Then I design the key order myself and measure the effect on writes.

In Azure SQL Database, I leave automatic index creation off on databases with many writes. [Tier 3](#db-interview-tier3) has the version with billions of rows.

## Key takeaways

1. **An index is a sorted copy of part of the table** that every write must keep up to date. Every index helps reads and costs writes.
2. **Key lookups are the hidden cost of "it uses an index".** Count how often they run, and cover the frequent queries with `INCLUDE`.
3. **Equality, range, sort, include.** Column order decides what you can seek on. SARGable conditions decide whether a seek happens at all.
4. **Clustered keys: short, unique, static, always increasing.** Keep GUIDs as non-clustered public IDs, and know how your engine sorts UUID bytes.
5. **Filtered indexes for busy parts, columnstore for analysis**, each with traps: fixed values for the first; delta stores and indexes shared with replicas for the second.
6. **Check write cost as seriously as reads.** Use usage stats over a full business cycle. Merge before you add, and measure insert time and log size for every change.
7. **PostgreSQL and Cosmos DB use the same ideas in other ways.** PostgreSQL has partial and expression indexes, plus HOT-aware updates. In Cosmos DB, "everything is indexed until you exclude it".

## Check your knowledge

**1. What is a key lookup?**

<details><summary>Show answer</summary>

It is an extra trip to the table for a row. It happens when a query needs a column that the non-clustered index does not hold.

</details>

**2. What kind of key should you choose for a clustered index?**

<details><summary>Show answer</summary>

A key that is short, unique, static and always increasing. It is copied into every other index, so its size matters.

</details>

**3. Why should you not add every index you can think of?**

<details><summary>Show answer</summary>

Every index must be updated on each write. That costs CPU, log and memory, so merge indexes before you add more.

</details>

## Next steps

- [Chapter 3 · Reading execution plans and killing performance killers](#db-execution-plans)
- [Chapter 1 · How databases store data on disk and in memory](#db-storage-internals)
- [Database internals and latency cheat sheet](#db-cheatsheet)

## Sources

- Microsoft Learn: [Index architecture and design guide](https://learn.microsoft.com/sql/relational-databases/sql-server-index-design-guide)
- Microsoft Learn: [Create indexes with included columns](https://learn.microsoft.com/sql/relational-databases/indexes/create-indexes-with-included-columns) and [Create filtered indexes](https://learn.microsoft.com/sql/relational-databases/indexes/create-filtered-indexes)
- Microsoft Learn: [Columnstore indexes: overview](https://learn.microsoft.com/sql/relational-databases/indexes/columnstore-indexes-overview) and [Get started with columnstore for real-time operational analytics](https://learn.microsoft.com/sql/relational-databases/indexes/get-started-with-columnstore-for-real-time-operational-analytics)
- Microsoft Learn: [CREATE INDEX, including OPTIMIZE_FOR_SEQUENTIAL_KEY and RESUMABLE](https://learn.microsoft.com/sql/t-sql/statements/create-index-transact-sql)
- Microsoft Learn: [Tune nonclustered indexes with missing index suggestions](https://learn.microsoft.com/sql/relational-databases/indexes/tune-nonclustered-missing-index-suggestions)
- Microsoft Learn: [sys.dm_db_index_usage_stats](https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-views/sys-dm-db-index-usage-stats-transact-sql)
- Microsoft Learn: [Optimize index maintenance to improve query performance and reduce resource consumption](https://learn.microsoft.com/sql/relational-databases/indexes/reorganize-and-rebuild-indexes)
- Microsoft Learn: [Automatic tuning](https://learn.microsoft.com/en-us/sql/relational-databases/automatic-tuning)
- Microsoft Learn: [Comparing GUID and uniqueidentifier values](https://learn.microsoft.com/dotnet/framework/data/adonet/sql/comparing-guid-and-uniqueidentifier-values)
- Microsoft Learn: [Hyperscale secondary replicas](https://learn.microsoft.com/azure/azure-sql/database/service-tier-hyperscale-replicas)
- PostgreSQL documentation: [Multicolumn indexes](https://www.postgresql.org/docs/current/indexes-multicolumn.html), [Index-only scans and covering indexes](https://www.postgresql.org/docs/current/indexes-index-only-scans.html), [Partial indexes](https://www.postgresql.org/docs/current/indexes-partial.html) and [Heap-only tuples](https://www.postgresql.org/docs/current/storage-hot.html)
- PostgreSQL: [PostgreSQL 18 released](https://www.postgresql.org/about/news/postgresql-18-released-3142/) (skip scan, `uuidv7()`)
- Microsoft Learn: [Indexing policies in Azure Cosmos DB](https://learn.microsoft.com/azure/cosmos-db/index-policy) and [Indexing metrics](https://learn.microsoft.com/azure/cosmos-db/nosql/index-metrics)
- Markus Winand, *Use The Index, Luke* (use-the-index-luke.com), especially the chapters on concatenated indexes and functions
- Alex Petrov, *Database Internals* (O'Reilly, 2019), and Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017), chapter 3
- Kimberly Tripp's SQLskills posts on clustering keys and the tipping point, Brent Ozar's and Erik Darling's posts on key lookups and missing-index requests, in general terms
- Uber Engineering's 2016 post on PostgreSQL write amplification and secondary indexes, in general terms
- Microsoft Learn: [Primary and foreign key constraints](https://learn.microsoft.com/sql/relational-databases/tables/primary-and-foreign-key-constraints); PostgreSQL docs: [Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)
- Microsoft Learn: [ALTER INDEX, resumable rebuild](https://learn.microsoft.com/sql/t-sql/statements/alter-index-transact-sql)

