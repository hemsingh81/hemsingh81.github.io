---
title: Interview bank · Tier 3, CDC, platform trade-offs, vector sync and data FinOps
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: Eighteen principal-level data platform scenarios, from a 500-table CDC platform, exactly-once into Delta and GDPR erasure to the Databricks vs Snowflake vs Fabric call, life after Synapse, ADF and Purview, incremental vector sync, the $60K burn and the 6:00 AM postmortem, each answered with OmniRetail diagrams, red flags and hard follow-ups.
---

## In short

Tier 1 checked that you know what ELT, a medallion layer and an SCD2 dimension are. Tier 2 checked that you can make ADF metadata-driven, fix a skewed Spark join and pick a warehouse. Tier 3 checks whether **you can be trusted with a company's whole data platform**: its change streams, its vendor bets, the data its AI reads, its bill and its worst morning.

These 18 questions (Q39 to Q56) are the ones a principal data platform architect, a staff data engineer or a head of data engineering gets in a final round, often with the Chief Data Officer or a finance partner in the room. They're scenario questions. There's no single right answer, but there are clearly better and worse ones. The difference is almost always **judgement**: which tables deserve real-time CDC and which don't, which platform you would *not* add, what you measure before you cut, and how you'd know you were wrong.

Every answer uses **OmniRetail Data**, the data team from this track. OmniRetail is a US and UK omnichannel retailer with stores, e-commerce, a loyalty programme and a customer-service chatbot. Its sources are Azure SQL Database (orders and inventory), Azure Database for PostgreSQL flexible server (loyalty), an on-premises SQL Server ERP in a distribution centre, and a handful of SaaS feeds. You've lived through its crises in the chapters: the 6:00 AM crash, the locking `SELECT *`, 500 hard-coded pipelines, the 45-minute skewed task, the corrupt Parquet folder, the **$60K/month** compute bill, the chatbot that quotes yesterday's prices, and the `price` column that silently changed from dollars to cents.

The questions are grouped into four parts:

- **Part A**, change data capture at scale (Q39 to Q42)
- **Part B**, platform trade-offs and migrations (Q43 to Q47)
- **Part C**, data pipelines for AI (Q48 to Q51)
- **Part D**, FinOps and reliability (Q52 to Q56)

## How principal-level data platform answers differ

A senior data engineer knows how to build the pipeline. A principal knows **which pipelines the business actually needs, at what freshness, at what cost, with what guarantees, and who owns them when they break**. Bharat Ketkar, OmniRetail's Chief Data Officer, puts it like this when he interviews architects:

> **Bharat:** "I don't need someone who can recite the Spark config reference. I need someone who can tell the board why our numbers are right, what they cost, and what we're deliberately *not* building this year."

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

> **Aha!** Step 2 is where principals separate themselves. A senior hears "500 tables" and designs one pipeline 500 times. A principal hears "500 tables" and asks which 30 the business would notice if they were an hour late. The answer to the other 470 is usually "something boring and managed".

### How these answers are scored

Interviewers at this level usually look for four things:

1. **Mechanism, not marketing:** when you say "exactly-once" or "incremental", can you say which key, which version column, which log, which checkpoint makes it true?
2. **Depth on demand:** when the interviewer pushes on one component, can you go down to the LSN, the replication slot, the Delta commit, the capacity unit?
3. **Pragmatism:** did you sequence the work so the biggest risk or cost falls first, and did you avoid gold-plating?
4. **Communication:** could both Bharat and a new graduate engineer follow you?

Each question below has a **Short answer**, a **Full answer** with OmniRetail diagrams, **What great candidates add**, **Red flags**, and two or three **Interviewer follow-ups** with answers.

> **Interview tip:** Facts in this space changed a lot in 2025 and 2026. DLT is now Lakeflow Spark Declarative Pipelines, Delta Sharing is now OpenSharing, Airflow 2 is end of life, and Purview's data governance features are retiring. Using the current names, and saying "check the current docs" where something is still moving, signals that you actually run these platforms.

---

## Part A · Change data capture at scale

### Q39. OmniRetail has 500 source tables across Azure SQL, PostgreSQL and an on-premises SQL Server ERP. Design the end-to-end CDC platform that lands them in the lakehouse.

**Short answer:** Don't build one mechanism 500 times. **Tier the tables** by freshness need, change volume and delete behaviour, then run three lanes from one control table (`etl.ingestion_control`). The **hot lane** (a few dozen tables such as orders, order lines, inventory and prices) uses log-based CDC, Debezium into Azure Event Hubs and Lakeflow pipelines into Delta, for minutes of latency. The **managed lane** (most tables) uses Fabric mirroring, Lakeflow Connect or a Fabric Copy job in CDC mode. The **query lane** (tables where CDC can't be enabled, append-only logs, SaaS) uses watermarks. Every lane lands raw change events in bronze and applies them to silver with a **key, a source log position and a delete flag**, so replays are harmless. The DBA owns the source-side budget: log growth, replication slots and capture jobs are monitored like production services.

**Full answer:**

Start where Umesh Bendre, the DBA, starts: what will this do to my production databases? In [Chapter 2](#de-oltp-ingestion) the hourly `SELECT * FROM Orders` locked production and still missed deleted rows. Log-based CDC fixes both, because it reads the transaction log instead of the tables, and the log records deletes. But CDC isn't free. SQL Server CDC writes every change a second time into change tables, and PostgreSQL logical replication holds WAL on disk until the consumer confirms it. A stalled consumer on PostgreSQL can fill the disk. Why that happens is covered in depth in the Databases track, in [the xmin horizon section](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) and [the CDC step of a migration](#db-cloud-migrations/h-step-4-change-capture-and-replication).

So the first deliverable isn't a pipeline. [Chapter 2](#de-oltp-ingestion) started from the pattern each table can support today (140 watermark, 120 Change Tracking, 90 CDC, 85 full, 40 logical replication, 25 files and SaaS). A principal adds the business's freshness need on top, as a **tiering of the 500 rows in `etl.ingestion_control`**:

| Tier | Example tables | Freshness need | Lane | Illustrative count |
|---|---|---|---|---|
| **Hot** | `Orders`, `OrderLines`, `Inventory`, `Prices`, loyalty `points_ledger` | Minutes; feeds the chatbot and intraday stock | Debezium to Event Hubs to Lakeflow pipelines | 30–40 |
| **Warm** | Customers, stores, promotions, ERP shipments | Hourly is fine | Managed CDC: Fabric mirroring, Lakeflow Connect or Copy job CDC | \~300 |
| **Cold or reference** | Country codes, store hierarchy, ERP lookups | Daily | Watermark or full reload | \~120 |
| **Retire** | Tables nobody has read in a year | None | Stop ingesting | \~40 |

> **Aha!** The "retire" row is the cheapest CDC you'll ever build. On every real estate inventory, a chunk of the ingested tables have no downstream readers. Unity Catalog lineage and query history tell you which ones.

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

- **Azure SQL Database.** Enable CDC per table (`sys.sp_cdc_enable_table`). For warm tables where you only need "which keys changed", **Change Tracking** is lighter: it records keys, not column values. Fabric mirroring of Azure SQL Database is GA and is the lowest-effort option for the warm tier.
- **PostgreSQL flexible server.** `wal_level = logical`, the built-in `pgoutput` plugin, and `plugin.name=pgoutput` set explicitly in Debezium (don't rely on the default). Configure a Debezium **heartbeat** so the slot's position advances even when the captured tables are quiet.
- **On-premises ERP.** Debezium runs on a VM *inside* the distribution centre and pushes outbound to Event Hubs over a private path (see [private endpoints and DNS](#az-private-endpoints-dns)), so there's no inbound firewall hole. Debezium 3.7 is tested against SQL Server 2017, 2019 and 2022; check the ERP's version first.

**Transport.** Event Hubs exposes a Kafka endpoint on Standard, Premium and Dedicated (not Basic), so Kafka Connect writes to it unchanged. One topic per table, partitioned by **primary key** so each order's changes stay in order. Delivery is at-least-once; Q40 deals with that. Size partitions for peak, because the count is hard to change later ([the Messaging track explains why](#messaging-kafka/h-partition-count-the-number-you-can-t-take-back)).

**Bronze** stores the **raw Debezium envelope** (`before`, `after`, `op`, log position, `ts_ms`) append-only, one table per source table, generated by a metadata-driven Lakeflow pipeline (formerly Delta Live Tables) that loops over the control table. When silver goes wrong, you replay from bronze, not from the source.

**Silver** applies changes keyed on the primary key and **sequenced by the source log position**, not a timestamp, using the Lakeflow AUTO CDC flow (the successor to `APPLY CHANGES`). Most tables are SCD Type 1; `silver.dim_customer` is SCD Type 2.

**The snapshot handover.** Every CDC table starts with an initial snapshot, then streams. Debezium records the log position at snapshot start and streams from there, so overlap is possible and gaps are not; silver's version guard (Q40) makes the overlap harmless. For the biggest tables, Debezium's **incremental snapshots** interleave snapshot chunks with live streaming.

Each table moves through a lifecycle that the control table records:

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

**Observability.** Per table: **end-to-end lag** (source commit to silver commit), **source backlog** (change-table size, slot lag in bytes) and daily **reconciliation drift**. SQL Server's CDC cleanup job deletes change rows after a retention period (about three days by default; check yours), so "consumer lag vs source retention" is the alert that matters most: miss it and you re-snapshot.

**What great candidates add:**

- They put the DBA's concerns first and give Umesh **numbers to watch**: log growth per hour, slot lag in bytes, capture job latency, and a kill switch (drop the slot) with a documented re-snapshot procedure.
- They make the control table the product: lane, keys, sequence column, SLA, owner, contract link, PII flag. Onboarding table 501 is a pull request, not a project.
- They notice that the managed options keep moving. Lakeflow Connect's query-based database connectors went GA in May 2026 and a PostgreSQL CDC pipeline went to Beta in November 2026; Fabric Copy job CDC went GA in September 2026. Re-evaluate the "build" lane every six months.

**Red flags:**

- "Turn on CDC for all 500 tables and stream everything." That buys 500 times the operational cost for 40 tables' worth of value.
- Ordering changes by `updated_at` or by ingestion time. Clocks skew, transactions commit out of timestamp order, and two updates in the same millisecond tie.
- No plan for the initial snapshot, the snapshot-to-stream handover, or the re-snapshot after a log is truncated.
- Not knowing that an idle PostgreSQL replication slot can fill the server's disk.

**Interviewer follow-up:** *Umesh says CDC will slow down order processing. How do you answer him?*

**Answer:** With a rehearsal, not an opinion. On a production-sized copy, run the peak order load with CDC on and off and measure transaction latency, log write rate and storage growth. SQL Server CDC does add writes; Change Tracking is lighter where we only need keys. On PostgreSQL the cost is mostly WAL retention. Then agree a rule: if slot lag passes a threshold Umesh sets, the platform drops the slot and re-snapshots later, and production wins. A DBA who holds the off switch stops being an opponent.

**Interviewer follow-up:** *A hot table has 2 billion rows. How do you take its initial snapshot without a 20-hour lock or a 20-hour gap?*

**Answer:** Either Debezium incremental snapshots, which read primary-key chunks while streaming continues and let a concurrent change win over its chunk, or a bulk copy from a consistent point (a database snapshot or restored copy) with the CDC stream started from that point's log position. Either way the version guard makes overlap harmless, and nothing locks the table for hours, which was the whole point of moving off `SELECT *`.

---

### Q40. Debezium is at-least-once. Finance says sales must never be double-counted. Prove that a change in Azure SQL lands exactly once in `gold.fact_sales`.

**Short answer:** There's no exactly-once **delivery** across systems; there's exactly-once **effect**. You get it from three locks. First, a **deterministic event identity**: source table, primary key, commit log position and the event's serial number inside the transaction. Second, an **idempotent, version-guarded apply**: a MERGE that only changes a row if the incoming log position is newer than the one already stored, with deletes kept as tombstones so an old event can't resurrect a deleted row. Third, **atomic progress**: the Structured Streaming checkpoint and the Delta transaction log commit the batch and its offsets together, and appends inside `foreachBatch` carry `txnAppId` and `txnVersion`. Then you **prove** it with daily reconciliation against source control totals.

**Full answer:**

Start by listing every place a duplicate or a reorder can come from, because each lock answers a specific one:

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

Here's the silver apply. Note the two details that most candidates miss: **deduplicate inside the micro-batch first** (a MERGE fails if several source rows match one target row), and **soft-delete** rather than delete.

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

`src_lsn` must be a **comparable** value. SQL Server's commit LSN is a 10-byte binary, so store it as a fixed-width hex string or a decimal; PostgreSQL's LSN converts to a 64-bit number. The exact field names in the Debezium `source` block differ by connector (shape only — check the current docs).

> **Watch out!** The **resurrection bug**: if you hard-delete in silver, and later an older update for the same key arrives (a replay, a snapshot overlap), the MERGE finds no match and **inserts the old row back**. Keeping a tombstone with its log position makes the guard work for deletes too. A separate purge job removes tombstones older than the replay window.

On Databricks you can let Lakeflow pipelines do this for you. The AUTO CDC flow takes keys, a `sequence_by` column and a delete condition, and handles out-of-order events and tombstones internally:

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

**Gold.** `gold.fact_sales` is rebuilt idempotently, by MERGE on the order line key or a `replaceWhere` overwrite of the affected dates, so an orchestrator retry gives the same answer. That's the [Chapter 1](#de-elt-medallion) fix for the retry that duplicated a day of sales.

**Proof.** Exactly-once is a claim; reconciliation is the evidence:

```mermaid
flowchart LR
  ID["Lock 1 · Identity<br/>table, key, LSN, serial"] --> AP["Lock 2 · Guarded apply<br/>newest LSN wins, tombstones"]
  AP --> PR["Lock 3 · Atomic progress<br/>checkpoint plus Delta commit"]
  PR --> RC["Evidence<br/>daily control totals"]
  SRC["Source totals<br/>count and sum by day"] --> RC
  RC --> OK["Match: publish"]
  RC --> BAD["Drift: quarantine<br/>and page owner"]
```

A nightly job writes per-date order counts and amount sums from the source, silver and gold to `etl.reconciliation`; any drift blocks the gold publish. The theory behind idempotency keys is in the Messaging track: [exactly-once, the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version).

**What great candidates add:**

- They separate the **inside-Delta** guarantee (checkpoint plus transaction log gives exactly-once processing *into* Delta) from the **end-to-end** guarantee, which needs the version guard because the source side is at-least-once.
- They mention `txnAppId` and `txnVersion` for **appends** inside `foreachBatch`, and that a new checkpoint needs a new `txnAppId`, or Delta will skip batches it thinks it has already seen.
- They run a **chaos test**: kill the Debezium task and the Spark driver mid-batch, in a test environment, and show reconciliation still matches.

**Red flags:**

- "We enabled Kafka transactions, so it's exactly-once." Kafka transactions cover reads and writes *inside* Kafka; on Event Hubs they're still a preview on Premium and Dedicated. Neither covers the hop into Delta.
- `dropDuplicates()` on an unbounded stream with no watermark. State grows forever until the job dies.
- A MERGE with no in-batch dedupe, which fails the first time two changes to one key share a batch.

**Interviewer follow-up:** *Two different jobs write to `silver.orders`. Does your design still hold?*

**Answer:** The version guard still prevents wrong answers, but concurrent MERGEs can conflict and one will fail and retry. I'd rather have **one writer per table**, which is also an ownership rule. If two writers are unavoidable, liquid clustering turns on deletion vectors and row tracking, which gives row-level concurrency, so writers touching different rows don't conflict. Writers touching the same rows still conflict, and the retry is safe because the MERGE is idempotent.

**Interviewer follow-up:** *How would you convince an auditor that no sale was counted twice last quarter?*

**Answer:** Show the control: a daily reconciliation table with source and target counts and sums per date, the rule that blocks publishing on drift, and the record that it ran every day with zero drift or with documented, resolved exceptions. Add the test evidence from the chaos test and the code review of the version guard. Auditors trust a control that runs every day and leaves a record more than an architecture diagram.

---

### Q41. In one release, upstream adds a column, renames another and changes `price` from a decimal in dollars to an integer in cents. Your CDC pipelines stream 500 tables. What happens, and how do you design for it?

**Short answer:** Classify the change. **Additive** changes (new nullable column) should flow automatically to bronze and silver. **Renames** break consumers and need column mapping plus a deprecation period with both names. **Type changes** split two ways: *widening* (int to bigint, decimal precision up) can be absorbed with Delta type widening; *semantic* changes (dollars to cents, local time to UTC) are invisible to schema checks and only a **data contract plus a value-level quality gate** catches them. Bronze accepts everything raw. Silver evolves only within contract rules. Gold never changes shape without a new version. And know the CDC-specific trap: **SQL Server CDC does not add new columns to an existing capture instance**, so a new column is silently missing until you create a second capture instance and switch.

**Full answer:**

This is [Chapter 8](#de-quality-governance)'s crisis, made worse. The `price` change alone made revenue jump 100-fold overnight in the first incident. Here's what each change does to a naive pipeline:

| Change | SQL Server CDC | PostgreSQL logical replication via Debezium | Naive silver | Consumers |
|---|---|---|---|---|
| Add `gift_wrap` column | **Not captured** by the existing capture instance | New column appears in events after the DDL | Fails or drops it, depending on settings | Unaffected until they want it |
| Rename `qty` to `quantity` | Old capture instance keeps old name; new one has new name | Events switch to new name | New column appears, old one goes null | Dashboards silently show nulls |
| `price` DECIMAL dollars to INT cents | Type change in capture tables after re-capture | Type changes in events | Cast succeeds; values 100 times larger | Revenue is wrong and nobody is alerted |

The design is a **policy per layer**:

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

**Bronze: accept everything.** Store the raw envelope with the schema it arrived in. With Auto Loader for file feeds, use the rescued-data column so unexpected fields are kept, not dropped. With Debezium, the schema travels with the event or through a schema registry (Fabric Eventstreams has a GA schema registry, and Event Hubs offers one; check the details for your setup). Bronze should never fail because of a new column.

**The SQL Server capture-instance trap.** A SQL Server table can have at most two capture instances. When the ERP team adds a column, the existing instance keeps capturing the old column list. The procedure is: create a second capture instance that includes the new column, let the pipeline consume both and switch over at a known log position, then drop the old instance. Debezium supports this switch, but someone has to trigger it. Put "source DDL" into the ERP team's change process, with a step that notifies the platform team. Better still, make the contract check in their CI do it.

**Silver: evolve within rules.** Turn on Delta **column mapping by name** (`delta.columnMapping.mode = 'name'`) so renames and drops don't rewrite files, and expose both old and new names through a view for one release. Delta **type widening** has been out of preview since Delta 4.0 and handles int-to-bigint safely. It can't tell dollars from cents.

**Semantic changes need a contract.** The data contract for `Prices` (written in the Bitol Open Data Contract Standard, ODCS v3.2 at the time of writing) declares `price` with its type, **its unit** and valid range, and names the owner. A change in units is a **new contract version** with a **new column** (`price_cents`), never a silent reinterpretation of an old one. The silver pipeline enforces value-level checks:

```python
from pyspark import pipelines as dp

@dp.table(name="prices_clean")
@dp.expect_or_fail("price_in_dollar_range", "price BETWEEN 0.01 AND 20000")
@dp.expect("price_not_jumped", "price <= prev_price * 5 OR prev_price IS NULL")
def prices_clean():
    return spark.readStream.table("omni.bronze.prices_cdc_flat")
```

`expect_or_fail` stops the update when the range is violated. The softer jump check records metrics without dropping rows and feeds an alert. A distribution check (median price per category versus yesterday) catches the case where the type doesn't change but the values do.

> **Try this yourself:** Take your largest gold table and list, for each numeric column, its unit. If you can't fill the list from the catalog in ten minutes, you have the same exposure OmniRetail had. Contracts and unit metadata are covered in [Chapter 8](#de-quality-governance); the "why" of contracts is in [Data contracts: an API for data](#ea-data-ai/h-data-contracts-an-api-for-data).

**Gold: versions, not surprises.** `gold.fact_sales` has a published schema. A breaking change produces `fact_sales_v2` alongside v1, with a migration window and a removal date agreed with Shubhangi Nerurkar's BI team.

**What great candidates add:**

- They know the SQL Server two-capture-instance mechanism and that it makes column additions an **operational event**, not a schema event.
- They push enforcement **left**: a contract check in the producer's CI pipeline fails the ERP team's pull request when a contracted column changes type or unit, before any data moves.
- They make the distinction between **schema drift** (detectable from metadata) and **semantic drift** (only detectable from values) explicit.

**Red flags:**

- "Turn on `mergeSchema` everywhere." That makes every upstream accident a permanent change to silver and gold.
- Treating all type changes as safe because the cast succeeds.
- No mention of who owns the contract or who gets paged when it breaks.

**Interviewer follow-up:** *Who is accountable when the ERP team breaks the contract?*

**Answer:** The producer owns the contract and its versioning; the platform owns enforcement and quarantine. The ERP team's change can't merge if it breaks the contract check. If something slips through, the pipeline quarantines the data, pages the producer's on-call and marks affected gold tables stale. Kalpana Bhonsle's governance council arbitrates ownership disputes.

**Interviewer follow-up:** *Upstream drops a column that gold depends on. What does your pipeline do?*

**Answer:** Silver keeps the column, now null for new rows, and flags it as deprecated rather than dropping it. A completeness check on that column fails, the contract check shows the producer removed a contracted field, and gold continues to publish the last good values with a staleness flag if the business agrees, or stops publishing that column. Dropping a column in gold only happens in a new version with notice.

---

### Q42. A UK loyalty member asks OmniRetail to erase their personal data. It's in PostgreSQL, the CDC stream, bronze, `silver.dim_customer` history, gold, Power BI extracts, chatbot transcripts, Delta time travel and backups. Design erasure.

**Short answer:** Erasure is a **workflow with evidence**, not a `DELETE`. Three design choices make it tractable. First, **pseudonymise early**: from silver onward, identify customers by a surrogate key, and keep the mapping from surrogate to personal data in one small, protected identity table; erasing that row (and the personal attributes) breaks the link everywhere downstream at once. Second, **propagate through the pipes you already have**: the delete in PostgreSQL flows through CDC as a delete event; bronze and silver apply it and are then physically purged with `REORG TABLE ... APPLY (PURGE)` and `VACUUM` after the retention window. Third, **bound every copy by time**: Event Hubs retention, Delta's deleted-file retention, backups and extracts all have documented maximum ages, so you can say *when* the last copy disappears. Gold aggregates without personal data are kept. A ledger records each step as evidence.

**Full answer:**

Kalpana Bhonsle, the privacy lead, frames the requirement: respond without undue delay and within the legal deadline (under UK GDPR, one month, extendable in some cases; the DPO confirms the exact obligation), erase or anonymise personal data unless there's a lawful reason to keep it, and be able to prove it.

The hard part isn't PostgreSQL. It's the copies:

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

**Pseudonymise early.** In bronze, the loyalty record arrives with email, name and address. The silver build splits it: `silver.dim_customer` keeps the surrogate `customer_key`, segment, region and the SCD2 history of non-identifying attributes; a separate `omni.privacy.customer_identity` table holds `customer_key` to email, name and address, with tight access (Unity Catalog ABAC column masks for everyone except the few services that need contact details). `gold.fact_sales` carries only `customer_key`. Now erasure in gold is mostly "remove the identity row and anonymise the history"; seven years of sales facts stay valid for finance without identifying anyone.

> **Aha!** This also resolves [Chapter 5](#de-delta-streaming)'s tension between **audit** (keep history, keep time travel) and **erasure** (remove history). Audit needs the financial facts; erasure targets the identity. Separate them and the two requirements stop fighting.

**The purge, in Delta.** A `DELETE` on a Delta table only writes a new version; the old Parquet files still hold the rows, and time travel can read them. With deletion vectors on, even the current files still contain the deleted rows, just marked. Physical removal takes two steps:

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

Bronze's raw CDC rows get the same treatment, and Change Data Feed files age out under the same retention (check the current docs for your runtime). So the **maximum time to physical erasure** is the erasure job's interval plus the deleted-file retention plus the VACUUM schedule: comfortably inside a month with the defaults. Delta's safety check blocks retention under 7 days because shorter retention can break running readers; don't disable it casually.

**The other copies:**

- **Event Hubs:** you can't delete one event from the middle of a log, so you bound it by retention ([GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world)).
- **Transcripts and AI Search:** delete by `customer_key`. The product index `products-v1` holds no customer data, a design rule worth stating.
- **Power BI:** import-mode models lose the data at the next refresh; Direct Lake reads Delta directly.
- **Backups:** usually kept "beyond use" until they expire, with the erasure queue replayed after any restore. Confirm this with the DPO.

The workflow, with evidence:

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

- They classify personal data with **Unity Catalog governed tags** (Data Classification can auto-tag), so "where does this person live in the lake?" is a query, not a meeting.
- They test erasure end to end with a synthetic customer every month and check that time travel to an older version no longer returns the data after VACUUM.
- They make the identity table the **only** place contact data lives, and enforce it with a check that fails any new silver or gold column tagged as personal outside approved tables.

**Red flags:**

- "We ran `DELETE`, so it's gone." Time travel and unpurged files still hold it.
- Disabling the VACUUM retention check to delete faster, without understanding what it protects.
- Forgetting copies outside the lake: transcripts, extracts, exports emailed to suppliers.

**Interviewer follow-up:** *Finance needs seven years of sales history for audit. Does erasure break that?*

**Answer:** No, because `gold.fact_sales` holds `customer_key`, not identity. After erasure the key points to an anonymised dimension row. Revenue, margin and tax facts stay intact and reconcilable. If a regulator requires that even the key can't be linked, we can re-key the erased customer to a shared "erased customer" member, which keeps totals and breaks linkage.

**Interviewer follow-up:** *A legal hold applies to this customer because of a dispute. What happens to the request?*

**Answer:** The orchestrator checks a holds register before acting. A hold pauses erasure for the held data, records the reason and the legal basis, and notifies the requester as the law requires. Kalpana and legal own that decision, not the pipeline. When the hold lifts, the request resumes automatically from the queue.

**Interviewer follow-up:** *Why not just encrypt each customer's data with their own key and delete the key?*

**Answer:** Crypto-shredding is a valid pattern and works well for blobs or documents. In a columnar lakehouse it's awkward: per-row keys stop compression, predicate pushdown and joins on the encrypted columns, and you still need key management at the scale of millions of customers. Pseudonymisation with one identity table gives most of the benefit with far less cost. I'd use per-customer keys only for unstructured artefacts such as uploaded documents.

---

## Part B · Platform trade-offs and migrations

### Q43. Bharat asks you to choose between Databricks, Snowflake and Fabric for OmniRetail. Make the call.

**Short answer:** Decide by **workload, skills, governance and exit cost**, not by feature lists, and refuse to run three platforms. For OmniRetail I'd pick **Azure Databricks as the engineering and AI platform** (5 TB a day of Spark, CDC streams, vector pipelines, Unity Catalog governance) and **Microsoft Fabric for BI consumption** (Power BI, Direct Lake, business self-service), connected without copies through Fabric's mirrored Azure Databricks catalog and OneLake shortcuts. Snowflake stays only where it already earns its keep: the UK finance close, inherited with an acquired UK online retailer, keeps running on it for at least 12 months and reads gold through Iceberg instead of copies (Q44), with no new workloads. That is OmniRetail's [Chapter 6](#de-warehouse-showdown) decision: Databricks owns every gold table as Delta with UniForm, and Fabric BI runs on a BI-only F64, `fcomnibiprod`. I'd validate the choice with a two-week bake-off on three representative workloads, measuring cost per unit of work, not list prices.

**Full answer:**

The [Chapter 6](#de-warehouse-showdown) crisis was a $60K/month bill and an argument between camps. The way out is to make the criteria explicit before anyone names a vendor:

| Criterion | Weight for OmniRetail | Databricks | Snowflake | Fabric |
|---|---|---|---|---|
| Heavy Spark ELT and streaming (5 TB a day, CDC) | High | Strongest: Spark, Photon, Lakeflow, real-time mode GA | Capable for SQL ELT; Snowpark for code (check current limits) | Spark Runtime 2.0 on Spark 4.1; capacity model needs care for heavy jobs |
| AI and vector pipelines | High | Native: UC models, feature tables, Lakebase synced tables | Growing; check current features | Data agents GA; IQ workload still preview |
| BI for 2,000 business users | High | Databricks SQL plus Power BI | Strong SQL warehouse plus Power BI | Native Power BI, Direct Lake, F64 and above lets free users view content |
| Governance | High | Unity Catalog: lineage, ABAC GA, managed Iceberg | Horizon | OneLake catalog; Purview governance retiring into it |
| Team skills today | Medium | PySpark heavy | SQL heavy | T-SQL and Power BI heavy |
| Cost model | High | Pay per use, serverless or clusters | Per-second warehouse credits | Capacity: reserved F SKU, smoothing, throttling; on-demand billing in preview |
| Exit cost | Medium | Delta and Iceberg in your storage | Iceberg tables available; internal tables proprietary | Delta in OneLake |

A positioning view, which is an **opinion for discussion**, not a benchmark:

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

The decision path I'd walk Bharat through:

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

**Why not Fabric alone?** It's a credible single platform for a T-SQL-heavy team. For OmniRetail the risk is the capacity model under heavy engineering: background jobs are smoothed over 24 hours, so a few huge Spark backfills can use up future capacity and push the capacity into throttling, which then delays or rejects the **interactive** dashboard queries Shubhangi cares about. You can manage that with separate capacities, on-demand billing for Spark (preview at the time of writing) or surge protection, but it's a design burden.

**Why not Snowflake?** Nothing is wrong with it, and OmniRetail already runs it: the UK finance team closes the month on it. Moving that close is a risk with no payback this year, so it stays, reviewed at month 17. But OmniRetail already has Spark code, a Databricks team and a Power BI estate, so making Snowflake a third engineering platform would add a third governance model and a third skill set.

**The bake-off.** Pick three workloads: the 5 TB daily orders job, the 7:00 AM dashboard's 40 queries, and the vector sync. Run each on the candidates for two weeks with each vendor's best-practice configuration, and measure cost per run, p95 latency and engineering hours to build. Swati Mhatre owns the cost model. No list prices go in the deck, only measured consumption.

**What great candidates add:**

- They state the **exit plan**: open table formats in OmniRetail's own storage, Unity Catalog's open APIs, and orchestration code that isn't tied to one vendor's UI.
- They admit the answer depends on **people**: if the team were 80% T-SQL and Power BI, Fabric alone would win.

**Red flags:**

- Picking by benchmark marketing or by "what I used last job".
- Quoting prices from memory. They change and depend on contracts.
- Proposing all three "for flexibility".

**Interviewer follow-up:** *The CFO wants one TCO number. What do you give him?*

**Answer:** A range per workload from the bake-off, plus the costs nobody puts in the vendor deck: migration effort, retraining, running two platforms during transition, and governance duplication. I'd present cost per 1,000 orders processed and cost per dashboard refresh, which finance can compare to revenue, rather than one annual figure with false precision.

**Interviewer follow-up:** *Isn't Databricks plus Fabric just two platforms by another name?*

**Answer:** Partly, yes, and I'd say so. The difference is that they share the **same copy** of the data: Fabric reads Unity Catalog tables through a mirrored catalog and shortcuts, so there's one engineering platform and one consumption layer, not two pipelines. If that boundary starts to blur, with people building ELT in both, I'd treat it as drift and correct it.

---

### Q44. The UK finance team, inherited with an acquired UK online retailer, runs its month-end close on Snowflake and needs OmniRetail's gold tables. Engineering stays on Databricks. Design it so nobody copies data.

**Short answer:** One **writer** per table, many **readers**, through open catalogs. Databricks writes gold as Unity Catalog managed tables readable as Iceberg (UniForm with IcebergCompatV3, or managed Iceberg tables, both GA). Snowflake reads them as externally managed Iceberg tables, through a catalog-linked database on Unity Catalog's Iceberg REST catalog with credential vending (Snowflake-side configuration: shape only — check the current docs). Tables the UK finance team owns stay in Snowflake and are exposed back through Snowflake Horizon's Iceberg REST endpoint for Databricks to read as foreign Iceberg tables. Govern each table where it's written, keep a single semantic definition of each metric, and watch egress.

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

1. **Single writer.** Gold `fact_sales` is written only by Databricks. Snowflake gets read access. If UK finance wants to adjust data, it writes its own table, which Databricks may read.
2. **Iceberg compatibility, chosen carefully.** UniForm with IcebergCompatV2 can't use deletion vectors. IcebergCompatV3 (Iceberg v3 reads of Delta tables) supports deletion vectors, VARIANT and row lineage, and needs Databricks Runtime 18 LTS or later. Iceberg clients get **read-only** access to UniForm tables. Delta 4.3 made UniForm's Iceberg metadata conversion atomic with the Delta commit, so readers no longer see a lag between the two.
3. **Version alignment.** Snowflake made Iceberg v3 GA in May 2026, and its Horizon Iceberg REST endpoint for reading and writing externally managed Iceberg tables went GA in October 2026. Confirm which v3 features each side supports before enabling them; Databricks documents exceptions (no nanosecond timestamps, for example).
4. **Governance where it's written.** Unity Catalog ABAC row filters and column masks protect Databricks readers. External engines reading UC managed tables can get filters and masks enforced server-side through cross-engine ABAC, which was Beta in mid-2026. Until that's GA, publish a **pre-filtered, masked** gold table for Snowflake rather than relying on Snowflake to re-implement the policy. OpenSharing (formerly Delta Sharing) can't share tables with row filters or column masks.
5. **One metric definition.** "Net revenue" defined in a Databricks metric view and again in Snowflake will diverge within a quarter. Define it once, publish the gold table with it pre-computed, and treat any second definition as a defect.

**What great candidates add:**

- They price **egress and request costs**: if Snowflake runs in a different region or cloud, every scan crosses a meter.
- They set a **sunset review**: two platforms is a cost; at the 12-month mark (month 17 in the story), decide whether the UK close consolidates.

**Red flags:**

- Nightly CSV or Parquet exports "to keep it simple". That's the 500-pipeline problem again.
- Both platforms writing the same table.
- Ignoring that security policies don't travel with the files.

**Interviewer follow-up:** *UK finance insists on writing to `gold.fact_sales` to add close adjustments. What do you do?*

**Answer:** Offer them a table they own, `ukfin.close_adjustments` keyed by order line, and let the gold model join it. Unity Catalog catalog commits (GA May 2026) do allow safe multi-table and external writes through the Unity REST API, so it's technically possible, but two owners of one fact table is an organisational problem that technology makes worse. The join keeps ownership clean.

**Interviewer follow-up:** *When would you consolidate onto one platform instead?*

**Answer:** When the overlap costs more than migration: two sets of skills, two governance models, duplicated semantic logic and egress. If after a year the UK team's Snowflake work is mostly reading OmniRetail gold, moving them to Databricks SQL or Fabric is cheaper. If they've built significant independent value, keep both and invest in the open-catalog boundary.

---

### Q45. Suppose OmniRetail had also inherited a Synapse workspace: finance marts on a dedicated SQL pool, and two Synapse Spark pools still on Spark 3.4. Plan the move.

**Short answer:** Synapse isn't retired and has no announced retirement date, but it's **frozen**: Spark 3.5 is the newest runtime and Microsoft calls Fabric its strategic platform. The urgent part is that **Spark 3.4 support ended on 2026-03-31**, so those pools are already unsupported. Move in waves by risk: first, the Spark 3.4 pools (to Databricks, which already runs the rest of the engineering, or at minimum to Synapse Spark 3.5 as a stop-gap); then the dedicated pool to Fabric Warehouse using the Migration Assistant, or to Databricks SQL if finance's consumers are already there; then pipelines. Every wave runs in parallel with reconciliation before cutover.

**Full answer:**

Inventory first. What's in Synapse, who uses it, and what breaks if it stops:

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

**Spark 4 gotchas.** ANSI mode is on by default since Spark 4.0, so a cast that silently produced `NULL` in 3.4 now **fails**. That's good for data quality and bad for a weekend migration. Run the jobs on Spark 4 against a copy of production data, collect the failures, and fix each one deliberately (with `try_cast` where null is the intended behaviour).

**Fabric Warehouse gaps** to plan around: Entra authentication only (no SQL logins), no column-level encryption, IDENTITY behaves differently, no indexes (not needed), and no external tables or multi-statement table-valued functions. The Migration Assistant flags these and suggests rewrites, but someone who knows the finance logic has to approve each one.

**Parity proof.** For each mart, run old and new in parallel for at least one month-end close, and compare row counts, sums of every measure by day and dimension, and a hash per partition. Finance signs off on the comparison, not on the architecture.

**What great candidates add:**

- They don't migrate for fashion: "no retirement date" means the dedicated pool can wait behind the unsupported Spark pools.
- They use the move to **remove** things: marts nobody queried in 90 days don't migrate.

**Red flags:**

- "Synapse is being retired, so we must move everything this quarter." It isn't, on the facts available.
- Lift-and-shift of distribution and index tuning into a warehouse that doesn't use them.

**Interviewer follow-up:** *Why not just upgrade the Spark pools to 3.5 and stop?*

**Answer:** As a stop-gap, yes, and I'd do it in week 1 if wave 1 slips. But 3.5 is the end of the Synapse line: no Spark 4 features, no liquid clustering, no real-time mode, no Lakeflow pipelines. Since OmniRetail's engineering already runs on Databricks, keeping a second Spark platform costs skills and governance for no benefit.

**Interviewer follow-up:** *Finance's month-end close falls in the middle of wave 2. What do you do?*

**Answer:** Freeze cutovers for the close window. The new warehouse runs in shadow through the close and its numbers are compared afterwards. Cutting over a finance system during close is the kind of risk that ends careers and saves nothing.

---

### Q46. OmniRetail's ingestion runs on metadata-driven ADF, which replaced 500 hand-built pipelines, and 14 Airflow 2 DAGs for Databricks notebooks and SaaS pulls still run in ADF's Managed Airflow. Microsoft recommends Fabric Data Factory for new work. Do you migrate, and to what?

**Short answer:** Separate the urgent from the optional. **Airflow 2 reached end of life on 2026-04-22**, and ADF's Managed Airflow has taken no new instances since 2026-01-01, so those DAGs must move now, to Airflow 3 (3.4 is current) or to another orchestrator. **ADF is still supported**, so moving it is a choice, made by where the work is heading. If the estate is going to Fabric, use Fabric Data Factory and its upgrade tooling. If it's Databricks-centric, Lakeflow Jobs can own most orchestration. If you need cross-platform, code-first orchestration of Databricks, dbt and Snowflake, Airflow 3 fits, but don't assume Fabric's Apache Airflow job hosts it: its documentation still listed only Airflow 2.10.5 in mid-2026 (check the current docs).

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

**Airflow 2 to Airflow 3: what actually breaks.**

- Task code can no longer open sessions to the metadata database; tasks talk through the Task Execution API.
- `execution_date` and `prev_ds` or `next_ds` are gone from the task context; use the logical date and data intervals.
- SLAs were removed and replaced by **Deadline Alerts**.
- SubDAGs are gone; use task groups and assets.
- REST API v1 became `/api/v2`, and `catchup_by_default` is now False, which quietly changes backfill behaviour.
- Datasets became **assets**, with event-driven scheduling through asset watchers. DAG versioning means a run finishes on the code it started with.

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

**ADF to Fabric Data Factory: the mapping.** About 90% of ADF activities exist in Fabric. Linked services become connections; datasets disappear; there's no publish step. The self-hosted integration runtime becomes the **on-premises data gateway** (Windows only, up to 10 nodes), which matters for the ERP. ADF's managed VNet maps most closely to the **VNet data gateway**, while managed VNets and private endpoints in Fabric Data Factory are still "to be determined". Global parameters become **variable libraries**. Mapping Data Flows upgrade to Dataflow Gen2 "MDF transforms". SSIS has no Fabric equivalent yet.

For OmniRetail, the metadata-driven framework from [Chapter 3](#de-adf-orchestration) moves well: one parameterised pipeline plus `etl.ingestion_control`. Migrate the framework once, not 500 pipelines. Run both, with an `orchestrator` column in the control table so exactly one engine loads each table.

**What great candidates add:**

- They spot that **Fabric's managed Airflow and upstream Airflow are on different versions**, and check before betting on it.
- They keep the **control table** as the system of record, so the orchestrator becomes replaceable.

**Red flags:**

- "ADF is deprecated." It isn't.
- Migrating 500 pipelines by hand instead of the framework.
- Running Airflow 2 past EOL "because it works".

**Interviewer follow-up:** *How do you stop both orchestrators loading the same table during migration?*

**Answer:** The control table has an `orchestrator` column and both frameworks read it. Each table has exactly one value. Cutover is an update to that column, applied at a batch boundary after the watermark is recorded, and rollback is the reverse update. A daily check alerts if any table has loads from both engines on the same day.

**Interviewer follow-up:** *Why not Dagster?*

**Answer:** Dagster's asset-first model is excellent for data teams, and its 1.13 line is mature. I'd consider it if we were starting fresh with a Python-strong team. Here, the team knows ADF and Airflow, and Airflow 3 now has assets too. The deciding factors are skills, support and hosting, not features.

---

### Q47. Microsoft announced on 2026-11-12 that Purview's data governance features (Unified Catalog, Data Map) are retiring, with end of support on 2027-11-12. OmniRetail uses Purview for scanning, glossary and ADF lineage. What's your plan?

**Short answer:** Don't panic-buy a new catalog. Purview's **data security and compliance** (sensitivity labels, DLP, audit) stay; only **data governance** retires, and Microsoft is consolidating it into the Fabric **OneLake catalog**. Govern where the data lives: **Unity Catalog** for the Databricks estate (lineage, ABAC, governed tags, data classification), the **OneLake catalog** for Fabric items (domains, endorsement, governance insights), **OpenLineage** as the neutral format for anything else (Airflow, custom jobs), and **ODCS contracts in Git** as the source of truth for ownership, SLAs and definitions. Map each Purview capability to its new home, migrate in that order, and finish well before the end-of-support date.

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

- They frame it as a **data product ownership** project, not a tool swap: the most valuable Purview content is owner and definition metadata, and that belongs with the contracts.
- They give dates: OmniRetail froze new Purview governance work in December 2026 and decommissions the governance account on 2027-08-31, a ten-week buffer before end of support.

**Red flags:**

- Recommending Purview lineage as the long-term answer.
- "We'll wait and see what Microsoft ships." The date is set.

**Interviewer follow-up:** *The auditor asks for lineage from the ERP table to the CFO's dashboard. Where does it come from now?*

**Answer:** It's stitched from three sources: the CDC and control table records for source to bronze, Unity Catalog column lineage from bronze to gold, and Fabric's lineage from the mirrored gold tables to the semantic model and report. The contract for `gold.fact_sales` names the upstream sources, so the chain is documented even where automatic lineage has a gap. I'd keep an exported, versioned lineage snapshot per quarter as audit evidence.

**Interviewer follow-up:** *Should we buy a third-party catalog instead?*

**Answer:** Only if there's a gap the native catalogs can't cover, such as many non-Microsoft sources needing one searchable inventory. A third-party catalog adds another sync to keep right. I'd start native, measure what users can't find, and decide with that evidence.

---

## Part C · Data pipelines for AI

### Q48. Abhay's product search index `products-v1` holds about 400,000 products as about 2.43 million chunks, and today it's rebuilt every night by re-embedding everything. Design incremental vector sync that would still hold if the marketplace grew to 50 million products.

**Short answer:** Treat the index as a **derived view of a gold table**, kept in sync by change data, not rebuilt. Build `gold.product_search_doc` (one row per product: the text to embed, the filterable fields, a `doc_version`), enable Delta **Change Data Feed** on it, and route each change three ways. If the **text to embed** changed (detected by a content hash), re-embed and upsert. If only **non-embedded fields** changed (price, stock, availability), send a partial `merge` with no embedding call. If the product was **deleted or delisted**, send a `delete`. Batch embedding calls and index writes within service limits, rate-limit against your model quota, make every write idempotent by document key and version, and reconcile the index against gold every night. The nightly full rebuild becomes a rare, planned event.

**Full answer:**

The [Chapter 7](#de-vector-pipelines) crisis had three symptoms: every night everything was re-embedded (cost and HTTP 429 throttling), the chatbot quoted yesterday's prices, and deleted products still appeared in answers. Full rebuilds cause the first. Missing deletes cause the third. Q49 deals with the second.

First, size the change. Illustrative numbers for a typical OmniRetail day, from [Chapter 7](#de-vector-pipelines):

| Change type | Per day | Action | Embedding calls |
|---|---|---|---|
| Description, title, attributes or new products | \~9,200 chunks whose hash changed (about 0.4%) | Re-embed, `mergeOrUpload` | \~6,100 after the hash cache |
| Price, stock or promotion changed | \~70,000 field merges | Partial `merge`, no embedding | 0 |
| Delisted, deleted or recalled | every chunk of each such product | `delete` | 0 |
| Unchanged | \~2.42M chunks | Nothing | 0 |

Roughly 6,100 embedding calls and about 2.1 million tokens a day instead of 2.43 million calls and about 840 million tokens: about $400 a month instead of $6,500 (illustrative). That's the cost fix and the 429 fix in one table. At 50 million products the shape is the same, and only batch sizes, writer parallelism and quota change.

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

The outbox table makes the sender restartable: it records each document's key, version and status, so a crash means "resume from the first unsent row", not "start again".

**The sender.** Azure AI Search accepts up to 1,000 documents and 16 MB per indexing request (at the time of writing). The embedding endpoint accepts batches of inputs (up to 2,048 per call for the text-embedding-3 models). The worker:

1. Takes up to N `embed` rows, calls the embedding model with a batch, and respects a **token-per-minute budget** with backoff on 429.
2. Builds the indexing payload:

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

3. Checks the **per-document** status in the response (a batch can partly fail), marks successes in the outbox and routes failures to retry or dead letters.

**Idempotency and ordering.** Coalesce by `product_id` inside each batch so the newest version wins. A product updated 50 times in an hour is embedded once per batch at most. Because each document carries `doc_version`, a reconciliation job can find stale documents.

**Reconciliation.** Nightly: count by category in gold vs the index, and compare a sample of `doc_version` values. Drift above a threshold opens a ticket; drift in deletes pages someone, because a deleted product in an answer is a customer-facing defect.

**What great candidates add:**

- They store embeddings **in Delta too** (with model name and text hash), so rebuilding a lost index doesn't mean paying to re-embed 2.4 million chunks, or 50 million products later.
- They separate the **embedding text** from the **filter fields** in the document design, which is what makes partial merges possible. Chunking and index design are covered in the RAG track ([embeddings and indexes](#rag-embeddings-indexes)).

**Red flags:**

- Re-embedding on every row change, including price.
- Assuming a 200 response means every document in the batch succeeded.
- No delete path, so the index only ever grows.

**Interviewer follow-up:** *Black Friday: every one of the 400,000 products changes price within an hour. What happens?*

**Answer:** About 2.4 million chunk-level field updates, and none of them need embeddings, so they're partial merges. The bottleneck becomes indexing throughput, not the model. Batches of 1,000 documents, parallel writers sized to the search service's capacity, and a backlog metric on the outbox. If the backlog grows past the 5-minute SLA, price filters lag for a while, but quoted prices are still correct because, per Q49, the chatbot confirms the price through a live tool, not from the index.

**Interviewer follow-up:** *Why not use AI Search's indexer with integrated vectorization instead?*

**Answer:** For document corpora in Blob or ADLS, integrated vectorization with an indexer and change detection is the simplest option and I'd use it. For about 400,000 structured products in 2.4 million chunks, with three different update paths and strict delete semantics, a push pipeline from Delta gives us control over what triggers embedding, which is where the cost lives.

---

### Q49. The chatbot quoted yesterday's price to a customer, who complained. Define freshness SLAs for AI answers and design to meet them.

**Short answer:** Freshness is a property **per field**, not per index. Classify what the chatbot says. **Volatile facts** (price, stock) live in the index only as **filterable fields** (`price_usd`, `price_gbp`, `in_stock`), updated by a `merge` with no embedding call, visible within 5 minutes for 99% of changes, so filters such as "tents under $200 in stock" are right. The bot never **quotes** them from the index: it retrieves products from the index, then confirms price and stock through a tool call to the pricing API or a low-latency serving store. **Slower content** has its own SLAs: new products searchable within 30 minutes, description edits re-embedded within 60 minutes, and deleted products gone within 15 minutes (5 for safety recalls). Measure end-to-end freshness with canary updates, show an "as of" time where it matters, and fail safe when the live source is unavailable.

**Full answer:**

Abhay Kolhatkar's first instinct was "sync faster". That helps, but no sync is fast enough for a price that changes at midnight while 2,000 customers are chatting. The fix is architectural:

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

The serving store can be a Lakebase synced table (Unity Catalog table synced to managed Postgres for low-latency reads; Lakebase is GA on Azure Databricks), the pricing API itself, or a cache in front of it with a short time-to-live. The rule is that the model is told, in its instructions and its tool schema, that the **tool result is the only valid source for price and stock**.

Now set the SLOs, per field class:

| Field class | Examples | Source at answer time | SLO |
|---|---|---|---|
| Volatile | Price, stock | Filterable fields in the index for search; live tool call for the quoted value | 99% of changes visible in the index within 5 minutes; quoted values always from the tool |
| Medium | Promotions, availability flags | Index plus live check for the chosen product | 99% of changes in the index within 5 minutes |
| Slow | Descriptions, specs, care guides | Index | Re-embedded within 60 minutes; new products searchable within 30 minutes |
| Deletes | Delisted and recalled products | Index `delete` of every chunk | Gone within 15 minutes, 5 minutes for safety recalls |
| Policy | Returns, warranty | Separate policy index | Updated within 1 hour of publication, with a version shown |

**How freshness is measured.** Lag metrics inside each hop are useful but can all be green while the answer is stale. So measure **from the outside**: a hidden canary product (`product_id` 999999001) gets a price change every 5 minutes and a description change every hour, and a probe queries the index until each change is searchable, recording the time. The same probe asks the chatbot for the canary's price after a price change. This is end-to-end, consumer-side freshness.

```mermaid
flowchart LR
  C["Canary update<br/>every 5 minutes"] --> S1["silver products<br/>CDC lag"]
  S1 --> S2["gold search doc<br/>pipeline lag"]
  S2 --> S3["outbox and embed<br/>queue lag"]
  S3 --> S4["AI Search<br/>searchable"]
  S4 --> P["Probe measures<br/>end-to-end seconds"]
  P --> SLO["Freshness SLO<br/>and burn alert"]
```

> **War story:** A retailer's bot answered "free returns within 90 days" for weeks after the policy changed to 30 days, because the policy PDF was in an index nobody owned. The fix wasn't faster sync; it was an owner, a version field on every policy chunk, and a check that the indexed version matched the published one.

**What great candidates add:**

- They distinguish **retrieval freshness** from **fact freshness**, and route facts through tools.
- They define **fail-safe behaviour**: if the price service is down, the bot says it can't confirm the price and links to the product page, rather than falling back to an indexed price.
- They connect it to security and deletes: retrieval-side filtering and trimming are covered in the RAG track ([memory and security](#rag-memory-security)).

**Red flags:**

- "We'll re-index every 5 minutes." Cost goes up, and it still isn't correct at answer time.
- One freshness number for the whole index.
- Measuring freshness only inside the pipeline.

**Interviewer follow-up:** *A promotion starts at midnight. How do you make sure the bot quotes it at 00:00:01?*

**Answer:** Prices are **effective-dated**: the promotion is loaded days ahead with a start time, and the price service evaluates "price at now". Nothing has to sync at midnight. The index can carry the promotion as a flag with its own start time for search ranking, but the quoted price comes from the service.

**Interviewer follow-up:** *Who owns the freshness SLO?*

**Answer:** The chatbot product owns the SLO because it faces the customer. Each hop owns an internal objective that adds up to it: CDC lag (data platform), pipeline lag (data platform), indexing lag (AI engineering), and live service latency (pricing team). The error budget is shared, and a breach is investigated hop by hop with the canary timings.

---

### Q50. You need to move `products-v1` from `text-embedding-ada-002` to a newer embedding model. There's no in-place upgrade. Plan the migration with zero downtime.

**Short answer:** Embeddings from different models live in **different vector spaces**, so you can't mix them, and there's no upgrade path: you re-embed everything. Run it **blue-green**: build `products-v2` beside v1, backfill it from Delta at a throttled rate, **dual-write** the incremental sync to both while the backfill runs, evaluate offline with a golden query set and online with a shadow or A/B test, then switch the **query embedding model and the index together** in one config change. Keep v1 for a rollback window, then retire it. Record the model name and version on every stored embedding so the next migration is routine.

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

1. **Estimate cost and time.** Documents times average tokens per document gives total tokens; divide by your token-per-minute quota. OmniRetail's 2.4 million chunks, de-duplicated by hash, came to about 560 million tokens: about 12 hours at an effective 800,000 TPM on a separate deployment, so two nights. At 50 million products it would be days, not hours. Reserve quota or use a batch endpoint if your provider offers one for embeddings (check current availability), and schedule outside peak chatbot hours.
2. **Store embeddings with metadata.** In Delta, `omni.gold.product_embeddings` has `product_id`, `embed_model`, `embed_model_version`, `embed_hash`, `vector`, `created_at`. The backfill writes new rows for the new model; the old ones stay. Lineage and rollback are now queries.
3. **Create the new index** with the new dimensions and compression settings. If you're also moving to fewer dimensions to save memory, decide that now: OmniRetail went from ada-002's 1,536 dimensions to `text-embedding-3-large` shortened to 1,024 through the `dimensions` parameter, and AI Search supports scalar and binary quantization if you need more.
4. **Dual-write.** The Q48 sender writes each change to both indexes, each with its own model. Without this, v2 is stale by the time the backfill ends.
5. **Evaluate.** A golden set of a few hundred real customer queries with judged relevant products. Compare recall@10 and nDCG@10 for v1 vs v2, by category and language. Then shadow traffic: run v2 retrieval in parallel, log both, and compare answer quality before users see it.
6. **Cut over atomically.** The query embedding model and the index name are one config setting, switched together. An index alias, if available on your service tier, makes this a pointer change (check the current docs).
7. **Retire.** After the rollback window, stop dual-writing, delete v1, and keep the old embeddings in Delta until the next quarter's review.

**What great candidates add:**

- They pair **query-side and document-side** models explicitly: a v2 index queried with v1 query embeddings returns plausible-looking nonsense.
- They treat the migration as a chance to fix the **document design**, measured by the same golden set.

**Red flags:**

- "Re-embed in place." Mixed vectors break similarity for days.
- Cutting over on offline metrics alone, without shadow traffic.
- No cost estimate before starting a full backfill.

**Interviewer follow-up:** *Half-way through the backfill, the model provider throttles you hard. What do you do?*

**Answer:** Nothing breaks, because v1 is still serving. The backfill is resumable from the Delta table, so we lower the rate and continue. I'd prioritise the backfill by traffic: re-embed the most-viewed categories first, so if we have to evaluate early, the products customers actually see are covered.

**Interviewer follow-up:** *Why keep embeddings in Delta at all? The index already has them.*

**Answer:** Three reasons: rebuilding a lost or corrupted index without paying to re-embed, comparing models offline in Spark, and lineage (which model produced the vector behind an answer). The storage cost is small next to re-embedding 2.4 million chunks, and smaller still next to 50 million products.

---

### Q51. A regulator asks why the chatbot recommended a product, and a data scientist asks which data trained the ranking model. Design feature and embedding lineage.

**Short answer:** Lineage has to answer four questions: **which source rows, which code version, which model, which index version** produced this output. Unity Catalog captures table and column lineage automatically for Spark and SQL, plus models and jobs. Add what it can't see: record **model and version on every embedding**, **document version and source version on every index document**, the **retrieved document IDs and versions in every answer log**, and **point-in-time snapshots** (Delta versions) for every training set. For non-Databricks steps, emit OpenLineage events. Export lineage system tables if you need more than their 395-day retention.

**Full answer:**

Think of it as a chain of receipts. Each step keeps a receipt that points to the receipt before it:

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

**What Unity Catalog gives you for free:** column-level lineage for Spark DataFrame and SQL workloads across workspaces, plus jobs, notebooks, dashboards and model links. Lineage for UDFs is table-level only, it isn't captured for RDDs, and it isn't kept across renames. The system tables `system.access.table_lineage` and `system.access.column_lineage` hold a rolling 395 days.

**What you add:**

- **Embeddings:** `embed_model`, `embed_model_version` and `embed_hash` on each row (Q50).
- **Index documents:** `doc_version`, `source_delta_version`, `embed_model_version` as retrievable fields.
- **Answer logs:** the answer ID, the retrieved document IDs with their versions, the prompt version and the model deployment. That's enough to reconstruct *why* this product was recommended.
- **Training sets:** created from a pinned Delta version (`VERSION AS OF`) and registered with that version, so the data scientist can reproduce them. Feature tables in Unity Catalog support point-in-time lookups, which prevents future data leaking into training rows.
- **Outside Databricks:** OpenLineage events from Airflow (the OpenLineage provider) and custom Python steps, stored in a lineage table. Unity Catalog's external lineage API (Public Preview) can register external assets, but it doesn't ingest OpenLineage directly; check its current status.

**What great candidates add:**

- They point out that lineage for AI is **runtime lineage** (which documents fed this answer), not only design-time lineage (which tables feed which tables), and that the answer log is the only place it exists.
- They plan retention: answer logs with retrieved IDs are personal data if the chat is identifiable, so they follow the Q42 erasure rules.

**Red flags:**

- "Unity Catalog lineage covers it." It doesn't see inside the index or the chat.
- Training on "latest" tables with no recorded version.

**Interviewer follow-up:** *A wrong price reached the chatbot last Tuesday. Trace it.*

**Answer:** From the answer log: answer ID, time, tool call result with price and its "as of" time, and the serving store row version. From the serving store's sync history: which Delta version of `silver.prices` it came from. From Delta history and Unity Catalog lineage: which pipeline run wrote that version, from which bronze batch, with which source log positions. Each hop is a lookup, not an investigation, if the receipts were written.

**Interviewer follow-up:** *Lineage system tables keep 395 days. The audit window is seven years.*

**Answer:** Copy them daily into `omni.governance.lineage_history`, a Delta table with long retention, and include Delta table history snapshots for gold tables. Seven years of lineage is small next to the data it describes.

---

## Part D · FinOps and reliability

### Q52. Swati shows you a $60K/month data compute bill that climbed from about $22K in four months. Nobody can say why. Walk me through the forensics.

**Short answer:** **Allocate before you optimise.** Pull usage at the finest grain the platform gives you (Databricks billing system tables, Azure Cost Management exports, the Fabric Capacity Metrics app), attribute every line to a workload and an owner through tags, job IDs and warehouse IDs, and rank by spend. Then diagnose the top items by **mechanism**. At OmniRetail, six lines explained all of it: 31 scheduled jobs on all-purpose clusters, a Snowflake X-Large warehouse left with auto-suspend off for two months, full scans because pruning failed, Fabric scaled from F64 to F128 after throttling, idle development SQL warehouses, and planned work that included $6.5K a month of nightly re-embedding. Fix in order of money saved per unit of risk, then install **guardrails** (cluster policies, auto-stop, budgets, statement timeouts, anomaly alerts) so the bill stays fixed.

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

Join to the list-prices system table for an estimate, but take the authoritative money from Azure Cost Management, which reflects OmniRetail's actual contract. Anything without a tag lands in an "unallocated" bucket that Swati reports every week until it's near zero.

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

**Step 4, fix in order.** The first fix is the job-cluster move: low risk, mechanical, and the biggest line. The Snowflake change needs the UK finance team's agreement, because the first query after auto-suspend is slower, which is why the analyst turned it off. The pruning fixes need testing because they change query plans. The full mechanics are in [Chapter 4](#de-spark-internals) and [Chapter 6](#de-warehouse-showdown).

**Step 5, guardrails.** Cluster policies that require tags and auto-termination and block all-purpose compute for jobs; budgets with alerts per cost centre; anomaly alerts on daily spend; a weekly top-10 review. The FinOps "why" is in [Budgets, anomaly alerts and tagging](#az-cost/h-budgets-anomaly-alerts-and-tagging-making-cost-visible).

**What great candidates add:**

- They report **unit cost**, not just total: cost per 1,000 orders processed and cost per dashboard refresh, so growth in the business doesn't read as waste.
- They check for **cost moved, not saved**: turning off a warehouse that then forces users onto a bigger one saves nothing.

**Red flags:**

- Starting with "buy reserved capacity". Committing to waste just makes it cheaper waste.
- Optimising Spark configs before knowing which job costs the money.
- Quoting list prices from memory.

**Interviewer follow-up:** *Engineers say the new cluster policies slow them down. What do you do?*

**Answer:** Make the default path the cheap path: job templates and Declarative Automation Bundles (formerly Databricks Asset Bundles) that already use jobs compute with the right tags, so compliance takes no effort. Offer a fast exception process with an expiry date. If a policy causes real friction for a valid reason, change the policy; guardrails that everyone bypasses are worse than none.

**Interviewer follow-up:** *Three months later the bill creeps up again. How would you have caught it earlier?*

**Answer:** A daily anomaly alert on spend per cost centre and per top job, and a weekly unit-cost trend. A creeping bill is usually one new workload or one changed schedule, and it shows up within days in the per-job view if someone looks every week.

---

### Q53. Bharat wants each domain team to pay for its data platform usage. Design chargeback.

**Short answer:** Start with **showback** and move to **chargeback** only when teams trust the numbers. Allocate **direct costs** from tags, job IDs, warehouses and Fabric workspaces; allocate **shared platform costs** (networking, catalog, the platform team, shared capacity headroom) with a published, simple key; and present **unit costs** each team can influence. Decide the hard cases up front: who pays for a shared gold table (the producer pays to build it, consumers pay for their own queries), and how a shared Fabric capacity is split (by measured capacity-unit consumption per workspace).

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

**Fabric capacities are the tricky part.** A shared F SKU is paid for whether it's used or not, and smoothing spreads a job's consumption across up to 24 hours, so a team's "usage" at 10:00 may come from a job at 02:00. Allocate by consumption over the month, and charge the unused headroom as shared. If one domain dominates, give it its own capacity; that also isolates throttling.

**Why showback first.** In the first two months the numbers will be wrong in places, and charging real money on wrong numbers starts the "chargeback wars". The EA track covers this pattern in [showback vs chargeback](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars), and the unit-economics argument in [unit economics](#ea-finops/h-unit-economics-the-number-that-ends-arguments).

**What great candidates add:**

- They make cost **actionable**: each team's report shows its top 5 jobs and one suggested fix, not just a total.
- They avoid perverse incentives: if consumers pay for every query, they'll copy tables to save money. Price shared gold so reuse is cheaper than copying.

**Red flags:**

- Chargeback in month one with 30% unallocated spend.
- Allocating everything by headcount, which tells nobody what to change.

**Interviewer follow-up:** *Teams start gaming tags. How do you stop it?*

**Answer:** Enforce tags at creation through policy (Azure Policy for resources, cluster and warehouse policies on Databricks), derive ownership from the control table and the job's owner rather than a free-text tag, and audit the top lines monthly. Make the honest path the easy path.

**Interviewer follow-up:** *The AI team says their embedding costs belong to the platform. Who's right?*

**Answer:** The cost follows the decision. The AI team decides what to embed and how often, so it owns the embedding cost. The platform owns the efficiency of the shared pipeline. Showing both lines separately turns an argument into a design review.

---

### Q54. Design a data SLO programme for OmniRetail. Where do you start, and what do you measure?

**Short answer:** SLOs for data measure what **consumers** experience: **freshness** (is it ready by when they need it), **completeness** (is all of it there), **correctness** (does it pass the checks that matter) and **availability** (can they query it). Start with the **few data products that matter most** (`gold.fact_sales` for the 7:00 AM dashboard, the product search index, the loyalty points balance), agree targets with their consumers, measure from the consumer side, give each an error budget, and decide in advance what happens when the budget is spent. Encode targets in the data contract so they're versioned and owned.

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
| `gold.fact_sales` | Shubhangi's 7:00 AM executive dashboard | Ready time; drift vs source control totals; blocking checks | Checked by 06:30 on 99% of days, with zero drift |
| `products-v2` index | Abhay's chatbot | End-to-end searchable lag from the canary (Q49) | 99% of price and stock changes within 5 minutes; description edits within 60 minutes |
| Loyalty points balance | App and stores | Balance lag after a purchase | 99% within 5 minutes |

**Measure from the outside.** Freshness is when the table was **ready for consumers**, recorded by a readiness flag the pipeline writes after its checks pass, not the time the job started. Completeness compares to source control totals (Q40). Correctness counts only **blocking** checks. Lakeflow pipeline expectations (`expect_or_fail`), Fabric materialized lake view constraints (`ON MISMATCH FAIL`), dbt tests and Databricks data quality monitoring (anomaly detection for freshness and completeness) all feed one `ops.slo_events` table.

**Alert on deadlines, not failures.** Airflow 3 replaced SLAs with Deadline Alerts; Lakeflow Jobs and ADF have their own run-duration alerts. The alert that matters is "fact_sales won't be checked by 06:30", raised early enough to act, not "a task failed", which might be retried successfully.

**Error budget policy.** If a product burns its budget in a quarter, new feature work on its pipeline pauses until the reliability fixes land. Bharat signs this policy, because it's a trade between features and reliability that only the business can make. The broader SLO discipline is covered in the [Observability and SRE track](#sre-story).

**What great candidates add:**

- They put SLOs **in the contract** (ODCS has fields for service levels), so producers and consumers agree in writing.
- They keep the number of SLOs small. Ten honest SLOs beat 500 table-level alerts nobody reads.

**Red flags:**

- "Every table gets an SLO." Alert fatigue arrives in week two.
- Measuring job success instead of data readiness.
- Targets set by the platform team alone.

**Interviewer follow-up:** *The budget for `fact_sales` is spent in February. Sales wants a new metric next week. What happens?*

**Answer:** The policy says reliability first, and Bharat agreed it in advance, so the new metric waits unless he grants an exception. In practice, I'd show the late-day causes and the fix plan, estimate when the budget recovers, and offer the metric as a separate, non-SLO table if it doesn't touch the critical path.

**Interviewer follow-up:** *Why 99% and not 99.9%?*

**Answer:** Because the consumer said one late morning a quarter is acceptable if they're told before 07:00, and 99.9% would need a second region and on-call coverage that costs more than the late mornings. The target should be the cheapest one the consumer is happy with.

---

### Q55. Run the postmortem for the original 6:00 AM incident: the nightly job crashed, an on-call retry duplicated a day of sales, and the executives saw Sunday at twice its real value.

**Short answer:** Run it **blameless**: the system allowed it, so the system gets fixed. Build the timeline from logs, state the impact in business terms, and find **contributing factors**, not a root-cause villain. At OmniRetail: a non-idempotent `INSERT` load, no readiness gate between the load and the dashboard, a failure alert by email that nobody acted on, no freshness or "as of" indicator on the dashboard, and a runbook that said "rerun from step 1". Actions, each with an owner and date: idempotent loads, a readiness flag that the dashboard checks, paging on deadline risk, a freshness banner on the dashboard, and a runbook. Then follow up until each action is closed.

**Full answer:**

The night, reconstructed from SQL Agent history, logs and the dashboard's refresh log:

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

**Impact**, stated for the business: the executive dashboard had no Sunday until 07:55, then showed Sunday at $8.2M instead of $4.1M until finance confirmed the real figure by lunch; by 08:30 screenshots had reached two Slack channels and the CEO; one decision (a promotion budget call) was delayed by a day; no external reporting was affected.

**Contributing factors** (each a system property, not a person):

| Factor | Why it mattered |
|---|---|
| Loads used plain `INSERT` with no delete-then-insert or MERGE | Any retry duplicates |
| The procedure ran out of tempdb space on promotion volume | Sunday was the first day of a promotion, and nothing sized or tested the job for it |
| No readiness gate | The dashboard refreshed on a timer, whatever state the data was in |
| Alert by email to a shared mailbox | Nobody acted on it for 40 minutes |
| A runbook that said "rerun from step 1" | The operator did exactly what it said; the procedure had been split in two to limit log growth, so a rerun was no longer safe |
| No freshness indicator | Viewers couldn't tell the numbers were suspect |

Dinesh Lokhande wrote these jobs six years earlier, and they ran reliably for a long time on a smaller business. In the review he was the person who knew the most about how they worked, and he co-owned half the actions. That's what blameless looks like in practice.

**Actions:**

| Action | Owner | Due |
|---|---|---|
| Idempotent loads: `replaceWhere` by business date or MERGE on keys | Vrushali Dandekar | Week 2 |
| Readiness flag written after checks; dashboard refresh triggered by it | Shubhangi Nerurkar and Vrushali | Week 3 |
| Page on deadline risk at 06:15, not email on failure | Vrushali | Week 1 |
| "Data as of" and completeness banner on the dashboard | Shubhangi | Week 2 |
| Land raw files in bronze first, so a rerun never needs the source or tempdb again | Dinesh and you | Week 2 |
| Rewrite the rerun runbook, linked from the page | Dinesh Lokhande | Week 1 |

The idempotent rewrite, in Spark SQL:

```sql
INSERT INTO omni.gold.fact_sales
REPLACE WHERE sale_date = DATE'2026-11-30'
SELECT * FROM omni.silver.sales_for_gold WHERE sale_date = DATE'2026-11-30';
```

Run it once or five times; the day is the same.

**What great candidates add:**

- They separate **detection**, **mitigation** and **prevention** actions, and fix detection first because it's cheapest.
- They agree with Shubhangi **in advance** what the dashboard does when data isn't ready: show yesterday's figures with a clear "not yet updated" banner rather than partial ones.

**Red flags:**

- "Human error" as the root cause.
- Actions with no owner or date, or a postmortem nobody revisits.
- Adding more retries to a non-idempotent job.

**Interviewer follow-up:** *Would you rather the dashboard be late or wrong?*

**Answer:** Late, clearly labelled, every time, for executive numbers. A late dashboard costs an hour; a wrong one costs trust, which takes months to rebuild. But that's Shubhangi's call as the product owner, and the right move is to agree it before the next incident, not during it.

**Interviewer follow-up:** *How do you know the actions worked?*

**Answer:** The SLO from Q54 measures it: the checked-by-06:30 rate and zero reconciliation drift. And a game day: in a test environment, kill the job mid-load, let the on-call follow the runbook, and confirm the result is correct and the dashboard shows the right banner.

---

### Q56. Stores in the UK lose connectivity for up to three days and then upload their sales. E-commerce events arrive minutes late. Design OmniRetail's pipelines for late data.

**Short answer:** Decide **how late is late** per data product, separate **event time** from **processing time** everywhere, and never silently drop late records. In streaming, use **watermarks** sized to the lateness you'll wait for, and route anything later to a **late-arrivals table**. In batch, recompute a **restatement window** (for example the last 7 days) idempotently on every run, so a store that uploads three days late corrects its days automatically. Mark each period's **completeness** (which stores have reported) and publish numbers as **provisional** until a period is closed, after which late data becomes an **adjustment** in the current period. For dimensions, use **inferred members** so a sale for an unknown customer or product still loads.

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

**Streaming side.** For the e-commerce clickstream feeding intraday dashboards:

```python
from pyspark.sql import functions as F

orders = (spark.readStream.table("omni.silver.ecom_orders_stream")
    .withWatermark("event_time", "30 minutes")
    .dropDuplicatesWithinWatermark(["order_id"]))

per_15m = (orders.groupBy(F.window("event_time", "15 minutes"), "channel")
                 .agg(F.sum("amount").alias("revenue")))
```

Records within the 30-minute threshold are always processed; later ones may be dropped by the aggregation, which is why the raw stream is also landed to silver unfiltered, so the batch layer can catch up. With several input streams, the global watermark follows the slowest by default, which is what you want for correctness.

**Batch side.** The daily gold build recomputes the last 7 business days for every run with `REPLACE WHERE sale_date >= current_date() - 7`. A store that comes back online on day 3 uploads its sales, and the next run restates those days. That window is a **contract**: Shubhangi's dashboard labels the last 7 days "provisional". It sits on top of [Chapter 5](#de-delta-streaming)'s hourly restatement of the last 48 hours for the store-pulse stream, which covers outages of a few hours; the daily 7-day window covers outages of up to three days.

**Completeness.** A small table `ops.store_reporting_status` records, per store and day, whether sales have been received and closed. The dashboard shows "176 of 182 UK stores reported" for recent days. That single number prevents most of the "why did yesterday's revenue change?" questions.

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

**After close.** Once finance closes November, November's numbers don't move. A store that uploads November sales in December creates **adjustment rows** dated to December with a reference to the original date. That's how accounting already works, and it keeps closed reports reproducible.

**Late-arriving dimensions.** A sale arrives for a loyalty member who isn't in `silver.dim_customer` yet. Insert an **inferred member** (the key, with placeholder attributes flagged as inferred), load the sale against it, and let the SCD2 process overwrite the placeholder when the real record arrives, as a Type 1 correction on the inferred row rather than a new history row. This is the Kimball pattern and avoids both dropped facts and orphaned keys. (Chapter 1's first gold build used the simpler unknown member, `customer_sk = -1`, and re-keyed on the next restatement; inferred members remove that step.)

**What great candidates add:**

- They state the **cost** of the restatement window: recomputing 7 days daily costs compute, so size it from the measured lateness distribution, not a guess.
- They distinguish **CDC lateness** (solved by log positions, Q40) from **event-time lateness** (solved by windows and restatement).

**Red flags:**

- Using processing time for business metrics.
- A watermark of three days on a streaming aggregation, which holds three days of state in memory.
- Silently dropping late records.

**Interviewer follow-up:** *What happens if you set the watermark too small or too large?*

**Answer:** Too small and more events are late, so intraday numbers undercount until the batch restates them. Too large and state grows, memory and checkpoint sizes rise, and results are emitted later. I'd size it at a high percentile of observed lateness for the streaming use case, and let batch restatement handle the tail.

**Interviewer follow-up:** *A store comes back after two weeks offline. Your restatement window is 7 days.*

**Answer:** The records still land in silver and the late-arrivals table, so nothing is lost. A targeted backfill job restates just that store's days, triggered by the completeness table showing a gap being filled outside the window. If any of those days are in a closed period, they become adjustments.

---

## Rapid-fire round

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

At principal level, your questions are part of the assessment:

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
| 9 | This page | Q55 as a full mock postmortem with a friend playing Bharat |

Related tracks: the Databases track for [CDC and migrations](#db-cloud-migrations), the Messaging track for [delivery semantics](#messaging-delivery), Enterprise Architecture for [data governance](#ea-data-ai) and [FinOps](#ea-finops), and Security for [managed identity](#sec-managed-identity), which every pipeline in this page should use instead of secrets.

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
- Delta Lake releases (4.0 to 4.4.1): https://github.com/delta-io/delta/releases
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
