---
title: Chapter 6 · PostgreSQL index types, partitioning and connection pooling
track: Databases in Depth
date: 2026-12-02
summary: Why autoscaled pods took ShopScale's PostgreSQL server down with "too many clients", how the built-in PgBouncer on Azure Database for PostgreSQL flexible server fixes it and where transaction pooling bites, how to pick between B-tree (with the PostgreSQL 18 skip scan), GIN, GiST, BRIN, partial and expression indexes, how to read EXPLAIN (ANALYZE, BUFFERS) line by line, and how to partition a 2-billion-row events table with pruning, then scale out with read replicas and elastic clusters.
---

## In short

In [Chapter 5](#db-postgres-mvcc) you learned that every PostgreSQL connection is a whole operating-system process. This chapter is about what happens when the rest of your platform forgets that, and about the two other walls a growing PostgreSQL database hits: queries that the default index type can't help, and tables too big to manage as one piece.

1. **Connections are a budget, not a free resource.** Autoscaled application pods, each with its own client-side pool, can open far more connections than the server allows. The server answers `FATAL: sorry, too many clients already`. The fix is a **server-side pooler**. Azure Database for PostgreSQL flexible server has **PgBouncer built in**, on **port 6432**, using **transaction pooling** by default (General Purpose and Memory Optimized tiers). Transaction pooling breaks anything that relies on session state, so you must know the pitfalls.
2. **B-tree isn't the only index.** PostgreSQL has **GIN** for JSONB documents, arrays and full-text search, **GiST** for ranges, geometry and exclusion constraints, **BRIN** for huge naturally ordered tables such as time series, and **partial** and **expression** indexes for when you only care about some rows or a computed value. PostgreSQL 18 added **skip scan** to B-tree, so a multicolumn index can help even when the query doesn't filter on its first column.
3. **`EXPLAIN (ANALYZE, BUFFERS)` is how you prove it.** Read it inside out, compare estimated rows with actual rows, and count buffers, not milliseconds. From PostgreSQL 18, `EXPLAIN ANALYZE` includes buffer counts by default.
4. **Partition what you age out.** Declarative partitioning by time turns retention from a billion-row `DELETE` into a `DROP TABLE` that takes milliseconds, and **partition pruning** means queries only touch the partitions they need.
5. **Scale reads, then scale out.** Read replicas take reporting and read traffic off the primary. When one server can't hold the write load, **elastic clusters** (managed Citus on flexible server) shard tables across nodes. That's a big step with real trade-offs, so it comes last.

> 🔗 **Deep dive:** the System Design track covers replication and sharding in general terms, including [Azure Database for PostgreSQL](#sd-replication-sharding/h-azure-database-for-postgresql) and [choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key). The Services track explains why compute autoscaling must have limits that protect the database in [Autoscale every compute tier with limits that protect the database](#services-scale/h-1-autoscale-every-compute-tier-with-limits-that-protect-the-database). This chapter is the PostgreSQL engine view of the same problems.

## The production database crisis

### Month 5, Thursday 19:02: the campaign starts

19:01 on a Thursday in month 5. In the office kitchen someone has propped a laptop against the kettle so the whole floor can watch ShopScale's first national TV advert. **Rukmini Oak** isn't watching the advert. She's watching the database connection graph on her second screen, because somebody should. Sixty seconds to air.

Month 5 opens with ShopScale's first national TV campaign. Marketing has warned everyone. The platform team has pre-scaled: the ledger API and the events ingest service, both running on Azure Kubernetes Service, have their Horizontal Pod Autoscalers raised so they can go from 12 pods to 60 each. (How the autoscaler decides is in the Kubernetes and AKS track, [Autoscaling](#k8s-autoscaling).)

The database server is the same one from month 4: an Azure Database for PostgreSQL flexible server, PostgreSQL 18, General Purpose, 16 vCores. Its `max_connections` is **1,000** in this example (the default and maximum depend on the compute size; check the current docs for yours). Nobody changed it, because nobody thought the database would be the problem. **Kamala Sundaram** had spent month 4 making the ledger lean again. The server was idling at 25% CPU.

At 19:02 the advert airs. Page views jump tenfold in ninety seconds.

### 19:06: "sorry, too many clients already"

**Rukmini Oak** is paged at 19:06. The ledger API's error rate is 30% and climbing. The application logs are full of one line:

```text
Npgsql.PostgresException (0x80004005):
  53300: sorry, too many clients already
```

The arithmetic had been waiting for this evening since the day the services were written. Every pod uses Npgsql, the .NET driver for PostgreSQL, with its default client-side pool: up to **100 connections per pod**. Two services, up to 60 pods each, is a potential **12,000 connections** against a server that accepts 1,000.

On a calm day that never mattered, because each pod only opened the handful of connections it actually used at once. But during the campaign two things happened together:

- **Load rose,** so each pod needed more concurrent connections.
- **Queries slowed,** so each connection was held longer, so each pod opened even more. One slow query type turned out to be the trigger, as you'll see in a moment.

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

*A feedback loop: slow queries make pools grow, more processes make queries slower, failed connections make pods restart, and restarted pods all reconnect at once.*

When Rukmini looks at `pg_stat_activity`, almost all of the thousand slots are taken, and most of them are doing nothing:

```mermaid
pie title The 1000 connection slots at 19.10
  "Idle, parked in a pod's client pool" : 702
  "Active, running a query" : 146
  "Idle in transaction" : 89
  "Monitoring, admin and replication" : 45
  "Reserved for Azure and superuser" : 18
```

*Only 146 connections were doing work. The other 854 were holding a process each, waiting for a pod that wasn't using them.*

### 19:20: the query that was holding everything

Of the 146 active connections, 91 are running the same statement. It's a new feature, shipped the week before by the risk team: an internal search that lets fraud analysts find ledger entries by attributes stored in the `metadata` JSONB column, such as which acquiring bank processed the payment and which risk checks it triggered.

```sql
SELECT entry_id, merchant_id, amount, created_at
FROM   ledger.entries
WHERE  metadata->>'acquirer' = 'acq-eu-2'
AND    metadata->'risk'->'flags' ? '3ds_challenge'
AND    created_at >= now() - interval '30 days'
ORDER  BY created_at DESC
LIMIT  50;
```

During the campaign, the fraud team is watching for card-testing attacks and refreshing the search every few seconds. Each run is a **parallel sequential scan** of the whole 60 GB ledger, because no index can answer `metadata->>'acquirer' = ...`. Each run takes 40 to 50 seconds and uses four processes. The developer who wrote it had tested it on a staging copy with 200,000 rows, where it took 30 milliseconds. Nothing in the pipeline compared that with production's 310 million.

### 19:45: the events table nobody can query

At 19:45, marketing asks for "page views per minute for the advert's landing pages, live". The query against `events.page_views` never comes back. The table has **2 billion rows** and 410 GB. It has a B-tree index on `viewed_at` that is 61 GB on its own, and its pages are so scattered by the nightly retention job, a `DELETE` of rows older than 13 months, that a "last hour" range scan reads pages from all over the disk. The `DELETE` itself takes four hours every night and produces 5 million dead tuples for vacuum to chase.

### 20:30: stabilised, and the review

By 20:30 Rukmini and Kamala have stabilised it with three emergency moves:

1. **Turn off the JSONB search** with its feature flag, to free 91 connections and most of the CPU.
2. **Cap the pods' pools** by changing `Max Pool Size` to 15 in the ledger API's connection string and rolling the deployment.
3. **Turn on the built-in PgBouncer**, a server parameter change on flexible server, and point the events ingest service at port 6432.

The next morning, **Prakash Bhandari** asks the question every CTO asks after an outage like this: "Do we need a bigger database?" The answer you give in the review is no. The server had spare CPU until the connection storm and the seq scans started. The review finds four design gaps, and none of them is the server's size:

- **No server-side pooling.** Every pod's pool connected straight to the server, so the number of server processes grew with the number of pods, not with the amount of work.
- **No limit tying autoscaling to the database.** The autoscaler's maximum was set by marketing's traffic forecast, not by how many connections the database could serve.
- **The wrong index type for JSONB.** B-tree indexes on scalar columns can't answer containment or key-existence questions on a document.
- **One 2-billion-row table for time-ordered data** that's mostly queried by recent time and deleted by old time. That's the textbook case for **partitioning** and **BRIN**.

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

*The database never ran out of CPU or storage. It ran out of connection slots, and then of patience with a query it had no index for.*

## Storage engine and core mechanics

### Why connections must be pooled on the server

**In plain English:** every PostgreSQL connection costs a whole process, whether it's working or not. A server-side pooler lets thousands of clients share a few dozen real connections, so the server only pays for work in progress.

[Chapter 5](#db-postgres-mvcc) showed the process-per-connection model. Here is what it costs at scale:

- **Memory.** Every backend has its own memory for catalogue caches, plan caches and query execution. A few megabytes of fixed overhead per idle process becomes gigabytes across a thousand.
- **CPU and contention.** Every new snapshot has to account for every connection, the operating system has to schedule every process, and lock and buffer contention grows with the number of processes trying to run at once. Throughput rises with active connections up to roughly a small multiple of the CPU count, then flattens, then **falls**.
- **Connection setup.** A fresh connection means a process fork, a TLS handshake and authentication. With Entra authentication (see [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings)) there's a token to validate too. That's milliseconds per connection, fine once, terrible thousands of times a minute during a restart storm.

A client-side pool, like Npgsql's, reuses connections **within one process**. It can't share connections **between** pods. Sixty pods with sixty pools means sixty separate sets of server processes. A **server-side pooler** sits between all the pods and the database, accepts thousands of cheap client connections, and multiplexes them onto a few dozen real server connections.

**The everyday analogy:** a taxi rank. Without a pooler, every passenger (client connection) gets their own taxi (server process), which then sits outside their house all day in case they want to go somewhere. With a pooler, there's a rank of forty taxis; a passenger takes the next free one for a single trip and hands it back when they arrive. Where the analogy breaks: a taxi is handed back when the passenger gets out. A pooled connection is handed back only when the *transaction* ends, so a client that opens a transaction and goes quiet keeps its taxi idling at the kerb.

#### Little's law: how many server connections you actually need

How many taxis? **Little's law** says that the average number of things in a system equals the arrival rate times the time each one spends there: **L = λ × W**. (The Services track works through it in [Little's law](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn).)

For the ledger API at campaign peak:

- **λ**: about 2,400 transactions a second.
- **W**: about 8 ms per transaction, from `BEGIN` to `COMMIT`, once the JSONB search is fixed.
- **L** = 2,400 × 0.008 = **about 19 transactions in flight at any instant**.

So the ledger API needs about 20 server connections busy on average. Add headroom for bursts and slow moments, and a pool of **40** is generous. That's against 854 idle connections on campaign night. The widely quoted starting point from the PostgreSQL community wiki points the same way: active connections of roughly **(CPU cores × 2) + effective disks**, which for 16 vCores is a few dozen. Beyond that, more connections mean more contention, not more throughput.

> **Aha!** The question isn't "how many clients do I have?" but "how many transactions are running at the same instant?" Pods can number in the hundreds. Concurrent transactions rarely exceed a few dozen on a healthy OLTP database. A pooler is the device that converts the first number into the second.

#### Worked example: Little's law explains the 91

Run the same law backwards on campaign night. The fraud team refreshed the search about twice a second across the team, and each run took about 45 seconds. L = 2 × 45 = **about 90 searches in flight**, which is almost exactly the 91 sessions Rukmini found. Nobody was running "too many" searches. Each search was simply 3,000 times too slow, and Little's law turned slowness straight into connections.

> **Boundary check:** a pooler multiplies clients, not capacity. If every server connection is busy with a 45-second search, the next transaction waits however clever the pooler is. Pooling fixes idle connections; only faster queries fix busy ones.

**Edge cases and exceptions:**

- **Serverless and functions are pods too.** Each function instance keeps its own client pool, and a burst can start hundreds of instances. They need the pooler even more than AKS does.
- **Restart storms.** After a failover every pod reconnects at once. PgBouncer absorbs the client connections cheaply, but its server connections warm up as demand arrives, so expect a short latency bump; `min_pool_size` keeps a few warm.
- **The pooler is a process too.** PgBouncer is single-threaded, so one instance tops out at one core's worth of work. At very high rates it becomes the bottleneck; check the current docs for how the built-in one scales.

> **Mini-challenge:** marketing plans a campaign twice the size. The ledger API's rate doubles to 4,800 transactions a second and each still takes 8 ms. Do you double the pool to 80 and move on?
>
> <details><summary>Answer</summary>
>
> L = 4,800 × 0.008 ≈ 38 transactions in flight, so a pool of 60 to 80 covers it. But 38 busy connections is already at the efficient limit for 16 vCores (a few dozen). Beyond that, more connections mean more contention, so check CPU first. The better levers are a shorter W (fewer round trips per transaction) or more vCores, not just a bigger pool.
>
> </details>

### PgBouncer: pool modes and how transaction pooling works

**In plain English:** PgBouncer pretends to be the database. Clients connect to it, and it lends each one a real server connection only for as long as the chosen mode allows, then takes it back for someone else.

**The everyday analogy:** a restaurant's table policy. Session mode books you a table for the whole evening, even while you step outside. Transaction mode seats you for one course, and your next course may be at a different table. Statement mode seats you for a single bite. Where the analogy breaks: diners notice moving tables. Your application won't, until it relies on something it left on the last one.

**PgBouncer** is a lightweight, single-threaded connection pooler that speaks the PostgreSQL wire protocol. Clients connect to it as if it were the database. It keeps pools of real server connections, one pool per **(database, user)** pair, and lends them out. It has three **pool modes**, which differ in *when* a server connection is handed back:

| Mode | Server connection returned when... | Session features work? | Multiplexing |
|---|---|---|---|
| **Session** | the client disconnects | Yes, all of them | Low: one server connection per connected client |
| **Transaction** | the transaction ends (`COMMIT` or `ROLLBACK`, or after each statement outside a transaction) | Only within one transaction | High: the usual choice |
| **Statement** | each statement ends, and multi-statement transactions are refused | No | Highest, rarely used |

On flexible server, the **built-in PgBouncer** is an optional feature you turn on with the `pgbouncer.enabled` server parameter. It listens on **port 6432** on the same host name, defaults to **transaction** mode, and is available on the **General Purpose and Memory Optimized** tiers (not Burstable). Applications switch by changing the port in their connection string. Port 5432 still goes straight to PostgreSQL, which you keep for migrations, admin sessions and anything that needs session features.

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

*Consecutive transactions from the same client can run on different server processes. Anything you left behind on the last one, such as a SET, a temp table or a prepared statement, isn't there.*

That last point is the whole story of transaction-pooling pitfalls.

#### Worked example: campaign night, replayed through PgBouncer

Illustrative `SHOW POOLS` output for the evening after the fix, at the same peak:

| Pool | Clients connected | Clients waiting | Server connections busy | Server connections idle | Longest wait |
|---|---|---|---|---|---|
| `ledger_api` | 900 | 0 | 22 | 18 | 0 s |
| `events_ingest` | 900 | 0 | 9 | 6 | 0 s |
| `risk_search` | 40 | 12 | 10 | 0 | 3 s |

The 1,800 ledger and events clients cost 55 server processes. The slow search queues inside PgBouncer, where waiting is cheap, instead of inside PostgreSQL, where waiting is a process each.

> **Boundary check:** PgBouncer is a multiplexer, not a load balancer or a query router. It doesn't spread reads across replicas, it doesn't make a long transaction share its connection, and it doesn't make any query faster.

**Edge cases and exceptions:**

- **Autocommit statements are one-statement transactions.** Outside `BEGIN`, each statement can land on a different backend, which is exactly where session `SET`s leak.
- **Idle-in-transaction pins a server connection.** A handler that opens a transaction and then calls a slow HTTP API holds a pooled connection the whole time. Campaign night's 89 idle-in-transaction sessions were this pattern; keep remote calls outside transactions.
- **The waiting error comes from PgBouncer.** A client that waits past `query_wait_timeout` gets an error from the pooler, not from PostgreSQL. Make sure your retry and alerting code recognises it.

### Transaction pooling pitfalls: session state doesn't travel

**In plain English:** under transaction pooling your "session" is a fiction. Each transaction may run on a different server process, and anything you stored on the process rather than in the transaction is left behind for a stranger.

**The everyday analogy:** hot-desking. Each morning you get whichever desk is free. Anything you left in the drawer yesterday is today someone else's surprise. Where the analogy breaks: in an office you'd notice the different desk. Under a pooler the "desk" changes silently between two lines of your code.

Under transaction pooling, a client's **session** spans many server backends. Anything that lives in a backend's session, rather than inside one transaction, either leaks to the next client or vanishes for this one.

| Feature | What goes wrong in transaction mode | What to do instead |
|---|---|---|
| `SET search_path`, `SET statement_timeout` and other session `SET`s | Applies to whichever backend ran it; the next transaction may not see it, and another client might | `SET LOCAL` inside the transaction, or `ALTER ROLE ... SET` so every backend starts with it |
| SQL-level `PREPARE` / `EXECUTE` | The prepared statement exists on one backend only: "prepared statement does not exist" | Protocol-level prepared statements with pooler support (below), or don't prepare |
| Protocol-level prepared statements (drivers' `Prepare()`) | Same problem, unless the pooler tracks them | PgBouncer 1.21 and later can track them when `max_prepared_statements` is set above 0; check your server's PgBouncer version and whether the parameter is exposed |
| Temporary tables | Created on one backend, gone (or still there for someone else) next transaction | Create and drop within one transaction, or use session mode on 5432 |
| Session advisory locks, `pg_advisory_lock()` | Held by a backend another client may now be using; released by nobody | Transaction-level `pg_advisory_xact_lock()` |
| `LISTEN` / `NOTIFY` | The listening backend is handed to someone else | Use a direct 5432 connection for listeners |
| `WITH HOLD` cursors | Survive the transaction on a backend you won't get back | Avoid, or session mode |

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

On the .NET side, Npgsql needs two adjustments behind PgBouncer in transaction mode:

- **`No Reset On Close=true`.** By default, Npgsql resets session state (with `DISCARD ALL`) when a connection goes back to its client-side pool. Behind a transaction pooler there's no session to reset, so it's a wasted round trip.
- **Leave automatic preparation off** (`Max Auto Prepare`, which is 0 by default), and don't call `Prepare()` explicitly, unless you've confirmed the pooler tracks protocol-level prepared statements.

Keep Npgsql's client-side pool too, but small. It saves the TCP and TLS handshake to PgBouncer, which is cheap but not free. ShopScale's rule became `Max Pool Size=15` per pod, with the autoscaler's maximum checked against PgBouncer's `max_client_conn`.

#### Worked example: the `search_path` that wandered

Illustrative. An admin script on port 6432 sets a schema for a quick check, outside any transaction:

| Step | Client | Server backend | What happens |
|---|---|---|---|
| 1 | Admin script | S1 | `SET search_path = staging, public` |
| 2 | Admin script | S1 | Its checks run against `staging`; it disconnects. S1 goes back to the pool, still set |
| 3 | Ledger API | S1 | `INSERT INTO entries ...` with no schema prefix |
| 4 | Ledger API | S1 | The row lands in `staging.entries` if that table exists, or fails if it doesn't |

Nobody wrote a bug in step 3. The state was left behind in step 1, and the pooler handed it on. In transaction mode PgBouncer doesn't run its reset query between clients unless configured to, so the setting survives.

> **Boundary check:** PgBouncer doesn't refuse session-level commands; it forwards them. The safety comes from your conventions (`SET LOCAL`, role settings, schema-qualified names) and from load tests that make clients bounce between backends.

**Edge cases and exceptions:**

- **`SET LOCAL` needs a real transaction.** Outside `BEGIN` it only produces a warning and changes nothing, so a driver in autocommit mode silently loses the setting.
- **Schema-qualify in shared code.** `ledger.entries`, not `entries`, makes a stray `search_path` harmless.
- **Npgsql's reset doesn't reach the server.** `DISCARD ALL` on close resets the backend Npgsql last used, which the pooler may already have handed to someone else. Hence `No Reset On Close=true`, and no session state in the first place.

> **Mini-challenge:** a settlement job on port 6432 runs `SELECT pg_advisory_lock(42)` so only one pod settles at a time, does its work in several transactions, then calls `pg_advisory_unlock(42)`. What goes wrong?
>
> <details><summary>Answer</summary>
>
> The lock is taken on one backend, say S1, and the unlock probably runs on another, where it returns false. The lock stays held on S1, now serving other clients, until that backend ends, and no pod can settle. Use `pg_advisory_xact_lock(42)` inside one transaction, run the job on a direct 5432 connection, or use a lease row with an expiry.
>
> </details>

> **Watch out!** The application team's first instinct after the outage was to switch everything, including the schema migration job, to port 6432. Migrations use session features (advisory locks to stop two migrators running at once, `SET` for lock timeouts) and long DDL. Keep migrations, admin tools, logical replication and `LISTEN` consumers on **5432**, and give them their own small connection budget.

> **Try this yourself:** connect through port 6432, run `SET work_mem = '256MB';` outside a transaction, then run `SHOW work_mem;` several times from the same client while another client is busy. On a busy pooler you may see the value appear and disappear as you land on different backends. Then repeat with `BEGIN; SET LOCAL work_mem = '256MB'; SHOW work_mem; COMMIT;`. (PgBouncer does track a few startup parameters, such as `application_name` and `TimeZone`, so test with something else.)

### Sizing the pool

**In plain English:** pool sizing is three separate decisions: how many clients may connect, how many real connections each pool may use, and how long a client may wait for one.

**The everyday analogy:** a bank branch. The doors admit up to 5,000 customers (`max_client_conn`), 40 tellers serve current accounts (`default_pool_size`), and anyone who has queued for 10 seconds is told to come back later (`query_wait_timeout`). Where the analogy breaks: bank customers who are turned away go home. Clients with retries come straight back, so every timeout can add a second customer to the queue.

PgBouncer's sizing has three numbers that people mix up. On flexible server they're server parameters with a `pgbouncer.` prefix (shape only — check the current docs for the exact list and defaults):

| Parameter | What it limits | ShopScale's value |
|---|---|---|
| `max_client_conn` | Client connections PgBouncer will **accept**, across all pools | 5,000 |
| `default_pool_size` | **Server** connections per (database, user) pair | 40 |
| `min_pool_size` | Server connections kept warm even when idle | 10 |
| `query_wait_timeout` | How long a client may wait for a free server connection before an error | 10 seconds |

The rule that ties them together: **the sum of every pool's size, plus direct connections on 5432, must stay well under `max_connections`.** ShopScale's pools after month 5:

- `ledger_api`: 40, from the Little's law sum plus headroom.
- `events_ingest`: 15. Batched writes (from [Chapter 5](#db-postgres-mvcc)) mean few, short transactions.
- `risk_search`: 10. Deliberately small, so a slow search queues in PgBouncer instead of eating the server.
- Direct on 5432: migrations, admin, monitoring and replication, about 30.

That's under 100 real server processes, against a `max_connections` of 1,000, serving 120 pods.

When every server connection in a pool is busy, new transactions **queue inside PgBouncer**. That's the point: a queue is far cheaper than a process, and it turns overload into latency instead of errors. Watch the queue (`cl_waiting` in PgBouncer's `SHOW POOLS`, or the equivalent Azure metric) and the oldest wait (`maxwait`). A queue that's always non-zero means the pool is too small, or the queries are too slow. The second is more common.

> **Interview tip:** "We doubled the pool and it got slower" is a classic. Past a few connections per core, more concurrent queries just means more contention for CPU, locks and buffers. The right size is the smallest pool that keeps `cl_waiting` near zero at peak.

#### Worked example: the budget, both sides of the pooler

| Check | Arithmetic | Limit | Verdict |
|---|---|---|---|
| Client side | 60 ledger pods × 15 + 60 events pods × 15 = 1,800 | `max_client_conn` 5,000 | Fine |
| Server side | 40 + 15 + 10 + 30 direct = 95 | `max_connections` 1,000 | Fine, with room for admin |
| Risk search before the index fix | 10 connections ÷ 45 s ≈ 0.2 searches a second | Demand about 2 a second | Queues, then errors in PgBouncer; the server stays healthy |
| Risk search after the fix | 10 ÷ 0.014 s ≈ 700 searches a second | Demand about 2 a second | Never waits |

The small `risk_search` pool did its job before anyone fixed the query: it turned a server-wide outage into one team's slow screen.

> **Boundary check:** a bigger pool can't fix slow queries, and past a few connections per core it lowers throughput. The pool also sets no limit on what each connection does: one connection running a parallel query still uses several processes.

**Edge cases and exceptions:**

- **Every (database, user) pair gets its own pool.** Ten roles at a default of 40 is 400 server connections. Count pools, not services.
- **Rolling deploys double the pods.** With a 100% surge, old and new pods overlap, so the client side briefly needs twice the budget. Check the arithmetic at maximum surge, not steady state.
- **The shorter clock wins.** The ledger API gives up after 5 seconds (`Command Timeout=5`), before PgBouncer's 10-second wait. Treat the application's timeout as the real queue limit, and keep the two deliberately ordered.

> **Mini-challenge:** the risk team asks for their pool to go from 10 to 100 "so analysts stop waiting". The search now takes 14 ms. What do you say?
>
> <details><summary>Answer</summary>
>
> No need: at 14 ms, 10 connections serve hundreds of searches a second against a demand of about 2. If analysts are waiting, something else is slow, so look at `maxwait` and the query. And a pool of 100 would let the next unindexed search occupy 100 processes, which is exactly what the small pool protected against on campaign night.
>
> </details>

### Index types: the right tool for the question

**In plain English:** PostgreSQL offers several index shapes because queries ask different kinds of question: "equal to", "contains", "overlaps", "in this time range". Pick the index by the question, not by the column's type.

[Chapter 2](#db-indexing) covers B+ tree indexes in depth on SQL Server, and the ideas (key order, selectivity, covering, the cost on writes) carry over to PostgreSQL's B-tree directly. This section covers what's **different** in PostgreSQL: the index types SQL Server doesn't have, or has in another form.

**The everyday analogy:** think of a library. A **B-tree** is the card catalogue in alphabetical order: perfect for "find this title" or "everything from M to P". A **GIN** index is the index at the back of a book: for every word, the list of pages it appears on. A **GiST** index is a map with regions drawn on it: it finds things that overlap, contain or sit near each other. A **BRIN** index is the label on each shelf: "this shelf holds books from 1990 to 1995". It's tiny and only useful if the books are actually shelved in order. Where the analogy breaks: a library updates its catalogues once per new book. PostgreSQL updates every index on every write, so each new kind of index is paid for by every insert.

#### B-tree, and the PostgreSQL 18 skip scan

The default, and still the right answer for most columns. It supports `=`, `<`, `<=`, `>`, `>=`, `BETWEEN`, `IN`, `IS NULL`, and prefix `LIKE 'abc%'` (with the `C` collation or a `text_pattern_ops` operator class). PostgreSQL B-trees have had `INCLUDE` columns for covering indexes since version 11 and **deduplication** of repeated keys since version 13, which makes indexes on low-cardinality columns much smaller.

The classic rule for a multicolumn B-tree is "leftmost prefix": an index on `(merchant_id, created_at)` helps `WHERE merchant_id = 40017 AND created_at > ...`, but not `WHERE created_at > ...` alone. **PostgreSQL 18 relaxes that with skip scan.** If the leading column has **few distinct values**, the planner can treat the index as one small index per leading value and probe each in turn.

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

*Skip scan turns one impossible range scan into a handful of possible ones. It only pays off when the skipped column has few distinct values.*

On PostgreSQL 18, `EXPLAIN ANALYZE` reports how many separate descents of the index were made (shown as "Index Searches"), which is how you see a skip scan happening. With 4 regions it's a big win. On `merchant_id`, with 90,000 distinct merchants, it would be 90,000 probes and the planner won't choose it. So skip scan saves you creating a second index for low-cardinality leading columns. It doesn't replace good column order.

#### GIN: the index at the back of the book

A **GIN** (generalised inverted index) stores, for every **key** found inside a value, a sorted list of the rows that contain it. "Keys" depend on the operator class: elements of an array, lexemes of a text document, or keys and values inside a JSONB document.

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

*A containment query looks up each key it needs, intersects the lists, and only visits heap rows that might match.*

For JSONB there are two operator classes:

| Operator class | Supports | Size and speed |
|---|---|---|
| `jsonb_ops` (default) | `@>` containment, `?` `?|` `?&` key existence, `@?` and `@@` JSON path | Bigger: indexes every key and value separately |
| `jsonb_path_ops` | `@>`, `@?` and `@@` only, no key-existence operators | Smaller and usually faster: one hash per path-to-value |

The trap that caused month 5: **a GIN index can't answer `metadata->>'acquirer' = 'acq-eu-2'`**. The `->>` operator extracts text, and `=` on text is a B-tree question. To use the GIN index, ask the containment question instead:

```sql
-- Can use a GIN index on metadata
WHERE metadata @> '{"acquirer": "acq-eu-2", "risk": {"flags": ["3ds_challenge"]}}'
```

Or, if one attribute is queried far more than others, give it its own **expression index** (below). ShopScale did both.

GIN has costs. Inserting one row can add dozens of index keys, so GIN writes are expensive. To soften that, GIN collects new entries in a **pending list** (`fastupdate`, on by default) and merges them in bulk during vacuum or when the list exceeds `gin_pending_list_limit`. That makes inserts cheaper but can make an occasional insert, or a search that has to scan a long pending list, slow. On write-heavy tables, tune the limit or turn `fastupdate` off and accept steadier, slightly slower writes.

GIN also powers **full-text search** (`tsvector @@ tsquery`) and, with the `pg_trgm` extension's `gin_trgm_ops`, **substring and fuzzy search** (`LIKE '%abc%'`, `ILIKE`, similarity). The fraud team's "merchant name contains" box uses a trigram index.

#### GiST: overlap, containment and nearness

A **GiST** (generalised search tree) is a balanced tree whose inner nodes hold a **bounding summary** of everything below them, such as a bounding box, a range, or a signature. It answers "does this overlap, contain, or sit near that?" It's how PostgreSQL indexes geometric types, PostGIS geography, range types, and nearest-neighbour searches (`ORDER BY location <-> point LIMIT 10`).

Its most useful trick for a payments platform is the **exclusion constraint**: a rule that no two rows may overlap. ShopScale's merchant payout schedule must never have two payout periods overlapping for one merchant:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;   -- lets GiST handle the = on merchant_id

CREATE TABLE ledger.payout_periods (
  merchant_id   bigint    NOT NULL,
  period        tstzrange NOT NULL,
  payout_status text      NOT NULL DEFAULT 'open',
  EXCLUDE USING gist (merchant_id WITH =, period WITH &&)
);
```

A unique index can't express "no overlap". This constraint can, and it's enforced by the database under concurrency, which application checks can't guarantee. **SP-GiST**, a space-partitioned cousin, suits data with natural non-overlapping partitions such as IP ranges or quadtrees; you'll meet it rarely.

#### BRIN: the label on each shelf

A **BRIN** (block range index) stores one tiny summary, by default the **minimum and maximum** value, for every range of physical pages (`pages_per_range`, 128 pages by default, which is 1 MB of heap). To find "the last hour", PostgreSQL reads the summaries, skips every block range whose min–max can't match, and scans only the rest.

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

*BRIN works because events arrive in time order and are written to the end of the table, so each block range covers a narrow slice of time.*

The trade-off is dramatic. On one month of `events.page_views` (about 170 million rows), a B-tree on `viewed_at` is about 5 GB. A BRIN index on the same column is well under a megabyte. BRIN inserts are almost free. But BRIN only works when the column is **physically correlated** with the row order. Check `pg_stats.correlation` for the column: close to 1 or -1 is good, close to 0 means BRIN will scan almost everything. Updates and deletes that let new rows land in old pages destroy the correlation, which is another reason to make event tables insert-only and partitioned.

PostgreSQL 14 added `minmax_multi` operator classes, which keep several ranges per block to tolerate some out-of-order data, and `bloom` operator classes for equality on unordered columns. Set `autosummarize = on` so new block ranges are summarised promptly; otherwise the newest data, the part dashboards query most, is the least well indexed until vacuum runs.

#### Partial indexes: only the rows you ask about

A **partial index** has a `WHERE` clause and only contains rows that match it. It's SQL Server's **filtered index**, and just as useful.

```sql
-- Only about 0.2% of entries are awaiting settlement at any time
CREATE INDEX CONCURRENTLY ix_entries_awaiting_settlement
  ON ledger.entries (merchant_id, created_at)
  WHERE settlement_batch_id IS NULL;
```

The settlement job's query must include a condition that implies the index predicate (`WHERE settlement_batch_id IS NULL AND merchant_id = $1`), or the planner won't use it. Remember the lesson from [Chapter 5](#db-postgres-mvcc): a column in an index's `WHERE` clause counts as an indexed column for HOT, so changing `settlement_batch_id` is never a HOT update. That's acceptable here, because it changes once per row.

#### Expression indexes: index the value you compute

An **expression index** stores the result of an expression, so queries filtering on the **same expression** can use it. SQL Server gets the same effect with an indexed computed column.

```sql
-- The fraud team's most common filter, as a plain B-tree on an extracted value
CREATE INDEX CONCURRENTLY ix_entries_acquirer_created
  ON ledger.entries ((metadata->>'acquirer'), created_at DESC);

-- Case-insensitive email lookups
CREATE INDEX CONCURRENTLY ix_merchants_lower_email
  ON ledger.merchants (lower(contact_email));
```

The query must use the expression **exactly** as written in the index (`metadata->>'acquirer'`, not `metadata->'acquirer'`). Run `ANALYZE` after creating one: PostgreSQL gathers statistics on indexed expressions, which also fixes bad row estimates on that expression.

#### Worked example: five ShopScale questions, five indexes

| The question | Index | Why this one |
|---|---|---|
| Fraud: entries for acquirer `acq-eu-2`, last 30 days, newest first | Expression B-tree on `(metadata->>'acquirer', created_at DESC)` | Equality plus order, and `LIMIT 50` stops early |
| Analysts: entries whose metadata contains any given attributes | GIN `jsonb_path_ops` on `metadata` | Containment over attributes nobody can predict |
| Never two overlapping payout periods per merchant | GiST exclusion constraint | "No overlap" is a rule a B-tree can't state |
| Page views in the last hour | BRIN on `viewed_at`, per partition | Rows arrive in time order |
| Entries awaiting settlement | Partial B-tree, `WHERE settlement_batch_id IS NULL` | Only about 0.2% of rows ever match |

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

*Every index is a tax on writes. BRIN and partial indexes are the cheapest; full GIN on JSONB or trigrams is the most expensive, so give it only to columns that earn it.*

> **Boundary check:** an index only helps when the planner can match your query's operator to the index's operator class. Same column, wrong operator (`->>` with `=` against a GIN index), and the index is invisible. And every index taxes every write, so an unused one is pure cost.

**Edge cases and exceptions:**

- **Two single-column indexes can combine.** PostgreSQL can `BitmapAnd` two indexes, so you don't always need a composite. It's slower than a good composite, but it may save an index on a write-heavy table.
- **An index on `metadata` only serves operators on `metadata` itself.** A condition on `metadata->'risk'->'flags'` is an expression, so a GIN index on the whole column can't serve it. Rewrite as containment on the column.
- **A concurrent build waits for old transactions.** `CREATE INDEX CONCURRENTLY` waits for every transaction that might not see the new index, so one idle-in-transaction session can stall it for hours. Check `pg_stat_activity` first.

> **Mini-challenge:** the original search used `metadata->'risk'->'flags' ? '3ds_challenge'`. Kamala builds a GIN `jsonb_path_ops` index on `metadata`. Does that condition use it?
>
> <details><summary>Answer</summary>
>
> No, twice over. `jsonb_path_ops` doesn't support the `?` key-existence operator, and the condition applies `?` to an extracted sub-document rather than to `metadata` itself. Rewritten as `metadata @> '{"risk": {"flags": ["3ds_challenge"]}}'` it's containment on the indexed column, which that index can answer.
>
> </details>

> **Watch out!** Always build indexes on live tables with **`CREATE INDEX CONCURRENTLY`**. A plain `CREATE INDEX` blocks writes for the whole build. The concurrent build takes longer, can't run inside a transaction block, and if it fails it leaves an `INVALID` index behind that still costs writes, so check `pg_index.indisvalid` and drop failures.

### Reading EXPLAIN (ANALYZE, BUFFERS) in depth

**In plain English:** `EXPLAIN` shows the plan; `ANALYZE` runs it and records what really happened; `BUFFERS` counts the pages each step touched. Together they're the receipt for a query.

**The everyday analogy:** a till receipt with the stock-room log stapled to it: what you bought, what it cost, and how many trips to the back each item needed. Where the analogy breaks: a receipt is exact. In a parallel plan the per-loop figures are averages, so multiply by `loops` before you trust a total.

[Chapter 3](#db-execution-plans) teaches execution plans on SQL Server. PostgreSQL's plans have the same ideas (operators, estimates vs actuals, join types) in a text format you read **from the innermost, most indented node outwards**. `EXPLAIN` alone shows the plan and estimates. `EXPLAIN ANALYZE` runs the query and adds actuals. `BUFFERS` adds how many 8 KB pages each node touched, which is the most honest measure of work. From PostgreSQL 18, `EXPLAIN ANALYZE` includes buffers by default, but writing `BUFFERS` explicitly keeps your scripts working on older versions.

> **Watch out!** `EXPLAIN ANALYZE` **executes** the statement. For an `UPDATE` or `DELETE`, wrap it: `BEGIN; EXPLAIN (ANALYZE, BUFFERS) UPDATE ...; ROLLBACK;`.

Here is the fraud team's search on campaign night (long lines are wrapped here; real output keeps each node's figures on one line):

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

How to read it, node by node, from the inside out:

1. **`Parallel Seq Scan on entries`.** The bottom node does the real work. `loops=5` means it ran in five processes (the leader plus four workers), and **per-loop figures are averages**: 375 rows returned and 62 million removed *per process*, so about 1,875 matches and 310 million rows rejected in total. "Rows Removed by Filter" that dwarfs the rows returned is the signature of a missing index.
2. **Estimates vs actuals.** The planner estimated 42 rows per process and got 375, about 9 times more. That's mild here; a 100× or 1,000× gap is where bad join choices come from. PostgreSQL has no statistics on values inside JSONB, so it falls back to fixed default selectivities. An expression index (which gets its own statistics) or extended statistics fix that.
3. **`Sort`, `top-N heapsort`.** Each worker keeps only its best 50 rows by `created_at`, in 31 kB. Cheap. If you see `Sort Method: external merge  Disk: ...`, the sort spilled because `work_mem` was too small for it.
4. **`Gather Merge`.** Merges the workers' sorted streams. Startup cost and the time to the first row are almost the whole run, because no row can come out until the scans finish.
5. **`Buffers: shared hit=40211 read=7824006`.** About 7.8 million pages **read** from outside shared buffers, which is about 60 GB: the whole table. With `track_io_timing` on, `I/O Timings` shows 31.9 seconds of the 48 were spent waiting for those reads. Buffers at a parent node **include** its children's.
6. **`Planning Time` vs `Execution Time`.** Planning was trivial here. On heavily partitioned tables, watch planning time: it's where too many partitions show up.

After the fix (the query rewritten to use `@>` for the risk flags, an expression index on the acquirer and the time column, and a GIN `jsonb_path_ops` index on `metadata`):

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

From 7.8 million pages to about 2,000, and from 48 seconds to 14 milliseconds. The index returns rows already in `created_at DESC` order, so there's no sort, and the `Limit` stops the scan after 50 matches. The planner chose the B-tree expression index over the GIN index because, combined with the time range and the `LIMIT`, it was cheaper; the GIN index earns its keep on the analysts' ad hoc searches that don't start with the acquirer.

Other lines worth knowing when you see them:

| Line | Meaning |
|---|---|
| `Heap Fetches: N` under an `Index Only Scan` | Pages not marked all-visible, so the heap was visited anyway. High numbers mean vacuum is behind ([Chapter 5](#db-postgres-mvcc)) |
| `Recheck Cond` and `Rows Removed by Index Recheck` | A bitmap scan went **lossy** (too many matches for `work_mem`, or BRIN, which is always lossy) and had to recheck rows |
| `Heap Blocks: exact=N lossy=M` | How many heap pages the bitmap tracked precisely vs as whole pages |
| `Batches: N` under a `Hash` | The hash table didn't fit in memory and spilled; more than 1 is a `work_mem` signal |
| `Subplans Removed: N` under an `Append` | Partitions pruned at execution time (next section) |
| `Buffers: ... dirtied=N written=N` | The query modified pages, or had to write dirty pages to free buffers: background writer may be behind |
| `temp read=N written=N` | Spills to temporary files from sorts, hashes or materialisation |

> **Aha!** Milliseconds vary with cache warmth, concurrent load and the hardware. **Buffers don't.** When comparing two versions of a query, compare total buffers first. If buffers drop tenfold, the query got better, whatever the stopwatch says on a cold cache.

> **Boundary check:** `EXPLAIN ANALYZE` measures one run, at one cache state, with its own timing overhead. It proves what a query did once; it doesn't tell you its p99 under load. For that, use `pg_stat_statements` over time.

**Edge cases and exceptions:**

- **Timing has a cost.** On some machines reading the clock for every row is expensive and inflates the run. `EXPLAIN (ANALYZE, TIMING OFF)` keeps row counts and buffers with less distortion.
- **"never executed" nodes.** A node that never ran, because of runtime pruning or an earlier node returning nothing, says so. It's information, not an error.
- **JIT appears on big queries.** A `JIT:` section means expressions were compiled at run time. On mid-sized queries the compile can cost more than it saves; compare with `SET jit = off` in a session.

> **Mini-challenge:** after the fix, a colleague reruns the *old* query and it takes 9 seconds instead of 48, because the table is now cached. "So the index fix only bought us 5×?" Which numbers settle it?
>
> <details><summary>Answer</summary>
>
> The buffers. The old plan touched about 7.86 million pages (hit plus read) whatever the cache state; the new one touches about 2,100. That's a 3,700-fold drop in work. Cache warmth changes the stopwatch, not the page count.
>
> </details>

### Declarative partitioning: one logical table, many physical ones

**In plain English:** partitioning stores one big table as many smaller tables, each holding a slice such as one month, while your queries keep using the one name.

**Partitioning** splits one large table into smaller physical tables, called **partitions**, behind one logical name. Queries and inserts go to the parent; PostgreSQL routes each row to the right partition and, when it can, only reads the partitions a query needs. **The everyday analogy:** a filing cabinet with one drawer per month. You only open the drawers for the months you're asking about, and when a month is no longer needed you take the whole drawer out. Where the analogy breaks: a person opening a cabinet can search by anything. PostgreSQL skips drawers only when the query names the partition key; ask by merchant and it opens all thirteen.

PostgreSQL has three partitioning methods:

| Method | Rows go to a partition by... | Good for |
|---|---|---|
| **Range** | a value range, such as a month of `viewed_at` | Time series, retention, archiving |
| **List** | an explicit list of values, such as region | A few well-known groups with different handling |
| **Hash** | the hash of a key, modulo N | Spreading writes evenly when there's no natural range |

ShopScale partitions `events.page_views` by **range on `viewed_at`, one partition per month**, keeping 13 months:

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

*The parent holds no rows. Each child is an ordinary table with its own indexes, statistics and vacuum, which is half the point: autovacuum works on 170 million rows at a time, not 2 billion.*

The rules you have to design around:

- **The partition key must be part of every primary key and unique constraint.** PostgreSQL enforces uniqueness per partition, so `PRIMARY KEY (view_id)` is impossible; it must be `PRIMARY KEY (view_id, viewed_at)`. If you need global uniqueness on `view_id` alone, generate IDs that can't collide (an identity column or `uuidv7()`, new in PostgreSQL 18), and accept that the database only enforces it per partition.
- **Indexes are per partition.** An index created on the parent is created on every partition. Each is smaller and quicker to rebuild than one giant index.
- **Rows with no matching partition fail**, unless there's a **default partition**. A default partition looks like a safety net but it's a trap: attaching a new partition must scan the default to make sure none of its rows belong in the new range, and `DETACH PARTITION CONCURRENTLY` isn't allowed while one exists. Prefer creating partitions ahead of time, and alert if the next one is missing.
- **Too many partitions hurts planning.** Hundreds are fine on modern versions; many thousands make planning time and memory grow, especially for queries that can't prune. Monthly partitions for 13 months is 13.

#### Partition pruning

**Partition pruning** is the planner skipping partitions whose ranges can't match the `WHERE` clause. It happens at two moments:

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

*Pruning only works on the partition key. A query that filters on `merchant_id` alone still visits every month.*

A few details catch people out:

- **`now()` and parameters prune at execution time**, not plan time, which is fine. Look for `Subplans Removed: N` in `EXPLAIN ANALYZE` to confirm it.
- **Functions on the key defeat pruning.** `WHERE date_trunc('day', viewed_at) = '2026-05-14'` can't be pruned; `WHERE viewed_at >= '2026-05-14' AND viewed_at < '2026-05-15'` can.
- **Joins can prune too**, at execution time, when a nested loop feeds key values into a partitioned inner side.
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

Twelve of thirteen partitions removed, and inside the current month a BRIN index skipping everything but the last hour's block ranges. The query that never returned on campaign night now takes about two seconds, and it runs on a read replica.

#### Retention becomes DROP, not DELETE

The biggest operational win is retention. Before, a nightly `DELETE` of 5 million rows ran for four hours, generated WAL for every row, left 5 million dead tuples and bloated every index. After, retention is a monthly job:

```sql
ALTER TABLE events.page_views DETACH PARTITION events.page_views_2025_04 CONCURRENTLY;
-- export to Azure Blob Storage for the data lake if needed, then:
DROP TABLE events.page_views_2025_04;
```

Detaching concurrently (PostgreSQL 14 and later) avoids blocking queries on the parent. Dropping a table is a metadata operation plus file deletion: no row-by-row WAL, no dead tuples, no vacuum.

| | Nightly `DELETE` | Monthly `DETACH` and `DROP` |
|---|---|---|
| Duration | About four hours a night | Seconds, once a month |
| WAL | A record for every deleted row | A handful of records |
| Dead tuples left for vacuum | About 5 million a night | None |
| Index bloat | Every index on the table | None: the indexes go with the partition |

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

*Every partition goes through the same life. Freezing a month once it's closed means anti-wraparound vacuum never has to touch it again, which fixes month 4's XID worry for this table too.*

#### Moving a live 2-billion-row table to partitions

The hard part is getting there without downtime. Copying 2 billion rows into a new partitioned table while writes continue is possible but slow and risky. ShopScale used a shortcut that works because the old data will age out anyway: **attach the whole old table as one big partition**.

1. **Prepare the old table.** Build a unique index on `(view_id, viewed_at)` with `CREATE UNIQUE INDEX CONCURRENTLY`, so it can match the new primary key. Add a check constraint for the range it holds, `NOT VALID` first (instant), then `VALIDATE CONSTRAINT`, which scans the table but takes only a lock that allows reads and writes.
2. **Swap names in one short transaction.** Rename `events.page_views` to `events.page_views_legacy`, create the new partitioned `events.page_views` with the same columns, create the current and next monthly partitions, and attach the legacy table as a partition covering everything before the cutover. Because of the validated check constraint, `ATTACH PARTITION` doesn't need to scan 2 billion rows. The transaction takes a strong lock for a moment, so use a `lock_timeout` and retry.
3. **New rows flow into monthly partitions** from that moment, with BRIN indexes and their own autovacuum settings.
4. **Let the legacy partition age out.** In 13 months every row in it is past retention, and it's dropped like any other partition. No backfill at all.

Zero-downtime techniques for schema changes like this one, including lock timeouts and the expand–contract pattern, are the subject of [Chapter 9](#db-schema-migrations).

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

> **Boundary check:** partitioning makes a big table manageable; it doesn't make a query faster unless the query prunes. A query that can't prune runs thirteen smaller scans plus extra planning, which can be slower than one table.

**Edge cases and exceptions:**

- **Updating the partition key moves the row.** It becomes a delete in one partition and an insert in another: never HOT, and a dead tuple left behind. Keep partition keys immutable.
- **Time zones shift boundaries.** Dates turned into `timestamptz` bounds use the session's `TimeZone`, so a maintenance job running with a different setting creates partitions offset by hours. Set the job's `TimeZone` to UTC.
- **Per-partition statistics hide the whole.** Each partition is analysed separately, so a query spanning many months is estimated from many small samples. Check its estimates as well as its pruning.

> **Mini-challenge:** marketing asks for "page views for merchant 40017 over the last 90 days". How many partitions are scanned, and does BRIN help?
>
> <details><summary>Answer</summary>
>
> The `viewed_at` range prunes to the three or four monthly partitions that overlap 90 days. Inside them, BRIN on `viewed_at` narrows the time range but does nothing for `merchant_id`, which is scattered across every block. At 9% of all page views, merchant 40017's rows are a large share anyway, so a scan of those partitions is reasonable. For many smaller merchants, a B-tree on `(merchant_id, viewed_at)` per partition would earn its keep.
>
> </details>

### Read replicas: take the reading elsewhere

**In plain English:** a read replica is a continuously updated copy of the database that answers read-only queries, so reports and dashboards stop competing with payments.

**The everyday analogy:** a newspaper printed at regional presses. The story is written once at head office and sent to presses elsewhere, so readers there get the same paper without queuing at head office, a little later. Where the analogy breaks: a late edition says so on the front page. A lagging replica gives no sign unless you ask it.

A **read replica** on flexible server is an asynchronous physical copy of the primary, kept current by streaming WAL. It accepts read-only queries. ShopScale moved the marketing dashboards, the finance reporting tool from [Chapter 5](#db-postgres-mvcc) and the fraud team's ad hoc search to a replica, each through its own PgBouncer pool.

Replicas bring three new problems:

- **Replication lag.** A replica is behind by milliseconds normally, and by much more during heavy writes or long replays. A user who writes on the primary and immediately reads from a replica may not see their own write. The general fixes are in [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them). PostgreSQL 19 adds `WAIT FOR LSN`, which lets a session on a standby wait until the replica has replayed a given WAL position, giving read-your-writes without routing the read back to the primary. On flexible server, version 19 is in preview in one region only, so for now ShopScale routes "just wrote it" reads to the primary.
- **Query conflicts.** Vacuum on the primary may remove row versions a long replica query still needs. The replica either cancels the query or delays replay. That's the `hot_standby_feedback` decision from [Chapter 5](#db-postgres-mvcc): turning feedback on protects replica queries by holding back vacuum on the primary.
- **Failover isn't the replica's job.** High availability on flexible server uses a separate standby. A read replica can be promoted, but that's a disaster-recovery decision, not automatic failover. See [Databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first).

Check the current docs for how many replicas a server can have, cross-region replica support and the replica endpoint options.

#### Worked example: the payout account that changed back

Illustrative. A merchant updates their payout bank account in the portal:

| Time | Where | What the merchant sees |
|---|---|---|
| 10:00:00.000 | Primary | Update committed |
| 10:00:00.150 | Replica, 500 ms behind | The page reloads from the replica and shows the *old* account |
| 10:00:05 | Primary | The merchant, alarmed, edits it again and raises a support ticket |

The fix is routing: for a few seconds after a write, that merchant's reads go to the primary (or, on PostgreSQL 19, the replica waits for the write's LSN). Dashboards that tolerate a minute's lag never need this.

> **Boundary check:** a replica offloads reads, not writes. Every write still lands on the primary, and the replica must replay all of it. If the primary is write-bound, adding replicas changes nothing.

**Edge cases and exceptions:**

- **Write surges become lag.** pg_repack, `VACUUM FREEZE` and bulk loads all produce WAL bursts, and replicas fall behind while they run. Schedule them away from dashboard peaks.
- **Each replica needs its own pool.** PgBouncer on the replica is a separate pooler with its own pools, so repeat the sizing arithmetic there.
- **Some settings must match.** A physical replica needs certain parameters, such as `max_connections`, at least as high as the primary's. Flexible server manages much of this; check the current docs before resizing one side.

> **Mini-challenge:** the finance report on the replica runs for 20 minutes and keeps being cancelled with "conflict with recovery". `hot_standby_feedback` is off. What are the options?
>
> <details><summary>Answer</summary>
>
> Turn feedback on (the report survives, but the primary bloats while it runs, Chapter 5's war story); raise `max_standby_streaming_delay` (the report survives, but the replica lags for everyone else); break the report into shorter queries; or move it to an analytics copy. For a nightly 20-minute report, a dedicated reporting replica with a longer delay is usually the least bad.
>
> </details>

### Elastic clusters: when one server isn't enough

**In plain English:** an elastic cluster spreads one logical database over several PostgreSQL servers. A coordinator knows which server holds which rows and sends each query where it needs to go.

**The everyday analogy:** a chain of warehouses with a central dispatcher. An order for one customer goes to the warehouse that holds that customer's stock. An order for "everything in red" has the dispatcher phone every warehouse and merge the answers. Where the analogy breaks: warehouses ship independently, but a transaction that touches two nodes needs them to agree, which costs extra round trips.

Everything so far makes one PostgreSQL server go further. At some point it won't: the write rate, the working set or the storage outgrows the largest compute size. The next step on Azure is **elastic clusters**, flexible server's managed **Citus**. Citus spreads ("distributes") tables across several worker nodes by a **distribution column**, and a coordinator routes queries to the right nodes, running parallel fragments when a query spans many.

Elastic clusters support **row-based sharding** (rows of a distributed table spread by the distribution column's hash) and **schema-based sharding** (each schema, for example one per tenant, lives whole on one node), plus **online rebalancing** when you add nodes. DDL runs on the coordinator, on port 5432. Microsoft announced general availability in late 2025; check the current docs for the status and feature list in your region.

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

*Month 5's target estate. The elastic cluster is drawn dashed on purpose: it's an option ShopScale keeps open, not something it has built.*

For ShopScale, the candidate is `events.page_views`, distributed by `merchant_id` so that each merchant's analytics stay on one node, and kept time-partitioned underneath. The ledger is a poor candidate: its transactions touch a merchant's balance and a platform account at once, and cross-node transactions are slower and more complex. The general guidance on picking a shard key, and the hot-shard trap (merchant **40017** alone produces 9% of page views), is in [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) and the sharding pattern in [Pattern: sharding](#dp-sharding-index-static/h-pattern-sharding).

> **Watch out!** Distributing tables changes your SQL's performance contract. Queries that include the distribution column route to one node and are fast. Queries that don't fan out to every node. Joins between distributed tables are cheap only when they're **co-located** on the same distribution column. Prototype your top twenty queries before you commit.

#### Worked example: where four queries would go

With `events.page_views` distributed by `merchant_id`:

| Query | Filters on `merchant_id`? | Routing |
|---|---|---|
| Page views for merchant 40017, last hour | Yes | One node |
| Top landing pages across all merchants, last hour | No | Every node, merged at the coordinator |
| Join to a sessions table also distributed by `merchant_id` | Yes, co-located | Each node joins its own rows |
| Join to a table distributed by `session_id` | No | Rows move between nodes before joining |

> **Boundary check:** sharding multiplies write and storage capacity; it doesn't fix a hot key. Merchant 40017's 9% of page views all live on one node, and that node sets the ceiling.

**Edge cases and exceptions:**

- **Small lookup tables become reference tables**, copied to every node so joins stay local. Writing to them touches every node, so keep them small and slow-changing.
- **Uniqueness needs the distribution column**, as with partitioning, because each node enforces it only for its own rows.
- **Rebalancing is online but not free.** Moving shards to new nodes copies data and adds load; schedule it like any other heavy job.

> **Mini-challenge:** why not distribute the ledger by `merchant_id` as well?
>
> <details><summary>Answer</summary>
>
> Because a ledger transaction touches the merchant's balance *and* a platform account in the same commit. Those rows would often sit on different nodes, making most transactions distributed: slower, and more complex to reason about. Making the platform account a reference table doesn't help, since it's written on every transaction and reference-table writes touch every node.
>
> </details>

## Boundaries, trade-offs and anti-patterns

### When to use it

- **PgBouncer in transaction mode**: any service with many instances, autoscaling, serverless functions or short transactions. That's nearly every modern application.
- **GIN on JSONB**: semi-structured attributes queried with containment, where the set of attributes varies and you can't index each one. Use `jsonb_path_ops` unless you need key-existence operators.
- **Expression indexes**: one or two JSONB attributes or computed values that dominate the queries.
- **Partial indexes**: queues, "active" rows, soft-deleted tables, anything where queries care about a small, stable subset.
- **BRIN**: very large, append-only tables whose column follows insert order, such as timestamps and sequence IDs.
- **GiST**: ranges, geography, nearest-neighbour and no-overlap rules.
- **Range partitioning**: data that's queried by recent time and deleted by old time, or tables too big to vacuum or reindex comfortably as one.
- **Read replicas**: reporting, dashboards and read-heavy APIs that tolerate a little lag.

### When NOT to use it

- **Transaction pooling for session-dependent work**: migrations, `LISTEN`, session advisory locks, temp-table-heavy reporting. Use port 5432 or session mode.
- **GIN on every JSONB column "just in case"**: it's the most expensive index to write. If you query three attributes, index those three expressions.
- **BRIN on randomly ordered columns**: `merchant_id` in an events table is scattered across every block, so BRIN would match almost everything.
- **Partitioning small tables, or partitioning by something queries don't filter on**: every query then pays to look at every partition.
- **Hash partitioning to "make it faster"**: it spreads writes, but it doesn't help retention, and every non-key query visits every partition.
- **Elastic clusters as the first fix**: they add operational and query-design complexity. Pool, index, partition and replicate first.

> **Mini-challenge:** pick the tool. (a) 300 Azure Functions instances writing to one server. (b) "Merchant name contains 'bloom'" on 90,000 merchants. (c) Deleting sessions older than 30 days from a 500-million-row table every night. (d) Point lookups by `session_id` in `events.page_views`.
>
> <details><summary>Answer</summary>
>
> (a) PgBouncer on 6432 in transaction mode, with small client pools. (b) A GIN trigram index (`gin_trgm_ops`). (c) Range partitions by day or week, dropped whole. (d) A B-tree on `session_id` in each partition, not BRIN, because session IDs are scattered through every block.
>
> </details>

### Hard boundaries and costs

| Boundary | Rule or number | Consequence |
|---|---|---|
| Built-in PgBouncer | Port 6432, transaction mode default, General Purpose and Memory Optimized tiers | Not on Burstable; session features break in transaction mode |
| Server connections | `max_connections` set by compute size on flexible server | Pools must sum to well under it, leaving room for admin and replication |
| Prepared statements | Need pooler support (PgBouncer 1.21 and later with `max_prepared_statements`) | Otherwise "prepared statement does not exist" errors under load |
| GIN and `->>` | GIN can't serve `->>` equality | Rewrite to `@>` or add an expression index |
| BRIN | Needs physical correlation | Useless on columns that don't follow insert order |
| Unique constraints on partitioned tables | Must include the partition key | No global uniqueness on other columns alone |
| `CREATE TABLE ... PARTITION OF` | Takes a strong lock on the parent | Create the table separately and `ATTACH`, which needs a weaker lock |
| Per-table autovacuum settings | Set on each partition, not on the partitioned parent (check the current docs for your version) | A new partition doesn't inherit them: set them in the job that creates it |
| Index on a partitioned parent | Can't be built `CONCURRENTLY` in one step | Build per partition concurrently, then attach to an `ON ONLY` parent index |
| Read replicas | Asynchronous | Read-your-writes needs routing or, from PostgreSQL 19, `WAIT FOR LSN` |

## Cross-engine comparison

**In plain English:** each engine hits a different wall first, and each offers different index shapes and scale-out paths. Knowing which wall is next is most of capacity planning.

**The everyday analogy:** three venues on a sell-out night. SQL Server runs out of staff (worker threads), PostgreSQL runs out of chairs (connection slots), and Cosmos DB runs out of tickets at one particular door (RU/s on a hot partition).

| | Azure SQL Database / SQL Server | PostgreSQL (flexible server) | Azure Cosmos DB for NoSQL |
|---|---|---|---|
| Connection model | Threads; client-side ADO.NET pooling; session and worker limits per service objective | Process per connection; server-side PgBouncer built in on 6432 | No server connections to manage; one SDK client per app, direct or gateway mode |
| What exhausts first | Worker threads (`max worker threads` error 10928 and similar limits) | Connection slots (`53300`), then memory and CPU contention | RU/s per partition (429s) |
| Default index | Clustered B+ tree, plus non-clustered B+ trees | Heap plus B-tree secondary indexes | Every property indexed automatically (range index) unless excluded |
| Document and JSON search | JSON functions and computed-column indexes; native `json` type GA; JSON index status in SQL Server 2025 unconfirmed | GIN on JSONB, expression indexes | Native: every path indexed, composite indexes for sorts |
| Full-text | Full-text catalogues and `CONTAINS` | `tsvector` with GIN, `pg_trgm` | Full-text (BM25) and hybrid search |
| Block-range index | No direct equivalent; columnstore segment elimination is the nearest idea | BRIN | Not applicable |
| Filtered or partial index | Filtered index | Partial index | Index policy include and exclude paths |
| Partitioning | Partition functions and schemes, sliding window with `SWITCH` | Declarative range, list and hash, `ATTACH` and `DETACH` | Automatic by partition key, physical partitions split for you |
| Scale-out | Hyperscale named replicas for reads; application-level sharding | Read replicas; elastic clusters (Citus) | Built in, by partition key |

How to read it:

- **Each engine runs out of something different.** SQL Server and Azure SQL run out of worker threads and log throughput. PostgreSQL runs out of connection slots first. Cosmos DB runs out of RU/s on a hot partition ([Chapter 7](#db-cosmos-partitioning)). A good architect knows which wall is next for each engine on the estate.
- **PostgreSQL's index variety is its superpower.** SQL Server is stronger at analytics on one engine thanks to columnstore. PostgreSQL's GIN, GiST and BRIN answer document, range and time-series questions that SQL Server answers with workarounds. **Gangadhar Shenoy**'s favourite comparison: a BRIN index on a 170-million-row month is well under a megabyte, where the equivalent B-tree, in either engine, is gigabytes. It only works because the data arrives in order.
- **Partitioning means the same thing everywhere, with different tools.** SQL Server's sliding window uses `ALTER TABLE ... SWITCH` to move a partition out in a metadata operation; PostgreSQL uses `DETACH` and `DROP`. Cosmos DB partitions everything for you, by a key you can't easily change, which is why [Chapter 7](#db-cosmos-partitioning) is about choosing it well.
- **Cosmos DB has no pooling problem to solve**, but it has the same discipline in another form: create the client once per application (a singleton), never per request.

> **Mini-challenge:** a team used to "open a connection per request" creates a new `CosmosClient` per request in the cart service. What happens at campaign scale?
>
> <details><summary>Answer</summary>
>
> Each client builds its own connections and metadata caches, so every request pays a cold start, sockets pile up until the host runs short of ports, and latency climbs long before any RU limit. It's month 5's connection storm in another engine. Create one client per application and reuse it.
>
> </details>

## Scripts and Azure tuning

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

Check the current docs that Entra token authentication works through the built-in PgBouncer for your server version before you rely on it. The identity setup itself is in [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings).

The pod budget check that now runs in the deployment pipeline is simple arithmetic: `max pods × Maximum Pool Size` must stay under `pgbouncer.max_client_conn`, and the sum of `default_pool_size` across pools plus direct connections must stay under `max_connections`.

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

PgBouncer's own view comes from its admin console, by connecting to the special `pgbouncer` database on port 6432 as a user listed in `pgbouncer.stats_users` (shape only — check the current docs):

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

Which indexes earn their keep? After a month, check usage and drop the ones nobody reads:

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

The procedure uses a plain `DETACH` because `DETACH ... CONCURRENTLY` can't run inside a procedure's transaction block; for the very largest partitions, run the concurrent form from a script instead. Schedule the procedure daily with the `pg_cron` extension (allow-list it and check the docs for which database it must run in on flexible server), and alert if the next month's partition doesn't exist by the 20th. The `pg_partman` extension does the same job with more options, if it's on your server's supported extensions list.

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

Alerting on these, and turning them into SLOs, is covered in the [Observability and SRE track](#sre-story).

### Production checklist

- **Every service connects through PgBouncer on 6432**, except migrations, admin, `LISTEN` consumers and replication on 5432.
- **Client pools are small** (10–20 per pod) and the autoscaler's maximum replicas × pool size is checked against `max_client_conn` in the pipeline.
- **Server pools are sized with Little's law** and sum to well under `max_connections`.
- **No session state under transaction pooling**: `SET LOCAL` or `ALTER ROLE ... SET`, transaction-level advisory locks, no SQL `PREPARE`.
- **Npgsql behind PgBouncer**: `No Reset On Close=true`, auto-prepare off unless the pooler tracks prepared statements.
- **Every new query is tested against production-sized data** with `EXPLAIN (ANALYZE, BUFFERS)` before release.
- **JSONB queries use `@>`** for GIN, or have expression indexes for hot attributes.
- **Indexes are built `CONCURRENTLY`** and checked for `indisvalid`.
- **Unused indexes are dropped** after a month of `idx_scan = 0`.
- **Time-series tables are range-partitioned** with BRIN on the time column, partitions created ahead, and retention by `DETACH` and `DROP`.
- **No default partition** on time-partitioned tables; alert on a missing next partition instead.
- **Reporting runs on a replica** with a deliberate `hot_standby_feedback` choice.
- **Elastic clusters are prototyped** with the top queries before any data moves.

## War stories

> **War story:** *The prepared statements that worked in staging.* A team moved to transaction pooling and turned on their driver's automatic statement preparation for speed. Staging had little traffic, so every client happened to keep landing on the same backend, and everything passed. In production, under load, clients bounced between backends and about 2% of queries failed with "prepared statement does not exist". **Lesson:** transaction pooling bugs only appear under concurrency. Test pooling changes with a load test, not a smoke test, and only enable preparation when the pooler tracks it.

> **War story:** *The default partition that ate a weekend.* A team kept a default partition "just in case" on a monthly-partitioned table. The job that created next month's partition failed silently in December, so all of January's rows landed in the default. When someone finally created the January partition, `ATTACH` had to scan the default and found matching rows, and the attach failed. Fixing it meant moving 300 million rows by hand during a weekend change window. **Lesson:** create partitions months ahead, alert when the next one is missing, and don't hide routing failures in a default partition.

> **War story:** *The bigger server that made it worse.* After a "too many clients" outage, a team scaled their PostgreSQL server up two sizes, which raised `max_connections`. The next peak opened 2,500 connections instead of 1,000, and throughput was lower than before because thousands of processes were now fighting over the same CPUs and locks. **Lesson:** connection exhaustion is a pooling problem, not a sizing problem. Pool first; then size the server for the work, not for the connections.

## Interview corner

Full model answers with follow-ups are in [Interview bank · Tier 2](#db-interview-tier2) (indexes, EXPLAIN and pooling) and [Interview bank · Tier 3](#db-interview-tier3) (billion-row partitioning and scale-out).

**Q1. Your pods autoscale and PostgreSQL starts returning "too many clients". What do you do?**

Short term: cap client pool sizes and the autoscaler's maximum, and find what's making connections slow, because slow queries make pools grow. Then put a server-side pooler in front, on flexible server the built-in PgBouncer on port 6432 in transaction mode, and size server pools with Little's law (transactions per second × average transaction time, plus headroom), so the server runs a few dozen busy connections instead of a thousand idle ones. Raising `max_connections` or scaling the server up usually makes it worse, because throughput falls when too many processes compete.

**Q2. What breaks under PgBouncer transaction pooling?**

Anything that relies on session state, because consecutive transactions can run on different server backends: session `SET`s, SQL-level prepared statements and driver prepared statements unless the pooler tracks them, temp tables across transactions, session advisory locks, `LISTEN`, and `WITH HOLD` cursors. Fixes: `SET LOCAL` or role-level settings, transaction-level advisory locks, pooler support for protocol-level prepared statements (PgBouncer 1.21 and later), and a direct 5432 connection for migrations and listeners.

**Q3. A JSONB search does a sequential scan even though there's a GIN index on the column. Why?**

Most often the query uses `->>` with `=`, which extracts text and asks a B-tree question that GIN can't answer. GIN on JSONB answers containment (`@>`), key existence (`?`, with `jsonb_ops` only) and JSON path operators. Rewrite to `@>`, or add an expression B-tree on `(metadata->>'acquirer')` if that attribute dominates. Then confirm with `EXPLAIN (ANALYZE, BUFFERS)`: look for "Rows Removed by Filter" and the total buffers dropping.

**Q4. How would you handle a 2-billion-row events table that's queried by recent time and deleted after 13 months?**

Range-partition it by month on the event timestamp, with BRIN indexes on the timestamp in each partition, because the data is append-only and physically ordered. Queries on recent time prune to one or two partitions. Retention becomes `DETACH PARTITION CONCURRENTLY` and `DROP TABLE` instead of a huge `DELETE` that bloats everything. To migrate live, attach the existing table as one legacy partition using a validated check constraint so no scan is needed, route new rows to monthly partitions, and let the legacy partition age out. Reads go to a replica; if writes outgrow one node, consider elastic clusters, distributed by a column the main queries filter on.

**Q5. When would you choose BRIN over B-tree?**

When the table is very large, the column follows physical insert order (check `pg_stats.correlation` close to 1), and queries ask for ranges, such as time windows on an append-only events table. BRIN is tiny and nearly free to maintain, but it's lossy, so every match is rechecked, and it's useless on columns that are scattered through the table. For point lookups or random columns, B-tree.

## Check your understanding

**1. On campaign night 854 of 1,000 connections were idle. Why did the server still refuse connection 1,001?**

<details><summary>Answer</summary>

Because an idle connection is still a process holding a slot. Without a server-side pooler, slots track how many connections the pods opened, not how much work is running.

</details>

**2. Using Little's law, how many server connections does the ledger API need at 2,400 transactions a second and 8 ms each?**

<details><summary>Answer</summary>

L = 2,400 × 0.008 ≈ 19 in flight on average; a pool of about 40 gives headroom for bursts.

</details>

**3. What happens if a service on port 6432 runs `SET statement_timeout = '2s'` outside a transaction?**

<details><summary>Answer</summary>

It applies to whichever backend ran it. The service's next transaction may land elsewhere and not have it, while another client that later gets that backend inherits it. Use `SET LOCAL` inside a transaction or `ALTER ROLE ... SET`.

</details>

**4. Why couldn't the GIN index serve `metadata->>'acquirer' = 'acq-eu-2'`?**

<details><summary>Answer</summary>

`->>` extracts text, and text equality is a B-tree question. GIN on JSONB answers containment, key existence and JSON path operators on the column itself. Use `@>` or an expression B-tree.

</details>

**5. Which would you choose for "last hour" queries on a 2-billion-row, append-only events table: a B-tree or BRIN on `viewed_at`?**

<details><summary>Answer</summary>

BRIN, inside monthly partitions. The rows arrive in time order, so each block range covers a narrow slice of time, and the index is tiny and nearly free to maintain. Check `pg_stats.correlation` is close to 1 first.

</details>

**6. Why is a default partition a trap on a time-partitioned table?**

<details><summary>Answer</summary>

It hides routing failures: rows for a missing month land there silently. Attaching that month later must scan the default and fails if matching rows are found, and `DETACH ... CONCURRENTLY` isn't allowed while a default partition exists. Create partitions ahead and alert when the next one is missing.

</details>

## Key takeaways

1. **Pool on the server, not just in the client.** Use the built-in PgBouncer on port 6432 in transaction mode, and size pools with Little's law.
2. **Transaction pooling has rules.** No session state; `SET LOCAL`, transaction-level locks, careful prepared statements; migrations stay on 5432.
3. **Match the index type to the question.** B-tree for scalars (with PostgreSQL 18 skip scan for few-valued leading columns), GIN for JSONB and text, GiST for ranges and no-overlap rules, BRIN for ordered time series, partial and expression indexes for subsets and computed values.
4. **GIN can't answer `->>` equality.** Use `@>` or an expression index.
5. **Read plans inside out and count buffers.** `EXPLAIN (ANALYZE, BUFFERS)` shows the truth; per-loop numbers are averages; estimates far from actuals are the root of bad plans.
6. **Partition by what you query and what you delete.** Pruning keeps queries small and `DROP` replaces `DELETE`.
7. **Replicas for reads, elastic clusters last.** Each adds lag, conflicts or query-design constraints that you must plan for.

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
