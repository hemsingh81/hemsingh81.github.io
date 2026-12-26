---
title: Chapter 10 · Zero-downtime cross-engine and cloud migrations
track: Databases in Depth
date: 2026-12-02
summary: How ShopScale moved its on-premises SQL Server order warehouse to Azure SQL Hyperscale, and its payouts service from SQL Server to PostgreSQL. Writes stopped for only minutes, with instant rollback. Covers tool-neutral steps (assess, convert, initial load, change capture, dual-read validation, cutover, reverse replication), careful tool choices after classic DMS SQL scenarios and Azure Data Studio were retired, validation queries, go/no-go criteria and the T-SQL to PL/pgSQL traps that break migrations.
---

A letter arrives on a Monday morning. On page two, one row is bold: a date, eight weeks away. On that day the power goes off, and two databases are still running there. After this chapter, you can move a live database in seven steps, check that the copy is right and keep a way back.

## Learning objectives

After reading this page, you'll be able to:

- Name the seven steps of a migration
- Explain how the log keeps the new database in step
- Check that both databases hold the same data
- Plan the switch-over and the way back
- Choose tools and check which ones are retired

## In short

A database migration (moving a database to a new place) is not just a copy. The copy is the easy 80%. The hard 20% has three parts:
- The source (old database) keeps changing while you copy it.
- The target (new database) behaves a little differently.
- On switch night, you must be able to switch back without losing a single order.

Every zero-downtime (no outage) migration follows the same seven steps, with any engine (database software) and any tool:

1. **Assess.** Find every feature, dependency and caller (program that connects) that will not work after the move.
2. **Convert the schema** (tables and code). Same engine: deploy it. Different engine: translate it, and test it like new code.
3. **Initial load.** Copy a snapshot (a picture at one moment). Note exactly which **log position** it shows.
4. **Change capture.** Replay every change made after that position until the target is only seconds behind. This uses CDC (change data capture), replication, MI link or log shipping.
5. **Validate with dual reads** (read from both). Keep comparing counts, checksums (fingerprints of data) and real query results, before anyone depends on the target.
6. **Cut over** (switch) using a practised runbook (step-by-step plan). Stop writes, let the copy finish, confirm zero lag (delay), switch the connection, allow writes. This takes minutes, not hours.
7. **Keep an instant rollback** (way back). Copy changes from the new target back to the old source. Then "go back" is just another switch, not a restore from backup.

Key facts to remember:

- **Tools changed in 2026.**
  - The **classic** Azure Database Migration Service SQL Server scenarios retired on **2026-03-15**.
  - **Azure Data Studio** and its Azure SQL migration extension retired on **2026-02-28**.
  - Microsoft now points to the **MSSQL extension for VS Code**.
  - Any runbook written before 2026 that names those tools must be rewritten.
  - When you name a tool in a plan, add "check the current docs". Keep the plan itself tool-neutral.
- **There is no confirmed first-party (made by Microsoft) tool for SQL Server to PostgreSQL.** Microsoft's documented PostgreSQL conversion tool is for Oracle. So you need third-party or manual tools. Check the current docs before you commit to a plan.
- **Each target limits how you can capture changes.**
  - Azure SQL Managed Instance can be fed by the MI link or log replay.
  - Azure SQL Database, including Hyperscale, can receive transactional replication (**subscriber**) but never send it (**publisher**).
  - PostgreSQL needs a CDC pipeline: logical decoding, or a connector such as Debezium.
- **T-SQL and PL/pgSQL differ in ways that pass every unit test and still fail in production** (the live system). Examples: identity values (auto numbers) and sequences, collations (text compare rules) that ignore capitals, datetime precision and offsets, and how procedures handle transactions.

> 🔗 **Deep dive:** the general theory of moving data between services is in [Migrating data out of the monolith safely](#services-data/h-migrating-data-out-of-the-monolith-safely). CDC pipelines into Event Hubs are in [Variant B: Debezium, Azure SQL CDC and Event Hubs](#messaging-outbox/h-7-variant-b-debezium-azure-sql-cdc-and-event-hubs). The network path from the datacentre is [Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute). Private DNS for the new addresses is [On-premises to Azure: conditional forwarders](#az-private-endpoints-dns/h-on-premises-to-azure-conditional-forwarders). This chapter covers the database side of those topics.

## Words you need

| Word | Simple meaning |
|---|---|
| Source / target | The old database you move from, and the new one you move to |
| On-premises | In your own or a rented building, not in the cloud |
| Cutover | The moment you switch the app to the new database |
| Write freeze | A short time when nobody can change data |
| Snapshot | A picture of the data at one moment |
| Transaction log / WAL | The ordered record of every change |
| LSN | Log sequence number: a position in that log |
| CDC | Change data capture: reading changes so you can copy them |
| Lag | How far the copy is behind the source |
| Idempotent | Safe to run again. The result is the same. |
| Upsert | Insert a row, or update it if it already exists |
| Rollback | Going back to the old system |
| Runbook | A written, step-by-step plan |
| Go/no-go | A meeting that decides: do it, or do not |
| Collation | The rules for comparing and sorting text |

## The production database crisis

The letter is short. The list of things that depend on it is long.

### Month 9, Monday: the letter from the colocation provider

It is 08:50 on Monday of month 9. Vikram posts a PDF in the database channel: "Read page two, please." Page two is a table with one row in bold. It shows the last day of month 10.

After that, the provider will cut power to ShopScale's cage (its locked server area). Rahul opens the server list beside it. Two SQL Server machines, bought before the company had a logo, hold every order ShopScale has ever taken.

One of them pays the merchants every hour. Nisha counts days on the wall calendar. "Eight weeks," she says. "And payouts cannot miss a single hour of them."

ShopScale's oldest database is still where the company started. It is a two-node SQL Server failover cluster in a rented colocation datacentre. A failover cluster means two servers, and one takes over if the other fails. It holds the **order warehouse**, with every order since day one. It also holds reporting tables that finance, merchant support and the fraud team query all day.

It also holds a smaller database for the **payouts** service, which works out what ShopScale owes each merchant and pays them every hour.

The contract will not be renewed in that hall. The hardware support for the servers has also ended.

Vikram sets two goals in one sentence: "Both databases are in Azure by the end of month 10, and no merchant notices."

All the systems (the estate), before and after:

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

*Two migrations with two different shapes. The warehouse changes platform but keeps its engine. Payouts changes engine, which is much more work for each row.*

> **Why ExpressRoute, and not only a VPN?** The warehouse has 6 TB, and the copy must follow every change until the switch. ExpressRoute is a private line with a stable response time. A VPN runs over the internet, but it's ready in hours to days. The line takes weeks, so ShopScale needs both: the line for the work, the VPN as backup. **I'd change when** only a few megabytes move each night. Then a VPN alone is enough. [Duel in detail](#why-network/h-peering-vpn-or-expressroute)

Why two different targets?

- **The order warehouse** stays on the SQL Server engine. It is 6 TB and growing, runs heavy reports, and needs read scale-out (extra copies for reading).
  - Azure SQL **Hyperscale** fits. Page servers hold the data, and the log service feeds replicas (copies).
  - Up to 30 **named replicas** can serve finance and fraud reports without touching the primary (main) database.
  - The other option, Azure SQL Managed Instance, is compared below.
- **The payouts service** moves to **Azure Database for PostgreSQL flexible server**, next to Nisha's payments ledger (account book) in `ledger.entries`. Payouts are calculated from ledger entries. One engine means one transaction for money, one backup plan and one on-call team.

### Month 9, week 2: the inherited runbook

A consultancy wrote a warehouse migration plan eighteen months earlier. It was detailed, but two main steps were now impossible. It used Azure Data Studio's migration extension to assess and run the move, and the classic Database Migration Service.

Both were retired earlier in the year. Rahul, reading it on his first day on the project, found a third problem: its "cutover" was a backup and restore over the weekend.

The team timed a practice run of that method. Copying a compressed 6 TB full backup over the existing 1 Gbps Site-to-Site VPN (a secure link over the internet) took 19 hours. Restoring it took another 7.

"Nineteen and seven," says Rahul. "That's 26 hours with no writes on the order warehouse."

"No merchant reports, no refunds, no fraud checks for a full day?" asks Vikram. "How would we tell the merchants?"

"We wouldn't have to," says Kiran. "They'd tell us."

### Month 9, week 3: rehearsal 1 for payouts

Nisha's team converted the payouts schema with a third-party tool and hand edits. They loaded a snapshot into a test PostgreSQL server, pointed a copy of the payouts service at it, and replayed one hour of real traffic. Within 40 minutes they found four bugs. All came from engine differences, not from their code:

1. **Duplicate key on the first new payout.** The load had copied `PayoutId` values directly. But the new identity column's sequence (number counter) still started at 1.
2. **Finding merchants by email failed.** SQL Server's collation ignored capitals. PostgreSQL's does not by default. So `Finance@Merchant.example` no longer matched `finance@merchant.example`.
3. **Payout cut-off times moved.** A `datetimeoffset` column became `timestamptz`. That converts to UTC (world standard time) and does **not** keep the original offset (hours from UTC). Merchants saw cut-off times in UTC instead of their local time.
4. **One bad merchant undid the whole batch.** The hourly T-SQL procedure saved each merchant's payout separately and logged failures. The translation became a PostgreSQL function, which cannot commit (save permanently). So one bad merchant record undid the payouts for every merchant that hour.

A schema compare would find none of these. A simple "copy and switch" migration would take all four to production. Each gets its own section below.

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

*Most findings were about dependencies and behaviour, not data size. Size decides how long the copy takes. Dependencies decide whether the cutover works.*

### What you write on the whiteboard

You set three rules for both migrations, and Vikram approves them:

1. **The write freeze at cutover is measured in minutes**, with a written target: at most 5 minutes for payouts, at most 15 for the warehouse.
2. **Rollback is a switch, not a restore.** Before any traffic moves, reverse replication (new target back to old source) must be running and checked. It stays on for two weeks.
3. **Nothing cuts over without a go/no-go meeting** against written rules. If any one rule is red, it is no-go.

Kiran adds a fourth: every cutover is practised from start to end at least twice, with production-sized data and the real runbook, and timed.

> **Mini-challenge:** someone in finance suggests a shortcut for the warehouse. "Restore Friday's full backup into Hyperscale over the weekend, then apply the log backups taken since." Which rule does this break? Is there a target where it would work?
>
> <details><summary>Answer</summary>
>
> It fails even before your rules. Azure SQL Database, including Hyperscale, cannot restore a SQL Server backup file or apply log backups. Managed Instance can do that, with its log replay service. Even there, the plan breaks rule 2. Log replay has no built-in way back. So "rollback" would mean restoring the old server from backup.
>
> </details>

## Storage engine and core mechanics

The seven steps come in their order. At each one, ask yourself: and what if we had to go back now?

> [!IMPORTANT]
> Design and test the way back before you switch. It is not something to add later.

### The seven steps, and why the log is the hero

**In plain English:** you copy the database once while it keeps running. Then you keep copying new changes until the copy is seconds behind. Then you stop writes for a few minutes, copy the last changes, and point the app at the new one. A way back is already running.

Think of moving a busy shop to a new building without closing.
1. You cannot move all the stock in one night. You prepare the new shop.
2. You copy the stock list at exactly 9 a.m. and move everything on it.
3. The old shop keeps selling. Every sale or delivery after 9 a.m. goes on a **change list**.
4. You replay the change list at the new shop until it is only minutes behind.
5. You put a "back in five minutes" sign on the old door, do the last changes, and move the sign to the new door.
6. You keep the old shop's keys. Someone copies new changes back to it, in case the new roof leaks.

But people write a shop's change list, and they sometimes forget a sale. The transaction log cannot forget. A change that is not in the log was never committed. So you replay the log, and do not trust the app to tell you what changed.

In a database:
- The "9 a.m. stock list" is a **snapshot at a known log position**.
- The "change list" is the **transaction log** itself. SQL Server marks positions with **LSNs** (log sequence numbers). PostgreSQL calls its log the **WAL** (write-ahead log) and also uses LSNs.
- The log is the key to every online migration. It is the only full record of changes, in order.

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

*Steps 3 and 4 must use the same log position. Otherwise you miss changes or apply them twice. Step 7 is prepared before step 6, not after.*

Most home-made migrations get the handover between steps 3 and 4 wrong:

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

*Capture must start before the snapshot. Applying changes must start right after it. Safe-to-repeat upserts make a small overlap harmless. A gap is never harmless.*

Two things make the replay safe:

- **Commit order.** Changes must be applied in the order the source committed them, at least for each row and usually each transaction. Otherwise an update can arrive before the insert it changes.
- **Idempotency (safe to repeat).** If the apply step crashes and repeats some changes, the result must be the same. So it upserts by primary key (the row's unique id). That is why **every replicated table needs a primary key**. The assessment found nine tables without one. Each got a key (with expand and contract from [Chapter 9](#db-schema-migrations)) before replication was set up.

#### Worked example: the handover on payouts

This is the payouts load in rehearsal 2 (the second practice run). Log positions are made into small numbers; real LSNs are long hexadecimal values in three parts:

| Time | What happens | Log position |
|---|---|---|
| 01:00 | CDC enabled on `dbo.Payouts` and `dbo.PayoutItems`; capture starts | 1,000 |
| 01:05 | The initial load opens its snapshot | 1,200 |
| 01:05 to 03:40 | 2.5 hours of live payouts keep committing on the source | 1,200 to 9,800 |
| 03:40 | The load finishes; the source is now at 9,800 | 9,800 |
| 03:41 | Apply starts from **1,200**, the snapshot's position, in commit order | 1,201 onwards |

Changes 1,000 to 1,200 are already in the snapshot. Replaying them is harmless, because apply upserts by key. Now imagine apply had started at 9,800, "where the source is now". Every payout written between 01:05 and 03:40 would be missing, with no error anywhere.

Order matters during replay too.
1. Payout 88123 is inserted at position 5,000 and marked `Paid` at 5,003.
2. Applied in the wrong order, the update creates a `Paid` row first.
3. Then the late insert replaces it with the older `Pending` version.
4. On the target, the payout looks unpaid for ever.

> **Boundary check** (the limit of this): the log records what happened **inside the database**: rows, and with some methods, schema changes (DDL). It does not include logins, Agent jobs, server settings, files on disk or tables you did not turn capture on for. And a perfect replay copies data, not meaning. Text that ignored capitals arrives in an engine that does not.

**Edge cases and exceptions:**

- **`TRUNCATE TABLE` stops working.** SQL Server does not allow it on tables with transactional replication or CDC. A nightly job that empties a staging table this way fails on the first night. Find these jobs in the assessment. Change them to delete in batches, or leave the table out of replication and reload it at cutover.
- **The source log cannot be cleared past unread changes.** If capture stops, the log keeps growing (`log_reuse_wait_desc` shows `REPLICATION`) until the disk is full. Alert on log space used, not only on pipeline lag.
- **Never hand over using a timestamp.** Two transactions can commit in the same millisecond, and server clocks differ slightly. Use the log position. It is the only true order.

> **Mini-challenge:** Nisha's first prototype started the CDC connector *after* the snapshot finished, "to keep the capture tables small". In validation, counts matched for every day except one. Which day, and why?
>
> <details><summary>Answer</summary>
>
> The day the load ran. Changes saved while the snapshot was copying were in neither the snapshot nor the change stream. So that day's counts were low. Every other day was fully in one or the other. Start capture first, record the snapshot's position, and apply from exactly there.
>
> </details>

### Step 1: assess

**In plain English:** before moving anything, find everything that will break. Look for features the target does not have and programs nobody told you about. Work out how long the copy and catch-up will take on your real network.

**The everyday analogy:** a house-moving company checks every room before giving a price. They find a piano in the loft (a CLR assembly, .NET code inside SQL Server) and a garden shed nobody mentioned (four reports on a forgotten VM). They also measure the front door (the network link). The limit: they see the whole house in one visit. Database callers appear only when they connect. So you must watch long enough to catch monthly ones.

The assessment answers four questions. Tools help, but the questions are the same with or without them.

**What will not run on the target?** For SQL Server to Azure SQL Database (including Hyperscale), the usual blockers are:
- **cross-database queries** (three-part names);
- **SQL Server Agent** jobs (scheduled jobs);
- **CLR assemblies**;
- **linked servers** (connections to other database servers);
- server-wide features, such as Service Broker between instances.

Azure SQL Managed Instance supports most of these, which is its main benefit. For SQL Server to PostgreSQL, almost all code inside the database is a blocker until you translate it.

**Who connects?** The database's own records are better than any wiki. ShopScale recorded logins for 30 days, with an Extended Events session with host and application name. It found eight callers that nobody had listed. They included two finance spreadsheets with live connections and a fraud notebook. There was also a vendor's matching job and four scheduled reports on a forgotten VM (virtual machine).

Each needs a new connection string, a private network path and an Entra identity (Microsoft sign-in) on the target.

**How big and how busy?** Data size decides how long the initial load takes. **Change rate** (log created per hour at the busiest time) decides whether capture can keep up, and how much network speed you need after the load.

ShopScale's warehouse made about 40 GB of log on a busy day. That is small compared with 6 TB, so "copy once, then send changes" works.

**What does the network allow?** 6 TB over 1 Gbps is about 13 hours at full speed. Real transfers rarely pass 60% to 70% of it. ShopScale set up ExpressRoute (a private link to Azure) early, in month 9, and kept the VPN as backup.

Network design belongs to the Azure Infrastructure track. The database question is only: how many hours does the copy take, and can capture keep up at busy times?

> **Watch out!** Assessment tools report **features**, not **behaviour**: capital letters, rounding, date maths and error handling inside procedures. A rehearsal with real traffic finds those. Plan time and money for both.

#### Worked example: the warehouse in numbers

Rahul's sizing note, with the maths:

| Question | Working | Answer |
|---|---|---|
| Copy time over the VPN | 6 TB is 48,000 gigabits. At 1 Gbps that is 48,000 seconds, about 13.3 hours. At 65% real speed it is about 20 hours | Matches the 19 hours measured in the practice run |
| Log made during the 30-hour load | About 40 GB a busy day, so about 50 GB in 30 hours | Capture must keep and replay about 50 GB after the load |
| Does CDC retention (how long changes are kept) cover it? | The default CDC retention is three days. The load takes 30 hours | Yes, once. A failed load restarted on day 2 does not fit, so increase retention before you start |

> **Boundary check:** an assessment is a photo of something that keeps changing. It misses later schema changes, callers added in month 9, and quarterly or year-end jobs that did not run in the 30 days. Run the blocker queries again before each rehearsal. Ask finance what runs only at year-end.

**Edge cases and exceptions:**

- **Dynamic SQL (SQL built as text) hides dependencies.** A three-part name inside a string never appears in `sys.sql_expression_dependencies`. Search the app code and procedure text too.
- **Fixed addresses.** A connection string with the old server's IP address ignores your DNS (name lookup) change. Search config repositories for the old name *and* address.

### Choosing the target: Hyperscale or Managed Instance?

**In plain English:** staying on SQL Server still leaves a choice. How much of the old server setup comes with you? The more alike the new place is, the less you rewrite now and the more you manage yourself later. For example, the 12 Agent jobs run on in a Managed Instance. Hyperscale has no Agent, so somebody must build them again.

**The everyday analogy:** three places to live after selling the family house.
- A serviced flat (Hyperscale) is easy and grows with you, but the garden shed, workbench and piano do not fit.
- A serviced house (Managed Instance) takes most of your furniture.
- Buying a house (a VM) takes everything, but if the boiler breaks at 2 a.m., it is your problem.

For the order warehouse, there were three options on the same engine:

| | Azure SQL Database Hyperscale | Azure SQL Managed Instance | SQL Server on an Azure VM |
|---|---|---|---|
| Compatibility with the on-premises server | One database only: no Agent, no cross-database queries, no CLR | Almost a full server: Agent, cross-database queries, linked servers and CLR supported (check current docs for limits) | Full |
| Change capture from on-premises | Transactional replication with Hyperscale as a push subscriber (check current docs), or CDC-based pipelines | **MI link** (near real-time, based on availability groups) or log replay | Availability groups (linked copies), log shipping, anything |
| Read scale-out | Up to 30 named replicas, each with its own compute (processing power) | Readable secondary in Business Critical | Whatever you build |
| Operations | Fully managed, storage grows when needed | Managed, looks like a server | You patch and back up |
| Way back to on-premises | Needs a reverse pipeline built on CDC. Azure SQL Database cannot publish replication | MI link failback, depending on SQL Server version (check current docs) | Availability groups |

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

*Managed Instance means the least change today. Hyperscale means the least daily work and the most read copies later. The choice is how much rewriting you accept now.*

ShopScale chose **Hyperscale** and did the rewriting first:

- The 14 cross-database queries were fixed by moving `Staging` into `OrderWarehouse` as a `staging` schema.
- The 12 Agent jobs moved to scheduled Azure Functions and elastic jobs (check the current docs for elastic job features).
- The four CLR and linked-server dependencies were rewritten in the app or replaced with CDC feeds.

Rahul's note in the decision record is worth copying. "With four months, or with ten times as many Agent jobs, we would choose Managed Instance with the MI link and modernise later." The MI link's built-in failback is a real advantage for rollback. Also remember that leaving Hyperscale is limited.

You can move back only to General Purpose, and only for a limited time after moving in (check the current docs for the time and conditions). After that, you must export or copy into a new database.

ShopScale was already on vCore and planned to stay on Hyperscale, so this was fine.

#### Worked example: what the 61 findings cost on each target

The server-level findings in the pie chart mostly decide the answer:

| Findings | On Managed Instance | On Hyperscale |
|---|---|---|
| 14 cross-database queries | Mostly run unchanged | Schema merge into `OrderWarehouse` |
| 12 Agent jobs | Run in the instance's own Agent | Rebuilt as Functions and elastic jobs |
| 4 CLR and linked-server dependencies | Mostly supported (check limits) | Rewritten or replaced with CDC feeds |
| 9 tables without a primary key | Fixed either way | Fixed either way |
| 8 unknown callers | Re-pointed either way | Re-pointed either way |

On Managed Instance, thirty of the 61 findings almost disappear. On Hyperscale, they become three weeks of rewriting in the plan. ShopScale paid those three weeks once. In return, it got read scale-out and less daily work for years.

> **Boundary check:** this comparison is for one reporting workload with many reads. Do not use the same answer for a write-heavy OLTP (live transaction) database, where save speed matters more than read copies. "Hyperscale" does not mean "no limits". Each size still has limits on log speed and compute (check the current docs).

**Edge cases and exceptions:**

- **Agent jobs that run operating-system steps** (CmdExec or PowerShell) cannot become elastic jobs, which run only T-SQL. Move them to Functions or Azure Automation, and give each a managed identity (an Azure-managed login).
- **The server clock.** Azure SQL Database always uses UTC. Managed Instance lets you choose a time zone when you create it. If your source uses local time and you cannot fix the `GETDATE()` users in time, this favours Managed Instance.

### Step 2: convert the schema

**In plain English:** create the tables, types and code on the target. Same engine means a deployment. Different engine means a translation, and it needs tests like new code.

**The everyday analogy:** translating a contract. A word-for-word translation can be correct grammar but mean something else. "Table a motion" means "discuss it" in London and "delay it" in Washington. The limit: a human translator can ask what you meant. A conversion tool cannot. So characterisation tests (tests that record what old code does) ask for it.

**Same engine (warehouse).**
- Take the schema out as a `.dacpac` (schema package) with SqlPackage.
- Deploy it to the target, then apply the changes above as normal migrations.
- At first, deploy **without** non-clustered (extra) indexes, foreign keys and triggers. Indexes slow the bulk load. Foreign keys fail on half-loaded tables. Triggers would fire on copied changes.
- Add all three after the initial load, online.

**Different engine (payouts).** Translation is software development. The tables are the easy part. Types, identity, collations and procedures are where behaviour changes. For example, `PayoutId` is a number on both sides, and the new table looks right. The first new payout still fails.

ShopScale treated it like a rewrite with tests. Each of the 42 procedures got characterisation tests: the same inputs went through the SQL Server original and the PostgreSQL version, and the outputs were compared. The problems they found have their own section below.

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

*The PostgreSQL payouts model. Every comment marks a translation choice that an automatic conversion would have got wrong.*

#### Worked example: a characterisation test, run once

Nisha's tests give the same inputs to the T-SQL original and the PL/pgSQL translation and compare the outputs. One run on the payout calculation, with illustrative numbers:

| Input set | Cases | Matched | Differed | Cause |
|---|---|---|---|---|
| Random merchant-hours from production | 450 | 450 | 0 | |
| Merchants whose refunds exceed sales | 20 | 12 | 8 | `money` rounding vs `numeric` |
| Merchants in zones that changed clocks that week | 30 | 27 | 3 | Offset lost in `timestamptz` |

The random sample found nothing. Every difference came from unusual cases chosen on purpose. Each became a written decision.

> **Boundary check:** characterisation tests prove the new code does what the old code did, including bugs. They do not prove the old code was right. They cover only the inputs you chose, so choose strange ones on purpose.

**Edge cases and exceptions:**

- **Generated columns** (values the database calculates). PostgreSQL rejects given values for a `GENERATED ALWAYS AS (...) STORED` column. So the CDC sink (the part that writes to the target) must leave these out of inserts.
- **Name length.** PostgreSQL cuts names to 63 bytes. SQL Server allows 128 characters. Two long names that differ only after character 63 become the same name.

### Step 3: the initial load

**In plain English:** copy a picture of every table, taken at one moment, as fast as the target can take it. Write down exactly which moment it shows.

**The everyday analogy:** moving a library. Sixteen vans carrying different shelves are better than one van making many trips. Put books on empty shelves first, and make the catalogue cards (indexes) later. The limit: this library keeps lending during the move. So you also need the log position that shows which loans the vans already know about.

Five things decide how long this takes, and whether the next step can begin:

- **Copy in parallel by key range.** Split large tables into ranges of the clustered key (main sort key) and copy ranges at the same time. One stream per table is the slowest plan for a 6 TB database with three very large tables.
- **Load into bare tables.** Only the clustered index (or primary key). Build other indexes online after the load, at the same time.
- **Respect the target's log speed.** Azure limits log write rate by service level. A larger compute size during the load (reduced afterwards) shortens it. Hyperscale's log service is made for high speed, but still has a limit. Check the current docs for your size.
- **For PostgreSQL, use `COPY`** (bulk load command). It is far faster than inserting row by row. Use `UNLOGGED` tables only if you know the risk: they are emptied after a crash and not replicated. ShopScale did not, because the payouts load was small enough to run logged.
- **Record the snapshot's log position.** Whatever does the copy, change capture must start applying from exactly that point.

ShopScale's load times (illustrative, from rehearsal 2): the warehouse snapshot took about 30 hours over ExpressRoute with 16 parallel streams. The payouts snapshot took under 3 hours. Merchants are not affected by either, because the source stays fully live.

#### Worked example: one stream per table vs sixteen by range

Three tables held most of the warehouse's 6 TB. The first rehearsal plan copied each table in one stream. The largest table alone set the finish time: about three days (illustrative).

Splitting the three large tables into key ranges and running 16 streams cut the load to about 30 hours.

"So with 32 streams, we need 15 hours?" asks Vikram.

"Still 30," says Rahul. "The door is full. More vans only make the queue longer."

The door was the target's log write rate, and it was already at its limit.

> **Boundary check:** more parallel streams help only until the network or the target's log rate is full. After that, they only wait. Also, streams that start at different times do not share one snapshot position. Hand over at the **earliest** stream's position, and let safe-to-repeat upserts handle the overlap.

**Edge cases and exceptions:**

- **Heaps cannot be split by key.** A heap is a table with no clustered key, so it has no ranges. This is another reason the nine tables without keys got primary keys first.
- **Throttling (being slowed down) looks like slowness.** On Azure SQL, the log speed limit shows as `LOG_RATE_GOVERNOR` waits and a high `avg_log_write_percent` in `sys.dm_db_resource_stats`. Check these before adding streams.
- **PostgreSQL needs statistics after `COPY`.** Run `ANALYZE` on loaded tables before validation. Otherwise the first queries plan with no statistics and seem very slow.

### Step 4: change capture and replication

**In plain English:** after the snapshot, something must send every later change to the target, in order, until cutover. What you use depends on the target, and on how you plan to go back.

**The everyday analogy:** forwarding post after moving house.
- Log shipping sends a sack of letters every 15 minutes. The new house cannot open them until you move in.
- The MI link is a fast tube between the houses.
- Transactional replication is a courier who delivers each letter in order, but only one way.
- A CDC pipeline is a courier company you run yourself, which can drive both ways.

The limit: a lost letter is noticed sooner or later. A lost change is found only by validation.

There are five ways to do it. In the table, read the fourth column first. It says how you come home again. Check the current docs for your exact versions for every row, because support changes.

| Method | How it works | Targets | Reverse direction for rollback | Watch for |
|---|---|---|---|---|
| **Log shipping and log replay** | Send log backups and keep restoring them on the target | Azure SQL Managed Instance (log replay service), SQL Server on a VM | Not built in | Target cannot be read until cutover. Cutover needs a final log backup |
| **MI link** | Availability-group technology copies from SQL Server to Managed Instance in near real time | Azure SQL Managed Instance only | Going back to SQL Server depends on source version (check current docs) | The source needs certain versions and updates (CU) |
| **Transactional replication** | The Log Reader agent publishes saved changes. The distribution agent pushes them | Azure SQL Database (including Hyperscale, check current docs) as a **push subscriber**, Managed Instance | Azure SQL Database **cannot be a publisher**, so no reverse with this method | Every published table needs a primary key. Schema changes during replication need care |
| **CDC plus a pipeline** | SQL Server CDC (or PostgreSQL logical decoding) feeds a connector such as Debezium into Event Hubs (a message stream), then a sink applies changes | Any target, including PostgreSQL | Yes, with a second pipeline in the other direction | You manage order, safe repeats, type mapping and monitoring |
| **Application dual-write** | The app writes to both databases | Any | Yes | The dual-write trap: two writes do not succeed or fail together without an outbox (a saved message list) |

ShopScale's choices:

- **Warehouse to Hyperscale:** transactional replication. The on-premises server publishes and distributes. Hyperscale is a push subscriber. It is well tested, applies changes in commit order, and the database admins knew it. For the way back, they built a **CDC-based reverse pipeline** from Hyperscale into the old server. Check the current docs for CDC support on your tier. Both rehearsals tested it.
- **Payouts to PostgreSQL:** CDC on the SQL Server `Payouts` database, read by a Debezium SQL Server connector. It goes through Event Hubs' Kafka-compatible endpoint (address) to a sink that upserts into PostgreSQL by primary key. The way back was the same in reverse: PostgreSQL logical decoding, a Debezium PostgreSQL connector and a sink into SQL Server.

> **Why Event Hubs, and not Service Bus?** Debezium speaks the Kafka protocol, and Event Hubs understands it. The changes are a stream, not separate jobs. Event Hubs keeps them after reading, up to 7 days on Standard, so a repaired sink can read them again. Service Bus deletes a message when it's done, but it has a dead-letter queue. **I'd change when** each message is a job with its own result. [Duel in detail](#why-events/h-event-hubs-or-service-bus)

#### Worked example: the purge that made lag climb

In rehearsal 2, a monthly job deleted 12 million old rows from a warehouse report table in one `DELETE` (illustrative numbers). On the source it took four minutes. Transactional replication sends each row change as its own command.

"Here, it was finished in four minutes," says Rahul. "Why is the other side still busy?"

"You said one sentence," says Nisha. "The other side hears 12 million, one for each row."

Lag grew from 2 seconds to 40 minutes, and took two hours to clear.

The fix was simple: the delete now runs in 50,000-row batches with a short pause. The go/no-go lag rule was also measured over the month-end week, not a quiet Tuesday.

> **Boundary check:** change capture keeps the target up to date, not correct. Its order promise is also limited. Transactional replication applies in commit order. A Kafka-style pipeline keeps order only **within a partition** (one part of a topic). So key each topic by primary key. Things outside the captured tables do not travel: new tables, sequences, and with most methods, schema changes.

**Edge cases and exceptions:**

- **A new column on a CDC table is not captured.** A CDC capture instance is fixed to the columns that existed when it was made. A new column needs a second instance and a switch in the connector. So agree a schema freeze (no schema changes).
- **Parent and child rows travel separately.** Each table has its own topic. So a `PayoutItems` row can arrive before its `Payouts` row. Leave foreign keys off the target until cutover, then add and check them ([the two-step constraint](#db-schema-migrations/h-5-postgresql-lock-timeout-ddl-with-retries-and-the-two-step-constraint)).

> **Mini-challenge:** the payouts sink reads the `PayoutItems` topic in parallel, with 8 partitions keyed by `PayoutItemId`. Rehearsal shows rare foreign-key errors from `payout_items` to `payouts`, and once an item whose amount went backwards. Two problems, two causes. What are they?
>
> <details><summary>Answer</summary>
>
> The foreign-key errors come from order **between topics**. An item can arrive before its payout, because the two topics are separate. Remove the constraint until cutover, or hold the item and retry until its parent exists. The amount going backwards is an order problem **inside a partition**. If the sink applies one partition's messages at the same time or out of order, two updates to one item can swap. Apply each partition strictly in order, or compare source log positions and ignore older changes.
>
> </details>

> **Aha!** After cutover, you need replication in the opposite direction to the one you set up first. Design the reverse path at the same time as the forward path. If the target cannot publish (Azure SQL Database cannot publish transactional replication), you need another method for the way back. You want to know that in month 9, not on cutover night.

### T-SQL to PL/pgSQL: the four traps that break migrations

Here are the four bugs of rehearsal 1 again, each with its repair. In the code, none of them looks like a bug.

**In plain English:** the two engines use the same words for things that behave differently. A translation that compiles can still give a duplicate id, miss a match, move a time or undo far too much.

**The everyday analogy:** British and American English. "First floor", "pants" and "table a motion" are used in both, but mean different things. The limit: in a talk, someone frowns and asks. A database answers confidently and wrongly. Only a test with real data notices.

#### Identity columns and sequences

SQL Server's `IDENTITY` and PostgreSQL's `GENERATED ... AS IDENTITY` look the same. Both give increasing numbers. The difference appears when you load rows with **given** ids, which every migration does.

- In SQL Server, with `IDENTITY_INSERT ON`, inserting a higher value moves the identity counter forward.
- PostgreSQL's identity uses a **sequence** (a separate counter). Inserting given ids (`OVERRIDING SYSTEM VALUE` on a `GENERATED ALWAYS` column) **does not change the sequence**. After loading 300 million payouts, the sequence still says 1. So the first new payout clashes.

So set the sequence **after the last copied change and before the first new write**. That means **during the cutover freeze**, not after the initial load:

```sql
SELECT setval(pg_get_serial_sequence('payouts.payouts', 'payout_id'),
              (SELECT max(payout_id) FROM payouts.payouts));
```

Leave a safety gap (ShopScale jumped by 1,000,000). Then a late copied insert cannot clash with a new one. Before version 19, PostgreSQL logical replication does not copy sequence values at all.

PostgreSQL 19 adds this. But on Azure Database for PostgreSQL flexible server, version 19 is only a preview in some regions today. So plan for 18 and set sequences yourself.

Related changes:
- `SCOPE_IDENTITY()` becomes `INSERT ... RETURNING payout_id`.
- `@@IDENTITY` can return an id from a trigger's insert. It has no match, and should never have been used.
- Gaps in ids (from undone transactions and cached values) are normal in both engines. No business rule may depend on ids having no gaps.

> **Boundary check:** resetting the sequence fixes clashes, not order. Ids from a cached sequence are not given in commit order. So "the highest id is the latest payout" was never safe in either engine. Sort by a timestamp or log position instead.

**Edge cases and exceptions:**

- **"MAX plus one" tables.** Some old tables have no identity. The app reads `MAX(id) + 1`. There is no sequence to reset, and two users can get the same id at once on both engines. Replace it with a sequence during translation.
- **Several sequences per table.** Create every `setval` command from the catalogue, not by hand, so none is missed.

> **Watch out!** The same trap works backwards in a rollback. Ids made by PostgreSQL go back into SQL Server with `IDENTITY_INSERT`, which moves the identity forward. So SQL Server is usually fine. But do not assume it. Check with `DBCC CHECKIDENT ('dbo.Payouts', NORESEED)` as a rollback step.

#### Collation and case sensitivity

The on-premises server used `SQL_Latin1_General_CP1_CI_AS`: it ignores capitals (**c**ase-**i**nsensitive) but not accent marks (**a**ccent-**s**ensitive). In SQL Server, `WHERE PayoutEmail = 'finance@merchant.example'` matches `Finance@Merchant.example`. A unique index also rejects two emails that differ only in capitals. PostgreSQL's default collations are **deterministic**: strings are equal only if their bytes are exactly the same.

Three ways to ignore capitals in PostgreSQL:

| Option | How | Trade-offs |
|---|---|---|
| `citext` extension (add-on) | Column type `citext` | Simple. Check your server allows this extension. Some operators and index types behave differently |
| Nondeterministic ICU collation | `CREATE COLLATION ci (provider = icu, locale = 'und-u-ks-level2', deterministic = false)` and use it on the column | Based on standards and exact. Some versions limit `LIKE` pattern searches with it (check current docs), and comparisons cost more |
| Convert and index an expression | Store as typed, query `lower(payout_email) = lower($1)`, index `lower(payout_email)` | Fast and clear, but every query must remember to use `lower()` |

ShopScale used a nondeterministic ICU collation on the few columns that need it (emails, merchant short names). Everything else is case-sensitive on purpose.

Other text differences to test:

- **Spaces at the end.** SQL Server adds spaces before comparing, so `'abc' = 'abc  '` is true. In PostgreSQL, for `varchar` and `text`, it is false. Check the source for such values, then decide; trim (remove spaces) when loading.
- **Sort order.** `ORDER BY merchant_name` can give a different order in each engine. That breaks keyset pagination (next page by last value) that relies on name order, and any check hash that sorts by a text column.
- **NULL order.** SQL Server puts NULLs (empty values) first in ascending order. PostgreSQL puts them last unless you write `NULLS FIRST`.
- **Names.** PostgreSQL changes unquoted names to lower case. `PayoutId` becomes `payoutid` unless you quote it everywhere, for ever. Change names to `snake_case` once, during translation.
- **Reverse replication.** PostgreSQL may accept two values that differ only in capitals. Copying them back into SQL Server's unique index will fail. Keep uniqueness rules the same on both sides while the way back exists.

**Edge cases and exceptions:**

- **Accents are a separate setting.** `und-u-ks-level2` ignores capitals but not accents, which matches `CI_AS`. Level 1 would also make `José` equal `Jose`, which the source never did.
- **Near-duplicates already in the data.** Before adding a unique rule that ignores capitals, check the source for values that differ only in capitals. Otherwise the load fails halfway.

#### Date and time precision, offsets and the server clock

| SQL Server type | Precision | PostgreSQL target | What changes |
|---|---|---|---|
| `datetime` | Rounded to steps of .000, .003 or .007 seconds | `timestamp(3)` or `timestamp` | Values are already rounded. Comparing with exact millisecond values from elsewhere fails |
| `datetime2(7)` | 100 nanoseconds | `timestamp` (microseconds) | The seventh digit is lost. PostgreSQL rounds to microseconds |
| `datetimeoffset` | 100 ns plus an offset | `timestamptz` | Stored as UTC. **The original offset is not kept** |
| `date`, `time` | | `date`, `time` | Mostly safe |

The fixes ShopScale made:

- For validation, convert `datetime2(7)` to six digits on the source (`CONVERT(datetime2(6), col)`), so both sides compare the same rounded value.
- Keep the offset where the business needs it. Merchants see payout cut-offs in their local time. So the PostgreSQL table has `cutoff_utc timestamptz` plus the merchant's IANA time zone (a standard zone name). Local time is then worked out correctly, including daylight-saving changes.
- **Know your server clock.**
  - The on-premises server used local time. So `GETDATE()` and every `datetime` column it filled held local time, with one hour repeated every autumn.
  - Azure SQL Database uses **UTC**. The same `GETDATE()` gives a different time after the move, even with no engine change.
  - The warehouse migration converted those columns to UTC during the load, using a written rule for the repeated autumn hour. It replaced `GETDATE()` defaults with `SYSUTCDATETIME()`.
- In PostgreSQL, `now()` is the **start of the transaction**. `clock_timestamp()` is the real current time. A T-SQL `SYSUTCDATETIME()` inside a long loop becomes `clock_timestamp()`, not `now()`.

**Edge cases and exceptions:**

- **The spring gap.** When clocks go forward, local times such as 01:30 do not exist. Converting local `datetime` values to UTC needs a rule for those too, not only for the repeated autumn hour.
- **Values the old side cannot hold.** PostgreSQL accepts dates before 1753 and the special value `infinity`. SQL Server's `datetime` accepts neither. Copying one back during a rollback fails. So add check rules on the target while reverse replication runs.

#### Transactions inside procedures

Line-by-line translation does the most damage here, because the two languages work differently.

| | T-SQL | PL/pgSQL |
|---|---|---|
| Where code runs | Procedures can `BEGIN TRAN` and `COMMIT` freely. Nesting is counted by `@@TRANCOUNT` | **Functions** run inside the caller's transaction and cannot commit. **Procedures** (`CALL`) can `COMMIT` and `ROLLBACK`, but only if not called inside a transaction block |
| After an error | It depends. Many errors stop only that command and the transaction continues, unless `SET XACT_ABORT ON` | Any error stops the whole transaction. Later commands fail until you roll back |
| Error handling | `BEGIN TRY ... END TRY BEGIN CATCH ... END CATCH`. Work done before the error stays in the open transaction | `BEGIN ... EXCEPTION WHEN ... THEN ... END`. Everything inside the block is **undone automatically** (a subtransaction), then the handler runs |
| Committing inside error handling | Allowed | Not allowed inside a block that has an error handler |

The rehearsal bug:
- The T-SQL procedure looped over merchants. For each one it ran `BEGIN TRAN`, the payout logic and `COMMIT`. A `CATCH` undid only that merchant and logged the error.
- The first translation was a PL/pgSQL **function** with the loop, but no error block for each merchant.
- One merchant with a bad bank reference caused an error. The whole hour's batch, for every merchant, was undone.

The correct translation is a **procedure** with an inner block for each merchant and the `COMMIT` outside it:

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

Two warnings. Each `EXCEPTION` block starts a subtransaction. Very many subtransactions in one transaction are slow in PostgreSQL, another reason to commit for each merchant. Also, the caller must use `CALL` outside a transaction. With Npgsql (the .NET driver), do not wrap the call in `BeginTransaction()`.

> **Boundary check:** this pattern needs a procedure, not a function, called outside any transaction block. Some data-access code wraps every call in a transaction. That silently turns `COMMIT` into an error.

**Edge cases and exceptions:**

- **Savepoints** (points you can undo back to). PL/pgSQL does not accept `SAVEPOINT` commands, so T-SQL's `SAVE TRANSACTION` has no direct match. Use a nested `BEGIN ... EXCEPTION ... END` block to undo part of the work.
- **Return codes.** A T-SQL number return status becomes an `INOUT` parameter (`OUT` from PostgreSQL 14), so callers change too.

#### The smaller traps

| T-SQL | PostgreSQL | The trap |
|---|---|---|
| `SELECT TOP (10)` | `LIMIT 10` | Also `OFFSET ... FETCH` exists in both; `TOP` with ties needs care |
| `ISNULL(a, b)` | `COALESCE(a, b)` | `ISNULL` uses the first value's type, which can cut text short |
| `'a' + NULL` | `'a' \|\| NULL` | Both return NULL; `concat()` ignores NULLs in both |
| `LEN(s)` | `length(s)` | `LEN` ignores trailing spaces |
| `money` | `numeric(19,4)` | `money` arithmetic rounds differently; the reason for Chapter 9's change too |
| `bit` | `boolean` | Validation must normalise both to 0 and 1, or true and false |
| `uniqueidentifier` | `uuid` | SQL Server sorts GUIDs by their last bytes first; ordering by a GUID differs between engines |
| `WITH (NOLOCK)` | Remove it | MVCC readers never block writers in PostgreSQL |
| `#temp` tables | `CREATE TEMP TABLE` | Many temp tables put heavy load on the PostgreSQL catalogue. Prefer CTEs (named sub-queries) or arrays |
| `MERGE` | `INSERT ... ON CONFLICT` | PostgreSQL has `MERGE` (15 and later), but `ON CONFLICT` is the safer upsert when many users write at once |
| `@@ROWCOUNT` | `GET DIAGNOSTICS n = ROW_COUNT` or `FOUND` | Must be read immediately after the statement |
| `RAISERROR` or `THROW` | `RAISE EXCEPTION ... USING ERRCODE` | Application code that matched SQL Server error numbers must match SQLSTATE codes |

> **Mini-challenge:** the night after a practice switch, merchant support reports a problem. In the portal's "oldest unpaid first" list, never-paid merchants now appear at the **end**, not the top. The only query change is `TOP` to `LIMIT`. What happened, and how do you fix it?
>
> <details><summary>Answer</summary>
>
> NULL order. Never-paid merchants have a NULL `last_payout_at`. SQL Server puts NULLs first in ascending order. PostgreSQL puts them last. Add `NULLS FIRST` to the `ORDER BY`. Also add the query to the dual-read sample, because no schema compare would ever find this.
>
> </details>

### Step 5: dual-read validation

Never trust a migration because the tool said "completed". Trust it because you compared the data three ways.

**The everyday analogy:** a wine buyer checking a delivery. Count the boxes. Open one box and check every label against the list. Then taste a few bottles. Counting finds a missing pallet, labels find a wrong bottle, and only tasting finds bad wine. The limit: a shadow read (a hidden second read) uses no bottle, only extra load on the target. That is why it is sampled.

**Layer 1: counts per bucket** (group). Count rows per day (for time-based tables) or per key range, on both sides, all the time. This is cheap and finds missing ranges.

**Layer 2: content hashes per bucket** (a short fingerprint of the data). For each bucket, turn every row into one standard text form, hash the ordered rows, and compare. If a bucket differs, split it and compare again until you find the rows. The standard form matters most between engines:
- dates in ISO 8601 with exactly six decimal digits, in UTC;
- decimals with a fixed number of places;
- booleans as `0` or `1`;
- GUIDs in lower case;
- NULL as a fixed marker;
- text in UTF-8 (SQL Server hashes `nvarchar` as UTF-16 unless you convert it);
- rows sorted by primary key, never by a text column.

**Layer 3: dual reads of real queries.** For a sample of requests, the app runs the same read on both databases. It returns the old database's answer and logs any difference. Only this layer finds **behaviour** differences, such as ignoring capitals or sort order, because it runs real queries.

Each layer sees what the one before it cannot. For example, both sides have 40,000 payouts for a day, so layer 1 is happy. Layer 2 finds one payout with another amount. And layer 3 finds a merchant who types an email address and gets no result.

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

*The shadow path never answers the user. It only collects evidence. Explain every difference before go/no-go. "Replication lag" is a valid reason only if the row matches within seconds.*

ShopScale's rule for layer 3: compare **after a short delay** (5 seconds), so lag is not reported as a difference. Every type of difference gets a ticket. Rehearsal 2 still found 23 types. All were explained or fixed before go/no-go.

> **Boundary check:** validation proves the copies matched when you looked, on the paths you used. Shadow reads never test writes (a default, a trigger, a procedure). A quiet two weeks says nothing about month-end. So rule 3 requires a busy business period.

**Edge cases and exceptions:**

- **Today's data keeps changing.** Hash only closed buckets, older than the lag plus some extra time. Check a difference again once before reporting it.
- **Pages are lists, so compare sets.** Collations sort names differently, so rows near a page edge move between pages. Compare shadow results by key, and give every paged `ORDER BY` a unique final sort column.

### Step 6: the cutover runbook

The cutover is a short, dull, practised list of steps. Dull is the goal.

**The everyday analogy:** a Formula 1 pit stop (the quick tyre change). Each person has one job and the order never changes. The two seconds come from hundreds of practices, not from rushing. The limit: a pit stop never runs backwards. Yours must, which is step 7.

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

*Payouts went first. It is smaller, and its rollback was easier to practise. The dates are only examples for "month 9, week 1" onwards.*

The payouts cutover as it happened (illustrative times, UTC):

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

*Writes were frozen for five minutes. Reads were never frozen. The only tense moment was waiting for the 02.00 batch to finish before pausing the scheduler.*

The runbook has the same shape for both migrations:

1. **One week before:** review go/no-go rules, send messages, and practise rollback in rehearsal 3.
2. **One hour before:** go/no-go call. Every rule green, or stop.
3. **Freeze:** stop writers in a planned order. Schedulers first, then make write APIs read-only (reads still work). Record the source's final log position.
4. **Drain and confirm:** wait until capture lag is zero, so the target has applied everything up to that position. Run final counts and hashes on the busy tables.
5. **Fix identity:** set sequences (PostgreSQL) or check identity start values (SQL Server).
6. **Stop forward, start reverse:** stop the forward pipeline, then start the reverse one from the target's current position. Never run both on the same tables, or changes go round for ever.
7. **Switch:** change the connection. For payouts, ShopScale used a feature flag (on/off switch) in Azure App Configuration; the service had both data access layers. For the warehouse, it changed the connection string through App Configuration and updated private DNS. If DNS is part of the switch, lower its TTL (cache time) days before (see [how TTLs affect a migration](#sd-interview-tier1/h-q2-how-does-dns-work-and-what-is-a-ttl-how-do-ttls-affect-a-migration)).
8. **Unfreeze**, then watch error rates, latency (delay), money matching and reverse lag.
9. **Decide:** continue on the new side, or roll back. The runbook names who decides.

#### Worked example: the warehouse freeze budget

The warehouse target was under 15 minutes. Rehearsal 2 took 24, and the timed log showed why:

| Step | Rehearsal 2 | Rehearsal 3 | What changed |
|---|---|---|---|
| Pause schedulers, APIs to read-only | 2 min | 2 min | |
| Drain replication to zero lag | 3 min | 2 min | Freeze started only when lag was under 5 seconds |
| Final counts and hashes | 14 min | 4 min | Hash only the last 48 hours of hot tables; older buckets were already proven |
| Identity check, stop forward, start reverse | 3 min | 3 min | |
| Flip and smoke tests | 2 min | 2 min | |
| **Total** | **24 min** | **13 min** | |

No step got faster by working harder. The freeze got shorter because work moved out of it.

> **Boundary check:** read-only mode stops only the writers you control. Anything that writes directly to the database (a forgotten job, a spreadsheet) must be blocked at the database. Otherwise your "final log position" is not final.

**Edge cases and exceptions:**

- **Open connections stay after the switch.** Changing config does not close connections already open to the old server. Block the old source, and clear connection pools or restart instances as a runbook step.
- **Transactions in progress.** A write that started before read-only can save after you note the final position. Note it only when no write transactions are open on the source.

> **Mini-challenge:** at 02.22 lag is zero, but today's payouts differ by one row between engines. Rahul wants to "switch now and check tomorrow". You make the decision. What do you do?
>
> <details><summary>Answer</summary>
>
> Do not switch. Wait a minute and hash again. If the row still differs, find it. One row after zero lag means an unblocked writer or a lost change. Any unexplained difference is red. Unfreeze the source and try another night.
>
> </details>

### Step 7: instant rollback with reverse replication

A rollback that needs a restore is not instant. A rollback that loses orders taken since cutover is not a real rollback. Reverse replication solves both. For example, you switch at 02:00 and the trouble starts at 09:00. With a backup from 02:00, seven hours of new payouts are gone. With the reverse path, you lose nothing.

From the switch onwards, every change on the new database is sent back to the old one. So the old one is only seconds behind, and switching back loses nothing. Its lag behaves like any replica's lag ([replication lag anomalies](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them)).

**The everyday analogy:** the safety net under a circus trapeze. It goes up before the first jump, someone checks it for holes, and it stays until the act ends. A net folded in a box is not a net. The limit: a net just hangs there. A reverse pipeline is a running system that can fall behind. So its lag can itself trigger a rollback.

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

*Every state before Decommissioned (old system removed) has a way back. Removing it cannot be undone, like contract in Chapter 9.*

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

*The old database is kept up to date but not used. Users cannot write to it; only the reverse sink can. So switching back is the cutover runbook in the other direction.*

The rollback triggers were written before the night, so nobody had to argue at 03:00:
- payout matching differences above zero that cannot be explained within 30 minutes;
- payouts API error rate above 1% for 10 minutes;
- p95 latency above twice the normal level for 15 minutes;
- reverse pipeline more than 5 minutes behind (because then rollback itself would lose data).

> **Boundary check:** reverse replication protects you if the new **platform** fails. It does not protect you from bad **data**. A bug that writes wrong amounts on PostgreSQL copies them faithfully back to SQL Server. Also, if PostgreSQL is down, changes not yet sent are stuck there. Your rollback loses whatever the lag was.

**Edge cases and exceptions:**

- **Schema changes during the soak** (watching period). A column added on PostgreSQL in week one has nowhere to go on SQL Server. Keep a schema freeze until the old system is removed, or allow only new additions with a reverse mapping.
- **Loops.** Forward and reverse running on the same tables send changes back and forth for ever. Stop one before starting the other.

> **Mini-challenge:** day 9 of the soak. A release writes wrong amounts to 3,000 payouts on PostgreSQL before anyone notices. Someone says, "Roll back to SQL Server!" Will it help?
>
> <details><summary>Answer</summary>
>
> No. The reverse pipeline has already copied the wrong amounts to SQL Server. You would go back to the same bad data. Fix forward: undo the release and correct the payouts with adjusting entries, checked against `ledger.entries`. Rollback is for a platform that behaves badly, not for data your own code got wrong.
>
> </details>

> **Watch out!** Reverse replication needs the same type, collation and identity rules as the forward path, in the other direction. A PostgreSQL `timestamptz` going back into `datetimeoffset` arrives as UTC with offset zero. The moment in time is correct, but old reports that showed local offsets will change. Decide which differences are acceptable during rollback, and write them down.

### Go/no-go criteria

| # | Criterion | Green means |
|---|---|---|
| 1 | Change capture lag | Under 5 seconds at p99 (99 of 100 times) for the last 7 days, including a busy time |
| 2 | Counts and hashes | Three full passes in a row with zero unexplained differences |
| 3 | Dual reads | Difference rate under 0.01% and every type explained or fixed |
| 4 | Performance | Top 20 queries by total time within 120% of the source p95 on the target |
| 5 | Rehearsals | Two full timed practices within the freeze target, one including a rollback |
| 6 | Reverse path | Reverse replication tested from end to end, with a real switch back in rehearsal |
| 7 | Recovery | Backups and point-in-time restore proven on the target with a test restore |
| 8 | Security | Entra-only sign-in, managed identities, private endpoints (private network addresses) and no public access |
| 9 | Observability | Dashboards and alerts live for the target, the reverse pipeline and money matching |
| 10 | People and calendar | Named on-call people (Rahul for SQL, Nisha for PostgreSQL, Kiran as incident lead), no month-end or sale event within 72 hours |

Any one red rule means no-go. The payouts cutover was stopped once, in week 6, because rule 6 was red: the reverse sink had never been tested with an id made by PostgreSQL. That cost a week, and avoided a rollback that would have failed.

> **Boundary check:** the list measures only what you wrote on it. Every rule needs a number and a data source for the night ("within 120% of source p95", not "performance is OK"). Every surprise in a rehearsal should add a new rule, never an exception.

### The tools, with their hedges

"Just tell me which tool we take," says Vikram.

"The old plan had two names in it," says Rahul. "Both tools are retired now. So the steps come first, and the names come last."

At this chapter's date, the names are:

- **Retired:** the classic Azure Database Migration Service SQL Server scenarios (**2026-03-15**) and **Azure Data Studio** with its Azure SQL migration extension (**2026-02-28**). Do not build a new plan on either.
- **The current Azure Database Migration Service** is Microsoft's managed service for moving SQL Server to Azure. Targets are Azure SQL Managed Instance, SQL Server on Azure VMs and Azure SQL Database. Whether it works online or offline depends on the target. Check the current docs before relying on it for a near-zero-downtime move.
- **The MSSQL extension for VS Code** is where Microsoft sends former Azure Data Studio users. Check the current docs for its assessment and migration features.
- **SqlPackage** (`.dacpac` and `.bacpac` files) takes out and deploys schemas between SQL Server and Azure SQL. A bacpac is too slow for several terabytes of data.
- **Azure Catalyst** (formerly Azure Migrate) finds and assesses your systems. Check the current docs for its SQL assessment features.
- **SQL Server to PostgreSQL:** no confirmed first-party Microsoft tool. Use third-party or manual tools and check current docs. Open-source options include pgloader (bulk load with type mapping) and Debezium (CDC connectors). There are also paid schema and code converters. Microsoft's documented PostgreSQL conversion tool (in the PostgreSQL extension for VS Code) is for **Oracle**, not SQL Server.
- **Azure Data Factory** copies large amounts of data between many sources and targets. Check the current docs for speed advice for yours.

Whatever tools you use, the plan should still make sense if you cross out every product name. If not, you wrote a tool manual, not a migration plan.

> **Boundary check:** "supported" in the docs means it works, not that it meets your freeze target at your size. A tool earns a place in the runbook only in a timed rehearsal with production-sized data.

### Managed Instance link as a disaster recovery step

The **Managed Instance link** copies databases live from your own SQL Server to Azure SQL Managed Instance. It builds a distributed availability group, which is a link between two availability groups. Teams use it to migrate. It can also give you a second copy in Azure for **disaster recovery** (getting back to work after a site is lost).

A green copy status is not yet a recovery plan. Check four things first.

- **Versions.** Look up the lowest SQL Server build and the editions that the current docs allow.
- **The way back.** Failing back to your server needs matching engine versions. For SQL Server 2025, the instance must use the SQL Server 2025 update policy. On Always-up-to-date you can move to Azure, but you can't copy back.
- **What travels.** Only user databases are copied. Logins, Agent jobs and other server-level objects are not. Script them from a pipeline.
- **How apps find it.** There is no listener (a shared connection name). After a failover you change connection strings yourself.

There are limits on the instance too. For example, an instance with a link can't also be in a failover group. So check the whole design against the current list.

Also check that your other migration tools still exist and support your case, because plans often quote old ones.

To see that it works, rehearse it. Fail over a test database, start the application against the instance, and run one business day's jobs. Time each step. Then fail back and compare the data. A plan that was never rehearsed gives you no recovery time that you can promise.

### Choosing what to copy, and how to copy it

A copy between regions or clouds is never free. You pay for the data that moves, for the machines that move it, and for the people who watch it. So start with the reader, not with the source.

Think of a friend who moves abroad. You don't post every newspaper to them. You send the pages they really read.

Ask these questions for each table or topic before you choose a tool:

1. Who reads it on the other side? If nobody does, don't copy it.
2. How old may it be there? Minutes and hours allow simpler methods.
3. How often does its shape change? A shape change is a **schema change**, such as a new column.
4. What happens if the copy stops for a day? Can you rebuild it?

The third question often decides the method. The table shows how common methods treat a new column.

| Method | What a schema change needs |
|---|---|
| Physical copy of the whole database, such as a geo-replica | Nothing extra: the change arrives with the log |
| SQL Server transactional replication | Many changes travel, but some need work on the publication |
| PostgreSQL logical replication | The change doesn't travel: you apply it on both sides |
| Your own export jobs | You change the job and the target yourself |

A physical copy is simple, but it takes everything and the copy is read-only. A table-by-table copy takes less, but each weekly change becomes a task. Check the current docs for the exact rules of your tool.

The mistake people make is to copy everything "in case". The bill grows quietly, and no owner knows which parts are used. Keep a short list of what you copy, its reader and its owner. Review the list twice a year.

## Boundaries, trade-offs and anti-patterns

Seven steps are a lot of work. Some moves need all of them, and some need only a quiet Sunday.

### When to use it

- **All seven steps** when any of these is true. The write freeze must be minutes. The database is too big to copy in time. A rollback that loses data is not acceptable.
- **Same-engine replication** (MI link, log replay, transactional replication) when you stay on SQL Server. It is well tested, keeps order, and needs no type mapping.
- **CDC pipelines** when the engine changes, or when the target cannot be fed any other way.
- **Reverse replication** whenever a failed cutover costs more than running a second pipeline for two weeks. For anything holding money, that is always.
- **Cross-engine moves** need a lasting reason. Examples are one engine for one business area (payouts next to the ledger), licence cost, or a feature only the target has. Do not move because an engine is fashionable.

"We pay for a second pipeline for two weeks, and hope that we never use it?" asks Ashok.

"Yes," says Nisha. "Without it, going back means losing payouts. Which merchants would you call first?"

### When NOT to use it

- **Small databases where downtime is fine.** A 50 GB internal database can be off for an hour on a Sunday: backup, restore, test, switch. The seven steps would cost weeks.
- **Archives that are read-only or only get new rows.** Copy, check and switch. There are no changes to capture.
- **Engine changes without characterisation tests.** If you cannot compare old and new procedure results on real inputs, you are not ready, whatever the tools promise.
- **App dual-writes to two databases as the main sync method.** Two writes do not succeed or fail together. Without an outbox, the data will drift apart (see [the dual-write trap](#messaging-outbox/h-two-systems-one-promise)). Use the log.

For example, the app saves a payout in the old database, and in that moment its server restarts. The new database never hears of the payout, and nobody sees an error.

### Hard boundaries and costs

- **You pay for both systems.** Source, target, pipelines and Event Hubs all run together during replication and soak. Plan for months, not days.
- **Schema freeze during replication.** Most replication and CDC setups need care or a restart when the source schema changes. Agree a freeze (or a written process for additions).
- **Primary keys are required.** Replication, CDC upserts and checks by key all need them. Add missing keys with expand and contract first.
- **Azure SQL Database cannot publish transactional replication.** Plan another way back from Azure SQL Database or Hyperscale.
- **PostgreSQL replication slots keep WAL.** A slot (a saved reader position) whose reader stops keeps all log since then, and storage fills up. Watch slot lag and delete slots you no longer need.
- **Before PostgreSQL 19, logical replication does not copy sequences.** It also does not copy schema changes (DDL). Sequences are a cutover step. DDL is a release step on both sides.
- **Network speed limits the initial load**, and the peak change rate limits catch-up. Measure both in the assessment.
- **Block the old source at the switch.** If a forgotten caller can still write to it, you have two main databases. Make it read-only for users inside the database.

> **How to choose:** start from the write freeze the business accepts and the rollback it needs.
> - Hours of freeze and "restore is fine": backup and restore.
> - Minutes of freeze, same engine: use the platform's replication. That is MI link for Managed Instance, or transactional replication into Azure SQL Database. Add a CDC way back where the platform has none.
> - Minutes of freeze, different engine: CDC both ways, characterisation tests for every procedure, and dual reads long enough to include a busy business period.

> **Mini-challenge:** three more databases are in the cage. (a) An 80 GB internal HR database that may be offline for four hours on a Sunday. (b) A 2 TB archive of merchant statements, added to once a month. (c) A 900 GB SQL Server fraud database with 40 Agent jobs and CLR, a 10-minute freeze and a need for rollback. Which method for each?
>
> <details><summary>Answer</summary>
>
> (a) An offline copy, practised to fit the time: backup and restore for Managed Instance or a VM, otherwise export and import. (b) Copy, check and switch, then add the next monthly data on the new side. Nothing changes in between. (c) Managed Instance with the MI link. The Agent jobs and CLR move with it, the link gives a freeze of minutes, and its failback (depends on version, check the current docs) gives the rollback.
>
> </details>

## Cross-engine comparison

Every engine can tell you what has changed, but not always everything. For example, somebody deletes a cart in Cosmos DB. The change feed reports deletes only in its mode for all versions. Without that, the copy keeps the cart for ever.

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

- **SQL Server and Azure SQL** are the easiest *source*. The log has rich detail, CDC is built in, and same-engine replication is mature. Azure SQL Database is a weaker *target* for rollback because it cannot publish.
- **PostgreSQL** is an excellent target, and a good source thanks to logical decoding. But you must manage replication slots carefully, and translate identity, collation, time and transaction behaviour by hand.
- **Cosmos DB** migrations are different. There is no schema to convert, but the data model must be redesigned. The change feed is both the change source and the natural way back.

ShopScale's month-6 catalogue redesign used exactly this: bulk load into new containers, change feed to keep them current, dual reads, then switch. Design details are in [Chapter 7](#db-cosmos-partitioning) and [Chapter 8](#db-cosmos-modeling).

## Scripts and Azure tuning

Run script 1 before you promise a date to anybody.

> [!WARNING]
> A forgotten PostgreSQL replication slot keeps log files and can fill the disk.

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

This login audit found the eight unknown callers:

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

Make sure CDC retention (`sys.sp_cdc_change_job`) is longer than the longest pipeline outage you could have. If the connector falls behind the clean-up job, changes are lost and you must take a new snapshot.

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

Setting up a subscriber this large needs its own design. Use the snapshot agent for small tables and manual sync for the largest ones. Pause writes to those tables while you fix the copy point. Practise it.

### 4. SQL: counts and aggregates per bucket, both engines

Cheap, works on both engines, and run every 15 minutes during validation.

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

Hashing in SQL on both sides is tempting. But SQL Server hashes `nvarchar` as UTF-16, PostgreSQL uses UTF-8, and each formats dates and decimals differently. So ShopScale hashes in the check program, using one standard form.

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

In the source query, round `datetime2(7)` to six digits (`CONVERT(datetime2(6), col)`), so both sides hash the same time. If a bucket's hashes differ, halve the bucket and compare again. Twenty rounds find one bad row in a million.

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

After cutover, the same code runs with the two databases swapped. It compares PostgreSQL (now main) with the SQL Server copy. This proves the reverse pipeline is up to date.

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

Outline only: check the current Debezium docs for property names in your version, and the Event Hubs docs for Kafka sign-in settings. For payouts, the connector took its own first snapshot, so the handover was automatic.

For the 6 TB warehouse, a parallel bulk load was faster, so the handover was done by hand. The setup is explained in [Variant B: Debezium, Azure SQL CDC and Event Hubs](#messaging-outbox/h-7-variant-b-debezium-azure-sql-cdc-and-event-hubs).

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

The `ALTER COLUMN ... TYPE ... COLLATE` rewrites the table (see [Chapter 9](#db-schema-migrations)). Run it before the load, not after.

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

Check the current docs for the dependency `Type` values your SDK sends, and the diagnostic columns for your server version.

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

Both services connect to the new databases using managed identities and Entra-only sign-in, with no passwords in the pipeline. See [Entra auth to data services](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings).

### Production checklist

- [ ] The assessment covers features, callers (from a 30-day login audit), size, peak change rate and network speed.
- [ ] Every replicated table has a primary key. Missing keys were added with expand and contract.
- [ ] The plan names no retired tool (classic DMS SQL scenarios, Azure Data Studio). Every named tool has "check the current docs" beside it.
- [ ] Snapshot and change capture use one log position. Apply steps are safe-to-repeat upserts in commit order.
- [ ] Every translated procedure has characterisation tests comparing source and target results on real inputs.
- [ ] Decisions on identity, collation, end spaces, NULL order, time precision, offsets and server clock are written down.
- [ ] Counts, totals and row hashes run all the time. Three clean full passes before go/no-go.
- [ ] Dual reads cover a busy business period. Every type of difference is explained or fixed.
- [ ] Reverse replication is built, tested with ids made by the target, and ready before the switch.
- [ ] Forward and reverse pipelines never run on the same tables at the same time.
- [ ] Sequences are set during the freeze, with a safety gap.
- [ ] The old source is blocked (read-only for users) at the switch.
- [ ] Two timed rehearsals with production-sized data, one including a rollback.
- [ ] Rollback triggers and the decision maker are written in the runbook.
- [ ] Replication slots, CDC retention and pipeline lag have alerts. Old slots from rehearsals are deleted.

## War stories

Three other teams did nearly everything right. What hurt them was one small thing that was on nobody's list.

> **War story:** *The rehearsal that filled the disk.* A team practised a PostgreSQL reverse pipeline, called it a success, and removed the connector. They did not delete its replication slot. Three weeks later, the production server's storage alarm fired. The forgotten slot had kept every WAL file since the rehearsal. **Lesson:** a replication slot is a promise to keep WAL until someone reads it. Every step that creates a slot needs a step that deletes it, and slot lag needs an alert.

> **War story:** *Two main databases for an afternoon.* A team switched a service's connection string to the new database. But a batch job on another machine had its own copy of the old string and long-running open connections. It wrote to the old database for four hours, and those writes never reached the new one. **Lesson:** block the old database at the switch, inside the database, so a forgotten caller fails clearly instead of succeeding quietly. A login audit before the migration finds most such callers. Blocking catches the rest.

> **War story:** *Three milliseconds, two million differences.* A cross-engine check reported two million different rows on its first run. Every one was a `datetime` value. SQL Server had rounded it to .003 or .007 seconds. The target had microsecond values from another code path. The check compared the printed text. **Lesson:** choose the standard form (UTC, six decimal digits, fixed decimal places, lower-case GUIDs) before the first comparison, and apply it to both sides in one place.

## Interview corner

Answer aloud before you read on. If a product name comes first in your answer, begin again with the step.

**Q1. Walk me through a near-zero-downtime migration from on-premises SQL Server to Azure, without naming a tool.**

- **Assess** features, callers, size, change rate and network speed.
- **Convert** the schema and deploy it without extra indexes, foreign keys and triggers.
- **Load** a first snapshot at a known log position, in parallel by key range.
- **Capture** changes from exactly that position, and apply them safely in commit order until lag is seconds.
- **Validate** with counts, row hashes and dual reads through a busy period.
- **Go/no-go** meeting against written rules.
- **Cut over:** freeze writes, wait for zero lag, fix identity, stop forward replication, start reverse replication, switch, unfreeze.
- **Keep reverse replication running** for a soak period, so rollback is a switch, not a restore.

**Q2. How do you make rollback instant after moving from SQL Server to PostgreSQL?**

Copy changes from PostgreSQL back to SQL Server, starting at the switch from PostgreSQL's current position. Use logical decoding and a CDC connector into a sink that upserts. The old SQL Server stays up to date and blocked from users.

Rollback is the cutover runbook backwards: freeze writes on PostgreSQL, wait for zero reverse lag, check identity values, switch back. Practise it, including rows with PostgreSQL-made ids and values that collations treat differently. Give it its own lag alert, because a slow way back means a rollback that loses data.

**Q3. Which T-SQL to PostgreSQL differences have bitten you?**

- **Sequences** are not moved forward by loads with given ids, so the first new insert clashes. Set them during the freeze.
- **Collations** that ignored capitals become case-sensitive. Use a nondeterministic ICU collation, `citext` or `lower()` indexes, and keep uniqueness rules the same during reverse replication.
- **Dates:** `datetimeoffset` to `timestamptz` loses the offset, `datetime2(7)` loses its seventh digit, and `GETDATE()` values are in server local time.
- **Procedures:** PostgreSQL functions cannot commit, any error stops the transaction, and exception blocks undo their own work. So a commit-per-row loop must become a procedure with an inner exception block and the commit outside it.

**Q4. The runbook you inherited uses Azure Data Studio and classic DMS. What now?**

Both are retired: Azure Data Studio and its migration extension on 2026-02-28, and the classic DMS SQL Server scenarios on 2026-03-15. Microsoft points to the MSSQL extension for VS Code and the current Azure Database Migration Service.

Its online and offline support differs by target, so I would check the current docs. More importantly, I would first rewrite the runbook as tool-neutral steps, then match tools to them. Then the next retirement changes one line, not the plan.

For SQL Server to PostgreSQL there is no confirmed first-party tool, so use third-party or manual tools with characterisation tests. More cases are in [Tier 3](#db-interview-tier3).

## Check your understanding

1. Change capture starts at 01:00. The snapshot opens at 01:05 and finishes at 03:40. From which point must apply start?

<details><summary>Answer</summary>

From the snapshot's log position (01:05). Starting earlier is harmless with safe-to-repeat upserts. Starting later leaves a silent gap.

</details>

2. Why does the warehouse rollback need a CDC pipeline when the forward path uses transactional replication?

<details><summary>Answer</summary>

Azure SQL Database, including Hyperscale, cannot publish transactional replication. So the way back needs a different method.

</details>

3. What happens to the first native insert after loading 300 million payouts with explicit ids into PostgreSQL, and when do you prevent it?

<details><summary>Answer</summary>

It clashes, because inserts with given ids do not move the sequence. Set the sequences during the cutover freeze, after the last copied change, with a safety gap.

</details>

4. Counts and hashes are clean, but shadow reads show mismatches on merchant searches by email. Data problem or behaviour problem?

<details><summary>Answer</summary>

Behaviour. SQL Server ignores capitals, PostgreSQL does not. Only dual reads of real queries find this.

</details>

5. The reverse pipeline is 8 minutes behind during the soak. Why is that a rollback trigger, not just interesting?

<details><summary>Answer</summary>

Because a rollback now would lose up to 8 minutes of payouts. A slow way back is a broken way back.

</details>

## Key takeaways

1. **Seven steps with any tool:** assess, convert, initial load, change capture, dual-read validation, cutover, reverse replication.
2. **The log is the key.** Take a snapshot at a known position. Replay from exactly there, safe to repeat and in commit order.
3. **Design the way back with the way forward.** Azure SQL Database cannot publish replication. PostgreSQL slots keep WAL. Reverse paths need their own tests and alerts.
4. **Engines differ in behaviour, not just syntax:** sequences, collations, time precision and offsets, server clocks, and transactions in procedures.
5. **Check three ways:** counts, standard row hashes, and dual reads of real queries through a busy period.
6. **Switch using a practised, timed runbook** and written go/no-go rules, where any red means no-go.
7. **Name tools carefully.** Classic DMS SQL scenarios and Azure Data Studio are retired. There is no confirmed first-party SQL Server to PostgreSQL tool.

## Next steps

- [Chapter 1 · How databases store data on disk and in memory](#db-storage-internals)
- [Chapter 9 · Zero-downtime schema changes with expand and contract](#db-schema-migrations)
- [Interview bank · Tier 3, billion-row scale, deadlock forensics and zero-downtime migrations](#db-interview-tier3)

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
