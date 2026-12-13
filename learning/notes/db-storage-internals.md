---
title: Chapter 1 · How databases store data on disk and in memory
track: Databases in Depth
date: 2026-12-02
summary: What really happens when ShopScale saves an order, from 8 KB pages, extents and allocation maps to heaps and B+ trees, the buffer pool, dirty pages and checkpoints, the write-ahead log and its virtual log files, why a random GUID clustered key splits pages and floods the log, how to choose between DTU, vCore, serverless, Hyperscale, Managed Instance and SQL Server on Azure VMs, and how PostgreSQL and Cosmos DB lay out the same data.
---

## In short

Every database you will ever tune is a machine for moving **fixed-size pages** between a slow, durable place (disk or remote storage) and a fast, forgetful place (memory), while writing a **journal** first so nothing is lost when the power goes. Once you can see that machine, most "mysterious" performance problems stop being mysterious.

In SQL Server and Azure SQL Database, the machine has five moving parts:

1. **Pages and extents.** All data lives in **8 KB pages** (8,192 bytes, with a 96-byte header and at most 8,060 bytes of row data). Eight contiguous pages make a **64 KB extent**, the unit the engine allocates in.
2. **Heaps and B+ trees.** A table is either a **heap** (pages in no particular order, rows found by a physical row ID) or a **clustered index** (a B+ tree whose leaf level *is* the table, sorted by the clustering key). Non-clustered indexes are extra B+ trees that point back to the row.
3. **The buffer pool.** Queries never read the disk directly. They ask the **buffer pool** for a page; if it isn't in memory, the engine reads it in. Changes are made to the page in memory, which then becomes **dirty** until a **checkpoint** or the **lazy writer** flushes it.
4. **The transaction log (WAL).** Before a dirty page may reach disk, the log records describing the change must already be on disk. A transaction is committed when its log records are **hardened**, not when the data page is written. The log file is split internally into **virtual log files (VLFs)**.
5. **The deployment model around it.** In Azure, the same engine is sold in very different shapes: **DTU** or **vCore** purchasing, **General Purpose**, **Business Critical** or **Hyperscale** tiers, provisioned or **serverless** compute, **Managed Instance**, or **SQL Server on an Azure VM**. Each shape changes where pages and log records physically live, and which limit you hit first.

The week-1 lesson at ShopScale: a **random GUID clustered key** turns every insert into a random write into the middle of a B+ tree. Pages split, the log fills with split records, the buffer pool fills with half-empty pages, and a Standard S3 database hits **100% log IO** during a flash sale. The fix is partly a better key and partly a better deployment model.

Key facts to anchor on:

- **vCore is the recommended purchasing model** on Microsoft Learn. DTU blends CPU, memory and IO into one number. **Hyperscale cannot move back to DTU.**
- **Hyperscale** separates compute from storage: **page servers** hold and serve the data pages, a **log service** receives log records and feeds page servers and replicas, and compute nodes are effectively stateless. A primary can have up to **30 named replicas**, each with up to 4 HA replicas.

> 🔗 **Deep dive:** the System Design track introduces the ideas this chapter takes apart: [Under the hood: the write-ahead log](#sd-storage-engines/h-6-under-the-hood-the-write-ahead-log), [B-trees: the library card catalogue](#sd-storage-engines/h-7-b-trees-the-library-card-catalogue) and [the three amplifications](#sd-storage-engines/h-9-the-three-amplifications). If "B-tree vs LSM-tree" is new to you, read those first. This chapter assumes them and goes one level down, into SQL Server's actual bytes.

## The production database crisis

### Week 1, Friday 19:55: the flash sale

At 20:04 Rukmini's phone buzzes on the desk next to her tea. The checkout dashboard, green four minutes ago, has a red bar climbing up its right-hand edge. Vasant posts in the incident channel: "Checkout API is timing out at 30 seconds. Is the database OK?" Rukmini looks at the database CPU graph. 61%. "It's not even busy," she types. She is right, and that is the whole mystery of this chapter.

ShopScale has been live for six weeks. The marketplace is small but growing fast: about 18 million rows in `dbo.Orders`, 70 million in `dbo.OrderLines`, a few thousand merchants and a loyal base of shoppers who wait for the Friday-night flash sale. The checkout database is an **Azure SQL Database on the DTU purchasing model, Standard S3** (100 DTUs). It was sized in the first week of the company's life, when 100 DTUs looked like a lot.

**Prakash Bhandari**, the CTO, has one rule for this sale: checkout under 300 ms at the 99th percentile, and no 3 a.m. calls. Marketing has promised 40% off electronics for one hour from 20:00.

**Rukmini Oak**, the on-call SRE lead, is watching the dashboards with a cup of tea. At 19:55 everything is green: checkout p99 is 180 ms, CPU sits at 35%.

At 20:00 the sale opens. Traffic goes from about 40 orders per second to 900.

```mermaid
timeline
  title Week 1, the flash sale hour
  section Friday evening
    19.55 : Checkout p99 180 ms, DTU 35 percent
    20.00 : Sale opens, orders jump from 40 to 900 per second
    20.03 : Log IO hits 100 percent, WRITELOG waits climb
    20.06 : Checkout p99 passes 4 seconds, app timeouts begin
    20.09 : Rukmini is paged, retry storms double the load
    20.15 : Data IO at 100 percent, buffer pool churns
    20.22 : Prakash approves a scale-up from S3 to S7
    20.31 : Scale-up completes after a brief connection drop
    20.40 : Log IO still pinned near 100 percent on S7
  section Saturday
    09.00 : Blameless review, Gangadhar brings the page dumps
```

*The scale-up helped CPU but barely moved the log. That was the first clue that the problem was the shape of the writes, not the size of the box.*

Rukmini's first move is the right one: check the resource view that every Azure SQL Database exposes, `sys.dm_db_resource_stats`, which keeps one row every 15 seconds for about an hour.

```sql
SELECT TOP (20)
       end_time,
       avg_cpu_percent,
       avg_data_io_percent,
       avg_log_write_percent,
       avg_memory_usage_percent,
       max_worker_percent
FROM   sys.dm_db_resource_stats
ORDER BY end_time DESC;
```

The output is unambiguous. `avg_log_write_percent` is at 100.00 in every row since 20:03. `avg_data_io_percent` joins it at 20:15. CPU is only at 70%.

She then checks what the sessions are waiting for:

```sql
SELECT wait_type,
       waiting_tasks_count,
       wait_time_ms,
       CAST(100.0 * wait_time_ms / SUM(wait_time_ms) OVER () AS decimal(5,1)) AS pct
FROM   sys.dm_db_wait_stats
WHERE  wait_type NOT IN (N'SLEEP_TASK', N'BROKER_TASK_STOP', N'XE_TIMER_EVENT',
                         N'REQUEST_FOR_DEADLOCK_SEARCH', N'SQLTRACE_INCREMENTAL_FLUSH_SLEEP')
ORDER BY wait_time_ms DESC;
```

```mermaid
pie title Wait time during the flash sale hour, illustrative
  "LOG_RATE_GOVERNOR" : 34
  "WRITELOG" : 27
  "PAGEIOLATCH_SH and PAGEIOLATCH_EX" : 21
  "PAGELATCH_EX" : 7
  "LCK_M_X and LCK_M_U" : 6
  "SOS_SCHEDULER_YIELD" : 3
  "Other" : 2
```

*Six of every ten seconds of waiting were about the log: either the governor throttling log writes for the tier, or commits waiting for the log flush.*

Two wait types tell the story:

- **`LOG_RATE_GOVERNOR`**: Azure SQL Database caps the rate at which each tier may write to the transaction log. When a database asks for more, sessions queue on this wait. It's the platform saying "you've bought this much log throughput, and you're using all of it."
- **`WRITELOG`**: a session has committed and is waiting for its log records to be hardened on disk. Every commit needs this, so when the log is slow, *everything* that writes is slow.

The third, **`PAGEIOLATCH_*`**, means sessions are waiting for data pages to be read from storage into memory. The buffer pool is thrashing.

At 20:22 Prakash approves scaling from S3 to S7. The scale operation is online but ends with a short connection drop as the database switches to new compute. Checkout recovers a little, then sinks again, because the log is still saturated. The sale ends at 21:00 with about 2,300 failed checkouts and an illustrative $410,000 in abandoned baskets.

### Saturday 09:00: the review

**Gangadhar Shenoy**, the senior DBA, reads execution plans for fun and page dumps for relaxation. He opens the review with a slide that shows a single row of the `dbo.Orders` table definition:

```sql
CREATE TABLE dbo.Orders
(
    OrderId        uniqueidentifier NOT NULL
        CONSTRAINT DF_Orders_OrderId DEFAULT NEWID(),
    CustomerId     uniqueidentifier NOT NULL,
    MerchantId     int              NOT NULL,
    OrderDate      datetime2(3)     NOT NULL,
    Status         varchar(20)      NOT NULL,
    TotalAmount    decimal(19,4)    NOT NULL,
    CurrencyCode   char(3)          NOT NULL,
    ShippingJson   nvarchar(max)    NULL,
    CONSTRAINT PK_Orders PRIMARY KEY CLUSTERED (OrderId)
);
```

"The primary key is a random GUID, and the primary key is clustered," Gangadhar says. "So every new order is inserted at a random position in the table. On Friday we did 900 random inserts a second into the middle of an 18-million-row B+ tree, plus four or five lines each into `OrderLines`, which has the same pattern."

**Vasant Purohit**, the checkout backend lead, winces. The table came from the original service template. "The ORM generated the key in the database, and `NEWID()` was the example in the template. It never caused a problem in testing."

"Of course it didn't," Gangadhar says. "In testing the table fitted in memory. Nobody did anything wrong. The defaults let us build a table whose cost only shows at scale. Let me show you what it costs."

He shows three numbers from `sys.dm_db_index_physical_stats`:

| Index | Pages | Avg page density | Fragmentation |
|---|---|---|---|
| `PK_Orders` (clustered, `NEWID()`) | 2.9 million | 58% | 99% |
| `PK_OrderLines` (clustered, `NEWID()`) | 6.1 million | 61% | 98% |
| `IX_Orders_CustomerId` (non-clustered) | 210,000 | 64% | 97% |

*Illustrative figures, but the shape is typical: a random-key B+ tree settles at roughly 60–70% full pages, and logically every page is out of order.*

"Forty per cent of every page we cache is air," he says. "Our buffer pool is paying to hold empty space. And every time an insert lands on a full page, the engine splits it in two, moves half the rows, and writes all of that to the log. That's why the log was the first thing to saturate."

### The questions on the whiteboard

Then **you**, ShopScale's new principal database architect, walk to the whiteboard. The room is full of good engineers, but they've always treated the database as a black box with a connection string. You write five questions:

1. Where does an order physically live, on disk and in memory?
2. What happens, byte by byte, between `INSERT` and "commit succeeded"?
3. Why does a random key hurt so much more than a sequential one?
4. Why did scaling up barely help?
5. Are we even on the right *kind* of Azure SQL? DTU or vCore? General Purpose, Business Critical or Hyperscale? Managed Instance? A VM?

**Narendra Bhide**, the head of finance, adds a sixth: "And what will each answer cost per month?"

```mermaid
flowchart LR
  Sale["Flash sale<br/>900 orders per second"] --> Ins["Random inserts<br/>NEWID clustered key"]
  Ins --> Split["Page splits<br/>half-empty pages"]
  Split --> Log["Extra log records<br/>per split"]
  Split --> BP["Buffer pool holds<br/>air and random pages"]
  Log --> Gov["Log rate governor<br/>100 percent on S3"]
  BP --> IO["Data IO 100 percent<br/>PAGEIOLATCH waits"]
  Gov --> Commit["Slow commits<br/>WRITELOG"]
  IO --> Commit
  Commit --> Retry["Client timeouts<br/>and retry storms"]
  Retry --> Sale
```

*A feedback loop: slow commits cause retries, retries cause more inserts, more inserts cause more splits. Scaling compute only widened one pipe in the loop.*

The rest of this chapter answers those questions in order: first the mechanics, then the trade-offs, then the engines side by side, and finally the scripts and the Azure decision that ShopScale actually made.

## Storage engine and core mechanics

### The analogy: a warehouse, a picking desk and a ledger

Before the bytes, a picture you can keep in your head for the rest of the track.

Imagine ShopScale's data as stock in a huge **warehouse** (the data files on disk or remote storage). Nobody works inside the warehouse. All work happens at a small, fast **picking desk** near the door (the buffer pool in memory). When a clerk needs a box, a runner fetches the whole **crate** it sits in (a page) and puts it on the desk. The clerk changes what's in the crate on the desk, not in the warehouse.

Before touching anything, the clerk writes one line in a bound, numbered **ledger** (the transaction log): "crate 4,112, slot 7: price changed from 20 to 18". The ledger is written in order, in ink, and the clerk only tells the customer "done" once the line is in the ledger. The crates on the desk go back to the warehouse later, in batches, when the desk gets full or the supervisor calls a **stocktake** (a checkpoint).

If the building loses power, the desk is wiped, but the ledger survives. The next morning someone replays the ledger against the warehouse crates and everything is as it was. That is all write-ahead logging is.

Hold on to three consequences of the analogy, because they explain most of this chapter:

- **The ledger is sequential; the warehouse is random.** Appending lines to a ledger is fast. Fetching crates from random aisles is slow.
- **The desk is small.** If every order touches a different crate, the desk fills with crates holding one useful item each.
- **The customer waits for the ledger, not the warehouse.** Commit latency is log latency.

Where the analogy breaks: a real clerk fetches one crate at a time. The engine fetches dozens of crates in one trip when it predicts a scan (read-ahead), and many clerks share one desk and one ledger at once. The single-clerk picture is right about *where* time goes, not about how much work runs in parallel.

### Pages: the 8 KB crate

SQL Server reads and writes data in **pages** of exactly **8 KB (8,192 bytes)**. A page is the smallest unit of IO for data files. Even if you want one 40-byte row, the engine reads the whole 8 KB page that holds it.

**In plain English:** the database never handles a single row on its own. It handles fixed-size boxes of rows. Everything else in this chapter (memory, IO, the log, splits) is counted in those boxes.

**The everyday analogy:** a supermarket doesn't sell you one egg. It sells you the box of six, even if you only wanted one for a cake. If you want one egg from twelve different boxes, you carry twelve boxes home.

Every page has the same anatomy:

- A **96-byte header**: the page ID (file number and page number), the page type, the object and index it belongs to, the previous and next page IDs at the same index level, the amount of free space, and the **LSN** (log sequence number) of the last log record that changed the page.
- **Data rows**, written from the top of the page down.
- A **row offset array** (also called the slot array) at the very end of the page, growing backwards: two bytes per row, each holding the offset where a row starts.

The maximum in-row size of one row is **8,060 bytes**. Wider variable-length data (`varchar(max)`, `nvarchar(max)`, `varbinary(max)`, or variable-length columns that together overflow) moves to **row-overflow** or **LOB** pages, leaving a pointer in the row.

```mermaid
flowchart TB
  subgraph pg["One 8 KB data page"]
    H["Page header, 96 bytes<br/>page id, type, prev and next page,<br/>free space, last LSN"]
    R1["Row in slot 0<br/>OrderId, CustomerId, MerchantId, ..."]
    R2["Row in slot 1"]
    R3["Row in slot 2"]
    FS["Free space"]
    SA["Row offset array<br/>slot 2, slot 1, slot 0<br/>2 bytes each, grows backwards"]
  end
  H --> R1 --> R2 --> R3 --> FS --> SA
  LOB["LOB or row-overflow pages<br/>for ShippingJson nvarchar max"]
  R2 -.->|"16 to 24 byte pointer"| LOB
```

*Rows are found through the slot array, not by position. That's why the engine can reorder rows inside a page without changing anything outside it.*

Why does the slot array matter? Because the **logical order** of rows in an index is the order of the slot array, not the physical position of the rows on the page. When you insert a row in the middle of a sorted page, the engine writes the row wherever there is free space and shifts two-byte slot entries. Cheap. But when there is *no* free space left, it has to split the page, and that's expensive (more on that soon).

A quick sense of scale: ShopScale's `dbo.Orders` rows average about 180 bytes in-row, roughly 40 rows per full page. 18 million orders fill about 450,000 full pages; at 58% density they need about 775,000. **Density is memory**.

> **Aha!** Rows-per-page is the most underrated number in database performance. Every byte you add to a row, and every percentage point of empty space on a page, multiplies through the buffer pool, the backups, the IO bill and every scan.

**A worked example: what one wide column does to rows per page.** Take three versions of an order row and assume, as the page does, about 8,060 usable bytes and 2 bytes of slot array per row (illustrative arithmetic, ignoring a few bytes of per-row overhead):

| Row shape | In-row bytes | Rows per full page | Pages for 18 million orders |
|---|---|---|---|
| Today's `dbo.Orders`, `ShippingJson` mostly off-row | about 180 | about 44 | about 410,000 |
| Same, plus a 200-character `nvarchar` gift note filled on every row | about 580 | about 13 | about 1.4 million |
| Same as today, but `char(200)` for `Status` "to be safe" | about 360 | about 22 | about 820,000 |

The third row is the sneaky one. A fixed-length `char(200)` takes 200 bytes on every row even when it holds `PAID`. One careless column definition doubled the table's footprint and halved how many orders fit in memory.

> **Boundary check:** the 8,060-byte limit is for in-row data only. Variable-length columns can push a row past it, and the engine quietly moves the overflow to separate pages, which keeps the insert working but makes every read of that row cost an extra page. The page size itself is fixed: you can't buy bigger pages in SQL Server or Azure SQL.

**Edge cases and exceptions:**

- **`nvarchar(max)` values small enough to fit stay in-row by default.** A `ShippingJson` of 300 bytes lives on the data page; one of 30 KB goes to LOB pages. Row density then changes with the data, not the schema. Measure `avg_record_size_in_bytes` rather than guessing.
- **Row and page compression change the maths.** A compressed row can be a fraction of its declared size, so rows per page rises, at a CPU cost on every read and write. Test it on a copy before you count on the ratio.
- **`nvarchar` costs two bytes per character.** Moving an ASCII-only column from `varchar` to `nvarchar` roughly doubles its bytes. That's one reason Vasant's month-2 type mismatch matters beyond the plan ([Chapter 3](#db-execution-plans)).

### Extents and allocation maps: how pages are handed out

The engine allocates space in **extents**: eight physically contiguous pages, **64 KB**. Allocating eight at a time keeps related pages near each other and reduces the bookkeeping.

**In plain English:** the engine hands out disk space in packs of eight pages, and keeps a few small maps that say which packs and pages are taken. Those maps are why the engine never has to search the whole file for room.

**The everyday analogy:** a car park sells season tickets by the row of eight bays, not by the bay. The attendant's clipboard has one tick per row ("taken" or "free") and a second sheet saying which bays inside a row still have space. Nobody walks the car park to find a gap; they read the clipboard.

There are two kinds:

- **Uniform extents**: all eight pages belong to one object (one index or heap).
- **Mixed extents**: up to eight objects share the extent. Historically, a new small table got its first pages from mixed extents. Since SQL Server 2016, user databases allocate **uniform extents by default** (the `MIXED_PAGE_ALLOCATION` database option is OFF), which also applies to Azure SQL Database.

To know which extents and pages are free, every data file has a set of special pages:

| Page | Tracks | Coverage per page |
|---|---|---|
| **GAM** (Global Allocation Map) | Which extents are allocated at all | About 64,000 extents, so roughly 4 GB of file |
| **SGAM** (Shared GAM) | Which mixed extents have a free page | Same as GAM |
| **PFS** (Page Free Space) | Per page: allocated or not, and roughly how full | About 8,088 pages |
| **IAM** (Index Allocation Map) | Which extents belong to one allocation unit of one index or heap | One 4 GB range per IAM page, chained |

```mermaid
flowchart LR
  File["Data file"] --> GAM["GAM page<br/>is each extent allocated"]
  File --> SGAM["SGAM page<br/>mixed extents with free pages"]
  File --> PFS["PFS pages<br/>per-page fullness"]
  IAM["IAM chain for PK_Orders"] --> E1["Extent 512<br/>8 pages, 64 KB"]
  IAM --> E2["Extent 513"]
  IAM --> E3["Extent 9,870"]
  E1 --> P["Pages 4096 to 4103"]
  GAM -.->|"allocate a new extent"| E3
  PFS -.->|"find a page with room"| P
```

*You will rarely query these pages directly, but they explain two things you will see: why a heap insert has to look for free space, and why tempdb used to suffer allocation contention on PFS, GAM and SGAM pages.*

For a **heap**, the PFS "how full" bits are how an insert finds a page with room. For a **B+ tree**, the insert doesn't need to search: the key decides which page the row belongs on.

> **Boundary check:** the allocation maps are cheap until many sessions need them at the same instant. One GAM, SGAM or PFS page covers a big range of the file, so heavy create-and-drop traffic (classically in tempdb) can queue on a single map page. They're also not a fragmentation fix: extents keep eight pages together, but they say nothing about whether the *next key* lives in the next extent.

**Edge cases and exceptions:**

- **tempdb contention on allocation pages.** Lots of small temp tables created and dropped per second shows up as `PAGELATCH` waits on PFS, GAM or SGAM pages. On SQL Server the standard fix is several equally sized tempdb data files; in Azure SQL Database tempdb is managed for you.
- **Mixed extents on old databases.** A database upgraded from an old version may still allocate mixed extents. Check `is_mixed_page_allocation_on` in `sys.databases` rather than assuming the 2016 default applies.

### Heaps: rows in no particular order

A **heap** is a table without a clustered index. Its pages are tracked by the IAM chain and are in no logical order. Each row is identified by a **RID** (row identifier): file number, page number and slot number, eight bytes in total.

**In plain English:** a heap is a pile. Rows go wherever there's room, and the table keeps no order at all. That makes writing easy and finding hard.

A heap is like a warehouse where new crates go wherever there's a gap. Inserting is fast, because the engine just finds a page with space. Finding anything specific means either reading every page (a **table scan**) or going through a non-clustered index that stores RIDs.

Heaps have three behaviours worth knowing:

1. **Forwarded records.** If an update makes a row too big for its page, the engine moves the row to another page and leaves a small **forwarding pointer** at the original RID, so that non-clustered indexes holding the old RID still work. Reading through a forwarded record costs an extra page read. A heavily updated heap can end up with millions of them; `forwarded_record_count` in `sys.dm_db_index_physical_stats` shows how many.
2. **Space isn't always reclaimed.** Deleting rows from a heap doesn't necessarily free the pages unless the delete takes a table lock or you rebuild the heap.
3. **Scans follow allocation order** through the IAM, not any key order.

Heaps have a fair use: staging tables that are bulk-loaded, read once in full and truncated. ShopScale's nightly import of carrier tracking files lands in a heap, is read with one scan, and is truncated. For anything queried by key, use a clustered index.

**A worked example: the tracking heap that grew a tail.** Suppose the carrier tracking heap stopped being truncated (illustrative numbers):

| Step | What happens | Cost |
|---|---|---|
| 1. Load | 2 million rows land with `Status` as `NEW` (3 characters) | Packed pages, about 60 rows each |
| 2. Overnight job | Updates every row's `Status` to `OUT_FOR_DELIVERY` and fills a 120-character note | Rows grow; about a third no longer fit on their page |
| 3. Result | About 650,000 rows move and leave forwarding pointers | Every lookup through a non-clustered index to those rows now costs two page reads, not one |
| 4. Next morning | A merchant's tracking lookup does 650,000 extra reads during a scan | The heap is now slower than a clustered table would have been |

The fix is either to keep the heap truly write-once (load, scan, truncate), or to give it a clustered index once it starts being updated.

> **Boundary check:** heaps are fast for one pattern only: bulk insert, full scan, throw away. The moment rows are updated in place to bigger values, looked up by key, or deleted piecemeal, the heap's costs (forwarded records, unreclaimed pages, scans for every lookup) arrive with no warning in the plan.

**Edge cases and exceptions:**

- **`ALTER TABLE ... REBUILD` on a heap rebuilds every non-clustered index too**, because the RIDs change. On a big heap with many indexes, that's a much bigger job than it looks.
- **Deletes without a table lock leave empty pages allocated.** A heap that is emptied by `DELETE` rather than `TRUNCATE` can stay the same size on disk. Use `TRUNCATE`, or delete with `TABLOCK`, for staging tables.

### B+ trees: the sorted, linked index

A **clustered index** stores the table itself as a **B+ tree** sorted by the clustering key. A **non-clustered index** is a separate B+ tree sorted by its own key. The structure is the same for both:

**In plain English:** a B+ tree is a sorted list of pages with a small signpost structure on top, so the engine can jump to the right page in a few hops instead of reading them all.

**The everyday analogy:** a large dictionary with thumb tabs. The tabs (the root) send you to the right letter, the running heads at the top of each page (the intermediate level) narrow it to a page, and the page itself (the leaf) holds the word. Three glances find any word in 100,000.

- The **root page** at the top holds one entry per page in the level below: the lowest key on that child page and the child's page ID.
- Zero or more **intermediate levels** do the same.
- The **leaf level** holds the actual entries. In a clustered index, the leaf rows *are* the data rows. In a non-clustered index, each leaf row holds the index key, any `INCLUDE` columns, and a **row locator** back to the data.
- Pages at each level are joined in a **doubly linked list** (the previous and next page IDs in the header), so a range scan can walk sideways along the leaf level without going back up.

```mermaid
flowchart TB
  Root["Root page<br/>keys 1, 400k, 800k"]
  I1["Intermediate page<br/>1, 600, 1200, ..."]
  I2["Intermediate page<br/>400k, 400.6k, ..."]
  I3["Intermediate page<br/>800k, 800.6k, ..."]
  L1["Leaf page<br/>OrderId 1 to 40"]
  L2["Leaf page<br/>OrderId 41 to 80"]
  L3["Leaf page<br/>OrderId 400001 to 400040"]
  L4["Leaf page<br/>OrderId 800001 to 800040"]
  Root --> I1
  Root --> I2
  Root --> I3
  I1 --> L1
  I1 --> L2
  I2 --> L3
  I3 --> L4
  L1 <-->|"next and prev"| L2
  L2 -.->|"leaf chain continues"| L3
  L3 -.-> L4
```

*A seek goes down: root, intermediate, leaf. A range scan goes down once, then sideways along the leaf chain.*

The B+ tree's superpower is **fan-out**. An intermediate page with a `bigint` key holds roughly 600 entries (8 bytes of key, 6 bytes of child page pointer and a few bytes of row overhead each). So:

| Levels | Leaf pages reachable | Rows reachable at 40 per leaf page |
|---|---|---|
| 2 (root + leaf) | \~600 | \~24,000 |
| 3 | \~360,000 | \~14 million |
| 4 | \~216 million | \~8.6 billion |
| 5 | \~130 billion | far more than ShopScale will ever store |

*Order-of-magnitude figures for a narrow key. A wider key means fewer entries per page and, eventually, one more level.*

That's why a point lookup on a 50-billion-row table can cost about **four or five page reads**, and why the root and intermediate pages of a busy index almost always sit in memory. The leaf pages are where IO happens.

**A worked example: one order lookup, page by page.** After the week-2 key change, checkout looks up `OrderSeq = 9,214,337` in the 18-million-row clustered index. At about 44 rows per leaf page that's roughly 410,000 leaf pages, just past what three levels can address, so the tree has four:

1. **Root page.** In memory (every query touches it). It says this key lives under level-2 page 51,200. One logical read.
2. **Level-2 page 51,200.** In memory. It narrows the range to level-1 page 88,412. One logical read.
3. **Level-1 page 88,412.** Almost certainly in memory. It says keys 9,214,321 to 9,214,364 live on leaf page 230,358. One logical read.
4. **Leaf page 230,358.** Maybe in memory, maybe not. If not, one physical read and a `PAGEIOLATCH_SH` wait. The row is in slot 16.

`SET STATISTICS IO ON` reports "logical reads 4". At 50 billion rows the same lookup says 5. That's the fan-out table above, felt in one query: the table grew almost 3,000-fold and the lookup got one page more expensive.

Where the analogy breaks: dictionary pages never split. When a B+ tree leaf fills up, it has to make room by splitting, and that's where the expensive part of this chapter begins.

> **Boundary check:** fan-out makes *finding* one row cheap at any size. It does nothing for queries that need many rows: reading 50,000 order lines is 50,000 rows' worth of leaf pages, however shallow the tree. And every extra non-clustered index is another B+ tree that every insert must also maintain.

**Edge cases and exceptions:**

- **A wide or GUID key lowers fan-out.** A 16-byte `uniqueidentifier` key fits roughly 300 to 400 entries per intermediate page instead of about 600 for `bigint` (order-of-magnitude). You rarely gain a level from that, but every index copies the wider key.
- **Non-unique clustered keys get a hidden uniquifier.** Clustering on `MerchantId` alone would add a few hidden bytes to duplicate rows and to every non-clustered index row that points at them. Make the clustered key unique on purpose.
- **Composite keys that start with a low-cardinality column** still work as B+ trees, but seeks only use the leading columns you filter on. [Chapter 2](#db-indexing/h-composite-column-order-what-an-index-can-seek-on) is all about that order.

A **non-clustered index row locator** is either:

- the **clustering key**, if the table has a clustered index (plus a hidden 4-byte **uniquifier** if the clustered index isn't declared unique and there are duplicates); or
- the **RID**, if the table is a heap.

That first point has a big consequence: **the clustering key is copied into every non-clustered index**. A 16-byte `uniqueidentifier` clustering key adds 16 bytes to every row of every non-clustered index. A 4-byte `int` adds 4. With six non-clustered indexes on 18 million orders, that difference alone is about 1.3 GB of extra index storage, and buffer pool, for the GUID.

> 🔗 **Deep dive:** [Chapter 2](#db-indexing) is about choosing and shaping those B+ trees: clustered key choices, composite column order, covering and filtered indexes, columnstore and write amplification. This chapter stays with what a page *is*.

### The buffer pool: the picking desk

The **buffer pool** is the largest memory consumer in SQL Server. It's an array of 8 KB **buffers**, each of which can hold one page. Every page any query touches goes through it.

**In plain English:** the buffer pool is the database's working memory for pages. Reading from it is fast; going to storage is slow. Most database tuning is, one way or another, about keeping the right pages in it.

The life of a read:

1. A query asks for page (1:4112).
2. The engine hashes the page ID and looks it up in the buffer pool. If it's there, that's a **logical read**, measured in microseconds.
3. If it isn't, the engine finds a free buffer, issues an IO, and the session waits on **`PAGEIOLATCH_SH`** (shared) or **`PAGEIOLATCH_EX`** (exclusive) until the page arrives. That's a **physical read**, measured in hundreds of microseconds to milliseconds depending on the storage.
4. For scans, the engine issues **read-ahead**: it reads pages it expects to need before the query asks, in large contiguous chunks. Read-ahead works beautifully on a well-ordered B+ tree and poorly on a fragmented one, because "the next page in key order" may be anywhere in the file.

The life of a write:

1. The engine reads the page into the buffer pool (if needed) and latches it exclusively (`PAGELATCH_EX`, a short in-memory lock on the page structure).
2. It generates a **log record** describing the change and puts it in the **log buffer** in memory.
3. It changes the row on the in-memory page and stamps the page with the log record's LSN. The page is now **dirty**: newer in memory than on disk.
4. At commit, the log buffer is flushed to the log file. The session waits on **`WRITELOG`** until the write is durable.
5. Some time later, the dirty page itself is written to the data file by a **checkpoint** or the **lazy writer**.

```mermaid
sequenceDiagram
  participant App as Checkout service
  participant W as Worker thread
  participant BP as Buffer pool
  participant LB as Log buffer
  participant LF as Log file
  participant DF as Data file
  App->>W: INSERT order and lines, then COMMIT
  W->>BP: find leaf page for the new key
  BP->>DF: page not cached, read it
  DF-->>BP: 8 KB page, PAGEIOLATCH wait ends
  W->>LB: append log records with new LSNs
  W->>BP: modify page in memory, mark dirty
  W->>LB: append commit record
  LB->>LF: flush log block, WRITELOG wait
  LF-->>W: durable on disk
  W-->>App: commit succeeded
  Note over BP,DF: later, a checkpoint or the lazy writer writes the dirty page
  BP->>DF: write dirty page, only after its LSN is hardened in the log
```

*The customer's "commit succeeded" depends on the log flush only. The data page reaches disk later, on the engine's schedule.*

The rule in the last line is the **write-ahead logging protocol**: a dirty page may only be written to the data file after every log record up to that page's LSN has been hardened in the log. That guarantees that crash recovery always has the information it needs to redo or undo whatever is on disk.

A page moves through a small set of states, which is worth seeing once:

```mermaid
stateDiagram-v2
  [*] --> Free: buffer on the free list
  Free --> Clean: page read from data file
  Clean --> Dirty: row changed, log record in log buffer
  Dirty --> Dirty: more changes, page LSN advances
  Dirty --> Clean: checkpoint or lazy writer writes page after log is hardened
  Clean --> Free: lazy writer evicts a cold page
  Clean --> [*]
```

*A dirty page can't be thrown away. Under memory pressure, the engine must first write it, which is why heavy write workloads with a small buffer pool feel slow in two places at once.*

Two background processes keep the desk tidy:

- **Checkpoint** writes dirty pages to the data files so that, after a crash, recovery has less log to replay. Since SQL Server 2016, new databases use **indirect checkpoints** with a target recovery time (60 seconds by default), which spreads writes out instead of producing a burst. In Azure SQL Database, checkpoints are managed for you.
- The **lazy writer** keeps a supply of free buffers. When memory is tight, it picks pages that haven't been used recently, writes them if they're dirty, and frees them.

The headline metrics:

- **Page life expectancy (PLE)**: roughly how long, in seconds, a page stays in the buffer pool. A collapsing PLE during a workload means the pool is churning. There's no universal "good" number; trend it against your own baseline.
- **`sys.dm_os_buffer_descriptors`** shows exactly which pages, of which database and index, are in memory and whether they're dirty (`is_modified`). It's expensive on large servers, so query it carefully.

**A worked example: the same order history page, cold and warm.** A shopper opens "My orders" (illustrative timings for remote General Purpose-style storage):

| | Cold (just after a failover) | Warm (ten minutes later) |
|---|---|---|
| Pages needed | 14 | 14 |
| Logical reads | 14 | 14 |
| Physical reads | 11 | 0 |
| Time waiting on `PAGEIOLATCH_SH` | about 30 ms | 0 |
| Query duration | about 40 ms | about 2 ms |

Same query, same plan, same pages, a twentyfold difference. When someone says "the query is slow sometimes", the first question is "slow when the pages were cold, or slow every time?".

Where the analogy breaks: a real desk is cleared by one tidy clerk. The buffer pool is cleared by an algorithm that guesses which pages you'll want again, and a single large scan can make it guess badly for everyone else for a while.

> **Boundary check:** the buffer pool can only help if the working set fits. In Azure SQL Database, memory comes with the compute size you buy, so the only ways to make more of it are to need fewer pages (denser pages, narrower rows, fewer indexes) or to buy more vCores. It also never makes a commit faster: commits wait for the log, not for memory.

**Edge cases and exceptions:**

- **Failovers and scale operations start cold.** A scale-up moves the database to new compute with an empty pool, which is one reason Friday's 20:31 scale-up brought so little immediate relief. Schedule planned scale operations away from peaks, and expect a warm-up.
- **A dirty page can't be evicted until it's written.** A write-heavy workload with a small pool pays twice: once to write the old page out, once to read the new one in.
- **One huge report can push the hot set out.** A 20-minute scan of the whole orders table drags cold pages through memory and evicts checkout's hot pages. Run big reports on a readable replica where your tier offers one.

### Why the random GUID hurt the buffer pool

Now combine pages and the buffer pool with the shape of ShopScale's inserts.

With an **ever-increasing key** (an `identity` or a sequence), every new order goes to the **last leaf page** of the clustered index. That page, the root and one intermediate page are permanently hot. When the last page fills, the engine allocates a fresh page at the end and carries on. The working set for inserts is a handful of pages.

With a **random key** (`NEWID()`), each new order goes to a *random* leaf page. With 775,000 leaf pages, the next insert is almost certainly on a page that isn't in the buffer pool, or that was evicted since its last use. So every insert:

1. needs a physical read of a random leaf page (a `PAGEIOLATCH` wait);
2. dirties that page, so it must be written back later (more data IO);
3. keeps a mostly-irrelevant page in memory, pushing out pages other queries need.

On Friday, the S3 database had a buffer pool of a few gigabytes. The insert working set was "the entire clustered index", and so was the read working set. PLE fell from hours to seconds.

**A worked example: pages touched per second at 900 inserts a second** (illustrative, about 44 rows per page):

| | Ever-increasing key | Random `NEWID()` key |
|---|---|---|
| Distinct leaf pages touched per second | 1 hot last page, plus a fresh page about every 44 inserts (about 20 a second) | Up to 900, almost all different |
| Physical reads caused by inserts | Close to zero | Most of the 900 |
| Mid-page splits | None | Every insert that lands on a full page |
| Insert working set | A handful of pages | The whole index |

> **Boundary check:** if the entire index fits comfortably in memory, the random key's read penalty disappears; that's why it was invisible in testing. The split and log penalty does not disappear. A random key on a small table is a log tax; on a table bigger than memory it's a log tax plus an IO tax.

**Edge cases and exceptions:**

- **"Sequential" GUIDs from the application may not be sequential to SQL Server.** SQL Server sorts `uniqueidentifier` values starting from the *last* six bytes, so a time-ordered UUID version 7 generated in .NET (`Guid.CreateVersion7()`) can still land randomly in a SQL Server index. Check the byte order before you trust it; [Chapter 2](#db-indexing/h-choosing-a-clustered-key) compares the options.
- **`NEWSEQUENTIALID()` is only sequential per machine and boot.** After a restart or failover it can start from a lower value, so you get occasional mid-index inserts rather than none. Better than `NEWID()`, not as good as a `bigint`.

### The transaction log: the ledger

The **transaction log** is a separate file (or files) written **sequentially**. Every change to a page produces one or more **log records**, each with a unique, increasing **log sequence number (LSN)**. A record describes the change precisely enough to **redo** it (reapply after a crash) and, for uncommitted work, to **undo** it (roll it back).

**In plain English:** the log is a diary of every change, written in order, and the database promises never to say "done" until the diary entry is safely on disk. Data pages can catch up later; the diary can't.

Log records are gathered into **log blocks** in memory and written in blocks from 512 bytes up to 60 KB. A commit forces the current block to disk. That's why many tiny transactions are expensive: each commit is a small synchronous write, and the session waits for it. Batching rows into fewer, larger transactions (within reason) uses the log far more efficiently.

Crash recovery has three phases:
**A worked example: the nightly tracking import, two ways** (illustrative, assuming about 2 ms per log flush on remote storage):

| | One row per transaction | 1,000 rows per transaction |
|---|---|---|
| Rows | 1,000,000 | 1,000,000 |
| Commits, each forcing a log flush | 1,000,000 | 1,000 |
| Time spent waiting on `WRITELOG` | about 33 minutes | about 2 seconds |
| Log bytes for the rows themselves | About the same | About the same |

The data written is the same; the number of times the job stops and waits for the disk is a thousand times smaller. SQL Server does group concurrent commits from different sessions into one flush, which is why 900 checkout sessions didn't each wait alone on Friday, but a single-threaded job gets no such help.

> **Boundary check:** batching helps until the transaction gets too big. A huge transaction holds its locks to the end, can trigger lock escalation, and pins the log so it can't be reused until it commits. Aim for batches that commit in well under a second; [Chapter 9](#db-schema-migrations) builds a throttled batch loop.

**Edge cases and exceptions:**

- **Azure SQL Database always uses the full recovery model.** Bulk loads are fully logged there; the minimal logging tricks you may know from SQL Server's simple or bulk-logged models don't apply.
- **Delayed durability trades safety for speed.** It lets a commit return before the log flush, so a crash can lose the last few committed transactions. Never on the ledger or checkout; check the current docs for where it's supported before considering it anywhere else.
- **ADR moves the cost, it doesn't remove it.** Instant rollback relies on a persistent version store, which grows while long transactions run. Watch its size as well as the log.

1. **Analysis**: scan the log from the last checkpoint to find active transactions and dirty pages.
2. **Redo**: reapply logged changes to pages whose on-disk LSN is older than the log record.
3. **Undo**: roll back transactions that hadn't committed.

Azure SQL Database also uses **Accelerated Database Recovery (ADR)**, which keeps row versions in a persistent version store so that undo, and the rollback of a long transaction, become close to instant. ADR is always on in Azure SQL Database; check the current docs for the SQL Server and Managed Instance defaults. [Chapter 4](#db-concurrency) returns to row versions when it covers RCSI and optimized locking.

### Virtual log files: why the log has internal chunks

Physically, the log is one file. Logically, the engine divides it into **virtual log files (VLFs)**. Think of a ring binder with numbered tabbed sections: the clerk writes into the current section, and a section can only be wiped and reused once nobody needs anything written in it. Each time the log file is created or grows, the new space is divided into a number of VLFs, depending on the size of the growth. The log is used as a **ring**: the engine writes into the active VLFs, and when log records are no longer needed (after a checkpoint in the simple recovery model, or after a log backup in the full recovery model, and when no replica, long transaction or replication still needs them), those VLFs become reusable.

```mermaid
flowchart LR
  V1["VLF 1<br/>inactive, reusable"] --> V2["VLF 2<br/>inactive, reusable"]
  V2 --> V3["VLF 3<br/>active, oldest open transaction"]
  V3 --> V4["VLF 4<br/>active"]
  V4 --> V5["VLF 5<br/>active, current write point"]
  V5 --> V6["VLF 6<br/>unused"]
  V6 -.->|"wraps around when VLF 1 is free"| V1
  Hold["Log reuse blocker<br/>long transaction, log backup,<br/>replica or CDC"] -.->|"keeps VLFs active"| V3
```

*If anything pins the oldest active VLF, the ring can't wrap, and the log file must grow. In Azure SQL Database the log is managed, but the same pin shows up as log space pressure.*

Two VLF problems matter in practice:

- **Too many VLFs.** A log grown in thousands of tiny autogrowth increments ends up with thousands of VLFs. Recovery, restore, log backups and replicas all slow down because they process the log VLF by VLF. The fix on SQL Server is to shrink the log at a quiet moment and regrow it in a few large, planned steps. Use `sys.dm_db_log_info` to count them.
- **Too few, too large VLFs.** Less common, but a huge VLF can only be reused once *all* of it is inactive, which can make the log grow more than it should.

The number of VLFs created per growth depends on the growth size and the version. The rule has changed over versions (SQL Server 2022 changed it again for small growths), so check the current docs for the exact formula rather than memorising one.

Why does the log block reuse? `sys.databases.log_reuse_wait_desc` tells you: `LOG_BACKUP`, `ACTIVE_TRANSACTION`, `AVAILABILITY_REPLICA`, `REPLICATION`, `ACTIVE_BACKUP_OR_RESTORE` and others. It's the first column to check when a log is growing unexpectedly.

> **Boundary check:** VLF counts are a SQL Server and Managed Instance concern; in Azure SQL Database the service sizes and grows the log. What you still own everywhere is what *pins* the log: an open transaction pins it on every platform, including Hyperscale.

In **Azure SQL Database** you don't manage log files, VLF counts or log backups; the service does. What you *do* own is the **log generation rate**. Each service tier and size has a log rate limit. If your workload generates log faster than the limit, sessions wait on `LOG_RATE_GOVERNOR`. That's exactly what happened on Friday.

### Page splits: what a random key really costs

A **page split** happens when the engine must insert a row into a leaf page that has no room. For a clustered index, the key decides which page the row must go on, so the engine can't simply use another page. Instead:

**In plain English:** a sorted page that's full can't take one more row, so the engine cuts it in two and moves half its contents to a brand-new page. The new row fits, but a lot of rows moved to make room for it.

**The everyday analogy:** a library shelf in strict alphabetical order. A new book by an author starting with "M" must go between two existing books, and the shelf is full. The librarian fetches an empty shelf, moves half the books onto it, updates the catalogue to say where "N to P" now live, and only then puts the new book in. Where the analogy breaks: the new shelf is usually nowhere near the old one, which is exactly why the index ends up physically out of order.

1. It allocates a new page (possibly a new extent).
2. It moves roughly half of the rows from the full page to the new page.
3. It fixes the linked list: the old page's "next", the new page's "previous" and "next", and the following page's "previous".
4. It inserts a new entry for the new page into the parent page. If the parent is full, the parent splits too, and so on up the tree.
5. It logs all of this. The rows that moved are logged as deletes from the old page and inserts into the new page.

```mermaid
sequenceDiagram
  participant W as Insert of OrderId 7f3a...
  participant P as Leaf page 4112, full
  participant N as New page 98881
  participant Up as Parent page
  participant L as Transaction log
  W->>P: row belongs between two existing keys
  P-->>W: no free space
  W->>N: allocate new page
  W->>L: log allocation
  W->>N: move upper half of rows, about 20 rows
  W->>L: log 20 row moves
  W->>P: fix next pointer, insert new row
  W->>Up: add entry for page 98881
  W->>L: log parent change and pointer fixes
  Note over P,N: both pages now about half full
```

*One logical insert of 180 bytes just generated several kilobytes of log. Multiply by a few hundred random inserts a second.*

**A worked example: the log bill for one split** (illustrative, ignoring per-record headers):

| | Insert onto a page with room | Insert that splits a full page |
|---|---|---|
| New row | 180 bytes | 180 bytes |
| Rows moved | 0 | about 20 rows, about 3,600 bytes |
| Allocation, pointer and parent changes | 0 | a few hundred bytes |
| Log generated | about 0.2 KB | about 4 KB or more |

Roughly twenty times the log for the same business event. At 900 inserts a second, if even a third of them split, that's around 1.2 MB of extra log every second on a tier whose log rate was capped.

There are two kinds of split, and the difference matters:

- **End-of-index splits.** With an ever-increasing key, the insert always goes to the end. When the last page is full, the engine allocates a new page and puts only the new row in it. No rows move. These are sometimes called "good" splits, and the counters lump them together with the bad ones, which confuses people.
- **Mid-page splits.** With a random key, the insert lands in the middle of a full page. Half the rows move. Both pages end up half full. These are the expensive ones.

The long-run result of random inserts is that the index settles into a state where pages are on average somewhere between half and three-quarters full, and **every page is out of physical order** (logical fragmentation near 100%). The effects:

| Effect | Mechanism | What you see |
|---|---|---|
| More log | Each mid-page split logs moved rows | High `avg_log_write_percent`, `LOG_RATE_GOVERNOR`, `WRITELOG` |
| More pages | Pages 50–70% full | Larger index, larger backups, more IO for scans |
| Buffer pool churn | Inserts touch random pages; pages hold air | Low PLE, `PAGEIOLATCH_*` waits |
| Slower scans | Leaf chain out of physical order, read-ahead less effective | Range queries do more physical reads |
| Wider non-clustered indexes | 16-byte key copied into every index | Every index bigger than it needs to be |

There is one thing the random key does well: it **spreads inserts** across the whole index, so there is no single hot last page. With a sequential key and very high concurrency, many sessions all want the last page at once and queue on `PAGELATCH_EX`. SQL Server 2019 introduced `OPTIMIZE_FOR_SEQUENTIAL_KEY` to reduce exactly that. Hold that thought: [Chapter 2](#db-indexing) weighs the options.

> **Watch out!** **Fill factor** is not a fix for random keys, only a delay. Rebuilding `PK_Orders` with `FILLFACTOR = 80` leaves 20% free on each page, so the next few inserts per page don't split. But fill factor is only applied at build or rebuild time, so you are now on a rebuild treadmill, and you have permanently made every page (and every scan, and the buffer pool footprint) 20% bigger. It is a reasonable bandage for a GUID key you can't change yet. It is not a design.

> **Try this yourself:** on a test database, create two tables with identical columns, one clustered on `bigint IDENTITY`, the other on `uniqueidentifier DEFAULT NEWID()`. Insert one million rows into each, one row per transaction, from a simple loop. Compare `avg_page_space_used_in_percent` and `page_count` from `sys.dm_db_index_physical_stats` (with `'DETAILED'`), and compare the log generated, using `sys.dm_tran_database_transactions` or the database's log usage before and after. The scripts section has a starting point.

> **Boundary check:** a sequential key removes *insert* splits, not all splits. Any update that makes a row longer, on a page with no free space, splits that page wherever it is, whatever the key.

**Edge cases and exceptions:**

- **Insert small, update big.** If checkout inserts an order with `ShippingJson` empty and fills it a minute later, the update splits pages in the *middle* of an identity-keyed index. Either insert the row at its final size, or leave free space with a fill factor on that index.
- **Counters lump good and bad splits together.** `leaf_allocation_count` rises on an identity table too. Use the `LOP_DELETE_SPLIT` Extended Events session (script 5) when you need mid-page splits only.
- **The last-page hotspot is the opposite problem.** With hundreds of concurrent inserters on a sequential key, waits move from `PAGEIOLATCH` to `PAGELATCH_EX` on one page. `OPTIMIZE_FOR_SEQUENTIAL_KEY` exists for that, and it's in ShopScale's key change below.

> **Mini-challenge:** two weeks after the key change, Gangadhar sees `PK_Orders` (now clustered on `OrderSeq`, an identity) at 71% page density and climbing fragmentation. Nobody has touched the key. What's splitting the pages?
>
> <details><summary>Answer</summary>
>
> Updates that grow rows. A new order is inserted with a short `Status` and an empty `ShippingJson`, then updated minutes later with a longer status and the shipping details. Those rows were already packed onto a full page, so the growing update splits that page mid-index. Fix it by writing the row at (close to) its final size, by moving the late-arriving wide column into its own table, or by giving the index a fill factor that leaves room for the growth.
>
> </details>

> **Mini-challenge:** which needs more buffer pool memory: 18 million orders at 58% page density, or 22 million orders at 95% density? Assume about 40 rows fit on a full page.
>
> <details><summary>Answer</summary>
>
> The smaller table. 18 million rows at 40 times 0.58, about 23 rows per page, need about 780,000 pages. 22 million rows at 40 times 0.95, 38 rows per page, need about 580,000 pages. Four million more orders, a quarter fewer pages. Density beats row count.
>
> </details>

### Azure SQL deployment models: where the pages and the log actually live

Everything so far applies to every flavour of SQL Server. What changes between Azure SQL flavours is **where the pages and log physically live**, and **which limit you hit first**. That's why "which deployment model?" is a storage-engine question, not a billing question.

**In plain English:** Azure sells the same SQL Server engine in several packages. They differ in where the data files and the log sit (remote disks, local SSDs, or a fleet of page servers), how much you control, and which resource runs out first under load.

**The everyday analogy:** renting a restaurant kitchen. DTU is the set menu: one price, one bundle, and if you run out of one ingredient the whole meal stops. General Purpose is a kitchen whose pantry is across the street (remote storage): roomy, cheaper, a short walk for every ingredient. Business Critical keeps the pantry inside the kitchen, with three identical standby kitchens next door. Hyperscale is a central commissary: the kitchen just cooks, while a separate team stocks, stores and delivers ingredients on demand. Where the analogy breaks: you can switch most of these kitchens in minutes, but you can never go back from the commissary to the set menu.

#### Purchasing models: DTU vs vCore

- **DTU** (database transaction unit) is a blended measure of CPU, memory, data IO and log IO, sold in tiers: **Basic**, **Standard** (S0 to S12) and **Premium** (P1 to P15). You buy one number. When any one resource hits its share of that number, you're throttled, even if the others are idle. On Friday, ShopScale was throttled on log IO with CPU at 70%.
- **vCore** lets you choose compute (number of vCores and hardware generation) and storage separately, and offers three service tiers: **General Purpose**, **Business Critical** and **Hyperscale**. It supports **provisioned** or **serverless** compute, **Azure Hybrid Benefit** (reuse SQL Server licences) and **reservations**. Microsoft Learn marks vCore as the **recommended** model.

A useful rule from the docs: **once you move to Hyperscale, you can't move back to the DTU model.** Moving from Hyperscale back to General Purpose is possible only under limited conditions; check the current docs before you count on it.

#### The vCore service tiers, by where the data lives

**General Purpose.** Compute runs on one node; data and log files live on **remote Azure premium storage**. If the node fails, the service starts the database on another node and attaches the same remote files. It's the balanced, budget-friendly default. Its weaknesses for a checkout workload are the latency of remote storage for log writes and page reads, and failover time while a new node starts.

**Business Critical.** Data and log live on **local SSD** attached to the compute node, and the database runs as an Always On availability group of **four replicas** (one primary and three secondaries) across nodes, with one secondary readable for free. Commits are synchronously replicated to a quorum of secondaries. You get the lowest IO latency and fast failover, at a noticeably higher price per vCore.

**Hyperscale.** Compute and storage are **separated** into independent services:

- **Compute nodes**: the primary, optional **HA replicas** and up to **30 named replicas**, each of which can have up to 4 HA replicas. Compute nodes hold a large local SSD cache of pages but are effectively **stateless**; they can be replaced or added without moving data.
- **Page servers**: each owns a range of data pages, keeps them current by applying log records, and **serves pages on demand** to any compute node that asks.
- The **log service**: receives log records from the primary, hardens them, and **sends them to secondaries and page servers**.
- **Azure Storage**: holds the long-term copy of data files and the log, and enables snapshot-based backups.

```mermaid
flowchart LR
  App["Checkout service"] --> Pri["Azure SQL Database<br/>Hyperscale primary compute"]
  Pri -->|"log records"| LS["Log service"]
  LS -->|"log stream"| HA["HA replica"]
  LS -->|"log stream"| NR["Named replica<br/>reporting"]
  LS -->|"log stream"| PS1["Page server 1<br/>owns a page range"]
  LS -->|"log stream"| PS2["Page server 2<br/>owns a page range"]
  Pri -.->|"GetPage on cache miss"| PS1
  NR -.->|"GetPage on cache miss"| PS2
  PS1 --> Store["Storage Account<br/>data files and snapshots"]
  PS2 --> Store
  LS --> LStore["Storage Account<br/>long-term log"]
```

*In Hyperscale, the "ledger" is a service of its own, and the "warehouse" is split across page servers. The primary's job shrinks to running queries and producing log.*

This architecture changes the storage-engine picture in three ways:

1. **The buffer pool has a second layer.** A cache miss on the primary goes first to its local SSD cache, then to a page server over the network. Page servers also keep their own cache. Point reads of cold pages can be slower than Business Critical's local SSD; hot working sets are similar.
2. **The log is the product.** All durability flows through the log service, so write throughput is governed by the log service's rate, and the log never has to be "managed" in the classic sense. Check the current docs for the log throughput limit of your configuration.
3. **Size and scale stop being coupled.** Adding a reporting replica doesn't copy data; it starts a compute node that reads from the same page servers. Backups are storage snapshots, so their duration hardly depends on size. Scaling compute up or down is fast because no data moves. The maximum database size is very large (sources quote around 100 TB to 128 TB; check the current docs).

**Serverless** compute exists for General Purpose and, since 2024, Hyperscale. You set a minimum and maximum vCores; the service scales within that range and bills per vCore-second used. On General Purpose, the database can **auto-pause** after a period of inactivity and resume on the next connection, which is great for development databases and terrible for a checkout path (the first request after a pause waits for the resume). For Hyperscale serverless, the primary, HA replicas and named replicas each autoscale independently; auto-pause for Hyperscale was "planned" in older posts and isn't confirmed, so check the current docs.

#### Managed Instance and SQL Server on Azure VMs

**Azure SQL Managed Instance (MI)** is a managed **instance**, not a database: it runs in your virtual network and offers near-complete SQL Server compatibility, including SQL Agent, cross-database queries, linked servers, CLR, Database Mail and Service Broker. It's the usual landing zone for lift-and-shift of an on-premises instance with instance-level dependencies. MI has General Purpose and Business Critical tiers; the **next-gen General Purpose** upgrade (storage on Azure Elastic SAN, flexible memory) is GA.

**SQL Server on an Azure VM** is plain SQL Server on IaaS. You get the operating system, every feature, any version (including SQL Server 2025), your own storage layout and your own patching (with help from the SQL IaaS Agent extension). You also own high availability, backups and storage performance tuning. It's the right answer when you need something PaaS won't give you: a third-party agent on the OS, a feature MI lacks, or exact version control.

**A worked example: Friday's 20:03 on each option.** The same 900 random inserts a second, before the key fix (qualitative, not benchmarked):

| Option | What saturates first | Why |
|---|---|---|
| DTU Standard S3 (what happened) | Log rate | The blended DTU share includes a small log rate cap |
| vCore General Purpose | Log write latency, then data IO | Every commit and cold page goes to remote storage |
| vCore Business Critical | Later, but splits still flood the log | Local SSD makes each flush faster; it doesn't make fewer of them |
| vCore Hyperscale | Later again, and scale-up is quick | The log service sets the write ceiling; cold reads go to page servers |

Every row still pays for the random key. The tier decides how long you can hide that.

> **Boundary check:** no tier changes the shape of the writes, and every scale operation ends with a brief connection drop, so the application needs retry logic for transient errors whatever you pick. Limits differ by tier, hardware and region; check the current resource-limit pages before quoting any number in a design review.

**Edge cases and exceptions:**

- **The free readable secondary only helps if you ask for it.** On Business Critical (and Premium), reports must connect with `ApplicationIntent=ReadOnly`; without it they land on the primary like everything else.
- **Serverless auto-pause and connection pools.** Health probes or a pool's keep-alive can stop a General Purpose serverless database from ever pausing, so you pay for a database you thought was asleep. Check what connects before relying on the savings.
- **Hyperscale's reverse path is narrow.** Moving back to General Purpose has conditions and time limits; check the current docs. Treat it as one-way unless you've confirmed otherwise.

> **Mini-challenge:** finance wants to run a 20-minute merchant revenue report every morning against live order data, without hurting checkout. Which deployment feature do you reach for, on which tier?
>
> <details><summary>Answer</summary>
>
> A readable replica. On Hyperscale (ShopScale's choice), add a **named replica** sized for reporting; it reads from the same page servers, so no data is copied and its buffer pool is its own. On Business Critical, the included readable secondary via `ApplicationIntent=ReadOnly` would also work. Running it on the primary would drag cold pages through checkout's buffer pool every morning.
>
> </details>

### The AZ-style decision matrix

Here's the matrix you'd draw in an AZ-305 exam answer or a design review. Prices aren't given because they change; the relative order is what matters.

| Requirement | DTU (Standard or Premium) | vCore General Purpose | vCore Business Critical | vCore Hyperscale | Managed Instance | SQL Server on Azure VM |
|---|---|---|---|---|---|---|
| Choose CPU, memory and storage independently | No, one blended number | Yes | Yes | Yes | Yes | Yes, plus VM and disk choice |
| Lowest commit and page-read latency | Premium tiers are good | Remote storage, higher | **Best**, local SSD | Good for hot data, cold reads go to page servers | Depends on tier | Depends on your disks |
| Very large databases, tens of TB | No | Limited | Limited | **Yes**, very large | Instance storage limits | Yes, you manage it |
| Fast scale up and down | Online, brief drop | Online, brief drop | Online, slower for big DBs | **Fast**, no data moves | Slower, instance operations | VM resize, you manage it |
| Readable replicas for reporting | Premium has one | No | One free readable secondary | **HA and up to 30 named replicas** | Business Critical has one | You build availability groups |
| Instance features: Agent, cross-DB, CLR | No | No | No | No | **Yes** | **Yes** |
| OS access, any version, third-party agents | No | No | No | No | No | **Yes** |
| Scale to zero for idle databases | No | Serverless with auto-pause | No | Serverless, auto-pause unconfirmed | No | Stop the VM |
| Reuse SQL Server licences | No | Azure Hybrid Benefit | Azure Hybrid Benefit | Azure Hybrid Benefit | Azure Hybrid Benefit | Yes |
| Can move back to DTU later | n/a | Yes | Yes | **No** | n/a | n/a |

And here is the same thinking as a decision flow:

```mermaid
flowchart TB
  Start["New or migrating SQL workload"] --> Q1{"Needs OS access, third-party<br/>agents or exact version control?"}
  Q1 -->|"yes"| VM["SQL Server on Azure VM"]
  Q1 -->|"no"| Q2{"Needs instance features:<br/>Agent, cross-database, CLR, linked servers?"}
  Q2 -->|"yes"| MI["Azure SQL Managed Instance"]
  Q2 -->|"no"| Q3{"Large or fast-growing data,<br/>read scale-out or fast scaling?"}
  Q3 -->|"yes"| HS["Azure SQL Database<br/>vCore Hyperscale"]
  Q3 -->|"no"| Q4{"Lowest latency and fast failover<br/>worth a premium?"}
  Q4 -->|"yes"| BC["Azure SQL Database<br/>vCore Business Critical"]
  Q4 -->|"no"| Q5{"Idle for long stretches?"}
  Q5 -->|"yes"| SL["Azure SQL Database<br/>General Purpose serverless"]
  Q5 -->|"no"| GP["Azure SQL Database<br/>General Purpose provisioned"]
```

*DTU doesn't appear as a destination. It's still fine for small, simple, steady databases, but for anything you'll tune, vCore's separate knobs are worth having.*

**A worked example: three ShopScale databases through the flow.**

- **Checkout** answers "no" to OS access and instance features, then "yes" to large, fast-growing data with scaling for sale nights: **Hyperscale**.
- **The merchant-portal test database**, used office hours only, falls through to "idle for long stretches?": **General Purpose serverless**.
- **The on-premises order warehouse** stops at "instance features": it has SQL Agent jobs and cross-database queries. That points at **Managed Instance**, unless you're willing to rehome those dependencies, and that trade is exactly what [Chapter 10](#db-cloud-migrations/h-choosing-the-target-hyperscale-or-managed-instance) weighs.

> **Boundary check:** the flow chooses a *shape*, not a size. It won't tell you vCores, memory or log rate. Size from the waits and resource percentages you've measured, and re-run the flow when the workload changes rather than once per company.

```mermaid
quadrantChart
  title Azure SQL options by control and data scale
  x-axis Less operational control --> More operational control
  y-axis Smaller data --> Larger data
  quadrant-1 Big and hands-on
  quadrant-2 Big and managed
  quadrant-3 Small and managed
  quadrant-4 Small and hands-on
  DTU Standard: [0.1, 0.15]
  GP serverless: [0.18, 0.25]
  GP provisioned: [0.25, 0.4]
  Business Critical: [0.3, 0.5]
  Hyperscale: [0.3, 0.88]
  Managed Instance: [0.62, 0.55]
  SQL Server on VM: [0.9, 0.75]
```

*Hyperscale is the only fully managed option in the top-left: very large data with almost no storage management.*

> 🔗 **Deep dive:** the Azure Infrastructure track covers the parts of this decision that aren't about the storage engine: [Databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first) for failover groups and geo-replication, [Private endpoints and the DNS trap](#az-private-endpoints-dns) for networking, and the [Data](#az-cheatsheet/h-data) section of the AZ-305 cheat sheet for the wider service map. For Entra-only logins and managed identity to Azure SQL, see [Azure SQL: contained users for each identity](#sec-managed-identity/h-2-azure-sql-contained-users-for-each-identity).

### What ShopScale decided

You present the decision on Monday of week 2, as a short decision record:

- **Now (week 2):** fix the key first, because no tier makes random inserts cheap. Add a `bigint` identity clustered key and keep the GUID as a non-clustered unique public reference (the migration is a [Chapter 9](#db-schema-migrations)-style expand and contract; this week, a maintenance-window rebuild is acceptable because `dbo.Orders` is still only 18 million rows).
- **Then (week 2):** move the checkout database from DTU S3 to **vCore Hyperscale, provisioned compute, 8 vCores** (illustrative), with one HA replica. Reasons: log throughput governed by the log service rather than a DTU share, fast compute scaling for sale nights, named replicas for reporting later, and storage that won't need re-platforming at 50 billion rows.
- **Accepted trade-off:** no return to DTU. Cold-page reads cost a page-server round trip, so the working set must fit in the compute node's memory and SSD cache.
- **Rejected:** Business Critical (lowest latency, but scaling and size limits would bring the same decision back within a year); Managed Instance (no instance-level features needed for checkout); SQL Server on a VM (no reason to own patching and HA). The **legacy on-premises SQL Server order warehouse** stays where it is for now. Moving it to Hyperscale is [Chapter 10](#db-cloud-migrations)'s problem.

Narendra asks his question again. You give him a relative answer: the Hyperscale configuration costs several times the S3 per month, about the same as the S7 they emergency-scaled to, and far less than one more failed flash sale. He writes "illustrative" next to every number, which you appreciate.

```mermaid
gantt
  title ShopScale checkout database, weeks 1 to 4
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section Emergency
  Flash sale on S3, scale to S7         :done, e1, 2026-01-02, 1d
  section Key fix
  Add bigint clustered key, GUID as unique NC :k1, 2026-01-05, 3d
  Rebuild OrderLines the same way      :k2, after k1, 2d
  section Platform
  Move from DTU S7 to vCore Hyperscale :p1, after k2, 1d
  Baseline Query Store and waits       :p2, after p1, 5d
  section Verify
  Load test at 1,500 orders per second :v1, after p2, 2d
  Next flash sale                      :milestone, v2, after v1, 0d
```

*Dates are placeholders on a relative calendar: the order matters, not the days. Fix the shape of the writes first, then change the platform, then prove it under load.*

## Boundaries, trade-offs and anti-patterns

### When to use it

Knowing the storage engine pays off whenever a symptom is about **IO, memory or the log** rather than about one query's plan:

- **Write-heavy tables.** Orders, ledger entries, events and audit logs. The clustering key decides whether inserts are sequential appends or random writes, and that decision is very hard to change later.
- **Log-bound workloads.** Any time `WRITELOG`, `LOG_RATE_GOVERNOR` or high `avg_log_write_percent` shows up, think about log volume per transaction: splits, wide rows, too many indexes, row-by-row commits.
- **Memory-bound workloads.** Falling page life expectancy and `PAGEIOLATCH_*` waits mean the working set doesn't fit. Page density, row width and key choice are often cheaper fixes than more memory.
- **Platform choices.** DTU vs vCore and General Purpose vs Business Critical vs Hyperscale are storage-architecture choices. Make them knowing where pages and log records live.

### When NOT to use it

- **Don't start with internals when a single query is slow.** If one report takes 30 seconds, read its execution plan first ([Chapter 3](#db-execution-plans)). Page-level analysis is for system-wide symptoms.
- **Don't tune pages you can't see in Azure SQL Database.** You can't place files, size the log, or set VLF counts there. Spend that energy on log generation rate, row width, key design and index count.
- **Don't treat fragmentation as the goal.** On modern storage, a fragmented index that is fully dense and fits in memory is usually fine. Low **page density** is the expensive part. Rebuilding every index every night "because fragmentation" burns log, IO and maintenance windows for little gain.
- **Don't pick Hyperscale for a small, steady database** just because it sounds modern. General Purpose is cheaper and simpler when you don't need its scale, replicas or fast scaling.

### Hard boundaries and costs

| Boundary | Value or behaviour | Why it bites |
|---|---|---|
| Page size | 8 KB, 96-byte header, 8,060 bytes max in-row | Wide rows mean fewer rows per page and more IO |
| Extent | 8 pages, 64 KB | Unit of allocation, and of many read-ahead decisions |
| Clustering key | Copied into every non-clustered index | A wide or random key inflates every index |
| Commit | Waits for the log flush, not the data page | Many tiny transactions are log-latency bound |
| Log reuse | Blocked by open transactions, backups, replicas, CDC | One forgotten transaction can fill the log |
| DTU | One blended limit; the first resource to saturate throttles you | You pay for CPU you can't use when log IO is the limit |
| Hyperscale | No return to DTU; reverse migration to General Purpose is limited | A one-way door for most teams |
| Hyperscale cold reads | Go to page servers over the network | The working set must fit in compute memory and local cache |
| GP serverless auto-pause | First connection after pause waits for resume | Never put it on a latency-sensitive path |
| Managed Instance | Instance-scoped, in your VNet | Slower management operations than a single database |
| SQL Server on a VM | You own patching, HA, backups, storage layout | Control comes with an operations bill |

> **Watch out!** "Shrink the database to reclaim space" after a big delete is a classic anti-pattern on SQL Server. `DBCC SHRINKFILE` moves pages from the end of the file into gaps, which **fragments every index it touches** and generates a lot of log. If you must shrink, do it once, deliberately, and rebuild afterwards. In Azure SQL Database, consider whether the space even costs enough to matter.

> **Mini-challenge:** a team proposes a nightly job that rebuilds every index over 30% fragmentation on the checkout database. Their indexes are 97% dense and fit in memory. Approve it or not?
>
> <details><summary>Answer</summary>
>
> Not as written. A dense index that fits in memory barely suffers from logical fragmentation: reads come from the buffer pool, not from disk in key order. A nightly rebuild of everything burns log rate, IO and the maintenance window for almost nothing. Track page density instead, and rebuild only the indexes whose density has dropped (or whose scans you've measured getting slower).
>
> </details>

## Cross-engine comparison

The same order, stored three ways.

| Concept | Azure SQL / SQL Server | PostgreSQL (Azure Database for PostgreSQL flexible server) | Azure Cosmos DB for NoSQL |
|---|---|---|---|
| Unit of storage | 8 KB page, 64 KB extent | 8 KB page (block) in 1 GB segment files | JSON item, up to 2 MB (check the current limits page) |
| Table layout | Heap, or clustered B+ tree sorted by key | **Always a heap**; indexes are separate | Items grouped by **logical partition** (partition key value) |
| Row address | RID (file, page, slot) or clustering key | **ctid** (block, line pointer) | Partition key plus `id` |
| Large values | Row-overflow and LOB pages | **TOAST**: values over about 2 KB are compressed or moved out of line | Whole item stored together |
| Memory cache | Buffer pool | `shared_buffers` plus the OS page cache | Managed by the service per replica |
| Journal | Transaction log, VLFs, LSNs | **WAL** in 16 MB segments by default, LSNs | Replicated write log per partition, managed |
| What pins the journal | `log_reuse_wait_desc`: transactions, backups, replicas | Replication slots, long transactions, `wal_keep_size`, archiving | Not exposed |
| Updates | In place where the row fits | **New row version** written; old one cleaned by VACUUM | Whole item replaced, new version |
| Sequential keys | `identity`, sequences, sequential GUIDs | `bigint` identity, `uuidv7()` in PostgreSQL 18 | Not relevant: distribution is by partition key hash |
| Unit of scale | One database or replica set | One server, or an elastic cluster (Citus) | **Physical partitions**: up to 50 GB and 10,000 RU/s each |

### PostgreSQL: heaps, tuples and WAL

**In plain English:** PostgreSQL uses the same-sized boxes as SQL Server, packs them differently, and never edits a row in place: a change writes a new copy.

PostgreSQL's page is also **8 KB** by default, with a 24-byte page header, an array of **line pointers** growing down from the top, and tuples growing up from the bottom. Each tuple carries a **23-byte header** with the MVCC fields (`xmin`, `xmax` and friends) that decide which transactions can see it. A tuple's physical address is its **ctid**: block number and line pointer number.

The big difference from SQL Server: **every table is a heap**. There's no clustered index. Every index, including the primary key, is a separate structure whose entries point to ctids. The `CLUSTER` command physically reorders a table once, but it isn't maintained as rows change; PostgreSQL 19 adds `REPACK`, including a `CONCURRENTLY` option, for rewriting tables with less disruption.

The second difference: an `UPDATE` doesn't change a row in place. It writes a **new tuple version** and marks the old one as dead for future transactions. If no indexed column changed and there's room on the same page, PostgreSQL can do a **HOT** (heap-only tuple) update that avoids touching any index. That's why a lower `fillfactor` on frequently updated PostgreSQL tables is a real design tool, not a bandage. Dead tuples are cleaned up by **VACUUM**, which is [Chapter 5](#db-postgres-mvcc)'s whole story.

The journal is the **WAL** in `pg_wal`, written in segments (16 MB by default). `shared_buffers` is PostgreSQL's own cache, and the OS page cache sits underneath it, so a page can be cached twice. The **checkpointer** and **background writer** play the roles of SQL Server's checkpoint and lazy writer. With `full_page_writes` on, the first change to a page after each checkpoint writes the **whole page** to WAL, to protect against torn pages. That's why random-key inserts are just as bad for WAL volume in PostgreSQL: each newly touched page costs a full 8 KB image in the log.

Two PostgreSQL 18 changes matter here: the new **asynchronous IO** subsystem (`io_method` = `worker` by default; `io_uring` can't be configured on flexible server for version 18), and the built-in **`uuidv7()`** function, which generates time-ordered UUIDs that sort sequentially in PostgreSQL's byte-wise `uuid` ordering. `initdb` now enables **data checksums** by default too.

**The everyday analogy:** a bank passbook. A clerk never rubs out a line; a change is a new line, and the old one is crossed through. Reading is easy because the history is all there; the book just fills up faster, and someone has to tidy it (VACUUM).

**A worked example: one ledger update, two outcomes.** Kamala's payout job sets `status = 'SETTLED'` on one `ledger.entries` row:

| | HOT update possible | HOT update not possible |
|---|---|---|
| Condition | `status` isn't indexed, and the page has free space | `status` is indexed, or the page is full |
| New tuple goes to | The same page | Any page with room |
| Index entries written | None | One per index on the table |
| WAL | The new tuple, plus a full 8 KB page image if it's the first change since the last checkpoint | The same, plus every index change |

> **Boundary check:** HOT only helps updates that change no indexed column and fit on the same page. Inserts get nothing from it, and a table whose every update touches an indexed column pays full index maintenance on every change.

**Edge cases and exceptions:**

- **WAL spikes just after each checkpoint.** With `full_page_writes` on, the first touch of each page writes an 8 KB image. A random-key workload touching many pages right after a checkpoint produces a burst of WAL; spacing checkpoints further apart trades that against longer crash recovery.
- **`gen_random_uuid()` keys hurt here too.** They scatter inserts across the primary key index just as `NEWID()` does in SQL Server. Prefer `bigint` identity or `uuidv7()`.

### Cosmos DB: no pages to tune

Cosmos DB hides the page level entirely. You store JSON **items** in a **container**. Each item's **partition key** value decides its **logical partition**. The service packs logical partitions into **physical partitions**, each a replica set (four replicas within a region) with its own storage engine instance and its own share of the provisioned throughput. Microsoft's published research describes that engine as write-optimised and log-structured, indexing every property of every item automatically by default.

The limits that matter: a **logical partition holds up to 20 GB** and effectively gets **up to 10,000 RU/s**; a **physical partition holds up to 50 GB** and serves **up to 10,000 RU/s**. Every read and write is priced in **request units** (RU), which bundle CPU, IO and memory into one currency, rather like DTU but per operation.

**The everyday analogy:** a post office sorting office. Each letter's postcode (the partition key) decides which pigeonhole it goes in, and each sorter (a physical partition) handles a set of pigeonholes. You never see the shelves; you only see how fast your letters move, and you pay per letter.

**A worked example: a cart read, two ways.** A point read of a 1 KB cart by `id` and full partition key is the cheapest operation Cosmos DB has, priced at about 1 RU. The same cart found by a query on `userId` alone, with no partition key, has to ask every physical partition, and its charge grows with the number of partitions. Same item, same bytes; very different bill. [Chapter 7](#db-cosmos-partitioning/h-point-reads-queries-and-writes-the-price-list-you-must-memorise) has the full price list.

> **Boundary check:** "no pages to tune" doesn't mean "no physics". The 20 GB logical partition limit is hard: when one partition key value reaches it, writes for that value fail. Item size is capped too (check the current limits page), so an ever-growing cart or order document eventually hits a wall.

**Edge cases and exceptions:**

- **One huge tenant fills one logical partition.** A `/merchantId` key puts merchant 40017's entire history in one 20 GB box. Hierarchical partition keys lift that by splitting on a second level; see [hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys).
- **Indexing everything makes writes dearer.** Every indexed property adds to each write's RU charge; the default "index everything" policy is convenient, not free.

The storage lesson carries over: there's no clustering key to get wrong, but the **partition key** plays a similar role. Choose one that concentrates writes and you get a hot partition, the Cosmos DB version of the last-page hotspot. Choose one that scatters a single user's data everywhere and every query fans out. [Chapter 7](#db-cosmos-partitioning) is about that choice.

```mermaid
flowchart LR
  subgraph pgs["PostgreSQL"]
    PI["B-tree index<br/>key to ctid"] --> PH["Heap pages<br/>tuple versions, no order"]
    PH --> PT["TOAST table<br/>values over about 2 KB"]
    PH -.->|"changes logged first"| PW["WAL segments<br/>16 MB each"]
  end
  subgraph cos["Cosmos DB"]
    CI["Item with partition key<br/>tenantId, userId"] --> LP["Logical partition<br/>up to 20 GB"]
    LP --> PP["Physical partition<br/>up to 50 GB, 10,000 RU/s"]
    PP --> RS["Replica set<br/>four replicas in a region"]
  end
```

*PostgreSQL keeps the data and its indexes apart and versions rows; Cosmos DB keeps items whole and distributes them by key. Neither has SQL Server's "the table is the index" idea.*

> **Mini-challenge:** the same random-key mistake (a random UUID as the key, 900 inserts a second) on each engine. Where does it hurt, and how?
>
> <details><summary>Answer</summary>
>
> **SQL Server:** mid-page splits in the clustered index, log floods, a buffer pool of half-empty pages. **PostgreSQL:** the heap itself just appends, but the primary key B-tree takes random inserts and splits, and each newly touched index page costs a full-page image in WAL after a checkpoint. **Cosmos DB:** almost nowhere. A random `id` is fine; distribution comes from the partition key, and a well-spread partition key *wants* to be high-cardinality. The equivalent mistake there is a bad partition key, not a random `id`.
>
> </details>

> 🔗 **Deep dive:** how logical and physical partitions behave under load is introduced in [Azure Cosmos DB: logical and physical partitions](#sd-replication-sharding/h-azure-cosmos-db-logical-and-physical-partitions), and the general choice of engine for each data shape in [Which Azure service for which model](#sd-storage-engines/h-which-azure-service-for-which-model).

## Scripts and Azure tuning

### 1. Resource pressure in Azure SQL Database

The first query in any incident: which resource is saturated, in 15-second slices for the last hour.

```sql
-- Last hour, 15-second granularity
SELECT end_time,
       avg_cpu_percent,
       avg_data_io_percent,
       avg_log_write_percent,
       avg_memory_usage_percent,
       max_worker_percent,
       max_session_percent
FROM   sys.dm_db_resource_stats
WHERE  end_time > DATEADD(MINUTE, -60, SYSUTCDATETIME())
ORDER BY end_time DESC;

-- Last 14 days, 5-minute granularity (run in the logical server's master database)
SELECT start_time, end_time, database_name,
       avg_cpu_percent, avg_data_io_percent, avg_log_write_percent
FROM   sys.resource_stats
WHERE  database_name = N'shopscale-orders'
  AND  start_time > DATEADD(DAY, -14, SYSUTCDATETIME())
ORDER BY start_time DESC;
```

### 2. Page density and fragmentation

```sql
SELECT OBJECT_SCHEMA_NAME(ips.object_id) + N'.' + OBJECT_NAME(ips.object_id) AS table_name,
       i.name                                AS index_name,
       ips.index_type_desc,
       ips.index_level,
       ips.page_count,
       ips.avg_page_space_used_in_percent    AS page_density_pct,
       ips.avg_fragmentation_in_percent      AS logical_frag_pct,
       ips.forwarded_record_count            -- heaps only
FROM   sys.dm_db_index_physical_stats(DB_ID(), OBJECT_ID(N'dbo.Orders'), NULL, NULL, 'SAMPLED') AS ips
JOIN   sys.indexes AS i
  ON   i.object_id = ips.object_id AND i.index_id = ips.index_id
WHERE  ips.index_level = 0
ORDER BY ips.page_count DESC;
```

`'SAMPLED'` is a good default on big tables; `'DETAILED'` reads every page and every level, so keep it for test databases or quiet windows.

### 3. What's in the buffer pool, by index

```sql
SELECT OBJECT_SCHEMA_NAME(p.object_id) + N'.' + OBJECT_NAME(p.object_id) AS table_name,
       i.name                                       AS index_name,
       COUNT_BIG(*)                                 AS cached_pages,
       COUNT_BIG(*) * 8 / 1024                      AS cached_mb,
       SUM(CASE WHEN bd.is_modified = 1 THEN 1 ELSE 0 END) AS dirty_pages,
       AVG(CAST(bd.free_space_in_bytes AS bigint))  AS avg_free_bytes_per_page
FROM   sys.dm_os_buffer_descriptors AS bd
JOIN   sys.allocation_units AS au ON au.allocation_unit_id = bd.allocation_unit_id
JOIN   sys.partitions       AS p  ON (au.type IN (1, 3) AND au.container_id = p.hobt_id)
                                  OR (au.type = 2      AND au.container_id = p.partition_id)
JOIN   sys.indexes          AS i  ON i.object_id = p.object_id AND i.index_id = p.index_id
WHERE  bd.database_id = DB_ID()
GROUP BY p.object_id, i.name
ORDER BY cached_pages DESC;
```

`avg_free_bytes_per_page` makes Gangadhar's point visible: on a random-key index you'll see thousands of bytes of air in every cached page.

### 4. Looking inside one page

`DBCC PAGE` isn't available in Azure SQL Database. `sys.dm_db_page_info` (SQL Server 2019 and later, and Azure SQL) returns a page's header in a safe, documented way.

```sql
-- Find the first leaf page of the clustered index, then read its header
SELECT TOP (1) pa.allocated_page_file_id, pa.allocated_page_page_id
FROM   sys.dm_db_database_page_allocations(DB_ID(), OBJECT_ID(N'dbo.Orders'), 1, NULL, 'DETAILED') AS pa
WHERE  pa.page_type_desc = N'DATA_PAGE' AND pa.page_level = 0;

SELECT page_type_desc, slot_count, free_bytes, prev_page_page_id, next_page_page_id, page_lsn
FROM   sys.dm_db_page_info(DB_ID(), 1, 4112, 'DETAILED');   -- file 1, page 4112 from above
```

### 5. Catching page splits

Mid-page splits show up in the log as `LOP_DELETE_SPLIT` records. An Extended Events session on the `transaction_log` event, filtered to that operation, counts them per index without a big overhead. Shape only: event field names vary by version, so check the current docs.

```sql
CREATE EVENT SESSION [MidPageSplits] ON DATABASE        -- ON SERVER for SQL Server
ADD EVENT sqlserver.transaction_log
(
    WHERE operation = 11          -- LOP_DELETE_SPLIT; check the map value with sys.dm_xe_map_values
      AND database_id = 5         -- your database_id on SQL Server
)
ADD TARGET package0.histogram
(
    SET filtering_event_name = N'sqlserver.transaction_log',
        source_type = 0,          -- event column
        source = N'alloc_unit_id'
);
ALTER EVENT SESSION [MidPageSplits] ON DATABASE STATE = START;
```

A cheaper, coarser signal is `leaf_allocation_count` in `sys.dm_db_index_operational_stats`, which counts leaf page allocations (end-of-index and mid-page splits together).

### 6. The random-vs-sequential experiment

```sql
CREATE TABLE dbo.KeyTest_Guid  (Id uniqueidentifier NOT NULL DEFAULT NEWID() PRIMARY KEY CLUSTERED,
                                Payload char(150) NOT NULL DEFAULT 'x');
CREATE TABLE dbo.KeyTest_Ident (Id bigint IDENTITY(1,1) NOT NULL PRIMARY KEY CLUSTERED,
                                Payload char(150) NOT NULL DEFAULT 'x');

DECLARE @i int = 0;
WHILE @i < 200000
BEGIN
    INSERT dbo.KeyTest_Guid  DEFAULT VALUES;   -- one row per transaction, like checkout
    INSERT dbo.KeyTest_Ident DEFAULT VALUES;
    SET @i += 1;
END;

SELECT OBJECT_NAME(object_id) AS table_name, page_count,
       avg_page_space_used_in_percent, avg_fragmentation_in_percent
FROM   sys.dm_db_index_physical_stats(DB_ID(), NULL, NULL, NULL, 'DETAILED')
WHERE  object_id IN (OBJECT_ID(N'dbo.KeyTest_Guid'), OBJECT_ID(N'dbo.KeyTest_Ident'))
  AND  index_level = 0;
```

Expect the GUID table to need noticeably more pages at lower density, and to have generated more log. Measure the log with `sys.dm_db_log_space_usage` before and after each run, one table at a time.

### 7. Log health: usage, VLFs and what blocks reuse

```sql
-- How much log is in use (works in Azure SQL Database too)
SELECT total_log_size_in_bytes / 1048576.0 AS log_mb,
       used_log_space_in_bytes / 1048576.0 AS used_mb,
       used_log_space_in_percent
FROM   sys.dm_db_log_space_usage;

-- VLF count and active VLFs (SQL Server, Managed Instance)
SELECT COUNT(*)                                      AS vlf_count,
       SUM(CASE WHEN vlf_active = 1 THEN 1 ELSE 0 END) AS active_vlfs,
       MIN(vlf_size_mb)                              AS min_vlf_mb,
       MAX(vlf_size_mb)                              AS max_vlf_mb
FROM   sys.dm_db_log_info(DB_ID());

-- Why can't the log be reused?
SELECT name, recovery_model_desc, log_reuse_wait_desc
FROM   sys.databases
WHERE  name = DB_NAME();

-- The oldest open transaction, the usual culprit
SELECT TOP (5) at.transaction_id, at.name, at.transaction_begin_time,
       s.session_id, s.host_name, s.program_name
FROM   sys.dm_tran_active_transactions AS at
JOIN   sys.dm_tran_session_transactions AS st ON st.transaction_id = at.transaction_id
JOIN   sys.dm_exec_sessions AS s ON s.session_id = st.session_id
ORDER BY at.transaction_begin_time;
```

### 8. ShopScale's key change

The week-2 change for `dbo.Orders` (the same pattern applies to `dbo.OrderLines`). At 18 million rows, ShopScale did it in a maintenance window. At billions of rows you'd use the online expand-and-contract approach in [Chapter 9](#db-schema-migrations).

```sql
-- 1. New narrow, ever-increasing surrogate key
ALTER TABLE dbo.Orders ADD OrderSeq bigint IDENTITY(1,1) NOT NULL;

-- 2. Drop the random clustered primary key (foreign keys referencing it must be dropped first)
ALTER TABLE dbo.Orders DROP CONSTRAINT PK_Orders;

-- 3. Cluster on the new key
ALTER TABLE dbo.Orders
    ADD CONSTRAINT PK_Orders PRIMARY KEY CLUSTERED (OrderSeq)
    WITH (ONLINE = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = ON);

-- 4. Keep the GUID as the public, external reference
CREATE UNIQUE NONCLUSTERED INDEX UX_Orders_OrderId
    ON dbo.Orders (OrderId)
    WITH (ONLINE = ON, FILLFACTOR = 90);
```

`ONLINE = ON` for index operations is available in Azure SQL Database and Enterprise edition of SQL Server. `OPTIMIZE_FOR_SEQUENTIAL_KEY` protects the new last-page hotspot from latch convoys on sale nights.

### 9. Moving tiers with az CLI, and watching the log in KQL

```bash
# Emergency scale within DTU (online, ends with a brief connection drop)
az sql db update --resource-group rg-shopscale-data --server sql-shopscale-prod \
  --name shopscale-orders --service-objective S7

# Move to vCore Hyperscale, 8 vCores, one HA replica (shape only: check the current
# service objective names and hardware options for your region)
az sql db update --resource-group rg-shopscale-data --server sql-shopscale-prod \
  --name shopscale-orders --edition Hyperscale --family Gen5 --capacity 8 \
  --ha-replicas 1
```

With the database's diagnostic setting sending metrics to Log Analytics, this KQL shows log pressure alongside CPU (metric names are shape only; check the current docs):

```kusto
AzureMetrics
| where ResourceProvider == "MICROSOFT.SQL"
| where Resource =~ "SHOPSCALE-ORDERS"
| where MetricName in ("log_write_percent", "cpu_percent", "physical_data_read_percent")
| summarize avg(Average), max(Maximum) by MetricName, bin(TimeGenerated, 1m)
| render timechart
```

### 10. The PostgreSQL and Cosmos DB equivalents

```sql
-- PostgreSQL: how many buffers did this query touch, and from where?
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM ledger.entries WHERE entry_id = 918273645;
-- "shared hit" = found in shared_buffers, "read" = fetched from the OS or disk

-- PostgreSQL: what's in shared_buffers (pg_buffercache extension; check it's allow-listed on flexible server)
SELECT c.relname, count(*) AS buffers, sum(CASE WHEN b.isdirty THEN 1 ELSE 0 END) AS dirty
FROM   pg_buffercache b
JOIN   pg_class c ON b.relfilenode = pg_relation_filenode(c.oid)
                 AND b.reldatabase IN (0, (SELECT oid FROM pg_database WHERE datname = current_database()))
GROUP  BY c.relname
ORDER  BY buffers DESC
LIMIT  10;

-- PostgreSQL: WAL generated by checkpoints and full-page images (PostgreSQL 14 and later)
SELECT wal_records, wal_fpi, pg_size_pretty(wal_bytes) AS wal_bytes FROM pg_stat_wal;
```

```csharp
// Cosmos DB: every response tells you what it cost, which is the closest thing to "page reads"
ItemResponse<CartItem> response = await carts.ReadItemAsync<CartItem>(
    id: cartId,
    partitionKey: new PartitionKeyBuilder().Add(tenantId).Add(userId).Build());

logger.LogInformation("Cart read cost {RequestCharge} RU, diagnostics {Diagnostics}",
    response.RequestCharge, response.Diagnostics.GetClientElapsedTime());
```

### Production checklist

- [ ] Every large write-heavy table has a **narrow, ever-increasing clustering key**, or a documented reason for something else.
- [ ] GUIDs used as public identifiers sit in a **non-clustered unique index**, not the clustered key.
- [ ] `OPTIMIZE_FOR_SEQUENTIAL_KEY` is on for indexes with high-concurrency inserts at the end.
- [ ] Page density for the top 20 indexes is tracked weekly; anything under about 70% has an owner and a plan.
- [ ] Transactions commit in sensible batches; no row-by-row commits in bulk jobs.
- [ ] Alerts exist on `avg_log_write_percent`, `avg_data_io_percent` and `avg_cpu_percent` above 80% for 5 minutes.
- [ ] `log_reuse_wait_desc` and the oldest open transaction are on the on-call runbook.
- [ ] On SQL Server and MI, VLF counts are checked after any big log growth; the log is pre-sized.
- [ ] The deployment model decision is written down: tier, compute size, why, and what would make you change it.
- [ ] Serverless auto-pause is never enabled on a latency-sensitive database.
- [ ] Hyperscale moves are treated as one-way doors and approved as such.
- [ ] Load tests run at 1.5 times the expected peak before every planned sale.

## War stories

> **War story:** *The log that wouldn't shrink.* A team's SQL Server log grew to 400 GB over a weekend and filled the disk. Shrinking did nothing. `log_reuse_wait_desc` said `ACTIVE_TRANSACTION`: a developer had opened a transaction in a query window on Friday afternoon to "test an update", and gone home. Every VLF since then was pinned. **Lesson:** check `log_reuse_wait_desc` before you touch the log, and alert on transactions older than a few minutes. The person who left the window open didn't cause the outage; the absence of that alert did.

> **War story:** *Twelve thousand VLFs.* An on-premises order database had its log set to grow by 1 MB at a time, the default from an old template. After years of growth it had over 12,000 VLFs. A routine failover took 40 minutes because recovery processed the log VLF by VLF. Resizing the log in a few large growths at a quiet moment brought recovery back to seconds. **Lesson:** pre-size logs and use large, fixed growth increments. This is one of the legacy warehouse checks on ShopScale's [Chapter 10](#db-cloud-migrations) migration list.

## Interview corner

**Q1. What happens, at the storage level, between `INSERT` and "commit succeeded" in SQL Server?**

The engine finds the right leaf page for the key, reading it into the buffer pool if necessary. It writes log records for the change into the in-memory log buffer, changes the page in memory and marks it dirty, then on commit flushes the log buffer to the log file and waits for that write (`WRITELOG`). Only then does the client hear "committed". The dirty data page is written later by a checkpoint or the lazy writer, and the write-ahead rule guarantees it can't reach disk before its log records do. More in [Tier 1](#db-interview-tier1).

**Q2. Why is a random GUID a poor clustered key for a high-insert table?**

Each insert lands on a random leaf page, so it needs a random read, dirties a random page and often causes a mid-page split that moves half the rows and logs all of it. The index settles at 50–70% page density and near-total logical fragmentation, so the buffer pool fills with half-empty, randomly chosen pages, and the 16-byte key is copied into every non-clustered index. A narrow ever-increasing key avoids all of that at the cost of a possible last-page hotspot, which `OPTIMIZE_FOR_SEQUENTIAL_KEY` mitigates. [Chapter 2](#db-indexing) compares sequential GUIDs and ULIDs.

**Q3. Business Critical or Hyperscale for a growing OLTP database?**

Business Critical puts data and log on local SSD under a four-replica availability group: the lowest IO latency, fast failover and a free readable secondary, but scaling and maximum size are bounded by the node. Hyperscale separates compute from page servers and a log service: very large databases, fast scaling because no data moves, snapshot backups and up to 30 named replicas, at the cost of network round trips for cold pages and a one-way door away from DTU. I'd choose Business Critical for a latency-critical database with a known ceiling, and Hyperscale when growth or read scale-out is the dominant need. [Tier 3](#db-interview-tier3) has the full scenario.

**Q4. A database's log keeps growing. Where do you start?**

`sys.databases.log_reuse_wait_desc`. It tells you what's pinning the oldest active VLF: a missing log backup, an open transaction, a lagging replica, replication or CDC. Then find the oldest open transaction with `sys.dm_tran_active_transactions`. Only after removing the blocker does shrinking the log make sense, and then you regrow it in large, planned increments to keep the VLF count sane. See [Tier 2](#db-interview-tier2).

## Check your understanding

**1. A session waits on `WRITELOG`. Is it waiting for its data page to reach disk?**

<details><summary>Answer</summary>

No. It's waiting for its log records to be hardened. The data page is written later by a checkpoint or the lazy writer; commit latency is log latency.

</details>

**2. What happens if you rebuild `PK_Orders` with `FILLFACTOR = 80` but keep the `NEWID()` key?**

<details><summary>Answer</summary>

Splits pause for a while, because each page has 20% free. The next inserts fill that space, splits resume, and you're on a rebuild treadmill with every page, scan and buffer-pool footprint permanently bigger. A bandage, not a fix.

</details>

**3. Why does a 16-byte clustering key make every non-clustered index bigger?**

<details><summary>Answer</summary>

Because each non-clustered index row stores the clustering key as its pointer back to the row. A `uniqueidentifier` adds 16 bytes per index row where a `bigint` adds 8 and an `int` adds 4.

</details>

**4. The log on a SQL Server keeps growing and `log_reuse_wait_desc` says `ACTIVE_TRANSACTION`. Do you shrink the log first?**

<details><summary>Answer</summary>

No. Find and end the oldest open transaction first; until it's gone, every VLF after it is pinned and shrinking does nothing. Then, if needed, shrink once and regrow in large planned steps.

</details>

**5. Checkout is latency-critical with a known size ceiling; the events store is growing without limit and needs reporting replicas. Which tiers?**

<details><summary>Answer</summary>

Business Critical for the first (local SSD, fast failover, a free readable secondary). Hyperscale for the second (page servers, fast scaling, named replicas), accepting the one-way door from DTU and cold reads from page servers.

</details>

**6. PLE collapses and `PAGEIOLATCH_SH` dominates, but CPU is at 40%. What's the cheapest first fix to look for?**

<details><summary>Answer</summary>

Fewer pages: denser pages, narrower rows, a better clustering key, or dropping unused indexes. The working set doesn't fit in memory; shrinking it is usually cheaper than buying more vCores, though buying more memory is a valid stopgap.

</details>

## Key takeaways

1. **Everything is a page.** 8 KB pages in 64 KB extents. Rows per page is a performance number.
2. **The table is either a heap or a B+ tree.** A clustered index *is* the table, and its key is copied into every other index.
3. **The buffer pool is the desk, the log is the ledger.** Commits wait for the log; data pages are written later. Dirty pages must be written before they can be evicted.
4. **Random keys cost three times:** page splits that flood the log, half-empty pages that waste memory, and wide keys in every index.
5. **Read the waits before you scale.** `LOG_RATE_GOVERNOR` and `WRITELOG` mean log, `PAGEIOLATCH` means memory and IO. DTU hides which one you're short of.
6. **Deployment model is a storage decision.** General Purpose uses remote storage, Business Critical local SSD and replicas, Hyperscale page servers and a log service. vCore is recommended, and Hyperscale is a one-way door from DTU.
7. **PostgreSQL and Cosmos DB solve the same problem differently:** heaps plus versioned tuples and WAL, or JSON items in partitions priced in RUs.

## Sources

- Microsoft Learn: [Pages and extents architecture guide](https://learn.microsoft.com/sql/relational-databases/pages-and-extents-architecture-guide)
- Microsoft Learn: [SQL Server transaction log architecture and management guide](https://learn.microsoft.com/sql/relational-databases/sql-server-transaction-log-architecture-and-management-guide)
- Microsoft Learn: [Memory management architecture guide](https://learn.microsoft.com/sql/relational-databases/memory-management-architecture-guide) and [Database checkpoints](https://learn.microsoft.com/sql/relational-databases/logs/database-checkpoints-sql-server)
- Microsoft Learn: [Index architecture and design guide](https://learn.microsoft.com/sql/relational-databases/sql-server-index-design-guide)
- Microsoft Learn: [Accelerated database recovery](https://learn.microsoft.com/sql/relational-databases/accelerated-database-recovery-concepts)
- Microsoft Learn: [sys.dm_db_resource_stats](https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-views/sys-dm-db-resource-stats-azure-sql-database), [sys.dm_db_page_info](https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-views/sys-dm-db-page-info-transact-sql) and [sys.dm_db_log_info](https://learn.microsoft.com/sql/relational-databases/system-dynamic-management-views/sys-dm-db-log-info-transact-sql)
- Microsoft Learn: [Purchasing models: vCore and DTU](https://learn.microsoft.com/azure/azure-sql/database/purchasing-models)
- Microsoft Learn: [Hyperscale architecture](https://learn.microsoft.com/en-us/azure/azure-sql/database/hyperscale-architecture) and [Hyperscale secondary replicas](https://learn.microsoft.com/azure/azure-sql/database/service-tier-hyperscale-replicas)
- Microsoft Tech Community: [General availability: serverless for Hyperscale in Azure SQL Database](https://techcommunity.microsoft.com/blog/azuresqlblog/general-availability-serverless-for-hyperscale-in-azure-sql-database/4053589)
- Microsoft Tech Community: [Azure SQL Managed Instance next-gen General Purpose is generally available](https://techcommunity.microsoft.com/blog/azuresqlblog/generally-available-azure-sql-managed-instance-next-gen-general-purpose/4470970)
- Microsoft Learn: [What's new in SQL Server 2025](https://learn.microsoft.com/sql/sql-server/what-s-new-in-sql-server-2025)
- PostgreSQL documentation: [Database page layout](https://www.postgresql.org/docs/current/storage-page-layout.html), [TOAST](https://www.postgresql.org/docs/current/storage-toast.html) and [WAL internals](https://www.postgresql.org/docs/current/wal-internals.html)
- PostgreSQL: [PostgreSQL 18 released](https://www.postgresql.org/about/news/postgresql-18-released-3142/) and [PostgreSQL 19 released](https://www.postgresql.org/about/news/postgresql-19-released-3449/)
- Microsoft Learn: [Supported versions of Azure Database for PostgreSQL flexible server](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-supported-versions)
- Microsoft Learn: [Partitioning and horizontal scaling in Azure Cosmos DB](https://learn.microsoft.com/azure/cosmos-db/partitioning-overview) and [Global data distribution under the hood](https://learn.microsoft.com/azure/cosmos-db/global-dist-under-the-hood)
- Shukla et al., "Schema-Agnostic Indexing with Azure DocumentDB", VLDB 2015
- Alex Petrov, *Database Internals* (O'Reilly, 2019), chapters on B-trees, buffer management and recovery
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017), chapter 3
- Paul Randal's SQLskills posts on page splits, VLFs and log internals, and Brent Ozar's posts on wait statistics, in general terms
