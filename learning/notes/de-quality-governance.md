---
title: Chapter 8 · Data contracts, data quality, governance and data FinOps
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: How a silent change from dollars to cents in one upstream column broke dashboards, search filters and loyalty points in a single night, and how to stop it happening again with Bitol Open Data Contract Standard contracts, schema drift rules, quality gates in Lakeflow pipelines, GX Core, Soda and dbt, quarantine tables and freshness SLOs; plus lineage with Unity Catalog, OpenLineage and the Fabric OneLake catalog, what the Purview data governance retirement means and where to move, and the data FinOps levers that walk a $60K monthly compute bill down to target.
---

## In short

Every table you publish is an **API**. Other teams call it with SQL instead of HTTP, but they depend on its shape, meaning and timing just as an app depends on a REST endpoint. An API without a specification, tests and versioning breaks its callers; data teams usually learn that at 6:00 AM.

This chapter covers the four disciplines that turn a lakehouse from "it usually works" into something a business can run on:

1. **Data contracts.** A versioned, machine-readable agreement between the producer of a dataset and its consumers: schema, meaning, units, quality rules, freshness, owner and support. The open format is the **Bitol Open Data Contract Standard (ODCS)**, at **v3.2.0** (released 2026-09-08).
2. **Data quality gates.** Checks that run where data moves and **stop bad data** instead of reporting it afterwards: Lakeflow pipeline expectations, GX Core, Soda, dbt tests and model contracts, plus quarantine tables so good rows keep flowing while bad ones wait for a human.
3. **Governance and lineage.** Knowing who owns what, who reads what and what breaks if something changes. Unity Catalog captures lineage automatically, OpenLineage carries it across tools, and the Fabric **OneLake catalog** is where Microsoft is consolidating governance, because **Microsoft Purview's Unified Catalog and Data Map governance are retiring, with end of support on 2027-11-12**.
4. **Data FinOps.** Making every dollar of compute visible, owned and justified: job compute instead of all-purpose clusters, spot capacity, Photon where it pays, serverless for spiky work, warehouse auto-suspend, Fabric capacity discipline and chargeback tags.

Key facts to anchor on (as of December 2026):

- **dbt v2** (the Rust engine formerly called Fusion) went **GA on 2026-09-16** as "dbt" (free, proprietary licence) and "dbt OSS" (Apache 2.0). **dbt Core 1.12.8** is still maintained. The **Fivetran and dbt Labs merger completed on 2026-06-01**. The v2 adapter list does **not** include Microsoft Fabric.
- **GX Core** (the open-source Great Expectations library) is at **1.25.0**. **Soda Core v4** verifies YAML data contracts and is licensed under the Elastic License 2.0; v3 and SodaCL are legacy.
- **Purview data governance retirement:** announced 2026-11-12, no new governance accounts, maintenance mode until **end of support on 2027-11-12**. Purview's data security and compliance features (sensitivity labels, DLP, audit) are not affected.

> 🔗 **Deep dive:** the *why* of data governance, ownership, data products and data mesh is in the Enterprise Architecture track's [Data and AI governance](#ea-data-ai) chapter, including [Data contracts: an API for data](#ea-data-ai/h-data-contracts-an-api-for-data). The *why* of FinOps, showback and chargeback is in [FinOps and cloud economics on Azure](#ea-finops) and [Cost optimisation architecture](#az-cost). This chapter is the engineering: the files, the gates, the queries and the numbers. The one-page version of contract fields, check types and FinOps levers is in the [cheat sheet](#de-cheatsheet).

## The 6:00 AM pipeline failure

### Month 7, Tuesday 6:00 AM: Home and Garden is up 9,900%

Tea going cold beside her laptop, Shubhangi does what she has done every weekday for two years: she opens the 7:00 AM executive dashboard an hour early and walks round it like a pilot round an aircraft.

At 6:00 AM, an hour before the executive dashboard is due, **Shubhangi Nerurkar** opens her pre-flight check. Everything is green: every pipeline succeeded, every table refreshed on time, every row count is within its normal band. Then she looks at the numbers. "Revenue at list price" for the Home and Garden category is up **9,900%** on the previous Tuesday. The average list price of a garden hose is $2,499.

"Either we've started selling hoses made of gold," she says to the empty kitchen, "or every green light on this board is lying to me."

She pages the on-call data engineer, who finds nothing wrong: no failed jobs, no schema change, no errors in any log. She messages you at 6:20: "Dashboard is green. Numbers are insane." In 40 minutes the chief financial officer opens that dashboard, and whatever it shows becomes the morning's truth.

By 7:30 you have the cause. At 11:00 PM on Monday, the pricing team switched the Home and Garden category to a new pricing engine. The new engine stores prices in **minor units** (cents and pence), the way most payment systems do, so it wrote `2499.00` where the old engine wrote `24.99`. It wrote them into the same column, `dbo.ProductPrices.price`, with the same type, `DECIMAL(10,2)`. The developer who made the change did everything their team's process asked: code review, tests, a staged rollout to one category. Nothing in that process told them that eleven downstream systems read the column, or that every one of them assumed dollars.

> **Aha!** The schema did not change. The column name, type, nullability and constraints were identical before and after. Every schema check in the platform passed, because the break was in the **meaning** of the numbers, not their shape.

### 7:30 AM: how far did it travel?

The answer is: further and faster than anything in the platform's history, partly because of last month's success.

```mermaid
timeline
  title Month 7, the night price became cents
  section Monday night
    23.00 : Pricing engine switches Home and Garden to minor units
    23.04 : CDC lands the new prices in bronze
    23.05 : silver.product_prices merges 41,200 changed rows
    23.09 : products-v2 index receives price merges within its 5 minute SLA
  section Tuesday early
    01.30 : Loyalty bonus-points job credits points from silver prices
    04.10 : gold.fact_sales list-price measures rebuilt
    05.45 : Chatbot tells customers no garden hoses under 50 dollars
  section Tuesday morning
    06.00 : Shubhangi sees revenue at list price up 9,900 percent
    07.30 : Root cause found, pricing team rolls back the engine
    11.00 : Corrections run, 3,100 members flagged for points reversal
```

*The freshness fix from Chapter 7 worked exactly as designed. It delivered wrong prices to the chatbot in four minutes instead of a day.*

The damage, in the story's illustrative numbers:

- **Executive dashboard:** wrong for one morning. Shubhangi caught it before it went out, but only by eye.
- **Search and chatbot:** for seven hours, filters like "under $50" excluded every Home and Garden product. Customers were told that items in stock did not exist.
- **Loyalty points:** the nightly bonus-points job, which reads silver prices and writes to the loyalty database in PostgreSQL, credited **3,100 members** with 100 times their promotion points. Reversing points members can already see is a customer-relations problem, not a SQL problem.
- **Finance extract:** the margin feed to the finance team's Snowflake account carried the bad prices into a month-end draft.

### What the review found

You run the review with the pricing team's lead, **Vrushali Dandekar** (platform), **Kalpana Bhonsle** (governance), **Abhay Kolhatkar** (chatbot), **Shubhangi** and **Swati Mhatre** (FinOps). You open it: "The pricing team made a reasonable change through a reasonable process. Our platform had no way to tell them it would break us, and no way to stop it when it did."

The findings:

- **No contract.** `ProductPrices` had no written definition of `price`. "Dollars" was tribal knowledge. The producer had never been told who consumed the column.
- **Schema checks only.** The ingestion layer checked column names and types. Nothing checked **values**: ranges, distributions or units.
- **No gate between bronze and silver.** Bad rows flowed straight into the tables eleven consumers read. There was nowhere to put suspicious data except "published".
- **Lineage took four hours.** To list every consumer of `price`, Kalpana combined Unity Catalog lineage, a Purview scan that had not run for weeks, and asking around in chat. The loyalty job and the finance extract were found last.
- **The governance tool is retiring.** The same month, Microsoft announced the retirement of Purview's Unified Catalog and Data Map governance, which held OmniRetail's business glossary and its "critical data elements" list. `price` was on it. Nobody had wired that list to any check.
- **Freshness had an SLA; correctness did not.** Every dashboard tile showed "updated 06:12". None showed "passed checks".

And one finding that was not about prices. While the review was running, Swati forwarded finance's monthly request: **"Which team owns which part of the $60K?"** Chapter 6 had cut some waste, but more than a third of the Databricks and Fabric spend still carried no owner tag, so nobody could answer.

### Why "be more careful" is the wrong fix

The first suggestion is a process: "All changes to shared tables must be announced in the data channel." Kalpana points out that the pricing team did not know `ProductPrices` was shared; it was their own table, in their own database. A process that depends on the producer knowing every consumer fails exactly when it matters.

The fixes have to be structural:

```mermaid
flowchart LR
  Prod["Producer changes<br/>a table"] --> CI{"Contract check<br/>in producer CI"}
  CI -->|"breaking"| Block["Blocked: new major<br/>version and notice"]
  CI -->|"compatible"| Ing["Ingestion<br/>into bronze"]
  Ing --> Gate{"Quality gate<br/>rows and batch"}
  Gate -->|"bad rows"| Q["Quarantine table<br/>plus alert"]
  Gate -->|"bad batch"| Stop["Stop the line<br/>silver not updated"]
  Gate -->|"pass"| Silver["silver and gold<br/>published"]
  Silver --> Lin["Lineage tells you<br/>every consumer"]
```

*Three lines of defence: stop the break at the producer, stop the bad data at the gate, and know instantly who is affected when something slips through.*

The goals for month 7:

| Goal | Target |
|---|---|
| Tier-1 datasets with an ODCS contract in Git | 100% of the 40 tier-1 tables in 6 weeks |
| Breaking changes caught in producer CI | before merge, for every tier-1 source |
| Semantic drift caught before silver | price-scale shifts of 10x stopped within one micro-batch |
| Consumer list for any column | under 5 minutes, from lineage |
| Dashboard shows checks, not just freshness | "passed checks at 06:12" on every tile |
| Untagged compute spend | under 5% of the bill, down from 38% |
| Monthly compute bill | from $60K to a target of $24K (illustrative), with owners |

> **Mini-challenge:** At 8:00 AM someone proposes a quick patch: "divide Home and Garden prices by 100 in silver." What goes wrong?

<details><summary>Answer</summary>

The engine was rolled back at 7:30, so the next batch arrives in dollars and the patch turns a $24.99 hose into 25 cents. Even had it stayed, the patch hides the producer's private knowledge in one consumer, and the next category to switch breaks again. The real fix is a producer that states each row's unit, under a checkable contract.

</details>

## Under the hood

### A data contract is a supplier specification

**In plain English:** a data contract is a written, checkable promise from the team that produces a table to the teams that read it: what each column means, which values are allowed, how fresh it is, who to call, and how much notice you get before it changes.

**The everyday analogy:** a restaurant does not accept "some tomatoes" from a supplier. It has a specification: variety, size, ripeness, delivery window, what happens to a crate that fails inspection, and who to call. The supplier knows the spec before they ship, the kitchen checks deliveries against it at the back door, and changing the spec is a conversation with notice, not a surprise on Tuesday.

Where the analogy breaks: a chef can see a bad tomato at the back door, but `2499.00` looks exactly like a good decimal. And `ProductPrices` didn't have one kitchen; it had eleven, most of which the producer had never met.

A **data contract** is that specification for a dataset. It answers the questions every consumer silently assumes:

- **Shape:** columns, types, keys, nullability.
- **Meaning:** what each column represents, in which **units**, and what it must never be used for.
- **Quality:** the rules the data must pass, and what happens when it does not.
- **Service levels:** how fresh, how often, how long it is retained, how quickly incidents are answered.
- **Ownership:** who produces it, who approves changes, how to get support.
- **Version:** which version consumers are reading, and what counts as a breaking change.

The contract lives in Git next to the producer's code, is reviewed like code, and is **executed**: CI compares the producer's schema with it, pipelines turn its rules into checks, and catalogues display it. A contract that only lives on a wiki page is documentation, and documentation does not stop a deploy.

#### Worked example: Monday night, replayed with a contract

The pull request switches the writer to minor units, but the contract beside it still says `unit: major_currency_unit`, so the contract test fails. Changing the unit is flagged as breaking and refused without a major version. The quiet 11 PM deploy becomes a daytime conversation with Kalpana and the consumers, and the outcome is v2.0.0 with 60 days of dual publication, instead of 3,100 surprised loyalty members.

> **Boundary check:** a contract promises what the producer **publishes**, not how consumers use it, and it can't vouch for data merely passed through, such as a supplier feed. One nobody executes rots faster than a wiki page, because people trust it more.

**Edge cases and exceptions:**

- **The producer is a SaaS vendor that won't sign anything.** Write a consumer-side contract, enforced at your own back door; a breach opens a vendor ticket.
- **The data already breaks the contract on day one.** Say some prices are `0.00` placeholders. Record that reality in v1 and tighten later with notice: someone may rely on `0.00` meaning "not priced yet".

### The Bitol Open Data Contract Standard

**In plain English:** ODCS is a shared template for data contracts. Every team fills in the same fields in the same YAML shape that any tool can read.

**The everyday analogy:** the shipping container. The contents vary wildly, but every crane, ship and lorry can lift the box because its size and corner fittings are standard. Where the analogy breaks: a container standard guarantees the box fits the crane. ODCS guarantees the contract is **readable**, not that its contents are true or its rules sensible.

You could invent your own YAML. You should not, for the same reason you use OpenAPI rather than a home-made REST description: tools, validators and other teams already speak the standard.

The **Open Data Contract Standard (ODCS)** is maintained by **Bitol**, a graduated project of the Linux Foundation AI & Data, under Apache 2.0. The current version is **v3.2.0, released on 2026-09-08**; v3.1.0 came out on 2025-12-08 and v3.0.0 on 2024-10-20. Its sibling, the **Open Data Product Standard (ODPS)**, is at v1.1.0 and describes a data product (a bundle of datasets, ports and contracts) rather than one dataset.

An ODCS document has a small number of top-level sections:

```mermaid
mindmap
  root((ODCS v3 contract))
    Fundamentals
      apiVersion kind id
      name version status
      domain and data product
      description purpose limitations usage
    Schema
      objects such as tables
      properties such as columns
      logical and physical types
      keys and classification
    Quality
      rules on a property
      rules on an object
      SQL and library metrics
    Servers
      where the data physically lives
    Service levels
      latency frequency retention
    Team and roles
      owners and approvers
      access roles
    Support
      channels and links
    Custom properties
      anything else, such as units
```

*The full example appears in the code section. The fields are deliberately boring; the value is that every team writes the same boring fields.*

Three ODCS ideas matter most in practice:

- **Logical and physical types are separate.** `price` is logically a `number` and physically `decimal(10,2)` in Azure SQL and in Delta. Consumers reason about the logical type; producers can change the physical one without breaking anyone, as long as the logical type holds.
- **Quality rules live next to the column they protect**, and can be simple metrics (`nullValues`, `duplicateValues`, `rowCount`), SQL queries with a threshold, or references to a library rule. Tools translate them into checks.
- **The version is semantic.** A patch is a typo in a description. A minor version adds an optional column. A **major** version is anything that can break a reader: removing or renaming a column, narrowing a type, changing units or meaning, or tightening a key.

Under ODCS, the dollars-to-cents change is unambiguously a **major** version: the logical meaning of `price` changed. The contract would have forced that conversation before the code merged.

#### Worked example: four changes, four version numbers

Kalpana's review classifies the pricing team's next proposals. The dangerous one looks harmless:

| Proposed change | Version | Why |
|---|---|---|
| Fix a typo in `purpose` | Patch | No query can notice |
| Add an optional `promo_code` column | Minor | Old queries ignore it |
| Allow a new market, `IE`, in the `market` pattern | **Major** | Every consumer with "US means USD, otherwise GBP" logic now prices Irish products in pounds |
| Store minor units in `price` | **Major** | Same column, same type, new meaning |

Widening allowed values feels additive, but any consumer that handles values exhaustively meets one it has never seen. (Ireland is hypothetical here.)

> **Boundary check:** ODCS is a **format**, not an engine. It runs no checks, and the version is only semantic if your CI makes it so: which changes count as major is a policy you must write down and encode.

**Edge cases and exceptions:**

- **Free-form custom properties.** One team writing `cents` instead of `minor_currency_unit` defeats the CI check. Keep a controlled vocabulary in the glossary file.
- **Retiring the deprecated column is its own major version.** Dropping `price` is v3.0.0, with its own notice, even though "everyone was told".

### Where a contract is enforced

**In plain English:** a contract matters only where something checks it. There are four natural checkpoints between the producer's code and a dashboard, and each sees a kind of break the others are blind to.

**The everyday analogy:** an airport. Check-in, bag drop, security and the gate each look for something different, and nobody thinks security makes check-in pointless. Where the analogy breaks: airport layers share one rulebook, while data checkpoints belong to different teams and tools, so their rules drift unless generated from one contract.

A contract with no enforcement point is a promise. OmniRetail enforces at four points, each catching a different failure:

| Point | Who runs it | What it catches | What it misses |
|---|---|---|---|
| **Producer CI** | the producing team's pipeline, on every pull request | schema changes that break the contract; contract version not bumped | value and meaning changes made through data, not code |
| **Ingestion** | Auto Loader or the CDC merge into bronze | new, missing or retyped columns arriving in files or events | anything that keeps the schema |
| **Quality gate** | Lakeflow pipeline expectations, GX or Soda between bronze and silver | invalid rows, out-of-range values, distribution shifts, duplicates | problems in columns nobody wrote a rule for |
| **Publication** | dbt model contracts and tests on gold | gold models drifting from what dashboards expect | upstream problems already absorbed into aggregates |

The pricing change would have been caught at the **first** point, because the producer's migration script changed how `price` was written and the contract test (described in the code section) compares a sample of new values with the contract's declared range and unit. It would certainly have been caught at the **third**, because a 100x jump in a category's median price is not subtle.

```mermaid
stateDiagram-v2
  [*] --> Draft: producer proposes contract
  Draft --> Active: owners and consumers approve
  Active --> Active: patch or minor version, compatible
  Active --> Proposed: producer needs a breaking change
  Proposed --> DualPublish: major version approved, both versions published
  DualPublish --> Deprecated: all known consumers migrated
  DualPublish --> DualPublish: consumers still reading the old version
  Deprecated --> Retired: notice period ends
  Retired --> [*]
```

*A breaking change becomes a period of dual publication, not a Tuesday-morning surprise. Lineage tells you when "all known consumers" is true.*

For the pricing team, contract v2.0.0 of `product_prices` adds `price_minor` (integer, minor units) and `price_unit`, while v1's `price` (major units) keeps being published for a 60-day notice period. Consumers migrate one by one; lineage shows who is still reading `price`; then v1 is retired.

#### Worked example: sixty days of dual publication

Kalpana posts the lineage count of `price` readers every Monday. The tail is slow (illustrative): seven of eleven moved in two weeks; finance moved on day 58, after an escalation.

```mermaid
sequenceDiagram
  participant PD as Pricing developer
  participant CI as Producer CI
  participant Kal as Kalpana, governance
  participant Lin as Lineage query
  participant Con as Consumer owners
  PD->>CI: Pull request changes the unit of price
  CI-->>PD: Fail, a unit change needs a major version
  PD->>Kal: Propose v2.0.0 with price_minor and dual publication
  Kal->>Lin: Who reads price today
  Lin-->>Kal: Eleven consumers
  Kal->>Con: Notice with the retirement date
  Con-->>Lin: Migrations appear as reads of price_minor
  Lin-->>Kal: Day 60, zero readers of price
```

> **Boundary check:** each checkpoint sees only what it is shown. Producer CI tests a **sample**: with no Home and Garden products in test data, the unit check has nothing to compare. Dual publication costs too: two columns kept consistent and a deadline someone must enforce.

**Edge cases and exceptions:**

- **A consumer that never migrates.** Extend once, with a named owner and a new date, or retire on schedule and accept that one break. "Deprecated forever" means two contracts forever.
- **A reader too rare for the window.** A 90-day query misses the once-a-year stock valuation. Query the full **395 days** of lineage and check read grants before retiring anything.

> **Mini-challenge:** Three months later another category moves to the new engine, this time by a configuration flag flipped in production at 11 PM, with no code change. The engine writes minor units into the deprecated `price` column, while `price_minor` stays correct. Which enforcement points fire?

<details><summary>Answer</summary>

Not **producer CI** (no pull request), not **ingestion** (same schema), and not even the **batch rule**, which measures `price_minor`. The humble row rule `legacy_price_consistent` saves you: every affected row fails, goes to quarantine and trips the rate alarm. A distribution rule protects only the column it measures; when two columns carry one fact, check them against each other.

</details>

### Schema drift: three kinds, three responses

**In plain English:** schema drift is the data changing shape or meaning without anyone asking you first.

**The everyday analogy:** a family recipe card passed between cooks. One adds "optional: a pinch of chilli" at the bottom (additive). Another tears off the line that says "two eggs", and the cake collapses (breaking structural). A third copies it perfectly, but their "cup" is a mug where the original meant a teacup (semantic). Where the analogy breaks: a cook can taste the batter; a pipeline tastes only through rules someone wrote.

"Schema drift" covers three very different things, and treating them alike is how platforms end up either brittle or blind.

| Kind | Example | Safe default |
|---|---|---|
| **Additive** | a new nullable column `promo_code` appears | accept into bronze, flag it, add to silver only when the contract's minor version adds it |
| **Breaking structural** | column dropped, renamed or narrowed; key changed | stop at ingestion; the producer must publish a major version |
| **Semantic** | same column, same type, new meaning or unit | only value checks can see it: ranges, distributions, reference comparisons |

On Databricks, the structural cases have built-in levers (Delta's own mechanics are in [Chapter 5](#de-delta-streaming)):

- **Auto Loader** infers and evolves schemas for files. Its schema evolution mode decides what a new column does: add it, rescue it into the `_rescued_data` column, fail the stream, or ignore it. Rescuing is the safe default for bronze: nothing is lost, and nothing unexpected reaches silver.
- **Delta schema enforcement** rejects writes whose columns do not match the table, unless you opt in to `mergeSchema`. In silver and gold, keep enforcement on and let the contract drive deliberate `ALTER TABLE` changes.
- **Type widening** in Delta 4.x lets a column widen (for example `INT` to `BIGINT`) without rewriting files, and from Delta 4.1 the automatic mode defaults to `always`. Widening is compatible for readers that use the logical type, but it is still a contract change you should see in review, not discover.
- **Spark 4's ANSI mode**, on by default, turns invalid casts and overflows into errors instead of silent nulls. That is a gift for data quality, and it is why a bronze-to-silver cast of a malformed price now fails loudly instead of becoming `NULL`.

Semantic drift gets no help from any of these. The cents change was perfectly valid `DECIMAL(10,2)`. Only a rule that knows what a sensible price looks like could stop it.

#### Worked example: week 1's supplier file, replayed

In week 1 ([the story](#de-story)), a marketplace supplier inserted `loyalty_points` between `discount_amount` and `tax_amount`, and a loader reading by **position** scrambled ninety days of discounts and tax. On the month-7 platform:

1. Auto Loader matches columns by header **name**, so discount and tax land correctly.
2. Rescue mode puts the unknown `loyalty_points` in `_rescued_data`, and an alert on the rescued share fires. Silver is untouched.
3. The consumer-side contract gets a minor version adding the column, and silver picks it up on purpose.

> **Boundary check:** rescue mode only helps if someone alerts on `_rescued_data`. Enforcement and ANSI mode catch **invalid** values, never valid-but-wrong ones, and none of these levers knows what a number means.

**Edge cases and exceptions:**

- **Files without a header row.** Positional reading turns an inserted column into silent semantic drift in every later column. Make headers a contract term; if you can't, check the column count and a value rule per column.
- **`mergeSchema` "just for this backfill".** Enabled on a silver write and never removed, it lets every later surprise into silver. Keep evolution options in bronze.

### Quality checks: six families of question

**In plain English:** a quality check is a question you ask the data before you trust it.

**The everyday analogy:** a hospital ward. A nurse checks each chart: is this temperature plausible? That is a row check. Swap the thermometers overnight for Fahrenheit ones, with a chart rule of "under 110", and every reading passes. Only the ward sister scanning the whole board sees every patient at 98 when last night they were all near 37. Where the analogy breaks: prices, unlike patients, legitimately move together in a clearance sale, so batch rules need the business calendar.

Quality rules are easier to write, and easier to cover completely, when you sort them by the question they answer:

```mermaid
mindmap
  root((Data quality checks))
    Completeness
      required columns not null
      expected row count
      every store reported
    Validity
      value ranges
      allowed values
      formats and patterns
    Uniqueness
      primary keys
      no duplicate events
    Consistency
      foreign keys resolve
      currency matches market
      totals reconcile with source
    Freshness
      latest commit age
      latest event time
    Distribution
      median and percentiles stable
      null rate stable
      category mix stable
```

*Row-level rules cover the first four families. Freshness and distribution are batch-level questions, and they caught nothing at OmniRetail because nobody had asked them.*

The distinction between **row-level** and **batch-level** checks decides where a rule can run:

- A **row-level** rule ("price between 0.01 and 10,000") is evaluated per record. It can drop or quarantine individual rows and let the rest through. Lakeflow expectations, dbt column tests and most GX and Soda checks are this kind.
- A **batch-level** rule ("this batch's median price per category is within 3x of the trailing 28-day median") needs the whole batch. It cannot drop one row; it can only pass or **stop** the batch. This is the rule that catches unit changes, double-loads and half-loads.

The cents change would have passed the row-level range rule for most products (a $24.99 hose at 2,499 is still under 10,000). It would have failed the batch-level distribution rule instantly. You need both kinds.

#### Worked example: one batch, both kinds of rule

Run the 23:05 micro-batch through each rule on its own:

| | Row rule only: price 0.01 to 10,000 | Batch rule: median within 3x of 28 days |
|---|---|---|
| Hose, 24.99 becomes 2,499.00 | Passes | Part of a median about 100x its baseline |
| Patio set, 249.00 becomes 24,900.00 | Fails, quarantined | Same |
| Silver afterwards | Cheap items at 100x, expensive items missing | Unchanged: last good prices |

The row rule alone is **worse** than none: a partial catch of a systematic problem, with a healthy-looking pass rate. Systematic problems need a batch rule.

> **Boundary check:** a distribution rule detects **change**, not **wrongness**. Data wrong from day one passes forever, and bad data that outlives the baseline window gets **adopted** by the trailing median. Keep a frozen reference for tier-1 columns.

**Edge cases and exceptions:**

- **The median hides a partial change.** If only 40% of a category switches to cents, the median barely moves. Add a rule on the share of rows whose value changed more than 10x since their previous version.
- **Small groups.** The gate ignores groups under 50 rows, so a product-by-product migration is never checked. The same "changed more than 10x" rule covers it.

> **Mini-challenge:** A retry bug loads Monday's sales file into bronze twice. Which of the six families fire?

<details><summary>Answer</summary>

**Uniqueness** fires: every key appears twice. **Completeness** fires only if your row-count rule has a **ceiling** as well as a floor. **Consistency** fires if you reconcile totals with the source. **Distribution** stays silent: doubling every row leaves every median unchanged. Give row counts a ceiling.

</details>

### The tools, and what changed in 2026

**In plain English:** four families of tool can run your rules. They differ in **where** they run and **what they can do** on failure; match each rule to a place that can act.

**The everyday analogy:** a car factory. Sensors on the line reject a bad part as it is fitted (pipeline expectations). A roaming inspector visits any line (GX Core). A signed spec sheet is checked at the gate (Soda). The road test checks the finished car (dbt on gold). Where the analogy breaks: a dbt data test runs **after** the model is written, so the table already holds the bad rows; the failure stops the models built on top.

**Lakeflow pipeline expectations.** In Lakeflow Spark Declarative Pipelines (formerly Delta Live Tables), `@dp.expect` records violations and keeps rows, `@dp.expect_or_drop` drops them and `@dp.expect_or_fail` fails the update; `expect_all` forms take a dictionary of rules. In SQL they are `CONSTRAINT ... EXPECT (...)` with `ON VIOLATION DROP ROW` or `FAIL UPDATE`. Pass rates land in the event log. This is OmniRetail's default for row rules between bronze and silver.

**Databricks data quality monitoring** (formerly Lakehouse Monitoring) adds two things expectations do not: **anomaly detection** on freshness and completeness at schema or catalog level, which learns when a table normally updates and how many rows it normally gets, and **data profiling** of a table over time. Use it as the smoke detector across hundreds of tables, not as the gate on a critical one.

**GX Core** is the open-source Great Expectations library, at **1.25.0** (Python 3.10 to 3.14, Apache 2.0): expectation suites validated against batch definitions, runnable anywhere Python runs. GX Cloud is the hosted product on top.

**Soda Core v4** reworked Soda around **data contracts**: YAML contracts verified with `soda contract verify`. The v4 line is licensed under the **Elastic License 2.0**, while the legacy v3 line (with the SodaCL checks language) stays Apache 2.0, last released as 3.5.6. Check that licence change with your legal team before you build on v4 inside a commercial platform.

**dbt tests and contracts.** dbt brings three different things, and teams often confuse them:

- **Data tests** (`not_null`, `unique`, `accepted_values`, `relationships`, plus your own SQL) run **after** a model builds, against the data.
- **Model contracts** (since dbt 1.5) check column names and data types **before** the model builds, and declare constraints that the platform may or may not enforce (`not_null` usually is; primary and foreign keys often are not). They work on table, incremental and (without constraints) view materialisations, not on Python models, materialized views or ephemeral models.
- **Unit tests** (since dbt 1.8) feed fixed input rows to a SQL model and compare its output with expected rows. They test **your logic**, not the data, and dbt Labs recommends running them only in development and CI.

The 2026 dbt landscape matters for planning:

- **dbt v2 is GA (2026-09-16).** The Rust engine that was called Fusion is now just "dbt" (free to use, proprietary licence), and an open-source distribution, "dbt OSS", is Apache 2.0. Install one or the other, not both, in the same environment; adapters download on demand.
- **dbt Core 1.12.8** is the maintained Python 1.x line. dbt Labs' suggested path is to upgrade to 1.12, check parsing with the v2 parser, then move.
- **Fivetran and dbt Labs completed their merger on 2026-06-01.** The practical question is commercial (platform pricing and roadmap); the open-source engine is unaffected.
- **Fabric is not on the v2 adapter list.** OmniRetail's gold models run on Databricks SQL, where `dbt-databricks` is GA on v2. Teams on Fabric Warehouse stay on dbt Core 1.x with the Microsoft-maintained `dbt-fabric` adapter, or use Fabric's own dbt job (GA since September 2026), until Fabric support appears in v2. Check the adapter list before you plan a v2 move.

#### Worked example: one home per rule

| Rule | Home | Action on failure |
|---|---|---|
| `price_minor` between 1 and 1,000,000 | Lakeflow expectation, bronze to silver | Row to quarantine |
| Category median within 3x | Write-audit-publish step | Stop the line |
| Finance extract median margin | GX Core in the extract job | Extract not sent |
| `fct_sales` names and types | dbt model contract | Model doesn't build |

> **Boundary check:** expectations exist only inside Lakeflow pipelines. GX reports, but acting is your code's job: forget the `raise` and you have a beautifully documented failure.

**Edge cases and exceptions:**

- **Warn-only expectations nobody reads.** Without an alert on each rule's pass rate, `@dp.expect` is a smoke detector with the battery out.
- **Keys that look enforced.** A dbt `primary_key` is often informational on a lakehouse; pair it with a `unique` test.

### Quarantine: let good data flow, hold bad data for a human

**In plain English:** when a few rows fail, set them aside with a note saying why, let the rest carry on, and make a named person deal with them before they go stale.

**The everyday analogy:** a sorting office. A parcel with a smudged postcode goes on the "needs attention" shelf and the van leaves on time; a whole sack addressed to the wrong city makes the van wait. Where the analogy breaks: a parcel on a shelf changes nobody's view of the world, but consumers see a world **without** the held row, so a held stock row makes a product look unavailable.

Dropping bad rows silently (`expect_or_drop` with nobody watching the metric) is how you lose 4% of the UK's orders without noticing. Failing the whole pipeline on one bad row is how a single malformed SaaS record blocks the 7:00 AM dashboard. **Quarantine** is the middle path: rows that fail go to a separate table with the reason, and an alert fires; rows that pass carry on.

A good quarantine table records, for every held row: the original payload, the rules it failed, the contract version in force, the source batch and commit version, and when it arrived. Then the row can be **fixed and replayed** through the same pipeline, which keeps silver idempotent.

```mermaid
sequenceDiagram
  participant B as bronze.product_prices
  participant G as Quality gate
  participant S as silver.product_prices
  participant Q as quarantine.product_prices
  participant O as Owner on call
  B->>G: micro-batch of 41,200 changed rows
  G->>G: row rules, range, currency, key
  G->>Q: 37 rows failing row rules, with reasons
  G->>G: batch rule, median price per category vs 28-day median
  alt batch rule fails
    G->>Q: whole batch held with reason scale_shift_100x
    G->>O: page, silver not updated, consumers keep last good data
  else batch rule passes
    G->>S: MERGE 41,163 good rows
    G->>O: notify if quarantine rate above 0.5 percent
  end
```

*Row failures are quarantined and the rest flows. A batch failure stops the line, because a 100x shift in a whole category is never a few bad rows.*

Two thresholds turn quarantine from a dumping ground into a control:

- **A quarantine-rate alarm.** If more than 0.5% of a batch is quarantined, something systematic is wrong; page the owner even though most data flowed.
- **An age limit.** Quarantined rows older than 24 hours escalate. A quarantine table nobody reads is just a slower way of dropping data.

For the price feed, OmniRetail chose to **stop the line** on batch failures and keep serving the last good prices. Stale-but-right beats fresh-but-wrong for prices. For a clickstream feed, the same team chose the opposite: quarantine and continue, because a few minutes of missing clicks hurts nobody.

#### Worked example: one held row's round trip

Of the 41,200 rows above, 37 failed row rules: about 0.09%, under the 0.5% alarm, so nobody is paged. Follow one (illustrative):

| Time | UK product 81234 |
|---|---|
| Mon 23:05 | Arrives with `currency = USD`, fails `currency_matches_market`, quarantined with reasons. Silver keeps its previous price |
| Tue 08:00 | The quarantine report reaches the pricing team: 37 rows, one rule, one new import screen |
| Tue 10:30 | Screen fixed, products re-saved; corrected rows pass and merge; held rows marked resolved |

The fix came from the **source**, through the same rules.

> **Boundary check:** quarantine is a **deferral**, not a fix. Consumers see gaps, invisible unless the dataset says "37 rows held". And it copies data, so access control, retention and privacy erasure must cover it too.

**Edge cases and exceptions:**

- **A replay that travels back in time.** A Monday price replayed on Wednesday must not overwrite Tuesday's newer price. The merge condition `s.effective_from >= t.effective_from` in the code section is that guard.
- **Everything fails one row rule.** If 100% of a batch fails because the source now sends `usd` in lower case, that is one systematic change: treat it as a batch failure.

> **Mini-challenge:** A small supplier sends 2,000 rows a day, and every day for a month 9 of them (0.45%) are quarantined for an unknown store code. The rate alarm is 0.5%. Does anyone find out?

<details><summary>Answer</summary>

The rate alarm never fires; the **24-hour age limit** escalates day one's rows on day two. But a small, **persistent** failure is as systematic as a spike, and it is how the "quarantine nobody read" war story began. Add a third trigger: the same rule failing for the same source three days running pages the owner, whatever the rate.

</details>

> **Interview tip:** When asked about data quality, name the *action* for each failure, not just the tool. "Rows quarantine with reasons, batches stop the line, and every quarantine has a rate alarm and an age limit" is a principal's answer; "we use Great Expectations" is not.

### Freshness and correctness: SLAs, SLOs and error budgets

**In plain English:** decide how fresh and trustworthy each key dataset must be, measure it constantly, and agree in advance how many misses are acceptable.

**The everyday analogy:** a railway punctuality target. A train that arrives on time at the wrong station shouldn't count as punctual, and a freshness SLI that counts unchecked data is that train. Where the analogy breaks: passengers notice a late train. Nobody notices stale data unless the screen shows its age.

[Chapter 7](#de-vector-pipelines) promised freshness per attribute for the vector index. The same vocabulary applies to every dataset:

- A **service level indicator (SLI)** is a measurement: "minutes between now and the latest commit to `gold.fact_sales` that **passed all checks**".
- A **service level objective (SLO)** is a target for that measurement over a window: "yesterday's sales are complete and checked by 06:30 on 99% of days in a quarter". That allows about one late morning a quarter: the **error budget**.
- A **service level agreement (SLA)** is the promise to a consumer, with consequences, usually looser than the internal SLO so you have room to recover.

The word that matters in the SLI is **checked**. The month-7 dashboard was fresh: it updated at 06:12. It was not correct. A freshness SLO that counts unchecked data as fresh rewards publishing garbage on time. OmniRetail's tiles now show the time of the last **checked** commit, and a failed gate makes the tile amber rather than silently showing old numbers as if they were new.

Measure freshness and completeness centrally (the code section has a small SLI table and query), and use anomaly detection to watch the long tail of tables that have no explicit SLO yet. Orchestrators help too ([Chapter 3](#de-adf-orchestration) compares them): Airflow 3 removed task SLAs and replaced them with **Deadline Alerts**, and Lakeflow Jobs can alert on run duration and failure. Alerting on the job is not the same as an SLO on the data, though: a job can succeed on time and publish nothing.

#### Worked example: spending the error budget on purpose

"Checked by 06:30 on 99% of days in a quarter" gives 1% of about 91 days: **0.91 days**, roughly one late morning a quarter. In week 2 (illustrative), a gate holds the morning's `fact_sales` build at 06:05 for a suspected scale shift: a genuine clearance event missing from the calendar. The owner approves at 06:50, and the tile stays amber until then. The budget is spent, and rightly: a late, correct dashboard costs one amber morning; a punctual, wrong one cost month 7. The policy mechanics are in [Error budgets: a spending allowance](#sre-slos/h-error-budgets-a-spending-allowance).

> **Boundary check:** "checked" is only as good as the checks, and fresh-and-checked against weak rules is still garbage on time.

**Edge cases and exceptions:**

- **Two markets, two clocks.** 06:30 in London is 01:30 in New York. State the time zone.
- **Daily tables and a rolling lag.** "Minutes since the last checked commit" suits tables that update all day. For a once-a-day table it grows past the target every afternoon, so measure it once, at the deadline (see the note under the SLI code).

### Lineage: the family tree of every column

**In plain English:** lineage is a map of where each table and column gets its data and where that data goes next: upstream for debugging, downstream for safe change.

**The everyday analogy:** the plumbing in an old block of flats. Before turning off the water, you need to know who shares the pipe. Unity Catalog draws the pipes inside the building; the ones leaving for next door (PostgreSQL, Snowflake, Fabric) nobody drew, and they flood someone else's kitchen. Where the analogy breaks: pipes are drawn from plans, but lineage is **observed** from what actually ran, so a job that hasn't run inside the window isn't on the map.

Lineage answers two questions: **"where did this number come from?"** (upstream, for debugging) and **"what breaks if I change this?"** (downstream, for impact). In month 7, the second question took four hours. It should take one query.

There are three ways to get lineage, and a platform of OmniRetail's shape needs all three:

- **Captured by the engine.** **Unity Catalog** records lineage automatically, down to **column level**, for Spark DataFrame and SQL workloads, across every workspace attached to the metastore. It covers notebooks, jobs, Lakeflow pipelines, dashboards and model serving, and you can query it in the system tables `system.access.table_lineage` and `system.access.column_lineage`, which keep a rolling **395 days**. Limits to know: lineage is not kept across table renames, RDD-based code is not captured, and UDFs get table-level lineage only. Impact analysis in the UI is Beta (November 2026).
- **Emitted by tools, in an open format.** **OpenLineage** is an LF AI & Data graduated standard (latest release 1.55.0) that describes lineage as **runs** of **jobs** reading and writing **datasets**, extended with facets for schema, quality results and more. Airflow emits it through the `apache-airflow-providers-openlineage` provider; open-source Spark emits it through `OpenLineageSparkListener`; dbt and many other tools have integrations. Events go to any compatible backend. Marquez, the reference implementation, has not had a release since 0.50.0 in October 2024, so treat it as a development tool, not your production catalogue.
- **Captured by the SaaS platform.** **Microsoft Fabric** shows item-level lineage for workspaces (which pipeline feeds which lakehouse feeds which semantic model) in the **OneLake catalog**, alongside domains, endorsement and governance insights.

Lineage breaks where the worlds meet. OmniRetail's gaps were all at the edges: the loyalty job writing to PostgreSQL, the finance extract to Snowflake and the semantic models in Fabric. Unity Catalog's **external lineage** API (Public Preview) registers edges to systems Databricks does not run. Databricks' docs do not cover the OpenLineage Spark listener, so use Unity Catalog's native lineage there and OpenLineage around it.

```mermaid
flowchart LR
  subgraph srcs["Sources"]
    SQL["Azure SQL Database<br/>ProductPrices"]
    PG["Azure Database for PostgreSQL<br/>loyalty"]
  end
  subgraph dbx["Azure Databricks with Unity Catalog"]
    Br["bronze.product_prices"]
    Si["silver.product_prices"]
    Go["gold.fact_sales"]
    Bonus["Loyalty bonus job"]
  end
  subgraph fab["Microsoft Fabric"]
    SM["Semantic model<br/>executive dashboard"]
    Cat["OneLake catalog<br/>domains and endorsement"]
  end
  Search["Azure AI Search<br/>products-v2"]
  SQL --> Br --> Si --> Go
  Si --> Search
  Si --> Bonus -->|"external lineage edge"| PG
  Go -->|"mirrored catalog"| SM
  SM --> Cat
```

*Unity Catalog sees everything inside the Databricks box automatically. The edges that leave the box are the ones you must register, or a change will surprise you there first.*

The month-7 question, "who reads `silver.product_prices.price`?", is now a column-lineage query (shown in the code section) plus the registered external edges. It returns eleven consumers in under a second.

#### Worked example: how the eleven were found

In month 8 the "who reads `price`?" query returns eleven consumers, found three ways (illustrative split):

| Found by | Count | Examples |
|---|---|---|
| Column lineage | 7 | The `products-v2` sync, `gold.fact_sales`, the forecasting feature table |
| Table lineage only | 2 | A promotion notebook using a Python UDF; an ad hoc analyst notebook |
| Registered external edges | 2 | The loyalty job into PostgreSQL, the finance extract into Snowflake |

In month 7 the last row took hours of asking around; the middle row is the UDF limit at work.

> **Boundary check:** lineage records what **ran**, not what was **meant**. A `SELECT *` into a staging table creates edges to every column and overstates the blast radius.

**Edge cases and exceptions:**

- **Renames break the chain.** Lineage isn't kept across table renames, so a renamed tier-1 table looks brand new with no consumers. Don't rename tier-1 tables; put views in front if you must.
- **Shares and exports.** Delta Sharing recipients and BI extracts take a copy out of sight. Register each one as a consumer with an owner.

> **Try this yourself:** Pick your most important silver table and run the column-lineage query from the code section for its most critical column. Then ask its owner to list consumers from memory. The difference between the two lists is your lineage gap.

### Purview data governance is retiring: what it means and where to move

**In plain English:** Microsoft is retiring the governance half of Purview (catalogue, data map, glossary tooling) and keeping the security half (labels, DLP, audit). Whatever lives in the governance half needs a new home before 2027-11-12.

**The everyday analogy:** your bank is closing your local branch. The cash machine stays, but the safe-deposit boxes must be emptied by a date, and nobody will carry them for you. Where the analogy breaks: the bank knows which boxes are yours. Purview's inventory lists what is **stored**, not what anyone **uses**, so the real work is finding what still matters.

On **2026-11-12**, Microsoft announced the retirement of **Microsoft Purview data governance**: the **Unified Catalog**, the **Data Map**, workflows and classic Azure Purview governance. The terms:

- **No new Purview data governance accounts** can be created.
- Existing capabilities are in **maintenance mode** until **end of support on 2027-11-12**. Expect fixes, not features.
- Microsoft is consolidating data governance in **Microsoft Fabric**, with the **OneLake catalog** as the foundation.
- **Purview's data security and compliance features are not affected**: sensitivity labels, classification for protection, data loss prevention, audit and compliance tooling stay.

In practice, "retiring" means three things for a data platform:

1. **Stop investing.** No new sources, glossary hierarchies or processes in the Unified Catalog or Data Map; every hour there is migration work later.
2. **Inventory what you have.** OmniRetail's Purview held scans, a 380-term glossary, 40 critical data elements, 14 data products, some quality rules and lineage pushed from Azure Data Factory. Each needs a new home or a decision to drop it.
3. **Move by capability, not by tool.** No single product replaces all of it, and each capability has a natural owner close to the data.

| Purview capability | OmniRetail's new home | Notes |
|---|---|---|
| Technical metadata and scans for Databricks data | **Unity Catalog** | already the source of truth; nothing to scan |
| Lineage inside Databricks | **Unity Catalog lineage** and system tables | column level, automatic |
| Lineage for Airflow, dbt and other tools | **OpenLineage** events into the chosen catalogue | open format survives the next tool change |
| Fabric items, domains, endorsement | **OneLake catalog** (Govern) | Microsoft's stated foundation |
| Cross-platform discovery for business users | OneLake catalog, with Unity Catalog published to Fabric as a mirrored catalog (Beta) | check the Beta's limits before relying on it |
| Business glossary, critical data elements | **ODCS contracts and a glossary file in Git**, surfaced through tags in Unity Catalog and descriptions in the OneLake catalog | the contract is the portable source |
| Data products and domains | **ODPS** descriptions in Git, mapped to Fabric domains and Unity Catalog catalogs | |
| Data quality rules | **contract rules** executed by Lakeflow expectations, GX or Soda | rules move from the catalogue to the pipeline |
| Classification, labels, DLP | **stay in Purview** | not part of the retirement |

```mermaid
gantt
  title Leaving Purview data governance before end of support
  dateFormat YYYY-MM-DD
  axisFormat %b %Y
  section Decide
  Freeze new Purview governance work      :milestone, m1, 2026-12-01, 0d
  Inventory scans, glossary, CDEs, rules  :a1, 2026-12-01, 30d
  section Rehome
  Glossary and CDEs into ODCS in Git      :a2, after a1, 60d
  OpenLineage for non-Databricks tools    :a3, after a1, 75d
  OneLake catalog domains and endorsement :a4, after a1, 90d
  Quality rules into pipeline gates       :a5, after a2, 60d
  section Run in parallel
  Both catalogues, compare answers        :a6, after a4, 90d
  section Exit
  Decommission governance account         :milestone, m2, 2027-08-31, 0d
  End of support                          :milestone, m3, 2027-11-12, 0d
```

*Nine months of work with a ten-week buffer before end of support. The buffer is for the surprise you have not found yet.*

#### Worked example: Kalpana's inventory triage

Kalpana sorts every Purview asset with one test: **has anyone made a decision with this in the last year?** (Splits illustrative.)

| Asset | Decision | New home |
|---|---|---|
| 380 glossary terms | Keep about 140; drop duplicates and orphans | Glossary file in Git, linked from contracts |
| 40 critical data elements | Keep all | `criticalDataElement: true` in each ODCS contract |
| Lineage pushed from Azure Data Factory | Regenerate | External lineage edges generated from `etl.ingestion_control` |

The last row is the elegant one: since [Chapter 3](#de-adf-orchestration), all 500 source tables load from `etl.ingestion_control`, so the source-to-bronze edges already exist as rows. A small job registers each as an external lineage edge (a Public Preview API: check its current shape).

> **Boundary check:** the retirement covers **governance**, not **security**: don't rip out labels, DLP or audit in the rush. Maintenance mode means the tools keep working until end of support, so switch nothing off before its replacement has run in parallel; just build nothing new there.

**Edge cases and exceptions:**

- **Hidden dependencies.** If any labelling of Azure data sources relies on Data Map scans, confirm with Microsoft what happens to it.
- **Audit evidence.** If auditors accepted Purview screens as evidence of a control, export dated snapshots before decommissioning.

> **Watch out!** "We'll move everything to the OneLake catalog" is not a plan for a platform that is mostly Databricks. The OneLake catalog governs Fabric items; Unity Catalog governs Databricks assets. OmniRetail's answer is both, joined by OpenLineage and by contracts in Git that neither tool owns. The Enterprise Architecture track's [Classification and lineage: labels and the family tree](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree) explains why that separation is healthy.

### Data FinOps: where the $60K goes

**In plain English:** data FinOps means every unit of compute has an owner, a purpose and a guard that stops waste growing back.

**The everyday analogy:** a shared house with one electricity meter and a doubled bill. Fit a meter per room (tags), timers on the heaters (auto-stop), and wash on the cheap night tariff (spot). Where the analogy breaks: a cheap tariff doesn't cut your power mid-wash, but spot capacity can be taken back at short notice.

[Chapter 6](#de-warehouse-showdown) found the three biggest leaks behind OmniRetail's $60K monthly compute bill: a Snowflake X-Large warehouse left running, full scans because pruning failed, and all-purpose clusters running scheduled jobs. This chapter turns those findings, and the rest of the bill, into a plan with owners. Swati's breakdown of the month-5 baseline uses Chapter 6's six slices (illustrative). The "planned work" slice includes the $6.5K a month of nightly re-embedding that [Chapter 7](#de-vector-pipelines) later replaces:

```mermaid
pie title The month-5 compute bill of 60K dollars, by cause
  "Snowflake X-Large warehouse, auto-suspend off" : 14
  "Databricks all-purpose clusters running scheduled jobs" : 17
  "Full scans on fact_sales, pruning fails" : 9
  "Fabric scaled F64 to F128 after throttling" : 8
  "Idle dev SQL warehouses, no auto-stop" : 5
  "Planned work, incl. 6.5K nightly re-embedding" : 7
```

*Every slice is a decision someone made once and nobody revisited. FinOps is the habit of revisiting.*

Data FinOps has its own levers, on top of the general Azure ones (reservations, savings plans, right-sizing) covered in [Cost optimisation architecture](#az-cost).

**Job compute, not all-purpose compute.** An all-purpose cluster is for people: interactive and kept warm. A jobs cluster lives for one run, and jobs compute is billed at a lower rate than all-purpose (check the pricing page). A scheduled job on an all-purpose cluster pays the interactive rate and usually the idle time too. A **cluster policy** allowing only job clusters for scheduled work closes the leak.

**Spot capacity for fault-tolerant batch.** Azure Spot VMs are discounted spare capacity that can be evicted at short notice. Spark survives losing **workers** (it recomputes partitions) but not the **driver**, so use an on-demand driver and spot workers with fallback. Avoid spot for latency-critical streaming and for jobs with one huge final stage.

**Photon where it pays.** Photon is Databricks' vectorised C++ engine. It is always on for serverless compute and SQL warehouses; on classic compute it is on by default in the UI, but through the API you must set `runtime_engine` to `PHOTON` yourself. Photon speeds up scan-, join- and aggregation-heavy SQL and DataFrame work. It does nothing for Python UDFs, RDD code or stateful streaming (it falls back to Spark), and it brings no gain for queries under about two seconds. Photon compute is billed differently from standard compute, so check the pricing page and **measure**: enable it per job, compare cost per successful run for a week, keep it where the run is cheaper, not just faster.

**Serverless for spiky and short work.** Serverless jobs, notebooks and SQL warehouses start in seconds and stop when idle. You give up control (no custom VM types or spot), and costs appear as serverless usage, tagged through the platform's usage and budget policies (check the current names). Serverless notebooks default to a 2.5-hour timeout. Long, steady batch is often cheaper on tuned job clusters with spot.

**Snowflake warehouse policies.** The finance team's Snowflake account follows the same logic with different names: a warehouse should **auto-suspend** after a short idle period and auto-resume on demand, be sized for its workload rather than for the worst query, have **statement timeouts**, and sit under a **resource monitor** that notifies and then suspends at a credit quota. Exact parameter names and defaults are in the Snowflake docs; check them before you copy the sample in the code section.

**Fabric capacity discipline.** A Fabric F SKU is a pool of capacity units (CUs), from F2 up to **F8192**, billed per second with a one-minute minimum and **pausable**. Two mechanics change how you plan it:

- **Bursting and smoothing.** An operation can use more than the SKU provides for a short time; its usage is then smoothed over future 30-second timepoints. Interactive operations are smoothed over 5 to 64 minutes, **background operations over 24 hours**, and almost all Warehouse operations count as background.
- **Throttling by overage.** Up to 10 minutes of future capacity used up: no throttling. 10 to 60 minutes: new interactive jobs are delayed 20 seconds. 60 minutes to 24 hours: new interactive jobs are rejected. Over 24 hours: all new requests are rejected. Running jobs are never throttled, and pausing a capacity bills the accumulated overage immediately.

A capacity sized for the peak idles all day; one sized for the average throttles at 7:00 AM. OmniRetail runs **separate production and development capacities**, pauses development out of hours, moves background refreshes away from the dashboard window and watches carryforward before scaling. On-demand billing and F0 capacity are **preview**: evaluate, do not plan production on them.

**Chargeback tagging: no owner, no compute.** None of the levers above sticks unless someone owns each line of the bill. OmniRetail's tag standard has four required keys: `cost_center`, `owner_team`, `data_product` and `env`. They are enforced, not requested:

- Databricks **cluster policies** make the tags mandatory on every classic cluster and job; serverless usage is tagged through the platform's usage and budget policies. Tags flow into `system.billing.usage`, which is the source for chargeback.
- Azure Policy requires the same tags on resource groups and inherits them onto resources, as described in [Tagging and cost allocation](#ea-finops/h-tagging-and-cost-allocation-walls-first-sticky-notes-second).
- Fabric capacities are assigned per environment and domain, so capacity cost maps to owners by workspace.
- Snowflake warehouses are per team, with query tags for finer attribution.

Start with **showback** (each team sees its own bill) for two months, then move to **chargeback** once the numbers are trusted. [Showback vs chargeback](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars) covers the organisational side; the target here is concrete: **untagged spend under 5%**.

#### Worked example: how a 05:00 load slows a 07:00 dashboard

Fabric smoothing is the most misread lever. Before the month-5 review, on `fcomnibiprod` at F64 (timings illustrative):

1. A 04:30 Warehouse load bursts well above F64. Warehouse work is **background**, so it is smoothed over the next **24 hours**: the capacity looks fine at 05:30, but the cost has only been spread forward.
2. The next load starts while yesterday's is still being paid off, and the 7:00 AM dashboard's interactive queries land on top.
3. Past **10 minutes** of future capacity used, new interactive jobs wait 20 seconds; past **60 minutes**, they are rejected.
4. Scaling to F128 hid the problem at twice the capacity. The real fix was moving background loads out of the dashboard window and watching carryforward: line 4 of the walk-down.

> **Boundary check:** FinOps removes **waste**, not necessary cost. The cheapest compute is the job you stop running: Chapter 7's incremental pipeline saved more than spot, Photon and serverless together.

**Edge cases and exceptions:**

- **Spot eviction at the worst moment.** Losing workers in a huge final shuffle forces recomputation; such jobs opt out of spot.
- **Tags with typos.** `finance`, `Finance` and `fin` are three cost centres to a billing query. Allowlist `cost_center` from a master list, as the policy already does for `env`.

> **Mini-challenge:** At 4:00 PM the development Fabric capacity starts rejecting interactive queries. An engineer suggests pausing and resuming it "to clear the backlog". What happens?

<details><summary>Answer</summary>

Pausing bills the accumulated overage immediately and stops anything running (check the current docs for the exact behaviour). It treats the symptom. Find what built the overage, usually a large background job smoothed across the day, and move or shrink it; if development genuinely needs more, that is a sizing request, not a pause button.

</details>


### The $60K walk-down

**In plain English:** a walk-down is a ledger from today's bill to a target: one line per change, each with an owner, an effect and a guard.

**The everyday analogy:** "I'll lose ten kilos" is a wish; "I stop buying biscuits" is a plan with a guard, because the empty cupboard enforces it when willpower doesn't. Where the analogy breaks: the business adds workloads mid-walk-down, which is why growth gets its own line.

With owners and tags in place, Swati and Vrushali build the walk-down. Every lever maps to one of Chapter 6's slices. Lines 1 to 5 are Chapter 6's quick wins and policies, which took the run rate to about $27K; lines 6 to 10 come later. Every number is illustrative, and every line has an owner and a check that proves it held:

| # | Lever | Chapter 6 slice | Owner | Monthly effect | How it is held |
|---|---|---|---|---|---|
| | **Month-5 baseline** | | | **$60.0K** | |
| 1 | Snowflake X-Large: auto-suspend on, right-sized, resource monitor | Snowflake X-Large ($14K) | finance data lead | −$11.0K | resource monitor alerts, warehouse settings in code |
| 2 | Scheduled jobs moved from all-purpose to job compute | All-purpose clusters ($17K) | Vrushali | −$8.0K | cluster policy blocks all-purpose for jobs |
| 3 | Filters rewritten, liquid clustering and predictive optimization restore pruning | Full scans ($9K) | Vrushali | −$6.0K | bytes scanned per query tracked |
| 4 | Fabric back from F128 to F64 (`fcomnibiprod`), background loads moved off the dashboard window | Fabric F64 to F128 ($8K) | Shubhangi | −$4.0K | carryforward chart, scale-up needs a ticket |
| 5 | Dev SQL warehouses: auto-stop limits, classic ones moved to serverless | Idle dev warehouses ($5K) | Vrushali | −$4.0K | warehouse settings in code, weekly drift check |
| | **After Chapter 6** | | | **$27.0K** | |
| 6 | Incremental vector pipeline replaces nightly re-embed | Planned work ($7K, incl. $6.5K re-embedding) | Abhay | −$6.1K | tokens per day alert |
| 7 | Spot workers with on-demand driver for batch | All-purpose clusters ($17K) | Vrushali | −$1.5K | policy default, opt-out by exception |
| 8 | Photon kept only where cost per run fell | All-purpose clusters ($17K) | Vrushali | −$0.4K | per-job comparison, reviewed quarterly |
| 9 | Serverless for ad hoc and short jobs, net of new serverless spend | All-purpose clusters ($17K) | Vrushali | −$0.3K | serverless usage by tag |
| 10 | Zombie jobs and clusters found through untagged spend | All-purpose clusters ($17K) | Swati | −$0.7K | untagged spend under 5% |
| | Growth against forecast: new Fabric workloads and a second chatbot | | product owners | +$6.0K | forecast reviewed monthly |
| | **Target** | | | **$24.0K** | |

*Levers total −$42.0K and growth adds $6.0K: $60.0K − $42.0K + $6.0K = $24.0K. What is left by slice: Snowflake $3.0K for the UK close, jobs $6.1K, scans $3.0K, Fabric $4.0K at F64, dev warehouses $1.0K, planned work $0.9K, plus $6.0K of growth.*

Two rules keep a walk-down honest. First, **count savings against a forecast, not just last month**: the business added Fabric workloads and a second chatbot during the same quarter, and those are growth, not failure, which is why they get their own line. Second, **put a guard on every line**. A saving without a guard is a one-off clean-up that grows back in a quarter.

#### Worked example: five levers, one slice, no double counting

Five lines attack the $17K all-purpose slice, and each is measured against the bill **after** the one before:

| Lever | Slice afterwards |
|---|---|
| Start | $17.0K |
| Line 2, jobs to job compute | $9.0K |
| Line 7, spot workers | $7.5K |
| Line 8, Photon where cheaper | $7.1K |
| Line 9, serverless, net | $6.8K |
| Line 10, zombies switched off | **$6.1K** |

Spot saves only $1.5K because it applies to what line 2 left, and only to workers. Savings on one slice compound; measure them in order, or five teams claim the same dollar.

> **Boundary check:** the numbers are illustrative and at list price. A walk-down measures the bill, not the value: cutting a job finance relied on "saves" money until the month-end close fails.

**Edge cases and exceptions:**

- **Savings that just move.** Ad hoc work moved to serverless grows the serverless line, which is why line 9 is "net". Always count the receiving line.
- **Growth that hides savings.** The total can rise while every guard holds. Report unit costs, such as compute per million orders, next to the total.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Contracts:** for every dataset that crosses a team boundary and that someone would page about. Start with tier-1 sources (prices, orders, customers, inventory) and the gold tables behind executive reporting. OmniRetail started with 40 tables, not 4,000.
- **Quality gates with quarantine:** between bronze and silver for every source you do not control, and on gold tables that feed money decisions, customers or regulators.
- **Batch-level distribution checks:** on any numeric column whose unit or scale could change upstream (prices, quantities, weights, currencies, percentages) and on row counts of every feed.
- **Lineage at column level:** wherever a change could be breaking and consumers are many, which in practice means silver and gold.
- **FinOps tagging and chargeback:** as soon as more than one team spends from the same platform. Showback first.

### When NOT to use it

- **Contracts on exploratory or team-private data.** Contracts cost maintenance; spend it where a break hurts someone else.
- **Gates that duplicate each other.** The same null check in the producer's CI, in Lakeflow, in GX and in dbt is four places to update and four alerts for one problem. Assign each rule to one enforcement point.
- **`expect_or_fail` on noisy, low-value feeds.** Failing the clickstream pipeline because 0.1% of events lack a user agent stops data everyone needs to protect a field nobody uses. Quarantine or warn instead.
- **Chargeback before the numbers are trusted.** Charging teams for an allocation they believe is wrong creates arguments, not savings. Showback until disputes stop.
- **Spot for latency-critical streaming**, and **Photon by default without measuring**.

### Hard boundaries and costs

- **Schema checks cannot see meaning.** Only value and distribution rules catch unit and semantic changes, and only if someone wrote them. Contracts make the meaning explicit; they do not enforce it by themselves.
- **Batch gates add latency and need history.** A distribution check needs a baseline (OmniRetail uses a trailing 28 days) and adds seconds to each micro-batch. A new feed has no baseline for its first weeks; use static ranges until it does.
- **Thresholds drift into noise.** A rule that fires daily gets muted; review alert volumes monthly.
- **Lineage has edges it cannot see.** Unity Catalog does not keep lineage across renames or capture RDD code, its system tables keep 395 days, and anything outside the platform appears only if someone registers it. Treat lineage as very good evidence, not proof.
- **dbt constraints may not be enforced.** Model contracts check names and types before a build; `primary_key` and `foreign_key` constraints are often informational on lakehouse platforms. Test them as well.
- **Licences changed in 2025–2026.** Soda Core v4 is under Elastic License 2.0; the full dbt v2 binary is proprietary (free) while dbt OSS is Apache 2.0. Check both with legal before you embed them in a product you sell.
- **Purview governance has a hard date.** End of support is 2027-11-12, and no new governance accounts can be created now. Anything you build there before you leave is migration work.
- **Fabric throttling is delayed, not immediate.** Smoothing hides overuse until carryforward accumulates, and then interactive work is delayed or rejected. Pausing a capacity bills the accumulated overage at once.

| Anti-pattern | What it looks like | The fix |
|---|---|---|
| Wiki contracts | a page that says "price is in dollars" | ODCS in Git, executed in CI and in the pipeline |
| Schema-only quality | type and column checks, no value rules | add validity and distribution rules for every critical column |
| Silent drop | `expect_or_drop` with no metric review | quarantine table, quarantine-rate alarm, age escalation |
| Fail on everything | one bad row stops the 7:00 AM dashboard | row rules quarantine, batch rules stop the line |
| Fresh but wrong | tiles show refresh time, not check status | SLIs measure the last **checked** commit |
| Catalogue as the gate | quality rules live only in the governance tool | rules live in contracts and run in pipelines; catalogues display results |
| Tag by request | "please tag your clusters" | cluster policies and Azure Policy make tags mandatory |

> **Mini-challenge:** A nervous team proposes "defence in depth": every rule in the `product_prices` contract runs in producer CI, Lakeflow, GX and dbt, and any failure anywhere fails everything. Which anti-patterns is that?

<details><summary>Answer</summary>

**Gates that duplicate each other** plus **fail on everything**. Four copies drift apart, one bad value raises four alerts, and any noisy copy blocks the 7:00 AM dashboard. Real defence in depth uses **different** checks at different layers. Layers should overlap in what they **protect**, not in what they **check**.

</details>

## Tool and architecture showdown

### Quality tools

| | Lakeflow expectations | GX Core 1.25 | Soda Core v4 | dbt tests and contracts |
|---|---|---|---|---|
| Where it runs | inside a Lakeflow pipeline | any Python process, including Spark | CLI or Python against a data source | in the dbt build, on the warehouse |
| Row-level actions | warn, drop, fail | validate and report; act in your code | verify and report | test fails the build step |
| Batch and distribution checks | via an aggregate dataset with `expect_or_fail` | yes, rich expectation library | yes, in the contract language | custom SQL tests |
| Contract-first | no, rules in code | suites, not ODCS | yes, YAML contracts | model contracts on gold models |
| Results stored | pipeline event log | validation results, data docs | Soda outputs, Soda Cloud if used | dbt artifacts |
| Licence | part of Databricks | Apache 2.0 | Elastic License 2.0 (v4) | dbt OSS Apache 2.0; dbt proprietary, free |
| OmniRetail uses it for | row rules bronze to silver | batch rules on non-Lakeflow feeds | not adopted (licence review pending) | gold model contracts and unit tests |

```mermaid
quadrantChart
  title Quality tools by where they act and how they are defined
  x-axis Checks after the fact --> Gate in the pipeline
  y-axis Rules in code --> Rules in a contract file
  quadrant-1 Contract-driven gates
  quadrant-2 Contract-driven reports
  quadrant-3 Code-driven reports
  quadrant-4 Code-driven gates
  Lakeflow expectations: [0.85, 0.3]
  GX Core: [0.6, 0.35]
  Soda Core v4: [0.65, 0.85]
  dbt data tests: [0.4, 0.55]
  dbt model contracts: [0.75, 0.7]
  Data quality monitoring: [0.15, 0.2]
```

*There is no single winner. Pick one tool per enforcement point and generate its rules from the ODCS contract where you can.*

### Lineage and catalogue options

| Need | Unity Catalog | OpenLineage plus a backend | OneLake catalog | Purview Data Map |
|---|---|---|---|---|
| Databricks lineage, column level | native, automatic | possible, not documented on Databricks | via mirrored catalog, item level | scan-based, retiring |
| Airflow, dbt and other tools | external lineage API (Preview) | native events | no | push from some tools, retiring |
| Fabric items | publish to Fabric (Beta) | depends on tool | native | partial, retiring |
| Governance features | tags, ABAC, classification, monitoring | none, it is a format | domains, endorsement, insights | glossary, CDEs, data products, retiring |
| Long-term direction | strategic for Databricks | open standard | Microsoft's governance foundation | end of support 2027-11-12 |

### Compute cost levers

| Workload | Default choice | Why |
|---|---|---|
| Scheduled batch ETL, tolerant of retries | job compute, spot workers, on-demand driver, Photon if measured cheaper | lowest rate, no idle time |
| Short or spiky scheduled jobs | serverless jobs | no start-up or idle cost |
| Interactive engineering | all-purpose cluster with short auto-termination, or serverless notebooks | people need warm compute; nobody needs it overnight |
| BI and ad hoc SQL | serverless SQL warehouse with auto-stop | Photon always on, scales to zero |
| Streaming with tight latency | on-demand job compute, no spot | eviction costs more than it saves |
| Fabric workloads | right-sized F SKU per environment, dev paused, background work off peak | smoothing and throttling reward predictable load |
| Snowflake | per-team warehouses, auto-suspend, resource monitors | idle warehouses are the classic leak |

```mermaid
flowchart TD
  W["A new workload<br/>needs compute"] --> I{"A person waiting<br/>on results?"}
  I -->|"yes"| Int["Serverless notebook or SQL,<br/>or all-purpose with auto-stop"]
  I -->|"no"| L{"Latency target<br/>under a minute?"}
  L -->|"yes"| Str["On-demand job compute,<br/>no spot"]
  L -->|"no"| D{"Runs longer than<br/>about an hour, steadily?"}
  D -->|"no"| Srv["Serverless job"]
  D -->|"yes"| Job["Job compute, spot workers,<br/>on-demand driver"]
  Job --> P{"Mostly SQL and<br/>DataFrame work?"}
  P -->|"yes"| Ph["Try Photon, keep it<br/>if cost per run falls"]
  P -->|"no, Python UDFs"| NoPh["Standard engine"]
```

*Every path ends with a tag policy. Compute without an owner is not an option on the menu.*

> **Mini-challenge:** a new SaaS returns feed lands through Auto Loader in a Lakeflow pipeline. The rule: a refund never exceeds its original order line. Which tool, and what action on failure?

<details><summary>Answer</summary>

A row-level consistency rule that joins to silver orders, so a Lakeflow expectation with quarantine. The trap is timing: a return can arrive before its order. Quarantine "order not yet seen" under its own reason and replay it automatically when the order lands; only refunds that exceed a known order go to the owner.

</details>

## Production code and pipeline blueprints

Everything below runs with managed identities: Lakeflow pipelines and jobs use Unity Catalog permissions and the workspace's access connector, and nothing stores a password ([Managed identities and Key Vault](#sec-managed-identity)).

### 1. The ODCS contract for product_prices (v2.0.0)

This is the contract the pricing team publishes after the incident, in its repository next to the pricing engine's code. Field names follow ODCS v3; shape only — check the v3.2.0 JSON schema for exact spellings before you validate against it.

```yaml
apiVersion: v3.2.0
kind: DataContract
id: omni-merchandising-product-prices
name: product_prices
version: 2.0.0                      # major: price_minor added, unit made explicit
status: active
domain: merchandising
dataProduct: product-catalogue
tenant: omniretail
description:
  purpose: >
    Current list price per product and market, for analytics, search filters
    and loyalty accrual.
  limitations: >
    List price only. Not the price a customer paid; use order lines for revenue.
    Never quote a price to a customer from this dataset; call the pricing API.
  usage: >
    Join on product_id and market. Read price_minor and currency together.
    The deprecated column price (major units) is published until the v1 retirement date.
tags: [pricing, tier-1, critical]

servers:
  - server: source-azure-sql
    type: sqlserver
    host: sql-omni-prod.database.windows.net
    database: omni_catalogue
    schema: dbo
  - server: lakehouse-silver
    type: databricks
    catalog: omni
    schema: silver

schema:
  - name: product_prices
    physicalName: product_prices
    physicalType: table
    businessName: Product list prices
    description: One row per product and market.
    dataGranularityDescription: One row per product_id and market
    properties:
      - name: product_id
        logicalType: integer
        physicalType: bigint
        required: true
        primaryKey: true
        primaryKeyPosition: 1
      - name: market
        logicalType: string
        physicalType: char(2)
        required: true
        primaryKey: true
        primaryKeyPosition: 2
        logicalTypeOptions:
          pattern: "^(US|UK)$"
      - name: currency
        logicalType: string
        physicalType: char(3)
        required: true
        description: ISO 4217 code. USD for market US, GBP for market UK.
        quality:
          - type: sql
            description: Currency matches market
            query: >
              SELECT COUNT(*) FROM ${object}
              WHERE NOT ((market = 'US' AND currency = 'USD') OR (market = 'UK' AND currency = 'GBP'))
            mustBe: 0
      - name: price_minor
        logicalType: integer
        physicalType: bigint
        required: true
        criticalDataElement: true
        description: List price in minor units of currency (cents or pence). 2499 means 24.99.
        logicalTypeOptions:
          minimum: 1
          maximum: 1000000
        customProperties:
          - property: unit
            value: minor_currency_unit
      - name: price
        logicalType: number
        physicalType: decimal(10,2)
        required: true
        description: DEPRECATED. List price in major units. Equals price_minor / 100. Removed in v3.0.0.
        customProperties:
          - property: unit
            value: major_currency_unit
          - property: deprecated
            value: "true"
      - name: effective_from
        logicalType: date
        physicalType: timestamp
        required: true
    quality:
      - metric: rowCount
        mustBeGreaterThan: 700000
        description: About 400,000 products in two markets, most priced in both
      - metric: duplicateValues
        arguments:
          properties: [product_id, market]
        mustBe: 0
      - type: sql
        description: Median price per category stays within 3x of its trailing 28-day median
        query: >
          SELECT MAX(ratio) FROM omni.quality.price_median_ratio
          WHERE batch_id = '${batch_id}'
        mustBeLessThan: 3

slaProperties:
  - property: latency
    value: 5
    unit: m
    element: product_prices.effective_from
  - property: frequency
    value: 1
    unit: m
  - property: retention
    value: 2
    unit: y

team:                                   # shape only: check v3.2 for the team structure
  - username: pricing-engineering-lead
    role: owner
  - username: kalpana.bhonsle
    role: data governance approver

roles:
  - role: product_prices_reader
    access: read
    firstLevelApprovers: merchandising-data-owner

support:
  - channel: pricing-data
    tool: teams
    url: https://teams.example/omniretail/pricing-data
  - channel: pricing-oncall
    tool: pagerduty-style-paging
    url: https://oncall.example/omniretail/pricing

contractCreatedTs: "2026-12-02T09:00:00Z"
```

The contract states the unit twice on purpose: in the description, for people, and in `customProperties`, for tools. The batch-level median rule is the one that would have stopped the month-7 incident.

### 2. Producer CI: fail the pull request on a breaking change

A small check in the pricing team's pipeline compares the contract in the pull request with the one on the main branch and with a sample of real output from the test environment. Shape only — any ODCS-aware tool can do the comparison; this shows the logic.

```python
import sys, yaml

def props(contract):
    return {p["name"]: p for o in contract["schema"] for p in o["properties"]}

def major(v):
    return int(v.split(".")[0])

old = yaml.safe_load(open(sys.argv[1]))     # contract on main
new = yaml.safe_load(open(sys.argv[2]))     # contract in this pull request
breaking = []

for name, p in props(old).items():
    q = props(new).get(name)
    if q is None:
        breaking.append(f"removed column {name}")
        continue
    if q["logicalType"] != p["logicalType"]:
        breaking.append(f"{name}: logical type {p['logicalType']} to {q['logicalType']}")
    unit = lambda x: {c["property"]: c["value"] for c in x.get("customProperties", [])}.get("unit")
    if unit(p) != unit(q):
        breaking.append(f"{name}: unit {unit(p)} to {unit(q)}")
    if p.get("required") and not q.get("required"):
        breaking.append(f"{name}: no longer required, so readers may now get nulls")
    if q.get("required") and not p.get("required"):
        breaking.append(f"{name}: became required, so old writers and backfills fail")

if breaking and major(new["version"]) <= major(old["version"]):
    print("Breaking changes need a new major version and a deprecation plan:")
    print("\n".join(f"  - {b}" for b in breaking))
    sys.exit(1)
print(f"Contract check passed ({len(breaking)} breaking changes, version {new['version']})")
```

A second step runs the contract's value rules (ranges, the unit) against the test environment's output after the integration tests. That is the step that compares "2499.00" with a declared maximum and a declared unit, and fails.

> **Watch out!** `required` cuts both ways. A column that **stops** being required breaks **readers**, who suddenly get nulls; one that **becomes** required breaks **writers**, such as a backfill of old data. That's why the check above flags both directions.

### 3. Lakeflow pipeline: row rules, quarantine and a batch gate

Row-level rules from the contract become expectations; failing rows go to a quarantine table instead of disappearing. Syntax follows the `dp` module; shape only for decorator arguments you have not used before — check the current Lakeflow docs.

```python
from pyspark import pipelines as dp
from pyspark.sql import functions as F

ROW_RULES = {
    "price_minor_present": "price_minor IS NOT NULL",
    "price_minor_in_range": "price_minor BETWEEN 1 AND 1000000",
    "known_market": "market IN ('US', 'UK')",
    "currency_matches_market":
        "(market = 'US' AND currency = 'USD') OR (market = 'UK' AND currency = 'GBP')",
    "legacy_price_consistent": "price IS NULL OR abs(price * 100 - price_minor) < 1",
}
ALL_PASS = " AND ".join(f"({r})" for r in ROW_RULES.values())

@dp.temporary_view()
@dp.expect_all(ROW_RULES)                       # record pass rates, keep every row here
def product_prices_checked():
    return (spark.readStream.table("omni.bronze.product_prices")
            .withColumn("passed_row_rules", F.expr(ALL_PASS)))

@dp.table(name="omni.silver.product_prices_candidate",
          comment="Rows that passed row rules, waiting for the batch gate")
def product_prices_candidate():
    return spark.readStream.table("product_prices_checked").filter("passed_row_rules")

@dp.table(name="omni.quarantine.product_prices",
          comment="Rows that failed a contract row rule; replay after fixing")
def product_prices_quarantine():
    failed = [F.when(~F.expr(rule), F.lit(name)) for name, rule in ROW_RULES.items()]
    return (spark.readStream.table("product_prices_checked")
            .filter("NOT passed_row_rules")
            .withColumn("failed_rules", F.array_compact(F.array(*failed)))
            .withColumn("contract_version", F.lit("2.0.0"))
            .withColumn("quarantined_at", F.current_timestamp()))
```

The batch-level gate cannot drop individual rows, so it runs as a **write-audit-publish** step in a small streaming job: each micro-batch of candidates is audited as a whole and merged into the real silver table only if it passes.

```python
from delta.tables import DeltaTable

BASELINE = "omni.quality.price_category_median_28d"     # refreshed nightly from silver

def append_once(df, table, batch_id):
    # foreachBatch is at-least-once: a restarted batch runs again, so clear its earlier rows first
    if spark.catalog.tableExists(table):
        DeltaTable.forName(spark, table).delete(F.col("batch_id") == str(batch_id))
    df.write.mode("append").saveAsTable(table)

def audit_and_publish(batch_df, batch_id):
    batch_df.persist()
    medians = (batch_df.join(spark.table("omni.silver.product_category"), "product_id")
               .groupBy("category", "market")
               .agg(F.expr("percentile_approx(price_minor, 0.5)").alias("batch_median"),
                    F.count("*").alias("n"))
               .filter("n >= 50"))                         # ignore tiny groups
    ratios = (medians.join(spark.table(BASELINE), ["category", "market"])
              .withColumn("ratio", F.greatest(F.col("batch_median") / F.col("median_28d"),
                                              F.col("median_28d") / F.col("batch_median")))
              .withColumn("batch_id", F.lit(str(batch_id))))
    append_once(ratios, "omni.quality.price_median_ratio", batch_id)

    worst = ratios.agg(F.max("ratio")).first()[0] or 1.0
    if worst >= 3.0:
        held = (batch_df.withColumn("failed_rules", F.array(F.lit(f"scale_shift_{worst:.0f}x")))
                        .withColumn("contract_version", F.lit("2.0.0"))
                        .withColumn("batch_id", F.lit(str(batch_id)))
                        .withColumn("quarantined_at", F.current_timestamp()))
        append_once(held, "omni.quarantine.product_prices_batches", batch_id)
        batch_df.unpersist()
        raise RuntimeError(f"Batch {batch_id} held: price scale shift {worst:.1f}x; silver unchanged")

    (DeltaTable.forName(spark, "omni.silver.product_prices").alias("t")
        .merge(batch_df.alias("s"), "t.product_id = s.product_id AND t.market = s.market")
        .whenMatchedUpdateAll(condition="s.effective_from >= t.effective_from")
        .whenNotMatchedInsertAll()
        .execute())
    batch_df.unpersist()

(spark.readStream.table("omni.silver.product_prices_candidate")
    .writeStream.foreachBatch(audit_and_publish)
    .option("checkpointLocation",
            "abfss://silver@stomnilakeprod.dfs.core.windows.net/_checkpoints/prices_wap")
    .trigger(processingTime="1 minute")
    .start())
```

Raising inside `foreachBatch` stops the stream without committing the batch, so the checkpoint does not advance: once the owner has fixed or approved the data, restarting the stream re-audits the same batch. Consumers keep reading the last good prices meanwhile. That is "stop the line" in code.

> **Watch out!** `foreachBatch` is at-least-once: after a restart the same `batch_id` runs again. The `MERGE` is idempotent by itself, but plain appends are not, which is why `append_once` deletes that `batch_id`'s earlier rows before appending. Without it, every held batch you re-audit appears twice in `price_median_ratio` and the batch quarantine.

### 4. GX Core: the same batch rule outside Lakeflow

The finance extract runs in a plain Databricks job, not a pipeline, so its checks use GX Core. GX 1.x API; shape only — check the GX Core docs for your version.

```python
import great_expectations as gx

context = gx.get_context(mode="ephemeral")
source = context.data_sources.add_spark(name="omni")
asset = source.add_dataframe_asset(name="finance_margin_extract")
batch_def = asset.add_batch_definition_whole_dataframe("daily")

suite = context.suites.add(gx.ExpectationSuite(name="finance_margin_extract"))
suite.add_expectation(gx.expectations.ExpectColumnValuesToNotBeNull(column="list_price_minor"))
suite.add_expectation(gx.expectations.ExpectColumnValuesToBeBetween(
    column="list_price_minor", min_value=1, max_value=1_000_000))
suite.add_expectation(gx.expectations.ExpectColumnMedianToBeBetween(
    column="margin_pct", min_value=0.15, max_value=0.65))
suite.add_expectation(gx.expectations.ExpectTableRowCountToBeBetween(
    min_value=200_000, max_value=2_000_000))

validation = context.validation_definitions.add(
    gx.ValidationDefinition(name="finance_margin_daily", data=batch_def, suite=suite))
result = validation.run(batch_parameters={"dataframe": extract_df})   # extract_df: the DataFrame about to be sent
if not result.success:
    raise RuntimeError("Finance extract failed quality checks; not sent to Snowflake")
```

### 5. Soda Core v4: a contract verified from the CLI (shape only)

Soda v4 contracts are YAML files checked with `soda contract verify`. The structure below shows the idea; check the Soda v4 contract language reference for exact keys before using it, and review the Elastic License 2.0 terms.

```yaml
# product_prices.soda.yml (shape only)
dataset: omni/silver/product_prices
columns:
  - name: product_id
    checks:
      - missing:
  - name: price_minor
    checks:
      - missing:
      - invalid:
          valid_min: 1
          valid_max: 1000000
  - name: currency
    checks:
      - invalid:
          valid_values: [USD, GBP]
checks:
  - schema:
  - row_count:
      threshold:
        must_be_greater_than: 700000
```

### 6. dbt: a model contract, data tests and a unit test

The gold layer is built with dbt on Databricks SQL. The model contract stops `fct_sales` from building if its columns or types drift; the unit test proves the staging model converts both units correctly while the old and new pricing engines coexist.

```yaml
# models/gold/fct_sales.yml
models:
  - name: fct_sales
    config:
      materialized: incremental
      on_schema_change: fail
      contract:
        enforced: true
    columns:
      - name: order_line_id
        data_type: bigint
        constraints:
          - type: not_null
          - type: primary_key          # often informational on lakehouses: test it too
        data_tests:
          - unique
      - name: store_id
        data_type: int
        data_tests:
          - relationships:
              to: ref('dim_store')
              field: store_id
      - name: list_price_usd
        data_type: decimal(12,2)
        constraints:
          - type: not_null
      - name: net_revenue_usd
        data_type: decimal(14,2)
        constraints:
          - type: not_null
      - name: sale_date
        data_type: date

# models/staging/stg_product_prices.yml
unit_tests:
  - name: converts_minor_and_major_units_to_dollars
    model: stg_product_prices
    given:
      - input: source('pricing', 'product_prices')
        rows:
          - {product_id: 1, market: US, currency: USD, price: 24.99, price_minor: 2499}
          - {product_id: 2, market: US, currency: USD, price: null, price_minor: 1599}
          - {product_id: 3, market: UK, currency: GBP, price: 12.00, price_minor: 1200}
    expect:
      rows:
        - {product_id: 1, market: US, list_price: 24.99, currency: USD}
        - {product_id: 2, market: US, list_price: 15.99, currency: USD}
        - {product_id: 3, market: UK, list_price: 12.00, currency: GBP}
```

```sql
-- tests/assert_category_median_price_stable.sql  (a singular data test)
-- Fails if any category's median list price moved more than 3x against last week.
with this_week as (
  select category, percentile_approx(list_price_usd, 0.5) as m
  from {{ ref('fct_sales') }}
  where sale_date >= current_date() - interval 7 days
  group by category
),
last_week as (
  select category, percentile_approx(list_price_usd, 0.5) as m
  from {{ ref('fct_sales') }}
  where sale_date between current_date() - interval 14 days and current_date() - interval 8 days
  group by category
)
select t.category, t.m as this_week, l.m as last_week
from this_week t join last_week l using (category)
where t.m > 3 * l.m or l.m > 3 * t.m
```

Run unit tests in CI only (`dbt build --exclude-resource-type unit_test` in production), and data tests in every run.

### 7. Freshness and correctness SLIs

A small job records, every five minutes, when each tier-1 table last received a commit that **passed its checks**, and a view turns that into SLO compliance.

```python
from datetime import datetime, timezone
from delta.tables import DeltaTable
from pyspark.sql import functions as F

# table -> (SLO in minutes, cadence). A daily table is only judged at its 06:30 deadline.
TIER1 = {"omni.gold.fact_sales": (390, "daily"),
         "omni.silver.product_prices": (5, "rolling"),
         "omni.silver.dim_customer": (60, "rolling")}

rows = []
for table, (slo_minutes, cadence) in TIER1.items():
    # The pipelines tag every commit that passed its gate with userMetadata = 'checked'.
    hist = (DeltaTable.forName(spark, table).history(50)
            .filter("userMetadata = 'checked'")
            .agg(F.max("timestamp")).first()[0])
    lag = (datetime.now(timezone.utc) - hist.replace(tzinfo=timezone.utc)).total_seconds() / 60 if hist else None
    rows.append((table, datetime.now(timezone.utc), hist, lag, slo_minutes, cadence))

(spark.createDataFrame(rows, "dataset string, measured_at timestamp, last_checked_commit timestamp, "
                             "lag_minutes double, slo_minutes int, cadence string")
      .write.mode("append").saveAsTable("omni.ops.freshness_sli"))
```

```sql
-- 28-day SLO compliance and remaining error budget per dataset
CREATE OR REPLACE VIEW omni.ops.freshness_slo AS
SELECT dataset,
       avg(CASE WHEN lag_minutes <= slo_minutes THEN 1.0 ELSE 0.0 END) AS compliance,
       0.99                                                            AS objective,
       (avg(CASE WHEN lag_minutes <= slo_minutes THEN 1.0 ELSE 0.0 END) - 0.99) / 0.01
                                                                       AS error_budget_left
FROM omni.ops.freshness_sli
WHERE measured_at >= current_timestamp() - INTERVAL 28 DAYS
  -- rolling tables: every five-minute sample counts.
  -- daily tables: only the one sample taken at the 06:30 deadline counts, so compliance is per day.
  --   (Times are in the session time zone; set it to the deadline's zone.)
  AND (cadence = 'rolling' OR date_format(measured_at, 'HH:mm') BETWEEN '06:30' AND '06:34')
GROUP BY dataset;
```

Writers set the commit tag with the Delta option `userMetadata` (or `spark.databricks.delta.commitInfo.userMetadata`) only after their gate passes, which is what lets the SLI distinguish "fresh" from "fresh and checked". The `fact_sales` SLO of 390 minutes encodes "yesterday's data, checked, by 06:30".

> **Watch out!** Don't judge a once-a-day table on every sample. `fact_sales` is loaded overnight, so by mid-afternoon its last checked commit is always more than 390 minutes old, even on a perfect day; averaging five-minute samples would report it failing most of the time. That's why the view counts only the 06:30 sample for daily tables, which makes compliance "the share of days we were on time", exactly what the SLO promises.

### 8. Lineage: who reads this column?

```sql
-- Every downstream table and column fed by silver.product_prices.price, last 90 days.
SELECT DISTINCT target_table_full_name, target_column_name, entity_type, entity_id
FROM system.access.column_lineage
WHERE source_table_full_name = 'omni.silver.product_prices'
  AND source_column_name     = 'price'
  AND event_time >= current_timestamp() - INTERVAL 90 DAYS
ORDER BY target_table_full_name;

-- Jobs, notebooks and pipelines that read the table at all.
SELECT entity_type, entity_id, count(*) AS reads, max(event_time) AS last_read
FROM system.access.table_lineage
WHERE source_table_full_name = 'omni.silver.product_prices'
  AND event_time >= current_timestamp() - INTERVAL 90 DAYS
GROUP BY entity_type, entity_id
ORDER BY last_read DESC;
```

For tools outside Databricks, emit OpenLineage. For Airflow 3 with the OpenLineage provider, configuration is environment variables (shape only — check the provider docs for your version):

```bash
AIRFLOW__OPENLINEAGE__NAMESPACE=omni-airflow
AIRFLOW__OPENLINEAGE__TRANSPORT='{"type": "http", "url": "https://lineage.omni.internal", "endpoint": "api/v1/lineage"}'
```

For open-source Spark outside Databricks (for example a Spark job in Fabric or on AKS), the listener is configured on the session:

```properties
spark.extraListeners=io.openlineage.spark.agent.OpenLineageSparkListener
spark.openlineage.transport.type=http
spark.openlineage.transport.url=https://lineage.omni.internal
spark.openlineage.namespace=omni-spark
```

### 9. Databricks cluster policy: job compute, spot, tags (shape only)

```json
{
  "cluster_type": { "type": "fixed", "value": "job" },
  "custom_tags.cost_center": { "type": "unlimited", "isOptional": false },
  "custom_tags.owner_team": { "type": "unlimited", "isOptional": false },
  "custom_tags.data_product": { "type": "unlimited", "isOptional": false },
  "custom_tags.env": { "type": "allowlist", "values": ["dev", "test", "prod"] },
  "azure_attributes.availability": { "type": "fixed", "value": "SPOT_WITH_FALLBACK_AZURE" },
  "azure_attributes.first_on_demand": { "type": "fixed", "value": 1 },
  "azure_attributes.spot_bid_max_price": { "type": "fixed", "value": -1 },
  "runtime_engine": { "type": "allowlist", "values": ["STANDARD", "PHOTON"], "defaultValue": "STANDARD" },
  "num_workers": { "type": "range", "maxValue": 32 }
}
```

`first_on_demand: 1` keeps the driver on an on-demand VM; the workers use spot with fallback. Photon is allowed but not default, because it is kept only where the per-job comparison shows a lower cost per run. A second policy for interactive clusters requires the same tags and a short auto-termination.

### 10. Chargeback from system tables

```sql
-- Month-to-date list cost by owner, from Databricks billing system tables.
-- List price, not your negotiated rate: use it for shares, then apply your discount.
SELECT coalesce(u.custom_tags['cost_center'], 'UNTAGGED')  AS cost_center,
       coalesce(u.custom_tags['data_product'], 'UNTAGGED') AS data_product,
       u.billing_origin_product,
       sum(u.usage_quantity)                               AS dbus,
       sum(u.usage_quantity * p.pricing.default)           AS list_cost
FROM system.billing.usage u
JOIN system.billing.list_prices p
  ON u.sku_name = p.sku_name
 AND u.usage_start_time >= p.price_start_time
 AND (p.price_end_time IS NULL OR u.usage_start_time < p.price_end_time)
WHERE u.usage_date >= date_trunc('MONTH', current_date())
GROUP BY ALL
ORDER BY list_cost DESC;
```

The `UNTAGGED` row is the FinOps health metric: OmniRetail alerts when it passes 5% of the month's total. Azure VM and storage costs for the same clusters arrive through Cost Management with the same tags.

### 11. Snowflake: warehouse policy and resource monitor (shape only)

```sql
-- Shape only: check parameter names and defaults in the current Snowflake docs.
ALTER WAREHOUSE FINANCE_WH SET
  WAREHOUSE_SIZE = 'MEDIUM'
  AUTO_SUSPEND = 60
  AUTO_RESUME = TRUE
  STATEMENT_TIMEOUT_IN_SECONDS = 1800;

CREATE OR REPLACE RESOURCE MONITOR FINANCE_MONTHLY WITH
  CREDIT_QUOTA = 400                                  -- illustrative
  FREQUENCY = MONTHLY
  START_TIMESTAMP = IMMEDIATELY
  TRIGGERS ON 80 PERCENT DO NOTIFY
           ON 100 PERCENT DO SUSPEND
           ON 110 PERCENT DO SUSPEND_IMMEDIATE;

ALTER WAREHOUSE FINANCE_WH SET RESOURCE_MONITOR = FINANCE_MONTHLY;

ALTER SESSION SET QUERY_TAG = 'cost_center=finance;data_product=month-end-close';
```

### 12. Fabric capacity as code (shape only)

```bicep
// Shape only: check the current Microsoft.Fabric API version and properties.
param location string = resourceGroup().location
param adminUpn string

resource devCapacity 'Microsoft.Fabric/capacities@2023-11-01' = {
  name: 'fcomnidev'
  location: location
  sku: {
    name: 'F16'
    tier: 'Fabric'
  }
  properties: {
    administration: {
      members: [ adminUpn ]
    }
  }
  tags: {
    cost_center: 'data-platform'
    owner_team: 'platform'
    env: 'dev'
  }
}
```

A scheduled automation (an Azure Automation runbook or a Logic App with a managed identity that has Contributor on the capacity only) suspends `fcomnidev` at 20:00 and resumes it at 07:00 on weekdays. Production capacity is never paused on a schedule; it is right-sized from the capacity metrics.

### Production checklist

- [ ] Every tier-1 dataset has an **ODCS contract in Git**, owned by the producer, with units in `customProperties` and a semantic version.
- [ ] Producer CI **fails breaking changes** unless the major version is bumped and a deprecation plan exists.
- [ ] Breaking changes go through **dual publication** with a notice period; lineage shows when consumers have migrated.
- [ ] Bronze **rescues** unexpected columns; silver and gold keep **schema enforcement** on.
- [ ] Every critical numeric column has **range** rules and a **batch-level distribution** rule against a trailing baseline.
- [ ] Row failures go to a **quarantine table** with reasons, contract version and batch, and can be replayed.
- [ ] A **quarantine-rate alarm** (0.5%) and an **age escalation** (24 hours) exist for every quarantine table.
- [ ] Batch failures **stop the line** for feeds where stale-but-right beats fresh-but-wrong.
- [ ] Each rule has **one** enforcement point: Lakeflow, GX, Soda or dbt, not all four.
- [ ] dbt gold models have **enforced contracts**; unit tests run in **CI only**.
- [ ] Freshness SLIs measure the last **checked** commit; SLOs and error budgets are reviewed monthly.
- [ ] Column-level **lineage** answers "who reads this column?" in one query, with external edges registered.
- [ ] Non-Databricks tools emit **OpenLineage**.
- [ ] A dated **Purview exit plan** finishes well before **2027-11-12**; no new governance work in Purview.
- [ ] Scheduled jobs **cannot** run on all-purpose clusters; batch uses **spot workers** with an on-demand driver.
- [ ] **Photon** is enabled per job only where cost per run fell.
- [ ] Warehouses **auto-stop**; Snowflake warehouses have **resource monitors**.
- [ ] Fabric **dev capacity pauses** out of hours; production is sized from capacity metrics.
- [ ] Four **mandatory tags** enforced by policy; **untagged spend under 5%**.
- [ ] Every line of the walk-down has an **owner** and a **guard**.

## War stories

> **War story:** *The gate that cried wolf.* In the first week of the price gate, the batch distribution rule held three batches, all false alarms: a clearance event legitimately halved the median price of winter coats. The merchandising team started asking for the rule to be switched off. Instead, the rule gained a **planned-event calendar**: promotions above a threshold are registered in advance with an expected direction and size, and the gate widens its band for those categories and days. **Lesson:** a quality rule that ignores how the business really works gets muted, and a muted rule is worse than none because everyone believes it is there.

> **War story:** *The quarantine nobody read.* A SaaS supplier feed had been quarantining about 2% of its rows for five weeks before anyone noticed. The rows were all from one new warehouse, whose code was missing from the reference table, so that warehouse's stock never reached silver and the chatbot told customers its items were unavailable. The quarantine table had no rate alarm and no age escalation. **Lesson:** quarantine without an owner and an escalation clock is just a slower way of dropping data. Every quarantine table now has both, and a weekly "oldest quarantined row" report goes to the source owner.

> **War story:** *The tag that found a zombie, and the gap that hid one.* When cluster policies made tags mandatory, untagged spend fell from 38% to 6% in a month, and the newly visible lines exposed a forgotten job cluster still running a retired forecasting job every hour: line 10 of the walk-down, switched off in an afternoon. A month later, the untagged line was back to 11%. A team had discovered that serverless notebooks were not covered by the classic cluster policy. **Lesson:** enforce tags on every compute type you allow, including serverless and SQL warehouses, and alert on the untagged share, not just on the total.

## Interview corner

More scenarios on contracts, platform trade-offs and FinOps are in [Interview bank · Tier 3](#de-interview-tier3).

**Q1. A producer changes a column from dollars to cents without changing its type. How should your platform have caught it?**

At three points. First, the producer's CI: an ODCS contract declares the column's unit and range, so a change in meaning is a major version, and a contract test against the producer's test output fails the pull request. Second, the quality gate between bronze and silver: row rules for ranges, and above all a batch-level rule comparing each category's median with a trailing baseline, which stops the whole batch on a 100x shift and keeps consumers on the last good data. Third, lineage: column-level lineage lists every consumer in seconds so the blast radius is known. Schema checks alone would never catch it, because the schema did not change.

**Q2. Quarantine, drop or fail: how do you choose?**

By the cost of each failure mode for that feed. Row-level problems in a feed where partial data is useful go to quarantine with reasons and replay, with a quarantine-rate alarm and an age escalation, so good rows keep flowing. Batch-level problems (scale shifts, half-loads, duplicates of a whole file) stop the line, because publishing them corrupts every downstream aggregate. Dropping silently is almost never right. For prices I stop the line, because stale-but-right is better than fresh-but-wrong; for clickstream I quarantine and continue.

**Q3. Purview's data governance features are retiring. What do you tell the CDO?**

That nothing breaks today, but investment must stop now. Microsoft announced on 2026-11-12 that Unified Catalog, Data Map and classic governance are retiring, with no new accounts and end of support on 2027-11-12, while Purview's security and compliance features (labels, DLP, audit) stay. I would inventory what we hold there, then move by capability: Databricks metadata and lineage to Unity Catalog, Fabric items and domains to the OneLake catalog, cross-tool lineage to OpenLineage, and the glossary and critical data elements into ODCS contracts in Git so they are portable. Run both in parallel for a quarter and decommission with a buffer of a couple of months before end of support.

**Q4. Your Databricks bill is $60K a month. Where do you look first?**

Ownership before optimisation: make tags mandatory through cluster and usage policies, and measure untagged spend from `system.billing.usage`. Then the usual leaks in order of size: scheduled jobs on all-purpose clusters (move them to job compute with a policy), idle or oversized SQL warehouses (auto-stop, right-size, statement timeouts), full scans from failed pruning (liquid clustering and predictive optimization), and batch on on-demand VMs (spot workers with an on-demand driver). Photon and serverless are measured per workload, not switched on everywhere. Every saving gets an owner and a guard, and I report against a forecast so growth is not mistaken for failure.

## Check your understanding

**1. Why did every schema check pass on the night prices became cents?**

<details><summary>Answer</summary>

The schema didn't change: same column, same `DECIMAL(10,2)`. The break was in **meaning**, which only value, cross-column and distribution rules can see.

</details>

**2. What happens if a price feed has only a row-level range rule and a whole category switches to cents?**

<details><summary>Answer</summary>

Expensive items are quarantined; cheap ones pass at 100 times their price, so silver is wrong and incomplete while the pass rate looks healthy. A batch rule turns it into a stopped line.

</details>

**3. Should your CDO keep adding glossary terms to Purview's Unified Catalog until the migration starts?**

<details><summary>Answer</summary>

No. It is in maintenance mode with end of support on 2027-11-12, so every new term is future migration work. Put new terms in the Git glossary linked from contracts. Labels, DLP and audit are unaffected.

</details>

**4. A batch rule fails on the price feed, and a row rule fails on 0.1% of clickstream events. Stop the line or quarantine?**

<details><summary>Answer</summary>

Prices: stop the line and keep serving the last good prices, because stale-but-right beats fresh-but-wrong. Clickstream: quarantine and continue, because a few missing clicks hurt nobody.

</details>

**5. Spot or on-demand: the nightly `fact_sales` rebuild, and a POS stream with a one-minute latency target?**

<details><summary>Answer</summary>

The nightly batch: job compute, spot workers, on-demand driver, because Spark recomputes lost partitions and a short delay costs nothing. The stream: on-demand, no spot, because an eviction costs more in missed latency than the discount saves.

</details>

## Key takeaways

1. **A table is an API.** Give tier-1 datasets an ODCS contract in Git, with units, rules, SLAs, owners and semantic versions.
2. **Schema checks cannot see meaning.** Add value ranges and batch-level distribution rules for every critical number.
3. **Quarantine rows, stop batches.** Good data flows, bad rows wait with reasons, and whole-batch anomalies stop the line.
4. **One rule, one enforcement point.** Lakeflow expectations, GX, Soda or dbt, generated from the contract where possible.
5. **Measure "fresh and checked", not just fresh.** SLIs, SLOs and error budgets on the last checked commit.
6. **Lineage must cross boundaries.** Unity Catalog inside Databricks, OpenLineage across tools, external edges registered, OneLake catalog for Fabric.
7. **Leave Purview governance on purpose**, by capability, well before 2027-11-12. Security and compliance features stay.
8. **dbt changed shape in 2026.** v2 is GA as "dbt" and "dbt OSS", Core 1.12.8 is maintained, and Fabric is not yet on the v2 adapter list.
9. **No owner, no compute.** Mandatory tags, showback then chargeback, untagged spend under 5%.
10. **Every saving needs a guard.** Job compute by policy, spot by default for batch, Photon by measurement, warehouses that stop, capacities that pause.

## Sources

- Bitol: [Open Data Contract Standard releases](https://github.com/bitol-io/open-data-contract-standard/releases), [ODCS documentation](https://bitol-io.github.io/open-data-contract-standard/) and [Open Data Product Standard releases](https://github.com/bitol-io/open-data-product-standard/releases); [bitol.io](https://bitol.io/)
- Databricks documentation: [Manage data quality with pipeline expectations](https://learn.microsoft.com/azure/databricks/ldp/expectations) and [Lakeflow Spark Declarative Pipelines](https://learn.microsoft.com/azure/databricks/ldp/)
- Databricks documentation: [Data quality monitoring](https://learn.microsoft.com/azure/databricks/data-governance/unity-catalog/data-quality-monitoring/) and [Anomaly detection](https://learn.microsoft.com/azure/databricks/lakehouse-monitoring/anomaly-detection)
- Databricks documentation: [Auto Loader schema inference and evolution](https://learn.microsoft.com/azure/databricks/ingestion/cloud-object-storage/auto-loader/schema) and [Delta Lake schema enforcement and evolution](https://learn.microsoft.com/azure/databricks/delta/update-schema)
- Databricks documentation: [Unity Catalog data lineage](https://learn.microsoft.com/azure/databricks/data-governance/unity-catalog/data-lineage) and [External lineage](https://docs.databricks.com/aws/en/data-governance/unity-catalog/external-lineage)
- Databricks documentation: [Photon](https://learn.microsoft.com/azure/databricks/compute/photon), [Compute policies](https://learn.microsoft.com/azure/databricks/admin/clusters/policies), [Serverless compute](https://learn.microsoft.com/azure/databricks/compute/serverless/) and [Billable usage system table](https://learn.microsoft.com/azure/databricks/admin/system-tables/billing)
- Great Expectations: [GX Core documentation](https://docs.greatexpectations.io/docs/core/introduction/) and [PyPI release history](https://pypi.org/project/great-expectations/)
- Soda: [soda-core repository and v4 README](https://github.com/sodadata/soda-core) and [licence](https://github.com/sodadata/soda-core/blob/main/LICENSE)
- dbt documentation: [Model contracts](https://docs.getdbt.com/docs/mesh/govern/model-contracts), [Unit tests](https://docs.getdbt.com/docs/build/unit-tests), [Data tests](https://docs.getdbt.com/docs/build/data-tests) and [Supported data platforms](https://docs.getdbt.com/docs/supported-data-platforms)
- dbt Labs: [dbt v2 is GA](https://docs.getdbt.com/blog/dbt-v2-is-ga), [Comparing dbt and dbt OSS](https://docs.getdbt.com/blog/comparing-dbt-and-dbt-oss) and [Fivetran and dbt Labs complete merger](https://www.getdbt.com/blog/fivetran-dbt-labs-complete-merger-to-create-the-data-infrastructure-for-trusted-ai-agents)
- OpenLineage: [Documentation](https://openlineage.io/docs/), [Spark integration](https://openlineage.io/docs/integrations/spark/) and [releases](https://github.com/OpenLineage/OpenLineage/releases); Apache Airflow: [OpenLineage provider](https://airflow.apache.org/docs/apache-airflow-providers-openlineage/stable/index.html)
- Microsoft: [Partner Center announcements, November 2026 (Purview data governance retirement)](https://learn.microsoft.com/partner-center/announcements/2026-november), [Unified Catalog](https://learn.microsoft.com/purview/unified-catalog) and [the data governance strategy post](https://techcommunity.microsoft.com/blog/microsoft-security-blog/a-next-step-in-the-evolution-of-the-microsoft-data-governance-strategy/4572227)
- Microsoft Learn: [Govern in the OneLake catalog](https://learn.microsoft.com/fabric/governance/onelake-catalog-govern)
- Microsoft Learn: [Fabric licences and F SKUs](https://learn.microsoft.com/fabric/enterprise/licenses), [Throttling, bursting and smoothing](https://learn.microsoft.com/fabric/enterprise/throttling) and [On-demand billing](https://learn.microsoft.com/fabric/enterprise/on-demand-billing)
- Snowflake documentation: [Warehouse considerations](https://docs.snowflake.com/en/user-guide/warehouses-considerations) and [Working with resource monitors](https://docs.snowflake.com/en/user-guide/resource-monitors)
- FinOps Foundation: [FinOps Framework](https://www.finops.org/framework/)
- Google SRE book: [Service Level Objectives](https://sre.google/sre-book/service-level-objectives/)
