---
title: Chapter 5 · Delta Lake, Unity Catalog and streaming pipelines
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: How the Delta transaction log turns a folder of Parquet files into an ACID table on ADLS Gen2, how optimistic concurrency, time travel, VACUUM, deletion vectors, OPTIMIZE, liquid clustering and predictive optimization really work, how Structured Streaming handles triggers, checkpoints, watermarks, exactly-once sinks and real-time mode, how Auto Loader and Lakeflow Spark Declarative Pipelines build the medallion layers with expectations, and how Unity Catalog, UniForm, managed Iceberg and OpenSharing give every table an owner, a lineage and an open door.
---

## In short

A data lake without a table format is a shared folder: every reader sees whatever happens to be on disk at that moment. That works while one script writes one folder at night. It fails the first time two jobs write the same folder at once, which is what happens to OmniRetail Data in month 4.

**Delta Lake** fixes this with one idea: **a table is the list of files named in its transaction log, not the files sitting in the folder**. Every change writes new Parquet files first, then adds one small JSON commit to `_delta_log/`. A commit either appears whole or not at all, so readers always see a complete version. Two writers that collide are sorted out by **optimistic concurrency**: one wins, and the other checks whether the winner touched the same data before it retries or fails.

Everything else in this chapter builds on that log:

- **Time travel** reads an older version, but only while the old log entries and data files exist; **VACUUM** deletes removed files after 7 days by default. It's not an audit archive.
- **Schema enforcement** rejects writes that don't match; **schema evolution** widens the table on purpose. **Deletion vectors** mark deleted rows instead of rewriting files, and **OPTIMIZE** compacts small files.
- **Liquid clustering** replaces partitioning and ZORDER on Databricks. `CLUSTER BY AUTO` picks the keys, and **predictive optimization** (on by default for Unity Catalog managed tables) runs the maintenance. Learn ZORDER only to retire it.
- **UniForm** and **managed Iceberg** let Iceberg readers such as Snowflake and Trino read the same files.
- **Structured Streaming** treats a stream as a growing table: checkpoints record progress, watermarks decide how long to wait for late events, and a Delta sink gives exactly-once results. **Real-time mode** (GA on Databricks since 2026-03-19) brings Kafka-shaped pipelines down to milliseconds.
- **Auto Loader** picks up files exactly once, and **Lakeflow Spark Declarative Pipelines** (formerly Delta Live Tables) declare the medallion flow with data quality **expectations**.
- **Unity Catalog** adds owners, grants, attribute-based policies and column-level lineage. **OpenSharing** (formerly Delta Sharing) shares tables without copying them.

Versions to anchor on, as of December 2026:

| Component | Current state |
|---|---|
| Apache Spark | 4.3.0 (2026-10-30). ANSI mode on by default. |
| Delta Lake (OSS) | 4.4.1 (2026-10-05), built for Spark 4.2, 4.1 and 4.0. |
| Apache Iceberg | 1.12.0 (2026-09-30). Spec v3 is final; v4 is in development. |
| Liquid clustering | GA for Delta on DBR 15.4 LTS+, managed Iceberg on DBR 16.4 LTS+. |
| Unity Catalog ABAC | GA 2026-04-28, with a breaking change for views. |
| Catalog commits | GA 2026-05-08 (multi-table transactions). |
| Managed Iceberg and Iceberg v3 features | GA 2026-05-21. |
| Real-time mode | GA on Databricks 2026-03-19 (DBR 16.4+). In OSS Spark: stateless 4.1, stateful 4.3. |

> 🔗 **Deep dive:** this chapter assumes you know how Spark plans and runs a job, which [Chapter 4](#de-spark-internals) covers, including the 2 million small files it left behind. Delivery guarantees in general (at-least-once, idempotency, the "exactly-once" myth) are in [Exactly-once: the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version) in the Messaging track. This chapter applies them to Spark and Delta only.

## The 6:00 AM pipeline failure

### Month 4, Tuesday 05:52: two writers, one folder

The 5 TB daily orders job from month 3 is fixed and finishes at 04:10 most nights. Shubhangi Nerurkar's 7:00 AM executive dashboard has been on time for three weeks.

On Tuesday it isn't. At 05:52 the job that builds `gold.fact_sales` fails with `FileNotFoundException` on a file in the silver store-sales folder, `abfss://silver@stomnilakeprod.dfs.core.windows.net/store_sales/`. The on-call engineer reruns it at 06:20 and it succeeds. At 07:00 the dashboard shows Monday's UK store revenue at **1.7 times** its usual level. The UK managing director emails Bharat Ketkar his congratulations at 07:08. Shubhangi pulls the dashboard at 07:15.

By 09:00 the cause is clear, and nobody did anything wrong. `silver.orders` has been a Delta table since week 1 ([Chapter 1](#de-elt-medallion)), but the store sales and returns that feed `gold.fact_sales` beside it still live in an older folder that nobody migrated. That store-sales "table" is a folder of plain Parquet files, partitioned by `order_date`, with two writers:

1. The main nightly store-sales job, which rewrites yesterday's partition with dynamic partition overwrite.
2. A returns-correction script that Dinesh Lokhande wrote two years ago, which rewrites the same partition when late refunds arrive. It used to run at 01:00, long after the old nightly job finished. Last week the refunds feed moved to hourly, so on Monday night it ran at 04:00, while the main job was still writing.

Plain Parquet has no idea that two writers exist:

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
    Note over Gold,Folder: The 06:20 rerun reads both sets, so Monday is counted almost twice
```

*No locks, no versions, no "commit". Whatever is in the folder when you list it is the table.*

> **Aha!** A Parquet folder has no notion of "the current version". A reader that lists the folder in the middle of a write sees part of one writer's output and part of another's. Every fix that tries to bolt locking onto plain folders (marker files, "_SUCCESS" flags, a lock row in Azure SQL) eventually races. The real fix is to stop asking the folder what the table is.

### 10:30: the decision to move to Delta

Silver orders and gold moved to Delta in week 1, but a few dozen older folders, written by scripts like Dinesh's, were still plain Parquet. Vrushali Dandekar, the data platform lead, has wanted to finish the job ever since. By lunchtime Bharat approves her plan: convert every remaining shared folder to Delta, starting with multi-writer tables; register them in Unity Catalog under the `omni` catalog as managed tables; and turn the returns script into a `MERGE` that can safely run alongside the main job. The conversion takes two weeks. Then the rest of the month's problems arrive, one per week.

### Week 2: the ZORDER job that never finishes

The silver orders table, Delta since week 1, is about 140 TB, partitioned by `order_date`. With the conversions done, Vrushali's team adds a nightly `OPTIMIZE … ZORDER BY (store_id, customer_id)` for the BI and chatbot filters. It runs for six hours. ZORDER rewrites every file in each partition it touches, so one late refund in an old partition rewrites that whole partition. And when analysts start filtering by `channel`, changing the ZORDER columns means rewriting the whole table.

Vrushali puts one line on the board: "ZORDER is a sort we pay for again every night. **Liquid clustering** is a sort we pay for once, incrementally."

### Week 3: the audit and the vanished history

Kalpana Bhonsle, the governance and privacy lead, forwards a request from the external auditor. They want the orders table **exactly as it stood at quarter close**, 24 days ago, to reconcile against the general ledger.

"That's easy," someone says. "Delta has time travel."

```sql
SELECT SUM(net_amount_usd)
FROM omni.silver.orders TIMESTAMP AS OF '…quarter close…';
```

`DESCRIBE HISTORY` still lists the quarter-close version. The query fails anyway: the files that version points to are gone. In week 2 the ZORDER rewrites had doubled the table's storage, and a well-meaning clean-up script, written to bring storage back down, ran `VACUUM … RETAIN 24 HOURS` after switching off Delta's retention safety check. Every nightly `MERGE` had replaced the files it touched, so the quarter-close files went in the first clean-up.

The script did what it was asked to do: cut storage. Nothing in the platform said that retention on this table mattered to an audit, and nothing stopped a script from turning the safety check off. (Even with the 7-day default, a version 24 days old on a table rewritten nightly would have been out of reach.) The team rebuilds the figure from bronze over three days, and the auditor accepts it with a written finding.

### Week 4: Saturday's lost sales

Store point-of-sale events flow through **Azure Event Hubs** to a streaming job behind the "store pulse" dashboard: sales per store per 15 minutes, which regional managers watch on Saturdays.

On Saturday, 14 stores in the north of England lose their network link for three hours. The tills keep selling and buffer the events, and at 14:10 three hours of events arrive at once. The aggregation uses a **30-minute watermark** and has already closed the windows from 11:00 to 13:30, so Spark drops the late events. The dashboard shows those stores with near-zero sales all morning. The events aren't lost: the bronze stream appends everything without a watermark. But the aggregate never sees them.

### Week 5: "Who owns this table?"

The legacy Hive metastore holds about 1,400 tables. Kalpana asks three questions for the privacy register: which tables contain customer email addresses, who can read them, and which dashboards and models they feed. Nobody can answer within a week. Owners are recorded as whichever service principal created the table. Access is granted on the storage account, so "who can read" means 63 people and 11 service principals. Lineage lives in people's heads.

### The review: why the system allowed it

You run the month 4 review with Vrushali, Kalpana and Dinesh. Dinesh starts by apologising for the returns script. You stop him: the script did what it was built to do for two years. The folder let two writers in, the defaults kept seven days of files, the watermark was set for Tuesday traffic, not Saturday outages, and the catalog never asked for an owner.

```mermaid
timeline
    title Month 4, one crisis per week
    section Week 1
        Tuesday 05.52 : Two writers corrupt the silver store-sales folder
        Tuesday 07.00 : UK revenue shows 1.7 times normal
        Tuesday 10.30 : Decision to move every remaining Parquet folder to Delta
    section Week 2
        Nightly : ZORDER on the 140 TB silver orders table runs for six hours
    section Week 3
        Audit : Time travel to quarter close fails after a 24-hour VACUUM
    section Week 4
        Saturday : Late POS events from 14 stores fall behind the watermark
    section Week 5
        Privacy register : Nobody can name owners, readers or lineage for 1400 tables
```

*Five symptoms of one gap: the lake had files, but no tables, no owners and no rules about time.*

The design goals you write on the whiteboard:

| Problem | Goal | Mechanism in this chapter |
|---|---|---|
| Two writers, one folder | Writers never corrupt each other; readers always see a complete version | Delta transaction log and optimistic concurrency |
| ZORDER rewrites everything | Layout that is incremental and can change | Liquid clustering, `CLUSTER BY AUTO`, predictive optimization |
| Time travel gone for the audit | Recoverable history by table class; auditable history for years | Retention per table class, predictive optimization instead of ad hoc VACUUM scripts, period-end `DEEP CLONE` snapshots |
| Saturday's late events | Late data is counted, eventually and visibly | Watermarks sized by evidence, plus a restatement path from bronze |
| No owners or lineage | Every table has an owner, policies and lineage | Unity Catalog, governed tags, ABAC and system lineage tables |

## Under the hood

### Delta in one picture: a folder of files plus a ledger

Think of a land registry. Fields and houses exist on the ground, but who owns what is decided by the registry's ledger. If someone builds a shed on your field without registering it, the shed exists, but it isn't yours. If the registry records a sale, the sale is real the moment the entry is written, however long the paperwork took.

A Delta table works the same way. The Parquet data files are the houses. The `_delta_log` folder is the registry. A file that isn't named in the log is not part of the table, even though it sits in the folder. A file that the log marks as removed is no longer part of the current version, even though it stays on disk until VACUUM deletes it.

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

*The log decides membership. `part-0099` was written by a job that crashed before committing, so no reader ever sees it.*

### What is inside a commit

Each commit is a newline-delimited JSON file named after its version number, padded to 20 digits. Each line is one **action**. The main ones are:

| Action | What it says |
|---|---|
| `protocol` | Minimum reader and writer versions and required table features. Older clients refuse tables they can't handle safely. |
| `metaData` | Schema, partition columns and table properties. |
| `add` | A file joins the table, with **statistics**: row count, min, max and null count per column. |
| `remove` | A file leaves the current version. It stays on disk for time travel until VACUUM. |
| `txn` | An application ID and version that make streaming retries idempotent. |
| `commitInfo` | Who, when and which operation: what `DESCRIBE HISTORY` shows. |

A trimmed commit for the returns `MERGE` looks like this (shape only; real commits carry more fields):

```json
{"commitInfo":{"timestamp":1767000000000,"operation":"MERGE","operationParameters":{"predicate":"[\"(t.order_id = s.order_id)\"]"},"readVersion":420,"isolationLevel":"WriteSerializable","isBlindAppend":false}}
{"remove":{"path":"order_date=2026-11-30/part-0002.parquet","deletionTimestamp":1767000000000,"dataChange":true}}
{"add":{"path":"order_date=2026-11-30/part-0003.parquet","size":268435456,"dataChange":true,"stats":"{\"numRecords\":1840022,\"minValues\":{\"store_id\":12},\"maxValues\":{\"store_id\":988},\"nullCount\":{\"store_id\":0}}"}}
```

The `stats` on each `add` are what make Delta fast without indexes. A query with `WHERE store_id = 40` skips every file whose min/max range doesn't include 40. This is **data skipping**, and liquid clustering exists to make those ranges narrow.

### Checkpoints: how a reader finds the current version quickly

Replaying thousands of JSON files on every query would be slow. So every so often the writer also produces a **checkpoint**: a Parquet file that holds the complete state of the table at one version, meaning every live file and the current metadata. (OSS Delta writes one every 10 commits by default, controlled by `delta.checkpointInterval`; Databricks manages this itself. Check the current docs for your runtime.) A small `_last_checkpoint` file points at the newest one.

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

*A reader pins one version. Writers that commit while it runs don't change what it sees.*

That last note is the read half of ACID: **snapshot isolation**. It's the same idea as row versioning in a database, which keeps old versions so readers never block writers; [MVCC: every row is a stack of dated photographs](#db-postgres-mvcc/h-mvcc-every-row-is-a-stack-of-dated-photographs) in the Databases track explains it for PostgreSQL. Delta does it with whole files instead of rows.

### Optimistic concurrency: how two writers agree

Delta has no lock server. Writers are **optimistic**: each does its work and checks at the very end, like two people editing a wiki page. The first save succeeds. At the second save the wiki asks: "did the other person touch the paragraphs you edited?" If not, your edit goes in. If so, you get a conflict.

The steps are:

1. **Read.** The writer records the table version it started from, say 420, and which files it read.
2. **Write.** It writes new Parquet files. They are invisible, because no commit names them yet.
3. **Commit.** It tries to create `00000000000000000421.json`. The storage must guarantee that **only one writer can create a given file name**. If the file already exists, the attempt fails.
4. **Check and retry.** If version 421 was taken, the writer reads what the winning commit changed. If the winner didn't touch anything this writer read or depends on, it simply tries again as version 422. If it did, the writer throws a conflict exception and its new files become orphans for VACUUM to clean up.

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

When the two writers do overlap, Delta raises a specific exception. The names below are the ones Databricks documents for its runtime; check the current docs for the exact matrix on your version.

| Exception | What happened | Typical fix |
|---|---|---|
| `ConcurrentAppendException` | Another writer added files in data this operation read. | Narrow the predicate, for example add `t.order_date = s.order_date` to the MERGE condition. |
| `ConcurrentDeleteReadException` | Another writer removed a file this operation read. | Same; or serialise the two jobs. |
| `ConcurrentDeleteDeleteException` | Two writers removed the same file, such as two OPTIMIZE runs. | Never run compaction twice at once. |
| `MetadataChangedException` | Another writer changed the schema or properties. | Change schemas in a quiet window. |
| `ConcurrentTransactionException` | Two streams share a checkpoint or `txnAppId`. | One checkpoint per query. |
| `ProtocolChangedException` | Another writer enabled a table feature. | Retry; treat feature upgrades as changes. |

Two settings change how often these happen:

- **Isolation level.** The default, `WriteSerializable`, lets blind appends commit even when a concurrent MERGE read the same data. `Serializable` is stricter and conflicts more. Stay on the default.
- **Row-level concurrency.** With **deletion vectors** and **row tracking**, Databricks detects conflicts per row instead of per file, so MERGEs updating different rows of one file no longer collide. Liquid clustering turns both on.

> **Interview tip:** for "how does Delta handle concurrent writers?", give three parts: put-if-absent on the next commit file gives mutual exclusion; the loser checks for logical conflicts against what it read; and narrow predicates plus row-level concurrency reduce conflicts. Add that it relies on the storage's atomic "create if absent", which ADLS Gen2 provides.

### ACID on ADLS Gen2: what the storage gives and what Delta adds

Each letter of ACID comes from a different place:

| Property | Where it comes from |
|---|---|
| **Atomicity** | A commit is one file. It exists or it doesn't. Data files written before a failed commit are never referenced. |
| **Consistency** | The `protocol` and `metaData` actions enforce the schema, constraints such as `NOT NULL` and `CHECK`, and the features a writer must understand. |
| **Isolation** | Readers pin a snapshot. Writers use optimistic concurrency with `WriteSerializable` by default. |
| **Durability** | The storage. ADLS Gen2 keeps data redundant according to the account's replication setting. |

Azure Data Lake Storage with a **hierarchical namespace** offers atomic single-file operations, including "create only if it doesn't exist", which is the primitive step 3 needs. So several clusters, or several Delta-aware engines, can commit to one table safely on ADLS without an external coordinator.

The limit: the log orders commits for **one table**. If the nightly job updates `gold.fact_sales` and `gold.dim_store` and fails between them, one is updated and the other isn't. Unity Catalog **catalog commits** (GA 2026-05-08) fix this; see the Unity Catalog section.

> **Watch out!** ACID covers commits through the Delta protocol only. Anyone who deletes or overwrites files directly in the storage account (Storage Explorer, `azcopy`, a lifecycle-management rule, a well-meaning clean-up script) can still break the table, because the log will name files that no longer exist. Unity Catalog managed tables close this door by not allowing path-based access at all.

### Time travel and the two retention clocks

Because removed files stay on disk and the log keeps old versions, you can read the table as it was:

```sql
SELECT * FROM omni.silver.orders VERSION AS OF 418;
SELECT * FROM omni.silver.orders TIMESTAMP AS OF '2026-11-28T06:00:00Z';
RESTORE TABLE omni.silver.orders TO VERSION AS OF 418;
```

Time travel depends on **two independent clocks**, and week 3's audit failure came from treating them as storage settings rather than promises:

1. **Log retention**, `delta.logRetentionDuration`, default **30 days**. When a checkpoint is written, log entries older than this can be cleaned up. Without the log entry, Delta doesn't know which files made up that version.
2. **Deleted-file retention**, `delta.deletedFileRetentionDuration`, default **7 days**. VACUUM permanently deletes data files that were removed from the table more than this long ago and that no current version needs.

You can time travel only as far back as **the shorter of the two**, in practice 7 days with the defaults, and only if VACUUM has run. On DBR 18.0 and above, `deletedFileRetentionDuration` is the property that controls VACUUM retention. Going below 7 days trips a safety check, `spark.databricks.delta.retentionDurationCheck.enabled`, which you'd have to turn off on purpose.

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

*The log still knew the version; the files were gone in two days. Even the default would only have bought a week.*

So what do you do about audits? Three rules:

- **Time travel is an undo button, not an archive.** Set retention **by table class** (for example 7 days for bronze, 14 for silver and gold), let predictive optimization run VACUUM instead of ad hoc scripts, and never disable the retention check in production.
- **Snapshot at period end.** `CREATE TABLE omni.gold.fact_sales_2026q3_close DEEP CLONE omni.gold.fact_sales` copies the data, keeps its own history and depends on no retention clock. (A **shallow** clone still points at the source's files, so VACUUM on the source can break it. Never use one for audit.)
- **Bronze is the long-term memory.** Keep raw data append-only with long retention, so any gold figure can be rebuilt. That's what saved the week 3 audit, slowly.

**VACUUM LITE** (Public Preview, DBR 16.4 LTS and above) finds expired files from the log instead of listing storage, which is much faster on huge tables. It needs a successful full VACUUM within the log retention window, or it asks for `VACUUM FULL`, the default mode.

### Schema enforcement vs schema evolution

Delta rejects a write with an extra column, a missing non-nullable column or an incompatible type. That's **schema enforcement**, and it's what you want in silver and gold. (It can't catch a column whose *meaning* changes without its type changing; that's [Chapter 8](#de-quality-governance).) **Schema evolution** is the deliberate opposite:

- `.option("mergeSchema", "true")` on a write adds new columns.
- For MERGE, enable automatic schema evolution for the statement. Databricks also supports `MERGE WITH SCHEMA EVOLUTION`. (Check the current docs for the syntax on your runtime.)
- **Type widening** changes a column's type without rewriting data, for example `INT` to `BIGINT` or `FLOAT` to `DOUBLE`. It left preview in Delta 4.0, and from 4.1 the default automatic widening mode is `always`.
- **Column mapping** lets you rename and drop columns without rewriting files, because Parquet columns are mapped by ID instead of by name.

The rule for OmniRetail is one sentence per layer:

| Layer | Schema rule |
|---|---|
| Bronze | Evolve. Accept new columns. Put anything unparseable in a rescued-data column so nothing is dropped. |
| Silver | Enforce. Changes arrive through a reviewed pull request that alters the table first. |
| Gold | Enforce, plus a data contract (Chapter 8). |

### Deletion vectors: crossing out a line instead of reprinting the book

Without deletion vectors, deleting one row from a 256 MB Parquet file means **rewriting the whole file**, so a MERGE touching 50,000 rows across 8,000 files rewrites 8,000 files ("copy-on-write"). A **deletion vector** is a small bitmap next to the file saying "rows 17, 902 and 40,113 are deleted". Readers apply it as they scan, and an update becomes "mark the old row, write the new row to a small new file" ("merge-on-read"): cheap writes, slightly more read work, periodic compaction.

The facts that matter:

- On Databricks, enable them with the table property `delta.enableDeletionVectors` or the workspace setting "Auto-Enable Deletion Vectors". The default value of that setting **varies by region** while it rolls out, so set it explicitly rather than assuming.
- **Liquid clustering turns deletion vectors and row tracking on** by default.
- Deleted rows are **still physically present** in the old files. For a privacy erasure that must remove the data, run `REORG TABLE … APPLY (PURGE)` (or OPTIMIZE) to rewrite the affected files, then VACUUM after the retention period. Kalpana's right-to-erasure runbook has exactly those three steps and a date on the last one.
- Iceberg readers through **IcebergCompatV2** can't handle deletion vectors; **IcebergCompatV3** can. More on that under UniForm.

### OPTIMIZE: paying the small-file tax

Streaming writes, frequent MERGEs and over-partitioned tables produce small files; Chapter 4 ended with 2 million. **OPTIMIZE** bin-packs them into large ones (OSS Delta targets 1 GB; Databricks autotunes from 256 MB for smaller tables up to 1 GB at 10 TB), and running it twice does nothing the second time. On Databricks, **optimized writes** and **auto compaction** prevent many small files in the first place; both are always on for MERGE, UPDATE and DELETE.

### ZORDER (legacy) vs liquid clustering

Picture a library. **Partitioning** puts books in separate rooms by year: great if every visitor asks for one year, terrible if rooms end up holding three books each. **ZORDER** re-shelves a whole room by an interleaving of two or three attributes; changing the attributes means re-shelving the library. **Liquid clustering** is a librarian who shelves new books near their neighbours and tidies only the messy shelves, and you can change the shelving rule at any time.

| | Hive-style partitioning | ZORDER (legacy) | Liquid clustering |
|---|---|---|---|
| Granularity | Directory per value | Sort within files of each partition | Clustering across files, managed by Delta |
| Cost of new data | Low | Rewrites whole partitions each run | Incremental: only unclustered data |
| Change the keys | Rewrite table | Rewrite table | `ALTER TABLE … CLUSTER BY`, no rewrite needed |
| Number of keys | Any, but each multiplies directories | Two or three in practice | Up to 4 |
| High-cardinality key | Disaster (millions of folders) | Fine | Fine |
| Combine with others | With ZORDER | With partitioning | Neither: it replaces both |
| Predictive optimization | n/a | Ignored; it doesn't run ZORDER | Runs it, and can choose the keys |

Liquid clustering is GA for Delta on DBR 15.4 LTS+ and for managed Iceberg on DBR 16.4 LTS+, and Databricks recommends it for **all new tables**. Details worth knowing:

- `OPTIMIZE` on a clustered table is incremental; `OPTIMIZE FULL` (DBR 16.0+) reclusters everything, for example after changing keys. DBR 18.1 adds `OPTIMIZE … FULL WHERE` and `ALTER TABLE … REPLACE PARTITIONED BY WITH CLUSTER BY` to convert a partitioned table in place.
- Migration rule: existing partition and ZORDER columns become the clustering keys.
- Clustered tables need writer version 7 and reader version 3. Check every reader first.

**`CLUSTER BY AUTO`** lets predictive optimization pick, and later change, the keys from the query history (UC managed tables, DBR 15.4+). For `silver.orders` it chose `store_id` and `order_date`, then added `customer_id` a month later as the chatbot's look-ups grew. That ended the week 2 argument.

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

*Liquid clustering with automatic keys is the only option that is both cheap to maintain and able to follow changing queries.*

Databricks' guidance is blunt: don't partition tables under 1 TB, use liquid clustering from 1 TB to 100 TB, and try it first even above that.

### Predictive optimization: maintenance you don't schedule

**Predictive optimization** runs `OPTIMIZE`, `VACUUM`, `ANALYZE` and `REFRESH INDEX` on serverless jobs compute when it predicts the work will pay off, and chooses keys for `CLUSTER BY AUTO`. It's **on by default for Unity Catalog managed tables** (Delta and Iceberg), needs the Premium plan, and can be set at account, catalog, schema or table level, with lower levels inheriting. It doesn't run on external tables or tables received through OpenSharing, and it doesn't run ZORDER. Its VACUUM honours `delta.deletedFileRetentionDuration`, so for longer time travel set the property; don't disable predictive optimization.

Its history is in `system.storage.predictive_optimization_operations_history`, which Swati Mhatre uses to see maintenance cost per catalog. It replaced eleven hand-written OPTIMIZE and VACUUM jobs at OmniRetail.

### UniForm and Iceberg interoperability

Delta and **Apache Iceberg** solve the same problem with different metadata. Iceberg keeps a tree of metadata files (a table metadata file, manifest lists and manifests) instead of a commit log, and it's the format that Snowflake, Trino, many query engines and the Fabric OneLake shortcuts speak natively. Iceberg is at 1.12.0, its **v3 spec is final** (deletion vectors, VARIANT, row lineage, geospatial types, default values), and v4 is in development.

You have two ways to serve both worlds from one copy of the data on Databricks:

1. **UniForm** ("Iceberg reads"). The table stays Delta. On each commit Delta also writes Iceberg metadata pointing at the same Parquet files, and Unity Catalog serves it through its **Iceberg REST Catalog** endpoint with credential vending. Iceberg clients get read-only access.
   - **IcebergCompatV2** is the widely readable option, but it **can't be combined with deletion vectors**. Disable them on that table, or upgrade.
   - **IcebergCompatV3** (`delta.enableIcebergCompatV3`, DBR 18 LTS and above) gives Iceberg v3 reads with deletion vectors, VARIANT and row lineage. Use it when every reader supports Iceberg v3.
2. **Managed Iceberg tables** in Unity Catalog, GA since 2026-05-21. The table *is* Iceberg, managed by Unity Catalog, readable and writable by external engines through the Iceberg REST Catalog. It uses format v2 by default; set `'format-version' = 3` for v3. Liquid clustering works on DBR 16.4 LTS and above.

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

*One set of Parquet files, two sets of metadata, and the catalog hands out short-lived credentials so nobody needs a storage key.*

Two OSS details trip people up. In Delta 4.4 the UniForm Iceberg module supports Spark 4.1 and is **not** compatible with Spark 4.2, so pin Spark if you run UniForm outside Databricks. And since Delta 4.3, on UniForm tables with deletion vectors, Iceberg's `recordCount` is the physical row count before deletions, so engines that trust it for `COUNT(*)` shortcuts may be wrong.

[Chapter 6](#de-warehouse-showdown) shows how OmniRetail uses this to let its UK finance team keep using Snowflake without copying `gold.fact_sales` into it.

> **Mini-challenge:** `gold.fact_sales` uses liquid clustering and must be readable by an Iceberg engine that only supports Iceberg v2. What two table settings do you need, and what do you give up?
>
> <details><summary>Answer</summary>
>
> Enable UniForm with `IcebergCompatV2`, and turn deletion vectors off (`delta.enableDeletionVectors = false`), because liquid clustering enables them by default and V2 can't carry them. You give up cheap merge-on-read updates and row-level concurrency, so MERGEs rewrite whole files again and concurrent writers conflict more. If the reader can move to Iceberg v3, use `IcebergCompatV3` instead and keep deletion vectors.
>
> </details>

### Structured Streaming: a table that never stops growing

Structured Streaming treats the stream as an **unbounded table** with new events appended at the bottom. You write an ordinary DataFrame query, and on each trigger Spark reads only the new rows, updates its state (running totals, open windows, dedup keys) and writes changed results to a sink.

Think of a sorting depot's conveyor belt. Every few seconds a worker takes everything new, updates the tally board, and writes in a logbook "handled up to parcel 81,422". If the worker faints, the next one reads the logbook and carries on from 81,423. The logbook is the **checkpoint**, the tally board is the **state**, and the parcels must be re-collectable, so the source must be **replayable**.

#### Triggers: when does the worker pick up parcels?

| Trigger | What it does | When to use it |
|---|---|---|
| Default (none set) | Next micro-batch as soon as the last finishes. | Low-latency micro-batching. |
| `processingTime="1 minute"` | A micro-batch at a fixed interval. | Predictable cadence and cluster size. |
| `availableNow=True` | Processes everything available at start, then stops. | **Incremental batch** from a scheduler. Replaces `Trigger.Once`, deprecated on DBR 11.3 LTS+. |
| Continuous | Experimental per-record processing. | Don't: not supported on Databricks. |
| `realTime="5 minutes"` | Real-time mode. The interval is the **checkpoint** interval, not the latency. | Sub-second Kafka-shaped pipelines. |

> **Aha!** `availableNow` gives batch jobs streaming's bookkeeping (exactly-once tracking, checkpoints, no hand-kept watermark tables) while still running on a schedule and shutting down. Most OmniRetail "streaming" jobs needed hourly freshness, so they became `availableNow` jobs and the always-on clusters went away.

#### Checkpoints: the logbook

A streaming query's checkpoint is a folder with a few parts:

- `offsets/`: before processing batch *n*, Spark writes which source offsets the batch will cover. This is a **write-ahead log**.
- `commits/`: after the sink has accepted batch *n*, Spark records that it's done.
- `state/`: the state store (RocksDB by default from DBR 17.3 LTS for `transformWithState`) holding open windows, aggregates and dedup keys.
- `sources/` and `metadata`: the query's identity and source-specific bookkeeping, such as Auto Loader's list of discovered files.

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

*Offsets first, sink second, commit marker last. The sink's own idempotency closes the gap between the last two.*

Rules every team learns once, painfully: **one checkpoint per query, for life** (sharing corrupts both; deleting one restarts from scratch); some changes, such as new grouping keys, are **incompatible with an existing checkpoint** and need a new query plus a backfill; and no storage lifecycle rule may ever touch a checkpoint.

#### Exactly-once sinks

"Exactly-once" in streaming means: **every input record affects the output exactly once, even across failures and retries**. It's built from three parts, and missing any one breaks it:

1. A **replayable source**: Kafka or Event Hubs offsets, or files tracked by Auto Loader.
2. The **checkpoint**, recording which offsets each batch covered.
3. An **idempotent sink**: writing the same batch twice has the same effect as writing it once.

The Delta sink is idempotent out of the box: it records the query and batch IDs in a `txn` action and skips a batch it has already committed. `foreachBatch` hands you a DataFrame per batch, so the sink is your code and its idempotency is your job:

- **Appends** to Delta: pass `txnAppId` (fixed per query) and `txnVersion` (the batch ID), and Delta skips pairs it has seen. A new checkpoint needs a new `txnAppId`, or new batches are skipped as "already done".
- **MERGE**: deduplicate the batch on the key and update only when the incoming record is newer. Cache the batch, because MERGE reads it more than once.
- **External sinks** (an API, Azure SQL, a search index): at-least-once plus idempotent keys on the receiving side.

The Kafka sink, including Event Hubs through its Kafka endpoint, is **at-least-once**, so its consumers must tolerate duplicates.

#### Watermarks and late events: a worked timeline

Two clocks run in every event stream:

- **Event time**: when the sale happened at the till.
- **Processing time**: when the event reached Spark.

A windowed aggregation, "sales per store per 10 minutes", groups by event time. But Spark can't keep every window open forever waiting for stragglers, or its state would grow without limit. The **watermark** is the rule for when to give up:

> watermark = (latest event time seen so far) − (allowed lateness)

A window whose end is before the watermark is **final**: in append mode it's emitted, and its state is dropped. Records for a window that's still open are always counted. Records for a window that's already final **may be dropped**. Spark guarantees the first and doesn't promise anything about the second.

Here is a worked example with 10-minute tumbling windows and `withWatermark("event_time", "15 minutes")`. The watermark is recalculated at the end of each micro-batch and used from the next one.

| Batch (processing time) | Events arriving (event time) | Max event time so far | Watermark after batch | What happens |
|---|---|---|---|---|
| B1, 10:05 | 10:02, 10:04 | 10:04 | 09:49 | Window 10:00–10:10 opens. |
| B2, 10:15 | 10:13, 10:08 | 10:13 | 09:58 | 10:08 joins the 10:00 window. Window 10:10–10:20 opens. |
| B3, 10:25 | 10:22, **10:09** | 10:22 | 10:07 | 10:09 is 16 minutes late in processing terms, but its window ends at 10:10, after the watermark 09:58 in force. **Counted.** |
| B4, 10:35 | 10:31, **10:06** | 10:31 | 10:16 | Watermark in force is 10:07, window ends 10:10: still open. **Counted.** After the batch the watermark passes 10:10, so window 10:00–10:10 is final and emitted. |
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

*Lateness isn't measured against the wall clock. It's measured against how far the newest event has pushed the watermark.*

Two more details:

- With **several input streams** (say POS events joined with a promotions stream), the global watermark is the **minimum** of the streams' watermarks by default (`spark.sql.streaming.multipleWatermarkPolicy=min`). Setting it to `max` lowers latency but drops data from the slower stream.
- `dropDuplicatesWithinWatermark` removes duplicate events (same event ID) using only the watermark's window of state, which is how you dedupe a stream without unbounded state.

Back to Saturday: Spark behaved exactly as configured. Raising the watermark to "a day" isn't the fix, because every open window costs state and the dashboard would wait a day for final numbers. The fix has three parts:

1. **Size the watermark from evidence.** Over 90 days of bronze, the 99.9th percentile of `ingest_time − event_time` is 22 minutes; outages are the long tail. Keep 30 minutes for the live view.
2. **Keep bronze complete.** No watermark there, so every event lands.
3. **Restate from bronze.** An hourly job recomputes the last 48 hours of windows and MERGEs into gold, flagging changed windows as "restated". Managers prefer an honestly revised number to a silently wrong one.

> 🔗 **Deep dive:** the System Design track shows a minimal windowed stream in [Databricks structured streaming with a watermark](#sd-data-pipelines/h-databricks-structured-streaming-with-a-watermark). This chapter's version adds checkpoints, idempotent sinks and the restatement path.

#### Real-time mode: when seconds are too slow

Each micro-batch must be planned, scheduled and committed, which puts a floor on latency. That's too slow for signals like "stock just hit zero, hide it from click-and-collect". **Real-time mode** keeps long-running tasks processing records as they arrive and checkpoints in the background. As of December 2026:

- **Databricks:** GA since **2026-03-19**, on DBR 16.4 and above (18.1 recommended). The syntax is `.trigger(realTime="5 minutes")`, where the interval is the **checkpoint interval**, not a latency target. Databricks documents latencies as low as about 5 ms.
- Sources and sinks are **Kafka-shaped**: Kafka, Event Hubs through its Kafka connector, and (as sources only) Kinesis and Amazon MSK. **Delta is neither a source nor a sink.** `foreach` works; `foreachBatch` doesn't. The output mode must be `update`.
- It is **not supported in serverless notebooks or jobs**. It is supported in Lakeflow pipelines on classic and serverless compute through pipeline configuration, and Lakeflow pipelines' own real-time mode, with a new `update_flow` decorator, has been in Public Preview since 2026-05-27.
- **Open-source Spark** has it too: stateless queries from 4.1, a PySpark trigger from 4.2, and stateful operators (aggregation, deduplication, `transformWithState`) from 4.3 at roughly 100 ms. The OSS Kafka sink is at-least-once.

So real-time mode is a **Kafka-to-Kafka** (or Kafka-to-service) tool. At OmniRetail it powers one pipeline: till events from **Azure Event Hubs** in, low-stock signals out to another event hub that the e-commerce site consumes. Everything that lands in Delta stays on micro-batches.

> **Watch out!** Real-time mode doesn't make your sink exactly-once. With an at-least-once Kafka sink, the e-commerce consumer must treat "stock is zero for SKU X at store Y" as an idempotent state update, not as a decrement.

### Auto Loader: files in, exactly once

Most bronze data arrives as files: SaaS exports, ERP extracts, ADF copy outputs. "List the folder and load the difference" breaks at a few million files. **Auto Loader**, the `cloudFiles` source, reads ADLS, Blob storage and Unity Catalog volumes in JSON, CSV, XML, Parquet, Avro, ORC, text and binary. It records discovered files in RocksDB inside the checkpoint, giving **exactly-once** ingestion into Delta. It does **not** guarantee file order, so use a sequence column. It discovers files in two ways:

| Mode | How it works | When |
|---|---|---|
| Directory listing (default) | Lists the input path incrementally. | Small to medium folders, quick starts. |
| File notification with **file events** | Uses storage events on the Unity Catalog external location instead of listing. | **Databricks recommends it for most workloads.** Scales to huge folders. OneLake external locations support file events in Public Preview since 2026-11-13. |

It infers and evolves the schema, supports type widening, and puts values that don't fit into a **rescued-data column** instead of dropping them. Databricks recommends running it **inside Lakeflow pipelines**, which manage schema locations and checkpoints for you.

### Lakeflow Spark Declarative Pipelines: declare the tables, not the jobs

**Lakeflow Spark Declarative Pipelines** (formerly Delta Live Tables; also just "Lakeflow pipelines") flip the model: you **declare the tables you want and how each is derived**, and the engine builds the graph, manages checkpoints, retries, ordering and schema, and records quality metrics. They're built on **Apache Spark Declarative Pipelines** (open-source since Spark 4.1) and need the Premium plan on Azure Databricks. The Python API is:

```python
from pyspark import pipelines as dp
```

The building blocks:

| Declaration | What it creates | Typical layer |
|---|---|---|
| `@dp.table` | A **streaming table**: processes each new input record once, incrementally. | Bronze and silver. |
| `@dp.materialized_view` | A **materialized view**: the result of a query, kept up to date, incrementally when possible. | Gold aggregates. |
| `@dp.temporary_view` | A view that exists only inside the pipeline (replaces the old `@view`). | Shared intermediate logic. |
| AUTO CDC flow | Applies a change feed (inserts, updates, deletes with a sequence column) to a target as SCD Type 1 or 2. | `silver.dim_customer`. |

Old `import dlt` code still runs, and the event-log schemas and classic SKU names still say "dlt", so you'll see both spellings for a while.

**Expectations** are data quality rules declared on a table:

| Expectation | On a bad row |
|---|---|
| `@dp.expect("name", "sql condition")` | Keep it, record the violation in metrics. |
| `@dp.expect_or_drop(...)` | Drop it, record the count. |
| `@dp.expect_or_fail(...)` | Fail the update. Nothing is committed. |
| `@dp.expect_all`, `expect_all_or_drop`, `expect_all_or_fail` | The same, for a dictionary of named rules. |

In SQL the equivalent is `CONSTRAINT name EXPECT (condition) ON VIOLATION DROP ROW` or `ON VIOLATION FAIL UPDATE`.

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

*You write nine declarations. The engine owns ordering, checkpoints, retries and the quality metrics.*

New in 2026: the **sink API** (GA 2026-05-15) writes to Kafka, Event Hubs or external tables; the **Lakeflow Pipelines Editor** is GA; and "pipelines on Databricks SQL" are now **standalone pipelines**, GA on serverless since 2026-11-11.

> **Interview tip:** "Streaming tables or materialized views?" Streaming tables for append-mostly sources processed once (bronze, silver); materialized views for results that must reflect updates and deletes (gold). Then add cost: a view that can't refresh incrementally recomputes in full, and `EXPLAIN CREATE MATERIALIZED VIEW` (GA on DBSQL and DBR 17.3+) tells you in advance.

### Unity Catalog: one front desk for every table

Back to week 5. Storage access control answers "who can read this folder?", never "who can read customer email addresses?", because storage doesn't know what a table or a column is.

**Unity Catalog** is a hotel front desk. Guests never get a master key to the building (the storage account). They ask for a room (a table); the desk checks the register (grants and policies) and hands out a key card that works briefly (a short-lived, down-scoped credential), and logs every door opened.

#### The three-level namespace

Every object has a three-part name: `catalog.schema.object`. One **metastore** per region sits above the catalogs and is shared by all workspaces attached to it.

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

**Managed tables** are the default and the recommendation: Unity Catalog decides where files live, predictive optimization maintains them, and external engines (Trino, DuckDB, Spark, Daft, Dremio) reach them only through the **Unity REST API** or the **Iceberg REST Catalog**, with credential vending. **Path-based access is not supported**, which closes the door that let two writers into the Parquet folder. Keep **external tables** for data another system owns, and keep them few.

Storage access uses **managed identity**: an Azure Databricks **access connector** holds an identity with a data-plane role on the lake, wrapped by a Unity Catalog **storage credential**. No keys, no SAS tokens; the pattern is [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings) in the Security track.

#### Grants

Privileges go to groups and inherit downwards: `USE CATALOG` and `USE SCHEMA` open containers; `SELECT`, `MODIFY` and `CREATE TABLE` act on data; `SELECT` on a schema covers every current and future table in it. Every object has one **owner**, which should be a group, never a person. At OmniRetail, Entra group `grp-bi-readers` gets `SELECT` on `omni.gold`, engineers get `MODIFY` on `omni.silver`, and only the pipeline's service principal can modify gold.

#### ABAC: policies that follow the data

Grants say who can read a table. They can't say "everyone can read `silver.dim_customer`, but only the privacy team sees real email addresses, and UK analysts see only UK rows". You could write a dynamic view per table, but with 1,400 tables that's a maintenance trap.

**Attribute-based access control (ABAC)**, GA since **2026-04-28**, works from **governed tags** (GA 2026-04-02):

1. Tag columns, for example `pii = email`. **Data Classification** (GA 2026-04-20) can propose tags by scanning the data.
2. Write a **policy** once at catalog, schema or table level: "mask columns tagged `pii = email` with `mask_email`, except for `grp-privacy-officers`". Row filters work the same way.
3. It applies to every matching column in scope, including next month's tables, materialized views and streaming tables.

> **Watch out!** ABAC's GA came with a **breaking change for views**. For views and functions over ABAC-protected tables, policies now evaluate as the **session user** (the person running the query), **not the view owner**. Before GA, a view owned by a privileged group could act as a window onto unmasked data for everyone it was shared with. After GA, the same view shows each user only what they're allowed to see. Anything that relied on the old behaviour, such as a "service view" built to hand unmasked data to a reporting group, now returns masked values. Test every view over tagged tables, and redesign the ones that depended on owner rights.

Some ABAC features are still Beta as of 2026-11-30: metastore-level policies, DENY policies, identity attributes from Entra, context attributes, and policies attached to views. Cross-engine ABAC, where external engines reading managed tables get filters and masks enforced server-side, is Beta (2026-05-28). Plan for them; don't depend on them yet.

#### Lineage

Unity Catalog captures lineage **automatically, down to column level**, for Spark DataFrame and SQL workloads across all workspaces on the metastore, including jobs, notebooks, dashboards, model serving and registered external assets. Limits: the UI keeps lineage from 2024-09-01 onward; the system tables `system.access.table_lineage` and `column_lineage` keep a rolling **395 days**, so copy them if you need longer; nothing survives **renames** or covers **RDD** code; and impact analysis is Beta (2026-11-23). Kalpana's third question became one SQL query over `column_lineage`, shown in the code section.

> **Watch out!** Don't build long-term lineage on Microsoft Purview's data governance features. Microsoft announced on **2026-11-12** that Purview Unified Catalog, Data Map and classic governance are retiring, with end of support on **2027-11-12** and no new governance accounts. Governance moves to the Fabric **OneLake catalog**; Purview's security and compliance features (labels, DLP, audit) stay. For OmniRetail that means: Unity Catalog lineage for everything Databricks touches, the OneLake catalog for Fabric items, and OpenLineage events for the rest. [Chapter 8](#de-quality-governance) builds that out.

> 🔗 **Deep dive:** why lineage and classification matter to the business, and how they fit an operating model, is in [Classification and lineage: labels and the family tree](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree) in the Enterprise Architecture track.

#### Catalog commits: transactions across tables

**Catalog commits** (catalog-managed Delta tables), GA on Databricks since **2026-05-08**, make Unity Catalog the source of truth for commits. That unlocks **multi-statement, multi-table transactions** (the quarter-close restatement updates `gold.fact_sales` and `gold.restatement_log` together or not at all) and **safe external writes** through the Unity REST API. They're off by default except through Databricks' automatic upgrades. In OSS Delta the feature is in the protocol but no release note calls it GA yet; check the current docs.

### OpenSharing: share the table, not a copy

OmniRetail's top 30 suppliers want daily sell-through. The old way, CSV files over SFTP, was stale and impossible to revoke. **OpenSharing** (formerly Delta Sharing; renamed 2026-06-10 under the Linux Foundation, non-breaking) shares live tables: the recipient's engine asks the sharing server for the current version's files and gets short-lived, pre-signed URLs. Nothing is copied, and revoking the grant stops access at once.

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

*Recipients read the live table through the sharing server. Revoke the grant and the next read fails.*

The facts:

- Three modes: **Databricks-to-Databricks** (no tokens; also shares notebooks, volumes, models and agent skills), **Databricks-to-Open** (bearer token or OIDC federation, readable from Spark, pandas or Power BI), and self-hosted servers.
- Shareable: Delta and managed Iceberg tables, views, materialized views, streaming tables, volumes, models and notebooks. **Tables with row filters or column masks can't be shared**, so OmniRetail shares a restricting view per supplier.
- Legacy open-recipient tokens issued before 2026-02-25 **expire on 2027-02-25**. Rotate them now.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Delta (or managed Iceberg) for every shared table.** More than one writer, or reads during writes, means you need a transaction log.
- **Unity Catalog managed tables by default**, so predictive optimization, clustering, ABAC and lineage apply for free.
- **`CLUSTER BY AUTO`** for any large table filtered on more than a date.
- **`availableNow` streaming** for hourly freshness; always-on streams only where minutes matter.
- **Lakeflow pipelines** for medallion flows with expectations; **real-time mode** for sub-second Kafka-to-Kafka signals.

### When NOT to use it

- **Don't stream what a nightly batch serves**: always-on compute, checkpoints and state all cost.
- **Don't use time travel as an archive.** Use period-end deep clones and bronze retention.
- **Don't use UniForm when a reader must write**; use a managed Iceberg table.
- **Don't partition tables under 1 TB**, and don't use real-time mode when the sink is Delta.
- **Don't build new lineage work on Purview data governance**; it reaches end of support on 2027-11-12.

### Hard boundaries and costs

| Boundary | Consequence |
|---|---|
| One log per table | No cross-table atomicity unless you opt into catalog commits. |
| Time travel ≤ min(log retention, file retention) | 7 days in practice with the defaults; longer means paying to keep every rewritten file. |
| Liquid clustering: up to 4 keys, writer v7 / reader v3 | Old clients can't read clustered tables. Can't combine with partitioning or ZORDER. |
| IcebergCompatV2 | No deletion vectors. V3 needs DBR 18 LTS and above and v3-capable readers. |
| Watermarks | Late data beyond the threshold may be dropped. State grows with the threshold. |
| Real-time mode | Kafka-shaped sources and sinks only, `update` mode, no `foreachBatch`, not in serverless notebooks or jobs. |
| Predictive optimization | Managed tables only, Premium plan, no ZORDER, not for shared-in tables. |
| OpenSharing | Tables with row filters or column masks can't be shared directly. |
| ABAC | Policies on views now evaluate as the session user; several features still Beta. |
| Lineage system tables | 395 days rolling; nothing across renames or for RDDs. |

## Tool and architecture showdown

**Table format for shared lake tables**

| | Parquet folder | Delta (UC managed) | Delta with UniForm | Managed Iceberg (UC) |
|---|---|---|---|---|
| Concurrent writers | Unsafe | Optimistic concurrency | Same as Delta | Through the catalog |
| Readers outside Databricks | Any Parquet reader, inconsistent | Unity REST API, Delta clients | Iceberg REST, read-only | Iceberg REST, read and write |
| Liquid clustering and predictive optimization | No | Yes | Yes | Yes (clustering on DBR 16.4 LTS+) |
| Deletion vectors | No | Yes | V3 only | V3 tables |
| Best for | Nothing shared | Databricks-first platforms | Databricks writes, others read | Multi-engine writes |

**Streaming engine on Azure**

| Need | Choose | Why |
|---|---|---|
| Events into Delta with exactly-once and hourly or minute freshness | Structured Streaming, often `availableNow`, or a Lakeflow pipeline | Checkpoints plus the idempotent Delta sink. |
| Declarative medallion with quality rules | Lakeflow pipelines | Expectations, managed checkpoints, AUTO CDC. |
| Sub-second Kafka-to-Kafka signals | Real-time mode | Millisecond latency; but no Delta sink. |
| No-code ingestion and routing inside Fabric | Fabric Eventstreams | Many connectors and a Kafka endpoint; delivery is **at-least-once**, so make sinks idempotent. |
| Existing simple SQL stream jobs with outputs Eventstream lacks | Azure Stream Analytics | Still supported; its Power BI output stops on 2027-10-31. |

**Governance and lineage**

| Need | Choose |
|---|---|
| Grants, ABAC, lineage for Databricks tables | Unity Catalog |
| Catalog and governance for Fabric items | OneLake catalog |
| Lineage from Airflow, dbt or Spark outside Databricks | OpenLineage; register key outside assets in Unity Catalog external lineage (Public Preview) separately |
| New Purview Unified Catalog or Data Map work | No: retiring, end of support 2027-11-12 |

> **Interview tip:** the strongest platform answers end with a rule. Here it is: *every shared table goes through a catalog that owns its commits, its layout and its access; nobody touches the files directly*.

## Production code and pipeline blueprints

### 1. Bicep: the lake, the access connector and its role

Unity Catalog reaches ADLS through an access connector's managed identity. No keys anywhere. API versions are shape only; check the current docs.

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

> 🔗 **Deep dive:** the private endpoints and DNS this lake needs are in [Three ways to make PaaS private, and why they're not the same thing](#az-private-endpoints-dns/h-three-ways-to-make-paas-private-and-why-they-re-not-the-same-thing).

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

The Kafka client settings for Entra ID on Event Hubs are explained in [Kafka clients on the Event Hubs Kafka endpoint, with Entra ID](#messaging-kafka/h-5-kafka-clients-on-the-event-hubs-kafka-endpoint-with-entra-id) in the Messaging track. The hourly restatement job recomputes the last 48 hours from silver with `availableNow` semantics (or a plain batch read) and MERGEs with `restated = true` where the value changed. Late events beyond the watermark are counted within the hour.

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

-- Kalpana's question: what is fed by customer email?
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

- [ ] Every shared table is a Unity Catalog managed table; no job writes lake paths directly.
- [ ] MERGE predicates include the clustering or date columns so concurrent writers don't conflict.
- [ ] Liquid clustering (`CLUSTER BY AUTO` where possible); no new partitioning or ZORDER.
- [ ] Predictive optimization on; its history table reviewed monthly for cost.
- [ ] Retention set per table on purpose; period-end deep clones for anything auditable.
- [ ] Deletion vectors set explicitly, not left to the regional default; erasure runbook includes `REORG … APPLY (PURGE)`.
- [ ] One checkpoint per streaming query, out of lifecycle rules, with an alert on batch ID resets.
- [ ] Watermarks sized from the measured lateness distribution, with a restatement path from bronze.
- [ ] `foreachBatch` sinks idempotent (`txnAppId`/`txnVersion` or guarded MERGE).
- [ ] Expectations on every silver table; fail on keys, drop or warn on the rest.
- [ ] Groups own objects; ABAC tags on all PII; every view over tagged tables tested after the session-user change.
- [ ] Lineage system tables copied to long-term storage before 395 days.
- [ ] UniForm compatibility version matches the readers; Spark version pinned for OSS UniForm.
- [ ] OpenSharing recipients use OIDC where possible; legacy tokens rotated before 2027-02-25.

## War stories

> **War story:** *The compaction that fought the MERGE.* A nightly `OPTIMIZE … ZORDER BY` on a partitioned table started at 02:00, and a refunds MERGE into the same recent partitions started at 02:30. Most nights one of them failed with `ConcurrentDeleteReadException`: compaction removed files the MERGE had read. The retry policy re-ran the MERGE until the compaction finished, so the job "worked", two hours late. **Lesson:** compaction is a writer like any other. Move to liquid clustering with predictive optimization, enable row-level concurrency, and never schedule a rewrite of the data a hot writer is touching.

> **War story:** *The view that went blank.* After ABAC went GA, a finance reporting view, owned by a privileged group and shared with 40 analysts, started returning masked email and phone columns. Nothing had changed in the view. The policies now evaluated as the analysts, not the view's owner. **Lesson:** read the GA notes for breaking changes; then decide whether the analysts should see that data at all. Here they shouldn't have, and the "bug" closed a gap.

> **War story:** *The checkpoint that was "cleaned up".* A team moved a streaming job's checkpoint folder under a storage lifecycle rule that deleted anything not modified for 30 days, to tidy temporary data. The `state/` files for a rarely-updated aggregation were older than 30 days and got deleted. The query restarted with no state and emitted every window again, doubling a month of aggregates in gold. **Lesson:** checkpoints are production data. Keep them out of lifecycle rules, back them up with the table, and alert when a query's batch ID resets.

## Interview corner

**Q1. Walk me through what happens when two Spark jobs MERGE into the same Delta table at the same time.**

Both read the table at some version, say 420, and write new data files that nobody can see yet. Each then tries to create the next commit file, 421.json, with an atomic put-if-absent, which ADLS Gen2 supports. One wins. The loser reads the winning commit and checks whether it added or removed files in data the loser read. If not, it retries as 422 and succeeds. If yes, it throws, for example `ConcurrentAppendException` or `ConcurrentDeleteReadException`, and its files become orphans for VACUUM. I reduce conflicts by putting the date or clustering columns in the MERGE condition, enabling deletion vectors and row tracking for row-level concurrency, and never running two compactions at once.

**Q2. An auditor needs a table as of quarter close, three weeks ago. Time travel fails. Why, and what should you have done?**

Time travel needs both the log entry for that version and the data files it references. Log entries are kept 30 days by default and removed files 7 days, after which VACUUM deletes them. On a table rewritten nightly that's about a week of reach, and a VACUUM with 24-hour retention, run after disabling the safety check, cut it to a day. `DESCRIBE HISTORY` can still list a version whose files are gone. Time travel is an undo button. For audit, take a deep clone at period end, which copies data and has its own history, and keep bronze long enough to rebuild. Raising retention table-wide is possible but keeps every rewritten file.

**Q3. Explain watermarks with an example, and what happens to an event that arrives too late.**

The watermark is the latest event time seen minus an allowed lateness. With 10-minute windows and a 15-minute watermark, once the newest event is at 10:25, the watermark is 10:10, so the 10:00–10:10 window is final: emitted in append mode and its state dropped. An event for 10:03 arriving afterwards may be dropped. Spark guarantees it counts anything within the threshold and promises nothing beyond it. I size the threshold from the measured lateness distribution, keep bronze unwatermarked, and run a restatement from bronze for the long tail.

**Q4. What changed with Unity Catalog ABAC at GA, and why should a data engineer care?**

ABAC went GA on 2026-04-28: governed tags plus row-filter and column-mask policies at catalog, schema or table level, applying to every matching column including future ones. The breaking change is that for views and functions over ABAC-protected tables, policies evaluate as the session user, not the view owner. Views that used owner rights to expose unmasked data now return masked values. Engineers must test views after enabling policies, and should stop using owner-rights views as an access pattern.

## Key takeaways

1. **The log is the table.** Files not in the log don't exist; commits are atomic because each is one file created with put-if-absent on ADLS Gen2.
2. **Optimistic concurrency works when writers touch different data.** Say so in the predicate, and use row-level concurrency.
3. **Time travel is an undo button.** Two clocks (30-day log, 7-day files) limit it. Audit needs deep clones and bronze.
4. **Liquid clustering replaces partitioning and ZORDER**; `CLUSTER BY AUTO` and predictive optimization maintain it for you.
5. **Exactly-once = replayable source + checkpoint + idempotent sink.** Delta is idempotent; `foreachBatch` is your job; Kafka is at-least-once.
6. **Watermarks are a promise about what you'll count.** Size them from data, and restate from bronze for the rest. Real-time mode is for Kafka-shaped, sub-second paths.
7. **Lakeflow pipelines (`from pyspark import pipelines as dp`)** declare the medallion with expectations; Auto Loader feeds them exactly once.
8. **Unity Catalog gives every table an owner, a policy and a lineage.** Mind the ABAC view change, and don't build on Purview data governance.

## Sources

- Delta Lake: [Transaction protocol (PROTOCOL.md)](https://github.com/delta-io/delta/blob/master/PROTOCOL.md) and [release notes, 4.0.0 to 4.4.1](https://github.com/delta-io/delta/releases)
- Microsoft Learn (Azure Databricks): [Isolation levels and write conflicts](https://learn.microsoft.com/azure/databricks/optimizations/isolation-level), [Work with table history](https://learn.microsoft.com/azure/databricks/delta/history), [VACUUM](https://learn.microsoft.com/azure/databricks/tables/operations/vacuum) and [Deletion vectors](https://learn.microsoft.com/azure/databricks/tables/features/deletion-vectors)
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
- Tyler Akidau and others, *Streaming Systems* (O'Reilly, 2018), for event time, watermarks and windows in general terms
