---
title: Chapter 1 · How databases store data on disk and in memory
track: Databases in Depth
date: 2026-12-02
summary: What really happens when ShopScale saves an order. It covers 8 KB pages, extents and allocation maps, heaps and B+ trees, the buffer pool, dirty pages and checkpoints, the write-ahead log and its virtual log files, why a random GUID clustered key splits pages and floods the log, how to choose between DTU, vCore, serverless, Hyperscale, Managed Instance and SQL Server on Azure VMs, and how PostgreSQL and Cosmos DB store the same data.
---

The processor still has time. Nothing is broken, and no red light is on for the server itself. And still, every checkout hangs. What is everybody waiting for? After this page, you can follow one order from `INSERT` to the disk and point at the place where it gets stuck.

## Learning objectives

After reading this page, you'll be able to:

- Explain what pages, extents and B+ trees are
- Explain what the buffer pool and the transaction log do
- Find why a random key slows down writes
- Choose an Azure SQL deployment model
- Compare storage in SQL Server, PostgreSQL and Cosmos DB

## In short

A database moves **fixed-size pages** between two places. One place is slow but keeps data safe (disk or remote storage). The other is fast but loses data when power fails (memory). The database first writes a **journal** (a list of changes) so nothing is lost. Once you understand this, most "strange" speed problems make sense.

SQL Server and Azure SQL Database work with five main parts:

1. **Pages and extents.** All data lives in **8 KB pages**. A page is 8,192 bytes. It has a 96-byte header and at most 8,060 bytes of row data. Eight pages next to each other make a **64 KB extent**. The engine gives out space one extent at a time.
2. **Heaps and B+ trees.** A table is one of two things:
   - a **heap**: pages in no special order, and rows are found by a physical row ID;
   - a **clustered index**: a B+ tree (a sorted tree of pages) whose bottom level *is* the table, sorted by the clustering key.

   Non-clustered indexes are extra B+ trees that point back to the row.
3. **The buffer pool.** This is the page area in memory. Queries never read the disk directly. They ask the buffer pool for a page. If it is not in memory, the engine reads it from disk. Changes are made to the page in memory. The page is then **dirty** (changed but not yet saved to the data file). A **checkpoint** or the **lazy writer** writes it to disk later.
4. **The transaction log (WAL, write-ahead log).** The log records for a change must be on disk before the changed page can be written. A transaction is committed when its log records are **hardened** (safely on disk), not when the data page is written. Inside, the log file is split into **virtual log files (VLFs)**.
5. **The deployment model around it.** Azure sells the same engine in very different forms:
   - **DTU** or **vCore** purchasing;
   - **General Purpose**, **Business Critical** or **Hyperscale** tiers;
   - provisioned (fixed size) or **serverless** compute;
   - **Managed Instance**, or **SQL Server on an Azure VM**.

   Each form changes where pages and log records are stored, and which limit you hit first.

The week-1 lesson at ShopScale is about a **random GUID clustered key**. It makes every insert a random write into the middle of a B+ tree. Pages split.

The log fills with split records. The buffer pool fills with half-empty pages. A Standard S3 database reaches **100% log IO** during a flash sale (a short, big discount sale).

The fix is partly a better key and partly a better deployment model.

Key facts to remember:

- **Microsoft Learn recommends the vCore purchasing model.** DTU mixes CPU, memory and IO (disk reads and writes) into one number. **Hyperscale cannot move straight back to DTU.**
- **Hyperscale** keeps compute and storage apart:
  - **page servers** hold the data pages and hand them out;
  - a **log service** receives log records and sends them to page servers and replicas (copies);
  - compute nodes keep almost no permanent data.

  A primary can have up to **30 named replicas**. Each one can have up to 4 HA (high availability) replicas.

> 🔗 **Deep dive:** The System Design track introduces the ideas this chapter looks at closely. See [Under the hood: the write-ahead log](#sd-storage-engines/h-6-under-the-hood-the-write-ahead-log) and [B-trees: the library card catalogue](#sd-storage-engines/h-7-b-trees-the-library-card-catalogue). Also see [the three amplifications](#sd-storage-engines/h-9-the-three-amplifications). If "B-tree vs LSM-tree" is new to you, read those first. This chapter expects you to know them. It goes one level deeper, into the actual bytes of SQL Server.

## Words you need

| Word | Simple meaning |
|---|---|
| Page | An 8 KB block of data. The database reads and writes whole pages. |
| Extent | Eight pages next to each other (64 KB) |
| Heap | A table with rows in no special order |
| B+ tree | A sorted tree of pages that lets the engine find a row quickly |
| Clustered index | The B+ tree that holds the table rows themselves |
| Buffer pool | The area in memory where the database keeps pages |
| Dirty page | A page changed in memory but not yet saved to the data file |
| Checkpoint | A regular step that writes dirty pages to disk |
| Transaction log (WAL) | The list of changes, saved to disk before the data pages |
| Commit | Save a transaction permanently |
| Page split | A full page is divided into two pages to make room |
| GUID | A long ID that is usually random |
| IO | Reading from or writing to storage |
| Wait type | The name for what a session is waiting for |
| Replica | A copy of the database |

## The production database crisis

A flash sale pushes the database to its limit. Nobody can yet say why.

### Week 1, Friday 19:55: the flash sale

At 20:09 Kiran's phone buzzes on the desk next to her tea. Ten minutes ago the checkout dashboard was green. Now a red bar is rising on its right side.

Amit posts in the incident channel: "Checkout API is timing out at 30 seconds. Is the database OK?" Kiran looks at the database CPU graph. It shows 61%.

"It's not even busy," she types. She is right, and that is the main puzzle of this chapter.

ShopScale has been live for six weeks. The online marketplace is small but growing fast. It has about 18 million rows in `dbo.Orders` and 70 million in `dbo.OrderLines`.

It has a few thousand merchants (sellers) and many regular shoppers who wait for the Friday-night flash sale. The checkout database is an **Azure SQL Database on the DTU purchasing model, Standard S3** (100 DTUs).

The size was chosen in the company's first week, when 100 DTUs looked like a lot.

**Vikram**, the CTO, has one rule for this sale: checkout under 300 ms at the 99th percentile (99 of 100 are faster), and no 3 a.m. calls. Marketing has promised 40% off electronics for one hour from 20:00.

**Kiran**, the on-call SRE lead (she keeps the site running), is watching the dashboards with a cup of tea. At 19:55 everything is green: checkout p99 is 180 ms and the database uses 35% of its DTUs.

At 20:00 the sale opens. Traffic goes from about 40 orders per second to 900.

```mermaid
timeline
  title Week 1, the flash sale hour
  section Friday evening
    19.55 : Checkout p99 180 ms, DTU 35 percent
    20.00 : Sale opens, orders jump from 40 to 900 per second
    20.03 : Log IO hits 100 percent, WRITELOG waits climb
    20.06 : Checkout p99 passes 4 seconds, app timeouts begin
    20.09 : Kiran is paged, retry storms double the load
    20.15 : Data IO at 100 percent, buffer pool churns
    20.22 : Vikram approves a scale-up from S3 to S7
    20.31 : Scale-up completes after a brief connection drop
    20.40 : Log IO still stuck near 100 percent on S7
  section Saturday
    09.00 : Blameless review, Rahul brings the page dumps
```

*The bigger size helped the CPU but hardly changed the log problem. That was the first clue. The problem was the way the data was written, not the size of the server.*

Kiran's first step is the right one. Every Azure SQL Database has a view for resource use: `sys.dm_db_resource_stats`. It keeps one row every 15 seconds for about an hour.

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

The result is very clear. `avg_log_write_percent` is 100.00 in every row since 20:03. `avg_data_io_percent` also reaches 100 at 20:15. CPU is only at 70%.

Then she checks what the sessions are waiting for:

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

*Six of every ten seconds of waiting were about the log. Either Azure was slowing log writes to the tier limit, or commits were waiting for the log to be written.*

Two wait types explain what happened:

- **`LOG_RATE_GOVERNOR`**: Azure SQL Database limits how fast each tier may write to the transaction log. When a database asks for more, sessions wait in a queue under this name. The platform is saying "you bought this much log speed, and you are using all of it."
- **`WRITELOG`**: a session has committed and is waiting for its log records to be saved on disk. Every commit needs this. So when the log is slow, *everything* that writes is slow.

The third one, **`PAGEIOLATCH_*`**, means sessions are waiting for data pages to be read from storage into memory. The buffer pool is thrashing (pages are loaded and thrown out again and again).

At 20:22 Vikram approves moving from S3 to S7 (a bigger size). The change happens while the database is online, but it ends with a short connection drop as the database moves to new compute.

Checkout gets a little better, then gets slow again, because the log is still full. The sale ends at 21:00 with about 2,300 failed checkouts and an illustrative $410,000 in lost baskets.

### Saturday 09:00: the review

**Rahul**, the senior DBA (database administrator), enjoys reading execution plans and page dumps (raw page contents). He starts the review with a slide that shows the definition of the `dbo.Orders` table:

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

"The primary key is a random GUID, and the primary key is clustered," Rahul says. "So every new order goes into a random place in the table. On Friday we did 900 random inserts a second into the middle of an 18-million-row B+ tree. We also added four or five lines each into `OrderLines`, which has the same pattern."

**Amit**, the checkout backend lead, looks uncomfortable. The table came from the company's standard service template. "The ORM (the library that maps code to tables) let the database create the key, and `NEWID()` was the example in the template. It never caused a problem in testing."

"Of course it didn't," Rahul says. "In testing, the whole table fitted in memory. Nobody did anything wrong. The default settings let us build a table whose cost only shows when it gets big. Let me show you what it costs."

He shows three numbers from `sys.dm_db_index_physical_stats`:

| Index | Pages | Avg page density | Fragmentation |
|---|---|---|---|
| `PK_Orders` (clustered, `NEWID()`) | 775,000 | 58% | 99% |
| `PK_OrderLines` (clustered, `NEWID()`) | 1.6 million | 61% | 98% |
| `IX_Orders_CustomerId` (non-clustered) | 210,000 | 64% | 97% |

*Illustrative figures, but this pattern is normal. A B+ tree with a random key ends up with pages about 60–70% full, and almost every page is out of order.*

"Forty per cent of every page we keep in memory is empty," he says. "We are paying for buffer pool memory to hold empty space. And every time an insert hits a full page, the engine splits it in two, moves half the rows, and writes all of that to the log. That is why the log was the first thing to fill up."

### The questions on the whiteboard

Then **you**, ShopScale's new principal database architect (a very senior database designer), walk to the whiteboard. The room is full of good engineers. But they have always treated the database as a closed box that they only connect to. Vikram has just asked how an order is stored and which size to buy. You turn that into five questions:

1. Where is an order really stored, on disk and in memory?
2. What happens, byte by byte, between `INSERT` and "commit succeeded"?
3. Why does a random key cause much more harm than a key that increases in order?
4. Why did a bigger size hardly help?
5. Are we even using the right *kind* of Azure SQL? DTU or vCore? General Purpose, Business Critical or Hyperscale? Managed Instance? A VM?

**Ashok**, the head of finance, adds a sixth question: "And what will each answer cost per month?"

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

*This is a loop. Slow commits cause retries. Retries cause more inserts. More inserts cause more splits. Adding compute only made one part of the loop bigger.*

The rest of this chapter answers these questions in order. First, how it works. Then the trade-offs. Then the three database engines side by side. Last, the scripts and the Azure choice that ShopScale really made.

## Storage engine and core mechanics

> [!IMPORTANT]
> A commit waits for the log to be saved, not for the data page. Slow log writes mean slow commits.

### The analogy: a warehouse, a picking desk and a ledger

Before the bytes, here is a picture to remember for the rest of the track.

Think of ShopScale's data as stock in a huge **warehouse** (the data files on disk or remote storage). Nobody works inside the warehouse. All work happens at a small, fast **picking desk** near the door (the buffer pool in memory).

When a clerk needs a box, a runner brings the whole **crate** that holds it (a page) and puts it on the desk. The clerk changes things in the crate on the desk, not in the warehouse.

Before touching anything, the clerk writes one line in a numbered **record book**, the ledger (the transaction log): "crate 4,112, slot 7: price changed from 20 to 18". The lines are written in order, in ink.

The clerk says "done" to the customer only when the line is in the ledger. The crates on the desk go back to the warehouse later, many at once. This happens when the desk gets full or the supervisor calls a **stocktake** (a checkpoint).

If the building loses power, the desk is cleared, but the ledger survives. The next morning someone repeats the ledger lines on the warehouse crates, and everything is correct again. That is all write-ahead logging is.

Remember three results of this picture, because they explain most of this chapter:

- **The ledger is written in order; the warehouse is read in random order.** Adding lines to a ledger is fast. Fetching crates from random shelves is slow.
- **The desk is small.** If every order needs a different crate, the desk fills with crates that each hold only one useful item.
- **The customer waits for the ledger, not the warehouse.** Commit time is log time.

But a real clerk fetches one crate at a time. The engine fetches dozens of crates in one trip when it expects to read many (read-ahead). Also, many clerks share one desk and one ledger at the same time.

The one-clerk picture is correct about *where* the time goes, not about how much work happens at once.

### Pages: the 8 KB crate

SQL Server reads and writes data in **pages** of exactly **8 KB (8,192 bytes)**. A page is the smallest amount that is read from or written to data files. Even if you want one 40-byte row, the engine reads the whole 8 KB page that holds it.

**In plain English:** the database never handles one row alone. It handles fixed-size boxes of rows. Everything else in this chapter (memory, IO, the log, splits) is counted in these boxes.

**The everyday analogy:** a supermarket does not sell one egg. It sells a box of six, even if you only need one egg for a cake. If you want one egg from each of twelve boxes, you must carry twelve boxes home.

Every page has the same parts:

- A **96-byte header**. It holds:
  - the page ID (file number and page number);
  - the page type, and the object and index it belongs to;
  - the previous and next page IDs at the same index level;
  - the amount of free space;
  - the **LSN** (log sequence number) of the last log record that changed the page.
- **Data rows**, written from the top of the page downwards.
- A **row offset array** (also called the slot array) at the very end of the page. It grows backwards. It uses two bytes per row, and each entry says where one row starts.

One row can be at most **8,060 bytes** inside the page. Longer data moves to separate **row-overflow** or **LOB** (large object) pages, and the row keeps a pointer to them. This applies to `varchar(max)`, `nvarchar(max)`, `varbinary(max)`, or variable-length columns that together are too big.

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

*Rows are found through the slot array, not by their place on the page. So the engine can move rows around inside a page without changing anything outside it.*

Why does the slot array matter? The **logical order** (sorted order) of rows in an index is the order of the slot array, not where the rows sit on the page. When you insert a row in the middle of a sorted page, the engine writes the row in any free space.

Then it moves the two-byte slot entries. This is cheap. But when there is *no* free space left, it must split the page. That is expensive (more on this soon).

An idea of the size: ShopScale's `dbo.Orders` rows are about 180 bytes on average inside the page, so about 40 rows fit on a full page. 18 million orders fill about 450,000 full pages. At 58% full (density) they need about 775,000 pages. **Density is memory**.

> **Aha!** Rows per page is the most ignored important number in database speed. Every extra byte in a row costs more, and so does every extra percent of empty page space. You pay in the buffer pool, the backups, the IO bill and every scan.

**A worked example: what one wide column does to rows per page.** Take three versions of an order row. Assume, as above, about 8,060 usable bytes and 2 bytes of slot array per row (illustrative maths that ignores a few extra bytes per row):

| Row shape | In-row bytes | Rows per full page | Pages for 18 million orders |
|---|---|---|---|
| Today's `dbo.Orders`, `ShippingJson` mostly off-row | about 180 | about 44 | about 410,000 |
| Same, plus a 200-character `nvarchar` gift note filled on every row | about 580 | about 13 | about 1.4 million |
| Same as today, but `char(200)` for `Status` "to be safe" | about 360 | about 22 | about 820,000 |

"Safe sounds good to me," says Amit. "And there's only `PAID` in that column."

"Four letters," says Rahul. "But a fixed length takes 200 bytes on every row. The table is twice as big, and only half as many orders fit in memory."

> **Boundary check:** the 8,060-byte limit is only for data inside the row. Variable-length columns can make a row longer than that. The engine then moves the extra data to separate pages without any warning. The insert still works, but every read of that row costs one more page. The page size itself is fixed. You cannot buy bigger pages in SQL Server or Azure SQL.

**Edge cases and exceptions:**

- **Small `nvarchar(max)` values that fit stay inside the row by default.** A `ShippingJson` of 300 bytes is stored on the data page. One of 30 KB goes to LOB pages. So rows per page then depends on the data, not on the table design. Measure `avg_record_size_in_bytes` instead of guessing.
- **Row and page compression change the maths.** A compressed row can be much smaller than its declared size, so more rows fit on a page. The price is more CPU on every read and write. Test it on a copy before you trust the ratio.
- **`nvarchar` uses two bytes per character.** Changing a column with only ASCII (basic English) text from `varchar` to `nvarchar` roughly doubles its bytes. That is one reason why Amit's type mismatch in month 2 matters for more than the query plan ([Chapter 3](#db-execution-plans)).

### Extents and allocation maps: how pages are handed out

The engine gives out space in **extents**. An extent is eight pages that sit next to each other, **64 KB**. Giving out eight at a time keeps related pages close and means less record keeping. For example, a new table gets its first order of 180 bytes. The engine still sets aside a whole pack of eight pages for it.

**In plain English:** the engine hands out disk space in packs of eight pages. It keeps a few small maps that show which packs and pages are used. Because of these maps, the engine never has to search the whole file for space.

**The everyday analogy:** a car park sells season tickets for a row of eight spaces, not for one space. The attendant has a list with one mark per row ("taken" or "free"). A second sheet shows which spaces inside a row are still free. Nobody walks around the car park to find a space. They read the list.

There are two kinds:

- **Uniform extents**: all eight pages belong to one object (one index or heap).
- **Mixed extents**: up to eight objects share one extent. In the past, a new small table got its first pages from mixed extents. Since SQL Server 2016, user databases use **uniform extents by default** (the `MIXED_PAGE_ALLOCATION` database option is OFF). This is also true for Azure SQL Database.

To know which extents and pages are free, every data file has some special pages:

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

*You will rarely query these pages yourself. But they explain two things you will see. First, why a heap insert must look for free space. Second, why tempdb (the database for temporary data) used to have queues on PFS, GAM and SGAM pages.*

In a **heap**, an insert uses the "how full" values in the PFS page to find a page with space. In a **B+ tree**, the insert does not need to search. The key decides which page the row goes on.

> **Boundary check:** the maps cost little until many sessions need them at the same moment. One GAM, SGAM or PFS page covers a large part of the file. So a lot of creating and dropping of tables (usually in tempdb) can make sessions queue on one map page. Extents also do not fix fragmentation (pages being out of order). They keep eight pages together, but they do not put the *next key* in the next extent.

**Edge cases and exceptions:**

- **Queues on tempdb map pages.** Many small temporary tables created and dropped every second show up as `PAGELATCH` waits on PFS, GAM or SGAM pages. On SQL Server the usual fix is several tempdb data files of equal size. In Azure SQL Database, Azure manages tempdb for you.
- **Mixed extents on old databases.** A database upgraded from an old version may still use mixed extents. Check `is_mixed_page_allocation_on` in `sys.databases`. Do not just assume the 2016 default.

### Heaps: rows in no particular order

A **heap** is a table without a clustered index. The IAM chain keeps track of its pages, and they are in no special order. Each row is found by a **RID** (row identifier): file number, page number and slot number, eight bytes in total.

**In plain English:** a heap is a pile. Rows go wherever there is space, and the table keeps no order. This makes writing easy and finding hard.

A heap is like a warehouse where new crates go into any empty space. Inserting is fast, because the engine just finds a page with space. To find one specific thing, the engine must read every page (a **table scan**) or use a non-clustered index that stores RIDs.

You should know three ways heaps behave:

1. **Forwarded records.** An update can make a row too big for its page. The engine then moves the row to another page. It leaves a small **forwarding pointer** at the old RID, so non-clustered indexes that hold the old RID still work. Reading such a row costs one extra page read. A heap with many updates can have millions of them. `forwarded_record_count` in `sys.dm_db_index_physical_stats` shows how many.
2. **Space is not always freed.** Deleting rows from a heap does not always free the pages. It does if the delete locks the whole table, or if you rebuild the heap.
3. **Scans read pages in the order they were given out** (through the IAM), not in any key order.

Heaps have one good use: staging tables (temporary holding tables). You load them in bulk, read them all once and empty them. ShopScale loads the nightly carrier (delivery company) tracking files into a heap, reads it with one scan, and empties it. If you search a table by key, use a clustered index.

**A worked example: the tracking heap that kept growing.** Suppose nobody empties the carrier tracking heap any more (illustrative numbers):

| Step | What happens | Cost |
|---|---|---|
| 1. Load | 2 million rows land with `Status` as `NEW` (3 characters) | Packed pages, about 60 rows each |
| 2. Overnight job | Updates every row's `Status` to `OUT_FOR_DELIVERY` and fills a 120-character note | Rows grow; about a third no longer fit on their page |
| 3. Result | About 650,000 rows move and leave forwarding pointers | Every lookup through a non-clustered index to those rows now costs two page reads, not one |
| 4. Next morning | A merchant's tracking lookup does 650,000 extra reads during a scan | The heap is now slower than a clustered table would have been |

"Why can't the row stay where it is?" asks Kiran.

"It has grown," says Rahul. "From `NEW` to `OUT_FOR_DELIVERY`, plus a note. And its page was already full."

There are two fixes. Keep the heap write-once (load, scan, empty). Or add a clustered index when you start updating it.

> **Boundary check:** heaps are fast for only one pattern: bulk insert, full scan, throw away. Heaps get new costs when rows are updated to bigger values, searched by key, or deleted a few at a time. The costs are forwarded records, pages that are not freed, and a scan for every search. The query plan gives no warning.

**Edge cases and exceptions:**

- **`ALTER TABLE ... REBUILD` on a heap also rebuilds every non-clustered index**, because the RIDs change. On a big heap with many indexes, this is a much bigger job than it looks.
- **Deletes without a table lock leave empty pages in place.** A heap emptied with `DELETE` instead of `TRUNCATE` can stay the same size on disk. For staging tables, use `TRUNCATE`, or delete with `TABLOCK`.

### B+ trees: the sorted, linked index

A **clustered index** stores the table itself as a **B+ tree** sorted by the clustering key. A **non-clustered index** is a separate B+ tree sorted by its own key. Both have the same structure:

**In plain English:** a B+ tree is a sorted list of pages with a small set of signposts on top. So the engine can jump to the right page in a few steps instead of reading every page.

**The everyday analogy:** a large dictionary with thumb tabs. The tabs (the root) send you to the right letter. The guide words at the top of each page (the middle level) take you to one page. The page itself (the leaf) holds the word. Three quick looks find any word out of 100,000.

- The **root page** at the top has one entry for each page in the level below. The entry holds the lowest key on that child page and the child's page ID.
- Zero or more **intermediate (middle) levels** do the same.
- The **leaf level** (bottom) holds the real entries. In a clustered index, the leaf rows *are* the data rows. In a non-clustered index, each leaf row holds the index key, any `INCLUDE` columns, and a **row locator** (a pointer back to the data).
- Pages on the same level are linked both ways (the previous and next page IDs in the header). So a range scan can move sideways along the leaf level without going back up.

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

*A seek goes down: root, intermediate, leaf. A range scan goes down once, then sideways along the leaf pages.*

For example, number the orders in the order they arrive. Then all orders of one sale hour lie next to each other. The engine finds the first one and walks sideways to the last.

The great strength of a B+ tree is **fan-out** (each page points to many pages). An intermediate page with a `bigint` key holds about 600 entries. Each entry is 8 bytes of key, 6 bytes of child page pointer and a few extra bytes. So:

| Levels | Leaf pages reachable | Rows reachable at 40 per leaf page |
|---|---|---|
| 2 (root + leaf) | \~600 | \~24,000 |
| 3 | \~360,000 | \~14 million |
| 4 | \~216 million | \~8.6 billion |
| 5 | \~130 billion | far more than ShopScale will ever store |

*These are rough figures for a short key. A longer key means fewer entries per page and, in the end, one more level.*

So finding one row in a table with 50 billion rows costs about **four or five page reads**. It also explains why the root and middle pages of a busy index are almost always in memory. The disk reads happen at the leaf pages.

**A worked example: one order search, page by page.** After the key change in week 2, checkout searches for `OrderSeq = 9,214,337` in the 18-million-row clustered index. The new key is shorter, so about 44 rows fit on a leaf page, and there are about 410,000 leaf pages.

That is a little more than three levels can handle, so the tree has four:

1. **Root page.** It is in memory (every query uses it). It says this key is under level-2 page 51,200. One logical read (a read from memory).
2. **Level-2 page 51,200.** In memory. It narrows the search to level-1 page 88,412. One logical read.
3. **Level-1 page 88,412.** Almost certainly in memory. It says keys 9,214,321 to 9,214,364 are on leaf page 230,358. One logical read.
4. **Leaf page 230,358.** It may or may not be in memory. If not, there is one physical read (from disk) and a `PAGEIOLATCH_SH` wait. The row is in slot 16.

`SET STATISTICS IO ON` reports "logical reads 4". At 50 billion rows the same search says 5. This is the fan-out table above in one query. The table grew almost 3,000 times and the search cost only one more page.

But dictionary pages never split. When a B+ tree leaf page fills up, it must make room by splitting. That is where the expensive part of this chapter starts.

> **Boundary check:** fan-out makes it cheap to *find* one row at any table size. It does not help queries that need many rows. Reading 50,000 order lines means reading all the leaf pages for those rows, however short the tree is. And every extra non-clustered index is another B+ tree that every insert must also update.

**Edge cases and exceptions:**

- **A long or GUID key lowers fan-out.** A 16-byte `uniqueidentifier` key fits about 300 to 400 entries per intermediate page. With `bigint` it is about 600 (rough figures). This rarely adds a level, but every index gets a copy of the longer key.
- **A clustered key that is not unique gets a hidden extra value, the uniquifier.** If you cluster on `MerchantId` alone, repeated rows get a few hidden bytes. So does every non-clustered index row that points to them. Make the clustered key unique on purpose.
- **A composite key (several columns) that starts with a column with few different values** still works as a B+ tree. But a seek can only use the first columns that you filter on. [Chapter 2](#db-indexing/h-composite-column-order-what-an-index-can-seek-on) is all about column order.

The **row locator** in a non-clustered index is one of these:

- the **clustering key**, if the table has a clustered index (plus a hidden 4-byte **uniquifier** for repeated values, if the index is not declared unique); or
- the **RID**, if the table is a heap.

The first point has a big effect: **the clustering key is copied into every non-clustered index**. A 16-byte `uniqueidentifier` clustering key adds 16 bytes to every row of every non-clustered index. A 4-byte `int` adds 4.

With six non-clustered indexes on 18 million orders, this difference alone means about 1.3 GB of extra index storage and buffer pool memory for the GUID.

> 🔗 **Deep dive:** [Chapter 2](#db-indexing) is about choosing and designing those B+ trees. It covers clustered key choices and composite column order. It covers covering and filtered indexes, columnstore and write amplification (one change causing many writes). This chapter stays with what a page *is*.

### The buffer pool: the picking desk

The **buffer pool** uses more memory than anything else in SQL Server. It is a set of 8 KB **buffers** (slots), and each can hold one page. Every page that any query uses goes through it.

**In plain English:** the buffer pool is the database's working memory for pages. Reading from it is fast. Going to storage is slow. Most database tuning is, in some way, about keeping the right pages in it.

How a read works:

1. A query asks for page (1:4112).
2. The engine looks up the page ID in the buffer pool. If the page is there, it is a **logical read**, which takes microseconds.
3. If it is not there, the engine finds a free buffer and starts a disk read. The session waits on **`PAGEIOLATCH_SH`** (shared) or **`PAGEIOLATCH_EX`** (exclusive) until the page arrives. That is a **physical read**. It takes hundreds of microseconds to milliseconds, depending on the storage.
4. For scans, the engine uses **read-ahead**: it reads pages before the query asks for them, in large blocks. Read-ahead works very well on a well-ordered B+ tree. It works badly on a fragmented one, because "the next page in key order" may be anywhere in the file.

How a write works:

1. The engine reads the page into the buffer pool (if needed). It takes a short lock on the page in memory (`PAGELATCH_EX`) so nobody else changes it.
2. It creates a **log record** that describes the change and puts it in the **log buffer** in memory.
3. It changes the row on the page in memory. It marks the page with the LSN of that log record. The page is now **dirty**: the copy in memory is newer than the copy on disk.
4. At commit, the log buffer is written to the log file. The session waits on **`WRITELOG`** until the write is safely on disk.
5. Later, a **checkpoint** or the **lazy writer** writes the dirty page to the data file.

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

*"Commit succeeded" depends only on writing the log. The data page reaches disk later, when the engine chooses.*

The last line shows the **write-ahead logging rule**. A dirty page may be written to the data file only after all log records up to that page's LSN are safe in the log. So after a crash, recovery always has the information to redo or undo whatever is on disk.

A page moves through a few states. It helps to see them once:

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

*A dirty page cannot be thrown away. When memory is short, the engine must write it first. So many writes with a small buffer pool feel slow in two places at once.*

Two background tasks keep the desk tidy:

- **Checkpoint** writes dirty pages to the data files. Then, after a crash, there is less log to replay. Since SQL Server 2016, new databases use **indirect checkpoints** with a target recovery time (60 seconds by default). This spreads the writes out instead of doing them all at once. In Azure SQL Database, checkpoints are managed for you.
- The **lazy writer** keeps some buffers free. When memory is short, it picks pages that have not been used recently. It writes them if they are dirty and then frees them.

The main measures:

- **Page life expectancy (PLE)**: about how long, in seconds, a page stays in the buffer pool. If PLE drops sharply during a workload, pages are being thrown out too fast. There is no single "good" number. Compare it with your own normal value.
- **`sys.dm_os_buffer_descriptors`** shows exactly which pages, of which database and index, are in memory and whether they are dirty (`is_modified`). It is expensive on large servers, so query it carefully.

**A worked example: the same order history page, cold and warm.** Cold means the pages are not yet in memory. A shopper opens "My orders" (illustrative timings for remote General Purpose-style storage):

| | Cold (just after a failover) | Warm (ten minutes later) |
|---|---|---|
| Pages needed | 14 | 14 |
| Logical reads | 14 | 14 |
| Physical reads | 11 | 0 |
| Time waiting on `PAGEIOLATCH_SH` | about 30 ms | 0 |
| Query duration | about 40 ms | about 2 ms |

It is the same query, plan and pages, but twenty times faster or slower. When someone says "the query is slow sometimes", first ask: "Is it slow only when the pages were cold, or slow every time?"

But a real desk is cleared by one tidy clerk. The buffer pool is cleared by a method that guesses which pages you will need again. One large scan can make it guess badly, and everyone else suffers for a while.

> **Boundary check:** the buffer pool only helps if the pages you use often fit in it. In Azure SQL Database, memory comes with the compute size you buy. So there are only two ways to get more out of it. Need fewer pages (fuller pages, shorter rows, fewer indexes), or buy more vCores. It also never makes a commit faster: commits wait for the log, not for memory.

**Edge cases and exceptions:**

- **After a failover or a size change, memory starts empty.** A scale-up (a bigger size) moves the database to new compute with an empty buffer pool. This is one reason why the 20:31 scale-up on Friday did not help much at first. Do planned size changes away from busy times, and expect a warm-up.
- **A dirty page cannot be removed from memory until it is written.** With many writes and a small buffer pool, you pay twice. You write the old page out, and you read the new one in.
- **One huge report can push out the pages in heavy use.** A 20-minute scan of the whole orders table pulls rarely used pages through memory. This removes the pages that checkout uses. Run big reports on a readable replica if your tier has one.

### Why the random GUID hurt the buffer pool

Now put together pages, the buffer pool and the way ShopScale inserts rows.

With a key that **always increases** (an `identity` or a sequence), every new order goes to the **last leaf page** of the clustered index. That page, the root and one intermediate page are always in use and in memory.

When the last page is full, the engine adds a new page at the end and continues. Inserts only need a few pages in memory.

With a **random key** (`NEWID()`), each new order goes to a *random* leaf page. There are 775,000 leaf pages. So the page for the next insert is almost certainly not in the buffer pool, or was removed since it was last used. So every insert:

1. needs a disk read of a random leaf page (a `PAGEIOLATCH` wait);
2. makes that page dirty, so it must be written back later (more data IO);
3. keeps a mostly unneeded page in memory, which pushes out pages that other queries need.

On Friday, the S3 database had a buffer pool of a few gigabytes. To insert, it needed the whole clustered index in memory. Reads needed the whole index too. PLE fell from hours to seconds.

"Then we buy more memory," says Vikram.

"For how long?" you ask. "For example, 775,000 pages of 8 KB are about 6 GB. That's one table, in week 1. And the table grows every day."

**A worked example: pages touched per second at 900 inserts a second** (illustrative, about 44 rows per page):

| | Ever-increasing key | Random `NEWID()` key |
|---|---|---|
| Distinct leaf pages touched per second | 1 hot last page, plus a fresh page about every 44 inserts (about 20 a second) | Up to 900, almost all different |
| Physical reads caused by inserts | Close to zero | Most of the 900 |
| Splits in the middle | None | Every insert that lands on a full page |
| Insert working set | A handful of pages | The whole index |

> **Boundary check:** if the whole index fits easily in memory, the extra disk reads of a random key disappear. That is why testing did not show the problem. The cost of splits and extra log does not disappear. On a small table, a random key costs extra log. On a table bigger than memory, it costs extra log and extra disk reads.

**Edge cases and exceptions:**

- **A GUID that is "in order" in your application may not be in order for SQL Server.** SQL Server sorts `uniqueidentifier` values starting from the *last* six bytes. You can make a time-ordered UUID version 7 in .NET (`Guid.CreateVersion7()`). It can still land in random places in a SQL Server index. Check the byte order before you trust it. [Chapter 2](#db-indexing/h-choosing-a-clustered-key) compares the options.
- **`NEWSEQUENTIALID()` only increases in order on one machine, between restarts.** After a restart or failover it can start from a lower value. Then you sometimes get inserts in the middle of the index. It is better than `NEWID()`, but not as good as a `bigint`.

### The transaction log: the ledger

The **transaction log** is a separate file (or files) written **in order, one after another**. Every change to a page creates one or more **log records**. Each has a unique, increasing **log sequence number (LSN)**.

A record describes the change exactly. So the engine can **redo** it (apply it again after a crash) and, for work not yet committed, **undo** it (roll it back).

**In plain English:** the log is a diary of every change, written in order. The database never says "done" until the diary entry is safely on disk. Data pages can be written later, but the diary entry cannot wait.

Log records are collected into **log blocks** in memory and written in blocks of 512 bytes up to 60 KB. A commit writes the current block to disk immediately. So many tiny transactions are expensive: each commit is a small write, and the session waits for it.

"My import saves after every row," says Amit. "That's the safe way, isn't it?"

"It's the slow way," says Rahul. "You ask the diary for a signature a million times."

Putting rows into fewer, larger transactions (not too large) uses the log much better.

**A worked example: the nightly tracking import, two ways** (illustrative, assuming about 2 ms per log flush on remote storage):

| | One row per transaction | 1,000 rows per transaction |
|---|---|---|
| Rows | 1,000,000 | 1,000,000 |
| Commits, each forcing a log flush | 1,000,000 | 1,000 |
| Time spent waiting on `WRITELOG` | about 33 minutes | about 2 seconds |
| Log bytes for the rows themselves | About the same | About the same |

The same data is written. But the job stops and waits for the disk a thousand times less often. SQL Server does join commits from different sessions into one log write. That is why 900 checkout sessions did not each wait alone on Friday. A job with only one thread gets no such help.

> **Boundary check:** batching helps until the transaction gets too big. A huge transaction holds its locks until the end. It can cause lock escalation (row locks become a table lock). It also stops the log space from being reused until it commits. Aim for batches that commit in well under a second. [Chapter 9](#db-schema-migrations) builds a batch loop that limits its own speed.

**Edge cases and exceptions:**

- **Azure SQL Database always uses the full recovery model.** Bulk loads are fully logged there. The minimal logging tricks from SQL Server's simple or bulk-logged models do not work.
- **Delayed durability gives up safety for speed.** A commit returns before the log is written, so a crash can lose the last few committed transactions. Never use it on the money ledger or checkout. Before you use it anywhere else, check the current docs for where it is supported.
- **ADR moves the cost; it does not remove it.** Instant rollback depends on a saved store of old row versions, which grows while long transactions run. Watch its size as well as the log size.

Crash recovery has three steps:

1. **Analysis**: read the log from the last checkpoint to find open transactions and dirty pages.
2. **Redo**: apply logged changes again to pages that are older on disk than the log record.
3. **Undo**: roll back transactions that had not committed.

Azure SQL Database also uses **Accelerated Database Recovery (ADR)**. It keeps old row versions in a saved store, so undo and rollback of a long transaction are almost instant. ADR is always on in Azure SQL Database.

Check the current docs for the default on SQL Server and Managed Instance. [Chapter 4](#db-concurrency) comes back to row versions when it explains RCSI and optimized locking.

### Virtual log files: why the log has internal chunks

On disk, the log is one file. Inside, the engine divides it into **virtual log files (VLFs)**. Think of a ring binder with numbered sections.

The clerk writes into the current section. A section can be cleared and used again only when nobody needs anything in it. Each time the log file is created or grows, the new space is divided into some VLFs.

The number depends on the size of the growth. The log is used as a **ring** (circle):
- The engine writes into the active VLFs.
- A VLF can be used again when its log records are no longer needed. This happens after a checkpoint (simple recovery model) or after a log backup (full recovery model). Also, no replica, long transaction or replication may still need them.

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

*If anything holds the oldest active VLF, the ring cannot go round, and the log file must grow. In Azure SQL Database the service manages the log, but the same problem appears as the log running short of space.*

For example, somebody opens a transaction at 13:00 and goes to lunch. Hundreds of other sessions finish their work. But no section written after 13:00 can be cleared, because that one transaction is still open.

Two VLF problems matter in real work:

- **Too many VLFs.** A log that grew in thousands of tiny automatic steps has thousands of VLFs. Recovery, restore, log backups and replicas all become slow, because they process the log one VLF at a time. The fix on SQL Server is to shrink the log at a quiet time and grow it again in a few large, planned steps. Use `sys.dm_db_log_info` to count them.
- **Too few, too large VLFs.** This is less common. A huge VLF can be reused only when *all* of it is inactive, so the log may grow more than it should.

The number of VLFs created on each growth depends on the growth size and the version. The rule has changed between versions (SQL Server 2022 changed it again for small growths). So check the current docs for the exact formula. Do not memorise one.

What stops the log from being reused? `sys.databases.log_reuse_wait_desc` tells you: `LOG_BACKUP`, `ACTIVE_TRANSACTION`, `AVAILABILITY_REPLICA`, `REPLICATION`, `ACTIVE_BACKUP_OR_RESTORE` and others. Check this column first when a log grows and you did not expect it.

> **Boundary check:** you only worry about VLF counts on SQL Server and Managed Instance. In Azure SQL Database, the service sizes and grows the log. On every platform, you are still responsible for what *holds* the log. An open transaction holds it everywhere, including Hyperscale.

In **Azure SQL Database** you do not manage log files, VLF counts or log backups. The service does that. What you *do* control is how much log you create per second (the **log generation rate**).

Each service tier and size has a log rate limit. If your workload creates log faster than the limit, sessions wait on `LOG_RATE_GOVERNOR`. That is exactly what happened on Friday.

### Log backups and point-in-time restore: getting deleted rows back

The log does a second job. With the other backups, it lets you rebuild the database as it was at a chosen minute. This is **point-in-time restore**. You need it when the database is healthy but the data is wrong. A replica (live copy) can't help, because it copies the bad change too.

**The everyday example:** you have a photo of your desk from Sunday and a diary of every move since. To see the desk as it was on Tuesday at 10:00, you start from the photo and replay the diary up to that minute.

SQL Server and Azure SQL use three kinds of backup:

| Backup | What it holds | In Azure SQL Database (not Hyperscale) |
|---|---|---|
| Full | The whole database | Every week |
| Differential | What changed since the last full backup | Every 12 or 24 hours |
| Transaction log | Every change since the last log backup | About every 10 minutes |

A restore loads the full backup, then the latest differential, then the log backups up to your chosen time. Hyperscale uses storage snapshots instead. By default you can go back 7 days, and you can raise this to as much as 35. Check the current limit.

Here is the part that surprises people. Azure SQL does **not** rewind your database. It creates a **new** database beside the old one. So getting a few rows back has these steps:

1. Stop the job or release that damages the data.
2. Write down the last good time, in UTC.
3. Restore to a new database with a clear name, such as `shop-restore-check`.
4. Compare the two, and copy only the missing rows into the live database.
5. Copy parent rows before child rows, so foreign keys still hold.
6. Check the counts, then delete the restored database.

Suppose a clean-up script removed order lines at 14:03. You restore to 14:02. The copy goes through a staging table (a temporary holding table), because one Azure SQL database can't simply query another.

**Use it** for wrong deletes, bad updates and faulty releases. **Don't use it** as your plan for a dead server or region. Replicas and failover groups recover from those much faster.

The mistake people make is to swap the whole restored database into place. Every order taken after 14:02 is then lost. The second mistake is never practising. Restore time grows with size and log volume, so measure it. Your recovery time is the restore **plus** the copying back.

### Page splits: what a random key really costs

A **page split** happens when the engine must insert a row into a leaf page that has no space. In a clustered index, the key decides which page the row must go on. So the engine cannot just use another page.

**In plain English:** a sorted page that is full cannot take one more row. So the engine cuts it in two and moves half of the rows to a new page. The new row fits, but many rows had to move to make space.

**The everyday analogy:** a library shelf in strict alphabetical order. A new book by an author whose name starts with "M" must go between two books, but the shelf is full. The librarian brings an empty shelf and moves half the books onto it. Then they update the catalogue to show where "N to P" are now, and only then add the new book. But in a database, the new shelf is usually far from the old one. That is why the index ends up out of order on disk.

The engine has five things to do for this one row:

1. It creates a new page (maybe in a new extent).
2. It moves about half of the rows from the full page to the new page.
3. It fixes the links between pages: the old page's "next", the new page's "previous" and "next", and the following page's "previous".
4. It adds an entry for the new page in the parent page. If the parent is full, the parent splits too, and so on up the tree.
5. It writes all of this to the log. The moved rows are logged as deletes from the old page and inserts into the new page.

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

*Inserting one row of 180 bytes just created several kilobytes of log. Now multiply by a few hundred random inserts a second.*

**A worked example: the log cost of one split** (illustrative, ignoring the header of each record):

| | Insert onto a page with room | Insert that splits a full page |
|---|---|---|
| New row | 180 bytes | 180 bytes |
| Rows moved | 0 | about 20 rows, about 3,600 bytes |
| Allocation, pointer and parent changes | 0 | a few hundred bytes |
| Log generated | about 0.2 KB | about 4 KB or more |

That is about twenty times more log for the same order. Suppose even a third of 900 inserts a second split. That is about 1.2 MB of extra log every second, on a tier with a limited log rate.

There are two kinds of split, and the difference matters:

- **Splits at the end of the index.** With a key that always increases, inserts always go to the end. When the last page is full, the engine creates a new page and puts only the new row in it. No rows move. These are sometimes called "good" splits. The counters mix them with the bad ones, which confuses people.
- **Splits in the middle.** With a random key, the insert lands in the middle of a full page. Half the rows move. Both pages end up half full. These are the expensive ones.

After many random inserts, the index settles. Pages are on average between half and three-quarters full, and **every page is out of order on disk** (logical fragmentation near 100%). The effects:

| Effect | Why it happens | What you see |
|---|---|---|
| More log | Each middle split logs the moved rows | High `avg_log_write_percent`, `LOG_RATE_GOVERNOR`, `WRITELOG` |
| More pages | Pages only 50–70% full | Larger index, larger backups, more IO for scans |
| Pages keep leaving memory | Inserts touch random pages; pages hold empty space | Low PLE, `PAGEIOLATCH_*` waits |
| Slower scans | Leaf pages out of order on disk, so read-ahead works less well | Range queries do more disk reads |
| Bigger non-clustered indexes | 16-byte key copied into every index | Every index bigger than it needs to be |

The random key does do one thing well. It **spreads inserts** across the whole index, so no single last page is busy. With an increasing key and very many users at once, many sessions want the last page at the same time and queue on `PAGELATCH_EX`.

SQL Server 2019 added `OPTIMIZE_FOR_SEQUENTIAL_KEY` to reduce exactly that. Remember this: [Chapter 2](#db-indexing) compares the options.

> **Watch out!** **Fill factor** (how full to fill each page when building the index) does not fix random keys. It only delays the problem. Rebuilding `PK_Orders` with `FILLFACTOR = 80` leaves 20% of each page empty, so the next few inserts on each page do not split. But fill factor only applies when the index is built or rebuilt. So you must keep rebuilding. You have also made every page (and every scan, and the memory used) 20% bigger for good. It is an acceptable temporary fix for a GUID key that you cannot change yet. It is not a design.

> **Try this yourself:** on a test database, create two tables with the same columns. Cluster one on `bigint IDENTITY` and the other on `uniqueidentifier DEFAULT NEWID()`. Insert one million rows into each, one row per transaction, with a simple loop. Compare `avg_page_space_used_in_percent` and `page_count` from `sys.dm_db_index_physical_stats` (with `'DETAILED'`). Also compare the log created, using `sys.dm_tran_database_transactions` or the database's log usage before and after. The scripts section gives you a starting point.

> **Boundary check:** an increasing key removes splits from *inserts*, not all splits. Any update that makes a row longer, on a page with no free space, splits that page, wherever it is and whatever the key is.

**Edge cases and exceptions:**

- **Small insert, big update.** Suppose checkout inserts an order with `ShippingJson` empty and fills it a minute later. The update then splits pages in the *middle* of an identity-keyed index. Either insert the row at its final size, or leave free space on that index with a fill factor.
- **Counters mix good and bad splits.** `leaf_allocation_count` also rises on an identity table. When you need only middle splits, use the `LOP_DELETE_SPLIT` Extended Events session (script 5).
- **The busy last page is the opposite problem.** Now hundreds of users insert at once on an increasing key. The waits move from `PAGEIOLATCH` to `PAGELATCH_EX` on one page. `OPTIMIZE_FOR_SEQUENTIAL_KEY` is for that, and it is part of ShopScale's key change below.

> **Mini-challenge:** two weeks after the key change, Rahul sees `PK_Orders` (now clustered on `OrderSeq`, an identity) with pages only 71% full, and fragmentation rising. Nobody has changed the key. What is splitting the pages?
>
> <details><summary>Answer</summary>
>
> Updates that make rows longer. A new order is inserted with a short `Status` and an empty `ShippingJson`. Minutes later it is updated with a longer status and the shipping details. The row is already on a full page, so the longer update splits that page in the middle of the index. There are three fixes. Write the row at (almost) its final size. Move the wide column that arrives late into its own table. Or give the index a fill factor that leaves space for growth.
>
> </details>

> **Mini-challenge:** which needs more buffer pool memory: 18 million orders with pages 58% full, or 22 million orders with pages 95% full? Assume about 40 rows fit on a full page.
>
> <details><summary>Answer</summary>
>
> The smaller table. For 18 million rows: 40 times 0.58 is about 23 rows per page, so about 780,000 pages. For 22 million rows: 40 times 0.95 is 38 rows per page, so about 580,000 pages. Four million more orders use a quarter fewer pages. How full the pages are matters more than the row count.
>
> </details>

### Azure SQL deployment models: where the pages and the log actually live

Everything so far is true for every kind of SQL Server. What changes between Azure SQL options is **where the pages and log are stored**, and **which limit you hit first**. So "which deployment model?" is a question about the storage engine, not about the bill.

**In plain English:** Azure sells the same SQL Server engine in several packages. They differ in three ways. Where the data files and the log sit (remote disks, local SSDs, or many page servers). How much you control. And which resource runs out first when the system is busy.

**The everyday analogy:** renting a restaurant kitchen.
- **DTU** is the set menu: one price for one bundle. If one ingredient runs out, the whole meal stops.
- **General Purpose** is a kitchen whose store room is across the street (remote storage). It has plenty of room and is cheaper, but each ingredient means a short walk.
- **Business Critical** keeps the store room inside the kitchen, with three identical spare kitchens next door.
- **Hyperscale** is a central supply centre. The kitchen only cooks. A separate team keeps, holds and delivers ingredients when asked.

A real cook needs weeks to move. You can change between most of these kitchens in minutes. But you can never go back from the supply centre to the set menu.

#### Purchasing models: DTU vs vCore

- **DTU** (database transaction unit) is one mixed measure of CPU, memory, data IO and log IO. It is sold in tiers: **Basic**, **Standard** (S0 to S12) and **Premium** (P1 to P15). You buy one number. When any one resource reaches its share of that number, you are slowed down (throttled), even if the others are free. On Friday, ShopScale was throttled on log IO while CPU was at 70%.
- **vCore** lets you choose compute (the number of vCores, or virtual processors, and the hardware generation) and storage separately. It has three service tiers: **General Purpose**, **Business Critical** and **Hyperscale**. It supports **provisioned** or **serverless** compute, **Azure Hybrid Benefit** (reuse SQL Server licences) and **reservations** (pay in advance for a discount). Microsoft Learn marks vCore as the **recommended** model.

Here is a useful rule from the docs: **once you move to Hyperscale, you cannot move straight back to the DTU model.** You can move from Hyperscale back to General Purpose only in limited cases. Check the current docs before you depend on it.

#### The vCore service tiers, by where the data lives

**General Purpose.** Compute runs on one node (server). Data and log files are on **remote Azure premium storage**. If the node fails, the service starts the database on another node and connects the same remote files.

It is the balanced, lower-cost default. For checkout, its weak points are slower log writes and page reads on remote storage, and the time to fail over while a new node starts.

**Business Critical.** Data and log are on **local SSD** on the compute node. The database runs as an Always On availability group of **four replicas** (one primary and three secondaries) on different nodes. One secondary can be read for free.

Each commit waits until a majority of secondaries have it (synchronous replication). You get the fastest disk access and fast failover, at a much higher price per vCore.

**Hyperscale.** Compute and storage are **split** into separate services:

- **Compute nodes**: the primary, optional **HA replicas** and up to **30 named replicas**, each of which can have up to 4 HA replicas. Compute nodes keep a large page cache on local SSD but hold almost no permanent data (**stateless**). They can be replaced or added without moving data.
- **Page servers**: each one owns a range of data pages. It keeps them up to date by applying log records, and it **sends pages** to any compute node that asks.
- The **log service**: it receives log records from the primary, saves them safely, and **sends them to secondaries and page servers**.
- **Azure Storage**: keeps the long-term copy of data files and the log, and makes snapshot-based backups possible.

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

*In Hyperscale, the "ledger" is its own service, and the "warehouse" is split across page servers. The primary only has to run queries and create log.*

This design changes the storage picture in three ways:

1. **The buffer pool has a second layer.** If the primary does not have a page in memory, it looks in its local SSD cache first. Then it asks a page server over the network. Page servers have their own cache too. Single reads of rarely used pages can be slower than Business Critical's local SSD. Pages used often behave about the same.
2. **The log is the centre.** All data safety goes through the log service. So write speed is limited by the log service rate, and you never "manage" the log in the old way. Check the current docs for the log speed limit of your setup.
3. **Size and compute are no longer tied together.** Adding a reporting replica does not copy data. It starts a compute node that reads from the same page servers. Backups are storage snapshots, so their time hardly depends on size. Making compute bigger or smaller is fast, because no data moves. The maximum database size is very large (sources say about 100 TB to 128 TB; check the current docs).

**Serverless** compute is available for General Purpose and, since 2024, Hyperscale. You set a minimum and maximum number of vCores. The service scales inside that range and charges per vCore-second used.

On General Purpose, the database can **auto-pause** after being idle and start again on the next connection. This is great for development databases and terrible for checkout, because the first request after a pause must wait for the restart.

For Hyperscale serverless, the primary, HA replicas and named replicas each scale on their own. Older posts said auto-pause for Hyperscale was "planned", but it is not confirmed, so check the current docs.

#### Managed Instance and SQL Server on Azure VMs

**Azure SQL Managed Instance (MI)** is a managed **instance** (a whole server), not a single database. It runs in your virtual network and is almost fully compatible with SQL Server. It includes SQL Agent, cross-database queries, linked servers, CLR, Database Mail and Service Broker.

It is the usual choice when you move an on-premises instance that needs these server-level features with few changes ("lift-and-shift"). MI has General Purpose and Business Critical tiers. The **next-gen General Purpose** upgrade (storage on Azure Elastic SAN, flexible memory) is GA (generally available).

**SQL Server on an Azure VM** is normal SQL Server on a rented virtual machine (IaaS). You get the operating system, every feature and any version (including SQL Server 2025). You also get your own disk layout and patching (with help from the SQL IaaS Agent extension).

You are also responsible for high availability, backups and storage tuning. Choose it when you need something a managed service will not give you. Examples are an outside agent on the operating system, a feature MI does not have, or control of the exact version.

**A worked example: Friday at 20:03 on each option.** The same 900 random inserts a second, before the key fix (a description, not a benchmark test):

| Option | What fills up first | Why |
|---|---|---|
| DTU Standard S3 (what happened) | Log rate | The mixed DTU share includes a small log rate limit |
| vCore General Purpose | Log write time, then data IO | Every commit and every page not in memory goes to remote storage |
| vCore Business Critical | Later, but splits still flood the log | Local SSD makes each log write faster; it does not make fewer of them |
| vCore Hyperscale | Later again, and scaling up is quick | The log service sets the write limit; pages not in cache come from page servers |

Every row still pays for the random key. The tier only decides how long you can hide that.

> **Boundary check:** no tier changes how the data is written. Every scale change ends with a short connection drop. So whatever you choose, the application must retry after temporary errors. Limits differ by tier, hardware and region. Check the current resource-limit pages before you quote any number in a design review.

**Edge cases and exceptions:**

- **The free readable secondary only helps if you ask for it.** On Business Critical (and Premium), reports must connect with `ApplicationIntent=ReadOnly`. Without it, they go to the primary like everything else.
- **Serverless auto-pause and connection pools.** Health checks or a connection pool's keep-alive messages can stop a General Purpose serverless database from ever pausing. Then you pay for a database you thought was asleep. Check what connects before you count on the savings.
- **Going back from Hyperscale is limited.** Moving back to General Purpose has conditions and time limits, so check the current docs. Treat it as one-way unless you have confirmed otherwise.

> **Mini-challenge:** the finance team wants to run a 20-minute merchant revenue report every morning on live order data, without slowing checkout. Which deployment feature do you use, and on which tier?
>
> <details><summary>Answer</summary>
>
> A readable replica. On Hyperscale (ShopScale's choice), add a **named replica** sized for reports. It reads from the same page servers, so no data is copied and it has its own buffer pool. On Business Critical, the included readable secondary with `ApplicationIntent=ReadOnly` would also work. If you run the report on the primary, it pulls rarely used pages through checkout's buffer pool every morning.
>
> </details>

### The AZ-style decision matrix

Here is the table you would draw in an AZ-305 exam answer or a design review. Prices are not given because they change. The order from cheap to expensive is what matters.

| Requirement | DTU (Standard or Premium) | vCore General Purpose | vCore Business Critical | vCore Hyperscale | Managed Instance | SQL Server on Azure VM |
|---|---|---|---|---|---|---|
| Choose CPU, memory and storage separately | No, one mixed number | Yes | Yes | Yes | Yes | Yes, plus VM and disk choice |
| Fastest commits and page reads | Premium tiers are good | Remote storage, slower | **Best**, local SSD | Good for data used often; other reads go to page servers | Depends on tier | Depends on your disks |
| Very large databases, tens of TB | No | Limited | Limited | **Yes**, very large | Instance storage limits | Yes, you manage it |
| Fast scale up and down | Online, short drop | Online, short drop | Online, slower for big DBs | **Fast**, no data moves | Slower, instance operations | VM resize, you manage it |
| Readable replicas for reporting | Premium has one | No | One free readable secondary | **HA and up to 30 named replicas** | Business Critical has one | You build availability groups |
| Instance features: Agent, cross-DB, CLR | No | No | No | No | **Yes** | **Yes** |
| OS access, any version, outside agents | No | No | No | No | No | **Yes** |
| Scale to zero for idle databases | No | Serverless with auto-pause | No | Serverless, auto-pause unconfirmed | No | Stop the VM |
| Reuse SQL Server licences | No | Azure Hybrid Benefit | Azure Hybrid Benefit | Azure Hybrid Benefit | Azure Hybrid Benefit | Yes |
| Can move back to DTU later | n/a | Yes | Yes | **No** | n/a | n/a |

And here is the same thinking as a decision chart:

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

*DTU is not an end point in the chart. It is still fine for small, simple, steady databases. But for anything you will tune, the separate settings of vCore are worth having.*

**A worked example: three ShopScale databases go through the chart.**

- **Checkout** answers "no" to OS access and instance features. Then it answers "yes" to large, fast-growing data with scaling for sale nights. Result: **Hyperscale**.
- **The merchant-portal test database** is used only in office hours. It goes down to "idle for long stretches?". Result: **General Purpose serverless**.
- **The on-premises order warehouse** stops at "instance features", because it has SQL Agent jobs and cross-database queries. That points to **Managed Instance**, unless you are willing to move those jobs and queries elsewhere. [Chapter 10](#db-cloud-migrations/h-choosing-the-target-hyperscale-or-managed-instance) weighs exactly that choice.

> **Boundary check:** the chart chooses a *type*, not a size. It will not tell you vCores, memory or log rate. Choose the size from the waits and resource percentages you measured. Go through the chart again when the workload changes, not just once per company.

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

*Hyperscale is the only fully managed option in the top-left: very large data with almost no storage work for you.*

> 🔗 **Deep dive:** the Azure Infrastructure track covers the parts of this decision that are not about the storage engine. See [Databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first) for failover groups and geo-replication (copies in other regions). See [Private endpoints and the DNS trap](#az-private-endpoints-dns) for networking. See the [Data](#az-cheatsheet/h-data) section of the AZ-305 cheat sheet for the other services. For Entra-only logins and managed identity to Azure SQL, see [Azure SQL: contained users for each identity](#sec-managed-identity/h-2-azure-sql-contained-users-for-each-identity).

### What ShopScale decided

You present the decision on Monday of week 2, as a short decision record:

- **Now (week 2):** fix the key first, because no tier makes random inserts cheap. Add a `bigint` identity clustered key. Keep the GUID as a non-clustered unique public reference. The migration is an expand and contract change, as in [Chapter 9](#db-schema-migrations). This week, a rebuild in a maintenance window (planned quiet time) is fine, because `dbo.Orders` still has only 18 million rows.
- **Then (week 2):** move the checkout database from DTU S3 to **vCore Hyperscale, provisioned compute, 8 vCores** (illustrative), with one HA replica. The reasons:
  - log speed is set by the log service, not by a DTU share;
  - compute can be scaled fast for sale nights;
  - named replicas can be added for reporting later;
  - the storage will not need a platform change at 50 billion rows.
- **Accepted trade-off:** no way back to DTU. Reading a page that is not cached means a network trip to a page server. So the pages in heavy use must fit in the compute node's memory and SSD cache.
- **Rejected:**
  - Business Critical: fastest, but its scaling and size limits would bring the same decision back within a year.
  - Managed Instance: checkout needs no instance-level features.
  - SQL Server on a VM: no reason to take on patching and HA.

  The **old on-premises SQL Server order warehouse** stays where it is for now. Moving it to Hyperscale is a job for [Chapter 10](#db-cloud-migrations).

Ashok asks his question again. You give him a comparison, not exact prices. The Hyperscale setup costs several times the S3 per month.

It is about the same as the S7 they moved to in the emergency, and far less than one more failed flash sale. He writes "illustrative" next to every number, which you like.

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

*The dates are placeholders. The order matters, not the days. First fix how the data is written, then change the platform, then prove it works under load.*

### Large writes, the log limit and partition switching

**Huge transactions make replicas fall behind.** A replica receives the log and replays it. One `UPDATE` of 10 million rows creates a burst of log, and readers on the copy see none of it until the commit arrives. So the copy stays stale for a long time. Change rows in small batches, commit each one, and pause when redo lag rises. Make the job safe to restart. If readers must see all new prices together, load them as a new version and flip one switch at the end.

**More storage doesn't mean more writing.** In Hyperscale you can add storage and read replicas. All writes still go through one primary, and its log rate has a limit. Replicas that fall behind can slow the primary further. Watch log rate and waits against the current limit for your hardware. Remove unused indexes, batch commits, and fix slow replicas. If one primary still isn't enough, split the data across databases.

**Partition switching needs matching shapes.** `ALTER TABLE ... SWITCH` moves a whole partition by changing only metadata, so it's very fast. It works only when source and target match: columns, indexes, constraints and filegroup. Indexes must be **aligned**, which means split in the same way as their table. One new index without that stops the monthly switch. A unique aligned index must include the partition column, which changes what "unique" means. Add the index to the staging table too, and run a switch test in the deployment pipeline.

### Checking the way back before you move tiers

Some platform changes are easy to start and hard to undo. Before you start, learn the exact way back: whether it exists, how long it is open and how long it takes.

Think of a train ticket. You check the refund rule before you pay, not after.

For Azure SQL Database, the rules differ by move:

| Move | Way back |
|---|---|
| General Purpose to Business Critical | You can change the tier back |
| DTU to Hyperscale | No direct return to DTU. Return to General Purpose first, with the limits below, then change to DTU |
| General Purpose to Hyperscale | Return to General Purpose only within 45 days, with conditions |

A database that was created as Hyperscale can't use that reverse move. The return copies data, so it takes longer for a large database. Check the current docs for the conditions, because they change.

Then prepare the move:

1. Restore a copy of a real database and move the copy.
2. Run your heaviest jobs on it, and measure time, log rate and cost.
3. Practise the return on the copy.
4. Move a small, less important database first.
5. Write down the date when the return window closes.
6. Decide before that date, using numbers you agreed at the start.

The mistake is to wait for a full business cycle that is longer than the window. A yearly job may run after the door has closed, so test it on the copy.

### Proving that a restore brings the business back

A database that starts after a restore proves only that the files are readable. The business needs much more than one green light.

Think of a spare car key. It opens the door, but you still need fuel to drive.

A useful restore test asks a real user to do real work. For example, they find yesterday's order, print an invoice and add a test payment in an isolated setup.

Check these parts, which a database backup often misses:

- files and documents, queues and other databases, all from a similar moment;
- logins, permissions, certificates, keys and settings;
- jobs that must not send real email or payments during the test;
- systems you need for the restore, which may also be down on the real day.

Then make the test harder. Let a different person follow the written steps. Start a clock, and compare the time with the **recovery time** that the business expects. Compare the newest record with the **recovery point**, the amount of data they accept to lose.

This table shows one result, for illustration.

| Check | Target | Result |
|---|---|---|
| User can create an order | 2 hours | 3 hours 20 minutes |
| Data lost | 15 minutes | 8 minutes |

The first row fails, even though the restore "worked". Write the gap down, give it an owner and test again. The mistake is to let the same expert run the same small test every month.

### Keeping write-once records out of the busy database

Some data is written on every request and almost never read, such as an audit trail. If it sits beside live orders, it shares the same log, memory and storage.

Think of keeping ten years of receipts on your kitchen table. You still cook there, but badly.

In a busy database, these records use log write capacity, make indexes and backups larger, and fill memory during rare searches.

First ask what the record is for:

1. Must it be saved in the **same transaction** as the change? A legal proof may need this.
2. Who reads it, how fast must the answer be, and for how long must you keep it?
3. Must nobody be able to change it?

If it must be atomic, write a small row in the database and move it out soon after. A common way is an **outbox**: a table that a background process empties into cheaper storage. Delete from it only after the target confirms the write.

This table compares two homes.

| Home | Good for | Watch out |
|---|---|---|
| Partitioned table in the database | Recent records you search often | Still uses database capacity |
| Blob storage with an immutability policy | Long keeping, hard to change | Searching needs another tool |

Keep the last weeks close and older records in cheap storage. Test that you can still find one person's history.

The mistake is to send audit records to storage without checking for gaps. Count records at both ends each day.

## Boundaries, trade-offs and anti-patterns

### When to use it

Knowing the storage engine helps when a problem is about **IO, memory or the log**, not about the plan of one query:

- **Tables with many writes.** Orders, ledger entries, events and audit logs. The clustering key decides whether inserts are added in order at the end or written in random places. That choice is very hard to change later.
- **Workloads limited by the log.** You may see `WRITELOG`, `LOG_RATE_GOVERNOR` or a high `avg_log_write_percent`. Then think about how much log each transaction creates. Causes are splits, wide rows, too many indexes, and one commit per row.
- **Workloads limited by memory.** A falling page life expectancy and `PAGEIOLATCH_*` waits mean the pages in heavy use do not fit in memory. Fuller pages, shorter rows and a better key are often cheaper fixes than more memory.
- **Platform choices.** DTU or vCore, and General Purpose, Business Critical or Hyperscale, are choices about storage design. Make them knowing where pages and log records are stored.

### When NOT to use it

- **Do not start with internals when one query is slow.** If one report takes 30 seconds, read its execution plan first ([Chapter 3](#db-execution-plans)). Looking at pages is for problems that affect the whole system.
- **Do not tune pages you cannot control in Azure SQL Database.** There you cannot place files, size the log or set VLF counts. Work on log creation rate, row width, key design and number of indexes instead.
- **Do not make fragmentation the goal.** On modern storage, a fragmented index with full pages that fits in memory is usually fine. Low **page density** (half-empty pages) is the expensive part. Rebuilding every index every night "because fragmentation" uses a lot of log, IO and maintenance time for little gain.
- **Do not pick Hyperscale for a small, steady database** just because it sounds modern. General Purpose is cheaper and simpler when you do not need Hyperscale's size, replicas or fast scaling.

> **Why Azure SQL Database, and not SQL Server on a VM?** On a VM, you could place the files and size the log yourself. For a team that studies pages, that sounds good. But you'd also patch Windows and SQL Server, and build the availability group. A shop that is six weeks old needs that time for other work. **I'd change when** a vendor needs one certain version, or software on the same machine. [Duel in detail](#why-sql/h-a-managed-service-or-sql-server-on-a-vm)

### Hard boundaries and costs

| Boundary | Value or behaviour | Why it matters |
|---|---|---|
| Page size | 8 KB, 96-byte header, 8,060 bytes max in-row | Wide rows mean fewer rows per page and more IO |
| Extent | 8 pages, 64 KB | The unit of space given out, and used by many read-ahead choices |
| Clustering key | Copied into every non-clustered index | A wide or random key makes every index bigger |
| Commit | Waits for the log write, not the data page | Many tiny transactions are limited by log speed |
| Log reuse | Blocked by open transactions, backups, replicas, CDC | One forgotten transaction can fill the log |
| DTU | One mixed limit; the first resource to fill up slows you down | You pay for CPU you cannot use when log IO is the limit |
| Hyperscale | No direct return to DTU; moving back to General Purpose is limited | A one-way door for most teams |
| Hyperscale cold reads | Go to page servers over the network | Pages in heavy use must fit in compute memory and local cache |
| GP serverless auto-pause | First connection after a pause waits for restart | Never use it where speed matters |
| Managed Instance | Works as a whole instance, in your VNet | Management actions are slower than for a single database |
| SQL Server on a VM | You own patching, HA, backups, disk layout | More control means more operations work |

> **Watch out!** "Shrink the database to get space back" after a big delete is a well-known bad practice on SQL Server. `DBCC SHRINKFILE` moves pages from the end of the file into gaps. This **fragments every index it touches** and creates a lot of log. If you must shrink, do it once, on purpose, and rebuild afterwards. In Azure SQL Database, check whether the space even costs enough to matter.

> **Mini-challenge:** a team wants a nightly job that rebuilds every checkout index that is over 30% fragmented. Their pages are 97% full and fit in memory. Do you approve it?
>
> <details><summary>Answer</summary>
>
> Not as it is. A full index that fits in memory hardly suffers from fragmentation, because reads come from the buffer pool, not from disk in key order. Rebuilding everything every night uses log rate, IO and maintenance time for almost no gain. Track how full the pages are instead. Rebuild only the indexes whose pages have become emptier, or whose scans you have measured getting slower.
>
> </details>

## Cross-engine comparison

"PostgreSQL has no clustered index," says Nisha. "So my tables can't have your problem."

"Then random keys don't hurt you?" asks Kiran.

Nisha thinks for a moment. "They do. My primary key is an index too, and that one splits."

Here is the same order, stored in three ways.

| Concept | Azure SQL / SQL Server | PostgreSQL (Azure Database for PostgreSQL flexible server) | Azure Cosmos DB for NoSQL |
|---|---|---|---|
| Unit of storage | 8 KB page, 64 KB extent | 8 KB page (block) in 1 GB segment files | JSON item, up to 2 MB (check the current limits page) |
| Table layout | Heap, or clustered B+ tree sorted by key | **Always a heap**; indexes are separate | Items grouped by **logical partition** (partition key value) |
| Row address | RID (file, page, slot) or clustering key | **ctid** (block, line pointer) | Partition key plus `id` |
| Large values | Row-overflow and LOB pages | **TOAST**: values over about 2 KB are compressed or moved out of line | Whole item stored together |
| Memory cache | Buffer pool | `shared_buffers` plus the OS page cache | Managed by the service per replica |
| Journal | Transaction log, VLFs, LSNs | **WAL** in 16 MB segments by default, LSNs | Replicated write log per partition, managed |
| What holds the journal back | `log_reuse_wait_desc`: transactions, backups, replicas | Replication slots, long transactions, `wal_keep_size`, archiving | Not shown |
| Updates | In place where the row fits | **New row version** written; old one cleaned by VACUUM | Whole item replaced, new version |
| Sequential keys | `identity`, sequences, sequential GUIDs | `bigint` identity, `uuidv7()` in PostgreSQL 18 | Not relevant: distribution is by partition key hash |
| Unit of scale | One database or replica set | One server, or an elastic cluster (Citus) | **Physical partitions**: up to 50 GB and 10,000 RU/s each |

### PostgreSQL: heaps, tuples and WAL

**In plain English:** PostgreSQL uses boxes of the same size as SQL Server but packs them differently. It never changes a row in place: a change writes a new copy.

PostgreSQL's page is also **8 KB** by default. It has a 24-byte page header. A list of **line pointers** (small pointers to rows) grows down from the top.

Tuples (row versions) grow up from the bottom. Each tuple has a **23-byte header** with the MVCC fields (`xmin`, `xmax` and others). MVCC (keeping several versions of a row) uses them to decide which transactions can see the tuple.

A tuple's physical address is its **ctid**: block number and line pointer number.

The big difference from SQL Server: **every table is a heap**. There is no clustered index. Every index, including the primary key, is a separate structure whose entries point to ctids.

The `CLUSTER` command puts a table in order once, but it does not keep that order as rows change. PostgreSQL 19 adds `REPACK`, including a `CONCURRENTLY` option, to rewrite tables with less disruption.

The second difference: an `UPDATE` does not change a row in place. It writes a **new tuple version** and marks the old one as dead for future transactions. For example, a payout becomes `SETTLED`. Now the table holds the row twice, until somebody cleans up. Sometimes no indexed column changed and the same page has space.

Then PostgreSQL can do a **HOT** (heap-only tuple) update, which does not touch any index. So a lower `fillfactor` on PostgreSQL tables with many updates is a real design tool, not a temporary fix. **VACUUM** cleans up dead tuples. [Chapter 5](#db-postgres-mvcc) is all about that.

The journal is the **WAL** in `pg_wal`, written in segments (files of 16 MB by default). `shared_buffers` is PostgreSQL's own cache, and the operating system's page cache sits below it, so a page can be cached twice.

The **checkpointer** and **background writer** do the jobs of SQL Server's checkpoint and lazy writer. With `full_page_writes` on, the first change to a page after each checkpoint writes the **whole page** to WAL. This protects against half-written (torn) pages.

So random-key inserts also create a lot of WAL in PostgreSQL: each newly touched page adds a full 8 KB copy to the log.

Two PostgreSQL 18 changes matter here. The first is the new **asynchronous IO** system, which can read without waiting (`io_method` = `worker` by default; `io_uring` cannot be set on flexible server for version 18). The second is the built-in **`uuidv7()`** function.

It creates time-ordered UUIDs that sort in order in PostgreSQL's byte-by-byte `uuid` sorting. `initdb` now also turns on **data checksums** (error checks) by default.

**The everyday analogy:** a bank passbook. A clerk never rubs out a line. A change is a new line, and the old one is crossed out. Reading is easy because all the history is there. The book just fills up faster, and someone has to tidy it (VACUUM).

**A worked example: one ledger update, two outcomes.** Nisha's payout job sets `status = 'SETTLED'` on one `ledger.entries` row:

| | HOT update possible | HOT update not possible |
|---|---|---|
| Condition | `status` isn't indexed, and the page has free space | `status` is indexed, or the page is full |
| New tuple goes to | The same page | Any page with room |
| Index entries written | None | One per index on the table |
| WAL | The new tuple, plus a full 8 KB page image if it's the first change since the last checkpoint | The same, plus every index change |

> **Boundary check:** HOT only helps updates that change no indexed column and fit on the same page. Inserts get no help from it. If every update on a table changes an indexed column, all the indexes are updated on every change.

**Edge cases and exceptions:**

- **WAL jumps just after each checkpoint.** With `full_page_writes` on, the first change to each page writes an 8 KB copy. A random-key workload that touches many pages right after a checkpoint creates a burst of WAL. Checkpoints further apart reduce this, but crash recovery takes longer.
- **`gen_random_uuid()` keys hurt here too.** They spread inserts all over the primary key index, just as `NEWID()` does in SQL Server. Prefer `bigint` identity or `uuidv7()`.

### Cosmos DB: no pages to tune

Cosmos DB hides pages completely. You store JSON **items** in a **container**. Each item's **partition key** value decides its **logical partition** (the group of items with the same key value).

The service puts logical partitions into **physical partitions** (real servers). Each physical partition is a replica set (four copies in a region) with its own storage engine and its own share of the throughput you paid for.

Microsoft's published research says this engine is designed for fast writes, keeps data as a log, and indexes every property of every item automatically by default.

The limits that matter:
- A **logical partition holds up to 20 GB** and in practice gets **up to 10,000 RU/s**.
- A **physical partition holds up to 50 GB** and serves **up to 10,000 RU/s**.

Every read and write has a price in **request units** (RU). An RU combines CPU, IO and memory into one unit, a bit like DTU but per operation.

**The everyday analogy:** a post office sorting room. Each letter's postcode (the partition key) decides which slot it goes in. Each sorter (a physical partition) looks after a set of slots. You never see the shelves. You only see how fast your letters move, and you pay per letter.

**A worked example: reading a cart in two ways.** Take a point read of a 1 KB cart by `id` and full partition key. This is the cheapest operation in Cosmos DB, about 1 RU. Now take a query on `userId` alone, with no partition key. It must ask every physical partition to find the same cart.

Its cost grows with the number of partitions. Same item, same bytes, very different cost. [Chapter 7](#db-cosmos-partitioning/h-point-reads-queries-and-writes-the-price-list-you-must-memorise) has the full price list.

> **Boundary check:** "no pages to tune" does not mean "no limits". The 20 GB limit of a logical partition is fixed. When one partition key value reaches it, writes for that value fail. Item size is limited too (check the current limits page). So a cart or order document that keeps growing will one day hit the limit.

**Edge cases and exceptions:**

- **One huge tenant (customer) fills one logical partition.** With a `/merchantId` key, merchant 40017's whole history sits in one 20 GB box. Hierarchical (multi-level) partition keys remove that limit by also splitting on a second value. See [hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys).
- **Indexing everything makes writes cost more.** Every indexed property adds to the RU cost of each write. The default "index everything" setting is easy, but not free.

The storage lesson is the same here. There is no clustering key to get wrong, but the **partition key** has a similar role. A key that sends most writes to one place gives you a hot (overloaded) partition, like the busy last page.

A key that spreads one user's data everywhere makes every query go to all partitions (fan out). [Chapter 7](#db-cosmos-partitioning) is about that choice.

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

*PostgreSQL keeps data and indexes apart and keeps row versions. Cosmos DB keeps items whole and spreads them by key. Neither one has SQL Server's idea that "the table is the index".*

> **Mini-challenge:** make the same random-key mistake (a random UUID as the key, 900 inserts a second) on each engine. Where does it hurt, and how?
>
> <details><summary>Answer</summary>
>
> **SQL Server:** splits in the middle of the clustered index, a flood of log, and a buffer pool of half-empty pages. **PostgreSQL:** the heap itself just adds rows at the end. But the primary key B-tree gets random inserts and splits, and after a checkpoint each newly touched index page adds a full page copy to WAL. **Cosmos DB:** almost nowhere. A random `id` is fine, because the partition key decides where data goes, and a good partition key *should* have many different values. The same kind of mistake there is a bad partition key, not a random `id`.
>
> </details>

> 🔗 **Deep dive:** [Azure Cosmos DB: logical and physical partitions](#sd-replication-sharding/h-azure-cosmos-db-logical-and-physical-partitions) introduces how these partitions behave under load. [Which Azure service for which model](#sd-storage-engines/h-which-azure-service-for-which-model) helps you choose an engine for each shape of data.

## Scripts and Azure tuning

These scripts let you see pressure, pages, memory and log health on your own system. Then they show how to tune.

> [!TIP]
> Read the wait types before you buy a bigger server. They tell you what you are short of.

### 1. Resource pressure in Azure SQL Database

The first query in any incident: which resource is full, in 15-second steps for the last hour.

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

`'SAMPLED'` is a good default on big tables. `'DETAILED'` reads every page and every level, so use it only on test databases or at quiet times.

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

`avg_free_bytes_per_page` shows Rahul's point clearly. On a random-key index you will see thousands of bytes of empty space in every cached page.

### 4. Looking inside one page

`DBCC PAGE` is not available in Azure SQL Database. `sys.dm_db_page_info` (SQL Server 2019 and later, and Azure SQL) returns a page's header in a safe, documented way.

```sql
-- Find the first leaf page of the clustered index, then read its header
SELECT TOP (1) pa.allocated_page_file_id, pa.allocated_page_page_id
FROM   sys.dm_db_database_page_allocations(DB_ID(), OBJECT_ID(N'dbo.Orders'), 1, NULL, 'DETAILED') AS pa
WHERE  pa.page_type_desc = N'DATA_PAGE' AND pa.page_level = 0;

SELECT page_type_desc, slot_count, free_bytes, prev_page_page_id, next_page_page_id, page_lsn
FROM   sys.dm_db_page_info(DB_ID(), 1, 4112, 'DETAILED');   -- file 1, page 4112 from above
```

### 5. Catching page splits

Splits in the middle of an index show up in the log as `LOP_DELETE_SPLIT` records. An Extended Events session (a light tracing tool) on the `transaction_log` event, filtered to that operation, counts them per index without much extra load.

This shows only the general form: event field names change between versions, so check the current docs.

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

A cheaper but rougher measure is `leaf_allocation_count` in `sys.dm_db_index_operational_stats`. It counts new leaf pages (end-of-index and middle splits together).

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

Expect the GUID table to need clearly more pages that are less full, and to have created more log. Measure the log with `sys.dm_db_log_space_usage` before and after each run, one table at a time.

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

This is the week-2 change for `dbo.Orders` (`dbo.OrderLines` follows the same pattern). With 18 million rows, ShopScale did it in a maintenance window. With billions of rows you would use the online expand-and-contract method in [Chapter 9](#db-schema-migrations).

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

`ONLINE = ON` for index operations is available in Azure SQL Database and Enterprise edition of SQL Server. `OPTIMIZE_FOR_SEQUENTIAL_KEY` protects the new busy last page from long queues for the page lock (latch) on sale nights.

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

The database's diagnostic setting may send metrics to Log Analytics. Then this KQL (Azure's log query language) shows log pressure next to CPU. The metric names show only the general form, so check the current docs:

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

"Twelve points," says Amit. "Where do I start?"

"With the first," says Rahul. "The other eleven are easier when that one is right."

- [ ] Every large table with many writes has a **short, always-increasing clustering key**, or a written reason for something else.
- [ ] GUIDs used as public IDs are in a **non-clustered unique index**, not in the clustered key.
- [ ] `OPTIMIZE_FOR_SEQUENTIAL_KEY` is on for indexes where many users insert at the end at once.
- [ ] Page fullness of the top 20 indexes is checked every week. Anything under about 70% has an owner and a plan.
- [ ] Transactions commit in sensible batches. Bulk jobs do not commit row by row.
- [ ] Alerts exist when `avg_log_write_percent`, `avg_data_io_percent` or `avg_cpu_percent` is above 80% for 5 minutes.
- [ ] `log_reuse_wait_desc` and the oldest open transaction are in the on-call runbook (instruction sheet).
- [ ] On SQL Server and MI, VLF counts are checked after any big log growth. The log is sized in advance.
- [ ] The deployment model decision is written down: tier, compute size, why, and what would make you change it.
- [ ] Serverless auto-pause is never turned on for a database where speed matters.
- [ ] Moves to Hyperscale are treated as one-way and approved that way.
- [ ] Load tests run at 1.5 times the expected peak before every planned sale.

## War stories

> **War story:** *The log that would not shrink.* A team's SQL Server log grew to 400 GB over a weekend and filled the disk. Shrinking did nothing. `log_reuse_wait_desc` said `ACTIVE_TRANSACTION`. A developer had opened a transaction in a query window on Friday afternoon to "test an update", and then went home. No VLF after that could be reused. **Lesson:** check `log_reuse_wait_desc` before you touch the log, and set an alert for transactions older than a few minutes. The person who left the window open did not cause the outage. The missing alert did.

> **War story:** *Twelve thousand VLFs.* An on-premises order database had its log set to grow by 1 MB at a time, the default in an old template. After years of growth it had over 12,000 VLFs. A normal failover took 40 minutes, because recovery processed the log one VLF at a time. The team resized the log in a few large steps at a quiet time, and recovery went back to seconds. **Lesson:** size logs in advance and use large, fixed growth steps. This is one of the old warehouse checks on ShopScale's [Chapter 10](#db-cloud-migrations) migration list.

## Interview corner

Say your own answer aloud first. Then compare.

**Q1. What happens, at the storage level, between `INSERT` and "commit succeeded" in SQL Server?**

The engine finds the right leaf page for the key, and reads it into the buffer pool if needed. It writes log records for the change into the log buffer in memory. It changes the page in memory and marks it dirty.

At commit, it writes the log buffer to the log file and waits for that write (`WRITELOG`). Only then does the client hear "committed". A checkpoint or the lazy writer writes the dirty data page later.

The write-ahead rule makes sure the page cannot reach disk before its log records. More in [Tier 1](#db-interview-tier1).

**Q2. Why is a random GUID a poor clustered key for a high-insert table?**

Each insert goes to a random leaf page. So it needs a random read, makes a random page dirty, and often splits the page in the middle. The split moves half the rows and logs all of it.

The index ends up with pages 50–70% full and almost fully out of order. So the buffer pool fills with half-empty, random pages. The 16-byte key is also copied into every non-clustered index.

A short, always-increasing key avoids all of that. The price is a possible busy last page, which `OPTIMIZE_FOR_SEQUENTIAL_KEY` reduces. [Chapter 2](#db-indexing) compares sequential GUIDs and ULIDs.

**Q3. Business Critical or Hyperscale for a growing OLTP database?**

Business Critical puts data and log on local SSD, with an availability group of four replicas. It gives the fastest disk access, fast failover and a free readable secondary. But scaling and maximum size are limited by the node.

Hyperscale splits compute from page servers and a log service. It gives very large databases, fast scaling (no data moves), snapshot backups and up to 30 named replicas. The price is network trips for pages not in cache, and no way back to DTU.

I would choose Business Critical for a database where speed is critical and the size limit is known. I would choose Hyperscale when growth or read scaling is the main need. [Tier 3](#db-interview-tier3) has the full scenario.

**Q4. A database's log keeps growing. Where do you start?**

Start with `sys.databases.log_reuse_wait_desc`. It tells you what is holding the oldest active VLF: a missing log backup, an open transaction, a slow replica, replication or CDC (change data capture). Then find the oldest open transaction with `sys.dm_tran_active_transactions`.

Only after you remove the blocker does shrinking the log make sense. Then grow it again in large, planned steps to keep the VLF count reasonable. See [Tier 2](#db-interview-tier2).

## Check your understanding

**1. A session waits on `WRITELOG`. Is it waiting for its data page to reach disk?**

<details><summary>Answer</summary>

No. It is waiting for its log records to be saved. A checkpoint or the lazy writer writes the data page later. Commit time is log time.

</details>

**2. What happens if you rebuild `PK_Orders` with `FILLFACTOR = 80` but keep the `NEWID()` key?**

<details><summary>Answer</summary>

Splits stop for a while, because each page has 20% free. The next inserts fill that space and splits start again. Then you must keep rebuilding, and every page, scan and the memory used stay bigger for good. It is a temporary patch, not a fix.

</details>

**3. Why does a 16-byte clustering key make every non-clustered index bigger?**

<details><summary>Answer</summary>

Because each non-clustered index row stores the clustering key as its pointer back to the row. A `uniqueidentifier` adds 16 bytes per index row. A `bigint` adds 8 and an `int` adds 4.

</details>

**4. The log on a SQL Server keeps growing and `log_reuse_wait_desc` says `ACTIVE_TRANSACTION`. Do you shrink the log first?**

<details><summary>Answer</summary>

No. First find and end the oldest open transaction. Until it is gone, no VLF after it can be reused, and shrinking does nothing. Then, if needed, shrink once and grow again in large planned steps.

</details>

**5. Checkout needs very fast responses and has a known size limit. The events store grows without limit and needs replicas for reports. Which tiers?**

<details><summary>Answer</summary>

Business Critical for the first (local SSD, fast failover, a free readable secondary). Hyperscale for the second (page servers, fast scaling, named replicas). You accept that you cannot go back to DTU, and that pages not in cache come from page servers.

</details>

**6. PLE drops sharply and `PAGEIOLATCH_SH` is the main wait, but CPU is at 40%. What is the cheapest first fix to look for?**

<details><summary>Answer</summary>

Fewer pages: fuller pages, shorter rows, a better clustering key, or removing unused indexes. The pages in heavy use do not fit in memory. Making them smaller is usually cheaper than buying more vCores. Buying more memory is still a fair temporary fix.

</details>

## Key takeaways

1. **Everything is a page.** 8 KB pages in 64 KB extents. Rows per page is a speed number.
2. **A table is either a heap or a B+ tree.** A clustered index *is* the table, and its key is copied into every other index.
3. **The buffer pool is the desk, the log is the ledger.** Commits wait for the log. Data pages are written later. A dirty page must be written before it can leave memory.
4. **Random keys cost you three times:** page splits that flood the log, half-empty pages that waste memory, and long keys in every index.
5. **Read the waits before you make the server bigger.** `LOG_RATE_GOVERNOR` and `WRITELOG` mean the log. `PAGEIOLATCH` means memory and IO. DTU hides which one you are short of.
6. **The deployment model is a storage choice.** General Purpose uses remote storage. Business Critical uses local SSD and replicas. Hyperscale uses page servers and a log service. vCore is recommended, and you cannot go back from Hyperscale to DTU.
7. **PostgreSQL and Cosmos DB solve the same problem in other ways:** heaps with row versions and WAL, or JSON items in partitions priced in RUs.

## Next steps

- [Chapter 2 · Indexing mastery: clustered, non-clustered, covering and filtered](#db-indexing)
- [Chapter 3 · Reading execution plans and killing performance killers](#db-execution-plans)
- [Database internals and latency cheat sheet](#db-cheatsheet)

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
- Microsoft Learn: [Automated backups in Azure SQL Database](https://learn.microsoft.com/azure/azure-sql/database/automated-backups-overview) and [Restore a database from backups](https://learn.microsoft.com/azure/azure-sql/database/recovery-using-backups)
- Microsoft Learn: [Reverse migrate a database from Hyperscale](https://learn.microsoft.com/azure/azure-sql/database/reverse-migrate-from-hyperscale)
