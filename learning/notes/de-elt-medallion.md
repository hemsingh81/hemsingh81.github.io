---
title: Chapter 1 · ETL vs ELT, batch vs streaming and the medallion architecture
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: How OmniRetail Data went from a 6:00 AM cron crash, a retry that doubled a day of sales and a silent schema break to an idempotent ELT lakehouse, covering ETL vs ELT, batch, micro-batch and streaming triggers, the rules for bronze, silver and gold, Kimball star schemas, SCD types 1, 2 and 3 with worked rows, and the MERGE, replaceWhere, watermark and run-ID patterns that make retries safe.
---

## In short

A data pipeline has one job: turn what happened in the business into numbers people can trust, on time, every time. Most pipelines fail at "every time". They work on a quiet Tuesday and break on the day a job is retried, a supplier renames a column, or two teams define "revenue" differently.

This chapter gives you the foundations the rest of the track builds on:

1. **ETL vs ELT.** Old warehouses transformed data *before* loading it, on a separate ETL server, because warehouse compute was scarce and expensive. Cloud platforms separate storage from compute, so you now **load raw data first and transform it inside the platform** (ELT). That one change lets you replay history, audit every number and fix logic without asking the source system again.
2. **Batch, micro-batch and streaming** are not three architectures. They are three ways to pull the same trigger. In Spark Structured Streaming, the same code can run once a night (`availableNow`), every few minutes (`processingTime`) or continuously (real-time mode, GA on Databricks since 2026-03-19). Choose by how fresh the answer must be and what you're willing to pay.
3. **The medallion architecture** puts data through three layers with strict rules:
   - **Bronze** keeps raw data, unchanged and append-only, with metadata columns that say where and when each row came from.
   - **Silver** enforces schema, removes duplicates and keeps history (SCD Type 2) for the entities the business cares about.
   - **Gold** shapes data for questions: Kimball star schemas and aggregates with one agreed definition of each metric.
4. **Idempotency** is the property that makes a retry boring. Running a load twice must leave the same result as running it once. You get it with `MERGE INTO` on deterministic keys, `replaceWhere` or partition overwrite, watermark tables that advance only after a successful commit, and run IDs stamped on every row.
5. **Exactly-once delivery** across systems is mostly a myth. What you can build is **effectively-once**: at-least-once delivery plus idempotent writes, so duplicates arrive but never land twice.

Key facts to anchor on:

- **Apache Spark is at 4.3.0** (2026-10-30), with **ANSI SQL mode on by default** since 4.0, so bad casts now fail loudly instead of turning into nulls.
- **Delta Lake is at 4.4.1** (2026-10-05). On Databricks, **liquid clustering** replaces partitioning and ZORDER, `CLUSTER BY AUTO` picks the keys, and predictive optimization is on by default for Unity Catalog managed tables.
- **Lakeflow Spark Declarative Pipelines** (formerly Delta Live Tables) is the declarative way to build medallion layers on Databricks, with `from pyspark import pipelines as dp`.
- Databricks calls the medallion architecture "a recommended best practice but not a requirement". Microsoft Fabric calls it "the recommended design approach for Fabric".

> 🔗 **Deep dive:** the System Design track introduces the batch and stream split in [Part C: batch versus stream processing](#sd-data-pipelines/h-part-c-batch-versus-stream-processing). Delivery guarantees between services are covered in depth in [Exactly-once: the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version). This chapter applies both to analytical data.

## The 6:00 AM pipeline failure

### Week 1, Monday 06:00: the job that always finished

You start at **OmniRetail** on a Monday. OmniRetail sells through stores in the US and the UK, a website, a mobile app and a loyalty programme, and it has just put an AI chatbot in front of customer service. Its data team, **OmniRetail Data**, reports to **Bharat Ketkar**, the Chief Data Officer, who hired you as principal data platform architect.

At 06:00 on your first morning, a SQL Server Agent job called `NightlySalesRollup` fails. It has run every night for six years. It's the last step in a chain that **Dinesh Lokhande** built when OmniRetail had one website and forty stores:

1. A cron job on a Linux VM exports yesterday's orders from Azure SQL to CSV files at 01:00.
2. Another cron job copies store sales files from an SFTP folder.
3. A SQL Agent job loads the CSV files into staging tables on a reporting SQL Server, then runs a 2,400-line stored procedure that cleans, joins and aggregates them into `rpt.DailySales`.
4. The executive dashboard, owned by **Shubhangi Nerurkar**, Head of BI and analytics, refreshes from `rpt.DailySales` at 07:00.

This morning, step 3 ran out of tempdb space at 05:52 and failed at 06:00. Sunday was the first day of a promotion, so there were more orders than the procedure had ever seen.

```mermaid
timeline
  title Week 1, the four days that started the programme
  section Monday
    01.00 : Cron exports Sunday's orders to CSV
    05.52 : Stored procedure runs out of tempdb space
    06.00 : NightlySalesRollup fails, dashboard has no Sunday
    06.40 : Operator reruns the whole job by hand
    07.55 : Dashboard shows Sunday sales at twice the real value
  section Tuesday
    02.10 : Supplier feed arrives with a new column in the middle
    06.00 : Job succeeds, 90 days of discount history now wrong
  section Wednesday
    10.00 : Board pack shows three different revenue numbers
  section Thursday
    09.00 : Bharat asks you for a plan by Friday
```

*Every failure this week came from the same root: a pipeline that couldn't be safely rerun and didn't keep the raw data.*

### 06:40: the retry that doubled Sunday

The night operator follows the runbook: "If NightlySalesRollup fails, rerun from step 1." The rerun takes 75 minutes. At 07:55 Shubhangi's dashboard finally loads, and Sunday shows **$8.2M** in sales. The real figure, which finance confirms by lunch, is **$4.1M**.

What happened is the most common data bug in the world. The stored procedure began with an `INSERT INTO rpt.DailySales SELECT ...` from staging. The first run had committed the store sales half of the insert before it failed on the online half. The rerun inserted *everything* again. Nothing in the table could tell the first run's rows from the second's.

By 08:30 the dashboard has been screenshotted into two Slack channels and one email to the CEO, with the caption "best day ever?".

### Tuesday: the history that changed overnight

On Tuesday the job succeeds, and that's worse.

A supplier feed for marketplace sales is a CSV file. Overnight, the supplier added a column called `loyalty_points` between `discount_amount` and `tax_amount`. Dinesh's loader maps columns by **position**, not by name, because the first files had no header row. So `loyalty_points` landed in the `discount` column, and `discount_amount` landed in `tax`.

The loader also had a "self-healing" step, added after a bad week in 2022: every night it truncates the last 90 days of marketplace data and reloads it from the files on the SFTP server, "in case anything was corrected". The supplier had re-sent all 90 days in the new layout. So by 06:00 on Tuesday, **ninety days of history** had quietly changed. Nobody noticed until a category manager asked why marketplace tax had jumped by a factor of four.

There was no copy of the original files. The SFTP server keeps them for seven days.

### Wednesday: three numbers called revenue

On Wednesday, the board pack goes out with three revenue numbers for the same week, from three teams:

| Team | "Revenue" for the week | What they actually counted |
|---|---|---|
| Finance | $26.4M | Net of returns, discounts and tax, by posting date |
| BI dashboard | $28.9M | Gross order value, by order date, including cancelled orders |
| E-commerce | $27.7M | Net of discounts, by dispatch date, online only plus click-and-collect |

*Illustrative figures. All three are correct for their own definition. None of them says which definition it uses.*

Bharat's question to you on Thursday is short: "Why can't we get one number, on time, that's still right if we run it twice?"

### Why Dinesh's scripts worked for six years

It would be easy to blame Dinesh. Don't, and don't let anyone else. His scripts ran every night for six years on a company that grew tenfold. Each "odd" choice was a reasonable fix for a real problem at the time:

- **Positional CSV mapping** was the only option when the first supplier sent files without headers.
- **Truncate and reload 90 days** was a sensible answer to suppliers who corrected old data without saying so.
- **Rerun from step 1** was safe when the procedure was one transaction. It stopped being safe when someone split it into two to avoid log growth.
- **Everything in one stored procedure** was fast to change when Dinesh was the only person changing it.

The system allowed each of these choices to become dangerous as the business grew. Nothing in the design forced a pipeline to be rerunnable, kept the raw input, or checked the shape of incoming data. That's what you're going to fix.

```mermaid
pie title Week 1 incidents by root cause
  "Retry not idempotent" : 3
  "Raw data not kept" : 2
  "Schema change not detected" : 2
  "Metric defined three ways" : 3
  "Capacity or tempdb" : 1
```

*Eleven incidents in week 1. Only one was about capacity. Ten were about design.*

### What you write on the whiteboard

On Friday you write five rules on the whiteboard in the data team's room. You'll spend the next seven chapters making them true.

1. **Keep everything you receive, exactly as you received it.** Storage is cheap; re-asking a supplier is impossible.
2. **Every load must be safe to run twice.** If it isn't, it isn't finished.
3. **Check the shape of data at the door.** A new column is a decision, not a surprise.
4. **One definition per metric, written down, owned by someone.**
5. **Transform inside the platform, not on the way in.** Then you can replay history with new logic.

Then you draw the target, deliberately simple:

```mermaid
flowchart LR
  subgraph src["Sources"]
    SQL["Azure SQL Database<br/>orders and inventory"]
    PG["Azure Database for PostgreSQL<br/>loyalty"]
    ERP["On-premises ERP<br/>SQL Server"]
    SaaS["SaaS and supplier feeds"]
  end
  subgraph lake["Azure Data Lake Storage<br/>stomnilakeprod"]
    B["bronze<br/>raw, append-only"]
    S["silver<br/>clean, deduplicated, SCD2"]
    G["gold<br/>star schema, metrics"]
  end
  ADF["Azure Data Factory"] --> B
  SQL --> ADF
  PG --> ADF
  ERP --> ADF
  SaaS --> ADF
  B --> DBX["Azure Databricks"]
  DBX --> S
  S --> DBX
  DBX --> G
  G --> PBI["Power BI<br/>7:00 AM dashboard"]
```

*Land raw, transform inside, serve from gold. Each arrow on the right is idempotent, or it doesn't ship.*

## Under the hood

### From ETL appliances to cloud ELT

Picture a restaurant in 1999. The kitchen is tiny and expensive, so vegetables are washed, peeled and chopped at a prep company across town, then delivered ready to cook. If the prep company chops the carrots wrong, you can't un-chop them, and you never see the carrots as they arrived. That's **ETL**: extract, transform, *then* load.

For about twenty years, enterprise data worked this way for good reasons:

- **Warehouse compute was the scarcest thing in the building.** Data warehouse appliances (Teradata, Netezza, Exadata and SQL Server Parallel Data Warehouse) bundled storage and compute in one expensive box sized for peak load. Every CPU cycle spent cleaning data was a cycle not spent answering queries.
- **So transformation moved to a separate ETL server.** SSIS, Informatica PowerCenter and IBM DataStage ran on their own hardware, read from the sources, transformed rows in memory and wrote only finished, conformed data into the warehouse.
- **Raw data was thrown away** after transformation, because storing it in the appliance cost the same as storing finished data, and nobody had budget for both.
- **Schema was fixed on write.** A table had to exist, with exact types, before a row could land.

Three things changed in the cloud:

1. **Storage and compute separated.** Object storage (Azure Data Lake Storage Gen2, OneLake, S3) costs very little per terabyte and is independent of the engines that read it. Keeping every raw file for years stopped being a budget decision.
2. **Compute became elastic.** Spark clusters, Databricks SQL warehouses, Snowflake virtual warehouses and Fabric capacity can scale up for an hour and down to zero. The transformation can run *inside* the platform, on compute sized for the job.
3. **Open table formats** (Delta Lake, Apache Iceberg) put transactions, schema enforcement and time travel on top of plain Parquet files in object storage. The lake became reliable enough to be the warehouse.

So the order flipped to **ELT**: extract, **load raw**, then transform inside the platform with SQL or Spark. The kitchen is now big and rented by the hour, so the carrots arrive as they came out of the ground, you keep a sample of every delivery, and you can re-chop the whole season's carrots if you change the recipe.

```mermaid
flowchart TB
  subgraph old["ETL, about 2000 to 2015"]
    S1["Source databases"] --> E1["ETL server<br/>SSIS or Informatica"]
    E1 -->|"finished rows only"| W1["Warehouse appliance<br/>storage plus compute"]
    W1 --> R1["Reports"]
  end
  subgraph new["ELT, cloud lakehouse"]
    S2["Source databases"] --> L2["Azure Data Factory<br/>copy as-is"]
    L2 -->|"raw files and tables"| ST["Azure Data Lake Storage<br/>cheap, keeps everything"]
    ST --> C2["Azure Databricks or Microsoft Fabric<br/>elastic compute"]
    C2 -->|"silver and gold tables"| ST
    ST --> R2["Reports, ML, AI"]
  end
```

*In ETL, the raw data lives only for the length of a transformation. In ELT, it lives in the lake for as long as you choose.*

ELT is not free of trade-offs. You're now storing personal data in raw form, which governance must handle (Chapter 8, [de-quality-governance](#de-quality-governance), and the why in [Classification and lineage: labels and the family tree](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree)). Transformation code moves from a drag-and-drop tool into SQL and Python, which needs software engineering habits: version control, tests and code review. And "load everything" can turn into "load everything and understand nothing" if nobody owns the layers.

> **Aha!** ELT's real gift isn't speed. It's **replay**. When Tuesday's supplier file broke 90 days of history, the fix in an ELT world is: keep the raw files in bronze, correct the mapping, rerun silver and gold for 90 days. In Dinesh's world the raw files were gone, so the history was gone.

There is still a place for transformation on the way in, usually called "light ETL" or "EtLT": masking a national insurance number before it ever reaches the lake, decompressing a mainframe format, or filtering a firehose of IoT data down to what you need. The rule is: transform on the way in only when keeping the raw form is illegal, impossible or pointless.

### Batch, micro-batch and streaming: three ways to pull the trigger

Think of a postal service. **Batch** is one delivery a day: everything that arrived since yesterday, in one van. **Micro-batch** is a van every five minutes. **Streaming** is a courier who leaves the moment each letter arrives. All three deliver the same letters to the same address. What changes is how fresh each letter is when it arrives, and how many vans you pay for.

The important insight for a data engineer is that, in Spark Structured Streaming, **these are the same program with a different trigger**. The query reads from a source with a checkpoint that remembers what it has processed, then writes to a sink. The trigger decides *when* it wakes up:

| Trigger | What it does | Typical latency | Pays for compute |
|---|---|---|---|
| `availableNow=True` | Processes everything new since the last checkpoint, in as many micro-batches as needed, then **stops** | Whatever your schedule is (hourly, nightly) | Only while running |
| `processingTime="5 minutes"` | Runs a micro-batch every 5 minutes, forever | Minutes | All the time |
| Default (no trigger) | Starts the next micro-batch as soon as the last one finishes | Seconds | All the time |
| Real-time mode, `realTime="5 minutes"` on Databricks | Processes records continuously; the interval is a **checkpoint** interval, not a latency target | Docs claim as low as about 5 ms | All the time |

*`Trigger.Once` is deprecated on Databricks Runtime 11.3 LTS and later in favour of `availableNow`. Real-time mode went GA on Databricks on 2026-03-19 (DBR 16.4+), and open-source Spark has it too (stateless since 4.1.0, stateful since 4.3.0).*

This is why "batch vs streaming" is the wrong first question. The right questions are:

1. **How old can the answer be?** The 7:00 AM dashboard needs yesterday by 6:30. Fraud scoring needs the last second. Store replenishment needs the last 15 minutes.
2. **What does freshness cost?** An always-on cluster costs money every hour of every day. A nightly `availableNow` run costs money for 20 minutes.
3. **Do you need event-time logic?** Late-arriving events, windows and deduplication across time need watermarks and state, which Chapter 5 ([de-delta-streaming](#de-delta-streaming)) covers.

```mermaid
quadrantChart
  title Freshness against running cost
  x-axis Low running cost --> High running cost
  y-axis Hours old --> Sub-second
  quadrant-1 Pay for it only when the business case is real
  quadrant-2 Rare sweet spot
  quadrant-3 The default for reporting
  quadrant-4 Usually a mistake
  Nightly availableNow: [0.15, 0.1]
  Hourly availableNow: [0.3, 0.3]
  Micro-batch every 5 min: [0.6, 0.55]
  Real-time mode: [0.85, 0.95]
  Always-on cluster for a nightly report: [0.8, 0.12]
  Fabric mirroring into OneLake: [0.35, 0.6]
```

*Bottom right is where most "streaming" projects quietly end up: always-on compute serving a report that people read once a day.*

> **Interview tip:** when an interviewer asks "batch or streaming?", answer with the trigger. "I'd write it as a Structured Streaming query over Auto Loader with a checkpoint, and trigger it with `availableNow` on a schedule. If the business later needs 5-minute freshness, I change the trigger, not the code." That shows you understand that incremental processing and low latency are separate decisions.

A note on **exactly-once** before we go further. Auto Loader records the files it has seen in its checkpoint, and Delta's transaction log records which batches were committed, so **file to Delta via Structured Streaming is exactly-once** when the checkpoint is intact. That guarantee covers *that query*. It does not cover a cron job that copies the same file into the landing folder twice under two names, or a downstream job that inserts without a key. We'll come back to this in [Exactly-once vs effectively-once](#de-elt-medallion/h-exactly-once-vs-effectively-once) below.

### The medallion architecture: three rooms in a restaurant kitchen

A good restaurant kitchen has three areas. **Receiving** is where deliveries arrive: every box is logged with the supplier, the time and the delivery note, and nothing is cooked there. **Prep** is where ingredients are washed, trimmed, checked and portioned into standard containers. **The pass** is where dishes are assembled from prepped ingredients, exactly as the menu describes them.

The **medallion architecture** is that kitchen for data:

| Layer | Kitchen | Purpose | Who reads it |
|---|---|---|---|
| **Bronze** | Receiving | Raw data exactly as received, plus where and when it came from | Data engineers, auditors, replay jobs |
| **Silver** | Prep | Cleaned, typed, deduplicated, conformed entities with history | Data engineers, data scientists, analysts building new things |
| **Gold** | The pass | Business-shaped tables: star schemas, aggregates, metrics | Dashboards, finance, ML features, AI retrieval |

```mermaid
flowchart LR
  subgraph bronze["bronze: keep the evidence"]
    B1["orders_raw<br/>append-only"]
    B2["customers_raw<br/>append-only"]
    B3["marketplace_files<br/>append-only"]
  end
  subgraph silver["silver: one clean version"]
    S1["orders<br/>typed, deduplicated"]
    S2["dim_customer<br/>SCD Type 2"]
    Q["quarantine<br/>rows that failed checks"]
  end
  subgraph gold["gold: shaped for the question"]
    G1["fact_sales<br/>grain: order line"]
    G2["agg_daily_sales<br/>by store and channel"]
  end
  B1 --> S1
  B2 --> S2
  B3 --> S1
  B3 --> Q
  S1 --> G1
  S2 --> G1
  G1 --> G2
```

*Data moves left to right only. Gold never reads bronze, and nothing writes back into bronze.*

It's a convention, not a product. Databricks documents it as "a recommended best practice but not a requirement". Fabric calls it "the recommended design approach for Fabric" and suggests either a lakehouse per layer, or lakehouses for bronze and silver with a warehouse for gold, ideally each in its own workspace. Snowflake teams often use the same idea with names like `RAW`, `STAGING` and `MARTS`, and dbt projects with `staging`, `intermediate` and `marts` folders. The names matter less than the **rules**. A medallion architecture without rules is just three folders.

At OmniRetail, you fix the names for the rest of the track:

- ADLS Gen2 account `stomnilakeprod`, with containers `bronze`, `silver` and `gold`.
- Unity Catalog catalog `omni`, with schemas `bronze`, `silver` and `gold`.
- The main fact table is `gold.fact_sales`, and the customer dimension is `silver.dim_customer`, kept as SCD Type 2.

### Bronze: the evidence locker

Bronze has one job: **prove what you received**. If an auditor, a regulator or an angry supplier asks "what did you get on the night of the 14th?", bronze answers exactly.

The rules for bronze:

1. **Append-only and immutable.** Never update or delete a bronze row as part of normal processing. Corrections from a source arrive as *new* rows. (Legal deletion, for example a GDPR erasure request, is the one exception, and it's a governed process, not a pipeline step. See Chapter 8.)
2. **Store data as received.** Keep source column names and values. If the source sends JSON, keep the JSON (a `VARIANT` column is ideal: Spark 4.1 made VARIANT GA with shredding). If it sends CSV, keep every column as a string, or keep the whole line, so a new column can't shift anything.
3. **Add metadata columns** on every row:

| Column | Example | Why |
|---|---|---|
| `_ingested_at` | `2026-03-02T01:04:11Z` | When it landed; used for incremental reads and debugging |
| `_source_system` | `azure-sql-orders` | Which system sent it |
| `_source_file` | `abfss://bronze@stomnilakeprod.../orders/2026/03/02/part-0001.json` | Exact file, for replay and audit |
| `_source_file_modified_at` | `2026-03-02T01:00:57Z` | Detects re-sent files |
| `_run_id` | `adf-7f3c...` | Which pipeline run loaded it; lets you find or roll back one run |
| `_record_hash` | SHA-256 of the payload | Spots exact duplicates without comparing every column |
| `_rescued_data` | `{"loyalty_points": "120"}` | Columns that didn't match the expected schema, kept instead of dropped |

4. **Schema-on-read, with rescue.** Bronze accepts whatever arrives. Auto Loader's **rescued data column** keeps fields that don't match the inferred schema, so Tuesday's `loyalty_points` column would have been kept, visible and alerted on, instead of shifting into `discount`.
5. **Long retention.** Keep bronze for as long as you might need to replay. At OmniRetail that's seven years for sales (a finance rule), with cold storage tiers for old files.
6. **Restricted access.** Bronze contains raw personal data. Few people need to read it.

> **Watch out!** "Immutable" means the *pipeline* never rewrites bronze. It doesn't mean you can't run `OPTIMIZE` on it: compaction rewrites files without changing rows, and the Delta log records it. What you must not do is `VACUUM` bronze with a short retention while auditors expect time travel. Chapter 5 tells that story.

### Silver: one clean version of each thing

Silver is where data becomes trustworthy. Each silver table represents **one business entity** (an order, an order line, a customer, a product, a store) at a declared level of detail, with clean types and no duplicates.

The rules for silver:

1. **Enforce schema.** Every column has a declared type. A row whose `order_total` isn't a number doesn't get in. With ANSI mode on by default in Spark 4, `CAST('12,50' AS DECIMAL(12,2))` now **fails** instead of returning null, which is what you want in silver: use `try_cast` deliberately when you mean "null if invalid", and send failures to a quarantine table.
2. **Quarantine, don't drop.** Bad rows go to a quarantine table with the reason and the run ID. Silently dropping rows is how revenue goes missing.
3. **Deduplicate with a deterministic key.** Each silver table has a **business key** (for example `order_id, line_number` from the source system). If the same row arrives twice, it lands once. When several versions of a row arrive, keep the latest by a **deterministic ordering column** such as the source's modified timestamp or a CDC sequence number, never by arrival order.
4. **Conform.** Same names and types across sources: `store_id` is always an integer, currency is always ISO 4217, timestamps are always UTC with the original time zone kept in a separate column.
5. **Keep history where it matters.** Entities whose attributes change and whose history affects reporting (customer segment, store region, product category) become **SCD Type 2** dimensions. `silver.dim_customer` is OmniRetail's first.
6. **No business aggregation.** Silver doesn't sum anything. It's the clean, detailed truth that many gold tables are built from.

### Gold: shaped for the question

Gold is built for people and programs that ask questions. Its rules:

1. **Model for consumption.** Usually a **Kimball star schema**: fact tables at a declared grain, joined to dimension tables. Sometimes wide, flat tables for ML features or AI retrieval.
2. **One definition per metric.** "Net revenue" is defined once, in code, with an owner. Finance's definition wins at OmniRetail, and Shubhangi's dashboard changes to match. (Chapter 6 adds a semantic layer so every tool uses the same definition.)
3. **Aggregates are derived, never edited.** `agg_daily_sales` is rebuilt from `fact_sales`. Nobody types a correction into a gold table.
4. **Rebuildable.** Any gold table can be dropped and rebuilt from silver. If it can't, it's holding data that belongs in silver.
5. **Performance is a feature.** Gold tables are clustered on the columns people filter by (liquid clustering, Chapter 5), and big aggregates are materialised.

| Rule | Bronze | Silver | Gold |
|---|---|---|---|
| Mutability | Append-only | Upserts and SCD2 history | Rebuilt or overwritten by slice |
| Schema | As received, with rescue | Enforced, typed | Modelled for consumption |
| Duplicates | Kept (they're evidence) | Removed by business key | Not possible by design |
| Keys | Source fields plus metadata | Business key plus surrogate key for dimensions | Surrogate keys, star schema |
| Retention | Longest (years) | Long | As needed; rebuildable |
| Typical readers | Engineers, auditors | Engineers, scientists | Everyone |
| Who may write | Ingestion only | Silver jobs only | Gold jobs only |

*Each layer has one writer. Two jobs writing the same silver table is how concurrent-write bugs start (Chapter 5).*

### Kimball in one page: facts, dimensions and grain

Ralph Kimball's dimensional modelling has outlived every tool it was first built on, because it matches how people ask questions: "how much (a measure) of what, where, when and for whom (the context)?"

- A **fact table** holds measurements of a business process: quantity sold, net amount, discount. Each row is one event at a declared **grain**.
- A **dimension table** holds the context: who the customer was, which product, which store, which date. Dimensions are wide and denormalised, so a business user can filter by "store region" without joining five tables.
- The **grain** is the most important decision in the model. It's a sentence: "one row per order line, per dispatch". Declare it first, write it in the table comment, and never mix grains in one fact table.

Kimball names four main kinds of fact table: **transaction** (one row per event, like an order line), **periodic snapshot** (one row per period, like stock on hand each night), **accumulating snapshot** (one row per process instance, updated as it moves through milestones, like an order from placed to delivered) and **factless** (events with no measure, like a promotion being active in a store). Aggregate facts summarise others.

OmniRetail's first gold star looks like this:

```mermaid
erDiagram
  FACT_SALES {
    bigint sales_line_key PK
    int date_key FK
    bigint customer_sk FK
    bigint product_sk FK
    int store_key FK
    int channel_key FK
    string order_id
    int line_number
    int quantity
    decimal gross_amount
    decimal discount_amount
    decimal tax_amount
    decimal net_amount
    string _run_id
  }
  DIM_DATE {
    int date_key PK
    date calendar_date
    string fiscal_week
  }
  DIM_CUSTOMER {
    bigint customer_sk PK
    string customer_id
    string loyalty_tier
    timestamp valid_from
    timestamp valid_to
    boolean is_current
  }
  DIM_PRODUCT {
    bigint product_sk PK
    string sku
    string category
  }
  DIM_STORE {
    int store_key PK
    string store_code
    string region
  }
  DIM_CHANNEL {
    int channel_key PK
    string channel_name
  }
  DIM_DATE ||--o{ FACT_SALES : "sold on"
  DIM_CUSTOMER ||--o{ FACT_SALES : "bought by"
  DIM_PRODUCT ||--o{ FACT_SALES : "of"
  DIM_STORE ||--o{ FACT_SALES : "at"
  DIM_CHANNEL ||--o{ FACT_SALES : "through"
```

*`gold.fact_sales`, grain: one row per order line. `net_amount` is finance's definition of revenue, computed once in the gold job.*

Two keys sit on every fact row, and they do different jobs:

- **`order_id, line_number`** is the **business key** from the source. It's what you `MERGE` on, so a rerun updates the same row instead of adding a new one.
- **`customer_sk`** is a **surrogate key** pointing at the exact *version* of the customer that was true when the sale happened. That's what makes SCD Type 2 work.

### Slowly changing dimensions: types 1, 2 and 3 with real rows

Customers move, products change category, stores move region. A **slowly changing dimension (SCD)** is a policy for what happens to history when a dimension attribute changes. Kimball numbers them from 0 to 7; three cover nearly every real case.

Take one loyalty customer, `C-10482`, who has been a **Silver** tier member at store 112 since 2024. On 2026-03-02 she's upgraded to **Gold**. She also changes her email address the same day. Her February purchases were made as a Silver member.

**Type 1, overwrite.** Replace the old value. No history.

| customer_id | email | loyalty_tier |
|---|---|---|
| C-10482 | `new@example.com` | Gold |

Use it for corrections and for attributes whose history nobody reports on, like email. The catch: any report of "February sales by tier" run after March 2 shows February's sales under **Gold**, which never happened.

**Type 2, add a new row.** Close the old row and insert a new one with a new surrogate key. Every fact row keeps pointing at the version that was current when it happened.

| customer_sk | customer_id | loyalty_tier | home_store | valid_from | valid_to | is_current |
|---|---|---|---|---|---|---|
| 501 | C-10482 | Silver | 112 | 2024-05-10 00:00 | 2026-03-02 09:14 | false |
| 877 | C-10482 | Gold | 112 | 2026-03-02 09:14 | 9999-12-31 00:00 | true |

February's sales in `fact_sales` carry `customer_sk = 501`, so they stay Silver forever. March's carry `877`. "Sales by tier at the time of sale" is now a simple join; "sales by *current* tier" joins through `customer_id` to the row where `is_current = true`.

**Type 3, add a column for the previous value.** Keep one level of history, side by side.

| customer_id | loyalty_tier | previous_loyalty_tier | tier_changed_at |
|---|---|---|---|
| C-10482 | Gold | Silver | 2026-03-02 09:14 |

Use it when the business wants "before and after" for one recent change, for example a store region reorganisation where reports must show both the old and new regions for a year. It can't answer "what was her tier last July?" if she has changed twice since.

At OmniRetail, `silver.dim_customer` mixes them, which is normal: **email and phone are Type 1** (overwrite, and they're masked anyway), **loyalty tier and home store are Type 2**. A change to only Type 1 columns updates the current row in place; a change to any Type 2 column closes the row and opens a new one.

```mermaid
flowchart TB
  In["Incoming customer change<br/>from silver staging"] --> Match{"Business key<br/>already in dim_customer?"}
  Match -->|"no"| Ins["Insert new current row<br/>valid_from equals change time"]
  Match -->|"yes"| Hash{"Type 2 columns<br/>hash changed?"}
  Hash -->|"no"| T1{"Type 1 columns changed?"}
  T1 -->|"yes"| Upd["Update current row in place"]
  T1 -->|"no"| Skip["No-op, rerun safe"]
  Hash -->|"yes"| Close["Close current row<br/>valid_to equals change time"]
  Close --> Open["Insert new current row<br/>new surrogate key"]
```

*The "no-op" branch is what makes SCD2 idempotent: replaying the same change finds nothing to do.*

> **Watch out!** Many blogs describe **SCD Type 4** as "a separate history table". Kimball's Type 4 is something else: a **mini-dimension**, where fast-changing attributes (like a customer's age band or credit band) move into their own small dimension with its own key, and the fact row carries both keys. If an interviewer asks about Type 4, saying "mini-dimension" will mark you out.

Three details make or break SCD2 in production:

1. **Use the source's change time, not the load time, for `valid_from`.** If a load is late, history must still line up with when things happened. When the source has no reliable change time, use the CDC commit time (Chapter 2, [de-oltp-ingestion](#de-oltp-ingestion)).
2. **Compare a hash of the Type 2 columns**, not each column one by one. It's faster, and adding a Type 2 column later is a one-line change.
3. **Make the surrogate key deterministic.** A hash of `customer_id` and `valid_from` gives the same key on every rebuild. An identity column gives a different number each time you rebuild the table, which breaks every fact row that points at it. (On Databricks, identity columns on Delta tables also disable concurrent transactions on that table; check the current docs.)

### Data Vault, briefly

You'll meet **Data Vault** in large enterprises, banks and insurers. It models the integration layer as **hubs** (one row per unique business key, like a customer number), **links** (relationships between hubs, like customer-places-order) and **satellites** (descriptive attributes with full history, hanging off hubs and links). Hash keys are the usual hub surrogate. It's very good at absorbing many changing sources without remodelling, and at full auditability; the price is many more tables and joins, so teams usually build Kimball stars on top of it for reporting. Data Vault 2.1 is current, per the Data Vault Alliance. OmniRetail doesn't need it: four main sources and a strong medallion silver layer do the same job with fewer moving parts.

### Idempotency: the property that makes retries boring

A light switch is idempotent: pressing "on" twice leaves the light on. A doorbell isn't: pressing it twice rings twice. Dinesh's `INSERT INTO rpt.DailySales` was a doorbell.

**An idempotent pipeline produces the same final state whether it runs once or many times for the same input.** That's not a nice-to-have. In any real platform, runs *will* be repeated:

- the orchestrator retries a task after a timeout, even though the task actually finished;
- a cluster dies after the write committed but before the job reported success;
- an operator reruns a day by hand after fixing a bug;
- a backfill replays 90 days because the logic changed;
- the source re-sends a file it already sent.

If your pipeline isn't idempotent, every one of those becomes an incident. If it is, every one of those is a non-event.

### The retry that duplicated a day of sales

Here is Monday's failure, step by step, as it would look in a naive lakehouse version of Dinesh's job. The pattern is identical in SQL Server, Spark or Snowflake.

```mermaid
sequenceDiagram
  autonumber
  participant ADF as Azure Data Factory
  participant Job as Databricks job
  participant Fact as gold.fact_sales
  ADF->>Job: Run for sale_date 2026-03-01, attempt 1
  Job->>Fact: Append store sales, 1.9M rows
  Fact-->>Job: Commit OK, version 412
  Job->>Fact: Append online sales
  Note over Job: Executor lost, task fails after 40 minutes
  Job-->>ADF: Failed
  ADF->>Job: Retry, attempt 2, same day
  Job->>Fact: Append store sales again, 1.9M rows
  Fact-->>Job: Commit OK, version 413
  Job->>Fact: Append online sales, 2.3M rows
  Fact-->>Job: Commit OK, version 414
  Job-->>ADF: Succeeded
  Note over Fact: Store sales for the day now counted twice
```

*Each append was atomic. The pipeline wasn't. Atomic writes don't make a job idempotent if the job is made of several appends.*

In PySpark, the broken version is one innocent line:

```python
# DON'T: append is not idempotent. A retry adds the same rows again.
(sales_df
   .write
   .format("delta")
   .mode("append")
   .saveAsTable("omni.gold.fact_sales"))
```

There are two ways to fix this, and OmniRetail uses both, at different layers.

**Fix 1: replace the slice you own.** The job is responsible for exactly one day. So instead of appending, it atomically **replaces that day**:

```python
# DO: replace exactly the slice this run owns, in one atomic commit.
(sales_df
   .write
   .format("delta")
   .mode("overwrite")
   .option("replaceWhere", "sale_date = DATE'2026-03-01'")
   .saveAsTable("omni.gold.fact_sales"))
```

`replaceWhere` deletes every row matching the predicate and inserts the new rows in **one Delta commit**. Run it once or five times: the day ends up with exactly one copy. Delta also checks that every row you're writing matches the predicate, so a bug that produces a row for March 2 fails the write instead of silently leaking into another day.

**Fix 2: upsert on a deterministic key.** When a job can't own a clean slice (late-arriving order lines can belong to any past day), it merges on the business key:

```sql
MERGE INTO omni.gold.fact_sales AS t
USING staged_sales AS s
  ON  t.order_id    = s.order_id
  AND t.line_number = s.line_number
WHEN MATCHED AND t._record_hash <> s._record_hash THEN UPDATE SET *
WHEN NOT MATCHED THEN INSERT *;
```

The second run matches every row from the first and finds nothing to change. The hash condition stops rewriting identical rows, which matters for cost and for change data feed consumers downstream.

```mermaid
sequenceDiagram
  autonumber
  participant ADF as Azure Data Factory
  participant Job as Databricks job
  participant WM as etl.watermarks
  participant Fact as gold.fact_sales
  ADF->>Job: Run for 2026-03-01 with run_id r-0301-a
  Job->>Fact: Overwrite where sale_date is 2026-03-01, all channels
  Note over Job: Executor lost before commit
  Job-->>ADF: Failed, nothing committed
  ADF->>Job: Retry with run_id r-0301-b
  Job->>Fact: Overwrite where sale_date is 2026-03-01, all channels
  Fact-->>Job: One atomic commit
  Job->>WM: Advance watermark to 2026-03-01 for run r-0301-b
  Job-->>ADF: Succeeded
  Note over Fact: Exactly one copy of the day, stamped with run r-0301-b
```

*One commit for the whole slice, and the watermark moves only after it. A retry at any point converges to the same state.*

### Five tools for idempotent pipelines

You'll use these five patterns in every chapter that follows. Each answers a different question.

**1. `MERGE INTO` with deterministic keys.** *"Which row is this?"* The merge key must come from the data, never from the load: a source primary key, a natural key (`order_id, line_number`), or a hash of the columns that define uniqueness. Never merge on `current_timestamp()`, `uuid()`, a row number over an unordered set or anything else that changes between runs. Also make sure the source side of a MERGE has **one row per key**; if a batch contains two versions of the same order line, deduplicate first (keep the latest by a deterministic ordering column), or Delta fails the merge because several source rows match one target row.

**2. `replaceWhere` and partition overwrite.** *"Which slice do I own?"* When a run is responsible for a whole day, store or file, replace that slice atomically. Delta's `replaceWhere` works on any predicate, partitioned or not, which suits liquid-clustered tables. Plain Spark tables have dynamic partition overwrite (`spark.sql.sources.partitionOverwriteMode=dynamic`), which overwrites only the partitions present in the DataFrame; it's coarser and riskier, because a partition missing from today's DataFrame is silently left alone. Delta 4.3 added `replaceOn` and `replaceUsing` DataFrame options for selective replacement by key columns (shape only, check the current docs before relying on them).

**3. Watermark tables.** *"Where did I get to?"* A watermark is a bookmark: the highest value of an ordering column (a modified timestamp, a CDC sequence number, a file arrival time) that has been **successfully committed** downstream. OmniRetail keeps them in `etl.watermarks` in Azure SQL. The rule that makes them safe: **read the watermark at the start, write the new one only after the target commit succeeds**. If the job dies in between, the next run re-reads the same range, and the idempotent write absorbs the overlap. Chapter 2 shows how watermarks can still miss deletes and late updates, and what to do about it.

**4. Run IDs.** *"Which run wrote this?"* Every run gets a unique ID from the orchestrator (ADF's `@pipeline().RunId`, a Lakeflow Jobs run ID), and every row it writes carries `_run_id`. That gives you three things: you can find everything a bad run touched; you can roll back one run with `DELETE WHERE _run_id = ...` or time travel; and you can make the orchestrator check "has this logical run already committed?" before doing work. The run ID identifies the *attempt*; pair it with a **logical run key** such as `fact_sales|2026-03-01` to identify the *work*.

**5. Idempotent streaming writes.** *"Did I already commit this micro-batch?"* Inside `foreachBatch`, Delta supports two writer options, `txnAppId` (a stable string for this query) and `txnVersion` (the batch ID). Delta records each `(txnAppId, txnVersion)` pair in the log and **skips a write it has already seen**. If you restart a query with a new checkpoint, you must also change `txnAppId`, or Delta will skip batches it thinks it has seen.

```mermaid
mindmap
  root((Idempotent pipeline))
    Identify the row
      MERGE on business key
      Hash of defining columns
      Dedupe source batch first
    Own the slice
      replaceWhere on Delta
      Dynamic partition overwrite
      One commit per slice
    Remember progress
      Watermark table
      Advance after commit
      Overlap is fine
    Stamp the work
      Run ID on every row
      Logical run key
      Rollback by run
    Streaming
      Checkpoint per query
      txnAppId and txnVersion
      Auto Loader file log
```

*Most production pipelines use at least three of these at once.*

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> Running: orchestrator starts attempt with run ID
  Running --> Writing: read watermark, compute slice
  Writing --> Committed: one atomic Delta commit
  Writing --> Failed: error before commit
  Committed --> WatermarkAdvanced: update etl.watermarks
  Committed --> Failed: crash before watermark update
  Failed --> Running: retry with new run ID
  WatermarkAdvanced --> [*]
```

*The dangerous edge is "Committed, then failed before the watermark moved". The retry reprocesses the same slice, and only an idempotent write makes that harmless.*

### Exactly-once vs effectively-once

People say "exactly-once" to mean three different things, and only one of them is achievable across systems.

- **Exactly-once delivery** means each message crosses the network exactly once. In a distributed system with failures, you can't have it: if the sender doesn't hear an acknowledgement, it must either resend (risking a duplicate) or not (risking a loss).
- **Exactly-once processing inside one system** is real when the system controls both the reading position and the writing. Structured Streaming into Delta achieves it: the checkpoint records which offsets a batch covered, the Delta log records which batches committed, and on restart Spark replays only uncommitted batches. Kafka transactions do the same inside Kafka.
- **Effectively-once** is what you build end to end: **at-least-once delivery plus idempotent writes**. Duplicates may arrive; they never land twice. This is what every pattern in the previous section gives you.

The Messaging track explains why with service-to-service messages ([8. Kafka into a database: effectively-once, done properly](#messaging-delivery/h-8-kafka-into-a-database-effectively-once-done-properly)). For data platforms, the practical rule is short: **assume at-least-once everywhere, and make every write idempotent.** Azure Event Hubs is at-least-once. Fabric Eventstreams are at-least-once. An ADF retry is at-least-once. A human rerunning a job is at-least-once. Design for the duplicate, and "exactly-once" becomes something you can prove with a row count, not something you hope for.

> **Mini-challenge:** a job reads new orders since the watermark, MERGEs them into silver on `order_id`, then advances the watermark. It crashes after the MERGE commits but before the watermark update. What happens on the retry, and is any data wrong?
>
> <details><summary>Answer</summary>
>
> The retry reads the same range again, because the watermark didn't move. The MERGE matches every order on `order_id` and, with a hash condition, finds nothing to change, so the target ends up exactly as it was. Then the watermark advances. Nothing is wrong; you paid for one extra read. If the job had used `append` instead of MERGE, the whole range would be duplicated.
>
> </details>

### What OmniRetail built in the first month

By the end of week 4, Dinesh and **Vrushali Dandekar**, the data platform lead, have rebuilt the sales path on Azure Databricks. Dinesh owns the new silver jobs, because nobody knows the source quirks better.

```mermaid
gantt
  title Nightly sales window, before and after week 4
  dateFormat HH:mm
  axisFormat %H:%M
  section Before
    Cron CSV export          :b1, 01:00, 60m
    SFTP copy                :b2, after b1, 30m
    Staging load             :b3, after b2, 90m
    2400-line procedure      :b4, after b3, 150m
    Dashboard refresh        :milestone, b5, 07:00, 0m
  section After
    Bronze ingest, availableNow :a1, 01:00, 25m
    Silver orders and SCD2      :a2, after a1, 35m
    Gold fact_sales replaceWhere :a3, after a2, 20m
    Quality checks              :a4, after a3, 10m
    Dashboard refresh           :milestone, a5, 04:30, 0m
```

*Illustrative durations. The new path finishes before 03:00 and leaves three hours of slack for a retry, which is now safe.*

The changes, in order of impact:

1. Every source lands in **bronze** first, as received, with metadata columns. The supplier's CSV files are kept for seven years.
2. Bronze-to-silver is incremental (Auto Loader with `availableNow`) and rejects or quarantines rows that don't match the declared schema. A new column triggers an alert, not a shift.
3. `silver.dim_customer` is SCD Type 2 with a deterministic surrogate key.
4. `gold.fact_sales` is written with `replaceWhere` per sale date, and late lines are MERGEd on `order_id, line_number`.
5. Every row carries `_run_id`; `etl.watermarks` advances only after a commit.
6. Finance's net revenue definition is the one `net_amount` column in gold, with **Shubhangi** as its documented owner. The dashboard shows one number.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **ELT into a lakehouse** whenever you have more than one source, more than one consumer, or any chance you'll need to replay history. That's nearly every analytics platform.
- **Medallion layers** when several teams build on the same data, when auditors need to see raw evidence, or when source quality is uneven. The layers let each team trust the layer below.
- **SCD Type 2** for dimensions whose history changes the meaning of past facts: customer segment, store region, product category, price list, organisation hierarchy.
- **`availableNow` triggers** for most reporting pipelines: incremental, checkpointed, and only paying for compute while running.
- **Streaming or real-time mode** when a business decision genuinely depends on seconds: fraud, inventory reservation, live pricing, operational alerting.

### When NOT to use it

- **Don't build three layers for one small, clean source** feeding one report. A single well-tested dbt model or materialized view over a mirrored table may be enough. Layers have a cost: storage, compute and the cognitive load of three copies.
- **Don't stream a nightly report.** If people read it once a day, an always-on cluster is waste. Swati Mhatre, OmniRetail's FinOps analyst, found two such jobs in month 5.
- **Don't use SCD2 on fast-changing attributes** like "last login time" or "basket value". The dimension explodes. Use a mini-dimension (Kimball Type 4) or keep it as a fact.
- **Don't put business logic in bronze.** Not even "just a filter". The day someone needs the filtered rows, they're gone.
- **Don't use Data Vault** because it sounds rigorous. Use it when you have dozens of overlapping sources and strict audit needs, and a team to run it.

### Hard boundaries and costs

- **Bronze storage grows forever.** Use lifecycle management to move old bronze files to cool or cold tiers, and set retention rules per source. Deleting personal data on request still has to reach bronze (Chapter 8).
- **Delta time travel is bounded.** `VACUUM` removes files older than the retention period (7 days by default, `delta.deletedFileRetentionDuration`), and the log is kept for 30 days by default. Don't promise auditors "we can see any past version" without setting these deliberately.
- **MERGE cost grows with the target.** A MERGE must find matching rows; without clustering on the merge key it may scan the whole table. Liquid clustering on the key (Chapter 5) and predicates that limit the scan (`t.sale_date >= ...`) keep it bounded.
- **`replaceWhere` must match exactly.** If the predicate is wider than the data you wrote, you delete rows you didn't replace. If it's narrower, Delta rejects the write (good). Test the predicate.
- **ANSI mode changes behaviour.** Spark 4 jobs that relied on silent nulls from bad casts or integer overflow now fail. That's correct, but migrating old Spark 3 code needs testing; the setting is `spark.sql.ansi.enabled`, and you should leave it on.
- **Streaming state isn't free.** Deduplication and windows keep state; watermarks bound it. Real-time mode on Databricks needs classic compute (not serverless notebooks or jobs), and Delta isn't a real-time-mode source or sink. Check the current docs before designing around it.
- **Exactly-once stops at the system boundary.** Writing from Spark to Azure SQL, Cosmos DB or an API is at-least-once unless the target write is idempotent.

## Tool and architecture showdown

### ETL, ELT or EtLT?

| Question | ETL | ELT | EtLT (light transform on the way in) |
|---|---|---|---|
| Where does transformation run? | Separate ETL server | Inside the lakehouse or warehouse | Mostly inside; a thin step in transit |
| Is raw data kept? | No | Yes, in bronze | Yes, minus what the light step removed |
| Can you replay history with new logic? | Only if the source still has it | Yes | Yes, for everything kept |
| Typical tools today | SSIS, Informatica, legacy appliances | ADF or Fabric pipelines to land; Spark, dbt, SQL to transform | Same as ELT, plus masking or decompression in the copy |
| Choose it when | A legacy platform you can't change yet | Default for a new platform | Law or physics says raw can't land as-is (for example a national ID that must be tokenised first) |

### Which trigger?

| Need | Trigger | Why |
|---|---|---|
| Daily report, data by 06:30 | `availableNow`, scheduled | Incremental, checkpointed, no idle compute |
| Hourly operational report | `availableNow` every hour, or `processingTime="1 hour"` on a shared cluster | Same code; scheduled is usually cheaper |
| Store replenishment every 15 minutes | `processingTime="5 minutes"` or Fabric mirroring plus a materialized view | Minutes are fine; seconds are waste |
| Fraud scoring, live inventory reservation | Real-time mode on Databricks, or a stream processor | Seconds or less, and the business case pays for always-on |
| One-off backfill of 90 days | Batch read of bronze with `replaceWhere` per day | Replays history; idempotent per slice |

### Which idempotency pattern?

| Situation | Pattern | Watch for |
|---|---|---|
| Job owns a whole day, store or file | `replaceWhere` on that slice | Predicate must match exactly what you write |
| Late or out-of-order updates to any row | `MERGE INTO` on a business key | One source row per key; cluster the target on the key |
| Incremental read from a source | Watermark table, advanced after commit | Deletes and late commits (Chapter 2) |
| Streaming into Delta | Checkpoint, plus `txnAppId` and `txnVersion` in `foreachBatch` | New checkpoint needs a new `txnAppId` |
| Need to find or undo one bad run | `_run_id` column plus time travel | Keep log retention long enough |
| File landing zone gets the same file twice | Auto Loader's file log, plus `_record_hash` dedupe in silver | Renamed duplicates look like new files |

### Which SCD type?

| Attribute | Example | Type | Why |
|---|---|---|---|
| Corrections, contact details | Email, phone, typo in name | 1 | Nobody reports history; old values may even be a privacy risk |
| Attributes that change the meaning of past facts | Loyalty tier, home store, product category | 2 | "Sales by tier at the time" must not change |
| One recent reorganisation, before and after | Store region after a restructure | 3 | Side-by-side reporting for a period |
| Fast-changing bands | Age band, basket-size band | 4 (mini-dimension) | Keeps the main dimension from exploding |
| Never changes | Date of first purchase | 0 | Retain original |

### Modelling approach for the layers

| | Kimball star schema | Data Vault | One big table |
|---|---|---|---|
| Best layer | Gold | Silver (integration) in large estates | Gold, for one consumer |
| Strength | Matches how people ask questions; BI tools love it | Absorbs many changing sources; full audit | Simplest to query |
| Weakness | Needs conformed dimensions agreed across teams | Many tables and joins; needs a star on top for BI | Duplicates logic; hard to keep consistent |
| OmniRetail | Yes, `gold.fact_sales` and its dimensions | No | For ML feature tables only |

### Where to build the medallion

| | Azure Databricks | Microsoft Fabric | Snowflake (comparison) |
|---|---|---|---|
| Storage | Delta (and managed Iceberg) in ADLS, governed by Unity Catalog | Delta in OneLake, V-Order by default | Snowflake-managed storage, or Iceberg tables |
| Bronze ingestion | Auto Loader, Lakeflow Connect | Pipelines, Copy job, mirroring, shortcuts, MLVs over files | Snowpipe, Snowpipe Streaming |
| Declarative layers | Lakeflow Spark Declarative Pipelines with expectations | Materialized lake views (GA) with constraints | Dynamic Tables |
| SCD2 built in | Auto CDC flows in Lakeflow pipelines | Copy job SCD Type 2 (GA September 2026) | Hand-written MERGE or streams and tasks; check the current docs |
| Idempotent writes | MERGE, `replaceWhere`, `txnAppId` | MERGE in Spark and Warehouse T-SQL | MERGE; check the current docs for specifics |
| Read more | Chapters 4 and 5 | Chapter 6 | Chapter 6 |

## Production code and pipeline blueprints

All examples use OmniRetail's names. Databricks reaches `stomnilakeprod` through a Unity Catalog **external location** backed by an access connector's **managed identity**, so no storage keys appear anywhere. The pattern is in [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings).

### 1. Bronze: Auto Loader with metadata columns (PySpark)

```python
from pyspark.sql import functions as F

RUN_ID = dbutils.widgets.get("run_id")          # passed by the orchestrator
SOURCE = "marketplace-supplier-a"
LANDING = "abfss://landing@stomnilakeprod.dfs.core.windows.net/marketplace/supplier_a/"
CHECKPOINT = "/Volumes/omni/bronze/_checkpoints/marketplace_supplier_a"

raw = (spark.readStream
    .format("cloudFiles")
    .option("cloudFiles.format", "csv")
    .option("header", "true")
    # Every column as string in bronze: nothing can shift or fail a cast.
    .option("cloudFiles.inferColumnTypes", "false")
    # Unknown columns go to _rescued_data instead of being dropped or shifted.
    .option("cloudFiles.schemaEvolutionMode", "rescue")
    .option("cloudFiles.schemaLocation", CHECKPOINT + "/schema")
    .load(LANDING))

bronze = (raw
    .withColumn("_ingested_at", F.current_timestamp())
    .withColumn("_source_system", F.lit(SOURCE))
    .withColumn("_source_file", F.col("_metadata.file_path"))
    .withColumn("_source_file_modified_at", F.col("_metadata.file_modification_time"))
    .withColumn("_run_id", F.lit(RUN_ID))
    .withColumn("_record_hash", F.sha2(F.to_json(F.struct(*raw.columns)), 256)))

(bronze.writeStream
    .option("checkpointLocation", CHECKPOINT)
    .trigger(availableNow=True)                  # incremental batch: process new files, then stop
    .toTable("omni.bronze.marketplace_supplier_a"))
```

Databricks recommends **file notification mode using file events** over directory listing for most workloads; turn it on once the landing container has many files. Running this inside a Lakeflow pipeline lets the pipeline manage the schema location and checkpoint for you.

### 2. Bronze table definition (Spark SQL)

```sql
CREATE TABLE IF NOT EXISTS omni.bronze.orders_raw (
  payload                  VARIANT,      -- the source record, exactly as received
  _ingested_at             TIMESTAMP NOT NULL,
  _source_system           STRING    NOT NULL,
  _source_file             STRING,
  _source_file_modified_at TIMESTAMP,
  _run_id                  STRING    NOT NULL,
  _record_hash             STRING    NOT NULL
)
CLUSTER BY AUTO                           -- predictive optimization picks keys from query history
COMMENT 'Bronze. Append-only. Raw orders from Azure SQL as received. Owner: data platform.'
TBLPROPERTIES (
  'delta.appendOnly' = 'true',            -- the table itself refuses UPDATE and DELETE
  'delta.deletedFileRetentionDuration' = 'interval 30 days',
  'delta.logRetentionDuration' = 'interval 90 days'
);
```

`delta.appendOnly` turns the bronze rule into an enforced property: an accidental `UPDATE` or `DELETE` fails. A governed erasure process can lift it temporarily, with an audit trail. Retention values here are OmniRetail's choices, not defaults.

### 3. Silver: schema enforcement, quarantine and deduplication (PySpark)

```python
from pyspark.sql import functions as F, Window

def to_silver_orders(batch_df, batch_id):
    run_id = batch_df.select(F.first("_run_id")).first()[0]

    typed = batch_df.select(
        F.expr("payload:order_id::string").alias("order_id"),
        F.expr("try_cast(payload:line_number AS INT)").alias("line_number"),
        F.expr("try_cast(payload:quantity AS INT)").alias("quantity"),
        F.expr("try_cast(payload:unit_price AS DECIMAL(12,2))").alias("unit_price"),
        F.expr("try_cast(payload:modified_at AS TIMESTAMP)").alias("source_modified_at"),
        F.expr("try_cast(payload:store_id AS INT)").alias("store_id"),
        "_record_hash", "_run_id", "_ingested_at")

    rules = (F.col("order_id").isNotNull() & F.col("line_number").isNotNull()
             & F.col("quantity").isNotNull() & F.col("unit_price").isNotNull()
             & F.col("source_modified_at").isNotNull())

    # Bad rows are kept with a reason, never silently dropped.
    (typed.filter(~rules)
        .withColumn("_reason", F.lit("failed type or null check"))
        .write.format("delta").mode("append")
        .option("txnAppId", "silver_orders_quarantine").option("txnVersion", batch_id)
        .saveAsTable("omni.silver.orders_quarantine"))

    good = typed.filter(rules)

    # One row per business key: the latest by the SOURCE's change time, ties broken by hash.
    w = Window.partitionBy("order_id", "line_number").orderBy(
        F.col("source_modified_at").desc(), F.col("_record_hash").desc())
    latest = good.withColumn("_rn", F.row_number().over(w)).filter("_rn = 1").drop("_rn")
    latest.createOrReplaceTempView("incoming_orders")

    batch_df.sparkSession.sql("""
      MERGE INTO omni.silver.orders AS t
      USING incoming_orders AS s
        ON t.order_id = s.order_id AND t.line_number = s.line_number
      WHEN MATCHED AND s.source_modified_at > t.source_modified_at THEN UPDATE SET *
      WHEN NOT MATCHED THEN INSERT *
    """)

(spark.readStream.table("omni.bronze.orders_raw")
    .writeStream
    .foreachBatch(to_silver_orders)
    .option("checkpointLocation", "/Volumes/omni/silver/_checkpoints/orders")
    .trigger(availableNow=True)
    .start())
```

Three details carry the idempotency. The dedupe orders by the **source's** change time, so arrival order doesn't matter. The MERGE only updates when the incoming row is **newer**, so replaying an old batch can't overwrite a newer value. And the quarantine append uses `txnAppId` and `txnVersion`, so a retried batch doesn't double the quarantine rows. Databricks advises caching the micro-batch when MERGE reads it more than once; add `batch_df.persist()` for large batches.

### 4. Silver: SCD Type 2 for `dim_customer` with one MERGE (Spark SQL)

The classic trick: stage each changed customer **twice**, once to close the old row (matched on the business key) and once to insert the new row (with a null merge key, so it never matches).

```sql
-- Incoming: one row per customer_id with the latest change, from silver staging.
CREATE OR REPLACE TEMP VIEW customer_changes AS
SELECT customer_id, email, phone, loyalty_tier, home_store, changed_at,
       sha2(concat_ws('|', loyalty_tier, CAST(home_store AS STRING)), 256) AS scd2_hash
FROM   omni.silver.customer_staging
QUALIFY row_number() OVER (PARTITION BY customer_id ORDER BY changed_at DESC) = 1;

MERGE INTO omni.silver.dim_customer AS t
USING (
  -- Row A: matches the current row, to close it (or apply Type 1 changes).
  SELECT c.customer_id AS merge_key, c.* FROM customer_changes c
  UNION ALL
  -- Row B: only for Type 2 changes; null key never matches, so it inserts.
  SELECT NULL AS merge_key, c.*
  FROM   customer_changes c
  JOIN   omni.silver.dim_customer d
    ON   d.customer_id = c.customer_id AND d.is_current
  WHERE  d.scd2_hash <> c.scd2_hash AND c.changed_at > d.valid_from
) AS s
ON t.customer_id = s.merge_key AND t.is_current
WHEN MATCHED AND t.scd2_hash <> s.scd2_hash AND s.changed_at > t.valid_from THEN
  UPDATE SET t.is_current = false, t.valid_to = s.changed_at
WHEN MATCHED AND t.scd2_hash = s.scd2_hash
             AND (t.email <> s.email OR t.phone <> s.phone) THEN
  UPDATE SET t.email = s.email, t.phone = s.phone          -- Type 1 in place
WHEN NOT MATCHED THEN INSERT (
  customer_sk, customer_id, email, phone, loyalty_tier, home_store,
  scd2_hash, valid_from, valid_to, is_current)
VALUES (
  xxhash64(s.customer_id, s.changed_at),                   -- deterministic surrogate key
  s.customer_id, s.email, s.phone, s.loyalty_tier, s.home_store,
  s.scd2_hash, s.changed_at, TIMESTAMP'9999-12-31 00:00:00', true);
```

Run it twice with the same input: the first run closes 501 and opens 877; the second finds `scd2_hash` equal on the current row, and does nothing. `xxhash64` gives a deterministic 64-bit key; collisions are very unlikely at OmniRetail's scale, but a nightly uniqueness check on `customer_sk` is cheap insurance. (Brand-new customers enter through Row A with no match and are inserted too.)

### 5. The same SCD2, declared in a Lakeflow pipeline (Python, shape only)

Lakeflow Spark Declarative Pipelines (formerly Delta Live Tables) can manage SCD2 for you, including out-of-order changes. The API names have moved over time, so treat this as **shape only — check the current docs**.

```python
from pyspark import pipelines as dp
from pyspark.sql import functions as F

@dp.temporary_view
def customer_changes():
    return (spark.readStream.table("omni.bronze.customers_raw")
            .selectExpr("payload:customer_id::string AS customer_id",
                        "payload:loyalty_tier::string AS loyalty_tier",
                        "payload:home_store::int AS home_store",
                        "payload:email::string AS email",
                        "payload:phone::string AS phone",
                        "CAST(payload:changed_at AS TIMESTAMP) AS changed_at"))

dp.create_streaming_table("dim_customer_auto")

dp.create_auto_cdc_flow(               # formerly apply_changes; check the current name
    target="dim_customer_auto",
    source="customer_changes",
    keys=["customer_id"],
    sequence_by=F.col("changed_at"),   # deterministic ordering, not arrival time
    stored_as_scd_type=2,
    track_history_column_list=["loyalty_tier", "home_store"],  # Type 2 columns only
)
```

Open-source Spark Declarative Pipelines added Auto CDC for SCD Type 1 in Spark 4.2 and SCD Type 2 in Spark 4.3.

### 6. Gold: `fact_sales` by day with `replaceWhere` (PySpark)

```python
from pyspark.sql import functions as F

sale_date = dbutils.widgets.get("sale_date")    # for example 2026-03-01, set by the orchestrator
run_id    = dbutils.widgets.get("run_id")

orders = spark.table("omni.silver.orders").where(F.col("sale_date") == F.lit(sale_date))
cust   = spark.table("omni.silver.dim_customer")

fact = (orders.alias("o")
    .join(cust.alias("c"),
          (F.col("o.customer_id") == F.col("c.customer_id"))
          & (F.col("o.ordered_at") >= F.col("c.valid_from"))
          & (F.col("o.ordered_at") <  F.col("c.valid_to")), "left")
    .select(
        F.xxhash64("o.order_id", "o.line_number").alias("sales_line_key"),
        F.date_format("o.sale_date", "yyyyMMdd").cast("int").alias("date_key"),
        F.coalesce("c.customer_sk", F.lit(-1)).alias("customer_sk"),  # -1 = unknown member
        "o.order_id", "o.line_number", "o.sale_date", "o.store_id", "o.channel",
        "o.quantity", "o.gross_amount", "o.discount_amount", "o.tax_amount",
        (F.col("o.gross_amount") - F.col("o.discount_amount") - F.col("o.tax_amount")
         - F.col("o.returned_amount")).alias("net_amount"),             # finance's definition
        F.lit(run_id).alias("_run_id")))

(fact.write.format("delta")
    .mode("overwrite")
    .option("replaceWhere", f"sale_date = DATE'{sale_date}'")
    .saveAsTable("omni.gold.fact_sales"))
```

The SCD2 join uses the **order time** against `valid_from` and `valid_to`, so each sale points at the customer version that was true then. Unknown customers get the `-1` member instead of a null key, so inner joins in reports don't silently drop sales.

### 7. Watermarks and run log in Azure SQL (T-SQL)

```sql
CREATE TABLE etl.watermarks (
    source_name      sysname        NOT NULL PRIMARY KEY,   -- for example 'orders'
    watermark_column sysname        NOT NULL,               -- for example 'ModifiedAt'
    last_value       datetime2(3)   NOT NULL,
    last_run_id      varchar(64)    NOT NULL,
    updated_at       datetime2(3)   NOT NULL DEFAULT sysutcdatetime()
);

CREATE TABLE etl.run_log (
    run_id           varchar(64)    NOT NULL PRIMARY KEY,   -- orchestrator's run ID
    logical_key      varchar(200)   NOT NULL,               -- for example 'fact_sales|2026-03-01'
    status           varchar(20)    NOT NULL,               -- Running, Committed, Failed
    rows_written     bigint         NULL,
    delta_version    bigint         NULL,                   -- Delta commit version, for rollback
    started_at       datetime2(3)   NOT NULL DEFAULT sysutcdatetime(),
    finished_at      datetime2(3)   NULL,
    INDEX ix_run_log_logical (logical_key, status)
);
GO
-- Called only AFTER the target commit succeeded. Never moves backwards.
CREATE OR ALTER PROCEDURE etl.advance_watermark
    @source_name sysname, @new_value datetime2(3), @run_id varchar(64), @delta_version bigint
AS
BEGIN
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
        UPDATE etl.watermarks
           SET last_value = @new_value, last_run_id = @run_id, updated_at = sysutcdatetime()
         WHERE source_name = @source_name AND last_value <= @new_value;

        UPDATE etl.run_log
           SET status = 'Committed', delta_version = @delta_version, finished_at = sysutcdatetime()
         WHERE run_id = @run_id;
    COMMIT;
END;
```

The `last_value <= @new_value` guard stops a slow, stale retry from moving the watermark backwards after a newer run has already advanced it. ADF and Databricks reach this database with their **managed identities** as contained database users; there's no SQL login.

### 8. dbt: an incremental gold model (dbt SQL and YAML)

Teams that prefer SQL-first transformation can build gold with dbt. With dbt v2 (GA 2026-09-16, shipped as "dbt" and "dbt OSS") or dbt Core 1.12 and the `dbt-databricks` adapter:

```sql
-- models/gold/fact_sales.sql
{{ config(
    materialized = 'incremental',
    incremental_strategy = 'merge',
    unique_key = ['order_id', 'line_number'],
    incremental_predicates = ["DBT_INTERNAL_DEST.sale_date >= date_sub(current_date(), 7)"],
    liquid_clustered_by = ['sale_date', 'store_id']
) }}

select
    order_id, line_number, sale_date, store_id, channel, customer_sk,
    quantity, gross_amount, discount_amount, tax_amount,
    gross_amount - discount_amount - tax_amount - returned_amount as net_amount,
    '{{ invocation_id }}' as _run_id
from {{ ref('orders_with_customer') }}
{% if is_incremental() %}
where _ingested_at > (select coalesce(max(_ingested_at), '1900-01-01') from {{ this }})
{% endif %}
```

```yaml
# models/gold/fact_sales.yml
models:
  - name: fact_sales
    description: "Grain: one row per order line. net_amount is finance's revenue definition."
    config:
      contract: { enforced: true }
    columns:
      - name: order_id
        data_type: string
        constraints: [{ type: not_null }]
      - name: line_number
        data_type: int
        constraints: [{ type: not_null }]
      - name: net_amount
        data_type: decimal(14,2)
    data_tests:
      - dbt_utils.unique_combination_of_columns:
          arguments: { combination_of_columns: [order_id, line_number] }
```

The `merge` strategy with `unique_key` makes reruns idempotent; `incremental_predicates` limits how much of the target the MERGE scans. Adapter config names such as `liquid_clustered_by` and the test argument syntax change between versions: **shape only — check the current docs**. The dbt v2 adapter list doesn't include Fabric; on Fabric Warehouse, teams use the `dbt-fabric` v1 adapter.

### 9. Fabric: a gold aggregate as a materialized lake view (Spark SQL, shape only)

On Fabric, materialized lake views (GA) declare a layer and its quality rules in one statement. Fabric decides between incremental, full or skip refresh; incremental refresh needs Change Data Feed on the source tables.

```sql
CREATE MATERIALIZED LAKE VIEW IF NOT EXISTS gold.agg_daily_sales
(
  CONSTRAINT net_not_negative CHECK (net_amount >= 0) ON MISMATCH DROP,
  CONSTRAINT has_store        CHECK (store_id IS NOT NULL) ON MISMATCH FAIL
)
AS
SELECT sale_date, store_id, channel,
       SUM(quantity)   AS units,
       SUM(net_amount) AS net_amount,
       COUNT(*)        AS order_lines
FROM   silver.fact_sales_lines
GROUP BY sale_date, store_id, channel;
```

### 10. Snowflake, for comparison: the same day-slice replacement (Snowflake SQL, hedged)

```sql
-- One transaction replaces the day: rerun-safe, like replaceWhere.
BEGIN;
DELETE FROM gold.fact_sales WHERE sale_date = '2026-03-01';
INSERT INTO gold.fact_sales
SELECT * FROM silver.fact_sales_staged WHERE sale_date = '2026-03-01';
COMMIT;
```

Snowflake's `MERGE` works much like Delta's for the key-based pattern, and Dynamic Tables (GA since 2024-04-29) can play the role of declarative gold aggregates. Check the current Snowflake docs for exact options.

### 11. The job definition: retries are now safe, so turn them on (YAML, shape only)

With idempotent tasks, retries become a feature. A Lakeflow Jobs definition in a Declarative Automation Bundle (formerly Databricks Asset Bundles):

```yaml
# resources/nightly_sales.job.yml  (shape only — check the current docs)
resources:
  jobs:
    nightly_sales:
      name: nightly-sales
      parameters:
        - name: sale_date
          default: "{{job.start_time.iso_date}}"
      tasks:
        - task_key: bronze_orders
          notebook_task: { notebook_path: ../src/bronze_orders.py }
          max_retries: 2
          min_retry_interval_millis: 300000
        - task_key: silver_orders
          depends_on: [{ task_key: bronze_orders }]
          notebook_task: { notebook_path: ../src/silver_orders.py }
          max_retries: 2
        - task_key: gold_fact_sales
          depends_on: [{ task_key: silver_orders }]
          notebook_task:
            notebook_path: ../src/gold_fact_sales.py
            base_parameters:
              sale_date: "{{job.parameters.sale_date}}"
              run_id: "{{job.run_id}}"
          max_retries: 2
```

Chapter 3 ([de-adf-orchestration](#de-adf-orchestration)) covers how ADF, Fabric Data Factory, Lakeflow Jobs and Airflow 3 schedule and retry these tasks.

### Production checklist

- [ ] Every source lands in bronze as received, with `_ingested_at`, `_source_system`, `_source_file`, `_run_id` and `_record_hash`.
- [ ] Bronze tables are `delta.appendOnly`, with a documented retention and a governed erasure process.
- [ ] Unknown columns are rescued and alerted on, never shifted or dropped.
- [ ] Every silver table has a declared business key, a deterministic dedupe order and a quarantine table.
- [ ] Silver casts rely on ANSI mode; `try_cast` is used only where null-if-invalid is intended.
- [ ] SCD2 dimensions use the source change time for `valid_from` and a deterministic surrogate key.
- [ ] Every gold table has a written grain and can be rebuilt from silver.
- [ ] No pipeline uses plain `append` for anything that can be retried; each uses `MERGE`, `replaceWhere` or `txnAppId`.
- [ ] Watermarks advance only after the target commit, and never move backwards.
- [ ] Every row carries `_run_id`; `etl.run_log` records the Delta version per run.
- [ ] A rerun test exists in CI: run the job twice on the same input and compare row counts and checksums.
- [ ] Every metric in gold has one definition and a named owner.
- [ ] Storage and databases are reached with managed identities; no keys or SQL passwords.

## War stories

> **War story:** *The double-counted Black Friday.* A retailer's nightly job appended each channel's sales in separate steps. On its busiest night the cluster was pre-empted between steps, the scheduler retried the whole job, and the morning report showed store sales twice. The CFO quoted the number on an investor call before anyone noticed. **Lesson:** atomic writes aren't enough if a job is made of several of them. Make the unit of retry the unit of commit: one `replaceWhere` per slice, or MERGE on a business key.

> **War story:** *The surrogate keys that changed overnight.* A team rebuilt their customer dimension from scratch after a bug fix. It used an identity column for the surrogate key, so every customer got a new number. The fact table still held the old numbers. For two days, every sale joined to the wrong customer, and segment reports were nonsense. **Lesson:** surrogate keys must be deterministic (a hash of the business key and `valid_from`) or must never be regenerated. If a table can't be rebuilt without breaking its consumers, it isn't really rebuildable.

> **War story:** *The streaming job that read once a day.* A team moved a daily finance report to "real-time" with an always-on cluster and a 10-second trigger. Finance read the report once, at 08:00. Eight months later a FinOps review found the cluster had cost more than the rest of the team's jobs combined. Switching to `availableNow` on a nightly schedule changed one line of code. **Lesson:** the trigger is a cost decision. Choose it from how often someone acts on the answer, not from what sounds modern.

## Interview corner

**Q1. What's the difference between ETL and ELT, and why did the industry move?**

ETL transforms data on a separate server before loading it, which made sense when warehouse appliances bundled scarce, expensive compute with storage. Cloud platforms separate cheap object storage from elastic compute, and open table formats like Delta and Iceberg made the lake transactional. So we load raw data first and transform inside the platform. The big win isn't speed; it's replay: when logic or a source mapping is wrong, you fix the code and rebuild from bronze, instead of asking the source for data it may no longer have. I still do light transformation in transit when raw data legally can't land, such as tokenising national IDs.

**Q2. What rules do you enforce in bronze, silver and gold?**

Bronze is append-only, as received, with metadata columns (ingest time, source, file, run ID, record hash) and a rescued-data column for unexpected fields; it's the evidence. Silver enforces schema and types, quarantines bad rows, deduplicates on a business key using a deterministic ordering column, conforms names and units, and keeps SCD2 history for dimensions that change the meaning of facts. Gold is modelled for consumption, usually a Kimball star with a declared grain, with one definition per metric and an owner, and it's always rebuildable from silver. Each layer has a single writer.

**Q3. A job failed halfway and the retry doubled a day of sales. How do you fix it so it can't happen again?**

The root cause is non-idempotent appends: each write was atomic, but the job was several writes, and the retry repeated the ones that had committed. I'd make the unit of commit match the unit of retry. If the job owns a day, write that day with Delta `replaceWhere` in one commit, so any number of reruns leaves one copy. For late updates that can touch any day, MERGE on the business key `order_id, line_number`, with a hash condition so unchanged rows aren't rewritten. Then add a `_run_id` column and a run log so we can trace and roll back any run, advance watermarks only after commit, and add a CI test that runs the job twice and compares checksums. Once it's idempotent, I'd turn orchestrator retries back on.

**Q4. Walk me through SCD Types 1, 2 and 3 with an example.**

A customer moves from Silver to Gold loyalty tier on March 2 and changes email. Type 1 overwrites: one row, now Gold, so February's sales would report as Gold, which is wrong for tier but fine for email. Type 2 closes the old row (`valid_to` March 2, `is_current` false) and inserts a new one with a new surrogate key; facts carry the key that was current at sale time, so February stays Silver forever. Type 3 adds a `previous_loyalty_tier` column, keeping one level of history side by side for before-and-after reports. In practice one dimension mixes them: email Type 1, tier Type 2. And Type 4 in Kimball is a mini-dimension, not a history table.

**Q5. Can you get exactly-once from Event Hubs to Delta?**

Not as delivery: Event Hubs is at-least-once, and so is any retry. Inside Spark, Structured Streaming with a checkpoint and the Delta log gives exactly-once processing for that query, because it replays only uncommitted batches. End to end, what you build is effectively-once: at-least-once delivery plus idempotent writes. In `foreachBatch` that means a MERGE on a deterministic key, or `txnAppId` and `txnVersion` so Delta skips a batch it has already committed, and dedupe on the event's own ID because a producer may send the same event twice in different batches.

## Key takeaways

1. **Load raw, transform inside.** ELT's value is replay; keep bronze, and history can always be rebuilt.
2. **Batch, micro-batch and streaming are triggers.** Write incremental, checkpointed code once; choose `availableNow`, `processingTime` or real-time mode from freshness needs and cost.
3. **Medallion is a set of rules, not folders.** Bronze immutable with metadata; silver typed, deduplicated and historised; gold modelled, defined once and rebuildable.
4. **Declare the grain first.** Then facts, dimensions and SCD types follow. SCD2 with deterministic surrogate keys keeps history true.
5. **Every load must be safe to run twice.** `MERGE` on deterministic keys, `replaceWhere` per slice, watermarks after commit, run IDs on every row.
6. **Assume at-least-once everywhere.** Effectively-once is at-least-once delivery plus idempotent writes, and you can prove it with a rerun test.
7. **One metric, one definition, one owner.** Technology can't fix three numbers called revenue; a named owner can.

## Sources

- Databricks docs: [What is the medallion lakehouse architecture?](https://docs.databricks.com/aws/en/lakehouse/medallion)
- Microsoft Learn: [Implement medallion lakehouse architecture in Microsoft Fabric](https://learn.microsoft.com/fabric/onelake/onelake-medallion-lakehouse-architecture)
- Microsoft Learn: [What is Auto Loader?](https://learn.microsoft.com/azure/databricks/ingestion/cloud-object-storage/auto-loader/)
- Databricks docs: [Configure Structured Streaming trigger intervals](https://docs.databricks.com/aws/en/structured-streaming/triggers) and [Real-time mode reference](https://docs.databricks.com/aws/en/structured-streaming/real-time/reference)
- Databricks docs: [Delta Lake and Structured Streaming, idempotent table writes in foreachBatch](https://docs.databricks.com/aws/en/structured-streaming/delta-lake)
- Delta Lake docs: [Table batch reads and writes, selective overwrite with replaceWhere](https://docs.delta.io/latest/delta-batch.html) and [Upsert into a table using merge](https://docs.delta.io/latest/delta-update.html)
- Delta Lake: [release notes, 4.0.0 to 4.4.1](https://github.com/delta-io/delta/releases)
- Apache Spark: [Spark 4.3.0 release notes](https://spark.apache.org/releases/spark-release-4-3-0.html), [ANSI compliance](https://spark.apache.org/docs/latest/sql-ref-ansi-compliance.html) and [Spark Declarative Pipelines programming guide](https://spark.apache.org/docs/latest/declarative-pipelines-programming-guide.html)
- Microsoft Learn: [Lakeflow Spark Declarative Pipelines](https://learn.microsoft.com/azure/databricks/ldp/) and [Where is DLT?](https://learn.microsoft.com/azure/databricks/ldp/concepts/where-is-dlt)
- Microsoft Learn: [Use liquid clustering for tables](https://learn.microsoft.com/azure/databricks/tables/clustering) and [Predictive optimization](https://learn.microsoft.com/azure/databricks/optimizations/predictive-optimization)
- Microsoft Learn: [Materialized lake views overview](https://learn.microsoft.com/fabric/data-engineering/materialized-lake-views/overview-materialized-lake-view) and [What is Copy job?](https://learn.microsoft.com/fabric/data-factory/what-is-copy-job)
- Kimball Group: [Dimensional modeling techniques](https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/), including Type 2, Type 4 (mini-dimension) and Type 6
- Data Vault Alliance: [Data Vault 2.0, an introduction](https://datavaultalliance.com/engineering/data-vault-2-0-an-introduction/)
- dbt docs: [Incremental models](https://docs.getdbt.com/docs/build/incremental-models), [Model contracts](https://docs.getdbt.com/docs/mesh/govern/model-contracts) and [dbt v2 is GA](https://docs.getdbt.com/blog/dbt-v2-is-ga)
- Snowflake docs: [Dynamic tables](https://docs.snowflake.com/en/user-guide/dynamic-tables-about) and [MERGE](https://docs.snowflake.com/en/sql-reference/sql/merge)
- Bitol: [Open Data Contract Standard](https://github.com/bitol-io/open-data-contract-standard)
