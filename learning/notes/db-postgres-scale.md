---
title: Chapter 6 · PostgreSQL index types, partitioning and connection pooling
track: Databases in Depth
date: 2026-12-02
summary: Why autoscaled pods took ShopScale's PostgreSQL server down with "too many clients", how the built-in PgBouncer on Azure Database for PostgreSQL flexible server fixes it and where transaction pooling causes trouble, how to choose between B-tree (with the PostgreSQL 18 skip scan), GIN, GiST, BRIN, partial and expression indexes, how to read EXPLAIN (ANALYZE, BUFFERS) line by line, and how to partition a 2-billion-row events table with pruning, then scale out with read replicas and elastic clusters.
---

The whole floor stands around one laptop in the office kitchen. ShopScale's first national TV advert starts in a minute, and the database server is using only 25% of its CPU. What could go wrong? After this chapter, you can keep a PostgreSQL server calm on such an evening. You also know which index, partition or copy helps, and which one only costs.

## Learning objectives

After reading this page, you'll be able to:

- Explain why you pool connections on the server
- Use PgBouncer in transaction mode safely
- Choose B-tree, GIN, GiST, BRIN or partial indexes
- Read EXPLAIN output and count buffers
- Decide when to partition or scale out

## In short

In [Chapter 5](#db-postgres-mvcc) you learned that every PostgreSQL connection is a whole operating-system process. This chapter is about what happens when the rest of your system forgets that. It also covers two other limits that a growing PostgreSQL database reaches. One is queries that the default index type cannot help. The other is tables too big to manage as one piece.

1. **Connections are limited. They are not free.** Application pods (running copies of a service) are added automatically, and each has its own pool of connections. Together they can open far more connections than the server allows. The server answers `FATAL: sorry, too many clients already`. The fix is a **server-side pooler** (a connection sharer next to the database).
   - Azure Database for PostgreSQL flexible server has **PgBouncer built in**, on **port 6432**.
   - It uses **transaction pooling** by default (General Purpose and Memory Optimized tiers).
   - Transaction pooling breaks anything that depends on session state, so you must know the traps.
2. **B-tree is not the only index.** PostgreSQL also has:
   - **GIN** for JSONB documents, arrays and full-text search,
   - **GiST** for ranges, shapes and exclusion constraints,
   - **BRIN** for huge tables stored in a natural order, such as time series,
   - **partial** and **expression** indexes, for when you care only about some rows or a calculated value.

   PostgreSQL 18 added **skip scan** to B-tree. So an index on several columns can help even when the query does not filter on its first column.
3. **`EXPLAIN (ANALYZE, BUFFERS)` is how you prove it.** Read it from the inside out, compare estimated rows with actual rows, and count buffers (pages read), not milliseconds. From PostgreSQL 18, `EXPLAIN ANALYZE` includes buffer counts by default.
4. **Partition the data that you delete as it gets old.** Declarative partitioning means splitting a table into parts. With partitions by time, a billion-row `DELETE` becomes a `DROP TABLE` that takes milliseconds. **Partition pruning** means queries touch only the parts they need.
5. **Scale reads first, then scale out.** Read replicas (read-only copies) take reports and read traffic off the primary. When one server cannot take the writes, **elastic clusters** (managed Citus on flexible server) shard (split) tables across several servers. That is a big step with real costs, so it comes last.

> 🔗 **Deep dive:** the System Design track covers replication and sharding in general, including [Azure Database for PostgreSQL](#sd-replication-sharding/h-azure-database-for-postgresql) and [choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key). The Services track explains why automatic scaling of compute must have limits that protect the database, in [Autoscale every compute tier with limits that protect the database](#services-scale/h-1-autoscale-every-compute-tier-with-limits-that-protect-the-database). This chapter looks at the same problems from inside PostgreSQL.

## Words you need

| Word | Simple meaning |
|---|---|
| Pod | One running copy of a service in Kubernetes |
| Autoscaler | The tool that adds or removes pods by load |
| Connection pool | A set of open connections that are reused |
| Backend | The server process for one connection |
| PgBouncer | A pooler that sits between apps and PostgreSQL |
| Session state | Settings or objects that stay with one connection |
| Index | An extra structure that helps find rows fast |
| Sequential scan | Reading the whole table |
| JSONB | A column type that stores JSON documents |
| Partition | One part of a big table |
| Pruning | Skipping the partitions a query does not need |
| Read replica | A read-only copy of the database |
| Shard | A piece of data stored on a separate server |

## The production database crisis

The evening starts well. Everybody is in a good mood.

### Month 5, Thursday 19:02: the campaign starts

It is 19:01 on a Thursday in month 5. In the office kitchen, someone has leaned a laptop against the kettle so the whole floor can watch ShopScale's first national TV advert. **Kiran** is not watching the advert.

She is watching the database connection graph on her second screen, because someone should. Sixty seconds until the advert starts.

"Kiran, you're missing it!" somebody calls from the kitchen.

"I'm watching my own programme," she says.

Marketing has warned everyone, and the platform team has prepared.

The ledger API and the events ingest (receiving) service both run on Azure Kubernetes Service. Their Horizontal Pod Autoscalers have been raised so each can go from 12 pods to 60. (How the autoscaler decides is in the Kubernetes and AKS track, [Autoscaling](#k8s-autoscaling).)

The database server is the same one as in month 4: an Azure Database for PostgreSQL flexible server, PostgreSQL 18, General Purpose, 16 vCores (virtual CPUs). Its `max_connections` is **1,000** in this example (the default and the maximum depend on the server size; check the current docs for yours).

Nobody changed it, because nobody thought the database would be the problem. **Nisha** had spent month 4 making the ledger small again. The server was using only 25% CPU.

At 19:02 the advert is shown. Page views go up ten times in ninety seconds.

### 19:06: "sorry, too many clients already"

**Kiran** is paged (called by the alert system) at 19:06. The ledger API's error rate is 30% and rising. The application logs are full of one line:

```text
Npgsql.PostgresException (0x80004005):
  53300: sorry, too many clients already
```

The numbers had made this certain since the day the services were written. Every pod uses Npgsql, the .NET driver for PostgreSQL, with its default pool on the client side: up to **100 connections per pod**. Two services, each up to 60 pods, can open **12,000 connections** against a server that accepts 1,000.

On a quiet day this never mattered, because each pod opened only the few connections it was really using. But during the campaign two things happened together:

- **Load went up,** so each pod needed more connections at the same time.
- **Queries got slower,** so each connection was held longer, so each pod opened even more. One slow type of query turned out to be the cause, as you will see in a moment.

```mermaid
flowchart LR
  subgraph AKS["Azure Kubernetes Service"]
    L["Ledger API<br/>12 to 60 pods"]
    E["Events ingest<br/>12 to 60 pods"]
  end
  L -->|"up to 100 each,<br/>Npgsql default pool"| PG["Azure Database for PostgreSQL<br/>max_connections 1000"]
  E -->|"up to 100 each"| PG
  PG --> P["Each connection is a process<br/>memory, proc array, CPU switching"]
  P --> S["Queries slow down"]
  S --> H["Pods hold connections longer<br/>and open more"]
  H --> PG
  PG --> F["Connection 1001 refused<br/>53300 too many clients"]
  F --> R["Readiness probes fail,<br/>pods restart and reconnect"]
  R --> PG
```

*A loop that feeds itself: slow queries make pools grow, more processes make queries slower, failed connections make pods restart, and restarted pods all reconnect at once.*

When Kiran looks at `pg_stat_activity`, almost all of the thousand places are taken, and most of those connections are doing nothing:

```mermaid
pie title The 1000 connection slots at 19.10
  "Idle, parked in a pod's client pool" : 702
  "Active, running a query" : 146
  "Idle in transaction" : 89
  "Monitoring, admin and replication" : 45
  "Reserved for Azure and superuser" : 18
```

*Only 146 connections were doing work. The other 854 each held a process, waiting for a pod that was not using them.*

"The house is full," says Kiran, "and nearly everybody in it is asleep."

"Then wake up the others first," says Nisha. "What are the 146 doing?"

### 19:20: the query that was holding everything

Of the 146 active connections, 91 are running the same statement. It is a new feature, released the week before by the risk team. It is an internal search.

Fraud analysts use it to find ledger entries by details stored in the `metadata` JSONB column. Examples are which acquiring bank processed the payment and which risk checks it triggered.

```sql
SELECT entry_id, merchant_id, amount, created_at
FROM   ledger.entries
WHERE  metadata->>'acquirer' = 'acq-eu-2'
AND    metadata->'risk'->'flags' ? '3ds_challenge'
AND    created_at >= now() - interval '30 days'
ORDER  BY created_at DESC
LIMIT  50;
```

During the campaign, the fraud team is watching for card-testing attacks and refreshing the search every few seconds.

"It's a bit slow tonight, so I press the button again," says a fraud analyst on the phone.

"Each time, the server starts one more search," says Kiran. "The button doesn't tell you that. It should."

Each run is a **parallel sequential scan**: it reads the whole 60 GB ledger using several processes, because no index can answer `metadata->>'acquirer' = ...`.

Each run takes 40 to 50 seconds and uses four processes. The developer had tested it on a test copy with 200,000 rows, where it took 30 milliseconds. Nothing in the release process compared that with production's 310 million rows.

### 19:45: the events table nobody can query

At 19:45, marketing asks for "page views per minute for the advert's landing pages, live". The query on `events.page_views` never returns.

- The table has **2 billion rows** and is 410 GB.
- It has a B-tree index on `viewed_at` that is 61 GB by itself.
- A nightly job deletes rows older than 13 months with a `DELETE`. This has mixed up the pages so badly that a "last hour" search reads pages from all over the disk.
- The `DELETE` itself takes four hours every night and creates 5 million dead tuples (old rows) for vacuum to clean.

### 20:30: stabilised, and the review

By 20:30 Kiran and Nisha have made it stable with three emergency steps:

1. **Turn off the JSONB search** with its feature flag (on/off switch). This frees 91 connections and most of the CPU.
2. **Limit the pods' pools** by changing `Max Pool Size` to 15 in the ledger API's connection string and releasing it.
3. **Turn on the built-in PgBouncer**, by changing a server parameter on flexible server, and point the events ingest service at port 6432.

The next morning, **Vikram** asks the question every CTO asks after an outage like this: "Do we need a bigger database?" Your answer in the review is no. The server had spare CPU until the flood of connections and the sequential scans started.

The review finds four design gaps, and none of them is the size of the server:

- **No pooling on the server side.** Every pod's pool connected straight to the server. So the number of server processes grew with the number of pods, not with the amount of work.
- **No limit that linked autoscaling to the database.** The autoscaler's maximum came from marketing's traffic estimate, not from how many connections the database could serve.
- **The wrong index type for JSONB.** B-tree indexes on single values cannot answer "does this document contain this?" questions.
- **One table of 2 billion rows for time-ordered data.** It is mostly queried by recent time and deleted by old time. That is the classic case for **partitioning** and **BRIN**.

```mermaid
timeline
  title Month 5, the campaign night
  section Thursday evening
    19.02 : TV advert airs, page views up tenfold
    19.06 : Ledger API errors, 53300 too many clients
    19.20 : 91 sessions running the JSONB search as parallel seq scans
    19.45 : Live page views query on 2 billion rows never returns
    20.05 : JSONB search switched off by feature flag
    20.15 : Pod pools capped at 15, built-in PgBouncer enabled
    20.30 : Error rate back under 1 percent
  section The following weeks
    Week 1 : Every service moved to PgBouncer on port 6432
           : GIN and expression indexes for the risk search
    Week 2 to 3 : events.page_views moved to monthly partitions with BRIN
    Week 4 : Reporting and live dashboards moved to a read replica
```

*The database never ran out of CPU or storage. It ran out of connection places, and then it could not cope with a query it had no index for.*

## Storage engine and core mechanics

The review found four gaps. Now you close them, one after the other: first the connections, then the indexes, then the size of the table.

> [!IMPORTANT]
> Transaction pooling does not keep session state. Check your code for it before you switch.

### Why connections must be pooled on the server

**In plain English:** every PostgreSQL connection costs a whole process, whether it is working or not. A server-side pooler lets thousands of clients share a few dozen real connections. So the server pays only for work that is happening.

[Chapter 5](#db-postgres-mvcc) showed the model of one process per connection. This is what it costs at large scale:

- **Memory.** Every backend has its own memory for catalogue caches, plan caches and running queries. A few megabytes of fixed cost for each idle process becomes gigabytes for a thousand.
- **CPU and competition.** Every new snapshot has to count every connection. The operating system has to schedule every process. Competition for locks and buffers grows with the number of processes trying to run at once. More active connections give more work done, up to about a small multiple of the CPU count. Then it stays flat, then it **falls**.
- **Setting up a connection.** A new connection means creating a process, a TLS handshake and a sign-in check. With Entra authentication (see [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings)) there is a token to check too. That is milliseconds per connection. It is fine once, but terrible thousands of times a minute when many pods restart.

A pool on the client side, like Npgsql's, reuses connections **inside one process**. It cannot share connections **between** pods. For example, one pod has ten free connections, and the pod beside it is waiting for one. It can't borrow them. Sixty pods with sixty pools means sixty separate sets of server processes.

A **server-side pooler** sits between all the pods and the database. It accepts thousands of cheap client connections and shares a few dozen real server connections among them.

**The everyday comparison:** a taxi stand. Without a pooler, every passenger (client connection) gets their own taxi (server process), which then waits outside their house all day in case they want to go somewhere. With a pooler, there is a stand with forty taxis.

A passenger takes the next free one for one trip and gives it back when they arrive. But a real taxi is free again as soon as the passenger gets out.

A pooled connection is given back only when the *transaction* ends. So a client that opens a transaction and goes quiet keeps its taxi waiting.

#### Little's law: how many server connections you actually need

How many taxis? **Little's law** says that the average number of things inside a system equals how often they arrive times how long each one stays: **L = λ × W**. (The Services track explains it in [Little's law](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn).)

For the ledger API at the campaign's busiest moment:

- **λ**: about 2,400 transactions a second.
- **W**: about 8 ms per transaction, from `BEGIN` to `COMMIT`, once the JSONB search is fixed.
- **L** = 2,400 × 0.008 = **about 19 transactions running at any moment**.

So the ledger API needs about 20 busy server connections on average. Add spare room for bursts and slow moments, and a pool of **40** is plenty. Compare that with 854 idle connections on campaign night.

A well-known starting point from the PostgreSQL community wiki says the same: active connections of about **(CPU cores × 2) + effective disks**. For 16 vCores that is a few dozen. More than that means more competition, not more work done.

> **Aha!** The question is not "how many clients do I have?" but "how many transactions are running at the same moment?" There can be hundreds of pods. A healthy OLTP database rarely has more than a few dozen transactions at the same time. A pooler turns the first number into the second.

#### Worked example: Little's law explains the 91

Use the same law in reverse on campaign night. The fraud team as a whole refreshed the search about twice a second, and each run took about 45 seconds. L = 2 × 45 = **about 90 searches running**, which is almost exactly the 91 sessions Kiran found.

Nobody ran "too many" searches. Each search was just 3,000 times too slow. Little's law turned the slowness straight into connections.

> **Check the limits:** a pooler adds room for more clients, not more capacity. If every server connection is busy with a 45-second search, the next transaction waits, however clever the pooler is. Pooling fixes idle connections. Only faster queries fix busy ones.

**Edge cases and exceptions:**

- **Serverless and functions are pods too.** Each function instance keeps its own client pool, and a burst can start hundreds of instances. They need the pooler even more than AKS does.
- **Restart storms.** After a failover, every pod reconnects at once. PgBouncer takes the client connections cheaply. But its server connections are opened only as they are needed, so expect a short rise in delay. `min_pool_size` keeps a few ready.
- **The pooler is a process too.** PgBouncer uses a single thread, so one instance can do at most one core's worth of work. At very high rates it becomes the limit. Check the current docs for how the built-in one scales.

> **Mini-challenge:** marketing plans a campaign twice as big. The ledger API's rate doubles to 4,800 transactions a second, and each still takes 8 ms. Do you double the pool to 80 and move on?
>
> <details><summary>Answer</summary>
>
> L = 4,800 × 0.008 ≈ 38 transactions running, so a pool of 60 to 80 covers it. But 38 busy connections is already at the efficient limit for 16 vCores (a few dozen). Beyond that, more connections mean more competition, so check the CPU first. The better fixes are a shorter W (fewer round trips per transaction) or more vCores, not only a bigger pool.
>
> </details>

### PgBouncer: pool modes and how transaction pooling works

**In plain English:** PgBouncer acts like the database. Clients connect to it. It lends each one a real server connection only for as long as the chosen mode allows. Then it takes it back for someone else.

**The everyday comparison:** how a restaurant gives out tables. Session mode books you a table for the whole evening, even while you step outside. Transaction mode seats you for one course, and your next course may be at another table.

Statement mode seats you for one bite.

But diners notice when they move tables. Your application will not notice until it depends on something it left at the last table.

**PgBouncer** is a small connection pooler with a single thread. It speaks the same network protocol as PostgreSQL, so clients connect to it as if it were the database. It keeps pools of real server connections, one pool for each **(database, user)** pair, and lends them out.

It has three **pool modes**. They differ in *when* a server connection is given back:

| Mode | The server connection is returned when... | Do session features work? | Sharing |
|---|---|---|---|
| **Session** | the client disconnects | Yes, all of them | Low: one server connection for each connected client |
| **Transaction** | the transaction ends (`COMMIT` or `ROLLBACK`, or after each statement outside a transaction) | Only inside one transaction | High: the usual choice |
| **Statement** | each statement ends. Transactions with many statements are refused | No | Highest, rarely used |

"Statement mode shares the most," says Vikram. "Why don't we take that one?"

"Because a payment is more than one statement," says Nisha. "They must succeed together or not at all. Statement mode refuses that."

On flexible server, the **built-in PgBouncer** is an optional feature. You turn it on with the `pgbouncer.enabled` server parameter.

- It listens on **port 6432** on the same host name.
- It uses **transaction** mode by default.
- It is available on the **General Purpose and Memory Optimized** tiers (not Burstable).

Applications switch by changing the port in their connection string. Port 5432 still goes straight to PostgreSQL. You keep it for migrations, admin sessions and anything that needs session features.

```mermaid
sequenceDiagram
  participant P1 as Pod A
  participant P2 as Pod B
  participant PB as PgBouncer on 6432
  participant S1 as Server connection 1
  participant S2 as Server connection 2
  P1->>PB: BEGIN
  PB->>S1: assign S1 to Pod A for this transaction
  P1->>PB: INSERT INTO ledger.entries ...
  PB->>S1: forward
  P2->>PB: SELECT balance for merchant 40017
  PB->>S2: assign S2 to Pod B, single statement
  S2-->>PB: one row
  PB-->>P2: result, S2 back in the pool
  P1->>PB: COMMIT
  PB->>S1: forward
  S1-->>PB: COMMIT ok
  PB-->>P1: COMMIT ok, S1 back in the pool
  P2->>PB: next statement
  PB->>S1: Pod B may now get S1, a different backend than last time
```

*Two transactions in a row from the same client can run on different server processes. Anything you left on the last one, such as a `SET`, a temp table or a prepared statement, is not there.*

That last point is the whole story of the traps in transaction pooling.

#### Worked example: campaign night, replayed through PgBouncer

Illustrative `SHOW POOLS` output for the evening after the fix, at the same busiest moment:

| Pool | Clients connected | Clients waiting | Server connections busy | Server connections idle | Longest wait |
|---|---|---|---|---|---|
| `ledger_api` | 900 | 0 | 22 | 18 | 0 s |
| `events_ingest` | 900 | 0 | 9 | 6 | 0 s |
| `risk_search` | 40 | 12 | 10 | 0 | 3 s |

The 1,800 ledger and events clients cost 55 server processes. The slow search queues inside PgBouncer, where waiting is cheap. Inside PostgreSQL, each waiting client would cost a process.

> **Check the limits:** PgBouncer shares connections. It does not balance load or route queries. It does not spread reads across replicas, it does not let a long transaction share its connection, and it does not make any query faster.

**Edge cases and exceptions:**

- **Autocommit statements are transactions with one statement.** Outside `BEGIN`, each statement can go to a different backend. That is exactly where session `SET`s leak to others.
- **Idle-in-transaction holds a server connection.** A request handler that opens a transaction and then calls a slow HTTP API holds a pooled connection the whole time. Campaign night's 89 idle-in-transaction sessions were this pattern. Keep remote calls outside transactions.
- **The waiting error comes from PgBouncer.** A client that waits longer than `query_wait_timeout` gets an error from the pooler, not from PostgreSQL. Make sure your retry and alert code knows it.

### Transaction pooling pitfalls: session state doesn't travel

**In plain English:** with transaction pooling, you do not really have your own "session". Each transaction may run on a different server process. Anything you stored on the process, and not in the transaction, is left behind for someone else.

**The everyday comparison:** hot-desking (no fixed desk). Each morning you get any free desk. Anything you left in the drawer yesterday is a surprise for someone else today.

But in an office, you would see that the desk is different. With a pooler the "desk" changes silently between two lines of your code.

Under transaction pooling, one client **session** uses many server backends. Anything that lives in a backend's session, and not inside one transaction, either leaks to the next client or disappears for this one.

| Feature | What goes wrong in transaction mode | What to do instead |
|---|---|---|
| `SET search_path`, `SET statement_timeout` and other session `SET`s | It applies to whichever backend ran it. The next transaction may not see it, and another client might | `SET LOCAL` inside the transaction, or `ALTER ROLE ... SET` so every backend starts with it |
| SQL-level `PREPARE` / `EXECUTE` | The prepared statement exists on one backend only: "prepared statement does not exist" | Protocol-level prepared statements with pooler support (below), or do not prepare |
| Protocol-level prepared statements (drivers' `Prepare()`) | Same problem, unless the pooler keeps track of them | PgBouncer 1.21 and later can keep track of them when `max_prepared_statements` is above 0. Check your server's PgBouncer version and whether the parameter is available |
| Temporary tables | Created on one backend. In the next transaction they are gone (or still there for someone else) | Create and drop inside one transaction, or use session mode on 5432 |
| Session advisory locks (locks your app names itself), `pg_advisory_lock()` | Held by a backend that another client may now be using. Nobody releases it | Transaction-level `pg_advisory_xact_lock()` |
| `LISTEN` / `NOTIFY` | The listening backend is given to someone else | Use a direct 5432 connection for listeners |
| `WITH HOLD` cursors | They stay after the transaction, on a backend you will not get back | Avoid them, or use session mode |

```sql
-- Wrong under transaction pooling: the setting may apply to another client's next transaction
SET statement_timeout = '2s';
SELECT ...;

-- Right: scoped to this transaction, discarded at COMMIT or ROLLBACK
BEGIN;
SET LOCAL statement_timeout = '2s';
SELECT ...;
COMMIT;

-- Better still for a role-wide rule: every backend picks it up at session start
ALTER ROLE ledger_api SET statement_timeout = '5s';
```

On the .NET side, Npgsql needs two changes when it is behind PgBouncer in transaction mode:

- **`No Reset On Close=true`.** By default, Npgsql clears session state (with `DISCARD ALL`) when a connection goes back to its client-side pool. Behind a transaction pooler there is no session to clear, so this is a wasted round trip.
- **Leave automatic preparation off** (`Max Auto Prepare`, which is 0 by default). Do not call `Prepare()` yourself, unless you have confirmed that the pooler keeps track of protocol-level prepared statements.

Keep Npgsql's client-side pool too, but keep it small. It saves the TCP and TLS connection setup to PgBouncer, which is cheap but not free. ShopScale's rule became `Max Pool Size=15` per pod, with the autoscaler's maximum checked against PgBouncer's `max_client_conn`.

#### Worked example: the `search_path` that wandered

Illustrative. An admin script on port 6432 sets a schema (a named group of tables) for a quick check, outside any transaction:

| Step | Client | Server backend | What happens |
|---|---|---|---|
| 1 | Admin script | S1 | `SET search_path = staging, public` |
| 2 | Admin script | S1 | Its checks run against `staging`, then it disconnects. S1 goes back to the pool, with the setting still there |
| 3 | Ledger API | S1 | `INSERT INTO entries ...` with no schema name in front |
| 4 | Ledger API | S1 | The row goes into `staging.entries` if that table exists. If not, the insert fails |

Nobody wrote a bug in step 3. The setting was left behind in step 1, and the pooler passed it on. In transaction mode, PgBouncer does not run its reset query between clients unless you set it to. So the setting stays.

> **Check the limits:** PgBouncer does not refuse session-level commands. It passes them on. Your safety comes from your team rules (`SET LOCAL`, role settings, table names with the schema) and from load tests that move clients between backends.

**Edge cases and exceptions:**

- **`SET LOCAL` needs a real transaction.** Outside `BEGIN` it only gives a warning and changes nothing. So a driver in autocommit mode loses the setting without telling you.
- **Write the schema name in shared code.** `ledger.entries`, not `entries`, makes a wrong `search_path` harmless.
- **Npgsql's reset does not reach the right server process.** `DISCARD ALL` on close resets the backend Npgsql last used. The pooler may already have given that backend to someone else. So use `No Reset On Close=true`, and keep no session state at all.

> **Mini-challenge:** a settlement job on port 6432 runs `SELECT pg_advisory_lock(42)` so that only one pod settles at a time. It does its work in several transactions, then calls `pg_advisory_unlock(42)`. What goes wrong?
>
> <details><summary>Answer</summary>
>
> The lock is taken on one backend, say S1. The unlock probably runs on another one, where it returns false. The lock stays held on S1, which now serves other clients, until that backend ends. So no pod can settle. Use `pg_advisory_xact_lock(42)` inside one transaction, run the job on a direct 5432 connection, or use a lease row (a claim with an end time).
>
> </details>

> **Watch out!** The application team's first reaction after the outage was to move everything to port 6432, including the schema migration job. Migrations use session features (advisory locks to stop two migration tools running at once, `SET` for lock timeouts) and long DDL (table design changes). Keep migrations, admin tools, logical replication and `LISTEN` consumers on **5432**, and give them their own small number of connections.

> **Try this yourself:** connect through port 6432. Run `SET work_mem = '256MB';` outside a transaction. Then run `SHOW work_mem;` several times from the same client while another client is busy. On a busy pooler you may see the value appear and disappear as you land on different backends. Then repeat with `BEGIN; SET LOCAL work_mem = '256MB'; SHOW work_mem; COMMIT;`. (PgBouncer does keep track of a few startup parameters, such as `application_name` and `TimeZone`, so test with something else.)

### Sizing the pool

**In plain English:** sizing a pool means three separate choices. You choose how many clients may connect and how many real connections each pool may use. You also choose how long a client may wait for one.

**The everyday comparison:** a bank branch. The doors let in up to 5,000 customers (`max_client_conn`). 40 counter staff serve current accounts (`default_pool_size`). Anyone who has waited 10 seconds is told to come back later (`query_wait_timeout`).

But bank customers who are sent away go home. Clients with retries come straight back, so every timeout can add one more customer to the queue.

PgBouncer's sizing has three numbers that people mix up. On flexible server they are server parameters starting with `pgbouncer.` (the general shape only — check the current docs for the exact list and defaults):

| Parameter | What it limits | ShopScale's value |
|---|---|---|
| `max_client_conn` | Client connections PgBouncer will **accept**, across all pools | 5,000 |
| `default_pool_size` | **Server** connections per (database, user) pair | 40 |
| `min_pool_size` | Server connections kept ready even when idle | 10 |
| `query_wait_timeout` | How long a client may wait for a free server connection before an error | 10 seconds |

The rule that links them: **all the pool sizes added together, plus direct connections on 5432, must stay well below `max_connections`.** ShopScale's pools after month 5:

- `ledger_api`: 40, from the Little's law sum plus spare room.
- `events_ingest`: 15. Grouped writes (from [Chapter 5](#db-postgres-mvcc)) mean few, short transactions.
- `risk_search`: 10. Small on purpose, so a slow search queues in PgBouncer and does not take over the server.
- Direct on 5432: migrations, admin, monitoring and replication, about 30.

That is fewer than 100 real server processes, with a `max_connections` of 1,000, serving 120 pods.

When every server connection in a pool is busy, new transactions **queue inside PgBouncer**. That is the purpose. A queue is much cheaper than a process. It turns overload into waiting instead of errors. Watch:

- the queue (`cl_waiting` in PgBouncer's `SHOW POOLS`, or the matching Azure metric),
- the oldest wait (`maxwait`).

A queue that is never zero means the pool is too small, or the queries are too slow. The second is more common.

> **Interview tip:** "We doubled the pool and it got slower" is a classic. After a few connections per core, more queries at once just means more competition for CPU, locks and buffers. The right size is the smallest pool that keeps `cl_waiting` near zero at the busiest time.

#### Worked example: the budget, both sides of the pooler

| Check | Sum | Limit | Result |
|---|---|---|---|
| Client side | 60 ledger pods × 15 + 60 events pods × 15 = 1,800 | `max_client_conn` 5,000 | Fine |
| Server side | 40 + 15 + 10 + 30 direct = 95 | `max_connections` 1,000 | Fine, with room for admin |
| Risk search before the index fix | 10 connections ÷ 45 s ≈ 0.2 searches a second | Demand about 2 a second | Queues, then errors in PgBouncer. The server stays healthy |
| Risk search after the fix | 10 ÷ 0.014 s ≈ 700 searches a second | Demand about 2 a second | Never waits |

The small `risk_search` pool did its job before anyone fixed the query. It turned an outage of the whole server into one team's slow screen.

> **Check the limits:** a bigger pool cannot fix slow queries, and after a few connections per core it reduces the work done. The pool also does not limit what each connection does. One connection running a parallel query still uses several processes.

**Edge cases and exceptions:**

- **Every (database, user) pair gets its own pool.** Ten roles with a default of 40 is 400 server connections. Count pools, not services.
- **Rolling releases double the pods.** With a 100% surge (all new pods started first), old and new pods run together. So the client side needs twice the budget for a short time. Check the numbers at the highest point, not the normal one.
- **The shorter timer wins.** The ledger API gives up after 5 seconds (`Command Timeout=5`), before PgBouncer's 10-second wait. So the application's timeout is the real queue limit. Keep the two in this order on purpose.

> **Mini-challenge:** the risk team asks to raise their pool from 10 to 100 "so analysts stop waiting". The search now takes 14 ms. What do you say?
>
> <details><summary>Answer</summary>
>
> It is not needed. At 14 ms, 10 connections serve hundreds of searches a second, and the demand is about 2. If analysts are waiting, something else is slow, so look at `maxwait` and the query. And a pool of 100 would let the next search with no index take 100 processes. The small pool protected against exactly that on campaign night.
>
> </details>

### Index types: the right tool for the question

**In plain English:** PostgreSQL offers several kinds of index, because queries ask different kinds of question: "equal to", "contains", "overlaps", "in this time range". Choose the index by the question, not by the column's type.

[Chapter 2](#db-indexing) covers B+ tree indexes in detail on SQL Server. The ideas (key order, selectivity (how much a filter narrows), covering, the cost on writes) apply directly to PostgreSQL's B-tree. This section covers what is **different** in PostgreSQL: the index types SQL Server does not have, or has in another form.

**The everyday comparison:** a library.

- A **B-tree** is the card catalogue in A to Z order. It is perfect for "find this title" or "everything from M to P".
- A **GIN** index is the index at the back of a book. For every word, it lists the pages where the word appears.
- A **GiST** index is a map with areas drawn on it. It finds things that overlap, contain or sit near each other.
- A **BRIN** index is the label on each shelf: "this shelf holds books from 1990 to 1995". It is tiny and useful only if the books really are put on shelves in order.

But a library updates its catalogues once for each new book. PostgreSQL updates every index on every write. So every insert pays for each extra index.

#### B-tree, and the PostgreSQL 18 skip scan

This is the default, and still the right answer for most columns.

- It supports `=`, `<`, `<=`, `>`, `>=`, `BETWEEN`, `IN`, `IS NULL`, and prefix `LIKE 'abc%'` (with the `C` collation or a `text_pattern_ops` operator class).
- Since version 11, PostgreSQL B-trees can have `INCLUDE` columns for covering indexes.
- Since version 13, **deduplication** stores repeated keys once. So indexes on columns with few different values are much smaller.

The classic rule for a B-tree on several columns is "leftmost first". An index on `(merchant_id, created_at)` helps `WHERE merchant_id = 40017 AND created_at > ...`. It does not help `WHERE created_at > ...` alone. **PostgreSQL 18 relaxes that with skip scan.** The first column may have **few different values**. Then the planner can treat the index as one small index for each of those values, and search each in turn.

```mermaid
flowchart LR
  Q["WHERE created_at over yesterday<br/>no condition on region"] --> IDX["B-tree on region, created_at"]
  IDX --> S1["Probe region = apac<br/>range scan on created_at"]
  IDX --> S2["Probe region = emea<br/>range scan on created_at"]
  IDX --> S3["Probe region = latam<br/>range scan on created_at"]
  IDX --> S4["Probe region = na<br/>range scan on created_at"]
  S1 --> R["Combined result<br/>4 index searches, no full scan"]
  S2 --> R
  S3 --> R
  S4 --> R
```

*Skip scan turns one impossible range scan into a few possible ones. It helps only when the skipped column has few different values.*

On PostgreSQL 18, `EXPLAIN ANALYZE` shows how many separate searches of the index were made (as "Index Searches"). That is how you see a skip scan happening. With 4 regions it is a big win.

On `merchant_id`, with 90,000 different merchants, it would be 90,000 searches, and the planner will not choose it. So skip scan saves you creating a second index when the first column has few values. It does not replace a good column order.

#### GIN: the index at the back of the book

A **GIN** (generalised inverted index) stores a sorted list of rows for every **key** found inside a value. The list shows the rows that contain that key. What counts as a "key" depends on the operator class (the set of operations the index supports). It can be items of an array, words of a text document, or keys and values inside a JSONB document.

```mermaid
flowchart LR
  subgraph ROWS["ledger.entries metadata, JSONB"]
    R1["entry 101<br/>acquirer acq-eu-2, flag 3ds_challenge"]
    R2["entry 102<br/>acquirer acq-us-1, flag velocity"]
    R3["entry 103<br/>acquirer acq-eu-2, flag velocity"]
  end
  subgraph GIN["GIN index, jsonb_path_ops"]
    K1["hash of acquirer acq-eu-2<br/>posting list 101, 103"]
    K2["hash of acquirer acq-us-1<br/>posting list 102"]
    K3["hash of flags 3ds_challenge<br/>posting list 101"]
    K4["hash of flags velocity<br/>posting list 102, 103"]
  end
  K1 --> AND["Intersect posting lists<br/>for both conditions"]
  K3 --> AND
  AND --> OUT["Candidate entry 101<br/>recheck on the heap"]
```

*A "contains" query looks up each key it needs, keeps the rows that appear in all the lists, and reads only those table rows.*

For JSONB there are two operator classes:

| Operator class | Supports | Size and speed |
|---|---|---|
| `jsonb_ops` (default) | `@>` containment (contains), `?` `?|` `?&` key exists, `@?` and `@@` JSON path | Bigger: indexes every key and value separately |
| `jsonb_path_ops` | Only `@>`, `@?` and `@@`, no key-exists operators | Smaller and usually faster: one hash for each path to a value |

This was the trap that caused month 5: **a GIN index cannot answer `metadata->>'acquirer' = 'acq-eu-2'`**. The `->>` operator takes out text, and `=` on text is a B-tree question. To use the GIN index, ask a "contains" question instead:

```sql
-- Can use a GIN index on metadata
WHERE metadata @> '{"acquirer": "acq-eu-2", "risk": {"flags": ["3ds_challenge"]}}'
```

Or, if one field is searched much more than the others, give it its own **expression index** (below). ShopScale did both.

GIN has costs. Inserting one row can add dozens of index keys, so GIN writes are expensive. For example, a payment with 20 details in its `metadata` can need 20 keys or more. A B-tree on `created_at` needs one. To reduce that, GIN collects new entries in a **pending list** (`fastupdate`, on by default).

It merges them in one go during vacuum, or when the list is bigger than `gin_pending_list_limit`. That makes inserts cheaper. But now and then an insert is slow, or a search that must read a long pending list is slow.

On tables with many writes, tune the limit, or turn `fastupdate` off and accept steady, slightly slower writes.

GIN also powers **full-text search** (`tsvector @@ tsquery`). With the `pg_trgm` extension's `gin_trgm_ops`, it also does **part-of-text and similar-text search** (`LIKE '%abc%'`, `ILIKE`, similarity). The fraud team's "merchant name contains" box uses a trigram (three-letter piece) index.

#### GiST: overlap, containment and nearness

A **GiST** (generalised search tree) is a balanced tree. Each inner node holds a **summary of the area** of everything below it, such as a box, a range or a signature. It answers "does this overlap, contain, or sit near that?" PostgreSQL uses it to index shapes, PostGIS maps and range types. It also uses it for nearest-neighbour searches (`ORDER BY location <-> point LIMIT 10`).

Its most useful feature for a payments system is the **exclusion constraint**: a rule that no two rows may overlap. ShopScale's payout schedule for merchants must never have two payout periods that overlap for one merchant:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;   -- lets GiST handle the = on merchant_id

CREATE TABLE ledger.payout_periods (
  merchant_id   bigint    NOT NULL,
  period        tstzrange NOT NULL,
  payout_status text      NOT NULL DEFAULT 'open',
  EXCLUDE USING gist (merchant_id WITH =, period WITH &&)
);
```

A unique index cannot say "no overlap". This constraint can. The database enforces it even when many writes happen at once, which checks in the application cannot promise.

**SP-GiST** is a related type that splits space into parts. It suits data with natural parts that do not overlap, such as IP ranges. You will rarely meet it.

#### BRIN: the label on each shelf

A **BRIN** (block range index) stores one tiny summary for each group of physical pages. By default this is the **minimum and maximum** value. The group size is `pages_per_range`, 128 pages by default, which is 1 MB of the table. To find "the last hour", PostgreSQL:

1. reads the summaries,
2. skips every group whose minimum and maximum cannot match,
3. scans only the rest.

```mermaid
flowchart TB
  Q["WHERE viewed_at in the last hour"] --> B["BRIN on viewed_at<br/>one min and max per 128 pages"]
  B --> R1["Pages 0 to 127<br/>month 1 day 1, skip"]
  B --> R2["Pages 128 to 255<br/>month 1 day 1, skip"]
  B --> R3["Pages 900,096 onward<br/>today 18.00 to 19.10, scan"]
  B --> R4["Last block range<br/>today 19.10 to now, scan"]
  R3 --> H["Bitmap heap scan<br/>lossy, recheck each row"]
  R4 --> H
```

*BRIN works because events arrive in time order and are added at the end of the table. So each group of pages covers a small slice of time.*

The size difference is huge. On one month of `events.page_views` (about 170 million rows):

- a B-tree on `viewed_at` is about 5 GB,
- a BRIN index on the same column is much smaller than a megabyte.

BRIN makes inserts almost free. But BRIN works only when the column's order **matches the order of the rows on disk**. Check `pg_stats.correlation` for the column.

Close to 1 or -1 is good. Close to 0 means BRIN will scan almost everything. If updates and deletes let new rows go into old pages, this match is lost.

That is one more reason to make event tables insert-only and partitioned.

PostgreSQL 14 added `minmax_multi` operator classes, which keep several ranges per group, so some out-of-order data is fine. It also added `bloom` operator classes for equality on columns with no order. Set `autosummarize = on` so new page groups are summarised quickly.

Otherwise the newest data, which dashboards query most, is the worst indexed until vacuum runs.

#### Partial indexes: only the rows you ask about

A **partial index** has a `WHERE` clause and contains only the rows that match it. It is like SQL Server's **filtered index**, and just as useful.

```sql
-- Only about 0.2% of entries are awaiting settlement at any time
CREATE INDEX CONCURRENTLY ix_entries_awaiting_settlement
  ON ledger.entries (merchant_id, created_at)
  WHERE settlement_batch_id IS NULL;
```

The settlement job's query must include a condition that fits the index's condition (`WHERE settlement_batch_id IS NULL AND merchant_id = $1`), or the planner will not use it. Remember the lesson from [Chapter 5](#db-postgres-mvcc): a column in an index's `WHERE` clause counts as an indexed column for HOT.

So changing `settlement_batch_id` is never a HOT update. That is fine here, because it changes only once per row.

#### Expression indexes: index the value you compute

An **expression index** stores the result of a calculation. So queries that filter on the **same calculation** can use it. SQL Server does the same with an indexed computed column.

```sql
-- The fraud team's most common filter, as a plain B-tree on an extracted value
CREATE INDEX CONCURRENTLY ix_entries_acquirer_created
  ON ledger.entries ((metadata->>'acquirer'), created_at DESC);

-- Case-insensitive email lookups
CREATE INDEX CONCURRENTLY ix_merchants_lower_email
  ON ledger.merchants (lower(contact_email));
```

The query must use the expression **exactly** as written in the index (`metadata->>'acquirer'`, not `metadata->'acquirer'`). Run `ANALYZE` after you create one. PostgreSQL then collects statistics on the indexed expression, which also fixes wrong row estimates for it.

#### Worked example: five ShopScale questions, five indexes

| The question | Index | Why this one |
|---|---|---|
| Fraud: entries for acquirer `acq-eu-2`, last 30 days, newest first | Expression B-tree on `(metadata->>'acquirer', created_at DESC)` | Equal plus order, and `LIMIT 50` stops early |
| Analysts: entries whose metadata contains any given fields | GIN `jsonb_path_ops` on `metadata` | "Contains" over fields nobody can guess in advance |
| Never two overlapping payout periods per merchant | GiST exclusion constraint | "No overlap" is a rule a B-tree cannot express |
| Page views in the last hour | BRIN on `viewed_at`, for each partition | Rows arrive in time order |
| Entries waiting for settlement | Partial B-tree, `WHERE settlement_batch_id IS NULL` | Only about 0.2% of rows ever match |

#### Choosing, in one picture

```mermaid
flowchart TD
  S["What is the WHERE clause asking?"] --> A{"Equality or range<br/>on a scalar value?"}
  A -->|"yes"| B{"Only a small,<br/>well-defined subset of rows?"}
  B -->|"yes"| PI["Partial B-tree"]
  B -->|"no"| C{"Filter on a<br/>computed value?"}
  C -->|"yes"| EI["Expression B-tree"]
  C -->|"no"| BT["B-tree<br/>skip scan for few-valued lead columns"]
  A -->|"no"| D{"Containment or key existence<br/>in JSONB, arrays, text?"}
  D -->|"yes"| GN["GIN<br/>jsonb_path_ops, tsvector, pg_trgm"]
  D -->|"no"| E{"Overlap, nearness,<br/>or a no-overlap rule?"}
  E -->|"yes"| GS["GiST"]
  E -->|"no"| F{"Huge table, column follows<br/>physical insert order?"}
  F -->|"yes"| BR["BRIN"]
  F -->|"no"| RE["Rethink the query<br/>or the data model"]
```

*Start from the question the query asks, not from the column's type.*

```mermaid
quadrantChart
  title PostgreSQL index types, size vs write cost
  x-axis Tiny index --> Large index
  y-axis Cheap to maintain on write --> Expensive on write
  quadrant-1 Powerful but heavy
  quadrant-2 Rare
  quadrant-3 Cheap and small
  quadrant-4 Big but easy to keep
  BRIN on time column: [0.03, 0.05]
  Partial B-tree: [0.15, 0.25]
  B-tree on one column: [0.5, 0.35]
  Expression B-tree: [0.48, 0.4]
  B-tree with INCLUDE columns: [0.68, 0.45]
  GiST on ranges: [0.55, 0.6]
  GIN jsonb_path_ops: [0.62, 0.72]
  GIN jsonb_ops: [0.85, 0.85]
  GIN pg_trgm on text: [0.9, 0.8]
```

*Every index is a tax on writes. BRIN and partial indexes are the cheapest. A full GIN on JSONB or trigrams is the most expensive, so use it only on columns that are worth it.*

> **Check the limits:** an index helps only when the planner can match your query's operator to the index's operator class. With the same column but the wrong operator (`->>` with `=` against a GIN index), the index is not used at all. And every index makes every write cost more, so an unused index is only cost.

**Edge cases and exceptions:**

- **Two single-column indexes can work together.** PostgreSQL can combine two indexes with `BitmapAnd`, so you do not always need an index on both columns. It is slower than a good combined index, but it may save an index on a table with many writes.
- **An index on `metadata` only helps operators on `metadata` itself.** A condition on `metadata->'risk'->'flags'` is an expression. So a GIN index on the whole column cannot help it. Write it as a "contains" check on the column.
- **A concurrent build waits for old transactions.** `CREATE INDEX CONCURRENTLY` waits for every transaction that might not see the new index. So one idle-in-transaction session can stop it for hours. Check `pg_stat_activity` first.

> **Mini-challenge:** the original search used `metadata->'risk'->'flags' ? '3ds_challenge'`. Nisha builds a GIN `jsonb_path_ops` index on `metadata`. Does that condition use it?
>
> <details><summary>Answer</summary>
>
> No, for two reasons. `jsonb_path_ops` does not support the `?` key-exists operator. And the condition applies `?` to a part taken out of the document, not to `metadata` itself. Written as `metadata @> '{"risk": {"flags": ["3ds_challenge"]}}'`, it is a "contains" check on the indexed column, which that index can answer.
>
> </details>

> **Watch out!** Always build indexes on live tables with **`CREATE INDEX CONCURRENTLY`**. A plain `CREATE INDEX` blocks writes for the whole build. The concurrent build takes longer and cannot run inside a transaction block. If it fails, it leaves an `INVALID` index behind that still slows writes. So check `pg_index.indisvalid` and remove failed ones.

### Reading EXPLAIN (ANALYZE, BUFFERS) in depth

**In plain English:** `EXPLAIN` shows the plan. `ANALYZE` runs it and records what really happened. `BUFFERS` counts the pages each step touched. Together they are the receipt for a query.

**The everyday comparison:** a shop receipt with the store-room log attached. It shows what you bought, what it cost, and how many trips to the back each item needed.

But a shop receipt is exact. In a parallel plan the per-loop numbers are averages, so multiply by `loops` before you trust a total.

[Chapter 3](#db-execution-plans) teaches execution plans on SQL Server. PostgreSQL's plans have the same ideas (operators, estimated vs actual, join types). They are text that you read **from the innermost, most indented step outwards**.

- `EXPLAIN` alone shows the plan and the estimates.
- `EXPLAIN ANALYZE` runs the query and adds the actual numbers.
- `BUFFERS` adds how many 8 KB pages each step touched. This is the most honest measure of work.

From PostgreSQL 18, `EXPLAIN ANALYZE` includes buffers by default. Writing `BUFFERS` anyway keeps your scripts working on older versions.

Compare the estimate with the actual number at each step. For example, the planner expected 50 rows, and 500,000 came. Then every step above was chosen for the wrong number.

> **Watch out!** `EXPLAIN ANALYZE` **really runs** the statement. For an `UPDATE` or `DELETE`, wrap it: `BEGIN; EXPLAIN (ANALYZE, BUFFERS) UPDATE ...; ROLLBACK;`.

Here is the fraud team's search on campaign night (long lines are split here; real output keeps each step's numbers on one line):

```text
Limit  (cost=9875600.72..9875606.55 rows=50 width=48)
       (actual time=47920.114..48210.876 rows=50 loops=1)
  Buffers: shared hit=40211 read=7824006
  I/O Timings: shared read=31877.402
  ->  Gather Merge
      (cost=9875600.72..9875620.41 rows=169 width=48)
      (actual time=47920.110..48210.861 rows=50 loops=1)
      Workers Planned: 4
      Workers Launched: 4
      Buffers: shared hit=40211 read=7824006
      ->  Sort
          (cost=9874600.52..9874600.63 rows=42 width=48)
          (actual time=47911.533..47911.540 rows=37 loops=5)
          Sort Key: created_at DESC
          Sort Method: top-N heapsort  Memory: 31kB
          ->  Parallel Seq Scan on entries
              (cost=0.00..9874512.00 rows=42 width=48)
              (actual time=3.108..47910.402
               rows=375 loops=5)
              Filter: (((metadata ->> 'acquirer'::text)
                         = 'acq-eu-2'::text)
                AND (((metadata -> 'risk'::text)
                      -> 'flags'::text)
                     ? '3ds_challenge'::text)
                AND (created_at >=
                     (now() - '30 days'::interval)))
              Rows Removed by Filter: 62082201
Planning Time: 0.412 ms
Execution Time: 48211.903 ms
```

How to read it, step by step, from the inside out:

1. **`Parallel Seq Scan on entries`.** The bottom step does the real work. `loops=5` means it ran in five processes (the leader plus four workers), and **per-loop numbers are averages**. 375 rows were returned and 62 million removed *per process*. So in total about 1,875 rows matched and 310 million were rejected. When "Rows Removed by Filter" is much bigger than the rows returned, an index is missing.
2. **Estimates vs actuals.** The planner estimated 42 rows per process and got 375, about 9 times more. That is not too bad here. A gap of 100× or 1,000× is where bad join choices come from. PostgreSQL has no statistics on values inside JSONB, so it uses fixed default guesses. An expression index (which gets its own statistics) or extended statistics fix that.
3. **`Sort`, `top-N heapsort`.** Each worker keeps only its best 50 rows by `created_at`, using 31 kB. This is cheap. If you see `Sort Method: external merge  Disk: ...`, the sort spilled to disk because `work_mem` was too small for it.
4. **`Gather Merge`.** It joins the workers' sorted lists. Its startup cost and the time to the first row are almost the whole run, because no row can come out until the scans finish.
5. **`Buffers: shared hit=40211 read=7824006`.** About 7.8 million pages were **read** from outside shared buffers. That is about 60 GB: the whole table. With `track_io_timing` on, `I/O Timings` shows that 31.9 of the 48 seconds were spent waiting for those reads. Buffers on a parent step **include** those of its child steps.
6. **`Planning Time` vs `Execution Time`.** Planning was very short here. On tables with many partitions, watch planning time. That is where too many partitions show up.

The fix had three parts. The query was rewritten to use `@>` for the risk flags. An expression index was added on the acquirer and the time column. A GIN `jsonb_path_ops` index was added on `metadata`. After the fix:

```text
Limit  (actual time=2.811..13.904 rows=50 loops=1)
  Buffers: shared hit=1874 read=212
  ->  Index Scan using ix_entries_acquirer_created
      on entries
      (actual time=2.809..13.887 rows=50 loops=1)
      Index Cond: (((metadata ->> 'acquirer'::text)
                    = 'acq-eu-2'::text)
        AND (created_at >= (now() - '30 days'::interval)))
      Filter: (metadata @>
        '{"risk": {"flags": ["3ds_challenge"]}}'::jsonb)
      Rows Removed by Filter: 1611
      Buffers: shared hit=1874 read=212
Planning Time: 0.390 ms
Execution Time: 13.951 ms
```

The result went from 7.8 million pages to about 2,000, and from 48 seconds to 14 milliseconds. The index returns rows already in `created_at DESC` order, so no sort is needed, and the `Limit` stops the scan after 50 matches.

The planner chose the B-tree expression index, not the GIN index, because with the time range and the `LIMIT` it was cheaper. The GIN index is useful for the analysts' one-off searches that do not start with the acquirer.

Other lines worth knowing:

| Line | Meaning |
|---|---|
| `Heap Fetches: N` under an `Index Only Scan` | Some pages were not marked all-visible, so the table was read anyway. High numbers mean vacuum is behind ([Chapter 5](#db-postgres-mvcc)) |
| `Recheck Cond` and `Rows Removed by Index Recheck` | A bitmap scan became **lossy** (less exact: too many matches for `work_mem`, or BRIN, which is always lossy) and had to check rows again |
| `Heap Blocks: exact=N lossy=M` | How many table pages the bitmap tracked exactly, and how many as whole pages |
| `Batches: N` under a `Hash` | The hash table did not fit in memory and spilled to disk. More than 1 points to `work_mem` |
| `Subplans Removed: N` under an `Append` | Partitions skipped while the query ran (next section) |
| `Buffers: ... dirtied=N written=N` | The query changed pages, or had to write changed pages to free buffers. The background writer may be behind |
| `temp read=N written=N` | Sorts, hashes or stored results spilled to temporary files |

> **Aha!** Milliseconds change with the cache, other load and the hardware. **Buffers do not.** When you compare two versions of a query, compare total buffers first. If buffers drop ten times, the query got better, whatever the clock says with a cold (empty) cache.

> **Check the limits:** `EXPLAIN ANALYZE` measures one run, with one cache state, and the timing itself adds some cost. It proves what a query did once. It does not tell you its p99 under load. For that, use `pg_stat_statements` over time.

**Edge cases and exceptions:**

- **Timing has a cost.** On some machines, reading the clock for every row is expensive and makes the run longer. `EXPLAIN (ANALYZE, TIMING OFF)` keeps row counts and buffers with less distortion.
- **"never executed" steps.** A step that never ran, because of skipping at run time or because an earlier step returned nothing, says so. It is information, not an error.
- **JIT appears on big queries.** A `JIT:` section means expressions were compiled (turned into machine code) while the query ran. On medium-sized queries the compiling can cost more than it saves. Compare with `SET jit = off` in a session.

> **Mini-challenge:** after the fix, a colleague runs the *old* query again, and it takes 9 seconds instead of 48, because the table is now cached. "So the index fix only made it 5× faster?" Which numbers settle this?
>
> <details><summary>Answer</summary>
>
> The buffers. The old plan touched about 7.86 million pages (hit plus read), whatever the cache state. The new one touches about 2,100. That is 3,700 times less work. A warm cache changes the clock time, not the number of pages.
>
> </details>

### Declarative partitioning: one logical table, many physical ones

**In plain English:** partitioning stores one big table as many smaller tables. Each holds one slice, such as one month. Your queries still use the one name.

**Partitioning** splits one large table into smaller real tables, called **partitions**, under one name. Queries and inserts go to the parent table. PostgreSQL sends each row to the right partition. When it can, it reads only the partitions that a query needs.

**The everyday comparison:** a filing cabinet with one drawer for each month. You open only the drawers for the months you ask about. When a month is no longer needed, you take out the whole drawer.

But a person can search a cabinet by anything. PostgreSQL skips drawers only when the query uses the partition key (the column the table is split by). If you ask by merchant, it opens all thirteen.

PostgreSQL has three ways to partition:

| Method | A row goes to a partition by... | Good for |
|---|---|---|
| **Range** | a range of values, such as a month of `viewed_at` | Time series, keeping data for a set time, archiving |
| **List** | a fixed list of values, such as region | A few well-known groups that are handled differently |
| **Hash** | the hash of a key, modulo N | Spreading writes evenly when there is no natural range |

ShopScale partitions `events.page_views` by **range on `viewed_at`, one partition per month**, and keeps 13 months:

```mermaid
erDiagram
  PAGE_VIEWS ||--|{ PAGE_VIEWS_2026_04 : "partition of"
  PAGE_VIEWS ||--|{ PAGE_VIEWS_2026_05 : "partition of"
  PAGE_VIEWS ||--|{ PAGE_VIEWS_2026_06 : "partition of, created ahead"
  PAGE_VIEWS {
    bigint view_id
    timestamptz viewed_at "partition key"
    bigint merchant_id
    text page_path
    uuid session_id
    jsonb props
  }
  PAGE_VIEWS_2026_04 {
    range viewed_at "April, BRIN on viewed_at"
  }
  PAGE_VIEWS_2026_05 {
    range viewed_at "May, the hot partition"
  }
  PAGE_VIEWS_2026_06 {
    range viewed_at "June, empty until month starts"
  }
```

*The parent holds no rows. Each child is a normal table with its own indexes, statistics and vacuum. That is half the point: autovacuum works on 170 million rows at a time, not 2 billion.*

The rules you must design around:

- **The partition key must be part of every primary key and unique constraint.** PostgreSQL checks uniqueness inside each partition. So `PRIMARY KEY (view_id)` is impossible. It must be `PRIMARY KEY (view_id, viewed_at)`. If you need `view_id` alone to be unique everywhere, create IDs that cannot clash (an identity column or `uuidv7()`, new in PostgreSQL 18). Accept that the database checks it only inside each partition.
- **Indexes belong to each partition.** An index created on the parent is created on every partition. Each one is smaller and quicker to rebuild than one huge index.
- **A row that matches no partition fails**, unless there is a **default partition**. A default partition looks like a safety net, but it is a trap. When you attach a new partition, PostgreSQL must scan the default one to make sure none of its rows belong in the new range. Also, `DETACH PARTITION CONCURRENTLY` is not allowed while a default exists. It is better to create partitions in advance, and to alert if the next one is missing.
- **Too many partitions make planning slow.** Hundreds are fine on modern versions. Many thousands make planning time and memory grow, especially for queries that cannot skip partitions. Monthly partitions for 13 months means 13.

#### Partition pruning

**Partition pruning** means the planner skips partitions whose ranges cannot match the `WHERE` clause. It happens at two moments:

```mermaid
flowchart TD
  Q["SELECT ... FROM events.page_views<br/>WHERE viewed_at over a value"] --> K{"Is the value known<br/>at planning time?"}
  K -->|"yes, a literal"| PT["Plan-time pruning<br/>pruned partitions never appear in the plan"]
  K -->|"no, a parameter or now"| ET["Execution-time pruning<br/>Append node skips them at startup"]
  ET --> SR["EXPLAIN shows Subplans Removed"]
  PT --> SC["Scan only matching partitions"]
  SR --> SC
  Q --> W{"Filter on the<br/>partition key at all?"}
  W -->|"no, say only merchant_id"| ALL["Every partition scanned<br/>13 index probes or scans"]
```

*Pruning works only on the partition key. A query that filters only on `merchant_id` still visits every month.*

Some details surprise people:

- **`now()` and parameters prune while the query runs**, not during planning, which is fine. Look for `Subplans Removed: N` in `EXPLAIN ANALYZE` to confirm it.
- **A function on the key stops pruning.** `WHERE date_trunc('day', viewed_at) = '2026-05-14'` cannot be pruned. `WHERE viewed_at >= '2026-05-14' AND viewed_at < '2026-05-15'` can.
- **Joins can prune too**, while the query runs, when a nested loop passes key values into a partitioned inner side.
- `enable_partition_pruning` is on by default. Leave it on.

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT date_trunc('minute', viewed_at) AS minute, count(*)
FROM   events.page_views
WHERE  viewed_at >= now() - interval '1 hour'
AND    page_path LIKE '/campaign/%'
GROUP  BY 1 ORDER BY 1;

-- Append  (actual rows=4120338 loops=1)
--   Subplans Removed: 12
--   ->  Bitmap Heap Scan on page_views_2026_05  (actual rows=4120338 loops=1)
--         Recheck Cond: (viewed_at >= (now() - '01:00:00'::interval))
--         Rows Removed by Index Recheck: 18215
--         Filter: (page_path ~~ '/campaign/%'::text)
--         Heap Blocks: lossy=58112
--         ->  Bitmap Index Scan on page_views_2026_05_viewed_at_brin  (actual rows=581120 loops=1)
-- Execution Time: 2140.877 ms
```

Twelve of thirteen partitions are removed. Inside the current month, a BRIN index skips everything except the page groups of the last hour. The query that never returned on campaign night now takes about two seconds, and it runs on a read replica.

#### Retention becomes DROP, not DELETE

The biggest gain in daily operations is retention (removing old data). Before, a nightly `DELETE` of 5 million rows ran for four hours, wrote WAL (change log) for every row, left 5 million dead tuples and bloated every index. Now retention is a monthly job:

```sql
ALTER TABLE events.page_views DETACH PARTITION events.page_views_2025_04 CONCURRENTLY;
-- export to Azure Blob Storage for the data lake if needed, then:
DROP TABLE events.page_views_2025_04;
```

Detaching with `CONCURRENTLY` (PostgreSQL 14 and later) does not block queries on the parent. Dropping a table only changes the database's records and deletes files. There is no WAL for each row, no dead tuples and no vacuum.

| | Nightly `DELETE` | Monthly `DETACH` and `DROP` |
|---|---|---|
| Time taken | About four hours a night | Seconds, once a month |
| WAL | A record for every deleted row | A few records |
| Dead tuples left for vacuum | About 5 million a night | None |
| Index bloat | Every index on the table | None: the indexes are removed with the partition |

```mermaid
stateDiagram-v2
  [*] --> Created: maintenance job creates next month ahead
  Created --> Hot: month begins, inserts arrive
  Hot --> Warm: month ends, inserts stop
  Warm --> Frozen: VACUUM FREEZE, then read only for dashboards
  Frozen --> Detached: past 13 months, DETACH CONCURRENTLY
  Detached --> Archived: exported to the data lake
  Archived --> Dropped: DROP TABLE, space freed at once
  Dropped --> [*]
```

*Every partition goes through the same life. When a month is closed, freeze it. Then the anti-wraparound vacuum never has to touch it again. This also removes month 4's transaction ID worry for this table.*

#### Moving a live 2-billion-row table to partitions

The hard part is getting there without downtime. Copying 2 billion rows into a new partitioned table while writes continue is possible, but slow and risky. ShopScale used a shortcut that works because the old data will expire anyway: **attach the whole old table as one big partition**.

1. **Prepare the old table.** Build a unique index on `(view_id, viewed_at)` with `CREATE UNIQUE INDEX CONCURRENTLY`, so it can match the new primary key. Add a check constraint for the range it holds. Add it as `NOT VALID` first (instant), then run `VALIDATE CONSTRAINT`. That scans the table but takes only a lock that still allows reads and writes.
2. **Swap the names in one short transaction.**
   - Rename `events.page_views` to `events.page_views_legacy`.
   - Create the new partitioned `events.page_views` with the same columns.
   - Create the current and next monthly partitions.
   - Attach the old table as a partition that covers everything before the switch.

   Because the check constraint is already validated, `ATTACH PARTITION` does not need to scan 2 billion rows. The transaction takes a strong lock for a moment, so set a `lock_timeout` and retry.
3. **New rows go into monthly partitions** from that moment, with BRIN indexes and their own autovacuum settings.
4. **Let the old partition expire.** In 13 months every row in it is past retention, and it is dropped like any other partition. No backfill (copying old rows) at all.

Ways to change table design with no downtime, including lock timeouts and the expand–contract pattern, are the subject of [Chapter 9](#db-schema-migrations).

```mermaid
gantt
  title Partitioning events.page_views without downtime
  dateFormat YYYY-MM-DD
  axisFormat Day %d
  section Prepare
  Unique index on view_id and viewed_at, concurrently  :p1, 2026-01-01, 2d
  CHECK constraint NOT VALID, then VALIDATE            :p2, after p1, 1d
  Partition maintenance function and job               :p3, 2026-01-01, 3d
  section Switch
  Rename, create parent, attach legacy, in one txn     :crit, s1, after p2, 1d
  Point dashboards at the replica                       :s2, after s1, 2d
  section Settle
  BRIN indexes and per-partition autovacuum              :t1, after s1, 3d
  Drop old B-tree on viewed_at from legacy               :t2, after t1, 1d
  Legacy partition ages out after 13 months              :milestone, t3, after t2, 0d
```

*Days are counted from the start of week 2 in month 5. The only risky moment is one short transaction, and it can be retried.*

> **Check the limits:** partitioning makes a big table easier to manage. It does not make a query faster unless the query prunes. A query that cannot prune runs thirteen smaller scans plus extra planning, which can be slower than one table.

**Edge cases and exceptions:**

- **Updating the partition key moves the row.** It becomes a delete in one partition and an insert in another. That is never HOT and leaves a dead tuple. Never change partition keys.
- **Time zones move the boundaries.** Dates turned into `timestamptz` limits use the session's `TimeZone`. So a maintenance job with a different setting creates partitions that are some hours off. Set the job's `TimeZone` to UTC.
- **Statistics for each partition hide the whole picture.** Each partition is analysed separately. So a query over many months is estimated from many small samples. Check its estimates as well as its pruning.

> **Mini-challenge:** marketing asks for "page views for merchant 40017 over the last 90 days". How many partitions are scanned, and does BRIN help?
>
> <details><summary>Answer</summary>
>
> The `viewed_at` range prunes to the three or four monthly partitions that cover 90 days. Inside them, BRIN on `viewed_at` narrows the time range but does nothing for `merchant_id`, which is spread over every page group. Merchant 40017 has 9% of all page views, so its rows are a large share anyway, and scanning those partitions is reasonable. For the many smaller merchants, a B-tree on `(merchant_id, viewed_at)` on each partition would be worth it.
>
> </details>

### Read replicas: take the reading elsewhere

**In plain English:** a read replica is a copy of the database that is updated all the time and answers read-only queries. So reports and dashboards no longer compete with payments.

**The everyday comparison:** a newspaper printed at local printing sites. The story is written once at head office and sent to printers in other places. Readers there get the same paper without queuing at head office, a little later.

But a late edition says so on the front page. A replica that is behind gives no sign unless you ask it.

A **read replica** on flexible server is a physical copy of the primary that is updated asynchronously (a little after). It stays current by streaming the WAL. It accepts read-only queries. ShopScale moved three things to a replica, each through its own PgBouncer pool:

- the marketing dashboards,
- the finance reporting tool from [Chapter 5](#db-postgres-mvcc),
- the fraud team's one-off searches.

Replicas bring three new problems:

- **Replication lag** (delay). A replica is normally milliseconds behind, and much more during heavy writes or long replays. A user who writes on the primary and then reads from a replica may not see their own change. The general fixes are in [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them). PostgreSQL 19 adds `WAIT FOR LSN`. It lets a session on a standby wait until the replica has applied a given WAL position. So you can read your own writes without sending the read back to the primary. On flexible server, version 19 is in preview in one region only. So for now ShopScale sends "just wrote it" reads to the primary.
- **Query conflicts.** Vacuum on the primary may remove row versions that a long query on the replica still needs. The replica then either cancels the query or delays applying changes. That is the `hot_standby_feedback` choice from [Chapter 5](#db-postgres-mvcc). Turning feedback on protects replica queries by holding back vacuum on the primary.
- **Failover is not the replica's job.** High availability on flexible server uses a separate standby. You can promote a read replica to primary, but that is a disaster-recovery decision, not automatic failover. See [Databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first).

Check the current docs for how many replicas a server can have, support for replicas in other regions, and the replica endpoint options.

#### Worked example: the payout account that changed back

Illustrative. A merchant updates their payout bank account in the portal:

| Time | Where | What the merchant sees |
|---|---|---|
| 10:00:00.000 | Primary | The update is committed |
| 10:00:00.150 | Replica, 500 ms behind | The page reloads from the replica and shows the *old* account |
| 10:00:05 | Primary | The worried merchant edits it again and raises a support ticket |

The fix is routing. For a few seconds after a write, that merchant's reads go to the primary. On PostgreSQL 19, the replica can instead wait for the write's LSN, its position in the log. Dashboards don't need this. For example, marketing is happy with a graph that is a minute late. The merchant with the new bank account is not happy with half a second.

> **Check the limits:** a replica takes over reads, not writes. Every write still goes to the primary, and the replica must apply all of it. If the primary is limited by writes, adding replicas changes nothing.

**Edge cases and exceptions:**

- **Bursts of writes become lag.** pg_repack, `VACUUM FREEZE` and bulk loads all create bursts of WAL, and replicas fall behind while they run. Run them away from the busy dashboard hours.
- **Each replica needs its own pool.** PgBouncer on the replica is a separate pooler with its own pools. So do the sizing sums again there.
- **Some settings must match.** A physical replica needs some settings, such as `max_connections`, to be at least as high as on the primary. Flexible server handles much of this. Check the current docs before you resize only one side.

> **Mini-challenge:** the finance report on the replica runs for 20 minutes and is often cancelled with "conflict with recovery". `hot_standby_feedback` is off. What are the choices?
>
> <details><summary>Answer</summary>
>
> - Turn feedback on. The report survives, but the primary bloats while it runs (Chapter 5's war story).
> - Raise `max_standby_streaming_delay`. The report survives, but the replica is behind for everyone else.
> - Split the report into shorter queries.
> - Move it to an analytics copy.
>
> For a nightly 20-minute report, a separate reporting replica with a longer delay is usually the least bad choice.
>
> </details>

### Elastic clusters: when one server isn't enough

**In plain English:** an elastic cluster spreads one database over several PostgreSQL servers. A coordinator knows which server holds which rows and sends each query to the right place.

**The everyday comparison:** a chain of warehouses with one central office that sends out orders. An order for one customer goes to the warehouse that holds that customer's goods. For an order of "everything in red", the office phones every warehouse and combines the answers.

Each warehouse can ship on its own. But a transaction that touches two nodes (servers) needs them to agree, which costs extra round trips.

Everything so far makes one PostgreSQL server go further. At some point it will not be enough: the write rate, the active data or the storage grows beyond the largest server size. The next step on Azure is **elastic clusters**, flexible server's managed **Citus**.

- Citus spreads ("distributes") tables across several worker nodes by a **distribution column**.
- A coordinator sends queries to the right nodes.
- When a query covers many nodes, it runs parts of the query on them at the same time.

Elastic clusters support:

- **row-based sharding**: rows of a distributed table are spread by a hash of the distribution column,
- **schema-based sharding**: each schema (for example one per tenant, or customer) lives whole on one node,
- **online rebalancing** (moving data while running) when you add nodes.

DDL (table design changes) runs on the coordinator, on port 5432. Microsoft announced general availability in late 2025. Check the current docs for the status and list of features in your region.

```mermaid
flowchart LR
  subgraph AKS["Azure Kubernetes Service"]
    API["Ledger API pods"]
    ING["Events ingest pods"]
    DSH["Dashboards"]
  end
  API --> PB1["PgBouncer 6432<br/>on the primary"]
  ING --> PB1
  DSH --> PB2["PgBouncer 6432<br/>on the read replica"]
  PB1 --> PRI["Azure Database for PostgreSQL<br/>primary, ledger and events"]
  PB2 --> REP["Read replica<br/>dashboards, reports, fraud search"]
  PRI -->|"async WAL stream"| REP
  PRI -.->|"next step if writes outgrow one node"| EC["Elastic cluster<br/>coordinator plus workers,<br/>events sharded by merchant_id"]
  PRI --> LA["Log Analytics"]
```

*Month 5's target system. The elastic cluster is drawn with a dashed line on purpose. It is an option that ShopScale keeps open, not something it has built.*

"Why don't we build it now, before the next advert?" asks Vikram.

"Because we'd pay for several servers and rethink our queries," says Nisha. "And one server is enough, now that it isn't full of sleeping connections."

For ShopScale, the candidate table is `events.page_views`. It would be distributed by `merchant_id`, so each merchant's analytics stay on one node, and still partitioned by time underneath. The ledger is a poor candidate.

Its transactions change a merchant's balance and a platform account together, and transactions across nodes are slower and more complex. General advice on choosing a shard key, and the hot-shard trap (one overloaded piece; merchant **40017** alone makes 9% of page views), is in [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key). The pattern itself is in [Pattern: sharding](#dp-sharding-index-static/h-pattern-sharding).

> **Watch out!** Distributing tables changes how fast your SQL can be. Queries that include the distribution column go to one node and are fast. Queries that do not go to every node. Joins between distributed tables are cheap only when the matching rows are **on the same node** (co-located), by the same distribution column. Test your top twenty queries before you commit.

#### Worked example: where four queries would go

With `events.page_views` distributed by `merchant_id`:

| Query | Filters on `merchant_id`? | Where it goes |
|---|---|---|
| Page views for merchant 40017, last hour | Yes | One node |
| Top landing pages across all merchants, last hour | No | Every node, combined at the coordinator |
| Join to a sessions table also distributed by `merchant_id` | Yes, co-located | Each node joins its own rows |
| Join to a table distributed by `session_id` | No | Rows move between nodes before joining |

> **Check the limits:** sharding multiplies write and storage capacity. It does not fix a hot key (one very busy value). Merchant 40017's 9% of page views all live on one node, and that node sets the limit.

**Edge cases and exceptions:**

- **Small lookup tables become reference tables.** They are copied to every node so joins stay on one node. Writing to them touches every node, so keep them small and rarely changed.
- **Unique values need the distribution column**, as with partitioning, because each node checks only its own rows.
- **Rebalancing is online but not free.** Moving shards to new nodes copies data and adds load. Plan it like any other heavy job.

> **Mini-challenge:** why not distribute the ledger by `merchant_id` too?
>
> <details><summary>Answer</summary>
>
> Because one ledger transaction changes the merchant's balance *and* a platform account in the same commit. Those rows would often be on different nodes. Most transactions would then be spread over nodes: slower, and harder to understand. Making the platform account a reference table does not help. It is written on every transaction, and writes to a reference table go to every node.
>
> </details>

### Too many partitions, and links between databases

**Partitions only help when they can be skipped.** Skipping them is called **pruning**. The planner can do it when a query filters on the partition key with a value it can use. If the filter is on another column, every partition stays. With many thousands of partitions, planning itself becomes slow, and each query takes many locks. A value such as `now() - interval '7 days'` or a parameter may only prune when the query runs. Then locks can still be taken on partitions that are later skipped. So keep the number in the hundreds, or low thousands. Use wider time ranges, or fewer hash parts. Check with `EXPLAIN` that only the partitions you expect appear, and measure planning time.

**A database link is an outgoing door.** The extensions `postgres_fdw` and `dblink` let one database query another. They often store a password, in a user mapping or inside a function, where some users can read it. They can also copy data out with a single `INSERT`, past the application's controls. Before you allow one, ask whether a data copy or an API would do. If not, use a separate login with rights on a few views only. Restrict network access to known addresses, grant use to named roles, and review and log the links.

### Lagging replicas and major version upgrades

**A slow replica grows the primary's disk.** A replication slot is a bookmark that keeps log until the reader has it. A large rebuild, such as `REINDEX`, writes a huge amount of log. If a far-away replica can't keep up, the primary keeps it all. Storage grows, and on flexible server you can't shrink it again. So rebuild one index at a time, watch slot lag, and pause when it passes a limit you chose. Remove slots that nobody uses.

**Plan a major upgrade as a project.** An **in-place** upgrade uses `pg_upgrade`. It may skip versions, but the server is down while it runs. **Blue-green** builds a new server beside the old one and copies changes with logical replication. The switch is short, but the preparation is long: table changes and, on most versions, sequence values aren't copied for you. First check extensions and drivers, and run the upgrade checks. Then upgrade a restored copy and time every step, including the statistics, smoke tests and the way back. Only that timing tells you whether your downtime limit is possible.

### What one small jsonb change really writes

`jsonb` is PostgreSQL's type for a JSON document stored in one column. It is easy to treat it like a folder, where you change one paper. The database doesn't work like that.

Think of a printed contract. To change one date, you print the whole contract again.

PostgreSQL never edits a row in place. An update writes a new row version. When a large value changes, the whole new value is written again, even if you changed one field. Large values are compressed and often moved to a side store called **TOAST**. The old copy stays until vacuum cleans it.

So a document that grows at each step gets slower at each step. It also creates more log, more dead space and more work for copies.

This statement changes one field, yet writes a new document.

```sql
UPDATE applications
SET doc = jsonb_set(doc, '{status}', '"approved"')
WHERE id = 42;
```

Choose the design by how each part changes:

1. Fields that change often, such as status, become normal columns.
2. A list that only grows, such as approval history, becomes its own table with one row per event.
3. Parts that rarely change can stay in `jsonb`.

Measure first. Look at the average document size, the number of updates and dead rows on the table.

The mistake is to add more indexes on the document. Each index can add write work. Splitting the document means a migration, so plan it like any other schema change.

### Knowing when community fixes really stop

A cloud service may still run your database version, and may still list it. That doesn't mean anyone writes normal fixes for it.

Think of an old phone that still switches on. The shop sells covers for it, but no updates arrive.

Keep two dates for every major version:

- **Community end of life.** The PostgreSQL project supports a major version for five years. After that, it releases no more fixes.
- **Provider end dates.** Azure has its own standard support dates, and may offer extended support after them. Extended support covers mainly security and critical fixes. On Azure it starts by itself and is billed after any free period. Check the current version policy.

For a system under an audit rule, such as card payments, ask the security team what counts as supported. Write their answer down.

Then plan the upgrade as repeating work:

1. List every server with its version and both dates.
2. Start at least a year before the earlier date.
3. Test extensions, drivers and slow queries on a copy.
4. Choose in-place upgrade or a new server with data copied across.
5. Book the next upgrade when this one ends.

Don't move only one version ahead if a newer one is stable and tested. A short step brings you back to the same work soon.

The mistake is to read "available" as "safe". Put the dates in a shared calendar with a named owner for each server group.

## Boundaries, trade-offs and anti-patterns

Every tool in this chapter has a price. Some you pay on each write, and some you pay when you design your queries.

### When to use it

- **PgBouncer in transaction mode**: any service with many instances, autoscaling, serverless functions or short transactions. That is almost every modern application.
- **GIN on JSONB**: loosely structured fields searched with "contains", where the set of fields changes and you cannot index each one. Use `jsonb_path_ops` unless you need the key-exists operators.
- **Expression indexes**: one or two JSONB fields or calculated values that appear in most queries.
- **Partial indexes**: queues, "active" rows, tables with soft delete (rows marked as deleted), or anything where queries care about a small, stable part.
- **BRIN**: very large, append-only tables whose column follows insert order, such as times and sequence IDs.
- **GiST**: ranges, maps, nearest-neighbour searches and no-overlap rules.
- **Range partitioning**: data that is queried by recent time and deleted by old time, or tables too big to vacuum or reindex easily as one.
- **Read replicas**: reports, dashboards and read-heavy APIs that accept a little delay.

> **Why JSONB in PostgreSQL, and not Cosmos DB?** The events have loose fields, and many people think of Cosmos DB first. But `jsonb` has indexes too, so flexible fields alone decide nothing. Here the events live on the ledger's server, so the same SQL, backups and tools work for both. The limit: one server takes all writes. **I'd change when** reads go by one key, with sharp peaks, or several regions must write. [Duel in detail](#why-cosmos/h-cosmos-db-or-postgresql)

"And if I pay for only one of these this month?" asks Vikram.

"Then the pooler," says Nisha. "We change one server parameter, and the apps change one port."

### When NOT to use it

- **Transaction pooling for work that depends on a session**: migrations, `LISTEN`, session advisory locks, reports that use many temp tables. Use port 5432 or session mode.
- **GIN on every JSONB column "just in case"**: it is the most expensive index to write. If you search three fields, index those three expressions.
- **BRIN on columns in random order**: `merchant_id` in an events table is spread over every page group, so BRIN would match almost everything.
- **Partitioning small tables, or partitioning by something your queries do not filter on**: then every query must look at every partition.
- **Hash partitioning to "make it faster"**: it spreads writes, but it does not help remove old data, and every query without the key visits every partition.
- **Elastic clusters as the first fix**: they make operations and query design harder. Pool, index, partition and replicate first.

For example, a service always searches the same three fields of a JSONB document with 20 fields. Three small indexes answer that. A GIN index on the whole document also stores the other 17, and every insert pays for it.

> **Mini-challenge:** pick the tool.
> - (a) 300 Azure Functions instances writing to one server.
> - (b) "Merchant name contains 'bloom'" on 90,000 merchants.
> - (c) Deleting sessions older than 30 days from a 500-million-row table every night.
> - (d) Finding single rows by `session_id` in `events.page_views`.
>
> <details><summary>Answer</summary>
>
> - (a) PgBouncer on 6432 in transaction mode, with small client pools.
> - (b) A GIN trigram index (`gin_trgm_ops`).
> - (c) Range partitions by day or week, dropped whole.
> - (d) A B-tree on `session_id` in each partition, not BRIN, because session IDs are spread through every page group.
>
> </details>

### Hard boundaries and costs

| Limit | Rule or number | What it means |
|---|---|---|
| Built-in PgBouncer | Port 6432, transaction mode by default, General Purpose and Memory Optimized tiers | Not on Burstable. Session features break in transaction mode |
| Server connections | `max_connections` set by the server size on flexible server | All pools together must be well below it, with room for admin and replication |
| Prepared statements | Need pooler support (PgBouncer 1.21 and later with `max_prepared_statements`) | Without it, "prepared statement does not exist" errors under load |
| GIN and `->>` | GIN cannot serve `->>` equality | Write it as `@>` or add an expression index |
| BRIN | Needs the column order to match the order on disk | Useless on columns that do not follow insert order |
| Unique constraints on partitioned tables | Must include the partition key | Other columns alone cannot be unique across all partitions |
| `CREATE TABLE ... PARTITION OF` | Takes a strong lock on the parent | Create the table separately and `ATTACH` it, which needs a weaker lock |
| Per-table autovacuum settings | Set on each partition, not on the partitioned parent (check the current docs for your version) | A new partition does not get them automatically. Set them in the job that creates it |
| Index on a partitioned parent | Cannot be built `CONCURRENTLY` in one step | Build it on each partition concurrently, then attach to an `ON ONLY` parent index |
| Read replicas | Asynchronous (slightly behind) | To read your own writes you need routing or, from PostgreSQL 19, `WAIT FOR LSN` |

## Cross-engine comparison

"Full" means something else in every engine. In the table, read the row "What runs out first" before the others.

**In plain English:** each engine reaches a different limit first, and each offers different kinds of index and ways to scale out. Knowing which limit comes next is most of capacity planning (planning how much you will need).

**The everyday comparison:** three event halls on a sold-out night. SQL Server runs out of staff (worker threads). PostgreSQL runs out of chairs (connection places). Cosmos DB runs out of tickets at one particular door (RU/s, request units per second, on one busy partition).

| | Azure SQL Database / SQL Server | PostgreSQL (flexible server) | Azure Cosmos DB for NoSQL |
|---|---|---|---|
| Connection model | Threads. ADO.NET pooling on the client side. Session and worker limits for each service tier | One process per connection. Built-in PgBouncer on the server side, on 6432 | No server connections to manage. One SDK client per app, in direct or gateway mode |
| What runs out first | Worker threads (`max worker threads` error 10928 and similar limits) | Connection slots (`53300`), then memory and CPU competition | RU/s per partition (429s) |
| Default index | Clustered B+ tree, plus non-clustered B+ trees | Heap (plain table) plus B-tree secondary indexes | Every property is indexed automatically (range index) unless you exclude it |
| Document and JSON search | JSON functions and computed-column indexes. The native `json` type is GA. The JSON index status in SQL Server 2025 is not confirmed | GIN on JSONB, expression indexes | Built in: every path is indexed, composite indexes for sorting |
| Full-text | Full-text catalogues and `CONTAINS` | `tsvector` with GIN, `pg_trgm` | Full-text (BM25) and hybrid search |
| Block-range index | No direct equivalent. Columnstore segment elimination is the closest idea | BRIN | Does not apply |
| Filtered or partial index | Filtered index | Partial index | Include and exclude paths in the index policy |
| Partitioning | Partition functions and schemes, sliding window with `SWITCH` | Declarative range, list and hash, `ATTACH` and `DETACH` | Automatic by partition key. Physical partitions are split for you |
| Scale-out | Hyperscale named replicas for reads. Sharding in your application | Read replicas. Elastic clusters (Citus) | Built in, by partition key |

How to read it:

- **Each engine runs out of something different.** SQL Server and Azure SQL run out of worker threads and log throughput (how fast the log can be written). PostgreSQL runs out of connection places first. Cosmos DB runs out of RU/s on a busy partition ([Chapter 7](#db-cosmos-partitioning)). A good architect knows which limit comes next for each engine in use.
- **PostgreSQL's many index types are its great strength.** SQL Server is stronger at analytics on one engine, thanks to columnstore. PostgreSQL's GIN, GiST and BRIN answer document, range and time-series questions. SQL Server handles these with workarounds. **Rahul** has a favourite comparison. A BRIN index on a month of 170 million rows is much smaller than a megabyte. The same B-tree, in either engine, is gigabytes. It only works because the data arrives in order.
- **Partitioning means the same thing everywhere, with different tools.** SQL Server's sliding window uses `ALTER TABLE ... SWITCH` to move a partition out just by changing records. PostgreSQL uses `DETACH` and `DROP`. Cosmos DB partitions everything for you, by a key you cannot easily change. That is why [Chapter 7](#db-cosmos-partitioning) is about choosing it well.
- **Cosmos DB has no pooling problem**, but it needs the same care in another form. Create the client once per application (a singleton, only one copy), never per request.

> **Mini-challenge:** a team that is used to "open a connection per request" creates a new `CosmosClient` for each request in the cart service. What happens at campaign scale?
>
> <details><summary>Answer</summary>
>
> Each client builds its own connections and metadata caches. So every request pays for a slow first start. Network sockets pile up until the host runs short of ports. Delays grow long before any RU limit is reached. It is month 5's flood of connections in another engine. Create one client per application and reuse it.
>
> </details>

## Scripts and Azure tuning

Is your server full at this moment? Then start with script 3. It shows who holds the connections.

> [!TIP]
> Keep schema migrations on the direct port 5432, not through the pooler.

### 1. Turn on the built-in PgBouncer

```bash
RG=rg-shopscale-data
SRV=psql-shopscale-ledger

# Parameter names are shape only — check the current docs for the full list and allowed values.
az postgres flexible-server parameter set -g $RG -s $SRV --name pgbouncer.enabled           --value true
az postgres flexible-server parameter set -g $RG -s $SRV --name pgbouncer.pool_mode         --value transaction
az postgres flexible-server parameter set -g $RG -s $SRV --name pgbouncer.default_pool_size --value 40
az postgres flexible-server parameter set -g $RG -s $SRV --name pgbouncer.max_client_conn   --value 5000
az postgres flexible-server parameter set -g $RG -s $SRV --name pgbouncer.min_pool_size     --value 10
az postgres flexible-server parameter set -g $RG -s $SRV --name pgbouncer.query_wait_timeout --value 10
# If your server's PgBouncer version exposes it, enable prepared statement tracking:
# az postgres flexible-server parameter set -g $RG -s $SRV --name pgbouncer.max_prepared_statements --value 200

# Confirm what the server is running with
az postgres flexible-server parameter list -g $RG -s $SRV \
  --query "[?starts_with(name, 'pgbouncer.')].{name:name, value:value}" -o table
```

### 2. The .NET connection string behind PgBouncer

```csharp
// Ledger API: port 6432, small client pool, no session reset, no auto-prepare.
// Authentication uses a managed identity token, never a password (see the Security track).
var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(ledgerApiClientId));

var builder = new NpgsqlDataSourceBuilder(
    "Host=psql-shopscale-ledger.postgres.database.azure.com;" +
    "Port=6432;Database=payments;Username=id-ledger-api-prod;" +
    "SSL Mode=VerifyFull;" +
    "Maximum Pool Size=15;Minimum Pool Size=2;" +
    "Connection Idle Lifetime=60;" +
    "No Reset On Close=true;" +
    "Max Auto Prepare=0;" +
    "Command Timeout=5;Timeout=5");

builder.UsePeriodicPasswordProvider(
    async (_, ct) =>
    {
        var token = await credential.GetTokenAsync(
            new TokenRequestContext(["https://ossrdbms-aad.database.windows.net/.default"]), ct);
        return token.Token;
    },
    successRefreshInterval: TimeSpan.FromMinutes(50),
    failureRefreshInterval: TimeSpan.FromSeconds(10));

await using var dataSource = builder.Build();   // register as a singleton
```

Before you depend on it, check the current docs that Entra token sign-in works through the built-in PgBouncer for your server version. The identity setup itself is in [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings).

The release pipeline now runs a simple sum to check the pod budget:

- `max pods × Maximum Pool Size` must stay below `pgbouncer.max_client_conn`,
- all `default_pool_size` values added together, plus direct connections, must stay below `max_connections`.

### 3. Who is using the connections?

```sql
SELECT usename, application_name, state, count(*) AS conns,
       max(now() - state_change) AS longest_in_state
FROM   pg_stat_activity
WHERE  backend_type = 'client backend'
GROUP  BY 1, 2, 3
ORDER  BY conns DESC;

SELECT current_setting('max_connections')::int        AS max_connections,
       count(*) FILTER (WHERE backend_type = 'client backend') AS client_backends,
       count(*) FILTER (WHERE state = 'idle')          AS idle,
       count(*) FILTER (WHERE state = 'idle in transaction') AS idle_in_txn
FROM   pg_stat_activity;
```

PgBouncer's own view comes from its admin console. Connect to the special `pgbouncer` database on port 6432 as a user listed in `pgbouncer.stats_users` (the general shape only — check the current docs):

```sql
SHOW POOLS;   -- cl_active, cl_waiting, sv_active, sv_idle, maxwait per pool
SHOW STATS;   -- transactions, queries and wait time per database
```

### 4. The indexes from month 5

```sql
-- GIN for ad hoc containment searches on metadata
CREATE INDEX CONCURRENTLY ix_entries_metadata_gin
  ON ledger.entries USING gin (metadata jsonb_path_ops);

-- Expression B-tree for the dominant filter, in the order the query sorts
CREATE INDEX CONCURRENTLY ix_entries_acquirer_created
  ON ledger.entries ((metadata->>'acquirer'), created_at DESC);

-- Trigram search on merchant names
CREATE EXTENSION IF NOT EXISTS pg_trgm;   -- allow-list it in azure.extensions first
CREATE INDEX CONCURRENTLY ix_merchants_name_trgm
  ON ledger.merchants USING gin (display_name gin_trgm_ops);

-- Statistics for the new expression, and a check that nothing failed half-built
ANALYZE ledger.entries;
SELECT indexrelid::regclass, indisvalid
FROM   pg_index
WHERE  indrelid = 'ledger.entries'::regclass AND NOT indisvalid;

-- The rewritten search: containment for the flags, expression for the acquirer
SELECT entry_id, merchant_id, amount, created_at
FROM   ledger.entries
WHERE  metadata->>'acquirer' = 'acq-eu-2'
AND    metadata @> '{"risk": {"flags": ["3ds_challenge"]}}'
AND    created_at >= now() - interval '30 days'
ORDER  BY created_at DESC
LIMIT  50;
```

Which indexes are worth keeping? After a month, check how often each is used and remove the ones nobody reads:

```sql
SELECT s.indexrelid::regclass AS index_name,
       pg_size_pretty(pg_relation_size(s.indexrelid)) AS size,
       s.idx_scan, s.last_idx_scan            -- last_idx_scan is PostgreSQL 16 and later
FROM   pg_stat_user_indexes s
JOIN   pg_index i ON i.indexrelid = s.indexrelid
WHERE  NOT i.indisunique
ORDER  BY s.idx_scan, pg_relation_size(s.indexrelid) DESC
LIMIT  20;
```

### 5. Partition maintenance in PL/pgSQL

```sql
CREATE OR REPLACE PROCEDURE events.maintain_page_view_partitions(
  months_ahead  int DEFAULT 2,
  keep_months   int DEFAULT 13)
LANGUAGE plpgsql AS $$
DECLARE
  m        date;
  part     text;
  old_part record;
  cutoff   date := date_trunc('month', now() - make_interval(months => keep_months))::date;
BEGIN
  -- 1. Create upcoming partitions as plain tables, then ATTACH (weaker lock than PARTITION OF)
  FOR i IN 0..months_ahead LOOP
    m    := (date_trunc('month', now()) + make_interval(months => i))::date;
    part := format('page_views_%s', to_char(m, 'YYYY_MM'));
    IF to_regclass('events.' || part) IS NULL THEN
      EXECUTE format('CREATE TABLE events.%I (LIKE events.page_views INCLUDING DEFAULTS INCLUDING CONSTRAINTS)', part);
      EXECUTE format('ALTER TABLE events.%I ADD CONSTRAINT %I CHECK (viewed_at >= %L AND viewed_at < %L)',
                     part, part || '_range', m, (m + interval '1 month')::date);
      EXECUTE format('CREATE INDEX ON events.%I USING brin (viewed_at) WITH (pages_per_range = 64, autosummarize = on)', part);
      EXECUTE format('ALTER TABLE events.%I SET (autovacuum_vacuum_insert_scale_factor = 0.005, autovacuum_freeze_min_age = 1000000)', part);
      EXECUTE format('ALTER TABLE events.page_views ATTACH PARTITION events.%I FOR VALUES FROM (%L) TO (%L)',
                     part, m, (m + interval '1 month')::date);
      RAISE NOTICE 'created and attached %', part;
    END IF;
  END LOOP;

  -- 2. Detach and drop partitions past retention (export first if the data lake needs them)
  FOR old_part IN
    SELECT c.relname
    FROM   pg_inherits i
    JOIN   pg_class c ON c.oid = i.inhrelid
    WHERE  i.inhparent = 'events.page_views'::regclass
    AND    c.relname ~ '^page_views_\d{4}_\d{2}$'
    AND    to_date(substr(c.relname, 12), 'YYYY_MM') < cutoff
  LOOP
    EXECUTE format('ALTER TABLE events.page_views DETACH PARTITION events.%I', old_part.relname);
    EXECUTE format('DROP TABLE events.%I', old_part.relname);
    RAISE NOTICE 'dropped %', old_part.relname;
  END LOOP;
END;
$$;

CALL events.maintain_page_view_partitions();
```

The procedure uses a plain `DETACH`, because `DETACH ... CONCURRENTLY` cannot run inside a procedure's transaction block. For the very largest partitions, run the concurrent form from a script instead.

Run the procedure every day with the `pg_cron` extension. Add it to the allowed list. Check the docs for which database it must run in on flexible server. Alert if next month's partition does not exist by the 20th.

The `pg_partman` extension does the same job with more options, if it is on your server's list of supported extensions.

### 6. Read replica and monitoring

```bash
# Create a read replica for dashboards and reporting
az postgres flexible-server replica create -g $RG \
  --replica-name psql-shopscale-ledger-r1 --source-server $SRV

# Replica lag, connection and PgBouncer metrics are in Azure Monitor (metric names are shape only)
az monitor metrics list --resource $(az postgres flexible-server show -g $RG -n psql-shopscale-ledger-r1 --query id -o tsv) \
  --metric "physical_replication_delay_in_seconds" --interval PT1M -o table
```

```kusto
// Connection pressure on the primary: failed connections and active connections per 5 minutes.
// Metric names are shape only — check the current list for flexible server.
AzureMetrics
| where ResourceProvider == "MICROSOFT.DBFORPOSTGRESQL"
| where MetricName in ("active_connections", "connections_failed", "client_connections_waiting")
| summarize value = max(Maximum) by MetricName, bin(TimeGenerated, 5m)
| render timechart
```

```kusto
// The 53300 error from the server log
AzureDiagnostics
| where ResourceProvider == "MICROSOFT.DBFORPOSTGRESQL" and Category == "PostgreSQLLogs"
| where Message has "too many clients already" or Message has "remaining connection slots are reserved"
| summarize errors = count() by bin(TimeGenerated, 1m)
| render timechart
```

Alerting on these, and turning them into SLOs (service targets), is covered in the [Observability and SRE track](#sre-story).

### Production checklist

"Can we book the next advert?" asks marketing.

"When the second point is done," says Kiran. "Then the pipeline does the multiplication before the evening, not during it."

- **Every service connects through PgBouncer on 6432**, except migrations, admin, `LISTEN` consumers and replication, which use 5432.
- **Client pools are small** (10–20 per pod), and the pipeline checks the autoscaler's maximum replicas × pool size against `max_client_conn`.
- **Server pools are sized with Little's law** and add up to well below `max_connections`.
- **No session state with transaction pooling:** use `SET LOCAL` or `ALTER ROLE ... SET`, transaction-level advisory locks, and no SQL `PREPARE`.
- **Npgsql behind PgBouncer:** `No Reset On Close=true`, and auto-prepare off unless the pooler keeps track of prepared statements.
- **Every new query is tested against data the size of production** with `EXPLAIN (ANALYZE, BUFFERS)` before release.
- **JSONB queries use `@>`** for GIN, or have expression indexes for busy fields.
- **Indexes are built `CONCURRENTLY`** and checked for `indisvalid`.
- **Unused indexes are removed** after a month of `idx_scan = 0`.
- **Time-series tables are range-partitioned**, with BRIN on the time column, partitions created in advance, and old data removed with `DETACH` and `DROP`.
- **No default partition** on tables partitioned by time. Alert on a missing next partition instead.
- **Reports run on a replica** with a `hot_standby_feedback` setting chosen on purpose.
- **Elastic clusters are tested first** with the top queries before any data moves.

## War stories

Three careful teams, three surprises. In each story, look for the moment when they could still have seen it.

> **War story:** *The prepared statements that worked in staging.* A team moved to transaction pooling and turned on their driver's automatic statement preparation for speed. Staging (the test system) had little traffic, so every client happened to land on the same backend each time, and everything passed. In production, under load, clients moved between backends, and about 2% of queries failed with "prepared statement does not exist". **Lesson:** transaction pooling bugs appear only when many things run at once. Test pooling changes with a load test, not a quick basic test. Turn on preparation only when the pooler keeps track of it.

> **War story:** *The default partition that cost a weekend.* A team kept a default partition "just in case" on a table partitioned by month. The job that created next month's partition failed without any error message in December. So all of January's rows went into the default. When someone finally created the January partition, `ATTACH` had to scan the default, found matching rows, and failed. Fixing it meant moving 300 million rows by hand in a weekend change window. **Lesson:** create partitions months in advance, alert when the next one is missing, and do not hide routing mistakes in a default partition.

> **War story:** *The bigger server that made it worse.* After a "too many clients" outage, a team made their PostgreSQL server two sizes bigger, which raised `max_connections`. The next busy peak opened 2,500 connections instead of 1,000. Work done was lower than before, because thousands of processes were now competing for the same CPUs and locks. **Lesson:** running out of connections is a pooling problem, not a size problem. Pool first. Then size the server for the work, not for the connections.

## Interview corner

Say your answer aloud first, and put a number into it. "It was slow" is a feeling. "It read 7.86 million pages" is an answer.

Full model answers with follow-ups are in [Interview bank · Tier 2](#db-interview-tier2) (indexes, EXPLAIN and pooling) and [Interview bank · Tier 3](#db-interview-tier3) (partitioning billions of rows and scale-out).

**Q1. Your pods autoscale and PostgreSQL starts returning "too many clients". What do you do?**

Short term: limit the client pool sizes and the autoscaler's maximum, and find what is making connections slow, because slow queries make pools grow. Then put a server-side pooler in front. On flexible server that is the built-in PgBouncer on port 6432 in transaction mode.

Size the server pools with Little's law (transactions per second × average transaction time, plus spare room). Then the server runs a few dozen busy connections instead of a thousand idle ones. Raising `max_connections` or making the server bigger usually makes it worse, because less work gets done when too many processes compete.

**Q2. What breaks under PgBouncer transaction pooling?**

Anything that depends on session state, because transactions in a row can run on different server backends:

- session `SET`s,
- SQL-level prepared statements, and driver prepared statements unless the pooler keeps track of them,
- temp tables used across transactions,
- session advisory locks,
- `LISTEN`,
- `WITH HOLD` cursors.

Fixes: `SET LOCAL` or role-level settings, transaction-level advisory locks, pooler support for protocol-level prepared statements (PgBouncer 1.21 and later), and a direct 5432 connection for migrations and listeners.

**Q3. A JSONB search does a sequential scan even though there's a GIN index on the column. Why?**

Most often the query uses `->>` with `=`. That takes out text and asks a B-tree question that GIN cannot answer. GIN on JSONB answers containment (`@>`), key existence (`?`, with `jsonb_ops` only) and JSON path operators.

Change it to `@>`, or add an expression B-tree on `(metadata->>'acquirer')` if that field is searched most. Then confirm with `EXPLAIN (ANALYZE, BUFFERS)`: check that "Rows Removed by Filter" and the total buffers go down.

**Q4. How would you handle a 2-billion-row events table that's queried by recent time and deleted after 13 months?**

1. Range-partition it by month on the event time. Put a BRIN index on the time column in each partition, because data is only added and is stored in order.
2. Queries about recent time then prune to one or two partitions.
3. Removing old data becomes `DETACH PARTITION CONCURRENTLY` and `DROP TABLE`, instead of a huge `DELETE` that bloats everything.
4. To move it while live, attach the existing table as one old partition, using a validated check constraint so no scan is needed. Send new rows to monthly partitions and let the old partition expire.
5. Reads go to a replica. If writes grow beyond one node, think about elastic clusters, distributed by a column the main queries filter on.

**Q5. When would you choose BRIN over B-tree?**

Use it when the table is very large and the column follows the order rows were inserted. Check that `pg_stats.correlation` is close to 1. Queries should also ask for ranges, such as time windows on an events table that only gets new rows.

BRIN is tiny and almost free to maintain. But it is lossy (not exact), so every match is checked again, and it is useless on columns whose values are spread all over the table. For single-row lookups or random columns, use B-tree.

## Check your understanding

**1. On campaign night 854 of 1,000 connections were idle. Why did the server still refuse connection 1,001?**

<details><summary>Answer</summary>

Because an idle connection is still a process that holds a place. Without a server-side pooler, the places follow how many connections the pods opened, not how much work is running.

</details>

**2. Using Little's law, how many server connections does the ledger API need at 2,400 transactions a second and 8 ms each?**

<details><summary>Answer</summary>

L = 2,400 × 0.008 ≈ 19 running at once on average. A pool of about 40 gives spare room for bursts.

</details>

**3. What happens if a service on port 6432 runs `SET statement_timeout = '2s'` outside a transaction?**

<details><summary>Answer</summary>

The setting applies to whichever backend ran it. The service's next transaction may run somewhere else without it. Another client that later gets that backend receives it too. Use `SET LOCAL` inside a transaction, or `ALTER ROLE ... SET`.

</details>

**4. Why couldn't the GIN index serve `metadata->>'acquirer' = 'acq-eu-2'`?**

<details><summary>Answer</summary>

`->>` takes out text, and checking that text is equal is a B-tree question. GIN on JSONB answers containment, key existence and JSON path operators on the column itself. Use `@>` or an expression B-tree.

</details>

**5. Which would you choose for "last hour" queries on a 2-billion-row, append-only events table: a B-tree or BRIN on `viewed_at`?**

<details><summary>Answer</summary>

BRIN, inside monthly partitions. The rows arrive in time order, so each group of pages covers a small slice of time. The index is tiny and almost free to maintain. First check that `pg_stats.correlation` is close to 1.

</details>

**6. Why is a default partition a trap on a time-partitioned table?**

<details><summary>Answer</summary>

It hides routing mistakes: rows for a missing month go there without any warning. Attaching that month later must scan the default, and it fails if it finds matching rows. Also, `DETACH ... CONCURRENTLY` is not allowed while a default partition exists. Create partitions in advance and alert when the next one is missing.

</details>

## Key takeaways

1. **Pool on the server, not only in the client.** Use the built-in PgBouncer on port 6432 in transaction mode, and size pools with Little's law.
2. **Transaction pooling has rules.** No session state. Use `SET LOCAL` and transaction-level locks, be careful with prepared statements, and keep migrations on 5432.
3. **Match the index type to the question.**
   - B-tree for single values (with PostgreSQL 18 skip scan when the first column has few values),
   - GIN for JSONB and text,
   - GiST for ranges and no-overlap rules,
   - BRIN for time series stored in order,
   - partial and expression indexes for part of the rows and calculated values.
4. **GIN cannot answer `->>` equality.** Use `@>` or an expression index.
5. **Read plans from the inside out and count buffers.** `EXPLAIN (ANALYZE, BUFFERS)` shows the truth. Per-loop numbers are averages. Estimates far from actual numbers are the cause of bad plans.
6. **Partition by what you query and what you delete.** Pruning keeps queries small, and `DROP` replaces `DELETE`.
7. **Replicas for reads, elastic clusters last.** Each adds delay, conflicts or query design limits that you must plan for.

## Next steps

- [Chapter 7 · Thinking in NoSQL: Cosmos DB partitioning and RU economics](#db-cosmos-partitioning)
- [Chapter 5 · PostgreSQL architecture, MVCC and vacuuming](#db-postgres-mvcc)
- [Interview bank · Tier 3, billion-row scale, deadlock forensics and zero-downtime migrations](#db-interview-tier3)

## Sources

- PostgreSQL documentation: [Index types](https://www.postgresql.org/docs/current/indexes-types.html), [Multicolumn indexes](https://www.postgresql.org/docs/current/indexes-multicolumn.html), [Partial indexes](https://www.postgresql.org/docs/current/indexes-partial.html) and [Indexes on expressions](https://www.postgresql.org/docs/current/indexes-expressional.html)
- PostgreSQL documentation: [GIN indexes](https://www.postgresql.org/docs/current/gin.html), [JSONB indexing](https://www.postgresql.org/docs/current/datatype-json.html#JSON-INDEXING), [GiST indexes](https://www.postgresql.org/docs/current/gist.html), [BRIN indexes](https://www.postgresql.org/docs/current/brin.html) and [pg_trgm](https://www.postgresql.org/docs/current/pgtrgm.html)
- PostgreSQL documentation: [Using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html) and [EXPLAIN](https://www.postgresql.org/docs/current/sql-explain.html)
- PostgreSQL documentation: [Table partitioning](https://www.postgresql.org/docs/current/ddl-partitioning.html) and [ALTER TABLE: ATTACH and DETACH PARTITION](https://www.postgresql.org/docs/current/sql-altertable.html)
- PostgreSQL documentation: [Hot standby](https://www.postgresql.org/docs/current/hot-standby.html) and [Connections and authentication](https://www.postgresql.org/docs/current/runtime-config-connection.html)
- PostgreSQL: [PostgreSQL 18 released](https://www.postgresql.org/about/news/postgresql-18-released-3142/) (skip scan, AIO, uuidv7) and [PostgreSQL 19 released](https://www.postgresql.org/about/news/postgresql-19-released-3449/) (WAIT FOR LSN, REPACK)
- PostgreSQL wiki: [Number of database connections](https://wiki.postgresql.org/wiki/Number_Of_Database_Connections)
- PgBouncer: [Configuration](https://www.pgbouncer.org/config.html) and [Features: SQL feature map for pooling modes](https://www.pgbouncer.org/features.html)
- Microsoft Learn: [PgBouncer in Azure Database for PostgreSQL](https://learn.microsoft.com/azure/postgresql/connectivity/concepts-pgbouncer)
- Microsoft Learn: [Supported versions of PostgreSQL in Azure Database for PostgreSQL flexible server](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-supported-versions) and [Elastic clusters](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-elastic-clusters)
- Microsoft Learn: [Read replicas in Azure Database for PostgreSQL flexible server](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-read-replicas) and [Monitoring and metrics](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-monitoring)
- Npgsql documentation: [Connection string parameters](https://www.npgsql.org/doc/connection-string-parameters.html) and [Compatibility notes on PgBouncer](https://www.npgsql.org/doc/compatibility.html)
- Citus documentation: [Choosing the distribution column](https://docs.citusdata.com/en/stable/sharding/data_modeling.html)
- Markus Winand, *SQL Performance Explained* and the "Use The Index, Luke" site, on index column order, partial indexes and reading plans
- Alex Petrov, *Database Internals* (O'Reilly, 2019), and Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017), chapter 6 on partitioning
- Microsoft Learn: [Azure Database for PostgreSQL version policy](https://learn.microsoft.com/azure/postgresql/configure-maintain/concepts-version-policy) and PostgreSQL: [Versioning policy](https://www.postgresql.org/support/versioning/)
- Microsoft Learn: [Extended support in Azure Database for PostgreSQL](https://learn.microsoft.com/azure/postgresql/configure-maintain/extended-support)
