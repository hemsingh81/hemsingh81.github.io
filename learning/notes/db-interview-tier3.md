---
title: Interview bank · Tier 3, billion-row scale, deadlock forensics and zero-downtime migrations
track: Databases in Depth
date: 2026-12-02
summary: Eighteen database scenarios at principal (very senior) level. They go from splitting a 50-billion-row order store and reading a real deadlock graph to wraparound emergencies, changing partition keys on live data and writing in many regions. Each has ShopScale diagrams, warning signs and 3 a.m. follow-up questions.
---

It's three in the morning. Four people are on the call, and nobody is speaking. They're waiting for one word from you: yes or no.

After these 18 questions, you can say that word and the reason for it. And you can say how to take it back.

## Learning objectives

After reading this page, you'll be able to:

- Plan for billions of rows and choose a shard key
- Diagnose deadlocks, blocking and runaway storage
- Plan migrations with no downtime and a way back
- Choose engines and multi-region strategies
- Weigh cost against speed with replicas and caches

## In short

Tier 1 checked that you know what a clustered index is. Tier 2 checked that you can fix parameter sniffing, read an MVCC timeline and choose a Cosmos DB partition key. Tier 3 checks if **you can be trusted with a company's data on its worst night**. For example:

- the night the order store becomes too big for one machine;
- the night a deadlock graph arrives at 03:00;
- the night a 2-billion-row migration must finish before the shops open.

These 18 questions (Q39 to Q56) are asked in the final round for a principal database architect, a staff data engineer or a database reliability lead. They are scenario questions. There is rarely one right answer, but some answers are clearly better.

The difference is almost always **judgement**: what you measure first, what you refuse to do in a panic, and how you keep every step possible to undo.

Every answer uses **ShopScale**, the shopping and payments company in this track. It runs:

- **Azure SQL Database** for orders and checkout, now on Hyperscale;
- **Azure Database for PostgreSQL flexible server** for the payments ledger and events;
- **Azure Cosmos DB for NoSQL** for the catalogue, carts and sessions;
- an old on-premises **SQL Server** order warehouse that will soon move to Azure.

Its data has grown from 10,000 rows to **50 billion**. All money is in US dollars and is illustrative.

The questions are in four parts:

- **Part 1**, scale (Q39 to Q42)
- **Part 2**, forensics (Q43 to Q48)
- **Part 3**, migrations (Q49 to Q53)
- **Part 4**, architecture (Q54 to Q56)

If a word here is new to you, first go back to [Tier 1](#db-interview-tier1) and [Tier 2](#db-interview-tier2). The [cheat sheet](#db-cheatsheet) has the numbers you should remember.

## How principal-level database answers differ

A senior engineer knows how to fix the slow query. A principal knows four more things:

- **which queries matter to the business**;
- what the fix costs when writing data;
- what breaks at ten times the load;
- how to undo it at 03:00.

Vikram, ShopScale's CTO, says this when he interviews architects:

> **Vikram:** "I don't need someone who can recite isolation levels. I need someone who can tell me why checkout was slow last night. Tell me what we're changing, what that change costs us, and how we'll know if it made things worse."

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Evidence** | "I think it's the index" | Starts from waits, plans, RU charges and log rate, and says which number would prove them wrong |
| **Scale** | "Shard it" (split it) | Asks if splitting is needed at all, and what the measured limit is |
| **Engines** | Has a favourite | Compares Azure SQL, PostgreSQL and Cosmos DB against the rules that must always be true |
| **Trade-offs** | Speeds up the read | Weighs the read fix against write cost, log growth, storage, RUs and team skill |
| **Failure** | Fixes the bug | Asks what else holds the same lock, the same xmin or the same partition |
| **Change** | Runs the `ALTER` | Designs expand, migrate, contract, with a way back at every step |
| **Incidents** | Restarts things | Makes things stable first, keeps the evidence, then fixes the root cause |
| **People** | Works alone | Names who decides (finance, the CTO, the service owner) and what they need to hear |

### The answer shape that works

```mermaid
flowchart TB
  A["1 · Clarify<br/>volume, access paths, invariants, RPO and RTO"] --> B["2 · Measure<br/>waits, plans, RU, log rate, replica lag"]
  B --> C["3 · Explain the mechanism<br/>pages, locks, versions, partitions"]
  C --> D["4 · Options<br/>with costs at ShopScale's scale"]
  D --> E["5 · Recommend<br/>pick one, say what is deferred"]
  E --> F["6 · Make it reversible<br/>rollback point at every step"]
  F --> G["7 · Prove it<br/>metrics, alerts, the number that says it worked"]
```

> **Aha!** Step 6 is what separates principals from seniors. Any engineer can design a migration that works when everything goes well. A principal designs one that still works when step four fails at 03:00 and the person on call has never seen the runbook.

### How these answers are scored

"Something holds back the xmin horizon," says the candidate.

"Will our merchants get their money?" asks Ashok.

"Yes. New payments have to wait for an hour or a bit longer. We don't lose any."

"Now I understand you," says Ashok.

Interviewers at this level usually look for four things:

1. **Evidence first:** did you ask for the deadlock graph, the Query Store history or the partition numbers before you suggested a fix?
2. **Depth when asked:** can you go down to the page, the lock mode, the transaction ID or the RU charge?
3. **Can be undone:** can you stop, pause or undo every step?
4. **Communication:** can both Ashok in finance and a junior developer follow you?

Each question has a **Short answer** and a **Full answer** with ShopScale diagrams. It also has **What great candidates add**, **Red flags**, and two or three **Interviewer follow-ups** that test the 3 a.m. special cases.

---

## Part 1 · Scale

A big number makes people hurry. For example, 50 billion rows sounds like a reason to split the database tomorrow. These four questions ask what you measure first, and what you can't join again after the cut.

### Q39. ShopScale's order store is heading for 50 billion rows across `dbo.Orders` and `dbo.OrderLines`. Do you shard it, and if so, how: Hyperscale, elastic clusters (Citus), application sharding or Cosmos DB?

> **The idea:** Big storage and heavy writing are different problems. Only the write rate forces you to split across databases.

**Short answer:**

- First split the problem in two. 50 billion rows is a **storage and history** problem. The **write rate** is a different problem, and only the write rate forces sharding (splitting across databases).
- Keep the busy order path on **Azure SQL Hyperscale** (one writer, page servers for size, named replicas for reads) with monthly partitioning.
- Move history reads to a read model, and analytics to a data lake.
- Plan a design **sharded by merchant** for the day the measured write load gets close to the primary's limit.
- Elastic clusters (Citus) are right if the store is already on PostgreSQL.
- Cosmos DB is right for the order **read model**, not for the core transactions.

**Full answer:**

Do not accept the question as asked. "50 billion rows" sounds like a sharding problem. But stored rows cost storage, not throughput. What really matters:

| Question | ShopScale's answer (illustrative) |
|---|---|
| How much data is **hot** (often used)? | About 3% of orders are from the last 90 days, and 95% of reads use them |
| What is the **peak write rate**? | About 40,000 order-line inserts a second during a flash sale |
| What is the **transaction boundary** (what must change together)? | One merchant: an order and its stock reservation commit together |
| What are the **read paths**? | Checkout (busy), "my orders" (buyer history), merchant dashboards, finance checks |
| What do the **people** know? | Rahul's team knows SQL Server deeply. Nisha owns PostgreSQL for the ledger only |

Now compare the four choices for this work:

| Option | How it scales | What it costs you | Fit for ShopScale's order core |
|---|---|---|---|
| **Hyperscale** | Storage grows through page servers. Reads grow through up to 30 named replicas. **One primary** takes all writes | One writer's log rate is the limit (check the current docs for the official cap) | Strong now: same engine, same skills, no application changes |
| **Elastic clusters (Citus)** | Rows are spread across worker servers by a distribution column. Related tables on one server join locally. Rebalancing is online | Moving the core order store to a different engine, plus learning distributed queries | Right if the store were already PostgreSQL. Here it is a huge migration to buy room you do not need yet |
| **Application sharding** | Many Azure SQL databases, a shard map, routing in code | You must handle routing, moving shards, queries across shards and running many databases | The long-term answer for write growth, built when the numbers say so |
| **Cosmos DB** | Partitions split automatically. Almost unlimited total throughput | ACID across documents only inside one logical partition. RU cost on 50 billion documents. Merchant reports query many partitions | Great for the `orders-view` read model. Wrong for checkout plus stock in one transaction |

My advice is to split by **how the data is used**, not to use one engine for everything:

```mermaid
flowchart LR
  subgraph hot["Hot path, last 13 months"]
    P["Azure SQL Database"]
    NR["Named replicas<br/>merchant dashboards"]
  end
  subgraph hist["History path"]
    OV["Azure Cosmos DB<br/>orders-view"]
  end
  subgraph cold["Analytics and archive"]
    LK["Storage Account<br/>lake, Parquet by month"]
  end
  CK["Checkout API"] --> P
  P --> NR
  P -->|"outbox events"| OV
  P -->|"monthly partition switch out"| LK
  BUY["My orders page"] --> OV
  FIN["Finance reconciliation"] --> LK
```

Three changes make the single writer last much longer:

1. **Partition `dbo.Orders` and `dbo.OrderLines` by month**, using the same partition function. Old months switch out as a metadata change only and go to the lake. The live table stays near 1.5 billion rows, not 50.
2. **Move history reads off the primary.** The `orders-view` container is filled from the transactional outbox (see the [outbox chapter's insight](#messaging-outbox/h-the-insight-make-it-one-write)). So "my orders" never touches the order store.
3. **Make less log for each order.** Use clustered keys that only go up instead of random GUIDs (the week-1 crisis). Have fewer non-clustered indexes on busy tables. Insert order lines as a set.

Then put a number on the limit. Rahul tracks `avg_log_write_percent` in `sys.dm_db_resource_stats` at every peak. Agree this rule with Vikram: **when peak log write reaches 60% of the limit in two sales in a row, sharding work starts**. This gives the team two quarters of warning, not a surprise at 03:00.

On that day, shard **by merchant**, because the merchant is the transaction boundary (Q40). Build it as deployment stamps (complete copies of the system; see [deployment stamps](#dp-geode-stamps/h-pattern-deployment-stamps)). Each stamp is a Hyperscale database that holds a group of merchants.

```mermaid
quadrantChart
  title Order store options by write ceiling and operating effort
  x-axis Low operating effort --> High operating effort
  y-axis Low write ceiling --> High write ceiling
  quadrant-1 Scale, at a price
  quadrant-2 Best of both
  quadrant-3 Fine for now
  quadrant-4 Avoid
  Partition and archive: [0.15, 0.3]
  Hyperscale single writer: [0.3, 0.5]
  Cosmos DB as order core: [0.55, 0.9]
  Elastic clusters: [0.65, 0.8]
  App sharding on Azure SQL: [0.85, 0.88]
```

> **Interview tip:** Say the number that would change your mind. "I'd stay on one writer until peak log write is above 60% of the cap" is a principal answer. "Hyperscale scales" is not.

**What great candidates add:**
- They separate **storage growth**, **read growth** and **write growth**, and name a different tool for each.
- They say that sharding moves complexity into the application for ever: reports across shards, moving shards, schema changes on many databases and backups for each shard.
- They estimate size roughly: 50 billion rows at a few hundred bytes each, plus indexes, is tens of terabytes. For Hyperscale's maximum size they say "check the current docs; sources say 100 or 128 TB", not one number with confidence.
- They link sharding to **cost for each order**, not only to throughput.

**Red flags:**
- "50 billion rows, so we need NoSQL." Row count is no reason to change engine.
- Choosing Cosmos DB for core transactions without saying that multi-document transactions work only inside one logical partition.
- Suggesting to rewrite the order store on another engine with no measured limit.
- Not asking what share of the data is hot.

**Interviewer follow-up:** *It's Black Friday, 02:00. The Hyperscale primary is stuck at its log write limit and checkout latency is rising. Sharding is two quarters away. What do you do tonight?*

**Answer:** Reduce log, not orders.

1. Stop everything that writes and is not checkout: index maintenance, statistics jobs that rebuild, backfills (copying old data), the loyalty-points batch.
2. Check `sys.dm_exec_requests` and Query Store for the biggest log creators. One forgotten `UPDATE` without a `WHERE` on a big table can use all the capacity.
3. If there is a queue in front of order creation, let it take the burst. Accept the order and write it within seconds, not milliseconds. This is queue-based load levelling; see the [ticket-rail analogy](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail).

These are things I will **not** do at 02:00. I will not drop indexes I have not measured. I will not change tier in the middle of the peak without knowing how long it takes and what it does to connections. After the night, the incident review uses this evidence to bring the sharding date earlier.

**Interviewer follow-up:** *Why not just put orders in Cosmos DB? It "scales infinitely".*

**Answer:** Total throughput grows very well. But each **logical partition** is limited to 20 GB and about 10,000 RU/s. Transactions (transactional batch or stored procedures) cover only **one** logical partition. Checkout writes an order and reserves the merchant's stock.

- If the partition key is the merchant, the huge merchant 40017 is one logical partition that passes both limits.
- If the key is the order, the stock reservation crosses partitions and becomes a saga with compensation (undo steps).

Add the RU bill for 50 billion documents and merchant reports that query all partitions. Cosmos DB is a poor fit for the core. It fits `orders-view` very well, where each buyer's history is a natural partition.

**Interviewer follow-up:** *If ShopScale's order store had been on PostgreSQL, would you pick elastic clusters?*

**Answer:** Probably yes, when the write limit is close. Spreading `orders` and `order_lines` by `merchant_id` keeps each merchant's rows on one server, so checkout transactions stay on one server. Small tables like currencies become reference tables copied to every server. Online rebalancing moves shards without stopping.

I would mention these warnings:

- queries without the distribution column go to every server;
- transactions across servers use two-phase commit, which has its own failure cases;
- the huge merchant still lives on one shard unless you give it its own.

I would also check which Citus functions the managed service supports today, because managed services do not always give every function.

---

### Q40. Choose the shard key for ShopScale's orders. Defend it against the obvious alternatives.

> **The idea:** A shard key decides which database holds each row. Pick the value your transactions are built around.

**Short answer:**

- **Merchant ID**, because the merchant is the transaction boundary. An order, its lines and its stock reservation commit together, and merchant dashboards filter by it.
- Its weakness is skew: merchant 40017 alone is a large share of orders. So add **virtual shards** and a way out for hot tenants (Q42).
- Serve the buyer's history across merchants from a separate read model.
- Make order IDs **route themselves**, so refunds need no lookup.

**Full answer:**

A shard key is the most expensive choice in the data layer, because changing it means moving every row. Score each choice with five tests:

1. **Transaction locality:** are rows that must change together on one shard?
2. **Query locality:** do the most common queries use one shard?
3. **Even spread:** of storage and, more important, of writes **at peak**.
4. **Stability:** the key's value never changes for a row.
5. **Growth:** no hot spot on the newest data.

| Candidate | Transactions | Queries | Spread | Verdict |
|---|---|---|---|---|
| `MerchantId` | Order and stock on one shard | Checkout and merchant dashboards on one shard. Buyer history uses many | Uneven because of big merchants | **Chosen**, with a plan for unevenness |
| `CustomerId` | Stock belongs to the merchant, so every checkout crosses shards | Buyer history on one shard. Merchant reports use many | Even | Rejected: checkout is no longer atomic |
| `hash(OrderId)` | Stock crosses shards | Everything except single-row lookups uses many shards | Perfect | Rejected: perfect spread, but related data is far apart |
| `OrderDate` range | Fine | Time queries local | Every write hits the newest shard | Rejected: a hot spot by design |
| `MerchantId` then `CustomerId` | On one shard for the merchant | On one shard for both, inside a merchant | Better for huge merchants | A good second level for the busy tenant |

This unevenness makes the choice uncomfortable:

```mermaid
pie showData
  title Share of order lines by merchant, illustrative peak month
  "Merchant 40017" : 23
  "Next 20 merchants" : 22
  "Next 2,000 merchants" : 30
  "Long tail, 38,000 merchants" : 25
```

With 32 shards, an even shard holds about 3% of the load. Merchant 40017 alone would hold about 23%, close to a quarter. So the key comes with two design choices:

**Virtual shards.** Hash `MerchantId` into, for example, 4,096 **buckets**, and map buckets to real databases in a shard map. Then resharding means moving buckets, never re-hashing every row (Q41). The huge merchant gets its own bucket on its own database.

**Self-routing IDs.** Refunds and support tools have only an order ID. There are two ways to route them: an index table from `OrderId` to bucket (see the [index table pattern](#dp-sharding-index-static/h-pattern-index-table)), or put the bucket inside the ID.

ShopScale's order IDs became 64-bit values. The top 12 bits are the bucket number, followed by a time-ordered number. The bucket bits make routing free.

The time order keeps new rows at the end of the clustered index, so pages do not split.

```mermaid
flowchart TB
  Q1{"Rows that commit together<br/>share the key?"} -->|"No"| R1["Reject the key"]
  Q1 -->|"Yes"| Q2{"Top three queries<br/>include the key?"}
  Q2 -->|"No"| R2["Add a read model<br/>for the missing path"]
  Q2 -->|"Yes"| Q3{"Largest tenant under<br/>one shard's share?"}
  R2 --> Q3
  Q3 -->|"No"| R3["Virtual shards plus<br/>hot-tenant isolation"]
  Q3 -->|"Yes"| OK["Key accepted"]
  R3 --> OK
```

For the basics of shard keys and consistent hashing, see [choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) in the System Design track. This answer assumes you know them.

**What great candidates add:**
- They test the key against the **peak** spread, not the yearly average. A flash sale puts writes on one merchant in a way that a monthly chart hides.
- They name the reads that the key makes expensive, and give each a home (here, `orders-view` for buyers and the data lake for finance).
- They note that a Cosmos DB hierarchical partition key is the same idea as a managed feature. It uses `/tenantId` then `/userId`, up to three levels. The first level groups, and the second spreads.

**Red flags:**
- "Hash the order ID; it's perfectly balanced." Balance without locality means every business query must ask all shards and combine the results.
- Choosing a key that can change, such as a merchant's region or plan.
- Ignoring the huge tenant, or assuming the load will "even out".

**Interviewer follow-up:** *Merchant 40017 grows from close to a quarter to 40% of all order lines. Your shard key is now wrong. What do you do?*

**Answer:** The key is still right. What must change is how finely you split **inside** one tenant.

1. Give 40017 its own database first (a bucket move, Q41).
2. If it grows past one writer, split **inside** that tenant by a second key, such as a `CustomerId` hash. For one merchant the transaction boundary is smaller: reserving stock for one SKU (product code) does not need to lock another buyer's order.
3. Stock then needs its own design, often a reservation service with a row for each SKU, or split counters.

This is the same shape as a hierarchical key. That is why I would let the shard map have a special setting for one tenant from the first day.

**Interviewer follow-up:** *A developer suggests `CreatedAt` as the first key "because most queries are recent".*

**Answer:** Queries for recent data are a matter of **partitioning** inside a shard, not sharding across shards. If time is first in the shard key, every new write goes to the newest shard. It becomes the only busy one while the others wait.

Inside each merchant shard, partition by month, for cheap archiving and skipping of partitions. Across shards, spread by merchant.

**Interviewer follow-up:** *Where does the bucket number come from for an order made before sharding existed?*

**Answer:** From the merchant, through the same hash function, because old orders still have a `MerchantId`. The bucket inside the ID is a speed-up for new orders. For old IDs, the router uses a lookup table, filled once during the migration, keyed by old order ID.

The router must handle both kinds for as long as old IDs appear in emails, receipts and partner systems, which in practice means years.

---

### Q41. Once the order store is sharded, ShopScale runs 32 shard databases. Two are running hot and you need to move merchants between shards, online, during trading hours. Walk me through it.

> **The idea:** Moving a tenant live means copy, catch up, stop briefly, switch and block the old place.

**Short answer:** Move one **bucket** (or tenant) at a time with these steps: copy, catch up, freeze, flip, fence.

1. Copy the tenant's rows in bulk to the target.
2. Apply changes from change tracking or CDC until lag is near zero.
3. Stop that tenant's writes for a few seconds and apply the last changes.
4. Switch the shard map to a new version.
5. **Fence** (block) the old location, so routers with old information cannot write there.

Keep the source as a read-only copy for rollback for a few days, then clean up.

**Full answer:**

Think of moving a shop to a new building while it stays open. You copy the stock early and keep a list of everything sold or delivered since then. You close the door for a minute and apply the last changes. You change the street sign. You lock the old building so nobody delivers there by mistake.

The steps for one bucket:

```mermaid
sequenceDiagram
  autonumber
  participant Op as Move controller
  participant Map as Shard map
  participant Src as Source shard 3
  participant Dst as Target shard 9
  participant App as Order API pods
  Op->>Map: Mark bucket 1187 as Copying, map version 412
  Op->>Src: Read change tracking version V0, then bulk copy bucket 1187 rows
  Op->>Dst: Insert rows in key order, minimal indexes first
  loop Catch up until lag under 2 seconds for 5 minutes
    Op->>Src: Read changes since last version for bucket 1187
    Op->>Dst: Apply changes idempotently
  end
  Op->>Map: Mark bucket 1187 Frozen
  App->>Map: Refresh map, see Frozen, hold writes for bucket 1187
  Op->>Src: Read final changes, then set tenant state Moved
  Op->>Dst: Apply final changes, verify counts and checksums
  Op->>Map: Point bucket 1187 to shard 9, map version 413
  App->>Dst: Resume writes for bucket 1187
  App->>Src: Stale pod writes bucket 1187
  Src-->>App: Rejected, tenant moved, refresh map
```

Five details make this safe, not just lucky:

1. **Change capture starts before the copy.** First record the change-tracking version (or CDC LSN), then copy. Changes made during the copy are replayed. Apply them idempotently (upsert by primary key, delete by key), so replaying does no harm.
2. **Catching up is a condition you check, not a hope.** If the bucket changes faster than you can apply, you never catch up. The controller freezes only after lag stays below a limit for a fixed time. If it cannot catch up within an hour, it cancels the move.
3. **The freeze is for one bucket, and short.** Writes for that bucket wait a few seconds. The rest of the shard keeps working. Clients see an error they can retry, or a short wait.
4. **The database enforces the fence.** The source has a tenant-state row. Every write procedure (or a trigger on busy tables) checks it in the same transaction and fails with a special error if the state is `Moved`. A pod with an old map gets this error, reloads the map and retries.
5. **Check it the way the business sees it.** Count rows per table per day, take a checksum per key range, and add up order totals per day. Counts can match while amounts differ.

The life of a bucket as a set of states, including the ways back:

```mermaid
stateDiagram-v2
  [*] --> Active
  Active --> Copying: move scheduled
  Copying --> CatchingUp: bulk copy done
  CatchingUp --> CatchingUp: lag above threshold
  CatchingUp --> Active: abort, no convergence
  CatchingUp --> Frozen: lag under 2 s for 5 min
  Frozen --> Flipped: tail applied and verified
  Frozen --> Active: verification failed, unfreeze source
  Flipped --> RollbackWindow: source fenced read-only
  RollbackWindow --> Done: 72 hours clean
  RollbackWindow --> Active: reverse move if target misbehaves
  Done --> [*]
```

How other engines do the same job:

| Engine | Who moves data | What you still own |
|---|---|---|
| **Azure SQL, app sharding** | You, as above | Everything: controller, fencing, checks |
| **Elastic clusters (Citus)** | The rebalancer moves shards using logical replication, with a short write block at the end | Choosing when to run it, watching replication lag, separating huge tenants |
| **Cosmos DB** | The service splits physical partitions automatically | Nothing for splits, but a logical partition can never be split. If one key value outgrows 20 GB, you need a new partition key (Q52) |

> **Watch out!** When Cosmos DB splits a physical partition, the container's RU/s is shared between more partitions. A busy partition can end up with less throughput after the split than before. So a hot logical partition gets *worse*, not better.

**What great candidates add:**
- They give the shard map **versions** and cache it only for a short time. Routers stop (fail closed) when a fenced shard rejects them.
- They move the **smallest busy buckets first**, to learn the runbook on low-risk tenants.
- They plan for foreign keys and identity: shards use IDs that never clash (the bucket-in-ID design from Q40), so rows can move without new numbers.
- They plan for the extra log. A move makes log on the target and reads on the source. So they schedule big moves outside busy times.

**Red flags:**
- "Stop the application, copy, restart." That is not online.
- No fencing: "we'll update the config and restart the pods". Some pod will miss it.
- Verifying with row counts alone.

**Interviewer follow-up:** *The flip happened at 14:02. At 14:09 you find a pod that never reloaded its map. It has been writing bucket 1187 orders to the old shard. Your fencing trigger was missing on `dbo.OrderLines`. What now?*

**Answer:**

1. Stop the damage first. Add the trigger (or remove the API identity's write permission for that bucket's rows on the old shard, through the state check), and restart the old pod.
2. Find the difference: every row in bucket 1187 on the source changed after 14:02. These are real customer orders, so they must not be lost or doubled.
3. Replay them to the target with the same idempotent apply, checking for key conflicts. With self-routing IDs, a repeated ID means the same order.
4. Tell support which orders were affected, in case customers saw strange messages.

Afterwards, fence coverage becomes a test in the move controller. It tries to write to every table for the moved bucket on the source and expects a rejection. It runs before the bucket is marked `Done`.

**Interviewer follow-up:** *Catch-up never finishes for bucket 77 during trading hours. What can you do?*

**Answer:** Bucket 77 changes faster than you can apply changes. Choices, in order:

1. Apply in parallel by table or by key range (keeping each key's changes in order).
2. Move it at a quieter hour.
3. Split the bucket into smaller buckets and move the busier half alone.
4. Accept a longer freeze for that one tenant, agreed with the merchant in advance.

I would not freeze anyway and hope the remaining changes are few.

---

"Merchant 40017 gets its own database," says Vikram. "Then the other shops are safe."

"What do they still share?" asks the candidate.

Vikram starts to count on his fingers. He needs the second hand.

### Q42. Merchant 40017 runs a flash sale and degrades checkout for every other merchant on its shard and in the shared services. Design hot-tenant isolation.

> **The idea:** One busy tenant can slow everyone through shared parts. So separate tenants at each shared layer.

**Short answer:**

- Separate tenants at **every** shared layer, not only the database.
  - Entry (admission): rate limits and queues for each tenant.
  - Compute: its own pool for the huge merchant.
  - Data: its own shard or stamp; in Cosmos DB, a hierarchical key that spreads it.
  - Background work: low priority.
  - The **shared parts** people forget: inventory, cache, identity, reference data.
- In Azure SQL Database you cannot write your own Resource Governor rules (limits on resource use). So separating data means a separate database.
- In SQL Server or Managed Instance, Resource Governor workload groups are an extra tool.

**Full answer:**

A noisy neighbour (one heavy tenant) makes the service fail for everyone who shares something with it. The fix is a bulkhead: a wall that stops one tenant's flood reaching the others. The hard part is finding every shared room.

```mermaid
flowchart TB
  subgraph edge["Admission"]
    FD["Azure Front Door"]
    APIM["Per-tenant rate limit<br/>and queue"]
  end
  subgraph compute["Compute"]
    POOL1["Shared checkout pods"]
    POOL2["Dedicated pods<br/>merchant 40017"]
  end
  subgraph data["Data"]
    SH1["Azure SQL Database<br/>shared shard"]
    SH2["Azure SQL Database<br/>40017 stamp"]
    CDB["Azure Cosmos DB<br/>carts, tenantId then userId"]
  end
  FD --> APIM
  APIM -->|"long tail"| POOL1
  APIM -->|"40017"| POOL2
  POOL1 --> SH1
  POOL2 --> SH2
  POOL1 --> CDB
  POOL2 --> CDB
```

What each layer does for ShopScale:

| Layer | Mechanism | Engine notes |
|---|---|---|
| **Admission** (entry) | A rate limit for each merchant at the gateway, by the merchant ID in the login token. A queue for new orders smooths bursts | Protects every layer below |
| **Compute** | Its own node pool and deployment for the huge tenant's traffic | A Kubernetes topic; see the [Kubernetes and AKS track](#k8s-story) |
| **SQL data** | Its own database. In an elastic pool, set minimum and maximum vCores for each database so it cannot take the whole pool | Azure SQL Database does not let you configure Resource Governor. SQL Server and MI do, and SQL Server 2025 adds limits on tempdb space |
| **PostgreSQL data** | In elastic clusters, give the tenant its own shard and move that shard to its own server | Check which Citus isolation functions the managed service offers |
| **Cosmos DB** | A hierarchical key `/tenantId` then `/userId` spreads one tenant over many physical partitions. Priority-based execution makes background work low priority. Burst capacity absorbs short spikes | Logical partition limits still apply to each full key value |
| **Shared dependencies** | Stock reservation, product cache, session store and reference data each get their own limits | The layer people forget |

ShopScale's sharding practice broke on the last row. In a load test of a merchant 40017 sale, 40017's orders went to its own database and stayed fast. But the **shared stock reservation procedure** was still on the shared shard, and 40017's products were reserved there.

So the separation did not reach the place where the problem was.

> **War story:** A marketplace (not ShopScale) moved its biggest seller to its own database and celebrated. The next sale broke search for everyone. The seller's product updates still went through one shared indexing queue with one reader. Isolation is about the whole path of a request, not one database.

**Fairness under overload** is the other half. When the shared shard is busy, drop load from each tenant by their share, not first come, first served. If not, the tenant sending the most requests gets the most capacity, which is the wrong way round.

**What great candidates add:**
- They decide **who** gets their own system with a written rule (share of peak load, contract level, legal needs), not case by case.
- They say a dedicated stamp changes that tenant's cost per order, and finance (Ashok) should include it in the contract price.
- They test isolation with a load test that floods one tenant and watches the **others'** delay.

**Red flags:**
- "Scale up the database." That also raises the limit for the noisy tenant; the neighbours still share it.
- Isolating only the database.
- Promising Resource Governor in Azure SQL Database.

**Interviewer follow-up:** *Another merchant is almost as big as 40017 but will not pay for a dedicated stamp. What do you do?*

**Answer:** Protect everyone else from it anyway, because isolation is for the neighbours, not a bonus. It gets a strict rate limit and low priority for its background work. Its bucket moves to the least busy shared shard.

If its peak share passes the rule's limit, it moves to a shared "large merchants" stamp with fewer, bigger tenants. The business talk (pay for a dedicated stamp or accept limits) is for the account team, using the numbers I give them.

**Interviewer follow-up:** *Can you separate a hot tenant inside one Cosmos DB container without a new one?*

**Answer:** Partly. With a hierarchical key, one tenant's data spreads over physical partitions by user, so writes no longer hit one partition. These also help:

- per-partition autoscale (dynamic scaling) lets hot partitions scale on their own;
- priority-based execution limits low-priority requests first;
- burst capacity can absorb short spikes (not guaranteed).

Inside one container you cannot avoid the per-logical-partition limit for one key value, or sharing the container's throughput. For firm guarantees, only a separate container or account is a real wall.

---
## Part 2 · Forensics

Six incidents, and each time somebody already has a finger on a button. For example, "restart it" is a red flag in more than one of these answers. First find out what is waiting, and for what.

> [!WARNING]
> In a wraparound emergency, do not restart the server and do not run VACUUM FULL.

### Q43. Here is a real deadlock graph from Black Friday. Read it to me end to end, tell me the root cause, and fix it.

> **The idea:** A deadlock is a circle of sessions waiting on each other. The graph shows who held what and who waited.

**Short answer:** Read it in four passes:

1. **Victim** (who was rolled back).
2. **Processes** (what each session ran, in which isolation level, and what it waited for).
3. **Resources** (which locks, who holds them, who waits).
4. Then **draw the cycle** (the circle of waiting).

Here, checkout and the stock reservation job update the same `dbo.Inventory` rows in **opposite order**. Fix the order (sort the keys before updating), make transactions shorter, and make the victim's retry safe with an idempotency key.

With optimized locking in Azure SQL Database, the cycle appears on transaction ID (`XACT`) resources instead of key locks, but the root cause is the same.

**Full answer:**

Rahul captured it from the checkout database's Extended Events session. The next morning he repeated it on a test copy with optimized locking and RCSI turned off, because the graph is easier to read that way.

In Azure SQL Database, capture the database deadlock report event with your own Extended Events session. Or send the Deadlocks diagnostic category to Log Analytics (check the current docs for the exact setup). The graph below is shortened but looks like a real one:

```xml
<deadlock>
  <victim-list>
    <victimProcess id="process2a8" />
  </victim-list>
  <process-list>
    <process id="process2a8" spid="87" waitresource="KEY: 7:72057594046185472 (8194443284a0)"
             lockMode="U" isolationlevel="read committed (2)" logused="1240"
             transactionname="user_transaction" trancount="1">
      <executionStack>
        <frame procname="ShopScale.dbo.usp_Checkout_ReserveStock" line="41" />
      </executionStack>
      <inputbuf>Proc [Database Id = 7] Object Id = 1093578934</inputbuf>
    </process>
    <process id="process3f1" spid="112" waitresource="KEY: 7:72057594046185472 (61a06abd401c)"
             lockMode="U" isolationlevel="read committed (2)" logused="48612"
             transactionname="user_transaction" trancount="1">
      <executionStack>
        <frame procname="ShopScale.dbo.usp_Reservation_Rebalance" line="88" />
      </executionStack>
      <inputbuf>Proc [Database Id = 7] Object Id = 1157579162</inputbuf>
    </process>
  </process-list>
  <resource-list>
    <keylock hobtid="72057594046185472" dbid="7" objectname="ShopScale.dbo.Inventory"
             indexname="PK_Inventory" mode="X">
      <owner-list><owner id="process3f1" mode="X" /></owner-list>
      <waiter-list><waiter id="process2a8" mode="U" requestType="wait" /></waiter-list>
    </keylock>
    <keylock hobtid="72057594046185472" dbid="7" objectname="ShopScale.dbo.Inventory"
             indexname="PK_Inventory" mode="X">
      <owner-list><owner id="process2a8" mode="X" /></owner-list>
      <waiter-list><waiter id="process3f1" mode="U" requestType="wait" /></waiter-list>
    </keylock>
  </resource-list>
</deadlock>
```

**Pass 1, the victim.** `process2a8`, spid (session number) 87, the checkout procedure. It had used 1,240 bytes of log; the rebalance job had used 48,612. SQL Server picks the victim by `DEADLOCK_PRIORITY` first, then by cheapest rollback.

So the small checkout transaction lost. This is the worst result for the business: the customer's work was stopped to save a batch job.

**Pass 2, the processes.** Both are user transactions (`trancount="1"`) in **read committed** with locking reads, on the test copy with RCSI off. Both wait for a `U` (update) lock on a key in `PK_Inventory`. The frame line numbers show which statement in each procedure.

**Pass 3, the resources.** Two key locks on the same index (same `hobtid`), with different key hashes, so two different rows. Checkout holds an `X` (exclusive) lock on one row and wants the other. The job holds `X` on the second row and wants the first.

**Pass 4, the cycle.**

```mermaid
flowchart LR
  P1["spid 87 checkout<br/>victim"] -->|"waits for U"| K2["Inventory row<br/>SKU 552, hash 8194"]
  K2 -->|"X owned by"| P2["spid 112 rebalance job"]
  P2 -->|"waits for U"| K1["Inventory row<br/>SKU 118, hash 61a0"]
  K1 -->|"X owned by"| P1
```

To find which rows the hashes mean, use `%%lockres%%` on a restored copy, or while the rows still exist:

```sql
SELECT InventoryId, Sku, %%lockres%% AS lock_hash
FROM dbo.Inventory WITH (NOLOCK)            -- diagnostic only, never in application code
WHERE %%lockres%% IN (N'(8194443284a0)', N'(61a06abd401c)');
```

The order of events:

```mermaid
sequenceDiagram
  autonumber
  participant C as Checkout spid 87
  participant DB as dbo.Inventory
  participant J as Rebalance job spid 112
  C->>DB: UPDATE SKU 118, X lock granted
  J->>DB: UPDATE SKU 552, X lock granted
  C->>DB: UPDATE SKU 552, waits for spid 112
  J->>DB: UPDATE SKU 118, waits for spid 87
  Note over C,J: Cycle. The lock monitor detects it, about every 5 seconds by default
  DB-->>C: Error 1205, chosen as deadlock victim
  DB-->>J: SKU 118 lock granted, job continues
```

Checkout updated products in **basket order** (118, then 552). The job went through products in **warehouse shelf order** (552, then 118). Neither is wrong by itself. Together they make a circle whenever they touch the same two rows.

**The fix, in steps:**

1. **One lock order.** Both procedures update stock in rising `InventoryId` order. For checkout, this means one set-based `UPDATE` joined to a sorted table-valued parameter (a list passed as a table), or sorting before a loop.
2. **Shorter transactions.** The job reserved 400 products in one transaction. Batches of 50, committed separately, hold far fewer locks for far less time.
3. **Priority.** Put `SET DEADLOCK_PRIORITY LOW` in the job. If a circle still happens, the batch loses, not the customer.
4. **Safe retry.** Checkout retries error 1205 (deadlock) up to three times with random delays. The retry is safe because the order has an idempotency key (see [how an idempotency key works](#services-resilience/h-how-an-idempotency-key-works)).

**On Azure SQL Database**, optimized locking (TID locking plus lock after qualification) is always on, and RCSI is on by default. Row locks are released after each row is changed; only the transaction ID lock is held to the end.

This removes many reader and writer deadlocks. But **two writers that update the same two rows in opposite order still deadlock**, because each waits for the other's transaction ID. The graph then shows `XACT` wait resources instead of `KEY` (shape only, check the current docs).

You read it the same way and fix it the same way.

**What great candidates add:**
- They notice who was chosen as victim and fix it with `DEADLOCK_PRIORITY`, because the business cares which side loses.
- They look at **every** deadlock of the past week, grouped by pair of procedures, not only the one in the email. One pattern usually explains most.
- They say the frame line numbers and `sqlhandle` let you get the exact statement from the plan cache or Query Store.

**Red flags:**
- "Add `NOLOCK`." It does not change writers' locks, and it reads uncommitted data.
- "Turn on retries" without fixing the lock order. Retries hide the circle and multiply the load.
- Reading only the victim's statement.

**Interviewer follow-up:** *Another graph has only one spid, shown as both owner and waiter, with resources called `exchangeEvent`. What is that?*

**Answer:** It is an **intra-query parallelism deadlock** (inside one query). The threads of one parallel plan wait on each other through exchange operators (steps that pass rows between threads). SQL Server solves it by making one thread wait, or by failing the query.

It is a plan problem, not a lock-order problem in the application. Look for a parallel merge join or an order-preserving exchange on skewed data. Fixes:

- a better index, so the plan needs no parallel sort;
- a `MAXDOP` hint for that query through a Query Store hint;
- up-to-date statistics, so the estimates stop pushing the optimizer to a big parallel plan.

**Interviewer follow-up:** *Why do reader-writer deadlocks happen every night on the on-premises warehouse, but almost never in Azure?*

**Answer:** The default settings differ. On premises, read committed uses **locking** reads. So readers take shared locks and can deadlock with writers.

The classic case is a key lookup. The reader holds `S` (shared) on the non-clustered index and wants the clustered row. The writer holds `X` on the clustered row and wants to update the non-clustered index.

In Azure SQL Database, with RCSI, readers take no shared locks, and optimized locking makes writers hold less. The on-premises fix is to turn on RCSI after testing tempdb version store space (Q47), or to make the reader's index covering so it needs no lookup.

**Interviewer follow-up:** *The deadlock rate is low, 20 a day. Product says ignore it. Do you?*

**Answer:** I check what each one costs. Twenty retried checkouts with idempotency do no harm. Twenty failed checkouts that the client does not retry are twenty lost orders and twenty angry customers a day.

I also check the trend. Deadlocks grow roughly with the square of the number of users at once, so 20 on a normal day can be 2,000 on Black Friday. The fix here is cheap, so I would release it.

---

### Q44. 14:05 on Black Friday. Checkout p99 jumps from 250 ms to 9 seconds. CPU is at 30%, there are no deadlocks, and wait statistics are full of `LCK_M_U`. Diagnose it live.

> **The idea:** Low CPU with many lock waits means sessions are queueing. Find the one at the front of the line.

**Short answer:**

- It is a **blocking chain** (sessions waiting on each other in a line).
- Find the **head blocker**: the session that blocks others but is not blocked itself. See what it holds and what it is doing.
- The usual cause is a **sleeping session with an open transaction**: code started a transaction, updated stock, then made a slow HTTP call before commit.
- Decide whether to kill it (and how long its rollback will take).
- Then fix the root cause: no remote calls inside transactions, smaller batches, and a timeout for idle transactions.

**Full answer:**

Low CPU plus lock waits means sessions are not working; they are **waiting in line**. Kiran's dashboard shows hundreds of waiting requests. The job is to find the one at the front.

```sql
WITH blockers AS (
  SELECT r.session_id, r.blocking_session_id, r.wait_type, r.wait_time,
         r.wait_resource, t.text AS running_sql
  FROM sys.dm_exec_requests AS r
  CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) AS t
  WHERE r.blocking_session_id <> 0
)
SELECT s.session_id AS head_blocker, s.status, s.open_transaction_count,
       s.last_request_end_time, s.program_name, s.host_name,
       ib.event_info AS last_statement,
       (SELECT COUNT(*) FROM blockers b WHERE b.blocking_session_id = s.session_id) AS directly_blocked
FROM sys.dm_exec_sessions AS s
CROSS APPLY sys.dm_exec_input_buffer(s.session_id, NULL) AS ib
WHERE s.session_id IN (SELECT blocking_session_id FROM blockers)
  AND s.session_id NOT IN (SELECT session_id FROM blockers);
```

The result: session 233, `status = sleeping`, `open_transaction_count = 1`. Its last request ended 41 seconds ago, and its last statement was an `UPDATE dbo.Inventory`. A sleeping session with an open transaction does **nothing**, but holds locks that 600 others need.

```mermaid
flowchart TB
  H["spid 233 sleeping<br/>open transaction, 41 s"] --> A["spid 301 checkout<br/>LCK_M_U on Inventory"]
  H --> B["spid 318 checkout<br/>LCK_M_U on Inventory"]
  H --> C["spid 402 stock sync<br/>LCK_M_IX on Inventory"]
  A --> D["spid 455 checkout<br/>waits behind 301"]
  C --> E["spid 470 to 520<br/>51 sessions queued"]
```

What session 233 was doing, from the code:

```mermaid
sequenceDiagram
  autonumber
  participant API as Checkout API
  participant SQL as Azure SQL Database
  participant PSP as Payment provider
  API->>SQL: BEGIN TRAN, UPDATE Inventory for 3 SKUs
  SQL-->>API: Locks held until commit
  API->>PSP: Authorise card over HTTP
  Note over PSP: Provider slow under Black Friday load, 30 to 40 s
  PSP-->>API: Authorised
  API->>SQL: INSERT Order, COMMIT
  Note over API,SQL: Every checkout for those SKUs waited the whole 40 s
```

The design treated an HTTP call as part of the database transaction. Under normal load, the payment provider answered in 300 ms and nobody noticed. On Black Friday it took 40 seconds, and the locks were held just as long.

**The decision now.** Killing session 233 releases the locks but rolls back its work, and the client may then retry. **Accelerated Database Recovery** (always on in Azure SQL Database) makes rollback almost instant. It goes back using the persistent version store instead of undoing log records one by one.

On a SQL Server without ADR, a long transaction can take as long to roll back as it took to run. `KILL 233 WITH STATUSONLY` shows the estimate. Here the transaction is small and new: kill it and watch the line clear.

**Root-cause fixes:**

1. **Reserve, then call, then confirm.** Reserve stock in a short transaction with a reservation row and an expiry time, and commit. Call the provider outside any transaction. Then confirm or release in a second short transaction. This is a tiny saga (see [compensating transactions](#dp-saga/h-pattern-compensating-transaction)).
2. **Timeouts that fit the business.** The provider call gets a 5-second timeout and a circuit breaker (stops calling a failing service for a while).
3. **Lock escalation.** The stock-sync job in the same chain updated 8,000 rows in one statement. Past about 5,000 locks on one object, SQL Server tries to escalate to a table lock, which would have blocked every checkout. Keep batches below that limit. Optimized locking also keeps far fewer row locks during a transaction.
4. **Alert on the pattern, not the symptom:** any session with an open transaction that sleeps for more than 10 seconds.

For the same problem on PostgreSQL, use `pg_stat_activity` (look for `state = 'idle in transaction'`) and `pg_blocking_pids(pid)`. Nisha sets `idle_in_transaction_session_timeout` on the ledger, so the server ends an abandoned transaction.

**What great candidates add:**
- They know blocking grows **faster than traffic**. Lock hold time multiplied by arrival rate gives the queue length, so doubling traffic can more than double waiting (see [Little's Law](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn)).
- They save evidence **before** killing: the input buffer, locks from `sys.dm_tran_locks`, and the host and program name. Then the incident review has facts.
- They check if the blocker is a person. An engineer's query window with an uncommitted transaction looks just like this.

**Red flags:**
- Restarting the database to "clear locks".
- Killing every blocked session instead of the head blocker.
- "Use `NOLOCK` on the checkout reads." The waits are for update locks.

**Interviewer follow-up:** *You kill the head blocker on the on-premises warehouse. It stays in `KILLED/ROLLBACK` for 25 minutes, still blocking. What now?*

**Answer:** You cannot make a classic rollback much faster. Restarting the server makes it worse, because recovery must finish the rollback before the database comes online. Then everything is down, not only blocked.

Tell people the estimate from `KILL ... WITH STATUSONLY`, send what you can away from the blocked tables, and wait. The real fix is prevention.

Turn on Accelerated Database Recovery on the SQL Server (2019 and later), after testing the size of its persistent version store, and stop long transactions from existing.

**Interviewer follow-up:** *The load test at 500 requests a second showed no blocking. Production at 1,000 a second broke down. Why did the test miss it?*

**Answer:** Three reasons:

1. The test replaced the payment provider with a fake that answered in 50 ms, so locks were held only very briefly.
2. The test spread purchases over 50,000 products. A real sale focuses on a few busy products, so locks really clash.
3. Queues grow faster than load near the limit.

A useful load test uses a realistic spread of products, adds provider delay, and reports lock wait time per second, not only throughput.

**Interviewer follow-up:** *Should every connection set `LOCK_TIMEOUT`?*

**Answer:** Not without thought. A lock timeout turns waiting into an error. If every client retries at once, you have swapped a queue for a retry storm.

It is useful in two places. One is DDL and maintenance, so a schema change gives up instead of making everyone queue behind it (Q49). The other is reads where speed matters and there is a backup answer. For checkout, a short command timeout plus idempotent retry with growing delays is cleaner.

---

"600 requests are waiting," says Kiran. "Do I end them all?"

"Then 600 new ones come," says the candidate. "I'm looking for the one that isn't waiting."

"That one is asleep."

"Yes. With its hand on the door handle."

### Q45. On Tuesday at 03:10 an automatic statistics update fires on `dbo.Orders`. By 03:20, CPU is at 100% and checkout search takes 30 seconds. Nothing was deployed. Triage and fix it.

> **The idea:** A statistics update can throw away a good plan. The next plan may be built from unusual values.

**Short answer:**

- A statistics update removes saved plans. The **next compile** saw unusual parameter values (merchant 40017), or used a histogram that misses the newest data. It built a plan that is very bad for everyone else.
- Triage (first response) with **Query Store**: find the query that got worse, compare the old and new plans, and **force the last good plan**. In Azure, automatic plan correction may already have done this.
- Then fix it for good. Use PSP optimization at compatibility level 160 or higher, a Query Store hint, or a better index. Or use statistics that are sampled the same way each time.

**Full answer:**

The night, rebuilt from Query Store and the statistics details:

```mermaid
timeline
  title Tuesday plan regression, reconstructed
  03.10 : Auto update statistics on IX_Orders_MerchantId_Status_CreatedAt, sampled
  03.10 : Cached plans for the search query invalidated
  03.11 : First compile uses MerchantId 40017, about 600,000 open orders
  03.11 : Optimiser picks a scan with a hash join and a big memory grant
  03.12 : Small merchants reuse the giant plan, each scanning millions of rows
  03.20 : CPU at 100 percent, search p99 at 30 seconds
  03.26 : Plan forced back to the seek plan, CPU drops within a minute
```

This is Amit's search query from the month-2 crisis, back again. The query did not change; the **moment it was compiled** did. A statistics update removes plans that depend on it.

So the first parameter that arrives after an update decides the plan for everyone until the next recompile. It is not Amit's fault. The ORM made a sensible parameterised query, and the defaults did the rest.

Respond in this order:

```mermaid
flowchart TB
  S["CPU 100 percent,<br/>nothing deployed"] --> Q["Query Store: top CPU<br/>last hour vs last week"]
  Q --> M{"Same query_id,<br/>new plan_id?"}
  M -->|"Yes"| F["Force last good plan"]
  M -->|"No"| O["Look elsewhere:<br/>volume, blocking, new query"]
  F --> V["Verify CPU and p99<br/>within minutes"]
  V --> R["Root cause:<br/>stats, sniffing, ascending key"]
  R --> D["Durable fix, then<br/>unforce on purpose"]
```

```sql
-- Which plans has this query had, and how did each perform in the last 24 hours?
SELECT p.query_id, p.plan_id, p.is_forced_plan,
       SUM(rs.count_executions) AS execs,
       AVG(rs.avg_cpu_time) / 1000.0 AS avg_cpu_ms,
       MAX(rs.last_execution_time) AS last_seen
FROM sys.query_store_plan AS p
JOIN sys.query_store_runtime_stats AS rs ON rs.plan_id = p.plan_id
WHERE p.query_id = 48213
  AND rs.last_execution_time > DATEADD(hour, -24, SYSUTCDATETIME())
GROUP BY p.query_id, p.plan_id, p.is_forced_plan
ORDER BY avg_cpu_ms DESC;

-- Stabilise: force the plan that was good yesterday
EXEC sys.sp_query_store_force_plan @query_id = 48213, @plan_id = 902;

-- Did automatic plan correction already act?
SELECT reason, score, JSON_VALUE(state, '$.currentValue') AS state, details
FROM sys.dm_db_tuning_recommendations;
```

In Azure SQL Database, automatic plan correction is `FORCE_LAST_GOOD_PLAN = ON` by default. So the engine may force the old plan itself after it sees the slowdown. A newer option, `FORCE_LAST_GOOD_PLAN_EXTENDED_CHECK`, checks longer before it decides (check the current docs for its behaviour). Do not assume either one acted. Check.

**Separate the possible causes:**

| Cause | Evidence | Durable fix |
|---|---|---|
| **Parameter sensitivity** | Estimated rows fit 40017, but most calls have very few actual rows | PSP optimization (compatibility level 160 or higher) keeps several plans for one statement; or a Query Store hint |
| **Ascending key** (values only go up) | Recent dates past the histogram's last step, estimated as 1 row | Update statistics more often on the busy index. Newer row estimators help. Filtered statistics on recent data |
| **Sampling noise** | Each automatic update samples differently, so plans change on different nights | `UPDATE STATISTICS ... WITH FULLSCAN, PERSIST_SAMPLE_PERCENT = ON` in a maintenance window |
| **Optional parameters** | `WHERE (@x IS NULL OR col = @x)` patterns | Rewrite, or OPPO in SQL Server 2025 for the on-premises servers |

```sql
-- A durable, code-free fix for one query while the real fix is built
EXEC sys.sp_query_store_set_hints @query_id = 48213,
     @query_hints = N'OPTION (OPTIMIZE FOR (@MerchantId UNKNOWN))';
```

**What great candidates add:**
- They **make things stable first, then diagnose**. Forcing a known good plan is fast and can be undone. Rewriting the query at 03:15 is neither.
- They treat a forced plan as **debt** (something to fix later). It is written down, owned and reviewed. This is because a forced plan slowly stops being the best as data changes, with no warning.
- They ask why the alert came 10 minutes late. CPU alerts should page someone at a steady 90%, and Query Store slowdowns should be on a dashboard.

**Red flags:**
- "Clear the plan cache" (`DBCC FREEPROCCACHE`) on a busy server. All queries recompile at once, and the next sniff might be just as bad.
- "Turn off auto-update statistics." Then every plan slowly gets worse instead.
- Adding `OPTION (RECOMPILE)` to a query that runs 2,000 times a second without checking compile CPU.

**Interviewer follow-up:** *You forced plan 902 at 03:26. At 09:00 the query is slow again, and `is_forced_plan` is still 1. What happened?*

**Answer:** Forcing can fail at compile time without any warning. Check `last_force_failure_reason_desc` and `force_failure_count` in `sys.query_store_plan`. Common reasons:

- the plan uses an index that was dropped, renamed or rebuilt differently (`NO_INDEX`);
- a schema change made the plan invalid.

When forcing fails, the optimizer builds a new plan, which may be the bad one again. Here, a 06:00 index job had rebuilt the index with a new name. Fix the name, force the plan again, and review index changes against forced plans.

**Interviewer follow-up:** *What is the PostgreSQL version of this incident, on the ledger?*

**Answer:** The closest is the **generic plan switch**. A prepared statement uses custom plans for its first five runs. Then it may switch to a generic plan if that looks no worse on average, which can be very bad for uneven values.

Find it with `pg_stat_statements` and `auto_explain`. Fix it with `plan_cache_mode = force_custom_plan` for that role or statement, better extended statistics, or the `pg_hint_plan` extension where available. PostgreSQL 19 adds `pg_plan_advice` and `pg_stash_advice` for stable plans.

But on flexible server, 19 is still a preview in one region, so I would not plan production fixes around it yet. Also, since PostgreSQL 18, `pg_upgrade` keeps planner statistics, which removes a classic slowdown after upgrades.

---

### Q46. Nisha's ledger server logs: "WARNING: database "payments" must be vacuumed within 38,000,000 transactions." It's 03:00. Triage it.

> **The idea:** PostgreSQL is running out of usable transaction IDs. Find what stops cleanup, then let vacuum freeze old rows.

**Short answer:**

- This is a **transaction ID wraparound** warning.
- PostgreSQL's 32-bit transaction IDs give about 2 billion transactions of room. With 40 million left it warns. With 3 million left it **refuses new write transactions**.
- Do not restart, and do not run `VACUUM FULL`.
- Find what **holds back the xmin horizon**: a long transaction, an abandoned prepared transaction, an old replication slot, or a standby's feedback. Remove it.
- Then run `VACUUM (FREEZE)` on the oldest tables, with speed limits turned off.
- Afterwards, set alerts on age long before the warning.

**Full answer:**

Picture a round ticket counter with about 4 billion numbers. PostgreSQL can tell "older" from "newer" only within half a circle. **Freezing** marks old rows as "visible to everyone forever", so their number no longer matters.

Vacuum does the freezing. If it cannot keep up, the counter goes all the way round and old rows would look like future rows. So PostgreSQL stops writes before that happens.

First, measure:

```sql
-- Which database, and how close?
SELECT datname, age(datfrozenxid) AS xid_age, mxid_age(datminmxid) AS multixact_age
FROM pg_database ORDER BY xid_age DESC;

-- Which tables hold the database back?
SELECT c.oid::regclass AS table_name, age(c.relfrozenxid) AS xid_age,
       pg_size_pretty(pg_total_relation_size(c.oid)) AS size
FROM pg_class c
WHERE c.relkind IN ('r', 't', 'm')
ORDER BY age(c.relfrozenxid) DESC LIMIT 15;
```

Then find what stops freezing. Vacuum can freeze only rows older than the oldest snapshot that anyone still needs:

```mermaid
flowchart TB
  X["xmin horizon stuck<br/>vacuum cannot freeze"] --> A["Long transaction<br/>pg_stat_activity backend_xmin"]
  X --> B["Abandoned prepared transaction<br/>pg_prepared_xacts"]
  X --> C["Stale replication slot<br/>pg_replication_slots xmin"]
  X --> D["Standby with<br/>hot_standby_feedback"]
  A --> F["End it, after<br/>checking with the owner"]
  B --> G["COMMIT PREPARED or<br/>ROLLBACK PREPARED"]
  C --> H["Drop the slot,<br/>the consumer must resync"]
  D --> I["Cancel the long<br/>standby query"]
```

```sql
SELECT pid, usename, state, xact_start, backend_xmin, left(query, 80) AS query
FROM pg_stat_activity WHERE backend_xmin IS NOT NULL ORDER BY age(backend_xmin) DESC LIMIT 5;

SELECT gid, prepared, owner FROM pg_prepared_xacts ORDER BY prepared;

SELECT slot_name, slot_type, active, xmin, catalog_xmin FROM pg_replication_slots;
```

At ShopScale, in month 4, Nisha's alert at an age of 1 billion caught this about eight days before the warning would appear. The `payments` database was at 1.23 billion. There were two holders:

- A finance report session had been idle in a `REPEATABLE READ` transaction for **11 days**, holding the xmin horizon.
- A **logical replication slot**, `cdc_trial`, left from a change capture test in month 2, was inactive and holding 41 GB of WAL.

Nisha checked with the owners, ended the session and dropped the slot. Then freezing could continue.

Then freeze, oldest first:

```sql
SET maintenance_work_mem = '2GB';
SET vacuum_cost_delay = 0;            -- this session only: go as fast as IO allows
VACUUM (FREEZE, VERBOSE) ledger.entries;
-- watch progress from another session
SELECT relid::regclass, phase, heap_blks_scanned, heap_blks_total FROM pg_stat_progress_vacuum;
```

Since PostgreSQL 14, a table older than `vacuum_failsafe_age` (1.6 billion by default) puts vacuum into **failsafe** mode. It skips index cleanup and ignores cost delays, to freeze as fast as possible. That helps, but it does not remove whatever holds the horizon.

If it passes the 3-million line, the database accepts only read-only transactions. Current PostgreSQL docs say to run `VACUUM` normally as a superuser or table owner. Single-user mode is no longer the advised way.

On Azure flexible server you do not get superuser or single-user mode anyway. So a member of `azure_pg_admin` or the table owner runs the vacuums. At the same time, you open a support case (check the current docs for details of the managed service).

```mermaid
gantt
  title Ledger wraparound triage, 03:00 onwards
  dateFormat HH:mm
  axisFormat %H:%M
  section Diagnose
  Measure ages and find holders :a1, 03:00, 15m
  Confirm slot owner and drop slot :a2, after a1, 20m
  section Freeze
  Vacuum ledger.entries first :b1, after a2, 90m
  Vacuum remaining tables by age :b2, after b1, 120m
  section Prevent
  Alerts on age and slot lag :c1, after a2, 30m
```

**Prevention** is the real answer:

- alert at an age of 500 million and page someone at 1 billion;
- alert on any replication slot inactive for more than an hour;
- set `max_slot_wal_keep_size`;
- set `idle_in_transaction_session_timeout`;
- tune autovacuum for each busy table (lower `autovacuum_vacuum_scale_factor`, higher worker cost limit).

Partitioning helps a lot: old partitions are frozen once and never touched again.

**What great candidates add:**
- They check **multixact** age as well as XID (transaction ID) age. Heavy use of row locks like `SELECT ... FOR SHARE`, or of foreign keys, can push multixact IDs towards their own wraparound.
- They check **every database** on the server, even unused ones, because `datfrozenxid` is for each database, and an old unused database can reach the same limit.
- They estimate time honestly from table sizes and measured vacuum speed, and give a range.

**Red flags:**
- "Restart PostgreSQL." This freezes nothing.
- "Run `VACUUM FULL`." It rewrites the table under an exclusive lock and takes far longer.
- Dropping a replication slot without telling the owner of the reader (they will need a full copy again).

**Interviewer follow-up:** *Vacuum ran for an hour but `age(datfrozenxid)` barely moved. Why?*

**Answer:** There are four likely reasons.

1. Something still holds the horizon (check all four sources again, including standbys).
2. Vacuum froze the big table, but the database age is the **smallest** across tables. Another table, often a TOAST table (storage for large values) or a forgotten one, is older.
3. It is multixact age, not XID age.
4. Vacuum is running, but a session cost limit that you did not change slows it.

Run the per-table query again, sorted by age, including TOAST tables.

**Interviewer follow-up:** *The CFO wants payments working again in 10 minutes. Can you promise that?*

**Answer:** No, and I would say so. I would say what I can promise: reads work, and writes return when the oldest tables are frozen. From the speed so far, that is 60 to 90 minutes.

Meanwhile, payments can queue at the API (accepted now, processed later) if the payments service supports it. A false 10-minute promise turns one incident into two.

---

### Q47. Storage used on ShopScale's Azure SQL order database jumps 400 GB in six hours, and the on-premises warehouse's tempdb fills up the same night. Find out why.

> **The idea:** Fast storage growth on both sides points to old row versions. A long transaction is keeping them.

**Short answer:**

- Both point to **row versions that cannot be cleaned up**.
- In Azure SQL Database, Accelerated Database Recovery is always on. So versions live in the **persistent version store (PVS)** inside the user database. A long or abandoned transaction stops cleanup.
- On the on-premises SQL Server without ADR, RCSI keeps versions in **tempdb**. So a long snapshot reader makes tempdb grow.
- Find the oldest active transaction, end it, let cleanup catch up, and add alerts.
- Also check tempdb growth from **spills**. It looks similar but has a different fix.

**Full answer:**

Row versioning is like keeping old drafts so readers can see the document as it was. You can shred a draft only when nobody is still reading it. One reader who never leaves stops all shredding.

```mermaid
flowchart LR
  W["Writers update<br/>Orders rows"] --> V["Old row versions<br/>kept for readers"]
  V --> C{"Older than the<br/>oldest active transaction?"}
  C -->|"Yes"| CL["Cleaner removes them"]
  C -->|"No"| G["Versions pile up"]
  T["One open transaction<br/>started 6 hours ago"] --> C
  G --> AZ["Azure SQL: PVS grows<br/>in the user database"]
  G --> OP["On-premises RCSI:<br/>tempdb version store grows"]
```

**Azure SQL Database, the PVS.**

```sql
SELECT DB_NAME(database_id) AS db,
       persistent_version_store_size_kb / 1024 / 1024 AS pvs_gb,
       oldest_active_transaction_id, oldest_transaction_begin_time,
       current_aborted_transaction_count
FROM sys.dm_tran_persistent_version_store_stats
WHERE database_id = DB_ID();

SELECT s.session_id, s.status, s.program_name, s.host_name, at.transaction_begin_time
FROM sys.dm_tran_active_transactions AS at
JOIN sys.dm_tran_session_transactions AS st ON st.transaction_id = at.transaction_id
JOIN sys.dm_exec_sessions AS s ON s.session_id = st.session_id
ORDER BY at.transaction_begin_time;
```

The oldest transaction started 6 hours earlier. Someone ran a data-fix script from a query window with `BEGIN TRAN`, checked the result, and went home without committing. It held no locks that anyone needed, so no blocking alert fired. But it kept every version written since.

Ending it (after checking with the person who ran it) lets the background cleaner work. Cleanup happens in the background, so space returns over minutes or hours, not at once. Check the current docs for the procedure that starts PVS cleanup by hand.

**On-premises warehouse, tempdb.**

```sql
SELECT SUM(version_store_reserved_page_count) * 8 / 1024 AS version_store_mb,
       SUM(user_object_reserved_page_count) * 8 / 1024 AS user_objects_mb,
       SUM(internal_object_reserved_page_count) * 8 / 1024 AS internal_objects_mb
FROM tempdb.sys.dm_db_file_space_usage;

SELECT TOP (5) session_id, transaction_id, elapsed_time_seconds
FROM sys.dm_tran_active_snapshot_database_transactions
ORDER BY elapsed_time_seconds DESC;
```

```mermaid
pie showData
  title Warehouse tempdb at 02:40, GB, illustrative
  "Version store" : 310
  "Internal objects, sorts and hashes" : 85
  "User temp tables" : 22
  "Free" : 3
```

Here the version store was the largest part. The team turned on RCSI on the warehouse after the Q43 deadlocks (the right step), and a seven-hour finance extract was reading under it. Every update during those seven hours kept its old version.

If **internal objects** had been the largest part, the cause would be **spills**. These are sorts and hash joins that got too little memory because of bad estimates, so they write to tempdb. There you fix the estimate (statistics, indexes, Q45), not the version store.

**Fixes:**

1. An alert when the oldest active transaction is older than 30 minutes, in every database, with the session's host and program.
2. Move long reports off the primary: named replicas in Hyperscale, or a snapshot copy for finance.
3. On SQL Server 2025, tempdb space resource governance can limit how much tempdb a workload group uses, so one report cannot fill it for everyone.
4. Size tempdb for RCSI on purpose, with alerts at 70% and 85%.

**What great candidates add:**
- They know the version store **moves with ADR**: tempdb without it, the user database with it. Many engineers look in tempdb on Azure and find nothing.
- They check readable secondaries too. On some setups, long queries on replicas can also block cleanup (check the current docs for your tier).
- They treat "an open transaction in a query window" as a process problem. Allow production writes only through a tool that ends idle transactions, or through reviewed scripts.

**Red flags:**
- "Shrink the database." The space is used by live versions. Shrinking does nothing useful and fragments indexes.
- "Turn off RCSI." That brings back the reader and writer deadlocks.
- Restarting SQL Server to empty tempdb without knowing what filled it.

**Interviewer follow-up:** *You ended the transaction 20 minutes ago. PVS is still 400 GB and storage is at 92% of the maximum size. What now?*

**Answer:** Cleanup takes time. The risk is reaching the maximum size first, and then writes fail.

1. If the tier allows it, raise the maximum size now as a temporary buffer. This can be undone.
2. Check that nothing else is now the oldest transaction (`oldest_active_transaction_id` should have changed).
3. Check `current_aborted_transaction_count`: versions from cancelled transactions also need cleaning.
4. Watch `pvs_gb` go down.

Do not shrink afterwards; the space will be used again.

**Interviewer follow-up:** *Why did the blocking alert not catch an idle transaction holding the version store?*

**Answer:** Because it blocked nobody. It had updated only a few rows in a table nobody else used. Blocking alerts measure waiting sessions. Version store problems are measured by the **age** of transactions. You need both alerts: "sessions are waiting" and "the oldest open transaction is too old".

---

### Q48. During merchant 40017's flash sale, Cosmos DB returns 429s on 23% of requests. Total RU usage is only 18% of what's provisioned. Explain it and fix it.

> **The idea:** A container can show low total use while one partition is full. The limit applies to each partition.

**Short answer:**

- Throughput is set for each container but **enforced for each physical partition**. A single **logical partition** cannot go above about 10,000 RU/s.
- Low total use with many 429s means a **hot partition**. Here, the catalogue item for the sale product, keyed by `/merchantId`, gets tens of thousands of point reads a second on one logical partition. Retries made it worse.
- Fix the shape of the traffic: cache the hot item, or copy it across several keys. Stop retries from multiplying and run background work at low priority. Only then talk about RU/s.

**Full answer:**

The number that matters is not total RU. It is **Normalized RU Consumption** split by partition key range. Kiran's chart showed the range with merchant 40017 at 100% and the rest at about 15%. The average said 18%. So the message "we're nowhere near capacity" in the incident channel was true but useless.

```kusto
// Which logical partitions burned the RUs? (resource-specific tables, shape only)
CDBPartitionKeyRUConsumption
| where TimeGenerated > ago(1h) and CollectionName == "products"
| summarize TotalRU = sum(RequestCharge) by PartitionKey, bin(TimeGenerated, 1m)
| top 10 by TotalRU desc

// How are 429s spread across operations?
CDBDataPlaneRequests
| where TimeGenerated > ago(1h) and StatusCode == 429
| summarize Throttled = count() by OperationName, CollectionName
```

The result: in Vivek's first 12-container design, the `products` container was partitioned by `/merchantId`. So every read of 40017's sale page went to **one** logical partition. A point read of a 1 KB item costs about 1 RU.

So 50,000 page views a second need about 50,000 RU/s from a partition that can serve about 10,000.

```mermaid
pie showData
  title RU per second on the hot partition at 12:04, illustrative
  "Sale item point reads" : 7600
  "Abandonment job cross-partition query" : 1500
  "Price updates" : 600
  "Everything else" : 300
```

Then the retries multiplied the load:

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant API as Catalogue API
  participant SDK as Cosmos DB SDK
  participant P as Hot partition
  B->>API: GET sale item
  API->>SDK: ReadItem
  SDK->>P: Read
  P-->>SDK: 429, retry after 40 ms
  SDK->>P: Retry, up to the SDK limit
  P-->>SDK: 429 again
  SDK-->>API: Throws after retries run out
  API->>SDK: App-level retry policy, 3 more attempts, each with SDK retries inside
  B->>API: User presses refresh
  Note over B,P: One page view became dozens of requests on the partition that was already full
```

The .NET SDK already retries 429s by itself and obeys the server's `x-ms-retry-after-ms`. An application retry policy around it multiplies the attempts. The front end refreshing on error adds a third layer.

**Fixes, biggest effect first:**

1. **Do not read the same item 50,000 times a second from the database.** Cache the sale item. Use Azure Managed Redis, or an in-memory cache that lives 2 seconds. Or use the Cosmos DB integrated cache through a dedicated gateway. Prices change once a minute, so a 2-second old read is fine.
2. **Spread busy read-only items.** For known busy items, write N copies with keys that end in different suffixes, and read one at random. This is the read version of a split counter.
3. **Stop retries multiplying.** Keep only one retry layer. Let the SDK retry with its limits and remove the application retry on 429. Fail fast with a cached backup answer.
4. **Priority.** Mark the abandoned-cart job and other background work as **low priority** (priority-based execution is GA, but not on serverless), so they are limited first.
5. **Fix the key.** The catalogue moves from `/merchantId` to `/productId` in the new `catalog` container. Use the GA partition key change or a copy into a new container (Q52).
6. **Only then, RU/s.** Burst capacity can absorb short spikes from unused capacity, but it is not guaranteed. Per-partition autoscale helps when busy partitions are uneven. Neither raises the limit of one logical partition.

> **Watch out!** Raising the container from 40,000 to 200,000 RU/s during the incident would cost real money and fix nothing for one logical partition. It might even start partition splits that move throughput around in the middle of the sale.

**What great candidates add:**
- They say a **small** 429 rate (a few percent, retried with success) is healthy at full use. Alert on requests that still fail after retries, and on delay, not on raw 429 counts.
- They split 429s by substatus code, because different substatus codes mean different things (check the current docs for the codes).
- They link the hot item to the business. The sale page is the most valuable page of the day, so it gets a fixed backup copy at the CDN.

**Red flags:**
- "Increase RU/s" as the first and only step.
- Not knowing the 10,000 RU/s per logical partition limit.
- Adding more retries.

**Interviewer follow-up:** *Would turning on multi-region writes spread the load?*

**Answer:** For reads, adding read regions and setting preferred regions spreads traffic by location. This helps if users are also spread out. For one hot logical partition, every region has the same partition limit, and writes are copied to every region, so write load does not go down at all. It helps delay and availability, not hot partitions.

**Interviewer follow-up:** *After the cache was added, 429s stopped. But carts now show old prices for a few seconds after a price change. Product is unhappy.*

**Answer:** That is the delay we chose; now say it clearly. The cart must **calculate the price again at checkout** from the source of truth, so an old display never becomes a wrong charge. For the display, clear the cache from the change feed when a price changes.

Then the delay is close to the change feed delay. Show "price updated" if the checkout price differs. Product agrees: "displayed prices can lag by up to 5 seconds; charged prices never do".

---

## Part 3 · Migrations

On an empty table, all of this is easy. For example, a new name for a column is one line of SQL. With 2 billion rows and shoppers in the checkout, it takes weeks, and you must be able to stop after every step.

> [!IMPORTANT]
> Always plan the way back before you switch.

### Q49. Rename `dbo.OrderLines.Price` (`money`) to `UnitPriceUsd` (`decimal(19,4)`), and split the fulfilment columns out of `dbo.OrderLines` into a new table. The table has 2 billion rows. Zero downtime.

> **The idea:** Never change a live column in one step. Add the new form, copy, switch, then remove the old.

**Short answer:** Use **expand, migrate, contract**. Release each phase separately so you can undo it.

1. Add the new column and table (a metadata-only change).
2. Release code that writes both the old and new forms.
3. Backfill (copy old data) in small batches that can resume, slowed when log or replica lag grows.
4. Check the data.
5. Switch reads with a feature flag.
6. Stop writing the old form.
7. Weeks later, drop the old columns.

Every DDL (schema change) statement runs with a short lock timeout, so it can never make the whole table queue behind it.

**Full answer:**

The month-8 crisis was one EF Core `AlterColumn` on `dbo.Orders.CustomerEmail`. It dropped an index, then ran an `UPDATE` on all 400 million rows before `ALTER COLUMN ... NOT NULL`.

This work grows with data size and runs under a schema-change lock. So writes stopped for 12 minutes. Even a **fast** DDL waits for a schema lock behind any running query, and then every new query waits behind the DDL.

It is this lock queue, not the DDL itself, that takes production down.

```mermaid
stateDiagram-v2
  [*] --> Expand
  Expand --> DualWrite: UnitPriceUsd and OrderLineFulfilment exist
  DualWrite --> Backfill: release N plus 1 writes both shapes
  Backfill --> Verify: watermark reaches max OrderLineId
  Verify --> ReadNew: counts and checksums match
  ReadNew --> StopOldWrites: flag on for 2 weeks, no errors
  StopOldWrites --> Contract: no readers of old columns
  Contract --> [*]
  DualWrite --> Expand: roll back code, new column unused
  ReadNew --> DualWrite: flip flag back
```

**Expand.** `ALTER TABLE dbo.OrderLines ADD UnitPriceUsd decimal(19,4) NULL;` changes only metadata. `CREATE TABLE dbo.OrderLineFulfilment (...)` touches nothing that exists. Both run with a lock timeout and a retry loop:

```sql
SET LOCK_TIMEOUT 2000;   -- give up after 2 s rather than queue everyone behind us
ALTER TABLE dbo.OrderLines ADD UnitPriceUsd decimal(19,4) NULL;
```

**Dual write.** Release N+1 writes `Price` and `UnitPriceUsd`, and inserts into `OrderLineFulfilment` as well as the old fulfilment columns. Reads still use the old form. You can safely undo this release, because the old form is still complete.

**Backfill.** Go through the clustered key in batches. Save a watermark (the last key done), so a restart continues where it stopped:

```sql
DECLARE @from bigint = (SELECT LastKey FROM dbo.BackfillCheckpoint WHERE JobName = N'UnitPriceUsd');
DECLARE @to bigint;
WHILE 1 = 1
BEGIN
  SELECT @to = MAX(OrderLineId) FROM (SELECT TOP (10000) OrderLineId FROM dbo.OrderLines
                                      WHERE OrderLineId > @from ORDER BY OrderLineId) AS b;
  IF @to IS NULL BREAK;
  BEGIN TRAN;
    UPDATE dbo.OrderLines SET UnitPriceUsd = CAST(Price AS decimal(19,4))
    WHERE OrderLineId > @from AND OrderLineId <= @to AND UnitPriceUsd IS NULL;
    UPDATE dbo.BackfillCheckpoint SET LastKey = @to WHERE JobName = N'UnitPriceUsd';
  COMMIT;
  SET @from = @to;
  IF (SELECT TOP (1) avg_log_write_percent FROM sys.dm_db_resource_stats
      ORDER BY end_time DESC) > 50
    WAITFOR DELAY '00:00:05';     -- back off when the log is busy
END
```

Rough maths: 2 billion rows in batches of 10,000 rows is 200,000 batches. At about a second each, with pauses, that is about 56 hours. Plan for days, and pause during sales.

**Build the new index online:** `CREATE INDEX IX_OrderLines_OrderId_Sku ON dbo.OrderLines (OrderId, Sku) INCLUDE (Quantity, UnitPriceUsd) WITH (ONLINE = ON, RESUMABLE = ON);`. Resumable means a failover or a pause does not waste hours of work.

**Check, switch, contract.** Compare counts and checksums for each key range. Switch reads with a feature flag, watch for two weeks, stop the old writes, then drop the old columns. In SQL Server, dropping a column changes only metadata.

The space returns only when you rebuild the clustered index, which you can do online later, or never.

```mermaid
gantt
  title UnitPriceUsd expand and contract, illustrative weeks
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section Expand
  Add column and table :e1, 2026-01-05, 1d
  Release N plus 1, dual write :e2, after e1, 3d
  section Migrate
  Backfill 2 billion rows :m1, after e2, 6d
  Online resumable index :m2, after m1, 2d
  Verify and switch reads :m3, after m2, 14d
  section Contract
  Stop old writes :c1, after m3, 7d
  Drop old columns :c2, after c1, 1d
```

PostgreSQL does the same with `ADD COLUMN`, which is metadata-only. This is true even with a non-volatile default, since PostgreSQL 11. It also has `CREATE INDEX CONCURRENTLY`, `SET lock_timeout`, and constraints added as `NOT VALID` and checked separately. [Chapter 9](#db-schema-migrations) walks through it fully. For the general idea of separating deploy from release, see [the database deployment section](#services-deployments/h-the-database-where-zero-downtime-goes-to-die).

**What great candidates add:**
- They make every phase possible to release and **undo** on its own, and they say what rollback means in each phase.
- They slow the backfill by **replica lag** as well as log rate, because a named replica that falls behind shows old data on dashboards.
- For readers they do not control, they add a view or a computed column that keeps the old name working.

**Red flags:**
- `sp_rename` on a live column. Every running copy of the old code breaks at once.
- One giant `UPDATE` for the backfill: a huge transaction, huge log and long locks.
- Dropping the old column in the same release that stops writing it.

**Interviewer follow-up:** *At batch 41,212 the job fails at 03:00, and the scheduler restarts it from zero. What breaks?*

**Answer:** With the design above, nothing. It reads the watermark, and `WHERE UnitPriceUsd IS NULL` means running a batch again does no harm. Without a watermark it would scan again from the start.

Without the null check it would write over rows that dual-write had already set correctly. This matters if the two values can differ (for example after a price correction). For a 56-hour job, safe-to-repeat and resumable are not optional.

**Interviewer follow-up:** *You are ready to drop `Price`. How do you know nobody still reads it?*

**Answer:** Use proof, not memory.

1. Search Query Store's query text for the column name over the last few weeks.
2. Check the other services' code repositories.
3. Run an Extended Events session filtered on statements that touch it.
4. Then deny `SELECT` on that column to the application identities for a week before dropping it. A denial can be undone in seconds; a drop cannot.

---

"It's one word," says Amit. "`Price` becomes `UnitPriceUsd`. Why seven steps?"

"Because old code and new code run at the same time," says the candidate. "Each of them needs its own word."

"And when can I throw the old word away?"

"When you've checked that nobody asks for it. Not when you *think* so."

### Q50. Move the on-premises SQL Server order warehouse, 6 TB plus a 400 GB staging database, to Azure SQL Hyperscale with near-zero downtime and an instant rollback.

> **The idea:** A migration is a copy plus a live stream of changes. Keep a way back until you trust the new side.

**Short answer:** Steps that do not depend on a tool:

1. **Assess** (find blocking features).
2. **Prepare** the schema.
3. **Initial load.**
4. **Continuous sync.**
5. **Validate** (check).
6. **Rehearse** (practise).
7. **Cut over** in a short write freeze.
8. Keep a **reverse sync** running, so rollback is just a connection string change.

Tools have changed. The classic Azure DMS SQL Server scenarios retired on 2026-03-15. Azure Data Studio and its migration extension retired on 2026-02-28 (Microsoft points to the MSSQL extension for VS Code).

Use what Microsoft supports now, or transactional replication with Azure SQL Database as subscriber, and check the current docs. Rollback is the hard part, because Azure SQL Database cannot be a transactional replication publisher.

**Full answer:**

**Assess first.** Azure SQL Database is not a full server instance. `OrderWarehouse` uses:

- 12 SQL Agent jobs (move them to elastic jobs or a scheduler tool);
- 14 cross-database queries into the 400 GB `Staging` database (merge it into `OrderWarehouse` as a `staging` schema);
- four CLR and linked-server dependencies (rewrite them in the application or replace them with CDC feeds).

If this list were much longer, **Managed Instance** would be a better target. Rahul's list decided it: four kinds of blocker, all fixable.

**The sync and the cutover:**

```mermaid
sequenceDiagram
  autonumber
  participant App as Warehouse apps
  participant OnP as On-premises SQL Server
  participant Sync as Forward sync
  participant HS as Azure SQL Hyperscale
  participant Rev as Reverse sync
  Sync->>HS: Initial load, then continuous changes
  Note over OnP,HS: Weeks of sync, nightly validation, two full rehearsals
  App->>OnP: 22.00 enter read-only mode
  Sync->>HS: Drain to zero lag
  HS->>HS: Row counts, checksums, business totals
  Rev->>OnP: Start reverse sync from Hyperscale
  App->>HS: Switch connection, resume writes
  Note over App,HS: Rollback window open for 14 days
  App->>OnP: If rollback, switch back, reverse sync made it current
```

The **reverse sync** is what makes rollback instant. Say you roll back after an hour of writes on Hyperscale. Without it, you lose that hour, or you fix it by hand. There are choices. Use change data capture on the Hyperscale side, applied to on-premises by your own small service or a third-party CDC tool. Or the application writes to both for that period. Choose the one you can test.

```mermaid
gantt
  title Warehouse to Hyperscale migration waves, illustrative
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section Prepare
  Assess blockers and fix jobs and CLR :p1, 2026-03-02, 21d
  Schema deploy and initial load :p2, after p1, 7d
  section Sync
  Continuous sync and nightly validation :s1, after p2, 28d
  Rehearsal 1 with reverse sync :s2, after p2, 14d
  Rehearsal 2 timed end to end :s3, after s2, 7d
  section Cutover
  Cutover night :c1, after s1, 1d
  Rollback window :c2, after c1, 14d
  Decommission on-premises :c3, after c2, 30d
```

**Go and no-go rules** are written before the night. Sync lag must be under 5 seconds for an hour, and checks must be clean. Both rehearsals must be within the time limit. Reverse sync must be tested in rehearsal 2. A named person (Vikram) can order a rollback.

**Speed surprises.** Hyperscale compute keeps a local cache in front of the page servers. So the first reads after cutover can be slower until the cache fills. At cutover, keep the database **compatibility level** the same as on premises, so plans do not change at the same time as the platform.

Raise it a few weeks later, with a Query Store baseline (record of normal speed).

Network and sign-in details (private endpoints, DNS, Entra-only sign-in) are in [the privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain) and [Entra auth to data services](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings). [Chapter 10](#db-cloud-migrations) walks through the whole migration.

**What great candidates add:**
- They treat rollback as a **feature with tests**, practised like the cutover.
- They say when rollback stops being possible and get the business to agree in advance. For example: "after 14 days, or after schema changes on Hyperscale, we only move forward".
- They are careful with tool names and know that the tools changed in 2026.

**Red flags:**
- "Backup and restore over the weekend" for 6 TB with near-zero downtime. ShopScale's practice run of this took 26 hours.
- A rollback plan that says "restore the old database".
- Recommending a retired tool with confidence.

**Interviewer follow-up:** *Forty minutes after cutover, a finance report is three times slower than on premises. Do you roll back?*

**Answer:** Not for one report. Rollback is for wrong data or a wide outage. Check if it is:

- a cold cache (it improves as the cache fills);
- a plan change (compare with the old plan in Query Store, then force or add a hint);
- a feature difference.

If it is an analytics report, move it to a named replica. I would roll back for data mismatches, failed writes or a slow checkout path, and the rules would say this before the night.

**Interviewer follow-up:** *Why Hyperscale and not Managed Instance?*

**Answer:** Feature dependencies decide. Managed Instance keeps instance-level features (SQL Agent, cross-database queries, CLR, linked servers) and needs the fewest changes. Hyperscale gives storage that grows by adding servers, fast restores, named replicas for reports and no instance to manage, but the dependencies must be removed.

With four kinds of fixable blocker and heavy reporting, Hyperscale wins. With forty kinds, I would go to MI first and modernise later.

---

"All rows are copied, and the counts are equal," says the candidate. "Are we finished?"

"Search for this merchant," says Nisha. "But write the email with a capital F."

"Not found. But it's there!"

"It's there with a small f. Yesterday, that was the same."

### Q51. Move ShopScale's payouts service from SQL Server to PostgreSQL, next to the ledger. What breaks that nobody expects?

> **The idea:** The tables convert easily, but the behaviour differs. Check text comparison, types and procedures.

**Short answer:**

- The schema converts easily. The **behaviour** causes the problems.
- Watch these differences. SQL Server usually ignores case and spaces at the end, but PostgreSQL text is case-sensitive (collation). Also check date and time types, GUID order, money types and identity values. Check T-SQL procedures and what the ORM assumes.
- Use steps with no tool names: assess, convert, load, CDC, check with shadow reads, cut over, reverse sync for rollback.
- There is no confirmed Microsoft tool of its own for SQL Server to PostgreSQL. So plan for third-party or manual tools and check the current docs.

**Full answer:**

```mermaid
flowchart LR
  A["Assess<br/>types, procs, collations"] --> B["Convert schema<br/>third-party or manual"]
  B --> C["Initial load<br/>COPY in batches"]
  C --> D["CDC from SQL Server<br/>via Debezium and Event Hubs"]
  D --> E["Shadow reads<br/>compare results"]
  E --> F["Cut over writes"]
  F --> G["Reverse sync<br/>for rollback"]
```

The traps, and what ShopScale did:

| Area | SQL Server behaviour | PostgreSQL behaviour | Fix |
|---|---|---|---|
| **Case** | Default collation is case-insensitive: `'A@x.com' = 'a@x.com'` | Case-sensitive | `citext`, a non-deterministic ICU collation, or a unique index on `lower(email)` |
| **Trailing spaces** | `'abc' = 'abc  '` is true | False for `text` and `varchar` | Trim on load, find code that relies on it |
| **`datetimeoffset`** | Stores the offset | `timestamptz` stores UTC, not the original offset | If the business needs the offset, keep it in its own column |
| **`datetime`** | About 3 ms precision | Microseconds | Equal comparisons on times can give different results |
| **`uniqueidentifier`** | Sorts by the last bytes first | `uuid` sorts byte by byte | Anything sorted by ID changes order |
| **`money`** | 4 decimal places, strange rounding in division | Use `numeric(19,4)` | Check rounding in payout calculations again |
| **Identity** | `IDENTITY` | Identity columns or sequences | `setval` each sequence after the load |
| **T-SQL** | `TOP`, `ISNULL`, `@@ROWCOUNT`, temp tables | `LIMIT`, `COALESCE`, `GET DIAGNOSTICS` | Rewrite the 42 procedures. A PostgreSQL function cannot commit, so a batch that commits for each merchant becomes a procedure or service code |
| **Connections** | Large pools are fine | Each connection is a process | Built-in PgBouncer on port 6432, transaction mode |

The payouts database had about 300 million rows. **Shadow reads** find what table comparisons cannot. For two weeks, the payouts API read from SQL Server (that answer was returned) and, separately in the background, from PostgreSQL. It compared them and logged differences. The first week found 214 differences, almost all from case and time zones.

```mermaid
sequenceDiagram
  autonumber
  participant API as Payouts API
  participant MS as SQL Server
  participant PG as Azure Database for PostgreSQL
  participant Diff as Difference log
  API->>MS: Query payouts for merchant
  MS-->>API: Result A, returned to caller
  API->>PG: Same query, async
  PG-->>API: Result B
  API->>Diff: Record if A and B differ
```

The forward path was SQL Server CDC into Debezium and Event Hubs, applied to PostgreSQL flexible server 18. Rollback after cutover uses a reverse feed from PostgreSQL (logical replication into a CDC tool, or the outbox) back to SQL Server, kept running for 14 days.

**What great candidates add:**
- They check **isolation behaviour**. RCSI and PostgreSQL read committed both take a snapshot for each statement. But PostgreSQL checks again a row that was changed at the same time. And its `SERIALIZABLE` is serializable snapshot isolation, which can fail transactions where SQL Server would have made them wait.
- They check the **ORM**. EF Core with Npgsql needs UTC `DateTime` values for `timestamptz`, and text comparisons in LINQ become case-sensitive.
- They move one service, not everything, and keep a way back with a [strangler-fig](#dp-strangler-acl/h-pattern-strangler-fig) (replace piece by piece).

**Red flags:**
- "It's all ANSI SQL, it'll just work."
- No plan for collation.
- No rollback after the first write lands in PostgreSQL.

**Interviewer follow-up:** *Day 2 after cutover: searching merchants by email returns "not found" for some, and the unique email constraint has let duplicates in. What happened?*

**Answer:** Case sensitivity. On SQL Server, `Finance@Merchant.example` and `finance@merchant.example` were the same value for searches and for the unique index. On PostgreSQL they are different. So searches with different case miss, and the unique index allows both.

Fix now: merge the duplicates from two days, with the service owner. Then add a unique index on `lower(email)` and search on `lower(email)`, or change the column to `citext`. Then add this case to the shadow-read tests, because they should have caught it.

**Interviewer follow-up:** *Daily payout totals differ by a few cents between the two systems.*

**Answer:** There are three usual causes:

- `money` rounds differently from `numeric`;
- floating-point values somewhere in the path;
- day boundaries calculated in different time zones (`datetimeoffset` compared with `timestamptz` plus the session's `TimeZone`).

Compare transaction by transaction, not the daily total, to find which. For money, every column and calculation should be `numeric`, with rounding rules agreed with finance.

---

### Q52. Vivek's `carts` container is partitioned on `/merchantId` and has a hot partition. It needs to become hierarchical `/tenantId` then `/userId`, live, with 300 million carts.

> **The idea:** You can't change these keys in place. So you move to a new container while the app stays live.

**Short answer:** Hierarchical keys are set when a container is created. So this means a **move to a new container**. There are two ways. One is the **change partition key** feature (GA since 2026-06-02). It copies into a new container, and you still switch the application yourself, so check the current docs. The other is your own change feed migration.

Both ways: backfill, catch up, dual-read, switch writes, check, remove the old one. Watch for **deletes** (the latest-version change feed does not deliver them) and **order** (promised only inside one logical partition).

**Full answer:**

```mermaid
sequenceDiagram
  autonumber
  participant App as Cart API
  participant Old as carts, merchantId
  participant CF as Change feed processor
  participant New as carts-v2, tenantId then userId
  CF->>Old: Read change feed from the beginning
  CF->>New: Upsert, keep the newer version
  Note over CF,New: Backfill then live catch-up, lag watched per lease
  App->>New: Phase 2 read new first, fall back to old
  App->>Old: Phase 3 writes still to old, feed copies them
  App->>New: Phase 4 writes switch to new
  CF->>New: Drain the last changes
  Note over Old: Kept read-only for a week, then deleted
```

Key details:

1. **Deletes.** The default latest-version change feed does not show deletes. You can use **all versions and deletes** mode (GA since 2026-06-02). It needs continuous backup and shows changes only within the backup period. Or make the app use **soft deletes** (a mark plus a TTL) during the migration.
2. **Order and duplicates.** The change feed is ordered inside one logical partition of the **source**, and the processor can deliver again. Write with a condition: put a version number in the document, and skip any upsert whose version is older than what is already in the new container.
3. **Cost.** Every document is read once from the feed and written once to the new container. At, for example, 10 RU per write, 300 million carts is 3 billion RU. Run it outside sales. Raise the new container's throughput for the backfill and lower it after.
4. **Cutover order.** Switch reads first (with a fallback to the old container for carts not yet copied), then writes. Because writes switch last, there is never a moment when both containers accept writes for the same cart.

```mermaid
stateDiagram-v2
  [*] --> OldOnly
  OldOnly --> Backfilling: carts-v2 created, feed started
  Backfilling --> ReadNewFallback: lag under 10 s
  ReadNewFallback --> WriteNew: fallback hits near zero
  WriteNew --> Retired: 7 days clean
  ReadNewFallback --> OldOnly: diff errors, flag back
  WriteNew --> ReadNewFallback: reverse feed if needed
  Retired --> [*]
```

[Chapter 7](#db-cosmos-partitioning) explains why `/merchantId` was hot. The general key design rules are in [designing the Cosmos DB partition key](#services-data/h-designing-the-cosmos-db-partition-key-the-decision-you-can-t-easily-undo).

**What great candidates add:**
- Before building their own, they ask if the built-in feature supports this account's features and size, and they read its limits.
- They watch change feed **lag for each lease**, because one slow lease means one group of keys stays old.
- They keep the old container until a business number (carts that become orders) looks normal for a week.

**Red flags:**
- "Update the partition key path on the container." You can't.
- Ignoring deletes.
- Switching writes before reads.

**Interviewer follow-up:** *The change feed processor is 6 hours behind during a sale. What do you do?*

**Answer:** The number of leases limits parallel work, about one per physical partition of the source. So first check that enough processor instances run and none is stuck on one lease. Raise the target container's throughput if writes are being limited.

If it is still behind, pause the migration during the sale. The fallback read path keeps everything correct; it just finishes later. Lag is a schedule problem, not a correctness problem, while writes have not switched.

**Interviewer follow-up:** *A customer deletes an item from their cart, and it comes back after cutover.*

**Answer:** The delete happened in the old container. The latest-version feed never delivered it, so the new container still had the item. That is why the migration needs all-versions-and-deletes mode or soft deletes.

To repair: compare the two containers for carts changed in that period. Where an item is in the new container but not in the old one, apply the delete.

---

### Q53. ShopScale has 30 services, each with its own EF Core migrations. Design how migrations get to production safely.

> **The idea:** A schema change is a release. Review it, run it as its own step and keep it compatible.

**Short answer:**

- Treat migrations as **reviewed files**, not something the app runs when it starts.
- In CI (the automatic build), create an idempotent script or a migration bundle.
- Check (lint) it for operations that delete data or block.
- Apply it in a separate pipeline step, with its own deploy identity, **before** the app is released.
- Allow only **expand** changes in the same release as the code. Contract changes (removing things) go in a later release.
- Know the EF Core 10 changes. All pending migrations are no longer in one transaction. Native `json` columns may convert existing `nvarchar` JSON columns in the next migration. Named default constraints rename every default.

**Full answer:**

```mermaid
flowchart LR
  PR["Pull request<br/>new migration"] --> GEN["CI: build bundle<br/>and idempotent script"]
  GEN --> LINT["Lint: drops, renames,<br/>column type changes"]
  LINT --> REV["DBA review if<br/>flagged"]
  REV --> TEST["Apply to a copy<br/>with production size"]
  TEST --> MIG["Deploy stage:<br/>apply migration"]
  MIG --> APP["Roll out app<br/>canary, then all"]
  APP --> HIST["Record version<br/>in fleet dashboard"]
```

**Rules for all services:**

1. **No `Database.Migrate()` at startup.** With 20 pods starting at once, they compete, and the app identity would need DDL rights it should never have. (Newer EF Core versions take a lock during migration, but that does not fix the permission problem.)
2. **A separate identity applies migrations.** It is a managed identity used only by the pipeline step, with schema rights. App identities get data rights only.
3. **Lint every migration.** Fail the build on `DropColumn`, `RenameColumn`, `AlterColumn` type changes and index creation that is not online. Allow them only if the pull request is marked as a contract step or has an exception. EF Core creates `sp_rename` when you rename a property. This breaks running pods of the previous version.
4. **Online operations need raw SQL.** EF's `CreateIndex` does not add `ONLINE = ON, RESUMABLE = ON`; use `migrationBuilder.Sql(...)`. For PostgreSQL, `CREATE INDEX CONCURRENTLY` cannot run inside a transaction. So that migration must turn the transaction off and be safe to repeat (`IF NOT EXISTS`).
5. **Roll forward.** `Down()` migrations are rarely safe in production, because they often delete data. Fix with a new migration.
6. **See all services at once.** Build a dashboard of `__EFMigrationsHistory` for each service and environment. It shows differences. A fix applied by hand in one region is visible on the first day.

**EF Core 10 details** (it is the LTS, long-term support, release):

- EF Core 10 no longer puts all pending migrations in one transaction. If three are pending and the third fails, the first two stay applied. Each migration must be correct on its own.
- With `UseAzureSql` or compatibility level 170 or higher, EF Core 10 maps JSON to the native `json` type. Existing `nvarchar` JSON columns are changed in the **next migration** unless you turn this off. On a 2-billion-row table, this is a long, size-of-data change hidden inside an unrelated migration.
- If you turn on named default constraints, every default constraint is renamed in the next migration.

```mermaid
stateDiagram-v2
  [*] --> Authored
  Authored --> Linted: CI builds bundle
  Linted --> Rejected: destructive op without label
  Linted --> Rehearsed: applied to production-sized copy
  Rehearsed --> Applied: pipeline stage, deploy identity
  Applied --> Verified: history table matches release
  Rejected --> Authored: split into expand and contract
  Verified --> [*]
```

The pipeline details (release rings, canaries, automatic rollback) are in [CI/CD, the conveyor belt](#services-deployments/h-ci-cd-the-conveyor-belt).

**What great candidates add:**
- They practise migrations on a copy as big as production and record the time, so "this migration takes 40 minutes" is known before release night.
- They check every EF Core version upgrade for changes in the shape of migrations, like the JSON conversion.
- They make migrations **work with the previous code version (N-1)**, since old pods run during every rolling deployment.

**Red flags:**
- `Database.Migrate()` in `Program.cs` for production.
- Several services migrating one shared database.
- Creating migrations on a developer's laptop and running them by hand in production.

**Interviewer follow-up:** *02:00: a migration with three statements failed on the second one, in production. What state is the database in?*

**Answer:** On SQL Server, EF Core runs each migration in a transaction by default. So a failure rolls that migration back, and `__EFMigrationsHistory` does not record it. In EF Core 10, earlier migrations in the same run stay applied.

The danger is any statement that ran outside a transaction (turned off for an online or concurrent index). It may be half done, for example an invalid index left by a failed `CREATE INDEX CONCURRENTLY` in PostgreSQL.

Check the history table and check for leftovers, drop or finish them, and run again. Running again is safe only if the migration was written to be safe to repeat.

**Interviewer follow-up:** *A team upgrades to EF Core 10, and their next migration has an `AlterColumn` to `json` on a huge table. The pull request says "minor dependency bump".*

**Answer:** The lint rule sees the `AlterColumn` type change and blocks it. The team turns off the automatic conversion for now. They plan the conversion as its own expand-and-contract migration (new `json` column, backfill, switch, drop), scheduled like Q49. A library upgrade that changes the SQL is a schema change, and is reviewed as one.

---

## Part 4 · Architecture

Now two people want opposite things, and both are right. For example, Ashok wants a smaller bill, and Vikram wants a faster checkout. In these three questions, you decide while both are listening.

### Q54. Product wants a new "split payouts" feature: one customer payment is split between several merchants, with fees, refunds and daily settlement. Azure SQL, PostgreSQL or Cosmos DB?

> **The idea:** Start with the rules that must never break, such as balanced accounts. Then choose the engine that can enforce them.

**Short answer:**

- Start from the **rules that must always be true** (invariants), not from the database. Examples are balanced double-entry accounting and no double payouts. Others are a record of who did what, and atomic writes across accounts.
- These need a relational database with real transactions and constraints.
- At ShopScale the answer is **PostgreSQL flexible server**, extending Nisha's ledger, because the team, runbooks and monitoring already exist.
- Azure SQL would win if auditors want its tamper-evident (change-proof) ledger tables, or if the SQL Server team owned the ledger.
- Cosmos DB is right for reading payment status, not for the money.

**Full answer:**

Write down the rules before anyone names a database:

1. Every split writes entries that **add up to zero** across accounts, atomically.
2. A retried request **never** pays twice.
3. Every balance can be rebuilt from entries. Entries are never changed, only reversed.
4. Settlement reads a consistent snapshot of one day.

```mermaid
erDiagram
  PAYMENT ||--|{ JOURNAL : "produces"
  JOURNAL ||--|{ ENTRY : "contains"
  ACCOUNT ||--o{ ENTRY : "is posted to"
  PAYMENT ||--|| IDEMPOTENCY_KEY : "guarded by"
  PAYMENT {
    uuid payment_id
    numeric amount
    string currency
  }
  JOURNAL {
    uuid journal_id
    string kind
    timestamptz posted_at
  }
  ENTRY {
    bigint entry_id
    numeric amount
    string direction
  }
  ACCOUNT {
    uuid account_id
    string owner_type
  }
  IDEMPOTENCY_KEY {
    string key
    uuid payment_id
  }
```

| Need | Azure SQL | PostgreSQL | Cosmos DB |
|---|---|---|---|
| Atomic writes across several accounts | Yes | Yes | Only inside one logical partition. Across accounts it is a saga |
| Constraints (sum to zero, unique idempotency key) | Yes | Yes, plus deferrable constraints | Unique keys per partition; balance checks in code |
| Tamper evidence (proof of no changes) for auditors | Ledger tables feature | Hash chaining in the app, or an extension | Change feed plus hashing in the app |
| Team at ShopScale | Rahul's team | Nisha, already runs the ledger | Vivek's team, catalogue and carts |
| Global multi-region writes | Single writer | Single writer | Native |

```mermaid
quadrantChart
  title Payments engines by transactional guarantees and global write scale
  x-axis Weak multi-row guarantees --> Strong multi-row guarantees
  y-axis Single-region writes --> Global writes
  quadrant-1 Rare and expensive
  quadrant-2 Global, but sagas for money
  quadrant-3 Wrong tool
  quadrant-4 Ledger territory
  Cosmos DB: [0.3, 0.85]
  PostgreSQL flexible server: [0.85, 0.2]
  Azure SQL Database: [0.85, 0.25]
  Elastic clusters: [0.7, 0.35]
```

The idempotency key and the journal entry go in the **same transaction**. So a retry hits the unique constraint and returns the first result. The payout to the bank goes through the outbox (see [the outbox insight](#messaging-outbox/h-the-insight-make-it-one-write)), with the same key sent to the provider. A nightly reconciliation matches every payout with the provider's report.

**What great candidates add:**
- They say what would **change their mind**. One example is an audit rule that needs built-in tamper evidence (Azure SQL ledger tables). Another is a firm need to write in several regions, with one home region for each account (Cosmos DB with careful design).
- They treat **which team owns it** as a major factor. A second ledger engine doubles what on-call people must know.
- They keep the **read model** separate: merchants looking at their split history read from a copy made for reading, not from the ledger.

**Red flags:**
- "Cosmos DB because it's fast and scales." Money needs invariants first.
- Storing balances as changeable columns with no entries behind them.
- No idempotency design.

**Interviewer follow-up:** *Product wants this active-active (both live) in two regions from day one.*

**Answer:** I would ask which failure they want protection from and what it is worth. With several writers for money, two regions can both approve a payout from the same balance before they hear from each other. There are safe designs:

- one writer with a fast failover (RPO, data loss, above zero, measured in seconds with async replication);
- a **home region for each account**, so each account has exactly one writer and only accounts in a failed region pause.

I would start with one writer, zone-redundant high availability and a replica in another region, and look again when we have real volume (Q55).

**Interviewer follow-up:** *A payout is sent twice to one merchant. Walk through how your design catches it.*

**Answer:** The database should not allow it: the second try hits the unique idempotency key and returns the first result. If it still happens, it is at the edge: the outbox sender delivered twice and the provider ignored the idempotency key.

The nightly reconciliation flags two provider transfers for one journal entry. Finance reverses one with a new journal entry (never by editing rows), and the incident review checks the provider connection.

---

### Q55. ShopScale opens in Europe and the US. Design the multi-region write strategy for carts, catalogue, orders and the ledger.

> **The idea:** Each kind of data has its own cost when two writes clash. Choose a write strategy for each.

**Short answer:** Use **one strategy for each kind of data**, chosen by what a conflict (two clashing writes) would cost.

- Carts: Cosmos DB multi-region writes with a model that merges easily, because a lost cart line is cheap and speed matters.
- Catalogue: one write region, reads everywhere.
- Orders: a **home region for each merchant** (write locally, fail over with a small RPO).
- Ledger: one writer in each account's home region, with zone-redundant HA (high availability) and async replicas in other regions. Never multi-master (several writers).

**Full answer:**

| Data | Conflict cost | Write model | Consistency |
|---|---|---|---|
| Carts | Low: a line re-added | Multi-region writes in Cosmos DB | Session for the shopper |
| Catalogue | Low, but writes are rare | Single write region, read everywhere | Session or Consistent prefix |
| Orders | High: a doubled or lost order | Home region per merchant, Azure SQL failover groups for DR (disaster recovery) | Strong inside the home region |
| Ledger | Highest: money | Single writer per home region, async replica for DR | Serializable where needed |

```mermaid
flowchart TB
  FD["Azure Front Door"]
  subgraph eu["Europe region"]
    EUAPI["Checkout API EU"]
    EUSQL["Azure SQL Database<br/>EU merchants primary"]
    EUPG["Azure Database for PostgreSQL<br/>EU ledger primary"]
  end
  subgraph us["US region"]
    USAPI["Checkout API US"]
    USSQL["Azure SQL Database<br/>US merchants primary"]
    USPG["Azure Database for PostgreSQL<br/>US ledger primary"]
  end
  COS["Azure Cosmos DB<br/>carts, writes in both regions"]
  FD --> EUAPI
  FD --> USAPI
  EUAPI --> EUSQL
  USAPI --> USSQL
  EUAPI --> EUPG
  USAPI --> USPG
  EUAPI --> COS
  USAPI --> COS
  EUSQL -.->|"geo-replica for DR"| USSQL
```

**Why carts need a model that merges.** With multi-region writes, Cosmos DB's default conflict rule is "last write wins" by time. A shopper may add a line on a phone (served from the EU) and another on a laptop (served from the US) before the copies sync. If the cart is one document, one line disappears:

```mermaid
sequenceDiagram
  autonumber
  participant Ph as Phone via EU
  participant EU as Cosmos DB EU
  participant US as Cosmos DB US
  participant Lp as Laptop via US
  Ph->>EU: Replace cart, lines A and B
  Lp->>US: Replace cart, lines A and C
  EU->>US: Replicate version with B
  US->>EU: Replicate version with C
  Note over EU,US: Last writer wins on timestamp, one version survives
  EU-->>Ph: Cart shows A and C, line B is gone
```

Fix: use one document **for each cart line** (adds never clash), or a custom conflict rule that merges lines. Strong consistency is not available with multi-region writes, so do not promise it for carts. The full theory is in [conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree) and [Cosmos DB's five consistency levels](#sd-consistency/h-cosmos-db-s-five-consistency-levels).

**Orders and the ledger** use the geode-style home-region model (see [multi-region active-active](#dp-geode-stamps/h-pattern-multi-region-active-active)). Every merchant and account belongs to exactly one region. A failure there pauses or moves only its tenants. DR choices for each data store are in [databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first).

**What great candidates add:**
- They name the **write delay** of copying to another region before commit. That is a trip across the Atlantic on every commit. They say why they will not pay it for orders.
- They plan for **data residency** (where data must stay): EU customer data may have to stay in the EU, which pushes towards home regions anyway.
- They test conflict handling on a game day (a practice failure) that writes the same cart in two regions at once.

**Red flags:**
- "Multi-region writes everywhere" with no plan for conflicts.
- Multi-master for money.
- Believing failover loses no data with async replication.

**Interviewer follow-up:** *The EU region fails mid-checkout. What happens to orders in flight?*

**Answer:** EU merchants' orders move to the US geo-replica (copy in another region). Replication is async, so the last few seconds of commits may not have arrived: RPO is above zero. Clients retry with their idempotency keys.

If the first commit was lost, the retry creates the order. If it survived, the retry returns it. When the region returns, a reconciliation compares the last writes on the old primary with the new primary.

Support contacts any customer whose order exists only in those lost writes. That is why a named person makes the failover decision as a business choice, knowing the RPO in advance.

**Interviewer follow-up:** *Why not Strong consistency for carts with a single write region instead?*

**Answer:** You could: one write region, with Strong for reads. The cost: every US cart write travels to Europe and back, adding a trip across the Atlantic to the most-clicked button on the site. For carts, I prefer Session consistency (a shopper always sees their own writes) with multi-region writes and one document per line.

For anything about money, the choice is the other way round.

---

"Can't both regions write in the ledger?" asks Vikram. "Then nobody waits."

"Then two regions can pay the same merchant in the same second," says the candidate. "Who asks for the money back?"

"Not me," says Ashok.

### Q56. Ashok wants the data-tier bill down 30%. Vikram wants checkout under 300 ms. Design ShopScale's read path with replicas and caches, and show the trade-off.

> **The idea:** Sort reads by how fresh they must be. Then serve each from the cheapest place that meets that need.

**Short answer:**

- Sort every read by **how old the data may be** and whether the user must **see their own writes**.
- Serve each from the cheapest place that meets both:
  - CDN and caches for public data that can be a few seconds old;
  - Cosmos DB integrated cache or Redis for busy point reads;
  - named replicas for dashboards;
  - the primary only for reads that must be current (stock at checkout).
- Pay for replicas and caches only where they reduce load on the primary or delay that customers feel. Measure **cost for each order**.

**Full answer:**

| Read | Staleness OK | Read-your-writes? | Served from |
|---|---|---|---|
| Product page | Seconds | No | CDN, then Azure Managed Redis |
| Cart | None for the owner | Yes | Cosmos DB, Session consistency |
| Stock check at checkout | None | Yes | Primary, by key |
| "My orders" right after paying | Seconds, but not for the new order | Yes | `orders-view`, with the new order from the checkout response |
| Merchant dashboard | Minutes | No | Hyperscale named replica |
| Finance reports | Hours | No | Lake |

```mermaid
flowchart LR
  U["Shopper"] --> CDN["Azure Front Door<br/>cache"]
  CDN --> API["Catalogue and checkout APIs"]
  API --> R["Azure Managed Redis<br/>hot items, 2 s TTL"]
  API --> CO["Azure Cosmos DB<br/>carts, Session"]
  API --> P["Azure SQL Database<br/>primary, stock and orders"]
  M["Merchant"] --> NR["Named replica<br/>dashboards"]
  P -.-> NR
```

```mermaid
quadrantChart
  title Read options by monthly cost and latency saved, illustrative
  x-axis Low monthly cost --> High monthly cost
  y-axis Little latency saved --> Much latency saved
  quadrant-1 Worth it if hit rate is high
  quadrant-2 Do first
  quadrant-3 Fine, low impact
  quadrant-4 Question it
  Front Door cache: [0.2, 0.85]
  In-process cache: [0.1, 0.6]
  Managed Redis: [0.5, 0.7]
  Cosmos DB integrated cache: [0.45, 0.5]
  Third named replica: [0.7, 0.2]
  Bigger primary: [0.9, 0.35]
```

**Where the 30% came from** (illustrative):

- two of the five named replicas served less than 3% of reads, so they were removed;
- the dashboards moved to one replica;
- the catalogue's repeated point reads moved to Redis, so the `catalog` container's RU/s could go down;
- an unused group of indexes on the catalogue was dropped, cutting write RUs;
- old order months moved to the data lake.

Checkout p99 (99% of requests are faster than this) got **better**, because the primary had less other work.

**The traps:**
- **Replica lag** breaks read-your-writes. After a user writes, send their reads to the primary for a few seconds, or return the written data in the response. On PostgreSQL 19, `WAIT FOR LSN` lets a standby wait until it has replayed a certain write (19 is only a preview on flexible server for now).
- **Cache stampede.** When a busy key expires, every request misses at once. Combine identical requests, refresh early with random timing, and serve the old value while refreshing.
- **Treating the cache as truth.** Check prices and stock from the cache again at checkout against the primary.

FinOps (managing cloud cost) practice (tags, cost per unit, commitments) is in [architecture-level cost design](#az-cost/h-architecture-level-cost-design). The cache layers are in [caching at every layer](#services-scale/h-caching-at-every-layer).

**What great candidates add:**
- They measure **hit ratio and primary load avoided**, not only cache speed. A cache with a 20% hit ratio is a cost, not a saving.
- They say which reads must never come from a cache or replica, and enforce this in code (separate connection strings, `ApplicationIntent=ReadOnly` only where allowed).
- They report **cost for each order** and p99 together, so finance and the CTO read the same chart.

**Red flags:**
- "Add Redis in front of everything."
- Reading stock from a replica at checkout.
- Adding replicas "for spare room" without knowing how much they are used.

**Interviewer follow-up:** *At 12:00 the cache key for the sale item expires, and database CPU jumps to 100% for 20 seconds. Why, and how do you stop it?*

**Answer:** It is a stampede: thousands of requests missed together and all went to the database. Fixes:

- one lock for each key (one request refreshes; the others wait briefly or get the old value);
- refresh before expiry, with random timing, so keys do not expire together;
- a period where the old value is served while a new one loads.

For the sale item, fill the cache before the sale starts.

**Interviewer follow-up:** *A customer pays, opens "my orders" and the order isn't there. Support tickets pile up.*

**Answer:** `orders-view` is updated from the outbox a second or two after commit. The fix is not a faster feed; it is read-your-writes. The checkout response already contains the order.

So the client shows it at once and merges it with the view. Or the API reads the newest order from the primary for that user for 10 seconds after checkout. Then add a measure of view lag, with an alert if it passes the limit.

---

## Rapid-fire round

Say each answer in one breath, as you would on a call at night.

| Question | One-breath answer |
|---|---|
| What forces sharding: row count or write rate? | Write rate. Rows at rest are a storage problem. |
| Best shard key for ShopScale orders? | Merchant ID, with virtual shards and a way out for hot tenants. |
| Cosmos DB logical partition limits? | 20 GB and about 10,000 RU/s. |
| Physical partition limits? | 50 GB and 10,000 RU/s. |
| Hierarchical partition key levels? | Up to 3, set when the container is created. |
| Maximum Hyperscale named replicas? | 30 per primary. |
| Deadlock victim rule? | `DEADLOCK_PRIORITY` first, then cheapest rollback. |
| Does optimized locking end deadlocks? | No. Writers in opposite order still deadlock, on transaction IDs. |
| Sleeping session with an open transaction? | Classic head blocker. |
| Lock escalation threshold? | About 5,000 locks on one object from one statement. |
| First move when a plan gets worse? | Query Store: force the last good plan, then find the cause. |
| Azure default for automatic plan correction? | `FORCE_LAST_GOOD_PLAN = ON`. |
| PSP optimization needs? | Compatibility level 160 or higher. |
| Wraparound warning and stop points? | 40 million transactions left, then 3 million. |
| Four xmin holders? | Long transactions, prepared transactions, replication slots, standby feedback. |
| Where does Azure SQL keep row versions? | The persistent version store, in the user database (ADR). |
| 429s at low total RU? | A hot partition. |
| Who retries 429s? | The SDK. Don't stack another retry layer on top. |
| First rule of a 2-billion-row change? | Expand, migrate, contract, with lock timeouts. |
| Classic DMS SQL Server scenarios retired? | 2026-03-15. |
| First-party SQL Server to PostgreSQL tool? | None confirmed; third-party or manual, check current docs. |
| Change feed mode that shows deletes? | All versions and deletes, with continuous backup. |
| EF Core 10 transaction change? | No single transaction across all pending migrations. |
| `Database.Migrate()` at startup? | Not in production. |
| Multi-master for money? | No. A home region per account. |
| Strong consistency with multi-region writes in Cosmos DB? | Not available. |
| Number to show finance and the CTO together? | Cost per order next to p99. |

## Questions to ask your interviewer

Now you ask. Pick a few that matter to you, and listen for the pause before the answer. For example, the third one is about a practised rollback. A quick answer with a number is a good sign.

- "Which database incident in the last year cost the most, and what changed afterwards?"
- "Who can run DDL in production today, and how is it reviewed?"
- "Did you practise the rollback for your last big migration, and how long did it take?"
- "Which data store has the least ownership: the one everyone uses and nobody runs?"
- "How do product, finance and engineering agree on staleness and RPO numbers?"

## Where to go next

- [Tier 1](#db-interview-tier1) and [Tier 2](#db-interview-tier2) if any rapid-fire answer surprised you.
- [The ShopScale story](#db-story) and the [cheat sheet](#db-cheatsheet) for the numbers.
- Forensics: [Chapter 3, execution plans](#db-execution-plans), [Chapter 4, concurrency](#db-concurrency), [Chapter 5, PostgreSQL MVCC](#db-postgres-mvcc).
- Scale: [Chapter 6, PostgreSQL scale](#db-postgres-scale), [Chapter 7, Cosmos DB partitioning](#db-cosmos-partitioning), [Chapter 8, Cosmos DB modelling](#db-cosmos-modeling).
- Migrations: [Chapter 9, schema migrations](#db-schema-migrations), [Chapter 10, cloud migrations](#db-cloud-migrations).
- Foundations: [Chapter 1, storage internals](#db-storage-internals), [Chapter 2, indexing](#db-indexing).
- Sibling tracks: [replication and sharding](#sd-replication-sharding/h-resharding-without-downtime), [the sharding pattern](#dp-sharding-index-static/h-pattern-sharding), [BCDR](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything).
- Monitoring these signals end to end is covered in the [Observability and SRE track](#sre-story).

## Summary

- Split storage problems from write-rate problems before you shard.
- In an incident, find what is waiting on what.
- Change schemas and move data in small steps you can undo.
- Choose the engine from the rules that must always be true.
- Match each read to how fresh it must be.

## Next steps

- [Interview bank · Tier 2, parameter sniffing, MVCC, partition keys and RU tuning](#db-interview-tier2)
- [Chapter 6 · PostgreSQL index types, partitioning and connection pooling](#db-postgres-scale)
- [Chapter 10 · Zero-downtime cross-engine and cloud migrations](#db-cloud-migrations)

## Sources

- Microsoft Learn, Hyperscale architecture: https://learn.microsoft.com/azure/azure-sql/database/hyperscale-architecture
- Microsoft Learn, Hyperscale named replicas: https://learn.microsoft.com/azure/azure-sql/database/service-tier-hyperscale-replicas
- Microsoft Learn, vCore and DTU purchasing models: https://learn.microsoft.com/azure/azure-sql/database/purchasing-models
- Microsoft Learn, optimized locking: https://learn.microsoft.com/sql/relational-databases/performance/optimized-locking
- Microsoft Learn, parameter-sensitive plan optimization: https://learn.microsoft.com/sql/relational-databases/performance/parameter-sensitive-plan-optimization
- Microsoft Learn, Query Store hints: https://learn.microsoft.com/sql/relational-databases/performance/query-store-hints
- Microsoft Learn, automatic tuning: https://learn.microsoft.com/sql/relational-databases/automatic-tuning
- Microsoft Tech Community, additional automatic plan correction controls (2026): https://techcommunity.microsoft.com/blog/sqlserver/two-additional-controls-with-automatic-plan-correction-enabled/4539771
- Microsoft Learn, What's new in SQL Server 2025: https://learn.microsoft.com/sql/sql-server/what-s-new-in-sql-server-2025
- Microsoft Learn, Azure SQL migration extension retirement: https://learn.microsoft.com/en-us/previous-versions/azure-data-studio/extensions/azure-sql-migration-extension
- Microsoft Q&A, Database Migration Service (classic) retirement notice: https://learn.microsoft.com/en-gb/answers/questions/1190831/retirement-notice-database-migration-service-(clas
- PostgreSQL documentation, routine vacuuming and preventing transaction ID wraparound: https://www.postgresql.org/docs/current/routine-vacuuming.html
- PostgreSQL 19 release announcement: https://www.postgresql.org/about/news/postgresql-19-released-3449/
- PostgreSQL 18 release announcement: https://www.postgresql.org/about/news/postgresql-18-released-3142/
- Microsoft Learn, Azure Database for PostgreSQL supported versions: https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-supported-versions
- Microsoft Learn, built-in PgBouncer: https://learn.microsoft.com/azure/postgresql/connectivity/concepts-pgbouncer
- Microsoft Learn, elastic clusters: https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-elastic-clusters
- Microsoft Learn, Cosmos DB partitioning overview: https://learn.microsoft.com/azure/cosmos-db/partitioning-overview
- Microsoft Learn, Cosmos DB consistency levels: https://learn.microsoft.com/azure/cosmos-db/consistency-levels
- Azure Cosmos DB blog, change partition keys GA: https://devblogs.microsoft.com/cosmosdb/change-partition-keys-in-azure-cosmos-db-is-now-generally-available/
- Azure Cosmos DB blog, all versions and deletes change feed GA: https://devblogs.microsoft.com/cosmosdb/azure-cosmos-db-all-versions-and-deletes-change-feed-mode-is-now-generally-available/
- Azure Cosmos DB blog, priority-based execution GA: https://devblogs.microsoft.com/cosmosdb/general-availability-priority-based-execution-in-azure-cosmos-db/
- Azure Updates, Cosmos DB burst capacity GA: https://azure.microsoft.com/updates/generally-available-azure-cosmos-db-burst-capacity/
- Azure Cosmos DB blog, dynamic scaling GA: https://devblogs.microsoft.com/cosmosdb/announcing-the-ga-of-dynamic-scaling-per-region-and-per-partition-autoscale/
- Microsoft Learn, What's new in EF Core 10: https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-10.0/whatsnew
- Alex Petrov, *Database Internals* (O'Reilly, 2019)
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017)
- Markus Winand, "Use The Index, Luke": https://use-the-index-luke.com/
- Brent Ozar and Erik Darling, posts on deadlocks, blocking and parameter sniffing, in general terms
