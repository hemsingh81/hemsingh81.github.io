---
title: Chapter 5 · Delta Lake, Unity Catalog and streaming pipelines
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: How the Delta transaction log turns a folder of Parquet files into an ACID table on ADLS Gen2, how optimistic concurrency, time travel, VACUUM, deletion vectors, OPTIMIZE, liquid clustering and predictive optimization really work, how Structured Streaming handles triggers, checkpoints, watermarks, exactly-once sinks and real-time mode, how Auto Loader and Lakeflow Spark Declarative Pipelines build the medallion layers with expectations, and how Unity Catalog, UniForm, managed Iceberg and OpenSharing give every table an owner, a history of where its data came from and a way for others to read it.
---

"Show me the orders table exactly as it was at quarter close," says the auditor. That was 24 days ago, and the table has been rewritten every night since then. Somebody in the room smiles: "That's easy." After this page, you can say how far back a Delta table really remembers. You can also let two jobs write to one table safely, count sales that arrive late, and give every table an owner.

## Learning objectives

After reading this page, you'll be able to:

- Explain how the Delta transaction log protects readers and writers.
- Use time travel, and explain its two retention limits.
- Choose liquid clustering, OPTIMIZE and schema settings.
- Explain what gives exactly-once results in streaming.
- Give each table an owner and access rules in Unity Catalog.

## In short

A data lake is cheap file storage for large data. A lake without a table format is just a shared folder. Every reader sees whatever files are there at that moment.

That works while one script writes one folder at night. It fails the first time two jobs write the same folder at once. This happens to OmniRetail Data in month 4.

**Delta Lake** fixes this with one idea: **a table is the list of files named in its transaction log, not the files sitting in the folder**.

- Every change first writes new Parquet files (a column file format).
- Then it adds one small JSON record, a commit, to `_delta_log/`.
- A commit appears completely or not at all. So readers always see a complete version.
- Two writers that clash are handled by **optimistic concurrency** (work first, check at the end). One wins. The other checks whether the winner touched the same data, then retries or fails.

Everything else in this chapter is built on that log:

- **Time travel** reads an older version, but only while the old log records and data files exist. **VACUUM** deletes removed files after 7 days by default. It is not a long-term audit record.
- **Schema enforcement** rejects writes whose columns do not match. **Schema evolution** adds to the table on purpose. **Deletion vectors** mark deleted rows and do not rewrite files. **OPTIMIZE** joins small files.
- **Liquid clustering** replaces partitioning and ZORDER (older ways to arrange data) on Databricks. `CLUSTER BY AUTO` picks the keys. **Predictive optimization** (on by default for Unity Catalog managed tables) runs the upkeep. Learn ZORDER only so you can remove it.
- **UniForm** and **managed Iceberg** let Iceberg readers, such as Snowflake and Trino, read the same files. Iceberg is another open table format.
- **Structured Streaming** treats a stream (data that keeps arriving) as a table that keeps growing. Checkpoints record progress. Watermarks decide how long to wait for late events. A Delta sink (target) gives exactly-once results. **Real-time mode** (GA, fully released, on Databricks since 2026-03-19) brings pipelines that use Kafka down to milliseconds.
- **Auto Loader** picks up each file exactly once. **Lakeflow Spark Declarative Pipelines** (formerly Delta Live Tables) let you describe the medallion flow (bronze, silver, gold layers) with data quality rules called **expectations**.
- **Unity Catalog** adds owners, permissions, rules based on tags, and lineage (where data came from) for each column. **OpenSharing** (formerly Delta Sharing) shares tables without copying them.

Versions to remember, as of December 2026:

| Component | Current state |
|---|---|
| Apache Spark | 4.3.0 (2026-10-30). ANSI mode on by default. |
| Delta Lake (OSS) | 4.5.0 (2026-12-12), built for Spark 4.3, 4.2 and 4.1. Spark 4.0 is no longer supported. |
| Apache Iceberg | 1.12.0 (2026-09-30). Spec v3 is final; v4 is in development. |
| Liquid clustering | GA for Delta on DBR 15.4 LTS+, managed Iceberg on DBR 16.4 LTS+. |
| Unity Catalog ABAC | GA 2026-04-28, with a breaking change for views. |
| Catalog commits | GA 2026-05-08 (multi-table transactions). |
| Managed Iceberg and Iceberg v3 features | GA 2026-05-21. |
| Real-time mode | GA on Databricks 2026-03-19 (DBR 16.4+). In OSS Spark: stateless 4.1, stateful 4.3. |

> 🔗 **Deep dive:** this chapter assumes you know how Spark plans and runs a job. [Chapter 4](#de-spark-internals) covers that, including the 2 million small files it left behind. Delivery promises in general (at-least-once, idempotency, the "exactly-once" myth) are in [Exactly-once: the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version) in the Messaging track. This chapter applies them to Spark and Delta only.

## Words you need

| Word | Simple meaning |
|---|---|
| Table format | Rules that turn a folder of files into a real table |
| Transaction log | The list of every change to a table, in order |
| Commit | One change saved to the log, completely or not at all |
| Snapshot | The table as it was at one version |
| Concurrency | Two or more writers or readers working at the same time |
| ACID | All or nothing, rules hold, no half-done work is seen, saved means kept |
| Idempotent | Safe to repeat. The result is the same as doing it once |
| Upsert / `MERGE` | Update the row if it exists, else insert it |
| Retention | How long old data is kept |
| Streaming | Processing data as it arrives, not once a day |
| Checkpoint | A saved record of progress, or a summary of the table's state |
| Watermark | How late an event may be and still be counted |
| Compaction | Joining many small files into fewer big ones |
| Lineage | The record of where data came from and where it goes |

## The 6:00 AM pipeline failure

Five weeks, five problems. The first one looks like very good news.

### Month 4, Tuesday 05:52: two writers, one folder

The 5 TB daily orders job from month 3 is fixed. It finishes at 04:10 most nights. Anita's 7:00 AM dashboard for senior managers has been on time for three weeks.

On Tuesday it is not on time.

- At 05:52 the job that builds `gold.fact_sales` fails with `FileNotFoundException` on a file in the silver store sales folder, `abfss://silver@stomnilakeprod.dfs.core.windows.net/store_sales/`.
- The on-call engineer runs it again at 06:20 and it succeeds.
- At 07:00 the dashboard shows Monday's UK store revenue at **1.7 times** its usual level.
- At 07:08 the UK managing director emails congratulations to Vikram.
- At 07:15 Anita takes the dashboard down.

At 07:20 she is at your desk. "The UK had its best Monday ever, apparently. Vikram has already forwarded the congratulations. Tell me it's real." You open the store sales folder and count the files for Monday: 632.

A normal Monday has about 410. "It isn't real," you say. "And nothing in the platform could have known."

By 09:00 the cause is clear, and nobody did anything wrong. `silver.orders` has been a Delta table since week 1 ([Chapter 1](#de-elt-medallion)). But the store sales and returns that also feed `gold.fact_sales` still live in an older folder that nobody moved.

That store sales "table" is a folder of plain Parquet files, split by `order_date`, with two writers:

1. The main nightly store sales job. It rewrites yesterday's partition (part of the table) with dynamic partition overwrite.
2. A script that corrects returns, which Rahul wrote two years ago. It rewrites the same partition when late refunds arrive. It used to run at 01:00, long after the old nightly job finished. Last week the refunds feed changed to every hour. So on Monday night it ran at 04:00, while the main job was still writing.

Plain Parquet does not know that two writers exist:

```mermaid
sequenceDiagram
    participant Main as Nightly store-sales job
    participant Folder as Parquet folder on ADLS
    participant Ret as Returns-correction script
    participant Gold as fact_sales build
    Main->>Folder: delete old files for Monday
    Main->>Folder: start writing 412 new files
    Ret->>Folder: list files for Monday, sees 180 of Main's new files
    Ret->>Folder: delete those 180 files
    Ret->>Folder: write its own 400 files with corrections
    Main->>Folder: finish writing the other 232 files
    Gold->>Folder: list the folder at 05:50
    Folder-->>Gold: 232 of Main plus 400 of Returns
    Gold->>Folder: read a file Returns has just deleted
    Folder-->>Gold: FileNotFoundException
    Note over Gold,Folder: The 06:20 rerun reads both sets, so more than half of Monday is counted twice
```

*No locks, no versions, no "commit". Whatever is in the folder when you list it is the table.*

> **Key idea:** a Parquet folder has no idea of "the current version". A reader that lists the folder in the middle of a write sees part of one writer's files and part of another's. Every attempt to add locking to plain folders (marker files, "_SUCCESS" flags, a lock row in Azure SQL) fails sooner or later. The real fix is to stop asking the folder what the table is.

### 10:30: the decision to move to Delta

Silver orders and gold moved to Delta in week 1. But a few dozen older folders, written by scripts like Rahul's, were still plain Parquet. Nisha, the data platform lead, has wanted to finish the work ever since. By lunchtime Vikram approves her plan:

- convert every shared folder that is left to Delta, starting with tables that have many writers;
- register them in Unity Catalog, under the `omni` catalog, as managed tables;
- change the returns script into a `MERGE` (update-or-insert) that can safely run next to the main job.

The conversion takes two weeks. Then the month's other problems arrive, one each week.

### Week 2: the ZORDER job that never finishes

The silver orders table, Delta since week 1, is about 4 TB, split by `order_date`. After the conversions, Nisha's team adds a nightly `OPTIMIZE … ZORDER BY (store_id, customer_id)` to speed up the filters used by reports and the chatbot.

It runs for six hours. ZORDER rewrites every file in each partition it touches. So one late refund in an old partition rewrites that whole partition.

And when analysts start to filter by `channel`, changing the ZORDER columns means rewriting the whole table.

Nisha writes one line on the board: "ZORDER is a sort we pay for again every night. **Liquid clustering** is a sort we pay for once, a bit at a time."

### Week 3: the audit and the vanished history

Rekha, the governance and privacy lead, passes on a request from the external auditor. They want the orders table **exactly as it was at quarter close**, 24 days ago, to check it against the general ledger (the main accounts book).

"That's easy," someone says. "Delta has time travel."

```sql
SELECT SUM(net_amount_usd)
FROM omni.silver.orders TIMESTAMP AS OF '…quarter close…';
```

`DESCRIBE HISTORY` still lists the quarter close version. The query fails anyway, because the files that version points to are gone.

- In week 2 the ZORDER rewrites had doubled the table's storage.
- Someone wrote a clean-up script, with good intentions, to bring storage back down.
- The script turned off Delta's retention safety check and ran `VACUUM … RETAIN 24 HOURS`.
- Every nightly `MERGE` had replaced the files it touched. So the quarter close files were deleted in the first clean-up.

The script did what it was asked to do: cut storage. Nothing in the platform said that keeping old versions of this table mattered for an audit. Nothing stopped a script from turning the safety check off. (The table is rewritten every night. Even with the 7-day default, a 24-day-old version would have been gone.) The team rebuilds the number from bronze over three days. The auditor accepts it with a written finding (a recorded problem).

### Week 4: Saturday's lost sales

Sales events from the shop tills flow through **Azure Event Hubs** (a service that receives event streams) to a streaming job. That job feeds the "store pulse" dashboard: sales per store per 15 minutes. Regional managers watch it on Saturdays.

On Saturday, 14 stores in the north of England lose their network link for three hours. The tills keep selling and hold the events. At 14:10, three hours of events arrive at once.

The totals use a **30-minute watermark** and have already closed the time windows from 11:00 to 13:30. So Spark throws away the late events. The dashboard shows those stores with almost no sales all morning.

A regional manager calls Anita. "Have we closed 14 stores, and nobody told me?"

The events are not lost, because the bronze stream adds everything without a watermark. But the totals never see them.

### Week 5: "Who owns this table?"

The old Hive metastore (the old list of tables) holds about 1,400 tables. Rekha asks three questions for the privacy register:

- which tables contain customer email addresses;
- who can read them;
- which dashboards and models they feed.

Nobody can answer within a week. The recorded owner of a table is whichever service principal (an app's login identity) created it. Access is given on the storage account, so "who can read" means 63 people and 11 service principals. Lineage is only in people's memory.

### The review: why the system allowed it

You run the month 4 review with Nisha, Rekha and Rahul. Rahul starts by saying sorry for the returns script. You stop him. The script did what it was built to do for two years. The real causes:

- the folder let two writers in;
- the defaults kept files for only seven days;
- the watermark was set for Tuesday traffic, not Saturday network failures;
- the catalog never asked for an owner.

```mermaid
timeline
    title Month 4, one crisis per week
    section Week 1
        Tuesday 05.52 : Two writers corrupt the silver store-sales folder
        Tuesday 07.00 : UK revenue shows 1.7 times normal
        Tuesday 10.30 : Decision to move every remaining Parquet folder to Delta
    section Week 2
        Nightly : ZORDER on the 4 TB silver orders table runs for six hours
    section Week 3
        Audit : Time travel to quarter close fails after a 24-hour VACUUM
    section Week 4
        Saturday : Late POS events from 14 stores fall behind the watermark
    section Week 5
        Privacy register : Nobody can name owners, readers or lineage for 1400 tables
```

*Five signs of one gap: the lake had files, but no tables, no owners and no rules about time.*

These are the design goals you write on the whiteboard:

| Problem | Goal | Mechanism in this chapter |
|---|---|---|
| Two writers, one folder | Writers never damage each other's work; readers always see a complete version | Delta transaction log and optimistic concurrency |
| ZORDER rewrites everything | A data layout that is updated bit by bit and can change | Liquid clustering, `CLUSTER BY AUTO`, predictive optimization |
| Time travel gone for the audit | History that can be recovered, by type of table; audit history kept for years | Retention for each type of table, predictive optimization instead of one-off VACUUM scripts, `DEEP CLONE` (full copy) snapshots at period end |
| Saturday's late events | Late data is counted, sooner or later, and you can see it | Watermarks sized from evidence, plus a way to recalculate from bronze |
| No owners or lineage | Every table has an owner, policies and lineage | Unity Catalog, governed tags, ABAC and system lineage tables |

## Under the hood

This section explains the transaction log first. Then it covers table upkeep, streaming and Unity Catalog.

> [!WARNING]
> `VACUUM` removes old data files. After that, you can't time travel to versions that need them.

### Delta in one picture: a folder of files plus a ledger

**In plain English:** a Delta table is a folder of normal Parquet files plus a small diary of changes. The diary, not the folder, says which files belong to the table now. Every change is one new diary entry, so a reader can never see half a change.

**The everyday example:** think of an office that records who owns land. Fields and houses exist on the ground, but the office's record book decides who owns what. If someone builds a shed on your field and does not register it, the shed exists, but it is not officially there.

If the office records a sale, the sale is real from the moment it is written, however long the paperwork took.

A Delta table works the same way. The Parquet data files are the houses. The `_delta_log` folder is the record book.

A file that the log does not name is not part of the table, even if it is in the folder. A file that the log marks as removed is not part of the current version, even though it stays on disk until VACUUM deletes it.

Where the example is wrong: one clerk keeps a land record book. Delta's log has no clerk. Any writer may add the next entry. The rules for who gets to write it are in the concurrency section below.

```mermaid
flowchart TB
    subgraph tbl["omni.silver.orders on Azure Data Lake Storage"]
        subgraph log["_delta_log folder"]
            C0["00000000000000000000.json<br/>version 0: create table"]
            C1["... one JSON file per commit ..."]
            CP["00000000000000000420.checkpoint.parquet<br/>full state at version 420"]
            C2["00000000000000000421.json<br/>add 3 files, remove 2"]
            LC["_last_checkpoint<br/>points at version 420"]
        end
        subgraph data["Data files"]
            F1["part-0001.parquet<br/>live"]
            F2["part-0002.parquet<br/>removed at v421, kept for VACUUM"]
            F3["part-0003.parquet<br/>added at v421"]
            F4["part-0099.parquet<br/>orphan from a failed write"]
        end
    end
    LC --> CP
    CP --> C2
    C2 --> F1
    C2 --> F3
```

*The log decides what belongs. A job wrote `part-0099` and crashed before committing, so no reader ever sees that file.*

**A worked example: Tuesday again, on Delta.**

1. The main job writes its 412 files, which nobody can see yet. Then it commits version 421, which removes Monday's old files and adds the 412.
2. The returns script, now a `MERGE`, writes its corrected files and tries to commit 421.
3. It finds 421 taken. It checks that version 421 did not touch the rows it read, and commits as 422 (the concurrency section shows exactly this).
4. The 05:50 build reads one version and gets one complete Monday.

There is no `FileNotFoundException`, because nothing deletes a file that a version still names until VACUUM, days later.

Now compare the plain folder. It had 232 of the main job's files plus 400 of the script's. That is 632 files where about 410 belong.

So more than half of Monday was counted twice. The UK stores were mostly in the files that survived from both, so the UK tiles showed 1.7 times their usual revenue.

> **Limit check:** "the log is the table" is true only for writers that use the log. A Parquet reader pointed at the folder, an `azcopy` job (file copy tool) or a lifecycle rule (automatic file clean-up) does not know the log exists. It will read leftover and removed files, or delete files the log still needs. That is why OmniRetail made these tables Unity Catalog managed tables with no direct access by file path.

**Edge cases and exceptions:**

- **Leftover files cost money.** Files from failed writes (`part-0099`) stay in storage until VACUUM removes them. A job that fails every night for a week can leave terabytes behind. VACUUM's dry run mode (a practice run) tells you how much before you delete anything.
- **Readers that remember file lists.** An engine that caches a table's file list (some reporting connectors, outside Parquet readers) can show an old version. Read Delta tables through an engine that understands Delta, or through the catalog. Never read them through raw file paths.

### What is inside a commit

**In plain English:** each diary entry lists what changed: which files were added, which left, and a short summary of what is inside each new file. That summary lets a query skip most files without opening them.

Each commit is a JSON file with one item per line. Its name is the version number, padded with zeros to 20 digits. Each line is one **action**. The main ones are:

| Action | What it says |
|---|---|
| `protocol` | The lowest reader and writer versions and the table features needed. Older clients refuse tables they cannot handle safely. |
| `metaData` | Schema, partition columns and table properties. |
| `add` | A file joins the table, with **statistics**: row count, min, max and null count per column. |
| `remove` | A file leaves the current version. It stays on disk for time travel until VACUUM. |
| `txn` | An application ID and version number that make streaming retries safe to repeat. |
| `commitInfo` | Who, when and which operation: what `DESCRIBE HISTORY` shows. |

A shortened commit for the returns `MERGE` looks like this (shape only; real commits have more fields):

```json
{"commitInfo":{"timestamp":1767000000000,"operation":"MERGE","operationParameters":{"predicate":"[\"(t.order_id = s.order_id)\"]"},"readVersion":420,"isolationLevel":"WriteSerializable","isBlindAppend":false}}
{"remove":{"path":"order_date=2026-11-30/part-0002.parquet","deletionTimestamp":1767000000000,"dataChange":true}}
{"add":{"path":"order_date=2026-11-30/part-0003.parquet","size":268435456,"dataChange":true,"stats":"{\"numRecords\":1840022,\"minValues\":{\"store_id\":12},\"maxValues\":{\"store_id\":988},\"nullCount\":{\"store_id\":0}}"}}
```

Suresh looks for something that he knows from his databases. "Where's the index?"

"There isn't one," says Nisha. "Look at the `stats` on each `add`. You ask for `store_id = 40`. Delta skips every file whose range from lowest to highest value doesn't include 40."

This is **data skipping**. Liquid clustering exists to make those ranges narrow.

**A worked example: one store, two layouts.** Say `silver.store_sales` for one day has 400 files (illustrative).

- **Written in the order the data arrived:** every file holds tills from all stores. So almost every file's `store_id` range goes from about 1 to about 990. A query for store 40 skips almost nothing.
- **Clustered by `store_id`:** each file covers a narrow range, about 2 or 3 stores. The same query reads only a few files.

The data and the query are the same. The only difference is how narrow the ranges in the `add` actions are.

> **Limit check:** by default, statistics are collected only for the first 32 columns (`delta.dataSkippingNumIndexedCols`). So a filter on column 40 skips nothing. Put the columns you filter on early in the schema, or set the property. On Databricks you can also name them with `delta.dataSkippingStatsColumns`. And lowest and highest values cannot help a filter like `LIKE '%coffee%'`.

### Checkpoints: how a reader finds the current version quickly

**In plain English:** a checkpoint is a summary page: "here is every file in the table at version 420". A reader starts from the newest summary and reads only the few diary entries written after it.

**The everyday example:** the "balance brought forward" line on a bank statement. Nobody adds up every payment since the account opened. You start from last month's balance and add this month's lines.

Where the example is wrong: a bank never loses old statements. Old Delta log entries *are* removed after the log retention period. This is one of the two clocks that limit time travel.

Reading thousands of JSON files for every query would be slow. So from time to time the writer also makes a **checkpoint**. This is a Parquet file with the full state of the table at one version: every live file and the current metadata (details such as the schema). A small `_last_checkpoint` file points to the newest one.

OSS (open-source) Delta writes one every 10 commits by default, set by `delta.checkpointInterval`. Databricks manages this itself. Check the current docs for your runtime.

```mermaid
sequenceDiagram
    participant R as Reader
    participant L as _delta_log
    participant S as Data files
    R->>L: read _last_checkpoint
    L-->>R: newest checkpoint is version 420
    R->>L: read 420.checkpoint.parquet
    R->>L: list JSON commits after 420
    L-->>R: 421.json and 422.json
    R->>R: replay adds and removes to get the live file list
    R->>R: apply the query filter to file stats, skip files
    R->>S: read only the files that can match
    Note over R,S: The snapshot is fixed for the whole query, so writers can commit meanwhile
```

*A reader holds on to one version. Writers that commit while it runs do not change what it sees.*

That last note is the reading half of ACID: **snapshot isolation** (each reader sees one fixed version). Databases do the same with row versioning: they keep old versions, so readers never block writers. [MVCC: every row is a stack of dated photographs](#db-postgres-mvcc/h-mvcc-every-row-is-a-stack-of-dated-photographs) in the Databases track explains it for PostgreSQL. Delta does it with whole files, not rows.

> **Limit check:** snapshot isolation means a long query sees the table as it was when it started. A two-hour report started at 05:00 will not include a correction saved at 05:30. This is correct behaviour. But explain it to anyone who asks why the report "missed" the fix.

**Edge cases and exceptions:**

- **A missing or damaged checkpoint** is usually not fatal. Readers can go back to an older checkpoint and read more JSON files. Queries get slower, not wrong. But if the log entries needed to fill the gap have been deleted, the older versions cannot be read.
- **Tables with millions of files** make large checkpoints. This is another reason to join small files: fewer `add` entries mean a smaller checkpoint for every reader.

### Optimistic concurrency: how two writers agree

**In plain English:** two writers can work on a Delta table at the same time without asking first. At the end, only one can take the next version number. The other checks whether the winner changed anything it depended on. If not, it takes the number after. If so, it fails and does not guess.

**The everyday example:** Delta has no lock server. Writers are **optimistic**: each does its work and checks only at the very end. It is like two people editing a wiki page. The first save succeeds. At the second save the wiki asks: "Did the other person change the paragraphs you changed?" If not, your change goes in. If yes, you get a conflict.
Where the example is wrong: a wiki compares paragraphs. Delta compares the *files* that each writer read (or rows, with row-level concurrency). This is rougher than you might hope. Two MERGEs can clash while changing different rows that happen to be in the same file.

These are the steps:

1. **Read.** The writer notes the table version it started from, say 420, and which files it read.
2. **Write.** It writes new Parquet files. Nobody can see them, because no commit names them yet.
3. **Commit.** It tries to create `00000000000000000421.json`. The storage must promise that **only one writer can create a given file name**. If the file already exists, the try fails.
4. **Check and retry.** If version 421 was taken, the writer reads what the winning commit changed. If the winner did not touch anything this writer read or depends on, it simply tries again as version 422. If the winner did, the writer raises a conflict error. Its new files are left over for VACUUM to clean up.

```mermaid
sequenceDiagram
    participant A as Nightly store-sales job
    participant L as _delta_log on ADLS Gen2
    participant B as Returns MERGE
    A->>L: read version 420
    B->>L: read version 420
    A->>A: write new files for 30 November
    B->>B: write new files for refunds on 12 November
    A->>L: create 421.json if absent
    L-->>A: created, A wins version 421
    B->>L: create 421.json if absent
    L-->>B: already exists
    B->>L: read 421.json, what did A change
    B->>B: A touched 30 November only, B read 12 November only, no overlap
    B->>L: create 422.json if absent
    L-->>B: created, B commits as version 422
```

*Same table, same night, different data: both succeed. This is why the returns job could stay.*

When the two writers do touch the same data, Delta raises a specific error. The names below are the ones Databricks documents for its runtime. Check the current docs for the exact table for your version.

| Exception | What happened | Typical fix |
|---|---|---|
| `ConcurrentAppendException` | Another writer added files in data this operation read. | Make the condition narrower, for example add `t.order_date = s.order_date` to the MERGE condition. |
| `ConcurrentDeleteReadException` | Another writer removed a file this operation read. | Same; or run the two jobs one after the other. |
| `ConcurrentDeleteDeleteException` | Two writers removed the same file, such as two OPTIMIZE runs. | Never run compaction twice at once. |
| `MetadataChangedException` | Another writer changed the schema or properties. | Change schemas at a quiet time. |
| `ConcurrentTransactionException` | Two streams share a checkpoint or `txnAppId`. | One checkpoint per query. |
| `ProtocolChangedException` | Another writer turned on a table feature. | Retry; treat feature upgrades as planned changes. |

Two settings change how often these happen:

- **Isolation level** (how strictly writers are kept apart). The default, `WriteSerializable`, lets blind appends (adds that read nothing) commit even when a MERGE running at the same time read the same data. `Serializable` is stricter and gives more conflicts. Stay on the default.
- **Row-level concurrency.** With **deletion vectors** and **row tracking**, Databricks finds conflicts row by row, not file by file. So MERGEs that update different rows of one file no longer clash. Liquid clustering turns both on.

> **Interview tip:** for "how does Delta handle writers at the same time?", give three parts:
>
> - only one writer can create the next commit file (create only if it does not exist), so only one wins;
> - the loser checks for real conflicts against what it read;
> - narrow conditions and row-level concurrency reduce conflicts.
>
> Add that this depends on the storage's atomic (all or nothing) "create if absent", which ADLS Gen2 has.

**Edge cases and exceptions:**

- **Busy tables make writers wait and retry.** Optimistic concurrency works when conflicts are rare. Twenty small jobs that each update the same recent rows every minute will spend most of their time retrying. Join them into one writer. Or add to a staging (temporary) table and MERGE once.
- **Blind appends almost never clash.** An `INSERT` that reads nothing can commit next to almost anything under `WriteSerializable`. This is why bronze appends handle high volume where silver MERGEs do not.
- **Retries need safe writers.** If your job catches a conflict and tries again, it must read the table again. It must not reuse the DataFrame built from version 420.

> **Mini-challenge:** the returns MERGE condition is `t.order_id = s.order_id AND t.line_no = s.line_no`, without `order_date`. Tonight the main job rewrites 30 November while returns for 12 November are merged. Which error is likely, and what is the one-line fix?
>
> <details><summary>Answer</summary>
>
> Without the date in the condition, the MERGE must search the whole table for matches. So it "read" the 30 November files too. When the main job's commit added files there, the MERGE will probably fail with `ConcurrentAppendException`. (Or `ConcurrentDeleteReadException`, if the main job removed files the MERGE had read.) Add `t.order_date = s.order_date` to the condition, as production example 3 does. Then the MERGE reads only the dates it changes.
>
> </details>

### ACID on ADLS Gen2: what the storage gives and what Delta adds

**In plain English:** ACID is the set of promises a database makes. All or nothing, rules always hold, people do not see each other's half-done work, and saved means kept. A lake table gets these promises from two parts working together: the storage account and the Delta log.

Each letter of ACID comes from a different place:

| Property | Where it comes from |
|---|---|
| **Atomicity** | A commit is one file. It exists or it does not. Data files written before a failed commit are never used. |
| **Consistency** | The `protocol` and `metaData` actions enforce the schema, constraints such as `NOT NULL` and `CHECK`, and the features a writer must understand. |
| **Isolation** | Readers hold one snapshot. Writers use optimistic concurrency with `WriteSerializable` by default. |
| **Durability** | The storage. ADLS Gen2 keeps spare copies according to the account's replication setting. |

Azure Data Lake Storage with a **hierarchical namespace** (real folders) can do single-file actions all or nothing, including "create only if it does not exist". Step 3 needs exactly this. So several clusters, or several engines that understand Delta, can safely commit to one table on ADLS with no outside coordinator.

The limit: the log puts commits in order for **one table** only. Say the nightly job updates `gold.fact_sales` and `gold.dim_store` and fails between them. One is updated and the other is not. Unity Catalog **catalog commits** (GA 2026-05-08) fix this. See the Unity Catalog section.

> **Limit check:** safe writing by many writers depends on the storage's atomic "create if absent". ADLS Gen2 has it. Amazon S3 did not have it in the past. So open-source Delta on S3 needs an extra coordination service (a log store based on DynamoDB) for writers on several clusters. If you run Delta on another store, check its storage settings page before you trust writers working at the same time.

**Edge cases and exceptions:**

- **Soft delete and versioning on the storage account** (ways to recover deleted files) do not replace Delta time travel, and can hide problems. If an operator restores a "deleted" commit file, a version can come back in the middle of the log. Leave the log alone and recover with `RESTORE`.
- **Copying the storage account to another region** copies files in no fixed order. The second copy can hold a commit whose data files have not arrived yet. So check that a copied lake is consistent before you use it. It is not a ready standby.

> **Watch out!** ACID covers only changes made through the Delta protocol. Anyone who deletes or overwrites files directly in the storage account can still break the table. This includes Storage Explorer, `azcopy`, a lifecycle rule or a clean-up script with good intentions. The log will then name files that no longer exist. Unity Catalog managed tables stop this by not allowing access by file path at all.

### Time travel and the two retention clocks

**In plain English:** Delta does not delete replaced files straight away. So you can ask for the table as it was at an earlier version or time. But it keeps old files only for a while. So time travel is a short-term undo, not a long-term memory.

**The everyday example:** a shop's security cameras. You can watch last Tuesday's video, but the recorder writes over anything older than a week. If the police ask about last month, the video is gone, even though the record book says a camera was recording.

Where the example is wrong: the camera keeps every minute in the same way. Delta keeps old versions only for files that changed. So a table rewritten every night loses history much faster than a table that only grows.

Removed files stay on disk and the log keeps old versions. So you can read the table as it was:

```sql
SELECT * FROM omni.silver.orders VERSION AS OF 418;
SELECT * FROM omni.silver.orders TIMESTAMP AS OF '2026-11-28T06:00:00Z';
RESTORE TABLE omni.silver.orders TO VERSION AS OF 418;
```

Time travel depends on **two separate clocks**. Week 3's audit failed because people treated them as storage settings, when they are really promises:

1. **Log retention**, `delta.logRetentionDuration`, default **30 days**. When a checkpoint is written, log entries older than this can be deleted. Without the log entry, Delta does not know which files made up that version.
2. **Deleted file retention**, `delta.deletedFileRetentionDuration`, default **7 days**. VACUUM deletes for ever the data files that were removed from the table longer ago than this and that no current version needs.

You can go back in time only as far as **the shorter of the two**. With the defaults that is 7 days, once VACUUM has run. On DBR 18.0 and above, `deletedFileRetentionDuration` is the property that controls VACUUM retention.

Going below 7 days hits a safety check, `spark.databricks.delta.retentionDurationCheck.enabled`, which you would have to turn off on purpose.

```mermaid
gantt
    title Why time travel to quarter close failed
    dateFormat YYYY-MM-DD
    axisFormat %d %b
    section Quarter close version
    Files live in current version          :a1, 2026-09-30, 1d
    Removed by the nightly MERGE           :a2, after a1, 1d
    Deleted by a 24-hour VACUUM            :milestone, m1, 2026-10-02, 0d
    Would have gone with the 7-day default :a3, after a1, 7d
    section Log entry for that version
    Log entry kept, 30 days                :b1, 2026-09-30, 30d
    section Audit request
    Auditor asks, 24 days later            :milestone, m3, 2026-10-24, 0d
```

*The log still knew the version, but the files were gone after two days. Even the default would only have given one week.*

So what do you do about audits? Three rules:

- **Time travel is an undo button, not an archive.** For example, a job writes wrong prices at 10:00, and at 10:20 you go back to the version before it. Set retention **by type of table** (for example 7 days for bronze, 14 for silver and gold). Let predictive optimization run VACUUM, not your own one-off scripts. Never turn off the retention check in production.
- **Take a snapshot at period end.** `CREATE TABLE omni.gold.fact_sales_2026q3_close DEEP CLONE omni.gold.fact_sales` copies the data, keeps its own history and depends on no retention clock. A **shallow** clone still points at the source's files, so VACUUM on the source can break it. Never use one for an audit.
- **Bronze is the long-term memory.** Keep raw data append-only (only added to) with long retention, so any gold number can be rebuilt. This is what saved the week 3 audit, slowly.

**VACUUM LITE** (Public Preview, DBR 16.4 LTS and above) finds expired files from the log instead of listing storage. This is much faster on very large tables. It needs a successful full VACUUM within the log retention period. If there is none, it asks for `VACUUM FULL`, the default mode.

**A worked example: what 35 days of history would cost.** Rekha asks whether `silver.orders` could simply keep 35 days of time travel.

- You would set both clocks: `delta.deletedFileRetentionDuration` to 35 days and `delta.logRetentionDuration` to at least 35 days, because the shorter one limits you.
- The cost is the files you keep. Say (illustrative) the nightly MERGE rewrites 2% of the 4 TB table. That is about 80 GB of replaced files a night, or close to 3 TB extra for 35 days.
- A deep clone at quarter close costs one copy of the table, once, and keeps it as long as you like.

Rekha picks the clone for audit, and 14 days of undo for silver.

> **Limit check:** time travel answers "what did the table say at version 418?". It does not answer "who changed row 17, and why?". `DESCRIBE HISTORY` records actions, not the old and new values of each row. You may need an audit record for each row. Then keep one on purpose. Use a change data feed (a list of row changes), or SCD Type 2 history (old versions of rows) in the table itself.

**Edge cases and exceptions:**

- **`RESTORE` is a new commit,** not a rewind. The versions after the restore point stay in history, and VACUUM can still delete their files. Restoring to a version whose files are gone fails. So restore quickly or not at all.
- **`TIMESTAMP AS OF` uses commit times,** not business dates. "As of quarter close" means the last commit before midnight. It may not include late refunds posted at 00:20. Agree the cut-off time with finance, then take a snapshot at that version.
- **A shallow clone of an audit table** looks like a snapshot and is not one. If the source is vacuumed, the clone breaks. This is why the quarter close rule says deep clone.

### RESTORE is a new write that streams can see

`RESTORE TABLE` puts a Delta table back to an earlier version. It looks like an undo button, but it doesn't remove history. It adds a **new commit** that removes the current files and brings the old ones back. Every reader downstream sees that as a change to data.

This matters for streams. A Delta streaming source expects rows to be added. When it meets a commit that removes or rewrites rows, it stops with an error. The quick answers to that error are risky:

| Choice | What the stream does | Risk |
|---|---|---|
| Send changed files again (`ignoreChanges`, legacy) | Emits old rows a second time | Totals count them twice |
| `skipChangeCommits` | Passes over the change | Downstream silently keeps the bad values |
| Full refresh of the downstream table | Rebuilds from the source | Slow, and needs the history to exist |

Suppose OmniRetail restores `silver.sales` after a bad price update. A gold stream adds up sales by store. If it receives the restored files again, every store's total grows, although no new sale happened.

**What to do.** Before you restore, list every stream and job that reads the table, and pause them. Often a targeted `MERGE` that corrects only the wrong rows is safer than restoring everything. Then repair downstream on purpose: recalculate the affected days, or rebuild the table and its checkpoint together. Readers that need to follow updates and deletes can use the change data feed and apply each change with a `MERGE`.

**How to see that it works.** Compare gold with a fresh calculation from silver for the affected days, and for one day before and after. Look for duplicate keys. Note the restore version in the incident record, so the next person can explain the jump in the history.

### Schema enforcement vs schema evolution

**In plain English:** a Delta table knows its columns and types. By default it refuses data that does not fit. When you *want* the table to change shape, you say so clearly. The default protects you. The exception is a decision.

**The everyday example:** a wedding with a seating plan. The person at the door turns away a guest who is not on the list (enforcement). If the couple decide to add a table for late guests, they tell that person first (evolution).

Where the example is wrong: the person checks names, not intentions. A guest on the list who has changed completely since the invitation still gets in. In the same way, a `price` column that changed from dollars to cents passes schema enforcement.

Delta rejects a write with an extra column, a missing column that must not be empty, or a type that does not fit. This is **schema enforcement**, and you want it in silver and gold.

"Then a wrong price can't come in any more," says Rahul.

"A price in text can't," says Nisha. "But a price in cents is still a number. Delta lets it in." Enforcement cannot catch a column whose *meaning* changes while its type stays the same ([Chapter 8](#de-quality-governance)).

**Schema evolution** is the opposite of enforcement, done on purpose:

- `.option("mergeSchema", "true")` on a write adds new columns.
- For MERGE, turn on automatic schema evolution for that statement. Databricks also supports `MERGE WITH SCHEMA EVOLUTION`. (Check the current docs for the syntax on your runtime.)
- **Type widening** changes a column to a bigger type without rewriting data, for example `INT` to `BIGINT` or `FLOAT` to `DOUBLE`. It left preview in Delta 4.0, and from 4.1 the default automatic widening mode is `always`.
- **Column mapping** lets you rename and remove columns without rewriting files, because Parquet columns are matched by ID number, not by name.

OmniRetail's rule is one sentence for each layer:

| Layer | Schema rule |
|---|---|
| Bronze | Evolve. Accept new columns. Put anything that cannot be read in a rescued data column, so nothing is lost. |
| Silver | Enforce. Changes come through a reviewed pull request that changes the table first. |
| Gold | Enforce, plus a data contract (Chapter 8). |

**A worked example: the supplier's new column.** A marketplace supplier adds `promo_code` to its CSV file.

1. Bronze (evolve) accepts it. Auto Loader adds the column, and earlier rows show it as null.
2. The silver job selects columns by name, so `promo_code` does not move on, and nothing fails.
3. A data engineer then raises a pull request. It adds `promo_code` to silver, fills past values from bronze, and updates the contract.

If silver had used `mergeSchema` too, the column would have reached gold dashboards the same night, with no owner and no definition.

> **Limit check:** enforcement checks names, types and whether a value may be empty. It does not check meaning or ranges. It will not catch a negative quantity, cents sent in place of dollars, or a store ID that does not exist. These need expectations or contract checks, as the Lakeflow section and [Chapter 8](#de-quality-governance) show.

**Edge cases and exceptions:**

- **Names that differ only in capitals.** Delta keeps the capitals in column names but does not treat them as different. So a source that sends `StoreId` and `storeid` in one file causes a conflict, not two columns. Make names the same in bronze.
- **Types are never made smaller automatically.** Type widening goes from `INT` to `BIGINT`, never back. If a source changes `amount` from `DECIMAL(12,2)` to `DECIMAL(10,2)`, you must cast it on purpose, or the write fails.

### Deletion vectors: crossing out a line instead of reprinting the book

**In plain English:** to delete a few rows, Delta does not need to rewrite a big file. It can keep a small note that says "ignore these rows". Writing gets much cheaper. Reading does a little extra work until the file is tidied up.

Without deletion vectors, deleting one row from a 256 MB Parquet file means **rewriting the whole file**. So a MERGE that touches 50,000 rows across 8,000 files rewrites 8,000 files. This is called "copy-on-write".

A **deletion vector** is a small map next to the file that says "rows 17, 902 and 40,113 are deleted". Readers use it while they read. An update becomes "mark the old row, and write the new row to a small new file".

This is called "merge-on-read": cheap writes, a little more reading work, and joining files from time to time.

The facts that matter:

- On Databricks, turn them on with the table property `delta.enableDeletionVectors` or the workspace setting "Auto-Enable Deletion Vectors". The default of that setting **differs by region** while it is being released. So set it yourself and do not guess.
- **Liquid clustering turns deletion vectors and row tracking on** by default.
- Deleted rows are **still stored** in the old files. When privacy law says the data must be removed, run `REORG TABLE … APPLY (PURGE)` (or OPTIMIZE) to rewrite those files. Then run VACUUM after the retention period. Rekha's written steps for the right to be erased are exactly these three, with a date on the last one.
- Iceberg readers using **IcebergCompatV2** (a compatibility setting) cannot handle deletion vectors. **IcebergCompatV3** readers can. More on this under UniForm.

**A worked example: the nightly refunds MERGE.** Use the page's own numbers: 50,000 refunded lines spread over 8,000 files of about 256 MB.

- **Copy-on-write** rewrites all 8,000 files, about 2 TB of writing, to change 50,000 rows.
- **With deletion vectors** the MERGE writes 8,000 tiny maps plus one or two small files with the 50,000 updated rows.

Reading costs a little more until OPTIMIZE applies the deletions to the files. Predictive optimization schedules this for you.

> **Limit check:** deletion vectors make *writing* cheap by putting off the *erasing*. Until a purge rewrites the file and VACUUM removes the old one, the "deleted" personal data is still on disk. For privacy, a deletion vector is a promise to delete, not a deletion.

### OPTIMIZE: paying the small-file tax

**In plain English:** many small files make every query slow. Opening a file costs about the same whether it holds ten rows or ten million. OPTIMIZE rewrites many small files into a few big ones.

**The everyday example:** a moving company with 2,000 half-empty shoe boxes. Packing them into 40 proper large boxes means opening every shoe box once. After that, every trip is cheaper.

Where the example is wrong: the large boxes are never sorted again. On a clustered Delta table, OPTIMIZE also sorts rows into better files. That is the subject of the next section.

Streaming writes, frequent MERGEs and tables split too much make small files. Chapter 4 ended with 2 million. **OPTIMIZE** packs them into large files.

OSS Delta aims at 1 GB. Databricks chooses a size from 256 MB for smaller tables up to 1 GB at 10 TB. "Then we run it twice, to be sure," says Suresh. He can, but the second run finds nothing to do.

On Databricks, **optimized writes** and **auto compaction** stop many small files from being made at all. Both are always on for MERGE, UPDATE and DELETE.

> **Limit check:** OPTIMIZE is a writer. It removes files that other writers may be reading. So it can clash with a MERGE on the same data (this chapter's first war story). It also creates removed files that VACUUM must clear later. And it cannot fix a table that reads slowly for other reasons, such as a filter on a column with no statistics.

**Edge cases and exceptions:**

- **Compacting a table nobody queries** is money wasted. Predictive optimization thinks about this. A nightly OPTIMIZE that you write yourself over every table does not.
- **Compaction doubles storage for a while.** The old files stay until VACUUM. So a big OPTIMIZE on a 4 TB table needs spare space, and causes exactly the storage alarm that led to week 3's clean-up script.

### ZORDER (legacy) vs liquid clustering

**In plain English:** how rows are grouped into files decides how many files a query must open. Partitioning, ZORDER and liquid clustering are three ways to group them. Liquid clustering is the one that stays cheap when data and questions change.

**The everyday example:** think of a library.

- **Partitioning** puts books in separate rooms by year. It is great if every visitor asks for one year. It is terrible if each room ends up with three books. For example, a folder per store and day gives the smallest shop its own tiny files every day.
- **ZORDER** sorts a whole room again by a mix of two or three features. Changing the features means sorting the library again.
- **Liquid clustering** is a librarian who puts new books near similar ones and tidies only the messy shelves. You can change the shelving rule at any time.

| | Hive-style partitioning | ZORDER (legacy) | Liquid clustering |
|---|---|---|---|
| Level of grouping | One folder per value | Sorted inside the files of each partition | Grouping across files, managed by Delta |
| Cost of new data | Low | Rewrites whole partitions each run | Only the data not yet grouped |
| Change the keys | Rewrite table | Rewrite table | `ALTER TABLE … CLUSTER BY`, no rewrite needed |
| Number of keys | Any, but each multiplies directories | Two or three in practice | Up to 4 |
| Key with very many values | Disaster (millions of folders) | Fine | Fine |
| Combine with others | With ZORDER | With partitioning | Neither: it replaces both |
| Predictive optimization | n/a | Ignored; it doesn't run ZORDER | Runs it, and can choose the keys |

Liquid clustering is GA for Delta on DBR 15.4 LTS+ (long-term support versions) and for managed Iceberg on DBR 16.4 LTS+. Databricks advises it for **all new tables**. Details worth knowing:

- `OPTIMIZE` on a clustered table only handles new data. `OPTIMIZE FULL` (DBR 16.0+) groups everything again, for example after you change keys. DBR 18.1 adds `OPTIMIZE … FULL WHERE` and `ALTER TABLE … REPLACE PARTITIONED BY WITH CLUSTER BY` to convert a partitioned table without copying it elsewhere.
- Rule for moving: the old partition and ZORDER columns become the clustering keys.
- Clustered tables need writer version 7 and reader version 3. Check every reader first.

**`CLUSTER BY AUTO`** lets predictive optimization choose the keys, and change them later, using the history of queries (UC managed tables, DBR 15.4+). For `silver.orders` it chose `store_id` and `order_date`.

"And when my analysts ask something new?" says Anita, who remembers week 2.

"Then the keys follow them," says Nisha. A month later, the chatbot's lookups grew, and `CLUSTER BY AUTO` added `customer_id`. Nobody had to rewrite the table.

```mermaid
quadrantChart
    title Data layout options, write cost vs read flexibility
    x-axis Low maintenance cost --> High maintenance cost
    y-axis Fixed access pattern --> Changing access patterns
    quadrant-1 Flexible but expensive
    quadrant-2 The target
    quadrant-3 Simple and rigid
    quadrant-4 Worst of both
    Liquid clustering AUTO: [0.18, 0.88]
    Liquid clustering manual keys: [0.3, 0.7]
    Date partitioning under 1TB: [0.25, 0.15]
    Partitioning plus ZORDER: [0.82, 0.38]
    Over-partitioned by customer: [0.9, 0.12]
    No layout at all: [0.08, 0.3]
```

*Liquid clustering with automatic keys is the only choice that is both cheap to keep up and able to follow changing queries.*

Databricks' advice is very direct: do not partition tables under 1 TB, use liquid clustering from 1 TB to 100 TB, and try it first even above that.

Where the library example is wrong: a librarian can tidy one shelf while people use another. Clustering rewrites are commits. So on a busy table they compete with your MERGEs for the next version number. Row-level concurrency keeps this peaceful.

> **Limit check:** clustering helps queries that filter on the clustering keys. A query with no filter, or a filter on another column, still reads everything. You can have up to 4 keys. So a fifth popular filter means choosing which one to drop. `CLUSTER BY AUTO` makes that choice from query history, which may not match next quarter's questions.

**Edge cases and exceptions:**

- **Keys with very few values**, such as `channel` (three values), group poorly on their own. Use them with a key that has more values, or leave them to statistics.
- **Old readers.** Clustered tables need reader version 3. An outside tool using an older Delta library cannot read the table at all. So check every reader before you convert, as the moving rule says.

> **Mini-challenge:** after week 2, someone suggests keeping `PARTITIONED BY (order_date)` on `silver.orders` and adding liquid clustering on `store_id` and `customer_id` "to get both". What happens?
>
> <details><summary>Answer</summary>
>
> It is not allowed. Liquid clustering cannot be combined with partitioning or ZORDER, because it replaces both. Cluster by `order_date`, `store_id` and `customer_id` instead (or use `CLUSTER BY AUTO`). On DBR 18.1+, convert the existing table without copying it elsewhere, with `ALTER TABLE … REPLACE PARTITIONED BY WITH CLUSTER BY`.
>
> </details>

### Predictive optimization: maintenance you don't schedule

**In plain English:** you do not schedule joining and clean-up jobs table by table. The platform watches how each managed table is used and does the upkeep when it is worth it. For example, `fact_sales` is read all day and gets a lot of care. A list of old store codes gets almost none.

**The everyday example:** a building's cleaning team that cleans busy floors every day and the storage floor once a month, without being asked. Where the example is wrong: the team does not know which floor the auditors will want next quarter. How long to keep data is still your decision, set as a table property.

**Predictive optimization** runs `OPTIMIZE`, `VACUUM`, `ANALYZE` and `REFRESH INDEX` on serverless jobs compute when it expects the work to be worth it. It also chooses keys for `CLUSTER BY AUTO`.

- It is **on by default for Unity Catalog managed tables** (Delta and Iceberg).
- It needs the Premium plan.
- You can set it at account, catalog, schema or table level. Lower levels take the setting from above.
- It does not run on external tables or tables received through OpenSharing, and it does not run ZORDER.
- Its VACUUM follows `delta.deletedFileRetentionDuration`. So for longer time travel, set the property. Do not turn predictive optimization off.

Its history is in `system.storage.predictive_optimization_operations_history`. Seema wasn't happy at first. "So we pay a cleaner who decides alone when to clean?"

"Yes," says Nisha, "and every visit is written down in this table." Now Seema uses it to see upkeep cost for each catalog. Predictive optimization replaced eleven OPTIMIZE and VACUUM jobs that OmniRetail had written by hand.

> **Limit check:** predictive optimization runs on serverless compute that you pay for, and it covers only managed tables. External tables, the shared supplier tables and anything still outside Unity Catalog keep the upkeep you schedule. Seema's monthly review of the history table is how you notice when its cost is bigger than its benefit.

### UniForm and Iceberg interoperability

**In plain English:** Delta and Iceberg are two "diary" formats over the same kind of Parquet files. UniForm writes both diaries for one table. So engines that only understand Iceberg can read it without a copy.

Delta and **Apache Iceberg** solve the same problem with different metadata. Iceberg keeps a tree of metadata files (a table metadata file, manifest lists and manifests, which are lists of data files) and not a commit log.

Snowflake, Trino, many query engines and the Fabric OneLake shortcuts support it directly. Iceberg is at 1.12.0. Its **v3 spec is final** (deletion vectors, VARIANT, row lineage, map data types, default values), and v4 is in development.

On Databricks there are two ways to serve both formats from one copy of the data:

1. **UniForm** ("Iceberg reads"). The table stays Delta. At each commit, Delta also writes Iceberg metadata that points at the same Parquet files. Unity Catalog serves it through its **Iceberg REST Catalog** address, giving out short-lived credentials. Iceberg clients can only read.
   - **IcebergCompatV2** can be read by the most tools, but it **cannot be used with deletion vectors**. Turn them off on that table, or upgrade.
   - **IcebergCompatV3** (`delta.enableIcebergCompatV3`, DBR 18 LTS and above) gives Iceberg v3 reads with deletion vectors, VARIANT and row lineage. Use it when every reader supports Iceberg v3.
2. **Managed Iceberg tables** in Unity Catalog, GA since 2026-05-21. The table *is* Iceberg, managed by Unity Catalog. Outside engines can read and write it through the Iceberg REST Catalog. It uses format v2 by default. Set `'format-version' = 3` for v3. Liquid clustering works on DBR 16.4 LTS and above.

```mermaid
flowchart LR
    subgraph uc["Unity Catalog, catalog omni"]
        T["gold.fact_sales<br/>Delta with UniForm"]
        IRC["Iceberg REST Catalog<br/>credential vending"]
        DRA["Unity REST API<br/>for Delta clients"]
    end
    subgraph adls["Azure Data Lake Storage"]
        P["Parquet data files<br/>one copy"]
        DL["_delta_log"]
        IM["Iceberg metadata"]
    end
    W["Azure Databricks<br/>writes Delta"] --> T
    T --> DL
    T --> IM
    DL --> P
    IM --> P
    IRC --> IM
    SF["Snowflake<br/>Iceberg reader"] --> IRC
    TR["Trino or DuckDB"] --> IRC
    EXT["External Delta client"] --> DRA
```

*One set of Parquet files and two sets of metadata. The catalog gives short-lived credentials, so nobody needs a storage key.*

Two open-source details surprise people:

- In Delta 4.4, the UniForm Iceberg module supports Spark 4.1 and does **not** work with Spark 4.2. So fix the Spark version if you run UniForm outside Databricks.
- Since Delta 4.3, on UniForm tables with deletion vectors, Iceberg's `recordCount` is the row count before deletions. So engines that use it as a shortcut for `COUNT(*)` may be wrong.

[Chapter 6](#de-warehouse-showdown) shows how OmniRetail uses this so its UK finance team can keep using Snowflake without copying `gold.fact_sales` into it.

> **Limit check:** UniForm gives Iceberg engines **read-only** access. The Iceberg metadata is made after each Delta commit. So an Iceberg reader can for a short time see an older version than a Databricks reader. If another engine must write, or must see exactly the same version at the same moment, use a managed Iceberg table.

> **Mini-challenge:** `gold.fact_sales` uses liquid clustering, and an Iceberg engine that supports only Iceberg v2 must read it. Which two table settings do you need, and what do you lose?
>
> <details><summary>Answer</summary>
>
> Turn on UniForm with `IcebergCompatV2`, and turn deletion vectors off (`delta.enableDeletionVectors = false`). Liquid clustering turns them on by default, and V2 cannot carry them.
>
> You lose cheap merge-on-read updates and row-level concurrency. So MERGEs rewrite whole files again, and writers working at the same time clash more. If the reader can move to Iceberg v3, use `IcebergCompatV3` and keep deletion vectors.
>
> </details>

### Structured Streaming: a table that never stops growing

**In plain English:** a stream is treated as a table that keeps getting new rows. You write a normal query. Spark runs it again and again over only the new rows, and keeps running totals in between.

Structured Streaming treats the stream as a **table with no end**, with new events added at the bottom. You write a normal DataFrame query. At each trigger (start of a new round), Spark reads only the new rows.

It updates its state (running totals, open time windows, keys used to remove duplicates) and writes changed results to a sink.

**The everyday example:** a moving belt in a parcel centre. Every few seconds a worker takes everything new, updates the score board, and writes in a notebook "handled up to parcel 81,422". If the worker faints, the next one reads the notebook and continues from 81,423.

- The notebook is the **checkpoint**.
- The score board is the **state**.
- The parcels must be available to collect again, so the source must be **replayable**.

Where the example is wrong: a parcel worker never sorts a parcel twice. A restarted Spark query can process the last batch again. This is harmless only because the sink is idempotent, safe to repeat (see exactly-once sinks below).

#### Triggers: when does the worker pick up parcels?

| Trigger | What it does | When to use it |
|---|---|---|
| Default (none set) | The next micro-batch (small batch) starts as soon as the last ends. | Micro-batches with low delay. |
| `processingTime="1 minute"` | A micro-batch at a fixed interval. | A steady rhythm and cluster size. |
| `availableNow=True` | Processes everything available at the start, then stops. | **Incremental batch** (new data only) run by a scheduler. Replaces `Trigger.Once`, which is deprecated on DBR 11.3 LTS+. |
| Continuous | Experimental processing of one record at a time. | Do not use it: not supported on Databricks. |
| `realTime="5 minutes"` | Real-time mode. The interval is the **checkpoint** interval, not the latency. | Sub-second Kafka-shaped pipelines. |

> **Key idea:** `availableNow` gives batch jobs the record keeping of streaming (exactly-once tracking, checkpoints, no watermark tables that you maintain). The job still runs on a schedule and shuts down. Most OmniRetail "streaming" jobs only needed data to be an hour old at most. So they became `availableNow` jobs, and the always-on clusters were removed.

**Edge cases and exceptions:**

- **A slow batch delays the next one.** With `processingTime="1 minute"`, after a batch that takes 90 seconds the next one starts at once, but late. Compare batch duration with the trigger interval. A stream that never catches up needs more compute or less work per batch.
- **`availableNow` limits each batch**, not the whole run. Source options (files or offsets per batch) set the limit, not the clock. A month of waiting data is processed in several batches in one run. So a "five-minute hourly job" can run for hours after a failure. Give it a time limit and an alert.

#### Checkpoints: the logbook

A streaming query's checkpoint is a folder with a few parts:

- `offsets/`: before batch *n*, Spark writes which source offsets (positions in the source) the batch will cover. This is a **write-ahead log** (written before the work).
- `commits/`: after the sink accepts batch *n*, Spark records that it is done.
- `state/`: the state store (RocksDB, a local database, by default from DBR 17.3 LTS for `transformWithState`). It holds open windows, totals and keys used to remove duplicates.
- `sources/` and `metadata`: the identity of the query and records for each source, such as Auto Loader's list of files it has found.

```mermaid
sequenceDiagram
    participant Q as Streaming query
    participant C as Checkpoint
    participant S as Source, Event Hubs or files
    participant K as Delta sink
    Q->>C: read last committed batch, it is 1041
    Q->>S: get latest available offsets
    Q->>C: write offsets for batch 1042
    Q->>S: read records in that offset range
    Q->>Q: update state, compute results
    Q->>K: commit batch 1042 with txn appId and version 1042
    K-->>Q: committed as table version 9310
    Q->>C: write commit marker for 1042
    Note over Q,K: Crash after the sink commit but before the marker, then on restart 1042 is replayed and the sink sees version 1042 again and skips it
```

*Offsets first, sink second, commit mark last. Because the sink is safe to repeat, the gap between the last two is covered.*

Every team learns these rules once, the hard way:

- **one checkpoint per query, for its whole life** (sharing one damages both; deleting one starts again from the beginning);
- some changes, such as new grouping keys, **do not work with an existing checkpoint**, and need a new query plus a backfill;
- no storage lifecycle rule may ever touch a checkpoint.

> **Limit check:** a checkpoint records *where* the query got to, not *what* the source still holds. If a stopped query restarts after Event Hubs has already deleted the old events, the offsets in the checkpoint point at events that no longer exist. The query then fails or jumps ahead, depending on its settings. Keep source data for longer than your longest likely outage. Bronze is still your last way to replay.

#### Exactly-once sinks

In streaming, "exactly-once" means: **every input record changes the output exactly once, even when there are failures and retries**. It is built from three parts. If one is missing, it breaks:

1. A **replayable source** (one you can read again): Kafka or Event Hubs offsets, or files tracked by Auto Loader.
2. The **checkpoint**, recording which offsets each batch covered.
3. An **idempotent sink**: writing the same batch twice has the same result as writing it once.

> **Why Event Hubs for the tills, and not Service Bus?** A till event is one of many in a stream, and the stream must be readable again after a failure. Event Hubs keeps events up to 7 days on Standard and 90 on Premium. Service Bus deletes each message after the work, so nothing is left to replay. Its strength is one result for each message. **I'd change when** every event is a job of its own. [Duel in detail](#why-events/h-event-hubs-or-service-bus)

**The everyday example:** paying bills by bank transfer with a reference number.

- The bank can send its batch file again (replayable source).
- The clerk ticks off which batch she has done (checkpoint).
- The supplier ignores a second payment with the same reference (idempotent sink).

Where the example is wrong: the supplier would notice a double payment in the end. A sink that is not idempotent never notices. The duplicate just becomes part of the total.

The Delta sink is safe to repeat without extra work. It records the query ID and batch ID in a `txn` action, and skips a batch it has already committed. `foreachBatch` gives you a DataFrame for each batch. Then the sink is your own code, and making it safe to repeat is your job:

- **Appends** to Delta: pass `txnAppId` (fixed for each query) and `txnVersion` (the batch ID), and Delta skips pairs it has seen. A new checkpoint needs a new `txnAppId`. If not, new batches are skipped as "already done".
- **MERGE**: remove duplicates from the batch by key, and update only when the new record is newer. Cache the batch, because MERGE reads it more than once.
- **Outside sinks** (an API, Azure SQL, a search index): at-least-once delivery, plus keys on the receiving side that make repeats harmless.

The Kafka sink, including Event Hubs through its Kafka address, is **at-least-once** (a message may arrive twice). So whoever reads it must accept duplicates.

**Edge cases and exceptions:**

- **Two queries, one `txnAppId`.** Say you copy a job that appends to the same table and forget to change `txnAppId`. Delta thinks the second query's batches are "already done" and skips them with no warning. Build the ID from the query name. Never write it as a fixed value in code.
- **Batches that change on replay.** A `foreachBatch` that calls `current_timestamp()` or reads a lookup table that changes can give different output on replay. Matching on the key still keeps the row count right. It does not make the values the same.

#### Watermarks and late events: a worked timeline

**In plain English:** events can arrive late. A watermark is the rule for how long Spark keeps a time window open for late events before it declares the window final and forgets it. If it is too short, you lose real sales. If it is too long, Spark keeps a huge state and publishes final numbers late.

**The everyday example:** last orders at a bar. The owner closes 15 minutes after the last drink order he has seen, not by the clock on the wall. Anyone who arrives after that is turned away, however good the reason.

Where the example is wrong: a bar has one clock. A Spark job with several streams uses the watermark of the *slowest* stream by default. So one quiet stream can keep every window open.

Every event stream has two clocks:

- **Event time**: when the sale happened at the till.
- **Processing time**: when the event reached Spark.

A total over time windows, "sales per store per 10 minutes", groups by event time. But Spark cannot keep every window open for ever while waiting for late events, or its state would grow without limit. The **watermark** is the rule for when to stop waiting:

> watermark = (latest event time seen so far) − (allowed lateness)

A window that ends before the watermark is **final**. In append mode (only new final rows are written) it is sent out, and its state is removed.

- Records for a window that is still open are always counted.
- Records for a window that is already final **may be dropped**.

Spark guarantees the first. It promises nothing about the second.

Here is a worked example with 10-minute windows that do not overlap, and `withWatermark("event_time", "15 minutes")`. The watermark is calculated again at the end of each micro-batch and used from the next one.

| Batch (processing time) | Events arriving (event time) | Max event time so far | Watermark after batch | What happens |
|---|---|---|---|---|
| B1, 10:05 | 10:02, 10:04 | 10:04 | 09:49 | Window 10:00–10:10 opens. |
| B2, 10:15 | 10:13, 10:08 | 10:13 | 09:58 | 10:08 joins the 10:00 window. Window 10:10–10:20 opens. |
| B3, 10:25 | 10:22, **10:09** | 10:22 | 10:07 | 10:09 arrives 16 minutes late by processing time, but its window ends at 10:10, after the watermark of 09:58 in use. **Counted.** |
| B4, 10:35 | 10:31, **10:06** | 10:31 | 10:16 | The watermark in use is 10:07 and the window ends at 10:10: still open. **Counted.** After the batch the watermark passes 10:10, so window 10:00–10:10 is final and sent out. |
| B5, 10:45 | 10:40, **10:03** | 10:40 | 10:25 | Window 10:00–10:10 is already final, its state is gone. **10:03 is dropped.** Window 10:10–10:20 becomes final. |

```mermaid
gantt
    title Ten-minute windows and a 15-minute watermark
    dateFormat HH:mm
    axisFormat %H:%M
    section Event-time windows
    Window A 10.00 to 10.10       :wa, 10:00, 10m
    Window B 10.10 to 10.20       :wb, 10:10, 10m
    Window C 10.20 to 10.30       :wc, 10:20, 10m
    section Watermark after each batch
    After B1 09.49                :milestone, w1, 09:49, 0m
    After B2 09.58                :milestone, w2, 09:58, 0m
    After B3 10.07                :milestone, w3, 10:07, 0m
    After B4 10.16, A is final    :milestone, w4, 10:16, 0m
    After B5 10.25, B is final    :milestone, w5, 10:25, 0m
    section Late events by event time
    10.09 arrives in B3, counted  :milestone, l1, 10:09, 0m
    10.06 arrives in B4, counted  :milestone, l2, 10:06, 0m
    10.03 arrives in B5, dropped  :milestone, l3, 10:03, 0m
```

*Lateness is not measured by the clock on the wall. It is measured by how far the newest event has moved the watermark.*

Two more details:

- With **several input streams** (for example till events joined with a promotions stream), the overall watermark is by default the **lowest** of the streams' watermarks (`spark.sql.streaming.multipleWatermarkPolicy=min`). Setting it to `max` gives results sooner but drops data from the slower stream.
- `dropDuplicatesWithinWatermark` removes duplicate events (same event ID) and only remembers the watermark period. This removes duplicates in a stream without state that grows for ever.

Back to Saturday: Spark did exactly what it was set to do. Raising the watermark to "a day" is not the fix. Every open window costs state, and the dashboard would wait a day for final numbers. The fix has three parts:

1. **Set the watermark from evidence.** Over 90 days of bronze data, 99.9% of the `ingest_time − event_time` gaps are 22 minutes or less (the 99.9th percentile). Outages make the rare long delays. Keep 30 minutes for the live view.
2. **Keep bronze complete.** No watermark there, so every event is stored.
3. **Recalculate from bronze.** An hourly job computes the last 48 hours of windows again and MERGEs them into gold, marking changed windows as "restated". Managers prefer an openly corrected number to a number that is wrong without warning.

> **Limit check:** a watermark is the smallest amount that Spark keeps, not an exact cut-off. Spark *may* still count a record that is a little later than the limit, depending on batch timing. So do not use the watermark to enforce a business rule such as "ignore refunds after 30 minutes". Filter for that in your code.

> **Mini-challenge:** on Saturday the store pulse used 15-minute windows and a 30-minute watermark. Just as the waiting events arrived, the newest event Spark had seen was 14:10, from a southern store. Which windows were final? Would the 14 stores' 13:35 events have been counted when they arrived?
>
> <details><summary>Answer</summary>
>
> Watermark = 14:10 − 30 minutes = 13:40. Every window that ends at or before 13:40 (up to 13:15–13:30) was final. This matches "closed the windows from 11:00 to 13:30".
>
> The 13:30–13:45 window ends at 13:45, after the watermark. So it was still open, and events at 13:35 were counted.
>
> Everything from the outage before 13:30 belonged to final windows. It was dropped from the totals, but not from bronze. So the recalculation job could fix it within the hour.
>
> </details>

> 🔗 **Deep dive:** the System Design track shows a small windowed stream in [Databricks structured streaming with a watermark](#sd-data-pipelines/h-databricks-structured-streaming-with-a-watermark). This chapter adds checkpoints, idempotent sinks and the recalculation path.

#### Real-time mode: when seconds are too slow

**In plain English:** micro-batches are quick, but each one has a fixed extra cost. So the delay cannot go much below about a second. Real-time mode keeps tasks running and processes each record as it arrives. It is for the few pipelines that need milliseconds.

Each micro-batch must be planned, scheduled and committed. This sets a minimum delay. That is too slow for signals like "stock just reached zero, hide it from click-and-collect". **Real-time mode** keeps long-running tasks that process records as they arrive, and saves checkpoints in the background. As of December 2026:

- **Databricks:** GA since **2026-03-19**, on DBR 16.4 and above (take the newest LTS, 18 LTS). The syntax is `.trigger(realTime="5 minutes")`. The time there is the **checkpoint interval**, not a delay target. Databricks documents delays as low as about 5 ms.
- Sources and sinks are **Kafka-like**: Kafka, Event Hubs through its Kafka connector, and (only as sources) Kinesis and Amazon MSK. **Delta is neither a source nor a sink.** `foreach` works; `foreachBatch` does not. The output mode must be `update`.
- It is **not supported in serverless notebooks or jobs**. It is supported in Lakeflow pipelines on classic and serverless compute through pipeline settings. Lakeflow pipelines also have their own real-time mode, with a new `update_flow` decorator, in Public Preview since 2026-05-27.
- **Open-source Spark** has it too. Stateless queries (no memory between events) come from 4.1, and a PySpark trigger from 4.2. Stateful steps (totals, removing duplicates, `transformWithState`) come from 4.3 at about 100 ms. The OSS Kafka sink is at-least-once.

So real-time mode is a **Kafka-to-Kafka** (or Kafka-to-service) tool. At OmniRetail it runs one pipeline: till events come in from **Azure Event Hubs**, and low-stock signals go out to another event hub that the online shop reads. Everything that is stored in Delta stays on micro-batches.

> **Watch out!** Real-time mode does not make your sink exactly-once. Take an at-least-once Kafka sink. The online shop gets "stock is zero for SKU X at store Y". It must treat this as setting a state that is safe to repeat, not as subtracting one.

### Auto Loader: files in, exactly once

**In plain English:** Auto Loader watches a folder and loads each new file exactly once. It remembers what it has seen, so you never write your own "which files are new?" code.

**The everyday example:** a post room with a signature book. Every parcel is written down when it arrives and passed on once. A second delivery of the same parcel is noticed in the book.

Where the example is wrong: the book knows parcels by name and path. A partner who writes a new file over an old one with the same name may not have it loaded again, depending on settings. Check `cloudFiles.allowOverwrites` before you depend on either behaviour.

Most bronze data arrives as files: SaaS exports, ERP extracts, ADF copy results. "List the folder and load what is new" stops working at a few million files. **Auto Loader**, the `cloudFiles` source, reads ADLS, Blob storage and Unity Catalog volumes (file areas), in JSON, CSV, XML, Parquet, Avro, ORC, text and binary.

It records the files it has found in RocksDB inside the checkpoint. This gives **exactly-once** loading into Delta. It does **not** promise the order of files, so use a sequence column. It finds files in two ways:

| Mode | How it works | When |
|---|---|---|
| Directory listing (default) | Lists the input folder, only the new part each time. | Small to medium folders, quick starts. |
| File notification with **file events** | Uses storage events on the Unity Catalog external location (a registered storage path), not listing. | **Databricks recommends it for most work.** It handles very large folders. OneLake external locations support file events in Public Preview since 2026-11-13. |

It works out the column list and types and can change them over time. It supports type widening. It puts values that do not fit into a **rescued data column** and does not drop them. Databricks advises running it **inside Lakeflow pipelines**, which look after schema storage and checkpoints for you.

**Edge cases and exceptions:**

- **Half files.** If a file is picked up while a partner is still writing it, you load half a file. Ask partners to write to a temporary name and then rename, as ADF's storage event triggers need in [Chapter 3](#de-adf-orchestration).
- **Schema changes stop the stream on purpose.** In `addNewColumns` mode, when Auto Loader meets a new column, it records the new schema and stops. The restart picks it up. Set the job to retry. If not, the first new column will wake someone at 3 a.m.

### Lakeflow Spark Declarative Pipelines: declare the tables, not the jobs

**In plain English:** you do not write jobs that read, change and write in a fixed order. You write one function for each table that says what the table should hold. The engine works out the order, the checkpoints and the retries, and checks your quality rules on every row.

**The everyday example:** ordering from a menu and not cooking. You say "the gold sales table, made from silver orders", and the kitchen decides the order of work. Where the example is wrong: a restaurant hides its kitchen.

A pipeline's event log shows every step, row count and expectation result. You will need it the first time something drops rows.

**Lakeflow Spark Declarative Pipelines** (formerly Delta Live Tables; also just "Lakeflow pipelines") turn the usual way around. You **declare the tables you want and how each one is built**. The engine builds the dependency graph, manages checkpoints, retries, order and schema, and records quality numbers.

They are built on **Apache Spark Declarative Pipelines** (open-source since Spark 4.1) and need the Premium plan on Azure Databricks. The Python API is:

```python
from pyspark import pipelines as dp
```

The parts:

| Declaration | What it creates | Typical layer |
|---|---|---|
| `@dp.table` | A **streaming table**: processes each new input record once, as it comes. | Bronze and silver. |
| `@dp.materialized_view` | A **materialized view** (a stored query result), kept up to date, updating only changed parts when possible. | Gold totals. |
| `@dp.temporary_view` | A view that exists only inside the pipeline (replaces the old `@view`). | Shared middle steps. |
| AUTO CDC flow | Applies a change feed (inserts, updates, deletes with a sequence column) to a target as SCD Type 1 (overwrite) or 2 (keep history). | `silver.dim_customer`. |

Old `import dlt` code still runs, and the event log schemas and classic product (SKU) names still say "dlt". So you will see both spellings for a while.

**Expectations** are data quality rules that you declare on a table:

| Expectation | On a bad row |
|---|---|
| `@dp.expect("name", "sql condition")` | Keep it, and count the broken rule. |
| `@dp.expect_or_drop(...)` | Drop it, and count it. |
| `@dp.expect_or_fail(...)` | Fail the update. Nothing is committed. |
| `@dp.expect_all`, `expect_all_or_drop`, `expect_all_or_fail` | The same, for a set of named rules. |

In SQL the same thing is `CONSTRAINT name EXPECT (condition) ON VIOLATION DROP ROW` or `ON VIOLATION FAIL UPDATE`.

```mermaid
flowchart LR
    EH["Azure Event Hubs<br/>POS events"] --> B1["bronze_pos_events<br/>streaming table, no watermark"]
    ADLS["Azure Data Lake Storage<br/>ERP and SaaS files"] --> AL["Auto Loader<br/>file events"]
    AL --> B2["bronze_erp_orders<br/>streaming table"]
    B1 --> S1["silver_pos_events<br/>expect_or_drop on amount and store"]
    B2 --> S2["silver_orders<br/>expect_or_fail on order_id"]
    CDC["Customer change feed"] --> D["silver_dim_customer<br/>AUTO CDC as SCD2"]
    S1 --> G1["gold_store_pulse<br/>materialized view"]
    S2 --> G2["gold_fact_sales<br/>materialized view"]
    D --> G2
    G2 --> DQ["Event log<br/>expectation metrics"]
```

*You write nine declarations. The engine handles order, checkpoints, retries and quality numbers.*

New in 2026:

- the **sink API** (GA 2026-05-15) writes to Kafka, Event Hubs or external tables;
- the **Lakeflow Pipelines Editor** is GA;
- "pipelines on Databricks SQL" are now called **standalone pipelines**, GA on serverless since 2026-11-11.

> **Limit check:** `expect_or_drop` makes bad rows disappear from silver, leaving only a count. Without a quarantine table (or someone who reads the counts), dropped rows are as silent as the "log on failure" step in Chapter 3. OmniRetail drops only rows it can afford to lose, and sends an alert when the drop count passes an agreed limit.

> **Interview tip:** "Streaming tables or materialized views?" Use streaming tables for sources that mostly add rows, processed once (bronze, silver). Use materialized views for results that must show updates and deletes (gold). Then mention cost: a view that cannot refresh in parts is computed again in full. `EXPLAIN CREATE MATERIALIZED VIEW` (GA on DBSQL, Databricks SQL, and DBR 17.3+) tells you this in advance.

### Unity Catalog: one front desk for every table

Back to week 5. Access control on storage answers "who can read this folder?". It never answers "who can read customer email addresses?", because storage does not know what a table or a column is.

**In plain English:** Unity Catalog is the one place that knows every table and who owns it. It knows who may read which columns and rows. It knows where its data comes from and goes. Engines ask it for access. They do not hold keys to the storage.

**The everyday example:** **Unity Catalog** is a hotel front desk.

- Guests never get a master key to the whole building (the storage account).
- They ask for a room (a table).
- The desk checks the register (permissions and rules) and gives a key card that works for a short time (a short-lived, limited login).
- It records every door that is opened.
Where the example is wrong: a hotel has one front door. Anyone who still holds an old storage key walks past the desk. This is why OmniRetail removed people's storage permissions once the tables were registered.

**A worked example: Rekha's three questions, a month later.**

- *Which tables hold customer email?* A query over the governed tags (controlled labels) returns 23 columns in 17 tables (illustrative). Data Classification suggested them and owners confirmed them.
- *Who can read them?* Without masking (hiding the value): `grp-privacy-officers`, through one ABAC (rules based on tags) policy. Everyone else with `SELECT` sees `***@domain`.
- *What do they feed?* The `column_lineage` query in production example 8 lists every later table and dashboard.

Three questions that took a week of guessing now take an afternoon.

> **Limit check:** Unity Catalog controls access that goes *through* it. It cannot see a CSV file that someone saved to a laptop, a copy in another cloud, or a Power BI dataset that loaded the data. Control of data that leaves the catalog belongs to [Chapter 8](#de-quality-governance) and the Security track.

#### The three-level namespace

Every object has a three-part name: `catalog.schema.object`. One **metastore** (the top-level store of metadata) per region sits above the catalogs, and all workspaces attached to it share it.

```mermaid
erDiagram
    METASTORE ||--o{ CATALOG : contains
    METASTORE ||--o{ EXTERNAL_LOCATION : registers
    METASTORE ||--o{ STORAGE_CREDENTIAL : registers
    CATALOG ||--o{ SCHEMA : contains
    SCHEMA ||--o{ TABLE : contains
    SCHEMA ||--o{ VIEW : contains
    SCHEMA ||--o{ VOLUME : contains
    SCHEMA ||--o{ FUNCTION : contains
    SCHEMA ||--o{ MODEL : contains
    STORAGE_CREDENTIAL ||--o{ EXTERNAL_LOCATION : "authorises"
    TABLE }o--o{ GOVERNED_TAG : "tagged with"
    TABLE ||--o{ LINEAGE_EDGE : "feeds or is fed by"
```

*At OmniRetail: catalog `omni`, schemas `bronze`, `silver` and `gold`, so the fact table is `omni.gold.fact_sales`.*

**Managed tables** are the default and the advised choice. Unity Catalog decides where the files live, and predictive optimization looks after them. Outside engines (Trino, DuckDB, Spark, Daft, Dremio) reach them only through the **Unity REST API** or the **Iceberg REST Catalog**, with short-lived credentials.

**Access by file path is not supported**. This closes the door that let two writers into the Parquet folder. Keep **external tables** for data that another system owns, and keep them few.

Storage access uses a **managed identity**. An Azure Databricks **access connector** holds an identity with a data role on the lake, and a Unity Catalog **storage credential** wraps it. No keys and no SAS tokens (temporary storage links). The pattern is [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings) in the Security track.

#### Grants

Permissions are given to groups and pass downwards:

- `USE CATALOG` and `USE SCHEMA` open the containers;
- `SELECT`, `MODIFY` and `CREATE TABLE` act on data;
- `SELECT` on a schema covers every table in it, now and in the future.

Every object has one **owner**, which should be a group, never a person. For example, a person goes away for three weeks, and until then nobody can give access to the table. At OmniRetail, the Entra group `grp-bi-readers` gets `SELECT` on `omni.gold`, engineers get `MODIFY` on `omni.silver`, and only the pipeline's service principal can change gold.

#### ABAC: policies that follow the data

Permissions say who can read a table. They cannot say "everyone can read `silver.dim_customer`, but only the privacy team sees real email addresses, and UK analysts see only UK rows". You could write a filtered view for each table. But with 1,400 tables, that would be impossible to maintain.

**Attribute-based access control (ABAC)**, GA since **2026-04-28**, works from **governed tags** (GA 2026-04-02):

1. Tag columns, for example `pii = email`. PII means personal data. **Data Classification** (GA 2026-04-20) can suggest tags by scanning the data.
2. Write a **policy** (rule) once at catalog, schema or table level: "mask columns tagged `pii = email` with `mask_email`, except for `grp-privacy-officers`". Row filters work the same way.
3. It applies to every matching column in that area, including next month's tables, materialized views and streaming tables.

> **Watch out!** ABAC became GA with a **breaking change for views** (a change that can break existing work). For views and functions over ABAC-protected tables, rules are now checked for the **session user** (the person running the query), **not the view owner**.
>
> - Before GA, a view owned by a powerful group could show unmasked data to everyone it was shared with.
> - After GA, the same view shows each user only what they are allowed to see.
>
> Anything that relied on the old behaviour now returns masked values. An example is a "service view" built to give unmasked data to a reporting group. Test every view over tagged tables, and redesign the ones that depended on the owner's rights.

Some ABAC features are still Beta (early test stage) as of 2026-11-30:

- rules at metastore level;
- DENY rules;
- identity attributes from Entra;
- context attributes (facts about the request);
- rules attached to views.

Cross-engine ABAC is also Beta (2026-05-28). With it, filters and masks are enforced on the server when outside engines read managed tables. Plan for these features, but do not depend on them yet.

**Edge cases and exceptions:**

- **Columns with no tag are not protected.** ABAC follows tags. So a new `customer_email_2` column that nobody tagged can be read by everyone with `SELECT`. Run classification on new tables, and alert on untagged columns that look like personal data.
- **Masks on join keys.** Masking `email` breaks any join or `GROUP BY` that uses it, for users who see the masked value. Join on a surrogate key (a made-up ID), never on a masked column.

#### Lineage

Unity Catalog records lineage **automatically, down to each column**. It covers Spark DataFrame and SQL work in all workspaces on the metastore, including jobs, notebooks, dashboards, model serving and registered outside items. The limits:

- the screen keeps lineage from 2024-09-01 onwards;
- the system tables `system.access.table_lineage` and `column_lineage` keep the last **395 days**, so copy them if you need longer;
- nothing survives **renames** or covers **RDD** code;
- impact analysis (what a change would affect) is Beta (2026-11-23).

Rekha's third question became one SQL query over `column_lineage`, shown in the code section.

> **Watch out!** Do not build long-term lineage on the data governance features of Microsoft Purview. Microsoft announced on **2026-11-12** that Purview Unified Catalog, Data Map and classic governance are retiring. Support ends on **2027-11-12**, and no new governance accounts are allowed. Governance moves to the Fabric **OneLake catalog**. Purview's security and compliance features (labels, DLP or data loss prevention, audit) stay.
>
> For OmniRetail this means: Unity Catalog lineage for everything Databricks touches, the OneLake catalog for Fabric items, and OpenLineage events (an open lineage format) for the rest. [Chapter 8](#de-quality-governance) builds this.

> 🔗 **Deep dive:** Why do lineage and classification matter to the business, and how do they fit into the way teams work? See [Classification and lineage: labels and the family tree](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree) in the Enterprise Architecture track.

#### Catalog commits: transactions across tables

**Catalog commits** (Delta tables whose commits the catalog manages), GA on Databricks since **2026-05-08**, make Unity Catalog the main record of commits. This allows:

- **transactions across many statements and tables** (the quarter close correction updates `gold.fact_sales` and `gold.restatement_log` together, or not at all);
- **safe writes from outside tools** through the Unity REST API.

They are off by default, except through Databricks' automatic upgrades. In OSS Delta the feature is part of the protocol, but no release note calls it GA yet. Check the current docs.

### OpenSharing: share the table, not a copy

**In plain English:** OpenSharing lets another company read your live table without you sending them a copy. You give access, and they read the current version. You remove access, and it stops.

**The everyday example:** lending a library card, not photocopying the book. Where the example is wrong: once a supplier has read the data, they can save their own copy. Removing access stops future reads, not what they already downloaded.

OmniRetail's top 30 suppliers want daily figures on how much of their stock sold. The old way was CSV files over SFTP. The data was old, and it could not be taken back.

**OpenSharing** (formerly Delta Sharing; renamed on 2026-06-10 under the Linux Foundation, with no breaking change) shares live tables. The reader's engine asks the sharing server for the files of the current version and gets short-lived, signed download links.

Nothing is copied, and removing permission stops access at once.

```mermaid
flowchart LR
    subgraph prov["OmniRetail provider"]
        G["omni.gold.supplier_sellthrough<br/>row filter per supplier via a view"]
        SH["Share: supplier_daily"]
        SS["Sharing server<br/>in Azure Databricks"]
    end
    subgraph recips["Recipients"]
        R1["Supplier on Databricks<br/>Databricks-to-Databricks, no token"]
        R2["Supplier using pandas or Power BI<br/>open recipient, OIDC federation"]
    end
    G --> SH
    SH --> SS
    SS -->|"short-lived file URLs"| R1
    SS -->|"short-lived file URLs"| R2
```

*Readers see the live table through the sharing server. Remove the permission, and the next read fails.*

The facts:

- There are three modes. **Databricks-to-Databricks** needs no tokens and also shares notebooks, volumes, models and agent skills. **Databricks-to-Open** uses a bearer token (a secret string) or OIDC federation (a trusted login). It is readable from Spark, pandas or Power BI. The third mode is servers you run yourself.
- You can share: Delta and managed Iceberg tables, views, materialized views, streaming tables, volumes, models and notebooks. **You cannot share tables with row filters or column masks.** So OmniRetail shares one limited view for each supplier.
- Old open-recipient tokens issued before 2026-02-25 **expire on 2027-02-25**. Replace them now.

> **Limit check:** the reader's queries run on *their* machines, but the files are read from *your* storage. So heavy readers appear on your bill as data transfer out and storage operations. Share narrow views that are already filtered (as OmniRetail does, one per supplier), not whole fact tables.

### When a whole region fails

Availability zones (separate data centres in one region) protect you from losing one building. They don't help when the whole region is unavailable. For that you need **disaster recovery**: a second workspace in another region, with what it needs to take over.

**The everyday example:** a theatre keeps a second stage in another town. A stage alone is useless unless the scripts, costumes and cast list are there too.

First agree two numbers with the business. **RPO** is how much recent data you may lose. **RTO** is how long you may be down. Then list what must reach the second region:

| What | How it usually gets there |
|---|---|
| Delta tables | Managed disaster recovery, or your own job with `DEEP CLONE` (a full copy of data and metadata) |
| Jobs, permissions and catalogue objects | Deployed from code to both regions |
| Secrets | Created in both regions |
| Streaming checkpoints and source events | Your own plan, designed and tested per stream |

Azure Databricks offers **managed disaster recovery**, which copies chosen catalogues and workspace items and handles the switch. You have to apply for access. In December 2026 it doesn't copy Structured Streaming, streaming tables, materialized views or Lakeflow pipelines. Check the current list.

A switch usually goes like this:

1. Decide to fail over (switch to the second region). Name the person who decides.
2. Stop writers in the first region, so two regions never write at once.
3. Check how old the copied data is.
4. Start jobs in the second region, and point reports to it.
5. Replay the events that are missing, using writes that are safe to repeat.

For OmniRetail, say the finance tables may be one hour behind, and may be down for four hours. These numbers are for illustration. An hourly copy plus paused jobs may be enough. Running everything twice would cost far more.

**Use** a second region when the business can't wait for the first to return. **Don't** use it to undo bad data. A wrong `MERGE` is copied too, so you still need time travel and backups.

The mistake people make is to rely on geo-redundant storage (storage that copies itself to another region). Databricks warns against it for tables: use a supported table copy instead. The other mistake is never practising the switch, or the journey back.

### Creating a file only if it does not exist

Many upload services first ask "does this file exist?" and then write it. Between those two steps, another request can create the same file. The second write then replaces the first one.

Think of two people who both see an empty chair and both sit down.

This is a **race**: the result depends on who is faster. Checking again doesn't help, because a gap always remains. The check and the write must be one step, done by the storage.

In Blob Storage, a write replaces an existing blob by default. Send the condition `If-None-Match: *` and the write succeeds only if no blob has that name. Otherwise it fails, and nothing changes. In .NET it looks like this.

```csharp
var options = new BlobUploadOptions
{
    Conditions = new BlobRequestConditions { IfNoneMatch = ETag.All }
};
await blob.UploadAsync(stream, options, ct);   // throws if the blob exists
```

Catch the error and decide what it means. A retry of your own upload can be treated as success if the content matches. A different file needs a new name or a message to the user.

Also design the names so that two customers can't meet. Put a tenant ID from the sign-in, not from the request body, at the start of the path. Add a unique ID for each upload.

Turn on versioning or soft delete as a safety net, so an overwritten file can return. These repair harm after it happens. The condition stops it.

The mistake is to test with one user. Send two uploads with the same name at the same moment.

## Boundaries, trade-offs and anti-patterns

Not every table needs a stream, and not every old version must be kept. Both cost money while nobody looks.

### When to use it

- **Delta (or managed Iceberg) for every shared table.** If there is more than one writer, or reading happens during writing, you need a transaction log.
- **Unity Catalog managed tables by default**, so predictive optimization, clustering, ABAC and lineage come at no extra work.
- **`CLUSTER BY AUTO`** for any large table that is filtered on more than a date.
- **`availableNow` streaming** when data may be an hour old. Keep always-on streams only where minutes matter.
- **Lakeflow pipelines** for medallion flows with expectations. **Real-time mode** for Kafka-to-Kafka signals that need under a second.

**A worked example: four tables, four answers.**

- **Supplier sales table:** Delta, managed, shared through a view.
- **Store pulse:** a micro-batch stream with a recalculation job, because minutes matter and late data must be counted.
- **Low-stock signal:** real-time mode, Kafka in and Kafka out, because the website needs it in under a second.
- **ERP purchasing extract**, loaded once a night and read by three analysts: a plain `availableNow` job with no always-on stream, because nothing about it needs one.

### When NOT to use it

Vikram has seen the store pulse. "Can't we have everything live, like this?"

"We can," says Seema. "Then the machines run all night too, and they wait for shops that are closed."

"Which decision would be better with it?" asks Nisha. For most tables, nobody in the room knows one.

- **Do not stream what a nightly batch can do**: always-on compute, checkpoints and state all cost money. For example, the purchasing extract arrives once a night. A stream would wait all day for it.
- **Do not use time travel as an archive.** Use deep clones at period end and long bronze retention.
- **Do not use UniForm when a reader must write.** Use a managed Iceberg table.
- **Do not partition tables under 1 TB**, and do not use real-time mode when the sink is Delta.
- **Do not build new lineage work on Purview data governance.** Its support ends on 2027-11-12.

### Hard boundaries and costs

Two rows of this table have already hurt OmniRetail, in weeks 3 and 4. Find them first.

| Boundary | Consequence |
|---|---|
| One log per table | No all-or-nothing across tables unless you turn on catalog commits. |
| Time travel ≤ min(log retention, file retention) | 7 days in practice with the defaults. Longer means paying to keep every rewritten file. |
| Liquid clustering: up to 4 keys, writer v7 / reader v3 | Old clients cannot read clustered tables. Cannot be combined with partitioning or ZORDER. |
| IcebergCompatV2 | No deletion vectors. V3 needs DBR 18 LTS and above and v3-capable readers. |
| Watermarks | Data later than the limit may be dropped. State grows with the limit. |
| Real-time mode | Kafka-like sources and sinks only, `update` mode, no `foreachBatch`, not in serverless notebooks or jobs. |
| Predictive optimization | Managed tables only, Premium plan, no ZORDER, not for shared-in tables. |
| OpenSharing | Tables with row filters or column masks cannot be shared directly. |
| ABAC | Rules on views are now checked for the session user; several features still Beta. |
| Lineage system tables | Last 395 days only; nothing across renames or for RDDs. |

> **Mini-challenge:** a product manager asks for the gold `fact_sales` table to be updated "in real time" with real-time mode. She wants the senior managers' dashboard never to be more than a second old. What do you tell her?
>
> <details><summary>Answer</summary>
>
> Real-time mode cannot write to Delta. Its sources and sinks are Kafka-like, and Delta is neither. So `fact_sales` stays on micro-batches.
>
> Then ask what decision needs data that is only seconds old. The honest answer may be "none, but it would be nice". Then a `processingTime` stream of about a minute, or an hourly `availableNow` job, serves the dashboard for much less money.
>
> </details>

## Tool and architecture showdown

Before you compare formats, ask one question: who writes to the table, and who only reads it? The UK finance team shows below why this comes first.

**Table format for shared lake tables**

| | Parquet folder | Delta (UC managed) | Delta with UniForm | Managed Iceberg (UC) |
|---|---|---|---|---|
| Writers at the same time | Unsafe | Optimistic concurrency | Same as Delta | Through the catalog |
| Readers outside Databricks | Any Parquet reader, may see half-done data | Unity REST API, Delta clients | Iceberg REST, read-only | Iceberg REST, read and write |
| Liquid clustering and predictive optimization | No | Yes | Yes | Yes (clustering on DBR 16.4 LTS+) |
| Deletion vectors | No | Yes | V3 only | V3 tables |
| Best for | Nothing shared | Platforms built mainly on Databricks | Databricks writes, others read | Many engines write |

**Streaming engine on Azure**

| Need | Choose | Why |
|---|---|---|
| Events into Delta, exactly once, data hours or minutes old | Structured Streaming, often `availableNow`, or a Lakeflow pipeline | Checkpoints plus the Delta sink that is safe to repeat. |
| Medallion flow declared, with quality rules | Lakeflow pipelines | Expectations, checkpoints managed for you, AUTO CDC. |
| Kafka-to-Kafka signals in under a second | Real-time mode | Delay in milliseconds; but no Delta sink. |
| Loading and routing with no code inside Fabric | Fabric Eventstreams | Many connectors and a Kafka address. Delivery is **at-least-once**, so make sinks safe to repeat. |
| Existing simple SQL stream jobs with outputs that Eventstream lacks | Azure Stream Analytics | Still supported. Its Power BI output stops on 2027-10-31. |

**A worked example: the UK finance team's request.** UK finance reads `gold.fact_sales` from Snowflake. They want to *write* a forecast table that Databricks jobs then read. Go through the format table:

- a Parquet folder fails at "writers at the same time";
- Delta with UniForm fails at "read-only";
- managed Iceberg passes: it can be read and written through the Iceberg REST Catalog.

So `fact_sales` stays Delta with UniForm for their reading. The forecasts become a managed Iceberg table. Production example 9 uses the same pattern for `omni.gold.supplier_forecasts`.

**Governance and lineage**

| Need | Choose |
|---|---|
| Permissions, ABAC, lineage for Databricks tables | Unity Catalog |
| Catalog and governance for Fabric items | OneLake catalog |
| Lineage from Airflow, dbt or Spark outside Databricks | OpenLineage; record important outside items in Unity Catalog external lineage (Public Preview) separately |
| New Purview Unified Catalog or Data Map work | No: retiring, end of support 2027-11-12 |

> **Interview tip:** the strongest platform answers end with a rule. Here it is: *every shared table goes through a catalog that owns its commits, its layout and its access; nobody touches the files directly*.

## Production code and pipeline blueprints

Here you get code for the lake, safe merges, streaming, audits and permissions.

> [!TIP]
> Put keys and a clear condition in your `MERGE`. It can then run again without adding duplicates.

### 1. Bicep: the lake, the access connector and its role

Unity Catalog reaches ADLS through an access connector's managed identity. There are no keys anywhere. API versions are shape only; check the current docs.

```bicep
param location string = resourceGroup().location

resource lake 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: 'stomnilakeprod'
  location: location
  sku: { name: 'Standard_ZRS' }
  kind: 'StorageV2'
  properties: {
    isHnsEnabled: true              // ADLS Gen2: atomic file operations for the Delta log
    allowSharedKeyAccess: false     // identities only
    minimumTlsVersion: 'TLS1_2'
    publicNetworkAccess: 'Disabled' // reach it through private endpoints
  }
}

resource ucConnector 'Microsoft.Databricks/accessConnectors@2024-05-01' = {
  name: 'ac-omni-uc'
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {}
}

// Storage Blob Data Contributor on the lake for Unity Catalog
resource ucBlobRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(lake.id, ucConnector.id, 'blob-data-contributor')
  scope: lake
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', 'ba92f5b4-2d11-453d-a403-e96b0029c9fe')
    principalId: ucConnector.identity.principalId
    principalType: 'ServicePrincipal'
  }
}
```

> 🔗 **Deep dive:** This lake needs private endpoints and DNS (name lookup). See [Three ways to make PaaS private, and why they're not the same thing](#az-private-endpoints-dns/h-three-ways-to-make-paas-private-and-why-they-re-not-the-same-thing).

### 2. From Parquet folder to a managed, clustered Delta table

```sql
-- One-off migration: read the old folder through an external location, write a UC managed table
CREATE TABLE omni.silver.store_sales
CLUSTER BY AUTO
TBLPROPERTIES (
  'delta.enableDeletionVectors'          = 'true',
  'delta.deletedFileRetentionDuration'   = 'interval 14 days', -- two weeks of undo for silver
  'delta.logRetentionDuration'           = 'interval 30 days'
)
AS SELECT * FROM parquet.`abfss://silver@stomnilakeprod.dfs.core.windows.net/store_sales/`;

-- Tables that must stay partitioned for old readers can be converted later (DBR 18.1+)
-- ALTER TABLE omni.silver.legacy_returns REPLACE PARTITIONED BY WITH CLUSTER BY (order_date, store_id);

-- What did the platform do to it last night?
SELECT operation_type, operation_status, start_time, end_time, usage_unit, usage_quantity
FROM system.storage.predictive_optimization_operations_history
WHERE catalog_name = 'omni' AND schema_name = 'silver' AND table_name = 'store_sales'
ORDER BY start_time DESC
LIMIT 20;   -- column names are shape only; check the current docs
```

### 3. The returns job as a safe, idempotent MERGE

```python
# Runs alongside the nightly job. Explicit date predicate avoids ConcurrentAppendException.
from delta.tables import DeltaTable
from pyspark.sql import functions as F, Window

refunds = (spark.read.table("omni.bronze.refunds")
           .where("ingest_date = current_date()"))

latest = (refunds
          .withColumn("rn", F.row_number().over(
              Window.partitionBy("order_id", "line_no").orderBy(F.col("refund_ts").desc())))
          .where("rn = 1").drop("rn"))

(DeltaTable.forName(spark, "omni.silver.store_sales").alias("t")
 .merge(latest.alias("s"),
        "t.order_date = s.order_date AND t.order_id = s.order_id AND t.line_no = s.line_no")
 .whenMatchedUpdate(
     condition="s.refund_ts > coalesce(t.refund_ts, timestamp'1900-01-01')",
     set={"refund_amount_usd": "s.refund_amount_usd", "refund_ts": "s.refund_ts"})
 .execute())
```

### 4. POS events: Event Hubs to bronze, then a watermarked aggregate with restatement

```python
# Event Hubs Kafka endpoint with Entra ID. The OAuth options are shape only:
# on Databricks, prefer a Unity Catalog service credential; check the current docs.
pos_raw = (spark.readStream.format("kafka")
    .option("kafka.bootstrap.servers", "evhns-omni-prod.servicebus.windows.net:9093")
    .option("subscribe", "pos-events")
    .option("kafka.security.protocol", "SASL_SSL")
    .option("kafka.sasl.mechanism", "OAUTHBEARER")
    .option("startingOffsets", "earliest")
    .load())

(pos_raw.select(F.col("value").cast("string").alias("payload"),
                F.col("timestamp").alias("ingest_ts"))
 .writeStream
 .option("checkpointLocation", "abfss://bronze@stomnilakeprod.dfs.core.windows.net/_checkpoints/pos_events")
 .trigger(processingTime="1 minute")
 .toTable("omni.bronze.pos_events"))          # append everything, no watermark

schema = "event_id STRING, store_id INT, amount_usd DECIMAL(12,2), event_time TIMESTAMP"
pos = (spark.readStream.table("omni.bronze.pos_events")
       .select(F.from_json("payload", schema).alias("e")).select("e.*")
       .withWatermark("event_time", "30 minutes")
       .dropDuplicatesWithinWatermark(["event_id"]))

pulse = (pos.groupBy(F.window("event_time", "15 minutes"), "store_id")
         .agg(F.sum("amount_usd").alias("sales_usd")))

def upsert_pulse(batch_df, batch_id):
    batch_df.createOrReplaceTempView("b")
    batch_df.sparkSession.sql("""
      MERGE INTO omni.gold.store_pulse t
      USING (SELECT window.start AS window_start, store_id, sales_usd FROM b) s
      ON t.window_start = s.window_start AND t.store_id = s.store_id
      WHEN MATCHED THEN UPDATE SET t.sales_usd = s.sales_usd, t.restated = false
      WHEN NOT MATCHED THEN INSERT (window_start, store_id, sales_usd, restated)
                            VALUES (s.window_start, s.store_id, s.sales_usd, false)""")

(pulse.writeStream.foreachBatch(upsert_pulse)
 .outputMode("update")
 .option("checkpointLocation", "abfss://gold@stomnilakeprod.dfs.core.windows.net/_checkpoints/store_pulse")
 .trigger(processingTime="1 minute")
 .start())
```

The Kafka client settings for Entra ID on Event Hubs are explained in [Kafka clients on the Event Hubs Kafka endpoint, with Entra ID](#messaging-kafka/h-5-kafka-clients-on-the-event-hubs-kafka-endpoint-with-entra-id) in the Messaging track. The hourly correction job computes the last 48 hours again from silver, using `availableNow` (or a plain batch read).

It MERGEs with `restated = true` where the value changed. Late events beyond the watermark are counted within the hour.

### 5. The medallion as a Lakeflow pipeline

```python
from pyspark import pipelines as dp
from pyspark.sql import functions as F

@dp.table(comment="ERP order extracts, exactly once via Auto Loader")
def bronze_erp_orders():
    return (spark.readStream.format("cloudFiles")
            .option("cloudFiles.format", "parquet")
            .option("cloudFiles.useManagedFileEvents", "true")   # shape only
            .load("abfss://bronze@stomnilakeprod.dfs.core.windows.net/erp/orders/"))

@dp.table(comment="Validated orders")
@dp.expect_or_fail("order_id_present", "order_id IS NOT NULL")
@dp.expect_or_drop("non_negative_amount", "net_amount_usd >= 0")
@dp.expect("known_channel", "channel IN ('store', 'online', 'click_collect')")
def silver_orders():
    return (spark.readStream.table("bronze_erp_orders")
            .withColumn("order_date", F.to_date("order_ts")))

dp.create_streaming_table("silver_dim_customer")
dp.create_auto_cdc_flow(                       # name and arguments are shape only
    target="silver_dim_customer",
    source="bronze_customer_changes",
    keys=["customer_id"],
    sequence_by=F.col("change_lsn"),
    apply_as_deletes=F.expr("op = 'D'"),
    stored_as_scd_type=2)

@dp.materialized_view(comment="Daily sales by store and channel",
                      cluster_by_auto=True)    # shape only
def gold_daily_store_sales():
    return (spark.read.table("silver_orders")
            .groupBy("order_date", "store_id", "channel")
            .agg(F.sum("net_amount_usd").alias("net_sales_usd")))
```

### 6. Real-time mode for low-stock signals

```python
# Kafka in, Kafka out, update mode. DBR 16.4+; not on serverless notebooks or jobs.
low_stock = (spark.readStream.format("kafka")
    .option("kafka.bootstrap.servers", "evhns-omni-prod.servicebus.windows.net:9093")
    .option("subscribe", "stock-movements")
    # ...SASL_SSL and OAuth options as in example 4...
    .load()
    .select(F.from_json(F.col("value").cast("string"),
            "sku STRING, store_id INT, on_hand INT").alias("m")).select("m.*")
    .where("on_hand <= 0")
    .select(F.to_json(F.struct("sku", "store_id", "on_hand")).alias("value")))

(low_stock.writeStream.format("kafka")
    .option("kafka.bootstrap.servers", "evhns-omni-prod.servicebus.windows.net:9093")
    .option("topic", "low-stock-signals")
    .option("checkpointLocation", "abfss://gold@stomnilakeprod.dfs.core.windows.net/_checkpoints/low_stock_rtm")
    .outputMode("update")
    .trigger(realTime="5 minutes")    # checkpoint interval, not latency
    .start())
```

### 7. Audit snapshots, history and erasure

```sql
-- Quarter close: an independent, queryable copy that no retention clock can delete
CREATE TABLE omni.gold.fact_sales_2026q4_close DEEP CLONE omni.gold.fact_sales;
COMMENT ON TABLE omni.gold.fact_sales_2026q4_close IS 'Quarter-close snapshot for audit. Do not modify.';

-- What changed, by whom, and when
DESCRIBE HISTORY omni.gold.fact_sales LIMIT 50;

-- Right to erasure: delete, physically purge soft-deleted rows, then VACUUM after retention
DELETE FROM omni.silver.dim_customer WHERE customer_id = 'C-0042117';
REORG TABLE omni.silver.dim_customer APPLY (PURGE);
-- ...retention period later, by schedule or predictive optimization:
VACUUM omni.silver.dim_customer;
```

### 8. Unity Catalog: grants, tags, an ABAC mask and a lineage query

```sql
GRANT USE CATALOG ON CATALOG omni TO `grp-bi-readers`;
GRANT USE SCHEMA, SELECT ON SCHEMA omni.gold TO `grp-bi-readers`;
ALTER TABLE omni.gold.fact_sales OWNER TO `grp-data-platform`;

ALTER TABLE omni.silver.dim_customer ALTER COLUMN email SET TAGS ('pii' = 'email');

CREATE FUNCTION omni.governance.mask_email(email STRING) RETURNS STRING
RETURN regexp_replace(email, '^[^@]+', '***');

-- ABAC policy: shape only, check the current docs for exact syntax
CREATE POLICY mask_pii_email ON SCHEMA omni.silver
  COLUMN MASK omni.governance.mask_email
  TO `account users` EXCEPT `grp-privacy-officers`
  FOR TABLES
  MATCH COLUMNS has_tag_value('pii', 'email') AS e
  ON COLUMN e;

-- Rekha's question: what is fed by customer email?
SELECT DISTINCT target_table_full_name, target_column_name, entity_type, entity_id
FROM system.access.column_lineage
WHERE source_table_full_name = 'omni.silver.dim_customer'
  AND source_column_name = 'email'
  AND event_date >= current_date() - INTERVAL 90 DAYS;
```

### 9. Open formats and sharing

```sql
-- Delta table readable as Iceberg v3, keeping deletion vectors (DBR 18 LTS+)
ALTER TABLE omni.gold.fact_sales SET TBLPROPERTIES (
  'delta.enableIcebergCompatV3' = 'true',
  'delta.universalFormat.enabledFormats' = 'iceberg');

-- A table other engines must write: managed Iceberg, v3
CREATE TABLE omni.gold.supplier_forecasts (supplier_id INT, sku STRING, week DATE, units INT)
USING ICEBERG
CLUSTER BY (supplier_id, week)
TBLPROPERTIES ('format-version' = '3');

-- OpenSharing (formerly Delta Sharing): one share, one recipient
CREATE SHARE supplier_daily COMMENT 'Daily sell-through for suppliers';
ALTER SHARE supplier_daily ADD VIEW omni.gold.v_sellthrough_supplier_118;
CREATE RECIPIENT supplier_118;          -- Databricks-to-Open; prefer OIDC federation
GRANT SELECT ON SHARE supplier_daily TO RECIPIENT supplier_118;
```

### Production checklist

Rekha reads this list with one question for each line: which bad week does it prevent? The line about retention and deep clones, for example, is week 3.

- [ ] Every shared table is a Unity Catalog managed table; no job writes to lake paths directly.
- [ ] MERGE conditions include the clustering or date columns, so writers working at the same time do not clash.
- [ ] Liquid clustering (`CLUSTER BY AUTO` where possible); no new partitioning or ZORDER.
- [ ] Predictive optimization is on; its history table is reviewed for cost every month.
- [ ] Retention is set on purpose for each table; deep clones at period end for anything that may be audited.
- [ ] Deletion vectors are set clearly, not left to the region's default; the erasure steps include `REORG … APPLY (PURGE)`.
- [ ] One checkpoint for each streaming query, outside lifecycle rules, with an alert when batch IDs start again.
- [ ] Watermarks are sized from measured lateness, with a way to recalculate from bronze.
- [ ] `foreachBatch` sinks are safe to repeat (`txnAppId`/`txnVersion` or a guarded MERGE).
- [ ] Expectations on every silver table; fail on bad keys, drop or warn on the rest.
- [ ] Groups own objects; ABAC tags on all personal data; every view over tagged tables tested after the session user change.
- [ ] Lineage system tables are copied to long-term storage before 395 days.
- [ ] The UniForm compatibility version matches the readers; the Spark version is fixed for open-source UniForm.
- [ ] OpenSharing readers use OIDC where possible; old tokens are replaced before 2027-02-25.

## War stories

All three stories begin with somebody who only wanted to keep things tidy or safe.

> **War story:** *The compaction that fought the MERGE.* A nightly `OPTIMIZE … ZORDER BY` on a partitioned table started at 02:00. A refunds MERGE into the same recent partitions started at 02:30. Most nights one of them failed with `ConcurrentDeleteReadException`, because compaction removed files the MERGE had read. The retry setting ran the MERGE again until compaction finished. So the job "worked", two hours late. **Lesson:** compaction is a writer like any other. Move to liquid clustering with predictive optimization, turn on row-level concurrency, and never schedule a rewrite of data that a busy writer is using.

> **War story:** *The view that went blank.* After ABAC became GA, a finance report view began to return masked email and phone columns. A powerful group owned the view and 40 analysts used it. Nothing had changed in the view. The rules were now checked for the analysts, not the view's owner. **Lesson:** read the GA notes for breaking changes. Then decide whether the analysts should see that data at all. Here they should not have, and the "bug" closed a gap.

> **War story:** *The checkpoint that was "cleaned up".* A team put a streaming job's checkpoint folder under a storage lifecycle rule to tidy temporary data. The rule deleted anything not changed for 30 days. The `state/` files for a total that rarely changed were older than 30 days, and were deleted. The query restarted with no state and sent out every window again. A month of totals in gold doubled. **Lesson:** checkpoints are production data. Keep them out of lifecycle rules, back them up with the table, and send an alert when a query's batch ID starts again.

## Interview corner

Practise explaining concurrent writes, streaming and governance with these questions.

**Q1. Walk me through what happens when two Spark jobs MERGE into the same Delta table at the same time.**

Both read the table at some version, say 420, and write new data files that nobody can see yet. Each then tries to create the next commit file, 421.json, with "create only if it does not exist". ADLS Gen2 supports this.

One wins. The loser reads the winning commit and checks whether it added or removed files in data the loser read. If not, it retries as 422 and succeeds. If yes, it raises an error, for example `ConcurrentAppendException` or `ConcurrentDeleteReadException`, and its files are left over for VACUUM.

I reduce conflicts by:

- putting the date or clustering columns in the MERGE condition;
- turning on deletion vectors and row tracking for row-level concurrency;
- never running two compactions at once.

**Q2. An auditor needs a table as of quarter close, three weeks ago. Time travel fails. Why, and what should you have done?**

Time travel needs both the log entry for that version and the data files it points to. Log entries are kept 30 days by default, and removed files 7 days, after which VACUUM deletes them.

On a table rewritten every night that gives about a week of history. A VACUUM with 24-hour retention, run after turning off the safety check, cut it to one day. `DESCRIBE HISTORY` can still list a version whose files are gone.

Time travel is an undo button. For audit, take a deep clone at period end. It copies the data and has its own history. Also keep bronze long enough to rebuild. You can raise retention for a whole table, but then it keeps every rewritten file.

**Q3. Explain watermarks with an example, and what happens to an event that arrives too late.**

The watermark is the latest event time seen minus the allowed lateness. Take 10-minute windows and a 15-minute watermark. Once the newest event is at 10:25, the watermark is 10:10.

So the 10:00–10:10 window is final: it is sent out in append mode and its state is removed. An event for 10:03 that arrives after that may be dropped.

Spark promises to count anything inside the limit, and promises nothing beyond it. I set the limit from measured lateness, keep bronze with no watermark, and recalculate from bronze for the rare very late events.

**Q4. What changed with Unity Catalog ABAC at GA, and why should a data engineer care?**

ABAC became GA on 2026-04-28. It uses governed tags plus row filter and column mask rules at catalog, schema or table level. The rules apply to every matching column, including future ones.

The breaking change: for views and functions over ABAC-protected tables, rules are checked for the session user, not the view owner. Views that used the owner's rights to show unmasked data now return masked values. Engineers must test views after turning on rules, and should stop using owner-rights views as a way to give access.

## Check your understanding

1. **Recall.** A file sits in a Delta table's folder but isn't named in any commit. Is it part of the table?

<details><summary>Answer</summary>

No. The log decides what belongs. It is a leftover file from a failed or uncommitted write. Readers cannot see it, and VACUUM removes it.

</details>

2. **What happens if** two jobs MERGE into the same table at the same time, on different dates, with the date in both MERGE conditions?

<details><summary>Answer</summary>

Both succeed. One wins the next version number. The other finds no overlap with what it read, and commits as the version after.

</details>

3. **What happens if** you turn off the retention check and run `VACUUM … RETAIN 24 HOURS`? Then you try to read a version from three days ago that the nightly MERGE has since rewritten.

<details><summary>Answer</summary>

`DESCRIBE HISTORY` still lists the version, but the data files it needs are gone, so the query fails. That is week 3's audit.

</details>

4. **Which would you choose?** A finance table must be shown exactly as at quarter close for seven years.

<details><summary>Answer</summary>

A `DEEP CLONE` at the agreed cut-off version, with an owner and access rules like any other table, plus long bronze retention. Not time travel, and never a shallow clone.

</details>

5. **Spot the bug.** A copied streaming job adds to the same Delta table through `foreachBatch`. It has a new checkpoint folder and the same fixed `txnAppId` as the original. Its first batches write nothing. Why?

<details><summary>Answer</summary>

The new query's batch IDs start again from 0. The table's log has already seen those `txnAppId`/`txnVersion` pairs from the original job. So Delta skips them as duplicates. Give each query its own `txnAppId`.

</details>

6. **Which would you choose?** An ERP feed that must be at most an hour old, run today by an always-on stream.

<details><summary>Answer</summary>

An `availableNow` job run every hour: the same checkpoints and exactly-once records, with no cluster running in between.

</details>

## Key takeaways

1. **The log is the table.** Files not in the log do not count. A commit is all or nothing because it is one file, created only if it does not exist, on ADLS Gen2.
2. **Optimistic concurrency works when writers touch different data.** Say so in the condition, and use row-level concurrency.
3. **Time travel is an undo button.** Two clocks (30-day log, 7-day files) limit it. Audit needs deep clones and bronze.
4. **Liquid clustering replaces partitioning and ZORDER.** `CLUSTER BY AUTO` and predictive optimization look after it for you.
5. **Exactly-once = replayable source + checkpoint + idempotent sink.** Delta is safe to repeat; `foreachBatch` is your job; Kafka is at-least-once.
6. **A watermark is a promise about what you will count.** Size it from data, and recalculate from bronze for the rest. Real-time mode is for Kafka-like paths that need under a second.
7. **Lakeflow pipelines (`from pyspark import pipelines as dp`)** declare the medallion flow with expectations. Auto Loader feeds them exactly once.
8. **Unity Catalog gives every table an owner, a rule and a lineage.** Remember the ABAC view change, and do not build on Purview data governance.

## Next steps

- [Chapter 6: Snowflake, Databricks SQL and Fabric](#de-warehouse-showdown)
- [Interview bank, Tier 2](#de-interview-tier2)
- [Data orchestration and platform cheat sheet](#de-cheatsheet)

## Sources

- Delta Lake: [Transaction protocol (PROTOCOL.md)](https://github.com/delta-io/delta/blob/master/PROTOCOL.md) and [release notes, 4.0.0 to 4.5.0](https://github.com/delta-io/delta/releases)
- Microsoft Learn (Azure Databricks): [Isolation levels and write conflicts](https://learn.microsoft.com/azure/databricks/optimizations/isolation/), [Work with table history](https://learn.microsoft.com/azure/databricks/delta/history), [VACUUM](https://learn.microsoft.com/azure/databricks/tables/operations/vacuum) and [Deletion vectors](https://learn.microsoft.com/azure/databricks/tables/features/deletion-vectors)
- Microsoft Learn: [Use liquid clustering for tables](https://learn.microsoft.com/azure/databricks/tables/clustering), [Predictive optimization](https://learn.microsoft.com/azure/databricks/optimizations/predictive-optimization), [OPTIMIZE](https://learn.microsoft.com/azure/databricks/tables/operations/optimize) and [Tune file size](https://learn.microsoft.com/azure/databricks/tables/tune-file-size)
- Microsoft Learn: [Read Delta tables with Iceberg clients (UniForm)](https://learn.microsoft.com/azure/databricks/delta/iceberg-reads), [Iceberg v3](https://learn.microsoft.com/azure/databricks/iceberg/iceberg-v3) and [Unity Catalog managed tables](https://learn.microsoft.com/azure/databricks/tables/managed)
- Apache Iceberg: [Table spec, versions 1 to 3](https://iceberg.apache.org/spec/) and [releases](https://github.com/apache/iceberg/releases)
- Apache Spark: [Structured Streaming programming guide](https://spark.apache.org/docs/latest/streaming/index.html), [Real-time mode](https://spark.apache.org/docs/latest/streaming/real-time-mode.html), [Spark Declarative Pipelines](https://spark.apache.org/docs/latest/declarative-pipelines-programming-guide.html) and [Spark 4.3.0 release notes](https://spark.apache.org/releases/spark-release-4-3-0.html)
- Databricks docs: [Watermarks](https://docs.databricks.com/aws/en/structured-streaming/watermarks), [Triggers](https://docs.databricks.com/aws/en/structured-streaming/triggers), [Real-time mode reference](https://docs.databricks.com/aws/en/structured-streaming/real-time/reference), [Delta table streaming reads and writes](https://docs.databricks.com/aws/en/structured-streaming/delta-lake) and the [real-time mode GA announcement](https://www.databricks.com/blog/announcing-general-availability-real-time-mode-apache-spark-structured-streaming-databricks)
- Microsoft Learn: [Auto Loader](https://learn.microsoft.com/azure/databricks/ingestion/cloud-object-storage/auto-loader/), [Lakeflow Spark Declarative Pipelines](https://learn.microsoft.com/azure/databricks/ldp/), [Where is DLT?](https://learn.microsoft.com/azure/databricks/ldp/concepts/where-is-dlt) and Databricks [expectations](https://docs.databricks.com/aws/en/ldp/expectations)
- Microsoft Learn: [Unity Catalog ABAC](https://learn.microsoft.com/azure/databricks/data-governance/unity-catalog/abac/), [Data lineage](https://learn.microsoft.com/azure/databricks/data-governance/unity-catalog/data-lineage) and the [April](https://learn.microsoft.com/azure/databricks/release-notes/product/2026/april) and [May 2026](https://learn.microsoft.com/azure/databricks/release-notes/product/2026/may) release notes
- Microsoft Learn: [OpenSharing (formerly Delta Sharing)](https://learn.microsoft.com/azure/databricks/opensharing/) and Databricks blog: [Delta Sharing is now OpenSharing](https://databricks.com/blog/delta-sharing-opensharing-what-changed-whats-next)
- Microsoft: [Partner Center announcement on Purview data governance retirement, November 2026](https://learn.microsoft.com/partner-center/announcements/2026-november)
- Microsoft Learn: [Eventstreams overview](https://learn.microsoft.com/fabric/real-time-intelligence/event-streams/overview) and [Stream Analytics Power BI output](https://learn.microsoft.com/azure/stream-analytics/power-bi-output)
- OpenLineage: [documentation](https://openlineage.io/docs/)
- Tyler Akidau and others, *Streaming Systems* (O'Reilly, 2018), for general ideas on event time, watermarks and windows
- Microsoft Learn (Azure Databricks): [Disaster recovery](https://learn.microsoft.com/azure/databricks/admin/disaster-recovery) and [Managed disaster recovery](https://learn.microsoft.com/azure/databricks/admin/managed-disaster-recovery)
- Microsoft Learn: [Conditional headers for Blob service operations](https://learn.microsoft.com/rest/api/storageservices/specifying-conditional-headers-for-blob-service-operations)
