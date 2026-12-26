---
title: Interview bank · Tier 3, CDC, platform trade-offs, vector sync and data FinOps
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: Eighteen data platform scenarios for principal (most senior) level, from a 500-table CDC platform, exactly-once into Delta and GDPR erasure to choosing Databricks, Snowflake or Fabric, life after Synapse, ADF and Purview, updating a vector index, the $60K bill and the 6:00 AM postmortem, each answered with OmniRetail diagrams, red flags and hard follow-ups.
---

A whiteboard, a pen and 45 minutes. The interviewer says "500 tables" and sits down, and your first box on the board is already part of the answer. After this page, you can take 18 questions of this size. You ask before you draw, you choose, and you say what your choice costs.

## Learning objectives

After reading this page, you'll be able to:

- Design change data capture for hundreds of tables.
- Explain how to get exactly-once results and handle schema changes.
- Choose and combine data platforms without copying data.
- Plan vector sync, model migration and lineage for AI.
- Explain cost, chargeback, data SLOs and late data.

## In short

Tier 1 checked that you know what ELT, a medallion layer and an SCD2 dimension are. Tier 2 checked that you can drive ADF from metadata (control data in a table), fix a skewed Spark join and choose a warehouse.

Tier 3 checks whether **a company can trust you with its whole data platform**. That means its change streams, its choice of vendors and the data its AI reads. It also means its bill and its worst morning.

These 18 questions (Q39 to Q56) come in the final round for a principal data platform architect, a staff data engineer or a head of data engineering. The Chief Data Officer or a finance partner is often in the room.

They are scenario questions. There is no single right answer, but some answers are clearly better than others. The difference is almost always **judgement**:

- which tables need real-time CDC and which do not,
- which platform you would *not* add,
- what you measure before you cut costs,
- and how you would know you were wrong.

Every answer uses **OmniRetail Data**, the data team from this track. OmniRetail is a US and UK retailer that sells in shops and online, with a loyalty programme and a customer-service chatbot. Its sources are:

- Azure SQL Database (orders and inventory),
- Azure Database for PostgreSQL flexible server (loyalty),
- an on-premises SQL Server ERP (business system) in a distribution centre,
- a few SaaS data feeds.

You saw its crises in the chapters. There was the 6:00 AM crash and the `SELECT *` that locked tables. There were 500 hand-written pipelines, the 45-minute skewed task and the corrupt Parquet folder. There was the **$60K/month** compute bill and the chatbot that quotes yesterday's prices. And the `price` column changed from dollars to cents without warning.

The questions are grouped into four parts:

- **Part A**, change data capture at scale (Q39 to Q42)
- **Part B**, platform trade-offs and migrations (Q43 to Q47)
- **Part C**, data pipelines for AI (Q48 to Q51)
- **Part D**, FinOps and reliability (Q52 to Q56)

## How principal-level data platform answers differ

A senior data engineer knows how to build the pipeline. A principal knows **which pipelines the business really needs, how fresh, at what cost, with what guarantees, and who owns them when they break**. For example, the dashboard was late this morning. A senior makes the job faster. A principal also asks who reads it at 7:00, and what that person needs to see when it's late. Vikram, OmniRetail's Chief Data Officer, says this when he interviews architects:

> **Vikram:** "I don't need someone who can recite the Spark config reference. I need someone who can tell the board why our numbers are right, what they cost, and what we're deliberately *not* building this year."

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Scope** | Designs the pipeline in front of them | Tiers the whole estate: which 30 tables need minutes, which 400 are fine daily, which 70 shouldn't exist |
| **Guarantees** | "Kafka gives us exactly-once" | Names where duplicates and reordering come from, and builds exactly-once *effect* with keys, versions and reconciliation |
| **Change** | Handles today's schema | Designs for the next schema change, the next vendor change and the next retirement notice |
| **Platforms** | Has a favourite | Prices each platform by workload, skills, governance and exit cost, and refuses to add a third without a reason |
| **AI data** | Re-embeds everything nightly | Treats the vector index as a derived view with its own freshness SLO, lineage and migration plan |
| **Money** | "Use spot instances" | Allocates the bill first, fixes the biggest line with the least risk, then installs guardrails so it stays fixed |
| **Failure** | Adds a retry | Assumes the 2 a.m. failure: idempotent reruns, readiness gates, freshness on the dashboard, a blameless postmortem |
| **People** | Solves it alone | Names who decides (CDO, DBA, privacy lead, finance), what evidence they need and who owns each action |

### The answer shape that works

```mermaid
flowchart TB
  A["1 · Clarify<br/>consumers, freshness, volume, sources, regulation"] --> B["2 · Tier the problem<br/>which tables or products matter most"]
  B --> C["3 · Options<br/>with trade-offs at OmniRetail's scale"]
  C --> D["4 · Recommend<br/>pick one, say why, say what's deferred"]
  D --> E["5 · Failure modes<br/>duplicates, late data, lag, cost spikes"]
  E --> F["6 · Migration<br/>parallel run, reconciliation, rollback"]
  F --> G["7 · Evidence<br/>SLOs, control totals, cost per unit"]
```

> **Aha!** Step 2 is where principals stand out. A senior hears "500 tables" and designs one pipeline 500 times. A principal hears "500 tables" and asks which 30 the business would notice if they were an hour late. The answer for the other 470 is usually "something simple and managed".

### How these answers are scored

Interviewers at this level usually look for four things:

1. **How it works, not sales words.** When you say "exactly-once" or "incremental", can you name the key, the version column, the log and the checkpoint that make it true?
2. **Depth when asked:** when the interviewer pushes on one part, can you go down to the LSN (log position), the replication slot, the Delta commit, the capacity unit?
3. **Being practical:** did you order the work so the biggest risk or cost is handled first, and did you avoid adding more than needed?
4. **Communication:** could both Vikram and a new junior engineer follow you?

Each question below has a **Short answer**, a **Full answer** with OmniRetail diagrams, **What great candidates add**, **Red flags**, and two or three **Interviewer follow-ups** with answers.

> **Interview tip:** Facts in this area changed a lot in 2025 and 2026. DLT is now Lakeflow Spark Declarative Pipelines. Delta Sharing is now OpenSharing. Airflow 2 is end of life. Purview's data governance features are retiring. Use the current names, and say "check the current docs" where things are still changing. This shows that you really run these platforms.

---

## Part A · Change data capture at scale

### Q39. OmniRetail has 500 source tables across Azure SQL, PostgreSQL and an on-premises SQL Server ERP. Design the end-to-end CDC platform that lands them in the lakehouse.

> **The idea:** Not every table needs the same speed or method. Sort them into groups, then run a few lanes from one control table.

**Short answer:** Do not build one method 500 times. **Group the tables into tiers** by how fresh they must be, how much they change and how rows are deleted. Then run three lanes, all driven by one control table (`etl.ingestion_control`):

- **Hot lane**: a few dozen tables, such as orders, order lines, inventory and prices. It uses log-based CDC (reading changes from the database log). Debezium feeds Azure Event Hubs, and Lakeflow pipelines load Delta. The delay is minutes.
- **Managed lane** (most tables): Fabric mirroring, Lakeflow Connect or a Fabric Copy job in CDC mode.
- **Query lane** (tables where CDC cannot be turned on, logs that only grow, SaaS): watermarks (remember the last value read).

Every lane loads raw change events into bronze. It applies them to silver with a **key, a position in the source log and a delete flag**, so running them again does no harm. The DBA sets the limits on the source databases: log growth, replication slots and capture jobs are watched like production services.

**Full answer:**

Start where Suresh, the DBA, starts: what will this do to my production databases? In [Chapter 2](#de-oltp-ingestion) the hourly `SELECT * FROM Orders` locked production and still missed deleted rows. Log-based CDC fixes both. It reads the transaction log, not the tables, and the log records deletes.

But CDC is not free. SQL Server CDC writes every change a second time into change tables. PostgreSQL logical replication keeps WAL (the log) on disk until the reader confirms it.

A stopped reader on PostgreSQL can fill the disk. The Databases track explains why in depth, in [the xmin horizon section](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) and [the CDC step of a migration](#db-cloud-migrations/h-step-4-change-capture-and-replication).

So the first thing to deliver is not a pipeline. [Chapter 2](#de-oltp-ingestion) started from the method each table can support today (140 watermark, 120 Change Tracking, 90 CDC, 85 full, 40 logical replication, 25 files and SaaS). A principal adds how fresh the business needs each one, as **tiers for the 500 rows in `etl.ingestion_control`**:

| Tier | Example tables | Freshness need | Lane | Illustrative count |
|---|---|---|---|---|
| **Hot** | `Orders`, `OrderLines`, `Inventory`, `Prices`, loyalty `points_ledger` | Minutes; feeds the chatbot and intraday stock | Debezium to Event Hubs to Lakeflow pipelines | 30–40 |
| **Warm** | Customers, stores, promotions, ERP shipments | Hourly is fine | Managed CDC: Fabric mirroring, Lakeflow Connect or Copy job CDC | \~300 |
| **Cold or reference** | Country codes, store hierarchy, ERP lookups | Daily | Watermark or full reload | \~120 |
| **Retire** | Tables nobody has read in a year | None | Stop ingesting | \~40 |

The table is also your answer to the first difficult question:

> **Interviewer:** "500 tables. Which one do you build first?"
>
> **Candidate:** "First I ask one question for each: who notices if it's an hour late?"
>
> **Interviewer:** "And if nobody notices?"
>
> **Candidate:** "Then once a day is enough. And if nobody has read it for a year, it's not in my design."

> **Aha!** The "retire" row is the cheapest CDC you will ever build. In every real company, some of the loaded tables have no readers. Unity Catalog lineage and query history tell you which ones.

Here's the target architecture:

```mermaid
flowchart LR
  subgraph src["Sources"]
    SQL["Azure SQL Database<br/>orders, inventory"]
    PG["Azure Database for PostgreSQL<br/>loyalty"]
    ERP["On-premises SQL Server<br/>ERP"]
  end
  subgraph cap["Capture"]
    DBZ["Debezium<br/>Kafka Connect or Debezium Server"]
    MIR["Managed CDC<br/>mirroring, Lakeflow Connect, Copy job"]
  end
  EH["Azure Event Hubs<br/>Kafka endpoint"]
  CTL["etl.ingestion_control<br/>lane, keys, SLA, owner"]
  subgraph lake["Azure Databricks and Unity Catalog"]
    BR["omni.bronze<br/>raw change events"]
    SV["omni.silver<br/>current state and SCD2"]
    GD["omni.gold<br/>fact_sales, marts"]
  end
  SQL --> DBZ
  PG --> DBZ
  ERP --> DBZ
  SQL --> MIR
  DBZ --> EH --> BR
  MIR --> BR
  BR --> SV --> GD
  CTL -.-> DBZ
  CTL -.-> MIR
```

**Source side, by engine:**

- **Azure SQL Database.** Turn on CDC for each table (`sys.sp_cdc_enable_table`). For warm tables where you only need to know "which keys changed", **Change Tracking** is lighter. It records keys, not column values. Fabric mirroring of Azure SQL Database is GA and is the least work for the warm tier.
- **PostgreSQL flexible server.** Set `wal_level = logical`. Use the built-in `pgoutput` plugin, and set `plugin.name=pgoutput` in Debezium yourself (do not rely on the default). Set up a Debezium **heartbeat** (a regular small signal), so the slot's position moves forward even when the captured tables are quiet.
- **On-premises ERP.** Debezium runs on a VM (virtual machine) *inside* the distribution centre. It sends data outward to Event Hubs over a private network path (see [private endpoints and DNS](#az-private-endpoints-dns)), so no inbound firewall opening is needed. Debezium 3.7 is tested against SQL Server 2017, 2019 and 2022; check the ERP's version first.

**Transport.** Event Hubs offers a Kafka endpoint on Standard, Premium and Dedicated (not Basic), so Kafka Connect writes to it without changes. Use one topic per table, split into partitions by **primary key**, so each order's changes stay in order.

Delivery is at-least-once (an event may arrive twice); Q40 handles that. Choose the number of partitions for peak load, because it is hard to change later ([the Messaging track explains why](#messaging-kafka/h-partition-count-the-number-you-can-t-take-back)).

**Bronze** stores the **raw Debezium envelope** (the full message: `before`, `after`, `op`, log position, `ts_ms`). Rows are only added, one table per source table. A Lakeflow pipeline (earlier called Delta Live Tables) driven by metadata creates them by looping over the control table. When silver goes wrong, you replay from bronze, not from the source.

**Silver** applies changes by primary key, **ordered by the position in the source log**, not by a timestamp. It uses the Lakeflow AUTO CDC flow (the replacement for `APPLY CHANGES`). Most tables are SCD Type 1 (keep the latest value only). `silver.dim_customer` is SCD Type 2 (keep history).

**Moving from snapshot to stream.** Every CDC table starts with a first full copy (snapshot), then streams changes. Debezium records the log position when the snapshot starts and streams from there. So there can be overlap but no gaps.

Silver's version check (Q40) makes the overlap harmless. For the biggest tables, Debezium's **incremental snapshots** mix pieces of the snapshot with live streaming.

Each table moves through stages that the control table records:

```mermaid
stateDiagram-v2
  [*] --> Registered: row added to ingestion_control
  Registered --> Snapshotting: connector or mirror started
  Snapshotting --> CatchingUp: snapshot done, streaming from saved position
  CatchingUp --> Streaming: lag under SLA
  Streaming --> Lagging: lag over SLA
  Lagging --> Streaming: recovered
  Lagging --> Resnapshot: position lost or log truncated
  Resnapshot --> CatchingUp
  Streaming --> Retired: no readers for 90 days
  Retired --> [*]
```

**Monitoring.** For each table, watch:

- **total delay** (from commit in the source to commit in silver),
- **backlog at the source** (change table size, slot lag in bytes),
- daily **difference in totals** between source and lakehouse.

SQL Server's CDC cleanup job deletes change rows after a set time (about three days by default; check yours). So the alert that matters most is "reader delay against source keeping time". Miss it and you must take the snapshot again.

**What great candidates add:**

- They put the DBA's worries first and give Suresh **numbers to watch**. These are log growth per hour, slot lag in bytes and capture job delay. They also give an off switch (drop the slot) with a written way to take the snapshot again.
- They make the control table the main product: lane, keys, ordering column, SLA (promised freshness), owner, contract link, PII (personal data) flag. Adding table 501 is a pull request, not a project.
- They notice that the managed options keep changing. Lakeflow Connect's query-based database connectors became GA in May 2026, and a PostgreSQL CDC pipeline reached Beta in November 2026. Fabric Copy job CDC became GA in September 2026. Check the "build it yourself" lane again every six months.

**Red flags:**

- "Turn on CDC for all 500 tables and stream everything." That gives 500 times the running cost for the value of 40 tables.
- Ordering changes by `updated_at` or by load time. Clocks differ, transactions commit out of time order, and two updates in the same millisecond tie.
- No plan for the first snapshot, the move from snapshot to stream, or a new snapshot after a log has been cut.
- Not knowing that an unused PostgreSQL replication slot can fill the server's disk.

**Interviewer follow-up:** *Suresh says CDC will slow down order processing. How do you answer him?*

**Answer:** With a test, not an opinion. On a copy the size of production, run the peak order load with CDC on and off. Measure transaction delay, how fast the log is written and storage growth.

SQL Server CDC does add writes. Change Tracking is lighter where we only need keys. On PostgreSQL the cost is mostly keeping WAL.

Then agree a rule: if slot lag passes a limit that Suresh sets, the platform drops the slot and takes a new snapshot later, and production wins. A DBA who holds the off switch stops being against you.

**Interviewer follow-up:** *A hot table has 2 billion rows. How do you take its initial snapshot without a 20-hour lock or a 20-hour gap?*

**Answer:** Two ways. Use Debezium incremental snapshots: they read the table in primary-key pieces while streaming continues, and a change that happens at the same time wins over the piece. Or copy the data in bulk from a fixed point (a database snapshot or restored copy), and start the CDC stream from that point's log position.

Either way the version check makes overlap harmless. Nothing locks the table for hours, which was the whole reason to stop using `SELECT *`.

---

### Q40. Debezium is at-least-once. Finance says sales must never be double-counted. Prove that a change in Azure SQL lands exactly once in `gold.fact_sales`.

> **The idea:** Messages can arrive twice. You can still get a correct total if writing the same change again has no effect.

**Short answer:** Across different systems there is no exactly-once **delivery**. There is exactly-once **effect** (the end result is as if each change happened once). Three locks give it to you:

1. A **fixed identity for each event**: source table, primary key, commit log position and the event's number inside the transaction.
2. A **safe-to-repeat apply with a version check**: a MERGE that changes a row only if the new log position is newer than the stored one. Deleted rows are kept as tombstones (marked rows), so an old event cannot bring a deleted row back.
3. **Progress saved together with data**: the Structured Streaming checkpoint and the Delta transaction log commit the batch and its offsets (read positions) together. Appends inside `foreachBatch` carry `txnAppId` and `txnVersion`.

Then you **prove** it by comparing with totals from the source every day.

**Full answer:**

First list every place a duplicate or a wrong order can come from, because each lock solves a certain one:

| Source of trouble | What happens | Which lock handles it |
|---|---|---|
| Debezium restarts after a crash | Re-sends events since its last committed offset | Event identity plus version guard |
| Event Hubs at-least-once delivery | A consumer sees an event twice | Version guard |
| Spark task or micro-batch retry | The same batch is processed twice | Checkpoint plus Delta log, or `txnVersion` |
| Orchestrator retries the whole job | A second run over the same window | Idempotent MERGE or `replaceWhere` in gold |
| Snapshot overlaps streaming | Same row arrives as snapshot read and as change | Version guard |
| Two partitions, one key | Shouldn't happen if keyed by primary key; happens after a repartition | Version guard |

The crash case, step by step:

```mermaid
sequenceDiagram
  autonumber
  participant SQL as Azure SQL CDC
  participant DBZ as Debezium
  participant EH as Event Hubs
  participant SS as Structured Streaming
  participant DL as Delta silver.orders
  SQL->>DBZ: change for order 881, commit LSN 1042
  DBZ->>EH: publish event, key 881, LSN 1042
  DBZ--xDBZ: crash before offset flush
  DBZ->>EH: restart, re-publish LSN 1042
  EH->>SS: batch 77 holds LSN 1042 twice
  SS->>SS: dedupe inside batch, keep highest LSN per key
  SS->>DL: MERGE where incoming LSN is greater than stored LSN
  DL-->>SS: commit version 5120 with batch 77 offsets
  SS--xSS: driver dies before checkpoint write
  SS->>DL: restart re-runs batch 77
  DL-->>SS: MERGE matches but guard is false, no change
```

Here is the silver apply. Note two details that most candidates miss. First, **remove duplicates inside the micro-batch** (a MERGE fails if several source rows match one target row). Second, **soft-delete** (mark as deleted) instead of deleting.

```python
from delta.tables import DeltaTable
from pyspark.sql import functions as F, Window

def apply_orders(batch_df, batch_id):
    # 1. Keep only the newest event per key inside this batch.
    w = Window.partitionBy("order_id").orderBy(
        F.col("src_lsn").desc(), F.col("src_seq").desc())
    latest = (batch_df.withColumn("rn", F.row_number().over(w))
                      .filter("rn = 1").drop("rn"))
    latest.persist()   # MERGE reads the source more than once

    # 2. Version-guarded upsert. Deletes become tombstones.
    tgt = DeltaTable.forName(spark, "omni.silver.orders")
    (tgt.alias("t")
        .merge(latest.alias("s"), "t.order_id = s.order_id")
        .whenMatchedUpdate(
            condition="s.src_lsn > t.src_lsn",
            set={"status": "s.status", "amount": "s.amount",
                 "is_deleted": "s.op = 'd'",
                 "src_lsn": "s.src_lsn", "src_seq": "s.src_seq",
                 "applied_at": "current_timestamp()"})
        .whenNotMatchedInsert(values={
                 "order_id": "s.order_id", "status": "s.status",
                 "amount": "s.amount", "is_deleted": "s.op = 'd'",
                 "src_lsn": "s.src_lsn", "src_seq": "s.src_seq",
                 "applied_at": "current_timestamp()"})
        .execute())
    latest.unpersist()

(spark.readStream.table("omni.bronze.orders_cdc")
     .writeStream
     .foreachBatch(apply_orders)
     .option("checkpointLocation",
             "abfss://silver@stomnilakeprod.dfs.core.windows.net/_chk/orders")
     .trigger(availableNow=True)
     .start())
```

`src_lsn` must be a value that can be **compared**. SQL Server's commit LSN is 10 bytes of binary data, so store it as a fixed-width hex text or a decimal. PostgreSQL's LSN can be changed into a 64-bit number.

The exact field names in the Debezium `source` block differ by connector (shape only — check the current docs).

> **Watch out!** The **return-from-the-dead bug**: you delete a row completely in silver. Later an older update for the same key arrives (a replay, or snapshot overlap). The MERGE finds no match and **inserts the old row again**. Keeping a tombstone with its log position makes the version check work for deletes too. A separate clean-up job removes tombstones older than the replay time window.

On Databricks you can let Lakeflow pipelines do this for you. The AUTO CDC flow takes keys, a `sequence_by` column (the ordering column) and a delete condition. It handles events that arrive out of order, and tombstones, by itself:

```python
from pyspark import pipelines as dp

dp.create_streaming_table("orders")

dp.create_auto_cdc_flow(          # shape only — check the current docs
    target="orders",
    source="orders_cdc_clean",
    keys=["order_id"],
    sequence_by="src_lsn",
    apply_as_deletes="op = 'd'",
    stored_as_scd_type=1,
)
```

**Gold.** `gold.fact_sales` is rebuilt so that running it again gives the same result. Use MERGE on the order line key, or a `replaceWhere` overwrite of the affected dates. So a retry by the orchestrator gives the same answer. That is the [Chapter 1](#de-elt-medallion) fix for the retry that loaded a day of sales twice.

**Proof.** "Exactly-once" is a claim; matching totals is the proof:

```mermaid
flowchart LR
  ID["Lock 1 · Identity<br/>table, key, LSN, serial"] --> AP["Lock 2 · Guarded apply<br/>newest LSN wins, tombstones"]
  AP --> PR["Lock 3 · Atomic progress<br/>checkpoint plus Delta commit"]
  PR --> RC["Evidence<br/>daily control totals"]
  SRC["Source totals<br/>count and sum by day"] --> RC
  RC --> OK["Match: publish"]
  RC --> BAD["Drift: quarantine<br/>and page owner"]
```

A nightly job writes order counts and amount totals per date from the source, silver and gold into `etl.reconciliation`. Any difference blocks publishing gold. The theory of idempotency keys (keys that make repeats harmless) is in the Messaging track: [exactly-once, the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version).

**What great candidates add:**

- They separate two guarantees. Inside Delta, the checkpoint plus transaction log gives exactly-once processing *into* Delta. From end to end, you also need the version check, because the source side is at-least-once.
- They mention `txnAppId` and `txnVersion` for **appends** inside `foreachBatch`. A new checkpoint needs a new `txnAppId`, or Delta will skip batches it thinks it has already seen.
- They run a **failure test** (chaos test). In a test environment, they stop the Debezium task and the Spark driver in the middle of a batch. Then they show that the totals still match.

**Red flags:**

- "We turned on Kafka transactions, so it is exactly-once." Kafka transactions cover reads and writes *inside* Kafka. On Event Hubs they are still a preview on Premium and Dedicated. Neither covers the step into Delta.
- `dropDuplicates()` on an endless stream with no watermark. Stored state grows until the job fails.
- A MERGE that does not remove duplicates inside the batch. It fails the first time two changes to one key are in the same batch.

**Interviewer follow-up:** *Two different jobs write to `silver.orders`. Does your design still hold?*

**Answer:** The version check still prevents wrong results. But MERGEs that run at the same time can conflict, and one will fail and retry. I prefer **one writer per table**, which is also a rule about ownership.

If you must have two writers, liquid clustering turns on deletion vectors and row tracking. This gives row-level concurrency, so writers that touch different rows do not conflict. Writers that touch the same rows still conflict, and the retry is safe because the MERGE can be repeated.

**Interviewer follow-up:** *How would you convince an auditor that no sale was counted twice last quarter?*

**Answer:** Show the control:

- a daily table of source and target counts and totals for each date,
- the rule that blocks publishing when they differ,
- the record that it ran every day, with no difference or with written, solved exceptions.

Add the results of the failure test and the code review of the version check. Auditors trust a control that runs every day and leaves a record more than an architecture diagram.

---

### Q41. In one release, upstream adds a column, renames another and changes `price` from a decimal in dollars to an integer in cents. Your CDC pipelines stream 500 tables. What happens, and how do you design for it?

> **The idea:** Some schema changes are harmless and some break readers. The worst kind changes what a value means while its type still looks fine.

**Short answer:** First, sort the change into a type:

- **Additive** changes (a new column that can be empty) should flow automatically to bronze and silver.
- **Renames** break readers. They need column mapping plus a period when both names work.
- **Type changes** are of two kinds. *Widening* (int to bigint, more decimal digits) can be handled with Delta type widening. *Meaning* changes (dollars to cents, local time to UTC) cannot be seen by schema checks. Only a **data contract plus a quality gate on the values** catches them.

Bronze accepts everything raw. Silver changes only within the contract rules. Gold never changes shape without a new version.

Also know the CDC trap: **SQL Server CDC does not add new columns to an existing capture instance** (the set of captured columns). So a new column is silently missing until you create a second capture instance and switch.

**Full answer:**

This is [Chapter 8](#de-quality-governance)'s crisis, made worse. In the first incident, the `price` change alone made revenue jump 100-fold overnight. Here is what each change does to a simple pipeline:

| Change | SQL Server CDC | PostgreSQL logical replication via Debezium | Naive silver | Consumers |
|---|---|---|---|---|
| Add `gift_wrap` column | **Not captured** by the existing capture instance | New column appears in events after the DDL | Fails or drops it, depending on settings | Unaffected until they want it |
| Rename `qty` to `quantity` | Old capture instance keeps old name; new one has new name | Events switch to new name | New column appears, old one goes null | Dashboards silently show nulls |
| `price` DECIMAL dollars to INT cents | Type change in capture tables after re-capture | Type changes in events | Cast succeeds; values 100 times larger | Revenue is wrong and nobody is alerted |

The design is a **rule for each layer**:

```mermaid
flowchart TB
  CH{"Schema or<br/>semantic change?"} --> ADD["Additive<br/>new nullable column"]
  CH --> REN["Rename or drop"]
  CH --> WID["Type widening<br/>int to bigint"]
  CH --> SEM["Semantic change<br/>units, meaning, timezone"]
  ADD --> A1["Bronze and silver evolve<br/>gold opt-in"]
  REN --> R1["Column mapping by name<br/>alias both for one release"]
  WID --> W1["Delta type widening<br/>no rewrite"]
  SEM --> S1["Contract version bump<br/>new column price_cents"]
  S1 --> Q1["Value gate<br/>range and drift checks"]
  R1 --> V1["Gold: new version only"]
  Q1 --> V1
```

**Bronze: accept everything.** Store the raw message with the schema it arrived in. For file feeds with Auto Loader, use the rescued-data column, so unexpected fields are kept, not dropped. With Debezium, the schema travels with the event or through a schema registry (a central store of schemas).

Fabric Eventstreams has a GA schema registry, and Event Hubs offers one; check the details for your setup. Bronze should never fail because of a new column.

**The SQL Server capture-instance trap.** A SQL Server table can have at most two capture instances. When the ERP team adds a column, the existing instance keeps capturing the old column list. The steps are:

1. Create a second capture instance that includes the new column.
2. Let the pipeline read both, and switch over at a known log position.
3. Drop the old instance.

Debezium supports this switch, but someone has to start it. Put "source DDL" (table structure changes) into the ERP team's change process, with a step that tells the platform team. Even better, let the contract check in their CI do it.

**Silver: change within rules.** Turn on Delta **column mapping by name** (`delta.columnMapping.mode = 'name'`), so renames and drops do not rewrite files. Show both the old and new names through a view for one release.

Delta **type widening** has been out of preview since Delta 4.0 and handles int-to-bigint safely. It cannot tell dollars from cents.

**Meaning changes need a contract.** The data contract for `Prices` declares `price` with its type, **its unit** and allowed range, and names the owner. It is written in the Bitol Open Data Contract Standard (ODCS v3.2 at the time of writing).

A change in units is a **new contract version** with a **new column** (`price_cents`). Never silently give an old column a new meaning. The silver pipeline checks the values:

```python
from pyspark import pipelines as dp

@dp.table(name="prices_clean")
@dp.expect_or_fail("price_in_dollar_range", "price BETWEEN 0.01 AND 20000")
@dp.expect("price_not_jumped", "price <= prev_price * 5 OR prev_price IS NULL")
def prices_clean():
    return spark.readStream.table("omni.bronze.prices_cdc_flat")
```

`expect_or_fail` stops the update when a value is outside the range. The softer jump check records numbers without dropping rows, and feeds an alert. A spread check (median price per category against yesterday) catches the case where the type stays the same but the values change.

> **Try this yourself:** Take your largest gold table. For each number column, write its unit. If you cannot fill the list from the catalog in ten minutes, you have the same risk OmniRetail had. Contracts and unit metadata are covered in [Chapter 8](#de-quality-governance); the "why" of contracts is in [Data contracts: an API for data](#ea-data-ai/h-data-contracts-an-api-for-data).

**Gold: versions, not surprises.** `gold.fact_sales` has a published schema. A breaking change creates `fact_sales_v2` next to v1. There is a time to move over, and a removal date agreed with Anita's BI team.

**What great candidates add:**

- They know SQL Server's limit of two capture instances, and that it makes adding a column an **operations task**, not only a schema change.
- They move checks **earlier**. A contract check runs in the sender's CI pipeline. It fails the ERP team's pull request when a contracted column changes type or unit, before any data moves.
- They clearly separate **schema drift** (can be found from metadata) and **meaning drift** (can only be found from values).

**Red flags:**

- "Turn on `mergeSchema` everywhere." Then every mistake upstream becomes a permanent change to silver and gold.
- Treating all type changes as safe because the type conversion works.
- Not saying who owns the contract or who is called when it breaks.

**Interviewer follow-up:** *Who is accountable when the ERP team breaks the contract?*

**Answer:** The sender (producer) owns the contract and its versions. The platform team owns enforcement and quarantine. The ERP team's change cannot merge if it fails the contract check.

If something gets through, the pipeline quarantines the data, pages the sender's on-call person and marks the affected gold tables as stale (out of date). Rekha's governance council decides disagreements about ownership.

**Interviewer follow-up:** *Upstream drops a column that gold depends on. What does your pipeline do?*

**Answer:** Silver keeps the column, now null for new rows, and marks it as deprecated (to be removed later) rather than dropping it. A completeness check on that column fails. The contract check shows that the sender removed a contracted field.

If the business agrees, gold keeps publishing the last good values with a "stale" flag, or it stops publishing that column. A column is only dropped from gold in a new version, with notice.

---

### Q42. A UK loyalty member asks OmniRetail to erase their personal data. It's in PostgreSQL, the CDC stream, bronze, `silver.dim_customer` history, gold, Power BI extracts, chatbot transcripts, Delta time travel and backups. Design erasure.

> **The idea:** One person's data is copied to many places. You need a repeatable process that reaches each place and records proof.

**Short answer:** Erasure is a **process that leaves proof**, not one `DELETE`. Three design choices make it manageable:

1. **Pseudonymise early** (replace names with keys). From silver onward, identify customers by a surrogate key (a made-up ID). Keep the link from that key to personal data in one small, protected identity table. Erasing that row (and the personal details) breaks the link everywhere later at once.
2. **Use the pipes you already have.** The delete in PostgreSQL flows through CDC as a delete event. Bronze and silver apply it. Then the data is physically removed with `REORG TABLE ... APPLY (PURGE)` and `VACUUM` after the retention window.
3. **Give every copy a time limit.** Event Hubs retention, Delta's keeping time for deleted files, backups and extracts all have a written maximum age. So you can say *when* the last copy disappears.

Gold totals without personal data are kept. A ledger (record book) notes each step as proof.

**Full answer:**

Rekha, the privacy lead, states the requirement:

- reply without unnecessary delay and within the legal time limit. Under UK GDPR, this is one month, longer in some cases. The DPO, the data protection officer, confirms the exact duty,
- erase or anonymise personal data unless there is a lawful reason to keep it,
- and be able to prove it.

The hard part is not PostgreSQL. It is the copies:

```mermaid
flowchart LR
  REQ["Erasure request<br/>ticket and verified identity"] --> ORCH["Erasure orchestrator<br/>one request ID"]
  ORCH --> PG["Azure Database for PostgreSQL<br/>loyalty member row"]
  PG --> EH["Azure Event Hubs<br/>delete event, expires by retention"]
  EH --> BR["Bronze CDC events<br/>purge raw rows"]
  BR --> SV["silver.dim_customer<br/>SCD2 history rows"]
  ORCH --> MAP["Identity map<br/>surrogate to person"]
  ORCH --> TR["Chatbot transcripts<br/>delete by customer key"]
  ORCH --> AIS["Azure AI Search<br/>delete documents"]
  ORCH --> PBI["Power BI extracts<br/>refresh after purge"]
  ORCH --> LED["Evidence ledger<br/>step, time, result"]
  SV --> GD["Gold aggregates<br/>no personal data, kept"]
```

**Pseudonymise early.** In bronze, the loyalty record arrives with email, name and address. The silver build splits it:

- `silver.dim_customer` keeps the surrogate `customer_key`, segment, region and the SCD2 history of details that do not identify a person.
- A separate table, `omni.privacy.customer_identity`, links `customer_key` to email, name and address. Access is very limited (Unity Catalog ABAC column masks for everyone except the few services that need contact details).
- `gold.fact_sales` holds only `customer_key`.

Now erasure in gold is mostly "remove the identity row and anonymise the history". Seven years of sales facts stay valid for finance without identifying anyone.

> **Aha!** This also solves [Chapter 5](#de-delta-streaming)'s conflict between **audit** (keep history, keep time travel) and **erasure** (remove history). Audit needs the money facts; erasure targets the identity. Keep them apart, and the two needs no longer conflict.

**The purge, in Delta.** A `DELETE` on a Delta table only writes a new version. The old Parquet files still hold the rows, and time travel can read them. With deletion vectors on, even the current files still contain the deleted rows, only marked. Removing them physically takes these steps:

```sql
-- 1. Logical delete (or anonymise) for approved requests.
DELETE FROM omni.privacy.customer_identity
WHERE customer_key IN (SELECT customer_key FROM omni.privacy.erasure_queue
                       WHERE status = 'approved');

UPDATE omni.silver.dim_customer
SET postcode_district = NULL, birth_year = NULL, is_erased = true
WHERE customer_key IN (SELECT customer_key FROM omni.privacy.erasure_queue
                       WHERE status = 'approved');

-- 2. Rewrite files so deleted rows are physically gone from current data.
REORG TABLE omni.silver.dim_customer APPLY (PURGE);

-- 3. After delta.deletedFileRetentionDuration (7 days by default) has passed,
--    remove the old files. Predictive optimization may also run VACUUM for
--    Unity Catalog managed tables.
VACUUM omni.silver.dim_customer;
```

Bronze's raw CDC rows are treated the same way. Change Data Feed files expire under the same retention (check the current docs for your runtime). So the **longest time until the data is physically gone** is the sum of:

- the time between erasure job runs,
- the retention time for deleted files,
- and the VACUUM schedule.

With the default settings, this is well inside a month. Delta's safety check blocks retention under 7 days, because a shorter time can break running readers. Do not turn it off without good reason.

**The other copies:**

- **Event Hubs:** you cannot delete one event from the middle of a log, so you limit it by retention time ([GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world)).
- **Transcripts and AI Search:** delete by `customer_key`. The product index `products-v1` holds no customer data. This design rule is worth saying.
- **Power BI:** import-mode models lose the data at the next refresh. Direct Lake reads Delta directly.
- **Backups:** usually kept "beyond use" (not used) until they expire. After any restore, run the erasure queue again. Confirm this with the DPO.

The process, with proof:

```mermaid
sequenceDiagram
  autonumber
  participant K as Privacy team
  participant O as Erasure orchestrator
  participant PG as PostgreSQL
  participant L as Lakehouse jobs
  participant S as AI Search and transcripts
  participant E as Evidence ledger
  K->>O: approved request R-5521, customer key c-77
  O->>PG: delete member row
  PG-->>L: CDC delete event flows to bronze and silver
  O->>L: purge identity map, anonymise dim_customer, REORG
  O->>S: delete transcripts and documents for c-77
  O->>E: record each step with time and row counts
  L->>E: VACUUM done after retention window
  E-->>K: completion report with timestamps
```

**What great candidates add:**

- They tag personal data with **Unity Catalog governed tags** (Data Classification can tag automatically). Then "where does this person's data live in the lake?" is a query, not a meeting.
- They test erasure from start to end every month with a made-up customer. They check that time travel to an older version no longer returns the data after VACUUM.
- They make the identity table the **only** place for contact data. A check fails any new silver or gold column tagged as personal outside approved tables.

**Red flags:**

- "We ran `DELETE`, so it is gone." Time travel and files not yet purged still hold it.
- Turning off the VACUUM retention check to delete faster, without understanding what it protects.
- Forgetting copies outside the lake: transcripts, extracts, exports emailed to suppliers.

**Interviewer follow-up:** *Finance needs seven years of sales history for audit. Does erasure break that?*

**Answer:** No, because `gold.fact_sales` holds `customer_key`, not identity. After erasure the key points to an anonymised dimension row. Revenue, margin and tax facts stay complete and can still be checked against totals.

If a regulator says even the key must not be linkable, we can give the erased customer a shared "erased customer" key. This keeps totals and breaks the link.

**Interviewer follow-up:** *A legal hold applies to this customer because of a dispute. What happens to the request?*

**Answer:** The process checks a register of legal holds before it acts. A hold pauses erasure for the held data, records the reason and the legal basis, and tells the person asking as the law requires.

Rekha and the legal team decide this, not the pipeline. When the hold ends, the request continues automatically from the queue.

**Interviewer follow-up:** *Why not just encrypt each customer's data with their own key and delete the key?*

**Answer:** Crypto-shredding (deleting the key so the data cannot be read) is a valid method. It works well for files or documents. In a column-based lakehouse it is awkward.

A key per row stops compression, predicate pushdown (early filtering) and joins on the encrypted columns. You also still need to manage keys for millions of customers. Pseudonymisation with one identity table gives most of the benefit at far less cost.

I would use a key per customer only for unstructured items such as uploaded documents.

---

## Part B · Platform trade-offs and migrations

### Q43. Vikram asks you to choose between Databricks, Snowflake and Fabric for OmniRetail. Make the call.

> **The idea:** Choose a platform by the work, the team's skills, governance and the cost of leaving. A long feature list isn't a reason.

**Short answer:** Decide by **type of work, skills, governance and cost of leaving**, not by feature lists. And do not run three platforms.

For OmniRetail I would choose:

- **Azure Databricks for engineering and AI** (the 5 TB orders job, CDC streams, vector pipelines, Unity Catalog governance),
- **Microsoft Fabric for BI users** (Power BI, Direct Lake, self-service for business staff),
- connected without copies through Fabric's mirrored Azure Databricks catalog and OneLake shortcuts (links to data).

Snowflake stays only where it already gives value: the UK finance month-end close, which came with a UK online retailer the company bought. It keeps running there for at least 12 months and reads gold through Iceberg instead of copies (Q44), with no new work added.

This is OmniRetail's [Chapter 6](#de-warehouse-showdown) decision. Databricks owns every gold table as Delta with UniForm, and Fabric BI runs on an F64 used only for BI, `fcomnibiprod`. I would test the choice with a two-week comparison (bake-off) on three typical workloads, measuring cost per unit of work, not list prices.

**Full answer:**

The [Chapter 6](#de-warehouse-showdown) crisis was a $60K/month bill and a fight between groups with favourites. The way out is to agree the criteria before anyone names a vendor:

| Criterion | Weight for OmniRetail | Databricks | Snowflake | Fabric |
|---|---|---|---|---|
| Heavy Spark ELT and streaming (5 TB orders job, CDC) | High | Strongest: Spark, Photon, Lakeflow, real-time mode GA | Capable for SQL ELT; Snowpark for code (check current limits) | Spark Runtime 2.0 on Spark 4.1; capacity model needs care for heavy jobs |
| AI and vector pipelines | High | Native: UC models, feature tables, Lakebase synced tables | Growing; check current features | Data agents GA; IQ workload still preview |
| BI for 2,000 business users | High | Databricks SQL plus Power BI | Strong SQL warehouse plus Power BI | Native Power BI, Direct Lake, F64 and above lets free users view content |
| Governance | High | Unity Catalog: lineage, ABAC GA, managed Iceberg | Horizon | OneLake catalog; Purview governance retiring into it |
| Team skills today | Medium | PySpark heavy | SQL heavy | T-SQL and Power BI heavy |
| Cost model | High | Pay per use, serverless or clusters | Per-second warehouse credits | Capacity: reserved F SKU, smoothing, throttling; on-demand billing in preview |
| Exit cost | Medium | Delta and Iceberg in your storage | Iceberg tables available; internal tables proprietary | Delta in OneLake |

A positioning view. It is an **opinion for discussion**, not a measured test:

```mermaid
quadrantChart
  title Platform fit for OmniRetail, an opinion
  x-axis Lighter engineering --> Heavy engineering and streaming
  y-axis Less BI integration --> Deep BI integration
  quadrant-1 Do both well
  quadrant-2 BI first
  quadrant-3 Niche
  quadrant-4 Engineering first
  Databricks: [0.85, 0.55]
  Snowflake: [0.6, 0.6]
  Fabric: [0.5, 0.88]
  Synapse today: [0.4, 0.4]
```

The decision steps I would take Vikram through:

```mermaid
flowchart TB
  Q1{"Heavy Spark, streaming<br/>or ML pipelines?"} -->|"yes"| DBX["Azure Databricks<br/>engineering platform"]
  Q1 -->|"no"| Q2{"Mostly T-SQL and<br/>Power BI skills?"}
  Q2 -->|"yes"| FAB["Microsoft Fabric<br/>single platform"]
  Q2 -->|"no"| SNO["Snowflake<br/>if already adopted"]
  DBX --> Q3{"Power BI is the<br/>main BI tool?"}
  Q3 -->|"yes"| MIX["Fabric for consumption<br/>mirrored catalog, no copies"]
  Q3 -->|"no"| DBSQL["Databricks SQL<br/>for BI"]
```

**Why not Fabric alone?** It is a good single platform for a team that mostly uses T-SQL. For OmniRetail the risk is the capacity model under heavy engineering. Background jobs are smoothed over 24 hours.

So a few very large Spark backfills can use up future capacity and push it into throttling. Throttling then delays or rejects the **interactive** dashboard queries that Anita cares about. You can manage this with separate capacities, on-demand billing for Spark (preview at the time of writing) or surge protection, but it is extra design work.

**Why not Snowflake?** Nothing is wrong with it, and OmniRetail already runs it: the UK finance team closes the month on it. Moving that close is a risk with no gain this year, so it stays, and is reviewed at month 17.

But OmniRetail already has Spark code, a Databricks team and many Power BI reports. Making Snowflake a third engineering platform would add a third governance model and a third set of skills.

**The bake-off.** Pick three workloads:

- the 5 TB daily orders job,
- the 40 queries of the 7:00 AM dashboard,
- the vector sync (keeping the search index up to date).

Run each on the candidates for two weeks, with each vendor's best-practice settings. Measure cost per run, p95 delay (95% of runs are faster) and engineering hours to build. Seema owns the cost model. No list prices go into the slides, only measured use.

**What great candidates add:**

- They state the **exit plan**: open table formats in OmniRetail's own storage, Unity Catalog's open APIs, and orchestration code that does not depend on one vendor's screens.
- They admit the answer depends on **people**. If 80% of the team used mainly T-SQL and Power BI, Fabric alone would win.

**Red flags:**

- Choosing by marketing speed tests or by "what I used in my last job".
- Quoting prices from memory. They change and depend on contracts.
- Suggesting all three "for flexibility".

**Interviewer follow-up:** *The CFO wants one TCO number. What do you give him?*

**Answer:** A range for each workload from the bake-off, plus the costs that vendors do not show. These are migration work, retraining, running two platforms during the move, and doing governance twice. I would show cost per 1,000 orders processed and cost per dashboard refresh.

Finance can compare these with revenue. This is better than one yearly number that only looks exact.

**Interviewer follow-up:** *Isn't Databricks plus Fabric just two platforms by another name?*

**Answer:** Partly, yes, and I would say so. The difference is that they share the **same copy** of the data. Fabric reads Unity Catalog tables through a mirrored catalog and shortcuts.

So there is one engineering platform and one layer for users, not two pipelines. If people start building ELT in both, I would treat it as a drift from the plan and correct it.

---

### Q44. The UK finance team, inherited with an acquired UK online retailer, runs its month-end close on Snowflake and needs OmniRetail's gold tables. Engineering stays on Databricks. Design it so nobody copies data.

> **The idea:** Sharing doesn't have to mean copying. One platform writes the table, and others read the same files through a catalog.

**Short answer:** One **writer** per table, many **readers**, through open catalogs. Databricks writes gold as Unity Catalog managed tables that can be read as Iceberg (UniForm with IcebergCompatV3, or managed Iceberg tables, both GA). Snowflake reads them as externally managed Iceberg tables.

It uses a catalog-linked database on Unity Catalog's Iceberg REST catalog, with credential vending (short-lived keys); the Snowflake-side setup is shape only — check the current docs. Tables that UK finance owns stay in Snowflake.

Databricks reads them as foreign Iceberg tables through Snowflake Horizon's Iceberg REST endpoint. Set access rules where each table is written, keep one definition of each metric, and watch data transfer costs (egress).

**Full answer:**

```mermaid
flowchart LR
  subgraph dbx["Azure Databricks"]
    W1["Lakeflow pipelines<br/>write gold"]
    UC["Unity Catalog<br/>Iceberg REST catalog"]
  end
  subgraph lake["Azure Data Lake Storage"]
    G["gold tables<br/>Delta plus Iceberg metadata"]
    M["UK finance tables<br/>Iceberg"]
  end
  subgraph snow["Snowflake"]
    SR["Snowflake readers<br/>external Iceberg tables"]
    SW["UK finance writes<br/>own tables"]
    HZ["Horizon<br/>Iceberg REST"]
  end
  W1 --> G
  UC -.->|"metadata and vended credentials"| SR
  G --> SR
  SW --> M
  HZ -.->|"metadata"| UC
  M --> W1
```

**The rules:**

1. **Single writer.** Only Databricks writes gold `fact_sales`. Snowflake gets read access. If UK finance wants to adjust data, it writes its own table, which Databricks may read.
2. **Choose Iceberg compatibility carefully.** UniForm with IcebergCompatV2 cannot use deletion vectors. IcebergCompatV3 (Iceberg v3 reads of Delta tables) supports deletion vectors, VARIANT and row lineage, and needs Databricks Runtime 18 LTS or later. Iceberg clients get **read-only** access to UniForm tables. Delta 4.3 made UniForm's Iceberg metadata update happen together with the Delta commit, so readers no longer see a delay between them.
3. **Match versions.** Snowflake made Iceberg v3 GA in May 2026. Its Horizon Iceberg REST endpoint for reading and writing externally managed Iceberg tables became GA in October 2026. Confirm which v3 features each side supports before you turn them on. Databricks lists exceptions (no nanosecond timestamps, for example).
4. **Set rules where data is written.** Unity Catalog ABAC row filters and column masks protect Databricks readers. Outside engines reading UC managed tables can have filters and masks applied on the server through cross-engine ABAC, which was Beta in mid-2026. Until that is GA, publish an **already filtered and masked** gold table for Snowflake. Do not rely on Snowflake to build the same rules again. OpenSharing (earlier Delta Sharing) cannot share tables with row filters or column masks.
5. **One metric definition.** If "net revenue" is defined in a Databricks metric view and again in Snowflake, the two will differ within three months. Define it once, publish the gold table with it already calculated, and treat any second definition as an error.

**What great candidates add:**

- They include **data transfer and request costs**: if Snowflake runs in a different region or cloud, every scan is charged.
- They set a **review date to stop**: two platforms cost money. At the 12-month point (month 17 in the story), decide whether the UK close moves to the main platform.

**Red flags:**

- Nightly CSV or Parquet exports "to keep it simple". That is the 500-pipeline problem again.
- Both platforms writing the same table.
- Forgetting that security rules do not move with the files.

**Interviewer follow-up:** *UK finance insists on writing to `gold.fact_sales` to add close adjustments. What do you do?*

**Answer:** Offer them a table they own, `ukfin.close_adjustments`, with one key per order line, and let the gold model join it. Unity Catalog catalog commits (GA May 2026) do allow safe multi-table and outside writes through the Unity REST API, so it is technically possible.

But two owners of one fact table is a people problem, and technology makes it worse. The join keeps ownership clear.

**Interviewer follow-up:** *When would you consolidate onto one platform instead?*

**Answer:** When having two costs more than moving: two sets of skills, two governance models, business logic defined twice, and data transfer costs. If after a year the UK team's Snowflake work is mostly reading OmniRetail gold, moving them to Databricks SQL or Fabric is cheaper.

If they have built a lot of their own value there, keep both and invest in the open-catalog link between them.

---

### Q45. Suppose OmniRetail had also inherited a Synapse workspace: finance marts on a dedicated SQL pool, and two Synapse Spark pools still on Spark 3.4. Plan the move.

> **The idea:** A frozen product can still work, but an unsupported runtime is a risk. Move the riskiest parts first.

**Short answer:** Synapse is not retired and has no announced retirement date, but it is **frozen** (no new development). Spark 3.5 is the newest runtime, and Microsoft calls Fabric its main platform for the future.

The urgent part: **Spark 3.4 support ended on 2026-03-31**, so those pools already have no support. Move in waves, by risk:

1. The Spark 3.4 pools (to Databricks, which already runs the rest of the engineering, or at least to Synapse Spark 3.5 for a short time).
2. The dedicated pool, to Fabric Warehouse with the Migration Assistant, or to Databricks SQL if finance's users are already there.
3. The pipelines.

Every wave runs old and new side by side and compares totals before the switch.

**Full answer:**

First list what exists. What is in Synapse, who uses it, and what breaks if it stops:

| Synapse component | Status | OmniRetail target | Tooling |
|---|---|---|---|
| Spark pools on 3.4 | Out of support since 2026-03-31 | Azure Databricks jobs on serverless | Code review for Spark 4 changes: ANSI mode on by default, Scala 2.13, Python 3.10 minimum |
| Dedicated SQL pool (finance marts) | No retirement date | Fabric Warehouse | Migration Assistant: DACPAC or live connection, Copilot-suggested fixes, Copy job for data |
| Synapse pipelines | Supported | Fabric Data Factory or Lakeflow Jobs | ADF and Synapse migration assistant (preview from March 2026) |
| Synapse Data Explorer | Retired 2025-10-07 | Fabric Eventhouse | Already migrated, or check nothing still points at it |
| Synapse Link | Supported | Fabric mirroring | Mirroring replaces it in Fabric |

The waves:

```mermaid
timeline
  title Synapse exit, by risk
  section Wave 1, weeks 1 to 6
    Spark 3.4 pools : Port to Databricks jobs : Fix ANSI mode casts : Parallel run and reconcile
  section Wave 2, weeks 7 to 16
    Dedicated pool : Migration Assistant from DACPAC : Rework unsupported objects : Dual-run finance marts
  section Wave 3, weeks 17 to 22
    Pipelines and Link : Pipelines to Fabric Data Factory : Synapse Link to mirroring
  section Wave 4, weeks 23 to 26
    Decommission : Freeze writes : Archive : Delete workspace
```

**Spark 4 traps.** ANSI mode has been on by default since Spark 4.0. So a type conversion that silently gave `NULL` in 3.4 now **fails**. That is good for data quality and bad for a quick weekend move.

Run the jobs on Spark 4 against a copy of production data, collect the errors, and fix each one on purpose (with `try_cast` where null is really wanted).

**Fabric Warehouse gaps** to plan for:

- Entra sign-in only (no SQL logins),
- no column-level encryption,
- IDENTITY works differently,
- no indexes (not needed),
- no external tables or multi-statement table-valued functions.

The Migration Assistant marks these and suggests new code, but someone who knows the finance logic must approve each one.

**Proof that they match.** For each mart, run old and new side by side for at least one month-end close. Compare row counts, totals of every measure by day and dimension, and a hash (fingerprint) for each partition. Finance approves the comparison, not the architecture.

**What great candidates add:**

- They do not move things just because it is fashionable. "No retirement date" means the dedicated pool can wait behind the unsupported Spark pools.
- They use the move to **remove** things: marts nobody queried in 90 days are not moved.

**Red flags:**

- "Synapse is being retired, so we must move everything this quarter." As far as we know, it is not.
- Copying the old distribution and index tuning into a warehouse that does not use them.

**Interviewer follow-up:** *Why not just upgrade the Spark pools to 3.5 and stop?*

**Answer:** For a short time, yes, and I would do it in week 1 if wave 1 is late. But 3.5 is the last Synapse version: no Spark 4 features, no liquid clustering, no real-time mode, no Lakeflow pipelines.

OmniRetail's engineering already runs on Databricks. A second Spark platform costs skills and governance work with no benefit.

**Interviewer follow-up:** *Finance's month-end close falls in the middle of wave 2. What do you do?*

**Answer:** Do not switch over during the close. The new warehouse runs alongside, unused, through the close, and its numbers are compared afterwards. Switching a finance system during month-end close is a very big risk that gains nothing.

---

### Q46. OmniRetail's ingestion runs on metadata-driven ADF, which replaced 500 hand-built pipelines, and 14 Airflow 2 DAGs for Databricks notebooks and SaaS pulls still run in ADF's Managed Airflow. Microsoft recommends Fabric Data Factory for new work. Do you migrate, and to what?

> **The idea:** Separate what you must move now from what you may move later. An end of life date makes it urgent.

**Short answer:** Separate what is urgent from what is a choice.

- **Airflow 2 reached end of life on 2026-04-22.** ADF's Managed Airflow has taken no new instances since 2026-01-01. So those DAGs (job graphs) must move now, to Airflow 3 (3.4 is current) or to another orchestrator.
- **ADF is still supported.** Moving it is a choice, based on where the work is going.

If your systems are moving to Fabric, use Fabric Data Factory and its upgrade tools. If they are mainly Databricks, Lakeflow Jobs can do most scheduling. If you need code-based scheduling across Databricks, dbt and Snowflake, Airflow 3 fits.

But do not assume Fabric's Apache Airflow job runs it: in mid-2026 its documentation still listed only Airflow 2.10.5 (check the current docs).

**Full answer:**

```mermaid
flowchart TB
  S["Orchestration review<br/>ADF plus Airflow 2"] --> A2{"Airflow 2<br/>end of life?"}
  A2 -->|"yes, now"| A3["Upgrade to Airflow 3<br/>or move DAGs"]
  S --> AD{"Where does most<br/>work run next year?"}
  AD -->|"Fabric"| FDF["Fabric Data Factory<br/>pipelines, Copy job"]
  AD -->|"Databricks"| LJ["Lakeflow Jobs<br/>table and file triggers"]
  AD -->|"Several platforms"| AF3["Airflow 3<br/>assets and DAG versions"]
  AD -->|"Unclear"| KEEP["Keep ADF<br/>supported, revisit in 12 months"]
```

**Airflow 2 to Airflow 3: what really breaks.**

- Task code can no longer open sessions to the metadata database. Tasks talk through the Task Execution API.
- `execution_date` and `prev_ds` or `next_ds` are no longer in the task context. Use the logical date and data intervals.
- SLAs were removed and replaced by **Deadline Alerts**.
- SubDAGs are gone. Use task groups and assets.
- REST API v1 became `/api/v2`. `catchup_by_default` is now False, which silently changes how backfills behave.
- Datasets became **assets**, with scheduling started by events through asset watchers. With DAG versioning, a run finishes on the code it started with.

A DAG for the dbt-then-Databricks flow in Airflow 3 style (shape only — check the providers' current docs):

```python
from airflow.sdk import dag, task, Asset
from datetime import datetime

silver_orders = Asset("omni://silver/orders")

@dag(schedule=[silver_orders], start_date=datetime(2026, 12, 1), catchup=False)
def gold_sales():
    @task
    def run_dbt_gold():
        ...  # trigger the dbt build for gold.fact_sales

    @task
    def refresh_dashboard_ready_flag():
        ...  # write readiness for the 7:00 AM dashboard

    run_dbt_gold() >> refresh_dashboard_ready_flag()

gold_sales()
```

**ADF to Fabric Data Factory: what matches what.** About 90% of ADF activities exist in Fabric.

- Linked services become connections. Datasets disappear. There is no publish step.
- The self-hosted integration runtime becomes the **on-premises data gateway** (Windows only, up to 10 nodes). This matters for the ERP.
- ADF's managed VNet is closest to the **VNet data gateway**. Managed VNets and private endpoints in Fabric Data Factory are still "to be determined".
- Global parameters become **variable libraries**.
- Mapping Data Flows upgrade to Dataflow Gen2 "MDF transforms".
- SSIS has no Fabric equivalent yet.

For OmniRetail, the metadata-driven design from [Chapter 3](#de-adf-orchestration) moves well: one pipeline with parameters plus `etl.ingestion_control`. Move the design once, not 500 pipelines. Run both systems for a while, with an `orchestrator` column in the control table, so exactly one of them loads each table.

**What great candidates add:**

- They notice that **Fabric's managed Airflow and open-source Airflow are on different versions**, and check before relying on it.
- They keep the **control table** as the main record, so the orchestrator can be replaced.

**Red flags:**

- "ADF is deprecated." It is not.
- Moving 500 pipelines by hand instead of moving the design.
- Running Airflow 2 after end of life "because it works".

**Interviewer follow-up:** *How do you stop both orchestrators loading the same table during migration?*

**Answer:** The control table has an `orchestrator` column, and both systems read it. Each table has exactly one value. To switch, you update that column, between batches, after the watermark is recorded.

To go back, you make the reverse update. A daily check sends an alert if any table has loads from both systems on the same day.

**Interviewer follow-up:** *Why not Dagster?*

**Answer:** Dagster's model, built around data assets, is very good for data teams, and its 1.13 version is mature. I would consider it if we were starting new with a team strong in Python. Here, the team knows ADF and Airflow, and Airflow 3 now has assets too. Skills, support and hosting decide, not features.

---

### Q47. Microsoft announced on 2026-11-12 that Purview's data governance features (Unified Catalog, Data Map) are retiring, with end of support on 2027-11-12. OmniRetail uses Purview for scanning, glossary and ADF lineage. What's your plan?

> **The idea:** A retiring feature doesn't mean the whole product goes. List what you use it for, then move each job to a new home.

**Short answer:** Do not rush to buy a new catalog. Purview's **data security and compliance** features (sensitivity labels, DLP, audit) stay. Only **data governance** is retiring, and Microsoft is moving it into the Fabric **OneLake catalog**. Set governance where the data lives:

- **Unity Catalog** for Databricks (lineage, ABAC, governed tags, data classification),
- the **OneLake catalog** for Fabric items (domains, endorsement, governance insights),
- **OpenLineage** as the neutral format for everything else (Airflow, custom jobs),
- **ODCS contracts in Git** as the main record of owners, SLAs and definitions.

Match each Purview feature to its new home, move in that order, and finish well before the end-of-support date.

**Full answer:**

```mermaid
flowchart LR
  subgraph now["Today"]
    PV["Microsoft Purview<br/>Data Map, Unified Catalog"]
  end
  subgraph next["Target"]
    UC["Unity Catalog<br/>lineage, ABAC, tags"]
    OLC["OneLake catalog<br/>domains, endorsement"]
    OL["OpenLineage events<br/>Airflow and custom jobs"]
    GIT["Contracts in Git<br/>ODCS, owners, SLAs"]
    PVS["Purview security<br/>labels, DLP, audit"]
  end
  PV -->|"Databricks assets"| UC
  PV -->|"Fabric items"| OLC
  PV -->|"pipeline lineage"| OL
  PV -->|"glossary, owners"| GIT
  PV -->|"stays"| PVS
```

Capability by capability:

| Purview today | Where it goes | Watch |
|---|---|---|
| Scanning and classification | Unity Catalog Data Classification (GA April 2026) and governed tags; Fabric sensitivity labels via Purview security | Re-tag with policies, not by hand |
| Business glossary | ODCS contracts and metric views in Git; endorsed semantic models in Fabric | A glossary nobody reads is not worth migrating whole |
| ADF lineage | Unity Catalog lineage covers Databricks; OpenLineage from Airflow (provider package) and custom jobs; Fabric's own lineage for Fabric items | UC lineage doesn't ingest OpenLineage directly; check the external lineage API (Public Preview) |
| Data quality scans | Lakeflow expectations, Databricks data quality monitoring, dbt tests | Same checks, closer to the pipeline |
| Access policies | Unity Catalog ABAC; OneLake security roles | ABAC's GA brought a breaking change for views |

> **Watch out!** When Unity Catalog ABAC went GA on 2026-04-28, policies on views over protected tables began to evaluate as the **session user**, not the view owner. If you relied on a view owner's rights to expose filtered data, test every such view.

**Lineage retention.** Unity Catalog keeps lineage in system tables (`system.access.table_lineage`, `system.access.column_lineage`) for a rolling 395 days, and lineage is not kept across table renames. If auditors need longer, copy those tables into your own Delta history table on a schedule.

**What great candidates add:**

- They treat it as a **data ownership** project, not a tool swap. The most valuable Purview content is the information about owners and definitions, and that belongs with the contracts.
- They give dates: OmniRetail stopped new Purview governance work in December 2026 and closes the governance account on 2027-08-31, ten weeks before end of support.

**Red flags:**

- Recommending Purview lineage as the long-term answer.
- "We will wait and see what Microsoft delivers." The date is already set.

**Interviewer follow-up:** *The auditor asks for lineage from the ERP table to the CFO's dashboard. Where does it come from now?*

**Answer:** It is put together from three sources:

1. CDC and control table records, from source to bronze.
2. Unity Catalog column lineage, from bronze to gold.
3. Fabric's lineage, from the mirrored gold tables to the semantic model and report.

The contract for `gold.fact_sales` names the earlier sources, so the chain is written down even where automatic lineage has a gap. I would save a versioned copy of the lineage each quarter as audit evidence.

**Interviewer follow-up:** *Should we buy a third-party catalog instead?*

**Answer:** Only if there is a gap that the built-in catalogs cannot cover, such as many non-Microsoft sources that need one searchable list. A third-party catalog adds another copy to keep correct. I would start with the built-in ones, measure what users cannot find, and decide with that evidence.

---

## Part C · Data pipelines for AI

### Q48. Nikhil's product search index `products-v1` holds about 400,000 products as about 2.43 million chunks, and today it's rebuilt every night by re-embedding everything. Design incremental vector sync that would still hold if the marketplace grew to 50 million products.

> **The idea:** Rebuilding everything wastes work when little changes. Feed only the changes, and embed only text that is new.

**Short answer:** Treat the index as a **copy built from a gold table**, kept up to date from change data, not rebuilt. Build `gold.product_search_doc` (one row per product: the text to embed, the filter fields, a `doc_version`).

Turn on Delta **Change Data Feed** (a list of row changes) on it. Then send each change one of three ways:

- The **text to embed** changed (found with a content hash): embed it again and upsert.
- Only **fields that are not embedded** changed (price, stock, availability): send a partial `merge` with no embedding call.
- The product was **deleted or delisted**: send a `delete`.

Send embedding calls and index writes in batches, within service limits. Keep within your model quota. Make every write safe to repeat, by document key and version. Compare the index with gold every night. The nightly full rebuild becomes a rare, planned event.

**Full answer:**

The [Chapter 7](#de-vector-pipelines) crisis had three signs. Every night everything was embedded again (cost and HTTP 429 "too many requests" errors). The chatbot quoted yesterday's prices. And deleted products still appeared in answers. Full rebuilds cause the first. Missing deletes cause the third. Q49 deals with the second.

First, measure the change. Illustrative numbers for a typical OmniRetail day, from [Chapter 7](#de-vector-pipelines):

| Change type | Per day | Action | Embedding calls |
|---|---|---|---|
| Description, title, attributes or new products | \~9,200 chunks whose hash changed (about 0.4%) | Re-embed, `mergeOrUpload` | \~6,100 after the hash cache |
| Price, stock or promotion changed | \~70,000 field merges | Partial `merge`, no embedding | 0 |
| Delisted, deleted or recalled | every chunk of each such product | `delete` | 0 |
| Unchanged | \~2.42M chunks | Nothing | 0 |

This is roughly 6,100 embedding calls and about 2.1 million tokens a day, instead of 2.43 million calls and about 840 million tokens. That is about $400 a month instead of $6,500 (illustrative). One table shows both the cost fix and the 429 fix.

At 50 million products the design is the same. Only batch sizes, the number of parallel writers and the quota change.

```mermaid
flowchart LR
  SRC["silver products,<br/>prices, stock"] --> DOC["gold.product_search_doc<br/>Change Data Feed on"]
  DOC --> CLS{"What changed?"}
  CLS -->|"embed text hash differs"| EMB["Embedding worker<br/>batched, rate limited"]
  CLS -->|"only filter fields"| MRG["Partial merge<br/>no embedding"]
  CLS -->|"deleted or delisted"| DEL["Delete action"]
  EMB --> OUT["vector_sync_outbox<br/>key, version, payload"]
  MRG --> OUT
  DEL --> OUT
  OUT --> SND["Index writer<br/>400 content or 1,000 merges"]
  SND --> AIS["Azure AI Search<br/>products-v2"]
  SND --> DLQ["Dead letters<br/>retry and alert"]
```

**The classifier, in PySpark:**

```python
from pyspark.sql import functions as F

def route_changes(batch_df, batch_id):
    # Change Data Feed rows: _change_type is insert, update_preimage,
    # update_postimage or delete. Keep the newest state per product.
    rows = (batch_df.filter("_change_type != 'update_preimage'")
            .withColumn("embed_hash", F.sha2(F.col("embed_text"), 256)))

    prev = spark.table("omni.gold.vector_sync_state").select(
        "product_id", F.col("embed_hash").alias("prev_hash"))

    routed = (rows.join(prev, "product_id", "left")
        .withColumn("action",
            F.when(F.col("_change_type") == "delete", "delete")
             .when(~F.col("is_listed"), "delete")
             .when(F.col("prev_hash").isNull() |
                   (F.col("prev_hash") != F.col("embed_hash")), "embed")
             .otherwise("merge"))
        .select("product_id", "doc_version", "action", "embed_text",
                "price_usd", "price_gbp", "in_stock", "category", "embed_hash"))

    (routed.write.format("delta").mode("append")
        .option("txnAppId", "vector-sync-products")
        .option("txnVersion", batch_id)
        .saveAsTable("omni.gold.vector_sync_outbox"))

(spark.readStream.option("readChangeFeed", "true")
     .table("omni.gold.product_search_doc")
     .writeStream.foreachBatch(route_changes)
     .option("checkpointLocation",
             "abfss://gold@stomnilakeprod.dfs.core.windows.net/_chk/vecsync")
     .trigger(processingTime="1 minute")
     .start())
```

The outbox table (a to-send list) lets the sender restart. It records each document's key, version and status. After a crash it continues from the first unsent row instead of starting again.

**The sender.** Azure AI Search accepts up to 1,000 documents and 16 MB per indexing request (at the time of writing). The embedding endpoint accepts batches of inputs (up to 2,048 per call for the text-embedding-3 models). The worker program:

1. Takes up to N `embed` rows and calls the embedding model with one batch. It stays within a **tokens-per-minute limit** and waits longer after each 429 error.
2. Builds the request to the index:

```json
{
  "value": [
    { "@search.action": "mergeOrUpload", "id": "p-1029384",
      "doc_version": 88, "title": "Trail runner 3", "content_vector": [0.012, -0.044] },
    { "@search.action": "merge", "id": "p-55120", "price_usd": 39.99, "price_gbp": 32.99, "in_stock": true },
    { "@search.action": "delete", "id": "p-77031" }
  ]
}
```

3. Checks the status of **each document** in the reply (part of a batch can fail). It marks successes in the outbox and sends failures to retry or to dead letters (a list of failed items).

**Safe repeats and order.** Within each batch, keep only the newest version for each `product_id`. A product updated 50 times in an hour is embedded at most once per batch. Because each document has a `doc_version`, a checking job can find old documents.

**Matching check.** Every night, compare counts by category in gold and in the index, and compare a sample of `doc_version` values. A difference above a limit opens a ticket. A difference in deletes calls someone at once, because a deleted product in an answer is a fault that customers see.

**What great candidates add:**

- They store embeddings **in Delta too** (with model name and text hash). Then rebuilding a lost index does not mean paying to embed 2.4 million chunks again, or 50 million products later.
- They keep the **embedding text** apart from the **filter fields** in the document design. This is what makes partial merges possible. Chunking and index design are covered in the RAG track ([embeddings and indexes](#rag-embeddings-indexes)).

**Red flags:**

- Re-embedding on every row change, including price.
- Assuming a 200 response means every document in the batch succeeded.
- No delete path, so the index only ever grows.

**Interviewer follow-up:** *Black Friday: every one of the 400,000 products changes price within an hour. What happens?*

**Answer:** About 2.4 million field updates on chunks, and none need embeddings, so they are partial merges. The limit becomes how fast the index can write, not the model. Use batches of 1,000 documents, with as many parallel writers as the search service can handle, and a measure of the backlog in the outbox.

If the backlog goes past the 5-minute SLA, price filters are behind for a while. But quoted prices are still correct, because (see Q49) the chatbot checks the price with a live tool, not from the index.

**Interviewer follow-up:** *Why not use AI Search's indexer with integrated vectorization instead?*

**Answer:** For collections of documents in Blob or ADLS, integrated vectorization with an indexer and change detection is the simplest option, and I would use it. Here we have about 400,000 structured products in 2.4 million chunks, with three different update paths and strict delete rules.

A pipeline that pushes from Delta lets us control what triggers embedding, and that is where the cost is.

---

### Q49. The chatbot quoted yesterday's price to a customer, who complained. Define freshness SLAs for AI answers and design to meet them.

> **The idea:** Some facts change often and some rarely. Give each field its own freshness promise, and check live facts at answer time.

**Short answer:** Freshness belongs to **each field**, not to the whole index. Sort what the chatbot says:

- **Fast-changing facts** (price, stock) are in the index only as **filter fields** (`price_usd`, `price_gbp`, `in_stock`). A `merge` with no embedding call updates them, visible within 5 minutes for 99% of changes. So filters such as "tents under $200 in stock" are right.
- The bot never **quotes** them from the index. It finds products in the index, then checks price and stock with a tool call to the pricing API or a fast data store.
- **Slower content** has its own SLAs. New products must be searchable within 30 minutes. Description edits must be embedded again within 60 minutes. Deleted products must be gone within 15 minutes (5 for safety recalls).

Measure freshness from start to end with test updates (canaries). Show an "as of" time where it matters. When the live source is not available, fail safely.

**Full answer:**

Nikhil's first idea was "sync faster". That helps, but no sync is fast enough for a price that changes at midnight while 2,000 customers are chatting. The fix is in the design:

```mermaid
sequenceDiagram
  autonumber
  participant U as Customer
  participant Bot as Chatbot orchestrator
  participant AIS as AI Search products-v2
  participant PS as Price and stock service
  participant LLM as Azure OpenAI
  U->>Bot: is the trail runner 3 in stock in size 9, and how much
  Bot->>AIS: hybrid search, top 5 products
  AIS-->>Bot: product ids, descriptions and filter fields
  Bot->>PS: get price and stock for p-1029384 size 9
  PS-->>Bot: 39.99, 4 in stock, as of 10:42:07
  Bot->>LLM: answer using tool results as the only source of price
  LLM-->>Bot: grounded answer
  Bot-->>U: 39.99, 4 left in size 9, price checked just now
```

The fast data store can be a Lakebase synced table, the pricing API itself, or a cache in front of it that expires quickly. A Lakebase synced table is a Unity Catalog table copied into managed Postgres for fast reads. Lakebase is GA on Azure Databricks.

The rule: the model is told, in its instructions and its tool definition, that the **tool result is the only valid source for price and stock**.

Now set the SLOs (targets) for each type of field:

| Field class | Examples | Source at answer time | SLO |
|---|---|---|---|
| Volatile | Price, stock | Filterable fields in the index for search; live tool call for the quoted value | 99% of changes visible in the index within 5 minutes; quoted values always from the tool |
| Medium | Promotions, availability flags | Index plus live check for the chosen product | 99% of changes in the index within 5 minutes |
| Slow | Descriptions, specs, care guides | Index | Re-embedded within 60 minutes; new products searchable within 30 minutes |
| Deletes | Delisted and recalled products | Index `delete` of every chunk | Gone within 15 minutes, 5 minutes for safety recalls |
| Policy | Returns, warranty | Separate policy index | Updated within 1 hour of publication, with a version shown |

**How to measure freshness.** Delay measures inside each step are useful, but they can all be green while the answer is old. So measure **from outside**. A hidden test product (a canary, `product_id` 999999001) gets a price change every 5 minutes and a description change every hour.

A test program queries the index until each change can be found, and records the time. It also asks the chatbot for the canary's price after a price change. This measures freshness from start to end, as the user sees it.

```mermaid
flowchart LR
  C["Canary update<br/>every 5 minutes"] --> S1["silver products<br/>CDC lag"]
  S1 --> S2["gold search doc<br/>pipeline lag"]
  S2 --> S3["outbox and embed<br/>queue lag"]
  S3 --> S4["AI Search<br/>searchable"]
  S4 --> P["Probe measures<br/>end-to-end seconds"]
  P --> SLO["Freshness SLO<br/>and burn alert"]
```

> **War story:** A shop's bot answered "free returns within 90 days" for weeks after the rule changed to 30 days. The policy PDF was in an index that nobody owned. The fix was not faster sync. It was an owner, a version field on every policy chunk, and a check that the indexed version matched the published one.

**What great candidates add:**

- They separate **search freshness** from **fact freshness**, and get facts through tools.
- They define **safe behaviour on failure**: if the price service is down, the bot says it cannot confirm the price and links to the product page. It does not fall back to a price from the index.
- They connect it to security and deletes: filtering at search time is covered in the RAG track ([memory and security](#rag-memory-security)).

**Red flags:**

- "We will re-index every 5 minutes." Cost goes up, and the answer can still be wrong.
- One freshness number for the whole index.
- Measuring freshness only inside the pipeline.

**Interviewer follow-up:** *A promotion starts at midnight. How do you make sure the bot quotes it at 00:00:01?*

**Answer:** Prices have **start dates**. The promotion is loaded days early with a start time, and the price service works out "price at this moment". Nothing needs to sync at midnight.

The index can hold the promotion as a flag with its own start time for ranking search results, but the quoted price comes from the service.

**Interviewer follow-up:** *Who owns the freshness SLO?*

**Answer:** The chatbot product owns the SLO, because it faces the customer. Each step has its own internal target, and together they add up to the SLO:

- CDC delay (data platform),
- pipeline delay (data platform),
- indexing delay (AI engineering),
- live service delay (pricing team).

The error budget is shared. When the target is missed, we check step by step with the canary times.

---

### Q50. You need to move `products-v1` from `text-embedding-ada-002` to a newer embedding model. There's no in-place upgrade. Plan the migration with zero downtime.

> **The idea:** Vectors from different models can't be compared. So you build a new index beside the old one, then switch.

**Short answer:** Embeddings from different models are in **different vector spaces** (their numbers cannot be compared). So you cannot mix them. There is no upgrade path: you embed everything again. Run it **blue-green** (old and new side by side):

1. Build `products-v2` next to v1.
2. Fill it from Delta at a limited speed.
3. **Write to both** while filling (dual-write).
4. Test offline with a fixed set of test queries, and online with shadow or A/B tests.
5. Switch the **query embedding model and the index together** in one setting change.
6. Keep v1 for a time in case you need to go back, then remove it.

Store the model name and version with every embedding, so next time is routine.

**Full answer:**

```mermaid
stateDiagram-v2
  [*] --> Plan: model chosen, cost and quota estimated
  Plan --> Backfill: create products-v2, throttled re-embed from Delta
  Backfill --> DualWrite: incremental sync writes v1 and v2
  DualWrite --> Evaluate: backfill complete, counts reconcile
  Evaluate --> Shadow: offline recall and nDCG pass
  Shadow --> Cutover: online metrics pass
  Evaluate --> Backfill: quality fails, change chunking or fields
  Cutover --> Rollback: regression in answers
  Rollback --> DualWrite
  Cutover --> Retire: rollback window passed
  Retire --> [*]
```

**Step by step:**

1. **Estimate cost and time.** Number of documents times average tokens per document gives total tokens. Divide by your tokens-per-minute quota. OmniRetail's 2.4 million chunks, with duplicates removed by hash, came to about 560 million tokens. At a real speed of 800,000 TPM on a separate deployment, that is about 12 hours, so two nights. At 50 million products it would take days, not hours. Reserve quota, or use a batch endpoint if your provider offers one for embeddings (check what is available now). Run it outside busy chatbot hours.
2. **Store embeddings with metadata.** In Delta, `omni.gold.product_embeddings` has `product_id`, `embed_model`, `embed_model_version`, `embed_hash`, `vector`, `created_at`. The fill job writes new rows for the new model; the old ones stay. History and going back are now just queries.
3. **Create the new index** with the new dimensions and compression settings. If you also want fewer dimensions to save memory, decide now. OmniRetail moved from ada-002's 1,536 dimensions to `text-embedding-3-large` shortened to 1,024 with the `dimensions` parameter. AI Search supports scalar and binary quantization (storing numbers in less space) if you need more.
4. **Dual-write.** The Q48 sender writes each change to both indexes, each with its own model. Without this, v2 is out of date by the time the fill ends.
5. **Test.** Use a golden set of a few hundred real customer queries, with the right products marked by people. Compare recall@10 and nDCG@10 (how many right results are in the top 10, and how high) for v1 and v2, by category and language. Then use shadow traffic: run v2 search alongside, log both, and compare answer quality before users see it.
6. **Switch all at once.** The query embedding model and the index name are one setting, changed together. An index alias (a second name that points to an index), if your service level has it, makes this a simple pointer change (check the current docs).
7. **Remove the old.** After the time window for going back, stop writing to both and delete v1. Keep the old embeddings in Delta until the next quarterly review.

**What great candidates add:**

- They clearly pair the **query model and the document model**. A v2 index searched with v1 query embeddings returns results that look reasonable but are nonsense.
- They use the migration as a chance to fix the **document design**, measured with the same golden set.

**Red flags:**

- "Embed again in place." Mixed vectors break search quality for days.
- Cutting over on offline metrics alone, without shadow traffic.
- No cost estimate before starting a full backfill.

**Interviewer follow-up:** *Half-way through the backfill, the model provider throttles you hard. What do you do?*

**Answer:** Nothing breaks, because v1 is still serving users. The fill job can continue from the Delta table, so we slow down and carry on. I would order the work by traffic: embed the most viewed categories first. Then, if we must test early, the products that customers really see are covered.

**Interviewer follow-up:** *Why keep embeddings in Delta at all? The index already has them.*

**Answer:** Three reasons:

- rebuild a lost or damaged index without paying to embed again,
- compare models offline in Spark,
- history (which model produced the vector behind an answer).

Storage costs little compared with embedding 2.4 million chunks again, and even less compared with 50 million products.

---

### Q51. A regulator asks why the chatbot recommended a product, and a data scientist asks which data trained the ranking model. Design feature and embedding lineage.

> **The idea:** Lineage means you can trace an output back to its inputs. For AI, that includes the model and index versions.

**Short answer:** Lineage (the history of where data came from) must answer four questions: **which source rows, which code version, which model, which index version** produced this output? Unity Catalog records table and column lineage automatically for Spark and SQL, plus models and jobs. Add what it cannot see:

- the **model and version with every embedding**,
- the **document version and source version on every index document**,
- the **IDs and versions of retrieved documents in every answer log**,
- **fixed snapshots** (Delta versions) for every training set.

For steps outside Databricks, send OpenLineage events. Copy out the lineage system tables if you need more than their 395 days.

**Full answer:**

Think of it as a chain of receipts. Each step keeps a receipt that points to the one before:

```mermaid
erDiagram
  SOURCE_TABLE ||--o{ GOLD_DOC_VERSION : "feeds"
  GOLD_DOC_VERSION ||--|| EMBEDDING : "embedded as"
  EMBEDDING }o--|| EMBED_MODEL : "produced by"
  EMBEDDING ||--o{ INDEX_DOC : "indexed as"
  INDEX_DOC }o--|| SEARCH_INDEX : "lives in"
  ANSWER_LOG }o--o{ INDEX_DOC : "retrieved"
  ANSWER_LOG }o--|| PROMPT_VERSION : "used"
  TRAINING_SET }o--|| GOLD_DOC_VERSION : "snapshot of"
  RANKER_MODEL }o--|| TRAINING_SET : "trained on"
  SOURCE_TABLE {
    string table_name
    long delta_version
  }
  EMBEDDING {
    string product_id
    string embed_hash
    string model_version
  }
  ANSWER_LOG {
    string answer_id
    timestamp answered_at
    string doc_ids
  }
  TRAINING_SET {
    string name
    long delta_version
  }
```

**What Unity Catalog gives you for free:** column-level lineage for Spark DataFrame and SQL work across workspaces, plus links to jobs, notebooks, dashboards and models. Lineage for UDFs is at table level only. It is not recorded for RDDs, and it is not kept after renames.

The system tables `system.access.table_lineage` and `system.access.column_lineage` keep the last 395 days.

**What you add:**

- **Embeddings:** `embed_model`, `embed_model_version` and `embed_hash` on each row (Q50).
- **Index documents:** `doc_version`, `source_delta_version`, `embed_model_version` as fields you can read back.
- **Answer logs:** the answer ID, the IDs and versions of the retrieved documents, the prompt version and the model deployment. That is enough to work out later *why* this product was recommended.
- **Training sets:** built from a fixed Delta version (`VERSION AS OF`) and registered with that version, so the data scientist can create them again. Feature tables in Unity Catalog support point-in-time lookups, which stops future data getting into training rows.
- **Outside Databricks:** OpenLineage events from Airflow (the OpenLineage provider) and custom Python steps, stored in a lineage table. Unity Catalog's external lineage API (Public Preview) can register outside assets, but it does not read OpenLineage directly; check its current status.

**What great candidates add:**

- They point out that AI needs **lineage at run time** (which documents fed this answer), not only design lineage (which tables feed which tables). The answer log is the only place it exists.
- They plan how long to keep logs. Answer logs with retrieved IDs are personal data if the chat can be linked to a person, so they follow the Q42 erasure rules.

**Red flags:**

- "Unity Catalog lineage covers it." It cannot see inside the index or the chat.
- Training on "latest" tables with no recorded version.

**Interviewer follow-up:** *A wrong price reached the chatbot last Tuesday. Trace it.*

**Answer:**

1. From the answer log: answer ID, time, the tool call result with the price and its "as of" time, and the row version in the serving store.
2. From the serving store's sync history: which Delta version of `silver.prices` it came from.
3. From Delta history and Unity Catalog lineage: which pipeline run wrote that version, from which bronze batch, with which source log positions.

If the receipts were written, each step is a simple lookup, not an investigation.

**Interviewer follow-up:** *Lineage system tables keep 395 days. The audit window is seven years.*

**Answer:** Copy them every day into `omni.governance.lineage_history`, a Delta table with a long keeping time, and include Delta table history snapshots for gold tables. Seven years of lineage is small compared with the data it describes.

---

## Part D · FinOps and reliability

### Q52. Seema shows you a $60K/month data compute bill that climbed from about $22K in four months. Nobody can say why. Walk me through the forensics.

> **The idea:** You can't cut a cost you can't explain. First link each cost to a job and an owner.

**Short answer:** **Share out the cost before you cut it.** Get usage data at the most detailed level the platform gives you. Examples are Databricks billing system tables, Azure Cost Management exports and the Fabric Capacity Metrics app.

Link every line to a workload and an owner using tags, job IDs and warehouse IDs, and sort by spend. Then find **how** each top item wastes money. At OmniRetail, six lines explained all of it:

- 31 scheduled jobs on all-purpose clusters,
- a Snowflake X-Large warehouse with auto-suspend off for two months,
- full scans because skipping failed,
- Fabric scaled from F64 to F128 after throttling,
- idle development SQL warehouses,
- planned work, which included $6.5K a month of embedding again every night.

Fix in order of money saved for the least risk. Then set **automatic limits** (cluster policies, auto-stop, budgets, statement timeouts, alerts for unusual spend), so the bill stays fixed.

**Full answer:**

The method:

```mermaid
flowchart LR
  A["1 · Allocate<br/>usage by job, warehouse, tag"] --> R["2 · Rank<br/>top 10 lines"]
  R --> D["3 · Diagnose<br/>mechanism per line"]
  D --> F["4 · Fix<br/>biggest saving, least risk"]
  F --> G["5 · Guardrail<br/>policies and alerts"]
  G --> V["6 · Verify<br/>cost per unit next month"]
  V --> A
```

The interviewer often tries to make you skip the first box:

> **Interviewer:** "Finance is nervous. What do you switch off today?"
>
> **Candidate:** "Nothing yet. First I want an owner's name next to each line."
>
> **Interviewer:** "And if a line has no name?"
>
> **Candidate:** "Then I've found the first thing to fix."

**Step 1, allocate.** On Databricks, the billing system table gives usage by SKU, date and workload identifiers (shape only — check the current docs for column names):

```sql
SELECT
  sku_name,
  usage_metadata.job_id        AS job_id,
  usage_metadata.warehouse_id  AS warehouse_id,
  custom_tags['cost_center']   AS cost_center,
  SUM(usage_quantity)          AS dbus_30d
FROM system.billing.usage
WHERE usage_date >= date_sub(current_date(), 30)
GROUP BY ALL
ORDER BY dbus_30d DESC
LIMIT 50;
```

Join to the list-prices system table for an estimate. But take the real money figures from Azure Cost Management, which shows OmniRetail's actual contract. Anything without a tag goes into an "unallocated" group, which Seema reports every week until it is near zero.

**Steps 2 and 3, rank and diagnose.** The illustrative breakdown OmniRetail found:

```mermaid
pie showData
  title Illustrative split of the $60K per month, in $K
  "Snowflake X-Large warehouse, auto-suspend off" : 14
  "Databricks all-purpose clusters running scheduled jobs" : 17
  "Full scans on fact_sales, pruning fails" : 9
  "Fabric scaled F64 to F128 after throttling" : 8
  "Idle dev SQL warehouses, no auto-stop" : 5
  "Planned work, incl. 6.5K nightly re-embedding" : 7
```

| Line | Mechanism | Evidence | Fix |
|---|---|---|---|
| All-purpose clusters running jobs ($17K) | 31 scheduled jobs on interactive compute, which is priced higher than jobs compute, with clusters up between runs | Job runs whose cluster type is all-purpose | Move scheduled work to jobs compute or serverless jobs; cluster policy forbids the pattern |
| Snowflake X-Large never suspending ($14K) | A UK finance analyst resized it for the month-end close and turned auto-suspend off; it ran mostly idle for two months | Warehouse uptime vs query count per hour; no resource monitor | Auto-suspend on, right-size, resource monitor, statement timeouts |
| Full scans ($9K) | Filters wrapped the date column in functions (`date_format`, `TO_CHAR`); 2.1 million small files | Query profiles showing files read vs files pruned | Rewrite predicates, liquid clustering with `CLUSTER BY AUTO` on UC managed tables, predictive optimization for compaction |
| Fabric F64 to F128 ($8K) | Throttling "fixed" by scaling up, never scaled back | Capacity Metrics app: carryforward and throttling events | Back to F64, background loads moved off the dashboard window |
| Idle dev SQL warehouses ($5K) | Auto-stop at the maximum; classic warehouses warm all weekend | Warehouses idle over 2 hours | Auto-stop limits in policy, serverless, statement timeouts (warehouse-level timeouts went GA in November 2026) |
| Planned work ($7K) | Includes $6.5K of nightly re-embedding of 2.4 million chunks | Embedding calls per day | Incremental sync (Q48), about $400 a month |

**Step 4, fix in order.** First, move the jobs to job clusters: low risk, simple and the biggest line. The Snowflake change needs the UK finance team's agreement, because the first query after auto-suspend is slower, which is why the analyst turned it off.

The pruning fixes need testing, because they change how queries run. The full details are in [Chapter 4](#de-spark-internals) and [Chapter 6](#de-warehouse-showdown).

**Step 5, automatic limits.** Cluster policies that require tags and auto-termination and block all-purpose compute for jobs. Budgets with alerts for each cost centre. Alerts for unusual daily spend. A weekly review of the top 10. The FinOps "why" is in [Budgets, anomaly alerts and tagging](#az-cost/h-budgets-anomaly-alerts-and-tagging-making-cost-visible).

**What great candidates add:**

- They report **unit cost**, not only the total: cost per 1,000 orders processed and cost per dashboard refresh. Then business growth does not look like waste.
- They check for **cost that only moved**: turning off a warehouse that forces users onto a bigger one saves nothing.

**Red flags:**

- Starting with "buy reserved capacity". Promising to pay for waste only makes the waste cheaper.
- Optimising Spark configs before knowing which job costs the money.
- Quoting list prices from memory.

**Interviewer follow-up:** *Engineers say the new cluster policies slow them down. What do you do?*

**Answer:** Make the normal way the cheap way. Offer job templates and Declarative Automation Bundles (earlier Databricks Asset Bundles) that already use job compute with the right tags. Then following the rules takes no effort. Offer a quick process for exceptions, with an end date.

If a rule causes real trouble for a good reason, change the rule. Rules that everyone gets around are worse than none.

**Interviewer follow-up:** *Three months later the bill creeps up again. How would you have caught it earlier?*

**Answer:** A daily alert for unusual spend for each cost centre and each top job, and a weekly view of unit cost. A slowly rising bill is usually one new workload or one changed schedule. It shows within days in the per-job view if someone looks every week.

---

### Q53. Vikram wants each domain team to pay for its data platform usage. Design chargeback.

> **The idea:** Teams change behaviour when they see their own cost. Show it first, and charge only when they trust the numbers.

**Short answer:** Start with **showback** (show each team its cost) and move to **chargeback** (make them pay) only when teams trust the numbers.

- Assign **direct costs** from tags, job IDs, warehouses and Fabric workspaces.
- Share out **shared platform costs** (network, catalog, the platform team, spare shared capacity) with a published, simple rule.
- Show **unit costs** that each team can change.

Decide the hard cases at the start. Who pays for a shared gold table? (The producer pays to build it; users pay for their own queries.) How is a shared Fabric capacity split? (By measured capacity-unit use for each workspace.)

**Full answer:**

```mermaid
flowchart LR
  BILL["Azure bill<br/>Databricks, Fabric, storage"] --> DIR["Direct costs<br/>tags, job IDs, workspaces"]
  BILL --> SH["Shared costs<br/>network, platform team, headroom"]
  DIR --> T1["Stores domain"]
  DIR --> T2["E-commerce domain"]
  DIR --> T3["Loyalty and AI"]
  SH --> KEY["Allocation key<br/>share of direct spend"]
  KEY --> T1
  KEY --> T2
  KEY --> T3
  T1 --> UNIT["Unit costs<br/>per 1,000 orders, per refresh"]
  T2 --> UNIT
  T3 --> UNIT
```

**The rules OmniRetail published:**

| Case | Rule |
|---|---|
| Pipeline compute | Charged to the owner in the control table and contract |
| Shared gold tables | Producer pays to build and store; each consumer pays for its own queries |
| SQL warehouses | One per domain where volume justifies it; shared warehouses split by query time |
| Fabric capacity | Split by measured CU consumption per workspace from the Capacity Metrics app |
| Platform team and network | Allocated by share of direct spend, shown as a separate line |
| Untagged spend | Shown as the platform lead's line until fixed, which gets it fixed |

**Fabric capacities are the hard part.** You pay for a shared F SKU whether you use it or not. Smoothing spreads a job's use over up to 24 hours, so a team's "usage" at 10:00 may come from a job at 02:00.

Split by use over the whole month, and charge the unused part as shared. If one domain uses most of it, give it its own capacity. That also keeps throttling separate.

**Why showback first.** In the first two months some numbers will be wrong. Charging real money on wrong numbers starts the "chargeback wars". The EA track covers this pattern in [showback vs chargeback](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars), and the unit cost argument in [unit economics](#ea-finops/h-unit-economics-the-number-that-ends-arguments).

**What great candidates add:**

- They make cost something teams **can act on**: each team's report shows its top 5 jobs and one suggested fix, not only a total.
- They avoid rewards for bad behaviour: if users pay for every query, they will copy tables to save money. Price shared gold so that reuse is cheaper than copying.

**Red flags:**

- Chargeback in month one with 30% unallocated spend.
- Allocating everything by headcount, which tells nobody what to change.

**Interviewer follow-up:** *Teams start gaming tags. How do you stop it?*

**Answer:** Require tags when things are created, through policy (Azure Policy for resources, cluster and warehouse policies on Databricks). Take ownership from the control table and the job's owner, not from a free-text tag. Check the biggest lines every month. Make the honest way the easy way.

**Interviewer follow-up:** *The AI team says their embedding costs belong to the platform. Who's right?*

**Answer:** The cost goes with the decision. The AI team decides what to embed and how often, so it owns the embedding cost. The platform owns how efficient the shared pipeline is. Showing both lines separately turns an argument into a design review.

---

### Q54. Design a data SLO programme for OmniRetail. Where do you start, and what do you measure?

> **The idea:** An SLO is a target that users can feel, such as data being ready on time. Start with a few important data products.

**Short answer:** SLOs (service targets) for data measure what **users of the data** experience:

- **freshness** (is it ready when they need it),
- **completeness** (is all of it there),
- **correctness** (does it pass the checks that matter),
- **availability** (can they query it).

Start with the **few data products that matter most** (`gold.fact_sales` for the 7:00 AM dashboard, the product search index, the loyalty points balance). Agree targets with their users and measure from the user side. Give each one an error budget (the allowed amount of failure), and decide early what happens when it is used up.

Write targets in the data contract, so they have versions and owners.

**Full answer:**

```mermaid
flowchart TB
  P["Data product<br/>gold.fact_sales"] --> I1["SLI freshness<br/>ready time each day"]
  P --> I2["SLI completeness<br/>rows vs source totals"]
  P --> I3["SLI correctness<br/>blocking checks pass"]
  I1 --> O["SLO<br/>checked by 06:30 on 99% of days"]
  I2 --> O
  I3 --> O
  O --> EB["Error budget<br/>about one late morning a quarter"]
  EB --> POL["Policy when spent<br/>freeze changes, fix reliability"]
  EB --> AL["Burn alert<br/>page owner"]
```

The first three products:

| Data product | Consumer | SLIs | Target (agreed, illustrative) |
|---|---|---|---|
| `gold.fact_sales` | Anita's 7:00 AM executive dashboard | Ready time; drift vs source control totals; blocking checks | Checked by 06:30 on 99% of days, with zero drift |
| `products-v2` index | Nikhil's chatbot | End-to-end searchable lag from the canary (Q49) | 99% of price and stock changes within 5 minutes; description edits within 60 minutes |
| Loyalty points balance | App and stores | Balance lag after a purchase | 99% within 5 minutes |

**Measure from the user side.** Freshness means the table was **ready for users**, shown by a ready flag that the pipeline writes after its checks pass. It is not the time the job started. For example, "the job is green" is good news for Nisha's team. Anita needs a different sentence: "Sunday is complete, and it was checked at 06:20." Completeness compares with control totals from the source (Q40).

Correctness counts only **blocking** checks. All of these feed one `ops.slo_events` table. They are Lakeflow pipeline expectations (`expect_or_fail`) and Fabric materialized lake view constraints (`ON MISMATCH FAIL`). They are also dbt tests and Databricks data quality monitoring (finds unusual freshness and completeness).

**Alert on deadlines, not failures.** Airflow 3 replaced SLAs with Deadline Alerts. Lakeflow Jobs and ADF have their own alerts for long runs. The alert that matters is "fact_sales will not be checked by 06:30", sent early enough to act. It is not "a task failed", because a retry may succeed.

**Error budget rule.** If a product uses up its budget in a quarter, new feature work on its pipeline stops until the reliability fixes are done. Vikram signs this rule, because it is a choice between features and reliability that only the business can make.

The wider SLO method is covered in the [Observability and SRE track](#sre-story).

**What great candidates add:**

- They write SLOs **in the contract** (ODCS has fields for service levels), so senders and users agree in writing.
- They keep the number of SLOs small. Ten honest SLOs are better than 500 table alerts that nobody reads.

**Red flags:**

- "Every table gets an SLO." Too many alerts by week two, and people stop reading them.
- Measuring job success instead of data readiness.
- Targets set by the platform team alone.

**Interviewer follow-up:** *The budget for `fact_sales` is spent in February. Sales wants a new metric next week. What happens?*

**Answer:** The rule says reliability first, and Vikram agreed it early. So the new metric waits, unless he makes an exception. In practice, I would show why the days were late and the plan to fix it. I would estimate when the budget recovers. I would also offer the metric as a separate table with no SLO, if it does not touch the critical path.

**Interviewer follow-up:** *Why 99% and not 99.9%?*

**Answer:** Because the user said one late morning a quarter is acceptable if they are told before 07:00. 99.9% would need a second region and on-call staff, which costs more than the late mornings. The target should be the cheapest one the user is happy with.

---

### Q55. Run the postmortem for the original 6:00 AM incident: the nightly job crashed, an on-call retry duplicated a day of sales, and the executives saw Sunday at twice its real value.

> **The idea:** A blameless postmortem asks what let the mistake happen. The goal is to fix the system, not find a guilty person.

**Short answer:** Run it **without blame**: the system allowed it, so you fix the system. Build the timeline from logs. State the impact in business terms. Find the **things that contributed**, not one guilty person. At OmniRetail they were:

- an `INSERT` load that was not safe to repeat,
- no ready check between the load and the dashboard,
- a failure email that nobody acted on,
- no freshness or "as of" note on the dashboard,
- a runbook (instructions for fixing) that said "rerun from step 1".

Give each action an owner and a date. The actions are loads safe to repeat, a ready flag that the dashboard checks and an urgent page when a deadline is at risk. Also a freshness banner on the dashboard and a new runbook. Then follow up until every action is done.

**Full answer:**

The night, rebuilt from SQL Agent history, logs and the dashboard's refresh log:

```mermaid
gantt
  title The 6:00 AM incident, reconstructed
  dateFormat HH:mm
  axisFormat %H:%M
  section Nightly chain
  Cron exports orders to CSV        :done, e1, 01:00, 01:30
  Store sales files copied by cron  :done, o1, 01:30, 02:00
  NightlySalesRollup procedure      :active, i1, 02:00, 05:52
  Out of tempdb space, job fails    :crit, s1, 05:52, 06:00
  section Response
  Failure email, no one acts        :r1, 06:00, 06:40
  Rerun from step 1, 75 minutes     :crit, r2, 06:40, 07:55
  section Business impact
  Dashboard has no Sunday           :d0, 07:00, 07:55
  Sunday shows 8.2M, real 4.1M      :crit, d1, 07:55, 08:30
  Screenshots reach the CEO and CFO :d2, 08:30, 09:00
```

Why the rerun doubled the day:

```mermaid
sequenceDiagram
  autonumber
  participant J as NightlySalesRollup
  participant F as rpt.DailySales
  participant D as Executive dashboard
  J->>F: INSERT Sunday store sales, committed
  J--xJ: out of tempdb space on the next step, fails at 06:00
  Note over J,F: All of Sunday already in the table
  J->>F: 06:40 operator reruns from step 1, INSERT all of Sunday again
  F-->>D: 07:55 dashboard shows 8.2M dollars, the real figure is 4.1M
  D-->>D: no freshness or completeness indicator shown
```

**Impact**, in business terms:

- The executive dashboard had no Sunday until 07:55.
- Then it showed Sunday as $8.2M instead of $4.1M, until finance confirmed the real number by lunch.
- By 08:30 screenshots had reached two Slack channels and the CEO.
- One decision (a promotion budget) was delayed by a day.
- No outside reporting was affected.

**Contributing factors** (each is about the system, not a person):

| Factor | Why it mattered |
|---|---|
| Loads used plain `INSERT` with no delete-then-insert or MERGE | Any retry duplicates |
| The procedure ran out of tempdb space on promotion volume | Sunday was the first day of a promotion, and nothing sized or tested the job for it |
| No readiness gate | The dashboard refreshed on a timer, whatever state the data was in |
| Alert by email to a shared mailbox | Nobody acted on it for 40 minutes |
| A runbook that said "rerun from step 1" | The operator did exactly what it said; the procedure had been split in two to limit log growth, so a rerun was no longer safe |
| No freshness indicator | Viewers couldn't tell the numbers were suspect |

Expect a push at this point:

> **Interviewer:** "Fine. But who made the mistake?"
>
> **Candidate:** "The runbook said 'rerun from step 1', and the operator did that. I'd change the runbook, not the operator."

Rahul wrote these jobs six years earlier. They ran reliably for a long time when the business was smaller. In the review he knew the most about how they worked, and he shared ownership of half the actions. That is what "without blame" looks like in practice.

**Actions:**

| Action | Owner | Due |
|---|---|---|
| Idempotent loads: `replaceWhere` by business date or MERGE on keys | Nisha | Week 2 |
| Readiness flag written after checks; dashboard refresh triggered by it | Anita and Nisha | Week 3 |
| Page on deadline risk at 06:15, not email on failure | Nisha | Week 1 |
| "Data as of" and completeness banner on the dashboard | Anita | Week 2 |
| Land raw files in bronze first, so a rerun never needs the source or tempdb again | Rahul and you | Week 2 |
| Rewrite the rerun runbook, linked from the page | Rahul | Week 1 |

The rewrite that is safe to repeat, in Spark SQL:

```sql
INSERT INTO omni.gold.fact_sales
REPLACE WHERE sale_date = DATE'2026-11-29'
SELECT * FROM omni.silver.sales_for_gold WHERE sale_date = DATE'2026-11-29';
```

Run it once or five times; the day's result is the same.

**What great candidates add:**

- They separate actions that **find** the problem, **reduce the damage** and **prevent** it. They fix finding first, because it is cheapest.
- They agree with Anita **early** what the dashboard does when data is not ready: show yesterday's figures with a clear "not yet updated" banner, not partial figures.

**Red flags:**

- "Human error" as the root cause.
- Actions with no owner or date, or a postmortem nobody looks at again.
- Adding more retries to a job that is not safe to repeat.

**Interviewer follow-up:** *Would you rather the dashboard be late or wrong?*

**Answer:** Late and clearly labelled, every time, for executive numbers. A late dashboard costs an hour. A wrong one costs trust, which takes months to rebuild. But Anita owns the product, so it is her decision. The right step is to agree it before the next incident, not during it.

**Interviewer follow-up:** *How do you know the actions worked?*

**Answer:** The SLO from Q54 measures it. It shows how often data is checked by 06:30, and that there is no difference in totals. Also run a practice day (game day). In a test environment, stop the job in the middle of loading. Let the on-call person follow the runbook. Confirm the result is correct and the dashboard shows the right banner.

---

### Q56. Stores in the UK lose connectivity for up to three days and then upload their sales. E-commerce events arrive minutes late. Design OmniRetail's pipelines for late data.

> **The idea:** Some data arrives after you've already counted. Decide how long you'll wait, and what happens to anything later.

**Short answer:**

1. Decide **how late is late** for each data product.
2. Keep **event time** (when it happened) and **processing time** (when you handle it) apart everywhere.
3. Never drop late records silently.

In streaming, use **watermarks** set to how long you will wait, and send anything later to a **late-arrivals table**. In batch, calculate a **restatement window** (for example the last 7 days) again on every run, safe to repeat.

Then a shop that uploads three days late fixes its days automatically. Mark how **complete** each period is (which shops have reported). Show numbers as **provisional** (not final) until a period is closed.

After that, late data becomes an **adjustment** in the current period. For dimensions, use **inferred members** (placeholder rows), so a sale for an unknown customer or product still loads.

**Full answer:**

```mermaid
flowchart TB
  EV["Event arrives<br/>event time vs now"] --> W{"Within the<br/>watermark?"}
  W -->|"yes"| ST["Streaming aggregate<br/>intraday views"]
  W -->|"no"| LT["late_arrivals table<br/>never dropped"]
  LT --> RW["Batch restatement<br/>last 7 days, replaceWhere"]
  ST --> RW
  RW --> CL{"Period closed<br/>by finance?"}
  CL -->|"no"| PV["Provisional figures<br/>with completeness"]
  CL -->|"yes"| ADJ["Adjustment rows<br/>in current period"]
```

**Streaming side.** For the online-shop click data that feeds dashboards during the day:

```python
from pyspark.sql import functions as F

orders = (spark.readStream.table("omni.silver.ecom_orders_stream")
    .withWatermark("event_time", "30 minutes")
    .dropDuplicatesWithinWatermark(["order_id"]))

per_15m = (orders.groupBy(F.window("event_time", "15 minutes"), "channel")
                 .agg(F.sum("amount").alias("revenue")))
```

Records within the 30-minute limit are always processed. Later ones may be dropped by the total. That is why the raw stream is also loaded into silver unfiltered, so the batch layer can catch up. With several input streams, the shared watermark follows the slowest by default, which is what you want for correct results.

**Batch side.** The daily gold build calculates the last 7 business days again on every run, with `REPLACE WHERE sale_date >= current_date() - 7`. A shop that comes back online on day 3 uploads its sales, and the next run corrects those days.

That window is a **promise**: Anita's dashboard labels the last 7 days "provisional".

It works on top of [Chapter 5](#de-delta-streaming)'s hourly recalculation of the last 48 hours for the store-pulse stream, which covers outages of a few hours. The daily 7-day window covers outages of up to three days.

**Completeness.** A small table, `ops.store_reporting_status`, records for each shop and day whether sales have arrived and been closed. The dashboard shows "176 of 182 UK stores reported" for recent days. That one number stops most "why did yesterday's revenue change?" questions.

```mermaid
sequenceDiagram
  autonumber
  participant POS as Store 214 tills
  participant ING as Ingestion
  participant G as gold.fact_sales
  participant D as Dashboard
  Note over POS: offline Monday to Wednesday
  D->>G: Tuesday shows 181 of 182 UK stores, provisional
  POS->>ING: Thursday uploads Monday to Wednesday sales
  ING->>G: Thursday run restates last 7 days
  G-->>D: Monday to Wednesday now complete, 182 of 182
```

**After closing.** Once finance closes November, November's numbers do not change. A shop that uploads November sales in December creates **adjustment rows** dated in December, with a note of the original date. Accounting already works this way, and closed reports can still be produced exactly.

**Late-arriving dimensions.** A sale arrives for a loyalty member who is not yet in `silver.dim_customer`. Add an **inferred member** (the key, with placeholder details marked as inferred) and load the sale against it. When the real record arrives, the SCD2 process overwrites the placeholder, as a Type 1 correction on that row, not a new history row.

This is the Kimball method. It avoids lost sales and keys that point to nothing. (Chapter 1's first gold build used a simpler "unknown member", `customer_sk = -1`, and set the key again at the next recalculation; inferred members remove that step.)

**What great candidates add:**

- They state the **cost** of the restatement window: calculating 7 days again every day costs compute. So choose the size from how late data really arrives, not a guess.
- They separate **CDC lateness** (solved by log positions, Q40) from **event-time lateness** (solved by windows and recalculation).

**Red flags:**

- Using processing time for business metrics.
- A watermark of three days on a streaming aggregation, which holds three days of state in memory.
- Silently dropping late records.

**Interviewer follow-up:** *What happens if you set the watermark too small or too large?*

**Answer:** Too small: more events are late, so numbers during the day are too low until the batch corrects them. Too large: stored state grows, memory and checkpoints get bigger, and results come out later.

For streaming, I would set it so that most late events are inside it (a high percentile), and let the batch handle the rest.

**Interviewer follow-up:** *A store comes back after two weeks offline. Your restatement window is 7 days.*

**Answer:** The records still go into silver and the late-arrivals table, so nothing is lost. The completeness table shows a gap being filled outside the window. This starts a targeted backfill job for only that shop's days. If any of those days are in a closed period, they become adjustments.

---

## Rapid-fire round

A short answer opens the door, and the follow-up comes through it. For example, after "tier them" expect "into which tiers, and who agrees?"

| Question | One-line answer |
|---|---|
| CDC on 500 tables? | Tier them: log CDC for the hot few, managed CDC for most, watermarks for the rest, retire the unread. |
| What orders CDC events? | The source log position (LSN), never `updated_at` or ingestion time. |
| Exactly-once into Delta? | Event identity, version-guarded MERGE with tombstones, checkpoint plus Delta log, then reconcile. |
| Why tombstones in silver? | A hard delete lets an old replayed update resurrect the row. |
| SQL Server CDC and a new column? | Not captured until a second capture instance is created and switched to. |
| Dollars to cents? | Semantic drift: only contracts and value checks catch it. |
| Erasure in Delta? | DELETE, then `REORG ... APPLY (PURGE)`, then VACUUM after retention. |
| Audit vs erasure? | Pseudonymise: keep facts by surrogate key, erase the identity map. |
| Databricks, Snowflake or Fabric? | By workload, skills, governance and exit cost; avoid three platforms. |
| UniForm with deletion vectors? | Needs IcebergCompatV3 (DBR 18 LTS+); V2 can't use them. |
| Synapse status? | Not retired, frozen at Spark 3.5; Spark 3.4 support ended 2026-03-31. |
| ADF status? | Supported; Fabric Data Factory recommended for new work. |
| Airflow 2? | End of life 2026-04-22; Airflow 3.4 is current; SLAs became Deadline Alerts. |
| Purview governance? | Retiring, end of support 2027-11-12; security and compliance stay. |
| Lineage system table retention? | Rolling 395 days; export for longer audits. |
| Vector sync trigger? | Change Data Feed plus a hash of the embedding text. |
| Price in the vector index? | Only as filterable fields merged within 5 minutes; never as the quoted value, which comes from a live tool. |
| New embedding model? | Blue-green index, dual-write, golden-set evaluation, switch query and index together. |
| First FinOps step? | Allocate before optimising. |
| Showback or chargeback first? | Showback, until allocation is trusted. |
| Data SLO measures? | Freshness, completeness, correctness, availability, from the consumer side. |
| Postmortem root cause "human error"? | Never; find the system properties that allowed it. |
| Late store data? | Restatement window, completeness table, adjustments after close. |

## Questions to ask your interviewer

At principal level, the questions you ask are also judged:

- "Which data products would the CEO notice first if they were wrong, and who owns each one today?"
- "What does the data platform cost per month, and who can explain the top three lines?"
- "What's the plan for the Purview governance retirement, and who's deciding it?"
- "How do producers find out when they break a downstream consumer?"
- "When the AI assistant gives a wrong answer, how do you trace it back to the data?"
- "What was the last data incident the executives heard about, and what changed afterwards?"

## Where to go next

| Day | Study | Practise |
|---|---|---|
| 1 | [The OmniRetail Data story](#de-story) and the [cheat sheet](#de-cheatsheet) | Draw the target platform from memory |
| 2 | [Chapter 1, ELT and medallion](#de-elt-medallion) and [Chapter 2, ingestion and CDC](#de-oltp-ingestion) | Q39 and Q40 out loud |
| 3 | [Chapter 3, ADF and orchestrators](#de-adf-orchestration) | Q46, including the Airflow 3 changes |
| 4 | [Chapter 4, Spark internals](#de-spark-internals) and [Chapter 5, Delta and streaming](#de-delta-streaming) | Q41, Q42 and Q56 |
| 5 | [Chapter 6, warehouse showdown](#de-warehouse-showdown) | Q43, Q44 and Q45 |
| 6 | [Chapter 7, vector pipelines](#de-vector-pipelines) | Q48, Q49, Q50 and Q51 |
| 7 | [Chapter 8, quality, governance and FinOps](#de-quality-governance) | Q47, Q52, Q53 and Q54 |
| 8 | [Tier 1](#de-interview-tier1) and [Tier 2](#de-interview-tier2) | Rapid-fire, one minute per answer |
| 9 | This page | Q55 as a full mock postmortem with a friend playing Vikram |

Related tracks: see the Databases track for [CDC and migrations](#db-cloud-migrations) and the Messaging track for [delivery semantics](#messaging-delivery). See Enterprise Architecture for [data governance](#ea-data-ai) and [FinOps](#ea-finops). See Security for [managed identity](#sec-managed-identity). Every pipeline in this page should use it instead of secrets.

## Summary

- Group tables by need, then give each group the right copy method.
- Exactly-once delivery doesn't exist across systems. Aim for exactly-once effect.
- Schema checks can't see a change in meaning, so check the values too.
- Personal data erasure is a process that leaves proof.
- Share out the cost to owners before you try to cut it.
- Never drop late data without saying so.

## Sources

- Debezium releases and documentation (3.7): https://debezium.io/releases/ and https://debezium.io/documentation/reference/stable/connectors/postgresql.html
- Debezium Server: https://debezium.io/documentation/reference/stable/operations/debezium-server.html
- Microsoft Learn, Event Hubs for Apache Kafka: https://learn.microsoft.com/en-us/azure/event-hubs/azure-event-hubs-apache-kafka-overview
- Databricks, Structured Streaming with Delta Lake (idempotent writes): https://docs.databricks.com/aws/en/structured-streaming/delta-lake
- Databricks, watermarks: https://docs.databricks.com/aws/en/structured-streaming/watermarks
- Microsoft Learn, Lakeflow Spark Declarative Pipelines: https://learn.microsoft.com/en-us/azure/databricks/ldp/
- Databricks, pipeline expectations: https://docs.databricks.com/aws/en/ldp/expectations
- Microsoft Learn, Auto Loader: https://learn.microsoft.com/en-us/azure/databricks/ingestion/cloud-object-storage/auto-loader/
- Microsoft Learn, deletion vectors and VACUUM: https://learn.microsoft.com/en-us/azure/databricks/tables/features/deletion-vectors and https://learn.microsoft.com/en-us/azure/databricks/tables/operations/vacuum
- Microsoft Learn, liquid clustering: https://learn.microsoft.com/en-us/azure/databricks/tables/clustering
- Microsoft Learn, predictive optimization: https://learn.microsoft.com/en-us/azure/databricks/optimizations/predictive-optimization
- Microsoft Learn, UniForm Iceberg reads and Iceberg v3: https://learn.microsoft.com/en-us/azure/databricks/delta/iceberg-reads and https://learn.microsoft.com/en-us/azure/databricks/iceberg/iceberg-v3
- Microsoft Learn, Unity Catalog lineage: https://learn.microsoft.com/en-us/azure/databricks/data-governance/unity-catalog/data-lineage
- Microsoft Learn, Unity Catalog ABAC: https://learn.microsoft.com/en-us/azure/databricks/data-governance/unity-catalog/abac/
- Microsoft Learn, Databricks release notes, April and May 2026: https://learn.microsoft.com/en-us/azure/databricks/release-notes/product/2026/april and https://learn.microsoft.com/en-us/azure/databricks/release-notes/product/2026/may
- Microsoft Learn, Lakebase: https://learn.microsoft.com/en-us/azure/databricks/oltp/projects/
- Microsoft Learn, data quality monitoring: https://learn.microsoft.com/en-us/azure/databricks/data-governance/unity-catalog/data-quality-monitoring/
- Delta Lake releases (4.0 to 4.5.0): https://github.com/delta-io/delta/releases
- Apache Iceberg table spec: https://iceberg.apache.org/spec/
- Apache Spark 4.3.0 release notes: https://spark.apache.org/releases/spark-release-4-3-0.html
- Microsoft Learn, Fabric mirroring: https://learn.microsoft.com/en-us/fabric/mirroring/overview
- Microsoft Learn, Fabric throttling and smoothing: https://learn.microsoft.com/en-us/fabric/enterprise/throttling
- Microsoft Learn, Fabric Data Factory vs Azure Data Factory: https://learn.microsoft.com/en-us/fabric/data-factory/compare-fabric-data-factory-and-azure-data-factory
- Microsoft Learn, Fabric Copy job: https://learn.microsoft.com/en-us/fabric/data-factory/what-is-copy-job
- Microsoft Learn, Apache Airflow job in Fabric: https://learn.microsoft.com/en-us/fabric/data-factory/apache-airflow-jobs-concepts
- Microsoft Learn, Synapse Spark runtime support: https://learn.microsoft.com/en-us/azure/synapse-analytics/spark/apache-spark-version-support
- Microsoft Learn, Migration Assistant for Fabric Data Warehouse: https://learn.microsoft.com/en-us/fabric/data-warehouse/migration-assistant
- Microsoft, Purview data governance retirement announcement: https://learn.microsoft.com/en-us/partner-center/announcements/2026-november
- Microsoft Learn, OneLake catalog govern: https://learn.microsoft.com/en-us/fabric/governance/onelake-catalog-govern
- Apache Airflow, upgrading to Airflow 3 and supported versions: https://airflow.apache.org/docs/apache-airflow/stable/installation/upgrading_to_airflow3.html and https://airflow.apache.org/docs/apache-airflow/stable/installation/supported-versions.html
- Snowflake, Iceberg v3 GA and Horizon Iceberg REST GA: https://docs.snowflake.com/en/release-notes/2026/other/2026-05-07-iceberg-v3-ga and https://docs.snowflake.com/en/release-notes/2026/other/2026-10-29-externally-managed-iceberg-tables-horizon-irc-ga
- Microsoft Learn, Azure AI Search limits and vector indexes: https://learn.microsoft.com/en-us/azure/search/search-limits-quotas-capacity and https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-create-index
- Microsoft Learn, Azure OpenAI embedding models: https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure
- Bitol, Open Data Contract Standard: https://github.com/bitol-io/open-data-contract-standard/releases
- OpenLineage documentation: https://openlineage.io/docs/
- Kimball Group, dimensional modelling techniques (late-arriving dimensions, SCD types): https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/
- Google, *Site Reliability Engineering*, chapter on service level objectives: https://sre.google/sre-book/service-level-objectives/
- UK Information Commissioner's Office, guidance on the right to erasure: https://ico.org.uk/
