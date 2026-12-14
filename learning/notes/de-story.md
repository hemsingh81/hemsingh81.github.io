---
title: The OmniRetail Data story and cross-link map
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: The premise, cast, crisis map and platform behind a story-driven data engineering masterclass, from fragile nightly cron scripts to an idempotent, governed lakehouse, plus a map of where every related topic lives on this site and what this track owns.
---

## In short

This track teaches **data engineering and data platform architecture** on Azure: ETL and ELT, the medallion architecture, safe ingestion from operational databases with watermarks and change data capture (CDC), orchestration with Azure Data Factory and its successors, Apache Spark and Azure Databricks internals, Delta Lake and Unity Catalog, streaming, warehousing on Databricks SQL, Microsoft Fabric and Snowflake, vector pipelines for AI, and data contracts, quality, governance and FinOps.

It's taught through one story. You're the new principal data platform architect at **OmniRetail Data**, the data team of a US and UK retailer whose nightly reporting jobs crash at 6:00 AM, an hour before the chief executive opens the sales dashboard. Over seven months you'll take OmniRetail from cron scripts and SQL Agent jobs to a platform where a re-run is always safe, a schema change is caught before it lands, and every number on the dashboard has an owner and a definition.

Every chapter follows the same five-step loop: a 6:00 AM failure, what happens under the hood, the boundaries and anti-patterns, a tool showdown, and production code you can adapt on Monday. You'll finish able to design an idempotent pipeline in a whiteboard interview, diagnose a skewed Spark job from the Spark UI, choose between Databricks, Snowflake and Fabric with reasons, and explain why a chatbot is quoting yesterday's prices.

> **Aha!** Almost every data incident in this track has the same root: a pipeline that assumed it would run exactly once, in order, on data that looked like yesterday's. None of those three assumptions holds in production. The whole track is about designing for the day they break.

## Week 1: the 6:00 AM failure

### Monday, 06:00: the job that didn't finish

Your first alert arrives before your first coffee. At 06:00 a SQL Server Agent job called `NightlySalesRollup` fails. It has run every night for six years.

The nightly chain is older than most of the team. At 01:00 a cron job on a Linux virtual machine exports yesterday's orders from Azure SQL Database to CSV files. Another cron job copies store sales files from an SFTP folder. A SQL Agent job on the reporting SQL Server loads the files into staging tables and runs a 2,400-line stored procedure that builds `rpt.DailySales`. At 07:00 the executive dashboard, owned by Shubhangi Nerurkar, head of BI and analytics, refreshes from that table.

This morning the procedure ran out of tempdb space at 05:52. Sunday was the first day of a promotion, so there were more orders than it had ever seen. The job failed at 06:00, and the dashboard has no Sunday.

Here's the chain, and where it broke:

```mermaid
sequenceDiagram
  autonumber
  participant C as Cron on a Linux VM
  participant S as Azure SQL orders
  participant F as SFTP store sales
  participant R as Reporting SQL Server
  participant D as 7 AM dashboard
  C->>S: 01:00 export yesterday's orders to CSV
  C->>F: copy the store sales files
  C->>R: hand the files to the SQL Agent job
  R->>R: load staging, run the 2,400-line procedure
  Note over R: 05:52 out of tempdb space on promotion volume
  R->>R: 06:00 NightlySalesRollup fails
  R-->>D: 07:00 refresh finds no Sunday
```

### 06:40: the retry that doubled Sunday

The night operator does what the runbook says: "If NightlySalesRollup fails, rerun from step 1." The rerun takes 75 minutes. At 07:55 Shubhangi's dashboard finally loads, and Sunday shows **$8.2M** in sales. The real figure, which finance confirms by lunch, is **$4.1M**.

Within the hour the chief financial officer replies to the whole executive list: "Is Sunday really twice last Sunday?"

It isn't. The first run had already committed the whole of Sunday's insert before it failed on the next step, the online-channel summary. The retry inserted everything again. The procedure uses plain `INSERT INTO rpt.DailySales`. It has no key to check, no partition to replace and no record of what it already did. A retry that should have repaired the night made it worse.

> **Watch out!** "Just re-run it" is the most dangerous sentence in data engineering when the pipeline isn't idempotent. A job is **idempotent** when running it twice leaves the same result as running it once. Chapter 1 makes every OmniRetail load idempotent before it fixes anything else.

### Tuesday, 06:00: the column that moved

On Tuesday the job succeeds, and that's worse.

A marketplace supplier sends its sales as a CSV file. Overnight it added a `loyalty_points` column between `discount_amount` and `tax_amount`. Dinesh's loader reads the CSV by column position, because the first files had no header row. So loyalty points landed in the discount column, and discounts landed in tax. A "self-healing" step truncates and reloads the last 90 days every night, and the supplier had re-sent all 90 days in the new layout. By 06:00, **ninety days of history** have quietly changed. Nothing failed. No alert fired. Nobody notices until a category manager asks why marketplace tax has jumped fourfold, and by then the SFTP server, which keeps files for seven days, has deleted the originals.

Dinesh is mortified. You stop him before he apologises. "Your scripts ran this company's reporting for six years. They were written for a world where every file kept its shape. That world ended, and nobody told the scripts. That's a platform problem, and fixing it is my job."

### Wednesday, 10:00: three numbers called revenue

On Wednesday the board pack goes out with three revenue numbers for the same week (illustrative). Finance says **$26.4M**: net of returns, discounts and tax, by posting date. The BI dashboard says **$28.9M**: gross order value by order date, including cancelled orders. E-commerce says **$27.7M**: net of discounts, by dispatch date, online plus click-and-collect. Three numbers, one word.

Nobody is wrong. Nobody has ever been asked to agree. There's no catalogue, no owner per table and no written definition. The dashboard's "Revenue" tile uses whichever definition the person who built it happened to know. By the end of [Chapter 1](#de-elt-medallion), finance's definition wins: one `net_amount` column in gold, gross minus discount, tax and returns, with Shubhangi as its documented owner.

On Thursday, Bharat Ketkar, the chief data officer, asks you for a plan by Friday.

### Friday: what you write on the whiteboard

By Friday you have a list. You write it on the whiteboard in Bharat's office, and every line on it becomes a chapter:

1. **Every load must be safe to re-run.** No more plain inserts into shared tables.
2. **Raw data lands untouched first, then gets cleaned, then gets modelled.** That's the medallion architecture.
3. **Nothing reads production with `SELECT *` again.** Ingest changes, not tables.
4. **One orchestrator, driven by metadata, with alerts a human will see.**
5. **The lake becomes a lakehouse**: transactions, schema enforcement and time travel on open files.
6. **Compute gets an owner and a budget.**
7. **The AI chatbot reads fresh data, and forgets deleted products.**
8. **Every gold table has a contract, quality gates, an owner and a definition.**

Bharat reads it twice. "Which one first?"

"The first one," you say. "If a re-run is safe, every other fix can be tried, rolled back and tried again. If it isn't, every fix is a gamble."

## The premise

### What OmniRetail is

OmniRetail is an omnichannel retailer in the US and the UK. It sells through physical stores, a website and mobile app, a loyalty programme, and, since last year, a customer-service AI chatbot that answers questions about products, prices, stock and orders.

| Part of the estate | What it is | Why it matters to data engineering |
|---|---|---|
| **Orders and inventory** | Azure SQL Database, the system of record for e-commerce and store orders | The busiest source; Umesh guards it against reporting locks |
| **Loyalty** | Azure Database for PostgreSQL flexible server | Points, tiers and redemptions; deletions matter for privacy requests |
| **ERP** | An on-premises SQL Server in the distribution centre, behind a firewall | Purchasing, receipts and stock transfers; reachable only through a gateway |
| **SaaS feeds** | Marketing, payments and customer-service platforms, delivered as files and APIs | Schemas change without warning |
| **Reporting server** | A SQL Server running SQL Agent jobs, fed by Dinesh's cron scripts on a Linux VM | The 6:00 AM failure lives here |
| **Executive dashboard** | A Power BI report that refreshes from `rpt.DailySales` at 7:00 AM | Shubhangi owns it; the executives read it every morning |
| **AI chatbot** | Answers customer questions using a vector index of products and policies | Becomes the crisis of month 6 by quoting yesterday's prices |

OmniRetail's numbers, all illustrative:

| Measure | Value |
|---|---|
| Stores | About 600, in the US and the UK |
| Orders per day | About 1.2 million across stores and online, many more on peak days |
| Source tables in scope | 500, listed in `etl.ingestion_control` by month 2 |
| Raw order data processed by the daily job | About 5 TB by month 3, including line items and clickstream joins |
| Compute bill | About **$60K/month** by month 5, and rising |
| Data team | About 25 people across engineering, BI and data science |

### Why this track uses one story

Data engineering is taught too often as a list of tools. A chapter on Spark, a chapter on Kafka, a chapter on dbt. You learn each tool's features and none of the failures that connect them.

Real platforms fail at the joins between tools. The ingestion job is fine, and so is the warehouse, but the hand-off between them assumes the data arrives once and in order. The Spark job is fine until one store sells ten times more than any other. The vector index is fine until a product is deleted and nobody tells it. OmniRetail's story keeps the same tables, the same people and the same compute bill across all eight chapters, so you see each fix land on the problems the previous chapter left behind.

### What this track is not

- **Not a database internals course.** How Azure SQL's indexes, plans and locks work, and how PostgreSQL's MVCC and WAL work, is covered in the Databases in Depth track. This track links to it whenever ingestion touches the engine.
- **Not a messaging course.** Delivery guarantees, the outbox pattern and Kafka internals are covered in the Messaging track. This track uses them.
- **Not a RAG course.** How to chunk, embed and search well is the RAG track's job. This track owns the *pipeline* that keeps a vector index fresh, complete and correct.
- **Not a vendor pitch.** Databricks, Fabric and Snowflake each win some decisions in this story. Chapter 6 is honest about which, and why.

## Meet the cast

Each person has one fixed role on every page of this track.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Bharat Ketkar** | Chief Data Officer | Sponsoring the programme in week 1; the platform decision in month 5 ([Ch 6](#de-warehouse-showdown)) | One trusted number per metric, and a platform the board stops asking about |
| **Shubhangi Nerurkar** | Head of BI and analytics; owns the 7:00 AM executive dashboard | Owning the documented definition of revenue from week 1 ([Ch 1](#de-elt-medallion), [Ch 8](#de-quality-governance)) | A dashboard that's right at 7:00 AM, every day, without her checking it at 6:30 |
| **Dinesh Lokhande** | Data engineer; wrote the nightly cron scripts years ago | Knowing where every file comes from; becoming the team's best Lakeflow pipelines author ([Ch 5](#de-delta-streaming)) | Retiring his scripts with dignity, and never being paged for them again |
| **Vrushali Dandekar** | Data platform lead for Databricks and Fabric | The skew diagnosis ([Ch 4](#de-spark-internals)), the Delta migration ([Ch 5](#de-delta-streaming)), the platform bake-off ([Ch 6](#de-warehouse-showdown)) | Fewer clusters, fewer small files, and platform choices she can defend |
| **Umesh Bendre** | DBA for Azure SQL and PostgreSQL | Saying no to `SELECT *` on production; turning on CDC safely ([Ch 2](#de-oltp-ingestion)) | Production never blocked, never slowed and never filled up by a reporting job |
| **Swati Mhatre** | FinOps analyst; owns the $60K/month compute bill | The month-5 cost review ([Ch 6](#de-warehouse-showdown)); chargeback by data product ([Ch 8](#de-quality-governance)) | Every dollar of compute with a name, a purpose and a unit cost |
| **Abhay Kolhatkar** | AI engineer; owns the customer-service chatbot | The stale-price incident and the vector sync redesign ([Ch 7](#de-vector-pipelines)) | Answers that are fresh, grounded and never mention a product that's gone |
| **Kalpana Bhonsle** | Data governance and privacy lead | Data contracts, lineage and the governance tool migration ([Ch 8](#de-quality-governance)) | Knowing who owns every dataset, who can see it, and where personal data flows |
| **You** | OmniRetail's new principal data platform architect | Every chapter | Designs that make whole classes of failure impossible, not one failure less likely |

And the people outside OmniRetail Data, described by role only:

| Who | Role in the story |
|---|---|
| **The chief financial officer** | Asks the question about Sunday in week 1; finance's definition of revenue becomes the one in gold that week |
| **A marketplace supplier** | Adds a column to its CSV feed in week 1, in good faith |
| **The e-commerce platform team** | Changes `price` from dollars to cents in month 7, also in good faith |
| **The distribution-centre IT technician** | Opens exactly one outbound port for the integration runtime in month 1, after a long conversation |
| **The external auditor** | Asks in month 4 to see the orders table as it was on the last day of the quarter |
| **A contractor** | Built 500 copy pipelines by hand before you arrived, each one slightly different |

> **Watch out!** Dinesh appears in week 1 and again in month 4 because his scripts and his folders are where the problems surface. He's never the villain. His cron jobs ran a business for six years. If an incident review ends with a person's name instead of a missing control, you'll have the same incident again next quarter.

## The crisis map

Every chapter opens with a failure at, or close to, 6:00 AM. Here's the whole map, in story order:

| Ch | Stage | The failure | What it forces |
|---|---|---|---|
| [1](#de-elt-medallion) | Week 1 | The 6:00 AM job crashes. A retry duplicates a day of sales. An upstream schema change silently corrupts ninety days of history. Nobody can say what "revenue" means. | ETL vs ELT, batch vs streaming, idempotent loads, the medallion architecture, schema enforcement and a first written metric definition |
| [2](#de-oltp-ingestion) | Month 1 | An hourly `SELECT * FROM Orders` locks production and never sees deleted rows. The on-premises ERP sits behind a firewall. | Watermarks, Change Tracking and CDC, logical replication in PostgreSQL, self-hosted integration runtimes and the gateway path |
| [3](#de-adf-orchestration) | Month 2 | 500 hard-coded ADF pipelines. A Tumbling Window backfill storm. A failure at 2 a.m. that nobody sees. The Airflow 2 instance is past end of life. | Metadata-driven ADF with a control table, triggers and dependencies, alerting, and choosing between ADF, Fabric Data Factory, Lakeflow Jobs, Airflow 3 and Dagster |
| [4](#de-spark-internals) | Month 3 | The 5 TB daily orders job: 99 tasks finish in 2 minutes, one hangs for 45 minutes and dies with OutOfMemory. Spill. 2 million small files. | Catalyst, Tungsten, Photon, shuffles, AQE, skew and salting, broadcast joins, spill, file sizing |
| [5](#de-delta-streaming) | Month 4 | Concurrent writes corrupt a Parquet folder. ZORDER or liquid clustering? A VACUUM breaks time travel for an audit. Late events in streaming. Nobody knows who owns what. | The Delta transaction log, liquid clustering, retention, Unity Catalog, Structured Streaming with watermarks, Lakeflow pipelines |
| [6](#de-warehouse-showdown) | Month 5 | **$60K/month** compute burn: an XL warehouse left running, full scans because pruning fails, all-purpose clusters used for jobs. | Warehouse internals and tuning on Databricks SQL, Fabric and Snowflake, and an honest platform decision |
| [7](#de-vector-pipelines) | Month 6 | Abhay's chatbot quotes yesterday's prices. Every night everything is re-embedded, which costs money and hits 429s. Deleted products still appear in answers. | Incremental, CDC-driven embedding pipelines, content hashing, delete propagation and index versioning from `products-v1` to `products-v2` |
| [8](#de-quality-governance) | Month 7 | The e-commerce team changes `price` from dollars to cents. No quality gate catches it. The governance tool is retiring. Finance wants chargeback. | Data contracts (ODCS), quality checks in the pipeline, Unity Catalog and OneLake governance, lineage, data FinOps |
| [I–III](#de-interview-tier1) | Any time | The interview loop for OmniRetail's next senior data engineer, and for yours | Three tiers of questions with model answers and interviewer follow-ups |

The same crises, laid out in time:

```mermaid
timeline
  title OmniRetail Data, from cron scripts to a governed lakehouse
  Week 1 : The 6 AM job crashes : A retry doubles Sunday : A moved column corrupts history : Three definitions of revenue
  Month 1 : SELECT star locks production : Deleted rows never arrive : The ERP is behind a firewall
  Month 2 : 500 hand-built pipelines : A backfill storm : Airflow 2 past end of life
  Month 3 : One Spark task hangs for 45 minutes : 2 million small files
  Month 4 : A corrupted Parquet folder : VACUUM meets the auditor : Late events
  Month 5 : The 60K dollar bill : Databricks, Snowflake or Fabric
  Month 6 : The chatbot quotes yesterday's prices : Deleted products in answers
  Month 7 : Dollars become cents : The governance tool retires : Chargeback
```

In week 1 Bharat asks you for one picture he can show the board. You plot every known problem by how often it bites and how much damage it does. The positions are your estimates, not measurements:

```mermaid
quadrantChart
  title OmniRetail data risks in week 1, illustrative
  x-axis Rarely bites --> Bites every week
  y-axis Annoying --> Damages trust in the numbers
  quadrant-1 Fix this quarter
  quadrant-2 Fix before it happens
  quadrant-3 Backlog
  quadrant-4 Automate away
  Retries duplicate data: [0.85, 0.9]
  Silent schema drift: [0.55, 0.85]
  No revenue definition: [0.75, 0.75]
  SELECT star on production: [0.8, 0.6]
  Deletes never ingested: [0.6, 0.65]
  500 hand-built pipelines: [0.7, 0.4]
  Airflow 2 past end of life: [0.3, 0.55]
  Unowned compute spend: [0.65, 0.45]
  No quality gates: [0.45, 0.8]
  Stale chatbot data: [0.35, 0.7]
```

Dinesh keeps a spreadsheet of every morning the dashboard was late or wrong. In the 90 days before you arrived it has 31 rows. Grouped by root cause, they look like this (illustrative):

```mermaid
pie showData
  title Why the 7 AM dashboard was late or wrong, last 90 days
  "Job overran the 6 AM window" : 11
  "Retry duplicated or skipped data" : 7
  "Upstream schema or format change" : 6
  "Source locked or timed out" : 4
  "Late file from the ERP" : 3
```

> **Interview tip:** When an interviewer asks "how would you fix an unreliable pipeline?", don't start with a tool. Start with a table like Dinesh's: incidents grouped by root cause. Then fix the biggest slice first. Here, the first two slices are both solved by idempotent, restartable loads, which is why Chapter 1 starts there.

## OmniRetail's data platform, before and after

This is the whiteboard from Friday of week 1, cleaned up. Every weakness on it becomes a chapter.

### Before: cron, SQL Agent and a folder of Parquet

```mermaid
flowchart LR
  subgraph src["Sources"]
    sql["Azure SQL Database<br/>orders and inventory"]
    pg["Azure Database for PostgreSQL<br/>loyalty"]
    erp["On-premises ERP<br/>CSV on a file share"]
    saas["SaaS feeds<br/>files and APIs"]
  end
  cron["Cron and Python scripts<br/>SELECT star, INSERT only"]
  rpt["Reporting SQL Server<br/>Agent jobs, 2,400-line procedure"]
  adf["Azure Data Factory<br/>500 hand-built pipelines"]
  lake["Azure Data Lake Storage<br/>raw Parquet folders"]
  dbx["Azure Databricks<br/>all-purpose clusters"]
  pbi["Power BI<br/>7 AM dashboard"]
  bot["Chatbot<br/>nightly full re-embed"]
  sql --> cron
  pg --> cron
  erp --> cron
  cron --> rpt --> pbi
  saas --> adf --> lake --> dbx
  dbx -.->|"hand-copied extracts"| rpt
  lake -.->|"whole catalogue every night"| bot
```

| Weakness | Where it shows up | Fixed in |
|---|---|---|
| `INSERT`-only loads with no run identity | The doubled Sunday | [Ch 1](#de-elt-medallion) |
| Columns read by position, no schema enforcement | Ninety days of wrong discount history | [Ch 1](#de-elt-medallion), [Ch 8](#de-quality-governance) |
| Full-table extracts from production | Locks, slow checkouts, missing deletes | [Ch 2](#de-oltp-ingestion) |
| One pipeline per table, copied by hand | 500 pipelines nobody can change safely | [Ch 3](#de-adf-orchestration) |
| Spark jobs on interactive clusters, default settings | The 45-minute task, the small files, the bill | [Ch 4](#de-spark-internals), [Ch 6](#de-warehouse-showdown) |
| Plain Parquet folders as tables | Corrupted reads during concurrent writes | [Ch 5](#de-delta-streaming) |
| No owner, definition or lineage per table | Three definitions of revenue | [Ch 5](#de-delta-streaming), [Ch 8](#de-quality-governance) |
| Nightly full re-embedding | Stale prices, 429s, deleted products in answers | [Ch 7](#de-vector-pipelines) |

Here's what that platform felt like from Shubhangi's side, on an ordinary bad morning (scores are her own, from 1 to 5):

```mermaid
journey
  title Shubhangi's morning before the programme
  section Before 7 AM
    Read the failure email just after six: 1: Shubhangi
    Ask on-call whether a re-run is safe: 2: Shubhangi
    Compare totals with last week by hand: 2: Shubhangi
  section The 7 AM meeting
    Present with a caveat on every slide: 1: Shubhangi
    Explain why revenue differs from finance: 1: Shubhangi
  section After the meeting
    Raise a ticket nobody owns: 2: Shubhangi
    Rebuild a chart in a spreadsheet: 3: Shubhangi
```

### After: a governed, idempotent lakehouse

By month 7 the same sources feed a platform with one ingestion path per pattern, one storage layout, one catalogue and one place where definitions live. The serving layer is the subject of Chapter 6's decision, so it appears here as a box rather than a brand.

```mermaid
flowchart LR
  sql["Azure SQL Database<br/>Change Tracking and CDC"]
  pg["Azure Database for PostgreSQL<br/>logical replication"]
  erp["On-premises ERP<br/>via self-hosted runtime"]
  eh["Azure Event Hubs<br/>change events and clickstream"]
  adf["Azure Data Factory<br/>metadata-driven, Fabric path in Ch 3"]
  subgraph lake["stomnilakeprod"]
    adls["Azure Data Lake Storage<br/>bronze, silver, gold in Delta"]
  end
  dbx["Azure Databricks<br/>Lakeflow pipelines and Jobs"]
  uc["Unity Catalog<br/>catalog omni, lineage, ABAC"]
  serve["Serving layer<br/>decided in Ch 6"]
  pbi["Power BI<br/>7 AM dashboard"]
  srch["Azure AI Search<br/>index products-v2"]
  kv["Key Vault<br/>the few secrets left"]
  sql --> adf
  erp --> adf
  pg --> eh
  sql -.->|"CDC events"| eh
  adf --> adls
  eh --> dbx
  adls <--> dbx
  dbx --- uc
  adls --> serve --> pbi
  dbx -->|"changed products only"| srch
  kv -.-> adf
```

Every arrow on that diagram authenticates with a managed identity, not a key or a password. The few secrets that must remain, such as a SaaS vendor's API key, live in Key Vault with an owner and an expiry date.

> 🔗 **Deep dive:** How a pipeline gets a token without a secret, and how to grant a managed identity access to Azure SQL and storage, is in [Security Ch 4 · Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings). This track only applies it.

What changes, in numbers (all illustrative, measured at the end of month 7):

| Measure | Week 1 | Month 7 |
|---|---|---|
| Mornings per quarter with a late or wrong dashboard | About 31 | 2, both caught by a quality gate before 7:00 AM |
| Pipelines to maintain | 500 hand-built | A handful of templates driven by `etl.ingestion_control` |
| Safe to re-run any load? | No | Yes, by design, and tested |
| Full-table reads of production per day | 24 | 0 |
| Small files in `bronze.orders_raw` | About 2.1 million (month 3) | Compacted automatically to sizes the engine chooses |
| Monthly compute | About $22K, rising to $60K by month 5 | About $24K, with every job tagged to an owner |
| Chatbot price freshness | Up to 24 hours | Minutes |
| Gold tables with an owner, a contract and a definition | 0 | All of them |

### The platform as data

The heart of the new platform is small. A control table says what to ingest and how. A watermark table remembers how far each source has been read. The gold layer is a Kimball star schema. Here are the tables every chapter keeps coming back to:

```mermaid
erDiagram
  INGESTION_CONTROL ||--o| WATERMARKS : "remembers progress for"
  INGESTION_CONTROL ||--o{ BRONZE_TABLE : "lands"
  FACT_SALES }o--|| DIM_CUSTOMER : "sold to"
  FACT_SALES }o--|| DIM_PRODUCT : "of"
  FACT_SALES }o--|| DIM_STORE : "through"
  FACT_SALES }o--|| DIM_DATE : "on"
  INGESTION_CONTROL {
    int source_table_id PK
    string source_name UK
    string source_object
    string load_pattern
    string key_columns
    string watermark_column
    string target_table
    string integration_runtime
    bool enabled
    string owner
  }
  WATERMARKS {
    string source_name PK
    string watermark_column
    string last_value
    string last_run_id
    datetime updated_at
  }
  BRONZE_TABLE {
    string payload
    string run_id
    datetime ingested_at
    string source_file
  }
  FACT_SALES {
    bigint order_line_id PK
    int customer_sk FK
    int product_sk FK
    int store_sk FK
    int date_key FK
    decimal net_amount
    decimal tax_amount
  }
  DIM_CUSTOMER {
    int customer_sk PK
    string customer_id
    string loyalty_tier
    date valid_from
    date valid_to
    bool is_current
  }
  DIM_PRODUCT {
    int product_sk PK
    string sku
    string category
  }
  DIM_STORE {
    int store_sk PK
    string store_code
    string channel
  }
  DIM_DATE {
    int date_key PK
    date calendar_date
    string fiscal_week
  }
```

| Name in the story | Where it lives | What it is |
|---|---|---|
| `stomnilakeprod` | ADLS Gen2 storage account | Containers `bronze`, `silver` and `gold` |
| `omni` | Unity Catalog catalog | Schemas `bronze`, `silver` and `gold` |
| `etl.ingestion_control` | Azure SQL control database | One row per source table, 500 rows by month 2 |
| `etl.watermarks` | Azure SQL control database | The last value read per source, keyed on `source_name`, updated only after a successful load |
| `gold.fact_sales` | Unity Catalog, `omni.gold` | One row per order line: the grain every revenue number is built from |
| `silver.dim_customer` | Unity Catalog, `omni.silver` | Customers as a Type 2 slowly changing dimension, so history keeps the tier a customer had at the time |
| `products-v1`, then `products-v2` | Azure AI Search | The chatbot's product index; `products-v2` replaces it in month 6 and is kept in sync incrementally |

> **Aha!** `silver.dim_customer` lives in silver, not gold, on purpose. It's a conformed, reusable dimension that several gold data products share. Gold holds business-shaped outputs, like `gold.fact_sales`, built for a specific set of questions. Chapter 1 explains the layer rules in full.

## The medallion overview

The medallion architecture is a naming convention for how far data has travelled from its source. Think of a restaurant kitchen. **Bronze** is the delivery bay: everything that arrived, exactly as it arrived, with a note of when and from whom. **Silver** is the prep station: washed, trimmed, portioned and labelled, ready for any recipe. **Gold** is the plate: built for one menu, one customer, one question.

```mermaid
flowchart LR
  subgraph b["Bronze · container bronze · schema omni.bronze"]
    b1["Raw, append-only<br/>exactly as received"]
    b2["Plus run_id, ingested_at,<br/>source file or offset"]
  end
  subgraph s["Silver · container silver · schema omni.silver"]
    s1["Typed, deduplicated,<br/>conformed keys"]
    s2["dim_customer as SCD2,<br/>quarantine for bad rows"]
  end
  subgraph g["Gold · container gold · schema omni.gold"]
    g1["fact_sales and<br/>business aggregates"]
    g2["Contracted, owned,<br/>documented"]
  end
  b1 --> s1 --> g1
  b2 -.-> s2 -.-> g2
  g1 --> bi["Dashboards"]
  g1 --> ai["AI and ML features"]
```

| Layer | What goes in | What must be true | Who reads it |
|---|---|---|---|
| **Bronze** | Source data as received: files, CDC events, API payloads | Append-only; never edited; every row traceable to a run and a source; retained long enough to rebuild silver | Data engineers only |
| **Silver** | Bronze after typing, validation, deduplication and conforming | Idempotent merges on business keys; schema enforced; bad rows quarantined, not dropped silently | Data engineers, data scientists, analysts building new products |
| **Gold** | Business-shaped tables: facts, dimensions, aggregates, features | Every table has an owner, a contract, quality gates and a written definition of each metric | Dashboards, the semantic layer, the chatbot, finance |

Databricks calls medallion "a recommended best practice but not a requirement", and Microsoft Fabric calls it its recommended design approach. Both are right. It's a convention that makes re-processing safe: if silver is wrong, you rebuild it from bronze, and nobody has to call the source system again.

### One order's journey through the layers

Here's what happens to a single online order from the moment it's written to Azure SQL to the moment it shows up in the dashboard and the chatbot, once the platform is finished:

```mermaid
sequenceDiagram
  autonumber
  participant OLTP as Azure SQL orders
  participant CDC as CDC change table
  participant BR as Bronze orders_raw
  participant SV as Silver orders
  participant GD as Gold fact_sales
  participant BI as 7 AM dashboard
  OLTP->>CDC: Order 81734 inserted, then updated twice
  CDC->>BR: Three change rows appended with run_id and LSN
  BR->>SV: MERGE on order_line_id keeps the latest version only
  Note over SV: Types enforced, price checked against the contract
  SV->>GD: Rebuild the affected date slice with net and tax split
  GD->>BI: Refresh reads one definition of revenue
  Note over BR,GD: A retry repeats the same MERGE and the same slice rebuild, so nothing doubles
```

The last note is the point. Every arrow on that diagram is safe to repeat. Bronze appends are tagged with a run identifier and deduplicated downstream. Silver uses `MERGE` on a business key. Gold rebuilds a well-defined slice. Chapter 1 teaches each of those patterns, and the [cheat sheet's idempotency table](#de-cheatsheet/h-idempotency-patterns) lists them on one screen.

### Medallion is a convention, not a law

Three warnings before you start drawing gold boxes everywhere:

- **More layers aren't more quality.** Some teams add platinum, diamond and "silver-plus". Each extra layer is another copy to pay for, another place for definitions to drift and another hop of latency. Three is usually enough.
- **Bronze isn't a dumping ground.** It still needs retention rules, access control and personal-data handling. Kalpana's first finding in month 7 is a bronze table full of unmasked email addresses that every engineer could read.
- **Streaming doesn't skip layers.** A streaming pipeline still lands raw events, then cleans them, then aggregates them. The layers just run continuously instead of nightly.

## The 5-step loop

Every chapter is taught with the same five steps, in the same order:

```mermaid
flowchart LR
  s1["1 · The 6:00 AM failure<br/>what broke, with numbers"]
  s2["2 · Under the hood<br/>engines, logs, plans, analogies"]
  s3["3 · Boundaries<br/>when, when not, hard limits"]
  s4["4 · Showdown<br/>decision tables between tools"]
  s5["5 · Production code<br/>PySpark, SQL, ADF JSON, Bicep"]
  s1 --> s2 --> s3 --> s4 --> s5
  s5 -.->|"the next morning's failure"| s1
```

| Step | Section in each chapter | The question it answers | What you get |
|---|---|---|---|
| **1 · The failure** | The 6:00 AM pipeline failure | Why would anyone need this? | An OmniRetail incident with timestamps, numbers and the people involved |
| **2 · Under the hood** | Under the hood | What is the engine actually doing? | Catalyst and Tungsten, the Delta log, micro-partitions, integration runtimes and CDC logs, each with an analogy and a diagram |
| **3 · Boundaries** | Boundaries, trade-offs and anti-patterns | When should I use it, when not, and what does it cost? | "When to use it", "When NOT to use it" and "Hard boundaries and costs" |
| **4 · Showdown** | Tool and architecture showdown | Which tool, for which job? | Decision tables comparing Azure, Databricks, Fabric and Snowflake options |
| **5 · Production code** | Production code and pipeline blueprints | What can I adapt on Monday? | PySpark, Spark SQL, T-SQL, PostgreSQL SQL, ADF pipeline JSON, Bicep, Lakeflow pipelines in Python, dbt, Snowflake SQL and Fabric, all using managed identity |

Every chapter then closes with a production checklist, two or three war stories, an interview corner, key takeaways and sources.

Step 3 is where this track earns its keep. Most data engineering material tells you what a tool can do. Design reviews, interviews and 6:00 AM incidents are decided by what it *can't* do, and by what it costs when you use it for the wrong job.

> **Try this yourself:** Pick one pipeline you run today. Write one sentence for each step of the loop: what failure it has had, what the engine does when it runs, when you'd not use this design, what the alternative tool is, and what the production code would change. If step 3 is hard to write, that's the chapter to read first.

## The cross-link map

This track has one rule about other tracks: **teach the pipeline here, and link to the engine, the broker or the policy where it's already taught.** When a chapter touches something another track covers in depth, it does three things:

1. It explains what the pipeline needs from that thing, and why.
2. It gives a one- or two-sentence recap, not a second lesson.
3. It adds a callout linking to the exact section, like this:

> 🔗 **Deep dive:** Why a long-running reporting transaction on PostgreSQL stops vacuum from cleaning up, and how to find it, is in [Databases Ch 5 · The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back).

Here's which tracks feed which parts of this one:

```mermaid
flowchart LR
  subgraph here["Data Engineering and Data Platforms"]
    c12["Chapters 1 and 2<br/>ELT, medallion, ingestion"]
    c3["Chapter 3<br/>orchestration"]
    c45["Chapters 4 and 5<br/>Spark, Delta, streaming"]
    c6["Chapter 6<br/>warehouses and cost"]
    c78["Chapters 7 and 8<br/>vectors, quality, governance"]
  end
  db["Databases in Depth<br/>locks, plans, MVCC, CDC"]
  msg["Messaging<br/>outbox, Kafka, delivery"]
  sd["System Design and Services<br/>pipelines, data ownership"]
  az["Azure Infrastructure and Security<br/>private endpoints, identity, cost"]
  ea["Enterprise Architecture<br/>governance, FinOps"]
  ai["Azure AI Playbook and RAG<br/>indexes, chunking, search"]
  db -.->|"source engines"| c12
  msg -.->|"events and guarantees"| c45
  sd -.->|"the big picture"| c12
  az -.->|"network and identity"| c3
  az -.->|"cost meters"| c6
  ea -.->|"the why of governance"| c78
  ai -.->|"retrieval quality"| c78
```

The tables below list every topic this track links out to, the exact sections, and what this track owns instead of repeating. If you've already read the linked section, skip straight to the right-hand column when it comes up in a chapter.

### Databases: the sources you read from

| Topic | Where it's taught in depth | What this track owns |
|---|---|---|
| **Why reporting queries block production** | [Databases Ch 4 · RCSI and snapshot isolation: reading old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions) | Why the answer is to stop querying production for analytics, not to tune isolation, and what to read instead ([Ch 2](#de-oltp-ingestion)) |
| **Indexes and plans on the source** | [Databases Ch 2 · Columnstore indexes for analytics](#db-indexing/h-columnstore-indexes-for-analytics); [Databases Ch 3 · Query Store: the flight recorder](#db-execution-plans/h-query-store-the-flight-recorder) | The index a watermark query needs, and how to prove an extract isn't hurting checkout ([Ch 2](#de-oltp-ingestion)) |
| **PostgreSQL WAL, MVCC and the xmin horizon** | [Databases Ch 5 · The write-ahead log: write the diary first](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first); [Databases Ch 5 · The xmin horizon](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) | Logical replication slots for ingestion, and the stalled-consumer alert that stops a slot filling the disk ([Ch 2](#de-oltp-ingestion)) |
| **CDC and replication during migrations** | [Databases Ch 10 · Step 4: change capture and replication](#db-cloud-migrations/h-step-4-change-capture-and-replication) | CDC as a permanent analytics feed rather than a one-off migration tool: ordering, deletes, replays and schema drift ([Ch 2](#de-oltp-ingestion)) |
| **Partitioning a very large PostgreSQL table** | [Databases Ch 6 · Declarative partitioning](#db-postgres-scale/h-declarative-partitioning-one-logical-table-many-physical-ones); [Read replicas](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere) | Why lake tables use liquid clustering instead of Hive-style partitions ([Ch 5](#de-delta-streaming)) |

### Messaging and streaming

| Topic | Where it's taught in depth | What this track owns |
|---|---|---|
| **The outbox and CDC options on Azure** | [Messaging Ch 3 · Change data capture options on Azure](#messaging-outbox/h-change-data-capture-options-on-azure); [Debezium, Azure SQL CDC and Event Hubs](#messaging-outbox/h-7-variant-b-debezium-azure-sql-cdc-and-event-hubs) | Landing change events in bronze and merging them into silver, in order, with deletes ([Ch 2](#de-oltp-ingestion), [Ch 5](#de-delta-streaming)) |
| **Exactly-once, and why it's mostly a myth** | [Messaging Ch 2 · Exactly-once: the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version); [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless) | Exactly-once *into Delta*: checkpoints, the transaction log and idempotent `foreachBatch` writes ([Ch 5](#de-delta-streaming)) |
| **Kafka and Event Hubs internals** | [Messaging Ch 5 · Producers: keys, idempotence, batching and compression](#messaging-kafka/h-producers-keys-idempotence-batching-and-compression); [Transactions: exactly-once, but only inside Kafka](#messaging-kafka/h-transactions-exactly-once-but-only-inside-kafka) | Reading Event Hubs from Structured Streaming, watermarks for late events, and real-time mode ([Ch 5](#de-delta-streaming)) |
| **A CDC-fed analytics platform, as an interview question** | [Messaging interview · Q57](#messaging-interview-principal/h-q57-design-a-cdc-based-data-platform-that-feeds-analytics-with-7-year-retention) | The full OmniRetail answer, with the lakehouse side worked out ([Tier 3](#de-interview-tier3)) |

### System design and services

| Topic | Where it's taught in depth | What this track owns |
|---|---|---|
| **Batch vs stream, in one page** | [System Design Ch 10 · Part C: batch versus stream processing](#sd-data-pipelines/h-part-c-batch-versus-stream-processing) | The decision with costs and failure modes on Azure, and the medallion layers in both ([Ch 1](#de-elt-medallion)) |
| **A first look at Structured Streaming** | [System Design Ch 10 · Databricks structured streaming with a watermark](#sd-data-pipelines/h-databricks-structured-streaming-with-a-watermark); [Capturing everything to the lake](#sd-data-pipelines/h-capturing-everything-to-the-lake) | Production streaming: triggers, state, checkpoints, late data and Lakeflow pipelines ([Ch 5](#de-delta-streaming)) |
| **Analytics without hurting the operational system** | [Services Ch 3 · Reporting and analytics without hurting checkout](#services-data/h-reporting-and-analytics-without-hurting-checkout) | The ingestion patterns that make it true at 500-table scale ([Ch 2](#de-oltp-ingestion)) |
| **Who owns the data** | [Services Ch 3 · Data ownership: the API is the only door](#services-data/h-data-ownership-the-api-is-the-only-door) | Data contracts between source teams and the platform, so a renamed column is a breaking change, not a surprise ([Ch 8](#de-quality-governance)) |
| **Idempotency keys** | [Services Ch 5 · How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) | The batch versions: run identifiers, partition overwrite, `MERGE` and transaction identifiers ([Ch 1](#de-elt-medallion), [cheat sheet](#de-cheatsheet/h-idempotency-patterns)) |

### Azure infrastructure and security

| Topic | Where it's taught in depth | What this track owns |
|---|---|---|
| **Private endpoints for storage, SQL and Databricks** | [Azure Infrastructure Ch 4 · Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint); [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) | Which data services need one, and how integration runtimes and gateways reach them ([Ch 2](#de-oltp-ingestion), [Ch 3](#de-adf-orchestration)) |
| **Reaching the on-premises ERP** | [Azure Infrastructure Ch 3 · Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) | The self-hosted integration runtime and the on-premises data gateway, and why outbound-only matters to the firewall team ([Ch 2](#de-oltp-ingestion)) |
| **Managed identity and federation** | [Security Ch 4 · Entra auth to data services](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings); [Workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) | Which identity each pipeline, job and warehouse runs as, and the grants it needs ([Ch 3](#de-adf-orchestration), [Ch 8](#de-quality-governance)) |
| **Cost meters and budgets** | [Azure Infrastructure Ch 8 · The processing meters architects forget](#az-cost/h-the-processing-meters-architects-forget); [Budgets, anomaly alerts and tagging](#az-cost/h-budgets-anomaly-alerts-and-tagging-making-cost-visible) | The data-specific levers: auto-stop, job compute, pruning, file sizes and capacity smoothing ([Ch 6](#de-warehouse-showdown), [cheat sheet](#de-cheatsheet/h-finops-levers)) |

### Governance and FinOps

| Topic | Where it's taught in depth | What this track owns |
|---|---|---|
| **Why data governance exists** | [EA Ch 8 · Data ownership: every dataset needs a name on it](#ea-data-ai/h-data-ownership-every-dataset-needs-a-name-on-it); [Classification and lineage](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree) | Unity Catalog and OneLake catalog in practice, column-level lineage, and the Purview governance retirement ([Ch 8](#de-quality-governance)) |
| **Data contracts, the idea** | [EA Ch 8 · Data contracts: an API for data](#ea-data-ai/h-data-contracts-an-api-for-data); [Template 2 · Data contract](#ea-data-ai/h-template-2-data-contract) | ODCS contracts enforced in the pipeline, with quality gates that block a bad load ([Ch 8](#de-quality-governance)) |
| **One definition of "customer" or "revenue"** | [EA Ch 8 · Master and reference data](#ea-data-ai/h-master-and-reference-data-the-customer-with-six-definitions) | Where the definition lives in code: the semantic layer, metric views and the gold contract ([Ch 1](#de-elt-medallion), [Ch 8](#de-quality-governance)) |
| **Data mesh** | [EA Ch 8 · Data mesh: the four principles, and when not to](#ea-data-ai/h-data-mesh-the-four-principles-and-when-not-to); [Services interview · Q46](#services-interview-principal/h-q46-how-do-you-separate-analytics-from-operational-data-would-you-use-a-data-mesh) | What OmniRetail actually adopts: domain ownership of gold, a central platform, and no mesh vocabulary for its own sake ([Ch 8](#de-quality-governance)) |
| **FinOps practice** | [EA Ch 6 · Unit economics](#ea-finops/h-unit-economics-the-number-that-ends-arguments); [Showback vs chargeback](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars); [Tagging and cost allocation](#ea-finops/h-tagging-and-cost-allocation-walls-first-sticky-notes-second) | Cost per data product, per gold table and per query, from system tables and capacity metrics ([Ch 6](#de-warehouse-showdown), [Ch 8](#de-quality-governance)) |

### AI and RAG

| Topic | Where it's taught in depth | What this track owns |
|---|---|---|
| **Chunking, embeddings and indexes** | The RAG track's [chunking](#rag-chunking) and [embeddings and indexes](#rag-embeddings-indexes) chapters; [Azure AI Playbook Ch 3 · Step 6: filling the index, two ways](#azure-rag-search/h-step-6-filling-the-index-two-ways) | The production pipeline that feeds them: what changed, what to re-embed, what to delete ([Ch 7](#de-vector-pipelines)) |
| **Hybrid search and re-ranking** | The RAG track's [hybrid search and re-ranking](#rag-hybrid-rerank) chapter | Keeping keyword fields and vectors in step when a product changes ([Ch 7](#de-vector-pipelines)) |
| **Freshness and security trimming** | [Azure AI Playbook Ch 3 · Step 13: freshness and operations](#azure-rag-search/h-step-13-freshness-and-operations); [Step 9: access control](#azure-rag-search/h-step-9-access-control-the-leak-you-must-never-ship); the RAG track's [memory and security](#rag-memory-security) chapter | Freshness as a measured SLO, delete propagation, and index versioning from `products-v1` to `products-v2` ([Ch 7](#de-vector-pipelines)) |

Two topics belong to neighbouring tracks. Dashboards, alerting and on-call for pipelines are covered in the [Observability and SRE track](#sre-story). Evaluating the chatbot's answers is covered in the [LLMOps and AI Evaluation track](#llmops-story). Each chapter here gives you just enough to act, and links there for depth.

## Master table of contents

| # | Page | One line |
|---|---|---|
| — | [The OmniRetail Data story and cross-link map](#de-story) | The premise, cast, crisis map, platform before and after, and every link out of this track (you are here) |
| — | [Data orchestration and platform cheat sheet](#de-cheatsheet) | Every decision table on one page: ETL vs ELT, idempotency, ingestion, orchestrators, Spark killers, Delta, streaming, platforms, vectors, contracts, quality and FinOps |
| 1 | [Chapter 1 · ETL vs ELT, batch vs streaming and the medallion architecture](#de-elt-medallion) | Idempotent loads, the three layers, schema enforcement, SCD2 and the first metric definition |
| 2 | [Chapter 2 · Connecting operational databases safely: watermarks, CDC and integration runtimes](#de-oltp-ingestion) | Reading production without hurting it: watermarks, Change Tracking, CDC, logical replication and the gateway path |
| 3 | [Chapter 3 · Azure Data Factory deep dive and choosing an orchestrator](#de-adf-orchestration) | Metadata-driven ADF, triggers, backfills and alerts, the Fabric path, and ADF vs Lakeflow Jobs vs Airflow 3 vs Dagster |
| 4 | [Chapter 4 · Azure Databricks and Apache Spark internals](#de-spark-internals) | Catalyst, Tungsten, Photon, shuffles, AQE, skew, spill and small files, through the 45-minute task |
| 5 | [Chapter 5 · Delta Lake, Unity Catalog and streaming pipelines](#de-delta-streaming) | The transaction log, liquid clustering, retention and time travel, Unity Catalog, Structured Streaming and Lakeflow pipelines |
| 6 | [Chapter 6 · Snowflake, Databricks SQL and Fabric: warehouse architecture and tuning](#de-warehouse-showdown) | Pruning, warehouses and capacity, the $60K bill, and the platform decision |
| 7 | [Chapter 7 · Production vector data pipelines](#de-vector-pipelines) | Incremental embedding, CDC to the index, deletes, 429s and index versions |
| 8 | [Chapter 8 · Data contracts, data quality, governance and data FinOps](#de-quality-governance) | ODCS contracts, quality gates, lineage, the governance migration and chargeback |
| I | [Interview bank · Tier 1, ELT, medallion, ADF basics, SCD and ingestion](#de-interview-tier1) | Q1–Q16: the foundations every data engineer is asked |
| II | [Interview bank · Tier 2, metadata-driven ADF, Spark skew, liquid clustering and warehouses](#de-interview-tier2) | Q17–Q38: the senior loop, including the 5 TB skewed-task question |
| III | [Interview bank · Tier 3, CDC, platform trade-offs, vector sync and data FinOps](#de-interview-tier3) | Q39–Q56: principal and architect scenarios |

The whole track on one page:

```mermaid
mindmap
  root((Data Engineering and Data Platforms))
    Foundations
      ETL and ELT
      Batch and streaming
      Medallion layers
      Idempotent loads
    Ingestion and orchestration
      Watermarks
      Change Tracking and CDC
      Integration runtimes
      Metadata-driven ADF
      Airflow 3 and Lakeflow Jobs
    Lakehouse engine
      Catalyst and Tungsten
      Skew and spill
      Delta transaction log
      Liquid clustering
      Structured Streaming
    Serving and AI
      Databricks SQL
      Fabric Warehouse
      Snowflake
      Vector sync
    Trust and cost
      Data contracts
      Quality gates
      Lineage
      Data FinOps
```

## Choose your reading path

Start from what you need this month:

```mermaid
flowchart TB
  q{"What do you need first?"}
  p1["Data engineer<br/>1, 2, 4, 5, cheat sheet,<br/>then 3 and 8"]
  p2["Platform architect<br/>story, 1, 3, 5, 6, 8,<br/>then cheat sheet"]
  p3["Analytics or BI lead<br/>1, 6, 8,<br/>then 5 for the lake"]
  p4["AI engineer<br/>1, 2, 7,<br/>then 5 for streaming"]
  p5["Interview soon<br/>cheat sheet, then<br/>the three banks"]
  q -->|"I build pipelines"| p1
  q -->|"I design the platform"| p2
  q -->|"I own dashboards and metrics"| p3
  q -->|"I feed models and agents"| p4
  q -->|"I have an interview"| p5
```

| You are | Read in this order | Why |
|---|---|---|
| **A data engineer** | This page → [1](#de-elt-medallion) → [2](#de-oltp-ingestion) → [4](#de-spark-internals) → [5](#de-delta-streaming) → [cheat sheet](#de-cheatsheet) → [3](#de-adf-orchestration) → [8](#de-quality-governance) | You write the loads, the merges and the Spark jobs. Start with idempotency and ingestion, then the engine, then the table format. |
| **A platform architect** | This page → [1](#de-elt-medallion) → [3](#de-adf-orchestration) → [5](#de-delta-streaming) → [6](#de-warehouse-showdown) → [8](#de-quality-governance) → [cheat sheet](#de-cheatsheet) → [Tier 3](#de-interview-tier3) | You choose orchestrators, formats, catalogues and platforms. Each choice is expensive to reverse, so read the boundaries sections first. |
| **An analytics or BI lead** | [1](#de-elt-medallion) → [6](#de-warehouse-showdown) → [8](#de-quality-governance) → [5](#de-delta-streaming) | You own the numbers. Start with the gold layer and definitions, then the warehouse, then contracts and quality. |
| **An AI engineer** | [1](#de-elt-medallion) → [2](#de-oltp-ingestion) → [7](#de-vector-pipelines) → [5](#de-delta-streaming) | Your index is only as fresh as the pipeline behind it. Learn how changes are captured before you design how they're embedded. |
| **Preparing for an interview** | [Cheat sheet](#de-cheatsheet) → [Tier 1](#de-interview-tier1) → [Tier 2](#de-interview-tier2) → [Tier 3](#de-interview-tier3), dipping into chapters when an answer feels thin | Interviewers probe the pairs people confuse: ETL vs ELT, watermark vs CDC, partitioning vs clustering, at-least-once vs exactly-once, Databricks vs Snowflake vs Fabric. |

**A ten-day interview plan** (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the cheat sheet's first four sections | Explain ETL vs ELT and the three medallion layers in two minutes, with OmniRetail's tables |
| 2 | Chapter 1 | Make a nightly load idempotent three different ways; explain SCD Type 2 with `silver.dim_customer` |
| 3 | Chapter 2 | Choose watermark, Change Tracking or CDC for five tables; explain why a watermark misses deletes |
| 4 | Chapter 3 | Design a metadata-driven ADF framework from `etl.ingestion_control`; pick an orchestrator for a new team |
| 5 | Tier 1 bank | Every answer in under two minutes |
| 6 | Chapter 4 | Diagnose the 45-minute task from a Spark UI description, and fix it two ways in PySpark |
| 7 | Chapter 5 | Explain the Delta log, liquid clustering and why VACUUM can break time travel |
| 8 | Tier 2 bank | Three minutes per answer, boundaries first |
| 9 | Chapters 6, 7 and 8 | Cut a $60K/month bill; keep a vector index fresh; write a data contract for `gold.fact_sales` |
| 10 | Tier 3 bank | One full scenario: OmniRetail's seven-month programme, as if presenting to Bharat |

### What you need before you start

- **SQL you can write without looking things up**: joins, window functions, `GROUP BY`, `MERGE`.
- **Enough Python to read PySpark**: DataFrames, functions, and a decorator or two.
- **A rough idea of Azure**: subscriptions, storage accounts, managed identities. The Azure Infrastructure track covers the rest.
- **Optional but useful**: a free Databricks or Fabric trial workspace, so you can run the code in each chapter's step 5.

## The seven-month programme

Bharat asks for a plan on one page. This is it. Chapters map to the months in which OmniRetail hit each problem, but several fixes keep running in parallel once started:

```mermaid
gantt
  title OmniRetail Data programme, illustrative
  dateFormat YYYY-MM-DD
  axisFormat Week %W
  section Foundations
  Idempotent loads and medallion layout :f1, 2001-01-01, 28d
  First metric definitions :f2, after f1, 21d
  section Ingestion and orchestration
  Watermarks, Change Tracking and CDC :i1, 2001-01-29, 28d
  Metadata-driven ADF and alerting :i2, 2001-02-26, 35d
  Retire the Airflow 2 instance :i3, 2001-03-12, 21d
  section Lakehouse
  Spark tuning on the 5 TB job :l1, 2001-03-26, 28d
  Delta, Unity Catalog and streaming :l2, 2001-04-23, 35d
  section Serving and AI
  Warehouse tuning and platform decision :s1, 2001-05-21, 28d
  Incremental vector pipeline :s2, 2001-06-18, 28d
  section Trust and cost
  Contracts, quality gates and lineage :t1, 2001-07-16, 28d
  Chargeback by data product :t2, 2001-07-23, 21d
```

The chart counts weeks from your first day. The story does the same: week 1, month 3, never a calendar date.

## The 2026 landscape: names and statuses that changed

The data platform world renamed half its products between 2024 and 2026. If you learned this field from older material, these are the corrections that matter most. Every chapter uses the current names, and says "formerly" once.

```mermaid
timeline
  title Changes this track assumes, 2025 to 2026
  2025 : Spark 4.0 with ANSI mode on by default : Airflow 3.0 released
  Early 2026 : Databricks serverless workspaces GA : Lakebase GA : Real-time mode GA on Databricks
  Spring 2026 : Airflow 2 reaches end of life : Unity Catalog ABAC GA : Managed Iceberg GA in Unity Catalog
  Summer 2026 : Fivetran and dbt Labs merger completes : Delta Sharing becomes OpenSharing
  Autumn 2026 : dbt v2 GA as dbt and dbt OSS : Fabric Runtime 2.0 GA : Spark 4.3.0 released
  November 2026 : Purview data governance retirement announced
```

| You may know it as | Call it now | What changed |
|---|---|---|
| Delta Live Tables (DLT) | **Lakeflow Spark Declarative Pipelines**, or Lakeflow pipelines | Python import is `from pyspark import pipelines as dp`; old `import dlt` code still runs |
| Databricks Workflows or Jobs | **Lakeflow Jobs** | Same engine, new name, under "Jobs & Pipelines" in the workspace |
| Databricks Asset Bundles | **Declarative Automation Bundles** | Still YAML deployed with the Databricks CLI |
| Delta Sharing | **OpenSharing** | Non-breaking rename; existing clients still work |
| Lakehouse Monitoring | **Data quality monitoring** | Anomaly detection plus data profiling |
| dbt Core and dbt Fusion | **dbt** (free, proprietary) and **dbt OSS** (Apache 2.0) | dbt v2 went GA on 2026-09-16; dbt Core 1.x is still maintained |
| ADF Managed Airflow | **Apache Airflow job in Fabric** | No new ADF Managed Airflow instances since 2026-01-01 |
| Purview Unified Catalog and Data Map for governance | **OneLake catalog** in Fabric, plus Unity Catalog on Databricks | Retirement announced 2026-11-12; end of support 2027-11-12 |

Two statuses people get wrong in both directions:

- **Azure Data Factory isn't retired.** It's supported and documented. Microsoft recommends Fabric Data Factory for new work and provides upgrade paths. Chapter 3 teaches ADF in depth because OmniRetail runs it today, and shows the Fabric route alongside.
- **Azure Synapse Analytics isn't retired either**, but its Spark is frozen at 3.5 while Fabric has moved to Spark 4.1. Microsoft calls Fabric its strategic platform and provides migration assistants.

The full table, with every rename this track uses, is in the [cheat sheet's current names section](#de-cheatsheet/h-current-names-old-name-to-new-name).

> **Watch out!** Versions and statuses in this track were checked in early December 2026. Data platforms ship monthly. Before you put a version number, a GA date or a limit into a design document, check the current docs.

## Vocabulary

| Term | Plain meaning | Taught in |
|---|---|---|
| **ETL** | Extract, transform, load: data is reshaped before it reaches the target | [Ch 1](#de-elt-medallion) |
| **ELT** | Extract, load, transform: data lands raw first and is transformed inside the platform | [Ch 1](#de-elt-medallion) |
| **Idempotent** | Running it twice leaves the same result as running it once | [Ch 1](#de-elt-medallion) |
| **Medallion architecture** | Bronze (raw), silver (cleaned and conformed) and gold (business-ready) layers | [Ch 1](#de-elt-medallion) |
| **Grain** | What one row of a fact table means, for example "one order line" | [Ch 1](#de-elt-medallion) |
| **Slowly changing dimension (SCD)** | A dimension that keeps history; Type 2 adds a new row per change | [Ch 1](#de-elt-medallion) |
| **Watermark (ingestion)** | The highest value of a column such as `modified_at` already loaded; the next run reads above it | [Ch 2](#de-oltp-ingestion) |
| **Change Tracking** | A SQL Server and Azure SQL feature that records which rows changed, but not their old values | [Ch 2](#de-oltp-ingestion) |
| **Change data capture (CDC)** | Reading inserts, updates and deletes from the database's transaction log | [Ch 2](#de-oltp-ingestion) |
| **Logical replication slot** | A PostgreSQL bookmark in the WAL that a consumer reads from; it holds WAL until consumed | [Ch 2](#de-oltp-ingestion) |
| **Integration runtime (IR)** | The compute ADF uses to move data; self-hosted IRs reach private and on-premises sources | [Ch 2](#de-oltp-ingestion), [Ch 3](#de-adf-orchestration) |
| **On-premises data gateway** | Fabric's equivalent of the self-hosted IR | [Ch 2](#de-oltp-ingestion), [Ch 3](#de-adf-orchestration) |
| **Control table** | A table that lists sources and settings so one parameterised pipeline can load them all | [Ch 3](#de-adf-orchestration) |
| **Tumbling window trigger** | An ADF trigger that fires for fixed, non-overlapping time slices, including past ones | [Ch 3](#de-adf-orchestration) |
| **Backfill** | Re-running a pipeline for past periods | [Ch 3](#de-adf-orchestration) |
| **DAG** | Directed acyclic graph: tasks and their dependencies, with no loops | [Ch 3](#de-adf-orchestration) |
| **Catalyst** | Spark's query optimiser: it turns your DataFrame code into an optimised physical plan | [Ch 4](#de-spark-internals) |
| **Tungsten** | Spark's execution layer for compact memory layout and generated code | [Ch 4](#de-spark-internals) |
| **Photon** | Databricks' vectorised C++ engine that executes plans Catalyst produces | [Ch 4](#de-spark-internals) |
| **Shuffle** | Redistributing rows across the cluster by key, for joins and aggregations | [Ch 4](#de-spark-internals) |
| **Skew** | One key with far more rows than the rest, so one task does most of the work | [Ch 4](#de-spark-internals) |
| **Spill** | A task writing data to disk because it no longer fits in memory | [Ch 4](#de-spark-internals) |
| **AQE** | Adaptive Query Execution: Spark re-plans at runtime using real shuffle statistics | [Ch 4](#de-spark-internals) |
| **Salting** | Adding a random suffix to a hot key so its rows spread across many tasks | [Ch 4](#de-spark-internals) |
| **Delta transaction log** | The `_delta_log` folder of ordered commits that turns Parquet files into a table | [Ch 5](#de-delta-streaming) |
| **Time travel** | Querying a Delta table as it was at an earlier version or timestamp | [Ch 5](#de-delta-streaming) |
| **VACUUM** | Deleting data files no longer referenced by the table, after a retention period | [Ch 5](#de-delta-streaming) |
| **Liquid clustering** | Delta's incremental data layout by up to four keys; replaces partitioning and ZORDER on Databricks | [Ch 5](#de-delta-streaming) |
| **Unity Catalog** | Databricks' governance layer: one catalogue for tables, permissions, lineage and audit | [Ch 5](#de-delta-streaming) |
| **Event-time watermark (streaming)** | How late an event may arrive and still be counted; different from an ingestion watermark | [Ch 5](#de-delta-streaming) |
| **Checkpoint** | Where a streaming query records progress so it can restart without loss or duplication | [Ch 5](#de-delta-streaming) |
| **Pruning** | Skipping files or micro-partitions whose statistics show they can't match the filter | [Ch 6](#de-warehouse-showdown) |
| **Micro-partitions** | Snowflake's automatically managed storage units, with metadata used for pruning | [Ch 6](#de-warehouse-showdown) |
| **Capacity unit (CU)** | Fabric's unit of compute; F SKUs are sized in CUs, with bursting and smoothing | [Ch 6](#de-warehouse-showdown) |
| **Embedding** | A list of numbers that represents the meaning of a piece of text, used for similarity search | [Ch 7](#de-vector-pipelines) |
| **Content hash** | A fingerprint of the text you embed; if it hasn't changed, don't re-embed | [Ch 7](#de-vector-pipelines) |
| **Data contract** | A versioned agreement on a dataset's schema, semantics, quality and service levels | [Ch 8](#de-quality-governance) |
| **ODCS** | Open Data Contract Standard from the Bitol project; v3.2.0 is current | [Ch 8](#de-quality-governance) |
| **Lineage** | Which upstream tables and columns a dataset was built from, and which jobs built it | [Ch 8](#de-quality-governance) |
| **Chargeback** | Billing each team or data product for the platform cost it causes | [Ch 8](#de-quality-governance) |

## A promise before you begin

This track won't tell you that "data is the new oil" and leave it there. It'll show you exactly which guarantees each engine gives you, which it doesn't, and what your pipeline must do itself.

It also won't pretend OmniRetail gets everything right first time. Vrushali's first fix for the 45-minute task isn't her last. A VACUUM that looked like good hygiene in month 4 deletes the files an auditor needed. The platform decision in month 5 isn't unanimous, and Swati's chargeback model causes an argument before it ends one. That's not failure. That's what real platform work looks like.

The goal isn't to memorise configuration keys. It's to look at any pipeline and ask four questions: what happens if it runs twice, what happens if the data arrives late or changed shape, who owns the result, and what does it cost every time it runs?

Back to week 1. A crashed job, a doubled Sunday and three definitions of revenue. Let's start by making a re-run safe.

**Next:** [Chapter 1 · ETL vs ELT, batch vs streaming and the medallion architecture](#de-elt-medallion)

## Sources

- Microsoft Learn: Azure Data Factory introduction, triggers, integration runtimes and copy activity (learn.microsoft.com/azure/data-factory).
- Microsoft Learn: Fabric Data Factory compared with Azure Data Factory, Copy job and Apache Airflow job (learn.microsoft.com/fabric/data-factory).
- Microsoft Learn: Microsoft Fabric overview, OneLake, mirroring, Spark runtimes and the medallion lakehouse architecture (learn.microsoft.com/fabric).
- Microsoft Learn: Azure Databricks Lakeflow pipelines, Lakeflow Jobs, liquid clustering, predictive optimization, Unity Catalog and OpenSharing (learn.microsoft.com/azure/databricks).
- Microsoft Learn: Azure Synapse Analytics Spark runtime support (learn.microsoft.com/azure/synapse-analytics).
- Microsoft Partner Center announcements, November 2026: retirement of Microsoft Purview data governance (learn.microsoft.com/partner-center/announcements/2026-november).
- Databricks documentation: the medallion lakehouse architecture, Structured Streaming triggers and real-time mode (docs.databricks.com).
- Apache Spark: release notes for 4.0 to 4.3 and the SQL performance tuning guide (spark.apache.org).
- Delta Lake: release notes and protocol (github.com/delta-io/delta).
- Apache Iceberg: table format specification (iceberg.apache.org/spec).
- Apache Airflow: supported versions and the Airflow 3 upgrade guide (airflow.apache.org).
- dbt Labs: "dbt v2 is GA" and the supported data platforms list (docs.getdbt.com).
- Snowflake documentation: Iceberg tables, Dynamic Tables and Snowpipe Streaming (docs.snowflake.com).
- Bitol, Open Data Contract Standard v3.2.0 (github.com/bitol-io/open-data-contract-standard).
- OpenLineage documentation (openlineage.io).
- The Kimball Group, dimensional modelling techniques (kimballgroup.com).
- Zhamak Dehghani, "Data Mesh Principles and Logical Architecture", martinfowler.com, 2020.
