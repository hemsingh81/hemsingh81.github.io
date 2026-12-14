---
title: Interview bank · Tier 1, ELT, medallion, ADF basics, SCD and ingestion
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: Sixteen foundation data engineering questions, from ETL vs ELT, batch vs streaming, the medallion layers and idempotent loads to MERGE, SCD types, star schemas, watermark loads, CDC, Azure Data Factory components, integration runtimes, triggers, Parquet vs Delta, partitioning and data quality, each with a short answer, a full OmniRetail answer, red flags and interviewer follow-ups.
---

## In short

This is part 1 of the Data Engineering and Data Platforms interview bank: **Q1–Q16, the foundations**. These are the questions that open almost every data engineer, analytics engineer and data platform loop. What is the difference between ETL and ELT? When is streaming worth it? What belongs in bronze, silver and gold? Why did a retry double a day of sales? How do MERGE and SCD Type 2 really work? How do you pull changes out of a production database without hurting it? What are the moving parts of Azure Data Factory, and why does a self-hosted integration runtime exist at all?

Every answer is anchored in **OmniRetail Data**, the data team of a US and UK omnichannel retailer with stores, e-commerce, a loyalty programme and a customer-service chatbot. You joined as the principal data platform architect in week 1, the week the nightly SQL Server reporting jobs crashed at **6:00 AM**, a retry duplicated a day of sales, and nobody in the room could agree on what "revenue" meant. Each question shows how a strong candidate explains the mechanism, the trap and the fix, using that story.

> **Aha!** Tier 1 questions are not "easy" questions. They are *floor* questions. An interviewer who hears "we make it idempotent by being careful not to run it twice" or "SCD Type 2 means we keep a history table" will quietly mark down every later answer, because your floor has a hole in it.

## How to use this bank

### How answers are scored

At this level, interviewers are not checking whether you can recite documentation. They listen for five things:

| What they score | What it sounds like when you get it right |
|---|---|
| **Precision** | You use the words exactly: "the grain is one row per order line", "the watermark is captured before the read", "Delta is a table format, not a file format". |
| **Mechanism** | You can say what happens underneath: which files are rewritten, which log is read, which lock is taken. |
| **Failure first** | You say how the pipeline breaks (retry, late row, schema change, deleted row) before you describe the fix. |
| **Trade-offs** | You know when a pattern is overkill: not every table needs CDC, not every source needs three layers. |
| **Platform mapping** | You name the real Azure, Databricks or Fabric feature you would use, and hedge what changes often. |

### The answer framework

Use the same five beats for almost every question:

```mermaid
flowchart TB
  D["1 · Define<br/>One precise sentence, no buzzwords"]
  M["2 · Mechanism<br/>Files, logs, keys and locks underneath"]
  F["3 · Failure<br/>Retry, late data, deletes, schema drift"]
  X["4 · Fix and trade-off<br/>The pattern, and what it costs"]
  P["5 · Platform<br/>The ADF, Databricks or Fabric feature you would use"]
  D --> M --> F --> X --> P
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q16 | ELT, medallion, idempotency, MERGE, SCD, star schemas, watermarks, CDC basics, ADF basics, Parquet vs Delta, partitioning and data quality |
| [Tier 2](#de-interview-tier2) | Q17–Q38 | Metadata-driven ADF, Spark skew, AQE, spill, small files, the Delta log, liquid clustering, streaming, Unity Catalog, Snowflake, Fabric capacity and dbt |
| [Tier 3](#de-interview-tier3) | Q39–Q56 | CDC at scale, platform trade-offs, vector sync and data FinOps |

```mermaid
quadrantChart
  title Where OmniRetail's Tier 1 problems sat in week 1
  x-axis Rare in practice --> Common in practice
  y-axis Low impact --> High impact
  quadrant-1 Fix first
  quadrant-2 Design out
  quadrant-3 Monitor
  quadrant-4 Hygiene
  Non-idempotent retries: [0.85, 0.90]
  Hourly full table scans: [0.80, 0.78]
  Missed hard deletes: [0.70, 0.72]
  Silent schema drift: [0.55, 0.85]
  No agreed revenue definition: [0.65, 0.68]
  Small files: [0.75, 0.40]
  Over-partitioned tables: [0.45, 0.35]
```

Keep the [cheat sheet](#de-cheatsheet) open while you practise. For the story behind every answer, start with [the OmniRetail Data story](#de-story).

> **Try this yourself:** for each question, answer the interviewer follow-ups first, before you read the full answer. If you can handle the follow-ups, you own the topic. If you can't, the full answer tells you which mechanism you were missing.

---

## Foundations: moving data and keeping it honest

### Q1. What is the difference between ETL and ELT, and why did ELT become the default?

**Short answer:** In **ETL** (extract, transform, load) you transform data on a separate engine *before* it reaches the target, so only the cleaned result lands. In **ELT** (extract, load, transform) you land the data **raw** in cheap storage first, then transform it **inside** the target platform with SQL or Spark. ELT became the default because cloud object storage is cheap, compute is elastic and separate from storage, and keeping the raw copy means you can **re-run any transformation without going back to the source**. ETL still has a place when data must be cleaned or masked before it is allowed to land, or when the target is small and cannot do heavy transforms.

**Full answer:**

The analogy: ETL is a chef who peels and chops vegetables at the market and carries only the prepared dish home. If the recipe changes, you go back to the market. ELT is a chef who carries the whole bag of groceries home and puts it in the fridge. If the recipe changes, you open the fridge.

**OmniRetail's week-1 crisis:** Dinesh Lokhande's nightly chain was classic ETL, and it had served the company for six years. A cron job on a Linux VM exported yesterday's orders from Azure SQL to CSV files at 01:00, and a SQL Agent job called `NightlySalesRollup` loaded them into staging on a reporting SQL Server, then ran a 2,400-line stored procedure that cleaned, joined and aggregated them into `rpt.DailySales`. Only the summary was kept. When the procedure ran out of tempdb space at 05:52 and failed at 06:00, there was no raw, reusable layer to restart from, so the runbook said to rerun the whole chain from step 1. Shubhangi Nerurkar's 7:00 AM executive dashboard had no Sunday.

```mermaid
flowchart LR
  subgraph Before ["Week 1, ETL on a reporting server"]
    S1["Azure SQL Database<br/>orders"] --> P1["Cron CSV export<br/>and SQL Agent staging"]
    P1 --> R1["Reporting SQL Server<br/>2,400-line procedure,<br/>rpt.DailySales only"]
  end
  subgraph After ["Month 1, ELT on the lakehouse"]
    S2["Azure SQL Database<br/>orders"] --> ADF["Azure Data Factory<br/>copy, no logic"]
    ADF --> BR["Azure Data Lake Storage<br/>bronze, raw and replayable"]
    BR --> DBX["Azure Databricks<br/>SQL and PySpark transforms"]
    DBX --> GD["gold.fact_sales<br/>business-ready"]
  end
```

| | ETL | ELT |
|---|---|---|
| Where the transform runs | A separate engine: an ETL server, SSIS, a script | Inside the target: Databricks, Fabric, Snowflake, a warehouse |
| What lands | Only the transformed result | The raw data first, then the transformed layers |
| Re-running a changed transform | Re-extract from the source | Re-read the raw layer |
| Load on the source | Repeated on every re-run | Once per change |
| Who can write transforms | Engineers who own the ETL tool | Anyone who writes SQL, often with dbt |
| Main risk | Lost data when the transform fails | Raw sensitive data sitting in the lake; a swamp of unowned raw tables |

A minimal ELT step in Databricks: land first, then transform with SQL.

```python
# Load: copy raw files into bronze as they arrive, with no business logic
raw = (spark.read.format("parquet")
       .load("abfss://bronze@stomnilakeprod.dfs.core.windows.net/sales/orders/ingest_date=2026-12-01/"))
raw.write.mode("append").saveAsTable("omni.bronze.orders_raw")
```

```sql
-- Transform: inside the platform, re-runnable at any time from bronze
CREATE OR REPLACE TABLE omni.silver.orders AS
SELECT CAST(order_id AS BIGINT)            AS order_id,
       CAST(store_id AS INT)               AS store_id,
       UPPER(TRIM(channel))                AS channel,
       CAST(order_ts AS TIMESTAMP)         AS order_ts,
       CAST(net_amount AS DECIMAL(18, 2))  AS net_amount
FROM omni.bronze.orders_raw
WHERE order_id IS NOT NULL;
```

> 🔗 **Deep dive:** [Chapter 1 · ETL vs ELT, batch vs streaming and the medallion architecture](#de-elt-medallion) tells the full 6:00 AM story. System Design covers the same idea from the service side in [blobs, search and data pipelines](#sd-data-pipelines/h-part-c-batch-versus-stream-processing).

**What great candidates add:**
- Most real platforms are **EtLT**: a small "t" at ingestion (type casting, hashing or tokenising personal data, adding load metadata such as `_ingest_ts` and `_source_file`), then the big "T" inside the platform.
- ELT moves the cost from the network and the source to **storage and platform compute**, so it needs FinOps discipline: retention rules on bronze, and no "transform everything every night" jobs.
- The raw layer is a **replay buffer**, not a dumping ground. Every raw table still needs an owner, a retention period and an access policy.

**Red flags:**
- "ELT means we don't transform the data."
- "ETL is legacy, so we never transform before loading." (Then where does the personal data masking happen?)
- Treating ELT as a tool choice ("we use dbt, so we do ELT") rather than a decision about *where* the transform runs.

**Interviewer follow-up:** *Kalpana Bhonsle, the governance lead, says customer emails and phone numbers must never land in the lake in clear text. Does ELT still work?*

**Answer:** Yes, as EtLT. You do the one transform that must happen before landing during ingestion: hash or tokenise the direct identifiers in the copy step, or write them to a separate, tightly restricted bronze table that only the identity-resolution job can read. Everything else stays ELT. In Unity Catalog you add column masks or attribute-based policies on the remaining sensitive columns, and you set a short retention on any raw table that still holds personal data. The principle is: transform before landing only what the law or policy requires, and nothing more.

**Interviewer follow-up:** *When would you still choose classic ETL?*

**Answer:** Three cases. First, when the target cannot do the work: a small operational database or a SaaS API that only accepts clean records (reverse ETL is ETL by nature). Second, when regulation forbids the raw data from landing at all. Third, when the transform massively reduces volume at the edge, for example aggregating high-frequency device readings before they cross an expensive or slow link. Outside those cases, landing raw first is cheaper to operate because every fix becomes a re-run, not a re-extract.

---

### Q2. Batch vs streaming: how do you decide, and what is micro-batch?

**Short answer:** **Batch** processes a bounded set of data on a schedule (every night, every hour). **Streaming** processes an unbounded flow continuously, with latency measured in seconds or less. **Micro-batch**, the default in Spark Structured Streaming, sits in between: the engine treats the stream as an ever-growing table and processes the new rows in small, frequent batches. The decision is about **latency the business needs versus cost and complexity**: streaming adds event-time handling, late data, state, checkpoints and always-on compute. Choose streaming when a decision changes within minutes; otherwise batch.

**Full answer:**

The analogy: batch is the post office delivering once a day. Streaming is a courier who brings each letter the moment it is posted. Micro-batch is a courier who does a round every 30 seconds with whatever has arrived.

At OmniRetail, the decision falls out of the use cases:

| Use case | Freshness the business really needs | Choice |
|---|---|---|
| Executive sales dashboard at 7:00 AM | Yesterday, complete and correct | Nightly batch, with an hourly refresh for the current day |
| Store replenishment | Within an hour | Hourly batch or incremental streaming with `availableNow` |
| Stock levels and prices for Abhay's chatbot | Minutes, or it quotes yesterday's prices | Streaming from CDC |
| Fraud signals on online payments | Seconds | Streaming, possibly real-time mode |

```mermaid
flowchart LR
  N["Nightly batch<br/>hours"] --> H["Hourly batch<br/>under an hour"]
  H --> MB["Micro-batch streaming<br/>seconds to minutes"]
  MB --> RT["Real-time mode<br/>milliseconds"]
```

The important insight for Structured Streaming: the same query can run as a stream or as a scheduled incremental batch, depending only on the **trigger**. The checkpoint remembers what has already been processed, so a job that runs once an hour with `availableNow` processes only new data and then stops, which costs far less than an always-on cluster.

```python
orders = (spark.readStream.table("omni.bronze.orders_raw")
          .selectExpr("CAST(order_id AS BIGINT) AS order_id", "store_id", "channel",
                      "CAST(order_ts AS TIMESTAMP) AS order_ts", "net_amount"))

# Incremental batch: process everything new, then stop. Schedule it hourly.
(orders.writeStream
   .option("checkpointLocation", "abfss://silver@stomnilakeprod.dfs.core.windows.net/_checkpoints/orders")
   .trigger(availableNow=True)
   .toTable("omni.silver.orders_stream"))

# Continuous micro-batches every 30 seconds: same code, different trigger.
# .trigger(processingTime="30 seconds")
```

For sub-second needs, real-time mode for Structured Streaming went GA on Databricks on 2026-03-19 (DBR 16.4 and later). It has real limits: Kafka-style sources and sinks only (Event Hubs through the Kafka endpoint), no Delta source or sink, and no `foreachBatch`, so check the current docs before you promise it.

> 🔗 **Deep dive:** [Chapter 5 · Delta Lake, Unity Catalog and streaming pipelines](#de-delta-streaming) covers event time, watermarks and checkpoints. For brokers and delivery semantics, see [Kafka and Azure Event Hubs](#messaging-kafka).

**What great candidates add:**
- "Streaming" is a **latency decision**, not a technology. Kafka with a nightly consumer is batch; a SQL query scheduled every minute is close to streaming.
- Streaming forces you to answer questions batch hides: **event time vs processing time**, how late data can arrive, and what "exactly once" means end to end.
- The **Kappa** idea (one streaming code path, replay the log to rebuild) versus **Lambda** (separate batch and speed layers). With Delta and `availableNow`, many teams get one code path without paying for always-on compute.

**Red flags:**
- "We should make everything real-time."
- "Streaming means Kafka."
- No mention of cost: an always-on cluster for data that is read once a day.

**Interviewer follow-up:** *Shubhangi asks for a "real-time" executive dashboard. What do you ask before you build anything?*

**Answer:** Three questions. What decision will someone make differently if the number is five minutes old instead of an hour old? Who looks at it, and how often? And what does a wrong number cost compared with a late one? Usually the honest answer is "hourly is fine, but it must be right at 7:00 AM". Then I agree a **freshness SLO** (for example, data no more than 60 minutes old during trading hours) and build an hourly incremental job, not an always-on stream.

**Interviewer follow-up:** *What does `availableNow` give you that a plain batch read does not?*

**Answer:** State. A plain batch read has no memory, so you have to build your own watermark to avoid re-reading old data. `availableNow` uses the streaming checkpoint to know exactly which files or table versions were already processed, processes all new data (in several micro-batches if needed, respecting rate limits), and stops. You get incremental, exactly-once processing into Delta with batch-style scheduling and cost. It replaced the deprecated `Trigger.Once`.

---

### Q3. Explain the medallion architecture. What goes in bronze, silver and gold?

**Short answer:** Medallion is a layering convention for a lakehouse. **Bronze** holds data as ingested: raw, append-only, with load metadata, so you can replay anything. **Silver** holds cleaned, validated, deduplicated and conformed data, usually one table per business entity (orders, customers, products), with an enforced schema. **Gold** holds business-level, consumption-ready data: star schemas, aggregates and features for BI, reporting and ML. Databricks calls it "a recommended best practice but not a requirement"; Fabric calls it "the recommended design approach". The value is not the names. It is the **contract** each layer gives its readers.

**Full answer:**

The analogy: a water treatment plant. Bronze is the reservoir: everything that came in, untouched, so you can test it again later. Silver is the treated water: filtered and safe. Gold is bottled water with a label: packaged for a specific use.

```mermaid
flowchart LR
  SQL["Azure SQL Database<br/>orders and inventory"] --> ADF["Azure Data Factory"]
  PG["Azure Database for PostgreSQL<br/>loyalty"] --> ADF
  ERP["On-premises ERP<br/>SQL Server"] --> ADF
  ADF --> B["bronze<br/>raw, append-only"]
  B --> S["silver<br/>clean, deduplicated, conformed"]
  S --> G["gold<br/>fact_sales, dimensions, aggregates"]
  G --> PBI["Power BI<br/>7:00 AM dashboard"]
  G --> AI["Azure AI Search<br/>chatbot index"]
```

At OmniRetail the layers have fixed homes: the ADLS Gen2 account `stomnilakeprod` with containers `bronze`, `silver` and `gold`, and the Unity Catalog catalog `omni` with schemas of the same names.

| Layer | What goes in | Rules OmniRetail enforces | Who reads it |
|---|---|---|---|
| **bronze** | Raw rows and files exactly as received, plus `_ingest_ts`, `_source_system`, `_source_file`, `_batch_id` | Append-only; no business logic; schema-on-read with a rescued-data column; short retention for personal data | Platform engineers and pipelines only |
| **silver** | One table per entity: `silver.orders`, `silver.dim_customer` (SCD2), `silver.products` | Typed and validated; deduplicated on business keys; contracts enforced; quarantine for bad rows | Engineers, analysts, data scientists |
| **gold** | `gold.fact_sales`, conformed dimensions, daily aggregates, features | Declared grain; agreed metric definitions; documented owner; tested | BI, executives, the chatbot, ML |

**How the layers fixed the week-1 schema crisis.** A marketplace supplier inserted a `loyalty_points` column into the middle of its CSV feed. Dinesh's loader mapped columns by position, so discounts landed in the tax column, and its nightly 90-day reload quietly rewrote ninety days of history. With medallion, the raw rows still sit in bronze untouched. Silver's schema check stops the bad batch at the gate. After the fix, you rebuild silver and gold for the affected days **from bronze**, without touching production.

> **Watch out!** "Gold" does not mean "copy of silver with a new name". If gold tables do not have a declared grain, an owner and agreed metric definitions, you have three copies of the same mess and three storage bills.

**What great candidates add:**
- Layers are **quality contracts**, not folders. Each layer promises something to its readers: bronze promises completeness, silver promises correctness, gold promises meaning.
- Fabric options: a lakehouse per layer, or lakehouses for bronze and silver with a warehouse for gold. Microsoft recommends a workspace per layer, shortcuts in bronze instead of copies, and materialized lake views to build silver and gold declaratively.
- Access differs per layer. Bronze often holds the most sensitive data, so it gets the tightest access, not the loosest.
- Not every source needs three hops. A small reference list can go straight to silver; a "platinum" or seventh layer is usually a smell.

**Red flags:**
- "Users query bronze because it has everything."
- Deduplicating in gold, so every gold table deduplicates differently.
- Medallion as a naming scheme with no rules about what each layer guarantees.

**Interviewer follow-up:** *Where exactly do you deduplicate, and why there?*

**Answer:** In the bronze-to-silver step, once, on the business key, keeping the latest version by a deterministic order (for example `ORDER BY _source_lsn DESC, _ingest_ts DESC`). Doing it in silver means every gold table and every consumer inherits the same answer. Doing it in bronze would destroy the raw evidence you need to replay or audit; doing it in gold means five teams write five slightly different dedup rules.

**Interviewer follow-up:** *Bharat Ketkar, the CDO, asks why the storage bill went up when you "just reorganised folders". What do you tell him?*

**Answer:** That medallion stores the same facts more than once on purpose, because cheap storage buys cheap recovery and fast reads. Then I show the levers: bronze retention (keep raw for, say, 90 days unless a regulation requires more, with old files moved to a cooler tier), compressed Delta in silver and gold, VACUUM on a schedule, and no gold tables nobody reads. The trade is a known storage cost against the unknown cost of another 6:00 AM failure with no raw copy.

---

### Q4. What does "idempotent" mean for a data pipeline, and how do you make a load idempotent?

**Short answer:** A load is **idempotent** if running it twice (or ten times) with the same input leaves the target in the same state as running it once. Pipelines retry: schedulers retry failed tasks, people re-run jobs, events are delivered at least once. So every write must be safe to repeat. The main patterns: **replace a whole slice** (overwrite the partition or date range the batch owns, `replaceWhere` in Delta), **upsert on a business key** with `MERGE`, **record a batch identity** so a repeat is detected and skipped (Delta's `txnAppId` and `txnVersion`), and **delete-then-insert inside one transaction**. Plain `INSERT INTO ... SELECT` with no key is the classic non-idempotent load.

**Full answer:**

The analogy: a light switch versus a doorbell. Pressing "on" twice leaves the light on: idempotent. Pressing the doorbell twice rings twice: not idempotent. Every pipeline write should behave like the switch.

**OmniRetail's week-1 crisis:** the `NightlySalesRollup` stored procedure began with a plain `INSERT INTO rpt.DailySales SELECT ...` from staging. On Monday it committed the whole of Sunday's insert, then ran out of tempdb space on the next step (the online-channel summary) and failed at 06:00. The runbook said "rerun from step 1", so at 06:40 the night operator did. The rerun inserted everything again, and at 07:55 the dashboard showed Sunday at **$8.2M** when the real figure was **$4.1M**. Dinesh's procedure was not careless; it was safe while it ran as one transaction, and it stopped being safe when someone split it in two to limit log growth.

```mermaid
sequenceDiagram
  participant Op as Night operator
  participant Job as NightlySalesRollup
  participant Fact as rpt.DailySales
  Job->>Fact: INSERT store sales for Sunday
  Fact-->>Job: committed
  Job->>Fact: INSERT online sales for Sunday
  Note over Job: Out of tempdb space, the job fails at 06.00
  Op->>Job: 06.40 rerun from step 1
  Job->>Fact: INSERT store and online sales for Sunday again
  Note over Fact: Sunday shows 8.2M dollars, the real figure is 4.1M
```

The fix depends on the shape of the data:

| Pattern | Use when | Delta or SQL tool |
|---|---|---|
| **Replace the slice** | The batch owns a whole date or partition | `replaceWhere`, `INSERT OVERWRITE ... PARTITION`, or `DELETE` + `INSERT` in one transaction |
| **Upsert on a key** | Rows can be updated; batches overlap | `MERGE` on the business key, with a deduplicated source |
| **Batch identity** | Appends from a stream or a retried task | `txnAppId` + `txnVersion` on Delta writes; a processed-batches table |
| **Staging and swap** | Full rebuilds of a table | Build `fact_sales_new`, validate, then swap names or `CREATE OR REPLACE` |

```python
# Replace exactly the day this run owns. Running it twice gives the same table.
day = "2026-12-01"
daily = spark.table("omni.silver.orders").where(f"order_date = DATE'{day}'")
(daily.write.format("delta")
   .mode("overwrite")
   .option("replaceWhere", f"order_date = DATE'{day}'")
   .saveAsTable("omni.gold.fact_sales"))
```

```python
# Appends that must not repeat on retry: Delta skips a write whose
# (txnAppId, txnVersion) pair it has already committed.
(batch_df.write.format("delta").mode("append")
   .option("txnAppId", "pos_loader")
   .option("txnVersion", batch_number)   # a monotonically increasing number per batch
   .saveAsTable("omni.bronze.pos_events"))
```

> 🔗 **Deep dive:** the same rule applies to message consumers. The Messaging track explains idempotency keys and "already processed" stores in [idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless).

**What great candidates add:**
- **Exactly once is an end-to-end property**: at-least-once delivery plus an idempotent sink. Structured Streaming into Delta gets it from the checkpoint plus the Delta log.
- Idempotency must be **deterministic**: the same input must produce the same rows. `current_timestamp()` in a key, or `row_number()` without a full tie-breaker, breaks it quietly.
- Side effects are the hard part. A pipeline that also sends emails or calls an API needs its own dedup key for that call, or a retry emails customers twice.
- The run must be parameterised by the **logical date** it processes, not "today", so a retry next morning still processes yesterday.

**Red flags:**
- "We make sure it only runs once." (The scheduler, the network and the person on call will disagree.)
- `INSERT INTO fact SELECT ...` with no key and no slice.
- Relying on "the job failed, so nothing was written". Partial commits are the whole problem.

**Interviewer follow-up:** *Is MERGE always idempotent?*

**Answer:** No. Two traps. First, if the update is relative, such as `SET qty = t.qty + s.qty`, a second run adds the quantity again; the update must set absolute values from the source. Second, if the source contains two rows for the same key, Delta fails with a "multiple source rows matched" error, or on some engines the result depends on row order. Deduplicate the source on the key first, with a deterministic tie-breaker, and set values, never increments.

**Interviewer follow-up:** *A Structured Streaming job writes to Delta with `foreachBatch` and a MERGE. The cluster dies mid-batch and restarts. What happens?*

**Answer:** The checkpoint records which micro-batch was in flight, so the restarted query re-runs that same batch with the same `batch_id`. If the MERGE had already committed, it runs again. A MERGE that sets absolute values on a deduplicated source is naturally idempotent, so the result is the same. For appends inside `foreachBatch`, pass `txnAppId` (a stable string for this query) and `txnVersion` (the `batch_id`) so Delta skips the duplicate commit. If you ever start a new checkpoint, change the `txnAppId`, or Delta will skip batches it thinks it has seen.

**Interviewer follow-up:** *Dinesh asks, kindly, why his job worked for six years if it was "wrong".*

**Answer:** Because nothing failed halfway through the insert for six years: the procedure ran as one transaction until it was split to limit log growth, and volumes were small enough that the job finished long before anyone looked. The design assumed a reliable world. The new platform assumes failure at every step, so retries are a normal event instead of an incident. That's a change in the environment, not a judgement on the person who built what the business needed at the time.

---
## Loading and modelling: MERGE, SCD and the star schema

### Q5. How does MERGE work, and what goes wrong with it in production?

**Short answer:** `MERGE` (an upsert) compares a **source** set with a **target** table on a join condition and, in one atomic statement, updates the matched rows (`WHEN MATCHED`), inserts the new ones (`WHEN NOT MATCHED`) and optionally deletes target rows the source no longer has (`WHEN NOT MATCHED BY SOURCE`). In Delta Lake it is a transaction: it finds the files that contain matching rows, writes new versions of them (or marks rows with deletion vectors), adds new files for inserts, and commits all of it as one log entry. The production problems are a **non-unique source**, a **full scan of the target** because nothing prunes files, and a careless `NOT MATCHED BY SOURCE DELETE` on an **incremental** source.

**Full answer:**

The analogy: a teacher updating the class register from a pile of change slips. For each slip, find the pupil. If they exist, correct their details; if not, add them. If the pile is the complete class list, cross out anyone not on it. If the pile is only today's slips, crossing out everyone missing would empty the register.

```mermaid
flowchart TB
  SRC["Source batch<br/>deduplicated on order_id"] --> J["Join to target<br/>on order_id plus pruning predicate"]
  J --> M{"Matched?"}
  M -->|"yes, values changed"| U["Rewrite affected files<br/>or add deletion vectors"]
  M -->|"no"| I["Write new files<br/>for inserted rows"]
  U --> C["One commit in _delta_log"]
  I --> C
```

OmniRetail's silver orders upsert, written the safe way:

```sql
-- 1. Deduplicate the source: one row per key, latest change wins, deterministic tie-break
CREATE OR REPLACE TEMP VIEW orders_changes AS
SELECT * EXCEPT (rn) FROM (
  SELECT *, ROW_NUMBER() OVER (
           PARTITION BY order_id
           ORDER BY _source_lsn DESC, _ingest_ts DESC) AS rn
  FROM omni.bronze.orders_raw
  WHERE _ingest_date = DATE'2026-12-01')
WHERE rn = 1;

-- 2. MERGE with a pruning predicate so only recent data is scanned
MERGE INTO omni.silver.orders AS t
USING orders_changes AS s
  ON  t.order_id = s.order_id
  AND t.order_date >= DATE'2026-11-01'           -- orders older than a month never change
WHEN MATCHED AND s._op = 'D' THEN DELETE
WHEN MATCHED AND t.row_hash <> s.row_hash THEN
  UPDATE SET t.status = s.status, t.net_amount = s.net_amount,
             t.row_hash = s.row_hash, t._updated_ts = current_timestamp()
WHEN NOT MATCHED AND s._op <> 'D' THEN
  INSERT (order_id, order_date, store_id, channel, status, net_amount, row_hash, _updated_ts)
  VALUES (s.order_id, s.order_date, s.store_id, s.channel, s.status, s.net_amount, s.row_hash, current_timestamp());
```

Three details make this production-grade. The `ROW_NUMBER` step guarantees one source row per key. The `row_hash` comparison skips updates where nothing changed, which avoids rewriting files for no reason. The date predicate lets Delta skip files whose statistics show they hold only old orders.

On SQL Server and Azure SQL Database, T-SQL `MERGE` works the same way in principle, but concurrent MERGE statements can race on the same key. Many teams add a `HOLDLOCK` hint or use separate `UPDATE` and `INSERT` statements inside one transaction instead. Check the current guidance for your version before you standardise on it.

> 🔗 **Deep dive:** [Chapter 1](#de-elt-medallion) builds the full upsert pipeline, and [Chapter 5](#de-delta-streaming) shows MERGE inside a streaming `foreachBatch`.

**What great candidates add:**
- **Deletion vectors** make MERGE, UPDATE and DELETE cheaper: Delta marks changed rows in a small side file instead of rewriting the whole Parquet file, and readers apply the marks. A later `OPTIMIZE` or `REORG TABLE ... APPLY (PURGE)` rewrites the files for real. On Databricks they must be enabled on the table or by the workspace setting, and enabling liquid clustering turns them on.
- MERGE is a **join plus a rewrite**, so its cost scales with how many target *files* contain matched rows, not with how many rows changed. Clustering the target on the merge key (liquid clustering in Q28 of Tier 2) keeps matches in few files.
- `WHEN NOT MATCHED BY SOURCE` is only safe when the source is a **complete snapshot** of the scope you are syncing.

**Red flags:**
- No deduplication of the source.
- "MERGE only touches the changed rows." (It rewrites the files that contain them, unless deletion vectors are on.)
- Using MERGE for an append-only event table, where a plain append with a batch identity is cheaper.

**Interviewer follow-up:** *The silver orders MERGE went from 4 minutes to 50 minutes over three months, with the same daily change volume. Why?*

**Answer:** The target grew, and the MERGE is scanning all of it. Without a predicate that lets Delta skip files, every run joins the batch against the whole table, and late updates scattered across many files force many rewrites. Fixes, in order: add a pruning predicate based on how far back changes can reach; cluster the target on `order_id` or `order_date` so matches land in few files; enable deletion vectors; and check that `OPTIMIZE` runs (or predictive optimization is on) so the table is not millions of tiny files. Then read the MERGE metrics in `DESCRIBE HISTORY`: `numTargetFilesRemoved` and `numTargetRowsCopied` tell you how much was rewritten.

**Interviewer follow-up:** *A colleague adds `WHEN NOT MATCHED BY SOURCE THEN DELETE` to the daily incremental MERGE "to handle deletes". What happens?*

**Answer:** The next run deletes every order that did not change yesterday, which is nearly the whole table. The source is an increment, not a snapshot, so "not in the source" means "unchanged", not "deleted". Deletes must arrive as explicit events (a CDC delete, a soft-delete flag) and be applied with `WHEN MATCHED AND s._op = 'D' THEN DELETE`. Delta's time travel would let you restore the table, but the right fix is a code review rule: `NOT MATCHED BY SOURCE` only with a full-snapshot source, and scoped by a predicate.

---

### Q6. Explain SCD Types 1, 2 and 3. How would you build `silver.dim_customer` as Type 2?

**Short answer:** Slowly changing dimensions describe how a dimension handles attribute changes. **Type 1, "overwrite"**: replace the old value, keep no history. **Type 2, "add new row"**: close the current row (set an end date and `is_current = false`) and insert a new row with a **new surrogate key**, so facts keep pointing at the version that was true when they happened. **Type 3, "add new attribute"**: keep the prior value in an extra column, such as `previous_tier`, which gives one step of history. Type 0 never changes. Careful: Kimball's **Type 4** is a **mini-dimension** for fast-changing attributes, not "a history table".

**Full answer:**

The analogy: Type 1 is a pencil and an eraser. Type 2 is a diary: every change gets a new dated entry and the old one stays. Type 3 is a sticky note on the page saying "used to be ...".

OmniRetail's loyalty customers change tier and home city. Revenue by tier must reflect the tier the customer had **when they bought**, so tier is Type 2. A typo fix in the customer's name should not create history, so name is Type 1.

| customer_sk | customer_id | name | loyalty_tier | city | effective_from | effective_to | is_current |
|---|---|---|---|---|---|---|---|
| 501 | C-10482 | masked, spelling fixed by Type 1 | Silver | Leeds | 2024-05-10 | 2026-03-01 | false |
| 877 | C-10482 | masked | Gold | Leeds | 2026-03-02 | 2026-11-30 | false |
| 1203 | C-10482 | masked | Gold | Manchester | 2026-12-01 | 9999-12-31 | true |

> **Watch out!** The name column is shown masked on purpose. In OmniRetail's real tables, personal names sit in a restricted column with a Unity Catalog mask, and a Type 1 correction to it still flows into every version row.

```mermaid
erDiagram
  DIM_CUSTOMER ||--o{ FACT_SALES : "customer_sk"
  DIM_CUSTOMER {
    bigint customer_sk PK
    string customer_id
    string loyalty_tier
    string city
    date effective_from
    date effective_to
    boolean is_current
    string attr_hash
  }
  FACT_SALES {
    bigint order_line_id PK
    bigint customer_sk FK
    date order_date
    decimal net_amount
  }
```

The classic Delta MERGE for SCD Type 2 uses one trick: changed customers must produce **two actions**, close the old row and insert a new one, but MERGE handles each source row once. So you stage the changes twice: once keyed (to close) and once with a null key (to force an insert).

```sql
CREATE OR REPLACE TEMP VIEW customer_changes AS
SELECT c.*, sha2(concat_ws('|', c.loyalty_tier, c.city), 256) AS attr_hash
FROM omni.silver.customer_latest c;              -- one row per customer_id, already deduplicated

MERGE INTO omni.silver.dim_customer AS t
USING (
  -- a) every changed or new customer, keyed: closes the current row
  SELECT s.customer_id AS merge_key, s.* FROM customer_changes s
  UNION ALL
  -- b) changed customers again, with a NULL key: forces an insert of the new version
  SELECT NULL AS merge_key, s.* FROM customer_changes s
  JOIN omni.silver.dim_customer d
    ON d.customer_id = s.customer_id AND d.is_current AND d.attr_hash <> s.attr_hash
) AS s
ON t.customer_id = s.merge_key AND t.is_current
WHEN MATCHED AND t.attr_hash <> s.attr_hash THEN
  UPDATE SET t.is_current = false, t.effective_to = date_sub(s.change_date, 1)
WHEN NOT MATCHED THEN
  INSERT (customer_id, name, loyalty_tier, city, effective_from, effective_to, is_current, attr_hash)
  VALUES (s.customer_id, s.name, s.loyalty_tier, s.city, s.change_date, DATE'9999-12-31', true, s.attr_hash);
-- customer_sk is an identity column on the table, so new versions get new keys
```

If you use Lakeflow pipelines (formerly Delta Live Tables), the AUTO CDC flow can maintain SCD Type 1 or Type 2 for you from a change feed; open-source Spark Declarative Pipelines added SCD Type 2 in Spark 4.3. The Python function names changed with the rename, so treat any snippet as shape only and check the current docs.

**What great candidates add:**
- Mixed types per column are normal: Type 2 for attributes you report history on, Type 1 for corrections. A **hash of the Type 2 columns** makes change detection cheap.
- **Type 6** (Kimball's "add Type 1 attributes to a Type 2 dimension") carries the current value on every historical row, so you can report "by tier at the time" and "by today's tier" from one table.
- Use half-open or closed date ranges consistently, and decide what `effective_to` means (last valid day, or first invalid day). Off-by-one ranges double-count facts.
- Late-arriving changes (a tier change dated last week that arrives today) need the history **re-sliced**, not just a new current row.

**Red flags:**
- "SCD Type 2 on every column."
- Using the natural key (`customer_id`) as the fact's foreign key, so history cannot be resolved.
- "Type 4 is the history table." It shows the candidate learned SCD from blog posts, not from Kimball.

**Interviewer follow-up:** *A customer changes tier twice within one daily batch. What does your MERGE do?*

**Answer:** As written, the source holds one row per customer, so only the latest change survives and the intermediate tier is lost. If intermediate states matter (they might for a loyalty audit), keep every change in the source, order by change timestamp, and generate the history rows in sequence: each change closes the previous one. Lakeflow's AUTO CDC handles this with a sequencing column, which is one reason teams use it.

**Interviewer follow-up:** *How does a fact row find the right `customer_sk`?*

**Answer:** At load time, with a range lookup: join the order to `dim_customer` on `customer_id` where `order_ts` falls between `effective_from` and `effective_to`. If no dimension row exists yet (the customer record arrives after the order), never drop the fact. OmniRetail's gold build points it at the **unknown member**, `customer_sk = -1`, so totals stay right, and because the daily slice rebuild is idempotent, re-running that day after the customer lands re-keys the row. Where late customers are common, an **inferred member** (a placeholder row with the natural key and "unknown" attributes, updated with Type 1 when the real record lands) avoids the re-run.

---

### Q7. What is a star schema, and why does OmniRetail's gold layer use one?

**Short answer:** A **star schema** puts one **fact table** of measurements at a **declared grain** in the centre, joined by surrogate keys to **denormalised dimension tables** that describe the who, what, where and when. It is Ralph Kimball's dimensional model. It is easy for people to understand, fast for BI engines (few joins, predictable filters), and a good fit for Power BI semantic models. A **snowflake schema** normalises dimensions into sub-tables; **one big table** (OBT) flattens everything into one wide table. Gold uses a star because the executive dashboard, Power BI and the analysts all need the same, agreed numbers.

**Full answer:**

The first step is always to **declare the grain**: one row in `gold.fact_sales` is one **order line** (a product on an order). Everything else follows from that sentence.

```mermaid
erDiagram
  DIM_DATE ||--o{ FACT_SALES : "date_key"
  DIM_STORE ||--o{ FACT_SALES : "store_key"
  DIM_PRODUCT ||--o{ FACT_SALES : "product_sk"
  DIM_CUSTOMER ||--o{ FACT_SALES : "customer_sk"
  DIM_CHANNEL ||--o{ FACT_SALES : "channel_key"
  FACT_SALES {
    bigint order_line_id PK
    int date_key FK
    int store_key FK
    bigint product_sk FK
    bigint customer_sk FK
    int channel_key FK
    string order_number
    int quantity
    decimal gross_amount
    decimal discount_amount
    decimal net_amount
  }
  DIM_STORE {
    int store_key PK
    string store_code
    string region
    string country
  }
  DIM_PRODUCT {
    bigint product_sk PK
    string sku
    string category
    string brand
  }
```

| Model | Shape | Good for | Cost |
|---|---|---|---|
| **Star** | Fact + flat dimensions | BI, Power BI, ad hoc analysis | Some redundancy in dimensions |
| **Snowflake** | Dimensions split into sub-tables | Very large, shared hierarchies | More joins, harder for users |
| **One big table** | Everything in one wide table | A single dashboard, ML features | Duplicated attributes, painful SCD, hard to reuse |
| **Data Vault** | Hubs, links, satellites | An auditable integration layer with many sources | Needs a star on top for consumption |

**Why gold, not silver?** Silver models the business **entities** as the sources see them. Gold models the **questions** the business asks. The 7:00 AM dashboard asks "net sales by region, by channel, by day, compared with last year". A star answers that with one fact and four small dimensions, and every report uses the same definition of net sales.

> 🔗 **Deep dive:** [Chapter 6 · warehouse architecture and tuning](#de-warehouse-showdown) shows how the star performs on Databricks SQL, Fabric and Snowflake.

**What great candidates add:**
- **Conformed dimensions** (one `dim_store`, one `dim_date`, one `dim_product` shared by every fact) are what make "sales vs returns vs inventory" comparable. They are the real asset.
- A **date dimension** with fiscal calendars, holidays and US and UK trading days beats date functions in every report.
- Power BI's Direct Lake and import models work best on stars; very wide flat tables waste memory and break relationships.
- A star is not dead in the lakehouse era. Columnar engines make joins cheaper, but the **semantics** of a star are still how humans reason about business numbers.

**Red flags:**
- No declared grain ("it's the sales table").
- Mixing grains in one fact table (order headers and order lines together).
- Joining facts directly to facts.

**Interviewer follow-up:** *Why not just give the analysts one big table?*

**Answer:** For one dashboard, an OBT can be fine and fast. The trouble starts at the second and third use. Every new attribute means rebuilding the whole table, SCD history has to be copied onto every fact row, and each team builds its own wide table with its own revenue definition, which is exactly the week-1 problem. A star keeps one definition per measure and one copy of each dimension. If a specific report needs a flat table, build it as a gold view or aggregate *on top of* the star.

**Interviewer follow-up:** *What is a conformed dimension, and what happens without one?*

**Answer:** It is a dimension with the same keys, attributes and meaning across every fact that uses it. Without one, the e-commerce team's `store` table counts the website as store 999 and the finance team's counts it as a channel, so "sales by store" and "returns by store" cannot be compared. At OmniRetail, `dim_store` and `dim_channel` are owned by one team and shared by every gold fact.

---

### Q8. Fact vs dimension: how do you tell them apart, and what kinds of fact tables exist?

**Short answer:** A **fact** records a **measurement of a business event or state** at a declared grain: quantities and amounts, mostly numeric and often additive. A **dimension** gives the **context** used to filter and group facts: product, store, customer, date. Kimball's fact table types are **transaction** (one row per event), **periodic snapshot** (state at regular intervals, such as stock on hand each night), **accumulating snapshot** (one row per process instance, updated as it moves through milestones, such as order to delivery) and **factless** (records that something happened, with no measure). Measures are **additive**, **semi-additive** (stock: you can sum across stores but not across days) or **non-additive** (ratios, which you recompute rather than sum).

**Full answer:**

A quick test: if you would **sum or average** it, it is probably a fact measure. If you would **filter or group by** it, it is probably a dimension attribute.

| Item at OmniRetail | Fact or dimension | Why |
|---|---|---|
| Net amount of an order line | Fact measure, additive | You sum it across everything |
| Stock on hand per store per night | Periodic snapshot fact, **semi-additive** | Sum across stores, take the last or average across days |
| Order placed → picked → shipped → delivered | Accumulating snapshot fact | One row per order, updated at each milestone |
| Promotion a customer was eligible for but did not use | Factless fact | Records coverage with no measure |
| Product category, brand | Dimension attributes | You group by them |
| Order number | **Degenerate dimension** | Lives on the fact, no table of its own |
| Gross margin percentage | Non-additive | Compute from summed margin and summed sales, never sum the percentages |

**Week 1, "what is revenue?"** The board pack showed three numbers for the same week (illustrative): finance's **$26.4M**, net of returns, discounts and tax, by posting date; Shubhangi's BI dashboard's **$28.9M**, gross order value by order date, including cancelled orders; and e-commerce's **$27.7M**, net of discounts, by dispatch date. The fix was not technical. Finance's definition won, Shubhangi became its documented owner, and you wrote it into gold as one column:

```sql
-- gold.fact_sales measures: finance's definition, owned by Shubhangi, recorded in the data contract
--   gross_amount    = what the line was sold for, before discounts, tax included
--   discount_amount = all line and order-level discounts allocated to the line
--   tax_amount      = sales tax and VAT on the line
--   returned_amount = refunds against the line
--   net_amount      = gross - discount - tax - returns               (the company's "revenue")
--   Recognised by posting date, in the order currency, with a USD conversion column.
SELECT order_line_id, date_key, store_key, product_sk, customer_sk, channel_key,
       quantity,
       gross_amount,
       allocated_discount                                              AS discount_amount,
       line_tax                                                        AS tax_amount,
       returned_amount,
       gross_amount - allocated_discount - line_tax - returned_amount  AS net_amount
FROM omni.silver.order_lines_enriched;
```

```mermaid
stateDiagram-v2
  [*] --> Placed
  Placed --> Picked: warehouse pick
  Picked --> Shipped: carrier scan
  Shipped --> Delivered: proof of delivery
  Placed --> Cancelled: customer cancels
  Delivered --> [*]
  Cancelled --> [*]
```

The state diagram is the life of one row in an accumulating snapshot: `gold.fact_order_fulfilment` has one row per order, with a date key and a duration for each milestone, updated as the order moves.

> **Interview tip:** when an interviewer asks "fact or dimension?", answer with the **grain** first. "Stock on hand is a periodic snapshot fact at store, product and day grain, and it is semi-additive" scores far higher than "it's a fact".

**What great candidates add:**
- Store the **extended amounts** (quantity times price, after allocation) on the fact, not only unit prices, so sums are correct without recomputation.
- A **semantic or metrics layer** (Databricks metric views, Power BI measures, dbt's MetricFlow, which is now Apache 2.0) is where "revenue" should be defined once for every tool.
- Some things are both: a product's list price is a dimension attribute, while the price actually charged on an order line is a fact.

**Red flags:**
- Summing stock across days.
- Storing ratios and averaging them.
- "Dimensions are small, facts are big" as the only distinction.

**Interviewer follow-up:** *Stock on hand: how would you model it, and what query mistake do you guard against?*

**Answer:** A periodic snapshot fact at store, product and day grain, loaded each night from the inventory system. The mistake is summing it over time: a week of stock is not seven times the stock. In Power BI or the metric layer, define the measure as "closing balance" (the last non-empty day in the period) or "average daily stock", and allow plain sums only across stores and products.

**Interviewer follow-up:** *Where does a "return" go: as a negative row in `fact_sales`, or somewhere else?*

**Answer:** At OmniRetail, a bit of both. Finance's revenue definition nets returns on the sales line, so `gold.fact_sales` carries `returned_amount`, and `net_amount` is gross minus discount, tax and returns, as [Chapter 1](#de-elt-medallion) builds it. Returns also have their own dates, reasons and processes, so a separate `fact_returns` at return-line grain, sharing the same conformed dimensions, answers "what came back, when and why". What you avoid is adding returns to `fact_sales` as negative rows: that hides the return date and changes the fact's grain.

---
## Ingesting from operational databases

### Q9. How does a watermark (incremental) load work, and where does it break?

**Short answer:** A watermark load copies only rows that changed since the last run, using a column that always moves forward when a row changes, ideally a `rowversion` in SQL Server or a trigger-maintained `modified_at`. You store the last value you loaded in a control table (`etl.watermarks`), **capture the new upper bound first**, copy rows where `col > old_watermark AND col <= new_upper_bound`, and only then move the watermark forward, in a way that is safe to retry. It breaks in four classic ways: **hard deletes are invisible**, **rows that commit late with an older timestamp are skipped**, **updates that don't touch the column are missed**, and **time zones and clock precision** create gaps or duplicates at the boundary.

**Full answer:**

The analogy: a bookmark in a ledger. Each night you read from the bookmark to the last line written, then move the bookmark. Two things go wrong: someone tears a page out (a delete), and someone writes a line *above* your bookmark after you moved it (a late commit with an old timestamp).

**OmniRetail's month-1 crisis:** Dinesh's hourly extract ran `SELECT * FROM dbo.Orders WHERE ModifiedAt > @last_run` against production. `Orders` holds about 600 million rows and had no index on `ModifiedAt`, so each run scanned for 38 minutes, escalated to a table lock and left 212 sessions waiting behind it. Checkout p95 jumped from 300 ms to 9 seconds, and 1,400 baskets were abandoned in one hour. Umesh Bendre, the DBA, had good reason to be afraid of reporting queries. Worse, finance found 3,100 cancelled orders, worth about $210K, still counted as sales: an archival job hard-deletes cancelled orders, and a watermark can't see a row that no longer exists.

```mermaid
sequenceDiagram
  participant ADF as Azure Data Factory
  participant Ctl as etl.watermarks
  participant Src as Azure SQL orders
  participant Lake as bronze in stomnilakeprod
  ADF->>Ctl: Lookup old watermark for dbo.Orders
  ADF->>Src: Lookup new upper bound, MAX of row_ver
  ADF->>Src: Copy rows where row_ver is above old and at most new
  Src-->>Lake: Parquet files for this window
  ADF->>Ctl: Update watermark to the new upper bound
  Note over ADF,Ctl: If the copy fails, the watermark does not move and the retry re-reads the same window
```

The T-SQL behind the pattern:

```sql
-- Control table (Azure SQL, schema etl); Chapter 3 has the full definition
CREATE TABLE etl.watermarks (
  source_name       varchar(200) NOT NULL PRIMARY KEY,  -- 'orders.dbo.Orders'
  watermark_column  sysname      NOT NULL,              -- 'row_ver'
  last_value        nvarchar(64) NOT NULL,              -- the rowversion as hex text
  last_run_id       varchar(64)  NOT NULL,
  updated_at        datetime2(3) NOT NULL DEFAULT sysutcdatetime());

-- 1. Capture the upper bound BEFORE reading. MIN_ACTIVE_ROWVERSION avoids skipping
--    rows from transactions that are still open.
SELECT CAST(MIN_ACTIVE_ROWVERSION() AS binary(8)) AS new_upper_bound;

-- 2. Read the window (ADF Copy activity source query, parameterised)
SELECT o.*
FROM dbo.Orders AS o
WHERE o.row_ver >  CONVERT(binary(8), @old_watermark, 1)   -- last_value, hex text to binary
  AND o.row_ver <  @new_upper_bound;   -- strict: MIN_ACTIVE_ROWVERSION is the first unread value

-- 3. After the copy succeeds, move the watermark
UPDATE etl.watermarks
SET last_value = CONVERT(nvarchar(64), @new_upper_bound, 1), last_run_id = @run_id, updated_at = sysutcdatetime()
WHERE source_name = 'orders.dbo.Orders';
```

Why `rowversion` and not `modified_at`? A `rowversion` changes on **every** update, assigned by the engine, so application code cannot forget to set it. A datetime set by the application at the start of a long transaction can commit **after** your read with a timestamp **before** your watermark, and that row is never loaded. `MIN_ACTIVE_ROWVERSION()` protects against exactly that, because it returns the lowest value still in use by an open transaction.

| Failure | Symptom | Fix |
|---|---|---|
| Hard deletes | Cancelled orders stay in reports | Soft-delete flag, CDC or Change Tracking, or a periodic key reconciliation |
| Late commit with old timestamp | Rare missing rows, impossible to reproduce | `rowversion` with `MIN_ACTIVE_ROWVERSION()`, or a small overlap window plus MERGE |
| Update bypasses the column | Changed rows never reloaded | Engine-maintained `rowversion`, or a trigger |
| Boundary ties and time zones | Duplicates or gaps at the edges | Capture the upper bound first, use `>` and `<=` (or `<` for the active version), store UTC |
| Watermark moved before the load committed | Lost windows after a failure | Move the watermark last, in the same retryable unit |

> 🔗 **Deep dive:** [Chapter 2 · Connecting operational databases safely](#de-oltp-ingestion) compares watermarks, Change Tracking and CDC on Azure SQL and PostgreSQL.

**What great candidates add:**
- Load the window into bronze, then **MERGE** into silver. Overlapping windows are then harmless, so a small safety overlap (re-reading the last few minutes) is a cheap insurance policy.
- Read from a **readable secondary** or a geo-replica where the business can tolerate a few seconds of lag, so the extract never competes with checkout.
- An **index on the watermark column** turns the window read from a table scan into a range seek. Ask the DBA before you add it, because every index taxes writes.
- Check whether read committed snapshot isolation (RCSI) is on. Azure SQL Database enables it by default for new databases, so readers do not block writers, but databases migrated from on-premises sometimes have it off.

**Red flags:**
- "We use `GETDATE()` minus one hour."
- Updating the watermark at the start of the run.
- No plan for deletes.

**Interviewer follow-up:** *Why capture the new upper bound before the read, instead of taking `MAX(row_ver)` from the rows you just copied?*

**Answer:** Because rows keep arriving while you read. If you take the maximum of what you copied, a row committed mid-read with a lower value than that maximum can sit outside your result and below your new watermark, so it is skipped forever. Capturing the bound first fixes the window: everything up to it is read now, and everything after it is read next time. With `MIN_ACTIVE_ROWVERSION()` you also stop below any transaction that is still open.

**Interviewer follow-up:** *Umesh refuses to add a `rowversion` column to a 300-million-row ERP table. What are your options?*

**Answer:** Several, cheapest first. Use Change Tracking, which records which primary keys changed without touching the table's schema. Use CDC, which reads the transaction log, if we also need the old and new values. Use Fabric mirroring for SQL Server, which handles the change feed for us, if the ERP's version and network allow it. Or, for a table that changes little, do a nightly full load into a staging table and compute the differences in the lake with a hash comparison. Each moves work away from his production database; the choice depends on volume, latency and the licence and version of the ERP's SQL Server.

---

### Q10. What is change data capture (CDC), and how does it differ from Change Tracking and watermark loads?

**Short answer:** **CDC** reads the database's **transaction log** and turns every committed insert, update and delete into a change record, in commit order, usually with before and after values. Because it reads the log instead of querying tables, it sees **hard deletes**, adds little load to the source, and never misses a late commit. **SQL Server Change Tracking** is lighter: it records *which* primary keys changed and the operation, but not the old values or intermediate states, so you join back to the table for current values. A **watermark load** is a query on a column and sees neither deletes nor intermediate changes. On Azure the main CDC routes are SQL Server and Azure SQL CDC, PostgreSQL logical decoding with `pgoutput`, Debezium, ADF and Fabric Copy job CDC, Fabric mirroring and Lakeflow Connect.

**Full answer:**

The analogy: a watermark load photographs the warehouse shelves each hour and compares pictures; it misses anything that came and went between photos. Change Tracking keeps a list of which shelves were touched. CDC watches the CCTV recording of the loading dock: every box in, every box out, in order.

```mermaid
flowchart LR
  APP["Checkout app"] --> DB["Azure SQL Database<br/>orders"]
  DB --> LOG["Transaction log"]
  LOG --> CAP["CDC capture<br/>reads the log"]
  CAP --> CT["Change tables<br/>insert, update, delete with LSN"]
  CT --> ADF["Azure Data Factory<br/>or Fabric Copy job"]
  ADF --> BR["bronze.orders_cdc"]
  BR --> SV["silver.orders<br/>MERGE in LSN order"]
```

| | Watermark load | Change Tracking | CDC |
|---|---|---|---|
| Sees hard deletes | No | Yes (key and operation) | Yes, with old values |
| Sees every intermediate change | No | No, net change only | Yes |
| Before and after values | No | No | Yes |
| Schema change on the source | No setup | No setup | Capture instance must be recreated or a second one added |
| Load on the source | A query per run | Small, synchronous with the write | Log reader job plus change-table storage |
| Good for | Append-mostly tables with no deletes | Syncing current state | Audit, SCD2 history, streaming to the lake |

Turning on SQL Server CDC and reading the net changes for a window:

```sql
-- Once per database and table (needs the right permissions; check the
-- service-tier requirements for Azure SQL Database in the current docs)
EXEC sys.sp_cdc_enable_db;
EXEC sys.sp_cdc_enable_table
     @source_schema = N'dbo', @source_name = N'Orders',
     @role_name = N'cdc_reader', @supports_net_changes = 1;

-- Each run: read changes between the last LSN loaded and the current maximum
DECLARE @from_lsn binary(10) = sys.fn_cdc_increment_lsn(@last_loaded_lsn);
DECLARE @to_lsn   binary(10) = sys.fn_cdc_get_max_lsn();
SELECT __$operation AS op, *            -- 1 delete, 2 insert, 4 update after image
FROM cdc.fn_cdc_get_net_changes_dbo_Orders(@from_lsn, @to_lsn, N'all');
```

For the loyalty database on Azure Database for PostgreSQL, the equivalent is **logical decoding**: set `wal_level = logical`, create a publication, and let a consumer (Debezium, a Lakeflow Connect pipeline or Fabric mirroring) read through a **replication slot** with the built-in `pgoutput` plugin. The slot holds WAL until the consumer confirms it, so a stopped consumer can fill the server's disk. That is the single most important operational fact about Postgres CDC.

> 🔗 **Deep dive:** the Databases track covers the log mechanics in [the write-ahead log](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first) and CDC during migrations in [change capture and replication](#db-cloud-migrations/h-step-4-change-capture-and-replication). The outbox pattern, which is CDC's twin for events, is in [change data capture options on Azure](#messaging-outbox/h-change-data-capture-options-on-azure).

**What great candidates add:**
- CDC gives you **ordering by log sequence number** (LSN). Apply changes in LSN order, and deduplicate by key keeping the highest LSN, or an update can overwrite a later one.
- Current tool versions matter: Debezium's stable line is 3.7 (3.7.1.Final, November 2026), tested against SQL Server 2017 to 2022 and PostgreSQL 14 to 18. Set `plugin.name=pgoutput` explicitly on managed Postgres.
- In Fabric, the Copy job supports watermark, CDC, merge and SCD Type 2 writes (its CDC and SCD2 support went GA in September 2026), and mirroring replicates Azure SQL, SQL Server and PostgreSQL into Delta with changes published as often as every 15 seconds.
- CDC captures **physical** changes. A bulk "fix" script that updates every row creates a flood of changes downstream; warn the source team before they run one.

**Red flags:**
- "CDC means we query the table for changed rows."
- No retention plan for change tables or replication slots.
- Applying changes in arrival order rather than commit order.

**Interviewer follow-up:** *Umesh asks: "What will CDC cost my production database?"*

**Answer:** Honest numbers come from a test, but the shape is: the log is already written for every transaction, so CDC adds a log reader job, extra writes into the change tables, and storage for the retention window, which by default is a few days. It also means the log cannot be truncated until the capture job has read it, so a stuck capture job grows the log. Compared with an hourly `SELECT *` over the whole table, it is far lighter. I would enable it on one table, watch CPU, log size and capture latency for a week with Umesh, and agree an alert on capture lag before rolling it out.

**Interviewer follow-up:** *The source team adds a column to `dbo.Orders`. What happens to your SQL Server CDC feed?*

**Answer:** Nothing visible, which is the problem: the existing capture instance keeps capturing the old column list, so the new column never arrives. The fix is to create a **second capture instance** on the table with the new column list (SQL Server allows two per table), switch the pipeline to read from it at a known LSN, then drop the old one. In the lake, bronze accepts the new column through schema evolution and silver adds it deliberately. A data contract with the source team turns this from a surprise into a planned change.

---

## Azure Data Factory basics

### Q11. What are the main components of Azure Data Factory, and how do they fit together?

**Short answer:** A **pipeline** is a logical group of **activities**: data movement (the Copy activity), transformation (Mapping Data Flows, Databricks notebooks, stored procedures) and control flow (Lookup, ForEach, If Condition, Until, Execute Pipeline, Web, Set Variable). Activities read and write **datasets**, which describe the shape and location of data, through **linked services**, which are connection definitions. **Integration runtimes** provide the compute that actually runs the copy or dispatches the activity. **Triggers** start pipelines. **Parameters** and **variables** make pipelines reusable. ADF is still supported, but Microsoft now recommends **Fabric Data Factory** for new work, where datasets disappear, linked services become connections and there is no publish step.

**Full answer:**

The analogy: a railway. The **linked service** is the station's address and the key to its gate. The **dataset** is a specific platform at that station. The **integration runtime** is the locomotive. The **activity** is one journey. The **pipeline** is the timetable that strings journeys together, and the **trigger** is the clock on the wall that starts it.

```mermaid
flowchart TB
  TR["Trigger<br/>schedule, tumbling window, event"] --> PL["Pipeline<br/>parameters and variables"]
  PL --> LK["Lookup activity<br/>read etl.ingestion_control"]
  LK --> FE["ForEach activity<br/>one item per source table"]
  FE --> CP["Copy activity"]
  FE --> NB["Databricks notebook activity"]
  CP --> DS1["Dataset<br/>source table"]
  CP --> DS2["Dataset<br/>Parquet in bronze"]
  DS1 --> LS1["Linked service<br/>Azure SQL Database"]
  DS2 --> LS2["Linked service<br/>Azure Data Lake Storage"]
  CP --> IR["Integration runtime<br/>runs the copy"]
```

A trimmed pipeline definition, to show the shape:

```json
{
  "name": "pl_copy_orders_incremental",
  "properties": {
    "parameters": { "sourceName": { "type": "string", "defaultValue": "orders.dbo.Orders" } },
    "activities": [
      {
        "name": "GetOldWatermark",
        "type": "Lookup",
        "typeProperties": {
          "source": { "type": "AzureSqlSource",
            "sqlReaderQuery": "SELECT last_value FROM etl.watermarks WHERE source_name = '@{pipeline().parameters.sourceName}'" },
          "dataset": { "referenceName": "ds_azsql_control", "type": "DatasetReference" }
        }
      },
      {
        "name": "CopyWindow",
        "type": "Copy",
        "dependsOn": [ { "activity": "GetOldWatermark", "dependencyConditions": [ "Succeeded" ] } ],
        "typeProperties": {
          "source": { "type": "AzureSqlSource" },
          "sink":   { "type": "ParquetSink" }
        },
        "inputs":  [ { "referenceName": "ds_azsql_orders", "type": "DatasetReference" } ],
        "outputs": [ { "referenceName": "ds_bronze_parquet", "type": "DatasetReference" } ]
      }
    ]
  }
}
```

Shape only: a real pipeline also has the source query, the upper-bound lookup and the watermark update. Check property names against the current ADF JSON reference.

**ADF and Fabric Data Factory side by side:**

| ADF concept | Fabric Data Factory |
|---|---|
| Pipeline | Pipeline (no publish step) |
| Dataset | Gone: settings live on the activity |
| Linked service | Connection |
| Global parameters | Variable libraries |
| Mapping Data Flow | Dataflow Gen2, with an upgrade path to "MDF transforms" |
| Change Data Capture item | Copy job |
| Azure IR | Not needed |
| Self-hosted IR | On-premises data gateway |
| Managed Airflow | Apache Airflow job (ADF's Managed Airflow takes no new instances since 2026-01-01) |

> 🔗 **Deep dive:** [Chapter 3 · Azure Data Factory deep dive and choosing an orchestrator](#de-adf-orchestration) covers every component, the Fabric migration tools and when to pick Lakeflow Jobs or Airflow 3 instead.

**What great candidates add:**
- **Linked services authenticate with managed identity**, not connection strings. Where a secret is unavoidable, the linked service references Key Vault. See the Security track on [managed identity for data services](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings).
- ADF in **Git mode** keeps JSON in a repository, and CI/CD deploys ARM templates per environment; parameterise anything that differs between dev, test and prod.
- ADF is an **orchestrator and mover**, not a compute engine for heavy transforms. Push transforms down to Databricks, Fabric Spark or SQL.
- Mapping Data Flows are not retiring, but the Memory Optimized compute option retires on 2027-04-01, so new flows should use General Purpose.

**Red flags:**
- Putting business logic in dozens of nested If and Set Variable activities.
- Connection strings with passwords in linked services.
- Thinking a dataset holds data.

**Interviewer follow-up:** *Where should secrets for a SaaS API connection live in ADF?*

**Answer:** In Key Vault, read by ADF's managed identity through a Key Vault linked service, and referenced from the SaaS linked service. Nobody pastes the secret into ADF, it never appears in Git, and rotation happens in one place. For Azure targets (SQL, Storage, Databricks) there should be no secret at all: grant the factory's managed identity a data-plane role on the target.

**Interviewer follow-up:** *What is the difference between an activity failing and a pipeline failing?*

**Answer:** An activity's outcome (Succeeded, Failed, Skipped, Completed) drives dependency paths, so a pipeline can handle an activity failure on an "on failure" path and still end as succeeded. That is useful for clean-up and alerts, and dangerous because a pipeline that "succeeded" may have skipped half its work. The rule at OmniRetail: if you catch a failure, either re-raise it with a Fail activity after logging, or write the outcome to a run log that monitoring checks. A green pipeline must mean the data arrived.

---

### Q12. What are integration runtimes, and when do you need a self-hosted one?

**Short answer:** An **integration runtime** (IR) is the compute ADF uses to move data and dispatch activities. The **Azure IR** is Microsoft-managed and serverless, reaches public endpoints, and can run inside a **managed virtual network** with **managed private endpoints** to reach private PaaS resources. The **self-hosted IR** is software you install on your own Windows machines inside a private network, such as a data centre, to reach sources the cloud cannot: it makes **outbound-only** HTTPS connections to ADF, so no inbound firewall ports are needed. The **Azure-SSIS IR** runs SSIS packages. In Fabric, the self-hosted IR's role is taken by the **on-premises data gateway**, and the managed VNet's closest match is the **VNet data gateway**.

**Full answer:**

The analogy: the Azure IR is a delivery van from the courier's own fleet. It can drive anywhere on public roads, and with a managed VNet it gets a pass into private business parks. The self-hosted IR is your own van, parked inside your locked warehouse. It drives out to the courier's depot with the goods; the courier never needs a key to your warehouse.

**OmniRetail's month-1 problem:** the ERP runs on SQL Server in the distribution centre, behind a firewall that allows no inbound connections from the internet. You install a self-hosted IR, `shir-dc-columbus`, on two VMs inside the network of the distribution centre in Columbus, Ohio. They pull work from ADF over outbound HTTPS, read the ERP locally, and push the data to `stomnilakeprod` over a private connection.

```mermaid
flowchart LR
  subgraph DC ["Distribution centre network"]
    ERP["SQL Server ERP"] --> SH1["Self-hosted IR node 1"]
    ERP --> SH2["Self-hosted IR node 2"]
  end
  SH1 -->|"outbound HTTPS only"| ADF["Azure Data Factory"]
  SH2 -->|"outbound HTTPS only"| ADF
  SH1 --> PE["Private Endpoint"]
  SH2 --> PE
  PE --> ADLS["Azure Data Lake Storage<br/>stomnilakeprod"]
  subgraph MV ["ADF managed virtual network"]
    AIR["Azure IR"] --> MPE["Managed private endpoint"]
  end
  MPE --> SQLDB["Azure SQL Database<br/>orders"]
```

| Runtime | Runs where | Reaches | Typical use at OmniRetail |
|---|---|---|---|
| Azure IR (auto-resolve or pinned region) | Microsoft-managed | Public endpoints | SaaS feeds |
| Azure IR in a managed VNet | Microsoft-managed, isolated network | Private PaaS through managed private endpoints | Azure SQL orders, PostgreSQL loyalty, the lake |
| Self-hosted IR | Your VMs | Anything those VMs can reach | The on-premises ERP |
| Azure-SSIS IR | Microsoft-managed SSIS cluster | Depends on network set-up | Lifting old SSIS packages, if any |

> 🔗 **Deep dive:** private connectivity for data services, and the DNS trap that breaks it, is covered in [private endpoints and the DNS trap](#az-private-endpoints-dns) and [hub-and-spoke networking](#az-hub-spoke).

**What great candidates add:**
- Run the self-hosted IR on **at least two nodes** for high availability and patching; ADF spreads work across them. The maximum node count and concurrency limits change, so check the current docs.
- The self-hosted IR machine is now part of your **data path**: size its CPU, memory and network, keep it patched, and monitor it. Slow copies through it are usually a machine bottleneck, not ADF.
- Network design: the self-hosted IR talks to ADF's control plane outbound, but the **data** can go directly to storage through a private endpoint, so the lake never needs a public endpoint.
- In Fabric, the on-premises data gateway replaces the self-hosted IR (Windows only, no containers), and Microsoft lists managed VNets and private endpoints for Fabric Data Factory as "to be determined", which matters if you plan a migration.

**Red flags:**
- Opening an inbound firewall port so "Azure can reach the ERP".
- One self-hosted IR node with no monitoring.
- Running the self-hosted IR on the ERP database server itself.

**Interviewer follow-up:** *Does the self-hosted IR need any inbound ports opened?*

**Answer:** Not for ADF. It initiates outbound HTTPS connections to the ADF service and its relay, and receives work over those connections. The firewall needs outbound rules to the documented ADF endpoints and the target storage, and the self-hosted IR needs network access to the ERP. The only inbound traffic is internal, between self-hosted IR nodes in a multi-node set-up and, if used, from credential tools on the local network.

**Interviewer follow-up:** *The nightly ERP copy through the self-hosted IR takes 4 hours. Where do you look?*

**Answer:** First at the self-hosted IR machines: CPU, memory and network during the copy. Then at parallelism: is the copy reading one huge table in one thread? Use a partition option on the source (range on a key) so several threads read in parallel. Then at the format conversion: writing Parquet is CPU-heavy on the self-hosted IR node. Then at the network path to Azure. Fixes are usually: add a node or a bigger VM, enable source partitioning, copy only changes with CDC or Change Tracking instead of full tables, and run during the ERP's quiet window agreed with Umesh.

---
### Q13. What trigger types does ADF offer, and when would you use a tumbling window trigger instead of a schedule trigger?

**Short answer:** ADF has four trigger types plus manual runs. A **schedule trigger** fires on a wall-clock calendar and keeps no memory of past runs. A **tumbling window trigger** fires for a series of **fixed-size, non-overlapping, contiguous time windows**, passes each window's start and end into the pipeline, and keeps **state per window**: it can backfill from a past start date, retry a failed window, limit how many windows run at once, and depend on other tumbling windows. A **storage event trigger** fires when a blob is created or deleted (through Event Grid). A **custom event trigger** fires on events published to an Event Grid topic. Use a tumbling window when every time slice **must be processed exactly once, in order, with backfill**; use a schedule trigger for "run this at 2:00 AM".

**Full answer:**

The analogy: a schedule trigger is an alarm clock. It rings at 2:00 AM whether or not yesterday's alarm was answered. A tumbling window trigger is a ticket roll at a deli counter: every hour gets a numbered ticket, each ticket is served once, and if the counter was closed for a day, the missed tickets are still waiting when it reopens.

| Trigger | Fires on | State per run | Backfill | Typical OmniRetail use |
|---|---|---|---|---|
| Schedule | A calendar (every day 02:00, every 15 minutes) | None | No | Housekeeping, a nightly full refresh |
| Tumbling window | Fixed windows from a start time | Yes, per window | Yes, from a past start date | Hourly incremental loads, each hour processed once |
| Storage event | Blob created or deleted in a container | None | No | A SaaS partner drops a daily file into `bronze` |
| Custom event | An event on an Event Grid topic | None | No | "Upstream extract finished" signals from another team |
| Manual | A person or an API call | None | No | Re-runs and testing |

```json
{
  "name": "tr_orders_hourly",
  "properties": {
    "type": "TumblingWindowTrigger",
    "typeProperties": {
      "frequency": "Hour",
      "interval": 1,
      "startTime": "2026-11-01T00:00:00Z",
      "delay": "00:10:00",
      "maxConcurrency": 4,
      "retryPolicy": { "count": 3, "intervalInSeconds": 600 }
    },
    "pipeline": {
      "pipelineReference": { "referenceName": "pl_copy_orders_window", "type": "PipelineReference" },
      "parameters": {
        "windowStart": "@trigger().outputs.windowStartTime",
        "windowEnd":   "@trigger().outputs.windowEndTime"
      }
    }
  }
}
```

Shape only: check property names and the allowed range of `maxConcurrency` in the current docs. The key ideas are the explicit window passed to the pipeline (so a re-run of 03:00–04:00 always reads 03:00–04:00, which makes it idempotent), the `delay` that waits for late data, and `maxConcurrency`, which is what stops a backfill of three months of hourly windows from launching 2,000 pipeline runs at once. That last setting is the heart of the month-2 backfill storm in [Tier 2, Q18](#de-interview-tier2).

```mermaid
gantt
  title Tumbling windows with maxConcurrency 2 after a 4-hour outage
  dateFormat HH:mm
  axisFormat %H:%M
  section Windows
  Window 01 to 02 :done, w1, 05:00, 20m
  Window 02 to 03 :done, w2, 05:00, 20m
  Window 03 to 04 :active, w3, 05:20, 20m
  Window 04 to 05 :active, w4, 05:20, 20m
  Window 05 to 06 :w5, 05:40, 20m
```

**What great candidates add:**
- A tumbling window can declare a **dependency** on another tumbling window, including itself with an offset ("don't run hour 5 until hour 4 succeeded"), which enforces order for SCD or running totals.
- Storage event triggers are **at-least-once**: the same blob can fire twice, and a blob written in several commits can fire before it is complete. The pipeline must be idempotent and ideally react to a "done" marker file, not to every data file.
- In Fabric Data Factory, schedules and event triggers exist, but the feature set differs from ADF, and Lakeflow Jobs offers table-update and file-arrival triggers; check what your target supports before a migration.

**Red flags:**
- "We use a schedule trigger and compute the window from `utcnow()`." A re-run tomorrow processes the wrong window.
- Backfilling a year of windows with no concurrency limit.
- Trusting that a storage event means the file is complete.

**Interviewer follow-up:** *The partner's daily file sometimes triggers the pipeline twice. How do you stop double loads?*

**Answer:** Make the load idempotent on the file: record the file path and its ETag or content hash in a processed-files table, and skip it if already loaded; or load into a bronze table keyed by file name with MERGE. Better still, agree with the partner to write a `_SUCCESS` marker after the data file, and trigger only on the marker's path pattern. Auto Loader in Databricks solves the same problem by tracking processed files in its checkpoint.

**Interviewer follow-up:** *Why does the tumbling window trigger pass the window into the pipeline instead of letting the pipeline work it out?*

**Answer:** Because the pipeline must process the **logical** window, not the moment it happens to run. If hour 03:00–04:00 failed and is retried at 09:00, it must still read 03:00–04:00. Passing `windowStartTime` and `windowEndTime` makes every run deterministic, re-runnable and auditable: the run history shows exactly which slice of time each run covered.

---

## Storage and data quality

### Q14. What is the difference between Parquet and Delta Lake?

**Short answer:** **Parquet** is a **columnar file format**: each file stores data column by column, compressed, with min and max statistics per column chunk, which makes analytic reads fast. A folder of Parquet files has no transactions: two writers can collide, readers can see half-written data, and there is no UPDATE, DELETE or MERGE. **Delta Lake** is a **table format** on top of Parquet: the data is still Parquet files, plus a **transaction log** (`_delta_log`) of JSON commits and Parquet checkpoints that records exactly which files make up each version of the table. That log gives ACID transactions, optimistic concurrency, schema enforcement and evolution, time travel, MERGE, UPDATE and DELETE, and data skipping. Delta Lake is at 4.4.1; Apache Iceberg (1.12.0, spec v3 final) is the main alternative table format.

**Full answer:**

The analogy: a Parquet folder is a pile of books on a table. Anyone can add or remove books at any time, and a reader counting them mid-change gets a wrong count. Delta adds a **library catalogue**: a book is part of the collection only when the catalogue says so, changes are recorded as numbered entries, and you can read the catalogue as it was last Tuesday.

**OmniRetail's month-4 crisis:** two jobs wrote to the same Parquet folder of store sales: the nightly store-sales job rewrote Monday's partition while Dinesh's returns-correction script, moved to hourly the week before, rewrote the same partition with late refunds. Each deleted files the other had just written. The `gold.fact_sales` build listed the folder halfway through and failed with `FileNotFoundException`, and the 06:20 rerun read both writers' files, so the 7:00 AM dashboard showed Monday's UK store revenue at 1.7 times normal. Moving the table to Delta turned both writes into transactions: the second writer checks the winner's commit and either commits safely or retries, instead of silently destroying data.

```mermaid
flowchart TB
  subgraph T ["omni.silver.store_sales on stomnilakeprod"]
    L["_delta_log"]
    L --> C0["00000.json<br/>add file A, add file B"]
    L --> C1["00001.json<br/>add file C"]
    L --> C2["00002.json<br/>remove file A, add file D"]
    L --> CK["checkpoint.parquet<br/>every N commits"]
    F["Parquet data files<br/>A, B, C, D"]
  end
  R["Reader at version 2"] --> L
  R -->|"reads B, C, D only"| F
```

| | Parquet folder | Delta table |
|---|---|---|
| What it is | A file format | A table format: Parquet plus a transaction log |
| Atomic writes | No; readers can see partial writes | Yes; a version appears all at once |
| Concurrent writers | Unsafe | Optimistic concurrency, conflicts detected |
| UPDATE, DELETE, MERGE | Rewrite files yourself | Built in, with deletion vectors |
| Schema enforcement | None; any file can have any schema | Enforced, with explicit evolution |
| Time travel | No | `VERSION AS OF`, `TIMESTAMP AS OF`, within retention |
| Data skipping | Per-file footers, read file by file | Statistics in the log, so files are skipped before opening |

```sql
-- Convert an existing Parquet folder in place (writes a log over the existing files)
CONVERT TO DELTA parquet.`abfss://silver@stomnilakeprod.dfs.core.windows.net/store_sales/`;

-- Time travel: what did the table look like before last night's load?
SELECT COUNT(*) FROM omni.silver.store_sales VERSION AS OF 41;
DESCRIBE HISTORY omni.silver.store_sales;
```

> 🔗 **Deep dive:** [Chapter 5](#de-delta-streaming) walks through the log, checkpoints and conflict detection; Tier 2's [Q27](#de-interview-tier2) asks the concurrency question in depth.

**What great candidates add:**
- Delta, Iceberg and Hudi all solve the same problem: a transactional table over immutable files in object storage. **UniForm** lets a Delta table be read as Iceberg, and Unity Catalog managed Iceberg tables went GA on 2026-05-21, so the choice is less of a lock-in than it was.
- Microsoft Fabric stores every table in OneLake as Delta, and Fabric Spark writes **V-Order** Parquet by default for faster reads across Fabric engines.
- On Databricks, prefer **Unity Catalog managed tables**: they are the default, get predictive optimization, and external engines reach them through the Unity REST API or the Iceberg REST catalog with credential vending, not raw paths.

**Red flags:**
- "Delta is a file format."
- "Delta stores data in JSON."
- Deleting files from a Delta table's folder by hand.

**Interviewer follow-up:** *Can Power BI, Fabric or Snowflake read OmniRetail's Delta tables?*

**Answer:** Fabric reads Delta natively, and a OneLake shortcut can point at the ADLS location, or Unity Catalog can be mirrored into Fabric as a read-only catalog (metadata mirroring of Azure Databricks is GA). Power BI reaches it through Fabric's Direct Lake or a Databricks SQL warehouse. Snowflake reads Iceberg, so the route there is UniForm, exposing the Delta table as Iceberg metadata, or a managed Iceberg table in Unity Catalog read through the Iceberg REST catalog. Check the current support matrix for each engine before promising it, because this area moved fast in 2026.

**Interviewer follow-up:** *Two jobs MERGE into the same Delta table at the same time. What happens?*

**Answer:** Both read the same table version and write new files. The first to commit wins. The second, before committing, checks whether any commit since its read version touched files it read or changed. If their changes overlap, it fails with a concurrent modification exception and must retry; if they don't (for example, they touched different partitions, or row-level concurrency is on), Delta lets both commit. Either way, no files are lost and no reader sees a half-finished state. Tier 2 goes deeper.

---

### Q15. How do you choose a partitioning strategy for a lake table, and when should you not partition at all?

**Short answer:** Table partitioning splits a table into folders by the value of a column, so queries that filter on it read only the matching folders (**partition pruning**). Choose a **low-cardinality column that almost every query filters on**, usually a date, and make sure each partition holds plenty of data: Databricks guidance is **at least 1 GB per partition**, **don't partition tables under 1 TB**, and use **liquid clustering** instead of partitioning for most tables up to and beyond 100 TB. Over-partitioning (by store and date, or by customer) creates millions of tiny files and makes everything slower. Also keep three meanings apart: **table partitions** (folders on disk), **Spark partitions** (chunks of data in memory that become tasks), and **shuffle partitions** (how data is redistributed for joins and aggregations).

**Full answer:**

The analogy: a filing cabinet. Drawers by year are helpful: you open one drawer for one year. Drawers by customer are hopeless: ten thousand drawers, most holding one sheet, and finding anything means opening hundreds of them.

**OmniRetail's month-3 problem:** `omni.bronze.orders_raw` was partitioned by `store_id` and `order_date`, and the CDC stream appended to it every few minutes. About 600 stores times hundreds of days times many small appends left about **2.1 million small files** of a few megabytes each. Listing and opening them took the daily job's first 25 minutes, longer than reading the data. Moving to liquid clustering on `(order_date, store_id)` with no partitions, plus optimized writes and auto compaction, removed the folder explosion and kept the pruning.

| Table size and pattern | Recommendation |
|---|---|
| Under 1 TB | Don't partition. Let file statistics and clustering do the skipping. |
| 1 TB to 100 TB | Liquid clustering on the common filter columns. |
| Over 100 TB, with a very clear date filter | Try liquid clustering first; date partitions only if you have measured a need. |
| Any table | Every partition, if used, should hold at least 1 GB. |

```python
# Spark partitions vs table partitions: different things
df = spark.table("omni.bronze.orders_raw")
df.rdd.getNumPartitions()          # in-memory chunks = tasks in the next stage

df.repartition(200, "store_id")    # full shuffle into 200 partitions by key
df.coalesce(50)                    # merge partitions without a full shuffle (can only reduce)

spark.conf.get("spark.sql.shuffle.partitions")   # partitions after a join or groupBy
```

```sql
-- Instead of PARTITIONED BY (store_id, order_date):
CREATE TABLE omni.bronze.orders_raw (
  order_date DATE, store_id STRING, order_line_id BIGINT, payload STRING, _ingest_ts TIMESTAMP)
CLUSTER BY (order_date, store_id);

-- Or let predictive optimization choose keys from the query history (UC managed tables)
ALTER TABLE omni.bronze.orders_raw CLUSTER BY AUTO;
```

> 🔗 **Deep dive:** [Chapter 4 · Azure Databricks and Apache Spark internals](#de-spark-internals) explains tasks, stages and shuffles. For partitioning inside an OLTP database, see [declarative partitioning in PostgreSQL](#db-postgres-scale/h-declarative-partitioning-one-logical-table-many-physical-ones).

**What great candidates add:**
- Partition pruning only works if the filter can be pushed down. Wrapping the column in a function (`WHERE year(sale_date) = 2026`), comparing with the wrong type, or filtering through a join on a non-partition column can all defeat it.
- `repartition` shuffles and can increase or decrease the count; `coalesce` only merges and can leave unbalanced partitions. Use `coalesce` to cut the number of output files, `repartition` to rebalance by a key.
- Bucketing is not supported on Delta or Unity Catalog tables, so answers built on `CLUSTERED BY ... INTO n BUCKETS` are out of date for this stack.

**Red flags:**
- Partitioning by a high-cardinality column such as customer or order ID.
- "More partitions means more parallelism, so it's faster."
- Confusing `spark.sql.shuffle.partitions` with table partitions.

**Interviewer follow-up:** *A query filters on `sale_date` but still reads every file. Why might pruning not happen?*

**Answer:** Common causes: the filter applies a function to the column (`to_date(sale_ts)` when the table is partitioned on `sale_date`); the literal has a different type, forcing a cast on the column; the filter arrives through a join and the optimizer cannot push it down (dynamic file pruning helps on Databricks with Photon); or the table is clustered but has never been optimized, so files hold mixed dates and their min and max ranges overlap. `EXPLAIN` shows whether the filter reached the scan, and the query profile shows files read versus files pruned.

**Interviewer follow-up:** *When would you call `repartition` before a write?*

**Answer:** When the data is badly skewed or spread across far too many tiny partitions, and the output file count matters. For example, after a filter leaves 2,000 nearly empty partitions, `coalesce(16)` before the write produces 16 reasonable files instead of 2,000 tiny ones. On Databricks, optimized writes and auto compaction (on by default for MERGE, UPDATE and DELETE) often make manual repartitioning unnecessary, so measure first.

---

### Q16. What does "data quality" mean in a pipeline, and where would you put the checks?

**Short answer:** Data quality means the data is fit for its use. The usual dimensions are **completeness** (all the rows and fields arrived), **validity** (values match types, ranges and formats), **uniqueness** (no duplicate keys), **consistency** (it agrees with other data, for example every order line has an order), **accuracy** (it matches reality) and **freshness** (it arrived on time). Put checks at the **gates between layers**: schema and volume checks when data lands in bronze, row-level rules with **quarantine or fail** between bronze and silver, and business reconciliation and freshness checks before gold is published. Tools include Lakeflow pipeline **expectations**, dbt tests and model contracts, Great Expectations (GX Core 1.25.0) and Soda Core v4 contracts. Decide per rule whether a failure **warns, drops the row, or stops the pipeline**.

**Full answer:**

The analogy: airport security has more than one checkpoint. Check-in checks you have a ticket. Security checks what you carry. The gate checks you are on the right flight. A pipeline needs the same layered checks, each catching a different kind of problem.

```mermaid
flowchart LR
  SRC["Sources"] --> B["bronze<br/>schema, volume, freshness"]
  B --> G1{"Row rules pass?"}
  G1 -->|"yes"| S["silver"]
  G1 -->|"no, bad rows"| Q["quarantine table<br/>with reason"]
  S --> G2{"Reconciles with<br/>source totals?"}
  G2 -->|"yes"| GD["gold published"]
  G2 -->|"no"| STOP["Stop and alert<br/>keep yesterday's gold"]
```

**OmniRetail's week-1 lesson:** the schema change that corrupted history passed every check, because there were none. Here is what you add first, in the order that catches the most damage for the least work:

| Check | Dimension | Where | On failure |
|---|---|---|---|
| Expected columns and types | Validity | bronze to silver | Fail the batch |
| Row count within 30% of the same weekday last week | Completeness | bronze | Warn; fail if under 50% |
| `order_id` unique in silver | Uniqueness | silver | Fail |
| Every order line has an order | Consistency | silver | Quarantine the orphans |
| `net_amount` between 0 and an agreed maximum | Validity | silver | Quarantine |
| Gold daily net sales within 0.5% of the source system total | Accuracy | before gold publish | Stop and keep yesterday's gold |
| Gold refreshed by 6:30 AM | Freshness | gold | Page the on-call engineer |

A taste of Lakeflow pipeline expectations (Tier 2's [Q32](#de-interview-tier2) goes deeper):

```python
from pyspark import pipelines as dp

@dp.table(name="silver_orders")
@dp.expect_or_fail("valid_schema_order_id", "order_id IS NOT NULL")
@dp.expect_or_drop("non_negative_amount", "net_amount >= 0")
@dp.expect("known_channel", "channel IN ('STORE', 'ONLINE', 'APP')")   # warn only, record metrics
def silver_orders():
    return spark.readStream.table("omni.bronze.orders_raw")
```

Spark 4's **ANSI mode**, on by default since Spark 4.0, also helps: an invalid cast such as `CAST('12,99' AS DECIMAL(18, 2))` now raises an error instead of quietly producing `NULL`. Pipelines that relied on silent nulls will start failing after an upgrade, which is usually a good thing, but plan for it.

> 🔗 **Deep dive:** [Chapter 8 · Data contracts, data quality, governance and data FinOps](#de-quality-governance) covers contracts, anomaly detection and the dollars-to-cents incident. The governance "why" is in the Enterprise Architecture track's [data contracts: an API for data](#ea-data-ai/h-data-contracts-an-api-for-data).

**What great candidates add:**
- Row rules catch bad *values*; they do not catch a **unit change**. When `price` silently switches from dollars to cents, every row is valid. Only **distribution checks** (the average price jumped 100 times) or a **data contract** with the producer catch it.
- Quarantine is not a bin. Quarantined rows need an owner, a reason column, a dashboard and a replay path once fixed.
- Databricks' data quality monitoring (formerly Lakehouse Monitoring) adds **anomaly detection** for freshness and completeness at schema level without writing rules, which is a good safety net for hundreds of tables.
- Tool licences changed: Soda Core v4's main branch is under the Elastic License 2.0, while GX Core is Apache 2.0. Check licences before you standardise.

**Red flags:**
- "We check quality in the dashboard."
- Every rule set to "fail", so the pipeline stops every night and people learn to ignore it.
- Every rule set to "warn", so nothing ever stops bad data.

**Interviewer follow-up:** *When should a rule fail the pipeline, and when should it drop or quarantine rows?*

**Answer:** Fail when a breach means the whole batch is untrustworthy: wrong schema, a duplicated primary key in silver, a volume collapse, or totals that don't reconcile. Publishing would mislead everyone, and yesterday's correct gold is better than today's wrong one. Drop or quarantine when the problem is local to some rows and the rest of the batch is sound: one store's malformed records, an order line with a negative amount. Warn when you are still learning what "normal" looks like. Review the warnings monthly and promote stable ones to drop or fail.

**Interviewer follow-up:** *How would you detect the dollars-to-cents change before it reaches the CFO?*

**Answer:** Three layers. A data contract with the product team that states `price` is in dollars with two decimal places, so the change has to be negotiated. A distribution check in silver comparing today's median and 95th-percentile price per category with the trailing 28 days, failing on a jump of more than, say, 5 times. And a reconciliation check before gold: today's net sales against the payment provider's settlement totals. Any one of them would catch it; together they make it nearly impossible to miss.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| ETL or ELT by default on a lakehouse? | ELT (really EtLT): land raw, transform inside the platform. |
| What does bronze promise? | Completeness: raw, append-only and replayable. |
| What does silver promise? | Correctness: typed, validated, deduplicated, conformed. |
| What does gold promise? | Meaning: a declared grain and agreed metrics. |
| Is medallion mandatory? | No: Databricks calls it a best practice, Fabric its recommended design. |
| Idempotent daily load in Delta? | Overwrite the day with `replaceWhere`, or MERGE on a key. |
| Idempotent appends from a stream? | `txnAppId` + `txnVersion`, or the checkpoint plus Delta. |
| MERGE fails with "multiple source rows matched"? | Deduplicate the source on the key first. |
| `WHEN NOT MATCHED BY SOURCE DELETE` is safe when? | Only with a complete snapshot source. |
| SCD Type 2 in one line? | Close the current row, insert a new row with a new surrogate key. |
| SCD Type 4, per Kimball? | A mini-dimension, not a history table. |
| First step in a star schema? | Declare the grain. |
| Stock on hand is? | A periodic snapshot fact, semi-additive. |
| Best watermark column in SQL Server? | `rowversion`, read up to `MIN_ACTIVE_ROWVERSION()`. |
| Watermark loads miss? | Hard deletes and late commits with old timestamps. |
| CDC reads what? | The transaction log. |
| Change Tracking gives you? | Which keys changed and how, not the old values. |
| PostgreSQL CDC risk? | A stalled replication slot holding WAL until the disk fills. |
| ADF dataset in Fabric? | Gone: settings live on the activity; linked services become connections. |
| Reach an on-premises database from ADF? | Self-hosted IR, outbound-only, at least two nodes. |
| Its Fabric equivalent? | The on-premises data gateway. |
| Each hour processed once, with backfill? | Tumbling window trigger with a `maxConcurrency` limit. |
| Delta is a? | Table format: Parquet plus a transaction log. |
| Partition a 400 GB table? | No: use liquid clustering or nothing. |
| Minimum data per partition? | About 1 GB. |
| Spark 4 ANSI mode effect on bad casts? | They raise errors instead of returning `NULL`. |
| ADF status in 2026? | Supported; Fabric Data Factory recommended for new work. |

## Where to go next

- [Tier 2](#de-interview-tier2): metadata-driven ADF, tumbling window backfills, Spark shuffle, skew and salting, AQE, spill, OOM, small files, broadcast joins, Catalyst, the Delta log, liquid clustering, VACUUM, streaming watermarks, Auto Loader, Lakeflow pipelines, Unity Catalog, Snowflake, Fabric capacity and dbt.
- [Tier 3](#de-interview-tier3): CDC at scale, platform trade-offs, vector sync and data FinOps.
- [The OmniRetail Data story](#de-story) and the [cheat sheet](#de-cheatsheet).
- Chapters: [ELT and medallion](#de-elt-medallion), [connecting operational databases](#de-oltp-ingestion), [ADF and orchestration](#de-adf-orchestration), [Spark internals](#de-spark-internals), [Delta and streaming](#de-delta-streaming), [warehouses](#de-warehouse-showdown), [vector pipelines](#de-vector-pipelines), [quality, governance and FinOps](#de-quality-governance).
- Related tracks: [System Design: data pipelines](#sd-data-pipelines), [Messaging: delivery and idempotency](#messaging-delivery), [Databases: cloud migrations and CDC](#db-cloud-migrations), [Security: managed identities](#sec-managed-identity), [Enterprise Architecture: data and AI governance](#ea-data-ai), [Azure: private endpoints](#az-private-endpoints-dns).

## Sources

- Databricks, medallion architecture: https://docs.databricks.com/aws/en/lakehouse/medallion
- Microsoft Fabric, medallion lakehouse architecture: https://learn.microsoft.com/en-us/fabric/onelake/onelake-medallion-lakehouse-architecture
- Delta Lake releases: https://github.com/delta-io/delta/releases
- Delta Lake protocol: https://github.com/delta-io/delta/blob/master/PROTOCOL.md
- Azure Databricks, deletion vectors: https://learn.microsoft.com/en-us/azure/databricks/tables/features/deletion-vectors
- Azure Databricks, when to partition tables: https://learn.microsoft.com/en-us/azure/databricks/tables/partitions
- Azure Databricks, liquid clustering: https://learn.microsoft.com/en-us/azure/databricks/tables/clustering
- Azure Databricks, file size tuning: https://learn.microsoft.com/en-us/azure/databricks/tables/tune-file-size
- Databricks, Structured Streaming with Delta and idempotent writes: https://docs.databricks.com/aws/en/structured-streaming/delta-lake
- Databricks, triggers including available-now and real-time mode: https://docs.databricks.com/aws/en/structured-streaming/triggers
- Databricks, pipeline expectations: https://docs.databricks.com/aws/en/ldp/expectations
- Databricks, where is DLT: https://docs.databricks.com/aws/en/ldp/concepts/where-is-dlt
- Apache Spark 4.0.0 release notes (ANSI mode default): https://spark.apache.org/releases/spark-release-4-0-0.html
- Azure Data Factory introduction: https://learn.microsoft.com/en-us/azure/data-factory/introduction
- Fabric Data Factory compared with Azure Data Factory: https://learn.microsoft.com/en-us/fabric/data-factory/compare-fabric-data-factory-and-azure-data-factory
- Fabric Copy job: https://learn.microsoft.com/en-us/fabric/data-factory/what-is-copy-job
- Fabric mirroring overview: https://learn.microsoft.com/en-us/fabric/mirroring/overview
- Workflow Orchestration Manager (archived): https://learn.microsoft.com/en-us/previous-versions/azure/data-factory/concepts-workflow-orchestration-manager
- Debezium releases: https://debezium.io/releases/
- Debezium PostgreSQL connector: https://debezium.io/documentation/reference/stable/connectors/postgresql.html
- Kimball Group, dimensional modelling techniques: https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/
- Kimball Group, SCD Type 2, Type 4 and Type 6 pages (linked from the techniques index above)
- Great Expectations (GX Core) on PyPI: https://pypi.org/project/great-expectations/
- Soda Core: https://github.com/sodadata/soda-core
- Bitol Open Data Contract Standard releases: https://github.com/bitol-io/open-data-contract-standard/releases
