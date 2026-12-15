---
title: Chapter 10 · Zero-downtime cross-engine and cloud migrations
track: Databases in Depth
date: 2026-12-02
summary: How ShopScale moved its on-premises SQL Server order warehouse to Azure SQL Hyperscale and its payouts service from SQL Server to PostgreSQL with minutes of write freeze and an instant rollback, using tool-neutral steps (assess, convert, initial load, change capture, dual-read validation, cutover, reverse replication), hedged tool choices after the retirement of classic DMS SQL scenarios and Azure Data Studio, validation queries, go/no-go criteria and the T-SQL to PL/pgSQL traps that break migrations.
---

## In short

A database migration is not a copy. A copy is the easy 80%. The hard 20% is that the source keeps changing while you copy it, the target behaves slightly differently from the source, and on the night you switch, you need to be able to switch back without losing a single order.

Every zero-downtime migration, whatever the engines and whatever the tool, follows the same seven steps:

1. **Assess.** Find every feature, dependency and caller that won't survive the move.
2. **Convert the schema.** Same engine: deploy it. Different engine: translate it, and test the translation like new code.
3. **Initial load.** Copy a consistent snapshot, remembering exactly which **log position** it represents.
4. **Change capture.** Replay every change made after that position (CDC, replication, MI link or log shipping) until the target trails the source by seconds.
5. **Validate with dual reads.** Compare counts, checksums and real query results from both sides, continuously, before anyone depends on the target.
6. **Cut over** with a rehearsed runbook: freeze writes, drain, confirm zero lag, flip the connection, unfreeze. Minutes, not hours.
7. **Keep an instant rollback**: reverse replication from the new target back to the old source, so "go back" is another flip, not a restore.

Key facts to anchor on:

- **Tooling changed in 2026.** The **classic** Azure Database Migration Service SQL Server scenarios retired on **2026-03-15**, and **Azure Data Studio** with its Azure SQL migration extension retired on **2026-02-28**. Microsoft points to the **MSSQL extension for VS Code**. Any runbook written before 2026 that names those tools needs rewriting. Name tools in your plan with "check the current docs" beside them, and keep the plan itself tool-neutral.
- **There is no confirmed first-party Microsoft tool for SQL Server to PostgreSQL.** Microsoft's documented PostgreSQL conversion tooling is for Oracle. SQL Server to PostgreSQL means third-party or manual tooling; check the current docs before you commit to a plan.
- **Each target constrains your change-capture options.** Azure SQL Managed Instance can be fed by the MI link or log replay. Azure SQL Database, including Hyperscale, can be a transactional replication **subscriber** but never a publisher. PostgreSQL needs a CDC pipeline (logical decoding, or a connector such as Debezium).
- **T-SQL and PL/pgSQL differ in ways that pass every unit test and fail in production**: identity values and sequences, case-insensitive collations, datetime precision and offsets, and how procedures handle transactions.

> 🔗 **Deep dive:** the general theory of moving data between services is in [Migrating data out of the monolith safely](#services-data/h-migrating-data-out-of-the-monolith-safely), and CDC pipelines into Event Hubs are in [Variant B: Debezium, Azure SQL CDC and Event Hubs](#messaging-outbox/h-7-variant-b-debezium-azure-sql-cdc-and-event-hubs). The network path from the datacentre is [Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute), and private DNS for the new endpoints is [On-premises to Azure: conditional forwarders](#az-private-endpoints-dns/h-on-premises-to-azure-conditional-forwarders). This chapter is the database engine's side of those stories.

## The production database crisis

### Month 9, Monday: the letter from the colocation provider

At 08:50 on Monday of month 9, Prakash Bhandari drops a PDF into the database channel with four words: "Read page two, please." Page two is a table with one row in bold: the last day of month 10, after which the provider will cut power to ShopScale's cage. Gangadhar opens the server inventory beside it. Two SQL Server nodes, bought before the company had a logo, hold every order ShopScale has ever taken, and one of them pays the merchants every hour. Kamala counts squares on the wall calendar. "Eight weeks," she says. "And payouts can't miss a single hour of them."

ShopScale's oldest database still lives where the company started: a two-node SQL Server failover cluster in a rented colocation datacentre. It holds the **order warehouse**, every order since day one plus the reporting tables that finance, merchant support and the fraud team query all day. It also holds a smaller database for the **payouts** service, which calculates what ShopScale owes each merchant and pays them hourly.

On Monday of month 9 the colocation provider confirms that ShopScale's cage contract ends at the close of month 10 and won't be renewed in that hall. The servers are out of hardware support anyway. Prakash Bhandari sets two goals in one sentence: "Both databases are in Azure by the end of month 10, and no merchant notices."

The estate, before and after:

```mermaid
flowchart LR
  subgraph Colo["Colocation datacentre, before"]
    WH["SQL Server cluster<br/>OrderWarehouse 6 TB<br/>Staging 400 GB"]
    PO["Payouts database<br/>300 million rows<br/>42 stored procedures"]
  end
  subgraph Azure["Azure, after month 10"]
    HS["Azure SQL Database<br/>Hyperscale, order warehouse"]
    PG["Azure Database for PostgreSQL<br/>payouts beside the ledger"]
  end
  WH -->|"initial load plus<br/>transactional replication"| HS
  PO -->|"initial load plus<br/>CDC through Event Hubs"| PG
  ER["ExpressRoute and<br/>VPN backup"] --- WH
  ER --- HS
```

*Two migrations, two different shapes. The warehouse changes platform but keeps its engine. Payouts changes engine, which is a much bigger job per row.*

Why two different targets:

- **The order warehouse** stays on the SQL Server engine. It's 6 TB and growing, it serves heavy reporting, and it needs read scale-out. Azure SQL **Hyperscale** fits: page servers hold the data, the log service feeds replicas, and up to 30 **named replicas** can serve finance and fraud reporting without touching the primary. (The alternative, Azure SQL Managed Instance, is weighed below.)
- **The payouts service** moves to **Azure Database for PostgreSQL flexible server**, next to Kamala Sundaram's payments ledger in `ledger.entries`. Payouts are computed from ledger entries, and running both in one engine means one transaction boundary for money, one backup story, and one team on call.

### Month 9, week 2: the inherited runbook

A consultancy had written a migration plan for the warehouse eighteen months earlier. It was thorough, and two of its central steps were now impossible: it used Azure Data Studio's migration extension to assess and drive the move, and the classic Database Migration Service to run it. Both had been retired earlier in the year. Gangadhar Shenoy, reading it on his first day on the project, found the third problem: its "cutover" was a backup and restore over the weekend.

The team timed a dry run of that approach. Copying a compressed full backup of 6 TB over the existing 1 Gbps Site-to-Site VPN took 19 hours; restoring it took another 7. A 26-hour write outage on the order warehouse means merchant reports, refunds and fraud checks stop for a full day. Not an option.

### Month 9, week 3: rehearsal 1 for payouts

Kamala's team converted the payouts schema with a mix of a third-party conversion tool and hand edits, loaded a snapshot into a test PostgreSQL server, pointed a copy of the payouts service at it, and replayed one hour of production traffic. Within 40 minutes they had four bugs, all from engine differences rather than code:

1. **Duplicate key on the first new payout.** The load had copied `PayoutId` values explicitly, but the new identity column's sequence still started at 1.
2. **Merchant lookups failed by email.** SQL Server's collation was case-insensitive; PostgreSQL's is case-sensitive by default. `Finance@Merchant.example` no longer matched `finance@merchant.example`.
3. **Payout cut-off times shifted.** A `datetimeoffset` column became `timestamptz`, which normalises to UTC and does **not** keep the original offset. Merchant-local cut-offs, displayed back to merchants, were now in UTC.
4. **One bad merchant rolled back the whole batch.** The hourly batch procedure in T-SQL committed each merchant's payout separately and logged failures. Its translation became a PostgreSQL function, which can't commit, so one bad merchant record rolled back the payouts for every merchant in that hour.

None of these would have been found by a schema diff, and all four would have reached production through a "copy and switch" migration. Each gets its own section below.

```mermaid
pie title Rehearsal 1 and the assessment, 61 findings by kind
  "Cross-database queries in the warehouse" : 14
  "SQL Agent jobs needing a new home" : 12
  "Engine translation differences in payouts" : 11
  "Tables without a primary key" : 9
  "Unknown callers found by login auditing" : 8
  "CLR and linked server dependencies" : 4
  "Retired tools in the old runbook" : 3
```

*Most findings were about dependencies and behaviour, not data volume. Volume decides how long the copy takes; dependencies decide whether the cutover works.*

### What you write on the whiteboard

You set three rules for both migrations, and Prakash signs them:

1. **The write freeze at cutover is measured in minutes**, with a written target: under 5 minutes for payouts, under 15 for the warehouse.
2. **Rollback is a flip, not a restore.** Before any traffic moves, reverse replication from the new target back to the old source must be running and validated, and it stays on for two weeks.
3. **Nothing cuts over without a go/no-go meeting** against written criteria, and any one red criterion means no-go.

Rukmini Oak adds a fourth: every cutover is rehearsed end to end at least twice, against production-sized data, with the real runbook, and timed.

> **Mini-challenge:** someone from finance proposes a shortcut for the warehouse: "Restore Friday's full backup into Hyperscale over the weekend, then apply the log backups taken since." Which of your rules does this break, and is there a target where the idea would work?
>
> <details><summary>Answer</summary>
>
> It fails before it reaches your rules: Azure SQL Database, Hyperscale included, can't restore a native SQL Server backup or apply log backups. That's what Managed Instance's log replay service does. Even on Managed Instance the plan breaks rule 2, because log replay has no built-in way back, so "rollback" would mean restoring the old server from backup.
>
> </details>

## Storage engine and core mechanics

### The seven steps, and why the log is the hero

**In plain English:** you copy the database once while it keeps running, then keep copying whatever changes after that, until the copy trails by seconds. Then you pause writes for a few minutes, let the copy take the last changes, and point the application at it, with a way back already running.

Think of moving a busy shop to a new building without closing. You don't move the stock in one night. You fit out the new shop, copy the stock list at 9 a.m. exactly, and move everything on that list. Meanwhile the old shop keeps selling, and every sale or delivery after 9 a.m. goes onto a running **change list**. You replay the change list at the new shop until it's only minutes behind. Then you put a "back in five minutes" sign on the old door, process the last few changes, and move the sign to the new door. And you keep the old shop's keys, with someone copying the new shop's changes back to it, in case the new building's roof leaks.

Where the analogy breaks: a shop's change list is written by people, who forget the odd sale. The transaction log can't forget. A change that isn't in the log never committed, which is why you replay the log rather than trusting the application to tell you what changed.

In a database, the "9 a.m. stock list" is a **snapshot at a known log position**, and the "change list" is the **transaction log** itself: the SQL Server log identified by **LSNs** (log sequence numbers), or the PostgreSQL **WAL** identified by its own LSNs. The log is the hero of every online migration, because it's the one ordered, complete record of everything that changed.

```mermaid
flowchart LR
  A["1 Assess<br/>features, callers, size"] --> S["2 Convert schema<br/>deploy or translate"]
  S --> L["3 Initial load<br/>snapshot at a known LSN"]
  L --> C["4 Change capture<br/>replay from that LSN"]
  C --> V["5 Dual-read validation<br/>counts, hashes, queries"]
  V --> G{"Go or no-go"}
  G -->|"go"| X["6 Cutover<br/>freeze, drain, flip"]
  G -->|"no-go"| C
  X --> R["7 Reverse replication<br/>instant rollback path"]
  R --> D["Decommission<br/>after the soak"]
```

*Steps 3 and 4 must agree on one log position, or you either miss changes or apply them twice. Step 7 is set up before step 6, not after.*

The handshake between steps 3 and 4 is the part most hand-rolled migrations get wrong:

```mermaid
sequenceDiagram
  participant Src as Source SQL Server
  participant Load as Initial load job
  participant CDC as Change capture
  participant Tgt as Target
  CDC->>Src: start capturing, record start LSN
  Load->>Src: begin snapshot, note snapshot LSN
  Load->>Tgt: bulk copy every table as of the snapshot
  Src-->>CDC: changes keep flowing while the copy runs
  Load-->>CDC: snapshot finished, its LSN is the handover point
  CDC->>Tgt: apply only changes after the snapshot LSN, in commit order
  CDC->>Tgt: apply idempotently, upsert by primary key
  Note over Src,Tgt: Lag shrinks from hours to seconds, then stays there
```

*Capture must start before the snapshot, and apply must start exactly after it. Idempotent upserts make a small overlap harmless; a gap is never harmless.*

Two properties make the replay safe:

- **Commit order.** Changes must be applied in the order the source committed them, at least per row and usually per transaction, or an update can land before the insert it modifies.
- **Idempotency.** If the apply step crashes and replays a few changes twice, the result must be the same. That's why apply steps upsert by primary key, and why **every replicated table needs a primary key**. The assessment found nine tables without one; each got a key (with the expand and contract method from [Chapter 9](#db-schema-migrations)) before any replication was configured.

#### Worked example: the handover on payouts

Here is rehearsal 2's payouts load, with the log positions simplified to small numbers (real LSNs are long hexadecimal triples):

| Time | What happens | Log position |
|---|---|---|
| 01:00 | CDC enabled on `dbo.Payouts` and `dbo.PayoutItems`; capture starts | 1,000 |
| 01:05 | The initial load opens its snapshot | 1,200 |
| 01:05 to 03:40 | 2.5 hours of live payouts keep committing on the source | 1,200 to 9,800 |
| 03:40 | The load finishes; the source is now at 9,800 | 9,800 |
| 03:41 | Apply starts from **1,200**, the snapshot's position, in commit order | 1,201 onwards |

Changes 1,000 to 1,200 are already inside the snapshot; replaying them would be harmless, because apply upserts by key. Now imagine apply had started at 9,800, "where the source is now". Every payout written between 01:05 and 03:40 would be missing, with no error anywhere.

Order matters inside the replay too. Payout 88123 is inserted at position 5,000 and marked `Paid` at 5,003. Applied out of order, the update upserts a `Paid` row, then the late insert overwrites it with the older `Pending` version. The payout looks unpaid on the target forever.

> **Boundary check:** the log records what happened **inside the database**: rows, and on some methods DDL. It doesn't carry logins, Agent jobs, server settings, files on disk or tables you didn't enable for capture. And a perfect replay copies data, not meaning: case-insensitive data arrives in a case-sensitive engine still looking identical.

**Edge cases and exceptions:**

- **`TRUNCATE TABLE` stops working.** SQL Server refuses it on tables published for transactional replication or enabled for CDC. A nightly job that truncates a staging table fails on the first night of the migration. Find these jobs in the assessment and switch them to batched deletes, or leave the table out of replication and reload it at cutover.
- **The source log can't truncate past unread changes.** If capture stops, the log keeps growing (`log_reuse_wait_desc` shows `REPLICATION`) until the disk fills. Alert on log use, not just on pipeline lag.
- **Never hand over by timestamp.** Two transactions can commit in the same millisecond, and server clocks drift. Use the log position; it's the only total order there is.

> **Mini-challenge:** Kamala's first prototype started the CDC connector *after* the snapshot finished, "to keep the capture tables small". In validation, counts matched for every day except one. Which day, and why?
>
> <details><summary>Answer</summary>
>
> The day the load ran. Changes committed while the snapshot was being copied were in neither the snapshot nor the stream, so that day's buckets came up short. Every other day was either fully in the snapshot or fully in the stream. Start capture first, record the snapshot's position, and apply from exactly there.
>
> </details>

### Step 1: assess

**In plain English:** before you move anything, find everything that will break: features the target lacks, programs nobody told you connect, and how long the copy and the catch-up will take on the network you actually have.

**The everyday analogy:** a removals surveyor walks every room before quoting. They find the piano in the loft (a CLR assembly), the shed at the bottom of the garden nobody mentioned (four reports on a forgotten VM), and measure the front door (the network link). Where the analogy breaks: a surveyor sees the whole house in one visit. Database callers only appear when they connect, so the audit must run long enough to catch the monthly ones.

The assessment answers four questions. Tools help, but the questions are the same with or without them.

**What won't run on the target?** For SQL Server to Azure SQL Database (including Hyperscale), the usual blockers are **cross-database queries** (three-part names), **SQL Server Agent** jobs, **CLR assemblies**, **linked servers**, and instance-level features such as cross-instance Service Broker. Azure SQL Managed Instance supports most of these, which is its main attraction. For SQL Server to PostgreSQL, almost everything procedural is a blocker until translated.

**Who connects?** The source's own records are better than any wiki. ShopScale ran a lightweight login audit (an Extended Events session capturing logins with host and application name) for 30 days, and found eight callers nobody had listed: two finance spreadsheets with live connections, a fraud notebook, a vendor's reconciliation job, and four scheduled reports on a forgotten VM. Each one needs a new connection string, a private network path and an Entra identity on the target.

**How big and how busy?** Data size decides how long the initial load takes. **Change rate** (log generated per hour, at peak) decides whether change capture can keep up, and how much bandwidth you need after the load. ShopScale's warehouse generated about 40 GB of log on a busy day: small next to 6 TB, which is why "copy once, then stream changes" works.

**What does the network allow?** 6 TB over 1 Gbps is about 13 hours at a perfect line rate, and real transfers rarely exceed 60% to 70% of it. ShopScale brought the planned ExpressRoute circuit forward to month 9 and kept the VPN as backup. Network design itself is the Azure Infrastructure track's job; the database question is just "how many hours does the copy take, and does change capture keep up during peak?".

> **Watch out!** Assessment tools report **features**. They don't report **behaviour**: case sensitivity, rounding, date arithmetic, error handling inside procedures. Rehearsal with real traffic finds those. Budget for both.

#### Worked example: the warehouse in numbers

Gangadhar's sizing note, with the arithmetic shown:

| Question | Working | Answer |
|---|---|---|
| Copy time over the VPN | 6 TB is 48,000 gigabits; at 1 Gbps that's 48,000 seconds, about 13.3 hours; at 65% real efficiency about 20 hours | Matches the 19 hours the dry run measured |
| Log generated during the 30-hour load | About 40 GB a busy day, so about 50 GB in 30 hours | Capture must hold and replay about 50 GB after the load |
| Does CDC retention cover it? | The default CDC retention is three days; the load takes 30 hours | Yes, once. A failed load restarted on day 2 doesn't fit, so raise retention before you start |

> **Boundary check:** an assessment is a photograph of a moving estate. Schema changes made after it, callers added in month 9, and quarterly or year-end jobs that didn't run during the 30-day audit are all invisible to it. Re-run the blocker queries before each rehearsal, and ask finance what only runs at year-end.

**Edge cases and exceptions:**

- **Dynamic SQL hides dependencies.** A three-part name built in a string never appears in `sys.sql_expression_dependencies`. Search the code and the procedure text as well as the catalogue.
- **Hard-coded addresses.** A connection string with the old server's IP address ignores your DNS flip. Search configuration repos for the old name *and* address.

### Choosing the target: Hyperscale or Managed Instance?

**In plain English:** keeping the SQL Server engine still leaves a choice about how much of the old instance comes with you. The more compatible the landing spot, the less you rewrite now and the more you run yourself later.

**The everyday analogy:** three places to live after selling the family house. A serviced flat (Hyperscale) is effortless and grows with you, but the garden shed, the workbench and the piano don't fit. A serviced house (Managed Instance) takes most of your furniture. Buying a house (a VM) takes everything, and the boiler is your problem at 2 a.m.

For the order warehouse, the choice was between three landing spots for the same engine:

| | Azure SQL Database Hyperscale | Azure SQL Managed Instance | SQL Server on an Azure VM |
|---|---|---|---|
| Compatibility with the on-premises instance | Database-scoped: no Agent, no cross-database queries, no CLR | Near-instance: Agent, cross-database queries, linked servers and CLR supported (check current docs for limits) | Full |
| Change capture from on-premises | Transactional replication with Hyperscale as a push subscriber (check current docs), or CDC-based pipelines | **MI link** (near real-time, availability-group based) or log replay | Availability groups, log shipping, anything |
| Read scale-out | Up to 30 named replicas, each with its own compute | Readable secondary in Business Critical | Whatever you build |
| Operations | Fully managed, storage grows on demand | Managed, instance-shaped | You patch and back up |
| Rollback path to on-premises | Needs a CDC-based reverse pipeline; Azure SQL Database can't publish replication | MI link failback, depending on SQL Server version (check current docs) | Availability groups |

```mermaid
quadrantChart
  title Landing spots for the order warehouse
  x-axis Low compatibility with the source --> High compatibility with the source
  y-axis High operations effort --> Low operations effort
  quadrant-1 Lift and shift, managed
  quadrant-2 Modernise, managed
  quadrant-3 Rarely the answer
  quadrant-4 Lift and shift, self-run
  Azure SQL Hyperscale: [0.35, 0.88]
  Azure SQL Managed Instance: [0.78, 0.72]
  SQL Server on a VM: [0.95, 0.20]
  Azure SQL General Purpose: [0.30, 0.80]
```

*Managed Instance minimises change today; Hyperscale minimises operations and maximises read scale tomorrow. The decision is how much refactoring you accept now.*

ShopScale chose **Hyperscale** and paid the refactoring bill up front:

- The 14 cross-database queries were resolved by merging `Staging` into `OrderWarehouse` as a `staging` schema.
- The 12 Agent jobs moved to scheduled Azure Functions and elastic jobs (check the current docs for elastic jobs' feature set).
- The four CLR and linked-server dependencies were rewritten in the application or replaced with CDC feeds.

Gangadhar's note in the decision record is worth copying: "If we had two months instead of eight weeks, or ten times as many Agent jobs, we would choose Managed Instance with the MI link and modernise later. The MI link's built-in failback is a real advantage for rollback." Remember too that leaving Hyperscale is restricted: a reverse migration goes only to General Purpose, and only for a limited window after you moved in (check the current docs for the window and conditions). After that, the way out is an export or a copy into a new database. ShopScale was already on vCore and planned to stay on Hyperscale, so that was acceptable.

#### Worked example: what the 61 findings cost on each target

The instance-level findings in the pie chart decide most of the answer:

| Findings | On Managed Instance | On Hyperscale |
|---|---|---|
| 14 cross-database queries | Mostly run unchanged | Schema merge into `OrderWarehouse` |
| 12 Agent jobs | Run in the instance's own Agent | Rebuilt as Functions and elastic jobs |
| 4 CLR and linked-server dependencies | Mostly supported (check limits) | Rewritten or replaced with CDC feeds |
| 9 tables without a primary key | Fixed either way | Fixed either way |
| 8 unknown callers | Re-pointed either way | Re-pointed either way |

Thirty of the 61 findings nearly vanish on Managed Instance; on Hyperscale they become the three-week refactor in the plan. ShopScale paid those three weeks once to get read scale-out and less to operate for years.

> **Boundary check:** this comparison is for one read-heavy reporting workload. Don't reuse the verdict for a write-heavy OLTP database where commit latency matters more than read replicas, and don't read "Hyperscale" as "no limits": each size still has log rate and compute ceilings (check the current docs).

**Edge cases and exceptions:**

- **Agent jobs that run operating-system steps** (CmdExec or PowerShell) can't become elastic jobs, which run T-SQL. Move them to Functions or Azure Automation, and give each a managed identity.
- **The server clock.** Azure SQL Database always runs on UTC, while Managed Instance lets you pick a time zone when you create it. A source on local time is one more point for Managed Instance if you can't fix the `GETDATE()` callers in time.

### Step 2: convert the schema

**In plain English:** create the tables, types and code on the target. Same engine, it's a deployment. Different engine, it's a translation, and a translation needs tests like any new code.

**The everyday analogy:** translating a contract. A word-for-word translation can be grammatical and mean something different: "table a motion" means "discuss it" in London and "shelve it" in Washington. Where the analogy breaks: a human translator can ask what you meant. A conversion tool can't, so characterisation tests ask on its behalf.

**Same engine (warehouse).** Extract the schema as a `.dacpac` with SqlPackage, deploy it to the target, and apply the refactoring above as normal migrations. Deploy **without** non-clustered indexes, foreign keys and triggers on the target at first: indexes slow the bulk load, foreign keys fail on partially loaded tables, and triggers would fire on replicated changes. All three are added after the initial load, online.

**Different engine (payouts).** Translation is software development. The schema is the easy part; types, identity, collations and procedures are where behaviour changes. ShopScale treated it like a rewrite with a test suite: every one of the 42 procedures got characterisation tests that ran the same inputs through the SQL Server original and the PostgreSQL translation and compared outputs. The traps that suite caught are in their own section below.

```mermaid
erDiagram
  MERCHANTS ||--o{ PAYOUTS : receives
  PAYOUTS ||--|{ PAYOUT_ITEMS : contains
  MERCHANTS {
    bigint merchant_id PK
    text payout_email "citext or ICU collation, was CI_AS nvarchar"
    text time_zone "IANA name, new column"
  }
  PAYOUTS {
    bigint payout_id PK "identity, sequence reset after load"
    bigint merchant_id FK
    timestamptz cutoff_utc "was datetimeoffset"
    text cutoff_local_offset "kept explicitly"
    numeric amount_usd "was money"
    text status
  }
  PAYOUT_ITEMS {
    bigint payout_item_id PK
    bigint payout_id FK
    bigint ledger_entry_id "joins ledger.entries"
    numeric amount_usd
  }
```

*The PostgreSQL payouts model. Every comment marks a translation decision that a mechanical conversion would have got wrong.*

#### Worked example: a characterisation test, run once

Kamala's suite feeds the same inputs to the T-SQL original and the PL/pgSQL translation and diffs the outputs. One run on the payout calculation, with illustrative numbers:

| Input set | Cases | Matched | Differed | Cause |
|---|---|---|---|---|
| Random merchant-hours from production | 450 | 450 | 0 | |
| Merchants whose refunds exceed sales | 20 | 12 | 8 | `money` rounding vs `numeric` |
| Merchants in zones that changed clocks that week | 30 | 27 | 3 | Offset lost in `timestamptz` |

The random sample found nothing; every difference came from the odd cases chosen on purpose. Each became a written decision.

> **Boundary check:** characterisation tests prove the new code does what the old code did, bugs included. They don't prove the old code was right, and they only cover the inputs you chose, so choose the strange ones deliberately.

**Edge cases and exceptions:**

- **Generated columns.** PostgreSQL rejects explicit values for a `GENERATED ALWAYS AS (...) STORED` column, so the CDC sink must leave such columns out of its inserts.
- **Identifier length.** PostgreSQL truncates names to 63 bytes, while SQL Server allows 128 characters. Two long names that differ only after character 63 become the same name.

### Step 3: the initial load

**In plain English:** copy a picture of every table, frozen at one moment, as fast as the target can absorb it, and write down exactly which moment the picture shows.

**The everyday analogy:** moving a library. Sixteen vans carrying different shelf ranges beat one van making trips, and you put books on bare shelves first and print the catalogue cards (the indexes) afterwards. Where the analogy breaks: this library keeps lending during the move, so you also need the log position that says which loans the vans already know about.

The load copies a consistent snapshot as fast as the target can absorb it:

- **Parallelise by key range.** Split large tables into ranges of the clustered key and copy ranges in parallel streams. One stream per table is the slowest possible plan for a 6 TB database dominated by three tables.
- **Load into bare tables.** Clustered index (or primary key) only. Build secondary indexes online after the load, in parallel.
- **Respect the target's log rate.** Azure SQL governs log write rate per service objective, so a bigger compute size during the load (scaled down afterwards) shortens it. Hyperscale's log service is designed for high throughput, but the limit still exists; check the current docs for your size.
- **For PostgreSQL, use `COPY`.** It's far faster than row-by-row inserts. Create tables `UNLOGGED` only if you understand that an unlogged table is truncated after a crash and isn't replicated; ShopScale didn't, because the payouts load was small enough to run logged.
- **Record the snapshot's log position.** Whatever does the copy, the change capture must start applying from exactly that point.

ShopScale's load times (illustrative, from rehearsal 2): the warehouse snapshot took about 30 hours over ExpressRoute with 16 parallel streams, and the payouts snapshot took under 3 hours. Neither number matters to merchants, because both happen while the source stays fully live.

#### Worked example: one stream per table vs sixteen by range

Three tables held most of the warehouse's 6 TB. The first rehearsal plan copied each table in its own single stream, and the largest table alone set the finish time: on the order of three days (illustrative). Splitting the three large tables into key ranges and running 16 streams brought the whole load to about 30 hours. Going to 32 streams didn't help: the target's log write rate was already at its ceiling.

> **Boundary check:** parallel streams help until the network or the target's log rate saturates; past that, more streams only add waiting. And streams that start at different moments don't share one snapshot position: hand over at the **earliest** stream's position and let idempotent upserts absorb the overlap.

**Edge cases and exceptions:**

- **Heaps can't be split by key.** A table with no clustered key has no ranges to parallelise on, one more reason the nine keyless tables got primary keys first.
- **Throttling looks like slowness.** On Azure SQL, log rate governance shows up as `LOG_RATE_GOVERNOR` waits and a high `avg_log_write_percent` in `sys.dm_db_resource_stats`. Check those before adding streams.
- **PostgreSQL needs statistics after `COPY`.** Run `ANALYZE` on loaded tables before validation, or the first queries plan against empty statistics and look like a performance failure.

### Step 4: change capture and replication

**In plain English:** after the snapshot, something must carry every later change to the target, in order, until cutover. Which something depends on the target, and on how you plan to come back.

**The everyday analogy:** post redirection after a house move. Log shipping sends a sack of letters every 15 minutes that the new house can't open until you move in. The MI link is a pneumatic tube. Transactional replication is a courier who delivers each letter in order, but only in one direction. A CDC pipeline is a courier firm you run yourself, which can drive both ways. Where the analogy breaks: a lost letter gets noticed eventually; a dropped change is only caught by validation.

Once the snapshot is in place, something must carry every later change across. The options depend on the target, and each has a different rollback story. Treat every row in this table as "check the current docs for your exact versions", because support matrices change.

| Method | How it works | Targets | Reverse direction for rollback | Watch for |
|---|---|---|---|---|
| **Log shipping and log replay** | Ship log backups and restore them continuously on the target | Azure SQL Managed Instance (log replay service), SQL Server on a VM | Not built in | Target is not readable until cutover; cutover means a final log backup |
| **MI link** | Availability-group technology replicates from SQL Server to Managed Instance in near real time | Azure SQL Managed Instance only | Failback to SQL Server depends on source version (check current docs) | Version and CU prerequisites on the source |
| **Transactional replication** | Log Reader agent publishes committed changes; distribution agent pushes them | Azure SQL Database (including Hyperscale, check current docs) as a **push subscriber**, Managed Instance | Azure SQL Database **can't be a publisher**, so no reverse with this method | Every published table needs a primary key; schema changes during replication need care |
| **CDC plus a pipeline** | SQL Server CDC (or PostgreSQL logical decoding) feeds a connector such as Debezium into Event Hubs, then a sink applies changes | Any target, including PostgreSQL | Yes, by running a second pipeline in the other direction | You own ordering, idempotency, type mapping and monitoring |
| **Application dual-write** | The app writes to both stores | Any | Yes | The dual-write trap: two writes are not atomic without an outbox |

ShopScale's choices:

- **Warehouse to Hyperscale:** transactional replication, with the on-premises instance as publisher and distributor and Hyperscale as a push subscriber. It's mature, it applies changes in commit order, and the DBAs knew it. For the rollback path (Azure back to on-premises), they built a **CDC-based reverse pipeline** from the Hyperscale database (check the current docs for CDC support on your tier) into the old instance, tested in both rehearsals.
- **Payouts to PostgreSQL:** CDC on the SQL Server `Payouts` database, read by a Debezium SQL Server connector, through Event Hubs' Kafka-compatible endpoint, applied to PostgreSQL by a sink that upserts by primary key. The reverse path for rollback was the mirror image: PostgreSQL logical decoding, a Debezium PostgreSQL connector, and a sink into SQL Server.

#### Worked example: the purge that made lag climb

During rehearsal 2 a monthly job purged 12 million old rows from a warehouse reporting table in one `DELETE` (illustrative numbers). On the source it took four minutes. Transactional replication delivers each row change as its own command at the subscriber, so the purge reached Hyperscale as 12 million single-row deletes. Lag climbed from 2 seconds to 40 minutes and took two hours to drain.

The fixes were boring, which is the point: the purge was rewritten as 50,000-row batches with a short pause, and the go/no-go lag criterion was measured across the month-end week, not a quiet Tuesday.

> **Boundary check:** change capture keeps the target current; it doesn't make it correct, and its ordering promise has a scope. Transactional replication applies in commit order; a Kafka-style pipeline only guarantees order **within a partition**, so key each topic by primary key. Anything outside the captured tables (new tables, sequences, and on most methods DDL) doesn't travel.

**Edge cases and exceptions:**

- **A new column on a CDC table isn't captured.** A CDC capture instance is fixed to the columns that existed when it was created. Adding a column needs a second capture instance and a switch-over in the connector, so agree a schema freeze.
- **Parents and children travel separately.** Each table has its own topic, so a `PayoutItems` row can arrive before its `Payouts` row. Keep foreign keys off the target until cutover, then add and validate them ([the two-step constraint](#db-schema-migrations/h-5-postgresql-lock-timeout-ddl-with-retries-and-the-two-step-constraint)).

> **Mini-challenge:** the payouts sink reads the `PayoutItems` topic with 8 partitions keyed by `PayoutItemId`, in parallel. Rehearsal shows rare foreign-key violations from `payout_items` to `payouts`, and once an item whose amount went backwards. Two problems, two causes: what are they?
>
> <details><summary>Answer</summary>
>
> The foreign-key violations come from **cross-topic** ordering: an item can arrive before its payout, because the two tables' topics are independent. Drop the constraint until cutover, or park the item and retry until its parent exists. The amount going backwards is an **in-partition** problem: if the sink applies one partition's messages in parallel or out of order, two updates to the same item can swap. Apply each partition strictly in order, or compare the source log position and ignore older changes.
>
> </details>

> **Aha!** The direction you'll *need* replication in after cutover is the opposite of the direction you set up first. Design the reverse path at the same time as the forward path. If the target can't publish (Azure SQL Database can't publish transactional replication), you need a different mechanism for the way back, and you want to know that in month 9, not on cutover night.

### T-SQL to PL/pgSQL: the four traps that break migrations

Rehearsal 1's four bugs are the classic set. Each looks like a detail and behaves like an outage.

**In plain English:** the two engines use the same words for things that behave differently. A translation that compiles can still hand out a duplicate id, miss a match, shift a time or roll back far too much.

**The everyday analogy:** British and American English. "First floor", "pants" and "table a motion" are all valid in both, and mean different things. Where the analogy breaks: in a conversation someone frowns and asks. A database answers confidently and wrongly, and only a test with real data notices.

#### Identity columns and sequences

SQL Server's `IDENTITY` and PostgreSQL's `GENERATED ... AS IDENTITY` look the same, and both hand out increasing numbers. The difference is in what happens when you load rows with **explicit** ids, which every migration does.

- SQL Server, with `IDENTITY_INSERT ON`, moves the identity's current value forward if you insert a higher value.
- PostgreSQL's identity is backed by a **sequence**, and explicit inserts (`OVERRIDING SYSTEM VALUE` on a `GENERATED ALWAYS` column) **don't touch the sequence**. After loading 300 million payouts, the sequence still says 1. The first new payout collides.

So the sequence must be set **after the last replicated change and before the first native write**, which means **inside the cutover freeze**, not after the initial load:

```sql
SELECT setval(pg_get_serial_sequence('payouts.payouts', 'payout_id'),
              (SELECT max(payout_id) FROM payouts.payouts));
```

Add a safety gap (ShopScale jumped by 1,000,000) so that a straggling replicated insert can't collide with a new one. Logical replication in PostgreSQL before version 19 doesn't replicate sequence values at all; PostgreSQL 19 adds logical replication of sequences, but on Azure Database for PostgreSQL flexible server version 19 is a single-region preview today, so plan for 18 and set sequences yourself.

Related translations: `SCOPE_IDENTITY()` becomes `INSERT ... RETURNING payout_id`; `@@IDENTITY` (which can return an id from a trigger's insert) has no equivalent and should never have been used; sequence gaps from rolled-back transactions and cached values are normal in both engines, so no business rule may depend on ids being gapless.

> **Boundary check:** resetting the sequence fixes collisions, not ordering. Ids from a cached sequence aren't handed out in commit order, so "the highest id is the latest payout" was never safe in either engine. Order by a timestamp or the log position instead.

**Edge cases and exceptions:**

- **"MAX plus one" tables.** Some old tables have no identity; the application reads `MAX(id) + 1`. There's no sequence to reset, and the same race exists under concurrency on both engines. Replace it with a sequence during translation.
- **Several sequences per table.** Generate every `setval` from the catalogue, not by hand, so none is forgotten.

> **Watch out!** The same trap fires in reverse during a rollback. PostgreSQL-generated ids replicated back into SQL Server arrive with `IDENTITY_INSERT`, which advances the identity, so SQL Server is usually fine, but check with `DBCC CHECKIDENT ('dbo.Payouts', NORESEED)` as a step in the rollback runbook rather than assuming.

#### Collation and case sensitivity

The on-premises instance used `SQL_Latin1_General_CP1_CI_AS`: **c**ase-**i**nsensitive, **a**ccent-**s**ensitive. In SQL Server, `WHERE PayoutEmail = 'finance@merchant.example'` matches `Finance@Merchant.example`, and a unique index rejects two emails that differ only in case. PostgreSQL's default collations are **deterministic**: strings are equal only if their bytes are equal.

Three ways to get case-insensitive behaviour in PostgreSQL:

| Option | How | Trade-offs |
|---|---|---|
| `citext` extension | Column type `citext` | Simple; check it's on your server's allow-list of extensions; some operators and index types behave differently |
| Nondeterministic ICU collation | `CREATE COLLATION ci (provider = icu, locale = 'und-u-ks-level2', deterministic = false)` and use it on the column | Standards-based and precise; pattern matching such as `LIKE` has restrictions on nondeterministic collations in some versions (check current docs), and comparisons cost more |
| Normalise and index an expression | Store as typed, query `lower(payout_email) = lower($1)`, index `lower(payout_email)` | Fast and explicit, but every query must remember to use `lower()` |

ShopScale used a nondeterministic ICU collation on the handful of columns that need it (emails, merchant handles), and made everything else case-sensitive on purpose.

Other collation-shaped differences to test:

- **Trailing spaces.** SQL Server pads with spaces before comparing, so `'abc' = 'abc  '` is true. In PostgreSQL, for `varchar` and `text`, it's false. Trim on load, and check the source for values with trailing spaces before you decide.
- **Sort order.** `ORDER BY merchant_name` can return a different order in the two engines. That breaks keyset pagination that relies on name order, and any validation hash that orders by a text column.
- **NULL ordering.** SQL Server sorts NULLs first in ascending order; PostgreSQL sorts them last unless you say `NULLS FIRST`.
- **Identifiers.** PostgreSQL folds unquoted identifiers to lower case. `PayoutId` becomes `payoutid` unless quoted everywhere forever. Convert names to `snake_case` once, in the schema translation.
- **Reverse replication.** If PostgreSQL ever accepts two values that differ only in case, replicating them back into a case-insensitive unique index in SQL Server fails. Keep uniqueness rules identical on both sides for as long as the rollback path is live.

**Edge cases and exceptions:**

- **Accents are a separate setting.** `und-u-ks-level2` is case-insensitive but accent-sensitive, which matches `CI_AS`. Level 1 would also make `José` equal `Jose`, which the source never did.
- **Near-duplicates already in the data.** Check the source for values differing only in case before adding a case-insensitive unique rule, or the load fails halfway.

#### Date and time precision, offsets and the server clock

| SQL Server type | Precision | PostgreSQL target | What changes |
|---|---|---|---|
| `datetime` | Rounded to increments of .000, .003 or .007 seconds | `timestamp(3)` or `timestamp` | Values are already rounded; comparing to millisecond-precise values from elsewhere fails |
| `datetime2(7)` | 100 nanoseconds | `timestamp` (microseconds) | The seventh digit is lost; PostgreSQL rounds to microseconds |
| `datetimeoffset` | 100 ns plus an offset | `timestamptz` | Stored as UTC; **the original offset is not kept** |
| `date`, `time` | | `date`, `time` | Mostly safe |

The fixes ShopScale applied:

- Convert `datetime2(7)` explicitly to six digits on the source side for validation (`CONVERT(datetime2(6), col)`), so both engines compare the same rounded value.
- Keep the offset where it has business meaning. Payout cut-offs are shown to merchants in their local time, so the PostgreSQL model has `cutoff_utc timestamptz` plus the merchant's IANA time zone, from which the local time is derived correctly through daylight-saving changes.
- **Know your server clock.** The on-premises instance ran on local time, so `GETDATE()` and every `datetime` column it defaulted held local time, with a repeated hour every autumn. Azure SQL Database runs on **UTC**: the same `GETDATE()` returns a different time after the move, even with no engine change. The warehouse migration converted those columns to UTC during the load (interpreting the ambiguous autumn hour by a documented rule) and replaced `GETDATE()` defaults with `SYSUTCDATETIME()`.
- In PostgreSQL, `now()` is the **start of the transaction**, while `clock_timestamp()` is the actual current time. A T-SQL `SYSUTCDATETIME()` inside a long loop translates to `clock_timestamp()`, not `now()`.

**Edge cases and exceptions:**

- **The spring gap.** On the night clocks go forward, local times such as 01:30 never existed. Converting server-local `datetime` values to UTC needs a rule for those too, not only for the repeated autumn hour.
- **Values the old side can't hold.** PostgreSQL accepts dates before 1753 and the special value `infinity`; SQL Server's `datetime` accepts neither. A rollback that replicates one of them back fails, so add check constraints on the target for as long as reverse replication runs.

#### Transactions inside procedures

This is where line-by-line translation does the most damage, because the two languages have different models.

| | T-SQL | PL/pgSQL |
|---|---|---|
| Where code runs | Procedures can `BEGIN TRAN` and `COMMIT` freely; nesting is counted by `@@TRANCOUNT` | **Functions** run inside the caller's transaction and can't commit. **Procedures** (`CALL`) can `COMMIT` and `ROLLBACK`, but only when not called inside an explicit transaction block |
| After an error | Depends: many errors abort only the statement and the transaction continues, unless `SET XACT_ABORT ON` | Any error aborts the whole transaction; later statements fail until rollback |
| Error handling | `BEGIN TRY ... END TRY BEGIN CATCH ... END CATCH`; work done before the error stays in the open transaction | `BEGIN ... EXCEPTION WHEN ... THEN ... END`; everything inside the block is **rolled back automatically** (a subtransaction), then the handler runs |
| Committing inside error handling | Allowed | Not allowed inside a block that has an exception handler |

The rehearsal bug: the T-SQL batch procedure looped over merchants, and for each one ran `BEGIN TRAN`, the payout logic, `COMMIT`, with a `CATCH` that rolled back that merchant and logged the error. The first translation was a PL/pgSQL **function** with the loop but no per-merchant error block. One merchant with a bad bank reference raised an error, and the entire hour's batch, for every merchant, rolled back.

The correct translation is a **procedure** with an inner block per merchant and the `COMMIT` outside it:

```sql
CREATE OR REPLACE PROCEDURE payouts.create_payout_batch(p_cutoff timestamptz)
LANGUAGE plpgsql AS $$
DECLARE m record;
BEGIN
  FOR m IN SELECT merchant_id FROM payouts.merchants WHERE is_active ORDER BY merchant_id LOOP
    BEGIN
      CALL payouts.create_payout_for_merchant(m.merchant_id, p_cutoff);
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO payouts.batch_errors (merchant_id, error_text, failed_at)
      VALUES (m.merchant_id, SQLERRM, clock_timestamp());
    END;
    COMMIT;   -- outside the exception block: one transaction per merchant, like the original
  END LOOP;
END $$;
```

Two cautions. Each `EXCEPTION` block starts a subtransaction, and very large numbers of subtransactions inside one transaction have known performance costs in PostgreSQL, which is one more reason to commit per merchant. And the caller must invoke it with `CALL` outside an explicit transaction; through Npgsql, that means not wrapping the call in a `BeginTransaction()`.

> **Boundary check:** the procedure pattern needs a procedure, not a function, called outside any transaction block. Anything that wraps every database call in a transaction, as some data-access layers do, silently turns `COMMIT` into an error.

**Edge cases and exceptions:**

- **Savepoints.** T-SQL's `SAVE TRANSACTION` has no direct equivalent inside PL/pgSQL, which doesn't accept `SAVEPOINT` commands. A nested `BEGIN ... EXCEPTION ... END` block is the way to roll back part of the work.
- **Return codes.** A T-SQL integer return status becomes an `INOUT` parameter (`OUT` from PostgreSQL 14), so callers change too.

#### The smaller traps

| T-SQL | PostgreSQL | The trap |
|---|---|---|
| `SELECT TOP (10)` | `LIMIT 10` | Also `OFFSET ... FETCH` exists in both; `TOP` with ties needs care |
| `ISNULL(a, b)` | `COALESCE(a, b)` | `ISNULL` uses the first argument's type, which can truncate |
| `'a' + NULL` | `'a' \|\| NULL` | Both return NULL; `concat()` ignores NULLs in both |
| `LEN(s)` | `length(s)` | `LEN` ignores trailing spaces |
| `money` | `numeric(19,4)` | `money` arithmetic rounds differently; the reason for Chapter 9's change too |
| `bit` | `boolean` | Validation must normalise both to 0 and 1, or true and false |
| `uniqueidentifier` | `uuid` | SQL Server sorts GUIDs by their last bytes first; ordering by a GUID differs between engines |
| `WITH (NOLOCK)` | Remove it | MVCC readers never block writers in PostgreSQL |
| `#temp` tables | `CREATE TEMP TABLE` | Frequent temp tables churn the PostgreSQL catalogue; prefer CTEs or arrays |
| `MERGE` | `INSERT ... ON CONFLICT` | PostgreSQL has `MERGE` (15 and later), but `ON CONFLICT` is the safer upsert under concurrency |
| `@@ROWCOUNT` | `GET DIAGNOSTICS n = ROW_COUNT` or `FOUND` | Must be read immediately after the statement |
| `RAISERROR` or `THROW` | `RAISE EXCEPTION ... USING ERRCODE` | Application code that matched SQL Server error numbers must match SQLSTATE codes |

> **Mini-challenge:** the night after a rehearsal flip, merchant support complains that the portal's "oldest unpaid first" list now shows merchants who have never been paid at the **end** of the list instead of the top. The query is unchanged apart from `TOP` becoming `LIMIT`. What happened, and what's the fix?
>
> <details><summary>Answer</summary>
>
> NULL ordering. Never-paid merchants have a NULL `last_payout_at`. SQL Server sorts NULLs first in ascending order; PostgreSQL sorts them last. Add `NULLS FIRST` to the `ORDER BY`, and add the query to the dual-read sample, because no schema diff would ever have flagged it.
>
> </details>

### Step 5: dual-read validation

You never trust a migration because the tool said "completed". You trust it because you compared the data three ways.

**The everyday analogy:** a wine importer checking a shipment. Count the cases on each pallet; open a sample case and check every label against the manifest; then taste a few bottles. Counting finds the missing pallet, labels find the swapped bottle, and only tasting finds the wine that turned. Where the analogy breaks: a shadow read costs no bottle, only load on the target, which is why it's sampled.

**Layer 1: counts per bucket.** Row counts per day (for time-based tables) or per key range, on both sides, compared continuously. Cheap, and finds missing ranges.

**Layer 2: content hashes per bucket.** For each bucket, build a canonical text form of each row, hash the ordered rows, and compare the bucket hashes. Mismatching buckets are split and compared again until you find the rows. The canonical form is where cross-engine validation succeeds or fails: dates as ISO 8601 with exactly six fractional digits in UTC, decimals with a fixed scale, booleans as `0` or `1`, GUIDs in lower case, NULL as a fixed marker, text in UTF-8 (SQL Server hashes `nvarchar` as UTF-16 unless you convert it), and rows ordered by primary key, never by a text column.

**Layer 3: dual reads of real queries.** The application, for a sample of requests, runs the same read against both stores, returns the source's answer, and logs any difference. This is the only layer that catches **behaviour** differences such as case-insensitive matching or sort order, because it exercises the real queries.

```mermaid
sequenceDiagram
  participant M as Merchant portal
  participant API as Payouts API
  participant Old as SQL Server source
  participant New as PostgreSQL target
  participant Log as Mismatch log
  M->>API: GET payouts for merchant 40017
  API->>Old: query, primary path
  API->>New: same query, shadow path, 10 percent sample
  Old-->>API: 212 rows
  New-->>API: 211 rows
  API-->>M: return the source answer only
  API->>Log: mismatch, merchant 40017, row count 212 vs 211
  Note over Log: Triage found a payout email differing only in case
```

*The shadow path never answers the user. It produces evidence. Every mismatch must be explained before go/no-go, and "replication lag" is an explanation only if the row converges within seconds.*

ShopScale's rule for layer 3: shadow reads compare **after a short delay** (5 seconds) so that replication lag isn't reported as a mismatch, and every mismatch class gets a ticket. Rehearsal 2 still produced 23 mismatch classes; all were explained or fixed before go/no-go.

> **Boundary check:** validation proves the copies agreed at the moments you looked, on the paths you exercised. Shadow reads never test write paths (a default, a trigger, a procedure), and a quiet fortnight says nothing about month-end, which is why criterion 3 demands a business peak.

**Edge cases and exceptions:**

- **Today's bucket never holds still.** Hash only closed buckets, older than the lag plus a margin, and re-check a mismatch once before raising it.
- **Pages are lists; compare sets.** Collations sort names differently, so rows near a page boundary hop between pages. Compare shadow results by key, and give every paged `ORDER BY` a unique tie-breaker.

### Step 6: the cutover runbook

The cutover is a short, boring, rehearsed sequence. Boring is the goal.

**The everyday analogy:** a Formula 1 pit stop. Every person has one job, the order never varies, and the two seconds come from hundreds of rehearsals, not from hurrying. Where the analogy breaks: a pit stop never runs backwards. Yours must, which is step 7.

```mermaid
gantt
  title Months 9 and 10, both migrations
  dateFormat YYYY-MM-DD
  axisFormat Week %W
  section Assess and convert
  Login audit and assessment :a1, 2026-09-01, 14d
  Warehouse refactor, schema merge and jobs :a2, after a1, 21d
  Payouts translation and characterisation tests :a3, after a1, 21d
  section Load and replicate
  ExpressRoute ready, warehouse initial load :l1, 2026-09-22, 4d
  Transactional replication catching up :l2, after l1, 3d
  Payouts snapshot and CDC pipeline :l3, 2026-09-29, 3d
  section Validate and rehearse
  Counts, hashes and dual reads :v1, after l3, 14d
  Rehearsal 2 with reverse replication :v2, after v1, 3d
  Rehearsal 3, timed end to end :v3, after v2, 3d
  section Cut over
  Payouts go or no-go and cutover :c1, after v3, 1d
  Warehouse go or no-go and cutover :c2, after c1, 7d
  section Soak and decommission
  Reverse replication kept live :s1, after c2, 14d
  Colocation cage handed back :s2, after s1, 3d
```

*Payouts went first: smaller, and its rollback was simpler to rehearse. The dates are placeholders for "month 9, week 1" onwards.*

The payouts cutover, as run (illustrative times, UTC):

```mermaid
timeline
  title Payouts cutover night
  section Prepare
    02.00 : Go or no-go call, all criteria green
          : Merchant banner already live since Friday
    02.10 : Hourly payout scheduler paused after the 02.00 batch
  section Freeze
    02.20 : Payout settings API switched to read-only
          : Writes drained, last source LSN recorded
    02.22 : CDC lag reaches zero, final counts and hashes match
    02.23 : Sequences set with a safety gap
  section Flip
    02.24 : Feature flag points the payouts service at PostgreSQL
          : Reverse pipeline starts from the current PostgreSQL LSN
    02.25 : Read-only mode lifted, write freeze lasted 5 minutes
  section Watch
    03.00 : 03.00 payout batch runs on PostgreSQL and reconciles
    04.00 : Go-forward confirmed, rollback stays armed for 14 days
```

*Five minutes of frozen writes, zero minutes of frozen reads. The night's only drama was waiting for the 02.00 batch to finish before pausing the scheduler.*

The runbook's structure, which is the same for both migrations:

1. **T minus 1 week:** go/no-go criteria reviewed; communications sent; rollback rehearsed in rehearsal 3.
2. **T minus 1 hour:** go/no-go call. Every criterion green, or stop.
3. **Freeze:** stop writers in a controlled order. Schedulers first, then write APIs to read-only (reads keep working). Record the source's final log position.
4. **Drain and confirm:** change capture lag reaches zero, meaning the target has applied everything up to the recorded position. Run final counts and bucket hashes on the hot tables.
5. **Fix identity:** set sequences (PostgreSQL) or check identity seeds (SQL Server).
6. **Stop forward, start reverse:** stop the forward pipeline, then start the reverse pipeline from the target's current position. Never run both at once on the same tables, or changes loop forever.
7. **Flip:** switch the connection. ShopScale used a feature flag in Azure App Configuration for payouts (the service shipped with both data access layers) and a connection-string switch through App Configuration plus a private DNS update for the warehouse. If DNS is part of the flip, lower its TTL days in advance (see [how TTLs affect a migration](#sd-interview-tier1/h-q2-how-does-dns-work-and-what-is-a-ttl-how-do-ttls-affect-a-migration)).
8. **Unfreeze**, then watch error rates, latency, reconciliation and reverse lag.
9. **Decide:** go-forward confirmed, or rollback. The decision owner is named in the runbook.

#### Worked example: the warehouse freeze budget

The warehouse target was under 15 minutes. Rehearsal 2 blew it at 24, and the timed log showed why:

| Step | Rehearsal 2 | Rehearsal 3 | What changed |
|---|---|---|---|
| Pause schedulers, APIs to read-only | 2 min | 2 min | |
| Drain replication to zero lag | 3 min | 2 min | Freeze started only when lag was under 5 seconds |
| Final counts and hashes | 14 min | 4 min | Hash only the last 48 hours of hot tables; older buckets were already proven |
| Identity check, stop forward, start reverse | 3 min | 3 min | |
| Flip and smoke tests | 2 min | 2 min | |
| **Total** | **24 min** | **13 min** | |

None of the steps got faster by trying harder. The freeze shrank because work moved out of it.

> **Boundary check:** read-only mode freezes only the writers you control. Anything that writes straight to the database (a forgotten job, a spreadsheet) must be fenced at the database, or the "final log position" you record isn't final.

**Edge cases and exceptions:**

- **Pooled connections outlive the flip.** Re-pointing configuration doesn't close connections already open to the old server. Fence the old source and clear pools or restart instances as a runbook step.
- **In-flight transactions.** A write that began before read-only can commit after you note the final position. Record it only when no write transactions are open on the source.

> **Mini-challenge:** at 02.22 lag reads zero, but today's payouts bucket differs by one row between the engines. Gangadhar's instinct is "flip now, chase it tomorrow". You're the decision owner. What do you do?
>
> <details><summary>Answer</summary>
>
> Don't flip. Wait a minute and re-hash; if the row still differs, find it. One row after zero lag means an unfenced writer or a dropped change, and any unexplained mismatch is red: unfreeze the source and try another night.
>
> </details>

### Step 7: instant rollback with reverse replication

A rollback that needs a restore isn't instant; a rollback that loses the orders taken since cutover isn't a rollback. Reverse replication solves both: from the moment of the flip, every change on the new target streams back to the old source, so the old source is always seconds behind and a flip back loses nothing. Lag here behaves like any replica's lag ([replication lag anomalies](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them)).

**The everyday analogy:** a trapeze net. It goes up before the first jump, someone checks it for holes, and it stays up until the act is over. A net folded in a box under the ring isn't a net. Where the analogy breaks: a net just hangs there. A reverse pipeline is a live system that can fall behind, which is why its lag is a rollback trigger in its own right.

```mermaid
stateDiagram-v2
  [*] --> Forward: source live, forward replication to target
  Forward --> Frozen: cutover starts, writes paused
  Frozen --> Forward: no-go during freeze, unfreeze on source
  Frozen --> Flipped: lag zero, stop forward, start reverse, flip
  Flipped --> Soaking: writes on target, reverse keeps source warm
  Soaking --> RollingBack: trigger fires, freeze target writes
  RollingBack --> Forward: reverse lag zero, flip back to source
  Soaking --> Decommissioned: 14 days clean, reverse stopped
  Decommissioned --> [*]
```

*Every state before Decommissioned has a way back. Decommissioning is the migration's one-way door, like contract in Chapter 9.*

```mermaid
flowchart LR
  subgraph After["After the flip"]
    App["Payouts service"]
    PG["Azure Database for PostgreSQL"]
    Dbz["Debezium PostgreSQL<br/>connector"]
    EH["Event Hubs"]
    Sink["SQL Server sink<br/>upsert by key"]
    Old["Old SQL Server<br/>read-only for users"]
  end
  App --> PG
  PG -->|"logical decoding"| Dbz
  Dbz --> EH
  EH --> Sink
  Sink --> Old
  Mon["Reverse lag alert<br/>above 30 seconds"] -.-> EH
```

*The old database is kept warm, not live. Users can't write to it, only the reverse sink can, so a flip back is just the cutover runbook run in the other direction.*

Rollback triggers were written down before the night, so nobody had to argue at 03:00: payout reconciliation mismatches above zero that can't be explained within 30 minutes; payouts API error rate above 1% for 10 minutes; p95 latency above twice the baseline for 15 minutes; or the reverse pipeline lagging more than 5 minutes (because then the rollback itself would lose data).

> **Boundary check:** reverse replication protects you from the new **platform** failing. It doesn't protect you from bad **data**: a bug that writes wrong amounts on PostgreSQL replicates faithfully back to SQL Server. And if PostgreSQL itself is down, the changes the reverse pipeline hadn't sent yet are stuck there; your rollback loses whatever the lag was.

**Edge cases and exceptions:**

- **Schema changes during the soak.** A column added on PostgreSQL in week one has nowhere to go on SQL Server. Keep a schema freeze, or additive changes only with a reverse mapping, until decommission.
- **Loops.** Forward and reverse running on the same tables bounce changes between engines forever. Stop one before starting the other.

> **Mini-challenge:** day 9 of the soak. A deploy writes wrong amounts to 3,000 payouts on PostgreSQL before anyone notices. Someone says, "Roll back to SQL Server!" Will it help?
>
> <details><summary>Answer</summary>
>
> No. The reverse pipeline has already copied the wrong amounts to SQL Server, so you'd roll back to the same bad data. Fix forward: revert the deploy and correct the affected payouts with compensating entries checked against `ledger.entries`. Rollback is for a misbehaving platform, not for data your own code got wrong.
>
> </details>

> **Watch out!** Reverse replication must carry the same type, collation and identity rules as the forward path, in the opposite direction. A PostgreSQL `timestamptz` going back into a `datetimeoffset` column arrives as UTC with offset zero; that's correct as an instant, but any report on the old side that showed local offsets changes. Decide which differences are acceptable during a rollback window and write them down.

### Go/no-go criteria

| # | Criterion | Green means |
|---|---|---|
| 1 | Change capture lag | Under 5 seconds at p99 for the last 7 days, including a peak |
| 2 | Counts and hashes | Three consecutive full passes with zero unexplained mismatches |
| 3 | Dual reads | Mismatch rate under 0.01% and every mismatch class explained or fixed |
| 4 | Performance | Top 20 queries by total time within 120% of source p95 on the target |
| 5 | Rehearsals | Two full timed rehearsals within the freeze target, one including a rollback |
| 6 | Reverse path | Reverse replication tested end to end, with a real flip back in rehearsal |
| 7 | Recovery | Backups and point-in-time restore proven on the target with a test restore |
| 8 | Security | Entra-only authentication, managed identities, private endpoints and no public access |
| 9 | Observability | Dashboards and alerts live for the target, the reverse pipeline and reconciliation |
| 10 | People and calendar | Named on-call (Gangadhar for SQL, Kamala for PostgreSQL, Rukmini as incident lead), no month-end or sale event within 72 hours |

Any single red is a no-go. The payouts cutover was a no-go once, in week 6, because criterion 6 was red: the reverse sink had never been tested with a PostgreSQL-generated id. That cost a week and avoided a rollback that would have failed.

> **Boundary check:** the board only measures what you wrote on it. Every criterion needs a number and a source on the night ("within 120% of source p95", not "performance acceptable"), and each rehearsal's surprise should become a new row, never a waiver.

### The tools, with their hedges

The steps above are deliberately tool-neutral, because tools change faster than migrations take. As of this chapter's date:

- **Retired:** the classic Azure Database Migration Service SQL Server scenarios (retired **2026-03-15**) and **Azure Data Studio** with its Azure SQL migration extension (retired **2026-02-28**). Don't build a new plan on either.
- **The current Azure Database Migration Service** is Microsoft's managed service for moving SQL Server to Azure SQL Managed Instance, SQL Server on Azure VMs and Azure SQL Database. Which scenarios are online and which are offline differs by target; check the current docs before you rely on it for a near-zero-downtime move.
- **The MSSQL extension for VS Code** is where Microsoft points former Azure Data Studio users. Check the current docs for which assessment and migration features it carries.
- **SqlPackage** (`.dacpac` and `.bacpac`) for schema extraction and deployment between SQL Server and Azure SQL; bacpac is too slow for multi-terabyte data.
- **Azure Catalyst** (formerly Azure Migrate) for discovering and assessing an estate; check the current docs for its SQL assessment features.
- **SQL Server to PostgreSQL:** no confirmed first-party Microsoft tool. Use third-party or manual tooling and check current docs: open-source options include pgloader (bulk load with type mapping) and Debezium (CDC connectors), and several commercial schema and code converters exist. Microsoft's documented PostgreSQL conversion tooling (in the PostgreSQL extension for VS Code) is for **Oracle**, not SQL Server.
- **Azure Data Factory** for bulk copy at scale between many sources and sinks; check the current docs for performance guidance on your source and sink.

Whatever the tools, the plan should still read correctly if you cross out every product name. If it doesn't, you've written a tool manual, not a migration plan.

> **Boundary check:** "supported" in a docs matrix means a scenario works, not that it meets your freeze target at your size. A tool earns its place in the runbook in a timed rehearsal with production-sized data.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **The full seven steps** when the write freeze must be minutes, the database is too large to copy inside an acceptable window, or the business can't tolerate a rollback that loses data.
- **Same-engine replication** (MI link, log replay, transactional replication) when the engine stays SQL Server: it's mature, ordered, and needs no type mapping.
- **CDC pipelines** when the engine changes, or when the target can't be fed any other way.
- **Reverse replication** whenever the cost of a failed cutover is higher than the cost of running a second pipeline for two weeks, which, for anything holding money, is always.
- **Cross-engine moves** when there's a lasting reason: one engine for one domain (payouts next to the ledger), licensing, a feature the target has and the source lacks. Not because one engine is fashionable.

### When NOT to use it

- **Small databases with an acceptable window.** A 50 GB internal database that can be offline for an hour on a Sunday: backup, restore, test, switch. The seven steps cost weeks.
- **Read-only or append-only archives.** Copy, validate and switch; there are no changes to capture.
- **Engine changes without a characterisation test suite.** If you can't compare old and new procedure outputs on real inputs, you're not ready to change engines, whatever the tools promise.
- **Application dual-writes across two databases as the main sync method.** Two writes to two stores are not atomic; without an outbox you'll drift (see [the dual-write trap](#messaging-outbox/h-two-systems-one-promise)). Use the log.

### Hard boundaries and costs

- **You pay for two estates.** Source, target, pipelines and Event Hubs all run at once for the whole replication and soak period. Budget months, not days.
- **Schema freeze during replication.** Most replication and CDC setups need care or re-initialisation when the source schema changes. Agree a schema freeze (or a documented process for additive changes) for the replication window.
- **Primary keys are mandatory.** Transactional replication, CDC-based upserts and validation by key all need them. Add missing keys with expand and contract first.
- **Azure SQL Database can't publish transactional replication.** Plan another reverse path for rollback from Azure SQL Database or Hyperscale.
- **PostgreSQL replication slots retain WAL.** A slot whose consumer stops keeps every WAL segment since its position, and the server's storage fills. Monitor slot lag and drop slots you no longer need.
- **Logical replication doesn't carry sequences before PostgreSQL 19**, and doesn't carry DDL. Sequences are a cutover step; DDL is a release step on both sides.
- **Network bandwidth bounds the initial load**, and peak change rate bounds catch-up. Measure both in the assessment.
- **The old source must be fenced at flip.** If any forgotten caller can still write to it, you have two primaries. Make it read-only for users at the database level.

> **How to choose:** start from the write freeze the business accepts and the rollback it needs. Hours of freeze and "restore is fine": backup and restore. Minutes of freeze, same engine: the platform's replication (MI link for Managed Instance, transactional replication into Azure SQL Database) plus a CDC reverse path where the platform has none. Minutes of freeze, different engine: CDC both ways, characterisation tests for every procedure, and a dual-read period long enough to cover a business peak.

> **Mini-challenge:** three more databases are in the cage. (a) An 80 GB internal HR database that may be offline for four hours on a Sunday. (b) A 2 TB archive of merchant statements, appended once a month. (c) A 900 GB SQL Server fraud database with 40 Agent jobs and CLR, a 10-minute freeze, and a rollback requirement. Which approach for each?
>
> <details><summary>Answer</summary>
>
> (a) An offline copy rehearsed to fit the window: backup and restore if the target is Managed Instance or a VM, an export and import otherwise. (b) Copy, validate, switch, then land the next monthly append on the new side; there's nothing to capture in between. (c) Managed Instance with the MI link: the Agent jobs and CLR come along, the link gives minutes of freeze, and its failback (version-dependent, check the current docs) gives the rollback.
>
> </details>

## Cross-engine comparison

| Concern | SQL Server / Azure SQL | PostgreSQL (flexible server) | Cosmos DB for NoSQL |
|---|---|---|---|
| Source of changes | Transaction log: CDC tables, change tracking, replication Log Reader | WAL through logical decoding and replication slots | Change feed (latest version; all versions and deletes with continuous backup) |
| Can publish replication | SQL Server and Managed Instance yes; **Azure SQL Database no** | Yes (logical replication publications) | Change feed is the publication |
| Fast bulk load | `bcp`, `BULK INSERT`, parallel range copies | `COPY` | .NET SDK bulk execution |
| Identity | `IDENTITY`, advances on explicit inserts | Sequence-backed identity, **not** advanced by explicit inserts | No server-side identity; ids come from the client |
| Default string comparison | Collation-defined, often case-insensitive | Deterministic, case-sensitive | Case-sensitive |
| Time precision | `datetime2` to 100 ns; `datetimeoffset` keeps the offset | Microseconds; `timestamptz` stores UTC only | Whatever string or number you store; ISO 8601 strings are usual |
| Transactions in server code | Procedures commit freely; error behaviour depends on `XACT_ABORT` | Procedures can commit outside exception blocks; any error aborts the transaction | Stored procedures are transactional within one logical partition |
| Cutover lever | Connection string, DNS, failover group listener | Connection string, DNS, flag selecting the data layer | Client endpoint and container names |

**SQL Server and Azure SQL** are the easiest *source*: the log is rich, CDC is built in, and same-engine replication options are mature. Azure SQL Database is a less flexible *target* for rollback because it can't publish. **PostgreSQL** is an excellent target and a capable source thanks to logical decoding, but it asks you to manage replication slots carefully and to translate identity, collation, time and transaction semantics by hand. **Cosmos DB** migrations look different again: there is no schema to convert, but there's a data model to redesign, and the change feed is both the CDC source and the natural reverse path. ShopScale's month-6 catalogue redesign used exactly that: bulk load into the new containers, change feed to keep them current, dual reads, then flip (modelling details are in [Chapter 7](#db-cosmos-partitioning) and [Chapter 8](#db-cosmos-modeling)).

## Scripts and Azure tuning

### 1. T-SQL: the assessment queries

```sql
-- Cross-database references (blockers for Azure SQL Database)
SELECT DISTINCT OBJECT_SCHEMA_NAME(d.referencing_id) + '.' + OBJECT_NAME(d.referencing_id) AS referencing_object,
       d.referenced_database_name, d.referenced_entity_name
FROM sys.sql_expression_dependencies AS d
WHERE d.referenced_database_name IS NOT NULL;

-- Tables without a primary key (blockers for replication and keyed upserts)
SELECT s.name AS schema_name, t.name AS table_name
FROM sys.tables AS t JOIN sys.schemas AS s ON s.schema_id = t.schema_id
WHERE OBJECTPROPERTY(t.object_id, 'TableHasPrimaryKey') = 0;

-- CLR assemblies, linked servers and Agent jobs
SELECT name, permission_set_desc FROM sys.assemblies WHERE is_user_defined = 1;
SELECT name, product, provider FROM sys.servers WHERE is_linked = 1;
SELECT j.name, j.enabled FROM msdb.dbo.sysjobs AS j ORDER BY j.name;

-- Datetime columns that may hold server-local time
SELECT OBJECT_SCHEMA_NAME(c.object_id) AS schema_name, OBJECT_NAME(c.object_id) AS table_name,
       c.name AS column_name, ty.name AS type_name, dc.definition AS default_definition
FROM sys.columns AS c
JOIN sys.types AS ty ON ty.user_type_id = c.user_type_id
LEFT JOIN sys.default_constraints AS dc ON dc.object_id = c.default_object_id
WHERE ty.name IN ('datetime', 'datetime2', 'smalldatetime')
  AND OBJECTPROPERTY(c.object_id, 'IsUserTable') = 1;
```

And the login audit that found the eight unknown callers:

```sql
CREATE EVENT SESSION login_audit ON SERVER
ADD EVENT sqlserver.login (
  ACTION (sqlserver.client_app_name, sqlserver.client_hostname, sqlserver.server_principal_name, sqlserver.database_name))
ADD TARGET package0.event_file (SET filename = N'login_audit', max_file_size = 256, max_rollover_files = 20)
WITH (STARTUP_STATE = ON);
ALTER EVENT SESSION login_audit ON SERVER STATE = START;
```

### 2. T-SQL: CDC on the payouts source

```sql
USE Payouts;
EXEC sys.sp_cdc_enable_db;
EXEC sys.sp_cdc_enable_table
     @source_schema = N'dbo', @source_name = N'Payouts',
     @role_name = NULL, @supports_net_changes = 0;
EXEC sys.sp_cdc_enable_table
     @source_schema = N'dbo', @source_name = N'PayoutItems',
     @role_name = NULL, @supports_net_changes = 0;

-- Is the capture job keeping up? latency is in seconds
SELECT TOP (10) start_time, end_time, duration, tran_count, latency
FROM sys.dm_cdc_log_scan_sessions ORDER BY start_time DESC;
```

Check CDC retention (`sys.sp_cdc_change_job`) is longer than the longest pipeline outage you could tolerate; if the connector falls behind the cleanup job, changes are lost and you must re-snapshot.

### 3. T-SQL: a push subscription into Hyperscale (shape only)

```sql
-- On the on-premises publisher, after the publication exists. Shape only: check the current docs
-- for subscriber support on your tier and for initialising a multi-terabyte subscriber.
EXEC sp_addsubscription
     @publication = N'pub_orderwarehouse',
     @subscriber = N'sql-shopscale-wh.database.windows.net',
     @destination_db = N'OrderWarehouse',
     @subscription_type = N'Push',
     @sync_type = N'replication support only';   -- data already loaded and verified for those tables
```

Initialising a subscriber this size is its own design decision: the snapshot agent for small tables, manual synchronisation for the largest ones, with the writers of those tables quiesced while the copy point is fixed. Rehearse it.

### 4. SQL: counts and aggregates per bucket, both engines

Cheap, portable, and run every 15 minutes during the validation period.

```sql
-- SQL Server source
SELECT CONVERT(date, SWITCHOFFSET(CutoffAt, '+00:00')) AS bucket_utc,
       COUNT_BIG(*) AS row_count, SUM(CAST(Amount AS decimal(19,4))) AS total_usd,
       MIN(PayoutId) AS min_id, MAX(PayoutId) AS max_id
FROM dbo.Payouts
WHERE CutoffAt >= @from AND CutoffAt < @to
GROUP BY CONVERT(date, SWITCHOFFSET(CutoffAt, '+00:00'))
ORDER BY bucket_utc;
```

```sql
-- PostgreSQL target
SELECT (cutoff_utc AT TIME ZONE 'UTC')::date AS bucket_utc,
       count(*) AS row_count, sum(amount_usd) AS total_usd,
       min(payout_id) AS min_id, max(payout_id) AS max_id
FROM payouts.payouts
WHERE cutoff_utc >= $1 AND cutoff_utc < $2
GROUP BY 1
ORDER BY 1;
```

### 5. C#: row-hash validation across engines

Hashing in SQL on both sides is tempting, but SQL Server hashes `nvarchar` as UTF-16 and PostgreSQL hashes UTF-8, and each engine formats dates and decimals its own way. ShopScale hashes in the validator instead, from one canonical form.

```csharp
static string Canon(object? v) => v switch
{
    null or DBNull => "␀",                                             // fixed NULL marker
    DateTimeOffset d => d.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.ffffff"),
    DateTime d => DateTime.SpecifyKind(d, DateTimeKind.Utc).ToString("yyyy-MM-dd'T'HH:mm:ss.ffffff"),
    decimal m => m.ToString("F4", CultureInfo.InvariantCulture),
    bool b => b ? "1" : "0",
    Guid g => g.ToString("D"),                                              // lower case
    string s => s.TrimEnd(),                                                // SQL Server ignores trailing spaces
    _ => Convert.ToString(v, CultureInfo.InvariantCulture)!
};

static async Task<(long Rows, string Hash)> HashBucketAsync(DbCommand cmd, CancellationToken ct)
{
    using var sha = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
    long rows = 0;
    await using var r = await cmd.ExecuteReaderAsync(ct);                   // ORDER BY primary key on both sides
    var fields = new string[r.FieldCount];
    while (await r.ReadAsync(ct))
    {
        for (int i = 0; i < r.FieldCount; i++) fields[i] = Canon(r.GetValue(i));
        sha.AppendData(Encoding.UTF8.GetBytes(string.Join('␟', fields) + "\n"));
        rows++;
    }
    return (rows, Convert.ToHexString(sha.GetHashAndReset()));
}
```

Round `datetime2(7)` to six digits in the source query (`CONVERT(datetime2(6), col)`) so both sides hash the same instant. When a bucket's hashes differ, halve the bucket and compare again; twenty rounds find one bad row in a million.

### 6. C#: shadow reads in the payouts API

```csharp
public async Task<IReadOnlyList<PayoutDto>> GetPayoutsAsync(long merchantId, CancellationToken ct)
{
    var primary = await _sqlServerRepo.GetPayoutsAsync(merchantId, ct);
    if (await _flags.IsEnabledAsync("payouts.shadow-read") && Random.Shared.NextDouble() < 0.10)
    {
        _ = Task.Run(async () =>
        {
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(5));                 // let replication catch up
                var shadow = await _postgresRepo.GetPayoutsAsync(merchantId, CancellationToken.None);
                var diff = PayoutComparer.Diff(primary, shadow);            // by key, canonical values
                if (diff.Count > 0)
                    _log.LogWarning("Shadow mismatch {MerchantId} {Primary} {Shadow} {Sample}",
                        merchantId, primary.Count, shadow.Count, diff.Take(3));
            }
            catch (Exception ex)                                            // a failing target is evidence too
            {
                _log.LogError(ex, "Shadow read failed {MerchantId}", merchantId);
            }
        });
    }
    return primary;                                                         // users only ever see the source
}
```

After cutover, the same code runs with the repositories swapped, comparing PostgreSQL (now primary) against the warm SQL Server copy, which proves the reverse pipeline is current.

### 7. Debezium: SQL Server source into Event Hubs (shape only)

```json
{
  "name": "payouts-sqlserver-source",
  "config": {
    "connector.class": "io.debezium.connector.sqlserver.SqlServerConnector",
    "database.hostname": "sql-colo-01.shopscale.internal",
    "database.port": "1433",
    "database.names": "Payouts",
    "table.include.list": "dbo.Payouts,dbo.PayoutItems,dbo.Merchants",
    "topic.prefix": "payouts",
    "snapshot.mode": "initial",
    "schema.history.internal.kafka.bootstrap.servers": "evhns-shopscale.servicebus.windows.net:9093",
    "schema.history.internal.kafka.topic": "payouts-schema-history"
  }
}
```

Shape only: check the current Debezium docs for property names in your version, and the Event Hubs docs for the Kafka endpoint's authentication settings. For payouts, letting the connector take its own initial snapshot gave the snapshot-to-stream handshake for free; for the 6 TB warehouse, a parallel bulk load was faster, so the handshake there was manual. The wiring is covered in [Variant B: Debezium, Azure SQL CDC and Event Hubs](#messaging-outbox/h-7-variant-b-debezium-azure-sql-cdc-and-event-hubs).

### 8. PostgreSQL: the cutover and reverse-path queries

```sql
-- Inside the freeze, after CDC lag is zero: move every identity past the loaded data, with a gap
SELECT setval(pg_get_serial_sequence('payouts.payouts', 'payout_id'),
              (SELECT max(payout_id) FROM payouts.payouts) + 1000000);
SELECT setval(pg_get_serial_sequence('payouts.payout_items', 'payout_item_id'),
              (SELECT max(payout_item_id) FROM payouts.payout_items) + 1000000);

-- Case-insensitive email without citext
CREATE COLLATION IF NOT EXISTS payouts.ci (provider = icu, locale = 'und-u-ks-level2', deterministic = false);
ALTER TABLE payouts.merchants ALTER COLUMN payout_email TYPE text COLLATE payouts.ci;

-- Reverse pipeline health: how far behind is each slot, and is anything retaining WAL?
SELECT slot_name, active,
       pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), confirmed_flush_lsn)) AS behind
FROM pg_replication_slots;
```

The `ALTER COLUMN ... TYPE ... COLLATE` is a rewrite (see [Chapter 9](#db-schema-migrations)); run it before the load, not after.

### 9. KQL: watch the flip

```kusto
// Application Insights, workspace-based: dependency health per database target, 1-minute grain
AppDependencies
| where TimeGenerated > ago(2h)
| where Type in ("SQL", "postgresql")
| summarize calls = count(), failures = countif(Success == false),
            p95_ms = percentile(DurationMs, 95) by bin(TimeGenerated, 1m), Target
| order by TimeGenerated desc
```

```kusto
// PostgreSQL flexible server logs: errors in the first hour after cutover (shape only)
AzureDiagnostics
| where Category == "PostgreSQLLogs" and TimeGenerated > ago(1h)
| where errorLevel_s in ("ERROR", "FATAL")
| summarize count() by errorLevel_s, tostring(substring(Message, 0, 120))
| top 20 by count_
```

Check the current docs for the dependency `Type` values your SDK emits and for the diagnostic columns on your server version.

### 10. az CLI: the platform pieces

```bash
# Logical decoding for the reverse pipeline (needs a restart; shape only)
az postgres flexible-server parameter set -g rg-shopscale-data -s pg-shopscale \
  --name wal_level --value logical

# A named replica for finance reporting on the Hyperscale warehouse (shape only)
az sql db replica create -g rg-shopscale-data -s sql-shopscale-wh -n OrderWarehouse \
  --secondary-type Named --partner-database OrderWarehouse_finance

# The cutover flag, flipped by the runbook, not by hand in the portal
az appconfig feature enable --name appcs-shopscale --feature payouts.use-postgres
```

Connections from both services to the new targets use managed identities and Entra-only authentication, with no passwords in the pipeline; see [Entra auth to data services](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings).

### Production checklist

- [ ] Assessment covers features, callers (from a 30-day login audit), size, peak change rate and network bandwidth.
- [ ] Every replicated table has a primary key; missing keys were added with expand and contract.
- [ ] The plan names no retired tool (classic DMS SQL scenarios, Azure Data Studio); every named tool has "check the current docs" beside it.
- [ ] Snapshot and change capture agree on one log position; apply steps are idempotent upserts in commit order.
- [ ] Every translated procedure has characterisation tests comparing source and target outputs on real inputs.
- [ ] Identity, collation, trailing-space, NULL-ordering, time precision, offset and server-clock decisions are written down.
- [ ] Counts, aggregates and row hashes run continuously; three clean full passes before go/no-go.
- [ ] Dual reads cover a business peak; every mismatch class is explained or fixed.
- [ ] Reverse replication is built, tested with target-generated ids, and armed before the flip.
- [ ] Forward and reverse pipelines never run on the same tables at the same time.
- [ ] Sequences are set inside the freeze, with a safety gap.
- [ ] The old source is fenced (read-only for users) at the flip.
- [ ] Two timed rehearsals with production-sized data, one including a rollback.
- [ ] Rollback triggers and the decision owner are written in the runbook.
- [ ] Replication slots, CDC retention and pipeline lag have alerts; leftover slots from rehearsals are dropped.

## War stories

> **War story:** *The rehearsal that filled the disk.* A team rehearsed a PostgreSQL reverse pipeline, declared it a success, and tore down the connector. They didn't drop its replication slot. Three weeks later the production server's storage alarm fired: the abandoned slot had retained every WAL segment since the rehearsal. **Lesson:** a replication slot is a promise to keep WAL until someone reads it. Every runbook step that creates a slot needs a matching step that drops it, and slot lag needs an alert.

> **War story:** *Two primaries for an afternoon.* A team flipped a service's connection string to the new database, but a batch job on another host had its own copy of the old connection string and long-lived pooled connections. It kept writing to the old source for four hours, and those writes never reached the new primary. **Lesson:** fence the old source at the flip, at the database level, so a forgotten caller fails loudly instead of succeeding quietly. A login audit before the migration finds most of these callers; fencing catches the rest.

> **War story:** *Three milliseconds, two million mismatches.* A cross-engine validation reported two million mismatched rows on the first run. Every one was a `datetime` value: SQL Server had stored it rounded to .003 or .007 seconds, the target had it at microsecond precision from a different code path, and the validator compared formatted strings. **Lesson:** decide the canonical form (UTC, six fractional digits, fixed decimal scale, lower-case GUIDs) before the first comparison, and apply it to both sides in one place.

## Interview corner

**Q1. Walk me through a near-zero-downtime migration from on-premises SQL Server to Azure, without naming a tool.**

Assess features, callers, size, change rate and bandwidth. Convert the schema and deploy it without secondary indexes, foreign keys and triggers. Take an initial snapshot at a known log position and load it in parallel by key range. Start change capture from that exact position and apply changes idempotently in commit order until lag is seconds. Validate with counts, row hashes and dual reads through a business peak. Hold a go/no-go meeting against written criteria. Cut over: freeze writes, wait for zero lag, fix identity, stop forward replication, start reverse replication, flip, unfreeze. Keep reverse replication running for a soak period so rollback is a flip, not a restore.

**Q2. How do you make rollback instant after moving from SQL Server to PostgreSQL?**

Reverse replication from PostgreSQL back to SQL Server, started at the flip from PostgreSQL's current position, through logical decoding and a CDC connector into an upserting sink. The old SQL Server stays warm and fenced from users. Rollback is the cutover runbook in reverse: freeze writes on PostgreSQL, wait for reverse lag zero, check identity seeds, flip back. It must be rehearsed, including rows with PostgreSQL-generated ids and values that collations treat differently, and it needs its own lag alert, because a lagging reverse path is a rollback that loses data.

**Q3. Which T-SQL to PostgreSQL differences have bitten you?**

Sequences that aren't advanced by explicit-id loads, so the first new insert collides; set them inside the freeze. Case-insensitive collations becoming case-sensitive; use a nondeterministic ICU collation, `citext` or `lower()` indexes, and keep uniqueness identical while reverse replication runs. `datetimeoffset` to `timestamptz` losing the offset, `datetime2(7)` losing its seventh digit, and server-local `GETDATE()` values. And procedures: PostgreSQL functions can't commit, any error aborts the transaction, and exception blocks roll back their own work, so a per-row commit loop must become a procedure with an inner exception block and the commit outside it.

**Q4. The runbook you inherited uses Azure Data Studio and classic DMS. What now?**

Both are retired: Azure Data Studio and its migration extension on 2026-02-28, and the classic DMS SQL Server scenarios on 2026-03-15. Microsoft points to the MSSQL extension for VS Code and the current Azure Database Migration Service, whose online and offline support differs by target, so I'd check the current docs. More importantly, I'd rewrite the runbook in tool-neutral steps first and then map tools onto them, so the next retirement changes one line, not the plan. For SQL Server to PostgreSQL there's no confirmed first-party tool, so it's third-party or manual tooling with characterisation tests. More scenarios are in [Tier 3](#db-interview-tier3).

## Check your understanding

1. Change capture starts at 01:00, the snapshot opens at 01:05 and finishes at 03:40. From which point must apply start?

<details><summary>Answer</summary>

From the snapshot's log position (01:05). Earlier is harmless with idempotent upserts; later leaves a silent gap.

</details>

2. Why does the warehouse rollback need a CDC pipeline when the forward path uses transactional replication?

<details><summary>Answer</summary>

Azure SQL Database, Hyperscale included, can't publish transactional replication, so the way back needs a different mechanism.

</details>

3. What happens to the first native insert after loading 300 million payouts with explicit ids into PostgreSQL, and when do you prevent it?

<details><summary>Answer</summary>

It collides, because explicit inserts don't advance the sequence. Set the sequences inside the cutover freeze, after the last replicated change, with a safety gap.

</details>

4. Counts and hashes are clean, but shadow reads show mismatches on merchant searches by email. Data problem or behaviour problem?

<details><summary>Answer</summary>

Behaviour: case-insensitive matching on SQL Server, case-sensitive on PostgreSQL. Only dual reads of real queries catch this.

</details>

5. The reverse pipeline is lagging 8 minutes during the soak. Why is that a rollback trigger rather than a curiosity?

<details><summary>Answer</summary>

Because a rollback right now would lose up to 8 minutes of payouts. A lagging way back is a broken way back.

</details>

## Key takeaways

1. **Seven steps, whatever the tool:** assess, convert, initial load, change capture, dual-read validation, cutover, reverse replication.
2. **The log is the hero.** Snapshot at a known position, replay from exactly that position, idempotently and in commit order.
3. **Design the way back with the way forward.** Azure SQL Database can't publish replication; PostgreSQL slots retain WAL; reverse paths need their own tests and alerts.
4. **Engines differ in behaviour, not just syntax:** sequences, collations, time precision and offsets, server clocks, and transactions in procedures.
5. **Validate three ways:** counts, canonical row hashes, and dual reads of real queries through a peak.
6. **Cut over with a rehearsed, timed runbook** and written go/no-go criteria where any red means no-go.
7. **Name tools with hedges.** Classic DMS SQL scenarios and Azure Data Studio are retired; there's no confirmed first-party SQL Server to PostgreSQL tool.

## Sources

- Microsoft Q&A: [Retirement notice, Database Migration Service (classic)](https://learn.microsoft.com/en-gb/answers/questions/1190831/retirement-notice-database-migration-service-(clas)
- Microsoft Learn: [Azure SQL migration extension for Azure Data Studio (previous versions, retired)](https://learn.microsoft.com/en-us/previous-versions/azure-data-studio/extensions/azure-sql-migration-extension)
- Microsoft Learn: [What is Azure Database Migration Service?](https://learn.microsoft.com/azure/dms/dms-overview)
- Microsoft Learn: [Hyperscale architecture](https://learn.microsoft.com/azure/azure-sql/database/hyperscale-architecture) and [Hyperscale named replicas](https://learn.microsoft.com/azure/azure-sql/database/service-tier-hyperscale-replicas)
- Microsoft Learn: [vCore and DTU purchasing models](https://learn.microsoft.com/azure/azure-sql/database/purchasing-models)
- Microsoft Learn: [Managed Instance link overview](https://learn.microsoft.com/azure/azure-sql/managed-instance/managed-instance-link-feature-overview) and [Log Replay Service](https://learn.microsoft.com/azure/azure-sql/managed-instance/log-replay-service-overview)
- Microsoft Learn: [Transactional replication with Azure SQL Database](https://learn.microsoft.com/azure/azure-sql/database/replication-to-sql-database)
- Microsoft Learn: [Change data capture](https://learn.microsoft.com/sql/relational-databases/track-changes/about-change-data-capture-sql-server) and [SqlPackage](https://learn.microsoft.com/sql/tools/sqlpackage/sqlpackage)
- Microsoft Learn: [Azure Database for PostgreSQL supported versions](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-supported-versions) and [Oracle to PostgreSQL schema conversion](https://learn.microsoft.com/azure/postgresql/migrate/oracle-schema-conversions/schema-conversions-overview)
- PostgreSQL documentation: [Logical replication](https://www.postgresql.org/docs/current/logical-replication.html), [Collation support and nondeterministic collations](https://www.postgresql.org/docs/current/collation.html), [Date/time types](https://www.postgresql.org/docs/current/datatype-datetime.html) and [Transaction management in PL/pgSQL](https://www.postgresql.org/docs/current/plpgsql-transactions.html)
- PostgreSQL: [PostgreSQL 19 released](https://www.postgresql.org/about/news/postgresql-19-released-3449/) (logical replication of sequences)
- Debezium documentation: SQL Server and PostgreSQL connectors
- Microsoft Learn: [Use Event Hubs from Apache Kafka applications](https://learn.microsoft.com/azure/event-hubs/azure-event-hubs-kafka-overview)
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly), chapters on replication and derived data
- Alex Petrov, *Database Internals* (O'Reilly), on log-structured recovery and replication
- Brent Ozar and Erik Darling, posts on migration testing, collations and datetime precision (general reference)
