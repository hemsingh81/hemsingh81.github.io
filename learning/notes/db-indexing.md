---
title: Chapter 2 · Indexing mastery: clustered, non-clustered, covering and filtered
track: Databases in Depth
date: 2026-12-02
summary: Why ShopScale's order history page did 500,000 key lookups to show 20 rows, how to choose a clustered key (GUID, NEWSEQUENTIALID, ULID or identity), why composite column order and SARGable predicates decide whether an index can seek, when to cover with INCLUDE, when filtered and columnstore indexes win, how every extra index taxes writes and the log, how to read the missing-index DMVs without trusting them blindly, and how PostgreSQL and Cosmos DB express the same ideas.
---

## In short

An index is a **second copy of some of your data, sorted differently, kept up to date on every write**. That one sentence contains the whole trade-off: the copy makes some reads cheap, the sorting decides *which* reads, and the "kept up to date" part is a tax on every insert, update and delete, paid in CPU, log and memory.

In SQL Server and Azure SQL Database:

- The **clustered index** is the table, stored as a B+ tree in key order ([Chapter 1](#db-storage-internals) showed the pages). Choose its key for **narrow, unique, static and ever-increasing**.
- A **non-clustered index** is a separate B+ tree. Its leaf rows hold the key, any `INCLUDE` columns and a pointer back to the clustered row. If the query needs a column the index doesn't have, the engine does a **key lookup** for each row: one extra B+ tree seek per row.
- **Composite column order** decides what the index can seek on. Put **equality** columns first, then the **range** column, then columns used for **ordering**. A predicate that wraps the column in a function, like `YEAR(OrderDate) = 2026`, is **not SARGable**: the engine can't seek on it.
- A **covering index** carries every column the query needs, usually through `INCLUDE`, so there are no lookups.
- A **filtered index** indexes only the rows matching a `WHERE` clause: small, cheap to maintain, but picky about how queries are written.
- A **columnstore index** stores data by column in compressed segments for analytics, and processes rows in batches.
- **Every index costs writes.** Over-indexing slows inserts, grows the log and fills the buffer pool. The **missing-index DMVs** suggest indexes, but they ignore that cost and often get column order wrong.

The month-1 lesson at ShopScale: the "My orders" page used a non-clustered index, so everyone assumed it was "indexed". It was doing **about 500,000 key lookups** to return the three orders one shopper had in progress.

> 🔗 **Deep dive:** the System Design track explains why indexes speed up reads and slow down writes in general in [Indexes: the price of fast reads](#sd-storage-engines/h-10-indexes-the-price-of-fast-reads), and row stores vs column stores in [Row stores vs column stores: OLTP vs OLAP](#sd-storage-engines/h-12-row-stores-vs-column-stores-oltp-vs-olap). This chapter is the SQL Server practitioner's version.

## The production database crisis

### Month 1, Tuesday 11:20: "My orders" is spinning

Three weeks after the flash sale, ShopScale's checkout database runs on vCore Hyperscale and `dbo.Orders` has a narrow `bigint` clustered key (`OrderSeq`), with the public GUID `OrderId` in a non-clustered unique index. The flash-sale fix worked. Inserts are cheap again. The table now holds about 31 million orders.

On Tuesday morning, customer support forwards a spike in complaints: the **"My orders"** page in the mobile app spins for five or six seconds before showing anything. At lunchtime it starts timing out. **Rukmini Oak** sees CPU on the primary climb from 30% to 75% with no increase in orders, and the Hyperscale compute's reads from page servers jump tenfold.

The page's default tab is **"In progress"**: the shopper's orders that are paid but not yet delivered. **Vasant Purohit**'s team shipped a redesign of it the previous evening. The query, as captured by Query Store, looks like this:

```sql
SELECT o.OrderId, o.OrderDate, o.Status, o.TotalAmount, o.CurrencyCode, o.MerchantId, o.ItemCount
FROM   dbo.Orders AS o
WHERE  o.CustomerId = @CustomerId
  AND  o.Status IN ('Paid', 'Packed', 'Shipped')
  AND  YEAR(o.OrderDate) = YEAR(SYSUTCDATETIME())
ORDER BY o.OrderDate DESC
OFFSET 0 ROWS FETCH NEXT 20 ROWS ONLY;
```

**Gangadhar Shenoy** pulls the actual execution plan and the IO statistics for one shopper:

```text
Table 'Orders'. Scan count 3, logical reads 1,612,407, physical reads 38,950,
  page server reads 38,950, read-ahead reads 0.
 SQL Server Execution Times: CPU time = 2,810 ms, elapsed time = 6,240 ms.
(3 rows affected)
```

*Illustrative figures. 1.6 million page reads, about 12 GB of page touches, to return three rows.*

The plan has three operators that matter:

1. An **Index Seek** on `IX_Orders_Status_OrderDate`, an index on `(Status, OrderDate)` that the fulfilment team created months ago for its dashboard. It seeks the three status values. Because `YEAR(OrderDate)` can't be sought, it's applied as a **residual predicate** to every row in those three ranges. Result: about **500,000 rows**, every in-progress order in the marketplace.
2. A **Key Lookup** into the clustered index for each of those 500,000 rows, because the index doesn't contain `CustomerId`, `TotalAmount` or the other columns.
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

*The seek was real, so the plan "used an index". It just used the wrong one, and then paid for it 500,000 times.*

```mermaid
pie title Where the 1.6 million logical reads went, illustrative
  "Key lookups into the clustered index" : 1500000
  "Seek and range scan on the Status index" : 112000
  "Root and intermediate pages" : 407
```

*More than 90% of the work was lookups. The index seek itself was cheap.*

### Why the optimizer chose it

Gangadhar shows the estimated vs actual row counts in the plan. The optimizer **estimated about 1,500 rows** coming out of the Status index seek, not 500,000. At 1,500 rows, 1,500 key lookups is a sensible plan. At 500,000 it's a disaster.

The estimate was wrong because of `YEAR(o.OrderDate) = YEAR(SYSUTCDATETIME())`. The statistics histogram on `OrderDate` describes the *column*, not `YEAR()` of it, so the optimizer can't use it and falls back on a **fixed guess** for the selectivity. The guess was far too optimistic.

The alternatives the optimizer had were worse on paper:

- An index that *does* contain `CustomerId`: `IX_Orders_MerchantId_CustomerId` on `(MerchantId, CustomerId)`, created for the merchant portal. With `MerchantId` first, it can't seek on `CustomerId` alone; it would have to scan the whole index.
- `UX_Orders_OrderId`, the GUID index, irrelevant here.
- A full scan of the clustered index: 31 million rows.

### The three root causes

You write them on the board, and you're careful to say that the redesign was reasonable code. The ORM produced it from a perfectly natural LINQ expression (`o.OrderDate.Year == DateTime.UtcNow.Year`), and nothing in the pipeline compared its plan with the previous release.

1. **Wrong composite column order.** The only index containing `CustomerId` has it in second place, behind `MerchantId`. An index on `(A, B)` can seek on `A`, or on `A` and `B`, but not on `B` alone. SQL Server has no skip scan.
2. **A non-SARGable predicate.** `YEAR(OrderDate) = ...` hides the column inside a function. The engine can't seek on it and can't estimate it. It's also a bug: on 1 January, every order placed on 31 December and not yet delivered vanishes from "In progress".
3. **GUID fragmentation in the non-clustered indexes.** Fixing the clustered key in week 2 didn't remove GUIDs from the database. `CustomerId` values come from the identity platform as random GUIDs, so `IX_Orders_MerchantId_CustomerId` and `UX_Orders_OrderId` still take random inserts, sit at about 60% page density and split constantly. And the 500,000 key lookups were random reads across the clustered index, so most of them missed the Hyperscale compute's cache and went to page servers.

```mermaid
timeline
  title Month 1, the My orders incident
  section Monday
    18.30 : My orders redesign ships, In progress becomes the default tab
  section Tuesday
    09.10 : Support tickets about a spinning orders page
    11.20 : CPU at 75 percent, page server reads up tenfold
    11.45 : Gangadhar captures the plan, 500,000 key lookups
    12.30 : Hotfix, the date predicate rewritten as a range
    14.00 : Covering index built online and resumable
    14.40 : My orders p99 back to 20 ms
  section Following weeks
    Week 2 : Index audit, 11 nonclustered indexes on Orders
    Week 3 : Batch inserts slow by 40 percent, write tax review
    Week 4 : Down to 6 indexes, plan regression checks in CI
```

*The emergency fix took three hours. The lasting fix, deciding which indexes ShopScale should have and which it shouldn't, took the rest of the month.*

### The hotfix and the real fix

The hotfix at 12:30 is a one-line change, shipped through the normal pipeline: replace the function with a **range** on the bare column.

```sql
  AND  o.OrderDate >= DATEADD(MONTH, -6, SYSUTCDATETIME())   -- in-progress orders are never older than this
```

That alone lets the optimizer estimate properly. It now prefers scanning `IX_Orders_MerchantId_CustomerId`, which is better but still reads the whole index. The real fix, built online at 14:00, is an index designed *for this query*:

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

From 1.6 million page reads to **5**. The seek goes straight to this shopper's rows, already in date order, with every column the page needs, so there are no lookups and no sort.

**Prakash Bhandari** asks the question every CTO asks next: "Great. So why don't we just index everything?" The rest of this chapter is the answer, and in week 3 ShopScale will learn it the hard way.

## Storage engine and core mechanics

### The analogy: a library, its catalogue and the trip to the shelf

Think of the clustered index as the **library's shelves**, with books physically ordered by call number. A non-clustered index is a **card catalogue** sorted by something else, say author. Each card tells you the author, the title and the **call number** of the book.

If all you need is the author and title, the card catalogue answers the question by itself: that's a **covering** index. If you need the book's page count, you must walk to the shelf with the call number and pull the book: that's a **key lookup**. One lookup is fine. Walking to the shelves 500,000 times, for books you'll put straight back, is what ShopScale's "My orders" page did.

A **filtered** index is a card catalogue for one section only, say "books currently on loan". A **columnstore** is a different thing entirely: instead of books, the library keeps one huge ledger per attribute ("all page counts", "all publication years"), compressed, so it can answer "average page count of books published in 2026" without opening a single book.

### Non-clustered indexes and the key lookup

[Chapter 1](#db-storage-internals) showed the B+ tree. A non-clustered index is one more B+ tree, and its **leaf row** contains:

- the **index key** columns, in key order;
- any **`INCLUDE`** columns, stored only at the leaf level and not sorted;
- the **row locator**: the clustering key (for ShopScale, `OrderSeq`) or, for a heap, the RID.

When a query needs a column that isn't in the leaf row, the plan adds a **Key Lookup** (or **RID Lookup** for a heap): for each qualifying row, a separate seek into the clustered index from root to leaf, joined with **Nested Loops**. Each lookup costs as many page reads as the clustered index has levels, usually three or four, and the pages are wherever those rows happen to live. That's random IO, one row at a time.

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

*Each arrow from the non-clustered leaf is a complete descent of the clustered tree. A covering index removes every one of them.*

The point where the optimizer prefers to scan the whole table instead of doing lookups is called the **tipping point**. It's surprisingly low: often well under a few per cent of the table's rows, because a scan reads pages sequentially and in bulk while lookups read them one at a time. The exact point depends on row size and costing, so don't memorise a number. Remember the shape: **lookups are fine for tens or hundreds of rows, and a warning sign for thousands.**

> **Aha!** "The query uses an index" means almost nothing. What matters is how many rows each operator processes and how many times it runs. In the actual plan, look at **Actual Number of Rows** and **Number of Executions** on the Key Lookup. 500,000 executions is the whole story.

### Choosing a clustered key

Every non-clustered index carries the clustering key, so the clustered key choice echoes through the whole table. The classic criteria:

1. **Narrow**: it's copied into every non-clustered index row.
2. **Unique**: otherwise SQL Server adds a hidden 4-byte uniquifier to duplicates.
3. **Static**: changing a clustering key moves the row and updates every non-clustered index.
4. **Ever-increasing**: inserts append at the end instead of splitting pages in the middle.

Here's how the common choices score:

| Key | Size | Insert pattern | Strengths | Weaknesses |
|---|---|---|---|---|
| `int` / `bigint IDENTITY` | 4 / 8 bytes | Append at the end | Narrowest, dense pages, simple | Guessable, generated only by the database, last-page latch hotspot at very high concurrency |
| `bigint` from a `SEQUENCE` | 8 bytes | Append at the end | Like identity, but the app can fetch ranges first | Same hotspot; gaps on restart are normal |
| `uniqueidentifier DEFAULT NEWID()` | 16 bytes | **Random** | Globally unique, generate anywhere, unguessable | Page splits, \~60% density, widest key in every index |
| `uniqueidentifier DEFAULT NEWSEQUENTIALID()` | 16 bytes | Mostly increasing | Fewer splits than `NEWID()` | Only usable as a column default; can restart lower after a reboot or failover; guessable; still 16 bytes |
| ULID or UUIDv7 in `binary(16)` | 16 bytes | Increasing by time | Generated by the app, time-ordered, globally unique | 16 bytes; needs a binary column and app-side generation |
| ULID or UUIDv7 in `uniqueidentifier` | 16 bytes | **Not increasing in SQL Server** | Familiar type | SQL Server's GUID sort order defeats the time ordering, see below |
| App-generated sequential GUID for SQL Server | 16 bytes | Mostly increasing | Generated in the app, sorts well in SQL Server | Library-specific format; 16 bytes |

#### The GUID sort-order trap

SQL Server doesn't compare `uniqueidentifier` values byte by byte from left to right. It compares the **last six bytes first**, then the groups before them. A **UUIDv7** or **ULID** puts its timestamp in the **first** six bytes. So if you store a UUIDv7 in a `uniqueidentifier` column, the part that increases over time is the part SQL Server compares *last*, and inserts are effectively random again.

Two fixes work:

- store the ULID or UUIDv7 in a **`binary(16)`** column, which SQL Server compares byte by byte, so time order is preserved; or
- generate a GUID whose time-based bytes are at the end, in SQL Server's order. EF Core's default value generator for `Guid` keys on SQL Server does this (a "sequential GUID" designed for SQL Server; check the docs for your provider version). The old "COMB" GUID trick is the same idea.

`.NET`'s `Guid.CreateVersion7()` creates a standard UUIDv7, which is ideal for PostgreSQL's `uuid` type (compared byte by byte) and for `binary(16)` in SQL Server, but not for a `uniqueidentifier` clustered key.

#### The last-page hotspot and OPTIMIZE_FOR_SEQUENTIAL_KEY

An ever-increasing key has one weakness: every insert wants the **same last page**. With hundreds of concurrent inserting sessions, they queue on that page's latch (`PAGELATCH_EX`), a so-called **last-page insert contention** problem. SQL Server 2019 added the index option **`OPTIMIZE_FOR_SEQUENTIAL_KEY = ON`**, which controls the flow of threads into the hot page so the latch convoy doesn't collapse throughput. It doesn't remove the hotspot; it manages it. ShopScale turned it on for `PK_Orders` and `PK_OrderLines` in week 2.

At extreme insert rates, the other options are hash-partitioning the key across several insertion points, or moving the insert-heavy table to memory-optimised tables. Neither is needed at ShopScale's scale.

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

*Sequential beats random by a wide margin; narrow beats wide by a smaller one. ShopScale's rule became: `bigint` clustered key inside the database, GUID or ULID as the public identifier in a non-clustered unique index.*

> 🔗 **Deep dive:** the trade-offs of distributed ID schemes (UUIDs, Snowflake IDs, ranges from a sequence) are in [Part A: giving everything a unique name](#sd-coordination/h-part-a-giving-everything-a-unique-name) and [Unique IDs](#sd-coordination/h-unique-ids). Here we only care how the bytes sort.

### Composite column order: what an index can seek on

A composite index on `(A, B, C)` is sorted by `A`, then by `B` within each `A`, then by `C` within each `(A, B)`. Like a phone book sorted by surname, then first name. You can find everyone with one surname, or one exact surname and first name, but you can't find everyone with a given first name without reading the whole book.

So an index on `(A, B, C)` can **seek** on:

- `A`;
- `A` and `B`;
- `A`, `B` and `C`;
- `A` and a **range** on `B`, then filter `C` within that range as a residual.

It can't seek on `B` alone or `C` alone. SQL Server has no skip scan (PostgreSQL 18 added one, discussed below).

The practical rule for ordering columns:

1. **Equality columns first** (`CustomerId = @c`, `TenantId = @t`).
2. **Then the one range column** (`OrderDate >= @from`). Only one range can be sought; anything after the first range column is a residual filter.
3. **Then the ordering column**, if it differs, so the index delivers rows already sorted and the plan needs no Sort operator. If the range and the order are on the same column, as with ShopScale's `OrderDate`, one column does both jobs.
4. **Everything else the query only reads goes in `INCLUDE`.**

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

*Equality, range, sort, then include. Get the first two wrong and nothing else matters.*

#### What about "most selective column first"?

You'll hear that rule often. It's half true.

- **Among equality columns, order barely matters for that one query.** A seek on `(CustomerId, Status)` with both equal is just as precise as `(Status, CustomerId)`. Both go straight to the matching rows.
- **It matters for every other query.** The leading column is the only one that can be sought alone. Put the column that *other* queries filter on by itself first.
- **It matters for statistics.** SQL Server builds a **histogram only on the leading column** of an index's statistics. The other columns only get average density. A selective, frequently filtered leading column gives the optimizer better estimates.
- **Equality before range beats selectivity.** `(OrderDate, CustomerId)` is worse than `(CustomerId, OrderDate)` for "this customer's recent orders", even if dates are more selective, because the range on `OrderDate` stops the seek from using `CustomerId`.

#### SARGability: predicates the engine can seek on

A predicate is **SARGable** (Search ARGument-able) when the engine can turn it into a seek range on an index. The rule of thumb: **leave the column bare on one side of the comparison**.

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

*Move the function to the constant side, match parameter types to column types, and split cross-column ORs into a UNION ALL when they matter.*

Rewrites that ShopScale applied:

| Non-SARGable | SARGable rewrite |
|---|---|
| `YEAR(OrderDate) = 2026` | `OrderDate >= '20260101' AND OrderDate < '20270101'` |
| `DATEDIFF(DAY, OrderDate, SYSUTCDATETIME()) < 30` | `OrderDate >= DATEADD(DAY, -30, SYSUTCDATETIME())` |
| `ISNULL(CouponCode, '') = @code` | `CouponCode = @code` (handle the empty case separately) |
| `LEFT(PostCode, 3) = 'SW1'` | `PostCode LIKE 'SW1%'` (a trailing wildcard is SARGable) |
| `TotalAmount * 1.2 > 100` | `TotalAmount > 100 / 1.2` |

**Implicit conversion** is the sneaky one. If `Status` is `varchar(20)` and the application sends an `nvarchar` parameter, SQL Server must convert the *column* to `nvarchar` (data type precedence goes that way), and the seek may turn into a scan. [Chapter 3](#db-execution-plans) opens with exactly that bug in Vasant's checkout search.

> **Mini-challenge:** an index exists on `dbo.Orders (MerchantId, Status, OrderDate)`. Which of these predicates can seek on all three columns? (a) `MerchantId = 40017 AND Status = 'Paid' AND OrderDate >= @from`; (b) `MerchantId = 40017 AND OrderDate >= @from`; (c) `Status = 'Paid' AND OrderDate >= @from`; (d) `MerchantId = 40017 AND Status IN ('Paid','Packed') AND OrderDate >= @from`.

<details><summary>Answer</summary>

(a) seeks on all three. (d) does too: an `IN` list on `Status` becomes two seek ranges, each with `OrderDate >= @from`. (b) seeks on `MerchantId` only and checks `OrderDate` as a residual, because `Status` is skipped. (c) can't seek at all, because the leading column `MerchantId` isn't constrained; it becomes a scan.

</details>

### Covering indexes and INCLUDE

A **covering** index contains every column the query references (in `SELECT`, `WHERE`, `JOIN`, `ORDER BY` and `GROUP BY`), so the plan never touches the clustered index.

You can cover by putting columns in the **key** or in **`INCLUDE`**:

| | Key columns | `INCLUDE` columns |
|---|---|---|
| Stored at | Every level of the B+ tree | Leaf level only |
| Sorted | Yes, usable for seeks and ordering | No |
| Size limits | 900 bytes for a clustered key, 1,700 bytes for a non-clustered key, 32 key columns | Much looser; LOB types allowed |
| Cost of changes | Updating a key column moves the index row | Updating an included column changes the leaf row in place |
| Use for | Predicates and ordering | Columns that are only returned |

The rule: **key columns for finding and sorting, included columns for carrying.** Putting a returned-only column in the key makes intermediate pages wider for no benefit, and makes updates to that column more expensive.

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

*Covering is the most effective single fix for read latency. It's also the easiest way to end up with ten near-copies of your table.*

> **Watch out!** `SELECT *` defeats covering forever. Any new column added to the table becomes a key lookup for every query that selects everything. ShopScale's code review rule is "name your columns", and the ORM projections were changed to select only what each page shows.

### Filtered indexes

A **filtered index** has a `WHERE` clause. Only matching rows are stored. ShopScale's fulfilment workers poll for orders that are paid and not yet packed, per merchant. Out of 31 million orders, a few thousand are in that state at any moment.

```sql
CREATE NONCLUSTERED INDEX IX_Orders_AwaitingPacking
    ON dbo.Orders (MerchantId, OrderDate)
    INCLUDE (OrderId, CustomerId, ItemCount)
    WHERE Status = 'Paid'
    WITH (ONLINE = ON);
```

The index has a few thousand rows instead of 31 million. It's tiny, always in memory, and an order only costs index maintenance while it's in the `Paid` state. It replaced the old `(Status, OrderDate)` index, which held every order ever placed in order to find the few that mattered.

Filtered indexes have sharp edges:

- **The query must provably match the filter at compile time.** `WHERE Status = 'Paid'` with a literal matches. `WHERE Status = @status` with a parameter does **not**, because a cached plan must also work for `@status = 'Delivered'`. Use the literal, or `OPTION (RECOMPILE)`, or a separate code path per status.
- **Session settings must be right.** Creating, using or modifying rows in a table with a filtered index requires `ANSI_NULLS`, `QUOTED_IDENTIFIER` and related `SET` options to be ON (the same set as indexed views). Modern drivers default to the right values; old tools and some scripts don't, and their inserts fail.
- **Filter predicates are simple**: comparisons, `IN`, `IS NULL`, `IS NOT NULL`, joined with `AND`. No functions or computed columns; check the docs for the exact grammar.
- **Statistics on filtered indexes update late.** The auto-update threshold is counted against the whole table's modifications, not the filtered rows, so a filtered index's statistics can be stale. Update them on a schedule if estimates matter.

A filtered index is also the clean way to enforce "**unique when present**":

```sql
CREATE UNIQUE NONCLUSTERED INDEX UX_Orders_ExternalRef
    ON dbo.Orders (MarketplaceExternalRef)
    WHERE MarketplaceExternalRef IS NOT NULL;
```

### Columnstore indexes for analytics

Merchants want a dashboard: sales by day, by category, by payment method, for the last 13 months. On a row store, that's a scan of tens of millions of order lines, reading every column of every row to use three of them.

A **columnstore index** stores each column separately:

- Rows are grouped into **rowgroups** of up to **1,048,576 rows**.
- Within a rowgroup, each column is stored as a compressed **segment**. Similar values compress extremely well, often around ten times (illustrative; it depends on the data).
- Each segment keeps **min and max** metadata, so a query filtering on a date range can skip whole rowgroups: **segment elimination**.
- New rows go first into a row-based **delta store**. When it reaches the rowgroup size, the background **tuple mover** compresses it. Bulk loads of at least **102,400 rows** go straight into compressed rowgroups.
- Deleted rows are marked in a **delete bitmap**; an update is a delete plus an insert.
- Queries over columnstore run in **batch mode**, processing around 900 rows at a time per operator instead of one, which cuts CPU dramatically.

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

*A query that needs three columns reads three compressed segments per rowgroup, and skips rowgroups whose date range can't match.*

```mermaid
stateDiagram-v2
  [*] --> OPEN: trickle inserts land in a delta store
  OPEN --> CLOSED: delta store reaches the rowgroup size
  CLOSED --> COMPRESSED: tuple mover compresses it
  [*] --> COMPRESSED: bulk load of 102,400 rows or more
  COMPRESSED --> TOMBSTONE: merged or rebuilt by reorganize
  TOMBSTONE --> [*]: removed by cleanup
```

*Rowgroup states as `sys.dm_db_column_store_row_group_physical_stats` reports them. Lots of small compressed rowgroups or a big OPEN delta store mean compression isn't keeping up.*

Two shapes are common:

- A **clustered columnstore index** makes the whole table columnar. It's the default for data warehouse fact tables. SQL Server 2022 and Azure SQL support **ordered** clustered columnstore, which sorts data by a column during the build for better segment elimination.
- A **non-clustered columnstore index** on a row-store OLTP table gives **real-time operational analytics**: transactions use the B+ trees, dashboards use the columnstore, on the same data. The `COMPRESSION_DELAY` option keeps recently inserted, still-changing rows in the delta store for a set number of minutes, so hot rows aren't compressed and then immediately updated.

ShopScale added a non-clustered columnstore on `dbo.OrderLines` with a 60-minute compression delay for the merchant dashboard. Columnstore availability in the DTU model historically depended on tier (Standard S3 and above, and Premium); in vCore it's available across tiers. Check the current docs.

> **Watch out!** On Hyperscale, a **named replica** reads the *same* pages as the primary. You can't create an index that exists only on the replica. Every index the reporting replica needs is also maintained by every insert on the primary. Offloading reads to a replica offloads CPU, not index maintenance. Truly separate analytics stores are a topic for the [Data Engineering track](#de-story).

### Write amplification: the index tax

Back to Prakash's question: "Why don't we just index everything?"

Every index is maintained **synchronously, inside the same transaction** as the write. For one insert into `dbo.Orders`:

- one new row in the clustered index;
- one new row in **every** non-clustered index (filtered indexes only if the row matches);
- log records for each of those changes;
- a possible page split in each of those B+ trees, each with its own logging;
- latches on each leaf page touched, and locks on each index key.

Updates are subtler: changing a column only touches the indexes that contain it (as key or include). Changing a **key** column of an index moves the row within that index: a delete plus an insert.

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

*One logical insert, eleven B+ tree inserts, and at least eleven log records. Two of the non-clustered keys lead with random GUIDs, so they split.*

ShopScale learned this in **week 3**. After the "My orders" success, several teams added indexes for their own pages. `dbo.Orders` reached **eleven** non-clustered indexes. The nightly marketplace import, which bulk-inserts orders from partner channels, slowed by about 40%, and the log generation rate during the import doubled. Some new indexes led with `CustomerId` or `OrderId` (random GUIDs), so each one added page splits as well as rows.

The audit used `sys.dm_db_index_usage_stats`, which counts **reads** (seeks, scans, lookups) and **writes** (updates) per index since the last restart or failover:

| Index | Reads in 30 days | Writes in 30 days | Verdict |
|---|---|---|---|
| `IX_Orders_CustomerId_OrderDate` | 41 million seeks | 2.6 million | Keep |
| `IX_Orders_AwaitingPacking` (filtered) | 8 million seeks | 0.4 million | Keep, filtered pays off |
| `IX_Orders_MerchantId_CustomerId` | 12 scans | 2.6 million | Drop, superseded |
| `IX_Orders_CustomerId` | 3,100 seeks | 2.6 million | Drop, covered by the left prefix of `CustomerId_OrderDate` |
| `IX_Orders_Status_OrderDate` | 0 | 2.6 million | Drop, replaced by the filtered index |
| `IX_Orders_OrderDate_Status_Merchant` and `IX_Orders_OrderDate_Merchant` | 900 seeks between them | 5.2 million | Merge into one |

*Illustrative numbers. Usage stats reset on restart and failover, so check that the counting window covers a full business cycle, month-end included, before dropping anything.*

They went from eleven non-clustered indexes to **six**, and the import returned to its old speed. The Tier 2 interview bank has the classic version of this story (a covering index that fixes checkout and slows batch inserts) as one of its questions, so make sure you can tell it in your own words.

How to balance reads against writes:

1. **Know your write rate per table.** An index on a table with 50 writes a day is nearly free. On `dbo.Orders` at 900 inserts a second, each index is a real cost.
2. **Prefer widening an existing index to adding a new one.** `(CustomerId, OrderDate) INCLUDE (...)` serves both "orders by customer" and "orders by customer and date".
3. **Use filtered indexes for hot subsets**, so maintenance only happens while a row is in the subset.
4. **Avoid random leading columns** on high-insert tables where you can, or give those indexes a lower fill factor and accept it.
5. **Batch writes.** Fewer, larger transactions amortise log flushes across many index changes.
6. **Measure, don't guess**: log generation, `WRITELOG` waits and insert latency before and after each index change, captured in the change record.

> **Interview tip:** when asked "how many indexes should a table have?", don't give a number. Say it depends on the **read-to-write ratio**, the **write rate**, and **whether each index earns its keep** in measured reads. Then describe how you'd audit it with usage statistics over a full business cycle.

### The missing-index DMVs: useful, and naive

Whenever the optimizer compiles a plan and thinks an index would have helped, it records a **missing-index suggestion**. You can read them in the plan XML (the green "Missing Index" hint in tools) and in four DMVs:

- `sys.dm_db_missing_index_details`: the table, plus **equality columns**, **inequality columns** and **included columns**.
- `sys.dm_db_missing_index_groups` and `sys.dm_db_missing_index_group_stats`: how often it would have been used and the estimated improvement.
- `sys.dm_db_missing_index_group_stats_query` (SQL Server 2019 and later, and Azure SQL): which **queries** generated each suggestion.

For the "My orders" query, the suggestion was: equality on `CustomerId`, inequality on `Status`, include `OrderDate`, `TotalAmount`, `CurrencyCode`, `MerchantId`, `ItemCount`. Close, but look at what it got wrong:

- It put **`OrderDate` in `INCLUDE`**, not in the key. The DMVs don't consider `ORDER BY`, so the suggested index would still need a sort.
- It made **`Status` a key column**, which helps this query only a little, and would make the index move rows every time an order changes status.

The general caveats:

1. **No write cost.** The suggestion's "improvement" is purely for reads. It never mentions inserts, log volume or memory.
2. **Column order is naive.** Equality columns are listed in table column order, not by usefulness, and sort order is ignored.
3. **No consolidation.** Similar queries produce near-duplicate suggestions; implementing them all creates overlapping indexes.
4. **Only plain row-store B+ tree indexes.** No filtered, columnstore or indexed-view suggestions.
5. **Bounded and volatile.** The DMVs hold a limited number of suggestions (a documented cap of a few hundred groups; check the docs) and reset on restart, failover or a metadata change.
6. **Estimates come from the same optimizer** that may have mis-estimated in the first place.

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

Azure SQL Database's **automatic tuning** can create and drop indexes for you, but in Azure the defaults are **`CREATE_INDEX = OFF`** and **`DROP_INDEX = OFF`**, with **`FORCE_LAST_GOOD_PLAN = ON`**. ShopScale keeps index creation manual and reviewed, because a person needs to weigh the write cost on `dbo.Orders`, and lets automatic plan correction stay on. [Chapter 3](#db-execution-plans) covers plan correction and Query Store.

### The finished model

After month 1, the index design for the order tables looks like this. The key columns of each index are listed in the relationship notes.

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

*Narrow sequential clustered keys, one covering index per critical query pattern, a filtered index for the hot subset, and columnstore only where analytics need it.*

## Boundaries, trade-offs and anti-patterns

### When to use it

- **A frequent query with a selective predicate** on a large table. "This customer's orders", "this merchant's paid orders", "this order's lines". Design a covering index in equality, range, sort order.
- **Key lookups with thousands of executions** in an actual plan. Cover the query, or narrow what it selects.
- **A hot subset of a big table**: work queues, open orders, unprocessed events. Use a filtered index.
- **Aggregations over millions of rows**: dashboards, month-end reports. Use columnstore, on the table or, better, on a separate analytics store.
- **Uniqueness rules**: a unique index is the only reliable way to enforce "one of these", including "unique when not null" with a filtered unique index.

### When NOT to use it

- **Tiny tables.** A table that fits in a few pages is scanned faster than it's sought. Indexes add nothing but write cost.
- **Columns nobody filters, joins or sorts on.** "Index every foreign key" is a good default for joins and cascading deletes; "index every column" is not.
- **Low-selectivity predicates on their own**, like `IsDeleted = 0` on a table where 99% of rows aren't deleted. A plain index on that column is useless; a filtered index for the 1% is the opposite and can be useful.
- **Write-dominated tables** such as audit logs and event streams that are rarely read by anything but bulk jobs. Keep them to the clustered key, or a clustered columnstore if they're queried analytically.
- **One index per query.** If ten queries each get their own index, you've built ten partial copies of the table. Look for one wider index that serves several.

### Hard boundaries and costs

| Boundary | Value or behaviour | Consequence |
|---|---|---|
| Key size | 900 bytes for a clustered key, 1,700 bytes for a non-clustered key | Wide `nvarchar` keys fail at insert time, not at create time, if a real value exceeds the limit |
| Key columns | Up to 32 | Not a target. More than four or five key columns usually means a design problem |
| Non-clustered indexes per table | Up to 999 | Also not a target |
| Clustering key | Copied into every non-clustered index | A 16-byte key costs 16 bytes per row in every index |
| Seek on composite indexes | Leading columns only; one range column | No skip scan in SQL Server |
| Statistics histogram | Leading column of the statistics object only | Second and later columns get density, not a histogram |
| Filtered indexes | Must provably match at compile time | Parameterised predicates usually can't use them |
| Columnstore | Rowgroups up to 1,048,576 rows; bulk loads of 102,400 rows or more skip the delta store | Trickle inserts and frequent updates keep data in the delta store |
| Hyperscale named replicas | Share the primary's indexes | No replica-only indexes; the primary pays to maintain them |
| Every index | Maintained in the same transaction as the write | More indexes means more log, more latches, longer commits |

> **Watch out!** Index maintenance jobs that rebuild everything nightly can do more harm than good on Azure SQL Database: they generate a lot of log, compete with the workload, and on Hyperscale they push every page through the log service. Rebuild or reorganise based on **page density** and measured scan performance, use `ONLINE = ON` and `RESUMABLE = ON`, and keep statistics updates separate from rebuilds. Community maintenance scripts (Ola Hallengren's are the best known) let you set those thresholds.

## Cross-engine comparison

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
| Write amplification | One entry per index per insert; updates touch only indexes containing changed columns | Non-HOT updates add entries to **every** index | Write RU grows with the number of indexed paths |

### PostgreSQL: same ideas, different edges

PostgreSQL's B-tree index works on the same principles: equality columns first, then a range, then ordering, and `INCLUDE` for carried columns. The ShopScale payments ledger uses the same pattern for "this merchant's recent entries":

```sql
CREATE INDEX CONCURRENTLY ix_entries_merchant_created
    ON ledger.entries (merchant_id, created_at DESC)
    INCLUDE (amount, currency, entry_type);
```

Four differences matter in practice.

**There's no clustered index.** The table is a heap, so even a "primary key lookup" is an index probe plus a heap fetch. An **index-only scan** can skip the heap only for pages the **visibility map** marks as all-visible; on a busy table where vacuum lags, `EXPLAIN (ANALYZE)` shows "Heap Fetches" climbing and the covering index stops covering. Keeping vacuum healthy is part of indexing in PostgreSQL ([Chapter 5](#db-postgres-mvcc)).

**Partial indexes are more flexible** than SQL Server's filtered indexes: any immutable predicate works. The compile-time matching caveat is similar: with prepared statements, PostgreSQL may switch to a generic plan after a few executions, and a generic plan can't prove a parameter matches a partial index's predicate. Write the predicate as a literal for queue-style queries.

**Updates cost more indexes.** An update that changes any indexed column, or can't fit the new version on the same page, is not a **HOT** update, and it must add a new entry to **every** index on the table, because the new tuple has a new address. Each extra index on a frequently updated PostgreSQL table costs more than it would in SQL Server. Watch `n_tup_hot_upd` against `n_tup_upd` in `pg_stat_user_tables`, and leave free space with a lower `fillfactor` on hot tables.

**PostgreSQL 18 added B-tree skip scan**: a query that doesn't constrain the leading column of a multicolumn index can still use it, efficiently when that leading column has few distinct values. Useful, but not a reason to get column order wrong.

The other index types (GIN for JSONB and arrays, BRIN for huge append-only tables, GiST for ranges and geometry) are [Chapter 6](#db-postgres-scale)'s subject.

### Cosmos DB: index everything, then take it back

Cosmos DB inverts the SQL default. Every property of every item is **indexed automatically** with a range index, so any filter works from day one. You tune by **excluding** paths you never query, and by adding **composite indexes** for queries that `ORDER BY` several properties or filter on one and sort on another (an `ORDER BY` on more than one property requires a matching composite index).

The cheapest operation is a **point read** by `id` and partition key, which doesn't use the index at all: roughly 1 RU for a 1 KB item. Queries use the index and cost more. Writes pay for every indexed path, which is why "index everything" doubled ShopScale's write RUs in month 7. That story, and how to design an indexing policy for the `carts` and `orders-view` containers, is [Chapter 8](#db-cosmos-modeling)'s. There are no filtered or covering indexes; when you need an alternative access path at scale, you maintain a second container through the change feed, which is the **index table** pattern.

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

> 🔗 **Deep dive:** the index table pattern, for engines and containers that can't give you the secondary index you need, is in [Pattern: Index Table](#dp-sharding-index-static/h-pattern-index-table). Keeping analytics off the checkout database altogether is discussed in [Reporting and analytics without hurting checkout](#services-data/h-reporting-and-analytics-without-hurting-checkout).

## Scripts and Azure tuning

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

Compare logical reads, not elapsed time; elapsed time depends on what happened to be cached.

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

To find plans in Query Store that contain key lookups, search the stored plan XML. It's a text search, so run it off-peak.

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

A narrower index whose keys are a left prefix of a wider one is usually redundant, unless it's unique and enforces a constraint, or it's much smaller and serves a very hot query. Check `INCLUDE` columns before dropping.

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

Read every row as a question: which query, how often, does an existing index nearly do it, what would it cost on writes, and what's the right key order?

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

`FILLFACTOR = 90` here is deliberate: the index leads with a random GUID (`CustomerId`), so leaving some space per page delays splits between rebuilds.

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

> **Try this yourself:** on a copy of a busy table, create one extra non-clustered index that leads with a GUID column, then run your normal insert workload for ten minutes. Compare `avg_log_write_percent` in `sys.dm_db_resource_stats` and insert latency with and without it. Seeing the tax on your own numbers is more convincing than any rule of thumb.

### Production checklist

- [ ] Every frequent or latency-critical query has an index designed for it: equality, range, sort, then `INCLUDE`.
- [ ] No production query wraps an indexed column in a function, or compares it with a mismatched data type.
- [ ] ORM queries select named columns, never every column, on hot paths.
- [ ] Clustered keys are narrow and sequential; public GUIDs, ULIDs and UUIDv7s live in non-clustered unique indexes (or `binary(16)` if they must sort by time).
- [ ] Hot subsets use filtered indexes, and the queries that need them use literals.
- [ ] Each table's non-clustered index count and write rate are reviewed quarterly with usage stats covering a full business cycle.
- [ ] Overlapping and unused indexes are removed through the normal change process, with a rollback script.
- [ ] Missing-index suggestions are reviewed by a person, never bulk-implemented.
- [ ] Indexes are created `ONLINE` and `RESUMABLE`, outside sale windows.
- [ ] Insert latency, log generation and `WRITELOG` waits are measured before and after every index change.
- [ ] Plan regressions are checked in CI for the top 20 queries by Query Store reads ([Chapter 3](#db-execution-plans) shows how).
- [ ] Columnstore rowgroup health is monitored where columnstore is used.

## War stories

> **War story:** *The filtered index nobody used.* A team created a perfect filtered index for "unprocessed" jobs, `WHERE ProcessedAt IS NULL`. The plan never used it. The application sent `WHERE ProcessedAt IS NULL OR ProcessedAt = @retryMarker` through the ORM, and the optimizer couldn't prove that every row the query might want was in the index. A plain index scan ran every few seconds for months. **Lesson:** after creating a filtered index, check the actual plan of the real query, not of a hand-written version of it.

> **War story:** *Forty suggested indexes.* A contractor was asked to "fix performance" and ran a well-known script that turns missing-index suggestions into `CREATE INDEX` statements. Forty indexes appeared overnight, several of them near-duplicates on the busiest table. Reads improved a little. The nightly load ran three hours longer, the log filled twice, and the next failover took far longer than usual. Removing 31 of them restored the load; the remaining nine were redesigned by hand. **Lesson:** the DMVs see only the read side. Someone has to own the write side.

> **War story:** *The time-ordered ID that wasn't.* A team switched an insert-heavy table's key from `NEWID()` to UUIDv7, generated in .NET, to "get sequential GUIDs". Page splits didn't change at all. The column was still a `uniqueidentifier`, and SQL Server compares the **last** bytes of a GUID first, while UUIDv7 puts the timestamp at the **front**. Moving the value to a `binary(16)` column fixed the ordering; for the clustered key, a `bigint` sequence was simpler still. **Lesson:** "sequential" depends on how the engine compares bytes, not on how the generator works.

## Interview corner

**Q1. What is a key lookup, and when is it a problem?**

A non-clustered index's leaf row holds its key, its included columns and the clustering key. When the query needs another column, the plan does a key lookup per row: a seek into the clustered index, joined with nested loops. For tens of rows that's fine. For thousands it's random IO repeated per row, and it usually means the index should cover the query with `INCLUDE`, or the query should select less. In the actual plan I check the lookup's number of executions, not just its presence. More in [Tier 1](#db-interview-tier1).

**Q2. How do you choose the column order of a composite index?**

Equality predicates first, then the single range predicate, then the `ORDER BY` column if it's different, and everything that's only returned in `INCLUDE`. Among equality columns, order matters less for that query than for others: the leading column is the only one that can be sought alone, and SQL Server's histogram is built only on it. I also make sure predicates are SARGable, because `YEAR(OrderDate) = 2026` can't seek however well the index is designed. See [Tier 1](#db-interview-tier1).

**Q3. GUID or identity for a clustered key?**

For a high-insert table, a narrow, ever-increasing key: `bigint` identity or a sequence. A random `NEWID()` key splits pages, leaves them half full and adds 16 bytes to every non-clustered index row. If the business needs a globally unique, unguessable ID, I keep it as a non-clustered unique column. If it must be the clustered key, I use a format that's sequential in SQL Server's GUID comparison order, or a UUIDv7 or ULID in `binary(16)`, never a UUIDv7 in `uniqueidentifier`. At extreme concurrency I'd turn on `OPTIMIZE_FOR_SEQUENTIAL_KEY` for the last-page hotspot. [Tier 2](#db-interview-tier2) goes further.

**Q4. A new covering index makes a read 200 times faster, but bulk inserts slow down and the log grows. What happened?**

Every non-clustered index is maintained inside every insert's transaction: another B+ tree insert, more log records, and page splits if its leading column is random. The read got cheaper because the write got more expensive. I'd measure insert latency and log generation per index, consolidate overlapping indexes, make hot-subset indexes filtered, prefer widening an existing index to adding a new one, batch the inserts, and keep only indexes whose measured reads justify their writes. [Tier 2](#db-interview-tier2) asks the full version of this question.

**Q5. How far do you trust the missing-index DMVs?**

As a source of questions. They show which queries wanted an index and roughly how much they'd gain, but they ignore write cost, list equality columns in table order, ignore `ORDER BY`, never suggest filtered or columnstore indexes, create near-duplicates, and reset on restart. I trace each suggestion to its queries, check whether an existing index can be widened, design the key order myself and measure the write impact. In Azure SQL Database I leave automatic index creation off on write-heavy databases. [Tier 3](#db-interview-tier3) has the billion-row version.

## Key takeaways

1. **An index is a sorted, partial copy of the table** that every write must keep current. Every index is a read benefit and a write cost.
2. **Key lookups are the hidden cost of "it uses an index".** Count executions, and cover the frequent queries with `INCLUDE`.
3. **Equality, range, sort, include.** Column order decides what can be sought; SARGable predicates decide whether seeking happens at all.
4. **Clustered keys: narrow, unique, static, ever-increasing.** Keep GUIDs as non-clustered public IDs, and know how your engine sorts UUID bytes.
5. **Filtered indexes for hot subsets, columnstore for analytics**, each with sharp edges: literal predicates for one, delta stores and shared replica indexes for the other.
6. **Audit writes as seriously as reads.** Usage stats over a full business cycle, consolidation over addition, and measured insert latency and log volume for every change.
7. **PostgreSQL and Cosmos DB use the same ideas differently**: partial and expression indexes plus HOT-aware updates in PostgreSQL, and "everything indexed until you exclude it" in Cosmos DB.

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
