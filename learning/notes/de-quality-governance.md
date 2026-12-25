---
title: Chapter 8 · Data contracts, data quality, governance and data FinOps
track: Data Engineering and Data Platforms
date: 2026-12-02
summary: How one upstream column silently changed from dollars to cents and broke dashboards, search filters and loyalty points in one night. Then how to stop it happening again with Bitol Open Data Contract Standard contracts, schema drift rules, quality gates in Lakeflow pipelines, GX Core, Soda and dbt, quarantine tables and freshness SLOs. Plus lineage with Unity Catalog, OpenLineage and the Fabric OneLake catalog, what the Purview data governance retirement means and where to move, and the data FinOps actions that bring a $60K monthly compute bill down to target.
---

Home and Garden is up 9,900%. No department has ever had a better Tuesday. Every light on the pipeline board is green, every table is on time, and the number is wrong.

After this chapter, you can stop such a number before a dashboard shows it. You can also list everyone who reads a column, and give each part of the platform bill an owner.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a data contract promises.
- Choose checks that find wrong meaning, not only wrong shape.
- Quarantine bad rows and stop bad batches.
- Trace where a column comes from and who reads it.
- Lower compute costs with owners, tags and budgets.

## In short

Every table you publish is an **API**. Other teams call it with SQL, not HTTP. But they depend on its shape, meaning and timing, just as an app depends on a REST endpoint.

An API with no written rules, tests or versions breaks the programs that use it. Data teams usually learn that at 6:00 AM.

This chapter covers four disciplines. They turn a lakehouse from "it usually works" into something a business can run on:

1. **Data contracts.** A versioned agreement, readable by machines, between the team that produces a dataset and the teams that use it. It covers schema, meaning, units, quality rules, freshness, owner and support. The open format is the **Bitol Open Data Contract Standard (ODCS)**, at **v3.2.0** (released 2026-09-08).
2. **Data quality gates.** Checks that run where data moves. They **stop bad data**, not only report it later. Tools: Lakeflow pipeline expectations, GX Core, Soda, dbt tests and model contracts. Quarantine tables (holding areas) let good rows keep flowing while bad ones wait for a person.
3. **Governance and lineage.** Lineage means where data comes from and where it goes. This is about knowing who owns what, who reads what and what breaks if something changes. Unity Catalog records lineage automatically. OpenLineage carries it across tools. Microsoft is moving governance into the Fabric **OneLake catalog**, because **Microsoft Purview's Unified Catalog and Data Map governance are retiring, with end of support on 2027-11-12**.
4. **Data FinOps** (managing cloud cost). Every dollar of compute should be visible, owned and justified. Use job compute instead of all-purpose clusters, and spot capacity (cheap spare machines). Use Photon (a faster engine) where it pays off, and serverless for uneven work. Use warehouse auto-suspend, careful use of Fabric capacity and chargeback tags.

Key facts to remember (as of December 2026):

- **dbt v2** (the Rust engine, earlier called Fusion) became **GA on 2026-09-16** as "dbt" (free, proprietary licence) and "dbt OSS" (Apache 2.0). **dbt Core 1.12.8** is still maintained. The **Fivetran and dbt Labs merger completed on 2026-06-01**. The v2 adapter list does **not** include Microsoft Fabric.
- **GX Core** (the open-source Great Expectations library) is at **1.25.0**. **Soda Core v4** checks YAML data contracts and uses the Elastic License 2.0. v3 and SodaCL are old versions.
- **Purview data governance retirement:** announced 2026-11-12. No new governance accounts. It is in maintenance mode until **end of support on 2027-11-12**. Purview's data security and compliance features (sensitivity labels, DLP, audit) do not change.

> 🔗 **Deep dive:** for the *why*, see these:
>
> - Data governance, ownership, data products and data mesh: the Enterprise Architecture track's [Data and AI governance](#ea-data-ai) chapter, including [Data contracts: an API for data](#ea-data-ai/h-data-contracts-an-api-for-data).
> - FinOps, showback and chargeback: [FinOps and cloud economics on Azure](#ea-finops) and [Cost optimisation architecture](#az-cost).
>
> This chapter is the engineering: the files, the gates, the queries and the numbers. A one-page list of contract fields, check types and FinOps actions is in the [cheat sheet](#de-cheatsheet).

## Words you need

| Word | Simple meaning |
|---|---|
| Data contract | A written, checkable promise about what a dataset contains |
| Producer | The team that writes the data |
| Consumer | A team or system that reads the data |
| Schema | The columns of a table and their types |
| Schema drift | Data changing shape or meaning without warning |
| Quality gate | A check that stops bad data before others see it |
| Quarantine table | A place where bad rows wait for a person |
| Lineage | The map of where data comes from and who reads it |
| Breaking change | A change that can stop an existing reader working correctly |
| Minor units | The small money unit, such as cents or pence |
| CI | Automatic tests that run before code is merged |
| SLO | A target for how good or fresh something must be |
| Chargeback | Billing cloud cost back to the team that used it |
| Spot capacity | Cheap spare machines that Azure can take back |


## The 6:00 AM pipeline failure

The story starts with a number that every sales manager would love. Count how many places it reaches before somebody stops it.

### Month 7, Tuesday 6:00 AM: Home and Garden is up 9,900%

Anita does what she has done every weekday for two years. She opens the 7:00 AM executive dashboard an hour early and checks every part of it, as a pilot checks a plane before flying. Her tea goes cold beside the laptop.

This morning, everything is green for **Anita**. Every pipeline succeeded, every table refreshed on time, and every row count is in its normal range.

Then she looks at the numbers. "Revenue at list price" for the Home and Garden category is up **9,900%** compared with last Tuesday. The average list price of a garden hose is $2,499.

"Either we've started selling hoses made of gold," she says to the empty kitchen, "or every green light on this board is wrong."

She pages the on-call data engineer, who finds nothing wrong: no failed jobs, no schema change, no errors in any log. At 6:20 she messages you: "Dashboard is green. Numbers are insane." In 40 minutes the chief financial officer opens that dashboard. Whatever it shows becomes the truth for that morning.

By 7:30 you know the cause. At 11:00 PM on Monday, the pricing team moved the Home and Garden category to a new pricing engine. The new engine saves prices in **minor units** (cents and pence), as most payment systems do.

So it wrote `2499.00` where the old engine wrote `24.99`. It wrote into the same column, `dbo.ProductPrices.price`, with the same type, `DECIMAL(10,2)`.

The developer did everything the team's process asked: code review, tests and a step-by-step release to one category. Nothing in that process told them that eleven other systems read the column, or that all of them expected dollars.

> **Aha!** The schema did not change. The column name, type, null rule and constraints were the same before and after. Every schema check in the platform passed. What broke was the **meaning** of the numbers, not their shape.

### 7:30 AM: how far did it travel?

"How far did it get?" Anita asks.

"Further than anything before," says Nikhil. "Last month we built a fast road for new prices. The wrong ones used it too."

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
    06.00 : Anita sees revenue at list price up 9,900 percent
    07.30 : Root cause found, pricing team rolls back the engine
    11.00 : Corrections run, 3,100 members flagged for points reversal
```

*The freshness fix from Chapter 7 worked exactly as designed. It delivered wrong prices to the chatbot in four minutes, not a day.*

The damage, with the story's illustrative numbers:

- **Executive dashboard:** wrong for one morning. Anita caught it before it was sent out, but only because she looked.
- **Search and chatbot:** for seven hours, filters such as "under $50" removed every Home and Garden product. Customers were told that items in stock did not exist.
- **Loyalty points:** a nightly bonus-points job reads silver prices and writes to the loyalty database in PostgreSQL. It gave **3,100 members** 100 times their promotion points. Taking back points that members can already see is a customer problem, not a SQL problem.
- **Finance extract:** the margin data sent to the finance team's Snowflake account carried the bad prices into a month-end draft.

### What the review found

You run the review with the pricing team's lead, **Nisha** (platform), **Rekha** (governance), **Nikhil** (chatbot), **Anita** and **Seema** (FinOps). You start: "The pricing team made a reasonable change through a reasonable process. Our platform had no way to tell them it would break us, and no way to stop it when it did."

The findings:

- **No contract.** `ProductPrices` had no written meaning for `price`. That it was "dollars" was only known by some people. The producer was never told who used the column.
- **Only schema checks.** The loading layer checked column names and types. Nothing checked **values**: ranges, spread of values or units.
- **No gate between bronze and silver.** Bad rows went straight into the tables that eleven consumers read. Suspicious data had only one place to go: "published".
- **Finding the lineage took four hours.** Rekha had to list every user of `price`. She used Unity Catalog lineage, a Purview scan that had not run for weeks, and questions in chat. The loyalty job and the finance extract were found last.
- **The governance tool is retiring.** In the same month, Microsoft announced the end of Purview's Unified Catalog and Data Map governance. It held OmniRetail's business glossary and its "critical data elements" list (the most important fields). `price` was on that list. Nobody had connected the list to any check.
- **Freshness had a promise; correctness did not.** Every dashboard tile showed "updated 06:12". None showed "passed checks".

One more finding was not about prices. During the review, Seema forwarded finance's monthly question: **"Which team owns which part of the $60K?"** Chapter 6 had removed some waste. But more than a third of the Databricks and Fabric spend still had no owner tag, so nobody could answer.

### Why "be more careful" is the wrong fix

The first suggestion is a process rule: "All changes to shared tables must be announced in the data channel." Rekha points out that the pricing team did not know `ProductPrices` was shared. It was their own table, in their own database.

A process that needs the producer to know every consumer fails exactly when it matters. For example, nobody had ever told the pricing team about the loyalty job.

The fixes must be built into the system:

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

*Three lines of defence: stop the break at the producer, stop bad data at the gate, and know at once who is affected when something gets through.*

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

The engine was rolled back at 7:30. So the next batch arrives in dollars, and the patch turns a $24.99 hose into 25 cents. Even without the rollback, the patch hides something only the producer knows inside one consumer.

The next category that moves to the new engine breaks again. The real fix: the producer states the unit of each row, under a contract that can be checked.

</details>

## Under the hood

Every part below answers one question from that Tuesday. Who promised what? Who checks it? Where do bad rows wait? Who reads the column? And who pays?

> [!CAUTION]
> A schema check can't see a change in meaning. A price in cents can pass the same type check as a price in dollars.

### A data contract is a supplier specification

**In plain English:** a data contract is a written promise, which can be checked, from the team that produces a table to the teams that read it. It says what each column means, which values are allowed, how fresh it is, who to call, and how much warning you get before it changes.

**An everyday example:** a restaurant does not accept "some tomatoes" from a supplier. It has a written specification: type, size, ripeness, delivery time, what happens to a box that fails inspection, and who to call.

The supplier knows it before they send anything. The kitchen checks each delivery at the back door. Changing it means talking first and giving notice, not a surprise on Tuesday.

Where this comparison fails: a chef can see a bad tomato, but `2499.00` looks exactly like a good number. And `ProductPrices` did not serve one kitchen. It served eleven, and the producer had never met most of them.

A **data contract** is that specification for a dataset. It answers the questions every consumer quietly assumes:

- **Shape:** columns, types, keys, whether empty (null) is allowed.
- **Meaning:** what each column stands for, in which **units**, and what it must never be used for.
- **Quality:** the rules the data must pass, and what happens when it does not.
- **Service levels:** how fresh, how often, how long it is kept, and how fast problems are answered.
- **Ownership:** who produces it, who approves changes, how to get help.
- **Version:** which version consumers read, and what counts as a breaking change.

The contract lives in Git next to the producer's code. It is reviewed like code, and it is **run**: CI compares the producer's schema with it, pipelines turn its rules into checks, and catalogues show it. A contract that is only a wiki page is just documentation, and documentation does not stop a release.

#### Worked example: Monday night, replayed with a contract

The pull request changes the writer to minor units. The contract next to it still says `unit: major_currency_unit`, so the contract test fails. A unit change is marked as breaking and refused without a major version.

So the quiet 11 PM release becomes a daytime talk with Rekha and the consumers. The result is v2.0.0 with 60 days of publishing both forms, not 3,100 surprised loyalty members.

> **Boundary check:** a contract promises what the producer **publishes**, not how consumers use it. It cannot guarantee data that only passes through, such as a supplier's file. A contract that nobody runs goes out of date faster than a wiki page, because people trust it more.

**Edge cases and exceptions:**

- **The producer is a SaaS vendor (online software company) that will not sign anything.** Write a contract on your side. Check it at your own entry point. If it is broken, open a ticket with the vendor.
- **The data already breaks the contract on day one.** Say some prices are `0.00` as placeholders. Record that in v1 and make it stricter later, with notice. Someone may depend on `0.00` meaning "not priced yet".

### The Bitol Open Data Contract Standard

**In plain English:** ODCS is a shared template for data contracts. Every team fills in the same fields in the same YAML shape, which any tool can read.

**An everyday example:** the shipping container. What is inside differs a lot. But every crane, ship and truck can lift the box, because its size and corners are standard.

Where this comparison fails: a container standard guarantees the box fits the crane. ODCS only guarantees the contract can be **read**. It does not guarantee the contents are true or the rules are sensible.

You could invent your own YAML. Do not, for the same reason you use OpenAPI and not your own way to describe a REST API: tools, validators and other teams already understand the standard.

The **Open Data Contract Standard (ODCS)** is looked after by **Bitol**, a graduated (mature) project of the Linux Foundation AI & Data, under Apache 2.0. The current version is **v3.2.0, released on 2026-09-08**. v3.1.0 came out on 2025-12-08 and v3.0.0 on 2024-10-20.

A related standard, the **Open Data Product Standard (ODPS)**, is at v1.1.0. It describes a data product (a bundle of datasets, ports and contracts), not one dataset.

An ODCS document has a few top-level sections:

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

*The full example is in the code section. The fields are plain on purpose. The value is that every team writes the same plain fields.*

Three ODCS ideas matter most in practice:

- **Logical and physical types are separate.** `price` is logically a `number` and physically `decimal(10,2)` in Azure SQL and Delta. Consumers think about the logical type. Producers can change the physical type without breaking anyone, if the logical type stays the same.
- **Quality rules sit next to the column they protect.** They can be simple measures (`nullValues`, `duplicateValues`, `rowCount`) or SQL queries with a limit. They can also be links to a shared rule. Tools turn them into checks.
- **Versions have meaning** (semantic versioning). A patch fixes a typo in a description. A minor version adds an optional column. A **major** version is anything that can break a reader: removing or renaming a column, making a type smaller, changing units or meaning, or making a key stricter.

Under ODCS, the change from dollars to cents is clearly a **major** version, because the meaning of `price` changed. The contract would have forced that talk before the code was merged.

#### Worked example: four changes, four version numbers

Rekha's review sorts the pricing team's next proposals. The dangerous one looks harmless:

| Proposed change | Version | Why |
|---|---|---|
| Fix a typo in `purpose` | Patch | No query can notice |
| Add an optional `promo_code` column | Minor | Old queries ignore it |
| Allow a new market, `IE`, in the `market` pattern | **Major** | Every consumer that uses "US means USD, otherwise GBP" now prices Irish products in pounds |
| Store minor units in `price` | **Major** | Same column, same type, new meaning |

Allowing more values feels like only adding something. But a consumer that handles each value by name will now see one it does not know. (Ireland is only an example here.)

> **Boundary check:** ODCS is a **format**, not a program that runs checks. A version only means something if your CI enforces it. You must write down which changes count as major, and build that rule into CI.

**Edge cases and exceptions:**

- **Free-text custom properties.** One team that writes `cents` instead of `minor_currency_unit` defeats the CI check. Keep a fixed list of allowed words in the glossary file.
- **Removing the old column is its own major version.** Dropping `price` is v3.0.0, with its own notice, even though "everyone was told".

### Where a contract is enforced

**In plain English:** a contract matters only where something checks it. There are four natural checkpoints between the producer's code and a dashboard. Each one can see a kind of break that the others cannot.

**An everyday example:** an airport. Check-in, bag drop, security and the gate each look for something different. Nobody says security makes check-in useless. Where this comparison fails: all airport checkpoints follow one rule book. Data checkpoints belong to different teams and tools, so their rules drift apart unless they are all created from one contract.

A contract with no checkpoint is only a promise. OmniRetail checks at four points, and each catches a different failure:

| Point | Who runs it | What it catches | What it misses |
|---|---|---|---|
| **Producer CI** | the producing team's pipeline, on every pull request | schema changes that break the contract; contract version not bumped | value and meaning changes made through data, not code |
| **Ingestion** | Auto Loader or the CDC merge into bronze | new, missing or retyped columns arriving in files or events | anything that keeps the schema |
| **Quality gate** | Lakeflow pipeline expectations, GX or Soda between bronze and silver | invalid rows, out-of-range values, distribution shifts, duplicates | problems in columns nobody wrote a rule for |
| **Publication** | dbt model contracts and tests on gold | gold models drifting from what dashboards expect | upstream problems already absorbed into aggregates |

The pricing change would have been caught at the **first** point. The producer's migration script changed how `price` was written. The contract test (in the code section) compares a sample of new values with the range and unit declared in the contract.

It would certainly have been caught at the **third** point, because a 100x jump in a category's middle price (median) is very easy to see.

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

*A breaking change becomes a period where both versions are published, not a surprise on Tuesday morning. Lineage tells you when "all known consumers" is true.*

For the pricing team, contract v2.0.0 of `product_prices` adds `price_minor` (integer, minor units) and `price_unit`. v1's `price` (major units) is still published for a 60-day notice period. Consumers move one by one. Lineage shows who still reads `price`. Then v1 is removed.

#### Worked example: sixty days of dual publication

Every Monday, Rekha posts the number of `price` readers from lineage. The last ones are slow (illustrative). Seven of eleven moved in two weeks. Finance moved on day 58, after the problem was raised to managers.

```mermaid
sequenceDiagram
  participant PD as Pricing developer
  participant CI as Producer CI
  participant Kal as Rekha, governance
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

> **Boundary check:** each checkpoint only sees what it is given. Producer CI tests a **sample**. If the test data has no Home and Garden products, the unit check has nothing to compare. Publishing both forms also costs something: two columns to keep the same, and a deadline someone must enforce.

**Edge cases and exceptions:**

- **A consumer that never moves.** Extend once, with a named owner and a new date. Or remove the column on time and accept that one consumer breaks. "Deprecated forever" means two contracts forever.
- **A reader that runs too rarely to show up.** A 90-day query misses a stock valuation that runs once a year. Query the full **395 days** of lineage, and check who has read access, before you remove anything.

> **Mini-challenge:** Three months later another category moves to the new engine. This time someone turns on a setting in production at 11 PM, with no code change. The engine writes minor units into the old `price` column, while `price_minor` stays correct. Which checkpoints fire?

<details><summary>Answer</summary>

Not **producer CI** (no pull request). Not **ingestion** (same schema). Not even the **batch rule**, which measures `price_minor`.

The simple row rule `legacy_price_consistent` saves you: every affected row fails, goes to quarantine and raises the rate alarm. A rule on the spread of values protects only the column it measures. When two columns hold the same fact, check them against each other.

</details>

### Schema drift: three kinds, three responses

**In plain English:** schema drift means the data changes shape or meaning without anyone asking you first.

**An everyday example:** a recipe card passed between cooks. One cook adds "optional: a pinch of chilli" at the bottom (additive). Another tears off the line "two eggs", and the cake fails (breaking structural).

A third copies it perfectly, but their "cup" is a mug, and the first cook meant a small teacup (semantic). Where this comparison fails: a cook can taste the mix. A pipeline can only "taste" through rules that someone wrote.

"Schema drift" means three very different things. If you treat them the same, your platform either breaks easily or cannot see problems.

| Kind | Example | Safe default |
|---|---|---|
| **Additive** | a new nullable column `promo_code` appears | accept into bronze, flag it, add to silver only when the contract's minor version adds it |
| **Breaking structural** | column dropped, renamed or narrowed; key changed | stop at ingestion; the producer must publish a major version |
| **Semantic** | same column, same type, new meaning or unit | only value checks can see it: ranges, distributions, reference comparisons |

On Databricks, the structure cases have built-in controls (how Delta works is in [Chapter 5](#de-delta-streaming)):

- **Auto Loader** (Databricks' file loader) works out and updates the schema of files. Its schema evolution mode decides what happens to a new column: add it, save it in the `_rescued_data` column, fail the stream, or ignore it. Saving it (rescue) is the safe default for bronze: nothing is lost, and nothing unexpected reaches silver.
- **Delta schema enforcement** rejects writes whose columns do not match the table, unless you turn on `mergeSchema`. In silver and gold, keep enforcement on. Let the contract drive planned `ALTER TABLE` changes.
- **Type widening** in Delta 4.x lets a column grow (for example `INT` to `BIGINT`) without rewriting files. From Delta 4.1 the automatic mode defaults to `always`. Readers that use the logical type are not broken. But it is still a contract change, and you should see it in review, not discover it later.
- **Spark 4's ANSI mode** (strict SQL rules), on by default, turns invalid type changes and overflows into errors, not silent nulls. This helps data quality a lot. A bad price in the bronze-to-silver step now fails clearly, and does not become `NULL`.

"ANSI mode is on," says Rahul. "Doesn't that catch a price in cents?"

"It catches a price that isn't a number," you say. "2499 is a very good number."

The cents change was perfectly valid `DECIMAL(10,2)`. Only a rule that knows what a normal price looks like could stop it.

#### Worked example: week 1's supplier file, replayed

In week 1 ([the story](#de-story)), a marketplace supplier added `loyalty_points` between `discount_amount` and `tax_amount`. The loader read columns by **position**, so ninety days of discounts and tax got mixed up. On the month-7 platform:

1. Auto Loader matches columns by header **name**, so discount and tax go to the right places.
2. Rescue mode puts the unknown `loyalty_points` in `_rescued_data`, and an alert on the rescued share fires. Silver does not change.
3. The consumer-side contract gets a minor version that adds the column. Then silver takes it on purpose.

> **Boundary check:** rescue mode only helps if someone has an alert on `_rescued_data`. Enforcement and ANSI mode catch **invalid** values, never valid but wrong ones. None of these controls knows what a number means.

**Edge cases and exceptions:**

- **Files without a header row.** If you read by position, one inserted column silently changes the meaning of every later column. Make headers part of the contract. If you cannot, check the column count and one value rule per column.
- **`mergeSchema` "just for this backfill".** If you turn it on for a silver write and never remove it, every later surprise gets into silver. Keep schema evolution settings in bronze.

### Quality checks: six families of question

**In plain English:** a quality check is a question you ask the data before you trust it.

**An everyday example:** a hospital ward. A nurse checks each chart: is this temperature possible? That is a row check.

Now say someone swaps the thermometers for Fahrenheit ones at night, and the chart rule is "under 110". Every reading passes. Only the head nurse, looking at the whole board, sees every patient at 98, when last night all were near 37.

Where this comparison fails: in a clearance sale, prices really do all move together. So batch rules need the business calendar.

Quality rules are easier to write, and you miss fewer, if you group them by the question they answer:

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

*Row-level rules cover the first four groups. Freshness and distribution (the spread of values) are questions about a whole batch. They caught nothing at OmniRetail because nobody had asked them.*

**Row-level** and **batch-level** checks run in different places:

- A **row-level** rule ("price between 0.01 and 10,000") checks one record at a time. It can drop or quarantine single rows and let the rest through. Lakeflow expectations, dbt column tests and most GX and Soda checks are this kind.
- A **batch-level** rule ("this batch's median price per category is within 3x of the median of the last 28 days") needs the whole batch. It cannot drop one row. It can only pass the batch or **stop** it. This rule catches unit changes, double loads and half loads.

For most products, the cents change would have passed the row range rule (a $24.99 hose at 2,499 is still under 10,000). It would have failed the batch rule at once. You need both kinds.

#### Worked example: one batch, both kinds of rule

Run the 23:05 micro-batch through each rule separately:

| | Row rule only: price 0.01 to 10,000 | Batch rule: median within 3x of 28 days |
|---|---|---|
| Hose, 24.99 becomes 2,499.00 | Passes | Part of a median about 100x its baseline |
| Patio set, 249.00 becomes 24,900.00 | Fails, quarantined | Same |
| Silver afterwards | Cheap items at 100x, expensive items missing | Unchanged: last good prices |

The row rule alone is **worse** than no rule. It catches only part of a problem that affects everything, and the pass rate still looks healthy. Problems that affect everything need a batch rule.

> **Boundary check:** a distribution rule finds **change**, not **mistakes**. Data that was wrong from day one passes for ever. Bad data that stays longer than the baseline period gets **accepted** as normal by the moving median. Keep a fixed reference value for tier-1 (most important) columns.

**Edge cases and exceptions:**

- **The median hides a partial change.** If only 40% of a category moves to cents, the median hardly moves. Add a rule on the share of rows whose value changed more than 10x since their last version.
- **Small groups.** The gate skips groups under 50 rows. So a move done one product at a time is never checked. The same "changed more than 10x" rule covers this.

> **Mini-challenge:** A retry bug loads Monday's sales file into bronze twice. Which of the six families fire?

<details><summary>Answer</summary>

**Uniqueness** fires, because every key appears twice. **Completeness** fires only if your row-count rule has a **maximum** as well as a minimum. **Consistency** fires if you compare totals with the source. **Distribution** says nothing: doubling every row leaves every median the same. Give row counts a maximum.

</details>

### The tools, and what changed in 2026

**In plain English:** four families of tool can run your rules. They differ in **where** they run and **what they can do** when a rule fails. Put each rule in a place that can act.

**An everyday example:** a car factory. Sensors on the line reject a bad part as it is fitted (pipeline expectations). A travelling inspector can visit any line (GX Core).

A signed specification sheet is checked at the gate (Soda). A road test checks the finished car (dbt on gold). Where this comparison fails: a dbt data test runs **after** the model is written.

The table already has the bad rows. The failure stops the models built on top of it.

**Lakeflow pipeline expectations.** Lakeflow Spark Declarative Pipelines (earlier called Delta Live Tables) have three options. `@dp.expect` records broken rules and keeps the rows. `@dp.expect_or_drop` drops them.

`@dp.expect_or_fail` fails the update. The `expect_all` forms take a dictionary of rules. In SQL they are `CONSTRAINT ... EXPECT (...)` with `ON VIOLATION DROP ROW` or `FAIL UPDATE`.

Pass rates go to the event log. This is OmniRetail's default for row rules between bronze and silver.

**Databricks data quality monitoring** (earlier called Lakehouse Monitoring) adds two things that expectations do not have. **Anomaly detection** (spotting unusual behaviour) on freshness and completeness, for a whole schema or catalog. It learns when a table normally updates and how many rows it normally gets.

And **data profiling** of a table over time. Use it as a smoke alarm across hundreds of tables, not as the gate on an important one.

**GX Core** is the open-source Great Expectations library, at **1.25.0** (Python 3.10 to 3.14, Apache 2.0). You write sets of rules ("expectation suites") and run them on defined batches, anywhere Python runs. GX Cloud is the hosted product built on it.

**Soda Core v4** rebuilt Soda around **data contracts**: YAML contracts checked with `soda contract verify`. The v4 line uses the **Elastic License 2.0**. The old v3 line (with the SodaCL check language) stays Apache 2.0, and its last release was 3.5.6.

Ask your legal team about that licence change before you build on v4 inside a commercial platform.

**dbt tests and contracts.** "We have dbt tests, so our SQL is tested," says Nikhil.

"The data is tested," says Nisha. "The SQL needs a unit test." dbt gives you three different things, and teams often mix them up:

- **Data tests** (`not_null`, `unique`, `accepted_values`, `relationships`, plus your own SQL) run **after** a model is built, against the data.
- **Model contracts** (since dbt 1.5) check column names and data types **before** the model is built. They also declare constraints, which the platform may or may not enforce (`not_null` usually is; primary and foreign keys often are not). They work on table, incremental and (without constraints) view materialisations (ways of building a model). They do not work on Python models, materialized views or ephemeral models.
- **Unit tests** (since dbt 1.8) give fixed input rows to a SQL model and compare the output with expected rows. They test **your logic**, not the data. dbt Labs advises running them only in development and CI.

Changes to dbt in 2026 matter for planning:

- **dbt v2 is GA (2026-09-16).** The Rust engine called Fusion is now just "dbt" (free to use, proprietary licence). An open-source version, "dbt OSS", is Apache 2.0. In one environment, install one or the other, not both. Adapters (database connectors) download when needed.
- **dbt Core 1.12.8** is the maintained Python 1.x line. dbt Labs suggests: upgrade to 1.12, check that your project reads correctly with the v2 parser, then move.
- **Fivetran and dbt Labs completed their merger on 2026-06-01.** The real question is commercial (platform pricing and plans). The open-source engine is not affected.
- **Fabric is not on the v2 adapter list.** OmniRetail's gold models run on Databricks SQL, where `dbt-databricks` is GA on v2. Teams on Fabric Warehouse should stay on dbt Core 1.x with the `dbt-fabric` adapter that Microsoft maintains. Or they can use Fabric's own dbt job (GA since September 2026). Do this until v2 supports Fabric. Check the adapter list before you plan a move to v2.

#### Worked example: one home per rule

| Rule | Home | Action on failure |
|---|---|---|
| `price_minor` between 1 and 1,000,000 | Lakeflow expectation, bronze to silver | Row to quarantine |
| Category median within 3x | Write-audit-publish step | Stop the line |
| Finance extract median margin | GX Core in the extract job | Extract not sent |
| `fct_sales` names and types | dbt model contract | Model doesn't build |

> **Boundary check:** expectations work only inside Lakeflow pipelines. GX reports results, but your code must act on them. For example, the finance extract job must stop itself when the margin check fails. If you forget the `raise`, you have a very well documented failure and nothing else.

**Edge cases and exceptions:**

- **Warn-only expectations that nobody reads.** Without an alert on each rule's pass rate, `@dp.expect` is like a smoke alarm with no battery.
- **Keys that only look enforced.** On a lakehouse, a dbt `primary_key` is often only information. Add a `unique` test as well.

### Testing the pipeline code before real data reaches it

Quality checks test the **data** while the pipeline runs. Tests of the **code** run before you release it. You need both. A wrong join can produce tidy, non-null, wrong numbers that pass every row rule.

**The everyday example:** a baker tries a new recipe on one small cake before the wedding order. Checking each egg for cracks doesn't show whether the recipe works.

Build it up in this order:

1. **Put the logic in plain functions.** A function takes DataFrames (tables in Spark) and returns a DataFrame. It doesn't read or write files itself.
2. **Unit test each function** with a few rows that you type by hand. Include the awkward ones: a null, a duplicate, a late row, a refund.
3. **Run the whole pipeline** on a small fixed sample in a test catalogue.
4. **Run it twice.** The second run must not change the totals.
5. **Let CI (the automatic build) run the tests** on every pull request, and block the merge if one fails.

This test checks that a sale sent twice is counted once. `assertDataFrameEqual` comes with PySpark 3.5 and later, and ignores row order by default.

```python
from pyspark.testing import assertDataFrameEqual

def daily_totals(sales):
    return (sales.dropDuplicates(["sale_id"])
                 .groupBy("store_id")
                 .sum("amount")
                 .withColumnRenamed("sum(amount)", "total"))

def test_duplicate_sale_counts_once(spark):  # spark: a pytest fixture you define
    sales = spark.createDataFrame(
        [("s1", 7, 20), ("s1", 7, 20), ("s2", 7, 5)],
        "sale_id string, store_id int, amount int")
    expected = spark.createDataFrame([(7, 25)], "store_id int, total long")

    assertDataFrameEqual(daily_totals(sales), expected)
```

For deployment, describe jobs as code, for example with Declarative Automation Bundles. Then test and production get the same definition, with only the settings changed.

**Test** joins, de-duplication, money sums, dates, time zones and every bug you have fixed. **Don't** spend time testing that Spark can filter or sum. A column that is only renamed needs no test of its own.

The mistake people make is to copy production data as test data. It's slow, it may hold personal details, and it rarely contains the odd case you care about. Ten rows that you chose are worth more than a million that you didn't. The second mistake is testing only in a notebook by eye. Nobody repeats that check next month.

### Quarantine: let good data flow, hold bad data for a human

**In plain English:** when a few rows fail, put them to one side with a note saying why. Let the rest continue. Make a named person deal with them before they get old.

**An everyday example:** a post sorting office. A parcel with an unclear postcode goes on the "needs attention" shelf, and the van leaves on time. A whole sack addressed to the wrong city makes the van wait.

Where this comparison fails: a parcel on a shelf changes nothing for anyone else. But consumers see a world **without** the held row. So a held stock row makes a product look unavailable.

If you drop bad rows silently (`expect_or_drop` with nobody watching the number), you can lose 4% of the UK's orders without noticing. If you fail the whole pipeline on one bad row, one broken SaaS record can block the 7:00 AM dashboard.

**Quarantine** is the middle way. Rows that fail go to a separate table with the reason, and an alert fires. Rows that pass continue.

A good quarantine table records this for every held row. It keeps the original data, the rules it failed and the contract version at the time. It keeps the source batch and commit version, and when it arrived. Then you can **fix it and run it again** through the same pipeline, so silver stays idempotent.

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

*Failed rows are quarantined and the rest continues. A failed batch stops everything, because a 100x jump in a whole category is never just a few bad rows.*

Two limits make quarantine a real control, not a rubbish bin:

- **An alarm on the quarantine rate.** If more than 0.5% of a batch is quarantined, something is wrong across the board. Page the owner, even though most data went through.
- **An age limit.** Rows in quarantine for more than 24 hours are raised to a higher level. A quarantine table that nobody reads is only a slower way to drop data.

For the price feed, OmniRetail chose to **stop everything** on batch failures and keep showing the last good prices. For prices, old but right is better than new but wrong. For a clickstream (website click) feed, the same team chose the opposite: quarantine and continue, because a few minutes of missing clicks harms nobody.

#### Worked example: one held row's round trip

Of the 41,200 rows above, 37 failed row rules. That is about 0.09%, under the 0.5% alarm, so nobody is paged. Follow one of them (illustrative):

| Time | UK product 81234 |
|---|---|
| Mon 23:05 | Arrives with `currency = USD`, fails `currency_matches_market`, quarantined with reasons. Silver keeps its previous price |
| Tue 08:00 | The quarantine report reaches the pricing team: 37 rows, one rule, one new import screen |
| Tue 10:30 | Screen fixed, products re-saved; corrected rows pass and merge; held rows marked resolved |

The fix came from the **source**, and went through the same rules.

> **Boundary check:** quarantine **delays** the problem; it does not fix it. Consumers see gaps, and they cannot know unless the dataset says "37 rows held". It also copies data. So access control, retention and privacy erasure must cover it too.

**Edge cases and exceptions:**

- **A replay that goes back in time.** A Monday price run again on Wednesday must not overwrite Tuesday's newer price. The merge condition `s.effective_from >= t.effective_from` in the code section stops this.
- **Everything fails one row rule.** Say 100% of a batch fails because the source now sends `usd` in lower case. That is one change affecting everything, so treat it as a batch failure.

> **Mini-challenge:** A small supplier sends 2,000 rows a day, and every day for a month 9 of them (0.45%) are quarantined for an unknown store code. The rate alarm is 0.5%. Does anyone find out?

<details><summary>Answer</summary>

The rate alarm never fires. The **24-hour age limit** raises day one's rows on day two. But a small failure that **keeps happening** is as serious as a sudden jump.

It is how the "quarantine nobody read" war story started. Add a third alarm: if the same rule fails for the same source three days in a row, page the owner, whatever the rate.

</details>

> **Interview tip:** When asked about data quality, name the *action* for each failure, not only the tool. A strong answer: "Rows go to quarantine with reasons, batches stop everything, and every quarantine has a rate alarm and an age limit". A weak answer: "we use Great Expectations".

### Freshness and correctness: SLAs, SLOs and error budgets

**In plain English:** decide how fresh and trustworthy each important dataset must be. Measure it all the time. Agree in advance how many misses are acceptable.

**An everyday example:** a railway's on-time target. A train that arrives on time at the wrong station should not count as on time. A freshness measure that counts unchecked data is that train. Where this comparison fails: passengers notice a late train. Nobody notices old data unless the screen shows its age.

[Chapter 7](#de-vector-pipelines) promised freshness for each kind of field in the vector index. The same words work for every dataset:

- A **service level indicator (SLI)** is a measurement: "minutes between now and the latest commit to `gold.fact_sales` that **passed all checks**".
- A **service level objective (SLO)** is a target for that measurement over a period. For example: "yesterday's sales are complete and checked by 06:30 on 99% of days in a quarter". That allows about one late morning a quarter. This allowed amount of failure is the **error budget**.
- A **service level agreement (SLA)** is the promise to a consumer, with results if broken. It is usually easier than the internal SLO, so you have time to recover. For example, the team aims for 06:30 and promises the finance chief 06:50.

The important word in the SLI is **checked**.

"The tile said 'updated 06:12'," says Anita. "That told me when the box arrived. It didn't tell me that nobody had looked inside."

If a freshness SLO counts unchecked data as fresh, it rewards you for publishing rubbish on time. OmniRetail's tiles now show the time of the last **checked** commit. A failed gate turns the tile amber (yellow warning).

It does not silently show old numbers as new ones.

Measure freshness and completeness in one central place (the code section has a small SLI table and query). Use anomaly detection to watch the many tables that have no SLO yet. Orchestrators (job schedulers) help too ([Chapter 3](#de-adf-orchestration) compares them).

Airflow 3 removed task SLAs and replaced them with **Deadline Alerts**. Lakeflow Jobs can alert on run time and failure. But an alert on the job is not an SLO on the data: a job can succeed on time and publish nothing.

#### Worked example: spending the error budget on purpose

"Checked by 06:30 on 99% of days in a quarter" allows 1% of about 91 days: **0.91 days**, about one late morning a quarter. In week 2 (illustrative), a gate holds the morning's `fact_sales` build at 06:05 because prices may have changed scale.

In fact it is a real clearance sale that was missing from the calendar. The owner approves at 06:50, and the tile stays amber until then. The budget is used up, and that is right.

A late, correct dashboard costs one amber morning. An on-time, wrong one cost month 7. How the policy works is in [Error budgets: a spending allowance](#sre-slos/h-error-budgets-a-spending-allowance).

> **Boundary check:** "checked" is only as good as the checks. Data that is fresh and checked with weak rules is still rubbish on time.

**Edge cases and exceptions:**

- **Two markets, two clocks.** 06:30 in London is 01:30 in New York. Always state the time zone.
- **Daily tables and a growing delay.** "Minutes since the last checked commit" suits tables that update all day. For a once-a-day table, it grows past the target every afternoon. So measure it once, at the deadline (see the note under the SLI code).

### Lineage: the family tree of every column

**In plain English:** lineage is a map of where each table and column gets its data, and where that data goes next. Upstream (where it came from) helps you find faults. Downstream (who uses it) helps you change things safely.

**An everyday example:** the water pipes in an old block of flats. Before you turn off the water, you need to know who shares the pipe. Unity Catalog draws the pipes inside the building.

Nobody drew the pipes going next door (PostgreSQL, Snowflake, Fabric), so they flood someone else's kitchen. Where this comparison fails: pipes are drawn from plans, but lineage is recorded from what **really ran**. A job that has not run in the period is not on the map.

Lineage answers two questions: **"where did this number come from?"** (upstream, to find faults) and **"what breaks if I change this?"** (downstream, to see the effect). In month 7, the second question took four hours. It should take one query.

There are three ways to get lineage, and a platform like OmniRetail's needs all three:

- **Recorded by the engine.** **Unity Catalog** records lineage automatically, down to each column, for Spark DataFrame and SQL work, across every workspace linked to the metastore. It covers notebooks, jobs, Lakeflow pipelines, dashboards and model serving. You can query it in the system tables `system.access.table_lineage` and `system.access.column_lineage`, which keep the last **395 days**. Limits: lineage is lost when a table is renamed, RDD-based code is not recorded, and UDFs (your own functions) get table-level lineage only. Impact analysis on screen is in Beta (November 2026).
- **Sent by tools, in an open format.** **OpenLineage** is a graduated LF AI & Data standard (latest release 1.55.0). It describes lineage as **runs** of **jobs** that read and write **datasets**, with extra parts for schema, quality results and more. Airflow sends it through the `apache-airflow-providers-openlineage` provider. Open-source Spark sends it through `OpenLineageSparkListener`. dbt and many other tools can send it too. The events can go to any compatible system. Marquez, the reference version, has had no release since 0.50.0 in October 2024. So use it for development, not as your production catalogue.
- **Recorded by the SaaS platform.** **Microsoft Fabric** shows lineage between items in workspaces (which pipeline feeds which lakehouse, which feeds which semantic model) in the **OneLake catalog**. It also shows domains, endorsement (trusted labels) and governance information.

Lineage breaks where these worlds meet. All of OmniRetail's gaps were at the edges: the loyalty job writing to PostgreSQL, the finance extract to Snowflake, and the semantic models in Fabric. Unity Catalog's **external lineage** API (Public Preview) records links to systems that Databricks does not run.

Databricks' docs do not cover the OpenLineage Spark listener. So use Unity Catalog's own lineage inside Databricks, and OpenLineage around it.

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

*Unity Catalog sees everything inside the Databricks box automatically. You must register the links that leave the box, or a change will surprise you there first.*

The month-7 question, "who reads `silver.product_prices.price`?", is now a column-lineage query (in the code section) plus the registered external links. It returns eleven consumers in under a second.

#### Worked example: how the eleven were found

In month 8 the "who reads `price`?" query returns eleven consumers, found in three ways (illustrative split):

| Found by | Count | Examples |
|---|---|---|
| Column lineage | 7 | The `products-v2` sync, `gold.fact_sales`, the forecasting feature table |
| Table lineage only | 2 | A promotion notebook using a Python UDF; an ad hoc analyst notebook |
| Registered external edges | 2 | The loyalty job into PostgreSQL, the finance extract into Snowflake |

In month 7, the last row took hours of asking people. The middle row is the UDF limit.

> **Boundary check:** lineage records what **ran**, not what was **intended**. A `SELECT *` into a staging table creates links to every column, so the number of affected things looks bigger than it is.

**Edge cases and exceptions:**

- **Renames break the chain.** Lineage is lost when a table is renamed. So a renamed tier-1 table looks brand new, with no consumers. Do not rename tier-1 tables. If you must, put views in front.
- **Shares and exports.** Delta Sharing receivers and BI extracts take a copy out of sight. Register each one as a consumer with an owner.

> **Try this yourself:** Pick your most important silver table. Run the column-lineage query from the code section for its most important column. Then ask its owner to list the consumers from memory. The difference between the two lists is your lineage gap.

### When wrong data has already been used

Fixing the code is only part of a data incident. Wrong numbers may already sit in reports, exports, payments and other teams' tables. A repaired pipeline doesn't call them back.

**Trace first.** Note the first and last wrong load. Then list everything that read the table in that time, using lineage (the family tree of columns) and query history. Include what lineage can't see, such as files sent by email. Put decisions at risk first. If a supplier order is about to be based on an inflated sales figure, ask its owner to hold it today.

**Correct beside, not over.** Recalculate the affected period from raw data into a new table. Compare old and new by day and by store, and check the new totals against an independent source, such as finance. Explain the differences before you switch readers. Keep the old values, so you can later say why a published number changed.

**Tell people.** Send one short message in plain words: what was wrong, from when to when, what is corrected, and whom to ask. Name no person. Then confirm with each consumer that they reloaded or restated their copy.

The plan in order looks like this for OmniRetail's price error:

1. Stop the next run from spreading it.
2. List consumers and urgent decisions.
3. Rebuild, compare and switch.
4. Tell everyone, then add the check that would have caught it.

**How to see that it works.** Each name on the consumer list has a status: not affected, corrected or waiting. The incident stays open until no row says waiting.

### OneLake shortcuts: whose login reads, and what is cached

A **shortcut** makes files in outside storage appear inside OneLake without copying them. Two things surprise teams: who reads the files, and what it costs.

**Delegated access.** An ADLS shortcut stores a connection with its own login. Every read through the shortcut uses that login, not the user's. So storage never checks whether the analyst may see the files. Suppose the login can read the whole container, and the container also holds staff pay files. Anyone who can read the shortcut may then see them. Workspace Admins, Members and Contributors aren't limited by OneLake security roles.

So give the login access to only one folder, and point the shortcut at that folder. Give readers the Viewer role, then grant paths with OneLake security. Check the default reader role too, because it can cover everything. Also control who may use the stored connection. Test as a normal reader: try to open a file that should be hidden.

**The shortcut cache.** Reading files that live in another cloud costs **egress**, a charge for data that leaves that cloud. A workspace setting can cache files from some shortcut types, such as S3 and Google Cloud Storage, for 1 to 28 days. A file over 1 GB isn't cached.

This changes the usual advice about file size. Joining small files into bigger ones helps Spark. But if OmniRetail compacts clickstream files into 2 GB pieces (for illustration), every read crosses the clouds again. Keep such files under the limit, or copy the data once if it is read very often.

**How to see that it works.** Watch the egress line on the other cloud's bill before and after each change. Compare it with how much data your jobs read.

### Purview data governance is retiring: what it means and where to move

**In plain English:** Microsoft is retiring the governance half of Purview (catalogue, data map, glossary tools) and keeping the security half (labels, DLP, audit). Whatever is in the governance half needs a new home before 2027-11-12.

**An everyday example:** your bank is closing your local branch. The cash machine stays. But you must empty your safe-deposit box by a set date, and nobody will carry it for you.

Where this comparison fails: the bank knows which box is yours. Purview's list shows what is **stored**, not what anyone **uses**. So the real work is to find what still matters.

On **2026-11-12**, Microsoft announced the retirement of **Microsoft Purview data governance**: the **Unified Catalog**, the **Data Map**, workflows and the classic Azure Purview governance. The terms:

- You **cannot create new Purview data governance accounts**.
- Current features are in **maintenance mode** until **end of support on 2027-11-12**. Expect fixes, not new features.
- Microsoft is moving data governance into **Microsoft Fabric**, with the **OneLake catalog** as the base.
- **Purview's data security and compliance features do not change**: sensitivity labels, classification for protection, data loss prevention, audit and compliance tools stay.

For a data platform, "retiring" means three things:

1. **Stop investing.** Add no new sources, glossary trees or processes to the Unified Catalog or Data Map. Every hour spent there must be moved later.
2. **List what you have.** OmniRetail's Purview had scans, a glossary of 380 terms and 40 critical data elements. It had 14 data products, some quality rules and lineage sent from Azure Data Factory. Each needs a new home, or a decision to drop it.
3. **Move by capability (what it does), not by tool.** No single product replaces everything. Each capability has a natural owner close to the data.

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

*Nine months of work, with ten weeks spare before end of support. The spare time is for surprises you have not found yet.*

#### Worked example: Rekha's inventory triage

Rekha sorts every Purview item with one test: **has anyone made a decision with this in the last year?** (Splits illustrative.)

| Asset | Decision | New home |
|---|---|---|
| 380 glossary terms | Keep about 140; drop duplicates and orphans | Glossary file in Git, linked from contracts |
| 40 critical data elements | Keep all | `criticalDataElement: true` in each ODCS contract |
| Lineage pushed from Azure Data Factory | Regenerate | External lineage edges generated from `etl.ingestion_control` |

The last row is the neat one. Since [Chapter 3](#de-adf-orchestration), all 500 source tables load from `etl.ingestion_control`. So the links from source to bronze already exist as rows. A small job registers each one as an external lineage link (a Public Preview API: check its current shape).

> **Boundary check:** the retirement covers **governance**, not **security**. Do not remove labels, DLP or audit in a hurry. Maintenance mode means the tools keep working until end of support. So turn nothing off until its replacement has run next to it. Just build nothing new there.

**Edge cases and exceptions:**

- **Hidden dependencies.** If any labelling of Azure data sources depends on Data Map scans, ask Microsoft what happens to it.
- **Audit evidence.** If auditors accepted Purview screens as proof of a control, export copies with dates before you shut it down.

> **Watch out!** "We'll move everything to the OneLake catalog" is not a plan for a platform that is mostly Databricks. The OneLake catalog governs Fabric items. Unity Catalog governs Databricks assets. OmniRetail's answer is to use both, joined by OpenLineage and by contracts in Git that neither tool owns. The Enterprise Architecture track's [Classification and lineage: labels and the family tree](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree) explains why keeping them separate is healthy.

### Data FinOps: where the $60K goes

**In plain English:** data FinOps means every piece of compute has an owner, a purpose, and a guard (a check) that stops waste coming back.

**An everyday example:** a shared house with one electricity meter, and the bill has doubled. You put a meter in each room (tags), timers on the heaters (auto-stop), and wash clothes on the cheap night price (spot).

Where this comparison fails: a cheap night price does not cut your power in the middle of a wash. Spot capacity can be taken back with little warning.

[Chapter 6](#de-warehouse-showdown) found the three biggest leaks in OmniRetail's $60K monthly compute bill:

- a Snowflake X-Large warehouse left running,
- full scans because pruning (skipping data) failed,
- all-purpose clusters running scheduled jobs.

This chapter turns those findings, and the rest of the bill, into a plan with owners. Seema splits the month-5 starting bill into Chapter 6's six parts (illustrative). The "planned work" part includes the $6.5K a month of nightly re-embedding that [Chapter 7](#de-vector-pipelines) later replaces:

```mermaid
pie title The month-5 compute bill of 60K dollars, by cause
  "Snowflake X-Large warehouse, auto-suspend off" : 14
  "Databricks all-purpose clusters running scheduled jobs" : 17
  "Full scans on fact_sales, pruning fails" : 9
  "Fabric scaled F64 to F128 after throttling" : 8
  "Idle dev SQL warehouses, no auto-stop" : 5
  "Planned work, incl. 6.5K nightly re-embedding" : 7
```

*Every part is a decision someone made once and nobody looked at again. FinOps is the habit of looking again.*

Data FinOps has its own actions, on top of the general Azure ones (reservations, savings plans, right-sizing) in [Cost optimisation architecture](#az-cost).

**Job compute, not all-purpose compute.** An all-purpose cluster is for people: you work on it live, and it stays on. A jobs cluster lives for one run. Jobs compute costs less per hour than all-purpose (check the pricing page).

A scheduled job on an all-purpose cluster pays the higher rate, and usually the idle time too. A **cluster policy** (a rule on which clusters can be created) that allows only job clusters for scheduled work closes this leak.

**Spot capacity for batch that can survive failure.** Azure Spot VMs are cheaper spare machines that can be taken away with little warning. Spark survives losing **workers** (it calculates their parts again) but not the **driver** (the main machine).

So use an on-demand (normal price) driver and spot workers with a fallback. Do not use spot for streaming that needs fast results, or for jobs with one very large last step.

**Photon where it pays off.** Photon is Databricks' fast engine, written in C++, that works on many values at once. It is always on for serverless compute and SQL warehouses. On classic compute it is on by default on screen, but through the API you must set `runtime_engine` to `PHOTON` yourself.

Photon speeds up SQL and DataFrame work with many scans, joins and totals. It does nothing for Python UDFs, RDD code or stateful streaming (it goes back to Spark). It does not help queries under about two seconds.

Photon compute is billed differently, so check the pricing page and **measure**. Turn it on per job, compare the cost per successful run for a week, and keep it only where the run is cheaper, not just faster.

**Serverless for uneven and short work.** Serverless jobs, notebooks and SQL warehouses start in seconds and stop when idle. You lose some control (no custom machine types and no spot). The cost appears as serverless usage, tagged through the platform's usage and budget policies (check the current names).

Serverless notebooks stop by default after 2.5 hours. Long, steady batch work is often cheaper on tuned job clusters with spot.

**Snowflake warehouse policies.** The finance team's Snowflake account follows the same ideas with different names. A warehouse should:

- **auto-suspend** (stop itself) after a short idle time, and start again when needed,
- be sized for its normal work, not for the worst query,
- have **statement timeouts** (a time limit per query),
- have a **resource monitor** that warns, and then stops it at a credit limit.

The exact setting names and defaults are in the Snowflake docs. Check them before you copy the sample in the code section.

**Fabric capacity control.** A Fabric F SKU (size) is a pool of capacity units (CUs), from F2 up to **F8192**. It is billed per second, with a one-minute minimum, and you can **pause** it. Two things change how you plan it:

- **Bursting and smoothing.** For a short time, an operation can use more than the SKU gives. That use is then spread over future 30-second periods. Interactive operations (a person waiting) are spread over 5 to 64 minutes. **Background operations are spread over 24 hours.** Almost all Warehouse operations count as background.
- **Throttling by overuse.** It depends on how much future capacity is already used up:
  - up to 10 minutes: no throttling,
  - 10 to 60 minutes: new interactive jobs wait 20 seconds,
  - 60 minutes to 24 hours: new interactive jobs are rejected,
  - over 24 hours: all new requests are rejected.

  Running jobs are never throttled. Pausing a capacity bills the built-up overuse at once.

A capacity sized for the busiest time sits idle all day. One sized for the average throttles at 7:00 AM. OmniRetail runs **separate production and development capacities**.

It pauses development outside working hours, moves background refreshes away from the dashboard time, and watches carryforward (overuse not yet paid off) before making it bigger. On-demand billing and F0 capacity are **preview**: try them, but do not plan production on them.

**Chargeback tagging: no owner, no compute.** None of these actions lasts unless someone owns each line of the bill. For example, nobody dares to switch off a cluster with no name on it, so it runs for another month. OmniRetail's tag standard has four required keys: `cost_center`, `owner_team`, `data_product` and `env`. The system forces them; it does not just ask:

- Databricks **cluster policies** make the tags required on every classic cluster and job. Serverless usage is tagged through the platform's usage and budget policies. Tags go into `system.billing.usage`, which is the source for chargeback.
- Azure Policy requires the same tags on resource groups and copies them to resources, as in [Tagging and cost allocation](#ea-finops/h-tagging-and-cost-allocation-walls-first-sticky-notes-second).
- Fabric capacities are set up per environment and domain, so workspaces link capacity cost to owners.
- Snowflake warehouses are per team, with query tags for more detail.

Start with **showback** (each team sees its own bill) for two months. Move to **chargeback** once people trust the numbers. [Showback vs chargeback](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars) covers the people side. The target here is clear: **untagged spend under 5%**.

#### Worked example: how a 05:00 load slows a 07:00 dashboard

Fabric smoothing is the action people misunderstand most. Before the month-5 review, on `fcomnibiprod` at F64 (timings illustrative):

1. A Warehouse load at 04:30 uses far more than F64. Warehouse work is **background**, so it is spread over the next **24 hours**. The capacity looks fine at 05:30, but the cost has only moved into the future.
2. The next load starts while yesterday's is still being paid off. The 7:00 AM dashboard's interactive queries arrive on top.
3. After **10 minutes** of future capacity is used, new interactive jobs wait 20 seconds. After **60 minutes**, they are rejected.
4. Moving to F128 hid the problem with twice the capacity. The real fix was to move background loads out of the dashboard time and watch carryforward: line 4 of the walk-down.

> **Boundary check:** FinOps removes **waste**, not cost you need. The cheapest compute is a job you stop running. Chapter 7's incremental pipeline saved more than spot, Photon and serverless together.

**Edge cases and exceptions:**

- **Spot machines taken at the worst time.** Losing workers during a huge last shuffle means doing the work again. Such jobs do not use spot.
- **Tags with spelling mistakes.** To a billing query, `finance`, `Finance` and `fin` are three cost centres. Allow only `cost_center` values from a master list, as the policy already does for `env`.

> **Mini-challenge:** At 4:00 PM the development Fabric capacity starts rejecting interactive queries. An engineer suggests pausing and starting it again "to clear the queue". What happens?

<details><summary>Answer</summary>

Pausing bills the built-up overuse at once and stops anything that is running (check the current docs for the exact behaviour). It only treats the effect. Find what created the overuse, usually a large background job spread across the day, and move it or make it smaller.

If development really needs more, ask for a bigger size. Do not use the pause button.

</details>


### The $60K walk-down

**In plain English:** a walk-down is a list that goes from today's bill to a target. Each line is one change, with an owner, an effect and a guard.

**An everyday example:** "I'll lose ten kilos" is a wish. "I stop buying biscuits" is a plan with a guard: the empty cupboard stops you when your will does not. Where this comparison fails: the business adds new work during the walk-down. That is why growth has its own line.

With owners and tags in place, Seema and Nisha build the walk-down. Every action belongs to one of Chapter 6's parts. Lines 1 to 5 are Chapter 6's quick wins and policies, which took the monthly cost to about $27K.

Lines 6 to 10 come later. Every number is illustrative. Every line has an owner and a check that proves the saving stayed:

| # | Lever | Chapter 6 slice | Owner | Monthly effect | How it is held |
|---|---|---|---|---|---|
| | **Month-5 baseline** | | | **$60.0K** | |
| 1 | Snowflake X-Large: auto-suspend on, right-sized, resource monitor | Snowflake X-Large ($14K) | finance data lead | −$11.0K | resource monitor alerts, warehouse settings in code |
| 2 | Scheduled jobs moved from all-purpose to job compute | All-purpose clusters ($17K) | Nisha | −$8.0K | cluster policy blocks all-purpose for jobs |
| 3 | Filters rewritten, liquid clustering and predictive optimization restore pruning | Full scans ($9K) | Nisha | −$6.0K | bytes scanned per query tracked |
| 4 | Fabric back from F128 to F64 (`fcomnibiprod`), background loads moved off the dashboard window | Fabric F64 to F128 ($8K) | Anita | −$4.0K | carryforward chart, scale-up needs a ticket |
| 5 | Dev SQL warehouses: auto-stop limits, classic ones moved to serverless | Idle dev warehouses ($5K) | Nisha | −$4.0K | warehouse settings in code, weekly drift check |
| | **After Chapter 6** | | | **$27.0K** | |
| 6 | Incremental vector pipeline replaces nightly re-embed | Planned work ($7K, incl. $6.5K re-embedding) | Nikhil | −$6.1K | tokens per day alert |
| 7 | Spot workers with on-demand driver for batch | All-purpose clusters ($17K) | Nisha | −$1.5K | policy default, opt-out by exception |
| 8 | Photon kept only where cost per run fell | All-purpose clusters ($17K) | Nisha | −$0.4K | per-job comparison, reviewed quarterly |
| 9 | Serverless for ad hoc and short jobs, net of new serverless spend | All-purpose clusters ($17K) | Nisha | −$0.3K | serverless usage by tag |
| 10 | Zombie jobs and clusters found through untagged spend | All-purpose clusters ($17K) | Seema | −$0.7K | untagged spend under 5% |
| | Growth against forecast: new Fabric workloads and a second chatbot | | product owners | +$6.0K | forecast reviewed monthly |
| | **Target** | | | **$24.0K** | |

*The actions total −$42.0K and growth adds $6.0K: $60.0K − $42.0K + $6.0K = $24.0K. What remains, by part:*

- *Snowflake $3.0K for the UK month-end close,*
- *jobs $6.1K,*
- *scans $3.0K,*
- *Fabric $4.0K at F64,*
- *dev warehouses $1.0K,*
- *planned work $0.9K,*
- *plus $6.0K of growth.*

Two rules keep a walk-down honest. First, **count savings against a forecast, not only against last month**. The business added Fabric work and a second chatbot in the same quarter.

That is growth, not failure, so it has its own line. Second, **put a guard on every line**. A saving without a guard is a one-time clean-up that grows back in a quarter.

#### Worked example: five levers, one slice, no double counting

Five lines work on the $17K all-purpose part. Each is measured against the bill **after** the line before it:

| Lever | Slice afterwards |
|---|---|
| Start | $17.0K |
| Line 2, jobs to job compute | $9.0K |
| Line 7, spot workers | $7.5K |
| Line 8, Photon where cheaper | $7.1K |
| Line 9, serverless, net | $6.8K |
| Line 10, zombies switched off | **$6.1K** |

Spot saves only $1.5K because it works on what line 2 left, and only on workers. Savings on the same part build on each other. Measure them in order, or five teams will claim the same dollar.

> **Boundary check:** the numbers are illustrative and at list price. A walk-down measures the bill, not the value. Cutting a job that finance needed "saves" money only until the month-end close fails.

**Edge cases and exceptions:**

- **Savings that only move.** Ad hoc (one-off) work moved to serverless makes the serverless line bigger. That is why line 9 is "net" (after subtracting). Always count the line that receives the work.
- **Growth that hides savings.** The total can go up while every guard works. Show unit costs, such as compute per million orders, next to the total.

## Boundaries, trade-offs and anti-patterns

You can't put a contract on everything at once. The skill is to know where to start, and what to leave alone.

### When to use it

"So we write a contract for every table?" asks Vikram.

"Only where a break wakes up somebody in another team," says Rekha.

- **Contracts:** for every dataset that crosses a team boundary and that someone would be paged about. Start with tier-1 sources (prices, orders, customers, inventory) and the gold tables behind executive reports. OmniRetail started with 40 tables, not 4,000.
- **Quality gates with quarantine:** between bronze and silver for every source you do not control, and on gold tables that drive money decisions, customers or regulators.
- **Batch distribution checks:** on any number column whose unit or scale could change upstream (prices, quantities, weights, currencies, percentages), and on the row count of every feed. For example, a supplier may start to send weights in grams, not kilograms.
- **Column-level lineage:** wherever a change could break things and there are many consumers. In practice, that means silver and gold.
- **FinOps tags and chargeback:** as soon as more than one team spends from the same platform. Start with showback.

### When NOT to use it

"I can send every team its bill on Monday," says Seema.

"With more than a third of it untagged?" asks Nisha. "They'll argue about the bill, and nobody will look at the clusters."

A good tool at the wrong moment costs you people's trust:

- **Contracts on exploration data or data only one team uses.** Contracts take effort to maintain. Spend it where a break hurts someone else.
- **Gates that repeat each other.** Say the same null check is in the producer's CI, Lakeflow, GX and dbt. That means four places to update and four alerts for one problem. Give each rule one enforcement point.
- **`expect_or_fail` on noisy, low-value feeds.** Say you fail the clickstream pipeline because 0.1% of events have no user agent (browser name). You stop data everyone needs to protect a field nobody uses. Quarantine or warn instead.
- **Chargeback before the numbers are trusted.** If teams believe their share is wrong, you get arguments, not savings. Use showback until the arguments stop.
- **Spot for streaming that needs fast results**, and **Photon by default without measuring**.

### Hard boundaries and costs

"So this can never happen again?" asks Vikram.

"Not this one," you say. "The next one will be something that nobody wrote a rule for." The honest limits:

- **Schema checks cannot see meaning.** Only value and distribution rules catch unit and meaning changes, and only if someone wrote them. Contracts state the meaning clearly; they do not enforce it by themselves.
- **Batch gates add delay and need history.** A distribution check needs a baseline (OmniRetail uses the last 28 days) and adds seconds to each micro-batch. A new feed has no baseline for its first weeks, so use fixed ranges until then.
- **Limits turn into noise.** A rule that fires every day gets switched to silent. For example, by the fifth false alarm about winter coats, nobody opens the message. Review the number of alerts every month.
- **Lineage has parts it cannot see.** Unity Catalog does not keep lineage across renames or record RDD code. Its system tables keep 395 days. Anything outside the platform appears only if someone registers it. For example, the finance extract to Snowflake is invisible until then. Treat lineage as very good evidence, not proof.
- **dbt constraints may not be enforced.** Model contracts check names and types before a build. On lakehouse platforms, `primary_key` and `foreign_key` constraints are often only information. Test them as well.
- **Licences changed in 2025–2026.** Soda Core v4 uses Elastic License 2.0. The full dbt v2 program is proprietary (free), while dbt OSS is Apache 2.0. Ask legal about both before you put them inside a product you sell.
- **Purview governance has a fixed date.** End of support is 2027-11-12, and new governance accounts cannot be created now. Anything you build there before you leave must be moved later.
- **Fabric throttling comes later, not at once.** Smoothing hides overuse until carryforward builds up. Then interactive work is delayed or rejected. Pausing a capacity bills the built-up overuse at once.

| Anti-pattern | What it looks like | The fix |
|---|---|---|
| Wiki contracts | a page that says "price is in dollars" | ODCS in Git, executed in CI and in the pipeline |
| Schema-only quality | type and column checks, no value rules | add validity and distribution rules for every critical column |
| Silent drop | `expect_or_drop` with no metric review | quarantine table, quarantine-rate alarm, age escalation |
| Fail on everything | one bad row stops the 7:00 AM dashboard | row rules quarantine, batch rules stop the line |
| Fresh but wrong | tiles show refresh time, not check status | SLIs measure the last **checked** commit |
| Catalogue as the gate | quality rules live only in the governance tool | rules live in contracts and run in pipelines; catalogues display results |
| Tag by request | "please tag your clusters" | cluster policies and Azure Policy make tags mandatory |

> **Mini-challenge:** A nervous team proposes "defence in depth". Every rule in the `product_prices` contract runs in producer CI, Lakeflow, GX and dbt. Any failure anywhere fails everything. Which anti-patterns (bad habits) is that?

<details><summary>Answer</summary>

**Gates that repeat each other** plus **fail on everything**. Four copies drift apart, one bad value raises four alerts, and any noisy copy blocks the 7:00 AM dashboard. Real defence in depth uses **different** checks at different layers. Layers should overlap in what they **protect**, not in what they **check**.

</details>

## Tool and architecture showdown

Three choices wait here: where a rule runs, who draws the map, and which machine does the work.

### Quality tools

"Four tools that check data," says Anita. "Which one is the best?"

"Read the second row first," says Nisha. "When a rule fails, Lakeflow can drop the row. GX tells you about it, and your own code must act."

"And Soda?"

"It reads a contract file directly. But legal is still reading its licence."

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

*There is no single best tool. Pick one tool per enforcement point, and create its rules from the ODCS contract where you can.*

### Lineage and catalogue options

"Can't we choose just one?" asks Nikhil.

"Unity Catalog knows Databricks. The OneLake catalog knows Fabric," says Rekha. "OpenLineage carries the news between tools. And look at the last column: we have to leave that one."

| Need | Unity Catalog | OpenLineage plus a backend | OneLake catalog | Purview Data Map |
|---|---|---|---|---|
| Databricks lineage, column level | native, automatic | possible, not documented on Databricks | via mirrored catalog, item level | scan-based, retiring |
| Airflow, dbt and other tools | external lineage API (Preview) | native events | no | push from some tools, retiring |
| Fabric items | publish to Fabric (Beta) | depends on tool | native | partial, retiring |
| Governance features | tags, ABAC, classification, monitoring | none, it is a format | domains, endorsement, insights | glossary, CDEs, data products, retiring |
| Long-term direction | strategic for Databricks | open standard | Microsoft's governance foundation | end of support 2027-11-12 |

### Compute cost levers

"Spot is the cheapest," says Anita. "Why isn't everything on spot?"

"The nightly batch can wait when a machine is taken away," says Nisha. "The stream from the tills can't."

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

*Every path ends with a tag policy. Compute without an owner is never an option.*

> **Mini-challenge:** a new SaaS returns feed arrives through Auto Loader in a Lakeflow pipeline. The rule: a refund is never more than its original order line. Which tool, and what action on failure?

<details><summary>Answer</summary>

Use a row-level consistency rule that joins to silver orders: a Lakeflow expectation with quarantine. The trap is timing. A return can arrive before its order. Quarantine "order not yet seen" with its own reason, and run it again automatically when the order arrives. Only refunds larger than a known order go to the owner.

</details>

## Production code and pipeline blueprints

Each example puts one rule into practice, from the contract file to the cost report.

> [!TIP]
> Start with tier-1 sources, such as prices, orders, customers and inventory.

Everything below runs with managed identities. Lakeflow pipelines and jobs use Unity Catalog permissions and the workspace's access connector. Nothing stores a password ([Managed identities and Key Vault](#sec-managed-identity)).

### 1. The ODCS contract for product_prices (v2.0.0)

This is the contract the pricing team publishes after the incident. It lives in their repository, next to the pricing engine's code. Field names follow ODCS v3. It shows the shape only: check the v3.2.0 JSON schema for exact spellings before you validate against it.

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
  - username: rekha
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

The contract states the unit twice on purpose: in the description, for people, and in `customProperties`, for tools. The batch median rule is the one that would have stopped the month-7 incident.

### 2. Producer CI: fail the pull request on a breaking change

A small check runs in the pricing team's pipeline. It compares two things with the contract in the pull request. One is the contract on the main branch. The other is a sample of real output from the test environment. It shows the shape only. Any tool that understands ODCS can do the comparison. Look at the list `breaking`: every entry is a change that looks harmless in a pull request.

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

A second step runs the contract's value rules (ranges, the unit) against the test environment's output after the integration tests. This step compares "2499.00" with the declared maximum and unit, and fails.

> **Watch out!** `required` can break things in both directions. A column that **stops** being required breaks **readers**, who suddenly get nulls. A column that **becomes** required breaks **writers**, such as a backfill (reload) of old data. That is why the check above flags both.

### 3. Lakeflow pipeline: row rules, quarantine and a batch gate

Row rules from the contract become expectations. Failing rows go to a quarantine table and do not disappear. The syntax follows the `dp` module. For decorator arguments you have not used before, it shows the shape only: check the current Lakeflow docs.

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

The batch gate cannot drop single rows. So it runs as **write-audit-publish** (write, check, then publish) in a small streaming job. Each micro-batch of candidate rows is checked as a whole. It is merged into the real silver table only if it passes.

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

An error raised inside `foreachBatch` stops the stream without committing the batch, so the checkpoint does not move. When the owner has fixed or approved the data, restart the stream, and it checks the same batch again. Until then, consumers keep reading the last good prices. That is "stop the line" in code.

> **Watch out!** `foreachBatch` is at-least-once: after a restart, the same `batch_id` runs again. The `MERGE` is idempotent by itself, but simple appends are not. That is why `append_once` deletes the earlier rows for that `batch_id` before appending. Without it, every held batch you check again appears twice in `price_median_ratio` and in the batch quarantine.

### 4. GX Core: the same batch rule outside Lakeflow

The finance extract runs in a normal Databricks job, not a pipeline, so it uses GX Core for checks. This is the GX 1.x API. It shows the shape only: check the GX Core docs for your version.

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

Soda v4 contracts are YAML files checked with `soda contract verify`. The structure below shows the idea. Check the Soda v4 contract language reference for exact keys before you use it, and read the Elastic License 2.0 terms.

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

The gold layer is built with dbt on Databricks SQL. The model contract stops `fct_sales` from building if its columns or types change. The unit test proves the staging model converts both units correctly while the old and new pricing engines both run.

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

Run unit tests only in CI (`dbt build --exclude-resource-type unit_test` in production). Run data tests in every run.

### 7. Freshness and correctness SLIs

A small job records, every five minutes, when each tier-1 table last got a commit that **passed its checks**. A view turns this into SLO results.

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

Writers set the commit tag with the Delta option `userMetadata` (or `spark.databricks.delta.commitInfo.userMetadata`) only after their gate passes. This lets the SLI tell "fresh" apart from "fresh and checked". The `fact_sales` SLO of 390 minutes means "yesterday's data, checked, by 06:30".

> **Watch out!** Do not judge a once-a-day table on every sample. `fact_sales` is loaded at night. So by mid-afternoon its last checked commit is always more than 390 minutes old, even on a perfect day. An average of five-minute samples would say it fails most of the time. That is why the view counts only the 06:30 sample for daily tables. Then compliance means "the share of days we were on time", which is exactly what the SLO promises.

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

For tools outside Databricks, send OpenLineage events. For Airflow 3 with the OpenLineage provider, you set it up with environment variables (shape only: check the provider docs for your version):

```bash
AIRFLOW__OPENLINEAGE__NAMESPACE=omni-airflow
AIRFLOW__OPENLINEAGE__TRANSPORT='{"type": "http", "url": "https://lineage.omni.internal", "endpoint": "api/v1/lineage"}'
```

For open-source Spark outside Databricks (for example a Spark job in Fabric or on AKS), you set up the listener on the session:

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

`first_on_demand: 1` keeps the driver on an on-demand machine. The workers use spot with a fallback. Photon is allowed but not the default, because it is kept only where the per-job comparison shows a lower cost per run. A second policy for interactive clusters needs the same tags and a short auto-termination (automatic shutdown).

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

The `UNTAGGED` row is the health measure for FinOps: OmniRetail alerts when it is more than 5% of the month's total. Azure VM and storage costs for the same clusters come through Cost Management with the same tags.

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

A scheduled automation suspends `fcomnidev` at 20:00 and starts it again at 07:00 on weekdays. It is an Azure Automation runbook or a Logic App, with a managed identity that has Contributor on the capacity only. The production capacity is never paused on a schedule. Its size is set from the capacity metrics.

### Production checklist

- [ ] Every tier-1 dataset has an **ODCS contract in Git**, owned by the producer, with units in `customProperties` and a semantic version.
- [ ] Producer CI **fails breaking changes** unless the major version goes up and there is a plan to retire the old one.
- [ ] Breaking changes use **dual publication** (old and new together) with a notice period. Lineage shows when consumers have moved.
- [ ] Bronze **saves** unexpected columns in the rescue column. Silver and gold keep **schema enforcement** on.
- [ ] Every important number column has **range** rules and a **batch distribution** rule against a recent baseline.
- [ ] Failed rows go to a **quarantine table** with reasons, contract version and batch, and can be run again.
- [ ] Every quarantine table has a **quarantine-rate alarm** (0.5%) and an **age alert** (24 hours).
- [ ] Batch failures **stop everything** for feeds where old but right is better than new but wrong.
- [ ] Each rule has **one** enforcement point: Lakeflow, GX, Soda or dbt, not all four.
- [ ] dbt gold models have **enforced contracts**. Unit tests run in **CI only**.
- [ ] Freshness SLIs measure the last **checked** commit. SLOs and error budgets are reviewed every month.
- [ ] Column-level **lineage** answers "who reads this column?" in one query, with external links registered.
- [ ] Non-Databricks tools send **OpenLineage**.
- [ ] A dated **Purview exit plan** finishes well before **2027-11-12**. No new governance work in Purview.
- [ ] Scheduled jobs **cannot** run on all-purpose clusters. Batch uses **spot workers** with an on-demand driver.
- [ ] **Photon** is on for a job only where the cost per run fell.
- [ ] Warehouses **auto-stop**. Snowflake warehouses have **resource monitors**.
- [ ] Fabric **dev capacity pauses** outside working hours. Production is sized from capacity metrics.
- [ ] Policy forces four **required tags**, and **untagged spend is under 5%**.
- [ ] Every line of the walk-down has an **owner** and a **guard**.

## War stories

Good rules fail too. One made too much noise, one spoke and nobody listened, and one had a hole.

> **War story:** *The gate that cried wolf.* (It gave too many false alarms.) In the first week of the price gate, the batch distribution rule held three batches. All were false alarms. A clearance sale really did halve the middle price of winter coats. The merchandising team started asking to turn the rule off. Instead, the rule got a **calendar of planned events**. Big promotions are registered before they happen, with the expected direction and size. The gate then allows a wider range for those categories and days. **Lesson:** a quality rule that ignores how the business really works gets switched off. A switched-off rule is worse than none, because everyone believes it is working.

> **War story:** *The quarantine nobody read.* A SaaS supplier feed had quarantined about 2% of its rows for five weeks before anyone noticed. All the rows were from one new warehouse whose code was missing from the reference table. So that warehouse's stock never reached silver, and the chatbot told customers its items were not available. The quarantine table had no rate alarm and no age alert. **Lesson:** quarantine with no owner and no time limit is only a slower way to drop data. Every quarantine table now has both. The source owner also gets a weekly "oldest quarantined row" report.

> **War story:** *The tag that found a zombie, and the gap that hid one.* (A zombie is a job that still runs but nobody needs.) Cluster policies made tags required. Untagged spend fell from 38% to 6% in a month. The newly visible lines showed a forgotten job cluster. It still ran an old forecasting job every hour. That is line 10 of the walk-down, turned off in one afternoon. A month later, the untagged line was back to 11%. A team had found that the classic cluster policy did not cover serverless notebooks. **Lesson:** require tags on every compute type you allow, including serverless and SQL warehouses. Alert on the untagged share, not only on the total.

## Interview corner

Practise explaining contracts, quality and cost with these questions.

More scenarios on contracts, platform trade-offs and FinOps are in [Interview bank · Tier 3](#de-interview-tier3).

**Q1. A producer changes a column from dollars to cents without changing its type. How should your platform have caught it?**

At three points:

1. **The producer's CI.** An ODCS contract states the column's unit and range. So a change of meaning is a major version, and a contract test on the producer's test output fails the pull request.
2. **The quality gate between bronze and silver.** Row rules check ranges. Most important is a batch rule that compares each category's median with a recent baseline. It stops the whole batch on a 100x jump, and consumers keep the last good data.
3. **Lineage.** Column-level lineage lists every consumer in seconds, so you know how far the damage can reach.

Schema checks alone would never catch it, because the schema did not change.

**Q2. Quarantine, drop or fail: how do you choose?**

Choose by what each kind of failure costs for that feed:

- **Quarantine** row problems in a feed where part of the data is still useful. Keep the reasons and run the rows again later, with a quarantine-rate alarm and an age alert. Good rows keep flowing.
- **Stop everything** for batch problems (scale jumps, half loads, a whole file loaded twice). Publishing them damages every total built on them.
- **Drop silently**: almost never right.

For prices I stop, because old but right is better than new but wrong. For clickstream I quarantine and continue.

**Q3. Purview's data governance features are retiring. What do you tell the CDO?**

Nothing breaks today, but we must stop investing now. On 2026-11-12 Microsoft announced that Unified Catalog, Data Map and classic governance are retiring. There are no new accounts, and support ends on 2027-11-12. Purview's security and compliance features (labels, DLP, audit) stay.

I would list what we hold there, then move it by capability:

- Databricks metadata and lineage to Unity Catalog,
- Fabric items and domains to the OneLake catalog,
- lineage across tools to OpenLineage,
- the glossary and critical data elements into ODCS contracts in Git, so we can take them anywhere.

Run old and new side by side for a quarter, and shut down a couple of months before end of support.

**Q4. Your Databricks bill is $60K a month. Where do you look first?**

First find the owners, then make things cheaper. Make tags required with cluster and usage policies, and measure untagged spend from `system.billing.usage`. Then fix the usual leaks, biggest first:

- scheduled jobs on all-purpose clusters (move them to job compute with a policy),
- idle or too-large SQL warehouses (auto-stop, right size, statement timeouts),
- full scans because pruning fails (liquid clustering and predictive optimization),
- batch on on-demand machines (spot workers with an on-demand driver).

Measure Photon and serverless for each workload. Do not turn them on everywhere. Every saving gets an owner and a guard. I report against a forecast, so growth is not taken as failure.

## Check your understanding

**1. Why did every schema check pass on the night prices became cents?**

<details><summary>Answer</summary>

The schema did not change: same column, same `DECIMAL(10,2)`. What broke was the **meaning**. Only value rules, rules across columns and distribution rules can see that.

</details>

**2. What happens if a price feed has only a row-level range rule and a whole category switches to cents?**

<details><summary>Answer</summary>

Expensive items are quarantined. Cheap ones pass at 100 times their price. So silver is both wrong and incomplete, while the pass rate looks healthy. A batch rule turns this into a stopped pipeline instead.

</details>

**3. Should your CDO keep adding glossary terms to Purview's Unified Catalog until the migration starts?**

<details><summary>Answer</summary>

No. It is in maintenance mode, with end of support on 2027-11-12. So every new term must be moved later. Put new terms in the Git glossary that contracts link to. Labels, DLP and audit do not change.

</details>

**4. A batch rule fails on the price feed, and a row rule fails on 0.1% of clickstream events. Stop the line or quarantine?**

<details><summary>Answer</summary>

Prices: stop, and keep showing the last good prices, because old but right is better than new but wrong. Clickstream: quarantine and continue, because a few missing clicks harm nobody.

</details>

**5. Spot or on-demand: the nightly `fact_sales` rebuild, and a POS stream with a one-minute latency target?**

<details><summary>Answer</summary>

The nightly batch: job compute, spot workers, on-demand driver. Spark recalculates lost parts, and a short delay costs nothing. The stream: on-demand, no spot. Losing a machine costs more in delay than the discount saves.

</details>

## Key takeaways

1. **A table is an API.** Give tier-1 datasets an ODCS contract in Git, with units, rules, SLAs, owners and semantic versions.
2. **Schema checks cannot see meaning.** Add value ranges and batch distribution rules for every important number.
3. **Quarantine rows, stop batches.** Good data flows, bad rows wait with reasons, and a strange whole batch stops the pipeline.
4. **One rule, one enforcement point.** Lakeflow expectations, GX, Soda or dbt, created from the contract where possible.
5. **Measure "fresh and checked", not just fresh.** SLIs, SLOs and error budgets use the last checked commit.
6. **Lineage must cross boundaries.** Unity Catalog inside Databricks, OpenLineage across tools, external links registered, OneLake catalog for Fabric.
7. **Leave Purview governance on purpose**, by capability, well before 2027-11-12. Security and compliance features stay.
8. **dbt changed shape in 2026.** v2 is GA as "dbt" and "dbt OSS", Core 1.12.8 is maintained, and Fabric is not yet on the v2 adapter list.
9. **No owner, no compute.** Required tags, showback then chargeback, untagged spend under 5%.
10. **Every saving needs a guard.** Job compute by policy, spot by default for batch, Photon only after measuring, warehouses that stop, capacities that pause.

## Next steps

- [Data orchestration and platform cheat sheet](#de-cheatsheet)
- [Interview bank, Tier 3](#de-interview-tier3)
- [The OmniRetail Data story and cross-link map](#de-story)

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
- Apache Spark: [Testing PySpark](https://spark.apache.org/docs/latest/api/python/getting_started/testing_pyspark.html); Databricks documentation: [Declarative Automation Bundles](https://learn.microsoft.com/azure/databricks/dev-tools/bundles/)
