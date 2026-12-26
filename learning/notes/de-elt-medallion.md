---
title: Chapter 1 · ETL vs ELT, batch vs streaming and the medallion architecture
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: How OmniRetail Data went from a 6:00 AM cron crash, a retry that doubled a day of sales and a silent schema break to an idempotent ELT lakehouse, covering ETL vs ELT, batch, micro-batch and streaming triggers, the rules for bronze, silver and gold, Kimball star schemas, SCD types 1, 2 and 3 with worked rows, and the MERGE, replaceWhere, watermark and run-ID patterns that make retries safe.
---

Ask three people at OmniRetail how much the company sold last week. You get three different answers, and all three people are right. After this chapter, you can build a pipeline that gives one number, and gives the same number when it runs twice.

## Learning objectives

After reading this page, you'll be able to:

- Compare ETL and ELT, and explain why ELT became common.
- Choose between batch, micro-batch and streaming.
- Explain what bronze, silver and gold each promise.
- Choose a slowly changing dimension type.
- Make a load safe to run twice.

## In short

A data pipeline has one job. It turns what happened in the business into numbers that people can trust, on time, every time. Most pipelines fail at "every time". They work on a quiet Tuesday. They break when:

- a job is run again;
- a supplier renames a column;
- two teams give "revenue" two different meanings.

This chapter gives you the basics that the rest of the track uses:

1. **ETL vs ELT.** Old data warehouses changed the data *before* loading it, on a separate ETL server. Warehouse compute (processing power) was rare and expensive. Cloud platforms keep storage and compute apart. So you now **load raw data first and change it inside the platform** (ELT). Because of this, you can run history again, check every number and fix logic without asking the source system again.
2. **Batch, micro-batch and streaming** are not three designs. They are three ways to start the same work. In Spark Structured Streaming, the same code can run once a night (`availableNow`), every few minutes (`processingTime`) or all the time (real-time mode, GA on Databricks since 2026-03-19). Choose by how fresh the answer must be and what you can pay.
3. **The medallion architecture** moves data through three layers with strict rules:
   - **Bronze** keeps raw data. It is never changed; rows are only added. Extra columns say where and when each row came from.
   - **Silver** checks the schema (the shape of the data), removes copies and keeps history (SCD Type 2) for the things the business cares about.
   - **Gold** shapes data to answer questions: Kimball star schemas and totals, with one agreed definition of each measure.
4. **Idempotency** makes a retry safe and boring. Running a load twice must give the same result as running it once. You get it with:
   - `MERGE INTO` (update or insert) on keys that are always the same;
   - `replaceWhere` or partition overwrite (replace one slice);
   - watermark tables (a "last read" marker) that move forward only after a successful save;
   - a run ID (the number of the run) on every row.
5. **Exactly-once delivery** between systems is mostly a myth. What you can build is **effectively-once**: a message may arrive more than once, and writing it again does no harm. So copies arrive, but they are never saved twice.

Key facts to remember:

- **Apache Spark is at 4.3.0** (2026-10-30). **ANSI SQL mode (strict standard SQL) is on by default** since 4.0. So a bad type change now fails with an error instead of becoming an empty value (null).
- **Delta Lake is at 4.5.0** (2026-12-12). On Databricks, **liquid clustering** (a way to keep related rows together) replaces partitioning and ZORDER. `CLUSTER BY AUTO` chooses the keys. Predictive optimization (automatic table upkeep) is on by default for Unity Catalog managed tables.
- **Lakeflow Spark Declarative Pipelines** (formerly Delta Live Tables) is a way to build medallion layers on Databricks. You describe the result you want. It uses `from pyspark import pipelines as dp`.
- Databricks calls the medallion architecture "a recommended best practice but not a requirement". Microsoft Fabric calls it "the recommended design approach for Fabric".

> 🔗 **Deep dive:** the System Design track explains batch and streaming first in [Part C: batch versus stream processing](#sd-data-pipelines/h-part-c-batch-versus-stream-processing). [Exactly-once: the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version) covers delivery promises between services in detail. This chapter uses both ideas for reporting data.

## Words you need

| Word | Simple meaning |
|---|---|
| Pipeline | A set of automatic steps that move and change data |
| ETL / ELT | Change the data before loading it / load it first, then change it |
| Bronze, silver, gold | Three data layers: raw, clean, ready to use |
| Schema | The shape of the data: column names and types |
| Idempotent | Safe to repeat. Running it twice gives the same result as once. |
| MERGE | One command that updates a row if it exists, or adds it if not |
| Business key | The columns from the source that identify one row |
| Surrogate key | A number we create to identify one version of a row |
| Watermark | A marker that records how far you have read |
| Checkpoint | Saved progress, so a stream can continue after a crash |
| Grain | What one row of a table means |
| SCD (slowly changing dimension) | A rule for keeping or replacing old values |
| Backfill | Running old days again |


## The 6:00 AM pipeline failure

Four bad days, one after the other. Watch what the people do: everybody follows the rules, and it still gets worse.

### Week 1, Monday 06:00: the job that always finished

You start at **OmniRetail** on a Monday. OmniRetail sells through stores in the US and the UK, a website, a mobile app and a loyalty programme. It has just added an AI chatbot for customer service.

Its data team is **OmniRetail Data**. The team reports to **Vikram**, the Chief Data Officer. He hired you as principal data platform architect.

At 06:00 on your first morning, a SQL Server Agent job (a scheduled database job) called `NightlySalesRollup` fails. It has run every night for six years. It is the last step in a chain of jobs. **Rahul** built the chain when OmniRetail had one website and forty stores:

1. At 01:00 a cron job (timed script) on a Linux VM copies yesterday's orders from Azure SQL to CSV files.
2. Another cron job copies store sales files from an SFTP folder (a secure file server).
3. A SQL Agent job loads the CSV files into staging (temporary) tables on a reporting SQL Server. Then it runs a stored procedure (a program inside the database) of 2,400 lines. This cleans, joins and totals the data into `rpt.DailySales`.
4. At 07:00 the executive dashboard reads from `rpt.DailySales`. Its owner is **Anita**, Head of BI and analytics.

At 06:03 your phone rings before you have found the coffee machine. It is Anita: "Welcome to OmniRetail. The dashboard has no Sunday. The board meets at nine. And the only person who understands the job is on a train." The person on the train is Rahul. The job is six years old.

This morning, step 3 used all the tempdb space (the database's scratch space) at 05:52 and failed at 06:00. Sunday was the first day of a promotion. There were more orders than the procedure had ever seen.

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
    09.00 : Vikram asks you for a plan by Friday
```

*Every failure this week had the same cause: a pipeline that was not safe to run again and did not keep the raw data.*

### 06:40: the retry that doubled Sunday

The night operator follows the runbook (written instructions): "If NightlySalesRollup fails, rerun from step 1." The rerun takes 75 minutes. At 07:55 Anita's dashboard finally loads. Sunday shows **$8.2M** in sales. The real figure is **$4.1M**. Finance confirms it by lunch.

This is the most common data bug in the world. The stored procedure started with an `INSERT INTO rpt.DailySales SELECT ...` from staging. The first run had saved all of Sunday's rows.

Then it failed on the next step, the online-channel summary. The rerun inserted *everything* again. Nothing in the table could tell the first run's rows from the second run's rows.

By 08:30, pictures of the dashboard are in two Slack channels and in one email to the CEO, with the words "best day ever?".

### Tuesday: the history that changed overnight

On Tuesday the job succeeds. That is worse.

A supplier sends marketplace sales as a CSV file. Overnight, the supplier added a column called `loyalty_points` between `discount_amount` and `tax_amount`. Rahul's loader matches columns by **position**, not by name, because the first files had no header row. So `loyalty_points` went into the `discount` column, and `discount_amount` went into `tax`.

The loader also had a "self-healing" step, added after a bad week in 2022. Every night it deletes the last 90 days of marketplace data. Then it loads it again from the files on the SFTP server, "in case anything was corrected".

The supplier had sent all 90 days again in the new layout. So by 06:00 on Tuesday, **ninety days of history** had changed without any sign. Nobody noticed until a category manager asked why marketplace tax was now four times higher.

There was no copy of the original files. The SFTP server keeps them for only seven days.

### Wednesday: three numbers called revenue

On Wednesday, the report pack for the board goes out. It has three revenue numbers for the same week, from three teams:

| Team | "Revenue" for the week | What they actually counted |
|---|---|---|
| Finance | $26.4M | Net of returns, discounts and tax, by posting date |
| BI dashboard | $28.9M | Gross order value, by order date, including cancelled orders |
| E-commerce | $27.7M | Net of discounts, by dispatch date, online only plus click-and-collect |

*These figures are illustrative. All three are correct for their own definition. None of them says which definition it uses.*

Vikram's question to you on Thursday is short: "Why can't we get one number, on time, that is still right if we run it twice?"

### Why Rahul's scripts worked for six years

It would be easy to blame Rahul. Do not do it, and do not let anyone else do it. His scripts ran every night for six years while the company grew ten times bigger. Each "strange" choice was a sensible fix for a real problem at that time:

- **Matching CSV columns by position** was the only way when the first supplier sent files without headers.
- **Delete and reload 90 days** made sense when suppliers corrected old data without telling anyone.
- **Rerun from step 1** was safe when the whole procedure was one transaction (all or nothing). It stopped being safe when someone split it into two, to stop the log growing too big.
- **Everything in one stored procedure** was quick to change when only Rahul changed it.

"The log was full every weekend," says Rahul. "So we split the transaction, and the log was fine."

"And who wrote down that a rerun wasn't safe any more?" you ask.

"Nobody asked." That's the honest answer, and it's the same in most companies.

Nothing in the design made a pipeline safe to run again. Nothing kept the raw input, or checked the shape of new data. That is what you will fix.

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

On Friday you write five rules on the whiteboard in the data team's room. You will spend the next seven chapters making them true. For each rule, somebody in the room can name the day of this week when it was missing.

1. **Keep everything you receive, exactly as you received it.** Storage is cheap. Asking a supplier to send it again may be impossible.
2. **Every load must be safe to run twice.** If it is not, it is not finished.
3. **Check the shape of data when it arrives.** A new column is a decision, not a surprise.
4. **One definition for each measure, written down, with an owner.**
5. **Change data inside the platform, not on the way in.** Then you can run history again with new logic.

Then you draw the target design. You keep it simple on purpose:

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

*Save raw data, change it inside, serve from gold. Every arrow on the right is idempotent, or it is not released.*

## Under the hood

First the order of the work, then the three layers, then the part that saves your nights: the safe retry.

> [!IMPORTANT]
> A load is idempotent when running it twice gives the same result as once. Every load on this platform needs that.

### From ETL appliances to cloud ELT

**In plain English:** ETL cleans and reshapes data *before* it reaches the warehouse, and throws the original away. ELT saves the original first and cleans it inside the platform later. ELT became possible because storage became cheap and you can now rent compute by the hour.

**An everyday example:** think of a restaurant in 1999. The kitchen is very small and expensive. So another company across town washes, peels and cuts the vegetables.

They arrive ready to cook. If that company cuts the carrots wrong, you cannot undo it. And you never see the carrots as they arrived. That is **ETL**: extract, transform (change), *then* load.

For about twenty years, company data worked this way, for good reasons:

- **Warehouse compute was the rarest and most expensive thing.** Data warehouse appliances put storage and compute in one expensive box. Examples are Teradata, Netezza, Exadata and SQL Server Parallel Data Warehouse. The box was sized for the busiest time. Every bit of processing used to clean data could not be used to answer questions.
- **So the changes moved to a separate ETL server.** SSIS, Informatica PowerCenter and IBM DataStage ran on their own machines. They read from the sources, changed rows in memory and wrote only finished, clean data into the warehouse.
- **Raw data was thrown away** after that. Storing it in the appliance cost as much as storing finished data, and nobody had money for both.
- **The schema was fixed when writing.** A table with exact column types had to exist before any row could be saved.

Three things changed in the cloud:

1. **Storage and compute were separated.** Object storage (cheap file storage: Azure Data Lake Storage Gen2, OneLake, S3) costs very little per terabyte. It does not depend on the engines that read it. So keeping every raw file for years was no longer a money problem.
2. **Compute can grow and shrink.** Spark clusters, Databricks SQL warehouses, Snowflake virtual warehouses and Fabric capacity can grow for an hour and then go down to zero. The data changes can run *inside* the platform, on compute sized for the job.
3. **Open table formats** (Delta Lake, Apache Iceberg) add transactions, schema checks and time travel (reading old versions) to plain Parquet files. So the data lake became reliable enough to be the warehouse.

So the order changed to **ELT**: extract, **load raw**, then transform inside the platform with SQL or Spark. The kitchen is now big and rented by the hour. So the carrots arrive straight from the farm.

You keep a sample of every delivery. If you change the recipe, you can cut the whole season's carrots again.

"So we keep every carrot?" asks Rekha, who looks after privacy. "Also the ones with an email address on them?"

Here the kitchen stops helping. Carrots go bad. Raw data does not, but it brings a risk. If you keep every raw file, you also keep every raw email address and card token in it. That is a governance (data rules) cost, covered next.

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

*In ETL, the raw data exists only while it is being changed. In ELT, it stays in the lake as long as you choose.*

ELT also has costs:

- You now store raw personal data. Governance must handle it. See Chapter 8 ([de-quality-governance](#de-quality-governance)), and for the reason, [Classification and lineage: labels and the family tree](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree).
- The data logic moves from a drag-and-drop tool into SQL and Python. So you need software engineering habits: version control, tests and code review.
- "Load everything" can become "load everything and understand nothing" if nobody owns the layers.

> **Aha!** The real gift of ELT is not speed. It is **replay** (running history again). When Tuesday's supplier file damaged 90 days of history, the ELT fix is simple. Keep the raw files in bronze, correct the column matching, and run silver and gold again for 90 days. In Rahul's world the raw files were gone, so the history was gone.

Sometimes you still change data on the way in. This is called "light ETL" or "EtLT". Examples are:

- hiding a national insurance number before it ever reaches the lake;
- unpacking a file format from a mainframe (large old computer);
- filtering a huge flow of IoT (sensor) data down to what you need.

The rule is: change data on the way in only when keeping the raw form is against the law, impossible or useless.

**A worked example: Tuesday's supplier file, two ways.**

In Rahul's ETL world, the column bug wrote over 90 days of marketplace history. The SFTP server had kept only 7 days of files. At best, you ask the supplier again for 83 days of files, and hope they match what was sent before.

In the ELT world that you built by week 4, every file the supplier ever sent is in bronze, with its `_source_file` and `_ingested_at`. The fix is:

1. Change the silver logic to read columns by name.
2. Run silver again for the 90 affected days.
3. Run gold again with `replaceWhere` for each day.

It takes a few hours of compute and no phone call to the supplier. You also get an audit trail (record) that shows exactly which files gave which numbers.

> **Boundary check:** ELT lets you replay only what you really kept. If bronze holds yesterday's *snapshot* (full copy at one moment) of a table, not its changes, you can replay the snapshots. You cannot replay what happened between them. Replay also needs the old *code*. Keep versions of your data logic, or "run it with the old logic" becomes guessing.

**Special cases:**

- **Sources you are not allowed to copy raw.** Some contracts or laws do not let you store certain fields at all. That is the EtLT case. Replace the value with a token (a safe code), or drop it while moving. Record in the bronze metadata exactly what was removed.
- **Replay has a cost at large size.** Rebuilding seven years of silver from bronze can take days of compute. Keep silver snapshots or deep clones (full copies) at sensible points. Then a replay starts from last quarter, not from year one.

### Batch, micro-batch and streaming: three ways to pull the trigger

**In plain English:** batch, micro-batch and streaming are different only in *when* the same processing starts: once a night, every few minutes, or all the time. The work for each record is the same. What changes is how fresh the data is and how long you pay for compute.

**An everyday example:** think of a post office. **Batch** is one delivery a day: everything since yesterday, in one van. **Micro-batch** is a van every five minutes.

**Streaming** is a rider who leaves as soon as each letter arrives. All three take the same letters to the same address. What changes is how fresh each letter is, and how many vans you pay for.

But a post van does not need to know what it delivered yesterday. A Spark query does. That is what its checkpoint is for. It is also why you can change triggers later without losing or repeating data.

The key point for a data engineer: in Spark Structured Streaming, **these are the same program with a different trigger**. The query reads from a source. A checkpoint remembers what it has processed. Then it writes to a target (called a sink). The trigger decides *when* it wakes up:

| Trigger | What it does | Usual delay | When you pay for compute |
|---|---|---|---|
| `availableNow=True` | Processes everything new since the last checkpoint, in as many small batches as needed, then **stops** | As long as your schedule (hourly, nightly) | Only while running |
| `processingTime="5 minutes"` | Runs a micro-batch every 5 minutes, forever | Minutes | All the time |
| Default (no trigger) | Starts the next micro-batch as soon as the last one finishes | Seconds | All the time |
| Real-time mode, `realTime="5 minutes"` on Databricks | Processes records continuously; the interval is a **checkpoint** interval, not a latency target | Docs claim as low as about 5 ms | All the time |

*`Trigger.Once` is deprecated (old, do not use) on Databricks Runtime 11.3 LTS and later; use `availableNow`. Real-time mode went GA on Databricks on 2026-03-19 (DBR 16.4+). Open-source Spark has it too (stateless since 4.1.0, stateful since 4.3.0).*

This is why "batch or streaming?" is the wrong first question. Ask these instead:

1. **How old can the answer be?** The 7:00 AM dashboard needs yesterday's data by 6:30. Fraud scoring needs the last second. Restocking stores needs the last 15 minutes.
2. **What does fresh data cost?** A cluster that is always on costs money every hour of every day. A nightly `availableNow` run costs money for 20 minutes.
3. **Do you need event-time logic** (rules based on when things happened)? Late events, time windows and removing copies over time need watermarks and state (saved memory). Chapter 5 ([de-delta-streaming](#de-delta-streaming)) covers these.

```mermaid
quadrantChart
  title Freshness against running cost
  x-axis Low running cost --> High running cost
  y-axis Hours old --> Sub-second
  quadrant-1 Pay only when the business really needs it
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

*Bottom right is where many "streaming" projects end up without anyone noticing: compute always on, for a report that people read once a day.*

**A worked example: three users of one bronze table.** The orders bronze table feeds three things at OmniRetail:

| Use | How fresh | How it runs | Compute hours a day (illustrative) |
|---|---|---|---|
| The 07:00 dashboard | Yesterday, by 06:30 | An `availableNow` run at 01:00, about 25 minutes a day | 0.4 |
| Restocking stores | The last 15 minutes | `processingTime="5 minutes"` on a small cluster, 24 hours a day | 24 |
| Low-stock sign on the website | Seconds | Real-time mode, on its own pipeline | 24 |

It is the same source, the same code pattern with checkpoints, and three triggers. The first one gives most of the value.

> **Boundary check:** "same code, different trigger" is true for stateless queries (no memory between batches) and simple time-window queries. A query that keeps state (removing copies, windows) behaves differently with a nightly trigger. State only moves forward when the job runs. So a watermark that suits a 5-minute stream can keep a nightly job's windows open for a day. Test the query with the trigger that you will really use.

**Special cases:**

- **`availableNow` after a long stop** processes all the waiting data before it stops, in several small batches. A job that usually runs 25 minutes can run for hours after a week of waiting data. Set a time limit and an alert on run time.
- **Fabric mirroring is not a Spark trigger.** It copies a source database into OneLake all the time. But the changes built on top still need their own schedule. "Almost real time in bronze" does not mean almost real time in gold.

> **Mini-challenge:** Seema asks why the restocking stream costs so much more than the dashboard job, when both process the same rows. Answer in one sentence. Which one change would reduce the cost most?
>
> <details><summary>Answer</summary>
>
> The stream pays for a cluster 24 hours a day, but the nightly job pays for about 25 minutes, even with the same rows. If restocking can wait 15 minutes, schedule an `availableNow` run every 15 minutes on job compute, or use a serverless job. Then compute runs only when there is work.
>
> </details>

> **Interview tip:** when an interviewer asks "batch or streaming?", answer with the trigger. "I would write it as a Structured Streaming query over Auto Loader with a checkpoint. I would start it with `availableNow` on a schedule. If the business later needs data 5 minutes old, I change the trigger, not the code." This shows that processing only new data and getting it fast are two separate decisions.

Something about **exactly-once** before we go on. Auto Loader records in its checkpoint the files it has seen. Delta's transaction log records which batches were saved.

So **file to Delta with Structured Streaming is exactly-once** when the checkpoint is not damaged. That promise covers *that query* only. It does not cover a cron job that copies the same file into the landing folder twice with two names.

It does not cover a later job that inserts without a key. We return to this in [Exactly-once vs effectively-once](#de-elt-medallion/h-exactly-once-vs-effectively-once) below.

### The medallion architecture: three rooms in a restaurant kitchen

**In plain English:** the medallion architecture is three layers, and each makes a different promise:

- Bronze: "this is exactly what we received".
- Silver: "this is clean and correct".
- Gold: "this answers a business question in the agreed way".

Each layer is built only from the one before it.

**An everyday example:** a good restaurant kitchen has three areas:

- **Receiving**, where deliveries arrive. Every box is recorded with the supplier, the time and the delivery note. Nothing is cooked there.
- **Prep**, where food is washed, cut, checked and put into standard boxes.
- **The pass**, where dishes are put together from prepared food, exactly as the menu says.

The **medallion architecture** is that kitchen for data:

| Layer | Kitchen | Purpose | Who reads it |
|---|---|---|---|
| **Bronze** | Receiving | Raw data exactly as received, plus where and when it came from | Data engineers, auditors, replay jobs |
| **Silver** | Prep | Clean, correct types, no copies, matching formats, with history | Data engineers, data scientists, analysts building new things |
| **Gold** | The pass | Tables shaped for the business: star schemas, totals, measures | Dashboards, finance, ML inputs, AI search |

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

*Data moves only from left to right. Gold never reads bronze, and nothing writes back into bronze.*

It is a shared habit, not a product:

- Databricks describes it as "a recommended best practice but not a requirement".
- Fabric calls it "the recommended design approach for Fabric". It suggests a lakehouse for each layer, or lakehouses for bronze and silver with a warehouse for gold. Ideally each is in its own workspace.
- Snowflake teams often use the same idea with names like `RAW`, `STAGING` and `MARTS`. dbt projects use folders named `staging`, `intermediate` and `marts`.

The **rules** matter more than the names. A medallion architecture without rules is just three folders.

The kitchen example has a limit. A kitchen throws away peels. Bronze keeps everything, including the rows that silver rejects, because rejected rows are proof too.

**A worked example: the path of one order line.** Order `O-88213`, line 2, is a coffee machine sold at store 112 on Sunday.

1. 01:04: it arrives in `bronze.orders_raw` as JSON, with `_source_file`, `_run_id` and a hash (a fingerprint).
2. At 01:04 it arrives *again*, because the copy job retried. Bronze keeps both rows.
3. 01:30: silver sets the types. It finds two rows with the same business key and the same hash, and keeps one. It joins the customer's SCD2 row that was valid on Sunday.
4. 02:00: gold writes it into `fact_sales`, with `net_amount` calculated by finance's definition, inside the `replaceWhere` slice for Sunday.

If anyone asks "why is this sale in the dashboard?", one query takes you back to the exact file.

> **Boundary check:** three layers do not make data correct. Rules do. A silver layer that does not check types or remove copies is only a second copy of bronze, and you pay for it twice. A layer is also a promise to its readers. If analysts read bronze directly because silver is late, the promise is broken and nobody notices.

**Special cases:**

- **Data that arrives already clean.** A mirrored (auto-copied) table from Azure SQL may already have types and unique rows. Then silver can be a view, or you can skip it for that table, if the promises still hold.
- **More than three layers.** Many teams add a "platinum" or "serving" layer for AI search or data exports. That is fine if each layer has a written rule. It is a warning sign if they add it because nobody trusted gold.

At OmniRetail, you set the names for the rest of the track:

- ADLS Gen2 account `stomnilakeprod`, with containers `bronze`, `silver` and `gold`.
- Unity Catalog catalog `omni`, with schemas `bronze`, `silver` and `gold`.
- The main fact table is `gold.fact_sales`, and the customer dimension is `silver.dim_customer`, kept as SCD Type 2.

### Bronze: the evidence locker

**In plain English:** bronze is the untouched copy of everything that arrived, with labels that say where and when it came from. With it you can replay history and answer "what did we really receive?"

**An everyday example:** a police evidence room. Each item is bagged as it was found. A label says who brought it in and when.

It is never changed; detectives work on copies. But the police may keep an item as long as the case needs it. Bronze must delete personal data when the law requires it. So "never changed" has one controlled exception.

Bronze has one job: **prove what you received**. An auditor, a government regulator or an angry supplier may ask "what did you get on the night of the 14th?". Bronze gives the exact answer.

The rules for bronze:

1. **Only add rows, never change them.** Never update or delete a bronze row in normal processing. A correction from a source arrives as a *new* row. Legal deletion is the one exception, for example a GDPR request to erase personal data. It is a controlled process, not a pipeline step. See Chapter 8.
2. **Store data as received.** Keep the source's column names and values. If the source sends JSON, keep the JSON. A `VARIANT` column (holds any JSON shape) is ideal: Spark 4.1 made VARIANT GA with shredding. If the source sends CSV, keep every column as text, or keep the whole line. Then a new column cannot move anything.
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

4. **Accept any shape, and save the extra fields.** Bronze takes whatever arrives. Auto Loader's **rescued data column** keeps fields that do not match the expected schema. So Tuesday's `loyalty_points` column would have been kept, shown and reported with an alert. It would not have moved into `discount`.
5. **Keep it for a long time.** Keep bronze as long as you might need to replay. At OmniRetail that is seven years for sales (a finance rule). Old files go to cheaper "cold" storage.
6. **Limit access.** Bronze holds raw personal data. Only a few people need to read it.

**A worked example: Tuesday again, with bronze.** Assume the file has a header row. After week 1, OmniRetail made this a condition for new suppliers. The supplier's new file arrives with this header: `…, discount_amount, loyalty_points, tax_amount, …`.

Auto Loader reads every column as text, with the expected schema from earlier files. So `discount_amount` and `tax_amount` go into their own columns by name. `loyalty_points` goes into `_rescued_data` as `{"loyalty_points": "120"}`.

An alert starts on the first `_rescued_data` that is not empty. Nothing moves and nothing is written over. On Wednesday, Rahul decides whether silver should include the new column.

> **Boundary check:** bronze protects you from *losing* data, not from *reading it wrong*. A CSV without headers still matches by position. If a supplier swaps two columns of the same type, no schema check will notice. For those files, agree on a header or a contract with the supplier, and check value ranges in silver.

**Special cases:**

- **Files sent again.** If a supplier sends 90 days again, bronze gets 90 days of copy rows. That is correct, because it is what you received. Silver removes them using the business key. Do not "clean" bronze.
- **Very large files.** Most readers cannot split a single 2 GB JSON file, so one slow task reads all of it. Ask for line-delimited JSON (one record per line). Or split it in a landing step, and record that you did.

> **Watch out!** "Never changed" means that the *pipeline* never rewrites bronze. You can still run `OPTIMIZE` on it. Compaction (joining small files) rewrites files without changing rows, and the Delta log records it. You must not `VACUUM` bronze with a short retention while auditors expect time travel. Chapter 5 tells that story.

### Silver: one clean version of each thing

**In plain English:** silver turns raw rows into one clean version of each business thing, with correct types and no copies. It keeps history where history matters. Everyone else builds on this layer.

**An everyday example:** a hospital's patient record, made from doctor's letters, lab results and ward notes. Each patient appears once, with one date format and a history of changes, however many forms arrived.

But a records clerk can phone the ward to check an unclear entry. Silver cannot ask. It sets the row aside and lets a person decide.

Silver is where data becomes trustworthy. Each silver table is about **one business thing** (an order, an order line, a customer, a product, a store). It has a stated level of detail, clean types and no copies.

The rules for silver:

1. **Check the schema strictly.** Every column has a declared type. A row whose `order_total` is not a number does not get in. ANSI mode is on by default in Spark 4, so `CAST('12,50' AS DECIMAL(12,2))` now **fails** instead of returning null. That is what you want in silver. Use `try_cast` on purpose when you mean "null if invalid". Send failures to a quarantine (set-aside) table.
2. **Set aside, do not drop.** Bad rows go to a quarantine table with the reason and the run ID. Dropping rows without telling anyone is how revenue goes missing.
3. **Remove copies with a fixed key.** Each silver table has a **business key**, for example `order_id, line_number` from the source system. If the same row arrives twice, it is saved once. When several versions of a row arrive, keep the latest one. Decide "latest" with a **fixed ordering column**, such as the source's modified time or a CDC sequence number. Never use arrival order.
4. **Make formats match.** Use the same names and types for all sources. `store_id` is always a whole number. Currency is always an ISO 4217 code. Times are always in UTC, with the original time zone kept in a separate column.
5. **Keep history where it matters.** Some things change, and the history changes reports: customer segment, store region, product category. These become **SCD Type 2** dimensions (lookup tables with history). `silver.dim_customer` is OmniRetail's first.
6. **No business totals.** Silver does not add anything up. It is the clean, detailed truth that many gold tables are built from.

**A worked example: two versions of one line.** Order line `O-88213|2` arrives twice in one batch. First: `quantity = 1, modified_at = 09:14:02`. Second, after the customer edits the order: `quantity = 2, modified_at = 09:14:40`.

Silver keeps the row with the later `modified_at`, whichever arrived first. It MERGEs it only if it is newer than what silver already has. Arrival order, retries and replays cannot change the answer: quantity 2.

> **Boundary check:** "latest by source time" assumes that the source clock is correct and detailed enough. Two updates in the same millisecond need a better ordering column, such as a CDC sequence number. So does a source that does not update `modified_at` on every change ([Chapter 2](#de-oltp-ingestion)).

**Special cases:**

- **A quarantine that nobody reads** is just another way to drop rows. Give every quarantine table a row count and an owner, and set an alert when it grows.
- **Deletes.** A row deleted at the source does not "arrive" in a feed of changes. Silver needs CDC delete events, or a full comparison from time to time. If not, deleted orders stay in every report.

### Gold: shaped for the question

**In plain English:** gold holds the tables that people really query. They are shaped around people's questions and use the one agreed definition of each measure. Gold is always rebuilt from silver and never edited by hand.

**An everyday example:** a menu. Every dish has one written recipe, and the kitchen makes it the same way every time. Nobody invents a new house curry for table six.

A menu may offer two versions of a dish. Gold should not offer two "revenues". If finance and e-commerce need different measures, give them different names.

Gold is built for people and programs that ask questions. Its rules:

1. **Shape it for the readers.** Usually this is a **Kimball star schema**. Fact tables (things that happened) have a stated level of detail. They are joined to dimension tables (lookup details). Sometimes it is one wide, flat table for ML inputs or AI search.
2. **One definition for each measure.** "Net revenue" is defined once, in code, with an owner. At OmniRetail, finance's definition wins, and Anita's dashboard changes to match it. (Chapter 6 adds a semantic layer, a shared place for definitions, so every tool uses the same one.)
3. **Totals are calculated, never edited.** `agg_daily_sales` is rebuilt from `fact_sales`. Nobody types a correction into a gold table.
4. **Can be rebuilt.** You can drop any gold table and rebuild it from silver. If you cannot, it holds data that should be in silver.
5. **Speed matters.** Gold tables are clustered on the columns people filter by (liquid clustering, Chapter 5). Big totals are materialised (saved in advance).

| Rule | Bronze | Silver | Gold |
|---|---|---|---|
| Mutability | Append-only | Upserts and SCD2 history | Rebuilt or overwritten by slice |
| Schema | As received, with rescue | Enforced, typed | Modelled for consumption |
| Duplicates | Kept (they're evidence) | Removed by business key | Not possible by design |
| Keys | Source fields plus metadata | Business key plus surrogate key for dimensions | Surrogate keys, star schema |
| Retention | Longest (years) | Long | As needed; rebuildable |
| Typical readers | Engineers, auditors | Engineers, scientists | Everyone |
| Who may write | Ingestion only | Silver jobs only | Gold jobs only |

*Each layer has one writer. When two jobs write the same silver table, bugs from writing at the same time begin (Chapter 5).*

**A worked example: Wednesday's three revenues, solved.**

- Finance's $26.4M becomes `net_amount` in `fact_sales`. Anita owns it.
- The BI dashboard's $28.9M was gross order value, including cancelled orders. It becomes `gross_amount`, with a clear name. A written flag filters out cancellations.
- E-commerce's $27.7M, by dispatch date and online only, becomes a separate measure on a fact table by dispatch date.

Three numbers can still exist. They just cannot all be called "revenue". (The figures are the illustrative ones from this page.)

> **Boundary check:** "can be rebuilt from silver" is no longer true when gold holds anything that silver does not. Examples are a manual correction, a target typed in by finance, or a forecast. Put these inputs in their own silver tables with an owner, so a rebuild includes them.

**Special cases:**

- **Changed history.** When finance changes a definition, every past day in gold changes. Tell people, rebuild with `replaceWhere` for each day, and keep the old figures in a dated snapshot for anyone who used them.
- **Gold read by AI.** A search index built on gold has the same freshness and definitions as gold. If gold is rebuilt, the index must be rebuilt too ([Chapter 7](#de-vector-pipelines)).

### Choosing the grain of a summary table

The **grain** of a table says what one row stands for. In a summary table, such as `agg_daily_sales`, it is often one store on one day. The grain decides which questions the table can answer.

A summary can add rows up, but it can't split them. Suppose OmniRetail keeps one row per store per month. Somebody then asks for sales during an 11-day promotion. The monthly table can't answer, and the dashboard goes back to millions of raw rows.

**Store the smallest period that people ask for.** Days can be added into any range. If long ranges are slow, add a monthly table as well. Read whole months from it, and take only the ragged days at both ends from the daily table. Check that the two tables agree, because they must come from the same rule.

Sums and counts add up well. Distinct customers and percentages don't: a shopper who came on two days would count twice. Keep the parts (such as the top and bottom of a ratio) and divide at query time.

**Fix what "a day" means.** Pick the time zone when you write the row, for example the store's local time, and write that down. For ranges, use a start that is included and an end that isn't:

```sql
SELECT store_id, SUM(net_amount)
FROM gold.agg_daily_sales
WHERE sales_date >= DATE '2026-11-20'
  AND sales_date <  DATE '2026-12-01'   -- first day not wanted
GROUP BY store_id;
```

This form stays right when the column later holds a time as well as a date.

**How to see that it works.** Pick a few odd ranges, including one that crosses a month end. Compare the summary's answer with the same sum from the detail table. They should match exactly.

### Kimball in one page: facts, dimensions and grain

**In plain English:** a star schema splits data into two kinds:

- *facts*: things that happened, with numbers;
- *dimensions*: the who, what, where and when that describe them.

The grain says exactly what one fact row means. If the grain is wrong, every total is wrong. For example, an order has one delivery fee and three lines. Copy the fee onto each line, and you've counted it three times.

**An everyday example:** a shop receipt. Each line is a fact: one product, a quantity, a price. The top part (store, date, cashier, loyalty card) gives the details: these are the dimensions.

On paper, the store's address stays on the receipt for ever. A star schema stores the details once, and links every line to them by a key. So a store's region can change without printing old receipts again. SCD Type 2 handles this.

Ralph Kimball's dimensional modelling (this way of designing tables) is older than the tools it was first used with, and still works. It matches how people ask questions: "how much (a measure) of what, where, when and for whom (the details)?"

- A **fact table** holds measurements of a business activity: quantity sold, net amount, discount. Each row is one event at a stated **grain**.
- A **dimension table** holds the details: who the customer was, which product, which store, which date. Dimensions are wide and repeat values on purpose (denormalised). So a business user can filter by "store region" without joining five tables.
- The **grain** is the most important decision in the design. It is one sentence: "one row per order line, per dispatch". Decide it first, write it in the table comment, and never mix grains in one fact table.

Kimball names four main kinds of fact table:

| Kind | One row is | Example |
|---|---|---|
| **Transaction** | One event | An order line |
| **Periodic snapshot** | One time period | Stock on hand each night |
| **Accumulating snapshot** | One process, updated as it moves through its stages | An order from placed to delivered |
| **Factless** | An event with no number | A promotion running in a store |

There are also aggregate facts, which total up other facts.

OmniRetail's first gold star schema looks like this:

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

*`gold.fact_sales`, grain: one row per order line. `net_amount` is finance's definition of revenue, calculated once in the gold job.*

Every fact row has two keys, and they do different jobs:

- **`order_id, line_number`** is the **business key** from the source. You `MERGE` on it, so a rerun updates the same row instead of adding a new one.
- **`customer_sk`** is a **surrogate key** (a number that we create). It points to the exact *version* of the customer that was true when the sale happened. This is what makes SCD Type 2 work.

**A worked example: the mixed-grain mistake.** Someone suggests adding a `delivery_charge` column to `fact_sales`. Delivery is charged for each *order*, not for each *line*. Take an order with three lines and a delivery charge of 5.00 (illustrative).

Each line would show 5.00, and "total delivery revenue" would be 15.00. Either split the charge across the lines by a written rule, or put it in a separate fact table with one row per order.

The grain sentence, "one row per order line", helps you see the mistake before release.

> **Boundary check:** star schemas are built for questions you can expect: totals by date, store, product and customer. For open exploring across many processes, or for ML inputs, a wide flat table or the silver layer may be better. Stars also need *conformed* dimensions (the same lookup tables agreed by all teams). Without that agreement you get one star for each team, and Wednesday happens again.

**Special cases:**

- **Dimensions that arrive late.** A sale can arrive before its new customer does. Point it to an "unknown" row (`-1`, as production example 6 does). Fix the key when the customer arrives. If not, the sale disappears from inner joins without any sign.
- **Many-to-many.** A sale in two promotions at once breaks the rule of one key per dimension. Use a bridge table (a linking table) with weights (shares), or the promotion totals count the sale twice.

> **Mini-challenge:** An analyst adds up `quantity` from `fact_sales`, joined to a promotions table. That table has one row per *store per day per active promotion*. Store 112 ran two promotions on Sunday. What happens to store 112's units, and how do you fix it?
>
> <details><summary>Answer</summary>
>
> Every Sunday sale at store 112 matches two promotion rows, so the units are doubled. The promotions table has a different grain from the fact table. You have two choices. Model promotions as a factless fact and query it separately. Or add a promotion key to each sale line, at the line's grain (or through a weighted bridge). Never join a daily list to line-level facts.
>
> </details>

### Slowly changing dimensions: types 1, 2 and 3 with real rows

**In plain English:** when a detail about a customer or product changes, you must decide whether old reports show the old value or the new one. The SCD types are the names for these choices.

**An everyday example:** a passport.

- Type 1 is like fixing a spelling mistake in a name. The old spelling was never true, so you simply replace it.
- Type 2 is like getting a new passport after changing your name. The old one is cancelled but kept, and old visas still point to it.
- Type 3 is like the "previous name" box on a form.

A passport office has one rule for everyone. You decide for each *column*, so one dimension usually mixes types.

Customers move, products change category, stores move to another region. A **slowly changing dimension (SCD)** is a rule for what happens to history when such a detail changes. Kimball numbers them from 0 to 7. Three of them cover almost every real case.

Take one loyalty customer, `C-10482`. She has been a **Silver** tier member at store 112 since 2024. On 2026-03-02 she is upgraded to **Gold**. On the same day she changes her email address. She bought things in February as a Silver member.

**Type 1, overwrite.** Replace the old value. Keep no history.

| customer_id | email | loyalty_tier |
|---|---|---|
| C-10482 | `new@example.com` | Gold |

Use it for corrections and for details whose history nobody reports on, such as email. The problem: a report of "February sales by tier" run after March 2 shows February's sales under **Gold**. That never happened.

**Type 2, add a new row.** Close the old row and add a new one with a new surrogate key. Every fact row still points to the version that was true when the sale happened.

| customer_sk | customer_id | loyalty_tier | home_store | valid_from | valid_to | is_current |
|---|---|---|---|---|---|---|
| 501 | C-10482 | Silver | 112 | 2024-05-10 00:00 | 2026-03-02 09:14 | false |
| 877 | C-10482 | Gold | 112 | 2026-03-02 09:14 | 9999-12-31 00:00 | true |

February's sales in `fact_sales` have `customer_sk = 501`, so they stay Silver for ever. March's sales have `877`. "Sales by tier at the time of sale" is now a simple join. "Sales by *current* tier" joins through `customer_id` to the row where `is_current = true`.

**Type 3, add a column for the previous value.** Keep one step of history, next to the current value.

| customer_id | loyalty_tier | previous_loyalty_tier | tier_changed_at |
|---|---|---|---|
| C-10482 | Gold | Silver | 2026-03-02 09:14 |

Use it when the business wants "before and after" for one recent change. An example is a change to store regions, where reports must show both old and new regions for a year. If she has changed twice since last July, it cannot answer "what was her tier last July?".

At OmniRetail, `silver.dim_customer` mixes the types, which is normal:

- **email and phone are Type 1** (overwrite; they are hidden anyway);
- **loyalty tier and home store are Type 2**.

A change to only Type 1 columns updates the current row. A change to any Type 2 column closes the row and opens a new one.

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

*The "no-op" (do nothing) branch makes SCD2 idempotent: if you replay the same change, there is nothing to do.*

> **Watch out!** Many blogs describe **SCD Type 4** as "a separate history table". Kimball's Type 4 is something else: a **mini-dimension**. Details that change often (such as a customer's age group or credit group) move into their own small dimension with its own key. The fact row holds both keys. In an interview about Type 4, saying "mini-dimension" will show that you know this well.

Three details decide whether SCD2 works well in production:

1. **Use the source's change time, not the load time, for `valid_from`.** If a load is late, history must still match when things happened. When the source has no reliable change time, use the CDC commit time (Chapter 2, [de-oltp-ingestion](#de-oltp-ingestion)).
2. **Compare a hash (fingerprint) of the Type 2 columns**, not each column one by one. It is faster, and adding a Type 2 column later is a one-line change.
3. **Make the surrogate key always come out the same.** A hash of `customer_id` and `valid_from` gives the same key on every rebuild. An identity (auto-number) column gives a different number each time you rebuild the table. That breaks every fact row that points to it. (On Databricks, identity columns on Delta tables also turn off concurrent transactions on that table; check the current docs.)

> **Boundary check:** SCD2 keeps the history of the *dimension*, not of the facts. If an old sale amount is corrected, SCD2 does not help; you must correct the fact. SCD2 history is also only as good as the changes you capture. Suppose the source changes a customer's tier twice between two nightly loads. The dimension never knows about the middle value. Use CDC when the values in between matter.

**Special cases:**

- **Changes that arrive in the wrong order.** If Tuesday's change arrives after Wednesday's, a simple SCD2 closes the wrong row. The MERGE in production example 4 ignores changes older than the current row's `valid_from`. A Lakeflow AUTO CDC flow with `sequence_by` puts them in the right order.
- **Two changes with the same time.** If `valid_from` equals `valid_to` on one row, you get a version with no length, and two keys can be the same. Use a sequence number to decide the order.
- **Changes back to an old value.** Silver to Gold to Silver is three rows, not two. A hash comparison handles this correctly. A shortcut that asks "have I seen this value before?" does not.

> **Mini-challenge:** Customer `C-10482` is upgraded to Gold at 09:14 on 2 March. She placed an online order at 09:10 that morning. It is loaded at 11:00. Which `customer_sk` does the sale get, and why?
>
> <details><summary>Answer</summary>
>
> `501`, the Silver row. Production example 6 joins on the **order time** (09:10) against `valid_from` and `valid_to`. 09:10 is before the change at 09:14. The load time (11:00) does not matter. That is why `valid_from` uses the source's change time.
>
> </details>

### Data Vault, briefly

**In plain English:** Data Vault is a way to design the middle layer (where sources are joined) so that you can add new sources without redesigning. Every value keeps its full history and origin. It is less simple, but easier to extend and to audit.

You will see **Data Vault** in large companies, banks and insurers. It designs the middle layer with three kinds of table:

- **hubs**: one row for each unique business key, such as a customer number;
- **links**: connections between hubs, such as customer-places-order;
- **satellites**: descriptive details with full history, attached to hubs and links.

Hub keys are usually hashes. It handles many changing sources well without redesign, and it is fully auditable. The cost is many more tables and joins.

So teams usually build Kimball stars on top of it for reports. Data Vault 2.1 is current, according to the Data Vault Alliance.

"A vault!" says Vikram. "That sounds safe. Do we need one?"

"We have four main sources," says Nisha. "A strong silver layer does the same job with fewer parts. Ask me again when we've bought ten other shops."

So OmniRetail does not use it.

> **Boundary check:** Data Vault is not made for reports. Nobody should connect a dashboard to hubs and satellites. Every report needs a star or a flat table built on top. If you choose Data Vault, plan the cost of that second layer from the first day.

### Idempotency: the property that makes retries boring

**In plain English:** a load is idempotent if running it again, with the same input, changes nothing. Because of this, retries, reruns and backfills (running old days again) become normal work, not incidents.

**An everyday example:** a light switch is idempotent. Pressing "on" twice leaves the light on. A doorbell is not: pressing it twice rings it twice. Rahul's `INSERT INTO rpt.DailySales` was a doorbell.

But a light switch has only one state. A pipeline has two kinds: the target table, and its records of progress (watermarks, run logs, checkpoints). Both must be the same after a rerun.

**An idempotent pipeline gives the same final result whether it runs once or many times for the same input.** You need this. In any real platform, runs *will* be repeated:

- the orchestrator (the tool that runs jobs) retries a task after a time limit, although the task really finished;
- a cluster stops working after the data was saved but before the job reported success;
- an operator fixes a bug and runs a day again by hand;
- a backfill runs 90 days again because the logic changed;
- the source sends a file that it already sent.

If your pipeline is not idempotent, each of these becomes an incident. If it is, none of them matters.

> **Boundary check:** idempotent means "same input, same result". It does not mean "same result for any input". If the source changed between two runs (a late order line arrived), the second run *should* give a different result. A job that reads "now" (`current_date()` in a filter) changes its input between runs without any sign. Pass the slice (for example the date) as a parameter instead.

### The retry that duplicated a day of sales

Here is Monday's failure, step by step, as it would look in a simple lakehouse version of Rahul's job. The same pattern happens in SQL Server, Spark or Snowflake.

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

*Each add was atomic (all or nothing). The whole pipeline was not. Atomic writes do not make a job idempotent if the job has several adds.*

In PySpark, the broken version is one simple-looking line:

```python
# DON'T: append is not idempotent. A retry adds the same rows again.
(sales_df
   .write
   .format("delta")
   .mode("append")
   .saveAsTable("omni.gold.fact_sales"))
```

There are two ways to fix this. OmniRetail uses both, in different layers.

**Fix 1: replace the slice you own.** The job is responsible for exactly one day. So it does not add rows. It **replaces that day** in one step:

```python
# DO: replace exactly the slice this run owns, in one atomic commit.
(sales_df
   .write
   .format("delta")
   .mode("overwrite")
   .option("replaceWhere", "sale_date = DATE'2026-03-01'")
   .saveAsTable("omni.gold.fact_sales"))
```

`replaceWhere` deletes every row that matches the condition and inserts the new rows in **one Delta commit**. Run it once or five times: the day has exactly one copy. Delta also checks that every new row matches the condition.

So a bug that creates a row for March 2 makes the write fail, instead of putting it into another day without any sign.

**Fix 2: update or insert on a fixed key.** Sometimes a job cannot own a clean slice, because late order lines can belong to any past day. Then it merges on the business key:

```sql
MERGE INTO omni.gold.fact_sales AS t
USING staged_sales AS s
  ON  t.order_id    = s.order_id
  AND t.line_number = s.line_number
WHEN MATCHED AND t._record_hash <> s._record_hash THEN UPDATE SET *
WHEN NOT MATCHED THEN INSERT *;
```

The second run matches every row from the first run and finds nothing to change. The hash condition stops it rewriting rows that are the same. This matters for cost, and for later readers of the change data feed (the list of changed rows).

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

*There is one commit for the whole slice, and the watermark moves only after it. A retry at any point ends with the same result.*

> **Boundary check:** `replaceWhere` makes a *slice* safe to repeat. It does not stop two different jobs from owning slices that overlap. Suppose the store job and the online job each replaced "sale_date = Sunday". Each would delete the other's rows. One slice, one owner: here, one job writes all channels for the day.

**Special cases:**

- **Late lines for a finished day.** An order line for Saturday that arrives on Monday is not in Monday's slice. Either run Saturday's slice again (`replaceWhere` makes this safe), or MERGE late lines on the business key, as OmniRetail does.
- **A slice with no rows.** A source failure can make silver return nothing for a day. Then `replaceWhere` writes an empty slice and *deletes* that day in gold. Before writing, check that the row count is in the expected range. If not, make the job fail.

### Five tools for idempotent pipelines

**In plain English:** there are five standard ways to make a load safe to repeat. Each answers one question:

- Which row is this?
- Which slice do I own?
- Where did I get to?
- Which run wrote this?
- Did I already save this streaming batch?

You will use these five patterns in every chapter after this one.

**1. `MERGE INTO` with fixed keys.** *"Which row is this?"* The merge key must come from the data, never from the load. Use a source primary key, a natural key (`order_id, line_number`), or a hash of the columns that make a row unique.

Never merge on `current_timestamp()`, `uuid()` (a random ID), row numbers over data with no order, or anything else that changes between runs. Also make sure the source side of a MERGE has **one row for each key**.

A batch may hold two versions of the same order line. Then remove the older one first, using a fixed ordering column. If not, Delta fails the merge, because several source rows match one target row.

**2. `replaceWhere` and partition overwrite.** *"Which slice do I own?"* When a run is responsible for a whole day, store or file, replace that slice in one step.

- Delta's `replaceWhere` works with any condition, with or without partitions. This suits liquid-clustered tables.
- Plain Spark tables have dynamic partition overwrite (`spark.sql.sources.partitionOverwriteMode=dynamic`). It replaces only the partitions that are in the DataFrame. It is less exact and more risky: a partition missing from today's DataFrame stays as it was, without any warning.
- Delta 4.3 added `replaceOn` and `replaceUsing` DataFrame options to replace rows by key columns (shape only, check the current docs before using them).

**3. Watermark tables.** *"Where did I get to?"* A watermark is a bookmark. It is the highest value of an ordering column that has been **saved successfully** in the next layer. Examples of such a column are a modified time, a CDC sequence number or a file arrival time.

OmniRetail keeps them in `etl.watermarks` in Azure SQL. The rule that makes them safe: **read the watermark at the start, write the new one only after the target save succeeds**. If the job fails in between, the next run reads the same range again, and the idempotent write handles the overlap.

Chapter 2 shows how watermarks can still miss deletes and late updates, and what to do about it.

**4. Run IDs.** *"Which run wrote this?"* Every run gets a unique ID from the orchestrator (ADF's `@pipeline().RunId`, or a Lakeflow Jobs run ID). Every row it writes has `_run_id`. This gives you three things:

- you can find everything that a bad run changed;
- you can undo one run with `DELETE WHERE _run_id = ...` or time travel;
- the orchestrator can check "is this piece of work already saved?" before it starts.

The run ID names the *attempt*. Add a **logical run key** such as `fact_sales|2026-03-01` to name the *work*.

**5. Idempotent streaming writes.** *"Did I already save this micro-batch?"* Inside `foreachBatch`, Delta has two writer options: `txnAppId` (a fixed name for this query) and `txnVersion` (the batch ID). Delta records each `(txnAppId, txnVersion)` pair in its log and **skips a write that it has already seen**.

If you restart a query with a new checkpoint, you must also change `txnAppId`. If not, Delta skips batches that it thinks it has seen.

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

*Most production pipelines use at least three of these together.*

> **Boundary check:** each tool protects one point. A perfect MERGE in silver does not help if the bronze step added the same file again with a new name. A watermark does not help if the write after it is not idempotent. Go through the pipeline step by step and name the tool that protects each step. A step with no tool is where the next copy will come from.

**Special cases:**

- **MERGE on a key that is not unique in the source.** If two source rows match one target row, Delta fails the MERGE. Remove copies from the batch first, using a fixed ordering column, as tool 1 says.
- **Run IDs that change on retry.** ADF and Lakeflow Jobs give each *attempt* a new run ID. So rows from a failed attempt and from its retry have different IDs. That is why tool 4 pairs the run ID with a logical run key.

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

*The dangerous moment is "saved, then failed before the watermark moved". The retry processes the same slice again. Only an idempotent write makes this harmless.*

### Exactly-once vs effectively-once

**In plain English:** you cannot promise that a message crosses a network exactly once. You can promise that a second copy, when it arrives, changes nothing. This second promise is called effectively-once. It is what every reliable data platform really builds.

**An everyday example:** a delivery with a reference number. The delivery person may come twice if nobody signed the first time. But the warehouse records the parcel only once, because that number is already recorded.

But a delivery person usually knows that they delivered. A network sender often does not know. For example, the sales file arrives, and only the reply "received" gets lost. The sender can't see the difference, so the file comes again. So copies are not rare; they are normal.

People say "exactly-once" to mean three different things. Across systems, only one of them is possible.

- **Exactly-once delivery** means each message crosses the network exactly once. In a system with many machines and failures, you cannot have it. If the sender gets no reply saying "received", it must either send again (maybe making a copy) or not (maybe losing it).
- **Exactly-once processing inside one system** is real when that system controls both the reading position and the writing. Structured Streaming into Delta does this. The checkpoint records which offsets (positions) a batch covered. The Delta log records which batches were saved. On restart, Spark runs only the unsaved batches. Kafka transactions do the same inside Kafka.
- **Effectively-once** is what you build from start to end: **at-least-once delivery plus idempotent writes**. Copies may arrive, but they are never saved twice. Every pattern in the section above gives you this.

The Messaging track explains why, using messages between services ([8. Kafka into a database: effectively-once, done properly](#messaging-delivery/h-8-kafka-into-a-database-effectively-once-done-properly)). For data platforms, the rule is short: **assume at-least-once everywhere, and make every write idempotent.**

- Azure Event Hubs is at-least-once.
- Fabric Eventstreams are at-least-once.
- An ADF retry is at-least-once.
- A person running a job again is at-least-once.

Design for the copy. Then "exactly-once" is something you can prove with a row count, not something you hope for.

> **Boundary check:** effectively-once needs a key that identifies the *event*, not the *message*. Suppose a shop till sends a sale again with a new message ID. Removing copies by message ID lets it through. Remove copies by the business event's own identity (`order_id, line_number`, or an event ID created by the till).

> **Mini-challenge:** a job reads new orders since the watermark. It MERGEs them into silver on `order_id`, then moves the watermark forward. It crashes after the MERGE is saved but before the watermark update. What happens on the retry, and is any data wrong?
>
> <details><summary>Answer</summary>
>
> The retry reads the same range again, because the watermark did not move. The MERGE matches every order on `order_id`. With a hash condition, it finds nothing to change, so the target stays exactly as it was. Then the watermark moves forward. Nothing is wrong; you only paid for one more read. If the job had used `append` instead of MERGE, the whole range would be saved twice.
>
> </details>

### What OmniRetail built in the first month

By the end of week 4, Rahul and **Nisha**, the data platform lead, have rebuilt the sales pipeline on Azure Databricks. Rahul owns the new silver jobs, because nobody knows the odd details of the sources better.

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

*The times are illustrative. The new path finishes before 03:00 and leaves three spare hours for a retry, which is now safe.*

On the last Friday of the month, Rahul starts Sunday's job a second time, on purpose. Anita watches her dashboard. Nothing moves.

"Is it broken?" she asks.

"No," says Rahul. "That's the new feature."

The changes, most important first:

1. Every source arrives in **bronze** first, as received, with metadata columns. The supplier's CSV files are kept for seven years.
2. Bronze-to-silver processes only new data (Auto Loader with `availableNow`). It rejects or sets aside rows that do not match the declared schema. A new column starts an alert and does not move other columns.
3. `silver.dim_customer` is SCD Type 2 with a surrogate key that always comes out the same.
4. `gold.fact_sales` is written with `replaceWhere` for each sale date. Late lines are MERGEd on `order_id, line_number`.
5. Every row has `_run_id`. `etl.watermarks` moves forward only after a save.
6. Finance's net revenue definition is the one `net_amount` column in gold, with **Anita** as its named owner. The dashboard shows one number.

## Boundaries, trade-offs and anti-patterns

Every pattern has a cost. Here you decide when it's worth the money, and when it's only extra work.

### When to use it

**In plain English:** the patterns in this chapter are worth it when data comes from several places, is used by several people, and may need to be rebuilt. When none of that is true, they are extra work.

"So from now on, everything gets three layers?" asks Rahul.

"Ask two questions first," you say. "Who else reads it? And would you ever need to build it again?" If the answers are "nobody" and "no", one table is enough. For example, marketplace sales have many readers and a bad week behind them. They get all three layers.

- **ELT into a lakehouse** when you have more than one source, more than one reader, or any chance that you must replay history. That is almost every reporting platform.
- **Medallion layers** when several teams build on the same data, when auditors need to see raw proof, or when source quality is uneven. The layers let each team trust the layer below.
- **SCD Type 2** for dimensions where history changes the meaning of past facts: customer segment, store region, product category, price list, company structure.
- **`availableNow` triggers** for most reporting pipelines: they process only new data, use checkpoints and pay for compute only while running.
- **Streaming or real-time mode** when a business decision really depends on seconds: fraud, holding stock, live pricing, alerts for operations.

**A worked example: the HR staff-count report.** In month 2 the HR team asks for a monthly report of the number of staff. It comes from one clean HR system, and four people read it.

There is one source, one report and no need for replay. So you build a single tested view over a mirrored table, updated each month, with no bronze, silver and gold of its own. The marketplace feeds are different: uneven quality, many readers and a history of surprises.

They get the full medallion design. It is the same platform with two depths, and each has a reason.

### When NOT to use it

- **Do not build three layers for one small, clean source** that feeds one report. One well-tested dbt model or materialized view (a saved query result) over a mirrored table may be enough. Layers cost storage, compute and the effort of understanding three copies.
- **Do not stream a nightly report.** If people read it once a day, an always-on cluster is waste. Seema, OmniRetail's FinOps (cloud cost) analyst, found two such jobs in month 5.
- **Do not use SCD2 on details that change very often**, such as "last login time" or "basket value". The dimension becomes huge. Use a mini-dimension (Kimball Type 4), or keep it as a fact.
- **Do not put business logic in bronze.** Not even "just a filter". On the day someone needs the filtered rows, they are gone.
- **Do not use Data Vault** because it sounds serious. Use it when you have dozens of overlapping sources, strict audit needs and a team to run it.

> **Boundary check:** "do not build three layers" is about tables, not about rules. Even the HR view needs a written definition and an owner, and running it again must still be harmless. The rules apply at any size. The folders are not always needed.

### Hard boundaries and costs

- **Bronze storage grows for ever.** For example, the supplier's 90 days, sent twice, stay there twice. Use lifecycle management (automatic rules) to move old bronze files to cool or cold storage tiers (cheaper storage). Set retention rules for each source. Requests to delete personal data must still reach bronze (Chapter 8).
- **Delta time travel has limits.** `VACUUM` removes files older than the retention period (7 days by default, `delta.deletedFileRetentionDuration`). The log is kept for 30 days by default. Do not tell auditors "we can see any past version" unless you have set these on purpose.
- **MERGE costs more as the target grows.** A MERGE must find matching rows. Without clustering on the merge key, it may read the whole table. Liquid clustering on the key (Chapter 5) and conditions that limit the read (`t.sale_date >= ...`) keep the cost under control.
- **`replaceWhere` must match exactly.** If the condition covers more than the data you wrote, you delete rows that you did not replace. If it covers less, Delta rejects the write (good). Test the condition.
- **ANSI mode changes behaviour.** Some Spark jobs relied on getting null, without an error, from a bad type change or a number that was too big. In Spark 4 they now fail. That is correct, but test old Spark 3 code when you move it. The setting is `spark.sql.ansi.enabled`, and you should leave it on.
- **Streaming state costs something.** Removing copies and time windows keep state; watermarks limit it. Real-time mode on Databricks needs classic compute (not serverless notebooks or jobs). Delta cannot be a source or a target in real-time mode. Check the current docs before you design around it.
- **Exactly-once stops where the system ends.** Writing from Spark to Azure SQL, Cosmos DB or an API is at-least-once, unless the target write is idempotent.

> **Mini-challenge:** By mistake, the gold job for Sunday uses `replaceWhere "sale_date >= DATE'2026-03-01'"`, with only Sunday's rows in the DataFrame. What happens to Monday and Tuesday in `fact_sales`?
>
> <details><summary>Answer</summary>
>
> The condition covers more than the data written. So Delta deletes every row from 1 March onwards and inserts only Sunday's rows. Monday and Tuesday disappear from gold in one commit. Delta's check only rejects rows *outside* the condition. It does not reject a condition that is wider than your data. To recover:
>
> 1. use time travel or `RESTORE`;
> 2. run the lost days again;
> 3. add a test that the condition equals exactly the slice that the job owns.
>
> </details>

## Tool and architecture showdown

Six choices, six tables. Start with the question that you have today, and read only that row.

### ETL, ELT or EtLT?

| Question | ETL | ELT | EtLT (light transform on the way in) |
|---|---|---|---|
| Where does transformation run? | Separate ETL server | Inside the lakehouse or warehouse | Mostly inside; a thin step in transit |
| Is raw data kept? | No | Yes, in bronze | Yes, minus what the light step removed |
| Can you replay history with new logic? | Only if the source still has it | Yes | Yes, for everything you kept |
| Typical tools today | SSIS, Informatica, legacy appliances | ADF or Fabric pipelines to land; Spark, dbt, SQL to transform | Same as ELT, plus masking or decompression in the copy |
| Choose it when | An old platform that you cannot change yet | The normal choice for a new platform | The law or physics does not allow raw data to be saved as it is (for example, a national ID that must be replaced with a token first) |

### Which trigger?

"Real time, please," says Anita. "Every second."

"When do you look at it?" you ask.

"At 6:30."

"And after that?"

"The next day at 6:30." She laughs. "All right. Once a night."

Don't ask people how fresh the data should be. Ask when they act on it, and then find that row.

| Need | Trigger | Why |
|---|---|---|
| Daily report, data by 06:30 | `availableNow`, scheduled | Only new data, uses checkpoints, no idle compute |
| Hourly operational report | `availableNow` every hour, or `processingTime="1 hour"` on a shared cluster | Same code; scheduled is usually cheaper |
| Store restocking every 15 minutes | `processingTime="5 minutes"` or Fabric mirroring plus a materialized view | Minutes are fine; seconds are waste |
| Fraud scoring, holding stock live | Real-time mode on Databricks, or a stream processor | Seconds or less, and the business value pays for always-on |
| One-time backfill of 90 days | Batch read of bronze with `replaceWhere` for each day | Replays history; safe to repeat for each slice |

### Which idempotency pattern?

Ask first what the job owns. A whole day? Then replace the day. Only some rows, in any order? Then merge them. For example, Sunday's sales are a slice. A customer who changes the home store is one row.

| Situation | Pattern | Watch for |
|---|---|---|
| Job owns a whole day, store or file | `replaceWhere` on that slice | Predicate must match exactly what you write |
| Late or out-of-order updates to any row | `MERGE INTO` on a business key | One source row per key; cluster the target on the key |
| Reading only new rows from a source | Watermark table, moved forward after the save | Deletes and late commits (Chapter 2) |
| Streaming into Delta | Checkpoint, plus `txnAppId` and `txnVersion` in `foreachBatch` | New checkpoint needs a new `txnAppId` |
| Need to find or undo one bad run | `_run_id` column plus time travel | Keep log retention long enough |
| The same file arrives twice in the landing folder | Auto Loader's file log, plus removing copies by `_record_hash` in silver | Copies with a new name look like new files |

> **Mini-challenge:** The loyalty system sends a *full* copy of 3 million customer rows every night, not only changes. Which idempotency pattern suits `silver.dim_customer`? What can the full copy show you that a feed of changes cannot?
>
> <details><summary>Answer</summary>
>
> A MERGE on `customer_id` with the SCD2 hash comparison. Unchanged rows match and nothing happens. Changed rows close the old version and open a new one. New rows are inserted. Because the copy is complete, a customer who was there yesterday and is missing today was deleted at the source. A change feed based on a watermark would never tell you this. Handle it clearly (close the current row, or flag it). Also protect yourself from a cut-off file: check the row count before you act on "missing" customers.
>
> </details>

### Which SCD type?

| Attribute | Example | Type | Why |
|---|---|---|---|
| Corrections, contact details | Email, phone, spelling mistake in a name | 1 | Nobody reports on their history; old values may even be a privacy risk |
| Details that change the meaning of past facts | Loyalty tier, home store, product category | 2 | "Sales by tier at the time" must not change |
| One recent change, before and after | Store region after a reorganisation | 3 | Reports show both values next to each other for a period |
| Groups that change often | Age group, basket-size group | 4 (mini-dimension) | Stops the main dimension becoming huge |
| Never changes | Date of first purchase | 0 | Keep the original |

**A worked example: changing the store regions.** Suppose OmniRetail moves 40 stores from "North" to a new "Midlands" region (an illustrative case). Finance wants this year's reports in the new regions, and a side-by-side view to compare with last year.

So region on `dim_store` becomes Type 2 (history stays true). It also gets a Type 3 `previous_region` column for the comparison year. One detail uses two types, each answers a different question, and both are written in the dimension's documentation.

### Modelling approach for the layers

| | Kimball star schema | Data Vault | One big table |
|---|---|---|---|
| Best layer | Gold | Silver (joining sources) in large companies | Gold, for one reader |
| Strength | Matches how people ask questions; BI tools work well with it | Handles many changing sources; full audit | The simplest to query |
| Weakness | Needs shared dimensions agreed by all teams | Many tables and joins; needs a star on top for BI | Repeats logic; hard to keep consistent |
| OmniRetail | Yes, `gold.fact_sales` and its dimensions | No | Only for ML input tables |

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

Here the ideas become code you can adapt. Each example solves one job, from the raw layer to safe retries.

All examples use OmniRetail's names. Databricks reaches `stomnilakeprod` through a Unity Catalog **external location** (a registered storage path). It uses the **managed identity** (an identity that Azure manages) of an access connector. So there are no storage keys anywhere. The pattern is in [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings).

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

For most workloads, Databricks recommends **file notification mode using file events** instead of listing the folder. Turn it on when the landing container has many files. If you run this inside a Lakeflow pipeline, the pipeline manages the schema location and checkpoint for you.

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

`delta.appendOnly` makes the table enforce the bronze rule: an `UPDATE` or `DELETE` by mistake fails. A controlled erasure process can switch it off for a short time, with an audit trail (record). The retention values here are OmniRetail's choices, not the defaults.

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

Three details make this safe to repeat:

1. Removing copies uses the **source's** change time, so arrival order does not matter.
2. The MERGE updates only when the new row is **newer**. So running an old batch again cannot replace a newer value.
3. The quarantine add uses `txnAppId` and `txnVersion`, so a retried batch does not double the quarantine rows.

Databricks advises caching (keeping in memory) the micro-batch when MERGE reads it more than once. For large batches, add `batch_df.persist()`.

### 4. Silver: SCD Type 2 for `dim_customer` with one MERGE (Spark SQL)

The known method: put each changed customer in the input **twice**. One copy closes the old row (it matches on the business key). The other inserts the new row (its merge key is null, so it never matches).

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

Run it twice with the same input. The first run closes 501 and opens 877. The second finds that `scd2_hash` is the same on the current row, and does nothing.

`xxhash64` gives a 64-bit key that always comes out the same. Two different rows are very unlikely to get the same key at OmniRetail's size. Still, a nightly check that `customer_sk` is unique costs very little. (New customers come in through Row A with no match, and are inserted too.)

### 5. The same SCD2, declared in a Lakeflow pipeline (Python, shape only)

Lakeflow Spark Declarative Pipelines (formerly Delta Live Tables) can manage SCD2 for you, including changes that arrive in the wrong order. The API names have changed over time, so treat this as **shape only — check the current docs**.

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

The SCD2 join compares the **order time** with `valid_from` and `valid_to`. So each sale points to the customer version that was true then. An unknown customer gets the `-1` row instead of an empty key. So inner joins in reports do not drop sales without any sign.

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

The `last_value <= @new_value` condition stops an old, slow retry from moving the watermark backwards after a newer run has moved it forward. ADF and Databricks reach this database with their **managed identities** as database users. There is no SQL login.

### 8. dbt: an incremental gold model (dbt SQL and YAML)

Teams that like to write in SQL can build gold with dbt. Use dbt v2 (GA 2026-09-16, released as "dbt" and "dbt OSS"), or dbt Core 1.12, with the `dbt-databricks` adapter:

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
    _ingested_at,                         -- kept so the incremental filter below can read it from {{ this }}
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
      # ...every other selected column, each with its data_type: an enforced contract must list them all
    data_tests:
      - dbt_utils.unique_combination_of_columns:
          arguments: { combination_of_columns: [order_id, line_number] }
```

The `merge` strategy with `unique_key` makes reruns idempotent. `incremental_predicates` limits how much of the target the MERGE reads. Adapter setting names such as `liquid_clustered_by`, and the test syntax, change between versions: **shape only — check the current docs**.

The dbt v2 adapter list does not include Fabric. On Fabric Warehouse, teams use the `dbt-fabric` v1 adapter.

### 9. Fabric: a gold aggregate as a materialized lake view (Spark SQL, shape only)

On Fabric, materialized lake views (GA) define a layer and its quality rules in one statement. Fabric chooses between a refresh of changes only, a full refresh or no refresh. A refresh of changes only needs Change Data Feed on the source tables.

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

Snowflake's `MERGE` works much like Delta's for the key-based pattern. Dynamic Tables (GA since 2024-04-29) can do the job of gold totals that you only describe. Check the current Snowflake docs for the exact options.

### 11. The job definition: retries are now safe, so turn them on (YAML, shape only)

When tasks are idempotent, retries help you and are safe. Here is a Lakeflow Jobs definition in a Declarative Automation Bundle (formerly Databricks Asset Bundles):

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

- [ ] Every source arrives in bronze as received, with `_ingested_at`, `_source_system`, `_source_file`, `_run_id` and `_record_hash`.
- [ ] Bronze tables are `delta.appendOnly`, with a written retention rule and a controlled erasure process.
- [ ] Unknown columns are saved and start an alert. They are never moved or dropped.
- [ ] Every silver table has a declared business key, a fixed order for removing copies and a quarantine table.
- [ ] Silver type changes rely on ANSI mode; `try_cast` is used only where "null if invalid" is wanted.
- [ ] SCD2 dimensions use the source change time for `valid_from` and a surrogate key that always comes out the same.
- [ ] Every gold table has a written grain and can be rebuilt from silver.
- [ ] No pipeline uses plain `append` for anything that can be retried; each uses `MERGE`, `replaceWhere` or `txnAppId`.
- [ ] Watermarks move forward only after the target save, and never move backwards.
- [ ] Every row has `_run_id`; `etl.run_log` records the Delta version for each run.
- [ ] A rerun test exists in CI (automatic build checks): run the job twice on the same input and compare row counts and checksums.
- [ ] Every measure in gold has one definition and a named owner.
- [ ] Storage and databases are reached with managed identities; no keys or SQL passwords.

## War stories

Three teams, three quiet mistakes. In each story, try to find the wrong step before you read the lesson.

> **War story:** *Black Friday counted twice.* A shop's nightly job added each sales channel in separate steps. On its busiest night the cluster was taken away between two steps. The scheduler ran the whole job again. The morning report showed store sales twice. The CFO (finance chief) said the number on a call with investors before anyone noticed. **Lesson:** atomic writes are not enough if a job has several of them. Make the retry and the save the same size: one `replaceWhere` for each slice, or MERGE on a business key.

> **War story:** *The keys that changed overnight.* A team fixed a bug and rebuilt their customer dimension from nothing. It used an identity (auto-number) column for the surrogate key, so every customer got a new number. The fact table still had the old numbers. For two days, every sale joined to the wrong customer, and reports by customer group were nonsense. **Lesson:** surrogate keys must always come out the same (a hash of the business key and `valid_from`), or must never be created again. If you cannot rebuild a table without breaking its users, it cannot really be rebuilt.

> **War story:** *The streaming job that was read once a day.* A team moved a daily finance report to "real-time", with an always-on cluster and a 10-second trigger. Finance read the report once, at 08:00. Eight months later there was a cost review. It found that the cluster had cost more than all the team's other jobs together. Changing to `availableNow` on a nightly schedule changed one line of code. **Lesson:** the trigger is a cost decision. Choose it from how often someone acts on the answer, not from what sounds modern.

## Interview corner

Use these questions to practise explaining the chapter out loud.

**Q1. What's the difference between ETL and ELT, and why did the industry move?**

ETL changes data on a separate server before loading it. That made sense when warehouse machines joined rare, expensive compute with storage. Cloud platforms keep cheap storage and flexible compute apart.

Open table formats such as Delta and Iceberg added transactions to the lake. So we load raw data first and change it inside the platform.

The big gain is not speed. It is replay. When logic or a column match is wrong, you fix the code and rebuild from bronze. You do not ask the source for data that it may no longer have.

I still make small changes while the data moves when the law does not allow raw data to be saved, for example replacing national IDs with tokens.

**Q2. What rules do you enforce in bronze, silver and gold?**

Bronze only adds rows, as received. It has metadata columns (load time, source, file, run ID, record hash) and a rescued-data column for unexpected fields. It is the proof.

Silver checks schema and types, sets bad rows aside, and removes copies on a business key using a fixed ordering column. It makes names and units match. It keeps SCD2 history for dimensions that change the meaning of facts.

Gold is shaped for readers, usually a Kimball star with a stated grain. Each measure has one definition and an owner. Gold can always be rebuilt from silver. Each layer has one writer.

**Q3. A job failed halfway and the retry doubled a day of sales. How do you fix it so it can't happen again?**

The root cause is adds that are not idempotent. Each write was all or nothing, but the job had several writes. The retry repeated the ones that were already saved.

I would make the unit of saving match the unit of retry. If the job owns a day, I write that day with Delta `replaceWhere` in one commit. Then any number of reruns leaves one copy.

For late updates that can touch any day, I MERGE on the business key `order_id, line_number`, with a hash condition so that unchanged rows are not rewritten.

Then I add a `_run_id` column and a run log, so we can find and undo any run. I move watermarks only after a save. I add a CI test that runs the job twice and compares checksums. When the job is idempotent, I turn orchestrator retries on again.

**Q4. Walk me through SCD Types 1, 2 and 3 with an example.**

A customer moves from Silver to Gold loyalty tier on March 2 and changes email.

- Type 1 overwrites. There is one row, now Gold. So February's sales would show as Gold. That is wrong for tier but fine for email.
- Type 2 closes the old row (`valid_to` March 2, `is_current` false) and inserts a new one with a new surrogate key. Facts keep the key that was current at sale time, so February stays Silver for ever.
- Type 3 adds a `previous_loyalty_tier` column. It keeps one step of history for before-and-after reports.

In practice, one dimension mixes them: email Type 1, tier Type 2. And Type 4 in Kimball is a mini-dimension, not a history table.

**Q5. Can you get exactly-once from Event Hubs to Delta?**

Not as delivery. Event Hubs is at-least-once, and so is any retry. Inside Spark, Structured Streaming with a checkpoint and the Delta log gives exactly-once processing for that query, because it runs only unsaved batches.

From start to end, what you build is effectively-once: at-least-once delivery plus idempotent writes. In `foreachBatch`, that means a MERGE on a fixed key, or `txnAppId` and `txnVersion` so that Delta skips a batch it has already saved.

I also remove copies using the event's own ID, because a sender may send the same event twice in different batches.

## Check your understanding

1. **Remember.** What does bronze promise that silver does not?

<details><summary>Answer</summary>

That it holds exactly what was received, unchanged, with where and when it came from. Silver promises clean and correct data, which means it has already changed things.

</details>

2. **What happens if** a job adds store sales, then online sales, as two commits, fails between them and is run again from the start?

<details><summary>Answer</summary>

Store sales are saved twice: each add was all or nothing, but the job was not. Replace the day in one `replaceWhere` commit, or MERGE on the business key.

</details>

3. **What happens if** a customer changes tier and email on the same day, and `dim_customer` uses Type 2 for tier and Type 1 for email?

<details><summary>Answer</summary>

The current row is closed and a new one opens with the new tier and the new email. The closed row keeps the old email. Old sales still point to the old version.

</details>

4. **Which would you choose?** A report read once a day at 08:00, today fed by an always-on stream with a 10-second trigger.

<details><summary>Answer</summary>

`availableNow` on a nightly schedule. It is the same code with a one-line change, and you pay for compute only while it runs.

</details>

5. **Find the bug.** Silver removes copies by keeping the latest row for each key, ordered by `_ingested_at`. What goes wrong on a replay?

<details><summary>Answer</summary>

`_ingested_at` is the arrival order, not the order of changes at the source. An old file that is loaded again arrives "latest" and can win over a newer version. Order by the source's change time or a CDC sequence number.

</details>

6. **Which would you choose?** A national ID that must never be saved in the lake without a token: ETL, ELT or EtLT?

<details><summary>Answer</summary>

EtLT: replace it with a token while moving, save everything else raw, and record in the bronze metadata that the field was changed.

</details>

## Key takeaways

1. **Load raw, change inside.** The value of ELT is replay. Keep bronze, and you can always rebuild history.
2. **Batch, micro-batch and streaming are triggers.** Write code once that processes only new data with checkpoints. Choose `availableNow`, `processingTime` or real-time mode by how fresh the data must be and by cost.
3. **Medallion is a set of rules, not folders.** Bronze is never changed and has metadata. Silver is typed, without copies and with history. Gold is shaped, defined once and can be rebuilt.
4. **Decide the grain first.** Then facts, dimensions and SCD types follow. SCD2 with surrogate keys that always come out the same keeps history true.
5. **Every load must be safe to run twice.** `MERGE` on fixed keys, `replaceWhere` for each slice, watermarks after the save, run IDs on every row.
6. **Assume at-least-once everywhere.** Effectively-once is at-least-once delivery plus idempotent writes, and you can prove it with a rerun test.
7. **One measure, one definition, one owner.** Technology cannot fix three numbers called revenue. A named owner can.

## Next steps

- [Chapter 2: Connecting operational databases safely](#de-oltp-ingestion)
- [Interview bank, Tier 1](#de-interview-tier1)
- [Data orchestration and platform cheat sheet](#de-cheatsheet)

## Sources

- Databricks docs: [What is the medallion lakehouse architecture?](https://docs.databricks.com/aws/en/lakehouse/medallion)
- Microsoft Learn: [Implement medallion lakehouse architecture in Microsoft Fabric](https://learn.microsoft.com/fabric/onelake/onelake-medallion-lakehouse-architecture)
- Microsoft Learn: [What is Auto Loader?](https://learn.microsoft.com/azure/databricks/ingestion/cloud-object-storage/auto-loader/)
- Databricks docs: [Configure Structured Streaming trigger intervals](https://docs.databricks.com/aws/en/structured-streaming/triggers) and [Real-time mode reference](https://docs.databricks.com/aws/en/structured-streaming/real-time/reference)
- Databricks docs: [Delta Lake and Structured Streaming, idempotent table writes in foreachBatch](https://docs.databricks.com/aws/en/structured-streaming/delta-lake)
- Delta Lake docs: [Table batch reads and writes, selective overwrite with replaceWhere](https://docs.delta.io/latest/delta-batch.html) and [Upsert into a table using merge](https://docs.delta.io/latest/delta-update.html)
- Delta Lake: [release notes, 4.0.0 to 4.5.0](https://github.com/delta-io/delta/releases)
- Apache Spark: [Spark 4.3.0 release notes](https://spark.apache.org/releases/spark-release-4-3-0.html), [ANSI compliance](https://spark.apache.org/docs/latest/sql-ref-ansi-compliance.html) and [Spark Declarative Pipelines programming guide](https://spark.apache.org/docs/latest/declarative-pipelines-programming-guide.html)
- Microsoft Learn: [Lakeflow Spark Declarative Pipelines](https://learn.microsoft.com/azure/databricks/ldp/) and [Where is DLT?](https://learn.microsoft.com/azure/databricks/ldp/concepts/where-is-dlt)
- Microsoft Learn: [Use liquid clustering for tables](https://learn.microsoft.com/azure/databricks/tables/clustering) and [Predictive optimization](https://learn.microsoft.com/azure/databricks/optimizations/predictive-optimization)
- Microsoft Learn: [Materialized lake views overview](https://learn.microsoft.com/fabric/data-engineering/materialized-lake-views/overview-materialized-lake-view) and [What is Copy job?](https://learn.microsoft.com/fabric/data-factory/what-is-copy-job)
- Kimball Group: [Dimensional modeling techniques](https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/), including Type 2, Type 4 (mini-dimension) and Type 6
- Data Vault Alliance: [Data Vault 2.0, an introduction](https://datavaultalliance.com/engineering/data-vault-2-0-an-introduction/)
- dbt docs: [Incremental models](https://docs.getdbt.com/docs/build/incremental-models), [Model contracts](https://docs.getdbt.com/docs/mesh/govern/model-contracts) and [dbt v2 is GA](https://docs.getdbt.com/blog/dbt-v2-is-ga)
- Snowflake docs: [Dynamic tables](https://docs.snowflake.com/en/user-guide/dynamic-tables-about) and [MERGE](https://docs.snowflake.com/en/sql-reference/sql/merge)
- Bitol: [Open Data Contract Standard](https://github.com/bitol-io/open-data-contract-standard)
