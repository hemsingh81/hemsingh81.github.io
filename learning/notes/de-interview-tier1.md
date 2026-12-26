---
title: Interview bank · Tier 1, ELT, medallion, ADF basics, SCD and ingestion
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: Sixteen basic data engineering questions. They cover ETL vs ELT, batch vs streaming, the medallion layers, idempotent loads, MERGE, SCD types, star schemas, watermark loads, CDC, Azure Data Factory parts, integration runtimes, triggers, Parquet vs Delta, partitioning and data quality. Each has a short answer, a full OmniRetail answer, red flags and follow-up questions.
---

"What is one row in this table?" It's an easy question, and the candidate says nothing for four seconds. The interviewer has already written something down. After this page, you can answer 16 basics like this one in one clear sentence. You can also say how each of them breaks in production.

## Learning objectives

After reading this page, you'll be able to:

- Explain ELT, batch, streaming and the medallion layers in plain words.
- Describe how to make a load safe to run twice.
- Compare SCD types, star schemas, facts and dimensions.
- Choose between watermark loads, Change Tracking and CDC.
- Name the parts of Azure Data Factory and what each does.

## In short

This is part 1 of the Data Engineering and Data Platforms interview bank: **Q1–Q16, the basics**. These questions start almost every interview for data engineers, analytics engineers and data platform roles:

- What is the difference between ETL and ELT?
- When is streaming worth it?
- What belongs in bronze, silver and gold?
- Why did a retry double one day of sales?
- How do MERGE and SCD Type 2 really work?
- How do you read changes from a production database without harming it?
- What are the parts of Azure Data Factory, and why does a self-hosted integration runtime exist?

Every answer uses **OmniRetail Data**. This is the data team of a US and UK retailer with stores, online sales, a loyalty programme and a customer-service chatbot. You joined as the principal data platform architect in week 1. That week:

- the nightly SQL Server reporting jobs crashed at **6:00 AM**,
- a retry doubled one day of sales,
- nobody in the room could agree on what "revenue" meant.

Each question shows how a strong candidate explains how it works, the trap and the fix, using that story.

> **Aha!** Tier 1 questions are not "easy" questions. They are *minimum level* questions. An interviewer may hear "we make it idempotent by being careful not to run it twice", or "SCD Type 2 means we keep a history table". Then they quietly score all your later answers lower, because your basics have a gap.

## How to use this bank

### How answers are scored

At this level, interviewers do not check if you can repeat documentation. They listen for five things. For example, almost everybody can say that gold comes after silver. The panel wants to hear what gold promises that silver doesn't.

| What they score | What it sounds like when you get it right |
|---|---|
| **Precision** | You use the exact words: "the grain is one row per order line", "the watermark is captured before the read", "Delta is a table format, not a file format". |
| **Mechanism** | You can say what happens inside: which files are rewritten, which log is read, which lock is taken. |
| **Failure first** | You say how the pipeline breaks (retry, late row, schema change, deleted row) before you describe the fix. |
| **Trade-offs** | You know when a pattern is too much: not every table needs CDC, and not every source needs three layers. |
| **Platform mapping** | You name the real Azure, Databricks or Fabric feature you would use. You add "check the current docs" for things that change often. |

### The answer framework

Use the same five steps for almost every question:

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

> **Try this yourself:** for each question, answer the interviewer's follow-ups first, before you read the full answer. If you can answer them, you know the topic. If you cannot, the full answer shows you what you were missing.

---

## Foundations: moving data and keeping it honest

### Q1. What is the difference between ETL and ELT, and why did ELT become the default?

> **The idea:** The real difference is when you change the data. If you keep the raw copy first, you can redo any change without asking the source again.

**Short answer:** In **ETL** (extract, transform, load), a separate engine changes the data *before* it reaches the target. So only the cleaned result arrives. In **ELT** (extract, load, transform), you first store the data **raw** in cheap storage.

Then you transform it **inside** the target platform with SQL or Spark. ELT became the normal choice for three reasons. Cloud storage is cheap. Compute can grow and shrink separately from storage. And the raw copy lets you **run any transformation again without going back to the source**.

ETL is still useful when data must be cleaned or masked before it is allowed to arrive, or when the target is small and cannot do heavy work.

**Full answer:**

The comparison: ETL is a cook who cuts the vegetables at the market and brings home only the cooked dish. If the recipe changes, you go back to the market. ELT is a cook who brings all the shopping home and puts it in the fridge. If the recipe changes, you open the fridge.

**OmniRetail's week-1 crisis:** Rahul's nightly chain was classic ETL, and it had worked for six years.

1. At 01:00, a cron job (scheduled task) on a Linux VM exported yesterday's orders from Azure SQL to CSV files.
2. A SQL Agent job called `NightlySalesRollup` loaded them into staging (a holding area) on a reporting SQL Server.
3. A stored procedure of 2,400 lines cleaned, joined and totalled them into `rpt.DailySales`.

Only the summary was kept. The procedure ran out of tempdb space (temporary database space) at 05:52 and failed at 06:00. There was no raw copy to restart from, so the instructions said to run the whole chain again from step 1. Anita's 7:00 AM executive dashboard had no Sunday.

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

A very small ELT step in Databricks: load first, then transform with SQL.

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
- Most real platforms are **EtLT**. A small "t" happens at loading: fixing types, hashing or tokenising (replacing with codes) personal data, and adding load details such as `_ingest_ts` and `_source_file`. The big "T" happens inside the platform.
- ELT moves the cost from the network and the source to **storage and platform compute**. So it needs cost control: rules for how long bronze is kept, and no "transform everything every night" jobs.
- The raw layer lets you **run things again**. It is not a rubbish dump. Every raw table still needs an owner, a retention period and an access policy.

**Red flags:**
- "ELT means we don't transform the data."
- "ETL is old, so we never transform before loading." (Then where is the personal data masked?)
- Treating ELT as a tool choice ("we use dbt, so we do ELT"), not a choice about *where* the transform runs.

**Interviewer follow-up:** *Rekha, the governance lead, says customer emails and phone numbers must never reach the lake as readable text. Does ELT still work?*

**Answer:** Yes, as EtLT. During loading, you do the one transform that must happen first: hash or tokenise the direct identifiers in the copy step. Or you write them to a separate, very restricted bronze table that only the identity-matching job can read.

Everything else stays ELT. In Unity Catalog, you add column masks or attribute-based policies on the other sensitive columns. You also keep any raw table with personal data for only a short time.

The rule: before loading, transform only what the law or policy requires, and nothing more.

**Interviewer follow-up:** *When would you still choose classic ETL?*

**Answer:** In three cases:

1. The target cannot do the work, for example a small live database or a SaaS API that only accepts clean records (reverse ETL is ETL by nature).
2. The law does not allow the raw data to arrive at all.
3. The transform makes the data much smaller at the start, for example totalling fast device readings before they cross an expensive or slow link.

In other cases, loading raw first is cheaper to run, because every fix is a re-run, not a new extract.

---

### Q2. Batch vs streaming: how do you decide, and what is micro-batch?

> **The idea:** Start from how late the answer may be. Faster delivery costs more and adds harder problems, so only pay for it when a decision depends on it.

**Short answer:** **Batch** processes a fixed set of data on a schedule (every night, every hour). **Streaming** processes data that never ends, all the time, with delay of seconds or less. **Micro-batch**, the default in Spark Structured Streaming, is in the middle.

The engine treats the stream as a table that keeps growing, and processes new rows in small, frequent batches. The choice is **how little delay the business needs, against cost and difficulty**. Streaming adds event time, late data, stored state, checkpoints and compute that is always on.

Choose streaming when a decision changes within minutes; otherwise use batch.

**Full answer:**

The comparison: batch is the post office that delivers once a day. Streaming is a messenger who brings each letter the moment it is sent. Micro-batch is a messenger who makes a trip every 30 seconds with whatever has arrived.

At OmniRetail, the choice comes from each use:

| Use case | Freshness the business really needs | Choice |
|---|---|---|
| Executive sales dashboard at 7:00 AM | Yesterday, complete and correct | Nightly batch, with an hourly refresh for the current day |
| Store replenishment | Within an hour | Hourly batch or incremental streaming with `availableNow` |
| Stock levels and prices for Nikhil's chatbot | Minutes, or it quotes yesterday's prices | Streaming from CDC |
| Fraud signals on online payments | Seconds | Streaming, possibly real-time mode |

```mermaid
flowchart LR
  N["Nightly batch<br/>hours"] --> H["Hourly batch<br/>under an hour"]
  H --> MB["Micro-batch streaming<br/>seconds to minutes"]
  MB --> RT["Real-time mode<br/>milliseconds"]
```

An important point about Structured Streaming: the same query can run as a stream or as a scheduled batch of only new data. Only the **trigger** (the run setting) is different. The checkpoint remembers what was already processed.

So an hourly job with `availableNow` processes only new data and then stops. This costs much less than a cluster that is always on.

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

For delays under one second, Structured Streaming has a real-time mode, which became GA on Databricks on 2026-03-19 (DBR 16.4 and later). It has real limits: only Kafka-style sources and targets (Event Hubs through the Kafka endpoint), no Delta source or target, and no `foreachBatch`. So check the current docs before you promise it.

> 🔗 **Deep dive:** [Chapter 5 · Delta Lake, Unity Catalog and streaming pipelines](#de-delta-streaming) covers event time, watermarks and checkpoints. For message brokers and delivery guarantees, see [Kafka and Azure Event Hubs](#messaging-kafka).

**What great candidates add:**
- "Streaming" is a **choice about delay**, not a technology. Kafka with a reader that runs nightly is batch. A SQL query that runs every minute is close to streaming.
- Streaming makes you answer questions that batch hides: **event time or processing time**, how late data can arrive, and what "exactly once" means from start to end.
- **Kappa** means one streaming code path, and you replay the log to rebuild. **Lambda** means separate batch and speed layers. With Delta and `availableNow`, many teams get one code path without paying for compute that is always on.

**Red flags:**
- "We should make everything real-time."
- "Streaming means Kafka."
- No mention of cost: an always-on cluster for data that is read once a day.

**Interviewer follow-up:** *Anita asks for a "real-time" executive dashboard. What do you ask before you build anything?*

**Answer:** Three questions. What decision will someone make differently if the number is five minutes old, not an hour old? Who looks at it, and how often?

What costs more, a wrong number or a late one? Usually the honest answer is "hourly is fine, but it must be right at 7:00 AM". Then I agree a **freshness SLO** (target), for example data no more than 60 minutes old during shop hours.

And I build an hourly incremental job, not a stream that is always on.

**Interviewer follow-up:** *What does `availableNow` give you that a plain batch read does not?*

**Answer:** Memory (state). A simple batch read remembers nothing, so you must build your own watermark to avoid reading old data again. `availableNow` uses the streaming checkpoint to know exactly which files or table versions were already processed.

It processes all new data (in several micro-batches if needed, within rate limits) and stops. You get incremental, exactly-once processing into Delta, with batch-style scheduling and cost. It replaced the old `Trigger.Once`.

---

### Q3. Explain the medallion architecture. What goes in bronze, silver and gold?

> **The idea:** Each layer makes a different promise about quality. Bronze keeps what arrived, silver cleans it and gold shapes it for people who use it.

**Short answer:** Medallion is a way to arrange a lakehouse in layers. **Bronze** holds data as it arrived: raw, only added to, with load details, so you can replay anything. **Silver** holds cleaned, checked, de-duplicated and standardised data, usually one table per business object (orders, customers, products), with a fixed schema.

**Gold** holds data ready for business use: star schemas, totals and features for BI, reports and ML. Databricks calls it "a recommended best practice but not a requirement"; Fabric calls it "the recommended design approach".

The value is not the names. It is the **promise** each layer makes to its readers.

**Full answer:**

The comparison: a water treatment works. Bronze is the reservoir (lake of stored water): everything that came in, untouched, so you can test it again later. Silver is the treated water: filtered and safe. Gold is bottled water with a label: packed for one use.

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

At OmniRetail, each layer has a fixed place. In the ADLS Gen2 account `stomnilakeprod`, there are containers `bronze`, `silver` and `gold`. In the Unity Catalog catalog `omni`, there are schemas of the same names.

| Layer | What goes in | Rules OmniRetail enforces | Who reads it |
|---|---|---|---|
| **bronze** | Raw rows and files exactly as received, plus `_ingest_ts`, `_source_system`, `_source_file`, `_batch_id` | Only add rows; no business logic; schema applied when read, with a column for unexpected data; keep personal data for a short time | Platform engineers and pipelines only |
| **silver** | One table per business object: `silver.orders`, `silver.dim_customer` (SCD2), `silver.products` | Types and checks applied; duplicates removed by business key; contracts enforced; quarantine for bad rows | Engineers, analysts, data scientists |
| **gold** | `gold.fact_sales`, shared dimensions, daily totals, features | Grain stated; agreed metric meanings; a named owner; tested | BI, executives, the chatbot, ML |

**How the layers fixed the week-1 schema crisis.** A marketplace supplier added a `loyalty_points` column into the middle of its CSV file. Rahul's loader matched columns by position, so discounts went into the tax column.

Then its nightly 90-day reload silently rewrote ninety days of history. With medallion, the raw rows stay untouched in bronze. Silver's schema check stops the bad batch at the gate.

After the fix, you rebuild silver and gold for the affected days **from bronze**, without touching production.

> **Watch out!** "Gold" does not mean "a copy of silver with a new name". Gold tables need a stated grain (what one row means), an owner and agreed metric meanings. Without them, you have three copies of the same mess and three storage bills.

**What great candidates add:**
- Layers are **quality promises**, not folders. Bronze promises everything is there, silver promises it is correct, gold promises it has clear meaning.
- Fabric options: a lakehouse per layer, or lakehouses for bronze and silver with a warehouse for gold. Microsoft recommends a workspace per layer, shortcuts (links, not copies) in bronze, and materialized lake views (saved results) to build silver and gold.
- Access is different for each layer. Bronze often holds the most sensitive data, so it gets the strictest access, not the loosest.
- Not every source needs three steps. A small reference list can go straight to silver. A "platinum" or seventh layer is usually a warning sign.

**Red flags:**
- "Users query bronze because it has everything."
- Removing duplicates in gold, so every gold table does it differently.
- Medallion as only a naming style, with no rules about what each layer guarantees.

**Interviewer follow-up:** *Where exactly do you deduplicate, and why there?*

**Answer:** In the step from bronze to silver, once, on the business key. Keep the latest version by a fixed order (for example `ORDER BY _source_lsn DESC, _ingest_ts DESC`). Doing it in silver means every gold table and every user gets the same answer.

Doing it in bronze would destroy the raw proof you need for replay or audit. Doing it in gold means five teams write five slightly different rules.

**Interviewer follow-up:** *Vikram, the CDO, asks why the storage bill went up when you "just reorganised folders". What do you tell him?*

**Answer:** Medallion stores the same facts more than once on purpose, because cheap storage buys cheap recovery and fast reads. Then I show how we control the cost:

- keep raw data in bronze for, say, 90 days unless a rule requires more, and move old files to a cheaper storage tier,
- compressed Delta in silver and gold,
- VACUUM (delete unused old files) on a schedule,
- no gold tables that nobody reads.

We pay a known storage cost to avoid the unknown cost of another 6:00 AM failure with no raw copy.

---

### Q4. What does "idempotent" mean for a data pipeline, and how do you make a load idempotent?

> **The idea:** Retries will happen. An idempotent load is one where a second run with the same input changes nothing.

**Short answer:** A load is **idempotent** if running it twice (or ten times) with the same input leaves the target the same as running it once. Pipelines retry: schedulers retry failed tasks, people run jobs again, and events can be delivered more than once. So every write must be safe to repeat. The main patterns:

- **Replace a whole slice**: overwrite the partition or date range that the batch owns (`replaceWhere` in Delta).
- **Upsert on a business key** with `MERGE`.
- **Record a batch ID**, so a repeat is found and skipped (Delta's `txnAppId` and `txnVersion`).
- **Delete then insert inside one transaction.**

A plain `INSERT INTO ... SELECT` with no key is the classic load that is not idempotent.

**Full answer:**

The comparison: a light switch and a doorbell. Pressing "on" twice leaves the light on: idempotent. Pressing the doorbell twice rings it twice: not idempotent. Every pipeline write should work like the light switch.

**OmniRetail's week-1 crisis:** the `NightlySalesRollup` stored procedure started with a plain `INSERT INTO rpt.DailySales SELECT ...` from staging. On Monday it saved all of Sunday's insert. Then it ran out of tempdb space in the next step (the online-channel summary) and failed at 06:00.

The instructions said "rerun from step 1", so at 06:40 the night operator did. The rerun inserted everything again. At 07:55 the dashboard showed Sunday at **$8.2M**, but the real figure was **$4.1M**.

Rahul's procedure was not careless. It was safe while it ran as one transaction. It became unsafe when someone split it in two to stop the log growing.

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

This is where the interviewer tests if you understood the trap:

> **Interviewer:** "The job failed at 06:00. So Sunday was empty, wasn't it?"
>
> **Candidate:** "I thought so too, at first. But the insert was already saved. Only the step after it failed."
>
> **Interviewer:** "And what did the rerun find?"
>
> **Candidate:** "A full Sunday. So it added a second one."

The fix depends on the shape of the data:

| Pattern | Use when | Delta or SQL tool |
|---|---|---|
| **Replace the slice** | The batch owns a whole date or partition | `replaceWhere`, `INSERT OVERWRITE ... PARTITION`, or `DELETE` + `INSERT` in one transaction |
| **Upsert on a key** | Rows can change; batches overlap | `MERGE` on the business key, with a de-duplicated source |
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

> 🔗 **Deep dive:** the same rule applies to programs that read messages. The Messaging track explains idempotency keys and "already processed" stores in [idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless).

**What great candidates add:**
- **Exactly once is a property of the whole chain**: delivery that may repeat, plus a target that handles repeats safely. Structured Streaming into Delta gets it from the checkpoint plus the Delta log.
- Idempotency must be **deterministic** (same every time): the same input must produce the same rows. `current_timestamp()` in a key, or `row_number()` without a full tie-breaker, breaks it silently.
- Side effects (actions outside the data) are the hard part. A pipeline that also sends emails or calls an API needs its own de-duplication key for that call. If not, a retry emails customers twice.
- Give the run the **logical date** it processes as a parameter, not "today". Then a retry the next morning still processes yesterday.

**Red flags:**
- "We make sure it only runs once." (The scheduler, the network and the person on call will prove you wrong.)
- `INSERT INTO fact SELECT ...` with no key and no slice.
- Trusting that "the job failed, so nothing was written". Half-saved data is the whole problem.

**Interviewer follow-up:** *Is MERGE always idempotent?*

**Answer:** No. There are two traps.

1. If the update adds to a value, such as `SET qty = t.qty + s.qty`, a second run adds the amount again. The update must set full values from the source.
2. If the source has two rows for the same key, Delta fails with a "multiple source rows matched" error. On some engines, the result depends on row order.

So first remove duplicate keys from the source, with a fixed tie-breaker. Always set values; never add to them.

**Interviewer follow-up:** *A Structured Streaming job writes to Delta with `foreachBatch` and a MERGE. The cluster dies mid-batch and restarts. What happens?*

**Answer:** The checkpoint records which micro-batch was running. So the restarted query runs that batch again with the same `batch_id`. If the MERGE had already committed, it runs again.

A MERGE that sets full values from a de-duplicated source is naturally idempotent, so the result is the same. For appends inside `foreachBatch`, pass `txnAppId` (a fixed text for this query) and `txnVersion` (the `batch_id`), so Delta skips the repeat commit.

If you ever start a new checkpoint, change the `txnAppId`. If not, Delta will skip batches it thinks it has already seen.

**Interviewer follow-up:** *Rahul asks, kindly, why his job worked for six years if it was "wrong".*

**Answer:** Because for six years nothing failed in the middle of the insert. The procedure ran as one transaction until it was split to stop the log growing. And the data was small enough that the job finished long before anyone looked.

The design assumed nothing would fail. The new platform assumes anything can fail at any step, so a retry is a normal event, not an incident. The environment changed.

It is not a judgement on the person who built what the business needed then.

---
## Loading and modelling: MERGE, SCD and the star schema

### Q5. How does MERGE work, and what goes wrong with it in production?

> **The idea:** `MERGE` matches new rows to old rows, then updates or inserts. It only works well when the source has one row for each key.

**Short answer:** `MERGE` (an upsert) compares a **source** set with a **target** table using a join condition. In one all-or-nothing statement it:

- updates the rows that match (`WHEN MATCHED`),
- inserts the new ones (`WHEN NOT MATCHED`),
- can delete target rows that the source no longer has (`WHEN NOT MATCHED BY SOURCE`).

In Delta Lake it is a transaction. It finds the files with matching rows and writes new versions of them (or marks rows with deletion vectors). It adds new files for inserts. Then it commits everything as one log entry.

There are three production problems. One is a source with **repeated keys**. One is a **full scan of the target** because no files can be skipped. The third is a careless `NOT MATCHED BY SOURCE DELETE` with a source that holds **only changes**.

**Full answer:**

The comparison: a teacher updates the class list from a pile of change notes. For each note, find the pupil. If they are on the list, correct their details; if not, add them.

If the pile is the full class list, cross out anyone not in it. If the pile is only today's notes, crossing out everyone missing would empty the list.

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

Three details make this ready for production:

- The `ROW_NUMBER` step guarantees one source row per key.
- The `row_hash` comparison skips rows where nothing changed, so files are not rewritten for no reason.
- The date condition lets Delta skip files whose statistics show they hold only old orders.

On SQL Server and Azure SQL Database, T-SQL `MERGE` works in the same basic way. But two MERGE statements running at once can collide on the same key. Many teams add a `HOLDLOCK` hint, or use separate `UPDATE` and `INSERT` statements inside one transaction.

Check the current advice for your version before you make it your standard.

> 🔗 **Deep dive:** [Chapter 1](#de-elt-medallion) builds the full upsert pipeline, and [Chapter 5](#de-delta-streaming) shows MERGE inside a streaming `foreachBatch`.

**What great candidates add:**
- **Deletion vectors** make MERGE, UPDATE and DELETE cheaper. Delta marks changed rows in a small side file and does not rewrite the whole Parquet file. Readers apply the marks. A later `OPTIMIZE` or `REORG TABLE ... APPLY (PURGE)` rewrites the files for real. On Databricks they must be turned on for the table or by the workspace setting. Turning on liquid clustering turns them on.
- MERGE is a **join plus a rewrite**. So its cost depends on how many target *files* hold matching rows, not on how many rows changed. Clustering the target on the merge key (liquid clustering, Q28 in Tier 2) keeps the matches in few files.
- `WHEN NOT MATCHED BY SOURCE` is safe only when the source is a **full copy** of the data range you are syncing.

**Red flags:**
- Not removing duplicates from the source.
- "MERGE only touches the changed rows." (It rewrites the files that contain them, unless deletion vectors are on.)
- Using MERGE for an event table that only grows, where a simple append with a batch ID is cheaper.

**Interviewer follow-up:** *The silver orders MERGE went from 4 minutes to 50 minutes over three months, with the same daily change volume. Why?*

**Answer:** The target grew, and the MERGE scans all of it. With no condition that lets Delta skip files, every run joins the batch with the whole table. Late updates spread across many files cause many rewrites. Fix in this order:

1. Add a condition based on how far back changes can reach.
2. Cluster the target on `order_id` or `order_date`, so matches are in few files.
3. Turn on deletion vectors.
4. Check that `OPTIMIZE` runs (or predictive optimization is on), so the table is not millions of tiny files.

Then read the MERGE numbers in `DESCRIBE HISTORY`: `numTargetFilesRemoved` and `numTargetRowsCopied` show how much was rewritten.

**Interviewer follow-up:** *A colleague adds `WHEN NOT MATCHED BY SOURCE THEN DELETE` to the daily incremental MERGE "to handle deletes". What happens?*

**Answer:** The next run deletes every order that did not change yesterday, which is almost the whole table. The source holds only changes, not a full copy. So "not in the source" means "unchanged", not "deleted".

Deletes must arrive as clear events (a CDC delete or a soft-delete flag). Apply them with `WHEN MATCHED AND s._op = 'D' THEN DELETE`. Delta's time travel would let you restore the table.

But the real fix is a code review rule: use `NOT MATCHED BY SOURCE` only with a full-copy source, and limit it with a condition.

---

### Q6. Explain SCD Types 1, 2 and 3. How would you build `silver.dim_customer` as Type 2?

> **The idea:** A customer's details change over time. The SCD type says whether you overwrite the old value or keep the history.

**Short answer:** Slowly changing dimensions (SCD) describe what a dimension does when a value changes.

- **Type 1, "overwrite"**: replace the old value and keep no history.
- **Type 2, "add new row"**: close the current row by setting an end date and `is_current = false`. Then insert a new row with a **new surrogate key** (a key the warehouse makes up). So facts keep pointing to the version that was true when they happened.
- **Type 3, "add new attribute"**: keep the old value in an extra column, such as `previous_tier`. This gives one step of history.
- **Type 0** never changes.

Careful: Kimball's **Type 4** is a **mini-dimension** (a small separate table) for values that change fast, not "a history table".

**Full answer:**

The comparison: Type 1 is a pencil and a rubber. Type 2 is a diary: each change gets a new dated entry, and the old one stays. Type 3 is a sticky note on the page that says "used to be ...".

OmniRetail's loyalty customers change tier (level) and home city. Revenue by tier must use the tier the customer had **when they bought**, so tier is Type 2. Fixing a spelling mistake in a name should not create history, so name is Type 1.

| customer_sk | customer_id | name | loyalty_tier | city | effective_from | effective_to | is_current |
|---|---|---|---|---|---|---|---|
| 501 | C-10482 | masked, spelling fixed by Type 1 | Silver | Leeds | 2024-05-10 | 2026-03-01 | false |
| 877 | C-10482 | masked | Gold | Leeds | 2026-03-02 | 2026-11-30 | false |
| 1203 | C-10482 | masked | Gold | Manchester | 2026-12-01 | 9999-12-31 | true |

> **Watch out!** The name column is hidden (masked) on purpose. In OmniRetail's real tables, names are in a restricted column with a Unity Catalog mask. A Type 1 correction to a name still reaches every version row.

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

The classic Delta MERGE for SCD Type 2 uses one trick. A changed customer needs **two actions**: close the old row and insert a new one. But MERGE handles each source row only once.

So you put the changes in twice: once with the key (to close the old row) and once with a null key (to force an insert).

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

If you use Lakeflow pipelines (earlier called Delta Live Tables), the AUTO CDC flow can keep SCD Type 1 or Type 2 for you from a change feed. Open-source Spark Declarative Pipelines added SCD Type 2 in Spark 4.3.

The Python function names changed with the new product name. So treat any code example as the shape only, and check the current docs.

**What great candidates add:**
- It is normal to mix types in one table: Type 2 for values you report history on, Type 1 for corrections. A **hash of the Type 2 columns** makes finding changes cheap.
- **Type 6** (Kimball: "add Type 1 attributes to a Type 2 dimension") puts the current value on every history row. Then one table can report "by the tier at the time" and "by today's tier".
- Use date ranges the same way everywhere. Decide if `effective_to` means the last valid day or the first invalid day. Ranges that are wrong by one day count facts twice.
- A late change (a tier change dated last week that arrives today) needs the history **cut again**, not just a new current row.

**Red flags:**
- "SCD Type 2 on every column."
- Using the natural key (`customer_id`) as the fact's foreign key, so history cannot be resolved.
- "Type 4 is the history table." This shows the candidate learned SCD from blog posts, not from Kimball.

**Interviewer follow-up:** *A customer changes tier twice within one daily batch. What does your MERGE do?*

**Answer:** As written, the source holds one row per customer. So only the latest change stays, and the middle tier is lost. Middle states may matter (they may for a loyalty audit). Then keep every change in the source and order by change time. Create the history rows one after another, each closing the one before.

Lakeflow's AUTO CDC does this with a sequencing column, which is one reason teams use it.

**Interviewer follow-up:** *How does a fact row find the right `customer_sk`?*

**Answer:** During loading, with a date range lookup. Join the order to `dim_customer` on `customer_id`, where `order_ts` is between `effective_from` and `effective_to`. Sometimes the customer record arrives after the order, so there is no dimension row yet.

Never drop the fact. OmniRetail's gold build points it at the **unknown member**, `customer_sk = -1`, so totals stay right. The daily rebuild is idempotent, so running that day again after the customer arrives gives the row the right key.

If late customers are common, use an **inferred member**: a placeholder row with the natural key and "unknown" values, updated with Type 1 when the real record arrives. Then you do not need the re-run.

---

### Q7. What is a star schema, and why does OmniRetail's gold layer use one?

> **The idea:** A star schema puts measurements in the middle and descriptions around them. That shape is easy for people to read and fast to query.

**Short answer:** A **star schema** has one **fact table** of measurements in the centre, at a **stated grain** (what one row means). Surrogate keys join it to **dimension tables** that describe who, what, where and when.

Dimension tables are **denormalised** (they repeat some values to avoid extra joins). It is Ralph Kimball's dimensional model. People understand it easily, and BI tools run it fast (few joins, simple filters).

It suits Power BI semantic models well. A **snowflake schema** splits dimensions into smaller tables. **One big table** (OBT) puts everything in one wide table.

Gold uses a star because the executive dashboard, Power BI and the analysts all need the same, agreed numbers.

**Full answer:**

The first step is always to **state the grain**: one row in `gold.fact_sales` is one **order line** (one product on one order). For example, a customer buys a tent, a lamp and a pair of socks together. That's one order, and three rows. Everything else follows from that sentence.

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
| **Star** | Fact + flat dimensions | BI, Power BI, one-off analysis | Some repeated data in dimensions |
| **Snowflake** | Dimensions split into smaller tables | Very large, shared hierarchies | More joins, harder for users |
| **One big table** | Everything in one wide table | A single dashboard, ML features | Repeated values, painful SCD, hard to reuse |
| **Data Vault** | Hubs, links, satellites | A combining layer with many sources that can be audited | Needs a star on top for users |

**Why gold, not silver?** Silver models the business **objects** as the sources see them. Gold models the **questions** the business asks. The 7:00 AM dashboard asks for "net sales by region, by channel, by day, compared with last year".

A star answers this with one fact and four small dimensions. Every report uses the same meaning of net sales.

> 🔗 **Deep dive:** [Chapter 6 · warehouse architecture and tuning](#de-warehouse-showdown) shows how the star performs on Databricks SQL, Fabric and Snowflake.

**What great candidates add:**
- **Conformed dimensions** (one `dim_store`, one `dim_date`, one `dim_product` shared by every fact) let you compare sales, returns and inventory. They are the real value.
- A **date dimension** with financial calendars, holidays and US and UK shop days is better than date functions in every report.
- Power BI's Direct Lake and import models work best with stars. Very wide flat tables waste memory and break relationships.
- A star still matters with lakehouses. Column-based engines make joins cheaper, but the **meaning** of a star is still how people think about business numbers.

**Red flags:**
- No declared grain ("it's the sales table").
- Joining facts directly to facts.

**Interviewer follow-up:** *Why not just give the analysts one big table?*

**Answer:** For one dashboard, one big table can be fine and fast. The trouble starts with the second and third use. Every new field means rebuilding the whole table.

SCD history must be copied onto every fact row. And each team builds its own wide table with its own meaning of revenue, which is exactly the week-1 problem. A star keeps one meaning per measure and one copy of each dimension.

If one report needs a flat table, build it as a gold view or total *on top of* the star.

**Interviewer follow-up:** *What is a conformed dimension, and what happens without one?*

**Answer:** A dimension with the same keys, fields and meaning for every fact that uses it. Without one, the e-commerce team's `store` table counts the website as store 999, and the finance team's counts it as a channel.

So "sales by store" and "returns by store" cannot be compared. At OmniRetail, one team owns `dim_store` and `dim_channel`, and every gold fact shares them.

---

### Q8. Fact vs dimension: how do you tell them apart, and what kinds of fact tables exist?

> **The idea:** A fact is something you measure. A dimension is what you use to filter or group it.

**Short answer:** A **fact** records a **measurement of a business event or state** at a stated grain: amounts and quantities, mostly numbers, and often ones you can add. A **dimension** gives the **background** you use to filter and group facts: product, store, customer, date. Kimball has four fact table types:

- **transaction**: one row per event,
- **periodic snapshot**: the state at regular times, such as stock in the shop each night,
- **accumulating snapshot**: one row per process, updated as it passes each step, such as order to delivery,
- **factless**: records that something happened, with no number.

Measures are **additive** (you can always add them), **semi-additive** (stock: you can add across stores but not across days) or **non-additive** (ratios, which you calculate again, not add).

**Full answer:**

A quick test: if you would **add or average** it, it is probably a fact measure. If you would **filter or group by** it, it is probably a dimension field.

| Item at OmniRetail | Fact or dimension | Why |
|---|---|---|
| Net amount of an order line | Fact measure, additive | You sum it across everything |
| Stock on hand per store per night | Periodic snapshot fact, **semi-additive** | Sum across stores, take the last or average across days |
| Order placed → picked → shipped → delivered | Accumulating snapshot fact | One row per order, updated at each milestone |
| Promotion a customer was eligible for but did not use | Factless fact | Records coverage with no measure |
| Product category, brand | Dimension attributes | You group by them |
| Order number | **Degenerate dimension** | Lives on the fact, no table of its own |
| Gross margin percentage | Non-additive | Compute from summed margin and summed sales, never sum the percentages |

The stock row is the one that catches people:

> **Interviewer:** "A store has 40 tents on Monday night and 40 on Tuesday night. How many tents is that?"
>
> **Candidate:** "40. They're the same tents. I can add stores, but I can't add nights."

**Week 1, "what is revenue?"** The board report showed three numbers for the same week (illustrative):

- finance's **$26.4M**: after returns, discounts and tax, by posting date,
- Anita's BI dashboard's **$28.9M**: total order value by order date, including cancelled orders,
- e-commerce's **$27.7M**: after discounts, by dispatch date.

The fix was not technical. Finance's meaning won, Anita became its named owner, and you wrote it into gold as one column:

```sql
-- gold.fact_sales measures: finance's definition, owned by Anita, recorded in the data contract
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

The state diagram is the life of one row in an accumulating snapshot. `gold.fact_order_fulfilment` has one row per order, with a date key and a time taken for each step, updated as the order moves.

> **Interview tip:** when asked "fact or dimension?", start with the **grain**. "Stock on hand is a periodic snapshot fact at store, product and day grain, and it is semi-additive" scores much higher than "it's a fact".

**What great candidates add:**
- Store the **full amounts** (quantity times price, after sharing out discounts) on the fact, not only unit prices. Then totals are right without recalculating.
- A **semantic or metrics layer** (one shared place for metric definitions) is where "revenue" should be defined once for every tool. Examples: Databricks metric views, Power BI measures, dbt's MetricFlow, which is now Apache 2.0.
- Some things are both. A product's list price is a dimension field. The price really charged on an order line is a fact.

**Red flags:**
- Summing stock across days.
- Storing ratios and averaging them.
- "Dimensions are small, facts are big" as the only distinction.

**Interviewer follow-up:** *Stock on hand: how would you model it, and what query mistake do you guard against?*

**Answer:** A periodic snapshot fact at store, product and day grain, loaded each night from the inventory system. The mistake is to add it over time: a week of stock is not seven times the stock.

In Power BI or the metric layer, define the measure as "closing balance" (the last day with data in the period) or "average daily stock". Allow plain totals only across stores and products.

**Interviewer follow-up:** *Where does a "return" go: as a negative row in `fact_sales`, or somewhere else?*

**Answer:** At OmniRetail, a bit of both. Finance's meaning of revenue subtracts returns on the sales line. So `gold.fact_sales` has `returned_amount`, and `net_amount` is gross minus discount, tax and returns, as [Chapter 1](#de-elt-medallion) builds it.

Returns also have their own dates, reasons and processes. So a separate `fact_returns`, one row per returned line, with the same conformed dimensions, answers "what came back, when and why". Do not add returns to `fact_sales` as negative rows.

That hides the return date and changes the fact's grain.

---
## Ingesting from operational databases

### Q9. How does a watermark (incremental) load work, and where does it break?

> **The idea:** A watermark is a bookmark in the source. You copy only what is newer than the bookmark, so anything that doesn't move the mark gets missed.

**Short answer:** A watermark load copies only the rows that changed since the last run. It uses a column that always goes up when a row changes, best a `rowversion` in SQL Server or a `modified_at` set by a trigger. The steps:

1. Keep the last loaded value in a control table (`etl.watermarks`).
2. **Read the new upper limit first.**
3. Copy rows where `col > old_watermark AND col <= new_upper_bound`.
4. Only then move the watermark forward, in a way that is safe to retry.

It breaks in four classic ways. **Hard deletes cannot be seen.** **Rows saved late with an older time are skipped.** **Updates that do not change the column are missed.** And **time zones and clock precision** create gaps or duplicates at the edges.

**Full answer:**

The comparison: a bookmark in an account book. Each night you read from the bookmark to the last line written, then move the bookmark. Two things can go wrong. Someone tears out a page (a delete). Or someone writes a line *above* your bookmark after you moved it (a late save with an old time).

**OmniRetail's month-1 crisis:** Rahul's hourly extract ran `SELECT * FROM dbo.Orders WHERE ModifiedAt > @last_run` on the production database. `Orders` has about 600 million rows and had no index on `ModifiedAt`. So each run scanned for 38 minutes, then locked the whole table, leaving 212 sessions waiting.

Checkout p95 (95 of 100 requests are faster than this) went from 300 ms to 9 seconds. 1,400 shopping baskets were given up in one hour. Suresh, the DBA, had good reason to fear reporting queries.

Worse, finance found 3,100 cancelled orders, worth about $210K, still counted as sales. An archiving job deletes cancelled orders completely, and a watermark cannot see a row that no longer exists.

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

Why `rowversion` and not `modified_at`? The database engine changes a `rowversion` on **every** update, so application code cannot forget to set it. A date set by the application at the start of a long transaction can be saved **after** your read, with a time **before** your watermark.

That row is never loaded. `MIN_ACTIVE_ROWVERSION()` stops exactly this, because it returns the lowest value still used by an open transaction.

| Failure | Symptom | Fix |
|---|---|---|
| Hard deletes | Cancelled orders stay in reports | Soft-delete flag, CDC or Change Tracking, or a regular key comparison |
| Late commit with old timestamp | A few rows missing, cannot be reproduced | `rowversion` with `MIN_ACTIVE_ROWVERSION()`, or a small overlap window plus MERGE |
| Update does not set the column | Changed rows never loaded again | A `rowversion` kept by the engine, or a trigger |
| Ties at the edges and time zones | Duplicates or gaps at the edges | Read the upper limit first, use `>` and `<=` (or `<` for the active version), store UTC |
| Watermark moved before the load committed | Lost data ranges after a failure | Move the watermark last, in the same step that can be retried |

> 🔗 **Deep dive:** [Chapter 2 · Connecting operational databases safely](#de-oltp-ingestion) compares watermarks, Change Tracking and CDC on Azure SQL and PostgreSQL.

**What great candidates add:**
- Load the range into bronze, then **MERGE** into silver. Then overlapping ranges do no harm, so a small safety overlap (reading the last few minutes again) is cheap protection.
- Read from a **readable secondary** (a read-only copy) or a geo-replica, if the business accepts a few seconds of delay. Then the extract never competes with checkout.
- An **index on the watermark column** turns the range read from a full scan into a quick search. Ask the DBA before you add it, because every index makes writes slower.
- Check if read committed snapshot isolation (RCSI: readers see the last saved copy) is on. Azure SQL Database turns it on by default for new databases, so readers do not block writers. Databases moved from your own servers sometimes have it off.

**Red flags:**
- "We use `GETDATE()` minus one hour."
- Updating the watermark at the start of the run.
- No plan for deletes.

**Interviewer follow-up:** *Why capture the new upper bound before the read, instead of taking `MAX(row_ver)` from the rows you just copied?*

**Answer:** Because rows keep arriving while you read. Say you take the maximum of what you copied. A row saved during the read may have a lower value. It can be missing from your result but below your new watermark.

Then it is skipped for ever. Reading the limit first fixes the range: everything up to it is read now, and everything after it is read next time. With `MIN_ACTIVE_ROWVERSION()` you also stop below any transaction that is still open.

**Interviewer follow-up:** *Suresh refuses to add a `rowversion` column to a 300-million-row ERP table. What are your options?*

**Answer:** Several options, cheapest first.

- **Change Tracking** records which primary keys changed, without changing the table's columns.
- **CDC** reads the transaction log, if we also need old and new values.
- **Fabric mirroring** for SQL Server handles the change feed for us, if the ERP's version and network allow it.
- For a table that changes little, do a full load each night into a staging table and find the differences in the lake by comparing hashes.

Each option moves work away from his production database. The choice depends on data size, allowed delay, and the licence and version of the ERP's SQL Server.

---

### Q10. What is change data capture (CDC), and how does it differ from Change Tracking and watermark loads?

> **The idea:** You can ask the table what looks new, or you can read the database's own record of changes. Only the second reliably sees deletes.

**Short answer:** **CDC** (change data capture) reads the database's **transaction log**. It turns every committed insert, update and delete into a change record, in commit order, usually with old and new values. Because it reads the log and does not query tables, it sees **hard deletes**, adds little load to the source, and never misses a late commit.

**SQL Server Change Tracking** is lighter. It records *which* primary keys changed and what happened, but not old values or middle states, so you join back to the table for current values. A **watermark load** is a query on a column and sees neither deletes nor middle changes.

The main CDC options on Azure are:

- SQL Server and Azure SQL CDC,
- PostgreSQL logical decoding with `pgoutput`,
- Debezium,
- ADF and Fabric Copy job CDC,
- Fabric mirroring,
- Lakeflow Connect.

**Full answer:**

The comparison: a watermark load takes a photo of the warehouse shelves each hour and compares photos. It misses anything that came and went between them. Change Tracking keeps a list of which shelves were touched. CDC watches the security camera video of the loading area: every box in, every box out, in order.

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
| Good for | Tables mostly added to, with no deletes | Keeping current values in step | Audit, SCD2 history, streaming to the lake |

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

For the loyalty database on Azure Database for PostgreSQL, the same idea is called **logical decoding**. You set `wal_level = logical` and create a publication. Then a reader (Debezium, a Lakeflow Connect pipeline or Fabric mirroring) reads through a **replication slot** with the built-in `pgoutput` plugin.

The slot keeps the WAL (change log) until the reader confirms it. So a reader that stops can fill the server's disk. This is the most important fact about running CDC on Postgres.

> 🔗 **Deep dive:** the Databases track explains how logs work in [the write-ahead log](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first) and CDC during migrations in [change capture and replication](#db-cloud-migrations/h-step-4-change-capture-and-replication). The outbox pattern, which is like CDC for events, is in [change data capture options on Azure](#messaging-outbox/h-change-data-capture-options-on-azure).

**What great candidates add:**
- CDC gives you **order by log sequence number** (LSN). Apply changes in LSN order, and when you remove duplicates by key, keep the highest LSN. If not, an older update can overwrite a newer one.
- Current tool versions matter. Debezium's stable line is 3.7 (3.7.1.Final, November 2026), tested with SQL Server 2017 to 2022 and PostgreSQL 14 to 18. Set `plugin.name=pgoutput` clearly on managed Postgres.
- In Fabric, the Copy job supports watermark, CDC, merge and SCD Type 2 writes (its CDC and SCD2 support became GA in September 2026). Mirroring copies Azure SQL, SQL Server and PostgreSQL into Delta, with changes published as often as every 15 seconds.
- CDC records **every row written**. A "fix" script that updates every row creates a huge flood of changes for the systems after it. Ask the source team to warn you before they run one.

**Red flags:**
- "CDC means we query the table for changed rows."
- No retention plan for change tables or replication slots.
- Applying changes in arrival order rather than commit order.

**Interviewer follow-up:** *Suresh asks: "What will CDC cost my production database?"*

**Answer:** A test gives the honest numbers, but the general picture is this. The log is already written for every transaction. So CDC adds a log reader job, extra writes into change tables, and storage for the retention time (a few days by default).

It also means the log cannot be cut until the capture job has read it, so a stuck capture job makes the log grow. It is far lighter than an hourly `SELECT *` over the whole table.

I would turn it on for one table. I would watch CPU, log size and capture delay for a week with Suresh. I would agree an alert on capture delay before we use it more widely.

**Interviewer follow-up:** *The source team adds a column to `dbo.Orders`. What happens to your SQL Server CDC feed?*

**Answer:** Nothing you can see, and that is the problem. The existing capture instance keeps the old list of columns, so the new column never arrives. The fix:

1. Create a **second capture instance** on the table with the new column list (SQL Server allows two per table).
2. Switch the pipeline to read from it at a known LSN.
3. Remove the old one.

In the lake, bronze accepts the new column through schema evolution (automatic schema change), and silver adds it on purpose. A data contract with the source team turns this surprise into a planned change.

---

## Azure Data Factory basics

### Q11. What are the main components of Azure Data Factory, and how do they fit together?

> **The idea:** Think of ADF as a plan plus helpers. Pipelines hold the steps, linked services hold connections, and triggers decide when to start.

**Short answer:**

- A **pipeline** is a group of **activities**. Some move data (the Copy activity). Some transform it (Mapping Data Flows, Databricks notebooks, stored procedures). Others control the flow (Lookup, ForEach, If Condition, Until, Execute Pipeline, Web, Set Variable).
- Activities read and write **datasets**, which describe the shape and place of data.
- Datasets connect through **linked services**, which are connection settings.
- **Integration runtimes** are the compute that really runs the copy or sends the activity to be run.
- **Triggers** start pipelines.
- **Parameters** and **variables** let you reuse pipelines.

ADF is still supported, but Microsoft now recommends **Fabric Data Factory** for new work. There, datasets are gone, linked services become connections and there is no publish step.

**Full answer:**

The comparison: a railway. The **linked service** is the station's address and the key to its gate. The **dataset** is one platform at that station.

The **integration runtime** is the engine that pulls the train. The **activity** is one journey. The **pipeline** is the timetable that links journeys, and the **trigger** is the clock that starts it.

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

A short pipeline definition, to show the shape:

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

This shows the shape only. A real pipeline also has the source query, the upper limit lookup and the watermark update. Check property names against the current ADF JSON reference.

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

> 🔗 **Deep dive:** [Chapter 3 · Azure Data Factory deep dive and choosing an orchestrator](#de-adf-orchestration) covers every component and the Fabric migration tools. It also shows when to pick Lakeflow Jobs or Airflow 3 instead.

**What great candidates add:**
- **Linked services should sign in with managed identity**, not connection strings. If a secret cannot be avoided, the linked service reads it from Key Vault. See the Security track on [managed identity for data services](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings).
- In **Git mode**, ADF keeps JSON in a repository, and CI/CD releases ARM templates to each environment. Make a parameter of anything that differs between dev, test and prod.
- ADF **orchestrates** (controls the steps) and **moves** data. It is not an engine for heavy transforms. Send transforms to Databricks, Fabric Spark or SQL.
- Mapping Data Flows are not being retired. But the Memory Optimized compute option retires on 2027-04-01, so new flows should use General Purpose.

**Red flags:**
- Putting business logic in many nested If and Set Variable activities.
- Connection strings with passwords in linked services.
- Thinking a dataset holds data.

**Interviewer follow-up:** *Where should secrets for a SaaS API connection live in ADF?*

**Answer:** In Key Vault. ADF's managed identity reads it through a Key Vault linked service, and the SaaS linked service points to it. Nobody pastes the secret into ADF, it never appears in Git, and you change it in one place.

For Azure targets (SQL, Storage, Databricks) there should be no secret at all. Give the factory's managed identity a data access role on the target.

**Interviewer follow-up:** *What is the difference between an activity failing and a pipeline failing?*

**Answer:** An activity's result (Succeeded, Failed, Skipped, Completed) decides which path runs next. So a pipeline can handle a failed activity on an "on failure" path and still end as succeeded. This helps with clean-up and alerts.

It is also dangerous, because a "succeeded" pipeline may have skipped half its work. This is the OmniRetail rule. If you catch a failure, log it and raise it again with a Fail activity. Or write the result to a run log that monitoring checks. A green pipeline must mean the data arrived.

---

### Q12. What are integration runtimes, and when do you need a self-hosted one?

> **The idea:** An integration runtime is the machine that does the work. Where your data sits on the network decides which one you need.

**Short answer:** An **integration runtime** (IR) is the compute ADF uses to move data and run activities.

- The **Azure IR** is run by Microsoft, with no servers for you to manage. It reaches public addresses. It can also run inside a **managed virtual network** with **managed private endpoints** to reach private Azure services.
- The **self-hosted IR** is software you install on your own Windows machines inside a private network, such as a data centre. It reaches sources the cloud cannot. It makes **outbound-only** HTTPS connections to ADF, so you open no inbound firewall ports.
- The **Azure-SSIS IR** runs SSIS packages.

In Fabric, the **on-premises data gateway** does the self-hosted IR's job. The closest match for the managed VNet is the **VNet data gateway**.

**Full answer:**

The comparison: the Azure IR is a van from the delivery company's own fleet. It can drive on any public road, and with a managed VNet it gets a pass into private business parks. The self-hosted IR is your own van, parked inside your locked warehouse.

It drives out to the company's depot with the goods. The company never needs a key to your warehouse.

**OmniRetail's month-1 problem:** the ERP (business system) runs on SQL Server in the distribution centre, behind a firewall that allows no connections in from the internet. You install a self-hosted IR, `shir-dc-columbus`, on two VMs inside the network of the distribution centre in Columbus, Ohio.

They fetch work from ADF over outbound HTTPS, read the ERP locally, and send the data to `stomnilakeprod` over a private connection.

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
- Run the self-hosted IR on **at least two nodes** (machines), for availability and patching. ADF shares work between them. The limits on nodes and parallel jobs change, so check the current docs.
- The self-hosted IR machine is now part of your **data path**. Choose its CPU, memory and network size, keep it patched, and monitor it. A slow copy through it is usually caused by the machine, not ADF.
- Network design: the self-hosted IR talks to ADF's control service outbound. But the **data** can go straight to storage through a private endpoint, so the lake never needs a public address.
- In Fabric, the on-premises data gateway replaces the self-hosted IR (Windows only, no containers). Microsoft lists managed VNets and private endpoints for Fabric Data Factory as "to be determined". This matters if you plan a move.

**Red flags:**
- Opening an inbound firewall port so that "Azure can reach the ERP".
- One self-hosted IR node with no monitoring.
- Running the self-hosted IR on the ERP database server itself.

**Interviewer follow-up:** *Does the self-hosted IR need any inbound ports opened?*

**Answer:** Not for ADF. It starts outbound HTTPS connections to the ADF service and its relay, and receives work over them. The firewall needs outbound rules to the documented ADF addresses and the target storage.

The self-hosted IR also needs network access to the ERP. The only inbound traffic is internal: between self-hosted IR nodes when there are several and, if used, from credential tools on the local network.

**Interviewer follow-up:** *The nightly ERP copy through the self-hosted IR takes 4 hours. Where do you look?*

**Answer:** Check in this order:

1. The self-hosted IR machines: CPU, memory and network during the copy.
2. Parallel reading: is the copy reading one huge table in one thread? Use a partition option on the source (ranges of a key), so several threads read at once.
3. Format conversion: writing Parquet uses a lot of CPU on the self-hosted IR node.
4. The network path to Azure.

The usual fixes are these. Add a node or use a bigger VM. Turn on source partitioning. Copy only changes with CDC or Change Tracking instead of full tables. And run during the ERP's quiet time agreed with Suresh.

---
### Q13. What trigger types does ADF offer, and when would you use a tumbling window trigger instead of a schedule trigger?

> **The idea:** A schedule trigger only knows the clock. A tumbling window trigger remembers each time slot, so it can rerun or backfill one.

**Short answer:** ADF has four trigger types, plus manual runs.

- A **schedule trigger** starts on a calendar time and remembers nothing about past runs.
- A **tumbling window trigger** starts for a series of **time windows of fixed size that do not overlap and have no gaps**. It passes each window's start and end to the pipeline and keeps **the state of each window**. So it can backfill (run past windows) from an old start date, retry a failed window, limit how many run at once, and wait for other tumbling windows.
- A **storage event trigger** starts when a blob (file) is created or deleted, through Event Grid.
- A **custom event trigger** starts on events sent to an Event Grid topic.

Use a tumbling window when every time slice **must be processed exactly once, in order, with backfill**. Use a schedule trigger for "run this at 2:00 AM".

**Full answer:**

The comparison: a schedule trigger is an alarm clock. It rings at 2:00 AM even if nobody answered yesterday's alarm. A tumbling window trigger is like numbered tickets at a shop counter.

Every hour gets a ticket, and each ticket is served once. If the counter was closed for a day, the missed tickets are still waiting when it opens.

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

This shows the shape only: check property names and the allowed range of `maxConcurrency` in the current docs. The key ideas:

- The window is passed to the pipeline clearly, so a re-run of 03:00–04:00 always reads 03:00–04:00. This makes it idempotent.
- `delay` waits for late data.
- `maxConcurrency` stops a backfill of three months of hourly windows from starting 2,000 pipeline runs at once.

That last setting is the centre of the month-2 backfill storm in [Tier 2, Q18](#de-interview-tier2).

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
- A tumbling window can **depend on** another tumbling window, including an earlier window of itself ("do not run hour 5 until hour 4 succeeded"). This keeps the order for SCD or running totals.
- Storage event triggers can fire **more than once**. The same blob can fire twice, and a file written in several steps can fire before it is complete. So the pipeline must be idempotent. Ideally it reacts to a "done" marker file, not to every data file.
- Fabric Data Factory has schedules and event triggers, but the features differ from ADF. Lakeflow Jobs offers triggers on table updates and file arrival. Check what your target supports before you move.

**Red flags:**
- "We use a schedule trigger and work out the window from `utcnow()`." A re-run tomorrow processes the wrong window.
- Backfilling a year of windows with no concurrency limit.
- Believing that a storage event means the file is complete.

**Interviewer follow-up:** *The partner's daily file sometimes triggers the pipeline twice. How do you stop double loads?*

**Answer:** Make the load idempotent for the file. Record the file path and its ETag or content hash in a processed-files table, and skip it if already loaded. Or load into a bronze table keyed by file name with MERGE.

Even better, ask the partner to write a `_SUCCESS` marker after the data file, and trigger only on the marker's path pattern. Auto Loader in Databricks solves the same problem by recording processed files in its checkpoint.

**Interviewer follow-up:** *Why does the tumbling window trigger pass the window into the pipeline instead of letting the pipeline work it out?*

**Answer:** The pipeline must process the window it is **meant** for, not the moment it happens to run. If hour 03:00–04:00 failed and is retried at 09:00, it must still read 03:00–04:00. Passing `windowStartTime` and `windowEndTime` makes every run give the same result, safe to repeat and easy to audit.

The run history shows exactly which time slice each run covered.

---

## Storage and data quality

### Q14. What is the difference between Parquet and Delta Lake?

> **The idea:** Parquet is a file format. Delta adds a log on top of those files, which turns a folder into a real table.

**Short answer:** **Parquet** is a **file format that stores data by column**. Each file is compressed and keeps the smallest and largest value for each column chunk, so analysis reads are fast. A folder of Parquet files has no transactions: two writers can collide, readers can see half-written data, and there is no UPDATE, DELETE or MERGE.

**Delta Lake** is a **table format** built on Parquet. The data is still Parquet files. It adds a **transaction log** (`_delta_log`) of JSON commits and Parquet checkpoints, which records exactly which files make up each version of the table. The log gives:

- ACID transactions (all or nothing),
- optimistic concurrency (writers check for clashes when they commit),
- schema enforcement and schema changes,
- time travel (reading old versions),
- MERGE, UPDATE and DELETE,
- data skipping.

Delta Lake is at 4.5.0. Apache Iceberg (1.12.0, spec v3 final) is the main other table format.

**Full answer:**

The comparison: a Parquet folder is a pile of books on a table. Anyone can add or remove books at any time, and someone counting them during a change gets the wrong number. Delta adds a **library catalogue**.

A book belongs to the collection only when the catalogue says so. Changes are written as numbered entries, and you can read the catalogue as it was last Tuesday.

**OmniRetail's month-4 crisis:** two jobs wrote to the same Parquet folder of store sales. The nightly store-sales job rewrote Monday's partition. At the same time, Rahul's returns-correction script (moved to hourly the week before) rewrote the same partition with late refunds.

Each one deleted files the other had just written. The `gold.fact_sales` build listed the folder halfway through and failed with `FileNotFoundException`. The 06:20 rerun read both writers' files.

So the 7:00 AM dashboard showed Monday's UK store revenue at 1.7 times normal. Moving the table to Delta made both writes transactions. The second writer checks the winner's commit, then either commits safely or retries. It no longer destroys data silently.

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

- Delta, Iceberg and Hudi solve the same problem: a table with transactions on files in cloud storage that are never edited. **UniForm** lets a Delta table be read as Iceberg. Unity Catalog managed Iceberg tables became GA on 2026-05-21. So the choice locks you in less than before.
- Microsoft Fabric stores every table in OneLake as Delta. Fabric Spark writes **V-Order** Parquet (a sorted layout) by default, so all Fabric engines read faster.
- On Databricks, prefer **Unity Catalog managed tables**. They are the default and get predictive optimization. External engines reach them through the Unity REST API or the Iceberg REST catalog with credential vending (short-lived access keys), not raw file paths.

**Red flags:**
- "Delta is a file format."
- "Delta stores data in JSON."
- Deleting files from a Delta table's folder by hand.

**Interviewer follow-up:** *Can Power BI, Fabric or Snowflake read OmniRetail's Delta tables?*

**Answer:** Fabric reads Delta directly. A OneLake shortcut can point at the ADLS location, or Unity Catalog can be mirrored into Fabric as a read-only catalog (metadata mirroring of Azure Databricks is GA). Power BI reaches it through Fabric's Direct Lake or a Databricks SQL warehouse.

Snowflake reads Iceberg. So the route there is UniForm (the Delta table shown as Iceberg metadata), or a managed Iceberg table in Unity Catalog read through the Iceberg REST catalog. Check what each engine supports now before you promise it, because this area changed fast in 2026.

**Interviewer follow-up:** *Two jobs MERGE into the same Delta table at the same time. What happens?*

**Answer:** Both read the same table version and write new files. The first to commit wins. Before the second commits, it checks if any commit since its read version touched files it read or changed.

If their changes overlap, it fails with a concurrent modification error and must retry. If they do not (for example, different partitions, or row-level concurrency is on), Delta lets both commit. In both cases, no files are lost and no reader sees a half-finished state. Tier 2 explains more.

---

### Q15. How do you choose a partitioning strategy for a lake table, and when should you not partition at all?

> **The idea:** Partitioning splits a table into folders so queries can skip some. Too many small folders make it slower, not faster.

**Short answer:** Table partitioning splits a table into folders by the value of a column. Queries that filter on that column read only the matching folders (**partition pruning**). Choose a column with **few different values that almost every query filters on**, usually a date. Make sure each partition holds plenty of data. Databricks advises:

- **at least 1 GB per partition**,
- **do not partition tables under 1 TB**,
- use **liquid clustering** instead of partitioning for most tables up to and beyond 100 TB.

Partitioning too much (by store and date, or by customer) creates millions of tiny files and makes everything slower. Also keep three meanings separate. **Table partitions** are folders on disk. **Spark partitions** are pieces of data in memory that become tasks. **Shuffle partitions** are how data is moved around for joins and totals.

**Full answer:**

The comparison: a filing cabinet. Drawers by year help: you open one drawer for one year. Drawers by customer are hopeless: ten thousand drawers, most with one sheet. Finding anything means opening hundreds of them.

**OmniRetail's month-3 problem:** `omni.bronze.orders_raw` was partitioned by `store_id` and `order_date`, and the CDC stream added to it every few minutes. About 600 stores, hundreds of days and many small writes left about **2.1 million small files** of a few megabytes each.

Listing and opening them took the first 25 minutes of the daily job, longer than reading the data. They moved to liquid clustering on `(order_date, store_id)` with no partitions, plus optimized writes and auto compaction.

This removed the huge number of folders and kept the pruning.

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
- Partition pruning works only if the filter can be pushed down to the file scan. These can all stop it. One is putting a function around the column (`WHERE year(sale_date) = 2026`). Another is comparing with the wrong type. Another is filtering through a join on a column that is not the partition column.
- `repartition` shuffles (moves data between machines) and can raise or lower the number of partitions. `coalesce` only joins them and can leave uneven sizes. Use `coalesce` to reduce the number of output files, and `repartition` to balance by a key.
- Delta and Unity Catalog tables do not support bucketing. So answers built on `CLUSTERED BY ... INTO n BUCKETS` are out of date here.

**Red flags:**
- Partitioning by a high-cardinality column such as customer or order ID.
- "More partitions means more work in parallel, so it's faster."
- Confusing `spark.sql.shuffle.partitions` with table partitions.

**Interviewer follow-up:** *A query filters on `sale_date` but still reads every file. Why might pruning not happen?*

**Answer:** Common causes:

- The filter puts a function on the column (`to_date(sale_ts)` when the table is partitioned on `sale_date`).
- The value has a different type, which forces a type change on the column.
- The filter comes through a join and the optimizer cannot push it down (dynamic file pruning helps on Databricks with Photon).
- The table is clustered but never optimized, so files hold mixed dates and their min and max ranges overlap.

`EXPLAIN` shows if the filter reached the scan. The query profile shows files read and files skipped.

**Interviewer follow-up:** *When would you call `repartition` before a write?*

**Answer:** When the data is very uneven (skewed) or spread over far too many tiny partitions, and the number of output files matters. For example, after a filter leaves 2,000 almost empty partitions, `coalesce(16)` before the write makes 16 sensible files, not 2,000 tiny ones.

On Databricks, optimized writes and auto compaction (on by default for MERGE, UPDATE and DELETE) often mean you do not need to do this by hand. So measure first.

---

### Q16. What does "data quality" mean in a pipeline, and where would you put the checks?

> **The idea:** Quality means the data is fit for its use. Check it where data moves between layers, so bad rows don't travel further.

**Short answer:** Data quality means the data is good enough for its use. The usual measures are:

- **completeness**: all rows and fields arrived,
- **validity**: values match types, ranges and formats,
- **uniqueness**: no repeated keys,
- **consistency**: it agrees with other data, for example every order line has an order,
- **accuracy**: it matches reality,
- **freshness**: it arrived on time.

Put checks at the **gates between layers**. Check schema and row numbers when data arrives in bronze. Apply row rules that **quarantine or fail** between bronze and silver.

Check totals and freshness before gold is published. Tools include Lakeflow pipeline **expectations**, dbt tests and model contracts, Great Expectations (GX Core 1.25.0) and Soda Core v4 contracts. For each rule, decide if a failure **warns, drops the row, or stops the pipeline**.

**Full answer:**

The comparison: airport security has more than one checkpoint. Check-in checks your ticket. Security checks what you carry. The gate checks you are on the right flight. A pipeline needs the same layers, and each catches a different kind of problem.

"Good enough for its use" depends on the reader. For example, last night's stock count is fine for a weekly report. It isn't fine for a customer who asks the chatbot if the tent is there now.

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

**OmniRetail's week-1 lesson:** the schema change that damaged the history passed every check, because there were no checks. Here is what you add first, in the order that catches the most damage for the least work:

| Check | Dimension | Where | On failure |
|---|---|---|---|
| Expected columns and types | Validity | bronze to silver | Fail the batch |
| Row count within 30% of the same weekday last week | Completeness | bronze | Warn; fail if under 50% |
| `order_id` unique in silver | Uniqueness | silver | Fail |
| Every order line has an order | Consistency | silver | Quarantine the orphans |
| `net_amount` between 0 and an agreed maximum | Validity | silver | Quarantine |
| Gold daily net sales within 0.5% of the source system total | Accuracy | before gold publish | Stop and keep yesterday's gold |
| Gold refreshed by 6:30 AM | Freshness | gold | Page the on-call engineer |

A small example of Lakeflow pipeline expectations (Tier 2's [Q32](#de-interview-tier2) explains more):

```python
from pyspark import pipelines as dp

@dp.table(name="silver_orders")
@dp.expect_or_fail("valid_schema_order_id", "order_id IS NOT NULL")
@dp.expect_or_drop("non_negative_amount", "net_amount >= 0")
@dp.expect("known_channel", "channel IN ('STORE', 'ONLINE', 'APP')")   # warn only, record metrics
def silver_orders():
    return spark.readStream.table("omni.bronze.orders_raw")
```

Spark 4's **ANSI mode** (strict SQL rules), on by default since Spark 4.0, also helps. A bad type change such as `CAST('12,99' AS DECIMAL(18, 2))` now raises an error and does not silently give `NULL`. Pipelines that depended on silent nulls will start failing after an upgrade. This is usually good, but plan for it.

> 🔗 **Deep dive:** [Chapter 8 · Data contracts, data quality, governance and data FinOps](#de-quality-governance) covers contracts, anomaly detection and the dollars-to-cents incident. The governance "why" is in the Enterprise Architecture track's [data contracts: an API for data](#ea-data-ai/h-data-contracts-an-api-for-data).

**What great candidates add:**
- Row rules catch bad *values*. They do not catch a **unit change**. When `price` silently changes from dollars to cents, every row is valid. Only **distribution checks** (the average price jumped 100 times) or a **data contract** with the producer catch it.
- Quarantine is not a rubbish bin. Quarantined rows need an owner, a reason column, a dashboard and a way to run them again once fixed.
- Databricks' data quality monitoring (earlier called Lakehouse Monitoring) adds **anomaly detection** (spotting unusual behaviour) for freshness and completeness of a whole schema, with no rules to write. It is a good safety net for hundreds of tables.
- Tool licences changed. Soda Core v4's main branch uses the Elastic License 2.0, while GX Core is Apache 2.0. Check licences before you make a tool your standard.

**Red flags:**
- "We check quality in the dashboard."
- Every rule set to "fail", so the pipeline stops every night and people learn to ignore it.
- Every rule set to "warn", so nothing ever stops bad data.

**Interviewer follow-up:** *When should a rule fail the pipeline, and when should it drop or quarantine rows?*

**Answer:** **Fail** when a broken rule means you cannot trust the whole batch. Examples are wrong schema, a repeated primary key in silver, far fewer rows than normal, or totals that do not match. Publishing would mislead everyone. Yesterday's correct gold is better than today's wrong one.

**Drop or quarantine** when the problem affects only some rows and the rest is fine: one store's broken records, an order line with a negative amount. **Warn** while you are still learning what "normal" looks like.

Review warnings every month and move the stable ones to drop or fail.

**Interviewer follow-up:** *How would you detect the dollars-to-cents change before it reaches the CFO?*

**Answer:** Three layers.

1. A data contract with the product team that says `price` is in dollars with two decimal places, so the change must be agreed first.
2. A distribution check in silver. It compares today's median and 95th-percentile price per category with the last 28 days, and fails on a jump of more than, say, 5 times.
3. A matching check before gold: today's net sales against the totals paid out by the payment provider.

Any one of them would catch it. Together, it is almost impossible to miss.

---

## Rapid-fire round

Cover the right column and answer aloud. For example, does "stock on hand is?" need more than one breath? Then go back to Q8.

| Question | One-line answer |
|---|---|
| ETL or ELT by default on a lakehouse? | ELT (really EtLT): store raw, transform inside the platform. |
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
| PostgreSQL CDC risk? | A stopped replication slot keeps WAL until the disk is full. |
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

- [Tier 2](#de-interview-tier2) covers metadata-driven ADF and tumbling window backfills. It covers Spark shuffle, skew and salting, AQE, spill, OOM, small files and broadcast joins. It covers Catalyst, the Delta log, liquid clustering, VACUUM, streaming watermarks and Auto Loader. It also covers Lakeflow pipelines, Unity Catalog, Snowflake, Fabric capacity and dbt.
- [Tier 3](#de-interview-tier3): CDC at scale, platform trade-offs, vector sync and data FinOps.
- [The OmniRetail Data story](#de-story) and the [cheat sheet](#de-cheatsheet).
- Chapters: [ELT and medallion](#de-elt-medallion), [connecting operational databases](#de-oltp-ingestion), [ADF and orchestration](#de-adf-orchestration), [Spark internals](#de-spark-internals), [Delta and streaming](#de-delta-streaming), [warehouses](#de-warehouse-showdown), [vector pipelines](#de-vector-pipelines), [quality, governance and FinOps](#de-quality-governance).
- Related tracks: [System Design: data pipelines](#sd-data-pipelines), [Messaging: delivery and idempotency](#messaging-delivery), [Databases: cloud migrations and CDC](#db-cloud-migrations), [Security: managed identities](#sec-managed-identity), [Enterprise Architecture: data and AI governance](#ea-data-ai), [Azure: private endpoints](#az-private-endpoints-dns).

## Summary

- Store raw data first, then transform it, so you can replay any change.
- A load is idempotent when a repeat leaves the target the same.
- State the grain of a fact table before you design anything else.
- A watermark load can't see hard deletes. CDC reads the log, so it can.
- Put data quality checks at the gates between the layers.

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
