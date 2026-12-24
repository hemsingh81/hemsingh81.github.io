---
title: The OmniRetail Data story and cross-link map
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: The premise, cast, crisis map and platform behind a story-driven data engineering masterclass, from fragile nightly cron scripts to an idempotent, governed lakehouse, plus a map of where every related topic lives on this site and what this track owns.
---

It's 6:30 in the morning. Anita opens a dashboard, because in half an hour the bosses open the same one. She compares the numbers with last week, by hand, and hopes. After this page, you know the people at OmniRetail, what breaks there, and which chapter repairs it.

## Learning objectives

After reading this page, you'll be able to:

- Explain what data engineering covers on this track.
- Describe the failures in week 1 and why they happened.
- Explain the bronze, silver and gold layers of the medallion architecture.
- Find the right chapter for your role and your problem.

## In short

This track teaches **data engineering and data platform architecture** on Azure. Data engineering means moving data and preparing it for use.

It covers:

- ETL and ELT (two ways to move and reshape data), and the medallion architecture (data kept in layers).
- Safe copying from operational databases (the live app databases), with watermarks (a "last read" marker) and change data capture (CDC, reading only what changed).
- Orchestration (running jobs in the right order) with Azure Data Factory and the tools that follow it.
- How Apache Spark and Azure Databricks work inside, Delta Lake, Unity Catalog and streaming.
- Warehousing on Databricks SQL, Microsoft Fabric and Snowflake.
- Vector pipelines for AI.
- Data contracts, quality, governance and FinOps (controlling cloud cost).

It uses one story. You are the new principal data platform architect at **OmniRetail Data**. This is the data team of a US and UK retailer.

The nightly reporting jobs crash at 6:00 AM. The chief executive opens the sales dashboard one hour later. You have seven months. Today OmniRetail runs on cron scripts (timed scripts) and SQL Agent jobs. You will move it to a platform where:

- it is always safe to run a job again;
- a schema change (a change in the data's shape) is caught before the data is saved;
- every number on the dashboard has an owner and a definition.

Every chapter follows the same five steps:

1. A 6:00 AM failure.
2. What happens inside the system.
3. Limits, and bad ways to use it.
4. A comparison of tools.
5. Production code that you can change and use at work.

At the end you will be able to:

- design an idempotent pipeline (safe to run twice) in a whiteboard interview;
- find the cause of a skewed Spark job (one part does most of the work) from the Spark UI;
- choose between Databricks, Snowflake and Fabric, and give reasons;
- explain why a chatbot is giving yesterday's prices.

> **Aha!** Almost every data problem in this track has the same cause. The pipeline expected to run exactly once, in order, on data that looked like yesterday's data. In production, none of these three is true. This whole track is about designing for the day they fail.

## Words you need

| Word | Simple meaning |
|---|---|
| Pipeline | A set of automatic steps that move and change data |
| Load | One run that writes data into a table |
| Idempotent | Safe to repeat. Running it twice gives the same result as once. |
| Schema | The shape of the data: column names, order and types |
| Source | The system that the data comes from |
| CDC (change data capture) | Reading only the rows that changed |
| Watermark | A marker that records how far you have read |
| Orchestrator | A tool that starts jobs in the right order |
| Medallion | Three data layers: bronze (raw), silver (clean), gold (ready to use) |
| Lakehouse | Files in cheap storage that behave like database tables |
| Data contract | A written agreement about what a dataset looks like |
| Lineage | A record of where each piece of data came from |
| FinOps | Managing and reducing cloud cost |


## Week 1: the 6:00 AM failure

This section tells what broke in your first week. Four problems show up: a failed job, a doubled day, a silent data change and three different revenue numbers.

### Monday, 06:00: the job that didn't finish

Your first alert arrives before your first coffee. At 06:00 a SQL Server Agent job (a scheduled database job) called `NightlySalesRollup` fails. It has run every night for six years.

The chain of night jobs is older than most of the team:

- At 01:00 a cron job on a Linux virtual machine copies yesterday's orders from Azure SQL Database to CSV files.
- Another cron job copies store sales files from an SFTP folder (a secure file server).
- A SQL Agent job on the reporting SQL Server loads the files into staging tables (temporary holding tables).
- The same job runs a stored procedure (a program saved inside the database) of 2,400 lines. It builds `rpt.DailySales`.
- At 07:00 the executive dashboard reads from that table. Its owner is Anita, head of BI (business intelligence) and analytics.

This morning the procedure used all the tempdb space (the database's scratch space) at 05:52. Sunday was the first day of a promotion. There were more orders than it had ever seen. The job failed at 06:00. The dashboard has no Sunday.

Here is the chain, and where it broke:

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

The night operator does exactly what the runbook (written instructions) says: "If NightlySalesRollup fails, rerun from step 1." The rerun takes 75 minutes. At 07:55 Anita's dashboard finally loads. Sunday shows **$8.2M** in sales. The real figure is **$4.1M**. Finance confirms it by lunch.

Within one hour the chief financial officer replies to all the executives: "Is Sunday really twice last Sunday?"

It is not. The first run had already saved all of Sunday's rows. Then it failed on the next step, the online-channel summary. The retry inserted everything again.

The procedure uses plain `INSERT INTO rpt.DailySales`. It has:

- no key to check;
- no partition (a separate slice of the table) to replace;
- no record of what it already did.

The retry should have fixed the night. It made it worse.

> **Watch out!** When the pipeline is not idempotent, "Just re-run it" is the most dangerous sentence in data engineering. A job is **idempotent** when running it twice gives the same result as running it once. In Chapter 1, you first make every OmniRetail load idempotent. Only then do you fix anything else.

### Tuesday, 06:00: the column that moved

On Tuesday the job succeeds. That is worse.

A marketplace supplier (an outside seller) sends its sales as a CSV file. Overnight it added a `loyalty_points` column between `discount_amount` and `tax_amount`.

- Rahul's loader reads the CSV by column position, because the first files had no header row.
- So loyalty points went into the discount column, and discounts went into tax.
- A "self-healing" step deletes and reloads the last 90 days every night. The supplier had sent all 90 days again in the new layout.
- By 06:00, **ninety days of history** have changed without any sign.

Nothing failed. No alert started. Nobody notices until a category manager asks why marketplace tax is now four times higher. By then the originals are gone. The SFTP server keeps files for only seven days.

Rahul is very upset. You stop him before he says sorry. "Your scripts ran this company's reporting for six years. They were written for a world where files never changed shape. That is no longer true, and nobody told the scripts. That is a platform problem. Fixing it is my job."

### Wednesday, 10:00: three numbers called revenue

On Wednesday the report pack for the board goes out. It shows three different revenue numbers for the same week (illustrative):

| Who | Revenue | What it counts |
|---|---|---|
| Finance | **$26.4M** | Net of returns, discounts and tax, by posting date |
| BI dashboard | **$28.9M** | Gross order value by order date, including cancelled orders |
| E-commerce | **$27.7M** | Net of discounts, by dispatch date, online plus click-and-collect |

Three numbers, one word.

Nobody is wrong. Nobody was ever asked to agree. There is no data catalogue (a list of all datasets), no owner for each table and no written definition. The "Revenue" tile on the dashboard uses the definition that its builder happened to know.

By the end of [Chapter 1](#de-elt-medallion), finance's definition wins. It is one `net_amount` column in gold: gross minus discount, tax and returns. Anita is its named owner.

On Thursday, Vikram, the chief data officer, asks you for a plan by Friday.

### Friday: what you write on the whiteboard

By Friday you have a list. You write it on the whiteboard in Vikram's office. Every line becomes a chapter:

1. **Every load must be safe to run again.** No more plain inserts into shared tables.
2. **Raw data is saved first with no changes, then cleaned, then modelled.** That is the medallion architecture.
3. **Nothing reads production with `SELECT *` again.** Copy changes, not whole tables.
4. **One orchestrator, controlled by metadata (settings stored in a table), with alerts that a person will see.**
5. **The data lake becomes a lakehouse**: transactions, schema checks and time travel (reading old versions) on open file formats.
6. **Compute (the servers that do the work) gets an owner and a budget.**
7. **The AI chatbot reads fresh data, and forgets deleted products.**
8. **Every gold table has a contract, quality checks, an owner and a definition.**

Vikram reads it twice. "Which one first?"

"The first one," you say. "If a re-run is safe, we can try every other fix, undo it and try again. If it is not safe, every fix is a risk."

## The premise

Before you repair a company's data, you should know what the company sells, and who is waiting for the numbers.

### What OmniRetail is

OmniRetail is a retailer in the US and the UK. It is omnichannel (customers can buy in many ways). It sells through:

- physical stores;
- a website and a mobile app;
- a loyalty programme.

Since last year it also has a customer-service AI chatbot. The chatbot answers questions about products, prices, stock and orders.

For example, a customer orders a coffee machine in the app and gets points for it. Then she asks the chatbot about the price. That's one customer and one machine, but data in three systems.

| Part of the estate | What it is | Why it matters to data engineering |
|---|---|---|
| **Orders and inventory** | Azure SQL Database, the main official record for online and store orders | The busiest source; Suresh protects it from locks caused by reporting |
| **Loyalty** | Azure Database for PostgreSQL flexible server | Points, tiers and redemptions; deletions matter for privacy requests |
| **ERP** | An on-premises SQL Server in the distribution centre, behind a firewall | Purchasing, receipts and stock transfers; reachable only through a gateway |
| **SaaS feeds** | Marketing, payments and customer-service platforms (rented online software), delivered as files and APIs | Schemas change without warning |
| **Reporting server** | A SQL Server running SQL Agent jobs, fed by Rahul's cron scripts on a Linux VM | The 6:00 AM failure lives here |
| **Executive dashboard** | A Power BI report that refreshes from `rpt.DailySales` at 7:00 AM | Anita owns it; the executives read it every morning |
| **AI chatbot** | Answers customer questions using a vector index (search by meaning) of products and policies | Becomes the crisis of month 6 by giving yesterday's prices |

"Which one do I touch first?" you ask.

"Not mine," says Suresh. "The checkout runs on it all day. You may read from it, but it must not notice you."

OmniRetail's numbers, all illustrative:

| Measure | Value |
|---|---|
| Stores | About 600, in the US and the UK |
| Orders per day | About 1.2 million across stores and online, many more on peak days |
| Source tables in scope | 500, listed in `etl.ingestion_control` by month 2 |
| Raw order data processed by the daily job | About 5 TB by month 3, including order lines and joins with clickstream (website click) data |
| Compute bill | About **$60K/month** by month 5, and rising |
| Data team | About 25 people across engineering, BI and data science |

Put the second row into minutes: 1.2 million orders a day are more than 800 a minute. So if a report locks the orders table for only five minutes, thousands of customers feel it.

### Why this track uses one story

Data engineering is often taught as a list of tools. One chapter on Spark, one on Kafka, one on dbt. You learn what each tool can do. You do not learn the failures that connect them.

Real platforms fail where one tool hands data to another:

- The copy job is fine, and so is the warehouse. But the step between them expects the data to arrive once and in order.
- The Spark job is fine until one store sells ten times more than any other.
- The vector index is fine until a product is deleted and nobody tells the index.

"My index is fine," says Nikhil. "I test it."

"And who tells it when a product is gone?" you ask.

Nikhil looks at Rahul. Rahul looks at Nikhil. "I thought that you did," they both say.

That gap belongs to nobody. So OmniRetail's story keeps the same tables, people and compute bill across all eight chapters. You see how each fix deals with the problems left by the chapter before.

### What this track is not

- **Not a course on database internals.** The Databases in Depth track explains Azure SQL's indexes, plans and locks. It also explains PostgreSQL's MVCC (old row versions) and WAL (change log). This track links there when data copying touches the database engine.
- **Not a messaging course.** The Messaging track covers delivery guarantees, the outbox pattern and how Kafka works inside. This track uses them.
- **Not a RAG course.** The RAG track teaches how to chunk (cut text), embed (turn text into numbers) and search well. This track owns the *pipeline* that keeps a vector index fresh, complete and correct.
- **Not an advert for any vendor.** Databricks, Fabric and Snowflake each win some decisions in this story. Chapter 6 says honestly which ones, and why.

## Meet the cast

In your first week you ask everybody the same question: "What do you do at 6:30 in the morning?"

"I check the dashboard," says Anita. "Before the others do."

"I look at my phone," says Rahul. "If it's quiet, I look again."

"I sleep," says Seema. "But the servers don't. I see that on the bill."

Each person has one fixed role on every page of this track. Read the last column first: it says what each of them wants to stop worrying about.

| Who | Role | Where they do their best work | What they care about |
|---|---|---|---|
| **Vikram** | Chief Data Officer | Supporting the programme in week 1; the platform decision in month 5 ([Ch 6](#de-warehouse-showdown)) | One trusted number for each measure, and a platform that the board stops asking about |
| **Anita** | Head of BI and analytics; owns the 7:00 AM executive dashboard | Owning the documented definition of revenue from week 1 ([Ch 1](#de-elt-medallion), [Ch 8](#de-quality-governance)) | A dashboard that's right at 7:00 AM, every day, without her checking it at 6:30 |
| **Rahul** | Data engineer; wrote the nightly cron scripts years ago | Knowing where every file comes from; becoming the team's best writer of Lakeflow pipelines ([Ch 5](#de-delta-streaming)) | Retiring his scripts with respect, and never being woken up by them again |
| **Nisha** | Data platform lead for Databricks and Fabric | Finding the skew problem ([Ch 4](#de-spark-internals)), moving to Delta ([Ch 5](#de-delta-streaming)), testing the platforms side by side ([Ch 6](#de-warehouse-showdown)) | Fewer clusters, fewer small files, and platform choices she can defend |
| **Suresh** | DBA (database administrator) for Azure SQL and PostgreSQL | Saying no to `SELECT *` on production; turning on CDC safely ([Ch 2](#de-oltp-ingestion)) | A reporting job must never block production, slow it down or fill its disk |
| **Seema** | FinOps analyst; owns the $60K/month compute bill | The cost review in month 5 ([Ch 6](#de-warehouse-showdown)); chargeback (billing teams) by data product ([Ch 8](#de-quality-governance)) | Every dollar of compute has a name, a purpose and a cost per unit |
| **Nikhil** | AI engineer; owns the customer-service chatbot | The old-price incident and the new design for keeping the vector index in step ([Ch 7](#de-vector-pipelines)) | Answers that are fresh, based on real data and never mention a product that is gone |
| **Rekha** | Data governance and privacy lead | Data contracts, lineage and the governance tool migration ([Ch 8](#de-quality-governance)) | Knowing who owns every dataset, who can see it, and where personal data flows |
| **You** | OmniRetail's new principal data platform architect | Every chapter | Designs that make whole types of failure impossible, not just one failure less likely |

And the people outside OmniRetail Data, named by their role only. Look for the words "in good faith". Nobody in this table wants to break anything, and two of them do:

| Who | Role in the story |
|---|---|
| **The chief financial officer** | Asks the question about Sunday in week 1; finance's definition of revenue becomes the one in gold that week |
| **A marketplace supplier** | Adds a column to its CSV feed in week 1, in good faith |
| **The pricing team** | Changes `price` from dollars to cents in month 7, also in good faith |
| **The distribution-centre IT technician** | Opens exactly one outbound port for the integration runtime in month 1, after a long conversation |
| **The external auditor** | Asks in month 4 to see the orders table as it was on the last day of the quarter |
| **A contractor** | Built 500 copy pipelines by hand before you arrived, each one slightly different |

> **Watch out!** Rahul appears in week 1 and again in month 4, because the problems show up in his scripts and folders. He is never the bad person. His cron jobs ran a business for six years. An incident review should end with a missing control (a missing safety check). If it ends with a person's name, you will have the same incident again next quarter.

## The crisis map

Every chapter starts with a failure at, or near, 6:00 AM. Find the row that looks like your own last bad week, and start with that chapter. For example, if your job is green and the numbers are old, go to chapter 3. Here is the whole list, in story order:

| Ch | Stage | The failure | What it forces |
|---|---|---|---|
| [1](#de-elt-medallion) | Week 1 | The 6:00 AM job crashes. A retry copies a day of sales twice. A source changes its schema and damages ninety days of history without any sign. Nobody can say what "revenue" means. | ETL vs ELT, batch vs streaming, idempotent loads, the medallion architecture, schema checks and the first written definition of a measure |
| [2](#de-oltp-ingestion) | Month 1 | An hourly `SELECT * FROM Orders` locks production and never sees deleted rows. The on-premises ERP (the company's own business system) is behind a firewall. | Watermarks, Change Tracking and CDC, logical replication in PostgreSQL, self-hosted integration runtimes and the gateway route |
| [3](#de-adf-orchestration) | Month 2 | 500 ADF pipelines with values typed into each one. Too many Tumbling Window backfill runs (runs for past periods) start at once. A failure at 2 a.m. that nobody sees. The Airflow 2 instance is past its end of life. | ADF controlled by a settings table, triggers and dependencies, alerts, and choosing between ADF, Fabric Data Factory, Lakeflow Jobs, Airflow 3 and Dagster |
| [4](#de-spark-internals) | Month 3 | The daily orders job of 5 TB: 99 tasks finish in 2 minutes. One stays stuck for 45 minutes and fails with OutOfMemory. Spill (data written to disk). 2 million small files. | Catalyst, Tungsten, Photon, shuffles, AQE, skew and salting, broadcast joins, spill, file sizes |
| [5](#de-delta-streaming) | Month 4 | Writes at the same time damage a Parquet folder. ZORDER or liquid clustering? A VACUUM breaks time travel needed for an audit. Events arrive late in streaming. Nobody knows who owns what. | The Delta transaction log, liquid clustering, how long to keep old data, Unity Catalog, Structured Streaming with watermarks, Lakeflow pipelines |
| [6](#de-warehouse-showdown) | Month 5 | **$60K/month** of compute spend: an XL warehouse left running, full scans (reading everything) because pruning fails, all-purpose clusters used for jobs. | How warehouses work and how to tune them on Databricks SQL, Fabric and Snowflake, and an honest platform decision |
| [7](#de-vector-pipelines) | Month 6 | Nikhil's chatbot gives yesterday's prices. Every night everything is embedded again. This costs money and gets 429 errors (too many requests). Deleted products still appear in answers. | Embedding pipelines that handle only changes, driven by CDC, content hashing (text fingerprints), passing on deletes and index versions from `products-v1` to `products-v2` |
| [8](#de-quality-governance) | Month 7 | The pricing team changes `price` from dollars to cents. No quality check catches it. The governance tool is being retired. Finance wants chargeback. | Data contracts (ODCS), quality checks in the pipeline, Unity Catalog and OneLake governance, lineage, data FinOps |
| [I–III](#de-interview-tier1) | Any time | The interviews for OmniRetail's next senior data engineer, and for yours | Three levels of questions with model answers and follow-up questions from the interviewer |

The same crises, shown over time:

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

In week 1 Vikram asks for one picture that he can show the board. You place every known problem by how often it happens and how much damage it does. The positions are your guesses, not measurements:

```mermaid
quadrantChart
  title OmniRetail data risks in week 1, illustrative
  x-axis Happens rarely --> Happens every week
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

Vikram puts a finger on the top right corner. "Why is this one the worst?"

"A retry can double the data in any week," you say. "And when it does, nobody believes the next number."

"And 500 pipelines, built by hand?"

"A lot of work for us. But the board has never lost trust because of it."

The guesses get help from Rahul, who keeps a spreadsheet of every morning when the dashboard was late or wrong. It has 31 rows for the 90 days before you arrived. That's about one morning in three. Grouped by root cause (the real reason), they look like this (illustrative):

```mermaid
pie showData
  title Why the 7 AM dashboard was late or wrong, last 90 days
  "Job overran the 6 AM window" : 11
  "Retry duplicated or skipped data" : 7
  "Upstream schema or format change" : 6
  "Source locked or timed out" : 4
  "Late file from the ERP" : 3
```

> **Interview tip:** An interviewer may ask "how would you fix an unreliable pipeline?" Do not start with a tool. Start with a table like Rahul's: incidents grouped by root cause. Then fix the biggest group first. Here, loads that are idempotent and can restart solve the first two groups. So Chapter 1 starts there.

## OmniRetail's data platform, before and after

This is the whiteboard from Friday of week 1, made tidy. Every weakness on it becomes a chapter.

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
| `INSERT`-only loads that do not record which run wrote the rows | Sunday counted twice | [Ch 1](#de-elt-medallion) |
| Columns read by position, no schema check | Ninety days of wrong discount history | [Ch 1](#de-elt-medallion), [Ch 8](#de-quality-governance) |
| Copying whole tables from production | Locks, slow checkouts, missed deletes | [Ch 2](#de-oltp-ingestion) |
| One pipeline per table, copied by hand | 500 pipelines nobody can change safely | [Ch 3](#de-adf-orchestration) |
| Spark jobs on interactive clusters, default settings | The 45-minute task, the small files, the bill | [Ch 4](#de-spark-internals), [Ch 6](#de-warehouse-showdown) |
| Plain Parquet folders as tables | Corrupted reads during concurrent writes | [Ch 5](#de-delta-streaming) |
| No owner, definition or lineage per table | Three definitions of revenue | [Ch 5](#de-delta-streaming), [Ch 8](#de-quality-governance) |
| Nightly full re-embedding | Stale prices, 429s, deleted products in answers | [Ch 7](#de-vector-pipelines) |

Here is how that platform felt to Anita on a normal bad morning. The scores are her own, from 1 to 5:

```mermaid
journey
  title Anita's morning before the programme
  section Before 7 AM
    Read the failure email just after six: 1: Anita
    Ask the on-call person whether a re-run is safe: 2: Anita
    Compare totals with last week by hand: 2: Anita
  section The 7 AM meeting
    Show every slide with a warning: 1: Anita
    Explain why revenue differs from finance: 1: Anita
  section After the meeting
    Raise a ticket nobody owns: 2: Anita
    Rebuild a chart in a spreadsheet: 3: Anita
```

"The failure email isn't the worst part," says Anita. "An email tells me that something is wrong. The worst part is a number that looks fine."

That's why the new platform needs two things: jobs that you can run again, and checks that stop a wrong number before 7:00.

### After: a governed, idempotent lakehouse

By month 7 the same sources feed a platform with:

- one way of copying data for each pattern;
- one storage layout;
- one catalogue;
- one place where definitions are kept.

Chapter 6 decides the serving layer (where reports read data). So it appears here as a box, not a product name.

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

Every arrow on that diagram signs in with a managed identity (an identity that Azure manages), not a key or a password. A few secrets must stay, such as an API key from a SaaS vendor. They are kept in Key Vault (Azure's secret store) with an owner and an expiry date. For example, if somebody copies a script to another machine, no password travels with it.

> 🔗 **Deep dive:** [Security Ch 4 · Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings) explains how a pipeline gets a token without a secret. It also explains how to give a managed identity access to Azure SQL and storage. This track only uses it.

What changes, in numbers (all illustrative, measured at the end of month 7):

| Measure | Week 1 | Month 7 |
|---|---|---|
| Mornings per quarter with a late or wrong dashboard | About 31 | 2, both caught by a quality gate before 7:00 AM |
| Pipelines to maintain | 500 hand-built | A few templates controlled by `etl.ingestion_control` |
| Safe to re-run any load? | No | Yes, by design, and tested |
| Full-table reads of production per day | 24 | 0 |
| Small files in `bronze.orders_raw` | About 2.1 million (month 3) | Compacted automatically to sizes the engine chooses |
| Monthly compute | About $22K, rising to $60K by month 5 | About $24K, with every job tagged to an owner |
| Chatbot price freshness | Up to 24 hours | Minutes |
| Gold tables with an owner, a contract and a definition | 0 | All of them |

Anita stops at the first row. "Two bad mornings are still two."

"On those two, a check stopped the data before 7:00," you say. "The bosses saw a late number. They didn't see a wrong one."

### The platform as data

The heart of the new platform is small:

- A control table says what to copy and how.
- A watermark table remembers how far each source has been read.
- The gold layer is a Kimball star schema (a central fact table with lookup tables around it).

Here are the tables that every chapter uses again and again:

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
| `products-v1`, then `products-v2` | Azure AI Search | The chatbot's product index; `products-v2` replaces it in month 6 and is updated with changes only |

> **Aha!** `silver.dim_customer` is in silver, not gold, on purpose. It is a shared dimension (a lookup table) with a standard form. Several gold data products use it. Gold holds outputs shaped for the business, such as `gold.fact_sales`, built for certain questions. Chapter 1 explains the layer rules in full.

## The medallion overview

This section explains the three data layers that the whole track uses. Bronze keeps what arrived, silver cleans it and gold shapes it for the business.

> [!IMPORTANT]
> Every step between the layers must be safe to repeat. Then a retry can't double your numbers.

The medallion architecture is a way of naming data by how far it has moved from its source. Think of a restaurant kitchen:

- **Bronze** is the delivery area. It holds everything that arrived, exactly as it arrived, with a note of when and from whom.
- **Silver** is the preparation table. Food is washed, cut and labelled, ready for any recipe.
- **Gold** is the plate. It is made for one menu, one customer, one question.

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
| **Bronze** | Source data as received: files, CDC events, API responses | Append-only (only add rows); never edited; every row can be traced to a run and a source; kept long enough to rebuild silver | Data engineers only |
| **Silver** | Bronze after setting types, checking, removing copies and making formats match | Merges that are idempotent, on business keys; schema enforced; bad rows kept aside, not dropped without telling anyone | Data engineers, data scientists, analysts building new products |
| **Gold** | Tables shaped for the business: facts, dimensions, totals, features (inputs for ML) | Every table has an owner, a contract, quality checks and a written definition of each measure | Dashboards, the semantic layer (shared business definitions), the chatbot, finance |

Databricks calls medallion "a recommended best practice but not a requirement". Microsoft Fabric calls it its recommended design approach. Both are right. It is a shared habit that makes it safe to process data again. If silver is wrong, you rebuild it from bronze. Nobody has to ask the source system again. For example, the supplier's 90 days would still be there, and nobody would have to phone the supplier.

### One order's journey through the layers

Here is the path of one online order. It starts when the order is written to Azure SQL. It ends when it shows in the dashboard and the chatbot, on the finished platform:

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

The last note is the main point. For example, take Monday's retry at 06:40. On this platform it builds Sunday's slice again, and Sunday stays at $4.1M. Every arrow on that diagram is safe to repeat:

- Bronze rows carry a run identifier, and copies are removed later.
- Silver uses `MERGE` (update or insert) on a business key.
- Gold rebuilds one clearly defined slice.

Chapter 1 teaches each of these patterns. The [cheat sheet's idempotency table](#de-cheatsheet/h-idempotency-patterns) lists them on one screen.

### Medallion is a convention, not a law

"I heard about a company with a platinum layer," says Vikram. "Do we need one?"

"What would be in it that isn't in gold?"

Vikram thinks. "The same numbers, but shinier?"

"Then we'd pay for them twice."

Three warnings before you start drawing gold boxes everywhere:

- **More layers do not mean more quality.** Some teams add platinum, diamond and "silver-plus". Each extra layer is another copy to pay for. It is another place where definitions can become different, and another delay. Three is usually enough.
- **Bronze is not a rubbish bin.** It still needs rules for how long to keep data, access control and care with personal data. In month 7, Rekha's first finding is a bronze table full of email addresses that were not hidden. Every engineer could read them.
- **Streaming does not skip layers.** A streaming pipeline still saves raw events, then cleans them, then adds them up. The layers just run all the time instead of at night.

## The 5-step loop

Every chapter is taught with the same five steps, in the same order. Once you know them, you'll know where to look on any page:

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
| **2 · Under the hood** | Under the hood | What is the engine really doing? | Catalyst and Tungsten, the Delta log, micro-partitions, integration runtimes and CDC logs, each with a comparison from daily life and a diagram |
| **3 · Boundaries** | Boundaries, trade-offs and anti-patterns | When should I use it, when not, and what does it cost? | "When to use it", "When NOT to use it" and "Hard boundaries and costs" |
| **4 · Showdown** | Tool and architecture showdown | Which tool, for which job? | Decision tables that compare Azure, Databricks, Fabric and Snowflake options |
| **5 · Production code** | Production code and pipeline blueprints | What can I adapt on Monday? | PySpark, Spark SQL, T-SQL, PostgreSQL SQL, ADF pipeline JSON, Bicep, Lakeflow pipelines in Python, dbt, Snowflake SQL and Fabric, all using managed identity |

After that, every chapter ends with a production checklist, two or three real-problem stories, an interview section, key points and sources.

Step 3 is the most useful part of this track. Most data engineering material tells you what a tool can do. But design reviews, interviews and 6:00 AM incidents depend on what it *cannot* do. They also depend on what it costs when you use it for the wrong job.

> **Try this yourself:** Pick one pipeline you run today. Write one sentence for each step:
>
> - What failure has it had?
> - What does the engine do when it runs?
> - When would you not use this design?
> - What is the other tool you could use?
> - What would change in the production code?
>
> If step 3 is hard to write, read that chapter first.

## The cross-link map

Some topics are taught in other tracks. These tables show where to go, and what this track adds.

This track has one rule about other tracks: **teach the pipeline here. The engine, the message broker (the system that passes messages) or the policy may already be taught elsewhere. Then link to it.** When a chapter touches a topic that another track covers fully, it does three things:

1. It explains what the pipeline needs from that thing, and why.
2. It gives a short summary of one or two sentences, not a second lesson.
3. It adds a note box that links to the exact section, like this:

> 🔗 **Deep dive:** A long reporting transaction on PostgreSQL can stop vacuum (the clean-up job) from working. To see why, and how to find it, read [Databases Ch 5 · The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back).

Here are the tracks that feed each part of this one:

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

The tables below list every topic that this track links to, with the exact sections. They also say what this track covers itself, so it does not repeat them. If you have already read the linked section, go straight to the right-hand column when the topic appears in a chapter.

### Databases: the sources you read from

| Topic | Where it's taught in depth | What this track owns |
|---|---|---|
| **Why reporting queries block production** | [Databases Ch 4 · RCSI and snapshot isolation: reading old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions) | The answer is to stop querying production for reports, not to change isolation settings. What to read instead ([Ch 2](#de-oltp-ingestion)) |
| **Indexes and plans on the source** | [Databases Ch 2 · Columnstore indexes for analytics](#db-indexing/h-columnstore-indexes-for-analytics); [Databases Ch 3 · Query Store: the flight recorder](#db-execution-plans/h-query-store-the-flight-recorder) | The index that a watermark query needs, and how to prove that a data copy is not slowing down checkout ([Ch 2](#de-oltp-ingestion)) |
| **PostgreSQL WAL, MVCC and the xmin horizon** | [Databases Ch 5 · The write-ahead log: write the diary first](#db-postgres-mvcc/h-the-write-ahead-log-write-the-diary-first); [Databases Ch 5 · The xmin horizon](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) | Logical replication slots for copying data, and the alert for a stuck reader that stops a slot from filling the disk ([Ch 2](#de-oltp-ingestion)) |
| **CDC and replication during migrations** | [Databases Ch 10 · Step 4: change capture and replication](#db-cloud-migrations/h-step-4-change-capture-and-replication) | CDC as a permanent feed for reports, not a tool used once for a migration: order, deletes, replays and changes in schema ([Ch 2](#de-oltp-ingestion)) |
| **Partitioning a very large PostgreSQL table** | [Databases Ch 6 · Declarative partitioning](#db-postgres-scale/h-declarative-partitioning-one-logical-table-many-physical-ones); [Read replicas](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere) | Why lake tables use liquid clustering instead of Hive-style partitions ([Ch 5](#de-delta-streaming)) |

### Messaging and streaming

| Topic | Where it's taught in depth | What this track owns |
|---|---|---|
| **The outbox and CDC options on Azure** | [Messaging Ch 3 · Change data capture options on Azure](#messaging-outbox/h-change-data-capture-options-on-azure); [Debezium, Azure SQL CDC and Event Hubs](#messaging-outbox/h-7-variant-b-debezium-azure-sql-cdc-and-event-hubs) | Landing change events in bronze and merging them into silver, in order, with deletes ([Ch 2](#de-oltp-ingestion), [Ch 5](#de-delta-streaming)) |
| **Exactly-once, and why it's mostly a myth** | [Messaging Ch 2 · Exactly-once: the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version); [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless) | Exactly-once *into Delta*: checkpoints (saved progress), the transaction log and idempotent `foreachBatch` writes ([Ch 5](#de-delta-streaming)) |
| **Kafka and Event Hubs internals** | [Messaging Ch 5 · Producers: keys, idempotence, batching and compression](#messaging-kafka/h-producers-keys-idempotence-batching-and-compression); [Transactions: exactly-once, but only inside Kafka](#messaging-kafka/h-transactions-exactly-once-but-only-inside-kafka) | Reading Event Hubs from Structured Streaming, watermarks for late events, and real-time mode ([Ch 5](#de-delta-streaming)) |
| **A CDC-fed analytics platform, as an interview question** | [Messaging interview · Q57](#messaging-interview-principal/h-q57-design-a-cdc-based-data-platform-that-feeds-analytics-with-7-year-retention) | The full OmniRetail answer, with the lakehouse side worked out ([Tier 3](#de-interview-tier3)) |

### System design and services

| Topic | Where it's taught in depth | What this track owns |
|---|---|---|
| **Batch vs stream, in one page** | [System Design Ch 10 · Part C: batch versus stream processing](#sd-data-pipelines/h-part-c-batch-versus-stream-processing) | The decision, with costs and ways it can fail on Azure, and the medallion layers in both ([Ch 1](#de-elt-medallion)) |
| **A first look at Structured Streaming** | [System Design Ch 10 · Databricks structured streaming with a watermark](#sd-data-pipelines/h-databricks-structured-streaming-with-a-watermark); [Capturing everything to the lake](#sd-data-pipelines/h-capturing-everything-to-the-lake) | Production streaming: triggers, state, checkpoints, late data and Lakeflow pipelines ([Ch 5](#de-delta-streaming)) |
| **Analytics without hurting the operational system** | [Services Ch 3 · Reporting and analytics without hurting checkout](#services-data/h-reporting-and-analytics-without-hurting-checkout) | The ingestion patterns that make it true at 500-table scale ([Ch 2](#de-oltp-ingestion)) |
| **Who owns the data** | [Services Ch 3 · Data ownership: the API is the only door](#services-data/h-data-ownership-the-api-is-the-only-door) | Data contracts between the source teams and the platform. So a renamed column is a breaking change that people plan for, not a surprise ([Ch 8](#de-quality-governance)) |
| **Idempotency keys** | [Services Ch 5 · How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) | The batch versions: run identifiers, partition overwrite, `MERGE` and transaction identifiers ([Ch 1](#de-elt-medallion), [cheat sheet](#de-cheatsheet/h-idempotency-patterns)) |

### Azure infrastructure and security

| Topic | Where it's taught in depth | What this track owns |
|---|---|---|
| **Private endpoints for storage, SQL and Databricks** | [Azure Infrastructure Ch 4 · Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint); [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) | Which data services need one, and how integration runtimes and gateways reach them ([Ch 2](#de-oltp-ingestion), [Ch 3](#de-adf-orchestration)) |
| **Reaching the on-premises ERP** | [Azure Infrastructure Ch 3 · Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) | The self-hosted integration runtime and the on-premises data gateway, and why the firewall team cares that they only connect outwards ([Ch 2](#de-oltp-ingestion)) |
| **Managed identity and federation** | [Security Ch 4 · Entra auth to data services](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings); [Workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) | Which identity each pipeline, job and warehouse runs as, and the grants it needs ([Ch 3](#de-adf-orchestration), [Ch 8](#de-quality-governance)) |
| **Cost meters and budgets** | [Azure Infrastructure Ch 8 · The processing meters architects forget](#az-cost/h-the-processing-meters-architects-forget); [Budgets, anomaly alerts and tagging](#az-cost/h-budgets-anomaly-alerts-and-tagging-making-cost-visible) | The cost controls for data work: auto-stop, job compute, pruning (skipping files), file sizes and capacity smoothing (spreading load) ([Ch 6](#de-warehouse-showdown), [cheat sheet](#de-cheatsheet/h-finops-levers)) |

### Governance and FinOps

| Topic | Where it's taught in depth | What this track owns |
|---|---|---|
| **Why data governance exists** | [EA Ch 8 · Data ownership: every dataset needs a name on it](#ea-data-ai/h-data-ownership-every-dataset-needs-a-name-on-it); [Classification and lineage](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree) | Unity Catalog and OneLake catalog in practice, column-level lineage, and the Purview governance retirement ([Ch 8](#de-quality-governance)) |
| **Data contracts, the idea** | [EA Ch 8 · Data contracts: an API for data](#ea-data-ai/h-data-contracts-an-api-for-data); [Template 2 · Data contract](#ea-data-ai/h-template-2-data-contract) | ODCS contracts checked in the pipeline, with quality checks that stop a bad load ([Ch 8](#de-quality-governance)) |
| **One definition of "customer" or "revenue"** | [EA Ch 8 · Master and reference data](#ea-data-ai/h-master-and-reference-data-the-customer-with-six-definitions) | Where the definition lives in code: the semantic layer, metric views and the gold contract ([Ch 1](#de-elt-medallion), [Ch 8](#de-quality-governance)) |
| **Data mesh** | [EA Ch 8 · Data mesh: the four principles, and when not to](#ea-data-ai/h-data-mesh-the-four-principles-and-when-not-to); [Services interview · Q46](#services-interview-principal/h-q46-how-do-you-separate-analytics-from-operational-data-would-you-use-a-data-mesh) | What OmniRetail really uses: each business area owns its gold data, there is one central platform, and no mesh words just for show ([Ch 8](#de-quality-governance)) |
| **FinOps practice** | [EA Ch 6 · Unit economics](#ea-finops/h-unit-economics-the-number-that-ends-arguments); [Showback vs chargeback](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars); [Tagging and cost allocation](#ea-finops/h-tagging-and-cost-allocation-walls-first-sticky-notes-second) | Cost per data product, per gold table and per query, from system tables and capacity metrics ([Ch 6](#de-warehouse-showdown), [Ch 8](#de-quality-governance)) |

### AI and RAG

| Topic | Where it's taught in depth | What this track owns |
|---|---|---|
| **Chunking, embeddings and indexes** | The RAG track's [chunking](#rag-chunking) and [embeddings and indexes](#rag-embeddings-indexes) chapters; [Azure AI Playbook Ch 3 · Step 6: filling the index, two ways](#azure-rag-search/h-step-6-filling-the-index-two-ways) | The production pipeline that feeds them: what changed, what to re-embed, what to delete ([Ch 7](#de-vector-pipelines)) |
| **Hybrid search and re-ranking** | The RAG track's [hybrid search and re-ranking](#rag-hybrid-rerank) chapter | Keeping keyword fields and vectors in step when a product changes ([Ch 7](#de-vector-pipelines)) |
| **Freshness and security trimming** | [Azure AI Playbook Ch 3 · Step 13: freshness and operations](#azure-rag-search/h-step-13-freshness-and-operations); [Step 9: access control](#azure-rag-search/h-step-9-access-control-the-leak-you-must-never-ship); the RAG track's [memory and security](#rag-memory-security) chapter | Freshness as a measured SLO (service level target), passing on deletes, and index versions from `products-v1` to `products-v2` ([Ch 7](#de-vector-pipelines)) |

Two topics belong to tracks next to this one. The [Observability and SRE track](#sre-story) covers dashboards, alerts and on-call for pipelines. The [LLMOps and AI Evaluation track](#llmops-story) covers how to test the chatbot's answers. Each chapter here gives you just enough to act, and links there for more.

## Master table of contents

This table lists every page in the track with one line about each.

| # | Page | One line |
|---|---|---|
| — | [The OmniRetail Data story and cross-link map](#de-story) | The starting situation, people, list of crises, platform before and after, and every link out of this track (you are here) |
| — | [Data orchestration and platform cheat sheet](#de-cheatsheet) | Every decision table on one page: ETL vs ELT, idempotency, ingestion, orchestrators, Spark killers, Delta, streaming, platforms, vectors, contracts, quality and FinOps |
| 1 | [Chapter 1 · ETL vs ELT, batch vs streaming and the medallion architecture](#de-elt-medallion) | Idempotent loads, the three layers, schema enforcement, SCD2 and the first metric definition |
| 2 | [Chapter 2 · Connecting operational databases safely: watermarks, CDC and integration runtimes](#de-oltp-ingestion) | Reading production without hurting it: watermarks, Change Tracking, CDC, logical replication and the gateway path |
| 3 | [Chapter 3 · Azure Data Factory deep dive and choosing an orchestrator](#de-adf-orchestration) | Metadata-driven ADF, triggers, backfills and alerts, the Fabric path, and ADF vs Lakeflow Jobs vs Airflow 3 vs Dagster |
| 4 | [Chapter 4 · Azure Databricks and Apache Spark internals](#de-spark-internals) | Catalyst, Tungsten, Photon, shuffles, AQE, skew, spill and small files, through the 45-minute task |
| 5 | [Chapter 5 · Delta Lake, Unity Catalog and streaming pipelines](#de-delta-streaming) | The transaction log, liquid clustering, keeping old data and time travel, Unity Catalog, Structured Streaming and Lakeflow pipelines |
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

You don't have to read everything in order. Find your role in the table and follow that path.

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
| **A data engineer** | This page → [1](#de-elt-medallion) → [2](#de-oltp-ingestion) → [4](#de-spark-internals) → [5](#de-delta-streaming) → [cheat sheet](#de-cheatsheet) → [3](#de-adf-orchestration) → [8](#de-quality-governance) | You write the loads, the merges and the Spark jobs. Start with idempotency and copying data, then the engine, then the table format. |
| **A platform architect** | This page → [1](#de-elt-medallion) → [3](#de-adf-orchestration) → [5](#de-delta-streaming) → [6](#de-warehouse-showdown) → [8](#de-quality-governance) → [cheat sheet](#de-cheatsheet) → [Tier 3](#de-interview-tier3) | You choose orchestrators, formats, catalogues and platforms. Each choice costs a lot to change later, so read the limits sections first. |
| **An analytics or BI lead** | [1](#de-elt-medallion) → [6](#de-warehouse-showdown) → [8](#de-quality-governance) → [5](#de-delta-streaming) | You own the numbers. Start with the gold layer and definitions, then the warehouse, then contracts and quality. |
| **An AI engineer** | [1](#de-elt-medallion) → [2](#de-oltp-ingestion) → [7](#de-vector-pipelines) → [5](#de-delta-streaming) | Your index is only as fresh as the pipeline that feeds it. Learn how changes are captured before you design how they are embedded. |
| **Preparing for an interview** | [Cheat sheet](#de-cheatsheet) → [Tier 1](#de-interview-tier1) → [Tier 2](#de-interview-tier2) → [Tier 3](#de-interview-tier3). Go into a chapter when an answer feels weak | Interviewers ask about pairs that people mix up: ETL vs ELT, watermark vs CDC, partitioning vs clustering, at-least-once vs exactly-once, Databricks vs Snowflake vs Fabric. |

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
| 8 | Tier 2 bank | Three minutes for each answer, limits first |
| 9 | Chapters 6, 7 and 8 | Cut a $60K/month bill; keep a vector index fresh; write a data contract for `gold.fact_sales` |
| 10 | Tier 3 bank | One full scenario: OmniRetail's seven-month programme, as if presenting to Vikram |

### What you need before you start

- **SQL you can write without looking things up**: joins, window functions, `GROUP BY`, `MERGE`.
- **Enough Python to read PySpark**: DataFrames, functions, and a decorator or two.
- **A basic idea of Azure**: subscriptions, storage accounts, managed identities. The Azure Infrastructure track covers the rest.
- **Optional but useful**: a free Databricks or Fabric trial workspace, so you can run the code in each chapter's step 5.

## The seven-month programme

Vikram asks for a plan on one page. This is it. Each chapter belongs to the month when OmniRetail had that problem. Some fixes, once started, keep running at the same time as others:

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

Between 2024 and 2026, half of the data platform products got new names. If you learned this field from older material, these are the most important changes. Every chapter uses the current names, and says "formerly" (the old name) once.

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

Two statuses that people often get wrong:

- **Azure Data Factory is not retired.** It is supported and documented. Microsoft recommends Fabric Data Factory for new work and provides ways to upgrade. Chapter 3 teaches ADF in detail because OmniRetail runs it today. It shows the Fabric route too.
- **Azure Synapse Analytics is not retired either.** But its Spark stays at version 3.5, while Fabric has moved to Spark 4.1. Microsoft calls Fabric its strategic (main future) platform and provides tools to help you move.

The full table, with every new name that this track uses, is in the [cheat sheet's current names section](#de-cheatsheet/h-current-names-old-name-to-new-name).

> **Watch out!** Versions and statuses in this track were checked in early December 2026. Data platforms release changes every month. Before you put a version number, a GA date (general release date) or a limit into a design document, check the current docs.

## Vocabulary

These are the main terms of the track in plain words. Each one points to the chapter that teaches it.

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
| **Photon** | Databricks' fast C++ engine, which handles rows in batches and runs the plans that Catalyst makes | [Ch 4](#de-spark-internals) |
| **Shuffle** | Moving rows between machines in the cluster by key, for joins and totals | [Ch 4](#de-spark-internals) |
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

This track will not just tell you that "data is the new oil". It will show you exactly which promises each engine makes, which it does not, and what your pipeline must do itself.

It also will not pretend that OmniRetail gets everything right the first time:

- Nisha's first fix for the 45-minute task is not her last.
- In month 4, a VACUUM looked like a good clean-up. It deleted files that an auditor needed.
- Not everyone agrees with the platform decision in month 5.
- Seema's chargeback model starts an argument before it ends one.

That is not failure. That is what real platform work looks like.

The goal is not to remember setting names. The goal is to look at any pipeline and ask four questions:

- What happens if it runs twice?
- What happens if the data arrives late or has changed shape?
- Who owns the result?
- What does it cost every time it runs?

Back to week 1. A crashed job, a Sunday counted twice and three definitions of revenue. Let's start by making a re-run safe.

**Next:** [Chapter 1 · ETL vs ELT, batch vs streaming and the medallion architecture](#de-elt-medallion)

## Check your knowledge

**1. Why did the retry double Sunday's sales?**

<details><summary>Show answer</summary>

The first run had already saved Sunday's rows before it failed on a later step. The retry used a plain `INSERT`, so it added them all again.

</details>

**2. Why was Tuesday's successful job worse than Monday's failure?**

<details><summary>Show answer</summary>

A supplier added a column, and the loader read columns by position. Ninety days of history changed, and no alert started.

</details>

**3. What must be true of the silver layer?**

<details><summary>Show answer</summary>

It merges on business keys in a way that is safe to repeat. The schema is enforced, and bad rows are kept aside, not dropped silently.

</details>

## Summary

- Data engineering moves data and prepares it for use.
- A job is idempotent when running it twice gives the same result as running it once.
- Bronze keeps data as received, silver cleans it, and gold shapes it for the business.
- Every number on the dashboard needs a written definition and a named owner.
- Every chapter follows five steps: failure, internals, limits, comparison and code.

## Next steps

- [Chapter 1: ETL vs ELT, batch vs streaming and the medallion architecture](#de-elt-medallion)
- [Data orchestration and platform cheat sheet](#de-cheatsheet)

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
